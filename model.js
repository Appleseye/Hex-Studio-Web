import {buildFields} from './settings.js'
import {validBed} from './printer-bed.js'
import {imageGeometry} from './image-geometry.js'
import {photoSampler} from './photo-face.js'
import {nozzleSizes,layerSizes} from './photo-mode.js'
import {rimID} from './rim-id.js'
import {printMark,resolvePrintJoints} from './print-marks.js'
import {imageOf,imageSampler,accentSampler,bandSamplers,gainKeys,gainLimit,tileSignal,mixValue,maskSampler,detailSampler,validImage,cellValue,toneValue} from './heightmap.js'
import {inRange} from './free-field.js'
import {reuseFootprint} from './section-bounds.js'
import {tileBudget,isSection,sectionAddress} from './section-config.js'
import {engravingProfile} from './engraving.js'
import {machines} from './cnc-space.js'
import {capSize,fork,marksInside,markRects,openBack,seatLocations,uKey,rimJoin} from './fabrication.js'
import {sizes,densities,selectKey,printLength,deepPrint,printPad,printProblem,panelPocketIssue,needsCompact} from './joints.js'
import {connect,minimumSeam,reliefIndex,validRelief} from './voronoi.js'
import {directedTabs} from './tight-tabs.js'
import {assignTabs} from './assembly.js'
import {periodic} from './periodic.js'
import {woodValid} from './wood.js'
export const palettes={
 Oxblood:['#572e43','#964051','#cc6557','#edab77','#f7dfba'],
 Moonstone:['#393749','#66597b','#9588ad','#d7b8b0','#f2e2d4'],
 Ember:['#533449','#a44655','#c56b72','#e89a69','#ffdb91'],
 Clay:['#67382f','#a85c40','#c48261','#d9ad85','#f1d9b9'],
 Mineral:['#284048','#385757','#5c7d75','#a1ab96','#d7ceb3'],
 Lagoon:['#172c50','#185276','#168888','#58bca8','#d1edca'],
 Glacier:['#253361','#345498','#588acd','#8bcce4','#e4f5fc'],
 Aurora:['#302658','#594498','#397fa6','#4fc6bb','#c9f7b5'],
 Fern:['#1e3837','#35624a','#72994e','#bbce68','#fff0ab'],
 Marigold:['#502c47','#94424b','#d57237','#f1b331','#ffeda5'],
 Dusk:['#30265b','#62478f','#b45d98','#ec9092','#ffd5a3'],
 Porcelain:['#273954','#44618a','#8b9eb4','#c9c9bf','#fff4dc'],
 Patina:['#163c43','#237471','#98a692','#e2b37e','#ffe2bc'],
 Silver:['#272832','#505361','#848897','#bcc1cb','#f2f3f5'],
 Chalk:['#d4cfbf'],Graphite:['#67606b'],Garnet:['#a44655'],Amethyst:['#89719e'],
 Jade:['#438876'],Cobalt:['#4566aa'],Ochre:['#d89c42'],Coral:['#e77d66']
}
export const patterns=['Spiral','Ripple','Dunes','Tide','Gradient','Crown','Staircase','Sculpted','Level']
// Changing fabrication method must preserve the drawing. Check joint and
// material constraints at the actual tile sizes, independently of the editor.
export const ranges=d=>({...limits,width:[d?.sections ? .1 : 1,Math.SQRT2*limits.bed_x[1]],minimum:[1,limits.bed_z[1]],maximum:[1,limits.bed_z[1]],wavelength:[1,6000],step:[0,100]})
export const limits={width:[44,120],minimum:[24,180],maximum:[24,180],angle:[-180,180],phase:[-180,180],step:[0,20],wavelength:[44,1200],bevel_width:[0,2],bevel_height:[.2,2],bed_x:[100,1000],bed_y:[100,1000],bed_z:[100,1000],crown_q:[-200,200],crown_r:[-200,200]}

