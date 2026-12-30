import {construction} from './process.js'
import {margin,gap,plateOutline} from './plates.js'
import {printBed} from './printer-bed.js'
import {usage,report} from './filament.js'
import {keyPart,partsForCAM} from './cam.js'
import {setupFor,stepBatchSize} from './machining.js'
import {keyRuns,shopLayout} from './keyRuns.js'
import {markerLines} from './markerLines.js'
import {keyProfile,slotProfile} from './fabrication.js'
import {beltRidges,reliefOutline} from './belt.js'
import {shopPlan} from './aids.js'
import {sawMarks} from './sheets.js'
import {jointView,finishedView,tones,navy,ink,accent,grey,pale} from './partViews.js'
// Printable fabrication sequence. Pattern numbers follow the template index.
import {backToFront,reliefIso} from './drawings.js'
import {sequence,tabSpec,tabRoot,tabSlope} from './assembly.js'
export {sequence}
import {base,capSize,fitFork,forKey,fork,lid,openBack,seatLocations,straight,uKey,wallSet,panelID,blockDepth} from './fabrication.js'
import {panelFamilies,cutFrame} from './groups.js'
import {patternsFor} from './templates.js'
import {paperInches,sawInches,roughMark,inches,tapeMark} from './units.js'
import {butterfly,keyScale,samplePath,keyDepth,keySize} from './joints.js'
import {cncCheck} from './cnc-space.js'
import {tooling} from './tooling.js'
import {benchHolding,cncHolding,solidHolding,supportPlan,capHolding} from './workholding.js'

const geoKey=values=>JSON.stringify(values,(_,v)=>typeof v==="number"?+v.toFixed(7):v)
const round=x=>+x.toFixed(3)
const xy=p=>p.map(round).join(',')
const esc=s=>String(s).replace(/[\x00-\x1f]/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pad=n=>String(n).padStart(2,'0')
const label=(x,y,s,size=16,c=navy,b=false,max=920)=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" font-family="Helvetica" font-weight="'+(b?'bold':'normal')+'" font-size="'+Math.min(size,max/(.61*Math.max(1,String(s).length)))+'">'+esc(s)+'</text>'
const mono=(x,y,s,size=14,c=grey,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-family="monospace" font-size="'+size+'" fill="'+c+'" text-anchor="'+anchor+'">'+esc(s)+'</text>'
const line=(a,b,c=pale,w=1,dash=false)=>'<path d="M'+xy(a)+'L'+xy(b)+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"'+(dash?' stroke-dasharray="3 3"':'')+'/>'
const box=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>'
const poly=(p,c,stroke=ink,w=1.1)=>'<polygon points="'+p.map(xy).join(' ')+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round"/>'
const move=(p,x,y)=>p.map(([u,v])=>[u+x,v+y])
const scale=(pts,k)=>pts.map(([x,y])=>[x*k,y*k])
const batch=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,k)=>a.slice(k*n,k*n+n))
// A dense plate can contain thousands of sampled key outlines. Measure
// the points directly instead of passing an entire axis as arguments.
function bounds(pts){
 let l=Infinity,r=-Infinity,b=Infinity,u=-Infinity
 for(const [x,y] of pts){
  l=Math.min(l,x);r=Math.max(r,x)
  b=Math.min(b,y);u=Math.max(u,y)
 }
 return [[l,r],[b,u]]
}
function fit(points,cx,cy,w,h){
 const [[l,r],[b,u]]=bounds(points),k=Math.min(w/Math.max(.001,r-l),h/Math.max(.001,u-b))
 const f=([x,y])=>[cx+(x-(l+r)/2)*k,cy+(y-(u+b)/2)*k]
 f.k=k
 return f
}
function arrow(x,y,len=36){
 return line([x,y],[x,y+len-3],accent,2.7)+poly([[x-6,y+len-9],[x+6,y+len-9],[x,y+len]],accent,accent)
}
function grain(p,c,vertical=false){
 if(vertical){
  // Rotate both the grain strokes and their clipping polygon.
  return '<g transform="rotate(90)">'+grain(p.map(([x,y])=>[y,-x]),c)+'</g>'
 }
 const [[l,r],[b,u]]=bounds(p)
 if(r-l<30||u-b<19)return ''
 let out=''
 for(const t of [.21,.28,.55,.81]){
  const y=b+(u-b)*t,xs=[]
  p.forEach(([x0,y0],i)=>{
   const [x1,y1]=p[(i+1)%p.length]
   if((y0>y)!==(y1>y))xs.push(x0+(x1-x0)*(y-y0)/(y1-y0))
  })
  if(xs.length!==2)continue
  const a=Math.min(...xs),w=Math.abs(xs[0]-xs[1])
  const x=a+w*(t<.5?.08:.31)
  out+=line([x,y],[x+.31*w,y],c,.85)+line([x+.35*w,y],[x+.48*w,y],c,.8)
 }
 return out
}
// Project from +X, -Y. Keep the same occlusion order as the assembly drawing.
const project=([x,y],z=0)=>[(x+y)*Math.sqrt(3)/2,(x-y)/2-z]
function solid(bottom,top,colors,lines=true,w=1.2){
 let out=''
 for(const [i,a] of bottom.entries()){
  const j=(i+1)%bottom.length,b=bottom[j]
  if(b[0]-a[0]<1e-6)continue
  out+=poly([a,b,top[j],top[i]],colors[b[1]>a[1]?1:2],ink,w)
 }
 return out+poly(top,colors[0],ink,w)+(lines?grain(top,colors[3]):'')
}
function sculpture(d,parts,area){
 const tiles=parts.map(t=>{
  const floor=move(t.points,t.x,t.y).map(p=>project(p))
  return {t,base:floor,range:bounds(floor)[0]}
 })
 const f=fit(tiles.flatMap(({t,base})=>base.concat(move(base,0,-t.h))),...area)
 const heights=parts.map(t=>t.h),min=Math.min(...heights),range=Math.max(...heights)-min
 let shadow='',body=''
 for(const [i,{t,base:floor}] of backToFront(tiles).entries()){
  const at=z=>move(floor,0,-z).map(f)
  const color=tones[Math.round(2*(t.h-min)/(range||1))]
  shadow+=poly(move(at(0),6,10),'#e8e5e1','#e8e5e1')
  if(t.face){
   body+=reliefIso(d,t,f,color,ink,parts.length>55?.4:.85)
   continue
  }
  const bevel=d.bevel_enabled&&d.bevel_width&&lid(d)==='overlay'?d.bevel_height:0
  const levels=[0,...(d.method==='panel'&&!openBack(d)?[base]:[]),...(d.method==='panel'&&lid(d)==='overlay'?[t.h-capSize(d)]:[]),t.h-bevel]
  let tile=''
  const width=parts.length>55?.65:1.12
  for(let k=1;k<levels.length;k++)tile+=solid(at(levels[k-1]),at(levels[k]),color,!bevel&&k===levels.length-1,width)
  if(bevel){
   const roof=move(scale(t.points,1-2*d.bevel_width/t.flat),t.x,t.y).map(p=>f(project(p,t.h)))
   tile+=solid(at(t.h-bevel),roof,color,true,width)
  }
  if(lid(d)==='inset'){
   const inner=wallSet(t,d).map(s=>f(project([s.inner[0]+t.x,s.inner[1]+t.y],t.h)))
   tile+=poly(inner,color[0],ink,width)+grain(inner,color[3])+inner.map((p,k)=>line(p,at(t.h)[k],ink,width)).join('')
  }
  body+=tile
 }
 return shadow+body
}
// A flat profile with an offset edge. Local Y points upward on the drawing.
function blank(p,x,y,w,h,depth=8,colors=tones[0]){
 const f=fit(p.map(([a,b])=>[a,-b]),x-depth*.35,y-depth/2,w-depth,h-depth)
 const face=p.map(([a,b])=>f([a,-b])),bottom=move(face,depth*.7,depth)
 let sides=''
 face.forEach(([a,b],i)=>{
  const j=(i+1)%face.length,[u,v]=face[j]
  if((u-a)-(v-b)*.7>0)sides+=poly([face[i],face[j],bottom[j],bottom[i]],colors[v>b?2:1],ink,1)
 })
 return sides+poly(face,colors[0])+(colors===keyColors?'':grain(face,colors[3]))
}
const rect=(w,h)=>[[0,0],[w,0],[w,h],[0,h]]
const tileID=i=>'T'+pad(i+1)
const keyColors=tones[2]
export const guideArt={frame,mono,label,line,box,poly,pad}
function frame(title,art,i,n,method,approx){
 const hex=[[0,-10],[9,-5],[9,5],[0,10],[-9,5],[-9,-5]]
 return '<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" stroke-linejoin="round">'+
  box(0,0,1000,707,'#ffffff')+poly(move(hex,54,39),accent,accent)+line([45,34],[54,39],'#ffffff',1.5)+line([54,39],[63,34],'#ffffff',1.5)+line([54,39],[54,49],'#ffffff',1.5)+
  label(72,45,'Hex Studio',18,navy,true)+mono(214,44,method,13,grey)+mono(955,44,pad(i+1)+'  /  '+pad(n),15,accent,'end')+
  art+line([44,640],[956,640])+box(44,639,912*(i+1)/n,3,accent)+label(44,673,title,15,grey,true,595)+mono(956,673,approx?'~ APPROXIMATE   /   USE FULL-SIZE PATTERNS FOR FIT':'ASSEMBLY GUIDE    /    NOT TO SCALE',12,grey,'end')+'</svg>'
}

// The cap floats above its actual wall ring. Each side gets its own miter,
// length and slot. S01 stays fixed relative to the assembled tile.
function exploded(d,t){
 const walls=wallSet(t,d),inner=walls.map(a=>a.inner),outer=t.points,style=lid(d)
 const seats=seatLocations(t,d.thickness),slot=uKey(d)?fork(d):null
 const cap=capSize(d),z0=openBack(d)?0:base,top=t.h-(style==='overlay'?cap:0)
 const gap=Math.max(t.flat*1.2,t.h*.38),lift=t.h+gap
 const sep=d.thickness*.25+t.flat*.095
 const bevel=style==='overlay'&&d.bevel_enabled&&d.bevel_width?d.bevel_height:0
 const capEdge=style==='inset'?inner:outer
 const shift=z0?gap*.76:0
 // Choose a view that avoids looking directly along a wall.
 const direction=Array.from({length:30},(_,i)=>i*Math.PI/30).map(a=>{
  const k=Math.min(...outer.map(([x,y],i)=>{
   const [u,v]=outer[(i+1)%t.n]
   return Math.abs((u-x)*Math.cos(a)+(v-y)*Math.sin(a))/walls[i].length
  }))
  return {a,k}
 }).sort((a,b)=>b.k-a.k||a.a-b.a)[0].a
 const c=Math.cos(direction),s=Math.sin(direction)
 const iso=([x,y],z)=>[x*c+y*s,(x*s-y*c)*.48-z]
 const f=fit(outer.flatMap(p=>[iso(p,lift),iso(p,-shift)]),243,362,319,320)
 const at=(p,h)=>f(iso(p,h))
 const capBottom=(style==='miter'?inner:capEdge).map(p=>at(p,lift-cap))
 let art=''
 if(z0)art+=solid(outer.map(p=>at(p,-shift)),outer.map(p=>at(p,z0-shift)),tones[1])

 const panels=walls.map((s,i)=>{
  const j=(i+1)%outer.length,a=outer[i],b=outer[j],u=inner[i],v=inner[j]
  const dx=(b[0]-a[0])/s.length,dy=(b[1]-a[1])/s.length
  const point=([x,y],z)=>at([x+dy*sep,y-dx*sep],z)
  const start=point(a,top),end=point(b,top),z=style==='miter'?top-cap:top
  const rim=[start,end,point(v,z),point(u,z)]
  const near=end[0]>start[0],color=tones[i%2]
  const seat=slot&&seats.find(q=>q.side===i)
  function side(left,right,h,outside){
   const edge=[point(left,z0)]
   if(seat){
    const loc=(v,height)=>point([a[0]+dx*v-(outside?0:dy*d.thickness),a[1]+dy*v+(outside?0:dx*d.thickness)],height)
    const l=seat.offset-slot.slot/2,r=l+slot.slot
    edge.push(...samplePath(slotProfile(l,slot)).map(([x,y])=>loc(x,z0+y)))
   }
   edge.push(point(right,z0),point(right,h),point(left,h))
   return poly(edge,outside?color[1]:color[2])
  }
  const ends=[[a,u],[v,b]].map(([p,q],k)=>{
   const l=k?z:top,r=k?top:z
   return point(q,z0)[0]>point(p,z0)[0]?'':poly([point(p,z0),point(q,z0),point(q,r),point(p,l)],'#b7784d')
  }).join('')
  const body=ends+side(near?a:u,near?b:v,near?top:z,near)+poly(rim,color[0])
  return {depth:(start[1]+end[1])/2,body}
 })
 art+=panels.sort((a,b)=>a.depth-b.depth).map(p=>p.body).join('')
 const roof=capEdge.map(p=>at(p,lift-bevel))
 const lidArt=solid(capBottom,roof,tones[0],!bevel)+(bevel?solid(roof,scale(outer,1-2*d.bevel_width/t.flat).map(p=>at(p,lift)),tones[0]):'')
 art+=lidArt
 const [[,r],[,bottom]]=bounds(capBottom)
 art+=arrow(r+19,bottom-5,Math.min(45,Math.max(20,gap*f.k*.56)))

 return art
}


