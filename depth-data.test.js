import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {imageOf,imageSampler,maskSampler,detailSampler,cellValue,encodePixels,validImage,toneValue} from './heightmap.js'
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
assert.equal(maskSampler(map),undefined)
const masked={...raster,mask:encodePixels(Uint8Array.of(0,255,255,0))}
const readMask=maskSampler({...map,mask:masked.mask})
assert.equal(readMask(.5,.5),1)
assert.equal(readMask(.5,-.5),0)
assert.equal(readMask(0,0),.5)
assert.equal(toneValue({background:0,subjectLift:50},.8,.5),.5)
assert.equal(toneValue({background:25,subjectLift:-100},.8,.5),.1)
assert.equal(toneValue({inverted:true,contrast:200,background:0,subjectLift:25},.625,1),.5)
assert.equal(detailSampler(map),undefined)
const sculpted={...masked,detail:encodePixels(Uint8Array.of(0,255,128,128))}
const canvas={...map,detail:sculpted.detail},readDetail=detailSampler(canvas)
assert.equal(readDetail(-.5,.5),1/255)
assert.equal(readDetail(.5,.5),1)
assert.equal(readDetail(0,0),128/255)
assert.equal(toneValue({},.3,0,0),0)
assert.equal(toneValue({subjectLift:50},.8,1,1/255),0)
assert.equal(toneValue({background:0},.4,0,1),1)
assert.equal(toneValue({inverted:true},.75,0,160/255),.25+32/127)
canvas.detail=encodePixels(new Uint8Array(4).fill(128))
assert.equal(detailSampler(canvas)(.5,.5),128/255)

// A hand-painted selection is independent of the optional depth engine.
// The left two tiles stay flat even when brightness is inverted. The
// subject on the right can reach both bounds without changing its outline.
const squareMask=encodePixels(Uint8Array.from({length:32*32},(_,i)=>i%32<16?0:255))
const square=imageDesign(current,{w:32,h:32,pixels:encodePixels(new Uint8Array(32*32).fill(64)),mask:squareMask},
 {layout:'square',count:4,background:0,subjectLift:100})
for(const inverted of [false,true]){
 const data=resolve({...square,inverted})
 assert.deepEqual(data.parts.sort((a,b)=>a.x-b.x).map(p=>p.h),[25,25,75,75])
 assert.ok(resolve({...square,inverted,subjectLift:-100}).parts.every(t=>t.h===25))
}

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
 // The worker samples each plane separately in layout units, while the
 // studio and export sample a blended signal over each finished part.
 const isolated=imageDesign(current,masked,{layout,count:9,depthMix:35,background:20,subjectLift:25})
 const adjusted=resolve(isolated),mask=maskSampler(imageOf(isolated))
 assert.deepEqual(isolated.tiles,doc.tiles)
 assert.deepEqual(adjusted.edges,blend.edges)
 assert.deepEqual(resolve({...isolated,background:100,subjectLift:0}).parts,blend.parts)
 assert.deepEqual(await readDesign(new Blob([designJSON(isolated)])),isolated)
 const brushed=imageDesign(current,sculpted,{layout,count:9,depthMix:35,background:20,subjectLift:25})
 const local=resolve(brushed),detail=detailSampler(imageOf(brushed))
 assert.deepEqual(brushed.tiles,doc.tiles)
 assert.deepEqual(await readDesign(new Blob([designJSON(brushed)])),brushed)
 assert.ok(local.parts.some((p,i)=>p.h!==adjusted.parts[i].h),layout)
 for(const [i,t] of adjusted.parts.entries()){
  assert.deepEqual(t.points,blend.parts[i].points)
  const {width}=isolated
  const points=t.points.map(([x,y])=>[x/width,y/width])
  const m=cellValue(mask,t.x/width,t.y/width,points)
  const signal=(.65*a.parts[i].h+.35*b.parts[i].h-25)/50
  const expected=25+50*(m*Math.min(1,signal+.25)+(1-m)*.2*signal)
  assert.ok(Math.abs(t.h-expected)<.0002,layout)
  const offset=(255*cellValue(detail,t.x/width,t.y/width,points)-128)/127
  assert.ok(Math.abs(local.parts[i].h-Math.max(25,Math.min(75,expected+50*offset)))<.0002,layout)
 }
}

