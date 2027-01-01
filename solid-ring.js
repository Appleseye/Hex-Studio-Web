// Join equal triangles in mirrored pairs around two poles. The ring
// alternates radii r and s. Relative to a unit base, the pole projects
// onto that edge at x. Then r²=x+t, s²=1−x+t, t=r·s·cos(2π/n).
// The triangle's altitude includes the distance from the axis to the
// edge, so h²=y²−x(1−x)−t. Keep away from the flat limiting case.
export function ringOffset(n,x){
 const c=n===4?0:Math.cos(2*Math.PI/n),k=1-c*c
 return (c*c+c*Math.sqrt(c*c+4*k*x*(1-x)))/(2*k)
}
export function minimumAltitude(x,n=4){
 return Math.sqrt(x*(1-x)+ringOffset(n,x))+.04
}
export function triangleRing(n,x,y){
 if(!Number.isInteger(n)||n<4||n>12||n%2)throw Error('Choose an even number of sides between 4 and 12.')
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<.08||x>.92||y<minimumAltitude(x,n)-1e-10||y>2.25)
  throw Error('Raise the triangle tip or reduce the number of pairs.')
 const t=ringOffset(n,x),z=Math.sqrt(y*y-x*(1-x)-t)
 const points=Array.from({length:n},(_,i)=>{
  const r=Math.sqrt((i%2?1-x:x)+t),a=2*i*Math.PI/n
  return [r*Math.cos(a),r*Math.sin(a),0]
 })
 points.push([0,0,-z],[0,0,z])
 const faces=[],groups=[]
 for(let half=0;half<2;half++)for(let k=0;k<n;k++){
  const i=k%2?(k+1)/2:(n-k/2)%n,j=(i+1)%n
  const ids=half?[j,i,n+1]:[i,j,n]
  faces.push(ids)
  groups.push(x!==.5&&ids[0]%2?'B':'A')
 }
 return {points,faces,groups,ordered:true}
}
