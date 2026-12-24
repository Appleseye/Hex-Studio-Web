import {imageOf} from './heightmap.js'
import {photoSampler} from './photo-face.js'
import {sectionCornerID} from './section-mesh.js'

// Keep only the exposed skin of the section. Shared samples belong to
// exactly one rim, so there are no internal coplanar walls or tile booleans.
// Faces are stored in section coordinates while height sampling stays in
// the full image's coordinate system.
export function buildCustom(d,section,tiles,steps=1){
 const photo=d.curvature&&photoSampler(d,imageOf(d),steps)
 if(!photo)steps=1
 const smooth=d.photoMode!=='sculpted'&&d.curvature===100&&!tiles.some(t=>t.height!=null)&&!(d.bevel_enabled&&d.bevel_width)
 const byCorner=new Map(),perimeter=new Map()
 const vertices=[],indices=[]
 const push=(x,y,z)=>{
  const id=vertices.length/3
  vertices.push(x-section.x,y-section.y,z)
  return id
 }
 // Nonuniform tilings may derive a corner from different adjacent seeds.
 // Use the same quantization in the planner and the manufacturing mesh.
 function corner(x,y){
  const key=sectionCornerID(x,y)
  let p=byCorner.get(key)
  if(!p){
   p={x,y,id:byCorner.size,lower:push(x,y,0),upper:push(x,y,Infinity)}
   byCorner.set(key,p)
  }
  return p
 }
 function edge(a,b,bottom){
  const l=a.id<b.id?a:b,r=l===a?b:a
  const key=l.id+','+r.id
  const match=perimeter.get(key)
  if(match){
   perimeter.delete(key)
   indices.push(bottom,b.lower,a.lower,match.bottom,a.lower,b.lower)
   return match.run.reverse()
  }
  const run=[a]
  for(let j=1;j<steps;j++){
   const u=j/steps,x=a.x+(b.x-a.x)*u,y=a.y+(b.y-a.y)*u
   run.push({x,y,upper:push(x,y,Infinity)})
  }
  run.push(b)
  perimeter.set(key,{run,bottom})
  return run
 }
 function band(inner,outer){
  for(let i=0;i<inner.length;i++){
   const j=(i+1)%inner.length
   indices.push(outer[i],outer[j],inner[j],outer[i],inner[j],inner[i])
  }
 }
 for(const t of tiles){
  const base=t.nominal??t.h
  const face=photo?(t.face?.bevel&&t.face.rim.length===steps*t.n?t.face:photo({...t,h:base})):null
  const bevel=d.bevel_enabled&&d.bevel_width>0&&d.bevel_width<t.flat/2&&d.bevel_height<base
  const bw=face?.bevel?.width??(bevel?d.bevel_width:0),bh=face?.bevel?.height??(bevel?d.bevel_height:0)
  const corners=t.points.map(([x,y])=>corner(t.x+x,t.y+y))
  const shared=[],bottom=push(t.x,t.y,0)
  for(let s=0;s<t.n;s++){
   const a=corners[s],b=corners[(s+1)%t.n]
   if(a===b)throw Error('A section has a collapsed edge. Change the spacing or density.')
   const line=edge(a,b,bottom)
   for(let j=0;j<steps;j++)shared.push(line[j].upper)
  }
  // A narrow inset avoids a zero-width ridge where alternating peaks meet
  // at one corner. The lower edge at any step is shared by all incident
  // cells. Preserve the full nominal bevel when it is wider than this inset.
  const inset=smooth?0:Math.min(.02,t.flat*.005,bw?bw*.25:Infinity)
  const inner=smooth?null:new Array(shared.length)
  const shoulder=bw?new Array(shared.length):null
  const width=1-2*inset/t.flat
  for(let j=0;j<shared.length;j++){
   const s=Math.floor(j/steps),f=(j%steps)/steps
   const [x,y]=t.points[s],[u,v]=t.points[(s+1)%t.n]
   const dx=x+f*(u-x),dy=y+f*(v-y)
   const z=face?face.points[face.rim[j]][2]:base
   const at=3*shared[j]+2
   vertices[at]=Math.min(vertices[at],z-bh)
   if(!smooth){
    if(bw)shoulder[j]=push(t.x+dx*width,t.y+dy*width,z-bh)
    const scale=bw?1-2*bw/t.flat:width
    inner[j]=push(t.x+dx*scale,t.y+dy*scale,z)
   }
  }
  const top=inner??shared
  if(face){
   const n=face.points.length-shared.length,start=vertices.length/3
   for(let j=0;j<n;j++){
    const [x,y,z]=face.points[j]
    vertices.push(t.x-section.x+x,t.y-section.y+y,z)
   }
   const at=j=>j<n?start+j:top[j-n]
   for(const [a,b,c] of face.triangles)indices.push(at(a),at(b),at(c))
  }else{
   const center=push(t.x,t.y,base)
   for(let j=0;j<t.n;j++)indices.push(center,top[j],top[(j+1)%t.n])
  }
  if(shoulder)band(inner,shoulder)
  if(!smooth)band(shoulder??inner,shared)
 }
 // Only outside edges and holes need vertical walls. Carry each sample
 // directly down to keep all triangles facing outward below valleys.
 for(const {run,bottom} of perimeter.values()){
  for(let j=0;j<steps;j++){
   const p=run[j],q=run[j+1],u=p.lower,v=q.lower??=push(q.x,q.y,0)
   indices.push(bottom,v,u,u,v,q.upper,u,q.upper,p.upper)
  }
 }
 return {body:{vertices:new Float64Array(vertices),indices:new Uint32Array(indices)}}
}
