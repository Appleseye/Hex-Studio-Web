import * as T from 'three'
import {woods} from './wood.js'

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
float reliefWood=.009*grainLight-.025*vessel;
`
export function timber(shader,d){
 shader.uniforms.growth={value:new T.Vector2(...woods[d.wood].slice(1))}
 shader.uniforms.species={value:new T.Vector4(...character[d.wood])}
 shader.vertexShader='attribute vec2 fiber; varying vec2 grainUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngrainUV=fiber;')
 shader.fragmentShader=functions+shader.fragmentShader.replace('#include <color_fragment>',shading)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(species.w+.16*vessel-.07*grainLight,.32,.74);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
   vec3 ru=cross(dv,normal),rv=cross(normal,du);
   float detWood=dot(du,ru);
   vec3 gradWood=ru*dFdx(reliefWood)+rv*dFdy(reliefWood);
   normal=normalize(normal-gradWood*sign(detWood)/max(abs(detWood),.00001));`)
}
