import {keyDepth} from './joints.js'
import {printEnvelope} from './assembly.js'
// Fit the entire projected envelope, including upper layers. Each 1 mm
// horizontal strip reserves a conservative interval, inflated on all sides.
export const gap=4,margin=6
export const printers=[
 ['Bambu Lab A1',256,256,256],['Bambu Lab A1 mini',180,180,180],
 ['220 mm bed',220,220,250],['300 mm bed',300,300,300]
]
const pad=gap/2
const round=n=>Math.round(n*1e6)/1e6
function pose(points,angle){
 const c=Math.cos(angle),s=Math.sin(angle)
 const poly=points.map(([x,y])=>[x*c-y*s,x*s+y*c])
 const left=Math.min(...poly.map(p=>p[0])),bottom=Math.min(...poly.map(p=>p[1]))
 const width=Math.max(...poly.map(p=>p[0]))-left,height=Math.max(...poly.map(p=>p[1]))-bottom
 const offsetX=pad-left,offsetY=pad-bottom
 const shape=poly.map(([x,y])=>[x+offsetX,y+offsetY])
 const rows=[]
 for(let j=0;j<Math.ceil(round(height+gap));j++){
  const lo=j-pad,hi=j+1+pad
  let a=Infinity,b=-Infinity
  for(let i=0;i<shape.length;i++){
   let [x,y]=shape[i],[u,v]=shape[(i+1)%shape.length]
   if(y>v){[x,u]=[u,x];[y,v]=[v,y]}
   if(y>hi||v<lo)continue
   const slope=v===y?0:(u-x)/(v-y)
   const x1=x+Math.max(0,lo-y)*slope,x2=u-Math.max(0,v-hi)*slope
   a=Math.min(a,x1,x2);b=Math.max(b,x1,x2)
  }
  rows.push([a-pad,b+pad])
 }
 return {c,s,width,height,offsetX,offsetY,rows}
}
function poses(points,W,H){
 // No rotation can fit an outline longer than the bed diagonal.
 const diagonal=Math.hypot(W-gap,H-gap)+1e-6
 for(const axis of [0,1]){
  const values=points.map(p=>p[axis])
  if(Math.max(...values)-Math.min(...values)>diagonal)return []
 }
 const [x,y]=points[0],[u,v]=points[1],edge=-Math.atan2(v-y,u-x)
 const options=[],seen=new Set()
 // Try the original pose and an edge-aligned one first. For oversized
 // shapes try diagonal orientations as well.
 for(const a of [0,edge,...Array.from({length:17},(_,i)=>(i+1)*Math.PI/36)]){
  if(options.length&&a!==edge)break
  for(let i=0;i<4;i++){
   const p=pose(points,a+i*Math.PI/2)
   if(p.width+gap>W+1e-6||p.height+gap>H+1e-6)continue
   const signature=[p.width,p.height,...[0,.5,.999].flatMap(f=>p.rows[Math.floor(f*p.rows.length)])].map(round).join()
   if(!seen.has(signature)){options.push(p);seen.add(signature)}
  }
  if(a===0&&edge===0&&options.length)break
 }
 return options
}
function place(bin,item,W,H,grid){
 let best
 for(const p of item.options){
  const maxX=W-p.width-gap
  const stride=grid&&item.id?p.rows.length:1
  for(let y=0;y+p.rows.length<=H&&(!best||y+p.height<=best.top+1e-6);y+=stride){
   let x=0
   // Jump over each conflicting interval. Later jumps can intersect
   // earlier rows, so confirm the entire silhouette at the final X.
   retry:while(x<=maxX+1e-6){
    for(let j=0;j<p.rows.length;j++){
     const row=bin.rows[y+j]
     if(!row)continue
     const [a,b]=p.rows[j]
     for(let k=0;k<row.length;k+=2){
      if(row[k]>=x+b-1e-6)break
      if(row[k+1]>x+a+1e-6){x=row[k+1]-a;continue retry}
     }
    }
    if(!best||y+p.height<best.top-1e-6||x<best.x)best={x,y,p,top:y+p.height}
    break
   }
   if(best?.p===p)break
  }
 }
 if(!best)return false
 const {x,y,p}=best
 p.rows.forEach(([a,b],j)=>{
  const row=bin.rows[y+j]??=[]
  let k=0
  while(k<row.length&&row[k]<x+a)k+=2
  row.splice(k,0,x+a,x+b)
 })
 bin.items.push({id:item.id,h:item.h,c:p.c,s:p.s,x:x+p.offsetX,y:y+p.offsetY})
 bin.height=Math.max(bin.height,item.h)
 return true
}
export function platePlan(d,{parts,edges}){
 const W=Math.floor(d.bed_x-2*margin+gap),H=Math.floor(d.bed_y-2*margin+gap)
 const cache=new Map(),tiles=parts.map(t=>{
  const points=printEnvelope(t).map(([x,y])=>[x,-y])
  const tag=JSON.stringify(points)
  if(!cache.has(tag))cache.set(tag,poses(points,W,H))
  const area=Math.abs(points.reduce((sum,[x,y],i)=>{const [u,v]=points[(i+1)%points.length];return sum+x*v-y*u},0))/2
  return {id:t.i+1,h:t.h,area,options:cache.get(tag)}
 })
 const large=tiles.filter(t=>!t.options.length||t.h>d.bed_z)
 if(large.length)return {bins:[],large}
 // Conservative key envelope is slightly larger than the snug profile.
 const k=(parts[0]?.resolvedKey||16)/16,xKey=8*k+.1,yKey=4.1*k+.1
 const key={id:0,h:keyDepth({resolvedKey:parts[0]?.resolvedKey}),options:[0,Math.PI/2].map(a=>pose([[-xKey,-yKey],[xKey,-yKey],[xKey,yKey],[-xKey,yKey]],a))}
 const pack=(order,grid=false)=>{
  const bins=[]
  let keyStart=0
  for(const item of parts[0]?.tabs?order:[...order,...Array(edges.length).fill(key)]){
   let i=item.id?0:keyStart
   while(i<bins.length&&!place(bins[i],item,W,H,grid))i++
   if(!item.id)keyStart=i
   if(i===bins.length){
    const bin={rows:[],items:[],height:0}
    if(!place(bin,item,W,H,grid))throw Error('Cannot fit a part on this bed.')
    bins.push(bin)
   }
  }
  return bins.map(({items,height})=>({items,height}))
 }
 const order=[...tiles].sort((a,b)=>b.area-a.area||b.h-a.h)
 const byArea=pack(order)
 const byHeight=pack([...tiles].sort((a,b)=>b.h-a.h||b.area-a.area))
 const score=bins=>bins.reduce((n,b)=>n+b.height,0)
 const bins=[byArea,byHeight,pack(order,true)].sort((a,b)=>a.length-b.length||score(a)-score(b))[0]
 return {bins,large}
}

