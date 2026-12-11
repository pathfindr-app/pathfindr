'use strict';
const assert=require('node:assert/strict');
module.exports=function verify(old,now,objects){
 const a=structuredClone(old),b=structuredClone(now);delete a.headers;delete b.headers;
 const original=a.rewrites||[],current=b.rewrites||[];
 assert.deepEqual(current.slice(0,original.length),original,'Existing production rewrites changed');
 const expected=new Map(objects.map(o=>[o.source,o.destination]));
 for(const o of objects){
  assert.match(o.sha256,/^[a-f0-9]{64}$/);assert.match(o.sha1,/^[a-f0-9]{40}$/);
  assert.ok(o.bytes>0);assert.match(o.source,new RegExp('^/data/city-packages/[a-z0-9-]+\\.'+o.sha256+'\\.json$'));
  assert.equal(o.destination,'https://wxlglepsypmpnupxexoc.supabase.co/storage/v1/object/public/prepared-city-packages/'+o.source.split('/').pop());
 }
 const seen=new Set(original.map(r=>r.source));
 for(const r of current.slice(original.length)){
  assert.deepEqual(Object.keys(r).sort(),['destination','source']);assert.ok(!seen.has(r.source),'Duplicate rewrite');
  assert.equal(r.destination,expected.get(r.source),'Unverified rewrite');seen.add(r.source);
 }
 for(const [source,destination]of expected)assert.ok(current.some(r=>r.source===source&&r.destination===destination),'Missing storage rewrite');
 delete a.rewrites;delete b.rewrites;assert.deepEqual(b,a,'Non-cache production configuration changed');
};
