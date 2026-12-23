import {xy,profile,neighborOffsets} from './model.js'
import {periodic} from './periodic.js'

// Layout units are independent of the final width. Reuse the motif's
// unscaled faces and offsets instead of regenerating every polygon for
// each of the growth, framing and preview passes.
export function imageGeometry(d){
 const grid=periodic(d.layout,d),cache=new Map()
 if(grid)return {center:t=>grid.position(t),shape:t=>grid.faces[grid.index(t)]}
 return {
  center:t=>xy(t,1,d.layout,d),
  shape(t){
   const band=d.layout==='mixed'?Number.isInteger(t.q):d.layout==='weave'?t.r%3:
    d.layout==='strip'?(t.q%2)+':'+(t.r%4):d.layout==='triangle'?(t.q+t.r)%2:0
   if(!cache.has(band)){
    const p=profile(d.layout,t,1,d)
    cache.set(band,{...p,offsets:neighborOffsets(d,t,p)})
   }
   return cache.get(band)
  }
 }
}
