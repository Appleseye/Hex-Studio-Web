import {families} from './periodic.js'
import {gallery} from './gallery.js'
import {resolve,validate,restoreDesign} from './model.js'
import {shopLayout} from './keyRuns.js'
import {guidePages} from './guide.js'
import {sheetPlan,sheetFiles} from './sheets.js'
import assert from 'node:assert/strict'
import './cnc-planning.test.js'

const layouts=[undefined,'square','triangle','mixed','strip','weave',...Object.keys(families),'voronoi']
let count=0
for(const shape of layouts){
 const sample={...gallery(shape)[0],...(shape==='voronoi'?{seed:1,irregularity:45}:{}),method:'panel',width:shape==='voronoi'?320:130,minimum:64,maximum:120,thickness:6.35,lid:'miter',join:'flat',plate:false}
 assert.equal(restoreDesign(sample).stockForm,'board')
 for(const value of [0,-1,Infinity,'7'])assert.throws(()=>validate({...sample,boardWidth:value}))
 for(const sheetMode of ['saw','cnc'])for(const grain of ['horizontal','vertical','mixed'])for(const thickness of [6.35,9.525]){
  const design=validate({...sample,sheetMode,grain,thickness,stockForm:'board',boardWidth:550,boardLength:810,kerf:3.175,bit:6.35})
  const data=resolve(design),plan=sheetPlan(design,data)
  assert.equal(plan.oversize.length,0,shape+' '+plan.neededWidth)
  const all=new Set()
  for(const b of plan.bins){
   assert(b.lumber&&b.boardW===810&&b.boardH===550)
   for(const [i,p] of b.items.entries()){
    assert(!all.has(p.id));all.add(p.id)
    const m=plan.margin-1e-5
    assert(p.x>=m&&p.y>=m&&p.x+p.w+m<=810&&p.y+p.h+m<=550)
    const gap=plan.gap-1e-5
    for(const a of b.items.slice(0,i))assert(a.x+a.w+gap<=p.x||p.x+p.w+gap<=a.x||a.y+a.h+gap<=p.y||p.y+p.h+gap<=a.y)
   }
  }
  assert.equal(plan.cutBlanks.length,all.size)
  const shop=shopLayout(plan),ids=[]
  if(plan.cnc){
   assert.equal(shop,plan)
   assert.equal(plan.machining.edges.length,4*data.parts.reduce((n,t)=>n+t.n,0))
   for(const e of plan.machining.edges){
    assert(all.has(e.id)&&e.side==='B'&&e.angle>0&&e.angle<90)
    assert(Math.abs(e.run-e.depth*Math.tan(e.angle*Math.PI/180))<1e-6)
   }
   assert.equal(plan.machining.variable,shape==='voronoi')
  }
  for(const bin of shop.bins)for(const p of bin.items){
   if(!p.run){ids.push(p.id);continue}
   const r=p.run
   const size=r.vertical?p.h:p.w
   assert(!plan.cnc&&r.blanks.length>0)
   assert(size+1e-6>=r.blanks.length*r.repeat+(r.blanks.length-1)*plan.gap)
   for(const [q,b] of r.blanks.entries()){
    ids.push(b.id)
    const offset=q*(r.repeat+plan.gap)
    assert(Math.abs((r.vertical?b.dy:b.dx)-offset)<1e-5)
    for(const [x,y] of b.outline.concat(b.marks)){
     assert(x>=-1e-5&&y>=-1e-5&&x<=p.w+1e-5&&y<=p.h+1e-5)
     assert((r.vertical?y:x)>=offset-1e-5&&(r.vertical?y:x)<=offset+r.repeat+1e-5)
    }
   }
  }
  assert.deepEqual(ids.sort(),[...all].sort())
  if(grain==='vertical'&&thickness===6.35)for(const inch of [false,true]){
   const pages=guidePages({...design,inch,includeAids:true},data,plan)
   for(const page of pages)assert(!/NaN|Infinity|undefined/.test(page.svg),shape+' '+page.title)
   assert.equal(pages.filter(p=>p.title.startsWith('Workholding')).length,3)
   assert(pages.filter(p=>p.title.startsWith('Layout')).every(p=>/>PACK<|>Pack</.test(p.svg)))
   assert.equal(pages.filter(p=>p.title.startsWith('Top miter')).length,1)
   for(const p of pages.filter(p=>p.title.includes('Tall corner'))){
    assert(p.svg.includes('G1 + G2')&&p.svg.includes('from the bench'))
   }
   if(shape==='voronoi')assert(!pages.some(p=>p.title.includes('Tall corner')))
  }
  for(const dim of ['boardWidth','boardLength']){
   const min=dim==='boardWidth'?plan.neededWidth:plan.neededLength
   assert(sheetPlan({...design,[dim]:min-.1},data).oversize.length)
   assert.equal(sheetPlan({...design,[dim]:min},data).oversize.length,0)
  }
  assert(!sheetPlan({...design,stockForm:'sheet'},data).limits.lumber)
  if(sheetMode==='saw')for(const inch of [true,false])assert(!JSON.stringify(sheetFiles(plan,inch)).includes('NaN'))
  count++
 }
}
console.log(count+' stock plans passed across '+layouts.length+' layouts')

