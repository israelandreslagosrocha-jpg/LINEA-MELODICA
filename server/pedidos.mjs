import {createHmac,randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import servicios from '../src/data/servicios.json' with {type:'json'}
import {precio,plazo,tarde,fecha,whatsapp,correo} from '../src/data/pedido.mjs'

export function validar(campos){
 const {servicio,horas}=campos
 const plan=Object.hasOwn(servicios,servicio)&&servicios[servicio].planes
 if(!plan||!Object.hasOwn(plan,horas))throw Error('Plan inválido')
 for(const [key,len] of Object.entries({artista:90,nombre:120,titulo:140,email:200})){
  const v=campos[key]
  if(typeof v!=='string'||!v.trim()||v.length>len||/[\x00-\x1f]/.test(v))throw Error('Datos inválidos')
 }
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.email))throw Error('Correo inválido')
 return plan[horas]
}
export function mp3(buf){
 if(!buf?.length||buf.length>30*1024*1024)return false
 let start=0
 if(buf.toString('ascii',0,3)==='ID3'){
  if(buf.length<10||buf.subarray(6,10).some(b=>b>127))return false
  start=10+buf.subarray(6,10).reduce((a,b)=>a*128+b,0)
 }
 function frame(i){
  if(i+4>buf.length||buf[i]!==255||(buf[i+1]&230)!==226)return 0
  const version=buf[i+1]>>3&3, rate=buf[i+2]>>4, freq=buf[i+2]>>2&3
  if(version===1||rate===0||rate===15||freq===3)return 0
  const kbps=(version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[rate]
  const hz=[44100,48000,32000][freq]/(version===3?1:version===2?2:4)
  return Math.floor((version===3?144000:72000)*kbps/hz)+(buf[i+2]>>1&1)
 }
 const len=frame(start),next=frame(start+len)
 return !!(len&&next&&start+len+next<=buf.length)
}
export function tienda(env,request=fetch,clock=Date.now){
 const {FLOW_KEY,FLOW_SECRET,SITE_URL,RO_WEBHOOK,RO_SECRET}=env
 const live=env.FLOW_MODE==='production'
 const flowHost=live?'www.flow.cl':'sandbox.flow.cl'
 const activo=Boolean(['sandbox','production'].includes(env.FLOW_MODE)&&FLOW_KEY&&FLOW_SECRET&&/^https:\/\/[a-z0-9.-]+$/i.test(SITE_URL)&&(!live||env.ENABLE_LIVE_PAYMENTS==='yes'))
 const dir=env.ORDER_DIR||'privado/pedidos'
 mkdirSync(dir,{recursive:true,mode:0o700})
 const db=new DatabaseSync(join(dir,live?'real.sqlite':'pruebas.sqlite'))
 db.exec(`CREATE TABLE IF NOT EXISTS pedidos(
 id TEXT PRIMARY KEY, ref TEXT UNIQUE, datos TEXT, monto INTEGER, creado INTEGER,
 estado TEXT, token TEXT UNIQUE, flowid TEXT, pagado INTEGER, vence INTEGER, audio BLOB);
 CREATE TABLE IF NOT EXISTS avisos(id TEXT, evento TEXT, enviar INTEGER, enviado INTEGER,
 PRIMARY KEY(id,evento));`)
 const cols='id,ref,datos,monto,estado,flowid,pagado,vence'
 const get=(col,value)=>db.prepare('SELECT '+cols+' FROM pedidos WHERE '+col+'=?').get(value)
 const aviso=(id,event,when)=>db.prepare('INSERT OR IGNORE INTO avisos VALUES(?,?,?,NULL)').run(id,event,when)
 function resumen(row){
  if(!row)throw Error('No existe')
  const {servicio,horas,titulo,artista}=JSON.parse(row.datos)
  const base=row.id+' · '+servicios[servicio].nombre+' · '+precio(row.monto)+' · '+plazo[horas]
  const info=base+' · '+titulo+' de '+artista
  if(row.estado==='horario')return {titulo:'Confirma el horario',detalle:base+'. Recibimos tu solicitud. Antes de pagar, coordina la entrega por WhatsApp.',whatsapp:whatsapp('Hola, quiero confirmar el horario antes de pagar. '+info)}
  if(row.estado==='pagado')return {pagado:true,titulo:live?'Pago confirmado':'Pago de prueba confirmado',detalle:base+'. '+(row.vence?'Entrega hasta el '+fecha(row.vence)+' (Chile).':'Coordinaremos el horario de la asesoría.'),whatsapp:whatsapp((live?'Hola, estoy solicitando mi canción. Pago confirmado. ':'Prueba de pedido. ')+info)}
  if(row.estado==='pendiente')return {pendiente:true,titulo:'Verificando pago',detalle:base+'. Espera la confirmación de Flow antes de intentar otro pago.'}
  return {titulo:'Pago no completado',detalle:base+'. Si se descontó dinero, escríbenos antes de volver a pagar.'}
 }
 async function flow(path,fields){
  if(!activo)throw Error('Flow inactivo')
  const params={apiKey:FLOW_KEY,...fields}
  const sign=Object.keys(params).sort().map(k=>k+params[k]).join('')
  const body=new URLSearchParams({...params,s:createHmac('sha256',FLOW_SECRET).update(sign).digest('hex')})
  const post=path==='create'
  const res=await request('https://'+flowHost+'/api/payment/'+path+(post?'':'?'+body),{method:post?'POST':'GET',body:post?body:undefined,signal:AbortSignal.timeout(10000),redirect:'error'})
  if(!res.ok)throw Error('Error en Flow')
  return res.json()
 }
 async function cobrar(id){
  const row=get('id',id)
  if(!row||!db.prepare("UPDATE pedidos SET estado='creando' WHERE id=? AND estado IN ('nuevo','horario')").run(id).changes)throw Error('Solicitud no disponible')
  const {servicio,email}=JSON.parse(row.datos)
  try{
   const data=await flow('create',{commerceOrder:id,subject:servicios[servicio].nombre,currency:'CLP',amount:String(row.monto),email,urlConfirmation:SITE_URL+'/api/flow/confirmar',urlReturn:SITE_URL+'/api/flow/volver'})
   const url=new URL(data.url)
   if(url.protocol!=='https:'||!url.hostname.endsWith('.flow.cl')||!data.token||!data.flowOrder)throw Error('Respuesta de Flow inválida')
   url.searchParams.set('token',data.token)
   db.prepare("UPDATE pedidos SET estado='pendiente',token=?,flowid=? WHERE id=?").run(data.token,String(data.flowOrder),id)
   return {url:url.href}
  }catch(e){db.prepare('UPDATE pedidos SET estado=? WHERE id=?').run(row.estado==='horario'?'horario':'error',id);throw e}
 }
 async function crear(datos,audio){
  if(!activo)throw Error('Flow inactivo')
  const monto=validar(datos)
  if(audio?!mp3(audio):datos.horas!=='0')throw Error('MP3 inválido')
  const id='LM-'+randomBytes(7).toString('hex'),ref=randomBytes(24).toString('hex'),now=clock()
  const manual=datos.horas==='24'&&tarde(new Date(now))
  db.prepare('INSERT INTO pedidos(id,ref,datos,monto,creado,estado,audio) VALUES(?,?,?,?,?,?,?)').run(id,ref,JSON.stringify(datos),monto,now,manual?'horario':'nuevo',audio||null)
  if(manual){aviso(id,'confirmar_horario',now);return resumen(get('id',id))}
  return cobrar(id)
 }
 async function confirmar(token){
  const row=get('token',token)
  if(!row)throw Error('Token desconocido')
  if(row.estado==='pagado')return row.ref
  const data=await flow('getStatus',{token})
  if(data.commerceOrder!==row.id||data.currency!=='CLP'||Number(data.amount)!==row.monto||String(data.flowOrder)!==row.flowid)throw Error('Pago inconsistente')
  const now=clock(),hours=Number(JSON.parse(row.datos).horas)
  const due=hours?now+hours*3600000:null
  if(Number(data.status)===2){
   db.exec('BEGIN IMMEDIATE')
   try{
    if(db.prepare("UPDATE pedidos SET estado='pagado',pagado=?,vence=? WHERE id=? AND pagado IS NULL").run(now,due,row.id).changes){
     aviso(row.id,'pago_confirmado',now)
     if(due)aviso(row.id,'entrega_en_una_hora',due-3600000)
    }
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
  }else if([3,4].includes(Number(data.status)))db.prepare("UPDATE pedidos SET estado='cancelado' WHERE id=? AND pagado IS NULL").run(row.id)
  return row.ref
 }
 let busy=false
 async function notificar(){
  if(busy||!RO_WEBHOOK?.startsWith('https://')||!RO_SECRET)return
  busy=true
  try{
   for(const item of db.prepare('SELECT * FROM avisos WHERE enviado IS NULL AND enviar<=? ORDER BY enviar LIMIT 20').all(clock())){
    const row=get('id',item.id),d=JSON.parse(row.datos)
    const body={evento:item.evento,prueba:!live,pedido:row.id,contacto:correo,artista:d.artista,cancion:d.titulo,servicio:servicios[d.servicio].nombre,plazo:plazo[d.horas],monto:row.monto,entregaChile:row.vence?fecha(row.vence):null,entregaUTC:row.vence?new Date(row.vence).toISOString():null}
    try{
     const res=await request(RO_WEBHOOK,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),headers:{'Content-Type':'application/json','Authorization':'Bearer '+RO_SECRET,'Idempotency-Key':row.id+'-'+item.evento},body:JSON.stringify(body)})
     if(res.ok)db.prepare('UPDATE avisos SET enviado=? WHERE id=? AND evento=?').run(clock(),row.id,item.evento)
    }catch{console.warn('Aviso pendiente',row.id)}
   }
  }finally{busy=false}
 }
 return {activo,crear,confirmar,cobrar,notificar,estado:ref=>resumen(get('ref',ref)),cerrar:()=>db.close(),
 listar:()=>db.prepare('SELECT id,estado,datos,monto,vence FROM pedidos ORDER BY creado DESC').all(),
 exportar(id){const row=db.prepare("SELECT audio FROM pedidos WHERE id=? AND estado='pagado'").get(id);if(!row?.audio)throw Error('Sin audio disponible');writeFileSync(join(dir,id+'.mp3'),row.audio,{flag:'wx',mode:0o600})},
 limpiar:()=>db.prepare("UPDATE pedidos SET audio=NULL WHERE estado IN ('cancelado','error') AND creado<?").run(clock()-86400000)}
}
