import assert from 'node:assert/strict'
import {analysisSize,reliefCurve,reliefDepth,terrainDepth,depthMaps} from './depth-relief.js'
import {gallery} from './gallery.js'
import {imagePreview} from './image-preview.js'
import {savedCropRaster} from './image-import.js'
import {sectionField} from './photo-face.js'
import {imageSampler,validImage,defaultDepthShare,imageOf,encodePixels,pixelTone,mixValue,levelTerrain} from './heightmap.js'
import {resolve,validate} from './model.js'
import {families} from './periodic.js'
import {designJSON} from './settings.js'
import {sectionPlan} from './section-plan.js'
import {sectionHeights} from './section-export.js'

const w=64,h=64
const plane=f=>encodePixels(Uint8Array.from({length:w*h},(_,i)=>f(i%w,i>>6)))
const pixels=plane(x=>x<32?40:215)
const depth=plane(x=>x<32?146:108)
const version={w,h,depth,pixels,depthVersion:2}
const image={...version,frame:[0,h,w,h]},old={...image}
delete old.depthVersion
assert.equal(validImage(image),true)
assert.equal(validImage({...image,depthVersion:1}),false)
assert.equal(validImage({...image,depth:undefined}),false)
const mix={depthMix:defaultDepthShare,refinePhoto:true}
const wall=(m,s)=>{const read=pixelTone(m,s);return 12.7*(read(31)-read(32))}
assert.ok(wall(old,{...mix,depthMix:60})<0)
assert.ok(wall(image,mix)>1.55)
assert.ok(Math.abs(wall({...image,depth:plane(()=>128)},mix))<.28)
assert.ok(Math.abs(wall({...image,depth:plane(()=>128)},{...mix,depthMix:100}))<1e-8)
for(const depthMix of [0,25,85,100]){
 const read=imageSampler(image,depthMix,true)
 const tone=pixelTone(image,{...mix,depthMix})
 for(let i=0;i<w*h;i+=13){
  assert.ok(Math.abs(read(i%w+.5,h-(i>>6)-.5)-tone(i))<1e-8)
  assert.ok(tone(i)>=0&&tone(i)<=1)
 }
}
for(const [a,b] of [[184,184],[1920,1080],[200,1600],[4000,50]]){
 const [x,y]=analysisSize(a,b,false),[u,v]=analysisSize(a,b,true)
 assert.ok(Math.max(x,y)<=448&&Math.max(u,v)<=392&&x*y<=154500&&u*v<=104500)
 const [fx,fy]=analysisSize(a,b,false,true)
 assert.ok(Math.max(fx,fy)<=644&&fx*fy<=270000)
 assert.deepEqual(analysisSize(a,b,true,true),[x,y])
 assert.ok(Math.abs(x*b-y*a)<=Math.max(a,b))
}
assert.deepEqual(analysisSize(2048,2048,false),[392,392])
assert.deepEqual(analysisSize(2048,2048,false,true),[518,518])
assert.throws(()=>reliefDepth(new Float32Array(64),8,8),/range/)
assert.throws(()=>reliefDepth(Float32Array.of(NaN),1,1),/Invalid/)
// Tall, distant facade. There is flat sky, a projecting face, a set-back
// wall, and much nearer pavement. Height order must remain unchanged.
const levels=Float32Array.from({length:w*h},(_,i)=>i<640?0:i>3200?1:i%w<32?.07:.1)
const remap=reliefCurve(levels,w,h)
for(let i=1;i<=512;i++)assert.ok(remap(i/512)>remap((i-1)/512))
const z=reliefDepth(levels,w,h)
assert.ok(z[1130]-z[1100]>12)
assert.equal(z[0],0);assert.equal(z.at(-1),255)
const first={...gallery()[0],method:'print'}
const pair={...version,alternateDepth:plane((x,y)=>y<32?30:220)}
const leveledCrop=levelTerrain(pair,true)
assert.equal(leveledCrop.depth,pair.alternateDepth)
assert.equal(levelTerrain(leveledCrop,true),leveledCrop)
assert.deepEqual(levelTerrain(leveledCrop,false),pair)
assert.equal(levelTerrain(image,true),image)
{
 const bytes=encodePixels(new Uint8Array(384*48).fill(64))
 const saved={w:384,h:48,pixels:bytes,depth:bytes,alternateDepth:encodePixels(new Uint8Array(384*48)),mask:bytes,depthVersion:2}
 const image={...levelTerrain(saved,true),frame:[0,1,8,1]},source={width:768,height:96}
 const raster=savedCropRaster(image,source,{w:768,h:96})
 assert.deepEqual(raster,saved)
 assert.deepEqual(levelTerrain(raster,true),levelTerrain(saved,true))
 assert.equal(savedCropRaster(image,source,{w:384,h:48}),undefined)
 assert.equal(savedCropRaster(image,{width:768,height:100},{w:768,h:100}),undefined)
 const rounded={...image,h:255}
 assert.equal(savedCropRaster(rounded,{width:768,height:511},{w:768,h:511}).h,255)
}
for(const bad of [{leveled:true},{alternateDepth:'X'},{...pair,leveled:'yes'},{...pair,depthVersion:undefined}]){
 assert.equal(validImage({...image,...bad}),false)
}
for(const layout of ['square','hex','triangle','mixed','weave','strip',...Object.keys(families),'voronoi','adaptive']){
 for(const sections of [false,true]){
  const raster=sections?leveledCrop:version
  const {doc,faces}=imagePreview(first,{raster,options:{layout,count:36,photoMode:'sculpted',sections,...mix}})
  const restored=validate(JSON.parse(designJSON(doc)))
  assert.equal(imageOf(restored).depthVersion,2)
  assert.equal(imageOf(restored).depth,raster.depth)
  assert.equal(levelTerrain(imageOf(restored),false).depth,version.depth)
  const model=resolve(restored)
  for(const t of model.parts){
   const j=4*t.i
   const f=mixValue(faces.values[j],faces.values[j+1],defaultDepthShare,faces.accents[t.i],true)
   assert.ok(Math.abs(t.nominal-(restored.minimum+f*(restored.maximum-restored.minimum)))<.0002,layout)
  }
 }
}
const doc=imagePreview(first,{raster:leveledCrop,options:{layout:'square',count:256,sections:true,photoMode:'continuous',...mix}}).doc
const plan=sectionPlan(doc,resolve(doc)),field=sectionField(doc,imageOf(doc))
for(const s of plan.sections){
 const {nx,ny,z}=sectionHeights(doc,s,plan)
 for(let i=0;i<z.length;i+=17){
  const x=s.x+s.w*((i%(nx+1))/nx-.5),y=s.y+s.h*(Math.floor(i/(nx+1))/ny-.5)
  assert.ok(Math.abs(z[i]-doc.minimum-field(x/doc.width,y/doc.width)*(doc.maximum-doc.minimum))<.00001)
 }
}
console.log('Depth ordering, shadow suppression, preserved crops and relief consistency passed on every layout.')

