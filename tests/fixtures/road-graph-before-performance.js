function processRoadData(data) {
    window.PathfindrArchive?.graph(data, GameState.currentCity);
    const processStartedAt = performance.now();
    cancelEndpointPrecompute();
    GameState.roadGraphVersion++;
    GameState.endpointSelection.preparedRounds.clear();
    GameState.endpointSelection.currentPreparedRoute = null;
    GameState.endpointSelection.recentRoutes = [];
    GameState.nodes.clear();
    GameState.edges.clear();
    GameState.edgeList = [];
    GameState.edgeLookup.clear();
    GameState.virtualNodeIds.clear();
    GameState.previewRouteCache.clear();
    RoadSpatialIndex.clear();
    clearScreenSpaceTransientEffects();

    const nodeMap = new Map();
    for (const element of data.elements) {
        if (element.type === 'node') {
            nodeMap.set(element.id, { lat: element.lat, lng: element.lon });
        }
    }

    // Track edges to prevent duplicates
    const edgeSet = new Set();

    for (const element of data.elements) {
        if (element.type === 'way' && element.nodes) {
            const tags = element.tags || {};
            for (let i = 0; i < element.nodes.length - 1; i++) {
                const nodeA = element.nodes[i];
                const nodeB = element.nodes[i + 1];

                if (!nodeMap.has(nodeA) || !nodeMap.has(nodeB)) continue;

                // Create canonical edge key for deduplication
                const edgeKey = getCanonicalEdgeKey(nodeA, nodeB);
                if (edgeSet.has(edgeKey)) continue;
                edgeSet.add(edgeKey);

                if (!GameState.nodes.has(nodeA)) GameState.nodes.set(nodeA, nodeMap.get(nodeA));
                if (!GameState.nodes.has(nodeB)) GameState.nodes.set(nodeB, nodeMap.get(nodeB));

                const posA = nodeMap.get(nodeA);
                const posB = nodeMap.get(nodeB);
                const weight = haversineDistance(posA.lat, posA.lng, posB.lat, posB.lng);

                if (!GameState.edges.has(nodeA)) GameState.edges.set(nodeA, []);
                if (!GameState.edges.has(nodeB)) GameState.edges.set(nodeB, []);

                GameState.edges.get(nodeA).push({ neighbor: nodeB, weight });
                GameState.edges.get(nodeB).push({ neighbor: nodeA, weight });

                const edgeObj = {
                    from: nodeA,
                    to: nodeB,
                    fromPos: posA,
                    toPos: posB,
                    highway: tags.highway || null,
                    name: tags.name || '',
                    ref: tags.ref || '',
                    bridge: tags.bridge || null,
                    tunnel: tags.tunnel || null,
                    layer: Number.isFinite(Number(tags.layer)) ? Number(tags.layer) : 0,
                };
                GameState.edgeList.push(edgeObj);
                GameState.edgeLookup.set(edgeKey, edgeObj);
            }
        }
    }

    // Analyze graph connectivity
    PathfindrRoadMotion.build(GameState.edgeList, haversineDistance);
    AmbientViz.initParticlePool();
    analyzeGraphConnectivity();
    RoadSpatialIndex.build();
    GameState.roadNetworkBounds = calculateRoadNetworkBounds();

    // Invalidate all projected caches - new road data loaded
    invalidateProjectedCaches();

    // Build WebGL buffers for road network (fallback to Canvas if too large)
    if (WebGLRenderer.initialized) {
        const canUseWebGL = WebGLRenderer.buildEdgeBuffers();
        GameState.useWebGL = canUseWebGL;
        if (!canUseWebGL) {
            WebGLRenderer.clear();
        }
    } else {
        GameState.useWebGL = false;
    }

    // Draw road network if custom view is enabled
    if (GameState.showCustomRoads) {
        drawRoadNetwork();
    }

    PathfindrPerformance.graphProcessing = {
        durationMs: performance.now() - processStartedAt,
        nodes: GameState.nodes.size,
        edges: GameState.edgeList.length,
        indexedNodeCells: RoadSpatialIndex.nodeCells.size,
        indexedEdgeCells: RoadSpatialIndex.edgeCells.size,
    };
    if (GameState.currentCity) PathfindrCity.load(GameState.currentCity, GameState.edgeList, data);
    console.log(
        `[Performance] Processed ${GameState.nodes.size} nodes and ${GameState.edgeList.length} edges in ` +
        `${PathfindrPerformance.graphProcessing.durationMs.toFixed(1)}ms`
    );
}

