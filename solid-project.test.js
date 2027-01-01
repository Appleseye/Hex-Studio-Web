import assert from 'node:assert/strict'
import {historyFor} from './editor.js'
import {gallery} from './gallery.js'
import {restoreDesign} from './model.js'
import {defaultMargin,printBed} from './printer-bed.js'
import {designLimitMiB,savedDesign,storagePrefix} from './settings.js'
import {designStorage,readDesign} from './storage.js'
import {matchingVersion,newProject,nextEntry,snapshot} from './versions.js'
import {solidCatalog,solidCounts} from './solid-geometry.js'
import {buildSolid,example,formBuilder,studies} from './solid-form.js'
import {isSolid,newSolid,restoreSolid,solidName} from './solid-project.js'

const read=doc=>readDesign(new Blob([JSON.stringify(doc)]))
const project=newProject()
const bed={bed_x:236,bed_y:250,bed_z:215,bedMargin:4,
 printer:{id:'test',name:'Test 236',version:'0123456789abcdef',x:236,y:250,z:215,area:[216,240]}}

// Both UI defaults and study-specific overrides must survive the same portable
// JSON boundary as a saved version, without any generated geometry.
for(const item of [...solidCatalog,...studies])for(const inch of [true,false]){
 const doc=example(item.id,bed,inch)
 const count=solidCounts(doc.kind,doc.sides).faces
 doc.colors={1:'#abc123',[count]:'#7f810b'}
 doc.heights={1:0,[count]:17.3}
 doc.byColor=true
 const fromFile=await read(doc)
 assert.ok(isSolid(fromFile))
 assert.deepEqual(fromFile,doc)
 assert.deepEqual(printBed(fromFile),{x:208,y:232,z:215,margin:4})
 const before=buildSolid(doc),after=buildSolid(fromFile)
 assert.deepEqual(after.dimensions,before.dimensions)
 assert.deepEqual(after.faces.map(f=>f.neighbors),before.faces.map(f=>f.neighbors))
 assert.equal(after.caps[0],null)
 assert.equal(after.caps.at(-1).height,17.3)
 const {design}=snapshot({doc,project,surface:doc.palette})
 assert.deepEqual(design,fromFile)
 assert.ok(!('faces' in design||'tiles' in design||'model' in design||'project' in design))
 assert.throws(()=>restoreDesign(design))
}

// A relief can inherit the default printer allowance without explicitly
// recording it. Keep the printed area unchanged on a new solid.
const legacy=restoreDesign(gallery()[0])
const cube=newSolid('cube',legacy)
assert.equal(cube.bedMargin,legacy.bedMargin??defaultMargin)
assert.deepEqual(printBed(await read(cube)),printBed(legacy))
assert.deepEqual(await read(savedDesign(legacy)),legacy)
assert.throws(()=>restoreSolid(legacy))
assert.equal(solidName({name:'  A / B   2  '}),'A-B-2')
assert.equal(solidName({name:'   ...   '}),'Polyhedron')

// Invalid documents must not be allowed to erase a usable recovery draft.
for(const patch of [
 {schema:2},{type:'cube'},{kind:'missing'},{name:42},{name:' '},{name:'bad\nname'},{name:'x'.repeat(81)},
 {size:'200'},{size:39.99},{size:1201},{size:40,thickness:40},{gap:-1},{gap:.51},{thickness:0},
 {bed_x:99},{bed_y:1001},{bed_z:0},{bedMargin:26},{method:'cnc'},{byColor:1},
 {palette:'constructor'},{pattern:'toString'},{crownColor:'gold'},{colors:[]},{colors:{1:'#bad'}},
 {colors:{0:'#00ff00'}},{colors:{7:'#00ff00'}},{colors:{'01':'#00ff00'}},{colors:{constructor:'#00ff00'}},
 {heights:null},{heights:[]},{heights:{1:'7'}},{heights:{1:-.001}},{heights:{7:0}},{heights:{1:401}},
 {heights:JSON.parse('{"__proto__":7}')},{steps:2.5},{steps:9},{twist:91},{strength:2},{foot:.1},{tip:-1},{rise:401}
])await assert.rejects(read({...cube,...patch}))
for(const patch of [{area:[800,140]},{x:237},{version:'bad'}])
 await assert.rejects(read({...cube,...bed,printer:{...bed.printer,...patch}}))
