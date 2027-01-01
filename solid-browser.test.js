import assert from 'node:assert/strict'
import {unzipSync} from 'fflate'
import {restoreSolid} from './solid-project.js'

export async function checkSolidEditor(page,{tap,download,shot,prefix}){
 const el=id=>page.locator('#'+id),press=id=>tap(el(id))
 const tab=name=>tap(page.locator('[data-poly-tab="'+name+'"]'))
 const set=async(id,value)=>{await el(id).fill(value);await el(id).blur()}
 const fits=async id=>assert.ok(await el(id).evaluate(e=>e.clientWidth>0&&e.scrollWidth<=e.clientWidth+1),id)
 const relief=async()=>[await el('name').inputValue(),await el('counts').textContent()]
 const original=await relief()
 await press('switchSolid')
 assert.ok(await el('reliefStudio').isHidden())
 assert.ok(await el('polyStudio').isVisible())
 assert.ok(await el('undo').isDisabled())
 await press('polyMM')
 await fits('polyOptions')
 await shot(prefix+'-polyhedra')

 // A small change to the golden diamond should move its fixed-angle
 // solids out of exact results while leaving an adjustable match.
 await press('polyPiece')
 await fits('polyLabBody')
 const match=(group,kind)=>page.locator('#polyLabCards [data-match="'+group+'"] [data-solid="'+kind+'"]')
 const golden='rhombic-triacontahedron',kind='rhombic-dodecahedron'
 await tap(page.locator('[data-profile-face=free]'))
 assert.ok(await match('exact','disphenoid').isVisible())
 await set('poly-labAltitude','2.18')
 assert.equal(await match('mirrors','triangle-ring').count(),5)
 await tap(page.locator('[data-profile-face=diamond]'))
 await set('poly-labThickness','40')
 assert.equal(await match('exact','rhombohedron').count(),0)
 await set('poly-labThickness','3.175')
 assert.equal(await match('exact','rhombohedron').count(),1)
 assert.ok(await match('exact',golden).isVisible())
 assert.ok(await match('exact','golden-icosahedron').isVisible())
 const card=match('exact',golden)
 const pixels=()=>card.locator('canvas').evaluate(c=>c.toDataURL())
 const home=await pixels()
 await card.press('ArrowRight')
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)))
 assert.notEqual(await pixels(),home)
 await card.press('Home')
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)))
 assert.equal(await pixels(),home)
 const outline=page.locator('#polyLabDrawing polygon')
 const before=await outline.getAttribute('points')
 await set('poly-labAngle','64')
 assert.notEqual(await outline.getAttribute('points'),before)
 assert.equal(await match('exact',golden).count(),0)
 assert.ok(await match('near',golden).isVisible())
 assert.ok(await match('exact','rhombohedron').isVisible())
 await set('poly-labEdge','48')
 await tap(page.locator('[data-lab-style=step]'))
 const crownColors=await match('near',kind).locator('canvas').evaluate(c=>{
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
  let colored=0,opaque=0
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>240){
   opaque++
   if(pixels[i]>pixels[i+2]+15)colored++
  }
  return colored/opaque
 })
 assert.ok(crownColors>.8,'The lit gold crowns should retain their color')
 const lift=page.locator('#polyLabUnit button')
 await tap(lift)
 assert.equal(await lift.getAttribute('aria-label'),'Seat crown')
 await tap(lift)
 await tap(match('near',kind))
 assert.ok(await el('polyLab').isHidden())
 assert.equal(await page.locator('#polyPick option:not([value=""])').count(),12)
 assert.equal(await el('poly-steps').inputValue(),'4')

 // Render a live change before release, then release another input in
 // the same frame. One undo must cover the whole drag.
 const bounds=()=>el('polyBounds').textContent(),initial=await bounds()
 const slider=el('poly-rise-range')
 await slider.evaluate(s=>{
  s.value=12
  s.dispatchEvent(new Event('input',{bubbles:true}))
 })
 await page.waitForFunction(()=>document.getElementById('poly-rise').value==='12')
 assert.notEqual(await bounds(),initial)
 await slider.fill('14')
 const edited=await bounds()
 await press('undo')
 assert.equal(await bounds(),initial)
 await press('redo')
 assert.equal(await bounds(),edited)
 assert.equal(await el('poly-rise').inputValue(),'14')
 await tap(page.locator('#polyCanvas canvas[aria-label]'))
 const face=await el('polyPick').inputValue()
 assert.ok(face)
 const handle=page.locator('#polyCanvas [role=slider]')
 await handle.waitFor()
 await handle.press('ArrowUp')
 assert.equal(await el('poly-local').inputValue(),'15')
 await tab('Finish')
 await press('polyApply')
 const color=await el('polyColor').inputValue()

 const ready=()=>page.locator('#saveDialog[aria-busy=false]').waitFor()
 await set('polyName','Diamond study')
 await press('save');await ready()
 await press('saveVersion');await ready()
 assert.ok(await el('saveVersion').isDisabled())
 const saved=restoreSolid(JSON.parse((await download('saveDownload')).toString()))
 assert.equal(saved.kind,kind)
 assert.equal(saved.name,'Diamond study')
 assert.equal(saved.rise,14)
 assert.deepEqual(saved.heights,{[face]:15})
 assert.deepEqual(saved.colors,{[face]:color})
 await tab('Sculpt')
 await press('polyFlatten')
 assert.equal(await el('poly-rise').inputValue(),'0')
 await press('open');await ready()
 await tap(page.locator('#saveList .openVersion'))
 await el('saveDialog').waitFor({state:'hidden'})
 await tap(page.locator('[data-size-by=edge]'))
 assert.equal(await el('poly-size').inputValue(),'48')
 await tap(page.locator('[data-viewer=assemble]'))
 await press('polyNext')
 assert.equal(await el('polyStep').inputValue(),'1')
 await press('polyNext')
 assert.equal(await el('polyStep').inputValue(),'1.78')
 assert.match(await el('polyHint').textContent(),/F02 against B01/)
 await press('polyNext')
 await press('polyPrev')
 assert.equal(await el('polyStep').inputValue(),'1.78')
 await press('polyClosure')
 assert.equal(await el('polyStep').inputValue(),'11')
 assert.equal(await el('polyStep').getAttribute('max'),'24')

 await press('export')
 await fits('polyReviewBody')
 assert.ok(await page.locator('#polyPlateDrawing svg').isVisible())
 const count=await page.locator('#polyPlate option').count()
 assert.ok(count>=2)
 await shot(prefix+'-polyhedra-export')
 const files=unzipSync(await download('polyKit'))
 const plates=Object.keys(files).filter(path=>/^01 - Print plates\/.*\.stl$/.test(path))
 assert.equal(plates.length,count)
 for(const path of plates){
  const stl=Buffer.from(files[path])
  assert.ok(stl.length>84)
  assert.equal(stl.length,84+50*stl.readUInt32LE(80))
 }
 assert.equal(Buffer.from(files['00 - Build guide.pdf']).subarray(0,4).toString(),'%PDF')
 const design=Buffer.from(files['90 - Edit in Studio/design.hex.json'])
 assert.deepEqual(JSON.parse(design.toString()),saved)
 await press('polyReviewClose')

 // Opening the kit from the relief workspace routes to the solid and
 // keeps its prior draft available through the shared Undo button.
 await set('polyName','Unsaved solid')
 await press('switchSolid')
 assert.ok(await el('reliefStudio').isVisible())
 assert.deepEqual(await relief(),original)
 await el('file').setInputFiles({name:'design.hex.json',mimeType:'application/json',buffer:design})
 await el('polyStudio').waitFor()
 assert.equal(await el('polyName').inputValue(),saved.name)
 await press('undo')
 assert.equal(await el('polyName').inputValue(),'Unsaved solid')
}
