'use strict';
// Run against the staged server or deployment before and after production promotion.
const origin=process.argv[2]||'https://www.pathfindr.world';
async function request(path){if(!process.argv.includes('--vercel'))return fetch(origin+path);const {execFileSync}=require('node:child_process');const output=execFileSync('vercel',['curl',path,'--deployment',origin,'--','--silent','--show-error','--write-out','\n%{http_code}'],{maxBuffer:30*1024*1024});const split=output.lastIndexOf(10),status=Number(output.slice(split+1).toString()),body=output.slice(0,split);return{status,ok:status>=200&&status<300,text:async()=>body.toString(),arrayBuffer:async()=>body};}
(async()=>{
 const artwork=require('./lib/print-artwork.cjs');artwork.check();
 for(const file of ['prints/render.js','prints/asset-catalog.js']){const response=await request('/'+file);if(!response.ok||artwork.sha(await response.text())!==artwork.sha(require('node:fs').readFileSync(require('node:path').join(artwork.root,file))))throw Error('Deployed artwork source differs: '+file);console.log('PASS artwork source '+file);}

 const homeResponse=await request('/'),home=await homeResponse.text();
 if(!homeResponse.ok||require('./lib/home-gallery.cjs').rewrite(home)!==home)throw Error('Homepage map cards reference stale artwork');
 const homeImages=[...home.matchAll(/src="(\/prints\/assets\/home\/[^"?]+\.jpg)\?v=[^"]+"/g)].map(m=>m[1]);
 if(!homeImages.length)throw Error('Homepage gallery was not verified');
 for(const file of homeImages){const response=await request(file);const bytes=Buffer.from(await response.arrayBuffer());if(!response.ok||artwork.sha(bytes)!==artwork.sha(require('node:fs').readFileSync(require('node:path').join(artwork.root,file))))throw Error('Homepage artwork bytes differ: '+file);}
 console.log('PASS all '+homeImages.length+' homepage images match canonical artwork and content versions');
 const checks=[['/prints/',r=>r.includes('Pathfindr Prints')],['/prints/builder',r=>r.includes('maui-builder.js')],['/prints/shop.css',r=>r.includes('.hero')],['/prints/maui-builder.js',r=>r.includes('PrintRenderer')],['/prints/data/maui.json',r=>JSON.parse(r).id==='maui'],['/prints/policies',r=>r.includes('privacy')],['/prints/canvas-demo',r=>r.includes('orange-sunshine')&&r.includes('canvas-demo.js')],['/prints/canvas-preview.css',r=>r.includes('canvas')]];
 for(const [path,valid]of checks){const r=await request(path);if(!r.ok||!valid(await r.text()))throw Error(path+' failed ('+r.status+')');console.log('PASS '+path);}
 for(const path of ['/prints/server/runtime.cjs','/prints/server/.env.example','/prints/launch/production-baseline.json']){const r=await request(path);if(r.status!==404&&r.status!==403)throw Error('Server-only file is public: '+path);console.log('PASS private '+path);}
 for(const path of ['/game','/engine/lobby.js','/prints/edition-catalog.js','/prints/data/editions/ibiza.json']){const r=await request(path);if(!r.ok)throw Error(path+' failed ('+r.status+')');console.log('PASS '+path);}
 const availabilityResponse=await request('/api/prints?action=availability');if(!availabilityResponse.ok)throw Error('Availability endpoint failed');const availability=JSON.parse(await availabilityResponse.text());if(availability.canvas!==false)throw Error('Canvas ordering must remain disabled until sample verification');console.log('PASS canvas ordering disabled; existing availability '+JSON.stringify(availability));
 for(const path of ['/api/prints','/api/print-places','/api/print-webhook','/api/print-review','/api/print-shipping']){const r=await request(path);if(![400,405].includes(r.status))throw Error(path+' is missing or unexpected ('+r.status+')');console.log('PASS function '+path);}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
