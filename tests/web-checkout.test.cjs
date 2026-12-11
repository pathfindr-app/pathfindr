const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('web Checkout redirects to its server URL without Stripe.js and returns to the actual game entry',async()=>{
 for(const pathname of ['/','/game']){
  let payload;const env={document:{addEventListener(){}},window:{location:{origin:'https://example.invalid',pathname}},PathfindrConfig:{supabase:{url:'https://db.example.invalid',anonKey:'test'},stripe:{priceId:'price_test'}},PathfindrAuth:{currentUser:{email:'test@example.invalid'}},console:{log(){},error(){}},fetch:async(url,opts)=>{payload=JSON.parse(opts.body);return{ok:true,json:async()=>({url:'https://checkout.example.invalid/session'})};}};
  vm.runInNewContext(fs.readFileSync('payments.js','utf8')+';globalThis.payments=PathfindrPayments;',env);
  const result=await env.payments.purchaseStripe();assert.equal(result.success,true);assert.equal(env.window.location.href,'https://checkout.example.invalid/session');assert.equal(payload.successUrl,'https://example.invalid'+pathname+'?purchase=success');assert.equal(payload.cancelUrl,'https://example.invalid'+pathname+'?purchase=cancelled');assert.equal(env.window.Stripe,undefined);
 }
});
