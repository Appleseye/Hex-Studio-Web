import {terrains} from './relief-field.js'
import {scatter,scatterExtent} from './scatter.js'

// The generator is versioned because the recipe is part of an editable file.
// Addresses are stable across panning, painting, reshaping and reopening.
export const freeRelief=(source='Ridge',bias=100,seed=713,regularity=50)=>({field:3,source,bias,seed,regularity,paint:[]})
const id=(q,r)=>Math.abs(q)<1024?q+2048*r:q+','+r
export const inRange=({q,r})=>Math.abs(q)<=200&&Math.abs(r)<=200
const optional=(field,q,r)=>field===3?scatter().optional(q,r):!!(q&1)
// Store signed amounts relative to automatic spacing. The endpoints
// +/-1 preserve the exact result of every earlier on/off brush stroke.
export const brushSteps=3
const validAmount=value=>Number.isFinite(value)&&value!==0&&Math.abs(value)<=1&&Math.round(value*brushSteps)/brushSteps===value
export function validField({field,source,bias,seed,paint,base,regularity,...other}){
 if(![1,2,3].includes(field)||Object.keys(other).length||typeof source!=='string'||!Object.hasOwn(terrains,source)||
    (field===3?(!Number.isInteger(regularity)||regularity<0||regularity>100):regularity!==undefined)||
    !Number.isInteger(bias)||bias<0||bias>100||bias%10||
    !Number.isInteger(seed)||seed<1||seed>=2147483647||
    !Array.isArray(paint)||paint.length>12000)return false
 if(base!==undefined){
  if(!base||Object.keys(base).some(k=>!['bias','paint','tiles'].includes(k))||
     !Array.isArray(base.tiles)||base.tiles.length>127)return false
  const start={field,source,bias:base.bias,seed,paint:base.paint,regularity}
  if(!validField(start))return false
  const basis=freeField(start),ids=new Set()
  for(const t of base.tiles){
   if(!t||Object.keys(t).some(k=>!['q','r','height'].includes(k))||
      !Number.isInteger(t.q)||!Number.isInteger(t.r)||!inRange(t)||!basis.enabled(t)||
      t.height!=null&&(!Number.isFinite(t.height)||t.height<1||t.height>1000)||ids.has(id(t.q,t.r)))return false
   ids.add(id(t.q,t.r))
  }
 }
 const used=new Set()
 for(const mark of paint){
  if(!Array.isArray(mark)||mark.length!==3)return false
  const [q,r,value]=mark
  if(!Number.isInteger(q)||!Number.isInteger(r)||!inRange({q,r})||!optional(field,q,r)||
     !validAmount(value)||used.has(id(q,r)))return false
  used.add(id(q,r))
 }
 return true
}

