/* Private cloud saves. Full SVG previews stay out of autosave requests. */
(()=>{'use strict';
const local=['127.0.0.1','localhost'].includes(location.hostname),config=window.PrintAccountConfig;
const sessionKey='pathfindr-editor-session-v1',clientKey='pathfindr-editor-client-v1';
let session=null,timer,queued=null,saving=false,failed=false,inflight=null;
const status=document.getElementById('cloud-status'),panel=document.getElementById('editor-signin');
let clientId=sessionStorage.getItem(clientKey);if(!clientId){clientId=crypto.randomUUID();sessionStorage.setItem(clientKey,clientId);}
try{session=JSON.parse(localStorage.getItem(sessionKey)||'null');}catch{}
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('access_token')){session={access_token:fragment.get('access_token'),refresh_token:fragment.get('refresh_token'),expires_at:Date.now()+Number(fragment.get('expires_in')||3600)*1000};localStorage.setItem(sessionKey,JSON.stringify(session));history.replaceState(null,'',location.pathname+location.search);}
const show=message=>status.textContent=message;
async function token(){
 if(!session)throw Error('Sign in to save and resume across devices.');
 if(session.expires_at<Date.now()+60000){
  const r=await fetch(config.url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});const d=await r.json();if(!r.ok){session=null;panel.hidden=false;throw Error('Your session expired. Sign in again.');}session={...d,expires_at:Date.now()+d.expires_in*1000};localStorage.setItem(sessionKey,JSON.stringify(session));
 }
 return session.access_token;
}
async function request(action,review,selection){
 const r=await fetch('/api/print-editor',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await token()},body:JSON.stringify({action,clientId,catalogId:selection?.catalogId||review.catalogId,edition:selection?.edition||review.edition,size:selection?.size||review.design.size,...(review?{review}:{})})});const d=await r.json();if(!r.ok)throw Error(d.error||'Cloud save failed.');return d;
}
async function flush(){
 clearTimeout(timer);if(inflight){await inflight.catch(()=>{});if(!queued)return;}if(saving||!queued||!session||local)return;
 saving=true;const item=queued;queued=null;show('Saving to your private cloud…');
 try{inflight=request('draft',item);await inflight;failed=false;show('Saved to your private cloud.');}catch(e){failed=true;if(!queued)queued=item;show(e.message+' Export a copy if you need to close now.');}finally{saving=false;inflight=null;if(queued&&!failed)timer=setTimeout(flush,300);}
}
window.PrintReviewCloud={local,async load(selection){if(local||!session)return null;try{const d=await request('load',null,selection);panel.hidden=true;show('Private cloud connected.');return d.review;}catch(e){show(e.message);return null;}},schedule(review){if(local)return;queued=review;clearTimeout(timer);timer=setTimeout(flush,900);if(!session)show('Saved on this device. Sign in for cloud backup.');},async submit(review){if(!session)throw Error('Sign in before saving for implementation.');await flush();const saved=await request('submit',review);show('Saved for implementation. Your live products have not changed.');return saved;},flush};
panel.hidden=local||!!session;document.getElementById('editor-signout').hidden=local||!session;
show(local?'Local editor. Export or save before closing.':session?'Connecting to your private cloud…':'Sign in to save and resume across devices.');
document.getElementById('editor-signin-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const email=document.getElementById('editor-email').value.trim();const r=await fetch(config.url+'/auth/v1/otp?redirect_to='+encodeURIComponent(location.origin+'/prints/review'),{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({email,create_user:true})});if(!r.ok)throw Error('Could not send a sign-in link. Try again shortly.');show('Check your email for the sign-in link. Open it on this device.');}catch(e){show(e.message);}finally{button.disabled=false;}};
document.getElementById('editor-signout').onclick=()=>{localStorage.removeItem(sessionKey);session=null;panel.hidden=false;show('Signed out. Your cloud reviews are preserved.');};
window.addEventListener('online',()=>{failed=false;flush();});
window.addEventListener('beforeunload',e=>{if(!local&&(queued||saving)){e.preventDefault();e.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
})();
