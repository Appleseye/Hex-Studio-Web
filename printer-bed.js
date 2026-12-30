// All distances in mm. The profile's centered rectangle already excludes
// fixed machine restrictions. The adjustable allowance applies on each edge.
export const defaultMargin=6
export function printBed(d){
 const margin=d.bedMargin??defaultMargin
 const [x,y]=d.printer?.area??[d.bed_x,d.bed_y]
 return {x:x-2*margin,y:y-2*margin,z:d.bed_z,margin}
}

export function validIdentity(p){
 return typeof p?.id==='string'&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(p.id)&&
  typeof p.name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._+()/,-]{0,79}$/.test(p.name)&&
  typeof p.version==='string'&&/^[a-f0-9]{16}$/.test(p.version)
}
export function validBed(d){
 const p=d.printer,m=d.bedMargin
 if(m!==undefined&&(!Number.isFinite(m)||m<0||m>25))return false
 return p===undefined||validIdentity(p)&&Object.keys(p).length===7&&
  p.x===d.bed_x&&p.y===d.bed_y&&p.z===d.bed_z&&
  Array.isArray(p.area)&&p.area.length===2&&p.area.every((v,i)=>Number.isFinite(v)&&v>=60&&v<=(i?p.y:p.x))
}
