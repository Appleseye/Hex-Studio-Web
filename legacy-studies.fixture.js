// Unpainted designs from the earlier gallery. Keep checking existing saves
// and reversible brush passes independently of new examples.
import {freeField,freeRelief} from './free-field.js'
import {reliefDesign} from './relief-design.js'
export function unpaintedStudies(){
 const studies={
  Ridge:['Patina',(x,y)=>{
   const u=.8*x+.6*y,v=.8*y-.6*x
   return Math.abs(v-.05*Math.sin(10*u))<.16&&Math.abs(u)<.45
  }],
  Basin:['Moonstone',(x,y)=>{
   const r=Math.hypot(x+.035,y-.02)
   return r<.34&&r>.135
  }],
  Dunes:['Clay',(x,y)=>(x/.42)**2+((y+.1*Math.sin(x*9))/.23)**2<1]
 }
 return Object.keys(studies).map(name=>{
  const [palette,inside]=studies[name]
  const relief=freeRelief(name),grid=freeField(relief),tiles=[]
  grid.nearby(0,0,6,6,t=>{
   const [x,y]=grid.position(t)
   if(inside(x/10,y/10))tiles.push(t)
  })
  return reliefDesign([],[],{name,palette,width:38.1,relief,tiles})
 })
}