// Stable per-address jitter. The file seed can vary a shape without
// losing painted detail or moving overrides to a different site.
function noise(q,r,seed){
 let n=Math.imul(q,0x9e3779b1)^Math.imul(r,0x85ebca77)^seed
 n=Math.imul(n^(n>>>16),0x7feb352d)
 n=Math.imul(n^(n>>>15),0x846ca68b)
 return ((n^(n>>>16))>>>0)/4294967296
}
const pitch=1.35,rise=pitch*Math.sqrt(.75)
const angle=.319,c=Math.cos(angle),s=Math.sin(angle)
const nudge=.065,margin=.54+nudge
// Only saved fields 1 and 2 use the original triangular anchors.
const warpedReach=pitch/Math.sqrt(3)+Math.SQRT2*.53+nudge
// The coarse scatter alone covers every point within 1.34 units.
// Allow .075 on each axis for randomization and .20 for regularity.
const fieldReach=field=>field===3?1.66:field===1?pitch/Math.sqrt(3)+Math.SQRT2*(.245+nudge)+1e-6:warpedReach
function candidate(q,r){
 const row=Math.floor(r/2)
 const u=pitch*(q+(row&1))/2,v=rise*(row+(q&1?(r&1?-1:1)/3:0))
 return [c*u-s*v,s*u+c*v]
}
// Interleave two scales of terrain. Beyond the study a gentle low relief
// keeps new cells interesting without copying a rectangular image.
function surface(source,far){
 return (x,y)=>{
  const d=Math.hypot(x,y)
  const fade=Math.min(1,Math.max(0,(d-4)/4))
  if(far){
   const w=fade*fade*(3-2*fade)
   return (1-w)*source(x/10,y/10)+w*far(x,y)
  }
  const hill=.35+.18*Math.cos(.61*x-.4*y+.9*Math.sin(.47*y))+.15*Math.sin(.38*x+.65*y)
  const w=fade*fade*(3-2*fade)*.7
  return (1-w)*source(x/10,y/10)+w*hill
 }
}
const fields=new WeakMap()
export function freeField(relief){
 if(!fields.has(relief))fields.set(relief,generate(relief))
 return fields.get(relief)
}
function generate({source,bias,seed,paint,field,regularity}){
 const legacy=field===1
 const cloud=field===3?scatter():null
 const motion=cloud ? .2 : nudge
 const reach=fieldReach(field)
 // Smooth noise for distant terrain and the legacy field 2 warp.
 function warp(x,y,k){
  const a=Math.floor(x),b=Math.floor(y)
  const mix=(u,v,t)=>u+(v-u)*t*t*(3-2*t)
  const row=j=>mix(noise(a,j,k),noise(a+1,j,k),x-a)
  return mix(row(b),row(b+1),y-b)-.5
 }
 const marks=new Map(paint.map(([q,r,v])=>[id(q,r),v]))
 const far=cloud&&((x,y)=>.5+.64*warp(x/4,y/4,9571)+.34*warp(x/1.7,y/1.7,4711))
 const height=surface(terrains[source],far),centers=new Map(),faces=Object.create(null)
 const bodies=new Set()
 function automatic(q,r,x,y){
  const gradient=bias?Math.hypot(height(x+.35,y)-height(x-.35,y),height(x,y+.35)-height(x,y-.35)):0
  const detail=Math.min(1,gradient*2.9)
  return noise(q,r,8317)<.26+bias/100*(.55*detail-.14)
 }
 // Rank each detail point among nearby points that can change in the
 // same direction. Local ranks spread each pass across the stroke, even
 // when the terrain favors one direction. Never rank against prior paint.
 function paintedSite(q,r,x,y,value){
  if(Math.abs(value)===1)return value>0
  const original=automatic(q,r,x,y)
  if(!value||original===(value>0))return original
  let lower=0,total=0
  const rank=noise(q,r,42937)
  function consider(a,b){
   if(!optional(field,a,b))return
   const [u,v]=cloud?cloud.point(a,b):candidate(a,b)
   if((x-u)**2+(y-v)**2>4||automatic(a,b,u,v)!==original)return
   total++
   if(noise(a,b,42937)<rank)lower++
  }
  if(cloud)cloud.walk(x,y,2,2,consider)
  else{
   const row=Math.floor(r/2)
   for(let j=row-2;j<=row+2;j++)for(let a=q-4;a<=q+4;a+=2){
    consider(a,2*j);consider(a,2*j+1)
   }
  }
  return (lower+.5)/total<Math.abs(value)?!original:original
 }
 // Jitter changes geometry only. A shuffle keeps the same tile addresses.
 function raw(q,r){
  const k=id(q,r)
  let point=centers.get(k)
  if(point)return point
  const [x,y]=cloud?cloud.point(q,r):candidate(q,r)
  const active=!optional(field,q,r)||paintedSite(q,r,x,y,marks.get(k)??0)
  const jx=noise(q,r,seed)-.5,jy=noise(q,r,seed^0x543971)-.5
  let px,py
  if(cloud){
   px=x+.15*jx;py=y+.15*jy
  }else if(legacy){
   px=x+.13*Math.sin(.87*y+.31*x)+.23*jx
   py=y+.13*Math.cos(.67*x-.52*y)+.23*jy
  }else{
   const amplitude=q&1?.22:.38
   px=x+.68*warp(x/3,y/3,seed^15667)+amplitude*jx
   py=y+.68*warp(x/3,y/3,seed^32997)+amplitude*jy
  }
  point={q:q||0,r:r||0,x:px,y:py,active}
  if(centers.size>=65536)centers.clear()
  centers.set(k,point)
  return point
 }
 // Both ends of a tiny seam move toward the shared bisector. Each of two
 // passes reads only the previous pass, never the state of the viewport.
 // Cap total motion to retain clearance and local coverage.
 function center(q,r,pass=2){
  const p=raw(q,r)
  if(!pass||!p.active)return p
  if(!p[pass]){
   const prev=center(q,r,pass-1)
   let dx=prev.x-p.x,dy=prev.y-p.y
   const {points,edges}=build(p,pass-1)
   // Damped Lloyd relaxation. Use the area centroid, so a cluster of
   // short edges on one side does not bias the center toward that side.
   if(regularity&&pass===1){
    let sx=0,sy=0,area=0
    for(let i=0;i<points.length;i++){
     const [a,b]=points[i],[u,v]=points[(i+1)%points.length],cross=a*v-b*u
     sx+=(a+u)*cross;sy+=(b+v)*cross;area+=cross
    }
    const step=regularity/100/(3*area)
    dx+=sx*step;dy+=sy*step
   }
   for(const e of edges){
    const amount=cloud?Math.max(0,.145-e.len)*.4:Math.max(0,.115-e.len)*.36
    dx+=e.nx*amount;dy+=e.ny*amount
   }
   const limit=cloud&&pass===1 ? .15 : motion
   const f=limit/Math.max(limit,Math.hypot(dx,dy))
   p[pass]={q:p.q,r:p.r,x:p.x+dx*f,y:p.y+dy*f,active:true}
  }
  return p[pass]
 }
 // Include inactive sites when painting, so the brush can precede drawing.
 function scan(x,y,w,h,visit,all=false,pass=2,editable=false){
  if(cloud){
   const pad=.075+(pass?motion:0)
   cloud.walk(x,y,w+pad,h+pad,(q,r)=>{
    if(editable&&r>200)return
    let p=raw(q,r)
    if(!all&&!p.active)return
    if(pass&&p.active){
     if(Math.abs(p.x-x)>w+motion||Math.abs(p.y-y)>h+motion)return
     p=center(q,r,pass)
    }
    if(Math.abs(p.x-x)<=w&&Math.abs(p.y-y)<=h)visit(p)
   })
   return
  }
  const u=(x*c+y*s)/pitch,v=(y*c-x*s)/rise
  const a=((w+margin)*c+(h+margin)*s)/pitch,b=((w+margin)*s+(h+margin)*c)/rise
  for(let j=Math.ceil(v-b-1/3);j<=v+b+1/3;j++){
   for(let q=Math.ceil(2*(u-a))-(j&1);q<=2*(u+a)-(j&1);q++){
    for(let r=j*2;r<=j*2+(q&1);r++){
     let p=raw(q,r)
     if(pass&&p.active){
      if(Math.abs(p.x-x)>w+nudge||Math.abs(p.y-y)>h+nudge)continue
      p=center(q,r,pass)
     }
     if((all||p.active)&&Math.abs(p.x-x)<=w&&Math.abs(p.y-y)<=h)visit(p)
    }
   }
  }
 }
 function nearby(x,y,w,h,visit,all){
  scan(x,y,w,h,({q,r})=>visit({q,r}),all,2,true)
 }
 function position({q,r}){
  const {x,y}=center(q,r)
  return [x,y]
 }
 const enabled=({q,r})=>(cloud?cloud.has(q,r):Boolean((q&1)||!(r&1)))&&raw(q,r).active
 function hit(x,y){
  if(cloud&&Math.max(Math.abs(x),Math.abs(y))>scatterExtent+2)return
  let best=Infinity,p
  scan(x,y,reach,reach,t=>{
   const d=(x-t.x)**2+(y-t.y)**2
   if(d<best){best=d;p=t}
  })
  return p&&{q:p.q,r:p.r}
 }
 function build({q,r},pass=2){
  const {x,y}=center(q,r,pass)
  // Clip around the origin in cell coordinates. Each vertex carries the
  // actual owner of its incoming edge, including across a brush boundary.
  let poly=[[-2,-2],[2,-2],[2,2],[-2,2]]
  scan(x,y,2*reach,2*reach,p=>{
   const dx=p.x-x,dy=p.y-y,dist=(dx*dx+dy*dy)/2
   if(dist===0||dist>2*reach*reach)return
   let a=poly.at(-1),da=dx*a[0]+dy*a[1]-dist,out
   for(let i=0;i<poly.length;i++){
    const b=poly[i],db=dx*b[0]+dy*b[1]-dist
    if(da>0||db>0){
     out??=poly.slice(0,i)
     if((da>0)!==(db>0)){
      const k=da/(da-db)
      out.push([a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1]),da>0?p:b[2]])
     }
    }
    if(out&&db<=0)out.push(b)
    a=b;da=db
   }
   if(out)poly=out
  },false,pass)
  const verts=poly.filter(([a,b],i)=>Math.hypot(a-poly.at(i-1)[0],b-poly.at(i-1)[1])>1e-10)
  const points=verts.map(([a,b])=>[a,b])
  const edges=verts.map(([a,b],i)=>{
   const [u,v,p]=verts[(i+1)%verts.length]
   const d=Math.hypot(p.x-x,p.y-y)
   return {nx:(p.x-x)/d,ny:(p.y-y)/d,d,offset:[p.q-q,p.r-r],mid:[(a+u)/2,(b+v)/2],len:Math.hypot(a-u,b-v)}
  })
  return {n:points.length,start:0,points,edges,flat:Math.min(...edges.map(e=>e.d)),offsets:edges.map(e=>e.offset)}
 }
 function index(t){
  const k=id(t.q,t.r)
  if(!faces[k]){
   if(bodies.size>=24576){
    const first=bodies.keys().next().value
    delete faces[first];bodies.delete(first)
   }
   faces[k]=build(t)
   bodies.add(k)
  }
  return k
 }
 function elevation(t){
  const face=faces[index(t)]
  if(face.height!==undefined)return face.height
  const [x,y]=position(t)
  let sum=0,area=0
  face.points.forEach(([a,b],i)=>{
   const [u,v]=face.points[(i+1)%face.n]
   const weight=a*v-b*u
   sum+=weight*(height(x+(4*a+u)/6,y+(4*b+v)/6)+height(x+(a+4*u)/6,y+(b+4*v)/6)+height(x+(a+u)/6,y+(b+v)/6))
   area+=3*weight
  })
  return face.height=sum/area
 }
 function brushSites(x,y,radius,visit){
  scan(x,y,radius,radius,p=>{
   if((x-p.x)**2+(y-p.y)**2<=radius*radius)visit(p)
  },true,0)
 }
 return {dynamic:true,faces,index,position,enabled,nearby,hit,elevation,brushSites,motion}
}

