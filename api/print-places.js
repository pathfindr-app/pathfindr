'use strict';
const places=require('../prints/server/places.cjs');
module.exports=async function(req,res){
  res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
  const send=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data));};
  if(req.method!=='POST')return send(405,{error:'Use POST.'});
  if(req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(403,{error:'Open search from Print Studio.'});
  try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!body||JSON.stringify(body).length>(['spellcheck','proofread'].includes(body.action)?12000:2048))return send(400,{error:'Invalid place request.'});
    if(body.action==='search')return send(200,{results:await places.search(body.query,body.island)});
    if(['research','assist','spellcheck','proofread'].includes(body.action)){const ai=require('../prints/server/place-research.cjs'),options={requestKey:String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim()};return send(200,body.action==='research'?await ai.research(body.place,body.island,options):await ai[body.action](body,options));}
    if(body.action==='map')return send(200,{map:await places.map(body.location)});
    return send(400,{error:'Unknown place action.'});
  }catch(e){return send(502,{error:e.message||'This place could not load. Try again.'});}
};
