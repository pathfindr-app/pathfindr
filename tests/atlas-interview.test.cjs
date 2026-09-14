const test=require('node:test'),assert=require('node:assert/strict'),I=require('../prints/atlas-interview.js');
test('new and existing designs start with place selection without changing their entries',()=>{
 const design={tripStart:'2026-06-12',tripEnd:'2026-06-21',familyName:'Smith',markers:[{label:'Existing place'}]},before=JSON.stringify(design);
 const s=I.initial(design);assert.equal(s.complete,false);assert.equal(s.phase,'palette');assert.equal(s.trip.start,design.tripStart);assert.equal(JSON.stringify(design),before);
});
test('trip requires dates and a print name',()=>{
 assert.equal(I.tripValid({start:'2026-06-12',end:'2026-06-21',family:'Smith'}),true);
 for(const t of [{start:'',end:'',family:'Smith'},{start:'2026-06-21',end:'2026-06-12',family:'Smith'},{start:'2026-06-12',end:'2026-06-21',family:''}])assert.equal(I.tripValid(t),false);
});
test('entry foundation only uses answers and does not invent beach activities or wildlife',()=>{
 assert.equal(I.compose('highlight',{activity:'Hiked',conditions:'quiet forest',sighting:'',memory:'we loved the trees'}),'Hiked. Quiet forest. We loved the trees.');
 assert.equal(I.compose('highlight',{}),'');
 const stay=I.compose('stay',{who:'Sam and Jo',dates:'three nights',memory:'coffee on the balcony'});assert.match(stay,/Sam and Jo/);assert.match(stay,/three nights/);assert.match(stay,/Coffee on the balcony/);assert.ok(!stay.includes('ocean'));
});
test('categories advance once and allow multiple entries before advancement',()=>{assert.equal(I.nextCategory('stay'),'meal');assert.equal(I.nextCategory('meal'),'highlight');assert.equal(I.nextCategory('highlight'),null);});

test('fact choices reject uncertain locations, preserve their sources, and cap at three',()=>{
 const result={available:true,sources:[{url:'https://example.org',title:'Official source'}],facts:[{text:'A sourced description.',sources:['https://example.org']},{text:'A sourced description.',sources:['https://example.org']},{text:'Unsupported description.',sources:[]}]};
 assert.deepEqual(I.factOptions(result),[{text:'A sourced description.',sources:result.sources}]);
 assert.deepEqual(I.factOptions({...result,needsPlacement:true}),[]);
 assert.deepEqual(I.factOptions({available:false}),[]);
 assert.equal(I.factOptions({available:true,description:'Fallback description.',sources:result.sources})[0].text,'Fallback description.');
});

test('API fact source objects remain usable links',()=>{const source={url:'https://example.org',title:'Official'};assert.deepEqual(I.factOptions({available:true,sources:[source],facts:[{text:'Supported.',sources:[source]}]})[0].sources,[source]);});

test('memory takes priority and only complete sourced sentences fill the remainder',()=>{
 const memory='We went snorkeling here every day. We even saw a manta ray.';
 const description="Makena Landing is a small cove on Maui’s south shore. The area is used for snorkeling, diving and kayaking. A longer sentence describes the surrounding coast and the other nearby places.";
 const fit=(d,m)=>({overflow:d.length+m.length+1>240});
 const result=I.fitEntry(description,memory,fit);
 assert.equal(result.memory,memory);assert.ok(result.description.length+memory.length+1<=240);
 assert.ok(description.startsWith(result.description));assert.ok(result.description.endsWith('.'));
 assert.ok(result.description.includes('small cove'));
});
test('overlong facts cannot block a fitting memory; no memory is cut or padded',()=>{
 const fit=(d,m)=>({overflow:d.length+m.length>240});
 const memory='x'.repeat(240);assert.deepEqual(I.fitEntry('A long factual description.',memory,fit),{description:'',memory});
 assert.equal(I.fitEntry('', 'We loved it.',fit).memory,'We loved it.');
 const compact=I.fitEntry('Makena Landing is a small cove, popular for snorkeling and many other recreational activities.', 'We came here together.',fit,70);
 assert.equal(compact.description,'Makena Landing is a small cove.');
});
test('physical print fit also constrains the description without deleting memory',()=>{
 const result=I.fitEntry('A cove. A sheltered beach.','Our memory.',(d,m)=>({overflow:d.length+m.length>22}));
 assert.equal(result.description,'A cove.');assert.equal(result.memory,'Our memory.');
});
