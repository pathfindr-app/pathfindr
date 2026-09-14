'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../prints/render'),{createResearchService,chooseSuggestion,spellingIssues,parseResearch}=require('../prints/server/place-research.cjs'),{createBudget}=require('../prints/server/ai-budget.cjs');
const place={name:'Example beach',lat:20.8,lon:-156.4};
const result=()=>({status:'completed',output:[{type:'web_search_call',action:{sources:[{url:'https://example.gov/beach'}]}},{content:[{type:'output_text',text:JSON.stringify({description:'A sheltered bay on the island’s coast, beside a sandy beach.',descriptions:['A sheltered bay.','A sheltered bay beside a sandy beach.'],locationStatus:'consistent',sources:[{url:'https://example.gov/beach',title:'Official park source'}]})}]}]});
function harness({response=result(),enabled=true}={}){const requests=[],reserves=[],values=new Map();const budget={reserve:async(...a)=>reserves.push(a),get:async key=>values.get(key),put:async(key,value)=>values.set(key,value)};const env={PRINTS_OPENAI_API_KEY:enabled?'test':''};const fetcher=async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>response};};return {service:createResearchService({env,fetcher,budget}),requests,reserves,values,budget,env,fetcher};}
test('public facts are shared across visitors and server instances without another paid call',async()=>{
 const h=harness();const a=await h.service.research(place,'maui',{requestKey:'visitor-one'});assert.equal(a.sources.length,1);
 const second=createResearchService({env:h.env,fetcher:h.fetcher,budget:h.budget});
 const b=await second.research({...place,name:' EXAMPLE BEACH ',lat:20.8000001},'maui',{requestKey:'visitor-two'});assert.equal(b.cached,true);assert.equal(h.requests.length,1);assert.equal(h.reserves.length,1);
 assert.equal(h.requests[0].max_tool_calls,2);assert.equal(h.requests[0].store,false);assert.equal(h.requests[0].tools[0].type,'web_search');
});
test('fitting stored fact variants keeps memory byte for byte and uses no rewrite call',async()=>{
 const h=harness(),memory='Our anniversary.  We said “yes” here!';
 const a=await h.service.assist({place,island:'maui',memory,description:'',count:10});
 assert.equal(a.suggestion.memory,memory);assert.equal(h.requests.length,1);assert.equal(h.reserves[0][0],'research');
 assert.ok(!h.requests[0].input.includes(memory));assert.ok(!h.requests[0].input.includes('unverified'));
 await h.service.assist({place,island:'maui',memory:'A different family memory.',description:'',count:10});assert.equal(h.requests.length,1);
});
test('even legacy polish requests cannot change or send the memory to the model',async()=>{
 const h=harness(),memory='We got married here. Just the two of us.';
 const value=await h.service.assist({place,island:'maui',memory,description:'',polishMemory:true,count:10});
 assert.equal(value.suggestion.memory,memory);assert.equal(h.requests.length,1);assert.ok(!h.requests[0].input.includes(memory));
 assert.equal(chooseSuggestion({variants:[{description:'A bay.',memory:'We brought our children on a sunny day.'}]},{memory,count:10,polishMemory:true}).memory,memory);
});
test('spelling review can only flag existing input; names are never supplied replacement words',async()=>{
 const fields=[{id:'Memory',kind:'memory',text:'Our anniversery dinner.'},{id:'Place',kind:'name',text:'Kīhei'}];
 const issues=spellingIssues({issues:[{field:'Memory',original:'anniversery',suggestion:'anniversary'},{field:'Memory',original:'invented honeymoon',suggestion:'honeymoon'},{field:'Place',original:'Kīhei',suggestion:'Kihei'},{field:'Memory',original:'dinner',suggestion:'a wonderful dinner with our children'}]},fields);
 assert.deepEqual(issues,[{field:'Memory',original:'anniversery',suggestion:'anniversary'},{field:'Place',original:'Kīhei',suggestion:''},{field:'Memory',original:'dinner',suggestion:''}]);
 const h=harness({response:{output:[{content:[{type:'output_text',text:JSON.stringify({issues:[{field:'Memory',original:'anniversery',suggestion:'anniversary'}]})}]}]}});
 const before=JSON.stringify(fields);const out=await h.service.spellcheck({fields});assert.equal(out.issues.length,1);assert.equal(JSON.stringify(fields),before);assert.equal(h.requests[0].tools,undefined);assert.equal(h.reserves[0][0],'spellcheck');
});
test('concurrent requests for one new place share one lookup',async()=>{
 const h=harness();const out=await Promise.all(Array.from({length:8},()=>h.service.research(place,'maui')));assert.equal(out.length,8);assert.equal(h.requests.length,1);
});
test('a shared place lock blocks duplicate research on another server before billing',async()=>{
 const h=harness();const service=createResearchService({env:h.env,fetcher:h.fetcher,budget:{...h.budget,claim:async()=>false}});await assert.rejects(service.research(place,'maui'),/already being researched/);assert.equal(h.reserves.length,0);assert.equal(h.requests.length,0);
});
test('unknown, unconfigured places fail gracefully; reviewed places need no API key',async()=>{
 const h=harness({enabled:false});assert.deepEqual(await h.service.research(place,'maui'),{available:false});assert.equal(h.requests.length,0);
 const facts=await h.service.research({name:'Tin Roof',lat:20.8850304,lon:-156.4537164},'maui');assert.equal(facts.available,true);assert.equal(facts.cached,true);assert.equal(h.requests.length,0);
});
test('ambiguous locations never contribute unconfirmed facts to a writing suggestion',async()=>{
 const response=result();const p=JSON.parse(response.output[1].content[0].text);p.locationStatus='uncertain';response.output[1].content[0].text=JSON.stringify(p);const h=harness({response});
 const value=await h.service.assist({place,island:'maui',memory:'Our dinner.',description:'',count:10});assert.equal(value.suggestion.description,'');assert.equal(value.suggestion.memory,'Our dinner.');assert.equal(value.facts.length,0);assert.match(value.notice,/could not be confirmed/);assert.equal(h.requests.length,1);
});
test('invalid or incomplete source responses are rejected and not cached',async()=>{
 const h=harness({response:{...result(),status:'incomplete'}});await assert.rejects(h.service.research(place,'maui'),/could not finish/);assert.equal(h.values.size,0);
 const bad=result();const p=JSON.parse(bad.output[1].content[0].text);p.sources=[{url:'https://invented.example/',title:'Fake'}];bad.output[1].content[0].text=JSON.stringify(p);assert.throws(()=>parseResearch(bad),/sources/);
});
test('fit rejects long text rather than shrinking or changing memory to make it fit',()=>{
 const memory='W'.repeat(240);assert.throws(()=>chooseSuggestion({variants:[{description:'A bay.',memory:'Changed'}]},{memory,count:10,polishMemory:false}),/keeping your words/);
 const fit=R.memoryCopyFit('A bay.',memory,10);assert.equal(fit.size,10.25);assert.equal(fit.overflow,true);
 assert.equal(chooseSuggestion({variants:[{description:'A bay.',memory:'Invented honeymoon'}]},{memory:'',count:10,polishMemory:true}).memory,'');
});
test('memory allowance survives normalization and line count matches renderer layout',()=>{
 const memory='a '.repeat(110).trim();assert.equal(R.normalize({markers:[{label:'Beach',pos:[-156.4,20.8],note:memory}]}).markers[0].note,memory);
 assert.equal(R.memoryCopyFit('A bay.','',8).maxLines,4);assert.equal(R.memoryCopyFit('A bay.','',9).maxLines,3);
});
test('local allowance blocks requests before exceeding its reservation ceiling',async()=>{
 const b=createBudget({env:{PRINTS_AI_MONTHLY_ALLOWANCE_CENTS:'5'},now:()=>new Date('2026-09-08')});await b.reserve('research','visitor');await assert.rejects(b.reserve('polish','visitor'),/allowance/);await b.reserve('spellcheck','visitor');
 const off=createBudget({env:{PRINTS_AI_MONTHLY_ALLOWANCE_CENTS:'0'}});await assert.rejects(off.reserve('research'),/allowance/);
});
test('research and polish keep hourly limits while spelling is exempt',async()=>{
 const b=createBudget({env:{PRINTS_AI_MONTHLY_ALLOWANCE_CENTS:'1000'}});for(let i=0;i<20;i++)await b.reserve('polish','visitor');await assert.rejects(b.reserve('research','visitor'),/allowance/);await b.reserve('spellcheck','visitor');await b.reserve('research','someone-else');
});
test('production has no in-memory spending fallback if shared controls are missing',async()=>{
 const b=createBudget({env:{NODE_ENV:'production'}});await assert.rejects(b.reserve('research'),/shared usage controls/);
 const c=createBudget({env:{NODE_ENV:'production'},db:{rpc:async()=>({error:{message:'missing migration'}})}});await assert.rejects(c.reserve('research'),/allowance/);
});
test('repeated and concurrent spelling checks work without shop quotas in production',async()=>{
 const budget=createBudget({env:{NODE_ENV:'production',PRINTS_AI_MONTHLY_ALLOWANCE_CENTS:'0'},db:{rpc:async()=>{throw Error('Spelling must not use the quota RPC');}}});
 const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget,fetcher:async()=>({ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'{"issues":[]}'}]}]})})});
 const fields=[{id:'memory',kind:'memory',text:'A quiet afternoon.'}];
 const results=await Promise.all(Array.from({length:32},(_,i)=>i%2?service.spellcheck({fields},{requestKey:'visitor'}):service.proofread({fields},{requestKey:'visitor'})));
 assert.ok(results.every(r=>r.available&&r.issues.length===0));
});
test('expanded customer samples use all available lines without shrinking',()=>{
 const c={window:{}};for(const f of ['maui-memories.js','editorial-memories.js'])vm.runInNewContext(fs.readFileSync(require.resolve('../prints/'+f),'utf8'),c);
 for(const [id,entries]of Object.entries({maui:c.window.MauiMemories,...c.window.PrintEditorialMemories}))for(const entry of entries){const fit=R.memoryCopyFit(entry.description,entry.note,entries.length);assert.equal(fit.overflow,false,id+': '+entry.label);assert.equal(fit.lines.length,fit.maxLines,id+': '+entry.label);assert.ok(fit.density>=.8,id+': '+entry.label);assert.equal(fit.size,10.25);}
});
test('facts retain only retrieved supporting sources and drop unsupported choices',()=>{
 const response=result(),p=JSON.parse(response.output[1].content[0].text);
 p.facts=[{text:'A sheltered bay.',sources:['https://example.gov/beach']},{text:'Invented history.',sources:['https://invented.example']},{text:'A sheltered bay.',sources:['https://example.gov/beach']}];response.output[1].content[0].text=JSON.stringify(p);
 assert.deepEqual(parseResearch(response).facts,[{text:'A sheltered bay.',sources:[{url:'https://example.gov/beach',title:'Official park source'}]}]);
});
test('older cached prose becomes selectable sentences without another model call',async()=>{
 const h=harness();await h.service.research(place,'maui');for(const [key,v] of h.values)h.values.set(key,{...v,facts:undefined,description:'A sheltered bay. Beside a sandy beach.'});
 const other=createResearchService({env:h.env,fetcher:h.fetcher,budget:h.budget});const r=await other.research(place,'maui');assert.equal(r.facts.length,2);assert.equal(h.requests.length,1);
});
test('help fill combines distinct sourced facts while preserving the memory exactly',async()=>{
 const response=result(),p=JSON.parse(response.output[1].content[0].text);p.description='A bay.';p.descriptions=[];p.facts=[{text:'A sheltered bay.',sources:['https://example.gov/beach']},{text:'Beside a sandy beach.',sources:['https://example.gov/beach']}];response.output[1].content[0].text=JSON.stringify(p);
 const h=harness({response}),memory='anniversary  dinner';const r=await h.service.assist({place,island:'maui',description:'',memory,count:5});assert.equal(r.suggestion.memory,memory);assert.equal(r.suggestion.description,'A sheltered bay. Beside a sandy beach.');assert.equal(r.facts.length,2);assert.equal(h.requests.length,1);
});

