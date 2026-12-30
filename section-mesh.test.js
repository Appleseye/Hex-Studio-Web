import assert from 'node:assert/strict'
import init from 'manifold-3d'
import {kernel} from './cad.js'
import {sectionKey,sectionMesh,sectionMinHeight} from './section-mesh.js'
import {sectionGuide} from './section-guide.js'
import {sectionPlan} from './section-plan.js'
import {buildCustom} from './section-body.js'
import {sectionHeights} from './section-export.js'
import {encodePixels} from './heightmap.js'
import {imageDesign} from './image-design.js'
import {printSubject} from './subject-cutout.js'
import {gallery} from './gallery.js'
import {resolve} from './model.js'
import {unzlibSync} from 'fflate'

const build=await kernel()
const m=await init()
m.setup()
const refs=[],keep=obj=>(refs.push(obj),obj)
const d={method:'print',numbers:true,...sectionKey}
function solid(mesh){
 const body=keep(new m.Manifold(new m.Mesh(mesh)))
 assert.equal(body.status(),'NoError')
 const components=body.decompose().map(keep)
 assert.equal(components.length,1,'Detached material')
 assert.equal(body.boundingBox().min[2],0)
 assert.ok(body.volume()>0)
 return body
}
function clear(a,b){
 assert.ok(Math.abs(keep(a.intersect(b)).volume())<1e-7,'Parts overlap')
}
function guideText(bytes){
 const text=Buffer.from(bytes).toString('latin1'),pages=[]
 for(const stream of text.matchAll(/\nstream\n(.*?)\nendstream/gs)){
  const pdf=Buffer.from(unzlibSync(Buffer.from(stream[1],'latin1'))).toString('latin1')
  pages.push([...pdf.matchAll(/<([\da-f]+)> Tj/g)].map(m=>Buffer.from(m[1],'hex').toString('latin1')).join(' '))
 }
 return pages
}
// Manifold validates connectivity but cannot tell whether a fan edge
// crosses a deep valley. Check each side's winding on the actual output.
function checkWalls({triVerts:q,vertProperties:p},w,h){
 const extent=[Math.fround(w/2),Math.fround(h/2)]
 for(let i=0;i<q.length;i+=3){
  const x=3*q[i],y=3*q[i+1],z=3*q[i+2]
  let area=0
  for(let k=0;k<3;k++){
   const a=(k+1)%3,b=(k+2)%3
   const normal=(p[y+a]-p[x+a])*(p[z+b]-p[x+b])-(p[y+b]-p[x+b])*(p[z+a]-p[x+a])
   area+=normal*normal
   const c=p[x+k]
   if(k<2&&Math.abs(c)===extent[k]&&p[y+k]===c&&p[z+k]===c)assert.ok(normal*c>0,'Folded wall')
  }
  assert.ok(area>0,'Collapsed triangle')
 }
}

