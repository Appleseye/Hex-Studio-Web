import {tabSpec} from './assembly.js'
import {printPad} from './joints.js'

// Only used if reserving two socket supports per seam fails. A tab grows
// out of the ordinary wall. Its mate alone needs a socket and a ramp.
// Choose the installation order together with the joints. Reordering a
// finished plan could put a socket on the wrong side of a narrow seam.
const {reach,half}=printPad(.5)
const margin=.3
function room(t,seat){
 const {nx,ny,cx,cy,side}=seat
 return t.points.every(([x,y],i)=>{
  if(i===side)return true
  const [a,b]=t.points[(i+1)%t.n],u=b-y,v=x-a
  return (x-cx)*u+(y-cy)*v >= reach/2*Math.abs(nx*u+ny*v)+half*Math.abs(nx*v-ny*u)+margin*Math.hypot(u,v)
 })
}

// Project the two oriented support rectangles onto their four axes.
function separate(a,b){
 const dx=a.cx-b.cx,dy=a.cy-b.cy
 const c=Math.abs(a.nx*b.nx+a.ny*b.ny),s=Math.abs(a.nx*b.ny-a.ny*b.nx)
 return [a,b].some(({nx,ny})=>
  Math.abs(dx*nx+dy*ny)>=reach/2*(1+c)+half*s+margin||
  Math.abs(dx*ny-dy*nx)>=half*(1+c)+reach/2*s+margin)
}

function mount(t,s){
 // Regular layouts index normals, Voronoi indexes polygon edges.
 const side=t.joints?s:(s+t.n-1)%t.n
 const [x,y]=t.points[side],[u,v]=t.points[(side+1)%t.n]
 const len=Math.hypot(u-x,v-y),nx=(v-y)/len,ny=(x-u)/len
 const midX=(x+u)/2,midY=(y+v)/2
 return {s,side,len,nx,ny,x:midX,y:midY,angle:Math.atan2(ny,nx)*180/Math.PI,
  cx:midX-reach/2*nx,cy:midY-reach/2*ny}
}

export function directedTabs(parts,offsets,minimum){
 const ids=new Map(parts.map(t=>[[t.q,t.r].join(),t.i]))
 const routes=parts.map(()=>[]),faces=parts.map(offsets)
 for(const t of parts)for(const [s,offset] of faces[t.i].entries()){
  if(!offset)continue
  const [q,r]=offset,j=ids.get([t.q+q,t.r+r].join())
  if(j==null||t.i>=j)continue
  const a=mount(t,s)
  if(a.len+1e-8<minimum)continue
  const other=parts[j],k=faces[j].findIndex(o=>o&&o[0]===-q&&o[1]===-r)
  if(k<0)continue
  const b=mount(other,k)
  // A seated tab stays inside its mate's reserved rectangle. The short
  // overlap into its own wall must not break through a neighboring face.
  const rootFits=(p,m)=>p.points.every(([x,y],i)=>{
   if(i===m.side)return true
   const [u,v]=p.points[(i+1)%p.n],dx=v-y,dy=x-u
   return (x-m.x)*dx+(y-m.y)*dy>=Math.max(0,-tabSpec.overlap*(m.nx*dx+m.ny*dy))+tabSpec.half*Math.abs(m.nx*dy-m.ny*dx)
  })
  if(room(other,b)&&rootFits(t,a))routes[t.i].push({i:t.i,j,a,b})
  if(room(t,a)&&rootFits(other,b))routes[j].push({i:j,j:t.i,a:b,b:a})
 }
 // The last root of a full traversal can reach the entire graph whenever
 // any starting tile can. Try it first. A new tile only needs one socket
 // to join the build, so no two mandatory sockets can collide.
 const seen=new Set(),roots=[]
 for(const {i} of parts){
  routes[i].sort((a,b)=>b.a.len-a.a.len)
  if(seen.has(i))continue
  roots.push(i)
  const stack=[i]
  while(stack.length){
   const u=stack.pop()
   if(seen.has(u))continue
   seen.add(u)
   for(const {j} of routes[u])stack.push(j)
  }
 }
 const order=[],links=[],sockets=parts.map(()=>[])
 function join(edge){
  sockets[edge.j].push(edge.b)
  links.push(edge)
 }
 seen.clear()
 for(const root of roots.reverse()){
  if(seen.has(root))continue
  let head=order.length
  seen.add(root);order.push(root)
  while(head<order.length){
   for(const step of routes[order[head++]])if(!seen.has(step.j)){
    join(step)
    seen.add(step.j);order.push(step.j)
   }
  }
 }
 if(links.length!==parts.length-1)return
 // Retain extra seams where they fit without changing the build order.
 const rank=[]
 order.forEach((i,k)=>rank[i]=k)
 for(const i of order)for(const edge of routes[i]){
  if(rank[i]<rank[edge.j]&&sockets[edge.j].every(other=>separate(other,edge.b)))join(edge)
 }
 for(const t of parts){
  t.sides=[]
  if(t.joints)t.joints=[]
 }
 function add(i,{s,x,y,angle,cx,cy}){
  parts[i].sides.push(s)
  parts[i].joints?.push({x,y,angle,cx,cy})
 }
 const edges=links.map(({i,j,a,b})=>{
  add(i,a);add(j,b)
  return i<j?[i,j,a.s]:[j,i,b.s]
 })
 return {edges,order}
}
