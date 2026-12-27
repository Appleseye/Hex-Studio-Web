// Fast material takeoff, in mm³. Use the resolved print geometry and plate
// manifest. No meshes, slice sampling or dependence on the displayed scale.
import {profiles,perimeterWidth,filamentPlan} from './filament.js'
import {butterfly,samplePath,printPad,keyDepth,keyScale,socketRise} from './joints.js'
import {tabSpec,tabRoot,tabSlope} from './assembly.js'
import {markRects} from './fabrication.js'
import {clip} from './print-marks.js'
import {reliefVolume,vault} from './curved-shell.js'
import {ledgeThickness} from './rim-id.js'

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
function ramp(p,root,slope){
 return p.reduce((sum,[x,y],i)=>{
  const [u,v]=p[(i+1)%p.length]
  return sum+(x*v-y*u)*(root-slope*(x+u)/3)/2
 },0)
}

// One reusable profile for each combination of depth and shoulder size.
function hardware(d,builtIn,scale,outline){
 const depth=keyDepth(d),{reach,half,radius,roof}=printPad(scale,d)
 const clearance=builtIn?tabSpec.clearance:.1
 const socket=outline(clearance),cut=area(socket)/2
 const tab=builtIn?ramp(clip(outline(0),1,0,0),tabRoot(depth),tabSlope(d)):0
 const key=builtIn?null:{full:area(outline(.05))*depth,values:[]}
 const length=reach-skin,width=2*half
 // Two rounded shoulder corners, each made of eight triangles in the CAD pad.
 const corners=(2-8*Math.sin(Math.PI/16))*radius**2
 const core=profiles.map(({loops,top,bottom,infill})=>{
  const w=perimeterWidth(loops)
  if(key){
   const innerKey=loops===2?area(outline(.05-w))*positive(depth-top-bottom):0
   key.values.push(key.full-(1-infill)*innerKey)
  }
  const span=width-2*w,base=positive(skin-2*w)
  const fillet=(2-Math.PI/2)*positive(radius-w)**2
  // Offset the pocket outwards, clipping the open mouth at the outer wall.
  const hole=area(clip(outline(clearance+w),1,0,w))
  const floor=area(clip(socket,1,0,w))
  const tabCore=builtIn&&loops===2?ramp(clip(outline(-w),1,0,-w),tabRoot(depth)-bottom-top,tabSlope(d)):0
  return (H,tab)=>{
   if(tab)return tabCore
   const straight=positive(Math.min(H,roof)-top)
   const face=span*(reach-2*w-base)-fillet
   // A large perimeter can completely fill the side rails. Do not
   // subtract the expanded hole outside the available pad footprint.
   const pocket=Math.min(hole,face+span*base)*positive(depth-top)+Math.min(floor,face)*top
   // The shoulder tapers at 45 degrees until it meets the wall or ceiling.
   const run=length+Math.min(0,skin-2*w),rise=Math.min(run,positive(H-roof))
   const slope=span*rise*(run-rise/2)-fillet*rise*(1-rise/length+(rise/length)**2/3)
   const ceiling=width*top*positive(length-positive(H-roof))
   return straight*face-pocket+slope+ceiling
  }
 })
 return {key,tab,core,cut,pad(H){
  const u=Math.min(1,positive(H-roof)/length)
  return (width*length-corners)*Math.min(H,roof)-cut*depth+
   length*(width*length*(u-u*u/2)-corners*(u-u*u+u**3/3))
 }}
}

export function previewSamples(d,{parts,joint}){
 // All seams use one butterfly outline at a given clearance, even when
 // the usable socket depth and pad width vary between neighboring tiles.
 const profilesByDepth=new Map(),outlines=new Map(),scale=keyScale({...d,resolvedKey:joint.id})
 function outline(offset){
  if(!outlines.has(offset))outlines.set(offset,samplePath(butterfly(scale,offset)))
  return outlines.get(offset)
 }
 function fitting(jointDepth,widePad=false){
  const id=jointDepth+(widePad?'W':'N')
  if(!profilesByDepth.has(id))profilesByDepth.set(id,hardware({...d,resolvedKey:joint.id,jointDepth,widePad,rimDown:!!parts[0]?.face},joint.integrated,scale,outline))
  return profilesByDepth.get(id)
 }
 const tiles=parts.map(t=>{
  const A=area(t.points),H=(t.face?.low??t.h)-skin,cavity=inset(t,A,skin)
  // Sculpted cells can reduce or omit the requested bevel to suit
  // the nozzle. Only the printed bevel belongs in the sparse core.
  const bevel=t.face?.bevel
  const fraction=2*(bevel?.width??(d.bevel_enabled?d.bevel_width:0))/t.flat
  const loss=fraction?A*(bevel?.height??d.bevel_height)*fraction*(1-fraction/3):0
  const marks=d.numbers?markRects(t).reduce((v,[,,w,h])=>v+w*h,0):0
  let full=A*t.h-cavity*H-loss-.6*marks
  let extra=0
  if(t.face){
   // Exact exterior volume. Estimate the fraction of the cavity filled
   // by parallel ribs and 45-degree shoulders before overlap with pads.
   const {bay,count,slope,web}=vault(t,d)
   const ledge=t.printMark?.ledge
   const webs=((count-1)*web*H+count*slope*slope)/Math.max(.001,count*bay+(count-1)*web)
   extra=reliefVolume(t,d)-(A*(H+skin)-loss)
   full+=extra-A*(t.h-t.face.low)+cavity*webs+(ledge?ledge[2]*ledge[3]*ledgeThickness/2:0)
  }
  const fittings=profiles.map(()=>0)
  for(const [k,s] of t.sides.entries()){
   const tab=t.tabs?.includes(s)
   const hw=fitting(t.seamDepths?.[k]??joint.depth,!tab&&t.widePad)
   full+=tab?hw.tab:hw.pad(H)-(t.face?socketRise(joint.id/16)*hw.cut*.82:0)
   for(let i=0;i<hw.core.length;i++)fittings[i]+=hw.core[i](H,tab)
  }
  const values=profiles.map(({loops,bottom,top,infill},i)=>{
   const w=perimeterWidth(loops),inside=inset(t,A,w)
   // Only the middle of the face and the center of thick walls can
   // receive sparse infill. The hollow cavity never consumes filament.
   const face=positive(skin-bottom-top)
   const walls=positive(inside-inset(t,A,skin-w))
   const core=inside*face+extra*inside/A-marks*Math.min(face,.6)+positive(inside-cavity)*top+
    walls*positive(H-top)+fittings[i]
   return full-(1-infill)*Math.min(full,positive(core))
  })
  return {full,values}
 })
 return {tiles,key:joint.integrated?null:fitting(joint.depth).key}
}

export function previewFilament(d,data,bins){
 const {tiles,key}=previewSamples(d,data)
 return filamentPlan(bins,tiles,key).map(plan=>({...plan,quick:true}))
}
