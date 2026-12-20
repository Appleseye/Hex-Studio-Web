import {markingConflicts,connectedSets,key,neighborOffsets} from './model.js'
import {deepPrint} from './joints.js'
import {bevelConflict,fitFork,wallSet,openBack,checkSupports} from './fabrication.js'

// The editor and the worker run this independently on their own design snapshot.
// Incomplete layouts can still be previewed. A joint coupon needs no engraving.
export function inspectDesign(d,data,{coupon=false}={}){
 const {parts,edges,joint,buildIssue,buildField}=data
 const fit=fitFork(joint?{...d,resolvedKey:joint.id}:d,parts,edges)
 const sets=connectedSets(data),groups=sets.length
 const conflicts=coupon?[]:markingConflicts(d,parts)
 const panel={marks:[],low:[],short:[],blocked:[],bevel:[]}
 const issues=[]
 const report=(code,message,field,tile)=>issues.push({code,message,field,tile})
 if(buildIssue)report('dimensions',buildIssue,buildField)
 if(joint?.error)report('joint',joint.error,joint.problem?.field??'keySize',joint.problem?.tile)
 if(conflicts.length)report('numbers','No space for underside numbers on tiles '+conflicts.join(', ')+'. Disable numbers or enlarge the tiles.','numbers')
 const fields={marks:'numbers',low:'r-minimum',short:'thickness',blocked:'join',bevel:'r-bevel_height'}
 if(d.method==='panel')for(const t of parts){
  try{
   wallSet(t,fit)
   if(openBack(fit))checkSupports(t,fit.thickness,fit)
  }catch(error){
   const code=error.code
   if(!Object.hasOwn(fields,code))throw error
   panel[code].push(t.i+1)
   report(code,error.message,fields[code],t.i+1)
  }
 }
 const layoutError=!parts.length?'Draw at least one tile before exporting.':groups>1?'Connect all tiles before exporting.':''
 const printWarning=deepPrint(d)?printFitWarning(d,data,sets,conflicts):undefined
 return {groups,layoutError,fit,panel,issues,conflicts,printWarning,badBevel:bevelConflict(d)}
}

// A missing joint is only a fit problem if two physically adjacent tiles
// end up in different groups. Short redundant edges can safely stay empty.
function printFitWarning(d,{joint,parts},sets,conflicts){
 const problem=joint?.problem
 const name=joint?.id===8&&d.integrated!==false?'tabs':'keys'
 const width=d.layout==='voronoi'?'Increase seed spacing':'Enlarge tiles'
 if(problem){
  const height=problem.field==='r-minimum'
  const fix=height?'Raise tile height':width
  const subject=parts[problem.tile-1].sides.length?name:height?'top face':'walls'
  const override=height&&parts[problem.tile-1].height!=null
  return {field:override?'r-height':problem.field,tile:problem.tile,fix,summary:'Tile '+problem.tile+' too '+(height?'low':'small')+' for '+subject,message:problem.message}
 }
 if(sets.length>1&&d.layout==='voronoi'){
  const group=new Map()
  sets.forEach((ids,g)=>{for(const i of ids)group.set(key(parts[i]),g)})
  for(const t of parts){
   const g=group.get(key(t))
   for(const offset of neighborOffsets(d,t,t)){
    if(!offset)continue
    const other=group.get(key({q:t.q+offset[0],r:t.r+offset[1]}))
    if(other===undefined||other===g)continue
    const summary='Too little room for '+name
    const advice=d.relief?.field?'Increase seed spacing or use Less dense.':'Increase seed spacing.'
    return {field:'r-width',fix:width,summary,message:'Some shared edges are too small for '+name+', leaving '+sets.length+' separate groups. '+advice}
   }
  }
 }
 if(conflicts.length)return {field:'numbers',fix:'Review tile IDs',summary:'No room for tile ID '+conflicts[0],message:'Tile '+conflicts[0]+' has no room for its ID. Enlarge the tiles or turn off underside numbers.'}
}

export function checkPlacement(plan,plates){
 if(plan?.oversize.length)return {code:'stock',field:!plan.limits.lumber?'r-width':plan.neededWidth>plan.limits.H?'boardWidth':'boardLength',message:'Oversize blanks '+plan.oversize.join(', ')}
 if(plates?.large.length)return {code:'printer',field:'machine',message:'Tile '+plates.large[0].id+' exceeds the usable bed or build height.'}
}
