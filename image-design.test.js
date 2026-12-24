import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {layoutId,designJSON} from './settings.js'
import {imageDesign,extent,imageSeed} from './image-design.js'
import {imagePreview} from './image-preview.js'
import {sectionLimit} from './section-config.js'
import {imageSampler,imageOf,encodePixels,validImage} from './heightmap.js'
import {validate,restoreDesign,resolve,key} from './model.js'
import {inspectDesign} from './checks.js'
import {families} from './periodic.js'
import {resample,tileLimit} from './free-field.js'
import {densityStroke,randomCells} from './relief-design.js'
import {snapshot} from './versions.js'

function raster(w,h,f){
 return {w,h,pixels:encodePixels(Uint8Array.from({length:w*h},(_,i)=>Math.round(255*f((i%w+.5)/w,(Math.floor(i/w)+.5)/h))))}
}
const current=validate(gallery()[0])
const ramp=raster(192,144,(u,v)=>(2*u+1-v)/3)
const restore=doc=>restoreDesign(JSON.parse(designJSON(doc)))
const signature=d=>resolve(d).parts.map(t=>[key(t),t.h,t.color])
const layouts=['hex','triangle','square','mixed','weave','strip',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const d=imageDesign(current,ramp,{layout,count:144})
 if(layout!=='adaptive'){
  const withDepth={...ramp,depth:ramp.pixels}
  const options={layout,count:144,depthMix:50}
  const cached=imageDesign(current,withDepth,options,{tiles:d.tiles})
  assert.deepEqual(cached,imageDesign(current,withDepth,options))
 }
 assert.equal(layoutId(d),layout)
 assert.equal(d.tiles.length,144)
 const data=resolve(d),check=inspectDesign(d,data)
 assert.equal(check.groups,1,layout)
 assert.deepEqual(check.issues,[],layout)
 const [l,t,w,h]=imageOf(d).frame
 assert.ok(Math.abs(w/h-ramp.w/ramp.h)<1e-6)
 // On an affine ramp, the mean over a polygon equals its value at the
 // area centroid. Test independently of the renderer and the sampler.
 let samples=0
 const reverse=resolve({...d,inverted:true})
 for(const part of data.parts){
  assert.ok(Math.abs(part.h+reverse.parts[part.i].h-d.maximum-d.minimum)<.0002)
  let x=0,y=0,a=0
  for(const [i,[u,v]] of part.points.entries()){
   const [p,q]=part.points[(i+1)%part.n],k=u*q-p*v
   x+=(u+p)*k;y+=(v+q)*k;a+=k
  }
  const u=((part.x+x/(3*a))/d.width-l)/w,v=(t-(part.y+y/(3*a))/d.width)/h
  if(u>.2&&u<.8&&v>.2&&v<.8){
   samples++
   assert.ok(Math.abs((part.h-d.minimum)/(d.maximum-d.minimum)-(2*u+1-v)/3)<.003,layout)
  }
 }
 assert.ok(samples>10)
 assert.deepEqual(signature(restore(d)),signature(d))
 assert.deepEqual(signature({...d,width:2*d.width}),signature(d))
 assert.deepEqual(signature({...d,tiles:d.tiles.slice(5)}),signature(d).slice(5))
 assert.equal(resolve({...d,tiles:[{...d.tiles[0],height:42}]}).parts[0].h,42)
 assert.ok(new Set(resolve({...d,levels:5}).parts.map(t=>t.h)).size<=5)
 assert.equal(restore({...d,pattern:'Ripple'}).pattern,'Ripple')
}
const bands=raster(384,384,(u,v)=>u>.5&&Math.sin(v*45)>0?1:0)
for(const side of [4,5,10,16,31]){
 const square=imageDesign(current,bands,{layout:'square',count:side**2})
 for(const axis of ['q','r'])assert.equal(new Set(square.tiles.map(t=>t[axis])).size,side)
}
// A square 24-inch print covers the entire crop. A half-pixel boundary
// in the import preview must not drop alternating scan lines or edges.
const options={layout:'square',count:sectionLimit,sections:true}
const large=imagePreview(current,{raster:bands,options,resolution:810})
assert.equal(large.doc.tiles.length,32400)
assert.ok(Math.abs(large.doc.width*180-609.6)<1e-8)
assert.equal(large.doc.curvature,100)
assert.equal(large.doc.bevel_enabled,false)
assert.ok(large.faces.owner.pixels.every(id=>id>0&&(id&32767)<=sectionLimit))
assert.equal(new Set(large.faces.owner.pixels.map(id=>id&32767)).size,sectionLimit)
assert.equal(restore(large.doc).tiles.length,sectionLimit)
const seed=imageSeed(large.doc)
assert.ok(!('tiles' in seed)&&!('image' in seed))
const denseEdit={raster:{...bands,depth:bands.pixels},options:{...options,count:784,depthMix:60},resolution:400}
const dense=imagePreview(current,denseEdit)
for(const resolution of [400,512]){
 const input={...denseEdit,resolution}
 const repeated=imagePreview(seed,{...input,reuse:{tiles:dense.doc.tiles,owner:dense.faces.owner}})
 const fresh=imagePreview(large.doc,input)
 assert.deepEqual(repeated.doc,fresh.doc)
 assert.deepEqual(repeated.faces,fresh.faces)
 assert.equal(repeated.faces.owner===dense.faces.owner,resolution===400)
}
assert.throws(()=>imageDesign(current,ramp,{...options,count:sectionLimit+1}))
assert.throws(()=>imageDesign({...current,method:'cnc'},ramp,options))
for(const layout of layouts){
 const doc=imageDesign(current,ramp,{...options,layout,count:2116,size:[609.6,609.6]})
 const {left,right,top,bottom}=extent(doc)
 assert.equal(doc.tiles.length,2116)
 assert.equal(layoutId(doc),layout)
 assert.ok(Math.abs(doc.width*Math.max(right-left,top-bottom)-609.6)<1e-8)
}
for(const size of [[609.6,457.2],[450,600],[600,450]]){
 const photo=imageDesign(current,ramp,{...options,size,count:2700})
 const {left,right,top,bottom}=extent(photo)
 assert.equal(photo.tiles.length,(right-left)*(top-bottom))
 assert.ok(Math.abs((right-left)*photo.width-size[0])<1e-8)
 assert.ok(Math.abs((top-bottom)*photo.width-size[1])<1e-8)
}
for(const size of [[0,24],[24,1],[200,NaN],[-2,-4]])assert.throws(()=>imageDesign(current,ramp,{...options,size}))
const adaptive={layout:'adaptive',count:400},preview=imagePreview(current,{raster:bands,options:adaptive})
assert.deepEqual(imageDesign(imageSeed(preview.doc),bands,adaptive),imageDesign(preview.doc,bands,adaptive))
const reuse=structuredClone({geometry:preview.faces.geometry,tiles:preview.doc.tiles,frame:imageOf(preview.doc).frame},{transfer:preview.transfer})
const edit={raster:{...bands,depth:bands.pixels},options:{...adaptive,depthMix:50}}
const revisited=imagePreview(current,{...edit,reuse}),uncached=imagePreview(current,edit)
assert.deepEqual(revisited.doc,uncached.doc)
assert.deepEqual(revisited.faces,uncached.faces)
const d=imageDesign(current,bands,{layout:'adaptive',count:400})
const points=resolve(d).parts
assert.ok(points.filter(p=>p.x>0).length>points.length*.55)
assert.ok(designJSON(d).length<1048576)
const point=[[0,0]]
const stroke=(doc,mode,strength=3)=>densityStroke(doc,point,{mode,radius:2,strength},false).doc
const denser=stroke(d,'more'),fine=stroke(denser,'more'),less=stroke(d,'less')
assert.ok(less.tiles.length<d.tiles.length&&denser.tiles.length>d.tiles.length&&fine.tiles.length>denser.tiles.length)
assert.ok(fine.tiles.some(t=>t.r>200))
assert.deepEqual(signature(restore(fine)),signature(fine))
const reopened=restore(snapshot({doc:fine,project:'photo'}).design)
assert.deepEqual(signature(stroke(reopened,'reset')),signature(d))
assert.deepEqual(imageOf(fine),imageOf(d))
const uniform=validate(resample(d,{...d.relief,bias:0}).doc)
assert.notDeepEqual(uniform.tiles,d.tiles)
assert.deepEqual(signature(resample(uniform,{...uniform.relief,bias:100}).doc),signature(d))
const shifted=validate(randomCells(reopened,null,1337))
assert.deepEqual(imageOf(shifted),imageOf(fine))
assert.equal(restore(shifted).pattern,'Image')
assert.equal(imageDesign(shifted,ramp,{layout:'square'}).relief,undefined)
assert.throws(()=>imageDesign(d,bands,{count:tileLimit+1}))
const map=imageOf(d)
assert.equal(imageSampler(map)(map.frame[0]-1,map.frame[1]),0)
for(const invalid of [{pixels:'AA=='},{frame:[0,0,0,1]},{w:20000},{name:'x'},{pixels:'?'.repeat(map.pixels.length)}]){
 const image={...map,...invalid}
 assert.equal(validImage(image),false)
 assert.throws(()=>validate({...d,relief:{...d.relief,image}}))
}
assert.throws(()=>validate({...d,image:map}))
assert.throws(()=>validate({...d,contrast:1000}))
assert.throws(()=>validate({...current,pattern:'Image'}))
console.log('Image relief passed on '+layouts.length+' layouts, adaptive refinement, overrides, scale, snapshots and malformed files.')
