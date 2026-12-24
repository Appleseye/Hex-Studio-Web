import assert from 'node:assert/strict'
import {encodePixels,imageOf,toneValue} from './heightmap.js'
import {photoSampler} from './photo-face.js'
import {gallery} from './gallery.js'
import {families} from './periodic.js'
import {imageDesign} from './image-design.js'
import {imagePreview} from './image-preview.js'
import {freeField} from './free-field.js'
import {resolve,primeSectionSamples,edgeFactor} from './model.js'

const base={...gallery()[0],minimum:10,maximum:50,bevel_enabled:false}
const square={points:[[-5,-5],[5,-5],[5,5],[-5,5]],x:0,y:0,flat:10,h:30,n:4}
const doc={...base,width:10,curvature:100,tiles:[{}]}
const plane=fn=>encodePixels(Uint8Array.from({length:33*33},(_,i)=>fn(i%33-16,16-Math.floor(i/33))))
const raster={w:33,h:33,pixels:plane(x=>128+7*x),depth:plane((x,y)=>128+7*y)}
const map={...raster,frame:[-.5,.5,1,1]}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
const face=photoSampler(doc,map)(square)
const inverted=photoSampler({...doc,inverted:true},map)(square)
const blended=photoSampler({...doc,depthMix:50},map)(square)
const depth=photoSampler({...doc,depthMix:100},map)(square)
const half=photoSampler({...doc,curvature:50},map)(square)
for(const [i,[x,y,z]] of face.points.entries()){
 if(x>0)assert.ok(z>30)
 if(y>0)assert.ok(depth.points[i][2]>30)
 near(z+inverted.points[i][2],60)
 near(blended.points[i][2],(z+depth.points[i][2])/2)
 near(half.points[i][2],(z+square.h)/2)
}
const edited={...doc,subjectLift:20,background:0}
const center=photoSampler(edited,{...map,mask:plane(()=>200),detail:plane(()=>135)})(square).points[0]
near(center[2],10+40*toneValue(edited,128/255,200/255,135/255))
const brushed={...map,detail:plane(()=>128)}
near(photoSampler(doc,brushed)(square).points[0][2],face.points[0][2])
brushed.detail=plane(()=>255)
near(photoSampler(doc,brushed)(square).points[0][2],doc.maximum)
// One image can contain convex and concave areas inside a single face.
const waves=photoSampler(doc,{...map,pixels:plane((x,y)=>128+95*Math.sin(x/5)*Math.cos(y/6))})(square)
assert.ok(waves.low<20&&waves.high>40)
// Adjacent tiles may have different nominal heights, including steps.
// With full curvature a shared edge still has identical sample positions.
const across=photoSampler({...doc,tiles:[{},{}]},{...map,frame:[-1,.5,2,1]})
const a=across({...square,x:-5,h:15}),b=across({...square,x:5,h:45})
const steps=a.rim.length/4
for(let j=0;j<=steps;j++){
 const p=a.points[a.rim[steps+j]],q=b.points[b.rim[(4*steps-j)%b.rim.length]]
 near(p[0]-5,q[0]+5)
 near(p[1],q[1])
 near(p[2],q[2])
}
// At the maximum image size the samples per cell stay bounded.
const dense=photoSampler({...doc,tiles:Array(2048)},map)(square)
assert.ok(dense.points.length<=65)

const layouts=['hex','square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const d=imageDesign({...base,minimum:25,maximum:75},raster,{layout,count:8,depthMix:30})
 const seen=new Map()
 let common=0
 for(const t of resolve({...d,curvature:100,bevel_enabled:false}).parts){
  for(const id of t.face.rim){
   const [x,y,z]=t.face.points[id]
   const at=Math.round((x+t.x)*1e5)+','+Math.round((y+t.y)*1e5)
   if(seen.has(at)){near(seen.get(at),z);common++}
   seen.set(at,z)
  }
 }
 assert.ok(common>=24,layout+' needs a full shared edge')
 const sample=photoSampler({...d,curvature:100,bevel_enabled:true,bevel_width:.6,bevel_height:1},imageOf(d))
 for(const t of resolve(d).parts){
  const {points,triangles,rim,low,high}=sample(t)
  const steps=rim.length/t.n
  assert.ok(low>=25&&high<=75&&low<=high)
  assert.equal(triangles.length,t.n*steps**2)
  const inset=1-1.2/t.flat
  for(const [i,[x,y]] of t.points.entries()){
   const p=points[rim[i*steps]]
   near(x*inset,p[0])
   near(y*inset,p[1])
  }
  // Each interior edge occurs exactly twice with opposite winding.
  const edges=new Set(),n=points.length
  for(const [i,j,k] of triangles){
   const [x,y]=points[i],[u,v]=points[j],[s,r]=points[k]
   assert.ok((u-x)*(r-y)-(v-y)*(s-x)>0,layout)
   for(const [a,b] of [[i,j],[j,k],[k,i]]){
    if(!edges.delete(b*n+a))edges.add(a*n+b)
   }
  }
  assert.equal(edges.size,rim.length)
  for(let j=0;j<rim.length;j++)assert.ok(edges.has(rim[j]*n+rim[(j+1)%rim.length]))
 }
}

// Imported section samples must match reopening the file and integrating
// from scratch, even after the user edits a single channel or moves a tile.
for(const [layout,photoMode,source] of [
 ['hex','flat',{w:raster.w,h:raster.h,pixels:raster.pixels}],
 ['square','continuous',raster],
 ['voronoi','sculpted',{...raster,depthVersion:2}],
 ['adaptive','sculpted',{...raster,depthVersion:2,mask:plane(x=>128+x),detail:plane((x,y)=>128+x+y)}]
]){
 const {doc,faces}=imagePreview(base,{raster:source,options:{layout,photoMode,
  sections:true,count:layout==='adaptive'?400:24,depthMix:source.depth?1:0}})
 const d=structuredClone(doc)
 d.width=3
 d.surfaceStep=4
 if(faces.geometry)freeField(d.relief).hydrate(d.tiles,faces.geometry)
 primeSectionSamples(d,faces)
 function compare(){
  const {parts}=resolve(d)
  const fresh=resolve(structuredClone(d)).parts
  assert.deepEqual(parts,fresh)
  assert.equal(edgeFactor(d,parts),edgeFactor(d,fresh))
  return parts
 }
 const first=compare()
 d.maximum+=3
 assert.equal(compare()[0].points,first[0].points)
 d.width+=1
 assert.notEqual(compare()[0].points,first[0].points)
 if(layout==='adaptive')continue
 d.image.mask=plane((x,y)=>128+x-y)
 d.background=25
 compare()
 d.image.detail=plane(x=>128+3*x)
 compare()
 delete d.image.mask
 delete d.image.detail
 d.refinePhoto=false
 compare()
 d.tiles.pop()
 compare()
}
