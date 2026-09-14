/* One ordered edition list powers the homepage and the island collection. */
for(const gallery of document.querySelectorAll('[data-island-gallery]')){
 let current=0;const slides=[];
 for(const [id,island]of Object.entries(window.PrintIslands).filter(([id,island])=>gallery.dataset.region!=='hawaii'||!window.PrintEditionCatalog?.[id]||island.region==='hawaii'))for(const personal of [true,false]){
  const article=document.createElement('article');article.className='edition';article.dataset.island=id;
  const href=window.PrintCampaign?.extend(`/prints/builder?island=${id}&product=${personal?'atlas':'map'}`)||`/prints/builder?island=${id}&product=${personal?'atlas':'map'}`;
  const a=document.createElement('a');a.href=href;a.setAttribute('aria-label','Customize '+island.name+' '+(personal?'personal atlas':'island map'));a.className='edition-art';a.addEventListener('contextmenu',event=>event.preventDefault());a.addEventListener('dragstart',event=>event.preventDefault());
  const image=document.createElement('img');image.src=window.PrintAssetCatalog?.[id+':'+(personal?'atlas':'map')]||`/prints/assets/editions/${id}${personal?'-memories':''}.jpg`;image.alt=`${island.name} ${personal?'personal atlas with sample places and memories':'standalone island map without a memory section'}`;image.draggable=false;image.loading=slides.length===0?'eager':'lazy';image.width=1200;image.height=1500;a.append(image);
  const body=document.createElement('div');body.className='edition-copy';
  const eyebrow=document.createElement('p');eyebrow.className='edition-kind';eyebrow.textContent=personal?'PLACES TO REMEMBER':'STANDALONE ISLAND MAP';
  const heading=document.createElement('h2');heading.textContent=island.name+(personal?' · Personal atlas':' · Island map');
  const line=document.createElement('p');line.textContent=personal?'Your favorite places, a little island history, and the memories you want to keep.':'A complete island map with land and ocean contours. Choose your color and print size.';
  const note=document.createElement('small');note.textContent=(island.note?island.note+' ':'')+(personal?'Illustrative memories shown. Add your own in the builder.':'Map-only edition. No dates or memories required.');
  const open=document.createElement('a');open.href=href;open.className='carto-button';open.textContent='Create your map now';
  body.append(eyebrow,heading,line,open,note);article.append(a,body);gallery.append(article);slides.push(article);
 }
 const picker=document.createElement('nav');picker.className='island-picker';picker.setAttribute('aria-label','Choose an island');
 for(const [id,island] of Object.entries(window.PrintIslands).filter(([id])=>slides.some(s=>s.dataset.island===id))){
  const group=document.createElement('div'),name=document.createElement('strong');name.textContent=island.name;group.append(name);
  for(const edition of ['atlas','map']){const link=document.createElement('a');link.textContent=edition==='atlas'?'Personal atlas · $24 digital':'Island map · $15 digital';link.href=window.PrintCampaign?.extend(`/prints/builder?island=${id}&product=${edition}`)||`/prints/builder?island=${id}&product=${edition}`;group.append(link);}picker.append(group);
 }
 const chooser=document.createElement('details');chooser.className='island-chooser';const label=document.createElement('summary');label.textContent='Choose your island directly';chooser.append(label,picker);gallery.before(chooser);
 const cue=document.createElement('div');cue.className='gallery-swipe-cue';cue.innerHTML='<span>FIND YOUR MAP</span><strong>Swipe to explore islands &amp; editions</strong><span class="swipe-arrow" aria-hidden="true">⟶</span>';gallery.before(cue);gallery.setAttribute('aria-label','Island maps. Swipe horizontally or use the previous and next buttons.');
 const controls=document.createElement('div');controls.className='gallery-controls';
 const prev=document.createElement('button');prev.type='button';prev.textContent='←';prev.setAttribute('aria-label','Previous map');
 const next=document.createElement('button');next.type='button';next.textContent='Next map →';next.setAttribute('aria-label','Next map');
 const status=document.createElement('span');status.setAttribute('aria-live','polite');
 function update(){current=slides.reduce((best,s,i)=>Math.abs(s.offsetLeft-gallery.offsetLeft-gallery.scrollLeft)<Math.abs(slides[best].offsetLeft-gallery.offsetLeft-gallery.scrollLeft)?i:best,0);status.textContent=`${String(current+1).padStart(2,'0')} / ${slides.length} · ${slides[current].querySelector('h2').textContent}`;prev.disabled=current===0;next.disabled=current===slides.length-1;}
 function move(delta){const s=slides[Math.max(0,Math.min(slides.length-1,current+delta))];gallery.scrollTo({left:s.offsetLeft-slides[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 prev.onclick=()=>move(-1);next.onclick=()=>move(1);controls.append(prev,status,next);gallery.before(controls);gallery.addEventListener('scroll',update,{passive:true});update();
}
// Owner review workspace is discoverable in the local studio, not the public shop.
if(['localhost','127.0.0.1'].includes(location.hostname)){
 const nav=document.querySelector('header nav');if(nav&&!nav.querySelector('[data-review-link]')){const link=document.createElement('a');link.href='/prints/review';link.textContent='Design review';link.dataset.reviewLink='true';nav.append(link);}
}
