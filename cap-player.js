import * as T from 'three'
import {studioOrbit} from './orbit.js'
import {studioMaterial} from './scene.js'
import {shopPencil,miterMark} from './shop-marks.js'
import {stationView,seatWork,turnWork} from './cap-station.js'
import {shopSize,stockSize,roughMark,tapeMark} from './units.js'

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

export function capPlayer(dialog,r,d,inch,save,startCorners=false){
 const $=name=>dialog.querySelector('#cap'+name)
 const stage=$('Stage'),slider=$('Step'),{steps,states,blank,marker,gauge,board,marks}=r
 const {w,h,t,x,y}=blank
 const unit=inch?' in':' mm',size=n=>stockSize(n,inch)
 const dim=(...vv)=>vv.map(n=>shopSize(n,inch).replace('~','≈')).join(' × ')+unit
 const rough=(...vv)=>vv.map(n=>roughMark(n,inch).replace('~','≈')).join(' × ')+unit
 const stockName=b=>(b.lumber?'Board ':'Sheet ')+b.number
 const source=stockName(board)
 const sides=marks.map((_,i)=>'S'+String(i+1).padStart(2,'0'))
 let stockBoard=board,ink=true
 $('Board').replaceChildren(...r.boards.map(b=>new Option(stockName(b)+(b===board?' · '+r.id:''),b.number)))
 $('Board').value=String(board.number)
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
 renderer.setPixelRatio(Math.min(1.8,devicePixelRatio))
 const canvas=renderer.domElement,camera=new T.OrthographicCamera(-1,1,1,-1,.01,50000)
 camera.up.set(0,0,1);stage.append(canvas)
 const orbit=studioOrbit(camera,canvas),world=new T.Scene(),root=new T.Group()
 const abort=new AbortController(),listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal})
 let raf=0,index=startCorners?Math.max(0,steps.findIndex(s=>s.kind==='seat')):0,timer=0,dashes=true,compare=false,pose='Angle',lastGroup
 const resources=[],use=v=>(resources.push(v),v),cache=new Map()
 let observer,turnFrame=0,stationWork
 const queue=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;renderer.render(world,camera)})}
 function dispose(){
  clearTimeout(timer);abort.abort();observer?.disconnect();cancelAnimationFrame(raf);cancelAnimationFrame(turnFrame)
  orbit.dispose();resources.forEach(m=>m.dispose());renderer.dispose();renderer.forceContextLoss();canvas.remove()
  $('Phases').replaceChildren()
 }
 try{
  const key=new T.DirectionalLight(0xfff5e7,3.05),fill=new T.DirectionalLight(0xffedd9,2.55)
  key.position.set(-.53,-.5,1);fill.position.set(.22,.52,-1)
  world.add(root,key,fill,new T.HemisphereLight(0xfff6ef,0xe1d5d7,1.42))
  // The process view uses chalk on walnut throughout, independent of the
  // finish chosen for the finished sculpture and its assembly preview.
  const wood={...d,wood:'Walnut',sheen:'Matte',stain:'Espresso',strength:68,lightRig:'Studio'}
  const pencil=shopPencil(use)
  const sled=stationView(use)
  const material=use(studioMaterial(null,d.width,new Float32Array(6).fill(-1),true,wood))
  const pen=use(new T.LineBasicMaterial({color:0x25130d,transparent:true,opacity:.68}))
  const blue=use(new T.MeshStandardMaterial({color:0x78cde6,roughness:.63,flatShading:true}))
  const scrap=use(new T.MeshStandardMaterial({color:0x674638,roughness:.8}))
  const dust=use(new T.MeshBasicMaterial({color:0xff955b,transparent:true,opacity:.4,depthWrite:false}))
  const gold=use(new T.MeshBasicMaterial({color:0xffbc63}))
  const chalk=use(new T.MeshBasicMaterial({color:0xfff2da}))
  const tint=use(new T.MeshBasicMaterial({color:0xffbf7a,transparent:true,opacity:.13,depthWrite:false}))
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
    if(obj.fiber)for(let i=0;i<a.count;i++){
     const j=obj.triVerts[i]*2
     uv.set(obj.fiber.subarray(j,j+2),i*2)
    }
    for(let i=0;i<a.count;i++){
     if(!obj.fiber)uv.set([a.getX(i)+x+board.number*319,a.getY(i)+y+board.number*173],i*2)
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
  function tick(a,b,z,color=chalk,weight=.7,parent=root){
   const [x,y]=a,dx=b[0]-x,dy=b[1]-y
   const obj=new T.Mesh(simple,color);parent.add(obj)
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
  const lw=Math.max(.38,w/245),corner=Math.max(1.05,w/127)
  const faceId=(parent,id,X,Y,z,W,H,turn=false)=>pencil(parent,id,[X,Y,z],
   turn?[0,1,0]:[1,0,0],turn?[-1,0,0]:[0,1,0],W,H)
  // The opposite kerf banks bound separate blanks. Keep every shop mark
  // with its own stock as pieces move apart, including the other work.
  function boardMarks(parent,b,box){
   if(!ink)return
   const line=Math.min(Math.max(b.w,b.h)/825,Math.min(w,h)/58)
   for(const p of b.map){
    const X=p.x-x,Y=p.y-y
    if(box&&(X<box.min.x-.002||Y<box.min.y-.002||X+p.w>box.max.x+.002||Y+p.h>box.max.y+.002))continue
    const active=p.id===r.id,edge=active?gold:chalk
    const pts=rect(X,Y,p.w,p.h)
    pts.forEach((a,i)=>tick(a,pts[(i+1)%4],b.t,edge,active?1.55*line:line,parent))
    for(const k of p.keys||[{id:p.id,x:0,y:0,w:p.w,h:p.h}]){
     const wall=p.kind==='wall',turn=wall&&p.turn
     const U=X+k.x+k.w/2,V=Y+k.y+k.h/2
     if(wall){
      // A turned wall's top points toward -X in the packed board frame.
      const [tile,side]=k.id.split('-'),across=turn?k.h:k.w,rise=turn?k.w:k.h
      const mark=(s,v)=>faceId(parent,s,U-(turn?v:0)*rise,V+(turn?0:v)*rise,b.t,across*.8,rise*.36,turn)
      mark(tile,-.12);mark(side,.23)
      const a=turn?[X+.07*k.w,V-.24*k.h]:[U-.24*k.w,Y+.93*k.h]
      const c=turn?[X+.07*k.w,V+.24*k.h]:[U+.24*k.w,Y+.93*k.h]
      tick(a,c,b.t,chalk,line,parent)
     }else faceId(parent,k.id,U,V,b.t,k.w*.76,k.h*(active?.5:.44))
    }
   }
  }
  const sideMark=(parent,i,cap)=>pencil(parent,...miterMark(marks[i],marks[(i+1)%marks.length],t,t,i,cap))
  const otherBoards=new Map()
  function boardMesh(b){
   if(!otherBoards.has(b)){
    const g=use(new T.BoxGeometry(b.w,b.h,b.t).translate(b.w/2-x,b.h/2-y,b.t/2))
    const pos=g.attributes.position,uv=new Float32Array(pos.count*2)
    for(let i=0;i<pos.count;i++)uv.set([pos.getX(i)+x+b.number*319,pos.getY(i)+y+b.number*173],i*2)
    g.setAttribute('fiber',new T.BufferAttribute(uv,2))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(pos.count*3).fill(1),3))
    g.computeBoundingBox();otherBoards.set(b,g)
   }
   return add(otherBoards.get(b),material)
  }
  const badge=(label,value)=>{const item=document.createElement('div'),num=document.createElement('b')
   num.textContent=value;item.append(label,num);$('Measures').append(item)}
  const groups=new Map()
  const version=document.querySelector('.localReview b')?.textContent
  const heading=(version?'Local review '+version+'  /  ':'')+d.name+'  /  '
  const capHeading=r.id+'  ·  '+source+'  /  Strip R'+String(blank.strip).padStart(2,'0')
  function info(step){
   const {kind,phase}=step,layout=phase==='Layout'
   $('Name').textContent=heading+(stockBoard===board?capHeading:stockName(stockBoard)+'  /  Stock layout')
   $('Board').hidden=kind!=='stock'||r.boards.length===1
   $('Board').value=String(stockBoard.number)
   $('Ink').hidden=kind==='match'&&compare||!r.miter&&['mark','finished'].includes(kind)||!!step.station?.faceDown
   $('Ink').setAttribute('aria-pressed',String(ink))
   $('Kicker').textContent=phase+'   /   '+(index+1)+' of '+steps.length
   $('Operation').textContent=step.title
   $('Measures').replaceChildren()
   $('Diagram').innerHTML=step.miter||phase==='Bevel'?profileDiagram(t,step.miter?t:d.bevel_width,step.miter?t:d.bevel_height,step.miter):''
   const cut=step.cut!=null,mayCompare=cut||marker&&(kind==='register'||kind==='transfer')||kind==='mark'||kind==='match'||gauge&&kind==='gauge'
   $('Compare').hidden=!mayCompare
   $('Turn').hidden=kind!=='seat'||!step.station.index
   $('Compare').textContent=kind==='gauge'?(compare?'Seat gauge':'Lift gauge'):kind==='match'?(compare?'Show match marks':'Seat cap'):kind==='register'?(compare?'Seat marker':'Lift marker'):
    kind==='transfer'?(compare?'Show marks':'Show marker'):compare?'Show result':cut?'Before cut':'Before recess'
   $('Compare').setAttribute('aria-pressed',String(compare))
   $('Print').hidden=kind==='gauge'?!gauge:!marker||(!layout&&kind!=='finished')
   $('Print').textContent=kind==='gauge'?'Gauge STL ↓':'Marker STL ↓'
   $('Dashes').hidden=!marker?.dashes.length||kind!=='transfer'
   $('Dashes').setAttribute('aria-pressed',String(dashes))
   $('Foot').textContent=layout&&marker?'Marking jig · Print at 100%, lips up. Verify on scrap and remove before cutting.':
    'Part geometry only. Check workholding and blade clearance separately.'
   let text,legend=''
   if(kind==='stock'){
    const b=stockBoard
    const walls=b.map.some(p=>p.kind==='wall'),run=b.map.some(p=>p.keys?.length>1)
    text='Strike the cut lines and mark each blank with its cut-list ID before breaking down the stock.'+
     (walls?' Tick the cap end of each wall.':'')+(run?' Leave the key strip intact.':'')
    badge(stockName(b),dim(b.w,b.h));badge('Thickness',size(b.t))
    if(b===board)badge(r.id+' blank',rough(w,h))
    else badge('Cap stock',source)
    legend=ink?(b===board?'Gold · '+r.id+'     /     Ivory · Other blanks':'Ivory · Part IDs and cut lines'):'Stock · '+stockName(b)
    $('Foot').textContent='Layout marks are temporary. Zoom in to read smaller IDs.'+(b===board?'':' The sequence resumes on '+source+'.')
   }else if(kind==='separate'){
    const name=step.strip?'strip R'+String(blank.strip).padStart(2,'0'):r.id
    text=step.reference?'The cut at the preceding layout mark establishes the '+step.axis+' for '+name+'. Allow one kerf beyond that mark.':
     'Size '+name+' from the '+(step.start?'freshly cut ':'')+step.axis+'. Allow for the kerf on the waste side of the line.'
    if(step.span!=null)badge(step.dimension,rough(step.span))
    if(step.start||step.reference)badge('Stock layout mark',tapeMark(step.offset,inch).replace('~','≈')+unit)
    badge('Kerf',size(r.kerf))
   }else if(kind==='blank'){
    text='Show face up. Check the end for square off the reference edge before laying out the cap.'
    badge('Rough blank',rough(w,h));badge('Thickness',size(t));badge('Pattern',r.code)
    legend='Gold · Reference edge and squared end'
   }else if(kind==='register'){
    text=marker?'Seat the jig against the reference edge and squared end.'+(marker.open?' Check grain placement through the window.':' Check both fences for full contact.'):
     'Align the full-size pattern to the reference edge and squared end at the listed inset. The jig exceeds the selected print bed.'
    badge('Pattern',r.code);badge('Outline inset',size(r.inset));if(marker)badge('Printed jig',marker.id)
    legend=marker?(compare?'Registration faces · Jig lifted':'Marking jig · Seated'):'Paper pattern · Show face'
   }else if(kind==='transfer'){
    text=marker?'Prick the six vertices through the jig.'+(marker.dashes.length&&dashes?' Pencil in the witness marks through the slots.':''):'Prick through the paper pattern and check the diagonals.'
    badge('Point to point',dim(blank.netW));badge('Side length',dim(r.edge))
    legend=compare?'Marking jig · Seated':'Corner marks · Show face'
   }else if(kind==='rule'){
    text='Strike the six sides through the prick marks. Check the three long diagonals for equal length.'
    badge('Point to point',dim(blank.netW));badge('Across flats',dim(blank.netH))
    legend='Ivory · Finished perimeter'
   }else if(kind==='end'){
    text=step.second?'Trim the opposite end through the second tip mark. Check both diagonals of the rectangle for square.':
     'Square the end to S01 through the tip mark. The cap marker references the rough blank, so the rough end still carries trim.'
    badge('Tip span',dim(blank.netW));badge('Across flats',dim(blank.netH))
   }else if(kind==='gauge'){
    text=gauge?'On the bench, seat the gauge on the trimmed rectangle. Its edge should meet the quarter mark on the flat and the midpoint of the end.':
     'Verify the line from the quarter mark on the flat to the midpoint of the squared end. Check the other three corners against the same layout.'
    badge('Quarter span',dim(step.setup.run));badge('End midpoint',dim(step.setup.rise))
    if(gauge)badge('Corner gauge',gauge.id)
    legend=gauge?'Blue · Printed gauge     /     Gold · Finished edge':'Gold · Finished edge'
    $('Foot').textContent=gauge?'Optional layout check. Lift the gauge clear before moving the blank to the sled.':'Use the full-size pattern. No corner gauge is required.'
   }else if(step.station){
    const s=step.station,side=sides[step.edge],flat=sides[s.flat],bearing=s.bearing==null?'square end':sides[s.bearing]
    text=kind==='seat'?[
     'Register '+flat+' on the sled fence. Align '+side+' with the finished edge of the kerf. Bring stop A to the far square end.',
     'Roll the blank over its long axis. Register '+flat+' at the fence. The far end still bears on A. Leave the stop set.',
     'Lift and turn the blank 180°. Replace A with B. Register '+bearing+' on the angled face and '+flat+' on the fence. Measure to the toe of B.',
     'Roll the blank back over. Seat '+flat+' on the fence and '+bearing+' against B. Leave the stop set.'
    ][s.index]:[
     'Check the first slope against the pattern. The cut runs from the quarter mark to the midpoint of the end.',
     'Both slopes should meet at one point halfway between the flats. The next setup registers on a full slope.',
     'Check the width across '+side+' and '+sides[(step.edge+3)%6]+'. It should match the width across '+sides[0]+' and '+sides[3]+'.',
     'Check all three widths across flats and the three tip spans before repeating the setup on the batch.'
    ][s.index]
    badge('Fence',flat);badge('Stop '+s.stop,bearing);badge('Kerf edge to stop toe',dim(s.travel))
    $('Foot').textContent=kind==='seat'?'30° off square. Disconnect power for setup. Check hold-downs and guard clearance.'+(dim(s.travel).includes('≈')?' Set from the layout, not the rounded value.':''):
     'Dimensions run along the fence from the finished edge of the kerf. No kerf allowance added.'
    legend=(s.faceDown?'Show face down':'Show face up')+'     /     Mint · Contact     /     Gold · Cut line'
   }else if(kind==='outline'){
    text=step.number===1?'True the reference flat to the layout line. This establishes S01.':'Bring the opposite flat parallel to S01 at the finished width.'
    badge('Side',sides[step.edge]);badge('Across flats',dim(blank.netH))
   }else if(kind==='profile'||kind==='inspect'){
    text=step.miter?'Back-bevel to 45° with the long point at the show face. The short point is one stock thickness inboard.':
     'Bevel the show face to the section dimensions. The back retains the full footprint.'
    if(step.miter){badge('Miter','45°');badge('Setback',size(t))}
    else{badge('Width',size(d.bevel_width));badge('Height',size(d.bevel_height))}
    if(kind==='inspect')legend=step.miter?'Inside face · Short-point line':'Show face · Bevel line'
   }else if(kind==='mark'){
    text='Recess the assembly ID in the back of '+r.id+'. The side marks are temporary.'
    badge('Tile','T'+String(r.tile).padStart(2,'0'));badge('Recess',size(.6));legend='Inside face'
   }else if(kind==='match'){
    text=compare?'Check that the long points meet flush and the miters close along their full length.':
     'Index the cap to S01 at dry fit. Transfer the side numbers from the wall tops to the corresponding back bevels.'
    badge('Cap',r.id);badge('Walls',r.walls[0].id+' – '+sides.at(-1))
    legend=compare?'Dry fit · Cap seated':'Cap face down     /     Wall ring upright'
    $('Foot').textContent=compare?'Check for gaps and twist on the bench.':'The side order reverses with the cap face down. Remove layout marks from glue surfaces before bonding.'
   }else{
    text=r.miter?'Check the long points and the six back bevels before dry fitting.':'Check the cap against its wall ring for a consistent fit at all six edges.'
    badge('Side length',dim(r.edge));badge('Across flats',dim(blank.netH));badge('Thickness',size(t))
    legend='Finished cap · '+r.id
    $('Foot').textContent='Profile checked against the CAD solid before engraving.'
   }
   $('Legend').textContent=cut&&!step.station?(compare?'Gold · Cut line':'Orange · Kerf'+(states[step.state].offcut?(kind==='separate'?'     /     Remaining stock':'     /     Offcut'):'') ):legend
   $('Detail').textContent=text
  }
  const viewport=new T.Vector2()
  let bounds
  function fit(){
   const W=stage.clientWidth,H=stage.clientHeight
   if(!W||!H||!bounds)return
   renderer.getSize(viewport)
   if(viewport.x!==W||viewport.y!==H)renderer.setSize(W,H,false)
   const center=bounds.getCenter(new T.Vector3()),radius=bounds.getSize(new T.Vector3()).length()/2
   const vectors={Face:[0,-.00001,1],Angle:[.43,-1,.98],Back:[.35,-1,-1.28],Board:[0,-1,2.65],Match:[0,-1,3.6],Seat:[-.55,-1,.83]}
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
   for(const b of dialog.querySelectorAll('[data-cap-view]'))b.setAttribute('aria-pressed',String(b.dataset.capView===(['Board','Seat','Match'].includes(pose)?'Angle':pose)))
  }
  function show(force=false,animate=false){
   cancelAnimationFrame(turnFrame);turnFrame=0;stationWork=null
   $('Turn').disabled=false
   root.clear()
   const step=steps[index],{kind,phase,state,cut}=step,stock=states[state]
   const previous=cut!=null?states[state-1].part:stock.part
   const matching=kind==='match'
   const part=matching||kind==='finished'||kind==='mark'&&!compare?r.final:compare?previous:stock.part
   if(kind!=='stock')stockBoard=board
   const body=stockBoard!==board?boardMesh(stockBoard):solid(part)
   const frameGroup=step.station?'sled':kind==='gauge'?'gauge':matching?(compare?'seated':'pairs'):kind==='stock'?'board':kind==='separate'?state:
    kind==='register'&&marker?'jig':
    kind==='mark'?'id':kind==='finished'?'done':step.miter?'reverse':'outside'
   if(kind==='stock'){
    boardMarks(body,stockBoard)
    if(ink&&stockBoard===board){
     const overlay=add(simple,tint);overlay.position.set(w/2,h/2,t+.2);overlay.scale.set(w,h,.1)
    }
   }else if(kind==='separate'){
    boardMarks(body,board,body.geometry.boundingBox)
   }else if(ink&&!matching&&!['mark','finished'].includes(kind)){
    faceId(body,r.id,w/2,h/2,t,w*.28,h*.18)
   }
   if(ink&&r.miter&&!(matching&&compare)){
    const completed=kind==='profile'?step.edge+(compare?0:1):phase==='Finish'?marks.length:0
    for(let i=0;i<completed;i++)sideMark(body,i,true)
   }
   if(matching){
    const walls=new T.Group()
    root.add(walls)
    for(const wall of r.walls){
     const m=solid(wall.mesh)
     walls.add(m)
     if(ink&&!compare)sideMark(m,wall.side,false)
    }
    if(!compare){
     // Roll the cap face down about its long diagonal. The wall ring remains
     // upright, with the same bench plane at the base of both workpieces.
     const floor=new T.Box3().setFromObject(walls).min.z
     body.rotation.x=Math.PI
     body.position.set(-w*.55,2*r.inset+blank.netH,floor+t)
     walls.position.x=w*.55
    }
   }
   if(kind==='blank'){
    tick([0,h],[0,0],t,gold,2*lw);tick([0,0],[w,0],t,gold,2*lw)
   }
   if(kind==='gauge'){
    const {left,bottom,run,rise}=step.setup
    loop(marks,t,chalk,lw)
    tick([left+run,bottom],[left,bottom+rise],t+.04,gold,2*lw)
    if(gauge){
     const jig=solid(gauge.seated,blue)
     jig.position.set(left,bottom,compare?w*.2:0)
    }
   }
   if(kind==='seat')loop(marks,t,chalk,lw)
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
   if(kind==='inspect'){
    const cx=r.inset+blank.netW/2,cy=r.inset+blank.netH/2
    const ratio=1-2*(step.miter?t:d.bevel_width)/blank.netH
    loop(marks.map(([u,v])=>[cx+(u-cx)*ratio,cy+(v-cy)*ratio]),step.miter?-.23:t,gold,1.6*lw)
   }
   if(cut!=null){
    const n=r.cuts[cut].normal
    if(!compare){
     const off=solid(stock.offcut,kind==='separate'?material:scrap)
     if(off){
      if(kind==='separate')boardMarks(off,board,off.geometry.boundingBox)
      off.position.set(...n).multiplyScalar(-Math.min(w,h)*.052)
     }
     const saw=solid(stock.kerf,dust)
     if(saw)saw.position.set(...n).multiplyScalar(-lw*.5)
    }
    if(kind==='outline'||kind==='end')loop(marks,t,chalk,lw)
    const [a,b]=step.line
    if(step.miter){
     // Draw the retained short edge on the underside of the actual solid.
     const u=n[0]*Math.SQRT2*t,v=n[1]*Math.SQRT2*t
     const shorten=t/Math.sqrt(3)/r.edge
     const short=(p,q)=>[p[0]+u+(q[0]-p[0])*shorten,p[1]+v+(q[1]-p[1])*shorten]
     tick(short(a,b),short(b,a),-.23,gold,2*lw)
    }else if(!step.station)tick(a,b,t+.04,gold,Math.max(1.9*lw,kind==='separate'?Math.max(...previousDimensions(previous))/300:0))
   }
   const source=kind==='separate'?previous:body.geometry
   bounds=source.boundingBox?.clone()||new T.Box3().setFromArray(source.vertProperties)
   if(step.station){
    const s=step.station,work=new T.Group()
    work.add(...root.children);seatWork(work,s,t)
    const fixture=sled(s,t,r.kerf,dim(s.travel))
    root.add(work,fixture)
    tick([s.run,0],[0,s.rise],t+.08,gold,1.9*lw)
    stationWork={work,fixture,layout:root.children.at(-1)}
    bounds=new T.Box3(new T.Vector3(-s.width*.14,-s.width*.15,-s.width*.04),
     new T.Vector3(s.width*1.15,s.height+s.width*.07,t))
   }else if(matching)bounds=new T.Box3().setFromObject(root)
   else if(!['stock','separate'].includes(kind)){
    bounds=new T.Box3(new T.Vector3(-w*.055,-h*.055,0),new T.Vector3(w*1.055,h*1.055,t+(frameGroup==='jig'?w*.22+2:phase==='Layout'?2:0)))
   }
   if(lastGroup!==frameGroup||force){
    pose=frameGroup==='gauge'&&gauge?'Seat':matching?(compare?'Angle':'Match'):frameGroup==='jig'?'Seat':kind==='stock'||kind==='separate'?'Board':kind==='mark'?'Back':step.miter?'Back':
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
   if(animate&&!$('Turn').hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches)replay()
  }
  function replay(){
   const {work,fixture,layout}=stationWork
   const previous=steps[index-1].station,next=steps[index].station
   const first=sled(previous,t,r.kerf,dim(previous.travel))
   const starting=performance.now()
   $('Turn').disabled=true
   function frame(now){
    const u=Math.min(1,Math.max(0,(now-starting)/1850))
    turnWork(work,previous,next,t,u)
    if(first!==fixture){
     if(u<.5){root.remove(fixture);if(!first.parent)root.add(first)}
     else{root.remove(first);if(!fixture.parent)root.add(fixture)}
    }
    layout.visible=u===1
    queue()
    if(u<1)turnFrame=requestAnimationFrame(frame)
    else{turnFrame=0;$('Turn').disabled=false}
   }
   frame(starting)
  }
  function previousDimensions(mesh){
   return new T.Box3().setFromArray(mesh.vertProperties).getSize(new T.Vector3()).toArray()
  }
  function stop(){
   clearTimeout(timer);timer=0
   if(turnFrame)show()
   $('Play').textContent=index===steps.length-1?'Replay':'Play'
  }
  function go(n,force=false,animate=false){
   stop();index=Math.min(steps.length-1,Math.max(0,n));compare=false;show(force,animate)
   $('Play').textContent=index===steps.length-1?'Replay':'Play'
  }
  function play(){
   if(index===steps.length-1){stop();return}
   $('Play').textContent='Pause'
   timer=setTimeout(()=>{
    index++;compare=false;show(false,true);play()
   },steps[index].kind==='profile'||steps[index].sloped?1700:3600)
  }
  slider.max=steps.length
  stop()
  listen(document,'visibilitychange',stop)
  listen($('Board'),'change',()=>{
   stop();stockBoard=r.boards.find(b=>b.number===Number($('Board').value))||board;show(true)
  })
  listen($('Ink'),'click',()=>{stop();ink=!ink;show()})
  listen(slider,'input',()=>go(+slider.value-1))
  listen($('Next'),'click',()=>go(index+1,false,true))
  listen($('Turn'),'click',()=>{stop();replay()})
  listen($('Prev'),'click',()=>go(index-1))
  listen($('Play'),'click',()=>{if(timer)return stop();if(index===steps.length-1)go(0);play()})
  listen($('Compare'),'click',()=>{
   stop();compare=!compare
   if(steps[index].kind==='match'&&!compare)ink=true
   show(steps[index].kind==='register'&&compare&&Math.abs(camera.getWorldDirection(new T.Vector3()).z)>.95)
  })
  listen($('Dashes'),'click',()=>{stop();dashes=!dashes;compare=false;show()})
  listen($('Print'),'click',()=>{
   stop()
   const corner=steps[index].kind==='gauge',tool=corner?gauge:marker
   save(tool.file,r.code+'-'+tool.id+(corner?'-corner-gauge':'-cap-marker'))
  })
  listen(dialog,'keydown',e=>{
   if(e.target===slider||e.target===$('Board')||e.ctrlKey||e.metaKey||e.altKey)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1),false,e.key==='ArrowRight')}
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
