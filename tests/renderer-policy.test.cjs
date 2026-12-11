const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function policy(search=''){
 const events=[],document={documentElement:{dataset:{}}},window={dispatchEvent:e=>events.push(e.detail)};
 vm.runInNewContext(fs.readFileSync('engine/renderer-policy.js','utf8'),{window,document,location:{search},URLSearchParams,CustomEvent:class{constructor(type,options){this.detail=options.detail;}}});
 return {p:window.PathfindrRendererPolicy,events,document};
}
test('cinematic presentation stays gated until its frame is ready and can gate a new city',()=>{const {p,events,document}=policy();assert.equal(p.mode,'pending');assert.equal(p.cinematic,true);p.ready();assert.equal(document.documentElement.dataset.mapRenderer,'cinema');p.pending();assert.equal(p.mode,'pending');assert.deepEqual(events.map(e=>e.mode),['cinema','pending']);});
test('automatic fallback is terminal so a late cinematic frame cannot paint over it',()=>{const {p,events}=policy();p.fallback({message:'HDR unavailable'});p.ready();p.pending();assert.equal(p.mode,'legacy');assert.equal(p.cinematic,false);assert.equal(p.state().reason,'HDR unavailable');assert.equal(events.length,1);});
test('explicit legacy never allocates a cinematic presentation',()=>{const {p,events}=policy('?renderer=legacy');p.ready();p.pending();assert.equal(p.mode,'legacy');assert.equal(events.length,0);});
test('Cosmic is the fresh default while saved or explicit user choices are respected',()=>{
 const html=fs.readFileSync('index.html','utf8'),script=html.match(/<script>(\{const ids=\[[\s\S]*?)<\/script>/)[1];
 for(const [search,saved,expected]of [['',null,'cosmic'],['','neon','neon'],['?palette=cosmic','neon','cosmic'],['?palette=garbage','garbage','cosmic']]){const document={documentElement:{dataset:{}}};vm.runInNewContext(script,{document,location:{search},URLSearchParams,localStorage:{getItem:()=>saved}});assert.equal(document.documentElement.dataset.palette,expected);}
});
