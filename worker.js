import {makeCapReview} from './cap-process.js'
import {solidExport} from './solid-export.js'
import {snapBuild} from './solid-snap-export.js'
import {requestCAD} from './local-cad.js'
import {imagePreview} from './image-preview.js'
import {isSection,printSignature} from './section-config.js'
import {sectionExport,clearSectionPlan} from './section-export.js'
import {workshopIndex,workshopReview} from './workshop.js'
import {assemblyMeshes} from './assembly-meshes.js'
import {partsList} from './parts.js'
import {inspectDesign,checkPlacement,previewIssue,previewPart} from './checks.js'
import {cncIssue} from './cnc-space.js'
import {inspector} from './inspector.js'
import {aidFiles} from './aids.js'
import {patternsFor} from './templates.js'
import {guidePages} from './guide.js'
import {filamentPlan,assumptions,report} from './filament.js'
import {previewFilament} from './pla-preview.js'
import {forKey,base} from './fabrication.js'
import {keySchedules} from './drawings.js'
import {stockSize} from './units.js'
import {cutFrame} from './groups.js'
import {platePlan,plateSTL,checkPrintMesh} from './plates.js'
import {kitPlan} from './folders.js'
import {designJSON} from './settings.js'
import {templates} from './templates.js'
import {partsForCAM,camDXF,keyPart} from './cam.js'
import {keyDepth} from './joints.js'
import {finishSheets} from './machining.js'
import {sheetFiles,sheetPlan} from './sheets.js'
import {estimate} from './estimate.js'
import {fork,uKey,seatLocations,straight,capSize,lid,blockDepth,wallSet,panelID,openBack} from './fabrication.js'
import {kernel,binary} from './cad.js'
import {blankSheets,wallSheets,capSheet,panelSchedule,forkSheet,panelSheet,drawing,assembly,views,profileDXF,bevelWidths,sheetFrame,markAngle} from './drawings.js'
import {panelFamilies,bodyGroups} from './groups.js'
import {drawingPDF} from './pdf.js'
import {testPair,validate,resolve,meshKey,xy,profile} from './model.js'
import {zipSync,strToU8} from 'fflate'
let ready
if(globalThis.localCAD)globalThis.stepWasm=async()=>globalThis.localCAD(await requestCAD())
async function viewerSource(){
 if(typeof JIG_SOURCE==='string')return JIG_SOURCE
 if(typeof JIG_URL==='string'){
  try{return (await import(JIG_URL)).default}
  catch{throw Error('Jig viewer unavailable. Save and reload to retry. The STL files can still be downloaded.')}
 }
 return '' // Unbundled Node callers consume the raw mesh list.
}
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
let lastWorkshop
// Review, guide and kit must use the same bed placements. Revisions are
// UI-local. The name can change automatically on download without editing
// any part, so it must not invalidate a completed refinement.
let printCache,estimateRun=0,previewRun=0
function printPlan(design,data,signature=printSignature(design)){
 if(printCache?.signature!==signature)printCache={signature,layout:platePlan(design,data),samples:[]}
 return printCache
}
function plateResult(id,cached){
 const {bins,large}=cached.layout
 return postMessage({mode:'plates',id,count:bins.length,large:large.map(({id})=>({id})),bodies:cached.bodies,
  filament:cached.filament??cached.quick,detailed:!!cached.filament})
}
// The review, PDF and ZIP use the same result. Keep the quick calculation
// separate so it can never satisfy an explicit request for mesh sampling.
function printEstimate(cached,d,data,quick=false){
 if(!quick&&cached.filament)return cached.filament
 try{
  return cached.quick??=previewFilament(d,data,cached.layout.bins)
 }catch(error){
  // A material estimate must never prevent an otherwise valid download.
  console.warn('PLA estimate unavailable',error)
 }
}
onmessage=async({data:{d,id,mode,known,stem,inch=false,references=false,aids=false,wallId,capTile,photo,quick}})=>{
 try{
  if(mode==='polyhedron'){
   if(stem==='snap'){
    const build=await (ready??=kernel().catch(error=>{ready=null;throw error}))
    const result=snapBuild(build.manifold,d,quick.group,quick.fit,quick.download)
     // All quills share a single mesh. Transfer each buffer just once.
     const transfer=result.file?[result.file.buffer]:[result.meshes.frame,result.meshes.clip,
       result.meshes.sleeve,result.meshes.pieces[0].mesh].filter(Boolean).flatMap(mesh=>[mesh.vertProperties.buffer,mesh.triVerts.buffer])
    return postMessage({id,mode,...result},transfer)
   }
   const {file,name}=await solidExport(d,inch,stem)
   return postMessage({id,mode,file,name},[file.buffer])
  }
  if(mode==='cancelEstimate'){estimateRun++;return}
  if(mode==='cancelPreview'){previewRun++;return}
  const preview=mode==='preview'?++previewRun:0
  if(['plates','kit','guide','assembly','fit','filament'].includes(mode))estimateRun++
  const run=estimateRun
  if(mode==='image'){
   // This request holds only the inherited settings. imageDesign validates
   // the completed design, including the new frame and all tile addresses.
   // Drop the previous studio meshes before allocating a new image field.
   // Keep completed filament measurements available if import is cancelled.
   cache.clear();cachedBytes=0
   clearSectionPlan()
   const {doc,faces,transfer=[]}=imagePreview(d,photo)
   return postMessage({mode,id,doc,faces},transfer)
  }
  d=validate(d)
  if(isSection(d))return await sectionExport({d,id,mode,inch,stem},()=>ready??=kernel().catch(error=>{ready=null;throw error}))
  clearSectionPlan()
  // Reopening a completed review should not resolve every tile again.
  // Never substitute a prior result for a geometry or printer change.
  const signature=mode==='plates'?printSignature(d):undefined
  if(signature&&printCache?.signature===signature&&printCache.bodies!=null&&
   (printCache.filament||printCache.quick||!printCache.layout.bins.length))return plateResult(id,printCache)
  const data=resolve(d),{parts,edges,joint}=data
  const check=inspectDesign(d,data,{coupon:mode==='fit'})
  const problem=mode==='preview'?previewIssue(check):check.issues[0]
  if(problem)throw Error(problem.message)
  const builtIn=joint?.integrated
  const design=d
  d=check.fit
  const panel=d.method==='panel',stock=panel||d.method==='cnc'
  const kit=kitPlan(d,data,{references,aids})
  const {cnc,production,manual,profiles,lean}=kit
  const u=uKey(d),f=u?fork(d):null
  const open=openBack(d),style=lid(d),cap=capSize(d),blocksNeeded=open&&!u&&blockDepth(d.thickness)>0
  if(style!=='overlay')d={...d,bevel_enabled:false}
  const planning=['kit','guide','plates','filament','aids','assembly','cap','workshop','paper'].includes(mode)
  if(planning&&check.layoutError)throw Error(check.layoutError)
  const cached=planning&&!stock?printPlan(design,data,signature):null
  const layoutPlan=cached?.layout
  if(mode==='plates'){
   if(!cached)throw Error('Select 3D print to plan plates.')
   if(layoutPlan.bins.length)printEstimate(cached,d,data)
   cached.bodies??=bodyGroups(parts).length
   return plateResult(id,cached)
  }
  const list=planning&&mode!=='filament'?partsList(d,data):undefined
  const job={...data,list}
  const plan=planning&&panel?sheetPlan(d,data,list):null
  const issue=checkPlacement(plan,layoutPlan)
  const machineError=planning&&cncIssue(d,data,plan)
  if(machineError)throw Error(machineError)
  if(issue)throw Error(issue.message)
  const filament=cached&&(mode==='kit'||mode==='guide')?printEstimate(cached,d,data,quick):undefined
  const guidePDF=groups=>drawingPDF(guidePages({...d,inch,includeAids:aids},{...job,filament},plan||layoutPlan,groups).map(p=>p.svg))
  const sendGuide=()=>{
   const file=guidePDF()
   return postMessage({mode,id,file,name:(stem||'Studio')+'-Build guide.pdf'},[file.buffer])
  }
  if(mode==='guide')return sendGuide()
  if(mode==='paper'){
   if(!panel||cnc)throw Error('Choose a saw-cut panel design.')
   const file=templates(d,job,inch,stem).pdf
   return postMessage({mode,id,file},[file.buffer])
  }
  const build=await (ready??=kernel().catch(error=>{ready=null;throw error}))
  if(mode==='filament'){
   // Keep only the measurements, so stopping and resuming the same job
   // doesn't rebuild earlier tiles even after their meshes are evicted.
   if(!cached.filament){
    const samples=cached.samples
    let next=performance.now()+80
    while(samples.length<parts.length){
     if(run!==estimateRun)return postMessage({mode,id,cancelled:true})
     const t=parts[samples.length]
     samples.push(build.filament(meshFor(meshKey(d,t),d,t,build),!t.face))
     if(performance.now()>next){
      postMessage({id,mode:'estimateProgress',done:samples.length,total:parts.length})
      await new Promise(done=>setTimeout(done,0))
      next=performance.now()+80
     }
    }
    if(run!==estimateRun)return postMessage({mode,id,cancelled:true})
    const key=!builtIn&&edges.length?build.filament(build(d),false):null
    cached.filament=filamentPlan(layoutPlan.bins,samples,key)
   }
   return postMessage({mode,id,filament:cached.filament})
  }
  if(mode==='workshop'){
   if(!u||!plan||plan.cnc)throw Error('Choose open-back, saw-cut panels with rim slots.')
   // Reuse the last page index when navigating between walls. Never
   // retain the transient CAD meshes, stock layout or generated SVGs.
   const key=JSON.stringify([design,inch,aids])
   if(lastWorkshop?.key!==key)lastWorkshop={key,links:workshopIndex(d,job,plan,inch,aids)}
   const {payload,transfer}=workshopReview(build,d,job,plan,inch,aids,wallId,lastWorkshop.links)
   return postMessage({mode,id,...payload},transfer)
  }
  if(mode==='cap'){
   const review=makeCapReview(build,d,job,plan,inch,capTile)
   const buffers=new Set()
   for(const obj of [review.final,review.marker?.seated,review.gauge?.seated,...review.states.flatMap(s=>[s.part,s.kerf,s.offcut])]){
    if(obj){buffers.add(obj.triVerts.buffer);buffers.add(obj.vertProperties.buffer)}
   }
   if(review.marker)buffers.add(review.marker.file.buffer)
   if(review.gauge)buffers.add(review.gauge.file.buffer)
   for(const {mesh} of review.walls){
    buffers.add(mesh.triVerts.buffer);buffers.add(mesh.vertProperties.buffer);buffers.add(mesh.fiber.buffer)
   }
   return postMessage({id,mode,review,inch},[...buffers])
  }
  if(mode==='assembly'){
   const {payload,transfer}=assemblyMeshes(build,d,job,plan||layoutPlan)
   return postMessage({id,mode,...payload},transfer)
  }
  const measure=v=>stockSize(v,inch)
  const prefix=stem?stem+'-':''
  if(stem&&!/^[\p{L}\p{N}_-]+-v\d+$/u.test(stem))throw Error('Invalid kit name')
  const tileName=id=>'tile-'+String(id).padStart(3,'0')
  if(mode==='aids'){
   if(!panel||!parts.length)throw Error('Choose a panel layout.')
   const benchSource=await viewerSource()
   const result=aidFiles(build,{...d,inch},{parts,edges},patternsFor(d,job,inch),prefix,plan)
   return postMessage(benchSource?{mode,id,html:inspector(result,benchSource)}:{mode,id,...result})
  }
  if(mode==='fit'){
   const pair=testPair(d,{parts,edges})
   if(!pair)throw Error('Choose a print design with two connected tiles that fit the printer.')
   const files={}
   const samples=[]
   const plate=build.fitPlate(d,pair,samples)
   checkPrintMesh(d,plate,'The joint test')
   files[prefix+'joint-test.stl']=binary(plate)
   let materialNote=''
   try{
    const key=builtIn?null:build.filament(samples.pop(),false)
    const items=builtIn?[{id:1},{id:2}]:[{id:1},{id:2},{id:0}]
    const plan=filamentPlan([{items}],samples.map(mesh=>build.filament(mesh,!d.rimDown)),key)
    materialNote='\n\nTest plate PLA estimate · '+report(plan)+'\n'+assumptions(builtIn)
   }catch(error){console.warn('Test plate estimate unavailable',error)}
   const pose=d.rimDown?'Open rims on the bed. Check the bridges over the sockets.':'Print both pieces face down as supplied. Flip both upright to assemble.'
   const instructions=builtIn?'No loose key. Check the '+measure(pair[0].jointDepth)+' socket. Rest the tabbed wall on its open rim. Lower the slotted wall over the tab. Check that both rims sit flat. Lift the slotted wall to separate.':
    'Two wall sections and one '+measure(d.resolvedKey+.1)+' × '+measure(keyDepth(d))+' key (length × depth). Bring the socket openings together and press the key in flat by hand.'
   files[prefix+'PRINT.txt']=strToU8('Center the plate and print at 100% in mm using the settings planned for the full set. '+pose+'\n'+instructions+' Stop if the plastic binds or whitens. Check for rocking and sideways play. This sample tests the joint only.'+materialNote)
   const file=zipSync(files,{level:4})
   return postMessage({id,mode,file},[file.buffer])
  }
  // The default print download needs the combined plates only. Keep just
  // one plate's individual STLs at a time and release its meshes as we go.
  if(mode==='kit'&&!stock&&lean){
   const files={'design.hex.json':strToU8(designJSON(design))}
   const key=!builtIn&&edges.length?build(d):null
   const keySTL=key&&binary(key),tiles=[]
   const {bins}=layoutPlan
   for(const [i,bin] of bins.entries()){
    if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Building plate '+(i+1)+' / '+bins.length})
    for(const {id} of bin.items){
     if(!id)continue
     const t=parts[id-1],mesh=meshFor(meshKey(d,t),d,t,build)
     tiles[t.i]=binary(mesh,t.face?0:t.h)
    }
    files['plates/plate-'+String(i+1).padStart(2,'0')+'.stl']=plateSTL(bin,tiles,keySTL,d)
    tiles.length=0
   }
   if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Preparing build guide…'})
   files['Build guide.pdf']=guidePDF()
   kit.verify(files)
   const named=Object.fromEntries(Object.entries(files).map(([path,bytes])=>[kit.path(path,prefix),bytes]))
   return sendKit(named)
  }
  if(mode==='preview'){
   // Let edits cancel stale CAD work between tiles. Only finished previews
   // reach the renderer. Kit generation and guide exports are independent.
   const meshes=[]
   let next=performance.now()+45
   for(const t of parts){
    if(performance.now()>=next){
     await new Promise(done=>setTimeout(done,0))
     next=performance.now()+45
    }
    if(preview!==previewRun)return postMessage({mode,id,cancelled:true})
    const part=previewPart(check,t),key=meshKey(part,t)
    meshes.push(known?.[t.i]===key?null:meshFor(key,part,t,build))
   }
   // Loose printed keys have a snug offset made by the CAD kernel. Send
   // the one shared outline so every preview instance matches the STL.
   const keyPath=!stock&&!builtIn&&edges.length?build.keyPath(d):undefined
   return postMessage({mode,id,meshes,keyPath})
  }
  const pieces=[]
  const meshes=parts.map(t=>{
   if(panel&&references){
    pieces[t.i]=[]
    return build(d,t,pieces[t.i],false,list.tiles[t.i])
   }
   return meshFor(meshKey(d,t),d,t,build)
  })
  const keyMesh=!stock&&!builtIn&&edges.length?build(d):null
  const files={'design.hex.json':strToU8(designJSON(design))}
  if(!lean)Object.assign(files,{
  'front.svg':strToU8(map(d,parts,false)),'underside.svg':strToU8(map(d,parts,true)),
  'tiles.csv':strToU8('tile,q,r,'+(d.rimDown?'min_face_mm,max_face_mm':'height_mm')+',neighbors\n'+parts.map(t=>[
   t.i+1,t.q,t.r,...(t.face?[t.face.low,t.face.high].map(v=>+v.toFixed(5)):[t.h]),
   edges.filter(([a,b])=>a===t.i||b===t.i).map(([a,b])=>1+(a===t.i?b:a)).join(' ')
  ].join(',')).join('\n'))})
  const families=panel&&!lean?panelFamilies(parts):[]
  const groups=lean?[]:panel?families.map(family=>({part:family[0].tile,family})):bodyGroups(parts)
  if(!lean&&d.layout==='voronoi'&&d.bevel_enabled&&d.bevel_width){
   const rows=['tile,from_x_mm,from_y_mm,to_x_mm,to_y_mm,normal_width_mm,height_mm']
   for(const t of parts)bevelWidths(d,t).forEach((width,i)=>{
    rows.push([t.i+1,...[...t.points[i],...t.points[(i+1)%t.n],width,t.face?.bevel?.height??d.bevel_height].map(n=>+n.toFixed(5))].join(','))
   })
   files['bevels.csv']=strToU8(rows.join('\n'))
  }
  const patterns=production&&lean?{groups:patternsFor(d,job,inch)}:panel||manual?templates(d,job,inch,stem):null
  const drawingOptions={...d,inch}
  if(panel&&references)files['Workshop summary.txt']=strToU8(d.name+' / Workshop summary\n\n'+estimate(d,{parts,edges},inch,plan).join('\n\n'))
  const sheets=lean?[]:[assembly(drawingOptions,parts,edges.length,groups.length)]
  if(!lean)files['drawings/000-assembly.svg']=strToU8(sheets[0])
  const pages=['<img alt="Assembly" src="drawings/000-assembly.svg">']
  if(u&&edges.length){
   function addKeyPage(name,svg){
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="Key assembly" src="drawings/'+name+'.svg">')
   }
   if(!lean&&d.uCount)addKeyPage('001-u-key-assembly',forkSheet(drawingOptions,d.uCount))
   if(!lean&&d.flatCount)addKeyPage('001-flat-key-assembly',forkSheet(forKey(drawingOptions,true),d.flatCount))
   if(!lean&&(d.flatCount&&d.uCount||d.plan.some(p=>p.bridge)))
    keySchedules(d).forEach((svg,i)=>addKeyPage('key-schedule-'+(i+1),svg))
   files['key-schedule.csv']=strToU8(['key,profile,wall_a,wall_b,only_link',...d.plan.map(p=>
    [p.id,p.flat?'flat':'u',panelID(p.i+1,p.a.side+1),panelID(p.j+1,p.b.side+1),p.bridge?'yes':'no'].join(','))].join('\n'))
  }
  if(!lean&&u&&edges.length&&d.sheetMode!=='cnc')for(const [i,svg] of blankSheets(patterns.walls,drawingOptions).entries()){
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
  }catch{
   if(globalThis.localCAD)throw Error('Could not load the local CNC engine. Keep the local folder together or rebuild the studio.')
   throw Error('Could not load the CAD engine. Check your connection and reload to retry. Your design is still here.')
  }
  async function saveCAD(name,items){
   try{
    const {bytes}=await step.writeSTEP(items)
    files['step/'+name+'.step']=bytes
   }catch(err){throw Error('STEP failed for '+name+'. '+String(err))}
  }
  for(const [i,t] of parts.entries()){
   const name=tileName(i+1)
   if(!stock||references)files[name+'.stl']=binary(meshes[i],t.face?0:t.h)
   if(!profiles)continue
   if(cnc){
    if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Building STEP '+(i+1)+' / '+parts.length})
    const items=partsForCAM(d,t,meshes[i],list.tiles[i])
    if(!panel||references)await saveCAD(name,items)
    for(const item of items){
     if(item.name?.startsWith('block-')){
      sheetParts.set('P'+(i+1)+'-'+(item.pockets[0].seat.side+1),item)
      continue
     }
     sheetParts?.set(item.wall?item.name:(item.name==='cap'?'C':'B')+(i+1),item)
     if(lean)continue
     const path=item.wall?'wall-faces/'+item.name:'profiles/'+name+(panel?'-'+item.name:'')
     files[path+'.dxf']=strToU8(camDXF(item,panel&&!item.wall?cutFrame(t).rotate:null))
    }
    if(open&&!u&&t.sides.length)files['profiles/'+name+'-rim.dxf']=strToU8(camDXF({path:t.points,pockets:items.filter(p=>p.wall).flatMap(p=>p.pockets||[])}).replace('CUT_OUTSIDE','REF_RIM_DO_NOT_CUT'))
    if(!references)continue
   }
   const markZ=!d.numbers?Infinity:open?t.h-cap+.6:(stock||t.face) ? .6:t.h-1.8
   const layers=cnc?null:views(meshes[i],0,markZ,t.face)
   if(panel){
    for(const {name:piece,mesh} of pieces[i]){
     if(references)files['components/'+name+'/'+piece+'.stl']=binary(mesh,t.h)
     if(piece==='cap'&&!cnc){
      const capViews=views(mesh,t.h-cap)
      const blank=list.tiles[t.i].panels[0].points
      const {rotate}=cutFrame(t),edges=lines=>lines.map(pair=>pair.map(rotate))
      files['profiles/'+name+'-cap.dxf']=strToU8(profileDXF(blank.map(rotate),{top:edges(capViews.top),base:edges(capViews.base),marks:open&&d.numbers?edges(capViews.marks):[]}))
     }
    }
   }
   if(panel)pieces[i]=null
   if(!cnc)files['profiles/'+name+'.dxf']=strToU8(profileDXF(t.points,layers))
  }
  if(!lean)for(const {part:t,copies,family} of groups){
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
   // A generic center target would misrepresent a shifted or omitted ID.
   // For such groups draw each printed mesh with its actual engraving.
   if(!stock&&d.numbers&&copies.length>1&&copies.some(({id})=>parts[id-1].printMark!==undefined)){
    for(const {id} of copies){
     const member=parts[id-1],name=tileName(id)
     sheet(name,meshes[id-1],member)
     index.push([name,1,id,name+'.stl',member.printMark===null?'':markAngle(sheetFrame(member),0)].join(','))
    }
    continue
   }
   const mesh=copies.length>1&&d.numbers?build({...d,numbers:false},t):meshes[t.i]
   for(let j=0;j<copies.length;j+=7){
    const batch=copies.slice(j,j+7)
    const name=copies.length===1?tileName(t.i+1):'body-'+String(t.i+1).padStart(3,'0')+(copies.length>7?'-'+(1+j/7):'')
    sheet(name,mesh,t,copies.length>1?batch:undefined)
    for(const {id,angle} of batch)index.push([name,batch.length,id,tileName(id)+'.stl',d.numbers&&parts[id-1].printMark!==null?markAngle(sheetFrame(t),angle):''].join(','))
   }
  }
  if(!builtIn&&edges.length)for(const flat of u?[false,true]:[false]){
   const quantity=u?(flat?d.flatCount:d.uCount):edges.length
   if(!quantity)continue
   const opts=forKey(d,flat),mesh=keyMesh||(!lean?build(opts):null)
   const keyName=flat?'flat-key':u?'u-key':straight(d)?'straight-key':'butterfly-key'
   if(!stock||references)files[keyName+'.stl']=binary(mesh)
   if(cnc){
    const item=keyPart(opts)
    if(!panel||references)await saveCAD(keyName,[item])
    if(u)for(const p of d.plan)if(p.flat===flat)sheetParts.set(p.id,item)
   }
   if(!lean)sheet(keyName,mesh,null,null,forKey(drawingOptions,flat),quantity)
   index.push(keyName+','+quantity+',,'+keyName+'.stl,')
  }
  if(!stock){
   const {bins}=layoutPlan
   const tiles=parts.map(t=>files[tileName(t.i+1)+'.stl'])
   for(const [i,bin] of bins.entries()){
    const name='plate-'+String(i+1).padStart(2,'0')+'.stl'
    files['plates/'+name]=plateSTL(bin,tiles,files['butterfly-key.stl'],d)
   }
  }
  if(panel&&(!production||references||blocksNeeded&&edges.length)){
   const seats=['tile,reference_side,center_from_left_mm,'+(open?'depth_from_rim_mm':'depth_from_base_underside_mm')+',key'+(u?',slot_width_mm':'')+',cut_in']
   const blocks=[(production?'id,':'')+'tile,side,center_from_left_mm,width_mm,depth_mm,height_mm']
   const rows=['tile,piece,outer_mm,inner_mm,height_mm,left_from_square_deg,right_from_square_deg,thickness_mm']
   for(const {t,panels,pads,seats:locations,walls} of list.tiles){
    for(const p of panels)rows.push([t.i+1,p.kind,'','','','','',p.stock].join(','))
    for(const b of locations)seats.push([t.i+1,panelID(t.i+1,b.side+1),+b.offset.toFixed(5),u?f.depth:keyDepth(d),u?(d.flatSides[t.i].has(b.side)?'flat-key':'u-key'):straight(d)?'straight':'butterfly',...(u?[f.slot]:[]),open?'rim':'base'].join(','))
    for(const p of pads){
     blocks.push([...(production?[p.id]:[]),p.tile,panelID(p.tile,p.side+1),+p.seat.offset.toFixed(5),p.w,+p.stock.toFixed(5),p.h].join(','))
     rows.push([p.tile,p.localName,p.w,p.w,p.h,0,0,+p.stock.toFixed(5)].join(','))
    }
    walls.forEach(({id:label,wall:s,seat})=>{
     if(u&&profiles&&!cnc){
      const x=seat?.offset
      const face=[[0,0],...(seat?[[x-f.slot/2,0],[x-f.slot/2,f.depth],[x+f.slot/2,f.depth],[x+f.slot/2,0]]:[]),[s.length,0],[s.length,s.h],[0,s.h]]
      files['wall-faces/'+label+'.dxf']=strToU8(profileDXF(face,{top:[],base:[],label}))
     }
     rows.push([t.i+1,label,...[s.length,s.short,s.h,s.left,s.right,d.thickness].map(v=>+v.toFixed(5))].join(','))
     if(profiles&&!cnc)files['profiles/'+label+'.dxf']=strToU8(profileDXF(s.profile,{top:[],base:[],label}))
    })
   }
   const rank=new Map((patterns.walls||[]).flatMap((g,i)=>g.ids.map(id=>[id,i])))
   const order=row=>rank.get(row.split(',')[1])??Infinity
   for(const table of [rows,seats]){
    const header=table.shift()
    table.sort((a,b)=>order(a)-order(b))
    table.unshift(header)
   }
   if(!u&&list.keys.length){
    const key=list.keys[0]
    rows.push([(straight(d)?'Straight':'Butterfly')+' key x '+list.keys.length,key.variant+'-key',key.w,'',key.h,0,0,key.stock].join(','))
   }
   if(u&&d.uCount)rows.push(['U-key x '+d.uCount,'u-key',f.width,f.gap,f.height,0,0,f.keyStock].join(','))
   if(u&&d.flatCount)rows.push(['Flat key x '+d.flatCount,'flat-key',fork(forKey(d,true)).width,'',f.web,0,0,f.keyStock].join(','))
   files['seats.csv']=strToU8(seats.join('\n'))
   if(blocksNeeded&&edges.length)files['blocks.csv']=strToU8(blocks.join('\n'))
   files['cuts.csv']=strToU8(rows.map((r,i)=>r+','+(i?r.includes('key,')?'':style:'top_joint')+','+(i?(style==='miter'&&!/,(base|block-|u-key|flat-key|butterfly-key|straight-key)/.test(r)?45:0):'lid_or_wall_top_cut_deg')).join('\n'))
  }
  if(inch)for(const filename of ['cuts.csv','seats.csv','blocks.csv','tiles.csv','bevels.csv']){
   if(!files[filename])continue
   const [head,...rows]=new TextDecoder().decode(files[filename]).split('\n')
   const columns=head.split(',')
   files[filename]=strToU8([head.replaceAll('_mm','_in'),...rows.map(row=>row.split(',').map((v,i)=>v&&columns[i]?.endsWith('_mm')?+(Number(v)/25.4).toFixed(6):v).join(','))].join('\n'))
  }
  files['parts.csv']=strToU8(index.join('\n'))
  if(patterns?.pdf){
   files['Templates - Letter.pdf']=patterns.pdf
   files['Pattern index.csv']=strToU8(patterns.csv)
  }
  if(production){
   const finished=await finishSheets(plan,sheetParts,step.writeSTEP,(n,i,count)=>{
    if(typeof self!=='undefined')postMessage({mode:'progress',id,progress:'Nesting board '+n+' / '+plan.bins.length+' · '+i+' of '+count})
   })
   for(const [name,contents] of Object.entries(finished))files['finish/'+name]=typeof contents==='string'?strToU8(contents):contents
  }
  if(panel&&!lean){
   for(const [i,svg] of wallSheets(patterns.walls,drawingOptions).entries()){
    const name='wall-details-'+String(i+1).padStart(3,'0')
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="Wall details" src="drawings/'+name+'.svg">')
   }
   const layout=sheetFiles(plan,inch,references,sheetParts)
   for(const [name,svg] of layout.pages){
    sheets.push(svg)
    files['drawings/'+name+'.svg']=strToU8(svg)
    pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
   }
   for(const [name,contents] of Object.entries(layout.files))if(profiles||name.endsWith('.csv'))files['sheet-layout/'+name]=strToU8(contents)
  }
  files['Build guide.pdf']=guidePDF(patterns?.groups)
  if(!lean)files['Drawing set.pdf']=drawingPDF(sheets)
  if(!lean)files['Drawing set.html']=strToU8(`<!doctype html><meta charset="utf-8"><title>Hex Studio drawings</title>
   <style>body{background:#26323c;color:white;font:16px system-ui;margin:auto;max-width:1100px;padding:16px}
   img{display:block;width:100%;margin:18px auto} @page{size:A4 landscape;margin:6mm}
   @media print{body{padding:0;background:white}header{display:none}img{width:96%;height:185mm;object-fit:contain;margin:0 auto;break-inside:avoid}img+img{break-before:page}}</style>
   <header><h1>Hex Studio / ${pages.length} sheets</h1>Print or save as PDF in landscape. Dimensions in ${inch?'inches unless marked. DXF and STL geometry stays in millimeters':'mm, rounded to 0.01'}. Red lines mark dimensions and the section plane. Grey underside lines show interior levels.
   ${panel?'<p>Vertical joints join mitered sides. Horizontal joints seat the cap and any base. Teal section lines show contact surfaces. Import each tile’s components together at their saved positions for a separate-piece model.</p>':''}
   <p>Matching bodies share a drawing. See parts.csv for the sheet for each tile. Use one of each tile. Hold the part as shown in view 02. Rotate only the ID. CW means clockwise and CCW means counterclockwise.</p>
   ${cnc?'<p>STEP and DXF coordinates are in millimeters. Read the Start here file for setup directions. Ignore REF layers.</p>':d.rimDown?'<p>Curved faces up. The STL defines the surface. DXFs show plan outlines and rim details only.</p>':'<p>DXF profiles are 1:1 in assembled XY, viewed from above. Isolate one layer at a time. STOCK is the nominal closed outline. FACE and BASE are separate surface boundaries and can overlap STOCK. Flip Y for the face-down tile STL. These are references, not toolpaths. Confirm depth, fit, cutter radii and access before machining.</p>'}</header>`+pages.join(''))
  const named={}

  kit.verify(files)
  for(const [path,bytes] of Object.entries(files)){
   const dest=kit.path(path,prefix)
   if(!kit.keep(dest))continue
   let data=bytes
   if(path==='Drawing set.html'||path==='parts.csv'){
    let s=new TextDecoder().decode(bytes)
    if(path==='Drawing set.html')s=s.replaceAll('src="drawings/','src="drawings/'+prefix).replace('See parts.csv','See '+prefix+'parts.csv')
    if(path==='parts.csv')s=s.split('\n').map((row,i)=>{
     if(!i)return row
     const cols=row.split(',')
     cols[0]=prefix+cols[0]
     cols[3]=kit.path(cols[3],prefix)
     return cols.join(',')
    }).join('\n')
    data=strToU8(s)
   }
   named[dest]=data
  }
  let warning
  if(panel&&aids){
   let benchSource
   try{benchSource=await viewerSource()}
   catch{warning='Kit downloaded with jig STLs. The optional 3D viewer could not be included.'}
   const result=aidFiles(build,{...d,inch},{parts,edges},patterns.groups,prefix,plan)
   const {files}=result
   if(benchSource)files[prefix+'Jig bench.html']=strToU8(inspector(result,benchSource))
   else if(warning)files[prefix+'Jig bench.html']=strToU8('<!doctype html><meta charset="utf-8"><title>Hex Studio · Jig bench</title><p>The viewer was unavailable during export. Open the STL files in your slicer, or save your design and reload Hex Studio to try the 3D viewer again.</p>')
   for(const [name,bytes] of Object.entries(files))named['05 - Printable shop aids/'+name]=bytes
  }
  sendKit(named,warning)
  function sendKit(contents,warning){
   // Some ZIP readers use insertion order instead of sorting names.
   const entries=Object.fromEntries(Object.entries(contents).sort(([a],[b])=>a.localeCompare(b)))
   const file=zipSync(entries,{level:4});postMessage({id,mode,file,warning},[file.buffer])
  }
 }catch(e){postMessage({id,mode,error:String(e)})}
}
