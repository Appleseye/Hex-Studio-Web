// Volumes in mm³. Sections are sampled between geometric transitions.
// The core must survive the wall offsets and have material above AND below
// it. Sparse infill only applies there, never to empty space inside a tile.
const filamentArea=Math.PI*(1.75/2)**2
const density=1.24 // Generic PLA, grams/cm³
export const profiles=[
 {name:'Standard',loops:2,bottom:.6,top:1,infill:.15},
 {name:'Reinforced',loops:4,bottom:1.2,top:1.2,infill:.15}
]
export const assumptions=builtIn=>'1.75 mm PLA · 1.24 g/cm³ · 0.20 mm layers · 15% tile infill. Standard uses 2 walls, 5 top and 3 bottom layers'+(builtIn?'':', 15% key infill')+'. Reinforced uses 4 walls, 6 top and bottom layers'+(builtIn?'. Tabs use the same settings as the tiles.':' and solid keys.')+' Excludes purge, brims and supports. Confirm in your slicer.'
export function material(volume){
 return {grams:volume*density/1000,meters:volume/filamentArea/1000}
}
export function usage(volume){
 const {grams,meters}=material(volume)
 const format=x=>x<10?+x.toFixed(1):Math.round(x)
 return format(grams)+' g · '+format(meters)+' m'
}
export function filamentModel({Manifold,Mesh,CrossSection}){
 const cache=new WeakMap()
 return function model(mesh,faceDown=true){
  if(cache.has(mesh))return cache.get(mesh)
  const solid=new Manifold(new Mesh(mesh))
  const sections=new Map()
  try{
   const full=solid.volume(),bounds=solid.boundingBox(),height=bounds.max[2]-bounds.min[2]
   const section=z=>{
    const at=+(faceDown?bounds.max[2]-z:bounds.min[2]+z).toFixed(6)
    if(!sections.has(at))sections.set(at,solid.slice(at))
    return sections.get(at)
   }
   // Split at horizontal faces (including pocket floors and the inside
   // ceiling). Sample sloping pads more frequently than straight walls.
   const levels=new Set([0,height]),p=mesh.vertProperties,idx=mesh.triVerts
   for(let i=0;i<idx.length;i+=3){
    const z=p[idx[i]*3+2]
    if(z===p[idx[i+1]*3+2]&&z===p[idx[i+2]*3+2])levels.add(faceDown?bounds.max[2]-z:z-bounds.min[2])
   }
   const values=profiles.map(({loops,top,bottom,infill})=>{
    const wall=.42+.45*(loops-1)
    const stops=[...new Set([...levels].flatMap(z=>[z,z+bottom,z-top]))].filter(z=>z>=bottom&&z<=height-top).sort((a,b)=>a-b)
    let core=0
    for(let i=1;i<stops.length;i++){
     const span=stops[i]-stops[i-1]
     if(span<1e-5)continue
     const n=Math.ceil(span/(faceDown&&stops[i]<=height-32?12:2))
     for(let j=0;j<n;j++){
      const z=stops[i-1]+(j+.5)*span/n
      const inner=section(z).offset(-wall,'Miter')
      try{
       if(inner.area()<1e-6)continue
       const sparse=CrossSection.intersection([inner,section(z-bottom),section(z+top)])
       try{core+=sparse.area()*span/n}finally{sparse.delete()}
      }finally{inner.delete()}
     }
    }
    return full-(1-infill)*Math.min(core,full)
   })
   const sample={full,values}
   cache.set(mesh,sample)
   return sample
  }finally{
   for(const s of sections.values())s.delete()
   solid.delete()
  }
 }
}
export function filamentPlan(bins,tiles,key){
 return profiles.map(({name},index)=>{
  const one=key?(index?key.full:key.values[index]):0
  let bodies=0,keys=0
  const plates=bins.map(bin=>{
   let volume=0
   for(const {id} of bin.items){
    if(id){const v=tiles[id-1].values[index];bodies+=v;volume+=v}
    else {keys+=one;volume+=one}
   }
   return volume
  })
  return {name,plates,bodies,keys,total:bodies+keys}
 })
}
export const report=plans=>plans.map(p=>p.name+' ~'+usage(p.total)).join('   /   ')