// An oblique view of level ground has a sloping inverse-depth map.
// Removing it must not turn float rounding or small errors into relief.
const tw=147,th=81
const terrain=(f=()=>0)=>Float32Array.from({length:tw*th},(_,i)=>{
 const x=i%tw,y=Math.floor(i/tw)
 return 3+.48*x/tw+1.2*y/th+f(x,y)
})
const slope=terrain(),original=slope.slice()
const even=terrainDepth(slope,tw,th)
assert.ok(even instanceof Uint8ClampedArray)
assert.equal(even.length,slope.length)
assert.deepEqual(slope,original)
assert.ok(even.every(v=>Math.abs(v-128)<=1))
assert.ok(terrainDepth(terrain((x,y)=>.002*Math.sin(x+.3*y)),tw,th).every(v=>Math.abs(v-128)<=4))
for(const [w,h] of [[1,43],[43,1]]){
 const line=Float32Array.from({length:w*h},(_,i)=>7-i/64)
 assert.ok(terrainDepth(line,w,h).every(v=>Math.abs(v-128)<=1))
}
// Off-center, terraced pit. A raised strip along one border should
// not make the ground above and below the pit slope toward one edge.
const pit=terrain((x,y)=>{
 const r=Math.hypot((x-89)/32,(y-34)/22)
 return y<3?.18:r<.55?-.25:r<1?-.13:0
})
const leveled=terrainDepth(pit,tw,th)
assert.deepEqual(depthMaps(pit,tw,th),{bytes:reliefDepth(pit,tw,th),terrain:leveled})
const at=(x,y)=>leveled[y*tw+x]
assert.ok(at(89,34)+45<at(115,34))
assert.ok(at(115,34)+45<at(132,34))
assert.ok(at(132,34)+45<at(132,1))
assert.ok(Math.abs(at(12,8)-at(132,74))<15)
// Relative inverse depth can have any offset and positive scale.
const scaled=terrainDepth(pit.map(v=>v*1.7+4),tw,th)
assert.ok(leveled.every((v,i)=>Math.abs(v-scaled[i])<=1))
assert.throws(()=>terrainDepth(new Float32Array(64),8,8),/range/)
assert.throws(()=>terrainDepth(Float32Array.of(NaN),1,1),/Invalid/)
console.log('Terrain leveling passed for tilted planes, noise, terraces and border outliers.')
