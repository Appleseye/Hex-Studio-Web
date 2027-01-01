import {snapViewer} from './solid-snap-view.js'
import {buttons,fillRange,pressed} from './solid-fields.js'
import {faceID,defaultQuill,quillLimits} from './solid-project.js'

export const hasMounts=d=>d.kind==='rhombic-triacontahedron'&&d.method==='print'

export function snapPanel(worker,download,saveProfile,message){
 const el=key=>document.getElementById('polySnap'+key)
 const put=(key,v)=>{el(key).textContent=v}
 const dialog=el(''),slider=el('Step')
 let group,source,serial=0,pending,view,parts,error,play,last,copies,changed
 const delivery=new Set()
 const joint=()=>group==='joint'
 const form=()=>group==='form'
 const choose=buttons('[data-snap]',btn=>load(btn.dataset.snap))
 const chooseCopies=buttons('[data-copies]',btn=>{copies=+btn.dataset.copies;study()})
 const rise=el('Rise'),tip=el('Tip')
 ;[rise.min,rise.max]=quillLimits.rise
 ;[tip.min,tip.max]=quillLimits.tip.map(v=>100*v)
 function study(){
  if(!view||!form())return
  const {quill}=source
  chooseCopies(btn=>+btn.dataset.copies===copies)
  put('Height',quill.rise+' mm')
  put('Width',Math.round(100*quill.tip)+'%')
  fillRange(rise);fillRange(tip)
  el('Separate').hidden=copies===1
  const explode=copies>1&&el('Separate').classList.contains('active')
  put('Hint',({1:'Turn the piece over to see the hidden socket.',3:'Three wide corners meet here.',
   5:'Five sharp corners meet here.',30:'The same quill forms every point.'})[copies])
  view.study(copies,quill,explode)
 }
 rise.oninput=tip.oninput=()=>{
  source={...source,quill:{rise:+rise.value,tip:+tip.value/100}}
  changed=true
  study()
 }
 el('Separate').onclick=()=>{
  const show=!el('Separate').classList.contains('active')
  pressed(el('Separate'),show)
  put('Separate',show?'Assemble':'Explode')
  study()
 }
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
  for(const k of ['Play','Step','Spread','Last','Reset','Press','Separate','Rise','Tip'])el(k).disabled=!view||!!pending
  for(const b of dialog.querySelectorAll('[data-copies]'))b.disabled=!view||!!pending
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
  worker.postMessage({mode:'polyhedron',id:pending.id,d:source,stem:'snap',quick:{group:form()?'frame':group,fit:+el('Fit').value,download:save}})
 }
 function load(key){
  dispose()
  group=key;error=''
  choose(btn=>btn.dataset.snap===group)
  const one=joint(),pilot=group==='pilot'
  el('Shape').hidden=!form()
  el('Controls').hidden=form()
  el('Separate').hidden=true
  pressed(el('Separate'),false)
  put('Separate','Explode')
  put('Title',form()?'One piece, repeated':'Snap-fit assembly')
  put('Label',form()?'One quill · 30 identical copies':one?'Cutaway · print the complete socket':pilot?'Five identical quills · six ribs':'Thirty identical quills · sixty ribs')
  put('Note',form()?'Change one piece here. Crowns in Sculpt stay separate. Test one joint before printing the frame.':
   one?'Start with clip A. Compare the three hooks using fresh samples. Stop if an arm stays bent or cracks.':
   pilot?'Fit F26–F29 first, then check F30 with no access from behind. The blue frame needs removable supports.':
   'Use the lightest clip that holds in both tests. Follow the seat map and leave F30 for last. The frame needs removable supports.')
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
   else message(result.error||'Export interrupted. Try the prototype again.')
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
   el('Press').hidden=form()||!meshes.sleeve
   error=issue
   el('Loading').hidden=true
   slider.max=joint()?2:parts.length
   put('Size',dims?(joint()?'Seat':'Frame')+' · '+dims.map(v=>+v.toFixed(1)).join(' × ')+' mm':'Check bed size')
   const pairs=parts.length*(parts.length-1)/2
   put('Info',issue||('Untested fit · '+(joint()?'All three clips and a pusher included.':pairs+' pairs checked · '+(+clearance.toFixed(3))+' mm modeled clearance')))
   try{
    view=snapViewer(el('Canvas'),meshes)
    if(form())study()
    else seek(joint()?1.44:group==='pilot'?4.42:-1)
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
 el('Fit').onchange=()=>{if(!form())load(group)}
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
 function flush(){
  if(changed){changed=false;saveProfile(source.quill)}
 }
 dialog.onclose=()=>{
  if(pending?.save)delivery.add(pending.id)
  dispose()
  flush()
  source=null;pending=null;parts=null
 }
 return {
  open(doc,start='pilot'){
   if(!hasMounts(doc)||dialog.open)return
   source={...doc,quill:doc.quill||defaultQuill}
   changed=false;copies=30
   rise.value=source.quill.rise;tip.value=100*source.quill.tip
   dialog.showModal()
   load(start)
  },
  receive,flush,fail:()=>{
   if(delivery.size){delivery.clear();message('Export interrupted. Try the prototype again.')}
   if(pending)receive({id:pending.id,error:'Export interrupted. Reopen the prototype to retry.'})
  }
 }
}