for(const [kind,patch] of [
 ['prism',{sides:5.2}],['bipyramid',{sides:13}],['antiprism',{aspect:.34}],
 ['truncated-cube',{trim:.5}],['rhombohedron',{angle:29}],['oblate-rhombohedron',{angle:60}]
])await assert.rejects(read({...newSolid(kind),...patch}))
assert.throws(()=>restoreSolid({...cube,light:NaN}))
await assert.rejects(readDesign({size:designLimitMiB*1024*1024+1,text:()=>assert.fail('Read oversized file')}),/large/)
await assert.rejects(readDesign(new Blob(['{'])))

// Custom topologies must validate from the actual side count, never the
// catalog default. A pinned zero is distinct from following the pattern.
{
 const doc={...newSolid('antiprism',structuredClone(bed)),sides:12,colors:{26:'#AABBCC'},heights:{26:0},rise:15}
 const clean=await read(doc)
 assert.equal(clean.colors[26],'#aabbcc')
 assert.equal(buildSolid(clean).caps[25],null)
 await assert.rejects(read({...doc,sides:6}))
 const base=snapshot({doc,project})
 const first=nextEntry([],base,false,100).entry
 assert.equal(first.version,1)
 assert.equal(matchingVersion([first],snapshot({doc:clean,project})),first)
 doc.heights[26]=6
 doc.colors[26]='#ff0000'
 doc.printer.area[0]=190
 assert.deepEqual(base.design,clean)
 for(const edit of [{heights:{}},{colors:{}},{palette:'walnut'},{crownColor:'#48998b'},{rise:14},
  {byColor:true},{bedMargin:8},{printer:doc.printer},{name:'Iteration 2'}]){
  const current=snapshot({doc:{...clean,...edit},project})
  assert.equal(matchingVersion([first],current),undefined)
  const recovery={...nextEntry([first],current,true,101).entry,id:50}
  assert.equal(recovery.version,0)
  const saved=nextEntry([first,recovery],current,false,102).entry
  assert.equal(saved.id,recovery.id)
  assert.equal(saved.version,2)
  assert.equal(nextEntry([first,saved],current,false,103).changed,false)
 }
}

// Walk backwards through a pull and a complete project change. The two
// workspaces use separate histories and storage keys.
{
 const doc=example('quills'),other=newProject()
 let draft={doc,project},relief={doc:legacy,project:other,surface:'Matte'}
 const solidHistory=historyFor(()=>draft),reliefHistory=historyFor(()=>relief)
 const builder=formBuilder(),shell=builder(doc)
 const reliefSave=snapshot(relief),solidSave=snapshot(draft)
 assert.equal(matchingVersion([reliefSave],solidSave),undefined)
 assert.equal(matchingVersion([solidSave],reliefSave),undefined)
 const db=new Map([[storagePrefix+'polyhedra:v1',JSON.stringify(draft)]])
 const create=()=>designStorage(()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}))
 create().save(legacy,1,true,{project:other,surface:'Matte'})
 assert.deepEqual(create().load({}),legacy)
 const stored=JSON.parse(db.get(storagePrefix+'polyhedra:v1'))
 assert.deepEqual({...stored,doc:restoreSolid(stored.doc)},draft)
 solidHistory.remember()
 draft={doc:{...doc,colors:{1:'#123456'}},project}
 assert.equal(builder(draft.doc),shell)
 solidHistory.remember()
 for(const height of [3,9,13])draft.doc={...draft.doc,heights:{1:height}}
 assert.equal(builder(draft.doc).core,shell.core)
 assert.equal(builder(draft.doc).caps[0].height,13)
 solidHistory.remember()
 draft={doc:example('orbit'),project:newProject()}
 const id=draft.project
 assert.notEqual(id,project)
 assert.notEqual(builder(draft.doc).core,shell.core)
 draft=solidHistory.move().doc
 assert.equal(draft.project,project)
 assert.equal(builder(draft.doc).caps[0].height,13)
 draft=solidHistory.move().doc
 assert.deepEqual(draft.doc.heights,{})
 assert.equal(draft.doc.colors[1],'#123456')
 draft=solidHistory.move().doc
 assert.deepEqual(draft,{doc,project})
 assert.ok(!solidHistory.canUndo&&solidHistory.canRedo)
 for(let i=0;i<3;i++)draft=solidHistory.move(true).doc
 assert.equal(draft.project,id)
 assert.equal(draft.doc.kind,example('orbit').kind)
 assert.ok(!reliefHistory.canUndo&&!reliefHistory.canRedo)
 assert.deepEqual(snapshot(relief),reliefSave)
}
console.log('Polyhedron file validation, face edits, version recovery, undo and separate relief history passed.')
