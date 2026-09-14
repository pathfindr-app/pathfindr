// Private, task-specific file delivery. No storefront or order data is modified.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),{spawnSync}=require('child_process');
const {createClient}=require('@supabase/supabase-js');
const ROOT=path.resolve(__dirname,'../..'),OUT=path.join(ROOT,'output/atlas-texture-library-2026-09-06');
const PACK=path.join(ROOT,'output/atlas-texture-downloads-2026-09-06');fs.mkdirSync(PACK,{recursive:true});
const secrets=JSON.parse(fs.readFileSync(path.join(process.env.HOME,'.codex/pathfindr-prints-accounts.json')));
const db=createClient(secrets.supabase.url,secrets.supabase.serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const statePath=path.join(PACK,'delivery.json');
const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{delivery_id:crypto.randomUUID(),bucket:'creative-deliveries',created:new Date().toISOString(),archives:[]};
const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2),{mode:0o600});save();
const islands=['maui','oahu','kauai','hawaii','molokai','lanai','niihau','kahoolawe'];
const colors=['linen','survey','moss','coastal','pacific','terracotta','rosewood','dusk','india-ink','after-hours','blueprint','street-level'];
function complete(file){try{const stat=fs.statSync(file);if(stat.size<1000)return false;const fd=fs.openSync(file,'r'),buf=Buffer.alloc(12);fs.readSync(fd,buf,0,12,stat.size-12);fs.closeSync(fd);return buf.subarray(4,8).toString()==='IEND';}catch{return false;}}
function zip(name,files){
 const spec={root:OUT,out:path.join(PACK,name),files};
 const result=spawnSync('python3',['-c',`import sys,json,zipfile,pathlib
s=json.load(sys.stdin)
with zipfile.ZipFile(s['out'],'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 for f in s['files']:z.write(pathlib.Path(s['root'])/f,'Pathfindr-Atlas-Textures/'+f)
with zipfile.ZipFile(s['out']) as z:
 assert z.testzip() is None
`],{input:JSON.stringify(spec),encoding:'utf8'});
 if(result.status!==0)throw Error(result.stderr);
 return spec.out;
}
async function upload(file,key){
 const buffer=fs.readFileSync(file);
 for(let attempt=0;attempt<3;attempt++){
  const {error}=await db.storage.from(state.bucket).upload(key,buffer,{contentType:'application/zip',upsert:false});
  if(!error||/already exists|duplicate/i.test(error.message))return;
  if(attempt===2)throw Error(error.message);
  await new Promise(r=>setTimeout(r,3000));
 }
}
(async()=>{
 for(let i=0;i<islands.length;i++)for(const [j,layout] of ['personal-atlas','map-edition'].entries()){
  const id=islands[i],folder=`${String(i+1).padStart(2,'0')}-${id}/${String(j+1).padStart(2,'0')}-${layout}`;
  const files=colors.map((color,k)=>`${folder}/${id}__${layout}__${String(k+1).padStart(2,'0')}-${color}.png`);
  console.log('Waiting: '+folder);
  while(!files.every(f=>complete(path.join(OUT,f))))await new Promise(r=>setTimeout(r,4000));
  const groups=[[]];let bytes=0;
  for(const file of files){const size=fs.statSync(path.join(OUT,file)).size;if(bytes+size>44*1048576&&groups.at(-1).length){groups.push([]);bytes=0;}groups.at(-1).push(file);bytes+=size;}
  for(let k=0;k<groups.length;k++){
   const name=`${String(i+1).padStart(2,'0')}-${id}__${layout}${groups.length>1?'__part-'+(k+1):''}.zip`;
   if(state.archives.some(a=>a.filename===name))continue;
   const file=zip(name,groups[k]),key=`atlas-textures/${state.delivery_id}/${name}`;
   await upload(file,key);
   state.archives.push({map:id,layout,filename:name,key,count:groups[k].length,bytes:fs.statSync(file).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),files:groups[k]});save();
   console.log('Uploaded: '+name+' ('+(fs.statSync(file).size/1048576).toFixed(1)+' MB)');
  }
 }
 while(!fs.existsSync(path.join(OUT,'README.txt')))await new Promise(r=>setTimeout(r,3000));
 const catalogFiles=['README.txt','MAP-SOURCES.md','manifest.json',...fs.readdirSync(path.join(OUT,'00-contact-sheets')).map(x=>'00-contact-sheets/'+x)];
 const catalog=zip('00-catalog-and-contact-sheets.zip',catalogFiles),key=`atlas-textures/${state.delivery_id}/00-catalog-and-contact-sheets.zip`;
 await upload(catalog,key);state.catalog={filename:path.basename(catalog),key,bytes:fs.statSync(catalog).size};
 for(const item of [...state.archives,state.catalog]){
  const {data,error}=await db.storage.from(state.bucket).createSignedUrl(item.key,604800,{download:item.filename});
  if(error)throw Error(error.message);item.url=data.signedUrl;
 }
 state.expires_at=new Date(Date.now()+604800000).toISOString();save();
 console.log('DELIVERY READY: '+state.archives.length+' archives, '+state.archives.reduce((a,b)=>a+b.count,0)+' PNGs.');
})().catch(e=>{console.error(e);process.exitCode=1;});
