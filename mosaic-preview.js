import * as T from 'three'
import {key,palettes,blend} from './model.js'
import {vertical} from './wood.js'
import {mosaicBounds} from './grid.js'

// The studio only needs the visible shell while editing large images.
// Keep a single set of GPU buffers and a triangle range for each cell.
// This is independent of the printable shells and their section boundaries.
const bevel=(d,t)=>t.face?.bevel?!!t.face.bevel.width:d.bevel_enabled&&d.bevel_width>0&&d.bevel_width<t.flat/2&&d.bevel_height<t.h
const hollow=(sections,t)=>!sections&&t.flat>4.8&&(t.face?.low??t.h)>2.4
const box=()=>new T.Box3()

// A continuous photo is sampled in world space, including across print
// seams. Its lighting and palette should follow the same field. Keep the
// original vertices separate so grain, selection and cut faces stay local.
export const continuous=(d,t)=>!!t.face&&!t.face.bevel&&t.height==null&&d.curvature===100&&!bevel(d,t)
let lastPalette,ramp
export function faceColors(d){
 const stops=palettes[d.palette]
 if(d.wood||d.curvature!==100||!(stops?.length>1)||d.maximum<=d.minimum)return
 if(stops!==lastPalette){
  lastPalette=stops
  ramp=Array.from({length:512},(_,i)=>new T.Color(blend(stops,i/511)))
 }
 const colors=ramp,scale=511/(d.maximum-d.minimum)
 return z=>colors[Math.max(0,Math.min(511,Math.round((z-d.minimum)*scale)))]
}

// Sum the area-weighted face normals incident on each rim sample. Only
// the outer ring contributes, never walls, bevels, overrides or pockets.
export function photoRims(d,parts){
 if(d.curvature!==100||!parts.some(t=>continuous(d,t)))return
 const offsets=new Uint32Array(parts.length+1)
 for(const t of parts)offsets[t.i+1]=offsets[t.i]+(continuous(d,t)?t.face.rim.length:0)
 const ids=new Uint32Array(offsets[parts.length]),normals=new Float32Array(ids.length*3)
 const seen=new Map(),scale=1e4/d.width
 for(const t of parts){
  if(!continuous(d,t))continue
  const {points,rim,triangles}=t.face,offset=offsets[t.i],start=rim[0]
  for(let j=0;j<rim.length;j++){
   const p=points[rim[j]]
   const code=Math.round((p[0]+t.x)*scale)+1e8*Math.round((p[1]+t.y)*scale)
   let k=seen.get(code)
   if(k===undefined){k=seen.size*3;seen.set(code,k)}
   ids[offset+j]=k
  }
  // photoSampler stores rings from centre out, ending at the rim.
  for(let j=triangles.length-1;j>=0;j--){
   const f=triangles[j]
   if(f[0]<start&&f[1]<start&&f[2]<start)break
   const a=points[f[0]],b=points[f[1]],c=points[f[2]]
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
   for(let i=0;i<3;i++)if(f[i]>=start){
    const k=ids[offset+f[i]-start]
    normals[k]+=y*w-z*v;normals[k+1]+=z*u-x*w;normals[k+2]+=x*v-y*u
   }
  }
 }
 const n=new T.Vector3()
 for(let k=0;k<seen.size*3;k+=3)n.fromArray(normals,k).normalize().toArray(normals,k)
 return (t,j,out)=>out.fromArray(normals,ids[offsets[t.i]+j])
}

