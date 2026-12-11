#!/usr/bin/env node
'use strict';
// Offline converter. Sources must already exist. Does not approve or deploy packages.
const fs=require('node:fs'),path=require('node:path');
const {build,validate,immutable,digest}=require('./lib/city-package.cjs');
const root=path.resolve(__dirname,'..');
const specPath=process.argv[2];if(!specPath)throw Error('Usage: node scripts/prepare-city-package.cjs SPEC.json');
const spec=JSON.parse(fs.readFileSync(specPath)),rawBytes=fs.readFileSync(spec.rawPath);
const shard=JSON.parse(fs.readFileSync(spec.shardPath));const place=shard.places.find(p=>p.id===spec.placeId);if(!place)throw Error('Place absent from inventory shard');
function geometry(key){const value=spec[key];if(!value)return {status:'needs-source'};const bytes=fs.readFileSync(value.path);const doc=JSON.parse(bytes);const geom=value.featureName?doc.features.find(f=>f.properties.boroname===value.featureName)?.geometry:doc.geometry||doc;if(!geom)throw Error(`Missing ${key} geometry`);return {status:'included',geometry:geom,source:{url:value.url,sha256:digest(bytes),...(value.rawSourcePath?{rawSourcePath:value.rawSourcePath,rawSourceSha256:digest(fs.readFileSync(value.rawSourcePath))}:{}),...(value.transformPath?{transformPath:value.transformPath,transformSha256:digest(fs.readFileSync(value.transformPath))}:{})}};}
const pack=build({place,raw:JSON.parse(rawBytes),rawBytes,bounds:spec.bounds,boundary:geometry('boundary'),coastline:geometry('coastline')});
const validation=validate(pack);if(!validation.valid)throw Error(JSON.stringify(validation));
const object=immutable(path.join(root,'data/city-packages'),place.id.replace(':','-'),pack);
const manifest={schemaVersion:1,packages:[{placeId:place.id,name:place.name,parentId:place.parentId,version:object.sha256,status:'prepared-draft',...object,validation,visualReview:{status:'pending',reason:'No desktop/phone label and coastline evidence; not approved for public selection.'}}]};
const manifestObject=immutable(path.join(root,'data/city-packages'),'manifest',manifest);
console.log(JSON.stringify({package:object,manifest:manifestObject,validation},null,2));
