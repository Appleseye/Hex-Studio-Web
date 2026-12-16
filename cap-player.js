import * as T from 'three'
import {studioOrbit} from './orbit.js'
import {studioMaterial} from './scene.js'
import {shopSize,stockSize} from './units.js'

// Diagrams use the workpiece's real section. The dimension scale can
// change with the viewport, never the cap, mark coordinates or kerf.
function profileDiagram(t,bw,bh,back){
 const s=Math.min(60/t,83/bw),x=56,y=back?17:17+60*bh/t,u=x+s*bw,v=back?77:17
 return '<svg viewBox="0 0 238 101" role="img" aria-label="Edge cross-section, outside face on top">'+
 '<path d="M56 17H220V77H56Z" fill="#e09472" fill-opacity=".16" stroke="#ca916f" stroke-dasharray="3 3"/>'+
 '<path d="M56 17H220V77H56Z" fill="#be865c"/>'+
 '<path d="M'+x+' '+y+'L'+x+' '+v+'H'+u+'Z" fill="#362930"/>'+
 '<path d="M56 17V77H'+u+'" fill="none" stroke="#cb9476" stroke-dasharray="3 3"/>'+
 '<path d="M'+x+' '+y+'L'+u+' '+v+'" stroke="#ffe2a7" stroke-width="3"/>'+
 '<text x="210" y="39" text-anchor="end" font-size="12" fill="#251716">Outside</text>'+
 '<text x="210" y="67" text-anchor="end" font-size="12" fill="#251716">Inside</text></svg>'
}

