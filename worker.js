import {kernel,binary,snapshot} from './cad.js'
import {validate,resolve} from './model.js'
import {zipSync,strToU8} from 'fflate'
import engine from './site/engine.scad'
const ready=kernel()
const cache=new Map()
function map(d,parts,under){
 const r=d.width/Math.sqrt(3),xs=parts.map(t=>t.x),ys=parts.map(t=>t.y)
 const sign=under?1:-1
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[Math.min(...xs)-r-4,Math.min(...ys.map(y=>y*sign))-r-4,Math.max(...xs)-Math.min(...xs)+2*r+8,Math.max(...ys)-Math.min(...ys)+2*r+8].join(' ')+'">'+parts.map(t=>'<g transform="translate('+t.x+' '+sign*t.y+')"><polygon stroke="#342533" fill="#fff5eb" points="'+Array.from({length:6},(_,i)=>[r*Math.cos(i*Math.PI/3),r*Math.sin(i*Math.PI/3)].join(',')).join(' ')+'"/><text text-anchor="middle" y="5" font-size="14">'+(t.i+1)+'</text></g>').join('')+'</svg>'
}
onmessage=async({data:{d,id,mode}})=>{
 try{
  const {parts,edges}=resolve(validate(d))
  if(mode==='scad')return postMessage({id,mode,file:snapshot(d,engine)})
  const build=await ready
  const meshes=parts.map(t=>{
   const key=[t.i,d.width,t.h,t.sides.join(''),d.fluted,d.numbers,d.bevel_enabled,d.bevel_width,d.bevel_height].join('/')
   if(!cache.has(key)){
    if(cache.size>=255)cache.delete(cache.keys().next().value)
    const {vertProperties,triVerts}=build(d,t)
    cache.set(key,{vertProperties,triVerts,numProp:3})
   }
   return cache.get(key)
  })
  if(mode==='preview')return postMessage({mode,id,meshes})
  const files={'design.hex.json':strToU8(JSON.stringify(d,null,2)),'sculpture.scad':strToU8(snapshot(d,engine)),
  'front.svg':strToU8(map(d,parts,false)),'underside.svg':strToU8(map(d,parts,true)),
  'PRINT.txt':strToU8('Print each numbered tile once, face down as supplied. Print '+edges.length+' copies of the butterfly key. Check fit with two adjacent tiles before printing the full set. Dimensions in mm. The SCAD version uses a different number font.'),
  'tiles.csv':strToU8('tile,q,r,height_mm,neighbors\n'+parts.map(t=>[t.i+1,t.q,t.r,t.h,edges.filter(([a,b])=>a===t.i||b===t.i).map(([a,b])=>1+(a===t.i?b:a)).join(' ')].join(',')).join('\n'))}
  if(edges.length)files['butterfly-key.stl']=binary(build(d))
  parts.forEach((t,i)=>files['tile-'+String(i+1).padStart(3,'0')+'.stl']=binary(meshes[i],t.h))
  const file=zipSync(files,{level:4});postMessage({id,mode,file},[file.buffer])
 }catch(e){postMessage({id,mode,error:String(e)})}
}
