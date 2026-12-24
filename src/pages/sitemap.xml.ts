import {sitio,guias} from '../data/guias.mjs'
export const GET=()=>new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/',...guias.map(g=>'/'+g.slug+'/')].map(p=>'<url><loc>'+sitio+p+'</loc></url>').join('')+'</urlset>',{headers:{'Content-Type':'application/xml'}})
