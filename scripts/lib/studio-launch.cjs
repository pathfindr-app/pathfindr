'use strict';
const fs=require('node:fs'),path=require('node:path');
function validate(data){
 const string=(v,max=2000)=>typeof v==='string'&&v.length<=max;
 const metric=v=>v===null||(Number.isFinite(v)&&v>=0);
 const url=v=>v===''||(()=>{try{return new URL(v).protocol==='https:'}catch{return false}})();
 if(!data||!Array.isArray(data.posts)||data.posts.length!==10||!data.ads)throw Error('Expected ten channel records and one campaign.');
 const ids=new Set();
 for(const p of data.posts){
  if(!['premade','rainfall'].includes(p.asset)||!['Facebook','Instagram','TikTok','X','Reddit'].includes(p.channel)||p.id!==p.asset+'-'+p.channel.toLowerCase()||ids.has(p.id))throw Error('Invalid channel record.');ids.add(p.id);
  if(!['draft','review','scheduled','published'].includes(p.status)||!['url','publishedAt','window','source','notes'].every(k=>string(p[k]))||!url(p.url)||!['reach','saves','clicks'].every(k=>metric(p[k])))throw Error('Invalid post details.');
  if(p.status==='published'&&(!p.url||!p.publishedAt))throw Error('Published posts need a URL and date.');
  if(p.publishedAt&&!/^\d{4}-\d{2}-\d{2}$/.test(p.publishedAt))throw Error('Use a publication date.');
  if(['reach','saves','clicks'].some(k=>p[k]!==null)&&(!p.window.trim()||!p.source.trim()))throw Error('Metrics need a reporting window and source.');
 }
 const a=data.ads;
 if(!['unverified','draft','active','paused','completed'].includes(a.status)||!['account','campaignUrl','window','source','notes'].every(k=>string(a[k]))||!url(a.campaignUrl)||!['spend','impressions','clicks','purchases','revenue'].every(k=>metric(a[k])))throw Error('Invalid campaign details.');
 if(['spend','impressions','clicks','purchases','revenue'].some(k=>a[k]!==null)&&(!a.window.trim()||!a.source.trim()))throw Error('Ad metrics need a reporting window and source.');
 return {updated:new Date().toISOString(),posts:data.posts,ads:a};
}
async function handle(req,res,root,port){
 const file=path.join(root,'studio/launch.json');
 if(req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(fs.readFileSync(file));return;}
 if(req.method!=='POST'||!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)||!['http://localhost:'+port,'http://127.0.0.1:'+port].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
 let body='';for await(const chunk of req){body+=chunk;if(body.length>80000){res.writeHead(413);res.end();return;}}
 try{const saved=validate(JSON.parse(body));fs.writeFileSync(file+'.tmp',JSON.stringify(saved,null,2)+'\n');fs.renameSync(file+'.tmp',file);res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(saved));}
 catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
}
module.exports={validate,handle};
