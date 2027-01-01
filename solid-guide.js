// Panel maps, build sequence and full-size templates use the same ordered
// corners as the meshes. All dimensions below are millimetres until labelled.
import {drawingPDF} from './pdf.js'
import {guideArt} from './guide.js'
import {accent,ink,navy,grey,pale} from './partViews.js'
import {inches} from './units.js'
import {faceID as F,partID,solidMeasure as length} from './solid-project.js'
import {solidColor} from './solid-colors.js'
import {groupsOf,faceEdges} from './solid-plan.js'
import {fixtureGroups,fixtureView} from './solid-fixtures.js'

const {frame,mono,label,line,box,poly,pad}=guideArt
const chalk='#f7f5f0',snow='#ffffff',teal='#2d6867',sand='#f7e9d9'
const deg=Math.PI/180
const next=(list,i)=>list[(i+1)%list.length]
const mid=([x,y],[u,v])=>[(x+u)/2,(y+v)/2]
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const unit=a=>a.map(v=>v/Math.hypot(...a))
const shift=(p,d,t)=>p.map((a,i)=>a+d[i]*t)
const angle=n=>+n.toFixed(3)+'°'
const dimensions=(a,inch)=>a.map(n=>inch?inches(n):+n.toFixed(3)).join(' × ')+(inch?' in':' mm')
const batch=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,(i+1)*n))
function bounds(p){
 const x=p.map(a=>a[0]),y=p.map(a=>a[1])
 const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y)
 return {x:(l+r)/2,y:(b+t)/2,w:r-l,h:t-b}
}
function fit(p,cx,cy,w,h){
 const a=bounds(p),k=Math.min(w/a.w,h/a.h)
 return ([x,y])=>[cx+(x-a.x)*k,cy-(y-a.y)*k]
}
function groups(model,wood){
 if(wood&&model.crowns?.length)throw Error('Crowns require 3D printing. Remove them to make wood patterns.')
 if(wood&&model.faces.some(f=>f.cornerCuts?.length))throw Error('These corners need extra relief cuts. Choose 3D print for this shape.')
 if(wood&&model.gap)throw Error('For wood, set the seam gap to zero so the miters meet.')
 return groupsOf(model)
}
const title=(a,b)=>label(44,101,a,34,navy,true)+label(44,133,b,16,grey,false,912)+line([44,151],[956,151])
function note(x,y,number,name,lines){
 let s=mono(x,y,pad(number),15,accent)+label(x+34,y,name,19,navy,true)
 lines.forEach((l,i)=>s+=label(x+34,y+25+i*20,l,16,grey,false,381))
 return s
}
function tint(hex,amount){
 const mix=n=>Math.round(amount>0?n+(255-n)*amount:n*(1+amount)).toString(16).padStart(2,'0')
 return '#'+hex.slice(1).match(/../g).map(c=>mix(parseInt(c,16))).join('')
}

// The shell and crown on i are on the i side of every i/j miter
// bisector. Looking along the camera direction, the normal closest to
// the eye therefore wins every overlap, even with very long crowns.
// Individual tiers are convex. Draw their front facets in layer order.
function crownArt(crown,project,eye,light,color,near){
 const {vertProperties:p,triVerts:t}=crown.mesh
 const points=Array.from({length:p.length/3},(_,i)=>[p[3*i],p[3*i+1],p[3*i+2]])
 const flat=points.map(project)
 let s=''
 for(let k=0;k<t.length;k+=3){
  const i=near?k:t.length-3-k,a=t[i],b=t[i+1],c=t[i+2]
  const n=unit(cross(shift(points[b],points[a],-1),shift(points[c],points[a],-1)))
  if(!(dot(n,eye)>1e-7))continue
  const fill=tint(color,.42*dot(n,light)-.16)
  s+=poly([flat[a],flat[b],flat[c]],fill,fill,.48)
 }
 return s
}

