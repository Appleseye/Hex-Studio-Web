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
export function photoRims(d,parts,cache={}){
 if(d.curvature!==100||!parts.some(t=>continuous(d,t)))return
 // Height changes move samples vertically. The correspondence between
 // rim samples remains fixed while the footprint and fan stay the same.
 if(!cache.ids){
  const offsets=new Uint32Array(parts.length+1)
  for(const t of parts)offsets[t.i+1]=offsets[t.i]+(continuous(d,t)?t.face.rim.length:0)
  const ids=new Uint32Array(offsets[parts.length])
  const seen=new Map(),scale=1e4/d.width
  for(const t of parts){
   if(!continuous(d,t))continue
   const {points,rim}=t.face,offset=offsets[t.i]
   for(let j=0;j<rim.length;j++){
    const p=points[rim[j]]
    const code=Math.round((p[0]+t.x)*scale)+1e8*Math.round((p[1]+t.y)*scale)
    let k=seen.get(code)
    if(k===undefined){k=seen.size*3;seen.set(code,k)}
    ids[offset+j]=k
   }
  }
  Object.assign(cache,{ids,offsets,normals:new Float32Array(seen.size*3)})
 }
 const {ids,offsets,normals}=cache
 normals.fill(0)
 for(const t of parts){
  if(!continuous(d,t))continue
  const {points,rim,triangles}=t.face,offset=offsets[t.i],start=rim[0]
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
 for(let k=0;k<normals.length;k+=3)n.fromArray(normals,k).normalize().toArray(normals,k)
 return (t,j,out)=>out.fromArray(normals,ids[offsets[t.i]+j])
}

// Same area-weighted triangle sum as BufferGeometry.computeVertexNormals.
// The batch always has a plain, indexed float buffer. Work in place to
// avoid fetching six vectors through attribute getters per triangle.
function batchNormals(geometry){
 const ids=geometry.index.array,p=geometry.attributes.position.array
 const normal=geometry.attributes.normal,n=normal.array
 n.fill(0)
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3
  const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2]
  const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2]
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz
  n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz
  n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
 }
 for(let i=0;i<n.length;i+=3){
  const x=n[i],y=n[i+1],z=n[i+2]
  const scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
  n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale
 }
 normal.needsUpdate=true
}

// When an edit moves a sculpted surface vertically, all the XY data,
// colors and indices are already in place. Mirror the full writer's order
// for the fan, underside, vertical sides and optional bevel quads.
function updateReliefZ(parts,pos){
 const xyz=pos.array
 let i=2
 for(const {face,n} of parts){
  const {points,rim,bevel}=face
  for(const point of points){xyz[i]=point[2];i+=3}
  i+=3*(n+1)
  const drop=bevel.height
  let z0=points[rim[0]][2]
  for(let j=0;j<rim.length;j++){
   const z1=points[rim[(j+1)%rim.length]][2]
   xyz[i+6]=z1-drop
   xyz[i+9]=z0-drop
   i+=12
   if(bevel.width){
    xyz[i]=z0-drop
    xyz[i+3]=z1-drop
    xyz[i+6]=z1
    xyz[i+9]=z0
    i+=12
   }
   z0=z1
  }
 }
}

