import assert from 'node:assert/strict'
import {depthThreads} from './depth-performance.js'

const supported={isolated:true,shared:true}
const fast={hardwareConcurrency:16,deviceMemory:8}
for(const [cores,ram,threads] of [[1,8,1],[2,8,1],[4,4,1],[4,8,2],[6,8,2],[8,8,4],
 [12,undefined,2],[undefined,8,1],[32,4,1],[64,16,4]]){
 assert.equal(depthThreads({hardwareConcurrency:cores,deviceMemory:ram},supported),threads)
}
for(const patch of [{isolated:false},{shared:false},{offline:true},{recovery:true}]){
 assert.equal(depthThreads(fast,{...supported,...patch}),1)
}
console.log('Adaptive depth budgets passed for low memory, isolated, offline and recovery paths.')
