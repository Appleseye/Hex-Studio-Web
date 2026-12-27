import {fork,uKey} from './fabrication.js'

// Two removable flat stops index an already taped wall ring from the
// outside. They see neither the cutting loads nor the clamping pressure.
// Keep the entire stop inside the strip projected from its wall so the
// stops cannot intersect each other, even on an acute convex corner.
export const stopPath=[[-5,0],[5,0],[5,18],[3,20],[-3,20],[-5,18]]
export const stopHeight=8
export function benchStops(t,wallHeight,d){
 // Allow for the entire machined slot, including CNC corner relief.
 const slot=d&&uKey(d)&&t.sides.length?fork(d):null
 if(wallHeight-(slot?slot.depth+(slot.relief||0):0)<stopHeight+2)return null
 const sides=t.points.map(([x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.points.length]
  const length=Math.hypot(u-x,v-y)
  const dx=(u-x)/length,dy=(v-y)/length
  return {i,length,dx,dy,shape:stopPath.map(([a,b])=>[(x+u)/2+dx*a+dy*b,(y+v)/2+dy*a-dx*b])}
 }).filter(s=>s.length>=16)
 // Top down on the bench, prefer the least parallel pair.
 let pair,best=.5
 for(const a of sides)for(const b of sides){
  const cross=Math.abs(a.dx*b.dy-a.dy*b.dx)
  if(cross>best+1e-7){best=cross;pair=[a,b]}
 }
 return pair||null
}