test('an overlong lead does not discard valid sourced alternatives',()=>{
 const response=result(),v=JSON.parse(response.output[1].content[0].text);v.description='A'.repeat(221);response.output[1].content[0].text=JSON.stringify(v);const parsed=parseResearch(response);assert.equal(parsed.description,'A sheltered bay.');assert.ok(parsed.facts.length);
});
test('memory cleanup cannot introduce experiences, content words, negation or new people',()=>{
 const {faithfulMemory}=require('../prints/server/place-research.cjs');const original='we stayed, it was nice, i like buffet';
 assert.equal(faithfulMemory(original,'We stayed. It was nice. I like the buffet.'),'We stayed. It was nice. I like the buffet.');
 for(const invented of ['We stayed with our kids. It was nice. I like the buffet.','We stayed. It was wonderful. I like the buffet.','We stayed. It was not nice. I like the buffet.','We stayed. It was nice. We ate at the buffet.'])assert.equal(faithfulMemory(original,invented),original);
});
test('failed research does not prevent opt-in cleanup or send place context to cleanup',async()=>{
 const requests=[];const original='we stayed, it was nice, i like buffet';
 const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget:{get:async()=>null,claim:async()=>{throw Error('Research unavailable');},reserve:async()=>{}},fetcher:async(url,options)=>{const body=JSON.parse(options.body);requests.push(body);return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(body.text.format.name==='memory_fidelity'?{accepted:[0]}:{variants:['We stayed. It was nice. I like the buffet.']})}]}]})};}});
 const out=await service.assist({place,island:'maui',description:'',memory:original,count:10,copyeditMemory:true});assert.equal(out.suggestion.memory,'We stayed. It was nice. I like the buffet.');assert.equal(out.suggestion.description,'');assert.equal(out.preserveDescriptionSources,true);assert.match(out.notice,/could not be confirmed/);assert.equal(requests.length,2);assert.ok(!requests[0].input.includes(place.name));assert.equal(requests[0].tools,undefined);
});
test('Hyatt old and current names return reviewed facts without a paid lookup',async()=>{
 const h=harness({enabled:false});for(const name of ['Hyatt Residence Club Maui, Kāʻanapali Beach','Hyatt Vacation Club at Kāʻanapali Beach']){const r=await h.service.research({name,lat:20.9141673,lon:-156.6935773},'maui');assert.equal(r.available,true);assert.ok(r.facts.length>=3);assert.ok(r.description.length<=220);assert.equal(r.sources[0].url.includes('hyatt.com'),true);}assert.equal(h.requests.length,0);
});

