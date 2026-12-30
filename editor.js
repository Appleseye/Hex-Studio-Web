// User choices and undo history. No browser objects, rendering or file I/O.
import {lid} from './fabrication.js'
import {buildFields} from './settings.js'

export function presetWithBuild(preset,current){
 const next={...preset,step:0}
 for(const field of buildFields)if(current[field]!==undefined)next[field]=current[field]
 return next
}

// A miter or inset has no outside bevel. Remember the preference independently
// of the effective flag that geometry, export and legacy files understand.
export function applyJointChoice(d){
 if(lid(d)!=='overlay'){
  if(d.bevel_enabled)d.bevelPaused=true
  d.bevel_enabled=false
 }else if(d.bevelPaused){
  d.bevel_enabled=true
  delete d.bevelPaused
 }
 return d
}

// A validated design has scalar tile fields and immutable encoded pixel
// strings. Copy the editable records without serializing the same pixels
// into every undo step. Keep the fallback for other history consumers.
function copyImage(image){
 return {...image,frame:image.frame.slice()}
}
const copyTiles=tiles=>tiles.map(tile=>({...tile}))
export function snapshotDraft({doc,...context}){
 const {tiles,image,relief,...settings}=doc
 const copy=structuredClone({doc:settings,...context})
 copy.doc.tiles=copyTiles(tiles)
 if(image)copy.doc.image=copyImage(image)
 if(relief){
  const {image,base,...fields}=relief
  const next=copy.doc.relief=structuredClone(fields)
  if(image)next.image=copyImage(image)
  if(base)next.base={bias:base.bias,paint:structuredClone(base.paint),tiles:copyTiles(base.tiles)}
 }
 return copy
}

export function historyFor(current,limit=80,snapshot=structuredClone){
 const undo=[],redo=[]
 let before=null
 const begin=()=>{before=snapshot(current())}
 function remember(refit=false,kind){
  if(!before)begin()
  undo.push({doc:before,refit,kind})
  before=null
  // Keep large image histories bounded while retaining the most recent edits.
  let cells=0
  for(let i=undo.length-1;i>=0;i--){
   const doc=undo[i].doc?.doc
   cells+=(doc?.tiles?.length||0)+(doc?.omitted?.length||0)
   if(cells>400000||undo.length-i>limit){undo.splice(0,i+1);break}
  }
  redo.length=0
 }
 function move(reverse=false){
  const from=reverse?redo:undo,to=reverse?undo:redo
  if(!from.length)return
  const state=from.pop()
  to.push({doc:snapshot(current()),refit:state.refit,kind:state.kind})
  before=null
  return state
 }
 return {begin,remember,move,get editing(){return !!before},get canUndo(){return !!undo.length},
  get canRedo(){return !!redo.length},get lastEdit(){return undo.at(-1)?.kind}}
}
