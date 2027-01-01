import {packConvexOutlines} from './plates.js'
import {printBed} from './printer-bed.js'
import {solidColor} from './solid-colors.js'
import {crownFit} from './solid-form.js'
import {faceID,partID,solidMeasure} from './solid-project.js'

const number=n=>+n.toFixed(4)
export const turn=(p,t)=>[p[0]*t.c-p[1]*t.s+t.x,p[0]*t.s+p[1]*t.c+t.y]
export const panelShape=n=>({3:'triangle',4:'quadrilateral',5:'pentagon',6:'hexagon',8:'octagon',10:'decagon'})[n]??n+'-gon'
export const bevelRange=model=>{
 const angles=[...new Set(model.edges.map(e=>+e.bevel.toFixed(2)))].sort((a,b)=>a-b)
 return angles.map(x=>x+'°').join(' / ')
}
export function faceEdges(model,face){
 return face.edgeIds.map((id,i)=>{
  const a=face.outline[i],b=face.outline[(i+1)%face.outline.length]
  return {...model.edges[id-1],neighbor:face.neighbors[i],cut:face.cutLengths?.[i]??Math.hypot(a[0]-b[0],a[1]-b[1])}
 })
}
export function groupsOf(model){
 const groups=new Map()
 for(const face of model.faces){
  if(!groups.has(face.group))groups.set(face.group,{face,count:0})
  groups.get(face.group).count++
 }
 return [...groups.values()].sort((a,b)=>a.face.group.localeCompare(b.face.group))
}
export function plateBounds(items,model){
 const p=items.flatMap(i=>{
  const f=(model.parts??model.faces)[i.id-1]
  return (f.cutOutline??f.outline).map(v=>turn(v,i))
 })
 const [x,y]=[0,1].map(i=>p.map(q=>q[i]))
 return {left:Math.min(...x),bottom:Math.min(...y),right:Math.max(...x),top:Math.max(...y)}
}
// The slicer centers the combined STL by its occupied bounds. Show that
// same centered placement on the map and in the printed guide.
function centerPlate({items},{x:width,y:height},model,color){
 const {left,bottom,right,top}=plateBounds(items,model)
 const dx=(width-left-right)/2,dy=(height-bottom-top)/2
 return {width,height,color,items:items.map(t=>({...t,x:t.x+dx,y:t.y+dy,angle:Math.atan2(t.s,t.c)*180/Math.PI}))}
}
export function solidPlan(d,model,inch){
 const printerName=d.printer?.name??'Custom bed'
 const bed=printBed(d),plates=[]
 const checks={plates,bed,printerName,issue:'',notice:''}
 const corner=model.faces.find(f=>f.cornerCuts?.length)
 if(d.method==='wood'){
  if(model.crowns?.length)checks.issue='Crowns are printable parts. Choose 3D print, or clear crowns for wood templates.'
  else if(corner)checks.issue=faceID(corner.id)+' needs extra corner cuts. Choose 3D print or a shape with simple bevels.'
  else if(d.gap)checks.issue='For wood, set the seam gap to zero so the miters meet.'
  else if(model.edges.some(e=>e.bevel>45.0001))checks.notice='A bevel exceeds 45° off square. Check the fixture and tool range on a scrap joint.'
  return checks
 }
 if(Math.min(bed.x,bed.y)<1){
  checks.issue='Reduce the margin or choose a larger plate.'
  return checks
 }
 // Preview colors are optional manufacturing boundaries. By default
 // a single material can share one plate even with a painted preview.
 const batches=new Map(),parts=model.parts??model.faces
 for(const [i,f] of parts.entries()){
  const caps=i>=model.faces.length
  const color=d.byColor?(caps?d.crownColor:solidColor(f,d.palette,d.colors)):null
  const key=(caps?'c':'f')+color
  if(!batches.has(key))batches.set(key,{color,caps,shapes:[]})
  batches.get(key).shapes.push({id:i+1,h:caps?f.height:d.thickness,points:f.outline})
 }
 for(const {color,caps,shapes} of batches.values()){
  const {bins,large}=packConvexOutlines(d,shapes)
  if(large.length){
   const id=large[0].id
   checks.issue=partID(parts[id-1])+' exceeds the usable '+[bed.x,bed.y,bed.z].map(v=>solidMeasure(v,inch)).join(' × ')+' build volume. Reduce the size or choose a larger printer.'
   checks.blocked=id
   plates.length=0
   break
  }
  for(const bin of bins)plates.push({...centerPlate(bin,bed,model,color),caps})
 }
 const tiny=model.crowns?.find(p=>p.baseWidth<2||p.tipWidth<.8)
 if(tiny&&!checks.issue)checks.issue=partID(tiny)+' is too narrow for this kit. Increase the base width or shell diameter.'
 checks.notice=[d.gap?'Clearance separates the faces. Use an external fixture and a gap-filling joint, or set the gap to zero for direct contact.':'',crownFit(model)].filter(Boolean).join(' ')
 return checks
}

// Each row is an actual cut edge. Keep numeric values in the chosen units,
// use stable face/edge IDs, and preserve full precision in the STL.
export function solidSchedule(model,plates,inch){
 const unit=inch?'in':'mm'
 const value=v=>number(inch?v/25.4:v)
 const index=new Map(plates.flatMap((p,i)=>p.items.map(t=>[t.id,i+1])))
 const rows=[['Step','Face','Pattern',...(plates.length?['Plate']:[]),'Side','Edge','Neighbor','Length ('+unit+')','Bevel off square (deg)','Inside angle (deg)','Stock ('+unit+')']]
 model.order.forEach((id,i)=>{
  const f=model.faces[id-1]
  faceEdges(model,f).forEach((e,j)=>rows.push([i+1,faceID(id),f.group,...(plates.length?[index.get(id)]:[]),j+1,'E'+e.id,faceID(e.neighbor),
   value(e.cut),number(e.bevel),number(e.dihedral),value(model.thickness)]))
 })
 return rows.map(r=>r.join(',')).join('\r\n')+'\r\n'
}
export function crownSchedule(model,plates){
 const rows=[['Crown','Mount on','Plate','Height (mm)','Base inner width (mm)','Tip inner width (mm)','Steps','Twist (deg)']]
 for(const [i,c] of model.crowns.entries()){
  const plate=plates.findIndex(p=>p.items.some(t=>t.id===model.faces.length+1+i))+1
  rows.push([partID(c),faceID(c.id),plate,number(c.height),number(c.baseWidth),number(c.tipWidth),c.effectiveSteps,number(c.effectiveTwist)])
 }
 return rows.map(r=>r.join(',')).join('\r\n')+'\r\n'
}
