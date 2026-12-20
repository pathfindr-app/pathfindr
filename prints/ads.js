/* Advertising measurement. Strict opt-in: honors Global Privacy Control, Do Not Track, PathfindrConsent, and explicit user opt-in. */
(()=>{ 'use strict';
 const consentKey='pathfindr-ads-consent-v1',pixel='2536987270098224';
 let enabled=false,initialized=false,queue=[],context=null;
 const campaign={};
 for(const key of ['utm_source','utm_medium','utm_campaign','utm_content']){
  const value=new URLSearchParams(location.search).get(key);
  if(value&&/^[a-zA-Z0-9_-]{1,100}$/.test(value))campaign[key]=value;
 }
 try{
  if(Object.keys(campaign).length){
   const prev=JSON.parse(sessionStorage.getItem('pathfindr-ad-attribution')||'{}')||{};
   sessionStorage.setItem('pathfindr-ad-attribution',JSON.stringify({...prev,...campaign}));
  }
 }catch{}
 const isNative=()=>Boolean(window.Capacitor?.isNativePlatform?.());
 const blocked=()=>isNative()||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 const stored=()=>{
  try{
   if(window.PathfindrConsent){
    const st=window.PathfindrConsent.getState();
    if(st.isMinor||st.gpcApplied)return 'no';
    if(st.decided)return st.advertising?'yes':'no';
   }
  }catch{}
  try{return localStorage.getItem(consentKey);}catch{return null;}
 };
 const cookieVal=(name)=>{const m=String(document.cookie||'').match(new RegExp('(?:^|; )'+name+'=([^;]*)'));return m?decodeURIComponent(m[1]):'';};
 function activate(){
  if(enabled||blocked()||stored()!=='yes')return;
  // Receipt credentials and OAuth tokens must never be visible to any Meta code.
  const query=new URLSearchParams(location.search);
  if(query.has('token')||query.has('code')||query.has('access_token')||query.has('refresh_token')||/access_token|refresh_token|error_description|type=recovery/i.test(location.hash))return;
  enabled=true;
  if(initialized){window.fbq('consent','grant');for(const job of queue.splice(0))job();return;}
  const clean=new URL(location.href);
  for(const key of [...clean.searchParams.keys()]){
   if(!['island','product','edition','theme','size','format','frame','fbclid'].includes(key))clean.searchParams.delete(key);
  }
  if(clean.searchParams.has('fbclid')&&!/^[a-zA-Z0-9_.-]{1,500}$/.test(clean.searchParams.get('fbclid')))clean.searchParams.delete('fbclid');
  clean.hash='';
  history.replaceState(null,'',clean.pathname+clean.search);
  initialized=true;
  const f=window.fbq=function(){f.callMethod?f.callMethod.apply(f,arguments):f.queue.push(arguments);};
  if(!window._fbq)window._fbq=f;f.push=f;f.loaded=true;f.version='2.0';f.queue=[];
  f('set','autoConfig',false,pixel);f('init',pixel);f('consent','grant');
  const script=document.createElement('script');script.async=true;script.src='https://connect.facebook.net/en_US/fbevents.js';document.head.append(script);
  f('track','PageView');for(const job of queue.splice(0))job();
 }
 function run(job){if(enabled)job();else if(!blocked()&&stored()!=='no')queue.push(job);}
 function product(island,edition){
  if(!/^(maui|oahu|kauai|hawaii|molokai|lanai|niihau|kahoolawe|ibiza)$/.test(island||''))return;
  if(!/^(atlas|map|[a-z0-9-]{3,64})$/.test(edition||''))return;
  context={content_ids:[island+'_'+edition],content_type:'product'};
  run(()=>window.fbq('track','ViewContent',context));
 }
 let customizedSent=false;
 function customize(details={}){
  if(customizedSent||!context)return;
  customizedSent=true;
  const payload={...context};
  if(Number.isFinite(details.value)&&details.value>0){payload.value=details.value;payload.currency='USD';}
  run(()=>window.fbq('track','CustomizeProduct',payload));
 }
 function checkout(details={}){
  if(!context)return;
  const payload={...context};
  if(Number.isFinite(details.value)&&details.value>0){payload.value=details.value;payload.currency='USD';}
  run(()=>window.fbq('track','InitiateCheckout',payload));
 }
 function purchase(p){
  if(!p||typeof p.eventId!=='string'||!/^print_[a-f0-9]{32}$/.test(p.eventId)||!Number.isFinite(p.value)||p.value<=0||p.currency!=='USD')return;
  run(()=>{
   const key='pathfindr-conversion-'+p.eventId;
   try{if(localStorage.getItem(key))return;}catch{}
   window.fbq('track','Purchase',{value:p.value,currency:p.currency,content_ids:p.content_ids,content_type:'product'},{eventID:p.eventId});
   try{localStorage.setItem(key,'sent');}catch{}
  });
 }
 function choose(value){
  try{localStorage.setItem(consentKey,value);}catch{}
  try{
   if(window.PathfindrConsent){
    window.PathfindrConsent.setConsent({decided:true,advertising:value==='yes'});
   }
  }catch{}
  if(value==='yes')activate();
  else{queue=[];if(window.fbq)window.fbq('consent','revoke');enabled=false;}
  document.getElementById('print-ads-choice')?.remove();
 }
 function preferences(){
  if(document.getElementById('print-ads-choice'))return;
  const box=document.createElement('section');box.id='print-ads-choice';box.setAttribute('aria-label','Advertising privacy');
  box.style.cssText='position:fixed;bottom:16px;right:16px;left:auto;max-width:360px;width:calc(100% - 32px);padding:14px 16px;background:#fffaf1;color:#273f34;border:1px solid #b5b9ae;border-radius:6px;box-shadow:0 6px 24px #0002;z-index:9999;font:13.5px/1.45 system-ui';
  const text=document.createElement('p');text.style.cssText='margin:0 0 10px';
  text.textContent='Allow optional Meta advertising measurement cookies used to see which ads lead to visits and purchases? Your map memories and birth details are never shared.';
  box.append(text);
  for(const [label,value] of [['Decline','no'],['Allow','yes']]){
   const b=document.createElement('button');b.textContent=label;
   b.style.cssText='padding:7px 14px;margin-right:8px;cursor:pointer;border:1px solid #284d3d;border-radius:4px;background:transparent;color:#273f34';
   b.onclick=()=>choose(value);box.append(b);
  }
  document.body.append(box);
 }
 function attribution(){
  const out={};
  try{Object.assign(out,JSON.parse(sessionStorage.getItem('pathfindr-ad-attribution')||'{}')||{});}catch{}
  if(enabled){
   out.adsConsent=true;
   const fbp=cookieVal('_fbp'),fbc=cookieVal('_fbc');
   if(fbp&&/^[a-zA-Z0-9_.-]{1,120}$/.test(fbp))out.fbp=fbp;
   if(fbc&&/^[a-zA-Z0-9_.-]{1,200}$/.test(fbc))out.fbc=fbc;
  }
  return out;
 }
 window.PrintAds={product,customize,checkout,purchase,preferences,attribution};
 const button=document.createElement('button');button.textContent='Your Privacy Choices';button.style.cssText='display:block;margin:16px auto;padding:7px 12px;font:12px system-ui';
 button.onclick=()=>window.PathfindrConsent?window.PathfindrConsent.showPreferences({mode:'settings'}):preferences();
 document.body.append(button);
 if(window.PathfindrConsent?.onChange){
  window.PathfindrConsent.onChange((st)=>{
   if(st.advertising&&!st.gpcApplied&&!st.isMinor)activate();
   else{queue=[];if(window.fbq)window.fbq('consent','revoke');enabled=false;}
  });
 }
 if(!blocked()){
  const current=stored();
  if(current==='yes')activate();
  else if(current===null&&!window.PathfindrConsent)preferences();
 }
})();