try{
 const key=solid(build(d))
 const nx=24,ny=17,stride=nx+1,w=63.5,h=51.75
 const left=[],right=[],sections=[]
 for(let a=0;a<2;a++){
  const dir=a?-1:1
  const at=dir*w/2
  const section={w,h,id:a+1,sockets:[{x:at,y:0,angle:a?180:0}]}
  const z=Float32Array.from({length:stride*(ny+1)},(_,i)=>
   15+Math.sin((i%stride+nx*a)*1.7)*2+Math.cos(Math.floor(i/stride)*2.7)*3)
  const mesh=sectionMesh(d,section,{nx,ny,z},build)
  checkWalls(mesh,w,h)
  const body=solid(mesh)
  const v=mesh.vertProperties
  for(let i=0;i<v.length;i+=3){
   if(v[i]===at&&v[i+2]>=10)(a?right:left).push([v[i+1],v[i+2]])
  }
  const placed=keep(body.translate([-at,0,0]))
  sections.push(placed)
  clear(placed,key)
  assert.ok(body.volume()<w*h*12,'Missing cavity')
  const bare=solid(sectionMesh({...d,numbers:false},section,{nx,ny,z},build))
  assert.ok(keep(bare.slice(.61)).area()<=keep(body.slice(.61)).area()+1e-6)
  assert.ok(keep(body.slice(.61)).area()>keep(body.slice(.59)).area(),'Missing ID recess')
 }
 clear(...sections)
 assert.equal(left.length,ny+1)
 assert.deepEqual(left,right)

 // This seam crosses the centre of the butterfly three times. Both
 // sections need the full pocket cutter and no material past the seam.
 const profile=keep(new m.CrossSection([[[-60,-32],[0,-32],[0,-2],[.8,-1],[-.8,1],[0,2],[0,32],[-60,32]]]))
 const shape=keep(profile.extrude(sectionMinHeight)),pair=[]
 for(const angle of [0,180]){
  const original=keep(shape.rotate([0,0,angle]))
  const {vertProperties:vertices,triVerts:indices}=original.getMesh()
  const section={w:122,h:64,id:angle?2:1,sockets:[{x:0,y:0,angle}],mark:{x:angle?34:-34,y:0}}
  const part=solid(sectionMesh(d,section,{body:{vertices,indices}},build))
  assert.ok(part.volume()<original.volume()*.8)
  clear(part,key)
  pair.push(part)
 }
 clear(...pair)
 const flat={nx:1,ny:1,z:new Float32Array(4).fill(sectionMinHeight-.1)}
 const joined={w,h,id:1,sockets:[{x:w/2,y:0,angle:0}]}
 assert.throws(()=>sectionMesh(d,joined,flat,build),/height/)
 solid(sectionMesh(d,{...joined,sockets:[]},flat,build))
 // Drive the outline builder with the same resolved cells as the worker.
 // Include a hole through the entire body and a deliberately high cell.
 const raster={w:25,h:25,pixels:encodePixels(Uint8Array.from({length:625},(_,i)=>128+119*Math.sin(i/8)))}
 for(const [layout,params] of [['square',{curvature:0,levels:4}],['adaptive',{bevel_enabled:true,bevel_width:.5}],['mixed',{curvature:50}],['hex',{}]]){
  // The half-width of a 6.53125 mm square falls on a corner hash tie.
  const span=layout==='square'?32.65625:123
  const initial=imageDesign(gallery()[0],raster,{layout,count:25,size:[span,span],sections:true})
  const doc={...initial,numbers:true,...params}
  if(layout==='square')doc.tiles=doc.tiles.filter(t=>t.q||t.r)
  if(layout==='mixed')doc.tiles[0].height=30
  const plan=sectionPlan(doc,resolve(doc)),s=plan.sections[0]
  const custom=buildCustom(doc,s,s.tiles,Math.min(3,plan.steps))
  const mesh=sectionMesh(doc,s,custom,build)
  checkWalls(mesh,s.w,s.h)
  const section=solid(mesh)
  if(layout==='mixed')assert.equal(section.boundingBox().max[2],30)
  if(layout==='square'){
   assert.equal(s.loops.length,2)
   assert.equal(s.mark,null)
   const empty=keep(m.Manifold.cube([4,4,50],true))
   clear(section,empty)
   const pages=guideText(sectionGuide(doc,plan.summary,false))
   assert.equal(pages.length,1)
   assert.match(pages[0],/Mark starred IDs/)
  }
 }
 // A 7 × 7 grid with a square ring selected. Neither the outer row
 // nor the center cell should leave any backing in the printed solid.
 const ring={w:63,h:63,pixels:encodePixels(new Uint8Array(63*63).fill(133)),
  mask:encodePixels(Uint8Array.from({length:63*63},(_,i)=>{
   const r=Math.max(Math.abs(i%63-31),Math.abs(Math.floor(i/63)-31))
   return r>=5&&r<=22?255:0
  }))}
 for(const photoMode of ['sculpted',undefined]){
  const full=imageDesign(gallery()[0],ring,{layout:'square',count:49,size:[105,105],sections:true,photoMode})
  const {doc}=printSubject(full)
  const plan=sectionPlan(doc,resolve(doc)),s=plan.sections[0]
  assert.equal(plan.sections.length,1)
  assert.equal(s.tiles.length,24)
  assert.equal(s.loops.length,2)
  const piece=solid(sectionMesh(doc,s,sectionHeights(doc,s,plan),build))
  const {min,max}=piece.boundingBox()
  assert.deepEqual([max[0]-min[0],max[1]-min[1]],[75,75])
  assert.ok(keep(piece.slice(1)).area()<24*15*15,'Missing cavity under selected cells')
  clear(piece,keep(m.Manifold.cube([12,12,80],true)))
 }
 for(const layout of ['square','hex']){
  const job=imageDesign({...gallery()[0],method:'print',bed_x:100,bed_y:100,bed_z:256},raster,
   {layout,count:100,size:[150,150],sections:true,photoMode:'sculpted'})
  const layoutPlan=sectionPlan(job,resolve(job))
  assert.ok(layoutPlan.summary.keys.length>0)
  for(const s of layoutPlan.sections){
   const mesh=sectionMesh(job,s,sectionHeights(job,s,layoutPlan),build)
   if(s.box)checkWalls(mesh,s.w,s.h)
   const piece=solid(mesh)
   for(const socket of s.sockets){
    const rotated=keep(key.rotate([0,0,socket.angle]))
    clear(piece,keep(rotated.translate([socket.x,socket.y,0])))
   }
  }
 }
 const doc=imageDesign(gallery()[0],raster,{layout:'hex',count:144,size:[440,440],sections:true})
 const {summary}=sectionPlan(doc,resolve(doc))
 const [front,back]=guideText(sectionGuide(doc,summary,true))
 assert.match(front,/section-01\.stl/)
 assert.match(front,/Light backing/)
 assert.match(front,/keys\.stl/)
 assert.ok(front.includes(summary.sections.length+' sections'))
 assert.ok(back.includes(summary.keys.length+' keys'))
 assert.match(back,/UNDERSIDE/)
 const square=imageDesign(gallery()[0],raster,{layout:'square',count:100,size:[135,135],sections:true})
 const sample=sectionPlan(square,resolve(square)),one=sample.sections[0]
 const surface=sectionHeights(square,one,sample)
 for(const heavyBacking of [false,true]){
  const mesh=sectionMesh({...square,heavyBacking},one,surface,build)
  const est=sample.summary[heavyBacking?'thick':'light']
  const sampled=build.filament(mesh,false).values[0]*.00124
  assert.ok(Math.abs(est-sampled)<.16*sampled,'Quick PLA estimate diverged from sampled relief')
 }
 console.log('Section sockets, labels, open ribs, relief seams and custom outlines passed.')
}finally{
 for(const ref of refs.reverse())ref.delete()
}
