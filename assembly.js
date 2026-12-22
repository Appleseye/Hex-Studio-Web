import {seatLocations} from './fabrication.js'

// Assembly coordinates. The tab is widest at the open rim. With the
// finished face on the bed, the ramp grows out of the wall gradually.
export const tabSpec={reach:4,half:2.5,slope:1.1,clearance:.15,axial:.2,overlap:.4}
export const tabRoot=depth=>+(depth-tabSpec.axial).toFixed(4)
// A rim-down tongue grows directly from the bed. Only a face-down
// tongue needs to grow out from the wall on successive layers.
export const tabSlope=t=>t?.face||t?.rimDown?0:tabSpec.slope

// Tab direction is part of an existing print. Preserve that ordering even
// on a disconnected drawing while it is still being edited.
function tabOrder(parts,adj){
 const near=parts.map(t=>Math.hypot(t.x,t.y)),score=parts.map(()=>0),order=[]
 while(order.length<parts.length){
  let i=-1
  for(const {i:j} of parts)if(score[j]>=0&&(i<0||score[j]>score[i]||score[j]===score[i]&&near[j]<near[i]))i=j
  score[i]=-1;order.push(i)
  for(const [j] of adj[i])if(score[j]>=0)score[j]++
 }
 return order
}

function neighbors(parts,edges){
 const adj=parts.map(()=>[])
 for(const [k,[i,j]] of edges.entries()){adj[i].push([j,k]);adj[j].push([i,k])}
 return adj
}

// Start at an outside corner. Sweep the short rows in alternating directions.
// Try several bearings because a ring, a branch and a rectangular grid have
// different good starting edges. Each new run must touch the existing build.
function sweep(parts,adj){
 const dist=(a,b)=>Math.hypot(parts[b].x-parts[a].x,parts[b].y-parts[a].y)
 let best,cost=Infinity
 for(let k=0;k<12;k++){
  const angle=k*Math.PI/6,c=Math.cos(angle),s=Math.sin(angle)
  const along=parts.map(t=>t.x*c+t.y*s),across=parts.map(t=>t.y*c-t.x*s)
  const earlier=(i,j)=>Math.abs(along[i]-along[j])>1e-6?along[i]<along[j]:across[i]<across[j]
  const first=parts.reduce((a,{i})=>earlier(i,a)?i:a,0)
  const order=[],open=new Set([first]),seen=new Set()
  let length=0,returns=0,prev
  const degree=adj.map(v=>v.length)
  // Complete the nearby ends of a branch before advancing past them.
  const prefer=(i,j)=>{
   if(!degree[i]&&degree[j])return true
   if(degree[i]&&!degree[j])return false
   return earlier(i,j)
  }
  while(open.size){
   let i
   // Keep the work at the last seam whenever possible. At a dead end
   // resume from the closest unbuilt branch, never a disconnected island.
   for(const [j] of adj[prev]||[])if(open.has(j)&&(i===undefined||prefer(j,i)))i=j
   // Finish short offshoots around the same anchor before walking away.
   // Never postpone the second of two adjacent tips to the end of a job.
   if(prev!==undefined){
    const here=adj[prev].filter(([j])=>seen.has(j)).map(([j])=>j)
    for(const j of open)if(degree[j]===0&&adj[j].some(([u])=>here.includes(u))){
     if(i===undefined||degree[i]>0||earlier(j,i))i=j
    }
   }
   if(i===undefined)for(const j of open){
    if(i===undefined){i=j;continue}
    const delta=dist(prev,j)-dist(prev,i)
    if(delta<-.000001||Math.abs(delta)<.000001&&earlier(j,i))i=j
   }
   if(prev!==undefined){
    const step=dist(prev,i)
    if(!adj[prev].some(([j])=>j===i))returns++
    length+=step+Math.max(0,along[prev]-along[i])
   }
   order.push(i);seen.add(i);open.delete(i)
   for(const [j] of adj[i])if(!seen.has(j)){degree[j]--;open.add(j)}
   prev=i
  }
  if(order.length!==parts.length)throw Error('Join the separate groups before opening the guide.')
  // Prefer fewer restarts, then less travel and backtracking.
  const value=length*(1+3*returns/parts.length)+.25*(Math.max(...across)-Math.min(...across))
  if(value<cost-.000001){cost=value;best=order}
 }
 return best
}

export function sequence({parts,edges}){
 if(!parts.length)return []
 const adj=neighbors(parts,edges),tabs=!!parts[0].tabs
 const order=tabs?parts.slice().sort((a,b)=>a.install-b.install).map(t=>t.i):sweep(parts,adj)
 const steps=[],done=new Set(),rank=new Map()
 let step
 for(const i of order){
  const joins=adj[i].filter(([j])=>done.has(j)).sort(([a],[b])=>rank.get(b)-rank.get(a))
  if(done.size&&!joins.length)throw Error('Join the separate groups before opening the guide.')
  const anchor=joins[0]?.[0]
  // A fork can continue from a recent neighbor within this same group.
  // Record exactly which seams close as each piece goes in.
  const nearby=step&&(step.added.includes(anchor)||step.placements[0].anchor===anchor)
  if(!step||step.added.length===6||(!tabs&&!nearby)){
   step={added:[],placements:[],keys:[],done:new Set(done)}
   steps.push(step)
  }
  const keys=joins.map(([,k])=>k)
  step.added.push(i);step.keys.push(...keys)
  step.placements.push({i,anchor,keys})
  rank.set(i,done.size);done.add(i);step.done.add(i)
 }
 return steps
}

// Install upright. Every earlier neighbor owns the tab. The new tile
// receives sockets on all selected seams with those neighbors.
export function assignTabs(parts,edges,order=tabOrder(parts,neighbors(parts,edges))){
 order.forEach((i,k)=>{parts[i].tabs=[];parts[i].install=k+1})
 const seats=parts.map(t=>seatLocations(t,1))
 return edges.map(([i,j,s])=>{
  const a=parts[i],b=parts[j]
  const slot=a.sides.indexOf(s),p=seats[i][slot]
  const k=seats[j].findIndex(q=>Math.hypot(a.x+p.x-b.x-q.x,a.y+p.y-b.y-q.y)<1e-5)
  if(k<0)throw Error('Cannot match integrated tab to its socket.')
  if(a.install<b.install)a.tabs.push(s)
  else b.tabs.push(b.sides[k])
  return [a,slot,b,k]
 })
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
