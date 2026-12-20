import {printPad} from './joints.js'
import {cellsFor,terrains} from './relief-field.js'
import {freeField,validField} from './free-field.js'

// Each 10 × 10 block indexes the same saved samples. Its signed block
// coordinates tell us which axes to reflect. Keep the original 0..9 IDs.
const side=10
const block=v=>Math.floor(v/side)
const local=v=>v-side*block(v)
const sign=n=>n%2?-1:1
export const reliefTile=i=>({q:i%side,r:Math.floor(i/side)})
export const reliefIndex=({q,r})=>local(q)+side*local(r)
export function validRelief(relief){
 if(relief?.field)return validField(relief)
 if(!relief||Object.keys(relief).some(k=>!['sites','heights','source','bias','seed'].includes(k)))return false
 const {sites,heights,source,bias,seed}=relief
 if(seed!==undefined&&(!source||!Number.isInteger(seed)||seed<1||seed>=2147483647))return false
 if(source!==undefined||bias!==undefined){
  if(typeof source!=='string'||!Object.hasOwn(terrains,source)||!Number.isInteger(bias)||bias<0||bias>100||bias%10)return false
 }
 if(![sites,heights].every(a=>Array.isArray(a)&&a.length===side*side))return false
 for(let i=0;i<sites.length;i++){
  const p=sites[i],h=heights[i]
  if(!Number.isFinite(h)||h<0||h>1||!Array.isArray(p)||p.length!==2)return false
  if(![p[0],p[1]].every(v=>Number.isFinite(v)&&Math.abs(v)<.5-1e-7))return false
  for(let j=0;j<i;j++)if(Math.hypot(sites[j][0]-p[0],sites[j][1]-p[1])<1e-7)return false
 }
 return true
}
// Across each old crop edge the nearest seed is the reflection of its
// partner. Their bisector is exactly the old edge. No existing polygon
// moves when a drawing grows, and every edge now has a reciprocal mate.
function adaptiveGrid(sites){
 const centers=sites.map(([x,y])=>[x*side,y*side])
 const cells=cellsFor(sites)
 function position(t){
  const [x,y]=centers[reliefIndex(t)],u=block(t.q),v=block(t.r)
  return [side*u+sign(u)*x,side*v+sign(v)*y]
 }
 const index=t=>reliefIndex(t)+side*side*((block(t.q)&1)+2*(block(t.r)&1))
 function oriented(cell,i,sx,sy){
  const [x,y]=centers[i],{q,r}=reliefTile(i)
  const points=cell.points.map(([a,b])=>[sx*(side*a-x),sy*(side*b-y)])
  // Keep every face counterclockwise and map its edges back to the source.
  const reverse=sx!==sy
  if(reverse)points.reverse()
  const edges=points.map(([u,v],s)=>{
   const [a,b]=points[(s+1)%points.length],len=Math.hypot(a-u,b-v)
   const nx=(b-v)/len,ny=(u-a)/len,mid=[(a+u)/2,(b+v)/2]
   const j=cell.neighbors[reverse?(2*points.length-2-s)%points.length:s]
   const other=reliefTile(j)
   const offset=j<0?[Math.round(nx)*side,Math.round(ny)*side]:[other.q-q,other.r-r]
   return {nx,ny,d:2*(mid[0]*nx+mid[1]*ny),offset,mid,len}
  })
  return {n:points.length,start:0,points,edges,flat:Math.min(...edges.map(e=>e.d)),offsets:edges.map(e=>e.offset)}
 }
 const faces=[0,1,2,3].flatMap(k=>cells.map((cell,i)=>oriented(cell,i,sign(k&1),sign(k>>1))))
 const at=(i,u,v)=>({q:i%side+side*u,r:Math.floor(i/side)+side*v})
 const region=x=>block(x+side/2)
 function nearby(x,y,w,h,visit){
  for(let u=region(x-w);u<=region(x+w);u++)for(let v=region(y-h);v<=region(y+h);v++){
   const px=sign(u)*(x-u*side),py=sign(v)*(y-v*side)
   centers.forEach(([a,b],i)=>{
    if(Math.abs(px-a)<=w&&Math.abs(py-b)<=h)visit(at(i,u,v))
   })
  }
 }
 function hit(x,y){
  const u=region(x),v=region(y)
  x=sign(u)*(x-u*side);y=sign(v)*(y-v*side)
  let best=Infinity,index
  centers.forEach(([a,b],i)=>{
   const d=(a-x)**2+(b-y)**2
   if(d<best){best=d;index=i}
  })
  return at(index,u,v)
 }
 return {faces,index,position,nearby,hit}
}
// Clipping depends only on the sites. Editing heights or erasing cells
// must neither recompute the field on each pointer event nor move a seam.
const adaptive=new WeakMap()

