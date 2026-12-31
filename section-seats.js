import {butterfly,printPad,printSocketOffset,samplePath} from './joints.js'
import {sectionKey} from './section-mesh.js'
import {perimeterWidth} from './filament.js'

// Same sampled butterfly and outward miter offset as the section cutter.
// The two arcs at each end carry the load. The neck opens onto the seam.
const scale=sectionKey.resolvedKey/16
const profile=butterfly(scale)
const path=samplePath(profile)
const normal=([x,y],[u,v])=>{
 const length=Math.hypot(u-x,v-y)
 return [(v-y)/length,(x-u)/length]
}
const pocket=path.map((p,i)=>{
 const [a,b]=normal(path.at(i-1),p),[c,d]=normal(p,path[(i+1)%path.length])
 const f=printSocketOffset/(1+a*c+b*d)
 return [p[0]+f*(a+c),p[1]+f*(b+d)]
})
// Split at the straight flank between the neck and the rounded end.
const end=pocket.filter(([x])=>x>(profile[5][0]+profile[6][0])/2)
const tip=Math.max(...end.map(p=>p[0])),half=Math.max(...end.map(p=>p[1]))
const root=end[0][0],shoulder=Math.abs(end[0][1])
const neck=Math.min(...pocket.filter(p=>p[1]>0).map(p=>p[1]))
const waist=Math.min(...pocket.map(p=>Math.abs(p[0])))
const pad=printPad(scale,{widePad:true})
const reserve=Math.min(pad.reach-tip,pad.half-half)
const eps=1e-5
const radians=Math.PI/180
// The 6.6 × 4.8 mm half-pad has an 8.16 mm corner radius. Keep it
// clear of unrelated borders, including holes, and of adjacent pads.
const limit=8.5**2
const breaks=[-half,-shoulder,-neck,neck,shoulder,half]

function distance(x,y,u,v,a,b){
 const dx=u-x,dy=v-y
 const f=Math.min(1,Math.max(0,((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy||1)))
 return (a-x-f*dx)**2+(b-y-f*dy)**2
}
function nearby({a,b},x,y,r){
 return distance(a[0],a[1],b[0],b[1],x,y)<r
}

// Express the shared edge in key coordinates. It must cross the straight
// waist just once, in order from -Y to +Y. Reject cuts into the taper,
// folded seams through the opening, and narrow barbs at the two exits.
function score(lines,angle,required){
 const co=Math.cos(angle*radians),si=Math.sin(angle*radians)
 let span=0,best=reserve**2
 // At the opening the socket tapers away from the lobe. Also protect
 // the stock behind each shoulder, including the seam's exit point.
 function boundary(x,y){
  const offset=Math.abs(x),height=Math.abs(y)
  if(height>half)return true
  if(offset>waist+Math.max(0,height-neck))return false
  if(height>=neck&&height<=shoulder)best=Math.min(best,(root-offset)**2)
  return best>=required**2
 }
 for(const [a,b,c,d] of lines){
  const x=a*co+b*si,y=b*co-a*si,u=c*co+d*si,v=d*co-c*si
  const low=Math.min(y,v),high=Math.max(y,v)
  if(low>half+reserve||high<-half-reserve)continue
  if(high>=-half&&low<=half&&Math.max(x,u)>=-tip&&Math.min(x,u)<=tip){
   if(!boundary(x,y)||!boundary(u,v))return 0
   for(const t of breaks)if(t>low&&t<high&&!boundary(x+(u-x)*(t-y)/(v-y),t))return 0
   const cut=Math.min(high,neck)-Math.max(low,-neck)
   if(cut>eps){
    if(v<=y)return 0
    span+=cut
   }
  }
  // The seam cannot cross a lobe after the check above. The shortest
  // segment-to-segment distance therefore includes at least one endpoint.
  for(const sign of [-1,1]){
   if(Math.max(sign*x,sign*u)<root-Math.sqrt(best))continue
   let prev=end[0]
   for(const p of end){
    best=Math.min(best,distance(x,y,u,v,sign*p[0],p[1]))
    if(prev!==p){
     best=Math.min(best,distance(prev[0],prev[1],p[0],p[1],sign*x,y),
      distance(prev[0],prev[1],p[0],p[1],sign*u,v))
    }
    if(best<required**2)return 0
    prev=p
   }
  }
 }
 return Math.abs(span-2*neck)<eps?Math.sqrt(best):0
}

// Search both sides of the local normal in one-degree increments.
// Straight seams can reach the backing pad limit on the first attempt.
function orient(lines,p,required){
 const local=[]
 for(const line of lines)if(nearby(line,p.x,p.y,limit)){
  const {a,b}=line
  local.push([a[0]-p.x,a[1]-p.y,b[0]-p.x,b[1]-p.y])
 }
 let wall=0,angle=p.angle
 const test=a=>{
  const w=score(local,a,required)
  if(w>wall+eps){wall=w;angle=a}
 }
 test(angle)
 if(wall<reserve-eps){
  for(let step=1;step<=60&&wall<reserve-eps;step++){test(p.angle+step);test(p.angle-step)}
 }
 return {wall,angle}
}

export function sectionSeats(joint,keys,nozzle=.4){
 const {A,B,lines}=joint
 const samples=[]
 let total=0
 for(const {a,b} of lines){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
  // Odd counts always test the middle, even when a short seam has
  // barely enough room between its two end margins.
  const n=2*Math.floor(Math.ceil(length/6)/2)+1
  total+=length
  for(let i=0;i<n;i++){
   const f=(i+.5)/n
   samples.push({x:a[0]+f*dx,y:a[1]+f*dy,angle:Math.atan2(-dx,dy)/radians})
  }
 }
 if(total<8)return []
 const xs=samples.map(p=>p.x),ys=samples.map(p=>p.y)
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
 const borders=A.lines.concat(B.lines).filter(l=>l.join!==joint)
 // Keep three stock extrusion lines, or two nozzle diameters for
 // larger nozzles. Allow for rounding the final STL to Float32.
 const required=Math.max(perimeterWidth(3),2*nozzle)+.001
 const selected=[]
 for(const fraction of Math.max(w,h)>90?[.3,.7]:[.5]){
  const tx=x+w*fraction,ty=y+h*fraction
  for(const p of samples)p.distance=(p.x-tx)**2+(p.y-ty)**2
  samples.sort((a,b)=>a.distance-b.distance)
  let best=null,range=144
  for(const p of samples){
   // Keep the two keys distributed along long joins. Widen the search
   // when the local neighbourhood has no usable socket.
   if(best&&p.distance>range)break
   const clear=k=>(k.x-p.x)**2+(k.y-p.y)**2>=18**2
   if(!keys.every(clear)||!selected.every(clear))continue
   if(borders.some(l=>nearby(l,p.x,p.y,limit)))continue
   const {wall,angle}=orient(lines,p,required)
   if(wall&&(!best||wall>best.wall+eps)){
    if(!best&&p.distance>range)range=(Math.sqrt(p.distance)+6)**2
    best={...p,wall,angle}
   }
   if(wall>=reserve-eps)break
  }
  if(best){
   const {x,y,angle,wall}=best
   selected.push({x,y,angle,wall:+wall.toFixed(4),a:A.id,b:B.id})
  }
 }
 return selected
}
