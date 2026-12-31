import {inches} from './units.js'
import {butterfly,samplePath} from './joints.js'
import {sectionKey} from './section-mesh.js'
import {ranges} from './model.js'

const id=n=>String(n).padStart(2,'0')
const length=(v,inch)=>(inch?inches(v):+v.toFixed(2))+(inch?' in':' mm')
const wing=samplePath(butterfly(sectionKey.resolvedKey/16,.05)).map(p=>p.join(',')).join(' ')
const affected=s=>new Set([...(s.lowSections||[]),...(s.highSections||[]),...(s.unconnected||[])])

// World coordinates on the open rim. Only the projection changes on orbit.
export function sectionOverlay(summary){
 const flags=affected(summary)
 const paths=summary.sections.map(s=>{
  const outline=s.loops.map(loop=>'M'+loop.map(p=>p.join(' ')).join('L')+'Z').join(' ')
  return '<path d="'+outline+'" fill-rule="evenodd" vector-effect="non-scaling-stroke" stroke-width="2" '+
   (flags.has(s.id)?'fill="#ff422d" fill-opacity=".34" stroke="#ff8266"':'fill="none" stroke="#fff3c5"')+'/>'
 }).join('')
 const keys=summary.keys.map(k=>'<polygon transform="translate('+k.x+' '+k.y+') rotate('+k.angle+')" points="'+wing+'" fill="#ffcd52" stroke="#382215" stroke-width="1" vector-effect="non-scaling-stroke"/>').join('')
 return '<g stroke-linejoin="round">'+paths+keys+'</g>'
}

// Preserve the relief depth. Round up, and only offer a lift that fits.
export function sectionLift(d,summary,inch){
 const {heightLift,lowSections,highSections,unconnected}=summary
 if(!lowSections?.length||!(heightLift>0)||highSections?.length||unconnected?.length)return
 const tick=inch?25.4/64:.1
 const lift=Math.ceil(heightLift/tick-1e-9)*tick
 const peak=(max,t)=>Math.max(max,t.height??0)
 const highest=d.tiles.reduce(peak,d.maximum)
 const stored=d.omitted?.reduce((max,[,t])=>peak(max,t),highest)??highest
 const room=Math.min(d.bed_z-highest,ranges(d).maximum[1]-(d.relief?.base?.tiles.reduce(peak,stored)??stored))
 if(room+1e-7<lift)return
 return {lift,label:length(lift,inch)}
}

export function sectionWarning(summary,inch){
 const {lowSections,highSections,roofHeight,sections}=summary
 const issues=[]
 if(lowSections?.length){
  const count=lowSections.length
  const tick=inch?25.4/64:.1
  const safe=length(Math.ceil(roofHeight/tick-1e-9)*tick,inch)
  const multi=sections.length>1
  const need=multi?'the roof over the key pockets':'the roof over the hollow back'
  issues.push((count===1?'One section is':count+' sections are')+' too thin for '+need+'. Leave '+safe+' from the bed to the lowest point on the face, including bevels.'+
   (multi?' Keys only join sections.':''))
 }
 if(highSections?.length)issues.push('Lower the tallest points to fit your printer.')
 if(summary.unconnected?.length)issues.push('A seam leaves too little material around a key. Widen the join in Draw or change the finished size.')
 return issues.join(' ')
}

export function liftSections(d,lift){
 // Retain relative heights when density edits restore the original footprint.
 const raise=n=>+(n+lift).toFixed(8)
 d.minimum=raise(d.minimum)
 d.maximum=raise(d.maximum)
 const base=d.relief?.base?.tiles
 const tiles=base||d.omitted?new Set([...d.tiles,...(base??[]),...(d.omitted?.map(([,t])=>t)??[])]):d.tiles
 for(const t of tiles)if(t.height!=null)t.height=raise(t.height)
}

