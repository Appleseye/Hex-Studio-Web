import {markRects,seatLocations} from './fabrication.js'
import {printPad} from './joints.js'

// In tile-local XY an inward half-plane is nx*x + ny*y >= offset.
// Erode it by the actual digit strokes rather than a generic text box.
function clearance(nx,ny,strokes){
 let extent=-Infinity
 for(const [x,y,w,h] of strokes)extent=Math.max(extent,
  (w*Math.abs(nx)+h*Math.abs(ny))/2-x*nx-y*ny)
 return extent
}

export function clip(poly,nx,ny,offset){
 if(!poly.length)return poly
 const out=[]
 let [x,y]=poly.at(-1),a=x*nx+y*ny-offset
 for(const p of poly){
  const b=p[0]*nx+p[1]*ny-offset
  if((a<0)!==(b<0)){
   const t=a/(a-b)
   out.push([x+t*(p[0]-x),y+t*(p[1]-y)])
  }
  if(b>=0)out.push(p)
  ;[x,y]=p
  a=b
 }
 return out
}

const center=poly=>[0,1].map(i=>poly.reduce((sum,p)=>sum+p[i],0)/poly.length)

// Only sockets have interior ramps. Bound the rounded shoulder at the
// lowest Z touched by the recess, where the ramp sticks out the farthest.
function ramps(t){
 const {roof,reach,half}=printPad(t.resolvedKey/16)
 const depth=reach-Math.max(0,t.h-2.42-roof)
 if(depth<=2.4)return []
 const out=[]
 // Tab IDs are joint directions, not polygon edge indices. On a regular
 // polygon the first vertex is already half a side beyond direction zero.
 for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
  if(t.tabs?.includes(t.sides[i]))continue
  const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
  // A mark can clear the inner edge or either end of the pad.
  out.push([[-c,-s,depth+.1-x*c-y*s],[-s,c,half+.1-x*s+y*c],[s,-c,half+.1+x*s-y*c]])
 }
 return out
}

// Preserve the existing center wherever possible. Otherwise find the
// feasible center region at each fixed, upright size, largest first.
export function printMark(t,d){
 const compact=t.resolvedKey===8,[cx,cy]=compact&&t.markCenter||[0,0]
 const bevel=d.bevel_enabled&&d.bevel_height>1.4?2*d.bevel_width/t.flat*(1-1.4/d.bevel_height):0
 const walls=t.points.map(([x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n],length=Math.hypot(u-x,v-y)
  const nx=(y-v)/length,ny=(u-x)/length,offset=x*nx+y*ny
  return [nx,ny,offset+Math.max(2.5,-offset*bevel+.1)]
 })
 const seats=ramps(t)
 const sizes=compact?['compact','small','micro']:['standard','compact','small','micro']
 for(const size of sizes){
  const strokes=markRects({...t,printMark:{x:0,y:0,size}})
  const centered=([nx,ny,offset])=>cx*nx+cy*ny>=offset+clearance(nx,ny,strokes)
  if(walls.every(centered)&&seats.every(options=>options.some(centered)))
   return size===sizes[0]?undefined:{x:cx,y:cy,size}
  const bound=16+Math.max(...t.points.map(([x,y])=>Math.hypot(x,y)))
  let region=[[-bound,-bound],[bound,-bound],[bound,bound],[-bound,bound]]
  const trim=(poly,[nx,ny,offset])=>clip(poly,nx,ny,offset+clearance(nx,ny,strokes))
  for(const wall of walls){
   region=trim(region,wall)
   if(!region.length)break
  }
  if(!region.length)continue
  // Only branch if a ramp actually constrains the proposed center.
  function place(poly){
   const [x,y]=center(poly)
   for(const options of seats){
    if(options.some(([nx,ny,b])=>x*nx+y*ny>=b+clearance(nx,ny,strokes)-1e-7))continue
    for(const edge of options){
     const next=trim(poly,edge)
     const result=next.length&&place(next)
     if(result)return result
    }
    return null
   }
   return {x,y,size}
  }
  const found=place(region)
  if(found)return found
 }
 return null
}
