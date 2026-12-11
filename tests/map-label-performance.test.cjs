const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(source=fs.readFileSync('engine/map-labels.js','utf8')){
 let reads=0,pan=0;const elements=[],events={},body={dataset:{gamePhase:'playing'}},log=[];
 function element(){let hidden=false;const el={classList:{contains:()=>false},style:{},append(){},setAttribute(){},addEventListener(){},replaceChildren(){},get hidden(){return hidden;},set hidden(v){hidden=v;log.push('write');},get offsetWidth(){reads++;log.push('read');return 80;},get offsetHeight(){reads++;log.push('read');return 22;}};elements.push(el);return el;}
 const hud={getBoundingClientRect:()=>({bottom:80})},panel={classList:{contains:()=>false}},container={clientWidth:1000,clientHeight:800,getBoundingClientRect:()=>({top:0}),append(){}};
 const map={getZoom:()=>16,getContainer:()=>container,project:p=>({x:p[0]+pan,y:p[1]}),on:(name,fn)=>events[name]=fn,triggerRepaint(){}};
 const env={window:{PathfindrCinemaGame:{active:true}},document:{body,createElement:element,getElementById:id=>id==='gameplay-hud'?hud:panel,querySelectorAll:()=>[]}};
 vm.runInNewContext(source,env);env.window.PathfindrMapLabels.set(map,Array.from({length:20},(_,i)=>({name:'Source label '+i,type:'district',pos:[150+i*10,250]})));
 return{body,log,events,pan:n=>pan=n,visible:()=>elements.filter(e=>e.className?.startsWith('map-place-label ')&&!e.hidden).map(e=>({name:e.className,transform:e.style.transform})),draw:()=>events.render(),reads:()=>reads,stats:env.window.PathfindrMapLabels.stats};
}
test('hidden drawing labels do no layout; visible labels are measured in a batch and reused across pans',()=>{
 const f=fixture();f.draw();assert.equal(f.reads(),0);f.body.dataset.gamePhase='results';f.draw();assert.equal(f.reads(),40);
 const first=f.log.indexOf('read'),last=f.log.lastIndexOf('read');assert(f.log.slice(first,last+1).every(x=>x==='read'),'all measurements precede visibility writes');
 f.events.move();f.draw();assert.equal(f.reads(),40);f.events.resize();f.draw();assert.equal(f.reads(),80);
});

test('visible label placements and collision decisions equal the released implementation after pan and resize',()=>{
 const a=fixture(fs.readFileSync('tests/fixtures/map-labels-before-performance.js','utf8')),b=fixture();
 for(const pan of [0,160,-80,400])for(const f of [a,b]){f.body.dataset.gamePhase='results';f.pan(pan);f.events.move();f.draw();if(f===b)assert.deepEqual(b.visible(),a.visible());}
 for(const f of [a,b]){f.events.resize();f.draw();}assert.deepEqual(b.visible(),a.visible());
});
