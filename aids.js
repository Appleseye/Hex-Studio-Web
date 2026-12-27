import {capMarker,markerInset} from './cap-marker.js'
import {keyRuns} from './keyRuns.js'
import {shoePath,band,benchChannels,beltSpec,rockerSpec} from './belt.js'
import {inches} from './units.js'
import {cutFrame,panelFamilies} from './groups.js'
import {margin} from './plates.js'
import {capSize,lid,wallSet,uKey,fork,fitFork} from './fabrication.js'
import {binary} from './cad.js'
import {benchStops,stopHeight,stopPath} from './bench-stops.js'
import {strToU8} from 'fflate'

const span=(points,k)=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]))
const round=v=>+v.toFixed(5)
const sizes=pts=>[0,1].map(i=>span(pts,i))
const measure=inch=>v=>inch?inches(v)+' in':+v.toFixed(2)+' mm'
const shape=n=>({3:'Triangle',4:'Square',6:'Hexagon',8:'Octagon',12:'Dodecagon'})[n]||n+' sides'
// Cross section in the gauge's print plane. Outside face at x=0,
// long point (0,0), short point (stock,-stock). The open arc leaves
// the fragile arris clear. This is a comparator, not a cutting fence.
function bevelGauge(t){
 const r=Math.min(1.6,t/4),leg=Math.max(22,t+6)
 const arc=Array.from({length:43},(_,i)=>{
  const a=-Math.PI/2-7*Math.PI/4*i/42
  return [r*Math.cos(a),r*Math.sin(a)]
 })
 return {type:'top-bevel',bevelGauge:true,name:'Wall top / 45° bevel check',
  path:[[-10,-leg],[0,-leg],...arc,[t,-t],[t+6,6-t],[0,12],[-10,12]],
  targets:[],height:8,stock:t,leg,relief:r,count:1,
  note:'With the part free on the bench, seat the long leg on the outside face. Slide the gauge to the bevel. Check for daylight along both flats, ignoring the round tip relief. Try both ends and the middle, clear of slots. Repeat on the cap with its good face against the long leg. Remove before assembly.'}
}
const down=(v,tick)=>Math.floor(v/tick+1e-7)*tick
export function shopPlan(d,data,groups,plan){
 const inch=!!d.inch,mm=measure(inch),pitch=inch?25.4/16:1,lift=inch?25.4/8:4
 const list=[],skips=[],seen=new Map()
 const fitted=uKey(d)?fitFork(d,data.parts,data.edges):d
 const slotWidth=uKey(d)?fork(fitted).slot:0
 const bed=[d.bed_x,d.bed_y].map(v=>v-2*margin)
 function add(spec){
  const signature=JSON.stringify([spec.type,spec.type==='strip'&&spec.wood,spec.path,spec.targets,spec.lip,spec.height,spec.feet,spec.mark,spec.fences,spec.belt,spec.centers,spec.rock?.n,spec.rock?.edge],(_,v)=>typeof v==='number'?round(v):v)
  if(seen.has(signature)){
   const old=seen.get(signature)
   old.refs.push(...spec.refs)
   old.uses+=spec.uses
   return
  }
  const [w,h]=sizes((spec.envelope||spec.path).concat(...(spec.feet||[])))
  const fits=(w,h)=>w<=bed[0]+1e-6&&h<=bed[1]+1e-6
  if((!fits(w,h)&&!fits(h,w))||spec.height+(spec.lift||spec.lip||0)>d.bed_z){skips.push(spec.refs[0]+' exceeds the bed margin.');return}
  spec.rotate=!fits(w,h)
  spec.id='J'+String(list.length+1).padStart(3,'0')
  seen.set(signature,spec)
  list.push(spec)
 }
 // Open corner shoes lift off laterally and reuse the same angle at any scale.
 const full=inch?19.05:19
 // Outside wall height excludes an overlay and any base. Keep the web and
 // the full shoe below the bevel or inset, with a small fitting margin.
 const setback=(lid(d)==='overlay'?0:capSize(d))+(inch?25.4/8:3)
 const wallHeights=new Map()
 function wallHeight(tile){
  if(!wallHeights.has(tile))wallHeights.set(tile,wallSet(tile,d)[0].h)
  return wallHeights.get(tile)
 }
 const canBelt=({tile})=>wallHeight(tile)-setback>=full-1e-7
 // A single low wall must not suppress belted shoes on its taller siblings.
 const partition=g=>[g.filter(canBelt),g.filter(t=>!canBelt(t))].filter(a=>a.length)
 if(!data.parts[0]?.joints)for(const family of panelFamilies(data.parts).flatMap(partition)){
  const t=family[0].tile,p=t.points.map(cutFrame(t).rotate),n=p.length
  const len=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1])
  if(!p.every(([x,y],i)=>{
   const [u,v]=p[(i+1)%n],theta=2*Math.PI*i/n
   return Math.hypot(u-x-len*Math.cos(theta),v-y-len*Math.sin(theta))<1e-5
  })){skips.push('Use the numbered drawing for irregular angles.');continue}
  const refs=family.map(({tile})=>'T'+String(tile.i+1).padStart(2,'0'))
  const h=Math.min(...family.map(({tile})=>wallHeight(tile)))
  // Standardize the tool dimensions, independent of the height pattern.
  const belted=canBelt(family[0])
  const height=belted?full:down(Math.min(inch?12.7:12,h-setback),pitch)
  const edge=down(Math.min(len,inch?63.5:60),pitch)
  const arm=(edge-4)/2
  if(arm<Math.max(14,6/Math.cos(Math.PI/n)+5)-1e-6||height<5){skips.push(n+' sides · too little wall contact for a corner shoe.');continue}
  const a=Math.PI/2-Math.PI/n,c=Math.cos(a),s=Math.sin(a)
  // Each arm ends short of the midpoint, including the feet. No hooks.
  const v=(u,k)=>[u*c-k*s,u*s+k*c],flip=([x,y])=>[x,-y]
  const shell=shoePath(n,arm)
  const belt=belted?beltSpec(n,len,arm,inch):null
  const envelope=belt?shell.concat(shoePath(n,5,band.lip)):shell
  // One shared pivot, chosen at the shortest feasible height. Test every
  // assigned tile against that pivot, including the full slot width.
  let rock
  const heights=[...new Set(family.map(({tile})=>wallHeight(tile)))].sort((a,b)=>a-b)
  for(const wall of heights){
   rock=rockerSpec(n,len,d.thickness,wall,slotWidth,inch)
   if(rock)break
  }
  const eligible=rock?family.filter(({tile})=>rockerSpec(n,len,d.thickness,wallHeight(tile),slotWidth,inch,rock.pivot)):[]
  if(eligible.length<family.length)skips.push(shape(n)+' · '+(family.length-eligible.length)+' outside the rocker trial range. Use the taped fold.')
  const release=' Check both rims and remove stray glue. Support the walls and slide shoes outward after releasing tension.'
  const wrap=belt?' Wrap a thin, flat band between the lips. Center the adjuster on a clear flat. Take up slack by hand only. Keep the band flat between the lips. Stop for twist, cracking or slip. Avoid ratchets.':' Use independent clamping.'

  const mark={height:inch?inches(height):String(height),edge:inch?inches(edge):String(edge),unit:inch?'IN':'MM'}
  const levels=heights.slice().reverse().map(wall=>({wall,refs:[],channel:1}))
  const byHeight=new Map(levels.map(v=>[v.wall,v]))
  family.forEach(({tile},i)=>byHeight.get(wallHeight(tile)).refs.push(refs[i]))
  const common={miter:lid(d)==='miter',belt,envelope,wall:h,mark,minEdge:edge,path:shell,targets:[[0,0]],height,refs,uses:family.length,count:n,angle:180-360/n,arm,stock:d.thickness,edge:len}
  const {centers,height:rise}=belt?benchChannels(levels,setback,full,inch,d.bed_z):{centers:[],height}
  const upperRefs=levels.filter(v=>v.channel>1).flatMap(v=>v.refs).sort()
  const over=levels.filter(v=>v.overHeight).flatMap(v=>v.refs)
  if(over.length)skips.push('Printer height limits the upper band on '+over.join(', ')+'. Use the lower band with separate upper support or choose a taller printer.')
  const tall=centers.length>1
  const name=shape(n)+(tall?' / Tall corner shoe':' / Bench shoe')
  const high=tall?' Tape the walls into one ring. Stand one shoe against each seam and tape one wing to a flat. Take up the bottom band first. Match the upper band to the number on the wing end. Leave unused grooves empty. Check the cap after removing shoes that project above a short wall.':''
  const size={...mark,height:inch?inches(rise):String(Math.round(rise))}
  add({...common,type:'corner',levels,upperRefs,centers,height:rise,mark:size,setback,name,
   note:'Stand the ring on a release sheet. Keep each seam over the open channel.'+high+wrap+release})
  if(rock&&eligible.length){
   const ids=eligible.map(({tile})=>'T'+String(tile.i+1).padStart(2,'0'))
   const free=rock.clearance>=3
   add({type:'rocker',rock,edge:len,name:shape(n)+' / Wall rocker · dry trial',path:rock.p,targets:[],height:rock.span,
    refs:ids,uses:ids.length,count:n,stock:d.thickness,
    legend:'One per wall. Stock '+mm(d.thickness)+' · seat '+mm(d.thickness+rock.clear)+' · width '+mm(rock.span)+'. Open stop '+rock.angle+'°.',
    note:'Print one first. Stand it on its long base and center the wall in the slot. Check play, twist and return on scrap. With each wall supported, press each outer toe to open, then return the walls upright by hand. '+(free?'Check the motion unbelted first. Leave webbing slack and check it clears the corners at both stops.':'Keep the belt off these rockers. The free span can touch the seams.')+' No synchronized lift or locking action. Use the taped fold and corner shoes for glue-up.'})
  }
  // In side coordinates u along the wall and v inward, distance from
  // the miter plane is u*sin(a)-v*cos(a). Keep pads clear of the entire
  // seam and stop before the nearest centered through-slot.
  const reach=Math.min(4,d.thickness*.75)
  const start=Math.max(9,(6+reach*c)/s),stop=Math.min(arm-1,(edge-slotWidth)/2-1)
  if(reach<2||stop-start<5){
   skips.push(n+' sides · use the bench shoe. Insufficient room for raised supports.');continue
  }
  const foot=[v(start,.6),v(stop,.6),v(stop,-reach),v(start,-reach)]
  add({...common,type:'raised',name:shape(n)+' / Raised shoe',feet:[foot,foot.map(flip)],lift,stop,slotWidth,
   note:'The pads lift the walls '+mm(lift)+'. Leave the through-opening clear over a release sheet. Check both pads land on solid wood beside any slots.'+wrap+release})
 }
 // Use the actual cut-frame polygon. The gauge covers the waste corner
 // on a trimmed rectangle, with each sloped edge on a finished cut line.
 function stopGauge(g,ref,norm,w,h){
  if(data.parts[0]?.joints)return
  const tri=norm.length===3
  const corner=norm.map(([x,y])=>[x,tri?h-y:y]).filter(([x,y])=>x<=w/2+1e-5&&(tri||y<=h/2+1e-5))
    .sort(([x],[u])=>u-x)
  if(corner.length<2)return
  const [a,y]=corner[0],[x,b]=corner.at(-1)
  if(Math.abs(x)+Math.abs(y)>1e-5||Math.min(a,b)<12)return
  const edges=corner.slice(1).map(([x,y],i)=>+Math.atan2(corner[i][0]-x,y-corner[i][1]).toFixed(10))
  const angles=edges.map(r=>+(r*180/Math.PI).toFixed(2)+'°').join(' / ')
  const hex=norm.length===6
  const path=[[-3,-3],[a,-3],...corner,[-3,b]]
  add({type:'setup',name:shape(norm.length)+' / Stop setup',path,targets:[],wood:[w,h],stock:g.stock,
   height:3,lip:Math.min(3,g.stock*.75),refs:[ref],count:1,uses:g.ids.length,
   note:'Trim the rectangle to '+mm(w)+' × '+mm(h)+'. Seat both lips over '+(tri?'an apex-side':'one')+' corner. Check the layout and remove the gauge. '+(hex?'At 30° off square, register the first pair on the far square end. For the last pair, index a finished slope against an angled stop. Set both stops from a marked sample. ':'Reverse the blank for mirrored corners. ')+'Disconnect power for setup. Check the first cap against the pattern.',
   guide:corner,legend:(hex?'Quarter point of the long edge to midpoint of the short edge. ':'From the same corner · '+mm(a)+' along the near edge, '+mm(b)+' along the left. ')+angles+' from square to the near edge.'})
 }
 if(d.sheetMode!=='cnc')groups.forEach((g,i)=>{
  const ref='P'+String(i+1).padStart(3,'0')
  const [w,h]=sizes(g.outline),slot=g.kind==='Slotted wall',key=g.kind==='U-key'
  const cap=g.kind==='Cap'&&(!data.parts[0]?.joints?g.outline.length!==4:g.ids.length>1)
  if(!slot&&!key&&!cap)return
  const min=k=>Math.min(...g.outline.map(p=>p[k]))
  const l=min(0),b=min(1)
  const norm=g.outline.map(([x,y])=>[x-l,y-b])
  let targets,wood,details,name
  if(cap){
   stopGauge(g,ref,norm,w,h)
   // Minimum trim is 3 mm per dimension. Even a rounded-down tape mark
   // loses less than 1/16 in. Reference just inside each rough edge.
   const inset=markerInset(inch)
   targets=norm.map(([x,y])=>[x+inset,y+inset])
   const blank=plan?.cutBlanks.find(p=>p.id===g.ids[0])
   wood=blank&&!plan.cnc?[blank.w,blank.h]:[w+3,h+3]
   name=g.outline.length+'-sided cap marker'
   details='Show face up. Register both fences at the reference corner. Perimeter inset '+mm(inset)+'. Prick the corners and pencil through the slots if needed. Lift the jig and strike the perimeter.'
  }else{
   const [left,depth]=norm[key?5:2],right=norm[key?4:3][0]
   const y=key?h-depth:depth
   // Reference the open edge. Turn the key blank end for end after marking.
   targets=[[left,y],[right,y]]
   wood=[w,h]
   name=key?'Key notch marker':'Wall slot marker'
   details=(key?'Use a trimmed key blank with its opening toward you. Turn it end for end to match the drawing.':'Use a trimmed rectangular wall, outside up, bottom rim toward you. Mark before the end miters.')+
    ' Square the marks to the near edge. Width '+mm(right-left)+' · depth '+mm(y)+(Math.abs(left+right-w)<1e-5?' · centered.':' · left offset '+mm(left)+'.')
  }
  if(targets.some(([x,y],i)=>x<.75||y<.75||targets.some(([u,v],j)=>i!==j&&Math.hypot(x-u,y-v)<3))){
   skips.push(ref+' · use paper for closely spaced marks.');return
  }
  const width=Math.max(16,...targets.map(p=>p[0]+3)),depth=Math.max(13,...targets.map(p=>p[1]+3))
  const path=[[-3,-3],[width,-3],[width,depth],[-3,depth]]
  add({type:slot?'slot':key?'notch':'cap',name,path,targets,wood,stock:g.stock,height:2,lip:Math.min(3,g.stock*.75),
   ...(cap?capMarker(targets,bed):{}),
   refs:[ref],uses:g.ids.length,count:1,note:details})
 })
 // A full run references its original lower-left corner exactly once.
 // A long run falls back to the paper schedule rather than chained indexing.
 for(const run of keyRuns(plan,groups,inch)){
  const {wood,blanks,stock,code,vertical,sheet,strip}=run
  if(blanks.length<2)continue
  const board=run.lumber?'Board ':'Sheet '
  const [w,h]=wood,targets=blanks.flatMap(b=>b.marks)
  if(Math.max(...wood)+4>Math.max(...bed)){skips.push(board+sheet+' · strip '+strip+' exceeds marker length. Use the cut list.');continue}
  if(targets.some(([x,y],i)=>x<.75||y<.75||targets.slice(0,i).some(([u,v])=>Math.hypot(x-u,y-v)<3)))continue
  const path=[[-3,-3],[w+1,-3],[w+1,h+1],[-3,h+1]]
  add({type:'strip',name:'Key strip / '+blanks.length+' blanks',path,targets,wood,stock,height:2.4,lip:Math.min(3,stock*.75),
   vertical,pattern:code,outlines:blanks.map(b=>b.outline),refs:[board+sheet+' / R'+String(strip).padStart(2,'0')+' · '+code+' · '+blanks.map(b=>b.id).join(' ')],uses:blanks.length,count:1,
   legend:'Rough run '+mm(w)+' × '+mm(h)+' · kerf '+mm(run.gap)+' included. '+(vertical?'Bottom to top.':'Left to right.'),
   note:'Register at the square reference corner of the intact strip as drawn. Mark each cut at its midpoint'+(blanks[0].marks.length===3?' and both inside corners of each opening':'')+'. Lift the jig and square through the marks. Allow for the kerf beyond each line, away from zero. Use a stop if the saw kerf is narrower. Replan for a wider cut.'})
 }
 // Check the actual end profile after miters, independent of wall height,
 // slot style and grain. Compare against the first approved part for repeats.
 if(d.sheetMode!=='cnc'){
  const profiles=new Map()
  for(const [i,g] of groups.entries()){
   if(!g.setup.length)continue
   const [left,right]=g.setup,t=g.stock,w=span(g.outline,0)
   const a=t*Math.tan(left*Math.PI/180),b=t*Math.tan(right*Math.PI/180)
   if(t<3||w<24||w-a-b<3)continue
   const sig=[w,t,a,b].map(round).join('/')
   if(!profiles.has(sig))profiles.set(sig,{type:'profile',name:'Wall ends / Miter check',path:[[0,-3],[w,-3],[w,0],[w-b,t],[a,t],[0,0]],
    height:2.4,lip:4,fences:[[2,-3,Math.min(12,w/4),3],[w-2-Math.min(12,w/4),-3,Math.min(12,w/4),3]],
    targets:[],refs:[],uses:0,count:1,stock:t,wood:[w,t],ends:[a,b],legend:'Outside '+mm(w)+' · inside '+mm(w-a-b)+' · ends '+round(left)+'° / '+round(right)+'° off square.',
    note:'Compare the finished miters at the open rim before glue-up. Seat both tabs on the outside face. Match one long point and check the opposite tip and both slopes. Verify the print against the drawing first. Keep the approved wall as the batch reference.'})
   const spec=profiles.get(sig)
   spec.uses+=g.ids.length
   spec.refs.push('P'+String(i+1).padStart(3,'0'))
  }
  for(const spec of profiles.values())if(spec.uses>1)add(spec)
 }
 // Check top and cap bevels across all footprints, even for a single
 // wall pattern, without a separate print per length or height.
 if(lid(d)==='miter'&&groups.length){
  const refs=[],t=d.thickness
  let uses=0
  for(const [i,g] of groups.entries()){
   if(!g.setup[4]&&g.kind!=='Cap')continue
   refs.push('P'+String(i+1).padStart(3,'0'))
   uses+=g.ids.length
  }
  if(t<3)skips.push('Thin miter stock · check the top joint with matching offcuts instead of a printed bevel gauge.')
  else if(refs.length)add({...bevelGauge(t),refs,uses,legend:'45° along the wall top and every cap edge. Outside to inside drop '+mm(t)+'. Print flat as supplied. Check against an independent 45° reference first.'})
 }
 if(data.parts[0]?.joints)skips.push('Irregular corners use the numbered drawings.')
 if(groups.length&&data.parts.length){
  const references=[]
  for(const t of data.parts){
   const pair=benchStops(t,wallHeight(t),fitted)
   if(pair)references.push('T'+String(t.i+1).padStart(2,'0')+' / '+pair.map(s=>'S'+String(s.i+1).padStart(2,'0')).join(' + '))
  }
  if(references.length)add({type:'bench-stop',name:'Wall ring / Bench stop',path:stopPath,targets:[],height:stopHeight,
   refs:references,count:2,uses:references.length,legend:'Print two. Square ends against the wall faces. Reuse the pair.',
   note:'Dry fit only. Stand the taped ring top down on a flat board. Center one square end on each listed wall, away from seams and tape. Fix the soles to the board with removable tape. Mark the outline and S01. Check the ring returns to its marks without force. Remove before glue or clamping. Keep clear of cutting tools.'})
 }
 return {list,skips,bed,inch}
}

