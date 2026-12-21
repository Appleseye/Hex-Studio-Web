import {studyField,studyModel} from './relief-study.js'
import {linkedViews} from './relief-view.js'

export function reliefReview(inches,edit){
 const $=id=>document.getElementById(id)
 const modal=$('reliefReview'),bias=$('rrBias'),size=$('rrSize')
 const fields=new Map(),titles=['Uniform','Adaptive']
 const unit=(mm,precise=false)=>inches()?+(mm/25.4).toFixed(precise?3:2)+' in':+mm.toFixed(1)+' mm'
 let models,views,mode='Angle',frame=0,footprint=355.6
 const plots=titles.map((name,i)=>{
  const div=document.createElement('section')
  div.innerHTML='<div class="rrTitle"><h3>'+name+'</h3><span>100 tiles</span><button id="rrEdit'+i+'" aria-label="Edit '+name+' in Studio">Edit in Studio <span aria-hidden="true">↗</span></button></div>'+
   '<canvas class="rrPlot" aria-label="'+name+' relief"></canvas>'+
   '<canvas class="rrGraph" aria-label="'+name+' cross-section"></canvas>'+
   '<div class="rrStat"><span></span><span></span></div>'
  $('rrPair').append(div)
  $('rrEdit'+i).onclick=()=>{
   if(frame){cancelAnimationFrame(frame);refresh()}
   modal.close();edit(models[i].doc)
  }
  return {canvas:div.querySelector('.rrPlot'),graph:div.querySelector('.rrGraph'),stats:div.querySelector('.rrStat')}
 })
 const field=n=>{
  if(!fields.has(n))fields.set(n,studyField(n/100))
  return fields.get(n)
 }
 function report(){
  const joints=mode==='Joints'
  const warnings=[]
  models.forEach(({error,check,seams,data},i)=>{
   const {graph,stats}=plots[i]
   graph.hidden=joints
   const short=seams.filter(s=>s.short).length
   const spare=seams.length-data.edges.length-short
   stats.firstChild.textContent=joints?short+' too short · '+spare+' other unused':'Height error '+unit(error,true)
   stats.lastChild.textContent=joints?data.edges.length+' of '+seams.length+' seams linked':
    check.groups===1?data.edges.length+' joints · connected':check.groups+' separate groups'
   stats.lastChild.classList.toggle('rrBad',check.groups>1)
   const problems=[]
   if(check.groups>1)problems.push(check.groups+' separate groups')
   if(check.conflicts.length)problems.push(check.conflicts.length+' tile IDs on the plate map only')
   for(const issue of check.issues)if(issue.code!=='numbers')problems.push(issue.message)
   if(problems.length)warnings.push(titles[i]+' · '+problems.join(', '))
  })
  $('rrWarning').textContent=warnings.length?warnings.join('   /   ')+'. Try a larger footprint.':''
  $('rrLegend').innerHTML=joints?
   '<span class="rrLink">Linked</span><span class="rrShort">Too short</span><span class="rrUnused">Other unused</span>'+
    (models.some(m=>m.detached.size)?'<span class="rrDetached">Separate group</span>':'')+
    (models.some(m=>m.check.conflicts.length)?'<span class="rrId">ID won’t fit</span>':'')+'<span>3D print · top view</span>':
   '<span class="rrCurve">Source terrain</span><span class="rrSteps">Tile heights</span><span class="rrCut">Section line</span><span class="rrHint">'+(mode==='Top'?'Scroll to zoom':'Drag either view to orbit')+'</span>'
  const change=(1-models[1].error/models[0].error)*100
  $('rrVerdict').textContent=Math.abs(change)<.05?'Equal height error':+Math.abs(change).toFixed(1)+'% '+(change>0?'less':'more')+' height error'
  $('rrMeaning').textContent=joints?'Every tile needs a connection to the main group.':'Height error measures how far the flat tops stray from the terrain.'
  $('rrMeaning').title=joints?'Highlighted groups have no path to the largest group.':'Root mean square (RMS) height difference across the entire surface, before bevels.'
  views.set(models)
 }
 function refresh(){
  frame=0
  if(!modal.open)return
  if(!models||models[0].footprint!==footprint)models=[studyModel(field(0),footprint,false)]
  models[1]=studyModel(field(+bias.value),footprint,true)
  report()
  modal.setAttribute('aria-busy','false')
 }
 function update(){
  $('rrValue').value=bias.value+'%'
  bias.style.setProperty('--fill',bias.value+'%')
  modal.setAttribute('aria-busy','true')
  if(!frame)frame=requestAnimationFrame(refresh)
 }
 function setMode(next){
  mode=next
  for(const name of ['Angle','Top','Joints'])$('rr'+name).setAttribute('aria-pressed',String(mode===name))
  views.view(mode)
  if(models)report()
 }
 for(const name of ['Angle','Top','Joints'])$('rr'+name).onclick=()=>setMode(name)
 bias.oninput=update
 size.onchange=()=>{footprint=+size.value;update()}
 $('rrClose').onclick=()=>modal.close()
 modal.onclose=()=>{cancelAnimationFrame(frame);frame=0}
 return ()=>{
  if(modal.open)return
  const version=document.querySelector('.localReview b')
  $('rrVersion').textContent=version?'Local review '+version.textContent.split(/[·-]/).at(-1).trim():''
  size.replaceChildren(...[8,10,12,14,16,20].map(n=>{
   const mm=+(n*25.4).toFixed(1),u=inches()?n:mm
   return new Option(u+' × '+unit(mm),mm)
  }))
  size.value=String(footprint)
  modal.showModal()
  modal.scrollTop=0
  views??=linkedViews(plots)
  setMode('Angle')
  update()
 }
}