// View the last face obliquely so its entry vector is visible, including
// the sloping final face of a tetrahedron.
function portrait(model,opts,lift){
 const cap=model.faces[model.order.at(-1)-1]
 const z=cap.normal,x=unit(shift(cap.u,cap.v,.47)),y=cross(z,x)
 const camera=unit(shift(z,y,-(lift?1.56:1.26))),up=cross(camera,x)
 const proj=p=>[dot(p,x),dot(p,up)]
 const visible=model.faces.filter(f=>dot(camera,f.normal)>1e-6)
 const projection=f=>f.outer.map(proj)
 const raised=cap.outer.map(p=>proj(shift(p,z,model.size*.35)))
 const scene=visible.flatMap(projection).concat(lift?raised:[])
 if(!lift)for(const c of model.crowns??[]){
  const v=c.mesh.vertProperties
  for(let i=0;i<v.length;i+=3)scene.push(proj([v[i],v[i+1],v[i+2]]))
 }
 const project=lift&&opts.braces?.length?fit(scene,276,302,425,234):fit(scene,276,390,425,410)
 const light=unit(shift(shift(z,x,-.63),camera,.18))
 const color=f=>tint(solidColor(f,opts.palette,opts.colors),Math.max(-.43,.38*dot(f.normal,light)-.18))
 const path=f=>projection(f).map(project)
 const face=f=>poly(path(f),color(f),snow,1.1)
 let art=''
 for(const f of visible)art+=poly(path(f).map(([a,b])=>[a+5,b+9]),'#e7e3dc','#e7e3dc')
 if(!lift){
  const order=model.faces.slice().sort((a,b)=>dot(camera,a.normal)-dot(camera,b.normal))
  for(const f of order){
   const front=dot(camera,f.normal)>1e-6
   if(front)art+=face(f)
   const crown=model.caps?.[f.id-1]
   if(crown)art+=crownArt(crown,p=>project(proj(p)),camera,light,opts.crownColor??'#ce8853',front)
  }
  return art
 }
 for(const f of visible)if(f!==cap)art+=face(f)
 const opening=path(cap),panel=raised.map(project)
 art+=poly(opening,navy,ink)
 for(const [i,p] of opening.entries())art+=line(p,panel[i],grey,1.1,true)
 art+=poly(panel,color(cap),ink,1.2)
 const h=Math.max(...panel.map(p=>p[0]))+17
 const b=project(proj(cap.center))[1],a=b-(opening[0][1]-panel[0][1])
 art+=line([h,a],[h,b-5],accent,2.4)+poly([[h-5,b-10],[h+5,b-10],[h,b]],accent,accent)
 const c=project(proj(shift(cap.center,z,model.size*.35)))
 return art+box(c[0]-20,c[1]-11,40,22,snow)+mono(c[0],c[1]+5,F(cap.id),15,navy,'middle')
}

function panelName(f){
 if(f.outline.length!==4)return ({3:'Triangle',5:'Pentagon',6:'Hexagon',7:'Heptagon',8:'Octagon',9:'Nonagon',10:'Decagon',11:'Hendecagon',12:'Dodecagon'})[f.outline.length]||f.outline.length+' sides'
 const [a,b,c]=f.outline,e=shift(b,a,-1),g=shift(c,b,-1)
 if(Math.abs(Math.hypot(...e)-Math.hypot(...shift(f.outline[3],c,-1)))>1e-6)return 'Kite'
 const equal=Math.abs(Math.hypot(...e)-Math.hypot(...g))<1e-6
 if(Math.abs(dot(e,g))>1e-6)return equal?'Rhombus':'Parallelogram'
 return equal?'Square':'Rectangle'
}

function cover(model,opts,patterns,closurePage,platePages,mapPage,crownPage){
 const {inch,method,plates=[]}=opts,wood=method==='wood'
 const first=F(model.order[0]),last=F(model.order.at(-1))
 const info=[model.faces.length+' faces',model.edges.length+' seams',dimensions(model.actualDimensions??model.dimensions,inch)+' overall',length(model.thickness,inch)+' thick']
 const shape=model.sides?'   /   '+model.sides+(model.kind==='trapezohedron'?' per tip':' sides'):model.angle?'   /   '+angle(model.angle):''
 let s=title(model.name+shape,info.join('    /    '))+portrait(model,opts,false)
 s+=mono(529,190,'PANEL LIST',14,accent)+line([529,203],[956,203])
 const compact=patterns.length>2
 for(const [i,{face:f,count}] of patterns.entries()){
  if(compact){
   const columns=Math.ceil(patterns.length/2),w=420/columns
   const x=529+(i%columns)*w,y=227+28*Math.floor(i/columns)
   s+=mono(x,y,f.group,16,teal)+label(x+20,y,panelName(f),15,navy,true,w-64)+mono(x+w-10,y,'× '+count,14,navy,'end')
  }else{
   const y=227+28*i
   s+=mono(529,y,f.group,16,teal)+label(563,y,panelName(f),17,navy,true)+mono(941,y,'× '+count,17,navy,'end')
  }
 }
 if(crownPage){
  const y=227+28*Math.min(2,patterns.length)
  s+=box(529,y-12,12,12,opts.crownColor??'#ce8853')+label(563,y,'Crowns after closure',17,navy,true)+
   mono(767,y,'PAGE '+pad(crownPage),13,accent)+mono(941,y,'× '+model.crowns.length,17,navy,'end')
 }
 const file=wood?(model.edges.some(e=>e.bevel>45.0001)?'Bevel over 45°. Verify tool and fixture range.':'Use the full-size patterns on flat stock.'):plates.length?'Then print each plate file once.':'Then print one panel per face.'
 const fit=model.gap?length(model.gap,inch)+' clearance across each bevel pair.':'Bevels meet directly. No clearance added.'
 s+=line([529,299],[956,299])+
  note(529,337,1,wood?'Test your setup':'Check the first print',['Test one pair first. See the joint test files.',file,fit])+
  note(529,451,2,'Dry-fit the complete shell',['Start with '+first+'. Close the shell with '+last+'.','Follow the face maps from page '+pad(mapPage)+'.','Check every seam before bonding.'])+
  line([529,551],[956,551])+mono(529,580,'EDGES 02   /   CLOSURE '+pad(closurePage),13,accent)
 if(wood)s+=mono(794,580,'FIXTURES   '+pad(closurePage-1),13,accent)
 else if(platePages)s+=mono(794,580,'PLATES   '+pad(mapPage-platePages),13,accent)
 s+=label(529,608,'Shell sphere diameter   '+length(model.size,inch),15,grey)
 return s
}