// A single unit system per job. Decimal inches preserve fit when a fraction
// would round away clearance. Dimensions never feed back into geometry.
const unit=d=>d.inch?'in':'mm'
const measure=(d,dims,fit)=>dims.map(v=>d.inch?paperInches(d,v,fit):String(+v.toFixed(4))).join(' × ')+' '+unit(d)
const size=(d,...dims)=>measure(d,dims,false)
// Layout marks use bench precision. Preserve actual fit dimensions on
// openings and stock, and leave CAM coordinates untouched.
function bench(d,...dims){
 if(d.inch||d.sheetMode==='cnc')return size(d,...dims)
 return dims.map(v=>{
  const mark=Math.round(v*10)/10
  return (Math.abs(mark-v)>.00001?'~':'')+mark
 }).join(' × ')+' mm'
}
const roughSize=(d,...dims)=>dims.map(v=>roughMark(v,d.inch)).join(' × ')+' '+unit(d)
const precise=(d,...dims)=>measure(d,dims,true)
const fixtureArt={...guideArt,bench,precise,fit,bounds}
const plural=(n,s)=>n+' '+s+(n===1?'':'s')
const code=i=>'P'+String(i+1).padStart(3,'0')
const go=(x,y,w=35)=>line([x,y],[x+w-2,y],accent,2)+poly([[x+w-9,y-5],[x+w,y],[x+w-9,y+5]],accent,accent)
const heading=(title,sub)=>label(43,99,title,34,navy,true,902)+label(45,133,sub,17,grey,false,902)
const kindName={cap:'Cap',base:'Base',key:'Key',pad:'Backing block',wall:'Wall'}
const rowColors={cap:tones[1][0],wall:tones[0][0],base:tones[1][3],pad:tones[1][1],key:tones[2][1]}
const lotName=g=>g.kind==='Cap'?g.outline.length+'-sided cap':g.kind
function indexParts(groups,plan){
 const ids=new Map()
 const patterns=groups.map((g,i)=>({...g,code:code(i)})).filter(g=>g.stock)
 for(const g of patterns)for(const id of g.ids)ids.set(id,g)
 const sheets=plan.bins.map(bin=>{
  const cuts=new Map()
  for(const p of bin.items){
   const g=ids.get(p.id)
   if(!g||Math.abs(g.stock-bin.stock)>.00001)throw Error('Check stock for '+p.id)
   const w=p.turn?p.h:p.w,h=p.turn?p.w:p.h
   // One rectangular blank may feed several finished profiles.
   const k=[p.kind,p.run?.blanks.length,w.toFixed(5),h.toFixed(5),!!p.turn].join('/')
   if(!cuts.has(k))cuts.set(k,{count:p.run?.blanks.length,kind:p.kind,w,h,turn:p.turn,patterns:new Set(),qty:0})
   const item=cuts.get(k)
   item.patterns.add(g.code)
   item.qty++
   g.w=p.turn?(p.netH??p.h):(p.netW??p.w);g.h=p.turn?(p.netW??p.w):(p.netH??p.h)
  }
  const sorted=[...cuts.values()].sort((a,b)=>Object.keys(kindName).indexOf(a.kind)-Object.keys(kindName).indexOf(b.kind)||a.h-b.h||a.w-b.w)
  return {...bin,cuts:sorted}
 })
 return {sheets,patterns,ids}
}
// Show the same face and XY frame as the release STEP and DXF. Wall shapes
// from the packing plan already include the grain rotation and slot relief.
function cncBoard(d,bin,add){
 const {face,flip}=setupFor(bin),back=face==='B'
 const number=String(bin.number).padStart(3,'0'),groups=Math.ceil(bin.items.length/stepBatchSize)
 const {items,boardW,boardH}=bin
 const sheet='sheet-'+number+'-'+face+'-finish'
 const has=kind=>items.some(p=>p.kind===kind)
 const walls=has('wall'),plates=has('cap')||has('base')
 const mark=walls&&plates?'Mark S01 and each wall top.':walls?'Mark the top of each wall.':plates?'Mark the S01 edge.':has('pad')?'Match block IDs to blocks.csv.':'Keep keys grouped by profile.'
 const legend=[walls&&'T01-S02 = tile 1, wall 2',has('cap')&&'C = cap',has('base')&&'B = base',has('key')&&'K = key',has('pad')&&'P1-2 = backing block for tile 1, side 2'].filter(Boolean).join('. ')+'.'
 const title='Sheet '+number+'   /   '+plural(items.length,'piece')+'   /   Face '+face+' up'
 const sub='Stock   '+precise(d,boardW,boardH,bin.stock)+'   (X × Y × thickness)      /      '+(flip?'A first, then B for release':'One setup, no flip')
 const view=fit(items.flatMap(p=>[[p.x,p.y],[p.x+p.w,p.y+p.h]]),348,373,566,332)
 const point=p=>{
  const [x,y]=view(p)
  return [x,back?y:746-y]
 }
 let art=mono(45,174,'RELEASE FACE   /   OCCUPIED AREA',14,accent)+mono(648,174,'X RIGHT   /   Y UP',13,grey,'end')
 const tags=[[],[]]
 let small=false
 for(const p of items){
  const shape=p.kind==='key'&&!uKey(d)?samplePath(keyPart(d).path).map(([x,y])=>[x+p.w/2,y+p.h/2]):p.shape
  const pts=move(shape,p.x,p.y).map(point),wall=p.kind==='wall',plate=p.kind==='cap'||p.kind==='base'
  const fill={key:'#abe0d6',pad:'#b9d4e1',wall:'#ffdea6',cap:'#d69d6e',base:'#ced5e6'}[p.kind]
  art+=poly(pts,fill,ink,.95)
  if(plate||wall){
   const [start,end]=wall?[point(p.turn?[p.x,p.y]:[p.x,p.y+p.h]),
    point(p.turn?[p.x,p.y+p.h]:[p.x+p.w,p.y+p.h])]:pts
   const lerp=t=>start.map((v,i)=>v+t*(end[i]-v))
   art+=line(lerp(.22),lerp(.78),accent,2.8)
  }
  const [x,y]=point([p.x+p.w/2,p.y+p.h/2]),w=p.w*view.k,h=p.h*view.k
  // Keep labels clear of the slot and its reliefs, including turned walls
  // and the mirrored release face. U-key IDs sit on the bridge.
  const slot=wall&&p.seat&&uKey(d)?fork(d):null
  const inset=slot?(slot.depth+(slot.relief||0))*view.k:0
  const bridge=p.repeatKey==='u'?fork(d):null
  const usableW=w-(p.turn?inset:0)
  const usableH=bridge?(bridge.web-(bridge.relief||0))*view.k:h-(p.turn?0:inset)
  const cx=x-(w-usableW)/2,cy=y+(back?1:-1)*(bridge?-1:1)*(h-usableH)/2
  const stacked=wall&&usableW<63&&usableH>usableW*.64,lines=stacked?p.id.split('-'):[p.id]
  const font=Math.min(15,(usableW-3)/(.64*lines[0].length),usableH/(lines.length*1.3))
  const writeID=size=>lines.map((s,i)=>mono(cx,cy+size*(.32+1.07*(i-(lines.length-1)/2)),s,size,navy,'middle')).join('')
  if(font<10){
   // Label the outer columns in the free space beside a narrow nest.
   const side=x<348?-1:1,edge=x+side*w/2,end=348+side*211
   const clear=side*(end-edge)>30&&!items.some(q=>q!==p&&
    q.y<p.y+p.h/2&&q.y+q.h>p.y+p.h/2&&side*(q.x-p.x)>0)
   const fallback=font>=3?writeID(font):''
   if(clear)tags[side>0?1:0].push({x:edge,y,id:p.id,fallback})
   else{art+=fallback;small=true}
  }else art+=writeID(font)
 }
 for(const [i,list] of tags.entries()){
  const side=i?1:-1,end=348+side*211
  let last=188
  for(const {x,y,id,fallback} of list.sort((a,b)=>a.y-b.y)){
   const v=Math.max(last+16,y)
   if(v>535){art+=fallback;small=true;continue}
   art+=line([x,y],[end-side*22,y],'#9e978b')+line([end-side*22,y],[end,v],'#9e978b')+
    mono(end+side*6,v+4,id,13,navy,i?'start':'end')
   last=v
  }
 }
 const x=689
 art+=line([668,155],[668,625])+mono(x,176,'01 - CNC   /   SHEET '+number,14,accent)
 const note=(y,t,bold=false)=>label(x,y,t,16,bold?navy:grey,bold,266)
 if(flip)art+=note(212,'1   A-bevel.dxf   /   outside up',true)+note(238,'Cut the top bevels. Keep stock intact.')+
  note(262,'Roll about X. Keep X fixed.')+note(286,'New Y = '+precise(d,boardH)+' minus A Y.')+note(310,'B files already include the flip.')
 else art+=note(212,'Working face '+face,true)+note(238,back?'Inside faces up.':'Outside faces up.')+
  note(266,'Keep this orientation through release.')
 art+=line([x,330],[954,330])+note(361,(flip?'2   ':'')+sheet,true)+
  note(388,groups>1?'Load all '+groups+' STEP groups together.':'Load the STEP at its saved origin.')+
  note(412,'Overlay the matching DXF as needed.')+note(436,'Check the stock outline at 1:1.')+
  line([x,461],[954,461])+note(493,'Before removing parts',true)+note(520,'Label each piece with its ID.')+
  note(544,mark)+note(568,walls||plates?"Keep each tile's pieces together.":'Check quantities against the map.')+
  note(606,'ID lookup   /   part-positions.csv',true)
 art+=line([45,562],[646,562])
 if(walls||plates)art+=line([46,587],[75,587],accent,3)+
  label(88,592,(walls&&plates?'Wall top or side S01 of a cap or base':walls?'Wall top':'Side S01')+'. Mark only.',16,navy,true,548)
 art+=label(45,walls||plates?619:592,legend,15,grey,false,603)
 if(small)art+=label(45,553,'Zoom for small IDs. All coordinates are in part-positions.csv.',13,grey,false,600)
 add('Sheet maps',title,sub,art)
}

// Cutter silhouettes are schematic. Use the actual included angle on V tools.
function toolIcon({kind,angle},x,y){
 const steel='#d5e3e6',edge='#557079'
 const shaft=poly([[x-6,y-22],[x+6,y-22],[x+6,y-2],[x-6,y-2]],steel,edge)
 if(kind==='v'){
  const w=Math.min(20,23*Math.tan(angle*Math.PI/360)),h=w/Math.tan(angle*Math.PI/360)
  return shaft+poly([[x-w,y-2],[x+w,y-2],[x,y-2+h]],steel,edge)+line([x,y-2+h],[x+w,y-2],accent,2)
 }
 const w=7
 const bottom=kind==='ball'?Array.from({length:13},(_,i)=>[x+w*Math.cos(i*Math.PI/12),y+13+w*Math.sin(i*Math.PI/12)]):[[x+w,y+20],[x-w,y+20]]
 return shaft+poly([[x-w,y-2],[x+w,y-2],...bottom],steel,edge)+
  line([x-w,y+7],[x+w,y-1],edge)+line([x-w,y+14],[x+w,y+6],edge)+
  bottom.slice(1).map((p,i)=>line(bottom[i],p,accent,2)).join('')
}

function idSection(m,y){
 const k=Math.min(31/m.depth,42/m.radius),r=m.radius*k,h=m.depth*k
 const x=121,a=[x-r,y],b=[x,y+h],c=[x+r,y]
 return poly([[49,y],a,b,c,[193,y],[193,y+42],[49,y+42]],'#e8d0ab',navy,1)+
  line(a,b,accent,2.3)+line(b,c,accent,2.3)+line([x,y-8],[x,y+h],grey,1,true)+
  mono(x,y+64,'ID SECTION',13,grey,'middle')+
  label(221,y+5,'Underside IDs    /    '+m.angle+'° point    /    '+m.depthText+' deep × '+m.widthText+' wide',18,navy,true,727)+
  label(221,y+32,m.instruction,16,navy,false,726)+label(221,y+57,m.tip,16,grey,false,726)
}
function toolingPage(d,data,plan,add){
 const {summary,rows,context,notes,warning,check,marking}=tooling(d,data,plan,d.inch)
 const footer=[warning,...notes,check].filter(Boolean)
 const last=617-26*(footer.length-1),pitch=Math.min(93,(last-220-(marking?110:0))/rows.length)
 let art=mono(45,174,'CUTTER',14,accent)+mono(376,174,'OPERATIONS   /   DIMENSIONS',14,accent)
 for(const [i,r] of rows.entries()){
  const top=192+i*pitch,y=top+pitch/2
  art+=line([45,top],[954,top])+toolIcon(r,70,y)+label(113,y+6,r.name,19,navy,true,245)+
   label(376,y-3,r.job,17,navy,true,570)+label(376,y+19,r.detail,16,grey,false,570)
 }
 const bottom=192+rows.length*pitch
 art+=line([45,bottom],[954,bottom])
 if(marking)art+=idSection(marking,bottom+23)+line([45,bottom+106],[954,bottom+106])
 for(const [i,s] of footer.entries())art+=label(45,last+26*i,s,16,s===warning?accent:navy,s===warning||s===check,900)
 add('Tooling','Suggested tooling',summary+'    /    '+context+'    /    Confirm against your tool library.',art)
 return rows.some(r=>r.kind==='ball')
}

function cncHandoff(d,plan,add){
 const {bins}=plan,n=bins.length,count=bins.reduce((s,b)=>s+b.items.length,0)
 const intro='01 - CNC    /    '+plural(n,'sheet')+'    /    '+plural(count,'piece')+'    /    STEP and DXF use millimeters. Program toolpaths in CAM.'
 const anchors=[
  ['Stock and faces','Open Setup data / setups.csv. Match stock size and face order to each Sheet folder.'],
  ['Coordinates','XY zero is the lower left of the working face. Z zero is the stock bottom. Grain runs along X.'],
  ['Solids','Import the finish STEP at 1:1 with its saved coordinates. Keep all groups on a sheet together.'],
  ['Features',d.numbers?'Trace ID_CENTER lines on face B. Use the DXF as supplied. Exclude REF layers from cutting.':
   'Use the matching DXF for feature locations. REF layers locate edges. Exclude them from cutting.'],
  ['Slopes','Use edge-operations.csv for endpoints, drop and run. Match the finished STEP surfaces.'],
  ['Part IDs','Use part-positions.csv to locate small parts by face, lower-left coordinates and STEP group.']
 ]
 const summary=Object.entries(kindName).map(([kind,name])=>{
  const qty=bins.reduce((total,b)=>total+b.items.filter(p=>p.kind===kind).length,0)
  return qty?plural(qty,name).toUpperCase():''
 }).filter(Boolean).join('   /   ')
 let art=mono(46,181,'CAM HANDOFF',14,accent)+mono(951,181,summary,14,grey,'end')
 anchors.forEach(([a,b],i)=>{
  const y=230+57*i
  art+=line([45,y-30],[954,y-30])+label(45,y,a,18,navy,true,168)+label(227,y,b,16,navy,false,722)
 })
 return add('CAM setup','Set up the job',intro,art+line([45,541],[954,541])+
  label(45,574,'Simulate before cutting. Check stock size, workholding, cutter reach and holder clearance.',16,navy,true,906)+
  label(45,607,openBack(d)&&!uKey(d)&&d.tiles.length>1?'Plan a separate rim setup after bonding. Use the After bonding folder for the final pockets.':'Machine each sheet once. Keep the parts grouped by tile. Use Reference files only for individual details.',16,grey,false,906))
}

function cncAssembly(d,parts,keys,add){
 const slotted=uKey(d),open=openBack(d),blocks=open&&!slotted&&blockDepth(d.thickness)>0
 const line1=slotted?'Pair the walls by ID. See key-schedule.csv in Setup data for the full list. Dry-fit each joint.':
  open?'After the ring is bonded, use the tile rim DXF in After bonding. Its outline is a reference.':
  'The seats are in the base. Fit the base with the pockets facing out.'
 const line2=slotted?[d.uCount?'Seat U-keys with both legs toward the caps.':'',d.flatCount?'Center flat keys across the seam.':''].filter(Boolean).join(' '):
  open?'The rim DXF is a top view. Reverse Y for underside-up work and register to the actual rim.':'Check the pocket positions against the underside layout before bonding the base.'
 const line3=blocks?'Bond blocks flush inside the rim. Use blocks.csv centers from the left, outside face up and cap end at top.':
  slotted?'With the walls touching, glue the keys flush to the open rims.':'Center each key across the seam and check that both halves seat flush.'
 const rows=blocks?[line3,line1,line2]:[line1,line2,line3]
 let body=rows.map((s,i)=>mono(45,188+42*i,pad(i+1),16,accent)+label(96,188+42*i,s,18,navy,i===0,854)).join('')
 // A small job can be assembled directly from the printout.
 const room=keys.length>1?9:3,links=slotted?d.plan:[]
 if(links.length&&links.length<=room){
  const pitch=keys.length>1?34:0
  for(const [i,k] of links.entries()){
   const x=45+(i%3)*306,y=322+Math.floor(i/3)*pitch
   body+=mono(x,y,k.id,15,accent)+mono(x+49,y,panelID(k.i+1,k.a.side+1)+'  +  '+panelID(k.j+1,k.b.side+1),15,navy)
  }
 }
 const example=keys.map(g=>({...g,code:g.ids[0]}))
 add('Assembly','Connect the tiles',plural(parts.length,'tile')+'   /   '+keys.map(g=>g.ids.length+' × '+g.kind).join('   /   '),
  body+panelSeats(d,example))
}

