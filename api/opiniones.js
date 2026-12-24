import {createHash,createHmac,timingSafeEqual} from 'node:crypto'

async function db(accion,datos={}){
 const r=await fetch('https://mdblkyavaltqfiksuieo.supabase.co/rest/v1/rpc/lm_opiniones',{
  method:'POST',headers:{apikey:process.env.LM_PUBLIC_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({token:process.env.LM_TOKEN,accion,datos}),signal:AbortSignal.timeout(9000)
 })
 if(!r.ok)throw Error('Base de datos no disponible')
 return r.json()
}
const igual=(a,b)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const error=(status,error)=>res.status(status).json({error})
 try{
  const accion=req.query.accion
  if(accion==='publicas'&&req.method==='GET')return res.json(await db('publicas'))
  if(req.method!=='POST'||req.headers['x-linea']!=='1'||!req.headers['content-type']?.startsWith('application/json'))return error(403,'Solicitud inválida.')
  const d=req.body
  if(!d||typeof d!=='object'||JSON.stringify(d).length>8192)return error(400,'Revisa el formulario.')
  const secret=process.env.OPINIONES_HASH
  if(!/^[a-f0-9]{64}$/.test(secret||''))throw Error()
  const firma=s=>createHmac('sha256',secret).update(s).digest('hex')
  if(['enviar','entrar'].includes(accion)){
   const clave=firma(accion+':'+(req.headers['x-vercel-forwarded-for']||req.socket.remoteAddress))
   if(await db('limite',{clave})>6)return error(429,'Vuelve a intentarlo en 10 minutos.')
  }
  if(accion==='enviar'){
   const datos={permiso:d.permiso===true}
   for(const [k,max] of Object.entries({artista:90,rol:20,cancion:100,opinion:450})){
    const v=typeof d[k]==='string'?d[k].trim():''
    if((!v&&k!=='cancion')||[...v].length>max)return error(400,'Revisa los campos.')
    datos[k]=v
   }
   if(!['Artista','Banda','Productor','Productora','Representante'].includes(datos.rol))return error(400,'Revisa tu rol.')
   return res.status(201).json(await db('enviar',datos))
  }
  const cookie=(v,age)=>res.setHeader('Set-Cookie','__Host-lm='+v+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age)
  if(accion==='salir'){cookie('',0);return res.json({ok:true})}
  if(accion==='entrar'){
   if(typeof d.clave!=='string'||!igual(createHash('sha256').update(d.clave).digest('hex'),secret))return error(401,'Clave incorrecta.')
   const vence=String(Date.now()+3600000)
   cookie(vence+'.'+firma(vence),3600)
   return res.json(await db('lista'))
  }
  const [fecha,sig]=(req.cookies?.['__Host-lm']||'').split('.')
  if(!(Number(fecha)>Date.now())||!sig||!igual(sig,firma(fecha)))return error(401,'Inicia sesión.')
  if(accion!=='moderar'||!Number.isInteger(d.id)||!['aprobada','rechazada'].includes(d.estado))return error(400,'Decisión inválida.')
  const result=await db('moderar',{id:d.id,estado:d.estado})
  return res.status(result.error?403:200).json(result)
 }catch{return error(503,'Servicio no disponible. Intenta de nuevo en unos minutos.')}
}
