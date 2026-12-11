'use strict';
// Local owner workspace. Never include this server or its private runtime data in public output.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const {createStore}=require('./lib/dashboard-store.cjs'),{createAgent}=require('./lib/dashboard-agent.cjs');
function createDashboard({root=path.resolve(__dirname,'..'),dataDir=process.env.PATHFINDR_DASHBOARD_DATA_DIR||path.join(os.homedir(),'Library/Application Support/Pathfindr/dashboard'),port=Number(process.env.PATHFINDR_DASHBOARD_PORT||4176),agentFactory=createAgent}={}){
 const token=crypto.randomBytes(32).toString('hex'),store=createStore({root,dataDir}),agent=agentFactory({root,dataDir,store});
 const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 const read=async(req,max=12000000)=>{let bytes=0;const chunks=[];for await(const c of req){bytes+=c.length;if(bytes>max)throw Object.assign(Error('This upload is too large.'),{status:413});chunks.push(c)}return JSON.parse(Buffer.concat(chunks).toString()||'{}')};
 let health=null,healthPending=null;
 const cityCache=new Map();
 function catalog(){
  const dir=path.join(root,'data/cities'),cities=[],refs={};if(!fs.existsSync(dir))return{cities,refs};
  for(const name of fs.readdirSync(dir)){if(!/^[a-z0-9-]+\.js$/.test(name))continue;const f=path.join(dir,name),stat=fs.statSync(f),stamp=stat.mtimeMs+':'+stat.size;let entry=cityCache.get(name);
   if(entry?.stamp!==stamp){const fd=fs.openSync(f,'r'),buffer=Buffer.alloc(Math.min(16000,stat.size));try{fs.readSync(fd,buffer,0,buffer.length,0)}finally{fs.closeSync(fd)}const head=buffer.toString();if(!head.startsWith('window.PathfindrCityPacks'))continue;const field=key=>{const m=head.match(new RegExp('"'+key+'":("(?:[^"\\\\]|\\\\.)*")'));return m?JSON.parse(m[1]):null};entry={stamp,id:field('id')||name.slice(0,-3),name:field('name')||name,sourceTimestamp:field('sourceTimestamp'),bytes:stat.size,path:'data/cities/'+name,refId:'city-'+name.slice(0,-3)};cityCache.set(name,entry);}
   cities.push(entry);refs[entry.refId]={path:entry.path,label:'Package source: '+entry.name};
  }return{cities,refs};
 }
 async function checkHealth(){if(health&&Date.now()-health.checkedAt<60000)return health;if(healthPending)return healthPending;
  healthPending=(async()=>{const checks=await Promise.all([['Game','https://www.pathfindr.world/game'],['Print shop','https://www.pathfindr.world/prints']].map(async([name,url])=>{try{const start=Date.now(),r=await fetch(url,{signal:AbortSignal.timeout(8000)});await r.body?.cancel();return{name,url,status:r.status,ok:r.ok,ms:Date.now()-start}}catch{return{name,url,status:null,ok:false}}}));health={checkedAt:Date.now(),checks};healthPending=null;return health})();return healthPending;
 }
 function state(){const current=store.snapshot(),maps=catalog();return{...current,refs:{...current.refs,...maps.refs},cities:maps.cities,agent:{...agent.status,active:agent.active},storage:'Saved on this Mac',health};}
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try{
   const hosts=new Set(['localhost:'+port,'127.0.0.1:'+port]);if(!hosts.has(req.headers.host))return json(res,403,{error:'This dashboard is available only on this computer.'});
   const url=new URL(req.url,'http://'+req.headers.host);
   if(!['GET','HEAD'].includes(req.method)&&(req.headers.origin!=='http://'+req.headers.host||req.headers['x-pathfindr-token']!==token))return json(res,403,{error:'Refresh the dashboard before making changes.'});
   if(url.pathname==='/api/bootstrap'&&req.method==='GET')return json(res,200,{...state(),token});
   if(url.pathname==='/api/state'&&req.method==='GET')return json(res,200,state());
   if(url.pathname==='/api/health'&&req.method==='GET')return json(res,200,await checkHealth());
   if(url.pathname==='/api/tasks'&&req.method==='POST'){const t=store.add(await read(req,50000));return json(res,201,{taskId:t.id,...state()})}
   if(url.pathname.startsWith('/api/tasks/')&&req.method==='PATCH'){const id=url.pathname.split('/').pop();store.patch(id,await read(req,50000));return json(res,200,state())}
   if(url.pathname==='/api/capacity'&&req.method==='POST'){const b=await read(req,5000);const fields={monthlyVisitors:[1,100000000],playsPerVisitor:[1,100],signupPercent:[0,100],peakConcurrent:[1,10000000]};for(const[k,[min,max]]of Object.entries(fields))if(!Number.isFinite(b[k])||b[k]<min||b[k]>max)throw Error('Enter a valid capacity scenario.');store.mutate(d=>{for(const k of Object.keys(fields))d.capacity[k]=b[k]});return json(res,200,state())}
   if(url.pathname==='/api/agent/send'&&req.method==='POST'){const b=await read(req,50000);const result=await agent.send(b.taskId,b);return json(res,202,{...state(),...result})}
   if(url.pathname==='/api/agent/connect'&&req.method==='POST'){await agent.connect();return json(res,200,state())}
   if(url.pathname==='/api/agent/stop'&&req.method==='POST'){await agent.interrupt();return json(res,200,state())}
   if(url.pathname==='/api/agent/respond'&&req.method==='POST'){await agent.respond(await read(req,50000));return json(res,200,state())}
   if(url.pathname==='/api/upload'&&req.method==='POST'){
    const b=await read(req),match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.data||'');if(!match)throw Error('Attach a PNG, JPEG or WebP screenshot.');const bytes=Buffer.from(match[2],'base64');if(bytes.length>8000000)throw Error('Screenshots must be under8MB.');
    const id=crypto.randomUUID(),dest=path.join(dataDir,'uploads',id+'.png');await require('sharp')(bytes,{limitInputPixels:24000000}).rotate().resize({width:2400,height:2400,fit:'inside',withoutEnlargement:true}).png().toFile(dest);fs.chmodSync(dest,0o600);return json(res,201,{id,name:String(b.name||'Screenshot').slice(0,100),url:'/api/attachment?id='+id});
   }
   if(url.pathname==='/api/attachment'&&req.method==='GET'){const id=url.searchParams.get('id');if(!/^[a-f0-9-]{36}$/.test(id||''))throw Error('Screenshot not found.');const f=path.join(dataDir,'uploads',id+'.png');res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'private,no-store'});fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res);return;}
   if(url.pathname==='/api/file'&&req.method==='GET'){
    const id=url.searchParams.get('ref'),ref=store.data.refs[id]||catalog().refs[id],f=store.safeFile(ref),stat=fs.statSync(f),ext=path.extname(f).toLowerCase(),meta={path:ref.path,absolutePath:f,line:ref.line||1};
    if(['.png','.jpg','.jpeg','.webp','.pdf'].includes(ext))return json(res,200,{...meta,kind:ext==='.pdf'?'pdf':'image',url:'/api/asset?ref='+encodeURIComponent(id)});
    if(stat.size>3000000)return json(res,200,{...meta,kind:'large',content:'This file is too large for the inline preview. Reveal the actual file in Finder to inspect it.'});
    const content=fs.readFileSync(f,'utf8');return json(res,200,{...meta,kind:'text',content,hash:crypto.createHash('sha256').update(content).digest('hex')});
   }
   if(url.pathname==='/api/asset'&&req.method==='GET'){const id=url.searchParams.get('ref'),ref=store.data.refs[id]||catalog().refs[id],f=store.safeFile(ref),type={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf'}[path.extname(f).toLowerCase()];if(!type)throw Error('Use the source viewer for this file.');res.writeHead(200,{'Content-Type':type,'Cache-Control':'private,no-store'});fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res);return;}
   if(url.pathname==='/api/reveal'&&req.method==='POST'){const b=await read(req,5000),f=store.safeFile(store.data.refs[b.ref]||catalog().refs[b.ref]);spawn('/usr/bin/open',['-R',f],{stdio:'ignore'}).on('error',()=>{});return json(res,200,{revealed:true})}
   if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Method not supported.'});
   const staticFiles={'/':'dashboard/index.html','/dashboard':'dashboard/index.html','/dashboard/':'dashboard/index.html','/dashboard/dashboard.css':'dashboard/dashboard.css','/dashboard/dashboard.js':'dashboard/dashboard.js','/engine/palette.css':'engine/palette.css'};
   const route=staticFiles[url.pathname]||(/^\/dashboard\/fonts\/[a-z0-9.-]+\.(ttf|woff2|txt)$/.test(url.pathname)?url.pathname.slice(1):null);if(!route)return json(res,404,{error:'Not found.'});
   const f=path.join(root,route),mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.ttf':'font/ttf','.woff2':'font/woff2','.txt':'text/plain'};res.writeHead(200,{'Content-Type':mime[path.extname(f)],'Cache-Control':'no-cache'});if(req.method==='HEAD')res.end();else fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res);
  }catch(e){if(!res.headersSent)json(res,e.status||400,{error:e.message||'The request could not be completed.'});else res.destroy();}
 });
 server.on('close',()=>agent.close());return {server,store,agent,start:()=>new Promise(resolve=>server.listen(port,'127.0.0.1',()=>{port=server.address().port;agent.connect();resolve(server)}))};
}
if(require.main===module){const app=createDashboard();let printServer=null;
 app.start().then(async()=>{console.log('Pathfindr dashboard: http://localhost:'+app.server.address().port+'/dashboard/');if(process.env.PATHFINDR_DASHBOARD_PRINTS==='0')return;
  try{const r=await fetch('http://127.0.0.1:4175/studio/',{signal:AbortSignal.timeout(1000)});await r.body?.cancel();if(r.ok)return;console.warn('Print workspace port is occupied; its existing server was left unchanged.');}
  catch{printServer=spawn(process.execPath,[path.join(__dirname,'print-studio-server.cjs')],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PRINT_STUDIO_PORT:'4175'},stdio:['ignore','ignore','pipe']});printServer.on('error',()=>console.warn('The print workspace could not start. The dashboard is still available.'));printServer.stderr.on('data',()=>{});}
 });
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{app.agent.close();printServer?.kill('SIGTERM');app.server.close(()=>process.exit(0))});
}
module.exports={createDashboard};
