'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=async function(request,stage){
 const root=path.resolve(__dirname,'../..'),baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json'))),sha=b=>crypto.createHash('sha1').update(b).digest('hex');
 const allowed=new Set(['public/index.html','public/site.css']);
 for(const [name,hash,source]of baseline.sourceFiles){if(sha(fs.readFileSync(source))!==hash)throw Error('Baseline changed '+name);if(!allowed.has(name)&&sha(fs.readFileSync(path.join(stage,name)))!==hash)throw Error('Unrelated production change '+name);}
 const prior=fs.readFileSync(baseline.sourceFiles.find(x=>x[0]==='public/index.html')[2],'utf8');
 const home=fs.readFileSync(path.join(stage,'public/index.html'),'utf8');
 if(prior.replace(/<img\b[^>]*class="bio-portrait"[^>]*>/g,'')!==home||home.includes('class="bio-portrait"'))throw Error('Homepage diff exceeded portrait removal');
 const oldCss=fs.readFileSync(baseline.sourceFiles.find(x=>x[0]==='public/site.css')[2],'utf8');
 if(fs.readFileSync(path.join(stage,'public/site.css'),'utf8')!==oldCss+'\n/* Owner prefers the biography without a portrait. */\n.maker-bio .intro-bio{grid-template-columns:1fr}\n')throw Error('Unexpected stylesheet change');
 console.log('PASS homepage-only scope; '+(baseline.sourceFiles.length-2)+' production sources byte-identical');
 const urls=new Set(['/', '/site.css','/game','/engine/lobby.js','/prints/','/prints/builder','/prints/render.js','/prints/asset-catalog.js','/prints/maui-builder.js','/prints/product-preview.js','/prints/product-catalog.js','/prints/review','/prints/policies','/prints/data/maui.json','/prints/data/editions/ibiza.json']);
 for(const m of home.matchAll(/src="(\/prints\/assets\/home\/[^"?]+\.jpg)(?:\?[^\"]*)?"/g))urls.add(m[1]);
 for(const url of urls){const response=await request(url);if(!response.ok)throw Error('Missing '+url);let bytes=Buffer.from(await response.arrayBuffer());if(process.argv.includes('--vercel'))bytes=Buffer.from(bytes.toString('binary').replace(/<script async data-explicit-opt-in="true" data-deployment-id="dpl_[A-Za-z0-9]+" src="https:\/\/vercel\.live\/_next-live\/feedback\/feedback\.js"><\/script>/g,''),'binary');let file=url==='/'?'index.html':url==='/game'?'game/index.html':url==='/prints/'?'prints/index.html':url.slice(1);if(!path.extname(file))file+='.html';if(sha(bytes)!==sha(fs.readFileSync(path.join(stage,'public',file))))throw Error('Live bytes differ '+url);}
 console.log('PASS homepage, game, shop, editor and all homepage map image hashes');
 for(const url of ['/prints/server/runtime.cjs','/prints/launch/production-baseline.json','/prints/launch/.editor-sync-key']){const r=await request(url);if(![403,404].includes(r.status))throw Error('Public private file '+url);}
 const availability=await(await request('/api/prints?action=availability')).text();const a=JSON.parse(availability);if(['available','digital','physical','canvas'].some(k=>a[k]!==false))throw Error('Ordering state changed');
 for(const url of ['/api/print-editor','/api/prints','/api/print-places','/api/print-webhook','/api/print-review','/api/print-shipping']){const r=await request(url);if(![400,405].includes(r.status))throw Error('Missing API '+url+' '+r.status);}
 console.log('PASS required APIs, private-source exclusions and disabled ordering');
};
