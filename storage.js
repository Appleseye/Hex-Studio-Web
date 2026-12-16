import {restoreDesign,validate} from './model.js'
import {isCNC} from './cam.js'

import {savedDesign,storagePrefix} from './settings.js'
const storage=storagePrefix+'design:v6'
const draftKey=id=>storage+':layout:'+id
export async function readDesign(file){
 if(file.size>1048576)throw Error('File too large')
 return restoreDesign(JSON.parse(await file.text()))
}
export function designStorage(getStorage=()=>globalThis.localStorage){
 const drafts=new Map(),revisions=new Map()
 let restored=false,lastSaved
 function load(initial){
  try{
   const store=getStorage(),saved=store.getItem(storage)??store.getItem(storagePrefix+'design:v1')
   if(saved){
    const doc=restoreDesign(JSON.parse(saved))
    restored=true
    return doc
   }
  }catch{} // Never overwrite a broken draft during startup.
  return initial
 }
 function save(d,rev,force=false){
  if(!force&&rev===1&&restored&&lastSaved===undefined)return
  const value=JSON.stringify(savedDesign(d))
  if(value===lastSaved)return
  try{
   const store=getStorage()
   if(!force&&rev===1&&store.getItem(storage)&&!restored)return 'Could not restore the previous design'
   store.setItem(storage,value)
   lastSaved=value
  }catch{return 'Storage unavailable · Save a copy'}
 }
 function keepLayout(d){
  const id=d.layout||'hex'
  drafts.set(id,structuredClone(d))
  try{getStorage().setItem(draftKey(id),JSON.stringify(savedDesign(d)))}
  catch{return 'Other layouts will only last until reload. Save a copy.'}
 }
 function previousLayout(id){
  if(drafts.has(id))return drafts.get(id)
  const value=getStorage().getItem(draftKey(id))
  if(value){
   const doc=restoreDesign(JSON.parse(value))
   if((doc.layout||'hex')===id)return doc
  }
 }
 function revision(d,filename,{inch,references,aids}){
  const method=d.method||'print'
  const name=filename+(method==='print'?'':method==='cnc'&&!isCNC(d)?'-solid':'-'+method),key=storagePrefix+'export:'+name.toLowerCase()
  const snapshot=(d.method==='panel'?(d.sheetMode==='cnc'?'kit-24/':'kit-25/'):'kit-10/')+JSON.stringify(validate(d))+(inch?'in':'mm')+(references?'/refs':'')+(d.method==='panel'&&aids?'/aids':'')
  let last=revisions.get(key)
  try{const saved=JSON.parse(getStorage().getItem(key));if(saved?.version>(last?.version||0))last=saved}catch{}
  const version=last?.snapshot===snapshot?last.version:(last?.version||0)+1
  return {key,record:{snapshot,version},file:name+'-v'+String(version).padStart(3,'0')+'.zip'}
 }
 function complete({key,record}){
  revisions.set(key,record)
  try{getStorage().setItem(key,JSON.stringify(record))}catch{}
 }
 return {load,save,keepLayout,previousLayout,revision,complete}
}
