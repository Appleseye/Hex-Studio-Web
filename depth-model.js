// Depth Anything V2 Small, ONNX Community's 8-bit weights. Use one CPU
// thread and a bounded input to keep the model off the rendering pipeline.
import {env,InferenceSession,Tensor} from 'onnxruntime-web/wasm'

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

export async function estimateDepth(rgba,model,wasm,progress=()=>{}){
 env.wasm.numThreads=1
 env.wasm.proxy=false
 env.wasm.wasmBinary=wasm
 const session=await InferenceSession.create(model,{executionProviders:['wasm'],executionMode:'sequential'})
 try{
  progress()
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
  // Inverse relative depth. Trim isolated extremes, without flattening
  // the tonal range of every other tile for the sake of one outlier.
  if(!field.every(Number.isFinite))throw Error('Invalid depth values')
  const sorted=field.slice().sort(),tail=Math.floor(.01*field.length)
  const lo=sorted[tail],span=sorted[sorted.length-1-tail]-lo
  if(span<1e-6)throw Error('No depth range')
  const bytes=Uint8ClampedArray.from(field,x=>255*(x-lo)/span)
  return {width,height,bytes}
 }finally{await session.release()}
}
