import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {rmSync,cpSync,readFileSync,writeFileSync} from 'node:fs'
rmSync('dist/engine.scad',{force:true})
cpSync('site','dist',{recursive:true})
const libs=['three','manifold-3d','fflate','lucide','@fontsource-variable/space-grotesk']
writeFileSync('dist/licenses.txt',libs.map(n=>n+'\n'+readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n\n'))
cpSync('node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2','dist/display.woff2')
cpSync('node_modules/manifold-3d/manifold.wasm','dist/manifold.wasm')
await build({entryPoints:['app.js','worker.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*']})
let html=readFileSync('dist/index.html','utf8')
for(const file of ['style.css','app.js']){
 const version=createHash('sha256').update(readFileSync('dist/'+file)).digest('hex').slice(0,12)
 html=html.replace(file,file+'?v='+version)
}
writeFileSync('dist/index.html',html)

if(process.argv.includes('--offline')){
 const data=(name,type)=>'data:'+type+';base64,'+readFileSync('dist/'+name).toString('base64')
 const embed=(src)=>'Uint8Array.from(atob("'+readFileSync('dist/'+src).toString('base64')+'"),c=>c.charCodeAt(0))'
 const worker='globalThis.embeddedWasm='+embed('manifold.wasm')+';'+readFileSync('dist/worker.js','utf8').replaceAll('import.meta.url','self.location.href')
 const page=readFileSync('site/index.html','utf8')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+readFileSync('dist/style.css','utf8').replace('display.woff2',data('display.woff2','font/woff2'))+'</style>')
  .replaceAll('mark.svg',data('mark.svg','image/svg+xml'))
  .replace('<script type="module" src="app.js"></script>',()=>'<script type="module">globalThis.offlineWorker=URL.createObjectURL(new Blob([atob("'+Buffer.from(worker).toString('base64')+'")],{type:"text/javascript"}));globalThis.thumbs='+JSON.stringify(Object.fromEntries(['Vortex','Caldera','Drift'].map(n=>[n,data(n.toLowerCase()+'.jpg','image/jpeg')])))+';globalThis.credits="'+data('licenses.txt','text/plain')+'";'+readFileSync('dist/app.js','utf8')+'</script>')
 writeFileSync('../V6/Hex Studio V6.html',page)
}
