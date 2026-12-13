const fmt=n=>Number(n.toFixed(2))
const text=(x,y,s,size=12,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${s}</text>`
const path=(d,color='#233648',w=1.4)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`
const span=a=>[Math.min(...a),Math.max(...a)]
const lines=edges=>edges.map(([a,b])=>'M'+a+'L'+b).join('')

// Cancel interior triangle edges on each horizontal face. Coordinates
// remain in assembled model space, with Z up and the underside at Z=0.
export function views({vertProperties:p,triVerts:idx,numProp}){
 const v=Array.from({length:p.length/numProp},(_,i)=>Array.from(p.slice(i*numProp,i*numProp+3)))
 const bounds=[0,1,2].map(k=>span(v.map(a=>a[k])))
 const zMax=bounds[2][1],section=[],planes=new Map()
 const cut=(bounds[1][0]+bounds[1][1])/2
 for(let i=0;i<idx.length;i+=3){
  const ids=idx.slice(i,i+3),pts=Array.from(ids,j=>v[j]),hits=[]
  const flat=pts.every(a=>a[2]===pts[0][2])
  for(let j=0;j<3;j++){
   const k=(j+1)%3,a=pts[j],b=pts[k]
   if(flat){
    const id=Math.min(ids[j],ids[k])+':'+Math.max(ids[j],ids[k])
    if(!planes.delete(id))planes.set(id,[a,b])
   }
   if((a[1]>cut)!==(b[1]>cut)){
    const r=(cut-a[1])/(b[1]-a[1])
    hits.push([a[0]+r*(b[0]-a[0]),a[2]+r*(b[2]-a[2])])
   }
  }
  if(hits.length===2&&hits.some(([x,z])=>x!==hits[0][0]||z!==hits[0][1]))section.push(hits)
 }
 const top=[],base=[],inside=[]
 for(const edge of planes.values()){
  const z=edge[0][2]
  ;(z===zMax?top:z===0?base:inside).push(edge.map(a=>a.slice(0,2)))
 }
 const vertices=section.flat()
 const sectionBounds=[0,1].map(k=>span(vertices.map(p=>p[k])))
 return {bounds,section,sectionBounds,top,base,inside,cut}
}

function dimension(a,b,y,label){
 const m=(a+b)/2
 return path(`M${a} ${y-6}v12m0 -6H${b}m0 -6v12M${a-3} ${y+3}l6 -6M${b-3} ${y+3}l6 -6`,'#a54328',1)+text(m,y-6,fmt(label),13,'middle')
}
function panel(title,x,y,bounds,layers,section=false){
 const [[l,r],[b,t]]=bounds,w=r-l,h=t-b
 const scale=Math.min(294/w,(section?126:214)/h),a=w*scale/2,c=h*scale/2
 const project=([u,v])=>[fmt((u-(r+l)/2)*scale),fmt(((b+t)/2-v)*scale)]
 const points=layers.flatMap(([edges])=>edges.flat().map(project))
 const guides=[]
 for(const x of [-a,a]){
  const bottom=Math.max(...points.filter(p=>Math.abs(p[0]-x)<.02).map(p=>p[1]),-c)
  guides.push([[x,bottom+3],[x,c+24]])
 }
 for(const y of [-c,c]){
  const right=Math.max(...points.filter(p=>Math.abs(p[1]-y)<.02).map(p=>p[0]),-a)
  guides.push([[right+3,y],[a+24,y]])
 }
 return text(x-188,y-(section?110:157),title,13)+`<g transform="translate(${x} ${y})">`+
 layers.map(([edges,color,width])=>path(lines(edges.map(pair=>pair.map(project))),color,width)).join('')+
 path(lines(guides),'#ac482d',.65)+dimension(-a,a,c+25,w)+`<g transform="rotate(-90)">`+dimension(-c,c,a+25,h)+'</g></g>'
}

function profileDXF(outer,{top,base}){
 const data=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES']
 data.push(0,'LWPOLYLINE',100,'AcDbEntity',8,'STOCK',100,'AcDbPolyline',90,outer.length,70,1)
 for(const [x,y] of outer)data.push(10,x,20,y)
 for(const [layer,edges] of [['FACE',top],['BASE',base]]){
  for(const [[x,y],[u,v]] of edges)data.push(0,'LINE',100,'AcDbEntity',8,layer,100,'AcDbLine',10,x,20,y,11,u,21,v)
 }
 return [...data,0,'ENDSEC',0,'EOF',''].join('\r\n')
}

export function drawing(name,mesh,outer,qty,d,t){
 const data=views(mesh),{bounds,top,base,inside,section}=data
 const ring=outer.map((a,i)=>[a,outer[(i+1)%outer.length]])
 const ink='#233648',red='#ac482d',grey='#8a9ca8'
 const mirror=edges=>edges.map(pair=>pair.map(([x,y])=>[x,-y]))
 const back=[bounds[0],[-bounds[1][1],-bounds[1][0]]]
 const size=bounds.map(([a,b])=>fmt(b-a)).join(' x ')
 const notes=t?[
  'Envelope   '+size+' mm',
  'Face thickness   2.40 mm before marking',
  'Bevel   '+(d.bevel_enabled&&d.bevel_width?fmt(d.bevel_width)+' nominal x '+fmt(d.bevel_height)+' high':'none'),
  'Key seats   '+(t.joints||t.sides).length+'   /   6.20 deep   /   0.10 offset',
  'Number recess   '+(d.numbers?'0.60 deep':'none')
 ]:['Envelope   '+size+' mm','Straight extrusion   '+fmt(bounds[2][1])+' thick','Waist   '+fmt(2*Math.abs(outer.find(([x],i)=>x<0&&outer[(i+1)%outer.length][0]>0)[1]))+' wide','Plan fillets   R1.80 nominal','Check fit before making the batch']
 let detail=''
 if(t&&d.bevel_enabled&&d.bevel_width){
  const scale=Math.min(64/d.bevel_width,58/d.bevel_height)
  const x=867-d.bevel_width*scale,y=545+d.bevel_height*scale
  detail=text(782,482,'BEVEL / ENLARGED',13)+
   path('M766 545H'+x+'L867 '+y+'V633',ink,1.6)+
   path('M'+x+' 542V514M867 '+(y-3)+'V514M870 545H911M870 '+y+'H911',red,.7)+
   dimension(x,867,520,d.bevel_width)+
   '<g transform="translate(908 0) rotate(-90)">'+dimension(-y,-545,0,d.bevel_height)+'</g>'
  notes.splice(1,4,'Face   2.40 before recess','Recess   '+(d.numbers?'0.60 deep':'none'),'Key seats   '+(t.joints||t.sides).length,'Pocket depth   6.20','Fit offset   0.10')
 }
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1000 707" font-family="monospace" fill="${ink}">
 <rect width="1000" height="707" fill="white"/><rect x="20" y="20" width="960" height="667" stroke="${ink}" fill="none"/>
 <rect x="20" y="20" width="9" height="51" fill="${red}"/>
 ${text(43,53,'HEX STUDIO   /   '+name.toUpperCase(),21)}
 ${text(958,51,'QTY '+qty+'    /    MM    /    DO NOT SCALE',14,'end')}
 ${path('M20 71H980M20 423H980M20 652H980M500 71V652',grey,1)}
 ${panel('01   FACE   /   RED LINE MARKS CUT A-A',254,254,bounds,[[ring,ink,1],[top,detail?'#007e86':ink,detail?.65:1.5],[[data.sectionBounds[0].map(x=>[x,data.cut])],red,.95]])}
 ${panel('02   UNDERSIDE   /   FLIPPED ABOUT X',730,254,back,[[mirror(inside),grey,1],[mirror(base),ink,1.6]])}
 ${panel('03   SECTION A-A   /   WIDTH AT CUT',254,553,data.sectionBounds,[[section,ink,1.6]],true)}
 ${text(539,447,'04   PART DATA',13)}
 ${detail}
 ${notes.map((s,i)=>text(532,483+i*29,s,14)).join('')}
 ${text(39,674,'REFERENCE ONLY    /    Verify tolerances, tool access and internal corner radii before machining.',13)}
 </svg>`
 return {svg,dxf:profileDXF(outer,data)}
}
