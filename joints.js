import {seatLocations} from './fabrication.js'
export const densities={Wood:600,Aluminum:2700,Steel:7850}
export const sizes={
 legacy:[16,6.2],m12:[12,5],m16:[16,6],m24:[24,8],m32:[32,10],m48:[48,12],m64:[64,16],m96:[96,20],
 i12:[12.7,4.7625],i19:[19.05,6.35],i25:[25.4,7.9375],i38:[38.1,9.525],i51:[50.8,12.7],i76:[76.2,19.05],i101:[101.6,25.4]
}
export const keySize=d=>sizes[d?.method==='cnc'?d.resolvedKey||d.keySize:'legacy']||sizes.legacy
// The default depths are the minimum working profiles, used for checks
// before fitting the depth to the actual tiles on each side of a seam.
export const deepPrint=d=>d?.method!=='panel'&&d?.method!=='cnc'
export const keyDepth=d=>deepPrint(d)?d?.jointDepth??(d?.resolvedKey===8?6:11.6):keySize(d)[1]
export const keyScale=d=>deepPrint(d)?(d?.resolvedKey||16)/16:keySize(d)[0]/16
export const socketRise=scale=>Math.max(1,5*scale-2)
export const printSocketOffset=.1
export function printPad(scale,t,depth=t?.jointDepth){
 const mini=scale===.5
 const roof=(depth??(mini?6:11.6))+(mini?2:2.4)+(t?.face||t?.rimDown?socketRise(scale):0)
 if(mini)return t?.widePad?{reach:6.6,half:4.8,radius:3.2,roof}:{reach:5.8,half:3.8,radius:1.8,roof}
 return t?.widePad?{reach:8*scale+4,half:4.1*scale+3.7,radius:6,roof}:
  {reach:8*scale+3,half:4.1*scale+2.7,radius:4.5,roof}
}
// Reserve a continuous face, an uncut socket roof and the full bevel.
// On curved, rim-down prints the roof also needs room to close inward.
function depthLimit(d,t,id){
 const bevel=t.face?.bevel?.height??(d.bevel_enabled&&d.bevel_width?d.bevel_height:0)
 const rise=t.face?socketRise(id/16):0
 return (t.face?.low??t.h)-rise-Math.max(2.4,(id===8?2:2.4)+bevel)
}
export const needsCompact=(d,t)=>(t.face?.low??t.h)<18||depthLimit(d,t,16)+1e-6<11.6
export const fixedPrint=d=>d.printSize==='original'||d.printSize==='compact'
export function printDepthLimit(d,t){
 const id=t.resolvedKey
 if(fixedPrint(d))return keyDepth({resolvedKey:id})
 // Bound the slender compact key and the standard key independently.
 // Round down, never up into a bevel, even on arbitrary image heights.
 return Math.min(id===8?11.6:16,Math.floor((depthLimit(d,t,id)+1e-6)*5)/5)
}
// Tighter seams must remain available. Widen only after the kit's actual
// socket sides are known, checking separation and all non-opening edges.
export function widerFlange(t){
 if(t.sides.length===(t.tabs?.length??0))return false
 const seats=seatLocations(t,1).filter((_,i)=>!t.tabs?.includes(t.sides[i]))
 return fits(t,seats,{},[t.resolvedKey,0],printPad(t.resolvedKey/16,{widePad:true}),.3)
}
// A single matching size per kit. The edge fraction is a design heuristic,
// never a load rating. Check the whole support, not just the socket.
export function printLength(d,parts){
 if(d.printSize==='original')return 16
 const connected=parts.filter(t=>t.sides.length)
 if(!connected.length)return 16
 const items=connected.map(t=>[t,seatLocations(t,1)])
 for(const length of [32,28,24,20]){
  const pad=printPad(length/16)
  if(items.every(([t,seats])=>depthLimit(d,t,length)+1e-6>=11.6&&seats.every(({side})=>{
   const [x,y]=t.points[side],[a,b]=t.points[(side+1)%t.n]
   return Math.hypot(a-x,b-y)*.25+1e-6>=length
  })&&fits(t,seats,d,[length,14],pad)))return length
 }
 return 16
}
export const keyNote=d=>d?.method==='cnc'?keySize(d).join(' x ')+' mm (length x stock)':''
// Conservative bounding boxes around each half of a key, in assembled XY.
// Check every wall except the opening, the other pockets and the ID.
// First reserve socket space on both sides. Voronoi checks during connect.
// The tight tab pass has already checked every actual receiving support.
export function printProblem(d,parts,id,directed=false){
 const pad=printPad(id/16)
 for(const t of parts){
  const tile='Tile '+(t.i+1)
  if(t.flat<=4.8)return {tile:t.i+1,field:'r-width',message:tile+' needs more width for two walls.'}
  if((t.face?.low??t.h)<=2.4)return {tile:t.i+1,field:'r-minimum',message:tile+' needs more height for the top face.'}
  if(!t.sides.length)continue
  if(depthLimit(d,t,id)+1e-6<keyDepth({resolvedKey:id}))return {tile:t.i+1,field:'r-minimum',message:tile+' needs more height above the joint. Raise the tile or reduce the bevel.'}
  if(id===8&&!directed&&!t.joints&&!fits(t,seatLocations(t,1),{},[id,0],pad,.1))return {tile:t.i+1,field:'r-width',message:tile+' needs more width for the butterfly sockets.'}
 }
}
// Projecting the four corners directly avoids allocating two new
// arrays on each axis of every candidate socket pair.
function separated(other,box,axes,margin){
 for(let i=0;i<4;i++){
  const a=axes[i],b=axes[(i+1)%4],dx=b[0]-a[0],dy=b[1]-a[1]
  let high=-Infinity,low=Infinity
  for(let j=0;j<4;j++){
   const p=other[j],q=box[j]
   high=Math.max(high,dx*p[1]-dy*p[0])
   low=Math.min(low,dx*q[1]-dy*q[0])
  }
  if(high+margin*Math.hypot(dx,dy)<=low)return true
 }
 return false
}
function fits(t,seats,d,[length,depth],pad,margin=Math.max(1,length*.04)){
 if(!seats.length)return true
 if(t.h-depth-(d.bevel_enabled&&d.bevel_width?d.bevel_height:0)<margin)return false
 const rects=[]
 if(d.numbers){
  const w=String(t.i+1).length*3.5
  rects.push([[-w,-5.5],[w,-5.5],[w,5.5],[-w,5.5]])
 }
 for(const {x,y,angle,side} of seats){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),h=pad?.reach??(length/2+.1),w=pad?.half??(length*.255+.1)
  const box=[[0,-w],[h,-w],[h,w],[0,w]].map(([u,v])=>[x-u*c-v*s,y-u*s+v*c])
  for(let i=0;i<t.n;i++){
   if(i===side)continue
   const [px,py]=t.points[i],[qx,qy]=t.points[(i+1)%t.n],dx=qx-px,dy=qy-py
   const clearance=margin*Math.hypot(dx,dy)
   for(const [u,v] of box)if(dx*(v-py)-dy*(u-px)<clearance)return false
  }
  for(const other of rects){
   if(!separated(other,box,other,margin)&&!separated(other,box,box,margin))return false
  }
  rects.push(box)
 }
 return true
}
export function panelPocketIssue(d,parts){
 if(d.plate===false)return
 const bad=parts.find(t=>t.sides.length&&!fits(t,seatLocations(t,1),{},[16,6.2],{reach:8.1,half:4.2},.1))
 if(bad)return 'Tile '+(bad.i+1)+' needs more width for the base pockets.'
}
export function selectKey(d,parts){
 const requested=d.keySize||'legacy',auto=requested.startsWith('auto')
 const items=parts.filter(t=>t.sides.length).map(t=>[t,seatLocations(t,1)])
 const candidates=auto?Object.keys(sizes).filter(k=>k[0]===(requested==='autoIn'?'i':'m')):[requested]
 const limit=items.length?Math.min(...items.map(([t])=>t.flat))*.38:16
 let result
 for(const id of candidates){
  if(auto&&result&&!result.error&&sizes[id][0]>Math.max(16,limit))break
  const fail=items.find(([t,seats])=>!fits(t,seats,d,sizes[id]))
  if(fail&&result)break
  result={id,error:fail?'Tile '+(fail[0].i+1)+' needs more space for this key. Reduce key size or enlarge the tiles.':''}
  if(fail)break
 }
 return result
}

