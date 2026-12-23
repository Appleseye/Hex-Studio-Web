import {imageOf,maskSampler,cellValue} from './heightmap.js'
import {key} from './model.js'
import {imageGeometry} from './image-geometry.js'
import {reuseField} from './free-field.js'

// Crop in layout units, preserving the image frame and tile addresses.
// Shared edges define the silhouette. Export checks connector clearance.
export function cropToSubject(d){
 const mask=maskSampler(imageOf(d))
 if(!mask)return {error:'Select a subject before trimming.'}
 const pending=new Map(),geometry=imageGeometry(d)
 for(const tile of d.tiles){
  const [x,y]=geometry.center(tile),shape=geometry.shape(tile)
  if(cellValue(mask,x,y,shape.points)>=.5-1e-10)pending.set(key(tile),{tile,shape})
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
 const removed=d.tiles.length-largest.length
 if(!removed)return {doc:d,removed:0,loose:0}
 const keep=new Set(largest.map(item=>item.tile))
 const doc={...d,tiles:d.tiles.filter(t=>keep.has(t)).map(t=>({...t}))}
 // A later density edit must start from the trimmed outline.
 if(d.relief?.base){
  doc.relief={...d.relief}
  delete doc.relief.base
  reuseField(doc.relief,d.relief)
 }
 return {doc,removed,loose:count-largest.length}
}