// Combine the exact face-down STL triangles without booleans or scaling.
// Center on the occupied bounds so slicer auto-centering preserves margins.
export function plateSTL(bin,tiles,key){
 const parts=bin.items.map(t=>({...t,bytes:t.id?tiles[t.id-1]:key}))
 const bytes=new Uint8Array(84+parts.reduce((n,p)=>n+p.bytes.length-84,0))
 const v=new DataView(bytes.buffer)
 v.setUint32(80,(bytes.length-84)/50,true)
 let at=84,l=Infinity,r=-Infinity,b=Infinity,u=-Infinity
 for(const part of parts){
  const {c,s,x,y}=part
  bytes.set(part.bytes.subarray(84),at)
  const end=at+part.bytes.length-84
  for(;at<end;at+=50)for(let j=0;j<48;j+=12){
   const a=v.getFloat32(at+j,true),h=v.getFloat32(at+j+4,true)
   const X=c*a-s*h+(j?x:0),Y=s*a+c*h+(j?y:0)
   v.setFloat32(at+j,X,true);v.setFloat32(at+j+4,Y,true)
   if(j){l=Math.min(l,X);r=Math.max(r,X);b=Math.min(b,Y);u=Math.max(u,Y)}
  }
 }
 for(let i=84;i<bytes.length;i+=50)for(let j=12;j<48;j+=12){
  v.setFloat32(i+j,v.getFloat32(i+j,true)-(l+r)/2,true)
  v.setFloat32(i+j+4,v.getFloat32(i+j+4,true)-(b+u)/2,true)
 }
 return bytes
}
