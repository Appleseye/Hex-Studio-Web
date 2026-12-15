// Printable fabrication sequence. Pattern numbers follow the template index.
import {backToFront} from './drawings.js'
import {sequence,tabSpec} from './assembly.js'
export {sequence}
import {base,capSize,fitFork,forKey,fork,lid,openBack,seatLocations,straight,uKey,wallSet,panelID,blockDepth} from './fabrication.js'
import {panelFamilies} from './groups.js'
import {patternsFor} from './templates.js'
import {paperInches,sawInches} from './units.js'
import {sheetWidth,sheetHeight} from './sheets.js'
import {butterfly,keyScale,samplePath,keyDepth} from './joints.js'

const navy='#282923',ink='#533a32',accent='#9b451e',grey='#595751',pale='#ddd6cb'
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
const bounds=pts=>[0,1].map(i=>{const a=pts.map(p=>p[i]);return [Math.min(...a),Math.max(...a)]})
function fit(points,cx,cy,w,h){
 const [[l,r],[b,u]]=bounds(points),k=Math.min(w/Math.max(.001,r-l),h/Math.max(.001,u-b))
 const f=([x,y])=>[cx+(x-(l+r)/2)*k,cy+(y-(u+b)/2)*k]
 f.k=k
 return f
}
function arrow(x,y,len=36){
 return line([x,y],[x,y+len-3],accent,2.7)+poly([[x-6,y+len-9],[x+6,y+len-9],[x,y+len]],accent,accent)
}
const tones=[['#ffdda2','#c57a46','#94502e','#eec18a'],['#efb879','#ac5a34','#79402d','#db9558'],['#d99764','#94452c','#663627','#bf7348']]
function grain(p,c){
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
function frame(title,art,i,n,method,approx){
 const hex=[[0,-10],[9,-5],[9,5],[0,10],[-9,5],[-9,-5]]
 return '<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" stroke-linejoin="round">'+
  box(0,0,1000,707,'#ffffff')+poly(move(hex,54,39),accent,accent)+line([45,34],[54,39],'#ffffff',1.5)+line([54,39],[63,34],'#ffffff',1.5)+line([54,39],[54,49],'#ffffff',1.5)+
  label(72,45,'Hex Studio',18,navy,true)+mono(214,44,method,13,grey)+mono(955,44,pad(i+1)+'  /  '+pad(n),15,accent,'end')+
  art+line([44,640],[956,640])+box(44,639,912*(i+1)/n,3,accent)+label(44,673,title,15,grey,true,595)+mono(956,673,approx?'~ NEAREST 1/16 IN   /   USE FULL-SIZE PATTERNS FOR FIT':'ASSEMBLY GUIDE    /    NOT TO SCALE',12,grey,'end')+'</svg>'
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
    edge.push(loc(l,z0),loc(l,z0+slot.depth),loc(r,z0+slot.depth),loc(r,z0))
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
const precise=(d,...dims)=>measure(d,dims,true)
const plural=(n,s)=>n+' '+s+(n===1?'':'s')
const code=i=>'P'+String(i+1).padStart(3,'0')
const go=(x,y,w=35)=>line([x,y],[x+w-2,y],accent,2)+poly([[x+w-9,y-5],[x+w,y],[x+w-9,y+5]],accent,accent)
const heading=(title,sub)=>label(43,99,title,34,navy,true,902)+label(45,133,sub,17,grey,false,902)
const kindName={cap:'Cap',wall:'Wall',base:'Base',pad:'Backing block',key:'Key'}
const rowColors={cap:'#be7c46',wall:'#ffdc9f',base:'#d6ab8d',pad:'#ad9375',key:'#8d4c33'}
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
   const k=[p.kind,w.toFixed(5),h.toFixed(5),!!p.turn].join('/')
   if(!cuts.has(k))cuts.set(k,{kind:p.kind,w,h,turn:p.turn,patterns:new Set(),qty:0})
   const item=cuts.get(k)
   item.patterns.add(g.code)
   item.qty++
   g.w=w;g.h=h
  }
  const sorted=[...cuts.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.h-b.h||a.w-b.w)
  return {...bin,cuts:sorted}
 })
 return {sheets,patterns,ids}
}
function board(d,plan,bin){
 const {items,stock,number}=bin
 const k=412/sheetWidth
 const face=move([[0,0],[412,0],[412,-206],[0,-206]],43,536)
 const raw=[[45,256],[205,256],[249,184],[89,184]]
 let pic=solid(move(raw,0,8),raw,tones[0])+
  mono(268,196,'RAW STOCK',14,accent)+label(268,223,size(d,sheetWidth,sheetHeight),20,navy,true,192)+
  label(268,249,precise(d,stock)+' thick',17,grey)+
  arrow(146,278,35)+mono(268,305,plural(items.length,'blank').toUpperCase(),15,accent)+
  solid(move(face,0,8),face,['#fcf2df','#b97845','#c98756','#eddbbe'])
 // Show the actual blank rectangles, preserving the sheet grain axis and kerf.
 for(const p of items){
  const x=43+p.x*k,y=536-(p.y+p.h)*k
  pic+=poly(move(rect(p.w*k,p.h*k),x,y),rowColors[p.kind],ink,.47)
 }
 pic+=mono(44,578,'GRAIN',14,grey)+go(99,573,86)+label(216,578,(plan.cnc?'Cutter spacing  ':'Kerf  ')+precise(d,plan.gap),16,navy,true)+
  label(44,609,'Face up   /   '+(plan.grain||'vertical')+' wall grain   /   Sheet '+number+' of '+plan.bins.length,15,grey)
 return pic
}
function cutRows(d,rows){
 return mono(494,184,'BLANK',14)+mono(642,184,'WIDTH × HEIGHT',14)+mono(948,184,'QTY',14,grey,'end')+
 rows.map(({kind,w,h,patterns,qty},i)=>{
  const y=201+i*51
  const refs=[...patterns].sort()
  return line([494,y],[951,y])+box(495,y+11,12,12,rowColors[kind])+label(516,y+23,kindName[kind],16,navy,true,120)+
   label(642,y+23,measure(d,[w,h],kind==='key'||kind==='pad'),16,navy,false,247)+mono(948,y+23,qty,17,navy,'end')+
   mono(516,y+42,refs.length<=8?refs.join('  '):refs.length+' profiles   /   See pattern index',13,grey)
 }).join('')
}
// Finished face and horizontal section on the same row. A slot remains
// visible in elevation while the end cuts read in plan.
function profile(d,g,y){
 const {w,h,stock,outline,kind,setup,detail}=g
 const wall=setup.length>0,slot=kind==='Slotted wall',key=kind.includes('key')
 const [[left,right],[low,high]]=bounds(outline)
 const k=Math.min(124/w,(wall?75:kind==='Cap'&&lid(d)==='miter'?77:86)/h)
 const at=([x,z])=>[435+(x-(left+right)/2)*k,y-(z-(low+high)/2)*k-3]
 const face=outline.map(at)
 const avg=(left+right)/2
 let art=blank(rect(w,h),239,y-3,w*k+6,h*k+6,6)+go(319,y,31)
 const bodyColor=key?tones[2]:tones[1]
 const front=wall?face.map(([x,z])=>[x,z-9]):face
 // Bevel boundaries, pocket locations and slots are derived from the same patterns as the templates.
 art+=poly(front,bodyColor[0])+grain(front,bodyColor[3])
 const info=[]
 if(wall){
  const [a,b,grainDirection,seat,drop]=setup
  const trim=angle=>stock*Math.tan(Math.PI*angle/180)
  const l=trim(a),r=trim(b),s=Math.min(122/w,17/stock)
  const end=[[0,0],[w,0],[w-r,stock],[l,stock]].map(([x,z])=>[435+(x-w/2)*s,y+55-z*s])
  art+=poly(end,tones[0][0])
  const ang=v=>+v.toFixed(2)+'°'
  info.push('Ends   '+(Math.abs(a-b)<.0001?ang(a)+' both':ang(a)+' L   /   '+ang(b)+' R')+' off square')
  info.push('Inside   '+size(d,w-l-r)+'    /    Grain '+grainDirection)
  if(drop)info.push('Top miter   45°')
  if(slot){
   const f=fork(d),center=outline[1][0]+f.slot/2
   info.push('Slot   '+precise(d,f.slot,f.depth)+' from bottom')
   info.push(Math.abs(center-avg)<.0001?'Centered on outside face':'Center   '+precise(d,center)+' from left')
  }else if(seat!=null){
   info.push('Seat center   '+precise(d,seat)+' from left')
   const x=at([seat,0])[0],z=at([seat,0])[1]-9
   art+=line([x,z],[x,z-Math.min(12,h*k*.7)],ink,2)
  }
 }else if(kind==='Cap'){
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
 }else if(kind==='U-key'){
  const f=fork(d)
  info.push('Opening   '+precise(d,f.gap,f.prong)+' wide × deep','Bridge   '+precise(d,f.web))
 }else if(kind==='Flat key'||kind==='Straight key'){
  info.push('Rectangular section','Finished to blank size')
 }else if(kind==='Backing block'){
  info.push('Flush with inside rim','Pocket shared with wall')
 }else info.push('Profile   /   '+g.code,'Waist centered on seam')
 return art+info.map((v,i)=>label(550,y-(info.length-1)*11+i*22+5,v,16,i?grey:navy,!i,kind==='Cap'&&detail.length?330:399)).join('')
}
function profileRows(d,rows){
 return mono(45,170,'PATTERN',14)+mono(181,170,'BLANK',14)+mono(377,170,'FINISHED',14)+mono(550,170,'PROFILE DETAILS',14)+
 rows.map((g,i)=>{
  const y=258+i*147
  return line([45,y-71],[951,y-71])+mono(45,y-39,g.code,16,accent)+label(45,y-12,lotName(g),17,navy,true,118)+
   label(45,y+14,'Qty   '+g.ids.length,17,navy,true)+label(45,y+40,precise(d,g.stock)+' stock',14,grey,false,112)+
   profile(d,g,y)+label(176,y+61,measure(d,[g.w,g.h],g.kind.includes('key')||g.kind==='Backing block'),15,navy,true,183)
 }).join('')
}

