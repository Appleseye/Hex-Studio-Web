import {sequence} from './assembly.js'
import {partsList} from './parts.js'

// The PDF groups tiles into steps. The viewer can inspect each placement
// inside a step. This describes part states, never machine motion.
export function construction(d,data,plan){
 const list=data.list??partsList(d,data)
 const steps=sequence(data)
 const sources=new Map()
 let key=0
 for(const [index,bin] of (plan?.bins??[]).entries())for(const p of bin.items){
  const id=list.method==='print'?(p.id?'T'+p.id:list.keys[key++]?.id):p.id
  if(!list.byId.has(id)||sources.has(id))throw Error('Unexpected or repeated part '+id)
  const origin={id,sheet:index+1,x:p.x,y:p.y}
  if(list.method==='panel')Object.assign(origin,{w:p.w,h:p.h,strip:p.strip,turn:p.turn,netW:p.netW,netH:p.netH,origin:p.origin})
  else Object.assign(origin,{c:p.c,s:p.s})
  sources.set(id,origin)
 }
 if(plan&&!plan.oversize?.length&&!plan.large?.length&&sources.size!==list.items.length)throw Error('Missing parts in the layout')
 const frames=[],assembled=new Set()
 const append=(kind,ids,step,tile,anchor,forTile)=>{
  for(const id of ids){
   if(!list.byId.has(id)||assembled.has(id))throw Error('Unknown or repeated assembly part '+id)
   assembled.add(id)
  }
  frames.push({kind,ids,step,tile,anchor,forTile})
 }
 for(const [index,step] of steps.entries()){
  for(const {i,anchor,keys} of step.placements){
   append('tile',list.tiles[i].items.map(p=>p.id),index,i+1,anchor===undefined?undefined:anchor+1)
   const ids=keys.filter(k=>!list.seams[k].integrated).map(k=>list.seams[k].id)
   if(ids.length)append('keys',ids,index,undefined,undefined,i+1)
  }
 }
 if(assembled.size!==list.items.length)throw Error('Incomplete assembly sequence')
 return {list,steps,sources,frames,seams:list.seams}
}
export function frameAt(frames,index){
 if(!Number.isInteger(index)||index<0||index>=frames.length)throw RangeError('Assembly frame out of range')
 const visible=new Set(frames.slice(0,index+1).flatMap(frame=>frame.ids))
 return {...frames[index],visible}
}
