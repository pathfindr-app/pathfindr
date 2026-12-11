/* Exact-version loading only. No Overpass/facts fallback on a missing or corrupt pack. */
(() => {
 'use strict';
 const pending=new Map(),manifests=new Map();
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 async function verified(object){
  if(!/^[a-f0-9]{64}$/.test(object.sha256)||!Number.isSafeInteger(object.bytes)||object.bytes<=0)throw Error('Invalid prepared-map descriptor');
  const url=new URL(object.url,location.href);
  if(url.origin!==location.origin||!url.pathname.startsWith('/data/city-packages/')||!url.pathname.endsWith(`.${object.sha256}.json`))throw Error('Invalid prepared-map object path');
  const response=await fetch(url.href,{credentials:'omit'});if(!response.ok)throw Error('Prepared map unavailable');
  const bytes=await response.arrayBuffer();
  if(bytes.byteLength!==object.bytes||await hash(bytes)!==object.sha256)throw Error('Prepared map integrity check failed');
  return JSON.parse(new TextDecoder().decode(bytes));
 }
 async function load(manifestObject,placeId,version,options={}){
  const manifestKey=JSON.stringify(manifestObject);
  if(!manifests.has(manifestKey))manifests.set(manifestKey,verified(manifestObject).catch(error=>{manifests.delete(manifestKey);throw error;}));
  const manifest=await manifests.get(manifestKey);
  if(manifest.schemaVersion!==1||!Array.isArray(manifest.packages))throw Error('Unsupported map manifest');
  const entry=manifest.packages.find(p=>p.placeId===placeId&&p.version===version);
  const localReview=options.review===true&&['localhost','127.0.0.1'].includes(new URL(location.href).hostname);
  if(!entry||(!localReview&&entry.status!=='approved')||entry.sha256!==version)throw Error('This exact map version is not approved');
  const key=placeId+'@'+version;
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{
   const pack=await verified(entry);
   if(pack.schemaVersion!==1||pack.placeId!==placeId||!pack.roads?.elements?.length||!pack.buildings?.features||!pack.world||!Array.isArray(pack.labels)||pack.facts?.length!==10)throw Error('Incomplete prepared map');
   const prepared={...pack,version,location:{...pack.location,packId:key,mapVersion:version}};
   window.PathfindrCityPacks ||= {};
   window.PathfindrCityPacks[key]=prepared;
   return prepared;
  })();
  pending.set(key,task);
  try{return await task;}catch(error){pending.delete(key);throw error;}
 }
 window.PathfindrPreparedMaps={load};
})();
