// Packing reserves a rough envelope for every key. On the bench combine
// adjacent equal profiles, leaving the surplus together at the far end.
// All coordinates stay in mm. Display units never move a cut or drill point.
export function shopLayout(plan){
 if(!plan||plan.cnc)return plan
 const gap=plan.gap
 const bins=plan.bins.map(bin=>{
  const vertical=bin.across,axis=vertical?'y':'x',cross=vertical?'x':'y'
  const along=vertical?'h':'w',across=vertical?'w':'h'
  const items=[]
  let parent
  for(const p of bin.items){
   if(!p.repeatKey){items.push(p);parent=null;continue}
   const width=vertical?p.netW:p.netH,repeat=vertical?p.netH:p.netW
   if(!parent||p.strip!==parent.strip||p.repeatKey!==parent.repeatKey||
      width!==parent.run.width||repeat!==parent.run.repeat||
      Math.abs(p[cross]-parent[cross])>1e-5||Math.abs(p[axis]-parent.run.end-gap)>1e-5){
    const run={sheet:bin.number,lumber:bin.lumber,strip:p.strip,vertical,start:p[axis],stock:p.stock,
     width,repeat,gap,blanks:[]}
    parent={...p,run}
    items.push(parent)
   }
   const r=parent.run,pos=r.blanks.length*(repeat+gap)
   const dx=vertical?0:pos,dy=vertical?pos:0
   const outline=p.shape.map(([x,y])=>[dx+x,dy+y])
   // Mark one retained end on the uncut strip. Square through this
   // center tick before removing the notch. Both lips bear on true edges.
   const marks=[vertical?[width/2,pos+repeat]:[pos+repeat,width/2]]
   if(p.shape.length===8)marks.push(outline[4],outline[5])
   r.blanks.push({id:p.id,dx,dy,outline,marks})
   r.end=p[axis]+p[along]
   parent[along]=r.end-r.start
   r.wood=[parent.w,parent.h]
   if(pos+repeat>parent[along]+1e-6||width>parent[across]+1e-6)throw Error('Key strip exceeds its stock.')
  }
  return {...bin,items}
 })
 return {...plan,bins}
}
export function keyRuns(plan,groups){
 if(!plan||plan.cnc)return []
 const byKey=new Map()
 for(const [i,g] of groups.entries())for(const id of g.ids)byKey.set(id,'P'+String(i+1).padStart(3,'0'))
 return shopLayout(plan).bins.flatMap(b=>b.items.filter(p=>p.run).map(p=>{
  const code=byKey.get(p.id)
  if(!code||p.run.blanks.some(q=>byKey.get(q.id)!==code))throw Error('Check key strip '+p.id)
  return {...p.run,code}
 }))
}
