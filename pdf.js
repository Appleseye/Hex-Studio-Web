// Vector output for the closed set of primitives generated in drawings.js.
// Only trusted sheet templates are accepted. Text is encoded as hex strings.
import {strToU8,zlibSync} from 'fflate'
// The standard fonts use WinAnsi. Its punctuation is outside Latin-1
// in Unicode, including the en dash between two socket depths.
const winAnsi='€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'
function hexChar(c){
 const n=c.codePointAt(0)
 if(n>=32&&n<=126||n>=160&&n<=255)return n.toString(16)
 const i=n>255?winAnsi.indexOf(c):-1
 return i<0?'3f':(128+i).toString(16)
}
const num=x=>+Number(x).toFixed(5)
const rgb=c=>c==='white'||c==='#fff'?'1 1 1':c.slice(1).match(/../g).map(v=>num(parseInt(v,16)/255)).join(' ')
function linework(d){
 if(!d)return ''
 const tokens=d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)
 let x=0,y=0,i=0,out=''
 const next=()=>Number(tokens[i++])
 while(i<tokens.length){
  const cmd=tokens[i++]
  switch(cmd){
   case 'M':case 'L':x=next();y=next();break
   case 'm':case 'l':x+=next();y+=next();break
   case 'H':x=next();break
   case 'V':y=next();break
   case 'v':y+=next();break
   default:throw Error('Unsupported drawing command '+cmd)
  }
  out+=num(x)+' '+num(y)+(cmd.toLowerCase()==='m'?' m ':' l ')
 }
 return out
}
function content(sheet,letter){
 const out=[letter?'q 2.834645669 0 0 -2.834645669 0 792 cm 1 j':'q 0.84189 0 0 -0.84189 0 595.25 cm 1 j']
 for(const [,tag,attrs,label] of sheet.matchAll(/<(\/g|g|path|polygon|rect|circle|text)\b([^>]*)>([^<]*)/g)){
  const a=Object.fromEntries(Array.from(attrs.matchAll(/([\w-]+)="([^"]*)"/g),m=>[m[1],m[2]]))
  if(tag==='/g'){out.push('Q');continue}
  out.push('q')
  for(const [,op,args] of (a.transform||'').matchAll(/(\w+)\(([^)]*)\)/g)){
   const [x,y]=args.split(/[ ,]+/).map(num)
   if(op==='translate')out.push('1 0 0 1',x,y,'cm')
   else if(op==='scale')out.push(x,'0 0',y??x,'0 0 cm')
   else if(op==='rotate'){
    const c=num(Math.cos(x*Math.PI/180)),s=num(Math.sin(x*Math.PI/180))
    out.push(c,s,-s,c,'0 0 cm')
   }
   else throw Error('Unsupported drawing transform')
  }
  if(a.fill&&a.fill!=='none')out.push(rgb(a.fill),'rg')
  if(tag==='g'){
   if(a['data-clip'])out.push(a['data-clip'].split(' ').map(num).join(' '),'re W n')
   continue
  }
  if(a.stroke)out.push(rgb(a.stroke),'RG',num(a['stroke-width']||1),'w')
  if(a['stroke-dasharray'])out.push('[2 2] 0 d')
  if(tag==='text'){
   const chars=Array.from(label.replace(/\s+/g,' ').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'))
   if(!Number.isFinite(+a['font-size']))throw Error('Invalid PDF text size')
   const font=a['font-family']==='Helvetica'?(a['font-weight']==='bold'?'B':'R'):'F'
   const size=num(a['font-size']),offset=({middle:.5,end:1}[a['text-anchor']]||0)*size*.6*chars.length
   const hex=chars.map(hexChar).join('')
   out.push('BT /'+font,size,'Tf 1 0 0 -1',num(+a.x-offset),num(a.y),'Tm <'+hex+'> Tj ET Q')
   continue
  }
  if(tag==='path')out.push(linework(a.d))
  if(tag==='polygon')out.push(a.points.split(' ').map((p,i)=>p.split(',').map(num).join(' ')+(i?' l':' m')).join(' '),'h')
  if(tag==='rect')out.push(num(a.x||0),num(a.y||0),num(a.width),num(a.height),'re')
  if(tag==='circle'){
   const r=+a.r,cx=+(a.cx||0),cy=+(a.cy||0)
   for(let i=0;i<48;i++)out.push(num(cx+r*Math.cos(i*Math.PI/24)),num(cy+r*Math.sin(i*Math.PI/24)),i?'l':'m')
   out.push('h')
  }
  out.push(a.stroke?(a.fill==='none'?'S':'B'):'f','Q')
 }
 return out.join(' ')+' Q'
}

export function drawingPDF(sheets,letter=false){
 const chunks=[],offsets=[0]
 let size=0
 function add(s){
  const bytes=typeof s==='string'?strToU8(s):s
  chunks.push(bytes);size+=bytes.length
 }
 function object(body,stream){
  const i=offsets.length
  offsets.push(size)
  add(i+' 0 obj\n'+body)
  if(stream){add('\nstream\n');add(stream);add('\nendstream')}
  add('\nendobj\n')
 }
 add('%PDF-1.4\n')
 object('<< /Type /Catalog /Pages 2 0 R >>')
 object('<< /Type /Pages /Count '+sheets.length+' /Kids ['+sheets.map((_,i)=>(4+i*2)+' 0 R').join(' ')+'] >>')
 object('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')
 const sans=4+2*sheets.length
 const extra=sheets.some(s=>s.includes('font-family="Helvetica"'))?' /R '+sans+' 0 R /B '+(sans+1)+' 0 R':''
 sheets.forEach((sheet,i)=>{
  const stream=zlibSync(strToU8(content(sheet,letter)))
  object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+(letter?'612 792':'841.89 595.28')+'] /Resources << /Font << /F 3 0 R'+extra+' >> >> /Contents '+(5+i*2)+' 0 R >>')
  object('<< /Length '+stream.length+' /Filter /FlateDecode >>',stream)
 })
 if(extra)for(const face of ['Helvetica','Helvetica-Bold'])object('<< /Type /Font /Subtype /Type1 /BaseFont /'+face+' /Encoding /WinAnsiEncoding >>')
 const start=size
 add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
 for(const n of offsets.slice(1))add(String(n).padStart(10,'0')+' 00000 n \n')
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
 const result=new Uint8Array(size)
 let cursor=0
 for(const chunk of chunks){result.set(chunk,cursor);cursor+=chunk.length}
 return result
}
