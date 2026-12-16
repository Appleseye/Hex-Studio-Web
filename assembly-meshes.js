import {construction} from './process.js'
import {forKey} from './fabrication.js'

// Generate assembled coordinates only on demand. Never transfer cached buffers.
// One key mesh per profile can be reused for every occurrence of that profile.
export function assemblyMeshes(build,d,job,layout){
 const {list}=job,panel=list.method==='panel'
 const {frames,sources}=construction(d,job,layout)
 const objects=[],transfer=[]
 const add=(id,mesh,group)=>{
  const {triVerts,vertProperties}=mesh
  objects.push({id,group,triVerts,vertProperties})
  transfer.push(triVerts.buffer,vertProperties.buffer)
 }
 for(const group of list.tiles){
  const pieces=panel?[]:null
  const body=build(d,group.t,pieces,false,group)
  if(!panel)add(group.items[0].id,body,group.t.i)
  else{
   const names=new Map(group.items.map(p=>[p.localName,p.id]))
   for(const {name,mesh} of pieces)add(names.get(name),mesh,group.t.i)
  }
 }
 const variants=new Set()
 for(const p of list.keys)if(!variants.has(p.variant)){
  variants.add(p.variant)
  add(p.variant,build(forKey(d,p.seam.flat)),null)
 }
 const keys=list.keys.map(({id,variant,seam:{x,y,a}})=>({id,variant,x,y,a}))
 for(const item of objects)if(!item.id)throw Error('Unidentified assembly component')
 return {payload:{objects,keys,frames,sources},transfer}
}
