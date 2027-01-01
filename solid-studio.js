import {createSolidView} from './solid-view.js'
import {mountSolidControls} from './solid-ui.js'
import {buttons,pressed,numberField,fillRange} from './solid-fields.js'
import {solidCatalog,solidMaxThickness,solidEdgeRatio} from './solid-geometry.js'
import {solidColors} from './solid-colors.js'
import {solidPreset,solidLimits,solidMeasure,solidDimensions,solidName,faceID,partID,quillLimits,restoreSolid,solidThumbnail} from './solid-project.js'
import {formBuilder,studies,repeatFaces,buildSolid} from './solid-form.js'
import {solidPlan,groupsOf,bevelRange} from './solid-plan.js'
import {plateDiagram,panelDiagram} from './solid-diagrams.js'
import {pieceLab} from './solid-lab.js'
import {createPiecePreview} from './solid-piece.js'
import {snapPanel} from './solid-snap-panel.js'
import {quillView} from './solid-quill-view.js'
import {isQuills,quillDesign,studioExample,displayDesign,editableDesign} from './solid-design.js'
import {snapSize,quillGroups} from './solid-snap.js'
import {minimumAltitude} from './solid-ring.js'
import {braceInfo} from './solid-support.js'
import {historyFor} from './editor.js'
import {storagePrefix} from './settings.js'
import {defaultMargin,printBed} from './printer-bed.js'
import {newProject} from './versions.js'

const $=id=>document.getElementById(id)
const p=id=>$('poly'+id)
const write=(id,text)=>{if(p(id).textContent!==text)p(id).textContent=text}
const toggle=(id,show)=>{p(id).hidden=!show}
const storage=storagePrefix+'polyhedra:v1'
const plateName=(_,i)=>'Plate '+String(i+1).padStart(2,'0')+' · Panels'
const edgeRatio=d=>solidEdgeRatio(d.kind,d.trim,d.sides,d.aspect,d.angle,d.apex,d.altitude)
const counts=m=>m.faces.length+' panels · '+m.edges.length+' edges'
function printerOf(d){
 const {bed_x,bed_y,bed_z,bedMargin=defaultMargin,printer}=d
 return {bed_x,bed_y,bed_z,bedMargin,printer}
}
function dl(el,rows){
 const stats=document.createElement('dl')
 for(const [name,value] of rows){
  const key=document.createElement('dt'),val=document.createElement('dd')
  key.textContent=name;val.textContent=value
  stats.append(key,val)
 }
 el.replaceChildren(stats)
}

