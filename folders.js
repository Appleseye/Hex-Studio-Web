import {isCNC} from './cam.js'
import {uKey} from './fabrication.js'

// This is the shared contract for the editor and archive writer. The legacy
// method code "cnc" identifies solid stock. The cutting process is separate.
export function kitPlan(d,{parts,edges},{references=false,aids=false}={}){
 const panel=d.method==='panel',solid=d.method==='cnc',print=!panel&&!solid
 const cnc=isCNC(d),production=panel&&cnc,manual=solid&&!cnc
 const placements=panel&&!cnc&&edges.length>0&&(!uKey(d)||!!parts[0].joints)
 const detail=manual||placements||panel&&!cnc&&!!parts[0]?.joints
 const options={detail,placements,mixed:!!(d.uCount&&d.flatCount)}
 const path=(file,prefix)=>kitPath(file,prefix,d.method,cnc,options)
 const keep=name=>references||!(name.startsWith('99 - ')||name.startsWith('02 - Replacement parts/'))
 const required=['Build guide.pdf','design.hex.json']
 if(detail)required.push('Drawing set.pdf')
 if(manual||panel&&!cnc)required.push('Templates - Letter.pdf')
 if(panel&&!cnc)required.push('cuts.csv')
 if(placements)required.push('seats.csv')
 if(options.mixed)required.push('key-schedule.csv')
 if(production)required.push('finish/setups.csv','finish/part-positions.csv','finish/edge-operations.csv')
 const extras=production?'Add drawings, templates and individual parts':print?'Add individual STLs, drawings and data':panel?'Add DXFs and reference files':cnc?'Add 2D DXFs, drawings and reference files':'Add DXFs, reference models and data'
 const description=[
  'Build guide and editable design.',
  print?'Print each plate STL once. The guide includes the plate maps and PLA estimate.':
  production?'Nested STEP and DXF files with setup tables. Program toolpaths in CAM.':
  panel?'Cut list and full-size Letter patterns.':cnc?'STEP models with setup notes. Program toolpaths in CAM.':'Full-size Letter patterns.',
  detail?'Includes dimensioned drawings.':'',
  panel&&aids?'Includes printable shop aids.':'',
  references?'Extra reference files included.':''
 ].filter(Boolean).join(' ')
 const button='Download '+(print?'STL':panel?'panel':cnc?'CNC':'solid stock')+' kit'
 function verify(files){
  for(const name of required)if(!files[name]?.length)throw Error('Missing kit file '+name)
  const paths=Object.keys(files)
  const requireType=(prefix,ext)=>{
   if(!paths.some(name=>name.startsWith(prefix)&&name.endsWith(ext)))throw Error('Missing '+ext+' in '+prefix)
  }
  if(print)requireType('plates/','.stl')
  if(solid&&cnc)requireType('step/','.step')
  if(production){requireType('finish/sheet-','.step');requireType('finish/sheet-','.dxf')}
 }
 return {form:panel?'panel':solid?'solid':'print',cnc,production,manual,profiles:references||cnc,
  lean:!references&&!detail,path,keep,verify,required,description,extras,button}
}

// Keep the offline HTML gallery next to its SVG directory.
export function kitPath(path,prefix,method,cnc,{detail,placements,mixed}={}){
 const panel=method==='panel',print=!panel&&method!=='cnc'
 const split=path.lastIndexOf('/')+1,name=prefix+path.slice(split)
 if(path==='Build guide.pdf')return '00 - Start here - '+name
 if(path==='design.hex.json')return '90 - Edit in Studio/'+name
 if(panel&&cnc){
  const sheet=path.match(/^finish\/sheet-(\d+)-/)
  if(sheet)return '01 - CNC/Sheet '+sheet[1]+'/'+name
  if(path.startsWith('finish/')||path==='key-schedule.csv')return '01 - CNC/Setup data/'+name
  if(path.endsWith('-rim.dxf')||path==='blocks.csv')return '01 - CNC/After bonding/'+name
  // Keep the offline drawing gallery and all alternate geometry outside the job.
  return '99 - Reference/'+path.slice(0,split)+name
 }
 if(print&&path.startsWith('plates/'))return '01 - Print plates/'+name
 if(print&&path.endsWith('.stl'))return '02 - Replacement parts/'+name
 if(cnc&&path.endsWith('.step'))return '01 - CNC models/'+name
 if(path==='Templates - Letter.pdf'||detail&&path==='Drawing set.pdf')return (panel?'02 - Patterns and drawings/':'01 - Patterns and drawings/')+name
 if(panel&&(path==='cuts.csv'||path==='blocks.csv'||placements&&path==='seats.csv'||mixed&&path==='key-schedule.csv'))return '01 - Cut list/'+name
 return '99 - Reference/'+path.slice(0,split)+name
}
