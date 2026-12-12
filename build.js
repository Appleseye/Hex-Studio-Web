import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {cpSync,readFileSync,writeFileSync} from 'node:fs'
cpSync('site','dist',{recursive:true})
const libs=['three','manifold-3d','fflate','lucide','@fontsource-variable/space-grotesk']
writeFileSync('dist/licenses.txt',libs.map(n=>n+'\n'+readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n\n'))
cpSync('node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2','dist/display.woff2')
cpSync('node_modules/manifold-3d/manifold.wasm','dist/manifold.wasm')
await build({entryPoints:['app.js','worker.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*'],loader:{'.scad':'text'}})
let html=readFileSync('dist/index.html','utf8')
for(const file of ['style.css','app.js']){
 const version=createHash('sha256').update(readFileSync('dist/'+file)).digest('hex').slice(0,12)
 html=html.replace(file,file+'?v='+version)
}
writeFileSync('dist/index.html',html)
