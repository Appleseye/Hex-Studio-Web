import {createSolidView} from './solid-view.js'
import {mountSolidControls} from './solid-ui.js'
import {buttons,pressed,numberField,fillRange} from './solid-fields.js'
import {solidCatalog,solidMaxThickness,solidEdgeRatio} from './solid-geometry.js'
import {solidColors} from './solid-colors.js'
import {solidPreset,solidLimits,solidMeasure,solidDimensions,solidName,faceID,partID,patterns,restoreSolid,solidThumbnail} from './solid-project.js'
import {formBuilder,example,studies,repeatFaces,buildSolid} from './solid-form.js'
import {solidPlan,groupsOf,bevelRange} from './solid-plan.js'
import {plateDiagram,panelDiagram} from './solid-diagrams.js'
import {pieceLab} from './solid-lab.js'
import {createPiecePreview} from './solid-piece.js'
import {snapPanel,hasMounts} from './solid-snap-panel.js'
import {minimumAltitude} from './solid-ring.js'
import {braceInfo} from './solid-support.js'
import {historyFor} from './editor.js'
import {storagePrefix} from './settings.js'
import {defaultMargin} from './printer-bed.js'
import {newProject} from './versions.js'

const $=id=>document.getElementById(id)
const p=id=>$('poly'+id)
const write=(id,text)=>{if(p(id).textContent!==text)p(id).textContent=text}
const toggle=(id,show)=>{p(id).hidden=!show}
const storage=storagePrefix+'polyhedra:v1'
const plateName=(plate,i)=>'Plate '+String(i+1).padStart(2,'0')+' · '+(plate.caps?'Crowns':'Panels')
const edgeRatio=d=>solidEdgeRatio(d.kind,d.trim,d.sides,d.aspect,d.angle,d.apex,d.altitude)
const neutral={rise:0,heights:{}}
const profiles={Spire:{tip:.04,steps:1,twist:0},Tier:{tip:.26,steps:5,twist:0},Whorl:{tip:.32,steps:1,twist:45}}
const counts=m=>m.faces.length+' panels · '+(m.crowns.length?m.crowns.length+' crowns':m.edges.length+' edges')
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