function braceNote({id,side,faceId}){
 const face=F(faceId)
 const lines=[
  'Print one brace per ID from Support the shell.',
  'Seat and hold '+face+'. Set '+id+' on its long base.',
  'Heel out, slide it toward the center of F01 edge '+side,
  'until it just touches. Set a low stop at the heel.',
  'Hold '+face+'. Release the stop and pull '+id,
  'straight out before moving any panel or gluing.'
 ]
 return box(44,446,461,170,chalk)+mono(62,472,id+' UNDER '+face+'   /   DRY FIT ONLY',15,teal)+
  lines.map((s,i)=>label(62,497+20*i,s,16,navy,false,425)).join('')
}

function closure(model,opts){
 const wood=opts.method==='wood',start=F(model.order[0]),last=F(model.order.at(-1))
 const base=model.faces[model.order[0]-1],a=model.faces[model.order[1]-1],b=F(a.id)
 const brace=opts.braces?.find(w=>w.faceId===a.id)??opts.braces?.[0]
 const i=base.neighbors.indexOf(a.id),j=a.neighbors.indexOf(base.id)
 const joint=start+' edge '+(i+1)+' to '+b+' edge '+(j+1)+'.'
 const opening=angle(model.edges[base.edgeIds[i]-1].dihedral)+' inside.'
 const gap=model.gap>0
 const stage1=[joint+' '+opening,gap?'Slip '+length(model.gap,opts.inch)+' shims between bevels.':'Set the base flat. Brace the second panel.',gap?'Leave the ends free to pull them out.':'Tape across the seam on the outside.']
 const stage2=[brace?'Use one optional brace at a time.':'Check Support the shell in the test folder.','Use padded blocks. Tape from outside.',gap?'Pull shims out. Use blocks to hold the gap.':'If a joint rocks, check the angle again.']
 const stage3=['Turn the opening up. Add a tape pull tab.','Hold '+last+' parallel to the rim. Lower it in.','Check every edge sits flush. Lift it out.']
 const stage4=[wood?'Test wood glue on a matching scrap.':gap?'Test a gap-filling bond on spare prints.':'Test an adhesive suited to your filament.','Bond in order. Use blocks as joints set.','Seat '+last+' last. Tape until fully cured.']
 const header=brace?'Secure F01 exterior down on a flat board. Keep IDs on exterior tape.'+(model.crowns?.length?' Leave crowns off until the shell cures.':' Remove loose labels before closure.'):
  model.crowns?.length?'Dry-fit the bare shell in a padded cradle. Check crown positions before gluing. Keep IDs on exterior tape.':
  'Rehearse in a padded cradle. Transfer IDs to exterior tape before bonding. Remove all loose labels before closure.'
 return title('Close the shell',header)+
  box(44,172,461,brace?260:444,chalk)+portrait(model,opts,true)+(brace?braceNote(brace):'')+
  note(529,193,1,gap?'Space the first joint':'Start at the base',stage1)+
  note(529,308,2,'Work around the opening',stage2)+
  note(529,422,3,'Try the last panel',stage3)+
  note(529,538,4,'Repeat with adhesive',stage4)
}

