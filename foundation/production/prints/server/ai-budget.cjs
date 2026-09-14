'use strict';
// Conservative per-request allowances, not a replacement for provider billing limits.
const crypto=require('node:crypto');
function createBudget({env=process.env,db,now=()=>new Date()}={}){
 let localMonth='',localSpent=0;const hourly=new Map();
 function client(){if(db)return db;if(!env.SUPABASE_URL||!env.SUPABASE_SERVICE_ROLE_KEY)return null;db=require('@supabase/supabase-js').createClient(env.SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});return db;}
 async function reserve(action,requestKey='local'){
  // Spelling and grammar checks are temporarily exempt from shop usage quotas.
  if(action==='spellcheck')return;
  const cents=action==='research'?5:['spellcheck','polish'].includes(action)?1:0,limit=Number(env.PRINTS_AI_MONTHLY_ALLOWANCE_CENTS||1000);
  if(!cents||!Number.isInteger(limit)||limit<0||limit>10000)throw Error('AI assistance is unavailable until its usage allowance is configured.');
  const key=crypto.createHmac('sha256',env.PRINTS_OPENAI_API_KEY||'local').update(String(requestKey)).digest('hex'),connection=client();
  if(connection){const r=await connection.rpc('reserve_print_ai',{p_key:key,p_cents:cents,p_limit:limit});if(r.error||r.data!==true)throw Error('AI assistance has reached its usage allowance. You can keep editing by hand.');return;}
  if(env.VERCEL||env.NODE_ENV==='production')throw Error('AI assistance is waiting for its shared usage controls. You can keep editing by hand.');
  const date=now(),month=date.toISOString().slice(0,7),hour=date.toISOString().slice(0,13);
  if(month!==localMonth){localMonth=month;localSpent=0;}for(const [k,v]of hourly)if(v.hour!==hour)hourly.delete(k);
  const count=hourly.get(key)?.count||0;
  if(count>=20||localSpent+cents>limit)throw Error('AI assistance has reached its usage allowance. You can keep editing by hand.');
  localSpent+=cents;hourly.set(key,{hour,count:count+1});
 }
 return {reserve,async claim(key){const c=client();if(!c)return true;const r=await c.rpc('claim_print_place_research',{p_key:key});if(r.error)throw Error('Place research is waiting for its shared controls.');return r.data===true;},async release(key){const c=client();if(c)await c.from('print_place_research_locks').delete().eq('key',key);},async get(key){const c=client();if(!c)return null;const r=await c.from('print_place_facts').select('value,expires_at').eq('key',key).maybeSingle();return !r.error&&r.data&&new Date(r.data.expires_at)>now()?r.data.value:null;},async put(key,value){const c=client();if(c){const r=await c.from('print_place_facts').upsert({key,value,expires_at:new Date(now().getTime()+90*86400000).toISOString()});if(r.error)throw Error('Place information could not be saved to the shared library.');}}};
}
module.exports={createBudget};
