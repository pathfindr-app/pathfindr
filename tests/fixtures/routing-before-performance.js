// Historical routing/component baseline from the verified 2026-10-31 UI release.
const AStarFrontiers = new WeakMap();
const AStarMusicalTrees = new WeakMap();
function runAStar(startNode, endNode, options = {}) {
    const search = createAStarSearch(startNode, endNode, options);
    let step;
    do { step = search.next(); } while (!step.done);
    return step.value;
}

// Same algorithm/results for both modes; the autonomous presentation yields
// between small batches so large graphs cannot monopolize the main thread.
function* createAStarSearch(startNode, endNode, options = {}) {
    const { trackExplored = true } = options;
    const openSet = new MinHeap();
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map();
    const fScore = new Map();
    const exploredOrder = trackExplored ? [] : null;
    const frontier = trackExplored ? new Map() : null;
    if (frontier) AStarFrontiers.set(exploredOrder, frontier);
    if (frontier) AStarMusicalTrees.set(exploredOrder,cameFrom);

    gScore.set(startNode, 0);
    const endPos = GameState.nodes.get(endNode);
    fScore.set(startNode, heuristic(GameState.nodes.get(startNode), endPos));
    openSet.insert({ node: startNode, priority: fScore.get(startNode) });

    let iterations = 0;
    while (!openSet.isEmpty()) {
        if (++iterations % 128 === 0) yield;
        const current = openSet.extractMin().node;

        if (current === endNode) {
            const path = [current];
            let node = current;
            while (cameFrom.has(node)) {
                node = cameFrom.get(node);
                path.unshift(node);
            }
            return { path, explored: exploredOrder || [] };
        }

        if (closedSet.has(current)) continue;
        closedSet.add(current);
        if (exploredOrder) exploredOrder.push(current);
        const discovered = [];
        if (frontier) frontier.set(current, discovered);

        for (const { neighbor, weight } of (GameState.edges.get(current) || [])) {
            if (closedSet.has(neighbor)) continue;

            const tentativeG = gScore.get(current) + weight;
            if (!gScore.has(neighbor) || tentativeG < gScore.get(neighbor)) {
                cameFrom.set(neighbor, current);
                if (frontier) discovered.push(neighbor);
                gScore.set(neighbor, tentativeG);
                const f = tentativeG + heuristic(GameState.nodes.get(neighbor), endPos);
                fScore.set(neighbor, f);
                openSet.insert({ node: neighbor, priority: f });
            }
        }
    }

    return { path: [], explored: exploredOrder || [] };
}

function heuristic(posA, posB) {
    return haversineDistance(posA.lat, posA.lng, posB.lat, posB.lng);
}

class MinHeap {
    constructor() { this.heap = []; }

    insert(item) {
        this.heap.push(item);
        this.bubbleUp(this.heap.length - 1);
    }

    extractMin() {
        if (this.heap.length === 0) return null;
        const min = this.heap[0];
        const last = this.heap.pop();
        if (this.heap.length > 0) {
            this.heap[0] = last;
            this.bubbleDown(0);
        }
        return min;
    }

    isEmpty() { return this.heap.length === 0; }

    bubbleUp(index) {
        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            if (this.heap[parent].priority <= this.heap[index].priority) break;
            [this.heap[parent], this.heap[index]] = [this.heap[index], this.heap[parent]];
            index = parent;
        }
    }

    bubbleDown(index) {
        while (true) {
            const left = 2 * index + 1;
            const right = 2 * index + 2;
            let smallest = index;
            if (left < this.heap.length && this.heap[left].priority < this.heap[smallest].priority) smallest = left;
            if (right < this.heap.length && this.heap[right].priority < this.heap[smallest].priority) smallest = right;
            if (smallest === index) break;
            [this.heap[smallest], this.heap[index]] = [this.heap[index], this.heap[smallest]];
            index = smallest;
        }
    }
}

// =============================================================================
// OPTIMIZED VISUALIZATION
function analyzeGraphConnectivity() {
    const visited = new Set();
    const components = [];

    for (const nodeId of GameState.nodes.keys()) {
        if (visited.has(nodeId)) continue;

        // BFS to find all nodes in this component
        const component = [];
        const queue = [nodeId];

        while (queue.length > 0) {
            const current = queue.shift();
            if (visited.has(current)) continue;
            visited.add(current);
            component.push(current);

            const neighbors = GameState.edges.get(current) || [];
            for (const { neighbor } of neighbors) {
                if (!visited.has(neighbor)) {
                    queue.push(neighbor);
                }
            }
        }

        components.push(component);
    }

    // Sort by size descending
    components.sort((a, b) => b.length - a.length);

    GameState.debug.graphComponents = components.length;
    GameState.debug.largestComponent = components.length > 0 ? components[0].length : 0;
    GameState.debug.componentSizes = components.map(c => c.length);

    // Store the largest component's nodes for potential use
    GameState.debug.largestComponentNodes = components.length > 0 ? new Set(components[0]) : new Set();
}

function toggleDebugMode(){}
