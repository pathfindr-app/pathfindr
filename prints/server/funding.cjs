'use strict';
const crypto=require('node:crypto');
// A durable mutex serializes cumulative card limits. It deliberately does not
// expire: an ambiguous network result requires reconciliation, not more credit.
function createFunding({db,env=process.env,fetcher=fetch}) {
 return async function authorize(order) {
  if(order.mode!=='live')return;
  if(['heavens_tee','heavens_tarot'].includes(order?.design?.heavensProduct))return;
  const amount=order.supplier_budget;
  if(!Number.isSafeInteger(amount)||amount<=0||amount>order.total)throw Error('Supplier allowance is not covered by this paid order.');
  if(!env.PRIVACY_API_KEY||!env.PRIVACY_PRODIGI_CARD_TOKEN)throw Error('Fulfillment payment card is not configured.');
  const owner=crypto.randomUUID();
  const cap=Number(env.PRINTS_FUNDING_CAP_CENTS||250000);
  const baseline=Math.max(0,Math.round(Number(env.PRINTS_FUNDING_BASELINE_CENTS||0)));
  const reserved=await db.rpc('reserve_print_funding',{p_owner:owner,p_order:order.id,p_amount:amount,p_cap:cap});
  if(reserved.error||!Number.isSafeInteger(reserved.data))throw Error('Fulfillment funding needs retry or reconciliation.');
  const limit=reserved.data+baseline;
  if(limit>cap)throw Error('Fulfillment funding cap reached.');
  const response=await fetcher('https://api.privacy.com/v1/cards/'+encodeURIComponent(env.PRIVACY_PRODIGI_CARD_TOKEN),{method:'PATCH',headers:{Authorization:env.PRIVACY_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({spend_limit:limit,spend_limit_duration:'FOREVER',state:'OPEN'}),signal:AbortSignal.timeout(15000)});
  // Do not release the mutex on timeout, invalid reply, or uncertain outcome.
  if(!response.ok)throw Error('Privacy allowance update needs reconciliation.');
  const result=await response.json(),card=result.data||result;
  if(card.token!==env.PRIVACY_PRODIGI_CARD_TOKEN||card.state!=='OPEN'||card.spend_limit!==limit)throw Error('Privacy allowance could not be verified.');
  const done=await db.rpc('release_print_funding',{p_owner:owner});
  if(done.error||done.data!==true)throw Error('Funding mutex release needs reconciliation.');
 };
}
module.exports={createFunding};
