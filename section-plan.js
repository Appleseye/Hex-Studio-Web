import {boundsOf} from './section-bounds.js'
import {sectionMinHeight,sectionMinSpan,sectionCornerID} from './section-mesh.js'
import {sectionMaterial} from './section-material.js'
import {margin} from './plates.js'

const EPS=1e-5
const hash=([x,y])=>sectionCornerID(x,y)
const distance=({x,y},{a,b})=>{
 const u=b[0]-a[0],v=b[1]-a[1],dx=x-a[0],dy=y-a[1]
 const t=Math.min(1,Math.max(0,(dx*u+dy*v)/(u*u+v*v)))
 return (dx-u*t)**2+(dy-v*t)**2
}
const dz=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
function inside(lines,p){
 let c=false
 for(const {a:[x,y],b:[u,v]} of lines){
  if((y>p.y)!==(v>p.y)&&p.x<x+(u-x)*(p.y-y)/(v-y))c=!c
 }
 return c
}
const splitError='The sections cannot fit this bed. Try a smaller output size or a larger printer.'
function partition(data,bounds,X,Y,rectangular){
 const {parts,edges,width}=data,{left,top,width:w,height:h}=bounds
 const near=Array.from(parts,()=>[])
 for(const [i,j] of edges){near[i].push(j);near[j].push(i)}
 const visit=new Set([0])
 for(const i of visit)for(const j of near[i])visit.add(j)
 if(visit.size!==parts.length)throw Error('Join the separate islands in Draw before printing sections.')
 const span=(n,size)=>rectangular?Math.ceil(Math.round(n/width)/Math.floor((size+EPS)/width)):Math.ceil((n-EPS)/size)
 let cols=span(w,X),rows=span(h,Y)
 for(let attempt=0;attempt<28;attempt++){
  if(cols*rows>256)throw Error(splitError)
  const cells=parts.map(p=>Math.floor((p.x-left)/w*cols)+cols*Math.floor((top-p.y)/h*rows))
  const map=new Array(parts.length),groups=[]
  let growX=false,growY=false
  for(const t of parts){
   if(map[t.i])continue
   const g={tiles:[t]}
   map[t.i]=g
   for(const p of g.tiles)for(const j of near[p.i]){
    if(!map[j]&&cells[j]===cells[t.i]){map[j]=g;g.tiles.push(parts[j])}
   }
   Object.assign(g,boundsOf(g.tiles))
   growX||=g.width>X+EPS;growY||=g.height>Y+EPS
   groups.push(g)
  }
  if(growX||growY){cols+=+growX;rows+=+growY;continue}
  // Edge islands from cuts through an irregular grid belong to the
  // neighbour with the most shared edges that still fits on the bed.
  groups.sort((a,b)=>a.tiles.length-b.tiles.length)
  for(const g of groups){
   if(!g.tiles.length||g.width>=sectionMinSpan&&g.height>=sectionMinSpan&&g.tiles.length>=parts.length/(cols*rows)*.35)continue
   const counts=new Map()
   for(const t of g.tiles)for(const j of near[t.i]){
    const other=map[j]
    if(other!==g)counts.set(other,(counts.get(other)||0)+1)
   }
   for(const [other] of [...counts].sort((a,b)=>b[1]-a[1])){
    if(Math.max(other.right,g.right)-Math.min(other.left,g.left)>X+EPS||
       Math.max(other.top,g.top)-Math.min(other.bottom,g.bottom)>Y+EPS)continue
    for(const t of g.tiles)map[t.i]=other
    other.tiles=other.tiles.concat(g.tiles)
    Object.assign(other,boundsOf(other.tiles))
    g.tiles=[]
    break
   }
  }
  const groupsUsed=groups.filter(g=>g.tiles.length)
  if(groupsUsed.length>100)throw Error('Over 100 sections. Reduce the output dimensions or choose a bigger printer.')
  groupsUsed.sort((a,b)=>cells[a.tiles[0].i]-cells[b.tiles[0].i]||a.left-b.left)
  return groupsUsed.map((g,i)=>({id:i+1,tiles:g.tiles,x:(g.left+g.right)/2,y:(g.top+g.bottom)/2,w:g.width,h:g.height,lines:[],sockets:[]}))
 }
 throw Error(splitError)
}
function perimeters(sections){
 const open=new Map(),seams=new Map()
 for(const s of sections)for(const tile of s.tiles){
  const pts=tile.points.map(([u,v])=>[tile.x+u,tile.y+v])
  let a=pts.at(-1),from=hash(a)
  for(const b of pts){
   const to=hash(b)
   if(to===from)continue
   const match=open.get(to+';'+from)
   if(!match)open.set(from+';'+to,{a,b,from,to,s})
   else{
    open.delete(to+';'+from)
    if(match.s!==s){
     const k=match.s.id+'-'+s.id
     if(!seams.has(k))seams.set(k,{A:match.s,B:s,lines:[]})
     const joint=seams.get(k)
     match.join=joint
     match.s.lines.push(match);joint.lines.push(match)
     s.lines.push({a,b,from,to,join:joint})
    }
   }
   a=b;from=to
  }
 }
 for(const line of open.values())line.s.lines.push(line)
 for(const s of sections){
  const next=new Map(s.lines.map(line=>[line.from,line]))
  const invalid='A section touches itself at a corner. Fill the gap in Draw or adjust output size.'
  if(next.size!==s.lines.length)throw Error(invalid)
  s.loops=[]
  while(next.size){
   const start=next.keys().next().value,loop=[]
   let id=start
   do{
    const line=next.get(id)
    if(!line)throw Error(invalid)
    next.delete(id);loop.push(line.a);id=line.to
   }while(id!==start)
   s.loops.push(loop.filter(([x,y],i)=>{
    const [u,v]=loop[(i+1)%loop.length],[p,q]=loop[(i+loop.length-1)%loop.length]
    return Math.abs((u-x)*(y-q)-(v-y)*(x-p))>1e-9
   }))
  }
 }
 return seams
}
function connections(sections,seams){
 const keys=[],link=sections.map(()=>[])
 for(const joint of seams.values()){
  const {A,B,lines}=joint
  const samples=[]
  let total=0
  for(const {a,b} of lines){
   const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
   const n=Math.ceil(length/6)
   total+=length
   for(let i=0;i<n;i++){
    const f=(i+.5)/n
    samples.push({x:a[0]+f*dx,y:a[1]+f*dy,angle:Math.atan2(-dx,dy)*180/Math.PI,ux:dy/length,uy:-dx/length})
   }
  }
  if(total<8)continue
  const xs=samples.map(p=>p.x),ys=samples.map(p=>p.y)
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
  const borders=A.lines.concat(B.lines).filter(l=>l.join!==joint)
  for(const fraction of Math.max(w,h)>90?[.3,.7]:[.5]){
   const target={x:x+w*fraction,y:y+h*fraction}
   samples.sort((a,b)=>dz(a,target)-dz(b,target))
   const p=samples.find(p=>{
    if(keys.some(k=>dz(k,p)<18**2)||borders.some(l=>distance(p,l)<8.5**2))return false
    // Both retaining lobes have to land on their own side of a zigzag.
    for(const sign of [-1,1])for(const offset of [-1.4,1.4]){
     if(!inside(sign<0?A.lines:B.lines,{x:p.x+sign*p.ux*3-offset*p.uy,y:p.y+sign*p.uy*3+offset*p.ux}))return false
    }
    return true
   })
   if(!p)continue
   const {x:px,y:py,angle}=p
   keys.push({x:px,y:py,angle,a:A.id,b:B.id})
   for(const s of [A,B])s.sockets.push({x:px-s.x,y:py-s.y,angle})
   link[A.id-1].push(B.id-1);link[B.id-1].push(A.id-1)
  }
 }
 const connected=new Set([0])
 for(const i of connected)for(const j of link[i])connected.add(j)
 if(connected.size!==sections.length)throw Error('A section has no room for a connecting key. Widen the narrow joins in Draw or change output size.')
 return keys
}
function placeMark(s,keys){
 const choices=[{x:s.x,y:s.y}]
 for(let i=1;i<8;i++)for(let j=1;j<8;j++)choices.push({x:s.x+s.w*(i/8-.5),y:s.y+s.h*(j/8-.5)})
 const p=choices.sort((a,b)=>dz(a,s)-dz(b,s)).find(p=>keys.every(k=>dz(k,p)>400)&&s.lines.every(l=>distance(p,l)>144)&&inside(s.lines,p))
 return p?{x:p.x-s.x,y:p.y-s.y}:null
}
export function sectionPlan(d,data){
 const {parts}=data,b=boundsOf(parts)
 if(!parts.length)throw Error('Draw at least one tile.')
 const X=d.bed_x-2*margin,Y=d.bed_y-2*margin
 if(parts.some(t=>{const box=boundsOf([t]);return box.width>X+EPS||box.height>Y+EPS}))throw Error('A tile exceeds the print area. Reduce output size or increase tile count.')
 if(b.peak>d.bed_z+EPS||d.curvature&&d.maximum>d.bed_z+EPS)throw Error('Lower the maximum height to fit your printer.')
 const grid=d.layout==='square'&&Math.round(b.width/d.width)*Math.round(b.height/d.width)===parts.length
 const rectangular=grid&&d.curvature===100&&!d.bevel_enabled&&!parts.some(p=>p.height!=null)
 const sections=partition(data,b,X,Y,grid)
 const minimum=(sections.length>1?sectionMinHeight:2.5)+(d.bevel_enabled&&d.bevel_width?d.bevel_height:0)
 if(parts.some(t=>(t.face?.low??t.h)<minimum-EPS)||d.curvature&&d.minimum<minimum-EPS)
  throw Error('Increase the minimum height to '+Math.ceil(minimum*10-EPS)/10+' mm for the section roof'+(sections.length>1?' and key pockets.':'.'))
 const seams=perimeters(sections)
 const keys=connections(sections,seams)
 let longest=0,sides=0,maxSides=0
 for(const s of sections){
  s.mark=d.numbers?placeMark(s,keys):null
  const center=s.tiles.reduce((a,b)=>dz(a,s)<dz(b,s)?a:b)
  s.label={x:center.x-s.x,y:center.y-s.y}
  delete s.lines
  let localSides=0
  for(const p of s.tiles){
   let a=p.points.at(-1)
   for(const v of p.points){longest=Math.max(longest,Math.hypot(v[0]-a[0],v[1]-a[1]));a=v}
   localSides+=p.points.length
  }
  sides+=localSides;maxSides=Math.max(maxSides,localSides)
 }
 const step=d.curvature?d.surfaceStep||2:null
 const extras=1+(d.curvature===100&&!d.bevel_enabled&&!parts.some(t=>t.height!=null)?0:d.bevel_enabled?4:2)
 const budget=Math.min(1200000/sides,300000/maxSides)
 const cost=k=>k*k+(extras-1)*k+1
 let steps=step?Math.max(1,Math.min(24,Math.ceil(longest/step-EPS))):1
 while(steps>1&&cost(steps)>budget)steps--
 if(!rectangular&&cost(steps)>budget)throw Error('This section has too much geometry. Reduce tile count, turn off bevels or select a smaller bed.')
 if(rectangular&&sections.reduce((sum,s)=>sum+Math.ceil(s.w/step)*Math.ceil(s.h/step),0)>1250000)
  throw Error('This surface needs too many samples. Try a coarser surface spacing or reduce output size.')
 const keyCols=Math.floor(X/13),keyCapacity=keyCols*Math.floor(Y/9)
 const keyPlates=Math.ceil(keys.length/keyCapacity)
 const material=sectionMaterial(d,sections,keys)
 const summary={...b,keys,sections:sections.map(({tiles,sockets,...s})=>s),keyPlates,step,...material,
  limited:!!step&&!rectangular&&longest/steps>step+EPS}
 return {sections,summary,keyCapacity,keyCols,rectangular,steps}
}
