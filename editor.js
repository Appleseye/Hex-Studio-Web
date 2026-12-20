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

export function historyFor(current,limit=80){
 const undo=[],redo=[]
 let before=null
 const begin=()=>{before=structuredClone(current())}
 function remember(refit=false,kind){
  if(!before)begin()
  undo.push({doc:before,refit,kind})
  before=null
  if(undo.length>limit)undo.shift()
  redo.length=0
 }
 function move(reverse=false){
  const from=reverse?redo:undo,to=reverse?undo:redo
  if(!from.length)return
  const state=from.pop()
  to.push({doc:structuredClone(current()),refit:state.refit,kind:state.kind})
  before=null
  return state
 }
 return {begin,remember,move,get editing(){return !!before},get canUndo(){return !!undo.length},
  get canRedo(){return !!redo.length},get lastEdit(){return undo.at(-1)?.kind}}
}