function cncPage(d,plan,surface){
 const {edges,gap}=plan.machining
 const flips=plan.bins.filter(bin=>setupFor(bin).flip).map(bin=>pad(bin.number))
 const section=(x,e,title)=>{
  const v=2*e.angle,run=e.run,k=Math.min(73/run,72/e.depth),h=k*e.depth,r=k*run
  const y=308,l=x+174
  const points=[[x,y-h],[l-r,y-h],[l,y],[x,y]]
  const side=e.side==='B'?'Inside':'Outside'
  return mono(x,176,title+'   /   '+e.id,14,accent)+
   poly(points,tones[0][0])+grain(points,tones[0][3])+
   (surface?'':poly([[l-r,y-h],[l+r,y-h],[l,y]],'#e3eef2',navy,1))+
   line([l-r,y-h],[l,y],accent,3)+line([l,y-h-15],[l,y],grey,1,true)+
   label(x,211,side+' up   /   '+e.side,15,grey,false,150)+
   label(x+264,256,round(e.angle)+'° off square',18,navy,true,169)+
   label(x+264,282,surface?'3D finish':round(v)+'° included',16,grey,false,169)+
   label(x,340,'Drop '+precise(d,e.depth)+'   /   run '+precise(d,run),16,navy,true,435)
 }
 const end=edges.find(e=>e.kind==='left'),cap=edges.find(e=>e.kind.startsWith('edge-'))
 const another=cap||edges.find(e=>e.kind==='right')
 const rows=[
  ['01   Register',flips.length?'On two-face sheets, bevel A first. Keep stock intact. Flip about X. Use the B files as supplied.':'One working face per board. Check setups.csv. B shows the inside of walls and underside of caps or bases.'],
  ['02   Rough', 'Confirm stock and retain every part through release. Rough with allowance. Leave the long points intact.'],
  ['03   Detail',uKey(d)&&d.plan?.length?'Clear slots through the walls. Check the first key and paired slots before repeating.':d.numbers?'Engrave the ID centerlines on B before part release. Use the point depth on the tooling page.':'Complete any face work while the stock is intact. Check all through cuts for early release.'],
  ['04   Finish','Match the sloped faces in STEP. Check the tooling page and verify tip clearance in CAM.'],
  ['05   Release','A full-depth slope can free a piece. Check retention on small parts. Dry-fit before bonding.']
 ]
 return section(45,end,'WALL END')+section(517,another,cap?cap.side==='B'?'CAP MITER':'TOP BEVEL':'OPPOSITE END')+
  line([45,360],[954,360])+
  rows.map(([a,b],i)=>label(45,393+i*44,a,17,navy,true,131)+label(196,393+i*44,b,16,navy,false,755)).join('')+
  label(45,615,openBack(d)&&!uKey(d)&&d.tiles.length>1?'Rim pockets need a separate setup after bonding. See the rim DXF.':
   'Part gap '+precise(d,gap)+'. Confirm the swept tool clears neighbors. REF lines locate edges, never cutter centers.',16,accent,true,907)
}
function board(d,plan,bin){
 const {items,stock,number}=bin
 const k=Math.min(408/bin.boardW,206/bin.boardH)
 const w=bin.boardW*k,h=bin.boardH*k,X=249-w/2,Y=431+h/2
 const face=move([[0,0],[w,0],[w,-h],[0,-h]],X,Y)
 const raw={kind:'Blank',stock,outline:rect(bin.boardW,bin.boardH),detail:[],setup:[]}
 let pic=finishedView(raw,[146,220,163,90])+
  mono(268,196,'RAW STOCK',14,accent)+label(268,223,precise(d,bin.boardW,bin.boardH),20,navy,true,192)+
  label(268,249,precise(d,stock)+' thick',17,grey)+
  arrow(146,278,35)+mono(268,305,plural(items.length,'blank').toUpperCase(),15,accent)+
  solid(move(face,0,8),face,['#fcf2df','#b97845','#c98756','#eddbbe'])
 // Show the actual blank rectangles, preserving the sheet grain axis and kerf.
 for(const p of items){
  const x=X+p.x*k,y=Y-(p.y+p.h)*k
  pic+=poly(plan.cnc?p.shape.map(([a,b])=>[x+a*k,y+(p.h-b)*k]):move(rect(p.w*k,p.h*k),x,y),rowColors[p.kind],ink,.47)
 }
 pic+=mono(44,578,'GRAIN',14,grey)+go(99,573,86)+label(216,578,(plan.cnc?'Part gap  ':'Kerf  ')+precise(d,plan.gap),16,navy,true)+
  label(44,609,(plan.cnc?'Face A':'Face up')+'   /   '+(plan.grain||'vertical')+' wall grain   /   '+(bin.lumber?'Board ':'Sheet ')+number+' of '+plan.bins.length,15,grey)
 return pic
}
// The drawing and labels share the packed stock axes, including grain turns.
// Each row describes a set of identical rectangles, never a cutting sequence.
function dimension(a,b,text){
 const [x,y]=a,[u,v]=b,vertical=x===u
 const tick=([i,j])=>line([i-4,j+4],[i+4,j-4],accent,1.4)
 return line(a,b,accent,1)+tick(a)+tick(b)+mono(vertical?x-10:(x+u)/2,vertical?(y+v)/2+4:y-8,text,14,accent,vertical?'end':'middle')
}
function boardReference(d,bin,ids,add,runs){
 const strips=sawMarks(bin),vertical=bin.across
 const from=vertical?'left':'bottom'
 const axis=vertical?'Vertical':'Horizontal'
 const sheet=(bin.lumber?'Board ':'Sheet ')+pad(bin.number)+'   /   '
 const sets=batch(strips,11)
 const k=Math.min(354/bin.boardW,322/bin.boardH),w=bin.boardW*k,h=bin.boardH*k
 const X=301-w/2,Y=386+h/2
 const kerf='Kerf   '+precise(d,d.kerf??3)
 const section=i=>'R'+pad(i)
 const byId=new Map(runs.map(r=>[r.blanks[0].id,r]))
 const part=p=>ids.get(p.id).code+(byId.has(p.id)?' ×'+byId.get(p.id).blanks.length:'')
 const page=(i,a)=>a.length>1?'   ·   '+(i+1)+' of '+a.length:''
 sets.forEach((rows,i)=>{
  let art=mono(45,171,'FACE UP   /   GRAIN',14,accent)+go(226,166,77)+
   label(330,171,precise(d,bin.stock)+' stock',15,grey,false,166)+
   poly(move(rect(w,h),X,Y-h),'#f5f1ea',grey)
  const shown=new Set(rows.map(r=>r.id))
  for(const p of bin.items){
   const x=X+p.x*k,y=Y-(p.y+p.h)*k,a=p.w*k,b=p.h*k
   const code=part(p),active=shown.has(p.strip)
   art+=poly(move(rect(a,b),x,y),active?rowColors[p.kind]:'#e4e1dc',ink,.7)
   const fs=Math.min(14,a/Math.max(2.85,code.length*.64),b*.7)
   if(active&&fs>=8)art+=mono(x+a/2,y+b/2+fs*.33,code,fs,['key','pad'].includes(p.kind)?'#ffffff':navy,'middle')
  }
  for(const [j,r] of rows.entries()){
   const x=X+r.end*k,y=Y-r.end*k
   art+=vertical?line([x,Y-h-5],[x,Y+5],accent,1.6):line([X-5,y],[X+w+5,y],accent,1.6)
   const offset=(j-(rows.length-1)/2)
   if(vertical){
    const a=X+w/2+offset*Math.max(36,w/rows.length)
    art+=line([x,Y-h-5],[a,Y-h-19],accent,.8)+mono(a,Y-h-23,section(r.id),13,accent,'middle')
   }else{
    const b=Y-h/2-offset*Math.max(18,h/rows.length)
    art+=line([X+w+5,y],[X+w+14,b],accent,.8)+mono(X+w+17,b+4,section(r.id),13,accent)
   }
  }
  art+=box(X-3,Y-3,6,6,ink)+mono(X-8,Y+14,'0',14,navy,'end')+
   dimension([X,Y+35],[X+w,Y+35],precise(d,bin.boardW))+dimension([X-19,Y-h],[X-19,Y],precise(d,bin.boardH))
  art+=mono(538,171,'STRIP',14)+mono(626,171,'MARK  /  '+unit(d).toUpperCase(),14,accent)+mono(739,171,'WIDTH',14)+mono(840,171,'PATTERNS',14)
  rows.forEach((r,j)=>{
   const y=207+j*34,parts=[...new Set(r.cuts.map(part))]
   art+=line([538,y-21],[950,y-21])+mono(538,y,section(r.id),15,navy)+label(626,y,tapeMark(r.end,d.inch),18,accent,true,105)+
    label(739,y,roughMark(r.width,d.inch),16,navy,false,96)+label(840,y,parts.length>3?parts.length+' patterns':parts.join(' '),14,grey,false,111)
  })
  art+=label(45,615,kerf+' included. Kerf beyond the mark, away from zero.',16,navy,true,466)+
   label(538,615,'~ marks use a little of the spare trim.',15,grey,false,417)
  add('Stock',sheet+'Blank layout'+page(i,sets),axis+' strips. Reference the '+from+' edge at zero. Strike the cut lines and label all blanks before breakdown.',art,
   {stock:rows.flatMap(row=>row.cuts.map(p=>p.id))})
 })

 // Reuse a mark list only when every blank, pattern and position agrees.
 const groups=new Map()
 for(const s of strips){
  const signature=JSON.stringify([round(s.width),s.cuts.map(p=>[part(p),round(p.end),round(p.width),round(p.length)])])
  if(!groups.has(signature))groups.set(signature,{...s,refs:[]})
  groups.get(signature).refs.push(section(s.id))
 }
 // Show a strip as a horizontal tape, with the retained edge directly
 // under its mark. A partial row never acquires a new zero. Long strips
 // wrap at a part boundary, with absolute marks continuing on the next row.
 const cards=[],span=vertical?bin.boardH:bin.boardW
 for(const s of groups.values())for(const refs of batch(s.refs,7)){
  const chunks=batch(s.cuts,6)
  chunks.forEach((cuts,i)=>cards.push({...s,refs,rows:cuts,offset:i*6}))
 }
 const pages=batch(cards,4)
 pages.forEach((cards,i)=>{
  let art=mono(45,166,'STRIP   /   WIDTH × LENGTH',13,grey)+
   mono(345,166,'MARK FROM ZERO   /   '+unit(d).toUpperCase(),14,accent)+
   mono(951,166,'PATTERN   /   ROUGH WIDTH × LENGTH',13,grey,'end')
  cards.forEach((s,j)=>{
   const y=186+j*103,first=s.offset===0,last=s.offset+s.rows.length===s.cuts.length
   const end=s.rows.at(-1).end,tail=last?Math.max(0,span-end):0
   // Minimum readable width for a small blank. Keep short waste visible.
   const A=258,B=949,kerfW=6,room=B-A-kerfW*(s.rows.length-1)
   const waste=last?tail>1e-5?Math.min(158,Math.max(23,tail/span*room)):0:46
   const extra=room-waste,base=Math.min(108,extra/s.rows.length)
   const total=s.rows.reduce((n,p)=>n+p.length,0)
   art+=line([45,y-9],[954,y-9])+
    label(45,y+15,s.refs.slice(0,4).join('  '),16,navy,true,176)+
    (s.refs.length>4?label(45,y+35,s.refs.slice(4).join('  '),16,navy,true,176):'')+
    label(45,y+58,roughSize(d,s.width,span),16,navy,false,181)+
    label(45,y+78,(s.refs.length>1?'Each strip':'Strip')+(first&&last?'':'   /   marks '+(s.offset+1)+'-'+(s.offset+s.rows.length)),13,grey,false,181)
   const top=y+29,bottom=top+47
   let a=A
   if(first)art+=mono(A,y+15,'0',16,navy,'middle')+line([A,y+19],[A,bottom+3],navy,3)
   else art+=mono(A,y+15,'CONT.',12,grey,'middle')+line([A,top],[A,bottom],grey,1,true)
   for(const [k,p] of s.rows.entries()){
    const w=base+(extra-base*s.rows.length)*p.length/total,e=a+w
    const dark=['key','pad'].includes(p.kind),color=dark?'#ffffff':navy
    const kept=roughMark(p.width,d.inch)+' × '+roughMark(p.length,d.inch)
    art+=box(a,top,w,47,rowColors[p.kind])+
     mono((a+e)/2,top+18,part(p),Math.min(15,(w-6)/(.61*part(p).length)),color,'middle')+
     mono((a+e)/2,top+36,kept,Math.min(14,(w-5)/(.61*kept.length)),color,'middle')
    // Never imply that a finished end of a board needs an extra saw cut.
    const endEdge=last&&k===s.rows.length-1&&tail<1e-5
    const mark=tapeMark(p.end,d.inch)
    art+=mono(e,y+15,mark,Math.min(17,89/(.61*mark.length)),endEdge?navy:accent,e>917?'end':'middle')+
     line([e,y+19],[e,bottom+3],endEdge?navy:accent,2)+
     poly([[e-4,top-6],[e+4,top-6],[e,top]],endEdge?navy:accent,endEdge?navy:accent,.1)
    a=e+kerfW
   }
   const x=a-kerfW
   if(waste>0){
    art+=box(x+kerfW,top,waste-kerfW,47,'#eeeae3')
    if(waste>62)art+=mono((x+B)/2,top+28,'OFFCUT',12,grey,'middle')
    else if(!last)art+=go(x+9,top+24,30)
   }
  })
  art+=label(45,611,kerf+' included. Orange marks the finished side of the kerf.',15,navy,true,474)+
   label(541,611,runs.length?'Grey = offcut. Keep each key strip whole. Sizes govern.':'Grey = offcut. Use the marked sizes. Diagram is schematic.',14,grey,false,413)
  add('Stock',sheet+'Crosscut marks'+page(i,pages),
   (vertical?'Register the original bottom end at zero. ':'Register the original left end at zero. ')+'Lay out all crosscuts from that end. Label each blank by ID.',art)
 })
}
function cutRows(d,rows){
 return mono(494,184,'BLANK',14)+mono(642,184,d.sheetMode==='cnc'?'WIDTH × HEIGHT':'ROUGH W × H',14)+mono(948,184,'QTY',14,grey,'end')+
 rows.map(({kind,count,w,h,patterns,qty},i)=>{
  const y=201+i*51
  const refs=[...patterns].sort()
  return line([494,y],[951,y])+box(495,y+11,12,12,rowColors[kind])+label(516,y+23,count?'Strip of '+count:kindName[kind],16,navy,true,120)+
   label(642,y+23,d.sheetMode==='cnc'?precise(d,w,h):roughSize(d,w,h),16,navy,false,247)+mono(948,y+23,qty,17,navy,'end')+
   mono(516,y+42,refs.length<=8?refs.join('  '):refs.length+' profiles   /   See pattern index',13,grey)
 }).join('')
}
// A wall pattern is the finished part. Its square blank is already on the
// stock page. Use an outside elevation and an independent top section.
function wallProfiles(d,rows,bevel,shared=false){
 const pitch=Math.min(203,423/rows.length)
 let art=mono(45,173,'PATTERN',14)+mono(202,173,'FINISHED FACE',14)+mono(447,173,'END MITERS',14)+mono(675,173,'DETAILS',14)
 rows.forEach((g,i)=>{
  const y=189+(i+.5)*pitch
  const {outline,w,h,stock,setup}=g,[a,b,grainDir,seat,drop]=setup
  const f=fit(outline.map(([x,z])=>[x,-z]),285,y-12,165,pitch-63)
  const at=([x,z])=>f([x,-z]),face=outline.map(at)
  const slot=g.kind==='Slotted wall'
  const ends=[[0,0],[w,0],[w-stock*Math.tan(b*Math.PI/180),stock],[stock*Math.tan(a*Math.PI/180),stock]]
  const plan=fit(ends,519,y-10,167,52)
  const angle=v=>+v.toFixed(2)+'°'
  const desc=Math.abs(a-b)<1e-6?angle(a)+' both ends':angle(a)+' L   /   '+angle(b)+' R'
  art+=line([45,y-pitch/2],[953,y-pitch/2])+mono(45,y-36,g.code,17,accent)+
   label(45,y-9,g.kind,18,navy,true,138)+label(45,y+17,shared?'See table below':'Qty   '+g.ids.length,16,navy,true)+
   label(45,y+43,precise(d,stock)+' stock',15,grey,false,138)+
   poly(face,slot?tones[1][0]:tones[0][0])+grain(face,slot?tones[1][3]:tones[0][3],grainDir==='up')+
   label(194,y+pitch/2-13,bench(d,w,h),16,navy,true,209)+
   poly(ends.map(([x,z])=>plan([x,stock-z])),tones[0][0])+
   label(434,y+pitch/2-13,desc,15,navy,true,205)
  const notes=[]
  if(slot){
   const left=outline[1][0],depth=outline[2][1],right=outline.at(-4)[0],center=(left+right)/2
   const [x,bottom]=at([center,0]),[,z]=at([center,depth])
   art+=line([x,bottom+6],[x,z-9],accent,1,true)
   for(let j=1;j<face.length-4;j++)art+=line(face[j],face[j+1],accent,2.3)
   notes.push('Slot   '+precise(d,right-left,depth),Math.abs(center-w/2)<1e-5?'Center on the wall midpoint':'Center   '+precise(d,center)+' from left')
  }else if(seat!=null){
   const [x,z]=at([seat,0])
   art+=line([x,z],[x,z-Math.min(17,h*f.k*.6)],accent,2.4)
   notes.push('Rim pocket after glue-up','Center   '+precise(d,seat)+' from left')
  }else notes.push('Plain bottom edge')
  notes.push('Inside length   '+bench(d,ends[2][0]-ends[3][0]),'Grain   '+grainDir)
  if(drop)notes.push('Top miter   45°'+(bevel?'   /   '+bevel.id:''))
  notes.forEach((v,j)=>art+=label(675,y+5+(j-(notes.length-1)/2)*23,v,16,j?grey:navy,!j,280))
 })
 return art
}

