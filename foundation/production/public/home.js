'use strict';
const tabs=[...document.querySelectorAll('.gallery-tabs [role="tab"]')];
const panels=tabs.map(tab=>document.getElementById(tab.getAttribute('aria-controls')));
function selectCollection(index,focus=false){
 tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;panels[i].hidden=i!==index;});
 if(focus)tabs[index].focus();
 panels[index].updateGallery();
}
tabs.forEach((tab,i)=>{
 tab.addEventListener('click',()=>selectCollection(i));
 tab.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  selectCollection(event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length,true);
 });
});
for(const panel of panels){
 const track=panel.querySelector('.gallery-track'),items=[...track.children],prev=panel.querySelector('.gallery-prev'),next=panel.querySelector('.gallery-next'),status=panel.querySelector('.gallery-status');
 const step=()=>items.length>1?items[1].offsetLeft-items[0].offsetLeft:track.clientWidth;
 panel.updateGallery=()=>{
  if(panel.hidden)return;
  const first=Math.min(items.length,Math.round(track.scrollLeft/step())+1),visible=Math.max(1,Math.floor((track.clientWidth+parseFloat(getComputedStyle(track).columnGap))/step())),last=Math.min(items.length,first+visible-1);
  status.textContent=items.length===1?'':`${first===last?first:first+'–'+last} of ${items.length}`;
  prev.disabled=track.scrollLeft<=2;next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2;
  panel.querySelector('.gallery-navigation').hidden=items.length===1;
 };
 const move=direction=>track.scrollBy({left:direction*step(),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
 track.addEventListener('keydown',event=>{if(event.target!==track||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();move(event.key==='ArrowRight'?1:-1);});
 track.addEventListener('scroll',()=>panel.updateGallery(),{passive:true});
 new ResizeObserver(()=>panel.updateGallery()).observe(track);
 panel.updateGallery();
}
