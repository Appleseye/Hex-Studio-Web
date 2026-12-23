import {markingConflicts,connectedSets,connectionGroups,key,neighborOffsets,resolve} from './model.js'
import {deepPrint} from './joints.js'
import {bevelConflict,fitFork,wallSet,openBack,checkSupports} from './fabrication.js'

// Width and mean edge length scale the same layout. Only search when a
// reduction actually broke a working print, and only return a tested fit.
// Work in slider ticks so rounding a legal value never invalidates it.
export function fitPrintWidth(d,requested,tick,current){
 if(!deepPrint(d)||!d.tiles.length||requested>=d.width)return {width:requested}
 const fits=data=>!data.joint.problem&&connectionGroups(data)===1
 const target=resolve({...d,width:requested})
 if(fits(target)||!fits(current))return {width:requested,data:target}
 let low=Math.floor(requested/tick+1e-8),high=Math.ceil(d.width/tick-1e-8)
 let width=d.width,data=current
 while(high-low>1){
  const mid=Math.floor((low+high)/2),candidate=mid*tick
  const trial=resolve({...d,width:candidate})
  if(fits(trial)){width=candidate;data=trial;high=mid}
  else low=mid
 }
 const limit=target.joint.problem?.field==='r-minimum'?'Height':
  data.joint.integrated?'Tab':data.edges.length?'Key':'Wall'
 return {width,data,limit}
}

// The preview and exported parts use the same feasibility checks.
export function previewIssue(check){
 return check.issues[0]
}
export function previewPart({fit,conflicts},t){
 return deepPrint(fit)&&conflicts.includes(t.i+1)?{...fit,numbers:false}:fit
}

// The editor and the worker run this independently on their own design snapshot.
// Incomplete layouts can still be previewed. A joint coupon needs no engraving.
export function inspectDesign(d,data,{coupon=false}={}){
 const {parts,edges,joint,buildIssue,buildField}=data
 if(data.sections)return {groups:parts.length?1:0,fit:{...d,resolvedKey:8,jointDepth:6,rimDown:true},
  layoutError:parts.length?'':'Draw at least one tile.',issues:[],conflicts:[],panel:{}}
 const fit=fitFork(joint?{...d,resolvedKey:joint.id,jointDepth:joint.depth}:d,parts,edges)
 if(parts[0]?.face)fit.rimDown=true
 const sets=connectedSets(data),groups=sets.length
 const conflicts=coupon?[]:markingConflicts(d,parts)
 const panel={marks:[],low:[],short:[],blocked:[],bevel:[]}
 const issues=[]
 const report=(code,message,field,tile)=>issues.push({code,message,field,tile})
 if(buildIssue)report('dimensions',buildIssue,buildField)
 if(joint?.error)report('joint',joint.error,joint.problem?.field??'keySize',joint.problem?.tile)
 if(conflicts.length&&!deepPrint(d))report('numbers','No space for underside numbers on tiles '+conflicts.join(', ')+'. Disable numbers or enlarge the tiles.','numbers')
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
 if(conflicts.length)return {field:'numbers',fix:'Review tile IDs',summary:conflicts.length+' tile ID'+(conflicts.length===1?'':'s')+' on map only',message:'Some IDs would cut into a wall or socket. Use the plate maps to label those tiles before removal.'}
}

export function checkPlacement(plan,plates){
 if(plan?.oversize.length)return {code:'stock',field:!plan.limits.lumber?'r-width':plan.neededWidth>plan.limits.H?'boardWidth':'boardLength',message:'Oversize blanks '+plan.oversize.join(', ')}
 if(plates?.large.length)return {code:'printer',field:'machine',message:'Tile '+plates.large[0].id+' exceeds the usable bed or build height.'}
}
