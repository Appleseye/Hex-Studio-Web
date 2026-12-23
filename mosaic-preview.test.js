import assert from 'node:assert/strict'
import {Ray,Vector3} from 'three'
import {gallery} from './gallery.js'
import {resolve,key} from './model.js'
import {families} from './periodic.js'
import {imageDesign} from './image-design.js'
import {encodePixels} from './heightmap.js'
import {tileBrush} from './grid.js'
import {mosaicPreview} from './mosaic-preview.js'

const raster={w:18,h:18,pixels:encodePixels(Uint8Array.from({length:324},(_,i)=>i%211))}
const preview=mosaicPreview(),cast=new Ray(new Vector3(),new Vector3(0,0,-1))
const base={...gallery()[0],method:'print'}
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
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2]
  if(pos.getZ(a)!==0||pos.getZ(b)!==0||pos.getZ(c)===0)continue
  // One triangle per edge has both vertices on the bottom plane.
  assert.ok(g.attributes.normal.getZ(a)<.0001)
  segments.push([pos.getX(a),pos.getY(a),pos.getX(b),pos.getY(b)])
 }
 assert.equal(segments.length,walls.size*steps,layout)
 for(let i=0;i<segments.length;i+=steps){
  const [x,y]=segments[i],[,,u,v]=segments[i+steps-1]
  assert.ok([...walls.values()].some(([a,b])=>Math.abs((x+u)/2-a)<.001&&Math.abs((y+v)/2-b)<.001),layout)
 }
 assert.equal(idx.length/3,data.parts.reduce((s,t)=>s+t.n+t.face.triangles.length,0)+2*walls.size*steps)
 assert.equal(preview.hit(new Ray(new Vector3(10000,10000,1),cast.direction)),undefined)
}
const doc=imageDesign(base,raster,{layout:'hex',count:8,sections:true})
const data=resolve(doc),g=preview.update(doc,data)
assert.equal(preview.update(doc,data),g)
const a=preview.selected(new Set([key(data.parts[0])]))
assert.equal(a.geometry.attributes.position.count,2*data.parts[0].face.rim.length)
a.geometry.dispose();a.material.dispose()
for(const d of [{...doc,curvature:0},{...doc,tiles:doc.tiles.map((t,i)=>i?t:{...t,height:16})},
 {...doc,wood:'Walnut'},{...doc,bevel_enabled:true,bevel_width:.5,bevel_height:.8},
 {...doc,sections:false,curvature:50},{...doc,sections:false,curvature:0}]){
 const data=resolve(d),g=preview.update(d,data)
 assert.equal(!!g.attributes.fiber,!!d.wood)
 assert.ok(g.attributes.position.array.every(Number.isFinite))
 assert.ok(g.index.array.every(n=>n<g.attributes.position.count))
 for(const t of data.parts){
  cast.origin.set(t.x,t.y,250)
  assert.equal(preview.hit(cast),key(t))
 }
}
assert.ok(tileBrush(doc,'Wide draw',[{q:200,r:0}]).some(t=>t.q>200))
console.log('Batched preview, picking and shell bounds passed on all '+layouts.length+' layouts.')
