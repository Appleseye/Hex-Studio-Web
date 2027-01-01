import {build} from 'esbuild'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {rmSync,cpSync,readFileSync,writeFileSync,existsSync,mkdirSync,statSync} from 'node:fs'
const studioOnly=process.argv.includes('--studio-only')
if(studioOnly)process.env.GOMAXPROCS='1'
const stepPath='node_modules/replicad-opencascadejs/dist/replicad_single.wasm'
// Use the same content signature for the offline and hosted STEP engines.
let stepFile
rmSync('dist/engine.scad',{force:true})
if(studioOnly){
 mkdirSync('dist',{recursive:true})
 for(const file of ['style.css','mark.svg','vortex.jpg','caldera.jpg','drift.jpg'])cpSync('site/'+file,'dist/'+file)
}else cpSync('site','dist',{recursive:true,filter:path=>path!==join('site','index.html')})
const libs=['three','manifold-3d','fflate','lucide','replicad','replicad-opencascadejs','@fontsource-variable/space-grotesk']
const extraLibs=['flatbush','opentype.js'].map(n=>n+'\n'+readFileSync(join(dirname(fileURLToPath(import.meta.resolve('replicad'))),'../..',n,'LICENSE'),'utf8'))
writeFileSync('dist/licenses.txt',extraLibs.join('\n\n')+'\n'+libs.map(n=>n+'\n'+readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n\n'))
const depthModel=readFileSync('depth-assets/depth-v2-small-u8.onnx')
if(createHash('sha256').update(depthModel).digest('hex')!=='fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d')throw Error('Depth model checksum mismatch')
const depthRuntime=readFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')
const depthCredits=['README.md','Apache-2.0.txt','ort-LICENSE.txt'].map(file=>readFileSync('depth-assets/'+file,'utf8'))
writeFileSync('dist/licenses.txt',[readFileSync('dist/licenses.txt','utf8'),...depthCredits].join('\n\n'))
const depthWorker=(await build({entryPoints:['depth-worker.js'],format:'esm',bundle:true,minify:true,external:['node:*'],write:false})).outputFiles[0].text
const depthFiles={}
// Emscripten must start its own module in nested workers. Re-entering
// depth-worker.js there would overwrite its message handler.
cpSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs','dist/depth-threads.js')
cpSync('studio-isolation.js','dist/studio-isolation.js')
let webDepth=depthWorker.replace('./depth-threads.js','./'+publish('depth-threads.js'))
for(const [key,file,bytes] of [['model','depth-small.onnx',depthModel],['wasm','depth-runtime.wasm',depthRuntime]]){
 const hash=createHash('sha256').update(bytes).digest('hex').slice(0,12)
 const name=file.replace('.', '.'+hash+'.')
 if(!studioOnly||statSync('dist/'+name,{throwIfNoEntry:false})?.size!==bytes.length)writeFileSync('dist/'+name,bytes)
 webDepth=webDepth.replace('./'+file,'./'+name)
 depthFiles[key]='depth-'+hash+'.js'
}
writeFileSync('dist/depth-worker.js',webDepth)
cpSync('node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2','dist/display.woff2')
cpSync('node_modules/manifold-3d/manifold.wasm','dist/manifold.wasm')
if(!studioOnly)cpSync(stepPath,'dist/replicad_single.wasm')
await build({entryPoints:['step.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*']})
const bench=await build({entryPoints:['inspect.js'],bundle:true,format:'esm',write:false,minify:true})
const define={JIG_SOURCE:JSON.stringify('/*\n'+readFileSync('node_modules/three/LICENSE','utf8')+'\n*/\n'+bench.outputFiles[0].text)}
// The jig bench contains another copy of Three. Only embed it in offline
// workers. Hosted exports fetch this module when they include a jig viewer.
writeFileSync('dist/jig-viewer.js','export default '+define.JIG_SOURCE)
await build({define:{JIG_URL:JSON.stringify('./jig-viewer.js')},entryPoints:['app.js','worker.js'],outdir:'dist',format:'esm',bundle:true,minify:true,external:['node:*','./step.js','./jig-viewer.js']})
// Static hosting caches each URL independently, including dynamic imports.
function publish(file){
 const step=file==='replicad_single.wasm'
 const bytes=readFileSync(step?stepPath:'dist/'+file)
 if(!bytes.length)throw Error('Empty asset '+file)
 const hash=createHash('sha256').update(bytes).digest('hex').slice(0,12)
 const target=file.replace(/(\.[^.]+)$/,'.'+hash+'$1')
 if(step)stepFile='cnc-'+hash+'.js'
 if(!studioOnly||statSync('dist/'+target,{throwIfNoEntry:false})?.size!==bytes.length)writeFileSync('dist/'+target,bytes)
 return target
}
function versionDependency(entry,file){
 const path='dist/'+entry,js=readFileSync(path,'utf8')
 const next=js.replaceAll(file,publish(file))
 if(next===js)throw Error('Missing asset '+file+' in '+entry)
 writeFileSync(path,next)
}
versionDependency('step.js','replicad_single.wasm')
versionDependency('worker.js','manifold.wasm')
versionDependency('worker.js','./step.js')
versionDependency('worker.js','./jig-viewer.js')
versionDependency('app.js','./worker.js')
versionDependency('app.js','./depth-worker.js')
versionDependency('style.css','display.woff2')
const template=readFileSync('studio.html','utf8')
const label=template.match(/<span class="version">(V[0-9.]+)<\/span>/)[1]
function localReview(html,version){
 return html.replace('<title>Hex Studio · '+label+'</title>','<title>Local review '+version+' · Hex Studio</title>')
  .replace('<span class="version">'+label+'</span>','<span class="localReview">Local review<b>'+version+'</b></span>')
}
let html=template
for(const file of ['style.css','app.js']){
 html=html.replace(file,publish(file))
}
if(process.argv.includes('--local'))html=localReview(html,label)
writeFileSync('dist/index.html',html)

// Build the example independently so its models load only on the CNC page.
if(!studioOnly){
 await build({entryPoints:['cnc-viewer.js'],outfile:'dist/cnc/viewer.js',format:'esm',bundle:true,minify:true})
 await import('./cnc-example.js')
 const example='dist/cnc/index.html'
 writeFileSync(example,readFileSync(example,'utf8').replace('src="viewer.js"', 'src="'+publish('cnc/viewer.js').slice(4)+'"'))
}

const review=process.argv.includes('--review')
let exampleData=''
if(review&&process.argv.includes('--local')&&process.env.HEX_REVIEW_DESIGN){
 const {restoreDesign}=await import('./model.js')
 const example=JSON.parse(readFileSync(process.env.HEX_REVIEW_DESIGN,'utf8'))
 restoreDesign(example)
 const defaults={example,inch:process.env.HEX_REVIEW_UNITS!=='mm'}
 exampleData='<script type="application/json" id="reviewDefaults">'+JSON.stringify(defaults).replaceAll('<','\\u003c')+'</script>'
}
// Keep one stable file URL for Chrome's local draft and history. Never ship it in dist.
{
 const offline=process.argv.indexOf('--offline')
 let path=offline===-1?null:process.argv[offline+1]||'../'+label+'/Hex Studio '+label+'.html',version
 if(review){
  const dir=process.env.HEX_REVIEW_DIR||'../'+label+'/Local reviews'
  mkdirSync(dir,{recursive:true})
  const revision=process.argv.find(arg=>arg.startsWith('--revision='))
  if(revision){
   if(!process.argv.includes('--local')||!/^--revision=\d{2,3}[a-z]?$/.test(revision))throw Error('Expected a local review number such as 07 or 04a.')
   version=label+' - '+revision.split('=')[1]
   path=dir+'/Hex Studio - Local review '+version+'.html'
  }else{
   let n=0
   do{
    version=label+' - '+String(++n).padStart(2,'0')
    path=dir+'/Hex Studio - Local review '+version+'.html'
   }while(existsSync(path))
  }
 }
 const data=(name,type)=>'data:'+type+';base64,'+readFileSync('dist/'+name).toString('base64')
 const embed=src=>'decodeWasm("'+readFileSync('dist/'+src).toString('base64')+'")'
 const decode='const decodeWasm=s=>{if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);const v=atob(s),a=new Uint8Array(v.length);for(let i=0;i<a.length;i++)a[i]=v.charCodeAt(i);return a};'
 const inline=await build({define,entryPoints:['worker.js'],format:'esm',bundle:true,minify:true,external:['node:*'],write:false})
 const worker='globalThis.embeddedWasm='+embed('manifold.wasm')+';'+inline.outputFiles[0].text.replaceAll('import.meta.url','self.location.href')
 // Portable exports may include large engines and example designs.
 // Keep them separate from the stable Chrome URL that stores local drafts.
 writeStudio(false)
 if(path)writeStudio(true)
 // Only redirect once the local copy exists.
 writeFileSync('local/open.js','location.replace(new URL("index.html",document.currentScript.src).href+location.search+location.hash)\n')
 function writeStudio(portable){
  // Chrome file URLs cannot fetch adjacent weights. Load the two classic
  // scripts only when requested, or embed them for single-file copies.
  // Use the same self-contained classic blob as the offline geometry worker.
  // file:// origins cannot rely on module loading or a relative import base.
  const depth={worker:depthWorker.replaceAll('import.meta.url','self.location.href'),...depthFiles}
  mkdirSync('local',{recursive:true})
  if(portable)depth.embedded={wasm:depthRuntime.toString('base64'),model:depthModel.toString('base64')}
  else for(const [key,bytes] of [['model',depthModel],['wasm',depthRuntime]]){
   const dest='local/'+depthFiles[key],prefix='document.currentScript.bytes="'
   if(statSync(dest,{throwIfNoEntry:false})?.size!==prefix.length+4*Math.ceil(bytes.length/3)+2)
    writeFileSync(dest,prefix+bytes.toString('base64')+'";')
  }
  const step=portable?'globalThis.stepWasm=()=>decodeWasm("'+readFileSync(stepPath,'base64')+'");':'globalThis.localCAD=decodeWasm;'
  const page=template
   .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+readFileSync('site/style.css','utf8').replace('display.woff2',data('display.woff2','font/woff2'))+'</style>')
   .replaceAll('mark.svg',data('mark.svg','image/svg+xml'))
   .replace('<script type="module" src="app.js"></script>',()=>(portable?exampleData:'')+'<script type="module">'+
    decode+'globalThis.hexDepth='+JSON.stringify(depth).replaceAll('<','\\u003c')+';globalThis.hexDepth.decode=decodeWasm;'+
    (portable?'':'globalThis.localStepFile='+JSON.stringify(stepFile)+';')+
    'globalThis.offlineWorker=URL.createObjectURL(new Blob(['+JSON.stringify(decode+step+worker).replaceAll("<","\\u003c")+'],{type:"text/javascript"}));globalThis.thumbs='+JSON.stringify(Object.fromEntries(['Vortex','Caldera','Drift'].map(n=>[n,data(n.toLowerCase()+'.jpg','image/jpeg')])))+';globalThis.credits="'+data('licenses.txt','text/plain')+'";'+readFileSync('dist/app.js','utf8')+'</script>')
  const prefix='globalThis.localStepData="'
  if(!portable&&statSync('local/'+stepFile,{throwIfNoEntry:false})?.size!==prefix.length+4*Math.ceil(statSync(stepPath).size/3)+2){
   writeFileSync('local/'+stepFile,prefix+readFileSync(stepPath,'base64')+'";')
  }
  if(portable){
   mkdirSync(dirname(path),{recursive:true})
   writeFileSync(path,review?localReview(page,version):page,review?{flag:'wx'}:{})
   console.log(path)
  }else writeFileSync('local/index.html',localReview(page,label))
 }
}
