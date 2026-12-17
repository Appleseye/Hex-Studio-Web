import {keyDepth,keyScale} from './joints.js'

// Nominal axis travel, not table size. https://nextwavecnc.com/shark-cnc-comparison/
export const machines={
 sd110:['Shark SD110',304.8,330.2,76.2],
 sd120:['Shark SD120 / Plus',304.8,609.6,101.6]
}
export const machineName=d=>machines[d.cncProfile]?.[0]||(d.cncProfile==='custom'?'Custom travel':'No machine selected')
export function cncSpace(d){
 if(d.cncProfile==='custom')return [d.cncX,d.cncY,d.cncZ]
 return machines[d.cncProfile]?.slice(1)
}
export function cncCheck(d,data,plan){
 const space=cncSpace(d)
 if(!space)return {}
 const [X,Y,Z]=space
 if(d.method==='panel'&&plan?.cnc){
  const thick=plan.stockBlanks.find(p=>p.stock>Z+1e-6)
  if(thick)return {error:thick.id+' stock exceeds CNC Z travel. Choose thinner stock or review the machine.'}
  const axes=[plan.neededLength>X+1e-7?'X':'',plan.neededWidth>Y+1e-7?'Y':''].filter(Boolean)
  if(axes.length)return {error:'Blanks with cutter margins exceed CNC '+axes.join(' and ')+' travel. Reduce part size or review the machine.'}
 }
 if(d.method!=='cnc'||d.solidMode==='manual')return {}
 const fits=(w,h)=>w<=X+1e-6&&h<=Y+1e-6
 const span=(t,i)=>{const a=t.points.map(p=>p[i]);return Math.max(...a)-Math.min(...a)}
 const turn=[]
 for(const t of data.parts){
  const w=span(t,0),h=span(t,1)
  if(t.h>Z+1e-6)return {error:'Tile '+(t.i+1)+' exceeds CNC Z travel. Reduce its height or review the machine.'}
  if(fits(w,h))continue
  if(!fits(h,w))return {error:'Tile '+(t.i+1)+' exceeds CNC XY travel in both orientations. Reduce its size or review the machine.'}
  turn.push('T'+(t.i+1))
 }
 const k=keyScale(d)
 if(data.edges.length){
  if(keyDepth(d)>Z+1e-6||!(fits(16*k,8.13*k)||fits(8.13*k,16*k)))return {error:'The key exceeds the CNC envelope.'}
  if(!fits(16*k,8.13*k))turn.push('key')
 }
 if(!turn.length)return {}
 const ids=turn.length>6?turn.length+' parts':turn.join(', ')
 return {turn:'Rotate '+ids+' by 90° in CAM to fit XY travel. Models retain their original orientation.'}
}
export const cncIssue=(d,data,plan)=>cncCheck(d,data,plan).error
