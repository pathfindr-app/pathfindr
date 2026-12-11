'use strict';
const crypto=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const {createEditorStore}=require('../prints/server/editor-store.cjs');
let store;
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Content-Type-Options','nosniff');
 const reply=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data));};
 if(req.method!=='POST')return reply(405,{error:'Use POST.'});
 const origin=process.env.PRINTS_ORIGIN||'https://www.pathfindr.world';
 if(req.headers.origin!==origin)return reply(403,{error:'Open the editor on the production site.'});
 try{
  if(Number(req.headers['content-length'])>800000)return reply(413,{error:'Review is too large.'});
  store ||= createEditorStore({db:createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})});
  if(req.headers['x-editor-sync-key']){
   const supplied=Buffer.from(String(req.headers['x-editor-sync-key'])),expected=Buffer.from(process.env.PRINTS_EDITOR_SYNC_KEY||'');
   if(expected.length<32||supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected))return reply(403,{error:'Invalid sync credential.'});
   return reply(200,await store.exportReviews());
  }
  const user=await store.authorize(req.headers.authorization?.replace(/^Bearer /,''));
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!body||JSON.stringify(body).length>800000)return reply(400,{error:'Invalid editor request.'});
  return reply(200,await store.execute(body,user));
 }catch(e){return reply(e.status||500,{error:e.status?e.message:'The editor could not complete that request. Your draft remains on this device.'});}
};
