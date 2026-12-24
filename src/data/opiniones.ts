export interface Opinion {
 id:number; artista:string; rol:string; cancion:string; opinion:string
 estado:'pendiente'|'aprobada'|'rechazada'|'privada'
}
export async function opiniones(accion:string,datos?:Record<string,unknown>){
 const response=await fetch('/api/opiniones.php?accion='+accion,{
  method:datos?'POST':'GET',cache:'no-store',
  headers:{'Content-Type':'application/json','X-Linea':'1'},
  body:datos?JSON.stringify(datos):undefined
 })
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Servicio no disponible. Intenta de nuevo o escribe a teomusicrecords@gmail.com.')
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'No se pudo completar la operación.')
 return result
}
