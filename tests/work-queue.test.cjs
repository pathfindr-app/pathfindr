const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){let now=0,id=0;const waits=[],tasks=new Map(),context={window:{},document:{hidden:false},performance:{now:()=>now},setTimeout:(f,delay)=>(waits.push(delay),tasks.set(++id,f),id),clearTimeout:i=>tasks.delete(i)};vm.runInNewContext(fs.readFileSync('engine/work-queue.js','utf8'),context);return{q:context.window.PathfindrWorkQueue,tasks,waits,cost:n=>now+=n,tick(){const [i,f]=tasks.entries().next().value;tasks.delete(i);f();},drain(){let limit=200;while(tasks.size&&limit--)this.tick();assert(limit>0);}};}
test('expensive generator yields browser tasks and preserves its return value',async()=>{const x=fixture(),slices=[];function* work(){for(let i=0;i<20;i++){x.cost(.6);yield;}return 'route';}const promise=x.q.run(work(),{budgetMs:2,onSlice:s=>slices.push(s)});assert.equal(slices.length,0);x.drain();assert.equal(await promise,'route');assert(slices.length>=5);assert(slices.every(s=>s.durationMs<2.5));assert.equal(x.q.stats.active,0);});
test('invalidated city cancels before another graph access',async()=>{const x=fixture();let valid=true,calls=0;function* work(){while(true){calls++;x.cost(1);yield;}}const p=x.q.run(work(),{valid:()=>valid});x.tick();const before=calls;valid=false;x.drain();assert.equal(await p,undefined);assert.equal(calls,before);assert.equal(x.q.stats.cancelled,1);});
test('pause retains work; explicit cancellation clears the scheduled task',async()=>{const x=fixture();let paused=true,calls=0;function* work(){calls++;yield;return 42;}const p=x.q.run(work(),{paused:()=>paused});x.tick();assert.equal(calls,0);paused=false;x.drain();assert.equal(await p,42);const other=x.q.run(work());other.cancel();assert.equal(x.tasks.size,0);assert.equal(await other,undefined);});

test('message-task scheduler makes progress without nested timers and releases ports on completion/cancel',async()=>{
 const context={window:{},document:{hidden:false},performance,MessageChannel,setTimeout(){throw Error('immediate work must use message tasks');},clearTimeout(){}};
 vm.runInNewContext(fs.readFileSync('engine/work-queue.js','utf8'),context);const q=context.window.PathfindrWorkQueue;let count=0;
 function* work(){for(let i=0;i<200;i++){count++;yield;}return 7;}
 assert.equal(await q.run(work(),{budgetMs:.01}),7);assert.equal(count,200);const pending=q.run(work());pending.cancel();assert.equal(await pending,undefined);assert.equal(q.stats.active,0);
});

test('background admission leaves most of each frame available instead of flooding ready tasks',async()=>{
 const x=fixture();function* work(){for(let i=0;i<20;i++){x.cost(.6);yield;}return 1;}
 const pending=x.q.run(work(),{budgetMs:2,minIntervalMs:16});x.tick();assert(x.waits.at(-1)>=13.5);x.drain();assert.equal(await pending,1);
});
