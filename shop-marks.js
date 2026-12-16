import * as T from 'three'

// One pencil alphabet for the entire viewer. Lettering lives on depth-tested
// faces, so rotating a piece never exposes the marks on its hidden side.
// Paths use a 100-unit grid, with the top of a character at y=0.
const paths={
 0:'M33 6 Q8 6 9 54 Q10 97 33 94 Q56 93 57 46 Q58 4 33 6',
 1:'M12 28 L34 7 L30 93 M12 93 L50 93',
 2:'M9 24 Q20 -2 46 9 Q68 24 37 58 L9 91 L56 90',
 3:'M10 12 Q61 -8 53 25 Q51 39 25 46 Q62 43 54 73 Q45 104 8 87',
 4:'M41 7 L6 65 L57 63 M43 8 L40 94',
 5:'M55 8 L14 9 L10 47 Q55 30 53 65 Q52 99 10 90',
 6:'M48 6 Q13 11 10 65 C10 110 60 100 54 65 Q47 36 11 57',
 7:'M7 9 L57 7 L24 94',
 8:'M31 47 C-5 29 12 5 33 6 C67 8 55 39 31 47 C-3 60 6 96 30 94 C65 92 62 60 31 47',
 9:'M54 44 C10 66 -4 9 31 6 C67 2 60 73 19 94',
 C:'M56 15 Q44 1 26 10 C3 25 -5 114 55 87',
 S:'M56 13 Q40 2 21 11 C-25 48 83 48 48 85 Q27 102 7 85',
 T:'M4 10 L60 7 M33 10 L29 94',
 P:'M12 93 L14 9 C70 -5 73 55 13 51',
 K:'M14 6 L9 94 M56 5 L12 55 L52 94',
 B:'M10 93 L14 8 C68 -6 66 39 16 46 C75 32 67 99 10 93',
 '-':'M8 53 L54 51'
}
export function shopPencil(use){
 const chars=Object.keys(paths),canvas=document.createElement('canvas')
 canvas.width=512;canvas.height=512
 const ctx=canvas.getContext('2d')
 ctx.lineJoin=ctx.lineCap='round'
 for(const [i,c] of chars.entries()){
  ctx.save();ctx.translate(25+i%5*100,13+Math.floor(i/5)*128)
  ctx.transform(1,0,-.055,1,0,0)
  const path=new Path2D(paths[c])
  ctx.strokeStyle='rgba(43,17,11,.8)';ctx.lineWidth=15;ctx.stroke(path)
  ctx.strokeStyle='#fff2d1';ctx.lineWidth=9;ctx.stroke(path)
  ctx.restore()
 }
 const texture=use(new T.CanvasTexture(canvas))
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 const ink=use(new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.04,depthWrite:false,toneMapped:false}))
 const words=new Map()
 function word(label){
  if(words.has(label))return words.get(label)
  const position=[],uv=[],indices=[]
  for(let i=0;i<label.length;i++){
   const ix=chars.indexOf(label[i])
   if(ix<0)throw Error('Unknown shop mark '+label)
   const left=(i-label.length/2)*.78,top=1-Math.floor(ix/5)/4,u=(ix%5*100+6)/512
   position.push(left,-.58,0,left+.78,-.58,0,left+.78,.58,0,left,.58,0)
   uv.push(u,top-.25,u+90/512,top-.25,u+90/512,top,u,top)
   indices.push(4*i,4*i+1,4*i+2,4*i,4*i+2,4*i+3)
  }
  const g=use(new T.BufferGeometry())
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);words.set(label,g)
  return g
 }
 return (parent,label,center,xAxis,yAxis,width,height)=>{
  const x=new T.Vector3(...xAxis).normalize(),y=new T.Vector3(...yAxis).normalize()
  const n=new T.Vector3().crossVectors(x,y).normalize()
  const mesh=new T.Mesh(word(label),ink)
  mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,n))
  mesh.position.set(...center).addScaledVector(n,.065)
  mesh.scale.setScalar(Math.min(height/1.16,width/(.78*label.length)))
  mesh.renderOrder=3;parent.add(mesh)
  return mesh
 }
}

// Each pair shares one real mating surface. Its two local frames face
// opposite ways. Neither the packing rotation nor camera order assigns IDs.
export function miterMark(a,b,top,thickness,side,cap,profile){
 const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
 const x=dx/length,y=dy/length,sign=cap?-1:1
 // The safe span on an asymmetric miter is shifted by the end trims.
 // At 88% of the bevel depth the span still contains both glyph corners.
 // The wall profile is in outside-edge coordinates, starting at the left
 // long point. Only the regular-hex walkthrough omits this profile.
 const left=profile?profile[3][0]:thickness/Math.sqrt(3)
 const right=profile?length-profile[2][0]:left
 const shift=(left-right)*.44,span=length-.88*(left+right)
 const center=[(a[0]+b[0]-y*thickness)/2+x*shift,(a[1]+b[1]+x*thickness)/2+y*shift,top-thickness/2]
 const text='S'+String(side+1).padStart(2,'0')
 const direction=x< -1e-6?-1:1
 return [text,center,[x*direction,y*direction,0],[-y*sign*direction,x*sign*direction,-sign*direction],span*.86,thickness*1.06]
}
