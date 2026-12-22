import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {validate,resolve,testPair,meshKey} from './model.js'
import {inspectDesign} from './checks.js'
import {bodyGroups} from './groups.js'
import {partsList} from './parts.js'
import {keyDepth,printPad,printProblem,printDepthLimit,needsCompact,samplePath,butterfly} from './joints.js'
import {previewSamples} from './pla-preview.js'
import {tabRoot,tabSpec} from './assembly.js'
import {kernel} from './cad.js'

const base=validate({...gallery('square')[0],method:'print',width:24,minimum:10,maximum:25,
 tiles:[10,17,25].map((height,q)=>({q,r:0,height})),integrated:true,bevel_enabled:false,numbers:true})
const data=resolve(base),{parts,joint}=data,{fit}=inspectDesign(base,data)
assert.equal(joint.depth,7.6)
assert.equal(joint.maxDepth,11.6)
assert.deepEqual(parts.map(t=>t.seamDepths),[[7.6],[11.6,7.6],[11.6]])
assert.equal(parts[1].widePad,true)
assert.ok(parts.every(t=>t.printMark!==null))
assert.ok(resolve({...base,width:8.5}).parts.every(t=>!t.widePad&&t.printMark!==null))
// A short neighbor changes a taller tile even when its own height and
// planform stay the same. Never recycle its mesh or batch the two parts.
const edit=resolve({...base,tiles:[{...base.tiles[0],height:11},...base.tiles.slice(1)]})
const t=parts[1],other=edit.parts[1]
assert.equal(t.h,other.h)
assert.notEqual(meshKey(base,t),meshKey(base,other))
assert.equal(bodyGroups([t,other]).length,2)
const pair=testPair(base,data)
assert.equal(pair[0].jointDepth,7.6)
assert.equal(pair[1].jointDepth,7.6)
assert.equal(pair[1].widePad,true)

// Check material from the socket contour to the inscribed flange arcs,
// including the maximum error of the eight-segment quarter circles.
for(const scale of [.5,1,1.25,1.5,1.75,2]){
 const {reach,half,radius:r}=printPad(scale,{widePad:true})
 for(const [x,y] of samplePath(butterfly(scale,scale===.5?tabSpec.clearance:.1))){
  const xArc=Math.max(0,Math.abs(x)-reach+r),yArc=Math.max(0,Math.abs(y)-half+r)
  assert(r*Math.cos(Math.PI/32)-Math.hypot(xArc,yArc)>2.4)
 }
}

// Even a high peak cannot make up for a low point above a socket.
const valley={...parts[0],h:36,face:{low:9.39}}
assert.equal(printProblem(base,[valley],8)?.field,'r-minimum')
valley.face.low=9.4
assert.equal(printProblem(base,[valley],8),undefined)
assert.equal(printDepthLimit(base,valley),6)
assert.equal(printPad(.5,valley,6).roof,9)
const bevel={...base,bevel_enabled:true,bevel_width:1,bevel_height:2}
valley.face.low=18.5
assert.equal(needsCompact(bevel,valley),true)
assert.equal(printDepthLimit(bevel,{...parts[0],h:12}),8)
assert.equal(printDepthLimit(base,{...parts[0],h:9.799}),7.2)

// Verify the fitted profiles against actual Boolean solids, including
// the retained material in the coupon. All dimensions are in mm.
const build=await kernel()
const plane=(mesh,z)=>mesh.vertProperties.some((v,i)=>i%3===2&&Math.abs(v-z)<.0001)
const samples=[]
build.fitPlate(fit,pair,samples)
assert.equal(samples.length,2)
assert.ok(plane(samples[0],tabRoot(7.6)))
assert.ok(plane(samples[1],7.6))
const preview=previewSamples(base,data)
for(const tile of parts){
 const mesh=build(fit,tile),exact=build.filament(mesh)
 for(const [i,s] of tile.sides.entries()){
  const depth=tile.seamDepths[i]
  assert.ok(plane(mesh,tile.tabs.includes(s)?tabRoot(depth):depth))
 }
 assert.ok(Math.abs(preview.tiles[tile.i].full/exact.full-1)<.01)
}
for(const [width,height,expected] of [[24,10,7.6],[24,25,11.6],[64,25,16]]){
 const d={...base,width,tiles:base.tiles.map(({q,r})=>({q,r,height})),integrated:false}
 const job=resolve(d),{fit}=inspectDesign(d,job)
 assert.equal(keyDepth(fit),expected)
 assert.ok(job.parts.every(t=>t.jointDepth===expected))
 assert.ok(partsList(d,job).keys.every(k=>k.stock===expected))
 assert.ok(plane(build(fit),expected))
 const old=resolve({...d,printSize:width===24?'compact':'original'})
 assert.equal(old.joint.depth,width===24?6:11.6)
 assert.ok(old.parts.every(t=>!t.widePad))
}
console.log('Matched tab depths, socket shoulders, coupon, quick PLA and interchangeable print keys passed.')
