/* Responsive layout only; the same live artwork and editor serve every screen. */
(()=>{
 const preview=document.querySelector('.preview'),editor=document.querySelector('.editor');if(!preview||!editor)return;
 const mobile=matchMedia('(max-width:950px)');
 const toggle=document.createElement('button');toggle.type='button';toggle.className='mobile-preview-toggle text-button';toggle.textContent='Hide map';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-controls','poster product-stage');
 preview.querySelector('.preview-toolbar').append(toggle);
 toggle.onclick=()=>{const collapsed=preview.classList.toggle('mobile-preview-collapsed');toggle.textContent=collapsed?'Show map':'Hide map';toggle.setAttribute('aria-expanded',String(!collapsed));};
 const arrange=()=>{if(mobile.matches)editor.before(preview);else editor.after(preview);};mobile.addEventListener('change',arrange);arrange();
 const keyboard=()=>{const v=window.visualViewport;document.body.classList.toggle('studio-keyboard',!!(mobile.matches&&v&&window.innerHeight-v.height>140&&editor.contains(document.activeElement)));};
 window.visualViewport?.addEventListener('resize',keyboard);document.addEventListener('focusin',keyboard);document.addEventListener('focusout',()=>setTimeout(keyboard,0));
})();
