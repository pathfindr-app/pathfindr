const test=require('node:test'),assert=require('node:assert/strict');const {safeCorrection,corrections}=require('../prints/server/proofreading.cjs');const R=require('../prints/render.js');
test('proofreading accepts local spelling and grammar but rejects invented details and changed parties',()=>{assert.equal(safeCorrection('a beautful beach','a beautiful beach'),true);assert.equal(safeCorrection('it were nice','it was nice'),true);for(const [a,b] of [['I swam','We swam'],['saw turtles','saw three turtles'],['not hot','hot'],['10 feet','100 feet'],['a beach','a sunny beach']])assert.equal(safeCorrection(a,b),false);});
test('names and repeated ambiguous snippets are not automatically corrected',()=>{assert.equal(corrections({issues:[{field:'name',original:'Jo',suggestion:'Joe'}]},[{id:'name',kind:'name',text:'Jo'}])[0].suggestion,'');assert.deepEqual(corrections({issues:[{field:'memory',original:'nice',suggestion:'nicer'}]},[{id:'memory',kind:'memory',text:'nice, nice'}]),[]);});
test('resident date choices survive normalization and override a saved vacation range',()=>{const d=R.normalize({dateMode:'resident',residentYear:'2018',tripStart:'2026-06-12',tripEnd:'2026-06-21'});assert.equal(d.visitDates,'2018–present');assert.equal(R.normalize(d).visitDates,d.visitDates);const a=R.normalize({dateMode:'arrived',tripStart:'2019-05-01'});assert.match(a.visitDates,/2019.*present/);assert.equal(R.normalize({...d,dateMode:'trip'}).visitDates,R.tripRange(d.tripStart,d.tripEnd));});

test('word spacing corrections are allowed without allowing rewritten memories',()=>{
 const {safeCorrection}=require('../prints/server/proofreading.cjs');
 assert.equal(safeCorrection('everyday','every day'),true);
 assert.equal(safeCorrection('saw a turtle','swam with a turtle'),false);
});

test('custom map names retain source identity and coordinates after normalization',()=>{
 const R=require('../prints/render.js');const d=R.normalize({city:'maui',markers:[{pos:[-156.4424695,20.6927452],label:'Our Andaz',sourceName:'Andaz Maui at Wailea Resort',description:'A beachfront resort.',note:'Our home away from home.'}]});
 assert.equal(d.markers[0].label,'Our Andaz');assert.equal(d.markers[0].sourceName,'Andaz Maui at Wailea Resort');assert.deepEqual(d.markers[0].pos,[-156.4424695,20.6927452]);
});
