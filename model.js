import {sizes,densities,selectKey,printLength,deepPrint} from './joints.js'
import {connect} from './voronoi.js'
import {periodic} from './periodic.js'
import Vortex from './site/Vortex.hex.json' with {type:'json'}
import Caldera from './site/Caldera.hex.json' with {type:'json'}
import Drift from './site/Drift.hex.json' with {type:'json'}
export const studies={Vortex,Caldera,Drift}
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
export const ranges=d=>['panel','cnc'].includes(d.method)?{...limits,width:[44,600],minimum:[24,600],maximum:[24,600],wavelength:[44,6000],step:[0,100]}:d.layout==='mixed'?{...limits,width:[110,180]}:limits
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
function stripStudy(name,rows,settings){
 const tiles=[]
 rows.forEach(([a,b],r)=>{
  for(let q=a;q<=b;q++)if(r%2||stripDown({q,r}))tiles.push({q,r})
 })
 return {...Vortex,schema_version:2,layout:'strip',tiles,name,width:86,minimum:28,maximum:110,pattern:'Dunes',wavelength:340,fluted:false,...settings}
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
function weave(name,centers,settings){
 const tiles=new Map()
 for(const [q,r] of centers){
  tiles.set([q,r].join(),{q,r})
  for(const [x,y] of weaveOffsets)tiles.set([q+x,r+y].join(),{q:q+x,r:r+y})
 }
 return {...Vortex,schema_version:2,layout:'weave',tiles:[...tiles.values()],name,width:86,minimum:28,maximum:116,pattern:'Ripple',wavelength:310,fluted:false,...settings}
}
// All regular families except these two already store the common side.
export function edgeFactor(d,parts){
 if(!d.layout)return 1/Math.sqrt(3)
 if(d.layout==='mixed')return ratio
 if(d.layout!=='voronoi')return 1
 let sum=0,count=0
 for(const {points} of parts)for(const [i,[x,y]] of points.entries()){
  const [a,b]=points[(i+1)%points.length]
  sum+=Math.hypot(x-a,y-b);count++
 }
 return count?sum/count/d.width:0
}

export function testPair(d,{parts,edges}){
 if(['cnc','panel'].includes(d.method))return null
 let pair=null,score=Infinity
 for(const [i,j] of edges){
  const a=parts[i],b=parts[j]
  const cost=(a.n===b.n?1000:0)+a.h+b.h
  if(cost<score){score=cost;pair=[a,b]}
 }
 return pair
}
export function minWidth(layout){
 if(layout==='mixed')return 110
 if(layout==='twelve')return 56
 if(layout==='grand')return 46
 return periodic(layout)||['triangle','weave','strip'].includes(layout)?84:44
}
function collection(layout){
 if(layout==='voronoi')return ['Basalt','Atoll','Rift'].map((name,i)=>{
  const tiles=[]
  for(let q=-4;q<=4;q++)for(let r=-3;r<=3;r++){
   const d=Math.hypot(q,r)
   if([d<=2.5,d<=3.4&&d>1,Math.abs(r-q*.6)<=1.5][i])tiles.push({q:q+i*3,r})
  }
  return {...Vortex,schema_version:2,name,layout,tiles,width:96,minimum:28,maximum:116,
   wavelength:380,pattern:['Dunes','Spiral','Tide'][i],palette:['Silver','Lagoon','Ember'][i]}
 })
 const grid=periodic(layout),radius={twelve:4,grand:4.9,rhombi:2.6,snubs:2.05,snubh:2.45}[layout]
 const width=layout==='grand'?50:layout==='twelve'?56:86
 return grid.names.map((name,i)=>({
  ...Vortex,schema_version:2,layout,name,width,minimum:28,maximum:124,fluted:false,
  tiles:grid.patch(radius*[1,1.3,1.2][i],[1,1,1.85][i]),
  pattern:['Ripple','Spiral','Dunes'][i],palette:['Oxblood','Moonstone','Mineral'][i],
  wavelength:Math.round(width*radius*1.45),angle:25
 }))
}
export function sample(layout){
 if(periodic(layout))return collection(layout)[0]
 if(layout==='strip')return stripStudy('Fold',[[0,6],[0,7],[1,7],[0,7],[0,6]],{})
 if(layout==='weave')return weave('Bloom',[[0,0],[2,0],[-2,0],[1,3],[-1,3],[1,-3],[-1,-3]],{})
 if(layout==='triangle'){
  const tiles=[]
  for(let r=0;r<4;r++)for(let q=3-r;q<=3+r;q++)tiles.push({q:q+1,r})
  return {...Vortex,schema_version:2,layout,name:'Delta',tiles,width:90,pattern:'Gradient',angle:64,minimum:26,maximum:112,fluted:false}
 }
 const tiles=[]
 for(let q=-1;q<=1;q++)for(let r=-1;r<=1;r++){
  tiles.push({q,r})
  if(layout==='mixed'&&q<1&&r<1)tiles.push({q:q+.5,r:r+.5})
 }
 return {...Vortex,schema_version:2,layout,name:layout==='mixed'?'Arcade':'Plaza',tiles,width:layout==='mixed'?112:60,pattern:'Ripple',wavelength:210,minimum:28,maximum:80,fluted:false}
}
export function gallery(layout){
 if(periodic(layout))return collection(layout)
 if(!layout)return Object.values(studies)
 const base=sample(layout)
 function study(name,rows,settings){
  const tiles=[]
  rows.forEach((row,r)=>[...row].forEach((cell,q)=>{
   if(cell!=='.')tiles.push({q,r})
   if(layout==='mixed'&&cell==='#'&&row[q+1]==='#'&&rows[r+1]?.slice(q,q+2)==='##')tiles.push({q:q+.5,r:r+.5})
  }))
  return {...base,name,tiles,...settings}
 }
 if(layout==='strip')return [base,
  stripStudy('Rise',[[0,2],[0,5],[1,5],[1,8],[2,8],[2,9],[3,9]],{pattern:'Gradient',angle:120,palette:'Moonstone'}),
  stripStudy('Span',[[0,10],[0,10],[1,9]],{pattern:'Tide',angle:0,wavelength:290,palette:'Mineral'})]
 if(layout==='weave')return [base,
  weave('Lace',[[0,0],[2,0],[3,3],[5,3],[6,6]],{palette:'Mineral',pattern:'Tide',angle:40}),
  weave('Halo',[[2,0],[-2,0],[1,3],[-1,3],[1,-3],[-1,-3]],{palette:'Moonstone',pattern:'Spiral'})]
 if(layout==='triangle')return [base,
  study('Prism',['.#####.','#######','#######','.#####.'],{pattern:'Ripple',wavelength:220,palette:'Moonstone'}),
  study('Reef',['....#####','..#######','#######..','#####....'],{pattern:'Dunes',angle:35,wavelength:270,palette:'Mineral'})]
 return layout==='mixed'?[base,
  study('Cloister',['####','####','#..#','####','####'],{pattern:'Gradient',angle:55,palette:'Moonstone',maximum:126}),
  study('Braid',['##...','###..','.###.','..###','...##'],{pattern:'Tide',angle:45,wavelength:410,palette:'Mineral',maximum:118})]:
  [base,study('Summit',['..#..','.###.','#####','.###.','..#..'],{pattern:'Crown',crown_q:2,crown_r:2,palette:'Clay',maximum:134}),
  study('Surf',['..####.','.######','######.','.####..'],{pattern:'Dunes',angle:25,wavelength:240,palette:'Mineral',maximum:108})]
}
export function validate(d){
 const check=b=>{if(!b)throw Error('Invalid Hex Studio design. Open a v5 .hex.json file.')}
 check((d?.schema_version===1&&!Object.hasOwn(d,'layout')||d?.schema_version===2&&typeof d.layout==='string'&&(periodic(d.layout)||['mixed','square','triangle','weave','strip'].includes(d.layout)))&&Object.keys(d).every(k=>['increment','keyStock','slotFit','solidMode','printSize','printJoint','keySize','material','levels','wood','stain','strength','sheen','lightRig','grain','sheetMode','bit','kerf','wrap','lid','join','method','thickness','layout','plate'].includes(k)||Object.hasOwn(Vortex,k)||d.layout==='voronoi'&&['seed','irregularity'].includes(k)))
 check(d.method===undefined||['print','cnc','panel'].includes(d.method))
 check(d.keySize===undefined||typeof d.keySize==='string'&&(Object.hasOwn(sizes,d.keySize)||['autoIn','autoMM'].includes(d.keySize)))
 check(d.material===undefined||typeof d.material==='string'&&Object.hasOwn(densities,d.material))
 check(d.lid===undefined||['overlay','inset','miter'].includes(d.lid))
 check(woodValid(d))
 check(d.solidMode===undefined||['manual','cnc'].includes(d.solidMode))
 check(d.printSize===undefined||['auto','original'].includes(d.printSize))
 check(d.printJoint===undefined||['standard','deep'].includes(d.printJoint))
 check(d.increment===undefined||Number.isFinite(d.increment)&&d.increment>=.1&&d.increment<=600&&d.levels===undefined&&d.step===0)
 check(d.levels===undefined||Number.isInteger(d.levels)&&d.levels>=2&&d.levels<=24&&d.step===0)
 check(d.keyStock===undefined||['wall','six'].includes(d.keyStock))
 check(d.slotFit===undefined||['auto','stock'].includes(d.slotFit))
 check(d.sheetMode===undefined||['saw','cnc'].includes(d.sheetMode))
 check(d.wrap===undefined||typeof d.wrap==='boolean')
 for(const value of [d.kerf,d.bit])check(value===undefined||Number.isFinite(value)&&value>=.1&&value<=30)
 check(d.join===undefined||['straight','butterfly','u'].includes(d.join))
 check(d.method!=='panel'||d.join!=='u'||d.plate===false)
 check(d.plate===undefined||typeof d.plate==="boolean")
 check(d.thickness===undefined||Number.isFinite(d.thickness)&&d.thickness>=1&&d.thickness<=24)
 if(d.layout==='voronoi'){
  if(d.seed!==undefined)check(Number.isInteger(d.seed)&&d.seed>=1&&d.seed<2147483647)
  if(d.irregularity!==undefined)check(Number.isFinite(d.irregularity)&&d.irregularity>=0&&d.irregularity<=100)
 }
 check(typeof d.name==='string'&&d.name.trim()&&d.name.length<=80&&patterns.includes(d.pattern)&&typeof d.palette==='string'&&Object.hasOwn(palettes,d.palette))
 for(const [k,[a,b]] of Object.entries(ranges(d)))check(Number.isFinite(d[k])&&d[k]>=a&&d[k]<=b)
 for(const k of ['numbers','bevel_enabled','fluted'])check(typeof d[k]==='boolean')
 check(d.width>=minWidth(d.layout))
 check(d.minimum<=d.maximum&&Array.isArray(d.tiles)&&d.tiles.length<=127)
 const used=new Set()
 for(const t of d.tiles){
  check(t&&Object.keys(t).every(k=>['q','r','height'].includes(k))&&[t.q,t.r].every(v=>Number.isInteger(v*(d.layout==='mixed'?2:1))&&Math.abs(v)<=200))
  check(t.height==null||Number.isFinite(t.height)&&t.height>=24&&t.height<=ranges(d).maximum[1])
  check(Number.isInteger(t.q-t.r))
  if(d.layout==='strip')check(t.r%2!==0||stripDown(t))
  if(d.layout==='weave')check((t.q-t.r)%2===0)
  check(!used.has(key(t)));used.add(key(t))
 }
 // Accept older files but upgrade shallow sockets on the next print export.
 if(d.method!=='panel'&&d.method!=='cnc'&&d.printJoint!=='deep')d={...d,printJoint:'deep'}
 return d.fluted?{...d,fluted:false}:d
}
export const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]
export const key=t=>[t.q,t.r].join(',')
export const xy=({q,r},w,layout,settings)=>periodic(layout,settings)?periodic(layout,settings).position({q,r}).map(x=>x*w):layout==='strip'?stripXY({q,r},w):layout==='weave'?[q*w,-r*w/Math.sqrt(3)]:layout==='triangle'?[q*w/2,-(r+((q+r)%2?1:2)/3)*w*Math.sqrt(3)/2]:layout?[q*w,-r*w]:[q*w*Math.sqrt(3)/2,-(r+q/2)*w]
export const rad=a=>a*Math.PI/180
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const gradientPalette=name=>palettes[name].length>1
function blend(stops,f){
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
export function resolve(d){
 const bands=heightLevels(d)
 const {tiles,width,minimum,maximum,phase,angle,wavelength,pattern,step}=d
 const ids=new Map(tiles.map((t,i)=>[key(t),i])),edges=[]
 const coords=tiles.map(t=>xy(t,width,d.layout,d)),n=tiles.length
 const mean=i=>coords.reduce((a,p)=>a+p[i],0)/n
 const cx=mean(0),cy=mean(1),along=coords.map(([x,y])=>x*Math.cos(rad(angle))+y*Math.sin(rad(angle)))
 const rr=tiles.map(({q,r},i)=>periodic(d.layout)?Math.hypot(...coords[i]):d.layout?Math.hypot(q-d.crown_q,r-d.crown_r):Math.max(Math.abs(q-d.crown_q),Math.abs(r-d.crown_r),Math.abs(q+r-d.crown_q-d.crown_r)))
 const lo=Math.min(...along),span=Math.max(...along)-lo,k=2*Math.PI/wavelength
 const parts=tiles.map((t,i)=>{
  const [X,Y]=coords[i],x=X-cx,y=Y-cy,p=rad(phase),u=along[i]-cx*Math.cos(rad(angle))-cy*Math.sin(rad(angle)),v=y*Math.cos(rad(angle))-x*Math.sin(rad(angle))
  const radius=Math.hypot(x,y)
  const f={Spiral:radius>1e-6?.5+.5*Math.sin(k*radius-2*Math.atan2(y,x)+p):.5,
   Dunes:.5+.5*Math.cos(k*u+p+1.45*Math.sin(k*v*.67)),Ripple:.5+.5*Math.cos(k*radius+p),
   Tide:.5+.5*Math.sin(p+k*along[i]),Gradient:span>1e-9?(along[i]-lo)/span:.5,
   Crown:1-rr[i]/Math.max(1,...rr),Level:0,Staircase:1-i/Math.max(1,n-1),Sculpted:[1,2/3,5/12,19/24,1/8,7/24,0][i%7]}[pattern]
  let h=minimum+(maximum-minimum)*f
  if(d.increment)h=bands[clamp(Math.round((h-minimum)/d.increment+1e-10),0,bands.length-1)]
  else if(bands.length)h=bands[Math.round(clamp(f,0,1)*(bands.length-1))]
  else if(step)h=minimum+Math.round((h-minimum)/step)*step
  h=t.height??+clamp(h,minimum,maximum).toFixed(4)
  const sides=[]
  const shape=profile(d.layout,t,width,d)
  const offsets=neighborOffsets(d,t,shape)
  offsets.forEach(([q,r],s)=>{const j=ids.get([t.q+q,t.r+r].join(','));if(j!=null){sides.push(s);if(j>i)edges.push([i,j,s])}})
  // Use the continuous pattern before height quantization. Moving either
  // bound must never reclassify the whole field when one tile rounds up.
  const fraction=t.height==null?(pattern==='Level'?.5:f):
   .5+(t.height-(minimum+maximum)/2)/Math.max(12,maximum-minimum)
  const pal=palettes[d.palette]
  const color=gradientPalette(d.palette)?blend(pal,fraction):pal[0]
  return {...t,...shape,x:X,y:Y,h,sides,i,color}
 })
 const links=d.layout==='voronoi'?connect(parts,width,periodic(d.layout,d)):edges
 const joint=d.method==='cnc'?selectKey(d,parts):deepPrint(d)?{id:printLength(d,parts)}:undefined
 if(joint)for(const t of parts)t.resolvedKey=joint.id
 return {parts,edges:links,joint,layout:d.layout,seed:d.seed,irregularity:d.irregularity}
}

export function meshKey(d,t){
 return [d.keyStock,d.slotFit,d.sheetMode,d.bit,d.printJoint,t.resolvedKey,d.join,d.lid,d.method,d.plate,d.thickness,d.layout,d.seed,d.irregularity,t.q,t.r,JSON.stringify(t.joints),t.n,t.start,d.numbers?t.i:'',t.flat,t.h,t.sides.join(','),d.numbers,d.bevel_enabled,d.bevel_width,d.bevel_height].join('/')
}
