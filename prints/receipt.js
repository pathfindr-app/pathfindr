'use strict';
const params=new URLSearchParams(location.search);
let credentials={id:params.get('id'),token:params.get('token')};
try{if(credentials.id&&credentials.token)sessionStorage.setItem('pathfindr-receipt',JSON.stringify(credentials));else credentials=JSON.parse(sessionStorage.getItem('pathfindr-receipt')||'null')||credentials;}catch{}
history.replaceState(null,'',location.pathname);
let verifiedPurchase=null;
function recordPurchase(p){if(!p)return;window.PrintAds?.purchase(p);try{const k='pathfindr-va-purchase-'+p.eventId;if(!localStorage.getItem(k)){window.va?.('event','print_purchase',{content_id:p.content_ids?.[0]||'print',value:p.value,currency:p.currency});localStorage.setItem(k,'sent');}}catch{}}
window.addEventListener('load',()=>{if(verifiedPurchase)recordPurchase(verifiedPurchase);});
const statusText=document.getElementById('status'),downloadButton=document.getElementById('download');
document.getElementById('order').textContent=credentials.id?'Order '+credentials.id:'';
async function call(action){const response=await fetch('/api/prints?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials)});const data=await response.json();if(!response.ok)throw Error(data.error||'Your order could not be loaded. Please try again.');return data;}
async function refresh(){document.getElementById('refresh').disabled=true;try{const result=await call('status');statusText.textContent=result.message;downloadButton.hidden=!result.ready;document.getElementById('digital-help').hidden=!result.ready;
 const details=document.getElementById('summary');details.replaceChildren();document.getElementById('order-details').hidden=!result.summary;
 if(result.summary){const s=result.summary;for(const [name,value]of Object.entries({Island:s.island,Edition:s.edition,Size:s.size,Palette:s.palette,Format:s.format==='digital'?'Digital artwork':s.format==='framed'?'Framed print':s.format==='canvas'?'Wrapped canvas':'Art print',...(s.format==='canvas'?{Material:'38 mm canvas',Edges:'Solid palette color'}:s.format!=='digital'?{Paper:s.paper==='cotton'?'Hahnemühle cotton rag':'Fine art matte'}:{}),...(s.frame?{Frame:s.frame}:{}),'Total before tax':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(s.totalBeforeTax/100)})){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;details.append(dt,dd);}}
 document.getElementById('shipping-status').hidden=!!result.digital||!result.summary;const tracking=document.getElementById('tracking');tracking.replaceChildren();for(const shipment of result.tracking||[]){let url;try{url=new URL(shipment.url);if(url.protocol!=='https:')continue;}catch{continue;}const link=document.createElement('a');link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';link.textContent='Track your shipment'+(shipment.number?' · '+shipment.number:'');tracking.append(link);}if(!tracking.children.length)tracking.textContent='Tracking is not available yet. We’ll email you when your print ships.';
for(const [id,value]of [['order-art',result.artworkUrl],['stripe-receipt',result.receiptUrl]]){const el=document.getElementById(id);el.hidden=true;try{const u=new URL(value);if(u.protocol==='https:'){if(id==='order-art')el.src=u.href;else{el.href=u.href;el.target='_blank';el.rel='noopener noreferrer';}el.hidden=false;}}catch{}}
verifiedPurchase=result.purchase||null;if(verifiedPurchase)recordPurchase(verifiedPurchase);}catch(e){statusText.textContent=e.message;}finally{document.getElementById('refresh').disabled=false;}}
document.getElementById('refresh').onclick=refresh;
downloadButton.onclick=async()=>{downloadButton.disabled=true;try{const result=await call('download');const url=new URL(result.url);if(url.protocol!=='https:')throw Error('Download unavailable.');location.assign(url.href);}catch(e){statusText.textContent=e.message;}finally{downloadButton.disabled=false;}};
document.getElementById('support').href='mailto:help@pathfindr.world?subject='+encodeURIComponent('Print order '+(credentials.id||'help'));
refresh();
