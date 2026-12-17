import {capSize,lid,bevelWidths,wallSet,panelID,markRects} from './fabrication.js'

export const isCNC=d=>d.method==='cnc'&&d.solidMode!=='manual'||(d.method==='panel'&&d.sheetMode==='cnc')
const deg=180/Math.PI
const edge=(path,i)=>[path[i],path[(i+1)%path.length]]
// Measure perpendicular to each long point line. A scaled Voronoi face can
// have a different run on every edge even though the bevel drop is constant.
export function edgeSpecs(d,t,walls=wallSet(t,d)){
 const result=[]
 const bevel=lid(d)==='overlay'&&d.bevel_enabled&&d.bevel_width?bevelWidths(d,t):null
 const add=(id,kind,side,depth,run,a,b)=>{
  if(run>1e-8)result.push({id,kind,side,depth,run,angle:Math.atan2(run,depth)*deg,a,b})
 }
 walls.forEach((s,i)=>{
  const w=s.length,h=s.h,stock=d.thickness,id=panelID(t.i+1,i+1)
  add(id,'left','B',stock,s.profile[3][0],[0,0],[0,h])
  add(id,'right','B',stock,w-s.profile[2][0],[w,0],[w,h])
  if(lid(d)==='miter')add(id,'top','B',stock,stock,[0,h],[w,h])
  const [p,q]=edge(t.points,i),name='C'+(t.i+1),kind='edge-'+(i+1)
  if(lid(d)==='miter')add(name,kind,'B',capSize(d),stock,p,q)
  if(bevel)add(name,kind,'A',d.bevel_height,bevel[i],p,q)
 })
 return result
}

// Use the same edge grouping for the machining plan and for the ID cutter.
// This is a job-wide decision. A tile must never choose a bit in isolation.
const commonV=[30,45,60,90,120]
export function slopePlan(d,parts,edges){
 const groups=new Map()
 function add(job,run,depth){
  if(run<=1e-8)return
  const angle=2*Math.atan2(run,depth)*180/Math.PI
  // Do not round a near match into a different cutting angle.
  const included=commonV.find(a=>Math.abs(a-angle)<1e-5)
  if(!groups.has(included))groups.set(included,{jobs:new Set(),depth:0,run:0})
  const g=groups.get(included)
  g.jobs.add(job)
  g.depth=Math.max(g.depth,depth)
  g.run=Math.max(g.run,run)
 }
 if(d.method==='panel'){
  for(const e of edges??parts.flatMap(t=>edgeSpecs(d,t))){
   const job=e.side==='A'?'Cap bevels':e.kind==='top'?'Wall tops':e.kind.startsWith('edge-')?'Cap miters':'Wall ends'
   add(job,e.run,e.depth)
  }
 }else if(d.bevel_enabled&&d.bevel_width){
  for(const t of parts)for(const run of bevelWidths(d,t))add('Top bevels',run,d.bevel_height)
 }
 const variable=d.layout==='voronoi'||parts.some(t=>!!t.joints)
 const surface=groups.size>0&&(groups.has(undefined)||groups.size>2||variable)
 return {groups,surface}
}

// Included angle and point depth from the marked face in millimeters. Keep
// the stroke within the existing 0.6 mm orientation bar and depth allowance.
// Prefer the narrower common engraver over a broad, shallow chamfer.
const cuts=[[60,.5],[90,.3],[45,.6],[30,.6],[120,.17]]
export function engravingProfile(d,parts){
 if(!isCNC(d)||!d.numbers||!parts.length)return null
 let match
 // Invalid stock is still previewable. Leave the blocking wall checks to
 // inspectDesign, which can identify all affected tiles in one pass.
 try{
  const {groups,surface}=slopePlan(d,parts)
  match=!surface&&cuts.find(([angle])=>groups.has(angle))
 }catch(error){
  if(!['low','short','marks','bevel'].includes(error.code))throw error
 }
 const [angle,depth]=match||cuts[0]
 return {angle,depth,radius:depth*Math.tan(angle*Math.PI/360)}
}

// Each stroke is one independent pass with a pointed cutter. Inset endpoints
// from the segment corners so the swept cones don't intersect at junctions.
export function engraving(d,t){
 if(!d.numbers||!isCNC(d))return null
 const profile=t.engraving
 if(!profile)throw Error('Resolve the CNC design before engraving tile IDs.')
 const strokes=markRects(t).map(([x,y,w,h],i)=>{
  // Adjacent segments end 0.48 mm short of their projected junction.
  // Their closest tips are sqrt(2) * 0.48 apart for a 0.6 mm max width.
  const dx=i===0?1.7:w>h?2-.48:0,dy=h>w?1.75-.48:0
  return [[x-dx,y-dy],[x+dx,y+dy]]
 })
 return {...profile,strokes}
}
export const idLayer=({angle,depth})=>'ID_CENTER_'+angle+'DEG_'+depth+'MM'
