'use strict';
const crypto=require('node:crypto');
const {validateReview}=require('./review-store.cjs');
const BUCKET='print-studio-reviews';
const fail=(status,message)=>Object.assign(Error(message),{status});
function compactReview(input){
 if(!input||JSON.stringify(input).length>750000)throw fail(413,'Review is too large. Export a copy and contact the studio.');
 const {previewSvg,...review}=input;
 try{validateReview({...review,previewSvg:'<svg xmlns="http://www.w3.org/2000/svg"/>'});}catch(e){throw fail(400,e.message);}
 if(!['8x10','12x16','18x24'].includes(review.design.size))throw fail(400,'Invalid print size.');
 return review;
}
function createEditorStore({db,env=process.env,now=()=>new Date(),uuid=()=>crypto.randomUUID()}){
 const owner=String(env.PRINTS_EDITOR_EMAIL||'').trim().toLowerCase();
 async function authorize(token){
  if(!owner)throw fail(503,'Private editor access is not configured.');
  if(!token)throw fail(401,'Sign in to open your editor.');
  const {data,error}=await db.auth.getUser(token);
  if(error||!data?.user)throw fail(401,'Your session expired. Sign in again.');
  if(!data.user.email_confirmed_at||data.user.email?.toLowerCase()!==owner)throw fail(403,'This account does not have editor access.');
  return data.user;
 }
 let setup;
 async function initialize(){
  if(!setup)setup=(async()=>{
   const {data:bucket}=await db.storage.getBucket(BUCKET);
   if(bucket?.public)throw fail(503,'Editor storage must be private.');
   if(!bucket){const {error}=await db.storage.createBucket(BUCKET,{public:false,fileSizeLimit:1000000,allowedMimeTypes:['application/json']});if(error&&!/already|exists/i.test(error.message))throw fail(503,'Private editor storage could not be prepared.');}
   for(const item of require('./editor-recovery.json')){
    const r=item.review,key='reviews/'+r.catalogId+'-'+r.edition+'-'+r.design.size+'/'+item.id+'.json';
    const {error}=await db.storage.from(BUCKET).upload(key,JSON.stringify({...r,status:'submitted',recoveredFromLocal:true}),{contentType:'application/json',upsert:false});
    if(error&&!/already|duplicate|exists/i.test(error.message))throw fail(503,'Recovered reviews could not be preserved.');
   }
  })().catch(e=>{setup=null;throw e;});
  return setup;
 }
 const storage=db.storage.from(BUCKET);
 const folder=(city,edition,size)=>{if(!/^[-a-z0-9]{1,60}$/.test(city)||!['atlas','map','curated'].includes(edition)||edition==='curated'&&city!=='maui'||!['8x10','12x16','18x24'].includes(size))throw fail(400,'Invalid map selection.');return city+'-'+edition+'-'+size;};
 async function load(key){const {data,error}=await storage.download(key);if(error)throw fail(502,'Saved review could not be loaded.');return JSON.parse(await data.text());}
 async function list(prefix,limit=100){const {data,error}=await storage.list(prefix,{limit,sortBy:{column:'updated_at',order:'desc'}});if(error)throw fail(502,'Saved reviews could not be listed.');return data.filter(x=>x.name.endsWith('.json'));}
 async function execute(input,user){
  await initialize();
  const f=folder(input.catalogId,input.edition,input.size);
  if(input.action==='load'){
   const drafts=await list('drafts/'+f),reviews=await list('reviews/'+f);
   const all=[...drafts.map(x=>({...x,path:'drafts/'+f+'/'+x.name})),...reviews.map(x=>({...x,path:'reviews/'+f+'/'+x.name}))].sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
   return {review:all.length?await load(all[0].path):null};
  }
  if(!['draft','submit'].includes(input.action))throw fail(400,'Invalid editor action.');
  const review=compactReview(input.review);
  if(review.catalogId!==input.catalogId||review.edition!==input.edition||review.design.size!==input.size)throw fail(400,'Review does not match the selected map.');
  const savedAt=now().toISOString(),id=savedAt.replace(/[:.]/g,'-')+'-'+uuid();
  if(!/^[a-f0-9-]{36}$/.test(input.clientId||''))throw fail(400,'Invalid editor session.');
  const key=input.action==='submit'?'reviews/'+f+'/'+id+'.json':'drafts/'+f+'/'+input.clientId+'.json';
  const content={...review,savedAt,savedBy:user.id,status:input.action==='submit'?'submitted':'draft'};
  const {error}=await storage.upload(key,JSON.stringify(content),{contentType:'application/json',upsert:input.action==='draft',cacheControl:'0'});
  if(error)throw fail(502,'Cloud save failed. Your local draft is still available.');
  return {id,path:key,savedAt};
 }
 async function exportReviews(){
  await initialize();const reviews=[];
  const {data:folders,error}=await storage.list('reviews',{limit:1000});if(error)throw fail(502,'Could not list saved reviews.');if(folders.length===1000)throw fail(503,'Review sync requires pagination before release.');
  for(const f of folders){if(!f.name||f.name.includes('/'))continue;const rows=await list('reviews/'+f.name,1000);if(rows.length===1000)throw fail(503,'Review sync requires pagination before release.');for(const row of rows)reviews.push({id:row.name.replace(/\.json$/,''),review:await load('reviews/'+f.name+'/'+row.name)});}
  return {reviews};
 }
 return {authorize,execute,exportReviews};
}
module.exports={BUCKET,compactReview,createEditorStore};
