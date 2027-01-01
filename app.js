import {capPlayer} from './cap-player.js'
import {solidStudio} from './solid-studio.js'
import {isSolid} from './solid-project.js'
import {workPlayer} from './work-player.js'
import {supplyCAD} from './local-cad.js'
import walnut from './site/Walnut-trio.hex.json' with {type:'json'}
import {assemblyPlayer} from './player.js'
import {inspectDesign,checkPlacement,fitPrintWidth,previewIssue} from './checks.js'
import {historyFor,snapshotDraft,applyJointChoice,presetWithBuild} from './editor.js'
import {layoutId,designJSON,storagePrefix} from './settings.js'
import {kitPlan} from './folders.js'
import {designStorage,readDesign} from './storage.js'
import {newProject} from './versions.js'
import {saveDialog} from './save-dialog.js'
import {reliefReview} from './relief-review.js'
import {imageImport,fromCrop,colorCrop,depthInput,sourceFor,depthHint,terrainHint,depthError,stageText} from './image-import.js'
import {photoDepth} from './photo-depth.js'
import {photoEditor,previewTrim} from './photo-editor.js'
import {imageOf,levelTerrain,defaultDepthShare,detailReference,gainKeys,gainLimit,gainLevel,newPhotoGain} from './heightmap.js'
import {bandInfo,showBandBase} from './band-controls.js'
import {isSection,tileBudget} from './section-config.js'
import {boundsOf} from './section-bounds.js'
import {drawSectionMap,sectionLift,sectionWarning,liftSections} from './section-map.js'
import {adaptiveField,randomCells,spacingOf,densityStroke} from './relief-design.js'
import {freeRelief,brushSteps,maxDetail,tileLimit,inRange,reuseField} from './free-field.js'
import {printSubject,restoreBackground,resampleSubject as resample,addTiles,eraseTiles} from './subject-cutout.js'
import {cellsFor} from './relief-field.js'
import {gallery,sample} from './gallery.js'
import {bevelConflict,rimJoin,keySummary,inchKeys} from './fabrication.js'
import {chooseSurface,surfaceMode,sculptDefaults,edgeSummary,nozzleSizes,layerSizes} from './photo-mode.js'
import {surfaces as finishes,finishSample} from './surfaces.js'
import {gap} from './plates.js'
import {defaultMargin,printBed} from './printer-bed.js'
import {printerPicker} from './printer-picker.js'
import {woods,stains,tone} from './wood.js'
import {sheetPlan,boardLimits} from './sheets.js'
import {estimate,heightPitches,simplerHeights} from './estimate.js'
import {assumptions,usage} from './filament.js'
import {navigationPreference} from './navigation.js'
import {bodyGroups,panelFamilies} from './groups.js'
import {uKey,fork,lid,capSize,blockDepth,stockVolume,openBack} from './fabrication.js'
import {families,periodic} from './periodic.js'
import {createIcons,Undo2,Redo2,CircleHelp,FolderOpen,Save,Download,ChevronDown,Pencil,Columns2,Scan,Plus,X,Check,Hand,MousePointer2,Eraser,Eye,Brush,RotateCcw,Play,SkipBack,SkipForward} from 'lucide'
import {restoreDesign,edgeFactor,testPair,heightLevels,minWidth,profile,xy,gradientPalette,resolve,key,patterns,palettes,clamp,ranges,limits} from './model.js'
import {gridScale} from './ruler.js'
import {createScene} from './scene.js'
import {sizes,densities,keyDepth,deepPrint} from './joints.js'
import {stockSize,levelInches,inches,parseInches,inchGrid,snapGrid} from './units.js'
import {cncNotes} from './machining.js'
import {isCNC} from './cam.js'
import {cncCheck,cncSpace,machines,machineName} from './cnc-space.js'
import {tooling} from './tooling.js'
import {grid} from './grid.js'
const $=id=>document.getElementById(id), clone=structuredClone
// Optional first-run example for a standalone review. Stored edits always win.
const defaults=$('reviewDefaults')&&JSON.parse($('reviewDefaults').textContent)
let inch=defaults?.inch??true,snap=16,metricSnap=0
try{
 const saved=localStorage.getItem(storagePrefix+'metricSnap')
 if([...$('metricSnap').options].some(o=>o.value===saved))metricSnap=+saved
}catch{}
$('metricSnap').onchange=e=>{
 metricSnap=+e.target.value
 try{localStorage.setItem(storagePrefix+'metricSnap',String(metricSnap))}catch{}
 controls()
}
try{
 const saved=localStorage.getItem(storagePrefix+'inchSnap')
 if(['0','8','16'].includes(saved))snap=+saved
}catch{}
$('inchSnap').onchange=e=>{
 snap=+e.target.value
 try{localStorage.setItem(storagePrefix+'inchSnap',String(snap))}catch{}
 controls()
}
try{
 const saved=localStorage.getItem(storagePrefix+'units')
 if(saved)inch=saved==='in'
}catch{}
const display=v=>inch?+(v/25.4).toFixed(4):v
const mm=v=>inch?+(v*25.4).toFixed(8):v
const labelMM=s=>inch?s.replace(/([0-9.]+) mm/g,(_,v)=>display(+v)+' in'):s
const portrait=matchMedia('(max-width:850px) and (orientation:portrait)')
const stackSolids=matchMedia('(max-width:850px)')
const settings=document.querySelector('aside'),tray=document.querySelector('.tray')
function layout(){
 if(portrait.matches)settings.prepend(tray)
 else $('workspace').append(tray)
 settings.scrollTop=0
 if($('polyStrip')){
  if(stackSolids.matches)$('polyOptions').prepend($('polyStrip'))
  else $('polyWork').append($('polyStrip'))
 }
}
layout()
portrait.addEventListener('change',layout)
stackSolids.addEventListener('change',layout)
const store=designStorage()
const brushReview=document.querySelector('.localReview')&&['#density','#scatter'].includes(location.hash)
let d=store.load(defaults?restoreDesign(defaults.example):{...sample(brushReview?'adaptive':'mixed'),integrated:true,step:0,bed_x:256,bed_y:256,bed_z:256})
let selected=new Set(),mode='3D',data,scene,timer,toastTimer,rev=0,frame,poly
let project=store.context?.project??newProject()
const localState=()=>({project,surface:finishes[finishSurface][0]})
const draft=()=>({doc:d,...localState()})
const history=historyFor(draft,80,snapshotDraft),{begin,remember}=history
const fields={},worker=new Worker(globalThis.offlineWorker||new URL('./worker.js'+new URL(import.meta.url).search,location.href),{type:globalThis.offlineWorker?'classic':'module'})
const chosen=()=>selected.size?d.tiles.filter(t=>selected.has(key(t))):[]
let lookup
function tileIndex(){
 if(!lookup){
  lookup=new Map()
  for(const t of data.parts)lookup.set(key(t),t)
 }
 return lookup
}
function message(text){
 $('toast').textContent=text;$('toast').hidden=false
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3800)
}
function hover(k,e){
 const t=k&&data?tileIndex().get(k):null,tip=$('tip')
 tip.hidden=!t
 if(!t)return
 const range=t.face&&t.h-t.face.low>.001?display(t.face.low)+'–':''
 tip.textContent='Tile '+(t.i+1)+'  ·  '+range+display(t.h)+(inch?' in':' mm')
 const b=$('stage').getBoundingClientRect()
 tip.style.left=clamp(e.clientX-b.left+14,4,b.width-155)+'px';tip.style.top=Math.max(5,e.clientY-b.top-46)+'px'
}
function highlight(id,attr,value){
 for(const b of $(id).querySelectorAll('button[data-'+attr+']')){const active=b.dataset[attr]===value;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)}
}
function select(k){
 if(immersive()&&mode==='3D'){revealExit();return}
 selected=new Set(k?[k]:[])
 showSelection()
}
function showSelection(){
 scene?.setSelected(selected);drawing.update(data,selected,mode!=='3D')
 if(selected.size){tab('shape');$('panel').scrollTop=0}
 controls()
}
function replace(value,meta={},keepView=false,adopt=false){
 if(layoutId(value)!==layoutId(d))keepLayout()
 begin();remember(true)
 project=meta.project??newProject()
 d=adopt?value:clone(value);selected=new Set()
 if(meta.surface)selectSurface(meta.surface)
 // Reframe the new footprint while comparing studies from the same angle.
 refresh(keepView?true:'Angle');tab('shape')
 if(!keepView)highlight('views','view','Angle')
}
function back(reverse=false){
 const state=history.move(reverse)
 if(!state)return
 const {doc:{doc,project:id,surface},refit}=state
 if(layoutId(doc)!==layoutId(d))keepLayout()
 const resize=doc.width!==d.width
 if(doc.sections&&doc.relief)reuseField(doc.relief,d.relief)
 d=doc;project=id;selected=new Set()
 selectSurface(surface)
 refresh(refit||resize&&mode==='3D')
}
$('undo').onclick=()=>poly?.active?poly.back(false):back()
$('redo').onclick=()=>poly?.active?poly.back(true):back(true)
let first=false,extend=false
const drawing=grid($('grid'),add=>{first=true;extend=add},(tool,cells)=>{
 if(tool==='Select'){
  if(first&&!extend)selected.clear()
  first=false
  const ids=tileIndex()
  for(const t of cells){
   const id=key(t)
   if(!ids.has(id))continue
   if(extend&&selected.has(id))selected.delete(id)
   else selected.add(id)
  }
  showSelection()
  return
 }
 if(tool==='Wide erase'||tool==='Erase'){
  const brush=new Set(cells.map(key))
  const next=eraseTiles(d,brush)
  if(next===d)return
  if(first){begin();remember();first=false}
  for(const id of brush)selected.delete(id)
  Object.assign(d,next)
 }else if(tool==='Draw'||tool==='Wide draw'){
  const ids=new Set(d.tiles.map(key)),fresh=cells.filter(t=>!ids.has(key(t)))
  if(!fresh.length)return
  const {doc,added}=addTiles(d,fresh,tileBudget(d))
  if(added<fresh.length)message('This design has reached '+tileBudget(d)+' tiles.')
  if(!added)return
  if(first){begin();remember();first=false}
  Object.assign(d,doc)
 }else return
 commitFootprint()
 refresh()
},hover,commitDensity)
// An explicit tile/height edit becomes the new source for later density
// changes. Undo can still recover the previous drawing exactly.
function commitFootprint(){
 if(d.relief?.base)delete d.relief.base
}
function applyField(doc){
 d.relief=doc.relief
 d.tiles=doc.tiles
 if(doc.omitted)d.omitted=doc.omitted
 if(selected.size)selected=new Set(d.tiles.map(key).filter(k=>selected.has(k)))
}
let densityNotice
function densityMessage(text){
 const note=$('densityNote')
 clearTimeout(densityNotice)
 note.hidden=!text
 note.textContent=text||''
 if(text)densityNotice=setTimeout(()=>{note.hidden=true},text.length>40?3500:1800)
}
function fitNote(text){
 const node=$('jointLimitNote')
 node.hidden=!text
 node.textContent=text||''
}
$('printGuard').onchange=()=>fitNote($('printGuard').checked?'Shrinking stops at the joint limit. Tile IDs are checked separately.':'Free sizing. Export still checks the fit.')
function commitDensity(points,brush){
 if(!d.relief?.field||(!points&&!d.relief.paint.length))return
 const {doc,error,feedback={},limit}=points?densityStroke(d,points,brush,!data.sections&&$('printGuard').checked,assessment):
  resample(d,{...d.relief,paint:[]})
 if(error)return message(error)
 if(limit&&doc===d){fitNote(limit);return densityMessage(limit)}
 if(doc===d){
  if(!feedback.hits)return densityMessage('Try a larger brush')
  return densityMessage(brush.mode==='reset'?'Already automatic':brush.mode==='more'?'Maximum density here':'Minimum density here')
 }
 const change=doc.tiles.length-d.tiles.length
 begin();remember(false,'density')
 applyField(doc);refresh()
 if(limit)fitNote(limit)
 const level=feedback.level
 if(points){
  const signed=n=>n>0?'+'+n:String(n)
  const label=level===null?'Density '+signed(feedback.low)+' to '+signed(feedback.high):level===0?'Automatic spacing':
   (level>0?'Denser':'Less dense')+' · '+Math.abs(level)+' of '+(level>0&&d.relief.field===3?maxDetail:brushSteps)
  densityMessage((limit||label)+(change?'  ·  '+signed(change)+(Math.abs(change)===1?' tile':' tiles'):''))
 }
}
try{scene=createScene($('three'),select,hover,()=>highlight('views','view',''))}
catch(e){console.warn(e);$('fallback').hidden=false}
const compact=matchMedia('(max-width:850px), (pointer:coarse) and (max-width:1100px)')
let finishSurface=0
const stage=$('stage')
const gridSettings={}
function applyGrid(values){
 Object.assign(gridSettings,values)
 if(poly?.active)poly.redraw()
}
const surfaces={
 Maroon:['#592936','#341922','#180f17'],
 Midnight:['#303e61','#1b253e','#090f1c'],
 Spruce:['#344f4a','#172f2d','#091919'],
 Graphite:['#45464c','#26272d','#141418'],
 Black:['#0a0a0c','#050506','#000000'],
 Slate:['#818b9b','#5b6676','#394250'],
 Sand:['#f6e8d1','#ddcbb5','#bba895'],
 Paper:['#ffffff','#f3f4f6','#dfe2e6']
}
const surfaceKey=storagePrefix+'background:v6'
function setSurface(name){
 const [hot,mid,edge]=surfaces[name]
 stage.style.setProperty('--sky','radial-gradient(ellipse at 48% 39%,'+hot+','+mid+' 58%,'+edge+')')
 stage.classList.toggle('lightSurface',['Paper','Sand'].includes(name))
 $('backdropButton').title=name+' background · Floor, XZ and YZ grids'
 $('backdropButton').firstElementChild.style.background=hot
 scene?.gridTint(['Paper','Sand'].includes(name))
 applyGrid({light:stage.classList.contains('lightSurface')})
 highlight('surfaces','surface',name)
}
function surfaceMenu(open){
 $('surfaces').hidden=!open
 $('backdropButton').setAttribute('aria-expanded',String(open))
}
for(const [name,[hot,mid]] of Object.entries(surfaces)){
 const b=document.createElement('button')
 b.dataset.surface=name
 b.title=name;b.setAttribute('aria-label',name)
 b.innerHTML='<i style="background:linear-gradient(135deg,'+hot+','+mid+')"></i>'+name
 b.onclick=()=>{
  setSurface(name)
  try{localStorage.setItem(surfaceKey,name)}catch{}

 }
 $('surfaces').append(b)
}
const gridChoice=document.createElement('div')
gridChoice.id='planes'
gridChoice.innerHTML='<small></small>'
for(const [id,label] of [['xy','Floor'],['xz','XZ'],['yz','YZ'],['labels','Labels']]){
 const button=document.createElement('button')
 button.textContent=label;button.title=id==='labels'?'Mark major grid lines on each visible axis':id.toUpperCase()+' grid'
 button.dataset.grid=id
 const pref=surfaceKey+':'+id
 function toggle(on){
  button.setAttribute('aria-pressed',String(on))
  if(id!=='labels')$('backdropButton').querySelector('[data-plane="'+id+'"]').classList.toggle('lit',on)
  scene?.plane(id,on)
  applyGrid({[id]:on})
 }
 try{toggle((localStorage.getItem(pref)??(id==='labels'?'1':'0'))==='1')}catch{toggle(id==='labels')}
 button.onclick=()=>{
  const on=button.getAttribute('aria-pressed')!=='true'
  toggle(on)
  try{localStorage.setItem(pref,on?'1':'0')}catch{}
 }
 gridChoice.append(button)
}
$('surfaces').append(gridChoice)
let surface='Maroon'
try{const saved=localStorage.getItem(surfaceKey);if(Object.hasOwn(surfaces,saved))surface=saved}catch{}
setSurface(surface)
$('backdropButton').onclick=()=>surfaceMenu($('surfaces').hidden)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#backdrop'))surfaceMenu(false)})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('surfaces').hidden){surfaceMenu(false);$('backdropButton').focus();e.stopImmediatePropagation()}
})

