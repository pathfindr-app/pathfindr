/* Independent preview state; never changes GameState or the active game graph. */
(() => {
    function graph(data) {
        const points=data.nodes.map(([lng,lat])=>[lng*Math.PI/180,Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))]);
        const adjacency=Array.from({length:points.length},()=>[]);
        data.edges.forEach(([a,b],edge)=>{const cost=Math.hypot(points[a][0]-points[b][0],points[a][1]-points[b][1]);adjacency[a].push({to:b,cost,edge});adjacency[b].push({to:a,cost,edge});});
        const seen=new Set();let component=[];
        for(let i=0;i<points.length;i++){if(seen.has(i))continue;const group=[i];seen.add(i);for(let j=0;j<group.length;j++)for(const e of adjacency[group[j]])if(!seen.has(e.to)){seen.add(e.to);group.push(e.to);}if(group.length>component.length)component=group;}
        return {data,points,adjacency,component};
    }
    function search(g,start,end) {
        const heap=[],cost=new Float64Array(g.points.length).fill(Infinity),parent=new Int32Array(g.points.length).fill(-1),closed=new Uint8Array(g.points.length),events=[];
        const h=i=>Math.hypot(g.points[i][0]-g.points[end][0],g.points[i][1]-g.points[end][1]);
        const push=(id,priority)=>{let i=heap.length;heap.push({id,priority});while(i){const p=(i-1)>>1;if(heap[p].priority<=priority)break;heap[i]=heap[p];i=p;}heap[i]={id,priority};};
        const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1].priority<heap[c].priority)c++;if(heap[c].priority>=last.priority)break;heap[i]=heap[c];i=c;}heap[i]=last;}return first.id;};
        cost[start]=0;push(start,h(start));
        while(heap.length){const a=pop();if(closed[a])continue;closed[a]=1;if(a===end)break;for(const e of g.adjacency[a])if(!closed[e.to]&&cost[a]+e.cost<cost[e.to]){cost[e.to]=cost[a]+e.cost;parent[e.to]=a;events.push({a,b:e.to,edge:e.edge});push(e.to,cost[e.to]+h(e.to));}}
        const path=[];if(Number.isFinite(cost[end])){for(let n=end;n!==-1;n=parent[n]){path.push(n);if(n===start)break;}path.reverse();}
        return {path,events,cost:cost[end]};
    }
    window.PathfindrLobbyGraph={graph,search};
})();
