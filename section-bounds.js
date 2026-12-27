const cache=new WeakMap()
// The section solver owns a new token each time scale or topology changes.
// Never retain the parts array of an older frame.
const footprints=new WeakMap()
export function reuseFootprint(parts,token){footprints.set(parts,token)}
export function boundsOf(parts){
 if(cache.has(parts))return cache.get(parts)
 const token=footprints.get(parts)
 if(token?.bounds){
  let peak=0
  for(const t of parts)peak=Math.max(peak,t.h)
  const value={...token.bounds,peak}
  cache.set(parts,value)
  return value
 }
 let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,peak=0
 for(const t of parts){
  peak=Math.max(peak,t.h)
  for(const [x,y] of t.points){
   left=Math.min(left,t.x+x);right=Math.max(right,t.x+x)
   bottom=Math.min(bottom,t.y+y);top=Math.max(top,t.y+y)
  }
 }
 if(!parts.length)left=right=bottom=top=0
 const value={left,right,bottom,top,width:right-left,height:top-bottom,peak}
 if(token)token.bounds=value
 cache.set(parts,value)
 return value
}
