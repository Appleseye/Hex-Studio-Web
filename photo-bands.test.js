import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {imageDesign} from './image-design.js'
import {imagePreview} from './image-preview.js'
import {encodePixels,gainKeys,gainLimit,imageOf,imageSampler,mixValue,pixelSignal,pixelTone,toneValue} from './heightmap.js'
import {localLight,reliefBands} from './photo-filter.js'
import {sectionField} from './photo-face.js'
import {resolve,validate} from './model.js'
import {designJSON} from './settings.js'
import {sectionPlan} from './section-plan.js'
import {sectionHeights} from './section-export.js'
import {families} from './periodic.js'

const w=64,h=48
const plane=f=>encodePixels(Uint8Array.from({length:w*h},(_,i)=>f(i%w,Math.floor(i/w))))
const pixels=plane((x,y)=>110+24*(x%4<2)+18*(y%6<3))
const depth=plane((x,y)=>12+3*x+4*(y%8)+8*(x%9<3))
const raster={w,h,pixels,depth,depthVersion:2}
const image={...raster,frame:[0,h,w,h]}
const zero={formGain:0,structureGain:0,textureGain:0}
const neutral={formGain:100,structureGain:100,textureGain:100}
const boost={formGain:200,structureGain:155,textureGain:185}
const blend={depthMix:1,refinePhoto:true}
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

// Neutral must reproduce the previous formula for every saved depth share.
const accent=localLight(image),raw=atob(depth)
for(const depthMix of [1,32,85,99]){
 const settings={...blend,depthMix}
 const implicit=pixelSignal(image,settings),explicit=pixelSignal(image,{...settings,...neutral})
 for(let i=0;i<w*h;i+=11){
  const old=raw.charCodeAt(i)/255+(1-depthMix/100)*(accent.charCodeAt(i)/255-128/255)
  assert.equal(implicit(i),old)
  assert.equal(explicit(i),old)
 }
}
for(const settings of [{depthMix:0,refinePhoto:true},{depthMix:100,refinePhoto:true},{depthMix:30,refinePhoto:false}]){
 const before=pixelTone(image,settings),after=pixelTone(image,{...settings,...zero,photoGain:350})
 for(let i=0;i<w*h;i+=37)assert.equal(after(i),before(i))
}
// Extend the original 1% effect in either direction. Underlying depth
// stays unchanged and an extreme boost rolls off near the height limits.
const baseline=pixelSignal(image,blend)
const scales=[0,100,175,200,300,400].map(photoGain=>pixelSignal(image,{...blend,photoGain}))
for(let i=0;i<w*h;i++){
 const z=raw.charCodeAt(i)/255
 assert.equal(scales[0](i),z)
 assert.equal(scales[1](i),baseline(i))
 let distance=0
 for(const read of scales){
  const v=read(i)
  assert.ok(v>=0&&v<=1)
  assert.ok(Math.abs(v-z)+1e-10>=distance)
  distance=Math.abs(v-z)
 }
 if(z>.25&&z<.75)near(scales[2](i)-z,1.75*(baseline(i)-z))
}
for(const sign of [-1,1]){
 const z=sign<0?.1:.9
 const value=mixValue(0,z,1,128/255+sign*.05,true,{photoGain:400},z)
 assert.ok(value>0&&value<1&&Math.abs(value-z)>.08)
}

