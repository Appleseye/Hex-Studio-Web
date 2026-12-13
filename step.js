import init from 'replicad-opencascadejs'
import {getOC,setOC,makeFace,assembleWire,makeThreePointArc,makeLine,makePolygon,makeSolid,basicFaceExtrusion,Vector,measureVolume,makeCompound} from 'replicad'
import {arcPoint} from './joints.js'
let ready
export function loadCAD(){
 return ready??=init({print:()=>{},...(globalThis.stepWasm?{wasmBinary:globalThis.stepWasm}:{})}).then(setOC)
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
function solid(part){
 const s=blank(part),tools=[]
 for(const p of part.pockets||[])tools.push(prism(p.full,-.1,p.depth+.1))
 if(part.slot)tools.push(prism(part.slot.path,-.1,part.slot.depth+.1))
 if(part.marks){
  const holes=part.marks.filter(p=>p.reduce((v,[x,y],i)=>v+x*p[(i+1)%p.length][1]-y*p[(i+1)%p.length][0],0)>0)
  for(const mark of part.marks)if(!holes.includes(mark))tools.push(prism(mark,part.z-.1,.7,holes.filter(h=>inside(mark,h[0]))))
 }
 if(!tools.length)return s
 const tool=makeCompound(tools),out=s.cut(tool)
 tool.delete();s.delete()
 return out
}
export async function writeSTEP(parts){
 await loadCAD()
 const bodies=parts.map(solid)
 const oc=getOC()
 for(const body of bodies){
  const audit=new oc.BRepCheck_Analyzer(body.wrapped,true,false,false)
  try{if(!audit.IsValid())throw Error('Invalid STEP topology')}
  finally{audit.delete()}
 }
 const volume=bodies.reduce((v,b)=>v+measureVolume(b),0)
 if(!(volume>0))throw Error('Invalid STEP volume')
 const shape=bodies.length===1?bodies[0]:makeCompound(bodies)
 try{return {volume,bytes:new Uint8Array(await shape.blobSTEP().arrayBuffer())}}
 finally{shape.delete()}
}
