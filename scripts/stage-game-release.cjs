'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]),baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json'))),sha=b=>crypto.createHash('sha1').update(b).digest('hex');
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty stage');
for(const[n,h,source]of baseline.sourceFiles){if(path.isAbsolute(n)||n.split('/').includes('..')||sha(fs.readFileSync(source))!==h)throw Error('Bad production snapshot '+n);const dest=path.join(out,n);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);}
const allowed=[];function put(local,dest){const p=path.join(out,dest);fs.mkdirSync(path.dirname(p),{recursive:true});fs.copyFileSync(path.join(root,local),p);allowed.push(dest);}
for(const f of ['game.js','styles.css','config.js','ads.js','payments.js','build-info.json'])put(f,'public/'+f);
function tree(dir){for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){const f=dir+'/'+e.name;if(e.isDirectory())tree(f);else if(/\.(?:js|css)$/.test(e.name)||(dir.startsWith('vendor')&&(/LICENSE/.test(e.name)||/manifest\.json$/.test(e.name))))put(f,'public/'+f);}}
tree('engine');tree('vendor');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/<head([^>]*)>/i,'<head$1><base href="/">');fs.writeFileSync(path.join(out,'public/game/index.html'),index);allowed.push('public/game/index.html');
for(const[n,h]of baseline.sourceFiles)if(!allowed.includes(n)&&sha(fs.readFileSync(path.join(out,n)))!==h)throw Error('Unrelated change '+n);
const config=JSON.parse(fs.readFileSync(path.join(out,'vercel.json')));if(config.outputDirectory!=='public'||config.env.PRINTS_REQUIRE_REVIEW!=='true'||config.env.PRINTS_ALLOW_LIVE_ORDERS!=='true')throw Error('Unexpected production contract');
fs.mkdirSync(path.join(out,'.vercel'),{recursive:true});fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
const manifest={baseline:baseline.deployment,stage:out,allowed,files:Object.fromEntries(allowed.map(n=>[n,sha(fs.readFileSync(path.join(out,n)))])),preserved:baseline.sourceFiles.filter(([n])=>!allowed.includes(n)).length};fs.writeFileSync(path.join(root,'output/game-production-20261031/stage.json'),JSON.stringify(manifest,null,2));console.log({overlaid:allowed.length,preserved:manifest.preserved,stage:out});
