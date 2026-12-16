import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {unzipSync} from 'fflate'
import {gallery} from './gallery.js'
import {validate} from './model.js'

const types={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.svg':'image/svg+xml'}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 const file=path==='/'?'index.html':path.slice(1)
 if(!/^[\w.-]+$/.test(file)||!types[extname(file)])return res.writeHead(404).end()
 try{
  const bytes=await readFile(resolve('dist',file))
  res.writeHead(200,{'Content-Type':types[extname(file)]}).end(bytes)
 }catch{res.writeHead(404).end()}
})
const fixture=validate({...gallery()[0],name:'Workshop',tiles:[{q:0,r:0},{q:1,r:0},{q:0,r:1}],width:112,minimum:62,maximum:110,
 method:'panel',plate:false,lid:'overlay',capStock:'wall',thickness:6.35,join:'auto',stockForm:'board',boardLength:810,boardWidth:550,kerf:3.175,bit:6.35,bevel_enabled:true,wood:'Walnut'})
const offline=process.argv[2],out=process.env.REVIEW_SCREENSHOTS
let browser,page
const errors=[]
try{
 await new Promise(done=>server.listen(0,'127.0.0.1',done))
 const url=offline?pathToFileURL(offline).href:'http://127.0.0.1:'+server.address().port+'/'
 browser=await chromium.launch({channel:process.platform==='win32'?'chrome':undefined,args:['--enable-unsafe-swiftshader','--renderer-process-limit=2']})
 const check=async mobile=>{
  const context=await browser.newContext(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1280,height:820}})
  page=await context.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404')){errors.push(m.text().slice(0,300));console.error(m.text().slice(0,300))}})
  const el=id=>page.locator('#'+id),click=id=>el(id).click()
  const shot=async name=>{if(out){await page.waitForTimeout(300);await page.screenshot({path:resolve(out,name+'.png')})}}
  const download=async id=>{
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:30000}),click(id)])
   return readFile(await file.path())
  }
  const capCheck=async(prefix,miter,alreadyOpen=false)=>{
   assert.ok(await el('showCap').isVisible())
   if(!alreadyOpen)await click('showCap')
   await page.locator('#capStage canvas').waitFor({timeout:15000})
   const chapter=name=>page.locator('[data-phase="'+name+'"]').click()
   const fits=async()=>{
    assert.ok(await el('capReview').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await el('capStep').evaluate(el=>el.clientWidth>=100))
    await page.waitForFunction(()=>{
     const c=document.querySelector('#capStage canvas')
     return c?.clientWidth>0&&c.width>=c.clientWidth&&c.height>=c.clientHeight
    })
   }
   await fits()
   await shot(prefix+'-cap-board')
   assert.equal(await el('processLabel').textContent(),'Preview build process')
   if(await el('capBoard').isVisible()){
    const initial=await el('capBoard').inputValue()
    await el('capBoard').selectOption({index:initial==='1'?1:0})
    await shot(prefix+'-cap-other-board')
    await el('capBoard').selectOption(initial)
   }
   await click('capInk')
   assert.equal(await el('capInk').getAttribute('aria-pressed'),'false')
   await click('capInk')
   await click('capNext')
   await shot(prefix+'-cap-cut')
   await click('capCompare')
   assert.equal(await el('capCompare').textContent(),'Show result')
   await chapter('Layout')
   await click('capNext')
   await shot(prefix+'-cap-jig')
   await click('capCompare')
   assert.equal(await el('capCompare').textContent(),'Seat marker')
   await shot(prefix+'-cap-lift')
   await click('capCompare')
   const stl=await download('capPrint')
   assert.equal(stl.length,84+50*stl.readUInt32LE(80))
   await click('capNext')
   await shot(prefix+'-cap-dashes')
   await click('capDashes')
   assert.equal(await el('capDashes').getAttribute('aria-pressed'),'false')
   await chapter('Outline')
   await click('capNext');await click('capNext')
   assert.match(await el('capOperation').textContent(),/Square the first end/)
   await click('capNext')
   await chapter('Corners')
   await fits()
   assert.match(await el('capOperation').textContent(),/Check the corner layout/)
   if(await el('capPrint').isVisible()){
    assert.match(await el('capPrint').textContent(),/Gauge STL/)
    const gauge=await download('capPrint')
    assert.equal(gauge.length,84+50*gauge.readUInt32LE(80))
    assert.ok(!gauge.equals(stl))
    await click('capCompare')
    await shot(prefix+'-gauge')
   }
   for(const [i,id] of ['S06','S05','S02','S03'].entries()){
    await click('capNext')
    await fits()
    assert.match(await el('capOperation').textContent(),new RegExp(id+'$'))
    assert.ok((await el('capMeasures').textContent()).includes(i<2?'Stop A':'Stop B'))
    assert.equal(await el('capInk').isHidden(),i===1||i===2)
    assert.equal(await el('capTurn').isVisible(),i>0)
    if(i===2){
     await page.waitForFunction(()=>!document.querySelector('#capTurn').disabled)
     if(prefix==='review'){
      await click('capTurn')
      assert.ok(await el('capTurn').isDisabled())
      await page.waitForFunction(()=>!document.querySelector('#capTurn').disabled)
     }
    }
    if(i===0||i===2)await shot(prefix+'-stop-'+i)
    await click('capNext')
    assert.equal(await el('capOperation').textContent(),'Trim '+id)
    if(i===2){
     await page.locator('[data-cap-view="Angle"]').click()
     await shot(prefix+'-corner-result')
     await click('capCompare')
     assert.equal(await el('capCompare').textContent(),'Show result')
     await page.locator('[data-cap-view="Face"]').click()
    }
   }
   await chapter(miter?'Miter':'Bevel')
   await shot(prefix+'-cap-layout')
   await click('capNext')
   await fits()
   await shot(prefix+'-cap-profile')
   await click('capPlay')
   assert.equal(await el('capPlay').textContent(),'Pause')
   await click('capPlay')
   await el('capStep').press('End')
   if(miter){
    assert.equal(await el('capOperation').textContent(),'Match the miters')
    await shot(prefix+'-cap-pairs')
    await click('capCompare')
    assert.ok(await el('capInk').isHidden())
    await shot(prefix+'-cap-seated')
    await click('capPrev')
   }
   assert.match(await el('capOperation').textContent(),/Finished cap/)
   await shot(prefix+'-cap-final')
   await page.locator('[data-cap-view="Back"]').click()
   await shot(prefix+'-cap-back')
   await el('capStep').press('Home')
   assert.match(await el('capOperation').textContent(),/Lay out the blanks/)
   await el('capStep').press('ArrowRight')
   assert.equal(await el('capStep').inputValue(),'2')
   await click('capClose')
   await page.locator('#capStage canvas').waitFor({state:'detached'})
  }
  await page.goto(url+(offline?(mobile?'#export':'#corners'):''))
  await page.waitForFunction(()=>document.querySelector('#counts').textContent.length>0)
  assert.equal(await el('fallback').isVisible(),false)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  const local=await page.locator('.localReview').count()
  if(offline)assert.equal(local,1)
  assert.equal(await page.locator('#studies button').count()>0,true)
  if(!offline)assert.equal(await el('imperial').getAttribute('aria-pressed'),'true')
  if(offline&&mobile){
   assert.ok(await el('exportDialog').isVisible())
   await click('dismiss')
  }
  if(await page.locator('#reviewDefaults').count()){
   assert.equal(await el('name').inputValue(),await page.locator('#reviewDefaults').evaluate(el=>JSON.parse(el.textContent).example.name))
   if(!mobile){
    await page.locator('#capStage canvas').waitFor({timeout:15000})
    assert.match(await el('capOperation').textContent(),/Set the square stop/)
    await el('capStep').press('Home')
    await capCheck('review',true,true)
    await click('dismiss')
    await shot('review-home')
    await click('export')
    await shot('review-export')
    await click('showAssembly')
    await page.locator('#assemblyStage canvas').waitFor()
    await shot('review-overview')
    await click('assemblyPrev')
    await shot('review-underside')
    await el('assemblyStep').press('Home')
    if(await el('assemblyExplode').isVisible()){
     await click('assemblyExplode')
     await shot('review-exploded')
    }
    await click('assemblyClose')
    await click('dismiss')
   }
  }
  await click('metric')
  if(local)assert.match(await page.title(),/V6.5/)
  await el('file').setInputFiles({name:'Workshop.hex.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
  await page.waitForFunction(()=>document.querySelector('#name').value==='Workshop')
  if(!mobile){
   await click('build')
   await el('lid').selectOption('miter')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   const saved=JSON.parse((await download('save')).toString())
   assert.equal(saved.bevel_enabled,true)
   assert.equal('bevelPaused' in saved,false)
   await click('undo')
   assert.equal(await el('bevel_enabled').isChecked(),true)
   await click('redo')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   await el('method').selectOption('cnc')
   assert.equal(await el('bevel_enabled').isChecked(),true)
   await el('method').selectOption('print')
   await el('method').selectOption('panel')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   await click('finish')
   await el('grain').selectOption('horizontal')
   await click('build')
   assert.equal(await el('panelGrain').inputValue(),'horizontal')
   await el('panelGrain').selectOption('vertical')
   await click('imperial')
   await click('finish')
   assert.equal(await el('grain').inputValue(),'vertical')
   await page.waitForTimeout(250)
   await page.reload()
   await page.waitForFunction(()=>document.querySelector('#name').value==='Workshop')
   assert.equal(await el('bevel_enabled').isChecked(),false)
   if(local)assert.equal(await page.evaluate(()=>localStorage.getItem('hexstudio:design:v6')),null)
  }
  const prefix=mobile?'mobile':'desktop'
  const circle=async target=>{
   const box=await target.boundingBox()
   const cx=Math.round(box.x+box.width*.5),cy=Math.round(box.y+box.height*.5)
   const r=Math.round(Math.min(box.width,box.height)*.17)
   await page.mouse.move(cx,cy);await page.mouse.down()
   for(let i=1;i<=24;i++){
    const angle=i*Math.PI/12
    await page.mouse.move(cx+Math.round(r*(1-Math.cos(angle))),cy+Math.round(r*Math.sin(angle)))
   }
   await page.mouse.up()
  }
  const studio=page.locator('#three canvas:not(.gridRuler)')
  await click('shape')
  await circle(studio)
  assert.equal(await el('individual').isVisible(),false)
  await click('finish')
  await click('clearWood')
  const light=page.locator('#lightRig button')
  await light.nth(1).click()
  assert.equal(await light.nth(1).getAttribute('aria-pressed'),'true')
  const fx=i=>page.locator('[data-fx="'+i+'"]').click()
  await fx(3);await shot(prefix+'-stone')
  await click('backdropButton')
  const grid=id=>page.locator('[data-grid="'+id+'"]').click()
  for(const plane of ['xy','xz','yz'])await grid(plane)
  await shot(prefix+'-background')
  assert.match(await page.locator('#planes small').textContent(),mobile?/10 mm/:/½ in/)
  await grid('labels')
  await page.locator('.gridRuler').waitFor({state:'hidden'})
  await grid('labels')
  await page.locator('.gridRuler').waitFor()
  await click('backdropButton')
  await shot(prefix+'-grid')
  await fx(2);await light.last().click()
  await shot(prefix+'-pei')
  if(!mobile){
   await studio.hover()
   await page.mouse.wheel(0,220)
   await shot(prefix+'-pei-wide')
   await page.mouse.wheel(0,-220);await page.mouse.wheel(0,-220)
   await shot(prefix+'-pei-close')
   await page.locator('[data-view="Top"]').click()
   await circle(studio)
   await shot(prefix+'-grid-top')
   await page.locator('[data-view="Angle"]').click()
  }
  await click('backdropButton')
  for(const plane of ['xy','xz','yz'])await grid(plane)
  await click('backdropButton')
  await page.locator('[data-wood="Walnut"]').click()
  assert.equal(await light.last().getAttribute('aria-pressed'),'true')
  await light.first().click()
  await click('export')
  assert.equal(await el('finish').getAttribute('aria-pressed'),'true')
  assert.ok(await el('exportDialog').evaluate(dialog=>{
   const r=dialog.getBoundingClientRect(),body=dialog.querySelector('.reviewBody')
   return dialog.matches(':modal')&&Math.abs(r.left+r.right-innerWidth)<2&&Math.abs(r.top+r.bottom-innerHeight)<2&&
    body.scrollWidth<=body.clientWidth+1&&dialog.scrollWidth<=dialog.clientWidth+1&&dialog.scrollHeight<=dialog.clientHeight+1
  }))
  await shot(prefix+'-export')
  await page.keyboard.press('Escape')
  await el('exportDialog').waitFor({state:'hidden'})
  assert.equal(await el('finish').getAttribute('aria-pressed'),'true')
  await click(mobile?'exportBottom':'export')
  await click('editBuild')
  assert.equal(await el('build').getAttribute('aria-pressed'),'true')
  await click('export')
  await click('editShape')
  assert.equal(await el('shape').getAttribute('aria-pressed'),'true')
  await click('export')
  await capCheck(prefix,!mobile)
  const view=async()=>{
   if(await el('showAssembly').isDisabled())throw Error(await el('checks').textContent())
   await click('showAssembly')
   await page.locator('#assemblyStage canvas').waitFor({timeout:20000})
   assert.match(await el('assemblyStatus').textContent(),/Complete/)
   assert.equal(await el('assembly').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
  }
  await view()
  await shot(prefix+'-complete')
  assert.ok(await el('assemblyStep').evaluate(el=>el.clientWidth>125))
  await click('assemblyPrev')
  assert.match(await el('assemblyStatus').textContent(),/keys for T/)
  await shot(prefix+'-keys')
  await click('assemblyAll')
  await click('assemblyAll')
  assert.match(await el('assemblyStatus').textContent(),/Guide step 1/)
  await page.locator('#assemblyStage canvas').click()
  assert.match(await el('assemblySource').textContent(),/Board [0-9]+/)
  await el('assemblyStep').press('ArrowRight')
  assert.match(await el('assemblyStatus').textContent(),/beside T/)
  const source=await el('assemblySource').textContent()
  await circle(page.locator('#assemblyStage canvas'))
  assert.equal(await el('assemblySource').textContent(),source)
  await shot(prefix+'-placement')
  await click('assemblyNext')
  assert.match(await el('assemblyStatus').textContent(),/1 key for T/)
  assert.match(await el('assemblySource').textContent(),/^K\d+/)
  await el('assemblyStep').press('Home')
  await click('assemblyExplode')
  assert.match(await el('assemblyStatus').textContent(),/pieces/)
  assert.match(await el('assemblySource').textContent(),mobile?/mm high/:/in high/)
  assert.equal(await el('assemblyMarks').isVisible(),!mobile)
  if(!mobile){
   await page.locator('[data-pose="Top"]').click()
   const view=page.locator('#assemblyStage canvas')
   const marked=await view.screenshot()
   await click('assemblyMarks')
   assert.equal(await el('assemblyMarks').getAttribute('aria-pressed'),'false')
   // Identical screenshots would also pass the button check on a blank scene.
   assert.ok(!marked.equals(await view.screenshot()),'Wall marks must be visible from above')
   await click('assemblyMarks')
   await shot(prefix+'-wall-tops')
   await page.locator('[data-pose="Angle"]').click()
  }
  await shot(prefix+'-pieces')
  await click('assemblyNext')
  await page.locator('[data-pose="Base"]').click()
  await click('assemblyAll')
  await click('assemblyClose')
  await page.locator('#assemblyStage canvas').waitFor({state:'detached'})
  if(!mobile){
   assert.equal((await download('guide')).subarray(0,4).toString(),'%PDF')
   const files=unzipSync(await download('kit'))
   const paths=Object.keys(files)
   assert.ok(paths.some(name=>name.startsWith('00 - Start here')&&name.endsWith('.pdf')))
   const json=files[paths.find(name=>name.endsWith('.hex.json'))]
   const copy=JSON.parse(new TextDecoder().decode(json))
   assert.equal(copy.bevel_enabled,true)
   assert.ok(!('bevelPaused' in copy))
   await click('dismiss')
   await el('file').setInputFiles({name:'Saved.hex.json',mimeType:'application/json',buffer:Buffer.from(json)})
   await el('shapePanel').waitFor()
   await click('build')
   await el('sheetMode').selectOption('cnc')
   await el('cncProfile').selectOption('sd110')
   assert.match(await el('cncHint').textContent(),/12 × 13 × 3 in/)
   await el('cncProfile').selectOption('custom')
   await el('cncY').fill('12')
   await el('cncY').blur()
   await click('export')
   assert.match(await el('reviewMethod').textContent(),/12 × 12 × 3 in/)
   assert.ok(await el('kit').isEnabled())
   await click('dismiss')
   await el('cncProfile').selectOption('')
   await el('sheetMode').selectOption('saw')
   if(offline){
    await el('sheetMode').selectOption('cnc')
    await click('export')
    const machined=Object.keys(unzipSync(await download('kit')))
    for(const type of ['.step','.dxf'])assert.ok(machined.some(n=>n.startsWith('01 - CNC/Sheet')&&n.endsWith(type)))
    console.log('Standalone CNC STEP and DXF download passed')
    await click('dismiss')
   }
   for(const method of ['cnc','print']){
    await el('method').selectOption(method)
    assert.equal(await el('bevel_enabled').isChecked(),true)
    await click('export')
    await shot(prefix+'-export-'+method)
    assert.equal(await el('reviewSolid').isVisible(),method==='cnc')
    if(method==='print'){
     assert.match(await el('machine').locator('option:checked').textContent(),/ in$/)
     await el('machine').selectOption('256,256,256')
     await el('bedTitle').click()
     assert.ok(await el('r-bed_x').isVisible())
     await click('bedTitle')
    }
    await view()
    await click('assemblyPrev')
    assert.equal(await el('assemblyExplode').isVisible(),false)
    await page.keyboard.press('Escape')
    await page.locator('#assemblyStage canvas').waitFor({state:'detached'})
    assert.ok(await el('exportDialog').isVisible())
    if(method==='cnc')await click('dismiss')
   }
   const plates=Object.keys(unzipSync(await download('kit')))
   assert.ok(plates.some(n=>n.startsWith('01 - Print plates/')&&n.endsWith('.stl')))
   assert.ok(plates.every(n=>!n.startsWith('99 - Reference')))
   const testFit=Object.keys(unzipSync(await download('testFit')))
   assert.ok(testFit.some(n=>n.endsWith('joint-test.stl')))
   await click('dismiss')
   const batch={...fixture,name:'Treads',tiles:Array.from({length:17},(_,q)=>({q,r:0})),minimum:50.8,maximum:101.6,pattern:'Staircase',levels:17,step:0,increment:undefined}
   await el('file').setInputFiles({name:'Treads.hex.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(batch))})
   await page.waitForFunction(()=>document.querySelector('#name').value==='Treads')
   await click('export')
   assert.match(await el('heightChange').textContent(),/17 heights → 9 with 1\/4 in/)
   await shot(prefix+'-heights')
   await click('tryHeight')
   assert.equal(await el('increment').inputValue(),'1/4')
   await click('undo')
   await click('export')
   assert.equal(await el('heightSaving').textContent(),'8 fewer wall heights')
   await click('dismiss')
   await el('file').setInputFiles({name:'Separate.hex.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({...fixture,name:'Separate',tiles:[{q:0,r:0},{q:4,r:3}]}))})
   await page.waitForFunction(()=>document.querySelector('#name').value==='Separate')
   await click('export')
   assert.ok(await el('kit').isDisabled())
   assert.ok(await el('showAssembly').isDisabled())
   await click('fix')
   assert.ok(await el('grid').isVisible())
  }else await click('dismiss')
  await click('new')
  const canvas=el('grid')
  const tap=async target=>mobile?target.tap():target.click()
  const tool=async name=>{
   if(mobile)await tap(el('toolMenu'))
   await tap(page.locator('[data-tool="'+name+'"]'))
  }
  await tap(canvas)
  assert.match(await el('counts').textContent(),/^1 tile/)
  await tool('Select')
  await tap(canvas)
  assert.ok(await el('individual').isVisible())
  await tool('Erase')
  await tap(canvas)
  assert.match(await el('counts').textContent(),/^0 tile/)
  if(!mobile){
   await click('undo')
   assert.match(await el('counts').textContent(),/^1 tile/)
  }
  await context.close()
  console.log(prefix+' browser checks passed')
 }
 await check(false)
 await check(true)
 assert.deepEqual(errors,[])
} catch(e){
 if(page&&!page.isClosed()){
  console.error(await page.locator('#checks').textContent({timeout:500}).catch(()=>''))
  if(out)await page.screenshot({path:resolve(out,'failure.png')})
 }
 throw e
}finally{
 await browser?.close()
 server.close()
}
