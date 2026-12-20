import Vortex from './site/Vortex.hex.json' with {type:'json'}
import Caldera from './site/Caldera.hex.json' with {type:'json'}
import Drift from './site/Drift.hex.json' with {type:'json'}
export const studies={Vortex,Caldera,Drift}
import {stripDown,weaveOffsets} from './model.js'
import {periodic} from './periodic.js'
import {adaptiveStudies} from './relief-design.js'

// Shared gallery settings are independent of any individual saved design.
const defaults={schema_version:2,angle:25,wavelength:310,phase:40,crown_q:0,crown_r:0,step:1,
 bevel_enabled:true,bevel_width:.6,bevel_height:1.2,palette:'Oxblood',fluted:false,numbers:true,
 bed_x:220,bed_y:220,bed_z:250}
const titles={
 twelve:['Cove','Orbit','Flare'],
 rhombi:['Facet','Pearl','Ribbon'],
 grand:['Vault','Iris','Flume'],
 snubs:['Twist','Knot','Thread'],
 snubh:['Shell','Eddy','Shoal']
}

function stripStudy(name,rows,settings){
 const tiles=[]
 rows.forEach(([a,b],r)=>{
  for(let q=a;q<=b;q++)if(r%2||stripDown({q,r}))tiles.push({q,r})
 })
 return {...defaults,layout:'strip',tiles,name,width:86,minimum:28,maximum:110,pattern:'Dunes',wavelength:340,fluted:false,...settings}
}
function weave(name,centers,settings){
 const tiles=new Map()
 for(const [q,r] of centers){
  tiles.set([q,r].join(),{q,r})
  for(const [x,y] of weaveOffsets)tiles.set([q+x,r+y].join(),{q:q+x,r:r+y})
 }
 return {...defaults,layout:'weave',tiles:[...tiles.values()],name,width:86,minimum:28,maximum:116,pattern:'Ripple',wavelength:310,fluted:false,...settings}
}
function collection(layout){
 if(layout==='voronoi')return ['Basalt','Atoll','Rift'].map((name,i)=>{
  const tiles=[]
  for(let q=-4;q<=4;q++)for(let r=-3;r<=3;r++){
   const d=Math.hypot(q,r)
   if([d<=2.5,d<=3.4&&d>1,Math.abs(r-q*.6)<=1.5][i])tiles.push({q:q+i*3,r})
  }
  return {...defaults,name,layout,tiles,width:96,minimum:28,maximum:116,
   wavelength:380,pattern:['Dunes','Spiral','Tide'][i],palette:['Silver','Lagoon','Ember'][i]}
 })
 const grid=periodic(layout),radius={twelve:4,grand:4.9,rhombi:2.6,snubs:2.05,snubh:2.45}[layout]
 const width=layout==='grand'?50:layout==='twelve'?56:86
 return titles[layout].map((name,i)=>({
  ...defaults,layout,name,width,minimum:28,maximum:124,fluted:false,
  tiles:grid.patch(radius*[1,1.3,1.2][i],[1,1,1.85][i]),
  pattern:['Ripple','Spiral','Dunes'][i],palette:['Oxblood','Moonstone','Mineral'][i],
  wavelength:Math.round(width*radius*1.45),angle:25
 }))
}
export function sample(layout){
 if(layout==='adaptive')return adaptiveStudies()[0]
 if(periodic(layout))return collection(layout)[0]
 if(layout==='strip')return stripStudy('Fold',[[0,6],[0,7],[1,7],[0,7],[0,6]],{})
 if(layout==='weave')return weave('Bloom',[[0,0],[2,0],[-2,0],[1,3],[-1,3],[1,-3],[-1,-3]],{})
 if(layout==='triangle'){
  const tiles=[]
  for(let r=0;r<4;r++)for(let q=3-r;q<=3+r;q++)tiles.push({q:q+1,r})
  return {...defaults,layout,name:'Delta',tiles,width:90,pattern:'Gradient',angle:64,minimum:26,maximum:112,fluted:false}
 }
 const tiles=[]
 for(let q=-1;q<=1;q++)for(let r=-1;r<=1;r++){
  tiles.push({q,r})
  if(layout==='mixed'&&q<1&&r<1)tiles.push({q:q+.5,r:r+.5})
 }
 return {...defaults,layout,name:layout==='mixed'?'Arcade':'Plaza',tiles,width:layout==='mixed'?112:60,pattern:'Ripple',wavelength:210,minimum:28,maximum:80,fluted:false}
}
export function gallery(layout){
 if(layout==='adaptive')return adaptiveStudies()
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
