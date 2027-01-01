import {solidMatches,diamondAngles,kiteAngle} from './solid-matches.js'
import {pieceThumbnail,galleryAngle,newSolid,solidDimensions,solidMeasure,solidLimits} from './solid-project.js'
import {createPiecePreview} from './solid-piece.js'
import {minimumAltitude} from './solid-ring.js'
import {growthCap} from './solid-growth.js'
import {numberField,buttons,pressed} from './solid-fields.js'
const $=id=>document.getElementById('polyLab'+id)
const node=(tag,text)=>{
 const el=document.createElement(tag)
 el.textContent=text
 return el
}
const clamp=(v,l,r)=>Math.max(l,Math.min(r,v))
const round=n=>+n.toFixed(3)
const options={diamond:[['Golden',diamondAngles[0]],['12 faces',diamondAngles[1]],['Square',90]],
 free:[['Wide',.61],['Equilateral',Math.sqrt(3)/2],['Tall',1.72]],
 triangle:[['Narrow',36],['Equilateral',60],['Right',90]],rectangle:[['Half',.5],['Square',1],['Double',2]],
 regular:[['Triangle',3],['Square',4],['Pentagon',5],['Hexagon',6]],kite:[['Low',.5],['Equal',1],['Tall',1.6]]}
const attr={diamond:'angle',triangle:'angle',rectangle:'ratio',regular:'sides',kite:'ratio',free:'altitude'}
const presets={diamond:diamondAngles[0],triangle:60,rectangle:1,regular:5,kite:1,free:1.08}
const ns='http://www.w3.org/2000/svg'
function svg(name,props,label){
 const el=document.createElementNS(ns,name)
 for(const [k,v] of Object.entries(props))el.setAttribute(k,v)
 if(label)el.textContent=label
 return el
}

