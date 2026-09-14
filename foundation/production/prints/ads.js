/* Optional advertising measurement. No script or cookies before opt-in. */
(()=>{'use strict';
 const consentKey='pathfindr-ads-consent-v1',pixel='2536987270098224';
 let enabled=false,initialized=false,queue=[],context=null;
 const campaign={};for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']){const value=new URLSearchParams(location.search).get(key);if(value&&/^[a-zA-Z0-9_-]{1,100}$/.test(value))campaign[key]=value;}
 const blocked=()=>navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 const stored=()=>{try{return localStorage.getItem(consentKey);}catch{return null;}};
 function activate(){
  if(enabled||blocked()||stored()!=='yes')return;
  // Receipt credentials must be removed before any Meta code can run.
  const query=new URLSearchParams(location.search);
  if(query.has('token')||query.has('code')||query.has('access_token')||query.has('refresh_token')||/access_token|refresh_token|error_description|type=recovery/i.test(location.hash))return;
  enabled=true;
  try{if(Object.keys(campaign).length)sessionStorage.setItem('pathfindr-ad-attribution',JSON.stringify(campaign));}catch{}
  if(initialized){window.fbq('consent','grant');for(const job of queue.splice(0))job();return;}
  const clean=new URL(location.href);for(const key of [...clean.searchParams.keys()])if(!['island','product','theme','size','format','frame','fbclid'].includes(key))clean.searchParams.delete(key);if(clean.searchParams.has('fbclid')&&!/^[a-zA-Z0-9_.-]{1,500}$/.test(clean.searchParams.get('fbclid')))clean.searchParams.delete('fbclid');clean.hash='';history.replaceState(null,'',clean.pathname+clean.search);
  initialized=true;
  const f=window.fbq=function(){f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments);};
  if(!window._fbq)window._fbq=f;f.push=f;f.loaded=true;f.version='2.0';f.queue=[];
  f('set','autoConfig',false,pixel);f('init',pixel);f('consent','grant');
  const script=document.createElement('script');script.async=true;script.src='https://connect.facebook.net/en_US/fbevents.js';document.head.append(script);
  f('track','PageView');for(const job of queue.splice(0))job();
 }
 function run(job){if(enabled)job();else if(!blocked()&&stored()!=='no')queue.push(job);}
 function product(island,edition){
  if(!/^(maui|oahu|kauai|hawaii|molokai|lanai|niihau|kahoolawe)$/.test(island)||!['atlas','map'].includes(edition))return;
  context={content_ids:[island+'_'+edition],content_type:'product'};
  run(()=>window.fbq('track','ViewContent',context));
 }
 function checkout(){if(context)run(()=>window.fbq('track','InitiateCheckout',context));}
 function purchase(p){
  if(!p||typeof p.eventId!=='string'||!/^print_[a-f0-9]{32}$/.test(p.eventId)||!Number.isFinite(p.value)||p.value<=0||p.currency!=='USD')return;
  run(()=>{const key='pathfindr-conversion-'+p.eventId;try{if(localStorage.getItem(key))return;}catch{}
   window.fbq('track','Purchase',{value:p.value,currency:p.currency,content_ids:p.content_ids,content_type:'product'},{eventID:p.eventId});
   try{localStorage.setItem(key,'sent');}catch{}
  });
 }
 function choose(value){try{localStorage.setItem(consentKey,value);}catch{}if(value==='yes')activate();else{queue=[];if(window.fbq)window.fbq('consent','revoke');enabled=false;}document.getElementById('print-ads-choice')?.remove();}
 function preferences(){
  if(document.getElementById('print-ads-choice'))return;
  const box=document.createElement('section');box.id='print-ads-choice';box.setAttribute('aria-label','Advertising privacy');
  box.style.cssText='position:fixed;bottom:16px;left:16px;right:16px;max-width:490px;padding:20px;background:#fffaf1;color:#273f34;border:1px solid #b5b9ae;box-shadow:0 4px 24px #0002;z-index:9999;font:15px/1.5 system-ui';
  const text=document.createElement('p');text.textContent='Allow optional Meta advertising cookies to help us measure which ads lead to visits and purchases? Your map memories are never included.';box.append(text);
  for(const [label,value]of [['Decline','no'],['Allow','yes']]){const b=document.createElement('button');b.textContent=label;b.style.cssText='padding:9px 18px;margin-right:10px;cursor:pointer';b.onclick=()=>choose(value);box.append(b);}
  document.body.append(box);
 }
 function attribution(){if(!enabled)return {};try{return JSON.parse(sessionStorage.getItem('pathfindr-ad-attribution')||'{}');}catch{return {};}}
 window.PrintAds={product,checkout,purchase,preferences,attribution};
 const button=document.createElement('button');button.textContent='Advertising privacy';button.style.cssText='display:block;margin:16px auto;padding:7px 12px;font:12px system-ui';button.onclick=preferences;document.body.append(button);
 if(!blocked()){activate();if(!stored())preferences();}
})();