// The cap and its template share the same outside polygon, including inset
// lids. Mirror the first quadrant only for regular even-sided footprints.
function capProfiles(d,rows){
 const pitch=rows.length===1?429:220
 let art=''
 rows.forEach((g,i)=>{
  const y=182+(i+.5)*pitch,big=rows.length===1
  const {w,h,outline,stock,detail}=g,n=outline.length
  const [[l],[b]]=bounds(outline)
  const points=outline.map(([x,z])=>[x-l,z-b])
  const k=Math.min((big?325:200)/w,(big?278:155)/h),X=(big?284:247)-w*k/2,Y=y+h*k/2
  const at=([x,z])=>[X+x*k,Y-z*k]
  const left=big?533:487
  art+=line([45,y-pitch/2],[951,y-pitch/2])+poly(rect(w,h).map(at),'#f7f1e7',grey,.85)+
   poly(points.map(at),tones[0][0])+grain(points.map(at),tones[0][3])
  if(detail.length)art+=poly(detail[0].map(([x,z])=>at([x-l,z-b])),tones[1][0],ink,.8)
  for(const p of points){
   const [x,z]=at(p)
   art+=box(x-2.6,z-2.6,5.2,5.2,ink)
  }
  const texts=[]
  if(n===6){
   const inset=points[0][0],half=points[2][1]
   const [u,v]=at([inset,h]),[a,c]=at([0,half])
   art+=line([u,v],[u,v-24],accent,.8,true)+line([X,v],[X,v-24],accent,.8,true)+
    dimension([X,v-16],[u,v-16],'A')+line([a-24,c],[a,c],accent,.8,true)+
    line([a-24,Y],[a,Y],accent,.8,true)+dimension([a-16,c],[a-16,Y],'B')
   const tick=Math.round(inset*32/25.4)*25.4/32
   const mark=sawInches(d)&&Math.abs(tick-inset)>.00006&&tick>0?'~'+inches(tick)+' in':bench(d,inset)
   texts.push('A    '+mark+' from each end, top and bottom','B    '+bench(d,half)+' up each side   /   midpoint')
   const [mx,my]=at([w/2,h/2])
   art+=line(at([0,h/2]),at([w,h/2]),ink,1,true)+line(at([w/2,0]),at([w/2,h]),ink,1,true)
   for(const j of [0,1])art+=line(at(points[j]),at(points[j+3]),accent,1.4)
   if(big){
    const arc=Array.from({length:10},(_,i)=>[mx+Math.sin(i*Math.PI/54)*40,my-Math.cos(i*Math.PI/54)*40])
    arc.slice(1).forEach((p,i)=>art+=line(arc[i],p,accent,1.1))
    art+=mono(mx+14,my-48,'30°',13,ink,'middle')+box(mx-3,my-3,6,6,ink)+mono(mx-22,my+15,'O',14,ink,'middle')
    const side=bench(d,w/2)
    texts.push(side.includes('~')?'Center layout   /   Set the flats '+bench(d,h)+' apart.':'Center layout   /   Radius '+side+' to all tips.',
     'Through O, mark 30° either side of vertical.',
     side.includes('~')?'Take the radius from O to one flat intersection.':'Mark four corners on those lines at that radius.',
     'Swing the same radius to both sides of O.')
   }else {
    art+=box(mx-2,my-2,4,4,ink)
    texts.push('From center, 30° off vertical locates four corners.',
     'Swing that radius to the horizontal centerline.')
   }
  }else if(n===3){
   texts.push('Apex at the midpoint of the top edge','Base spans the full bottom edge')
  }else if(n===4)texts.push('Square blank   /   no corner cuts')
  else if(n===8){
   const inset=points[0][0],[u,v]=at([inset,h])
   art+=dimension([X,v-16],[u,v-16],'A')+dimension([X-17,v],[X-17,v+inset*k],'A')
   texts.push('A    '+bench(d,inset)+' along both edges at each corner','Four equal 45° corner cuts')
  }
  else {
   const corner=points.filter(([x,z])=>x<=w/2+1e-5&&z>=h/2-1e-5).sort((a,b)=>b[1]-a[1])
   corner.forEach(([x,z],j)=>{
    const name=String.fromCharCode(65+j),[u,v]=at([x,z])
    art+=mono(u-9,v-6,name,14,accent,'middle')
    texts.push(name+'    '+(x<1e-5?'Left edge   /   '+bench(d,h-z)+' down':h-z<1e-5?'Top edge   /   '+bench(d,x)+' from left':bench(d,x)+' from left   /   '+bench(d,h-z)+' down'))
   })
   texts.push('Mirror marks across both centerlines')
  }
  const info=lid(d)==='miter'?'45° perimeter miter   /   outside face long':lid(d)==='inset'?'Flush inset   /   square edges':detail.length?'Bevel   '+precise(d,d.bevel_width,d.bevel_height)+' wide × high':'Full cap   /   square edges'
  const step=big?(n===6?32:37):23,top=y-(texts.length+3)*step/2+5
  art+=mono(left,top,g.code,16,accent)+mono(left+58,top,'/   '+plural(g.ids.length,'cap'),16,accent)+
   label(left,top+step,(n===6?'Tip span × flats   ':'Blank   ')+bench(d,w,h),big?22:17,navy,true,397)+
   label(left,top+2*step,precise(d,stock)+' stock   /   '+n+' sides at   '+bench(d,Math.hypot(points[1][0]-points[0][0],points[1][1]-points[0][1])),16,grey,false,404)
  texts.forEach((text,j)=>art+=label(left,top+(3+j)*step,text,big?17:16,n===6&&j===2?accent:navy,n!==6||j<3,413))
  art+=label(left,top+(texts.length+3)*step,info,16,grey,false,405)
  if(big){
   art+=mono(X+w*k/2,Y+24,'S01',14,grey,'middle')
   if(lid(d)==='miter'||detail.length){
    const miter=lid(d)==='miter',rise=miter?stock:d.bevel_height,run=miter?stock:d.bevel_width
    const z=top+(texts.length+3)*step+25,scale=Math.min(40/stock,68/run)
    const edge=miter?[[0,0],[87,0],[87-stock*scale,stock*scale],[0,stock*scale]]:[[0,0],[87-run*scale,0],[87,rise*scale],[87,stock*scale],[0,stock*scale]]
    art+=poly(move(edge,left,z),tones[0][0])+line(...move(edge.slice(1,3),left,z),accent,2)+
     mono(left+108,z+24,'EDGE SECTION',13,grey)+finishedView(g,[left+319,z+17,107,63])
   }
  }
 })
 return art
}
function profile(d,g,y){
 const {w,h,outline,kind,detail}=g
 const key=kind.includes('key')
 const [[left,right],[low,high]]=bounds(outline)
 const k=Math.min(124/w,(kind==='Cap'&&lid(d)==='miter'?77:86)/h)
 const at=([x,z])=>[435+(x-(left+right)/2)*k,y-(z-(low+high)/2)*k-3]
 const block={kind:'Blank',stock:g.stock,detail:[],setup:[],outline:rect(w,h)}
 let art=finishedView(block,[239,y-3,135,103])+go(319,y,31)
 const bodyColor=tones[1],front=outline.map(at)
 art+=key?finishedView(g,[435,y-3,135,103]):poly(front,bodyColor[0])+grain(front,bodyColor[3])
 const info=[]
 if(kind==='Cap'){
  info.push(({miter:'45° perimeter miter',overlay:'Full cap',inset:'Inset cap'})[lid(d)])
  if(detail.length){
   const center=detail[0].map(at)
   art+=poly(center,tones[0][0],ink,.9)+grain(center,tones[0][3])
   // Enlarged section at the face edge, with the exterior to the right.
   const sx=953,sy=y-39,zoom=24/Math.max(d.bevel_width,d.bevel_height)
   const step=zoom*d.bevel_height,clip=zoom*d.bevel_width
   art+=poly([[sx-54,sy],[sx-clip,sy],[sx,sy+step],[sx,sy+38],[sx-54,sy+38]],tones[0][0])+
    line([sx-clip,sy],[sx,sy+step],accent,2.6)+mono(sx-28,sy+57,'DETAIL',12,grey,'middle')
   info.push('Bevel   '+precise(d,d.bevel_width,d.bevel_height)+' wide × high')
   if(d.layout==='voronoi')info[1]='Variable bevel   /   '+precise(d,d.bevel_height)+' high'
  }
  if(lid(d)==='miter'){
   art+=poly([[899,y-39],[953,y-39],[916,y-2],[899,y-2]],tones[0][0])+
    line([953,y-39],[916,y-2],accent,2.6)+mono(926,y+18,'DETAIL',12,grey,'middle')
  }
  info.push('Face up   /   '+g.ids[0]+(g.ids.length>1?' and matching caps':''))
 }else if(kind==='Base'||kind==='Solid blank'){
  for(const q of detail)art+=poly(q.map(at),ink,ink,.5)
  info.push('Underside   /   '+plural(detail.length,'pocket'))
  if(detail.length)info.push('Depth   '+precise(d,keyDepth(d)))
  if(kind==='Solid blank')info.push(g.ids.length<=8?g.ids.join('   '):'See Letter index for all '+g.ids.length+' IDs')
 }else if(kind==='U-key'){
  const f=fork(d)
  info.push('Opening   '+precise(d,f.gap,f.prong)+' wide × deep','Bridge   '+precise(d,f.web))
 }else if(kind==='Flat key'||kind==='Straight key'){
  info.push(kind==='Straight key'&&d.sheetMode==='cnc'?'Corner radius   '+precise(d,1.8):'Rectangular section','No notch   /   full stock thickness')
 }else if(kind==='Backing block'){
  info.push('Flush with inside rim','Pocket shared with wall')
 }else info.push('Profile   /   '+g.code,'Waist centered on seam')
 return art+info.map((v,i)=>label(550,y-(info.length-1)*11+i*22+5,v,16,i?grey:navy,!i,kind==='Cap'&&detail.length?330:399)).join('')
}
function profileRows(d,rows){
 return mono(45,170,'PATTERN',14)+mono(181,170,d.method==='panel'&&d.sheetMode!=='cnc'?'TRIM TO':'BLANK',14)+mono(377,170,'FINISHED',14)+mono(550,170,'PROFILE DETAILS',14)+
 rows.map((g,i)=>{
  const y=258+i*147
  return line([45,y-71],[951,y-71])+mono(45,y-39,g.code,16,accent)+label(45,y-12,lotName(g),17,navy,true,118)+
   label(45,y+14,'Qty   '+g.ids.length,17,navy,true)+label(45,y+40,precise(d,g.stock)+' stock',14,grey,false,112)+
   profile(d,g,y)+label(176,y+61,measure(d,[g.w,g.h],g.kind.includes('key')||g.kind==='Backing block'),15,navy,true,183)
 }).join('')
}

function mapArt(d,parts,seams,step,area,front=false){
 const sign=front||parts[0].tabs?-1:1,points=t=>move(t.points,t.x,t.y).map(([x,y])=>[x,y*sign])
 const f=fit(parts.flatMap(points),...area)
 let out=''
 for(const t of parts){
  const i=t.i,live=step?.added.includes(i),seen=front||step.done.has(i)
  const pts=points(t).map(f),[x,y]=f([t.x,sign*t.y])
  const mark=Math.min(21,t.flat*f.k/(1.65+String(i+1).length*.7))
  const color=front?tones[i%2][0]:live?'#ffd496':seen?'#f4e7d5':'#f5f8fb'
  const shape=poly(pts,color,live?accent:seen?ink:'#c8d4df',live?2.5:1)+
    (seen?mono(x,y+.31*mark,i+1,mark,live?accent:navy,'middle'):'')
  out+=shape
  if(live&&d.method==='panel'&&!t.joints){
   // Place a short edge tick just inside S01 without covering a central key.
   const [a,b]=pts
   const tick=k=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k].map((v,j)=>v*.87+.13*(j?y:x))
   out+=line(tick(.12),tick(.36),ink,3)
  }
 }
 if(!front&&!parts[0].tabs)for(const k of step.keys){
  const {x,y,a,flat}=seams[k],[u,v]=f([x,y])
  // Symbols are independent of cutter size. An outline identifies a flat key.
  const r=Math.max(3,Math.min(13,f.k*seams[k].size*.13))
  const uv=([i,j])=>[u+r*(i*Math.cos(a)-j*Math.sin(a)),v+r*(i*Math.sin(a)+j*Math.cos(a))]
  const symbol=flat?[[-.75,-.48],[.75,-.48],[.75,.48],[-.75,.48]]:uKey(d)?[[-1,-.48],[1,-.48],[1,.48],[-1,.48]]:straight(d)?[[-1,-.41],[1,-.41],[1,.41],[-1,.41]]:[[-1,-.6],[0,-.28],[1,-.6],[1,.6],[0,.28],[-1,.6]]
  out+=poly(symbol.map(uv),flat?'#ffffff':accent,accent,1.6)+(flat?line(uv([0,-.37]),uv([0,.37]),accent,1.8):'')
 }
 return out
}

function placement(d,parts,seams,step,all=parts,pack){
 if(parts[0].tabs)return mapArt(d,parts,seams,step,[333,399,545,407])+line([625,195],[625,610])+
  label(658,204,'Lower in this order',20,navy,true)+step.added.map((i,j)=>{
   const t=all[i],y=251+42*j
   return mono(658,y,pad(t.install),15,grey)+label(701,y,tileID(i),19,accent,true)+label(776,y,size(d,t.h)+' tall',16,grey,false,170)
  }).join('')+label(658,523,'Finished face up',18,navy,true)+
  label(658,551,'Amber tiles go in now.',15,grey)+label(658,575,'Pale tan tiles stay in place.',15,grey)+
  label(658,599,'Lift in reverse order to disassemble.',15,grey)
 let rows=''
 for(const [j,{i,anchor,keys}] of step.placements.entries()){
  const y=250+j*46
  rows+=label(658,y,tileID(i),17,navy,true)+label(728,y,anchor===undefined?'Start':tileID(anchor),16,grey)
  if(pack)rows+=label(867,y,pack(i),14,ink,true,87)
  if(keys.length){
   rows+=label(pack?807:820,y,pack?keys.length:plural(keys.length,'key'),15,navy)
   if(d.method==='panel')rows+=label(658,y+17,placementKeys(seams,keys),14,grey,false,295)
  }
 }
 return mapArt(d,parts,seams,step,[333,399,545,407])+line([625,195],[625,610])+
  label(658,210,'Add',16,accent,true)+label(728,210,'Beside',16,accent,true)+
  (pack?label(807,210,'Keys',16,accent,true)+label(867,210,'Pack',16,accent,true):label(820,210,'Fit',16,accent,true))+rows+
  label(658,546,'Underside up',18,accent,true)+label(658,570,"Fit each row's keys before the next tile.",15,grey,false,297)+
  label(658,594,'Amber = new. Tan = in place.'+(d.method==='panel'&&!parts[0].joints?' Tick = S01.':''),14,grey,false,297)+
  (step.keys.some(k=>seams[k].flat)?label(658,615,'* Flat key (outlined).',14,grey):'')
}

function placementKeys(seams,keys){
 return keys.map(k=>seams[k].id+(seams[k].flat?'*':'')).join('  ')
}