export const ratio=Math.SQRT2-1
export const weaveKind=r=>r-3*Math.round(r/3)
export const weaveOffsets=[[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,2]]
// Elongated triangular tiling. Each square row shifts half an edge.
export const stripHeight=1+Math.sqrt(3)/2
export const stripDown=({q,r})=>(q-Math.floor(r/2))%2===0
export function stripXY(t,w){
 const band=Math.floor(t.r/2)
 const y=band*stripHeight+(t.r%2?.5+(stripDown(t)?1:2)*Math.sqrt(3)/6:0)
 return [t.q*w/2,-y*w]
}
function stripNeighbors(t){
 if(t.r%2===0)return [[2,0],[0,-1],[-2,0],[0,1]]
 return stripDown(t)?[[0,-1],[-1,0],[1,0]]:[[0,1],[1,0],[-1,0]]
}
export function profile(layout,t,width,settings){
 const grid=periodic(layout,settings)
 if(grid){
  const {n,start,flat,points}=grid.faces[grid.index(t)]
  return {n,start,flat:flat*width,points:points.map(([x,y])=>[x*width,y*width])}
 }
 const n=layout==='strip'?(t.r%2?3:4):layout==='triangle'||layout==='weave'&&weaveKind(t.r)?3:layout==='mixed'?(Number.isInteger(t.q)?8:4):layout==='square'?4:6
 const flat=layout==='weave'&&n===6?width*Math.sqrt(3):n===3?width/Math.sqrt(3):layout==='mixed'&&n===4?width*ratio:width
 const start=layout==='strip'&&n===3?(stripDown(t)?90:-90):layout==='weave'&&n===3?-90*weaveKind(t.r):n===3?((t.q+t.r)%2?90:-90):n===6?-30:n===4&&layout==='mixed'?45:0
 const points=Array.from({length:n},(_,i)=>{
  const a=rad(start+(i+.5)*360/n),r=flat/2/Math.cos(Math.PI/n)
  return [r*Math.cos(a),r*Math.sin(a)]
 })
 return {n,flat,start,points}
}
// A section's parts change on every height edit but their XY outlines
// only change when the field or scale changes. Share the measurement
// across those snapshots, without retaining the old part arrays.
const edgeStats=new WeakMap()
export function edgeFactor(d,parts){
 if(!d.layout)return 1/Math.sqrt(3)
 if(d.layout==='mixed')return ratio
 if(d.layout!=='voronoi')return 1
 const stats=edgeStats.get(parts)
 if(stats?.mean!=null)return stats.mean/d.width
 let sum=0,count=0
 for(const {points} of parts)for(let i=0;i<points.length;i++){
  const point=points[i],next=points[(i+1)%points.length]
  sum+=Math.hypot(point[0]-next[0],point[1]-next[1]);count++
 }
 if(!count)return 0
 const mean=sum/count
 if(stats)stats.mean=mean
 return mean/d.width
}

// A cap, printed roof and pocketed base have different marking surfaces.
// For closed panels reserve the whole seat envelope including its clearance.
export function markingConflicts(d,parts){
 if(!d.numbers||openBack(d))return [] // open cap is checked against the inner wall in wallSet
 return parts.filter(t=>{
  if(deepPrint(d))return t.printMark===null
  if(!marksInside(t,t.points))return true
  if(d.method!=='panel')return false
  const marks=markRects(t)
  return seatLocations(t,d.thickness).some(({x,y,angle})=>{
   const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
   return marks.some(([a,b,w,h])=>{
    const dx=a-x+4.05*c,dy=b-y+4.05*s
    return Math.abs(dx)<=w/2+4.05*Math.abs(c)+4.1*Math.abs(s)&&
     Math.abs(dy)<=h/2+4.05*Math.abs(s)+4.1*Math.abs(c)&&
     Math.abs(dx*c+dy*s)<=4.05+(w*Math.abs(c)+h*Math.abs(s))/2&&
     Math.abs(dy*c-dx*s)<=4.1+(w*Math.abs(s)+h*Math.abs(c))/2
   })
  })
 }).map(t=>t.i+1)
}

export function connectedSets({parts,edges}){
 const neighbors=parts.map(()=>[])
 for(const [i,j] of edges){neighbors[i].push(j);neighbors[j].push(i)}
 const seen=new Set(),groups=[]
 for(const t of parts)if(!seen.has(t.i)){
  const group=[],stack=[t.i]
  while(stack.length){
   const i=stack.pop()
   if(seen.has(i))continue
   seen.add(i);group.push(i)
   for(let j=neighbors[i].length-1;j>=0;j--)stack.push(neighbors[i][j])
  }
  groups.push(group)
 }
 return groups
}
export const connectionGroups=data=>connectedSets(data).length

