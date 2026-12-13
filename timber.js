import * as T from 'three'
import {woods,stains,sheens,lighting} from './wood.js'

// Pore contrast, ray figure, growth-ring curvature and satin roughness.
const character={
 Maple:[.16,.10,.48,.43],Birch:[.22,.08,.88,.49],
 Oak:[1,.95,.70,.55],Cherry:[.30,.16,1.22,.44],
 Walnut:[.58,.20,1.02,.48],Ash:[.94,.22,1.12,.52]
}
const functions=`
varying vec2 grainUV;
uniform vec2 growth;
uniform vec4 species;
uniform vec3 pigment;
uniform vec3 lampTint;
uniform vec4 finishParams;
float timberHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float timberNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(timberHash(i),timberHash(i+vec2(1,0)),f.x),
            mix(timberHash(i+vec2(0,1)),timberHash(i+1.),f.x),f.y)*2.-1.;
}
`
const shading=`
#include <color_fragment>
vec2 vWood=grainUV;
float figure=timberNoise(vWood/vec2(138.,44.));
float sweep=timberNoise(vWood/vec2(86.,80.));
float longitudinal=vWood.x;
float transverse=vWood.y+6.*sweep+1.8*figure+.32*timberNoise(vWood/vec2(22.,8.));
// A shallow cut through a tapering log exposes nested arches.
float logAxis=transverse+12.*timberNoise(vec2(longitudinal/195.,41.));
float leaf=floor((logAxis+97.)/194.);
float depth=68.+species.z*(22.*timberNoise(vec2(longitudinal/145.,41.+leaf)) + 9.*sin(longitudinal*.011+leaf*11.));
float localAxis=mod(logAxis+97.,194.)-97.;
float radial=length(vec2(localAxis,depth));
float curl=1.-smoothstep(42.,96.,abs(localAxis));
float cut=radial+species.z*figure*1.7;
float thread=transverse+.38*timberNoise(vec2(longitudinal*.034,transverse*.11));
float streak=timberNoise(vec2(longitudinal*.024,thread*1.09));
float fleck=timberNoise(vec2(longitudinal*.14,thread*2.23));
float vesselMask=1.-smoothstep(.42,1.9,fwidth(transverse));
float flake=timberNoise(vec2(longitudinal*.034,transverse*.32));
float strand=timberNoise(vec2(longitudinal*.091,transverse*2.5));
float ring=(cut+1.12*timberNoise(vec2(cut*.072,11.))+.35*flake+.12*streak)/(growth.y*.66);
float footprint=fwidth(ring);
float resolved=1.-smoothstep(.18,.8,footprint);
float phase=fract(ring);
float latewood=smoothstep(.35,.96,phase)*(1.-smoothstep(.94,1.,phase));
float boundary=1.-smoothstep(.015,.10,abs(phase-.88));
float straightPhase=fract((transverse+.25*flake+.12*streak)/(growth.y*.68));
float narrow=1.-smoothstep(.01,.19,abs(straightPhase-.77));
boundary=mix(narrow,boundary,curl)*resolved;
latewood=mix(.18+.42*narrow,latewood,curl);
float fine=1.-smoothstep(.12,.65,fwidth(transverse));
float fibers=timberNoise(vec2(longitudinal*.22,transverse*6.2));
float pore=smoothstep(.25,.94,-.76*strand-.47*fibers)*fine;
float rays=smoothstep(.54,.93,timberNoise(vec2(longitudinal*.85,transverse*.18)))*species.y;
float vessel=species.x*(pore*(.45+1.75*boundary)+vesselMask*smoothstep(.26,.88,.68*streak+.42*fleck)*(.5+.62*boundary));
float colorBand=timberNoise(vec2(longitudinal/62.,mix(transverse,cut,curl)*.21));
float ribbons=timberNoise(vec2(longitudinal*.016,thread*.38));
float grainLight=.31*figure+.21*colorBand+.14*ribbons+.18*flake+.18*strand*fine+vesselMask*(.13*fleck-.19*streak);
grainLight+=resolved*(.11-.27*latewood-.14*boundary)+.35*rays*fine;
float shadeWood=clamp(1.+growth.x*grainLight-.76*vessel,.27,1.58);
diffuseColor.rgb*=pow(vec3(shadeWood),vec3(.88,1.06,1.23));
// Transparent pigment concentrates in open pores. A wash leaves pale
// pigment on the surface instead, especially in the recessed fibers.
float soak=clamp(1.+.6*vessel+.23*boundary-.24*grainLight+.13*figure,.58,1.9);
float loadWood=finishParams.x*soak;
vec3 dye=pow(max(pigment,vec3(.003)),vec3(loadWood*.62));
vec3 stained=diffuseColor.rgb*dye+pigment*(.068*loadWood);
vec3 washed=mix(diffuseColor.rgb,pigment*(.86+.12*grainLight),clamp(loadWood*.67,0.,.86));
diffuseColor.rgb=mix(stained,washed,finishParams.y);
float reliefWood=(.009*grainLight-.025*vessel)*mix(.38,1.12,finishParams.z);
`
export function finishUniforms(d){
 const stain=d.stain||'Natural',amount=stain==='Natural'?0:(d.strength??75)/100
 return {
  pigment:{value:new T.Color(stains[stain])},
  lampTint:{value:new T.Color(lighting[d.lightRig||'Studio'][0])},
  finishParams:{value:new T.Vector4(amount,Number(stain==='Whitewash'),sheens[d.sheen||'Satin'],Number(d.lightRig==='Raking'))}
 }
}
export function timber(shader,d,uniforms){
 Object.assign(shader.uniforms,uniforms)
 shader.uniforms.growth={value:new T.Vector2(...woods[d.wood].slice(1))}
 shader.uniforms.species={value:new T.Vector4(...character[d.wood])}
 shader.vertexShader='attribute vec2 fiber; varying vec2 grainUV; varying vec3 woodWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngrainUV=fiber; woodWorld=(modelMatrix*vec4(position,1.)).xyz;')
 shader.fragmentShader='varying vec3 woodWorld;\n'+functions+shader.fragmentShader.replace('#include <color_fragment>',shading)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(finishParams.z+(species.w-.49)*.45+.13*vessel-.046*grainLight,.21,.86);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
   vec3 ru=cross(dv,normal),rv=cross(normal,du);
   float detWood=dot(du,ru);
   vec3 gradWood=ru*dFdx(reliefWood)+rv*dFdy(reliefWood);
   normal=normalize(normal-gradWood*sign(detWood)/max(abs(detWood),.00001));`)
  .replace('#include <opaque_fragment>',`
   // Broad studio reflection. Use a swept light rather than a point
   // highlight so the finish stays legible on flat walls during orbit.
   // Orthographic rays are parallel. Evaluate reflections in the fixed Z-up studio.
   vec3 reflectedWood=inverseTransformDirection(reflect(vec3(0.,0.,-1.),normal),viewMatrix).xzy;
   float facingWood=clamp(normal.z,0.,1.);
   float grazingWood=pow(1.-facingWood,4.);
   float polish=1.-roughnessFactor;
   float softbox=dot(reflectedWood,normalize(vec3(-.55,.86,-.23)));
   float edgebox=dot(reflectedWood,normalize(vec3(.92,.15,-.4)));
   float lobe=pow(max(0.,softbox),mix(4.,24.,polish))
             +.46*pow(max(0.,edgebox),mix(5.,36.,polish));
   // A soft rectangular light reflected in the coating. The position
   // term gives parallax across otherwise parallel orthographic faces.
   vec2 pane=reflectedWood.xy-vec2(-.08,.92)-woodWorld.xz/tileWidth*.28;
   pane.x+=pane.y*.55;
   float blur=.065+roughnessFactor*.38;
   vec2 falloff=1.-smoothstep(vec2(.0),vec2(blur),abs(pane)-vec2(.055,.43));
   float windowLight=falloff.x*falloff.y*smoothstep(.52,.93,reflectedWood.y);
   float glint=(.01+.14*grazingWood+.16*lobe+.47*windowLight*polish*polish)*polish*polish;
   outgoingLight-=totalSpecular;
   outgoingLight+=totalSpecular/(1.+totalSpecular*2.4);
   outgoingLight+=lampTint*glint*clamp(vColor.r,0.,1.)*(1.+.25*finishParams.w);
   #include <opaque_fragment>
  `)
}
