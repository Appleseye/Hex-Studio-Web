import {keyDepth} from './joints.js'
import {printEnvelope} from './assembly.js'
import {defaultMargin as margin,printBed} from './printer-bed.js'
export {margin}
// Fit the entire projected envelope, including upper layers. Each 1 mm
// horizontal strip reserves a conservative interval, inflated on all sides.
export const gap=4
const pad=gap/2
const round=n=>Math.round(n*1e6)/1e6
function pose(points,angle,W=Infinity,H=Infinity,convex=false){
 const c=Math.cos(angle),s=Math.sin(angle)
 // Reject out-of-bounds rotations before allocating any strip data.
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity
 for(const [x,y] of points){
  const u=x*c-y*s,v=x*s+y*c
  left=Math.min(left,u);bottom=Math.min(bottom,v)
  right=Math.max(right,u);top=Math.max(top,v)
  if(right-left+gap>W+1e-6||top-bottom+gap>H+1e-6)return null
 }
 const width=right-left,height=top-bottom
 const offsetX=pad-left,offsetY=pad-bottom
 const shape=points.map(([x,y])=>[x*c-y*s+offsetX,x*s+y*c+offsetY])
 const rows=Math.min(Math.ceil(H),Math.ceil(round(height+gap)))
 if(convex)return {c,s,width,height,offsetX,offsetY,rows,shape,limits:new Map()}
 const loX=new Float64Array(rows).fill(Infinity),hiX=new Float64Array(rows).fill(-Infinity)
 // Only visit strips intersecting this edge, including both ends.
 for(let i=0;i<shape.length;i++){
  let [x,y]=shape[i],[u,v]=shape[(i+1)%shape.length]
  if(y>v){[x,u]=[u,x];[y,v]=[v,y]}
  const slope=v===y?0:(u-x)/(v-y)
  const end=Math.min(rows-1,Math.floor(v+pad))
  for(let j=Math.max(0,Math.ceil(y-pad-1));j<=end;j++){
   const lo=j-pad,hi=j+1+pad
   const x1=x+Math.max(0,lo-y)*slope,x2=u-Math.max(0,v-hi)*slope
   loX[j]=Math.min(loX[j],x1-pad,x2-pad)
   hiX[j]=Math.max(hiX[j],x1+pad,x2+pad)
  }
 }
 return {c,s,width,height,offsetX,offsetY,rows,loX,hiX}
}
// If the usual rotations miss a narrow diagonal fit, its limiting angle
// must put two vertices on opposite bed edges. Test those angles exactly.
function* contactAngles(points,W,H){
 for(let i=1;i<points.length;i++)for(let j=0;j<i;j++){
  const x=points[i][0]-points[j][0],y=points[i][1]-points[j][1]
  const length=Math.hypot(x,y),direction=Math.atan2(y,x)
  // Quarter turns below also test the other axis and both signs.
  for(const span of W===H?[W-gap]:[W-gap,H-gap])if(length>=span){
   const offset=Math.acos(span/length)
   yield offset-direction
   yield -offset-direction
  }
 }
}
function poses(points,W,H,convex){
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
 function* angles(){
  yield 0
  yield edge
  for(let i=1;i<=17;i++)yield i*Math.PI/36
  yield* contactAngles(points,W,H)
 }
 for(const a of angles()){
  if(options.length&&a!==edge)break
  for(let i=0;i<4;i++){
   const p=pose(points,a+i*Math.PI/2,W,H,convex)
   if(!p)continue
   const signature=convex?p.shape.map(v=>v.map(round).join()).sort().join(';'):[p.width,p.height,...[0,.5,.999].flatMap(f=>{
    const j=Math.floor(f*p.rows)
    return [p.loX[j],p.hiX[j]]
   })].map(round).join()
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
  const stride=grid&&item.id?p.rows:1
  for(let y=0;y+p.height+gap<=H+1e-6&&(!best||y+p.height<=best.top+1e-6);y+=stride){
   let x=0
   // Jump over each conflicting interval. Later jumps can intersect
   // earlier rows, so confirm the entire silhouette at the final X.
   retry:while(x<=maxX+1e-6){
    for(let j=0;j<p.rows;j++){
     const row=bin.rows[y+j]
     if(!row)continue
     const a=p.loX[j],b=p.hiX[j]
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
 for(let j=0;j<p.rows;j++){
  const a=p.loX[j],b=p.hiX[j]
  const row=bin.rows[y+j]??=[]
  let k=0
  while(k<row.length&&row[k]<x+a)k+=2
  row.splice(k,0,x+a,x+b)
 }
 return commit(bin,item,x,y,p)
}
function commit(bin,item,x,y,p){
 bin.items.push({id:item.id,h:item.h,c:p.c,s:p.s,x:x+p.offsetX,y:y+p.offsetY})
 bin.height=Math.max(bin.height,item.h)
 return true
}
// Solid kit panels and crowns each fit inside a convex footprint. For a
// fixed Y offset the positions that collide with one neighbor form a single
// interval. Project on edge normals instead of checking every strip of
// both polygons at each candidate Y. Cache the projection for repeat parts.
// X and Y are separating axes of the 4 mm square clearance. Other axes
// are edge normals, scaled so the projected coordinate is x + slope*y.
function convexLimits(moving,fixed){
 if(moving.limits.has(fixed))return moving.limits.get(fixed)
 const slopes=new Set([0])
 for(const {shape} of [moving,fixed])for(let i=0;i<shape.length;i++){
  const [x,y]=shape[i],[u,v]=shape[(i+1)%shape.length]
  if(Math.abs(v-y)>1e-8)slopes.add((x-u)/(v-y))
 }
 const limits=[]
 for(const slope of slopes){
  const a=moving.shape.map(([x,y])=>x+slope*y)
  const b=fixed.shape.map(([x,y])=>x+slope*y)
  const clearance=gap*(1+Math.abs(slope))
  limits.push({slope,lo:Math.min(...b)-Math.max(...a)-clearance,hi:Math.max(...b)-Math.min(...a)+clearance})
 }
 moving.limits.set(fixed,limits)
 return limits
}
function placeConvex(bin,item,W,H,grid){
 // Each shell repeats a handful of panel silhouettes. If none of their
 // rotations fitted here earlier, adding more pieces cannot change that.
 if(bin.full?.has(item.options))return false
 let best
 const placed=bin.placed??=[]
 for(const p of item.options){
  const maxX=W-p.width-gap
  const collisions=placed.map(({x,y,p:fixed})=>({
   x,y,bottom:y-p.height-gap,top:y+fixed.height+gap,limits:convexLimits(p,fixed)
  }))
  const stride=grid?p.rows:1
  rows:for(let y=0;y+p.height+gap<=H+1e-6&&(!best||y+p.height<=best.top+1e-6);y+=stride){
   let x=0
   retry:while(x<=maxX+1e-6){
    for(const other of collisions){
     if(y<=other.bottom+1e-6||y>=other.top-1e-6)continue
     const dy=y-other.y
     let lo=-Infinity,hi=Infinity
     for(const axis of other.limits){
      const offset=other.x-axis.slope*dy
      lo=Math.max(lo,axis.lo+offset)
      hi=Math.min(hi,axis.hi+offset)
      if(x<=lo+1e-6||x>=hi-1e-6)break
     }
     if(x>lo+1e-6&&x<hi-1e-6){x=hi;continue retry}
    }
    if(!best||y+p.height<best.top-1e-6||x<best.x)best={x,y,p,top:y+p.height}
    break rows
   }
  }
 }
 if(!best){
  bin.full??=new Set()
  bin.full.add(item.options)
  return false
 }
 placed.push(best)
 return commit(bin,item,best.x,best.y,best.p)
}
// A photo can have thousands of distinct outlines. Keep only the rightmost
// occupied X on each strip. For a given Y, the largest difference between
// this frontier and the new left edge is the first safe X. This still nests
// slopes and tabs, without repeatedly testing every previously placed tile.
function placeDense(bin,item,W,H){
 const right=bin.rows
 // If even the narrowest bounding box cannot start in this bin, skip
 // the strip search. Earlier beds are worth revisiting for smaller tiles.
 if(item.options.every(p=>p.width+gap+bin.minX>W+1e-6))return false
 let best,limit=W+1e-6
 for(const p of item.options){
  const width=p.width+gap
  const last=Math.min(right.length-p.rows,Math.floor(H-p.height-gap+1e-6))
  for(let y=0;y<=last;y++){
   let x=0
   const bound=limit-width
   if(bound<0)break
   for(let j=0;j<p.rows;j++){
    x=Math.max(x,right[y+j]-p.loX[j])
    if(x>bound)break
   }
   if(x>bound)continue
   const end=x+width
   if(!best||end<limit-1e-6||y<best.y){
    best={x,y,p}
    limit=end
   }
   if(x===0)break
  }
 }
 if(!best)return false
 const {x,y,p}=best
 for(let j=0;j<p.rows;j++)right[y+j]=x+p.hiX[j]
 bin.minX=Math.min(...right)
 return commit(bin,item,x,y,p)
}
export function platePlan(d,{parts,edges,joint}){
 return packOutlines(d,parts.map(t=>({id:t.i+1,h:t.h,points:plateOutline(t)})),
  parts[0]?.tabs||!edges.length?null:{count:edges.length,scale:(parts[0]?.resolvedKey||16)/16,h:joint?.depth??keyDepth(parts[0])})
}
// Bed-side silhouettes for the solid studio. Its panels and removable
// crowns have convex envelopes and no loose key parts.
export function packConvexOutlines(d,parts){
 return packOutlines(d,parts,null,true)
}
function packOutlines(d,parts,loose=null,convex=false){
 // Only the strip index is integral. The last strip can be partly usable
 // when the printer dimensions have been entered in inches.
 const bed=printBed(d)
 if(!(bed.x>0&&bed.y>0))throw Error('Reduce the edge margin or choose a larger print area.')
 const W=bed.x+gap,H=bed.y+gap
 const dense=!convex&&parts.length>64
 const cache=new Map(),tiles=parts.map(({points,id,h})=>{
  // Copies of one face can differ at floating-point noise level after
  // reprojection. Share pose and pair computations within 1e-9 mm.
  const tag=convex?points.flat().map(v=>Math.round(v*1e9)).join():JSON.stringify(points)
  if(!cache.has(tag))cache.set(tag,poses(points,W,H,convex))
  const area=Math.abs(points.reduce((sum,[x,y],i)=>{const [u,v]=points[(i+1)%points.length];return sum+x*v-y*u},0))/2
  return {id,h,area,options:cache.get(tag)}
 })
 const large=tiles.filter(t=>!t.options.length||t.h>bed.z).map(({id,h})=>({id,h}))
 if(large.length)return {bins:[],large}
 // Conservative key envelope is slightly larger than the snug profile.
 const k=loose?.scale??1,xKey=8*k+.1,yKey=4.1*k+.1
 const outline=[[-xKey,-yKey],[xKey,-yKey],[xKey,yKey],[-xKey,yKey]]
 const key=loose&&{id:0,h:loose.h,options:[0,Math.PI/2].map(a=>pose(outline,a,W,H)).filter(Boolean)}
 if(key&&(!key.options.length||key.h>bed.z))throw Error('The loose key exceeds the usable print area or build height.')
 const tryPlace=convex?placeConvex:dense?placeDense:place
 const pack=(order,grid=false)=>{
  const bins=[]
  let keyStart=0
  for(const item of key?[...order,...Array(loose.count).fill(key)]:order){
   // Bound the active window for distinct tiles. Loose keys all share
   // one outline, so they can fill leftover space across every plate.
   let i=item.id?(dense?Math.max(0,bins.length-8):0):keyStart
   while(i<bins.length&&!tryPlace(bins[i],item,W,H,grid))i++
   if(!item.id)keyStart=i
   if(i===bins.length){
    const bin={rows:dense?new Float64Array(Math.ceil(H)):[],items:[],height:0,minX:0}
    if(!tryPlace(bin,item,W,H,grid))throw Error('Cannot fit a part on this bed.')
    bins.push(bin)
   }
  }
  return bins.map(({items,height})=>({items,height}))
 }
 const order=[...tiles].sort((a,b)=>b.area-a.area||b.h-a.h)
 // On uniform tiles the height and area sorts often give the same order.
 // Packing is deterministic, so only search each distinct order once.
 const orders=[order]
 function addOrder(sorted){
  if(!orders.some(other=>sorted.every((item,i)=>item===other[i])))orders.push(sorted)
 }
 addOrder([...tiles].sort((a,b)=>b.h-a.h||b.area-a.area))
 const score=bins=>bins.reduce((n,b)=>n+b.height,0)
 if(dense&&cache.size>1){
  // Long, irregular cells have fewer usable orientations near a bed edge.
  // Place those first as an alternative to sorting by height or area.
  const span=t=>Math.max(t.options[0].width,t.options[0].height)
  addOrder([...order].sort((a,b)=>span(b)-span(a)))
 }
 const choices=orders.map(items=>pack(items))
 if(!dense)choices.push(pack(order,true))
 const bins=choices.sort((a,b)=>a.length-b.length||score(a)-score(b))[0]
 return {bins,large}
}

export function plateOutline(t){
 const p=printEnvelope(t)
 return t.face?p:p.map(([x,y])=>[x,-y])
}
// Single-object exports bypass packing. Measure the supplied orientation
// without changing the mesh origin used by the workshop preview.
export function checkPrintMesh(d,{vertProperties:p,numProp},label){
 const {x,y,z}=printBed(d)
 return [x,y,z].map((limit,axis)=>{
  let lo=Infinity,hi=-Infinity
  for(let i=axis;i<p.length;i+=numProp){
   lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i])
  }
  const size=hi-lo
  if(!(size>0&&size<=limit+.0001))throw Error(label+' exceeds the usable print area or build height.')
  return size
 })
}
// Combine the exact print-oriented STL triangles without booleans or scaling.
// Center on the occupied bounds so slicer auto-centering preserves margins.
export function plateSTL(bin,tiles,key,design){
 const parts=bin.items.map(t=>({...t,bytes:t.id?tiles[t.id-1]:key}))
 const bytes=new Uint8Array(84+parts.reduce((n,p)=>n+p.bytes.length-84,0))
 const v=new DataView(bytes.buffer)
 v.setUint32(80,(bytes.length-84)/50,true)
 let at=84,l=Infinity,r=-Infinity,b=Infinity,u=-Infinity,low=Infinity,high=-Infinity
 for(const part of parts){
  const {c,s,x,y}=part
  bytes.set(part.bytes.subarray(84),at)
  const end=at+part.bytes.length-84
  for(;at<end;at+=50)for(let j=0;j<48;j+=12){
   const a=v.getFloat32(at+j,true),h=v.getFloat32(at+j+4,true)
   const X=c*a-s*h+(j?x:0),Y=s*a+c*h+(j?y:0)
   v.setFloat32(at+j,X,true);v.setFloat32(at+j+4,Y,true)
   if(j){
    l=Math.min(l,X);r=Math.max(r,X);b=Math.min(b,Y);u=Math.max(u,Y)
    const z=v.getFloat32(at+j+8,true)
    low=Math.min(low,z);high=Math.max(high,z)
   }
  }
 }
 // Check the actual STL (including loose keys) against the selected bed.
 if(design){
  const {x,y,z}=printBed(design)
  if(!(r-l<=x+.0001&&u-b<=y+.0001&&high-low<=z+.0001))
   throw Error('The generated plate exceeds the usable bed or build height.')
 }
 for(let i=84;i<bytes.length;i+=50)for(let j=12;j<48;j+=12){
  v.setFloat32(i+j,v.getFloat32(i+j,true)-(l+r)/2,true)
  v.setFloat32(i+j+4,v.getFloat32(i+j+4,true)-(b+u)/2,true)
 }
 return bytes
}
