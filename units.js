// Only substitute a fraction when the original measurement is on a 1/64"
// tick within mesh precision. A nominal 6 mm panel isn't 1/4" stock.
export function inches(mm){
 const ticks=Math.round(mm*64/25.4)
 if(Math.abs(ticks*25.4/64-mm)>.00006)return String(+(mm/25.4).toFixed(4))
 const whole=Math.floor(Math.abs(ticks)/64)
 let n=Math.abs(ticks)%64,d=64
 if(!n)return String(ticks/64)
 while(n%2===0){n/=2;d/=2}
 return (ticks<0?'-':'')+(whole?whole+' ':'')+n+'/'+d
}
// Repeating thirds survive the model's 0.0001 mm height quantization.
export function levelInches(mm){
 const thirds=Math.round(mm*3/25.4)
 if(thirds>0&&thirds%3&&Math.abs(mm-thirds*25.4/3)<.00006)
  return (thirds>=3?Math.floor(thirds/3)+' ':'')+thirds%3+'/3'
 return inches(mm)
}
// Workshop marks are for layout only. Never feed rounded values back to CAD.
export function shopSize(mm,inch){
 if(!inch)return String(+mm.toFixed(2))
 const exact=levelInches(mm)
 if(!exact.includes('.'))return exact
 const tick=Math.round(mm*16/25.4)
 return tick?'~'+inches(tick*25.4/16):exact
}
// A rough mark can spend a little of the reserved trim, but rounding
// upward across a whole strip could put the last cut beyond the board.
export function roughMark(mm,inch){
 const step=inch?25.4/16:.1,v=Math.floor(mm/step+1e-7)*step
 return (Math.abs(v-mm)>.00001?'~':'')+(inch?inches(v):+v.toFixed(1))
}
// Absolute marks and rough blank sizes are rounded independently. Use the
// original stock datum rather than adding rounded lengths and kerfs.
export function tapeMark(value,inch){
 const tick=inch?25.4/32:.1
 const v=Math.floor(value/tick+1e-7)*tick
 return (Math.abs(value-v)>.00001?'~':'')+(inch?inches(v):+v.toFixed(1))
}
// Saw layouts share the same tape marks across the guide, drawings and
// templates. Keep small details, measured stock and mating surfaces precise.
export const sawInches=d=>d.inch&&d.method==='panel'&&d.sheetMode!=='cnc'
export function paperInches(d,v,fit=false){
 if(!sawInches(d))return levelInches(v)
 const exact=levelInches(v)
 if(!exact.includes('.'))return exact
 if(fit||Math.abs(v)<25.4/8)return String(+(v/25.4).toFixed(3)||exact)
 return shopSize(v,true)
}
export const stockSize=(mm,inch)=>inch?inches(mm)+' in':+mm.toFixed(5)+' mm'

// Scale the underlying mm range from a zero-based inch grid. Native
// ranges otherwise anchor their step at the metric lower bound.
export function inchGrid(lo,hi,denominator){
 return snapGrid(lo,hi,25.4/denominator)
}
export function snapGrid(lo,hi,step){
 const at=i=>+(i*step).toFixed(8)
 return {min:at(Math.ceil(lo/step-1e-9)),max:at(Math.floor(hi/step+1e-9)),step:at(1)}
}
export function parseInches(s){
 const value=s.trim().replace(/["″]$/,'').trim()
 if(/^(?:\d+\.?\d*|\.\d+)$/.test(value))return +value
 const m=value.match(/^(?:(\d+)[ -]+)?(\d+)\s*\/\s*(\d+)$/)
 return m&&+m[3]?(+m[1]||0)+m[2]/m[3]:NaN
}