function assemblyRows(d,parts,ids,diagram){
 const builds=new Map()
 for(const t of parts){
  const id=t.i+1,cap=ids.get('C'+id).code,baseID=ids.get('B'+id)?.code
  const patterns=t.points.map((_,i)=>ids.get(panelID(id,i+1)))
  const wallIDs=patterns.map(g=>g.code)
  const key=JSON.stringify([cap,baseID,wallIDs,t.h])
  if(!builds.has(key))builds.set(key,{cap,baseID,wallIDs,patterns,h:t.h,tiles:[],t})
  builds.get(key).tiles.push(tileID(t.i))
 }
 return [...builds.values()].flatMap(row=>batch(row.tiles,6).flatMap(tiles=>batch(row.wallIDs,diagram?row.wallIDs.length:10).map((walls,i)=>({...row,tiles,walls,start:i*10}))))
}
// The same S01-down top view as the cap and ring template. Short bars
// identify the walls with through-slots even on a black-and-white print.
function slotSchedule(d,rows){
 const pitch=Math.min(134,428/rows.length)
 let art=mono(46,175,'TOP VIEW',14)+mono(164,175,'TILE IDs',14)+mono(365,175,'TOTAL H',14)+mono(466,175,'CAP',14)+mono(561,175,'WALL PATTERN   /   SIDES',14)
 for(const [i,{tiles,h,cap,patterns,t}] of rows.entries()){
  const y=187+pitch*(i+.5),{rotate}=cutFrame(t)
  const points=t.points.map(rotate).map(([x,z])=>[x,-z])
  const ring=points.map(fit(points,86,y,79,pitch-24))
  art+=line([45,y-pitch/2],[955,y-pitch/2])+poly(ring,'#fcf1db',ink,1.4)
  const codes=new Map()
  patterns.forEach((g,j)=>{
   if(!codes.has(g.code))codes.set(g.code,{name:g.kind==='Slotted wall'?'Slotted':'Plain',sides:[]})
   codes.get(g.code).sides.push('S'+pad(j+1))
   if(g.kind!=='Slotted wall')return
   const a=ring[j],b=ring[(j+1)%ring.length],at=u=>a.map((v,k)=>v*(1-u)+b[k]*u)
   art+=line(at(.12),at(.88),accent,5)
  })
  const ids=batch(tiles,3)
  ids.forEach((group,j)=>art+=mono(164,y+5+(j-(ids.length-1)/2)*20,group.join('  '),15,navy))
  art+=label(365,y+5,size(d,h),16,navy,true,90)+mono(466,y+5,cap,15,navy)
  ;[...codes].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([code,{name,sides}],j)=>{
   const z=y+5+(j-(codes.size-1)/2)*23,col=name==='Slotted'?accent:navy
   const desc=sides.length===t.n?'All '+t.n+' sides':sides.length>6?sides.map(s=>+s.slice(1)).join(', '):sides.join(' ')
   art+=mono(561,z,code,15,col)+label(625,z,name,16,col,true)+mono(709,z,desc,Math.min(15,398/desc.length),col)
  })
 }
 return art
}
function schedule(d,rows){
 return mono(46,178,'TILE IDs',14)+mono(320,178,'HEIGHT',14)+mono(425,178,openBack(d)?'CAP':'CAP / BASE',14)+mono(572,178,'WALL PATTERNS BY SIDE',14)+
 rows.map(({tiles,h,cap,baseID,walls,start},i)=>{
  const y=191+i*39
  const counts=new Map()
  walls.forEach((v,i)=>{
   if(!counts.has(v))counts.set(v,[])
   counts.get(v).push(start+i+1)
  })
  const text=counts.size===1?walls.length+' × '+walls[0]+'   /   S'+pad(start+1)+' to S'+pad(start+walls.length):
   counts.size===2?[...counts].map(([code,sides])=>code+'  S'+sides.join(',')).join('     '):
   'S'+pad(start+1)+'   '+walls.join(' ')
  return line([45,y],[955,y])+mono(46,y+29,tiles.join('  '),14,navy)+label(320,y+29,size(d,h),15,navy,true,97)+
    mono(425,y+29,cap+(baseID?' / '+baseID:''),15,navy)+mono(572,y+29,text,Math.min(14,619/text.length),navy)
 }).join('')
}
// The sheet, run marker and booklet all use the same unrounded packing.
// Group setups across stock, retaining the board axes and each strip's origin.
// The stop measures the retained blank. Pitch includes the saw and is used
// for the illustration and marker only, never as a stop dimension.
// Shop drawings use the same paths, register edges and hole centers as
// the actual STL. The split view shows the blank before and after transfer.
const jigColor=['#94d7d0','#448e8c','#387674','#ffffff']
function markerPic(j,cx,cy,iso){
 const [w,h]=j.wood
 const shape=j.ends?[[0,0],[w,0],[w-j.ends[1],h],[j.ends[0],h]]:rect(w,h)
 const lift=Math.max(w,h)*.16
 const depth=j.ends?Math.min(w*.45,36):j.stock
 const plane=(p,z)=>iso?project(p,z):[p[0],-p[1]]
 const atZ=(p,z)=>p.map(a=>plane(a,z))
 const f=fit([...atZ(shape,-depth),...atZ(j.path,lift+j.height)],cx,cy,iso?196:185,110)
 const pts=(path,z=0)=>atZ(path,z).map(f)
 const point=(p,z=0)=>f(plane(p,z))
 const surface=pts(shape)
 let art=iso?solid(pts(shape,-depth),surface,tones[0],true,.9):poly(surface,tones[0])
 const dot=([x,y],r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
 if(iso){
  // Registration tabs beneath the lifted plate, in its working orientation.
  const [x,y]=j.guide?[j.guide[0][0]-1,j.guide.at(-1)[1]-1]:j.path[2]
  const lips=j.fences||[[-3,2,3,y-2],[2,-3,x-2,3]]
  for(const [u,v,a,b] of lips){
   const strip=move(rect(a,b),u,v)
   art+=solid(pts(strip,lift-j.lip),pts(strip,lift),jigColor,false,.85)
   const pos=[u+a/2,v+b/2]
   art+=line(point(pos,lift-j.lip),point(pos,-j.lip),grey,1,true)
  }
  art+=solid(pts(j.path,lift),pts(j.path,lift+j.height),jigColor,false,.95)
  if(j.window)art+=poly(pts(j.window,lift+j.height),tones[0])
  for(const [a,b] of j.dashes||[])art+=line(point(a,lift+j.height),point(b,lift+j.height),'#174f4b',1.1)
  for(const p of j.targets){
   const o=point(p,lift+j.height)
   art+=dot(o,Math.max(2.5,Math.min(3.7,1.2*f.k)),'#174f4b')+dot(o,1.35,'#ffffff')
  }
 }else{
  const paths=markerLines(j)
  for(const path of paths)for(let i=1;i<path.length;i++)art+=line(point(path[i-1]),point(path[i]),accent,1.7)
  for(const p of j.targets)art+=dot(point(p),Math.max(1.5,Math.min(3,1.05*f.k)),navy)
  if(!j.ends){
   const [x,y]=point([0,0])
   art+=line([x-4,y-12],[x-4,y+4],'#287a77',2.6)+line([x-4,y+4],[x+12,y+4],'#287a77',2.6)
  }
 }
 return art
}
function markerPages(d,jigs,add){
 const tools=jigs.filter(j=>j.wood)
 if(!tools.length)return
 // A single demonstration per operation. Link all variant IDs to the
 // correct operation without filling dozens of pages with identical moves.
 const pages=batch(['strip','cap','slot','uStrip','notch','setup','profile'].map(type=>
  tools.filter(j=>(j.type==='strip'&&j.outlines[0].length===8?'uStrip':j.type)===type)
 ).filter(g=>g.length),3)
 const copy={
  cap:['Cap corners','Rough blank, outside face up.','Prick corners. Short slots are optional pencil guides.','Lift off. Rule lines through the corner marks.'],
  strip:['Key strip','Whole strip, as shown on the board map.','Square each center dot across the strip.','Keep the reference end. Allow for kerf beyond the line.'],
  slot:['Wall slot','Trimmed wall, outside up. Open rim toward you.','Join the two dots and square both down to the rim.','Mark slotted walls only, before cutting the miters.'],
  notch:['Key opening','Trimmed key, open end toward you.','Join the dots and square both down to the near edge.','Turn the key end for end to match the profile page.'],
  setup:['Cap corner gauge','Trim the blank to its finished rectangle.','Seat both lips at the waste corner. Check the slope.','Mark all corners before cutting. Lift the gauge clear.'],
  profile:['Wall end check','After mitering, view the open rim end-on.','Seat both tabs on the outside face. Match one long point.','Check the other tip and both slopes before repeating.']
 }
 pages.forEach((rows,i)=>{
  let art=mono(45,173,'PRINTED JIG',14)+mono(205,173,'LIPS DOWN',14)+mono(422,173,'ON THE WOOD',14)+mono(624,173,'REFERENCE EDGES',14)
  rows.forEach((variants,r)=>{
   const j=variants[0],y=257+r*142
   const [title,first,second,third]=copy[j.type]
   const refs=j.pattern?[j.pattern]:j.refs
   const example=refs.length<=3?refs.join('  '):refs[0]+' + '+(refs.length-1)+' more'
   const notchRun=j.type==='strip'&&j.outlines[0].length===8
   const last=notchRun?'Paired dots mark both inside corners of each U.':third
   art+=line([45,y-67],[951,y-67])+mono(45,y-32,j.id,17,accent)+
    label(45,y-7,notchRun?'U-key strip':title,17,navy,true,140)+label(45,y+19,example,14,grey,false,136)+
    (variants.length>1?label(45,y+42,'+'+(variants.length-1)+' variants',14,grey,false,139):'')+
    markerPic(j,283,y,true)+go(388,y,23)+markerPic(j,516,y,false)+
    label(624,y-42,first,15,navy,true,329)+label(624,y-14,second,15,navy,false,329)+
    label(624,y+10,last,15,grey,false,329)+label(624,y+40,(j.ends?'Outside × stock   ':j.type==='slot'?'Example wall   ':'Blank   ')+bench(d,...j.wood),15,navy,true,329)
  })
  art+=label(45,627,'First check on scrap. Remove the jig before cutting. Match J and P numbers in Jig bench for other sizes.',15,navy,true,901)
  add('Profiles','Printed jigs   /   '+(rows.some(v=>v[0].targets.length)?'Marking the blanks':'Checks and alternatives')+(pages.length>1?'   ·   '+(i+1)+' of '+pages.length:''),
   rows.some(v=>v[0].targets.length)?'Register both fences at the teal corner. Prick through the jig, then strike the lines through the marks.':
    'Check the fit on a sample. Remove the gauge before any cuts. A trimmed cap blank and a rough cap blank use different references.',art,
    {aids:rows.flat().map(j=>j.id)})
 })
}
function runPages(d,runs,add){
 const groups=new Map()
 for(const run of runs){
  const k=run.code+'/'+run.vertical
  if(!groups.has(k))groups.set(k,[])
  groups.get(k).push(run)
 }
 for(const rows of groups.values()){
  const r=rows[0],{width,repeat,vertical:V,gap,stock,code}=r
  const qty=rows.reduce((n,row)=>n+row.blanks.length,0)
  const tooth=r.blanks[0].outline.length===8
  const reference=V?'bottom':'left',edge=V?'left':'bottom'
  const sample=rows.reduce((a,b)=>a.blanks.length>b.blanks.length?a:b)
  const len=sample.wood[V?1:0],cross=sample.wood[V?0:1]
  const count=sample.blanks.length
  const stopEnd=repeat*count+gap*(count-1)
  const k=Math.min(491/len,126/cross),x=61,y=279
  const at=([u,v])=>[x+(V?v:u)*k,y+(V?u-cross/2:cross/2-v)*k]
  const spec=precise(d,width)+' wide    /    '+precise(d,repeat)+' stop'
  const pos=(V?'Bottom to top':'Left to right')+' on the stock map. Keep the '+edge+' edge. Square the '+reference+' end.'
  let art=mono(45,171,'01   /   SIZE THE STRIP',14,accent)+mono(594,171,'02   /   HAND MITER BOX',14,accent)+
   label(45,200,spec,20,navy,true,496)+label(595,200,'Stop to near side of kerf',18,navy,true,358)+
   poly(rect(...sample.wood).map(at),'#f6ecda',grey)
  for(const [i,p] of sample.blanks.entries()){
   const a=x+i*(repeat+gap)*k
   const b=y+(V?-cross/2:cross/2-width)*k
   art+=box(a,b,repeat*k,width*k,tones[0][0])+poly(p.outline.map(at),tones[2][0],ink,.8)
   if(i<count-1)art+=box(a+repeat*k,b,gap*k,width*k,'#fff')
  }
  // A schematic of a hand-saw station. Keep the guide line on the waste
  // side of the stop dimension even when the supplied kerf is very small.
  const cut=764,z=266
  art+=box(x-3,y+(V?-1:1)*cross*k/2-3,6,6,ink)+
   box(589,z-18,356,18,'#c7c3ba')+box(595,z,44,64,navy)+mono(617,z+35,'STOP',12,'#ffffff','middle')+
   box(639,z,cut-639,59,tones[2][0])+box(cut+8,z,170,59,tones[0][0])+
   line([cut,z-32],[cut,z+72],accent,2)+line([cut+8,z-32],[cut+8,z+72],accent,1)+
   dimension([639,240],[cut,240],precise(d,repeat))+
   mono(701,z+34,'KEEP',14,ink,'middle')+mono(856,z+34,'STOCK',14,ink,'middle')+
   label(45,370,plural(count,'blank')+' shown   /   '+(sample.lumber?'Board ':'Sheet ')+pad(sample.sheet)+'   R'+pad(sample.strip),16,navy,true,487)+
   label(45,395,pos,15,grey,false,501)+
   label(594,370,'Use a backer and secure the strip in a carrier.',15,navy,true,360)+
   label(594,395,'Secure both sides. Use longer stock if needed.',15,grey,false,358)+
   line([45,416],[954,416])+mono(45,446,'03   /   FIRST BLANK',14,accent)+
   mono(594,446,'STRIPS   /   '+plural(qty,'key').toUpperCase(),14,accent)
  const notes=[
   'Size the strip once. Keep the full stock thickness.',
   'Set the stop with a gauge block. Cut one and check length and square.',
   'Long? Move the stop closer by the error. Short? Back it off and recut.',
   tooth?'Cut the opening in the supported blank. Check the first joint.':uKey(d)?'Dry-fit one across two sample walls before repeating.':'Dry-fit one across two pockets before repeating.',
   'Lock the stop. Leave the excess at the far end.'
  ]
  notes.forEach((s,i)=>art+=label(45,478+i*29,s,16,i===2?accent:navy,i===2,502))
  const refs=rows.map(a=>(a.lumber?'B':'S')+pad(a.sheet)+' R'+pad(a.strip)+' ×'+a.blanks.length)
  const text=batch(refs,2)
  for(const [i,chunk] of text.slice(0,4).entries())art+=mono(594,478+i*24,chunk.join('   /   '),14,navy)
  if(text.length>4)art+=label(594,572,'All '+rows.length+' locations appear on the crosscut maps.',14,grey,false,360)
  art+=label(594,599,'B = board, S = sheet, R = strip. × gives yield.',14,grey,false,356)
  art+=label(45,614,'Last mark on '+refs[rows.indexOf(sample)]+'   /   '+precise(d,stopEnd)+' from zero. Tail is waste.',15,grey,false,497)
  add('Profiles','Key strip   /   '+code+'   /   '+plural(qty,'key'),
   precise(d,stock)+' stock. '+(d.includeAids?'Remove layout markers before cutting. ':'')+'Marks assume '+precise(d,gap)+' kerf. For a thinner saw, use the stop. Replan for a wider cut.',art)
 }
}
// Keep the wall slot and U-shaped opening on separate faces. They fit
// different dimensions, and a router's round corners affect both of them.
function firstJoint(d,rows){
 const f=fork(d),u=rows.find(g=>g.kind==='U-key')
 const w=f.width,H=f.height,k=Math.min(305/w,139/H)
 const x=744-w*k/2,y=348
 const view=([a,b])=>[x+(a+w/2)*k,y-b*k]
 const sw=f.slot,depth=f.depth,K=Math.min(103/sw,84/depth),mid=230,l=mid-sw*K/2,r=mid+sw*K/2
 const wall=[[57,211],[418,211],[418,339],...samplePath(slotProfile(0,f)).map(([a,b])=>[r-a*K,339-b*K]),[57,339]]
 let art=mono(45,173,'01   /   TWO WALL OFFCUTS',14,accent)+poly(wall,tones[0][0])+grain(wall,tones[0][3])+
  line([mid,194],[mid,354],grey,1,true)+wall.slice(4,-2).map((v,i)=>line(v,wall[5+i],accent,2)).join('')+
  dimension([l,370],[r,370],precise(d,sw))+
  label(46,404,'Slot   '+precise(d,sw,depth)+' wide × deep',18,navy,true,414)+
  label(46,431,'From the open rim, through the full thickness.',16,grey,false,413)+
  label(46,457,'Test with the actual '+precise(d,f.keyStock)+' key stock before milling the batch.',16,grey,false,413)+
  line([480,157],[480,468])
 if(u){
  art+=mono(505,173,'02   /   '+u.code+'   /   U-KEY',14,accent)+
   poly(move(rect(w*k,H*k),x,y-H*k),'#f8eede',grey)+poly(samplePath(keyProfile(f)).map(view),tones[2][0])
  const contour=samplePath(keyProfile(f)).map(view)
  for(let i=3;i<contour.length-2;i++)art+=line(contour[i],contour[i+1],accent,2.5)
  art+=dimension([x+f.leg*k,374],[x+(f.leg+f.gap)*k,374],precise(d,f.gap))+
   label(505,404,'Opening   '+precise(d,f.gap)+' wide',18,navy,true,444)+
   label(505,431,'Leg width '+precise(d,f.leg)+'. Leave '+precise(d,f.web)+' at the closed edge.',16,navy,false,448)+
   label(505,457,'Opening depth   '+precise(d,f.prong)+(f.relief?' to the flat between reliefs.':'   /   Keep corners square.'),16,grey,false,448)
 }else{
  const flat=fork(forKey(d,true))
  art+=mono(505,173,'02   /   FLAT KEY',14,accent)+jointView(flat,[724,293,278,178],0)+
   label(505,404,'Across both walls   '+precise(d,flat.width),18,navy,true,430)+
   label(505,431,'Center the key on the joint. Ends finish flush with the inside faces.',16,navy,false,447)+
   label(505,457,'Keep the outside face of the key level with both rims.',16,grey,false,438)
 }
 art+=line([45,483],[953,483])+mono(45,511,'03   /   ACCEPT THE SETUP',14,accent)+
  label(45,540,'Both rims touch the bench. The joint closes without forcing, splitting or rocking.',18,navy,true,899)+
  label(45,567,'If tight, check the actual slot against the stock and check for rounded inside corners. Adjust the setup on scrap.',16,grey,false,899)+
  label(45,595,f.relief?'T-bones included. Use a '+precise(d,f.detailBit)+' detail cutter or smaller. Keep the flat land at the stated depth.':d.sheetMode==='cnc'?'No space for corner relief. Square the internal corners in a second operation or change stock.':
   'For square corners, clamp to a backer. Saw the cheeks to the line and pare the waste to a scored shoulder.',16,grey,false,899)
 return art
}
// Along a section normal to the edge, the bevel is y = -x. Reflect
// through that line to put the same printed gauge on the cap.
function miterPage(d,gauge,profiles){
 const t=d.thickness,arm=gauge.leg+5
 const board=[[0,0],[t,-t],[t,-arm],[0,-arm]]
 const reflect=([x,y])=>[-y,-x]
 const top=board.map(reflect),metal=gauge.path
 const common=fit([...board,...top,...metal,...metal.map(reflect)],0,0,254,209).k
 let art=''
 const notes=[
  ['01    Wall top','Seat the long leg on the outside face.','Slide up to the bevel. Check along the edge.'],
  ['02    Cap edge','Turn the same gauge onto the good face.','Check each bevel away from the corners.'],
  ['03    Dry fit','Remove the gauge and seat the cap.','Both outside points meet in one sharp corner.']
 ]
 for(let i=0;i<3;i++){
  const x=46+i*316,q=[board,top,board][i]
  const jig=i===0?metal:i===1?metal.map(reflect):top
  const [[a,b],[c,e]]=bounds([...q,...jig])
  const pt=([u,v])=>[x+138+(u-(a+b)/2)*common,303-(v-(c+e)/2)*common]
  const draw=(points,color)=>poly(points.map(pt),color)
  art+=mono(x,176,['WALL   /   SECTION','CAP   /   SECTION','JOINT   /   SECTION'][i],14,accent)+
   draw(q,i===1?tones[1][0]:tones[0][0])+draw(jig,i===2?tones[1][0]:jigColor[0])
  if(i!==2){
   const at=p=>pt(i?reflect(p):p)
   const r=gauge.relief
   art+=line(at([0,-gauge.leg]),at([0,-r]),'#10605b',2.7)+
    line(at([r/Math.SQRT2,-r/Math.SQRT2]),at([t,-t]),'#10605b',2.7)
  }else art+=line(pt([0,0]),pt([t,-t]),accent,2.6)
  const [head,p,s]=notes[i]
  art+=label(x,445,head,20,navy,true,275)+label(x,473,p,15,navy,false,280)+label(x,495,s,15,grey,false,280)
  if(i<2)art+=line([x+292,162],[x+292,503])
 }
 art+=line([45,517],[954,517])+mono(45,545,gauge.id+'   /   45°',16,accent)+
  label(45,573,'Drop   '+precise(d,t),17,navy,true,172)+label(45,596,'Run   '+precise(d,t),17,navy,true,172)+
  label(232,547,'Look for light along the two dark green faces.',17,navy,true,703)+
  label(232,573,'The round recess clears the sharp point. Check the print against a known 45° reference first.',15,grey,false,709)+
  label(232,599,profiles.length?'For the two side miters use '+profiles[0].id+(profiles.length>1?' or the matching end gauge':'')+' at the bottom rim. This gauge checks only the top joint.':
    'Check the end miters separately at the bottom rim using the wall profiles.',15,grey,false,709)
 return art
}

// Orthographic detail looking down onto one outside corner. Local +X
// points into the wood. All heights share the same scale and bench line.
function cornerDetail(j,level,cx,base,k,bands,run){
 const step=Math.PI/j.count,c=Math.cos(step),s=Math.sin(step),R=j.belt.radius
 const at=([x,y],z)=>[cx+y*k,base-(z*.935+x*.355)*k]
 const pt=(u,r,side=1)=>[u*s-r*c,side*(u*c+r*s)]
 const layer=(path,z)=>path.map(p=>at(p,z))
 const arc=r=>Array.from({length:25},(_,i)=>[-r*Math.cos((i/12-1)*step),r*Math.sin((i/12-1)*step)])
 const route=(r,len)=>[pt(len,r,-1),...arc(r),pt(len,r)]
 const w=level.wall,t=j.stock
 const z=j.height,width=j.belt.width
 let art=''
 // Continuous wall faces disappear behind a single shoe spanning the joint.
 for(const side of [-1,1]){
  const far=pt(run,0,side),near=[0,0],inner=[t/c,0],back=pt(run,-t,side)
  const a=at(near,w),b=at(far,w),drop=j.miter?t:0
  art+=poly([a,b,at(far,0),at(near,0)],side===1?'#d89459':'#efb879')
  art+=poly([a,b,at(back,w-drop),at(inner,w-drop)],'#ffdda2',ink,.85)
 }
 const front=route(R,j.arm)
 // The inner arc follows the through-opening on the contact side.
 const cut=reliefOutline(j.count)
 art+=poly([...layer(front,z),...layer(front,0).reverse()],'#61aaa1')
 for(const side of [-1,1]){
  const p=pt(0,R,side),q=pt(j.arm,R,side)
  art+=poly([at(p,0),at(q,0),at(q,z),at(p,z)],side===1?'#498981':'#78bdb3',ink,.8)
 }
 art+=poly(layer([...front,pt(j.arm,0),...cut,pt(j.arm,0,-1)],z),jigColor[0],ink,.85)
 for(const [lo,hi] of beltRidges(j.centers,z)){
  const out=route(R+j.belt.lip,5),inside=route(R,5)
  const strip=(a,b,color)=>poly([...a,...b.reverse()],color,'#305b53',.55)
  if(lo>0)art+=strip(layer(inside,lo-j.belt.lip),layer(out,lo),'#326c65')
  art+=strip(layer(out,lo),layer(out,hi),'#3a8076')
  art+=strip(layer(out,hi),layer(inside,Math.min(z,hi+j.belt.lip)),'#a6dfd4')
 }
 const len=run
 const belt=route(R+.3,len)
 for(const number of bands){
  const center=j.centers[number-1]
  art+=poly([...layer(belt,center-width/2),...layer(belt,center+width/2).reverse()],'#f18a43','#784422',.95)
  const [x,y]=at(pt(len,R+.3),center)
  art+=line([x+2,y],[x+13,y],accent,1.25)+mono(x+16,y+4,'G'+number,13,accent)
 }
 return art
}
function tallShoePage(d,j){
 const grouped=new Map()
 for(const l of [...j.levels].reverse()){
  const tag=l.overHeight?'G1 + support':l.channel===1?'G1 only':'G1 + G'+l.channel
  if(!grouped.has(tag))grouped.set(tag,{l,tag,ids:[]})
  grouped.get(tag).ids.push(...l.refs)
 }
 const all=[...grouped.values()],m=all.length
 const examples=m<=3?all:[all[0],all[Math.floor(m/2)],all[m-1]]
 const w=910/examples.length
 const step=Math.PI/j.count,s=Math.sin(step),c=Math.cos(step)
 const run=Math.min(j.edge,Math.max(j.arm+34,64,j.stock*s/c+4))
 const extent=run*c+(j.belt.radius+1)*s
 const H=Math.max(j.height,...examples.map(e=>e.l.wall))
 const k=Math.min((w-100)/(2*extent),182/(.935*H+.355*(run*s+j.stock*c+j.belt.radius+j.belt.lip)),3.2)
 let art=mono(45,169,'ONE CORNER   /   OUTSIDE VIEW',14,accent)+
  label(420,169,m===1?'Use the same two grooves for all listed tiles.':'Keep the lower band in G1. Move only the upper band.',16,navy,true,533)
 examples.forEach(({l,tag},i)=>{
  const x=45+w*i,cx=x+w/2
  const bands=l.channel===1?[1]:[1,l.channel]
  const base=373-(j.belt.radius+j.belt.lip)*k*.355
  art+=cornerDetail(j,l,cx-12,base,k,bands,run)+
   mono(cx,402,l.refs[0]+'   /   '+bench(d,l.wall)+' wall',15,navy,'middle')+
   mono(cx,425,tag,16,accent,'middle')
  if(i)art+=line([x,194],[x,429])
 })
 art+=line([45,442],[955,442])+
  label(45,469,'Grooves count up from the bench',18,navy,true,446)+
  label(45,496,'Snug G1 by hand. Fit a second band only where listed.',15,navy,false,446)+
  label(45,519,'Use the same groove at every corner. Leave the rest empty.',15,grey,false,446)+
  label(45,542,'Shoes can project above the wood. Keep bands below the rim.',15,grey,false,446)+
  label(45,575,'Shoe height '+precise(d,j.height)+'   /   '+precise(d,j.belt.width)+' webbing',15,navy,true,446)+
  label(45,599,'Allow '+precise(d,j.belt.buy)+' per band, including the tail.',15,grey,false,446)+
  label(45,622,'Check for twist. Release the bands and slide the shoes out.',15,grey,false,446)+
  line([512,458],[512,607])+mono(534,468,'GROOVES',14,accent)+mono(682,468,'TILES',14,accent)
 const rows=all.flatMap(({tag,ids})=>batch(ids.sort(),6).map(refs=>[tag,refs]))
 for(const [i,[tag,refs]] of rows.slice(0,rows.length>5?4:5).entries()){
  const y=496+i*25
  art+=line([534,y-18],[951,y-18])+mono(534,y,tag,15,navy)+mono(682,y,refs.join('  '),14,navy)
 }
 if(rows.length>5)art+=label(534,596,'Full groove list in folder 05 / Read first.txt and Jig bench.',15,grey,false,418)
 if(j.levels.some(l=>l.overHeight))art+=label(534,620,'Above print height, support the upper rim separately.',14,accent,false,418)
 return art
}

// Bench views share a single footprint and the same slot-free, reference
// section. Build the fold as a hinged polygon rather than rotating loose
// walls around their centers. The miter offsets stay fixed as it closes.
function foldedRing(t,d,cx,cy,width,height,fraction,shoe){
 const n=t.n,step=Math.PI/n,turn=2*step*fraction,len=wallSet(t,d)[0].length
 const thick=d.thickness,cut=thick*Math.tan(step)
 const segments=[],web=[],pads=[]
 let corner=[0,0]
 for(let i=0;i<n;i++){
  // S01 is the bottom edge of a closed ring, numbered counterclockwise.
  const a=fraction===1?i*turn:(i-(n-1)/2)*turn
  const at=([x,y])=>[corner[0]+x*Math.cos(a)-y*Math.sin(a),corner[1]-x*Math.sin(a)-y*Math.cos(a)]
  const end=at([len,0])
  segments.push([corner,end,at([len-cut,thick]),at([cut,thick])])
  if(shoe){
   const f=([x,y])=>at([x*Math.sin(step)+y*Math.cos(step),x*Math.cos(step)-y*Math.sin(step)])
   const path=shoe.path.slice(1).map(f)
   pads.push(path.concat(reliefOutline(n).reverse().map(f)))
   web.push(...path.slice(2,-2).reverse())
  }
  corner=end
 }
 const map=fit([...segments.flat(),...pads.flat()],cx,cy,width,height)
 let art=''
 for(const p of pads)art+=poly(p.map(map),'#74b3a7',ink,.8)
 for(const [i,wall] of segments.entries()){
  const q=wall.map(map)
  art+=poly(q,tones[i%2][0],ink,1)
  if(!shoe)art+=line(q[0],q[1],'#798996',2.4)
 }
 if(shoe)art+=poly(web.map(map),'none',accent,2.7)
 return art
}

function seatSection(j){
 const step=Math.PI/j.count,c=Math.cos(step),s=Math.sin(step),t=j.stock
 const project=([x,y])=>[y,x]
 const along=(u,side,off=0)=>[u*s-off*c,side*(u*c+off*s)]
 const run=Math.min(j.edge,Math.max(j.arm+13,48,t*s/c+5))
 const walls=[1,-1].map(side=>[[0,0],along(run,side),along(run,side,-t),[t/c,0]])
 const belt=[along(run,1,j.belt.radius),...j.path.slice(3,-2),along(run,-1,j.belt.radius)]
 const f=fit([...walls.flat(),...belt].map(project),746,312,371,202)
 const at=p=>f(project(p))
 const relief=reliefOutline(j.count)
 let art=poly(j.path.slice(1).concat([...relief].reverse()).map(at),'#88c9bd')+
  poly(walls[0].map(at),tones[0][0])+poly(walls[1].map(at),tones[1][0])
 for(const side of [-1,1]){
  const start=Math.hypot(...relief[0])
  art+=line(at(along(start,side)),at(along(j.arm,side)),'#12645c',4)
 }
 art+='<path d="M'+belt.map(p=>xy(at(p))).join('L')+'" fill="none" stroke="#db6f2e" stroke-width="5"/>'
 return art
}
function foldPage(d,t,shoe){
 const n=t.n,w=377/n
 let art=mono(45,170,'01   /   TAPE THE OUTSIDE',14,accent)
 const height=Math.min(72,w*.91),top=226-height/2
 for(let i=0;i<n;i++){
  const x=47+i*w
  art+=poly(move(rect(w,height),x,top),tones[i%2][0])+mono(x+w/2,231,'S'+pad(i+1),Math.min(14,w/2.2),navy,'middle')
 }
 for(const dy of [.11,.89])art+=box(43,top-3+dy*height,386,6,'#8398a5')
 art+=label(45,294,'Outside faces up. Align the bottom edges.',16,navy,true,410)+
  label(45,317,'Tape the seams in side order. Turn the row over.',15,grey,false,415)+
  line([45,339],[445,339])+mono(45,368,'02   /   REHEARSE THE FOLD',14,accent)+
  foldedRing(t,d,137,466,178,145,.54)+go(240,466,33)+foldedRing(t,d,361,466,143,145,1)+
  label(45,572,'Close the ring and test the cap dry.',17,navy,true,420)+
  label(45,598,'Remove the cap. Open the row, glue the end miters',15,grey,false,420)+
  label(45,620,'and fold it closed. Tape the last seam.',15,grey,false,418)+
  line([470,161],[470,622])
 if(!shoe)return art+mono(501,170,'03   /   CHECK FROM ABOVE',14,accent)+
  foldedRing(t,d,724,347,355,290,1)+
  label(501,529,'Index the cap to wall S01.',17,navy,true,448)+
  label(501,556,'Check for twist and gaps on a flat surface.',16,grey,false,449)+
  label(501,580,lid(d)==='miter'?'The bevels should meet along each full edge.':'Check that the cap seats without rocking.',15,grey,false,449)+
  label(501,604,'Match-mark the wall tops and cap underside at dry fit.',15,grey,false,449)
 art+=mono(501,170,'03   /   SEAT ONE SHOE AT EACH SEAM',14,accent)+
  seatSection(shoe)+
  label(502,441,'Dark green flats bear on the wood.',17,navy,true,446)+
  label(502,464,'Center the relief on the seam. Orange shows the belt.',15,grey,false,449)+
  line([501,482],[951,482])+foldedRing(t,d,566,557,122,122,1,shoe)+
  label(651,507,shoe.id+'   /   '+n+' shoes per ring',17,navy,true,301)+
  label(651,531,'Tape one wing of each shoe in place.',15,grey,false,301)+
  label(651,553,'Center the buckle on a flat. Take up slack',15,grey,false,301)+
  label(651,575,'by hand only. Avoid ratchets.',15,grey,false,301)+
  label(651,599,shoe.upperRefs.length?'See the next page for band heights.':precise(d,shoe.belt.width)+' web   /   allow '+precise(d,shoe.belt.buy)+' with tail.',15,navy,true,302)
 return art
}

function tileBuild(d,t,ids){
 const id=t.i+1,walls=wallSet(t,d)
 const ref=k=>d.sheetMode==='cnc'&&ids.has(k)?{code:k}:ids.get(k)
 const s=ref('C'+id),z=ref('B'+id)
 const dress=lid(d)==='overlay'?'Full cap above the walls':lid(d)==='inset'?'Inset flush with the rim':'45° cap and wall miters'
 const key=!t.sides.length?(z?'Base '+z.code:'Open back'):z?'Base '+z.code+'   /   pockets underneath':uKey(d)?'Open back   /   slots at bottom':blockDepth(d.thickness)?'Backing blocks flush with rim':'Open back   /   seats at bottom'
 const {rotate}=cutFrame(t)
 const view=p=>{const [x,y]=rotate(p);return [x,-y]}
 const top=t.points.map(view),f=fit(top,690,316,307,225)
 const center=f([0,0])
 const ring=poly(top.map(f),tones[0][0])+poly(walls.map(w=>f(view(w.inner))),'#ffffff')+
 walls.map(({inner:[x,y]},i)=>{
  const a=f(top[i]),b=f(top[(i+1)%t.n])
  const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],angle=Math.atan2(m[1]-center[1],m[0]-center[0])
  return line(a,f(view([x,y])),ink,1)+(t.joints&&i?'':mono(m[0]+Math.cos(angle)*24,m[1]+Math.sin(angle)*20+5,'S'+pad(i+1),14,navy,'middle'))
 }).join('')
 return exploded(d,t)+ring+mono(45,171,'COMPONENTS   /   '+tileID(t.i),14,accent)+mono(509,171,'WALL RING   /   TOP VIEW',14,accent)+
  line([463,174],[463,604])+label(46,572,s.code+'   /   '+dress,18,navy,true,403)+
  label(46,601,key,16,grey,false,398)+
  go(484,514,41)+sculpture(d,[t],[590,533,104,108])+
  label(671,519,plural(t.n,'wall')+'   /   '+size(d,walls[0].h)+' high',17,navy,true,277)+
  label(671,546,'Overall height   '+size(d,t.h),16,grey,false,276)+label(671,573,'Stock   '+precise(d,d.thickness),16,grey)+
  label(507,609,lid(d)==='miter'?'Tape across the cap to the walls. Check every miter for gaps.':
   lid(d)==='overlay'?'Use a flat caul over the cap. Check the overhang on every edge.':'Register the cap flush against a flat caul. Check for twist.',15,navy,false,450)
}
function keySetup(d){
 const f=fork(d)
 return (f.relief?precise(d,f.detailBit)+' detail cutter. ':f.matched?precise(d,f.slot)+' bit. ':'')+'Wall slots   '+precise(d,f.slot,f.depth)+' wide × deep from rim. '+
  (f.clearance?precise(d,f.clearance)+' total side clearance.':'Nominal fit.')
}
function tabSection(d,{depth,maxDepth}){
 const {reach,clearance}=tabSpec,root=tabRoot(depth),slope=tabSlope(d)
 const range=maxDepth>depth?precise(d,depth)+' to '+precise(d,maxDepth):precise(d,depth)
 // Side section, with the socket tile above the tab and then fully seated.
 const pair=(x,drop)=>{
  const y=486,k=Math.min(13,82/depth),b=y-drop,w=128,h=165,end=x+(reach+clearance)*k
  const left=[[x-w,y],[x-w,y-h],[x,y-h],[x,y-root*k],[x+reach*k,y-(root-slope*reach)*k],[x+reach*k,y]]
  const right=[[x,b-depth*k],[x,b-h],[x+w,b-h],[x+w,b],[end,b],[end,b-depth*k]]
  return line([x-162,y+1],[x+162,y+1],grey,1.6)+poly(left,tones[0][0])+poly(right,tones[2][0])+
   (drop?arrow(x+94,b+9,drop-17):'')
 }
 return pair(270,96)+pair(730,0)+line([500,188],[500,603])+
  label(104,536,'Lower the socket tile',20,navy,true)+label(104,568,'Keep the tabbed tile flat on its rim.',16,grey)+
  label(564,536,'Seat both rims flush',20,navy,true)+label(564,568,'The tab slides into the open socket.',16,grey)+
  label(104,622,'Tab reach '+precise(d,reach)+'   /   Socket depth '+range+(maxDepth>depth?'   /   Matched at each seam':''),15,grey)
}
// Show the open rim from below. Both views use the same slot and key dimensions.
function panelSeats(d,rows){
 const pair=rows.length>1,y=pair?481:352,h=pair?105:195
 let out=line([45,y],[952,y])
 rows.forEach((g,i)=>{
  const x=45+i*463,k=pair?1:1.7,cy=y+35+h/2
  if(uKey(d)){
   const f=fork(forKey(d,g.kind==='Flat key'))
   out+=mono(x,y+23,g.code+'   /   UNDERSIDE',14,accent)+mono(x+205*k,y+23,'SEATED',14,accent)+
    jointView(f,[x+71*k,cy,131*k,h],f.height+f.w*2+f.slot*.8)+go(x+147*k,cy,29*k)+
    jointView(f,[x+252*k,cy,143*k,h])+
    label(x+336*k,cy-6,g.kind==='U-key'?'Bridge flush':'Flush',16,navy,true,106*k)+
    label(x+336*k,cy+17,g.kind==='U-key'?'Legs inside':'Across seam',15,grey,false,111*k)
  }else{
   out+=mono(x,y+23,'INSTALLED   /   UNDERSIDE',14,accent)
   for(const j of [-1,0])out+=poly(move(rect(95,h),x+135+j*95,cy-h/2),tones[j?0:1][0])
   out+=blank(g.outline,x+135,cy,133,h*.8,1,keyColors)+
    label(x+258,cy-8,g.code+'   /   '+g.kind,18,navy,true,215)+label(x+258,cy+20,'Pocket depth   '+precise(d,keyDepth(d)),16,grey,false,222)
  }
 })
 return out
}
function seamSection(d,n){
 const x=271
 let art=''
 for(const j of [-1,0])art+=poly(move(rect(131,193),x+j*131,273),tones[j?0:1][0])
 return art+blank(samplePath(butterfly(keyScale(d))),x,370,164,118,1,keyColors)+
  label(x-165,219,'Butterfly key   × '+n,24,navy,true)+label(x-165,536,'Waist centered over the seam',18,navy,true)+
  label(x-165,566,'Flush with both pocket openings',16,grey)+line([500,186],[500,591])+label(557,229,'Joint dimensions',22,navy,true)+
  label(557,289,'Pocket depth   '+precise(d,keyDepth(d)),18,navy,false,375)+label(557,333,'Wide ends seat on opposite sides.',18,grey)
}
// Combine a board map and its two sets of absolute marks only when the
// entire operation fits. Mixed cuts and dense sheets keep the detailed tapes.
function boardCard(d,bin,ids){
 const rows=sawMarks(bin),span=bin.boardH
 if(!bin.across||!rows.length||rows.length>22||rows.some((r,i)=>r.id!==i+1))return
 const items=new Map(bin.items.map(p=>[p.id,p])),lots=[]
 for(const r of rows){
  const cuts=r.cuts,p=cuts[0],item=items.get(p.id),pattern=ids.get(p.id).code
  if(cuts.length>3||cuts.some(q=>ids.get(q.id).code!==pattern||Math.abs(q.width-r.width)>1e-5||
   Math.abs(q.length-p.length)>1e-5||items.get(q.id).turn!==item.turn||items.get(q.id).run?.blanks.length!==item.run?.blanks.length))return
  const marks=cuts.map(q=>Math.abs(q.end-span)<1e-5?'End':tapeMark(q.end,d.inch))
  const desc=item.run?'Key strip ×'+item.run.blanks.length:kindName[p.kind]
  const key=geoKey([pattern,desc,r.width,p.length,marks,item.turn])
  if(lots.at(-1)?.key!==key)lots.push({key,pattern,desc,p,marks,first:r.id,count:0})
  const lot=lots.at(-1)
  lot.count++
  lot.last=r.id
 }
 if(lots.length>6)return
 const signature=geoKey([bin.lumber,bin.stock,bin.boardW,bin.boardH,
  bin.items.map(p=>[p.strip,p.stripSize,p.x,p.y,p.w,p.h,p.turn,ids.get(p.id).code,p.run?.blanks.length])])
 return {rows,lots,signature,bin,refs:[bin.number]}
}
// WinAnsi lacks eighths and smaller fractions. Typeset the numerator and
// denominator with vector primitives so every PDF viewer sees the same mark.
function stripMark(x,y,mark){
 const fraction=/^(~?)(?:(\d+) )?(\d+)\/(\d+)$/.exec(mark)
 if(!fraction)return mono(x,y+5,mark,16,navy,'middle')
 const [,approx,whole='',num,den]=fraction
 const prefix=approx+whole,w=den.length>1?18:12
 const mid=x+(prefix?prefix.length*5+2:0)
 return (prefix?mono(mid-w/2-4,y+5,prefix,17,navy,'end'):'')+
  mono(mid,y-2,num,13,navy,'middle')+line([mid-w/2,y+1],[mid+w/2,y+1],navy,1)+mono(mid,y+12,den,13,navy,'middle')
}
function boardPage(d,{rows,lots,bin,refs},add){
 const kind=bin.lumber?'Board':'Sheet'
 const strips=rows.length,unitName=unit(d)
 const title=(refs.length===1?kind+' '+pad(refs[0]):kind+'s '+refs.map(pad).join(', '))+'   /   Blank sizes and marks'
 let art=mono(45,166,'Blank layout   /   '+unitName.toUpperCase(),14,accent)+
  label(276,166,'Lay out from the squared end at zero. Kerf included.',16,navy,true,532)+
  mono(952,166,plural(strips,'strip'),14,grey,'end')
 // Never reset the datum on the second line. Each arrow touches the
 // retained edge, with its dimension directly below on the same axis.
 const perLine=strips>11?Math.ceil(strips/2):strips,step=836/perLine
 for(const [i,r] of rows.entries()){
  const j=i%perLine,x=82+j*step,right=x+step-4,top=179+(i>=perLine?75:0),h=strips>11?30:78
  const bottom=top+h,end=Math.abs(r.end-bin.boardW)<1e-5
  if(!j)art+=i?mono(77,top+21,'CONT.',12,grey,'end'):
   line([x,top-3],[x,bottom+5],navy,2)+mono(x,bottom+26,'0',16,navy,'middle')
  art+=box(x,top,step-4,h,'#e6e5e2')
  for(const p of r.cuts){
   const y=bottom-h*p.end/bin.boardH
   art+=box(x,y,step-4,h*p.length/bin.boardH,rowColors[p.kind])+line([x,y],[right,y],ink,.7)
  }
  const mid=(x+right)/2
  art+=box(mid-19,top+h/2-9,38,18,'#ffffff')+mono(mid,top+h/2+4,'R'+pad(r.id),13,navy,'middle')+
   line([right,top],[right,bottom],end?grey:accent,1.6)
  const mark=end?'End':tapeMark(r.end,d.inch)
  if(!end)art+=line([right,bottom],[right,bottom+9],accent,1.4)+
   poly([[right,bottom],[right-3,bottom+5],[right+3,bottom+5]],accent,accent,.2)
  art+='<g data-strip="'+r.id+'" data-mark="'+mark+'">'+stripMark(right,bottom+22,mark)+'</g>'
 }
 const repeat=refs.length>1?'Repeat on all '+refs.length+' '+kind.toLowerCase()+'s. ':''
 art+=label(45,339,repeat+(strips>11?'Continue from the original zero on row 2. ':'')+'Grey = offcut.'+(rows.some(r=>Math.abs(r.end-bin.boardW)<1e-5)?' End = stock edge.':'')+'',14,grey,false,792)+
  mono(953,339,'SCHEMATIC',13,grey,'end')
 for(const [x,s] of [[45,'STRIPS'],[190,'PATTERN'],[392,'QTY'],[461,'ROUGH W × L'],[689,'CROSSCUTS FROM BOTTOM']])art+=mono(x,359,s,14,grey)
 for(const [i,l] of lots.entries()){
  const y=391+i*36
  const range='R'+pad(l.first)+(l.count>1?' - R'+pad(l.last):'')
  art+=line([45,y-22],[953,y-22])+mono(45,y,range,15,navy)+box(171,y-12,11,11,rowColors[l.p.kind])+
   mono(190,y,l.pattern,15,accent)+label(248,y,l.desc,16,navy,true,136)+
   mono(392,y,l.count*l.marks.length,16,navy)+label(461,y,roughSize(d,l.p.width,l.p.length),16,navy,true,219)+
   label(689,y,l.marks.join(',   '),17,accent,true,265)
 }
 art+=label(45,612,'Quantities per '+kind.toLowerCase()+'. Mark each blank by ID before cutting. Leave key strips intact. ~ uses spare trim.',15,grey)
 add('Stock',title,precise(d,bin.boardW,bin.boardH)+'   /   '+precise(d,bin.stock)+' stock   /   '+precise(d,d.kerf??3)+' kerf   /   Face up. Grain runs left to right.',art,{boards:refs})
}