export function testPair(d,{parts,edges}){
 if(['cnc','panel'].includes(d.method))return null
 let pair=null,score=Infinity
 for(const [i,j,s] of edges){
  const a=parts[i],b=parts[j]
  const cost=(a.n===b.n?1000:0)+a.h+b.h
  if(cost>=score)continue
  score=cost
  if(!a.seamDepths){pair=[a,b];continue}
  const jointDepth=a.seamDepths[a.sides.indexOf(s)]
  pair=(a.tabs.includes(s)?[a,b]:[b,a]).map(t=>({...t,jointDepth}))
 }
 return pair
}
export function minWidth(layout,d){
 return ranges(d).width[0]
}
function standardWidth(layout){
 if(layout==='mixed')return 110
 if(layout==='twelve')return 56
 if(layout==='grand')return 46
 return periodic(layout)||['triangle','weave','strip'].includes(layout)?84:44
}
// Scale only the artwork. Keep the printer, clearances and joint dimensions.
// Try the lowest usable pitch, then increase it to clear IDs and join islands.
export function miniPrint(d){
 if(!deepPrint(d)||!d.tiles.length)return null
 const start=Math.ceil(4.8/Math.min(...d.tiles.map(t=>profile(d.layout,t,1,d).flat)))
 const limit=Math.max(start,standardWidth(d.layout),d.layout==='voronoi'?84:0)
 for(let width=start;width<=limit;width+=1){
  const factor=Math.min(1,width/d.width)
  const scale=(v,min)=>Math.max(min,+(factor*v).toFixed(4))
  // Lift the whole height field if needed so valleys don't collapse together.
  const lift=Math.max(0,printPad(.5).roof+2.4-factor*Math.min(d.minimum,...d.tiles.map(t=>t.height??Infinity)))
  const height=v=>Math.min(limits.bed_z[1],+(factor*v+lift).toFixed(4))
  const doc={...d,width,integrated:d.integrated??true,printSize:'auto',minimum:height(d.minimum),maximum:height(d.maximum),
   wavelength:scale(d.wavelength,1),step:scale(d.step,0),
   bevel_width:scale(d.bevel_width,0),bevel_height:scale(d.bevel_height,.2),
   tiles:d.tiles.map(t=>t.height==null?t:{...t,height:height(t.height)})}
  if(d.increment)doc.increment=scale(d.increment,.1)
  const data=resolve(doc)
  if(connectionGroups(data)>1){
   if(d.layout!=='voronoi')break
   continue
  }
  if(!data.joint.error&&!markingConflicts(doc,data.parts).length)return doc
 }
 return null
}
// File schema is shared by custom designs and presets. Never infer it from a study.
const designFields=new Set([
 ...buildFields,...gainKeys,...Object.keys(limits),'schema_version','name','pattern','palette','fluted','numbers',
 'bevel_enabled','bevelPaused','tiles','increment','printSize','levels','layout','image','contrast','inverted','depthMix',
 'subjectLift','background','omitted','refinePhoto','curvature','sections','surfaceStep','heavyBacking',
 'photoMode','tilt','bend','abstraction','nozzle','layerHeight'
])
// Old saved files assumed a fixed 6 mm cap. Only migrate at the file/storage boundary.
export function restoreDesign(input){
 let d=validate(input?.method==='panel'&&input.stockForm===undefined?{...input,stockForm:'board'}:input)
 if(input.bevel_enabled&&!d.bevel_enabled)d={...d,bevelPaused:true}
 // Existing miniature kits without a preference used separate keys.
 if(deepPrint(d)&&!isSection(d)&&input.integrated===undefined&&resolve(d).joint.id===8)return {...d,integrated:false}
 if(d.method==='panel'&&input.capStock===undefined&&d.lid!=='miter')return {...d,capStock:6}
 return d
}
export function validate(d){
 const check=b=>{if(!b)throw Error('Invalid Hex Studio design. Check the .hex.json file.')}
 check((d?.schema_version===1&&!Object.hasOwn(d,'layout')||d?.schema_version===2&&typeof d.layout==='string'&&(periodic(d.layout)||['mixed','square','triangle','weave','strip'].includes(d.layout)))&&Object.keys(d).every(k=>designFields.has(k)||d.layout==='voronoi'&&['seed','irregularity','relief'].includes(k)))
 check(d.bevelPaused===undefined||d.bevelPaused===true&&d.method==='panel'&&['miter','inset'].includes(d.lid)&&!d.bevel_enabled)
 check(d.method===undefined||['print','cnc','panel'].includes(d.method))
 check(validBed(d))
 check(d.keySize===undefined||typeof d.keySize==='string'&&(Object.hasOwn(sizes,d.keySize)||['autoIn','autoMM'].includes(d.keySize)))
 check(d.material===undefined||typeof d.material==='string'&&Object.hasOwn(densities,d.material))
 check(d.lid===undefined||['overlay','inset','miter'].includes(d.lid))
 check(woodValid(d))
 check(d.solidMode===undefined||['manual','cnc'].includes(d.solidMode))
 check(d.printSize===undefined||['auto','original','compact'].includes(d.printSize))
 // Keep the original saved meanings: true chooses automatically, false
 // always makes loose keys. Only an explicit choice forces printed tabs.
 check(d.integrated===undefined||typeof d.integrated==='boolean'||d.integrated==='builtin')
 check(d.printJoint===undefined||['standard','deep'].includes(d.printJoint))
 check(d.increment===undefined||Number.isFinite(d.increment)&&d.increment>=.1&&d.increment<=600&&d.levels===undefined&&d.step===0)
 check(d.levels===undefined||Number.isInteger(d.levels)&&d.levels>=2&&d.levels<=24&&d.step===0)
 check(d.capStock===undefined||d.capStock==='wall'||Number.isFinite(d.capStock)&&d.capStock>=1&&d.capStock<=24)
 check(d.keyStock===undefined||['wall','six'].includes(d.keyStock)||Number.isFinite(d.keyStock)&&d.keyStock>=1&&d.keyStock<=24)
 check(d.slotFit===undefined||['auto','inch','metric','stock'].includes(d.slotFit))
 check(d.stockForm===undefined||['board','sheet'].includes(d.stockForm))
 for(const value of [d.boardWidth,d.boardLength])check(value===undefined||Number.isFinite(value)&&value>0&&value<=1e5)
 check(d.sheetMode===undefined||['saw','cnc'].includes(d.sheetMode))
 check(d.cncProfile===undefined||typeof d.cncProfile==='string'&&(d.cncProfile==='custom'||Object.hasOwn(machines,d.cncProfile)))
 for(const v of [d.cncX,d.cncY,d.cncZ])check(v===undefined&&d.cncProfile!=='custom'||Number.isFinite(v)&&v>0&&v<=1e5)
 check(d.wrap===undefined||typeof d.wrap==='boolean')
 check(d.cncGap===undefined||Number.isFinite(d.cncGap)&&d.cncGap>=0&&d.cncGap<=300)
 for(const value of [d.kerf,d.bit])check(value===undefined||Number.isFinite(value)&&value>=.1&&value<=30)
 check(d.join===undefined||['straight','butterfly'].includes(d.join)||rimJoin(d.join))
 check(d.method!=='panel'||!rimJoin(d.join)||d.plate===false)
 check(d.plate===undefined||typeof d.plate==="boolean")
 check(d.thickness===undefined||Number.isFinite(d.thickness)&&d.thickness>=1&&d.thickness<=24)
 if(d.layout==='voronoi'){
  if(d.relief!==undefined)check(d.seed===undefined&&d.irregularity===undefined&&validRelief(d.relief))
  if(d.seed!==undefined)check(Number.isInteger(d.seed)&&d.seed>=1&&d.seed<2147483647)
  if(d.irregularity!==undefined)check(Number.isFinite(d.irregularity)&&d.irregularity>=0&&d.irregularity<=100)
 }
 check(d.image===undefined||!d.relief&&validImage(d.image))
 const image=imageOf(d)
 check(d.sections===undefined||image&&typeof d.sections==='boolean'&&(!d.sections||isSection(d)))
 check(d.heavyBacking===undefined||image&&typeof d.heavyBacking==='boolean')
 check(d.surfaceStep===undefined||image&&[1,2,4].includes(d.surfaceStep))
 check(d.refinePhoto===undefined||image&&typeof d.refinePhoto==='boolean')
 for(const k of gainKeys)check(d[k]===undefined||image?.depthVersion===2&&Number.isInteger(d[k])&&d[k]>=0&&d[k]<=gainLimit(k))
 check(d.depthMix===undefined||image&&Number.isInteger(d.depthMix)&&d.depthMix>=0&&d.depthMix<=100&&
  (d.depthMix===0||image.depth!==undefined))
 check(d.subjectLift===undefined||image?.mask&&Number.isInteger(d.subjectLift)&&d.subjectLift>=-100&&d.subjectLift<=100)
 check(d.background===undefined||image?.mask&&Number.isInteger(d.background)&&d.background>=0&&d.background<=100)
 check(d.contrast===undefined||image&&Number.isInteger(d.contrast)&&d.contrast>=25&&d.contrast<=250)
 check(d.inverted===undefined||image&&typeof d.inverted==='boolean')
 check(d.curvature===undefined||image&&Number.isInteger(d.curvature)&&d.curvature>=0&&d.curvature<=100)
 check(d.photoMode===undefined||image&&d.photoMode==='sculpted'&&d.curvature===100)
 for(const k of ['tilt','bend','abstraction'])check(d[k]===undefined||image&&Number.isInteger(d[k])&&d[k]>=0&&d[k]<=(k==='abstraction'?100:200))
 check(d.nozzle===undefined||nozzleSizes.includes(d.nozzle))
 check(d.layerHeight===undefined||layerSizes.includes(d.layerHeight))
 check(typeof d.name==='string'&&d.name.trim()&&d.name.length<=80&&(patterns.includes(d.pattern)||d.relief&&!image&&d.pattern==='Terrain'||image&&d.pattern==='Image')&&typeof d.palette==='string'&&Object.hasOwn(palettes,d.palette))
 const bounds=ranges(d)
 for(const [k,[a,b]] of Object.entries(bounds))check(Number.isFinite(d[k])&&d[k]>=a&&d[k]<=b)
 for(const k of ['numbers','bevel_enabled','fluted'])check(typeof d[k]==='boolean')
 check(d.width>=minWidth(d.layout,d))
 check(d.minimum<=d.maximum&&Array.isArray(d.tiles)&&d.tiles.length<=tileBudget(d))
 let all=d.tiles
 if(d.omitted!==undefined){
  check(image?.mask&&Array.isArray(d.omitted)&&d.omitted.length+d.tiles.length<=tileBudget(d))
  all=d.tiles.slice()
  let last=-1
  for(const item of d.omitted){
   check(Array.isArray(item)&&item.length===2)
   const [index,tile]=item
   check(Number.isInteger(index)&&index>last&&index<d.tiles.length+d.omitted.length)
   last=index
   all.push(tile)
  }
 }
 const used=new Set()
 const field=d.relief?.field?periodic(d.layout,d):null
 for(const t of all){
  check(t&&Object.keys(t).every(k=>['q','r','height'].includes(k))&&[t.q,t.r].every(v=>Number.isFinite(v)&&Number.isInteger(v*(d.layout==='mixed'?2:1)))&&(d.sections?sectionAddress(t,d.relief?.field,d.layout):inRange(t,d.relief?.field)))
  check(t.height==null||Number.isFinite(t.height)&&t.height>=bounds.minimum[0]&&t.height<=bounds.maximum[1])
  check(Number.isInteger(t.q-t.r))
  if(field)check(field.enabled(t))
  if(d.layout==='strip')check(t.r%2!==0||stripDown(t))
  if(d.layout==='weave')check((t.q-t.r)%2===0)
  const id=key(t)
  check(!used.has(id));used.add(id)
 }
 if(d.method==='panel'&&d.capStock===undefined)d={...d,capStock:'wall'}
 if(d.method==='panel'&&d.thickness===undefined)d={...d,thickness:3}
 if(d.method==='panel'&&['miter','inset'].includes(d.lid)&&d.bevel_enabled)d={...d,bevel_enabled:false}
 // Accept older files but upgrade shallow sockets on the next print export.
 if(d.method!=='panel'&&d.method!=='cnc'&&d.printJoint!=='deep')d={...d,printJoint:'deep'}
 if(deepPrint(d)&&d.integrated===undefined)d={...d,integrated:true}
 return d.fluted?{...d,fluted:false}:d
}
export const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]
export const key=t=>t.q+','+t.r
export const xy=({q,r},w,layout,settings)=>periodic(layout,settings)?periodic(layout,settings).position({q,r}).map(x=>x*w):layout==='strip'?stripXY({q,r},w):layout==='weave'?[q*w,-r*w/Math.sqrt(3)]:layout==='triangle'?[q*w/2,-(r+((q+r)%2?1:2)/3)*w*Math.sqrt(3)/2]:layout?[q*w,-r*w]:[q*w*Math.sqrt(3)/2,-(r+q/2)*w]
export const rad=a=>a*Math.PI/180
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const gradientPalette=name=>palettes[name].length>1
export function blend(stops,f){
 const u=clamp(f,0,1)*(stops.length-1),i=Math.min(Math.floor(u),stops.length-2)
 const a=parseInt(stops[i].slice(1),16),b=parseInt(stops[i+1].slice(1),16)
 return '#'+[16,8,0].map(shift=>{
  const x=(a>>shift)&255,y=(b>>shift)&255
  return Math.round(x+(y-x)*(u-i)).toString(16).padStart(2,'0')
 }).join('')
}
export function neighborOffsets(d,t,shape=profile(d.layout,t,d.width,d)){
  const grid=periodic(d.layout,d)
  return grid?grid.faces[grid.index(t)].offsets:d.layout==='strip'?stripNeighbors(t):d.layout==='weave'?(shape.n===6?weaveOffsets:shape.start===90?[[0,-2],[-1,1],[1,1]]:[[0,2],[1,-1],[-1,-1]]):shape.n===3?(shape.start===90?[[0,-1],[-1,0],[1,0]]:[[0,1],[1,0],[-1,0]]):d.layout?shape.points.map((_,i)=>{const a=rad(shape.start+i*360/shape.n),m=d.layout==='mixed'&&Math.abs(Math.sin(a)*Math.cos(a))>.1?.5:1;return [Math.sign(Math.round(Math.cos(a)))*m,-Math.sign(Math.round(Math.sin(a)))*m]}):dirs
}
export function heightLevels({minimum,maximum,levels,increment}){
 if(increment){
  // Retain a uniform pitch. Never add a shortened last interval.
  const count=Math.floor((maximum-minimum)/increment+1e-9)+1
  return Array.from({length:count},(_,i)=>+(minimum+i*increment).toFixed(4))
 }
 if(!levels)return []
 return Array.from({length:levels},(_,i)=>+(minimum+(maximum-minimum)*i/(levels-1)).toFixed(4))
}
// A photographic mosaic can have tens of thousands of cells. Cache in
// layout units so scaling and height edits don't rebuild the graph or
// integrate every photograph channel over every cell on every frame.
const fieldsByTiles=new WeakMap()
function sectionCells(d){
 const {tiles,layout,seed,irregularity,relief}=d
 const old=fieldsByTiles.get(tiles)
 const params=[layout,seed,irregularity,relief,tiles.length]
 if(old&&params.every((v,i)=>v===old.params[i])&&old.cells.every((p,i)=>p.q===tiles[i].q&&p.r===tiles[i].r))return old
 const geometry=imageGeometry(d),idx=new Map(),edges=[]
 const cells=tiles.map((t,i)=>{
  idx.set(key(t),i)
  const [x,y]=geometry.center(t)
  return {x,y,q:t.q,r:t.r,i,shape:geometry.shape(t),sides:[]}
 })
 for(const p of cells)p.shape.offsets.forEach((offset,s)=>{
  if(!offset)return
  const j=idx.get((p.q+offset[0])+','+(p.r+offset[1]))
  if(j!=null){p.sides.push(s);if(j>p.i)edges.push([p.i,j,s])}
 })
 // Match the custom section mesher's target spacing on the longest
 // edge. Width alone is not an edge length for mixed or irregular grids.
 let longest=0
 for(const {shape} of cells){
  let a=shape.points.at(-1)
  for(const b of shape.points){
   longest=Math.max(longest,(b[0]-a[0])**2+(b[1]-a[1])**2)
   a=b
  }
 }
 const result={params,cells,edges,longest:Math.sqrt(longest)}
 fieldsByTiles.set(tiles,result)
 return result
}