// Each isolated layer is a signed displacement from the same midpoint.
const bands=reliefBands(image)
assert.equal(reliefBands(image),bands)
const quiet=pixelSignal(image,{...blend,...zero})
const loud=pixelSignal(image,{...blend,...boost}),clipped=pixelTone(image,{...blend,...boost})
const read=imageSampler(image,1,true,boost)
const solos=Object.keys(zero).map(k=>pixelSignal(image,{...blend,...zero,[k]:100}))
const peak=[0,0,0]
let low=false,high=false
for(let i=0;i<w*h;i+=5){
 const form=bands.form.charCodeAt(i),broad=bands.broad.charCodeAt(i)
 const expected=[form-127.5,raw.charCodeAt(i)-form+.99*(broad-128),.99*(accent.charCodeAt(i)-broad)]
 near(quiet(i),.5)
 for(let j=0;j<3;j++){
  near(solos[j](i),.5+expected[j]/255)
  peak[j]=Math.max(peak[j],Math.abs(expected[j]))
 }
 near(read(i%w+.5,h-Math.floor(i/w)-.5),loud(i))
 near(clipped(i),Math.min(1,Math.max(0,loud(i))))
 low||=loud(i)<0
 high||=loud(i)>1
}
assert.ok(peak.every(v=>v>1)&&low&&high)
const changed={...image}
const first=reliefBands(changed)
changed.pixels=plane(()=>120)
assert.notEqual(reliefBands(changed),first)
assert.equal(reliefBands(changed).broad,'\x80'.repeat(w*h))
changed.depth=plane(x=>x<32?0:255)
assert.equal(reliefBands(changed).form,atob(changed.depth))
delete changed.depthVersion
assert.equal(reliefBands(changed),undefined)
const tiny=reliefBands({w:1,h:1,depthVersion:2,pixels:btoa(' '),depth:btoa('x')})
assert.deepEqual(tiny,{form:'x',broad:'\x80'})

const base={...gallery()[0],method:'print',bed_x:160,bed_y:160,bed_z:160}
const options={layout:'square',count:48,depthMix:1,photoMode:'continuous',sections:true,size:[240,180]}
const doc=imageDesign(base,raster,options)
for(const k of gainKeys){
 for(const v of [-1,gainLimit(k)+1,1.5,'100',null,NaN])assert.throws(()=>validate({...doc,[k]:v}))
 assert.throws(()=>validate({...base,[k]:100}))
 assert.throws(()=>validate({...doc,image:changed,[k]:100}))
}
const fresh=imageDesign({...doc,...boost},raster,options)
assert.ok(gainKeys.every(k=>fresh[k]===undefined))

// A muted contrast setting exposes premature clipping of boosted tile averages.
for(const layout of ['hex','square','mixed','triangle','strip','weave',...Object.keys(families),'voronoi','adaptive'])for(const sections of [true,false]){
 const {doc:initial,faces,transfer}=imagePreview(base,{raster,options:{layout,sections,count:24,depthMix:1,contrast:60,photoMode:'sculpted'}})
 const d=validate(JSON.parse(designJSON({...initial,...boost})))
 assert.equal(faces.layers.length,2)
 for(const layer of faces.layers)assert.ok(transfer.includes(layer.buffer))
 for(const settings of [boost,zero,neutral,{...neutral,photoGain:175},{...neutral,photoGain:400},{...boost,photoGain:400}]){
  Object.assign(d,settings)
  for(const t of resolve(d).parts){
   const {values,accents,layers}=faces,i=t.i
   const f=mixValue(values[4*i],values[4*i+1],1,accents[i],true,d,layers[0][i],layers[1][i])
   near(t.nominal,d.minimum+toneValue(d,f)*(d.maximum-d.minimum),.0002)
  }
 }
}

// Every slider invalidates the curved surface and reaches exported sections.
const plan=sectionPlan(doc,resolve(doc))
assert.ok(plan.sections.length>1&&plan.rectangular)
const originals=plan.sections.map(s=>sectionHeights(doc,s,plan).z)
for(const k of gainKeys){
 const field=sectionField(doc,imageOf(doc))
 const d={...doc,[k]:0},updated=sectionField(d,imageOf(d))
 assert.notEqual(updated,field)
 assert.equal(sectionField(d,imageOf(d)),updated)
 let delta=0
 for(const [j,s] of plan.sections.entries()){
  const {nx,ny,z}=sectionHeights(d,s,plan)
  for(let i=0;i<z.length;i+=13){
   const x=s.x+s.w*((i%(nx+1))/nx-.5),y=s.y+s.h*(Math.floor(i/(nx+1))/ny-.5)
   near(z[i],d.minimum+updated(x/d.width,y/d.width)*(d.maximum-d.minimum),.00001)
   delta=Math.max(delta,Math.abs(z[i]-originals[j][i]))
  }
 }
 assert.ok(delta>.001,k)
}
console.log('Photo bands passed isolation, compatibility, preview, clipping, cache and printed section checks.')
