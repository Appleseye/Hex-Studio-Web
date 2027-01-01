// Polyhedra have their own document format. Never map face IDs onto relief
// tile coordinates. Only validated settings and paint travel in a save file.
import {validBed,defaultMargin} from './printer-bed.js'
import {solidCatalog,solidCounts,solidGeometry} from './solid-geometry.js'
import {solidColors,solidColor} from './solid-colors.js'
import {growthCap} from './solid-growth.js'
import {inches} from './units.js'

export const solidFormat='polyhedron'
export const isSolid=d=>d?.type===solidFormat
export const faceID=n=>'F'+String(n).padStart(2,'0')
export const partID=f=>(f.height!=null?'C':'F')+String(f.id).padStart(2,'0')
export const patterns={even:'Even',poles:'Poles',belt:'Equator',wave:'Spiral',scatter:'Scatter',alternating:'Alternating'}
export const solidLimits={size:[40,1200],thickness:[1,40],gap:[0,.5],trim:[.1,.45],light:[0,1],
 sides:[3,12],aspect:[.35,2],angle:[30,90],apex:[.08,.92],altitude:[.3,2.25],rise:[0,400],foot:[.15,.98],tip:[.02,1],steps:[1,8],twist:[-90,90],strength:[0,1],
 bed_x:[100,1000],bed_y:[100,1000],bed_z:[100,1000],bedMargin:[0,25]}
export const solidPreset=id=>solidCatalog.find(s=>s.id===id)
export const solidMeasure=(v,inch)=>inch?inches(v)+' in':+v.toFixed(3)+' mm'
export const solidDimensions=(model,inch)=>model.dimensions.map(v=>inch?+(v/25.4).toFixed(3):+v.toFixed(2)).join(' × ')+(inch?' in':' mm')
export const solidName=d=>d.name.trim().replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'')||'Polyhedron'
// Stay within the envelope the sleeve can reach at either shell diameter.
export const quillLimits={rise:[36,50],tip:[.03,.1]}
export const defaultQuill={rise:47,tip:.05}

export function newSolid(kind='dodecahedron',bed={},inch=true){
 const item=solidPreset(kind)
 if(!item)throw Error('Unknown solid')
 const {bed_x=256,bed_y=256,bed_z=256,bedMargin=defaultMargin,printer}=bed
 return {type:solidFormat,schema:1,kind,name:item.name,size:inch?203.2:200,thickness:inch?3.175:3,gap:0,
  ...(item.trim?{trim:item.trim}:{}),...(item.sides?{sides:item.sides}:{}),...(item.aspect?{aspect:item.aspect}:{}),...(item.angle?{angle:item.angle}:{}),
  ...(item.apex?{apex:item.apex,altitude:item.altitude}:{}),
  rise:0,foot:.87,tip:.2,steps:1,twist:0,pattern:'even',strength:.8,heights:{},crownColor:'#ce8853',
  palette:'studio',light:.6,colors:{},method:'print',byColor:false,
  bed_x,bed_y,bed_z,bedMargin,...(printer?{printer}:{})}
}

export function solidSettings(source){
 if(!isSolid(source)||source.schema!==1)throw Error('Choose a Hex Studio polyhedron file.')
 const preset=solidPreset(source.kind)
 if(!preset)throw Error('Unknown shape')
 const d=newSolid(source.kind)
 for(const [k,[lo,hi]] of Object.entries(solidLimits)){
  if(!(k in d))continue
  const n=source[k]
  if(k==='angle'&&source.kind==='oblate-rhombohedron'&&n<60.5)throw Error('Choose a wider diamond angle.')
  if(!Number.isFinite(n)||n<lo||n>hi||(['steps','sides'].includes(k)&&!Number.isInteger(n)))throw Error('Check the '+k.replace('_',' ')+' range.')
  d[k]=n
 }
 if(typeof source.name!=='string'||!source.name.trim()||source.name.length>80||/[\u0000-\u001f]/.test(source.name))throw Error('Enter a design name.')
 d.name=source.name.trim()
 if(!['print','wood'].includes(source.method)||typeof source.byColor!=='boolean')throw Error('Unsupported build method.')
 d.method=source.method
 d.byColor=source.byColor
 if(source.quill!=null&&source.kind==='rhombic-triacontahedron'){
  const {rise,tip}=source.quill
  for(const [k,[min,max]] of Object.entries(quillLimits)){
   const n=source.quill[k]
   if(!Number.isFinite(n)||n<min||n>max)throw Error('Check the repeating quill profile.')
  }
  d.quill={rise,tip}
 }
 if(typeof source.palette!=='string'||!Object.hasOwn(solidColors,source.palette))throw Error('Unknown finish.')
 d.palette=source.palette
 if(typeof source.pattern!=='string'||!Object.hasOwn(patterns,source.pattern))throw Error('Unknown height pattern.')
 d.pattern=source.pattern
 if(typeof source.crownColor!=='string'||!/^#[0-9a-f]{6}$/i.test(source.crownColor))throw Error('Invalid crown color.')
 d.crownColor=source.crownColor.toLowerCase()
 const count=solidCounts(d.kind,d.sides).faces
 const validId=id=>/^[1-9]\d?$/.test(id)&&Number(id)<=count
 if(!source.heights||typeof source.heights!=='object'||Array.isArray(source.heights))throw Error('Missing crown heights.')
 for(const [id,n] of Object.entries(source.heights)){
  if(!validId(id)||!Number.isFinite(n)||n<0||n>solidLimits.rise[1])throw Error('Invalid face height.')
  d.heights[id]=n
 }
 if(!source.colors||typeof source.colors!=='object'||Array.isArray(source.colors))throw Error('Missing panel colors.')
 for(const [id,value] of Object.entries(source.colors)){
  if(!validId(id)||typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))throw Error('Invalid face color.')
  d.colors[id]=value.toLowerCase()
 }
 if(source.printer!==undefined)d.printer=source.printer
 if(!validBed(d))throw Error('Invalid printer profile.')
 return d
}
export function restoreSolid(source){
 const d=solidSettings(source)
 solidGeometry(d)
 return d
}

