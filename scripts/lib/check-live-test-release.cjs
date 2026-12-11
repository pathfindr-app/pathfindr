'use strict';
module.exports=async function(request){
 const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),root=path.resolve(__dirname,'../..');
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'output/live-storefront-test-2026-10-13/staged-files.json'))),baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json')));
 if(manifest.baseline!==baseline.deployment)throw Error('Owner-test baseline changed');
 // This mode does not publish new catalog artwork. Check every existing shop/game asset and all editor/API contracts.
 await require('./check-editor-release.cjs')(request);
 let next=0;await Promise.all(Array.from({length:6},async()=>{while(next<manifest.added.length){const [file,hash]=manifest.added[next++];if(!file.startsWith('public/prints/try/')||file.includes('..'))throw Error('Unexpected owner-test path');const url='/'+file.slice(7).replace(/\.html$/,'');const r=await request(url);let bytes=Buffer.from(await r.arrayBuffer());if(file.endsWith('.html'))bytes=Buffer.from(bytes.toString().replace(/<script async data-explicit-opt-in="true" data-deployment-id="dpl_[A-Za-z0-9]+" src="https:\/\/vercel\.live\/_next-live\/feedback\/feedback\.js"><\/script>$/,''));if(!r.ok||crypto.createHash('sha1').update(bytes).digest('hex')!==hash)throw Error('Owner-test source differs: '+file);}}));
 for(const p of ['/prints/try/server/runtime.cjs','/prints/try/launch/production-baseline.json']){const r=await request(p);if(![403,404].includes(r.status))throw Error('Private test source exposed');}
 console.log('PASS '+manifest.added.length+' owner-test sources; existing public catalog unchanged; checkout disabled');
};
