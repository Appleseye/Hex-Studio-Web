import init from 'replicad-opencascadejs'
import {getOC,setOC,makeFace,assembleWire,makeThreePointArc,makeLine,makePolygon,makeSolid,basicFaceExtrusion,Vector,measureVolume,makeCompound,revolution} from 'replicad'
import {arcPoint} from './joints.js'
let ready
export function loadCAD(){
 // This OpenCascade build expects a URL even when running in a blob worker.
 return ready??=(async()=>{
  const url=globalThis.stepWasm&&URL.createObjectURL(new Blob([await globalThis.stepWasm()],{type:'application/wasm'}))
  try{setOC(await init({print:()=>{},...(url?{locateFile:()=>url}:{})}))}
  finally{if(url)URL.revokeObjectURL(url)}
 })().catch(error=>{ready=null;throw error})
}
function wireAt(path,z){
 const at=([x,y])=>[x,y,z]
 return assembleWire(path.map((p,i)=>{
  const q=path[(i+1)%path.length]
  return p[2]?makeThreePointArc(at(p),at(arcPoint(p,q,.5)),at(q)):makeLine(at(p),at(q))
 }))
}
// Engraved 0, 6, 8 and 9 have islands. Manifold orients the downward
// recess floors clockwise and their holes counterclockwise.
function inside(path,[x,y]){
 let hit=false
 path.forEach(([a,b],i)=>{
  const [u,v]=path[(i+1)%path.length]
  if((b>y)!==(v>y)&&x<a+(y-b)*(u-a)/(v-b))hit=!hit
 })
 return hit
}
function prism(path,z,h,holes=[]){
 return basicFaceExtrusion(makeFace(wireAt(path,z),holes.map(p=>wireAt(p,z))),new Vector([0,0,h]))
}
function blank({path,h,z=0,drop,bottom,bevel,face}){
 if(!drop&&!bottom&&!bevel)return prism(path,z,h)
 const ring=(p,H)=>p.map(([x,y],i)=>[x,y,H-(drop&&i>=2?drop:0)])
 const low=(bottom||path).map(([x,y])=>[x,y,z]),high=ring(face||path,z+h)
 const faces=[makePolygon(low.slice().reverse()),makePolygon(high)]
 function sides(a,b){
  a.forEach((p,i)=>{
   const j=(i+1)%a.length
   faces.push(makePolygon([p,a[j],b[j],b[i]]))
  })
 }
 if(bevel){
  const shoulder=ring(path,z+h-bevel)
  sides(low,shoulder);sides(shoulder,high)
 }else sides(low,high)
 return makeSolid(faces)
}
// Exact swept point tool. Two planar flanks meet along the tip line. A
// half-cone at each end leaves the same round termination as the real cut.
function vStroke([[x,y],[u,v]],z,{radius,depth}){
 const h=depth+.02,r=radius*h/depth,L=Math.hypot(u-x,v-y)
 const at=(a,b,c=0)=>[x+((u-x)*a-(v-y)*b)/L,y+((v-y)*a+(u-x)*b)/L,z-.02+c]
 const a=at(0,-r),b=at(L,-r),c=at(L,r),d=at(0,r)
 const p=at(0,0,h),q=at(L,0,h)
 const cap=makeFace(assembleWire([makeLine(a,b),makeThreePointArc(b,at(L+r,0),c),
  makeLine(c,d),makeThreePointArc(d,at(-r,0),a)]))
 function end(center,start,apex){
  const profile=makePolygon([center,start,apex])
  const half=revolution(profile,center,[0,0,1],180)
  const faces=half.faces
  const cone=faces.find(f=>f.geomType==='CONE')
  for(const f of faces)if(f!==cone)f.delete()
  half.delete();profile.delete()
  return cone
 }
 const faces=[cap,makePolygon([a,b,q,p]),makePolygon([c,d,p,q]),end(at(0,0),d,p),end(at(L,0),b,q)]
 try{return makeSolid(faces)}
 finally{for(const f of faces)f.delete()}
}
function solid(part){
 const s=blank(part),tools=[]
 for(const p of part.pockets||[])tools.push(prism(p.full,-.1,p.depth+.1))
 if(part.slot?.relief){
  const {seat,profile,thickness}=part.slot.relief
  const p=profile.map(([x,y,b])=>[x,y||-.02,b])
  tools.push(prism(p,-thickness-.1,thickness+.2).rotate(90,[0,0,0],[1,0,0]).rotate(90+seat.angle).translate(seat.x,seat.y,0))
 }else if(part.slot)tools.push(prism(part.slot.path,-.1,part.slot.depth+.1))
 for(const stroke of part.engraving?.strokes||[])tools.push(vStroke(stroke,part.z,part.engraving))
 if(part.marks){
  const holes=part.marks.filter(p=>p.reduce((v,[x,y],i)=>v+x*p[(i+1)%p.length][1]-y*p[(i+1)%p.length][0],0)>0)
  for(const mark of part.marks)if(!holes.includes(mark))tools.push(prism(mark,part.z-.1,.7,holes.filter(h=>inside(mark,h[0]))))
 }
 if(!tools.length)return s
 const tool=makeCompound(tools)
 try{return s.cut(tool)}
 finally{tool.delete();s.delete()}
}
export async function writeSTEP(parts){
 await loadCAD()
 const bodies=[]
 const oc=getOC()
 let shape
 try{
  let volume=0
  for(const part of parts){
   let body=solid(part)
   for(const [op,...args] of part.moves||[])body=body[op](...args)
   bodies.push(body)
   if(part.envelope){
    const [x,y,w,h,t]=part.envelope,bb=body.boundingBox
    const [lo,hi]=bb.bounds
    bb.delete()
    if([x,y,0].some((v,k)=>lo[k]<v-.001||hi[k]>[x+w,y+h,t][k]+.001)||Math.abs(lo[2])>.001||Math.abs(hi[2]-t)>.001)
     throw Error('Check CNC placement of '+part.id+' on its stock.')
   }
   const audit=new oc.BRepCheck_Analyzer(body.wrapped,true,false,false)
   try{if(!audit.IsValid())throw Error('Invalid STEP topology')}
   finally{audit.delete()}
   const pieceVolume=measureVolume(body)
   if(!Number.isFinite(pieceVolume)||pieceVolume<=0)throw Error('Invalid STEP volume')
   volume+=pieceVolume
  }
  if(!bodies.length)throw Error('Empty STEP export')
  // makeCompound takes ownership of the individual bodies.
  shape=bodies.length===1?bodies[0]:makeCompound(bodies)
  return {volume,bytes:new Uint8Array(await shape.blobSTEP().arrayBuffer())}
 }finally{
  if(shape)shape.delete()
  else for(const body of bodies)body.delete()
 }
}
