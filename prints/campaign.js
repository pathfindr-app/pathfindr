/* First-party campaign measurement for owned email launches. */
(()=>{'use strict';
 const allowedCampaign=/^[a-zA-Z0-9_-]{1,100}$/,allowedCid=/^[a-zA-Z0-9_.:@-]{1,128}$/;
 const params=new URLSearchParams(location.search),storeKey='pathfindr-print-campaign-v1';
 const picked={};
 for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']){const value=params.get(key);if(value&&allowedCampaign.test(value))picked[key]=value;}
 if(params.get('cid')&&allowedCid.test(params.get('cid')))picked.cid=params.get('cid');
 if(params.get('code')?.trim().toUpperCase()==='MAHALO20')picked.coupon='MAHALO20';
 let campaign={};
 try{campaign=JSON.parse(sessionStorage.getItem(storeKey)||'{}')||{};}catch{}
 campaign={...campaign,...picked};
 if(Object.keys(campaign).length)try{sessionStorage.setItem(storeKey,JSON.stringify(campaign));}catch{}
 const active=()=>campaign.utm_campaign||campaign.cid||campaign.coupon;
 const payload=(event,extra={})=>({
  event,
  campaign:campaign.utm_campaign||extra.campaign,
  cid:campaign.cid,
  coupon:campaign.coupon,
  path:location.pathname+location.search,
  params:{utm_source:campaign.utm_source,utm_medium:campaign.utm_medium,utm_content:campaign.utm_content},
  ...extra
 });
 function send(event,extra){
  // Count every storefront page load. Other funnel events remain campaign-only,
  // so ordinary browsing does not create an engagement profile.
  if(event!=='page_view'&&!active())return;
  const body=JSON.stringify(payload(event,extra));
  if(navigator.sendBeacon)navigator.sendBeacon('/api/print-campaign-event',new Blob([body],{type:'application/json'}));
  else fetch('/api/print-campaign-event',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
 }
 function extend(href,extra={}){
  const url=new URL(href,location.origin);
  const carry={utm_source:campaign.utm_source,utm_medium:campaign.utm_medium,utm_campaign:campaign.utm_campaign,utm_content:campaign.utm_content,cid:campaign.cid,code:campaign.coupon,...extra};
  for(const [key,value]of Object.entries(carry))if(value&&!url.searchParams.has(key))url.searchParams.set(key,value);
  return url.pathname+url.search+url.hash;
 }
 function wireLinks(){
  if(!active())return;
  document.querySelectorAll('a[href^="/prints"]').forEach(link=>{
   link.href=extend(link.getAttribute('href'));
   if(/builder|islands/.test(link.pathname||link.href))link.addEventListener('click',()=>send('start_custom_map',{link:link.textContent.trim().slice(0,80)}),{once:true});
  });
 }
 let maxScroll=0,start=performance.now(),sentDepth=0;
 function depth(){
  const doc=document.documentElement,scrollable=Math.max(1,doc.scrollHeight-innerHeight);
  maxScroll=Math.max(maxScroll,Math.round(scrollY/scrollable*100));
  if(maxScroll>=sentDepth+25){sentDepth=Math.floor(maxScroll/25)*25;send('scroll_depth',{scroll_depth:sentDepth});}
 }
 addEventListener('scroll',depth,{passive:true});
 addEventListener('pagehide',()=>send('engagement',{duration_ms:performance.now()-start,scroll_depth:maxScroll}));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')send('engagement',{duration_ms:performance.now()-start,scroll_depth:maxScroll});});
 function showCouponBanner(){
  if(!campaign.coupon||!document.body||typeof document.createElement!=='function'||document.getElementById?.('print-coupon-banner'))return;
  const bar=document.createElement('div');
  bar.id='print-coupon-banner';
  bar.setAttribute('role','status');
  bar.style.cssText='background:#284d3d;color:#fffdf5;font:500 13px/1.4 system-ui,-apple-system,sans-serif;padding:8px 16px;display:flex;align-items:center;justify-content:center;gap:12px;text-align:center';
  const msg=document.createElement('span');
  msg.textContent='Code '+campaign.coupon+' applied · 20% off your custom map at checkout';
  const close=document.createElement('button');
  close.type='button';close.textContent='×';close.setAttribute('aria-label','Dismiss discount notice');
  close.style.cssText='background:none;border:0;color:#fffdf5;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;min-height:24px';
  close.onclick=()=>bar.remove();
  bar.append(msg,close);
  document.body.prepend(bar);
 }
 document.addEventListener('DOMContentLoaded',()=>{wireLinks();showCouponBanner();send('page_view');if(campaign.coupon)send('coupon_seen');});
 window.PrintCampaign={send,extend,coupon:()=>campaign.coupon||'',attribution:()=>({utm_source:campaign.utm_source,utm_medium:campaign.utm_medium,utm_campaign:campaign.utm_campaign,utm_content:campaign.utm_content})};
})();
