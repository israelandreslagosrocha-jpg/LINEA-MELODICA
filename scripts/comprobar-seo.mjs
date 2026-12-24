import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sitio,guias} from '../src/data/guias.mjs'
const read=p=>readFileSync('dist/'+p,'utf8')
const urls=[...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1])
assert.deepEqual(urls,[sitio+'/',...guias.map(g=>sitio+'/'+g.slug+'/')])
assert.ok(read('robots.txt').includes('Sitemap: '+sitio+'/sitemap.xml'))
const titles=new Set()
for(const url of urls){
 const html=read(new URL(url).pathname+'index.html')
 assert.ok(html.includes('rel="canonical" href="'+url+'"'),url)
 assert.ok(!html.includes('noindex'))
 assert.equal(html.match(/<h1[ >]/g)?.length,1,url)
 assert.ok(html.includes('name="description"'))
 const title=html.match(/<title>(.+?)<\/title>/)?.[1]
 assert.ok(title&&!titles.has(title))
 titles.add(title)
 const schema=JSON.parse(html.match(/application\/ld\+json">([^<]+)/)[1])
 assert.ok(schema['@graph'].some(x=>x['@type']==='WebPage'&&x.url===url))
}
for(const p of ['admin','opinion'])assert.ok(read(p+'/index.html').includes('noindex'))
console.log('SEO verificado en '+urls.length+' páginas públicas')
const portada=read('index.html')
assert.ok(portada.includes('href="#ejemplo"') && portada.includes('id="ejemplo"'))
assert.ok(portada.includes('flowers_qq8gaf.png'))
assert.equal(portada.match(/data-area="/g)?.length,9)
