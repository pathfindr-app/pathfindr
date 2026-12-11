/* Native menu controls, with immediate in-place previews and keyboard cycling. */
(() => {
 function init(){
  const sheet=document.getElementById('mobile-options-sheet');if(!sheet)return;
  const palette=window.PathfindrPalette,details=document.createElement('details');details.className='palette-picker';
  const summary=document.createElement('summary');summary.append('Palette');const current=document.createElement('span');current.className='palette-current';summary.append(current);details.append(summary);
  const grid=document.createElement('div');grid.className='palette-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','Map color palette');
  for(const choice of palette.choices){const button=document.createElement('button');button.type='button';button.className='palette-choice';button.dataset.paletteSwatch=choice.id;button.dataset.paletteChoice=choice.id;button.append(choice.name);const swatches=document.createElement('span');swatches.className='palette-swatches';swatches.setAttribute('aria-hidden','true');for(let i=0;i<4;i++)swatches.append(document.createElement('i'));button.append(swatches);button.addEventListener('click',()=>{palette.apply(choice.id);sheet.close();});grid.append(button);}
  details.append(grid);const hint=document.createElement('p');hint.className='palette-shortcuts';hint.textContent='Use [ and ] to compare palettes on the map.';details.append(hint);sheet.querySelector('.mobile-settings-grid').after(details);
  const feedback=document.createElement('div');feedback.id='palette-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');document.body.append(feedback);let timer;
  function sync(){current.textContent=palette.choices.find(c=>c.id===palette.current).name;for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.paletteChoice===palette.current));}
  window.addEventListener('pathfindr:palettechange',e=>{sync();feedback.textContent=`Palette: ${e.detail.name}`;feedback.classList.add('visible');clearTimeout(timer);timer=setTimeout(()=>feedback.classList.remove('visible'),1400);});sync();
  document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||!['[',']'].includes(e.key)||e.target.closest('input,textarea,select,[contenteditable="true"]')||['menu','loading'].includes(document.body.dataset.gamePhase))return;e.preventDefault();const i=palette.choices.findIndex(c=>c.id===palette.current),step=e.key===']'?1:-1;palette.apply(palette.choices[(i+step+palette.choices.length)%palette.choices.length].id);if(sheet.open)sheet.close();});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
