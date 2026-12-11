const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function loadModule(file, exportsList) {
  const THREE = await import('../vendor/three.module.js');
  const env = { THREE, Math, Map, Set, Float32Array, Array, window: { PathfindrPalette: { colors: { pink: '#fc66d9', text: '#fff9f3', 'map-optimal': '#67e8f9' } } } };
  const source = fs.readFileSync(file, 'utf8')
    .replace(/^import[^\n]+\n/gm, '')
    .replace(/export\s+/g, '');
  vm.runInNewContext(`${source}; globalThis.api = { ${exportsList.join(', ')} };`, env);
  return env.api;
}

test('analyzeSearchTree assigns higher arterial weight to trunk edges, monotonic gDist, and goal proximity', async () => {
  const { analyzeSearchTree } = await loadModule('engine/cinema/astar-fx.js', ['analyzeSearchTree']);
  // Tree: 0 -> 1 -> 2 -> 3 (goal), plus branch 1 -> 4 -> 5, and dead-end 0 -> 6
  const coords = new Map([
    [0, [0, 0]],
    [1, [10, 0]],
    [2, [20, 0]],
    [3, [30, 0]],
    [4, [10, 10]],
    [5, [10, 20]],
    [6, [0, -10]],
  ]);
  const explored = [0, 1, 6, 2, 4, 5, 3];
  const cameFrom = new Map([
    [1, 0],
    [6, 0],
    [2, 1],
    [4, 1],
    [5, 4],
    [3, 2],
  ]);
  const optimalPath = [0, 1, 2, 3];
  const m = analyzeSearchTree(explored, cameFrom, optimalPath, 0, 3, (id) => coords.get(id));

  // Arterial trunk 0-1 has way more descendants than dead-end 0-6.
  assert.ok(m.weight.get('0-1') > m.weight.get('0-6'));
  assert.ok(m.weight.get('1-4') > m.weight.get('4-5'));
  // Goal node has highest heuristic proximity; start has 0.
  assert.equal(m.heur.get(0), 0);
  assert.equal(m.heur.get(3), 1);
  assert.ok(m.heur.get(2) > m.heur.get(1));
  // Cumulative gDist grows strictly along path from start.
  assert.equal(m.gDist.get(0), 0);
  assert.ok(m.gDist.get(1) > 0 && m.gDist.get(2) > m.gDist.get(1) && m.gDist.get(3) > m.gDist.get(2));
  // Optimal edges are tagged.
  assert.equal(m.optimalEdges.has('0-1'), true);
  assert.equal(m.optimalEdges.has('1-2'), true);
  assert.equal(m.optimalEdges.has('2-3'), true);
  assert.equal(m.optimalEdges.has('0-6'), false);
});

test('frontierSamples scales with arterial weight, carries heuristic pull, and supports large pools', async () => {
  const { frontierSamples } = await loadModule('engine/cinema/frontier.js', ['frontierSamples']);
  const heatTimes = new Map();
  const descriptors = new Map();
  for (let i = 0; i < 150; i++) {
    const k = `e${i}`;
    heatTimes.set(k, 0);
    descriptors.set(k, { from: [0, 0], to: [10, 0], meters: 100, weight: i === 0 ? 1 : 0.1, heur: i === 0 ? 0.9 : 0.1 });
  }
  const samples = frontierSamples(heatTimes, descriptors, 0.15);
  // 150 edges * 3 samples = 450 samples, well within the 720 pool (previously truncated at 240).
  assert.equal(samples.length, 450);
  assert.ok(samples[0].size > samples[3].size, 'heavier artery tip should be larger than minor spur');
  assert.equal(samples[0].heur, 0.9);
});
