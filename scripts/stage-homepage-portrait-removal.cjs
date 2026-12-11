'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]);
const baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json')));
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty release directory.');
for(const [name,hash,source]of baseline.sourceFiles){if(path.isAbsolute(name)||name.split('/').includes('..')||crypto.createHash('sha1').update(fs.readFileSync(source)).digest('hex')!==hash)throw Error('Invalid baseline '+name);}
for(const [name,,source]of baseline.sourceFiles){const dest=path.join(out,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);}
const file=path.join(out,'public/index.html'),before=fs.readFileSync(file,'utf8');
const matches=before.match(/<img\b[^>]*class="bio-portrait"[^>]*>/g);
if(matches?.length!==1||!matches[0].includes('/portrait.jpg'))throw Error('Expected one owner portrait in live homepage.');
fs.writeFileSync(file,before.replace(matches[0],''));
const css=path.join(out,'public/site.css');fs.appendFileSync(css,'\n/* Owner prefers the biography without a portrait. */\n.maker-bio .intro-bio{grid-template-columns:1fr}\n');
fs.mkdirSync(path.join(out,'.vercel'),{recursive:true});fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
console.log('Staged portrait removal; all other production source files preserved.');
