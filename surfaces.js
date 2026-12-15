// Studio-only surface treatments. Positions are in mm; attenuate detail
// below pixel resolution so layers don't strobe during a zoom or orbit.
export const surfaces=[
 ['Matte','A fine powder finish with a soft edge highlight.'],
 ['Smooth PEI','A satin plate face with fine first-layer tracks and 0.2 mm wall layers.'],
 ['Textured PEI','A pebbled plate imprint with the same 0.2 mm wall layers.'],
 ['Polished stone','Folded mineral bands, pale veins and a polished surface.'],
 ['Brushed metal','Directional grain with a broad band of reflected light.'],
 ['Chrome','A tinted mirror reflecting the studio windows and horizon.']
]
// Fixed-size material chips. Sample once without a second WebGL renderer.
export function finishSample(i){
 const el=document.createElement('canvas')
 el.width=200;el.height=72;el.setAttribute('aria-hidden','true')
 const ctx=el.getContext('2d'),img=ctx.createImageData(el.width,el.height)
 const rand=(x,y)=>{const v=Math.sin(x*34.13+y*71.75)*3849.17;return v-Math.floor(v)-.5}
 for(let y=0;y<72;y++)for(let x=0;x<200;x++){
  const t=(x+y*.6)/240,shine=Math.exp(-(((t-.37)*5)**2)),noise=rand(x,y)
  let rgb=[190,115,82],v=.7+.35*shine+.04*noise
  if(i===1)v+=.32*shine**4+.06*Math.sin((x+y)*1.75)
  if(i===2)v+=.33*noise+.41*rand(x>>2,y>>2)
  if(i===3){
   const fold=x*.032+y*.056+Math.sin(x*.063+.3*Math.cos(y*.17))+.18*Math.sin(y*.31)+noise*.13
   const band=Math.abs(Math.sin(fold))
   rgb=[103,111,110];v=.57+shine*.44+.35*band+Math.exp(-band*16)*1.6+.09*noise
  }
  if(i===4){rgb=[190,179,163];v=.47+.84*shine+.20*rand(x>>5,y)+.08*noise}
  if(i===5){
   const u=t+.045*Math.sin(y*.073)
   rgb=[201,218,228];v=u<.22?.35+2*u:u<.32?1.2:u<.35?.47:u<.45?1.12:u<.63?.10+(u-.45)*.97:u<.69?.77:1.09-.67*u
  }
  img.data.set([...rgb.map(c=>v*c),255],(x+y*200)*4)
 }
 ctx.putImageData(img,0,0)
 return el
}
export function surfaceShader(shader,mode,height){
 shader.uniforms.surfaceMode=mode
 shader.uniforms.roomCenter=mode.center
 shader.uniforms.roomRadius=mode.radius
 shader.uniforms.faceZ={value:height}
 shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfinishPoint=(modelMatrix*vec4(position,1.)).xyz;')
 shader.fragmentShader=`
  varying vec3 finishPoint;
  uniform int surfaceMode;
  uniform vec3 roomCenter;
  uniform float roomRadius;
  uniform float faceZ;
  float hashStone(vec3 p){
   p=fract(p*.1031);
   p+=dot(p,p.yzx+33.33);
   return fract((p.x+p.y)*p.z);
  }
  float mineral(vec3 p){
   vec3 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(mix(hashStone(i),hashStone(i+vec3(1,0,0)),f.x),
     mix(hashStone(i+vec3(0,1,0)),hashStone(i+vec3(1,1,0)),f.x),f.y),
     mix(mix(hashStone(i+vec3(0,0,1)),hashStone(i+vec3(1,0,1)),f.x),
     mix(hashStone(i+vec3(0,1,1)),hashStone(i+1.),f.x),f.y),f.z);
  }
  float softBand(float x,float width,float blur){
   return 1.-smoothstep(width,width+blur,abs(x));
  }
  // Two banks of studio windows, a dark horizon and a warm floor.
  vec3 room(vec3 r,float blur){
   float az=atan(r.y,r.x+.000001);
   float ceiling=smoothstep(-.12-blur,.2+blur,r.z);
   vec3 env=mix(vec3(.25,.19,.16),vec3(.58,.69,.84),ceiling);
   env*=1.-.88*softBand(r.z+.04,.085,blur+.06);
   float window=softBand(az+1.17,.63,blur)*softBand(r.z-.39,.36,blur);
   float mullion=softBand(az+1.32,.025,blur*.68);
   float warm=softBand(az-1.33,.23,blur)*softBand(r.z-.14,.53,blur);
   float lid=softBand(r.y-.16,.28,blur)*smoothstep(.70,.92,r.z);
   return env+(window*(1.-.86*mullion)+lid)*vec3(1.62,1.64,1.70)+warm*vec3(1.9,1.35,.94);
  }
  float veinLine(float v,float thickness,float aa){
   return softBand(v,thickness,aa+.004)*thickness/(thickness+aa*.52);
  }
 `+shader.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 ray=inverseTransformDirection(reflect(vec3(0.,0.,-1.),normal),viewMatrix);
  vec3 mm=localPoint;
  float px=max(.0001,max(length(dFdx(mm)),length(dFdy(mm))));
  float fres=pow(1.-clamp(normal.z,0.,1.),3.);
  // Project the reflected ray onto a studio dome centered on the whole assembly.
  vec3 eye=(finishPoint-roomCenter)/roomRadius;
  float offset=dot(eye,ray);
  vec3 probe=normalize(eye+ray*(sqrt(1.96-dot(eye,eye)+offset*offset)-offset));
  float mask=clamp(vColor.r,0.,1.);
  vec3 base=outgoingLight;
  vec3 tint=max(diffuseColor.rgb,vec3(.0001));
  float broad=softBand(dot(probe,normalize(vec3(.54,-.75,.39)))-.5,.07,.35);
  float speck=(mineral(mm*2.45)-.5)*(1.-smoothstep(.14,.85,px));
  if(surfaceMode==0){
   outgoingLight=base*(.965+.12*speck)+(.012+.095*fres+.015*broad)*mask*sqrt(tint);
  }else if(surfaceMode<=2){
   float z=(faceZ-mm.z)*5.;
   float visible=1.-smoothstep(.18,.60,fwidth(z));
   float seam=pow(.5+.5*cos(6.283185*z),4.);
   float layer=(.105-.40*seam+.12*sin(6.283185*z))*visible;
   float path=dot(mm.xy,vec2(.7071,.7071))/.42;
   float tracks=cos(6.283185*path)*(1.-smoothstep(.25,.7,fwidth(path)));
   bool bed=worldN.z>.999 && abs(mm.z-faceZ)<.01;
   if(bed&&surfaceMode==1){
    vec3 refl=room(probe,.23);
    outgoingLight=base*(.89+.04*tracks)+mask*(.064+.05*fres+.014*tracks)*refl;
   }else if(bed){
    float bumps=(mineral(vec3(mm.xy*1.45,1.))-.5)*(1.-smoothstep(.4,1.75,px));
    float pits=smoothstep(.12,.33,-bumps-.36*speck);
    float glint=smoothstep(.14,.36,bumps+.5*speck+.05*broad);
    outgoingLight=base*(.94+.41*bumps+.29*speck-.28*pits)+mask*(.014+.048*broad+.21*glint);
   }else{
    float wallGrain=(mineral(vec3(mm.z*1.5,1.,2.))-.5)*(1.-smoothstep(.5,1.7,px));
    outgoingLight=base*(1.+(layer+.079*wallGrain)*(1.-abs(worldN.z)))+mask*(.012+.025*broad+.064*fres);
   }
  }else if(surfaceMode==3){
   // A separate cut through a continuous stone field for each tile.
   vec3 p=(finishPoint+vec3(0.,0.,faceZ*.46))*.032;
   p=vec3(.74*p.x+.66*p.y,.74*p.y-.66*p.x,p.z);
   vec3 warp=vec3(mineral(p*.86),mineral(p*.96+17.),mineral(p*.7+31.));
   vec3 q=p*vec3(.61,1.46,.87)+1.9*warp;
   float body=mineral(q)+.43*mineral(q*2.4)+.17*mineral(q*5.5)+.07*mineral(q*12.);
   float ribbon=body-.84+.23*(warp.x-.5);
   float aa=clamp(fwidth(ribbon)*.55,.001,.15);
   float vein=veinLine(ribbon,.013,aa);
   float hair=veinLine(ribbon+.13*(mineral(q*3.6)-.15),.008,aa);
   float seam=veinLine(body-.65,.017,aa);
   float halo=softBand(ribbon,.018,.13);
   vec3 stone=base*(.68+.42*body+.13*speck-.47*seam-.25*halo);
   stone=mix(stone,vec3(.92,.84,.69)*(.63+.34*body)*mask,clamp(.68*vein+.51*hair+.05*halo,0.,1.));
   outgoingLight=stone+room(probe,.095)*(.045+.19*fres)*mask;
  }else{
   bool brushed=surfaceMode==4;
   vec3 tangent=abs(worldN.z)>.75?vec3(1.,0.,0.):normalize(cross(worldN,vec3(0.,0.,1.)));
   vec3 across=cross(tangent,worldN);
   float along=dot(mm,tangent),v=dot(mm,across);
   float fine=(mineral(vec3(along*.04,v*5.,.2))-.5)*(1.-smoothstep(.14,.6,px));
   float coarse=(mineral(vec3(along*.022,v*1.14,1.7))-.5)*(1.-smoothstep(.5,2.,px));
   float streak=fine+coarse*.61;
   vec3 env=room(probe,brushed?.41:.027);
   // A pair of softboxes and a dark flag. Widths are angular, with no
   // repeated pattern on large layouts or seams at the back of the room.
   float edge=dot(probe,normalize(vec3(.82,.32,.32)));
   float roll=edge-.03*sin(probe.z*6.);
   float strip=softBand(roll+.20,.075,brushed?.32:.029);
   float frame=softBand(roll+.015,.026,brushed?.16:.012);
   float flag=softBand(roll-.21,.10,brushed?.23:.042);
   if(brushed){
    float sheen=softBand(dot(probe,tangent)+.12*streak,.055,.54);
    outgoingLight=base*.31+mix(tint,sqrt(tint),.32)*(.13+.33*env+.46*sheen+.34*strip-.17*flag)*(.94+.52*streak)
      +mask*(.039*env+.09*sheen+.068*streak);
   }else{
    vec3 reflection=mix(tint,sqrt(tint),.53)*.66+.23*mask;
    env=env*(.30+.50*smoothstep(-.72,.62,probe.y))+.045+vec3(1.1,1.21,1.34)*strip;
    env+=vec3(.93,.84,.76)*softBand(roll+.6,.025,.15);
    env*=1.-.88*max(flag,frame);
    outgoingLight=.055*base+env*mix(reflection,vec3(.98)*mask,.65*fres);
   }
  }
  float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
  if(peak>.78)outgoingLight*=(.78+.21*(1.-exp(-4.76*(peak-.78))))/peak;
  // Recessed ID floors keep their contrast under every finish.
  if(worldN.z<-.99 && (vColor.r<.05||vColor.r>1.6))outgoingLight=base;
  #include <opaque_fragment>`)
}
