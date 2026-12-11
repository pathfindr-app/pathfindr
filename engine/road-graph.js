/* Prepared graphs are owned by their roads object and become collectible with it. */
(() => {
  const workerUrl = new URL('road-graph-worker.js?v=56', document.currentScript.src);
  const cache = new WeakMap(), pending = new Map();
  const stats = {source: null, completed: 0, cacheHits: 0, workerFailures: 0, workMs: 0, sendMs: 0};
  let worker = null, unavailable = false, sequence = 0;
  function fallback(roads) {
    return PathfindrWorkQueue.run(PathfindrRoadGraphCore.create(roads), {budgetMs: 2});
  }
  function failWorker() {
    unavailable = true; stats.workerFailures++; stats.source = 'cooperative';
    worker?.terminate(); worker = null;
    for (const {roads, resolve, reject, timer} of pending.values()) {
      clearTimeout(timer); fallback(roads).then(resolve, reject);
    }
    pending.clear();
  }
  function prepare(roads) {
    if (cache.has(roads)) {stats.cacheHits++; return cache.get(roads);}
    const task = new Promise((resolve, reject) => {
      const complete = graph => {stats.completed++; resolve(graph);};
      let submitted = false;
      if (!unavailable && typeof Worker === 'function') {
        try {
          if (!worker) {
            worker = new Worker(workerUrl);
            worker.onerror = event => {event.preventDefault(); failWorker();};
            worker.onmessageerror = failWorker;
            worker.onmessage = ({data}) => {
              const job = pending.get(data.id); if (!job) return;
              pending.delete(data.id); clearTimeout(job.timer);
              if (data.error) {job.reject(Error(data.error)); return;}
              stats.source = 'worker'; stats.workMs = data.workMs;
              job.resolve(data.graph);
            };
          }
          const id = ++sequence, timer = setTimeout(failWorker, 30000);
          pending.set(id, {roads, resolve: complete, reject, timer}); submitted = true;
          const began = performance.now();
          worker.postMessage({id, roads}); stats.sendMs = performance.now() - began;
          return;
        } catch {failWorker(); if (submitted) return;}
      }
      stats.source = 'cooperative'; fallback(roads).then(complete, reject);
    });
    cache.set(roads, task);
    task.catch(() => cache.delete(roads));
    return task;
  }
  async function take(roads) {
    const task = prepare(roads);
    const graph = await task;
    // Drawing inserts virtual nodes into a live graph. Never reuse that mutable instance.
    if (cache.get(roads) === task) cache.delete(roads);
    return graph;
  }
  window.PathfindrRoadGraph = {prepare, take, stats};
})();
