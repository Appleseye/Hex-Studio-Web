import {fitFork,base} from './fabrication.js'
import {stockSize} from './units.js'
import {wallSet,seatLocations,openBack,capSize,lid,uKey,fork,straight,blockDepth,checkSupports} from './fabrication.js'

const area=p=>Math.abs(p.reduce((sum,[x,y],i)=>{
 const [a,b]=p[(i+1)%p.length]
 return sum+x*b-y*a
},0))/2
import {shopLayout} from './keyRuns.js'
import {sheetPlan} from './sheets.js'
import {resolve} from './model.js'
import {inspectDesign,checkPlacement} from './checks.js'

// Compare actual finished heights, including overrides. Use the same increments
// as Shape and keep the smallest useful change that passes the export checks.
export const heightPitches=inch=>inch?[3.175,6.35,12.7,25.4]:[2,5,10,20]
export function simplerHeights(d,{parts},inch){
 if(d.method!=='panel'||d.maximum<=d.minimum)return
 const count=list=>new Set(list.map(t=>t.h)).size
 const before=count(parts)
 if(before<4||d.tiles.every(t=>t.height!=null))return
 for(const increment of heightPitches(inch)){
  if(increment<=(d.increment||d.step||0)+1e-6)continue
  const trial={...d,levels:undefined,step:0,increment}
  const data=resolve(trial),after=count(data.parts)
  if(after<2||before-after<Math.ceil(before/5))continue
  const change=Math.max(...parts.map((t,i)=>Math.abs(t.h-data.parts[i].h)))
  if(change>(d.maximum-d.minimum)/8+.0001)continue
  const check=inspectDesign(trial,data)
  if(check.layoutError||check.issues.length||check.badBevel)continue
  if(checkPlacement(sheetPlan(check.fit,data)))continue
  return {before,after,increment,change}
 }
}

export function estimate(d,{parts,edges},inch=false,plan=sheetPlan(d,{parts,edges})){
 d=fitFork(d,parts,edges)
 const w=d.thickness??3,open=openBack(d),u=uKey(d),keys=edges.length
 const stock=new Map(),cuts=new Set(),stops=new Set(),caps=new Set()
 let volume=0,walls=0,blocks=0,blankArea=0
 // Use precisely the same grain orientations, stock and allowances as the sheet maps.
 const blanks=plan.cnc||plan.oversize.length?plan.cutBlanks:shopLayout(plan).bins.flatMap(b=>b.items)
 for(const {stock:g,w:x,h:y} of blanks){
  if(!stock.has(g))stock.set(g,[])
  stock.get(g).push([x,y]);blankArea+=x*y
 }
 const round=x=>+x.toFixed(3)
 for(const t of parts){
  const sides=wallSet(t,d),inner=sides.map(s=>s.inner)
  const a=area(t.points),b=area(inner)
  volume+=a*t.h-b*(t.h-capSize(d)-(open?0:base))
  caps.add(sides.map(s=>[round(s.length),round(s.left)]).join('/'))
  const seats=new Map(seatLocations(t,w).map(s=>[s.side,round(s.offset)]))
  sides.forEach((s,i)=>{
   walls++
   cuts.add([s.length,s.h,s.left,s.right,open?seats.get(i)??-1:-1].map(round).join('/'))

   if(seats.has(i))stops.add(seats.get(i))
  })
  if(open)blocks+=checkSupports(t,w,d).length
 }
 const f=fork(d)
 if(u)volume+=(d.uCount*(f.width*f.height-f.gap*f.prong)+d.flatCount*2*w*f.web)*f.keyStock-keys*2*f.slot*f.depth*w
 if(u&&f.relief)volume-=Math.PI*f.relief**2*(d.uCount*f.keyStock+keys*2*w)
 volume+=blocks*120*blockDepth(w)

 const noun=plan.limits?.lumber?'board':'sheet'
 const total=plan.bins.length,oversize=plan.oversize.length>0

 const stockLines=[(plan.cnc?'CNC part gap ':'Saw kerf ')+stockSize(plan.gap,inch)+' · '+(d.grain||'vertical')+' grain']
 for(const bin of plan.bins)stockLines.push((bin.lumber?'Board ':'Sheet ')+bin.number+' · '+[bin.boardW,bin.boardH,bin.stock].map(v=>stockSize(v,inch)).join(' × '))
 if(d.wood)stockLines.push(d.wood+' · '+(d.stain||'Natural')+(d.stain&&d.stain!=='Natural'?' '+(d.strength??75)+'%':'')+' · '+(d.sheen||'Satin')+' preview')
 for(const [g,list] of stock){
  const n=plan.bins.filter(b=>b.stock===g).length
  stockLines.push(stockSize(g,inch)+'   ·   '+list.length+' blanks   ·   '+(n?n+' '+noun+(n===1?'':'s'):'oversize'))
 }
 if(plan.wrap)stockLines.push(plan.splits.length?'Wrap splits on tiles '+plan.splits.join(', '):'Each wall run fits in one piece of stock.')
 const heights=new Set(parts.map(t=>round(t.h)))
 const mass=volume/1e9*650
 const tips=[]
 if(lid(d)==='miter')tips.push('A full cap avoids the 45° top cuts.')
 if(stops.size===1)tips.push('All seats share one center offset.')
 if(blocks)tips.push('U-keys remove the backing blocks if there is room.')
 return [
  (walls+parts.length*(open?1:2)+keys+blocks)+' pieces   ·   ~'+(mass*(inch?2.20462:1)).toFixed(1)+(inch?' lb':' kg'),
  (oversize?'Blanks exceed layout limits':total+' '+noun+(total===1?'':'s'))+'   ·   '+(blankArea/(inch?92903.04:1e6)).toFixed(1)+(inch?' ft²':' m²')+' of blanks',
  walls+' walls · '+parts.length+' caps'+(open?'':' · '+parts.length+' bases')+' · '+keys+' keys'+(blocks?' · '+blocks+' blocks':''),
  cuts.size+' unique wall cuts · '+caps.size+' cap patterns · '+keys*2+' seats',
  ...stockLines,
  heights.size+' finished height'+(heights.size===1?'':'s')+' · '+stops.size+' seat center offset'+(stops.size===1?'':'s'),
  plan.cnc?'Check sheet workholding, backside operations and final miters in CAM.':'Group matching wall blanks before cutting slots and miters.',
  ...tips,
  (plan.limits?.lumber?'Boards listed length × width × thickness. Grain follows length. ':'Sheets sized to the layout, grain left to right. Allow for defects and workholding. ')+(plan.cnc?'Cutter spacing included.':'Rough sizes include trim. A key strip includes the kerfs between keys.'),
  'Approximate weight at 650 kg/m³ before finish. Ignores bevels, engraving and pocket joints.'
 ]
}
