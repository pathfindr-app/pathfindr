const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('game.js','utf8');
const roads={elements:[
 ...[1,2,3,4,5,6].map((id,i)=>({type:'node',id,lat:25+i*.002,lon:-80+i*.001})),
 {type:'way',nodes:[1,2,3],tags:{name:'Verified source name',highway:'primary',bridge:'yes',layer:'1'}},
 {type:'way',nodes:[3,2,4],tags:{tunnel:'yes',layer:'invalid'}},
 {type:'way',nodes:[5,6]}, {type:'way',nodes:[1,999]}, {type:'way',nodes:[4,4]},
]};
function run(iterator){let step;do{step=iterator.next();}while(!step.done);return step.value;}
function core(){const e={};vm.runInNewContext(fs.readFileSync('engine/road-graph-core.js','utf8'),e);return e.PathfindrRoadGraphCore;}
const serialized=g=>JSON.stringify({nodes:[...g.nodes],edges:[...g.edges],edgeList:g.edgeList,edgeLookup:[...g.edgeLookup],debug:{...g.debug,largestComponentNodes:[...g.debug.largestComponentNodes]}});
function assertGraphEquivalence(dataset){
 const graph=core(),state={currentCity:{},endpointSelection:{preparedRounds:new Map()},nodes:new Map(),edges:new Map(),edgeList:[],edgeLookup:new Map(),virtualNodeIds:new Set(),previewRouteCache:new Map(),debug:{}};
 const env={window:{},GameState:state,PathfindrPerformance:{},performance,console:{log(){}},cancelEndpointPrecompute(){},RoadSpatialIndex:{clear(){},build(){},nodeCells:new Map(),edgeCells:new Map()},clearScreenSpaceTransientEffects(){},PathfindrRoadMotion:{build(){}},AmbientViz:{initParticlePool(){}},invalidateProjectedCaches(){},WebGLRenderer:{initialized:false},PathfindrCity:{load(){}},getCanonicalEdgeKey:(a,b)=>a<b?`${a}-${b}`:`${b}-${a}`};
 const distance=source.slice(source.indexOf('function haversineDistance('),source.indexOf('function sleep(ms)'));
 const legacyRouting=fs.readFileSync('tests/fixtures/routing-before-performance.js','utf8');
 const bfs=legacyRouting.slice(legacyRouting.indexOf('function analyzeGraphConnectivity()'));
 const bounds=source.slice(source.indexOf('function calculateRoadNetworkBounds()'),source.indexOf('async function processRoadData('));
 vm.runInNewContext(fs.readFileSync('engine/road-motion.js','utf8')+';globalThis.PathfindrRoadMotion=window.PathfindrRoadMotion;'+distance+bfs+bounds+fs.readFileSync('tests/fixtures/road-graph-before-performance.js','utf8'),env);
 env.processRoadData(dataset);const prepared=run(graph.create(dataset));assert.equal(serialized(prepared),serialized(state));
 const spatial=source.slice(source.indexOf('const RoadSpatialIndex ='),source.indexOf('const PathfindrPerformance ='));
 vm.runInNewContext(spatial+';globalThis.index=RoadSpatialIndex;',env);env.index.build();
 assert.equal(JSON.stringify([...prepared.nodeCells]),JSON.stringify([...env.index.nodeCells]));
 assert.equal(JSON.stringify([...prepared.edgeCells]),JSON.stringify([...env.index.edgeCells]));
 assert.equal(JSON.stringify(prepared.bounds),JSON.stringify(state.roadNetworkBounds));
}
test('worker graph equals historical game graph: order, distances, tags, deduplication, missing nodes, self-loops and components',()=>assertGraphEquivalence(roads));
test('complete bundled Miami worker graph and spatial buckets equal the prior main-thread implementation',()=>{
 const env={window:{}};vm.runInNewContext(fs.readFileSync('data/cities/miami.js','utf8'),env);assertGraphEquivalence(env.window.PathfindrCityPacks.miami.roads);
});
function broker(Worker){const env={window:{},document:{currentScript:{src:'https://example.com/engine/road-graph.js'}},URL,Worker,performance,setTimeout,clearTimeout,PathfindrRoadGraphCore:core(),PathfindrWorkQueue:{run:async it=>run(it)}};vm.runInNewContext(fs.readFileSync('engine/road-graph.js','utf8'),env);return env.window.PathfindrRoadGraph;}
test('graph reserve deduplicates preparation and transfers ownership before live drawing can mutate it',async()=>{
 let calls=0;class Worker{constructor(){this.onmessage=null;}postMessage({id,roads}){calls++;queueMicrotask(()=>this.onmessage({data:{id,graph:run(core().create(roads)),workMs:1}}));}terminate(){}}
 const b=broker(Worker),a=b.prepare(roads);assert.equal(b.prepare(roads),a);const first=await b.take(roads);first.nodes.set('virtual',{});const second=await b.take(roads);assert.equal(calls,2);assert.equal(second.nodes.has('virtual'),false);assert.equal(b.stats.cacheHits,2);
});
test('unavailable worker falls back to yielding graph construction',async()=>{
 class Worker{constructor(){throw Error('CSP');}}
 const b=broker(Worker);assert.equal((await b.take(roads)).nodes.size,6);assert.equal(b.stats.source,'cooperative');assert.equal(b.stats.workerFailures,1);
});
test('worker send failure resolves the queued graph exactly once through fallback',async()=>{
 class Worker{postMessage(){throw Error('clone failure');}terminate(){}}
 const b=broker(Worker);await b.take(roads);assert.equal(b.stats.completed,1);assert.equal(b.stats.workerFailures,1);
});
test('late graph preparation cannot replace a different city or clear its active graph',async()=>{
 let finish;const env={lobbySelectionVersion:1,GameState:{currentCity:{name:'A'},roadLoadRequestId:1,nodes:new Map([['keep',{}]])},PathfindrRoadGraph:{take:()=>new Promise(r=>finish=r)}};
 env.performance=performance;
 vm.runInNewContext(source.slice(source.indexOf('async function processRoadData('),source.indexOf('// =============================================================================\n// GAME FLOW')),env);
 const pending=env.processRoadData(roads);env.GameState.currentCity={name:'B'};finish({});assert.equal(await pending,false);assert.equal(env.GameState.nodes.has('keep'),true);
});
test('no periodic lobby reserve warming bypasses player intent during play',()=>{
 assert.doesNotMatch(source,/setInterval\([^\n]*getLobbyCityPreparation\(\)\.warm/);
});

test('cinematic city activation never paints the hidden legacy road network',()=>{
 const env={window:{PathfindrRendererPolicy:{cinematic:true}},getAmbientRoadVisibility(){throw Error('legacy drawing must not run');}};
 vm.runInNewContext(source.slice(source.indexOf('function drawRoadNetwork(ctx)'),source.indexOf('function drawRoadNetworkScanning(')),env);env.drawRoadNetwork();
});

test('cold endpoint selection cannot apply a candidate after its city or graph changes',async()=>{
 let finish,applied=0;const city={},env={GameState:{roadGraphVersion:1,currentRound:2,currentCity:city,endpointSelection:{}},GameController:{phase:'idle'},GamePhase:{IDLE:'idle'},cancelEndpointPrecompute(){},takePreparedEndpointCandidate:()=>null,createEndpointSelection(){return{};},PathfindrWorkQueue:{run:()=>new Promise(r=>finish=r)},applyEndpointCandidate(){applied++;}};
 vm.runInNewContext(source.slice(source.indexOf('async function prepareAndApplyEndpoints()'),source.indexOf('function cancelEndpointPrecompute()')),env);
 const pending=env.prepareAndApplyEndpoints();env.GameState.roadGraphVersion++;finish({startNode:1,endNode:2});assert.equal(await pending,false);assert.equal(applied,0);
});
test('a first-round double click cannot start two searches or enable drawing before readiness',async()=>{
 let finish,calls=0,enabled=0;const env={GameState:{gameMode:'competitive',gameStarted:false,continuousPlay:{enabled:false}},window:{},document:{getElementById:()=>({classList:{remove(){}}})},requestVisualizerFullscreen(){},SoundEngine:{init(){}},GameHaptics:{init(){}},hideInstructions(){},disableDrawing(){},enableDrawing(){enabled++;},GameController:{enterPhase(){},startLoop(){}},GamePhase:{IDLE:'idle',PLAYING:'playing'},prepareAndApplyEndpoints(){calls++;return new Promise(r=>finish=r);},scheduleNextRoundEndpointPrecompute(){},AmbientViz:{start(){}}};
 vm.runInNewContext(source.slice(source.indexOf('async function startGame()'),source.indexOf('async function nextRound()')),env);
 const pending=env.startGame();await env.startGame();assert.equal(calls,1);assert.equal(enabled,0);finish(true);await pending;assert.equal(enabled,1);
});
