import * as T from 'three'

// Join the same 32-facet crown used on every printed corner. Straight
// spans meet the crowns tangentially. Web thickness is illustrative.
function strap({poses,radius,width}){
 const angle=Math.PI/poses.length
 const loop=r=>poses.flatMap(({x,y,angle:a})=>Array.from({length:33},(_,i)=>{
  const f=a+angle*(i/16-1)
  return new T.Vector2(x+r*Math.cos(f),y+r*Math.sin(f))
 }))
 const shape=new T.Shape(loop(radius+1))
 shape.holes.push(new T.Path(loop(radius).reverse()))
 return new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false})
}

// The seam viewer owns the two groups and disposes resources on close.
export function showRingFit(group,band,use,compare){
 const {triVerts,vertProperties}=band.seated
 const raw=new T.BufferGeometry()
 raw.setAttribute('position',new T.BufferAttribute(vertProperties,3))
 raw.setIndex(new T.BufferAttribute(triVerts,1))
 const body=use(raw.toNonIndexed())
 raw.dispose()
 body.computeVertexNormals()
 const blue=use(new T.MeshStandardMaterial({color:0x78cde6,roughness:.58}))
 const move=compare?band.release:0
 for(const {x,y,angle} of band.poses){
  const shoe=new T.Mesh(body,blue)
  shoe.rotation.z=angle+Math.PI
  shoe.position.set(x+move*Math.cos(angle),y+move*Math.sin(angle),0)
  group.add(shoe)
 }
 if(compare)return
 const web=use(strap(band))
 const orange=use(new T.MeshStandardMaterial({color:0xe47734,roughness:.88}))
 for(const z of band.levels){
  const loop=new T.Mesh(web,orange)
  loop.position.z=z-band.width/2
  group.add(loop)
 }
}
