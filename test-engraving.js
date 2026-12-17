import assert from 'node:assert/strict'
import {importSTEP,measureVolume} from 'replicad'
import {loadCAD} from './step.js'

// Check the actual exported part in its working coordinates. DXF positions
// are on the face. STEP valley edges have already been lowered to depth.
export async function checkEngraving(bytes,dxf,angle,depth,faceZ,count){
 await loadCAD()
 const shape=await importSTEP(new Blob([bytes]))
 // Read code/value pairs. A coordinate can also be a literal zero.
 const raw=dxf.split('\r\n'),lines=[]
 let entity
 for(let i=0;i+1<raw.length;i+=2){
  const code=Number(raw[i]),value=raw[i+1]
  if(code===0)entity={}
  entity[code]=value
  if(code===8&&value.startsWith('ID_CENTER_'))lines.push(entity)
 }
 const axes=[]
 try{
  assert.equal(lines.length,count)
  for(const e of shape.edges){
   if(e.geomType==='LINE'){
    const ends=[e.startPoint.toTuple(),e.endPoint.toTuple()]
    if(ends.every(p=>Math.abs(p[2]-(faceZ+depth))<1e-6))axes.push(ends)
   }
   e.delete()
  }
  for(const s of lines){
   assert.equal(s[0],'LINE')
   assert.equal(s[8],'ID_CENTER_'+angle+'DEG_'+Math.abs(depth)+'MM')
   const ends=[0,1].map(i=>[Number(s[10+i]),Number(s[20+i])])
   const near=([x,y],[a,b])=>Math.hypot(x-a,y-b)<1e-6
   const i=axes.findIndex(([a,b])=>near(a,ends[0])&&near(b,ends[1])||near(a,ends[1])&&near(b,ends[0]))
   assert.ok(i>=0,'DXF stroke missing at the expected STEP position and depth')
   axes.splice(i,1)
  }
  assert.equal(axes.length,0)
  let cones=0
  for(const f of shape.faces){
   if(f.geomType==='CONE')cones++
   f.delete()
  }
  assert.equal(cones,count*2)
  return measureVolume(shape)
 }finally{shape.delete()}
}
