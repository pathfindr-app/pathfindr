const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const flush=()=>new Promise(setImmediate);
function fixture(){const env={window:{}},tasks=[],published=[],discarded=[];let finishWarm;
 vm.runInNewContext(fs.readFileSync('engine/scene-preparation.js','utf8'),env);
 const controller=env.window.PathfindrScenePreparation.create({build:target=>({target}),run(iterator,valid){let resolve;const p=new Promise(r=>resolve=r);p.cancel=()=>resolve();tasks.push({iterator,valid,resolve});return p;},warm:()=>new Promise(r=>finishWarm=r),publish:(payload,target)=>published.push(target),discard:p=>discarded.push(p),failed:error=>{throw error;}});
 return{controller,tasks,published,discarded,warmed:()=>finishWarm()};}
test('complete scene publishes only after shader warming; duplicate requests do not repeat geometry',async()=>{const x=fixture(),target={};x.controller.request(target,()=>true);x.controller.request(target,()=>true);assert.equal(x.tasks.length,1);x.tasks[0].resolve({geometry:true});await flush();assert.equal(x.published.length,0);x.warmed();await flush();assert.deepEqual(x.published,[target]);assert.equal(x.controller.request(target,()=>true),true);});
test('superseded geometry is canceled; only the newest city can publish',async()=>{const x=fixture(),old={},next={};x.controller.request(old,()=>true);x.controller.request(next,()=>true);await flush();assert.equal(x.tasks.length,2);x.tasks[1].resolve({city:'next'});await flush();x.warmed();await flush();assert.deepEqual(x.published,[next]);});
test('superseding a shader warm waits for it before disposing/rebuilding the scene',async()=>{const x=fixture(),old={},next={},payload={city:'old'};x.controller.request(old,()=>true);x.tasks[0].resolve(payload);await flush();x.controller.request(next,()=>true);assert.equal(x.tasks.length,1);x.warmed();await flush();assert.deepEqual(x.discarded,[payload]);assert.equal(x.tasks.length,2);assert.equal(x.published.length,0);x.controller.cancel();await flush();});
test('leaving the session during warm rejects publication and disposes prepared resources',async()=>{const x=fixture(),payload={};let valid=true;x.controller.request({},()=>valid);x.tasks[0].resolve(payload);await flush();valid=false;x.warmed();await flush();assert.equal(x.published.length,0);assert.deepEqual(x.discarded,[payload]);});

test('readiness waiters resolve only after warm publication and are released on cancellation',async()=>{
 const x=fixture(),target={};let done=false;const pending=x.controller.whenReady(target,()=>true).then(value=>{done=true;return value;});
 x.tasks[0].resolve({});await flush();assert.equal(done,false);x.warmed();assert.equal(await pending,true);
 const other=x.controller.whenReady({},()=>true);x.controller.cancel();assert.equal(await other,false);await flush();
});
