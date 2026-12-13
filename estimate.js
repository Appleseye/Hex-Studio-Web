import {wallSet,seatLocations,openBack,capSize,lid,uKey,fork,straight,blockDepth,checkSupports} from './fabrication.js'

const area=p=>Math.abs(p.reduce((sum,[x,y],i)=>{
 const [a,b]=p[(i+1)%p.length]
 return sum+x*b-y*a
},0))/2
const span=(p,k)=>Math.max(...p.map(v=>v[k]))-Math.min(...p.map(v=>v[k]))
// Shelf packing of bounding rectangles, with one orientation per blank.
function sheets(rects){
 const bins=[]
 for(const [x,y] of rects.sort((a,b)=>b[1]-a[1])){
  if(x>1219.2||y>2438.4)return null
  let row
  for(const bin of bins){
   row=bin.rows.find(r=>r.w+x<=1219.2&&r.h>=y)
   if(row)break
  }
  if(!row){
   let bin=bins.find(b=>b.h+y<=2438.4)
   if(!bin){bin={rows:[],h:0};bins.push(bin)}
   row={w:0,h:y};bin.rows.push(row);bin.h+=y+3
  }
  row.w+=x+3
 }
 return bins.length
}
export function estimate(d,{parts,edges},inch=false){
 const w=d.thickness??3,open=openBack(d),u=uKey(d),keys=edges.length
 const stock=new Map(),cuts=new Set(),angles=new Set(),stops=new Set(),caps=new Set()
 let volume=0,walls=0,blocks=0,blankArea=0
 const blank=(g,x,y)=>{
  if(!stock.has(g))stock.set(g,[])
  stock.get(g).push([x,y]);blankArea+=x*y
 }
 const round=x=>+x.toFixed(3)
 for(const t of parts){
  const sides=wallSet(t,d),inner=sides.map(s=>s.inner),plate=lid(d)==='inset'?inner:t.points
  const a=area(t.points),b=area(inner)
  volume+=a*t.h-b*(t.h-capSize(d)-(open?0:9))
  blank(capSize(d),span(plate,0),span(plate,1))
  if(!open)blank(9,span(t.points,0),span(t.points,1))
  caps.add(sides.map(s=>[round(s.length),round(s.left)]).join('/'))
  const seats=new Map(seatLocations(t,w).map(s=>[s.side,round(s.offset)]))
  sides.forEach((s,i)=>{
   walls++;blank(w,s.length,s.h)
   cuts.add([s.length,s.h,s.left,s.right,seats.get(i)??-1].map(round).join('/'))
   angles.add(round(s.left))
   if(seats.has(i))stops.add(seats.get(i))
  })
  if(open)blocks+=checkSupports(t,w,d).length
 }
 const f=fork(d)
 for(let i=0;i<keys;i++)blank(u?w:straight(d)?6:6.2,u?f.width:16,u?f.height:straight(d)?8:8.13)
 if(u)volume+=keys*((f.width*f.height-f.gap*f.web)*w-2*f.slot*f.depth*w)
 volume+=blocks*120*blockDepth(w)
 const stockLines=[],unit=inch?' in':' mm'
 let total=0,oversize=false
 for(const [g,list] of stock){
  const n=sheets(list)
  if(!n)oversize=true
  total+=n||0
  stockLines.push((inch?+(g/25.4).toFixed(4):g)+unit+'   ·   '+list.length+' blanks   ·   '+(n?n+' sheet'+(n===1?'':'s'):'oversize'))
 }
 const fixtures=['Side miter fence','Cap template','Assembly cradle']
 if(lid(d)==='miter')fixtures.push('45° top bevel')
 if(keys)fixtures.push('Slot stops',u?'U-key jig':straight(d)?'Key strip stop':'Butterfly template')
 const setup=2+fixtures.length*1.35+.35*angles.size+.12*stops.size+.35*caps.size
 const work=setup+walls*.108+cuts.size*.14+parts.length*(lid(d)==='miter'?1.12:lid(d)==='inset'?.92:.68)+keys*.16+blocks*.06+blankArea/1e6*.72
 const mass=volume/1e9*650
 const tips=[]
 if(lid(d)==='miter')tips.push('A full cap avoids the 45° top cuts.')
 if(cuts.size>parts.length)tips.push('Use fewer height steps to batch more walls.')
 if(stops.size===1)tips.push('One slot stop works for every seat.')
 if(blocks)tips.push('U-keys remove the backing blocks if there is room.')
 return [
  Math.floor(work*.8)+'–'+Math.ceil(work*1.25)+' h hands-on   ·   ~'+(mass*(inch?2.20462:1)).toFixed(1)+(inch?' lb':' kg'),
  (oversize?'Oversize stock needed':total+' sheets')+'   ·   '+(blankArea/(inch?92903.04:1e6)).toFixed(1)+(inch?' ft²':' m²')+' of blanks',
  walls+' walls · '+parts.length+' caps'+(open?'':' · '+parts.length+' bases')+' · '+keys+' keys'+(blocks?' · '+blocks+' blocks':''),
  cuts.size+' unique wall cuts · '+caps.size+' cap patterns · '+keys*2+' seats',
  ...stockLines,
  fixtures.length+' suggested setups (~'+Math.round(setup)+' h included)',
  fixtures.join(' · '),
  ...tips,
  'Planning estimate for one experienced woodworker. Includes first-time jigs, cutting, fitting, glue-up and finishing. Excludes drying and installation.',
  '4 × 8 ft sheets by thickness, rectangular blanks, 3 mm kerf. Keys included, blocks from offcuts. Grain, defects and edge trim can change yields.',
  'Approximate weight at 650 kg/m³ before finish. Small recesses and bevels ignored.'
 ]
}