function keyLocations(d,{parts,edges}){
 const seats=parts.map(t=>seatLocations(t,d.thickness||1))
 return edges.map(([i,j,s],k)=>{
  const t=parts[i],p=seats[i][t.sides.indexOf(s)]
  return {x:t.x+p.x,y:t.y+p.y,a:p.angle*Math.PI/180,size:Math.min(t.flat,parts[j].flat),flat:d.plan?.[k]?.flat}
 })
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

function placement(d,parts,seams,step,index){
 if(parts[0].tabs)return mapArt(d,parts,seams,step,[333,399,545,407])+line([625,195],[625,610])+
  label(658,204,'Lower in this order',20,navy,true)+step.added.map((i,j)=>{
   const t=parts[i],y=251+42*j
   return mono(658,y,pad(t.install),15,grey)+label(701,y,tileID(i),19,accent,true)+label(776,y,size(d,+t.h.toFixed(2))+' tall',16,grey,false,170)
  }).join('')+label(658,523,'Finished face up',18,navy,true)+
  label(658,551,'Amber tiles go in now.',15,grey)+label(658,575,'Pale tan tiles stay in place.',15,grey)+
  label(658,599,'Lift in reverse order to disassemble.',15,grey)
 const sorted=step.keys.slice().sort((a,b)=>a-b)
 const row=(y,title,items)=>{
  const rows=batch(items,6)
  return {art:label(658,y,title,17,navy,true)+rows.map((a,i)=>mono(658,y+26+i*20,a.join('  '),13,grey)).join(''),height:42+20*rows.length}
 }
 let y=220,right=''
 const add=(s,list)=>{if(list.length){const r=row(y,s,list);right+=r.art;y+=r.height}}
 add('Tile IDs',step.added.map(tileID))
 for(const flat of [false,true]){
  const keys=sorted.filter(k=>!!seams[k].flat===flat)
  add(keys.length+' × '+(flat?'flat key  /  outlined':uKey(d)?'U-key  /  solid':straight(d)?'straight key':'butterfly key'),keys.map(k=>'K'+(k+1)))
 }
 return mapArt(d,parts,seams,step,[333,399,545,407])+line([625,195],[625,610])+right+
  label(658,548,'Underside up',19,accent,true)+label(658,575,index?'Pale tiles are already in place.':'Outlined tiles form the first group.',15,grey)+
  label(658,599,'Symbols mark the new connections.',15,grey)
}


function assemblyRows(d,parts,ids){
 const builds=new Map()
 for(const t of parts){
  const id=t.i+1,cap=ids.get('C'+id).code,baseID=ids.get('B'+id)?.code
  const wallIDs=t.points.map((_,i)=>ids.get(panelID(id,i+1)).code)
  const key=JSON.stringify([cap,baseID,wallIDs,t.h])
  if(!builds.has(key))builds.set(key,{cap,baseID,wallIDs,h:t.h,tiles:[],t})
  builds.get(key).tiles.push(tileID(t.i))
 }
 return [...builds.values()].flatMap(row=>batch(row.tiles,6).flatMap(tiles=>batch(row.wallIDs,10).map((walls,i)=>({...row,tiles,walls,start:i*10}))))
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
function tileBuild(d,t,ids){
 const id=t.i+1,walls=wallSet(t,d)
 const s=ids.get('C'+id),z=ids.get('B'+id)
 const dress=lid(d)==='overlay'?'Full cap above the walls':lid(d)==='inset'?'Inset flush with the rim':'45° cap and wall miters'
 const key=!t.sides.length?(z?'Base '+z.code:'Open back'):z?'Base '+z.code+'   /   pockets underneath':uKey(d)?'Open back   /   slots at bottom':blockDepth(d.thickness)?'Backing blocks flush with rim':'Open back   /   seats at bottom'
 const top=t.points.map(([x,y])=>[x,-y]),f=fit(top,690,316,307,225)
 const center=f([0,0])
 const ring=poly(top.map(f),tones[0][0])+poly(walls.map(w=>f([w.inner[0],-w.inner[1]])),'#ffffff')+
 walls.map(({inner:[x,y]},i)=>{
  const a=f(top[i]),b=f(top[(i+1)%t.n])
  const m=[(a[0]+b[0])/2,(a[1]+b[1])/2],angle=Math.atan2(m[1]-center[1],m[0]-center[0])
  return line(a,f([x,-y]),ink,1)+(t.joints&&i?'':mono(m[0]+Math.cos(angle)*24,m[1]+Math.sin(angle)*20+5,'S'+pad(i+1),14,navy,'middle'))
 }).join('')
 return exploded(d,t)+ring+mono(45,171,'COMPONENTS   /   '+tileID(t.i),14,accent)+mono(509,171,'WALL RING   /   TOP VIEW',14,accent)+
  line([463,174],[463,604])+label(46,572,s.code+'   /   '+dress,18,navy,true,403)+
  label(46,601,key,16,grey,false,398)+
  go(484,514,41)+sculpture(d,[t],[590,533,104,108])+
  label(671,519,plural(t.n,'wall')+'   /   '+size(d,walls[0].h)+' high',17,navy,true,277)+
  label(671,546,'Overall height   '+size(d,t.h),16,grey,false,276)+label(671,573,'Stock   '+precise(d,d.thickness),16,grey)
}
function keySetup(d){
 const f=fork(d)
 return (f.matched?precise(d,f.slot)+' bit. ':'')+'Wall slots   '+precise(d,f.slot,f.depth)+' wide × deep from rim. '+
  (f.clearance?precise(d,f.clearance)+' total side clearance. ':'Nominal fit. ')+'Test on scrap before cutting the batch.'
}
function tabSection(d){
 const {reach,root,slope}=tabSpec
 // Side section, with the socket tile above the tab and then fully seated.
 const pair=(x,drop)=>{
  const y=486,k=13,b=y-drop,w=128,h=165
  const left=[[x-w,y],[x-w,y-h],[x,y-h],[x,y-root*k],[x+reach*k,y-(root-slope*reach)*k],[x+reach*k,y]]
  const right=[[x,b-6*k],[x,b-h],[x+w,b-h],[x+w,b],[x+4.2*k,b],[x+4.2*k,b-6*k]]
  return line([x-162,y+1],[x+162,y+1],grey,1.6)+poly(left,tones[0][0])+poly(right,tones[2][0])+
   (drop?arrow(x+94,b+9,drop-17):'')
 }
 return pair(270,96)+pair(730,0)+line([500,188],[500,603])+
  label(104,536,'Lower the socket tile',20,navy,true)+label(104,568,'Keep the tabbed tile flat on its rim.',16,grey)+
  label(564,536,'Seat both rims flush',20,navy,true)+label(564,568,'The tab slides into the open socket.',16,grey)+
  label(104,622,'Section through a seam   /   Tab reach '+precise(d,reach)+'   /   Socket depth '+precise(d,keyDepth(d)),15,grey)
}
function seamSection(d,n){
 const configs=uKey(d)?[false,true].filter(flat=>flat?d.flatCount:d.uCount):[false]
 return configs.map((flat,i)=>{
  const x=271+i*460,b=482
  const f=uKey(d)?fork(forKey(d,flat)):null
  let art=''
  if(f){
   const k=Math.min(290/f.width,169/f.height),w=f.w*k
   for(const j of [-1,0])art+=poly(move(rect(w,208-f.depth*k),x+j*w,b-208),tones[j?0:1][0])
   art+=poly(f.outline.map(([a,h])=>[x+a*k,b-h*k]),tones[2][1])
  }else{
   const p=straight(d)?rect(16,8):samplePath(butterfly(keyScale(d)))
   for(const j of [-1,0])art+=poly(move(rect(131,193),x+j*131,273),tones[j?0:1][0])
   art+=blank(p,x,370,164,118,1,keyColors)
  }
  const name=f?flat?'Flat key':'U-key':straight(d)?'Straight key':'Butterfly key'
  const qty=f?flat?d.flatCount:d.uCount:n
  const txt=f?flat?'Across the paired wall slots':'Prongs inside adjacent walls':'Waist centered over the seam'
  return art+label(x-165,219,name+'   × '+qty,24,navy,true)+label(x-165,536,straight(d)?'Centered across paired pockets':txt,18,navy,true)+
   label(x-165,566,f?'Flush with the underside of both walls':'Flush with both pocket openings',16,grey)
 }).join('')+line([500,186],[500,591])+(configs.length===2?'':label(557,229,'Joint dimensions',22,navy,true)+
   (uKey(d)?['Wall stock   '+precise(d,d.thickness),'Slot width   '+precise(d,fork(d).slot),'Depth from rim   '+precise(d,fork(d).depth),'Key stock   '+precise(d,fork(d).keyStock)]:
   ['Pocket depth   '+precise(d,keyDepth(d)),straight(d)?'Bond the straight key in both seats.':'Wide ends seat on opposite sides.'])
    .map((v,i)=>label(557,289+i*44,v,18,navy,false,375)).join(''))
}
export function guidePages(d,data,plan,patterns){
 const {parts,edges}=data
 if(!parts.length)throw Error('Draw at least one tile.')
 d=fitFork(data.joint?{...d,resolvedKey:data.joint.id}:d,parts,edges)
 const panel=d.method==='panel',print=!panel&&d.method!=='cnc'
 const method=(panel?'PANELS':print?'3D PRINT':'SOLID STOCK')+'   /   '+(d.inch?'INCHES':'MILLIMETERS')
 const pages=[],steps=sequence(data),seams=keyLocations(d,data)
 const builtIn=!!parts[0].tabs,connections=plural(edges.length,builtIn?'built-in tab':'key')
 const name=String(d.name||'Untitled').replace(/[\x00-\x1f]/g,' ').slice(0,38)
 const add=(stage,title,sub,art)=>pages.push({title,stage,art:heading(title,sub)+art})
 if(panel){
  const {sheets,patterns:rows,ids}=indexParts(patterns||patternsFor(d,data),plan)
  for(const bin of sheets){
   const pages=batch(bin.cuts,8)
   pages.forEach((cuts,i)=>add('Stock','Sheet '+pad(bin.number)+'   /   Blank sizes'+(pages.length>1?'   ·   '+(i+1)+' of '+pages.length:''),
    sawInches(d)?'Allow extra stock at rounded marks. Fit to the full-size patterns. Wall sizes are outside length × height.':'Rectangular blanks before shaping. Wall sizes are outside length × height. P numbers refer to the full-size patterns.',
    board(d,plan,bin)+cutRows(d,cuts)))
  }
  const byType=new Map()
  for(const g of rows){
   const key=g.setup.length?'Wall panels':g.kind.includes('key')?'Connecting keys':g.kind==='Backing block'?'Backing blocks':openBack(d)?'Caps':'Caps and bases'
   if(!byType.has(key))byType.set(key,[])
   byType.get(key).push(g)
  }
  for(const [title,list] of byType){
   const sets=batch(list,3)
   sets.forEach((rows,i)=>add('Profiles',title+(sets.length>1?'   /   '+(i+1)+' of '+sets.length:''),
    title==='Wall panels'?'Outside faces above end sections. Slots are width × depth from the bottom edge.':
    title==='Connecting keys'&&uKey(d)?keySetup(d):
    'Quantities cover the entire build. Match each pattern ID to the template index for individual part numbers.',profileRows(d,rows)))
  }
  const families=parts[0].joints?[[{tile:parts[0]}]]:panelFamilies(parts)
  for(const family of families){
   const t=family[0].tile
   add('Tile assembly','Tile assembly   /   '+plural(t.n,'side'),t.joints?'Typical assembly. Individual wall lengths and corner angles follow the numbered tile drawings.':
    plural(family.length,'tile')+' with this footprint. The schedule gives the wall patterns and heights for each tile.',
    tileBuild(d,t,ids))
  }
  const lists=batch(assemblyRows(d,parts,ids),11)
  lists.forEach((rows,i)=>add('Tile assembly','Tile schedule'+(lists.length>1?'   /   '+(i+1)+' of '+lists.length:''),
    'P identifies the pattern. S identifies the wall position in the top view. Sequential lists begin at the side shown.',schedule(d,rows)))
 }else{
  if(print){
   const sorted=[...parts].sort((a,b)=>a.h-b.h)
   const examples=[...new Set([sorted[0],sorted[Math.floor(parts.length/2)],sorted.at(-1)])]
   add('Parts',plural(plan.bins.length,'print plate'),plural(parts.length,'tile')+' and '+connections+' total. Plate contents are listed in Start here.',
    examples.map((t,i)=>{
     const x=495+(i-(examples.length-1)/2)*302
     return sculpture(d,[t],[x,320,232,224])+mono(x,489,tileID(t.i),19,accent,'middle')+mono(x,518,size(d,t.h)+' tall',15,grey,'middle')
    }).join('')+label(50,600,'Individual files duplicate the parts on the plates.',18))
  }else{
   const rows=(patterns||patternsFor(d,data)).map((g,i)=>{
    const [[l,r],[b,u]]=bounds(g.outline)
    return {...g,code:d.solidMode==='manual'?code(i):g.ids[0],w:r-l,h:u-b}
   })
   for(const rowsOnPage of batch(rows,3))add('Stock','Solid stock   /   Profiles','Underside views. Dimensions refer to the bounding rectangle of each profile.',profileRows(d,rowsOnPage))
  }
 }
 if(edges.length){
  if(builtIn)add('Assembly','Built-in butterfly tabs','Assemble on a flat surface with the finished faces up. Start with the first tile in the following layout.',tabSection(d))
  else add('Assembly','Key placement',uKey(d)?'Section through adjacent walls. The key bridges both slots at the open rim.':'Underside view of adjacent tiles. One key per shared pocket.',seamSection(d,edges.length))
  steps.forEach((step,i)=>add('Assembly','Layout   /   '+(i+1)+' of '+steps.length,
   (builtIn?'Top view. ':'Underside view. ')+(d.numbers?'IDs correspond to the underside numbers.':'IDs are for placement only.')+' All bottom edges share one plane.',
   placement(d,parts,seams,step,i)))
 }
 const [[l,r],[b,u]]=bounds(parts.flatMap(t=>move(t.points,t.x,t.y)))
 add('Assembly','Completed sculpture',plural(parts.length,'tile')+'    /    '+connections+'    /    '+size(d,r-l,u-b,Math.max(...parts.map(t=>t.h)))+' overall',
   mapArt(d,parts,seams,null,[264,371,406,360],true)+sculpture(d,parts,[728,366,427,370])+
   mono(46,590,'TOP VIEW   /   TILE IDs',14)+mono(525,590,'ASSEMBLED',14)+
   (edges.length?label(46,622,'Support each tile independently. '+(builtIn?'Tabs':'Keys')+' are for alignment only.',15,grey):''))
 return pages.map(({art,title,stage},i)=>({title,svg:frame(name,art,i,pages.length,method+'   /   '+stage.toUpperCase(),sawInches(d))}))
}
