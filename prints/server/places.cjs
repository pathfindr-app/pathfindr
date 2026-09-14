'use strict';
const crypto = require('node:crypto');
const editorial=require('./place-editorial.cjs');
const {formatPlaceName}=require('../render.js');
const searchCache = new Map(), mapCache = new Map(), pending = new Map();
const clean = (v,n=120) => String(v || '').replace(/[\u0000-\u001f]/g,'').slice(0,n);
function location(value) {
  const lat=Number(value?.lat),lon=Number(value?.lon),radius=Number(value?.radius || 2000);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>80||Math.abs(lon)>179.8||![1000,2000,4000,20116.8,40233.6].includes(radius))throw Error('Choose a place between 80° south and 80° north, and a supported map area.');
  return {lat:Number(lat.toFixed(5)),lon:Number(lon.toFixed(5)),radius,name:clean(value.name,60)||'MY PLACE',description:clean(value.description,120)};
}
const keyFor = l => `${l.lat},${l.lon},${l.radius}`;
async function json(url,options={}) {
  const response=await fetch(url,{...options,headers:{'User-Agent':'PathfindrPrintStudio/1.0 (pathfindr.game@gmail.com)',...options.headers},signal:options.signal||AbortSignal.timeout(65000)});
  if(!response.ok)throw Error('The map provider is busy. Please try again in a moment.');
  const body=await response.text();if(body.length>80000000)throw Error('This area is too detailed. Choose a smaller area.');return JSON.parse(body);
}
let nextSearch=0;
async function search(query, island) {
  query=clean(query,160).trim();if(query.length<3)throw Error('Enter at least three characters.');
  const islands=['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe'];
  const editions=require('./edition-maps.cjs');
  const bounds=Object.hasOwn(editions,island)?require('../render.js').editionData(editions[island](),{}).bounds:islands.includes(island)?require('../data/'+island+'.json').bounds:null;
  const reviewed=editorial.find(query,island);if(reviewed.length)return reviewed;
  const cacheKey=(island||'')+':'+query.toLowerCase();
  if(searchCache.has(cacheKey))return searchCache.get(cacheKey);
  const delay=Math.max(0,nextSearch-Date.now());if(delay>5000)throw Error('Search is busy. Please try again in a moment.');nextSearch=Math.max(Date.now(),nextSearch)+1100;if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  const url=new URL(process.env.PRINTS_GEOCODER_URL || 'https://photon.komoot.io/api/');url.searchParams.set('q',query);url.searchParams.set('limit','8');if(bounds){url.searchParams.set('bbox',bounds.join(','));url.searchParams.set('lon',(bounds[0]+bounds[2])/2);url.searchParams.set('lat',(bounds[1]+bounds[3])/2);}
  const response=await json(url,{signal:AbortSignal.timeout(12000)}), results=(response.features || []).map(f=>{const p=f.properties||{},coords=f.geometry?.coordinates;if(!coords||!coords.every(Number.isFinite))return null;if(bounds&&(coords[0]<bounds[0]||coords[0]>bounds[2]||coords[1]<bounds[1]||coords[1]>bounds[3]))return null;
    const name=clean(p.name || [p.housenumber,p.street].filter(Boolean).join(' ') || p.city || query,60),address=clean([...new Set([p.street,p.city,p.state].filter(Boolean))].join(', '),120);
    const kinds={restaurant:'Restaurant',cafe:'Café',beach:'Beach',park:'Park',nature_reserve:'Nature reserve',hotel:'Hotel',museum:'Museum',viewpoint:'Viewpoint',harbour:'Harbor',waterfall:'Waterfall',peak:'Mountain summit',village:'Village',town:'Town',city:'Town',bay:'Bay',attraction:'Visitor attraction',bar:'Bar',pub:'Pub',resort:'Resort'};
    const kind=kinds[p.osm_value],where=clean([p.street,p.city].filter(Boolean).join(', '),100);
    let description=kind&&where?`${kind} on ${where}.`:kind?`${kind} in ${clean(p.county||p.state||'Hawaiʻi',60)}.`:where?`Located on ${where}.`:'';
    if(p.osm_id===13271683747)description='A casual restaurant at Azeka Makai in Kīhei, serving island-style dishes with live local music.';
    return {lat:coords[1],lon:coords[0],name:formatPlaceName(name),description:p.osm_id===13271683747?description:'',descriptionStatus:p.osm_id===13271683747?'reviewed':'needs-description',address,source:'OpenStreetMap',sourceId:String(p.osm_type||'')+String(p.osm_id||''),kind:kind||''};}).filter(r=>r&&Math.abs(r.lat)<=80&&Math.abs(r.lon)<179.8);
  if(searchCache.size>=100)searchCache.delete(searchCache.keys().next().value);searchCache.set(cacheKey,results);return results;
}
function rings(members) {
  const remaining=members.map(m=>m.geometry?.every(p=>p && Number.isFinite(p.lon) && Number.isFinite(p.lat)) ? m.geometry.map(p=>[p.lon,p.lat]) : null).filter(p=>p?.length>1),out=[];
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  while(remaining.length){let line=remaining.pop();while(!same(line[0],line.at(-1))){const i=remaining.findIndex(p=>same(p[0],line.at(-1))||same(p.at(-1),line.at(-1)));if(i<0)break;let part=remaining.splice(i,1)[0];if(!same(part[0],line.at(-1)))part.reverse();line.push(...part.slice(1));}if(same(line[0],line.at(-1))&&line.length>3)out.push(line);}
  return out;
}
function convert(source,l,bounds) {
  const data={id:'custom',location:l,name:l.name,subtitle:l.description||l.name,center:[l.lon,l.lat],bounds,attribution:'© OpenStreetMap contributors · ODbL 1.0',roads:[],surfaces:[],buildings:[],labels:[]};
  const relationWays=new Set();for(const e of source.elements||[])if(e.type==='relation')for(const m of e.members||[])if(m.type==='way')relationWays.add(m.ref);
  for(const e of source.elements||[]){const t=e.tags||{},points=e.geometry?.every(p=>p && Number.isFinite(p.lon) && Number.isFinite(p.lat)) ? e.geometry.map(p=>[p.lon,p.lat]) : null;
    if(e.type==='node'&&t.place&&t.name)data.labels.push({name:t.name,type:'district',pos:[e.lon,e.lat]});
    if(t.highway&&points?.length>1)data.roads.push({kind:t.highway,name:t.name||'',points});
    const water=t.natural==='water'||t.waterway==='riverbank'||t.landuse==='reservoir';
    const park=['park','garden','nature_reserve'].includes(t.leisure)||['forest','grass','recreation_ground'].includes(t.landuse);
    if(!water&&!park&&!t.building)continue;
    let polygon=[];
    if(e.type==='relation')polygon=rings((e.members||[]).filter(m=>m.role!=='inner')).concat(rings((e.members||[]).filter(m=>m.role==='inner')));
    else if(points?.length>3&&!relationWays.has(e.id)&&JSON.stringify(points[0])===JSON.stringify(points.at(-1)))polygon=[points];
    if(!polygon.length)continue;
    if(t.building)data.buildings.push(polygon);else data.surfaces.push({kind:water?'water':'park',rings:polygon});
  }
  if(!data.roads.length)throw Error('No mapped streets were found here. Try a nearby town or a larger area.');
  data.revision=crypto.createHash('sha256').update(JSON.stringify({bounds,roads:data.roads,surfaces:data.surfaces,buildings:data.buildings,labels:data.labels})).digest('hex');return data;
}
function requestPlan(value) {
  const l=location(value),regional=l.radius>4000;
  const dy=l.radius/111320,dx=dy/Math.cos(l.lat*Math.PI/180),bounds=[l.lon-dx,l.lat-dy,l.lon+dx,l.lat+dy];
  if(bounds[0]<-180 || bounds[2]>180 || bounds[1]<-85 || bounds[3]>85)throw Error('This area crosses the supported map boundary. Choose a smaller area.');
  const box=[bounds[1],bounds[0],bounds[3],bounds[2]].join(',');
  const roads=regional?'[highway~"^(motorway|trunk|primary|secondary|tertiary)(_link)?$"]':'[highway]';
  const parks=regional?'way[leisure=nature_reserve]('+box+');':'way[leisure~"park|garden|nature_reserve"]('+box+');relation[leisure=park]('+box+');way[landuse~"forest|grass|recreation_ground"]('+box+');';
  const places=regional?'city|town|village':'suburb|quarter|neighbourhood';
  const query=`[out:json][timeout:50];(way${roads}(${box});way[natural=water](${box});relation[natural=water][water!=sea](${box});way[waterway=riverbank](${box});${parks}node[place~"^(${places})$"](${box}););out geom(${bounds[1]-.01},${bounds[0]-.01},${bounds[3]+.01},${bounds[2]+.01});`;
  return {bounds,query,regional};
}
async function map(value) {
  const l=location(value),key=keyFor(l);
  if(l.lat>=20.53 && l.lat<=21.08 && l.lon>=-156.72 && l.lon<=-155.95) {
    const base=require('../data/maui.json'),{bounds}=requestPlan(l);
    const data={...base,id:'custom',location:l,name:l.name,subtitle:l.description||l.name,bounds};
    data.revision=crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');return data;
  }
  if(mapCache.has(key))return {...mapCache.get(key),name:l.name,subtitle:l.description||l.name};
  if(pending.has(key))return pending.get(key);
  if(pending.size>=2)throw Error('Other maps are loading. Try again in a moment.');
  const work=(async()=>{
    const {bounds,query,regional}=requestPlan(l);
    const endpoint=new URL(process.env.PRINTS_OVERPASS_URL||'https://overpass.private.coffee/api/interpreter');endpoint.searchParams.set('data',query);
    const source=await json(endpoint);
    if(source.remark)throw Error('The map provider could not finish this area. Try a smaller map.');
    const data=convert(source,l,bounds);data.detail=regional?'regional':'street';if(mapCache.size>=8)mapCache.delete(mapCache.keys().next().value);mapCache.set(key,data);return data;
  })();pending.set(key,work);try{return await work;}finally{pending.delete(key);}
}
module.exports={search,map,location,convert,rings,requestPlan};
