'use strict';
const params=new URLSearchParams(location.search);
let credentials={id:params.get('id'),token:params.get('token')};
try{if(credentials.id&&credentials.token)sessionStorage.setItem('pathfindr-receipt',JSON.stringify(credentials));else credentials=JSON.parse(sessionStorage.getItem('pathfindr-receipt')||'null')||credentials;}catch{}
history.replaceState(null,'',location.pathname);
let verifiedPurchase=null;
function recordPurchase(p){if(!p)return;window.PrintAds?.purchase(p);try{const k='pathfindr-va-purchase-'+p.eventId;if(!localStorage.getItem(k)){window.va?.('event','print_purchase',{content_id:p.content_ids?.[0]||'print',value:p.value,currency:p.currency});window.PathfindrTelemetry?.track('receipt_purchase_verified',{content_id:p.content_ids?.[0]||'print',value_usd:p.value,currency:p.currency},{funnelStep:'purchased',urgent:true});localStorage.setItem(k,'sent');}}catch{}}
window.addEventListener('load',()=>{if(verifiedPurchase)recordPurchase(verifiedPurchase);});
const statusText=document.getElementById('status'),downloadButton=document.getElementById('download'),folioUnlockCard=document.getElementById('full-folio-unlock'),folioUnlockCta=document.getElementById('full-folio-cta');
document.getElementById('order').textContent=credentials.id?'Order '+credentials.id:'';
function safeFullFolioUrl(raw){const fallback='/heavens/?checkout=success&unlock=full_folio';if(typeof raw!=='string'||!raw.trim())return fallback;try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&u.pathname.startsWith('/heavens'))return u.pathname+u.search+u.hash;if(u.protocol==='https:'&&u.pathname.startsWith('/heavens'))return u.href;}catch{}return fallback;}
function resolveTrackingUrl(shipment){
 if(!shipment||typeof shipment!=='object')return null;
 if(shipment.url){try{const u=new URL(shipment.url);if(u.protocol==='https:')return u.href;}catch{}}
 const num=String(shipment.number||'').trim();
 if(!num)return null;
 const enc=encodeURIComponent(num);
 const carrier=String(shipment.carrier||'').trim().toLowerCase();
 if(/usps|united\s*states\s*postal/.test(carrier))return 'https://tools.usps.com/go/TrackConfirmAction?tLabels='+enc;
 if(/\bups\b|united\s*parcel/.test(carrier))return 'https://www.ups.com/track?tracknum='+enc;
 if(/fedex|fed\s*ex/.test(carrier))return 'https://www.fedex.com/fedextrack/?trknbr='+enc;
 if(/dhl/.test(carrier))return 'https://www.dhl.com/us-en/home/tracking.html?tracking-id='+enc;
 return 'https://t.17track.net/en#nums='+enc;
}
function formatSupplierStage(raw){
 const s=String(raw||'').trim();
 if(!s)return '';
 const key=s.toLowerCase().replace(/[\s_]+/g,'-');
 const labels={'in-production':'In Production','sending-to-production':'In Production','inprogress':'In Production','processing':'In Production','shipped':'Shipped','fulfilled':'Shipped','delivered':'Delivered','complete':'Complete','completed':'Complete','on-hold':'On Hold','pending':'Pending','cancelled':'Cancelled','canceled':'Cancelled'};
 return labels[key]||s.replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
async function call(action){const response=await fetch('/api/prints?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials)});const data=await response.json();if(!response.ok)throw Error(data.error||'Your order could not be loaded. Please try again.');return data;}
async function refresh(){if(!credentials.id||!credentials.token){statusText.textContent='Open the receipt link from your confirmation email to view your order status and tracking.';document.getElementById('order-details').hidden=true;document.getElementById('shipping-status').hidden=true;downloadButton.hidden=true;document.getElementById('digital-help').hidden=true;return;}document.getElementById('refresh').disabled=true;try{const result=await call('status');statusText.textContent=result.message;
 const s=result.summary;const isHeavens=Boolean(s&&/Map of the Heavens|Pathfindr Astro|Pathfindr Sky|Celestial/i.test(s.edition||''));const allowDownload=Boolean(result.ready&&(result.digital||!isHeavens));
 downloadButton.hidden=!allowDownload;document.getElementById('digital-help').hidden=!allowDownload;
 const showFolioUnlock=Boolean(result.unlocksFullFolio||result.fullFolioUnlockUrl);
 if(folioUnlockCard){folioUnlockCard.hidden=!showFolioUnlock;if(showFolioUnlock&&folioUnlockCta)folioUnlockCta.href=safeFullFolioUrl(result.fullFolioUnlockUrl);}
 const details=document.getElementById('summary');details.replaceChildren();document.getElementById('order-details').hidden=!s;
 if(s){const formatLabel=s.format==='digital'?'Digital artwork':s.format==='framed'?'Framed print':s.format==='canvas'?'Wrapped canvas':s.format==='apparel'?'Heavyweight tee':s.format==='tarot'?'5×7 Tarot card':'Art print';
  const materialLabel=s.paper==='gold-foil'?'22k Metallic gold foil (350 gsm)':s.paper==='tarot-foil-folio-3'?'400 gsm 22k gold-foil 3-card collector folio':(s.paper==='tarot-gold-foil-400'||s.paper==='tarot-foil-400')?'400 gsm 22k gold-foil gilded':s.paper==='tarot-matte-350'?'350 gsm rigid matte cardstock':s.paper==='heavyweight-cotton'?'Heavyweight garment-dyed cotton':s.paper==='cotton'?'Hahnemühle cotton rag (308 gsm)':'Fine art matte (200 gsm)';
  const rows={[isHeavens?'Title':'Island']:s.island,Edition:s.edition,Size:s.size,...(s.inkColor?{Ink:s.inkColor}:{}),Palette:s.palette,Format:formatLabel,...(s.format==='canvas'?{Material:'38 mm canvas',Edges:'Solid palette color'}:s.format!=='digital'?{Material:materialLabel}:{}),...(s.frame?{Frame:s.frame}:{}),'Total before tax':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(s.totalBeforeTax/100)};
  for(const [name,value]of Object.entries(rows)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;details.append(dt,dd);}}
 document.getElementById('shipping-status').hidden=!!result.digital||!s;const tracking=document.getElementById('tracking');tracking.replaceChildren();
 const stageLabel=formatSupplierStage(result.supplierStage);const railLabel=typeof result.supplierRail==='string'?result.supplierRail.trim():'';
 if(stageLabel||railLabel){const metaEl=document.createElement('p');metaEl.className='tracking-meta';metaEl.style.fontSize='14px';metaEl.style.opacity='0.82';metaEl.textContent=[stageLabel?'Fulfillment stage: '+stageLabel:'',railLabel?'Partner: '+railLabel:''].filter(Boolean).join(' · ');tracking.append(metaEl);}
 let trackingLinkCount=0;
 for(const shipment of result.tracking||[]){const href=resolveTrackingUrl(shipment);if(!href)continue;const link=document.createElement('a');link.href=href;link.rel='noopener noreferrer';link.target='_blank';link.textContent=(shipment.carrier?shipment.carrier+' · ':'')+'Track your shipment'+(shipment.number?' · '+shipment.number:'')+(shipment.status?' · '+shipment.status:'');tracking.append(link);trackingLinkCount++;}
 if(!trackingLinkCount){const emptyEl=document.createElement('p');emptyEl.textContent='Tracking is not available yet. We’ll email you automatically as soon as your order ships.';tracking.append(emptyEl);}
for(const [id,value]of [['order-art',result.artworkUrl],['stripe-receipt',result.receiptUrl]]){const el=document.getElementById(id);el.hidden=true;try{const u=new URL(value);if(u.protocol==='https:'){if(id==='order-art')el.src=u.href;else{el.href=u.href;el.target='_blank';el.rel='noopener noreferrer';}el.hidden=false;}}catch{}}
verifiedPurchase=result.purchase||null;if(verifiedPurchase)recordPurchase(verifiedPurchase);}catch(e){statusText.textContent=e.message;}finally{document.getElementById('refresh').disabled=false;}}
document.getElementById('refresh').onclick=refresh;
downloadButton.onclick=async()=>{downloadButton.disabled=true;window.PathfindrTelemetry?.track('receipt_download_click',{},{urgent:true});try{const result=await call('download');const url=new URL(result.url);if(url.protocol!=='https:')throw Error('Download unavailable.');location.assign(url.href);}catch(e){statusText.textContent=e.message;}finally{downloadButton.disabled=false;}};
document.getElementById('support').href='mailto:help@pathfindr.world?subject='+encodeURIComponent('Print order '+(credentials.id||'help'));
refresh();
