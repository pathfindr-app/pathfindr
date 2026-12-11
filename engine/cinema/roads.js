import * as THREE from 'three';
// Expand sourced centerlines in screen space: widths remain readable while zooming.
export function ribbonVertexCount(a,b){return Math.hypot(b[0]-a[0],b[1]-a[1])<1e-7?0:6;}
// City-size batches allocate each GPU attribute once, instead of one geometry per street.
export function* screenRibbonsSteps(lines,width,y){
 let count=0,work=0;
 for(const points of lines)for(let i=1;i<points.length;i++){count+=ribbonVertexCount(points[i-1],points[i]);if(++work%128===0)yield;}
 const arrays={position:new Float32Array(count*3),a_direction:new Float32Array(count*3),a_side:new Float32Array(count),a_width:new Float32Array(count),a_length:new Float32Array(count),uv:new Float32Array(count*2)};
 if(lines.some(points=>points.playable!==undefined))arrays.a_playable=new Float32Array(count);
 if(lines.some(points=>points.highway!==undefined||points.roadClass!==undefined))arrays.a_class=new Float32Array(count);
 let vertex=0;
 for(const points of lines)for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<1e-7)continue;
  const cls=points.roadClass!==undefined?points.roadClass:(points.highway?1:0);
  const segWidth=cls>=0.9?6.2:cls>=0.6?width*1.28:cls>=0.3?width*1.04:width*0.84;
  for(const corner of [0,2,1,2,3,1]){
   const p=corner<2?a:b,side=corner%2===0?1:-1,t=corner<2?0:1;
   arrays.position[vertex*3]=p[0];arrays.position[vertex*3+1]=y;arrays.position[vertex*3+2]=p[1];
   arrays.a_direction[vertex*3]=dx/length;arrays.a_direction[vertex*3+1]=0;arrays.a_direction[vertex*3+2]=dz/length;
   if(arrays.a_playable)arrays.a_playable[vertex]=points.playable?1:0;arrays.a_side[vertex]=side;arrays.a_width[vertex]=segWidth;if(arrays.a_class)arrays.a_class[vertex]=cls;arrays.a_length[vertex]=length*10;
   arrays.uv[vertex*2]=t;arrays.uv[vertex*2+1]=side;vertex++;
  }
  if(++work%128===0)yield;
 }
 const geometry=new THREE.BufferGeometry();
 for(const [name,size]of [['position',3],['a_direction',3],['a_side',1],['a_width',1],['a_length',1],['uv',2]])geometry.setAttribute(name,new THREE.BufferAttribute(arrays[name],size));
 if(arrays.a_playable)geometry.setAttribute('a_playable',new THREE.BufferAttribute(arrays.a_playable,1));
 if(arrays.a_class)geometry.setAttribute('a_class',new THREE.BufferAttribute(arrays.a_class,1));
 return geometry;
}
export function screenRibbons(lines,width,y){
 const iterator=screenRibbonsSteps(lines,width,y);let step;do{step=iterator.next();}while(!step.done);return step.value;
}
export function screenRibbon(points,width,y){return screenRibbons([points],width,y);}
export const roadVertex=`
attribute vec3 a_direction;attribute float a_side;attribute float a_width;attribute float a_length;
uniform vec2 u_resolution;varying vec2 vUv;varying float v_length;varying float v_heat;
attribute float a_heat;
void main(){
 vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
 vec4 next=projectionMatrix*modelViewMatrix*vec4(position+a_direction,1.);
 vec2 delta=(next.xy/next.w-p.xy/p.w)*u_resolution;
 vec2 direction=delta/max(length(delta),.0001),normal=vec2(-direction.y,direction.x);
 // Half-width in pixels converted to clip coordinates; overlap joins to prevent cracks.
 p.xy+=(normal*a_side+direction*(uv.x*2.-1.))*(a_width/u_resolution)*p.w;
 gl_Position=p;vUv=uv;v_length=a_length;v_heat=a_heat;
}`;
export const heatRoadVertex=`
attribute vec3 a_direction;attribute float a_side;attribute float a_width;attribute float a_length;
attribute float a_heat;attribute float a_reverse;attribute vec4 a_meta;
uniform vec2 u_resolution;varying vec2 vUv;varying float v_length;varying float v_heat;varying vec4 v_meta;
void main(){
 vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
 vec4 next=projectionMatrix*modelViewMatrix*vec4(position+a_direction,1.);
 vec2 delta=(next.xy/next.w-p.xy/p.w)*u_resolution;
 vec2 direction=delta/max(length(delta),.0001),normal=vec2(-direction.y,direction.x);
 // Wide cross-section envelope for silky core+halo; keep lengthwise join cap modest to avoid square intersection blobs.
 float capWidth=min(a_width*.26,2.8);
 p.xy+=(normal*a_side*a_width+direction*(uv.x*2.-1.)*capWidth)/u_resolution*p.w;
 gl_Position=p;vUv=vec2(mix(uv.x,1.-uv.x,a_reverse),uv.y);v_length=a_length;v_heat=a_heat;v_meta=a_meta;
}`;
export const growingFrontFragment=`
precision highp float;
uniform vec3 u_search;uniform vec3 u_tip;uniform vec3 u_ember;uniform vec3 u_pull;
uniform float u_time;uniform float u_afterglow;uniform float u_reveal;uniform float u_settle;uniform float u_clock;uniform float u_motion;
varying vec2 vUv;varying float v_length;varying float v_heat;varying vec4 v_meta;
void main(){
 if(v_heat<0.)discard;
 float age=max(0.,u_time-v_heat);
 // Each real relaxation grows FROM its expanded intersection TO its neighbor.
 float travel=clamp(v_length/340.,.075,.46);
 float growth=clamp(age/travel,0.,1.);
 float reveal=1.-smoothstep(growth-.015,growth+.015,vUv.x);
 if(reveal<.001)discard;
 float artery=v_meta.x;
 float heur=v_meta.y;
 float gdist=v_meta.z;
 float isOpt=v_meta.w;
 // Vascular cooling: major arteries hold luminous energy longer; minor spurs cool faster into fine capillaries.
 float coolRate=mix(1.45,.68,artery);
 float flash=exp(-age*2.6*coolRate);
 float body=exp(-age*.72*coolRate);
 float heat=clamp(flash*.52+body*.48,0.,1.);
 // World-scale asymmetric comet head: crisp nose at growth, sleek exponential wake behind.
 float headSpan=clamp(28./max(v_length,18.),.07,.48);
 float behind=max(0.,growth-vUv.x);
 float head=exp(-behind/headSpan)*smoothstep(-.02,.02,growth-vUv.x)*exp(-max(0.,age-travel)*2.9);
 // Crisp core-in-halo cross-section: distinct parallel streets, no foggy cloud washout.
 float y=abs(vUv.y);
 float coreWidth=mix(.15,.29,clamp(heat*.45+artery*.42+head*.25,0.,1.));
 float core=exp(-pow(y/coreWidth,2.4));
 float midHalo=exp(-pow(y/(coreWidth*1.95),1.8))*.38;
 float outerAura=exp(-y*4.3)*(1.-smoothstep(.72,1.,y))*.20;
 float profile=core+midHalo+outerAura;
 if(profile<.003)discard;
 // 3-stage spectral cooling: white-hot comet nose -> vivid saturated pink surge -> deep royal violet/indigo ember.
 vec3 surgeCol=mix(u_search,u_pull,heur*.36);
 vec3 tipCol=mix(u_tip,mix(u_pull,u_tip,.45),heur*.55);
 vec3 bodyCol=mix(u_ember,surgeCol,smoothstep(.04,.82,heat));
 // Saturated halo + crisp hot inner filament (keep white-hot strictly on advancing head to preserve rich color).
 vec3 rgb=bodyCol*(midHalo+outerAura)+mix(bodyCol,surgeCol,.40)*core*(.78+heat*.48)+tipCol*core*(head*.85+flash*.22);
 // Clean, non-compounding stage fade: active wave -> backtrack exhale -> clearly visible deep violet results web.
 float backFront=1.-u_reveal;
 float passed=smoothstep(backFront-.15,backFront+.15,gdist)*smoothstep(0.,.22,u_reveal);
 float activeFade=mix(1.,mix(.52,.88,isOpt),passed);
 float restFloor=mix(.40+artery*.26,.16,isOpt);
 float stageGain=mix(activeFade,restFloor,u_settle);
 // Isochrone "living breath" along true g-distance during results/settling (clearly legible, calm sonar wave).
 float isoGate=smoothstep(.25,1.,u_settle)*(1.-isOpt*.70);
 float isoPhase=fract(gdist*2.0-u_clock*.11*u_motion);
 float isoCrest=exp(-pow((isoPhase-.5)/.13,2.))*isoGate*mix(.38,1.,u_motion);
 vec3 isoTint=mix(u_search*.72,u_pull*.78,heur*.52);
 vec3 isoCol=isoTint*(core*.85+midHalo*.55)*isoCrest*(.55+artery*.45);
 // Soft end-cap taper prevents additive hot spots at dense intersections.
 float cap=1.-.22*smoothstep(.86,1.,abs(vUv.x*2.-1.));
 vec3 finalCol=rgb*stageGain+isoCol;
 float alpha=clamp((core*.86+midHalo*.52+outerAura*.34)*reveal*cap,0.,.90);
 gl_FragColor=vec4(finalCol,alpha);
}`;
export function backgroundRoadMaterial(width,height){return new THREE.ShaderMaterial({
 uniforms:{u_resolution:{value:new THREE.Vector2(width,height)},u_color:{value:new THREE.Color(window.PathfindrPalette.colors['map-roads'])}},
 vertexShader:roadVertex.replace('attribute float a_heat;','attribute float a_heat;attribute float a_class;attribute float a_playable;varying float v_playable;varying float v_class;').replace('v_heat=a_heat;','v_heat=a_heat;v_class=a_class;v_playable=a_playable;'),
 fragmentShader:`precision highp float;uniform vec3 u_color;varying vec2 vUv;varying float v_class;varying float v_playable;void main(){float ay=abs(vUv.y);float isHwy=step(.85,v_class);float tier=clamp(v_class/.65,0.,1.)*(1.-isHwy);float edge=1.-smoothstep(.76,1.,ay);float streetCov=1.-smoothstep(.58,.96,ay);float coreGlow=exp(-ay*ay*5.5);vec3 streetCol=u_color*mix(.92,1.28,tier)+vec3(.07,.10,.14)*coreGlow*tier;float shoulder=smoothstep(.34,.68,ay)*(1.-smoothstep(.78,.98,ay));vec3 hwyCore=u_color*.22+vec3(.02,.035,.07);vec3 hwyRim=mix(u_color*1.15,vec3(.24,.46,.78),.45);vec3 highway=mix(hwyCore,hwyRim,shoulder*.78);vec3 color=mix(streetCol,highway,isHwy);float coverage=mix(streetCov,edge,isHwy);float alpha=coverage*mix(mix(.82,.98,tier),.90,isHwy)*mix(.18,1.,v_playable);gl_FragColor=vec4(color,alpha);}`,
 transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide
});}
export function screenPath(points,width,y){
 const g=screenRibbon(points,width,y),cumulative=[0];
 for(let i=1;i<points.length;i++)cumulative.push(cumulative.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 let vertex=0;
 for(let i=1;i<points.length;i++){if(cumulative[i]===cumulative[i-1])continue;for(let j=0;j<6;j++,vertex++){const local=g.attributes.uv.getX(vertex);g.attributes.uv.setX(vertex,(cumulative[i-1]+local*(cumulative[i]-cumulative[i-1]))/cumulative.at(-1));}}
 g.setAttribute('a_heat',new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(-1),1));return g;
}
