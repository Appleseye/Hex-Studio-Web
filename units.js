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
export function parseInches(s){
 const value=s.trim().replace(/["″]$/,'').trim()
 if(/^(?:\d+\.?\d*|\.\d+)$/.test(value))return +value
 const m=value.match(/^(?:(\d+)[ -]+)?(\d+)\s*\/\s*(\d+)$/)
 return m&&+m[3]?(+m[1]||0)+m[2]/m[3]:NaN
}
