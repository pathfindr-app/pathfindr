'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),run=path.join(root,'output/prepared-demo-20261105'),out=path.join(run,'stage'),baseline=JSON.parse(fs.readFileSync(path.join(run,'verified-baseline.json'))),sha=b=>crypto.createHash('sha1').update(b).digest('hex');
const patch=require('./lib/prepared-game-patch.cjs');
// Rebuild only this task-owned staging directory; no dirty workspace files are copied wholesale.
fs.rmSync(out,{recursive:true,force:true});
for(const [n,h,source] of baseline.sourceFiles){if(sha(fs.readFileSync(source))!==h)throw Error('Production snapshot changed '+n);const p=path.join(out,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.copyFileSync(source,p);}
const allowed=[];function write(n,bytes){const p=path.join(out,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,bytes);allowed.push(n);}
write('public/game.js',patch(fs.readFileSync(path.join(out,'public/game.js'),'utf8')));
for(const f of ['prepared-maps.js','prepared-catalog.js','prepared-catalog.css'])write('public/engine/'+f,fs.readFileSync(path.join(root,'engine',f)));
let city=fs.readFileSync(path.join(out,'public/engine/city-scene.js'),'utf8');city=city.replace('        const key=keyFor(location);',"        if(window.PathfindrPreparedCatalog||location.packId)return Promise.reject(Error('Prepared map unavailable.'));\n        const key=keyFor(location);");write('public/engine/city-scene.js',city);
let shared=fs.readFileSync(path.join(out,'public/engine/share-game.js'),'utf8');shared=shared.replace('        const resolved=checked.rounds.map', '        await window.PathfindrPreparedCatalog?.hydrate(checked.maps);\n        const resolved=checked.rounds.map').replace('        processRoadData(prepared.data);','        await processRoadData(prepared.data);');write('public/engine/share-game.js',shared);
write('public/engine/share-data.js',fs.readFileSync(path.join(out,'public/engine/share-data.js'),'utf8').replace('packId:string(m.packId,60)','packId:string(m.packId,160)'));
const release=JSON.parse(fs.readFileSync(path.join(run,'release-descriptor.json')));
write('public/data/prepared-release.js','window.PathfindrPreparedRelease='+JSON.stringify(release)+';\n');
for(const obj of [release.manifest,...release.entries])write('public'+obj.url,fs.readFileSync(path.join(root,obj.url)));
let html=fs.readFileSync(path.join(out,'public/game/index.html'),'utf8');
html=html.replace('</head>','<link rel="stylesheet" href="engine/prepared-catalog.css?v=20261105"></head>');
html=html.replace(/(<script src="game\.js\?v=)[^"]+/, '$1prepared-20261105');
html=html.replace(/(<script src="engine\/(?:city-scene|share-data|share-game)\.js\?v=)[^"]+/g,'$1prepared-20261105');
html=html.replace(/(<script src="game\.js\?[^\"]+"><\/script>)/,'$1\n    <script src="data/prepared-release.js?v=20261105"></script>\n    <script src="engine/prepared-maps.js?v=20261105"></script>\n    <script src="engine/prepared-catalog.js?v=20261105"></script>');
write('public/game/index.html',html);
let info=JSON.parse(fs.readFileSync(path.join(out,'public/build-info.json')));info.id='pathfindr-prepared-maps-20261105.58';write('public/build-info.json',JSON.stringify(info,null,2)+'\n');
// Only static asset caching changes; live payment/review settings and all functions remain identical.
let config=JSON.parse(fs.readFileSync(path.join(out,'vercel.json')));config.headers||=[];config.headers.push({source:'/data/city-packages/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]});write('vercel.json',JSON.stringify(config,null,2)+'\n');
for(const [n,h]of baseline.sourceFiles)if(!allowed.includes(n)&&sha(fs.readFileSync(path.join(out,n)))!==h)throw Error('Unrelated source changed '+n);
fs.mkdirSync(path.join(out,'.vercel'),{recursive:true});fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
fs.writeFileSync(path.join(run,'stage-manifest.json'),JSON.stringify({baseline:baseline.deployment,stage:out,allowed,files:Object.fromEntries(allowed.map(n=>[n,sha(fs.readFileSync(path.join(out,n)))])),preserved:baseline.sourceFiles.filter(([n])=>!allowed.includes(n)).length},null,2));console.log({stage:out,changed:allowed.length,preserved:baseline.sourceFiles.length-allowed.filter(n=>baseline.sourceFiles.some(f=>f[0]===n)).length});
