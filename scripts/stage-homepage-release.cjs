'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]),pub=path.join(out,'public'),draft=path.join(root,'prints/site-draft');
const game=fs.readFileSync(path.join(pub,'index.html'),'utf8');
fs.mkdirSync(path.join(pub,'game'),{recursive:true});
fs.writeFileSync(path.join(pub,'game/index.html'),game.replace(/<head([^>]*)>/i,'<head$1><base href="/">'));
const home=fs.readFileSync(path.join(draft,'index.html'),'utf8').replace('<meta name="robots" content="noindex,nofollow">','<meta name="description" content="Personal atlases, island maps, photography, and a game. Made with curiosity, based in Maui."><link rel="canonical" href="https://www.pathfindr.world/">').replace('</head>','<script src="/legacy-game-links.js"></script></head>');
fs.writeFileSync(path.join(pub,'index.html'),home);
for(const name of ['site.css','home.js','photography.html','photography.css','photography.js',...fs.readdirSync(draft).filter(n=>/\.(jpg|png)$/.test(n))]){
 const dest=path.join(pub,name);fs.copyFileSync(path.join(draft,name),dest);
 if(name==='photography.html')fs.writeFileSync(dest,fs.readFileSync(dest,'utf8').replace('<meta name="robots" content="noindex,nofollow">',''));
}
// Original root OAuth/share links must still open the preserved game.
fs.writeFileSync(path.join(pub,'legacy-game-links.js'),`(()=>{const q=new URLSearchParams(location.search);if(/^#(?:pf=|share=|access_token=|error=)/.test(location.hash)||['code','stream','autostart'].some(k=>q.has(k)))location.replace('/game'+location.search+location.hash);})();`);
const callback=path.join(pub,'auth-callback.html');fs.writeFileSync(callback,fs.readFileSync(callback,'utf8').replaceAll("window.location.href = '/' + hash","window.location.href = '/game' + hash").replaceAll('href="/"','href="/game"'));
const config=JSON.parse(fs.readFileSync(path.join(out,'vercel.json')));config.rewrites.push({source:'/game',destination:'/game/index.html'},{source:'/prints/hawaii',destination:'/prints/hawaii.html'});fs.writeFileSync(path.join(out,'vercel.json'),JSON.stringify(config,null,2));
fs.mkdirSync(path.join(out,'.vercel'),{recursive:true});fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectName:'pathfindralpha'}));
console.log('Homepage staged; production game preserved at /game with root asset resolution.');