// Multi-board saw work. A repeated map is per board, a wall table is
// for the whole job, and the seam IDs partition the underside assembly.
{
 const d=validate({...gallery()[0],name:'Batch check',method:'panel',pattern:'Spiral',
  width:82.55*Math.sqrt(3),minimum:76.2,maximum:127,step:0,increment:6.35,wavelength:310,phase:40,
  tiles:JSON.parse(readFileSync(new URL('./site/Vortex.hex.json',import.meta.url))).tiles,
  join:'flat',lid:'miter',plate:false,thickness:19.05,capStock:'wall',kerf:3.175,
  stockForm:'board',boardWidth:184.15,boardLength:1828.8})
 const data=resolve(d),plan=sheetPlan(d,data),shop=shopLayout(plan)
 for(const inch of [false,true]){
  const pages=guidePages({...d,inch,includeAids:true},data,plan)
  assert.equal(pages[0].title,'Build guide')
  assert(pages[0].svg.includes('36 tiles')&&pages[0].svg.includes('84 keys'))
  assert(pages.length<40)
  const maps=pages.filter(p=>p.title.includes('Blank sizes and marks'))
  assert(maps.length<shop.bins.length)
  const covered=new Set()
  for(const page of maps){
   const nums=page.title.match(/\d+/g).map(Number)
   for(const n of nums){
    assert(!covered.has(n));covered.add(n)
    const bin=shop.bins[n-1]
    const strips=sawMarks(bin)
    const labels=[...page.svg.matchAll(/<g data-strip="(\d+)" data-mark="([^"]+)">([\s\S]*?)<\/g>/g)]
    assert.equal(labels.length,strips.length)
    for(const [i,r] of strips.entries()){
     const [,id,mark,art]=labels[i],tick=inch?25.4/32:.1,v=Math.floor(r.end/tick+1e-7)*tick
     assert.equal(+id,r.id)
     const expected=Math.abs(r.end-bin.boardW)<1e-5?'End':(Math.abs(v-r.end)>.00001?'~':'')+(inch?inches(v):+v.toFixed(1))
     assert.equal(mark,expected)
     const printed=[...art.matchAll(/<text [^>]*>([^<]+)<\/text>/g)].map(m=>m[1])
     assert.equal(printed.join(''),expected.replace(/[ /]/g,''))
    }
    const marks=strips.flatMap(r=>r.cuts.map(c=>c.end))
    for(const mark of marks){
     const tick=inch?25.4/32:.1,v=Math.floor(mark/tick+1e-7)*tick
     assert(page.svg.includes(String(inch?inches(v):+v.toFixed(1))),n+' missing mark '+mark)
    }
   }
  }
  assert.equal(covered.size,shop.bins.length)
  const walls=pages.filter(p=>p.title.startsWith('Wall panels'))
  assert.equal(walls.length,2)
  for(const [i,g] of patternsFor(d,data,inch).entries())if(g.setup.length){
   const tag='>P'+String(i+1).padStart(3,'0')+'<'
   const row=walls.map(p=>p.svg).join('').split(tag)
   assert.equal(row.length,2)
   assert.equal(+row[1].match(/<text [^>]*>([^<]*)<\/text>/g)[1].split('>')[1].split('<')[0],g.ids.length)
  }
  const keys=pages.filter(p=>p.title.startsWith('Layout')).flatMap(p=>p.svg.match(/\bK\d+\b/g)||[])
  assert.deepEqual(keys.sort(),data.edges.map((_,i)=>'K'+(i+1)).sort())
 }
}
import {readFileSync} from 'node:fs'
import {sawMarks} from './sheets.js'
import {inches} from './units.js'
import {patternsFor} from './templates.js'
