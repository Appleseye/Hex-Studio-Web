import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {kernel,keyShape} from './cad.js'
import {gallery} from './gallery.js'
import {encodePixels} from './heightmap.js'
import {imageDesign} from './image-design.js'
import {resolve,validate} from './model.js'
import {sectionExport,sectionHeights,clearSectionPlan} from './section-export.js'
import {unzipSync,strFromU8} from 'fflate'
import {sectionMesh,sectionKey} from './section-mesh.js'
import {sectionPlan} from './section-plan.js'

// A 4.8768 mm hex field used to leave 0.129 mm between a rounded
// pocket and the next turn of the seam, even though the key fitted.
const raster={w:8,h:8,pixels:encodePixels(Uint8Array.from({length:64},(_,i)=>4*i))}
const first={...gallery()[0],method:'print',bed_x:100,bed_y:100,bed_z:256}
// A long seam can still be unusable. At 1.5 mm pitch neither part can
// surround a lobe between the deep teeth, even near the middle of the seam.
const teeth=Array.from({length:41},(_,i)=>[i%2?5:-5,i*1.5-30])
const outlines=[[[-60,-30],...teeth,[-60,30]],[[60,-30],[60,30],...teeth.reverse()]]
const parts=outlines.map((outline,i)=>{
 const x=i?30:-30
 return {i,x,y:0,h:16,flat:60,n:outline.length,points:outline.map(([u,v])=>[u-x,v])}
})
const unsafe={width:60,parts,edges:[[0,1]]}
const flat=imageDesign(first,raster,{layout:'hex',count:16,sections:true,photoMode:'flat'})
const blocked=sectionPlan(flat,unsafe,{review:true}).summary
assert.deepEqual(blocked.keys,[])
assert.deepEqual(blocked.unconnected,[1,2])
assert.ok(blocked.issue)
assert.throws(()=>sectionPlan(flat,unsafe),/key/i)

// A 20 mm seam has only 3 mm of usable length between end margins.
const short={...unsafe,parts:parts.map(p=>({...p,points:[[-30,-10],[30,-10],[30,10],[-30,10]],n:4}))}
const centered=sectionPlan(flat,short).summary.keys
assert.equal(centered.length,1)
assert.equal(centered[0].y,0)
assert.equal(centered[0].wall,2.5)

const build=await kernel(),m=await init()
m.setup()
const refs=[],keep=o=>(refs.push(o),o)
try{
 const spec={method:'print',...sectionKey}
 const key=keep(new m.Manifold(new m.Mesh(build(spec))))
 const wing=keep(new m.CrossSection([keyShape(spec)]))
 const pocket=keep(wing.offset(.1,'Miter'))
 // Start at the tangent of the rounded end, 2.707 mm along the
 // compact key. Exclude the open neck from the material requirement.
 const end=keep(keep(m.CrossSection.square([3,6],true)).translate([2.707+1.5,0]))
 const lobe=keep(pocket.intersect(end))
 assert.ok(lobe.area()>1)
 for(const layout of ['hex','square','adaptive']){
  // Rotating 30° off a diagonal hex edge already leaves 1.526 mm.
  // The optimizer should at least approach that known working placement.
  const required=layout==='hex'?1.5:1.32
  const guard=keep(keep(lobe.offset(required,'Round',2,96)).subtract(pocket))
  const doc=validate({...imageDesign(first,raster,{layout,count:400,sections:true,photoMode:'sculpted'}),width:4.8768})
  const data=resolve(doc),plan=sectionPlan(doc,data)
  const {keys}=plan.summary
  assert.equal(plan.sections.length,4)
  assert.equal(keys.length,4,layout)
  assert.ok(keys.every(k=>k.wall>=required))
  assert.deepEqual(sectionPlan(doc,data,{review:true}).summary.keys,keys)
  const weakest=keys.reduce((a,b)=>b.wall<a.wall?b:a)
  const sample=build.sectionFitPlate(spec,[plan.sections[weakest.a-1],plan.sections[weakest.b-1]],weakest)
  const plate=keep(new m.Manifold(new m.Mesh(sample)))
  assert.equal(plate.status(),'NoError')
  assert.equal(plate.decompose().map(keep).length,3)
  const testSlice=keep(plate.slice(3))
  const core=keep(m.CrossSection.square(11,true))
  const previous=globalThis.postMessage
  try{
   let file
   globalThis.postMessage=msg=>{file=msg.file}
   await sectionExport({d:doc,id:1,mode:'fit'},()=>build)
   const files=unzipSync(file)
   assert.ok(files['joint-test.stl'].length>84)
   const note=strFromU8(files['PRINT.txt'])
   assert.ok(note.includes('Section 0'+weakest.a+' (left)')&&note.includes('section 0'+weakest.b+' (right)'))
  }finally{
   clearSectionPlan()
   if(previous===undefined)delete globalThis.postMessage
   else globalThis.postMessage=previous
  }
  for(const s of plan.sections){
   const mesh=sectionMesh(doc,s,sectionHeights(doc,s,plan),build)
   const part=keep(new m.Manifold(new m.Mesh(mesh)))
   assert.equal(part.status(),'NoError')
   // The middle of the engagement sees the full socket, before the roof ramp.
   const slice=keep(part.slice(3))
   const joins=keys.filter(k=>k.a===s.id||k.b===s.id)
   assert.equal(joins.length,s.sockets.length)
   for(const {a,b,x,y,angle} of joins){
    const at=[x-s.x,y-s.y],label=layout+' '+a+'–'+b+' section '+s.id
    if(x===weakest.x&&y===weakest.y){
     // The coupon must actually preserve the socket and seam turns.
     const actual=keep(keep(slice.translate([-at[0],-at[1]])).intersect(core))
     const crop=keep(keep(testSlice.translate([a===s.id?11.5:-11.5,0])).intersect(core))
     assert.ok(keep(actual.subtract(crop)).area()+keep(crop.subtract(actual)).area()<.001,label+' joint test mismatch')
    }
    if(layout==='square')assert.ok(Math.abs(Math.sin(2*angle*Math.PI/180))<1e-6,label)
    const placed=keep(keep(key.rotate([0,0,angle])).translate([...at,0]))
    assert.ok(Math.abs(keep(part.intersect(placed)).volume())<1e-7,label+' blocks the key')
    const wall=keep(keep(guard.rotate(angle+(s.id===a?180:0))).translate(at))
    const missing=keep(wall.subtract(slice)).area()
    assert.ok(missing<.0001,label+' lacks '+missing+' mm² of material around the rounded end')
   }
  }
 }
 console.log('Section key walls and insertion clearance passed for small hexagons, squares and adaptive Voronoi.')
}finally{
 for(const o of refs.reverse())o.delete()
}