// Keep one physical stage, one menu and one set of preferences. Only
// the canvas and the mode-specific actions change with the document.
let reliefView
function switchStage(solid){
 collapse();surfaceMenu(false)
 const current=$('views').querySelector('[data-view].active')?.dataset.view
 if(solid)reliefView=current
 stage.classList.toggle('solid',solid)
 stage.classList.toggle('split',!solid&&mode==='Split')
 stage.classList.toggle('drawOnly',!solid&&mode==='Draw')
 $(solid?'polyWork':'workspace').prepend(stage)
 $('polyStage').hidden=!solid
 for(const id of ['viewMenu','views','expand'])$(id).hidden=!solid&&!scene
 $('three').hidden=solid||mode==='Draw'
 $('drawing').hidden=solid||mode==='3D'
 $('toolMenu').hidden=solid||mode==='3D'
 $('views').querySelector('[data-view=Base]').title=solid?'Inspect the underside':'Inspect pockets and recessed tile numbers'
 highlight('views','view',solid?poly.camera():reliefView)
}
const immersive=()=>stage.classList.contains('immersive')
function fitStage(){
 if(poly?.active)return poly.fit()
 drawing.fit()
 if(mode!=='Draw')scene?.fit()
}
let exitTimer,previousScroll
function studioState(active){
 const button=$('expand')
 button.setAttribute('aria-pressed',String(active))
 button.title=active?'Exit full screen (Esc)':'Full screen'
 button.setAttribute('aria-label',button.title)
 button.querySelector('path').setAttribute('d',active?'M9 3v6H3m12-6v6h6m-6 12v-6h6M9 21v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6')
 stage.classList.toggle('studioOnly',active&&(poly?.active||mode==='3D'))
 $('fullHint').textContent=matchMedia('(pointer:coarse)').matches?'Tap to show exit':'Esc to return to the editor'
}
function revealExit(){
 stage.classList.add('showExit')
 clearTimeout(exitTimer)
 exitTimer=setTimeout(()=>stage.classList.remove('showExit'),2700)
}
function leave(){
 if(!immersive())return
 clearTimeout(exitTimer)
 stage.classList.remove('immersive','showExit')
 document.body.classList.remove('presenting')
 if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{})
 studioState(false)
 settings.scrollTop=previousScroll
 if(!poly?.active)scene?.setSelected(selected)
 requestAnimationFrame(()=>{fitStage();$('expand').focus({preventScroll:true})})
}
$('expand').hidden=!scene
if(!scene){
 for(const b of document.querySelectorAll('[data-mode="3D"],[data-mode="Split"],#inspect,#viewMenu,#views'))b.hidden=true
 message('3D needs WebGL 2. Draw and exports are available.')
}
$('expand').onclick=()=>{
 if(immersive())return leave()
 studioState(true)
 collapse();hover();previousScroll=settings.scrollTop
 stage.classList.add('immersive')
 document.body.classList.add('presenting')
 if(!poly?.active&&mode==='3D')scene.setSelected(null)
 revealExit()
 // Keep the viewport layout if native element fullscreen is unavailable.
 if(document.fullscreenEnabled&&stage.requestFullscreen)stage.requestFullscreen().catch(()=>{})
 requestAnimationFrame(fitStage)
}
stage.addEventListener('pointerdown',()=>{if(poly?.active&&immersive())revealExit()})
stage.addEventListener('pointermove',e=>{
 if(immersive()&&e.pointerType==='mouse'&&!e.buttons&&e.clientY<90)revealExit()
})
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)leave()})
const menus=['viewMenu','toolMenu']
function collapse(){
 for(const id of menus){
  const toggle=$(id)
  toggle.setAttribute('aria-expanded','false')
  $(toggle.getAttribute('aria-controls')).classList.remove('expanded')
 }
}
for(const id of menus){
 const toggle=$(id)
 toggle.onclick=e=>{
  const open=toggle.getAttribute('aria-expanded')==='false'
  collapse()
  if(open){
   toggle.setAttribute('aria-expanded','true')
   const menu=$(toggle.getAttribute('aria-controls'))
   menu.classList.add('expanded')
   if(e.detail===0){
    const choices=[...menu.querySelectorAll('button:enabled')].filter(b=>b.getClientRects().length)
    ;(choices.find(b=>b.getAttribute('aria-pressed')==='true')||choices[0])?.focus({preventScroll:true})
   }
  }
 }
}
compact.addEventListener('change',()=>{
 collapse()
 if(!poly?.active&&compact.matches&&mode==='Split')changeMode(scene?'3D':'Draw')
})
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('.compact,#modes,#views,#tools'))collapse()
})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape')return
 const open=menus.map($).find(b=>b.getAttribute('aria-expanded')==='true')
 if(!open)return
 e.stopPropagation()
 collapse()
 open.focus({preventScroll:true})
})
let lastDrawing
function changeMode(next){
 if(!scene)next='Draw'
 if(mode!=='3D'&&next==='3D'&&d.relief?.field){
  lastDrawing={rev,mode,w:$('grid').clientWidth,h:$('grid').clientHeight}
 }
 collapse()
 $('toolMenu').hidden=next==='3D'
 $('stage').classList.toggle('drawOnly',next==='Draw')
 mode=next
 if(mode==='Draw')stopPreview()
 if(immersive()){
  studioState(true)
  scene?.setSelected(mode==='3D'?null:selected)
  revealExit()
 }
 highlight('modes','mode',mode)
 $('three').hidden=mode==='Draw';$('drawing').hidden=mode==='3D'
 $('stage').classList.toggle('split',mode==='Split')
 $('hint').textContent=mode==='3D'?'Drag to orbit  ·  Pinch or wheel to zoom  ·  Click a tile to edit':mode==='Draw'?toolHint():''
 updateBrush()
 hover()
 const returning=lastDrawing?.rev===rev&&lastDrawing.mode===mode&&
  lastDrawing.w===$('grid').clientWidth&&lastDrawing.h===$('grid').clientHeight
 if(!returning)drawing.fit()
 if(mode!=='3D')lastDrawing=null
 if(scene&&next!=='Draw'&&!frame){showStudio(true);requestDetails()}
}
$('modes').onclick=e=>{const b=e.target.closest('button');if(b?.dataset.mode&&b.dataset.mode!==mode)changeMode(b.dataset.mode);else collapse()}
function view(v){
 if(mode==='Draw')changeMode('3D')
 highlight('views','view',v);scene?.fit(v)
}
$('views').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 collapse()
 if(b.id==='fit')return
 if(poly?.active)return poly.fit(b.dataset.view||'Angle')
 if(b.id==='resetView'){
  drawing.fit()
  if(mode!=='Draw')view('Angle')
 }else view(b.dataset.view)
}
$('inspect').onclick=()=>view('Base')
$('three').addEventListener('inspectsections',requestSectionPlan)
$('sectionOverlay').onchange=()=>{
 if($('sectionOverlay').checked){view('Base');requestSectionPlan()}
 else showSectionPlan()
}
$('fit').onclick=()=>poly?.active?poly.fit():(drawing.fit(),scene?.fit())
let activeTool='Draw',lastTool='Draw'
const brush={radius:2,mode:'more',strength:1}
function toolHint(){
 return ({Draw:'Drag to paint  ·  Right-click to erase','Wide draw':'Paint a tile and its edge neighbors  ·  Right-click to erase',
  Erase:'Drag to erase tiles','Wide erase':'Erase a tile and its edge neighbors',
  Select:'Drag across tiles to select  ·  Ctrl or Cmd to toggle',Pan:'Drag to pan'})[activeTool]||''
}
function updateBrush(){
 densityMessage()
 const available=!!d.relief?.field
 if(!available&&activeTool==='Density')return setTool(lastTool)
 const painting=available&&mode!=='3D'&&activeTool==='Density'
 $('densityDock').hidden=!available||mode==='3D'
 $('densityTool').setAttribute('aria-expanded',String(painting))
 $('brushBar').hidden=!painting
 $('traceImage').hidden=!d.relief?.image
 $('traceImage').setAttribute('aria-pressed',String(drawing.tracing(d.relief?.image)))
 $('hint').hidden=painting
 $('densityOption').hidden=!d.relief
 $('printGuardRow').hidden=!deepPrint(d)||isSection(d)
 $('paintDensity').hidden=!available
 $('legacyField').hidden=d.relief?.field===3
 if(d.relief)$('legacyField').textContent=available?'This saved grid uses the earlier spacing. Choose a new study or Blank for the updated grid.':'This design keeps its original square grid. Choose a study or Blank to paint density on a continuous grid.'
 const hasPaint=available&&d.relief.paint.length>0
 $('clearDensity').hidden=!hasPaint
 $('clearAllDensity').disabled=!hasPaint
 $('undoDensity').disabled=history.lastEdit!=='density'
 $('paintDensity').setAttribute('aria-pressed',String(painting))
 highlight('brushBar','brush',painting?brush.mode:null)
 if(painting){
  $('brushStrength').disabled=brush.mode==='reset'
  drawing.setBrush(brush)
 }
}
function setTool(tool){
 collapse()
 if(tool!=='Density')lastTool=tool
 $('toolMenu').querySelector('span').textContent=tool==='Density'?'Tools':tool
 activeTool=tool
 drawing.setTool(tool)
 highlight('tools','tool',tool)
 updateBrush()
 if(mode==='Draw')$('hint').textContent=toolHint()
}
for(const [tool,icon] of Object.entries({Draw:'pencil','Wide draw':'brush',Erase:'eraser','Wide erase':'eraser',Select:'mouse-pointer-2',Pan:'hand'})){
 const b=document.createElement('button')
 b.title=tool;b.setAttribute('aria-label',tool);b.dataset.tool=tool;b.innerHTML='<i data-lucide="'+icon+'"></i>'
 b.onclick=()=>setTool(tool)
 $('tools').append(b)
}
highlight('tools','tool','Draw')
$('densityTool').onclick=()=>setTool(activeTool==='Density'?lastTool:'Density')
$('traceImage').onclick=()=>{
 const image=d.relief?.image
 if(!image)return
 drawing.trace(drawing.tracing(image)?null:fromCrop(image))
 $('traceImage').setAttribute('aria-pressed',String(drawing.tracing(image)))
}
$('brushBar').onclick=e=>{
 const next=e.target.closest('[data-brush]')?.dataset.brush
 if(!next)return
 brush.mode=next
 updateBrush()
}
$('brushSize').onchange=e=>{brush.radius=Number(e.target.value);updateBrush()}
$('brushStrength').onchange=e=>{brush.strength=Number(e.target.value);updateBrush()}
$('finishBrush').onclick=()=>{setTool(lastTool);$('densityTool').focus({preventScroll:true})}
$('paintDensity').onclick=()=>{
 setTool('Density')
 if(mode==='3D')changeMode(compact.matches?'Draw':'Split')
}
$('clearDensity').onclick=$('clearAllDensity').onclick=()=>commitDensity()
// Use the normal undo stack so redo, shortcuts and the toolbar agree.
// A brush undo must never roll back an unrelated change to the sculpture.
$('undoDensity').onclick=()=>{if(history.lastEdit==='density')back()}
// Render each preset from its own tile outlines, heights and palette.
function thumbnail(doc){
 const {parts}=resolve(doc)
 const canvas=document.createElement('canvas')
 canvas.width=240;canvas.height=180
 const ctx=canvas.getContext('2d')
 const project=(x,y,z)=>[.84*x+.54*y,.42*x-.65*y-.74*z]
 const face=(t,h)=>t.points.map(([x,y])=>project(t.x+x,t.y+y,h))
 const all=parts.flatMap(t=>[...face(t,0),...face(t,t.h)])
 const xs=all.map(p=>p[0]),ys=all.map(p=>p[1])
 const scale=Math.min(222/(Math.max(...xs)-Math.min(...xs)),164/(Math.max(...ys)-Math.min(...ys)))
 ctx.translate(120,90);ctx.scale(scale,scale)
 ctx.translate(-(Math.min(...xs)+Math.max(...xs))/2,-(Math.min(...ys)+Math.max(...ys))/2)
 function paint(points,color){
  ctx.beginPath();for(const p of points)ctx.lineTo(...p)
  ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.35/scale;ctx.strokeStyle='rgba(255,226,199,.28)';ctx.stroke()
 }
 const depth=t=>project(t.x,t.y,0)[1]
 for(const t of parts.sort((a,b)=>depth(a)-depth(b))){
  const top=face(t,t.h),bottom=face(t,0)
  top.forEach((p,i)=>{
   const j=(i+1)%t.n
   if(top[j][0]>p[0]){
    const wall=[p,top[j],bottom[j],bottom[i]]
    const shade=ctx.createLinearGradient(0,p[1],0,bottom[i][1])
    shade.addColorStop(0,p[1]>top[j][1]?'#180e1b88':'#180e1b35')
    shade.addColorStop(1,'#160c1abb')
    paint(wall,t.color);paint(wall,shade)
   }
  })
  paint(top,t.color)
 }
 return canvas.toDataURL()
}
// Presets inherit current manufacturing choices. Existing drafts retain their own settings.
let shownLayout
function renderStudies(){
 const layout=layoutId(d)
 if(layout===shownLayout)return
 shownLayout=layout
 $('studies').replaceChildren()
 for(const preset of gallery(layout==='hex'?undefined:layout)){
  const doc={...preset,step:0}
  const b=document.createElement('button'),img=new Image()
  img.alt='';img.src=thumbnail(doc)
  b.style.setProperty('--study',palettes[doc.palette].at(-1))
  b.style.setProperty('--pigment',palettes[doc.palette][2]||palettes[doc.palette][0])
  b.append(img,doc.name);b.dataset.study=doc.name
  b.onclick=()=>replace(presetWithBuild(doc,d),undefined,true);$('studies').append(b)
 }
}
$('new').onclick=()=>{
 const {image,omitted,contrast,inverted,depthMix,photoGain,formGain,structureGain,textureGain,subjectLift,background,refinePhoto,curvature,photoMode,bend,tilt,abstraction,sections,surfaceStep,heavyBacking,...blank}=d
 blank.width=Math.max(1,blank.width)
 if(d.relief)blank.relief=freeRelief(d.relief.image?'Ridge':d.relief.source,d.relief.bias,d.relief.seed,d.relief.regularity)
 if(d.pattern==='Image')blank.pattern=d.relief?'Terrain':'Ripple'
 replace({...blank,name:'Untitled',tiles:[],step:0,levels:undefined,increment:undefined,printSize:undefined})
 $('tools').querySelector('[data-tool=Draw]').click()
 changeMode('Draw')
}
function tab(id){
 if(id==='build')requestSectionPlan()
 for(const button of settings.querySelectorAll('.tabs button')){
  const active=button.id===id
  button.classList.toggle('active',active)
  button.setAttribute('aria-pressed',String(active))
  $(button.getAttribute('aria-controls')).hidden=!active
 }
 $('individual').hidden=!selected.size||id!=='shape';$('panel').scrollTop=0
 const tabs=document.querySelector('.tabs')
 if(portrait.matches){
  const delta=$('panel').getBoundingClientRect().top-tabs.getBoundingClientRect().bottom
  if(delta<0)settings.scrollTop+=delta
 }
}
for(const button of settings.querySelectorAll('.tabs button'))button.onclick=()=>tab(button.id)
$('deselect').onclick=()=>select(null)
$('resetTile').onclick=()=>{begin();remember();commitFootprint();chosen().forEach(t=>t.height=null);refresh()}
$('restore').onclick=()=>{begin();remember();commitFootprint();d.tiles.forEach(t=>t.height=null);refresh()}
// During a dense slider gesture update the value, model and viewport.
// Reconcile the rest of the inspector once on release (including touch).
const interactiveFields=new Set([...gainKeys,...Object.keys(sculptDefaults),'contrast','depthMix','curvature','subjectLift','background',
 'minimum','maximum','bevel_width','bevel_height','strength','angle','phase','wavelength'])