export function mosaicPreview(){
 let geometry,parts,offsets,lookup,bins,footprints,region,wood,grain
 let edges,rimCache,lastSeamless,beveled,hadGradient
 const materialColors=new Map()
 const tri=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 const tileBox=box()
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
  if(parts===data.parts&&!!d.wood===wood&&(!wood||d.grain===grain))return geometry
  const previous=parts
  parts=data.parts
  wood=!!d.wood;grain=d.grain
  const sections=!!data.sections
  const colorAt=d.photoMode==='sculpted'?null:faceColors(d)
  // A shared edge of a continuous relief has no visible wall. Keep the
  // walls at cutouts, overrides, steps, beveled seams and outside edges.
  const seamless=sections&&d.photoMode!=='sculpted'&&d.curvature===100&&!(d.bevel_enabled&&d.bevel_width)
  let stepped
  if(seamless&&parts.some(t=>t.height!=null)){
   stepped=new Uint8Array(parts.length)
   for(const [i,j] of data.edges)if(parts[i].height!=null||parts[j].height!=null)stepped[i]=stepped[j]=1
  }
  const shared=t=>seamless&&!stepped?.[t.i]
  // resolveSections shares the edge graph and XY points between edits.
  // A moved footprint, changed subdivision count, new seam or adaptive
  // bevel can change the index layout even at the same vertex count.
  let fixed=sections&&edges===data.edges&&parts.length===previous?.length&&!stepped&&lastSeamless===seamless
  let sameColors=fixed&&!colorAt&&!hadGradient
  let onlyZ=sameColors&&!wood&&d.photoMode==='sculpted'
  hadGradient=!!colorAt
  edges=sections?data.edges:null
  lastSeamless=stepped?null:seamless
  if(beveled?.length!==parts.length)beveled=new Uint8Array(parts.length)
  let count=0,size=0
  for(const t of parts){
   const {n,face}=t,steps=face?face.rim.length/n:1
   const sides=shared(t)?n-t.sides.length:n
   const hasBevel=bevel(d,t)?1:0
   if(fixed){
    const old=previous[t.i]
    if(t.points!==old.points||t.x!==old.x||t.y!==old.y||face?.rim.length!==old.face?.rim.length||beveled[t.i]!==hasBevel)fixed=false
    if(!wood&&t.color!==old.color)sameColors=false
    if(!face?.bevel||face.bevel.width!==old.face?.bevel?.width)onlyZ=false
   }
   beveled[t.i]=hasBevel
   const quads=steps*(sides+hasBevel*n)+(hollow(sections,t)?n*2:0)
   count+=(face?.points.length??n+1)+n+1+4*quads
   size+=3*((face?.triangles.length??n)+n)+6*quads
  }
  if(!fixed){region=mosaicBounds(parts);lookup=null}
  if(!fixed||!seamless)rimCache={}
  const rims=photoRims(d,parts,rimCache)
  const oldMesh=geometry
  resize(count,size,wood)
  const reuse=fixed&&geometry===oldMesh
  sameColors=!!(reuse&&sameColors)
  const pos=geometry.attributes.position,colors=geometry.attributes.color
  const fiber=geometry.attributes.fiber,Z=geometry.attributes.tileZ,idx=geometry.index.array
  const {left,back,sx,sy}=region
  const cells=Math.min(32,Math.max(1,Math.ceil(Math.sqrt(parts.length/48))))
  if(fixed){
   for(const bin of bins){
    let z=0
    for(const i of bin.indices)z=Math.max(z,parts[i].h)
    bin.bounds.max.z=z
   }
  }else{
   bins=[]
   if(footprints?.length!==4*parts.length)footprints=new Float32Array(4*parts.length)
  }
  if(offsets?.length!==parts.length+1)offsets=new Uint32Array(parts.length+1)
  let cursor=0,at=0,t,col
  materialColors.clear()
  const base=d.wood?new T.Color(1,1,1):null
  function vertex(x,y,z,shade=1,s=null,tint=col){
   pos.setXYZ(cursor,x+t.x,y+t.y,z)
   if(!sameColors)colors.setXYZ(cursor,tint.r*shade,tint.g*shade,tint.b*shade)
   if(fiber){
    const up=s!==null&&vertical(d,t.i)
    fiber.setXY(cursor,(s===null?x:up?-z:s)+t.i*89,(s===null?y:up?s:z)+t.i*37)
   }else if(!reuse||!t.face)Z.setX(cursor,t.face?0:t.h)
   return cursor++
  }
  function triangle(i,j,k){
   idx[at++]=i;idx[at++]=j;idx[at++]=k
  }
  function quad(){
   if(reuse)return
   triangle(cursor-4,cursor-3,cursor-2)
   triangle(cursor-4,cursor-2,cursor-1)
  }
  if(onlyZ&&sameColors)updateReliefZ(parts,pos)
  else for(let i=0;i<parts.length;i++){
   t=parts[i]
   if(!reuse)offsets[i]=at
   const {n,face,points,h}=t
   if(!sameColors){
    col=base??materialColors.get(t.color)
    if(!col){col=new T.Color(t.color);materialColors.set(t.color,col)}
   }
   const bw=face?.bevel?.width??(bevel(d,t)?d.bevel_width:0),k=1-2*bw/t.flat
   const bh=face?.bevel?.height??(bw?d.bevel_height:0),start=cursor
   const paint=colorAt&&continuous(d,t)
   if(face){
    for(const p of face.points)vertex(p[0],p[1],p[2],1,null,paint?colorAt(p[2]):col)
    if(!reuse)for(const f of face.triangles)triangle(start+f[0],start+f[1],start+f[2])
   }else{
    vertex(0,0,h)
    for(let j=0;j<n;j++)vertex(points[j][0]*k,points[j][1]*k,h)
    if(!reuse)for(let j=0;j<n;j++)triangle(start,start+1+j,start+1+(j+1)%n)
   }
   const open=hollow(sections,t),ceiling=open?(face?.low??h)-2.4:0
   const m=open?1-4.8/t.flat:1,bottom=vertex(0,0,ceiling,.72)
   let bin
   if(!fixed){
    const id=Math.min(cells-1,Math.floor((t.x-left)*cells/sx))+cells*Math.min(cells-1,Math.floor((back-t.y)*cells/sy))
    bin=bins[id]??={bounds:box(),indices:[]}
    bin.indices.push(i)
    tileBox.makeEmpty()
    tileBox.min.z=0
   }
   for(let j=0;j<n;j++){
    const [x,y]=points[j]
    vertex(x*m,y*m,ceiling,.72)
    if(bin)tileBox.expandByPoint(a.set(t.x+x,t.y+y,h))
   }
   if(bin){
    bin.bounds.union(tileBox)
    footprints[4*i]=tileBox.min.x;footprints[4*i+1]=tileBox.min.y
    footprints[4*i+2]=tileBox.max.x;footprints[4*i+3]=tileBox.max.y
   }
   if(!reuse)for(let j=0;j<n;j++)triangle(bottom,bottom+1+(j+1)%n,bottom+1+j)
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
  if(!reuse)offsets[parts.length]=at
  if(!fixed)bins=bins.filter(Boolean)
  batchNormals(geometry)
  if(rims)for(const t of parts)if(continuous(d,t)){
   const start=idx[offsets[t.i]]
   for(let j=0;j<t.face.rim.length;j++){
    rims(t,j,a)
    geometry.attributes.normal.setXYZ(start+t.face.rim[j],a.x,a.y,a.z)
   }
  }
  pos.needsUpdate=true
  if(fiber)fiber.needsUpdate=true
  else if(!reuse||!parts[0]?.face)Z.needsUpdate=true
  if(!sameColors)colors.needsUpdate=true
  if(!reuse)geometry.index.needsUpdate=true
  geometry.boundingBox=box()
  for(const bin of bins)geometry.boundingBox.union(bin.bounds)
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new T.Sphere())
  return geometry
 }
 function hit(ray){
  // One bin can contain tens of thousands of face triangles. Cull by
  // tile too, reusing its footprint and reading the current height.
  const pos=geometry.attributes.position,index=geometry.index.array
  let best=Infinity,tile
  for(const bin of bins){
   if(!ray.intersectsBox(bin.bounds))continue
   for(const i of bin.indices){
    tileBox.min.set(footprints[4*i],footprints[4*i+1],0)
    tileBox.max.set(footprints[4*i+2],footprints[4*i+3],Math.fround(parts[i].h))
    if(!ray.intersectsBox(tileBox))continue
    for(let k=offsets[i];k<offsets[i+1];k+=3){
     a.fromBufferAttribute(pos,index[k]);b.fromBufferAttribute(pos,index[k+1]);c.fromBufferAttribute(pos,index[k+2])
     if(!ray.intersectTriangle(a,b,c,true,tri))continue
     const distance=ray.origin.distanceToSquared(tri)
     if(distance<best){best=distance;tile=parts[i]}
    }
   }
  }
  return tile&&key(tile)
 }
 function selected(ids){
  if(!ids?.size)return
  if(!lookup){
   lookup=new Map()
   for(const t of parts)lookup.set(key(t),t.i)
  }
  const pts=[]
  for(const id of ids){
   const t=parts[lookup.get(id)]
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
