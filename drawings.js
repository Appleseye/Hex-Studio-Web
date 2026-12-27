import {tabSpec,tabRoot} from './assembly.js'
import {reliefBody} from './curved-shell.js'
import {cutFrame} from './groups.js'
import {cutterNote,isCNC} from './cam.js'
import {paperInches,sawInches,stockSize as stockLabel} from './units.js'
import {bondLines,deepPrint,keyDepth,keyScale,samplePath} from './joints.js'
import {keyProfile,slotProfile,bevelWidths} from './fabrication.js'
export {bevelWidths}
import {fork,uKey,seatLocations,capSize,straight,blockDepth,lid,wallSet,openBack,supports,methods,panelID,panels,base as bottom} from './fabrication.js'
const fmt=n=>Number(n.toFixed(2))
const text=(x,y,s,size=12,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${s}</text>`
const path=(d,color='#233648',w=1.4)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`
const span=a=>[Math.min(...a),Math.max(...a)]
const lines=edges=>edges.map(([a,b])=>'M'+a+'L'+b).join('')

// Cancel interior triangle edges on each horizontal face. Coordinates
// remain in assembled model space, with Z up and the underside at Z=0.
export function views({vertProperties:p,triVerts:idx,numProp},baseZ=0,markZ=baseZ+.6,face){
 if(!Number.isInteger(numProp)||numProp<3||p.length%numProp)throw Error('Invalid drawing mesh stride')
 // Dense relief meshes can exceed the argument limit of Math.min(...v).
 // Collect their extents while reading XYZ, without copying other properties.
 const v=[],bounds=[[Infinity,-Infinity],[Infinity,-Infinity],[Infinity,-Infinity]]
 for(let i=0;i<p.length;i+=numProp){
  v.push([p[i],p[i+1],p[i+2]])
  for(let k=0;k<3;k++){
   bounds[k][0]=Math.min(bounds[k][0],p[i+k])
   bounds[k][1]=Math.max(bounds[k][1],p[i+k])
  }
 }
 const zMax=bounds[2][1],section=[],planes=new Map()
 const cut=(bounds[1][0]+bounds[1][1])/2
 for(let i=0;i<idx.length;i+=3){
  const a=v[idx[i]],b=v[idx[i+1]],c=v[idx[i+2]]
  // Level patches of a sculpted roof are neither a boundary nor visible
  // from below. Keep only downward horizontal facets on those parts.
  const flat=b[2]===a[2]&&c[2]===a[2]&&(!face||(b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0]))
  if(!flat&&(a[1]>cut)===(b[1]>cut)&&(a[1]>cut)===(c[1]>cut))continue
  const hits=[]
  for(let j=0;j<3;j++){
   const u=idx[i+j],w=idx[i+(j+1)%3],a=v[u],b=v[w]
   if(flat){
    const id=Math.min(u,w)+':'+Math.max(u,w)
    if(!planes.delete(id))planes.set(id,[a,b])
   }
   if((a[1]>cut)!==(b[1]>cut)){
    const r=(cut-a[1])/(b[1]-a[1])
    hits.push([a[0]+r*(b[0]-a[0]),a[2]+r*(b[2]-a[2])])
   }
  }
  if(hits.length===2&&hits.some(([x,z])=>x!==hits[0][0]||z!==hits[0][1]))section.push(hits)
 }
 const top=[],base=[],inside=[],visible=[],marks=[]
 for(const edge of planes.values()){
  const z=edge[0][2]
  if(Math.abs(z-markZ)<.0001)marks.push(edge.map(a=>a.slice(0,2)))
  if(z>baseZ&&z<baseZ+bottom&&z!==zMax)visible.push(edge.map(a=>a.slice(0,2)))
  ;(!face&&z===zMax?top:Math.abs(z-baseZ)<.0001?base:inside).push(edge.map(a=>a.slice(0,2)))
 }
 if(face){
  const rim=face.rim.map(i=>face.points[i].slice(0,2))
  rim.forEach((a,i)=>top.push([a,rim[(i+1)%rim.length]]))
 }
 const vertices=section.flat()
 const sectionBounds=[0,1].map(k=>span(vertices.map(p=>p[k])))
 return {marks,visible,bounds,section,sectionBounds,top,base,inside,cut}
}

// Three height contours on the part sheet, separate from the DXF outlines.
// Intersections use the same straight triangle edges as the STL section.
function reliefContours({points,triangles,low,high},rotate){
 const segments=[]
 if(high-low<.01)return segments
 for(const t of [.25,.5,.75]){
  const z=low+t*(high-low)
  for(const tri of triangles){
   const hits=[]
   for(let i=0;i<3;i++){
    const a=points[tri[i]],b=points[tri[(i+1)%3]]
    if((a[2]>z)===(b[2]>z))continue
    const f=(z-a[2])/(b[2]-a[2])
    hits.push(rotate([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1]),z]))
   }
   if(hits.length===2)segments.push(hits)
  }
 }
 return segments
}

const length=(d,v)=>d.inch?paperInches(d,v,d.fitDimension):d.fitDimension&&uKey(d)?+v.toFixed(5):fmt(v)
const stockSize=(v,d)=>sawInches(d)?paperInches(d,v,true)+' in':stockLabel(v,d.inch)
const unit=d=>d.inch?'in':'mm'
function dimension(d,a,b,y,label){
 const m=(a+b)/2
 return path(`M${a} ${y-6}v12m0 -6H${b}m0 -6v12M${a-3} ${y+3}l6 -6M${b-3} ${y+3}l6 -6`,'#a54328',1)+text(m,y-6,length(d,label),13,'middle')
}
function panel(d,title,x,y,bounds,layers,section=false,target=''){
 const [[l,r],[b,t]]=bounds,w=r-l,h=t-b
 const scale=Math.min(294/w,(section?126:214)/h),a=w*scale/2,c=h*scale/2
 const project=([u,v])=>[fmt((u-(r+l)/2)*scale),fmt(((b+t)/2-v)*scale)]
 const points=layers.flatMap(([edges])=>edges.flat().map(project))
 const guides=[]
 for(const x of [-a,a]){
  const bottom=Math.max(...points.filter(p=>Math.abs(p[0]-x)<.02).map(p=>p[1]),-c)
  guides.push([[x,bottom+3],[x,c+24]])
 }
 for(const y of [-c,c]){
  const right=Math.max(...points.filter(p=>Math.abs(p[1]-y)<.02).map(p=>p[0]),-a)
  guides.push([[right+3,y],[a+24,y]])
 }
 return text(x-188,y-(section?110:157),title,13)+`<g transform="translate(${x} ${y})">`+
 layers.map(([edges,color,width])=>path(lines(edges.map(pair=>pair.map(project))),color,width)).join('')+
 `<g transform="translate(${project([0,0]).join(' ')})">${target}</g>`+
 path(lines(guides),'#ac482d',.65)+dimension(d,-a,a,c+25,w)+`<g transform="rotate(-90)">`+dimension(d,-c,c,a+25,h)+'</g></g>'
}

export function profileDXF(outer,{top,base,marks=[],label}){
 const data=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 data.push(0,'LWPOLYLINE',100,'AcDbEntity',8,'STOCK',100,'AcDbPolyline',90,outer.length,70,1)
 for(const [x,y] of outer)data.push(10,x,20,y)
 if(label)data.push(0,'TEXT',100,'AcDbEntity',8,'LABEL',100,'AcDbText',10,0,20,-4,40,2,1,label,100,'AcDbText')
 for(const [layer,edges] of [['FACE',top],['BASE',base],['MARK',marks]]){
  for(const [[x,y],[u,v]] of edges)data.push(0,'LINE',100,'AcDbEntity',8,layer,100,'AcDbLine',10,x,20,y,11,u,21,v)
 }
 return [...data,0,'ENDSEC',0,'EOF',''].join('\r\n')
}

function copyStrip(copies,numbers){
 const width=Math.min(124,895/copies.length)
 const tiles=copies.map(({id,angle},i)=>{
  const x=52+i*width
  const turn=angle===0?'UP':Math.abs(angle)+'°'+(Math.abs(angle)===180?'':angle>0?' CW':' CCW')
  return `<rect x="${x}" y="623" width="${width-6}" height="38" rx="4" fill="#e2f0ef"/>
   <g fill="#15565a">${text(x+10,640,'#'+id+' / '+(numbers?'ID':'POS'),12)}
   ${numbers?text(x+10,654,turn,10)+'<g transform="translate('+(x+94)+' 642) rotate('+angle+')">'+text(0,4,id,13,'middle')+path('M-4 8H4','#15565a',1.5)+'</g>':''}</g>`
 }).join('')
 return text(52,615,numbers?'ONE ID PER COPY   /   HOLD AS IN VIEW 02   /   ROTATE ONLY THE MARK':'PLACEMENT IDS   /   NO ENGRAVING',13)+tiles+
  text(52,678,numbers?'Center the ID on the target. The short bar marks its bottom.':'Match each copy to the underside map. The IDs identify placement only.',13)
}

