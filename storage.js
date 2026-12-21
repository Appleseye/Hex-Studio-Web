import {restoreDesign,validate} from './model.js'
import {isCNC} from './cam.js'

import {designLimitMiB,layoutId,savedDesign,storagePrefix} from './settings.js'
const storage=storagePrefix+'design:v6'
const draftKey=id=>storage+':layout:'+id
// Local editor state belongs alongside the draft, outside portable design JSON.
// Previous releases stored just the design. Accept those drafts unchanged.
function unpack(value){
 const item=JSON.parse(value)
 if(!item?.design)return {doc:restoreDesign(item)}
 const {design,project,surface}=item
 return {doc:restoreDesign(design),project:typeof project==='string'&&project||undefined,surface}
}
const pack=(d,context)=>JSON.stringify(context?{...context,design:savedDesign(d)}:savedDesign(d))
export async function readDesign(file){
 if(file.size>designLimitMiB*1024*1024)throw Error('File too large')
 return restoreDesign(JSON.parse(await file.text()))
}
export function designStorage(getStorage=()=>globalThis.localStorage){
 const drafts=new Map(),revisions=new Map()
 let restored=false,lastSaved,context
 function load(initial){
  try{
   const store=getStorage(),saved=store.getItem(storage)??store.getItem(storagePrefix+'design:v1')
   if(saved){
    const {doc,project,surface}=unpack(saved)
    context={project,surface}
    restored=true
    return doc
   }
  }catch{} // Never overwrite a broken draft during startup.
  return initial
 }
 function save(d,rev,force=false,meta){
  if(!force&&rev===1&&restored&&lastSaved===undefined)return
  const value=pack(d,meta)
  if(value===lastSaved)return
  try{
   const store=getStorage()
   if(!force&&rev===1&&store.getItem(storage)&&!restored)return 'Could not restore the previous design'
   store.setItem(storage,value)
   lastSaved=value
  }catch{return 'Storage unavailable · Save a copy'}
 }
 function keepLayout(d,meta){
  const id=layoutId(d)
  drafts.set(id,{doc:structuredClone(d),...meta})
  try{
   const store=getStorage()
   // Review 08 used one draft slot for both kinds of Voronoi.
   if(id==='voronoi'&&!store.getItem(draftKey('adaptive'))){
    const old=store.getItem(draftKey(id))
    let legacy
    try{if(old)legacy=unpack(old)}catch{}
    if(legacy?.doc.relief)store.setItem(draftKey('adaptive'),old)
   }
   store.setItem(draftKey(id),pack(d,meta))
  }
  catch{return 'Other layouts will only last until reload. Save a copy.'}
 }
 function previousLayout(id){
  if(drafts.has(id))return drafts.get(id)
  const store=getStorage()
  const value=store.getItem(draftKey(id))??(id==='adaptive'&&store.getItem(draftKey('voronoi')))
  if(value){
   const state=unpack(value)
   if(layoutId(state.doc)===id)return state
  }
 }
 function revision(d,filename,{inch,references,aids}){
  const method=d.method||'print'
  const name=filename+(method==='print'?'':method==='cnc'&&!isCNC(d)?'-solid':'-'+method),key=storagePrefix+'export:'+name.toLowerCase()
  const snapshot=(d.method==='panel'?(d.sheetMode==='cnc'?'kit-26/':'kit-27/'):'kit-11/')+JSON.stringify(validate(d))+(inch?'in':'mm')+(references?'/refs':'')+(d.method==='panel'&&aids?'/aids':'')
  let last=revisions.get(key)
  try{const saved=JSON.parse(getStorage().getItem(key));if(saved?.version>(last?.version||0))last=saved}catch{}
  const version=last?.snapshot===snapshot?last.version:(last?.version||0)+1
  return {key,record:{snapshot,version},file:name+'-v'+String(version).padStart(3,'0')+'.zip'}
 }
 function complete({key,record}){
  revisions.set(key,record)
  try{getStorage().setItem(key,JSON.stringify(record))}catch{}
 }
 return {load,save,keepLayout,previousLayout,revision,complete,get context(){return context}}
}
