const test=require('node:test'),assert=require('node:assert/strict'),verify=require('../scripts/lib/prepared-storage-config.cjs');
const hash='a'.repeat(64),source='/data/city-packages/hi-maui.'+hash+'.json',destination='https://wxlglepsypmpnupxexoc.supabase.co/storage/v1/object/public/prepared-city-packages/'+source.split('/').pop(),object={source,destination,sha256:hash,sha1:'b'.repeat(40),bytes:123};
const old={env:{PRINTS_REQUIRE_REVIEW:'true'},rewrites:[{source:'/game',destination:'/game/index.html'}]},now={...old,rewrites:[...old.rewrites,{source,destination}]};
test('allows verified exact immutable object rewrite',()=>verify(old,now,[object]));
test('rejects changing print environment or existing routes',()=>{assert.throws(()=>verify(old,{...now,env:{}},[object]));assert.throws(()=>verify(old,{...now,rewrites:now.rewrites.slice(1)},[object]));});
test('rejects arbitrary destination or wildcard map route',()=>{assert.throws(()=>verify(old,now,[{...object,destination:'https://example.com'}]));assert.throws(()=>verify(old,now,[{...object,source:'/data/city-packages/:path*'}]));});
