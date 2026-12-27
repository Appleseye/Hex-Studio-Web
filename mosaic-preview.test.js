import assert from 'node:assert/strict'
import {Color,Ray,Vector3,Mesh,Raycaster} from 'three'
import {gallery} from './gallery.js'
import {resolve,key,blend,palettes} from './model.js'
import {families} from './periodic.js'
import {imageDesign} from './image-design.js'
import {encodePixels} from './heightmap.js'
import {tileBrush} from './grid.js'
import {mosaicPreview,photoRims} from './mosaic-preview.js'
import {previewGeometry,shadeTriangles,studioMaterial} from './scene.js'

const raster={w:18,h:18,pixels:encodePixels(Uint8Array.from({length:324},(_,i)=>i%211))}
const preview=mosaicPreview(),cast=new Ray(new Vector3(),new Vector3(0,0,-1))
const base={...gallery()[0],method:'print'}
// The material can be resized before the first frame or recompiled
// later. All wood shaders must still use the latest physical scale.
{
 const material=studioMaterial(null,36,null,true,{wood:'Walnut'},null,true)
 const compile=()=>{
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  return shader.uniforms.tileWidth
 }
 material.userData.tileWidth.value=48
 const first=compile()
 assert.equal(first.value,48)
 material.userData.tileWidth.value=60
 assert.equal(compile(),first)
 assert.equal(first.value,60)
 material.dispose()
}
// A small study has one bin but thousands of triangles per tile. A
// straight pick should skip the unrelated cells before testing triangles.
{
 const d=imageDesign(base,raster,{layout:'square',count:36,sections:true})
 const batch=mosaicPreview(),ray=new Ray(new Vector3(),new Vector3(0,0,-1))
 let tests=0
 ray.intersectTriangle=function(...args){tests++;return Ray.prototype.intersectTriangle.call(this,...args)}
 for(const doc of [d,{...d,maximum:d.maximum+12},{...d,width:d.width*1.4}]){
  const data=resolve(doc),g=batch.update(doc,data),t=data.parts[0]
  ray.origin.set(t.x,t.y,250)
  tests=0
  assert.equal(batch.hit(ray),key(t))
  assert.ok(tests<g.index.count/3/4,'Pick should reject unrelated tiles')
  // Check an underside and a grazing ray against the full mesh.
  const mesh=new Mesh(g)
  for(const dir of [new Vector3(0,0,1),new Vector3(1,.1,-.15).normalize()]){
   const origin=new Vector3(t.x,t.y,t.h*.5).addScaledVector(dir,-500)
   const cast=new Raycaster(origin,dir),hit=cast.intersectObject(mesh)[0]
   assert.ok(hit)
   const tile=data.parts.find(p=>Math.abs(p.x-hit.point.x)<=doc.width/2+.0001&&Math.abs(p.y-hit.point.y)<=doc.width/2+.0001)
   assert.equal(batch.hit(cast.ray),key(tile))
  }
  mesh.material.dispose()
 }
}
const layouts=['square','mixed','strip','weave','triangle','hex',...Object.keys(families),'voronoi','adaptive']
for(const layout of layouts){
 const d=imageDesign(base,raster,{layout,count:4,sections:true})
 const data=resolve(d),g=preview.update(d,data)
 assert.ok(g.attributes.position.array.every(Number.isFinite))
 assert.ok(g.attributes.normal.array.every(Number.isFinite))
 assert.equal(g.boundingBox.min.z,0)
 assert.ok(Math.abs(g.boundingBox.max.z-Math.max(...data.parts.map(t=>t.h)))<1e-5)
 // Shared seams have no visible walls. Both faces and outer walls must
 // survive every cell orientation, including the complementary triangles.
 const walls=new Map(),steps=data.parts[0].face.rim.length/data.parts[0].n
 const code=(x,y)=>Math.round(x*1e3)+','+Math.round(y*1e3)
 for(const t of data.parts){
  const p=t.points
  for(let i=0;i<t.n;i++){
   const [x,y]=p[i],[u,v]=p[(i+1)%t.n]
   const seam=code(t.x+(x+u)/2,t.y+(y+v)/2)
   if(walls.has(seam))walls.delete(seam)
   else walls.set(seam,[t.x+(x+u)/2,t.y+(y+v)/2])
  }
  cast.origin.set(t.x,t.y,250)
  assert.equal(preview.hit(cast),key(t),layout)
 }
 const idx=g.index.array,pos=g.attributes.position,segments=[]
 const normals=g.attributes.normal,colors=g.attributes.color,seams=new Map()
 let shared=0
 for(let v=0;v<pos.count;v++){
  if(pos.getZ(v)===0||normals.getZ(v)<=0)continue
  const xyz=code(pos.getX(v),pos.getY(v))
  const previous=seams.get(xyz)
  if(previous!==undefined){
   const n=new Vector3().fromBufferAttribute(normals,v)
   assert.ok(n.distanceTo(new Vector3().fromBufferAttribute(normals,previous))<1e-6,layout+' normal seam')
   shared++
  }else seams.set(xyz,v)
  const height=(pos.getZ(v)-d.minimum)/(d.maximum-d.minimum)
  const wanted=new Color(blend(palettes[d.palette],height))
  const actual=new Color().fromBufferAttribute(colors,v)
  assert.ok(Math.max(...wanted.toArray().map((x,i)=>Math.abs(x-actual.toArray()[i])))<.015,layout+' palette')
  assert.equal(g.attributes.tileZ.getX(v),0)
 }
 assert.ok(shared>0,layout+' shared top samples')
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2]
  if(pos.getZ(a)!==0||pos.getZ(b)!==0||pos.getZ(c)===0)continue
  // One triangle per edge has both vertices on the bottom plane.
  assert.ok(g.attributes.normal.getZ(a)<.0001)
  const top=seams.get(code(pos.getX(c),pos.getY(c)))
  for(let k=0;k<3;k++){
   assert.ok(Math.abs(colors.array[top*3+k]-colors.array[c*3+k])<.0001,layout+' outside rim')
   assert.ok(Math.abs(colors.array[b*3+k]-.64*colors.array[c*3+k])<.0001,layout+' outside gradient')
  }
  segments.push([pos.getX(a),pos.getY(a),pos.getX(b),pos.getY(b)])
 }
 assert.equal(segments.length,walls.size*steps,layout)
 for(let i=0;i<segments.length;i+=steps){
  const [x,y]=segments[i],[,,u,v]=segments[i+steps-1]
  assert.ok([...walls.values()].some(([a,b])=>Math.abs((x+u)/2-a)<.001&&Math.abs((y+v)/2-b)<.001),layout)
 }
 assert.equal(idx.length/3,data.parts.reduce((s,t)=>s+t.n+t.face.triangles.length,0)+2*walls.size*steps)
 assert.equal(preview.hit(new Ray(new Vector3(10000,10000,1),cast.direction)),undefined)
 // Compare the updated mesh to a fresh build across height, material,
 // subdivision and topology changes, including a flat photo.
 const sculpt={...d,photoMode:'sculpted',bevel_enabled:true,bevel_width:.6,bevel_height:.7}
 const raised={...sculpt,maximum:d.maximum+8}
 let prior
 for(const edited of [{...d,maximum:d.maximum+9},sculpt,raised,
   {...raised,bevel_height:.4},{...raised,bevel_width:.45},
   {...raised,bevel_enabled:false},{...raised,bevel_enabled:false,tilt:75},
   {...raised,wood:'Walnut'},
   {...raised,wood:'Maple',grain:'horizontal'},{...raised,bevel_enabled:false},
   {...d,surfaceStep:6},{...d,curvature:0},{...d,curvature:0,maximum:30},d]){
  const resolved=resolve(edited),fresh=mosaicPreview()
  const first=resolved.parts[0],unchanged=edited===raised
  const versions=unchanged?[prior.index.version,prior.attributes.color.version,prior.attributes.tileZ.version]:null
  const actual=preview.update(edited,resolved),expected=fresh.update(edited,resolved)
  assert.deepEqual(actual.index.array,expected.index.array,layout)
  for(const k in expected.attributes)assert.deepEqual(actual.attributes[k].array,expected.attributes[k].array,layout+' '+k)
  assert.deepEqual(actual.boundingBox,expected.boundingBox)
  cast.origin.set(first.x,first.y,250)
  assert.equal(preview.hit(cast),key(first))
  if(unchanged){
   assert.deepEqual([actual.index.version,actual.attributes.color.version,actual.attributes.tileZ.version],versions)
   // Independent reference for the in-place normal sum.
   expected.computeVertexNormals()
   assert.deepEqual(actual.attributes.normal.array,expected.attributes.normal.array)
  }
  prior=actual
  expected.dispose()
 }
}
const doc=imageDesign(base,raster,{layout:'hex',count:8,sections:true})
const data=resolve(doc),g=preview.update(doc,data)
// The individual preview keeps detailed backs and keys. Top normals and
// colours must nevertheless match the batched path at the same samples.
const rims=photoRims(doc,data.parts)
const tile=data.parts[0],single=previewGeometry(doc,tile.h,tile)
single.computeVertexNormals()
shadeTriangles(single,tile,doc,rims)
for(let i=0;i<tile.face.triangles.length*3;i++){
 const v=g.index.getX(i)
 const n=new Vector3().fromBufferAttribute(single.attributes.normal,i)
 assert.ok(n.distanceTo(new Vector3().fromBufferAttribute(g.attributes.normal,v))<.0001)
 const c=new Color().fromBufferAttribute(single.attributes.color,i).multiply(new Color(tile.color))
 assert.ok(c.toArray().every((x,j)=>Math.abs(x-g.attributes.color.array[v*3+j])<.015))
}
assert.equal(photoRims({...doc,curvature:80},data.parts),undefined)
assert.equal(photoRims({...doc,bevel_enabled:true,bevel_width:1,bevel_height:.5},data.parts),undefined)
assert.equal(photoRims(doc,data.parts.map(t=>({...t,height:15}))),undefined)
single.dispose()
assert.equal(preview.update(doc,data),g)
const a=preview.selected(new Set([key(data.parts[0])]))
assert.equal(a.geometry.attributes.position.count,2*data.parts[0].face.rim.length)
a.geometry.dispose();a.material.dispose()
for(const d of [{...doc,curvature:0},{...doc,tiles:doc.tiles.map((t,i)=>i?t:{...t,height:16})},
 {...doc,wood:'Walnut'},{...doc,bevel_enabled:true,bevel_width:.5,bevel_height:.8},
 {...doc,palette:'Chalk'},{...doc,sections:false,curvature:100},
 {...doc,sections:false,curvature:50},{...doc,sections:false,curvature:0}]){
 const data=resolve(d),g=preview.update(d,data)
 assert.equal(!!g.attributes.fiber,!!d.wood)
 assert.ok(g.attributes.position.array.every(Number.isFinite))
 assert.ok(g.index.array.every(n=>n<g.attributes.position.count))
 if(!d.sections||d.palette==='Chalk'){
  const t=data.parts[0],col=new Color(t.color)
  const v=d.sections?0:g.index.getX(3*((t.face?.triangles.length??t.n)+t.n)+2)
  assert.ok(col.toArray().every((x,i)=>Math.abs(x-g.attributes.color.array[v*3+i])<.0001))
 }
 for(const t of data.parts){
  cast.origin.set(t.x,t.y,250)
  assert.equal(preview.hit(cast),key(t))
 }
}
assert.ok(tileBrush(doc,'Wide draw',[{q:200,r:0}]).some(t=>t.q>200))
console.log('Batched preview, picking and shell bounds passed on all '+layouts.length+' layouts.')
