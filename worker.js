import {kernel,binary,outline} from './cad.js'
import {drawing,assembly} from './drawings.js'
import {validate,resolve,meshKey} from './model.js'
import {zipSync,strToU8} from 'fflate'
const ready=kernel()
const cache=new Map()
function map(d,parts,under){
 const r=Math.max(...parts.map(t=>Math.max(...t.points.map(p=>Math.hypot(...p))))),xs=parts.map(t=>t.x),ys=parts.map(t=>t.y)
 const sign=under?1:-1
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[Math.min(...xs)-r-4,Math.min(...ys.map(y=>y*sign))-r-4,Math.max(...xs)-Math.min(...xs)+2*r+8,Math.max(...ys)-Math.min(...ys)+2*r+8].join(' ')+'">'+parts.map(t=>'<g transform="translate('+t.x+' '+sign*t.y+')"><polygon stroke="#342533" fill="#fff5eb" points="'+t.points.map(([x,y])=>[x,sign*y].join(',')).join(' ')+'"/><text text-anchor="middle" y="5" font-size="14">'+(t.i+1)+'</text></g>').join('')+'</svg>'
}
onmessage=async({data:{d,id,mode,known}})=>{
 try{
  const {parts,edges}=resolve(validate(d))
  const build=await ready
  const meshes=parts.map(t=>{
   const key=meshKey(d,t)
   if(mode==='preview'&&known?.[t.i]===key)return null
   if(!cache.has(key)){
    if(cache.size>=255)cache.delete(cache.keys().next().value)
    const {vertProperties,triVerts}=build(d,t)
    cache.set(key,{vertProperties,triVerts,numProp:3})
   }
   return cache.get(key)
  })
  if(mode==='preview')return postMessage({mode,id,meshes})
  const files={'design.hex.json':strToU8(JSON.stringify(d,null,2)),
  'front.svg':strToU8(map(d,parts,false)),'underside.svg':strToU8(map(d,parts,true)),
  'PRINT.txt':strToU8('Rounded R1.8 keys and pockets belong together. Do not mix with earlier sharp keys. Print each numbered tile once, face down as supplied. Print '+edges.length+' copies of the butterfly key. Check fit with two adjacent tiles before printing the full set. Dimensions in mm.'),
  'tiles.csv':strToU8('tile,q,r,height_mm,neighbors\n'+parts.map(t=>[t.i+1,t.q,t.r,t.h,edges.filter(([a,b])=>a===t.i||b===t.i).map(([a,b])=>1+(a===t.i?b:a)).join(' ')].join(',')).join('\n'))}
  files['drawings/000-assembly.svg']=strToU8(assembly(d,parts,edges.length))
  const pages=['<img alt="Assembly" src="drawings/000-assembly.svg">']
  function part(name,mesh,t){
   files[name+'.stl']=binary(mesh,t?.h)
   const {svg,dxf}=drawing(name,mesh,t?.points||outline,t?1:edges.length,d,t)
   files['drawings/'+name+'.svg']=strToU8(svg)
   files['profiles/'+name+'.dxf']=strToU8(dxf)
   pages.push('<img alt="'+name+'" src="drawings/'+name+'.svg">')
  }
  parts.forEach((t,i)=>part('tile-'+String(i+1).padStart(3,'0'),meshes[i],t))
  if(edges.length)part('butterfly-key',build(d))
  files['Drawing set.html']=strToU8(`<!doctype html><meta charset="utf-8"><title>Hex Studio drawings</title>
   <style>body{background:#26323c;color:white;font:16px system-ui;margin:auto;max-width:1100px;padding:16px}
   img{display:block;width:100%;margin:18px auto} @page{size:A4 landscape;margin:6mm}
   @media print{body{padding:0;background:white}header{display:none}img{width:96%;height:185mm;object-fit:contain;margin:0 auto;break-inside:avoid}img+img{break-before:page}}</style>
   <header><h1>Hex Studio / ${pages.length} sheets</h1>Print or save as PDF in landscape. Dimensions in mm, rounded to 0.01. Red lines mark dimensions and the section plane. Grey underside lines show interior levels.
   <p>DXF profiles are 1:1 in assembled XY, viewed from above. Isolate one layer at a time. STOCK is the nominal closed outline. FACE and BASE are separate surface boundaries and can overlap STOCK. Flip Y for the face-down tile STL. These are references, not toolpaths. Confirm depth, fit, cutter radii and access before machining.</p></header>`+pages.join(''))
  const file=zipSync(files,{level:4});postMessage({id,mode,file},[file.buffer])
 }catch(e){postMessage({id,mode,error:String(e)})}
}
