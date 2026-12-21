import {estimateDepth} from './depth-model.js'

// Only static engine assets travel over the network. The input and depth
// buffer stay inside this worker and its parent tab.
async function asset(path,encoded){
 if(encoded){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
  const raw=atob(encoded),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes
 }
 const response=await fetch(new URL(path,import.meta.url),{cache:'force-cache',credentials:'omit'})
 if(!response.ok)throw Error('Missing depth engine')
 return new Uint8Array(await response.arrayBuffer())
}
onmessage=async({data:{rgba,local}})=>{
 try{
  const [model,wasm]=await Promise.all([asset('./depth-small.onnx',local?.model),asset('./depth-runtime.wasm',local?.wasm)])
  postMessage({stage:'preparing'})
  const result=await estimateDepth(rgba,model,wasm,()=>postMessage({stage:'estimating'}))
  postMessage(result,[result.bytes.buffer])
 }catch(e){
  console.warn('Depth model unavailable',e)
  postMessage({error:true})
 }
}