// On import these samples were already integrated over the same polygons
// by the preview worker. Keep only the populated channels. In particular
// its placeholder for untouched detail is rounded to Float32, while an
// absent channel in the model has an exact neutral value of 128/255.
export function primeSectionSamples(d,{values,accents,layers,cut}){
 if(!isSection(d))return
 const flags=cut?.flags
 if(flags?cut.count!==d.tiles.length||flags.length*4!==values.length:values.length!==4*d.tiles.length)return
 const image=imageOf(d),refine=d.refinePhoto
 const channel=(offset,source=values,stride=4)=>{
  const out=new Float32Array(d.tiles.length)
  for(let i=0,j=0;i<source.length/stride;i++)if(!flags?.[i])out[j++]=source[stride*i+offset]
  return out
 }
 function band(source){
  if(!refine)return
  return source&&flags?channel(0,source,1):source
 }
 const cache=sectionCells(d)
 cache.samples={
  frame:[...image.frame,image.w,image.h],version:image.depthVersion,
  pixels:image.pixels,depthSource:image.depth,maskSource:image.mask,detailSource:image.detail,
  bright:channel(0),depth:image.depth&&channel(1),mask:image.mask&&channel(2),detail:image.detail&&channel(3),
  accent:band(accents),form:band(layers[0]),broad:band(layers[1])
 }
}

