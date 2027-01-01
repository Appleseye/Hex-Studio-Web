// Removable bench wedges for the FIRST ring of a bare shell. The bevel
// gauges check an angle. These blocks reference the flat bench under F01.
import {printBed} from './printer-bed.js'

const sub=(p,q)=>p.map((v,i)=>v-q[i])
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u]
const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2)
const pad=n=>String(n).padStart(2,'0')
const start=11
// Check the actual clipped panel, including any corner cuts. Its outside
// contour winds CCW as seen from INSIDE. Keep contact off all cut edges.
function fitsPanel(face,corners){
 return face.outer.every((p,i)=>{
  const e=sub(face.outer[(i+1)%face.outer.length],p)
  const inward=cross(e,face.normal)
  return corners.every(q=>dot(inward,sub(q,p))>=Math.hypot(...e))
 })
}

function wedge(model,index){
 const base=model.faces[0],side=index+1,edgeId=base.edgeIds[index]
 const faceId=base.neighbors[index],face=model.faces[faceId-1]
 const [x,y,z]=face.normal,c=-z,s=Math.hypot(x,y)
 // No overhead, near-vertical, or very shallow seats. The toe must
 // have substance, and the seat needs a useful horizontal projection.
 if(c<.29||s<.3)return
 const a=model.vertices[base.vertexIds[index]-1]
 const b=model.vertices[base.vertexIds[side%base.vertexIds.length]-1]
 const origin=mid(a,b),out=[x/s,y/s],along=[-y/s,x/s]
 const at=(r,t)=>[origin[0]+out[0]*r+along[0]*t,origin[1]+out[1]*r+along[1]*t]
 // At distance r out from the untrimmed seam, the supporting plane
 // is z = r*s/c above the bench. The entire shell lies above it.
 // Sliding the block OUT by t increases clearance by t*s/c. This is
 // Insert the brace only after the panel has seated and remove it first.
 for(const [length,width] of [[12,18],[12,12],[8,12]]){
  const run=length*c,low=start*s,high=(start+length)*s,toe=start*c
  if(run<3.4)continue
  const contact=[0,length].flatMap(l=>[-width/2,width/2].map(t=>
   [...at(toe+l*c,t),origin[2]+low+l*s]))
  if(!fitsPanel(face,contact))continue
  // At the highest contact, a normal load intersects the bench a further
  // high*tan(angle) out. Extend the heel past that line so the block
  // won't pivot on its outer corner. A separate stop resists sliding.
  const heel=Math.max(18,high*s/c+4)
  const profile=[[0,0],[run+heel,0],[run+heel,3],[run,3],[run,high],[0,low]]
  const footprint=[at(toe,-width/2),at(toe+run+heel,-width/2),at(toe+run+heel,width/2),at(toe,width/2)]
  return {side,edgeId,faceId,angle:Math.atan2(s,c)*180/Math.PI,profile,width,toe,footprint,contact}
 }
}

// Print on a broad side so the contact plane has no layer-height steps.
export function orientation({profile,width},d){
 const bed=printBed(d),x=profile[1][0],y=profile[4][1]
 if(width<=bed.z){
  if(x<=bed.x&&y<=bed.y)return 0
  if(y<=bed.x&&x<=bed.y)return 1
 }
 return -1
}
export function braceInfo(model,d){
 const result=[],types=new Map()
 for(let i=0;i<model.faces[0].edgeIds.length;i++){
  const w=wedge(model,i)
  if(!w)continue
  const key=[w.width,...w.profile.flat()].map(x=>x.toFixed(7)).join('/')
  if(!types.has(key))types.set(key,'B'+pad(types.size+1))
  if(d&&orientation(w,d)<0)continue
  result.push({...w,id:types.get(key)})
 }
 return result
}

// The workbench and the STL share one extrusion. Both projections use
// a right-handed frame so the outward winding is identical.
export function braceMesh({profile,width},project){
 const points=[],tris=[]
 for(const t of [0,width])for(const [r,h] of profile)points.push(...project(r,h,t))
 const n=profile.length
 for(const [a,b,c] of [[0,1,3],[1,2,3],[0,3,4],[0,4,5]])tris.push(c,b,a,a+n,b+n,c+n)
 for(let a=0;a<n;a++){
  const b=(a+1)%n
  tris.push(a,b,b+n,a,b+n,a+n)
 }
 return {numProp:3,vertProperties:new Float32Array(points),triVerts:new Uint32Array(tris)}
}

export function supportMesh(w){
 const {footprint,profile,contact}=w
 const [x,y]=sub(footprint[1],footprint[0]).map(v=>v/profile[1][0])
 const [a,b]=footprint[3],z=contact[0][2]-profile[5][1]
 // r runs from the toe to the heel, h goes up from the bench and
 // t runs along the seam, from footprint[3] back to footprint[0].
 const mesh=braceMesh(w,(r,h,t)=>[a+x*r+y*t,b+y*r-x*t,z+h])
 return {mesh,outward:[x,y,0]}
}
