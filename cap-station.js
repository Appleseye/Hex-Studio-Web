import * as T from 'three'

// The toe is the intersection with the fence, not the tip of the cap.
// The contact patch deliberately stops short of the fragile point.
export function stopFace(s){
 const x=s.run+s.travel
 return [[x,0],[x+(s.stop==='B'?s.run*.66:0),s.rise*.66]]
}

// Rotate the wood and all its layout marks as one object. Grain, face IDs
// and waste are in stock coordinates. Tooling stays in the sled frame.
export function seatWork(group,s,t){
 group.rotation.set(s.flipY?Math.PI:0,s.flipX?Math.PI:0,0)
 group.position.set(s.flipX?s.right:-s.left,s.flipY?s.top:-s.bottom,s.faceDown?t:0)
}

// Lift first, rotate about the center of the trimmed rectangle, then seat.
// Both setups have the same workpiece origin. Changing ends is a half-turn
// in plan. The two rolls use the long axis of the rectangle.
export function turnWork(group,previous,next,t,progress){
 if(progress>=1)return seatWork(group,next,t)
 seatWork(group,previous,t)
 const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
 const roll=previous.faceDown!==next.faceDown
 const angle=Math.PI*ease((progress-.22)/.56)
 const lift=(Math.min(next.width*.05,t*.8)+next.width*.05+
  (roll?Math.hypot(next.height,t)/2:0))*ease(Math.min(progress,1-progress)/.22)
 const center=new T.Vector3(next.width/2,next.height/2,t/2)
 const rotation=new T.Quaternion().setFromAxisAngle(roll?new T.Vector3(1,0,0):new T.Vector3(0,0,1),angle)
 group.position.sub(center).applyQuaternion(rotation).add(center)
 group.position.z+=lift
 group.quaternion.premultiply(rotation)
}

// Workholding is intentionally omitted. This is a scale registration
// study. Only the bearing planes and the kerf are working dimensions.
export function stationView(use){
 const box=use(new T.BoxGeometry(1,1,1)),plane=use(new T.PlaneGeometry(1,1))
 const matte=color=>use(new T.MeshStandardMaterial({color,roughness:.68}))
 const plain=color=>use(new T.MeshBasicMaterial({color}))
 const base=matte(0x51444a),rail=matte(0x302c35),strip=matte(0x776873)
 const stop=matte(0x8f6955),slot=plain(0x1d151d),cut=plain(0xffb657)
 const contact=plain(0x79f4d9),ivory=plain(0xffedcd)
 const cache=new Map(),labels=new Map()
 function type(text){
  if(labels.has(text))return labels.get(text)
  const c=document.createElement('canvas'),p=c.getContext('2d')
  const font='bold 76px system-ui,sans-serif'
  p.font=font;c.width=Math.ceil(p.measureText(text).width+30);c.height=112
  p.font=font;p.textAlign='center';p.textBaseline='middle'
  p.fillStyle='#fff3df';p.fillText(text,c.width/2,c.height/2)
  const map=use(new T.CanvasTexture(c));map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const result=[use(new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})),c.width/c.height]
  labels.set(text,result)
  return result
 }
 return (s,t,kerf,measure)=>{
  if(cache.has(s.stop))return cache.get(s.stop)
  const g=new T.Group(),{width:w,height:h,run,rise}=s
  const thick=Math.min(w*.05,t*.8),L=w*.0029
  const [toe,end]=stopFace(s),far=w*1.13
  const add=(geo,mat,x,y,z)=>{
   const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m
  }
  function block(x,y,z,W,H,D,m){
   add(box,m,x+W/2,y+H/2,z+D/2).scale.set(W,H,D)
  }
  function bar(a,b,z,material,width=L){
   const [x,y]=a,dx=b[0]-x,dy=b[1]-y
   const m=add(box,material,x+dx/2,y+dy/2,z)
   m.rotation.z=Math.atan2(dy,dx);m.scale.set(Math.hypot(dx,dy),width,L*.22)
  }
  function label(text,x,y,z,H,maxWidth){
   const [ink,ratio]=type(text),height=Math.min(H,maxWidth/ratio)
   add(plane,ink,x,y,z+L*.6).scale.set(height*ratio,height,1)
  }
  const gap=kerf*Math.hypot(run,rise)/rise
  const y0=-w*.145,y1=h+w*.064,x0=-w*.139
  block(x0,y0,-w*.04,far-x0+w*.02,y1-y0,w*.04,base)
  // Finished edge of the sled slot crosses the fence at the first
  // quarter mark. Do not add half a kerf to either stop dimension.
  const bank=y=>run-y*run/rise
  const rect=(points,z,depth,mat)=>{
   const path=new T.Shape(points.map(p=>new T.Vector2(...p)))
   add(use(new T.ExtrudeGeometry(path,{depth,bevelEnabled:false})),mat,0,0,z)
  }
  const exit=(run-x0)*rise/run
  rect([[bank(y0)-gap,y0],[bank(y0),y0],[x0,exit],[x0,exit-gap*rise/run]],0,L*.06,slot)
  // A relieved fence starts beyond the cut. Its stop-side face is y=0.
  const first=run+w*.093
  block(first,y0,0,far-first,-y0,thick,rail)
  block(first,y0,thick,far-first,w*.012,L*.3,strip)
  rect([toe,[far,0],[far,end[1]],end],0,thick,stop)
  const middle=(far+end[0])/2
  label(s.stop,middle,end[1]*.5,thick,w*.084,far-end[0]-w*.025)
  // Keep the highlights entirely on the tooling side, clear of the wood.
  const weight=w*.011
  bar([first,-weight/2],[toe[0],-weight/2],thick+L*.4,contact,weight)
  const offset=weight*.5*Math.hypot(end[0]-toe[0],end[1])/end[1]
  bar([toe[0]+offset,0],[end[0]+offset,end[1]],thick+L*.4,contact,weight)
  const z=thick+L*.85,dy=y0*.51
  const cx=(run+toe[0])/2
  for(const x of [run,toe[0]]){
   const dir=x===run?1:-1
   bar([x,-L*2],[x,dy-w*.023],z,ivory)
   bar([x,dy],[cx-dir*w*.134,dy],z,ivory)
   for(const sign of [-1,1])bar([x,dy],[x+dir*w*.017,dy+sign*w*.009],z,ivory)
  }
  label(measure, cx,dy,thick,w*.066,w*.249)
  bar([bank(y0),y0],[run,0],L*.28,cut)
  bar([0,rise],[x0,exit],L*.28,cut)
  cache.set(s.stop,g)
  return g
 }
}