export function capPlayer(dialog,r,d,inch,save){
 const $=name=>dialog.querySelector('#cap'+name)
 const stage=$('Stage'),slider=$('Step'),{steps,states,blank,marker,board,marks}=r
 const {w,h,t,x,y}=blank
 const unit=inch?' in':' mm',size=n=>stockSize(n,inch)
 const dim=(...vv)=>vv.map(n=>shopSize(n,inch).replace('~','≈')).join(' × ')+unit
 const stockName=(board.lumber?'Board ':'Sheet ')+board.number
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
 renderer.setPixelRatio(Math.min(1.8,devicePixelRatio))
 const canvas=renderer.domElement,camera=new T.OrthographicCamera(-1,1,1,-1,.01,50000)
 camera.up.set(0,0,1);stage.append(canvas)
 const orbit=studioOrbit(camera,canvas),world=new T.Scene(),root=new T.Group()
 const abort=new AbortController(),listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal})
 let raf=0,index=0,timer=0,dashes=true,compare=false,pose='Angle',lastGroup
 const resources=[],use=v=>(resources.push(v),v),cache=new Map()
 let observer
 const queue=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;renderer.render(world,camera)})}
 function dispose(){
  clearTimeout(timer);abort.abort();observer?.disconnect();cancelAnimationFrame(raf)
  orbit.dispose();resources.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();canvas.remove()
  $('Phases').replaceChildren()
 }
 try{
  const key=new T.DirectionalLight(0xfff5e7,3.05),fill=new T.DirectionalLight(0xffedd9,2.55)
  key.position.set(-.53,-.5,1);fill.position.set(.22,.52,-1)
  world.add(root,key,fill,new T.HemisphereLight(0xfff6ef,0xe1d5d7,1.42))
  const wood={...d,wood:d.wood||'Maple'}
  const material=use(studioMaterial(null,d.width,new Float32Array(6).fill(-1),true,wood))
  const pen=use(new T.LineBasicMaterial({color:0x25130d,transparent:true,opacity:.68}))
  const blue=use(new T.MeshStandardMaterial({color:0x78cde6,roughness:.63,flatShading:true}))
  const scrap=use(new T.MeshStandardMaterial({color:0x85615a,transparent:true,opacity:.42,depthWrite:false}))
  const dust=use(new T.MeshBasicMaterial({color:0xff955b,transparent:true,opacity:.4,depthWrite:false}))
  const gold=use(new T.MeshBasicMaterial({color:0xffe0a5}))
  const chalk=use(new T.MeshBasicMaterial({color:0xfff2da}))
  const tint=use(new T.MeshBasicMaterial({color:0xffb56f,transparent:true,opacity:.26,depthWrite:false}))
  const simple=use(new T.BoxGeometry(1,1,1))
  const point=use(new T.CylinderGeometry(1,1,1,24).rotateX(Math.PI/2))
  const add=(g,m)=>{const mesh=new T.Mesh(g,m);root.add(mesh);return mesh}
  function solid(obj,mat=material){
   if(!obj)return
   if(!cache.has(obj)){
    const tmp=new T.BufferGeometry()
    tmp.setAttribute('position',new T.BufferAttribute(obj.vertProperties,3))
    tmp.setIndex(new T.BufferAttribute(obj.triVerts,1))
    const g=use(tmp.toNonIndexed());tmp.dispose();g.computeVertexNormals();g.computeBoundingBox()
    const a=g.attributes.position,uv=new Float32Array(a.count*2),color=new Float32Array(a.count*3).fill(1)
    for(let i=0;i<a.count;i++){
     uv.set([a.getX(i)+x+board.number*319,a.getY(i)+y+board.number*173],i*2)
     if(obj===r.final&&r.numbered&&Math.abs(a.getZ(i)-.6)<.002&&g.attributes.normal.getZ(i)<-.99)color.fill(.055,i*3,i*3+3)
    }
    g.setAttribute('color',new T.BufferAttribute(color,3));g.setAttribute('fiber',new T.BufferAttribute(uv,2))
    cache.set(obj,{g,lines:use(new T.EdgesGeometry(g,24))})
   }
   const {g,lines}=cache.get(obj)
   const m=add(g,mat)
   if(mat===material||mat===blue)m.add(new T.LineSegments(lines,pen))
   return m
  }
  function tick(a,b,z,color=chalk,weight=.7){
   const [x,y]=a,dx=b[0]-x,dy=b[1]-y
   const obj=add(simple,color)
   obj.scale.set(Math.hypot(dx,dy),weight,.075)
   obj.position.set(x+dx/2,y+dy/2,z+.08);obj.rotation.z=Math.atan2(dy,dx)
  }
  function dot([x,y],z,color,radius){
   const obj=add(point,color);obj.position.set(x,y,z+.16);obj.scale.set(radius,radius,.075)
  }
  function loop(points,z,color,width){
   points.forEach((a,i)=>tick(a,points[(i+1)%points.length],z,color,width))
  }
  const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
  const lw=Math.max(.38,w/280),corner=Math.max(1.05,w/127)
  const badge=(label,value)=>{const item=document.createElement('div'),num=document.createElement('b')
   num.textContent=value;item.append(label,num);$('Measures').append(item)}
  const groups=new Map()
  const version=document.querySelector('.localReview b')?.textContent
  $('Name').textContent=(version?'Local review '+version+'  /  ':'')+d.name+'  /  '+r.id+'  ·  '+stockName+'  /  Strip '+blank.strip
  function info(step){
   const {kind,phase}=step,layout=phase==='Layout'
   $('Kicker').textContent=phase+'   /   '+(index+1)+' of '+steps.length
   $('Operation').textContent=step.title
   $('Measures').replaceChildren()
   $('Diagram').innerHTML=step.miter||phase==='Bevel'?profileDiagram(t,step.miter?t:d.bevel_width,step.miter?t:d.bevel_height,step.miter):''
   const cut=step.cut!=null,mayCompare=cut||marker&&(kind==='register'||kind==='transfer')||kind==='mark'
   $('Compare').hidden=!mayCompare
   $('Compare').textContent=kind==='register'?(compare?'Seat marker':'Lift marker'):
    kind==='transfer'?(compare?'Show marks':'Show marker'):compare?'Show result':cut?'Before cut':'Before recess'
   $('Compare').setAttribute('aria-pressed',String(compare))
   $('Print').hidden=!marker||(!layout&&kind!=='finished')
   $('Dashes').hidden=!marker?.dashes.length||kind!=='transfer'
   $('Dashes').setAttribute('aria-pressed',String(dashes))
   $('Foot').textContent=layout&&marker?'Bench prototype · Print lips up at 100%. Check the hole spacing on scrap. Remove before cutting.':
    'Workpiece geometry only. Fixture placement and blade clearance need a separate check.'
   let text,legend=''
   if(kind==='stock'){
    text='Start with flat stock and square ends. The highlighted rectangle is the rough blank.'+(board.map.length>1?' The other outlines belong to the rest of the build.':'')
    badge(stockName,dim(board.w,board.h));badge('Thickness',size(t));badge(r.id+' blank',dim(w,h))
    legend=r.id+' highlighted   ·   Drag to orbit'
   }else if(kind==='separate'){
    text='The gold line marks the edge to keep. '+(step.start>0?'The board mark is for reference. Measure the kept span from the newly cut '+step.axis+' edge.':'Measure from the original '+step.axis+' edge of '+stockName.toLowerCase()+'. The saw width falls on the other side.')
    badge('Board mark',dim(step.offset));badge(step.strip?'Strip width':'Kept span',dim(step.span));badge('Kerf',size(r.kerf))
   }else if(kind==='blank'){
    text='Keep the outside face up. The left and near edges locate the pattern. Leave both square until the corners are marked.'
    badge('Rough blank',dim(w,h));badge('Thickness',size(t));badge('Pattern',r.code)
    legend='Gold   ·   Reference edges'
   }else if(kind==='register'){
    text=marker?'Hook both lips over the left and near edges.'+(marker.open?' Check the grain through the center before marking.':' Check that the guide sits flat.'):'Use the full-size paper pattern on the outside face. Offset the outline from the left and near edges. This guide won’t fit the selected bed.'
    badge('Pattern',r.code);badge('Outline inset',size(r.inset));if(marker)badge('Printed guide',marker.id)
    legend=marker?(compare?'Lips down   ·   Left and near edges':'Printed guide   ·   Seated on blank'):'Paper pattern   ·   Outside face'
   }else if(kind==='transfer'){
    text=marker?'Prick the six corner centers.'+(marker.dashes.length&&dashes?' Trace short dashes through the slots to line up a straightedge.':' Use the six points alone.')+' Lift the marker.':'Transfer the six corners through the paper. Lift the pattern and check the distance between opposite points.'
    badge('Point to point',dim(blank.netW));badge('Hex edge',dim(r.edge))
    legend=compare?'Marker seated':'Transfer marks   ·   Outside face'
   }else if(kind==='rule'){
    text='Rule from corner to corner. Check all three opposite pairs across the center. Each span should equal twice the edge length.'
    badge('Point to point',dim(blank.netW));badge('Across flats',dim(blank.netH))
    legend='Light lines   ·   Finished perimeter'
   }else if(kind==='outline'){
    text=step.sloped?'Keep the center of the blank. Follow the line between the two marks.'+(step.number===3?' Check this first corner against the pattern.':' Use the parallel flats for reference as the square corners disappear.'):'Keep the long straight line on the cap.'+(states[step.state].offcut?' Leave the offcut on the waste side.':' This trim fits entirely within the kerf. No loose strip remains.')
    badge('Outline',step.number+' / 6');badge('Edge',dim(r.edge));badge('Line to flat',step.sloped?'60°':'Parallel')
   }else if(kind==='profile'||kind==='inspect'){
    text=step.miter?'Keep the full outside face. The inside edge moves in by one stock thickness. The section shows the 45° face that meets the wall.':'Keep the lower edge square. Remove only the rim of the outside face, following the section.'
    if(step.miter){badge('Miter','45°');badge('Inset',size(t))}
    else{badge('Width',size(d.bevel_width));badge('Height',size(d.bevel_height))}
   }else if(kind==='mark'){
    text='Match the recessed number on the inside face to tile '+r.tile+' on the assembly map.'
    badge('Tile','T'+String(r.tile).padStart(2,'0'));badge('Recess',size(.6));legend='Inside face'
   }else{
    text='Check the cap against the matching wall ring. '+(r.miter?'The outside points should meet all the way around.':'Check the fit at all six edges.')+' Orbit to inspect both faces.'
    badge('Hex edge',dim(r.edge));badge('Across flats',dim(blank.netH));badge('Thickness',size(t))
    legend='Finished geometry   ·   '+r.id
    $('Foot').textContent='The cut solid was compared with the CAD cap before any number recess.'
   }
   $('Legend').textContent=cut?(compare?'Gold   ·   Retained edge':'Orange   ·   Kerf'+(states[step.state].offcut?'     /     Faded   ·   Offcut':'')):legend
   $('Detail').textContent=text
  }
  let bounds
  function fit(){
   const W=stage.clientWidth,H=stage.clientHeight
   if(!W||!H||!bounds)return
   renderer.setSize(W,H,false)
   const center=bounds.getCenter(new T.Vector3()),radius=bounds.getSize(new T.Vector3()).length()/2
   const vectors={Face:[0,-.00001,1],Angle:[.43,-1,.98],Back:[.35,-1,-1.28],Board:[.09,-1,1.6],Seat:[-.55,-1,.83]}
   const dir=pose?new T.Vector3(...vectors[pose]):camera.position.clone().sub(orbit.target)
   orbit.target.copy(center);camera.position.copy(center).addScaledVector(dir.normalize(),radius*4)
   camera.lookAt(center);camera.updateMatrixWorld()
   const ext=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
   const u=1.08*Math.max(ext.x/Math.max(W-24,1),ext.y/Math.max(H-105,1))
   Object.assign(camera,{left:-W*u/2,right:W*u/2,top:(H/2+5)*u,bottom:(-H/2+5)*u,zoom:1,far:radius*10})
   camera.updateProjectionMatrix();orbit.update();queue()
   cameras()
  }
  function cameras(){
   for(const b of dialog.querySelectorAll('[data-cap-view]'))b.setAttribute('aria-pressed',String(b.dataset.capView===(pose==='Board'||pose==='Seat'?'Angle':pose)))
  }
  function show(force=false){
   root.clear()
   const step=steps[index],{kind,phase,state,cut}=step,stock=states[state]
   const previous=cut!=null?states[state-1].part:stock.part
   const part=kind==='finished'||kind==='mark'&&!compare?r.final:compare?previous:stock.part
   const body=solid(part)
   const frameGroup=kind==='stock'?'board':kind==='separate'?state:
    kind==='register'&&marker?'jig':
    kind==='mark'?'id':kind==='finished'?'done':step.miter?'reverse':'outside'
   if(kind==='stock'){
    for(const p of board.map)loop(rect(p.x-x,p.y-y,p.w,p.h),t,p.id===r.id?gold:chalk,p.id===r.id?board.w/270:board.w/830)
    const overlay=add(simple,tint);overlay.position.set(w/2,h/2,t+.2);overlay.scale.set(w,h,.1)
   }
   if(kind==='blank'){
    tick([0,h],[0,0],t,gold,2*lw);tick([0,0],[w,0],t,gold,2*lw)
   }
   if(marker&&(kind==='register'||kind==='transfer'&&compare)){
    const jig=solid(marker.seated,blue)
    if(kind==='register'&&compare){
     jig.position.z=.22*w
     tick([0,h],[0,0],t,gold,2*lw);tick([0,0],[w,0],t,gold,2*lw)
    }
   }else if(kind==='transfer'||kind==='rule'||kind==='register'){
    for(const p of marks)dot(p,t,gold,corner)
    if(kind==='transfer'&&dashes)for(const [a,b] of marker?.dashes||[])tick(a,b,t,chalk,lw)
    if(kind==='rule'||kind==='register')loop(marks,t,chalk,lw)
   }
   if(cut!=null){
    const n=r.cuts[cut].normal
    if(!compare){
     const off=solid(stock.offcut,scrap)
     if(off)off.position.set(...n).multiplyScalar(-Math.min(w,h)*.052)
     const saw=solid(stock.kerf,dust)
     if(saw)saw.position.set(...n).multiplyScalar(-lw*.5)
    }
    if(kind==='outline')loop(marks,t,chalk,lw)
    const [a,b]=step.line
    if(step.miter){
     // Draw the retained short edge on the underside of the actual solid.
     const u=n[0]*Math.SQRT2*t,v=n[1]*Math.SQRT2*t
     const shorten=t/Math.sqrt(3)/r.edge
     const short=(p,q)=>[p[0]+u+(q[0]-p[0])*shorten,p[1]+v+(q[1]-p[1])*shorten]
     tick(short(a,b),short(b,a),-.23,gold,2*lw)
    }else tick(a,b,t+.04,gold,Math.max(1.9*lw,kind==='separate'?Math.max(...previousDimensions(previous))/300:0))
   }
   const source=kind==='separate'?previous:body.geometry
   bounds=source.boundingBox?.clone()||new T.Box3().setFromArray(source.vertProperties)
   if(!['stock','separate'].includes(kind)){
    bounds=new T.Box3(new T.Vector3(-w*.055,-h*.055,0),new T.Vector3(w*1.055,h*1.055,t+(frameGroup==='jig'?w*.22+2:phase==='Layout'?2:0)))
   }
   if(lastGroup!==frameGroup||force){
    pose=frameGroup==='jig'?'Seat':kind==='stock'||kind==='separate'?'Board':kind==='mark'?'Back':step.miter?'Back':
     kind==='finished'||phase==='Bevel'?'Angle':'Face'
    lastGroup=frameGroup
    fit()
   }else queue()
   for(const [name,b] of groups)b.setAttribute('aria-pressed',String(name===phase))
   info(step);slider.value=index+1
   slider.setAttribute('aria-valuetext',step.title)
   slider.style.setProperty('--fill',100*index/(steps.length-1)+'%')
   $('Count').textContent=(index+1)+' / '+steps.length
   $('Prev').disabled=!index;$('Next').disabled=index===steps.length-1
  }
  function previousDimensions(mesh){
   return new T.Box3().setFromArray(mesh.vertProperties).getSize(new T.Vector3()).toArray()
  }
  function stop(){clearTimeout(timer);timer=0;$('Play').textContent=index===steps.length-1?'Replay':'Play'}
  function go(n,force=false){
   stop();index=Math.min(steps.length-1,Math.max(0,n));compare=false;show(force);stop()
  }
  function play(){
   if(index===steps.length-1){stop();return}
   $('Play').textContent='Pause'
   timer=setTimeout(()=>{
    index++;compare=false;show();play()
   },steps[index].kind==='profile'||steps[index].sloped?1700:3600)
  }
  slider.max=steps.length
  listen(slider,'input',()=>go(+slider.value-1))
  listen($('Next'),'click',()=>go(index+1))
  listen($('Prev'),'click',()=>go(index-1))
  listen($('Play'),'click',()=>{if(timer)return stop();if(index===steps.length-1)go(0);play()})
  listen($('Compare'),'click',()=>{
   stop();compare=!compare
   show(steps[index].kind==='register'&&compare&&Math.abs(camera.getWorldDirection(new T.Vector3()).z)>.95)
  })
  listen($('Dashes'),'click',()=>{stop();dashes=!dashes;compare=false;show()})
  listen($('Print'),'click',()=>{stop();save(marker.file,r.code+'-'+marker.id+'-cap-marker')})
  listen(dialog,'keydown',e=>{
   if(e.target===slider||e.ctrlKey||e.metaKey||e.altKey)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1))}
  })
  for(const [i,step] of steps.entries()){
   if(groups.has(step.phase))continue
   const b=document.createElement('button')
   b.textContent=step.phase;b.type='button';b.dataset.phase=step.phase
   $('Phases').append(b);groups.set(step.phase,b);listen(b,'click',()=>go(i,true))
  }
  for(const b of dialog.querySelectorAll('[data-cap-view]')){
   listen(b,'click',()=>{stop();pose=b.dataset.capView;fit()})
  }
  orbit.addEventListener('change',queue)
  orbit.addEventListener('start',()=>{pose=null;cameras();stop()})
  observer=new ResizeObserver(fit)
  observer.observe(stage);show()
  return dispose
 }catch(e){dispose();throw e}
}
