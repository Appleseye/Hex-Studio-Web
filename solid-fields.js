import {inches,parseInches,inchGrid} from './units.js'
const $=id=>document.getElementById(id)
export const fillRange=el=>el.style.setProperty('--fill',100*(el.value-el.min)/(el.max-el.min)+'%')
export function pressed(btn,on){
 btn.setAttribute('aria-pressed',String(on))
 btn.classList.toggle('active',on)
}
export function buttons(selector,fn){
 const list=Array.from(document.querySelectorAll(selector))
 for(const btn of list)btn.onclick=()=>fn(btn)
 return test=>{for(const btn of list)pressed(btn,test(btn))}
}
// Text and slider use the same millimetre value. A typed measurement
// remains exact even if it falls between two ticks of the slider.
export function numberField(key,inch,input,problem){
 const id='poly-'+key,box=$(id),slider=$(id+'-range'),field=$(id+'-field')
 let state,frame=0
 const apply=()=>{
  frame=0
  input(+slider.value,key)
 }
 if(slider){
  slider.oninput=()=>{
   fillRange(slider)
   if(!frame)frame=requestAnimationFrame(apply)
  }
  slider.onchange=()=>{
   if(frame){cancelAnimationFrame(frame);apply()}
   input(null,key)
  }
 }
 function set(value,range,unit='mm',step=.1,denominator=16){
  field.hidden=value==null
  if(value==null)return
  const [lo,hi]=range
  const convert=unit==='mm'&&inch()
  const suffix=convert?'in':unit
  const display=v=>convert?inches(v):+(v*(unit==='%'?100:1)).toFixed(4)
  state={lo,hi,value,unit,step,convert,display}
  if(document.activeElement!==box)box.value=display(value)
  $(id+'-unit').textContent=suffix
  if(!slider)return
  const grid=convert?inchGrid(lo,hi,denominator):{min:lo,max:hi,step}
  // Preserve the real zero and endpoints when there is no whole tick.
  if(grid.min>=grid.max)Object.assign(grid,{min:lo,max:hi,step:'any'})
  slider.min=grid.min;slider.max=grid.max;slider.step=grid.step
  if(!frame)slider.value=value
  slider.setAttribute('aria-valuetext',display(value)+' '+suffix)
  fillRange(slider)
 }
 box.onkeydown=e=>{
  if(e.key==='Escape'){box.value=state.display(state.value);e.stopPropagation();box.blur()}
  if(e.key==='Enter')box.blur()
 }
 box.onchange=()=>{
  const {lo,hi,value,unit,step,convert,display}=state
  const text=box.value.trim()
  const number=convert?parseInches(text)*25.4:Number(text.replace(/[%°×]$/,''))/(unit==='%'?100:1)
  if(!text||!Number.isFinite(number)||number<lo-1e-8||number>hi+1e-8||(step===1&&!Number.isInteger(number))||(step===2&&!Number.isInteger(number/2))){
   problem('Enter '+(step===2?'an even number ':step===1?'a whole number ':'')+'between '+display(lo)+' and '+display(hi)+'.')
   box.value=display(value)
   return
  }
  input(Math.min(hi,Math.max(lo,number)),null)
  box.value=state.display(state.value)
 }
 return set
}
