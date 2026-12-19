import {guidePages} from './guide.js'
import {patternsFor,templateIndex} from './templates.js'
import {makeWallReview} from './wall-process.js'
import {makeSeamReview} from './seam-process.js'
import {uKey} from './fabrication.js'
import {shopPlan} from './aids.js'

// Page links are derived from the actual pagination, including repeated
// boards and optional jig pages. Keep only the references after planning.
export function workshopIndex(d,job,plan,inch,aids){
 const groups=patternsFor(d,job,inch)
 const ranges=templateIndex(groups).ranges
 const pages=guidePages({...d,inch,includeAids:aids},job,plan,groups)
 const index=new Map()
 for(const [i,page] of pages.entries()){
  for(const [type,values] of Object.entries(page.refs??{})){
   if(!Array.isArray(values))continue
   for(const value of values)index.set(type+'/'+value,i+1)
  }
  if(page.refs?.typical)index.set('typical',i+1)
 }
 const lookup=new Map()
 for(const [i,g] of groups.entries()){
  if(!g.setup.length)continue
  const [a,b]=ranges[i],code='P'+String(i+1).padStart(3,'0')
  for(const id of g.ids)lookup.set(id,{code,profile:index.get('patterns/'+code),quantity:g.ids.length,
   template:a===b?String(a):a+'–'+b})
 }
 const choices=job.list.tiles.map(({t,walls})=>({
  tile:t.i+1,points:t.points,hex:t.n===6&&!t.joints,
  walls:walls.map(w=>({id:w.id,side:w.side,slot:!!w.seat}))
 }))
 const tools={patterns:groups,list:shopPlan({...d,inch},job,groups,plan).list}
 return {index,lookup,choices,tools}
}

export function workshopReview(build,d,job,plan,inch,aids,id,links){
 if(!uKey(d)||!plan||plan.cnc)throw Error('Choose saw-cut open-back panels with automatic, U-key or flat connections.')
 const {index,lookup,choices,tools}=links??workshopIndex(d,job,plan,inch,aids)
 const wall=makeWallReview(build,d,job,plan,inch,id,tools)
 const seam=makeSeamReview(build,d,job,plan,inch,wall.id,tools)
 if((wall.slot?.id??null)!==seam.keyId||(wall.slot?.mate??null)!==seam.mate)
  throw Error('The wall and assembly identify different joints.')
 const pages={...lookup.get(wall.id),stock:index.get('stock/'+wall.id)??index.get('boards/'+wall.board.number),
  marker:index.get('aids/'+wall.marker?.id),assembly:index.get('tiles/'+wall.tile)??index.get('typical')}
 if(pages.code!==wall.code||!pages.profile||!pages.stock||!pages.assembly)throw Error('Check the guide index for '+wall.id+'.')
 const buffers=new Set()
 function collect(mesh){
  if(!mesh)return
  for(const v of [mesh.vertProperties,mesh.triVerts,mesh.fiber])if(v)buffers.add(v.buffer)
 }
 for(const state of wall.states)for(const piece of [state.part,state.kerf,state.offcut])collect(piece)
 for(const piece of [wall.final,wall.rough,...seam.objects])collect(piece)
 for(const tool of [wall.marker,wall.ends,wall.gauge,seam.band])if(tool){
  collect(tool.seated)
  buffers.add(tool.file.buffer)
 }
 return {payload:{wall,seam,choices,pages},transfer:[...buffers]}
}
