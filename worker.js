import {panelID,openBack,checkSupports,panels,methods} from './fabrication.js'
import {kernel,binary,outline} from './cad.js'
import {panelSheet,drawing,assembly,views,profileDXF,bevelWidths,sheetFrame,markAngle} from './drawings.js'
import {bodyGroups} from './groups.js'
import {drawingPDF} from './pdf.js'
import {validate,resolve,meshKey} from './model.js'
import {zipSync,strToU8} from 'fflate'
const ready=kernel()
const cache=new Map()
function map(d,parts,under){
 const r=Math.max(...parts.map(t=>Math.max(...t.points.map(p=>Math.hypot(...p))))),xs=parts.map(t=>t.x),ys=parts.map(t=>t.y)
 const sign=under?1:-1
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[Math.min(...xs)-r-4,Math.min(...ys.map(y=>y*sign))-r-4,Math.max(...xs)-Math.min(...xs)+2*r+8,Math.max(...ys)-Math.min(...ys)+2*r+8].join(' ')+'">'+parts.map(t=>'<g transform="translate('+t.x+' '+sign*t.y+')"><polygon stroke="#342533" fill="#fff5eb" points="'+t.points.map(([x,y])=>[x,sign*y].join(',')).join(' ')+'"/><text text-anchor="middle" y="5" font-size="14">'+(t.i+1)+'</text></g>').join('')+'</svg>'
}
onmessage=async({data:{d,id,mode,known,stem}})=>{
 try{
  const {parts,edges}=resolve(validate(d))
  const panel=d.method==='panel',stock=panel||d.method==='cnc'
  if(panel&&d.thickness===undefined)d={...d,thickness:3}
  const open=openBack(d)
  if(open)for(const t of parts){panels(t,d.thickness,false);checkSupports(t,d.thickness)}
  const build=await ready
  const pieces=[]
  const meshes=parts.map(t=>{
   if(panel&&mode!=='preview'){
    pieces[t.i]=[]
    return build(d,t,pieces[t.i])
   }
   const key=meshKey(d,t)
   if(mode==='preview'&&known?.[t.i]===key)return null
   if(!cache.has(key)){
    if(cache.size>=255)cache.delete(cache.keys().next().value)
    const {vertProperties,triVerts}=build(d,t)
    cache.set(key,{vertProperties,triVerts,numProp:3})
   }
   return cache.get(key)
  })
  if(mode==='preview')return postMessage({mode,id,meshes})
  const files={'design.hex.json':strToU8(JSON.stringify(d,null,2)),
  'front.svg':strToU8(map(d,parts,false)),'underside.svg':strToU8(map(d,parts,true)),
  'PRINT.txt':strToU8('Rounded R1.8 keys and pockets belong together. Do not mix with earlier sharp keys. Print each numbered tile once, face down as supplied. Print '+edges.length+' copies of the butterfly key. Check fit with two adjacent tiles before printing the full set. Dimensions in mm.'),
  'tiles.csv':strToU8('tile,q,r,height_mm,neighbors\n'+parts.map(t=>[t.i+1,t.q,t.r,t.h,edges.filter(([a,b])=>a===t.i||b===t.i).map(([a,b])=>1+(a===t.i?b:a)).join(' ')].join(',')).join('\n'))}
  const groups=bodyGroups(parts)
  if(d.layout==='voronoi'&&d.bevel_enabled&&d.bevel_width){
   const rows=['tile,from_x_mm,from_y_mm,to_x_mm,to_y_mm,normal_width_mm,height_mm']
   for(const t of parts)bevelWidths(d,t).forEach((width,i)=>{
    rows.push([t.i+1,...[...t.points[i],...t.points[(i+1)%t.n],width,d.bevel_height].map(n=>+n.toFixed(5))].join(','))
   })
   files['bevels.csv']=strToU8(rows.join('\n'))
   files['PRINT.txt']=strToU8(new TextDecoder().decode(files['PRINT.txt'])+'\nVoronoi bevels vary by edge. See bevels.csv for widths perpendicular to each edge in local DXF coordinates. Section A-A measures only the marked cut.')
  }
  const sheets=[assembly(d,parts,edges.length,groups.length)]
  files['drawings/000-assembly.svg']=strToU8(sheets[0])
  const pages=['<img alt="Assembly" src="drawings/000-assembly.svg">']
  const index=['sheet,quantity,tile_id,stl,mark_clockwise_degrees']
  function sheet(name,mesh,t,copies){
   const quantity=t?(copies?.length??1):edges.length
   const {svg,dxf}=drawing(name,mesh,t?.points||outline,quantity,d,t,copies)
   files['drawings/'+name+'.svg']=strToU8(svg)
   sheets.push(svg)
   if(!t)files['profiles/'+name+'.dxf']=strToU8(dxf)
   pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
  }
  const tileName=id=>'tile-'+String(id).padStart(3,'0')
  parts.forEach((t,i)=>{
   const name=tileName(i+1)
   files[name+'.stl']=binary(meshes[i],t.h)
   const layers=views(meshes[i])
   if(panel){
    for(const {name:piece,mesh} of pieces[i]){
     files['components/'+name+'/'+piece+'.stl']=binary(mesh,t.h)
     if(open&&piece==='cap')layers.marks=views(mesh).inside
    }
   }
   files['profiles/'+name+'.dxf']=strToU8(profileDXF(t.points,layers))
  })
  for(const {part:t,copies} of groups){
   const mesh=copies.length>1&&d.numbers?build({...d,numbers:false},t):meshes[t.i]
   for(let j=0;j<copies.length;j+=7){
    const batch=copies.slice(j,j+7)
    const name=copies.length===1?tileName(t.i+1):'body-'+String(t.i+1).padStart(3,'0')+(copies.length>7?'-'+(1+j/7):'')
    sheet(name,mesh,t,copies.length>1?batch:undefined)
    for(const {id,angle} of batch)index.push([name,batch.length,id,tileName(id)+'.stl',d.numbers?markAngle(sheetFrame(t),angle):''].join(','))
   }
  }
  if(edges.length){
   const mesh=build(d)
   files['butterfly-key.stl']=binary(mesh)
   sheet('butterfly-key',mesh)
   index.push('butterfly-key,'+edges.length+',,butterfly-key.stl,')
  }
  if(stock){
   const guide=methods[d.method]+' / millimeters. Reference geometry only. Confirm material, tooling, workholding and fit on a sample. No toolpaths.\n'+
    'Tile STLs are face down. DXFs use assembled XY looking down from above. Flip Y for underside setups. STOCK is the envelope, FACE the finished top, BASE the underside boundary. Use one layer at a time.\n'+
    'Cut key pockets 6.2 mm deep from below with nominal 0.10 mm contour clearance. MARK is an optional 0.6 mm recess. Verify cutter compensation and corner radii. Make '+edges.length+' keys.\n'+
    (open?'Open back. Use STOCK for the cap. Mark the underside of the cap before assembly. Bond a 12 mm wide, 10 mm high backing block to the inner wall at each indicated seam, flush with the open rim. Block depth is 11 mm minus actual wall thickness. Cut the key recess through both wall and block after bonding. See cuts.csv and blocks.csv.':panel?'The tile STL represents the bonded assembly. Use STOCK for both cap and base blanks, FACE for the cap bevel and BASE for pocket locations. Side profiles show both end miters. See panel sheets and cuts.csv.':'Use solid blanks. Machine top bevel and underside in separate setups.')+
    (files['bevels.csv']?' See bevels.csv for varying widths.':'')
   delete files['PRINT.txt']
   files['BUILD.txt']=strToU8(guide+(panel?'\nRoot tile STLs show the bonded result. Import the components of ONE tile together at their saved coordinates, face down, to see the separate pieces. Do not make both sets. T08-S03 means tile 8, side 3. Vertical corner seams are tight miters. The full cap sits on the ring. A closed base sits below it. Seam lines are joints, never extra cuts. Mark the inside face and cap direction before bonding.':'')+(panel&&d.layout==='voronoi'?'\nLABEL text below each DXF end profile is for reference only. Cut STOCK only.':''))
  }
  if(panel){
   const vor=d.layout==='voronoi'
   const blocks=['tile,side,center_from_left_mm,width_mm,depth_mm,height_mm']
   const rows=['tile,piece,outer_mm,inner_mm,height_mm,left_from_square_deg,right_from_square_deg,thickness_mm']
   for(const t of parts){
    const sides=panels(t,d.thickness,d.plate),name=tileName(t.i+1)+'-panels'
    for(const [label,h] of (open?[['cap',6]]:[['cap',6],['base',9]]))rows.push([t.i+1,label,'','','','','',h].join(','))
    if(open)for(const b of checkSupports(t,d.thickness)){
     blocks.push([t.i+1,vor?panelID(t.i+1,b.side+1):b.side+1,+b.offset.toFixed(5),12,+(11-d.thickness).toFixed(5),10].join(','))
     rows.push([t.i+1,vor?'block-'+panelID(t.i+1,b.side+1):'block-side-'+(b.side+1),12,12,10,0,0,+(11-d.thickness).toFixed(5)].join(','))
    }
    sides.forEach((s,i)=>{
     const label=vor?panelID(t.i+1,i+1):undefined
     rows.push([t.i+1,label||i+1,...[s.length,s.short,s.h,s.left,s.right,d.thickness].map(v=>+v.toFixed(5))].join(','))
     files['profiles/'+(label||tileName(t.i+1)+'-side-'+(i+1))+'.dxf']=strToU8(profileDXF(s.profile,{top:[],base:[],label}))
    })
    const svg=panelSheet(t,d,sides)
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
   }
   if(open)files['blocks.csv']=strToU8(blocks.join('\n'))
   files['cuts.csv']=strToU8(rows.join('\n'))
  }
  files['parts.csv']=strToU8(index.join('\n'))
  files['Drawing set.pdf']=drawingPDF(sheets)
  files['Drawing set.html']=strToU8(`<!doctype html><meta charset="utf-8"><title>Hex Studio drawings</title>
   <style>body{background:#26323c;color:white;font:16px system-ui;margin:auto;max-width:1100px;padding:16px}
   img{display:block;width:100%;margin:18px auto} @page{size:A4 landscape;margin:6mm}
   @media print{body{padding:0;background:white}header{display:none}img{width:96%;height:185mm;object-fit:contain;margin:0 auto;break-inside:avoid}img+img{break-before:page}}</style>
   <header><h1>Hex Studio / ${pages.length} sheets</h1>Print or save as PDF in landscape. Dimensions in mm, rounded to 0.01. Red lines mark dimensions and the section plane. Grey underside lines show interior levels.
   ${panel?'<p>Vertical joints join mitered sides. Horizontal joints seat the cap and any base. Teal section lines show contact surfaces. Import each tile’s components together at their saved positions for a separate-piece model.</p>':''}
   <p>Matching bodies share a drawing. See parts.csv for the sheet for each tile. Use one of each tile. Hold the part as shown in view 02. Rotate only the ID. CW means clockwise and CCW means counterclockwise.</p>
   <p>DXF profiles are 1:1 in assembled XY, viewed from above. Isolate one layer at a time. STOCK is the nominal closed outline. FACE and BASE are separate surface boundaries and can overlap STOCK. Flip Y for the face-down tile STL. These are references, not toolpaths. Confirm depth, fit, cutter radii and access before machining.</p></header>`+pages.join(''))
  const named={}
  const prefix=stem?stem+'-':''
  if(stem&&!/^[\p{L}\p{N}_-]+-v\d+$/u.test(stem))throw Error('Invalid kit name')
  for(const [path,bytes] of Object.entries(files)){
   const split=path.lastIndexOf('/')+1
   const dest=path.slice(0,split)+prefix+path.slice(split)
   let data=bytes
   if(path==='Drawing set.html'||path==='parts.csv'||path==='BUILD.txt'||path==='PRINT.txt'){
    let s=new TextDecoder().decode(bytes)
    if(path==='Drawing set.html')s=s.replaceAll('src="drawings/','src="drawings/'+prefix).replace('See parts.csv','See '+prefix+'parts.csv')
    if(path==='parts.csv')s=s.split('\n').map((row,i)=>{
     if(!i)return row
     const cols=row.split(',')
     for(const k of [0,3])cols[k]=prefix+cols[k]
     return cols.join(',')
    }).join('\n')
    if(path.endsWith('.txt'))s=s.replace('See bevels.csv','See '+prefix+'bevels.csv').replace('cuts.csv',prefix+'cuts.csv').replace('blocks.csv',prefix+'blocks.csv')
    data=strToU8(s)
   }
   named[dest]=data
  }
  const file=zipSync(named,{level:4});postMessage({id,mode,file},[file.buffer])
 }catch(e){postMessage({id,mode,error:String(e)})}
}
