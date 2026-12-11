import * as THREE from 'three';
// Spatial batches keep the surrounding city cheap when a phone camera sees only a few blocks.
export function contextRoads(context,local,material,classes=[]){
 const group=new THREE.Group(),tiles=new Map(),highways=new Set(classes);
 for(const [index,line] of (context?.segments||[]).entries()){const a=local(line[0]),b=local(line[1]);if(Math.hypot(b[0]-a[0],b[1]-a[1])<1e-7)continue;const key=`${Math.floor((a[0]+b[0])/200)},${Math.floor((a[1]+b[1])/200)}`;if(!tiles.has(key))tiles.set(key,[]);tiles.get(key).push([a,b,highways.has(index)]);}
 for(const lines of tiles.values()){
  const count=lines.length*6,arrays={position:new Float32Array(count*3),a_direction:new Float32Array(count*3),a_side:new Float32Array(count),a_width:new Float32Array(count),a_length:new Float32Array(count),uv:new Float32Array(count*2),a_heat:new Float32Array(count).fill(-1),a_playable:new Float32Array(count),a_class:new Float32Array(count)};let v=0;
  for(const [a,b,highway]of lines){const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);for(const corner of [0,2,1,2,3,1]){const p=corner<2?a:b,side=corner%2===0?1:-1;arrays.position.set([p[0],.12,p[1]],v*3);arrays.a_direction.set([dx/length,0,dz/length],v*3);arrays.a_side[v]=side;arrays.a_width[v]=highway?7.2:2.8;arrays.a_class[v]=highway?1:0;arrays.a_length[v]=length*10;arrays.uv.set([corner<2?0:1,side],v*2);v++;}}
  const geometry=new THREE.BufferGeometry();for(const [name,size]of [['position',3],['a_direction',3],['a_side',1],['a_width',1],['a_length',1],['uv',2],['a_heat',1],['a_class',1],['a_playable',1]])geometry.setAttribute(name,new THREE.BufferAttribute(arrays[name],size));geometry.computeBoundingSphere();geometry.boundingSphere.radius+=3;group.add(new THREE.Mesh(geometry,material));
 }
 group.userData.segmentCount=context?.segments.length||0;return group;
}
