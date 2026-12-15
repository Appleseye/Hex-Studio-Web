// Small vector isometrics. The cutting outlines stay in their own 1:1 frame.
// A face winds counterclockwise as seen from outside the solid.
export const tones=[['#ffdda2','#c57a46','#94502e','#eec18a'],['#efb879','#ac5a34','#79402d','#db9558'],['#d99764','#94452c','#663627','#bf7348']]
export const ink='#533a32',accent='#9b451e',navy='#282923',grey='#595751',pale='#ddd6cb'
const [timber,amber,walnut]=tones
const area=p=>p.reduce((s,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return s+x*v-y*u},0)
const winding=p=>area(p)<0?[...p].reverse():p
const layer=(p,z)=>p.map(([x,y])=>[x,y,z])
const face=(points,color)=>({points,color})
function shell(bottom,top,palette,ends=true){
 const sides=bottom.map((a,i)=>{
  const j=(i+1)%bottom.length,b=bottom[j]
  return face([a,b,top[j],top[i]],palette[Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])?1:2])
 })
 return ends?[...sides,face([...bottom].reverse(),palette[3]),face(top,palette[0])]:sides
}
// The face view follows the tracing, with the same edge on the left in
// both end views. Each projection returns page X, page Y and camera depth.
const iso=([x,y,z])=>[(x+y)*Math.sqrt(3)/2,(x-y)*.5-z,x-y+z]
const frontView=([x,y,z])=>[x,-y,z]
const fromTop=([x,y,z])=>[x,z,y]
const fromBottom=([x,y,z])=>[x,-z,-y]
function picture(groups,[cx,cy,w,h],project,stroke){
 const faces=groups.flatMap(group=>group.map(({points,color})=>{
  const pts=points.map(project)
  return {pts,color,depth:pts.reduce((sum,p)=>sum+p[2],0)/pts.length}
 }).filter(f=>area(f.pts)<-1e-7).sort((a,b)=>a.depth-b.depth))
 const pts=faces.flatMap(f=>f.pts)
 if(!pts.length)return ''
 const [x,y]=[0,1].map(i=>{const a=pts.map(p=>p[i]);return [Math.min(...a),Math.max(...a)]})
 const k=Math.min(w/(x[1]-x[0]),h/(y[1]-y[0]))
 const at=([u,v])=>[cx+(u-(x[0]+x[1])/2)*k,cy+(v-(y[0]+y[1])/2)*k].map(a=>+a.toFixed(4)).join(',')
 return faces.map(({pts,color})=>'<polygon points="'+pts.map(at).join(' ')+'" fill="'+color+'" stroke="'+ink+'" stroke-width="'+stroke+'" stroke-linejoin="round"/>').join('')
}
function patternFaces(g){
 const {kind,stock:t,setup,detail}=g,p=winding(g.outline)
 const colors=kind.includes('key')?walnut:kind==='Slotted wall'?amber:timber
 if(!t)return [[face(layer(p,0),'#daede5')]]
 const front=layer(p,t)
 if(setup.length){
  const [a,b,,,drop]=setup,w=Math.max(...p.map(v=>v[0])),h=Math.max(...p.map(v=>v[1]))
  const back=p.map(([x,y])=>[x===0?t*Math.tan(a*Math.PI/180):x===w?w-t*Math.tan(b*Math.PI/180):x,y===h?h-(drop||0):y,0])
  const body=shell(back,front,colors)
  if(kind==='Slotted wall')body[2].color=walnut[2]
  return [body]
 }
 if(kind==='Cap'&&g.bevel&&detail.length){
  const shoulder=layer(p,t-g.bevel)
  return [shell(layer(p,0),shoulder,colors,false),[face(layer([...p].reverse(),0),colors[3])],
   shell(shoulder,layer(winding(detail[0]),t),[timber[0],amber[0],amber[3]],false),[face(layer(winding(detail[0]),t),colors[0])]]
 }
 const body=shell(layer(g.back||p,0),front,colors)
 const marks=detail.map(q=>face(layer(winding(q),t),'#67402c'))
 return [body,marks]
}
export function patternViews(g){
 const groups=patternFaces(g)
 if(!g.stock)return picture(groups,[175.5,27,46,30],frontView,.18)
 const views=[['FACE',frontView],['ISO',iso],['TOP',fromTop],['BOTTOM',fromBottom]]
 return views.map(([name,project],i)=>{
  const x=162+27*(i%2),y=18+17*Math.floor(i/2)
  return picture(groups,[x,y,24,12],project,.17)+
   '<text x="'+x+'" y="'+(y+8.4)+'" text-anchor="middle" font-family="Helvetica" font-size="2.25" fill="'+ink+'">'+name+'</text>'
 }).join('')
}
export function finishedView(g,area){
 return picture(patternFaces(g),area,iso,1.1)
}
// Joint axes: X across the seam, Y along it, Z outward from the open rim.
// Each broad face is one polygon. Splitting it into three rectangular
// solids would draw non-existent seams from the slot to the cap.
export function jointView(f,area,lift=0){
 const {w,slot,depth,keyStock,height,outline}=f
 const end=slot/2+w*1.65,base=-Math.max(height+w*.55,2*w),s=slot/2
 const profile=[[-end,base],[end,base],[end,0],[s,0],[s,-depth],[-s,-depth],[-s,0],[-end,0]]
 const walls=[timber,amber].map((palette,i)=>{
  const edge=x=>profile.map(([y,z])=>[x,y,z])
  const a=edge((i-1)*w),b=edge(i*w)
  const part=shell(a,b,palette,false)
  // Light rim, darker end grain and midtone on the broad face.
  for(const k of [2,4,6])part[k].color=palette[0]
  part[7].color=palette[2]
  if(i)part.push(face(b,palette[1]))
  return part
 })
 const key=shell(layer(winding(outline),0),layer(winding(outline),keyStock),walnut)
  .map(({color,points})=>face(points.map(([x,h,t])=>[x,t-keyStock/2,lift-h]),color))
 // Far leg behind both walls, bridge at the rim, near leg outside.
 const [bridge,outer]=key
 bridge.color=walnut[0]
 if(lift)return picture([...walls,key],area,iso,1.1)
 if(!f.prong)return picture([...walls,[bridge,outer]],area,iso,1.1)
 const front=(a,b)=>face([[a,-keyStock/2,-height],[b,-keyStock/2,-height],[b,-keyStock/2,0],[a,-keyStock/2,0]],walnut[3])
 return picture([[front(-f.width/2,-f.gap/2),key[5]],...walls,[bridge,outer,front(f.gap/2,f.width/2)]],area,iso,1.1)
}
