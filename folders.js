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
