import {validate} from './model.js'
import {savedDesign,storagePrefix} from './settings.js'

export const newProject=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')

// Normalize old defaults, paused bevels and key order. Tile order matters for
// numbering. Preview surface belongs to the local version, never the kit.
export function snapshot({doc,project,surface}){
 const clean=validate(doc)
 const design=JSON.parse(JSON.stringify(savedDesign(clean)))
 return {project,design,surface}
}
function sorted(_key,v){
 if(v&&typeof v==='object'&&!Array.isArray(v))
  return Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]]))
 return v
}
export const signature=({design,surface})=>JSON.stringify([design,surface],sorted)
export function matchingVersion(entries,current){
 let key
 // Avoid sorting tens of thousands of tile records just to rule out an
 // obviously different version. Preserve exact equality for candidates.
 return entries.find(e=>{
  if(e.surface!==current.surface)return false
  for(const name of ['name','layout','pattern','width','minimum','maximum','palette','method','curvature']){
   if(e.design[name]!==current.design[name])return false
  }
  if(e.design.tiles.length!==current.design.tiles.length)return false
  return signature(e)===(key??=signature(current))
 })
}
export function nextEntry(entries,current,recovery,time){
 const match=matchingVersion(entries,current)
 if(match&&(match.version||recovery))return {entry:match,changed:false}
 const last=entries.reduce((n,e)=>Math.max(n,e.version),0)
 // A recovered edit only becomes numbered if the maker explicitly saves it.
 const entry={...current,time,version:recovery?0:last+1}
 if(match)entry.id=match.id
 return {entry,changed:true}
}

// Keep the small project index separate. Viewing the current design never
// requires reading the full geometry of every other saved sculpture.
export function versionArchive(){
 let connection
 function open(){
  if(connection)return connection
  connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open(storagePrefix+'versions',1)
   req.onupgradeneeded=()=>{
    const db=req.result
    db.createObjectStore('projects',{keyPath:'project'})
    const entries=db.createObjectStore('entries',{keyPath:'id',autoIncrement:true})
    entries.createIndex('byProject','project')
   }
   req.onerror=()=>reject(req.error)
   req.onblocked=()=>{
    req.onsuccess=()=>req.result.close()
    reject(new Error('Storage busy'))
   }
   req.onsuccess=()=>{
    const db=req.result
    db.onversionchange=()=>{db.close();connection=null}
    db.onclose=()=>{connection=null}
    resolve(db)
   }
  }).catch(error=>{connection=null;throw error})
  return connection
 }
 async function read(project){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(['entries','projects'])
   const projects=tx.objectStore('projects').getAll()
   const rows=tx.objectStore('entries').index('byProject').getAll(project)
   tx.oncomplete=()=>resolve({projects:projects.result.sort((a,b)=>b.time-a.time),
    entries:rows.result.sort((a,b)=>b.time-a.time||b.id-a.id)})
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function save(current,recovery=false){
  const db=await open()
  return new Promise((resolve,reject)=>{
   // Concurrent tabs allocate the next number inside one write transaction.
   const tx=db.transaction(['entries','projects'],'readwrite')
   const rows=tx.objectStore('entries')
   const read=rows.index('byProject').getAll(current.project)
   let result
   read.onsuccess=()=>{
    result=nextEntry(read.result,current,recovery,Date.now())
    if(!result.changed)return
    const {entry}=result
    rows.put(entry)
    const latest=read.result.reduce((a,b)=>!a||b.version>a.version?b:a,null)
    const title=recovery&&latest?.version?latest.design.name:entry.design.name
    tx.objectStore('projects').put({project:entry.project,name:title,time:entry.time,
     count:entry.version||latest?.version||0})
   }
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
  })
 }
 return {read,save}
}
