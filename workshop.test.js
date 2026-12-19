import assert from 'node:assert/strict'
import walnut from './site/Walnut-trio.hex.json' with {type:'json'}
import {restoreDesign,resolve,validate} from './model.js'
import {gallery} from './gallery.js'
import {inspectDesign} from './checks.js'
import {sheetPlan} from './sheets.js'
import {partsList} from './parts.js'
import {kernel} from './cad.js'
import {templates} from './templates.js'
import {guidePages} from './guide.js'
import {workshopReview,workshopIndex} from './workshop.js'
import {makeCapReview} from './cap-process.js'

const build=await kernel()
function setup(design,inch,aids){
 const data=resolve(design),{fit:d,issues}=inspectDesign(design,data)
 assert.deepEqual(issues,[])
 const list=partsList(d,data),job={...data,list},plan=sheetPlan(d,data,list)
 const links=workshopIndex(d,job,plan,inch,aids)
 const guide=guidePages({...d,inch,includeAids:aids},job,plan)
 const read=id=>{
  const {payload,transfer}=workshopReview(build,d,job,plan,inch,aids,id,links)
  const {wall,seam,pages}=structuredClone(payload,{transfer})
  assert.ok(transfer.every(b=>b.byteLength===0))
  assert.equal(wall.id,seam.wall)
  assert.ok(guide[pages.stock-1].refs.stock?.includes(wall.id)||guide[pages.stock-1].refs.boards?.includes(wall.board.number))
  assert.ok(guide[pages.profile-1].refs.patterns.includes(wall.code))
  assert.ok(guide[pages.assembly-1].refs.tiles.includes(wall.tile)||guide[pages.assembly-1].refs.typical)
  if(pages.marker)assert.ok(aids&&guide[pages.marker-1].refs.aids.includes(wall.marker.id))
  assert.ok(wall.final.triVerts.length&&seam.objects.every(o=>o.triVerts.length))
  assert.ok([...wall.steps,...seam.steps].every(s=>s.detail&&s.title&&s.phase))
  return {wall,seam,pages}
 }
 return {read,links,job,plan,d}
}
const design=restoreDesign(walnut)
for(const inch of [true,false]){
 const {read,links,job,plan,d}=setup(design,inch,inch)
 const paper=templates(d,job,inch,'Test')
 const walls=links.choices.flatMap(c=>c.walls)
 assert.equal(walls.length,18)
 assert.equal(walls.filter(w=>w.slot).length,6)
 const pairs=new Map()
 for(const {id,slot} of walls){
  const {wall,seam,pages}=read(id)
  const g=paper.walls.find(g=>g.ids.includes(id))
  assert.equal(pages.code,g.code)
  assert.equal(pages.template.replace('–','-'),g.range)
  assert.equal(pages.quantity,g.ids.length)
  assert.equal(!!wall.slot,slot)
  assert.equal(seam.steps.at(-1).kind,slot?'whole':'close')
  if(slot){
   assert.equal(seam.keys.length,3)
   const sequence=seam.steps.filter(s=>s.active)
   assert.deepEqual(sequence.map(s=>s.kind),['tile','tile','keys','tile','keys'])
   assert.deepEqual(new Set(sequence.at(-1).visible),new Set(job.list.items.map(p=>p.id)))
   assert.ok(seam.band.file.length&&seam.band.seated.triVerts.length)
   assert.ok(wall.marker.file.length)
   assert.equal(!!pages.marker,inch)
   pairs.set(id,seam.mate)
  }
 }
 for(const [a,b] of pairs)assert.equal(pairs.get(b),a)
 assert.equal(read().wall.id,[...pairs.keys()][0])
 for(const {tile} of links.choices)assert.equal(makeCapReview(build,d,job,plan,inch,tile).id,'C'+tile)
 assert.throws(()=>read('T999-S99'),/wall/)
 assert.throws(()=>workshopReview(build,d,job,{...plan,cnc:true},inch,inch),/saw-cut/)
}
// Exercise off-center slots, mixed wall lengths and the typical assembly page.
const irregular=validate({...gallery('voronoi')[0],method:'panel',plate:false,join:'auto',lid:'miter',
 sheetMode:'saw',thickness:6.35,minimum:64,maximum:120,width:320,seed:1,irregularity:45,stockForm:'sheet',kerf:3.175})
const {read}=setup(irregular,false,false)
const {wall,seam}=read()
assert.equal(read(seam.mate).seam.mate,wall.id)
assert.equal(seam.band,null)
console.log('Workshop pages, wall IDs, two-way seam links, CAD transfers and cap handoff passed.')
