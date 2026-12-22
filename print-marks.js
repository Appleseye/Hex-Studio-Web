import {markRects,seatLocations} from './fabrication.js'
import {printPad,keyDepth,fixedPrint,printDepthLimit,widerFlange} from './joints.js'

// Reserve room for an existing underside ID. A taller shoulder reaches
// farther into the cavity. Give up the extra width first, then only as
// many 0.2 mm steps of depth as needed on the affected tile.
function roomForMark(t,d,limit,floor){
 if(!d.numbers||t.face||t.sides.length===(t.tabs?.length??0))return limit
 const {roof,reach}=printPad(t.resolvedKey/16,t,limit)
 if(t.h>=roof+reach+.02)return limit
 const fits=jointDepth=>printMark({...t,jointDepth,seamDepths:t.seamDepths?.map(v=>Math.min(v,jointDepth))},d)!==null
 if(fits(limit))return limit
 const wide=t.widePad
 if(t.widePad){
  delete t.widePad
  if(fits(limit))return limit
 }
 if(limit<=floor||!fits(floor)){
  if(wide)t.widePad=true
  return limit
 }
 let lo=Math.round(floor*5),hi=Math.round(limit*5)
 while(hi-lo>1){
  const mid=(lo+hi)>>1
  if(fits(mid/5))lo=mid
  else hi=mid
 }
 return lo/5
}

// One depth for interchangeable loose keys. Built-in tabs are captive,
// so each seam can use the depth both of its neighbors have room for.
export function resolvePrintJoints(d,parts,joint,pairs){
 const floor=keyDepth({resolvedKey:joint.id})
 const connected=parts.filter(t=>t.sides.length)
 if(!connected.length)return
 for(const t of connected){
  if(!fixedPrint(d)&&widerFlange(t))t.widePad=true
  t.jointDepth=printDepthLimit(d,t)
 }
 joint.depth=Math.min(...connected.map(t=>t.jointDepth))
 if(!pairs){
  for(const t of connected)joint.depth=roomForMark(t,d,joint.depth,floor)
  for(const t of connected)t.jointDepth=joint.depth
  return
 }
 for(const t of connected)t.seamDepths=Array(t.sides.length)
 for(const [a,i,b,j] of pairs)a.seamDepths[i]=b.seamDepths[j]=Math.min(a.jointDepth,b.jointDepth)
 // The ID occupies space over the receiving socket only. A busy tile
 // can keep full-length outgoing tabs even if its own socket is shorter.
 if(d.numbers){
  for(const t of connected)t.jointDepth=roomForMark(t,d,Math.max(...t.seamDepths),floor)
  for(const [a,i,b,j] of pairs){
   const socket=a.install<b.install?b:a
   a.seamDepths[i]=b.seamDepths[j]=Math.min(a.seamDepths[i],socket.jointDepth)
   joint.depth=Math.min(joint.depth,a.seamDepths[i])
  }
 }
 for(const t of connected)t.jointDepth=Math.max(...t.seamDepths)
 joint.maxDepth=Math.max(...connected.map(t=>t.jointDepth))
}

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
 const pad=printPad(t.resolvedKey/16,t)
 if(pad.reach-Math.max(0,t.h-2.42-pad.roof)<=2.4)return []
 const out=[]
 // Tab IDs are joint directions, not polygon edge indices. On a regular
 // polygon the first vertex is already half a side beyond direction zero.
 for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
  if(t.tabs?.includes(t.sides[i]))continue
  const {roof,reach,half}=t.seamDepths?printPad(.5,t,t.seamDepths[i]):pad
  const depth=reach-Math.max(0,t.h-2.42-roof)
  if(depth<=2.4)continue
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
