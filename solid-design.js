import {defaultQuill,newSolid} from './solid-project.js'
import {example} from './solid-form.js'
import {snapDocument,snapGap,snapSize} from './solid-snap.js'

// A Quills kit and a flat, 30-panel shell use the same underlying solid.
// Keep them distinct, including when opening the original Quills study.
export const quillKind='rhombic-triacontahedron'
export function quillDesign(d){
 return d.kind===quillKind&&d.method==='print'&&
  (!!d.quill||d.rise>0&&d.pattern==='belt'&&d.foot===.93)
}
export function isQuills(d){
 return quillDesign(d)&&d.size>=snapSize.min&&d.size<=snapSize.max&&d.thickness>=2.4&&d.thickness<=5
}
export function studioExample(id,bed,inch){
 if(id==='quills')return {...newSolid(quillKind,bed,inch),name:'Quills',palette:'maple',gap:snapGap,quill:{...defaultQuill}}
 return flatDesign(example(id,bed,inch))
}
// Never overwrite saved relief settings just because they are hidden.
// Use this projection for both the visible shell and its manufacturing plan.
export function flatDesign(d){
 return d.rise||Object.keys(d.heights).length?{...d,rise:0,heights:{}}:d
}
export function displayDesign(d){
 return isQuills(d)?snapDocument(d):flatDesign(d)
}
export function editableDesign(d){
 if(!isQuills(d))return d
 return {...d,gap:snapGap,quill:d.quill||{...defaultQuill}}
}