// Subject and brush edits change a single plane. Sampling all seven
// again would also recalculate the expensive depth bands unnecessarily.
function sectionSamples(cache,image,d){
 const {cells}=cache
 const {refinePhoto:refine,depthMix:mix=0,formGain=100,structureGain=100,textureGain=100}=d
 const blend=refine&&mix>0&&mix<100,contours=blend&&image.depthVersion===2
 const frame=[...image.frame,image.w,image.h]
 const last=cache.samples
 const sample=read=>{
  if(!read)return
  const values=new Float32Array(cells.length)
  for(const p of cells)values[p.i]=cellValue(read,p.x,p.y,p.shape.points)
  return values
 }
 const planes=last&&frame.every((v,i)=>v===last.frame[i])?last:{frame}
 const lightChanged=planes.pixels!==image.pixels,depthChanged=planes.depthSource!==image.depth
 if(lightChanged){
  planes.bright=undefined
  planes.pixels=image.pixels
 }
 if(depthChanged){
  planes.depth=undefined
  planes.depthSource=image.depth
 }
 if(lightChanged||depthChanged||planes.version!==image.depthVersion){
  planes.accent=planes.form=planes.broad=undefined
  planes.version=image.depthVersion
 }
 // Integrate only layers that can affect the current mix. V2 uses local
 // light instead of absolute brightness. Its form and broad-light terms
 // cancel at neutral gain, so defer them until a band is adjusted.
 if(mix<100&&!contours)planes.bright??=sample(imageSampler(image))
 if(mix)planes.depth??=sample(imageSampler(image,100))
 if(blend&&planes.accent===undefined)planes.accent=sample(accentSampler(image))??null
 const form=contours&&!planes.form&&(formGain!==100||structureGain!==100)
 const broad=contours&&!planes.broad&&(structureGain!==100||textureGain!==100)
 if(form||broad){
  const bands=bandSamplers(image)
  if(form)planes.form=sample(bands[0])
  if(broad)planes.broad=sample(bands[1])
 }
 if(planes.maskSource!==image.mask){
  planes.mask=sample(maskSampler(image))
  planes.maskSource=image.mask
 }
 if(planes.detailSource!==image.detail){
  planes.detail=sample(detailSampler(image))
  planes.detailSource=image.detail
 }
 cache.samples=planes
 return planes
}

