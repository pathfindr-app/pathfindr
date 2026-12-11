'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {seed}=require('./dashboard-catalog.cjs');
const statuses=new Set(['next','working','review','done','blocked']);
function createStore({root,dataDir}){
 fs.mkdirSync(dataDir,{recursive:true,mode:0o700});fs.mkdirSync(path.join(dataDir,'uploads'),{recursive:true,mode:0o700});
 const file=path.join(dataDir,'state.json');let data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):seed();
 if(data.version<3){const fresh=seed();for(const t of fresh.tasks)if(!data.tasks.some(old=>old.id===t.id))data.tasks.push(t);data.refs={...fresh.refs,...data.refs};for(const id of ['database-capacity','signup-email']){const t=data.tasks.find(t=>t.id===id),source=fresh.tasks.find(t=>t.id===id);if(t&&!t.approval){t.summary=source.summary;t.refs=source.refs;}}data.version=3;}
 const accountProof=path.join(root,'output/launch-readiness-20261031/supabase-dashboard-audit.json');
 if(fs.existsSync(accountProof)){const facts=JSON.parse(fs.readFileSync(accountProof,'utf8'));data.audit.supabasePlan=facts.plan;data.audit.compute=facts.compute;data.audit.organizationUsage=facts.organizationUsage;data.audit.customSmtpEnabled=facts.authEmail.customSmtpEnabled;data.audit.smtpHost=facts.authEmail.host;for(const id of ['database-capacity','signup-email']){const t=data.tasks.find(t=>t.id===id);if(t)t.checks[0].done=true;}}
 for(const task of data.tasks)if(task.status==='working'){task.status='review';task.runError='The dashboard restarted. Check the existing work before continuing.';}
 const changed=()=>{data.revision++;data.updatedAt=new Date().toISOString();const tmp=file+'.tmp';fs.writeFileSync(tmp,JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(tmp,file);};
 const activity=(text,taskId)=>{data.activity.unshift({id:crypto.randomUUID(),at:new Date().toISOString(),text,taskId});data.activity=data.activity.slice(0,100);};
 const get=id=>{const t=data.tasks.find(t=>t.id===id);if(!t)throw Object.assign(Error('Work item not found.'),{status:404});return t;};
 function safeFile(ref){
  if(!ref?.path||/\.(env|pem|key|sqlite|db)$/.test(ref.path)||ref.path.split(/[\\/]/).some(x=>x.startsWith('.')&&x!=='.github')||/credentials|secrets|auth\.json|prints\/launch|prints\/server/i.test(ref.path))throw Error('This file is private or is not linked in the workspace.');
  const candidate=path.resolve(root,ref.path);if(!candidate.startsWith(root+path.sep))throw Error('File must be inside this project.');
  const real=fs.realpathSync(candidate);if(!real.startsWith(fs.realpathSync(root)+path.sep))throw Error('Linked file points outside this project.');
  return real;
 }
 function fingerprint(task){return crypto.createHash('sha256').update(JSON.stringify({title:task.title,summary:task.summary,checks:task.checks,refs:task.refs.map(id=>{const r=data.refs[id];try{return[id,crypto.createHash('sha256').update(fs.readFileSync(safeFile(r))).digest('hex')]}catch{return[id,r?.url||'missing']}})})).digest('hex');}
 function snapshot(){const view=structuredClone(data);for(const t of view.tasks){t.approvalStale=!!(t.approval&&t.approval.fingerprint!==fingerprint(t));if(t.approvalStale&&t.status==='done')t.status='review';}return view;}
 function mutate(action){const previous=structuredClone(data);try{action(data);changed();return snapshot();}catch(error){data=previous;throw error;}}
 function patch(id,body){const t=get(id);if(body.revision!==data.revision)throw Object.assign(Error('This workspace changed. Review the latest version and try again.'),{status:409});
  return mutate(()=>{
   if(body.check){const c=t.checks.find(c=>c.id===body.check.id);if(!c||typeof body.check.done!=='boolean')throw Error('Unknown check.');c.done=body.check.done;t.approval=null;if(t.status==='done')t.status='review';}
   if(body.note!==undefined){if(typeof body.note!=='string'||!body.note.trim()||body.note.length>6000)throw Error('Write a note of up to6000 characters.');t.notes.push({text:body.note.trim(),at:new Date().toISOString()});}
   if(body.status){if(!statuses.has(body.status)||body.status==='done')throw Error('Use Approve work to finish an item.');t.status=body.status;t.approval=null;}
   if(body.approve){if(t.checks.some(c=>!c.done))throw Error('Finish the acceptance checks before approving this work.');const blocked=t.dependencies.find(id=>{const d=get(id);return d.status!=='done'||d.approval&&d.approval.fingerprint!==fingerprint(d)});if(blocked)throw Error('First finish: '+get(blocked).title);t.approval={at:new Date().toISOString(),fingerprint:fingerprint(t)};t.status='done';activity('Approved: '+t.title,t.id);}
   t.updatedAt=new Date().toISOString();
  });
 }
 function add(body){if(typeof body.title!=='string'||!body.title.trim()||body.title.length>120||!data.areas.some(a=>a.id===body.area))throw Error('Choose a bucket and a title of up to120 characters.');
  const id=crypto.randomUUID();mutate(()=>{data.tasks.unshift({id,area:body.area,title:body.title.trim(),summary:String(body.summary||'').slice(0,3000),status:'next',priority:'later',checks:[{id:id+'-review',label:'Review the completed work',done:false}],refs:[],dependencies:[],notes:[],messages:[],approval:null,updatedAt:new Date().toISOString()});activity('Added: '+body.title,id);});return get(id);
 }
 function registerFile(task,filePath){let rel;try{rel=path.relative(fs.realpathSync(root),fs.realpathSync(path.resolve(root,filePath)))}catch{return;}const ref={path:rel,label:rel};try{safeFile(ref)}catch{return;}const id='file-'+crypto.createHash('sha256').update(rel).digest('hex').slice(0,16);data.refs[id]=ref;if(!task.refs.includes(id))task.refs.push(id);}
 changed();
 return {get data(){return data},get,changed,activity,snapshot,mutate,patch,add,safeFile,fingerprint,registerFile,file};
}
module.exports={createStore};
