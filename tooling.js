import {isCNC,slopePlan} from './engraving.js'
import {machines,machineName} from './cnc-space.js'
import {fork,openBack,straight,uKey} from './fabrication.js'
import {keyDepth,keyRadius,keyScale} from './joints.js'
import {stockSize} from './units.js'

// Diameters in mm. A starting set for CAM, independent of the machine's
// collet and the shop's tool library. Never feed these choices back into CAD.
const imperial=[1,2,3,4,6,8,10,12,16,20,24,32].map(n=>25.4*n/64)
const metric=[.5,.8,1,1.5,2,2.5,3,4,5,6,8,10,12]
const maxOf=(items,f)=>items.reduce((m,p)=>Math.max(m,f(p)),0)


// Both callers supply the resolved design (including the actual key and
// fitted slots) and, for panels, the very same nest used by the STEP writer.
export function tooling(d,{parts,edges},plan,inch){
 if(!isCNC(d)||!parts.length)return null
 const panel=d.method==='panel',joined=edges.length>0
 const shark=Object.hasOwn(machines,d.cncProfile)
 const stock=panel?'Wood':d.material||'Aluminum'
 const sizes=inch?imperial:metric,dim=v=>stockSize(v,inch)
 const pick=max=>sizes.findLast(v=>v<=max+1e-8)
 const rows=[],notes=[]
 const add=(kind,name,job,detail,spec={})=>rows.push({kind,name,job,detail,...spec})
 const tileDepth=panel?maxOf(plan.stockBlanks,p=>p.stock):maxOf(parts,t=>t.h)
 // Keep a compact-router starting size on the Shark presets. Axis travel
 // alone doesn't identify the spindle, collet or usable cutting length.
 const baseline=inch?6.35:6
 const profile=panel?plan.machining.bit:shark?baseline:
  sizes.find(v=>v>=baseline&&v*3>=tileDepth)||sizes.at(-1)
 const slotted=joined&&uKey(d)
 let fine,reach,job
 if(slotted){
  const f=fork(d)
  fine=f.detailBit||pick(Math.min(f.slot,profile))||Math.min(f.slot,profile)
  reach=Math.max(d.thickness,d.uCount?f.keyStock:0)
  job=d.uCount?'Wall slots and U-key openings':'Wall slots'
  if(!f.relief)notes.push('Square inside corners need a second operation. Test one joint before repeating.')
 }else if(joined){
  // The concave key waist is tighter than the convex ends of the
  // matching pocket, which are offset outward by 0.1 mm.
  const radius=keyRadius(straight(d)?1:keyScale(d))
  fine=pick(Math.min(2*radius*.95,profile))||profile
  if(panel&&profile<=2*radius*.95)fine=profile
  reach=keyDepth(d)
  job=straight(d)?'Straight keys':'Butterfly keys'
  job+=openBack(d)?' and rim pockets after bonding':panel?' and base pockets':' and underside pockets'
 }
 // Prefer one flat cutter for profiles and details when the stock is
 // shallow. Three diameters is a consolidation heuristic, not a reach rating.
 const share=fine&&(fine===profile||tileDepth<=3*fine+1e-7)
 const flat=share?fine:profile
 const flatRow=(diameter,operation,depth)=>{
  const deep=depth>3*diameter+1e-7
  add('flat',dim(diameter)+' flat end mill',operation,
   (deep?'Check reach for ':'Max depth ')+dim(depth)+(deep?' · consider multiple setups':''),{diameter,depth})
 }
 const outside=panel?'Panel profiles':'Tile profiles'
 flatRow(flat,share?outside+' · '+job:outside,Math.max(tileDepth,share?reach:0))
 if(fine&&!share)flatRow(fine,job,reach)
 if(share&&panel&&flat<profile)notes.push('The '+dim(profile)+' layout bit is optional for roughing. Spacing stays unchanged.')

 const {groups,surface}=slopePlan(d,parts,panel?plan.machining.edges:null)
 const id=d.numbers&&parts[0].engraving
 if(surface){
  const all=[...groups.values()]
  const jobs=[...new Set(all.flatMap(g=>[...g.jobs]))]
  const ball=pick(Math.min(flat,inch?3.175:3))||flat
  add('ball',dim(ball)+' ball nose',jobs.join(' · '),
   '3D finish from STEP · max drop '+dim(maxOf(all,g=>g.depth)),{diameter:ball})
  notes.push('Simulate the slopes and tip clearance at the low edges. Check scallops and mating faces on scrap.')
 }else for(const [angle,g] of [...groups].sort(([a],[b])=>a-b)){
  // A shared pointed tool must also cover the entire engraved stroke,
  // even when the edge drop is shallower than the engraving.
  const shared=id?.angle===angle
  const diameter=2*Math.max(g.run,shared?id.radius:0)
  const upward=v=>Math.ceil(v*1e4-1e-7)/1e4
  const exact=dim(diameter)
  const span=inch?(exact.includes('.')?upward(diameter/25.4)+' in':exact):upward(diameter)+' mm'
  add('v',angle+'° '+(stock==='Wood'?'V-bit':'chamfer mill'),[...g.jobs].join(' · '),
   'Drop '+dim(g.depth)+' · min. cutting diameter '+span,{angle,depth:Math.max(g.depth,shared?id.depth:0),span:diameter})
 }
 if(groups.size&&!surface)notes.push('Angles are included. Minimum diameters assume a sharp point.')

 let idOnly=false
 if(id){
  const {angle,depth,radius}=id
  const reused=rows.find(r=>r.kind==='v'&&r.angle===angle)
  const name=angle+'° '+(stock==='Wood'?'V-bit':'engraving mill')
  const job='Underside IDs · '+dim(depth)+' deep'
  if(reused){
   reused.job+=' · Underside IDs ('+dim(depth)+' deep)'
   reused.detail='Edge '+reused.detail.toLowerCase()
   reused.name=angle+'° pointed '+(stock==='Wood'?'V-bit':'chamfer mill')
  }else{
   idOnly=true
   add('v',name,job,'Pointed tip · ID strokes only',{angle,depth,span:2*radius})
  }
 }
 const marking=id?{
  ...id,depthText:dim(id.depth),widthText:inch?dim(2*id.radius):+(2*id.radius).toFixed(3)+' mm',
  instruction:'Trace each centerline once with zero side offset. Measure depth from the marked face.',
  tip:'Use a sharp point. A flat tip changes the groove. Test on scrap first.'
 }:null
 const count=rows.length-Number(idOnly)
 const summary=count+(count===1?' bit':' bits')+(idOnly?' + 1 for IDs':'')
 const warning=shark&&stock==='Steel'?'Steel is outside the listed Shark materials. Confirm machine suitability before programming.':
  stock==='Aluminum'?'Use tooling rated for aluminum. Confirm lubrication and chip removal for your machine.':''
 return {rows,notes,summary,warning,idOnly,marking,context:machineName(d)+' · '+stock,
  check:'Verify collet fit, cutting length, workholding and holder clearance in CAM.'}
}