// Apply exactly one step per touched site, even when a pointer doubles
// back. Count in integers so opposite strokes cancel exactly.
export function painted(relief,points,{mode,radius},feedback){
 const grid=freeField(relief)
 const delta={more:1,less:-1,reset:0}[mode]
 const marks=new Map(relief.paint.map(m=>[id(m[0],m[1]),m]))
 const visited=new Set()
 let changed=false
 for(const [x,y] of points){
  // Brush hit tests use the unadjusted positions. A second stroke in
  // the same spot must always select the same sites.
  grid.brushSites(x,y,radius,t=>{
   if(!inRange(t)||!optional(relief.field,t.q,t.r))return
   const k=id(t.q,t.r)
   if(visited.has(k))return
   visited.add(k)
   const prior=marks.get(k)?.[2]??0
   const value=delta?Math.max(-brushSteps,Math.min(brushSteps,prior*brushSteps+delta))/brushSteps:0
   if(prior===value)return
   changed=true
   if(value)marks.set(k,[t.q,t.r,value])
   else marks.delete(k)
  })
 }
 if(feedback){
  let low=brushSteps,high=-brushSteps
  for(const k of visited){
   const amount=(marks.get(k)?.[2]??0)*brushSteps
   low=Math.min(low,amount);high=Math.max(high,amount)
  }
  feedback.hits=visited.size
  feedback.level=low===high?low:null
 }
 if(!changed)return relief
 return {...relief,paint:[...marks.values()].sort(([q,r],[a,b])=>r-b||q-a)}
}

