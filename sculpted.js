// Fit a separate quadratic to the photograph inside each polygon. The
// fit depends only on the footprint, not bevel size, mesh detail or where
// a printer plate ends. The caller supplies the tile's nominal elevation.
const motifs=new Map()
const flat=()=>0
const terms=5,stride=3+terms

// Each triangle in the centroid fan has three equal-weight interior
// samples. This rule integrates every quadratic exactly, including the
// first and second moments needed to keep the tile mean unchanged.
function stencil(points,scratch={}){
 let area=0,cx=0,cy=0
 let a=points.at(-1)
 for(const b of points){
  const w=a[0]*b[1]-a[1]*b[0]
  area+=w
  cx+=w*(a[0]+b[0])
  cy+=w*(a[1]+b[1])
  a=b
 }
 if(!area)return
 cx/=3*area
 cy/=3*area
 const rows=scratch.rows??=new Float64Array(points.length*3*stride)
 let k=0,xx=0,xy=0,yy=0
 for(const b of points){
  const x=a[0]-cx,y=a[1]-cy,u=b[0]-cx,v=b[1]-cy
  const weight=(x*v-y*u)/(3*area)
  for(let i=0;i<3;i++){
   const r=i===0?4:1,s=i===1?4:1
   const dx=(r*x+s*u)/6,dy=(r*y+s*v)/6
   rows[k]=dx;rows[k+1]=dy;rows[k+2]=weight
   xx+=weight*dx*dx;xy+=weight*dx*dy;yy+=weight*dy*dy
   k+=stride
  }
  a=b
 }
 // Center and whiten the coordinates so even long, thin cells have
 // comparable scales in both directions. In this frame both variances
 // are 1 and the mean of the cross term is 0.
 const sx=Math.sqrt(xx),shear=xy/sx,sy=Math.sqrt(yy-shear*shear)
 if(!(sx>0&&sy>0))return
 const gram=scratch.gram??=new Float64Array(terms*terms)
 gram.fill(0)
 for(let i=0;i<rows.length;i+=stride){
  const x=rows[i]/sx,y=(rows[i+1]-shear*x)/sy
  const j=i+3
  rows[j]=x
  rows[j+1]=y
  rows[j+2]=x*x+y*y-2
  rows[j+3]=x*x-y*y
  rows[j+4]=2*x*y
  for(let r=0;r<terms;r++){
   const w=rows[i+2]*rows[j+r]
   for(let c=0;c<=r;c++)gram[r*terms+c]+=w*rows[j+c]
  }
 }
 // Cholesky factor of the symmetric weighted least-squares matrix.
 // A collapsed or singular polygon has no reliable curvature.
 for(let i=0;i<terms;i++)for(let j=0;j<=i;j++){
  let v=gram[i*terms+j]
  for(let m=0;m<j;m++)v-=gram[i*terms+m]*gram[j*terms+m]
  if(i===j&&!(v>1e-12))return
  gram[i*terms+j]=i===j?Math.sqrt(v):v/gram[j*terms+j]
 }
 return {rows,cx,cy,sx,sy,shear,gram}
}

export function sculptPatch(t,read,width,workspace){
 // Regular tilings share point arrays. Voronoi polygons are usually
 // unique, so reuse only the temporary arrays, by polygon side count.
 const scratch=workspace?(workspace[t.points.length]??={}):undefined
 let fit=!workspace&&motifs.get(t.points)
 if(!fit){
  fit=stencil(t.points,scratch)
  if(!fit)return flat
  if(!workspace){
   if(motifs.size===8)motifs.delete(motifs.keys().next().value)
   motifs.set(t.points,fit)
  }
 }
 const {rows,cx,cy,sx,sy,shear,gram}=fit
 const x0=t.x+cx,y0=t.y+cy
 const p=scratch?(scratch.p??=new Float64Array(terms)).fill(0):new Float64Array(terms)
 let origin=0,mean=0,energy=0
 for(let i=0;i<rows.length;i+=stride){
  const z=read((x0+rows[i])/width,(y0+rows[i+1])/width)
  if(!i)origin=z
  const w=rows[i+2]*(z-origin)
  mean+=w
  energy+=w*(z-origin)
  for(let j=0;j<terms;j++)p[j]+=w*rows[i+3+j]
 }
 let explained=0
 for(let i=0;i<terms;i++){
  for(let j=0;j<i;j++)p[i]-=gram[i*terms+j]*p[j]
  p[i]/=gram[i*terms+i]
  explained+=p[i]*p[i]
 }
 for(let i=terms-1;i>=0;i--){
  for(let j=i+1;j<terms;j++)p[i]-=gram[j*terms+i]*p[j]
  p[i]/=gram[i*terms+i]
 }
 // An isolated highlight can otherwise extrapolate into a spike at
 // the rim. Keep curvature in proportion to how much of the signal
 // the patch actually explains. Exact planes and quadratics pass through.
 const variance=energy-mean*mean
 if(variance<=1e-20)return flat
 const confidence=Math.min(1,explained/variance)
 const [tx,ty,round,ridge,twist]=p
 return (x,y,tilt=1,bend=1,abstraction=.25)=>{
  const u=(x-cx)/sx,v=(y-cy-shear*u)/sy
  // Suppress directional curvature first, leaving a dome or bowl
  // proportioned to this polygon. Every term has zero area mean.
  const directional=ridge*(u*u-v*v)+twist*2*u*v
  return tilt*(tx*u+ty*v)+bend*confidence*(round*(u*u+v*v-2)+(1-abstraction)*directional)
 }
}
