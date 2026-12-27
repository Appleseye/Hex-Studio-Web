const bevelHeight=(t,d)=>t.face.bevel?.height??(d.bevel_enabled&&d.bevel_width>0&&d.bevel_width<t.flat/2&&d.bevel_height<t.h?d.bevel_height:0)
function outerPoint(t,i,steps,bevel){
 const j=Math.floor(i/steps),f=(i%steps)/steps
 const [x,y]=t.points[j],[u,v]=t.points[(j+1)%t.n]
 return [x+(u-x)*f,y+(v-y)*f,bevel?t.face.points[t.face.rim[i]][2]-bevel:0]
}

// Tile coordinates are the print coordinates for an image relief. The rim
// is on Z=0. The same boundary samples drive CAD and immediate feedback.
export function reliefBody(t,d,base=true){
 const {points,triangles,rim}=t.face,vertices=points.slice(),indices=triangles.slice()
 const bevel=bevelHeight(t,d)
 const steps=rim.length/t.n
 const bottom=[],shoulder=[]
 for(let i=0;i<rim.length;i++){
  const p=outerPoint(t,i,steps,bevel)
  shoulder.push(bevel?vertices.push(p)-1:rim[i])
  bottom.push(vertices.push(bevel?[p[0],p[1],0]:p)-1)
 }
 const center=base?vertices.push([0,0,0])-1:null
 for(let i=0;i<rim.length;i++){
  const j=(i+1)%rim.length
  const band=(a,b)=>indices.push([a[i],a[j],b[j]],[a[i],b[j],b[i]])
  if(bevel)band(shoulder,rim)
  band(bottom,shoulder)
  if(base)indices.push([center,bottom[j],bottom[i]])
 }
 return {vertices,indices}
}

// Leave a flat bearing plane under the lowest point. Grow the shoulders
// inwards at 1:1, with thin vertical webs only for wider openings. The
// open span is bounded even on a low, wide tile with little ramp height.
export const skin=2.4,web=1.2
// Two extrusion lines per light web at 0.45 mm. Retain the wider rim
// on taller walls and the original pad dimensions at every socket.
export function backing(low,light){
 if(!light)return {wall:skin,roof:skin,rib:web,span:6,rise:3}
 return {wall:low>24?skin:1.8,roof:1.6,rib:low>18?web:.9,span:8,rise:2}
}
export function vault(t,d){
 const {low}=t.face
 const {wall,roof,rib,span:bridge,rise:maxRise}=backing(low,t.section&&!d.heavyBacking)
 const H=low-roof
 const ranges=[0,1].map(i=>{
  const coords=t.points.map(p=>p[i])
  return [Math.min(...coords)+wall,Math.max(...coords)-wall]
 })
 const span=([a,b])=>b-a
 const axis=span(ranges[0])<=span(ranges[1])?0:1
 const [left,right]=ranges[axis],width=right-left
 const rise=Math.min(maxRise,Math.max(0,H-1.2))
 const count=Math.max(1,Math.ceil((width+rib)/(bridge+2*rise+rib)))
 const bay=(width+rib)/count-rib
 const slope=Math.min(rise,Math.max(0,(bay-4)/2))
 const [a,b]=ranges[1-axis]
 return {H,axis,count,web:rib,bay,slope,left,front:a-2,run:b-a+4,bridge:bay-2*slope}
}

// Integrate each triangle's mean height over its signed XY area. Vertical
// walls and the bed contribute zero, so the quick estimate can skip them.
function prism(a,b,c){
 return ((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))*(a[2]+b[2]+c[2])/6
}
export function reliefVolume(t,d){
 const {points,triangles,rim}=t.face
 let total=0
 for(const tri of triangles)total+=prism(points[tri[0]],points[tri[1]],points[tri[2]])
 const bevel=bevelHeight(t,d)
 if(bevel){
  // Match the exact diagonal used by the bevel band in reliefBody.
  const steps=rim.length/t.n
  let a=outerPoint(t,0,steps,bevel)
  for(let i=0;i<rim.length;i++){
   const j=(i+1)%rim.length,b=outerPoint(t,j,steps,bevel)
   total+=prism(a,b,points[rim[j]])+prism(a,points[rim[j]],points[rim[i]])
   a=b
  }
 }
 return total
}
