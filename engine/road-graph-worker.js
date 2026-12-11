/* One reusable worker. No access to the active map, UI, or game state. */
importScripts('road-graph-core.js?v=56');
self.onmessage = ({data: {id, roads}}) => {
  try {
    const began = performance.now(), iterator = PathfindrRoadGraphCore.create(roads);
    let step;
    do {step = iterator.next();} while (!step.done);
    self.postMessage({id, graph: step.value, workMs: performance.now() - began});
  } catch (error) {self.postMessage({id, error: error.message});}
};