function field(parent,k,label,step=1,unit='mm'){
 let [lo,hi]=k==='levels'?[2,24]:k==='contrast'?[25,250]:k==='depthMix'?[1,99]:k==='curvature'?[1,100]:k==='subjectLift'?[-100,100]:['irregularity','strength','bias','regularity','background'].includes(k)?[0,100]:limits[k]??[24,180]
 if(Object.hasOwn(sculptDefaults,k)){lo=0;hi=k==='abstraction'?100:200}
 if(k==='bedMargin'){lo=0;hi=25}
 if(gainKeys.includes(k)){lo=0;hi=gainLimit(k)}
 const div=document.createElement('div')
 div.className='field'
 div.innerHTML='<div class="row"><label for="r-'+k+'">'+label+'</label><div class="num"><input aria-label="'+label+' value" type="number">'+unit+'</div></div><input type="range" id="r-'+k+'">'
 const [number,slider]=div.querySelectorAll('input')
 for(const input of [number,slider]){
  input.min=lo;input.max=hi;input.step=step
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
 }
 let floor
 function apply(v,fromTrack=false){
  if(!Number.isFinite(v))return
  if(!history.editing)begin()
  if(k==='minimum'&&d.pattern==='Level')d.maximum=Math.max(d.maximum,clamp(v,lo,hi))
  v=clamp(gainKeys.includes(k)||['levels','contrast','depthMix','subjectLift','background','curvature','bend','tilt','abstraction'].includes(k)?Math.round(v):v,lo,hi)
  if(k==='height'){commitFootprint();chosen().forEach(t=>t.height=v)}
  else if(k==='edge'||k==='width'){
   const factor=k==='edge'?edgeFactor(d,data.parts):1
   const width=clamp(v/factor,minWidth(d.layout,d),ranges(d).width[1])
   const stride=fromTrack?+slider.step:inch ? .00254 : .001
   if(!data.sections&&$('printGuard').checked&&deepPrint(d)&&width<d.width){
    // Holding the thumb against its stop should cost no further solves.
    if(fromTrack&&floor?.revision===rev&&floor.stride===stride&&width<d.width){
     slider.value=d.width*factor;fitNote(floor.note);return
    }
    const fit=fitPrintWidth(legacySize(d)?{...d,printSize:undefined}:d,width,stride/factor,data)
    d.width=fit.width
    refresh(false,k,fit.data)
    if(fit.limit){
     const size=inch?inches(d.width*factor)+' in':+(d.width*factor).toFixed(3)+' mm'
     const note=fit.limit+' limit · '+div.querySelector('label').textContent+' '+size+(fromTrack?' at this snap.':'')
     fitNote(note)
     floor={revision:rev,stride,note}
    }
    return
   }
   d.width=width
  }
  else if(d.omitted&&(k==='regularity'||k==='irregularity')){
   const shape=k==='regularity'?{relief:{...d.relief,regularity:Math.round(v)}}:{irregularity:v}
   const {doc,error}=printSubject({...d,...shape})
   if(error){message(error);controls();return}
   d=doc
  }
  else if(k==='regularity')d.relief={...d.relief,regularity:Math.round(v)}
  else if(k==='bias'){
   const map=d.relief&&spacingOf(d.relief)
   if(!map)return
   const bias=Math.round(v/10)*10
   if(map.field){
    const {doc,error}=resample(d,{...map,bias})
    if(error){message(error);controls();return}
    applyField(doc)
   }else d.relief=adaptiveField(map.source,bias,map.seed)
  }
  else d[k]=k==='minimum'?Math.min(v,d.maximum):k==='maximum'?Math.max(v,d.minimum):v
  const quick=fromTrack&&d.tiles.length>=256&&$('review').hidden&&
   (interactiveFields.has(k)||data.sections&&(k==='width'||k==='edge'))
  refresh(false,k,undefined,quick)
 }
 let scheduled=0
 function flush(inFrame=false){
  cancelAnimationFrame(scheduled);scheduled=0
  apply(+slider.value,true)
  if(inFrame&&frame){cancelAnimationFrame(frame);drawStudio()}
 }
 slider.oninput=()=>{
  if(d.tiles.length<256)return apply(+slider.value,true)
  if(!scheduled)scheduled=requestAnimationFrame(()=>flush(true))
 }
 const finishSize=()=>{
  if((k==='width'||k==='edge')&&d.method!=='print'&&d.method){
   needFit=true
   if(!frame)frame=requestAnimationFrame(drawStudio)
  }
 }
 slider.onchange=()=>{if(scheduled)flush();if(history.editing)remember();controls();finishSize()}
 // Intercept touch before the native range can jump to the finger position.
 // Keep vertical swipes available for scrolling, even over the thumb.
 const track=document.createElement('div')
 track.className='track'
 slider.before(track);track.append(slider)
 let drag
 track.onpointerdown=e=>{
  if(e.pointerType==='mouse')return
  if(!e.isPrimary)return
  e.preventDefault()
  track.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,value:+slider.value,active:false}
 }
 track.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.active){
   if(Math.abs(dy)>6&&Math.abs(dy)>=Math.abs(dx)){drag=null;return}
   if(Math.abs(dx)<10||Math.abs(dx)<1.5*Math.abs(dy))return
   drag.active=true
  }
  const delta=dx*(slider.max-slider.min)/Math.max(1,slider.clientWidth-19)
  slider.value=drag.value+delta
  slider.oninput()
 }
 track.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  if(drag.active)slider.onchange()
  drag=null
 }
 number.onchange=()=>{const value=inch&&unit==='mm'?parseInches(number.value):+number.value
  if(k==='edge'&&(!Number.isFinite(value)||mm(value)<lo||mm(value)>hi)){
   const bound=(v,fn)=>fn(v/(inch?25.4:1)*10000)/10000
   message('Use a side length from '+bound(lo,Math.ceil)+' to '+bound(hi,Math.floor)+(inch?' in':' mm'))
  }else if(number.value!==''&&Number.isFinite(value)){apply(unit==='mm'?mm(value):value);remember();finishSize()}
  else if(number.value)message('Enter a decimal or a fraction like 2 1/2.')
  controls()}
 fields[k]={div,set(v){
  const bounds=ranges(d)[k==='height'?'maximum':k]
  if(bounds)[lo,hi]=bounds
  if(k==='edge'){
   const factor=edgeFactor(d,data.parts)
   div.hidden=!factor||factor===1&&d.layout!=='voronoi'
   if(div.hidden)return
   lo=minWidth(d.layout,d)*factor;hi=ranges(d).width[1]*factor
   const title=d.layout==='mixed'?'Shared edge length':d.layout==='voronoi'?'Mean edge length':'Hex side length'
   div.title=d.layout==='mixed'?'Every octagon and square uses this side length.':d.layout==='voronoi'?'Average of all tile sides. Individual lengths vary as you draw.':''
   div.querySelector('label').textContent=title;number.setAttribute('aria-label',title+' value')
  }
  if(k==='width'){
   lo=minWidth(d.layout,d)
   const label=d.layout==='voronoi'?'Seed spacing':periodic(d.layout)||['triangle','weave','strip'].includes(d.layout)?'Edge length':d.layout==='mixed'?'Octagon · across flats':d.layout?'Square edge length':'Hex width · across flats'
   div.title=d.layout==='voronoi'?'Sets the overall scale of the cells. Individual distances vary.':''
   div.querySelector('label').textContent=label;number.setAttribute('aria-label',label+' value')
  }
  const converted=inch&&unit==='mm'
  const denom=converted&&snap?(k.startsWith('bevel_')?64:snap):0
  // Keep fine control on a phone. Typing a larger value expands the track.
  const print=!['cnc','panel'].includes(d.method)
  const span=print?{width:d.layout==='mixed'?180:120,edge:120,height:180,minimum:180,maximum:180,wavelength:1200}[k]:k==='wavelength'?6000:k.startsWith('bed_')?1000:600
  const end=span?Math.min(hi,Math.max(history.editing?+slider.max:0,span*Math.max(1,Math.ceil(v/span)))):hi
  const pitch=!inch&&unit==='mm'&&!k.startsWith('bed_')&&k!=='bedMargin'?(k.startsWith('bevel_')?Math.min(.1,metricSnap):metricSnap):0
  const range=denom?inchGrid(lo,end,denom):pitch?snapGrid(lo,end,pitch):{min:k==='edge'?Math.ceil(lo/step-1e-8)*step:lo,max:end,step}
  slider.min=range.min;slider.max=range.max;slider.step=range.step
  slider.title=denom?'Snaps to 1/'+denom+' in · Change in Shape':pitch?'Snaps to '+pitch+' mm':''
  if(converted)slider.setAttribute('aria-valuetext',inches(v)+' inches')
  else slider.removeAttribute('aria-valuetext')
  number.type=converted?'text':'number'
  number.title=converted?'Inches, e.g. 2 1/2 or 2.5':''
  number.step=k==='levels'?1:'any'
  number.min=converted?display(lo):lo;number.max=converted?display(hi):hi
  if(unit)number.nextSibling.textContent=converted?'in':unit
  number.value=converted?inches(v):k==='width'||k==='edge'?+v.toFixed(5):v;slider.value=v;slider.style.setProperty('--fill',100*(slider.value-range.min)/(range.max-range.min)+'%')}}
 $(parent).append(div)
}
function printerChoices(){
 const select=$('machine'),profile=d.printer
 const key=[inch,profile?.id,profile?.version,profile?.name].join()
 const size=(...xyz)=>xyz.map(v=>inch?+(v/25.4).toFixed(4):+v.toFixed(3)).join(' × ')+(inch?' in':' mm')
 if(select.dataset.key!==key){
  select.dataset.key=key
  const generic=[[180,180,180],[220,220,250],[256,256,256],[300,300,300]]
  select.replaceChildren(...generic.map(xyz=>new Option('Generic · '+size(...xyz),xyz.join())),new Option('Custom bed…',''))
  if(profile)select.prepend(new Option(profile.name,'profile'))
 }
 select.value=profile?'profile':[d.bed_x,d.bed_y,d.bed_z].join()
 if(select.selectedIndex<0)select.value=''
 const {x,y,margin}=printBed(d)
 const restricted=profile&&(profile.area[0]<profile.x||profile.area[1]<profile.y)
 $('bedUsable').textContent='Usable · '+size(x,y)+(restricted?' · Restricted bed':'')
 $('bedTitle').textContent=(profile?'Volume & margin':'Edit bed & margin')+' · '+size(d.bed_x,d.bed_y,d.bed_z)
 $('bedHelp').textContent=(restricted?'Centered area before margin · '+size(...profile.area)+'. ':'')+
  'Leave room for brims and purge lines.'+(profile?' Choose Custom bed to replace this profile.':'')
 for(const axis of ['bed_x','bed_y','bed_z'])fields[axis].div.hidden=!!profile
 fields.bedMargin.set(margin)
}
printerPicker(profile=>{
 if(poly?.active)return poly.printer(profile)
 if(!exportDialog.open)return
 begin();remember()
 d.printer=profile
 ;[d.bed_x,d.bed_y,d.bed_z]=[profile.x,profile.y,profile.z]
 $('bedCheck').open=false
 refresh(false,'machine')
})
$('machine').onchange=()=>{
 const choice=$('machine').value
 if(choice==='profile')return
 $('bedCheck').open=!choice
 if(choice||d.printer){
  begin();remember()
  delete d.printer
  if(choice)[d.bed_x,d.bed_y,d.bed_z]=choice.split(',').map(Number)
  refresh(false,'machine')
 }
 if(!choice){
  $('machine').value=''
  $('printer').querySelector('input').focus()
 }
}
$('enablePrintMarks').onclick=()=>changeDesign('numbers',true)
$('capGauge').onkeydown=$('keyGauge').onkeydown=$('thickness').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
for(const [i,label] of ['Bed width','Bed depth','Build height'].entries())field('printer','bed_'+'xyz'[i],label)
field('printer','bedMargin','Extra margin per edge',.5)
// Fit complete neighboring cells, leaving room for the outline at every size.
function swatch(layout,cells){
 const tiles=layout==='adaptive'?cellsFor(cells).map(c=>c.points):cells.map(([q,r])=>{
  const [x,y]=xy({q,r},100,layout)
  return profile(layout,{q,r},100).points.map(([a,b])=>[x+a,-y-b])
 })
 const xs=tiles.flat().map(p=>p[0]),ys=tiles.flat().map(p=>p[1])
 const left=Math.min(...xs),top=Math.min(...ys)
 const width=Math.max(...xs)-left,height=Math.max(...ys)-top
 const scale=Math.min(43/width,27/height)
 const paths=tiles.map((points,i)=>{
  const path=points.map(([x,y])=>[(24+(x-left-width/2)*scale).toFixed(2),(16+(y-top-height/2)*scale).toFixed(2)].join(',')).join(' ')
  return '<polygon points="'+path+'" fill="currentColor" fill-opacity="'+(points.length===3||i===0?.28:.06)+'"/>'
 })
 return '<svg aria-hidden="true" viewBox="0 0 48 32" stroke-linejoin="round">'+paths.join('')+'</svg>'
}
for(const [id,name,shapes,cells] of [
 ['voronoi','Voronoi','Freeform grid',[[0,0],[1,0],[0,1],[1,1],[2,0],[2,1]]],
 ['adaptive','Adaptive Voronoi','Denser on slopes',[
  [-.36,-.35],[-.05,-.36],[.29,-.34],[-.36,-.08],[.28,-.08],[-.29,.28],[.04,.33],[.39,.28],
  [-.24,.08],[-.1,.05],[-.09,-.11],[.05,-.18],[.09,.03],[.19,.14]
 ]],
 ['hex','Hexagonal','Regular hexagons',[[0,0],[1,0],[-1,0]]],
 ['square','Square','Squares',[[0,0],[1,0],[0,1],[1,1]]],
 ['triangle','Triangular','Equilateral triangles',[[0,0],[-1,1],[0,1],[1,1]]],
 ['weave','Trihexagonal','Triangles and hexagons',[[1,1],[1,-1],[0,0],[2,0]]],
 ['mixed','Truncated square','Octagons and squares',[[.5,.5],[0,0],[1,0],[.5,-.5]]],
 ['strip','Elongated triangular','Bands of squares and triangles',[[0,0],[2,0],[0,1],[1,1],[2,1]]],
 ...Object.entries(families).map(([id,[name,code]])=>{
  const g=periodic(id)
  const cells=g.patch({grand:2.8,rhombi:1.65,twelve:3.8,snubs:1.35,snubh:1.65}[id])
   .filter(t=>!['snubh','twelve'].includes(id)||g.position(t)[0]>=-.01).map(t=>[t.q,t.r])
  return [id,name,code,cells]
 })
]){
 const b=document.createElement('button')
 b.dataset.layout=id;b.title=name+' tiling / '+shapes
 const irregular=id==='voronoi'||id==='adaptive'
 if(irregular)b.classList.add('cellLayout')
 const code=irregular?shapes:periodic(id)?.code??({hex:'6.6.6',square:'4.4.4.4',triangle:'3.3.3.3.3.3',weave:'3.6.3.6',mixed:'4.8.8',strip:'3.3.3.4.4'})[id]
 b.innerHTML=swatch(id==='hex'?undefined:id,cells)+'<span>'+name+'</span><small>'+code.replaceAll('.',' · ')+'</small>'
 $('layouts').append(b)
}
const library=$('library')
$('browse').onclick=()=>{
 library.showModal()
 library.scrollTop=0
 $('layouts').querySelector('.active')?.focus()
}
$('libClose').onclick=()=>library.close()
library.onclick=e=>{if(e.target===library)library.close()}
// A layout draft returns to the same project. A fresh study, blank or
// imported design starts a separate history, even when names coincide.
function keepLayout(){
 const warning=store.keepLayout(d,localState())
 if(warning)message(warning)
}
function previousLayout(id){
 try{return store.previousLayout(id)}
 catch{message('Could not restore this layout. Opening a study.')}
}
$('layouts').onclick=e=>{
 const next=e.target.closest('button')?.dataset.layout
 if(!next)return
 library.close()
 if(next===layoutId(d))return
 const prior=previousLayout(next)
 replace(prior?.doc??presetWithBuild(gallery(next==='hex'?undefined:next)[0],d),prior,true)
 if(!d.tiles.length)changeMode('Draw')
}
const editImage=photoEditor()
const photo=imageImport(worker,()=>d,editImage,doc=>{
 replace(doc,{},false,true)
 $('panel').scrollTop=0
 if(scene){
  changeMode('3D')
  needFit='Top'
  highlight('views','view','Top')
 }
},()=>inch)
$('importImage').onclick=()=>{cancelDepth();syncSource(imageOf(d));photo.open()}
$('openImage').onclick=()=>{$('saveDialog').close();poly?.leave();$('importImage').click()}
$('invertHeights').onchange=()=>changeDesign('inverted',$('invertHeights').checked)
field('mixField','depthMix','Depth share',1,'%')
for(const k of gainKeys){
 const [title,description]=bandInfo[k]
 field('bandFields',k,title,1,'%')
 const caption=document.createElement('span')
 caption.textContent=description
 fields[k].div.querySelector('label').append(caption)
}
$('resetBands').onclick=()=>{
 begin();remember()
 d.depthMix=detailReference
 for(const k of gainKeys)delete d[k]
 refresh()
}
$('refinePhoto').onchange=e=>changeDesign('refinePhoto',e.target.checked)
field('subjectSliders','subjectLift','Subject lift',1,'%')
field('subjectSliders','background','Background depth',1,'%')
function editCrop(kind){
 const image=imageOf(d)
 if(!image||depthJob)return
 editImage(image,d,kind,depthInput(image),(next,settings,map,only)=>{
  if(image!==imageOf(d))return
  let doc={...d}
  if(d.relief){
   doc.relief={...d.relief,image:next}
   reuseField(doc.relief,d.relief)
  }else doc.image=next
  if(!image.depth&&next.depthVersion===2)doc.photoGain=newPhotoGain
  delete doc.background;delete doc.subjectLift
  Object.assign(doc,settings)
  const changed=only!==!!d.omitted||only&&image.mask!==next.mask
  if(changed&&only){
   const cut=printSubject(doc)
   if(cut.error)return cut.error
   doc=cut.doc
   if(cut.loose)message('Kept the largest group. Left out '+cut.loose+' detached '+(cut.loose===1?'tile.':'tiles.'))
  }else if(!only)doc=restoreBackground(doc)
  begin();remember(changed)
  d=doc
  if(changed)selected.clear()
  depthFailure=null
  refresh(changed)
 })
}
$('editSubject').onclick=()=>editCrop('subject')
$('sculptPhoto').onclick=()=>editCrop('sculpt')
$('trimSubject').onclick=()=>previewTrim(d,data,next=>{
 begin();remember(true)
 d=next;selected.clear();refresh(true)
 message('Trimmed to '+d.tiles.length+' tiles. Undo to restore the outline.')
})
let depthJob,depthFailure,lastMix=detailReference,lastPhoto
function cancelDepth(){
 depthJob?.controller.abort()
 depthJob=null
}
function syncSource(image){
 if(depthJob&&(image!==depthJob.image||d.pattern!=='Image'))cancelDepth()
 if(!image)return
 const mode=depthJob?.mode??sourceFor(d.depthMix)
 if(lastPhoto!==image.pixels){lastMix=image.depth&&!image.depthVersion?defaultDepthShare:detailReference;lastPhoto=image.pixels}
 const upgraded=image.depthVersion===2
 const bands=mode==='blend'&&upgraded&&d.refinePhoto&&!depthJob
 $('upgradeDepth').hidden=!image.depth||!!image.alternateDepth||!!depthJob||mode==='brightness'
 $('upgradeDepth').textContent=upgraded?'Estimate terrain from saved crop':'Update depth from saved crop'
 $('levelRow').hidden=!image.alternateDepth||mode==='brightness'||!!depthJob
 $('levelTerrain').checked=!!image.leveled
 $('refineHint').textContent=mode==='blend'&&upgraded?(bands?'Turn off for a direct brightness and depth mix.':'Turn on to shape form, structure and texture.'):'Soften spikes on curved faces.'
 $('editSubject').disabled=$('sculptPhoto').disabled=$('trimSubject').disabled=!!depthJob
 $('subjectFields').hidden=!image.mask
 fields.background.div.hidden=$('trimSubject').hidden=!!d.omitted
 $('editSubject').textContent=d.omitted?'Edit subject · cutout':image.mask?'Edit subject':'Isolate subject'
 if(mode==='blend'&&d.depthMix>0&&d.depthMix<100)lastMix=d.depthMix
 highlight('heightSources','source',mode)
 $('mixField').hidden=mode!=='blend'||!!depthJob||bands
 $('reliefBands').hidden=!bands
 if(bands)showBandBase($('bandBase'),$('resetBands'),lastMix,d)
 $('refinePhoto').checked=!!d.refinePhoto
 $('refineRow').hidden=$('refineHint').hidden=mode!=='blend'&&!(deepPrint(d)&&d.curvature)
 const note=$('sourceNote')
 note.setAttribute('aria-busy',String(!!depthJob))
 note.textContent=depthJob?stageText(depthJob.stage)+' Select Brightness to cancel.':
  image===depthFailure?depthError:!image.depth?depthHint+(colorCrop(image)?'':' Uses the saved grayscale crop.'):
  image.leveled&&mode!=='brightness'&&(mode==='depth'||bands)?terrainHint:
  bands?'Photo detail keeps the depth map and amplifies light variations.':
  mode==='blend'?lastMix+'% depth · '+(d.refinePhoto?'Original blend':(100-lastMix)+'% brightness'):
  mode==='depth'?(d.inverted?'Farther':'Nearer')+' surfaces rise. Depth is estimated.':
  d.inverted?'Darker areas rise.':'Lighter areas rise.'
}
for(const b of $('heightSources').children)b.onclick=()=>selectSource(b.dataset.source)
$('upgradeDepth').onclick=()=>selectSource(sourceFor(d.depthMix),true)
$('levelTerrain').onchange=()=>{
 const image=imageOf(d)
 if(!image?.alternateDepth||depthJob)return
 begin();remember()
 const owner=d.relief??d
 owner.image=levelTerrain(image,$('levelTerrain').checked)
 refresh()
}
async function selectSource(mode,upgrade=false){
 const image=imageOf(d)
 if(!image)return
 depthFailure=null
 if(mode==='brightness'||image.depth&&!upgrade){
  cancelDepth()
  const mix=mode==='brightness'?0:mode==='depth'?100:lastMix
  if((d.depthMix??0)!==mix)changeDesign('depthMix',mix)
  else syncSource(image)
  return
 }
 if(depthJob){depthJob.mode=mode;syncSource(image);return}
 // A saved design keeps its previous map until explicitly upgraded.
 const job=depthJob={controller:new AbortController(),image,mode}
 const timeout=setTimeout(()=>job.controller.abort(),120000)
 syncSource(image)
 try{
  const {source,planes}=depthInput(image)
  const map=await photoDepth(source,job.controller.signal,stage=>{if(depthJob===job){job.stage=stage;syncSource(image)}})
  if(job!==depthJob||image!==imageOf(d))return
  const maps=planes(map)
  begin();remember()
  const owner=d.relief??d
  if(image.depthVersion===2&&image.depth){
   // For an existing V2 file retain its exact camera map and gain settings.
   owner.image={...image,depth:maps.alternateDepth,alternateDepth:image.depth,leveled:true}
  }else{
   owner.image={...image,...maps}
   d.photoGain=newPhotoGain
   if(upgrade||d.refinePhoto===undefined)d.refinePhoto=true
   if(upgrade)lastMix=detailReference
  }
  d.depthMix=job.mode==='depth'?100:lastMix
  depthJob=null;refresh()
 }catch{
  if(job===depthJob){depthJob=null;depthFailure=image;syncSource(image)}
 }finally{clearTimeout(timeout)}
}
field('contrastField','contrast','Contrast',1,'%')
field('curveFields','curvature','Surface detail',1,'%')
field('sculptFields','bend','Curvature',1,'%')
field('sculptFields','tilt','Tilt',1,'%')
field('sculptFields','abstraction','Roundness',1,'%')
for(const b of $('curveFaces').children)b.onclick=()=>{
 if(!deepPrint(d)||surfaceMode(d)===b.dataset.face)return
 begin();remember();chooseSurface(d,b.dataset.face);refresh()
}
for(const [id,values] of [['nozzle',nozzleSizes],['layerHeight',layerSizes]]){
 $(id).replaceChildren(...values.map(n=>new Option(n+' mm',n)))
 $(id).onchange=()=>changeDesign(id,+$(id).value)
}
$('smoothSeams').onclick=()=>changeDesign('bevel_enabled',false)
field('height','height','Tile height',.1)
field('sizing','width','Hex width',.5)
field('sizing','edge','Hex side length',.1)
fields.edge.div.querySelector('.num input').id='hexEdge'
field('variation','irregularity','Irregularity',1,'%')
field('variation','regularity','Regularity',1,'%')
fields.regularity.div.title='Low values leave the points scattered. Higher values even out the spacing between neighbors. The tile count stays the same.'
field('variation','bias','Adaptive strength',10,'%')
$('shuffle').onclick=async()=>{
 const revision=rev,previous=d.relief?.field?null:checks()
 $('shuffle').disabled=true
 try{
  for(let attempt=0;attempt<6;attempt++){
   if(attempt)await new Promise(requestAnimationFrame)
   if(rev!==revision)return
   const next=randomCells(d,previous,1+Math.floor(Math.random()*2147483646))
   if(!next)continue
   begin();remember();Object.assign(d,next);refresh()
   return
  }
  message('Couldn’t keep all the connections. Try again or increase seed spacing.')
 }finally{
  $('shuffle').disabled=false
 }
}
field('bounds','minimum','Minimum height')
field('bounds','maximum','Maximum height')
field('wave','phase','Wave position',1,'°')
field('wave','wavelength','Wavelength')
field('wave','angle','Direction',1,'°')
field('levelCount','levels','Height levels',1,'')
let lastLevels=7,lastIncrement
const heightMode=()=>d.increment?'increment':d.levels?'stepped':d.step?'legacy':'continuous'
function setIncrement(value){
 if(!Number.isFinite(value)||value<.1||value>600){
  message('Enter a positive increment from 0.1 to 600 mm, or its equivalent in inches.')
  controls();return
 }
 if(value!==d.increment)changeDesign('increment',value)
 else controls()
}
$('increment').onchange=e=>setIncrement(mm(inch?parseInches(e.target.value):Number(e.target.value)))
$('increment').onkeydown=e=>{
 if(e.key==='Enter')e.target.blur()
 if(e.key==='Escape'){controls();e.target.blur()}
}
$('pitches').onclick=e=>{
 const pitch=e.target.closest('button')?.dataset.pitch
 if(pitch)setIncrement(Number(pitch))
}
$('heightModes').onclick=e=>{
 const mode=e.target.closest('button')?.dataset.choice
 if(!mode||heightMode()===mode)return
 begin();remember()
 d.step=0
 if(d.levels)lastLevels=d.levels
 if(d.increment)lastIncrement=d.increment
 d.increment=mode==='increment'?(lastIncrement??(inch?6.35:5)):undefined
 d.levels=mode==='stepped'?lastLevels:undefined
 refresh()
}
field('bevel','bevel_width','Bevel width',.01)
field('bevel','bevel_height','Bevel height',.01)
for(const opt of patterns)$('pattern').add(new Option(opt,opt))
function canSeparate(){
 if(!isSection(d))return true
 const {tiles}=restoreBackground(d)
 if(tiles.length>tileLimit||d.relief?.base?.tiles?.length>tileLimit||tiles.some(t=>!inRange(t,d.relief?.field))){
  message('This image needs sections. Use Import image and choose up to 2,048 tiles for individual parts.')
  controls();return false
 }
 if(d.width<1){message('Increase the finished size before switching to individual tiles.');controls();return false}
 return true
}
$('pattern').onchange=()=>{
 if($('pattern').value!=='Image'&&!canSeparate())return
 begin();remember();d.pattern=$('pattern').value
 if(d.pattern!=='Image')delete d.sections
 refresh()
}
$('printSections').onchange=e=>{
 if(!e.target.checked&&!canSeparate())return
 begin();remember()
 if(e.target.checked){d.sections=true;d.surfaceStep??=2}
 else delete d.sections
 refresh()
}
$('surfaceStep').onchange=e=>changeDesign('surfaceStep',+e.target.value)
$('backing').onchange=e=>changeDesign('heavyBacking',e.target.value==='heavy')
// Remember the preview surface locally without changing kit revisions.
function selectSurface(value){
 const i=Math.max(0,finishes.findIndex(([name])=>name===value))
 const [name,description]=finishes[i]
 if(finishSurface!==i)scene?.surface(i)
 finishSurface=i
 highlight('surfaceChoices','fx',String(i))
 $('surfaceName').textContent=name
 $('surfaceNote').textContent='Preview only · '+description
}
for(const [i,[name,description]] of finishes.entries()){
 const b=document.createElement('button')
 b.dataset.fx=String(i);b.title=description
 b.append(finishSample(i),name)
 b.onclick=()=>{
  if(finishSurface===i)return
  begin();remember();selectSurface(name)
  $('undo').disabled=false;$('redo').disabled=true
  updateBrush()
  persist(true)
 }
 $('surfaceChoices').append(b)
}
selectSurface(store.context?.surface)
for(const [name,colors] of Object.entries(palettes)){
 const gradient=gradientPalette(name)
 const b=document.createElement('button'),strip=document.createElement('span')
 b.dataset.palette=name
 strip.style.background=gradient?'linear-gradient(90deg,'+colors.join(',')+')':colors[0]
 b.append(strip,name)
 b.onclick=()=>{
  if(!d.wood&&name===d.palette)return
  begin();remember();d.wood='';d.palette=name;refresh()
 }
 $(gradient?'gradients':'solids').append(b)
}
for(const id of ['bevel_enabled','numbers'])$(id).onchange=()=>{begin();remember();d[id]=$(id).checked;refresh()}
$('name').onchange=()=>{begin();remember();d.name=$('name').value.trim()||'Untitled';refresh(false,'name')}
function outputSize(){
 const {width,height}=boundsOf(data.parts)
 $('outputWidth').value=inch?display(width):+width.toFixed(3)
 $('outputHeight').value=inch?display(height):+height.toFixed(3)
}
function dimensions(parts){
 const {width,height,peak}=Array.isArray(parts)?boundsOf(parts):parts,values=[width,height,peak]
 return values.map(x=>inch?display(x):+x.toFixed(1)).join(' × ')+(inch?' in':' mm')
}
for(const [id,axis] of [['outputWidth','width'],['outputHeight','height']]){
 const input=$(id)
 input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
 input.onchange=()=>{
  const n=mm(inch?parseInches(input.value):Number(input.value))
  const scale=boundsOf(data.parts)[axis]/d.width,width=n/scale
  const lo=minWidth(d.layout,d),hi=ranges(d).width[1]
  if(!Number.isFinite(width)||width<lo-1e-8||width>hi+1e-8){
   message('Enter a '+axis+' from '+stockSize(lo*scale,inch)+' to '+stockSize(hi*scale,inch)+'.')
   controls();return
  }
  begin();remember();d.width=clamp(width,lo,hi);refresh(true,'width')
 }
}
$('panelGrain').innerHTML=$('grain').innerHTML
function changeDesign(k,v){begin();remember();d[k]=v;refresh(false,k)}
for(const [id,values,prop] of [['species',woods,'wood'],['stains',stains,'stain']]){
 for(const name of Object.keys(values)){
  const b=document.createElement('button')
  b.dataset[prop]=name;b.title=name;b.setAttribute('aria-label',name)
  b.innerHTML='<i></i>'+(prop==='wood'?name:'')
  b.firstChild.style.backgroundColor=prop==='wood'?tone(name):tone('Oak',name)
  b.onclick=()=>changeDesign(prop,name)
  $(id).append(b)
 }
}
field('stainAmount','strength','Stain strength',1,'%')
for(const id of ['sheen','lightRig'])$(id).onclick=e=>{
 const v=e.target.closest('button')?.dataset.choice
 if(v)changeDesign(id,v)
}
$('clearWood').onclick=()=>changeDesign('wood','')
$('grain').onchange=$('panelGrain').onchange=e=>changeDesign('grain',e.target.value)
$('printConnection').onchange=e=>{
 begin();remember();delete d.printSize
 d.integrated={auto:true,builtin:'builtin',separate:false}[e.target.value];refresh()
}
for(const k of ['keySize','material','solidMode','slotFit'])$(k).onchange=e=>changeDesign(k,e.target.value)
// Use the same stock sizes for caps and walls, including measured boards.
for(const group of $('stock').querySelectorAll('optgroup'))$('capStock').append(group.cloneNode(true))
$('capStock').add(new Option('Custom thickness…','custom'))
$('capStock').onchange=e=>{
 const v=e.target.value
 if(v==='custom'){
  $('capGaugeRow').hidden=false
  $('capGauge').focus();$('capGauge').select()
 }else changeDesign('capStock',v==='wall'?v:Number(v))
}
$('capGauge').onchange=e=>{
 const v=mm(inch?parseInches(e.target.value):Number(e.target.value))
 if(!Number.isFinite(v)||v<1||v>24){message(labelMM('Use cap stock from 1 mm to 24 mm.'));controls();return}
 changeDesign('capStock',v)
}
$('keyStock').onchange=e=>{
 const v=e.target.value
 if(v==='custom'){
  $('keyGaugeRow').hidden=false
  $('keyGauge').focus();$('keyGauge').select()
 }else changeDesign('keyStock',v==='6.35'||v==='3.175'?+v:v)
}
$('keyGauge').onchange=e=>{
 const v=mm(inch?parseInches(e.target.value):Number(e.target.value))
 if(!Number.isFinite(v)||v<1||v>24){message(labelMM('Use key stock from 1 mm to 24 mm.'));controls();return}
 changeDesign('keyStock',v)
}
function solidControls(){
 const print=!['cnc','panel'].includes(d.method)
 const info=$('printKeyInfo')
 $('tabOption').hidden=!print||data.sections
 $('sectionBuild').hidden=!print||d.pattern!=='Image'
 $('printSections').checked=!!data.sections
 $('sectionSettings').hidden=!data.sections
 if(data.sections){
  $('sectionNote').textContent='Tiles share a hollow backing. Only the sections need keys. See the layout in Export.'
  const step=$('surfaceStep')
  $('backing').value=d.heavyBacking?'heavy':'light'
  if(step.dataset.unit!==String(inch)){
   step.dataset.unit=String(inch)
   step.replaceChildren(...[4,2,1].map((v,i)=>new Option(['Draft','Standard','Fine'][i]+' · '+display(v)+(inch?' in':' mm'),v)))
  }
  step.value=String(d.surfaceStep??2)
  step.disabled=!d.curvature
  $('surfaceHelp').textContent=d.curvature?'Finer spacing captures more detail and increases STL size. The preview may use fewer samples.':'Turn on curved faces for detail within tiles.'
 }else $('sectionNote').textContent='Fuse neighboring tiles into larger pieces sized for your printer.'
 const alert=$('printAlert')
 const warning=print&&checks().printWarning
 alert.hidden=!warning
 if(warning){
  const label=warning.summary+' · '+warning.fix
  if(alert.textContent!==label)alert.textContent=label
  alert.title=warning.message
  alert.onclick=()=>{
   if(immersive())leave()
   focusEditor(warning.field)
  }
 }
 if(print&&!data.sections){
  const choice=d.integrated==='builtin'?'builtin':d.integrated===false?'separate':'auto'
  $('printConnection').value=choice
  const {id,integrated}=data.joint
  const issue=warning?.message||(checks().groups>1?'Separate groups. Connect the gaps in Draw.':'')
  const label=integrated?'Built-in tabs':legacySize(d)?'Saved keys':'Separate keys'
  const {depth,maxDepth}=data.joint
  const range=maxDepth>depth?stockSize(depth,inch)+'–'+stockSize(maxDepth,inch):stockSize(depth??0,inch)
  const detail=integrated?stockSize(4,inch)+' reach · '+range+' sockets':labelMM((id+.1)+' mm long · '+depth+' mm deep')
  info.textContent=issue||(!data.edges.length?'No shared joints yet.':(choice==='auto'?label+' · ':'')+detail)
  info.classList.toggle('fitWarning',!!issue)
 }
 $('solid').hidden=d.method!=='cnc'
 if(d.method!=='cnc')return
 const select=$('keySize'),value=d.keySize||'legacy'
 if(select.dataset.units!==String(inch)){
  select.dataset.units=String(inch)
  select.replaceChildren(new Option('Auto · metric series','autoMM'),new Option('Auto · inch series','autoIn'))
  for(const k of ['legacy',...Object.keys(sizes).filter(k=>k!=='legacy').sort((a,b)=>Number(b.startsWith(inch?'i':'m'))-Number(a.startsWith(inch?'i':'m')))]){
   const imp=k.startsWith('i')
   select.add(new Option((k==='legacy'?'Original · ':'')+sizes[k].map(x=>imp?inches(x):x).join(' × ')+(imp?' in':' mm'),k))
  }
 }
 select.value=value
 const material=d.material||'Aluminum',density=densities[material]
 $('material').value=material
 const mass=data.parts.reduce((s,t)=>s+stockVolume(t),0)*density/1e9
 const weight=inch?(mass*2.20462262).toFixed(2)+' lb':mass.toFixed(2)+' kg'
 const dims=sizes[data.joint.id].map(x=>inch?inches(x):x).join(' × ')+(inch?' in':' mm')
 $('keyInfo').textContent=data.joint.error||(!data.edges.length?'No shared edges.':dims+' · '+data.edges.length+' keys · '+(value.startsWith('auto')?'Auto checks fit only. ':'')+'Alignment only. Support each tile independently.')
 $('stockInfo').textContent=material+' before cuts, excluding keys · ~'+weight+' at '+density+' kg/m³'
 $('solidWeight').textContent=material+' · ~'+weight+' before cuts, excluding keys'
 $('solidJoint').textContent=data.edges.length&&!data.joint.error?'Butterfly keys · '+dims+' each':''
}
$('stockForm').onchange=e=>changeDesign('stockForm',e.target.value)
const cncAxes=['cncX','cncY','cncZ']
const cncDims=values=>values.map(v=>inch?inches(v):+v.toFixed(4)).join(' × ')+(inch?' in':' mm')
$('cncProfile').replaceChildren(new Option('No machine limits',''),...Object.entries(machines).map(([id,[name]])=>new Option(name,id)),new Option('Custom travel','custom'))
$('cncProfile').onchange=e=>{
 const id=e.target.value,space=cncSpace(d)||[304.8,304.8,76.2]
 begin();remember()
 // Seed a new custom setup from the current router only once. Saved limits
 // may reserve room for workholding even on a larger machine.
 if(id==='custom')cncAxes.forEach((key,i)=>d[key]??=space[i])
 if(id)d.cncProfile=id
 else delete d.cncProfile
 refresh(false,'machine')
}
for(const key of cncAxes){
 const field=$(key)
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()}
 field.onchange=()=>{
  const v=mm(inch?parseInches(field.value):Number(field.value))
  if(!Number.isFinite(v)||v<=0||v>1e5){
   field.value=inch?inches(d[key]):d[key]
   message('Invalid travel. '+key.at(-1)+' stays at '+stockSize(d[key],inch)+'. Enter a positive value up to '+stockSize(1e5,inch)+'.')
   return
  }
  changeDesign(key,v)
 }
}
function cncControls(){
 const box=$('cncBox')
 box.hidden=!isCNC(d)
 if(box.hidden)return
 // Share one machine profile and keep it next to the active cutting method.
 const method=d.method==='panel'?$('panelMode'):$('solidMode').closest('label')
 if(method.nextElementSibling!==box)method.after(box)
 $('cncProfile').value=d.cncProfile||''
 $('cncAxes').hidden=d.cncProfile!=='custom'
 const space=cncSpace(d)
 if(!space){$('cncHint').textContent='Select a router or enter usable X, Y and Z travel.';return}
 cncAxes.forEach((key,i)=>{
  $(key).previousElementSibling.textContent=['X · length','Y · width','Z · height'][i]+(inch?' (in)':' (mm)')
  if(document.activeElement!==$(key))$(key).value=inch?inches(space[i]):+space[i].toFixed(6)
 })
 const {W,H}=boardLimits(d)
 const note=d.method==='panel'?'Precut stock to at most '+cncDims([Math.min(W,space[0]),Math.min(H,space[1])])+'. Grain follows X.':'Individual part bounds only. Allow for cutter clearance.'
 $('cncHint').textContent='XYZ · '+cncDims(space)+'. '+note+' Check clamps and tool reach in CAM.'
}
for(const id of ['boardWidth','boardLength'])$(id).onchange=e=>{
 const value=mm(inch?parseInches(e.target.value):Number(e.target.value))
 if(!Number.isFinite(value)||value<=0||value>1e5){message('Enter a positive board dimension up to '+stockSize(1e5,inch)+'.');controls();return}
 changeDesign(id,value)
}
$('sheetMode').onchange=e=>changeDesign('sheetMode',e.target.value)
$('wrap').onchange=e=>changeDesign('wrap',e.target.checked)
$('cncGap').onchange=e=>{
 const val=e.target.value.trim()?mm(inch?parseInches(e.target.value):+e.target.value):0
 if(!Number.isFinite(val)||val<0||val>300){message(labelMM('Choose between 0 mm and 300 mm'));controls();return}
 changeDesign('cncGap',val)
}
$('cutGap').onchange=e=>{
 const val=mm(inch?parseInches(e.target.value):+e.target.value)
 if(!Number.isFinite(val)||val<.1||val>30){message(labelMM('Choose between 0.1 mm and 30 mm'));controls();return}
 changeDesign(d.sheetMode==='cnc'?'bit':'kerf',val)
}
function units(on){
 inch=on
 try{localStorage.setItem(storagePrefix+'units',inch?'in':'mm')}catch{}
 gridChoice.firstChild.textContent=gridScale(inch).note
 scene?.gridUnits(inch)
 if(poly?.active)return
 fitNote()
 controls()
}
$('metric').onclick=()=>units(false)
$('imperial').onclick=()=>units(true)
const keySettings={print:true,cnc:true,panel:false}
let previewMethod
function controls(){
 cncControls()
 const cnc=d.sheetMode==='cnc'
 highlight('sheen','choice',d.sheen||'Satin')
 highlight('lightRig','choice',d.lightRig||'Studio')
 $('stainAmount').hidden=!d.stain||d.stain==='Natural'
 $('woodFinish').hidden=!d.wood
 $('colorFinish').hidden=!!d.wood
 $('panelMode').hidden=d.method!=='panel'
 $('solidMode').value=d.solidMode||'cnc'
 $('clearWood').hidden=!d.wood
 $('grain').value=$('panelGrain').value=d.grain||'vertical'
 $('slotSettings').hidden=!uKey(d)
 if(uKey(d)){
  const custom=typeof d.keyStock==='number'&&![3.175,6.35].includes(d.keyStock)
  $('keyStock').value=custom?'custom':String(d.keyStock||'wall')
  $('keyGaugeRow').hidden=!custom
  $('keyGaugeLabel').textContent='Key thickness ('+(inch?'in':'mm')+')'
  $('slotFit').value=d.slotFit||'auto'
  $('slotFit').options[0].text='Auto · '+(inchKeys({thickness:d.thickness})?'inch':'metric')+' wall stock'
  const fit=checks().fit,f=fork(fit)
  $('keyGauge').value=inch?inches(f.keyStock):f.keyStock
  const bit=stockSize(f.slot,inch)
  const tool=(f.relief?bit+' slot · '+stockSize(f.detailBit,inch)+' detail cutter':f.matched?bit+' bit':bit+' slot with a smaller cutter')+' · '+stockSize(f.depth,inch)+' deep from rim'
  const low=data.parts.some(t=>t.sides.length&&t.h+1e-5<(fit.flatSides[t.i].size===t.sides.length?f.web+capSize(d)+1:f.minHeight))
  $('slotInfo').textContent=!data.edges.length?'Add a neighboring tile to size the key.':
   low?'Too little height below the cap. Check marked tiles.':
   tool+(f.clearance?' · '+stockSize(f.clearance,inch)+' total slot clearance. ':'. Nominal fit · no added clearance. ')+keySummary(fit)+
   ' · '+stockSize(f.web,inch)+' high at rim'+(fit.uCount?' + '+stockSize(f.prong,inch)+' prongs.':'.')+(fit.flatCount?(fit.uCount?' Teal flat keys, gold U-keys. Glue flush.':' Glue flat keys flush.'):'')+
   (fit.uCount&&f.web<1.5*f.w-1e-6?' Shallow fit. Test the bridge on scrap.':' Test on scrap.')
 }
 $('stockForm').value=d.stockForm??'board'
 $('stockForm').options[1].text='Sheet goods · '+(inch?'48 × 96 in':'1219.2 × 2438.4 mm')
 $('boardFields').hidden=d.stockForm==='sheet'
 const board=boardLimits({...d,stockForm:'board'})
 for(const [id,title,v] of [['boardWidth','Actual width',board.H],['boardLength','Usable length',board.W]]){
  $(id+'Label').textContent=title+(inch?' (in)':' (mm)')
  $(id).value=inch?inches(v):v
 }
 $('baseHelp').textContent=d.plate!==false?'Adds a '+stockSize(9,inch)+' base. Turn off for open backs.':'Open back. Auto uses flat keys where U-keys won’t fit.'
 $('boardHelp').textContent='Use trimmed dimensions for each thickness. Grain runs lengthwise.'
 $('sheetMode').value=d.sheetMode||'saw'
 $('wrapLabel').hidden=!cnc
 $('wrap').checked=d.wrap!==false
 $('wrapNote').textContent=cnc?'Grain runs left to right. Allow clearance for angled cutters and holders.':'Grain runs left to right. Choose wood and stain in Finish.'
 $('cncGap').parentElement.hidden=!cnc
 $('cncExample').hidden=!cnc
 $('cncGapLabel').textContent='Minimum part gap'+(inch?' (in)':' (mm)')
 $('cncGap').value=d.cncGap?(inch?inches:display)(d.cncGap):''
 $('gapLabel').textContent=(cnc?'Straight bit diameter':'Saw kerf')+(inch?' (in)':' (mm)')
 for(const id of ['cutGap','thickness'])$(id).type=inch?'text':'number'
 $('cutGap').value=(inch?inches:display)(cnc?d.bit??6.35:d.kerf??3)
 highlight('species','wood',d.wood)
 highlight('stains','stain',d.stain||'Natural')
 $('stainName').textContent=d.stain||'Natural'
 if(d.wood)for(const b of $('stains').children)b.firstChild.style.backgroundColor=tone(d.wood,b.dataset.stain)
 $('metricSnapRow').hidden=inch
 $('metricSnap').value=String(metricSnap)
 $('markState').textContent=d.numbers?'On':'Off'
 $('markLabel').textContent=isCNC(d)?'V-engrave tile IDs':'Recess tile IDs'
 $('markHint').textContent=data.parts[0]?.face?'Recessed on a small ledge inside the rim. Plate maps flag missing IDs.':deepPrint(d)?'IDs stay upright and clear the sockets. Plate maps flag missing IDs.':'Numbers match the assembly map.'
 $('snapRow').hidden=!inch
 $('imageSize').hidden=d.pattern!=='Image'||!d.tiles.length
 if(!$('imageSize').hidden){
  $('sizeUnits').textContent=inch?'inches':'mm'
  outputSize()
 }
 if(data.sections){
  $('markLabel').textContent='Recess section IDs'
  $('markHint').textContent='One ID per section where it fits. The PDF labels every section.'
 }
 $('inchSnap').value=String(snap)
 $('metric').setAttribute('aria-pressed',String(!inch))
 $('imperial').setAttribute('aria-pressed',String(inch))
 $('stockHelp').textContent=inch?'Use measured thickness, such as 3/4 or 23/32.':'Use the measured thickness in mm.'
 $('stockLabel').textContent='Wall thickness ('+(inch?'in':'mm')+')'
 printerChoices()
 gridChoice.firstChild.textContent=gridScale(inch).note
 scene?.gridUnits(inch)
 const miter=lid(d)==='miter',linked=miter||typeof d.capStock!=='number'
 const top=capSize(d)
 $('capStock').disabled=miter
 $('capStock').options[0].text='Match wall stock · '+stockSize(d.thickness??3,inch)
 $('capStock').value=linked?'wall':String(top)
 if($('capStock').selectedIndex<0)$('capStock').value='custom'
 $('capGaugeRow').hidden=linked
 $('capGaugeLabel').textContent='Cap thickness ('+(inch?'in':'mm')+')'
 $('capGauge').value=inch?inches(top):top
 $('capHelp').hidden=!miter&&!bevelConflict(d)
 $('capHelp').textContent=miter?'A 45° miter uses matching cap and wall stock.':bevelConflict(d)?'Reduce bevel height below '+stockSize(top,inch)+' or choose a thicker cap.':''
 $('wood').hidden=d.method!=='panel'
 $('stock').value=String(d.thickness??3)
 if($('stock').selectedIndex<0)$('stock').value=''
 const method=d.method||'print'
 if(previewMethod!==method){
  previewMethod=method
  $('showKeys').checked=keySettings[method]
  scene?.showKeys(keySettings[method])
 }
 $('showKeyOption').hidden=!scene||!data.edges.length||!!data.joint?.error||(!data.joint?.integrated&&(checks().lightPreview||!!previewIssue(checks())))
 $('showKeyLabel').textContent=data.joint?.integrated?'Highlight built-in tabs':'Show installed keys'
 for(const opt of $('join').options)if(rimJoin(opt.value))opt.disabled=!openBack(d)
 $('join').value=d.join||'butterfly'
 $('lid').value=lid(d)
 $('bevel_enabled').disabled=lid(d)!=='overlay'
 $('bevelHint').hidden=lid(d)==='overlay'
 $('bevelHint').textContent=d.bevelPaused?'Bevels paused. They return with Full cap, solid stock or 3D print.':'Choose Full cap in Build to enable bevels.'
 $('grainEffect').textContent=d.method==='panel'?'Grain changes the cutting layout. Stain and sheen are preview only.':'Wood, stain and grain are preview only.'
 $('plateOption').hidden=d.method!=='panel'
 $('plate').checked=d.plate!==false
 $('method').value=d.method||'print'
 Object.assign($('thickness'),{min:display(1),max:display(24),step:'any',value:inch?inches(d.thickness??3):display(d.thickness??3)})
 $('sideStock').hidden=d.method!=='panel'
 $('stockInfo').textContent=d.method==='panel'?(openBack(d)?'Open back':stockSize(9,inch)+' base')+' · '+stockSize(top,inch)+' cap':''
 if(d.method==='panel'&&data.edges.length){
  if(openBack(d)&&!uKey(d)&&blockDepth(d.thickness)){
   $('stockInfo').textContent+='. '+2*data.edges.length+' backing blocks support the pockets in these thin walls. Choose Auto under Tile connection to use through-slots instead.'
  }else if(uKey(d))$('stockInfo').textContent+='. One slot in each adjoining wall. No backing blocks.'
  else $('stockInfo').textContent+='. Pockets cut directly into the '+(openBack(d)?'walls.':'base.')
 }

 solidControls()
 if(data.buildIssue)$('stockInfo').textContent=data.buildIssue
 else if(d.method==='panel'&&!$('buildBox').hidden){
  if(checks().issues.length)$('stockInfo').textContent=checks().issues[0].message
 }

 highlight('layouts','layout',layoutId(d))
 if(shownLayout!==layoutId(d)){
  const active=$('layouts').querySelector('.active')
  $('activeLayout').replaceChildren(active.firstChild.cloneNode(true),active.querySelector('span').cloneNode(true))
 }
 if(!poly?.active){
  $('undo').disabled=!history.canUndo;$('redo').disabled=!history.canRedo
  $('export').disabled=!d.tiles.length||!!pending
 }
 $('name').value=d.name
 $('exportBottom').disabled=!d.tiles.length||!!pending
 const useTabs=data.joint?.integrated||data.joint?.id===8&&d.integrated!==false
 const jointLabel=data.joint?.error?' seam':useTabs?' built-in tab':' key'
 $('counts').textContent=d.tiles.length+(d.tiles.length===1?' tile':' tiles')+'   ·   '+data.edges.length+jointLabel+(data.edges.length===1?'':'s')
 $('dimensions').textContent=d.tiles.length?dimensions(data.parts):'—'
 if(data.sections)$('counts').textContent=d.tiles.length.toLocaleString()+' tiles · Fused sections'
 if(!$('review').hidden)review()
 renderStudies()
 updateBrush()
 const tiles=chosen()
 $('individual').hidden=!tiles.length||$('shapePanel').hidden
 if(tiles.length){
  const ids=tiles.map(t=>tileIndex().get(key(t)).i),values=ids.map(i=>data.parts[i].nominal??data.parts[i].h)
  const mixed=Math.min(...values)!==Math.max(...values)
  $('tileName').textContent=tiles.length===1?'Tile '+(ids[0]+1):tiles.length+' selected'
  $('resetTile').disabled=tiles.every(t=>t.height==null)
  fields.height.set(values[0])
  const number=$('height').querySelector('.num input')
  if(mixed)number.value=''
  number.placeholder=mixed?'Mixed':''
  $('height').querySelector('label').textContent=data.parts[0]?.face?'Set flat height':tiles.length>1?'Set all heights':'Tile height'
 }
 const map=d.relief&&spacingOf(d.relief)
 $('variation').hidden=d.layout!=='voronoi'||!!d.relief&&!map
 fields.irregularity.div.hidden=!!d.relief
 fields.bias.div.hidden=!map
 fields.regularity.div.hidden=map?.field!==3
 const image=imageOf(d)
 if(map)fields.bias.div.title=image?'Higher strength puts more tiles along light and dark edges.':'Higher strength concentrates cells on steeper parts of the '+map.source+' terrain. Changing heights keeps the same grid.'
 const photoPattern=$('pattern').querySelector('option[value="Image"]')
 if(image&&!photoPattern)$('pattern').add(new Option('Image','Image'),0)
 if(!image)photoPattern?.remove()
 $('imageTone').hidden=d.pattern!=='Image'
 const curved=!!d.curvature&&deepPrint(d)&&d.pattern==='Image'
 const sculpt=curved&&d.photoMode==='sculpted'
 highlight('curveFaces','face',curved?surfaceMode(d):'flat')
 for(const b of $('curveFaces').children)b.disabled=!deepPrint(d)
 $('curveFields').hidden=!curved||sculpt
 $('sculptFields').hidden=!sculpt
 const groove=curved&&!sculpt&&d.bevel_enabled&&d.bevel_width>0
 $('smoothSeams').hidden=!groove
 $('curveHint').textContent=!deepPrint(d)?'Choose 3D print in Build for curved faces.':!curved?
  'Each tile has one height and a flat top.':
  sculpt?'Each tile follows its own patch of the image. Roundness softens ridges into domes and bowls.':
  'Print open side down. '+(d.curvature<100?'Set detail to 100% to match edge heights. ':
  'Edges match except at custom heights. ')+(groove?'Bevels leave a groove.':'')
 syncSource(image)
 $('invertHeights').checked=!!d.inverted
 const terrain=$('pattern').querySelector('option[value="Terrain"]')
 if(d.relief&&!image){
  const label=map?map.source+' terrain':'Terrain'
  if(!terrain)$('pattern').add(new Option(label,'Terrain'),0)
  else if(terrain.text!==label)terrain.text=label
 }else terrain?.remove()
 $('bevelLabel').textContent=sculpt?'Adaptive bevels':'Beveled edges'
 $('bevelPrint').hidden=!sculpt||!d.bevel_enabled
 $('adaptiveHint').hidden=!sculpt
 if(sculpt){
  $('nozzle').value=String(d.nozzle??.4)
  $('layerHeight').value=String(d.layerHeight??.2)
  const {small,omitted,reduced}=edgeSummary(d,data.parts)
  $('adaptiveHint').textContent=[d.bevel_enabled?'Bevels shrink to fit each tile.':'The tile faces meet without a bevel.',
   reduced?reduced.toLocaleString()+' reduced.':'',omitted?omitted.toLocaleString()+' omitted below print resolution.':'',
   small?small.toLocaleString()+' narrow tiles may lose detail.':'',d.bevel_enabled&&(d.layerHeight??.2)>=(d.nozzle??.4)?'Check layer height against nozzle size.':''].filter(Boolean).join(' ')
 }
 fields.bevel_width.div.querySelector('label').textContent=sculpt?'Target bevel width':d.layout==='voronoi'?'Min. bevel width':'Bevel width'
 fields.bevel_height.div.querySelector('label').textContent=sculpt?'Max. bevel height':'Bevel height'
 for(const [k,f] of Object.entries(fields))if(k!=='height'&&k!=='bedMargin'){
  if(k==='depthMix')f.set(lastMix)
  else if(gainKeys.includes(k))f.set(gainLevel(k,d,lastMix))
  else if(k==='curvature')f.set(d.curvature||100)
  else if(Object.hasOwn(sculptDefaults,k))f.set(d[k]??sculptDefaults[k])
  else if(k==='subjectLift'||k==='background')f.set(d[k]??(k==='background'?100:0))
  else if(k==='bias'){if(map)f.set(map.bias)}
  else if(k==='regularity'){if(map?.field===3)f.set(map.regularity)}
  else f.set(k==='edge'?d.width*edgeFactor(d,data.parts):d[k]??(k==='levels'?7:k==='contrast'?100:75))
 }
 $('pattern').value=d.pattern
 for(const id of ['bevel_enabled','numbers'])$(id).checked=d[id]
 $('bevel').hidden=!d.bevel_enabled
 fields.phase.div.hidden=fields.wavelength.div.hidden=!['Spiral','Dunes','Ripple','Tide'].includes(d.pattern)
 fields.angle.div.hidden=!['Dunes','Gradient','Tide'].includes(d.pattern)
 fields.maximum.div.hidden=d.pattern==='Level'
 $('distribution').hidden=d.pattern==='Level'||curved&&!sculpt&&d.curvature===100
 $('incrementMode').hidden=d.method!=='panel'&&!d.increment
 highlight('heightModes','choice',heightMode())
 $('incrementBox').hidden=!d.increment
 if(d.increment){
  const unit=inch?'in':'mm'
  $('incrementUnit').textContent=unit
  $('increment').value=inch?inches(d.increment):d.increment
  const presets=$('pitches')
  if(presets.dataset.unit!==unit){
   presets.dataset.unit=unit
   presets.replaceChildren(...heightPitches(inch).map(v=>{
    const b=document.createElement('button')
    b.dataset.pitch=v;b.textContent=stockSize(v,inch)
    return b
   }))
  }
  highlight('pitches','pitch',String(d.increment))
 }
 $('levelCount').hidden=!d.levels
 $('levelInfo').hidden=!d.levels&&!d.step&&!d.increment
 if(d.step){
  $('levelSummary').textContent='Saved spacing of '+display(d.step)+(inch?' in':' mm')+' preserved. Choose a mode to replace it.'
  $('levelList').textContent=''
 }else if(d.levels||d.increment){
  const values=[...new Set(heightLevels(d))]
  const fixed=d.tiles.filter(t=>t.height!=null).length
  const active=new Set(data.parts.filter(t=>t.height==null).map(t=>t.nominal??t.h))
  const used=active.size
  const label=v=>(inch?levelInches(v):v)+(inch?' in':' mm')
  const limit=d.increment&&d.maximum-values.at(-1)>.00006?' Last full step at '+label(values.at(-1))+'.':''
  $('levelSummary').textContent=used+' of '+values.length+' levels used.'+limit+(fixed?' Manual heights kept on '+fixed+(fixed===1?' tile.':' tiles.'):'')
  const list=group=>group.length>12?label(group[0])+' to '+label(group.at(-1))+' ('+group.length+')':group.map(v=>inch?levelInches(v):display(v)).join(' · ')+(inch?' in':' mm')
  const unused=values.filter(v=>!active.has(v))
  $('levelList').textContent=[used?'Used  '+list(values.filter(v=>active.has(v))):'',unused.length?'Unused  '+list(unused):''].filter(Boolean).join('\n')
 }
 $('restore').hidden=!d.tiles.some(t=>t.height!=null)
 if($('swatches').dataset.palette!==(d.wood||d.palette)){
  $('swatches').dataset.palette=d.wood||d.palette
  $('paletteName').textContent=!d.wood&&gradientPalette(d.palette)?d.palette:''
  $('solidName').textContent=!d.wood&&!gradientPalette(d.palette)?d.palette:''
  highlight('swatches','palette',d.wood?'':d.palette)
 }
 for(const b of $('studies').children)b.classList.toggle('current',b.dataset.study===d.name)
}
let guideLoading=false,pending=null,needFit=false
let previewBusy=false,previewStopping=false,queuedRevision=0
function stopPreview(){
 if(previewBusy&&!previewStopping){
  previewStopping=true
  worker.postMessage({mode:'cancelPreview'})
 }
}
let assessment,boardPlan
function boards(){
 if(!boardPlan)boardPlan=sheetPlan(checks().fit,data)
 return boardPlan
}
function showStudio(reset,meshes,keyPath){
 const check=checks()
 let board
 if(d.wood&&d.method==='panel'&&!check.issues.length&&data.parts.length&&!check.lightPreview){
  try{board=boards()}catch(error){$('stockInfo').textContent=error.message}
 }
 scene?.update(d,data,reset,meshes,check,board,keyPath,immersive()&&mode==='3D'?null:selected)
}
// The studio never needs to build thousands of pocket meshes to paint.
// Keep the actual manufacturing checks and kit geometry in the export path.
const checks=()=>assessment??={...inspectDesign(d,data),lightPreview:!!data.sections||d.tiles.length>256}
function requestDetails(){
 if(poly?.active)return
 if(!document.hidden&&mode!=='Draw'&&(scene?.under()||$('build').classList.contains('active')))requestSectionPlan()
 if(document.hidden||!scene||!d.tiles.length||mode==='Draw'||pending||checks().lightPreview)return
 if(frame){requestAnimationFrame(requestDetails);return}
 if(previewBusy){queuedRevision=rev;return}
 const known=scene.known()
 if(known.length===d.tiles.length&&known.every(Boolean))return
 // Keep the simple preview during edits that cannot yet be fabricated.
 const problem=previewIssue(checks())
 if(problem){
  if(d.method==='panel')$('stockInfo').textContent=problem.message+' See export checks.'
  return
 }
 previewBusy=true
 worker.postMessage({d,id:rev,mode:'preview',known})
}
// Keep older fixed-size kits reproducible until the user changes the geometry.
const legacySize=doc=>doc.printSize==='original'||doc.printSize==='compact'
let savedDoc,savedGeometry
const finishOnly=new Set(['wood','stain','strength','sheen','lightRig','name','heavyBacking'])
const machineFields=new Set(['machine','bed_x','bed_y','bed_z','bedMargin',...cncAxes])
function drawStudio(){
 drawing.update(data,selected,mode!=='3D')
 if(needFit&&mode!=='3D')drawing.fit()
 if(scene&&mode!=='Draw')showStudio(needFit)
 frame=0;needFit=false
}
function refresh(reset=false,changed,sized,quick=false){
 stopPreview()
 fitNote()
 applyJointChoice(d)
 if(legacySize(d)){
  const geometry=JSON.stringify([d.layout,d.width,d.minimum,d.maximum,d.pattern,d.angle,d.phase,d.wavelength,d.step,d.increment,d.levels,d.seed,d.irregularity,d.relief,d.tiles,d.curvature])
  if(savedDoc===d&&geometry!==savedGeometry)delete d.printSize
  savedGeometry=geometry
 }
 savedDoc=d
 if(data&&finishOnly.has(changed)){
  // These changes leave part geometry, hardware and blank placement intact.
  if(assessment)assessment.fit={...assessment.fit,[changed]:d[changed]}
 }else if(data&&machineFields.has(changed)){
  // Recheck stock, bed fit and section seams against the new limits.
  // Machine travel never changes tile geometry or photo sampling.
  assessment=boardPlan=heightComparison=null
 }else{
  data=sized??resolve(d)
  lookup=null
  assessment=boardPlan=heightComparison=null
 }
 rev++
 if(quick){
  if(changed==='width'||changed==='edge'){
   fields.width.set(d.width)
   fields.edge.set(d.width*edgeFactor(d,data.parts))
   outputSize()
  }else fields[changed].set(d[changed])
  if(d.tiles.length)$('dimensions').textContent=dimensions(data.parts)
 }else controls()
 hover()
 scene?.setSectionPlan(null)
 if(data.sections)$('joinHint').textContent='Inspect the underside for section outlines and keys.'
 needFit=reset||needFit
 if(!frame)frame=requestAnimationFrame(drawStudio)
 clearTimeout(timer)
 timer=setTimeout(()=>{
  persist()
  requestDetails()
 },d.tiles.length>=512?300:mode==='Split'?35:85)
}
function persist(force=false){
 const warning=store.save(d,rev,force===true,localState())
 if(warning)$('saved').textContent=warning
}
window.addEventListener('pagehide',persist)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){stopPreview();persist()}
 else requestDetails()
})
function download(file,name){
 const link=document.createElement('a')
 link.download=name;link.href=URL.createObjectURL(new Blob([file],{type:'application/octet-stream'}))
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const filename=()=>d.name.trim().replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'')||'Sculpture'
function exportSnapshot(){
 if(/^untitled$/i.test(d.name.trim())||!d.name.trim()){
  d.name=(d.relief?'Adaptive-Voronoi':d.layout==='voronoi'?'Voronoi':'Sculpture')+'-'+crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').slice(0,6).toUpperCase()
  store.save(d,rev,true,localState())
 }
 return store.revision(d,filename(),{inch,references:$('references').checked,aids:$('aids').checked})
}
const designs=saveDialog({
 replacedDraft:doc=>isSolid(doc)?poly.recovery():draft(),
 draft:()=>poly?.active?poly.draft():draft(),dimensions,persist:force=>poly?.active?poly.persist(force):persist(force),readDesign,getData:()=>data,inches:()=>inch,
 download:()=>poly?.active?poly.download():download(designJSON(d),filename()+'.hex.json'),
 restore:(doc,meta,recovered)=>{
  if(isSolid(doc)){poly.open(doc,meta,recovered);return}
  poly?.leave()
  replace(doc,meta)
  persist()
  if(!doc.tiles.length)changeMode('Draw')
  const item=meta?(meta.version?'version '+meta.version:'recovery draft'):'design file'
  message('Opened '+item+(recovered?' · Undo to return':' · Draft storage unavailable. Undo to return.'))
 }
})
$('save').onclick=()=>designs('save')
$('open').onclick=()=>designs('open')
navigationPreference($('navigation'))
if(globalThis.credits){
 $('helpCredits').href=globalThis.credits
 $('helpCredits').download='licenses.txt'
}
$('help').onclick=()=>{
 $('solidHelp').open=!!poly?.active
 $('modal').showModal()
}
$('close').onclick=()=>$('modal').close()
$('helpWorkshop').onclick=()=>{$('modal').close();poly?.leave();startWorkshop(null,true)}
$('helpCompare').onclick=()=>{$('modal').close();poly?.leave();compare()}
$('showKeys').onchange=()=>{
 keySettings[previewMethod]=$('showKeys').checked
 scene?.showKeys($('showKeys').checked)
}
$('keyView').onclick=()=>$('showKeys').click()
$('stock').onchange=$('join').onchange=$('lid').onchange=$('plate').onchange=$('method').onchange=$('thickness').onchange=e=>{
 if(e.target.id==='stock'&&!$('stock').value){
  $('thickness').focus();$('thickness').select();return
 }
 const thickness=mm(inch?parseInches($('thickness').value):Number($('thickness').value))
 if(e.target.id==='thickness'&&(!Number.isFinite(thickness)||thickness<1||thickness>24)){
  message(inch?'Enter a thickness from 0.04 to 0.9448 in, e.g. 3/4.':'Enter a thickness from 1 to 24 mm.')
  controls();return
 }
 const next=$('method').value
 if(next!=='print'&&!canSeparate())return
 begin();remember()
 if(next!=='print')delete d.sections
 if(next==='panel'&&!d.join&&d.thickness==null){
  d.thickness=inch?12.7:12
  // New panel jobs use matching stock and open backs. Preserve existing
  // stock, kerf, plate and joinery choices on import or method changes.
  if(d.plate===undefined)$('plate').checked=false
  $('join').value=$('plate').checked?'straight':'auto'
  d.kerf??=inch?3.175:3
 }
 if(next==='cnc'&&d.method!=='cnc'&&!d.solidMode)d.solidMode='manual'
 if(next==='cnc'&&d.method!=='cnc'&&!d.keySize)d.keySize=inch?'autoIn':'autoMM'
 d.method=next
 if(next==='print'){d.printJoint='deep';d.integrated??=true}
 if(next==='panel'){
  d.stockForm??='board'
  d.capStock??='wall'
  d.plate=$('plate').checked
  if(e.target.id==='stock'&&$('stock').value)d.thickness=+$('stock').value
  else if(e.target.id==='thickness'||d.thickness==null)d.thickness=thickness
  d.join=e.target.id==='plate'&&!d.plate?'auto':d.plate&&rimJoin($('join').value)?'straight':$('join').value;d.lid=e.target.id==='method'&&d.lid?d.lid:$('lid').value
 }
 refresh()
}
// Schedule packing once per revision. A slow response for a previous printer,
// design or dialog must never enable a download for the current one.
let plateReview,plateTimer,planningRevision
function showSectionPlan(summary,error){
 const visible=data?.sections&&$('sectionOverlay').checked
 scene?.setSectionPlan(visible?summary:null)
 if(!data?.sections)return
 $('joinHint').textContent=!visible?'':error?'Check the layout in Export.':!summary?'Planning sections…':
  summary.sections.length===1?'One piece. No joining keys needed.':
  summary.sections.length+' sections · '+summary.keys.length+' keys. Inspect the underside for joins.'+
   (summary.issue?' Check red sections in Export.':'')
}
function requestSectionPlan(){
 if(!data?.sections||!$('sectionOverlay').checked||!d.tiles.length)return
 const result=reviewPlates()
 showSectionPlan(result.summary,result.error)
}
function edgeAdvice(){
 if(surfaceMode(d)!=='sculpted')return ''
 const {small,omitted,reduced}=edgeSummary(d,data.parts)
 return [reduced?reduced.toLocaleString()+' bevels reduced to fit.':'',
  omitted?omitted.toLocaleString()+' bevels omitted below print resolution.':'',
  small?small.toLocaleString()+' narrow tiles may lose detail in the slicer.':''].filter(Boolean).join(' ')
}
function reviewPlates(){
 if(plateReview?.id===rev)return plateReview
 plateReview={id:rev,waiting:true}
 clearTimeout(plateTimer)
 plateTimer=setTimeout(()=>{
  plateTimer=null
  sendPlateRequest()
 },80)
 return plateReview
}
// A queued plan needs only a revision, never another copy of a large
// photo design. Send the newest request once both the timer and worker
// are clear. Closing and reopening review can rejoin an in-flight job.
function sendPlateRequest(){
 if(plateTimer||planningRevision!=null||!plateReview?.waiting||plateReview.id!==rev)return
 if(!exportDialog.open&&!data.sections)return
 planningRevision=rev
 worker.postMessage({id:rev,d,mode:'plates',inch})
}
let estimateJob=0,estimating=null,displayedFilament
function stopEstimate(){
 if(!estimating)return
 worker.postMessage({mode:'cancelEstimate'})
 estimating=null
}
function requestFilament(valid){
 $('filament').hidden=!valid
 if(!valid||pending||guideLoading||estimating&&estimating.rev!==rev)stopEstimate()
 if(!valid)return
 const {filament,detailed,estimateError}=plateReview
 const [standard,reinforced]=filament||[]
 $('plaTotal').textContent=standard?'PLA · Standard ~'+usage(standard.total):'Estimate PLA usage'
 $('refinePLA').hidden=detailed
 $('refinePLA').disabled=!!pending||guideLoading
 $('refinePLA').textContent=estimating?'Stop refinement':'Refine from 3D models'
 $('plaNote').textContent=estimating?estimating.progress:estimateError?'Could not refine. Check usage in your slicer.':
  detailed?'Detailed estimate from the 3D models.':standard?'Quick estimate from part dimensions. Refining large designs can take a few minutes.':'Check usage in your slicer or calculate from the 3D models.'
 // The browser dispatches <details> toggle after it reveals the content.
 // Prepare the breakdown with the total so the first frame is complete.
 if(displayedFilament===filament)return
 displayedFilament=filament
 if(!standard){$('plaDetails').textContent='';return}
 $('plaDetails').textContent=[...filament.map(p=>p.name+' ~'+usage(p.total)+(data.joint.integrated?' including tabs':data.edges.length?'\nTiles '+usage(p.bodies)+'   /   Keys '+usage(p.keys):'')),
  'Per plate · Standard / Reinforced\n'+standard.plates.map((v,i)=>String(i+1).padStart(2,'0')+'   '+usage(v)+'   /   '+usage(reinforced.plates[i])).join('\n'),
  assumptions(data.joint.integrated)].join('\n\n')
}
$('filament').ontoggle=()=>{
 if(!$('filament').open&&estimating){
  stopEstimate()
  if(exportDialog.open&&!$('filament').hidden)requestFilament(true)
 }
}
$('refinePLA').onclick=()=>{
 if(estimating)stopEstimate()
 else{
  estimateJob++
  estimating={id:'pla:'+estimateJob,rev,progress:'Sampling the 3D models…'}
  worker.postMessage({id:estimating.id,d,mode:'filament'})
 }
 requestFilament(true)
}
function showFilament(result){
 if(!estimating||result.id!==estimating.id||estimating.rev!==rev)return
 if(result.mode==='estimateProgress'){
  estimating.progress='Refining · '+result.done+' / '+result.total+' tiles'
  $('plaNote').textContent=estimating.progress
  return
 }
 estimating=null
 if(result.filament)Object.assign(plateReview,{filament:result.filament,detailed:true})
 plateReview.estimateError=!!result.error
 requestFilament(true)
}
let capLoading=false,capView,startCorners=false
let workshop
function startWorkshop(wallId,demo=false){
 const design=demo?restoreDesign(walnut):d,units=inch
 const stem=demo?'Walnut-trio':filename()
 const dialog=$('workshop')
 dialog.showModal()
 workshop=workPlayer(dialog,design,units,{
  wallId,stem,aids:demo||$('aids').checked,
  sample:demo?walnut:null,save:download,post:message=>worker.postMessage(message),
  openCap:review=>{
   $('capReview').showModal()
   try{capView=capPlayer($('capReview'),review,design,units,(bytes,label)=>download(bytes,stem+'-'+label+'.stl'),false)}
   catch(error){$('capReview').close();throw error}
  }
 })
}
$('showWorkshop').onclick=()=>startWorkshop()
$('workshop').onclose=()=>{workshop?.dispose();workshop=null}
function capReady(){
 capLoading=false
 $('processLabel').textContent='Preview build process'
 $('showCap').disabled=$('kit').disabled||!scene
}
$('showCap').onclick=()=>{
 capLoading=true
 $('showCap').disabled=true
 $('processLabel').textContent='Preparing build…'
 worker.postMessage({id:rev,mode:'cap',d,inch})
}
$('capClose').onclick=()=>$('capReview').close()
$('capReview').onclose=()=>{capView?.();capView=null}
let assemblyLoading=false,assemblyView
function assemblyReady(){
 assemblyLoading=false
 $('showAssembly').textContent='Preview assembly'
 $('showAssembly').disabled=$('kit').disabled
}
$('showAssembly').onclick=()=>{
 assemblyLoading=true
 $('showAssembly').disabled=true
 $('showAssembly').textContent='Preparing parts…'
 worker.postMessage({id:rev,mode:'assembly',d})
}
$('assemblyClose').onclick=()=>$('assembly').close()
$('assembly').onclose=()=>{assemblyView?.();assemblyView=null}
let benchLoading=false
$('references').onchange=$('aids').onchange=review
$('seeJigs').onclick=()=>{
 benchLoading=true
 $('seeJigs').disabled=true
 $('seeJigs').textContent='Preparing jigs…'
 worker.postMessage({id:rev,d,mode:'aids',inch,stem:''})
}
$('exitBench').onclick=()=>$('bench').close()
$('bench').onclose=()=>$('bench').querySelector('iframe').removeAttribute('srcdoc')
function benchReady(){
 benchLoading=false
 $('seeJigs').textContent='Inspect jigs in 3D'
 $('seeJigs').disabled=$('kit').disabled
}
const exportDialog=$('exportDialog')
function closeReview(){
 if(!data.sections){clearTimeout(plateTimer);plateTimer=null}
 stopEstimate()
 if((!data.sections&&plateReview?.waiting)||plateReview?.error)plateReview=null
 $('filament').open=false
 $('review').hidden=true
 exportDialog.close()
}
function focusEditor(id){
 if(id==='drawing'){changeMode('Draw');return}
 if(id==='r-height'&&checks().printWarning?.tile)select(key(data.parts[checks().printWarning.tile-1]))
 const shape=id==='shape'||id.startsWith('r-')||id==='increment'||id==='outputWidth'
 tab(shape?'shape':'build')
 if(id==='numbers')$('markOptions').open=true
 let target=$(id)
 if(!target?.getClientRects().length)target=shape?$('r-edge'):$('method')
 if(!target?.getClientRects().length)target=$(shape?'shape':'build')
 target.scrollIntoView({block:'nearest'})
 target.focus({preventScroll:true})
}
function editFromReview(id){
 closeReview()
 focusEditor(id)
}
function exportNotice(text,error=false){
 if(!exportDialog.open){if(text)message(text);return}
 $('exportStatus').classList.toggle('error',error)
 $('exportStatus').textContent=text
}
let heightComparison
function heightOption(available){
 // Changing kit extras or waiting for the worker must not re-plan the boards.
 if(available&&heightComparison?.inch!==inch){
  heightComparison={inch}
  // An optional comparison must never block downloading the current design.
  try{heightComparison.tip=simplerHeights(d,data,inch)}
  catch(error){console.warn('Height comparison unavailable',error)}
 }
 const tip=available&&heightComparison.tip
 $('heightTip').hidden=!tip
 if(!tip)return
 const {before,after,increment,change}=tip
 const saved=before-after
 $('heightSaving').textContent=saved+' fewer wall height'+(saved===1?'':'s')
 $('heightChange').textContent=before+' heights → '+after+' with '+stockSize(increment,inch)+' steps. Largest change ≈ '+stockSize(+change.toFixed(4),inch)+'.'
 $('tryHeight').textContent='Try in Shape'
 $('tryHeight').disabled=!!pending
 $('tryHeight').onclick=()=>{
  begin();remember()
  if(d.levels)lastLevels=d.levels
  d.step=0;d.levels=undefined;d.increment=increment
  closeReview()
  refresh()
  focusEditor('increment')
  message('Using '+after+' heights. Undo to restore '+before+'.')
 }
}
function reviewTools(list){
 $('tooling').hidden=!list
 if(!list)return
 $('toolCount').textContent=list.summary
 $('toolWarning').hidden=!list.warning
 $('toolWarning').textContent=list.warning
 $('toolList').replaceChildren(...list.rows.map(({name,job})=>{
  const li=document.createElement('li'),b=document.createElement('b')
  b.textContent=name
  li.append(b,job)
  return li
 }))
 const m=list.marking
 $('toolNotes').textContent=[...list.rows.map(r=>r.name+' · '+r.detail),...list.notes,
  m&&('IDs · '+m.angle+'° point · '+m.depthText+' deep × '+m.widthText+' wide. '+m.instruction+' '+m.tip),
  list.idOnly?'To skip the ID cutter, turn off V-engrave tile IDs under Build.':'',list.check].filter(Boolean).join('\n\n')
}
function reviewSections(){
 const {summary,waiting,error:planError,count}=reviewPlates()
 const error=planError||summary?.issue
 const disabled=!!pending||!summary||!!error
 requestFilament(false)
 for(const id of ['reviewNotes','heightTip','budget','tooling','aidBox','showWorkshop','showCap','enablePrintMarks','printMarks','patternFileHelp','tableFileHelp','shopFileHelp','supportNote'])$(id).hidden=true
 $('plateFileHelp').hidden=false
 $('sectionMap').hidden=!summary
 $('fitBox').hidden=!summary?.keys.length
 $('testFit').disabled=!!pending||!summary?.keys.length
 $('testFit').textContent=pending?.fit?'Building test fit…':'Download joint test'
 $('fitNote').textContent='Test the thinnest socket wall with two matching seam samples and a key.'
 $('guide').disabled=guideLoading||disabled
 $('kit').disabled=disabled
 if(!pending)$('kit').textContent=waiting?'Planning sections…':'Download section kit'
 $('correction').hidden=!error
 $('reason').textContent=(summary&&sectionWarning(summary,inch))||labelMM(error||'')
 const lift=summary&&sectionLift(d,summary,inch)
 const gaps=summary?.unconnected?.length||/Draw|islands/.test(error)
 const low=summary?.lowSections.length,high=summary?.highSections.length
 const pin=summary?.lowOverrides[0]??summary?.highOverrides[0]
 $('fix').textContent=lift?'Raise all heights by '+lift.label:gaps?'Edit outline':pin?'Edit tile '+pin:low||high?'Edit heights':'Edit size'
 $('fix').onclick=()=>{
  if(pending)return
  if(lift){
   begin();remember()
   liftSections(d,lift.lift)
   refresh()
   exportNotice('Raised all heights by '+lift.label+'. Undo in the studio to restore the previous heights.')
  }else if(pin&&!gaps){
   closeReview()
   select(key(data.parts[pin-1]))
   focusEditor('r-height')
  }else editFromReview(gaps?'drawing':low?'r-minimum':high?'r-maximum':'outputWidth')
 }
 $('kitContents').textContent='One STL per section, a PDF placement map and the editable design.'+(summary?.keys.length?' Includes a separate key plate.':'')
 $('methodHelp').textContent=''
 $('plateNote').textContent=waiting?'Finding seams and checking the bed…':''
 if(!summary)return
 const {sections,keys,grams,limited}=summary
 drawSectionMap($('sectionMap'),summary,inch)
 showSectionPlan(summary)
 $('supportNote').textContent=edgeAdvice()
 $('supportNote').hidden=!$('supportNote').textContent
 $('plateNote').textContent=sections.length+(sections.length===1?' section':' sections')+(keys.length?' · '+keys.length+(keys.length===1?' key':' keys'):'')+(error?'':' · '+count+(count===1?' plate':' plates'))
 if(error)return
 $('methodHelp').textContent=(keys.length?'Each section prints as one piece. Keys align the seams from below. Support each section independently. ':'')+'Center each STL, open rim down. Check brims, purge lines and rib bridges in your slicer.'
 $('filament').hidden=false
 $('refinePLA').hidden=true
 $('plaTotal').textContent='About '+grams.toLocaleString()+' g PLA'
 const delta=summary.thick-summary.light
 $('materialSaving').hidden=$('materialSwitch').hidden=delta<=0
 $('materialSaving').textContent=d.heavyBacking?'Light backing saves about '+delta+' g.':'Light backing uses about '+delta+' g less than the thicker option.'
 $('materialSwitch').textContent=d.heavyBacking?'Use light backing':'Use thicker backing'
 $('materialSwitch').disabled=!!pending||guideLoading
 $('materialSwitch').onclick=()=>changeDesign('heavyBacking',!d.heavyBacking)
 $('plaNote').textContent=labelMM(summary.materialNote)
 $('plaDetails').textContent=summary.breakdown+'\n\nExcludes supports, brims and purge. Confirm in your slicer.'
 if(limited)$('methodHelp').textContent+=' Some long edges use wider sample spacing to limit file size.'
 const manual=d.numbers?sections.filter(s=>!s.mark).length:0
 $('printMarks').hidden=!manual
 $('printMarks').textContent=manual?'Mark '+manual+' section ID'+(manual===1?'':'s')+' by hand using the PDF.':''
}
function review(){
 const builtIn=data.joint?.integrated
 const method=$('method').value,print=method==='print',panel=method==='panel'
 $('reviewName').textContent=d.name
 $('reviewCounts').textContent=$('counts').textContent
 $('reviewSize').textContent=$('dimensions').textContent
 $('reviewSolid').hidden=method!=='cnc'
 $('reviewMethod').textContent=$('method').selectedOptions[0].text+(print?'':isCNC(d)?' · CNC':panel?' · Saw':' · Manual')
 $('printerBox').hidden=!print&&!(panel&&$('aids').checked)
 $('plateNote').hidden=!print
 $('fitBox').hidden=!print
 $('showAssembly').hidden=$('references').closest('label').hidden=!!data.sections
 if(data.sections)return reviewSections()
 $('sectionMap').hidden=true
 $('materialSaving').hidden=$('materialSwitch').hidden=true
 $('refinePLA').hidden=false
 if(print){
  const pair=!data.joint.error&&testPair(d,data)
  $('testFit').disabled=!!pending||!pair
  $('testFit').textContent=pending?.fit?'Building test fit…':'Download test fit'
  $('fitNote').textContent=data.joint.error||(pair?builtIn?'Two wall sections with a built-in tab and '+stockSize(pair[0].jointDepth,inch)+' socket.':'Two wall sections and one matching key, '+stockSize(data.joint.id+.1,inch)+' long × '+stockSize(keyDepth(checks().fit),inch)+' deep.':'Draw two tiles sharing a keyed edge to test the fit.')
 }
 const kit=kitPlan(checks().fit,data,{references:$('references').checked,aids:$('aids').checked})
 $('referenceLabel').textContent=kit.extras
 $('kitContents').textContent=kit.description
 $('plateFileHelp').hidden=kit.form!=='print'
 $('patternFileHelp').hidden=!kit.required.includes('Templates - Letter.pdf')&&!(kit.production&&!kit.lean)
 $('shopFileHelp').hidden=!kit.profiles
 $('tableFileHelp').hidden=!$('references').checked&&!kit.required.some(name=>name.endsWith('.csv'))
 if(!pending)$('kit').textContent=kit.button
 if(!panel)$('methodHelp').textContent=checks().fit.rimDown?
  'Curved faces up · Open rims on the bed. Check the bridges and first layer in your slicer. Print one tile before the set.':
  print?'Print face down. Check the joint with a test fit first.':'Check stock and fit on a sample before making the set.'
 const {parts,edges}=data
 const {groups,panel:panelIssues,fit,badBevel,conflicts}=checks()
 let large=[],plates
 const blockedLayout=(print||d.relief?.field)&&(groups!==1||checks().issues.length>0)
 if(print&&blockedLayout){
  $('plateNote').textContent='Plate layout follows the fit and connection checks.'
 }else if(print){
  plates=reviewPlates()
  large=plates.large||[]
  const count=plates.count
  $('plateNote').textContent=plates.waiting?'Arranging '+parts.length+' tiles on the print bed…':plates.error?'Plate layout unavailable.':
   (large.length?'Adjust bed or tile size.':count+' plate'+(count===1?'':'s')+(edges.length?builtIn?' with built-in tabs.':' including keys.':'.'))+' '+stockSize(d.bedMargin??defaultMargin,inch)+' edge margin · '+stockSize(gap,inch)+' between parts.'
 }
 let issue
 const flag=(id,label,reason)=>{issue??={id,label,reason}}
 const warning=print&&checks().printWarning
 if(warning&&warning.field!=='numbers'){
  flag(warning.field,warning.fix,warning.message)
 }else if(!print&&groups>1&&d.relief?.field&&d.relief.paint.some(m=>m[2]>1)){
  flag('r-width','Adjust seed spacing',groups+' groups after fitting joints. Increase seed spacing or brush Less dense over fine details. Check for gaps in Draw.')
 }else if(groups!==1)flag('drawing','Edit footprint',groups?'The design has '+groups+' separate groups. Connect them along shared edges or remove isolated tiles.':'Draw at least one tile.')
 const listIds=ids=>ids.length<=12?ids.join(', '):ids.slice(0,10).join(', ')+' and '+(ids.length-10)+' more'
 const lines=[]
 let support=''
 const bodies=blockedLayout?parts.length:print?plates?.bodies:panel?panelFamilies(parts).length:bodyGroups(parts).length
 if(bodies<parts.length)lines.push(panel?bodies+' panel outline'+(bodies===1?'':'s')+'. Each tile has its own cut heights and seat locations.':bodies+' distinct bodies before numbering. Matching tiles share a drawing.')
 if(d.layout==='voronoi')lines.push(uKey(d)?'Only seams with room for a slot in both walls receive keys. Try thinner stock if groups separate.':'Only seams with room on both sides receive connections. Increase seed spacing if groups separate.')

 let invalid=false
 const machineCheck=plan=>{
  if(!isCNC(fit)||!fit.cncProfile)return
  const {error,turn}=cncCheck(fit,data,plan)
  if(error){invalid=true;flag('cncProfile','Review CNC limits',error)}
  if(turn)$('methodHelp').textContent=turn
  $('reviewMethod').textContent+=' · '+machineName(fit)+' · '+cncDims(cncSpace(fit))
  return error
 }
 if(!panel)machineCheck()
 if(panel){
  const connection=edges.length?(keySummary(fit)||$('join').selectedOptions[0].text):''
  $('methodHelp').textContent=stockSize(d.thickness??3,inch)+' walls · '+stockSize(capSize(d),inch)+' cap · '+$('lid').selectedOptions[0].text+
   (connection?'\n'+connection:'')+'\nCheck measured stock and test one joint before cutting the batch.'
  if(badBevel)lines.push('Bevel height must be less than the '+stockSize(capSize(d),inch)+' cap thickness. Reduce it in Shape or choose thicker cap stock.')
  const {short,blocked,low,marks}=panelIssues,f=uKey(d)?fork(fit):null
  if(badBevel)flag('r-bevel_height','Edit bevel height',lines.at(-1))
  const showIssue=(id,label,reason)=>{flag(id,label,reason);lines.push(reason)}
  if(short.length)showIssue('thickness','Review wall stock','Wall miters need more room on tiles '+listIds(short)+'. Check stock thickness or increase the edge length.')
  if(low.length)showIssue('r-minimum','Edit heights','Raise tiles '+listIds(low)+' or use a thinner cap. Check individual height overrides.')
  if(blocked.length)showIssue('join','Review connections',f?
   'Key clearance fails on tiles '+listIds(blocked)+(d.join==='u'?'. Try Auto or thinner key stock.':'. Try thinner key stock or larger edges.'):
   'Blocks would collide on tiles '+listIds(blocked)+'. Enable the bottom plate or resize.')
  if(marks.length)showIssue('numbers','Review underside numbers','No room for IDs on tiles '+listIds(marks)+'. Disable numbers or increase width.')
  invalid=badBevel||marks.length>0||short.length>0||blocked.length>0||low.length>0
  if(f&&edges.length&&!invalid)lines.push('One slot setup · '+stockSize(f.slot,inch)+' wide × '+stockSize(f.depth,inch)+' from rim.'+(fit.uCount&&f.web<1.5*f.w-1e-6?' Reduced bridge. Test a scrap joint before cutting the batch.':''))
  if(f&&edges.length&&!invalid){
   if(!f.clearance)lines.push('Nominal fit. Test one pair on scrap. Choose Extra clearance if tight.')
   const spans=fit.plan.filter(p=>p.bridge)
   if(fit.flatCount)lines.push('Glue flat keys flush across both walls. Use the key schedule for placement.')
   if(spans.length)lines.push('Support these single links · '+spans.map(p=>'T'+(p.i+1)+'–T'+(p.j+1)).join(', ')+'. Support both sides independently.')
   support='Keys are for alignment only. Support each tile independently.'
  }
  if(openBack(d)&&!uKey(d)&&blockDepth(d.thickness))lines.push(2*edges.length+' backing blocks')
 }
 $('printMarks').hidden=!print||!parts.length||!!data.joint?.error
 $('enablePrintMarks').hidden=$('printMarks').hidden||!!d.numbers
 if(print){
  const adapted=parts.filter(t=>t.printMark).length
  $('printMarks').classList.toggle('partial',!!conflicts.length)
  $('printMarks').textContent=!d.numbers?'Underside numbers are off. Use the plate maps to identify each tile.':
   'Underside IDs · '+(parts.length-conflicts.length)+' of '+parts.length+' tiles'+(fit.rimDown?' · On the rim':adapted?' · '+adapted+' adjusted to fit':'')+'.'+
   (conflicts.length?' Label '+listIds(conflicts)+' before lifting them off the plate. See the highlighted tiles in the guide.':'')
 }else if(conflicts.length){
  invalid=true
  lines.push('Number too close to an edge or pocket on tiles '+listIds(conflicts)+'. Disable underside numbers or enlarge the tiles.')
  flag('numbers','Review underside numbers',lines.at(-1))
 }
 if(method==='cnc'){
  if(data.joint.error){invalid=true;flag('keySize','Review key size',data.joint.error)}
  if(data.joint.error)lines.push(data.joint.error)
  else if(edges.length)support='No load rating. Do not lift or hang the assembly by its keys.'
 }
 if(builtIn&&edges.length)support='Assemble upright in guide order. Tabs slide apart vertically. Support every tile.'
 else if(print&&edges.length)support='Keys are for alignment only. Do not lift or hang the sculpture by them.'
 if(print)support=[support,edgeAdvice()].filter(Boolean).join(' ')
 $('supportNote').hidden=!support
 $('supportNote').textContent=support
 if(print&&data.joint.error){
  invalid=true
  flag(data.joint.problem.field,'Edit dimensions',data.joint.error)
 }
 if(print&&large.length)lines.push('Outside usable print area or build height: tile '+large[0].id+(large.length>1?' and '+(large.length-1)+' more':''))
 if(print&&large.length)flag(checkPlacement(null,plates).field,'Review printer size',lines.at(-1))
 if(plates?.error){
  invalid=true
  flag('machine','Review printer size',plates.error)
 }
 if(groups===1&&print&&!large.length&&!invalid)lines.push('Center each plate as one object and slice by layer. Check brims and purge lines.')
 if(d.layout)lines.push('Physical fit untested. Verify a sample first.')
 if(data.buildIssue){invalid=true;flag(data.buildField,'Edit dimensions',data.buildIssue)}
 $('aidBox').hidden=!panel
 $('budget').hidden=!panel||invalid||!parts.length||!!blockedLayout
 if(!$('budget').hidden){
  const plan=boards()
  const limitError=machineCheck(plan)
  if(plan.cnc&&!plan.oversize.length)lines.push(...cncNotes(fit,plan,v=>stockSize(v,inch)))
  if(plan.oversize.length){
   invalid=true
   const minDim=n=>stockSize(Math.ceil(n*(inch?64/25.4:10)-1e-6)/(inch?64/25.4:10),inch)
   const ids=plan.oversize.slice(0,4).join(', ')+(plan.oversize.length>4?' and '+(plan.oversize.length-4)+' more':'')
   lines.push('Oversize blanks · '+ids+'. '+(limitError?
    'Minimum area with cutter margins · X '+minDim(plan.neededLength)+' × Y '+minDim(plan.neededWidth)+'.':
    'Minimum stock for this grain direction · '+minDim(plan.neededWidth)+' wide × '+minDim(plan.neededLength)+' long. Choose larger stock, change grain or reduce part size.'))
  }
  if(plan.oversize.length)flag(checkPlacement(plan).field,plan.limits.lumber?'Review board size':'Edit dimensions',lines.at(-1))
  if(plan.wrap&&!plan.oversize.length)lines.push(plan.splits.length?plan.splits.length+' wall runs split. See breakdown.':'All wall runs continuous.')
  const [stock,area,...more]=estimate(d,data,inch,plan)
  $('budget').firstElementChild.textContent=stock
  $('budget').children[1].textContent=area
  $('breakdown').textContent=more.join('\n\n')
 }
 reviewTools(!invalid&&groups===1&&isCNC(fit)?tooling(fit,data,panel?boards():null,inch):null)
 $('correction').hidden=!issue
 $('reason').textContent=issue?labelMM(issue.reason):''
 $('fix').textContent=issue?.label||''
 $('fix').onclick=()=>{
  if(!issue)return
  const {id}=issue
  if(id==='machine'){
   $('bedCheck').open=true
   $('machine').focus()
   $('machine').scrollIntoView({block:'center'})
  }else editFromReview(id)
 }
 $('checks').textContent=lines.filter(v=>v!==issue?.reason).map(labelMM).join('\n')
 $('reviewNotes').hidden=!$('checks').textContent
 heightOption(panel&&!issue&&!invalid)
 $('kit').disabled=!!pending||groups!==1||invalid||!!large.length||!!plates?.waiting
 if(plates?.waiting&&!pending)$('kit').textContent='Planning plates…'
 requestFilament(print&&!!plates?.count&&!invalid&&!large.length)
 $('showAssembly').disabled=assemblyLoading||$('kit').disabled||!scene
 $('showCap').hidden=!panel||d.sheetMode==='cnc'||!data.parts.some(t=>t.n===6&&!t.joints)
 $('showWorkshop').hidden=!uKey(d)||d.sheetMode==='cnc'
 $('showWorkshop').disabled=$('kit').disabled||!scene
 $('showCap').disabled=capLoading||$('kit').disabled||!scene
 $('seeJigs').disabled=benchLoading||$('kit').disabled
 $('guide').disabled=guideLoading||$('kit').disabled
}
$('exportBottom').onclick=$('export').onclick=()=>{
 if(poly?.active)return poly.review()
 $('review').hidden=false
 exportDialog.showModal()
 exportNotice('')
 review()
 exportDialog.querySelector('.reviewBody').scrollTop=0
}
$('dismiss').onclick=closeReview
exportDialog.oncancel=e=>{e.preventDefault();closeReview()}
$('editShape').onclick=()=>editFromReview('shape')
$('editBuild').onclick=()=>editFromReview('build')
$('testFit').onclick=()=>{
 exportNotice('')
 pending=exportSnapshot()
 const stem=pending.file.slice(0,-4)
 pending={...pending,fit:true,file:stem+'-test-fit.zip'}
 controls();$('saved').textContent='Building test fit…'
 worker.postMessage({id:rev,d,mode:'fit',inch,stem})
}
$('guide').onclick=()=>{
 exportNotice('')
 stopEstimate()
 guideLoading=true
 if(!data.sections&&exportDialog.open&&!$('filament').hidden)requestFilament(true)
 $('guide').disabled=true
 $('guide').textContent='Preparing guide…'
 worker.postMessage({id:rev,d,mode:'guide',inch,quick:plateReview?.detailed===false,aids:$('aids').checked,stem:filename()})
}
function guideReady(){
 guideLoading=false
 if(data.sections)$('materialSwitch').disabled=!!pending
 if(!data.sections&&exportDialog.open&&!$('filament').hidden)requestFilament(true)
 $('guide').textContent='Download build guide PDF'
 $('guide').disabled=$('kit').disabled
}
$('kit').onclick=()=>{
 exportNotice('')
 pending=exportSnapshot();controls();$('kit').textContent=isCNC(d)?'Loading CAD engine…':'Building kit…';$('saved').textContent='Building export...'
 worker.postMessage({id:rev,d,mode:'kit',inch,quick:plateReview?.detailed===false,aids:$('aids').checked,references:$('references').checked,stem:pending.file.slice(0,-4)})
}
function failed(){
 poly?.fail()
 planningRevision=null
 photo.fail()
 if(plateReview?.waiting)plateReview={id:rev,error:'Could not plan the print plates. Save your design and reload.'}
 scene?.keyFailure()
 workshop?.fail('Build unavailable. Save your design and reload.')
 assemblyReady();benchReady();capReady()
 estimating=null
 guideReady()
 previewBusy=previewStopping=false;queuedRevision=0;pending=null;$('saved').textContent='Geometry unavailable · Save your design';exportNotice('Could not build the mesh. Save your design and reload.',true);controls()
}
worker.onerror=failed
worker.onmessage=({data:result})=>{
 if(result.mode==='polyhedron')return poly.receive(result)
 if(result.mode==='localCAD'){supplyCAD(result.port);return}
 if(result.mode==='plates'){
  planningRevision=null
  if(result.id===rev&&plateReview?.id===rev&&plateReview.waiting&&(exportDialog.open||data.sections)){
   plateReview=result
   if(exportDialog.open)review()
   else showSectionPlan(result.summary,result.error)
  }
  sendPlateRequest()
  return
 }
 if(result.mode==='image')return photo.receive(result)
 if(typeof result.id==='string'&&result.id.startsWith('walk:')){
  workshop?.receive(result)
  return
 }
 if(result.mode==='cap'){
  capReady()
  if(result.id!==rev||$('review').hidden||result.inch!=null&&result.inch!==inch)return
  if(result.error){exportNotice(result.error,true);return}
  try{
   $('capReview').showModal()
   capView=capPlayer($('capReview'),result.review,d,inch,(bytes,label)=>download(bytes,filename()+'-'+label+'.stl'),startCorners)
   startCorners=false
  }catch(error){
   $('capReview').close()
   exportNotice('Cap preview unavailable. '+error.message,true)
  }
  return
 }
 if(result.mode==='assembly'){
  assemblyReady()
  if(result.id!==rev||$('review').hidden)return
  if(result.error){exportNotice(result.error,true);return}
  try{
   $('assembly').showModal()
   assemblyView=assemblyPlayer($('assembly'),result,d,data,inch,finishSurface,$('showWorkshop').hidden?null:id=>startWorkshop(id))
  }catch(error){
   $('assembly').close()
   exportNotice('Assembly preview unavailable. '+error.message,true)
  }
  return
 }
 if(result.mode==='aids'){
  benchReady()
  if(result.error){exportNotice(result.error,true);return}
  if(result.id!==rev||$('review').hidden)return
  $('bench').showModal()
  $('bench').querySelector('iframe').srcdoc=result.html
  return
 }
 if(result.mode==='filament'||result.mode==='estimateProgress'){showFilament(result);return}
 if(result.mode==='guide'){
  guideReady()
  if(result.error){exportNotice(String(result.error).slice(0,220),true);return}
  download(result.file,result.name)
  exportNotice('Build guide downloaded.')
  return
 }
 if(result.mode==='progress'){$('kit').textContent=result.progress;return}
 if(result.mode==='preview'){
  previewBusy=previewStopping=false
  if(queuedRevision===rev&&(result.cancelled||result.id!==rev))requestDetails()
  queuedRevision=0
  if(result.cancelled||document.hidden)return
 }
 if(result.error){
  console.warn(result.error)
  if(result.mode==='preview'&&result.id===rev)scene?.keyFailure()
  if(result.mode==='kit'||result.mode==='fit'){
   pending=null;controls();$('saved').textContent='Export stopped'
   exportNotice(String(result.error).slice(0,220),true)
   requestDetails()
  }else if(!pending&&result.id===rev){$('saved').textContent='Preview incomplete';message(String(result.error).slice(0,160))}
  return
 }
 if(result.mode==='preview'){
  if(result.id===rev&&mode!=='Draw')showStudio(false,result.meshes,result.keyPath)
 }else{
  if(!pending)return
  download(result.file,pending.file)
  store.complete(pending)
  pending=null;controls()
  $('saved').textContent='Export ready'
  exportNotice(result.warning||(result.mode==='fit'?'Test fit downloaded.':'Kit downloaded.'),!!result.warning)
  requestDetails()
 }
}
window.addEventListener('keydown',e=>{
 if($('saveDialog').open||$('reliefReview').open||$('imageDialog').open||$('photoEditor').open||$('trimDialog').open){
  if((e.ctrlKey||e.metaKey)&&['s','o'].includes(e.key.toLowerCase()))e.preventDefault()
  return
 }
 if(exportDialog.open||$('bench').open||$('assembly').open||$('capReview').open||$('workshop').open)return
 if(immersive()&&e.key==='Escape'){leave();return}
 if(poly?.active)return immersive()?undefined:poly.keys(e)
 if(immersive()&&mode==='3D')return
 if(immersive()&&e.key.toLowerCase()==='s')return
 if(library.open||$('modal').open)return
 if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){
  if(!(e.ctrlKey||e.metaKey)||!['range','checkbox','select-one'].includes(e.target.type)||history.editing)return
 }
 if(e.ctrlKey||e.metaKey){
  const b={z:e.shiftKey?'redo':'undo',y:'redo',s:'save',o:'open'}[e.key.toLowerCase()]
  if(b){e.preventDefault();$(b).click()}
 }else if(activeTool==='Density'&&mode!=='3D'&&['[',']'].includes(e.key)){
  const size=$('brushSize')
  size.selectedIndex=clamp(size.selectedIndex+(e.key==='['?-1:1),0,size.options.length-1)
  size.dispatchEvent(new Event('change'))
  densityMessage(size.selectedOptions[0].text+' brush')
 }else if(e.key==='F1'){e.preventDefault();$('help').click()}
 else if(e.key==='Escape'&&activeTool==='Density'&&mode!=='3D')$('finishBrush').click()
 else if(e.key==='Escape')select(null)
 else if(e.key.toLowerCase()==='f')$('fit').click()
})
poly=solidStudio({worker,download,message,bed:()=>d,inches:()=>inch,setUnits:units,
 gridSettings,switchStage,showAngle:value=>highlight('views','view',value),
 hideRelief:()=>{persist();stopPreview();cancelDepth();hover()},
 showRelief:()=>{
  if(compact.matches&&mode==='Split')changeMode(scene?'3D':'Draw')
  fitNote();controls();requestDetails()
 }
})
layout()
createIcons({icons:{Undo2,Redo2,CircleHelp,FolderOpen,Save,Download,ChevronDown,Pencil,Columns2,Scan,Plus,X,Check,Hand,MousePointer2,Eraser,Eye,Brush,RotateCcw,Play,SkipBack,SkipForward}})
refresh('Angle');changeMode(scene&&d.tiles.length?'3D':'Draw')
const compare=reliefReview(()=>inch,doc=>{
 replace({...doc,integrated:d.integrated??doc.integrated,bed_x:d.bed_x,bed_y:d.bed_y,bed_z:d.bed_z,printer:d.printer,bedMargin:d.bedMargin},{surface:'Matte'})
 changeMode('3D')
 message('Opened '+doc.name+' · Undo to return')
})
const badge=document.querySelector('.localReview')
if(badge){
 const launch=document.createElement('button')
 launch.className='localReview'
 launch.setAttribute('aria-label','Local review '+badge.querySelector('b').textContent+' · Import image')
 launch.append(...badge.childNodes)
 badge.replaceWith(launch)
 launch.title='Import image'
 launch.onclick=()=>{poly.leave();photo.open()}
 const view=location.hash
 if(!location.search&&!defaults&&(view==='#compare'||view==='#layouts'||brushReview)){
  try{window.history.replaceState(null,'',location.href.split('#')[0])}catch{}
  if(view==='#compare')compare()
  else if(view==='#scatter'&&d.relief?.field===3)changeMode('Draw')
  else if(brushReview&&d.relief?.field)$('paintDensity').click()
  else $('browse').click()
 }
}
// The example has its own worker requests. It never enters the studio's save history.
if(new URLSearchParams(location.search).get('assembly')==='walnut')startWorkshop(null,true)
else if(new URLSearchParams(location.search).has('polyhedra'))poly.start(new URLSearchParams(location.search).get('polyhedra'))
if(['#cap','#corners','#export'].includes(location.hash)&&document.querySelector('.localReview')){
 const cap=location.hash!=='#export'
 startCorners=location.hash==='#corners'
 // Consume the one-time preview link. Reloading an edited design stays in the studio.
 try{window.history.replaceState(null,'',location.href.split('#')[0])}catch{}
 $('export').click()
 if(cap&&!$('showCap').hidden)$('showCap').click()
}