// Put a longest edge at the bottom of the underside view. Use a rigid
// rotation of the mesh, never rebuild the part or rotate the STL or DXF.
export function sheetFrame(t){
 const edges=t.points.map(([x,y],i)=>{
  const [u,v]=t.points[(i+1)%t.n]
  return {length:Math.hypot(u-x,v-y),angle:Math.atan2(v-y,x-u)}
 })
 const longest=Math.max(...edges.map(e=>e.length))
 const {angle}=edges.filter(e=>longest-e.length<1e-6).sort((a,b)=>Math.abs(a.angle)-Math.abs(b.angle))[0]
 const c=Math.cos(angle),s=Math.sin(angle)
 return {degrees:angle*180/Math.PI,rotate:([x,y])=>[c*x-s*y,s*x+c*y]}
}
export const markAngle=(frame,angle)=>Math.round((((frame.degrees-angle+540)%360)-180)*100)/100

export function drawing(name,mesh,outer,qty,d={},t,copies){
 if(t?.face?.bevel)d={...d,bevel_width:t.face.bevel.width,bevel_height:t.face.bevel.height,bevel_enabled:!!t.face.bevel.width}
 if(!t)d={...d,fitDimension:true}
 else if(t.jointDepth)d={...d,jointDepth:t.jointDepth}
 const cap=capSize(d),style=lid(d),faceJoints=[]
 const precise=v=>d.method==='panel'?stockSize(v,d):length(d,v)
 const original=mesh,stock=outer,frame=t&&sheetFrame(t)
 if(t){
  outer=outer.map(frame.rotate)
  const p=new Float64Array(mesh.vertProperties)
  for(let i=0;i<p.length;i+=mesh.numProp)p.set(frame.rotate([p[i],p[i+1]]),i)
  mesh={vertProperties:p,numProp:mesh.numProp,triVerts:mesh.triVerts}
  copies=copies?.map(copy=>({...copy,angle:markAngle(frame,copy.angle)}))
 }
 const face=t?.face
 const data=views(mesh,0,.6,face),{bounds,base,section}=data
 const top=face?data.top.map(pair=>pair.map(frame.rotate)):data.top
 const contours=face?reliefContours(face,frame.rotate):[]
 const id=t&&d.numbers&&isCNC(d)&&t.engraving
 const idNote=id?'ID   '+id.angle+'° V / '+stockSize(id.depth,d)+' deep':
  (face?'Rim ID   ':'ID recess   ')+(t?.printMark===null?'none / see plate map':d.numbers?(d.method==='panel'?stockSize(.6,d):length(d,.6))+' deep':'none')
 const seams=[]
 if(t&&d.method==='panel'){
  const inner=panels(t,d.thickness,d.plate).map(s=>frame.rotate(s.inner))
  // A joint only crosses material. Leave the hollow center of A-A clear.
  const crossings=p=>p.flatMap(([x,y],i)=>{
   const [u,v]=p[(i+1)%p.length]
   return (y>data.cut)!==(v>data.cut)?[x+(u-x)*(data.cut-y)/(v-y)]:[]
  })
  const xs=[...crossings(outer),...crossings(inner)].sort((a,b)=>a-b)
  if(style==='inset')inner.forEach((p,i)=>faceJoints.push([p,inner[(i+1)%inner.length]],[p,outer[i]]))
  for(let i=1;i<xs.length;i+=2){
   const a=xs[i-1],b=xs[i],inside=i===1?b:a,outside=i===1?a:b
   if(!openBack(d))seams.push([[a,bottom],[b,bottom]])
   if(xs.length===4||style==='overlay')seams.push([[inside,t.h-cap],[style==='inset'?inside:outside,style==='overlay'?t.h-cap:t.h]])
  }
 }
 const inside=d.method==='panel'&&!openBack(d)?data.visible:data.inside
 if(t&&openBack(d)){
  // Show the exposed portions of each block-to-wall bond on the open rim.
  for(const {corners} of (uKey(d)?[]:supports(t,d.thickness))){
   for(const line of bondLines(corners,d.thickness,straight(d)))inside.push(line.map(frame.rotate))
  }
  panels(t,d.thickness,false).forEach((wall,i)=>inside.push([outer[i],frame.rotate(wall.inner)]))
 }
 const ring=outer.map((a,i)=>[a,outer[(i+1)%outer.length]])
 const ink='#233648',red='#ac482d',grey='#8a9ca8'
 const mirror=edges=>edges.map(pair=>pair.map(([x,y])=>[x,-y]))
 const back=[bounds[0],[-bounds[1][1],-bounds[1][0]]]
 const size=bounds.map(([a,b])=>length(d,b-a)).join(' x ')
 const notes=t?[
  'Envelope   '+size+ ' '+unit(d),
  'Face   '+length(d,2.4)+' before marking',
  'Bevel   '+(d.bevel_enabled&&d.bevel_width?length(d,d.bevel_width)+' nominal x '+length(d,d.bevel_height)+' high':'none'),
  'Key seats   '+(t.joints||t.sides).length+' / '+(d.method==='panel'?stockSize(keyDepth(d),d):length(d,keyDepth(d)))+' deep / '+(d.method==='panel'?stockSize(.1,d):length(d,deepPrint(d)?.05:.1))+' offset',
  idNote
 ]:['Envelope   '+size+ ' '+unit(d),'Straight extrusion   '+length(d,bounds[2][1])+' thick','Waist   '+length(d,2*Math.abs(outer.find(([x],i)=>x<0&&outer[(i+1)%outer.length][0]>0)[1]))+' wide','Plan fillets   R'+length(d,1.8*keyScale(d))+' nominal','Check fit before making the batch']
 let detail=''
 if(!t&&deepPrint(d))notes.splice(2,2,'Snug profile / +'+stockSize(.05,d)+' per side','Socket clearance / '+stockSize(.05,d)+' per side')
 if(!t&&straight(d))notes.splice(1,4,'Strip   '+[16,8,6].map(v=>length(d,v)).join(' x '),'Seat   '+length(d,8.1)+' x '+length(d,8.2),'Depth   '+length(d,keyDepth(d))+(d.sheetMode==='cnc'?' / key R'+length(d,1.8):' / square ends'),'Glue required / test fit')
 if(t&&d.bevel_enabled&&d.bevel_width){
  const [min,max]=span(bevelWidths(d,t))
  const exact={...d,fitDimension:true}
  const scale=Math.min(64/min,58/d.bevel_height)
  const x=867-min*scale,y=545+d.bevel_height*scale
  const varies=max-min>1e-6
  detail=text(782,482,varies?'BEVEL / NARROWEST':'BEVEL / ENLARGED',13)+
   (varies?text(762,649,'Width '+length(exact,min)+' to '+length(exact,max)+ ' '+unit(d),12):'')+
   path('M766 545H'+x+'L867 '+y+'V633',ink,1.6)+
   path('M'+x+' 542V514M867 '+(y-3)+'V514M870 545H911M870 '+y+'H911',red,.7)+
   dimension(exact,x,867,520,min)+
   '<g transform="translate(908 0) rotate(-90)">'+dimension(exact,-y,-545,0,d.bevel_height)+'</g>'
  notes.splice(1,4,'Face   '+length(d,2.4)+' before recess',idNote,'Key seats   '+(t.joints||t.sides).length,'Pocket depth   '+precise(keyDepth(d)),'Fit offset   '+precise(deepPrint(d)?.05:.1))
 }
 if(t&&d.method==='panel'&&!detail)notes[2]='Top joint   '+style+(style==='miter'?' / 45 deg':'')
 if(t&&(d.method==='cnc'||d.method==='panel')){
  notes[1]=openBack(d)?'Open back / cap '+stockSize(cap,d):d.method==='cnc'?'Solid stock':'Base '+stockSize(bottom,d)+' / cap '+stockSize(cap,d)

 }
 if(uKey(d)){
  const f=fork(d)
  if(!t&&d.flatProfile)notes.splice(1,4,'Stock   '+precise(f.keyStock),'Length   '+precise(f.width),'Height   '+precise(f.web),'Center across both walls. Glue flush.')
  else if(!t)notes.splice(1,4,'Opening   '+length(d,f.gap)+' wide','Prongs   '+length(d,f.leg)+' wide x '+length(d,f.prong)+' high','Bridge   '+length(d,f.web)+' high','Stock   '+length(d,f.keyStock)+' thick')
  else notes.splice(2,notes.length-2,'Rim slots   '+t.sides.length,'Through wall / '+stockSize(f.slot,d)+' wide','Depth from rim   '+stockSize(f.depth,d),idNote)
 }
 if(t&&!t.sides.length){
  notes.splice(2,notes.length-2,detail?'Bevel   see enlarged detail':d.method==='panel'?'Top joint   '+style:'Bevel   none',
   'No connections on this tile',idNote)
 }
 if(t?.tabs&&t.sides.length){
  const i=notes.findIndex(line=>line.startsWith('Key seats'))
  const sockets=t.sides.length-t.tabs.length
  const counts=t.tabs.length+' tab'+(t.tabs.length===1?'':'s')+' / '+sockets+' socket'+(sockets===1?'':'s')
  const range=(tab,fn=v=>v)=>{
   const sizes=(t.seamDepths??t.sides.map(()=>keyDepth(d))).filter((_,k)=>t.tabs.includes(t.sides[k])===tab).map(fn)
   const [lo,hi]=span(sizes)
   return precise(lo)+(hi>lo?'–'+precise(hi):'')
  }
  notes[i]=detail?counts:counts+(sockets?' / depth '+range(false):' / root '+range(true,tabRoot))
  if(detail){
   notes[i+1]=sockets?'Pocket depth   '+range(false):'Tab reach   '+precise(tabSpec.reach)
   notes[i+2]=t.tabs.length?(t.face?'Tab height   ':'Ramped root   ')+range(true,tabRoot):'Side clearance   '+precise(tabSpec.clearance)
  }
 }
 if(face)notes[1]='Height   '+length(d,face.low)+' to '+length(d,face.high)
 const batch=!!copies
 const target=batch&&d.numbers?`<circle r="9" fill="#fff" stroke="#ac482d" stroke-dasharray="2 2"/>${text(0,3,'ID',10,'middle')}`:''
 const lower=batch? -54:0
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="${ink}">
 <rect width="1000" height="707" fill="white"/><rect x="20" y="20" width="960" height="667" stroke="${ink}" fill="none"/>
 <rect x="20" y="20" width="9" height="51" fill="${red}"/>
 ${text(43,53,methods[d.method||'print']+' / '+name.toUpperCase(),21)}
 ${text(958,51,'QTY '+qty+'    /    '+unit(d).toUpperCase()+'    /    DO NOT SCALE',14,'end')}
 ${path('M20 71H980M20 '+(423+lower/2)+'H980M20 '+(652+lower)+'H980M500 71V'+(652+lower),grey,1)}
 <g transform="translate(0 ${lower/5})">
 ${panel(d,face?'01   RELIEF   /   RED LINE MARKS CUT A-A':'01   FACE   /   RED LINE MARKS CUT A-A',254,254,bounds,[...(t?.tabs?.length?[[base.filter(pair=>pair.some(([x,y])=>outer.some(([a,b],i)=>{const [u,v]=outer[(i+1)%outer.length];return (x-a)*(v-b)-(y-b)*(u-a)>.0001}))),grey,.85]]:[]),[ring,ink,1],[faceJoints,'#007e86',1.4],...(face?[[contours,'#64899b',.75]]:[]),[top,detail?'#007e86':ink,detail?.65:1.5],[[data.sectionBounds[0].map(x=>[x,data.cut])],red,.95]])}
 ${panel(d,'02   UNDERSIDE   /   FLIPPED ABOUT X',730,254,back,[[mirror(inside),grey,1],[mirror(base),ink,1.6]],false,target)}
 </g>
 <g transform="translate(250 ${423+lower/2}) scale(${batch?.87:1}) translate(-250 -423)">
 ${panel(d,face?'03   SECTION A-A   /   SIZE AT CUT':seams.length?'03   SECTION A-A   /   TEAL = JOINTS':'03   SECTION A-A   /   WIDTH AT CUT',254,553,data.sectionBounds,[[section,ink,1.6],...(seams.length?[[seams,'#007e86',1.6]]:[])],true)}
 </g>
 <g transform="translate(743 ${423+lower/2}) scale(${batch?.87:1}) translate(-743 -423)">
 ${text(539,447,'04   PART DATA',13)}
 ${detail}
 ${notes.map((s,i)=>text(532,483+i*29,s,Math.min(14,(detail?375:680)/s.length))).join('')}
 </g>
 ${batch?copyStrip(copies,d.numbers):text(39,674,face?'RELIEF    /    Heights from the rim. Blue contours divide the height range into quarters. Use the STL for the surface.':t&&d.method==='panel'?'Example assembly for tile '+(t.i+1)+'. Use the panel schedule or cut list for each tile, including wall heights and joints.':t?.tabs?'BUILT-IN TABS    /    Envelope includes tabs. Assemble upright in guide order. Test the fit before printing the set.':'REFERENCE ONLY    /    Verify tolerances, tool access and internal corner radii before machining.',13)}
 </svg>`
 return {svg,dxf:profileDXF(stock,t?views(original,0,.6,face):data)}
}

// For convex footprints, depth order is constant over their shared screen X range.
// Compare at the midpoint of that range, then paint distant tiles first.
export function backToFront(tiles){
 // The first hit can be the shared seam on both tiles. Compare points
 // strictly inside each footprint, independent of its first vertex.
 const depth=(p,x)=>{
  let near=-Infinity,far=Infinity
  for(let i=0;i<p.length;i++){
   const [a,b]=p[i],[c,d]=p[(i+1)%p.length]
   if(a===c||x<Math.min(a,c)||x>Math.max(a,c))continue
   const y=b+(d-b)*(x-a)/(c-a)
   near=Math.max(near,y);far=Math.min(far,y)
  }
  return (near+far)/2
 }
 const before=tiles.map(()=>[])
 tiles.forEach(({range:[l,r],base},i)=>{
  for(let j=0;j<i;j++){
   const {range:[a,b],base:other}=tiles[j]
   const left=Math.max(a,l),right=Math.min(b,r)
   if(right-left<1e-6)continue
   const x=(left+right)/2
   if(depth(base,x)>depth(other,x))before[i].push(j)
   else before[j].push(i)
  }
 })
 const seen=new Set(),ordered=[]
 function visit(i){
  if(seen.has(i))return
  seen.add(i);before[i].forEach(visit);ordered.push(tiles[i])
 }
 tiles.forEach((_,i)=>visit(i))
 return ordered
}

// Share the isometric silhouette between the build guide and drawing set.
// A peak can project above the far rim. Trace the upper envelope of the
// actual triangles instead of outlining just the rim or printing the mesh.
export function reliefIso(d,t,fit,colors,ink,w){
 const {vertices,indices}=reliefBody(t,d,false)
 const project=([u,v,z])=>fit([(t.x+u+t.y+v)*Math.sqrt(3)/2,(t.x+u-t.y-v)/2-z]).map(fmt)
 const points=vertices.map(project)
 const rim=t.face.rim,steps=rim.length/t.n
 const bottom=points.slice(-rim.length)
 const bevel=vertices.length>t.face.points.length+rim.length
 const lip=bevel?points.slice(t.face.points.length,-rim.length):rim.map(i=>points[i])
 const xs=[...new Set(points.map(p=>p[0]))].sort((a,b)=>a-b)
 const slots=new Map(xs.map((x,i)=>[x,i])),upper=xs.map(x=>[x,Infinity])
 for(const [x,y] of points){
  const p=upper[slots.get(x)]
  p[1]=Math.min(y,p[1])
 }
 // Each nonvertical edge occurs once from left to right on a closed mesh.
 // Base vertices need no extra edges because their matching lip is higher.
 let folded=false
 for(const tri of indices){
  const [a,b,c]=tri.map(i=>points[i])
  if(tri[0]<t.face.points.length&&tri[1]<t.face.points.length&&tri[2]<t.face.points.length&&
   (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])>.01)folded=true
  for(let k=0;k<3;k++){
   const [x,y]=points[tri[k]],[u,v]=points[tri[(k+1)%3]]
   if(x>=u)continue
   const end=slots.get(u)
   for(let i=slots.get(x);i<=end;i++){
    const h=y+(v-y)*(xs[i]-x)/(u-x)
    if(h<upper[i][1])upper[i][1]=h
   }
  }
 }
 const poly=(p,fill)=>`<polygon points="${p.join(' ')}" fill="${fill}" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round"/>`
 const front=[],walls=[]
 for(let i=0;i<rim.length;i+=steps){
  const j=(i+steps)%rim.length,a=bottom[i],b=bottom[j]
  if(b[0]<=a[0])continue
  const edge=lip.slice(i,i+steps).concat([lip[j]])
  front.push(a,b)
  walls.push(poly([a,b,...edge.reverse()],colors[b[1]>a[1]?1:2]))
 }
 const profile=[]
 for(const p of upper){
  const a=profile.at(-2),b=profile.at(-1)
  if(a&&Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))<.015*(p[0]-a[0]))profile.pop()
  profile.push(p)
 }
 let out=poly([...profile,...front.sort((a,b)=>b[0]-a[0])],colors[0])
 // Omit interior lines on small or self-occluding faces.
 if(!folded&&xs.at(-1)-xs[0]>45&&t.face.high-t.face.low>.1){
  const segments=reliefContours(t.face,project)
  out+=path(lines(segments),colors[3],.55)
  if(bevel)out+=path(lines(rim.map((j,i)=>[points[j],points[rim[(i+1)%rim.length]]])),colors[3],.6)
 }
 return out+walls.join('')
}

