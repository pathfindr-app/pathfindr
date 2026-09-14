/* Restrained product motion, inspired by the essential transitions.dev patterns.
   Native Web Animations only; no runtime dependency or paid transition package. */
(()=>{'use strict';
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),active=new Set(),running=new WeakMap();
const duration=220,easing='cubic-bezier(.22,1,.36,1)';
function animate(element,frames,options={}){
 if(!element||reduced.matches||!element.animate||!element.getClientRects().length)return null;
 running.get(element)?.cancel();
 const animation=element.animate(frames,{duration,easing,...options});active.add(animation);running.set(element,animation);
 const clean=()=>{active.delete(animation);if(running.get(element)===animation)running.delete(element);};animation.finished.then(clean,clean);return animation;
}
reduced.addEventListener('change',()=>{if(reduced.matches)for(const animation of active)animation.finish();});
function reveal(element,direction=1){return animate(element,[{opacity:.35,transform:`translateX(${direction*8}px)`},{opacity:1,transform:'translateX(0)'}]);}
function content(element){return animate(element,[{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}]);}
function success(element){
 if(!element)return;
 element.classList.add('memory-saved');
 animate(element,[{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}]);
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 20 20');icon.setAttribute('aria-hidden','true');icon.classList.add('save-check');
 const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d','M4 10l4 4 8-8');path.setAttribute('pathLength','1');icon.append(path);element.prepend(icon);
 animate(path,[{strokeDashoffset:1},{strokeDashoffset:0}]);
}
function replaceArtwork(container,img,crossfade){
 const previous=container.querySelector('img:not(.artwork-outgoing)');
 if(!crossfade||reduced.matches||!previous||!previous.getClientRects().length){container.replaceChildren(img);return;}
 // Preserve the old bitmap's exact bounds while the new decoded image takes its place.
 const rect=previous.getBoundingClientRect(),parent=container.getBoundingClientRect();
 for(const old of container.querySelectorAll('.artwork-outgoing'))old.remove();
 previous.classList.add('artwork-outgoing');previous.setAttribute('aria-hidden','true');previous.alt='';
 Object.assign(previous.style,{position:'absolute',left:rect.left-parent.left+'px',top:rect.top-parent.top+'px',width:rect.width+'px',height:rect.height+'px',maxWidth:'none',maxHeight:'none',pointerEvents:'none',zIndex:'1'});
 container.append(img);
 const fade=animate(previous,[{opacity:1},{opacity:0}]);
 if(fade)fade.finished.then(()=>previous.remove(),()=>previous.remove());else previous.remove();
}
// Keep native details semantics, keyboard controls and toggle handlers.
for(const details of document.querySelectorAll('#saved-designs,.checkout-help,.island-directory')){
 const body=document.createElement('div');body.className='motion-details-content';
 for(const child of [...details.childNodes])if(child.nodeName!=='SUMMARY')body.append(child);
 details.append(body);details.addEventListener('toggle',()=>{if(details.open)content(body);});
}
window.PrintMotion={reveal,content,success,replaceArtwork};
})();
