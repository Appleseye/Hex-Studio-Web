// An open frame follows the dual graph of the shell. Each panel gets one
// seat, and each shared edge contributes one rib between those two seats.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const tooSmall='Enlarge the shell to leave room for the frame and clips.'

function mount(f,thickness,half){
 // The panel's print axes u,v point along its back. Positive local Z
 // points into the shell, so locator keys at negative Z point out.
 const inward=f.normal.map(v=>-v)
 const origin=f.center.map((v,i)=>v+thickness*inward[i])
 const matrix=[...f.u,0,...f.v,0,...inward,0,...origin,1]
 const at=(x,y,z)=>origin.map((a,i)=>a+f.u[i]*x+f.v[i]*y+inward[i]*z)
 // Check the entire rectangular contact area against the clipped miter.
 for(const [i,[x,y]] of f.inner.entries()){
  const [u,v]=f.inner[(i+1)%f.inner.length],dx=u-x,dy=v-y
  if(dy*x-dx*y<Math.abs(dy)*half[0]+Math.abs(dx)*half[1])throw Error(tooSmall)
 }
 return {origin,matrix,at,u:f.u,v:f.v,inward}
}

// Start each rib inside the perimeter band. The 6 mm wide section is
// chamfered on all four corners and has a 4 mm overlap into the pad.
// Loft between two oriented sections, keeping the center of the seat
// open for the spring arms even on a steep seam.
function section(a,b,half,depth){
 const delta=sub(b.origin,a.origin),x=dot(delta,a.u),y=dot(delta,a.v)
 const length=Math.hypot(x,y)
 if(length<1e-6)throw Error(tooSmall)
 const t=Math.min((half[0]-4)/Math.abs(x),(half[1]-4)/Math.abs(y))
 const z=depth+2
 return [[-2,1],[2,1],[3,2],[3,z-1],[2,z],[-2,z],[-3,z-1],[-3,2]].map(
  ([w,h])=>a.at(x*t-w*y/length,y*t+w*x/length,h))
}

function clearRib(points,seats,depth){
 // Both the rib and the reserved volume are convex. A separating plane
 // through any side of the 18 × 6 mm clip envelope is enough to keep the
 // full stroke clear, including 3 mm of travel beyond the seat.
 for(const {origin,u,v,inward} of seats){
  const p=points.map(q=>sub(q,origin))
  if(p.some(q=>dot(q,inward)<.5))throw Error(tooSmall)
  if(p.every(q=>dot(q,inward)>depth+3))continue
  const outside=(axis,w)=>p.every(q=>dot(q,axis)>w)||p.every(q=>dot(q,axis)<-w)
  if(!outside(u,9)&&!outside(v,3))throw Error(tooSmall)
 }
}

// Both the local seat and returned assembled Manifold are caller-owned.
// Pass a connected subset of panel IDs for a trial with the same ribs.
export function buildFrame({Manifold:M},model,{seat,depth,ids=model.order}){
 const {min,max}=seat.boundingBox()
 const half=[0,1].map(i=>Math.max(-min[i],max[i]))
 if(!Number.isFinite(depth)||depth<=1||Math.min(...half)<=4)
  throw Error('Check the seat dimensions before generating the frame.')
 const mounts=new Map()
 for(const id of ids){
  const f=model.faces[id-1]
  if(!f||f.id!==id||mounts.has(id))throw Error('Choose distinct frame seats.')
  mounts.set(id,mount(f,model.thickness,half))
 }
 const parts=[]
 let body
 try{
  for(const a of mounts.values())parts.push(seat.transform(a.matrix))
  for(const {faces:[i,j]} of model.edges){
   const a=mounts.get(i),b=mounts.get(j)
   if(!a||!b)continue
   const points=section(a,b,half,depth).concat(section(b,a,half,depth))
   clearRib(points,mounts.values(),depth)
   parts.push(M.hull(points))
  }
  body=M.union(parts)
  const pieces=body.decompose()
  for(const p of pieces)p.delete()
  if(pieces.length!==1||!(body.volume()>0))throw Error('Choose a connected set of frame seats.')
  return body
 }catch(error){
  body?.delete()
  throw error
 }finally{
  for(const p of parts)p.delete()
 }
}
