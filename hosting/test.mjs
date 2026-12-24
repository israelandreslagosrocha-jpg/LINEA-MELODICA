import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {mkdtempSync,mkdirSync,copyFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const root=mkdtempSync(join(tmpdir(),'linea-reviews-'))
const web=join(root,'public_html')
mkdirSync(join(web,'api'),{recursive:true})
copyFileSync('hosting/opiniones.php',join(web,'api/opiniones.php'))
const clave=randomUUID()
const php=spawn('php',['-d','disable_functions=mail','-S','127.0.0.1:8182','-t',web],{env:{...process.env,OPINIONES_HASH:createHash('sha256').update(clave).digest('hex')}})
let session=''
async function call(accion,data,status=200){
 const r=await fetch('http://127.0.0.1:8182/api/opiniones.php?accion='+accion,{headers:{cookie:session,'X-Linea':'1','Content-Type':'application/json'},method:data?'POST':'GET',body:JSON.stringify(data)})
 assert.equal(r.status,status,accion)
 for(const cookie of r.headers.getSetCookie())session=cookie.split(';')[0]
 return r.json()
}
try{
 await new Promise((resolve,reject)=>{php.stderr.once('data',resolve);php.once('error',reject)})
 for(const permiso of [true,false])await call('enviar',{artista:'Prueba',rol:'Artista',opinion:'Prueba interna',permiso},201)
 await call('moderar',{id:1,estado:'aprobada'},401)
 assert.deepEqual(await call('publicas'),[])
 const rows=await call('entrar',{clave})
 assert.equal(rows.length,2)
 await call('moderar',{id:2,estado:'aprobada'},403)
 await call('moderar',{id:1,estado:'aprobada'})
 assert.equal((await call('publicas')).length,1)
 await call('moderar',{id:1,estado:'rechazada'})
 assert.deepEqual(await call('publicas'),[])
 await call('salir',{})
 await call('lista',undefined,401)
}finally{php.kill();rmSync(root,{recursive:true,force:true})}
