const {test}=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/prints.js');
test('public availability fails closed and exposes only enabled islands and formats',async()=>{
 const keys=['PRINTS_MODE','PRINTS_ORIGIN','PRODIGI_API_KEY','STRIPE_SECRET_KEY','PRINTS_STRIPE_WEBHOOK_SECRET','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','PRINTS_LIVE_CITIES','PRINTS_ALLOW_LIVE_ORDERS','PRINTS_ALLOW_DIGITAL_ORDERS','PRINTS_ALLOW_CANVAS_ORDERS'];
 const before=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const read=async()=>{let payload,status;await handler({method:'GET',url:'/api/prints?action=availability'},{setHeader(){},set statusCode(v){status=v;},end(v){payload=JSON.parse(v);}});assert.equal(status,200);return payload;};
 try{
  process.env.PRINTS_MODE='disabled';assert.deepEqual(await read(),{available:false,cities:[],digital:false,physical:false,canvas:false,heavens:false,products:['heavens_tarot','heavens_poster','heavens_tee','studio_relief']});
  Object.assign(process.env,{PRINTS_MODE:'live',PRINTS_ORIGIN:'https://www.pathfindr.world',PRODIGI_API_KEY:'private-fixture',STRIPE_SECRET_KEY:'sk_live_fixture',PRINTS_STRIPE_WEBHOOK_SECRET:'private-fixture',SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'private-fixture',PRINTS_LIVE_CITIES:'maui',PRINTS_ALLOW_LIVE_ORDERS:'true',PRINTS_ALLOW_DIGITAL_ORDERS:'false'});
  const result=await read();assert.deepEqual(result,{available:true,cities:['maui'],digital:false,physical:true,canvas:false,heavens:true,products:['heavens_tarot','heavens_poster','heavens_tee','studio_relief']});assert.ok(!JSON.stringify(result).includes('private-fixture'));
  process.env.PRINTS_ALLOW_CANVAS_ORDERS='true';assert.equal((await read()).canvas,true);
  process.env.PRINTS_ALLOW_LIVE_ORDERS='false';assert.equal((await read()).canvas,false);
  delete process.env.PRODIGI_API_KEY;assert.equal((await read()).available,false);
 }finally{for(const key of keys){if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];}}
});
