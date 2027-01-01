import * as T from 'three'
import {gridRuler,gridScale} from './ruler.js'

// A single corner in world millimeters anchors the three planes and
// ruler ticks. It can sit on the bed or below a solid centered at (0,0,0).
export function createStudioGrid(host,scene,queue){
 const guides={},extentMM=new T.Vector3(),fadeMM=new T.Vector3()
 const origin=new T.Vector3(),ruler=gridRuler(host),metric=gridScale(false)
 const pitch=new T.Vector2(metric.minor,metric.major)
 let state={inch:false,light:false,xy:false,xz:false,yz:false,labels:true}
 for(const id of ['xy','xz','yz']){
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,
   uniforms:{pitch:{value:pitch},extentMM:{value:extentMM},fadeMM:{value:fadeMM},origin:{value:origin},axes:{value:id==='xy'?0:id==='xz'?1:2},ink:{value:new T.Color(0xffe9df)},vertical:{value:id!=='xy'}},
   vertexShader:' varying vec3 mm; void main(){mm=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=.99999*gl_Position.w;}',
   fragmentShader:`uniform vec2 pitch; uniform vec3 extentMM,fadeMM,ink;uniform bool vertical; varying vec3 mm; uniform vec3 origin; uniform int axes;
    float line(float count){
     vec3 local=mm-origin;
     vec2 p=(axes==0?local.xy:axes==1?local.xz:local.yz)/count;
     vec2 d=abs(fract(p+.5)-.5)/max(fwidth(p),vec2(.00001));
     vec2 lines=(1.-smoothstep(vec2(.15),vec2(.95),d))*(1.-smoothstep(vec2(.18),vec2(.55),fwidth(p)));
     return max(lines.x,lines.y);
    }
    void main(){
     float alpha=(.10*line(pitch.x)+.17*line(pitch.y))*(vertical?.75:1.);
     vec3 p=mm-origin;
     vec3 over=max(vec3(p.x,-p.y,p.z)-extentMM,vec3(0.))/fadeMM;
     float fade=1.-smoothstep(0.,1.,length(over));
     gl_FragColor=vec4(ink,alpha*fade);
    }`
  })
  const guide=new T.Mesh(new T.PlaneGeometry(1,1),material)
  if(id==='xz')guide.rotation.x=Math.PI/2
  if(id==='yz')guide.rotation.set(Math.PI/2,0,Math.PI/2,'ZXY')
  guide.visible=false;guides[id]=guide;scene.add(guide)
 }
 function configure({inch=state.inch,light=state.light,xy=state.xy,xz=state.xz,yz=state.yz,labels=state.labels}={}){
  if(state.inch===inch&&state.light===light&&state.xy===xy&&state.xz===xz&&state.yz===yz&&state.labels===labels)return
  if(inch!==state.inch){
   const scale=gridScale(inch)
   ruler.units(scale);pitch.set(scale.minor,scale.major)
  }
  if(light!==state.light){
   ruler.tint(light)
   for(const g of Object.values(guides))g.material.uniforms.ink.value.set(light?0x352936:0xffe9df)
  }
  state={inch,light,xy,xz,yz,labels}
  ruler.show(labels)
  guides.xy.visible=xy;guides.xz.visible=xz;guides.yz.visible=yz
  queue()
 }
 function bounds(box){
  let {left,back,bottom=0,sx,sy,sz}=box
  if(box.isBox3){
   if(box.isEmpty())return
   left=box.min.x;back=box.max.y;bottom=box.min.z
   sx=box.max.x-left;sy=back-box.min.y;sz=box.max.z-bottom
  }
  origin.set(left,back,bottom)
  extentMM.set(sx,sy,sz)
  fadeMM.set(Math.max(70,sx*.52),Math.max(70,sy*.52),Math.max(55,sz*.8,Math.min(sx,sy)*.24))
  const w=sx+fadeMM.x,h=sy+fadeMM.y,z=sz+fadeMM.z
  const mx=origin.x+w/2,my=origin.y-h/2
  guides.xy.scale.set(w,h,1)
  guides.xy.position.set(mx,my,bottom)
  guides.xz.scale.set(w,z,1)
  guides.xz.position.set(mx,origin.y,bottom+z/2)
  guides.yz.scale.set(h,z,1)
  guides.yz.position.set(origin.x,my,bottom+z/2)
 }
 function dispose(){
  ruler.dispose()
  for(const g of Object.values(guides)){
   scene.remove(g)
   g.geometry.dispose();g.material.dispose()
  }
 }
 const visible=()=>state.xy||state.xz||state.yz
 function draw(camera,width,height,ctx){
  if(ctx&&visible())canvasGrid(ctx,camera,width,height,origin,extentMM,pitch,state)
  ruler.draw(camera,width,height,origin,extentMM,guides)
 }
 return {
  configure,bounds,draw,visible,dispose,motion:ruler.motion,
  plane:(id,on)=>configure({[id]:on}),gridTint:light=>configure({light}),gridUnits:inch=>configure({inch})
 }
}

// Orthographic fallback for the canvas-only polyhedron viewers. Composite
// behind opaque parts so a reverse view still keeps the piece unobscured.
function canvasGrid(ctx,camera,width,height,origin,size,pitch,state){
 const project=p=>{
  p.project(camera)
  return new T.Vector2(width*(1+p.x)/2,height*(1-p.y)/2)
 }
 const base=project(origin.clone())
 const axes=['x','y','z'].map(key=>{
  const p=origin.clone()
  p[key]+=key==='y'?-1:1
  return project(p).sub(base)
 })
 ctx.save()
 ctx.globalCompositeOperation='destination-over'
 ctx.strokeStyle=state.light?'#352936':'#ffe9df'
 ctx.lineWidth=1
 for(const [key,i,j] of [['xy',0,1],['xz',0,2],['yz',1,2]]){
  if(!state[key])continue
  for(const [a,b] of [[i,j],[j,i]]){
   const u=axes[a],v=axes[b],length=size.getComponent(b)
   const spacing=Math.abs(u.cross(v))/v.length()
   const interval=spacing*pitch.x<2?pitch.y:pitch.x
   if(!(spacing*interval>=2))continue
   for(let n=0;n<=size.getComponent(a)+1e-6;n+=interval){
    const x=base.x+u.x*n,y=base.y+u.y*n
    const major=Math.abs(n/pitch.y-Math.round(n/pitch.y))<1e-6
    ctx.globalAlpha=(major?.27:.1)*(key==='xy'?1:.75)
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+v.x*length,y+v.y*length);ctx.stroke()
   }
  }
 }
 ctx.restore()
}
