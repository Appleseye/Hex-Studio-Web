import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
const $=id=>document.getElementById(id),stage=$('stage'),lib=JSON.parse($('parts').textContent)
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,6000)
cam.up.set(0,0,1)
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
stage.prepend(renderer.domElement)
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
const orbit=new OrbitControls(cam,renderer.domElement)
orbit.minZoom=.3;orbit.maxZoom=15
scene.add(new T.HemisphereLight(0xfff4e8,0xf1d2bc,1.6))
for(const [x,y,z,p] of [[-3,-4,6,2.35],[1,3,-4,1.8],[5,1,2,1.25]]){
 const l=new T.DirectionalLight(0xfff8ec,p);l.position.set(x,y,z);scene.add(l)
}
const root=new T.Group();scene.add(root)
const render=()=>renderer.render(scene,cam)
orbit.addEventListener('change',render)
let name='Miter',mode=0,objects=[],height
const meta=['Three hexagons','Face A','Face B','Wall miters','Cap fit','Key & slots']
let seed=37
function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=1024
const ctx=canvas.getContext('2d')
ctx.fillStyle='#fbf0e1';ctx.fillRect(0,0,1536,1024)
for(let i=0;i<5100;i++){
 const y=random()*1040-8
 ctx.strokeStyle='rgba(85,39,14,'+(.025+random()**4*.23)+')'
 ctx.lineWidth=.17+random()**3*1.7
 const x0=random()*2100-700,x1=x0+40+random()*1500
 ctx.beginPath()
 for(let x=x0;x<x1;x+=8)ctx.lineTo(x,y+1.6*Math.sin(x/114+y/43)+3.2*Math.sin(x/317-y/73)+.36*Math.sin(x/31+y/5)+.35*random())
 ctx.stroke()
}
const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4
function wood(p){
 const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(p.pos,3)
 geo.setAttribute('position',pos);geo.computeVertexNormals()
 const n=geo.attributes.normal,col=[],uv=[]
 for(let i=0;i<pos.count;i++){
  const z=Math.abs(n.getZ(i)),bevel=z>.002&&z<.9999
  const tint=new T.Color(p.kind==='key'?0x75d7cf:bevel?0xffc987:p.kind==='cap'?0xb68054:p.group===1?0x985e3c:0xa66b46)
  col.push(tint.r,tint.g,tint.b)
  uv.push((pos.getX(i)+pos.getZ(i)*.36)/450,(pos.getY(i)+pos.getZ(i)*.78)/280)
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.78,flatShading:true,side:T.DoubleSide}))
 mesh.add(new T.LineSegments(new T.EdgesGeometry(geo,19),new T.LineBasicMaterial({color:0x28190f,transparent:true,opacity:.65})))
 return mesh
}
const dir=new T.Vector3()
function arrange(){
 const f=+$('progress').value/100
 $('num').textContent=Math.round(f*100)+'%'
 for(const {p,m} of objects){
  m.position.set(0,0,0);m.quaternion.identity();m.scale.setScalar(1)
  if(mode===1)m.rotation.x=Math.PI
  else if(mode>2||mode===0){
   m.applyMatrix4(new T.Matrix4().fromArray(p.transform))
   if(mode===0||mode===4){
    if(p.kind==='cap')m.position.z+=f*65
    if(mode===0){
     const spread=Math.max(0,f*1.5-.5)
     if(p.kind==='wall')m.position.addScaledVector(dir.set(...p.offset).normalize(),spread*20)
     if(p.kind==='key')m.position.z-=Math.min(1,f*3)*47
     if(p.kind!=='key'){
      m.position.x+=[-44,55,-8][p.group]*spread
      m.position.y+=[32,1,-55][p.group]*spread
     }
    }
   }
   if(mode===5&&p.kind==='key')m.position.z-=(1-f)*52
  }
 }
 render()
}
function reset(){
 const box=new T.Box3().setFromObject(root,true),center=box.getCenter(new T.Vector3())
 const focus=mode===5?new T.Vector3(center.x,center.y,13):center
 const eye=[[1.25,-1.6,1.23],[.01,-.3,1],[.01,-.3,1],[-1.9,.25,1.11],[.65,-1.68,.88],[1.42,.12,-.65]][mode]
 cam.position.copy(focus).addScaledVector(dir.set(...eye).normalize(),1800);orbit.target.copy(focus)
 cam.zoom=1;cam.lookAt(focus);cam.updateMatrixWorld()
 const b=new T.Box3(),v=new T.Vector3()
 root.updateMatrixWorld()
 for(const m of root.children){
  const a=m.geometry.attributes.position
  for(let i=0;i<a.count;i++)b.expandByPoint(v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
 }
 const aspect=stage.clientWidth/stage.clientHeight,dim=b.getSize(new T.Vector3())
 height=Math.max(dim.x/aspect,dim.y)*1.24
 if(mode===0)height=Math.max(height,485,495/aspect)
 if(mode===4)height=Math.max(height,242)
 if(mode===5)height=Math.max(182,134/aspect)
 cam.top=height/2;cam.bottom=-height/2;cam.left=-height*aspect/2;cam.right=-cam.left
 cam.updateProjectionMatrix();orbit.update();render()
}
function show(i){
 mode=i
 for(const child of root.children)child.traverse(m=>{m.geometry.dispose();m.material.dispose()})
 root.clear();objects=[]
 const d=lib[name],mit=name==='Miter'
 const text=[
  ['Three hexagons','Each hexagon has six walls and a cap. Pull the parts apart to see the joints hidden inside the finished piece.',['Wall stock','9 mm','Across flats','120 mm','Height','60 / 83 / 105 mm'],'Explode',54],
  ['Outside face',mit?'This is the placement map. The outside stays flat. Start with the inside facing up on the machine.':'The cap bevels are on this face. Keep the stock intact for registration before flipping to B.',['Stock','940 × 390 mm','Pieces','24','Machine A',mit?'No':'Cap bevels']],
  ['Inside face',mit?'All miters are accessible from this side. The bright facets are cut surfaces. Keep each piece held through release.':'The same pieces after a flip about the long axis. The cap numbers, wall slots and wall miters are on this side.',['Part gap',mit?'20 mm':'12.39 mm','Wall ends','30° off square','Top joint',mit?'45° miter':'Square']],
  ['Slotted wall','The long points stay on the outside. Look along the two short edges to see how the walls close into a hexagon.',['Ends','30° off square','Included V','60°','Top',mit?'45° off square':'Square']],
  ['Cap and ring',mit?'The inside of each wall stops 9 mm below its outside edge. The cap has the complementary 45° face on all six sides.':'The cap rests on square wall tops. Only the upper perimeter gets the decorative bevel.',['Cap stock','9 mm','Joint',mit?'45° to 45°':'Full cap','Edge drop',mit?'9 mm':'1.5 mm'],'Lift cap',66],
  ['Through the rim','Two walls share a flush U-key. The small arcs leave room for a round cutter while the flat center sets the depth.',['Slot','9 × 13 mm','Key opening','18 × 27 mm','Detail cutter','3 mm or smaller'],'Seat key',14]
 ][mode]
 $('guide').href='Triptych-'+name+'.pdf'
 $('title').textContent=text[0];$('desc').textContent=text[1];$('idx').textContent='0'+(mode+1)+'    /    '+(mit?'MITERED':'BEVELED')+' CAP'
 $('facts').innerHTML=[0,2,4].map(i=>'<div>'+text[2][i]+'<strong>'+text[2][i+1]+'</strong></div>').join('')
 $('slide').hidden=!text[3];$('verb').textContent=text[3]||'';$('progress').value=text[4]??0
 $('foot').textContent=mode===1||mode===2?'Finished shapes in board coordinates. Waste is hidden. This is a placement view, not a toolpath simulation.':mode===5?'Viewed from underneath. Try a dry fit in actual stock before cutting the batch.':'From the exported STEP solids. Pale edges show the slopes. Teal marks the removable keys.'
 for(const p of d.parts){
  if(mode===3&&p.id!==d.pair[0]||mode===4&&(p.group!==0||p.kind==='key')||mode===5&&!d.pair.includes(p.id))continue
  const m=wood(p);root.add(m);objects.push({m,p})
 }
 if(mode===1||mode===2){
  const mat=new T.MeshStandardMaterial({color:0x435551,roughness:1})
  const board=new T.Mesh(new T.BoxGeometry(940,390,2),mat)
  board.position.set(470,mode===1?-195:195,mode===1?-12:-3)
  root.add(board)
 }
 for(const id of ['Miter','Bevel'])$(id).setAttribute('aria-pressed',id===name)
 ;[...$('nav').children].forEach((el,i)=>el.setAttribute('aria-pressed',i===mode))
 arrange();reset()
}
meta.forEach((t,i)=>{const el=document.createElement('button');el.textContent=t;el.onclick=()=>show(i);$('nav').append(el)})
for(const id of ['Miter','Bevel'])$(id).onclick=()=>{name=id;show(mode)}
$('progress').oninput=arrange;$('home').onclick=reset
new ResizeObserver(()=>{renderer.setSize(stage.clientWidth,stage.clientHeight);reset()}).observe(stage)
show(0)
