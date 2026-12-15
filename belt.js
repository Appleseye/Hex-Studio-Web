// Local axes for the corner shoe: +x toward the tile, y along its tangent.
// The belt bears on the true exterior offset, not on the lips.
// Both dimensions share the center of the wooden seam. Keep the through
// relief clear and put more material on the belt side of the arc.
export const reliefRadius=8.05
// On acute and square corners the 12-wide slot continues the opening
// past the round relief, out between the two wings.
export const reliefSlot=n=>n<=4?6:0
export function reliefOutline(n){
 const s=Math.sin(Math.PI/n),c=Math.cos(Math.PI/n),half=reliefSlot(n)
 const limit=half?Math.PI-Math.asin(half/reliefRadius):Math.PI/2+Math.PI/n
 const arc=Array.from({length:41},(_,i)=>[-reliefRadius*Math.cos(limit*(1-i/20)),reliefRadius*Math.sin(limit*(1-i/20))])
 return half?[[half*s/c,half],...arc,[half*s/c,-half]]:arc
}
export const band={radius:17,lip:2.4,land:1.3,channel:11.6,width:10}
// Per-band Z coordinates refer to the bench. Pick the highest groove that
// leaves the entire band and its lips backed by the full wall thickness.
// Closely spaced heights share a groove. No slots through the wings.
export function benchChannels(levels,setback,full,inch,bedZ){
 const step=inch?25.4/8:1
 const centers=[full/2]
 for(const row of levels.slice().sort((a,b)=>a.wall-b.wall)){
  const available=row.wall-setback
  const top=step*Math.floor(available/step+1e-7)
  if(top>bedZ+1e-6){
   if(available>=2*full-1e-6)row.overHeight=true
   continue
  }
  const candidate=top-full/2
  if(candidate-centers.at(-1)>=full-1e-6)centers.push(candidate)
  if(centers.length>1)row.channel=centers.length
 }
 return {centers,height:centers.at(-1)+full/2}
}
// Flat ridge [z0,z1], plus a 1:1 ramp on each non-bed, non-top edge.
// A pair of neighbouring grooves shares one ridge where space is tight.
export function beltRidges(centers,height){
 const {channel,land,lip}=band,edge=channel/2+lip
 const result=[[0,centers[0]-edge]]
 for(let i=1;i<centers.length;i++){
  const a=centers[i-1]+edge,b=centers[i]-edge
  if(b-a<land-1e-6)throw Error('Overlapping band grooves')
  if(b-a<=2*(land+lip)+.1)result.push([a,b])
  else result.push([a,a+land],[b-land,b])
 }
 result.push([centers.at(-1)+edge,height])
 return result
}
export function shoePath(n,arm,extra=0){
 const a=Math.PI/2-Math.PI/n,c=Math.cos(a),s=Math.sin(a)
 const v=(u,k)=>[u*c-k*s,u*s+k*c],flip=([x,y])=>[x,-y]
 const R=band.radius+extra
 const arc=Array.from({length:33},(_,i)=>{
  const b=Math.PI/n*(i/16-1)
  return [-R*Math.cos(b),R*Math.sin(b)]
 })
 return [[0,0],v(arm,0),v(arm,R),...arc.reverse(),flip(v(arm,R)),flip(v(arm,0))]
}
export function beltSpec(n,edge,arm,inch){
 const {radius,lip,land,channel}=band
 const path=n*edge+2*Math.PI*radius
 const tail=inch?203.2:200
 const step=inch?25.4:10
 // Allow for the web's thickness and the return at the adjuster.
 const buy=step*Math.ceil((path+tail+2*Math.PI)/step)
 return {path,buy,arm,free:edge-10,channel,lip,land,radius,width:inch?9.525:10}
}
// Independent wall cradles. Closed flat and open flat meet through a
// radius tangent to both. Positive x is outward. The arc rolls toward +x.
export function rockerSpec(n,edge,stock,wall,slot,inch,fixedPivot){
 const angle=11,a=angle*Math.PI/180,r=5,base=5,clear=.45
 const inner=stock+clear+6
 const flat=inch?25.4/16:1
 const span=Math.floor((Math.min(54,edge-2*(inner*Math.tan(Math.PI/n)+3))+.000001)/flat)*flat
 const pad=19,catchH=16
 // Stock never projects through a side plane, even at the closed stop.
 if(span<Math.max(22,slot+12)||wall<21||stock<3||wall>105)return
 // Both resting flats must contain the projected center of mass with
 // clearance. A uniform jig and a wall of equal bulk density are the
 // nominal model. Also try half and double the nominal wall mass.
 const profile=pivot=>{
  const arc=Array.from({length:13},(_,i)=>[pivot+r*Math.sin(a*i/12),r*(1-Math.cos(a*i/12))])
  const toe=(pad-pivot)*Math.tan(a)-r*(1/Math.cos(a)-1)
  const p=[[-inner,0],...arc,[pad,toe],[pad,base+1],[14,base+1],[14,base+3],[11,base+3],[11,base+15],[14,base+15],[14,base+18],[0,base+18],[0,base],[-stock-clear,base],[-stock-clear,base+catchH],[-inner,base+catchH]]
  let area=0,X=0,Z=0
  for(const [i,[x,z]] of p.entries()){
   const [u,v]=p[(i+1)%p.length],da=(x*v-z*u)/2
   area+=da;X+=da*(x+u)/3;Z+=da*(z+v)/3
  }
  const trim=stock*Math.tan(Math.PI/n)
  const section=stock*(edge-trim)*wall/span
  // Centroid of a symmetric trapezoidal wall, measured from the outside.
  const center=stock*(3*edge-4*trim)/(6*(edge-trim))
  const margins=[.5,1,2].map(ratio=>{
   const m=section*ratio
   const x=(X-m*center)/(area+m),z=(Z+m*(base+wall/2))/(area+m)
   const open=(x-pivot)*Math.cos(a)+(z-r)*Math.sin(a)
   return Math.min(pivot-x,x+inner,open,(pad-pivot)/Math.cos(a)-r*Math.tan(a)-open)
  })
  return {p,pivot,margins}
 }
 let best=fixedPivot==null?null:profile(fixedPivot)
 if(!best)for(let v=-stock/2;v<=7;v+=.125){
  const candidate=profile(v)
  const score=m=>Math.min(...m)
  if(!best||score(candidate.margins)>score(best.margins))best=candidate
 }
 const {p,pivot,margins}=best
 if(Math.min(...margins)<.35||best.p[14][1]>base-1)return
 const gap=(edge-span)/2
 // Band between shoes must clear the extreme outside corner even when
 // the top of the shoe moves outward. Keep room for the end of the lip.
 const clearance=11*Math.cos(Math.PI/n)-gap*Math.sin(Math.PI/n)
 return {angle,r,pivot,margins,base,clear,span,p,pad,inner,wall,slot,n,edge,stock,clearance}
}
export function roll(r,deg){
 const a=deg*Math.PI/180
 return {a,x:r.r*(a-Math.sin(a))+r.pivot*(1-Math.cos(a)),z:r.r*(1-Math.cos(a))+r.pivot*Math.sin(a)}
}
