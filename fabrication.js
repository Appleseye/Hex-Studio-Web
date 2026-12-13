export const methods={print:'3D PRINT',cnc:'SOLID STOCK',panel:'PANEL CONSTRUCTION'}
export const base=9,cap=6
export const openBack=d=>d.method==="panel"&&d.plate===false
export const lid=d=>d.method==='panel'?d.lid||'overlay':'overlay'
export const uKey=d=>d?.method==='panel'&&d.plate===false&&d.join==='u'
// Use an available cutter width only for a modest sliding allowance.
// Only thickness through the slot depends on key stock. The opening spans two walls.
const routerBits=[3.175,4,4.7625,5,6,6.35,8,9.525,10,12,12.7,16,19.05]
// Keep one key pattern per kit. Only trim the prongs, leaving at
// least one stock thickness of engagement and 1 mm below the cap.
export function fitFork(d,parts){
 if(!uKey(d))return d
 const limit=parts.reduce((h,t)=>t.sides.length?Math.min(h,t.h):h,Infinity)-capSize(d)-1
 return {...d,forkLimit:limit}
}
export function fork(d){
 const w=d.thickness,round=x=>+x.toFixed(5)
 const gap=round(2*w+.2),width=round(gap+2*w),web=round(1.5*w)
 const height=round(Math.max(web+w,Math.min(3*w,d.forkLimit??Infinity)))
 const prong=round(height-web)
 const keyStock=d.keyStock==='six'&&Math.abs(w-6.35)<1e-6?6:w
 const bits=d.sheetMode==='cnc'?[d.bit??6.35]:routerBits
 const match=d.slotFit!=='stock'&&bits.find(b=>b-keyStock>=.15-1e-6&&b-keyStock<=.4+1e-6)
 const slot=round(match||keyStock+.2),depth=round(web+.1),a=width/2,b=gap/2
 const quarter=Math.abs(keyStock-6.35)<1e-6&&bits.includes(6.35)
 return {w,keyStock,quarter,gap,width,height,web,prong,slot,depth,clearance:round(slot-keyStock),matched:!!match,outline:[[-a,0],[a,0],[a,height],[b,height],[b,web],[-b,web],[-b,height],[-a,height]]}
}
export const straight=d=>d?.method==='panel'&&d.join==='straight'
export const capSize=d=>lid(d)==='miter'?d.thickness:cap
export const blockDepth=w=>w>=11?0:Math.max(4,11-w)
// Shared by the mesh and the clearance checks, in tile-local XY.
export function markRects(t){
 const digits=String(t.i+1),out=[[0,5.2,4,.6]]
 for(let i=0;i<digits.length;i++){
  const cx=(i-(digits.length-1)/2)*7
  const segments=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg'][digits[i]]
  for(const ch of segments){
   const [x,y,w,h]={a:[0,-3.5,5,1],b:[2,-1.75,1,3.6],c:[2,1.75,1,3.6],d:[0,3.5,5,1],e:[-2,1.75,1,3.6],f:[-2,-1.75,1,3.6],g:[0,0,5,1]}[ch]
   out.push([cx+x,y,w,h])
  }
 }
 return out
}
export function marksInside(t,outline,inset=0){
 const rects=markRects(t)
 return outline.every(([x,y],i)=>{
  const [u,v]=outline[(i+1)%outline.length],dx=u-x,dy=v-y
  const edge=inset*Math.hypot(dx,dy)
  return rects.every(([a,b,w,h])=>dx*(b-y)-dy*(a-x)>edge+(Math.abs(dy)*w+Math.abs(dx)*h)/2+1e-6)
 })
}
export function wallSet(t,d){
 const walls=panels(t,d.thickness,d.plate)
 if(openBack(d)&&d.numbers&&!marksInside(t,walls.map(s=>s.inner)))throw Error('Tile '+(t.i+1)+' lacks room for its underside number. Enlarge tile or disable numbers.')
 if(lid(d)!=='overlay')for(const s of walls)s.h+=cap
 // Reserve backing-block height only where an actual block is required.
 const block=openBack(d)&&!uKey(d)&&t.sides.length&&blockDepth(d.thickness)>0
 const innerHeight=walls[0].h-(lid(d)==='overlay'?0:capSize(d))
 if(innerHeight<=0||block&&innerHeight<10)throw Error('Tile '+(t.i+1)+' needs more height for the cap or backing block.')
 return walls
}
export function stockVolume(t){
 return Math.abs(t.points.reduce((s,[x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return s+x*v-y*u
 },0))*t.h/2
}
export function panels(t,thickness,plate=true){
 if(!Number.isFinite(thickness)||thickness<1||thickness>24)throw Error('Use 1 to 24 mm side stock.')
 const p=t.points
 const corners=p.map(([x,y],i)=>{
  const [a,b]=p[(i+t.n-1)%t.n],[c,d]=p[(i+1)%t.n]
  const prev=Math.hypot(a-x,b-y),next=Math.hypot(c-x,d-y)
  const turn=Math.atan2(Math.abs((x-a)*(d-y)-(y-b)*(c-x)),(x-a)*(c-x)+(y-b)*(d-y))/2
  const trim=thickness*Math.tan(turn)
  return {length:next,angle:turn*180/Math.PI,trim,inner:[x+((c-x)*trim-(d-y)*thickness)/next,y+((d-y)*trim+(c-x)*thickness)/next]}
 })
 return corners.map(({length,angle,trim,inner},i)=>{
  const end=corners[(i+1)%t.n],short=length-trim-end.trim
  if(short<.1)throw Error('Tile '+(t.i+1)+' has a short edge. Reduce side thickness or change the layout.')
  return {length,short,inner,left:angle,right:end.angle,h:t.h-(plate?base:0)-cap,profile:[[0,0],[length,0],[length-end.trim,thickness],[trim,thickness]]}
 })
}

// Leave at least 11 mm of seat stock and avoid slivers below 4 mm.
export function seatLocations(t,thickness,u=false,slot=thickness+.2){
 const out=[]
 for(const s of t.sides){
  const j=t.joints?.[t.sides.indexOf(s)]
  const angle=j?.angle??(t.start+360*s/t.n),r=angle*Math.PI/180
  const nx=Math.cos(r),ny=Math.sin(r)
  const x=j?.x??nx*t.flat/2,y=j?.y??ny*t.flat/2
  const at=(depth,w)=>[x-depth*nx-w*ny,y-depth*ny+w*nx]
  const half=u?slot/2:6,end=u?2*thickness+.2:thickness+blockDepth(thickness)
  const corners=[at(thickness,-half),at(thickness,half),at(end,half),at(end,-half)]
  const side=t.points.findIndex(([a,b],i)=>{
   const [u,v]=t.points[(i+1)%t.n]
   return Math.abs((a-x)*nx+(b-y)*ny)<1e-5&&Math.abs((u-x)*nx+(v-y)*ny)<1e-5
  })
  if(side<0)throw Error('Cannot locate support edge')
  const [a,b]=t.points[side]
  out.push({side,x,y,angle,corners,offset:Math.hypot(a-x,b-y)})
 }
 return out
}
export const supports=(t,w)=>blockDepth(w)?seatLocations(t,w):[]
export function checkSupports(t,thickness,d){
 const u=uKey(d)
 if(u&&t.sides.length&&t.h-capSize(d)+1e-5<fork(d).height+1)throw Error('U-keys hidden. Tile '+(t.i+1)+' needs at least '+(fork(d).height+capSize(d)+1).toFixed(3)+' mm height.')
 const blocks=u?seatLocations(t,thickness,true,fork(d).slot):supports(t,thickness)
 const fail=()=>{throw Error('Tile '+(t.i+1)+' lacks space for a joint. Use a bottom plate or enlarge the tile.')}
 for(const [i,{corners,side}] of blocks.entries()){
  t.points.forEach(([a,b],j)=>{
   if(j===side)return
   const [u,v]=t.points[(j+1)%t.n]
   if(corners.some(([x,y])=>((u-a)*(y-b)-(v-b)*(x-a))/Math.hypot(u-a,v-b)<thickness-1e-5))fail()
  })
  for(const other of blocks.slice(0,i)){
   const separated=[corners,other.corners].some(poly=>poly.some(([a,b],j)=>{
    const [u,v]=poly[(j+1)%4]
    const project=([x,y])=>x*(v-b)-y*(u-a)
    return Math.max(...corners.map(project))<=Math.min(...other.corners.map(project))+1e-6
   }))
   if(!separated)fail()
  }
 }
 return u?[]:blocks
}
export const panelID=(tile,side)=>'T'+String(tile).padStart(2,'0')+'-S'+String(side).padStart(2,'0')
