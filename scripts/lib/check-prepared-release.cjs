'use strict';
module.exports=async function(request,stage){
 const fs=require('fs'),path=require('path'),crypto=require('crypto'),sha=b=>crypto.createHash('sha1').update(b).digest('hex'),run=path.dirname(stage);
 const b=JSON.parse(fs.readFileSync(path.join(run,'verified-baseline.json'))),m=JSON.parse(fs.readFileSync(path.join(run,'stage-manifest.json')));
 if(m.baseline!==b.deployment||m.stage!==stage)throw Error('Snapshot mismatch');
 for(const [n,h,source]of b.sourceFiles){if(sha(fs.readFileSync(source))!==h||(!m.allowed.includes(n)&&sha(fs.readFileSync(path.join(stage,n)))!==h))throw Error('Unrelated production source differs '+n);}
 const old=JSON.parse(fs.readFileSync(b.sourceFiles.find(f=>f[0]==='vercel.json')[2])),now=JSON.parse(fs.readFileSync(path.join(stage,'vercel.json')));require('./prepared-storage-config.cjs')(old,now,m.external||[]);
 const targets=new Map();
 for(const [n]of b.sourceFiles)if(n.startsWith('public/'))targets.set('/'+n.slice(7),n);
 for(const n of m.allowed)if(n.startsWith('public/'))targets.set('/'+n.slice(7),n);
 let i=0;const entries=[...targets];await Promise.all(Array.from({length:6},async()=>{while(i<entries.length){const[url,n]=entries[i++];const r=await request(url.replace(/\/index\.html$/,'/').replace(/\.html$/,''));let bytes=Buffer.from(await r.arrayBuffer());if(n.endsWith('.html'))bytes=Buffer.from(bytes.toString().replace(/<script async data-explicit-opt-in="true" data-deployment-id="dpl_[A-Za-z0-9]+" src="https:\/\/vercel\.live\/_next-live\/feedback\/feedback\.js"><\/script>/g,''));if(!r.ok||sha(bytes)!==sha(fs.readFileSync(path.join(stage,n))))throw Error('Deployed bytes differ '+url+' '+r.status);if(i%100===0)console.log('Verified deployed asset batch near '+i+'/'+entries.length);}}));
 let externalIndex=0,externalDone=0;const external=m.external||[];
 await Promise.all(Array.from({length:3},async()=>{while(externalIndex<external.length){const o=external[externalIndex++];let bytes,r,lastError;for(let attempt=0;attempt<3;attempt++){try{r=await request(o.source);bytes=Buffer.from(await r.arrayBuffer());lastError=null;break;}catch(err){lastError=err;}}if(lastError)throw Error('Package transfer failed '+o.source+': '+lastError.message);if(!r.ok||bytes.length!==o.bytes||sha(bytes)!==o.sha1||crypto.createHash('sha256').update(bytes).digest('hex')!==o.sha256)throw Error('External immutable package differs '+o.source);externalDone++;if(externalDone%20===0||externalDone===external.length)console.log('Verified immutable package '+externalDone+'/'+external.length);}}));
 for(const url of ['/prints/server/runtime.cjs','/prints/launch/production-baseline.json','/prints/launch/.editor-sync-key']){const r=await request(url);if(![403,404].includes(r.status))throw Error('Private source exposed');}
 for(const url of ['/api/prints','/api/print-places','/api/print-webhook','/api/print-review','/api/print-shipping','/api/print-editor']){const r=await request(url);if(![400,405].includes(r.status))throw Error('Missing API '+url);}
 const r=await request('/api/prints?action=availability');if(!r.ok)throw Error('Availability failed');require('./checkout-release-state.cjs').verify(await r.json?.()||JSON.parse(await r.text()),process.argv.includes('--live-review-checkout'));
 console.log('PASS '+entries.length+' deployed static hashes; '+m.preserved+' production sources preserved; shop APIs, private paths and live review hold intact');
};
