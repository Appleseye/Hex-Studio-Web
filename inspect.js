import {markerLines} from './markerLines.js'
import {jigScene} from './jig-scene.js'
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
const {mesh,rocker,tilt,clear}=jigScene(root)
scene.add(root,new T.HemisphereLight(0xfff6ef,0xc1ccd4,1.75))
for(const [x,y,z,k] of [[-2,-3,6,2.1],[1,3,1,1.05],[2,0,-3,.62]]){
 const light=new T.DirectionalLight(0xffffff,k)
 light.position.set(x,y,z);scene.add(light)
}
let stageIndex=3,current,mode='part',radius=1,source
const loader=new STLLoader()
function home(){
 const distance=radius*1.22/Math.sin(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect)))
 orbit.target.set(0,0,0)
 camera.near=radius/500;camera.far=distance*40
 orbit.minDistance=radius*.1;orbit.maxDistance=distance*10
 camera.position.set(...(current?.angle?[2,-.14,1.87]:current?.bevelGauge?[.87,-2.7,1.12]:[.72,-1.48,1.31])).setLength(distance)
 camera.updateProjectionMatrix();orbit.update();render()
}
const observer=new ResizeObserver(()=>{
 const {clientWidth:w,clientHeight:h}=stage
 if(!w||!h)return
 renderer.setSize(w,h);camera.aspect=w/h;home()
})
observer.observe(stage)
window.addEventListener('pagehide',e=>{
 if(e.persisted)return
 observer.disconnect();orbit.dispose();clear()
 renderer.dispose();renderer.forceContextLoss()
})
function wood(j,explode,marked=false){
 if(j.type==='bench-stop'){
  mesh(new T.BoxGeometry(56,52,4),0xb89574).position.set(0,5,-2)
  mesh(new T.BoxGeometry(38,5,27),0xe7a465).position.set(0,-2.5,13.5)
 }else if(j.bevelGauge){
  // Short wall sample in section. Both contact planes follow the cut,
  // even when a small stock size changes the length of the sloped leg.
  const t=j.stock,b=-j.leg-9
  const path=new T.Shape([[0,b],[t,b],[t,-t],[0,0]].map(p=>new T.Vector2(...p)))
  const panel=new T.ExtrudeGeometry(path,{depth:32,bevelEnabled:false})
  mesh(panel.translate(0,0,j.height-32).rotateX(Math.PI/2),0xe7a465)
 }else if(j.angle){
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
  for(const p of marked?[]:j.outlines||[]){
   const pts=p.map(([x,y])=>new T.Vector3(x,y,.035))
   root.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0x592926})))
  }
  if(j.guide&&!marked){
   const points=j.guide.map(([x,y])=>new T.Vector3(x,y,.05))
   root.add(new T.Line(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({color:0x612816})))
  }
  if(marked){
   const stroke=Math.min(1,Math.max(.32,Math.max(w,h)/155))
   for(const path of markerLines(j))for(let i=1;i<path.length;i++){
    const [x,y]=path[i-1],[u,v]=path[i]
    const bar=mesh(new T.BoxGeometry(Math.hypot(u-x,v-y),stroke,.06),0x922d11,false)
    bar.position.set((u+x)/2,(v+y)/2,.04)
    bar.rotation.z=Math.atan2(v-y,u-x)
   }
  }
  const dot=marked?Math.max(.6,Math.min(1.5,Math.max(w,h)/100)):.47
  for(const [x,y] of j.targets)mesh(new T.CylinderGeometry(dot,dot,.12,18).rotateX(Math.PI/2),0x412112,false).position.set(x,y,marked?.09:0)
 }
}
// Build from the very same STL that goes to the slicer. Each repeated
// shoe sits on a real polygon vertex. The web follows the offset arc.
function assembly(j,geo,all,apart){
 const n=j.count,theta=Math.PI/n,R=j.edge/(2*Math.sin(theta)),A=R*Math.cos(theta)
 const t=j.stock,cut=t*Math.tan(theta)
 const board=new T.Shape([[-j.edge/2,0],[j.edge/2,0],[j.edge/2-cut,t],[-j.edge/2+cut,t]].map(p=>new T.Vector2(...p)))
 const level=j.levels?.[+$('wallChoice').value]
 const height=j.rock?.wall??level?.wall??j.wall,thick=j.lift||0
 const centers=j.centers||[(thick+j.height)/2]
 const staged=j.upperRefs?.length&&all
 const rows=level?.channel>1&&stageIndex===3?[centers[0],centers[level.channel-1]]:centers.slice(0,1)
 const strip=[]
 const body=new T.ExtrudeGeometry(board,{depth:height,bevelEnabled:false})
 if(j.miter){
  const pos=body.attributes.position
  for(let k=0;k<pos.count;k++)if(pos.getZ(k)>0)pos.setZ(k,height-pos.getY(k))
  body.computeVertexNormals()
 }
 for(let i=0;i<(all?n:1);i++){
  const a=theta*2*i,u=Math.cos(a),v=Math.sin(a)
  const wall=mesh(body,i%2?0xd69557:0xeaba80)
  const b=a+theta
  wall.rotation.z=b+Math.PI/2
  wall.position.set(A*Math.cos(b),A*Math.sin(b),thick)
  if(staged&&!stageIndex)continue
  if(!j.rock){
   const shoe=mesh(geo,0x72bcae)
   shoe.rotation.z=a+Math.PI
   shoe.position.set(R*u,R*v,0)
   if(j.belt)for(let k=0;k<=32;k++){
    const f=a-theta+2*theta*k/32
    strip.push([R*u+(j.belt.radius+.06)*Math.cos(f),R*v+(j.belt.radius+.06)*Math.sin(f)])
   }
  }else{
   const r=j.rock
   const cradle=mesh(geo,0x78bfb6)
   // Printed end down. Map (X,Y,Z) to (outward, -tangent, up).
   cradle.rotation.x=Math.PI/2
   cradle.position.y=r.span/2
   wall.rotation.z=Math.PI/2
   wall.position.set(0,0,r.base+(apart?18:0))
   rocker(cradle,wall,b,all?A:0)
  }
 }
 if(j.rock)tilt(j.rock,+$('tilt').value)
 if(staged&&!stageIndex)geo.dispose()
 if(strip.length&&(!staged||stageIndex>=2)){
  const outer=strip.map(([x,y],k)=>{
   const i=Math.floor(k/33),f=2*i*theta-theta+2*theta*(k%33)/32
   return [x+1.1*Math.cos(f),y+1.1*Math.sin(f)]
  })
  const outline=new T.Shape(outer.map(p=>new T.Vector2(...p)))
  outline.holes.push(new T.Path(strip.reverse().map(p=>new T.Vector2(...p))))
  for(const z of rows)mesh(new T.ExtrudeGeometry(outline,{depth:j.belt.width,bevelEnabled:false}),0xe87539,false).position.z=z-j.belt.width/2
 }
}
$('tilt').oninput=()=>{
 if(!current?.rock||mode==='part')return
 $('degrees').textContent=$('tilt').value+'°'
 tilt(current.rock,+$('tilt').value)
 render()
}
$('wallChoice').onchange=()=>{stageIndex=3;view('ring')}
for(const button of document.querySelectorAll('[data-step]'))button.onclick=()=>{
 stageIndex=+button.dataset.step
 view('ring',true)
}
function view(next,hold=false){
 const saved=root.position.clone()
 mode=next
 clear();root.position.set(0,0,0)
 const j=current,context=mode!=='part'
 const geo=loader.parse(source)
 $('heights').hidden=!(mode==='ring'&&j.levels)
 const level=j.levels?.[+$('wallChoice').value]
 $('sequence').hidden=!(mode==='ring'&&j.upperRefs?.length&&level?.channel>1)
 for(const button of document.querySelectorAll('[data-step]'))button.setAttribute('aria-pressed',+button.dataset.step===stageIndex)
 if(level&&mode==='ring'){
  const rows=level.channel>1?2:1
  $('rowInfo').textContent='Setup · '+j.count+' shoes'+(j.belt?' · '+rows+(rows===1?' band · groove 1':' bands · grooves 1 + '+level.channel):'')+(level.overHeight?' · Needs upper support':'')
  $('refs').textContent=level.refs.join('  ·  ')
 }else $('refs').textContent=j.refs.join('  ·  ')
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
  if(j.type==='bench-stop'){
   if(mode==='apart')geo.translate(0,9,5)
  }else if(j.bevelGauge){
   geo.rotateX(Math.PI/2)
   if(mode==='apart')geo.translate(-9,0,12)
  }else if(!j.angle){geo.rotateY(Math.PI);geo.translate(0,0,j.height+(mode==='apart'?Math.max(11,j.dims[0]*.23):0))}
  wood(j,mode==='apart',mode==='marks')
 }
 if(mode==='marks')geo.dispose()
 else mesh(geo,j.type==='raised'?0x65baa8:0x62a4be,geo.attributes.position.count<120000)
 }
 const bounds=new T.Box3().setFromObject(root)
 root.position.copy(bounds.getCenter(new T.Vector3())).negate()
 if(!hold)radius=Math.max(.1,bounds.getSize(new T.Vector3()).length()/2)
 for(const el of document.querySelectorAll('[data-mode]')){
  if(el.dataset.mode==='marks')el.hidden=!j.wood||!j.targets.length
  if(el.dataset.mode==='ring')el.hidden=!(j.angle||j.rock)
  el.disabled=!!j.local&&el.dataset.mode!=='part'
  el.setAttribute('aria-pressed',el.dataset.mode===mode)
 }
 $('caption').textContent=!$('sequence').hidden?['Tape and dry-fit the wall ring','Stand one shoe at each seam','Hold the shoes with groove 1','Second band in groove '+level.channel+' · buckles omitted'][stageIndex]:mode==='marks'?'Dots from jig · lines on wood':context?(j.bevelGauge?'Wall section · seat on the outside face and bevel':j.rock?'Dry trial · plain walls · hand supported':mode==='ring'&&j.belt?'Band path · plain walls · buckle omitted':'Wood reference · illustrative only'):'STL · print orientation'
 if(hold){root.position.copy(saved);render()}else home()
}
function choose(i){
 $('save').disabled=false
 stageIndex=3
 current=items[i]
 const j=current
 $('part').value=i
 source=j.local||Uint8Array.from(atob(files[j.file]),c=>c.charCodeAt(0)).buffer
 $('title').textContent=j.name
 $('number').textContent=j.id+'   /   '+(j.angle? +j.angle.toFixed(2)+'° joint':'STL')
 $('dims').textContent=j.dims.map(v=>inch?inches(v):+v.toFixed(2)).join(' × ')+(inch?' in':' mm')
 $('wallChoice').replaceChildren(...(j.levels||[]).map(({wall},i)=>new Option(inch?inches(wall)+' in':+wall.toFixed(2)+' mm',i)))
 $('count').textContent=j.upperRefs?.length?'Print '+j.count+' · one per corner · reuse for both bands':j.local?'Local file':j.bevelGauge?'Print once · check all '+j.uses+' parts':j.rock?'Dry test · '+j.count+' per set':j.angle?'Choose one style · '+j.count+' per set':'Print once · '+j.uses+' uses'
 $('refs').textContent=j.refs.join('  ·  ')
 $('legend').textContent=j.legend||''
 $('note').textContent=j.note
 $('tip').textContent=j.local?'Assumes standard slicer scale.':j.rock?'Each piece pivots separately. Check stability before committing to a set.':j.angle?'PLA+ prototype. Print upright. Dry-test on scrap through the full glue time. Use light hand tension only. No ratchets.':j.bevelGauge?'The rounded opening clears the sharp tip. Check the two flat faces. This is a bench gauge only.':j.ends?'Use on the bench. Check one complete dry assembly for cumulative error.':j.guide?'For setup only. Use a sled stop, never the rip fence as a crosscut stop.':'Print lips up. Flip onto the left and near edges. Use Marks to see the layout after lifting the jig. Check on scrap.'
 if(j.type==='bench-stop'){
  $('count').textContent='Print two · reuse for each dry fit'
  $('tip').textContent='Flat base down. Both stops stay on the board as the ring lifts out. No cutting or clamping loads.'
 }
 $('notice').textContent=''
 view(j.local?'part':(mode==='ring'&&!j.angle&&!j.rock||mode==='marks'&&(!j.wood||!j.targets.length))?'use':mode)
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
if(items.length){
 const first=items.find(j=>j.upperRefs?.length)||items.find(j=>j.type==='corner')||items[0]
 if(first.angle)mode='ring'
 choose(items.indexOf(first))
}
else{
 $('title').textContent='No matching jigs'
 $('note').textContent='Check the usable bed and part sizes. You can still open a local STL.'
 for(const el of document.querySelectorAll('[data-mode],#save'))el.disabled=true
}