export function aidFiles(build,d,data,groups,prefix='',plan){
 const mm=measure(d.inch),{list,skips,bed,inch}=shopPlan(d,data,groups,plan),items=[],files={}
 const head=['PRINTABLE SHOP AIDS   /   PROTOTYPES','Usable bed '+bed.map(mm).join(' × ')+'. Print at 100% in the supplied orientation.',
  'Check the first print against the actual stock and paper pattern. Unrated positioning aids only. Keep clear of cutting tools.',
  'Stop setup gauges cover waste on a trimmed blank. Remove before cutting. Keep the rip fence out of a crosscut.',
  'Print markers lips up. Register both lips at the square reference corner. Prick through the tapered holes. Verify on scrap.',
  'P numbers refer to paper patterns. T numbers are tiles. Matching setups share one STL. Quantities are for one work station.',
  'Use one shoe per corner. Both bands share the same shoe. Number grooves from the bench up. Raised shoes are a separate single-band alternative.',
  'For belted shoes use thin flat webbing in the outside channel. Dry-check buckle clearance and slip. Seat each corner before taking up slack.',
  'Rockers are separate dry trials. Do not mix with corner shoes. Support the walls throughout and release the band before removing any fixture.',
  'Shoes transmit belt pressure to the wall faces. Keep the round relief open over the joint. The lips guide the web only.',
  'Unrated PLA+ prototype. Print upright as supplied. Start with five perimeter loops. Check the curved back in the slicer.',
  'Rehearse on scrap for the full glue interval. Take up slack by hand only. Avoid ratchets. Stop for lip lift, slip, cracking or distortion. Never force a gap shut.','']
 for(const spec of list){
  const mesh=build.aid(spec)
  const bytes=binary(mesh),file=prefix+spec.id+'-'+(spec.angle||spec.rock?shape(spec.count)+'-'+spec.count+'x-'+(spec.upperRefs?.length?'tall-':''):'')+spec.type+'.stl'
  files[file]=bytes
  const dims=[0,1,2].map(i=>{
   const vs=mesh.vertProperties.filter((v,j)=>j%mesh.numProp===i)
   return round(Math.max(...vs)-Math.min(...vs))
  })
  if(dims.some((v,i)=>!v||v>(bed[i]??d.bed_z)+.0001))throw Error('Check jig envelope '+file)
  const belting=spec.belt?' Band '+(inch?'3/8 in':'10 mm')+' · wrap about '+mm(d.inch?Math.round(spec.belt.path/25.4*8)*25.4/8:Math.round(spec.belt.path))+' · allow '+mm(spec.belt.buy)+' including tail. Between lips along a flat, at least '+mm(down(spec.belt.free,d.inch?25.4/16:1))+'. Verify buckle clearance.':''
  const legend=spec.legend||(spec.angle?'H = shoe height '+mm(spec.height)+' · E = minimum outside edge '+mm(spec.minEdge)+' · '+spec.count+'X = one ring.'+
   (spec.feet?' At E, centered slots up to '+mm(spec.minEdge-2*(spec.stop+1))+'.':'')+belting:'')
  items.push({...spec,dims,file,legend})
  head.push(file+'   /   '+spec.name,'Applies to '+spec.refs.join(', ')+(spec.upperRefs?.length?'\nTwo bands on '+spec.upperRefs.join(', '):''),dims.map(mm).join(' × '),spec.upperRefs?.length?'Print '+spec.count+' total. Allow the length below for each band.\n'+spec.levels.map(v=>mm(v.wall)+' / '+v.refs.join(', ')+' / '+(v.channel>1?'grooves 1 and '+v.channel:'bottom groove only'+(v.overHeight?' / independent upper support required':''))).join('\n'):spec.angle||spec.rock||spec.type==='bench-stop'?'Print '+spec.count+' for a complete set.':spec.bevelGauge?'Print one flat. Use the same gauge for the walls and cap.':'Print one. Flip it lips down.',legend,spec.note,'')
 }
 if(!items.length)head.push('No reusable jigs fit this job. Use the drawings.')
 files[prefix+'Read first.txt']=strToU8([...head,...skips].join('\n'))
 return {items,files,skips,bed,inch}
}
