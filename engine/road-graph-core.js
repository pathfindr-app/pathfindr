/* Pure OSM → game graph preparation, shared by the worker and cooperative fallback. */
(() => {
  const radians = value => value * (Math.PI / 180);
  function distance(a, b) {
    const lat = radians(b.lat - a.lat), lng = radians(b.lng - a.lng);
    const h = Math.sin(lat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function* create(data) {
    const all = new Map(), nodes = new Map(), edges = new Map(), edgeList = [], edgeLookup = new Map();
    let work = 0;
    for (const element of data.elements) {
      if (element.type === 'node') all.set(element.id, {lat: element.lat, lng: element.lon});
      if (++work % 256 === 0) yield;
    }
    for (const element of data.elements) {
      if (element.type === 'way' && element.nodes) {
        const tags = element.tags || {};
        for (let i = 0; i < element.nodes.length - 1; i++) {
          const from = element.nodes[i], to = element.nodes[i + 1], a = all.get(from), b = all.get(to);
          const key = from < to ? `${from}-${to}` : `${to}-${from}`;
          if (a && b && !edgeLookup.has(key)) {
            if (!nodes.has(from)) nodes.set(from, a);
            if (!nodes.has(to)) nodes.set(to, b);
            const weight = distance(a, b);
            if (!edges.has(from)) edges.set(from, []);
            if (!edges.has(to)) edges.set(to, []);
            edges.get(from).push({neighbor: to, weight});
            edges.get(to).push({neighbor: from, weight});
            const edge = {from, to, fromPos: a, toPos: b, highway: tags.highway || null, name: tags.name || '', ref: tags.ref || '', bridge: tags.bridge || null, tunnel: tags.tunnel || null, layer: Number.isFinite(Number(tags.layer)) ? Number(tags.layer) : 0};
            edgeList.push(edge); edgeLookup.set(key, edge);
          }
          if (++work % 128 === 0) yield;
        }
      }
      if (++work % 256 === 0) yield;
    }
    const visited = new Set(), components = [];
    for (const id of nodes.keys()) {
      if (visited.has(id)) continue;
      const queue = [id]; visited.add(id);
      for (let head = 0; head < queue.length; head++) {
        for (const {neighbor} of edges.get(queue[head]) || []) {
          if (!visited.has(neighbor)) {visited.add(neighbor); queue.push(neighbor);}
        }
        if (++work % 128 === 0) yield;
      }
      components.push(queue);
    }
    components.sort((a, b) => b.length - a.length);
    const largest = new Set(components[0] || []), nodeCells = new Map(), edgeCells = new Map(), junctions = new Map();
    const cellSizeDeg = 0.0015; // Kept equivalent to RoadSpatialIndex; covered by the legacy equivalence test.
    const add = (map, key, value) => {if (!map.has(key)) map.set(key, []); map.get(key).push(value);};
    let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
    for (const [id, pos] of nodes) {
      if (largest.has(id)) {
        add(nodeCells, `${Math.floor(pos.lat / cellSizeDeg)}:${Math.floor(pos.lng / cellSizeDeg)}`, id);
        south = Math.min(south, pos.lat); north = Math.max(north, pos.lat);
        west = Math.min(west, pos.lng); east = Math.max(east, pos.lng);
      }
      if (++work % 128 === 0) yield;
    }
    for (let index = 0; index < edgeList.length; index++) {
      const edge = edgeList[index];
      edge.motionMeters = Math.max(0.1, distance(edge.fromPos, edge.toPos) * 1000);
      add(junctions, edge.from, {index, reverse: false}); add(junctions, edge.to, {index, reverse: true});
      if (largest.has(edge.from) && largest.has(edge.to)) {
        const minLat = Math.floor(Math.min(edge.fromPos.lat, edge.toPos.lat) / cellSizeDeg), maxLat = Math.floor(Math.max(edge.fromPos.lat, edge.toPos.lat) / cellSizeDeg);
        const minLng = Math.floor(Math.min(edge.fromPos.lng, edge.toPos.lng) / cellSizeDeg), maxLng = Math.floor(Math.max(edge.fromPos.lng, edge.toPos.lng) / cellSizeDeg);
        for (let lat = minLat; lat <= maxLat; lat++) for (let lng = minLng; lng <= maxLng; lng++) {
          add(edgeCells, `${lat}:${lng}`, edge);
          if (++work % 128 === 0) yield;
        }
      }
      if (++work % 128 === 0) yield;
    }
    const bounds = [south, west, north, east].every(Number.isFinite) ? {south, west, north, east, centerLat: (south + north) * 0.5, centerLng: (west + east) * 0.5} : null;
    return {nodes, edges, edgeList, edgeLookup, nodeCells, edgeCells, cellSizeDeg, junctions, bounds, debug: {graphComponents: components.length, largestComponent: components[0]?.length || 0, componentSizes: components.map(c => c.length), largestComponentNodes: largest}};
  }
  globalThis.PathfindrRoadGraphCore = {create};
})();
