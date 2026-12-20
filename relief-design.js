import {validate,resolve} from './model.js'
import {inspectDesign} from './checks.js'
import {reliefTile} from './voronoi.js'
import {freeField,freeRelief,inRange,painted,resample} from './free-field.js'
import {deepPrint} from './joints.js'
import {makeSites,cellsFor,sampleRelief,terrains} from './relief-field.js'

// Store the measured field as data so a saved project survives changes to the
// sampler. Tile overrides and edits stay independent of the original heights.
export function reliefDesign(sites,heights,{
 name='Terrain',width=35.56,minimum=12.7,maximum=88.9,palette='Patina',source,bias,
 relief={sites:sites.map(p=>[...p]),heights:[...heights],...(source&&{source,bias})},
 tiles=sites.map((_,i)=>reliefTile(i))
}={}){
 return validate({
  schema_version:2,layout:'voronoi',name,pattern:'Terrain',palette,
  relief,tiles,width,minimum,maximum,
  step:0,angle:25,phase:0,wavelength:310,crown_q:0,crown_r:0,
  bevel_enabled:true,bevel_width:.45,bevel_height:.6,fluted:false,numbers:true,
  method:'print',printJoint:'deep',integrated:true,bed_x:220,bed_y:220,bed_z:250
 })
}

// Keep a bounded set of slider stops, including recently randomized fields.
// The editor always opens the stored polygons before any resampling.
const fields=new Map()
export function adaptiveField(source,bias,seed){
 const key=[source,bias,seed].join(':')
 if(!fields.has(key)){
  const sites=makeSites(bias/100,terrains[source],seed)
  const {heights}=sampleRelief(cellsFor(sites),terrains[source])
  if(fields.size>=44)fields.delete(fields.keys().next().value)
  fields.set(key,{sites,heights,source,bias,...(seed!==undefined&&{seed})})
 }
 return structuredClone(fields.get(key))
}
export function adaptiveStudies(){
 // Presets select cells once. Reshaping the grid must never reapply a mask
 // over a user's drawing. The full comparison remains a separate example.
 const studies={
  Ridge:['Patina',(x,y)=>{
   const u=.8*x+.6*y,v=.8*y-.6*x
   return Math.abs(v-.05*Math.sin(10*u))<.16&&Math.abs(u)<.45
  }],
  Basin:['Moonstone',(x,y)=>{
   const r=Math.hypot(x+.035,y-.02)
   return r<.34&&r>.135
  }],
  Dunes:['Clay',(x,y)=>(x/.42)**2+((y+.1*Math.sin(x*9))/.23)**2<1]
 }
 return Object.keys(terrains).map(name=>{
  const [palette,inside]=studies[name]
  const relief=freeRelief(name),grid=freeField(relief),tiles=[]
  grid.nearby(0,0,6,6,t=>{
   const [x,y]=grid.position(t)
   if(inside(x/10,y/10))tiles.push(t)
  })
  return reliefDesign([],[],{name,palette,width:38.1,relief,tiles})
 })
}

// Original comparison files contain the samples but no slider position.
// Only recognize an exact match. Never substitute a new field on import.
const recovered=new WeakMap()
export function spacingOf(relief){
 if(relief.source)return relief
 if(!recovered.has(relief)){
  let match=null
  for(const bias of [100,0,90,80,70,60,50,40,30,20,10]){
   const field=adaptiveField('Ridge',bias)
   if(field.sites.every(([x,y],i)=>x===relief.sites[i][0]&&y===relief.sites[i][1]&&field.heights[i]===relief.heights[i])){
    match={source:'Ridge',bias}
    break
   }
  }
  recovered.set(relief,match)
 }
 return recovered.get(relief)
}

// The user's tile addresses, overrides and scale survive a shuffle.
// Avoid breaking a connected layout just to offer a different variation.
export function randomCells(d,previous,seed){
 const map=d.relief&&spacingOf(d.relief)
 if(d.relief&&!map)return
 const shape=d.relief?.field?{relief:{...d.relief,seed}}:
  map?{relief:adaptiveField(map.source,map.bias,seed)}:{seed,irregularity:d.irregularity===0?75:d.irregularity}
 if(shape.relief?.field)delete shape.relief.base
 const next={...d,...shape}
 if(previous?.groups===1){
  const check=inspectDesign(next,resolve(next))
  if(check.groups!==1||!previous.issues.length&&check.issues.length)return
 }
 return next
}

// Use the production checks, never a nozzle-size guess. A fast stroke is
// one undoable edit, even if only part of the requested increase fits.
// A work in progress can already have multiple independent islands.
export function densityStroke(d,points,brush,guard=true,prior){
 let limit
 const protect=guard&&deepPrint(d)&&brush.mode==='more'&&d.tiles.length
 for(let strength=brush.strength??1;strength>0;strength--){
  const feedback={}
  const next=painted(d.relief,points,{...brush,strength},feedback)
  const {doc,error}=resample(d,next)
  if(error){
   limit=error
   if(brush.mode!=='more')break
   continue
  }
  if(protect&&doc!==d){
   const data=resolve(doc),report=inspectDesign(doc,data)
   prior??=inspectDesign(d,resolve(d))
   const problem=data.joint.problem
   let reason
   if(problem)reason=problem.field==='r-minimum'?'Raise the low tiles':'Increase seed spacing for the walls'
   else if(report.groups>prior.groups)reason='Increase seed spacing for joints'
   else if(report.conflicts.length>prior.conflicts.length)reason='Enlarge tiles or turn off tile IDs'
   if(reason){
    limit='Print limit · '+reason
    continue
   }
  }
  return {doc,feedback,limit}
 }
 return {doc:d,limit}
}
