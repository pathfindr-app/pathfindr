const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c={window:{}};vm.createContext(c);for(const path of ['engine/lobby-networks.js','engine/lobby-network-core.js'])vm.runInContext(fs.readFileSync(path,'utf8'),c);const api=c.window.PathfindrLobbyGraph;
function dijkstra(g,start,end){const cost=new Float64Array(g.points.length).fill(Infinity),closed=new Set();cost[start]=0;while(true){let a=-1;for(let i=0;i<cost.length;i++)if(!closed.has(i)&&(a<0||cost[i]<cost[a]))a=i;if(a<0||!Number.isFinite(cost[a])||a===end)return cost[end];closed.add(a);for(const e of g.adjacency[a])cost[e.to]=Math.min(cost[e.to],cost[a]+e.cost);}}
test('real preview networks retain source nodes, stay in bounds and route on connected roads',()=>{
 const manifest=JSON.parse(fs.readFileSync('engine/lobby-network-sources.json'));
 for(const city of c.window.PathfindrLobbyNetworks){const g=api.graph(city),source=manifest.find(s=>s.id===city.id);assert.equal(g.points.length,source.nodeIds.length);assert.equal(city.edges.length,source.segments);assert(g.component.length>city.nodes.length*.8);
 for(const [lng,lat]of city.nodes)assert(lng>=city.bounds[0]&&lng<=city.bounds[2]&&lat>=city.bounds[1]&&lat<=city.bounds[3]);
 for(const f of [.2,.7]){const a=g.component[Math.floor(g.component.length*f)],b=g.component.at(-1),r=api.search(g,a,b);assert(r.path.length>1);assert(Math.abs(r.cost-dijkstra(g,a,b))<1e-12);for(let i=1;i<r.path.length;i++)assert(g.adjacency[r.path[i-1]].some(e=>e.to===r.path[i]));for(const e of r.events)assert(city.edges[e.edge].includes(e.a)&&city.edges[e.edge].includes(e.b));}}
});
test('preview search handles equal and disconnected endpoints without fabricating a route',()=>{const g=api.graph({nodes:[[0,0],[.01,0],[1,1]],edges:[[0,1]]});assert.equal(api.search(g,0,0).path.length,1);assert.equal(api.search(g,0,2).path.length,0);});