// Small orthographic cut-paper illustration for shape browsing and saved
// versions. Use the same face normals and paint as the interactive view.
export function solidThumbnail(model,d){
 if(model.crowns?.length)return crownThumbnail(model,d)
 const view=[.52,-.79,.52]
 const dot=([x,y,z])=>view[0]*x+view[1]*y+view[2]*z
 const shade=([x,y,z])=>Math.max(.43,.72-.25*x+.07*y+.24*z)
 const project=([x,y,z])=>[.835*x+.55*y,.267*x-.405*y-.875*z]
 const faces=model.faces.filter(f=>dot(f.normal)>1e-6).map(f=>({...f,points:f.outer.map(project)}))
 const points=faces.flatMap(f=>f.points)
 const bounds=[0,1].map(i=>{
  const vals=points.map(p=>p[i])
  return [Math.min(...vals),Math.max(...vals)]
 })
 const [[l,r],[t,b]]=bounds,scale=88/Math.max(r-l,b-t)
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox','0 0 100 100')
 svg.setAttribute('aria-hidden','true')
 svg.setAttribute('class','solidThumb')
 for(const face of faces){
  const p=document.createElementNS(ns,'polygon')
  const color=solidColor(face,d.palette,d.colors)
  const rgb=[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*shade(face.normal)))
  p.setAttribute('points',face.points.map(([x,y])=>[(50+scale*(x-(l+r)/2)).toFixed(2),(50+scale*(y-(t+b)/2)).toFixed(2)].join(',')).join(' '))
  p.setAttribute('fill','rgb('+rgb.join(',')+')')
  p.setAttribute('stroke','#211a21')
  p.setAttribute('stroke-linejoin','round')
  p.setAttribute('stroke-width','.8')
  svg.append(p)
 }
 return svg
}

// The piece lab repeats one crown per panel pattern and height. Use the
// same flat mesh as the exporter so print limits, twist and steps agree.
// The assembly and export paths still build every individual part.
export function pieceThumbnail(core,d,angle){
 const templates=new Map()
 const meshes=core.faces.map(f=>{
  const height=d.heights[f.id]??d.rise
  if(height<.4)return null
  const key=f.group+'/'+height
  let mesh=templates.get(key)
  if(!mesh){
   mesh=growthCap(f,{height,scale:d.foot,tip:d.tip,steps:d.steps,twist:d.twist}).flat
   templates.set(key,mesh)
  }
  return mesh
 })
 const canvas=document.createElement('canvas')
 // Reuse the same flat crown meshes when the artist turns a result.
 // The gallery needs no additional WebGL canvases or animation loops.
 canvas.turnTo=(yaw,pitch)=>crownThumbnail(core,d,meshes,canvas,yaw,pitch)
 return canvas.turnTo(angle?.yaw,angle?.pitch)
}

export const galleryAngle={yaw:Math.atan2(.55,.835),pitch:Math.asin(.485)}