export function pieceLab({inches,choose}){
 let prior,shape='diamond',angle=presets.diamond,ratio=1,sides=5,edge,rise,style='flat'
 let apex=.34,altitude=presets.free,thickness
 const minHeight=()=>Math.ceil(minimumAltitude(apex)*100)/100
 let drag,frame,landmark,latest,preview,first,foot=.93,tip=.045,steps=1,twist=0
 const cache=new WeakMap()
 const angles=new Map()
 const problem=msg=>{$('Status').textContent=msg}
 const shapes=buttons('[data-profile-face]',btn=>setShape(btn.dataset.profileFace))
 const styles=buttons('[data-lab-style]',btn=>{
  style=btn.dataset.labStyle
  tip=style==='spire'?.045:.32
  steps=style==='step'?4:1
  twist=style==='twist'?37:0
  if(!rise)rise=edge*.5
  render()
 })
 const field=(key,fn)=>numberField('lab'+key,inches,(v,source)=>{
  if(v==null)return
  // A pointer sweep should find narrow exact matches. Typing and
  // arrow keys still reach every intermediate value.
  if(source&&['Angle','Ratio'].includes(key)&&document.getElementById('poly-'+source+'-range').matches(':active')){
   v=snap(v,key==='Angle'?.7:.025)
  }
  fn(v);render()
 },problem)
 const snap=(v,tolerance)=>options[shape].find(([,a])=>Math.abs(v-a)<tolerance)?.[1]??v
 const setEdge=field('Edge',n=>edge=n),setAngle=field('Angle',n=>angle=n),setRatio=field('Ratio',n=>ratio=n)
 const setThickness=field('Thickness',n=>thickness=n)
 const setSides=field('Sides',n=>sides=n),setRise=field('Rise',n=>rise=n)
 const setApex=field('Apex',n=>{apex=n;altitude=Math.max(minHeight(),altitude)})
 const setAltitude=field('Altitude',n=>altitude=n)
 const setFoot=field('Foot',n=>foot=n),setTip=field('Tip',n=>tip=n)
 const setSteps=field('Steps',n=>steps=n),setTwist=field('Twist',n=>twist=n)
 const snaps=$('Snaps'),drawing=$('Drawing')
 function adjust(v){
  if(shape==='free'){altitude=v;apex=v===Math.sqrt(3)/2?.5:.34}
  else if(shape==='rectangle'||shape==='kite')ratio=v
  else if(shape==='regular')sides=v
  else angle=v
 }
 function setShape(key){
  shape=key
  angles.clear()
  if(shape==='kite')sides=5
  adjust(presets[key])
  snaps.replaceChildren()
  for(const [name,v] of options[key]){
   const b=node('button',name)
   b.dataset.snap=v
   b.onclick=()=>{adjust(v);render()}
   snaps.append(b)
  }
  render()
 }
 function docFrom(match){
  const d={...newSolid(match.settings.kind,prior,inches()),...match.settings,name:match.name}
  d.palette='walnut'
  d.crownColor='#e3b377'
  const groups=match.groups??[match.group]
  if(style!=='flat'){
   Object.assign(d,{rise,tip,steps,twist,foot})
   // Mixed solids have additional closure faces. Decorate only the
   // faces that match the input, even if their bevel patterns differ.
   if(match.count!==match.total)for(const f of match.model.faces){
    if(!groups.includes(f.group))d.heights[f.id]=0
   }
  }
  if(match.count!==match.total)for(const f of match.model.faces){
   if(groups.includes(f.group))d.colors[f.id]='#edc083'
  }
  return d
 }
 function inspect(item){
  if(!item)return
  preview??=createPiecePreview($('Unit'))
  const {id,model,d}=item
  const cap=model.caps?.[id-1]
  preview.update(model,d,id)
  $('Turn').textContent=item.delta?'Adjusted outline':cap&&Math.abs(cap.effectiveTwist-twist)>.01?'Twist fits at '+round(cap.effectiveTwist)+'°':'Drag to turn'
 }
 // Only one cached thumbnail per immutable shell. Fixed alternatives
 // need no new geometry while the input angle changes.
 function sample(m,d){
  const slot=d.kind+'/'+(d.sides??'')
  const angle=angles.get(slot)??galleryAngle
  const key=[d.rise,d.foot,d.tip,d.steps,d.twist,m.groups.join('.'),angle.yaw,angle.pitch].join('/')
  let item=cache.get(m.model)
  if(!item||item.key!==key){
   const face=m.model.faces.find(f=>f.group===m.group)
   const model={...m.model,caps:[]}
   if(style!=='flat')model.caps[face.id-1]=growthCap(face,{height:rise,scale:foot,tip,steps,twist})
   const thumb=pieceThumbnail(m.model,d,angle)
   if(thumb.dimensions)model.dimensions=thumb.dimensions
   item={key,model,thumb,id:face.id}
   cache.set(m.model,item)
  }
  return {...item,d,slot,core:m.model,delta:m.delta}
 }
 function turnResult(button,{thumb,slot,d,core}){
  let start,moved=false,frame=0
  function set(yaw,pitch){
   cache.delete(core)
   angles.set(slot,{yaw,pitch:clamp(pitch,-Math.PI/2,Math.PI/2)})
   if(!frame)frame=requestAnimationFrame(()=>{
    frame=0
    const angle=angles.get(slot)
    if(thumb.isConnected&&angle)thumb.turnTo(angle.yaw,angle.pitch)
   })
  }
  button.onkeydown=e=>{
   const {yaw,pitch}=angles.get(slot)??galleryAngle
   const key=e.key
   if(key==='Home')set(galleryAngle.yaw,galleryAngle.pitch)
   else if(key==='ArrowRight'||key==='ArrowLeft')set(yaw+(key==='ArrowLeft'?.25:-.25),pitch)
   else if(key==='ArrowUp'||key==='ArrowDown')set(yaw,pitch+(key==='ArrowUp'?-.2:.2))
   else return
   e.preventDefault()
  }
  button.onpointerdown=e=>{
   moved=false
   if(e.target!==thumb||!e.isPrimary||e.button!==0)return
   start={id:e.pointerId,x:e.clientX,y:e.clientY,...(angles.get(slot)??galleryAngle)}
   button.setPointerCapture(e.pointerId)
  }
  button.onpointermove=e=>{
   if(e.pointerId!==start?.id)return
   const x=e.clientX-start.x,y=e.clientY-start.y
   if(!moved&&Math.hypot(x,y)<4)return
   moved=true
   set(start.yaw-x*.028,start.pitch+y*.023)
  }
  button.onlostpointercapture=()=>{start=null}
  button.onclick=e=>{
   if(moved&&e.detail)return
   $('').close();choose(d)
  }
 }
 function results(key,title,matches){
  if(!matches.length)return
  const group=document.createElement('section')
  group.dataset.match=key
  group.append(node('h3',title))
  const list=node('div','')
  for(const m of matches){
   const d=docFrom(m)
   const item=sample(m,d),{model}=item
   if(!first&&key!=='near')first=item
   const button=node('button','')
   button.dataset.solid=m.settings.kind
   const patterns=new Set(model.faces.map(f=>f.group)).size
   const quantity=m.total===m.count?m.total+' copies':m.count+' copies + '+(m.total-m.count)+' other'
   button.append(item.thumb,node('b',m.name),node('span',quantity))
   if(m.delta&&shape==='kite')button.append(node('em',m.sides+' per tip · '+(m.sameAngle?'Same angle':round(m.angle)+'°')))
   else if(m.delta)button.append(node('em',m.angle!=null?'Angle → '+round(m.angle)+'°':'Ratio → '+round(m.ratio)+'×'))
   else if(m.count===m.total)button.append(node('small',patterns===1?'Same bevel pattern':m.settings.kind==='triangle-ring'?'Half use the mirror outline':patterns+' bevel patterns'))
   if(style==='flat'&&model.faces.some(f=>f.cornerCuts?.length))button.append(node('small','Print only · corner cuts'))
   button.title='Open '+m.name+' · '+solidDimensions(model,inches())+' · Arrow keys turn, Home resets'
   button.onpointerenter=button.onfocus=()=>inspect(item)
   button.onpointerleave=button.onblur=()=>inspect(first)
   turnResult(button,item)
   list.append(button)
  }
  group.append(list)
  $('Cards').append(group)
 }
 function draw(outline){
  const bounds=[0,1].map(i=>outline.map(p=>p[i]))
  const [[x,x1],[y,y1]]=bounds.map(a=>[Math.min(...a),Math.max(...a)])
  // Keep the base anchored while moving a tip. Recentering and fitting
  // the entire bounding box on every move made the dot stand still.
  const fixed=shape!=='regular'&&shape!=='kite'
  // Reserve the full height range for the free triangle. The dot stays
  // under the pointer and the base doesn't shrink as more rings fit.
  const scale=shape==='free'?139/(2.25*edge):fixed?Math.min((shape==='diamond'?128:102)/edge,139/(y1-y)):Math.min(215/(x1-x),130/(y1-y))
  const xy=fixed?([a,b])=>[(shape==='diamond'?38:150-(x+x1)*scale/2)+a*scale,156-b*scale]:
   ([a,b])=>[150+(a-(x+x1)/2)*scale,87-(b-(y+y1)/2)*scale]
  const points=outline.map(xy)
  const art=svg('svg',{viewBox:'0 0 300 194','aria-hidden':true})
  art.append(svg('polygon',{points:points.map(p=>p.join(',')).join(' '),fill:'#c98b64',stroke:'#ffe1b8','stroke-width':1.4}))
  const [[u,v],[s,t]]=points
  const origin=points[0]
  art.append(svg('path',{d:'M'+u+' '+v+' L'+s+' '+t,stroke:'#ffba75','stroke-width':4}))
  art.append(svg('text',{x:(u+s)/2,y:Math.max(v,t)+25,'text-anchor':'middle',fill:'#ffe8cf','font-size':19},solidMeasure(edge,inches())))
  if(shape!=='regular'){
   const [a,b]=points[shape==='diamond'?3:shape==='kite'?1:2]
   const tip=shape==='triangle'?[a,b]:origin
   const label=shape==='rectangle'?round(ratio)+'×':round(shape==='kite'?kiteAngle(sides,ratio):angle)+'°'
   if(shape==='triangle'||shape==='free')art.append(svg('path',{d:'M'+a+' '+b+'V'+v,stroke:'#fff1df77','stroke-dasharray':'4 4'}))
   if(shape==='free'){
    const arc=Array.from({length:85},(_,i)=>xy([edge*(i+8)/100,edge*minimumAltitude((i+8)/100)]))
    art.append(svg('polyline',{points:arc.map(p=>p.join(',')).join(' '),fill:'none',stroke:'#fff1dfaa','stroke-width':2,'stroke-dasharray':'4 4'}))
   }
   art.append(svg('circle',{cx:a,cy:b,r:11,fill:'#ffcc8744',stroke:'#ffcc87'}))
   art.append(svg('circle',{cx:a,cy:b,r:5,fill:'#ffe8b3'}))
   if(shape!=='free')art.append(svg('text',{x:a>199?a-17:a+17,y:b+6,'text-anchor':a>199?'end':'start',fill:'#fff0de',stroke:'#322127','paint-order':'stroke','stroke-width':4,'font-size':18},label))
   landmark={x:a,y:b,origin:tip,scale}
  }else landmark=null
  drawing.replaceChildren(art)
  drawing.classList.toggle('drag',!!landmark)
 }
 function render(){
  shapes(b=>b.dataset.profileFace===shape);styles(b=>b.dataset.labStyle===style)
  const key=attr[shape],v={angle,ratio,sides,altitude}[key]
  for(const btn of snaps.children)pressed(btn,Math.abs(v-Number(btn.dataset.snap))<1e-8&&(shape!=='free'||apex===(v===Math.sqrt(3)/2?.5:.34)))
  setEdge(edge,[10,500],'mm',.5,16)
  setThickness(thickness,solidLimits.thickness,'mm',.1,64)
  setAngle(key==='angle'?angle:null,[shape==='triangle'?15:30,90],'°',.1)
  setRatio(key==='ratio'?ratio:null,[.35,shape==='kite'?2:3],'×',.01)
  setSides(key==='sides'||shape==='kite'?sides:null,[3,12],'',1)
  setApex(shape==='free'?apex:null,solidLimits.apex,'%',.01)
  setAltitude(shape==='free'?altitude:null,[minHeight(),2.25],'×',.01)
  setRise(style==='flat'?null:rise,[.4,400],'mm',.5,16)
  $('Fine').hidden=style==='flat'
  setFoot(foot,solidLimits.foot,'%',.01)
  setTip(tip,solidLimits.tip,'%',.01)
  setSteps(steps,solidLimits.steps,'',1)
  setTwist(twist,solidLimits.twist,'°',.5)
  document.getElementById('poly-labEdge-title').textContent=shape==='triangle'||shape==='free'?'Base length':shape==='kite'?'Pole edge':'Edge length'
  document.getElementById('poly-labSides-title').textContent=shape==='kite'?'Faces per tip':'Sides'
  first=null
  const scroll=$('Results').scrollTop,left=$('Cards').scrollLeft
  $('Cards').replaceChildren()
  $('TurnHint').hidden=true
  let r
  try{r=solidMatches({shape,angle,ratio,sides,apex,altitude,edge,thickness})}
  catch(e){$('Inspect').hidden=true;problem(e.message);return}
  draw(r.outline)
  $('Gesture').textContent=shape==='regular'?'Equal sides':shape==='kite'?'Drag sideways':shape==='free'?'Stay above the arc':'Drag the dot'
  $('Note').textContent='Closed seams'+(style==='flat'?'':' · Crowns print separately')
  const total=r.exact.length+r.mixed.length+r.near.length
  $('TurnHint').hidden=!total
  problem(!total?'No matches at this size. Try a different edge length or thinner stock.':
   r.exact.length?r.exact.length+' exact '+(r.exact.length===1?'match':'matches')+' with one face shape':
   'No single-shape match in this set.')
  const mirrored=m=>m.settings.kind==='triangle-ring'&&m.groups.length===2
  results('exact','All faces match',r.exact.filter(m=>!mirrored(m)))
  results('mirrors','Use the outline both ways',r.exact.filter(mirrored))
  results('mixed','Needs other faces too',r.mixed)
  results('near',shape==='rectangle'?'Change the proportions':shape==='kite'?'Reshape the short tip':'Change the angle',r.near)
  $('Inspect').hidden=!first
  inspect(first)
  $('Results').scrollTop=scroll
  $('Cards').scrollLeft=left
 }
 drawing.onpointerdown=e=>{
  if(!landmark||!e.isPrimary||e.button!==0)return
  e.preventDefault()
  const rect=drawing.querySelector('svg').getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale:Math.min(rect.width/300,rect.height/194)*landmark.scale,angle,ratio,apex,altitude}
  drawing.setPointerCapture(e.pointerId)
 }
 function move(){
  frame=0
  if(!drag||!latest)return
  const dx=(latest.x-drag.x)/drag.scale,dy=(drag.y-latest.y)/drag.scale
  const rad=drag.angle*Math.PI/180
  if(shape==='free'){
   apex=clamp(Math.round((drag.apex+dx/edge)*100)/100,.08,.92)
   altitude=clamp(Math.round((drag.altitude+dy/edge)*100)/100,minHeight(),2.25)
   render();return
  }
  if(shape==='diamond')angle=clamp(Math.atan2(edge*Math.sin(rad)+dy,edge*Math.cos(rad)+dx)*180/Math.PI,30,90)
  if(shape==='triangle')angle=clamp(360/Math.PI*Math.atan2(edge/2,edge/(2*Math.tan(rad/2))+dy),15,90)
  if(shape==='rectangle')ratio=clamp(drag.ratio+dy/edge,.35,3)
  if(shape==='kite')ratio=clamp(drag.ratio-3*dx/edge,.35,2)
  if(shape!=='rectangle'&&shape!=='kite')angle=snap(Math.round(angle*10)/10,1)
  else ratio=snap(Math.round(ratio*100)/100,.035)
  render()
 }
 drawing.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return
  latest={x:e.clientX,y:e.clientY}
  if(!frame)frame=requestAnimationFrame(move)
 }
 drawing.onlostpointercapture=()=>{
  if(frame){cancelAnimationFrame(frame);move()}
  drag=latest=null
 }
 $('Close').onclick=()=>$('').close()
 $('').onclick=e=>{if(e.target===$(''))$('').close()}
 return {open:d=>{
  prior=d
  thickness=d.thickness
  if(edge==null){
   edge=inches()?63.5:60
   rise=edge*.55
   setShape('diamond')
  }else render()
  $('').showModal()
  $('Editor').scrollTop=$('Body').scrollTop=$('Results').scrollTop=$('Cards').scrollLeft=0
 }}
}
