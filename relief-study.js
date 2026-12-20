import {makeSites,cellsFor,sampleRelief} from './relief-field.js'
import {reliefDesign} from './relief-design.js'
import {connectedSets,resolve} from './model.js'
import {inspectDesign} from './checks.js'
import {minimumSeam} from './voronoi.js'

// Both versions sample the same terrain. Changing print size only changes
// the physical scale and which seams the studio's joint planner can use.
export function studyField(strength){
 const sites=makeSites(strength),cells=cellsFor(sites)
 return {sites,cells,bias:Math.round(strength*100),...sampleRelief(cells)}
}
export function studyModel(field,footprint,adaptive){
 const {sites,cells,heights,rms}=field
 const doc=reliefDesign(sites,heights,{
  name:adaptive?'Ridge · Adaptive':'Ridge · Uniform',width:footprint/10,
  minimum:12.7,maximum:88.9,palette:'Patina',source:'Ridge',bias:field.bias
 })
 const data=resolve(doc),check=inspectDesign(doc,data)
 const limit=minimumSeam(data.joint.id===8)
 const seams=[]
 cells.forEach(({points,neighbors},i)=>neighbors.forEach((j,s)=>{
  if(j<=i)return
  const a=points[s],b=points[(s+1)%points.length]
  const short=Math.hypot(b[0]-a[0],b[1]-a[1])*footprint<limit
  seams.push({a,b,short,linked:data.parts[i].sides.includes(s)})
 }))
 const groups=connectedSets(data).sort((a,b)=>b.length-a.length)
 const detached=new Set(groups.slice(1).flat())
 return {doc,data,check,cells,footprint,seams,detached,error:rms*(doc.maximum-doc.minimum)}
}

// Intersect the actual tile edges. Interpolating heights between seeds
// would invent slopes that the printed tile tops don't have.
export function section(model,y){
 const spans=[]
 model.cells.forEach(({points},i)=>{
  const hits=[]
  points.forEach(([a,b],k)=>{
   const [c,d]=points[(k+1)%points.length]
   if((b>y)!==(d>y))hits.push(a+(c-a)*(y-b)/(d-b))
  })
  if(hits.length===2)spans.push({i,left:Math.min(...hits),right:Math.max(...hits),z:model.data.parts[i].h})
 })
 return spans.sort((a,b)=>a.left-b.left)
}
