/* Place-first atlas creation. Place facts load on selection; memory help runs on preview. */
(function(root){
'use strict';
const categories=['stay','meal','highlight'];
function initial(design={}){return {v:2,phase:'palette',category:'stay',counts:{stay:0,meal:0,highlight:0},question:0,trip:{start:design.tripStart||'',end:design.tripEnd||'',family:design.familyName||'',size:'',names:''},answers:{},selected:null,proposed:null,complete:false};}
function sentence(value){const s=String(value||'').trim().replace(/\s+/g,' ');return s?s[0].toUpperCase()+s.slice(1)+(/[.!?]$/.test(s)?'':'.'):'';}
function compose(category,a){
 const parts=[];
 if(category==='stay'){if(a.who)parts.push('Stayed here: '+a.who+'.');if(a.dates)parts.push('Length of stay: '+a.dates+'.');}
 if(category==='meal'){if(a.food)parts.push('At the table: '+a.food+'.');if(a.who)parts.push('Shared with '+a.who+'.');}
 if(category==='highlight'){if(a.activity)parts.push(sentence(a.activity));if(a.conditions)parts.push(sentence(a.conditions));if(a.sighting)parts.push(sentence(a.sighting));}
 if(a.memory)parts.push(sentence(a.memory));
 return parts.join(' ').replace(/\.{2,}/g,'.');
}
function nextCategory(category){return categories[categories.indexOf(category)+1]||null;}
function tripValid(t){return !!(t.family.trim()&&/^\d{4}-\d{2}-\d{2}$/.test(t.start)&&/^\d{4}-\d{2}-\d{2}$/.test(t.end)&&t.end>=t.start);}
// Keep the memory intact. Select complete source sentences, never invented padding.
function fitEntry(description,memory,fit,target=240){
 memory=String(memory||'');description=String(description||'').trim();
 const sentences=description.match(/[^.!?]+[.!?]+(?:[”’"])?|[^.!?]+$/g)||[];
 const candidates=[''];let prefix='';
 for(const part of sentences){prefix=(prefix+' '+part.trim()).trim();candidates.push(prefix);}
 // A leading independent definition can stand without its optional comma clause.
 const definition=sentences[0]?.match(/^(.+?\b(?:is|are)\b[^,;]+)[,;]/i);
 if(definition)candidates.push(definition[1].trim()+'.');
 const allowed=candidates.filter(d=>(d.length+memory.length+(d&&memory?1:0))<=target&&!fit(d,memory).overflow);
 return {description:allowed.sort((a,b)=>b.length-a.length)[0]||'',memory};
}
function mount(adapter){
 const host=document.createElement('section');host.id='atlas-interview';host.setAttribute('aria-label','Create your map entry');
 document.querySelector('.steps').after(host);
 const key=adapter.key+'-interview-v1';
 let state;try{state=JSON.parse(localStorage.getItem(key));}catch{}
 if(!state)state=initial(adapter.design());
 state.complete=adapter.currentStep()!==1||(adapter.design().markers.length>0&&!state.selected);
 if(state.phase==='palette'||state.phase==='complete')state.phase='find';
 if(state.v===1){state.v=2;if(!state.complete){if(state.selected){state.answers={memory:compose(state.category,state.answers||{})};state.phase=state.proposed?'preview':'questions';}else state.phase='find';}}
 if(state.v!==2)state=initial(adapter.design());
 let requestVersion=0,busy=false,controller,researchPromise=Promise.resolve(),preparing=false,lastSavedLabel='';
 const esc=adapter.escape;
 function persist(){try{localStorage.setItem(key,JSON.stringify(state));adapter.saved?.();}catch{adapter.saveFailed?.();}}
 function active(){return !state.complete;}
 function setPhase(phase){const previous=state.phase;++requestVersion;controller?.abort();busy=false;state.phase=phase;persist();render();if(previous!==phase)window.PrintMotion?.reveal(host,['find','questions','preview','summary'].indexOf(phase)>=['find','questions','preview','summary'].indexOf(previous)?1:-1);}
 function button(label,fn,kind='primary'){const b=document.createElement('button');b.type='button';b.className=kind;b.textContent=label;b.onclick=fn;return b;}
 function footer(){const f=document.createElement('div');f.className='interview-actions';host.append(f);return f;}
 function error(message){const e=host.querySelector('[role="status"]');if(e)e.textContent=message;}
 function shell(title,hint){
 document.body.classList.toggle('atlas-interview-active',active());
 host.hidden=!active();if(!active())return false;
 host.innerHTML='<p class="eyebrow">PLACES &amp; MEMORIES</p><h2 tabindex="-1">'+esc(title)+'</h2><p class="guidance">'+esc(hint)+'</p><p class="interview-count">'+adapter.design().markers.length+' / 10 places on your map</p><p role="status" class="hint"></p>';
 return true;
 }
 function sizeText(input){input.style.height='auto';input.style.height=Math.min(360,Math.max(118,input.scrollHeight+2))+'px';}
 function field(label,value,type='text',max=100){
 const id='interview-field-'+host.querySelectorAll('input,textarea').length;
 const wrap=document.createElement('div'),l=document.createElement('label');l.htmlFor=id;l.textContent=label;
 const input=document.createElement(type==='textarea'?'textarea':'input');input.id=id;if(type!=='textarea')input.type=type;else input.rows=3;
 input.value=value||'';input.maxLength=max;input.autocomplete='off';if(type==='text'||type==='textarea')input.spellcheck=true;
 wrap.append(l,input);if(/memory/i.test(label)){const count=document.createElement('p');count.className='character-count';count.setAttribute('aria-live','polite');const updateCount=()=>{count.textContent=`${input.value.length} / ${max} characters`;count.classList.toggle('character-count-near-limit',input.value.length>=Math.ceil(max*.9));};input.addEventListener('input',updateCount);updateCount();wrap.append(count);}host.append(wrap);if(type==='textarea'){input.addEventListener('input',()=>sizeText(input));requestAnimationFrame(()=>sizeText(input));}return input;
 }
 function finish(){if(!adapter.design().markers.length){error('Add one place before opening your map. Any place that mattered to you can be your first.');return;}state.complete=true;state.phase='complete';persist();document.body.classList.remove('atlas-interview-active');host.hidden=true;adapter.finish();}
 function exit(){++requestVersion;controller?.abort();busy=false;if(state.phase==='preview'&&state.proposed){state.answers.memory=state.proposed.memory;state.aboutDraft=state.proposed.fullDescription??state.proposed.description;}state.complete=true;persist();document.body.classList.remove('atlas-interview-active');host.hidden=true;}
 function select(place){
 if(adapter.design().markers.length>=10&&!(state.editIndex>=0)){setPhase('summary');return;}
 if(adapter.design().markers.some((p,i)=>i!==state.editIndex&&p.label===place.label)){error('That place is already on your map. Open your map to edit it, or choose another place.');return;}
 state.selected=structuredClone(place);state.displayName=place.label;state.answers={};state.refineMemory=false;state.question=0;state.proposed=null;state.facts=null;delete state.aboutDraft;setPhase('questions');beginFacts();
 }
 function render(){
 if(state.complete){document.body.classList.remove('atlas-interview-active');host.hidden=true;return;}
 if(state.phase==='palette'){
 shell('Choose your colors.','Pick a palette to see your map take shape. You can change this anytime.');
 const grid=document.createElement('div');grid.className='interview-palette-grid';for(const t of adapter.palettes()){const b=button(t.name,()=>{adapter.palette(t.id);render();},'palette');b.setAttribute('aria-pressed',String(adapter.design().theme===t.id));const swatch=document.createElement('span');swatch.className='swatch';for(const color of [t.paper,t.water,t.ink]){const i=document.createElement('i');i.style.background=color;swatch.append(i);}b.prepend(swatch);grid.append(b);}host.append(grid);footer().append(button('Start adding places',()=>setPhase('find')));
 }else if(state.phase==='find'){
 shell('Places & memories','Tap a favorite spot below, or search for any place on '+adapter.name+'.');
 savedPlaces();
 if(adapter.design().markers.length>=10){const f=footer();if(adapter.nextStep)f.append(button('Choose size & frame →',()=>{finish();adapter.nextStep();},'primary'));f.append(button('Reorder or edit places',finish,adapter.nextStep?'secondary':'primary'));return;}
 const ideas=document.createElement('details');ideas.className='interview-ideas interview-ideas-top';if(adapter.design().markers.length<3)ideas.open=true;const summary=document.createElement('summary');summary.textContent='Ideas for your '+adapter.name+' map';ideas.append(summary);const ideaList=document.createElement('div');ideaList.className='interview-chips';for(const p of adapter.ideas()){if(adapter.design().markers.some(m=>m.label===p.label))continue;ideaList.append(button(p.label,()=>select(p),'secondary'));}if(ideaList.childElementCount){ideas.append(ideaList);host.append(ideas);}
 const input=field('Find a place by name','');input.type='search';input.placeholder=adapter.placeholder||'Search a beach, restaurant, town, or lookout…';
 const searchRow=document.createElement('div');searchRow.className='interview-search-row';
 const searchBtn=button('Search',()=>search(input.value.trim()),'secondary');
 input.replaceWith(searchRow);searchRow.append(input,searchBtn);
 const results=document.createElement('div');results.className='results';host.append(results);
 let searchSeq=0,timer;
 const show=places=>{results.replaceChildren();for(const p of places.slice(0,6)){const b=button(p.label+((p.address||p.description)?' · '+(p.address||p.description):''),()=>{if(p.needsPlacement){error('Please choose a confirmed location or place this stop on the map.');return;}select(p);},'result');results.append(b);}};
 input.oninput=()=>{clearTimeout(timer);++searchSeq;const query=input.value.trim();if(query.length<2){results.replaceChildren();return;}show(adapter.local(query));timer=setTimeout(()=>search(query),500);};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);search(input.value.trim());}};
 async function search(query){const seq=++searchSeq;if(query.length<2)return;error('Finding matching places…');try{const matches=await adapter.search(query);if(seq!==searchSeq||state.phase!=='find')return;show(matches);error(matches.length?'Choose your place below.':'No match yet. Try its full name, or place it on the map.');}catch{if(seq===searchSeq)error('Search is unavailable. Try a saved match or place it on the map.');}}
 const f=footer();
 if(adapter.design().markers.length){
  if(adapter.nextStep)f.append(button('Choose size & frame →',()=>{finish();adapter.nextStep();},'primary'));
  f.append(button('Reorder or edit places',finish,'secondary'));
 }
 f.append(button('Place it on the map',async()=>{const name=input.value.trim();if(!name){error('Type a name for this place first.');return;}try{const p=await adapter.manual(name);if(p)select(p);}catch(e){error(e.message);}},'text-button'));
 if(!adapter.design().markers.length&&adapter.standaloneHref){
  const alt=document.createElement('a');alt.href=adapter.standaloneHref;alt.className='interview-switch-link';alt.textContent='Prefer just the island? Switch to Island map →';f.append(alt);
 }
 const notice=document.createElement('p');notice.className='hint';notice.textContent='We provide the place information. Add a memory to a favorite spot if you like.';host.append(notice);
 }else if(state.phase==='questions'){
 shell(state.displayName??state.selected.label,'A short fact is enough. Add a memory if you like.');
 nameField();
 const about=document.createElement('div');about.className='interview-about';about.id='interview-about';host.append(about);showAbout();
 const input=field('Your memory (optional)',state.answers.memory||'','textarea',240);
 input.placeholder='A moment, a meal, who you were with, or what made it special.';
 input.oninput=()=>{state.answers.memory=input.value;persist();};
 const hint=document.createElement('p');hint.className='hint';hint.textContent='One or two short sentences can bring a place back. Memories are optional; spelling suggestions are yours to accept or keep unchanged.';host.append(hint);
 const f=footer();f.append(button('Choose a different place',()=>setPhase('find'),'text-button'),button('Review this entry',()=>prepare()));if(state.editIndex>=0)f.append(button('Back to my map',finish,'text-button'));
 }else if(state.phase==='preview'){
 shell((state.displayName??state.selected.label)+': your entry','Here’s how your entry will read. You can change any word.');
 nameField();
 const description=field('About this place',state.proposed.description,'textarea',220),memory=field('Your memory',state.proposed.memory,'textarea',240);
 description.parentElement.hidden=memory.parentElement.hidden=true;
 const edit=button('Edit the wording',()=>{description.parentElement.hidden=memory.parentElement.hidden=false;edit.hidden=true;memory.focus();},'text-button');host.append(edit);
 const proof=document.createElement('div');proof.className='interview-proof';host.append(proof);
 const f=footer(),add=button(state.editIndex>=0?'Save this entry':'Add this place to my map',()=>{if(busy)return;state.proposed.description=description.value;state.proposed.memory=memory.value;if(adapter.fit(description.value,memory.value).overflow){error('Shorten a detail so all your words fit.');return;}try{const label=String(state.displayName??state.selected.label).trim();if(!label)throw Error('Add a name for this place.');if(!adapter.headingFits(label))throw Error('Use a shorter name so it fits on your map.');const entry={...state.selected,label,sourceName:state.selected.sourceName||state.selected.label,description:description.value,note:memory.value,descriptionSources:state.proposed.sources||[]};if(state.editIndex>=0)adapter.replace(state.editIndex,entry);else adapter.add(entry);lastSavedLabel=label;state.counts[state.category]++;state.editIndex=-1;state.selected=null;state.answers={};state.proposed=null;persist();setPhase('summary');}catch(e){error(e.message);}});
 f.append(button('Back to my answers',()=>{state.question=0;setPhase('questions');},'text-button'),add);
 const update=()=>{const fitted=fitEntry(state.proposed.fullDescription??description.value,memory.value,adapter.fit);description.value=fitted.description;state.proposed.description=description.value;state.proposed.memory=memory.value;persist();const fit=adapter.fit(description.value,memory.value);proof.replaceChildren();const label=document.createElement('p');label.className='hint';label.textContent=fit.overflow?'Your memory exceeds the space available. Edit your memory below; we won’t cut your words.':'Your printed entry';proof.append(label);const text=document.createElement('p');text.textContent=[description.value,memory.value].filter(Boolean).join(' ');proof.append(text);add.disabled=busy||fit.overflow;};description.oninput=()=>{state.proposed.fullDescription=description.value;state.proposed.sources=[];update();};memory.oninput=update;update();
 if(busy){error('Checking spelling and grammar…');description.disabled=memory.disabled=true;edit.hidden=true;f.append(button('Keep my wording',()=>setPhase('preview'),'secondary'));}
 else if(state.proposed.notice)error(state.proposed.notice);
 if(!busy){f.append(button('Check spelling & grammar',()=>checkEntry(),'secondary'));if(state.proposed.suggestedMemory){const suggestion=document.createElement('p');suggestion.textContent='Suggestion: '+state.proposed.suggestedMemory;host.append(suggestion);f.append(button('Accept suggestion',()=>{state.proposed.originalMemory=state.proposed.memory;state.proposed.memory=state.proposed.suggestedMemory;delete state.proposed.suggestedMemory;state.proposed.notice='Suggestion accepted.';persist();render();},'secondary'),button('Keep my wording',()=>{delete state.proposed.suggestedMemory;state.proposed.notice='Your wording is unchanged.';persist();render();},'text-button'));}if(state.proposed.originalMemory!==undefined)f.append(button('Undo wording change',()=>{state.proposed.memory=state.proposed.originalMemory;delete state.proposed.originalMemory;state.proposed.notice='Original wording restored.';persist();render();},'text-button'));}

 if(state.proposed.sources?.length){const links=document.createElement('p');links.className='hint';links.append('Place sources: ');for(const source of state.proposed.sources){if(!/^https:\/\//.test(source.url))continue;const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noopener';a.textContent=source.title||'Source';links.append(a,' ');}host.append(links);}
 }else if(state.phase==='summary'){
 shell('That place is on your map.','Add another place, or make this map yours. You can edit the words, reorder your places, and choose your colors.');
 window.PrintMotion?.success(host.querySelector('h2'));const list=document.createElement('ol');list.className='interview-summary';for(const p of adapter.design().markers){const li=document.createElement('li');if(p.label===lastSavedLabel)li.classList.add('just-saved');li.append(button(p.label,()=>start(p,adapter.design().markers.indexOf(p)),'text-button'));list.append(li);}host.append(list);
 const f=footer();if(adapter.design().markers.length<10)f.append(button('Add another place',()=>{state.editIndex=-1;setPhase('find');}));if(adapter.nextStep)f.append(button('Choose size & frame →',()=>{finish();adapter.nextStep();},'secondary'));f.append(button('Reorder or edit places',finish,'text-button'));
 }
 const actions=host.querySelector('.interview-actions');if(state.selected)actions?.append(button('Discard unsaved entry',()=>{state.selected=null;state.proposed=null;state.answers={};state.editIndex=-1;state.complete=true;persist();render();adapter.finish();},'text-button'));const primary=actions?.querySelector('.primary');if(primary)actions.prepend(primary);
 const heading=host.querySelector('h2');heading?.focus({preventScroll:true});
 
 }
 function savedPlaces(){
 const places=adapter.design().markers;if(!places.length)return;
 const section=document.createElement('section');section.className='interview-saved-places';const heading=document.createElement('h3');heading.textContent='Your places';section.append(heading);
 places.forEach((p,i)=>section.append(button((i+1)+'. '+p.label+(adapter.isSample?.(p.label)?' · Example place':' · Edit memory'),()=>start(p,i),'result')));host.append(section);
 }
 function nameField(){
 const name=field('Name on your map',state.displayName??state.selected.label,'text',60);
 name.oninput=()=>{state.displayName=name.value;persist();};
 const hint=document.createElement('p');hint.className='hint';hint.textContent='Use a short name or your own nickname. The location stays the same.';name.parentElement.append(hint);
 }
 function showAbout(){
 const box=host.querySelector('#interview-about');if(!box)return;const alternativesOpen=box.querySelector('details')?.open||false,wasLoading=box.dataset.researchLoading==='true',focused=box.contains(document.activeElement)&&document.activeElement.tagName==='TEXTAREA'?{start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd}:null;box.dataset.researchLoading=String(!!state.facts?.loading);box.replaceChildren();
 const heading=document.createElement('h3');heading.textContent='About this place';box.append(heading);
 const options=state.facts?.options||[];
 const input=document.createElement('textarea');input.rows=4;input.maxLength=220;input.spellcheck=true;input.setAttribute('aria-label','About this place');input.value=state.aboutDraft??(fitEntry(options[state.factIndex||0]?.text||'','',adapter.fit,160).description||options[state.factIndex||0]?.text||'');input.placeholder=state.facts?.loading?'Finding sourced place information…':'Write your description here';input.oninput=()=>{state.aboutDraft=input.value;box.querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'));persist();};box.append(input);input.addEventListener('input',()=>sizeText(input));requestAnimationFrame(()=>sizeText(input));
 const help=document.createElement('p');help.className='hint';help.textContent=state.facts?.loading?'Looking up this place. You can write while we search.':state.facts?.error||'A little context to jog your memory. We’ll fit this description around your words on the print.';box.append(help);
 if(!state.facts?.loading&&!options.length)box.append(button('Find place information',()=>{state.facts=null;beginFacts();},'secondary'));
 const clear=button('Clear',()=>{state.aboutDraft='';persist();showAbout();},'text-button');clear.classList.add('description-clear');clear.setAttribute('aria-label','Leave out the description');box.insertBefore(clear,input);

 if(options.length>1){const alternatives=document.createElement('details');alternatives.open=alternativesOpen;const summary=document.createElement('summary');summary.textContent='Other descriptions';alternatives.append(summary);const choices=document.createElement('div');choices.className='interview-chips';for(let i=0;i<options.length;i++){const b=button('Version '+(i+1),()=>{state.factIndex=i;delete state.aboutDraft;persist();showAbout();},'secondary');b.setAttribute('aria-pressed',String(state.aboutDraft===undefined&&i===(state.factIndex||0)));choices.append(b);}alternatives.append(choices);box.append(alternatives);}
 if(focused){input.focus({preventScroll:true});input.setSelectionRange(focused.start,focused.end);}if(wasLoading&&!state.facts?.loading)window.PrintMotion?.content(focused?help:box);
 }
 function beginFacts(){researchPromise=loadFacts();return researchPromise;}
 async function loadFacts(){
 if(state.facts&&!state.facts.loading)return;
 state.facts={loading:true,options:[]};state.factIndex=0;persist();showAbout();
 const version=++requestVersion;controller=new AbortController();
 try{const result=await adapter.research({...state.selected,label:state.selected.sourceName||state.selected.label},controller.signal);if(version!==requestVersion)return;state.facts={loading:false,reviewVersion:1,options:factOptions(result),error:result.needsPlacement?'The source may describe a different location. Check your pin or write your own description.':!result.available?'Place research is unavailable right now. Try again or write your own description.':''};}
 catch(e){if(version!==requestVersion)return;state.facts={loading:false,options:[],error:/allowance|usage controls|shared controls/i.test(e.message)?'Automatic research has reached its current limit. You can retry later or write your description here.':'The lookup did not finish. Try finding the information again, or write your description here.'};}
 persist();showAbout();
 }
 async function prepare(){
 if(preparing)return;preparing=true;try{if(state.facts?.loading&&state.aboutDraft===undefined){error('Finishing the place description…');await researchPromise;}}finally{preparing=false;}if(state.phase!=='questions')return;
 const memory=String(state.answers.memory||'').trim();
 const chosen=state.facts?.options?.[state.factIndex||0];
 state.proposed={description:state.aboutDraft??chosen?.text??'',memory,sources:state.aboutDraft!==undefined&&state.aboutDraft!==chosen?.text?[]:chosen?.sources||[],notice:''};
 state.proposed.fullDescription=state.proposed.description;
 Object.assign(state.proposed,fitEntry(state.proposed.description,memory,adapter.fit));
 setPhase('preview');
 }
 async function checkEntry(){
 if(busy)return;const original=state.proposed.memory;if(!original.trim()){state.proposed.notice='The place description is fitted to your print.';persist();render();return;}busy=true;render();const version=++requestVersion;controller=new AbortController();
 try{const result=await adapter.proofread(original,controller.signal);if(version!==requestVersion||state.phase!=='preview')return;
 let corrected=original;for(const issue of result.issues||[]){if(issue.field==='memory'&&issue.suggestion&&corrected.includes(issue.original)&&corrected.indexOf(issue.original)===corrected.lastIndexOf(issue.original))corrected=corrected.replace(issue.original,issue.suggestion);}
 if(corrected!==original&&corrected.length<=240&&!adapter.fit('',corrected).overflow){state.proposed.suggestedMemory=corrected;state.proposed.notice='Suggested wording is ready. Your words are unchanged.';}else state.proposed.notice='Review complete. No wording changes suggested.';
 }catch(e){if(version===requestVersion)state.proposed.notice='The spelling check didn’t finish. Your words are saved; retry the check below.';}
 finally{if(version===requestVersion){busy=false;persist();render();}}
 }

 // An interrupted request resumes with the already-composed answer, without paying again.
 if(state.phase==='preview'&&!state.proposed)state.phase='questions';
 function start(place,index=-1){state.complete=false;if(index<0){state.editIndex=-1;select(place);return;}state.editIndex=index;state.selected=structuredClone(place);state.displayName=place.label;state.answers={memory:place.note||''};state.refineMemory=false;state.proposed=null;state.aboutDraft=place.description||'';state.factIndex=0;const sources=place.descriptionSources|| (place.sourceUrl?[{url:place.sourceUrl,title:place.label}]:[]);state.facts=place.description?{loading:false,options:[{text:place.description,sources}]}:null;if(/haleakal.*summit/i.test(place.label.normalize('NFD').replace(/[\u0300-\u036f]/g,''))&&/rainforest/i.test(place.description||''))state.facts=null;setPhase('questions');if(!state.facts)beginFacts();}
 if(state.phase==='questions'&&state.aboutDraft===undefined&&state.facts?.options?.length)state.aboutDraft=state.facts.options[state.factIndex||0]?.text||'';
 render();if(state.phase==='questions'&&(!state.facts||state.facts.loading))beginFacts();return {active,start,resume:()=>{state.complete=false;if(state.phase==='complete')state.phase='find';setPhase(state.phase);if(state.phase==='questions'&&(!state.facts||state.facts.loading))beginFacts();},addNew:()=>{state.complete=false;state.editIndex=-1;setPhase('find');},refreshIdeas:()=>{if(state.phase==='find')render();},focus:()=>host.querySelector('h2')?.focus(),exit,reset:()=>{state=initial(adapter.design());state.complete=true;state.phase='find';persist();render();},hasDraft:()=>!!state.selected,state:()=>structuredClone(state)};
}
function factOptions(result){
 if(!result?.available||result.needsPlacement)return [];
 const sources=result.sources||[];
 const choices=(result.facts||[]).map(f=>({text:f.text,sources:(f.sources||[]).map(source=>{const url=typeof source==='string'?source:source?.url;return sources.find(s=>s.url===url)||{url,title:'Source'};}).filter(s=>/^https:\/\//.test(s.url))}));
 if(!choices.length&&result.description)choices.push({text:result.description,sources});
 return choices.filter((f,i,a)=>f.text&&f.text.length<=220&&f.sources.length&&a.findIndex(x=>x.text===f.text)===i).slice(0,3);
}
const api={initial,compose,tripValid,nextCategory,factOptions,fitEntry,mount};
if(typeof module==='object'&&module.exports)module.exports=api;else root.AtlasInterview=api;
})(typeof window==='undefined'?globalThis:window);
