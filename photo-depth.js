import {analysisSize} from './depth-relief.js'

// Only one photo is ever in flight. A new photo, cancellation or a closed
// dialog releases the worker and its WASM heap, even during inference.
function sidecar(src,signal){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const finish=()=>{
   const data=script.bytes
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
 if(offline.embedded)return offline.embedded
 const wasm=await sidecar(offline.wasm,signal)
 signal.throwIfAborted()
 const model=await sidecar(offline.model,signal)
 return {model,wasm}
}

export async function photoDepth(source,signal,progress){
 // Infer once per source. Zooming and panning crop both aligned maps.
 const compact=matchMedia('(max-width: 700px)').matches||navigator.deviceMemory<=4
 const [width,height]=analysisSize(source.width,source.height,compact)
 const canvas=document.createElement('canvas')
 canvas.width=width
 canvas.height=height
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(source,0,0,canvas.width,canvas.height)
 const rgba=ctx.getImageData(0,0,canvas.width,canvas.height)
 const local=await assets(signal)
 signal.throwIfAborted()
 const url=local?URL.createObjectURL(new Blob([globalThis.hexDepth.worker],{type:'text/javascript'})):
  new URL('./depth-worker.js',import.meta.url)
 let worker
 try{
  worker=new Worker(url,{type:local?'classic':'module'})
  const {bytes}=await new Promise((resolve,reject)=>{
   const fail=event=>reject(Error(event?.message||'Could not run the depth worker'))
   signal.addEventListener('abort',fail,{once:true})
   worker.onerror=worker.onmessageerror=fail
   worker.onmessage=({data})=>{
    if(data.stage)progress(data.stage)
    else if(data.error)fail(data)
    else resolve(data)
   }
   worker.postMessage({rgba,local},[rgba.data.buffer])
  })
  const map=ctx.createImageData(canvas.width,canvas.height)
  for(let i=0;i<bytes.length;i++){
   map.data.fill(bytes[i],4*i,4*i+3)
   map.data[4*i+3]=255
  }
  ctx.putImageData(map,0,0)
  canvas.depthVersion=2
  return canvas
 }finally{
  worker?.terminate()
  if(local)URL.revokeObjectURL(url)
 }
}
