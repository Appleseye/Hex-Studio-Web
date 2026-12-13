import assert from 'node:assert/strict'
import * as T from 'three'
import {previewGeometry} from './scene.js'
import {assembly} from './drawings.js'
import {resolve} from './model.js'

// Use Studio's geometry, camera and picking, independently of SVG depth sorting.
// A simplified assembly shows straight edges, so disable only the small bevel.
export function checkProjection(doc,step=14,build){
 const d={...doc,bevel_enabled:false}
 const {parts,edges}=resolve(d)
 const svg=assembly(d,parts,edges.length)
 const faces=[]
 for(const [,id,group] of svg.matchAll(/<g data-tile="(\d+)">(.+?)<\/g>/g)){
  for(const [,coords] of group.matchAll(/<polygon points="([^"]+)"/g)){
   faces.push({id:+id,p:coords.split(' ').map(s=>s.split(',').map(Number))})
  }
 }
 faces.reverse()
 const camera=new T.OrthographicCamera(-1,1,1,-1,1,100000)
 camera.up.set(0,0,1)
 camera.position.set(20000,-20000,20000)
 camera.lookAt(0,0,0);camera.updateMatrixWorld()
 const box=new T.Box3()
 const objects=parts.map(t=>{
  let g
  if(build){
   const m=build(d,t)
   g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(m.vertProperties,3))
   g.setIndex(new T.BufferAttribute(m.triVerts,1))
  }else g=previewGeometry(d,t.h,t)
  const obj=new T.Mesh(g)
  obj.position.set(t.x,t.y,0);obj.updateMatrixWorld()
  obj.userData.id=t.i+1
  for(const [x,y] of t.points)for(const z of [0,t.h]){
   box.expandByPoint(new T.Vector3(x+t.x,y+t.y,z).applyMatrix4(camera.matrixWorldInverse))
  }
  return obj
 })
 const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 const scale=Math.min(413/size.x,326/size.y)
 const ray=new T.Raycaster()
 let count=0
 for(let y=128.31;y<454;y+=step)for(let x=539.74;x<953;x+=step){
  let id=0,ambiguous=false
  for(const f of faces){
   let lo=Infinity,hi=-Infinity
   f.p.forEach(([a,b],i)=>{
    const [c,d]=f.p[(i+1)%f.p.length]
    const len=Math.hypot(c-a,d-b)
    if(!len)return
    const dist=((c-a)*(y-b)-(d-b)*(x-a))/len
    lo=Math.min(lo,dist);hi=Math.max(hi,dist)
   })
   if(lo>=-.02||hi<=.02){
    // SVG coordinates are rounded to 0.01 page units.
    ambiguous=lo<.02&&hi>-.02
    id=f.id;break
   }
  }
  if(ambiguous)continue
  ray.setFromCamera({x:center.x+(x-746)/scale,y:center.y-(y-291)/scale},camera)
  const hit=ray.intersectObjects(objects,false)[0]?.object.userData.id||0
  assert.equal(id,hit,doc.name+' at '+x+','+y+' SVG '+id+' vs Studio '+hit)
  count++
 }
 for(const obj of objects){obj.geometry.dispose();obj.material.dispose()}
 return count
}