function steppedHeight(value,minimum,step){
 const count=(value-minimum)/step
 return Number.isFinite(count)?minimum+Math.round(count)*step:value
}
function resolveSections(d){
 const image=imageOf(d),cache=sectionCells(d),{cells,edges}=cache
 const {width,minimum,maximum,tiles}=d
 const {bright,depth,mask,detail,accent,form,broad}=sectionSamples(cache,image,d)
 const bands=heightLevels(d),amount=(d.depthMix||0)/100,contours=image.depthVersion===2&&d.refinePhoto
 // Respect the requested print pitch up to a bounded preview mesh. A
 // shared fan has four triangles per square per subdivision squared.
 const target=Math.ceil(cache.longest*width/(d.surfaceStep||2)-1e-5)
 const limit=Math.floor(Math.sqrt(65536/Math.max(1,tiles.length)))
 const steps=d.refinePhoto?Math.max(1,Math.min(24,target,limit)):
  Math.max(1,Math.min(24,Math.floor(Math.sqrt(32768/Math.max(1,tiles.length)))))
 const surface=d.curvature?photoSampler(d,image,steps,cache):null
 const pal=palettes[d.palette],colors=new Array(512)
 if(cache.scale!==width){
  const forms=new Map()
  for(const cell of cells){
   const {shape}=cell
   let points=forms.get(shape)
   if(!points){
    points=shape.points.map(([a,b])=>[a*width,b*width])
    forms.set(shape,points)
   }
   cell.points=points
  }
  cache.scale=width
  cache.edgeStats={}
  cache.footprint={}
 }
 const parts=cells.map(({shape,x,y,i,sides,points})=>{
  const tile=tiles[i]
  const signal=!amount?bright[i]:amount===1?depth[i]:
   contours||d.refinePhoto&&accent?mixValue(bright?.[i],depth[i],d.depthMix,accent?.[i],contours,d,form?.[i],broad?.[i]):
   bright[i]*(1-amount)+depth[i]*amount
  const tone=toneValue(d,signal,mask?.[i],detail?.[i])
  let h=minimum+(maximum-minimum)*tone
  if(d.increment)h=bands[clamp(Math.round((h-minimum)/d.increment+1e-10),0,bands.length-1)]
  else if(bands.length)h=bands[Math.round(tone*(bands.length-1))]
  else if(d.step)h=steppedHeight(h,minimum,d.step)
  h=tile.height??+clamp(h,minimum,maximum).toFixed(4)
  const f=tile.height==null?tone:clamp(.5+(h-(minimum+maximum)/2)/Math.max(12,maximum-minimum),0,1)
  const bin=Math.round(f*511),color=pal.length===1?pal[0]:colors[bin]??=blend(pal,bin/511)
  const t={...tile,x:x*width,y:y*width,n:shape.n,start:shape.start,flat:shape.flat*width,points,h,sides,i,color}
  if(surface){t.nominal=h;t.face=surface(t);t.h=t.face.high}
  return t
 })
 reuseFootprint(parts,cache.footprint)
 if(d.layout==='voronoi')edgeStats.set(parts,cache.edgeStats)
 return {parts,edges,width,sections:true,joint:{id:8,depth:6},layout:d.layout,seed:d.seed,irregularity:d.irregularity,
  ...(d.relief&&{relief:d.relief}),...(d.image&&{image:d.image})}
}

