'use strict';
const rules=require('../../server/game/rules.cjs');
// Intersections, loops and endpoint choice measure playable structure, not OSM
// geometry vertices or population. Thresholds are a floor, not visual approval.
function assess(pack){
 const g=rules.graph(pack),b=pack.endpointBounds||pack.bounds;
 const inside=n=>n.lng>=b[0]&&n.lng<=b[2]&&n.lat>=b[1]&&n.lat<=b[3];
 const areaKm2=(b[2]-b[0])*111.32*Math.cos((b[1]+b[3])*Math.PI/360)*(b[3]-b[1])*111.32;
 const local=new Map();
 for(const w of pack.roads.elements){if(w.type!=='way'||/^(motorway|trunk)(?:_link)?$|_link$/.test(w.tags?.highway||'')||w.tags?.highway==='service')continue;for(let i=1;i<w.nodes.length;i++){const a=w.nodes[i-1],b=w.nodes[i];for(const [from,to]of [[a,b],[b,a]]){if(!local.has(from))local.set(from,new Set());local.get(from).add(to)}}}
 const junctions=[...local].filter(([id,es])=>inside(g.nodes.get(id))&&es.size>=3).length;
 const safeJunctions=g.safe.filter(id=>(local.get(id)?.size||0)>=3).length;
 // An unsafe endpoint may still be traversable. Removing endpoint-blocked nodes
 // from the road graph destroys real loops at driveway/ramp junctions.
 const unseen=new Set(local.keys()),components=[];
 while(unseen.size){const q=[unseen.values().next().value];unseen.delete(q[0]);let edges=0;for(let i=0;i<q.length;i++){edges+=local.get(q[i]).size;for(const id of local.get(q[i]))if(unseen.delete(id))q.push(id)}components.push({nodes:q.length,edges:edges/2})}
 components.sort((a,b)=>b.nodes-a.nodes);const core=components[0]||{edges:0,nodes:0};const cycles=Math.max(0,core.edges-core.nodes+1),density=junctions/areaKm2;
 const reasons=[];if(junctions<120)reasons.push('Fewer than 120 local-road intersections');if(density<16)reasons.push('Fewer than 16 local-road intersections per square kilometre');if(safeJunctions<80)reasons.push('Fewer than 80 safe branching endpoints');if(cycles<30)reasons.push('Fewer than 30 independent loops in the local street network');
 return {pass:!reasons.length,reasons,metrics:{areaKm2,junctions,junctionsPerKm2:density,safeJunctions,independentLocalLoops:cycles},policy:'balanced-v1',note:'Structural screening only; source, five-route and visual review remain required.'};
}
module.exports={assess};
