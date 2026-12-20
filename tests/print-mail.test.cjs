const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{verify,forward}=require('../prints/server/mail.cjs');
test('mail webhook requires an authentic recent raw-body signature',()=>{const key=crypto.randomBytes(32),secret='whsec_'+key.toString('base64'),raw=JSON.stringify({type:'email.received'}),stamp=String(Math.floor(Date.now()/1000)),id='msg_test';const headers={'svix-id':id,'svix-timestamp':stamp,'svix-signature':'v1,'+crypto.createHmac('sha256',key).update(id+'.'+stamp+'.'+raw).digest('base64')};assert.equal(verify(raw,headers,secret).type,'email.received');assert.throws(()=>verify(raw+' ',headers,secret),/signature/);assert.throws(()=>verify(raw,{...headers,'svix-timestamp':'1'},secret),/timestamp/);assert.throws(()=>verify(raw,{...headers,'svix-signature':'v1,bad'},secret),/signature/);});
test('inbound mail forwards privacy@, hello@, help@, and printshop@ aliases to pathfindr.game@gmail.com',async()=>{
 const origFetch=global.fetch,origKey=process.env.PRINTS_RESEND_KEY,origRecv=process.env.PRINTS_RESEND_RECEIVING_KEY;
 process.env.PRINTS_RESEND_KEY='re_test';process.env.PRINTS_RESEND_RECEIVING_KEY='re_recv';
 try{
  for(const [alias,expectedPrefix] of [['privacy@pathfindr.world','[Privacy] '],['hello@pathfindr.world','[Pathfindr] '],['help@pathfindr.world','[Printshop] ']]){
   let sentBody=null;
   global.fetch=async(url,opts)=>{
    if(String(url).includes('/emails/receiving/'))return{ok:true,json:async()=>({to:[alias],from:'user@example.com',subject:'Test Inquiry',text:'Hello'})};
    sentBody=JSON.parse(opts.body);return{ok:true,json:async()=>({id:'sent_1'})};
   };
   const res=await forward({type:'email.received',data:{email_id:'11111111-1111-4111-8111-111111111111'}});
   assert.equal(res.id,'sent_1');
   assert.deepEqual(sentBody.to,['pathfindr.game@gmail.com']);
   assert.equal(sentBody.subject,expectedPrefix+'Test Inquiry');
  }
 }finally{global.fetch=origFetch;process.env.PRINTS_RESEND_KEY=origKey;process.env.PRINTS_RESEND_RECEIVING_KEY=origRecv;}
});