const sculptLevels=[1,2/3,5/12,19/24,1/8,7/24,0]
// Pick the height function once. Photo edits, for example, need no
// angular projections, radii or trigonometry from the wave patterns.
function patternSignal(d,coords){
 const {pattern,tiles,angle,wavelength,phase}=d
 const n=tiles.length
 if(pattern==='Level')return ()=>0
 if(pattern==='Staircase')return i=>1-i/Math.max(1,n-1)
 if(pattern==='Sculpted')return i=>sculptLevels[i%sculptLevels.length]
 if(pattern==='Terrain'){
  const read=d.relief?.field?periodic(d.layout,d).elevation:t=>d.relief.heights[reliefIndex(t)]
  return i=>read(tiles[i])
 }
 if(pattern==='Crown'){
  const grid=periodic(d.layout,d)
  const rr=tiles.map(({q,r},i)=>grid?Math.hypot(...coords[i]):d.layout?Math.hypot(q-d.crown_q,r-d.crown_r):
   Math.max(Math.abs(q-d.crown_q),Math.abs(r-d.crown_r),Math.abs(q+r-d.crown_q-d.crown_r)))
  const maxRadius=Math.max(1,...rr)
  return i=>1-rr[i]/maxRadius
 }
 const k=2*Math.PI/wavelength,p=rad(phase),c=Math.cos(rad(angle)),s=Math.sin(rad(angle))
 const along=i=>coords[i][0]*c+coords[i][1]*s
 if(pattern==='Tide')return i=>.5+.5*Math.sin(p+k*along(i))
 if(pattern==='Gradient'){
  const projected=coords.map((_,i)=>along(i))
  const lo=Math.min(...projected),span=Math.max(...projected)-lo
  return i=>span>1e-9?(projected[i]-lo)/span:.5
 }
 const mean=i=>coords.reduce((a,p)=>a+p[i],0)/n
 const cx=mean(0),cy=mean(1)
 if(pattern==='Dunes')return i=>{
  const u=along(i)-cx*c-cy*s,v=(coords[i][1]-cy)*c-(coords[i][0]-cx)*s
  return .5+.5*Math.cos(k*u+p+1.45*Math.sin(k*v*.67))
 }
 return i=>{
  const x=coords[i][0]-cx,y=coords[i][1]-cy,radius=Math.hypot(x,y)
  if(pattern==='Ripple')return .5+.5*Math.cos(k*radius+p)
  return radius>1e-6?.5+.5*Math.sin(k*radius-2*Math.atan2(y,x)+p):.5
 }
}