// Only the upper edge moves. Retain the exact bottom profile, seat, grain,
// end angles, stock and top joint in the setup identity.
function wallBatches(list){
 const families=new Map()
 for(const g of list){
  const key=geoKey([g.kind,g.stock,g.w,g.setup,g.outline.map(([x,y],i)=>[x,i>=g.outline.length-2?y-g.h:y])])
  if(!families.has(key))families.set(key,[])
  families.get(key).push(g)
 }
 return [...families.values()].flatMap(a=>batch(a,12))
}
function wallBatch(d,rows,gauge){
 const sample=rows[0]
 let art=wallProfiles(d,[{...sample,code:'Example '+sample.code}],gauge,true)
 art+=mono(45,416,'FINISHED HEIGHTS   /   SAME SETUP',14,accent)+label(694,416,plural(rows.reduce((s,g)=>s+g.ids.length,0),'wall')+' on this page',16,navy,true,255)
 for(const [j,col] of batch(rows,6).entries()){
  const x=45+j*466
  art+=mono(x,445,'PATTERN',14)+mono(x+126,445,'OUTSIDE L × H',14)+mono(x+393,445,'QTY',14)
  for(const [i,g] of col.entries()){
   const y=473+27*i
   art+=line([x,y-18],[x+436,y-18])+mono(x,y,g.code,16,accent)+label(x+126,y,bench(d,g.w,g.h),17,navy,true,250)+mono(x+393,y,g.ids.length,16,navy)
  }
 }
 return art
}
function pairedLayout(d,parts,seams,pair,start,pack){
 let art=line([500,161],[500,614])
 for(const [i,step] of pair.entries()){
  const x=45+i*470
  art+=mono(x,178,'STEP '+pad(start+i+1),15,accent)+
   label(x+92,178,plural(step.added.length,'tile')+'   /   '+plural(step.keys.length,'key'),16,navy,true)+
   mapArt(d,parts,seams,step,[x+213,319,416,254])+
   label(x,469,'ADD',13,accent,true)+label(x+63,469,'BESIDE',13,accent,true)+label(x+135,469,'PACK',13,accent,true)+label(x+235,469,'FIT KEYS',13,accent,true)
  for(const [j,{i,anchor,keys}] of step.placements.entries()){
   const y=492+j*21
   art+=label(x,y,tileID(i),15,navy,true)+label(x+63,y,anchor===undefined?'Start':tileID(anchor),15,grey)+
    label(x+135,y,pack(i),14,ink,true,94)+label(x+235,y,placementKeys(seams,keys),15,navy,false,196)
  }
 }
 return art+label(45,625,'Amber = new tiles. Tan = in place.'+(parts[0].joints?'':' Dark tick = S01.')+(seams.some(k=>k.flat)?' * Flat key (outlined).':'')+' Align the bottom edges.',15,grey)
}
// A single entry point per job. Use the same orientations and part IDs
// as the fabrication files, including repeated bodies with different marks.
function stepsArt(rows){
 return rows.map(([title,a,b],i)=>{
  const y=192+i*117
  return line([45,y-31],[954,y-31])+mono(46,y,pad(i+1),16,accent)+
   label(95,y,title,21,navy,true,855)+label(95,y+30,a,17,navy,false,855)+label(95,y+55,b,16,grey,false,855)
 }).join('')
}

