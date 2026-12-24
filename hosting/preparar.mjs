import {mkdirSync,copyFileSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const dir='privado/hostinger'
mkdirSync(dir+'/.linea-melodica',{recursive:true,mode:0o700})
const keyPath='privado/clave-opiniones.txt'
if(!existsSync(keyPath))writeFileSync(keyPath,randomBytes(24).toString('base64url')+'\n',{mode:0o600})
const key=readFileSync(keyPath,'utf8').trim()
if(key.length<24)throw Error('Clave de administración incompleta')
writeFileSync(dir+'/.linea-melodica/admin.sha256',createHash('sha256').update(key).digest('hex'),{mode:0o600})
mkdirSync('dist/api',{recursive:true})
copyFileSync('hosting/opiniones.php','dist/api/opiniones.php')
execFileSync('zip',['-qr','-FS','../privado/lineamelodica-web.zip','.'],{cwd:'dist'})
