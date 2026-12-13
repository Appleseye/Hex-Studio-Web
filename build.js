import {build} from 'esbuild'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {rmSync,cpSync,readFileSync,writeFileSync} from 'node:fs'
rmSync('dist/engine.scad',{force:true})
cpSync('site','dist',{recursive:true})
const libs=['three','manifold-3d','fflate','lucide','replicad','replicad-opencascadejs','@fontsource-variable/space-grotesk']
const extraLibs=['flatbush','opentype.js'].map(n=>n+'\n'+readFileSync(join(dirname(fileURLToPath(import.meta.resolve('replicad'))),'../..',n,'LICENSE'),'utf8'))
writeFileSync('dist/licenses.txt',extraLibs.join('\n\n')+'\n'+libs.map(n=>n+'\n'+readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n\n'))
cpSync('node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2','dist/display.woff2')
cpSync('node_modules/manifold-3d/manifold.wasm','dist/manifold.wasm')
cpSync('node_modules/replicad-opencascadejs/dist/replicad_single.wasm','dist/replicad_single.wasm')
await build({entryPoints:['step.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*']})
await build({entryPoints:['app.js','worker.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*','./step.js']})
let html=readFileSync('dist/index.html','utf8')
for(const file of ['style.css','app.js']){
 const version=createHash('sha256').update(readFileSync('dist/'+file)).digest('hex').slice(0,12)
 html=html.replace(file,file+'?v='+version)
}
writeFileSync('dist/index.html',html)

if(process.argv.includes('--offline')){
 const data=(name,type)=>'data:'+type+';base64,'+readFileSync('dist/'+name).toString('base64')
 const embed=(src)=>'Uint8Array.from(atob("'+readFileSync('dist/'+src).toString('base64')+'"),c=>c.charCodeAt(0))'
 const inline=await build({entryPoints:['worker.js'],format:'esm',bundle:true,minify:true,external:['node:*'],write:false})
 const worker='globalThis.stepWasm='+embed('replicad_single.wasm')+';globalThis.embeddedWasm='+embed('manifold.wasm')+';'+inline.outputFiles[0].text.replaceAll('import.meta.url','self.location.href')
 const page=readFileSync('site/index.html','utf8')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+readFileSync('dist/style.css','utf8').replace('display.woff2',data('display.woff2','font/woff2'))+'</style>')
  .replaceAll('mark.svg',data('mark.svg','image/svg+xml'))
  .replace('<script type="module" src="app.js"></script>',()=>'<script type="module">globalThis.offlineWorker=URL.createObjectURL(new Blob([atob("'+Buffer.from(worker).toString('base64')+'")],{type:"text/javascript"}));globalThis.thumbs='+JSON.stringify(Object.fromEntries(['Vortex','Caldera','Drift'].map(n=>[n,data(n.toLowerCase()+'.jpg','image/jpeg')])))+';globalThis.credits="'+data('licenses.txt','text/plain')+'";'+readFileSync('dist/app.js','utf8')+'</script>')
 writeFileSync('../V6/Hex Studio V6.html',page)
}
