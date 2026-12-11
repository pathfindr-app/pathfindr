/* Apply only the photography gallery to a freshly verified production snapshot. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]),draft=path.join(root,'prints/site-draft');
const baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json')));
const sha=file=>crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty release directory.');
for(const [name,hash,source] of baseline.sourceFiles){
 if(path.isAbsolute(name)||name.split('/').includes('..')||sha(source)!==hash)throw Error('Invalid production snapshot: '+name);
}
for(const [name,,source] of baseline.sourceFiles){const dest=path.join(out,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);}
const pub=path.join(out,'public'),homePath=path.join(pub,'index.html');
let home=fs.readFileSync(homePath,'utf8');
const panel=/<div id="panel-photography"[\s\S]*?(?=<div id="panel-game")/;
const updated=fs.readFileSync(path.join(draft,'index.html'),'utf8').match(panel)?.[0];
if(!updated||!panel.test(home))throw Error('Photography panel missing.');
home=home.replace(panel,updated).replaceAll('Underwater Photography','Photography').replace('island maps, underwater photography,','island maps, photography,');
if(!home.includes('src="/photography.js"'))home=home.replace('</head>','<link rel="stylesheet" href="/photography.css"><script src="/photography.js" defer></script></head>');
fs.writeFileSync(homePath,home);
const homeJs=path.join(pub,'home.js');
let js=fs.readFileSync(homeJs,'utf8');
if(!js.includes('updateGallery?.()'))js=js.replace('panels[index].updateGallery();','panels[index].updateGallery?.();');
if(!js.includes("if(!panel.querySelector('.gallery-track'))continue;"))js=js.replace('for(const panel of panels){',"for(const panel of panels){\n if(!panel.querySelector('.gallery-track'))continue;");
fs.writeFileSync(homeJs,js);
const names=['photography.html','photography.css','photography.js',...fs.readdirSync(draft).filter(n=>/^photography-.*\.(jpg|png)$/.test(n)||/-thumb\.jpg$/.test(n))];
for(const name of names){fs.copyFileSync(path.join(draft,name),path.join(pub,name));if(name.endsWith('.html'))fs.writeFileSync(path.join(pub,name),fs.readFileSync(path.join(pub,name),'utf8').replace('<meta name="robots" content="noindex,nofollow">',''));}
const allowed=new Set(['public/index.html','public/home.js',...names.map(n=>'public/'+n)]);
for(const [name,hash] of baseline.sourceFiles)if(!allowed.has(name)&&sha(path.join(out,name))!==hash)throw Error('Unrelated production file changed: '+name);
fs.mkdirSync(path.join(out,'.vercel'),{recursive:true});fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
console.log('Photography staged; every other production source is byte-identical.');