export function assembly(d,parts,keys,bodies){
 const style=lid(d),cap=capSize(d)
 const tiles=parts.map(t=>{
  const plan=t.points.map(([x,y])=>[t.x+x,-t.y-y])
  const base=plan.map(([x,y])=>[(x-y)*Math.sqrt(3)/2,(x+y)/2])
  const roof=base.map(([x,y])=>[x,y-t.h])
  return {t,plan,base,roof,range:span(base.map(p=>p[0]))}
 })
 function fit(points,cx,cy,w,h){
  const [l,r]=span(points.map(p=>p[0])),[b,u]=span(points.map(p=>p[1]))
  const s=Math.min(w/(r-l),h/(u-b))
  const project=([x,y])=>[+(cx+(x-(l+r)/2)*s).toFixed(5),+(cy+(y-(b+u)/2)*s).toFixed(5)]
  return {project,s,width:r-l,depth:u-b}
 }
 const points=tiles.flatMap(t=>t.plan)
 const {project,s,width,depth}=fit(points,266,348,408,427)
 const iso=fit(tiles.flatMap(t=>[...t.base,...t.roof]),746,291,413,326).project
 const height=Math.max(...parts.map(t=>t.h))
 const polygon=(p,fn,fill,w)=>`<polygon points="${p.map(fn).join(' ')}" fill="${fill}" stroke="#233648" stroke-linejoin="round" stroke-width="${w}"/>`
 const plan=tiles.map(({plan,t})=>{
  const [x,y]=project([t.x,-t.y])
  const size=Math.min(17,s*t.flat/(1.6+String(t.i+1).length*.72))
  return polygon(plan,project,'#f5f8fa',1)+text(x,y+size*.33,t.i+1,size,'middle')
 }).join('')
 const image=backToFront(tiles).map(({base,roof,t})=>{
  if(t.face)return `<g data-tile="${t.i+1}">`+reliefIso(d,t,iso,['#edf4f4','#afc5cc','#71909e','#79969d'],'#233648',parts.length>55?.4:.7)+'</g>'
  const bevel=style==='overlay'&&d.bevel_enabled&&d.bevel_width?d.bevel_height:0
  const face=bevel?roof.map(([x,y],i)=>{
   const [a,b]=t.points[i],k=Math.sqrt(3)*d.bevel_width/t.flat
   return [x-(a+b)*k,y-(a-b)*d.bevel_width/t.flat]
  }):roof
  let walls=''
  const winding=Math.sign(base.reduce((sum,[x,y],i)=>{
   const [u,v]=base[(i+1)%base.length]
   return sum+x*v-y*u
  },0))
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length
   const dx=base[j][0]-base[i][0]
   const edge=z=>[i,j].map(k=>[base[k][0],base[k][1]-z])
   if(dx*winding < -1e-7){
    const fill=(base[j][1]-base[i][1])*dx>0?'#afc5cc':'#71909e'
    const levels=d.method==='panel'?[0,...(openBack(d)?[]:[bottom]),...(style==='overlay'?[t.h-cap]:[]),t.h-bevel]:[0,t.h-bevel]
    for(let k=1;k<levels.length;k++){
     walls+=polygon([...edge(levels[k-1]),...edge(levels[k]).reverse()],iso,d.method==='panel'&&style==='overlay'&&k===levels.length-1?'#d4e3e6':fill,.7)
    }
   }
   // A shallow bevel can face the viewer even when its vertical wall is hidden.
   if(bevel){
    const [a,b]=edge(t.h-bevel),c=face[j]
    if(winding*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))>1e-7)
     walls+=polygon([a,b,c,face[i]],iso,'#e2eded',.55)
   }
  }
  let rim=''
  if(style==='inset'){
   const ring=wallSet(t,d).map(({inner:[u,v]})=>iso([(t.x+u+t.y+v)*Math.sqrt(3)/2,(t.x+u-t.y-v)/2-t.h]))
   rim=path(lines(ring.flatMap((p,i)=>[[p,ring[(i+1)%ring.length]],[p,iso(roof[i])]])),'#233648',.65)
  }
  return `<g data-tile="${t.i+1}">`+walls+polygon(face,iso,'#edf4f4',.9)+rim+'</g>'
 }).join('')
 const x=width*s/2,y=depth*s/2
 const relative=points.map(project).map(([u,v])=>[u-266,v-348])
 const extension=[]
 for(const side of [-1,1]){
  const bottom=Math.max(...relative.filter(p=>Math.abs(p[0]-side*x)<.01).map(p=>p[1]))
  const right=Math.max(...relative.filter(p=>Math.abs(p[1]-side*y)<.01).map(p=>p[0]))
  extension.push([[side*x,bottom+3],[side*x,y+34]],[[right+3,side*y],[x+34,side*y]])
 }
 const count=(n,one,many=one+'S')=>n+' '+(n===1?one:many)
 const summary=[count(parts.length,'TILE'),d.method==='panel'?count(bodies??parts.length,'OUTLINE'):count(bodies??parts.length,'BODY TYPE'),count(keys,parts[0]?.tabs?'TAB':'KEY')].join(' / ')
 const name=Array.from(String(d.name||'Untitled').replace(/[\x00-\x1f]/g,' ')).slice(0,36).join('').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">
 <rect width="1000" height="707" fill="white"/><rect x="20" y="20" width="960" height="667" stroke="#233648" fill="none"/>
 <rect x="20" y="20" width="9" height="51" fill="#ac482d"/>
 ${text(43,53,methods[d.method||'print']+' / ASSEMBLY',21)}
 ${text(958,51,'GENERAL ARRANGEMENT    /    '+unit(d).toUpperCase()+'    /    DO NOT SCALE',13,'end')}
 ${path('M20 71H980M20 641H980M532 71V641M532 475H980','#8a9ca8',1)}
 ${text(45,102,'01   PLAN   /   FINISHED FACE UP',14)}
 ${text(555,102,d.method==='panel'?'02   ISOMETRIC   /   PANEL JOINTS':parts.some(t=>t.face)?'02   ISOMETRIC   /   IMAGE RELIEF':'02   ISOMETRIC   /   SIMPLIFIED',14)}
 ${plan}
 <g transform="translate(266 348)">
 ${path(lines(extension),'#ac482d',.65)}
 ${dimension(d,-x,x,y+29,width)}
 <g transform="rotate(-90)">${dimension(d,-y,y,x+29,depth)}</g></g>
 ${image}
 ${text(555,504,name,Math.min(17,650/Math.max(1,name.length)))}
 ${['WIDTH','DEPTH','HEIGHT'].map((label,i)=>text(555+i*118,539,label,13)).join('')}
 ${[width,depth,height].map((n,i)=>text(555+i*118,566,length(d,n),Math.min(20,180/String(length(d,n)).length))).join('')}
 ${d.method==='panel'?text(555,639,sawInches(d)?'~ nearest 1/16 in. Use full-size patterns for fit.':'See the full-size templates for fit.',13):''}
 ${text(555,612,summary,14)}
 ${text(42,669,d.method==='panel'?'Side miters / '+stockSize(cap,d)+' '+style+' cap / '+(openBack(d)?'open rim':stockSize(bottom,d)+' base')+' / '+(!keys?'No connections':uKey(d)?'Keys from below':straight(d)?'glued straight keys':'butterfly keys')+' / See panel sheets.':!keys?'No connections. Use the underside map for orientation.':parts[0]?.tabs?'Built-in tabs. Install upright in the order shown in the Build guide.':parts[0]?.face?'One sheet per relief tile. Use the plate map for identification and the STL for the surface.':'Matching bodies share a sheet. Use one of each tile. Use the underside map when fitting keys.',13)}
 </svg>`
}

// Elevation looking squarely at the longest side, with all visible corner joints.
function elevation(t,d,sides){
 const y=149+sides.length*rowPitch(sides),space=487-y
 if(space<75)return ''
 const positions=uKey(d)?seatLocations(t,d.thickness):[]
 const i=positions[0]?.side??sides.indexOf(sides.reduce((a,b)=>b.length>a.length?b:a))
 const [a,b]=t.points[i],[c,e]=t.points[(i+1)%t.n]
 const x=t.points.map(([u,v])=>((u-a)*(c-a)+(v-b)*(e-b))/sides[i].length)
 const [l,r]=span(x),s=Math.min(225/(r-l),space/t.h)
 const X=u=>fmt(565+(u-(l+r)/2)*s),Y=z=>fmt(y+space/2+(t.h/2-z)*s)
 const open=openBack(d),z0=open?0:bottom,z1=lid(d)==='overlay'?t.h-capSize(d):t.h
 const k=d.bevel_enabled?2*d.bevel_width/t.flat:0
 const shoulder=t.h-(k?d.bevel_height:0),origin=-(a*(c-a)+b*(e-b))/sides[i].length
 const L=X(l),R=X(r),P=Y(z1)
 const joint=(z,label)=>path('M'+L+' '+Y(z)+'H698','#007e86',1.3)+text(708,Y(z)+4,label,12)
 const rim=[[L,Y(0)]]
 for(const p of positions){
  const j=p.side
  if(x[(j+1)%x.length]<=x[j]+1e-6)continue
  const f=fork(d),scale=(x[(j+1)%x.length]-x[j])/sides[j].length
  const [a,b]=[-1,1].map(sign=>X(x[j]+(p.offset+sign*f.slot/2)*scale))
  rim.push([a,Y(0)],[a,Y(f.depth)],[b,Y(f.depth)],[b,Y(0)])
 }
 rim.push([R,Y(0)])
 // Preserve the direction of each vertical slot edge, even across side zero.
 const ordered=[rim[0],...Array.from({length:(rim.length-2)/4},(_,i)=>rim.slice(1+i*4,5+i*4)).sort((a,b)=>a[0][0]-b[0][0]).flat(),rim.at(-1)]
 return path('M'+ordered.join('L'))+path(lines([...[l,r].map(u=>[[X(u),Y(0)],[X(u),Y(shoulder)]])]))+
  path('M'+L+' '+Y(shoulder)+'L'+X(l+k*(origin-l))+' '+Y(t.h)+'H'+X(r+k*(origin-r))+'L'+R+' '+Y(shoulder))+
  (k?path('M'+L+' '+Y(shoulder)+'H'+R):'')+
  path(lines(x.flatMap((u,j)=>x[(j+1)%x.length]>u+1e-6&&u>l+1e-6?[[[X(u),Y(z0)],[X(u),P]]]:[])),'#007e86',1.5)+
  (lid(d)==='overlay'?joint(z1,'Cap joint / '+stockSize(capSize(d),d)+' below top'):text(708,y+23,lid(d)==='miter'?'45 deg top miter':'Inset flush to rim',12))+
  text(708,y-10,'Elevation / side '+(i+1)+' facing you',12)+
  (open?'':joint(bottom,'Base joint / '+stockSize(bottom,d)+' above rim'))
}

const rowPitch=sides=>Math.min(26,Math.floor(230/sides.length))
export function keySchedules(d){
 const pages=[],per=40,cols=[0,64,147,250,359]
 for(let first=0;first<d.plan.length;first+=per){
  const rows=d.plan.slice(first,first+per).map(({id,i,j,a,b,flat,bridge},k)=>{
   const x=k<20?38:510,y=155+(k%20)*23
   return path('M'+x+' '+(y+6)+'H'+(x+450),'#ccd9de',.7)+
    [id,flat?'FLAT':'U',panelID(i+1,a.side+1),panelID(j+1,b.side+1),bridge?'ONLY LINK':'']
     .map((v,c)=>text(x+cols[c],y,v,13)).join('')
  }).join('')
  pages.push(`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">
   <rect width="1000" height="707" fill="white"/>
   ${text(38,48,'KEY PLACEMENT   /   UNDERSIDE',22)+text(960,48,'PAGE '+(pages.length+1)+' / '+Math.ceil(d.plan.length/per),14,'end')}
   ${text(38,82,'Match each pair of labeled walls. All slots share one setup. Dry fit before gluing.',15)}
   ${[38,510].map(x=>['KEY','TYPE','WALL A','WALL B','CHECK'].map((v,i)=>text(x+cols[i],120,v,14)).join('')).join('')}
   ${rows}
   ${text(38,639,'ONLY LINK   Removing this seam separates two groups. Support both sides independently.',15)}
   ${text(38,666,'Glue keys flush at the rim. Keys align the tiles and have no load rating.',14)}
  </svg>`)
 }
 return pages
}
export function forkSheet(d,count){
 d={...d,fitDimension:true}
 const stock=stockSize(fork(d).keyStock,d)
 const f=fork(d),s=Math.min(330/f.width,236/f.height),w=f.w*s,g=f.gap*s/2,a=f.width*s/2
 const outline=(x,y)=>path('M'+samplePath(keyProfile(f)).map(([u,v])=>[x+s*u,y-s*v]).join('L')+'L'+[x-a,y],'#007e86',2)
 const wall=(x,y,height)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+height+'" fill="#e1e9ed" stroke="#233648"/>'
 return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">
 <rect width="1000" height="707" fill="white"/>
 ${text(40,52,d.flatProfile?'FLAT KEY   /   GLUE REQUIRED':'U-KEY   /   OPEN BACK',22)+text(950,52,count+(count===1?' KEY':' KEYS')+'   /   '+unit(d).toUpperCase()+'   /   DO NOT SCALE',14,'end')}
 ${path('M40 75H960M500 75V530M40 530H960')}
 ${text(65,110,'01   KEY PROFILE   /   STOCK '+stock,15)+text(545,110,'02   INSTALLED   /   SECTION AT SLOT',15)}
 ${outline(265,440)+dimension(d,265-a,265+a,473,f.width)+(d.flatProfile?'':dimension(d,265-g,265+g,176,f.gap))}
 ${text(265,509,d.flatProfile?'Flat key height '+stockSize(f.web,d):'Prongs '+length(d,f.leg)+' x '+length(d,f.prong)+'   /   Bridge '+length(d,f.web)+' high',13,'middle')}
 ${wall(735-w,157,283-f.depth*s)+wall(735,157,283-f.depth*s)+outline(735,440)}
 ${path('M535 440H935','#ac482d',1)+text(735,466,'RIM   /   KEY FLUSH',14,'middle')}
 ${text(52,565,'1   Make '+count+' of this profile from '+(f.keyStock===f.w?'wall offcuts':'separate '+stock+' stock')+'. Test a pair on scrap first.',15)}
 ${text(52,598,'2   Slot width '+stockSize(f.slot,d)+' through each wall. Center the slots on the same axis.',15)}
 ${text(52,631,d.flatProfile?'3   Center across both walls. Dry fit, then glue flush with the rim.':'3   Hold walls together. Fit one prong inside each tile. Dry fit before gluing.',15)}
 ${text(52,651,'Finished height '+stockSize(f.height,d)+'. '+(cutterNote(d)?'Sheet cutter exceeds the slot width.':'Keep the key stock at full thickness.'),12)}
 ${text(52,680,'Slot '+stockSize(f.slot,d)+' wide x '+stockSize(f.depth,d)+' up from rim. '+(f.clearance?stockSize(f.clearance,d)+' total slot clearance.':'Nominal fit. Test on scrap.')+(f.depth>f.web?' Allow '+stockSize(f.depth-f.web,d)+' above key base.':''),13)}
 </svg>`
}

