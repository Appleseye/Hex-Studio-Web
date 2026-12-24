import {inRange,tileLimit,sectionLimit} from './free-field.js'

export {sectionLimit}
export const isSection=d=>!!d.sections&&d.method!=='panel'&&d.method!=='cnc'&&d.pattern==='Image'
// Presentation edits don't alter print placement. Section reviews compute
// both backing estimates together, so the selected one needn't invalidate it.
export const printSignature=d=>JSON.stringify({...d,name:undefined,palette:undefined,wood:undefined,
 stain:undefined,strength:undefined,sheen:undefined,lightRig:undefined,heavyBacking:d.sections?undefined:d.heavyBacking})
export const tileBudget=d=>isSection(d)?sectionLimit:tileLimit
export const sectionAddress=(t,field,layout)=>field||layout==='voronoi'?inRange(t,field):Math.abs(t.q)<=4096&&Math.abs(t.r)<=4096