// Use the same centered rectangle as the plate and section planners.
// Unconfigured designs keep the original guide layout.
export function guideBed(d,inch=d.inch){
 if(!d.printer&&d.bedMargin==null)return null
 const {x,y,margin}=printBed(d)
 const name=d.printer?.name?.trim().replace(/\s+/g,' ')
 // Keep the full model suffix. Courier has a fixed advance even for wide capitals.
 const printer=(left,baseline)=>name?mono(left,baseline,name,Math.min(16,(956-left)/(.61*name.length)),accent):''
 return {x,y,printer,volume:'Build volume   /   '+precise({inch},d.bed_x,d.bed_y,d.bed_z),
  area:'Centered usable area   '+precise({inch},x,y)+'   /   Edge margin   '+precise({inch},margin)}
}

function printHandoff(d,{parts,edges,filament},{bins},add){
 const tabs=!!parts[0].tabs,loose=edges.length&&!tabs
 const unmarked=id=>id&&(!d.numbers||parts[id-1].printMark===null)
 const handLabel=parts.some(t=>unmarked(t.i+1))
 const bed=guideBed(d)
 const reserved=bed&&(bed.x<d.bed_x||bed.y<d.bed_y)
 const volume=bed?.volume||'Build volume   /   '+precise(d,d.bed_x,d.bed_y,d.bed_z)
 const spacing=bed?bed.area+'   /   ':'The plan allows '+precise(d,margin)+' at the edges and '
 const preview=bed?'Check brim clearance, rim, ribs and socket bridges in the slicer. Verify one tile first.':
  'Preview the rim, ribs and socket bridges in the slicer. Verify one tile before printing the set.'
 const first=edges.length?'Check the fit':'Check the first layer'
 const connection=tabs?'Built-in tabs are part of the tiles. Lower the sockets over them in the layout order.':
  loose?'Butterfly keys are on the plates. Each measures '+precise(d,16*keyScale(d)+.1)+' long, '+precise(d,keyDepth(d))+' deep.':
  'This tile prints on its own. No connectors are needed.'
 const rows=[
  ['Open the Print plates folder',(bed?'Center each plate STL':'Open one plate STL at a time')+' as one object. Import in millimeters at 100% scale.',
   (parts[0].face?'Curved faces up. Open rims on the bed.':'Keep the finished faces down.')+' Print by layer. Leave auto-arrange off. Print each plate once.'],
  [first,connection,edges.length?'Try the separate test fit from Export first. Use the same settings for the full set.':'Keep the part centered. Check the bed contact in the slicer.'],
  [volume,spacing+precise(d,gap)+' between parts.',
   parts[0].face?preview:'Check purge lines, brims, clips and excluded areas in the slicer before printing.'],
  filament?[(filament[0].quick?'Quick PLA estimate':'PLA estimate')+'   /   '+report(filament),'Standard uses 2 walls and 5 top / 3 bottom layers. Reinforced uses 4 walls and 6 top / 6 bottom.',
   'Both use '+precise(d,.2)+' layers and 15% infill'+(loose?' with solid keys for Reinforced':'')+'. Excludes brims, supports and purge.']:
   ['Material check','Use the estimate for each plate in your slicer.','Include any extra filament needed for brims, supports and purge.']
 ]
 const printer=bed?bed.printer(300,96):''
 add('Slicing','Print the set',plural(bins.length,'plate')+'   /   '+plural(parts.length,'tile')+(tabs?'   /   Built-in tabs':loose?'   /   '+plural(edges.length,'key'):''),printer+stepsArt(rows))
 // Leave enough space for long IDs on dense beds. A missing physical ID
 // still has a unique position and number here, even on tiny parts.
 const wide=handLabel||bins.some(b=>b.items.filter(p=>p.id).length>24)
 const perPage=wide?2:4,span=wide?344:190
 const keyOutline=loose?samplePath(butterfly(keyScale(d),.05)):null
 const pages=batch(bins,perPage)
 pages.forEach((group,n)=>{
  let art=''
  for(const [j,bin] of group.entries()){
   const i=n*perPage+j,x=45+j%2*467,y=191+Math.floor(j/2)*229
   const poses=bin.items.map(({id,c,s,x,y})=>{
    const outline=id?plateOutline(parts[id-1]):keyOutline
    return {id,center:[x,-y],p: outline.map(([a,b])=>[x+c*a-s*b,-(y+s*a+c*b)])}
   })
   const [[l,r],[b,u]]=bounds(poses.flatMap(q=>q.p))
   const k=Math.min(span/d.bed_x,span/d.bed_y),cx=x+(wide?216:98),cy=y+(wide?148:74)
   const at=([a,v])=>[cx+(a-(l+r)/2)*k,cy+(v-(b+u)/2)*k]
   const keys=poses.filter(q=>!q.id).length
   art+=line([x,y-35],[x+437,y-35])+box(cx-d.bed_x*k/2,cy-d.bed_y*k/2,d.bed_x*k,d.bed_y*k,reserved?'#dfe5e8':'#f1f4f5')
   if(reserved)art+=box(cx-bed.x*k/2,cy-bed.y*k/2,bed.x*k,bed.y*k,'#ffffff')
   for(const {id,p,center} of poses){
    const shape=p.map(at)
    art+=poly(shape,!id?'#dc9152':unmarked(id)?'#ffdfd5':'#bfd5da',unmarked(id)?accent:ink,.7)
    if(!id)continue
    const [a,b]=at(center),font=Math.min(15,parts[id-1].flat*k/Math.hypot(1,.65*String(id).length))
    art+=mono(a,b+font*.31,id,font,unmarked(id)?accent:navy,'middle')
   }
   const tx=wide?x+44:x+217,ty=wide?y+351:y+18
   art+=mono(tx,ty,'plate-'+pad(i+1)+'.stl',19,navy)+
    label(tx+(wide?164:0),ty+(wide?0:30),plural(poses.length-keys,'tile')+(loose?'   /   '+plural(keys,'key'):''),16,accent,true,wide?184:217)
   for(const [a,f] of (filament||[]).entries())art+=label(tx,ty+(wide?26:77)+a*25,f.name+'   '+usage(f.plates[i]),15,grey,false,wide?344:217)
  }
  const view=reserved?'Top view. Gray marks the reserved area. ':'Bed viewed from above. '
  add('Plate maps','Print plates'+(pages.length>1?'   /   '+(n+1)+' of '+pages.length:''),view+(handLabel?'Label red tiles by hand before lifting them.':'Blue tiles have recessed IDs.')+(loose?' Amber pieces are keys.':'')+' Keep the supplied arrangement.',art)
 })
}

function solidHandoff(d,data,patterns,add){
 const {parts,edges}=data
 const manual=d.solidMode==='manual',n=edges.length
 const {turn}=cncCheck(d,data)
 const bevel=d.bevel_enabled&&d.bevel_width
 const face=bevel?(d.layout==='voronoi'?'Top bevel width varies along the outline. Height '+precise(d,d.bevel_height)+'.':
  'Top bevel   '+precise(d,d.bevel_width,d.bevel_height)+' wide × high.'):'Keep the top edges square.'
 const id=parts[0].engraving
 const marks=!d.numbers?'Mark the tile IDs temporarily before assembly.':manual?'Recess tile IDs '+precise(d,.6)+' from the underside.':
  'Underside IDs   '+id.angle+'° point, '+precise(d,id.depth)+' deep.'
 const rows=[
  manual?['Open Patterns and drawings','Match each P number to the index in Templates - Letter.pdf. Make the quantity shown once.',
   'Print selected pages at Actual size on US Letter and check both scale bars.']:
   ['Open CNC models','Make one of each tile STEP.'+(n?' Repeat the single key model '+n+' times total.':''),'Import solids in millimeters. Each model has its own origin, finished face up.'],
  ['Finished dimensions',turn||'Sizes give the bounding rectangle and finished thickness. Allow extra stock for your setup.',face+' '+marks],
  manual?['Underside   /   View 02','Use Drawing set.pdf, view 02. Keep the underside up when transferring green pocket outlines.',
   'Use the dimensioned drawing for angles, pocket depths and orientation. The finished face is opposite.']:
   ['CAM setup','Register the top and underside to the same datum. Check cutter access, inside radii and stock allowance.',
    d.numbers?'Trace the groove tips in STEP at model depth, or use ID_CENTER in the optional top-view DXF. Flip Y with the part.':
     'Program toolpaths in CAM. Optional DXFs are top views in millimeters. Mirror Y for a flip about X. Ignore REF layers.'],
  n?['First joint   /   '+plural(n,'butterfly key'),
   'Key length × thickness   '+precise(d,...keySize(d))+'     /     Pocket depth   '+precise(d,keyDepth(d))+'     /     Contour clearance   '+precise(d,.1),
   'Test two matching pockets and one key in scrap before making the batch. Support each tile independently.']:
   ['One tile','This part has no shared edges. No keys or pockets are required.','Check the outline and thickness against the finished dimensions.']
 ]
 add('Stock',manual?'Solid stock   /   Paper patterns':'Solid stock   /   CNC handoff',(d.material||'Aluminum')+'   /   '+plural(parts.length,'tile')+'   /   '+plural(n,'key'),stepsArt(rows))
 if(manual){
  const rows=(patterns||patternsFor(d,data,d.inch)).map((g,i)=>{
   const [[l,r],[b,u]]=bounds(g.outline)
   return {...g,code:code(i),w:r-l,h:u-b}
  })
  solidHolding(fixtureArt,d,rows,true,add)
  for(const group of batch(rows,3))add('Stock','Solid stock   /   Profiles','Underside up. Match each pattern to its tile IDs in the Letter index.',profileRows(d,group))
  return
 }
 const items=parts.map(t=>({...partsForCAM({...d,numbers:false},t)[0],name:'tile-'+String(t.i+1).padStart(3,'0')+'.step',qty:1,id:tileID(t.i)}))
 if(n)items.push({path:samplePath(keyPart(d).path),h:keyDepth(d),name:'butterfly-key.step',qty:n,id:'Key'})
 solidHolding(fixtureArt,d,items,false,add)
 toolingPage(d,data,null,add)
 const pages=batch(items,7)
 pages.forEach((group,i)=>{
  let art=['TOP VIEW','FILE ENDING','QTY','FINISHED X × Y × Z','POCKETS BELOW'].map((s,j)=>mono([46,182,420,490,830][j],170,s,13)).join('')
  for(const [j,item] of group.entries()){
   const y=215+62*j,[[l,r],[b,u]]=bounds(item.path),f=fit(item.path,74,y,55,47)
   const top=([x,v])=>f([x,b+u-v])
   art+=line([45,y-31],[952,y-31])+poly(item.path.map(top),'#c6dbe0',ink,.9)
   for(const p of item.pockets||[])art+=poly(samplePath(p.path).map(top),'#d48950',ink,.6)
   art+=mono(112,y+5,item.id,15,accent)+mono(182,y+5,item.name,16,navy)+mono(420,y+5,item.qty,16,navy)+
    label(490,y+5,precise(d,r-l,u-b,item.h),16,navy,true,325)+mono(864,y+5,item.pockets?.length||'-',16,navy)
  }
  add('Model list','STEP models'+(pages.length>1?'   /   '+(i+1)+' of '+pages.length:''),'Local axes, finished face up. Amber marks the projection of pockets on the underside. ID marks omitted here.',art)
 })
}