test('mid-sentence cutoffs are removed from new and cached place prose',async()=>{
 const response=result(),v=JSON.parse(response.output[1].content[0].text);v.description='A sheltered bay. The beach has an unfinished';response.output[1].content[0].text=JSON.stringify(v);assert.equal(parseResearch(response).description,'A sheltered bay.');
 const h=harness();await h.service.research(place,'maui');for(const [key,value]of h.values)h.values.set(key,{...value,description:v.description});const other=createResearchService({env:h.env,fetcher:h.fetcher,budget:h.budget});assert.equal((await other.research(place,'maui')).description,'A sheltered bay.');assert.equal(h.requests.length,1);
});

test('help preserves the chosen fact verbatim and never researches a replacement',async()=>{
 const h=harness(),description='The nightly ceremony takes place at the cliff.',memory='we watched';const r=await h.service.assist({place,island:'maui',description,memory,count:10});assert.equal(r.suggestion.description,description);assert.equal(r.suggestion.memory,memory);assert.equal(r.preserveDescriptionSources,true);assert.equal(h.requests.length,0);assert.equal(r.notice,'');
});

test('rewrites rough notes, rejects invented turtle sightings, preserves selected fact, and reuses variants',async()=>{
 const original='long windy drive it was hot i like turtle';
 const faithful='The drive was long and winding, and it was hot. I like turtles.';
 const invented='We saw turtles after a long, winding drive on a hot day.';
 const calls=[];
 const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget:{reserve:async()=>{}},fetcher:async(url,o)=>{
 const b=JSON.parse(o.body);calls.push(b);
 return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify(b.text.format.name==='memory_fidelity'?{accepted:[0]}:{variants:[faithful,invented]})}]}]})};
 }});
 const input={place,island:'maui',description:'A sheltered bay.',memory:original,count:1,copyeditMemory:true};
 const r=await service.assist(input);assert.equal(r.suggestion.memory,faithful);assert.equal(r.suggestion.description,input.description);assert.equal(r.suggestion.fit.maxLines,3);assert.ok(r.alternatives.length>=1);assert.ok(r.alternatives.every(v=>!v.memory.includes('saw turtles')));assert.equal(r.preserveDescriptionSources,true);
 await service.assist(input);assert.equal(calls.length,2);assert.ok(calls.every(c=>!c.tools));assert.ok(!calls[0].input.includes(input.description));
});
test('review failure never applies unverified expansion',async()=>{
 let calls=0;const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget:{reserve:async()=>{}},fetcher:async()=>{
 if(++calls===2)throw Error('audit unavailable');
 return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify({variants:['We saw turtles.']})}]}]})};
 }});
 const r=await service.assist({place,island:'maui',description:'A bay.',memory:'i like turtle',count:1,copyeditMemory:true});
 assert.equal(r.suggestion.memory,'I like turtles.');assert.equal(r.alternatives.length,1);assert.match(r.notice,/unavailable/);
});
test('Road to Hana has three specific source-linked choices without paid research',async()=>{
 const h=harness({enabled:false});const r=await h.service.research({name:'Road to Hana',lat:20.917,lon:-156.3795},'maui');
 assert.equal(r.facts.length,3);assert.ok(r.facts.some(f=>f.text.includes('cliffs')));assert.ok(r.facts.some(f=>f.text.includes('bridges')));assert.equal(h.requests.length,0);
});
test('sparse Road to Hana notes still receive a complete near-200-character entry if AI is unavailable',async()=>{
 const h=harness({enabled:false});
 const facts=await h.service.research({name:'Road to Hāna',lat:20.917,lon:-156.3795},'maui');
 const r=await h.service.assist({place:{name:'Road to Hāna',lat:20.917,lon:-156.3795},island:'maui',description:facts.facts[0].text,memory:'long windy drive it was hot i like turtle',count:1,copyeditMemory:true});
 assert.equal(r.suggestion.memory,'A long, winding drive. It was hot. I like turtles.');
 assert.ok(r.suggestion.fit.characters>=195);assert.equal(r.suggestion.fit.overflow,false);assert.equal(r.suggestion.fit.maxLines,3);
});

