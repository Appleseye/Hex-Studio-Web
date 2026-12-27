import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {imagePreview,reuseSamples} from './image-preview.js'
import {imageOf,imageSampler,encodePixels,mixValue,pixelTone} from './heightmap.js'
import {sectionField} from './photo-face.js'
import {localLight,soften} from './photo-filter.js'
import {resolve,validate} from './model.js'
import {designJSON} from './settings.js'

const w=64,h=64
const plane=f=>encodePixels(Uint8Array.from({length:w*h},(_,i)=>f(i%w,Math.floor(i/w))))
const pixels=plane(x=>x%6<3?148:108),depth=plane((_,y)=>88+y)
const raster={w,h,pixels,depth},sample={...raster,frame:[0,h,w,h]}
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const flat=soften(new Float32Array(40).fill(.75),8,5,2.45,1.02)
assert.ok(flat.every(v=>v===.75))
const raw=imageSampler(sample,60),blend=imageSampler(sample,60,true)
const contrast=fn=>fn(30.5,32.5)-fn(29.5,32.5)
near(contrast(raw),40/255*.4)
assert.ok(contrast(blend)>contrast(raw)*1.6)
for(const k of [0,60,100]){
 const crisp=imageSampler(sample,k,true),legacy=imageSampler(sample,k)
 const at=pixelTone(sample,{depthMix:k,refinePhoto:true})
 for(let i=0;i<w*h;i+=7){
  const x=i%w+.5,y=h-Math.floor(i/w)-.5
  near(crisp(x,y),at(i))
  if(k!==60)near(crisp(x,y),legacy(x,y))
  assert.ok(crisp(x,y)>=0&&crisp(x,y)<=1)
 }
}
const old=localLight(sample)
sample.depth=pixels
assert.notEqual(localLight(sample),old)
assert.ok([...localLight(sample)].every(c=>c.charCodeAt(0)===128))
const noise={...sample,pixels:plane((x,y)=>(x+y)%2?255:0)}
const opts={sections:true,width:1,surfaceStep:2,refinePhoto:true}
const field=sectionField(opts,noise)
near(sectionField({...opts,refinePhoto:false},noise)(30.5,32.5),1)
near(field(30.5,32.5),.5,.005)
assert.equal(field,sectionField({...opts,maximum:50},noise))
assert.notEqual(field,sectionField({...opts,surfaceStep:4},noise))
noise.detail=plane(()=>1)
near(sectionField(opts,noise)(30.5,32.5),0)

// A brush edit can retain the costly depth bands, even across a worker
// transfer. Clearing a stroke or selection must reset its sampled channel.
{
 const base={...gallery()[0],method:'print'}
 const options={layout:'square',count:784,sections:true,depthMix:60}
 const source={...raster,depthVersion:2}
 const mask=plane((x,y)=>x>y?255:0),detail=plane((x,y)=>x+y)
 let result=imagePreview(base,{raster:source,options,resolution:384})
 for(const edit of [{mask},{mask,detail},{detail},{detail},{},{depth:pixels},{depthVersion:undefined}]){
  const raster={...source,...edit}
  const {doc,faces}=result,image=imageOf(doc),{owner}=faces
  const transfer=[owner.pixels.buffer]
  const samples=reuseSamples({image,...faces},raster,transfer)
  assert.equal(!!samples,image.depth===raster.depth&&image.depthVersion===raster.depthVersion)
  const reuse=structuredClone({tiles:doc.tiles,owner,samples},{transfer})
  const input={raster,options,resolution:384}
  result=imagePreview(base,{...input,reuse})
  if(samples)assert.equal(result.faces.values,reuse.samples.values)
  const fresh=imagePreview(base,input)
  assert.deepEqual(result.faces,fresh.faces)
  assert.deepEqual(result.doc,fresh.doc)
 }
}

for(const layout of ['square','hex','adaptive'])for(const sections of [false,true]){
 const {doc,faces}=imagePreview({...gallery()[0],method:'print'},{
  raster,options:{layout,count:25,depthMix:60,sections}
 })
 assert.equal(doc.refinePhoto,true)
 const restored=validate(JSON.parse(designJSON(doc)))
 const image=imageOf(restored),parts=resolve(restored).parts
 for(const [i,t] of parts.entries()){
  const f=mixValue(faces.values[4*i],faces.values[4*i+1],60,faces.accents[i])
  near(t.nominal??t.h,doc.minimum+(doc.maximum-doc.minimum)*f,.0001)
  if(!sections)continue
  const read=sectionField(restored,image)
  for(const [x,y,z] of t.face.points){
   const height=read((t.x+x)/doc.width,(t.y+y)/doc.width)
   near(z,doc.minimum+(doc.maximum-doc.minimum)*height)
  }
 }
 delete restored.refinePhoto
 const legacy=resolve(validate(restored)).parts.map(t=>t.h)
 restored.refinePhoto=false
 assert.deepEqual(resolve(restored).parts.map(t=>t.h),legacy)
 assert.throws(()=>validate({...restored,refinePhoto:'yes'}))
}
console.log('Photo refinement passed for blend detail, smoothing, previews, older files and section fields.')
