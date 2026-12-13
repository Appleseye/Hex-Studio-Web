// Studio-only surface treatments. Positions are in mm; attenuate detail
// below pixel resolution so layers don't strobe during a zoom or orbit.
export const surfaces=[
 ['Matte','Soft, even color with the original studio shading.'],
 ['Smooth PEI','Smooth build plate on the face. Zoom in for 0.2 mm layers on the walls.'],
 ['Textured PEI','Pebbled build plate on the face, with 0.2 mm layers on the walls.'],
 ['Polished stone','Mineral veins under a glossy polish.'],
 ['Brushed metal','Fine directional scratches and a broad satin reflection.'],
 ['Chrome','Tinted mirror finish with crisp studio reflections.']
]
export function surfaceShader(shader,mode,height){
 shader.uniforms.surfaceMode=mode
 shader.uniforms.faceZ={value:height}
 shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfinishPoint=(modelMatrix*vec4(position,1.)).xyz;')
 shader.fragmentShader=`
  varying vec3 finishPoint;
  uniform int surfaceMode;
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
 `+shader.fragmentShader.replace('#include <opaque_fragment>',`
 if(surfaceMode!=0){
  vec3 worldN=inverseTransformDirection(normal,viewMatrix);
  vec3 ray=inverseTransformDirection(reflect(vec3(0.,0.,-1.),normal),viewMatrix);
  vec3 mm=localPoint+vec3(0.,0.,faceZ*3.);
  float pixel=max(length(dFdx(mm)),length(dFdy(mm)));
  float gloss=0.;
  float fres=pow(1.-clamp(normal.z,0.,1.),4.);
  float boxLight=smoothstep(.66,.99,dot(ray,normalize(vec3(-.4,-.8,.6))));
  if(surfaceMode<=2){
   float z=(faceZ-localPoint.z)*5.;
   float visible=1.-smoothstep(.22,.58,fwidth(z));
   float seam=pow(.5+.5*cos(6.283185*z),4.);
   float layer=(.054-.25*seam+.065*sin(6.283185*z))*visible;
   float fleck=mineral(mm*3.8)-.5;
   float grain=(1.-smoothstep(.16,.72,pixel))*fleck+.60*(1.-smoothstep(.55,2.1,pixel))*(mineral(mm*1.24)-.5);
   bool bed=worldN.z>.999 && abs(localPoint.z-faceZ)<.01;
   if(bed){
    if(surfaceMode==2){
     outgoingLight*=1.+grain*.78;
     gloss=.042+.18*grain;
    }else{
     float sweep=dot(finishPoint.xy,vec2(.8,.6))/tileWidth+ray.x*1.8;
     outgoingLight+=vec3(.105)*(1.-smoothstep(.0,.48,abs(sweep)));
     gloss=.24;
    }
   }else{
    outgoingLight*=1.+layer*(1.-abs(worldN.z));
    gloss=.065+layer*.18;
   }
  }else if(surfaceMode==3){
   vec3 p=mm*.043;
   float cloud=mineral(p)+.38*mineral(p*2.8)+.14*mineral(p*8.)+.045*mineral(p*21.);
   float band=abs(sin(1.55*p.x-.76*p.y+.9*p.z+5.7*cloud));
   float aa=min(.24,fwidth(band)*.6);
   float vein=1.-smoothstep(.006,.042+aa,band);
   outgoingLight*=.74+.33*cloud-.34*vein;
   outgoingLight+=vec3(.15,.135,.12)*vein+.022*(1.-smoothstep(.02,.32,band));
   gloss=.31;
  }else{
   bool brushed=surfaceMode==4;
   float blur=brushed?.34:.047;
   float streak=mineral(vec3(mm.x*.09,mm.y*4.,mm.z*4.))-.5;
   float scratch=brushed?streak*(1.-smoothstep(.15,1.,pixel)):0.;
   // Nearby studio panels span multiple faces in the orthographic view.
   vec3 probe=normalize(ray+finishPoint/(tileWidth*3.));
   float stripe=dot(probe,normalize(vec3(.72,.24,.66)))+.10*scratch;
   float panel=1.-smoothstep(.11,.11+blur,abs(stripe-.35));
   float rim=1.-smoothstep(.025,.025+blur,abs(stripe+.19));
   float sky=.06+.48*smoothstep(-.22,.58,probe.z);
   float env=sky+1.08*panel+.64*rim+.55*boxLight;
   env*=.46+.54*smoothstep(.01,blur+.03,abs(stripe-.13));
   vec3 tint=mix(diffuseColor.rgb,sqrt(max(diffuseColor.rgb,vec3(0.))),.28);
   outgoingLight=(brushed?.46:.15)*outgoingLight+tint*env*(brushed?.49:.76);
   outgoingLight*=1.+scratch*.32;
   outgoingLight+=vec3((brushed?.085:.28)*panel+.12*rim)*clamp(vColor.r,0.,1.);
   // Roll off highlights together to retain the gradient hue on pale palettes.
   float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
   if(peak>.72)outgoingLight*=(.72+.24*(1.-exp(-4.*(peak-.72))))/peak;
   gloss=brushed?.12:.29;
  }
  outgoingLight+=max(gloss,0.)*(.04+.55*fres+boxLight)*clamp(vColor.r,0.,1.);
 }
 #include <opaque_fragment>`)
}