// The first edge is the bottom edge viewed from inside the panel. Number
// around the face in the same direction as the geometry's neighbor list.
function sketch(f,x,y,r,text,done=new Set()){
 const k=r/Math.max(...f.outline.map(p=>Math.hypot(...p)))
 const flat=([u,v])=>[x+u*k,y-v*k]
 const p=f.outline.map(flat)
 let s=poly((f.cutOutline??f.outline).map(flat),sand,ink,1.4)+poly(f.inner.map(flat),chalk,'#c09b79',.88)
 p.forEach((a,i)=>{
  const b=next(p,i),m=mid(a,b)
  const t=2*Math.PI*i/p.length,ray=[Math.sin(t),Math.cos(t)]
  // Equal spacing prevents labels on a short clipped edge from running
  // into the labels on its long neighbors.
  const at=d=>shift([x,y],ray,r+d)
  const [u,v]=at(23)
  const placed=done.has(f.neighbors[i])
  s+=line(m,at(10),placed?teal:'#928b81',placed?1.9:1)
  if(i===0)s+=line(...(f.cutOutline?f.cutOutline.slice(0,2).map(flat):[a,b]),accent,3.7)
  const l=text[i],w=8*l.length+4
  if(placed)s+=box(u-w/2,v-9,w,18,teal)
  s+=mono(u,v+4.4,l,13,placed?snow:navy,'middle')
 })
 return s
}
// An extreme antiprism can have triangles barely a tenth as wide as
// they are tall. Move the face ID to the header before it hits an edge.
function narrow(f){
 const k=57/Math.max(...f.outline.map(p=>Math.hypot(...p)))
 return labelSpace(f.outline).size*k<20
}
function bevelSection(f,model,x,y){
 const edge=model.edges[f.edgeIds[0]-1],slope=Math.tan(edge.bevel*deg)
 const height=Math.min(42,110/slope),recess=height*slope
 const corners=[[x,y],[x+140,y],[x+140,y-height],[x+recess,y-height]]
 return poly(corners,sand,ink,1.3)+line([x,y],[x,y-56],grey,1,true)+
  line(corners[0],corners[3],accent,2.6)+line(corners[0],corners[1],teal,2.6)+
  mono(x+10,y+19,'EXTERIOR',12,teal)+mono(x+99,y-(height<27?height+10:12),angle(edge.bevel),12,ink,'middle')
}
function schedule(model,opts,patterns){
 const wood=opts.method==='wood',{inch}=opts
 const gauges=new Map(fixtureGroups(model).flatMap((es,i)=>es.map(e=>[e.id,'G'+pad(i+1)])))
 let s=title(wood?'Mark the long points':'Check the bevels',
  'Inside view. Start at the red line and count counterclockwise. Measure edge lengths on the wider exterior face.')
 for(const [i,{face:f,count}] of patterns.entries()){
  const measure=new Map(),y=248+174*i
  for(const [j,edge] of faceEdges(model,f).entries()){
   const key=length(edge.cut,inch)+'|'+angle(edge.bevel)+'|'+angle(edge.dihedral)+'|'+gauges.get(edge.id)
   if(!measure.has(key))measure.set(key,[])
   measure.get(key).push(j+1)
  }
  const {w,h}=bounds(f.cutOutline??f.outline)
  s+=sketch(f,142,y,57,f.edgeIds.map((_,k)=>String(k+1)))+(narrow(f)?'':mono(142,y+6,f.group,19,ink,'middle'))+
   label(249,y-53,'Pattern '+f.group+'   /   '+count+(count===1?' panel':' panels'),22,navy,true)+
   label(547,y-53,dimensions([w,h],inch)+' footprint',16,grey,false,390)
  const xs=[249,445,599,735,885]
  ;['EDGE','OUTSIDE LENGTH','OFF SQUARE','INSIDE ANGLE','GAUGE'].forEach((t,j)=>s+=mono(xs[j],y-15,t,13,teal))
  s+=line([249,y-4],[949,y-4])
  let n=0
  for(const [key,which] of measure){
   const list=measure.size===1?'All '+which.length:which.join(', ')
   ;[list,...key.split('|')].forEach((t,j)=>s+=mono(xs[j],y+20+n*(measure.size>3?21:25),t,15,navy))
   n++
  }
 }
 const base=patterns.length===1?380:514
 s+=line([44,base],[956,base])+bevelSection(patterns[0].face,model,66,base+56)
 s+=label(246,base+24,'Edge 1   /   Pattern '+patterns[0].face.group,17,navy,true)+
  label(246,base+47,'Off square means tilt from a cut perpendicular to the panel.',15,grey)+
  label(246,base+69,'Inside angle is the opening between two panels after assembly.',15,grey)
 if(patterns.length===1){
  s+=line([44,489],[956,489])
  const check=patterns[0].face.cornerCuts?.length?'Corner reliefs are already modeled.':'The bevels are already modeled.'
  s+=wood?
   note(49,521,1,'Transfer the pattern',['Check both scale bars. Trace the exterior.','Mark edge 1 with tape. Flip left to right.','Add the inside ID using the face map.'])+
   note(532,521,2,'Test the angle',[model.edges.some(e=>e.bevel>45.0001)?'Bevel over 45°. Check the tool range.':'Check the tool range and the carrier.','Test a clamped scrap pair for angle and fit.','Skip any cut you cannot fixture securely.']):
   note(49,521,1,'Keep the exterior down',['Print at full scale in millimeters.',check,'Check bed clearance in the slicer.'])+
   note(532,521,2,'Test one joint',['Match two mating bevels on scrap prints.','Check for a lip at the first layer.',model.gap?'Support the gap with an external fixture.':'The seam should sit flush without pressure.'])
 }else{
  const reminder=wood?'Mark edge 1, then flip left to right. Test a clamped scrap pair first. Skip any cut you cannot fixture securely.':
   model.kind.startsWith('golden-')?'The diamonds have different bevels and corner cuts. Keep the pattern letters and edge 1 marks with each panel.':
   model.faces.some(f=>f.cornerCuts?.length)?'The STLs include corner reliefs. Check the first layer for a lip and dry-fit one pair.':'Dry-fit one pair first. If a lip forms at the first layer, check the fit before printing more.'
  s+=label(44,618,reminder,15,teal,true,910)
 }
 return s
}

