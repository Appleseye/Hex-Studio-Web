import assert from 'node:assert/strict'
import {binary} from './cad.js'
import {reliefBody,reliefVolume} from './curved-shell.js'
import {photoSampler} from './photo-face.js'
import {encodePixels} from './heightmap.js'

// Decimal top planes can round to either side of the specified height.
// Read the actual STL vertices, including an interleaved extra property.
for(const h of [10.1,25.4])for(const Type of [Float32Array,Float64Array]){
 const mesh={numProp:4,triVerts:[0,1,2,0,3,1],
  vertProperties:new Type([0,0,h,7,1,0,h,7,0,1,h,7,0,0,0,7])}
 const stl=new DataView(binary(mesh,h).buffer)
 assert.equal(stl.getUint32(80,true),2)
 assert.equal(stl.getFloat32(92,true),-1)
 for(const pos of [104,116,128])assert.equal(stl.getFloat32(pos,true),0)
 assert.equal(stl.getFloat32(166,true),Math.fround(h))
 assert.equal(new DataView(binary(mesh).buffer).getFloat32(104,true),Math.fround(h))
}

// Compare direct integration with the closed mesh's signed tetrahedra.
// Unequal rim heights make the diagonal of each bevel band significant.
const image={w:2,h:2,frame:[-.5,.5,1,1],pixels:encodePixels(Uint8Array.of(10,220,240,35))}
const tile={points:[[-6,-4],[3,-5],[7,1],[1,6],[-5,3]],n:5,flat:8,x:0,y:0,h:16}
for(const mode of ['plain','bevel','sculpted']){
 const d={width:14,tiles:[tile],minimum:10,maximum:22,curvature:100,bevel_enabled:mode!=='plain',
  bevel_width:1.5,bevel_height:1.6,photoMode:mode==='sculpted'?mode:undefined}
 const t={...tile,face:photoSampler(d,image,3)(tile)}
 const {vertices,indices}=reliefBody(t,d)
 let volume=0
 for(const [i,j,k] of indices){
  const [x,y,z]=vertices[i],[a,b,c]=vertices[j],[u,v,w]=vertices[k]
  volume+=(x*(b*w-c*v)+y*(c*u-a*w)+z*(a*v-b*u))/6
 }
 assert.ok(volume>0&&Math.abs(reliefVolume(t,d)-volume)<1e-8,mode)
}
