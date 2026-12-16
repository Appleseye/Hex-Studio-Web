// Bench coordinates, outside face up. The registration lips bear at x=0 and y=0.
// Changing the print envelope must never move those faces or the transfer points.
export const markerInset=inch=>inch?25.4/32:1

export function capMarker(targets,bed){
 const w=Math.max(...targets.map(p=>p[0])),h=Math.max(...targets.map(p=>p[1]))
 const fits=(x,y)=>x<=bed[0]+1e-6&&y<=bed[1]+1e-6
 const snug=!fits(w+6,h+6)&&!fits(h+6,w+6)
 const lip=snug?1.7:3,edge=snug?2.1:3
 const W=w+edge,H=h+edge
 const path=[[-lip,-lip],[W,-lip],[W,H],[-lip,H]]
 const fences=[[-lip,2,lip,H-2],[2,-lip,W-2,lip]]
 const mean=k=>targets.reduce((s,p)=>s+p[k],0)/targets.length
 const center=[mean(0),mean(1)],dashes=[]
 let radius=Infinity
 for(const [i,[x,y]] of targets.entries()){
  const [u,v]=targets[(i+1)%targets.length],dx=u-x,dy=v-y,len=Math.hypot(dx,dy)
  radius=Math.min(radius,Math.abs(dx*(center[1]-y)-dy*(center[0]-x))/len)
  // Leave continuous webs between short slots. The pinholes own the corners.
  const count=Math.min(5,Math.floor((len-6)/18))
  const at=t=>[x+t*dx,y+t*dy]
  for(let k=1;k<=count;k++){
   const t=k/(count+1),r=Math.min(5/len,.21/(count+1))
   dashes.push([at(t-r),at(t+r)])
  }
 }
 // In a convex cap this leaves >=10 mm perpendicular to each mark line.
 const window=radius>22?targets.map(p=>p.map((u,k)=>u+(center[k]-u)*10/radius)):null
 return {path,fences,window,dashes}
}