const corners=[[-8,-5],[-2.2,-2.5],[2.2,-2.5],[8,-5],[8,5],[2.2,2.5],[-2.2,2.5],[-8,5]]
export const keyRadius=scale=>1.8*scale
// Preserve the straight key envelope while matching a round pocket cutter.
export function stripKey(d,extra=0){
 const x=8+extra,y=4+extra
 if(d.sheetMode!=='cnc')return [[-x,-y],[x,-y],[x,y],[-x,y]]
 const r=keyRadius(1)+extra,b=Math.tan(Math.PI/8)
 return [[-x+r,-y],[x-r,-y,b],[x,-y+r],[x,y-r,b],[x-r,y],[-x+r,y,b],[-x,y-r],[-x,-y+r,b]]
}
// Each vertex stores a DXF bulge for the arc to the next vertex.
// A positive offset enlarges convex radii and reduces concave radii.
export function butterfly(scale=1,offset=0){
 return corners.flatMap(([x,y],i)=>{
  const angle=j=>Math.atan2(corners[j][1]-y,corners[j][0]-x)
  const incoming=angle((i+7)%8)+Math.PI,delta=angle((i+1)%8)-incoming
  const turn=Math.atan2(Math.sin(delta),Math.cos(delta)),radius=keyRadius(scale)
  const trim=radius*Math.tan(Math.abs(turn)/2),r=Math.sign(turn)*radius
  const cx=x*scale-trim*Math.cos(incoming)-r*Math.sin(incoming)
  const cy=y*scale-trim*Math.sin(incoming)+r*Math.cos(incoming)
  const at=a=>[cx+(r+offset)*Math.sin(a),cy-(r+offset)*Math.cos(a)]
  return [[...at(incoming),Math.tan(turn/4)],at(incoming+turn)]
 })
}
export function arcPoint([x,y,b],[u,v],f){
 const k=(1-b*b)/(4*b),cx=(x+u)/2-(v-y)*k,cy=(y+v)/2+(u-x)*k
 const a=4*Math.atan(b)*f
 return [cx+(x-cx)*Math.cos(a)-(y-cy)*Math.sin(a),cy+(x-cx)*Math.sin(a)+(y-cy)*Math.cos(a)]
}
export function samplePath(poly,step=Math.PI/24){
 return poly.flatMap((p,i)=>{
  if(!p[2])return [p.slice(0,2)]
  const n=Math.ceil(Math.abs(4*Math.atan(p[2]))/step)
  return Array.from({length:n},(_,k)=>arcPoint(p,poly[(i+1)%poly.length],k/n))
 }).map(p=>p.map(v=>+v.toFixed(7)))
}

// The block-to-wall glue line is exposed on each side of a pocket.
// Intersect the same offset curve used to form the cut with the bond plane.
const panelSeat=samplePath(butterfly(1,.1),Math.PI/80)
export function bondLines([a,b],thickness,rectangular,offset){
 let gap=rectangular&&thickness<=8.1?4.1:0
 if(!rectangular)panelSeat.forEach(([x,y],i)=>{
  const [u,v]=panelSeat[(i+1)%panelSeat.length]
  if(thickness<Math.min(x,u)||thickness>Math.max(x,u))return
  gap=Math.max(gap,u===x?Math.max(y,v):y+(v-y)*(thickness-x)/(u-x))
 })
 if(!gap)return [[a,b]]
 const span=Math.hypot(a[0]-b[0],a[1]-b[1])
 const center=offset??span/2
 return [[a,b,center],[b,a,span-center]].filter(([, ,length])=>length>gap)
  .map(([p,q,length])=>[p,p.map((v,i)=>v+(q[i]-v)*((length-gap)/span))])
}
