import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import handler from '../api/opiniones.js'

test('El formulario no controla el estado y la moderación exige sesión',async t=>{
 process.env.OPINIONES_HASH=createHash('sha256').update('prueba').digest('hex')
 const calls=[]
 t.mock.method(globalThis,'fetch',async (_,init)=>{
  const data=JSON.parse(init.body)
  calls.push(data)
  return Response.json(data.accion==='limite'?1:[])
 })
 async function post(accion,body,cookies={}){
  const res={code:200,setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(){}}
  await handler({method:'POST',headers:{'x-linea':'1','content-type':'application/json'},socket:{remoteAddress:'localhost'},query:{accion},body,cookies},res)
  return res
 }
 const decision={estado:'aprobada',id:1}
 assert.equal((await post('moderar',decision)).code,401)
 assert.equal((await post('entrar',{clave:'invalida'})).code,401)
 assert.equal((await post('enviar',{artista:'Test',rol:'Artista',opinion:'Test',permiso:'true',...decision})).code,201)
 assert.deepEqual(calls.at(-1).datos,{artista:'Test',rol:'Artista',opinion:'Test',cancion:'',permiso:false})
 const login=await post('entrar',{clave:'prueba'})
 const cookie=login['Set-Cookie'].split(';')[0].split('=')[1]
 assert.equal((await post('moderar',decision,{'__Host-lm':cookie})).code,200)
 assert.equal(calls.at(-1).accion,'moderar')
})
