import * as THREE from 'three';
// Expand sourced centerlines in screen space: widths remain readable while zooming.
export function screenRibbon(points,width,y){
 const positions=[],directions=[],sides=[],widths=[],lengths=[],uv=[];
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<1e-7)continue;
  const corners=[{p:a,side:1,t:0},{p:a,side:-1,t:0},{p:b,side:1,t:1},{p:b,side:-1,t:1}];
  for(const index of [0,2,1,2,3,1]){const q=corners[index];positions.push(q.p[0],y,q.p[1]);directions.push(dx/length,0,dz/length);sides.push(q.side);widths.push(width);lengths.push(length*10);uv.push(q.t,q.side);}
 }
 const g=new THREE.BufferGeometry();for(const [key,data,size]of [['position',positions,3],['a_direction',directions,3],['a_side',sides,1],['a_width',widths,1],['a_length',lengths,1],['uv',uv,2]])g.setAttribute(key,new THREE.Float32BufferAttribute(data,size));
 return g;
}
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
export const growingFrontFragment=`
precision highp float;
uniform vec3 u_search;uniform vec3 u_spark;uniform float u_time;uniform float u_afterglow;varying vec2 vUv;varying float v_length;varying float v_heat;
void main(){
 if(v_heat<0.)discard;
 float age=max(0.,u_time-v_heat);
 // Each real relaxation grows FROM its expanded intersection TO its neighbor.
 float travel=clamp(v_length/340.,.075,.46);
 float growth=clamp(age/travel,0.,1.);
 float reveal=1.-smoothstep(growth-.012,growth+.012,vUv.x);
 if(reveal<.001)discard;
 float edge=1.-smoothstep(.64,1.,abs(vUv.y));
 float front=exp(-age*1.45);
 float head=exp(-pow((vUv.x-growth)/.13,2.))*exp(-max(0.,age-travel)*4.);
 vec3 cooled=u_search*.18;
 vec3 leading=u_search*2.7;
 vec3 color=mix(cooled,leading,front)+u_spark*head;
 float settle=mix(.20,1.,u_afterglow);
 gl_FragColor=vec4(color*settle,edge*reveal);
}`;
export function backgroundRoadMaterial(width,height){return new THREE.ShaderMaterial({
 uniforms:{u_resolution:{value:new THREE.Vector2(width,height)},u_color:{value:new THREE.Color(window.PathfindrPalette.colors['map-roads'])}},
 vertexShader:roadVertex,
 fragmentShader:`precision highp float;uniform vec3 u_color;varying vec2 vUv;void main(){float coverage=1.-smoothstep(.64,1.,abs(vUv.y));gl_FragColor=vec4(u_color,coverage*.88);}`,
 transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide
});}
export function screenPath(points,width,y){
 const g=screenRibbon(points,width,y),cumulative=[0];
 for(let i=1;i<points.length;i++)cumulative.push(cumulative.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 let vertex=0;
 for(let i=1;i<points.length;i++){if(cumulative[i]===cumulative[i-1])continue;for(let j=0;j<6;j++,vertex++){const local=g.attributes.uv.getX(vertex);g.attributes.uv.setX(vertex,(cumulative[i-1]+local*(cumulative[i]-cumulative[i-1]))/cumulative.at(-1));}}
 g.setAttribute('a_heat',new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(-1),1));return g;
}
