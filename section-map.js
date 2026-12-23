import {inches} from './units.js'

export function drawSectionMap(container,summary,inch){
 const {width,height,top,left,sections,keys}=summary
 const scale=Math.max(width,height)
 const stroke=scale/420
 const labels=[],outline=[]
 const measure=v=>inch?inches(v):+v.toFixed(2)
 for(const s of sections){
  const paths=s.loops.map(loop=>'M'+loop.map(([x,y])=>x+' '+(-y)).join('L')+'Z').join(' ')
  const id=String(s.id).padStart(2,'0')
  const dimensions=measure(s.w)+' × '+measure(s.h)+(inch?' in':' mm')
  outline.push('<path fill="'+(s.id%2?'#644435':'#76523d')+'" stroke="#fbcfa8" stroke-width="'+stroke+'" fill-rule="evenodd" d="'+paths+'"><title>Section '+id+' · '+dimensions+'</title></path>')
  const p=s.mark??s.label
  const font=Math.min(scale/21,Math.min(s.w,s.h)*.32)
  labels.push('<text x="'+(s.x+p.x)+'" y="'+(-s.y-p.y+font*.35)+'" font-size="'+font+'">'+id+'</text>')
 }
 const dots=keys.map(k=>'<circle cx="'+k.x+'" cy="'+(-k.y)+'" r="'+stroke*3.7+'" fill="#ffe49a" stroke="#37251d" stroke-width="'+stroke+'"/>')
 const pad=stroke*6
 container.innerHTML='<svg role="img" aria-label="Front view of numbered print sections" viewBox="'+[left-pad,-top-pad,width+2*pad,height+2*pad].join(' ')+'">'+outline.join('')+dots.join('')+
  '<g fill="#fff8ed" text-anchor="middle" font-weight="600">'+labels.join('')+'</g></svg><small>Front view'+(keys.length?' · Dots mark keys on the back':'')+'</small>'
}
