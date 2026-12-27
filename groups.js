// Regular panel blanks share one bench setup. Keep Voronoi vertex coordinates intact.
export function cutFrame(t){
 const [[x,y],[u,v]]=t.points
 const a=t.joints?0:-Math.atan2(v-y,u-x)
 const c=Math.cos(a),s=Math.sin(a)
 return {c,s,degrees:+(a*180/Math.PI).toFixed(6),rotate:([x,y,...rest])=>[c*x-s*y,s*x+c*y,...rest]}
}

// Match indexed corners by rotation about the tile origin. Keeping corner
// order makes S01 on the diagram correspond to S01 on every sheet blank.
export function panelFamilies(parts){
 const families=[]
 for(const t of parts){
  let match
  if(!t.joints)for(const family of families){
   const a=family[0].tile
   if(a.joints||a.n!==t.n||Math.abs(a.flat-t.flat)>1e-6)continue
   const [x0,y0]=a.points[0],[x1,y1]=t.points[0]
   const angle=Math.atan2(y1,x1)-Math.atan2(y0,x0)
   const c=Math.cos(angle),s=Math.sin(angle)
   if(!a.points.every(([x,y],i)=>Math.hypot(c*x-s*y-t.points[i][0],s*x+c*y-t.points[i][1])<1e-6))continue
   match=family
   family.push({tile:t,turn:Math.round(Math.atan2(s,c)*180/Math.PI*1e6)/1e6})
   break
  }
  if(!match)families.push([{tile:t,turn:0}])
 }
 return families
}

// All members share one design's bevel and shell settings. Compare in-plane
// rotations only. Reflections would move the finished face to the wrong side.
export function bodyGroups(parts){
 const groups=[],buckets=new Map()
 for(const t of parts){
  // Peak height alone does not describe a sculpted surface.
  if(t.face){groups.push({part:t,copies:[{id:t.i+1,angle:0}]});continue}
  // Most image heights or irregular outlines are unique. Index their
  // exact dimensions once and reserve the rotation search for candidates.
  const key=[t.n,t.h,t.flat,t.sides.length,t.tabs?.length,t.jointDepth,t.widePad,t.resolvedKey,
   !!t.seamDepths,t.joints&&JSON.stringify([t.points,t.joints,t.tabs,t.seamDepths])].join('/')
  if(!buckets.has(key))buckets.set(key,[])
  const candidates=buckets.get(key)
  let found=false
  for(const {part:a,copies} of candidates){
   // The bucket already matches the local polygon and offset pockets.
   if(t.joints){
    copies.push({id:t.i+1,angle:0})
    found=true
    break
   }
   // Integrated joints need the same tab/socket handedness after rotation.
   let best=Infinity
   for(let k=0;k<t.n;k++){
    if(!a.sides.every(i=>t.sides.includes((i+k)%t.n)))continue
    if(a.tabs&&!a.tabs.every(i=>t.tabs.includes((i+k)%t.n)))continue
    if(a.seamDepths&&!a.sides.every((i,j)=>a.seamDepths[j]===t.seamDepths[t.sides.indexOf((i+k)%t.n)]))continue
    const angle=((t.start-a.start+360*k/t.n)%360+360)%360
    const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad)
    if(!a.points.every(([x,y],i)=>{
     const [u,v]=t.points[(i+k)%t.n]
     return Math.hypot(c*x-s*y-u,s*x+c*y-v)<1e-6
    }))continue
    const signed=angle>180?angle-360:angle
    if(Math.abs(signed)<Math.abs(best))best=signed
   }
   if(!Number.isFinite(best))continue
   copies.push({id:t.i+1,angle:Math.round(best*1e6)/1e6})
   found=true
   break
  }
  if(!found){
   const group={part:t,copies:[{id:t.i+1,angle:0}]}
   groups.push(group)
   candidates.push(group)
  }
 }
 return groups
}
