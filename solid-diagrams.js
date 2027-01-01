import {solidColor} from './solid-colors.js'
import {faceID,partID,solidMeasure} from './solid-project.js'
import {faceEdges,turn} from './solid-plan.js'

const NS='http://www.w3.org/2000/svg'
function tag(name,attrs,content){
 const el=document.createElementNS(NS,name)
 for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v)
 if(content)el.textContent=content
 return el
}
const path=points=>points.map(p=>p.join(',')).join(' ')
const project=(points,w,h)=>{
 const [x,y]=[0,1].map(i=>points.map(p=>p[i]))
 const center=[x,y].map(arr=>(Math.min(...arr)+Math.max(...arr))/2)
 const scale=Math.min(w/(Math.max(...x)-Math.min(...x)),h/(Math.max(...y)-Math.min(...y)))
 return ([u,v])=>[(u-center[0])*scale,(center[1]-v)*scale]
}
export function plateDiagram(model,d,plate){
 const svg=tag('svg',{viewBox:'0 0 430 252',role:'img','aria-label':'Plate viewed from above, front at bottom. Edge 1 is marked in red.'})
 const {width:w,height:h}=plate,k=Math.min(422/w,240/h)
 const group=tag('g',{transform:'translate(215,126)'})
 group.append(tag('rect',{x:-w*k/2,y:-h*k/2,width:w*k,height:h*k,fill:'#e6d9c5',stroke:'#a98c70',rx:3}))
 for(const t of plate.items){
  const f=(model.parts??model.faces)[t.id-1],color=plate.caps?d.crownColor:solidColor(f,d.palette,d.colors)
  const points=(f.cutOutline??f.outline).map(v=>turn(v,t)).map(([x,y])=>[(x-w/2)*k,(h/2-y)*k])
  const poly=tag('polygon',{points:path(points),fill:color,stroke:'#413432','stroke-width':.7})
  poly.append(tag('title',{},partID(f)+(plate.caps?' · Mount on '+faceID(f.id):' · Pattern '+f.group)))
  group.append(poly)
  const font=Math.min(13,Math.min(...points.map(([x,y])=>Math.hypot(x-(t.x-w/2)*k,y-(h/2-t.y)*k)))*.56)
  const [a,b]=plate.caps?[points.at(-1),points[0]]:points
  group.append(tag('line',{x1:a[0],x2:b[0],y1:a[1],y2:b[1],stroke:'#ad381b','stroke-width':2.5}))
  group.append(tag('text',{x:(t.x-w/2)*k,y:(h/2-t.y)*k+font*.33,'text-anchor':'middle','font-size':font,'font-weight':650,fill:'#fff4e5',stroke:'#28171c','stroke-width':Math.max(.6,font*.25),'paint-order':'stroke'},partID(f)))
 }
 svg.append(group)
 return svg
}

export function panelDiagram(model,f,inch,onPick){
 const box=document.createElement('div')
 const svg=tag('svg',{viewBox:'-140 -87 280 174',role:'img','aria-label':'Inside of '+faceID(f.id)+' showing matching faces. Side one is the red edge.'})
 const map=project(f.outline,195,113),outside=(f.cutOutline??f.outline).map(map),sides=f.outline.map(map)
 svg.append(tag('polygon',{points:path(outside),fill:'#b99a7c',stroke:'#584636','stroke-width':1.3}))
 svg.append(tag('polygon',{points:path(f.inner.map(map)),fill:'#f4e7d3',stroke:'#977456','stroke-width':.75}))
 const edges=faceEdges(model,f)
 const grid=document.createElement('div')
 grid.className='polyEdges'
 const head=document.createElement('div')
 head.innerHTML='<span>Side</span><span>Mate</span><span>Outside</span><span>Bevel</span>'
 grid.append(head)
 edges.forEach((e,i)=>{
  const [x,y]=sides[i],[u,v]=sides[(i+1)%edges.length]
  const len=Math.hypot(u-x,v-y)
  const stroke=i?'#503630':'#a43921'
  if(!i)svg.append(tag('line',{x1:outside[0][0],x2:outside[1][0],y1:outside[0][1],y2:outside[1][1],stroke,'stroke-width':3}))
  const button=document.createElement('button')
  const text=faceID(e.neighbor)
  const ext=Math.abs(v-y)/len
  const dist=13+8*ext
  const tx=(x+u)/2+(y-v)*dist/len,ty=(y+v)/2+(u-x)*dist/len+4
  svg.append(tag('text',{x:tx,y:ty,'text-anchor':'middle','font-size':11,'font-weight':650,fill:stroke},text))
  button.type='button'
  for(const val of [i+1,text,solidMeasure(e.cut,inch),+e.bevel.toFixed(2)+'°']){
   const span=document.createElement('span')
   span.textContent=val
   button.append(span)
  }
  button.title='Follow edge '+e.id+' to '+text
  button.onclick=()=>onPick(e.neighbor)
  grid.append(button)
 })
 svg.append(tag('text',{x:0,y:5,'text-anchor':'middle','font-size':16,'font-weight':600,fill:'#4c2d28'},faceID(f.id)))
 const note=document.createElement('small')
 note.textContent='Inside view · Side 1 in red. Choose a row to follow that seam. Bevels are off square.'
 box.append(svg,note,grid)
 return box
}
