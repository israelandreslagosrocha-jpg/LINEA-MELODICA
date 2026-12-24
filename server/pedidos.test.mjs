import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {tienda,validar,mp3} from './pedidos.mjs'
const pedido={servicio:'melodia',horas:'24',artista:'Ejemplo',nombre:'Cliente de prueba',email:'test@example.org',titulo:'Prueba'}
test('Nueve tarifas calculadas por el servidor e importes manipulados',()=>{
 for(const [servicio,planes] of Object.entries({melodia:{24:25000,72:20000,168:15000},scd:{0:35000},crin:{0:20000},cuarteto:{72:60000,168:45000},esquema:{72:15000,168:10000}}))
 for(const [horas,amount] of Object.entries(planes))assert.equal(validar({...pedido,servicio,horas,amount:1}),amount)
 assert.throws(()=>validar({...pedido,horas:'0'}))
 assert.throws(()=>validar({...pedido,servicio:'__proto__'}))
 assert.equal(mp3(Buffer.from('ID3archivo falso')),false)
})
test('Horario de Santiago, validación de Flow, reintentos y alarma de entrega',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'lm-'))
 let now=Date.parse('2026-12-23T19:00:00Z'),order,amount=1,status=2
 const events=[]
 const mock=async(url,opts)=>{
  if(url==='https://ro.test/'){
   events.push(JSON.parse(opts.body).evento)
   return new Response('{}')
  }
  assert.ok(url.startsWith('https://sandbox.flow.cl/api/payment/'))
  if(url.endsWith('create')){
   order=opts.body.get('commerceOrder')
   assert.ok(opts.body.get('s'))
   return Response.json({flowOrder:123,token:'token',url:'https://sandbox.flow.cl/app/web/pay.php'})
  }
  return Response.json({flowOrder:123,commerceOrder:order,status,currency:'CLP',amount})
 }
 const shop=tienda({ORDER_DIR:dir,FLOW_MODE:'sandbox',FLOW_KEY:'test',FLOW_SECRET:'test',SITE_URL:'https://test.invalid',RO_WEBHOOK:'https://ro.test/',RO_SECRET:'test'},mock,()=>now)
 t.after(()=>{shop.cerrar();rmSync(dir,{recursive:true,force:true})})
 // Dos cabeceras de trama para comprobar la validación binaria, sin material musical.
 const headers=Buffer.alloc(834)
 for(const pos of [0,417])headers.set([255,251,144,0],pos)
 await assert.rejects(shop.crear(pedido,null))
 const manual=await shop.crear(pedido,headers)
 assert.match(manual.whatsapp,/56961996576/)
 assert.equal(order,undefined)
 await shop.notificar()
 const result=await shop.cobrar(shop.listar()[0].id)
 assert.match(result.url,/token=token/)
 await assert.rejects(shop.cobrar(order))
 await assert.rejects(shop.confirmar('token'))
 amount=25000;status=1
 const ref=await shop.confirmar('token')
 assert.equal(shop.estado(ref).whatsapp,undefined)
 status=2
 await Promise.all([shop.confirmar('token'),shop.confirmar('token')])
 assert.equal(shop.estado(ref).pagado,true)
 assert.equal(shop.listar()[0].vence,now+86400000)
 await shop.notificar()
 await shop.notificar()
 assert.deepEqual(events,['confirmar_horario','pago_confirmado'])
 now+=23*3600000
 await shop.notificar()
 assert.equal(events.at(-1),'entrega_en_una_hora')
})
