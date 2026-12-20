/* One ordered edition list powers the storefront and island collection. */
const LIVE_STOREFRONT_ISLANDS=new Set(['maui']);
const selectedEdition=new URLSearchParams(location.search).get('edition');
for(const link of document.querySelectorAll('[data-edition-filter]'))if(link.dataset.editionFilter===(['atlas','map'].includes(selectedEdition)?selectedEdition:'all'))link.setAttribute('aria-current','page');
for(const gallery of document.querySelectorAll('[data-island-gallery]')){
 let current=0;const slides=[];
 const filter=gallery.hasAttribute('data-standalone-only')?'map':document.body.classList.contains('islands-page')&&['atlas','map'].includes(selectedEdition)?selectedEdition:null;
 const visibleIslands=Object.entries(window.PrintIslands).filter(([id,island])=>LIVE_STOREFRONT_ISLANDS.has(id)&&(gallery.dataset.region!=='hawaii'||!window.PrintEditionCatalog?.[id]||island.region==='hawaii'));
 for(const [id,island]of visibleIslands)for(const personal of [true,false].filter(value=>!filter||filter===(value?'atlas':'map'))){
  const article=document.createElement('article');article.className='edition';article.dataset.island=id;
  const href=window.PrintCampaign?.extend(`/prints/builder?island=${id}&product=${personal?'atlas':'map'}`)||`/prints/builder?island=${id}&product=${personal?'atlas':'map'}`;
  const a=document.createElement('a');a.href=href;a.setAttribute('aria-label','Customize '+island.name+' '+(personal?'personal atlas':'island map'));a.className='edition-art';a.addEventListener('contextmenu',event=>event.preventDefault());a.addEventListener('dragstart',event=>event.preventDefault());
  const image=document.createElement('img');image.src=window.PrintAssetCatalog?.[id+':'+(personal?'atlas':'map')]||`/prints/assets/editions/${id}${personal?'-memories':''}.jpg`;image.alt=`${island.name} ${personal?'personal atlas with sample places and memories':'standalone island map without a memory section'}`;image.draggable=false;image.loading=slides.length===0?'eager':'lazy';image.width=1200;image.height=1500;a.append(image);
  const body=document.createElement('div');body.className='edition-copy';
  const eyebrow=document.createElement('p');eyebrow.className='edition-kind';eyebrow.textContent=personal?'PLACES TO REMEMBER':'STANDALONE ISLAND MAP';
  const heading=document.createElement('h2');heading.textContent=island.name+' · '+window.PrintProducts.edition(personal?'atlas':'map').name;
  const line=document.createElement('p');line.textContent=personal?'Choose up to ten places. Add a few words about each, with memories if you like.':'A detailed island map with land and ocean contours. Choose its palette and size.';
  const note=document.createElement('small');note.textContent=(island.note?island.note+' ':'')+(personal?'Sample places and writing shown. Replace them with your own.':'The map is complete without names, dates, or memories.');
  const open=document.createElement('a');open.href=href;open.className='carto-button';open.textContent=personal?'Make this atlas':'Choose this map';
  body.append(eyebrow,heading,line,open,note);article.append(a,body);gallery.append(article);slides.push(article);
 }
 if(visibleIslands.length>1){
  const picker=document.createElement('nav');picker.className='island-picker';picker.setAttribute('aria-label','Choose an island');
  for(const [id,island] of visibleIslands){
   const group=document.createElement('div'),name=document.createElement('strong');name.textContent=island.name;group.append(name);
   for(const edition of ['atlas','map']){const link=document.createElement('a');link.textContent=window.PrintProducts.edition(edition).name+' · Customize & order';link.href=window.PrintCampaign?.extend(`/prints/builder?island=${id}&product=${edition}`)||`/prints/builder?island=${id}&product=${edition}`;group.append(link);}picker.append(group);
  }
  const chooser=document.createElement('details');chooser.className='island-chooser';const label=document.createElement('summary');label.textContent='Choose your island directly';chooser.append(label,picker);gallery.before(chooser);
 }
 if(slides.length>1){
  const cue=document.createElement('div');cue.className='gallery-swipe-cue';cue.innerHTML=visibleIslands.length===1?'<span>MAUI EDITIONS</span><strong>Compare Personal Atlas &amp; Island Map</strong><span class="swipe-arrow" aria-hidden="true">⟶</span>':'<span>FIND YOUR MAP</span><strong>Swipe to explore islands &amp; editions</strong><span class="swipe-arrow" aria-hidden="true">⟶</span>';gallery.before(cue);gallery.setAttribute('aria-label','Maui maps. Swipe horizontally or use the previous and next buttons.');
  const controls=document.createElement('div');controls.className='gallery-controls';
  const prev=document.createElement('button');prev.type='button';prev.textContent='←';prev.setAttribute('aria-label','Previous map');
  const next=document.createElement('button');next.type='button';next.textContent='Next map →';next.setAttribute('aria-label','Next map');
  const status=document.createElement('span');status.setAttribute('aria-live','polite');
  function update(){current=slides.reduce((best,s,i)=>Math.abs(s.offsetLeft-gallery.offsetLeft-gallery.scrollLeft)<Math.abs(slides[best].offsetLeft-gallery.offsetLeft-gallery.scrollLeft)?i:best,0);status.textContent=`${String(current+1).padStart(2,'0')} / ${slides.length} · ${slides[current].querySelector('h2').textContent}`;prev.disabled=current===0;next.disabled=current===slides.length-1;}
  function move(delta){const s=slides[Math.max(0,Math.min(slides.length-1,current+delta))];gallery.scrollTo({left:s.offsetLeft-slides[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);controls.append(prev,status,next);gallery.before(controls);gallery.addEventListener('scroll',update,{passive:true});update();
 }
}
// Owner review workspace is discoverable in the local studio, not the public shop.
if(['localhost','127.0.0.1'].includes(location.hostname)){
 const nav=document.querySelector('header nav');if(nav&&!nav.querySelector('[data-review-link]')){const link=document.createElement('a');link.href='/prints/review';link.textContent='Design review';link.dataset.reviewLink='true';nav.append(link);}
}
