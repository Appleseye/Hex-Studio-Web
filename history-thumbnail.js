import {resolve} from './model.js'
import {backToFront} from './drawings.js'
import {tone} from './wood.js'
import {boundsOf} from './section-bounds.js'
import {ownership} from './image-preview.js'

const svgNode=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag)
function mix(a,b,f){
 const channel=(hex,i)=>parseInt(hex.slice(i,i+2),16)
 return '#'+[1,3,5].map(i=>Math.round(channel(a,i)*(1-f)+channel(b,i)*f).toString(16).padStart(2,'0')).join('')
}

// Comparing the depth of every pair of tiles is quadratic. For dense
// designs use the actual edited footprint and palette from above, and
// save a small bitmap with the local history entry. No design file or
// manufacturing output contains the bitmap.
export const useTopView=d=>d.pattern==='Image'&&d.tiles.length>512
export function topPreview(parts){
 const bounds=boundsOf(parts),{width,height,peak}=bounds
 const {owner,fill}=ownership(bounds,Math.round(224*Math.max(height,width)/Math.max(height,.75*width)))
 parts.forEach((t,i)=>fill(i+1,t.x,t.y,t.points))
 const colors=new Map(),channels=new Uint8ClampedArray(owner.pixels.length*4)
 for(let i=0;i<owner.pixels.length;i++){
  const id=owner.pixels[i]
  if(!id)continue
  const hex=parts[id-1].color
  let rgb=colors.get(hex)
  if(!rgb){
   const n=parseInt(hex.slice(1),16)
   colors.set(hex,rgb=[n>>16,n>>8&255,n&255,255])
  }
  channels.set(rgb,i*4)
 }
 return {pixels:channels,w:owner.width,h:owner.height,bounds:{width,height,peak}}
}
export function topThumbnail({pixels,w,h}){
 const canvas=document.createElement('canvas')
 canvas.width=320;canvas.height=240
 canvas.className='historyThumbnail'
 canvas.setAttribute('aria-hidden','true')
 canvas.getContext('2d').putImageData(new ImageData(pixels,w,h),Math.floor((320-w)/2),Math.floor((240-h)/2))
 return canvas
}

// Match the assembly sheet's isometric view and occlusion order. Only the
// editable outlines and heights are needed, even for a draft that cannot export.
export function historyThumbnail(d,resolved){
 if(useTopView(d))return topThumbnail(topPreview((resolved??resolve(d)).parts))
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