// Registration blocks are for tracing a flat rectangular blank, never
// around a cutter. The end views use the profiles of the test STLs.
function woodFixtures(model,opts,patterns){
 const {inch}=opts,f=patterns[0].face,stock=length(model.thickness,inch)
 const gauges=fixtureGroups(model)
 let s=title('Hold the work','Set up on the bench. The stops register blanks for marking. The printed cradles check angles after cutting.')
 s+=box(44,169,444,209,chalk)+mono(61,191,'PATTERN '+f.group+'   /   EXTERIOR UP',13,teal)
 const exterior=f.outline.map(([x,y])=>[-x,y])
 const outside=exterior.map(fit(exterior,253,272,185,108))
 s+=box(122,204,264,136,sand)+box(112,221,10,90,navy)+box(140,340,220,10,navy)+
  poly(outside,snow,ink,1.2)+line(outside[0],outside[1],accent,3)+
  mono(249,367,'LONG EDGE',12,navy,'middle')+mono(60,267,'END',12,navy)+mono(60,282,'STOP',12,navy)+
  line([94,271],[112,271],grey)+line(mid(outside[0],outside[1]),[400,319],accent,1,true)+mono(405,323,'EDGE 1',12,accent)
 s+=box(44,391,444,220,chalk)+mono(61,413,'SCRAP PAIR   /   '+stock+' STOCK',13,teal)
 for(const [i,[e]] of gauges.entries()){
  const {cradle,left,right}=fixtureView(e,model.thickness,i+1)
  const x=44+444*(i+.5)/gauges.length
  const at=fit(cradle.concat(left,right),x,495,407/gauges.length,128)
  s+=poly(cradle.map(at),'#a1c9d7','#3a5b63',1.1)+poly(left.map(at),sand,ink,1)+poly(right.map(at),'#dfba90',ink,1)+
   line(at(left[0]),at(left[3]),accent,2)+mono(x,587,'G'+pad(i+1)+'   /   '+angle(e.dihedral)+' INSIDE',13,navy,'middle')
 }
 return s+
  note(514,196,1,'Register the blanks',['Use flat stock at the listed thickness.','Seat each oversized blank against two','square stops. Clamp it flat for marking.'])+
  note(514,310,2,'Trace the long points',['Check the scale bars. Align edge 1 to','your datum. Trace the outside and mark','the waste. Keep the ID on exterior tape.'])+
  note(514,424,3,'Prove each bevel',['Check the range and grip of your cutting','jig. Test two long scraps at each angle.','Skip cuts you cannot hold securely.'])+
  note(514,538,4,'Read the joint',['Seat both outsides on the matching blue V.','Support the ends. Look for gaps at the','tip and heel. Recheck on the actual parts.'])
}

// Keep IDs within every panel, even a tiny triangle next to a decagon.
// Use a larger map before splitting a crowded plate into detail views.
function labelSpace(points){
 const [x,y]=[0,1].map(i=>points.reduce((s,v)=>s+v[i],0)/points.length)
 let size=Infinity
 for(const [i,[a,b]] of points.entries()){
  const [c,d]=next(points,i),dx=c-a,dy=d-b
  size=Math.min(size,Math.abs((x-a)*dy-(y-b)*dx)/(Math.abs(dy)*.9+Math.abs(dx)*.5))
 }
 return {x,y,size}
}
function plateMaps(model,opts){
 const {plates=[],palette,colors,printerName}=opts
 if(!plates.length||opts.method==='wood')return []
 const cards=[]
 plates.forEach((plate,i)=>{
  const items=plate.items.map(({id,x,y,angle})=>{
   const f=(model.parts??model.faces)[id-1],c=Math.cos(angle*deg),s=Math.sin(angle*deg)
   const points=(f.cutOutline??f.outline).map(([u,v])=>[x+c*u-s*v,y+s*u+c*v])
   return {f,points,size:labelSpace(points).size}
  })
  // If a large bed leaves too little room for numbers, zoom to the parts.
  const region=[[0,0],[plate.width,plate.height]]
  const draw=(group,part=false)=>{
   const area=group.flatMap(a=>a.points),a=bounds(area)
   const capacity=p=>{
    const {w,h}=bounds(p),min=Math.min(...group.map(a=>a.size))
    if(min*Math.min(260/w,158/h)>=15)return 6
    if(min*Math.min(415/w,373/h)>=15)return 2
    return min*Math.min(880/w,373/h)>=15?1:0
   }
   const full=capacity(region),close=capacity(area)
   if(group.length>1&&!close){
    const axis=a.w>a.h?'x':'y',half=Math.floor(group.length/2)
    group.sort((a,b)=>bounds(a.points)[axis]-bounds(b.points)[axis])
    draw(group.slice(0,half),true)
    draw(group.slice(half),true)
    return
   }
   const zoom=part||!full
   cards.push({id:i+1,group,detail:part,frame:zoom?area:region,capacity:zoom?close:full,context:items,zoom})
  }
  if(items.length)draw(items)
 })
 const pages=[]
 for(const card of cards){
  const list=pages.at(-1)
  if(!list||list.length>=Math.min(card.capacity,...list.map(x=>x.capacity)))pages.push([card])
  else list.push(card)
 }
 return pages.map(list=>{
  const cols=list.length<=2?list.length:list.length<=4?2:3,rows=list.length<=2?1:2
  const dw=930/cols,dh=429/rows
  let s=title('Mark the plates','Bed front toward you. Keep the layout. Before lifting each piece, mark its ID and the red reference edge on tape.')
  for(const [i,card] of list.entries()){
   const x=44+(i%cols)*dw,y=167+Math.floor(i/cols)*dh
   const tag=card.detail?'  /  DETAIL':'',color=plates[card.id-1].color
   s+=box(x,y,dw-18,dh-9,chalk)+mono(x+13,y+21,'Plate '+pad(card.id)+'.stl'+tag,14,navy)
   if(color)s+=box(x+dw-86,y+7,16,16,color)
   if(card.detail){
    const mini=fit(card.context.flatMap(c=>c.points),x+dw-45,y+16,39,24)
    for(const c of card.context)s+=poly(c.points.map(mini),card.group.includes(c)?accent:pale,snow,.15)
   }
   const flat=fit(card.frame,x+(dw-18)/2,y+(dh+18)/2,dw-50,dh-56)
   if(!card.zoom){
    const [[u,v],[j,k]]=card.frame.map(flat)
    s+=poly([[u,v],[j,v],[j,k],[u,k]],snow,'#c9c4bc',1.2)
   }
   for(const {points,f} of card.group){
    const p=points.map(flat)
    const {x,y,size}=labelSpace(p)
    // The crown prints base down. Its final edge, from n−1 back to
    // vertex zero, sits over the panel’s edge from zero to one.
    const crown=f.height!=null
    const color=crown?opts.crownColor??'#ce8853':solidColor(f,palette,colors)
    s+=poly(p,tint(color,.53),ink,1.2)+line(p[0],crown?p.at(-1):p[1],accent,3)
    const font=Math.min(20,.8*size)
    s+=mono(x,y+font*.32,partID(f),font,navy,'middle')
   }
  }
  const note='100% in mm. F = exterior down.'+(model.crowns?.length?' C = flat base down.':'')+(plates[0]?.color?' Match plate colors.':' Colors for reference.')
  return s+label(44,621,note,15,grey,false,625)+
   label(693,621,String(printerName||'').slice(0,32),15,teal,true,262)
 })
}

