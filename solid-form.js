// The core is a convex shell. A crown is independent of the miters and
// stays in the outward normal prism of its own face, even during insertion.
import {solidGeometry} from './solid-geometry.js'
import {growthCap} from './solid-growth.js'
import {newSolid} from './solid-project.js'

export const studies=[
 {id:'quills',name:'Quills',kind:'rhombic-triacontahedron',palette:'walnut',crownColor:'#e4b479',rise:47,foot:.93,tip:.05,pattern:'belt',strength:.38},
 {id:'lotus',name:'Lotus',kind:'icosidodecahedron',palette:'verdigris',crownColor:'#e4c092',rise:30,foot:.9,tip:.21,pattern:'poles',strength:.74,steps:3},
 {id:'lantern',name:'Lantern',kind:'antiprism',sides:8,aspect:1.35,palette:'terracotta',crownColor:'#ffe1a1',rise:20,foot:.83,tip:.56,steps:4,pattern:'wave',strength:.66},
 {id:'orbit',name:'Orbit',kind:'truncated-icosahedron',palette:'porcelain',crownColor:'#257271',rise:23,foot:.92,tip:.38,twist:27,pattern:'alternating',strength:1},
 {id:'tide',name:'Tide',kind:'bipyramid',sides:10,aspect:.62,palette:'maple',crownColor:'#48998b',rise:36,tip:.36,twist:-12,pattern:'wave',strength:.82},
 {id:'salt',name:'Salt',kind:'cube',palette:'studio',crownColor:'#e9d4b4',rise:44,foot:.9,tip:.53,steps:6,twist:25}
]
export function example(id,bed,inch){
 const entry=studies.find(s=>s.id===id)
 if(!entry)return newSolid(id,bed,inch)
 const {id:study,...settings}=entry
 return {...newSolid(entry.kind,bed,inch),...settings}
}
function weight(face,pattern,model){
 const [x,y,z]=face.normal
 switch(pattern){
  case 'poles':return Math.abs(z)
  case 'belt':return 1-Math.abs(z)
  case 'alternating':return model.faces.some(f=>f.group!=='A')?Number(face.group==='B'):face.id%2
  case 'wave':return .5+.5*Math.cos(2*Math.atan2(y,x)-z*3.4)
  case 'scatter':{
   const r=1e4*Math.sin(face.id*67.547)
   return r-Math.floor(r)
  }
  default:return 1
 }
}
export function crownHeight(face,d,model){
 if(Object.hasOwn(d.heights,face.id))return d.heights[face.id]
 return d.rise*(1-d.strength*(1-weight(face,d.pattern,model)))
}
export function repeatFaces(model,id,repeat){
 const f=model.faces[id-1]
 if(!f)return []
 if(repeat==='all')return model.order
 if(repeat==='neighbors')return [id,...f.neighbors]
 if(repeat==='ring')return model.faces.filter(p=>Math.abs(f.normal[2]-p.normal[2])<1e-6).map(p=>p.id)
 if(repeat==='opposite')return model.faces.filter(p=>p===f||Math.hypot(...p.normal.map((v,i)=>v+f.normal[i]))<1e-6).map(p=>p.id)
 if(repeat==='group')return model.faces.filter(p=>p.group===f.group).map(p=>p.id)
 return [id]
}

export function crownFit(model){
 const slim=model.crowns?.find(c=>c.height>8*c.baseWidth)
 return slim?'C'+String(slim.id).padStart(2,'0')+' is tall for its footprint. Test adhesion on one crown and allow room for a brim.':''
}
export function buildSolid(d,core=solidGeometry(d)){
 const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
 let radius=core.size/2
 const caps=core.faces.map(f=>{
  const height=crownHeight(f,d,core)
  if(height<.4)return null
  return growthCap(f,{height,scale:d.foot,tip:d.tip,steps:d.steps,twist:d.twist})
 })
 const crowns=caps.filter(Boolean)
 const parts=core.faces.concat(crowns)
 for(const p of parts){
  const v=p.mesh.vertProperties
  for(let i=0;i<v.length;i+=3){
   radius=Math.max(radius,Math.hypot(v[i],v[i+1],v[i+2]))
   for(let j=0;j<3;j++){
    min[j]=Math.min(min[j],v[i+j])
    max[j]=Math.max(max[j],v[i+j])
   }
  }
 }
 const dimensions=max.map((v,i)=>v-min[i])
 return {...core,core,caps,parts,crowns,dimensions,actualDimensions:dimensions,coreDimensions:core.dimensions,
  radius,volume:core.volume+crowns.reduce((n,c)=>n+c.volume,0)}
}
// Invalidation follows geometry dependencies. Editing paint or a camera
// setting must never rebuild a single mesh.
export function formBuilder(){
 let coreKey,core,surfaceKey,model
 return d=>{
  const k=[d.kind,d.sides,d.aspect,d.angle,d.apex,d.altitude,d.trim,d.size,d.gap,d.thickness].join('/')
  const shape=[k,d.rise,d.foot,d.tip,d.twist,d.steps,d.strength,d.pattern,JSON.stringify(d.heights)].join('/')
  if(shape===surfaceKey)return model
  const next=k===coreKey?core:solidGeometry(d)
  const result=buildSolid(d,next)
  core=next;coreKey=k;surfaceKey=shape;model=result
  return model
 }
}