// A seamless 9x9 seed field. Coordinates stay stable across edits and reloads.
const size=9,mod=i=>((i%size)+size)%size
const index=({q,r})=>mod(q)+size*mod(r)
const cache=new Map()
export function makeField({seed=713,irregularity=75,relief}={}){
 if(relief?.field)return freeField(relief)
 if(relief){
  if(!adaptive.has(relief.sites))adaptive.set(relief.sites,adaptiveGrid(relief.sites))
  return adaptive.get(relief.sites)
 }
 const id=seed+':'+irregularity
 if(cache.has(id))return cache.get(id)
 const field=createField(seed,irregularity)
 if(cache.size>=4)cache.delete(cache.keys().next().value)
 cache.set(id,field)
 return field
}
function createField(seed,irregularity){
const jitter=()=>((seed=seed*16807%2147483647)/2147483647-.5)*(.54*irregularity/75)
const seeds=Array.from({length:size*size},()=>[jitter(),jitter()])
function position(t){
 const [x,y]=seeds[index(t)]
 return [t.q+x,-t.r+y]
}
function cell(i){
 const q=i%size,r=Math.floor(i/size),[x,y]=position({q,r})
 let points=[[-2,-2],[2,-2],[2,2],[-2,2]]
 const planes=[]
 for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
  if(!u&&!v)continue
  const [a,b]=position({q:q+u,r:r+v})
  const d=Math.hypot(a-x,b-y),nx=(a-x)/d,ny=(b-y)/d
  const dist=([px,py])=>px*nx+py*ny-d/2
  planes.push({dist,nx,ny,d,offset:[u,v]})
  const out=[]
  points.forEach((p,j)=>{
   const next=points[(j+1)%points.length],s=dist(p),t=dist(next)
   if(s<=0)out.push(p)
   if((s<=0)!=(t<=0))out.push(p.map((c,k)=>c+(next[k]-c)*s/(s-t)))
  })
  points=out
 }
 points=points.filter((p,j)=>Math.hypot(...p.map((v,k)=>v-points[(j+1)%points.length][k]))>1e-9)
 const edges=points.map((p,j)=>{
  const next=points[(j+1)%points.length],mid=p.map((c,k)=>(c+next[k])/2)
  const {nx,ny,d,offset}=planes.find(a=>Math.abs(a.dist(mid))<1e-8)
  return {nx,ny,d,offset,mid,len:Math.hypot(next[0]-p[0],next[1]-p[1])}
 })
 return {n:points.length,start:0,points,edges,flat:Math.min(...edges.map(e=>e.d)),offsets:edges.map(e=>e.offset)}
}
const faces=seeds.map((_,i)=>cell(i))
function nearby(x,y,w,h,visit){
 for(let q=Math.ceil(x-w-1.5);q<=x+w+1.5;q++)for(let r=Math.ceil(-y-h-1.5);r<=-y+h+1.5;r++)visit({q,r})
}
function hit(x,y){
 let best=Infinity,found
 nearby(x,y,0,0,t=>{
  const [u,v]=position(t),d=(x-u)**2+(y-v)**2
  if(d<best){best=d;found=t}
 })
 return found
}
return {faces,index,position,nearby,hit}
}
export const minimumSeam=(compact,rim)=>rim?rim.slot:compact?2*printPad(.5).half+.8:19
export function connect(parts,width,{faces,index},rim=null,compact=false){
 const minimum=minimumSeam(compact,rim)
 const {reach,half}=printPad(.5)
 const ids=new Map(parts.map(t=>[[t.q,t.r].join(),t.i])),edges=[],choices=[]
 for(const t of parts){
  t.sides=[];t.joints=[]
  const face=faces[index(t)]
  if(compact){
   // The seed can be close to a short edge. Place the ID near the area centroid.
   let sum=0,x=0,y=0
   t.points.forEach(([a,b],i)=>{
    const [c,d]=t.points[(i+1)%t.n],w=a*d-b*c
    sum+=w;x+=(a+c)*w;y+=(b+d)*w
   })
   t.markCenter=[x/(3*sum),y/(3*sum)]
  }
  face.edges.forEach((e,s)=>{
   if(!e.offset)return
   const j=ids.get([t.q+e.offset[0],t.r+e.offset[1]].join())
   if(j>t.i&&e.len*width>=minimum)choices.push({t,j,e,s})
  })
 }
 // Reserve compact pads for links between islands first. A redundant seam
 // can otherwise consume the only usable edge of a small neighboring cell.
 const parent=parts.map(t=>t.i),root=i=>parent[i]===i?i:parent[i]=root(parent[i])
 choices.sort((a,b)=>b.e.len-a.e.len)
 const later=[]
 for(const list of compact?[choices,later]:[choices])for(const choice of list){
  const {t,j,e,s}=choice
  if(compact&&list===choices&&root(t.i)===root(j)){later.push(choice);continue}
  const {nx,ny}=e,x=t.x+e.mid[0]*width,y=t.y+e.mid[1]*width
  const pair=[t,parts[j]]
  // Test both halves against every other wall. Reserve a conservative
  // bounding circle around each 11 x 16 mm pad and the recessed number.
  if(!pair.every((p,i)=>{
   const sign=i?-1:1
   // Open rim slots stop at the inner wall. Check both ends of the slot
   // against the inset polygon. Auto can omit the legs on a crowded tile.
   if(rim)return faces[index(p)].edges.every(w=>{
    const dot=(w.nx*nx+w.ny*ny)*sign
    if(dot>1-1e-9)return true
    const reach=(x-p.x)*w.nx+(y-p.y)*w.ny-rim.w*dot+rim.slot/2*Math.abs(nx*w.ny-ny*w.nx)
    return reach+rim.w+1e-5<w.d*width/2
   })
   if(compact){
    const cx=x-p.x-sign*reach/2*nx,cy=y-p.y-sign*reach/2*ny
    if(p.joints.some(a=>Math.hypot(cx-a.cx,cy-a.cy)<Math.hypot(reach,2*half)+.3))return false
    return faces[index(p)].edges.every(w=>{
     const dot=(w.nx*nx+w.ny*ny)*sign
     return dot>1-1e-9||cx*w.nx+cy*w.ny+reach/2*Math.abs(dot)+half*Math.abs(nx*w.ny-ny*w.nx)+.3<=w.d*width/2
    })
   }
   const cx=x-p.x-sign*5.5*nx,cy=y-p.y-sign*5.5*ny
   if(Math.hypot(cx,cy)<22||p.joints.some(a=>Math.hypot(cx-a.cx,cy-a.cy)<21))return false
   return faces[index(p)].edges.every(w=>{
    const dot=(w.nx*nx+w.ny*ny)*sign
    return dot>1-1e-9||cx*w.nx+cy*w.ny+5.5*Math.abs(dot)+8*Math.abs(nx*w.ny-ny*w.nx)+1<=w.d*width/2
   })
  }))continue
  pair.forEach((p,i)=>{
   const angle=Math.atan2(ny,nx)*180/Math.PI+i*180,sign=i?-1:1
   const center=rim?.w??(compact?reach/2:5.5)
   p.joints.push({x:x-p.x,y:y-p.y,angle,cx:x-p.x-sign*center*nx,cy:y-p.y-sign*center*ny})
   p.sides.push(i?faces[index(p)].offsets.findIndex(o=>o&&p.q+o[0]===t.q&&p.r+o[1]===t.r):s)
  })
  edges.push([t.i,j,s])
  if(compact)parent[root(t.i)]=root(j)
 }
 return edges
}
