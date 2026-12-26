import {estimateDepth} from './depth-model.js'

// Only static engine assets travel over the network. The input and depth
// buffer stay inside this worker and its parent tab.
async function weights(){
 const response=await fetch(new URL('./depth-small.onnx',import.meta.url),{cache:'force-cache',credentials:'omit'})
 if(!response.ok)throw Error('Missing depth engine')
 return new Uint8Array(await response.arrayBuffer())
}
onmessage=async({data:{rgba,local}})=>{
 try{
  const model=local?.model??await weights()
  // Stream the versioned runtime to the compiler. Offline copies receive
  // transferred buffers instead of a network URL.
  const wasm=local?.wasm??new URL('./depth-runtime.wasm',import.meta.url).href
  postMessage({stage:'preparing'})
  const result=await estimateDepth(rgba,model,wasm,()=>postMessage({stage:'estimating'}))
  postMessage(result,[result.bytes.buffer,result.terrain.buffer])
 }catch(e){
  postMessage({error:true,message:String(e.message||e).slice(0,320)})
 }
}
