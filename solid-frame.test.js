import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {solidGeometry} from './solid-geometry.js'
import {buildFrame} from './solid-frame.js'
import {faceID} from './solid-project.js'
import {pilotIDs} from './solid-snap.js'
import {snapMap} from './solid-snap-map.js'

const m=await init()
m.setup()
const M=m.Manifold,refs=[],keep=o=>(refs.push(o),o)
const box=(size,center)=>keep(keep(M.cube(size,true)).translate(center))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)

try{
 const model=solidGeometry({kind:'rhombic-triacontahedron',size:203.2,thickness:3.175,gap:.2})
 const pad=keep(new m.CrossSection([[[-15,-10],[15,-10],[17,-8],[17,8],[15,10],[-15,10],[-17,8],[-17,-8]]]))
 // One off-center key makes mirrored or reversed seat placements observable.
 const key=box([2,3,2],[13,-4,-.8])
 const slot=box([18,6,12],[0,0,3])
 const seat=keep(keep(keep(pad.extrude(5)).subtract(slot)).add(key))
 const frame=(model,ids)=>keep(buildFrame(m,model,{seat,depth:5,ids}))
 const trial=[30,26,27,28,29],pilot=frame(model,trial),full=frame(model)
 for(const [part,ribs] of [[full,60],[pilot,6]]){
  const check=keep(new M(part.getMesh()))
  assert.equal(check.status(),'NoError')
  assert.equal(check.decompose().map(keep).length,1)
  // Each pad has a through slot. Every further link after a spanning
  // tree adds one more loop. This also catches missing or merged ribs.
  assert.equal(check.genus(),ribs+1)
 }
 near(keep(pilot.subtract(full)).volume(),0)

 // The same quill fills every seat. The two outside views share four
 // seats, but the checklist must visit each seat once and finish at F30.
 for(const ids of [pilotIDs,model.order]){
  const svg=snapMap(model,ids)
  assert.ok(svg.includes('Print '+ids.length+' copies of the same quill.'))
  assert.match(svg,/All copies are interchangeable. F-numbers identify seats/)
  assert.doesNotMatch(svg,/crown/i)
  const [drawing,order]=svg.split('Seat order')
  assert.deepEqual(new Set(drawing.match(/F\d\d/g)),new Set(ids.map(faceID)))
  const checklist=[...order.matchAll(/>(F\d\d)<\/text>/g)].map(m=>m[1])
  assert.deepEqual(checklist,ids.map(faceID))
  assert.equal(checklist.at(-1),'F30')
 }

 const clip=box([17.99,5.99,10],[0,0,3])
 const wings=box([18,6,3],[0,0,6.5])
 for(const f of model.faces){
  // Independently project the whole frame into this panel's print axes.
  const axes=[f.u,f.v,f.normal.map(v=>-v)]
  const matrix=[0,1,2].flatMap(i=>[...axes.map(axis=>axis[i]),0])
  const offsets=axes.map(axis=>-axis.reduce((s,v,i)=>s+v*f.center[i],0))
  offsets[2]-=model.thickness
  const local=full.transform([...matrix,...offsets,1])
  try{
   near(local.boundingBox().min[2],-1.8)
   for(const [test,volume] of [[key,key.volume()],[clip,0],[wings,0]]){
    const overlap=local.intersect(test)
    try{near(overlap.volume(),volume)}finally{overlap.delete()}
   }
  }finally{local.delete()}
 }

 // Reuse the same seat with a different adjacency and a 90° dihedral.
 assert.equal(frame(solidGeometry({kind:'cube'})).genus(),13)
 assert.throws(()=>buildFrame(m,model,{seat,depth:NaN}),/dimensions/)
 assert.throws(()=>frame(model,[1,30]),/connected/)
 assert.throws(()=>frame(model,[1,1]),/distinct/)
 assert.throws(()=>frame(solidGeometry({...model,size:100})),/Enlarge/)
}finally{for(const ref of refs.reverse())ref.delete()}