export function solidStudio({worker,download,message,bed,inches,setUnits,hideRelief,showRelief}){
 mountSolidControls()
 let d,model,project,view,plan,lastDoc,lastInch
 let active=false,selected=null,tab='Shape',viewer='form',labels=false,byEdge=false
 let saveTimer,gesture,playFrame,lastTime,step=0,serial=0,pending=null,repeat='one',dirty=false
 const draft=()=>({doc:d,project,surface:d.palette})
 const history=historyFor(draft),build=formBuilder()
 const measure=v=>solidMeasure(v,inches())
 const problem=msg=>{write('Notice',msg);toggle('Notice',!!msg)}
 const tabButtons=buttons('[data-poly-tab]',btn=>setTab(btn.dataset.polyTab))
 const modes=buttons('[data-viewer]',btn=>mode(btn.dataset.viewer))
 const sizeButtons=buttons('[data-size-by]',btn=>{byEdge=btn.dataset.sizeBy==='edge';sync()})
 const methods=buttons('#polyMethods button',btn=>edit({method:btn.dataset.method}))
 const presetButtons=buttons('[data-profile]',btn=>edit({...profiles[btn.dataset.profile],rise:d.rise||Math.min(400,d.size*.18)}))
 const lab=pieceLab({inches,choose:doc=>load(doc,true,'Sculpt')})
 const snap=snapPanel(worker,download,quill=>edit({quill}),message)
 function openSnap(){pause();snap.open(d)}
 p('SnapOpen').onclick=p('SnapReview').onclick=openSnap
 p('Quills').onclick=p('QuillStudy').onclick=()=>{pause();snap.open(d,'form')}
 const fields={}
 const disposeGesture=()=>{gesture=null}
 const activeFace=()=>model.faces[(selected||1)-1]
 function planNow(){
  if(lastDoc!==d||lastInch!==inches()){
   plan=solidPlan(d,model,inches())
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
  if(step>model.parts.length)step=model.parts.length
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
  if(prev.kind!==d.kind||prev.sides!==d.sides){selected=null;viewer='form';step=0}
  step=Math.min(step,model.parts.length)
  pause();problem('');schedule();sync()
 }
 function load(next,fresh=false,openTab='Shape',meta){
  pause()
  const id=meta?.project||newProject()
  if(!d){model=build(next);d=next;project=id}
  else if(!change(next,null,id))return false
  byEdge=false;selected=null;step=0;viewer='form';tab=openTab
  p('Brush').checked=false
  repeat=p('Repeat').value='one'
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
  const btn=$('switchSolid'),label=on?'Reliefs':'Polyhedra'
  btn.setAttribute('aria-label',label)
  btn.setAttribute('aria-controls',on?'reliefStudio':'polyStudio')
  btn.querySelector('span').textContent=label
  btn.title=on?'Return to your relief':'Design a closed polyhedron'
  pressed(btn,on)
  $('export').setAttribute('aria-controls',on?'polyReview':'exportDialog')
  $('reliefStudio').hidden=on;p('Studio').hidden=!on
 }
 function enter(){
  if(active)return
  hideRelief();active=true;route(true)
  if(!view){
   view=createSolidView(p('Canvas'),pick)
   favorites()
  }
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
  const snapLink=id==='quills-snap'
  if(snapLink)id='quills'
  if(id&&(solidPreset(id)||studies.some(s=>s.id===id))){
   const prior=!!d
   load(example(id,d||bed(),inches()),false,'Sculpt')
   // Looking at a shared example should leave a saved draft intact.
   clearTimeout(saveTimer);dirty=false
   write('Saved',prior?'Example · Undo to return to your draft':'Example · Edit or save to keep it')
  }
  else if(!d)load(example('quills',bed(),inches()),false)
  else sync()
  if(id==='piece')lab.open(d)
  if(snapLink)snap.open(d,'form')
 }
 function open(doc,meta,recovered=true){
  const next=restoreSolid(doc)
  enter();hydrate()
  load(next,true,'Shape',meta)
  if(next.quill&&hasMounts(next))snap.open(next,'form')
  message((meta?.version?'Opened version '+meta.version:'Opened '+d.name)+(recovered?'':' · Draft storage unavailable')+(history.canUndo?' · Undo to return':''))
 }
 function leave(){
  if(!active)return
  pause();persist();disposeGesture()
  active=false;route(false);showRelief()
 }
 $('switchSolid').onclick=()=>active?leave():start()
 $('browseSolids').onclick=()=>{$('library').close();start()}
 function saveOnLeave(){
  if(!active)return
  snap.flush()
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
  }else if(key==='f')view.fit()
  else if(key==='escape')pick(null)
  else if(key==='f1'){e.preventDefault();$('help').click()}
 }
 function top(){
  p('Scroll').scrollTop=0
  p('Options').scrollTop=0
 }
 function setTab(name){
  tab=name
  if(name==='Sculpt'&&viewer==='assemble'){pause();viewer='form'}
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
 p('Piece').onclick=()=>lab.open(d)
 function tryQuills(){
  persist()
  start('quills')
  snap.open(d,'form')
 }
 p('LabQuills').onclick=()=>{p('Lab').close();tryQuills()}
 p('Grow').onclick=()=>setTab('Sculpt')
 function preview(id,study=false){
  const doc=example(id,{},true),m=buildSolid(doc)
  const btn=document.createElement('button')
  btn.dataset.solid=id
  const label=document.createElement('span')
  label.textContent=doc.name
  if(!study){
   const small=document.createElement('small')
   small.textContent=solidPreset(id).family==='Custom'?'Adjustable':m.faces.length+' faces'
   label.append(small)
  }
  btn.append(solidThumbnail(m,doc),label)
  btn.onclick=()=>{
   p('Library').close()
   if(id==='quills')return tryQuills()
   load(example(id,d,inches()),true,study?'Sculpt':'Shape')
  }
  return btn
 }
 function favorites(){
  for(const s of studies)p('Favorites').append(preview(s.id,true))
 }
 function catalog(){
  if(!p('Choices').childElementCount){
   for(const family of ['Custom','Diamonds','Platonic','Mixed','Truncated']){
    const title=document.createElement('h3')
    title.textContent=family==='Custom'?'Adjustable forms':family
    p('Choices').append(title)
    for(const s of solidCatalog.filter(s=>s.family===family))p('Choices').append(preview(s.id))
   }
  }
  for(const btn of p('Choices').querySelectorAll('button'))pressed(btn,btn.dataset.solid===d.kind)
  p('Library').showModal()
 }
 p('Catalog').onclick=p('Choose').onclick=catalog
 for(const [modal,close] of [['Library','CatalogClose'],['Review','ReviewClose']]){
  p(close).onclick=()=>p(modal).close()
  p(modal).onclick=e=>{if(e.target===p(modal))p(modal).close()}
 }
 p('Uniform').onclick=()=>edit({trim:solidPreset(d.kind).trim})
 const localIds=id=>repeatFaces(model,id,repeat)
 function setHeight(id,value,key){
  const heights={...d.heights}
  for(const i of localIds(id)){
   if(value==null)delete heights[i]
   else heights[i]=value<.4?0:value
  }
  edit({heights},key)
 }
 function pull(id,h,phase){
  if(!active||!id||selected!==id)return
  if(phase==='start'){disposeGesture();return}
  if(phase==='end'){disposeGesture();return}
  setHeight(id,h,'pull')
 }
 for(const k of [...Object.keys(solidLimits),'local']){
  fields[k]=numberField(k,inches,(v,key)=>{
   if(v==null)return disposeGesture()
   if(k==='local')return setHeight(selected,v,key)
   if(k==='size'&&byEdge)v=Math.max(40,Math.min(1200,v/edgeRatio(d)))
   const patch={[k]:v}
   if(k==='sides'&&v!==d.sides){
    patch.colors={};patch.heights={}
   }
   if(k==='rise'&&v<.4)patch.rise=0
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
     if(cleared)message('New face layout · Paint and individual heights reset. Undo restores them.')
    }
    sync();return
   }
   edit(patch,key)
  },problem)
 }
 for(const [key,name] of Object.entries(patterns))p('Pattern').add(new Option(name,key))
 p('Pattern').onchange=()=>edit({pattern:p('Pattern').value,rise:d.rise||Math.min(400,d.size*.15)})
 p('Repeat').onchange=()=>{repeat=p('Repeat').value;sync()}
 p('Unlock').onclick=()=>edit({heights:{}})
 p('Flatten').onclick=()=>edit(neutral)
 p('Release').onclick=()=>setHeight(selected,null)
 p('ExitLocal').onclick=()=>pick(null)

 function pick(id){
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
 p('CrownColor').oninput=()=>edit({crownColor:p('CrownColor').value},'color')
 p('CrownColor').onchange=disposeGesture
 p('Apply').onclick=()=>paint([activeFace().id])
 p('Group').onclick=()=>paint(repeatFaces(model,activeFace().id,'group'))
 p('Erase').onclick=()=>paint([activeFace().id],true)
 p('EraseAll').onclick=()=>edit({colors:{}})
 p('Pick').onchange=()=>pick(+p('Pick').value)
 p('Focus').onclick=()=>{if(!selected)pick(1);view.focus(selected)}
 p('Deselect').onclick=()=>pick(null)
 let inspector,diagramFace,diagramUnits,pickSignature
 function detail(){
  const face=activeFace()
  write('InspectorTitle','Panel detail')
  p('Deselect').hidden=!selected
  const signature=model.kind+'/'+model.faces.length
  if(pickSignature!==signature){
   pickSignature=signature
   p('Pick').replaceChildren(new Option('Select a face',''))
   for(const f of model.faces)p('Pick').add(new Option(faceID(f.id)+' · '+f.outline.length+' sides',f.id))
  }
  p('Pick').value=selected||''
  p('Focus').disabled=!selected
  const detail=p('Detail')
  toggle('Unit',!!selected)
  if(!selected){diagramFace=null;detail.replaceChildren();return}
  inspector??=createPiecePreview(p('Unit'))
  inspector.update(model,d,selected)
  if(diagramFace===face&&diagramUnits===inches())return
  diagramFace=face;diagramUnits=inches()
  detail.replaceChildren(panelDiagram(model,face,inches(),id=>{pick(id);view.focus(id)}))
 }
 function updateView(){
  view.update(model,{selected,labels,step:viewer==='assemble'?step:null,support:viewer==='assemble'?supportAt(step):null,explode:viewer==='explode'?p('Separation').value/100:0,
   palette:d.palette,colors:d.colors,light:d.light,inch:inches(),crownColor:d.crownColor,pull:tab==='Sculpt'&&viewer==='form',onPull:pull})
 }
 let follow=!matchMedia('(prefers-reduced-motion: reduce)').matches,followed,braces
 function supportAt(position){
  const i=Math.floor(position)
  if(i<=0||i>=model.faces.length-1)return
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
 p('PullHere').onclick=()=>setTab('Sculpt')
 function caption(){
  let text=''
  if(viewer==='assemble'){
   const i=Math.floor(step),n=model.faces.length,part=i<n?model.faces[model.order[i]-1]:model.parts[i]
   if(!part)text='Complete'
   else if(i===0)text=partID(part)+' · Exterior down on a flat board'
   else if(i===n-1)text='Close with '+partID(part)+' · Use a tape pull tab'
   else if(i>=n)text='Center '+partID(part)+' on '+faceID(part.id)+' · Support the shell'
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
    if(i===0)view.reset()
    else if(part)view.follow(part.id,i===n-1,supportAt(step)?.brace)
   }
   p('Step').max=model.parts.length;p('Step').value=step
   p('Step').setAttribute('aria-valuetext',text)
   fillRange(p('Step'))
   write('Position',Math.floor(step)+' / '+model.parts.length)
   p('Prev').disabled=!step;p('Next').disabled=step>=model.parts.length
  }else if(viewer==='form'){
   text=selected?faceID(selected)+(tab==='Sculpt'?' · Drag the gold handle':' · '+activeFace().outline.length+' sides'):
    tab==='Sculpt'?'Select a face to pull it out':tab==='Finish'&&p('Brush').checked?'Choose faces to paint':'Drag to orbit · Select a face'
  }
  const pull=tab==='Shape'&&selected&&viewer==='form'
  toggle('PullHere',!!pull)
  if(pull)write('PullHere','Sculpt '+faceID(selected)+' →')
  write('Hint',pull?'':text)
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
  if(name==='assemble'){selected=null;step=0;followed=null}
  sync()
 }
 function frame(now){
  if(!active||viewer!=='assemble'||document.hidden)return pause()
  const delay=supportAt(step)?3400:step<2||Math.floor(step)===model.faces.length-1?1750:1100
  if(lastTime)step=Math.min(model.parts.length,step+Math.min(70,now-lastTime)/delay)
  lastTime=now
  pose()
  if(step<model.parts.length)playFrame=requestAnimationFrame(frame)
  else pause()
 }
 function play(){
  if(playFrame)return pause()
  if(step===model.parts.length)step=0
  p('Play').classList.add('playing');p('Play').title='Pause assembly'
  p('Play').setAttribute('aria-label','Pause assembly')
  playFrame=requestAnimationFrame(frame)
 }
 function seek(value){
  pause();step=Math.min(model.parts.length,Math.max(0,value));pose()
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
 p('Reset').onclick=()=>view.reset()
 p('Fit').onclick=()=>view.fit()
 p('Labels').onclick=()=>{labels=!labels;pressed(p('Labels'),labels);updateView()}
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
  ...(model.crowns.length?[['Add after closure',model.crowns.length+' crowns']]:[]),
  ...(d.method==='print'&&planNow().plates.length?[['Print plates',String(plan.plates.length)]]:[])
 ]
 function buildPanel(){
  const {printerName,bed,issue,notice}=planNow()
  toggle('SnapOpen',hasMounts(d))
  methods(btn=>btn.dataset.method===d.method)
  toggle('Print',d.method==='print');toggle('Wood',d.method==='wood')
  p('Printer').firstElementChild.textContent=printerName+' · Choose printer'
  p('ByColor').checked=d.byColor
  for(const k of ['bed_x','bed_y','bed_z','bedMargin'])fields[k](d.printer&&k!=='bedMargin'?null:d[k],solidLimits[k],'mm',.1)
  write('BedSummary',d.printer?'Bed margin':'Custom bed & margin')
  p('Custom').hidden=!d.printer
  write('Usable','Usable · '+[bed.x,bed.y,bed.z].map(v=>measure(v)).join(' × '))
  dl(p('BuildStats'),stats())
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
  const {plates,printerName,issue,notice}=planNow()
  const print=d.method==='print'
  toggle('SnapReview',hasMounts(d))
  write('Kit',hasMounts(d)?'Download glue-up kit':'Download kit')
  write('MethodTitle',print?'3D print · '+printerName:'Wood panels')
  write('ReviewTitle',d.name)
  dl(p('Summary'),[['Assembled',solidDimensions(model,inches())],...stats()])
  write('ReviewIssue',issue||notice)
  p('ReviewIssue').classList.toggle('error',!!issue)
  toggle('Map',!!plates.length&&!issue)
  p('Plate').replaceChildren(...plates.map((plate,i)=>new Option(plateName(plate,i),i)))
  p('Plate').onchange=platePreview
  if(plates.length)platePreview()
  write('ReviewText',(print?'Red marks side 1. Print the plates at 100% in mm without auto-arranging. Mark each panel as you lift it from the bed. '+
   (model.crowns.length?'Match C01 to F01 and so on after closing the shell. ':''):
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
  worker.postMessage({mode:'polyhedron',id:pending.id,d,inch:inches(),stem:action.toLowerCase()})
 }
 function receive(result){
  const {id,error,file,name}=result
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
  write('Choose',preset.name+'   ▾')
  const factor=byEdge?edgeRatio(d):1
  sizeButtons(btn=>btn.dataset.sizeBy===(byEdge?'edge':'size'))
  fields.size(d.size*factor,solidLimits.size.map(v=>v*factor),'mm',.5,16)
  const kite=d.kind==='trapezohedron'
  write('-size-title',byEdge?(kite?'Pole edge':d.apex?'Base length':d.sides?'Ring edge':d.trim?'Retained edge':'Edge length'):'Shell diameter')
  write('-sides-title',kite?'Faces per tip':'Sides')
  p('-size-range').setAttribute('aria-label',p('-size-title').textContent)
  write('SizeHint',byEdge?'Shell diameter · '+measure(d.size):'Through the outermost corners, before crowns.')
  fields.trim(d.trim,solidLimits.trim,'%',.005)
  toggle('Truncate',!!preset.trim)
  toggle('Family',!!preset.sides)
  const ring=d.kind==='triangle-ring'
  fields.sides(d.sides,ring?[4,12]:solidLimits.sides,'',ring?2:1)
  fields.apex(d.apex,solidLimits.apex,'%',.01)
  fields.altitude(d.altitude,d.apex?[Math.ceil(minimumAltitude(d.apex,d.sides)*100)/100,2.25]:solidLimits.altitude,'×',.01)
  fields.aspect(d.aspect,solidLimits.aspect,'×',.01)
  fields.angle(d.angle,d.kind==='oblate-rhombohedron'?[60.5,90]:solidLimits.angle,'°',.1)
  fields.thickness(d.thickness,solidLimits.thickness,'mm',.1,64)
  fields.gap(d.gap,solidLimits.gap,'mm',.01,512)
 }
 function sculptPanel(){
  const all=model.crowns,locks=Object.keys(d.heights).length
  toggle('Local',!!selected)
  toggle('Overrides',locks>0)
  if(locks)p('Overrides').firstChild.textContent=locks+' edited '+(locks===1?'face':'faces')+' keep their height.'
  p('Flatten').disabled=!locks&&!d.rise
  if(selected){
   const unavailable=repeatFaces(model,selected,'opposite').length!==2
   if(repeat==='opposite'&&unavailable)repeat=p('Repeat').value='one'
   const n=localIds(selected).length
   write('Target',faceID(selected)+(n>1?' · '+n+' faces':''))
   fields.local(model.caps[selected-1]?.height??0,solidLimits.rise,'mm',.5,32)
   p('Release').disabled=!localIds(selected).some(id=>Object.hasOwn(d.heights,id))
   p('Repeat').querySelector('option[value=opposite]').disabled=unavailable
  }
  fields.rise(d.rise,solidLimits.rise,'mm',.5,32)
  fields.foot(d.foot,solidLimits.foot,'%',.01)
  fields.tip(d.tip,solidLimits.tip,'%',.01)
  fields.steps(d.steps,solidLimits.steps,'',1)
  fields.twist(d.twist,solidLimits.twist,'°',.5)
  fields.strength(d.pattern!=='even'?d.strength:null,solidLimits.strength,'%',.01)
  p('Pattern').value=d.pattern
  presetButtons(btn=>Object.entries(profiles[btn.dataset.profile]).every(([k,v])=>d[k]===v))
  const limits=[]
  const first=selected&&model.caps[selected-1]
  const sample=first?[first]:all
  const limited=sample.filter(c=>Math.abs(d.twist-c.effectiveTwist)>.01)
  if(limited.length)limits.push('twist up to '+Math.min(...limited.map(c=>Math.abs(c.effectiveTwist))).toFixed(1)+'°')
  if(sample.some(c=>c.effectiveSteps<d.steps))limits.push('as few as '+Math.min(...sample.map(c=>c.effectiveSteps))+' steps')
  if(sample.some(c=>c.effectiveTip>d.tip+.0001))limits.push('wider tips')
  if(sample.some(c=>c.effectiveScale<d.foot-.0001))limits.push('narrower bases')
  write('FitNote',limits.length?'Adjusted for fit · '+limits.join(', ')+'. Each layer stays on the one below.':
   'Crowns under 0.4 mm are omitted. Each crown prints separately and bonds to its face.')
 }
 function finishPanel(){
  for(const btn of p('Palettes').children)pressed(btn,btn.dataset.palette===d.palette)
  fields.light(d.light,solidLimits.light,'%',.01)
  p('CrownColor').value=d.crownColor
  write('PaintNote',selected?'Selected · '+faceID(selected)+' · Pattern '+activeFace().group:'Select a face, or turn on Paint on click.')
  write('Group','All of pattern '+activeFace().group)
  p('Apply').disabled=p('Group').disabled=!selected
  p('Erase').disabled=!d.colors[selected]
  p('EraseAll').disabled=!Object.keys(d.colors).length
 }
 function sync(){
  if(!active)return
  const preset=solidPreset(d.kind)
  $('undo').disabled=!history.canUndo;$('redo').disabled=!history.canRedo;$('export').disabled=false
  const name=p('Name')
  if(document.activeElement!==name&&name.value!==d.name)name.value=d.name
  if(name.title!==d.name){
   name.title=d.name
   name.classList.toggle('long',d.name.length>14)
  }
  write('Kind',preset.name)
  for(const k of ['Quills','QuillStudy'])toggle(k,hasMounts(d))
  write('Counts',counts(model))
  write('Bounds',model.dimensions.map((v,i)=>'XYZ'[i]+' '+(inches()?+(v/25.4).toFixed(3):+v.toFixed(2))).join('  ')+(inches()?' in':' mm'))
  pressed(p('MM'),!inches());pressed(p('In'),inches())
  modes(btn=>btn.dataset.viewer===viewer)
  toggle('Spread',viewer==='explode');toggle('Time',viewer==='assemble')
  if(viewer==='assemble')braces=braceInfo(model,d)
  else followed=null
  fillRange(p('Separation'))
  tabButtons(btn=>btn.dataset.polyTab===tab)
  for(const key of ['Shape','Sculpt','Finish','Build'])toggle(key,tab===key)
  if(tab==='Shape')shapePanel(preset)
  if(tab==='Sculpt')sculptPanel()
  if(tab==='Finish')finishPanel()
  if(tab==='Build')buildPanel()
  detail()
  pose()
 }
 return {get active(){return active},start,leave,open,draft,recovery,persist,back,review,printer,keys,receive,
  fail:()=>{snap.fail();receive({id:pending?.id,error:'Export stopped. Save your design and reload.'})},
  download:()=>download(JSON.stringify(d,null,2),solidName(d)+'.hex.json')}
}