// Preserve every surviving cell and its override. Test new sites at their
// fixed, unrelaxed positions. A neighbor added on the next pass must not
// push an existing split across the outline or into an empty hole.
// If all cells of a small island would vanish, keep its nearest successor.
export function resample(d,relief){
 if(d.relief===relief)return {doc:d}
 if(relief.paint.length>12000)return {error:'Density map full. Restore an area before painting more.'}
 // Reproject the same footprint on every stroke. Cascading a sequence
 // of nearest-cell edits would gradually fill holes and drift the outline.
 const base=d.relief.base??{tiles:d.tiles,bias:d.relief.bias,paint:d.relief.paint}
 if(base.bias===relief.bias&&JSON.stringify(base.paint)===JSON.stringify(relief.paint)){
  const {base:unused,...original}=relief
  return {doc:{...d,relief:original,tiles:base.tiles}}
 }
 relief={...relief,base}
 const before=freeField({...relief,...base}),after=freeField(relief)
 const reach=relief.field===3?fieldReach(3):warpedReach
 const key=t=>id(t.q,t.r)
 const result=new Map(),removed=[]
 for(const t of base.tiles){
  if(after.enabled(t))result.set(key(t),t)
  else removed.push(t)
 }
 for(const t of base.tiles){
  const [x,y]=before.position(t)
  after.nearby(x,y,reach+after.motion,reach+after.motion,p=>{
   if(!inRange(p)||result.has(key(p))||before.enabled(p))return
   const parent=before.hit(...before.position(p))
   if(key(parent)===key(t))result.set(key(p),{...p,height:t.height??null})
  })
 }
 for(const t of removed){
  const p=after.hit(...before.position(t)),k=key(p)
  let target=result.get(k)
  // A surviving blank stays blank unless it is the last possible home
  // for an isolated cell. Prefer adjacent survivors in the same drawing.
  if(!target){
   const face=before.faces[before.index(t)]
   const neighbors=face.offsets.map(([u,v])=>result.get(id(t.q+u,t.r+v))).filter(Boolean)
   target=neighbors.find(n=>n.height===t.height)??neighbors[0]
  }
  if(!target){
   if(!inRange(p))return {error:'This stroke would move a tile beyond the drawing area.'}
   result.set(k,{...p,height:t.height??null})
  }else if(t.height!=null&&target.height!==t.height){
   if(target.height!=null)return {error:'Two custom heights would merge. Use a smaller brush or clear one height.'}
   result.set(key(target),{...target,height:t.height})
  }
 }
 if(result.size>127)return {error:'This edit would make '+result.size+' tiles. Use a smaller brush or remove tiles to stay within 127.'}
 return {doc:{...d,relief,tiles:[...result.values()]}}
}