// A shared shop sheet is a cutting schedule, not a claim that the joined
// boxes are interchangeable. Seat numbers follow the indexed outside edges.
export function capSheet(family,d){
 const t=family[0].tile,walls=wallSet(t,d),style=lid(d),stock=capSize(d)
 const {rotate}=cutFrame(t)
 const inner=walls.map(s=>rotate(s.inner)),outer=style==='inset'?inner:t.points.map(rotate)
 const bevel=style==='overlay'&&d.bevel_enabled?d.bevel_width:0
 const face=bevel?outer.map(p=>p.map(v=>v*(1-2*bevel/t.flat))):outer
 const back=style==='miter'?inner:outer
 const [l,r]=span(outer.map(p=>p[0])),[b,u]=span(outer.map(p=>p[1]))
 const scale=Math.min(335/(r-l),275/(u-b))
 const xy=([x,y])=>[251+(x-(l+r)/2)*scale,280-(y-(b+u)/2)*scale]
 const ring=(p,c)=>path('M'+p.map(xy).join('L')+'L'+xy(p[0]),c,1.6)
 const len=v=>length(d,v)
 const side=p=>Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1])
 const regular=!t.joints,n=t.n
 const flat=p=>side(p)/Math.tan(Math.PI/n)
 const note=(y,v)=>text(42,y,v,Math.min(14,1440/v.length))
 const cut=style==='miter'?'45 deg all around. Keep the outside face long. Match wall tops at 45 deg.':
  style==='inset'?'Square edges. Fit flush inside wall ring. Nominal fit, check your glue allowance.':
  bevel?'Shape the upper edge after cutting the full blank. Keep the lower edge full size.':'Square edges. Seat the full cap on top of the wall ring.'
 const rows=['Stock thickness     '+stockSize(stock,d),
  'Blank X x Y         '+len(r-l)+' x '+len(u-b)]
 if(regular){
  rows.push('Outside edge x '+n+'     '+len(side(outer)),'Corner angle        '+fmt(180-360/n)+' deg')
  if(!(n%2))rows.push('Across flats        '+len(flat(outer)),'Across points       '+len(side(outer)/Math.sin(Math.PI/n)))
  if(back!==outer)rows.push('Back edge           '+len(side(back)),...(n%2?[]:['Back across flats   '+len(flat(back))]))
  if(bevel)rows.push('Bevel width x rise  '+stockSize(bevel,d)+' x '+stockSize(d.bevel_height,d))
 }
 const vertices=regular?'':text(490,190,'POINT',12)+text(565,190,'X',12)+text(673,190,'Y',12)+text(765,190,'FROM LOWER LEFT',12)+
  outer.map(([x,y],i)=>[String(i+1).padStart(2,'0'),length({...d,fitDimension:true},x-l),length({...d,fitDimension:true},y-b)].map((value,col)=>text([490,565,673][col],211+i*Math.min(19,230/n),value,12)).join('')).join('')
 const labels=regular?'':outer.map((p,i)=>{
  const [x,y]=xy(p),a=Math.atan2(y-280,x-251)
  return text(x+18*Math.cos(a),y+18*Math.sin(a)+4,i+1,12,'middle')
 }).join('')
 // Use the same scale on both axes so the bevel slope and shoulder follow the stock.
 const rise=fmt(362+65*d.bevel_height/stock),run=fmt(800-65*bevel/stock)
 const edge=style==='miter'?'M568 362H800L735 427H568':bevel?'M568 362H'+run+'L800 '+rise+'V427H568':'M568 362H800V427H568'
 const gauge=path('M821 362V427M810 362H832M810 427H832M817 366L825 358M817 431L825 423','#a54328',1)+
  text(838,399,stockSize(stock,d),13)
 return '<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">'+
 '<rect width="1000" height="707" fill="white"/>'+text(40,52,'CAP   /   '+(regular?'REGULAR '+n+'-SIDED':'C'+(t.i+1))+'   /   '+style.toUpperCase(),21)+
 text(958,52,'QTY '+family.length+'   /   '+unit(d).toUpperCase()+'   /   DO NOT SCALE',14,'end')+path('M40 72H960M460 72V492M40 492H960')+
 text(42,102,regular?'FACE UP   /   S01 ALONG BOTTOM':'TOP VIEW   /   FINISHED FACE UP',14)+ring(outer,'#233648')+(back!==outer?ring(back,'#007e86'):bevel?ring(face,'#007e86'):'')+labels+
 text(250,468,back!==outer?'Teal = smaller underside':bevel?'Teal = bevel shoulder':'Cut on the outline',13,'middle')+
 rows.map((v,i)=>text(490,110+i*25,v,15)).join('')+vertices+
 (regular?text(490,337,'EDGE SECTION   /   OUTSIDE FACE UP',13)+path(edge,'#007e86',2)+gauge+text(568,461,style==='miter'?'45 deg   /   inset '+stockSize(stock,d)+' per edge':bevel?'Bevel on top only':'Square edge',13):'')+
 note(528,'1   Make '+family.length+' cap'+(family.length===1?'':'s')+' from '+stockSize(stock,d)+' stock. '+(regular?'Match the cap IDs to the tile IDs in the following '+n+'-side cut list.':'Join numbered vertices in order, then close to point 1.'))+
 note(563,'2   '+cut)+note(598,'3   '+(openBack(d)&&d.numbers?t.engraving?
  'Trace the tile ID on face B with a '+t.engraving.angle+'° point, '+stockSize(t.engraving.depth,d)+' deep. Use the ID_CENTER lines.':
  'Recess each tile ID '+stockSize(.6,d)+' deep on the underside before bonding. Align with the underside map.':'Mark each cap inside with its matching tile ID before assembly.'))+
 note(633,'4   Dry fit on the matching walls. Confirm grain direction and ID before bonding.')+
 note(670,'Dimensions are finished sizes. Blank X and Y follow the sheet layout. Allow for kerf outside the part.')+'</svg>'
}