export function solidStudio({worker,download,message,bed,inches,setUnits,hideRelief,showRelief,gridSettings,switchStage,showAngle}){
 mountSolidControls()
 let d,model,project,view,plan,lastDoc,lastInch
 let active=false,selected=null,tab='Shape',viewer='form',labels=false,byEdge=false
 let saveTimer,gesture,playFrame,lastTime,step=0,serial=0,pending=null,copies=30,dirty=false,angle='Angle'
 const draft=()=>({doc:d,project,surface:d.palette})
 const history=historyFor(draft),builder=formBuilder(),build=doc=>builder(displayDesign(doc))
 const integrated=()=>isQuills(d)
 const total=()=>model.faces.length
 const angleChanged=value=>{angle=value;if(active)showAngle(value)}
 const onOrbit=()=>angleChanged('')
 function fit(name){
  if(name)angleChanged(name)
  view?.fit(name)
 }
 const measure=v=>solidMeasure(v,inches())
 const problem=msg=>{write('Notice',msg);toggle('Notice',!!msg)}
 const tabButtons=buttons('[data-poly-tab]',btn=>setTab(btn.dataset.polyTab))
 const modes=buttons('[data-viewer]',btn=>mode(btn.dataset.viewer))
 const sizeButtons=buttons('[data-size-by]',btn=>{byEdge=btn.dataset.sizeBy==='edge';sync()})
 const methods=buttons('#polyMethods button',btn=>edit({method:btn.dataset.method}))
 const lab=pieceLab({inches,choose:doc=>load(doc,true)})
 const snap=snapPanel(worker,download,()=>setTab('Build'),message)
 const quills=quillView(p('Canvas'),worker,pick,onOrbit,text=>{
  write('Loading',text);toggle('Loading',!!text)
 })
 const chooseCopies=buttons('[data-copies]',btn=>{
  pause();selected=null;copies=+btn.dataset.copies
  if(viewer==='assemble'||copies===1)viewer='form'
  angleChanged(copies===30?'Angle':'')
  sync()
 })
 const fields={}
 const disposeGesture=()=>{gesture=null}
 const activeFace=()=>model.faces[(selected||1)-1]
 function planNow(){
  if(lastDoc!==d||lastInch!==inches()){
   plan=solidPlan(displayDesign(d),model,inches())
   lastDoc=d;lastInch=inches()
  }
  return plan
 }
 function persist(force=false){
  clearTimeout(saveTimer)
  if(!d)return false
  if(!dirty&&!force)return true
  try{
   localStorage.setItem(storage,JSON.stringify({doc:d,project}))
   dirty=false
   write('Saved','Draft saved on this device')
   return true
  }catch{
   write('Saved','Draft unavailable · Download a copy')
   return false
  }
 }
 function schedule(){
  dirty=true
  clearTimeout(saveTimer)
  write('Saved','Saving draft…')
  saveTimer=setTimeout(persist,250)
 }
 function change(next,key,restoreProject){
  let m
  next=editableDesign(next)
  try{m=build(next)}
  catch(error){
   let advice=''
   try{
    const limit=solidMaxThickness(next)
    if(next.thickness>limit)advice=limit>=1?' Use '+measure(Math.min(40,limit))+' or thinner, or increase diameter.':' Increase the shell diameter.'
   }catch{}
   problem(error.message+advice)
   return false
  }
  if(!key||gesture!==key)history.remember()
  gesture=key
  if(restoreProject)project=restoreProject
  d=next;model=m
  problem('')
  if(selected>model.faces.length)selected=null
  if(step>total())step=total()
  schedule()
  return true
 }
 function edit(patch,key){
  const ok=change({...d,...patch},key)
  sync()
  return ok
 }
 function back(reverse){
  const state=history.move(reverse)
  if(!state)return
  disposeGesture()
  const prev=d
  d=state.doc.doc;project=state.doc.project;model=build(d)
  if(prev.kind!==d.kind||prev.sides!==d.sides||isQuills(prev)!==integrated()){selected=null;copies=30;byEdge=false;viewer='form';step=0}
  step=Math.min(step,total())
  pause();problem('');schedule();sync()
 }
 function load(next,fresh=false,openTab='Shape',meta){
  pause();disposeGesture();next=editableDesign(next)
  const id=meta?.project||newProject()
  if(!d){model=build(next);d=next;project=id}
  else if(!change(next,null,id))return false
  byEdge=false;selected=null;step=0;viewer='form';tab=openTab
  p('Brush').checked=false
  copies=30;angleChanged('Angle')
  if(fresh)schedule()
  sync()
  view.reset()
  top()
  return true
 }
 function route(on){
  const url=new URL(location.href)
  url.searchParams.delete('assembly')
  if(on)url.searchParams.set('polyhedra','')
  else url.searchParams.delete('polyhedra')
  try{window.history.replaceState(null,'',url)}catch{}
  pressed($('switchSolid'),on)
  pressed($('switchRelief'),!on)
  switchStage(on)
  if(!on)$('export').setAttribute('aria-controls','exportDialog')
  $('reliefStudio').hidden=on;p('Studio').hidden=!on
 }
 function enter(){
  if(active)return
  hideRelief();active=true;route(true)
  if(!p('Favorites').childElementCount)favorites()
 }
 function recovery(){
  if(d)return draft()
  try{
   const saved=JSON.parse(localStorage.getItem(storage))
   if(saved?.doc){
    const doc=restoreSolid(saved.doc)
    const id=typeof saved.project==='string'&&saved.project.length?saved.project:newProject()
    return {doc,project:id,surface:doc.palette}
   }
  }catch{message('Could not restore this solid. Your saved versions are in Open.')}
 }
 function hydrate(){
  if(d)return
  const saved=recovery()
  if(!saved)return
  load(saved.doc,false,'Shape',saved)
  write('Saved','Draft restored from this device')
 }
 function start(id){
  enter();hydrate()
  if(id==='quills-snap')id='quills'
  if(id&&(solidPreset(id)||studies.some(s=>s.id===id))){
   const prior=!!d
   load(studioExample(id,d||bed(),inches()),false)
   // Looking at a shared example should leave a saved draft intact.
   clearTimeout(saveTimer);dirty=false
   write('Saved',prior?'Example · Undo to return to your draft':'Example · Edit or save to keep it')
  }
  else if(!d){
   load(studioExample('quills',bed(),inches()),false)
   write('Saved','New design · Save to keep a version')
  }
  else sync()
  if(id==='piece')lab.open(d)
 }
 function open(doc,meta,recovered=true){
  const next=restoreSolid(doc)
  enter();hydrate()
  load(next,true,'Shape',meta)
  message((meta?.version?'Opened version '+meta.version:'Opened '+d.name)+(recovered?'':' · Draft storage unavailable')+(history.canUndo?' · Undo to return':''))
 }
 function leave(){
  if(!active)return
  pause();persist();disposeGesture()
  active=false;route(false);showRelief()
 }
 $('switchSolid').onclick=()=>{if(!active)start()}
 $('switchRelief').onclick=leave
 $('browseSolids').onclick=()=>{$('library').close();start()}
 function saveOnLeave(){
  if(!active)return
  if(document.activeElement?.matches('#polyOptions input[type=text],#polyName'))document.activeElement.blur()
  pause();persist()
 }
 window.addEventListener('pagehide',saveOnLeave)
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)saveOnLeave()
 })
 function keys(e){
  const key=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey
  if(document.querySelector('dialog[open]')){
   if(cmd&&['o','s'].includes(key))e.preventDefault()
   return
  }
  if(cmd&&['o','s'].includes(key)){
   e.preventDefault()
   if(e.target.matches('input[type=text],#polyName'))e.target.blur()
   $(key==='o'?'open':'save').click()
   return
  }
  if(e.target.matches('textarea,select,input:not([type=range],[type=checkbox])'))return
  if(cmd){
   const b={z:e.shiftKey?'redo':'undo',y:'redo'}[key]
   if(b){e.preventDefault();$(b).click()}
  }else if(key==='f')fit()
  else if(key==='escape')pick(null)
  else if(key==='f1'){e.preventDefault();$('help').click()}
 }
 function top(){
  p('Scroll').scrollTop=0
  p('Options').scrollTop=0
 }
 function setTab(name){
  tab=name
  if(name==='Build'&&copies!==30){copies=30;selected=null;angleChanged('Angle')}
  sync();top()
 }
 const setInch=value=>{setUnits(value);sync()}
 p('In').onclick=()=>setInch(true)
 p('MM').onclick=()=>setInch(false)
 p('Name').onchange=()=>{
  const name=p('Name').value.replace(/[\u0000-\u001f]+/g,' ').trim()
  if(name&&name!==d.name)edit({name})
  p('Name').value=d.name
 }
 p('Name').onkeydown=e=>{if(e.key==='Enter')p('Name').blur()}
 p('Piece').onclick=p('New').onclick=()=>lab.open(d)
 p('LabQuills').onclick=()=>{p('Lab').close();load(studioExample('quills',d,inches()),true)}
 function preview(id,study=false){
  const doc=studioExample(id,{},true),m=buildSolid(displayDesign(doc))
  const btn=document.createElement('button')
  btn.dataset.solid=id
  const label=document.createElement('span')
  label.textContent=doc.name
  if(!study){
   const small=document.createElement('small')
   small.textContent=id==='quills'?'30 snap-in pieces':solidPreset(id).family==='Custom'?'Adjustable':m.faces.length+' faces'
   label.append(small)
  }
  btn.append(solidThumbnail(m,doc),label)
  btn.onclick=()=>{
   p('Library').close()
   load(studioExample(id,d,inches()),true)
  }
  return btn
 }
 function favorites(){
  for(const id of ['quills','lantern','tide'])p('Favorites').append(preview(id,true))
 }
 function catalog(){
  if(!p('Choices').childElementCount){
   const heading=document.createElement('h3')
   heading.textContent='Repeating pieces'
   p('Choices').append(heading,preview('quills'))
   for(const family of ['Custom','Diamonds','Platonic','Mixed','Truncated']){
    const title=document.createElement('h3')
    title.textContent=family==='Custom'?'Adjustable forms':family
    p('Choices').append(title)
    for(const s of solidCatalog.filter(s=>s.family===family))p('Choices').append(preview(s.id))
   }
  }
  for(const btn of p('Choices').querySelectorAll('button'))pressed(btn,btn.dataset.solid===(quillDesign(d)?'quills':d.kind))
  p('Library').showModal()
 }
 p('Catalog').onclick=p('Choose').onclick=catalog
 for(const [modal,close] of [['Library','CatalogClose'],['Review','ReviewClose']]){
  p(close).onclick=()=>p(modal).close()
  p(modal).onclick=e=>{if(e.target===p(modal))p(modal).close()}
 }
 p('Uniform').onclick=()=>edit({trim:solidPreset(d.kind).trim})
 for(const k of ['size','thickness','gap','trim','sides','aspect','angle','apex','altitude','light','bed_x','bed_y','bed_z','bedMargin','quillRise','quillTip']){
  fields[k]=numberField(k,inches,(v,key)=>{
   if(v==null)return disposeGesture()
   if(k==='quillRise'||k==='quillTip')return edit({quill:{...d.quill,[k==='quillRise'?'rise':'tip']:v}},key)
   if(k==='size'&&byEdge)v=Math.max(40,Math.min(1200,v/edgeRatio(d)))
   const patch={[k]:v}
   if(k==='sides'&&v!==d.sides){
    patch.colors={};patch.heights={}
   }
   if(d.apex&&(k==='apex'||k==='sides')){
    const min=minimumAltitude(patch.apex??d.apex,patch.sides??d.sides)
    if(min>d.altitude)patch.altitude=Math.ceil(min*100)/100
   }
   if(byEdge&&['trim','aspect','sides','angle','apex','altitude'].includes(k)){
    patch.size=d.size*edgeRatio(d)/edgeRatio({...d,...patch})
    if(patch.size<40||patch.size>1200){
     problem('Holding this edge length would exceed the size range. Switch to Diameter.')
     sync();return
    }
   }
   if(k==='sides'&&v!==d.sides){
    const cleared=Object.keys(d.colors).length+Object.keys(d.heights).length
    if(change({...d,...patch},key)){
     selected=null
     if(cleared)message('New face layout · Undo restores the previous face settings.')
    }
    sync();return
   }
   edit(patch,key)
  },problem)
 }
 function pick(id){
  if(!active||$('stage').classList.contains('immersive'))return
  if(viewer==='assemble')pause()
  selected=id||null
  if(id&&tab==='Finish'&&p('Brush').checked)paint([id])
  else sync()
 }
 function paint(ids,clear=false){
  const colors={...d.colors}
  for(const id of ids){
   if(clear)delete colors[id]
   else colors[id]=p('Color').value
  }
  edit({colors})
 }
 for(const [key,swatch] of Object.entries(solidColors)){
  const button=document.createElement('button'),sample=document.createElement('i')
  sample.style.background=Array.isArray(swatch)?'linear-gradient(125deg,'+swatch.join(',')+')':swatch
  button.append(sample,key[0].toUpperCase()+key.slice(1))
  button.dataset.palette=key
  button.onclick=()=>edit({palette:key})
  p('Palettes').append(button)
 }
 p('Apply').onclick=()=>paint([activeFace().id])
 p('Group').onclick=()=>paint(repeatFaces(model,activeFace().id,'group'))
 p('Erase').onclick=()=>paint([activeFace().id],true)
 p('EraseAll').onclick=()=>edit({colors:{}})
 p('Pick').onchange=()=>pick(+p('Pick').value)
 p('Focus').onclick=()=>{angleChanged('');view.focus(selected)}
 p('Deselect').onclick=()=>pick(null)
 let inspector,diagramFace,diagramUnits,pickSignature
 function detail(){
  const face=activeFace()
  write('InspectorTitle',integrated()?'Quill detail':'Panel detail')
  p('Deselect').hidden=!selected
  const signature=[model.kind,total(),integrated(),copies].join('/')
  if(pickSignature!==signature){
   pickSignature=signature
   p('Pick').replaceChildren(new Option('Select a face',''))
   const ids=integrated()?quillGroups(model)[copies]:null
   for(const f of model.faces)if(!ids||ids.includes(f.id))p('Pick').add(new Option(faceID(f.id)+(ids?'':' · '+f.outline.length+' sides'),f.id))
  }
  p('Pick').value=selected||''
  p('Focus').disabled=!selected
  const detail=p('Detail')
  toggle('Unit',!!selected&&!integrated())
  if(integrated()){
   diagramFace=null;detail.replaceChildren()
   if(selected)dl(detail,[['Seat',faceID(selected)],['Piece height',measure(d.quill.rise+d.thickness)],['Tip width',+(100*d.quill.tip).toFixed(2)+'%']])
   return
  }
  if(!selected){diagramFace=null;detail.replaceChildren();return}
  inspector??=createPiecePreview(p('Unit'))
  inspector.update(model,d,selected)
  if(diagramFace===face&&diagramUnits===inches())return
  diagramFace=face;diagramUnits=inches()
  detail.replaceChildren(panelDiagram(model,face,inches(),id=>{pick(id);view.focus(id)}))
 }
 function updateView(){
  const options={selected,labels,step:viewer==='assemble'?step:null,grid:{...gridSettings,inch:inches()},
   explode:viewer==='explode'?p('Separation').value/100:0,palette:d.palette,colors:d.colors,light:d.light,inch:inches(),axesTop:58}
  if(integrated())view.update(d,options,copies)
  else view.update(model,{...options,support:viewer==='assemble'?supportAt(step):null})
 }
 let follow=!matchMedia('(prefers-reduced-motion: reduce)').matches,followed,braces
 function supportAt(position){
  const i=Math.floor(position)
  if(integrated()||i<=0||i>=model.faces.length-1)return
  const brace=braces?.find(b=>b.faceId===model.order[i])
  if(!brace)return
  const t=position-i
  // Never slide the support in until the panel has seated.
  return {brace,arrival:Math.min(1,t/.5),slide:Math.max(0,Math.min(1,(t-.5)/.2,(1-t)/.15)),
   action:t<.5?'join':t<.7?'insert':t<.85?'check':'remove'}
 }
 const setFollow=on=>{follow=on;pressed(p('Follow'),on);followed=null}
 setFollow(follow)
 p('Follow').onclick=()=>{setFollow(!follow);pose()}
 for(const event of ['pointerdown','wheel'])p('Canvas').addEventListener(event,()=>{
  if(viewer==='assemble')setFollow(false)
 },{passive:true})
 function caption(){
  let text=''
  if(viewer==='assemble'){
   const i=Math.floor(step),n=model.faces.length,part=i<n?model.faces[model.order[i]-1]:null
   if(!part)text='Complete'
   else if(integrated())text=i===0?'Seat the clips in the frame first':i===n-1?'Press F30 straight in between its four neighbors':'Seat '+faceID(part.id)+' from outside'
   else if(i===0)text=partID(part)+' · Exterior down on a flat board'
   else if(i===n-1)text='Close with '+partID(part)+' · Use a tape pull tab'
   else{
    const j=part.neighbors.findIndex(id=>model.order.indexOf(id)<i)
    const mate=model.faces[part.neighbors[j]-1]
    const support=supportAt(step)
    const id=support?.brace.id
    if(support?.action==='insert')text='Hold '+partID(part)+' · Slide '+id+' underneath'
    else if(support?.action==='check')text='Check '+partID(part)+' against '+id+' · Support by hand'
    else if(support?.action==='remove')text='Hold '+partID(part)+' · Slide '+id+' out'
    else text=partID(part)+' edge '+(j+1)+' → '+partID(mate)+' edge '+(mate.neighbors.indexOf(part.id)+1)+
     (id?' · Then brace with '+id:i===1?' · Brace the joint':'')
   }
   if(follow&&i!==followed){
    followed=i
    if(integrated()&&part){angleChanged('');view.follow(part.id,i===0||i===n-1)}
    else if(i===0){view.reset();angleChanged('Angle')}
    else if(part)view.follow(part.id,i===n-1,supportAt(step)?.brace)
   }
   p('Step').max=total();p('Step').value=step
   p('Step').setAttribute('aria-valuetext',text)
   fillRange(p('Step'))
   write('Position',Math.floor(step)+' / '+total())
   p('Prev').disabled=!step;p('Next').disabled=step>=total()
  }else if(viewer==='form'){
   const hint=integrated()?({1:'Turn the quill over to inspect its socket',3:'Three wide corners meet here',5:'Five sharp corners meet here',30:'Drag to orbit · Select a quill'})[copies]:'Drag to orbit · Select a face'
   text=selected?faceID(selected):tab==='Finish'&&p('Brush').checked?'Select faces to paint':hint
  }
  write('Hint',text)
  toggle('Cue',!!text)
 }
 function pose(){updateView();caption()}
 function pause(){
  cancelAnimationFrame(playFrame)
  playFrame=null;lastTime=0
  p('Play').classList.remove('playing')
  p('Play').title='Play assembly';p('Play').setAttribute('aria-label','Play assembly')
 }
 function mode(name){
  pause();viewer=name
  if(name==='assemble'){selected=null;copies=30;step=0;followed=null}
  if(name==='explode'&&copies===1){copies=30;selected=null}
  sync()
 }
 function frame(now){
  if(!active||viewer!=='assemble'||document.hidden)return pause()
  const delay=supportAt(step)?3400:step<2||Math.floor(step)===model.faces.length-1?1750:1100
  if(lastTime)step=Math.min(total(),step+Math.min(70,now-lastTime)/delay)
  lastTime=now
  pose()
  if(step<total())playFrame=requestAnimationFrame(frame)
  else pause()
 }
 function play(){
  if(playFrame)return pause()
  if(step===total())step=0
  p('Play').classList.add('playing');p('Play').title='Pause assembly'
  p('Play').setAttribute('aria-label','Pause assembly')
  playFrame=requestAnimationFrame(frame)
 }
 function seek(value){
  pause();step=Math.min(total(),Math.max(0,value));pose()
 }
 p('Step').oninput=()=>seek(+p('Step').value)
 p('Prev').onclick=()=>{
  const i=Math.ceil(step)-1
  seek(supportAt(i)&&step>i+.78?i+.78:i)
 }
 p('Next').onclick=()=>{
  const i=Math.floor(step)
  seek(supportAt(i)&&step<i+.78?i+.78:i+1)
 }
 p('Play').onclick=play
 p('Last').onclick=p('Closure').onclick=()=>{
  mode('assemble');seek(model.faces.length-1)
  if(!follow)view.follow(model.order.at(-1),true)
 }
 p('Separation').oninput=()=>{fillRange(p('Separation'));pose()}
 p('Labels').onchange=()=>{labels=p('Labels').checked;updateView()}
 p('ByColor').onchange=()=>edit({byColor:p('ByColor').checked})
 p('Printer').onclick=()=>$('findPrinter').click()
 p('UseBed').onclick=()=>edit(printerOf(bed()))
 p('Custom').onclick=()=>{edit({printer:undefined});p('-bed_x').focus()}
 function printer(profile){
  edit({printer:profile,bed_x:profile.x,bed_y:profile.y,bed_z:profile.z})
  p('Bed').open=false
 }
 const stats=()=>[
  ['Shell',groupsOf(model).map(({face:f,count})=>count+' × '+f.group).join(' · ')],
  ['Seams',String(model.edges.length)],
  ['Bevel off square',bevelRange(model)],
  ['Panel thickness',measure(d.thickness)],
  ...(d.method==='print'&&planNow().plates.length?[['Print plates',String(plan.plates.length)]]:[])
 ]
 function buildPanel(){
  const quill=integrated()
  const {printerName,bed,issue,notice}=quill?
   {printerName:d.printer?.name||'Custom bed',bed:printBed(d),notice:'Test a single joint before printing the frame. Check support removal and clip fit.'}:planNow()
  toggle('QuillMethod',quill);toggle('Methods',!quill);toggle('PlateOptions',!quill)
  methods(btn=>btn.dataset.method===d.method)
  toggle('Print',d.method==='print');toggle('Wood',d.method==='wood')
  p('Printer').firstElementChild.textContent=printerName+' · Choose printer'
  p('ByColor').checked=d.byColor
  for(const k of ['bed_x','bed_y','bed_z','bedMargin'])fields[k](d.printer&&k!=='bedMargin'?null:d[k],solidLimits[k],'mm',.1)
  write('BedSummary',d.printer?'Bed margin':'Custom bed & margin')
  p('Custom').hidden=!d.printer
  write('Usable','Usable · '+[bed.x,bed.y,bed.z].map(v=>measure(v)).join(' × '))
  dl(p('BuildStats'),quill?[['Quills','30 identical'],['Frame','1'],['Clips','30'],['Seam gap',measure(model.gap)],['Assembled',solidDimensions(model,inches())]]:stats())
  write('Last',quill?'Check the last seat':'Check the final face')
  write('Check',issue||notice)
  p('Check').classList.toggle('error',!!issue)
 }
 function platePreview(){
  const plate=plan.plates[p('Plate').value]
  if(!plate)return
  write('PlateInfo',plate.items.length+(plate.items.length===1?' part':' parts')+(plate.color?' · '+plate.color:''))
  p('PlateDrawing').replaceChildren(plateDiagram(model,d,plate))
 }
 function enabled(){
  p('Guide').disabled=p('Kit').disabled=!!pending||!!plan?.issue
  p('Test').disabled=!!pending
 }
 function review(){
  if(!active||p('Review').open)return
  pause()
  if(quillDesign(d)&&!integrated()){
   setTab('Shape')
   problem('Quills needs a shell diameter of 180–235 mm and a base thickness of 2.4–5 mm. Adjust these values to enable the frame.')
   return
  }
  if(integrated())return snap.open(d)
  const {plates,printerName,issue,notice}=planNow()
  const print=d.method==='print'
  write('MethodTitle',print?'3D print · '+printerName:'Wood panels')
  write('ReviewTitle',d.name)
  dl(p('Summary'),[['Assembled',solidDimensions(model,inches())],...stats()])
  write('ReviewIssue',issue||notice)
  p('ReviewIssue').classList.toggle('error',!!issue)
  toggle('Map',!!plates.length&&!issue)
  p('Plate').replaceChildren(...plates.map((plate,i)=>new Option(plateName(plate,i),i)))
  p('Plate').onchange=platePreview
  if(plates.length)platePreview()
  write('ReviewText',(print?'Red marks side 1. Print the plates at 100% in mm without auto-arranging. Mark each panel as you lift it from the bed. ':
   'Trace the full-size templates onto stock. Check the scale bar first. ')+
   'Joint test includes sample bevels and support instructions.'+(print&&!issue?' Try one full panel first.':'')+' The complete kit includes the guide and editable design.')
  write('Feedback',pending?(pending.doc===d?pending.label:'Finishing the previous export…'):'')
  enabled()
  p('Review').showModal()
  p('ReviewBody').scrollTop=0
 }
 p('ReviewButton').onclick=review
 p('Edit').onclick=()=>{p('Review').close();setTab('Build')}
 for(const action of ['Guide','Kit','Test'])p(action).onclick=()=>{
  if(pending)return
  const label='Preparing '+({Guide:'the guide',Kit:'the kit',Test:'joint tests'})[action]+'…'
  pending={id:'solid:'+ ++serial,doc:d,label}
  write('Feedback',label)
  enabled()
  worker.postMessage({mode:'polyhedron',id:pending.id,d:displayDesign(d),inch:inches(),stem:action.toLowerCase()})
 }
 function receive(result){
  const {id,error,file,name}=result
  if(typeof id==='string'&&id.startsWith('solid:canvas:'))return quills.receive(result)
  if(typeof id==='string'&&id.startsWith('solid:snap:'))return snap.receive(result)
  if(!pending||pending.id!==id)return
  const prior=pending.doc!==d
  pending=null;enabled()
  if(file)download(file,name)
  const text=error?error.replace(/^Error: /,''):'Downloaded '+name
  if(p('Review').open)write('Feedback',(prior?'Previous export · ':'')+text)
  else message(text)
 }

 function shapePanel(preset){
  const quill=integrated()
  write('Choose',(quillDesign(d)?'Quills':preset.name)+'   ▾')
  toggle('QuillFields',quill)
  toggle('Clear',!quillDesign(d))
  toggle('SizeType',!quillDesign(d))
  if(quill){
   chooseCopies(btn=>+btn.dataset.copies===copies)
   fields.quillRise(d.quill.rise,quillLimits.rise,'mm',.5,32)
   fields.quillTip(d.quill.tip,quillLimits.tip,'%',.01)
  }
  const factor=byEdge?edgeRatio(d):1
  sizeButtons(btn=>btn.dataset.sizeBy===(byEdge?'edge':'size'))
  fields.size(d.size*factor,quillDesign(d)?[snapSize.min,snapSize.max]:solidLimits.size.map(v=>v*factor),'mm',.5,16)
  const kite=d.kind==='trapezohedron'
  write('-size-title',byEdge?(kite?'Pole edge':d.apex?'Base length':d.sides?'Ring edge':d.trim?'Retained edge':'Edge length'):'Shell diameter')
  write('-sides-title',kite?'Faces per tip':'Sides')
  p('-size-range').setAttribute('aria-label',p('-size-title').textContent)
  write('SizeHint',byEdge?'Shell diameter · '+measure(d.size):quillDesign(d)?'Measured across the shell, excluding the points.':'Measured across the outermost corners.')
  fields.trim(d.trim,solidLimits.trim,'%',.005)
  toggle('Truncate',!!preset.trim)
  toggle('Family',!!preset.sides)
  const ring=d.kind==='triangle-ring'
  fields.sides(d.sides,ring?[4,12]:solidLimits.sides,'',ring?2:1)
  fields.apex(d.apex,solidLimits.apex,'%',.01)
  fields.altitude(d.altitude,d.apex?[Math.ceil(minimumAltitude(d.apex,d.sides)*100)/100,2.25]:solidLimits.altitude,'×',.01)
  fields.aspect(d.aspect,solidLimits.aspect,'×',.01)
  fields.angle(d.angle,d.kind==='oblate-rhombohedron'?[60.5,90]:solidLimits.angle,'°',.1)
  write('-thickness-title',quillDesign(d)?'Base thickness':'Panel thickness')
  p('-thickness-range').setAttribute('aria-label',p('-thickness-title').textContent)
  fields.thickness(d.thickness,quillDesign(d)?[2.4,5]:solidLimits.thickness,'mm',.1,64)
  fields.gap(d.gap,solidLimits.gap,'mm',.01,512)
 }
 function finishPanel(){
  for(const btn of p('Palettes').children)pressed(btn,btn.dataset.palette===d.palette)
  fields.light(d.light,solidLimits.light,'%',.01)
  write('PaintNote',selected?'Selected · '+faceID(selected)+' · Pattern '+activeFace().group:'Select a face, or turn on Paint on click.')
  write('Group',integrated()?'All quills':'All of pattern '+activeFace().group)
  p('Apply').disabled=p('Group').disabled=!selected
  p('Erase').disabled=!d.colors[selected]
  p('EraseAll').disabled=!Object.keys(d.colors).length
 }
 function sync(){
  if(!active)return
  const preset=solidPreset(d.kind),quill=integrated()
  if(!view||quill!==(view===quills)){
   if(view===quills)quills.clear()
   else view?.dispose()
   view=quill?quills:createSolidView(p('Canvas'),pick,onOrbit)
   p('Separation').value=quill?100:24
   angleChanged('Angle')
  }
  if(quillDesign(d)&&!quill)problem('Showing the shell only. Set diameter to 180–235 mm and base thickness to 2.4–5 mm to restore the quills.')
  $('export').setAttribute('aria-controls',quill?'polySnap':'polyReview')
  $('undo').disabled=!history.canUndo;$('redo').disabled=!history.canRedo;$('export').disabled=false
  const name=p('Name')
  if(document.activeElement!==name&&name.value!==d.name)name.value=d.name
  if(name.title!==d.name){
   name.title=d.name
   name.classList.toggle('long',d.name.length>14)
  }
  write('Kind',quillDesign(d)?'Quills':preset.name)
  for(const btn of p('Favorites').children)btn.classList.toggle('current',btn.dataset.solid==='quills'?quill:btn.querySelector('span').textContent===d.name)
  write('Counts',quill?'30 quills · 1 frame':counts(model))
  write('Bounds',solidDimensions(model,inches()))
  write('Closure',quill?'Last seat':'Last face')
  pressed(p('MM'),!inches());pressed(p('In'),inches())
  modes(btn=>btn.dataset.viewer===viewer)
  toggle('Spread',viewer==='explode');toggle('Time',viewer==='assemble')
  if(viewer==='assemble')braces=quill?null:braceInfo(model,d)
  else followed=null
  fillRange(p('Separation'))
  tabButtons(btn=>btn.dataset.polyTab===tab)
  for(const key of ['Shape','Finish','Build'])toggle(key,tab===key)
  if(tab==='Shape')shapePanel(preset)
  if(tab==='Finish')finishPanel()
  if(tab==='Build')buildPanel()
  detail()
  pose()
 }
 return {get active(){return active},start,leave,open,draft,recovery,persist,back,review,printer,keys,receive,
  fit,camera:()=>angle,redraw:()=>{if(active&&view)updateView()},
  fail:()=>{quills.fail();snap.fail();if(pending)receive({id:pending.id,error:'Export stopped. Save your design and reload.'})},
  download:()=>download(JSON.stringify(d,null,2),solidName(d)+'.hex.json')}
}