// A pattern is defined by the footprint, independently of crown height,
// twist or tier count. The outer face is seen flipped left to right. The
// crown’s print frame is instead rotated 180 degrees from that view.
function crownPatterns(model){
 const groups=new Map()
 for(const c of model.crowns??[]){
  const f=model.faces[c.id-1]
  if(groups.has(f.group))continue
  const panel=(f.cutOutline??f.outline).map(([x,y])=>[-x,y])
  const base=c.outline.map(([x,y])=>[-x,-y])
  const edges=f.outline.map(([x,y],i)=>{
   const [a,b]=next(f.outline,i)
   return Math.abs(x*b-y*a)*(1-c.effectiveScale)/Math.hypot(a-x,b-y)
  })
  groups.set(f.group,{pattern:f.group,panel,base,edges})
 }
 return [...groups.values()].sort((a,b)=>a.pattern.localeCompare(b.pattern))
}

export function solidStencils(model,{inch=false}={}){
 const files={}
 for(const {pattern,panel,base} of crownPatterns(model)){
  const b=bounds(panel),w=Math.max(184,Math.ceil(b.w)+32),h=Math.max(116,Math.ceil(b.h)+78)
  const at=([x,y])=>[w/2+x-b.x,(h-15)/2-y+b.y]
  const outer=panel.map(at),outline=base.map(at)
  let s=label(12,14,'Crown placement   /   Panel '+pattern,4.6,navy,true,w-50)+mono(w-12,14,'FULL SIZE',3.25,accent,'end')+
   label(12,21,'Exterior up. Align perimeter and edge 1. Mark through the dots. Remove paper.',3.25,grey,false,w-24)+
   poly(outer,'none',navy,.22)+poly(outline,'none',teal,.16)+line(outer[0],outer[1],accent,.52)+line(outline[0],outline.at(-1),accent,.34)
  for(const [i,p] of outline.entries()){
   const [x,y]=mid(p,next(outline,i))
   s+='<circle cx="'+x+'" cy="'+y+'" r=".29" fill="'+teal+'"/>'
  }
  files['Crown-'+pattern+'.svg']='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'" stroke-linejoin="round">'+
   s+bottom(inch,12,h-13,w-24,false,'Set the flat crown base against the marks. Match both red edges.')+'</svg>'
 }
 return files
}

function maps(model,opts){
 const placed=new Set()
 return batch(model.order,8).map(ids=>{
  let s=title('Match the seams','Step / pattern above each panel. Inside up, edge 1 below. Match neighbor IDs. Teal marks panels already in place.')
  for(const [i,id] of ids.entries()){
   const f=model.faces[id-1],x=44+231*(i%4),y=165+Math.floor(i/4)*231
   const color=solidColor(f,opts.palette,opts.colors)
   const brace=opts.braces?.find(w=>w.faceId===id)
   const text=placed.size===0?'BASE':id===model.order.at(-1)?'CLOSE':brace?'BRACE '+brace.id:''
   s+=box(x,y,217,215,chalk)+mono(x+11,y+22,pad(placed.size+1)+'  /  '+f.group,14,accent)+
    mono(x+183,y+21,text,13,teal,'end')+box(x+192,y+10,13,13,color)+
    sketch(f,x+108.5,y+119,57,f.neighbors.map(F),placed)+
    (narrow(f)?mono(x+78,y+22,F(id),15,navy):mono(x+108.5,y+125,F(id),18,navy,'middle'))
   placed.add(id)
  }
  return s
 })
}