// Reuse the flat pattern geometry and IDs so saw, CNC and paper views
// refer to exactly the same blanks and side operations.
export function wallRuns(walls){
 const runs=new Map()
 for(const g of walls){
  const height=g.outline.at(-1)[1],width=g.outline.at(-2)[0],grain=g.setup[2]
  const key=[height.toFixed(6),width.toFixed(6),grain,g.stock].join('/')
  if(!runs.has(key))runs.set(key,{height,width,grain,total:0,slots:0,patterns:[]})
  const run=runs.get(key)
  run.total+=g.ids.length
  if(g.kind==='Slotted wall')run.slots+=g.ids.length
  run.patterns.push(g.code)
 }
 return [...runs.values()]
}

export function blankSheets(walls,d){
 const runs=wallRuns(walls),pages=[],f=fork(d)
 const total=walls.reduce((n,g)=>n+g.ids.length,0)
 const centered=walls.filter(g=>g.kind==='Slotted wall').every(g=>Math.abs(g.outline[1][0]+g.outline.at(-4)[0]-g.outline.at(-2)[0])<1e-6)
 const same=runs.every(r=>Math.abs(r.width-runs[0].width)<1e-6)
 const slotted=walls.reduce((n,g)=>n+(g.kind==='Slotted wall'?g.ids.length:0),0)
 const slotLine='M'+samplePath(slotProfile(0,f)).map(([x,y])=>[772+40*x/f.slot,649-57*y/f.depth].join(' ')).join('L')
 const sketch=path('M700 548V649H772M812 649H884V548H700','#233648',1.6)+
  path('M792 579V663','#007e86',1.4)+path(slotLine,'#ac482d',2)+
  path('M772 571H812M772 566V580M812 566V580M899 592H911M905 592V649M899 649H911','#ac482d',1.2)+
  text(792,564,stockSize(f.slot,d),12,'middle')+text(915,624,stockSize(f.depth,d),Math.min(11,77/(String(f.depth).length+3)))+
  text(792,680,'BOTTOM EDGE   /   OUTSIDE FACE',11,'middle')
 for(let start=0;start<runs.length;start+=15){
  const rows=runs.slice(start,start+15)
  const headers=['HEIGHT','WIDTH','GRAIN','CUT','PLAIN','SLOT','PATTERNS']
  const table=[headers,...rows.map(r=>[length(d,r.height),length(d,r.width),r.grain,r.total,r.total-r.slots,r.slots,r.patterns.length>4?r.patterns[0]+' to '+r.patterns.at(-1):r.patterns.join(' ')])]
  pages.push('<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">'+
   '<rect width="1000" height="707" fill="white"/>'+text(40,47,'WALL BLANKS   /   SHORTEST FIRST',21)+
   text(960,46,total+' WALLS TOTAL   /   '+unit(d).toUpperCase()+'   /   '+(start/15+1)+' OF '+Math.ceil(runs.length/15),14,'end')+
   path('M40 66H960M40 523H960')+
   text(40,94,d.sheetMode==='cnc'?'1   Check outside dimensions in the nested STEP. CUT is the total of PLAIN and SLOT.':'1   Cut rectangles from '+stockSize(d.thickness,d)+' stock. Measure the outside face. CUT is the total of PLAIN and SLOT.',14)+
   text(40,119,d.sheetMode==='cnc'?'2   Match wall IDs to edge-operations.csv. Keep each part secured through the last cut.':'2   Label each blank before routing. Use the pattern index for wall IDs and the wall cards for end angles.',14)+
   table.map((row,i)=>path('M40 '+(165+i*23)+'H960','#ced7db',.8)+row.map((v,j)=>text([40,171,302,393,466,544,630][j],158+i*23,v,i?15:13)).join('')).join('')+
   sketch+text(40,553,'3   CUT '+slotted+' SLOTS   /   LEAVE '+(total-slotted)+' WALLS PLAIN',16)+
   text(40,578,centered&&same?'Mark the center '+length(d,runs[0].width/2)+' '+unit(d)+' from the left edge. Cap up, outside face toward you.':
    centered?'Mark the midpoint of each bottom edge. Check the wall cards.':'Use the center on each wall card. Some slots are off center.',13)+
   text(40,600,(f.relief?'Detail cutter '+stockSize(f.detailBit,d)+' or smaller':f.matched?'Use a '+stockSize(f.slot,d)+' bit':'Cut '+stockSize(f.slot,d)+' wide')+'. Cut '+stockSize(f.depth,d)+' up from the bottom, through the full thickness.',13)+
   text(40,622,(f.keyStock===f.w?'Use wall offcuts for keys.':'Use '+stockSize(f.keyStock,d)+' key stock.')+(f.clearance?' Allow '+stockSize(f.clearance,d)+' total play.':' Nominal fit. Test on scrap.'),13)+
   text(40,644,f.relief?'T-bone radii '+stockSize(f.relief,d)+'. Depth ends at the flat between the arcs.':'Square both inside corners. Check one key sits flush with both rims before the batch.',13)+
   text(40,666,'Finish the miters to each pattern. Keep the outside face long.',13)+'</svg>')
 }
 return pages
}

