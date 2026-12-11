/* Additive owner test surface. Existing catalog, marketing artwork, APIs and order flags stay byte-identical. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||'/tmp/pathfindr-live-test-20261013');
const baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json'))),sha=b=>crypto.createHash('sha1').update(b).digest('hex');
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty staging directory');
const put=(file,bytes)=>{const dest=path.join(out,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes);};
for(const [name,hash,source]of baseline.sourceFiles){if(name.includes('..')||path.isAbsolute(name))throw Error('Unsafe baseline path');const bytes=fs.readFileSync(source);if(sha(bytes)!==hash)throw Error('Baseline mismatch: '+name);put(name,bytes);}
const prefix='public/prints/try/',added=[];
function add(name,bytes){put(prefix+name,bytes);added.push([prefix+name,sha(bytes)]);}
const files=fs.readdirSync(path.join(root,'prints')).filter(n=>/\.(js|css)$/.test(n));
for(const name of files){let text=fs.readFileSync(path.join(root,'prints',name),'utf8');
 text=text.replaceAll('/prints/data/','/prints/try/data/').replaceAll('/prints/builder','/prints/try/builder');
 // Keep test drafts separate from the customer's existing public-storefront drafts.
 text=text.replaceAll('pathfindr-print-','pathfindr-try-print-').replaceAll('`pathfindr-${','`pathfindr-try-${');
 text=text.replace(/\/prints\/([^/\"'`]+\.js)/g,'/prints/try/$1');
 if(name.endsWith('.css'))text=text.replaceAll("url('assets/","url('/prints/assets/").replaceAll('url("assets/','url("/prints/assets/');
 if(name==='preview-worker.js')text=text.replaceAll("'assets/","'/prints/assets/");
 add(name,text);
}
let html=fs.readFileSync(path.join(root,'prints/builder.html'),'utf8');
html=html.replace(/(src|href)="\/prints\/([^/"?]+\.(?:js|css))"/g,'$1="/prints/try/$2"');
html=html.replace('<head>','<head><meta name="robots" content="noindex,nofollow">');
html=html.replace('<body class="print-workspace">','<body class="print-workspace"><div role="status" style="padding:10px 20px;background:#eee9df;color:#263d32;font:14px system-ui">Live test · Customize your map and product preview. Checkout is not enabled yet. <a href="/prints/review">Open the label editor</a></div>');
// Marketing scripts do not run on the owner test surface.
html=html.replace(/<script src="\/prints\/(?:try\/)?(?:ads|ad-destination|campaign)\.js"(?: defer)?><\/script>/g,'');
add('builder.html',html);
function copyTree(dir){for(const item of fs.readdirSync(path.join(root,'prints',dir),{withFileTypes:true})){const name=dir+'/'+item.name;if(item.isDirectory())copyTree(name);else if(/\.(json|js)$/.test(name))add(name,fs.readFileSync(path.join(root,'prints',name)));}}
copyTree('data');
for(const [name,hash]of baseline.sourceFiles)if(sha(fs.readFileSync(path.join(out,name)))!==hash)throw Error('Existing production changed: '+name);
put('.vercel/project.json',JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
fs.writeFileSync(path.join(root,'output/live-storefront-test-2026-10-13/staged-files.json'),JSON.stringify({baseline:baseline.deployment,added,existingFilesUnchanged:baseline.sourceFiles.length,scope:'Additive owner functionality test; not a catalog/artwork release; payments disabled'},null,2));
console.log('Staged live test: '+added.length+' additions; '+baseline.sourceFiles.length+' existing production sources unchanged');
