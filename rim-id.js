import {markRects,seatLocations} from './fabrication.js'
import {clip} from './print-marks.js'
import {tabSpec} from './assembly.js'

export const ledgeThickness=1.6
const margin=.46

// Keep every stroke, including the underline, upright in assembly XY.
// The small ledge prints on the bed and overlaps the 2.4 mm wall. CAD
// clips its unused corners to the shell before cutting the sockets.
export function rimID(t){
 const size='micro',ink=markRects({...t,printMark:{x:0,y:0,size}})
 // Distance from the anchor to the outermost stroke in direction -n.
 function reach(nx,ny){
  let far=-Infinity
  for(const [x,y,w,h] of ink)
   far=Math.max(far,(Math.abs(nx)*w+Math.abs(ny)*h)/2-nx*x-ny*y)
  return far
 }
 const left=reach(1,0)+margin,right=reach(-1,0)+margin
 const bottom=reach(0,1)+margin,top=reach(0,-1)+margin
 const walls=t.points.map(([x,y],i)=>{
  const [a,b]=t.points[(i+1)%t.n],len=Math.hypot(a-x,b-y)
  const nx=(y-b)/len,ny=(a-x)/len
  return [nx,ny,nx*x+ny*y+reach(nx,ny)]
 })
 // Bound each receiving half by the rounded butterfly envelope plus
 // cutter clearance and 0.01 mm for the polygonal offset. A projecting
 // tab has no recess in this tile. Its neighboring tile owns the socket.
 const scale=t.resolvedKey/16,extra=(t.tabs?tabSpec.clearance:.1)+.01
 const depth=8*scale+extra,half=4.1*scale+extra
 const slots=[]
 for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
  if(t.tabs?.includes(t.sides[i]))continue
  const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
  const clear=(nx,ny,ext)=>[nx,ny,nx*x+ny*y+ext+reach(nx,ny)+margin]
  const planes=[clear(-c,-s,depth),clear(-s,c,half),clear(s,-c,half)]
  // Diagonal seats may also clear the top, bottom or end of the label.
  if(Math.abs(c*s)>1e-7)for(const sign of [-1,1]){
   planes.push(clear(sign,0,Math.max(0,-sign*c*depth)+Math.abs(s)*half),
    clear(0,sign,Math.max(0,-sign*s*depth)+Math.abs(c)*half))
  }
  slots.push(planes)
 }

 // A socket rules out one interval on a straight run of the rim. Remove
 // it from the remaining intervals without branching over combinations
 // of all possible socket sides.
 function longest(a,b){
  const x=a[0],y=a[1],dx=b[0]-x,dy=b[1]-y
  let runs=[[0,1]]
  for(const planes of slots){
   let lo=0,hi=1
   for(const [nx,ny,k] of planes){
    const offset=k-nx*x-ny*y,delta=nx*dx+ny*dy
    if(Math.abs(delta)<1e-10){
     if(offset<=0){hi=0;break}
    }else if(delta>0)hi=Math.min(hi,offset/delta)
    else lo=Math.max(lo,offset/delta)
   }
   if(lo>=hi)continue
   const rest=[]
   for(const [l,h] of runs){
    if(l<lo)rest.push([l,Math.min(lo,h)])
    if(h>hi)rest.push([Math.max(l,hi),h])
   }
   if(!rest.length)return
   runs=rest
  }
  const [l,h]=runs.reduce((a,b)=>a[1]-a[0]>=b[1]-b[0]?a:b)
  const mid=(l+h)/2
  return {x:x+dx*mid,y:y+dy*mid,span:(h-l)*Math.hypot(dx,dy)}
 }
 function label({x,y}){
  const ledge=[x-left,y-bottom,left+right,bottom+top]
  // A heavily socketed rim may leave room for the ID only near the
  // middle. Extend the same flat ledge to the nearest wall in that case.
  let extension=Infinity,axis,normal
  for(const [nx,ny,k] of walls){
   const component=Math.abs(nx)>=Math.abs(ny)?nx:ny
   const length=(nx*x+ny*y-k-margin-1)/Math.abs(component)
   if(length<extension){
    extension=length
    axis=component===nx?0:1
    normal=component
   }
  }
  if(extension>0){
   if(normal>0)ledge[axis]-=extension
   ledge[axis+2]+=extension
  }
  return {x,y,size,ledge}
 }
 // Prefer extra perimeter where available.
 let outline
 for(const gap of [.95,margin]){
  outline=t.points
  for(const [nx,ny,k] of walls){
   outline=clip(outline,nx,ny,k+gap)
   if(!outline.length)break
  }
  let best
  for(let i=0;i<outline.length;i++){
   const p=longest(outline[i],outline[(i+1)%outline.length])
   if(p&&(!best||p.span>best.span+1e-6))best=p
  }
  if(best)return label(best)
 }
 // If sockets occupy every outer run, the remaining region is bounded
 // by sockets. Split only at a socket blocking the current candidate.
 function place(poly){
  const x=poly.reduce((s,p)=>s+p[0],0)/poly.length
  const y=poly.reduce((s,p)=>s+p[1],0)/poly.length
  for(const planes of slots){
   if(planes.some(([nx,ny,k])=>nx*x+ny*y>=k-1e-7))continue
   for(const [nx,ny,k] of planes){
    const next=clip(poly,nx,ny,k)
    const found=next.length&&place(next)
    if(found)return found
    poly=clip(poly,-nx,-ny,-k)
    if(!poly.length)break
   }
   return null
  }
  return label({x,y})
 }
 if(outline.length)return place(outline)
 return null
}