export function resolve(d){
 if(isSection(d))return resolveSections(d)
 const bands=heightLevels(d)
 const image=d.pattern==='Image'&&imageOf(d)
 const read=image&&tileSignal(image,d)
 const mask=image&&maskSampler(image)
 const detail=image&&detailSampler(image)
 const surface=image&&deepPrint(d)&&d.curvature?photoSampler(d,image):null
 const {tiles,width,minimum,maximum,pattern,step}=d
 const ids=new Map(tiles.map((t,i)=>[key(t),i])),edges=[]
 const coords=tiles.map(t=>xy(t,width,d.layout,d))
 const signal=!image&&patternSignal(d,coords)
 const parts=tiles.map((t,i)=>{
  const [X,Y]=coords[i]
  const shape=profile(d.layout,t,width,d)
  const f=read?toneValue(d,read(X/width,Y/width,shape.points,width),
   mask&&cellValue(mask,X/width,Y/width,shape.points,width),
   detail&&cellValue(detail,X/width,Y/width,shape.points,width)):signal(i)
  let h=minimum+(maximum-minimum)*f
  if(d.increment)h=bands[clamp(Math.round((h-minimum)/d.increment+1e-10),0,bands.length-1)]
  else if(bands.length)h=bands[Math.round(clamp(f,0,1)*(bands.length-1))]
  else if(step)h=steppedHeight(h,minimum,step)
  h=t.height??+clamp(h,minimum,maximum).toFixed(4)
  const sides=[]
  // Voronoi connection selection below uses the actual edge indices.
  if(d.layout!=='voronoi')neighborOffsets(d,t,shape).forEach(([q,r],s)=>{
   const j=ids.get((t.q+q)+','+(t.r+r))
   if(j!=null){sides.push(s);if(j>i)edges.push([i,j,s])}
  })
  // Use the continuous pattern before height quantization. Moving either
  // bound must never reclassify the whole field when one tile rounds up.
  const fraction=t.height==null?(pattern==='Level'?.5:f):
   .5+(t.height-(minimum+maximum)/2)/Math.max(12,maximum-minimum)
  const pal=palettes[d.palette]
  const color=gradientPalette(d.palette)?blend(pal,fraction):pal[0]
  const part={...t,...shape,x:X,y:Y,h,sides,i,color}
  if(surface){
   part.nominal=h
   part.face=surface(part)
   part.h=part.face.high
  }
  return part
 })
 const small=deepPrint(d)&&(width<standardWidth(d.layout)||parts.some(t=>needsCompact(d,t)))
 // A tab's fixed 4 mm reach and ramp require the 8 mm butterfly profile.
 // Use it for seam selection as well as the finished joint at any scale.
 // A refined patch may be tiny even on a large sculpture. Keep the same
 // compact sockets as the spacing grows through the standard-size cutoff.
 const refined=d.relief?.field===3&&parts.some(t=>t.r>200)
 const compact=deepPrint(d)&&(small||refined||d.printSize==='compact'||d.integrated==='builtin')
 let links=d.layout==='voronoi'?connect(parts,width,periodic(d.layout,d),uKey(d)?fork(d):null,compact):edges
 const joint=d.method==='cnc'?selectKey(d,parts):deepPrint(d)?{id:compact?8:printLength(d,parts)}:undefined
 const engraving=engravingProfile(d,parts)
 if(engraving)for(const t of parts)t.engraving=engraving
 const stockIssue=!deepPrint(d)&&parts.find(t=>d.bevel_enabled&&d.bevel_width&&(t.h<=d.bevel_height||t.flat<=2*d.bevel_width))
 const buildIssue=stockIssue?'Tile '+(stockIssue.i+1)+' is too small for this bevel. Reduce the bevel in Shape.':
  d.method==='panel'?panelPocketIssue(d,parts):d.method==='cnc'&&d.numbers&&parts.some(t=>t.h<=(engraving?.depth??.6)+(d.bevel_enabled?d.bevel_height:0))?'Increase height for the recessed numbers.':undefined
 if(joint)for(const t of parts)t.resolvedKey=joint.id
 let tabPairs
 if(deepPrint(d)){
  let issue=printProblem(d,parts,joint.id)
  // Keep all previously working kits (including their tab directions).
  // Only retry a failed fit. A single socket per new tile can be enough.
  if(compact&&d.integrated!==false&&parts.length>1&&parts.every(t=>t.flat>4.8)&&
   (issue?.field==='r-width'||d.layout==='voronoi'&&connectionGroups({parts,edges:links})>1)){
   const plan=directedTabs(parts,t=>neighborOffsets(d,t,t),minimumSeam(true))
   if(plan){
    links=plan.edges
    issue=printProblem(d,parts,joint.id,true)
    if(!issue)tabPairs=assignTabs(parts,links,plan.order)
   }
  }
  if(issue){joint.error=issue.message;joint.problem=issue}
 }
 if(compact&&d.integrated!==false&&!joint.error&&links.length){
  tabPairs??=assignTabs(parts,links)
  joint.integrated=true
 }
 if(deepPrint(d)&&!joint.error)resolvePrintJoints(d,parts,joint,tabPairs)
 if(deepPrint(d)&&d.numbers&&!joint.error){
  for(const t of parts){
   const placement=t.face?rimID(t):printMark(t,d)
   if(placement!==undefined)t.printMark=placement
  }
 }
 const buildField=stockIssue?(stockIssue.h<=d.bevel_height?'r-bevel_height':'r-bevel_width'):d.method==='panel'?'r-width':'r-minimum'
 return {parts,edges:links,joint,buildIssue,buildField,width:d.width,layout:d.layout,seed:d.seed,irregularity:d.irregularity,...(d.relief&&{relief:d.relief}),...(d.image&&{image:d.image})}
}

export function meshKey(d,t){
 // Two crops can give a tile the same bounds but opposite curvature.
 // Topology and XY follow from the profile, bevel and sample count.
 const relief=t.face?'/rim/'+(t.face.bevel?[t.face.bevel.width,t.face.bevel.height].join(',')+'/':'')+t.face.points.map(p=>Math.fround(p[2])).join(','):''
 const tabs=[t.tabs?'built-in:'+t.tabs.join(','):'loose',t.jointDepth,t.seamDepths,t.widePad].join(':')+relief
 const mark=!d.numbers?'':t.engraving?t.engraving.angle+'@'+t.engraving.depth:
  t.printMark===undefined?'':JSON.stringify(t.printMark)
 return [tabs,mark,d.method==='panel'?capSize(d):'',d.forkLimit,d.keyStock,d.slotFit,d.sheetMode,d.bit,t.resolvedKey,d.join,d.lid,d.method,d.plate,d.thickness,d.layout,d.seed,d.irregularity,t.q,t.r,JSON.stringify(t.joints),t.n,t.start,d.numbers?t.i:'',t.flat,t.h,t.sides.join(','),d.numbers,d.bevel_enabled,d.bevel_width,d.bevel_height].join('/')+(d.relief?'/'+JSON.stringify(t.points):'')
}
