import assert from 'node:assert/strict'
import {BoxGeometry,Group,Vector3} from 'three'
import {jigScene} from './jig-scene.js'
import {roll} from './belt.js'

const root=new Group(),view=jigScene(root)
const foot=new BoxGeometry(8,10,3),side=new BoxGeometry(30,3,20)
const spec={r:5,pivot:1.25}
const parts=[]
for(let i=0;i<6;i++){
 const cradle=view.mesh(foot,0x78bfb6),wall=view.mesh(side,0xeaba80)
 wall.position.z=5
 view.rocker(cradle,wall,Math.PI*(i+.5)/3,24)
 parts.push({cradle,wall})
}
assert.equal(root.children.length,6)
const counts=new Map()
root.traverse(o=>{
 for(const item of [o.geometry,o.material])if(item&&!counts.has(item)){
  counts.set(item,0)
  item.addEventListener('dispose',()=>counts.set(item,counts.get(item)+1))
 }
})
// Two solids, two outlines, two body materials and one line material.
assert.equal(counts.size,7)
for(const degrees of [0,4.25,11,0]){
 view.tilt(spec,degrees)
 const {a,x,z}=roll(spec,degrees)
 for(const [i,{cradle,wall}] of parts.entries()){
  assert.equal(wall.parent,root.children[i])
  assert.equal(wall.parent,cradle.parent)
  const angle=Math.PI*(i+.5)/3,r=24+x+5*Math.sin(a)
  const expected=new Vector3(r*Math.cos(angle),r*Math.sin(angle),z+5*Math.cos(a))
  assert.ok(wall.getWorldPosition(new Vector3()).distanceTo(expected)<1e-10)
 }
}
assert.ok([...counts.values()].every(n=>n===0))
view.clear()
view.clear()
assert.equal(root.children.length,0)
assert.ok([...counts.values()].every(n=>n===1))
console.log('Jig tilt, shared geometry and disposal passed.')
