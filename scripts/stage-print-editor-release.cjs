/* Infrastructure-only release: product artwork and pending design reviews are not published. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]);
const baseline=JSON.parse(fs.readFileSync(path.join(root,'prints/launch/production-baseline.json')));
if(fs.existsSync(out)&&fs.readdirSync(out).length)throw Error('Use an empty directory.');
const sha=p=>crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex');
for(const [name,hash,source]of baseline.sourceFiles){if(path.isAbsolute(name)||name.includes('..')||sha(source)!==hash)throw Error('Invalid or changed production snapshot: '+name);}
for(const [name,,source]of baseline.sourceFiles){const dest=path.join(out,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);}
const publicFiles=['review.html','review.js','review.css','review-cloud.js','editor-catalog.json'];
const allowed=new Set(['public/prints/editor-snapshot.js','prints/editor-snapshot.js']);
for(const name of publicFiles)for(const prefix of ['public/prints/','prints/']){const file=prefix+name;allowed.add(file);fs.copyFileSync(path.join(root,'prints',name),path.join(out,file));}
for(const file of ['api/print-editor.js','prints/server/editor-store.cjs','prints/server/editor-recovery.json']){allowed.add(file);fs.copyFileSync(path.join(root,file),path.join(out,file));}
require('./lib/editor-snapshot.cjs').build(out);
for(const [name,hash]of baseline.sourceFiles)if(!allowed.has(name)&&!name.startsWith('public/prints/editor-artwork/')&&!name.startsWith('prints/editor-artwork/')&&sha(path.join(out,name))!==hash)throw Error('Non-editor production file changed: '+name);
fs.mkdirSync(path.join(out,'.vercel'));fs.writeFileSync(path.join(out,'.vercel/project.json'),JSON.stringify({orgId:'team_fptUQFiIyAloFOhREMxZieJV',projectId:'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he',projectName:'pathfindralpha'}));
console.log('Editor staged. Every existing non-editor production file is byte-identical; pending artwork edits remain unpublished.');
