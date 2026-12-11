'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const inside=(p,b)=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
function immutable(dir,stem,value){
 const bytes=Buffer.from(JSON.stringify(value)),sha256=digest(bytes),file=path.join(dir,`${stem}.${sha256}.json`);
 fs.mkdirSync(dir,{recursive:true});
 if(fs.existsSync(file)){if(!fs.readFileSync(file).equals(bytes))throw Error('Immutable object changed');}
 else fs.writeFileSync(file,bytes,{flag:'wx'});
 return {url:'/'+path.relative(root,file).split(path.sep).join('/'),sha256,bytes:bytes.length};
}
function validate(pack){
 const errors=[],b=pack.bounds;
 if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]>=b[2]||b[1]>=b[3]||b[0]<-180||b[2]>180||b[1]<-90||b[3]>90)throw Error('Invalid coverage bounds');
 const nodes=new Map(),ways=[];
 for(const e of pack.roads?.elements||[]){if(e.type==='node'){if(nodes.has(e.id))errors.push('Duplicate road node');nodes.set(e.id,e);if(!inside([e.lon,e.lat],b))errors.push('Road node outside coverage');}else if(e.type==='way')ways.push(e);}
 const adjacency=new Map([...nodes.keys()].map(id=>[id,new Set()]));let segments=0;
 for(const w of ways){if(!w.nodes||w.nodes.length<2)errors.push('Empty road way');for(let i=0;i<(w.nodes?.length||0);i++){const id=w.nodes[i];if(!nodes.has(id)){errors.push('Missing road node');continue;}if(i&&nodes.has(w.nodes[i-1])){adjacency.get(id).add(w.nodes[i-1]);adjacency.get(w.nodes[i-1]).add(id);segments++;}}}
 if(!segments)errors.push('No routable segments');
 const unseen=new Set(nodes.keys()),components=[];
 while(unseen.size){const queue=[unseen.values().next().value];unseen.delete(queue[0]);for(let i=0;i<queue.length;i++)for(const n of adjacency.get(queue[i]))if(unseen.delete(n))queue.push(n);components.push(queue.length);}
 if(!pack.labels?.length)errors.push('No names');
 for(const label of pack.labels||[])if(!label.name?.trim()||!inside(label.pos,b)||!label.sourceIds?.length)errors.push('Unsourced or out-of-bounds label');
 if(!pack.buildings?.features||!pack.world?.surfaces||!pack.world?.flows||!pack.world?.pois||!pack.world?.trees)errors.push('Incomplete scenery');
 if(pack.facts?.length!==10||new Set(pack.facts?.map(f=>f.text)).size!==10||pack.facts?.some(f=>!f.text||!/^https:\/\//.test(f.sourceUrl)))errors.push('Ten distinct sourced facts required');
 const geometryStats={};
 for(const key of ['boundary','coastline']){
  const item=pack[key];let rings=0,points=0;
  if(item?.status==='included'){
   if(!item.source?.sha256||!item.source?.url)errors.push(`Unsourced ${key}`);
   const geometry=item.geometry;const polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
   if(!polygons.length||polygons.some(p=>!Array.isArray(p)||!p.length))errors.push(`Invalid ${key} polygons`);
   for(const polygon of polygons)for(const ring of polygon){rings++;points+=ring.length;if(ring.length<4||JSON.stringify(ring[0])!==JSON.stringify(ring.at(-1)))errors.push(`Open ${key} ring`);if(ring.some(p=>!inside(p,[-180,-90,180,90])))errors.push(`Invalid ${key} coordinates`);}
  }else if(item?.status!=='needs-source'&&item?.status!=='not-applicable')errors.push(`Missing ${key} status`);
  if(item?.status==='not-applicable'&&!item.evidence)errors.push(`Missing ${key} absence evidence`);
  geometryStats[key]={status:item?.status,rings,points};
 }
 return {valid:errors.length===0,errors:[...new Set(errors)],metrics:{nodes:nodes.size,ways:ways.length,segments,components:components.length,largestComponent:Math.max(0,...components),largestComponentFraction:Math.max(0,...components)/nodes.size,labels:pack.labels?.length,facts:pack.facts?.length,...geometryStats},reviewRequired:['source coverage and road connectivity','coastline and boundary comparison','all label placements at desktop and phone size','fact editorial review'],approved:false};
}
function build({place,raw,rawBytes,bounds,coastline={status:'needs-source'},boundary={status:'needs-source'}}){
 if(raw.remark||!raw.elements?.length||!raw.osm3s?.timestamp_osm_base)throw Error('Incomplete or undated OSM extract');
 if(!inside([place.lng,place.lat],bounds))throw Error('Reference point is outside coverage');
 const sandbox={window:{}};
 for(const name of ['world-data','place-data'])vm.runInNewContext(fs.readFileSync(path.join(root,'engine',name+'.js'),'utf8'),sandbox);
 const pointInRing=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
 const inBoundary=p=>boundary.status!=='included'||(boundary.geometry.type==='Polygon'?[boundary.geometry.coordinates]:boundary.geometry.coordinates).some(rings=>pointInRing(p,rings[0])&&!rings.slice(1).some(r=>pointInRing(p,r)));
 const allowed=new Set(['motorway','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','service','unclassified','living_street','pedestrian','motorway_link']);
 const nodes=new Map(),ways=[];
 for(const e of raw.elements){const t=e.tags||{},g=e.geometry;if(e.type!=='way'||!allowed.has(t.highway)||t.access==='private'||!g?.length||g.length!==e.nodes?.length)continue;
  let run=[],part=0;const flush=()=>{if(run.length>1)ways.push({type:'way',id:`${e.id}/${part++}`,sourceId:e.id,nodes:run,tags:t});run=[];};
  g.forEach((p,i)=>{if(!inside([p.lon,p.lat],bounds)||!inBoundary([p.lon,p.lat])){flush();return;}nodes.set(e.nodes[i],{type:'node',id:e.nodes[i],lat:p.lat,lon:p.lon});run.push(e.nodes[i]);});flush();
 }
 // Drop isolated points left over when a clipped run had only one node.
 const used=new Set(ways.flatMap(w=>w.nodes));for(const id of nodes.keys())if(!used.has(id))nodes.delete(id);
 const priority=e=>e.type==='relation'?0:e.tags?.place?1:e.type==='way'?2:e.tags?.natural==='tree'?4:3;
 const world=sandbox.window.PathfindrWorldData.convert({...raw,elements:[...raw.elements].sort((a,b)=>priority(a)-priority(b))});
 if(coastline.status==='included'){
  const polygons=coastline.geometry.type==='Polygon'?[coastline.geometry.coordinates]:coastline.geometry.coordinates;
  polygons.forEach((rings,i)=>world.surfaces.push({id:`coast/${i}`,kind:'water',tags:{natural:'water',water:'sea'},rings}));
 }
 const labels=sandbox.window.PathfindrPlaceData.labels({...raw,elements:[...raw.elements].sort((a,b)=>priority(a)-priority(b))},bounds).filter(label=>inBoundary(label.pos)).map(label=>({...label,sourceIds:raw.elements.filter(e=>e.tags?.name===label.name).map(e=>`${e.type}/${e.id}`)}));
 const buildings={type:'FeatureCollection',features:raw.elements.filter(e=>e.type==='way'&&e.tags?.building&&e.geometry?.length>=4&&e.geometry[0].lat===e.geometry.at(-1).lat&&e.geometry[0].lon===e.geometry.at(-1).lon).map(e=>({type:'Feature',id:e.id,properties:{height:Math.min(100,Math.max(4,parseFloat(e.tags.height)||parseFloat(e.tags['building:levels'])*3.2||9))},geometry:{type:'Polygon',coordinates:[e.geometry.map(p=>[p.lon,p.lat])]}}))};
 const roads={elements:[...nodes.values(),...ways]};
 return {schemaVersion:1,id:place.id,placeId:place.id,parentId:place.parentId,name:place.name,location:{lat:place.lat,lng:place.lng,name:place.name,zoom:15,packId:place.id},bounds,coverageKind:'reference-point-play-area; not complete administrative area',attribution:'© OpenStreetMap contributors — ODbL 1.0; GeoNames — CC BY 4.0',sourceTimestamp:raw.osm3s.timestamp_osm_base,sourceSha256:digest(rawBytes),roadsSha256:digest(JSON.stringify(roads)),roads,buildings,world,labels,facts:place.facts,boundary,coastline};
}
module.exports={digest,immutable,inside,validate,build};
