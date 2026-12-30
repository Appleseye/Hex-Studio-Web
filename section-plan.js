import {boundsOf} from './section-bounds.js'
import {sectionMinHeight,sectionMinSpan,sectionCornerID} from './section-mesh.js'
import {sectionMaterial} from './section-material.js'
import {printBed} from './printer-bed.js'
import {photoSampler,sectionField} from './photo-face.js'
import {imageOf} from './heightmap.js'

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
// Square neighbours have opposite side indices. Remove same-section
// edges from the graph before allocating coordinates or hashing corners.
// Keep every exposed edge, including holes and the two sides of seams.
function interiorSides(sections,{parts,edges}){
 const owner=new Uint8Array(parts.length),mask=new Uint8Array(parts.length)
 for(const s of sections)for(const t of s.tiles)owner[t.i]=s.id
 for(const [i,j,side] of edges)if(owner[i]===owner[j]&&side!=null){
  mask[i]|=1<<side
  mask[j]|=1<<((side+2)%4)
 }
 return mask
}
function perimeters(sections,internal){
 const open=new Map(),seams=new Map()
 for(const s of sections)for(const tile of s.tiles){
  const skip=internal?.[tile.i]??0
  if(skip===15)continue
  const pts=tile.points.map(([u,v])=>[tile.x+u,tile.y+v])
  let a=pts.at(-1),from=hash(a)
  for(let i=0;i<pts.length;i++){
   const b=pts[i]
   const to=hash(b)
   if(skip&(1<<i)){a=b;from=to;continue}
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
 // A short seam can be skipped if a path of other keys already joins
 // both pieces. Mark only the seams between disconnected groups.
 const groups=new Int32Array(sections.length)
 for(const s of sections)if(!groups[s.id-1]){
  const component=new Set([s.id-1])
  for(const i of component){
   groups[i]=s.id
   for(const j of link[i])component.add(j)
  }
 }
 const unconnected=new Set()
 const blocked=new Set()
 for(const {A,B} of seams.values())if(groups[A.id-1]!==groups[B.id-1]){
  unconnected.add(A.id);unconnected.add(B.id)
  blocked.add(groups[A.id-1]);blocked.add(groups[B.id-1])
 }
 // A missing shared edge (e.g. a malformed grid) cannot be treated as a
 // successful join just because it produced no seam to flag.
 if(groups.some(id=>id!==groups[0]))for(const s of sections){
  if(!blocked.has(groups[s.id-1]))unconnected.add(s.id)
 }
 return {keys,unconnected:[...unconnected]}
}
function placeMark(s,keys){
 const choices=[{x:s.x,y:s.y}]
 for(let i=1;i<8;i++)for(let j=1;j<8;j++)choices.push({x:s.x+s.w*(i/8-.5),y:s.y+s.h*(j/8-.5)})
 const p=choices.sort((a,b)=>dz(a,s)-dz(b,s)).find(p=>keys.every(k=>dz(k,p)>400)&&s.lines.every(l=>distance(p,l)>144)&&inside(s.lines,p))
 return p?{x:p.x-s.x,y:p.y-s.y}:null
}
// Ordinary continuous squares use a plate grid independent of the cell
// count. Review and export must check exactly the same samples, including
// the Float32 rounding at the edges of the print.
export function sectionGrid(d,s,step,field){
 const nx=Math.max(1,Math.ceil(s.w/step-1e-7)),ny=Math.max(1,Math.ceil(s.h/step-1e-7))
 const z=new Float32Array((nx+1)*(ny+1))
 for(let j=0,k=0;j<=ny;j++){
  const y=(s.y+s.h*(j/ny-.5))/d.width
  for(let i=0;i<=nx;i++){
   const x=(s.x+s.w*(i/nx-.5))/d.width
   z[k++]=d.minimum+(d.maximum-d.minimum)*field(x,y)
  }
 }
 return {nx,ny,z}
}

function heightChecks(d,sections,rectangular,steps,maxHeight){
 // The vault hangs from one plane under the lowest surface on the
 // section. Its roof must also clear the ramp at the top of each socket.
 const roofHeight=sections.length>1?sectionMinHeight:2.5
 let minimumHeight=roofHeight,heightLift=0
 const lowSections=[],highSections=[],lowOverrides=[],highOverrides=[]
 const precision=1e-6
 let field,photo
 for(const s of sections){
  let low=Infinity,high=-Infinity
  if(rectangular){
   if(d.minimum>=roofHeight&&d.maximum<=maxHeight)continue
   field??=sectionField(d,imageOf(d))
   for(const z of sectionGrid(d,s,d.surfaceStep||2,field).z){
    low=Math.min(low,z);high=Math.max(high,z)
   }
  }else for(const t of s.tiles){
   const base=t.nominal??t.h
   let face=t.face
   // Reserve the selected bevel even if the current wall is so short
   // it cannot yet be cut. It will be present after the height repair.
   const bevel=face?.bevel?.height??(d.bevel_enabled&&d.bevel_width>0&&d.bevel_width<t.flat/2?d.bevel_height:0)
   minimumHeight=Math.max(minimumHeight,roofHeight+bevel)
   // The selected height range can contain unused levels. If its bounds
   // are close to a limit, check the printed face, not just the preview
   // or the value of the slider. Pins can sit outside that range.
   if(face&&t.height==null&&d.minimum>=roofHeight+bevel&&d.maximum<=maxHeight)continue
   if(face&&face.rim.length!==steps*t.n){
    photo??=photoSampler(d,imageOf(d),steps)
    face=photo({...t,h:base})
   }
   let bottom=face?face.low:base-bevel
   if(face&&bevel)for(const i of face.rim)bottom=Math.min(bottom,face.points[i][2]-bevel)
   const top=face?.high??base
   if(t.height!=null){
    if(bottom<roofHeight-precision)lowOverrides.push(t.i+1)
    if(top>maxHeight+EPS)highOverrides.push(t.i+1)
   }
   low=Math.min(low,bottom);high=Math.max(high,top)
  }
  if(low<roofHeight-precision){
   heightLift=Math.max(heightLift,roofHeight-low)
   lowSections.push(s.id)
  }
  if(high>maxHeight+EPS)highSections.push(s.id)
 }
 return {roofHeight,minimumHeight:Math.ceil(minimumHeight*1000-EPS)/1000,
  heightLift:heightLift?Math.ceil(heightLift*1000-EPS)/1000:0,lowSections,highSections,lowOverrides,highOverrides}
}

export function sectionPlan(d,data,{review=false}={}){
 const {parts}=data,b=boundsOf(parts)
 if(!parts.length)throw Error('Draw at least one tile.')
 const {x:X,y:Y,z:Z}=printBed(d)
 if(!(X>0&&Y>0))throw Error('Reduce the edge margin or choose a larger print area.')
 // One tile can never exceed the bed if the whole design fits. Otherwise
 // check in place, without building a cached one-element array per tile.
 if(b.width>X+EPS||b.height>Y+EPS)for(const t of parts){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
  for(const [u,v] of t.points){
   const x=t.x+u,y=t.y+v
   x0=Math.min(x0,x);x1=Math.max(x1,x)
   y0=Math.min(y0,y);y1=Math.max(y1,y)
  }
  if(x1-x0>X+EPS||y1-y0>Y+EPS)throw Error('A tile exceeds the print area. Reduce output size or increase tile count.')
 }
 const grid=d.layout==='square'&&Math.round(b.width/d.width)*Math.round(b.height/d.width)===parts.length
 const sculpted=d.photoMode==='sculpted'&&!!d.curvature
 const rectangular=grid&&!sculpted&&d.curvature===100&&!d.bevel_enabled&&!parts.some(p=>p.height!=null)
 const sections=partition(data,b,X,Y,grid)
 const seams=perimeters(sections,d.layout==='square'?interiorSides(sections,data):null)
 const {keys,unconnected}=connections(sections,seams)
 let longest=0,sides=0,maxSides=0
 // Regular motifs share their local outlines. Voronoi cells are unique.
 const measured=d.layout==='voronoi'?null:new Set()
 for(const s of sections){
  s.box=grid&&sculpted&&s.loops.length===1&&s.loops[0].length===4
  s.mark=d.numbers?placeMark(s,keys):null
  const center=s.tiles.reduce((a,b)=>dz(a,s)<dz(b,s)?a:b)
  s.label={x:center.x-s.x,y:center.y-s.y}
  delete s.lines
  let localSides=0
  for(const p of s.tiles){
   localSides+=p.points.length
   if(measured?.has(p.points))continue
   measured?.add(p.points)
   let a=p.points.at(-1)
   for(const v of p.points){longest=Math.max(longest,Math.hypot(v[0]-a[0],v[1]-a[1]));a=v}
  }
  sides+=localSides;maxSides=Math.max(maxSides,localSides)
 }
 const step=d.curvature?d.surfaceStep||2:null
 const extras=1+(!sculpted&&d.curvature===100&&!d.bevel_enabled&&!parts.some(t=>t.height!=null)?0:d.bevel_enabled?4:2)
 // A rectangular shell can have its detailed top stitched straight to
 // the backing, avoiding a solid Boolean on every sculpted face.
 const budget=sections.every(s=>s.box)?Math.min(1800000/sides,1200000/maxSides):Math.min(1200000/sides,300000/maxSides)
 const cost=k=>k*k+(extras-1)*k+1
 let steps=step?Math.max(1,Math.min(24,Math.ceil(longest/step-EPS))):1
 while(steps>1&&cost(steps)>budget)steps--
 if(!rectangular&&cost(steps)>budget)throw Error('This section has too much geometry. Reduce tile count, turn off bevels or select a smaller bed.')
 if(rectangular&&sections.reduce((sum,s)=>sum+Math.ceil(s.w/step)*Math.ceil(s.h/step),0)>1250000)
  throw Error('This surface needs too many samples. Try a coarser surface spacing or reduce output size.')
 const keyCols=Math.floor(X/13),keyCapacity=keyCols*Math.floor(Y/9)
 if(keys.length&&!keyCapacity)throw Error('The section keys need a larger print area.')
 const keyPlates=keys.length?Math.ceil(keys.length/keyCapacity):0
 const heights=heightChecks(d,sections,rectangular,steps,Z)
 const issue=unconnected.length?'A section has no room for a connecting key. Widen the narrow joins in Draw or change output size.':
  heights.lowSections.length?'Increase the minimum height to '+heights.minimumHeight+' mm for the section roof'+(sections.length>1?' and key pockets.':'.'):
  heights.highSections.length?'Lower the maximum height to fit your printer.':null
 if(issue&&!review)throw Error(issue)
 const material=issue?null:sectionMaterial(d,sections,keys)
 const summary={...b,keys,sections:sections.map(({tiles,sockets,...s})=>({...s,tileCount:tiles.length})),keyPlates,step,...material,
  ...heights,unconnected,issue,
  limited:!!step&&!rectangular&&longest/steps>step+EPS}
 return {sections,summary,keyCapacity,keyCols,rectangular,steps}
}
