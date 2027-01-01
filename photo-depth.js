import {analysisSize} from './depth-relief.js'
import {prepareDepth,depthThreads} from './depth-performance.js'

// Only one photo is ever in flight. A new photo, cancellation or a closed
// dialog releases the worker and its WASM heap, even during inference.
function sidecar(src,signal){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const finish=()=>{
   const data=script.bytes
   script.bytes=null
   script.remove()
   signal.removeEventListener('abort',finish)
   if(data&&!signal.aborted)resolve(data)
   else reject(Error('Local depth asset unavailable: '+src))
  }
  script.onload=script.onerror=finish
  signal.addEventListener('abort',finish,{once:true})
  script.src=src
  document.head.append(script)
 })
}
async function assets(signal){
 const offline=globalThis.hexDepth
 if(!offline)return
 // Decode one sidecar at a time. Transfer the buffers instead of copying
 // both base64 strings into the worker and keeping four large copies alive.
 async function read(name){
  const data=offline.embedded?.[name]??await sidecar(offline[name],signal)
  signal.throwIfAborted()
  return offline.decode(data)
 }
 const wasm=await read('wasm')
 const model=await read('model')
 return {model,wasm}
}

// Import, the editor and subject selection share one inference slot. An
// interrupted renderer can leave a flag in this tab, never any photo data.
const marker='hexStudio:depthPending'
let compactRetry=false,serialOnly=false,active
try{compactRetry=sessionStorage.getItem(marker)==='1'}catch{}
// Browsers can also throw synchronously when site storage is disabled.
if(!compactRetry&&typeof window!=='undefined')prepareDepth().catch(()=>{})
export async function photoDepth(source,signal,progress,refine=false){
 while(active)await active
 signal.throwIfAborted()
 let release
 active=new Promise(done=>{release=done})
 try{
  try{sessionStorage.setItem(marker,'1')}catch{}
  const threads=depthThreads(navigator,{isolated:globalThis.crossOriginIsolated,
   shared:typeof SharedArrayBuffer==='function',offline:!!globalThis.hexDepth,recovery:compactRetry||serialOnly})
  try{return await infer(source,signal,progress,refine,threads)}
  catch(e){
   if(signal.aborted||threads===1||!e?.retrySerial)throw e
   // The first worker is already terminated. Retry just once with an
   // independent WASM heap and avoid a broken worker pool for this tab.
   serialOnly=true
   return await infer(source,signal,progress,refine,1)
  }
 }finally{
  try{sessionStorage.removeItem(marker)}catch{}
  active=null
  release()
 }
}

async function infer(source,signal,progress,refine,threads){
 // Infer once per source. Zooming and panning crop both aligned maps.
 const compact=compactRetry||navigator.deviceMemory<=4||
  (matchMedia('(max-width: 700px)').matches&&!(navigator.deviceMemory>=8&&navigator.hardwareConcurrency>=8))
 const [width,height]=analysisSize(source.width,source.height,compact,refine)
 const canvas=document.createElement('canvas')
 canvas.width=width
 canvas.height=height
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(source,0,0,canvas.width,canvas.height)
 const rgba=ctx.getImageData(0,0,canvas.width,canvas.height)
 const local=await assets(signal)
 signal.throwIfAborted()
 const url=local?URL.createObjectURL(new Blob([globalThis.hexDepth.worker],{type:'text/javascript'})):
  new URL('./depth-worker.js',import.meta.url)
 let worker,abort,timer
 try{
  worker=new Worker(url,{type:local?'classic':'module'})
  const {bytes,terrain}=await new Promise((resolve,reject)=>{
   let preparing=false
   const fail=event=>reject(Object.assign(Error(event?.message||'Could not run the depth worker'),{retrySerial:preparing}))
   abort=()=>reject(signal.reason)
   signal.addEventListener('abort',abort,{once:true})
   worker.onerror=worker.onmessageerror=fail
   worker.onmessage=({data})=>{
    if(data.stage){
     if(threads>1){
      clearTimeout(timer)
      preparing=true
      timer=setTimeout(fail,data.stage==='preparing'?15000:45000)
     }
     progress(data.threads>1?'estimating-'+data.threads:data.stage)
    }
    else if(data.error)fail(data)
    else resolve(data)
   }
   const transfer=[rgba.data.buffer]
   if(local)transfer.push(local.model.buffer,local.wasm.buffer)
   worker.postMessage({rgba,local,threads},transfer)
  })
  const map=ctx.createImageData(canvas.width,canvas.height)
  function write(target,values){
   const pixels=map.data
   for(let i=0,j=0;i<values.length;i++,j+=4){
    pixels[j]=pixels[j+1]=pixels[j+2]=values[i]
    pixels[j+3]=255
   }
   target.putImageData(map,0,0)
  }
  write(ctx,bytes)
  canvas.terrain=document.createElement('canvas')
  canvas.terrain.width=width
  canvas.terrain.height=height
  write(canvas.terrain.getContext('2d'),terrain)
  canvas.depthVersion=2
  canvas.canRefine=!refine
  return canvas
 }finally{
  clearTimeout(timer)
  if(abort)signal.removeEventListener('abort',abort)
  worker?.terminate()
  if(local)URL.revokeObjectURL(url)
 }
}
