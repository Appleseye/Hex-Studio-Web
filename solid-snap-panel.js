import {snapViewer} from './solid-snap-view.js'
import {buttons,fillRange,pressed} from './solid-fields.js'
import {faceID} from './solid-project.js'

export function snapPanel(worker,download,editBuild,message){
 const el=key=>document.getElementById('polySnap'+key)
 const put=(key,v)=>{el(key).textContent=v}
 const dialog=el(''),slider=el('Step')
 let group,source,serial=0,pending,view,parts,error,play,last
 const delivery=new Set()
 const joint=()=>group==='joint'
 const choose=buttons('[data-snap]',btn=>load(btn.dataset.snap))
 function stop(){
  cancelAnimationFrame(play)
  play=null;last=null
  put('Play','Play')
 }
 function dispose(){
  stop()
  view?.dispose()
  view=null
 }
 function enabled(){
  for(const k of ['Play','Step','Spread','Last','Reset','Press'])el(k).disabled=!view||!!pending
  el('Download').disabled=!!pending||!!error||!view
  el('Fit').disabled=!!pending
  for(const b of dialog.querySelectorAll('[data-snap]'))b.disabled=!!pending
 }
 function seek(pos){
  const spread=pos<0,n=+slider.max
  const t=Math.min(n,Math.max(0,pos))
  slider.value=t
  fillRange(slider)
  pressed(el('Spread'),spread)
  const id=parts[Math.min(parts.length-1,Math.floor(t))].id
  const showPress=!spread&&el('Press').classList.contains('active')&&(n-t)*.16*source.size<=13
  const hint=spread?'Each quill and its base print as one piece.':joint()?
   (t===2?'Check both catches and a flush base.':t<1?'Push the short fork through the blue seat.':'Slide the socket over the long fork.'):
   showPress?(n===5?'Press on the sleeve. The tip stays clear.':'Press F30. A second sleeve supports F01 below.'):
   t===0?'Seat the clips before adding quills.':t===n?'Check the seams around F30.':
   t>=n-1?'Press F30 straight in between its four neighbors.':'Seat '+faceID(id)+' from outside · '+Math.floor(t)+' of '+n+' fitted'
  put('Hint',hint)
  slider.setAttribute('aria-valuetext',hint)
  view.update(pos,showPress)
 }
 function tick(time){
  if(!view||!dialog.open||document.hidden)return stop()
  const delay=joint()?3300:+slider.value>=+slider.max-1?2300:950
  const t=Math.min(+slider.max,+slider.value+(last?Math.min(75,time-last)/delay:0))
  last=time;seek(t)
  if(t<+slider.max)play=requestAnimationFrame(tick)
  else stop()
 }
 function request(save){
  stop()
  pending={id:'solid:snap:'+ ++serial,save}
  enabled()
  if(save)put('Info','Preparing print files…')
  else{
   el('Loading').hidden=false
   put('Loading','Building the joint…')
  }
  worker.postMessage({mode:'polyhedron',id:pending.id,d:source,stem:'snap',quick:{group,fit:+el('Fit').value,download:save}})
 }
 function load(key){
  dispose()
  group=key;error=''
  choose(btn=>btn.dataset.snap===group)
  const one=joint(),pilot=group==='pilot'
  put('Printer','3D print · '+(source.printer?.name||'Custom bed'))
  put('Title',source.name+' · Export review')
  put('Label',one?'One joint · socket cutaway':pilot?'Five quills · final seat':'30 identical quills · one frame')
  put('Note',
   one?'Start with clip A. Compare the three hooks using fresh samples. Stop if an arm stays bent or cracks.':
   pilot?'Fit F26–F29 first, then check F30 with no access from behind. The blue frame needs removable supports.':
   'Test one joint, then five seats before printing the frame. Use removable supports for the frame. Install F30 last.')
  put('Download',one?'Joint test ZIP':pilot?'Five-seat ZIP':'Full frame ZIP')
  for(const k of ['Size','Hint','Info'])put(k,'')
  el('Spread').hidden=one
  el('Press').hidden=true
  pressed(el('Press'),false)
  put('Press','Show sleeve')
  put('Last',one?'Socket':'Last seat')
  request(false)
 }
 function receive(result){
  if(delivery.delete(result.id)){
   if(result.file)download(result.file,result.name)
   else message(result.error||'Export interrupted. Try the export review again.')
   return
  }
  if(!pending||result.id!==pending.id)return
  const {save}=pending
  pending=null
  if(result.error){
   error=String(result.error).replace(/^Error: /,'')
   put(save?'Info':'Loading',error)
  }else if(save){
   download(result.file,result.name)
   put('Info','Downloaded '+result.name)
  }else{
   const {meshes,dims,issue,clearance}=result
   parts=meshes.pieces
   el('Press').hidden=!meshes.sleeve
   error=issue
   el('Loading').hidden=true
   slider.max=joint()?2:parts.length
   put('Size',dims?(joint()?'Seat':'Frame')+' · '+dims.map(v=>+v.toFixed(1)).join(' × ')+' mm':'Check bed size')
   const pairs=parts.length*(parts.length-1)/2
   put('Info',issue||('Untested fit · '+(joint()?'All three clips and a pusher included.':pairs+' pairs checked · '+(+clearance.toFixed(3))+' mm modeled clearance')))
   try{
    view=snapViewer(el('Canvas'),meshes)
    if(!joint())view.style(source)
    seek(joint()?1.44:group==='pilot'?4.42:parts.length)
   }catch(e){
    dispose()
    el('Canvas').replaceChildren()
    put('Loading','Could not display the preview. Reopen to retry.')
    el('Loading').hidden=false
   }
  }
  enabled()
 }
 slider.oninput=()=>{stop();seek(+slider.value)}
 el('Fit').onchange=()=>load(group)
 el('Edit').onclick=()=>{dialog.close();editBuild()}
 el('Spread').onclick=()=>{stop();seek(el('Spread').classList.contains('active')?+slider.max:-1)}
 el('Last').onclick=()=>{stop();view.reset();seek(+slider.max-.58)}
 el('Press').onclick=()=>{
  stop()
  const show=!el('Press').classList.contains('active')
  pressed(el('Press'),show)
  put('Press',show?'Hide sleeve':'Show sleeve')
  seek(show?+slider.max-.24:+slider.value)
 }
 el('Play').onclick=()=>{
  if(play)return stop()
  if(+slider.value>=+slider.max||el('Spread').classList.contains('active')||joint())seek(0)
  put('Play','Pause')
  play=requestAnimationFrame(tick)
 }
 el('Reset').onclick=()=>view.reset()
 el('Download').onclick=()=>request(true)
 el('Close').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
 dialog.onclose=()=>{
  if(pending?.save)delivery.add(pending.id)
  dispose()
  source=null;pending=null;parts=null
 }
 return {
  open(doc){
   if(dialog.open)return
   source=doc
   dialog.showModal()
   dialog.querySelector('.snapBody').scrollTop=0
   load('frame')
  },
  receive,fail:()=>{
   if(delivery.size){delivery.clear();message('Export interrupted. Try the export review again.')}
   if(pending)receive({id:pending.id,error:'Export interrupted. Reopen the export review to retry.'})
  }
 }
}
