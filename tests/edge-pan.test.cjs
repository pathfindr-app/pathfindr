const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('engine/edge-pan.js','utf8'),{window});const velocity=window.PathfindrEdgePan.velocity;
const rect={left:0,top:0,right:390,bottom:844},pad={top:96,bottom:86};
test('edge pan has a quiet center and points toward every edge',()=>{
 assert.equal(velocity({x:195,y:400},rect,pad).x,0);assert.equal(velocity({x:195,y:400},rect,pad).y,0);
 assert.ok(velocity({x:5,y:400},rect,pad).x<0);assert.ok(velocity({x:385,y:400},rect,pad).x>0);
 assert.ok(velocity({x:195,y:110},rect,pad).y<0);assert.ok(velocity({x:195,y:750},rect,pad).y>0);
});
test('edge pan eases in, caps diagonal speed, and stops outside the map',()=>{
 assert.ok(velocity({x:385,y:400},rect,pad).x>velocity({x:340,y:400},rect,pad).x);
 const corner=velocity({x:389,y:843},rect,pad);assert.ok(Math.hypot(corner.x,corner.y)<=180.001);
 assert.equal(velocity({x:-1,y:100},rect,pad).x,0);
});
test('camera assistance starts before the old 64px edge band and scales to desktop',()=>{
 assert.ok(velocity({x:300,y:400},rect,pad).x>0);
 const desktop={left:0,top:0,right:1200,bottom:900};
 assert.ok(velocity({x:1000,y:400},desktop,pad).x>0);
 assert.equal(velocity({x:600,y:400},desktop,pad).x,0);
 const nearStart=velocity({x:285,y:400},rect,pad).x;
 assert.ok(nearStart>=0&&nearStart<1);
});
test('route patterns move with the clock and freeze for reduced motion',()=>{
 let reduced=false;const calls=[];
 const ctx={save(){},restore(){},setLineDash(v){calls.push([...v]);},stroke(){}};
 const env={window:{},PathfindrMotion:{reduced:()=>reduced},PathfindrAudio:{state:{enabled:false}},drawSmoothPath(){}};
 vm.runInNewContext(fs.readFileSync('engine/route-cinema.js','utf8'),env);
 const route=env.window.PathfindrRouteCinema.route,points=[{x:0,y:0},{x:100,y:0}];
 route(ctx,points,{r:1,g:2,b:3},1,false);assert.ok(calls.some(a=>a.join(',')==='20,9,2,9'));assert.equal(ctx.lineDashOffset,-34);
 calls.length=0;route(ctx,points,{r:1,g:2,b:3},1,true);assert.ok(calls.some(a=>a.join(',')==='8,10'));assert.equal(ctx.lineDashOffset,-8);
 reduced=true;route(ctx,points,{r:1,g:2,b:3},2,true);assert.equal(ctx.lineDashOffset,0);
});
test('trace diagnostics are bounded and never enter the server report queue',()=>{
 const store=new Map(),window={};
 vm.runInNewContext(fs.readFileSync('engine/route-reports.js','utf8'),{window,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},setInterval(){},addEventListener(){}});
 for(let i=0;i<40;i++)window.PathfindrRouteReports.recordTrace({attempts:i});
 const saved=JSON.parse(store.get('pathfindr-trace-diagnostics-v1'));assert.equal(saved.length,30);assert.equal(saved[0].attempts,10);assert.equal(window.PathfindrRouteReports.pending(),0);
});
test('edge movement travels equally at 30/60/120Hz and decelerates without reversing',()=>{
 const step=window.PathfindrEdgePan.step;
 function simulate(hz){const v={x:0,y:0};let x=0;for(let i=0;i<hz;i++)x+=step(v,{x:180,y:0},1/hz).x;return{x,v};}
 const a=simulate(30),b=simulate(60),c=simulate(120);
 assert.ok(Math.abs(a.x-b.x)<1e-8);assert.ok(Math.abs(c.x-b.x)<1e-8);
 const before=a.v.x,displacement=step(a.v,{x:0,y:0},1/60);assert.ok(a.v.x>0&&a.v.x<before);assert.ok(displacement.x>0);
 const zero=step(a.v,{x:0,y:0},0);assert.equal(zero.x,0);
});
test('full-screen touch navigation does not demand a second finger; trace retains pointer ownership',()=>{
 const source=fs.readFileSync('game.js','utf8');assert.match(source,/cooperativeGestures:\s*false/);
 const trace=fs.readFileSync('engine/trace-input.js','utf8');assert.match(trace,/surface.setPointerCapture\(pointer\)/);assert.match(trace,/this.mode !== 'trace'/);
});