test('reviewed summit and Hookipa facts override stale caches without paid generation',async()=>{
 const ai=require('../prints/server/place-research.cjs').createResearchService({env:{},budget:{get:async()=>{throw Error('Must use reviewed facts first');}},fetcher:async()=>{throw Error('No paid request needed');}});
 for(const place of [{name:'Haleakalā Summit',lat:20.708055,lon:-156.25},{name:'Hookipa Beach',lat:20.9338898,lon:-156.3563891}]){const r=await ai.research(place,'maui');assert.equal(r.available,true);assert.equal(r.facts.length,3);assert.ok(r.facts.every(f=>f.sources.length));if(place.name.includes('Summit'))assert.ok(!JSON.stringify(r).includes('rainforest'));}
});

test('leaving the description blank intentionally does not force new facts',async()=>{
 const ai=require('../prints/server/place-research.cjs').createResearchService({env:{},fetcher:async()=>{throw Error('No new research');}});
 const r=await ai.assist({place:{name:'Hookipa Beach',lat:20.9338898,lon:-156.3563891},island:'maui',description:'',keepDescription:true,memory:'A quiet moment.',count:10,copyeditMemory:false});assert.equal(r.suggestion.description,'');assert.equal(r.suggestion.memory,'A quiet moment.');
});

test('an unsupported first search gets one bounded retry and persists successful facts',async()=>{
 let calls=0,writes=0;const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget:{reserve:async()=>{},put:async()=>writes++},fetcher:async()=>({ok:true,json:async()=>++calls===1?{status:'completed',output:[]}:result()})});
 const r=await service.research(place,'maui');assert.equal(r.available,true);assert.equal(calls,2);assert.equal(writes,1);
});


