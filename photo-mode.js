// Older designs have only curvature. Keep their exact sampling and bevels
// until the user explicitly selects a different surface.
export const surfaceMode=d=>d.curvature?d.photoMode==='sculpted'?'sculpted':'continuous':'flat'
export const sculptDefaults={tilt:100,bend:100,abstraction:25}
export const nozzleSizes=[.2,.25,.3,.4,.5,.6,.8,1]
export const layerSizes=[.05,.08,.1,.12,.15,.16,.2,.24,.28,.3,.32,.4]
export function chooseSurface(d,mode){
 if(mode===surfaceMode(d))return
 if(mode==='sculpted'){
  d.photoMode=mode
  d.curvature=100
  d.bevel_enabled=true
  if(!d.bevel_width)d.bevel_width=.6
 }else{
  delete d.photoMode
  d.curvature=mode==='flat'?0:100
  if(mode==='continuous')d.bevel_enabled=false
 }
}

// The width is the minimum setback normal to any edge. Irregular cells
// use a scaled copy around their seed, exactly as the CAD shell does.
// A pair of neighboring bevels should open at least one nozzle width.
// These are visibility heuristics, not printer or slicer guarantees.
const none={width:0,height:0},omitted={...none,omitted:true}
export function adaptiveBevel(d,flat){
 if(!d.bevel_enabled||!d.bevel_width)return none
 const nozzle=d.nozzle??.4,layer=d.layerHeight??.2
 const width=Math.min(d.bevel_width,flat*.12,(flat-2*nozzle)/2)
 if(width+1e-8<nozzle*.5||d.bevel_height+1e-8<layer)return omitted
 const target=Math.min(d.bevel_height,Math.max(layer,width*1.25))
 const height=Math.min(d.bevel_height,Math.max(1,Math.floor(target/layer+1e-7))*layer)
 return {width,height}
}
export function edgeSummary(d,parts){
 let small=0,omitted=0,reduced=0
 for(const t of parts){
  if(t.flat<2*(d.nozzle??.4))small++
  const b=t.face?.bevel
  if(b?.omitted)omitted++
  else if(b?.width&&(b.width<d.bevel_width-1e-6||b.height<d.bevel_height-1e-6))reduced++
 }
 return {omitted,reduced,small}
}
