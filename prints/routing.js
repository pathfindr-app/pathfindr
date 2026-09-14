/* A* keeps memory routes on the actual street graph, never straight-line guesses. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PrintRouting = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  const radians = Math.PI / 180;
  function distance(a, b) { const dy = (b[1] - a[1]) * radians, dx = (b[0] - a[0]) * radians; const h = Math.sin(dy / 2) ** 2 + Math.cos(a[1] * radians) * Math.cos(b[1] * radians) * Math.sin(dx / 2) ** 2; return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h))); }
  function graph(data) {
    const nodes = [], edges = [], indices = new Map();
    function index(p) { const key = p.map(n => n.toFixed(7)).join(','); if (!indices.has(key)) { indices.set(key, nodes.length); nodes.push(p); edges.push([]); } return indices.get(key); }
    for (const road of data.roads) { if (['motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed'].includes(road.kind)) continue; for (let i = 1; i < road.points.length; i++) { const a = index(road.points[i - 1]), b = index(road.points[i]), cost = distance(nodes[a], nodes[b]); if (a !== b) { edges[a].push({ to: b, cost }); edges[b].push({ to: a, cost }); } } }
    return { nodes, edges };
  }
  class Heap {
    items = [];
    push(item) { let i = this.items.push(item) - 1; while (i > 0) { const p = (i - 1) >> 1; if (this.items[p].f <= item.f) break; this.items[i] = this.items[p]; i = p; } this.items[i] = item; }
    pop() { const first = this.items[0], last = this.items.pop(); if (!this.items.length) return first; let i = 0; while (i * 2 + 1 < this.items.length) { let c = i * 2 + 1; if (c + 1 < this.items.length && this.items[c + 1].f < this.items[c].f) c++; if (last.f <= this.items[c].f) break; this.items[i] = this.items[c]; i = c; } this.items[i] = last; return first; }
  }
  function nearest(g, p) { let best = -1, cost = Infinity; g.nodes.forEach((n, i) => { const d = distance(n, p); if (d < cost) { best = i; cost = d; } }); if (cost > 200) throw Error('One pin is more than 200 m from a mapped street. Move it closer to a street and try again.'); return best; }
  function astar(g, from, to) {
    const start = nearest(g, from), end = nearest(g, to), open = new Heap(), costs = new Map([[start, 0]]), previous = new Map();
    open.push({ id: start, g: 0, f: distance(g.nodes[start], g.nodes[end]) });
    while (open.items.length) { const item = open.pop(); if (item.g !== costs.get(item.id)) continue; if (item.id === end) { const route = [end]; while (route.at(-1) !== start) route.push(previous.get(route.at(-1))); return { points: route.reverse().map(i => g.nodes[i]), meters: item.g }; } for (const edge of g.edges[item.id]) { const next = item.g + edge.cost; if (next >= (costs.get(edge.to) ?? Infinity)) continue; costs.set(edge.to, next); previous.set(edge.to, item.id); open.push({ id: edge.to, g: next, f: next + distance(g.nodes[edge.to], g.nodes[end]) }); } }
    throw Error('These pins are on disconnected streets in this map. Try a closer place.');
  }
  function connect(data, markers, mode = 'home') { if (markers.length < 2) throw Error('Add your starting place and at least one destination first.'); const g = graph(data), routes = []; let meters = 0; for (let i = 1; i < markers.length; i++) { const result = astar(g, markers[mode === 'trip' ? i - 1 : 0].pos, markers[i].pos); routes.push(result.points); meters += result.meters; } return { routes, meters }; }
  return { graph, astar, connect, distance };
});