export function wallSheets(walls,d){
 const pages=[]
 const card=(g,i)=>{
  const [left,right,grain,seat,drop]=g.setup,p=g.outline
  const w=p.at(-2)[0],h=p.at(-1)[1],scale=Math.min(182/w,149/h)
  const x=119-w*scale/2,y=135+h*scale/2
  const outline=path('M'+[...p,p[0]].map(([a,b])=>[x+a*scale,y-b*scale]).join('L'),'#233648',1.7)
  const slot=g.kind==='Slotted wall'?fork(d):null
  const center=slot?(p[1][0]+p.at(-4)[0])/2:seat
  const marker=center==null?'':path('M'+(x+center*scale)+' '+(y+8)+'v-'+(16+(slot?.depth||0)*scale),'#007e86',1.4)
  const setup=[
   'Stock '+stockSize(g.stock,d)+' / grain '+grain,
   'Ends from square',
   'L '+fmt(left)+' deg   R '+fmt(right)+' deg',
   drop?'Top 45 deg / outside long':'Top edge square',
   ...(center==null?['Leave rim plain.']:[
    Math.abs(center-w/2)<1e-6?'Center on rim midpoint.':'Center '+stockSize(center,d)+' from left.',
    ...(slot?['Slot through / '+stockSize(slot.slot,d)+' wide',stockSize(slot.depth,d)+' up from bottom',...(slot.relief?['T-bone R '+stockSize(slot.relief,d)]:[])]:
     [(straight(d)?'Straight':'Butterfly')+' pocket / '+stockSize(keyDepth(d),d)+' deep',blockDepth(d.thickness)?'Bond block first.':'Cut from rim.'])
   ])
  ]
  return '<g transform="translate('+(35+i%2*475)+' '+(86+Math.floor(i/2)*280)+')">'+
   text(0,17,g.code+'   /   '+g.kind.toUpperCase()+'   /   MAKE '+g.ids.length,15)+text(444,17,'H '+length(d,h)+' '+unit(d),14,'end')+
   text(0,37,'Template p. '+g.range+'   /   '+g.ids[0]+(g.ids.length>1?' + '+(g.ids.length-1)+' more in index':''),12)+
   outline+marker+dimension(d,x,x+w*scale,236,w)+
   '<g transform="rotate(-90)">'+dimension(d,-y,-y+h*scale,14,h)+'</g>'+
   setup.map((s,j)=>text(232,69+24*j,s,Math.min(13,350/s.length))).join('')+'</g>'
 }
 for(let i=0;i<walls.length;i+=4){
  pages.push('<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">'+
   '<rect width="1000" height="707" fill="white"/>'+text(35,42,'WALL CUTS   /   OUTSIDE FACE   /   CAP UP',20)+
   text(962,42,unit(d).toUpperCase()+'   /   DO NOT SCALE   /   '+(1+i/4)+' OF '+Math.ceil(walls.length/4),14,'end')+
   path('M35 70H965M495 80V643M35 354H965M35 654H965','#a9bac1',1)+
   walls.slice(i,i+4).map(card).join('')+
   text(35,678,'Keep outside edges long. Teal marks the cut center. Use the pattern index for wall IDs and the Letter PDF for tracing.',12)+'</svg>')
 }
 return pages
}

