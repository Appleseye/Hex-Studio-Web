import * as T from 'three'
import {roll} from './belt.js'

// Repeated walls and shoes share their geometry and edges until the
// setup changes. The tilt slider moves the existing rigid assemblies.
export function jigScene(root){
 const edges=new Map(),materials=new Map(),rockers=[]
 let pen
 function mesh(geo,color,outlined=true){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.63,metalness:.04,side:T.DoubleSide}))
  const obj=new T.Mesh(geo,materials.get(color))
  if(outlined){
   if(!edges.has(geo))edges.set(geo,new T.EdgesGeometry(geo,32))
   pen??=new T.LineBasicMaterial({color:0x31232a,transparent:true,opacity:.58})
   obj.add(new T.LineSegments(edges.get(geo),pen))
  }
  root.add(obj)
  return obj
 }
 function rocker(cradle,wall,bearing,radius){
  const group=new T.Group()
  group.rotation.order='ZYX'
  group.rotation.z=bearing
  group.add(cradle,wall)
  root.add(group)
  rockers.push({group,radius})
 }
 function tilt(spec,degrees){
  const {a,x,z}=roll(spec,degrees)
  for(const {group,radius} of rockers){
   const b=group.rotation.z
   group.rotation.y=a
   group.position.set((radius+x)*Math.cos(b),(radius+x)*Math.sin(b),z)
  }
 }
 function clear(){
  const resources=new Set()
  root.traverse(o=>{
   if(o.geometry)resources.add(o.geometry)
   if(o.material)resources.add(o.material)
  })
  for(const item of resources)item.dispose()
  root.clear()
  edges.clear();materials.clear();pen=null;rockers.length=0
 }
 return {mesh,rocker,tilt,clear}
}
