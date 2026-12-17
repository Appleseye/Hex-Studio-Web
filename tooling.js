import {isCNC} from './cam.js'
import {machines,machineName} from './cnc-space.js'
import {bevelWidths,fork,markRects,openBack,straight,uKey} from './fabrication.js'
import {keyDepth,keyRadius,keyScale} from './joints.js'
import {stockSize} from './units.js'

// Diameters in mm. A starting set for CAM, independent of the machine's
// collet and the shop's tool library. Never feed these choices back into CAD.
const imperial=[1,2,3,4,6,8,10,12,16,20,24,32].map(n=>25.4*n/64)
const metric=[.5,.8,1,1.5,2,2.5,3,4,5,6,8,10,12]
const commonV=[30,45,60,90,120]
const maxOf=(items,f)=>items.reduce((m,p)=>Math.max(m,f(p)),0)

function slopes(d,parts,plan){
 const groups=new Map()
 function add(job,run,depth){
  if(run<=1e-8)return
  const angle=2*Math.atan2(run,depth)*180/Math.PI
  // Do not round a near match into a different cutting angle.
  const included=commonV.find(a=>Math.abs(a-angle)<1e-5)
  if(!groups.has(included))groups.set(included,{jobs:new Set(),depth:0,run:0})
  const g=groups.get(included)
  g.jobs.add(job)
  g.depth=Math.max(g.depth,depth)
  g.run=Math.max(g.run,run)
 }
 if(plan){
  for(const e of plan.machining.edges){
   const job=e.side==='A'?'Cap bevels':e.kind==='top'?'Wall tops':e.kind.startsWith('edge-')?'Cap miters':'Wall ends'
   add(job,e.run,e.depth)
  }
 }else if(d.bevel_enabled&&d.bevel_width){
  for(const t of parts)for(const run of bevelWidths(d,t))add('Top bevels',run,d.bevel_height)
 }
 return groups
}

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

 const groups=slopes(d,parts,panel?plan:null)
 const surface=groups.size&&(groups.has(undefined)||groups.size>2||plan?.machining.variable)
 if(surface){
  const all=[...groups.values()]
  const jobs=[...new Set(all.flatMap(g=>[...g.jobs]))]
  const ball=pick(Math.min(flat,inch?3.175:3))||flat
  add('ball',dim(ball)+' ball nose',jobs.join(' · '),
   '3D finish from STEP · max drop '+dim(maxOf(all,g=>g.depth)),{diameter:ball})
  notes.push('Simulate the slopes and tip clearance at the low edges. Check scallops and mating faces on scrap.')
 }else for(const [angle,g] of [...groups].sort(([a],[b])=>a-b)){
  // Show the minimum working span of a sharp V, not a nominal shank size.
  const upward=v=>Math.ceil(v*1e4-1e-7)/1e4
  const exact=dim(2*g.run)
  const span=inch?(exact.includes('.')?upward(2*g.run/25.4)+' in':exact):upward(2*g.run)+' mm'
  add('v',angle+'° '+(stock==='Wood'?'V-bit':'chamfer mill'),[...g.jobs].join(' · '),
   'Drop '+dim(g.depth)+' · min. cutting diameter '+span,{angle,depth:g.depth,span:2*g.run})
 }
 if(groups.size&&!surface)notes.push('Angles are included. Diameters assume a sharp point. Allow extra width for a flat tip.')

 if(d.numbers){
  const stroke=Math.min(...markRects(parts[0]).map(([, ,w,h])=>Math.min(w,h)))
  const micro=pick(stroke*.95)
  const reused=rows.find(r=>r.kind==='flat'&&r.diameter<=stroke*.95)
  const mark='Underside IDs · '+dim(.6)+' deep'
  if(reused)reused.job+=' · '+mark
  else add('id',dim(micro)+' flat end mill',mark,'For recessed IDs only · inside corners will round',{diameter:micro})
  if(reused)notes.push('Inside corners on the recessed IDs will round.')
 }
 const idOnly=rows.some(r=>r.kind==='id'),count=rows.length-Number(idOnly)
 const summary=count+(count===1?' bit':' bits')+(idOnly?' + 1 for IDs':'')
 const warning=shark&&stock==='Steel'?'Steel is outside the listed Shark materials. Confirm machine suitability before programming.':
  stock==='Aluminum'?'Use tooling rated for aluminum. Confirm lubrication and chip removal for your machine.':''
 return {rows,notes,summary,warning,idOnly,context:machineName(d)+' · '+stock,
  check:'Verify collet fit, cutting length, workholding and holder clearance in CAM.'}
}