export function panelSchedule(family,rows,d,patterns=[]){
 const t=family[0].tile,w=wallSet(t,d),open=openBack(d),f=uKey(d)?fork(d):null
 const {rotate}=cutFrame(t),points=t.points.map(rotate)
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const [l,r]=span(xs),[b,u]=span(ys),scale=Math.min(225/(r-l),190/(u-b))
 const xy=([x,y])=>[172+(x-(l+r)/2)*scale,224-(y-(b+u)/2)*scale]
 const ring=p=>path('M'+p.map(xy).join('L')+'L'+xy(p[0]))
 const labels=points.map(([x,y],i)=>{
  const [a,c]=points[(i+1)%t.n],len=Math.hypot(a-x,c-y)
  const [X,Y]=xy([(x+a)/2,(y+c)/2])
  return text(X+18*(c-y)/len,Y+18*(a-x)/len+4,'S'+String(i+1).padStart(2,'0'),12,'middle')
 }).join('')
 const entries=rows.map(({tile})=>({
  id:'T'+String(tile.i+1).padStart(2,'0'),tile,height:wallSet(tile,d)[0].h,
  sides:seatLocations(tile,d.thickness).map(p=>p.side+1).sort((a,b)=>a-b)
 }))
 const sameHeight=entries.every(e=>e.height===entries[0].height)
 const connected=entries.some(e=>e.sides.length)
 const sameSides=entries.every(e=>e.sides.join()===entries[0].sides.join())
 const sidesLabel=sides=>sides.length===t.n?'All':sides.join(', ')||'None'
 const operation=f?'SLOT SIDES':open?'RIM POCKET SIDES':'BASE POCKET SIDES'
 // Batch by the work at the saw. Placement comes after the cut list.
 const batches=[]
 for(const e of entries){
  let batch=batches.find(b=>Math.abs(b.height-e.height)<1e-6&&b.sides.join()===e.sides.join())
  if(!batch)batches.push(batch={...e,ids:[]})
  batch.ids.push(e.id)
 }
 batches.sort((a,b)=>a.height-b.height)
 const columns=[]
 if(!sameHeight)columns.push(['WALL HEIGHT',133,e=>length(d,e.height)])
 columns.push(['WALLS',75,e=>e.ids.length*t.n])
 if(!sameSides)columns.push([operation,212,e=>sidesLabel(e.sides)])
 const available=620-columns.reduce((n,c)=>n+c[1],0)
 columns.push(['TILE IDS',available,e=>e.ids.join('  ')])
 const perLine=Math.max(1,Math.floor(available/47))
 const cuts=batches.flatMap(b=>Array.from({length:Math.ceil(b.ids.length/perLine)},(_,i)=>({...b,ids:b.ids.slice(i*perLine,(i+1)*perLine)})))
 const row=(y,e)=>{
  let x=340
  return columns.map(([title,width,value])=>{
   const v=e?String(value(e)):title
   const cell=text(x,y,v,Math.min(e?15:14,(width-8)/(.61*v.length)))
   x+=width
   return cell
  }).join('')
 }
 const common=[
  sameHeight?'Wall height '+length(d,entries[0].height)+' '+unit(d):'',
  sameSides&&connected?(f&&entries[0].sides.length===t.n?'Cut one centered slot in every wall':operation+'   '+sidesLabel(entries[0].sides)):''
 ].filter(Boolean).join('   /   ')
 const top=common?132:104
 const count=rows.length,total=count*t.n
 const noun=({3:'TRIANGULAR',4:'SQUARE',6:'HEXAGONAL',8:'OCTAGONAL',12:'DODECAGONAL'})[t.n]||t.n+'-SIDED'
 const allSlots=f&&entries.every(e=>e.sides.length===t.n)
 const identical=batches.length===1
 const batchTitle='MAKE '+count+' '+noun+' TILE'+(count===1?'':'S')+(rows.length<family.length?' ON THIS PAGE':'')
 const summary=total+(allSlots?' slotted':'')+' walls  +  '+count+' cap'+(count===1?'':'s')+(open?'':'  +  '+count+' base'+(count===1?'':'s'))
 function batchView(){
  const h=entries[0].height,width=w[0].length,k=Math.min(174/width,143/h)
  const x=465-width*k/2,y=329+h*k/2
  const idSet=new Set(rows.flatMap(({tile})=>Array.from({length:t.n},(_,i)=>panelID(tile.i+1,i+1))))
  const refs=patterns.filter(g=>g.ids.some(id=>idSet.has(id))).map(g=>g.code)
  const slot=allSlots?f:null
  const p=[[0,0],...(slot?samplePath(slotProfile(width/2-slot.slot/2,slot)):[]),[width,0],[width,h],[0,h],[0,0]]
  const info=[
   t.n+' walls per tile, '+total+' walls in all',
   'Cut width '+length(d,width)+' '+unit(d)+' on outside face',
   'Wall height '+length(d,h)+' '+unit(d),
   allSlots?'One centered slot in every wall':sameSides&&connected?operation+'  '+sidesLabel(entries[0].sides):'No key cuts',
   ...(allSlots?[stockSize(f.slot,d)+' wide x '+stockSize(f.depth,d)+' up from rim']:[]),
   refs.length?'Wall pattern   /   '+refs.join(', '):''
  ].filter(Boolean)
  return text(340,105,'ASSEMBLY MAP IDS',14)+entries.map((e,i)=>text(340+i%8*78,135+Math.floor(i/8)*26,e.id,18)).join('')+
   path('M340 184H960','#ced7db',1)+text(340,216,allSlots?'ONE SLOTTED WALL   /   OUTSIDE FACE   /   CAP UP':'WALL BLANK   /   OUTSIDE FACE   /   CAP UP',15)+
   path('M'+p.map(([a,b])=>[x+a*k,y-b*k]).join('L'))+dimension(d,x,x+width*k,438,width)+
   '<g transform="rotate(-90)">'+dimension(d,-y,-y+h*k,365,h)+'</g>'+
   info.map((v,i)=>text(595,267+i*31,v,Math.min(15,592/v.length))).join('')
 }
 const walls=identical?batchView():(common?text(340,103,common,14):'')+(row(top)+cuts.map((e,i)=>{
   const y=top+28+i*Math.min(41,326/Math.max(1,cuts.length-1))
   return path('M336 '+(y+6)+'H960','#ced7db',.7)+row(y,e)
  }).join(''))
 const placement=entries.map(({id,tile},i)=>{
  const x=63+i*Math.min(84,874/Math.max(1,count-1))
  const k=21/Math.max(...tile.points.map(p=>Math.hypot(...p)))
  const pts=tile.points.map(([a,b])=>[x+a*k,564-b*k])
  return path('M'+pts.join('L')+'L'+pts[0])+
   path('M'+pts[0]+'L'+pts[1],'#b44a25',4)+text(x,602,id,13,'middle')
 }).join('')
 const stock=stockSize(d.thickness,d),s=w[0]
 const note=(y,v)=>text(40,y,v,Math.min(13,1460/v.length))
 return '<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">'+
  '<rect width="1000" height="707" fill="white"/>'+
  text(40,49,batchTitle,21)+text(960,48,summary,15,'end')+
  path('M40 72H960M320 88V492M40 508H960')+
  text(40,103,'TOP VIEW OF EACH TILE',14)+ring(points)+ring(w.map(s=>rotate(s.inner)))+path('M'+xy(points[0])+'L'+xy(points[1]),'#b44a25',5)+
  path(lines(w.map((s,i)=>[xy(points[i]),xy(rotate(s.inner))])),'#007e86',1.5)+labels+
  walls+placement+text(40,529,'PLACE FACE UP    /    Mark S01 with tape. Match the orange edge below, then fit to the assembly map.',14)+
  ['DIMENSIONS IN '+unit(d).toUpperCase()+' UNLESS MARKED','Side stock '+stock,'Outside '+length(d,s.length)+' / inside '+length(d,s.short),
   'Ends '+fmt(s.left)+' deg from square','Cap '+stockSize(capSize(d),d)+' '+lid(d)+(open?' / open':' / base '+stockSize(bottom,d))].map((v,i)=>text(40,378+i*25,v,13)).join('')+
  [
   (identical?'Use the same wall layout for every tile above.':'Measure wall height on the outside face.')+(lid(d)==='overlay'||!open?' Finished height adds '+stockSize((open?0:bottom)+(lid(d)==='overlay'?capSize(d):0),d)+' for '+(open?'the cap':lid(d)==='overlay'?'cap and base':'the base')+'.':''),
   'Match tile numbers to sheet labels. '+entries[0].id+' uses cap C'+(rows[0].tile.i+1)+(open?'':' and base B'+(rows[0].tile.i+1))+'. Mark each wall inside, arrow toward cap.',
   lid(d)==='miter'?'Cut cap edges and wall tops at 45 degrees, outside long.':lid(d)==='inset'?'Fit the cap flush inside the walls.':'Seat the cap on top of the walls.',
   connected&&!open?'Cut pockets only under the base, '+stockSize(keyDepth(d),d)+' deep. Side numbers locate the edges. Leave walls plain.':connected&&!(allSlots&&identical)?(f?'Center slots on marked sides. Fit to key stock. Target '+stockSize(f.slot,d)+' wide x '+stockSize(f.depth,d)+' deep from rim.':
    'Center '+(straight(d)?'straight':'butterfly')+' pockets on the listed sides. Cut '+stockSize(keyDepth(d),d)+' deep under the '+(open?'rim.':'base.')):'',
   connected&&open&&!f&&blockDepth(d.thickness)?'Bond one backing block per seat flush inside the rim before cutting. See blocks.csv.':'',
   d.numbers?'For recessed IDs, dry fit first. Mark reading direction using the underside map before cutting.':''
  ].filter(Boolean).map((v,i)=>note(617+i*13,v)).join('')+'</svg>'
}