function sawHandoff(d,{parts,edges},plan,add){
 const groups=new Map(),stock=plan.limits?.lumber?'Board':'Sheet'
 for(const bin of plan.bins){
  const id=geoKey([bin.stock,bin.boardW,bin.boardH])
  if(!groups.has(id))groups.set(id,{...bin,qty:0})
  groups.get(id).qty++
 }
 const list=batch([...groups.values()].sort((a,b)=>a.stock-b.stock),6)
 const slot=uKey(d),mixed=d.uCount&&d.flatCount,open=openBack(d)
 const seats=edges.length&&(!slot||parts[0].joints)
 const blocks=open&&!slot&&blockDepth(d.thickness)>0
 const note=!edges.length?'No shared edges. Leave the walls plain.':slot?
  'Slot only marked walls before bonding. '+(mixed?'Match both wall IDs in key-schedule.csv.':'Test the first pair with the walls touching.'):
  !open?'Cut the pockets on the base underside. The side ID locates the edge. Leave the walls plain.':
   blocks?'Bond the blocks flush inside the rim before cutting pockets. Use blocks.csv for locations.':'Cut pockets into the bonded rim. Use seats.csv for centers and depths.'
 const extra=seats?'In seats.csv measure from the left outside corner, facing the wall with the cap up.':
  'Match the T number and S side on each wall to the tile schedule.'
 list.forEach((rows,i)=>{
  let art=mono(46,172,'QTY')+mono(125,172,'THICKNESS')+mono(355,172,'ALONG GRAIN × ACROSS')+mono(746,172,'FIRST LAYOUT')
  for(const [j,g] of rows.entries()){
   const y=207+j*38
   art+=line([45,y-24],[951,y-24])+mono(46,y,g.qty,17,accent)+
    label(125,y,precise(d,g.stock),17,navy,true,212)+label(355,y,precise(d,g.boardW,g.boardH),17,navy,true,378)+mono(746,y,stock+' '+pad(g.number),16,navy)
  }
  art+=line([45,417],[951,417])+label(46,445,'01   /   Cut list',19,navy,true)+
   label(46,471,'Use the layouts for rough blanks, including trim and kerf. The wall sizes in cuts.csv are finished sizes.',16,grey)+
   label(46,497,note,16,navy)+label(46,522,extra,16,grey)+
   label(46,565,'02   /   Patterns and drawings',19,navy,true)+
   label(46,591,'Match P numbers to the index in Templates - Letter.pdf. Print at Actual size and check both scale bars.',16,grey)+
   label(46,616,(seats||parts[0].joints?'See Drawing set.pdf for the individual dimensions. ':'')+(d.includeAids?'Open Jig bench.html in 05 for the printed shop aids.':'Use the quantity in the index for each pattern.'),16,grey)
  add('Stock','Stock list'+(list.length>1?'   /   '+(i+1)+' of '+list.length:''),plural(plan.bins.length,stock.toLowerCase())+'   /   '+precise(d,plan.gap)+' kerf   /   Outside stock sizes include the cutting allowance.',art)
 })
}
function cover(d,parts,pages,name,connections,overall){
 const sections=new Map()
 for(const [i,p] of pages.entries())if(!sections.has(p.stage))sections.set(p.stage,i+2)
 let art=label(44,112,name,46,navy,true,900)+line([45,141],[955,141])+
  sculpture(d,parts,[344,380,564,413])+line([659,175],[659,601])+
  mono(691,199,'ASSEMBLED SIZE',14,accent)+label(691,233,overall,21,navy,true,263)+
  label(691,267,plural(parts.length,'tile')+'   /   '+connections,17,grey,false,260)+
  mono(691,352,'BUILD GUIDE',14,accent)+mono(950,352,'PAGE',14,grey,'end')
 for(const [i,[stage,n]] of [...sections].entries()){
  const y=397+i*53
  art+=line([691,y-27],[950,y-27])+label(691,y,stage,19,navy,true)+mono(950,y,pad(n),18,accent,'end')
 }
 return {title:'Build guide',stage:'Overview',art}
}

export function guidePages(d,data,plan,patterns){
 const {parts,edges}=data
 if(!parts.length)throw Error('Draw at least one tile.')
 d=fitFork(data.joint?{...d,resolvedKey:data.joint.id,jointDepth:data.joint.depth,rimDown:!!parts[0].face}:d,parts,edges)
 const panel=d.method==='panel',print=!panel&&d.method!=='cnc'
 const method=(panel?(plan.cnc?'CNC PANELS':'PANELS'):print?'3D PRINT':'SOLID STOCK')+'   /   '+(d.inch?'INCHES':'MILLIMETERS')
 const pages=[],{steps,seams}=construction(d,data,plan)
 const builtIn=!!parts[0].tabs,connections=plural(edges.length,builtIn?'built-in tab':'key')
 const name=String(d.name||'Untitled').replace(/[\x00-\x1f]/g,' ').slice(0,38)
 const add=(stage,title,sub,art,refs)=>pages.push({title,stage,art:heading(title,sub)+art,refs})
 if(panel){
  const groups=patterns||patternsFor(d,data,d.inch)
  const {sheets,patterns:rows,ids}=indexParts(groups,shopLayout(plan))
  const jigs=d.includeAids?shopPlan(d,data,groups,plan).list:[]
  const keyPatterns=rows.filter(g=>g.kind.includes('key'))
  if(plan.cnc){
   cncHandoff(d,plan,add)
   cncHolding(fixtureArt,d,plan,add)
   const surface=toolingPage(d,data,plan,add)
   add('CAM setup','Finish the edges',surface?
    'Use the STEP faces for 3D finishing. Section angles are off square. Check each part in edge-operations.csv.':
    'Section examples. Angles shown as off square and full included V angle. Check each part in edge-operations.csv.',cncPage(d,plan,surface))
   if(uKey(d)&&edges.length)add('CAM setup','First joint   /   open rim',keySetup(d),firstJoint(d,keyPatterns.map(g=>({...g,code:g.ids[0]}))))
   for(const bin of plan.bins)cncBoard(d,bin,add)
  }else{
   sawHandoff(d,data,plan,add)
   benchHolding(fixtureArt,d,rows,jigs,add)
   const runs=keyRuns(plan,groups)
   const jobs=[]
   for(const bin of sheets){
    const card=boardCard(d,bin,ids)
    const prev=jobs.at(-1)?.card
    if(card&&prev?.signature===card.signature&&prev.refs.length<6)prev.refs.push(bin.number)
    else jobs.push({card,bin})
   }
   for(const {card,bin} of jobs){
    if(card){boardPage(d,card,add);continue}
    const pages=batch(bin.cuts,8)
    pages.forEach((cuts,i)=>add('Stock',(bin.lumber?'Board ':'Sheet ')+pad(bin.number)+'   /   Blank sizes'+(pages.length>1?'   ·   '+(i+1)+' of '+pages.length:''),
     'Sizes include trim. Keep key strips whole. P = pattern, T = tile. Reserve scrap for test cuts.',
     board(d,plan,bin)+cutRows(d,cuts)))
    boardReference(d,bin,ids,add,runs.filter(r=>r.sheet===bin.number))
   }
   markerPages(d,jigs,add)
   runPages(d,runs,add)
   const rank=g=>g.kind==='Cap'?0:g.kind==='Base'?1:g.kind.includes('key')?2:g.setup.length?4:3
   rows.sort((a,b)=>rank(a)-rank(b)||round(a.h)-round(b.h)||round(a.w)-round(b.w)||a.code.localeCompare(b.code))
   const byType=new Map()
   for(const g of rows){
    const key=g.kind==='Cap'?'Caps':g.setup.length?'Wall panels':g.kind.includes('key')?'Connecting keys':g.kind==='Backing block'?'Backing blocks':'Bases'
    if(!byType.has(key))byType.set(key,[])
    byType.get(key).push(g)
   }
   if(uKey(d)&&edges.length)add('Profiles','Test joint   /   open rim',
    'Make a test pair from the same stock. Wall slots take the key thickness.'+(d.uCount?' The U-key opening spans both walls.':''),firstJoint(d,byType.get('Connecting keys')))
   for(const [title,list] of byType){
    const wall=title==='Wall panels',cap=title==='Caps'&&!parts[0].joints
    const keys=title==='Connecting keys'
    const batches=wall&&list.length>3?wallBatches(list):[]
    const compact=batches.length<Math.ceil(list.length/3)&&batches.length>0
    const sets=compact?batches:batch(list,cap||keys?2:3)
    const counts=new Map()
    if(wall)for(const g of list)counts.set(g.kind,(counts.get(g.kind)||0)+g.ids.length)
    const total=[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([kind,n])=>n+' '+(kind==='Wall with seat'?'with rim pocket':kind.replace(' wall','').toLowerCase())).join(' / ')
    sets.forEach((rows,i)=>{
     const sub=wall?total+' overall. Outside length × height. Angles off square.'+(counts.has('Slotted wall')?' Slots (W × D) before miters.':''):
      cap?'Outside up. Marks reference the trimmed blank before bevels. Use the rough blank for printed markers.':
      title==='Caps'?'Outside face up. Corner coordinates on the matching cap drawing.':
      title==='Bases'?'Underside up. Pocket locations follow the numbered templates.':
      title==='Connecting keys'&&uKey(d)?keySetup(d):'Quantities for the full assembly. Pattern IDs match the Letter templates.'
     add('Profiles',title+(sets.length>1?'   /   '+(i+1)+' of '+sets.length:''),sub,
      wall?(compact?wallBatch:wallProfiles)(d,rows,jigs.find(j=>j.bevelGauge)):cap?capProfiles(d,rows):profileRows(d,rows)+(keys?panelSeats(d,rows):''),
      {patterns:rows.map(g=>g.code)})
    })
   }
  }
  const check=jigs.find(j=>j.bevelGauge)
  if(check)add(plan.cnc?'Tile assembly':'Profiles','Top miter   /   Wall and cap',check.id+'   /   One printed gauge for both 45° bevels. Check the first pair before cutting the batch.',miterPage(d,check,jigs.filter(j=>j.ends)))
  const families=parts[0].joints?[[{tile:parts[0]}]]:panelFamilies(parts)
  capHolding(fixtureArt,d,parts,jigs,add)
  for(const family of families){
   const t=family[0].tile
   if(!t.joints){
    const familyIDs=new Set(family.map(({tile})=>tileID(tile.i)))
    const shoe=jigs.find(j=>j.type==='corner'&&j.belt&&j.refs.some(id=>familyIDs.has(id)))
    add('Tile assembly','Fold-up   /   '+plural(t.n,'side'),shoe?'Dry-fit the cap first. Use '+shoe.id+' on walls at least '+precise(d,2*shoe.centers[0]+shoe.setback)+' high. Tape shorter rings.':'Rehearse one set dry. Keep the first verified wall as a reference for the batch.',foldPage(d,t,shoe))
    if(shoe?.upperRefs.length)add('Tile assembly','Tall corner shoes   /   '+plural(t.n,'side'),
     shoe.id+'   /   Print '+shoe.count+' identical shoes. Both bands share each shoe. Reuse the set for the next tile.',tallShoePage(d,shoe))
   }
   add('Tile assembly','Tile assembly   /   '+plural(t.n,'side'),plan.cnc?
    (t.joints?'Use the cap mark for S01. Match the wall IDs in counterclockwise order around each cap, outside face up.':'Match the tile number on each cap and wall. Count sides counterclockwise from S01. Keep S01 marked for layout.'):t.joints?'Typical assembly. Individual wall lengths and corner angles follow the numbered tile drawings.':
    plural(family.length,'tile')+' with this footprint. Mark S01 at the layout tick. Match-mark wall tops and cap underside at dry fit.',
    tileBuild(d,t,ids),{tiles:family.map(({tile})=>tile.i+1),typical:!!t.joints})
  }
  if(plan.cnc){
   if(edges.length)cncAssembly(d,parts,keyPatterns,add)
  }else{
   const diagram=uKey(d)&&!parts[0].joints&&edges.length>0
   const scheduleRows=assemblyRows(d,parts,ids,diagram)
   if(diagram)scheduleRows.sort((a,b)=>a.h-b.h||a.t.n-b.t.n)
   const lists=batch(scheduleRows,diagram?6:11)
   lists.forEach((rows,i)=>add('Tile assembly','Tile schedule'+(lists.length>1?'   /   '+(i+1)+' of '+lists.length:''),
     diagram?'Heavy lines mark slotted walls. S01 at bottom, then counterclockwise. Total H includes the cap.':'P = pattern. S = wall position in the top view. Heights include the cap and any base.',diagram?slotSchedule(d,rows):schedule(d,rows)))
  }
 }else if(print)printHandoff(d,data,plan,add)
 else solidHandoff(d,data,patterns,add)
 if(edges.length){
  const pack=print?null:supportPlan(fixtureArt,d,parts,seams,add)
  if(builtIn)add('Assembly','Built-in butterfly tabs','Assemble on a flat surface with the finished faces up. Start with the first tile in the following layout.',tabSection(d,data.joint))
  else if(!panel)add('Assembly','Key placement','Underside view of adjacent tiles. One key per shared pocket.',seamSection(d,edges.length))
  const scale=fit(parts.flatMap(t=>move(t.points,t.x,t.y)),0,0,416,254).k
  const pairable=panel&&parts.length<100&&edges.length<1000&&steps.length>1&&parts.every(t=>t.flat*scale>=36)&&steps.every(s=>s.placements.every(p=>p.keys.length<=6))
  if(pairable)batch(steps,2).forEach((pair,i)=>{
   const first=2*i
   if(pair.length===1)add('Assembly','Layout   /   '+(first+1)+' of '+steps.length,'Underside view. Align the bottom edges.',placement(d,parts,seams,pair[0],parts,pack))
   else add('Assembly','Layout   /   '+(first+1)+' and '+(first+2)+' of '+steps.length,'Underside up. Fit the keys in each row before adding the next tile. '+(d.numbers?'IDs correspond to the underside numbers.':'IDs are for placement only.'),pairedLayout(d,parts,seams,pair,first,pack))
  })
  else{
   // A full mosaic repeated every six tiles can take hundreds of MB and
   // makes IDs illegible. Include the entire active run and its neighbors.
   const nearby=print&&parts.length>128?parts.map(()=>[]):null
   if(nearby)for(const [a,b] of edges){nearby[a].push(b);nearby[b].push(a)}
   const ids=print?'Match IDs to the plate maps. ':d.numbers?'IDs correspond to the underside numbers. ':'IDs are for placement only. '
   steps.forEach((step,i)=>{
    const local=nearby?[...new Set(step.added.flatMap(k=>[k,...nearby[k]]))].map(k=>parts[k]):parts
    add('Assembly','Layout   /   '+(i+1)+' of '+steps.length,
     (builtIn?'Top view. ':'Underside view. ')+ids+(nearby?'Detail of this step and its neighbors.':'All bottom edges share one plane.'),
     placement(d,local,seams,step,parts,pack))
   })
  }
 }
 const [[l,r],[b,u]]=bounds(parts.flatMap(t=>move(t.points,t.x,t.y)))
 add('Assembly','Completed sculpture',plural(parts.length,'tile')+'    /    '+connections+'    /    '+size(d,r-l,u-b,Math.max(...parts.map(t=>t.h)))+' overall',
   mapArt(d,parts,seams,null,[264,371,406,360],true)+sculpture(d,parts,[728,366,427,370])+
   mono(46,590,'TOP VIEW   /   TILE IDs',14)+mono(525,590,'ASSEMBLED',14)+
   (edges.length?label(46,622,'Support each tile independently. '+(builtIn?'Tabs':'Keys')+' are for alignment only.',15,grey):''))
 pages.unshift(cover(d,parts,pages,name,connections,bench(d,r-l,u-b,Math.max(...parts.map(t=>t.h)))))
 return pages.map(({art,title,stage,refs},i)=>({title,refs,svg:frame(i?name:'Build guide',art,i,pages.length,method+'   /   '+stage.toUpperCase(),sawInches(d))}))
}
