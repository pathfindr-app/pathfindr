'use strict';
const fs=require('fs'),path=require('path');const {immutable}=require('./lib/city-package.cjs');const out=path.resolve('output/prepared-demo-20261105');
const reviewOnly=!process.argv.includes('--reviewed');
const rows=JSON.parse(fs.readFileSync(path.join(out,'package-candidates.json')));
if(!reviewOnly){const report=JSON.parse(fs.readFileSync(path.join(out,'geographic-visual-review.json')));if(report.decision!=='PASS for owner review'||rows.some(r=>report.packages[r.slug]?.sha256!==r.sha256||report.packages[r.slug]?.passed!==true))throw Error('Missing exact-package review evidence');}
const manifest={schemaVersion:1,release:'prepared-demo-20261105',scope:'Initial prepared gameplay destinations; full 50-per-state inventory retained for expansion',packages:rows.map(r=>({placeId:r.placeId,version:r.version,url:r.url,sha256:r.sha256,bytes:r.bytes,status:reviewOnly?'prepared-draft':'approved',review:reviewOnly?'pending':'Agent geographic and visual review passed; owner requested production rollout on 2026-11-05.'}))};
const object=immutable(path.resolve('data/city-packages'),'manifest',manifest);
const descriptor={schemaVersion:1,reviewOnly,manifest:object,entries:rows.map(r=>({slug:r.slug,name:r.name,placeId:r.placeId,version:r.version,url:r.url,sha256:r.sha256,bytes:r.bytes,countryCode:r.countryCode,country:r.country,bounds:r.bounds,location:r.location}))};
fs.writeFileSync(path.join(out,'release-descriptor.json'),JSON.stringify(descriptor,null,2));console.log({reviewOnly,manifest:object.url,places:rows.length});
