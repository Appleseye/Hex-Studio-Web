import {validate} from './model.js'
import {savedDesign,storagePrefix} from './settings.js'
import {isSolid,restoreSolid} from './solid-project.js'

export const newProject=()=>crypto.getRandomValues(new Uint32Array(4)).join('-')

// Normalize old defaults, paused bevels and key order. Tile order matters for
// numbering. Preview surface belongs to the local version, never the kit.
export function snapshot({doc,project,surface}){
 if(isSolid(doc))return {project,design:structuredClone(restoreSolid(doc)),surface}
 const clean=validate(doc)
 const design=JSON.parse(JSON.stringify(savedDesign(clean)))
 return {project,design,surface}
}
// Archive entries and snapshots are plain JSON. Compare in place so one
// changed tile doesn't require sorting and serializing every map and cell.
function sameJSON(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 if(Array.isArray(a)){
  if(!Array.isArray(b)||a.length!==b.length)return false
  for(let i=0;i<a.length;i++)if(!sameJSON(a[i],b[i]))return false
  return true
 }
 if(Array.isArray(b))return false
 const keys=Object.keys(a)
 if(keys.length!==Object.keys(b).length)return false
 for(const k of keys)if(!Object.hasOwn(b,k)||!sameJSON(a[k],b[k]))return false
 return true
}
export function matchingVersion(entries,current){
 return entries.find(e=>{
  if(isSolid(current.design))return isSolid(e.design)&&sameJSON(e.design,current.design)
  if(e.surface!==current.surface||!Array.isArray(e.design?.tiles))return false
  for(const name of ['name','layout','pattern','width','minimum','maximum','palette','method','curvature']){
   if(e.design[name]!==current.design[name])return false
  }
  if(e.design.tiles.length!==current.design.tiles.length)return false
  return sameJSON(e.design,current.design)
 })
}
export function nextEntry(entries,current,recovery,time){
 const match=matchingVersion(entries,current)
 const last=entries.reduce((n,e)=>Math.max(n,e.version),0)
 return planEntry(match,last,current,recovery,time)
}
function planEntry(match,last,current,recovery,time){
 if(match&&(match.version||recovery))return {entry:match,changed:false}
 // A recovered edit only becomes numbered if the maker explicitly saves it.
 const entry={...current,time,version:recovery?0:last+1}
 if(match)entry.id=match.id
 return {entry,changed:true}
}

// A single saved photo can be several MiB. Stream older entries through
// the existing project index rather than retaining every raster in memory.
// The callback runs in the same transaction as the cursor, so a concurrent
// save cannot claim the same version number.
const newest=(a,b)=>b.time-a.time||b.id-a.id
const pageSize=6
function scan(store,project,current,listing,done){
 const request=store.index('byProject').openCursor(project,'prev')
 const entries=[]
 let latest,match
 request.onsuccess=()=>{
  const cursor=request.result
  if(!cursor){
   if(listing)entries.sort(newest)
   done({entries,latest,match})
   return
  }
  const row=cursor.value
  if(!latest||row.version>latest.version)latest={version:row.version,name:row.design?.name}
  if(current&&!match&&matchingVersion([row],current))match=row
  if(listing)entries.push({id:row.id,time:row.time,version:row.version})
  cursor.continue()
 }
}
function pageRequests(store,entries){
 return entries.slice(0,pageSize).map(({id})=>store.get(id))
}
function pageResult(requests,entries){
 return {entries:requests.map(r=>r.result).filter(Boolean),remaining:entries.slice(pageSize)}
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
 async function read(project,current){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(['entries','projects'])
   const projects=tx.objectStore('projects').getAll()
   const store=tx.objectStore('entries')
   let rows,page
   scan(store,project,current,true,summary=>{
    rows=summary
    page=pageRequests(store,rows.entries)
   })
   tx.oncomplete=()=>resolve({projects:projects.result.sort((a,b)=>b.time-a.time),
    match:rows.match,numbered:!!rows.latest?.version,...pageResult(page,rows.entries)})
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function older(entries){
  const db=await open()
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('entries')
   const page=pageRequests(tx.objectStore('entries'),entries)
   tx.oncomplete=()=>resolve(pageResult(page,entries))
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function save(current,recovery=false){
  const db=await open()
  return new Promise((resolve,reject)=>{
   // Concurrent tabs allocate the next number inside one write transaction.
   const tx=db.transaction(['entries','projects'],'readwrite')
   const rows=tx.objectStore('entries')
   let result
   scan(rows,current.project,current,false,({match,latest})=>{
    result=planEntry(match,latest?.version||0,current,recovery,Date.now())
    if(!result.changed)return
    const {entry}=result
    rows.put(entry)
    const title=recovery&&latest?.version?latest.name:entry.design.name
    tx.objectStore('projects').put({project:entry.project,name:title,time:entry.time,
     count:entry.version||latest?.version||0})
   })
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
  })
 }
 return {read,older,save}
}
