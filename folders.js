// Keep the offline HTML gallery next to its SVG directory.
export function kitPath(path,prefix,method,cnc){
 const panel=method==='panel',print=!panel&&method!=='cnc'
 const split=path.lastIndexOf('/')+1,name=prefix+path.slice(split)
 if(path==='BUILD.txt'||path==='PRINT.txt')return '00 - Start here - '+name
 if(path==='design.hex.json')return '90 - Edit in Studio/'+name
 if(path==='Workshop summary.txt'||path==='Build guide.pdf'||path==='Drawing set.pdf'||path==='underside.svg')return '01 - Plan and assemble/'+name
 if(path==='Templates - Letter.pdf'||path==='Pattern index.csv')return (panel?'03':'02')+' - Paper templates/'+name
 if(cnc&&panel&&path.startsWith('finish/'))return '04 - CAM/finish/'+name
 if(path.endsWith('.csv')&&!['tiles.csv','parts.csv'].includes(path))return (panel?'02 - Cut lists/':'01 - Plan and assemble/')+name
 if(print&&path.endsWith('.stl'))return (path.startsWith('plates/')?'02 - Print plates/':'03 - Individual parts/')+name
 if(cnc&&/\.(step|dxf)$/.test(path))return (panel?'04':'02')+' - CAM/'+path.slice(0,split)+name
 return '99 - Reference/'+path.slice(0,split)+name
}
