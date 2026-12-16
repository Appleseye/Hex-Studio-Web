import {keyDepth,keyScale} from './joints.js'

// Nominal axis travel, not table size. https://nextwavecnc.com/shark-cnc-comparison/
export const machines={
 sd110:['Shark SD110',304.8,330.2,76.2],
 sd120:['Shark SD120 / Plus',304.8,609.6,101.6]
}
export function cncSpace(d){
 if(d.cncProfile==='custom')return [d.cncX,d.cncY,d.cncZ]
 return machines[d.cncProfile]?.slice(1)
}
export function cncIssue(d,data,plan){
 const space=cncSpace(d)
 if(!space)return
 const [X,Y,Z]=space
 if(d.method==='panel'&&plan?.cnc){
  const thick=plan.stockBlanks.find(p=>p.stock>Z+1e-6)
  if(thick)return thick.id+' stock exceeds CNC Z. Choose thinner stock or review the machine.'
  if(plan.neededLength>X+1e-6||plan.neededWidth>Y+1e-6)
   return 'A blank plus cutter margins exceeds CNC travel. Reduce part size or review the machine.'
 }
 if(d.method!=='cnc'||d.solidMode==='manual')return
 const fits=(w,h)=>w<=X+1e-6&&h<=Y+1e-6
 const span=(t,i)=>{const a=t.points.map(p=>p[i]);return Math.max(...a)-Math.min(...a)}
 for(const t of data.parts){
  const w=span(t,0),h=span(t,1)
  if(t.h>Z+1e-6||!(fits(w,h)||fits(h,w)))return 'Tile '+(t.i+1)+' exceeds the CNC envelope. Reduce its size or review the machine.'
 }
 const k=keyScale(d)
 if(data.edges.length&&(keyDepth(d)>Z+1e-6||!(fits(16*k,8.13*k)||fits(8.13*k,16*k))))return 'The key exceeds the CNC envelope.'
}
