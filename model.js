import Vortex from './site/Vortex.hex.json' with {type:'json'}
import Caldera from './site/Caldera.hex.json' with {type:'json'}
import Drift from './site/Drift.hex.json' with {type:'json'}
export const studies={Vortex,Caldera,Drift}
export const palettes={
 Oxblood:['#572e43','#964051','#cc6557','#edab77','#f7dfba'],
 Moonstone:['#393749','#66597b','#9588ad','#d7b8b0','#f2e2d4'],
 Ember:['#a44655','#c56b72','#766285','#be986d'],Mineral:['#385757','#5c7d75','#a1ab96','#c2ba9e'],
 Clay:['#a85c40','#c48261','#d9ad85'],Chalk:['#d4cfbf'],Graphite:['#67606b'],Garnet:['#a44655'],Amethyst:['#89719e']}
export const patterns=['Spiral','Ripple','Dunes','Tide','Gradient','Crown','Staircase','Sculpted','Level']
export const limits={width:[44,120],minimum:[24,180],maximum:[24,180],angle:[-180,180],phase:[-180,180],step:[0,20],wavelength:[44,1200],bevel_width:[0,2],bevel_height:[.2,2],bed_x:[100,1000],bed_y:[100,1000],bed_z:[100,1000],crown_q:[-200,200],crown_r:[-200,200]}
export function validate(d){
 const check=b=>{if(!b)throw Error('Invalid Hex Studio design. Open a v5 .hex.json file.')}
 check(d?.schema_version===1&&Object.keys(d).every(k=>Object.hasOwn(Vortex,k)))
 check(typeof d.name==='string'&&d.name.trim()&&d.name.length<=80&&patterns.includes(d.pattern)&&typeof d.palette==='string'&&Object.hasOwn(palettes,d.palette))
 for(const [k,[a,b]] of Object.entries(limits))check(Number.isFinite(d[k])&&d[k]>=a&&d[k]<=b)
 for(const k of ['numbers','bevel_enabled','fluted'])check(typeof d[k]==='boolean')
 check(d.minimum<=d.maximum&&Array.isArray(d.tiles)&&d.tiles.length<=127)
 const used=new Set()
 for(const t of d.tiles){
  check(t&&Object.keys(t).every(k=>['q','r','height'].includes(k))&&[t.q,t.r].every(v=>Number.isInteger(v)&&Math.abs(v)<=200))
  check(t.height==null||Number.isFinite(t.height)&&t.height>=24&&t.height<=180)
  check(!used.has(key(t)));used.add(key(t))
 }
 return d
}
export const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]
export const key=t=>[t.q,t.r].join(',')
export const xy=({q,r},w)=>[q*w*Math.sqrt(3)/2,-(r+q/2)*w]
export const rad=a=>a*Math.PI/180
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function resolve(d){
 const {tiles,width,minimum,maximum,phase,angle,wavelength,pattern,step}=d
 const ids=new Map(tiles.map((t,i)=>[key(t),i])),edges=[]
 const coords=tiles.map(t=>xy(t,width)),n=tiles.length
 const mean=i=>coords.reduce((a,p)=>a+p[i],0)/n
 const cx=mean(0),cy=mean(1),along=coords.map(([x,y])=>x*Math.cos(rad(angle))+y*Math.sin(rad(angle)))
 const rr=tiles.map(({q,r})=>Math.max(Math.abs(q-d.crown_q),Math.abs(r-d.crown_r),Math.abs(q+r-d.crown_q-d.crown_r)))
 const lo=Math.min(...along),span=Math.max(...along)-lo,k=2*Math.PI/wavelength
 const parts=tiles.map((t,i)=>{
  const [X,Y]=coords[i],x=X-cx,y=Y-cy,p=rad(phase),u=along[i]-cx*Math.cos(rad(angle))-cy*Math.sin(rad(angle)),v=y*Math.cos(rad(angle))-x*Math.sin(rad(angle))
  const radius=Math.hypot(x,y)
  const f={Spiral:radius>1e-6?.5+.5*Math.sin(k*radius-2*Math.atan2(y,x)+p):.5,
   Dunes:.5+.5*Math.cos(k*u+p+1.45*Math.sin(k*v*.67)),Ripple:.5+.5*Math.cos(k*radius+p),
   Tide:.5+.5*Math.sin(p+k*along[i]),Gradient:span>1e-9?(along[i]-lo)/span:.5,
   Crown:1-rr[i]/Math.max(1,...rr),Level:0,Staircase:1-i/Math.max(1,n-1),Sculpted:[1,2/3,5/12,19/24,1/8,7/24,0][i%7]}[pattern]
  let h=minimum+(maximum-minimum)*f
  if(step)h=minimum+Math.round((h-minimum)/step)*step
  h=t.height??+clamp(h,minimum,maximum).toFixed(4)
  const sides=[]
  dirs.forEach(([q,r],s)=>{const j=ids.get([t.q+q,t.r+r].join(','));if(j!=null){sides.push(s);if(j>i)edges.push([i,j,s])}})
  return {...t,x:X,y:Y,h,sides,i}
 })
 const hs=parts.map(t=>t.h),min=Math.min(...hs),max=Math.max(...hs),pal=palettes[d.palette]
 parts.forEach(t=>t.color=pal[['Oxblood','Moonstone'].includes(d.palette)?max>min?Math.round(4*(t.h-min)/(max-min)):2:t.i%pal.length])
 return {parts,edges}
}
