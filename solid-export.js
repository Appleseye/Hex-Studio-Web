import {zipSync,strToU8} from 'fflate'
import {binary} from './cad.js'
import {plateSTL} from './plates.js'
import {solidGuide,solidPaper,solidTemplates,solidStencils} from './solid-guide.js'
import {buildSolid} from './solid-form.js'
import {solidName,solidSettings,partID} from './solid-project.js'
import {solidPlan,solidSchedule,crownSchedule} from './solid-plan.js'
import {solidFixtures} from './solid-fixtures.js'
import {braceInfo,solidBraces} from './solid-braces.js'
import {solidTrial} from './solid-trial.js'

const zip=files=>zipSync(files,{level:5})
const numbered=n=>String(n).padStart(2,'0')
// Recompute from the validated document in the worker. Never trust plate
// locations, bevels or face counts from an imported design.
export async function solidExport(source,inch,action){
 const d=solidSettings(source),model=buildSolid(d)
 const {issue,printerName,plates}=solidPlan(d,model,inch)
 const stem=solidName(d)+'-'+(d.method==='wood'?'wood':'print')
 const options={inch,method:d.method,plates,printerName,colors:d.colors,palette:d.palette,crownColor:d.crownColor,byColor:d.byColor,name:d.name}
 function tests(){
  const files=solidFixtures(model,d,inch)
  for(const [key,value] of Object.entries(solidBraces(model,d,inch)))files['Support the shell/'+key]=value
  return files
 }
 if(action==='test'){
  const files=tests()
  if(!issue&&d.method==='print')for(const [key,value] of Object.entries(solidTrial(model,d,inch,plates)))files['Try one panel/'+key]=value
  return {name:stem+'-test.zip',file:zip(files)}
 }
 if(issue)throw Error(issue)
 const guide=solidGuide(model,{...options,braces:braceInfo(model,d)})
 if(action==='guide')return {name:stem+'-guide.pdf',file:guide}
 if(action!=='kit')throw Error('Choose a guide, a joint test or a complete kit.')
 const files={
  '00 - Build guide.pdf':guide,
  '03 - Reference/Edges.csv':strToU8(solidSchedule(model,plates,inch)),
  '90 - Edit in Studio/design.hex.json':strToU8(JSON.stringify(d,null,2))
 }
 if(d.method==='wood'){
  files['01 - Trace panels/Patterns - '+(inch?'Letter':'A4')+'.pdf']=solidPaper(model,options)
  for(const [file,svg] of Object.entries(solidTemplates(model,options)))files['01 - Trace panels/'+file]=strToU8(svg)
 }else{
  const stls=model.parts.map(f=>binary(f.flat))
  for(const [file,svg] of Object.entries(solidStencils(model,options)))files['03 - Reference/Crown patterns/'+file]=strToU8(svg)
  if(model.crowns.length)files['03 - Reference/Crowns.csv']=strToU8(crownSchedule(model,plates))
  plates.forEach((plate,i)=>{
   files['01 - Print plates/Plate '+numbered(i+1)+'.stl']=plateSTL(plate,stls,null,d)
  })
  for(const [i,f] of model.parts.entries())files['03 - Reference/Single replacements/'+partID(f)+'.stl']=stls[i]
 }
 for(const [file,bytes] of Object.entries(tests()))files['02 - Test the joint/'+file]=bytes
 return {name:stem+'.zip',file:zip(files)}
}
