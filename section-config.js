import {inRange,tileLimit,sectionLimit} from './free-field.js'

export {sectionLimit}
export const isSection=d=>!!d.sections&&d.method!=='panel'&&d.method!=='cnc'&&d.pattern==='Image'
export const tileBudget=d=>isSection(d)?sectionLimit:tileLimit
export const sectionAddress=(t,field,layout)=>field||layout==='voronoi'?inRange(t,field):Math.abs(t.q)<=4096&&Math.abs(t.r)<=4096
