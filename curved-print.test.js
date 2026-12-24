import assert from 'node:assert/strict'
import {platePlan,plateSTL} from './plates.js'
import {vault} from './curved-shell.js'
import {resolve,validate} from './model.js'
import {inspectDesign} from './checks.js'
import {gallery} from './gallery.js'
import {kernel,binary} from './cad.js'
import {imageDesign} from './image-design.js'
import {encodePixels} from './heightmap.js'
const raster={w:17,h:17,pixels:encodePixels(Uint8Array.from({length:289},(_,i)=>128+100*Math.sin(i%17)*Math.cos(i/17)))}
const make=(layout='hex',width=20,integrated=true,count=3)=>validate({...imageDesign(gallery()[0],raster,{layout,count}),method:'print',integrated,curvature:100,numbers:true,width,minimum:12.7,maximum:25.4,bevel_enabled:false,bevel_width:.6,bevel_height:1.2})
const build=await kernel()

import {unzipSync,strFromU8} from 'fflate'
globalThis.onmessage??=null
await import('./worker.js')
async function kit(d,mode='kit',references=true){
 let result
 const previous=globalThis.postMessage
 globalThis.postMessage=r=>{result=r}
 try{await globalThis.onmessage({data:{d,mode,references}})}
 finally{globalThis.postMessage=previous}
 if(result.error)throw Error(result.error)
 return unzipSync(result.file)
}

function checkSTL(bytes){
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const n=data.getUint32(80,true),points=new Map(),edges=new Map()
 assert.ok(n>0)
 assert.equal(bytes.length,84+n*50)
 let low=Infinity,high=-Infinity
 for(let i=96;i<bytes.length;i+=50){
  const ids=[]
  for(let k=0;k<3;k++){
   const p=[0,4,8].map(j=>data.getFloat32(i+12*k+j,true))
   const key=p.join(',')
   if(!points.has(key))points.set(key,{p,id:points.size})
   ids.push(points.get(key).id)
   low=Math.min(low,p[2])
   high=Math.max(high,p[2])
  }
  assert.equal(new Set(ids).size,3,'Collapsed STL triangle')
  for(let k=0;k<3;k++){
   const x=ids[k],y=ids[(k+1)%3]
   const link=x<y?x+':'+y:y+':'+x
   const mark=x<y?1:-1
   if(edges.has(link)){
    assert.equal(edges.get(link),-mark,'Duplicate or reversed face')
    edges.set(link,0)
   }else edges.set(link,mark)
  }
 }
 assert.equal(low,0)
 assert.ok(high>0&&Number.isFinite(high))
 for(const count of edges.values())assert.equal(count,0,'Open STL edge')
 return {high,vertices:Array.from(points.values(),v=>v.p)}
}

// Small loose tiles still use real connections, unlike fused sections.
for(const args of [['hex',23,true],['square',44,false]]){
 const d=validate({...make(...args),photoMode:'sculpted',bevel_enabled:true})
 const job=resolve(d),{fit,issues}=inspectDesign(d,job)
 assert.deepEqual(issues,[])
 assert.equal(!!job.joint.integrated,args[2])
 for(const t of job.parts){
  assert.ok(t.face.bevel.width>0)
  const {high}=checkSTL(binary(build(fit,t)))
  assert.ok(Math.abs(high-t.face.high)<1e-4)
 }
}
for(const args of [['hex',23,true],['square',44,false],['adaptive',60,true],['voronoi',58,false]]){
 const d=make(...args)
 const job=resolve(d),{fit,issues}=inspectDesign(d,job)
 assert.deepEqual(issues,[])
 assert.equal(fit.rimDown,true)
 assert.equal(!!job.joint.integrated,args[2])
 const files=await kit(d)
 const dir='02 - Replacement parts/'
 const raw=[],shared=new Map()
 let matches=0,worst=0
 for(const t of job.parts){
  const bytes=files[dir+'tile-'+String(t.i+1).padStart(3,'0')+'.stl']
  raw.push(bytes)
  const {high,vertices}=checkSTL(bytes)
  assert.ok(Math.abs(high-t.face.high)<1e-4)
  assert.ok(vault(t,d).bridge<=6.0001)
  assert.deepEqual(bytes,binary(build(fit,t)))
  // Match the unmirrored, finished edge in the STL, including samples
  // between the corners. Compare in assembled coordinates.
  for(const index of t.face.rim){
   const [x,y,z]=t.face.points[index]
   const v=vertices.find(([u,w,h])=>Math.abs(x-u)+Math.abs(y-w)+Math.abs(h-z)<1e-4)
   assert.ok(v,args[0]+' surface missing in STL')
   const pt=Math.round((x+t.x)*1e5)+','+Math.round((y+t.y)*1e5)
   if(shared.has(pt)){
    matches++
    worst=Math.max(worst,Math.abs(shared.get(pt)-v[2]))
   }
   shared.set(pt,v[2])
  }
 }
 assert.ok(matches>=24&&worst<1e-4)
 console.log(args[0],matches,'shared samples, max STL height difference',worst,'mm')
 const {bins}=platePlan(fit,job)
 const lean=await kit(d,'kit',false)
 for(const [i,bin] of bins.entries()){
  const path='01 - Print plates/plate-'+String(i+1).padStart(2,'0')+'.stl'
  const actual=files[path],expected=plateSTL(bin,raw,files[dir+'butterfly-key.stl'])
  assert.deepEqual(actual,expected)
  assert.deepEqual(lean[path],actual)
 }
 const test=await kit(d,'fit')
 assert.match(strFromU8(test['PRINT.txt']),/Open rims/)
 checkSTL(test['joint-test.stl'])
 assert.equal(JSON.parse(strFromU8(files['90 - Edit in Studio/design.hex.json'])).curvature,100)
}
