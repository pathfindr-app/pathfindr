const {test}=require('node:test'),assert=require('node:assert/strict');
const {verify}=require('../scripts/lib/checkout-release-state.cjs');
const disabled={available:false,physical:false,digital:false,canvas:false,cities:[]};
const live={...disabled,available:true,physical:true,cities:['maui']};
test('preview releases cannot silently activate checkout',()=>{
 assert.equal(verify(disabled),true);assert.throws(()=>verify(live));
});
test('explicit checkout activation permits only Maui physical orders',()=>{
 assert.equal(verify(live,true),true);
 for(const change of [{digital:true},{canvas:true},{physical:false},{available:false},{cities:['maui','ibiza']},{cities:[]}])assert.throws(()=>verify({...live,...change},true));
});
