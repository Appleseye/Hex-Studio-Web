import {createIcons,Undo2,Redo2,CircleHelp,FolderOpen,Save,Download,Box,Pencil,Columns2,Scan,Plus,Minus,X,Check,Hand,MousePointer2,ArrowUp,ArrowDown,RotateCcw,Eraser} from 'lucide'
import {sample,studies,resolve,validate,key,patterns,palettes,clamp,limits} from './model.js'
import {createScene} from './scene.js'
import {grid} from './grid.js'
const $=id=>document.getElementById(id), clone=structuredClone
const portrait=matchMedia('(max-width:850px) and (orientation:portrait)')
const settings=document.querySelector('aside'),tray=document.querySelector('.tray')
function layout(){
 if(portrait.matches)settings.prepend(tray)
 else $('workspace').append(tray)
 settings.scrollTop=0
}
layout()
portrait.addEventListener('change',layout)
const storage='hexstudio:design:v6'
let d=sample('mixed'),selected=null,mode='3D',data,scene,timer,toastTimer,rev=0,editStart,frame
try{if(localStorage[storage])d=validate(JSON.parse(localStorage[storage]))}catch{}
const undo=[],redo=[],fields={},worker=new Worker(globalThis.offlineWorker||new URL('./worker.js',location.href),{type:globalThis.offlineWorker?'classic':'module'})
const current=()=>d.tiles.find(t=>key(t)===selected)
function message(text){
 $('toast').textContent=text;$('toast').hidden=false
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3800)
}
function hover(k,e){
 const t=data?.parts.find(t=>key(t)===k),tip=$('tip')
 tip.hidden=!t
 if(!t)return
 tip.textContent='Tile '+(t.i+1)+'  ·  '+t.h+' mm'
 const b=$('stage').getBoundingClientRect()
 tip.style.left=clamp(e.clientX-b.left+14,4,b.width-155)+'px';tip.style.top=Math.max(5,e.clientY-b.top-46)+'px'
}
function highlight(id,attr,value){
 for(const b of $(id).querySelectorAll('button')){const active=b.dataset[attr]===value;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active)}
}
function select(k){
 if(immersive()){revealExit();return}
 selected=k??null
 scene?.setSelected(selected);drawing.update(data,selected)
 if(selected){tab('shape');$('panel').scrollTop=0}
 controls()
}
function begin(){editStart=clone(d)}
function remember(){
 if(!editStart)begin()
 undo.push(editStart);editStart=null
 if(undo.length>80)undo.shift()
 redo.length=0
}
function replace(value){begin();remember();d=clone(value);selected=null;refresh('Angle');tab('shape');highlight('views','view','Angle')}
function back(from,to){
 if(!from.length)return
 to.push(clone(d));d=from.pop();editStart=null;selected=null;refresh(true)
}
$('undo').onclick=()=>back(undo,redo)
$('redo').onclick=()=>back(redo,undo)
let first=true
const drawing=grid($('grid'),()=>{begin();first=true},(tool,t)=>{
 const i=d.tiles.findIndex(v=>key(v)===key(t))
 if(tool==='Select')return select(i<0?null:key(t))
 if(tool==='Draw'&&i>=0||tool!=='Draw'&&i<0)return
 if(tool==='Draw'&&d.tiles.length>=127)return message('This design has reached 127 tiles.')
 if(first){remember();first=false}
 if(tool==='Draw')d.tiles.push({...t,height:null})
 else if(tool==='Erase'){d.tiles.splice(i,1);if(selected===key(t))selected=null}
 else d.tiles[i].height=tool==='Restore'?null:clamp(data.parts[i].h+(tool==='Raise'?6:-6),24,180)
 refresh()
},hover)
try{scene=createScene($('three'),select,hover,()=>highlight('views','view',''))}
catch(e){console.warn(e);$('fallback').hidden=false}
const compact=matchMedia('(max-width:850px), (pointer:coarse) and (max-width:1100px)')
const stage=$('stage')
const immersive=()=>stage.classList.contains('immersive')
let exitTimer,previousScroll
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
 settings.scrollTop=previousScroll
 scene.setSelected(selected)
 requestAnimationFrame(()=>scene.fit())
}
$('expand').hidden=!scene
$('expand').onclick=()=>{
 collapse();hover();previousScroll=settings.scrollTop
 stage.classList.add('immersive')
 document.body.classList.add('presenting')
 scene.setSelected(null)
 revealExit()
 // Keep the viewport layout if native element fullscreen is unavailable.
 if(document.fullscreenEnabled&&stage.requestFullscreen)stage.requestFullscreen().catch(()=>{})
 requestAnimationFrame(()=>scene.fit())
}
$('shrink').onclick=leave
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
 toggle.onclick=()=>{
  const open=toggle.getAttribute('aria-expanded')==='false'
  collapse()
  if(open){
   toggle.setAttribute('aria-expanded','true')
   $(toggle.getAttribute('aria-controls')).classList.add('expanded')
  }
 }
}
compact.addEventListener('change',()=>{
 collapse()
 if(compact.matches&&mode==='Split')changeMode(scene?'3D':'Draw')
})
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('.compact,#modes,#views,#tools'))collapse()
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')collapse()})
function changeMode(next){
 collapse()
 $('toolMenu').hidden=next==='3D'
 $('stage').classList.toggle('drawOnly',next==='Draw')
 mode=next;highlight('modes','mode',mode)
 $('three').hidden=mode==='Draw';$('drawing').hidden=mode==='3D'
 $('stage').classList.toggle('split',mode==='Split')
 $('hint').textContent=mode==='3D'?'Drag to orbit  ·  Scroll to zoom  ·  Click a tile to edit':mode==='Draw'?'Drag to paint  ·  Right-click to erase':''
 hover();drawing.fit();scene?.fit()
}
$('modes').onclick=e=>{const b=e.target.closest('button');if(b&&b.dataset.mode!==mode)changeMode(b.dataset.mode);else collapse()}
function view(v){
 if(mode==='Draw')changeMode('3D')
 highlight('views','view',v);scene?.fit(v)
}
$('views').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 collapse()
 if(b.id==='resetView'){
  drawing.fit()
  if(mode!=='Draw')view('Angle')
 }else view(b.dataset.view)
}
$('inspect').onclick=()=>view('Base')
$('fit').onclick=()=>{drawing.fit();scene?.fit()}
for(const [id,f] of [['plus',1.22],['minus',1/1.22]])$(id).onclick=()=>{if(mode!=='3D')drawing.zoom(f);if(mode!=='Draw')scene?.zoom(f)}
for(const [tool,icon] of Object.entries({Draw:'pencil',Erase:'eraser',Select:'mouse-pointer-2',Raise:'arrow-up',Lower:'arrow-down',Restore:'rotate-ccw',Pan:'hand'})){
 const b=document.createElement('button')
 b.title=tool+(['Raise','Lower'].includes(tool)?' 6 mm':'');b.dataset.tool=tool;b.innerHTML='<i data-lucide="'+icon+'"></i>'
 b.onclick=()=>{collapse();$('toolMenu').querySelector('span').textContent=tool;drawing.setTool(tool);highlight('tools','tool',tool);$('hint').textContent=b.title+'  ·  Drag on the grid'}
 $('tools').append(b)
}
highlight('tools','tool','Draw')
for(const name of Object.keys(studies)){
 const b=document.createElement('button')
 b.innerHTML='<img alt="" src="'+(globalThis.thumbs?.[name]||name.toLowerCase()+'.jpg')+'">'+name;b.dataset.study=name
 b.onclick=()=>replace(studies[name]);$('studies').append(b)
}
$('new').onclick=()=>{
 replace({...d,name:'Untitled',tiles:[]})
 $('tools').querySelector('[data-tool=Draw]').click()
 changeMode('Draw')
}
function tab(id){
 for(const name of ['shape','finish']){
  $(name).classList.toggle('active',id===name);$(name+'Panel').hidden=id!==name
 }
 $('individual').hidden=!current()||id!=='shape';$('panel').scrollTop=0
 const tabs=document.querySelector('.tabs')
 if(portrait.matches){
  const delta=$('panel').getBoundingClientRect().top-tabs.getBoundingClientRect().bottom
  if(delta<0)settings.scrollTop+=delta
 }
}
$('finish').onclick=()=>tab('finish');$('shape').onclick=()=>tab('shape')
$('deselect').onclick=()=>select(null)
$('resetTile').onclick=()=>{begin();remember();current().height=null;refresh()}
$('restore').onclick=()=>{begin();remember();d.tiles.forEach(t=>t.height=null);refresh()}
function field(parent,k,label,step=1,unit='mm'){
 let [lo,hi]=limits[k]??[24,180]
 const div=document.createElement('div')
 div.className='field'
 div.innerHTML='<div class="row"><label for="r-'+k+'">'+label+'</label><div class="num"><input aria-label="'+label+' value" type="number">'+unit+'</div></div><input type="range" id="r-'+k+'">'
 const [number,slider]=div.querySelectorAll('input')
 for(const input of [number,slider]){
  input.min=lo;input.max=hi;input.step=step
  input.onpointerdown=begin
  input.onkeydown=e=>{if(e.key==='Enter')input.blur();else if(!e.repeat)begin()}
 }
 function apply(v){
  if(!editStart)begin()
  v=clamp(v,lo,hi)
  if(k==='height')current().height=v
  else d[k]=k==='minimum'?Math.min(v,d.maximum):k==='maximum'?Math.max(v,d.minimum):v
  refresh()
 }
 slider.oninput=()=>apply(+slider.value)
 slider.onchange=()=>{if(editStart)remember();controls()}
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
   drag.active=true;begin()
  }
  const delta=dx*(hi-lo)/Math.max(1,slider.clientWidth-19)
  slider.value=drag.value+delta
  apply(+slider.value)
 }
 track.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return
  if(drag.active)slider.onchange()
  drag=null
 }
 number.onchange=()=>{if(number.value!==''&&Number.isFinite(+number.value)){apply(+number.value);remember()}controls()}
 fields[k]={div,set(v){
  if(k==='width'){
   lo=d.layout==='mixed'?110:44
   slider.min=number.min=lo
   const label=d.layout==='mixed'?'Octagon width':d.layout?'Square width':'Hex width'
   div.querySelector('label').textContent=label;number.setAttribute('aria-label',label+' value')
  }
  number.value=v;slider.value=v;slider.style.setProperty('--fill',100*(v-lo)/(hi-lo)+'%')}}
 $(parent).append(div)
}
for(const [i,label] of ['Bed width','Bed depth','Build height'].entries())field('printer','bed_'+'xyz'[i],label)
$('layout').onchange=()=>{
 const layout=$('layout').value
 replace(layout==='hex'?studies.Vortex:sample(layout))
 message('New layout opened. Undo restores your previous design.')
}
field('height','height','Tile height',.1)
field('sizing','width','Hex width',.5)
field('bounds','minimum','Minimum height')
field('bounds','maximum','Maximum height')
field('wave','phase','Wave position',1,'°')
field('wave','wavelength','Wavelength')
field('wave','angle','Direction',1,'°')
field('wave','step','Height step',.5)
field('bevel','bevel_width','Bevel width',.01)
field('bevel','bevel_height','Bevel height',.01)
for(const [id,opts] of [['pattern',patterns],['palette',Object.keys(palettes)]]){
 for(const opt of opts)$(id).add(new Option(opt,opt))
 $(id).onchange=()=>{begin();remember();d[id]=$(id).value;refresh()}
}
for(const id of ['bevel_enabled','fluted','numbers'])$(id).onchange=()=>{begin();remember();d[id]=$(id).checked;refresh()}
$('name').onchange=()=>{begin();remember();d.name=$('name').value.trim()||'Untitled';refresh()}
function controls(){
 $('layout').value=d.layout||'hex'
 if(!$('review').hidden)review()
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length
 $('name').value=d.name;$('export').disabled=!d.tiles.length||!!pending
 $('stats').textContent=d.tiles.length+(d.tiles.length===1?' tile':' tiles')+'   ·   '+data.edges.length+(data.edges.length===1?' key':' keys')+'   ·   '+(d.tiles.length?Math.max(...data.parts.map(t=>t.h)):'—')+' mm tall'
 const t=current()
 $('individual').hidden=!t||$('shapePanel').hidden
 if(t){$('tileName').textContent='Tile '+(d.tiles.indexOf(t)+1);fields.height.set(data.parts[d.tiles.indexOf(t)].h);$('resetTile').disabled=t.height==null}
 for(const [k,f] of Object.entries(fields))if(k!=='height')f.set(d[k])
 for(const id of ['pattern','palette'])$(id).value=d[id]
 for(const id of ['bevel_enabled','numbers','fluted'])$(id).checked=d[id]
 $('bevel').hidden=!d.bevel_enabled
 fields.phase.div.hidden=fields.wavelength.div.hidden=!['Spiral','Dunes','Ripple','Tide'].includes(d.pattern)
 fields.angle.div.hidden=!['Dunes','Gradient','Tide'].includes(d.pattern)
 fields.maximum.div.hidden=fields.step.div.hidden=d.pattern==='Level'
 $('restore').hidden=!d.tiles.some(t=>t.height!=null)
 if($('swatches').dataset.palette!==d.palette){
  $('swatches').dataset.palette=d.palette
  $('swatches').innerHTML=palettes[d.palette].map(c=>'<div style="background:'+c+'"></div>').join('')
 }
 for(const b of $('studies').children)b.classList.toggle('current',b.dataset.study===d.name)
}
let pending=null,needFit=false,lastSaved=JSON.stringify(d)
function refresh(reset=false){
 data=resolve(d);rev++;controls();hover()
 needFit=reset||needFit
 if(!frame)frame=requestAnimationFrame(()=>{
  drawing.update(data,selected)
  if(needFit)drawing.fit()
  scene?.update(d,data,needFit);scene?.setSelected(selected)
  frame=0;needFit=false
 })
 clearTimeout(timer)
 timer=setTimeout(()=>{
  persist()
  if(scene&&d.tiles.length)worker.postMessage({d,id:rev,mode:'preview'})
 },140)
}
function persist(){
 const value=JSON.stringify(d)
 if(value===lastSaved&&rev!==1)return
 try{
  if(rev!==1||!localStorage.getItem(storage))localStorage.setItem(storage,value)
  lastSaved=value
 }catch{$('saved').textContent='Storage unavailable · Save a copy'}
}
window.addEventListener('pagehide',persist)
function download(file,name){
 const link=document.createElement('a')
 link.download=name;link.href=URL.createObjectURL(new Blob([file],{type:'application/octet-stream'}))
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const filename=()=>d.name.replace(/[^a-z0-9_-]+/ig,'-')
$('save').onclick=()=>download(JSON.stringify(d,null,2),filename()+'.hex.json')
$('open').onclick=()=>$('file').click()
$('file').onchange=async()=>{
 const f=$('file').files[0];if(!f)return
 try{if(f.size>1048576)throw Error();replace(validate(JSON.parse(await f.text())))}
 catch{message('Choose a valid V5 or V6 .hex.json design under 1 MB.')}
 $('file').value=''
}
function dialog(html){$('content').innerHTML=html;$('modal').showModal()}
$('close').onclick=()=>$('modal').close()
$('help').onclick=()=>dialog('<h2>Make a tiled sculpture</h2><p>Choose a study or start blank. Draw adds tiles, Raise and Lower change heights by 6 mm, and Restore returns tiles to the pattern. Click a tile in 3D for an exact height.</p><p>Drag to orbit, right-drag to pan and scroll to zoom. Use Underside to check the recessed numbers and key pockets. Press F to fit and Ctrl Z to undo.</p><p>Export checks connections and bed size. Download the ZIP for STL files, numbered maps and an editable design. Save downloads an editable design. Work stays in this browser.</p><a href="'+(globalThis.credits||'licenses.txt')+'" target="_blank">Software credits</a>')
function review(){
 const {parts,edges}=data
 const adj=parts.map(()=>[])
 for(const [a,b] of edges){adj[a].push(b);adj[b].push(a)}
 const seen=new Set()
 function visit(i){if(!seen.has(i)){seen.add(i);adj[i].forEach(visit)}}
 let groups=0
 for(const t of parts)if(!seen.has(t.i)){groups++;visit(t.i)}
 const sizes=parts.map(t=>[0,1].map(i=>2*Math.max(...t.points.map(p=>p[i]))))
 const large=parts.filter(t=>sizes[t.i][0]>d.bed_x+.00001||sizes[t.i][1]>d.bed_y+.00001||t.h>d.bed_z)
 const lines=[parts.length+' tiles / '+edges.length+' keys']
 if(parts.length)lines.push([0,1].map(i=>{
  const pos=parts.map(t=>i?t.y:t.x)
  return Math.round(Math.max(...pos.map((v,j)=>v+sizes[j][i]/2))-Math.min(...pos.map((v,j)=>v-sizes[j][i]/2)))
 }).join(' x ')+' mm assembled footprint')
 if(groups>1)lines.push(groups+' separate groups. Draw a bridge or erase loose tiles.')
 if(large.length)lines.push('Too large as oriented: tile '+(large[0].i+1)+(large.length>1?' and '+(large.length-1)+' more':''))
 if(groups===1&&!large.length)lines.push('Connected. Individual parts fit the selected build volume.')
 if(d.layout)lines.push('Experimental layout. Physical fit untested.')
 $('checks').textContent=lines.join('\n')
 $('kit').disabled=!!pending||groups!==1||!!large.length
}
$('export').onclick=()=>{
 $('review').hidden=false;review();$('panel').scrollTop=0
 if(portrait.matches)settings.scrollTop+= $('review').getBoundingClientRect().top-settings.getBoundingClientRect().top-8
 else $('review').scrollIntoView({block:'nearest'})
}
$('dismiss').onclick=()=>{$('review').hidden=true}
$('kit').onclick=()=>{
 pending=filename();controls();$('saved').textContent='Building export...'
 worker.postMessage({id:rev,d,mode:'kit'})
}
function failed(){
 pending=null;$('saved').textContent='Geometry unavailable · Save your design';message('Could not build the mesh. Save your design and reload.');controls()
}
worker.onerror=failed
worker.onmessage=({data:result})=>{
 if(result.error){console.warn(result.error);failed();return}
 if(result.mode==='preview'){
  if(result.id===rev)scene?.update(d,data,false,result.meshes)
 }else{
  download(result.file,pending+'.zip');pending=null;controls()
  $('saved').textContent='Export ready';message('Download created')
 }
}
window.addEventListener('keydown',e=>{
 if(immersive()){if(e.key==='Escape')leave();return}
 if($('modal').open||/INPUT|SELECT/.test(e.target.tagName))return
 if(e.ctrlKey||e.metaKey){
  const b={z:e.shiftKey?'redo':'undo',y:'redo',s:'save',o:'open'}[e.key.toLowerCase()]
  if(b){e.preventDefault();$(b).click()}
 }else if(e.key==='F1'){e.preventDefault();$('help').click()}
 else if(e.key==='Escape')select(null)
 else if(e.key.toLowerCase()==='f')$('fit').click()
})
createIcons({icons:{Undo2,Redo2,CircleHelp,FolderOpen,Save,Download,Box,Pencil,Columns2,Scan,Plus,Minus,X,Check,Hand,MousePointer2,ArrowUp,ArrowDown,RotateCcw,Eraser}})
refresh('Angle');changeMode(scene&&d.tiles.length?'3D':'Draw')