export function mosaicPreview(){
 let geometry,parts,offsets,lookup,bins,region,wood,grain
 const materialColors=new Map()
 const tri=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 function resize(count,size,wood){
  if(geometry&&geometry.attributes.position.count===count&&geometry.index.count===size&&
     !!geometry.attributes.fiber===!!wood)return
  geometry?.dispose()
  geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(count*3),3))
  geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3),3))
  if(wood)geometry.setAttribute('fiber',new T.BufferAttribute(new Float32Array(count*2),2))
  else geometry.setAttribute('tileZ',new T.BufferAttribute(new Float32Array(count),1))
  geometry.setIndex(new T.BufferAttribute(new (count>=65535?Uint32Array:Uint16Array)(size),1))
 }
 function update(d,data){
  if(parts===data.parts&&d.wood===wood&&d.grain===grain)return geometry
  parts=data.parts
  wood=d.wood;grain=d.grain
  const sections=!!data.sections
  const colorAt=faceColors(d),rims=photoRims(d,parts)
  region=mosaicBounds(parts)
  // A shared edge of a continuous relief has no visible wall. Keep the
  // walls at cutouts, overrides, steps, beveled seams and outside edges.
  const seamless=sections&&d.photoMode!=='sculpted'&&d.curvature===100&&!(d.bevel_enabled&&d.bevel_width)
  let stepped
  if(seamless&&parts.some(t=>t.height!=null)){
   stepped=new Uint8Array(parts.length)
   for(const [i,j] of data.edges)if(parts[i].height!=null||parts[j].height!=null)stepped[i]=stepped[j]=1
  }
  const shared=t=>seamless&&!stepped?.[t.i]
  let count=0,size=0
  for(const t of parts){
   const {n,face}=t,steps=face?face.rim.length/n:1
   const sides=shared(t)?n-t.sides.length:n
   const quads=steps*(sides+(bevel(d,t)?n:0))+(hollow(sections,t)?n*2:0)
   count+=(face?.points.length??n+1)+n+1+4*quads
   size+=3*((face?.triangles.length??n)+n)+6*quads
  }
  resize(count,size,d.wood)
  const pos=geometry.attributes.position,colors=geometry.attributes.color
  const fiber=geometry.attributes.fiber,Z=geometry.attributes.tileZ,idx=geometry.index.array
  const {left,back,sx,sy}=region
  const cells=Math.min(32,Math.max(1,Math.ceil(Math.sqrt(parts.length/48))))
  bins=[]
  lookup=null
  if(offsets?.length!==parts.length+1)offsets=new Uint32Array(parts.length+1)
  let cursor=0,at=0,t,col
  materialColors.clear()
  const base=d.wood?new T.Color(1,1,1):null
  function vertex(x,y,z,shade=1,s=null,tint=col){
   pos.setXYZ(cursor,x+t.x,y+t.y,z)
   colors.setXYZ(cursor,tint.r*shade,tint.g*shade,tint.b*shade)
   if(fiber){
    const up=s!==null&&vertical(d,t.i)
    fiber.setXY(cursor,(s===null?x:up?-z:s)+t.i*89,(s===null?y:up?s:z)+t.i*37)
   }else Z.setX(cursor,t.face?0:t.h)
   return cursor++
  }
  function triangle(i,j,k){
   idx[at++]=i;idx[at++]=j;idx[at++]=k
  }
  function quad(){
   triangle(cursor-4,cursor-3,cursor-2)
   triangle(cursor-4,cursor-2,cursor-1)
  }
  for(let i=0;i<parts.length;i++){
   t=parts[i]
   offsets[i]=at
   const {n,face,points,h}=t
   col=base??materialColors.get(t.color)
   if(!col){col=new T.Color(t.color);materialColors.set(t.color,col)}
   const bw=face?.bevel?.width??(bevel(d,t)?d.bevel_width:0),k=1-2*bw/t.flat
   const bh=face?.bevel?.height??(bw?d.bevel_height:0),start=cursor
   const paint=colorAt&&continuous(d,t)
   if(face){
    for(const p of face.points)vertex(p[0],p[1],p[2],1,null,paint?colorAt(p[2]):col)
    for(const f of face.triangles)triangle(start+f[0],start+f[1],start+f[2])
   }else{
    vertex(0,0,h)
    for(let j=0;j<n;j++)vertex(points[j][0]*k,points[j][1]*k,h)
    for(let j=0;j<n;j++)triangle(start,start+1+j,start+1+(j+1)%n)
   }
   const open=hollow(sections,t),ceiling=open?(face?.low??h)-2.4:0
   const m=open?1-4.8/t.flat:1,bottom=vertex(0,0,ceiling,.72)
   const id=Math.min(cells-1,Math.floor((t.x-left)*cells/sx))+cells*Math.min(cells-1,Math.floor((back-t.y)*cells/sy))
   const bin=bins[id]??={bounds:box(),indices:[]}
   bin.indices.push(i)
   for(let j=0;j<n;j++){
    const [x,y]=points[j]
    vertex(x*m,y*m,ceiling,.72)
    bin.bounds.expandByPoint(a.set(t.x+x,t.y+y,h))
   }
   bin.bounds.min.z=0
   for(let j=0;j<n;j++)triangle(bottom,bottom+1+(j+1)%n,bottom+1+j)
   let along=0
   const steps=face?face.rim.length/n:1
   for(let j=0;j<n;j++){
    const next=(j+1)%n
    // Regular sides are indexed by face normal. Voronoi sides begin
    // at the vertex bearing that index.
    const interior=sections&&t.sides.includes(data.layout==='voronoi'?j:next)
    if(shared(t)&&interior)continue
    const wrap=sections&&paint&&!interior
    const [x,y]=points[j],[u,v]=points[next]
    const dx=u-x,dy=v-y,len=fiber?Math.hypot(dx,dy):0
    for(let p=0;p<steps;p++){
     const f=p/steps,g=(p+1)/steps
     const x0=x+f*dx,x1=x+g*dx,y0=y+f*dy,y1=y+g*dy
     const z0=face?face.points[face.rim[j*steps+p]][2]:h
     const z1=face?face.points[face.rim[(j*steps+p+1)%face.rim.length]][2]:h
     const s=along+f*len,r=along+g*len
     // Carry the sampled rim colour down the outside of a printed
     // section, keeping the side gradients aligned at every corner.
     const c0=wrap?colorAt(z0):col,c1=wrap?colorAt(z1):col
     vertex(x0,y0,0,.64,s,c0);vertex(x1,y1,0,.64,r,c1)
     vertex(x1,y1,z1-bh,1,r,c1);vertex(x0,y0,z0-bh,1,s,c0);quad()
     if(bw){
      vertex(x0,y0,z0-bh,1.08,s);vertex(x1,y1,z1-bh,1.08,r)
      vertex(x1*k,y1*k,z1,1.08,r);vertex(x0*k,y0*k,z0,1.08,s);quad()
     }
    }
    if(open){
     vertex(x*m,y*m,0,1.45);vertex(u*m,v*m,0,1.45)
     vertex(u,v,0,1.45);vertex(x,y,0,1.45);quad()
     vertex(u*m,v*m,0,.21);vertex(x*m,y*m,0,.21)
     vertex(x*m,y*m,ceiling,.33);vertex(u*m,v*m,ceiling,.33);quad()
    }
    along+=len
   }
  }
  offsets[parts.length]=at
  bins=bins.filter(Boolean)
  geometry.computeVertexNormals()
  if(rims)for(const t of parts)if(continuous(d,t)){
   const start=idx[offsets[t.i]]
   for(let j=0;j<t.face.rim.length;j++){
    rims(t,j,a)
    geometry.attributes.normal.setXYZ(start+t.face.rim[j],a.x,a.y,a.z)
   }
  }
  for(const attribute of Object.values(geometry.attributes))attribute.needsUpdate=true
  geometry.index.needsUpdate=true
  geometry.boundingBox=box()
  for(const bin of bins)geometry.boundingBox.union(bin.bounds)
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere())
  return geometry
 }
 function hit(ray){
  // Narrow to intersected bins before testing the actual visible
  // triangles. This also works at grazing angles and from below.
  const pos=geometry.attributes.position,index=geometry.index.array
  let best=Infinity,tile
  for(const bin of bins){
   if(!ray.intersectsBox(bin.bounds))continue
   for(const i of bin.indices)for(let k=offsets[i];k<offsets[i+1];k+=3){
    a.fromBufferAttribute(pos,index[k]);b.fromBufferAttribute(pos,index[k+1]);c.fromBufferAttribute(pos,index[k+2])
    if(!ray.intersectTriangle(a,b,c,true,tri))continue
    const distance=ray.origin.distanceToSquared(tri)
    if(distance<best){best=distance;tile=parts[i]}
   }
  }
  return tile&&key(tile)
 }
 function selected(ids){
  if(!ids?.size)return
  lookup??=new Map(parts.map(t=>[key(t),t]))
  const pts=[]
  for(const id of ids){
   const t=lookup.get(id)
   if(!t)continue
   const f=t.face,rim=f?f.rim.map(i=>f.points[i]):t.points
   for(let i=0;i<rim.length;i++){
    const p=rim[i],q=rim[(i+1)%rim.length]
    pts.push(t.x+p[0],t.y+p[1],(p[2]??t.h)+.2,t.x+q[0],t.y+q[1],(q[2]??t.h)+.2)
   }
  }
  if(!pts.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  return new T.LineSegments(g,new T.LineBasicMaterial({color:0xfff1ca}))
 }
 return {update,hit,selected,get bounds(){return region}}
}