function placements(opts,patterns){
 const two=patterns.length===2
 const inkLine='Measure in from each panel edge at a right angle. Align the two red reference edges.'
 let s=title('Center the crowns',inkLine)
 const y=two?[276,499]:[388],color=opts.crownColor??'#ce8853'
 for(const [i,{pattern,panel,base,edges}] of patterns.entries()){
  const cy=y[i],h=two?210:432
  const flat=fit(panel,183,cy,246,h-32)
  const outer=panel.map(flat),outline=base.map(flat)
  s+=box(44,cy-h/2,443,h,chalk)+poly(outer,snow,navy,1.2)+poly(outline,tint(color,.38),ink,1)+
   line(outer[0],outer[1],accent,3)+line(outline[0],outline.at(-1),accent,2)
  for(const [j,p] of outline.entries()){
   const [x,y]=mid(p,next(outline,j))
   s+='<circle cx="'+x+'" cy="'+y+'" r="2.5" fill="'+teal+'"/>'
  }
  const values=new Map()
  for(const [j,v] of edges.entries()){
   const size=length(v,opts.inch)
   if(!values.has(size))values.set(size,[])
   values.get(size).push(j+1)
  }
  s+=mono(321,cy-76,'PANEL '+pattern,15,accent)+label(321,cy-54,'Base inset',18,ink,true)
  for(const [j,[size,ids]] of [...values].entries()){
   const label=values.size===1?'EVERY EDGE':(ids.length===1?'EDGE ':'EDGES ')+ids.join(', ')
   const y=cy-31+(values.size>2?34:49)*j
   s+=mono(321,y,label,12,teal)+mono(321,y+16,size,15,ink)
  }
 }
 return s+note(512,196,1,'Keep the reference edge',['Mark edge 1 on exterior tape. Keep the ID','and marks clear of the bonding area.','See the checklist for crowned panels.'])+
  note(512,312,2,'Lay out the base',['With the exterior up, count clockwise from','edge 1. Mark each inset on tape or transfer','dots from the full-size SVG in the kit.'])+
  note(512,428,3,'Dry-fit before gluing',['Set the flat base on the marks. Check the','red edges run parallel on the same side.','Lift off all crowns and close the shell.'])+
  note(512,544,4,'Seat one at a time',['Once cured, prop the shell on soft blocks.','Bond each crown face up. Let it set before','turning. Keep weight off the tips.'])
}
function mountCrowns(model,opts){
 if(!model.crowns?.length)return []
 const pages=batch(crownPatterns(model),2).map(p=>placements(opts,p))
 const plateIds=new Map()
 opts.plates?.forEach((p,i)=>p.items.forEach(t=>plateIds.set(t.id,i+1)))
 for(const [index,group] of batch(model.crowns,16).entries()){
  const i=index%2
  let list=i?pages.pop():title('Match crowns to faces','Fit after closure. Check the height from the flat base to the tip. Leave faces absent from this list bare.')
  const x=44+i*469,offsets=[10,78,141,211,290]
  ;['CROWN','FACE','SHAPE','PLATE','HEIGHT'].forEach((t,k)=>list+=mono(x+offsets[k],181,t,13,teal))
  list+=line([x,190],[x+443,190])
  for(const [j,crown] of group.entries()){
   const y=210+26*j,plate=plateIds.get(model.faces.length+index*16+j+1)
   if(!(j%2))list+=box(x,y-16,443,24,chalk)
   const row=[partID(crown),F(crown.id),model.faces[crown.id-1].group,plate?pad(plate):'-',length(crown.height,opts.inch)]
   row.forEach((v,k)=>list+=mono(x+offsets[k],y,v,15,k===0?accent:navy))
   list+=poly([[x+419,y-11],[x+431,y-11],[x+431,y+1],[x+419,y+1]],snow,grey,1)
  }
  pages.push(list)
 }
 return pages
}

// Page ranks stay in sync with the locator pages, including for partial
// plates and very large machines with many more panels than usual.
export function solidGuide(model,opts={}){
 const wood=opts.method==='wood'
 const patterns=groups(model,wood)
 const plates=plateMaps(model,opts),cards=maps(model,opts),crowns=mountCrowns(model,opts)
 const schedules=batch(patterns,2).map(p=>schedule(model,opts,p))
 if(wood)schedules.push(woodFixtures(model,opts,patterns))
 const closurePage=2+schedules.length,firstMap=closurePage+1+plates.length
 const sheets=[cover(model,opts,patterns,closurePage,plates.length,firstMap,crowns.length?firstMap+cards.length:0),
  ...schedules,closure(model,opts),...plates,...cards,...crowns]
 const tag=wood?'WOOD PANELS':'3D PRINT'
 return drawingPDF(sheets.map((s,i)=>frame((opts.name||model.name).slice(0,56),s,i,sheets.length,'POLYHEDRA   /   '+tag)))
}

