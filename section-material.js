import {backing,vault} from './curved-shell.js'
import {perimeterWidth,material,profiles} from './filament.js'
import {ledgeThickness} from './rim-id.js'

// Integrate the preview triangles once per section. A tall bright area
// can have a much higher cavity ceiling than the darkest part of the image.
function measures(s,d){
 let area=0,volume=0,low=Infinity,perimeter=0,extraFace=0
 for(const loop of s.loops){
  let a=loop.at(-1)
  for(const b of loop){perimeter+=Math.hypot(b[0]-a[0],b[1]-a[1]);a=b}
 }
 for(const p of s.tiles){
  let a=p.points.at(-1),tile=0
  for(const b of p.points){tile+=(a[0]*b[1]-a[1]*b[0])/2;a=b}
  area+=tile
  const bevel=d.bevel_enabled&&d.bevel_width>0&&d.bevel_width<p.flat/2?d.bevel_height:0
  low=Math.min(low,(p.face?.low??p.h)-bevel)
  if(!p.face){volume+=tile*p.h;continue}
  const {points,triangles}=p.face
  let sum=0,covered=0
  for(const [i,j,k] of triangles){
   const a=points[i],b=points[j],c=points[k]
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2]
   const proj=Math.abs(x*v-y*u)/2
   sum+=proj*(a[2]+b[2]+c[2])/3;covered+=proj
   extraFace+=Math.hypot(x*v-y*u,y*w-z*v,z*u-x*w)/2-proj
  }
  volume+=sum+(tile-covered)*((p.nominal??p.h)-bevel/2)
 }
 return {area,volume,low,perimeter,extraFace}
}
function estimate(s,m,heavy){
 const {area,volume,low,perimeter,extraFace}=m
 const {wall,roof}=backing(low,!heavy)
 const t={section:true,face:{low},points:[[-s.w/2,-s.h/2],[s.w/2,s.h/2]]}
 const {count,web,bay,slope,H}=vault(t,{heavyBacking:heavy})
 const {infill,top,bottom,loops}=profiles[0],shell=perimeterWidth(loops)
 const core=thickness=>Math.max(0,thickness-2*shell)
 const strip=thickness=>thickness-core(thickness)*(1-infill)
 const rim=Math.min(area,Math.max(0,wall*(perimeter-4*wall)))
 const reserve=Math.min(area-rim,s.sockets.length*9.6*Math.max(0,6.6-wall))
 const open=Math.max(0,area-rim-reserve)
 const span=Math.max(.001,bay*count+(count-1)*web)
 const ribs=Math.min(open*H,open*((count-1)*strip(web)*H+count*slope*slope)/span)
 const lower=rim*H*strip(wall)/wall+ribs+reserve*H*.8+(s.mark?18*14*ledgeThickness:0)
 const cap=area*roof+Math.max(0,volume-low*area)
 const outerWall=perimeter*shell*cap/area
 const closed=Math.min(cap,(bottom+top)*area+outerWall+shell*extraFace)
 return Math.max(0,lower+closed+infill*(cap-closed))
}
export function sectionMaterial(d,sections,keys){
 let light=0,thick=0
 const plates=[]
 for(const s of sections){
  const m=measures(s,d),a=estimate(s,m,false),b=estimate(s,m,true)
  light+=a;thick+=b
  plates.push(Math.ceil(material(d.heavyBacking?b:a).grams))
 }
 const hardware=keys.length*115
 const {grams,meters}=material((d.heavyBacking?thick:light)+hardware)
 return {
  grams:Math.ceil(grams),plates,
  light:Math.ceil(material(light+hardware).grams),thick:Math.ceil(material(thick+hardware).grams),
  materialNote:'Approx. '+Math.round(meters)+' m of 1.75 mm PLA · 2 walls, 15% infill. '+(d.heavyBacking?'Thicker backing · up to 6 mm bridges.':'Light backing · up to 8 mm bridges.'),
  breakdown:'Estimated grams per section\n'+plates.map((v,i)=>String(i+1).padStart(2,'0')+'   '+v+' g').join('\n')+
   (hardware?'\nKeys   '+Math.ceil(material(hardware).grams)+' g':'')
 }
}
