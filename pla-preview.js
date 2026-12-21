// Fast material takeoff, in mm³. Use the resolved print geometry and plate
// manifest. No meshes, slice sampling or dependence on the displayed scale.
import {profiles,perimeterWidth,filamentPlan} from './filament.js'
import {butterfly,samplePath,printPad,keyDepth,keyScale} from './joints.js'
import {tabSpec} from './assembly.js'
import {markRects} from './fabrication.js'
import {clip} from './print-marks.js'

const skin=2.4 // printed wall and face thickness in cad.js
const positive=x=>Math.max(0,x)
const area=p=>Math.abs(p.reduce((sum,[x,y],i)=>{
 const [u,v]=p[(i+1)%p.length]
 return sum+x*v-y*u
},0))/2

// Irregular cells need parallel edge offsets, not a scaled footprint.
function inset(t,A,r){
 if(!t.joints)return A*positive(1-2*r/t.flat)**2
 let p=t.points
 for(let i=0;i<t.n&&p.length;i++){
  const [x,y]=t.points[i],[u,v]=t.points[(i+1)%t.n]
  p=clip(p,y-v,u-x,y*u-x*v+r*Math.hypot(u-x,v-y))
 }
 return area(p)
}

// Integrate a tab's sloped roof over the projecting half of the butterfly.
function ramp(p,root){
 return p.reduce((sum,[x,y],i)=>{
  const [u,v]=p[(i+1)%p.length]
  return sum+(x*v-y*u)*(root-tabSpec.slope*(x+u)/3)/2
 },0)
}

// A kit shares one connector profile. Work out the reusable areas once.
function hardware(d,builtIn){
 const scale=keyScale(d),depth=keyDepth(d),{reach,half,radius,roof}=printPad(scale)
 const outline=offset=>samplePath(butterfly(scale,offset))
 const clearance=builtIn?tabSpec.clearance:.1
 const socket=outline(clearance),cut=area(socket)/2
 const tab=builtIn?ramp(clip(outline(0),1,0,0),tabSpec.root):0
 const keyArea=area(outline(.05)),key={full:keyArea*depth,values:[]}
 const length=reach-skin,width=2*half
 // Two rounded shoulder corners, each made of eight triangles in the CAD pad.
 const corners=(2-8*Math.sin(Math.PI/16))*radius**2
 const core=profiles.map(({loops,top,bottom,infill})=>{
  const w=perimeterWidth(loops)
  const innerKey=loops===2?area(outline(.05-w))*positive(depth-top-bottom):0
  key.values.push(key.full-(1-infill)*innerKey)
  const span=width-2*w,base=positive(skin-2*w)
  const fillet=(2-Math.PI/2)*positive(radius-w)**2
  // Offset the pocket outwards, clipping the open mouth at the outer wall.
  const hole=area(clip(outline(clearance+w),1,0,w))
  const floor=area(clip(socket,1,0,w))
  const tabCore=builtIn&&loops===2?ramp(clip(outline(-w),1,0,-w),tabSpec.root-bottom-top):0
  return H=>{
   const straight=positive(Math.min(H,roof)-top)
   const face=span*(reach-2*w-base)-fillet
   // A large perimeter can completely fill the side rails. Do not
   // subtract the expanded hole outside the available pad footprint.
   const pocket=Math.min(hole,face+span*base)*positive(depth-top)+Math.min(floor,face)*top
   // The shoulder tapers at 45 degrees until it meets the wall or ceiling.
   const run=length+Math.min(0,skin-2*w),rise=Math.min(run,positive(H-roof))
   const slope=span*rise*(run-rise/2)-fillet*rise*(1-rise/length+(rise/length)**2/3)
   const ceiling=width*top*positive(length-positive(H-roof))
   return {pad:straight*face-pocket+slope+ceiling,tab:tabCore}
  }
 })
 return {key,tab,core,pad(H){
  const u=Math.min(1,positive(H-roof)/length)
  return (width*length-corners)*Math.min(H,roof)-cut*depth+
   length*(width*length*(u-u*u/2)-corners*(u-u*u+u**3/3))
 }}
}

export function previewSamples(d,{parts,joint}){
 const hw=hardware({...d,resolvedKey:joint.id},joint.integrated)
 const tiles=parts.map(t=>{
  const A=area(t.points),H=t.h-skin,cavity=inset(t,A,skin)
  const bevel=d.bevel_enabled?2*d.bevel_width/t.flat:0
  const loss=bevel?A*d.bevel_height*bevel*(1-bevel/3):0
  const marks=d.numbers?markRects(t).reduce((v,[,,w,h])=>v+w*h,0):0
  const tabs=t.tabs?.length||0,seats=t.sides.length-tabs
  const full=A*t.h-cavity*H-loss-.6*marks+seats*hw.pad(H)+tabs*hw.tab
  const values=profiles.map(({loops,bottom,top,infill},i)=>{
   const w=perimeterWidth(loops),inside=inset(t,A,w)
   // Only the middle of the face and the center of thick walls can
   // receive sparse infill. The hollow cavity never consumes filament.
   const face=positive(skin-bottom-top)
   const walls=positive(inside-inset(t,A,skin-w))
   const jointCore=hw.core[i](H)
   const core=inside*face-marks*Math.min(face,.6)+positive(inside-cavity)*top+
    walls*positive(H-top)+seats*jointCore.pad+tabs*jointCore.tab
   return full-(1-infill)*Math.min(full,positive(core))
  })
  return {full,values}
 })
 return {tiles,key:joint.integrated?null:hw.key}
}

export function previewFilament(d,data,bins){
 const {tiles,key}=previewSamples(d,data)
 return filamentPlan(bins,tiles,key).map(plan=>({...plan,quick:true}))
}