// Match the PDF's flip about the horizontal axis. Key centres and
// angles are physical. Only the glyph size changes for legibility.
export function sectionDiagram(summary,back){
 const {width,height,top,bottom,left,sections,keys}=summary
 const scale=Math.max(width,height),unit=scale/300,pad=4*unit
 const flagged=affected(summary),labels=[],outline=[]
 const flip=back?1:-1
 const view=[left-pad,(back?bottom:-top)-pad,width+2*pad,height+2*pad]
 for(const s of sections){
  const paths=s.loops.map(loop=>'M'+loop.map(([x,y])=>x+' '+(y*flip)).join('L')+'Z').join(' ')
  const p=s.mark??s.label
  const font=Math.min(15*unit,Math.min(s.w,s.h)*.36)
  const warning=flagged.has(s.id)
  outline.push('<path data-section="'+s.id+'" class="'+(warning?'alert':'piece')+'" fill-rule="evenodd" d="'+paths+'"><title>Section '+id(s.id)+'</title></path>')
  labels.push('<text x="'+(s.x+p.x)+'" y="'+((s.y+p.y)*flip+font*.34)+'" font-size="'+font+'">'+id(s.id)+'</text>')
 }
 const zoom=Math.max(1,unit*(sections.length>36?1:1.65))
 const joins=back?keys.map(k=>'<use href="#sectionKeyIcon" data-a="'+k.a+'" data-b="'+k.b+'" transform="translate('+k.x+' '+k.y+') rotate('+k.angle+') scale('+zoom+')"><title>Key · '+id(k.a)+' and '+id(k.b)+'</title></use>').join(''):''
 return '<svg role="img" aria-label="'+(back?'Underside':'Front')+' of numbered print sections" viewBox="'+view.join(' ')+'">'+
  '<defs><polygon id="sectionKeyIcon" points="'+wing+'"/></defs>'+
  '<g stroke-width="'+(unit*1.6)+'" stroke-linejoin="round">'+outline.join('')+'</g>'+
  '<g text-anchor="middle" font-weight="600" pointer-events="none">'+labels.join('')+'</g>'+joins+'</svg>'
}

export function sectionInfo(summary,number,inch){
 const {keys,sections}=summary,s=sections.find(p=>p.id===number)
 if(!s)return 'Select a section to see its size and connections.'
 const dim=(inch?inches(s.w):+s.w.toFixed(2))+' × '+length(s.h,inch)
 const links=keys.filter(k=>k.a===number||k.b===number)
 const mates=[...new Set(links.map(k=>k.a===number?k.b:k.a))].sort((a,b)=>a-b).map(id)
 return dim+' · '+s.tileCount.toLocaleString()+(s.tileCount===1?' tile':' tiles')+
  (mates.length?'\n'+links.length+(links.length===1?' key':' keys')+' to '+mates.join(', '):sections.length>1?'\nNo connecting keys':'')
}

const views=new WeakMap()
export function drawSectionMap(container,summary,inch){
 const previous=views.get(container)
 if(previous?.summary===summary&&previous.inch===inch)return
 const state={summary,inch,back:previous?.back??true}
 views.set(container,state)
 const {sections,keys}=summary,marked=affected(summary),single=sections.length===1
 const first=marked.values().next().value||1
 const options=sections.map(s=>'<option value="'+s.id+'">Section '+id(s.id)+(marked.has(s.id)?' !':'')+'</option>').join('')
 container.innerHTML='<div class="mapHeading"><b>'+(single?'One piece':sections.length+' sections')+'</b>'+
  '<div role="group" aria-label="Section map view"><button type="button" data-view="front">Front</button><button type="button" data-view="back">Underside</button></div></div>'+
  '<div class="mapFigure"></div><small class="mapLegend"></small>'+
  '<div class="mapReading"><select aria-label="Inspect section"'+(single?' hidden':'')+'>'+options+'</select><span aria-live="polite"></span></div>'
 const figure=container.querySelector('.mapFigure'),select=container.querySelector('select')
 const buttons=container.querySelectorAll('button')
 select.value=String(first)
 function inspect(){
  const num=+select.value
  for(const p of figure.querySelectorAll('path'))p.classList.toggle('picked',+p.dataset.section===num)
  for(const k of figure.querySelectorAll('use'))k.classList.toggle('linked',+k.dataset.a===num||+k.dataset.b===num)
  container.querySelector('.mapReading span').textContent=sectionInfo(summary,num,inch)
 }
 function draw(){
  for(const b of buttons)b.setAttribute('aria-pressed',String(state.back===(b.dataset.view==='back')))
  figure.innerHTML=sectionDiagram(summary,state.back)
  const legend=single?'One print. No joining keys needed.':state.back&&keys.length?'Gold marks keys across seams. Top of image faces down.':keys.length?'Flip to Underside to see the keys.':'No keys fit the shared edges.'
  container.querySelector('.mapLegend').textContent=(marked.size?'Red sections need attention. ':'')+legend
  inspect()
 }
 for(const b of buttons)b.onclick=()=>{state.back=b.dataset.view==='back';draw()}
 select.onchange=inspect
 figure.onclick=e=>{
  const p=e.target.closest('[data-section]')
  if(!p)return
  select.value=p.dataset.section
  inspect()
 }
 draw()
}
