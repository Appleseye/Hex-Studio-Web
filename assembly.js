import {seatLocations} from './fabrication.js'

// Assembly coordinates. The tab is widest at the open rim. With the
// finished face on the bed, the ramp grows out of the wall gradually.
export const tabSpec={reach:4,half:2.5,root:5.8,slope:1.1,clearance:.15}

// Grow one connected cluster. The center is a starting suggestion only.
// Assign a key to the step where its second tile appears.
export function sequence({parts,edges},allowIslands=false){
 const done=new Set(),steps=[],adj=parts.map(()=>[])
 for(const [k,[i,j]] of edges.entries()){adj[i].push([j,k]);adj[j].push([i,k])}
 const near=parts.map(t=>Math.hypot(t.x,t.y)),score=parts.map(()=>0)
 while(done.size<parts.length){
  const size=done.size?Math.min(6,parts.length-done.size):Math.min(parts.length,3)
  const added=[],keys=[]
  for(let n=0;n<size;n++){
   let i=-1
   for(const t of parts){
    const j=t.i
    if(done.has(j))continue
    if(i<0||score[j]>score[i]||score[j]===score[i]&&near[j]<near[i])i=j
   }
   if(!allowIslands&&done.size&&!score[i])throw Error('Join the separate groups before opening the guide.')
   for(const [j,k] of adj[i])if(done.has(j))keys.push(k);else score[j]++
   done.add(i);added.push(i)
  }
  steps.push({added,keys,done:new Set(done)})
 }
 return steps
}

// Install upright. Every earlier neighbor owns the tab. The new tile
// receives sockets on ALL already occupied seams, even in a closed loop.
export function assignTabs(parts,edges){
 const order=sequence({parts,edges},true).flatMap(step=>step.added)
 order.forEach((i,k)=>{parts[i].tabs=[];parts[i].install=k+1})
 const seats=parts.map(t=>seatLocations(t,1))
 for(const [i,j,s] of edges){
  const a=parts[i],b=parts[j]
  if(a.install<b.install){a.tabs.push(s);continue}
  const p=seats[i][a.sides.indexOf(s)]
  const k=seats[j].findIndex(q=>Math.hypot(a.x+p.x-b.x-q.x,a.y+p.y-b.y-q.y)<1e-5)
  if(k<0)throw Error('Cannot match integrated tab to its socket.')
  b.tabs.push(b.sides[k])
 }
}

// Reserve a conservative hull for everything that sticks out of the rim.
// This is separate from the nominal footprint used for layout and picking.
export function printEnvelope(t){
 if(!t.tabs?.length)return t.points
 const pts=t.points.slice()
 for(const [i,{x,y,angle}] of seatLocations(t,1).entries()){
  if(!t.tabs.includes(t.sides[i]))continue
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  for(const v of [-tabSpec.half,tabSpec.half])pts.push([x+tabSpec.reach*c-v*s,y+tabSpec.reach*s+v*c])
 }
 pts.sort(([x,y],[a,b])=>x-a||y-b)
 function chain(list){
  const out=[]
  for(const p of list){
   while(out.length>=2){
    const [a,b]=out.at(-2),[x,y]=out.at(-1)
    if((x-a)*(p[1]-b)-(y-b)*(p[0]-a)>1e-9)break
    out.pop()
   }
   out.push(p)
  }
  out.pop()
  return out
 }
 return chain(pts).concat(chain(pts.reverse()))
}
