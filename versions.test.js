import assert from 'node:assert/strict'
import {gallery} from './gallery.js'
import {studyField,studyModel} from './relief-study.js'
import {resolve,restoreDesign} from './model.js'
import {designStorage} from './storage.js'
import {savedDesign} from './settings.js'
import {applyJointChoice} from './editor.js'
import {newProject,nextEntry,snapshot,matchingVersion} from './versions.js'
import {topPreview,useTopView} from './history-thumbnail.js'
import {imageDesign} from './image-design.js'
import {encodePixels} from './heightmap.js'

const doc=applyJointChoice(restoreDesign({...gallery('voronoi')[0],seed:329,irregularity:50,
 method:'panel',stockForm:'board',lid:'miter',bevel_enabled:true,thickness:6,plate:false,join:'auto'}))
doc.tiles[0].height=53
const db=new Map([['hexstudio:design:v6',JSON.stringify(savedDesign(doc))]])
const create=()=>designStorage(()=>({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}))
const first=create(),a={project:newProject(),surface:'Chrome'},b={project:newProject(),surface:'Chrome'}
assert.deepEqual(first.load({}),doc)
assert.equal(first.context.project,undefined)
first.save(doc,1,true,a)
first.keepLayout(doc,a)
first.save(doc,2,false,b)
const fresh=create()
assert.deepEqual(fresh.load({}),doc)
assert.deepEqual(fresh.context,b)
assert.deepEqual(fresh.previousLayout('voronoi'),{doc,...a})
// An explicit save restores this tab's draft even when another tab wrote
// to the shared slot after our last autosave.
first.save(doc,2,true,a)
fresh.save(doc,2,true,b)
first.save(doc,2,true,a)
assert.equal(JSON.parse(db.get('hexstudio:design:v6')).project,a.project)
// A Review 08 field can still be in the old shared Voronoi slot. Saving
// a regular draft first must not replace the other layout or its history.
const legacy=studyModel(studyField(1),355.6,true).doc
delete legacy.relief.bias
delete legacy.relief.source
db.set('hexstudio:design:v6:layout:voronoi',JSON.stringify({design:legacy,...b}))
assert.equal(create().previousLayout('voronoi'),undefined)
assert.deepEqual(create().previousLayout('adaptive'),{doc:legacy,...b})
create().keepLayout(doc,a)
assert.deepEqual(create().previousLayout('voronoi'),{doc,...a})
assert.deepEqual(create().previousLayout('adaptive'),{doc:legacy,...b})
assert.notEqual(a.project,b.project)
const one=snapshot({doc,...a})
const saved=nextEntry([],one,false,100).entry
assert.equal(saved.version,1)
const restored=restoreDesign(one.design)
assert.ok(restored.bevelPaused)
assert.equal(restored.tiles[0].height,53)
assert.deepEqual(resolve(restored).parts.map(t=>t.points),resolve(doc).parts.map(t=>t.points))
assert.equal(nextEntry([saved],snapshot({doc:restored,...a}),false,101).changed,false)
assert.equal(matchingVersion([saved],{...one,design:Object.fromEntries(Object.entries(one.design).reverse())}),saved)
assert.equal(matchingVersion([saved],{...one,surface:'Matte'}),undefined)
assert.equal(matchingVersion([{design:{}},saved],one),saved)
assert.equal(matchingVersion([saved],{...one,design:{...one.design,tiles:[...one.design.tiles].reverse()}}),undefined)
const two=nextEntry([saved],snapshot({doc:{...doc,name:'Study 2'},...a}),false,102).entry
assert.equal(two.version,2)
const edited={...one,surface:'Smooth PEI'}
const draft={...nextEntry([saved,two],edited,true,103).entry,id:15}
assert.equal(draft.version,0)
assert.equal(nextEntry([saved,two,draft],edited,true,104).changed,false)
const promoted=nextEntry([saved,two,draft],edited,false,105).entry
assert.equal(promoted.version,3)
assert.equal(promoted.id,15)
assert.equal(nextEntry([saved,two,promoted],one,false,106).changed,false)
assert.equal(fresh.revision(doc,'Test',{inch:true}).record.snapshot.includes(a.project),false)
assert.deepEqual(savedDesign(doc),one.design)
doc.tiles[0].height=60
assert.equal(one.design.tiles[0].height,53)
{
 const raster={w:2,h:2,pixels:encodePixels(Uint8Array.of(0,255,0,255))}
 const mosaic=imageDesign(gallery()[0],raster,{layout:'square',count:2116,sections:true})
 assert.equal(useTopView(mosaic),true)
 const preview=topPreview(resolve(mosaic).parts)
 assert.equal(preview.w,preview.h)
 assert.ok(Math.abs(preview.bounds.width-609.6)<1e-6)
 assert.notDeepEqual(preview.pixels.slice(0,4),preview.pixels.slice(-4))
 const draft=snapshot({doc:mosaic,...a}),entry=nextEntry([],{...draft,preview},false,123).entry
 assert.equal(matchingVersion([entry],draft),entry)
 assert.equal(entry.design.preview,undefined)
 const changed={...mosaic,image:{...mosaic.image,pixels:encodePixels(Uint8Array.of(0,255,0,254))}}
 assert.equal(matchingVersion([entry],snapshot({doc:changed,...a})),undefined)
 // Existing large kit counters carry forward without a second localStorage
 // copy of the complete design. A one-pixel change still advances the ZIP.
 const kit=(design=mosaic,options={})=>create().revision(design,'Mosaic',options)
 const {key}=kit()
 db.set(key,JSON.stringify({snapshot:'kit-11/'+JSON.stringify(mosaic)+'mm',version:7}))
 const repeated=kit()
 assert.equal(repeated.file,'Mosaic-v007.zip')
 create().complete(repeated)
 assert.ok(db.get(key).length<128)
 assert.equal(kit().record.version,7)
 assert.equal(kit(changed).record.version,8)
 assert.equal(kit(mosaic,{inch:true}).record.version,8)
}
console.log('Local project IDs, draft migration, snapshots, numbered saves, shape restoration and recovery passed')