// The tracing side is the exterior, so turn over left-to-right from the
// inside map. Edge 1 remains on the bottom. The two outlines are taken
// directly from the panel model, without bevel or kerf compensation here.
function pattern(f,x,y){
 const b=bounds(f.outline)
 const at=([u,v])=>[x+b.x-u,y+b.y-v]
 const outline=f.outline.map(at),inside=f.inner.map(at),[u,v]=mid(...outline)
 const corners=outline.map(p=>p.map(a=>+a.toFixed(5)).join(',')).join(' ')
 const back=inside.map(p=>p.map(a=>+a.toFixed(5)).join(',')).join(' ')
 const width=Math.min(2,Math.hypot(outline[1][0]-outline[0][0],outline[1][1]-outline[0][1])*.32)
 return '<polygon points="'+corners+'" fill="none" stroke="'+navy+'" stroke-width=".22"/>'+
  '<polygon points="'+back+'" fill="none" stroke="'+teal+'" stroke-width=".16" stroke-dasharray="2 2"/>'+
  poly([[u-width,v+2.5],[u+width,v+2.5],[u,v+.45]],accent,accent,.1)
}
function top(model,g,inch,x,y,w,tile){
 return label(x,y,'Hex Studio   /   '+model.name+'   /   Pattern '+g.face.group+'   /   Make '+g.count,4.6,navy,true,w-61)+
  mono(x+w,y,tile,3.25,accent,'end')+
  label(x,y+6.4,'Exterior up. Solid = long points. Dashed = inside. Triangle marks edge 1. Stock '+length(model.thickness,inch)+'.',3.25,grey,false,w)
}
function bottom(inch,x,y,w,tiles,instruction){
 const l=inch?25.4:25,r=x+w
 const tick=(a,b)=>line(a,b,navy,.21)
 const bar=tick([r-l,y],[r,y])+tick([r-l,y-1],[r-l,y+1])+tick([r,y-1],[r,y+1])+
  tick([r,y-l],[r,y])+tick([r-1,y-l],[r+1,y-l])+tick([r-1,y],[r+1,y])
 return bar+label(x,y-6,'Print at 100%. Check both scale bars. Keep the full outside line.',3.25,grey,false,w-40)+
  label(x,y,instruction||(tiles?'Align matching crosses. Rows run down, columns to the right.':'Mark edge 1. Flip left to right to match the inside map.'),3.25,teal,false,w-40)+
  mono(r-3,y-3,length(l,inch),3.1,navy,'end')
}

export function solidTemplates(model,{inch=false}={}){
 const files={}
 for(const g of groups(model,true)){
  const {face:f}=g,b=bounds(f.outline)
  const w=Math.max(178,Math.ceil(b.w)+32),h=Math.max(112,Math.ceil(b.h)+73)
  const marks=top(model,g,inch,12,15,w-24,'FULL SIZE')+bottom(inch,12,h-13,w-24,false)
  files['Face-'+f.group+'.svg']='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'" stroke-linejoin="round">'+
   marks+pattern(f,w/2,(h-16)/2)+'</svg>'
 }
 return files
}

// Letter PDF coordinates are millimetres. The A4 path in drawingPDF uses
// 0.84189 pt per drawing unit. Scale the whole sheet once, never the job.
// Each repeated corner lies inside the 8 mm overlap on both sheets.
export function solidPaper(model,{inch=false}={}){
 const w=inch?215.9:297,h=inch?279.4:210,margin=18,topY=32
 const dx=w-margin*2,dy=h-topY-45
 const sheets=[]
 const cross=(u,v)=>line([u-2,v],[u+2,v],accent,.17)+line([u,v-2],[u,v+2],accent,.17)
 for(const g of groups(model,true)){
  const {face:f}=g,b=bounds(f.outline)
  const nx=Math.ceil((b.w+6)/dx),ny=Math.ceil((b.h+6)/dy)
  const multi=nx*ny>1
  const frame=multi?[margin,margin+dx].map(u=>cross(u,topY)+cross(u,topY+dy)).join(''):''
  const clip=[margin-4,topY-4,dx+8,dy+8].join(' ')
  for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
   const name=multi?'ROW '+(row+1)+'/'+ny+'  COL '+(col+1)+'/'+nx:'FULL SIZE'
   const head=top(model,g,inch,14,16,w-28,name),foot=bottom(inch,14,h-15,w-28,multi)
   const panel=pattern(f,margin+(nx/2-col)*dx,topY+(ny/2-row)*dy)
   const art=head+foot+frame+'<g data-clip="'+clip+'">'+panel+'</g>'
   sheets.push(inch?art:'<g transform="scale('+(72/25.4/.84189)+')">'+art+'</g>')
  }
 }
 return drawingPDF(sheets,inch)
}
