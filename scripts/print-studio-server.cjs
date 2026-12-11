'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),places=require('../api/print-places.js'),trackClick=require('../api/track-click.js'),trackOpen=require('../api/track-open.js'),campaignEvent=require('../api/print-campaign-event.js');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.md':'text/plain; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.wav':'audio/wav','.mp3':'audio/mpeg','.mp4':'video/mp4','.pdf':'application/pdf'};
const port=Number(process.env.PRINT_STUDIO_PORT||4175);
http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/api/studio/launch')return require('./lib/studio-launch.cjs').handle(req,res,root,port);
    if(url.pathname==='/api/studio/reviews'){
      const file=path.join(root,'studio','reviews.json');
      if(req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(fs.readFileSync(file));return;}
      const allowed=new Set(['127.0.0.1:'+port,'localhost:'+port]);
      if(req.method!=='POST'||!allowed.has(req.headers.host)||!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>100000){res.writeHead(413);res.end();return;}}
      try{
        const data=JSON.parse(body),products=data.products,statuses=new Set(['unreviewed','changes','reviewed']);
        if(!products||typeof products!=='object'||Array.isArray(products)||Object.keys(products).length>30)throw Error('Invalid product reviews.');
        for(const [key,value] of Object.entries(products))if(!/^[a-z]+:(atlas|map|curated)@(artwork|digital|print|framed|canvas)$/.test(key)||!value||typeof value!=='object'||['overall','layout','labels','options','wording'].some(field=>!statuses.has(value[field]))||typeof value.notes!=='string'||value.notes.length>3000||!Number.isFinite(Date.parse(value.updated)))throw Error('Invalid product review.');
        const saved={updated:new Date().toISOString(),products};const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(saved,null,2)+'\n');fs.renameSync(temp,file);
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({updated:saved.updated}));
      }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}return;
    }
    if(url.pathname==='/api/studio/board'){
      const file=path.join(root,'studio','board.json');
      if(req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(fs.readFileSync(file));return;}
      const allowed=new Set(['127.0.0.1:'+port,'localhost:'+port]);
      if(req.method!=='POST'||!allowed.has(req.headers.host)||!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>150000){res.writeHead(413);res.end();return;}}
      try{
        const data=JSON.parse(body),lanes=new Set(['ideas','next','doing','review','done']);
        if(!Array.isArray(data.tasks)||data.tasks.length>250||data.tasks.some(t=>typeof t.id!=='string'||t.id.length>80||typeof t.title!=='string'||!t.title.trim()||t.title.length>120||typeof t.area!=='string'||t.area.length>60||typeof t.detail!=='string'||t.detail.length>1200||!lanes.has(t.lane)))throw Error('Invalid work card.');
        const saved={updated:new Date().toISOString(),tasks:data.tasks.map(t=>({id:t.id,title:t.title.trim(),area:t.area.trim(),lane:t.lane,detail:t.detail.trim()}))};
        const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(saved,null,2)+'\n');fs.renameSync(temp,file);
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({updated:saved.updated}));
      }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}return;
    }
    if(url.pathname==='/api/studio/status'){
      if(req.method!=='GET'){res.writeHead(405);res.end();return;}
      const targets=[['Website','/'],['Print shop','/prints/'],['Game','/game'],['Print availability API','/api/prints?action=availability']];
      const checks=await Promise.all(targets.map(async([name,route])=>{try{const response=await fetch('https://www.pathfindr.world'+route,{method:'GET',signal:AbortSignal.timeout(6500),redirect:'follow'});const result={name,ok:response.ok,status:response.status};if(route.startsWith('/api/prints')&&response.ok){const data=await response.json();result.ordersAvailable=!!data.available;}return result;}catch{return {name,ok:false,status:null};}}));
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({checkedAt:new Date().toISOString(),checks}));return;
    }
    if(url.pathname==='/api/print-review/catalog'){
      if(req.method!=='GET'){res.writeHead(405);res.end();return;}
      const items=[];for(const name of fs.readdirSync(path.join(root,'prints','data'))){if(!name.endsWith('.json'))continue;try{const d=JSON.parse(fs.readFileSync(path.join(root,'prints','data',name)));if(d.name&&Array.isArray(d.bounds)&&d.bounds.length===4&&(d.landPolygons||d.roads&&d.labels))items.push({id:name.slice(0,-5),name:d.name,subtitle:d.subtitle||'',dataUrl:'/prints/data/'+name});}catch{}}
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(items));return;
    }
    if(url.pathname==='/api/print-review'){
      const allowed=new Set(['127.0.0.1:'+port,'localhost:'+port]);
      if(req.method!=='POST'||!allowed.has(req.headers.host)||req.headers.origin&&!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>25000000){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Review is too large.'}));return;}}
      try{const saved=await require('../prints/server/review-store.cjs').saveReview(root,JSON.parse(body));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(saved));}catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}return;
    }
    if(url.pathname==='/api/print-places'){
      let body='';for await(const chunk of req){body+=chunk;if(body.length>12000){res.writeHead(413);res.end();return;}}
      try{req.body=JSON.parse(body||'{}');}catch{res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Invalid request.'}));return;}
      // Opt-in local development relay uses the live print service's shared cache and budgets.
      if(process.env.PRINTS_ASSISTANCE_ORIGIN==='https://www.pathfindr.world'&&['research','assist','spellcheck'].includes(req.body.action)){
        try{const upstream=await fetch(process.env.PRINTS_ASSISTANCE_ORIGIN+'/api/print-places',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req.body),signal:AbortSignal.timeout(55000)});res.writeHead(upstream.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(await upstream.text());}catch{res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Writing assistance could not connect. Your writing is unchanged; try again in a moment.'}));}return;
      }
      return places(req,res);
    }
    if(url.pathname==='/api/track-click')return trackClick(req,res);
    if(url.pathname==='/api/track-open')return trackOpen(req,res);
    if(url.pathname==='/api/print-campaign-event'){
      let body='';for await(const chunk of req){body+=chunk;if(body.length>20000){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Campaign event is too large.'}));return;}}
      try{req.body=JSON.parse(body||'{}');}catch{res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Invalid request.'}));return;}
      return campaignEvent(req,res);
    }
    if(url.pathname==='/api/prints'&&req.method==='GET'&&url.searchParams.get('action')==='availability'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({available:false,cities:[],digital:false,physical:false,canvas:false}));return;}
    if(url.pathname==='/api/prints'){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Print ordering opens soon. Save or download your design for now.'}));return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const pathname=decodeURIComponent(url.pathname),parts=pathname.split('/');
    if(parts.some(p=>p.startsWith('.')||p==='node_modules'||p==='server')||pathname.startsWith('/api/')){res.writeHead(403);res.end();return;}
    let file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return;}
    if(pathname.startsWith('/prints/')&&!path.extname(file)&&fs.existsSync(file+'.html'))file+='.html';
    if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`Print Studio: http://localhost:${port}/prints/`));
