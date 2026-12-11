const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function helpers(file){const THREE=await import('../vendor/three.module.js');const env={THREE};const source=fs.readFileSync(file,'utf8').replace(/^import[^\n]+\n/gm,'').replace(/export /g,'');vm.runInNewContext(source+';globalThis.api={screenRibbon,screenPath,...(typeof screenRibbons===\'function\'?{screenRibbons,screenRibbonsSteps}: {})};',env);return env.api;}
function compare(a,b){assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes));for(const key of Object.keys(a.attributes)){const x=a.attributes[key],y=b.attributes[key];assert.equal(x.itemSize,y.itemSize);assert.equal(x.normalized,y.normalized);assert.deepEqual(Buffer.from(x.array.buffer,x.array.byteOffset,x.array.byteLength),Buffer.from(y.array.buffer,y.array.byteOffset,y.array.byteLength),key);}}
test('batched road attributes exactly match concatenated historical geometries, including duplicate and tiny segments',async()=>{
 const old=await helpers('tests/fixtures/roads-before-batching.js'),current=await helpers('engine/cinema/roads.js');
 const lines=[[[0,0],[1,2],[1,2],[-.02,1.75]],[[1e-10,0],[0,0]],[],[[4,-2]],[[1000.012,-987.156],[-45.6,12.9]]];
 const pieces=lines.map(p=>old.screenRibbon(p,2.8,.12)),batch=current.screenRibbons(lines,2.8,.12);
 for(const key of Object.keys(batch.attributes)){const expected=new Float32Array(pieces.reduce((n,g)=>n+g.attributes[key].array.length,0));let offset=0;for(const p of pieces){expected.set(p.attributes[key].array,offset);offset+=p.attributes[key].array.length;}const a=batch.attributes[key].array;assert.deepEqual(Buffer.from(a.buffer,a.byteOffset,a.byteLength),Buffer.from(expected.buffer),key);}
});
test('route/path buffers preserve historical ordering, UVs and shader data',async()=>{
 const old=await helpers('tests/fixtures/roads-before-batching.js'),current=await helpers('engine/cinema/roads.js');
 for(const points of [[[0,0],[2,1],[5,7]],[[-3,-7],[-3,-7],[1,9]],[[1,1],[1+1e-8,1]]]){compare(old.screenRibbon(points,4.8,.7),current.screenRibbon(points,4.8,.7));compare(old.screenPath(points,4.8,.7),current.screenPath(points,4.8,.7));}
});

test('city-size buffer writing can yield without changing the resulting geometry',async()=>{
 const current=await helpers('engine/cinema/roads.js'),lines=Array.from({length:1024},(_,i)=>[[i*.1,Math.sin(i)],[i*.1+.5,Math.cos(i)]]),iterator=current.screenRibbonsSteps(lines,3.6,.5);let step,yields=0;do{step=iterator.next();if(!step.done)yields++;}while(!step.done);assert(yields>1);compare(current.screenRibbons(lines,3.6,.5),step.value);
});
