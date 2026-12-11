/* Overlay the shop on a hash-verified snapshot of the current production deployment. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||'/tmp/pathfindr-prints-launch');
require('node:child_process').execFileSync(process.execPath,[path.join(root,'scripts/sync-print-editor.cjs')],{stdio:'inherit'});
require('./lib/print-artwork.cjs').check();
const manifest=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json')));
const sha=p=>crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex');
function copy(src,dest){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);}
if(!manifest.sourceFiles?.length)throw Error('A complete current production source snapshot is required.');
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty release directory: '+out);
// Verify the complete snapshot before copying or changing any release file.
for(const [name,hash,source] of manifest.sourceFiles){
 if(path.isAbsolute(name)||name.split('/').includes('..'))throw Error('Invalid baseline path: '+name);
 if(sha(path.resolve(root,source))!==hash)throw Error('Production baseline changed: '+source+'. Retrieve current production before staging.');
}
for(const [name,,source] of manifest.sourceFiles)copy(path.resolve(root,source),path.join(out,name));
const publicFiles=new Set(manifest.sourceFiles.map(([name])=>name).filter(name=>/^public\/prints\/[^/]+\.(html|js|css)$/.test(name)).map(name=>name.slice('public/prints/'.length)));
// This manifest is generated from current editor sources later in this stage.
publicFiles.delete('editor-snapshot.js');
for(const name of ['product-catalog.js','product-preview.js','canvas-finish.js','asset-catalog.js','canvas-demo.html','canvas-demo.js','canvas-demo.css','canvas-preview.css','editor-catalog.json','maui-highlights.js','maui-guide.html','maui-guide.js','maui-guide.css'])publicFiles.add(name);
for(const name of publicFiles){
 const source=path.join(root,'prints',name);
 if(!fs.existsSync(source))throw Error('Missing current shop source: '+name);
 copy(source,path.join(out,'public/prints',name));copy(source,path.join(out,'prints',name));
}
for(const dir of ['assets','data']){
 const options={recursive:true,filter:p=>!/(^|\/)(\.env[^/]*|launch|server)(\/|$)/.test(p)&&! /\.(md|py)$/.test(p)};
 fs.cpSync(path.join(root,'prints',dir),path.join(out,'prints',dir),options);
 fs.cpSync(path.join(root,'prints',dir),path.join(out,'public/prints',dir),options);
}
for(const name of fs.readdirSync(path.join(root,'prints/server')).filter(n=>n.endsWith('.cjs')))copy(path.join(root,'prints/server',name),path.join(out,'prints/server',name));
for(const name of ['print-editor.js','prints.js','print-places.js','print-webhook.js','print-review.js','print-shipping.js','track-click.js','track-open.js','print-campaign-event.js'])copy(path.join(root,'api',name),path.join(out,'api',name));
// Publish only current campaign files, never historical generated mockups.
const campaign='output/maui-memories-carousel-v1', campaignOut=path.join(out,'public/prints/campaigns/maui-memories');
for(const name of ['index.html','cards.json','card-copy.csv','copy.txt'])copy(path.join(root,campaign,name),path.join(campaignOut,name));
for(const card of require(path.join(root,campaign,'cards.json')).cards)copy(path.join(root,campaign,card.image),path.join(campaignOut,card.image));
require('./lib/editor-snapshot.cjs').build(out);
const configPath=path.join(out,'vercel.json'),config=JSON.parse(fs.readFileSync(configPath));
// New activation is explicit. Later shop releases preserve already-live checkout.
if(process.argv.includes('--live-review-checkout')&&process.argv.includes('--disable-checkout'))throw Error('Choose one checkout release mode.');
const liveReviewCheckout=process.argv.includes('--live-review-checkout')||(!process.argv.includes('--disable-checkout')&&config.env.PRINTS_MODE==='live'&&config.env.PRINTS_ALLOW_LIVE_ORDERS==='true');
config.env={...config.env,PRINTS_MODE:liveReviewCheckout?'live':'disabled',PRINTS_ALLOW_LIVE_ORDERS:String(liveReviewCheckout),PRINTS_ALLOW_DIGITAL_ORDERS:'false',PRINTS_ALLOW_CANVAS_ORDERS:'false',PRINTS_REQUIRE_REVIEW:'true',PRINTS_LIVE_CITIES:'maui'};
fs.writeFileSync(configPath,JSON.stringify(config,null,2)+'\n');
const homePath=path.join(out,'public/index.html');
fs.writeFileSync(homePath,require('./lib/home-gallery.cjs').rewrite(fs.readFileSync(homePath,'utf8')));
let preserved=0;
for(const [name,hash] of manifest.sourceFiles.filter(([name])=>name.startsWith('public/')&&!name.startsWith('public/prints/')&&name!=='public/index.html')){
 if(sha(path.join(out,name))!==hash)throw Error('Game or non-shop production file changed: '+name);
 preserved++;
}
function checkPublic(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,item.name);if(/^(server|launch|\.env.*|\.vercel)$/.test(item.name))throw Error('Private content in public output: '+p);if(item.isDirectory())checkPublic(p);}}
checkPublic(path.join(out,'public'));
console.log('Staged '+manifest.sourceFiles.length+' verified production sources at '+out+'. Preserved '+preserved+' non-shop public files.');
console.log(liveReviewCheckout?'Maui paper/framed checkout enabled; mandatory owner review, digital and canvas disabled.':'Print ordering disabled.');
console.log('Deploy a candidate with --prod --skip-domain and verify before promotion.');
