import assert from 'node:assert/strict'
import {snapshotDraft,historyFor} from './editor.js'
import {sample} from './gallery.js'
import {resolve} from './model.js'

const tiles=[{q:0,r:0,height:null}]
const paint=[[3,5,1]]
const image={pixels:'AQID',frame:[0,1,2,3]}
for(const doc of [
 {tiles,image},
 {tiles,relief:{image,paint,base:{tiles:structuredClone(tiles),paint:[],bias:60}}},
 {tiles,relief:{sites:[[0,1]],heights:[1]}}
]){
 const initial={doc,project:'test',surface:'matte'}
 let draft=structuredClone(initial)
 const history=historyFor(()=>draft,80,snapshotDraft)
 history.begin()
 draft.doc.tiles[0].height=24
 const relief=draft.doc.relief
 if(relief?.paint){
  relief.paint[0][2]=5
  relief.base.tiles[0].q=2
  relief.image.frame[0]=9
 }else if(relief)relief.sites[0][1]=4
 else draft.doc.image.frame[0]=9
 history.remember()
 const edited=structuredClone(draft)
 draft=history.move().doc
 assert.deepEqual(draft,initial)
 assert.deepEqual(history.move(true).doc,edited)
}
const base={...sample('square'),step:0,pattern:'Ripple'}
const heights=d=>resolve(d).parts.map(p=>p.h)
assert.deepEqual(heights({...base,step:Number.MIN_VALUE}),heights(base))
