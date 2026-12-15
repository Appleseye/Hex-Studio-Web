import {fitFork,base} from './fabrication.js'
import {stockSize} from './units.js'
import {wallSet,seatLocations,openBack,capSize,lid,uKey,fork,straight,blockDepth,checkSupports} from './fabrication.js'

const area=p=>Math.abs(p.reduce((sum,[x,y],i)=>{
 const [a,b]=p[(i+1)%p.length]
 return sum+x*b-y*a
},0))/2
import {shopLayout} from './keyRuns.js'
import {sheetPlan} from './sheets.js'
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
 if(cuts.size>parts.length)tips.push('Try Stepped with fewer height levels to batch more walls.')
 if(stops.size===1)tips.push('All seats share one center offset.')
 if(blocks)tips.push('U-keys remove the backing blocks if there is room.')
 return [
  (walls+parts.length*(open?1:2)+keys+blocks)+' pieces   ·   ~'+(mass*(inch?2.20462:1)).toFixed(1)+(inch?' lb':' kg'),
  (oversize?'Oversize stock needed':total+' '+noun+(total===1?'':'s'))+'   ·   '+(blankArea/(inch?92903.04:1e6)).toFixed(1)+(inch?' ft²':' m²')+' of blanks',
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
