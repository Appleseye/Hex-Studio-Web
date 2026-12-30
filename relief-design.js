import {validate,resolve,connectionGroups} from './model.js'
import {inspectDesign} from './checks.js'
import {reliefTile} from './voronoi.js'
import {freeField,freeRelief,painted} from './free-field.js'
import {resampleSubject as resample,printSubject} from './subject-cutout.js'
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
// Use the same signed brush levels as Draw. Paint across a clean footprint
// so Clear all recovers its original silhouette, including the basin opening.
let presets
export function adaptiveStudies(){
 presets??=makeStudies()
 return structuredClone(presets)
}

function makeStudies(){
 const ridge=u=>.76*Math.sin(u)+.23*Math.sin(2.1*u+1)
 const crest=(u,v)=>[.8*u-.6*v,.6*u+.8*v]
 const orbit=(a,r)=>[r*Math.cos(a)-.35,r*Math.sin(a)+.2]
 const wave=(u,v)=>[.92*u-.39*v,.39*u+.92*v]
 const path=(a,b,fn)=>Array.from({length:49},(_,i)=>fn(a+(b-a)*i/48))
 function study(name,palette,width,maximum,seed,regularity,inside,strokes){
  const original=freeRelief(name,100,seed,regularity)
  const grid=freeField(original),tiles=[]
  grid.nearby(0,0,7,7,t=>{
   if(inside(...grid.position(t)))tiles.push(t)
  })
  let relief=original
  for(const [level,radius,points] of strokes){
   relief=painted(relief,points,{mode:level>0?'more':'less',strength:Math.abs(level),radius})
  }
  const base=reliefDesign([],[],{name,palette,width,maximum,relief:original,tiles})
  return validate(resample(base,relief).doc)
 }
 return [
  study('Ridge','Glacier',63.5,127,381,78,(x,y)=>{
   const u=.8*x+.6*y,v=.8*y-.6*x
   return (u/5.5)**2+((v-.55*ridge(u))/2.05)**2<1
  },[
   [-3,.95,path(-3.9,3.4,u=>crest(u,ridge(u)-1.65))],
   [3,.84,path(-4.4,4.2,u=>crest(u,ridge(u)))],
   [2,.55,path(-3.6,3.4,u=>crest(u,ridge(u)))],
   [1,.84,[crest(-2.4,ridge(-2.4)),crest(1.6,ridge(1.6))]]
  ]),
  study('Basin','Lagoon',63.5,101.6,529,90,(x,y)=>{
   const r=Math.hypot(x+.35,y-.2),a=Math.atan2(y-.2,x+.35)
   return r>1.35&&r<4.15+.48*Math.cos(3*a+.7)
  },[
   [-3,.85,path(0,2*Math.PI,a=>orbit(a,4.05))],
   [3,.92,path(0,2*Math.PI,a=>orbit(a,2.6))],
   [2,.55,path(-1,3.8,a=>orbit(a,2.6+.3*Math.sin(a*2)))],
   [1,.74,path(.3,1.8,a=>orbit(a,2.6))]
  ]),
  study('Dunes','Marigold',63.5,88.9,237,68,(x,y)=>{
   const u=.92*x+.39*y,v=.92*y-.39*x
   return ((u+.6*Math.sin(.6*v))/4.7)**4+(v/3.1)**4<1
  },[
   ...[-1.65,1.65].map(u=>[-3,.85,path(-3,3,v=>wave(u-.8*Math.sin(.6*v),v))]),
   ...[-3.3,0,3.3].map(u=>[5,.55,path(-2.7,2.7,v=>wave(u-.8*Math.sin(.6*v),v))]),
   [1,.55,path(-2.1,2.1,v=>wave(-.8*Math.sin(.6*v),v))]
  ])
 ]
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
 let next={...d,...shape}
 if(d.omitted){
  next=printSubject(next).doc
  if(!next)return
 }
 if(previous?.groups===1){
  const check=inspectDesign(next,resolve(next))
  if(check.groups!==1||!previous.issues.length&&check.issues.length)return
 }
 return next
}

// Keep one undo record for the whole pass. Try the requested strength,
// then lower ones. If even one step fails, recover the parts of a stroke
// which fit. All trials reproject from the same original footprint.
export function densityStroke(d,points,brush,guard=true,prior){
 const protect=guard&&deepPrint(d)&&brush.mode==='more'&&d.tiles.length
 let limit,groups=prior?.groups
 function trial(next){
  const {doc,error}=resample(d,next)
  if(error){limit=error;return}
  if(protect&&doc!==d){
   const data=resolve(doc),problem=data.joint.problem
   groups??=connectionGroups(resolve(d))
   if(problem||connectionGroups(data)>groups){
    const part=problem?.field==='r-minimum'?'height':problem?'walls':
     data.joint.id===8&&d.integrated!==false?'tabs':'keys'
    limit='Print limit · '+(part==='height'?'Raise the low tiles':'Increase seed spacing for '+part)
    return
   }
  }
  return doc
 }
 for(let strength=brush.strength??1;strength>0;strength--){
  const feedback={}
  const next=painted(d.relief,points,{...brush,strength},feedback)
  const doc=trial(next)
  if(doc)return {doc,feedback,limit}
  if(brush.mode!=='more')break
  if(strength===1&&protect&&feedback.hits>1&&limit.startsWith('Print limit')){
   const partial=fitStroke(d,next,trial)
   return {doc:partial,limit}
  }
 }
 return {doc:d,limit}
}

// Marks are stored by address, which is unrelated to their positions.
// Subdivide spatially so a dense patch doesn't veto a whole swath. Bound
// the work on large designs. Tile IDs are checked separately at export.
function fitStroke(d,next,trial){
 const grid=freeField(d.relief),before=new Map(),changes=[]
 for(const m of d.relief.paint)before.set(m[0]+','+m[1],m)
 for(const m of next.paint){
  const key=m[0]+','+m[1]
  if(before.get(key)!==m)changes.push({key,m})
  before.delete(key)
 }
 for(const [key] of before)changes.push({key})
 if(changes.length<2)return d
 for(const c of changes){
  const [q,r]=c.key.split(',').map(Number)
  c.xy=grid.fixed({q,r})
 }
 let accepted=d
 const queue=[changes]
 let budget=Math.max(2,Math.min(14,Math.floor(1200/d.tiles.length)))
 while(queue.length&&budget>0){
  const items=queue.shift()
  const span=i=>Math.max(...items.map(c=>c.xy[i]))-Math.min(...items.map(c=>c.xy[i]))
  const axis=span(0)>span(1)?0:1
  items.sort((a,b)=>a.xy[axis]-b.xy[axis])
  const mid=items.length>>1
  for(const batch of [items.slice(0,mid),items.slice(mid)]){
   if(budget--<=0)break
   const map=new Map(accepted.relief.paint.map(m=>[m[0]+','+m[1],m]))
   for(const {key,m} of batch)if(m)map.set(key,m);else map.delete(key)
   const paint=[...map.values()].sort(([q,r],[a,b])=>r-b||q-a)
   const doc=trial({...d.relief,paint})
   if(doc)accepted=doc
   else if(batch.length>1)queue.push(batch)
  }
 }
 return accepted
}
