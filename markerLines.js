// Working orientation after the plate is flipped onto the wood. Only the
// red strokes transfer to the blank. Saw kerfs lie beyond each end tick.
export function markerLines(j){
 const p=j.targets,[w,h]=j.wood
 if(j.type==='cap')return [[...p,p[0]]]
 if(j.type==='slot'||j.type==='notch')return [[[p[0][0],0],...p,[p[1][0],0]]]
 if(j.type==='strip'){
  const lines=[]
  let i=0
  for(const outline of j.outlines){
   const [x,y]=p[i++]
   lines.push(j.vertical?[[0,y],[w,y]]:[[x,0],[x,h]])
   if(outline.length===8){
    lines.push(outline.slice(3,7))
    i+=2
   }
  }
  return lines
 }
 if(j.guide)return [j.guide]
 if(j.ends)return [[[0,0],[j.ends[0],h],[w-j.ends[1],h],[w,0]]]
 return []
}
