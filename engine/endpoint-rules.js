/* Normal endpoints stay on the street network's connected core, away from structures and spurs. */
(() => {
 let version=null,blocked=new Set();
 function refresh(g){if(version===g.roadGraphVersion)return;version=g.roadGraphVersion;blocked=new Set();const adjacency=new Map();for(const e of g.edgeList||[]){for(const [a,b]of [[e.from,e.to],[e.to,e.from]]){if(!adjacency.has(a))adjacency.set(a,new Set());adjacency.get(a).add(b);}if(/^(motorway|trunk)(?:_link)?$|_link$/.test(e.highway||'')||(e.bridge&&e.bridge!=='no')||(e.tunnel&&e.tunnel!=='no')||(e.layer||0)!==0||e.highway==='service'){blocked.add(e.from);blocked.add(e.to);}}
  // Peel complete dead-end branches, not just their final node.
  const queue=[...adjacency].filter(([,n])=>n.size<2).map(([id])=>id),peeled=new Set();for(let i=0;i<queue.length;i++){const id=queue[i];if(peeled.has(id))continue;peeled.add(id);blocked.add(id);for(const other of adjacency.get(id)||[]){const neighbors=adjacency.get(other);neighbors.delete(id);if(neighbors.size<2&&!peeled.has(other))queue.push(other);}}
 }
 function safe(id,g){refresh(g);const n=g.nodes.get(id),b=window.PathfindrCityPacks?.[g.currentCity?.packId]?.endpointBounds;return !!n&&!blocked.has(id)&&!n.virtual&&(!b||(n.lng>=b[0]&&n.lng<=b[2]&&n.lat>=b[1]&&n.lat<=b[3]));}
 function separation(a,b,recent,distance,threshold=.22){return recent.every(r=>[r.startPos,r.endPos].filter(Boolean).every(p=>distance(a.lat,a.lng,p.lat,p.lng)>=threshold&&distance(b.lat,b.lng,p.lat,p.lng)>=threshold));}
 window.PathfindrEndpointRules={safe,separation};
})();
