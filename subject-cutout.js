import {imageOf,maskSampler,cellValue} from './heightmap.js'
import {key} from './model.js'
import {imageGeometry} from './image-geometry.js'
import {reuseField,resample} from './free-field.js'

// Crop in layout units, preserving the image frame and tile addresses.
// Shared edges define the silhouette. Export checks connector clearance.
function selectSubject(d,samples){
 const mask=maskSampler(imageOf(d))
 if(!mask)return {error:'Select a subject before trimming.'}
 const pending=new Map(),geometry=imageGeometry(d)
 for(const [i,tile] of d.tiles.entries()){
  const coverage=samples?.[4*i+2]
  // Import has already sampled the mask. Resolve float32 ties at full precision.
  if(coverage<.5-1e-7)continue
  const shape=geometry.shape(tile)
  if(coverage>.5+1e-7||cellValue(mask,...geometry.center(tile),shape.points)>=.5-1e-10)pending.set(key(tile),{tile,shape})
 }
 const count=pending.size
 if(!count)return {error:'No tile is at least half selected. Enlarge the selection or add more tiles.'}

 // In a tie, keep the first group in the design's existing tile order.
 let largest=[]
 for(const [id,first] of pending){
  pending.delete(id)
  const group=[first]
  for(const {tile,shape} of group){
   for(const offset of shape.offsets){
    if(!offset)continue
    const next=key({q:tile.q+offset[0],r:tile.r+offset[1]})
    if(pending.has(next)){
     group.push(pending.get(next))
     pending.delete(next)
    }
   }
  }
  if(group.length>largest.length)largest=group
 }
 return {keep:new Set(largest.map(item=>item.tile)),loose:count-largest.length}
}

export function cropToSubject(d){
 const {error,keep,loose}=selectSubject(d)
 if(error)return {error}
 const removed=d.tiles.length-keep.size
 if(!removed)return {doc:d,removed:0,loose:0}
 const doc={...d,tiles:d.tiles.filter(t=>keep.has(t)).map(t=>({...t}))}
 // A later density edit must start from the trimmed outline.
 if(d.relief?.base){
  doc.relief={...d.relief}
  delete doc.relief.base
  reuseField(doc.relief,d.relief)
 }
 return {doc,removed,loose}
}

// Only the printable footprint enters geometry, plate planning and exports.
// Store the missing addresses with their original positions for reversible
// editing. An empty list keeps the switch on even with a full selection.
export function restoreBackground(d){
 if(!d.omitted)return d
 const {omitted,...full}=d
 const tiles=[]
 let visible=0,hidden=0
 while(tiles.length<d.tiles.length+omitted.length){
  tiles.push(omitted[hidden]?.[0]===tiles.length?omitted[hidden++][1]:d.tiles[visible++])
 }
 return {...full,tiles}
}

export function filterSubject(full,flags){
 const tiles=[],omitted=[]
 full.tiles.forEach((tile,i)=>{
  if(flags[i])omitted.push([i,tile])
  else tiles.push(tile)
 })
 return {...full,tiles,omitted}
}

export function printSubject(d,samples){
 const full=restoreBackground(d)
 const {error,keep,loose}=selectSubject(full,samples)
 if(error)return {error}
 const flags=Uint8Array.from(full.tiles,t=>!keep.has(t))
 return {doc:filterSubject(full,flags),flags,loose,removed:full.tiles.length-keep.size}
}

// Manual Draw strokes can expose a formerly hidden tile. Preserve its
// height and position instead of appending a second copy at the same address.
export function addTiles(d,fresh,limit){
 const hidden=new Set(d.omitted?.map(([,t])=>key(t)))
 const show=new Set(),extra=[]
 const room=limit-d.tiles.length-hidden.size
 for(const t of fresh){
  if(hidden.has(key(t)))show.add(key(t))
  else if(extra.length<room)extra.push({...t,height:null})
 }
 const added=show.size+extra.length
 if(!added)return {doc:d,added}
 if(show.size){
  const flags=new Uint8Array(d.tiles.length+hidden.size)
  for(const [i,t] of d.omitted)if(!show.has(key(t)))flags[i]=1
  d=filterSubject(restoreBackground(d),flags)
 }
 return {doc:{...d,tiles:d.tiles.concat(extra)},added}
}

export function eraseTiles(d,brush){
 const tiles=d.tiles.filter(t=>!brush.has(key(t)))
 if(tiles.length===d.tiles.length)return d
 if(!d.omitted)return {...d,tiles}
 // Original indices shift only for explicitly erased visible tiles.
 let deleted=0,visible=0
 const omitted=d.omitted.map(([i,t],j)=>{
  while(visible<i-j){
   if(brush.has(key(d.tiles[visible])))deleted++
   visible++
  }
  return [i-deleted,t]
 })
 return {...d,tiles,omitted}
}

// Density strokes must be reversible across the boundary of the mask.
export function resampleSubject(d,relief){
 if(!d.omitted||d.relief===relief)return resample(d,relief)
 const result=resample(restoreBackground(d),relief)
 return result.error?result:printSubject(result.doc)
}
