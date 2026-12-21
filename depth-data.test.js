import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {imageOf,imageSampler,encodePixels,validImage} from './heightmap.js'
import {imageDesign} from './image-design.js'
import {validate,resolve} from './model.js'
import {families} from './periodic.js'
import {densityStroke} from './relief-design.js'
import {designJSON,designLimitMiB} from './settings.js'
import {readDesign} from './storage.js'
import {snapshot} from './versions.js'

const current=validate({...gallery()[0],minimum:25,maximum:75})
// A horizontal brightness ramp and an independent vertical depth ramp.
const raster={w:2,h:2,pixels:encodePixels(Uint8Array.of(0,255,0,255)),depth:encodePixels(Uint8Array.of(255,255,0,0))}
const map={...raster,frame:[-1,1,2,2]}
assert.ok(validImage(map))
const light=imageSampler(map),near=imageSampler(map,100),mix=imageSampler(map,35)
assert.equal(near(-.5,.5),1)
assert.equal(near(-.5,-.5),0)
assert.equal(light(-.5,.5),0)
assert.equal(light(.5,.5),1)
assert.equal(mix(-.5,.5),.35)
assert.equal(mix(0,0),.5)
assert.equal(imageSampler(map)(-.5,.5),0)

const layouts=['hex','square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const doc=imageDesign(current,raster,{layout,count:9,depthMix:35})
 const a=resolve({...doc,depthMix:0}),b=resolve({...doc,depthMix:100}),blend=resolve(doc)
 assert.deepEqual(a.edges,b.edges)
 assert.ok(a.parts.some((p,i)=>p.h!==b.parts[i].h))
 for(const [i,t] of blend.parts.entries()){
  assert.deepEqual(t.points,a.parts[i].points)
  assert.deepEqual(t.points,b.parts[i].points)
  assert.ok(Math.abs(t.h-.65*a.parts[i].h-.35*b.parts[i].h)<.0002,layout)
 }
 assert.deepEqual(await readDesign(new Blob([designJSON(doc)])),doc)
}

const d=imageDesign(current,raster,{layout:'adaptive',count:16,depthMix:70})
const painted=densityStroke(d,[[0,0]],{mode:'more',radius:2,strength:3},false).doc
assert.ok(painted.relief.paint.length>0)
assert.equal(painted.depthMix,70)
assert.deepEqual(imageOf(painted),imageOf(d))
const restored=await readDesign(new Blob([designJSON(snapshot({doc:painted}).design)]))
assert.deepEqual(resolve(restored),resolve(painted))
const custom={...restored,tiles:restored.tiles.map((t,i)=>i?t:{...t,height:42})}
assert.equal(resolve({...custom,depthMix:100,inverted:true,levels:3}).parts[0].h,42)
const {depth,...brightnessOnly}=raster
const plain=imageDesign(painted,brightnessOnly,{layout:'hex',count:4})
assert.equal(plain.depthMix,undefined)
assert.equal(imageOf(plain).depth,undefined)
assert.deepEqual(resolve(plain),resolve({...plain,depthMix:0}))
assert.equal(imageDesign(painted,raster,{count:4}).depthMix,0)
assert.throws(()=>validate({...plain,depthMix:1}))
assert.throws(()=>validate({...current,depthMix:0}))
for(const depthMix of [-1,101,.5,null,'50',NaN])assert.throws(()=>validate({...d,depthMix}))
for(const invalid of [null,{},'',depth.slice(0,4),'AQIDBAUG','AQIDBA==\n','????????']){
 const image={...imageOf(d),depth:invalid}
 assert.equal(validImage(image),false)
 assert.throws(()=>validate({...d,relief:{...d.relief,image}}))
 assert.throws(()=>validate({...plain,image}))
}
// Cover larger portable files without a large local geometry test.
assert.deepEqual(await readDesign(new Blob([designJSON(d),' '.repeat(1024*1024)])),d)
await assert.rejects(readDesign({size:designLimitMiB*1024*1024+1}),/large/)
console.log('Depth and brightness passed on '+layouts.length+' layouts, density edits, portable designs and invalid maps.')
