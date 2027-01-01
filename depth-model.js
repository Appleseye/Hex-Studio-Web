// Depth Anything V2 Small, ONNX Community's 8-bit weights. Each request
// owns one session in a dedicated worker, with a bounded CPU budget.
import {env,InferenceSession,Tensor} from 'onnxruntime-web/wasm'
import {depthMaps} from './depth-relief.js'

const mean=[.485,.456,.406],sigma=[.229,.224,.225]

// Preserve the crop aspect ratio, extending edge pixels out to whole ViT
// patches. Ignore padding when mapping the returned values to the crop.
function inputTensor({width,height,data}){
 const W=Math.max(112,14*Math.ceil(width/14)),H=Math.max(112,14*Math.ceil(height/14))
 const left=Math.floor((W-width)/2),top=Math.floor((H-height)/2)
 const input=new Float32Array(W*H*3)
 for(let y=0;y<H;y++){
  const row=Math.min(height-1,Math.max(0,y-top))*width
  for(let x=0;x<W;x++){
   const p=4*(row+Math.min(width-1,Math.max(0,x-left)))
   for(let c=0;c<3;c++)input[c*W*H+y*W+x]=(data[p+c]/255-mean[c])/sigma[c]
  }
 }
 return {tensor:new Tensor('float32',input,[1,3,H,W]),W,H,left,top}
}

export async function estimateDepth(rgba,model,wasm,progress=()=>{},threads=1){
 env.wasm.numThreads=threads
 env.wasm.proxy=false
 if(typeof wasm==='string')env.wasm.wasmPaths=threads>1?
  {wasm,mjs:new URL('./depth-threads.js',import.meta.url).href}:{wasm}
 else env.wasm.wasmBinary=wasm
 const session=await InferenceSession.create(model,{executionProviders:['wasm'],executionMode:'sequential'})
 try{
  progress(env.wasm.numThreads)
  const {tensor,W,H,left,top}=inputTensor(rgba)
  const output=await session.run({[session.inputNames[0]]:tensor})
  const {data,dims}=output[session.outputNames[0]]
  if(dims.at(-1)!==W||dims.at(-2)!==H||data.length!==W*H)throw Error('Unexpected depth dimensions')
  const {width,height}=rgba
  const field=new Float32Array(width*height)
  for(let y=0;y<height;y++){
   const start=(y+top)*W+left
   field.set(data.subarray(start,start+width),y*width)
  }
  // Both maps come from the same prediction. Estimate slope before the
  // original nonlinear relief curve compresses the disparity range.
  return {width,height,...depthMaps(field,width,height)}
 }finally{await session.release()}
}