export function panelSheet(t,d,sides){
 const vor=d.layout==='voronoi',open=openBack(d)
 const blocks=open&&!uKey(d)?supports(t,d.thickness):[]
 const id=t.i+1
 const points=t.points, xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const [l,r]=span(xs),[b,u]=span(ys)
 const scale=Math.min(345/(r-l),325/(u-b))
 const xy=([x,y])=>[235+(x-(l+r)/2)*scale,310-(y-(b+u)/2)*scale]
 const labels=points.map(([x,y],i)=>{
  const [a,c]=points[(i+1)%points.length]
  const [px,py]=xy([(x+a)/2,(y+c)/2])
  const length=Math.hypot(a-x,c-y)
  return text(px+18*(c-y)/length,py+18*(a-x)/length+4,'S'+String(i+1).padStart(2,'0'),13,'middle')
 }).join('')
 return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="#233648">
 <rect width="1000" height="707" fill="white"/>
 ${text(40,54,'PANEL CUT LIST   /   TILE '+id,21)}
 ${text(952,54,unit(d).toUpperCase()+'   /   DEGREES   /   ONE EACH',14,'end')}
 ${path('M40 72H960M40 535H960')}
 ${text(40,103,'TOP VIEW   /   CAP REMOVED',14)}
 ${path(lines(sides.map((s,i)=>[xy(points[i]),xy(s.inner)])),'#007e86',1.8)}
 ${path('M'+points.map(xy).join('L')+'L'+xy(points[0]))}
 ${path('M'+sides.map(s=>xy(s.inner)).join('L')+'L'+xy(sides[0].inner),'#ac482d')}
 ${blocks.map(b=>path('M'+b.corners.map(xy).join('L')+'L'+xy(b.corners[0]),'#007e86',2)).join('')}
 ${seatLocations(t,d.thickness).map(({angle,x,y})=>{
  const r=angle*Math.PI/180
  if(uKey(d))return path(lines([[xy([x,y]),xy([x-d.thickness*Math.cos(r),y-d.thickness*Math.sin(r)])]]),'#ac482d',2.5)
  return path(lines([[xy([x,y]),xy([x-8.1*Math.cos(r),y-8.1*Math.sin(r)])]]),'#ac482d',2.5)
 }).join('')}
 ${labels}
 ${vor?'':path('M'+xy(points[0])+'L'+xy(points[1]),'#b44a25',4)}
 ${elevation(t,d,sides)}
 ${text(437,103,'PANEL ID',13)+['OUTER','INNER','HEIGHT','LEFT','RIGHT'].map((v,i)=>text([578,666,752,829,915][i],103,v,13,'end')).join('')}
 ${sides.map((s,i)=>[i+1,s.length,s.short,s.h,s.left,s.right].map((v,j)=>text([506,578,666,752,829,915][j],135+i*rowPitch(sides),!j?panelID(id,v):j>0&&j<4?length(d,v):fmt(v),d.inch?12:14,'end')).join('')).join('')}
 ${text(40,516,vor?'Red ticks locate underside seats. Corner lines show miters. Mark each '+'panel ID'+' inside, arrow up.':'Mark S01 on the bottom edge of the flat cap cut. Place it on the orange edge above. Red ticks show seats.',13)}
 ${text(40,566,'Cap '+stockSize(capSize(d),d)+' '+lid(d)+'   /   Side stock '+stockSize(d.thickness,d)+'   /   '+(open?'Open back':'Base '+stockSize(bottom,d))+'   /   Total '+length(d,t.h)+ ' '+unit(d),d.inch?14:16)}
 ${text(40,595,'View each side from outside, cap up. Both end cuts slope inward. Angles are measured from square.',14)}
 ${text(40,619,!t.sides.length?'No key cuts on this tile. Leave the rim plain.':uKey(d)?'Open rim. Rout through the marked walls from the bottom edge before assembly.':open&&!blocks.length?'Open rim. Cut seats directly into walls where shown. No backing blocks.':open?'Blocks in teal: '+blocks.length+' pcs, '+[12,blockDepth(d.thickness),10].map(v=>stockSize(v,d)).join(' x ')+'.  See blocks.csv.':'Pocket the underside of the base only. Leave all walls plain. Bond side ring to base.',14)}
 ${text(40,643,!t.sides.length?(open?'Leave the back open.':'Bond the wall ring to the base.'):uKey(d)?'Fit to key stock. Slots '+stockSize(fork(d).slot,d)+' x '+stockSize(fork(d).depth,d)+' from rim. Use marked centers. Fit keys from below.':(open?(blocks.length?'Bond blocks flush to rim. Cut seats through both. ':''):'Cut seats under base. ')+(straight(d)?'Glue straight keys.':'Fit butterfly keys.')+' Seats '+stockSize(keyDepth(d),d)+' deep.',14)}
 ${text(40,667,lid(d)==='miter'?'Wall tops and cap edges: 45 degrees. Outside long. Heights are outside dimensions.':lid(d)==='inset'?'Fit cap inside ring, flush with rim. Support during glue-up.':'Seat full cap on ring. Verify stock. Allow for kerf and glue.',14)}
 </svg>`
}
