// Group only neighbors that actually share a strip and an unbroken datum.
// The rough rect is larger than the key. Marks are absolute to the run.
export function keyRuns(plan,groups,inch){
 if(!plan||plan.cnc)return []
 const byKey=new Map(),runs=[],inset=inch?25.4/32:1
 for(const [i,g] of groups.entries())if(g.kind==='U-key'||g.kind==='Flat key'||g.kind==='Straight key')
  for(const id of g.ids)byKey.set(id,'P'+String(i+1).padStart(3,'0'))
 for(const [index,bin] of plan.bins.entries()){
  const vertical=bin.across,axis=vertical?'y':'x',cross=vertical?'x':'y'
  const parts=bin.items.filter(p=>byKey.has(p.id)).sort((a,b)=>a.strip-b.strip||a[axis]-b[axis])
  let row
  for(const p of parts){
   const code=byKey.get(p.id),start=p[axis],end=start+(vertical?p.h:p.w)
   if(!row||row.strip!==p.strip||row.code!==code||Math.abs(row.datum-p[cross])>1e-5||Math.abs(start-row.end-plan.gap)>1e-5){
    row={sheet:index+1,strip:p.strip,code,vertical,datum:p[cross],start,stock:p.stock,gap:plan.gap,blanks:[]}
    runs.push(row)
   }
   const dx=p.x-(vertical?row.datum:row.start),dy=p.y-(vertical?row.start:row.datum)
   const outline=p.shape.map(([x,y])=>[dx+x+inset,dy+y+inset])
   const corners=[outline[0],[dx+inset+p.netW,dy+inset+p.netH]]
   const marks=outline.length===8?[...corners,outline[4],outline[5]]:corners
   row.blanks.push({id:p.id,dx,dy,outline,marks})
   row.end=end
   row.wood=[dx+p.w,dy+p.h]
  }
 }
 return runs.filter(r=>r.blanks.length>=2)
}
