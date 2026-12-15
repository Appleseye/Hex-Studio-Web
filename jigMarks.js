// Shallow, single-line lettering cut into the non-contact tops of both wings.
// The local u axis follows each wall and k points away from it.
const pen={
 0:'0020240400',1:'011014 0424',2:'002022020424',3:'00202404 0222',4:'000222 2024',
 5:'200002222404',6:'200004242202',7:'002024',8:'0020240400 0222',9:'220200202404',
 E:'20000424 0212',H:'0004 2024 0222',M:'0400122024',I:'0020 1014 0424',
 N:'04002420',X:'0024 0420','/':'0420'
}
function strokes(cuts,text,point){
  for(const [i,ch] of [...text].entries()){
   if(ch===' ')continue
   for(const path of pen[ch].split(' ')){
    let p
    for(let j=0;j<path.length;j+=2){
     const q=point(4*i+Number(path[j]),Number(path[j+1]))
     if(p){
      const dx=q[0]-p[0],dy=q[1]-p[1],f=.255/Math.hypot(dx,dy),x=f*dx,y=f*dy
      cuts.push([[p[0]-x+y,p[1]-y-x],[q[0]+x+y,q[1]+y-x],[q[0]+x-y,q[1]+y+x],[p[0]-x-y,p[1]-y+x]])
     }
     p=q
    }
   }
  }
 }

// End-face labels remain visible beside the web. X runs across the wing
// in the local end plane, Y is height above the bench. Never cut the pads.
export function grooveMarks(centers,side,radius){
 const cuts=[]
 for(const [i,z] of centers.entries()){
  const text=String(i+1)
  strokes(cuts,text,(x,y)=>[side*radius/2+(x-(text.length*2-1))*1.1,z+(2-y)*1.32])
 }
 return cuts
}
export function jigMarks({angle,count,arm,mark}){
 const a=angle*Math.PI/360,c=Math.cos(a),s=Math.sin(a),cuts=[]
 function line(text,side,lo,hi,k,scale){
  const pitch=Math.min(scale,(hi-lo-.64)/(text.length*4-2))
  if(pitch<.495)throw Error('Jig label exceeds wing.')
  const pos=(lo+hi)/2
  // Both baselines read left to right with the outside of the arm facing up.
  const point=(i,j)=>{
   const u=pos+side*(i-(text.length*2-1))*pitch,v=k+(2-j)*scale
   return [u*c-v*s,side*(u*s+v*c)]
  }
  strokes(cuts,text,point)
 }
 const end=arm-.65
 // Omit the H prefix if the top label on a small shoe needs more space.
 const ht='H'+mark.height
 line(end+2.4-.64<(ht.length*4-2)*.495?ht.slice(1):ht,1,-2.4,end,10.4,.8)
 line('E'+mark.edge,-1,-2.4,end,10.4,.8)
 line(count+'X',1,7.35,end,6.35,.77)
 line(mark.unit,-1,7.35,end,6.35,.77)
 // Polygon silhouette beside the set count, clear of the drip cutout.
 const u=(arm+(count===3?10.4:8.6))/2
 cuts.push(Array.from({length:count},(_,i)=>{
  const b=2*Math.PI*i/count,r=u+1.7*Math.cos(b),k=2.4+1.7*Math.sin(b)
  return [r*c-k*s,r*s+k*c]
 }))
 return cuts
}