test('reviewed Andaz facts work without model or shared database availability',async()=>{
 const h=harness({enabled:false});const r=await h.service.research({name:'Andaz Maui at Wailea Resort',lat:20.6927452,lon:-156.4424695},'maui');
 assert.equal(r.available,true);assert.equal(r.facts.length,3);assert.equal(h.requests.length,0);assert.match(r.description,/Mōkapu/);
});
test('retrieved fact citations survive a missing top-level source list and tracking variants',()=>{
 const response=result();response.output[0].action.sources=[{url:'https://www.example.gov/beach?srsltid=abc'}];response.output[1].content[0].text=JSON.stringify({description:'A sheltered bay.',locationStatus:'consistent',sources:[],facts:[{text:'A sheltered bay.',sources:['https://example.gov/beach']}]});
 const r=parseResearch(response);assert.equal(r.facts.length,1);assert.equal(r.sources.length,1);
 response.output[0].action.sources=[{url:'https://unrelated.gov/beach'}];assert.throws(()=>parseResearch(response),/sources/);
});

test('plain retrieved evidence is formatted separately and still requires retrieved citations',async()=>{
 let calls=0;const service=createResearchService({env:{PRINTS_OPENAI_API_KEY:'test'},budget:{reserve:async()=>{}},fetcher:async(url,options)=>{calls++;const body=JSON.parse(options.body);if(calls===1)return {ok:true,json:async()=>({status:'completed',output:[{type:'web_search_call',action:{sources:[{url:'https://example.gov/beach'}]}},{content:[{type:'output_text',text:'The official source describes a sheltered bay.'}]}]})};assert.equal(body.tools,undefined);assert.ok(body.input.includes('sheltered bay'));return {ok:true,json:async()=>({...result(),output:result().output.slice(1)})};}});
 const r=await service.research(place,'maui');assert.equal(r.available,true);assert.equal(calls,2);assert.ok(r.sources.length);
});
