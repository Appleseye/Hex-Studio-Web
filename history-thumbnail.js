import {resolve} from './model.js'
import {backToFront} from './drawings.js'
import {tone} from './wood.js'

const svgNode=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag)
function mix(a,b,f){
 const channel=(hex,i)=>parseInt(hex.slice(i,i+2),16)
 return '#'+[1,3,5].map(i=>Math.round(channel(a,i)*(1-f)+channel(b,i)*f).toString(16).padStart(2,'0')).join('')
}

// Match the assembly sheet's isometric view and occlusion order. Only the
// editable outlines and heights are needed, even for a draft that cannot export.
export function historyThumbnail(d,resolved){
 const svg=svgNode('svg')
 svg.setAttribute('class','historyThumbnail')
 svg.setAttribute('viewBox','0 0 160 120')
 svg.setAttribute('aria-hidden','true')
 svg.setAttribute('stroke-linejoin','round')
 function paint(path,fill,stroke,width){
  const node=svgNode('path')
  node.setAttribute('d',path)
  node.setAttribute('fill',fill)
  node.setAttribute('stroke',stroke)
  node.setAttribute('stroke-width',width)
  svg.append(node)
  return node
 }
 if(!d.tiles.length){
  paint('M48 60 64 32 96 32 112 60 96 88 64 88Z','none','#c2a591',2).setAttribute('stroke-dasharray','5 4')
  return svg
 }
 const {parts}=resolved??resolve(d)
 const wood=d.wood&&mix(tone(d.wood),tone(d.wood,d.stain),(d.strength??75)/100)
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 const tiles=parts.map(t=>{
  const base=t.points.map(([x,y])=>[(x+t.x+y+t.y)*Math.sqrt(3)/2,(x+t.x-y-t.y)/2])
  const xs=base.map(([x])=>x),range=[Math.min(...xs),Math.max(...xs)]
  left=Math.min(left,range[0]);right=Math.max(right,range[1])
  for(const [,y] of base){top=Math.min(top,y-t.h);bottom=Math.max(bottom,y)}
  return {base,range,t}
 })
 const scale=Math.min(146/(right-left),106/(bottom-top))
 const at=([x,y],z)=>[+(80+scale*(x-(left+right)/2)).toFixed(2),+(60+scale*(y-z-(top+bottom)/2)).toFixed(2)]
 for(const {base,t} of backToFront(tiles)){
  const color=wood||t.color,roof=base.map(p=>at(p,t.h)),sides=['','']
  const winding=Math.sign(base.reduce((area,[x,y],i)=>{
   const [u,v]=base[(i+1)%base.length]
   return area+x*v-y*u
  },0))
  for(let i=0;i<base.length;i++){
   const j=(i+1)%base.length,a=base[i],b=base[j],dx=b[0]-a[0]
   if(dx*winding>=-1e-7)continue
   sides[(b[1]-a[1])*dx>0?0:1]+='M'+[roof[i],roof[j],at(b,0),at(a,0)].join(' ')+'Z'
  }
  for(const [i,path] of sides.entries())if(path)paint(path,mix(color,'#1d1021',i?.56:.29),'#25151d',.53)
  paint('M'+roof.join(' ')+'Z',color,mix(color,'#ffeace',.45),.74)
 }
 return svg
}
