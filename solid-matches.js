// Solve from an outside face, before adding an optional crown. All matches
// are measured on the actual zero-gap panel outlines. A positive seam gap
// would take material off the requested edge, so it is never carried over.
import {solidCatalog,solidEdgeRatio,solidGeometry} from './solid-geometry.js'
import {solidLimits} from './solid-project.js'
import {validScalene} from './solid-scalene.js'
import {minimumAltitude} from './solid-ring.js'
import {samePanelOutline as congruent} from './panel-topology.js'

const pi=Math.PI,rad=pi/180
const degree=r=>r/rad
export const diamondAngles=Object.freeze([degree(Math.atan2(2,1)),degree(2*Math.atan(Math.SQRT1_2)),90])
const regularNames=['','','','Triangle','Square','Pentagon','Hexagon','Heptagon','Octagon','Nonagon','Decagon','Hendecagon','Dodecagon']
const range=(value,[lo,hi])=>Number.isFinite(value)&&value>=lo&&value<=hi
const close=(a,b)=>Math.abs(a-b)<1e-8
const clamp=(v,[lo,hi])=>Math.max(lo,Math.min(hi,v))
const keyFor=({kind,sides,aspect,angle,apex,altitude})=>[kind,sides,aspect,angle,apex,altitude].join('/')
const spec=new Map(solidCatalog.map(s=>[s.id,s]))

// Unfold one of the kites, keeping the pole at (0,0). Both shoulders
// are cos(π/n) along the diagonal and sin(π/n) either side of it,
// measured in ring radii. The tilt stretches only their axial distance.
const tilt=(sides,ratio)=>Math.hypot(1,2*ratio/(1+Math.cos(pi/sides)))
export const kiteAngle=(sides,ratio)=>degree(2*Math.atan(Math.tan(pi/sides)/tilt(sides,ratio)))
function kiteCandidate(input,sides){
 const target=kiteAngle(input.sides,input.ratio),slant=Math.tan(pi/sides)/Math.tan(target*rad/2)
 const h=.5*(1+Math.cos(pi/sides))*Math.sqrt(Math.max(0,slant**2-1))
 const ratio=sides===input.sides?input.ratio:clamp(h,solidLimits.aspect)
 const angle=kiteAngle(sides,ratio)
 return {sides,ratio,angle,sameAngle:close(angle,target)}
}

function outlineFor({shape,edge,angle,ratio,sides,apex,altitude}){
 if(shape==='free')return [[0,0],[edge,0],[edge*apex,edge*altitude]]
 if(shape==='triangle')return [[-edge/2,0],[edge/2,0],[0,edge/(2*Math.tan(angle*rad/2))]]
 if(shape==='rectangle')return [[0,0],[edge,0],[edge,edge*ratio],[0,edge*ratio]]
 if(shape==='diamond'){
  const x=edge*Math.cos(angle*rad),y=edge*Math.sin(angle*rad)
  return [[0,0],[edge,0],[edge+x,y],[x,y]]
 }
 if(shape==='kite'){
  const a=pi/sides,h=tilt(sides,ratio),w=Math.sin(a),y=h*Math.cos(a)
  const k=edge/Math.hypot(w,y)
  return [[0,0],[w*k,y*k],[0,h*k],[-w*k,y*k]]
 }
 const r=edge/(2*Math.sin(pi/sides))
 return Array.from({length:sides},(_,i)=>{
  const a=(2*i-1)*pi/sides
  return [r*Math.sin(a),-r*Math.cos(a)]
 })
}

// A small bounded cache for immutable model previews. During a drag the
// fixed alternatives often stay the same as the selected angle varies.
const cache=new Map()
function preview(settings){
 const key=[keyFor(settings),settings.size,settings.thickness].join('/')
 if(cache.has(key)){
  const model=cache.get(key)
  cache.delete(key);cache.set(key,model)
  return model
 }
 let model
 try{model=solidGeometry(settings)}
 catch(error){
  if(!error.message.includes('miters meet'))throw error
  return null
 }
 if(cache.size>=32)cache.delete(cache.keys().next().value)
 cache.set(key,model)
 return model
}

