import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {layoutId,designJSON} from './settings.js'
import {imageDesign} from './image-design.js'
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
