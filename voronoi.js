import {printPad} from './joints.js'
// A seamless 9x9 seed field. Coordinates stay stable across edits and reloads.
const size=9,mod=i=>((i%size)+size)%size
const index=({q,r})=>mod(q)+size*mod(r)
const cache=new Map()
export function makeField({seed=713,irregularity=75}={}){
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
export function connect(parts,width,{faces},rim=null,compact=false){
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
   const j=ids.get([t.q+e.offset[0],t.r+e.offset[1]].join())
   if(j>t.i&&e.len*width>=(rim?rim.slot:compact?2*half+.8:19))choices.push({t,j,e,s})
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
   p.sides.push(i?faces[index(p)].offsets.findIndex(([a,b])=>p.q+a===t.q&&p.r+b===t.r):s)
  })
  edges.push([t.i,j,s])
  if(compact)parent[root(t.i)]=root(j)
 }
 return edges
}
