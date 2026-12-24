import { readFileSync } from 'node:fs'
export function getStaticPaths() {
 if (process.env.PREVIEW_PARTITURAS !== '1') return []
 const ids = Object.values(JSON.parse(readFileSync('privado/cabeceras.json','utf8'))) as string[]
 return ids.filter(id=>/^lm-\d+$/.test(id)).map(id=>({params:{id}}))
}
export function GET({params}:{params:{id:string}}) {
 return new Response(new Uint8Array(readFileSync('privado/para-cloudinary/'+params.id+'.png')), {headers:{'Content-Type':'image/png'}})
}