const d=imageDesign(current,raster,{layout:'adaptive',count:16,depthMix:70})
const painted=densityStroke(d,[[0,0]],{mode:'more',radius:2,strength:3},false).doc
assert.ok(painted.relief.paint.length>0)
assert.equal(painted.depthMix,70)
assert.deepEqual(imageOf(painted),imageOf(d))
const restored=await readDesign(new Blob([designJSON(snapshot({doc:painted}).design)]))
assert.deepEqual(resolve(restored),resolve(painted))
const selected=imageDesign(current,sculpted,{layout:'adaptive',count:16,depthMix:70,subjectLift:-20,background:0})
const brushed=densityStroke(selected,[[0,0]],{mode:'more',radius:2,strength:3},false).doc
assert.deepEqual(brushed.tiles,painted.tiles)
assert.deepEqual(brushed.relief.paint,painted.relief.paint)
assert.equal(imageOf(brushed).mask,masked.mask)
assert.equal(imageOf(brushed).detail,sculpted.detail)
assert.deepEqual(await readDesign(new Blob([designJSON(snapshot({doc:brushed}).design)])),brushed)
const pinned={...brushed,tiles:brushed.tiles.map((t,i)=>i?t:{...t,height:42}),levels:3}
assert.equal(resolve(pinned).parts[0].h,42)
assert.ok(resolve(pinned).parts.slice(1).every(t=>[25,50,75].includes(t.h)))
assert.deepEqual(resolve({...brushed,pattern:'Ripple'}).parts,resolve({...painted,pattern:'Ripple'}).parts)
assert.deepEqual(imageDesign(brushed,raster,{layout:'adaptive',count:16,depthMix:70}),d)
for(const v of [-101,101,.5,null,'50',NaN]){
 assert.throws(()=>validate({...selected,subjectLift:v}))
 assert.throws(()=>validate({...selected,background:v}))
}
assert.throws(()=>validate({...selected,background:-1}))
assert.throws(()=>validate({...d,subjectLift:10}))
assert.throws(()=>validate({...d,background:0}))
const custom={...restored,tiles:restored.tiles.map((t,i)=>i?t:{...t,height:42})}
assert.equal(resolve({...custom,depthMix:100,inverted:true,levels:3}).parts[0].h,42)
const {depth,...brightnessOnly}=raster
const plain=imageDesign(painted,brightnessOnly,{layout:'hex',count:4})
const strokes=imageDesign(current,{...brightnessOnly,detail:sculpted.detail},{layout:'hex',count:4})
const unpainted=resolve(plain)
assert.ok(resolve(strokes).parts.some((t,i)=>unpainted.parts[i].h!==t.h))
assert.equal(imageOf(strokes).mask,undefined)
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
 const badMask={...imageOf(selected),mask:invalid}
 assert.equal(validImage(badMask),false)
 assert.throws(()=>validate({...selected,relief:{...selected.relief,image:badMask}}))
 assert.throws(()=>validate({...plain,image:badMask}))
 const badDetail={...imageOf(selected),detail:invalid}
 assert.equal(validImage(badDetail),false)
 assert.throws(()=>validate({...plain,image:badDetail}))
}
// Cover larger portable files without a large local geometry test.
assert.deepEqual(await readDesign(new Blob([designJSON(d),' '.repeat(1024*1024)])),d)
await assert.rejects(readDesign({size:designLimitMiB*1024*1024+1}),/large/)
console.log('Depth, brightness, subject masks and sculpting passed on '+layouts.length+' layouts, density edits, portable designs and invalid maps.')
