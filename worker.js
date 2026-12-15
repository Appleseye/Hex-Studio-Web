import {inspector} from './inspector.js'
import {aidFiles} from './aids.js'
import {patternsFor} from './templates.js'
import {guidePages} from './guide.js'
import {filamentPlan,assumptions,usage,report} from './filament.js'
import {fitFork,forKey,keySummary,base} from './fabrication.js'
import {keySchedules} from './drawings.js'
import {stockSize} from './units.js'
import {cutFrame} from './groups.js'
import {platePlan,plateSTL,margin,gap} from './plates.js'
import {kitPath} from './folders.js'
import {templates} from './templates.js'
import {isCNC,partsForCAM,camDXF,keyPart} from './cam.js'
import {keyDepth,keySize} from './joints.js'
import {finishSheets,cncNotes} from './machining.js'
import {sheetFiles,sheetPlan} from './sheets.js'
import {estimate} from './estimate.js'
import {fork,uKey,seatLocations,straight,capSize,lid,blockDepth,wallSet,panelID,openBack,checkSupports,panels,methods} from './fabrication.js'
import {kernel,binary} from './cad.js'
import {blankSheets,wallSheets,capSheet,panelSchedule,forkSheet,panelSheet,drawing,assembly,views,profileDXF,bevelWidths,sheetFrame,markAngle} from './drawings.js'
import {panelFamilies,bodyGroups} from './groups.js'
import {drawingPDF} from './pdf.js'
import {markingConflicts,connectionGroups,testPair,validate,resolve,meshKey} from './model.js'
import {zipSync,strToU8} from 'fflate'
const ready=kernel()
const benchSource=typeof JIG_SOURCE==='string'?JIG_SOURCE:''
const cache=new Map()
// Keep reusable geometry bounded even when the user tries many dense patterns.
const cacheLimit=24*1024*1024
let cachedBytes=0
const bytesOf=m=>m.vertProperties.byteLength+m.triVerts.byteLength
function meshFor(key,d,t,buildMesh){
 const hit=cache.get(key)
 if(hit)return hit
 const {vertProperties,triVerts}=buildMesh(d,t)
 const mesh={vertProperties,triVerts,numProp:3},size=bytesOf(mesh)
 if(size>cacheLimit)return mesh
 while(cache.size>=255||cachedBytes+size>cacheLimit){
  const first=cache.keys().next().value
  cachedBytes-=bytesOf(cache.get(first))
  cache.delete(first)
 }
 cache.set(key,mesh);cachedBytes+=size
 return mesh
}
function map(d,parts,under){
 const r=Math.max(...parts.map(t=>Math.max(...t.points.map(p=>Math.hypot(...p))))),xs=parts.map(t=>t.x),ys=parts.map(t=>t.y)
 const sign=under?1:-1
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[Math.min(...xs)-r-4,Math.min(...ys.map(y=>y*sign))-r-4,Math.max(...xs)-Math.min(...xs)+2*r+8,Math.max(...ys)-Math.min(...ys)+2*r+8].join(' ')+'">'+parts.map(t=>'<g transform="translate('+t.x+' '+sign*t.y+')"><polygon stroke="#342533" fill="#fff5eb" points="'+t.points.map(([x,y])=>[x,sign*y].join(',')).join(' ')+'"/><text text-anchor="middle" y="'+Math.min(5,t.flat*.13)+'" font-size="'+Math.min(14,t.flat*.38)+'">'+(t.i+1)+'</text></g>').join('')+'</svg>'
}
onmessage=async({data:{d,id,mode,known,stem,inch=false,references=false,aids=false}})=>{
 try{
  d=validate(d)
  const {parts,edges,joint,buildIssue}=resolve(d)
  if(buildIssue)throw Error(buildIssue)
  const builtIn=joint?.integrated
  if(joint?.error)throw Error(joint.error)
  const conflicts=mode==='fit'?[]:markingConflicts(d,parts)
  if(conflicts.length)throw Error('No space for underside numbers on tiles '+conflicts.join(', ')+'. Disable numbers or enlarge the tiles.')
  const design=d
  if(joint)d={...d,resolvedKey:joint.id}
  const panel=d.method==='panel',stock=panel||d.method==='cnc'
  const cnc=isCNC(d)
  const profiles=references||cnc
  d=fitFork(d,parts,edges)
  const u=uKey(d),f=u?fork(d):null
  const open=openBack(d),style=lid(d),cap=capSize(d),blocksNeeded=open&&!u&&blockDepth(d.thickness)>0
  if(style!=='overlay')d={...d,bevel_enabled:false}
  if(open)for(const t of parts){panels(t,d.thickness,false);checkSupports(t,d.thickness,d)}
  const planning=mode==='kit'||mode==='guide'||mode==='filament'||mode==='aids'
  if(planning&&!parts.length)throw Error('Draw at least one tile before exporting.')
  if(planning&&connectionGroups({parts,edges})>1)throw Error('Connect all tiles before exporting.')
  const plan=planning&&panel?sheetPlan(d,{parts,edges}):null
  if(plan?.oversize.length)throw Error('Oversize blanks '+plan.oversize.join(', '))
  const layoutPlan=planning&&!stock?platePlan(d,{parts,edges}):null
  if(layoutPlan?.large.length)throw Error('Tile '+layoutPlan.large[0].id+' exceeds the usable bed or build height.')
  const guidePDF=groups=>drawingPDF(guidePages({...d,inch,includeAids:aids},{parts,edges,joint},plan||layoutPlan,groups).map(p=>p.svg))
  if(mode==='guide'){
   const file=guidePDF()
   return postMessage({mode,id,file,name:(stem||'Studio')+'-Build guide.pdf'},[file.buffer])
  }
  const build=await ready
  const measure=v=>stockSize(v,inch)
  const prefix=stem?stem+'-':''
  if(stem&&!/^[\p{L}\p{N}_-]+-v\d+$/u.test(stem))throw Error('Invalid kit name')
  const tileName=id=>'tile-'+String(id).padStart(3,'0')
  if(mode==='aids'){
   if(!panel||!parts.length)throw Error('Choose a panel layout.')
   const result=aidFiles(build,{...d,inch},{parts,edges},patternsFor(d,{parts,edges},inch),prefix,plan)
   return postMessage(benchSource?{mode,id,html:inspector(result,benchSource)}:{mode,id,...result})
  }
  if(mode==='fit'){
   const pair=testPair(d,{parts,edges})
   if(!pair)throw Error('Choose a print design with two connected tiles that fit the printer.')
   const files={}
   const samples=[]
   files[prefix+'joint-test.stl']=binary(build.fitPlate(d,pair,samples))
   let materialNote=''
   try{
    const key=builtIn?null:build.filament(samples.pop(),false)
    const items=builtIn?[{id:1},{id:2}]:[{id:1},{id:2},{id:0}]
    const plan=filamentPlan([{items}],samples.map(mesh=>build.filament(mesh)),key)
    materialNote='\n\nTest plate PLA estimate · '+report(plan)+'\n'+assumptions(builtIn)
   }catch(error){console.warn('Test plate estimate unavailable',error)}
   files[prefix+'PRINT.txt']=strToU8(builtIn?'Print both pieces face down as supplied at 100% in mm. No loose key. Check the ramp in your slicer.\nFlip both pieces upright. Rest the tabbed wall on its open rim with the tab at the table. Lower the slotted wall straight down over the tab. Both rims should sit flat. Stop if it binds or whitens. Check sideways play. Lift the socket straight up to separate.'+materialNote:'Print the complete plate at 100% in mm. Two cropped hex walls and one '+measure(d.resolvedKey+.1)+' x '+measure(keyDepth(d))+' key (length x depth). Use the same slicer settings as the full kit.\nBring the pocket openings together and press the key in flat by hand. Stop if it binds or the plastic whitens. Check for rocking and loose fit.\nThese standardized samples test the joint only. Print every tile in the full kit.'+materialNote)
   const file=zipSync(files,{level:4})
   return postMessage({id,mode,file},[file.buffer])
  }
  const pieces=[]
  const meshes=parts.map(t=>{
   if(panel&&references&&mode!=='preview'){
    pieces[t.i]=[]
    return build(d,t,pieces[t.i])
   }
   const key=meshKey(d,t)
   if(mode==='preview'&&known?.[t.i]===key)return null
   return meshFor(key,d,t,build)
  })
  if(mode==='preview')return postMessage({mode,id,meshes})
  const keyMesh=!stock&&!builtIn&&edges.length?build(d):null
  let filament
  if(!stock)try{
   filament=filamentPlan(layoutPlan.bins,meshes.map(mesh=>build.filament(mesh)),keyMesh&&build.filament(keyMesh,false))
  }catch(error){
   if(mode==='filament')throw error
   // A slicer estimate is optional. Keep a valid kit downloadable.
   console.warn('PLA estimate unavailable',error)
  }
  if(mode==='filament')return postMessage({mode,id,filament})
  const files={'design.hex.json':strToU8(JSON.stringify(design,null,2)),
  'front.svg':strToU8(map(d,parts,false)),'underside.svg':strToU8(map(d,parts,true)),
  'tiles.csv':strToU8('tile,q,r,height_mm,neighbors\n'+parts.map(t=>[t.i+1,t.q,t.r,t.h,edges.filter(([a,b])=>a===t.i||b===t.i).map(([a,b])=>1+(a===t.i?b:a)).join(' ')].join(',')).join('\n'))}
  if(!stock)files['PRINT.txt']=strToU8(!edges.length?'Print face down as supplied.':builtIn?'Built-in tabs, no loose keys. Print the two-wall test first. Assemble upright on a flat surface. Keep the open rims down. Lower the sockets straight over the tabs. Follow the Build guide in this order, using tile IDs.\n'+parts.slice().sort((a,b)=>a.install-b.install).map(t=>t.i+1).join(' > ')+'\nLift tiles in reverse order to remove. Alignment only. Support the whole assembly independently.':'Snug butterfly key, '+measure(d.resolvedKey+.1)+' long, '+measure(keyDepth(d))+' deep. Use matching parts. Alignment only. Support the full sculpture independently. Do not lift or hang it by the keys. For older shallow pockets, reprint from the original kit. Plates contain '+edges.length+' keys total. Use the compact test plate first.')
  const families=panel?panelFamilies(parts):[]
  const groups=panel?families.map(family=>({part:family[0].tile,family})):bodyGroups(parts)
  if(d.layout==='voronoi'&&d.bevel_enabled&&d.bevel_width){
   const rows=['tile,from_x_mm,from_y_mm,to_x_mm,to_y_mm,normal_width_mm,height_mm']
   for(const t of parts)bevelWidths(d,t).forEach((width,i)=>{
    rows.push([t.i+1,...[...t.points[i],...t.points[(i+1)%t.n],width,d.bevel_height].map(n=>+n.toFixed(5))].join(','))
   })
   files['bevels.csv']=strToU8(rows.join('\n'))
   if(!stock&&references)files['PRINT.txt']=strToU8(new TextDecoder().decode(files['PRINT.txt'])+'\nVoronoi bevels vary by edge. See bevels.csv for widths perpendicular to each edge in local DXF coordinates. Section A-A measures only the marked cut.')
  }
  const manual=d.method==='cnc'&&!cnc
  const patterns=panel||manual?templates(d,{parts,edges},inch,stem):null
  const drawingOptions={...d,inch}
  if(panel)files['Workshop summary.txt']=strToU8(d.name+' / Workshop summary\n\n'+estimate(d,{parts,edges},inch,plan).join('\n\n'))
  const sheets=[assembly(drawingOptions,parts,edges.length,groups.length)]
  files['drawings/000-assembly.svg']=strToU8(sheets[0])
  const pages=['<img alt="Assembly" src="drawings/000-assembly.svg">']
  if(u&&edges.length){
   function addKeyPage(name,svg){
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="Key assembly" src="drawings/'+name+'.svg">')
   }
   if(d.uCount)addKeyPage('001-u-key-assembly',forkSheet(drawingOptions,d.uCount))
   if(d.flatCount)addKeyPage('001-flat-key-assembly',forkSheet(forKey(drawingOptions,true),d.flatCount))
   if(d.flatCount&&d.uCount||d.plan.some(p=>p.bridge))
    keySchedules(d).forEach((svg,i)=>addKeyPage('key-schedule-'+(i+1),svg))
   files['key-schedule.csv']=strToU8(['key,profile,wall_a,wall_b,only_link',...d.plan.map(p=>
    [p.id,p.flat?'flat':'u',panelID(p.i+1,p.a.side+1),panelID(p.j+1,p.b.side+1),p.bridge?'yes':'no'].join(','))].join('\n'))
  }
  if(u&&edges.length&&d.sheetMode!=='cnc')for(const [i,svg] of blankSheets(patterns.walls,drawingOptions).entries()){
   const name='wall-blanks-'+String(i+1).padStart(3,'0')
   sheets.push(svg)
   files['drawings/'+name+'.svg']=strToU8(svg)
   pages.push('<img alt="Wall blanks" src="drawings/'+name+'.svg">')
  }
  const index=['sheet,quantity,tile_id,stl,mark_clockwise_degrees']
  function sheet(name,mesh,t,copies,opts=drawingOptions,quantity=t?(copies?.length??1):edges.length){
   const {svg,dxf}=drawing(name,mesh,t?.points||build.keyPath(opts),quantity,opts,t,copies)
   files['drawings/'+name+'.svg']=strToU8(svg)
   sheets.push(svg)
   if(!t&&profiles)files['profiles/'+name+'.dxf']=strToU8(cnc?camDXF(keyPart(opts)):dxf)
   pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
  }

  const sheetParts=cnc&&panel?new Map([['key',keyPart(d)]]):null
  let step
  if(cnc)try{
   step=await import('./step.js')
   await step.loadCAD()
  }catch{throw Error('Could not load the CAD engine. Check your connection and reload to retry. Your design is still here.')}
  async function saveCAD(name,items){
   try{
    const {bytes}=await step.writeSTEP(items)
    files['step/'+name+'.step']=bytes
   }catch(err){throw Error('STEP failed for '+name+'. '+String(err))}
  }
  for(const [i,t] of parts.entries()){
   const name=tileName(i+1)
   if(!stock||references)files[name+'.stl']=binary(meshes[i],t.h)
   if(!profiles)continue
   if(cnc){
    if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Building STEP '+(i+1)+' / '+parts.length})
    const items=partsForCAM(d,t,meshes[i])
    await saveCAD(name,items)
    for(const item of items){
     if(item.name?.startsWith('block-')){
      sheetParts.set('P'+(i+1)+'-'+(item.pockets[0].seat.side+1),item)
      continue
     }
     sheetParts?.set(item.wall?item.name:(item.name==='cap'?'C':'B')+(i+1),item)
     const path=item.wall?'wall-faces/'+item.name:'profiles/'+name+(panel?'-'+item.name:'')
     files[path+'.dxf']=strToU8(camDXF(item,panel&&!item.wall?cutFrame(t).rotate:null))
    }
    if(open&&!u&&t.sides.length)files['profiles/'+name+'-rim.dxf']=strToU8(camDXF({path:t.points,pockets:items.filter(p=>p.wall).flatMap(p=>p.pockets||[])}).replace('CUT_OUTSIDE','REF_RIM_DO_NOT_CUT'))
    if(!references)continue
   }
   const layers=views(meshes[i],0,!d.numbers?Infinity:open?t.h-cap+.6:stock?.6:t.h-1.8)
   if(panel){
    for(const {name:piece,mesh} of pieces[i]){
     if(references)files['components/'+name+'/'+piece+'.stl']=binary(mesh,t.h)
     if(piece==='cap'&&!cnc){
      const capViews=views(mesh,t.h-cap)
      const blank=style==='inset'?wallSet(t,d).map(s=>s.inner):t.points
      const {rotate}=cutFrame(t),edges=lines=>lines.map(pair=>pair.map(rotate))
      files['profiles/'+name+'-cap.dxf']=strToU8(profileDXF(blank.map(rotate),{top:edges(capViews.top),base:edges(capViews.base),marks:open&&d.numbers?edges(capViews.marks):[]}))
     }
    }
   }
   if(panel)pieces[i]=null
   if(!cnc)files['profiles/'+name+'.dxf']=strToU8(profileDXF(t.points,layers))
  }
  for(const {part:t,copies,family} of groups){
   if(family){
    const name=tileName(t.i+1)
    sheet(name,meshes[t.i],t)
    const capPage=capSheet(family,drawingOptions)
    sheets.push(capPage)
    files['drawings/'+name+'-cap.svg']=strToU8(capPage)
    pages.push('<img alt="Cap" src="drawings/'+name+'-cap.svg">')
    index.push([name,1,t.i+1,name+'.stl',''].join(','))
    for(let j=0;j<family.length;j+=16){
     const batch=family.slice(j,j+16)
     const page=name+'-panels'+(j?'-'+(1+j/16):'')
     const svg=family.length===1?panelSheet(t,drawingOptions,wallSet(t,d)):panelSchedule(family,batch,drawingOptions,patterns.walls)
     sheets.push(svg)
     files['drawings/'+page+'.svg']=strToU8(svg)
     pages.push('<img alt="'+page+'" src="drawings/'+page+'.svg">')
     for(const {tile} of batch)if(tile!==t)index.push([page,1,tile.i+1,tileName(tile.i+1)+'.stl',''].join(','))
    }
    continue
   }
   const mesh=copies.length>1&&d.numbers?build({...d,numbers:false},t):meshes[t.i]
   for(let j=0;j<copies.length;j+=7){
    const batch=copies.slice(j,j+7)
    const name=copies.length===1?tileName(t.i+1):'body-'+String(t.i+1).padStart(3,'0')+(copies.length>7?'-'+(1+j/7):'')
    sheet(name,mesh,t,copies.length>1?batch:undefined)
    for(const {id,angle} of batch)index.push([name,batch.length,id,tileName(id)+'.stl',d.numbers?markAngle(sheetFrame(t),angle):''].join(','))
   }
  }
  if(!builtIn&&edges.length)for(const flat of u?[false,true]:[false]){
   const quantity=u?(flat?d.flatCount:d.uCount):edges.length
   if(!quantity)continue
   const opts=forKey(d,flat),mesh=keyMesh||build(opts)
   const keyName=flat?'flat-key':u?'u-key':straight(d)?'straight-key':'butterfly-key'
   if(!stock||references)files[keyName+'.stl']=binary(mesh)
   if(cnc){
    const item=keyPart(opts)
    await saveCAD(keyName,[item])
    if(u)for(const p of d.plan)if(p.flat===flat)sheetParts.set(p.id,item)
   }
   sheet(keyName,mesh,null,null,forKey(drawingOptions,flat),quantity)
   index.push(keyName+','+quantity+',,'+keyName+'.stl,')
  }
  if(!stock){
   const {bins}=layoutPlan
   const tiles=parts.map(t=>files[tileName(t.i+1)+'.stl'])
   const manifest=bins.map((bin,i)=>{
    const name='plate-'+String(i+1).padStart(2,'0')+'.stl'
    files['plates/'+name]=plateSTL(bin,tiles,files['butterfly-key.stl'])
    const ids=bin.items.filter(p=>p.id).map(p=>p.id)
    return prefix+name+' / Tiles '+(ids.join(', ')||'none')+(builtIn?'':' / Keys '+(bin.items.length-ids.length))+(filament?'\n    '+filament.map(p=>p.name+' ~'+usage(p.plates[i])).join('   /   '):'')
   })
   files['PRINT.txt']=strToU8([
    'Print each file in 02 - Print plates ONCE. '+(builtIn?'Butterfly tabs are part of the tiles.':'Each STL is a complete plate, keys included.'),
    'Import one plate at a time as one object. Use 100% scale, mm, print by layer. Do not auto-arrange.',
    'Check the slicer preview for purge lines, brims, clips and excluded areas before printing.',
    'Bed '+[d.bed_x,d.bed_y,d.bed_z].map(measure).join(' x ')+'. Edge margin '+measure(margin)+'. Part spacing '+measure(gap)+'.',
    '',...(filament?['PLA estimate · '+report(filament),assumptions(builtIn)]:['Check the sliced plates for filament usage.']),
    '',...manifest,'','03 - Individual parts is for replacements only. Do not print both sets.',
    new TextDecoder().decode(files['PRINT.txt'])
   ].join('\n'))
  }
  if(stock){
   const slotNote=u?'Cut through both walls from the rim, '+measure(f.slot)+' wide x '+measure(f.depth)+' deep. Use '+measure(f.keyStock)+' '+(f.keyStock===f.w?'wall offcuts':'separate stock')+' for all keys. Keep full thickness. '+
    (f.relief?'Use a '+measure(f.detailBit)+' detail cutter or smaller for T-bones. ':f.matched?'Use a '+measure(f.slot)+' bit. ':'Use a smaller cutter to reach the slot width. ')+
    (f.clearance?measure(f.clearance)+' total slot clearance.':'Nominal fit with no added clearance. Test on scrap.'):''
   const guide=methods[d.method]+(inch?' / inches.':' / millimeters.')+' Reference geometry only. Confirm material, tooling, workholding and fit on a sample. No toolpaths.\n'+
    (references?'Tile STLs are face down. ':'')+
    (cnc&&panel?[
     '04 - CAM / finish   |   millimeters   |   one origin per setup',
     'Start with setups.csv. Load all numbered STEP groups for the same sheet together at their saved coordinates. These solids define the finished parts in release position. Stock bottom Z0, lower left XY0 as viewed from the working face.',
     'A = outside, matching the placement map. B = inside. For a flip register about the long X centerline. X stays fixed, new Y = stock width minus A Y. Use the stock size in setups.csv. Recheck registration before finishing.',
     'Use part-positions.csv to match IDs to each setup. The setup DXF and edge-operations.csv locate features. REF lines mark long points, never tool centers. Do not run an outside contour on a miter line. SLOT_THROUGH is the area to clear from the open rim. Preserve engraving islands.',
     'Verify stock, cutter sweep, flute reach, holder and fixture clearance in CAM. Leave the board intact through any flip. Rough with allowance, machine details and finish slopes before release. A full-depth miter can free a part. Secure each piece individually including keys. Tabs require later trimming.',
     ...cncNotes(d,plan,measure),
     'The other STEP files show assembly positions. Individual profiles and sheet-layout DXFs are alternatives for flat work only. Do not duplicate cuts.'+(open&&!u&&edges.length?' Use the rim DXF after bonding.':''),
     'Simulate and dry-fit a sample before repeating.'
    ].join('\n')+'\n':cnc?'STEP solids are in tile-local coordinates, top up. DXFs are 1:1 mm, viewed from above. Flip Y for underside setups. Use CUT_OUTSIDE for finished outlines. POCKET_BOTTOM and ENGRAVE_BOTTOM give depths in mm. Preserve engraving islands. REF layers are never operations. Confirm cutter radii and test on scrap.\n':profiles?'Whole-tile DXFs use assembled XY looking down from above. Regular cap DXFs follow the cut frame with S01 at the bottom. Flip Y for underside setups. STOCK is the envelope, FACE the finished top, BASE the underside boundary. Use one layer at a time.\n':!panel?'Manual solid stock. Use the dimensioned part drawings and underside map. Confirm pocket profiles on scrap.\n':'Use the build guide for strip cuts. Keep grouped keys together. Sheet CSV key coordinates locate finished blanks inside each shared parent.\n')+
    (!edges.length?'No connections.':u?slotNote:(panel?'':keySize(d).map(measure).join(' x ')+' (length x stock). ')+'Cut key pockets '+measure(keyDepth(d))+' deep from below with nominal '+measure(.1)+' contour clearance.')+(d.numbers?' Recess IDs '+measure(.6)+'.':'')+' Verify cutter compensation and corner radii.'+(edges.length?' Make '+edges.length+' keys.':'')+'\n'+
    (panel?(profiles&&!cnc?'Use the cap DXF for the lid. ':'')+(style==='miter'?'Cut cap edges and wall tops at 45 degrees, outer faces long.':style==='inset'?'Fit the cap inside the side ring with its face flush.':'Seat the full cap on the ring.')+
     (!edges.length?'':u?' Cut the through-slots before bonding.':open?' Mark the cap underside before bonding. '+(blocksNeeded&&edges.length?'Bond blocks flush inside rim before cutting seats. See blocks.csv.':'Cut seats directly into walls.'):' Cut seats only on the underside of the '+measure(base)+' base. The wall ID locates the edge. Leave the walls plain.')+
     (!edges.length?'':u?' Make '+keySummary(d)+'. Match both wall IDs in key-schedule.csv. Hold walls touching. '+(d.uCount?'Insert U-keys with prongs toward caps. ':'')+(d.flatCount?'Center flat keys across both walls. ':'')+'Dry fit, then glue flush at the rim. Alignment only. Support tiles independently.':straight(d)?' Glue '+[16,8,6].map(measure).join(' x ')+(cnc?' rounded straight keys into matching seats.':' straight keys into square-ended seats.')+' No mechanical retention.':' Use rounded butterfly keys. The cut list gives rectangular blank dimensions. Trace the curved profile from the template.')+(edges.length?' Measure centers from the left outside corner, looking at the assembled tile with the cap up. See seats.csv and cuts.csv.':' See cuts.csv.')+(edges.length&&u&&profiles?' Wall-faces DXFs are outside views, cap up. See panel drawings for end miters. Key rows give blank sizes.':'') +'':'Use solid blanks. '+(d.bevel_enabled&&d.bevel_width?'Machine top bevel and underside in separate setups.':'Keep the top edges square.')+' Keys are for alignment only. Support each tile independently. No load rating.')+
    (files['bevels.csv']?' See bevels.csv for varying widths.':'')
   files['BUILD.txt']=strToU8(guide+(panel?'\n'+(references?'Reference tile STLs show the bonded result. Import the components of ONE tile together at their saved coordinates, face down, to see the separate pieces. Do not make both sets. ':'')+(d.layout==='voronoi'?'Join the numbered cap vertices in order. ':'On the outside placement map, regular caps and bases have S01 along the bottom. Mark S01 with tape before moving the part. Match the highlighted edge on the tile schedule when placing it. ')+panelID(parts[0].i+1,1)+' means tile '+(parts[0].i+1)+', side 1. Vertical corner seams are tight miters. '+(open?'The back stays open.':'The base sits under the walls.')+' Seam lines are joints, never extra cuts. Mark the inside face and cap direction before bonding.':'')+(!cnc&&profiles&&panel&&d.layout==='voronoi'?'\nLABEL text below each DXF end profile is for reference only. Cut STOCK only.':''))
  }
  if(panel){
   const seats=['tile,reference_side,center_from_left_mm,'+(open?'depth_from_rim_mm':'depth_from_base_underside_mm')+',key'+(u?',slot_width_mm':'')+',cut_in']
   const blocks=['tile,side,center_from_left_mm,width_mm,depth_mm,height_mm']
   const rows=['tile,piece,outer_mm,inner_mm,height_mm,left_from_square_deg,right_from_square_deg,thickness_mm']
   for(const t of parts){
    const sides=wallSet(t,d)
    for(const [label,h] of (open?[['cap',cap]]:[['cap',cap],['base',base]]))rows.push([t.i+1,label,'','','','','',h].join(','))
    for(const b of seatLocations(t,d.thickness))seats.push([t.i+1,panelID(t.i+1,b.side+1),+b.offset.toFixed(5),u?f.depth:keyDepth(d),u?(d.flatSides[t.i].has(b.side)?'flat-key':'u-key'):straight(d)?'straight':'butterfly',...(u?[f.slot]:[]),open?'rim':'base'].join(','))
    if(blocksNeeded)for(const b of checkSupports(t,d.thickness,d)){
     blocks.push([t.i+1,panelID(t.i+1,b.side+1),+b.offset.toFixed(5),12,+(blockDepth(d.thickness)).toFixed(5),10].join(','))
     rows.push([t.i+1,'block-'+panelID(t.i+1,b.side+1),12,12,10,0,0,+(blockDepth(d.thickness)).toFixed(5)].join(','))
    }
    sides.forEach((s,i)=>{
     const label=panelID(t.i+1,i+1)
     if(u&&profiles&&!cnc){
      const seat=seatLocations(t,d.thickness).find(b=>b.side===i)
      const x=seat?.offset
      const face=[[0,0],...(seat?[[x-f.slot/2,0],[x-f.slot/2,f.depth],[x+f.slot/2,f.depth],[x+f.slot/2,0]]:[]),[s.length,0],[s.length,s.h],[0,s.h]]
      files['wall-faces/'+label+'.dxf']=strToU8(profileDXF(face,{top:[],base:[],label}))
     }
     rows.push([t.i+1,label,...[s.length,s.short,s.h,s.left,s.right,d.thickness].map(v=>+v.toFixed(5))].join(','))
     if(profiles&&!cnc)files['profiles/'+label+'.dxf']=strToU8(profileDXF(s.profile,{top:[],base:[],label}))
    })
   }
   const rank=new Map(patterns.walls.flatMap((g,i)=>g.ids.map(id=>[id,i])))
   const order=row=>rank.get(row.split(',')[1])??Infinity
   for(const table of [rows,seats]){
    const header=table.shift()
    table.sort((a,b)=>order(a)-order(b))
    table.unshift(header)
   }
   if(!u&&edges.length)rows.push([(straight(d)?'Straight':'Butterfly')+' key x '+edges.length,straight(d)?'straight-key':'butterfly-key',16,'',straight(d)?8:8.13,0,0,straight(d)?6:6.2].join(','))
   if(u&&d.uCount)rows.push(['U-key x '+d.uCount,'u-key',f.width,f.gap,f.height,0,0,f.keyStock].join(','))
   if(u&&d.flatCount)rows.push(['Flat key x '+d.flatCount,'flat-key',fork(forKey(d,true)).width,'',f.web,0,0,f.keyStock].join(','))
   files['seats.csv']=strToU8(seats.join('\n'))
   if(blocksNeeded)files['blocks.csv']=strToU8(blocks.join('\n'))
   files['cuts.csv']=strToU8(rows.map((r,i)=>r+','+(i?r.includes('key,')?'':style:'top_joint')+','+(i?(style==='miter'&&!/,(base|block-|u-key|flat-key|butterfly-key|straight-key)/.test(r)?45:0):'lid_or_wall_top_cut_deg')).join('\n'))
  }
  if(inch)for(const filename of ['cuts.csv','seats.csv','blocks.csv','tiles.csv','bevels.csv']){
   if(!files[filename])continue
   const [head,...rows]=new TextDecoder().decode(files[filename]).split('\n')
   const columns=head.split(',')
   files[filename]=strToU8([head.replaceAll('_mm','_in'),...rows.map(row=>row.split(',').map((v,i)=>v&&columns[i]?.endsWith('_mm')?+(Number(v)/25.4).toFixed(6):v).join(','))].join('\n'))
  }
  files['parts.csv']=strToU8(index.join('\n'))
  if(patterns){
   files['Templates - Letter.pdf']=patterns.pdf
   files['Pattern index.csv']=strToU8(patterns.csv)
  }
  if(panel){
   for(const [i,svg] of wallSheets(patterns.walls,drawingOptions).entries()){
    const name='wall-details-'+String(i+1).padStart(3,'0')
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="Wall details" src="drawings/'+name+'.svg">')
   }
   const layout=sheetFiles(plan,inch,references,sheetParts)
   if(cnc){
    const finished=await finishSheets(plan,sheetParts,step.writeSTEP,(n,i,count)=>{
     if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Nesting board '+n+' / '+plan.bins.length+' · '+i+' of '+count})
    })
    for(const [name,contents] of Object.entries(finished))files['finish/'+name]=typeof contents==='string'?strToU8(contents):contents
   }
   for(const [name,svg] of layout.pages){
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
   }
   for(const [name,contents] of Object.entries(layout.files))if(profiles||name.endsWith('.csv'))files['sheet-layout/'+name]=strToU8(contents)
  }
  files['Build guide.pdf']=guidePDF(patterns?.groups)
  files['Drawing set.pdf']=drawingPDF(sheets)
  files['Drawing set.html']=strToU8(`<!doctype html><meta charset="utf-8"><title>Hex Studio drawings</title>
   <style>body{background:#26323c;color:white;font:16px system-ui;margin:auto;max-width:1100px;padding:16px}
   img{display:block;width:100%;margin:18px auto} @page{size:A4 landscape;margin:6mm}
   @media print{body{padding:0;background:white}header{display:none}img{width:96%;height:185mm;object-fit:contain;margin:0 auto;break-inside:avoid}img+img{break-before:page}}</style>
   <header><h1>Hex Studio / ${pages.length} sheets</h1>Print or save as PDF in landscape. Dimensions in ${inch?'inches unless marked. DXF and STL geometry stays in millimeters':'mm, rounded to 0.01'}. Red lines mark dimensions and the section plane. Grey underside lines show interior levels.
   ${panel?'<p>Vertical joints join mitered sides. Horizontal joints seat the cap and any base. Teal section lines show contact surfaces. Import each tile’s components together at their saved positions for a separate-piece model.</p>':''}
   <p>Matching bodies share a drawing. See parts.csv for the sheet for each tile. Use one of each tile. Hold the part as shown in view 02. Rotate only the ID. CW means clockwise and CCW means counterclockwise.</p>
   ${cnc?'<p>STEP and DXF coordinates are in millimeters. Read the Start here file for setup directions. Ignore REF layers.</p>':'<p>DXF profiles are 1:1 in assembled XY, viewed from above. Isolate one layer at a time. STOCK is the nominal closed outline. FACE and BASE are separate surface boundaries and can overlap STOCK. Flip Y for the face-down tile STL. These are references, not toolpaths. Confirm depth, fit, cutter radii and access before machining.</p>'}</header>`+pages.join(''))
  const named={}

  for(const [path,bytes] of Object.entries(files)){
   if(!references){
    if(path==='front.svg'||path==='tiles.csv'||path==='parts.csv'||path==='Drawing set.html'||path.startsWith('drawings/'))continue
    if(!stock&&path==='bevels.csv')continue
    if(!edges.length&&(path==='seats.csv'||path==='blocks.csv'))continue
   }
   const dest=kitPath(path,prefix,d.method,cnc)
   let data=bytes
   if(path==='Drawing set.html'||path==='parts.csv'||path==='BUILD.txt'||path==='PRINT.txt'){
    let s=new TextDecoder().decode(bytes)
    if(path==='Drawing set.html')s=s.replaceAll('src="drawings/','src="drawings/'+prefix).replace('See parts.csv','See '+prefix+'parts.csv')
    if(path==='parts.csv')s=s.split('\n').map((row,i)=>{
     if(!i)return row
     const cols=row.split(',')
     cols[0]=prefix+cols[0]
     cols[3]=kitPath(cols[3],prefix,d.method,cnc)
     return cols.join(',')
    }).join('\n')
    if(path.endsWith('.txt')){
     const intro=[
      stem||'Hex Studio','',
      '01  Plan and assemble / Start with the Build guide. Use the drawing set for exact dimensions.',
      ...(panel?[
       '02  Cut lists / Match IDs to sheet layouts. CSV dimensions retain machining precision.',
       '03  Paper templates / '+prefix+'Templates - Letter.pdf',
       '    Print only the pages you need at Actual size on US Letter. Check both calibration bars.',
       '    Match part IDs in '+prefix+'Pattern index.csv. Make only the total quantity shown, including repeated outlines.',
       '    Use the full-size outline. Do not add rounded dimensions.',
       '    Wall stock '+stockSize(d.thickness,inch)+' / Cap stock '+stockSize(cap,inch)+(cap===d.thickness?' (same stock).':' (separate stock).'),
       ...(u&&edges.length?['    Dry fit both walls together. Check the rim sits flush before cutting the batch.']:[]),
      ]:[]),
      ...(manual?[
       '02  Paper templates / Print the required pages at Actual size on US Letter. Check both scale bars.',
       '    Match the tile IDs in the pattern index. Trace the outside and green pockets underside up,',
       '    as in drawing view 02. The bevel goes on the opposite face. Use the drawing for depth and IDs.'
      ]:[]),
      ...(cnc?[panel?'04  CAM / finish / Start with '+prefix+'setups.csv and the nested STEP files.':'02  CAM / Choose STEP solids or DXF profiles. Check units and setups.']:[]),
      ...(!stock?['02  Print plates / One STL per bed. 03 holds individual spare parts.']:[]),
      '90  Edit in Studio / Reopen the design file to make changes.',
      ...(aids&&panel?['05  Printable shop aids / Open Jig bench.html in your browser. See Read first for quantities.']:[]),
      ...(references?['99  Reference / Optional files and offline drawing gallery.']:[]),'','BUILD NOTES',''
     ]
     s=intro.join('\n')+s.replace(/(part-positions|edge-operations)\.csv/g,k=>prefix+k).replace(/(bevels|cuts|seats|blocks|key-schedule)\.csv/g,k=>kitPath(k,prefix,d.method,cnc))
    }
    data=strToU8(s)
   }
   named[dest]=data
  }
  if(panel&&aids){
   const result=aidFiles(build,{...d,inch},{parts,edges},patterns.groups,prefix,plan)
   const {files}=result
   if(benchSource)files[prefix+'Jig bench.html']=strToU8(inspector(result,benchSource))
   for(const [name,bytes] of Object.entries(files))named['05 - Printable shop aids/'+name]=bytes
  }
  const file=zipSync(named,{level:4});postMessage({id,mode,file},[file.buffer])
 }catch(e){postMessage({id,mode,error:String(e)})}
}
