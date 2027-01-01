import assert from 'node:assert/strict'
import {closedPanelTopology,samePanelOutline} from './panel-topology.js'

// A uniform shell and a variable-sided shell exercise the same contract.
// No shape library entry or 3D triangulation is involved.
const tetra=[[0,1,2],[0,3,1],[1,3,2],[0,2,3]]
assert.deepEqual(closedPanelTopology(4,tetra).faces[0].neighbors,[2,3,4])
const pyramid=[[0,1,2,3],[0,4,1],[1,4,2],[2,4,3],[3,4,0]]
assert.equal(closedPanelTopology(5,pyramid).edges.length,8)
assert.throws(()=>closedPanelTopology(5,pyramid.slice(0,4)),/open edge/)
assert.throws(()=>closedPanelTopology(5,tetra),/unused/)
assert.throws(()=>closedPanelTopology(4,[...tetra,[0,1,2]]),/two panels/)
assert.throws(()=>closedPanelTopology(4,[[1,0,2],...tetra.slice(1)]),/direction/)
assert.throws(()=>closedPanelTopology(4,[[0,0,2],...tetra.slice(1)]),/distinct/)
assert.throws(()=>closedPanelTopology(4,[[0,1,4],...tetra.slice(1)]),/vertex/)
assert.throws(()=>closedPanelTopology(8,tetra.concat(tetra.map(f=>f.map(i=>i+4)))),/disconnected/)
assert.throws(()=>closedPanelTopology(7,tetra.concat(tetra.map(f=>f.map(i=>i===0?0:i+3)))),/pinches/)
const a=[[0,0],[3,0],[1,2]]
assert.ok(samePanelOutline(a,[[0,4],[-2,2],[0,1]]))
assert.ok(!samePanelOutline(a,a.slice().reverse()))
assert.ok(!samePanelOutline(a,[[0,0],[3,0],[NaN,2]]))
assert.ok(!samePanelOutline([[0,0],[1,0],[1,1],[0,1]],[[0,0],[1,0],[1.6,.8],[.6,.8]]))
console.log('Uniform and mixed panel topology, open seams, pinches and exact outline checks passed.')
