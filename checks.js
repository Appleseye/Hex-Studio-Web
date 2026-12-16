import {markingConflicts,connectionGroups} from './model.js'
import {bevelConflict,fitFork,wallSet,openBack,checkSupports} from './fabrication.js'

// The editor and the worker run this independently on their own design snapshot.
// Incomplete layouts can still be previewed. A joint coupon needs no engraving.
export function inspectDesign(d,data,{coupon=false}={}){
 const {parts,edges,joint,buildIssue,buildField}=data
 const fit=fitFork(joint?{...d,resolvedKey:joint.id}:d,parts,edges)
 const groups=connectionGroups(data)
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
 return {groups,layoutError,fit,panel,issues,conflicts,badBevel:bevelConflict(d)}
}

export function checkPlacement(plan,plates){
 if(plan?.oversize.length)return {code:'stock',field:!plan.limits.lumber?'r-width':plan.neededWidth>plan.limits.H?'boardWidth':'boardLength',message:'Oversize blanks '+plan.oversize.join(', ')}
 if(plates?.large.length)return {code:'printer',field:'machine',message:'Tile '+plates.large[0].id+' exceeds the usable bed or build height.'}
}