// Each cap stays in its face's outward normal prism. A ray travels
// through these prisms in increasing order of view · normal. Within a
// cap, growthCap emits bands from the base out, so reverse the order on
// back faces. Each individual band is convex.
function crownThumbnail(model,d,templates,canvas=document.createElement('canvas'),yaw=galleryAngle.yaw,pitch=galleryAngle.pitch){
 canvas.width=canvas.height=224
 canvas.className='solidThumb'
 canvas.setAttribute('aria-hidden','true')
 const ctx=canvas.getContext('2d')
 // Use the exact viewing direction of the projection for culling.
 const cosYaw=Math.cos(yaw),sinYaw=Math.sin(yaw),sinPitch=Math.sin(pitch),cosPitch=Math.cos(pitch)
 const facing=(x,y,z)=>cosPitch*(sinYaw*x-cosYaw*y)+sinPitch*z
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
 const tint=([r,g,b],s)=>'rgb('+Math.round(r*s)+','+Math.round(g*s)+','+Math.round(b*s)+')'
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 function project(p,i,x,y,z){
  const u=cosYaw*x+sinYaw*y,v=sinPitch*(sinYaw*x-cosYaw*y)-cosPitch*z
  left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v)
  p[i]=u;p[i+1]=v
  min[0]=Math.min(min[0],x);min[1]=Math.min(min[1],y);min[2]=Math.min(min[2],z)
  max[0]=Math.max(max[0],x);max[1]=Math.max(max[1],y);max[2]=Math.max(max[2],z)
 }
 const faces=model.faces.map(face=>{
  const {center,u,v,normal,id,outer}=face
  const panel=new Float32Array(outer.length*3)
  for(let j=0;j<outer.length;j++)project(panel,3*j,...outer[j])
  const depth=facing(...normal)
  const mesh=templates?templates[id-1]:model.caps[id-1]?.mesh
  if(!mesh)return {face,depth,panel}
  const raw=mesh.vertProperties
  const points=new Float32Array(raw.length)
  const world=templates?new Float32Array(raw.length):raw
  for(let i=0;i<raw.length;i+=3){
   if(templates){
    const x=raw[i],y=raw[i+1],z=raw[i+2]
    for(let k=0;k<3;k++)world[i+k]=center[k]+u[k]*x-v[k]*y+normal[k]*z
   }
   project(points,i,world[i],world[i+1],world[i+2])
  }
  return {face,depth,panel,world,points,indices:mesh.triVerts}
 })
 canvas.dimensions=max.map((v,i)=>v-min[i])
 const scale=196/Math.max(right-left,bottom-top)
 ctx.translate(112,112)
 ctx.scale(scale,scale);ctx.translate(-(left+right)/2,-(top+bottom)/2)
 ctx.lineJoin='round'
 for(const {face,depth,panel,world,points,indices} of faces.sort((a,b)=>a.depth-b.depth)){
  if(depth>0){
   const n=face.normal
   ctx.beginPath()
   for(let j=0;j<panel.length;j+=3)ctx.lineTo(panel[j],panel[j+1])
   ctx.closePath()
   ctx.fillStyle=tint(rgb(solidColor(face,d.palette,d.colors)),.69+.25*n[2]-.18*n[0]+.1*depth)
   ctx.fill()
   ctx.strokeStyle='#301820'
   ctx.lineWidth=1.5/scale
   ctx.stroke()
  }
  if(!indices)continue
  const color=rgb(model.caps?.[face.id-1]?.effectiveScale===1?solidColor(face,d.palette,d.colors):d.crownColor)
  ctx.lineWidth=.9/scale
  let previous=''
  const step=depth<0?-3:3
  for(let i=step<0?indices.length-3:0;i>=0&&i<indices.length;i+=step){
   const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
   const ax=points[a],ay=points[a+1],bx=points[b],by=points[b+1],cx=points[c],cy=points[c+1]
   if((bx-ax)*(cy-ay)>=(by-ay)*(cx-ax))continue
   const x=world[b]-world[a],y=world[b+1]-world[a+1],z=world[b+2]-world[a+2]
   const u=world[c]-world[a],w=world[c+1]-world[a+1],h=world[c+2]-world[a+2]
   const nx=y*h-z*w,ny=z*u-x*h,nz=x*w-y*u
   const gain=.7+(-.26*nx-.14*ny+.38*nz+.11*facing(nx,ny,nz))/Math.sqrt(nx*nx+ny*ny+nz*nz)
   const paint=tint(color,gain)
   if(previous!==paint){
    if(previous){ctx.fill();ctx.stroke()}
    ctx.beginPath();ctx.fillStyle=ctx.strokeStyle=previous=paint
   }
   ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(cx,cy)
   ctx.closePath()
  }
  if(previous){ctx.fill();ctx.stroke()}
 }
 return canvas
}
