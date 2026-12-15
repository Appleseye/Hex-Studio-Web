import {roll} from './belt.js'
import {inches} from './units.js'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
const $=id=>document.getElementById(id)
const {items,files,skips,inch}=JSON.parse($('data').textContent)
const stage=$('stage'),scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.01,5000)
camera.up.set(0,0,1)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
stage.prepend(renderer.domElement)
const orbit=new OrbitControls(camera,renderer.domElement)
orbit.screenSpacePanning=true
const render=()=>renderer.render(scene,camera)
orbit.addEventListener('change',render)
const root=new T.Group()
scene.add(root,new T.HemisphereLight(0xfff6ef,0xc1ccd4,1.75))
for(const [x,y,z,k] of [[-2,-3,6,2.1],[1,3,1,1.05],[2,0,-3,.62]]){
 const light=new T.DirectionalLight(0xffffff,k)
 light.position.set(x,y,z);scene.add(light)
}
let current,mode='part',radius=1,source
const loader=new STLLoader()
function home(){
 const distance=radius*1.22/Math.sin(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)))
 orbit.target.set(0,0,0)
 camera.near=radius/500;camera.far=distance*40
 orbit.minDistance=radius*.1;orbit.maxDistance=distance*10
 camera.position.set(...(current?.angle?[2,-.14,1.87]:[.72,-1.48,1.31])).setLength(distance)
 camera.updateProjectionMatrix();orbit.update();render()
}
new ResizeObserver(()=>{
 const {clientWidth:w,clientHeight:h}=stage
 if(!w||!h)return
 renderer.setSize(w,h);camera.aspect=w/h;home()
}).observe(stage)
function mesh(geo,color,edges=true){
 const obj=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.63,metalness:.04,side:T.DoubleSide}))
 if(edges)obj.add(new T.LineSegments(new T.EdgesGeometry(geo,32),new T.LineBasicMaterial({color:0x31232a,transparent:true,opacity:.58})))
 root.add(obj);return obj
}
function wood(j,explode){
 if(j.angle){
  const a=j.angle*Math.PI/360,c=Math.cos(a),s=Math.sin(a),t=j.stock,u=Math.max(t*c/s+1,Math.min(j.edge/2+3,j.arm+9))
  for(const sign of [-1,1]){
   const points=[[0,0],[u*c,u*s],[u*c+t*s,u*s-t*c],[t/s,0]]
   const outline=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y*sign)))
   const obj=mesh(new T.ExtrudeGeometry(outline,{depth:j.height+4,bevelEnabled:false}),sign===1?0xedb778:0xcd844f)
   obj.position.set(explode?j.arm*.65:0,0,j.lift||0)
  }
 }else if(j.wood){
  const [w,h]=j.wood
  if(j.ends){
   const [a,b]=j.ends,depth=Math.min(w*.45,36)
   const outline=new T.Shape([[0,0],[w,0],[w-b,h],[a,h]].map(([x,y])=>new T.Vector2(x,y)))
   mesh(new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false}),0xe7a465).position.z=-depth
  }else mesh(new T.BoxGeometry(w,h,j.stock),0xe7a465).position.set(w/2,h/2,-j.stock/2)
  for(const p of j.outlines||[]){
   const pts=p.map(([x,y])=>new T.Vector3(x,y,.035))
   root.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x592926})))
  }
  if(j.guide){
   const points=j.guide.map(([x,y])=>new T.Vector3(x,y,.05))
   root.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0x612816})))
  }
  for(const [x,y] of j.targets)mesh(new T.CylinderGeometry(.47,.47,.08,16).rotateX(Math.PI/2),0x552b1d,false).position.set(x,y,0)
 }
}
// Build from the very same STL that goes to the slicer. Each repeated
// shoe sits on a real polygon vertex. The web follows the offset arc.
function assembly(j,geo,all,apart){
 const n=j.count,theta=Math.PI/n,R=j.edge/(2*Math.sin(theta)),A=R*Math.cos(theta)
 const t=j.stock,cut=t*Math.tan(theta)
 const board=new T.Shape([[-j.edge/2,0],[j.edge/2,0],[j.edge/2-cut,t],[-j.edge/2+cut,t]].map(p=>new T.Vector2(...p)))
 const height=j.rock?.wall??j.wall,thick=j.lift||0
 const strip=[]
 for(let i=0;i<(all?n:1);i++){
  const a=theta*2*i,u=Math.cos(a),v=Math.sin(a)
  const wall=mesh(new T.ExtrudeGeometry(board,{depth:height,bevelEnabled:false}),i%2?0xd69557:0xeaba80)
  const b=a+theta
  wall.rotation.z=b+Math.PI/2
  wall.position.set(A*Math.cos(b),A*Math.sin(b),thick)
  if(!j.rock){
   const shoe=mesh(geo,0x72bcae)
   shoe.rotation.z=a+Math.PI
   shoe.position.set(R*u,R*v,0)
   if(j.belt)for(let k=0;k<=32;k++){
    const f=a-theta+2*theta*k/32
    strip.push([R*u+(j.belt.radius+.06)*Math.cos(f),R*v+(j.belt.radius+.06)*Math.sin(f)])
   }
  }else{
   const r=j.rock,{a:tilt,x,z}=roll(r,+$('tilt').value)
   const group=new T.Group()
   root.add(group)
   const cradle=mesh(geo,0x78bfb6)
   // Printed end down. Map (X,Y,Z) to (outward, -tangent, up).
   cradle.rotation.x=Math.PI/2
   cradle.position.y=r.span/2
   wall.rotation.z=Math.PI/2
   wall.position.set(0,0,r.base+(apart?18:0))
   group.add(cradle,wall)
   group.rotation.order='ZYX'
   group.rotation.z=b;group.rotation.y=tilt
   const rr=all?A+x:x
   group.position.set(rr*Math.cos(b),rr*Math.sin(b),z)
  }
 }
 if(strip.length){
  const outer=strip.map(([x,y],k)=>{
   const i=Math.floor(k/33),f=2*i*theta-theta+2*theta*(k%33)/32
   return [x+1.1*Math.cos(f),y+1.1*Math.sin(f)]
  })
  const outline=new T.Shape(outer.map(p=>new T.Vector2(...p)))
  outline.holes.push(new T.Path(strip.reverse().map(p=>new T.Vector2(...p))))
  mesh(new T.ExtrudeGeometry(outline,{depth:j.belt.width,bevelEnabled:false}),0xe87539,false).position.z=(thick+j.height-j.belt.width)/2
 }
}
$('tilt').oninput=()=>{
 $('degrees').textContent=$('tilt').value+'°'
 view(mode,true)
}
function view(next,hold=false){
 const saved=root.position.clone()
 mode=next
 root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 root.clear();root.position.set(0,0,0)
 const j=current,context=mode!=='part'
 const geo=loader.parse(source)
 $('motion').hidden=!(j.rock&&context)
 if(j.rock&&!hold){
  $('tilt').max=j.rock.angle
  $('tilt').value=j.rock.angle
  $('degrees').textContent=j.rock.angle+'°'
 }
 if(context&&(mode==='ring'||j.rock)){
  if(j.rotate)geo.rotateZ(-Math.PI/2)
  assembly(j,geo,mode==='ring',mode==='apart')
 }else{
 if(context){
  if(j.rotate)geo.rotateZ(-Math.PI/2)
  if(!j.angle){geo.rotateY(Math.PI);geo.translate(0,0,j.height+(mode==='apart'?Math.max(11,j.dims[0]*.23):0))}
  wood(j,mode==='apart')
 }
 mesh(geo,j.type==='raised'?0x65baa8:0x62a4be,geo.attributes.position.count<120000)
 }
 if(hold){root.position.copy(saved);render();return}
 const bounds=new T.Box3().setFromObject(root)
 root.position.copy(bounds.getCenter(new T.Vector3())).negate()
 radius=Math.max(.1,bounds.getSize(new T.Vector3()).length()/2)
 for(const el of document.querySelectorAll('[data-mode]')){
  if(el.dataset.mode==='ring')el.hidden=!(j.angle||j.rock)
  el.disabled=!!j.local&&el.dataset.mode!=='part'
  el.setAttribute('aria-pressed',el.dataset.mode===mode)
 }
 $('caption').textContent=context?(j.rock?'Dry trial · plain walls · hand supported':mode==='ring'&&j.belt?'Band path · plain walls · buckle omitted':'Wood reference · illustrative only'):'STL · print orientation'
 home()
}
function choose(i){
 $('save').disabled=false
 current=items[i]
 const j=current
 $('part').value=i
 source=j.local||Uint8Array.from(atob(files[j.file]),c=>c.charCodeAt(0)).buffer
 $('title').textContent=j.name
 $('number').textContent=j.id+'   /   '+(j.angle? +j.angle.toFixed(2)+'° joint':'STL')
 $('dims').textContent=j.dims.map(v=>inch?inches(v):+v.toFixed(2)).join(' × ')+(inch?' in':' mm')
 $('count').textContent=j.local?'Local file':j.rock?'Dry test · '+j.count+' per set':j.angle?'Choose one style · '+j.count+' per set':'Print once · '+j.uses+' uses'
 $('refs').textContent=j.refs.join('  ·  ')
 $('legend').textContent=j.legend||''
 $('note').textContent=j.note
 $('tip').textContent=j.local?'Assumes standard slicer scale.':j.rock?'Each piece pivots separately. Check stability before committing to a set.':j.angle?'Alignment only. Keep raised and bench shoes separate. Test on scrap.':j.ends?'Use on the bench. Check one complete dry assembly for cumulative error.':j.guide?'For setup only. Use a sled stop, never the rip fence as a crosscut stop.':'Print lips up. Flip onto the left and near edges. Check the points on scrap.'
 $('notice').textContent=''
 view(j.local?'part':mode==='ring'&&!j.angle&&!j.rock?'use':mode)
}
function list(){
 $('part').replaceChildren(...items.map((j,i)=>new Option(j.id+'   '+j.name,i)))
}
$('part').onchange=()=>choose(+$('part').value)
for(const el of document.querySelectorAll('[data-mode]'))el.onclick=()=>view(el.dataset.mode)
$('home').onclick=home
$('save').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([source],{type:'model/stl'}));a.download=current.file;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
async function open(file){
 if(!file)return
 try{
  if(file.size>16*1024*1024||!file.name.toLowerCase().endsWith('.stl'))throw Error()
  const local=await file.arrayBuffer()
  if(local.byteLength<84||84+new DataView(local).getUint32(80,true)*50!==local.byteLength)throw Error()
  const g=loader.parse(local)
  g.computeBoundingBox()
  const dims=g.boundingBox.getSize(new T.Vector3()).toArray();g.dispose()
  if(!dims.every(v=>v>0&&v<1e6))throw Error()
  const j={local,dims,file:file.name,id:'FILE',name:file.name,refs:[],note:'Opened on this device.'}
  if(items.at(-1)?.local)items.pop()
  items.push(j);list();choose(items.length-1)
 }catch{$('notice').textContent='Choose a valid binary STL up to 16 MB.'}
}
$('file').onchange=e=>{open(e.target.files[0]);e.target.value=''}
window.ondragover=e=>e.preventDefault()
window.ondrop=e=>{e.preventDefault();open(e.dataTransfer.files[0])}
$('skips').textContent=skips.join(' ')
list()
if(items.length){choose(Math.max(0,items.findIndex(j=>j.type==='raised')));if(current.angle)view('ring')}
else{
 $('title').textContent='No matching jigs'
 $('note').textContent='Check the usable bed and part sizes. You can still open a local STL.'
 for(const el of document.querySelectorAll('[data-mode],#save'))el.disabled=true
}
