import {createServer} from 'node:http'
import {existsSync,createReadStream,statSync} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import {tienda,validar,mp3} from './pedidos.mjs'
process.umask(0o077)
if(existsSync('.env.local'))process.loadEnvFile('.env.local')
const shop=tienda(process.env)
const [action,id]=process.argv.slice(2)
if(action){
 if(action==='pedidos')console.table(shop.listar())
 else if(action==='aprobar')console.log((await shop.cobrar(id)).url)
 else if(action==='audio')shop.exportar(id)
 else throw Error('Acción desconocida')
 shop.cerrar()
 process.exit(0)
}
const dist=resolve('dist')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4','.svg':'image/svg+xml'}
const port=Number(process.env.PORT||4390)
const origins=new Set(['http://127.0.0.1:'+port,'http://localhost:'+port,process.env.SITE_URL].filter(Boolean))
const counts=new Map()
let uploads=0
async function bytes(req,max){
 const chunks=[]
 let size=0
 for await(const chunk of req){
  size+=chunk.length
  if(size>max)throw Error('Tamaño excedido')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks)
}
const server=createServer(async(req,res)=>{
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
 const error=(status,msg)=>send(status,{error:msg})
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 try{
 const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
 if(req.method==='GET'&&path==='/api/disponibilidad')return send(200,{activo:shop.activo})
 if(req.method==='GET'&&/^\/api\/estado\/[a-f0-9]{48}$/.test(path))return send(200,shop.estado(path.split('/').pop()))
 if(req.method==='POST'&&path==='/api/pedidos'){
  if(!origins.has(req.headers.origin))return error(403,'Origen inválido.')
  if(!shop.activo)return error(503,'Flow todavía no está habilitado.')
  if(!req.headers['content-type']?.startsWith('multipart/form-data;'))return error(400,'Revisa el formato de la solicitud.')
  if(Number(req.headers['content-length'])>31*1024*1024)return error(413,'El MP3 supera el límite de 30 MB.')
  const key=req.socket.remoteAddress
  if(uploads>=3||(counts.get(key)||0)>=15)return error(429,'Espera unos minutos antes de volver a intentar.')
  counts.set(key,(counts.get(key)||0)+1)
  uploads++
  try{
   const form=await new Response(await bytes(req,31*1024*1024),{headers:{'Content-Type':req.headers['content-type']}}).formData()
   const datos=Object.fromEntries(['artista','nombre','titulo','email','servicio','horas'].map(k=>[k,typeof form.get(k)==='string'?form.get(k).trim():'']))
   try{validar(datos)}catch{return error(400,'Revisa los datos y el plazo seleccionado.')}
   const file=form.get('audio')
   const audio=file?.size?Buffer.from(await file.arrayBuffer()):null
   if(audio?(!/\.mp3$/i.test(file.name)||!mp3(audio)):datos.horas!=='0')return error(400,'Selecciona un archivo MP3 válido de hasta 30 MB.')
   const result=await shop.crear(datos,audio)
   send(200,result)
   void shop.notificar()
   return
  }finally{uploads--}
 }
 if(req.method==='POST'&&['/api/flow/confirmar','/api/flow/volver'].includes(path)){
  const token=new URLSearchParams((await bytes(req,8192)).toString()).get('token')
  if(!token||!shop.activo)return error(400,'Solicitud inválida.')
  const ref=await shop.confirmar(token)
  if(path.endsWith('/volver')){res.writeHead(303,{Location:'/#estado?pedido='+ref,'Cache-Control':'no-store'});res.end()}
  else send(200,{ok:true})
  void shop.notificar()
  return
 }
 if(!['GET','HEAD'].includes(req.method))return error(405,'Método no disponible.')
 const file=resolve(dist,'.'+path+(path.endsWith('/')?'index.html':''))
 const type=types[extname(file)]
 if(!file.startsWith(dist+sep)||!type||!existsSync(file)||!statSync(file).isFile())return error(404,'No encontrado.')
 res.setHeader('Content-Type',type)
 res.setHeader('Content-Length',statSync(file).size)
 if(req.method==='HEAD')return res.end()
 createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 }catch{return error(502,'No pudimos verificar la operación. Antes de repetir el pago, consulta a teomusicrecords@gmail.com.')}
})
setInterval(()=>counts.clear(),60000).unref()
setInterval(()=>{shop.limpiar();void shop.notificar()},60000).unref()
server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Línea Melódica',port,shop.activo?'Flow configurado':'Cobros desactivados'))
