import init from 'manifold-3d'
import {resolve,validate} from './model.js'
export const outline=[[-8,-5],[-2.2,-2.5],[2.2,-2.5],[8,-5],[8,5],[2.2,2.5],[-2.2,2.5],[-8,5]]
export async function kernel(){
 const m=await init();m.setup()
 const {Manifold:M,CrossSection:C}=m
 return function build(d,t){
  const owned=[],keep=o=>(owned.push(o),o)
  const section=p=>keep(new C([p]))
  const cube=(size,at)=>keep(keep(M.cube(size)).translate(at))
  const move=(solid,z)=>keep(solid.translate([0,0,z]))
  const rot=(solid,angle)=>keep(solid.rotate([0,0,angle]))
  const add=a=>keep(M.union(a))
  const hull=a=>keep(M.hull(a))
  const wing=section(outline)
  try{
   if(!t)return keep(wing.extrude(6.2)).getMesh()
   const {h,sides}=t,a=d.width/2,r=a*2/Math.sqrt(3),bw=d.bevel_enabled?d.bevel_width:0,bh=bw?d.bevel_height:0
   const hex=b=>section(Array.from({length:6},(_,i)=>[(a-b)*2/Math.sqrt(3)*Math.cos(i*Math.PI/3),(a-b)*2/Math.sqrt(3)*Math.sin(i*Math.PI/3)]))
   const shell=hex(0),body=[keep(shell.extrude(h-bh))]
   if(bh)body.push(move(keep(shell.extrude(bh,0,0,(a-bw)/a)),h-bh))
   const inner=move(keep(hex(2.4).extrude(h-2.38)),-.02)
   const union=[keep(add(body).subtract(inner))],cuts=[]
   const pad=hull([cube([11,16,14],[a-11,-8,0]),cube([2.4,16,22.6],[a-2.4,-8,0])])
   const pocket=keep(keep(keep(wing.offset(.1,'Miter')).extrude(6.22)).translate([a,0,-.02]))
   for(const s of sides){
    union.push(rot(pad,60*s-30));cuts.push(rot(pocket,60*s-30))
   }
   if(d.fluted&&h>26+bh){
    const groove=hull([cube([1,1.4,h-24-bh],[a-.02,-.7,24]),cube([1.45,1.4,h-24.9-bh],[a-.45,-.7,24.45])])
    for(let s=0;s<6;s++)for(const y of [-r/5,0,r/5])cuts.push(rot(keep(groove.translate([0,y,0])),60*s-30))
   }
   // Seven-segment recesses face the underside. The short bar defines orientation.
   if(d.numbers){
    const digits=String(t.i+1)
    const notch=(x,y,w,l)=>cube([w,l,.62],[x-w/2,y-l/2,h-2.42])
    const marks=[notch(0,5.2,4,.6)]
    for(let i=0;i<digits.length;i++){
     const cx=(i-(digits.length-1)/2)*7
     const segments=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgecd','abc','abcdefg','abcdfg'][digits[i]]
     for(const ch of segments){
      const [x,y,w,l]={a:[0,-3.5,5,1],b:[2,-1.75,1,3.6],c:[2,1.75,1,3.6],d:[0,3.5,5,1],e:[-2,1.75,1,3.6],f:[-2,-1.75,1,3.6],g:[0,0,5,1]}[ch]
      marks.push(notch(cx+x,y,w,l))
     }
    }
    cuts.push(add(marks))
   }
   const base=add(union),result=cuts.length?keep(base.subtract(add(cuts))):base
   if(!result.volume())throw Error('Empty mesh')
   return result.getMesh()
  }finally{for(const o of owned.reverse())o.delete()}
 }
}
export function binary(mesh,h){
 const {triVerts:idx,vertProperties:p,numProp}=mesh
 const buf=new Uint8Array(84+50*idx.length/3),view=new DataView(buf.buffer)
 view.setUint32(80,idx.length/3,true)
 let pos=84
 for(let i=0;i<idx.length;i+=3){
  const [a,b,c]=[0,1,2].map(j=>{const v=idx[i+j]*numProp;return h?[p[v],-p[v+1],h-p[v+2]]:[p[v],p[v+1],p[v+2]]})
  const u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j])
  const n=u.map((_,j)=>u[(j+1)%3]*v[(j+2)%3]-u[(j+2)%3]*v[(j+1)%3])
  const len=Math.hypot(...n)||1
  for(const x of [...n.map(x=>x/len),...a,...b,...c]){view.setFloat32(pos,x,true);pos+=4}
  pos+=2
 }
 return buf
}
export function snapshot(d,engine){
 const {parts,edges}=resolve(validate(d))
 const values={output:'assembly',tile_number:1,hex_width:d.width,tile_count:parts.length,minimum_height:d.minimum,maximum_height:d.maximum,
 top_bevel_width:d.bevel_enabled?d.bevel_width:0,top_bevel_height:d.bevel_height,layout:'custom',height_style:'custom',
 custom_coordinates:parts.map(t=>[t.q,t.r]),custom_heights:parts.map(t=>t.h),custom_tile_colors:parts.map(t=>t.color.slice(1).match(/../g).map(x=>parseInt(x,16)/255)),
 palette:d.palette.toLowerCase(),surface:d.fluted?'fluted':'plain',engrave_numbers:d.numbers,joint_clearance:.1,wall:2.4,face_thickness:2.4,seam:0,
 flow_angle:d.angle,wave_length:d.wavelength,wave_phase:d.phase,height_steps:0,retaining_screws:false,show_keys:true,explosion:12,bed_x:d.bed_x,bed_y:d.bed_y,bed_z:d.bed_z}
 return '// Hex Studio  •  '+edges.length+' keys. Set output to tile, underside, key or assembly.\n'+Object.entries(values).map(([k,v])=>k+' = '+JSON.stringify(v)+';').join('\n')+'\n'+engine
}