export function solidMatches({shape='diamond',edge=63.5,angle=shape==='diamond'?diamondAngles[0]:60,
 ratio=1,sides=5,thickness=3.175,apex=.34,altitude=1.08}={}){
 if(!Number.isFinite(edge)||edge<=0)throw Error('Enter a positive edge length.')
 if(!range(thickness,solidLimits.thickness))throw Error('Check the stock thickness.')
 if(!['diamond','triangle','rectangle','regular','kite','free'].includes(shape))throw Error('Choose the shape of one face.')
 if(shape==='free'&&!validScalene(apex,altitude))throw Error('Keep the triangle tip above the arc.')
 if(shape==='diamond'&&!range(angle,[30,90]))throw Error('Choose a diamond angle between 30° and 90°.')
 if(shape==='triangle'&&!range(angle,[15,120]))throw Error('Choose a top angle between 15° and 120°.')
 if(shape==='rectangle'&&!range(ratio,[.35,3]))throw Error('Choose a height ratio between 0.35 and 3.')
 if(shape==='kite'&&!range(ratio,solidLimits.aspect))throw Error('Choose a height ratio between 0.35 and 2.')
 if((shape==='regular'||shape==='kite')&&(!Number.isInteger(sides)||!range(sides,solidLimits.sides)))throw Error('Choose 3 to 12 sides.')
 const input={shape,edge,angle,ratio,sides,apex,altitude}
 const outline=outlineFor(input)
 const exact=[],mixed=[],near=[],seen=new Set()
 function offer(kind,params={},adjust={},width=edge){
  const item=spec.get(kind),{aspect,sides,angle:slant}=params
  if(aspect!==undefined&&!range(aspect,solidLimits.aspect))return
  const size=width/solidEdgeRatio(kind,item.trim,sides,aspect,slant,params.apex,params.altitude)
  if(size<solidLimits.size[0]-1e-8||size>solidLimits.size[1]+1e-8)return
  const settings={kind,...params,size:clamp(size,solidLimits.size),gap:0,thickness}
  if(item.trim)settings.trim=item.trim
  const key=keyFor(settings)
  if(seen.has(key))return
  const delta=adjust.sides!==undefined?adjust.sides-input.sides:
   adjust.angle!==undefined?adjust.angle-angle:adjust.ratio!==undefined?adjust.ratio-ratio:0
  const changed=!close(delta,0)
  const expected=changed?outlineFor({...input,...adjust}):outline
  const model=preview(settings)
  if(!model)return
  const fits=new Map()
  let count=0,group
  for(const f of model.faces){
   if(!fits.has(f.group)){
    const panel=f.cutOutline??f.outline
    // A reflection is another cutting pattern, even though all three
    // lengths agree. Only the ring solver pairs a face with its mirror.
    fits.set(f.group,congruent(expected,panel)||kind==='triangle-ring'&&congruent(expected,panel.slice().reverse()))
   }
   if(fits.get(f.group)){group??=f.group;count++}
  }
  if(!count)return
  const name=kind==='triangle-ring'?sides+' around each tip':
   sides?regularNames[sides].replace(/gon$/,'gonal').replace(/^Triangle$/,'Triangular')+' '+item.name.toLowerCase():item.name
  const total=model.faces.length
  const groups=[...fits.keys()].filter(key=>fits.get(key)).sort()
  const match={name,settings,count,total,group,groups,dimensions:model.dimensions,model,...adjust,delta:changed?delta:0}
  if(changed)near.push(match)
  else if(count===total)exact.push(match)
  else mixed.push(match)
  seen.add(key)
 }
 const triangle=shape==='triangle'
 if(shape==='free'){
  if(close(apex,.5)&&close(altitude,Math.sqrt(3)/2)){
   // The free editor measures the tip from the left corner. Keep that
   // origin even when we can also use all the regular triangle matches.
   return {...solidMatches({shape:'triangle',angle:60,edge,thickness}),outline}
  }
  offer('disphenoid',{apex,altitude})
  for(let n=4;n<=12;n+=2){
   if(altitude>=minimumAltitude(apex,n))offer('triangle-ring',{apex,altitude,sides:n})
  }
 }
 const square=shape==='diamond'&&close(angle,90)||shape==='rectangle'&&close(ratio,1)
 const regular=shape==='regular'?sides:triangle&&close(angle,60)?3:square?4:0
 if(shape==='kite'){
  for(let n=3;n<=12;n++){
   const candidate=kiteCandidate(input,n)
   offer('trapezohedron',{sides:n,aspect:candidate.ratio},candidate)
  }
  // Three kites at a pole give four equal sides. Include alternate
  // all-diamond shells without repeating this same six-panel shape.
  if(sides===3){
   const a=kiteAngle(sides,ratio),acute=Math.min(a,180-a)
   if(a>90&&!close(a,90))offer('rhombohedron',{angle:acute})
   if(a<90&&!close(a,90)&&a>=60.5)offer('oblate-rhombohedron',{angle:a})
   if(close(acute,diamondAngles[0]))for(const kind of ['rhombic-triacontahedron','golden-dodecahedron','golden-icosahedron'])
    offer(kind)
   if(close(acute,diamondAngles[1]))offer('rhombic-dodecahedron')
  }
 }
 if(shape==='diamond'){
  offer('rhombic-triacontahedron',{},{angle:diamondAngles[0]})
  offer('rhombic-dodecahedron',{},{angle:diamondAngles[1]})
  if(!square)offer('rhombohedron',{angle},{angle})
  if(!square&&angle>=60.5)offer('oblate-rhombohedron',{angle},{angle})
  offer('golden-dodecahedron',{},{angle:diamondAngles[0]})
  offer('golden-icosahedron',{},{angle:diamondAngles[0]})
  offer('cube',{},{angle:90})
 }
 if(shape==='rectangle')offer('cube',{},{ratio:1})
 if(triangle)for(const kind of ['tetrahedron','octahedron','icosahedron'])offer(kind,{},{angle:60})
 if(regular){
  // For each uniformly truncated solid, both family outlines share the
  // same side length. Only offer bodies that contain the requested n-gon.
  for(const item of solidCatalog){
   if(item.family==='Custom'||item.family==='Diamonds')continue
   const n=2*item.edges/item.faces
   if(item.family==='Platonic'&&n!==regular)continue
   if(item.family!=='Platonic'&&!mixedSides[item.id]?.includes(regular))continue
   offer(item.id)
  }
  // A regular end face leaves the barrel height free. Start with equal
  // height and ring diameter and let the user change the aspect later.
  for(const kind of ['prism','antiprism'])offer(kind,{sides:regular,aspect:1})
 }
 if(triangle||regular===3){
  const apex=triangle?angle:60
  for(let n=3;n<=12;n++){
   // R = b/(2 sin(π/n)). Equal leg L = b/(2 sin(apex/2)).
   // For a bipyramid L² = R² + (height/2)². For an antiprism
   // L² = [2R sin(π/2n)]² + height². Aspect = height/(2R).
   const s=Math.sin(pi/n),leg=s/Math.sin(apex*rad/2)
   const h=Math.sqrt(leg*leg-1)
   if(Number.isFinite(h)&&h>=.35-1e-10&&h<=2+1e-10){
    if(!(regular&&n===4))offer('bipyramid',{sides:n,aspect:clamp(h,solidLimits.aspect)})
   }else if(triangle&&!regular&&n===3&&!(h>.35)){
    const corrected=degree(2*Math.asin(s/Math.hypot(1,.35)))
    offer('bipyramid',{sides:n,aspect:.35},{angle:corrected})
   }
   const a=Math.sqrt(leg*leg/4-Math.sin(pi/(2*n))**2)
   if(!(regular&&n===3)&&Number.isFinite(a)&&a>=.35-1e-10&&a<=2+1e-10)
    offer('antiprism',{sides:n,aspect:clamp(a,solidLimits.aspect)})
  }
 }
 if(shape==='rectangle'||regular===4){
  const height=shape==='rectangle'?ratio:1
  for(let n=3;n<=12;n++){
   if(n===4&&regular===4)continue
   // Either side of a rectangle can run around the ring.
   const s=Math.sin(pi/n),first=s*height
   if(first>=.35-1e-10&&first<=2+1e-10)offer('prism',{sides:n,aspect:clamp(first,solidLimits.aspect)})
   else if(s/height>=.35-1e-10&&s/height<=2+1e-10)
    offer('prism',{sides:n,aspect:clamp(s/height,solidLimits.aspect)},{},edge*height)
  }
 }
 near.sort((a,b)=>Number(!!b.sameAngle)-Number(!!a.sameAngle)||Math.abs(a.delta)-Math.abs(b.delta))
 mixed.sort((a,b)=>b.count/b.total-a.count/a.total||a.total-b.total)
 return {outline,exact,mixed,near}
}

const mixedSides={
 'truncated-tetrahedron':[3,6],'truncated-cube':[3,8],'truncated-octahedron':[4,6],
 'truncated-dodecahedron':[3,10],'truncated-icosahedron':[5,6],cuboctahedron:[3,4],icosidodecahedron:[3,5]
}
