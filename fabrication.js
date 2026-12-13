export const methods={print:'3D PRINT',cnc:'CNC SOLID STOCK',panel:'PANEL CONSTRUCTION'}
export const base=9,cap=6
export function stockVolume(t){
 return Math.abs(t.points.reduce((s,[x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return s+x*v-y*u
 },0))*t.h/2
}
export function panels(t,thickness){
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
  return {length,short,inner,left:angle,right:end.angle,h:t.h-base-cap,profile:[[0,0],[length,0],[length-end.trim,thickness],[trim,thickness]]}
 })
}
