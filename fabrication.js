export const methods={print:'3D PRINT',cnc:'CNC SOLID STOCK',panel:'PANEL CONSTRUCTION'}
export const base=9,cap=6
export const openBack=d=>d.method==="panel"&&d.plate===false
export function stockVolume(t){
 return Math.abs(t.points.reduce((s,[x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return s+x*v-y*u
 },0))*t.h/2
}
export function panels(t,thickness,plate=true){
 if(!Number.isFinite(thickness)||thickness<1||thickness>9)throw Error('Use 1 to 9 mm side stock.')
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

// A wall and its backing block together form an 11 mm deep pocket blank.
export function supports(t,thickness){
 const out=[]
 for(const s of t.sides){
  const j=t.joints?.[t.sides.indexOf(s)]
  const angle=j?.angle??(t.start+360*s/t.n),r=angle*Math.PI/180
  const nx=Math.cos(r),ny=Math.sin(r)
  const x=j?.x??nx*t.flat/2,y=j?.y??ny*t.flat/2
  const at=(depth,w)=>[x-depth*nx-w*ny,y-depth*ny+w*nx]
  const corners=[at(thickness,-6),at(thickness,6),at(11,6),at(11,-6)]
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
export function checkSupports(t,thickness){
 const blocks=supports(t,thickness)
 const fail=()=>{throw Error('Tile '+(t.i+1)+' lacks space for a support block. Use a bottom plate or enlarge the tile.')}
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
 return blocks
}
export const panelID=(tile,side)=>'T'+String(tile).padStart(2,'0')+'-S'+String(side).padStart(2,'0')
