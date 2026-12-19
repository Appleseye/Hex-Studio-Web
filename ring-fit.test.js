import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {validate,resolve} from './model.js'
import {inspectDesign} from './checks.js'
import {partsList} from './parts.js'
import {gallery} from './gallery.js'
import {patternsFor} from './templates.js'
import {shopPlan} from './aids.js'
import {binary,kernel} from './cad.js'
import {sheetPlan} from './sheets.js'
import {makeRingFit} from './ring-fit.js'
import {showRingFit} from './ring-stage.js'
import {beltRidges} from './belt.js'

const build=await kernel()
const walnut=JSON.parse(readFileSync(new URL('./site/Walnut-trio.hex.json',import.meta.url)))
const close=(a,b,e=.001)=>assert.ok(Math.abs(a-b)<e,a+' differs from '+b)

function setup(doc,inch=false){
 const input=validate(doc),data=resolve(input)
 const {fit:d,issues}=inspectDesign(input,data)
 assert.deepEqual(issues,[])
 const plan=sheetPlan(d,data)
 const {list}=shopPlan({...d,inch},data,patternsFor(d,data,inch),plan)
 const rings=partsList(d,data).tiles.map(group=>makeRingFit(build,d,group,inch,list))
 return {rings,list}
}

function checkFit(ring,list){
 const j=list.find(j=>j.id===ring.id)
 assert.deepEqual(binary(build.aid(j)),ring.file)
 assert.equal(ring.poses.length,j.count)
 for(const z of ring.levels)for(const [lo,hi] of beltRidges(j.centers,j.height)){
  assert.ok(z+ring.width/2<lo-j.belt.lip||z-ring.width/2>hi+j.belt.lip)
 }
 const n=j.count,theta=Math.PI/n
 for(const open of [false,true]){
  const group=new T.Group(),resources=[]
  showRingFit(group,ring,m=>(resources.push(m),m),open)
  assert.equal(group.children.length,n+(open?0:ring.levels.length))
  group.updateMatrixWorld()
  for(const [i,shoe] of group.children.slice(0,n).entries()){
   const {x,y,angle}=ring.poses[i],pos=shoe.geometry.attributes.position
   // Signed distances from the planes of both adjacent walls. At least
   // one must stay outside at every vertex, even on a square or triangle.
   const wallDistances=[-1,1].map(sign=>{
    const outward=new T.Vector3(Math.cos(angle+theta*sign),Math.sin(angle+theta*sign),0)
    const tangent=new T.Vector3(-outward.y*sign,outward.x*sign,0)
    let contact=0
    for(let k=0;k<pos.count;k++){
     const p=new T.Vector3().fromBufferAttribute(pos,k).applyMatrix4(shoe.matrixWorld)
     p.x-=x;p.y-=y
     const gap=p.dot(outward)
     if(Math.abs(gap)<.001&&p.dot(tangent)>8)contact++
     assert.ok(Math.hypot(p.x,p.y)>7.99)
     const adjacent=new T.Vector3(Math.cos(angle-theta*sign),Math.sin(angle-theta*sign),0)
     assert.ok(Math.max(gap,p.dot(adjacent))>=(open?ring.release*Math.cos(theta):0)-.001)
    }
    return contact
   })
   assert.ok(wallDistances.every(a=>open?a===0:a>0))
  }
  for(const [i,loop] of group.children.slice(n).entries()){
   const b=new T.Box3().setFromObject(loop)
   close(b.max.z-b.min.z,ring.width)
   close((b.min.z+b.max.z)/2,ring.levels[i])
   // One millimeter of web across all flats plus the curved crowns.
   const pos=loop.geometry.attributes.position
   const point=i=>new T.Vector3().fromBufferAttribute(pos,i)
   let volume=0
   for(let k=0;k<pos.count;k+=3)volume+=point(k).dot(point(k+1).cross(point(k+2)))/6
   close(volume/ring.width,n*j.edge+Math.PI*(2*ring.radius+1),.15)
  }
  resources.forEach(o=>o.dispose())
 }
}
const {rings,list}=setup(walnut,true)
assert.deepEqual(rings.map(b=>b.grooves),[[1,2],[1,3],[1,4]])
assert.equal(new Set(rings.map(b=>b.id)).size,1)
for(const ring of rings){
 assert.match(ring.step.detail,/3\/8 in/)
 checkFit(ring,list)
}
const simple={...walnut,tiles:[{q:0,r:0}],thickness:6.35,width:130,minimum:30,maximum:30}
const short=setup(simple)
assert.deepEqual(short.rings[0].grooves,[1])
assert.match(short.rings[0].step.detail,/10 mm/)
checkFit(short.rings[0],short.list)
for(const height of [18,152])assert.deepEqual(setup({...simple,minimum:height,maximum:height,bed_z:100}).rings,[null])
const kinds=new Set()
for(const layout of ['triangle','square','grand','mixed','voronoi']){
 const d={...gallery(layout)[0],width:186,minimum:49,maximum:86,method:'panel',plate:false,lid:'miter',join:'auto',
  sheetMode:'saw',thickness:6.35,bed_x:240,bed_y:240,...(layout==='voronoi'?{width:320,seed:1,irregularity:45}:{})}
 const batch=setup(d)
 if(layout==='voronoi')assert.ok(batch.rings.every(r=>!r))
 for(const r of batch.rings){
  if(!r||kinds.has(r.poses.length))continue
  checkFit(r,batch.list)
  kinds.add(r.poses.length)
 }
}
assert.deepEqual([...kinds].sort((a,b)=>a-b),[3,4,6,8,12])
console.log('Printed corner shoes passed for five polygons, groove selection, webbing geometry, release and unsupported jobs.')
