// All members share one design's bevel and shell settings. Compare in-plane
// rotations only. Reflections would move the finished face to the wrong side.
export function bodyGroups(parts){
 const groups=[]
 for(const t of parts){
  let found=false
  for(const {part:a,copies} of groups){
   if(t.n!==a.n||t.h!==a.h||t.flat!==a.flat||t.sides.length!==a.sides.length)continue
   // Irregular footprints may have offset pockets. Only identical local
   // polygons AND pocket transforms can share a sheet.
   if(t.joints||a.joints){
    const shape=p=>JSON.stringify([p.points,p.joints])
    if(shape(t)!==shape(a))continue
    copies.push({id:t.i+1,angle:0})
    found=true
    break
   }
   let best=Infinity
   for(let k=0;k<t.n;k++){
    if(!a.sides.every(i=>t.sides.includes((i+k)%t.n)))continue
    const angle=((t.start-a.start+360*k/t.n)%360+360)%360
    const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
    if(!a.points.every(([x,y],i)=>{
     const [u,v]=t.points[(i+k)%t.n]
     return Math.hypot(c*x-s*y-u,s*x+c*y-v)<1e-6
    }))continue
    const signed=angle>180?angle-360:angle
    if(Math.abs(signed)<Math.abs(best))best=signed
   }
   if(!Number.isFinite(best))continue
   copies.push({id:t.i+1,angle:Math.round(best*1e6)/1e6})
   found=true
   break
  }
  if(!found)groups.push({part:t,copies:[{id:t.i+1,angle:0}]})
 }
 return groups
}
