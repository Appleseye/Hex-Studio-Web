// Coordinates are in crop pixels. Measure distance to a segment, so a
// slow drag and a fast swipe make the same mark, including on touch.
export function brushStroke({w,h},before,tool,diameter,force,limit){
 const selection=tool==='add'||tool==='erase'
 const radius=Math.max(1,Math.min(w,h)*diameter/200)
 const pixels=before.slice()
 const delta=Math.round(force*127/100)*(tool==='lower'?-1:1)
 let last
 return (x,y)=>{
  const [a,b]=last??[x,y]
  last=[x,y]
  const dx=x-a,dy=y-b,len=dx*dx+dy*dy
  const left=Math.max(0,Math.floor(Math.min(a,x)-radius)),right=Math.min(w,Math.ceil(Math.max(a,x)+radius))
  const bottom=Math.min(h,Math.ceil(Math.max(b,y)+radius))
  for(let j=Math.max(0,Math.floor(Math.min(b,y)-radius));j<bottom;j++)for(let i=left;i<right;i++){
   const u=i+.5-a,v=j+.5-b,t=len?Math.min(1,Math.max(0,(u*dx+v*dy)/len)):0
   const d=Math.sqrt((u-t*dx)**2+(v-t*dy)**2)/radius
   if(d>=1)continue
   const k=j*w+i
   if(selection){
    const weight=Math.min(1,(1-d)*6)
    if(tool==='add')pixels[k]=Math.max(pixels[k],Math.round(255*weight))
    else pixels[k]=Math.min(pixels[k],Math.round(255*(1-weight)))
   }else{
    const r=Math.min(1,(1-d)*1.6),weight=r*r*(3-2*r)*(limit?limit[k]/255:1)
    const step=tool==='restore'?128-before[k]:delta
    const next=Math.max(1,Math.min(255,before[k]+Math.round(step*weight)))
    // Only the strongest hit of this pass counts. A new stroke builds up.
    if(Math.abs(next-before[k])>Math.abs(pixels[k]-before[k]))pixels[k]=next
   }
  }
  return pixels
 }
}
