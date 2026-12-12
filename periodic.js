import {makeField} from './voronoi.js'
// Unit-edge periodic motifs. Encode lattice column and face index in q.
const root3=Math.sqrt(3),a=n=>.5/Math.tan(Math.PI/n)
const vec=(angle,r=1)=>[Math.cos(angle*Math.PI/180)*r,Math.sin(angle*Math.PI/180)*r]
const plus=([x,y],[u,v],k=1)=>[x+k*u,y+k*v]
const mod=(x,n)=>((x%n)+n)%n
const stamp=p=>p.map(x=>Math.round(x*1e6)).join(',')
export const families={
 twelve:['Truncated hexagonal','3.12.12',12,2*a(12),['Cove','Orbit','Flare']],
 rhombi:['Rhombitrihexagonal','3.4.6.4',6,2*a(6)+1,['Facet','Pearl','Ribbon']],
 grand:['Truncated trihexagonal','4.6.12',12,2*a(12)+1,['Vault','Iris','Flume']],
 snubs:['Snub square','3.3.4.3.4',4,(1+root3)/Math.SQRT2,['Twist','Knot','Thread']],
 snubh:['Snub hexagonal','3.3.3.3.6',6,Math.sqrt(7),['Shell','Eddy','Shoal']]
}
const cache=new Map()
export function periodic(id,settings){
 if(id==='voronoi')return makeField(settings)
 if(!Object.hasOwn(families,id))return null
 if(cache.has(id))return cache.get(id)
 const [name,code,n0,d,names]=families[id]
 const angle=id==='snubs'? -15:id==='snubh'?Math.atan2(root3/2,2.5)*180/Math.PI:0
 const U=vec(angle,d),V=vec(angle+(id==='snubs'?90:60),d)
 const det=U[0]*V[1]-U[1]*V[0]
 const coords=([x,y])=>[(x*V[1]-y*V[0])/det,(y*U[0]-x*U[1])/det]
 const shift=(p,i,j)=>plus(plus(p,U,i),V,j)
 const faces=[],ids=new Map()
 function add(p,n,start){
  const [i,j]=coords(p).map(x=>Math.floor(x+.50000001))
  const center=shift(p,-i,-j),key=stamp(center)
  if(ids.has(key))return
  if(faces.length>=16)throw Error('Invalid motif '+id)
  const normals=Array.from({length:n},(_,s)=>vec(start+360*s/n))
  ids.set(key,faces.length)
  faces.push({center,n,start,normals,flat:2*a(n),points:normals.map((_,s)=>vec(start+360*(s+.5)/n,.5/Math.sin(Math.PI/n)))})
 }
 if(id==='snubh'){
  // One in seven triangular lattice vertices becomes a hexagon.
  add([0,0],6,30)
  for(let i=0;i<7;i++)for(const sign of [1,-1]){
   const p=[i+.5,sign*a(3)]
   const [u,v]=coords(p).map(Math.round)
   if(Math.hypot(...shift(p,-u,-v))>1)add(p,3,sign*30)
  }
 }else{
  add([0,0],n0,0)
  for(const f of faces){
   const {n,start,center}=f
   for(let s=0;s<n;s++){
    const theta=start+360*s/n
    let m
    if(id==='snubs'){
     if(n===3)continue
     const hand=Math.abs(Math.sin(start*Math.PI/90))<.01?1:-1
     const tri=plus(center,vec(theta,a(4)+a(3)))
     add(tri,3,theta+180)
     add(plus(tri,vec(theta+hand*60,a(3)+a(4))),4,theta+hand*60+180)
     continue
    }
    if(id==='twelve')m=n===3||Math.round(theta/30)%2===0?12:3
    else if(id==='rhombi')m=n===6||n===3?4:Math.round(theta/30)%2===0?6:3
    else if(n===12)m=Math.round(theta/30)%2===0?4:6
    else if(n===4)m=Math.round(theta/30)%2===0?12:6
    else m=s%2===0?12:4
    add(plus(center,vec(theta,a(n)+a(m))),m,theta+180)
   }
  }
 }
 const count=faces.length
 const tile=(i,j,index)=>({q:i*count+index,r:j})
 const index=t=>mod(t.q,count)
 const position=t=>shift(faces[index(t)].center,Math.floor(t.q/count),t.r)
 const edges=new Map()
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)faces.forEach((f,k)=>{
  const t=tile(i,j,k)
  f.normals.forEach(v=>{
   const key=stamp(plus(position(t),v,f.flat/2))
   if(!edges.has(key))edges.set(key,[])
   edges.get(key).push(t)
  })
 })
 faces.forEach((f,k)=>{
  f.offsets=f.normals.map(v=>{
   const matches=edges.get(stamp(plus(f.center,v,f.flat/2)))
   if(matches.length!==2)throw Error(id+' unmatched '+k+' '+v+' count '+count)
   const other=matches.find(t=>t.q!==k||t.r!==0)
   return [other.q-k,other.r]
  })
 })
 function nearby(x,y,rx,ry,visit){
  const [u,v]=coords([x,y])
  const du=(Math.abs(V[1])*rx+Math.abs(V[0])*ry)/det+.501
  const dv=(Math.abs(U[1])*rx+Math.abs(U[0])*ry)/det+.501
  for(let i=Math.ceil(u-du);i<=u+du;i++)for(let j=Math.ceil(v-dv);j<=v+dv;j++)
   for(let k=0;k<count;k++)visit(tile(i,j,k),faces[k])
 }
 function hit(x,y){
  let result
  nearby(x,y,2,2,(t,f)=>{
   if(result)return
   const [cx,cy]=position(t)
   if(f.normals.every(([u,v])=>(x-cx)*u+(y-cy)*v<=f.flat/2+1e-8))result=t
  })
  return result
 }
 function patch(radius,stretch=1){
  const tiles=[{q:0,r:0}],seen=new Set(['0,0'])
  for(const t of tiles)for(const [u,v] of faces[index(t)].offsets){
   const p={q:t.q+u,r:t.r+v},key=p.q+','+p.r
   const [x,y]=position(p)
   if(!seen.has(key)&&Math.hypot(x/stretch,y*stretch)<=radius+.00001){
    seen.add(key);tiles.push(p)
   }
  }
  return tiles
 }
 const result={name,code,names,faces,index,position,hit,nearby,patch}
 cache.set(id,result)
 return result
}
