/**
 * pathfindr
 * A maze game using real-world maps
 * Blade Runner Edition - Web Audio synthesis + optimized visualization
 */

// =============================================================================
// CONFIGURATION
// =============================================================================

const CONFIG = {
    defaultLocation: {
        lat: 47.6062,
        lng: -122.3321,
        zoom: 15,
        name: "Seattle, WA"
    },

    // US Cities for random selection (with optional districts)
    usCities: [
        {
            lat: 40.7128, lng: -74.0060, name: "New York, NY", zoom: 15,
            districts: [
                { lat: 40.7580, lng: -73.9855, name: "Midtown Manhattan", zoom: 16 },
                { lat: 40.7484, lng: -73.9857, name: "Times Square", zoom: 16 },
                { lat: 40.7061, lng: -74.0087, name: "Financial District", zoom: 16 },
                { lat: 40.7282, lng: -73.7949, name: "Queens", zoom: 15 },
                { lat: 40.6782, lng: -73.9442, name: "Brooklyn", zoom: 15 },
                { lat: 40.8448, lng: -73.8648, name: "The Bronx", zoom: 15 },
            ]
        },
        {
            lat: 34.0522, lng: -118.2437, name: "Los Angeles, CA", zoom: 15,
            districts: [
                { lat: 34.1022, lng: -118.3260, name: "Hollywood", zoom: 16 },
                { lat: 34.0195, lng: -118.4912, name: "Santa Monica", zoom: 16 },
                { lat: 34.0407, lng: -118.2468, name: "Downtown LA", zoom: 16 },
                { lat: 34.0259, lng: -118.7798, name: "Malibu", zoom: 15 },
                { lat: 33.9850, lng: -118.4695, name: "Venice Beach", zoom: 16 },
            ]
        },
        {
            lat: 41.8781, lng: -87.6298, name: "Chicago, IL", zoom: 15,
            districts: [
                { lat: 41.8827, lng: -87.6233, name: "The Loop", zoom: 16 },
                { lat: 41.9142, lng: -87.6345, name: "Lincoln Park", zoom: 16 },
                { lat: 41.8947, lng: -87.6116, name: "Magnificent Mile", zoom: 16 },
                { lat: 41.8507, lng: -87.6512, name: "Pilsen", zoom: 16 },
            ]
        },
        { lat: 29.7604, lng: -95.3698, name: "Houston, TX", zoom: 15 },
        { lat: 33.4484, lng: -112.0740, name: "Phoenix, AZ", zoom: 15 },
        { lat: 39.9526, lng: -75.1652, name: "Philadelphia, PA", zoom: 15 },
        { lat: 29.4241, lng: -98.4936, name: "San Antonio, TX", zoom: 15 },
        { lat: 32.7767, lng: -96.7970, name: "Dallas, TX", zoom: 15 },
        { lat: 37.3382, lng: -121.8863, name: "San Jose, CA", zoom: 15 },
        { lat: 30.2672, lng: -97.7431, name: "Austin, TX", zoom: 15 },
        {
            lat: 37.7749, lng: -122.4194, name: "San Francisco, CA", zoom: 15,
            districts: [
                { lat: 37.7879, lng: -122.4074, name: "Financial District", zoom: 16 },
                { lat: 37.7599, lng: -122.4148, name: "Mission District", zoom: 16 },
                { lat: 37.8044, lng: -122.4194, name: "North Beach", zoom: 16 },
                { lat: 37.7694, lng: -122.4862, name: "Golden Gate Park", zoom: 15 },
                { lat: 37.7651, lng: -122.4195, name: "Castro", zoom: 16 },
            ]
        },
        { lat: 47.6062, lng: -122.3321, name: "Seattle, WA", zoom: 15 },
        { lat: 39.7392, lng: -104.9903, name: "Denver, CO", zoom: 15 },
        { lat: 42.3601, lng: -71.0589, name: "Boston, MA", zoom: 15 },
        { lat: 33.7490, lng: -84.3880, name: "Atlanta, GA", zoom: 15 },
        { lat: 25.7617, lng: -80.1918, name: "Miami, FL", zoom: 15 },
        { lat: 38.9072, lng: -77.0369, name: "Washington, DC", zoom: 15 },
        { lat: 36.1627, lng: -86.7816, name: "Nashville, TN", zoom: 15 },
        { lat: 45.5152, lng: -122.6784, name: "Portland, OR", zoom: 15 },
        { lat: 35.2271, lng: -80.8431, name: "Charlotte, NC", zoom: 15 },
        { lat: 32.7157, lng: -117.1611, name: "San Diego, CA", zoom: 15 },
        { lat: 44.9778, lng: -93.2650, name: "Minneapolis, MN", zoom: 15 },
        { lat: 39.0997, lng: -94.5786, name: "Kansas City, MO", zoom: 15 },
        { lat: 36.1699, lng: -115.1398, name: "Las Vegas, NV", zoom: 15 },
        { lat: 43.0389, lng: -87.9065, name: "Milwaukee, WI", zoom: 15 },
    ],

    // Global Cities for random selection (with optional districts)
    globalCities: [
        {
            lat: 30.0309, lng: 31.4725, name: "New Cairo, Egypt", zoom: 15,
            wikiName: "New Cairo",  // For Wikipedia lookups
            districts: [
                { lat: 30.0309, lng: 31.4725, name: "Lotus District", zoom: 16, isDefault: true },
                { lat: 30.0254, lng: 31.4615, name: "Fifth Settlement", zoom: 16 },
                { lat: 30.0074, lng: 31.4934, name: "Rehab City", zoom: 16 },
                { lat: 29.9870, lng: 31.4356, name: "Madinaty", zoom: 16 },
            ]
        },
        {
            lat: 51.5074, lng: -0.1278, name: "London, UK", zoom: 15,
            districts: [
                { lat: 51.5137, lng: -0.0984, name: "City of London", zoom: 16 },
                { lat: 51.5014, lng: -0.1419, name: "Westminster", zoom: 16 },
                { lat: 51.5083, lng: -0.0758, name: "Tower Bridge", zoom: 16 },
                { lat: 51.5290, lng: -0.1255, name: "Camden", zoom: 16 },
                { lat: 51.4613, lng: -0.1156, name: "Brixton", zoom: 16 },
            ]
        },
        {
            lat: 48.8566, lng: 2.3522, name: "Paris, France", zoom: 15,
            districts: [
                { lat: 48.8584, lng: 2.2945, name: "Eiffel Tower", zoom: 16 },
                { lat: 48.8606, lng: 2.3376, name: "Le Marais", zoom: 16 },
                { lat: 48.8867, lng: 2.3431, name: "Montmartre", zoom: 16 },
                { lat: 48.8530, lng: 2.3499, name: "Latin Quarter", zoom: 16 },
                { lat: 48.8738, lng: 2.2950, name: "Champs-Élysées", zoom: 16 },
            ]
        },
        {
            lat: 35.6762, lng: 139.6503, name: "Tokyo, Japan", zoom: 15,
            districts: [
                { lat: 35.6595, lng: 139.7004, name: "Shibuya", zoom: 16 },
                { lat: 35.6938, lng: 139.7036, name: "Shinjuku", zoom: 16 },
                { lat: 35.7100, lng: 139.8107, name: "Akihabara", zoom: 16 },
                { lat: 35.6654, lng: 139.7707, name: "Ginza", zoom: 16 },
                { lat: 35.7148, lng: 139.7967, name: "Ueno", zoom: 16 },
            ]
        },
        { lat: 52.5200, lng: 13.4050, name: "Berlin, Germany", zoom: 15 },
        { lat: 55.7558, lng: 37.6173, name: "Moscow, Russia", zoom: 15 },
        { lat: 39.9042, lng: 116.4074, name: "Beijing, China", zoom: 15 },
        { lat: -33.8688, lng: 151.2093, name: "Sydney, Australia", zoom: 15 },
        { lat: 19.4326, lng: -99.1332, name: "Mexico City, Mexico", zoom: 15 },
        { lat: -23.5505, lng: -46.6333, name: "São Paulo, Brazil", zoom: 15 },
        { lat: 28.6139, lng: 77.2090, name: "New Delhi, India", zoom: 15 },
        { lat: 31.2304, lng: 121.4737, name: "Shanghai, China", zoom: 15 },
        { lat: 41.9028, lng: 12.4964, name: "Rome, Italy", zoom: 15 },
        { lat: 40.4168, lng: -3.7038, name: "Madrid, Spain", zoom: 15 },
        { lat: 52.3676, lng: 4.9041, name: "Amsterdam, Netherlands", zoom: 15 },
        { lat: 59.3293, lng: 18.0686, name: "Stockholm, Sweden", zoom: 15 },
        { lat: 50.0755, lng: 14.4378, name: "Prague, Czechia", zoom: 15 },
        { lat: 47.4979, lng: 19.0402, name: "Budapest, Hungary", zoom: 15 },
        { lat: 41.0082, lng: 28.9784, name: "Istanbul, Turkey", zoom: 15 },
        { lat: 1.3521, lng: 103.8198, name: "Singapore", zoom: 15 },
        { lat: 22.3193, lng: 114.1694, name: "Hong Kong", zoom: 15 },
        { lat: 37.5665, lng: 126.9780, name: "Seoul, South Korea", zoom: 15 },
        { lat: -34.6037, lng: -58.3816, name: "Buenos Aires, Argentina", zoom: 15 },
        { lat: 6.5244, lng: 3.3792, name: "Lagos, Nigeria", zoom: 15 },
        { lat: -33.9249, lng: 18.4241, name: "Cape Town, South Africa", zoom: 15 },
        { lat: 35.6892, lng: 51.3890, name: "Tehran, Iran", zoom: 15 },
    ],

    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    totalRounds: 5,
    minRoutePoints: 2,

    // Segment distance limits by difficulty (in km)
    segmentDistance: {
        hard: 0.1,     // 100 meters - very granular, requires many precise clicks
        medium: 0.2,   // 200 meters - challenging, thoughtful routing
        easy: 0.5      // 500 meters - relaxed gameplay
    },

    // Visualization settings - ENHANCED for vibrant effects
    viz: {
        explorationDelay: 12,       // ms between exploration batches (slower = more visible)
        batchSize: 4,               // nodes per batch (fewer = more visible progression)
        nodeGlowRadius: 22,         // ENHANCED: larger glow radius
        edgeWidth: 5,               // ENHANCED: thicker edges
        heatDecay: 0.998,           // VERY slow decay for maximum persistence
        heatFloor: 0.6,             // HIGH floor so explored areas stay bright
        pulseSpeed: 0.065,          // pulse animation speed
        particleCount: 35,          // particles during exploration
        pathTraceSpeed: 8,          // path tracing speed (slower for more drama)
        maxParticles: 120,          // max particles allowed
        glowIntensity: 1.6,         // glow multiplier (brighter)
        saturationBoost: 1.3,       // color saturation boost
    },

    // ═══════════════════════════════════════════════════════════════════════════
    // UNIFIED COLOR SYSTEM - One color per round, three shades (hot/mid/cool)
    // ═══════════════════════════════════════════════════════════════════════════
    // COOL → HOT progression: difficulty increases as colors get warmer
    color: {
        // Base colors for each round - cool to hot progression
        // Round colors - DISTINCT, no purple/magenta to avoid confusion
        rounds: [
            { r: 0,   g: 230, b: 255, name: 'Cyan'     },  // Round 1: Electric Cyan
            { r: 100, g: 255, b: 100, name: 'Lime'     },  // Round 2: Bright Lime Green
            { r: 255, g: 220, b: 0,   name: 'Gold'     },  // Round 3: Electric Gold
            { r: 255, g: 100, b: 50,  name: 'Orange'   },  // Round 4: Neon Orange
            { r: 255, g: 50,  b: 50,  name: 'Red'      },  // Round 5: Hot Red (no purple!)
        ],

        // Shade multipliers for the three intensity levels
        // SIMPLIFIED: All shades use SAME hue, only brightness varies slightly
        // This keeps each round visually unified
        shades: {
            hot:  { brightness: 1.0 },   // Optimal path - full brightness
            mid:  { brightness: 1.0 },   // User path - same as optimal (distinguished by thickness)
            cool: { brightness: 0.7 },   // Exploration falloff - slightly dimmer, SAME HUE
        },

        // Get base color for a round
        getBase(roundNumber) {
            return this.rounds[(roundNumber - 1) % this.rounds.length];
        },

        // Get base color by index (for explorer/visualizer)
        getBaseByIndex(index) {
            return this.rounds[index % this.rounds.length];
        },

        // Apply shade to base color (hot/mid/cool)
        applyShade(base, shade) {
            const s = this.shades[shade] || this.shades.mid;
            return {
                r: Math.round(Math.min(255, base.r * s.brightness)),
                g: Math.round(Math.min(255, base.g * s.brightness)),
                b: Math.round(Math.min(255, base.b * s.brightness)),
            };
        },

        // Get full theme for a round with all three shades
        getTheme(roundNumber) {
            const base = this.getBase(roundNumber);
            return {
                base: base,
                hot: this.applyShade(base, 'hot'),      // Optimal path
                mid: this.applyShade(base, 'mid'),      // User path
                cool: this.applyShade(base, 'cool'),    // Ambient history
                name: base.name,
            };
        },

        // Get theme by index (for explorer/visualizer history cycling)
        getThemeByIndex(index) {
            const base = this.getBaseByIndex(index);
            return {
                base: base,
                hot: this.applyShade(base, 'hot'),
                mid: this.applyShade(base, 'mid'),
                cool: this.applyShade(base, 'cool'),
                name: base.name,
            };
        },

        // Ambient road colors - NEUTRAL dark grays so they don't compete with round colors
        ambient: {
            core:  { r: 80, g: 75, b: 70 },   // Warm dark gray
            mid:   { r: 60, g: 55, b: 55 },   // Medium gray
            outer: { r: 45, g: 42, b: 45 },   // Dark gray
        },

        // User path - ALWAYS WHITE for instant recognition
        // This stays constant across all rounds so players always know "this is MY path"
        userPath: { r: 255, g: 255, b: 255, name: 'White' },

        // Optimal path - ALWAYS CYAN for instant recognition
        // Distinct from round colors for clarity
        optimalPath: { r: 80, g: 240, b: 255, name: 'Cyan' },

        getAmbient() {
            return this.ambient;
        },

        getUserPathColor() {
            return PathfindrPalette.rgb('map-player');
        },

        getOptimalPathColor() {
            return PathfindrPalette.rgb('map-optimal');
        },
    },

    // Electricity effect settings
    electricity: {
        pulseCount: 8,              // traveling pulses per path
        pulseSpeed: 0.003,          // pulse travel speed
        flickerIntensity: 0.15,     // line flicker amount
        arcFrequency: 0.02,         // chance of arc spark per frame
        wobbleAmount: 1.5,          // pixel wobble from noise
        idleIntensity: 0.65,        // brightness of idle/persistent paths (bumped for better visibility)
        activeIntensity: 1.0,       // brightness of active round
        visualizerIdleIntensity: 1.0, // Full intensity - explored edges NEVER fade
    },

    // Living Network - keeps visualization alive after pathfinding completes
    livingNetwork: {
        breatheSpeed: 0.3,          // Slower breathing for more dramatic effect
        breatheMin: 0.75,           // Higher minimum - paths never get too dim
        breatheMax: 1.0,            // Maximum brightness during breath
        rippleInterval: 2000,       // More frequent ripple waves
        rippleSpeed: 0.12,          // Slightly slower ripple spread
        rippleDuration: 2000,       // Longer lasting ripples
        powerPulseSpeed: 0.006,     // Slower, more visible energy pulses
        powerPulseCount: 16,        // More energy pulses along paths
        powerGlowIntensity: 1.8,    // Brighter optimal path glow
        sparkChance: 0.025,         // More frequent sparks
    },

    maxScore: 1000,
    // Multiple Overpass servers for fallback reliability
    overpassServers: [
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
        'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
    ],
    overpassUrl: 'https://overpass-api.de/api/interpreter', // Default, will rotate on failure
    nominatimUrl: 'https://nominatim.openstreetmap.org/search',

    // Supabase Edge Function URL for city facts
    cityFactsUrl: 'https://wxlglepsypmpnupxexoc.supabase.co/functions/v1/get-city-facts',

    // Supabase Edge Function URL for random cities
    randomCityUrl: 'https://wxlglepsypmpnupxexoc.supabase.co/functions/v1/get-random-city',
};

const PLAYABLE_HIGHWAY_REGEX = '^(motorway|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|service|unclassified|living_street|pedestrian|motorway_link)$';

const SNAP_HIGHWAY_PENALTIES = Object.freeze({
    motorway_link: 18,
    trunk: 10,
    trunk_link: 14,
    primary_link: 8,
    secondary_link: 6,
    tertiary_link: 4,
    service: 10,
    pedestrian: 4,
    living_street: 2,
    unclassified: 1,
});

function buildRoadNetworkQuery(bounds) {
    return `
        [out:json][timeout:25];
        (
            way["highway"~"${PLAYABLE_HIGHWAY_REGEX}"]
            (${bounds.south},${bounds.west},${bounds.north},${bounds.east});
        );
        out body;
        >;
        out skel qt;
    `;
}

// =============================================================================
// STREAM MODE (24/7 BROADCAST RUNTIME)
// =============================================================================

function parseUrlFlag(value, defaultValue = false) {
    if (value == null) return defaultValue;
    const normalized = String(value).trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function parseUrlInt(value, defaultValue) {
    const parsed = parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : defaultValue;
}

const StreamConfig = (() => {
    const params = new URLSearchParams(window.location.search);
    const enabled = parseUrlFlag(params.get('stream'), false);
    const autostart = (params.get('autostart') || '').trim().toLowerCase();
    const backend = (params.get('streamBackend') || 'local').trim().toLowerCase();
    const supabaseFunctionBase = window?.PathfindrConfig?.supabase?.url
        ? `${window.PathfindrConfig.supabase.url}/functions/v1`
        : null;
    const defaultCityApi = (backend === 'supabase' && supabaseFunctionBase)
        ? `${supabaseFunctionBase}/stream-queue-next`
        : '/api/next-city';
    const defaultStateApi = (backend === 'supabase' && supabaseFunctionBase)
        ? `${supabaseFunctionBase}/stream-state`
        : '/api/stream-state';

    return {
        enabled,
        backend,
        autostartMode: autostart || (enabled ? 'visualizer' : ''),
        noEscExit: parseUrlFlag(params.get('streamNoEscExit'), enabled),
        hideUi: parseUrlFlag(params.get('streamHideUI'), false),
        cityApiUrl: (params.get('streamCityApi') || defaultCityApi).trim(),
        stateApiUrl: (params.get('streamStateApi') || defaultStateApi).trim(),
        requestTimeoutMs: parseUrlInt(params.get('streamApiTimeoutMs'), 3500),
        heartbeatIntervalMs: parseUrlInt(params.get('streamHeartbeatMs'), 15000),
        pushState: parseUrlFlag(params.get('streamStatePush'), enabled),
        streamStartMs: Date.now(),
        lastHeartbeatPushAt: 0,
        lastErrorLogAt: 0,
    };
})();

function shouldAutostartStreamVisualizer() {
    return StreamConfig.enabled && StreamConfig.autostartMode === 'visualizer';
}

function applyStreamUiMode() {
    if (!StreamConfig.hideUi) return;

    // Keep stream visuals clean; external overlays can provide metadata/CTA.
    const toHide = [
        'mode-selector',
        'splash-screen',
        'mode-exit-btn',
        'fullscreen-btn',
        'location-search-inline',
        'mobile-menu-btn'
    ];

    toHide.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
}

function logStreamError(error) {
    const now = Date.now();
    if (now - StreamConfig.lastErrorLogAt < 30000) return;
    StreamConfig.lastErrorLogAt = now;
    console.warn('[StreamMode] City override unavailable:', error?.message || error);
}

function normalizeStreamCityPayload(payload) {
    if (!payload) return null;

    const candidate = payload.city || payload.nextCity || payload.location || payload;
    if (!candidate || candidate.skip === true || candidate.available === false) return null;

    const rawName = candidate.name || candidate.city || candidate.location;
    const lat = Number(candidate.lat ?? candidate.latitude);
    const lng = Number(candidate.lng ?? candidate.lon ?? candidate.longitude);
    const zoom = Number(candidate.zoom);

    let city = null;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
        city = {
            lat,
            lng,
            zoom: Number.isFinite(zoom) ? zoom : 15,
            name: (typeof rawName === 'string' && rawName.trim()) ? rawName.trim() : `${lat.toFixed(4)}, ${lng.toFixed(4)}`
        };
    } else if (typeof rawName === 'string' && rawName.trim()) {
        city = findCityByName(rawName.trim());
    }

    if (!city) return null;

    const requestedBy = candidate.requestedBy || payload.requestedBy || null;
    const requestId = candidate.requestId || payload.requestId || null;
    const queueDepthRaw = candidate.queueDepth ?? payload.queueDepth;
    const queueDepth = Number(queueDepthRaw);

    if (typeof requestedBy === 'string' && requestedBy.trim()) {
        city.requestedBy = requestedBy.trim();
    }
    if (requestId != null) {
        city.requestId = requestId;
    }
    if (Number.isFinite(queueDepth)) {
        city.queueDepth = queueDepth;
    }

    return city;
}

function findCityByName(name) {
    if (typeof name !== 'string') return null;
    const normalized = name.trim().toLowerCase();
    if (!normalized) return null;

    const allCities = [...CONFIG.usCities, ...CONFIG.globalCities];

    const exactCity = allCities.find(city => (city.name || '').toLowerCase() === normalized);
    if (exactCity) return maybePickDistrict(exactCity);

    for (const city of allCities) {
        if (!city.districts || city.districts.length === 0) continue;
        const district = city.districts.find(d => (d.name || '').toLowerCase() === normalized);
        if (district) {
            return {
                lat: district.lat,
                lng: district.lng,
                zoom: district.zoom || city.zoom || 15,
                name: `${district.name}, ${city.name.split(',')[0]}`,
                parentCity: city.name,
                wikiName: city.wikiName,
                isDistrict: true,
            };
        }
    }

    const partialCity = allCities.find(city => (city.name || '').toLowerCase().includes(normalized));
    if (partialCity) return maybePickDistrict(partialCity);

    return null;
}

async function fetchStreamOverrideCity() {
    if (!StreamConfig.enabled || !StreamConfig.cityApiUrl) return null;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), StreamConfig.requestTimeoutMs);

    try {
        const response = await fetch(StreamConfig.cityApiUrl, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            cache: 'no-store',
            signal: controller.signal
        });

        if (response.status === 204) return null;
        if (!response.ok) return null;

        const payload = await response.json();
        return normalizeStreamCityPayload(payload);
    } catch (error) {
        logStreamError(error);
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
}

function pushStreamState(eventType, city = null) {
    if (!StreamConfig.enabled || !StreamConfig.pushState || !StreamConfig.stateApiUrl) return;
    const nowMs = Date.now();

    if (eventType === 'heartbeat') {
        if ((nowMs - StreamConfig.lastHeartbeatPushAt) < StreamConfig.heartbeatIntervalMs) {
            return;
        }
        StreamConfig.lastHeartbeatPushAt = nowMs;
    }

    const payload = {
        event: eventType,
        timestamp: new Date().toISOString(),
        uptimeMs: Math.max(0, nowMs - StreamConfig.streamStartMs),
        streamBackend: StreamConfig.backend,
        city: city ? {
            name: city.name,
            lat: city.lat,
            lng: city.lng,
            zoom: city.zoom || 15,
            requestedBy: city.requestedBy || null,
            requestId: city.requestId || null,
        } : null,
        queueDepth: city?.queueDepth ?? null,
        visualizerCount: GameState?.visualizerState?.currentVisualization ?? 0,
        visualizerMaxPerCity: GameState?.visualizerState?.maxPerCity ?? 0,
    };

    fetch(StreamConfig.stateApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
    }).catch(() => {
        // No-op by design; stream should never block on telemetry.
    });
}

async function getNextVisualizerCity() {
    if (StreamConfig.enabled) {
        const override = await fetchStreamOverrideCity();
        if (override) return override;
    }
    const studioCity = await window.PathfindrVisualizerStudio?.nextCity?.();
    if (studioCity) return studioCity;
    const mode=Math.random() > 0.5 ? 'global' : 'us';
    if(StreamConfig.enabled)return getRandomCity(mode);
    const reserve=await getLobbyCityPreparation().take(mode);
    if(reserve.scene)PathfindrCity.prime(reserve.city,reserve.scene);
    if(reserve.data)preparedLocationRoads.set(reserve.city,reserve.data);
    return reserve.city||getRandomCity(mode);
}

// =============================================================================
// GAME CONTROLLER - Central State Machine & Animation Coordinator
// =============================================================================
// Fixes: Competing animation loops, race conditions, unclear phase transitions
// All game state changes go through here for predictable behavior.

const GamePhase = {
    MENU: 'menu',           // Mode/location selection screens
    LOADING: 'loading',     // Loading road network
    PLAYING: 'playing',     // User drawing their path (competitive/explorer)
    VISUALIZING: 'visualizing', // A* visualization running
    RESULTS: 'results',     // Showing round results
    IDLE: 'idle',           // Between actions (visualizer mode waiting)
};

const GameController = {
    phase: GamePhase.MENU,
    previousPhase: null,

    // Cancellation token for async operations
    abortController: null,

    // Single animation frame ID - only ONE loop runs at a time
    animationId: null,
    lastFrameTime: 0,

    // Frame budget tracking (target 60fps = 16.67ms per frame)
    frameBudget: 16,
    frameOverruns: 0,

    // Phase transition with cleanup
    enterPhase(newPhase, options = {}) {
        if (this.phase === newPhase && !options.force) return;

        const oldPhase = this.phase;
        this.previousPhase = oldPhase;

        // Exit cleanup for old phase
        this._exitPhase(oldPhase, newPhase);

        // Enter new phase
        this.phase = newPhase;
        document.body.dataset.gamePhase = newPhase;
        window.PathfindrRoundTimer?.phase(newPhase);
        if (newPhase !== GamePhase.PLAYING) window.PathfindrTrace?.cancel?.();
        this._enterPhase(newPhase, options);

        console.log(`[GameController] ${oldPhase} → ${newPhase}`);
    },

    _exitPhase(phase, nextPhase = null) {
        switch (phase) {
            case GamePhase.LOADING:
                // Cancel any pending load operations
                if (this.abortController) {
                    this.abortController.abort();
                    this.abortController = null;
                }
                break;
            case GamePhase.VISUALIZING:
                // The geographic history is already blended in before this handoff.
                VisualizerPhaseBlend.clear();
                // Ensure viz state is cleaned up
                if (GameState.vizState) {
                    GameState.vizState.active = false;
                }
                break;
            case GamePhase.RESULTS:
                GameState.resultsPresentation.enteredAt = 0;
                break;
        }
    },

    _enterPhase(phase, options) {
        switch (phase) {
            case GamePhase.LOADING:
                this.abortController = new AbortController();
                if (GameState.gameMode !== 'visualizer') {
                    VisualizerPhaseBlend.clear();
                }
                clearScreenSpaceTransientEffects();
                clearInteractivePathOverlay();
                break;
            case GamePhase.VISUALIZING:
                if (GameState.vizState) {
                    GameState.vizState.active = true;
                }
                clearScreenSpaceTransientEffects({ preservePreview: false });
                clearInteractivePathOverlay();
                break;
            case GamePhase.MENU:
                clearScreenSpaceTransientEffects();
                VisualizerPhaseBlend.clear();
                clearInteractivePathOverlay();
                break;
            case GamePhase.PLAYING:
                window.PathfindrCollections?.beginRound(GameState.currentRound);
                window.PathfindrArchive?.begin(GameState.currentRound);
                document.getElementById('save-round-btn').textContent='Save';
                // Ensure ambient viz is running for gameplay
                if (!AmbientViz.active) {
                    AmbientViz.start();
                }
                break;
            case GamePhase.RESULTS:
                clearScreenSpaceTransientEffects();
                clearInteractivePathOverlay();
                GameState.resultsPresentation.enteredAt = performance.now();
                GameState.snapPreview.active = false;
                break;
            case GamePhase.IDLE:
                clearScreenSpaceTransientEffects();
                clearInteractivePathOverlay();
                break;
        }
    },

    // Check if operation should continue (for async loops)
    shouldContinue(expectedPhase) {
        return this.phase === expectedPhase &&
               (!this.abortController || !this.abortController.signal.aborted);
    },

    // Get abort signal for fetch operations
    getAbortSignal() {
        return this.abortController ? this.abortController.signal : null;
    },

    // =========================================================================
    // UNIFIED ANIMATION LOOP
    // =========================================================================
    // Single requestAnimationFrame that dispatches to subsystems based on phase.
    // This prevents competing loops and ensures consistent frame timing.

    startLoop() {
        PathfindrMotion.managed = true;
        if (this.animationId) return; // Already running

        this.lastFrameTime = performance.now();
        this._loop();
    },

    stopLoop() {
        PathfindrMotion.managed = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    },

    _loop() {
        const now = performance.now();
        const deltaTime = now - this.lastFrameTime;
        this.lastFrameTime = now;

        const frameStart = now;

        try {
            // Dispatch rendering based on current phase
            this._renderFrame(deltaTime);
        } catch (error) {
            console.error('[GameController] Render loop recovered from error:', error);
            invalidateProjectedCaches();
            clearScreenSpaceTransientEffects({ preservePreview: shouldRenderInteractivePathOverlay() });
        }

        // Track frame budget (for debugging performance)
        const frameTime = performance.now() - frameStart;
        if (frameTime > this.frameBudget) {
            this.frameOverruns++;
        }

        // Continue loop
        this.animationId = requestAnimationFrame(() => this._loop());
    },

    _renderFrame(deltaTime) {
        PathfindrMotion.tick?.(deltaTime);
        if(GameState.gameMode==='visualizer'&&GameState.visualizerState.active&&![GamePhase.LOADING,GamePhase.MENU].includes(this.phase))window.PathfindrVisualizerCamera?.tick(deltaTime,GameState.vizState);
        else window.PathfindrVisualizerCamera?.stop();
        PathfindrCollections.update();
        window.PathfindrRouteGuidance?.update();
        this.frameDelta = Math.min(100, deltaTime);
        const audio = PathfindrAudio.update(deltaTime, SoundEngine.muted);
        const audioButton = document.getElementById('audio-motion-btn');
        if(audioButton) {
            audioButton.style.setProperty('--audio-level', String(audio.energy));
            audioButton.title = `Audio motion: ${audio.status}`;
        }
        PathfindrCity.update(performance.now(), audio, this.phase);
        window.PathfindrCinemaGame?.tick(deltaTime);
        const ctx = GameState.vizCtx;
        if (!ctx) return;

        ensureMapPresentationSync();

        if (window.PathfindrRendererPolicy?.cinematic || window.PathfindrCinemaGame?.active) {
            // The cinematic compositor owns these pixels. Keep game state and
            // input previews alive without drawing hidden legacy effect layers.
            this.advancePhaseState(deltaTime);
            return;
        }

        if (this.shouldUseMapDrivenVisualSync()) {
            this.advancePhaseState(deltaTime);
            return;
        }

        this.renderCurrentPhaseFrame(ctx, deltaTime, { advanceState: true });
    },

    advancePhaseState(deltaTime = 0) {
        RoundHistory.update(deltaTime);
        ExplorerHistory.update(deltaTime);
        VisualizerHistory.update(deltaTime);
        ElectricitySystem.update(deltaTime);
        AmbientViz.updateProximityToEnd();
    },

    shouldUseMapDrivenVisualSync() {
        return !shouldUseLegacyMobileSync() &&
            typeof GameState.map?.isMoving === 'function' &&
            GameState.map.isMoving();
    },

    renderCurrentPhaseFrame(ctx, deltaTime = 0, options = {}) {
        if(window.PathfindrRendererPolicy?.cinematic)return;
        if (!ctx) return;

        const { advanceState = true } = options;
        const width = GameState.vizCanvas?.width || 0;
        const height = GameState.vizCanvas?.height || 0;

        if (advanceState) {
            this.advancePhaseState(deltaTime);
        }

        // Phase-specific rendering
        switch (this.phase) {
            case GamePhase.VISUALIZING:
                // During A* visualization, renderVisualization handles everything
                renderVisualization({ advanceState });
                break;

            case GamePhase.RESULTS:
                // The summary is an overlay, not the end of the search's visual lifetime.
                renderVisualization({ advanceState });
                break;

            case GamePhase.PLAYING:
            case GamePhase.IDLE:
                // Normal gameplay - AmbientViz handles all layers
                this._renderAmbientFrame(ctx, width, height, deltaTime);
                break;

            case GamePhase.MENU:
            case GamePhase.LOADING:
                // Minimal rendering during menus/loading
                ctx.clearRect(0, 0, width, height);
                if (GameState.useWebGL && WebGLRenderer.canUseWebGL && GameState.edgeList?.length > 0) {
                    WebGLRenderer.setGlobalOpacity(1.0);
                    WebGLRenderer.renderAmbient(performance.now());
                }
                break;
        }
    },

    _renderAmbientFrame(ctx, width, height, deltaTime) {
        const scene = getVisualSceneState();
        const roadOpacity = scene.roadOpacity;

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Layer 0: WebGL road network
        if (GameState.useWebGL && WebGLRenderer.canUseWebGL && GameState.edgeList?.length > 0) {
            WebGLRenderer.setGlobalOpacity(roadOpacity);
            WebGLRenderer.renderAmbient(performance.now());
        }

        // WebGL mode: draw virtual edges overlay on the 2D viz canvas
        if (GameState.useWebGL && WebGLRenderer.canUseWebGL && GameState.showCustomRoads) {
            drawVirtualEdgesOverlay(ctx, width, height, 1);
        }

        // Layer 1: Canvas 2D fallback
        if ((!GameState.useWebGL || !WebGLRenderer.canUseWebGL) && GameState.showCustomRoads) {
            ctx.save();
            ctx.globalAlpha = roadOpacity;
            drawRoadNetwork(ctx);
            ctx.restore();
        }

        // Layer 2: History rendering based on game mode
        if (scene.isExplorerMode) {
            AmbientViz.renderPathHistory(ctx, deltaTime, ExplorerHistory.getPaths(), false);
        } else if (scene.isVisualizerMode) {
            VisualizerVibeRenderer.render(ctx, width, height, false);
        } else if (scene.showRoundReview) {
            AmbientViz.renderRoundReview(ctx, deltaTime);
        } else {
            AmbientViz.renderRoundHistory(ctx, deltaTime, false);
        }

        if (scene.isVisualizerMode) {
            VisualizerPhaseBlend.render(ctx, width, height);
        }

        // Layer 3+: gameplay-only overlays
        if (!scene.isResultsPhase) {
            AmbientViz.render(ctx, width, height, deltaTime);
            ElectricitySystem.renderArcs(ctx);
            renderTraceAnimation(ctx);
            syncInteractivePathOverlay();
        } else {
            clearInteractivePathOverlay();
        }

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    },

    // Performance monitoring
    getFrameStats() {
        return {
            overruns: this.frameOverruns,
            phase: this.phase,
        };
    },

    resetStats() {
        this.frameOverruns = 0;
    }
};

// =============================================================================
// MAP TRANSITION - Smooth zoom animation during city loading
// =============================================================================

const MapTransition = {
    active: false,
    animationId: null,

    // Simple approach: Just update city name, don't animate the map
    // The map will be set to the correct position when road loading starts
    start(lat, lng, cityName = '', zoom = 15) {
        // Update city name display
        const cityEl = document.getElementById('loading-city');
        if (cityEl) cityEl.textContent = cityName || '';

        // Set map to target position immediately (needed for road network bounds)
        if (GameState.map) {
            GameState.map.jumpTo({ center: [lng, lat], zoom: zoom });
        }
    },

    stop() {
        // Nothing to stop anymore
    }
};

// Alias for backward compatibility
const GlobeAnimation = MapTransition;

// =============================================================================
// CITY FACTS - Fetches interesting facts about cities via Supabase Edge Function
// =============================================================================

const CityFacts = {
    cache: new Map(),  // Local cache to avoid repeated requests
    currentFact: null,
    factIndex: 0,      // Rotate through facts for the same city
    tickerVersion:0, resultVersion:0, transitionVersion:0,

    // =========================================================================
    // TESTING MODE: Set to true to aggressively fetch facts for all cities
    // This builds up the Supabase database with facts during testing.
    // The Edge Function will skip re-fetching if facts already exist in DB,
    // but this ensures we HIT the API for every unique city we visit.
    // Set to false in production to reduce API calls.
    // =========================================================================
    TESTING_MODE: true,
    citiesQueried: new Set(),  // Track unique cities queried this session

    /**
     * Resolve city input into a normalized object shape
     */
    resolveCityInput(cityInput) {
        if (cityInput && typeof cityInput === 'object') {
            return cityInput;
        }

        const cityName = typeof cityInput === 'string' ? cityInput : '';
        if (GameState.currentCity?.name === cityName) {
            return GameState.currentCity;
        }

        const allCities = [...CONFIG.usCities, ...CONFIG.globalCities];
        const matchedCity = allCities.find(c => c.name === cityName);
        return matchedCity || { name: cityName };
    },

    /**
     * Build a stable cache key for city facts lookups
     */
    getCacheKey(cityInput) {
        const city = this.resolveCityInput(cityInput);
        return this.getWikiName(city).toLowerCase().trim();
    },

    /**
     * Fetch facts for a city from Supabase Edge Function
     * Results are cached locally and on the server
     */
    async fetchFacts(cityInput) {
        // Bundled city notes keep the offline testcase network-free.
        // Source: https://wwwx.miamidade.gov/global/management/municipalities.page
        const packagedFacts=globalThis.window?.PathfindrCityPacks?.[cityInput?.packId]?.facts;
        if(packagedFacts?.length)return packagedFacts.map(f=>typeof f==='string'?f:f.text);
        if(cityInput?.packId==='miami')return ['Miami became an incorporated city on July 28, 1896.'];
        if(cityInput?.packId)return [];
        const city = this.resolveCityInput(cityInput);
        const cityName = this.getWikiName(city);
        const cacheKey = this.getCacheKey(city);
        if (!cityName) return [];

        // In testing mode, log every unique city we query
        if (this.TESTING_MODE && !this.citiesQueried.has(cacheKey)) {
            this.citiesQueried.add(cacheKey);
            console.log(`[CityFacts] Testing mode: Queried ${this.citiesQueried.size} unique cities this session`);
            console.log(`[CityFacts] Cities: ${Array.from(this.citiesQueried).join(', ')}`);
        }

        // Check local cache first (still cache locally for performance)
        if (this.cache.has(cacheKey)) {
            return this.cache.get(cacheKey);
        }

        try {
            const requestBody = { city: cityName };
            if (typeof city.lat === 'number' && typeof city.lng === 'number') {
                requestBody.lat = city.lat;
                requestBody.lng = city.lng;
            }

            const response = await fetch(CONFIG.cityFactsUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${PathfindrConfig.supabase.anonKey}`,
                },
                body: JSON.stringify(requestBody),
            });

            if (!response.ok) {
                throw new Error(`Facts API error: ${response.status}`);
            }

            const data = await response.json();
            const facts = data.facts || [];

            // Cache locally
            this.cache.set(cacheKey, facts);

            return facts;
        } catch (error) {
            console.warn('Failed to fetch city facts:', error);
            // Return fallback facts
            return this.getFallbackFacts(cityName);
        }
    },

    /**
     * Get a random fact for the current city
     */
    async getRandomFact(cityInput) {
        const facts = await this.fetchFacts(cityInput);
        if (facts.length === 0) return null;

        // Rotate through facts to avoid repetition
        const fact = facts[this.factIndex % facts.length];
        this.factIndex = (this.factIndex + 1) % facts.length;
        return fact;
    },

    /**
     * Display fact in the results panel
     */
    async showFactInResults(cityInput) {
        const factEl = document.getElementById('location-fact');
        const factTextEl = document.getElementById('fact-text');

        if (!factEl || !factTextEl) return;
        const version=++this.resultVersion;
        factEl.classList.add('hidden');factTextEl.textContent='';
        const fact = await this.getRandomFact(cityInput);
        if(version!==this.resultVersion)return;

        if (fact) {
            factTextEl.textContent = fact;
            factEl.classList.remove('hidden');
        } else {
            factEl.classList.add('hidden');
        }
    },

    /**
     * Get the Wikipedia-friendly name for a city
     */
    getWikiName(cityInput) {
        const city = this.resolveCityInput(cityInput);
        if (city?.wikiName) return city.wikiName;

        // Preserve full location context (city, region, country) to avoid ambiguous lookups.
        return (city?.name || '').trim();
    },

    /**
     * Display fact in the transition overlay
     */
    async showFactInTransition(cityInput) {
        const factEl = document.getElementById('transition-fact');
        if (!factEl) return;
        const version=++this.transitionVersion;factEl.textContent='';
        const fact = await this.getRandomFact(cityInput);
        if(version!==this.transitionVersion)return;
        factEl.textContent = fact || '';
    },

    /**
     * Fallback facts when API is unavailable
     */
    getFallbackFacts(cityName) {
        return [
            `Navigate the streets of ${cityName} and find the optimal path!`,
            `${cityName}'s road network awaits your pathfinding skills.`,
            `Every city has its own rhythm. Discover ${cityName}'s street patterns.`,
            `Can you beat the A* algorithm in ${cityName}?`,
            `Explore ${cityName}'s unique urban geography.`,
        ];
    },

    /**
     * Preload facts for a city (call during loading screens)
     */
    preload(cityInput) {
        if(cityInput?.packId)return;
        // Fire and forget - just populate the cache
        this.fetchFacts(cityInput).catch(() => {});
    },

    // =========================================================================
    // STREAMING FACTS TICKER (for Explorer/Visualizer modes)
    // =========================================================================

    ticker: {
        active: false,
        interval: null,
        currentIndex: 0,
        facts: [],
        cityName: null,
        intervalMs: 8000,  // 8 seconds between facts
    },

    /**
     * Start the facts ticker for Explorer/Visualizer modes
     */
    async startTicker(cityInput) {
        if(cityInput?.packId){this.stopTicker();return;}
        const tickerEl = document.getElementById('facts-ticker');
        const textEl = document.getElementById('ticker-text');
        if (!tickerEl || !textEl) return;

        // Stop any existing ticker
        this.stopTicker();

        // Get facts for this city
        const city = this.resolveCityInput(cityInput);
        const version=this.tickerVersion;
        this.ticker.cityName = city?.name || null;
        const facts=await this.fetchFacts(city);
        if(version!==this.tickerVersion)return;
        this.ticker.facts=facts;
        if(!facts.length)return;
        this.ticker.currentIndex = 0;
        this.ticker.active = true;

        // Show first fact immediately
        this.showNextTickerFact();

        // Show the ticker
        tickerEl.classList.remove('hidden');

        // Start rotating facts
        this.ticker.interval = setInterval(() => {
            if (this.ticker.active) {
                this.showNextTickerFact();
            }
        }, this.ticker.intervalMs);
    },

    /**
     * Show the next fact in the ticker
     */
    showNextTickerFact() {
        const textEl = document.getElementById('ticker-text');
        if (!textEl || this.ticker.facts.length === 0) return;

        // Get next fact
        const fact = this.ticker.facts[this.ticker.currentIndex];
        this.ticker.currentIndex = (this.ticker.currentIndex + 1) % this.ticker.facts.length;

        // Animate the text change
        textEl.style.animation = 'none';
        textEl.offsetHeight; // Trigger reflow
        textEl.style.animation = 'ticker-text-fade 0.4s ease-out';
        textEl.textContent = fact;
    },

    /**
     * Stop the facts ticker
     */
    stopTicker() {
        this.tickerVersion++;this.resultVersion++;this.transitionVersion++;
        this.currentFact=null;
        for(const id of ['ticker-text','transition-fact','fact-text']){const el=document.getElementById(id);if(el)el.textContent='';}
        document.getElementById('location-fact')?.classList.add('hidden');
        const tickerEl = document.getElementById('facts-ticker');
        if (tickerEl) tickerEl.classList.add('hidden');

        if (this.ticker.interval) {
            clearInterval(this.ticker.interval);
            this.ticker.interval = null;
        }
        this.ticker.active = false;
        this.ticker.facts = [];
        this.ticker.currentIndex = 0;
        this.ticker.cityName = null;
    },

    /**
     * Update ticker with new city (when map moves significantly)
     */
    async updateTickerCity(cityInput) {
        if (!this.ticker.active&&!this.ticker.cityName) return;
        const city = this.resolveCityInput(cityInput);
        const cityName = city?.name || '';
        if (cityName === this.ticker.cityName) return;

        // Hide old content immediately, and give the replacement its own generation.
        await this.startTicker(city);
    },
};

// =============================================================================
// CITY DATABASE - Fetch random cities from Supabase
// =============================================================================

const CityDB = {
    // =========================================================================
    // TESTING MODE: Set to true to use Supabase cities database
    // When enabled, getRandomCity() will fetch from the DB instead of
    // using the hardcoded lists. This allows access to 40,000+ cities.
    // Set to false to use only the hardcoded CONFIG.usCities/globalCities.
    // =========================================================================
    enabled: true,

    // Cache for fetched cities to avoid redundant API calls
    cache: new Map(),

    /**
     * Fetch a random city from Supabase
     * @param {Object} options - Filter options
     * @param {string} options.countryCode - ISO country code (e.g., "US", "GB")
     * @param {number} options.minPopulation - Minimum population filter
     * @returns {Promise<Object>} City object with lat, lng, name, etc.
     */
    async getRandomCity(options = {}) {
        const { countryCode, minPopulation = 10000 } = options;

        try {
            const params = new URLSearchParams();
            if (countryCode) params.set('country_code', countryCode);
            if (minPopulation) params.set('min_population', minPopulation.toString());

            const url = `${CONFIG.randomCityUrl}?${params.toString()}`;

            const response = await fetch(url, {
                method: 'GET',
                signal: AbortSignal.timeout(8000),
                headers: {
                    'Authorization': `Bearer ${PathfindrConfig.supabase.anonKey}`,
                },
            });

            if (!response.ok) {
                throw new Error(`City API error: ${response.status}`);
            }

            const data = await response.json();

            if (data.city) {
                // Build full location name: City, Region/State, Country
                let locationName = data.city.name;
                if (data.city.region) {
                    locationName += `, ${data.city.region}`;
                }
                if (data.city.country) {
                    locationName += `, ${data.city.country}`;
                }

                // Convert to the format expected by the game
                return {
                    lat: parseFloat(data.city.lat),
                    lng: parseFloat(data.city.lng),
                    name: locationName,
                    zoom: this.getZoomForPopulation(data.city.population),
                    population: data.city.population,
                    fromDB: true,
                };
            }

            return null;
        } catch (error) {
            console.error('[CityDB] Error fetching random city:', error);
            return null;
        }
    },

    /**
     * Get appropriate zoom level based on city population
     * Larger cities = lower zoom (more zoomed out)
     * Smaller cities = higher zoom (more zoomed in)
     */
    getZoomForPopulation(population) {
        if (!population) return 15;
        if (population > 5000000) return 14;  // Megacities
        if (population > 1000000) return 14;  // Major cities
        if (population > 500000) return 15;   // Large cities
        if (population > 100000) return 15;   // Medium cities
        if (population > 50000) return 16;    // Small cities
        return 16;                            // Towns
    },

    /**
     * Get a random city for US mode
     */
    async getRandomUSCity() {
        return this.getRandomCity({ countryCode: 'US', minPopulation: 25000 });
    },

    /**
     * Get a random city for global/world mode
     */
    async getRandomWorldCity() {
        return this.getRandomCity({ minPopulation: 50000 });
    },
};

// =============================================================================
// WEBGL RENDERER - GPU-Accelerated Road Network Rendering
// =============================================================================

const WebGLRenderer = {
    canvas: null,
    gl: null,
    initialized: false,

    // Shader programs
    programs: {
        roads: null,       // Ambient road network
        heatEdges: null,   // Heat-mapped exploration edges
        glow: null,        // Glow effect pass
        atmosphere: null,  // Soft atmospheric glow
    },

    // Buffers
    buffers: {
        edgePositions: null,   // Float32Array of edge vertices
        edgeNormals: null,     // Float32Array of edge normals
        edgeHeats: null,       // Float32Array of heat values per edge
        edgeIndices: null,     // Element array buffer for indexed drawing (ALL edges)
        exploredIndices: null, // Element array buffer for explored edges ONLY
    },

    // Index count for drawing
    indexCount: 0,
    exploredIndexCount: 0,     // Number of indices for explored edges only

    // State
    edgeCount: 0,
    edgeKeyToIndex: new Map(),  // Map edgeKey -> index in buffer
    exploredEdgeSet: new Set(), // Track which edges are already in explored buffer
    exploredIndicesData: null,  // Uint16Array for explored indices (CPU-side)
    heatData: null,             // Float32Array for heat values
    needsHeatUpdate: false,
    needsExploredUpdate: false, // Flag for explored buffer upload
    globalOpacity: 1.0,         // For settling transition fadeout
    supportsUint32Indices: false,
    indexType: null,
    indexArrayType: null,
    canUseWebGL: true,
    projectionStateKey: null,
    contextListenersAttached: false,

    // Uniforms
    uniforms: {
        time: 0,
        resolution: [0, 0],
        viewMatrix: null,
    },

    // Shaders source code
    shaders: {
        // Vertex shader for thick lines (road edges)
        roadVertex: `
            precision mediump float;

            attribute vec2 a_position;
            attribute vec2 a_normal;
            attribute float a_heat;

            uniform vec2 u_resolution;
            uniform float u_lineWidth;
            uniform float u_time;

            varying float v_heat;
            varying vec2 v_position;

            void main() {
                v_heat = a_heat;
                v_position = a_position;

                // Expand vertex along normal for line thickness
                vec2 pos = a_position + a_normal * u_lineWidth;

                // Convert to clip space
                vec2 clipSpace = (pos / u_resolution) * 2.0 - 1.0;
                gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
            }
        `,

        // Fragment shader for ambient roads - slow, meditative, ASMR energy
        ambientFragment: `
            precision mediump float;

            uniform float u_time;
            uniform vec2 u_resolution;
            uniform vec2 u_center;
            uniform float u_opacity;

            varying float v_heat;
            varying vec2 v_position;

            void main() {
                // Distance from center for radial gradient
                float dist = distance(v_position, u_center) / max(u_resolution.x, u_resolution.y);

                // Very slow flow coordinate - glacial movement
                float flowCoord = (v_position.x + v_position.y) * 0.003;

                // Single slow wave - 60 second cycle (u_time * 0.1 = full cycle every ~63s)
                float slowWave = sin(flowCoord * 1.0 - u_time * 0.1) * 0.5 + 0.5;

                // Second even slower wave - 90 second cycle, opposite direction
                float slowerWave = sin(flowCoord * 0.7 + u_time * 0.07) * 0.5 + 0.5;

                // Blend them gently
                float energyFlow = slowWave * 0.6 + slowerWave * 0.4;

                // Very slow breathing - 45 second cycle
                float breathe = 0.92 + sin(u_time * 0.14) * 0.08;

                // Color palette - warm amber core to cool purple edges
                vec3 warmCore = vec3(1.0, 0.5, 0.15);    // Warm orange
                vec3 midTone = vec3(0.9, 0.35, 0.5);     // Soft pink-orange
                vec3 coolEdge = vec3(0.5, 0.2, 0.6);     // Muted purple
                vec3 energyColor = vec3(0.3, 0.9, 1.0);  // Soft cyan

                // Base color gradient from center
                vec3 baseColor;
                if (dist < 0.35) {
                    baseColor = mix(warmCore, midTone, dist / 0.35);
                } else {
                    baseColor = mix(midTone, coolEdge, (dist - 0.35) / 0.65);
                }

                // Gentle energy color blend
                float energyMix = energyFlow * 0.2 * (1.0 - dist * 0.4);
                vec3 color = mix(baseColor, energyColor, energyMix);

                // Strong base visibility
                float baseAlpha = mix(0.7, 0.3, dist);

                // Subtle energy boost
                float energyBoost = energyFlow * 0.15;

                float alpha = (baseAlpha + energyBoost) * breathe;
                alpha *= u_opacity;

                gl_FragColor = vec4(color * alpha, alpha);
            }
        `,

        // Fragment shader for heat-mapped exploration - uses ROUND COLOR with FRONTIER GLOW
        // v_heat now contains explorationTime (negative = not explored, positive = time when explored)
        // ENHANCED: Demoscene-level plasma/electric effects on frontier
        heatFragment: `
            precision mediump float;

            uniform float u_time;
            uniform vec2 u_resolution;
            uniform vec3 u_roundColor;  // Current round's color (passed from JS)
            uniform float u_decaySpeed;  // Linear decay speed per second
            uniform float u_heatFloor;  // Minimum heat value
            uniform float u_flicker;    // Pre-computed flicker (CPU-side sin)
            uniform float u_frontierPulse;  // Pre-computed frontier pulse
            uniform float u_afterglow;

            varying float v_heat;  // Actually explorationTime (or -1 if never explored)
            varying vec2 v_position;

            // Fast pseudo-random for electric shimmer
            float hash11(float p) {
                return fract(sin(p * 127.1) * 43758.5453);
            }

            void main() {
                // v_heat < 0 means never explored
                if (v_heat < 0.0) discard;

                // Linear decay
                float timeSinceExplored = u_time - v_heat;
                float heat = 0.32 + 0.68 * exp(-max(timeSinceExplored,0.0)*0.24);

                if (heat < 0.02) discard;

                // === DEMOSCENE ENERGY FLOW ===
                // Position along edge for wave effects
                float edgePos = v_position.x * 0.008 + v_position.y * 0.008;

                // Frontier detection (recent edges)
                float frontierStrength = exp(-max(timeSinceExplored,0.0)*1.1);

                // === PERSISTENT ENERGY FLOW (always active on explored edges) ===
                // Slow traveling wave - gives "energy flowing through network" feel
                float flowWave = sin(edgePos * 3.0 - u_time * 2.0) * 0.5 + 0.5;
                flowWave *= sin(edgePos * 1.5 + u_time * 1.3) * 0.3 + 0.7;

                // Subtle shimmer on ALL explored edges (not just frontier)
                float baseShimmer = (sin(edgePos*2.1-u_time*1.3)*0.5+0.5)*0.08;

                // === FRONTIER-SPECIFIC EFFECTS (more intense) ===
                float electricNoise = 0.0;
                float plasmaGlow = 0.0;

                if (frontierStrength > 0.05) {
                    // Fast electric flicker
                    electricNoise = pow(sin(edgePos*19.0-u_time*12.0)*0.5+0.5,5.0)*0.4;
                    electricNoise += pow(sin(edgePos*11.3+u_time*9.0)*0.5+0.5,4.0)*0.3;

                    // Intense plasma pulse on frontier
                    float plasma = sin(edgePos * 6.0 - u_time * 10.0) * 0.5 + 0.5;
                    plasma *= sin(edgePos * 4.0 + u_time * 7.0) * 0.5 + 0.5;
                    plasmaGlow = plasma * frontierStrength;
                }

                // Organic breathing
                float breathe = 0.9 + u_flicker * 0.1;

                // === BRIGHTNESS CALCULATION ===
                // Base: all explored edges glow with flowing energy
                float echo = pow(0.5+0.5*cos(timeSinceExplored*2.6),8.0)*exp(-max(timeSinceExplored,0.0)*0.10);
                float baseBrightness = 0.48 + heat * 0.3 + flowWave * 0.26 + baseShimmer + echo*0.4;

                // Frontier boost: dramatic increase for wavefront
                float frontierBoost = 1.0 + frontierStrength * 4.0 + electricNoise * frontierStrength * 3.0;

                // Pulse
                float pulse = 1.0 + frontierStrength * u_frontierPulse * 0.3 + plasmaGlow * 0.5;

                float brightness = baseBrightness * frontierBoost * pulse * breathe;

                // === COLOR ===
                vec3 color = u_roundColor * brightness;

                // Hot white core on frontier
                color = mix(color, vec3(1.0), frontierStrength * frontierStrength * 0.5);

                // Energy flow creates subtle color shift
                vec3 flowColor = vec3(
                    u_roundColor.r + flowWave * 0.1,
                    u_roundColor.g + flowWave * 0.15,
                    u_roundColor.b - flowWave * 0.05
                );
                color = mix(color, flowColor * brightness, 0.3);

                // Chromatic aberration on frontier
                if (frontierStrength > 0.3) {
                    color.r += electricNoise * 0.2;
                    color.b += plasmaGlow * 0.15;
                }

                // Alpha
                float alpha = (0.5 + heat * 0.35) * (0.8 + frontierStrength * 0.3);
                alpha += plasmaGlow * 0.15 + flowWave * heat * 0.1;

                gl_FragColor = vec4(color * alpha, alpha * u_afterglow);
            }
        `,

        // Fragment shader for glow effect - uses ROUND COLOR
        // v_heat now contains explorationTime (negative = not explored)
        // ENHANCED: Atmospheric bloom with subtle energy ripples
        glowFragment: `
            precision mediump float;

            uniform float u_time;
            uniform vec2 u_resolution;
            uniform vec3 u_roundColor;  // Current round's color
            uniform float u_decaySpeed;
            uniform float u_heatFloor;
            uniform float u_glowPulse;  // Pre-computed glow pulse
            uniform float u_afterglow;

            varying float v_heat;  // Actually explorationTime
            varying vec2 v_position;

            void main() {
                if (v_heat < 0.0) discard;

                // Linear decay
                float timeSinceExplored = u_time - v_heat;
                float heat = max(u_heatFloor, 1.0 - timeSinceExplored * u_decaySpeed);

                if (heat < 0.02) discard;

                // Frontier detection
                float frontierStrength = smoothstep(0.5, 0.95, heat);

                // Use pre-computed pulse + local variation for depth
                float pulse = u_glowPulse;
                float localPulse = sin(v_position.x * 0.02 + v_position.y * 0.015 + u_time * 2.0) * 0.1 + 0.95;
                pulse *= localPulse;

                // Base color with heat modulation
                vec3 color = u_roundColor * (0.5 + heat * 0.5);

                // Frontier gets atmospheric bloom enhancement
                if (frontierStrength > 0.1) {
                    // Soft energy ripple
                    float ripple = sin(v_position.x * 0.03 - u_time * 4.0) * 0.5 + 0.5;
                    ripple *= sin(v_position.y * 0.025 + u_time * 3.0) * 0.5 + 0.5;

                    // Add warm/cool variation for depth
                    color += vec3(0.15, 0.05, -0.05) * ripple * frontierStrength;
                }

                // Glow intensity - brighter on frontier
                float glow = heat * 0.4 * pulse;
                glow += frontierStrength * 0.15;

                gl_FragColor = vec4(color * glow, glow * u_afterglow);
            }
        `,

        // Vertex shader for optimal path
        pathVertex: `
            precision mediump float;

            attribute vec2 a_position;
            attribute vec2 a_normal;
            attribute float a_progress;

            uniform vec2 u_resolution;
            uniform float u_lineWidth;
            uniform float u_pathProgress;

            varying float v_visible;
            varying vec2 v_position;

            void main() {
                v_visible = step(a_progress, u_pathProgress);
                v_position = a_position;

                vec2 pos = a_position + a_normal * u_lineWidth;
                vec2 clipSpace = (pos / u_resolution) * 2.0 - 1.0;
                gl_Position = vec4(clipSpace * vec2(1, -1), 0, 1);
            }
        `,

        pathFragment: `
            precision mediump float;

            uniform float u_time;

            varying float v_visible;
            varying vec2 v_position;

            void main() {
                if (v_visible < 0.5) discard;

                // Electric pulse along path
                float pulse = 0.9 + sin(u_time * 4.0) * 0.08 + sin(u_time * 12.0) * 0.02;

                // Bright electric cyan with white hot center
                vec3 color = vec3(0.4, 1.0, 1.0) * pulse;

                // Add slight brightness boost
                color = color * 1.15;

                gl_FragColor = vec4(color, 1.0);
            }
        `,

        // Fragment shader for soft atmospheric glow - very slow, calming
        atmosphereFragment: `
            precision mediump float;

            uniform float u_time;
            uniform vec2 u_resolution;
            uniform vec2 u_center;
            uniform float u_opacity;

            varying float v_heat;
            varying vec2 v_position;

            void main() {
                // Distance from center for radial gradient
                float dist = distance(v_position, u_center) / max(u_resolution.x, u_resolution.y);

                // Very slow breathing - 50 second cycle
                float breathe = 0.85 + 0.15 * sin(u_time * 0.125);

                // Glacial flow effect - 75 second cycle
                float flowCoord = (v_position.x + v_position.y) * 0.002;
                float flow = sin(flowCoord - u_time * 0.085) * 0.1 + 0.9;

                // Soft warm colors
                vec3 warmGlow = vec3(0.7, 0.3, 0.12);   // Soft orange
                vec3 coolGlow = vec3(0.25, 0.1, 0.3);   // Muted purple

                vec3 color = mix(warmGlow, coolGlow, dist);

                // Visible atmospheric glow
                float alpha = mix(0.18, 0.04, dist) * breathe * flow;
                alpha *= u_opacity;

                gl_FragColor = vec4(color * alpha, alpha);
            }
        `,
    },

    // Initialize WebGL context and compile shaders
    init() {
        this.canvas = document.getElementById('webgl-canvas');
        if (!this.canvas) {
            console.error('WebGL canvas not found');
            return false;
        }

        // Get WebGL context with alpha for transparency
        this.gl = this.canvas.getContext('webgl', {
            alpha: true,
            premultipliedAlpha: false,
            antialias: true,
        });

        if (!this.gl) {
            console.error('WebGL not supported');
            return false;
        }

        if (!this.contextListenersAttached) {
            this.canvas.addEventListener('webglcontextlost', (event) => {
                event.preventDefault();
                console.warn('[WebGL] Context lost. Falling back to Canvas rendering.');
                this.initialized = false;
                this.canUseWebGL = false;
                this.projectionStateKey = null;
                GameState.useWebGL = false;
                refreshMapPresentation();
            });
            this.contextListenersAttached = true;
        }

        const gl = this.gl;

        // Enable blending for transparency and glow
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        // Check for 32-bit index support
        this.supportsUint32Indices = !!gl.getExtension('OES_element_index_uint');
        this.indexType = gl.UNSIGNED_SHORT;
        this.indexArrayType = Uint16Array;
        this.canUseWebGL = true;

        // Compile shader programs
        this.programs.roads = this.createProgram(
            this.shaders.roadVertex,
            this.shaders.ambientFragment
        );

        this.programs.heatEdges = this.createProgram(
            this.shaders.roadVertex,
            this.shaders.heatFragment
        );

        this.programs.glow = this.createProgram(
            this.shaders.roadVertex,
            this.shaders.glowFragment
        );

        this.programs.atmosphere = this.createProgram(
            this.shaders.roadVertex,
            this.shaders.atmosphereFragment
        );

        if (!this.programs.roads || !this.programs.heatEdges || !this.programs.atmosphere) {
            console.error('Failed to compile WebGL shaders');
            return false;
        }

        // Create buffers
        this.buffers.edgePositions = gl.createBuffer();
        this.buffers.edgeNormals = gl.createBuffer();
        this.buffers.edgeHeats = gl.createBuffer();
        this.buffers.edgeIndices = gl.createBuffer();
        this.buffers.exploredIndices = gl.createBuffer();

        this.initialized = true;
        console.log('WebGL renderer initialized successfully');
        return true;
    },

    // Compile shader from source
    compileShader(type, source) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('Shader compile error:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    },

    // Create shader program
    createProgram(vertexSource, fragmentSource) {
        const gl = this.gl;

        const vertexShader = this.compileShader(gl.VERTEX_SHADER, vertexSource);
        const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);

        if (!vertexShader || !fragmentShader) return null;

        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('Program link error:', gl.getProgramInfoLog(program));
            return null;
        }

        // Cache attribute and uniform locations
        program.attributes = {
            position: gl.getAttribLocation(program, 'a_position'),
            normal: gl.getAttribLocation(program, 'a_normal'),
            heat: gl.getAttribLocation(program, 'a_heat'),
            progress: gl.getAttribLocation(program, 'a_progress'),
        };

        program.uniforms = {
            resolution: gl.getUniformLocation(program, 'u_resolution'),
            time: gl.getUniformLocation(program, 'u_time'),
            lineWidth: gl.getUniformLocation(program, 'u_lineWidth'),
            center: gl.getUniformLocation(program, 'u_center'),
            pathProgress: gl.getUniformLocation(program, 'u_pathProgress'),
            roundColor: gl.getUniformLocation(program, 'u_roundColor'),
            decaySpeed: gl.getUniformLocation(program, 'u_decaySpeed'),
            heatFloor: gl.getUniformLocation(program, 'u_heatFloor'),
            vizStartTime: gl.getUniformLocation(program, 'u_vizStartTime'),
            opacity: gl.getUniformLocation(program, 'u_opacity'),
            // Pre-computed effect values (CPU-side sin calculations)
            flicker: gl.getUniformLocation(program, 'u_flicker'),
            frontierPulse: gl.getUniformLocation(program, 'u_frontierPulse'),
            afterglow: gl.getUniformLocation(program, 'u_afterglow'),
            glowPulse: gl.getUniformLocation(program, 'u_glowPulse'),
        };

        return program;
    },

    computeProjectedEdgeQuad(edge, width, height) {
        const map = GameState.map;
        if (!map) return null;

        const fromScreen = map.project([edge.fromPos.lng, edge.fromPos.lat]);
        const toScreen = map.project([edge.toPos.lng, edge.toPos.lat]);

        if (!isFinite(fromScreen.x) || !isFinite(fromScreen.y) ||
            !isFinite(toScreen.x) || !isFinite(toScreen.y)) {
            return null;
        }

        const padding = Math.max(160, Math.max(width, height) * 0.3);
        const minX = -padding;
        const maxX = width + padding;
        const minY = -padding;
        const maxY = height + padding;

        if ((fromScreen.x < minX && toScreen.x < minX) ||
            (fromScreen.x > maxX && toScreen.x > maxX) ||
            (fromScreen.y < minY && toScreen.y < minY) ||
            (fromScreen.y > maxY && toScreen.y > maxY)) {
            return null;
        }

        const dx = toScreen.x - fromScreen.x;
        const dy = toScreen.y - fromScreen.y;
        const maxSegmentLength = Math.max(width, height) * 3.5;
        const segmentLengthSq = (dx * dx) + (dy * dy);
        if (!isFinite(segmentLengthSq) || segmentLengthSq > (maxSegmentLength * maxSegmentLength)) {
            return null;
        }

        const len = Math.sqrt(segmentLengthSq) || 1;
        return {
            fromScreen,
            toScreen,
            nx: -dy / len,
            ny: dx / len,
        };
    },

    writeDegenerateEdgeQuad(positions, normals, baseIdx) {
        for (let i = 0; i < 8; i++) {
            positions[baseIdx + i] = 0;
            normals[baseIdx + i] = 0;
        }
    },

    // Resize canvas to match container
    resize() {
        if (!this.canvas) return;

        const container = document.getElementById('map-container');
        const width = container.offsetWidth;
        const height = container.offsetHeight;

        // Set canvas size (both CSS and buffer)
        this.canvas.width = width;
        this.canvas.height = height;
        this.canvas.style.width = width + 'px';
        this.canvas.style.height = height + 'px';

        if (this.gl) {
            this.gl.viewport(0, 0, width, height);
        }

        this.uniforms.resolution = [width, height];
        this.projectionStateKey = null;
    },

    invalidateProjectionState() {
        this.projectionStateKey = null;
    },

    // Build edge geometry buffers from road network
    buildEdgeBuffers() {
        if (!this.initialized || !GameState.edgeList) {
            this.canUseWebGL = false;
            return false;
        }

        if (GameState.edgeList.length === 0) {
            this.edgeCount = 0;
            this.indexCount = 0;
            this.exploredIndexCount = 0;
            this.edgeKeyToIndex.clear();
            this.exploredEdgeSet.clear();
            this.canUseWebGL = true;
            return true;
        }

        const gl = this.gl;
        const edges = GameState.edgeList;
        const map = GameState.map;

        if (!map) {
            this.canUseWebGL = false;
            return false;
        }

        this.edgeCount = edges.length;
        this.edgeKeyToIndex.clear();

        const vertexCount = edges.length * 4;
        const needsUint32 = vertexCount > 65535;

        if (needsUint32 && !this.supportsUint32Indices) {
            console.warn('WebGL index limit exceeded for this city. Falling back to Canvas rendering.');
            this.canUseWebGL = false;
            this.indexCount = 0;
            this.exploredIndexCount = 0;
            this.exploredEdgeSet.clear();
            this.needsHeatUpdate = false;
            this.needsExploredUpdate = false;
            return false;
        }

        this.canUseWebGL = true;
        this.indexType = needsUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
        this.indexArrayType = needsUint32 ? Uint32Array : Uint16Array;
        const { width, height } = getPresentationCanvasSize();

        // Each edge needs 4 vertices (2 triangles for thick line)
        // Position: x, y for each vertex
        // Normal: nx, ny for each vertex (perpendicular to line)
        const positions = new Float32Array(edges.length * 8);  // 4 vertices * 2 coords
        const normals = new Float32Array(edges.length * 8);
        this.heatData = new Float32Array(edges.length * 4);    // 4 vertices per edge

        for (let i = 0; i < edges.length; i++) {
            const edge = edges[i];
            // Edge key for heat lookup
            const edgeKey = `${Math.min(edge.from, edge.to)}-${Math.max(edge.from, edge.to)}`;
            this.edgeKeyToIndex.set(edgeKey, i);

            // 4 vertices per edge: from-left, from-right, to-left, to-right
            const baseIdx = i * 8;
            const quad = this.computeProjectedEdgeQuad(edge, width, height);

            if (!quad) {
                this.writeDegenerateEdgeQuad(positions, normals, baseIdx);
                this.heatData[i * 4 + 0] = -1;
                this.heatData[i * 4 + 1] = -1;
                this.heatData[i * 4 + 2] = -1;
                this.heatData[i * 4 + 3] = -1;
                continue;
            }

            const { fromScreen, toScreen, nx, ny } = quad;

            // From vertex - left side
            positions[baseIdx + 0] = fromScreen.x;
            positions[baseIdx + 1] = fromScreen.y;
            normals[baseIdx + 0] = -nx;
            normals[baseIdx + 1] = -ny;

            // From vertex - right side
            positions[baseIdx + 2] = fromScreen.x;
            positions[baseIdx + 3] = fromScreen.y;
            normals[baseIdx + 2] = nx;
            normals[baseIdx + 3] = ny;

            // To vertex - left side
            positions[baseIdx + 4] = toScreen.x;
            positions[baseIdx + 5] = toScreen.y;
            normals[baseIdx + 4] = -nx;
            normals[baseIdx + 5] = -ny;

            // To vertex - right side
            positions[baseIdx + 6] = toScreen.x;
            positions[baseIdx + 7] = toScreen.y;
            normals[baseIdx + 6] = nx;
            normals[baseIdx + 7] = ny;

            // Initialize to -1 (never explored) - shader uses negative = unexplored
            this.heatData[i * 4 + 0] = -1;
            this.heatData[i * 4 + 1] = -1;
            this.heatData[i * 4 + 2] = -1;
            this.heatData[i * 4 + 3] = -1;
        }

        // Build index buffer for batched drawing
        // Each edge = 2 triangles = 6 indices
        // Vertices per edge: 0=from-left, 1=from-right, 2=to-left, 3=to-right
        // Triangle 1: 0, 1, 2  |  Triangle 2: 1, 3, 2
        const indices = new this.indexArrayType(edges.length * 6);
        for (let i = 0; i < edges.length; i++) {
            const baseVertex = i * 4;
            const baseIndex = i * 6;
            // Triangle 1
            indices[baseIndex + 0] = baseVertex + 0;
            indices[baseIndex + 1] = baseVertex + 1;
            indices[baseIndex + 2] = baseVertex + 2;
            // Triangle 2
            indices[baseIndex + 3] = baseVertex + 1;
            indices[baseIndex + 4] = baseVertex + 3;
            indices[baseIndex + 5] = baseVertex + 2;
        }
        this.indexCount = edges.length * 6;

        // Upload to GPU
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.bufferData(gl.ARRAY_BUFFER, normals, gl.DYNAMIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.bufferData(gl.ARRAY_BUFFER, this.heatData, gl.DYNAMIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.edgeIndices);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        // Initialize explored indices array (empty initially, populated during A*)
        this.exploredIndicesData = new this.indexArrayType(edges.length * 6);  // Max same size
        this.exploredIndexCount = 0;
        this.exploredEdgeSet.clear();
        this.needsExploredUpdate = false;
        this.projectionStateKey = getMapPresentationStateKey();

        console.log(`WebGL: Built buffers for ${edges.length} edges (${this.indexCount} indices)`);
        return true;
    },

    // Update edge positions when map moves/zooms
    updateEdgePositions(force = false) {
        if (!this.initialized || !GameState.edgeList || this.edgeCount === 0) {
            return;
        }

        const gl = this.gl;
        const edges = GameState.edgeList;
        const map = GameState.map;

        if (!map) return;

        const projectionStateKey = getMapPresentationStateKey();
        if (!force && projectionStateKey && this.projectionStateKey === projectionStateKey) {
            return;
        }

        const positions = new Float32Array(edges.length * 8);
        const normals = new Float32Array(edges.length * 8);
        const { width, height } = getPresentationCanvasSize();

        for (let i = 0; i < edges.length; i++) {
            const edge = edges[i];
            const baseIdx = i * 8;
            const quad = this.computeProjectedEdgeQuad(edge, width, height);

            if (!quad) {
                this.writeDegenerateEdgeQuad(positions, normals, baseIdx);
                continue;
            }

            const { fromScreen, toScreen, nx, ny } = quad;

            positions[baseIdx + 0] = fromScreen.x;
            positions[baseIdx + 1] = fromScreen.y;
            normals[baseIdx + 0] = -nx;
            normals[baseIdx + 1] = -ny;

            positions[baseIdx + 2] = fromScreen.x;
            positions[baseIdx + 3] = fromScreen.y;
            normals[baseIdx + 2] = nx;
            normals[baseIdx + 3] = ny;

            positions[baseIdx + 4] = toScreen.x;
            positions[baseIdx + 5] = toScreen.y;
            normals[baseIdx + 4] = -nx;
            normals[baseIdx + 5] = -ny;

            positions[baseIdx + 6] = toScreen.x;
            positions[baseIdx + 7] = toScreen.y;
            normals[baseIdx + 6] = nx;
            normals[baseIdx + 7] = ny;
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.bufferData(gl.ARRAY_BUFFER, normals, gl.DYNAMIC_DRAW);
        this.projectionStateKey = projectionStateKey;
    },

    // Mark edge as explored at current time (GPU calculates decay from this)
    // Only updates if not already explored - prevents resetting exploration time
    setEdgeExplored(edgeKey, explorationTime) {
        const index = this.edgeKeyToIndex.get(edgeKey);
        if (index === undefined || !this.heatData) return;

        const baseIdx = index * 4;
        // Only set if not already explored (value is -1)
        if (this.heatData[baseIdx] < 0) {
            this.heatData[baseIdx + 0] = explorationTime;
            this.heatData[baseIdx + 1] = explorationTime;
            this.heatData[baseIdx + 2] = explorationTime;
            this.heatData[baseIdx + 3] = explorationTime;
            this.needsHeatUpdate = true;

            // Also add to explored indices buffer (for efficient rendering)
            if (!this.exploredEdgeSet.has(edgeKey)) {
                this.exploredEdgeSet.add(edgeKey);
                // Add 6 indices for this edge's 2 triangles
                const baseVertex = index * 4;
                const idxOffset = this.exploredIndexCount;
                this.exploredIndicesData[idxOffset + 0] = baseVertex + 0;
                this.exploredIndicesData[idxOffset + 1] = baseVertex + 1;
                this.exploredIndicesData[idxOffset + 2] = baseVertex + 2;
                this.exploredIndicesData[idxOffset + 3] = baseVertex + 1;
                this.exploredIndicesData[idxOffset + 4] = baseVertex + 3;
                this.exploredIndicesData[idxOffset + 5] = baseVertex + 2;
                this.exploredIndexCount += 6;
                this.needsExploredUpdate = true;
            }
        }
    },

    // Legacy compatibility - converts heat 1.0 to "just explored"
    setEdgeHeat(edgeKey, heat) {
        if (heat >= 0.9) {
            // Heat of 1.0 means "just explored" - set current time
            this.setEdgeExplored(edgeKey, performance.now() * 0.001);
        }
        // Lower heat values are ignored - decay is now GPU-side
    },

    // Decay is now handled in shader - this is a no-op for performance
    decayHeat(decayRate, floor) {
        // GPU-side decay - nothing to do here!
    },

    // Clear all exploration times and explored indices (reset for new visualization)
    clearHeat() {
        if (!this.heatData) return;
        this.heatData.fill(-1);  // -1 = never explored
        this.needsHeatUpdate = true;

        // Also clear explored indices
        this.exploredIndexCount = 0;
        this.exploredEdgeSet.clear();
        this.needsExploredUpdate = true;
    },

    // Set global opacity for settling transition
    setGlobalOpacity(opacity) {
        this.globalOpacity = opacity;
    },

    // Get current color index based on game mode
    getCurrentColorIndex() {
        if (GameState.gameMode === 'visualizer') {
            return GameState.visualizerState.themeIndex ?? VisualizerHistory.pathIndex;
        } else if (GameState.gameMode === 'explorer') {
            return ExplorerHistory.pathIndex;
        } else {
            // Competitive mode - use round number (1-indexed, convert to 0-indexed)
            return (GameState.currentRound || 1) - 1;
        }
    },

    // Upload heat data to GPU
    uploadHeatData() {
        if (!this.needsHeatUpdate || !this.heatData || !this.gl) return;

        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.bufferData(gl.ARRAY_BUFFER, this.heatData, gl.DYNAMIC_DRAW);
        this.needsHeatUpdate = false;
    },

    // Upload explored indices to GPU (only explored edges)
    uploadExploredData() {
        if (!this.needsExploredUpdate || !this.exploredIndicesData || !this.gl) return;

        const gl = this.gl;
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.exploredIndices);
        // Only upload the portion that's actually used
        const usedData = this.exploredIndicesData.subarray(0, this.exploredIndexCount);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, usedData, gl.DYNAMIC_DRAW);
        this.needsExploredUpdate = false;
    },

    // Main render function
    render(time) {
        if(window.PathfindrCinemaGame?.active)return;
        if (!this.initialized || !this.gl || !this.canUseWebGL) return;

        const gl = this.gl;
        const width = this.canvas.width;
        const height = this.canvas.height;

        // Clear with transparency
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (this.edgeCount === 0) return;

        // Upload any pending updates
        this.uploadHeatData();
        this.uploadExploredData();

        const timeSeconds = time * 0.001;

        // Draw ambient roads first (base layer)
        this.renderAmbientRoads(timeSeconds, width, height);

        // Only draw heat/glow if we have explored edges
        if (this.exploredIndexCount > 0) {
            const bloom = PathfindrEmission.begin(gl, width, height);
            // Draw heat-mapped edges on top (additive blending) - ONLY explored edges
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE);  // Additive
            this.renderHeatEdges(timeSeconds, width, height);

            // Draw glow layer - ONLY explored edges
            if (bloom) PathfindrEmission.end();
            else this.renderGlow(timeSeconds, width, height);

            // Reset blend mode
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }
    },

    // Render ONLY ambient roads (for continuous background rendering)
    renderAmbient(time) {
        if(window.PathfindrCinemaGame?.active)return;
        if (!this.initialized || !this.gl || !this.canUseWebGL) return;

        const gl = this.gl;
        const width = this.canvas.width;
        const height = this.canvas.height;

        // Clear with transparency
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (this.edgeCount === 0) return;

        const timeSeconds = time * 0.001;

        // Layer 1: Ambient glow (wider, softer) - additive blending
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        this.renderAmbientGlow(timeSeconds, width, height);

        // Layer 2: Core roads with energy flow - standard blending
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        this.renderAmbientRoads(timeSeconds, width, height);
    },

    // Render soft ambient glow underneath roads
    renderAmbientGlow(time, width, height) {
        const visibility = getAmbientRoadVisibility();
        if (!visibility) return;
        const gl = this.gl;
        const program = this.programs.atmosphere;

        gl.useProgram(program);

        // Set uniforms - much wider line for soft atmospheric glow
        gl.uniform2f(program.uniforms.resolution, width, height);
        gl.uniform1f(program.uniforms.time, time);
        const reactiveWidth = PathfindrAudio.state.bass * (GameController.phase === GamePhase.PLAYING ? 2 : 5);
        gl.uniform1f(program.uniforms.lineWidth, 8.0 + reactiveWidth);
        gl.uniform2f(program.uniforms.center, width / 2, height / 2);
        if (program.uniforms.opacity) gl.uniform1f(program.uniforms.opacity, this.globalOpacity * visibility);

        // Bind buffers
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.enableVertexAttribArray(program.attributes.position);
        gl.vertexAttribPointer(program.attributes.position, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.enableVertexAttribArray(program.attributes.normal);
        gl.vertexAttribPointer(program.attributes.normal, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.enableVertexAttribArray(program.attributes.heat);
        gl.vertexAttribPointer(program.attributes.heat, 1, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.edgeIndices);
        gl.drawElements(gl.TRIANGLES, this.indexCount, this.indexType, 0);
    },

    // Render ambient road network
    renderAmbientRoads(time, width, height) {
        const visibility = getAmbientRoadVisibility();
        if (!visibility) return;
        const gl = this.gl;
        const program = this.programs.roads;

        gl.useProgram(program);

        // Set uniforms
        gl.uniform2f(program.uniforms.resolution, width, height);
        gl.uniform1f(program.uniforms.time, time);
        gl.uniform1f(program.uniforms.lineWidth, 3.0);
        gl.uniform2f(program.uniforms.center, width / 2, height / 2);
        if (program.uniforms.opacity) gl.uniform1f(program.uniforms.opacity, this.globalOpacity * visibility);

        // Bind position buffer
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.enableVertexAttribArray(program.attributes.position);
        gl.vertexAttribPointer(program.attributes.position, 2, gl.FLOAT, false, 0, 0);

        // Bind normal buffer
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.enableVertexAttribArray(program.attributes.normal);
        gl.vertexAttribPointer(program.attributes.normal, 2, gl.FLOAT, false, 0, 0);

        // Bind heat buffer (not used but required by shader)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.enableVertexAttribArray(program.attributes.heat);
        gl.vertexAttribPointer(program.attributes.heat, 1, gl.FLOAT, false, 0, 0);

        // Bind index buffer and draw ALL edges in a single call
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.edgeIndices);
        gl.drawElements(gl.TRIANGLES, this.indexCount, this.indexType, 0);
    },

    // Render heat-mapped exploration edges
    renderHeatEdges(time, width, height) {
        const gl = this.gl;
        const program = this.programs.heatEdges;

        gl.useProgram(program);

        gl.uniform2f(program.uniforms.resolution, width, height);
        gl.uniform1f(program.uniforms.time, time);
        gl.uniform1f(program.uniforms.lineWidth, 4.0);
        gl.uniform1f(program.uniforms.afterglow, getSearchCoolingGain());

        // Keep discovery-age decay stable; the continuous gain owns cooldown.
        const decaySpeed = GameState.gameMode === 'visualizer' ? 0.03 : 0.12;
        const heatFloor = GameState.gameMode === 'visualizer' ? 0.6 : 0.25;
        gl.uniform1f(program.uniforms.decaySpeed, decaySpeed);
        gl.uniform1f(program.uniforms.heatFloor, heatFloor);

        // Pass current visualization color to shader (mode-aware)
        const colorIndex = this.getCurrentColorIndex();
        const theme = CONFIG.color.getThemeByIndex(colorIndex);
        const c = theme.base;
        gl.uniform3f(program.uniforms.roundColor, c.r / 255, c.g / 255, c.b / 255);

        // Pre-computed effect values (CPU-side sin() - one call per frame instead of millions)
        const flicker = 0.9 + PathfindrAudio.state.bass * 2.2;
        const frontierPulse = Math.sin(time * 12.0);  // Range -1 to 1
        gl.uniform1f(program.uniforms.flicker, flicker);
        gl.uniform1f(program.uniforms.frontierPulse, frontierPulse);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.enableVertexAttribArray(program.attributes.position);
        gl.vertexAttribPointer(program.attributes.position, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.enableVertexAttribArray(program.attributes.normal);
        gl.vertexAttribPointer(program.attributes.normal, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.enableVertexAttribArray(program.attributes.heat);
        gl.vertexAttribPointer(program.attributes.heat, 1, gl.FLOAT, false, 0, 0);

        // Draw ONLY explored edges (massive performance win!)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.exploredIndices);
        gl.drawElements(gl.TRIANGLES, this.exploredIndexCount, this.indexType, 0);
    },

    // Render glow effect (wider, more transparent)
    renderGlow(time, width, height) {
        const gl = this.gl;
        const program = this.programs.glow;

        gl.useProgram(program);

        gl.uniform2f(program.uniforms.resolution, width, height);
        gl.uniform1f(program.uniforms.time, time);
        gl.uniform1f(program.uniforms.lineWidth, 12.0);  // Wider for glow
        gl.uniform1f(program.uniforms.afterglow, getSearchCoolingGain());

        // Linear decay parameters (same as heat edges)
        const decaySpeed = GameState.gameMode === 'visualizer' ? 0.03 : 0.12;
        const heatFloor = GameState.gameMode === 'visualizer' ? 0.6 : 0.25;
        gl.uniform1f(program.uniforms.decaySpeed, decaySpeed);
        gl.uniform1f(program.uniforms.heatFloor, heatFloor);

        // Pass current visualization color to shader (mode-aware)
        const colorIndex = this.getCurrentColorIndex();
        const theme = CONFIG.color.getThemeByIndex(colorIndex);
        const c = theme.base;
        gl.uniform3f(program.uniforms.roundColor, c.r / 255, c.g / 255, c.b / 255);

        // Pre-computed glow pulse (CPU-side sin() - one call per frame instead of millions)
        const glowPulse = Math.sin(time * 0.35) * 0.2 + Math.sin(time * 0.5) * 0.08 + 0.85;
        gl.uniform1f(program.uniforms.glowPulse, glowPulse);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgePositions);
        gl.enableVertexAttribArray(program.attributes.position);
        gl.vertexAttribPointer(program.attributes.position, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeNormals);
        gl.enableVertexAttribArray(program.attributes.normal);
        gl.vertexAttribPointer(program.attributes.normal, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.edgeHeats);
        gl.enableVertexAttribArray(program.attributes.heat);
        gl.vertexAttribPointer(program.attributes.heat, 1, gl.FLOAT, false, 0, 0);

        // Draw ONLY explored edges (massive performance win!)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffers.exploredIndices);
        gl.drawElements(gl.TRIANGLES, this.exploredIndexCount, this.indexType, 0);
    },

    clear() {
        if (!this.gl || !this.canvas) return;
        const gl = this.gl;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
    },

    // Cleanup
    destroy() {
        if (!this.gl) return;

        const gl = this.gl;

        // Delete buffers
        if (this.buffers.edgePositions) gl.deleteBuffer(this.buffers.edgePositions);
        if (this.buffers.edgeNormals) gl.deleteBuffer(this.buffers.edgeNormals);
        if (this.buffers.edgeHeats) gl.deleteBuffer(this.buffers.edgeHeats);
        if (this.buffers.edgeIndices) gl.deleteBuffer(this.buffers.edgeIndices);
        if (this.buffers.exploredIndices) gl.deleteBuffer(this.buffers.exploredIndices);

        // Delete programs
        for (const name in this.programs) {
            if (this.programs[name]) gl.deleteProgram(this.programs[name]);
        }

        this.initialized = false;
    }
};

// =============================================================================
// SOUND ENGINE - Pure Web Audio API Synthesis
// =============================================================================

const MUSIC_TRACKS = [
    { id: 'pathfindr', src: 'Pathfindr1.wav', title: 'Pathfindr' },
    { id: 'cloud-veil', src: 'Music/Cloud Veil.mp3', title: 'Cloud Veil' },
    { id: 'coral-mirage', src: 'Music/Coral Mirage.mp3', title: 'Coral Mirage' },
    { id: 'infinite-little-pathways', src: 'Music/Infinite Little Pathways.mp3', title: 'Infinite Little Pathways' },
    { id: 'moondrift-circuit', src: 'Music/Moondrift Circuit.mp3', title: 'Moondrift Circuit' },
    { id: 'moonglass-echo', src: 'Music/Moonglass Echo.mp3', title: 'Moonglass Echo' },
    { id: 'nebula-paths', src: 'Music/Nebula Paths.mp3', title: 'Nebula Paths' },
    { id: 'palm-circuit', src: 'Music/Palm Circuit.mp3', title: 'Palm Circuit' },
    { id: 'tiki-afterhours', src: 'Music/Tiki Afterhours.mp3', title: 'Tiki Afterhours' },
    { id: 'velvet-combo-run', src: 'Music/Velvet Combo Run.mp3', title: 'Velvet Combo Run' },
    { id: 'velvet-gravity', src: 'Music/Velvet Gravity.mp3', title: 'Velvet Gravity' },
    { id: 'velvet-neon-drift', src: 'Music/Velvet Neon Drift.mp3', title: 'Velvet Neon Drift' },
    { id: 'velvet-orbit', src: 'Music/Velvet Orbit.mp3', title: 'Velvet Orbit' },
];

const SOUNDTRACK_VOLUME = 0.68;

const SoundEngine = {
    ctx: null,
    masterGain: null,
    muted: false,
    initialized: false,
    ambientNodes: null,
    musicPlayer: null,
    musicTrackQueue: [],
    currentMusicTrack: null,
    musicStartedOnce: false,
    pendingMusicStart: false,
    musicWasPlayingBeforePause: false,
    soundtrackFadeToken: 0,
    musicPlayToken: 0,
    musicPlayActive: false,
    windowBlurred: false,
    pageHiding: false,
    nativeBackgrounded: false,

    isPageBackgrounded() {
        return Boolean(
            (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) ||
            this.windowBlurred ||
            this.pageHiding ||
            this.nativeBackgrounded
        );
    },

    // Audio file buffers
    buffers: {
        scanning: null,
        found: null,
        // UI sounds
        click: null,
        tick: null,
        success: null,
    },

    // Active audio sources (so we can stop them)
    activeSources: {
        scanning: null,
    },

    previewCueState: {
        signature: null,
        lastAt: 0,
    },

    // Initialize AudioContext on first user interaction
    init() {
        if (this.initialized) return;

        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.masterGain.gain.value = 1.0;  // Full volume
        if (this.musicPlayer) PathfindrAudio.attach(this.musicPlayer, this.ctx);

        // Load mute preference
        this.muted = localStorage.getItem('pathfindr_muted') === 'true';
        if (this.muted) this.masterGain.gain.value = 0;

        // Load audio files
        this.loadAudioFiles();

        this.initialized = true;

        if (this.pendingMusicStart && !this.muted) {
            setTimeout(() => this.playSoundtrack(), 0);
        }
    },

    // Load external audio files
    async loadAudioFiles() {
        try {
            // Load gameplay sound effects
            const [scanningResponse, foundResponse] = await Promise.all([
                fetch('Scanning.wav'),
                fetch('Found1.wav')
            ]);

            const [scanningData, foundData] = await Promise.all([
                scanningResponse.arrayBuffer(),
                foundResponse.arrayBuffer()
            ]);

            this.buffers.scanning = await this.ctx.decodeAudioData(scanningData);
            this.buffers.found = await this.ctx.decodeAudioData(foundData);

            console.log('[Sound] Gameplay effects loaded');

            // Load UI sound effects (non-blocking)
            this.loadUISounds();

            // Load soundtrack separately (larger file)
            this.loadSoundtrack();
        } catch (e) {
            console.warn('Could not load audio files:', e);
        }
    },

    // Load UI sound effects
    async loadUISounds() {
        try {
            const [clickRes, tickRes, successRes] = await Promise.all([
                fetch('sounds/click.wav'),
                fetch('sounds/tick.wav'),
                fetch('sounds/success.wav')
            ]);

            const [clickData, tickData, successData] = await Promise.all([
                clickRes.arrayBuffer(),
                tickRes.arrayBuffer(),
                successRes.arrayBuffer()
            ]);

            this.buffers.click = await this.ctx.decodeAudioData(clickData);
            this.buffers.tick = await this.ctx.decodeAudioData(tickData);
            this.buffers.success = await this.ctx.decodeAudioData(successData);

            console.log('[Sound] UI sounds loaded');
        } catch (e) {
            console.warn('[Sound] Could not load UI sounds:', e);
        }
    },

    // Load soundtrack (separate to not block other audio)
    async loadSoundtrack() {
        this.musicTrackQueue = this.createMusicQueue();
        this.primeMusicTrack();
        console.log('[Sound] Music playlist ready');
    },

    shuffleTracks(tracks) {
        const shuffled = [...tracks];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    },

    createMusicQueue() {
        return this.shuffleTracks(MUSIC_TRACKS);
    },

    syncMutePreference() {
        const storedMuted = localStorage.getItem('pathfindr_muted');
        if (storedMuted !== null) {
            this.muted = storedMuted === 'true';
        }
    },

    nudgeMusicPlayback() {
        if (this.muted || this.isPageBackgrounded()) return;
        if (this.pendingMusicStart || (this.musicPlayer && this.musicPlayer.paused)) {
            this.playSoundtrack();
        }
    },

    ensureMusicPlayer() {
        if (this.musicPlayer) return this.musicPlayer;

        const audio = new Audio();
        audio.preload = 'auto';
        audio.loop = false;
        audio.volume = SOUNDTRACK_VOLUME;

        audio.addEventListener('ended', () => {
            if (this.soundtrackFadeToken !== 0) return;
            this.currentMusicTrack = null;
            this.playNextTrack();
        });

        audio.addEventListener('error', () => {
            const failedTrack = this.currentMusicTrack?.title || 'unknown track';
            console.warn(`[Sound] Music track failed: ${failedTrack}`);
            this.currentMusicTrack = null;
            this.playNextTrack();
        });

        this.musicPlayer = audio;
        if (this.ctx) PathfindrAudio.attach(audio, this.ctx);
        return audio;
    },

    getNextMusicTrack() {
        if (this.musicTrackQueue.length === 0) {
            this.musicTrackQueue = this.createMusicQueue();
        }
        return this.musicTrackQueue.shift();
    },

    primeMusicTrack() {
        if (this.currentMusicTrack) return;

        const nextTrack = this.getNextMusicTrack();
        if (!nextTrack) return;

        const audio = this.ensureMusicPlayer();
        audio.src = encodeURI(nextTrack.src);
        audio.load();
        this.currentMusicTrack = nextTrack;
    },

    async playMusicPlayer() {
        this.syncMutePreference();
        if (this.muted) return false;
        if (this.isPageBackgrounded()) {
            this.pendingMusicStart = true;
            if (this.musicPlayer && !this.musicPlayer.paused) {
                this.musicPlayer.pause();
            }
            return false;
        }

        const audio = this.ensureMusicPlayer();
        this.musicPlayActive = true;
        const playToken = ++this.musicPlayToken;

        try {
            await audio.play();
            if (this.muted || this.isPageBackgrounded() || !this.musicPlayActive) {
                audio.pause();
                if (!this.muted && this.isPageBackgrounded()) {
                    this.musicWasPlayingBeforePause = true;
                }
                return false;
            }
            if (this.musicPlayToken !== playToken) {
                return false;
            }
            audio.volume = SOUNDTRACK_VOLUME;
            this.pendingMusicStart = false;
            this.musicWasPlayingBeforePause = false;
            this.musicStartedOnce = true;
            return true;
        } catch (e) {
            this.pendingMusicStart = true;
            return false;
        }
    },

    // Play background soundtrack rotation
    playSoundtrack() {
        this.syncMutePreference();
        if (this.muted) return;

        const audio = this.ensureMusicPlayer();

        if (!this.currentMusicTrack || !audio.getAttribute('src')) {
            this.primeMusicTrack();
        }

        this.soundtrackFadeToken = 0;
        this.playMusicPlayer();
    },

    playNextTrack() {
        this.syncMutePreference();
        if (this.muted) return;

        const nextTrack = this.getNextMusicTrack();
        if (!nextTrack) return;

        const audio = this.ensureMusicPlayer();
        audio.pause();
        audio.src = encodeURI(nextTrack.src);
        audio.currentTime = 0;
        audio.load();
        this.currentMusicTrack = nextTrack;
        this.soundtrackFadeToken = 0;
        this.playMusicPlayer();
    },

    pauseMusic({ rememberState = true } = {}) {
        this.musicPlayActive = false;
        this.musicPlayToken++;
        this.soundtrackFadeToken = 0;

        if (!this.musicPlayer) {
            if (rememberState && this.pendingMusicStart) {
                this.musicWasPlayingBeforePause = true;
            }
            return;
        }

        if (rememberState) {
            this.musicWasPlayingBeforePause =
                this.musicWasPlayingBeforePause ||
                this.pendingMusicStart ||
                !this.musicPlayer.paused;
        } else {
            this.musicWasPlayingBeforePause = false;
        }

        this.musicPlayer.pause();
    },

    resumeMusic() {
        if (this.muted || this.isPageBackgrounded()) return;

        if (!this.musicPlayer || !this.currentMusicTrack || !this.musicPlayer.getAttribute('src')) {
            if (this.musicStartedOnce || this.pendingMusicStart || this.musicWasPlayingBeforePause) {
                this.playSoundtrack();
            }
            return;
        }

        if (this.pendingMusicStart || this.musicWasPlayingBeforePause || this.musicPlayer.paused) {
            this.playMusicPlayer();
        }
    },

    // Stop soundtrack (abrupt)
    stopSoundtrack({ reset = true, preservePosition = false } = {}) {
        this.musicPlayActive = false;
        this.musicPlayToken++;
        if (!this.musicPlayer) return;

        this.soundtrackFadeToken = 0;
        this.pendingMusicStart = false;
        this.musicWasPlayingBeforePause = false;
        this.musicPlayer.pause();

        if (!preservePosition) {
            this.musicPlayer.currentTime = 0;
        }

        if (reset) {
            this.musicPlayer.removeAttribute('src');
            this.musicPlayer.load();
            this.currentMusicTrack = null;
        }
    },

    // Fade out soundtrack smoothly
    fadeOutSoundtrack(duration = 1000) {
        if (!this.musicPlayer || this.musicPlayer.paused) return Promise.resolve();

        return new Promise(resolve => {
            const audio = this.musicPlayer;
            const startVolume = audio.volume;
            const fadeToken = performance.now();
            this.soundtrackFadeToken = fadeToken;

            const startedAt = performance.now();
            const step = () => {
                if (this.soundtrackFadeToken !== fadeToken) {
                    resolve();
                    return;
                }

                const progress = Math.min(1, (performance.now() - startedAt) / duration);
                audio.volume = startVolume * (1 - progress);

                if (progress < 1) {
                    requestAnimationFrame(step);
                    return;
                }

                audio.pause();
                audio.currentTime = 0;
                audio.removeAttribute('src');
                audio.load();
                audio.volume = SOUNDTRACK_VOLUME;
                this.soundtrackFadeToken = 0;
                this.currentMusicTrack = null;
                resolve();
            };

            requestAnimationFrame(step);
        });
    },

    // Play scanning sound (for A* exploration)
    scanning() {
        if (!this.initialized || this.muted || !this.buffers.scanning) return;

        // Stop any existing scanning sound first
        this.stopScanning();

        const source = this.ctx.createBufferSource();
        source.buffer = this.buffers.scanning;
        source.loop = false;  // Ensure no looping

        // Create gain node for fade out capability
        const gainNode = this.ctx.createGain();
        gainNode.gain.value = 1.0;

        source.connect(gainNode);
        gainNode.connect(this.masterGain);
        source.start();

        // Track so we can stop/fade it
        this.activeSources.scanning = { source, gainNode };

        // Auto-cleanup when done
        source.onended = () => {
            this.activeSources.scanning = null;
        };
    },

    // Stop scanning sound (abrupt)
    stopScanning() {
        if (this.activeSources.scanning) {
            try {
                this.activeSources.scanning.source.stop();
            } catch (e) { /* already stopped */ }
            this.activeSources.scanning = null;
        }
    },

    // Fade out scanning sound smoothly
    fadeOutScanning(duration = 500) {
        if (!this.activeSources.scanning) return Promise.resolve();

        return new Promise(resolve => {
            const { source, gainNode } = this.activeSources.scanning;

            // If no gainNode, just stop abruptly
            if (!gainNode) {
                this.stopScanning();
                resolve();
                return;
            }

            const now = this.ctx.currentTime;
            const fadeTime = duration / 1000;

            // Smoothly fade to 0
            gainNode.gain.setValueAtTime(gainNode.gain.value, now);
            gainNode.gain.linearRampToValueAtTime(0, now + fadeTime);

            // Stop after fade completes
            setTimeout(() => {
                try {
                    source.stop();
                } catch (e) {}
                if (this.activeSources.scanning?.source === source) this.activeSources.scanning = null;
                resolve();
            }, duration + 50);
        });
    },

    // Play path found sound
    pathFound() {
        if (!this.initialized || this.muted || !this.buffers.found) return;

        // Fade out scanning sound when path is found (quick fade)
        this.fadeOutScanning(200);

        const source = this.ctx.createBufferSource();
        source.buffer = this.buffers.found;
        source.loop = false;  // Ensure no looping

        // Full volume - no attenuation
        source.connect(this.masterGain);
        source.start();
    },

    // Tiny crackle for electricity arcs
    crackle() {
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;

        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(0.03);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 3000 + Math.random() * 2000;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialDecayTo = 0.001;
        gain.gain.setTargetAtTime(0.001, now + 0.01, 0.005);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.03);
    },

    // Toggle mute state
    toggleMute() {
        this.muted = !this.muted;
        localStorage.setItem('pathfindr_muted', this.muted);

        if (this.initialized) {
            this.masterGain.gain.setTargetAtTime(
                this.muted ? 0 : 1.0,
                this.ctx.currentTime,
                0.1
            );

            if (this.muted) {
                this.pauseMusic();
            } else if (!this.musicPlayer || !this.currentMusicTrack || !this.musicPlayer.getAttribute('src')) {
                this.playSoundtrack();
            } else {
                this.resumeMusic();
            }
        } else if (this.muted) {
            this.pauseMusic();
        } else if (!this.musicPlayer || !this.currentMusicTrack || !this.musicPlayer.getAttribute('src')) {
            this.playSoundtrack();
        } else {
            this.resumeMusic();
        }
        return this.muted;
    },

    // Create white noise buffer
    createNoiseBuffer(duration = 1) {
        const sampleRate = this.ctx.sampleRate;
        const buffer = this.ctx.createBuffer(1, sampleRate * duration, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buffer;
    },

    // 1. TICK - Typewriter/CRT click for score counting (uses custom audio if available)
    tick() {
        if (!this.initialized || this.muted) return;

        // Use custom tick sound if loaded
        if (this.buffers.tick) {
            this.playBuffer(this.buffers.tick, 0.4);
            return;
        }

        // Fallback to synthesized
        const now = this.ctx.currentTime;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(0.05);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 2500 + Math.random() * 1500;
        filter.Q.value = 2;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialDecayTo = 0.01;
        gain.gain.setTargetAtTime(0.001, now + 0.015, 0.01);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.04);
    },

    // 2. CLICK - UI button click (uses custom audio if available)
    click() {
        this.nudgeMusicPlayback();
        if (!this.initialized || this.muted) return;

        // Use custom click sound if loaded
        if (this.buffers.click) {
            this.playBuffer(this.buffers.click, 0.5);
            return;
        }

        // Fallback to synthesized
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.setTargetAtTime(60, now + 0.05, 0.03);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(800, now);
        filter.frequency.setTargetAtTime(200, now + 0.08, 0.05);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.setTargetAtTime(0.001, now + 0.08, 0.03);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.12);
    },

    // 3. HOVER - Subtle button hover (uses custom audio if available)
    hover() {
        if (!this.initialized || this.muted) return;

        // Use custom click at lower volume for hover (if loaded)
        if (this.buffers.click) {
            this.playBuffer(this.buffers.click, 0.15);
            return;
        }

        // Fallback to synthesized
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 1800 + Math.random() * 400;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.setTargetAtTime(0.06, now, 0.01);
        gain.gain.setTargetAtTime(0.001, now + 0.03, 0.02);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.08);
    },

    // Hovering route preview lock chirp, derived from existing found sample.
    previewLock(signature) {
        if (!this.initialized || this.muted || !signature) return;

        const nowMs = performance.now();
        if (this.previewCueState.signature === signature && nowMs - this.previewCueState.lastAt < 320) {
            return;
        }
        if (nowMs - this.previewCueState.lastAt < 90) {
            return;
        }

        this.previewCueState.signature = signature;
        this.previewCueState.lastAt = nowMs;

        if (this.buffers.found) {
            const now = this.ctx.currentTime;
            const source = this.ctx.createBufferSource();
            source.buffer = this.buffers.found;
            source.playbackRate.value = 2.15 + Math.random() * 0.2;

            const highpass = this.ctx.createBiquadFilter();
            highpass.type = 'highpass';
            highpass.frequency.value = 1200;

            const bandpass = this.ctx.createBiquadFilter();
            bandpass.type = 'bandpass';
            bandpass.frequency.value = 2400;
            bandpass.Q.value = 1.4;

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.09, now + 0.012);
            gain.gain.setTargetAtTime(0.001, now + 0.05, 0.025);

            source.connect(highpass);
            highpass.connect(bandpass);
            bandpass.connect(gain);
            gain.connect(this.masterGain);

            const offset = Math.min(0.045, Math.max(0, this.buffers.found.duration - 0.08));
            const duration = Math.min(0.075, Math.max(0.03, this.buffers.found.duration - offset));
            source.start(now, offset, duration);
            source.stop(now + duration / source.playbackRate.value + 0.03);
            return;
        }

        // Fallback if sample hasn't loaded yet.
        this.hover();
    },

    // Helper: Play an audio buffer at specified volume
    playBuffer(buffer, volume = 1.0) {
        if (!this.initialized || this.muted || !buffer) return;

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        const gain = this.ctx.createGain();
        gain.gain.value = volume;

        source.connect(gain);
        gain.connect(this.masterGain);
        source.start();
    },

    // 4. SUBMIT - Satisfying confirm sound
    submit() {
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;

        // Low sine foundation
        const osc1 = this.ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(80, now);
        osc1.frequency.setTargetAtTime(120, now + 0.1, 0.08);

        // Mid square texture
        const osc2 = this.ctx.createOscillator();
        osc2.type = 'square';
        osc2.frequency.setValueAtTime(200, now);
        osc2.frequency.setTargetAtTime(180, now + 0.15, 0.1);

        // Noise texture
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(0.3);

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 1000;

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0.1, now);
        noiseGain.gain.setTargetAtTime(0.001, now + 0.15, 0.05);

        // Oscillator gains
        const gain1 = this.ctx.createGain();
        gain1.gain.setValueAtTime(0.25, now);
        gain1.gain.setTargetAtTime(0.001, now + 0.25, 0.08);

        const gain2 = this.ctx.createGain();
        gain2.gain.setValueAtTime(0.08, now);
        gain2.gain.setTargetAtTime(0.001, now + 0.2, 0.06);

        osc1.connect(gain1);
        osc2.connect(gain2);
        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);

        gain1.connect(this.masterGain);
        gain2.connect(this.masterGain);
        noiseGain.connect(this.masterGain);

        osc1.start(now);
        osc2.start(now);
        noise.start(now);
        osc1.stop(now + 0.3);
        osc2.stop(now + 0.25);
        noise.stop(now + 0.2);
    },

    // 5. PING - Node discovery sonar
    ping(pitchOffset = 0) {
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;
        const baseFreq = 900 + Math.random() * 400 + pitchOffset;

        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.setTargetAtTime(baseFreq * 0.7, now + 0.15, 0.1);

        // Delay for reverb effect
        const delay = this.ctx.createDelay();
        delay.delayTime.value = 0.1;

        const delayGain = this.ctx.createGain();
        delayGain.gain.value = 0.3;

        const mainGain = this.ctx.createGain();
        mainGain.gain.setValueAtTime(0.15, now);
        mainGain.gain.setTargetAtTime(0.001, now + 0.25, 0.08);

        osc.connect(mainGain);
        mainGain.connect(this.masterGain);
        mainGain.connect(delay);
        delay.connect(delayGain);
        delayGain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.35);
    },

    // 6. TRACE - Continuous path tracing tone
    traceNode: null,
    startTrace() {
        if (!this.initialized || this.muted) return;
        if (this.traceNode) this.stopTrace();

        const now = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 150;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 400;
        filter.Q.value = 8;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.setTargetAtTime(0.12, now, 0.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);

        this.traceNode = { osc, filter, gain };
    },

    updateTrace(progress) {
        if (!this.traceNode) return;

        // Pitch rises as path progresses
        const freq = 150 + progress * 150;
        this.traceNode.osc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.1);
        this.traceNode.filter.frequency.setTargetAtTime(400 + progress * 600, this.ctx.currentTime, 0.1);
    },

    stopTrace() {
        if (!this.traceNode) return;

        const now = this.ctx.currentTime;
        this.traceNode.gain.gain.setTargetAtTime(0.001, now, 0.1);

        const node = this.traceNode;
        setTimeout(() => {
            node.osc.stop();
        }, 300);

        this.traceNode = null;
    },

    // 7. RESOLVE - Path complete chime (uses custom success audio if available)
    resolve() {
        if (!this.initialized || this.muted) return;

        // Use custom success sound if loaded
        if (this.buffers.success) {
            this.playBuffer(this.buffers.success, 0.6);
            return;
        }

        // Fallback to synthesized A major chord
        const now = this.ctx.currentTime;
        const freqs = [440, 554, 659]; // A, C#, E

        freqs.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq;

            const gain = this.ctx.createGain();
            const startTime = now + i * 0.05;
            gain.gain.setValueAtTime(0, startTime);
            gain.gain.setTargetAtTime(0.15, startTime, 0.05);
            gain.gain.setTargetAtTime(0.001, startTime + 0.5, 0.3);

            osc.connect(gain);
            gain.connect(this.masterGain);

            osc.start(startTime);
            osc.stop(startTime + 1.2);
        });

        const shimmer = this.ctx.createOscillator();
        shimmer.type = 'sine';
        shimmer.frequency.value = 1760;

        const shimmerGain = this.ctx.createGain();
        shimmerGain.gain.setValueAtTime(0, now + 0.1);
        shimmerGain.gain.setTargetAtTime(0.04, now + 0.1, 0.05);
        shimmerGain.gain.setTargetAtTime(0.001, now + 0.6, 0.4);

        shimmer.connect(shimmerGain);
        shimmerGain.connect(this.masterGain);
        shimmer.start(now + 0.1);
        shimmer.stop(now + 1.5);
    },

    // 8. SLIDE - Panel whoosh (synthesized)
    slide() {
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(0.3);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(200, now);
        filter.frequency.setTargetAtTime(2000, now + 0.15, 0.08);
        filter.Q.value = 1;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.setTargetAtTime(0.001, now + 0.2, 0.08);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        noise.start(now);
        noise.stop(now + 0.3);
    },

    // 9. AMBIENT - Background drone
    startAmbient() {
        if (!this.initialized || this.muted) return;
        if (this.ambientNodes) return;

        const now = this.ctx.currentTime;

        // Low drone
        const drone = this.ctx.createOscillator();
        drone.type = 'sine';
        drone.frequency.value = 45;

        // LFO for subtle wobble
        const lfo = this.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.1;

        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 3;

        lfo.connect(lfoGain);
        lfoGain.connect(drone.frequency);

        // Filtered noise for texture
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(30);
        noise.loop = true;

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.value = 200;

        // Gains
        const droneGain = this.ctx.createGain();
        droneGain.gain.setValueAtTime(0, now);
        droneGain.gain.setTargetAtTime(0.08, now, 2);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0, now);
        noiseGain.gain.setTargetAtTime(0.03, now, 2);

        drone.connect(droneGain);
        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);

        droneGain.connect(this.masterGain);
        noiseGain.connect(this.masterGain);

        drone.start(now);
        lfo.start(now);
        noise.start(now);

        this.ambientNodes = { drone, lfo, noise, droneGain, noiseGain, noiseFilter };
    },

    // Modulate ambient sound based on visual system state
    updateAmbient() {
        if (!this.ambientNodes || !this.initialized || this.muted) return;

        const params = AmbientViz.audioParams;
        const now = this.ctx.currentTime;

        // Modulate drone pitch based on player speed (subtle)
        const basePitch = 45;
        const pitchMod = params.playerSpeed * 8; // Up to 8Hz higher when drawing fast
        this.ambientNodes.drone.frequency.setTargetAtTime(basePitch + pitchMod, now, 0.3);

        // Modulate LFO speed based on energy
        const baseLfoSpeed = 0.1;
        const lfoMod = params.energy * 0.2; // Faster wobble with more particles
        this.ambientNodes.lfo.frequency.setTargetAtTime(baseLfoSpeed + lfoMod, now, 0.3);

        // Modulate noise filter based on proximity to end
        const baseFilter = 200;
        const filterMod = params.proximityToEnd * 400; // Brighter as you get closer
        this.ambientNodes.noiseFilter.frequency.setTargetAtTime(baseFilter + filterMod, now, 0.3);
    },

    stopAmbient() {
        if (!this.ambientNodes) return;

        const now = this.ctx.currentTime;
        this.ambientNodes.droneGain.gain.setTargetAtTime(0.001, now, 1);
        this.ambientNodes.noiseGain.gain.setTargetAtTime(0.001, now, 1);

        const nodes = this.ambientNodes;
        setTimeout(() => {
            nodes.drone.stop();
            nodes.lfo.stop();
            nodes.noise.stop();
        }, 3000);

        this.ambientNodes = null;
    },

    // Pause all audio (when app goes to background)
    pauseAll() {
        this.pauseMusic();

        if (!this.initialized || !this.ctx) return;

        if (this.ctx.state === 'running') {
            this.ctx.suspend().catch(e => console.warn('Audio suspend failed:', e));
        }
    },

    // Resume audio (when app returns to foreground)
    resumeAll() {
        if (this.isPageBackgrounded()) return;
        this.resumeMusic();

        if (!this.initialized || !this.ctx) return;

        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(e => console.warn('Audio resume failed:', e));
        }
    },

    // ==========================================================================
    // UI SOUND EFFECTS - Subtle audio feedback for interface interactions
    // ==========================================================================

    // Soft hover/highlight sound - gentle tonal shimmer
    uiHover() {
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;

        // High-frequency soft tone
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.setTargetAtTime(1400, now, 0.05);

        // Very short, quiet envelope
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
        gain.gain.setTargetAtTime(0, now + 0.02, 0.03);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + 0.1);
    },

    // Satisfying click sound - crisp, warm tactile feel
    uiClick() {
        this.nudgeMusicPlayback();
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;

        // Two-tone click: low thump + high tap
        const lowOsc = this.ctx.createOscillator();
        lowOsc.type = 'sine';
        lowOsc.frequency.setValueAtTime(180, now);
        lowOsc.frequency.setTargetAtTime(80, now, 0.02);

        const highOsc = this.ctx.createOscillator();
        highOsc.type = 'triangle';
        highOsc.frequency.setValueAtTime(2400, now);
        highOsc.frequency.setTargetAtTime(1800, now, 0.015);

        // Low thump envelope
        const lowGain = this.ctx.createGain();
        lowGain.gain.setValueAtTime(0.15, now);
        lowGain.gain.setTargetAtTime(0, now + 0.01, 0.02);

        // High tap envelope
        const highGain = this.ctx.createGain();
        highGain.gain.setValueAtTime(0.08, now);
        highGain.gain.setTargetAtTime(0, now + 0.005, 0.01);

        lowOsc.connect(lowGain);
        highOsc.connect(highGain);
        lowGain.connect(this.masterGain);
        highGain.connect(this.masterGain);

        lowOsc.start(now);
        highOsc.start(now);
        lowOsc.stop(now + 0.08);
        highOsc.stop(now + 0.05);
    },

    // Smooth transition whoosh - rising sweep
    uiTransition() {
        this.nudgeMusicPlayback();
        if (!this.initialized || this.muted) return;

        const now = this.ctx.currentTime;

        // Filtered noise sweep
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(0.25);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 2;
        filter.frequency.setValueAtTime(400, now);
        filter.frequency.exponentialRampToValueAtTime(2000, now + 0.15);
        filter.frequency.setTargetAtTime(800, now + 0.15, 0.05);

        // Soft oscillator sweep for warmth
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);

        // Envelopes
        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(0, now);
        noiseGain.gain.linearRampToValueAtTime(0.08, now + 0.05);
        noiseGain.gain.setTargetAtTime(0, now + 0.12, 0.05);

        const oscGain = this.ctx.createGain();
        oscGain.gain.setValueAtTime(0, now);
        oscGain.gain.linearRampToValueAtTime(0.04, now + 0.03);
        oscGain.gain.setTargetAtTime(0, now + 0.1, 0.04);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this.masterGain);

        osc.connect(oscGain);
        oscGain.connect(this.masterGain);

        noise.start(now);
        osc.start(now);
        noise.stop(now + 0.25);
        osc.stop(now + 0.2);
    },

    // Success chime - warm, positive feedback (uses custom success audio if available)
    uiSuccess() {
        if (!this.initialized || this.muted) return;

        // Use custom success sound if loaded
        if (this.buffers.success) {
            this.playBuffer(this.buffers.success, 0.5);
            return;
        }

        // Fallback to synthesized two-note chime
        const now = this.ctx.currentTime;

        const osc1 = this.ctx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.value = 523.25; // C5

        const osc2 = this.ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.value = 659.25; // E5

        const gain1 = this.ctx.createGain();
        gain1.gain.setValueAtTime(0.12, now);
        gain1.gain.setTargetAtTime(0, now + 0.1, 0.08);

        const gain2 = this.ctx.createGain();
        gain2.gain.setValueAtTime(0, now);
        gain2.gain.setValueAtTime(0.12, now + 0.08);
        gain2.gain.setTargetAtTime(0, now + 0.2, 0.1);

        osc1.connect(gain1);
        osc2.connect(gain2);
        gain1.connect(this.masterGain);
        gain2.connect(this.masterGain);

        osc1.start(now);
        osc2.start(now + 0.08);
        osc1.stop(now + 0.25);
        osc2.stop(now + 0.35);
    },

    // Stop all sounds completely (for clean shutdown)
    stopAll() {
        this.stopScanning();
        this.stopSoundtrack();
        this.stopAmbient();
        this.stopTrace();

        // Suspend context to ensure silence
        if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
        }
    }
};

// =============================================================================
// APP VISIBILITY & STATE HANDLERS - Pause audio when app is hidden/backgrounded
// =============================================================================

// Handle browser visibility, window focus/app-switch, and page lifecycle changes
document.addEventListener('visibilitychange', () => {
    if (document.hidden || document.visibilityState === 'hidden') {
        SoundEngine.pauseAll();
    } else {
        SoundEngine.pageHiding = false;
        if (typeof document.hasFocus !== 'function' || document.hasFocus()) {
            SoundEngine.windowBlurred = false;
        }
        SoundEngine.resumeAll();
    }
});

document.addEventListener('freeze', () => {
    SoundEngine.pageHiding = true;
    SoundEngine.pauseAll();
});

document.addEventListener('resume', () => {
    SoundEngine.pageHiding = false;
    if (typeof document.hasFocus !== 'function' || document.hasFocus()) {
        SoundEngine.windowBlurred = false;
    }
    SoundEngine.resumeAll();
});

const clearStaleAudioWindowBlur = () => {
    if (SoundEngine.windowBlurred && !document.hidden) {
        SoundEngine.windowBlurred = false;
    }
};
document.addEventListener('pointerdown', clearStaleAudioWindowBlur, { capture: true, passive: true });
document.addEventListener('keydown', clearStaleAudioWindowBlur, { capture: true });

if (typeof window !== 'undefined') {
    window.addEventListener('blur', () => {
        SoundEngine.windowBlurred = true;
        SoundEngine.pauseAll();
    });

    window.addEventListener('focus', () => {
        SoundEngine.windowBlurred = false;
        SoundEngine.pageHiding = false;
        SoundEngine.resumeAll();
    });

    window.addEventListener('pagehide', () => {
        SoundEngine.pageHiding = true;
        SoundEngine.pauseAll();
    });

    window.addEventListener('pageshow', () => {
        SoundEngine.pageHiding = false;
        if (typeof document.hasFocus !== 'function' || document.hasFocus()) {
            SoundEngine.windowBlurred = false;
        }
        SoundEngine.resumeAll();
    });

    window.addEventListener('beforeunload', () => {
        SoundEngine.pageHiding = true;
        SoundEngine.pauseAll();
    });
}

// Handle Capacitor app state changes (native app backgrounded/foregrounded)
if (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform()) {
    const attachCapacitorAppListeners = (App) => {
        if (!App || typeof App.addListener !== 'function') return;
        App.addListener('appStateChange', ({ isActive }) => {
            SoundEngine.nativeBackgrounded = !isActive;
            if (isActive) {
                SoundEngine.windowBlurred = false;
                SoundEngine.pageHiding = false;
                SoundEngine.resumeAll();
            } else {
                SoundEngine.pauseAll();
            }
        });

        // Also handle app being terminated
        App.addListener('backButton', () => {
            // On Android back button, pause audio before potentially exiting
            SoundEngine.pauseAll();
        });
    };

    if (window.Capacitor.Plugins?.App?.addListener) {
        attachCapacitorAppListeners(window.Capacitor.Plugins.App);
    } else {
        import('@capacitor/app').then(({ App }) => {
            attachCapacitorAppListeners(App);
        }).catch(e => {
            console.warn('Capacitor App plugin not available:', e);
        });
    }
}

// =============================================================================
// HAPTICS ENGINE - Mobile Tactile Feedback
// =============================================================================

const GameHaptics = {
    initialized: false,
    Haptics: null,

    /**
     * Initialize haptics on native platforms
     * Safe to call on web - will silently do nothing
     */
    async init() {
        if (this.initialized) return;

        // Only initialize on native platforms
        if (typeof window === 'undefined' || !window.Capacitor || !window.Capacitor.isNativePlatform()) {
            console.log('[Haptics] Web platform - haptics disabled');
            this.initialized = true;
            return;
        }

        try {
            const { Haptics } = await import('@capacitor/haptics');
            this.Haptics = Haptics;
            this.initialized = true;
            console.log('[Haptics] Initialized successfully');
        } catch (error) {
            console.warn('[Haptics] Failed to initialize:', error);
            this.initialized = true; // Mark as initialized to prevent retries
        }
    },

    /**
     * Light tap - used when snapping to a node while drawing path
     */
    async nodeSnap() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.impact({ style: 'light' });
        } catch (e) { /* ignore */ }
    },

    /**
     * Medium impact - used when path reaches destination
     */
    async pathComplete() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.impact({ style: 'medium' });
        } catch (e) { /* ignore */ }
    },

    /**
     * Success notification - used when round ends
     */
    async roundEnd() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.notification({ type: 'success' });
        } catch (e) { /* ignore */ }
    },

    /**
     * Heavy impact - used for game over / high score
     */
    async gameOver() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.impact({ style: 'heavy' });
        } catch (e) { /* ignore */ }
    },

    /**
     * Warning notification - used for errors or rejected actions
     */
    async warning() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.notification({ type: 'warning' });
        } catch (e) { /* ignore */ }
    },

    /**
     * Selection change - subtle feedback for UI interactions
     */
    async selectionChanged() {
        if (!this.Haptics) return;
        try {
            await this.Haptics.selectionChanged();
        } catch (e) { /* ignore */ }
    }
};

// =============================================================================
// AMBIENT VISUALIZATION SYSTEM - Energy Flow
// =============================================================================

const AmbientViz = {
    // State
    active: false,
    animationId: null,
    lastTime: 0,

    // Pre-rendered sprite canvases
    sprites: {
        glowCyan: null,
        glowPink: null,
        glowPurple: null,
        glowGreen: null,
        glowWhite: null,
    },
    spriteSize: 64,

    // Particle pool (fixed size, recycled)
    particles: [],
    maxParticles: 16,

    // Trail afterglow
    trailPoints: [],
    maxTrailPoints: 50,

    // Audio sync parameters (0-1 range, read by SoundEngine)
    audioParams: {
        energy: 0,          // Overall system energy
        playerSpeed: 0,     // How fast player is drawing
        proximityToEnd: 0,  // Distance to end goal (1 = close)
        networkDensity: 0,  // Local edge density
    },

    // Marker pulse state
    markerPulse: 0,

    // Initialize sprite system
    init() {
        this.createSprites();
        this.initParticlePool();
    },

    // Pre-render glow sprites (no shadowBlur at runtime!)
    createSprites() {
        const size = this.spriteSize;
        const colors = {
            glowCyan: { r: 0, g: 240, b: 255 },
            glowPink: { r: 255, g: 42, b: 109 },
            glowPurple: { r: 184, g: 41, b: 221 },
            glowGreen: { r: 57, g: 255, b: 20 },
            glowWhite: { r: 255, g: 255, b: 255 },
            glowOrange: { r: 255, g: 140, b: 50 },  // For click radius indicator
        };

        for (const [name, color] of Object.entries(colors)) {
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');

            const center = size / 2;
            const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
            gradient.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, 0.9)`);
            gradient.addColorStop(0.2, `rgba(${color.r}, ${color.g}, ${color.b}, 0.5)`);
            gradient.addColorStop(0.5, `rgba(${color.r}, ${color.g}, ${color.b}, 0.15)`);
            gradient.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);

            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, size, size);

            this.sprites[name] = canvas;
        }
    },

    // Initialize particle pool
    initParticlePool() {
        this.particles = [];
        for (let i = 0; i < this.maxParticles; i++) {
            this.particles.push({
                active: false,
                x: 0, y: 0,
                edgeIndex: -1,
                edgeProgress: 0,   // 0-1 along current edge
                speed: 0,
                color: 'glowCyan',
                alpha: 0,
                size: 1,
            });
        }
    },

    // Spawn a particle on a random edge
    spawnParticle() {
        if (GameState.edgeList.length === 0) return;

        // Find inactive particle
        const particle = this.particles.find(p => !p.active);
        if (!particle) return;

        // Pick random edge
        const edgeIndex = Math.floor(Math.random() * GameState.edgeList.length);
        const edge = GameState.edgeList[edgeIndex];

        // Pick color based on location (cyan near start, pink near end, purple elsewhere)
        const colors = ['glowCyan', 'glowCyan', 'glowPink', 'glowPurple'];
        const colorIndex = Math.floor(Math.random() * colors.length);

        particle.active = true;
        particle.edgeIndex = edgeIndex;
        particle.edgeProgress = Math.random();
        particle.speed = 12 + Math.random() * 10; // Geographic meters per second
        particle.reverse = false;
        particle.color = colors[colorIndex];
        particle.alpha = 0;
        particle.size = 0.5 + Math.random() * 0.5;
        particle.fadeIn = true;
    },

    // Update particle positions
    updateParticles(deltaTime) {
        const dt = Math.min(deltaTime / 16.67, 3); // Normalize to ~60fps, cap at 3x

        for (const particle of this.particles) {
            if (!particle.active) continue;

            // Fade in/out
            if (particle.fadeIn) {
                particle.alpha = Math.min(1, particle.alpha + 0.05 * dt);
                if (particle.alpha >= 1) particle.fadeIn = false;
            }

            PathfindrRoadMotion.advance(particle, deltaTime / 1000);

            // Calculate screen position
            if (particle.active) {
                const edge = GameState.edgeList[particle.edgeIndex];
                if (edge) {
                    const progress = particle.reverse ? 1-particle.edgeProgress : particle.edgeProgress;
                    const lat = edge.fromPos.lat + (edge.toPos.lat - edge.fromPos.lat) * progress;
                    const lng = edge.fromPos.lng + (edge.toPos.lng - edge.fromPos.lng) * progress;
                    const screen = GameState.map.project([lng, lat]);
                    particle.x = screen.x;
                    particle.y = screen.y;
                }
            }
        }

        // Maintain particle count
        const activeCount = this.particles.filter(p => p.active).length;
        if (activeCount < this.maxParticles * 0.7) {
            this.spawnParticle();
        }
    },

    // Add point to trail afterglow
    addTrailPoint(lat, lng) {
        this.trailPoints.push({
            lat, lng,
            alpha: 1,
            time: performance.now()
        });

        // Limit trail length
        if (this.trailPoints.length > this.maxTrailPoints) {
            this.trailPoints.shift();
        }

        // Update audio params
        this.audioParams.playerSpeed = Math.min(1, this.trailPoints.length / 20);
    },

    // Update trail fade
    updateTrail(deltaTime) {
        const fadeRate = 0.015 * (deltaTime / 16.67);

        for (let i = this.trailPoints.length - 1; i >= 0; i--) {
            this.trailPoints[i].alpha -= fadeRate;
            if (this.trailPoints[i].alpha <= 0) {
                this.trailPoints.splice(i, 1);
            }
        }
    },

    // Clear trail
    clearTrail() {
        this.trailPoints = [];
    },

    // Main render function
    render(ctx, width, height, deltaTime) {
        // Update systems
        this.updateParticles(deltaTime);
        this.updateTrail(deltaTime);
        this.markerPulse += 0.03 * (deltaTime / 16.67);

        // Update energy audio param
        const activeParticles = this.particles.filter(p => p.active).length;
        this.audioParams.energy = activeParticles / this.maxParticles;

        // Draw particles using sprites (no shadowBlur!)
        ctx.globalCompositeOperation = 'lighter';

        for (const particle of this.particles) {
            if (!particle.active) continue;

            const sprite = this.sprites[particle.color];
            if (!sprite) continue;

            const size = this.spriteSize * particle.size;
            ctx.globalAlpha = particle.alpha * 0.6;
            ctx.drawImage(
                sprite,
                particle.x - size / 2,
                particle.y - size / 2,
                size,
                size
            );
        }

        // Draw trail afterglow
        this.renderTrail(ctx);

        // Draw marker auras
        this.renderMarkerAuras(ctx);

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    },

    // Render player trail with afterglow
    renderTrail(ctx) {
        if (this.trailPoints.length < 2) return;

        const sprite = this.sprites.glowCyan;

        for (let i = 0; i < this.trailPoints.length; i++) {
            const point = this.trailPoints[i];
            const screen = GameState.map.project([point.lng, point.lat]);

            const size = this.spriteSize * 0.4 * point.alpha;
            ctx.globalAlpha = point.alpha * 0.4;
            ctx.drawImage(
                sprite,
                screen.x - size / 2,
                screen.y - size / 2,
                size,
                size
            );
        }
    },

    // Render pulsing auras around start/end markers
    renderMarkerAuras(ctx) {
        const pulse = 0.6 + 0.4 * Math.sin(this.markerPulse);
        const slowPulse = 0.7 + 0.3 * Math.sin(this.markerPulse * 0.5);

        // Start marker aura (green)
        if (GameState.startNode) {
            const pos = GameState.nodes.get(GameState.startNode);
            if (pos) {
                const screen = GameState.map.project([pos.lng, pos.lat]);
                const sprite = this.sprites.glowGreen;
                const size = this.spriteSize * 1.5 * pulse;

                ctx.globalAlpha = 0.3 * slowPulse;
                ctx.drawImage(sprite, screen.x - size / 2, screen.y - size / 2, size, size);

                // Show click radius around start marker when user hasn't started drawing yet
                if (GameController.phase === GamePhase.PLAYING &&
                    GameState.userPathNodes.length <= 1) {
                    this.renderStartClickRadius(ctx, screen, pos, slowPulse);
                }
            }
        }

        // End marker aura (pink)
        if (GameState.endNode) {
            const pos = GameState.nodes.get(GameState.endNode);
            if (pos) {
                const screen = GameState.map.project([pos.lng, pos.lat]);
                const sprite = this.sprites.glowPink;
                const size = this.spriteSize * 1.5 * pulse;

                ctx.globalAlpha = 0.35 * slowPulse;
                ctx.drawImage(sprite, screen.x - size / 2, screen.y - size / 2, size, size);
            }
        }
    },

    // Render click radius indicator around start marker
    renderStartClickRadius(ctx, screen, pos, slowPulse) {
        const time = performance.now() * 0.001;

        // Get the max click distance for current difficulty
        const maxDistance = getRouteReachKm();
        if (!Number.isFinite(maxDistance)) return;

        // Convert km to pixels - account for latitude distortion
        const latRadians = pos.lat * Math.PI / 180;
        const kmPerDegreeLng = 111 * Math.cos(latRadians);
        const offset = maxDistance / kmPerDegreeLng;
        const refScreen = GameState.map.project([pos.lng + offset, pos.lat]);
        const pixelRadius = Math.abs(refScreen.x - screen.x);

        const pulse = 0.6 + 0.4 * Math.sin(time * 2.5);

        ctx.save();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        // Soft radial gradient fill showing clickable area
        const gradient = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, pixelRadius);
        gradient.addColorStop(0, `rgba(60, 255, 80, ${0.02 * slowPulse})`);
        gradient.addColorStop(0.7, `rgba(50, 255, 70, ${0.05 * slowPulse})`);
        gradient.addColorStop(0.9, `rgba(40, 255, 60, ${0.1 * pulse})`);
        gradient.addColorStop(1, 'rgba(30, 255, 50, 0)');

        ctx.beginPath();
        ctx.arc(screen.x, screen.y, pixelRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();

        // Outer ring - animated dashed circle (more visible)
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, pixelRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(80, 255, 120, ${0.35 * slowPulse})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -time * 40; // Animated dash
        ctx.stroke();

        // Inner glow ring
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, pixelRadius * 0.92, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(100, 255, 140, ${0.15 * pulse})`;
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.restore();
    },

    // Start ambient loop
    start() {
        if (this.active) return;
        this.active = true;
        this.lastTime = performance.now();

        // Spawn initial particles
        for (let i = 0; i < this.maxParticles * 0.5; i++) {
            this.spawnParticle();
        }

        // GameController owns the only game animation loop, including legacy fallback.
        GameController.startLoop();
    },

    projectNodePath(nodePath, pathCoords = null) {
        if (pathCoords && pathCoords.length > 1) {
            return projectPathCoordsToScreen(pathCoords);
        }

        if (!nodePath || nodePath.length < 2) return [];
        return projectPathCoordsToScreen(buildNodePathCoords(nodePath));
    },

    projectEdgeHistory(exploredSegments = null, exploredEdges = null) {
        if (exploredSegments && exploredSegments.length > 0) {
            return projectEdgeSegmentsToScreen(exploredSegments);
        }

        return projectEdgeSegmentsToScreen(captureExploredSegments(exploredEdges));
    },

    renderRoundReviewBackdrop(ctx, highlightedPaths, overlayAlpha = 0.52) {
        const width = GameState.vizCanvas?.width || 0;
        const height = GameState.vizCanvas?.height || 0;
        if (width <= 0 || height <= 0) return;

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(6, 8, 16, ${overlayAlpha})`;
        ctx.fillRect(0, 0, width, height);

        ctx.globalCompositeOperation = 'destination-out';

        for (const points of highlightedPaths) {
            if (!points || points.length < 2) continue;

            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
            ctx.lineWidth = 92;
            drawSmoothPath(ctx, points);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.lineWidth = 58;
            drawSmoothPath(ctx, points);
            ctx.stroke();

            const focusAnchors = [points[0], points[Math.floor(points.length * 0.5)], points[points.length - 1]];
            for (const anchor of focusAnchors) {
                if (!anchor) continue;
                const gradient = ctx.createRadialGradient(anchor.x, anchor.y, 0, anchor.x, anchor.y, 82);
                gradient.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
                gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.18)');
                gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = gradient;
                ctx.beginPath();
                ctx.arc(anchor.x, anchor.y, 82, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();
    },

    renderResultsUserPath(ctx, points, intensity = 1) {
        if (points.length < 2) return;

        const time = performance.now() * 0.001;
        const white = CONFIG.color.getUserPathColor();
        const accent = { r: 255, g: 190, b: 122 };
        const shimmer = 0.72 + 0.28 * Math.sin(time * 4.2);
        const effectiveIntensity = Math.max(0, Math.min(1.25, intensity * shimmer));

        const buildClippedPath = () => {
            const maxSegmentLength = 3000;
            ctx.beginPath();
            let pathStarted = false;

            for (let i = 0; i < points.length - 1; i++) {
                const p1 = points[i];
                const p2 = points[i + 1];
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const segmentLength = Math.sqrt(dx * dx + dy * dy);

                if (segmentLength < maxSegmentLength) {
                    if (!pathStarted) {
                        ctx.moveTo(p1.x, p1.y);
                        pathStarted = true;
                    }
                    ctx.lineTo(p2.x, p2.y);
                } else {
                    pathStarted = false;
                }
            }
        };

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(0, 0, 0, ${0.52 + 0.2 * intensity})`;
        ctx.lineWidth = 18;
        buildClippedPath();
        ctx.stroke();

        ctx.strokeStyle = `rgba(18, 20, 32, ${0.75 + 0.1 * intensity})`;
        ctx.lineWidth = 12;
        buildClippedPath();
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';

        ctx.strokeStyle = `rgba(${white.r}, ${white.g}, ${white.b}, ${0.18 + 0.08 * effectiveIntensity})`;
        ctx.lineWidth = 30;
        buildClippedPath();
        ctx.stroke();

        ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.08 + 0.08 * effectiveIntensity})`;
        ctx.lineWidth = 18;
        buildClippedPath();
        ctx.stroke();

        ctx.strokeStyle = `rgba(${white.r}, ${white.g}, ${white.b}, ${0.9})`;
        ctx.lineWidth = 8;
        buildClippedPath();
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
        ctx.lineWidth = 4.5;
        buildClippedPath();
        ctx.stroke();

        ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.3 + 0.18 * effectiveIntensity})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([16, 20]);
        ctx.lineDashOffset = -time * 42;
        buildClippedPath();
        ctx.stroke();
        ctx.setLineDash([]);

        const packetConfigs = [
            { sprite: AmbientViz.sprites?.glowWhite, size: 28, alpha: 0.82, speed: 0.08, offset: 0.12 },
            { sprite: AmbientViz.sprites?.glowOrange, size: 24, alpha: 0.55, speed: 0.06, offset: 0.58 },
        ];

        ctx.globalCompositeOperation = 'lighter';
        for (const packet of packetConfigs) {
            if (!packet.sprite) continue;
            const point = getPointAlongPolyline(points, (time * packet.speed + packet.offset) % 1);
            if (!point) continue;

            const size = packet.size + shimmer * 6;
            ctx.globalAlpha = packet.alpha;
            ctx.drawImage(packet.sprite, point.x - size / 2, point.y - size / 2, size, size);
        }

        ctx.globalAlpha = 1;
        ctx.restore();
    },

    renderRoundReview(ctx, deltaTime) {
        const rounds = RoundHistory.getRounds();
        const round = rounds[rounds.length - 1];
        if (!round) return;

        // Both routes have already been revealed. Never hide and replay them
        // when switching to the recap renderer.
        const userReveal = 1;
        const optimalReveal = 1;

        const userPoints = this.projectNodePath(round.userPath, round.userPathCoords);
        const optimalPoints = this.projectNodePath(round.optimalPath, round.optimalPathCoords);

        // The cooling search supplies context; do not abruptly black it out.

        if (userPoints.length > 1) {
            PathfindrRouteCinema.route(ctx, userPoints, {r:255,g:184,b:105}, performance.now()*0.001);
        }

        if (optimalPoints.length > 1 && optimalReveal > 0) {
            if (!round.resultsOptimalSweep) {
                round.resultsOptimalSweep = ElectricitySystem.createSweep();
            }

            PathfindrRouteCinema.route(ctx, optimalPoints, CONFIG.color.getOptimalPathColor(), performance.now()*0.001, true);
        }
        PathfindrRouteCinema.tag(ctx,userPoints,'YOUR ROUTE','#ffb869',.35);
        PathfindrRouteCinema.tag(ctx,optimalPoints,'A* SHORTEST','#55dfe2',.7);
    },

    // Render persisted rounds with electricity effects
    renderRoundHistory(ctx, deltaTime, isVizActive = false, excludeRound = null) {
        const rounds = RoundHistory.getRounds();

        // During active visualization, dim previous rounds to 40% to not compete
        const vizDimFactor = window.innerWidth<=700 ? (isVizActive ? .25 : .4) : (isVizActive ? .6 : 1);

        for (const round of rounds) {
            if(round.roundNumber===excludeRound)continue;
            const screenEdges = this.projectEdgeHistory(round.exploredSegments, round.exploredEdges);

            // Render explored edges with electricity (dimmed during active viz)
            const isActive = round.state === 'rising' && !isVizActive;
            const effectiveIntensity = window.PathfindrMusicalRoutes?.historyIntensity(round.intensity,vizDimFactor,PathfindrAudio.state,rounds.length,isVizActive) ?? round.intensity*vizDimFactor;
            ElectricitySystem.renderElectrifiedEdges(ctx, screenEdges, round.color, effectiveIntensity, isActive);
            window.PathfindrMusicalRoutes?.network(ctx,round.musicalTree,GameState.map,()=>true,round.hotColor||round.color,isVizActive?.4:.9,Math.max(24,144/rounds.length));

            // User casing first; algorithm dashes remain visible on shared streets.
            const savedUserPoints=this.projectNodePath(round.userPath,round.userPathCoords);
            ctx.save();ctx.globalAlpha=effectiveIntensity;
            PathfindrRouteCinema.route(ctx,savedUserPoints,{r:255,g:184,b:105},performance.now()*.001,false,true);ctx.restore();
            // Render optimal path with distinct optimal color (dimmed during active viz)
            if (round.optimalPath.length > 1 || round.optimalPathCoords?.length > 1) {
                const optimalPoints = this.projectNodePath(round.optimalPath, round.optimalPathCoords);
                if (optimalPoints.length > 1) {
                    // Use round-specific hot color for optimal path
                    const pathColor = round.hotColor || round.color;
                    // Initialize sweep for this path if not exists
                    if (!round.optimalSweep) {
                        round.optimalSweep = ElectricitySystem.createSweep();
                    }
                    ctx.save();ctx.globalAlpha=effectiveIntensity;
                    PathfindrRouteCinema.route(ctx,optimalPoints,{r:85,g:223,b:226},performance.now()*.001,true,true);
                    PathfindrRouteCinema.tag(ctx,optimalPoints,`R${round.roundNumber} · A*`,'#55dfe2',.7);ctx.restore();
                }
            }

            // Render user path with distinct electricity (dimmed during active viz)
            if (round.userPath.length > 1 || round.userPathCoords?.length > 1) {
                const userPoints = this.projectNodePath(round.userPath, round.userPathCoords);
                if (userPoints.length > 1) {
                    // Use stored userPathColor from round theme
                    ctx.save();ctx.globalAlpha=effectiveIntensity;
                    PathfindrRouteCinema.tag(ctx,userPoints,`R${round.roundNumber} · YOU`,'#ffb869',.35);ctx.restore();
                }
            }
        }
    },

    // Render path history for Explorer/Visualizer modes (uses same structure as RoundHistory)
    // OPTIMIZED: Uses cached screen coordinates and simplified idle rendering
    renderPathHistory(ctx, deltaTime, paths, isVizActive = false) {
        // During active visualization, dim previous paths to 40%
        const vizDimFactor = isVizActive ? 0.6 : 1.0;  // BUMPED from 0.4 for better visibility

        // Get the correct history object based on game mode for living network effects
        const historyObj = GameState.gameMode === 'explorer' ? ExplorerHistory : VisualizerHistory;

        // Get breathing multiplier for living network effect
        const breathe = historyObj.getBreathingMultiplier();

        // Check if map moved (invalidates all caches) - include pitch/bearing for 3D
        const mapCenter = GameState.map.getCenter();
        const mapZoom = GameState.map.getZoom();
        const mapPitch = GameState.map.getPitch ? GameState.map.getPitch() : 0;
        const mapBearing = GameState.map.getBearing ? GameState.map.getBearing() : 0;

        // Tight viewport clipping for 3D pitch - prevents horizon artifacts
        const canvas = GameState.vizCanvas || GameState.drawCanvas;
        const vw = canvas ? canvas.width : window.innerWidth;
        const vh = canvas ? canvas.height : window.innerHeight;
        const mapState = `${mapCenter.lat.toFixed(6)},${mapCenter.lng.toFixed(6)},${mapZoom},${mapPitch.toFixed(1)},${mapBearing.toFixed(1)},${vw},${vh}`;
        const padding = 100;  // Tight clipping
        const minX = -padding, maxX = vw + padding, minY = -padding, maxY = vh + padding;

        const isInBounds = (p) => {
            if (!isFinite(p.x) || !isFinite(p.y)) return false;
            return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
        };

        for (const path of paths) {
            // OPTIMIZATION: Use cached screen coordinates if map hasn't moved
            if (!path.cacheValid || path.lastMapState !== mapState) {
                // Rebuild cache
                path.screenEdgesCache = projectEdgeSegmentsToScreen(path.exploredSegments, { padding }).filter((edge) =>
                    isInBounds(edge.from) || isInBounds(edge.to)
                );

                // Cache optimal path points (only filter NaN/Infinity - keep all finite points)
                path.optimalPointsCache = this.projectNodePath(path.optimalPath, path.optimalPathCoords);

                // Cache user path points (Explorer mode) - only filter NaN/Infinity
                path.userPointsCache = this.projectNodePath(path.userPath, path.userPathCoords);

                path.lastMapState = mapState;
                path.cacheValid = true;
            }

            const screenEdges = path.screenEdgesCache || [];
            const isActive = path.state === 'rising' && !isVizActive;

            // LIVING NETWORK: Apply breathing + ripple boost for idle paths
            let effectiveIntensity = window.PathfindrMusicalRoutes?.historyIntensity(path.intensity,vizDimFactor,PathfindrAudio.state,paths.length,isVizActive) ?? path.intensity*vizDimFactor;
            if (path.state === 'idle' && !isVizActive) {
                // Breathing effect makes all idle paths pulse together
                effectiveIntensity *= breathe;
                // Ripple boost adds temporary brightness during waves
                effectiveIntensity += path.rippleIntensity;
                effectiveIntensity = Math.min(effectiveIntensity, 1.2);  // Cap to prevent blowout
            }

            // Render explored edges with living network effect
            if (path.state === 'idle' && !isActive) {
                this.renderLivingEdges(ctx, screenEdges, path.color, effectiveIntensity, breathe);
            } else {
                ElectricitySystem.renderElectrifiedEdges(ctx, screenEdges, path.color, effectiveIntensity, isActive);
            }

            // Render optimal path as POWER SOURCE (always animated, never static)
            const optimalPoints = path.optimalPointsCache;
            const optimalColor = path.hotColor || path.color;
            if (optimalPoints && optimalPoints.length > 1) {
                if (!path.optimalSweep) {
                    path.optimalSweep = ElectricitySystem.createSweep();
                }
                // LIVING NETWORK: Optimal path is always animated as power source
                if (path.state === 'idle') {
                    this.renderPowerSourcePath(ctx, optimalPoints, optimalColor, effectiveIntensity, path.optimalSweep, breathe);
                } else {
                    this.renderOptimalPathWithElectricity(ctx, optimalPoints, optimalColor, effectiveIntensity, path.optimalSweep);
                }
                window.PathfindrMusicalRoutes?.draw(ctx,optimalPoints,optimalColor,'history-optimal:'+paths.indexOf(path),false,2);
            }

            // Render user path (if exists - Explorer mode)
            const userPoints = path.userPointsCache;
            if (userPoints && userPoints.length > 1) {
                ElectricitySystem.renderUserPathElectricity(ctx, userPoints, effectiveIntensity, path.midColor);
                window.PathfindrMusicalRoutes?.draw(ctx,userPoints,path.midColor||path.color,'history-user:'+paths.indexOf(path),false,2);
            }
        }

        // Render sparks from living network
        this.renderSparks(ctx, historyObj.sparks);
    },

    // OPTIMIZATION: Simplified edge rendering for idle paths (no wobble, fewer layers)
    renderSimplifiedEdges(ctx, edges, color, intensity) {
        if (edges.length === 0) return;

        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Helper to check if edge is valid (not crossing horizon)
        const maxSegmentLength = 3000;
        const isValidEdge = (edge) => {
            if (!isFinite(edge.from.x) || !isFinite(edge.from.y) ||
                !isFinite(edge.to.x) || !isFinite(edge.to.y)) return false;
            const dx = edge.to.x - edge.from.x;
            const dy = edge.to.y - edge.from.y;
            return (dx * dx + dy * dy) < maxSegmentLength * maxSegmentLength;
        };

        // Just 2 layers instead of 4-5
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.15 * intensity})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            ctx.moveTo(edge.from.x, edge.from.y);
            ctx.lineTo(edge.to.x, edge.to.y);
        }
        ctx.stroke();

        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.4 * intensity})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            ctx.moveTo(edge.from.x, edge.from.y);
            ctx.lineTo(edge.to.x, edge.to.y);
        }
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';
    },

    // OPTIMIZATION: Simplified path rendering for idle paths (2 layers instead of 5)
    renderSimplifiedPath(ctx, points, color, intensity) {
        if (points.length < 2) return;

        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Build path with segment-level clipping (skip horizon-crossing segments)
        const maxSegmentLength = 3000;
        const buildClippedPath = () => {
            ctx.beginPath();
            let pathStarted = false;
            for (let i = 0; i < points.length - 1; i++) {
                const p1 = points[i];
                const p2 = points[i + 1];
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const segmentLength = Math.sqrt(dx * dx + dy * dy);

                if (segmentLength < maxSegmentLength) {
                    if (!pathStarted) {
                        ctx.moveTo(p1.x, p1.y);
                        pathStarted = true;
                    }
                    ctx.lineTo(p2.x, p2.y);
                } else {
                    pathStarted = false;
                }
            }
        };

        // Outer glow only
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.2 * intensity})`;
        ctx.lineWidth = 8;
        buildClippedPath();
        ctx.stroke();

        // Core
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.6 * intensity})`;
        ctx.lineWidth = 2;
        buildClippedPath();
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';
    },

    // Render optimal path with flowing electricity - PROMINENT and eye-catching
    renderOptimalPathWithElectricity(ctx, points, color, intensity, sweep) {
        if (points.length < 2) return;

        const flicker = ElectricitySystem.getFlicker();
        const effectiveIntensity = intensity * flicker;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Build path with segment-level clipping (skip horizon-crossing segments)
        const maxSegmentLength = 3000; // Skip segments longer than this (horizon artifacts)
        ctx.beginPath();
        let pathStarted = false;
        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const segmentLength = Math.sqrt(dx * dx + dy * dy);

            if (segmentLength < maxSegmentLength) {
                if (!pathStarted) {
                    ctx.moveTo(p1.x, p1.y);
                    pathStarted = true;
                }
                ctx.lineTo(p2.x, p2.y);
            } else {
                // Break in path - next valid segment starts fresh
                pathStarted = false;
            }
        }

        // Dark outline pass for contrast against busy backgrounds
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(10, 10, 18, ${0.25 + 0.35 * effectiveIntensity})`;
        ctx.lineWidth = 12;
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';

        // ENHANCED: Wide atmospheric bloom - makes path GLOW prominently
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.2 * effectiveIntensity})`;
        ctx.lineWidth = 36;
        ctx.stroke();

        // ENHANCED: Outer glow - brighter and wider
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.3 * effectiveIntensity})`;
        ctx.lineWidth = 22;
        ctx.stroke();

        // ENHANCED: Mid glow - stronger presence
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.6 * effectiveIntensity})`;
        ctx.lineWidth = 12;
        ctx.stroke();

        // ENHANCED: Core - bright and solid
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.95 * effectiveIntensity})`;
        ctx.lineWidth = 6;
        ctx.stroke();

        // ENHANCED: Hot center highlight - white-hot core
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * effectiveIntensity})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        // ASMR: Single elegant sweep instead of chaotic pulses
        ElectricitySystem.renderSweep(ctx, points, color, intensity, sweep);

        ctx.globalCompositeOperation = 'source-over';
    },

    // LIVING NETWORK: Render explored edges with breathing effect
    renderLivingEdges(ctx, edges, color, intensity, breathe) {
        if (edges.length === 0) return;

        const time = performance.now() * 0.001;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Helper to check if edge is valid (not crossing horizon)
        const maxSegmentLength = 3000;
        const isValidEdge = (edge) => {
            if (!isFinite(edge.from.x) || !isFinite(edge.from.y) ||
                !isFinite(edge.to.x) || !isFinite(edge.to.y)) return false;
            const dx = edge.to.x - edge.from.x;
            const dy = edge.to.y - edge.from.y;
            return (dx * dx + dy * dy) < maxSegmentLength * maxSegmentLength;
        };

        // Enhanced flicker with multiple wave frequencies for organic feel
        const flicker = 0.85 + breathe * 0.15;
        const neuralPulse = 0.9 + Math.sin(time * 1.5) * 0.1 + Math.sin(time * 3.7) * 0.05;
        const combinedPulse = flicker * neuralPulse;

        // Wide atmospheric bloom - MUCH brighter
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.15 * intensity * combinedPulse})`;
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            ctx.moveTo(edge.from.x, edge.from.y);
            ctx.lineTo(edge.to.x, edge.to.y);
        }
        ctx.stroke();

        // Mid glow layer - brighter and pulses
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.35 * intensity * combinedPulse})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            ctx.moveTo(edge.from.x, edge.from.y);
            ctx.lineTo(edge.to.x, edge.to.y);
        }
        ctx.stroke();

        // Core - bright and stable
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.7 * intensity})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            ctx.moveTo(edge.from.x, edge.from.y);
            ctx.lineTo(edge.to.x, edge.to.y);
        }
        ctx.stroke();

        // Neural pulse highlights - random edges light up brighter
        if (GameState.gameMode === 'visualizer' && edges.length > 5) {
            const pulsePhase = (time * 2) % 1;
            const highlightCount = Math.min(15, Math.floor(edges.length * 0.08));
            ctx.strokeStyle = `rgba(${Math.min(255, color.r + 50)}, ${Math.min(255, color.g + 50)}, ${Math.min(255, color.b + 50)}, ${0.6 * intensity * (0.5 + pulsePhase * 0.5)})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            for (let i = 0; i < highlightCount; i++) {
                const idx = Math.floor((pulsePhase * edges.length + i * (edges.length / highlightCount))) % edges.length;
                const edge = edges[idx];
                if (edge && isValidEdge(edge)) {
                    ctx.moveTo(edge.from.x, edge.from.y);
                    ctx.lineTo(edge.to.x, edge.to.y);
                }
            }
            ctx.stroke();
        }

        ctx.globalCompositeOperation = 'source-over';
    },

    // LIVING NETWORK: Render optimal path as continuous power source - PROMINENT
    renderPowerSourcePath(ctx, points, color, intensity, sweep, breathe) {
        if (points.length < 2) return;

        const cfg = CONFIG.livingNetwork;
        const powerGlow = cfg.powerGlowIntensity;
        const flicker = 0.92 + breathe * 0.08;
        const effectiveIntensity = intensity * powerGlow * flicker;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Build path with segment-level clipping (skip horizon-crossing segments)
        const maxSegmentLength = 3000;
        ctx.beginPath();
        let pathStarted = false;
        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const segmentLength = Math.sqrt(dx * dx + dy * dy);

            if (segmentLength < maxSegmentLength) {
                if (!pathStarted) {
                    ctx.moveTo(p1.x, p1.y);
                    pathStarted = true;
                }
                ctx.lineTo(p2.x, p2.y);
            } else {
                pathStarted = false;
            }
        }

        // Dark outline for contrast
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(10, 10, 18, ${0.22 + 0.3 * effectiveIntensity})`;
        ctx.lineWidth = 10;
        ctx.stroke();

        ctx.globalCompositeOperation = 'lighter';

        // ENHANCED: Wide atmospheric bloom - the "power" aura
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.16 * effectiveIntensity})`;
        ctx.lineWidth = 32;
        ctx.stroke();

        // ENHANCED: Outer glow - visible presence
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.26 * effectiveIntensity})`;
        ctx.lineWidth = 20;
        ctx.stroke();

        // ENHANCED: Mid glow - stronger
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.55 * effectiveIntensity})`;
        ctx.lineWidth = 11;
        ctx.stroke();

        // ENHANCED: Core line - bright and solid
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.95 * effectiveIntensity})`;
        ctx.lineWidth = 5;
        ctx.stroke();

        // ENHANCED: Hot center - white-hot core
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * effectiveIntensity})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        // ASMR: Render elegant sweep instead of chaotic pulses
        ElectricitySystem.renderSweep(ctx, points, color, effectiveIntensity, sweep);

        ctx.globalCompositeOperation = 'source-over';
    },

    // Render power pulses along the optimal path
    renderPowerPulses(ctx, points, color, intensity, pulses) {
        if (points.length < 2 || !pulses) return;

        // Calculate total path length and segment lengths
        const segmentLengths = [];
        let totalLength = 0;
        for (let i = 0; i < points.length - 1; i++) {
            const dx = points[i + 1].x - points[i].x;
            const dy = points[i + 1].y - points[i].y;
            const len = Math.sqrt(dx * dx + dy * dy);
            segmentLengths.push(len);
            totalLength += len;
        }

        ctx.globalCompositeOperation = 'lighter';

        for (const pulse of pulses) {
            // Find position along path
            const targetDist = pulse.progress * totalLength;
            let accum = 0;
            let px = points[0].x;
            let py = points[0].y;

            for (let i = 0; i < segmentLengths.length; i++) {
                if (accum + segmentLengths[i] >= targetDist) {
                    const t = (targetDist - accum) / segmentLengths[i];
                    px = points[i].x + (points[i + 1].x - points[i].x) * t;
                    py = points[i].y + (points[i + 1].y - points[i].y) * t;
                    break;
                }
                accum += segmentLengths[i];
            }

            // Draw pulse as bright dot with glow
            const pulseSize = 6 * pulse.size;
            const pulseIntensity = intensity * pulse.brightness;

            // Outer glow
            const gradient = ctx.createRadialGradient(px, py, 0, px, py, pulseSize * 2);
            gradient.addColorStop(0, `rgba(255, 255, 255, ${0.8 * pulseIntensity})`);
            gradient.addColorStop(0.3, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.6 * pulseIntensity})`);
            gradient.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(px, py, pulseSize * 2, 0, Math.PI * 2);
            ctx.fill();
        }
    },

    // Render sparks from the living network
    renderSparks(ctx, sparks) {
        if (!sparks || sparks.length === 0) return;

        ctx.globalCompositeOperation = 'lighter';

        for (const spark of sparks) {
            const edge = spark.edge;
            if (!edge) continue;

            // Calculate spark position along edge
            const t = Math.min(1, spark.progress);
            const px = edge.from.x + (edge.to.x - edge.from.x) * t;
            const py = edge.from.y + (edge.to.y - edge.from.y) * t;

            const alpha = spark.life * spark.brightness;
            const size = 4 * spark.life;

            // Spark glow
            const gradient = ctx.createRadialGradient(px, py, 0, px, py, size * 3);
            gradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 * alpha})`);
            gradient.addColorStop(0.3, `rgba(${spark.color.r}, ${spark.color.g}, ${spark.color.b}, ${0.7 * alpha})`);
            gradient.addColorStop(1, `rgba(${spark.color.r}, ${spark.color.g}, ${spark.color.b}, 0)`);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(px, py, size * 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalCompositeOperation = 'source-over';
    },

    // Calculate how close the user is to the end marker
    updateProximityToEnd() {
        if (!GameState.endNode || GameState.userPathNodes.length < 2) {
            this.audioParams.proximityToEnd = 0;
            return;
        }

        const endPos = GameState.nodes.get(GameState.endNode);
        const lastNodeId = GameState.userPathNodes[GameState.userPathNodes.length - 1];
        const lastPos = GameState.nodes.get(lastNodeId);

        if (!endPos || !lastPos) {
            this.audioParams.proximityToEnd = 0;
            return;
        }

        // Calculate distance in km
        const dist = haversineDistance(lastPos.lat, lastPos.lng, endPos.lat, endPos.lng);

        // Map distance to 0-1 (1 = very close, 0 = far)
        // Within 100m is "close"
        this.audioParams.proximityToEnd = Math.max(0, 1 - (dist / 0.3));
    },

    // Stop ambient loop
    stop() {
        this.active = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    },

    // Reset for new round
    reset() {
        this.clearTrail();
        this.initParticlePool();
        this.markerPulse = 0;
    }
};

// =============================================================================
// ROUND HISTORY - Persistent Visualization Data
// =============================================================================

const RoundHistory = {
    rounds: [],  // Array of completed round data

    // Add completed round to history
    addRound(roundNumber, exploredEdges, optimalPath, userPath) {
        const theme = CONFIG.color.getTheme(roundNumber);
        const snapshot = createHistoryVisualSnapshot(exploredEdges, optimalPath, userPath);
        const exploredKeys=new Set(exploredEdges),tree=GameState.vizState.musicalTree;
        const musicalTree=tree?{max:tree.max,segments:tree.segments.filter(e=>exploredKeys.has(getCanonicalEdgeKey(e.from,e.to)))}:null;

        this.rounds.push({
            roundNumber,
            musicalTree,
            ...snapshot,
            color: theme.base,                // Base color (for heatmap/exploration)
            hotColor: theme.hot,              // Hot shade (optimal path - brightest)
            midColor: theme.mid,              // Mid shade (user path)
            coolColor: theme.cool,            // Cool shade (ambient history falloff)
            state: 'idle',                    // Carry settled energy into history
            intensity: CONFIG.electricity.idleIntensity,
            surgeStartTime: performance.now(),
        });
    },

    // Update all round states
    update(deltaTime) {
        const now = performance.now();
        const startIntensity = 0.15;  // Match addRound starting intensity

        for (const round of this.rounds) {
            if (round.state === 'rising') {
                // Fade UP from startIntensity to 1.0 over 1000ms
                const elapsed = now - round.surgeStartTime;
                const riseProgress = Math.min(1, elapsed / 1000);
                // Ease-out curve for smooth rise
                const easeOut = 1 - Math.pow(1 - riseProgress, 2);
                round.intensity = startIntensity + (1.0 - startIntensity) * easeOut;

                if (riseProgress >= 1) {
                    round.state = 'settling';
                    round.settleStartTime = now;
                    round.intensity = 1.0;
                }
            } else if (round.state === 'settling') {
                const elapsed = now - round.settleStartTime;
                const settleProgress = Math.min(1, elapsed / 1000);  // 1s settle
                round.intensity = 1.0 - (settleProgress * (1 - CONFIG.electricity.idleIntensity));

                if (settleProgress >= 1) {
                    round.state = 'idle';
                    round.intensity = CONFIG.electricity.idleIntensity;
                }
            }
        }
    },

    // Clear all history (for new game)
    clear() {
        this.rounds = [];
    },

    // Get all rounds for rendering
    getRounds() {
        return this.rounds;
    }
};

// =============================================================================
// EXPLORER HISTORY - Persistent Path Visualization for Explorer Mode
// =============================================================================

const ExplorerHistory = {
    paths: [],      // Array of completed path data
    pathIndex: 0,   // For cycling through colors

    // Living Network state (shared with Visualizer for consistent effects)
    breatheTime: 0,
    ripples: [],
    lastRipple: 0,
    sparks: [],

    // Add completed path to history
    addPath(exploredEdges, optimalPath, userPath = []) {
        const theme = CONFIG.color.getThemeByIndex(this.pathIndex);
        this.pathIndex++;

        // OPTIMIZATION: Only store a SAMPLE of explored edges (every 3rd edge)
        const sampledEdges = exploredEdges.filter((_, i) => i % 3 === 0);
        const snapshot = createHistoryVisualSnapshot(sampledEdges, optimalPath, userPath);

        this.paths.push({
            ...snapshot,
            color: theme.base,            // Base color (for heatmap/exploration)
            hotColor: theme.hot,          // Hot shade (optimal path - brightest)
            midColor: theme.mid,          // Mid shade (user path)
            coolColor: theme.cool,        // Cool shade (ambient history falloff)
            state: 'rising',              // 'rising' | 'settling' | 'idle'
            intensity: 0.15,              // Start dim, fade UP to avoid brightness pop
            surgeStartTime: performance.now(),
            optimalSweep: null,           // ASMR: Elegant sweep (lazy init on first render)
            rippleIntensity: 0,
            // OPTIMIZATION: Cache screen coordinates
            screenEdgesCache: null,
            optimalPointsCache: null,
            userPointsCache: null,
            cacheValid: false,
        });
    },

    // Update all path states (same state machine as RoundHistory)
    update(deltaTime) {
        const now = performance.now();
        const dt = deltaTime * 0.001;
        const startIntensity = 0.15;  // Match addPath starting intensity

        // Update global breathing
        this.breatheTime += dt * CONFIG.livingNetwork.breatheSpeed * Math.PI * 2;

        // Spawn ripples periodically
        if (this.paths.length > 0 && now - this.lastRipple > CONFIG.livingNetwork.rippleInterval) {
            this.spawnRipple();
            this.lastRipple = now;
        }

        // Update ripples
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            const ripple = this.ripples[i];
            ripple.progress += CONFIG.livingNetwork.rippleSpeed * dt;
            ripple.age = now - ripple.startTime;
            if (ripple.age > CONFIG.livingNetwork.rippleDuration) {
                this.ripples.splice(i, 1);
            }
        }

        // Update sparks
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const spark = this.sparks[i];
            spark.life -= dt * 2;
            spark.progress += spark.speed * dt;
            if (spark.life <= 0) {
                this.sparks.splice(i, 1);
            }
        }

        for (const path of this.paths) {
            if (path.state === 'rising') {
                // Fade UP from startIntensity to 1.0 over 1000ms
                const elapsed = now - path.surgeStartTime;
                const riseProgress = Math.min(1, elapsed / 1000);
                // Ease-out curve for smooth rise
                const easeOut = 1 - Math.pow(1 - riseProgress, 2);
                path.intensity = startIntensity + (1.0 - startIntensity) * easeOut;

                if (riseProgress >= 1) {
                    path.state = 'settling';
                    path.settleStartTime = now;
                    path.intensity = 1.0;
                }
            } else if (path.state === 'settling') {
                const elapsed = now - path.settleStartTime;
                const settleProgress = Math.min(1, elapsed / 1000);
                path.intensity = 1.0 - (settleProgress * (1 - CONFIG.electricity.idleIntensity));

                if (settleProgress >= 1) {
                    path.state = 'idle';
                    path.intensity = CONFIG.electricity.idleIntensity;
                }
            }

            // Spawn occasional sparks (ASMR: less frequent for calmer feel)
            if (path.state === 'idle' && Math.random() < CONFIG.livingNetwork.sparkChance * 0.3 && this.sparks.length < 10) {
                this.spawnSpark(path);
            }

            // Calculate ripple boost
            path.rippleIntensity = 0;
            for (const ripple of this.ripples) {
                const rippleStrength = 1 - (ripple.age / CONFIG.livingNetwork.rippleDuration);
                const wave = Math.sin(ripple.progress * Math.PI * 2) * 0.5 + 0.5;
                path.rippleIntensity += rippleStrength * wave * 0.4;
            }
        }
    },

    spawnRipple() {
        if (this.paths.length === 0) return;
        const pathIndex = Math.floor(Math.random() * this.paths.length);
        this.ripples.push({
            sourcePathIndex: pathIndex,
            progress: 0,
            startTime: performance.now(),
            age: 0,
        });
    },

    spawnSpark(path) {
        if (!path.screenEdgesCache || path.screenEdgesCache.length === 0) return;
        const edgeIndex = Math.floor(Math.random() * path.screenEdgesCache.length);
        const edge = path.screenEdgesCache[edgeIndex];
        this.sparks.push({
            edge: edge,
            color: path.color,
            progress: 0,
            speed: 2 + Math.random() * 2,
            life: 1.0,
            brightness: 0.8 + Math.random() * 0.4,
        });
    },

    getBreathingMultiplier() {
        const cfg = CONFIG.livingNetwork;
        const breathe = (Math.sin(this.breatheTime) + 1) * 0.5;
        return cfg.breatheMin + breathe * (cfg.breatheMax - cfg.breatheMin);
    },

    // Clear all history
    clear() {
        this.paths = [];
        this.pathIndex = 0;
        this.ripples = [];
        this.sparks = [];
        this.lastRipple = 0;
    },

    // Get all paths for rendering
    getPaths() {
        return this.paths;
    },

    // Check if there are paths to render
    hasHistory() {
        return this.paths.length > 0;
    }
};

// =============================================================================
// VISUALIZER HISTORY - Persistent Path Visualization for Visualizer Mode
// =============================================================================

const VisualizerHistory = {
    paths: [],
    pathIndex: 0,
    version: 0,        // Incremented whenever paths change (for renderer cache invalidation)
    lastMapState: null,  // Track map position for cache invalidation

    // Living Network state
    breatheTime: 0,      // Global breathing phase
    ripples: [],         // Active ripple waves
    lastRipple: 0,       // Timestamp of last ripple spawn
    sparks: [],          // Active sparks from optimal paths

    addPath(exploredEdges, optimalPath) {
        const theme = CONFIG.color.getThemeByIndex(this.pathIndex);
        this.pathIndex++;

        // Store more edges for better visual coverage (every 2nd edge)
        // Visualizer mode benefits from denser networks for the neural effect
        const sampledEdges = exploredEdges.filter((_, i) => i % 2 === 0);
        const snapshot = createHistoryVisualSnapshot(sampledEdges, optimalPath);

        this.paths.push({
            ...snapshot,
            color: theme.base,            // Base color (for heatmap/exploration)
            hotColor: theme.hot,          // Hot shade (optimal path - brightest)
            coolColor: theme.cool,        // Cool shade (ambient history falloff)
            state: 'rising',              // 'rising' | 'settling' | 'idle'
            intensity: 0.15,              // Start dim, fade UP to avoid brightness pop
            surgeStartTime: performance.now(),
            optimalSweep: null,           // ASMR: Elegant sweep (lazy init on first render)
            rippleIntensity: 0,           // Current ripple boost for this path
            // OPTIMIZATION: Cache screen coordinates (invalidated on map move)
            screenEdgesCache: null,
            optimalPointsCache: null,
            cacheValid: false,
        });
        this.version++;
    },

    update(deltaTime) {
        const now = performance.now();
        const dt = deltaTime * 0.001;  // Convert to seconds
        const startIntensity = 0.15;  // Match addPath starting intensity

        // Update global breathing
        this.breatheTime += dt * CONFIG.livingNetwork.breatheSpeed * Math.PI * 2;

        // Spawn ripples periodically when we have paths
        if (this.paths.length > 0 && now - this.lastRipple > CONFIG.livingNetwork.rippleInterval) {
            this.spawnRipple();
            this.lastRipple = now;
        }

        // Update ripples
        for (let i = this.ripples.length - 1; i >= 0; i--) {
            const ripple = this.ripples[i];
            ripple.progress += CONFIG.livingNetwork.rippleSpeed * dt;
            ripple.age = now - ripple.startTime;

            // Remove expired ripples
            if (ripple.age > CONFIG.livingNetwork.rippleDuration) {
                this.ripples.splice(i, 1);
            }
        }

        // Update sparks
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const spark = this.sparks[i];
            spark.life -= dt * 2;
            spark.progress += spark.speed * dt;
            if (spark.life <= 0) {
                this.sparks.splice(i, 1);
            }
        }

        // Update path states and power pulses
        for (const path of this.paths) {
            if (path.state === 'rising') {
                // Fade UP from startIntensity to 1.0 over 1000ms
                const elapsed = now - path.surgeStartTime;
                const riseProgress = Math.min(1, elapsed / 1000);
                // Ease-out curve for smooth rise
                const easeOut = 1 - Math.pow(1 - riseProgress, 2);
                path.intensity = startIntensity + (1.0 - startIntensity) * easeOut;

                if (riseProgress >= 1) {
                    path.state = 'settling';
                    path.settleStartTime = now;
                    path.intensity = 1.0;
                }
            } else if (path.state === 'settling') {
                const elapsed = now - path.settleStartTime;
                const settleProgress = Math.min(1, elapsed / 1000);
                // Use higher idle intensity for Visualizer mode for better persistence
                const targetIdle = CONFIG.electricity.visualizerIdleIntensity || CONFIG.electricity.idleIntensity;
                path.intensity = 1.0 - (settleProgress * (1 - targetIdle));

                if (settleProgress >= 1) {
                    path.state = 'idle';
                    path.intensity = targetIdle;
                }
            }

            // Spawn occasional sparks - increased for more visual interest
            if (path.state === 'idle' && Math.random() < CONFIG.livingNetwork.sparkChance * 0.5 && this.sparks.length < 15) {
                this.spawnSpark(path);
            }

            // Calculate ripple boost for this path
            path.rippleIntensity = 0;
            for (const ripple of this.ripples) {
                // Simple radial ripple effect - all paths get boosted by active ripples
                const rippleStrength = 1 - (ripple.age / CONFIG.livingNetwork.rippleDuration);
                const wave = Math.sin(ripple.progress * Math.PI * 2) * 0.5 + 0.5;
                path.rippleIntensity += rippleStrength * wave * 0.4;
            }
        }
    },

    // Spawn a ripple wave from a random optimal path
    spawnRipple() {
        if (this.paths.length === 0) return;

        // Pick a random path to ripple from
        const pathIndex = Math.floor(Math.random() * this.paths.length);

        this.ripples.push({
            sourcePathIndex: pathIndex,
            progress: 0,
            startTime: performance.now(),
            age: 0,
        });
    },

    // Spawn a spark that travels along an explored edge
    spawnSpark(path) {
        if (!path.screenEdgesCache || path.screenEdgesCache.length === 0) return;

        // Pick random edge from explored edges
        const edgeIndex = Math.floor(Math.random() * path.screenEdgesCache.length);
        const edge = path.screenEdgesCache[edgeIndex];

        this.sparks.push({
            edge: edge,
            color: path.color,
            progress: 0,
            speed: 2 + Math.random() * 2,
            life: 1.0,
            brightness: 0.8 + Math.random() * 0.4,
        });
    },

    // Get the current breathing multiplier (0.5 - 1.0)
    getBreathingMultiplier() {
        const cfg = CONFIG.livingNetwork;
        const breathe = (Math.sin(this.breatheTime) + 1) * 0.5;  // 0-1
        return cfg.breatheMin + breathe * (cfg.breatheMax - cfg.breatheMin);
    },

    clear() {
        this.paths = [];
        this.pathIndex = 0;
        this.version++;
        this.ripples = [];
        this.sparks = [];
        this.lastRipple = 0;
        if (typeof VisualizerVibeRenderer !== 'undefined') {
            VisualizerVibeRenderer.reset();
        }
    },

    getPaths() {
        return this.paths;
    },

    hasHistory() {
        return this.paths.length > 0;
    }
};

// =============================================================================
// VISUALIZER VIBE RENDERER - Cached, persistent, high-performance history layer
// =============================================================================

const VisualizerVibeRenderer = {
    coreCanvas: null,
    coreCtx: null,
    glowCanvas: null,
    glowCtx: null,
    width: 0,
    height: 0,
    lastMapSnapshot: null,
    lastHistoryVersion: -1,
    renderedPathCount: 0,
    lastFrameTime: 0,
    frameTimeEMA: 16,
    lastRebuildTime: 0,
    rebuildIntervalMs: 55,
    drawOffsetX: 0,
    drawOffsetY: 0,
    pendingRebuild: false,
    maxEdgesPerPath: 12000,

    invalidateProjectionState() {
        this.lastMapSnapshot = null;
        this.drawOffsetX = 0;
        this.drawOffsetY = 0;
        this.pendingRebuild = false;
    },

    reset() {
        this.historyBlend = null;
        this.lastMapSnapshot = null;
        this.lastHistoryVersion = -1;
        this.renderedPathCount = 0;
        this.frameTimeEMA = 16;
        this.lastRebuildTime = 0;
        this.drawOffsetX = 0;
        this.drawOffsetY = 0;
        this.pendingRebuild = false;
        this.lastFrameTime = 0;
        this.clearCanvases();
    },

    clearCanvases() {
        if (this.coreCtx && this.width > 0 && this.height > 0) {
            this.coreCtx.clearRect(0, 0, this.width, this.height);
        }
        if (this.glowCtx && this.width > 0 && this.height > 0) {
            this.glowCtx.clearRect(0, 0, this.width, this.height);
        }
    },

    ensureBuffers(width, height) {
        if (!this.coreCanvas) {
            this.coreCanvas = document.createElement('canvas');
            this.coreCtx = this.coreCanvas.getContext('2d');
        }
        if (!this.glowCanvas) {
            this.glowCanvas = document.createElement('canvas');
            this.glowCtx = this.glowCanvas.getContext('2d');
        }
        if (this.width !== width || this.height !== height) {
            this.width = width;
            this.height = height;
            this.coreCanvas.width = width;
            this.coreCanvas.height = height;
            this.glowCanvas.width = width;
            this.glowCanvas.height = height;
            this.reset();
        }
    },

    noteFrame() {
        const now = performance.now();
        if (this.lastFrameTime > 0) {
            const dt = now - this.lastFrameTime;
            this.frameTimeEMA = this.frameTimeEMA * 0.9 + dt * 0.1;
        }
        this.lastFrameTime = now;
    },

    getMapSnapshot() {
        if (!GameState.map) return null;
        const center = GameState.map.getCenter();
        const { width, height } = getPresentationCanvasSize();
        return {
            centerLat: center.lat,
            centerLng: center.lng,
            zoom: GameState.map.getZoom(),
            pitch: GameState.map.getPitch ? GameState.map.getPitch() : 0,
            bearing: GameState.map.getBearing ? GameState.map.getBearing() : 0,
            width,
            height,
        };
    },

    isMapStateSame(a, b) {
        if (!a || !b) return false;
        return (
            Math.abs(a.centerLat - b.centerLat) < 1e-7 &&
            Math.abs(a.centerLng - b.centerLng) < 1e-7 &&
            Math.abs(a.zoom - b.zoom) < 0.0006 &&
            Math.abs(a.pitch - b.pitch) < 0.04 &&
            Math.abs(a.bearing - b.bearing) < 0.04 &&
            a.width === b.width &&
            a.height === b.height
        );
    },

    canApproximateWithPanOffset(a, b) {
        if (!a || !b) return false;
        return (
            Math.abs(a.zoom - b.zoom) < 0.01 &&
            Math.abs(a.pitch - b.pitch) < 0.2 &&
            Math.abs(a.bearing - b.bearing) < 0.2 &&
            a.width === b.width &&
            a.height === b.height
        );
    },

    computePanOffset(snapshot) {
        if (!snapshot || !GameState.map) return { x: 0, y: 0 };
        const projected = GameState.map.project([snapshot.centerLng, snapshot.centerLat]);
        const centerX = this.width * 0.5;
        const centerY = this.height * 0.5;
        return {
            x: projected.x - centerX,
            y: projected.y - centerY,
        };
    },

    getAdaptiveStride(edgeCount, pathCount, isMoving) {
        let budget = this.maxEdgesPerPath;
        if (isMoving) budget = Math.floor(budget * 0.75);
        if (pathCount > 28) budget = Math.floor(budget * 0.85);
        if (pathCount > 45) budget = Math.floor(budget * 0.7);
        if (this.frameTimeEMA > 20) budget = Math.floor(budget * 0.52);
        else if (this.frameTimeEMA > 17) budget = Math.floor(budget * 0.72);
        else if (this.frameTimeEMA < 12) budget = Math.floor(budget * 1.2);
        return Math.max(1, Math.ceil(edgeCount / Math.max(1000, budget)));
    },

    getVibeColor(baseColor) {
        return baseColor || { r: 85, g: 223, b: 226 };
    },

    appendPath(path, isMoving = false) {
        if (!this.coreCtx || !this.glowCtx || !GameState.map) return;
        const vibe = this.getVibeColor(path.color);
        const maxSegmentLengthSq = 3000 * 3000;
        const edgeCount = path.exploredSegments ? path.exploredSegments.length : 0;
        const stride = this.getAdaptiveStride(edgeCount, VisualizerHistory.paths.length, isMoving);
        const segments = [];
        const padding = 180;
        const minX = -padding;
        const minY = -padding;
        const maxX = this.width + padding;
        const maxY = this.height + padding;

        let index = 0;
        for (const segment of (path.exploredSegments || [])) {
            if ((index++ % stride) !== 0) continue;
            const from = GameState.map.project([segment.from.lng, segment.from.lat]);
            const to = GameState.map.project([segment.to.lng, segment.to.lat]);
            if (!isFinite(from.x) || !isFinite(from.y) || !isFinite(to.x) || !isFinite(to.y)) continue;

            const dx = to.x - from.x;
            const dy = to.y - from.y;
            if ((dx * dx + dy * dy) >= maxSegmentLengthSq) continue;
            if ((from.x < minX && to.x < minX) || (from.x > maxX && to.x > maxX)) continue;
            if ((from.y < minY && to.y < minY) || (from.y > maxY && to.y > maxY)) continue;

            segments.push({ from, to });
        }
        // Keep compatibility with living-network spark spawning logic.
        path.screenEdgesCache = segments;
        path.cacheValid = true;

        if (segments.length > 0) {
            const glow = this.glowCtx;
            glow.globalCompositeOperation = 'lighter';
            glow.lineCap = 'round';
            glow.lineJoin = 'round';
            glow.strokeStyle = `rgba(${vibe.r}, ${vibe.g}, ${vibe.b}, 0.09)`;
            glow.lineWidth = 12;
            glow.beginPath();
            for (const seg of segments) {
                glow.moveTo(seg.from.x, seg.from.y);
                glow.lineTo(seg.to.x, seg.to.y);
            }
            glow.stroke();

            glow.strokeStyle = `rgba(${vibe.r}, ${vibe.g}, ${vibe.b}, 0.15)`;
            glow.lineWidth = 6;
            glow.beginPath();
            for (const seg of segments) {
                glow.moveTo(seg.from.x, seg.from.y);
                glow.lineTo(seg.to.x, seg.to.y);
            }
            glow.stroke();

            const core = this.coreCtx;
            core.globalCompositeOperation = 'lighter';
            core.lineCap = 'round';
            core.lineJoin = 'round';
            core.strokeStyle = `rgba(${vibe.r}, ${vibe.g}, ${vibe.b}, 0.34)`;
            core.lineWidth = 1.7;
            core.beginPath();
            for (const seg of segments) {
                core.moveTo(seg.from.x, seg.from.y);
                core.lineTo(seg.to.x, seg.to.y);
            }
            core.stroke();
        }

        if ((path.optimalPathCoords && path.optimalPathCoords.length > 1) || (path.optimalPath && path.optimalPath.length > 1)) {
            const points = projectPathCoordsToScreen(path.optimalPathCoords || buildNodePathCoords(path.optimalPath));
            path.vibeOptimalPoints = points;
            if (points.length > 1) {
                const hot = {r:85,g:223,b:226}; // Classic's algorithm filament.
                const glow = this.glowCtx;
                glow.globalCompositeOperation = 'lighter';
                glow.strokeStyle = `rgba(${hot.r}, ${hot.g}, ${hot.b}, 0.2)`;
                glow.lineWidth = 18;
                glow.beginPath();
                glow.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    glow.lineTo(points[i].x, points[i].y);
                }
                glow.stroke();

                const core = this.coreCtx;
                core.globalCompositeOperation = 'lighter';
                core.strokeStyle = `rgba(${hot.r}, ${hot.g}, ${hot.b}, 0.18)`;
                core.lineWidth = 3.3;
                core.beginPath();
                core.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    core.lineTo(points[i].x, points[i].y);
                }
                core.stroke();
            }
        }
    },

    rebuildAll(paths, mapSnapshot, isMoving = false) {
        this.historyBlend = null; // Never retain screen-space imagery across camera changes.
        this.clearCanvases();
        for (const path of paths) {
            this.appendPath(path, isMoving);
        }
        this.lastMapSnapshot = mapSnapshot;
        this.lastHistoryVersion = VisualizerHistory.version;
        this.renderedPathCount = paths.length;
        this.lastRebuildTime = performance.now();
        this.drawOffsetX = 0;
        this.drawOffsetY = 0;
        this.pendingRebuild = false;
    },

    sync(width, height) {
        this.ensureBuffers(width, height);
        const paths = VisualizerHistory.getPaths();
        const mapSnapshot = this.getMapSnapshot();
        const now = performance.now();
        const moving = GameState.map && GameState.map.isMoving ? GameState.map.isMoving() : false;

        if (paths.length === 0) {
            this.clearCanvases();
            this.lastMapSnapshot = mapSnapshot;
            this.lastHistoryVersion = VisualizerHistory.version;
            this.renderedPathCount = 0;
            this.drawOffsetX = 0;
            this.drawOffsetY = 0;
            this.pendingRebuild = false;
            return;
        }

        const mapChanged = !this.isMapStateSame(mapSnapshot, this.lastMapSnapshot);
        const historyReset = VisualizerHistory.version < this.lastHistoryVersion || paths.length < this.renderedPathCount;
        const versionChanged = VisualizerHistory.version !== this.lastHistoryVersion;

        if (historyReset || this.lastHistoryVersion === -1 || !this.lastMapSnapshot) {
            this.rebuildAll(paths, mapSnapshot, moving);
            return;
        }

        if (mapChanged) {
            if (shouldUseLegacyMobileSync() &&
                !versionChanged &&
                moving &&
                this.canApproximateWithPanOffset(this.lastMapSnapshot, mapSnapshot) &&
                (now - this.lastRebuildTime) < this.rebuildIntervalMs) {
                const offset = this.computePanOffset(this.lastMapSnapshot);
                this.drawOffsetX = offset.x;
                this.drawOffsetY = offset.y;
                this.pendingRebuild = true;
                return;
            }
            this.rebuildAll(paths, mapSnapshot, moving);
            return;
        }

        this.drawOffsetX = 0;
        this.drawOffsetY = 0;

        if (versionChanged) {
            // Crossfade only cached route layers, keeping labels/buildings sharp.
            const copy = source => {
                const canvas = document.createElement('canvas');
                canvas.width = source.width; canvas.height = source.height;
                canvas.getContext('2d').drawImage(source, 0, 0);
                return canvas;
            };
            this.historyBlend = {core: copy(this.coreCanvas), glow: copy(this.glowCanvas), started: performance.now()};
            for (let i = this.renderedPathCount; i < paths.length; i++) {
                this.appendPath(paths[i], moving);
            }
            this.renderedPathCount = paths.length;
            this.lastHistoryVersion = VisualizerHistory.version;
            this.lastMapSnapshot = mapSnapshot;
            this.lastRebuildTime = now;
            this.pendingRebuild = false;
            return;
        }

        if (this.pendingRebuild && (now - this.lastRebuildTime) >= this.rebuildIntervalMs) {
            this.rebuildAll(paths, mapSnapshot, moving);
        }
    },

    renderDepth(ctx, width, height, isVizActive) {
        if (!GameState.map) return;
        const focus = [];
        if (GameState.startMarkerLatLng) {
            const p = GameState.map.project([GameState.startMarkerLatLng.lng, GameState.startMarkerLatLng.lat]);
            if (isFinite(p.x) && isFinite(p.y)) focus.push(p);
        }
        if (GameState.endMarkerLatLng) {
            const p = GameState.map.project([GameState.endMarkerLatLng.lng, GameState.endMarkerLatLng.lat]);
            if (isFinite(p.x) && isFinite(p.y)) focus.push(p);
        }
        if (focus.length === 0) {
            focus.push({ x: width * 0.52, y: height * 0.46 });
        }

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.17 - 0.05 * Number(isVizActive);
        for (const p of focus) {
            const radius = Math.max(width, height) * 0.42;
            const g = ctx.createRadialGradient(p.x, p.y, 20, p.x, p.y, radius);
            g.addColorStop(0, 'rgba(160, 220, 255, 0.22)');
            g.addColorStop(0.45, 'rgba(90, 130, 255, 0.1)');
            g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, width, height);
        }

        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.22 - 0.06 * Number(isVizActive);
        const vignette = ctx.createRadialGradient(width * 0.5, height * 0.5, Math.min(width, height) * 0.18, width * 0.5, height * 0.5, Math.max(width, height) * 0.7);
        vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vignette.addColorStop(0.65, 'rgba(8, 10, 20, 0.18)');
        vignette.addColorStop(1, 'rgba(2, 4, 10, 0.35)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
    },

    render(ctx, width, height, isVizActive = false) {
        this.noteFrame();
        this.sync(width, height);
        if (!this.coreCanvas || !this.glowCanvas) return;

        const breathe = 0.92 + Math.sin(performance.now() * 0.001 * 0.7) * 0.08;
        const drawX = -this.drawOffsetX;
        const drawY = -this.drawOffsetY;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const blend = this.historyBlend;
        const t = blend ? (GameState.vizState.phase === 'settling' && GameState.vizState.active
            ? Math.min(1, (GameState.vizState.settleProgress || 0) * 2200 / 1800)
            : Math.min(1, (performance.now() - blend.started) / 1800)) : 1;
        const mix = t * t * (3 - 2 * t);
        const glowAlpha = (0.66 - 0.14 * Number(isVizActive)) * breathe;
        const coreAlpha = 0.92 - 0.17 * Number(isVizActive);
        if (blend && t < 1) {
            ctx.globalAlpha = glowAlpha * (1 - mix);
            ctx.drawImage(blend.glow, drawX, drawY, width, height);
            ctx.globalAlpha = coreAlpha * (1 - mix);
            ctx.drawImage(blend.core, drawX, drawY, width, height);
        } else this.historyBlend = null;
        ctx.globalAlpha = glowAlpha * mix;
        ctx.drawImage(this.glowCanvas, drawX, drawY, width, height);
        ctx.globalAlpha = coreAlpha * mix;
        ctx.drawImage(this.coreCanvas, drawX, drawY, width, height);
        ctx.translate(drawX, drawY);
        ctx.setLineDash([8, 10]);
        ctx.lineDashOffset = PathfindrMotion.reduced() ? 0 : -(performance.now() * .026) % 18;
        ctx.lineWidth = 3.3;
        ctx.strokeStyle = '#55dfe2';
        const paths = VisualizerHistory.getPaths();
        for (let i = 0; i < paths.length; i++) {
            const points = paths[i].vibeOptimalPoints;
            if (!points || points.length < 2) continue;
            ctx.globalAlpha = coreAlpha * (blend && i === paths.length - 1 ? mix : 1);
            drawSmoothPath(ctx, points); ctx.stroke();
        }
        ctx.restore();

        this.renderDepth(ctx, width, height, isVizActive);
    },
};

// =============================================================================
// VISUALIZER PHASE BLEND - Smooth crossfade between visualizer phases
// =============================================================================

const VisualizerPhaseBlend = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    active: false,
    startTime: 0,
    durationMs: 900,
    maxAlpha: 0.7,
    composite: 'screen',

    ensureBuffer(width, height) {
        if (!this.canvas) {
            this.canvas = document.createElement('canvas');
            this.ctx = this.canvas.getContext('2d');
        }
        if (this.width !== width || this.height !== height) {
            this.width = width;
            this.height = height;
            this.canvas.width = width;
            this.canvas.height = height;
        }
    },

    capture(options = {}) {
        const source = GameState.vizCanvas;
        if (!source || source.width <= 0 || source.height <= 0) return;

        this.ensureBuffer(source.width, source.height);
        this.ctx.clearRect(0, 0, source.width, source.height);
        this.ctx.drawImage(source, 0, 0, source.width, source.height);

        this.durationMs = Math.max(120, options.durationMs || 900);
        this.maxAlpha = Math.max(0, Math.min(1, options.maxAlpha ?? 0.7));
        this.composite = options.composite || 'screen';
        this.startTime = performance.now();
        this.active = true;
    },

    clear() {
        this.active = false;
    },

    render(ctx, width, height) {
        if (!this.active || !this.canvas) return;

        const elapsed = performance.now() - this.startTime;
        const progress = Math.min(1, elapsed / this.durationMs);
        if (progress >= 1) {
            this.active = false;
            return;
        }

        const eased = 1 - Math.pow(progress, 1.45);
        const alpha = this.maxAlpha * eased * eased;
        if (alpha <= 0.01) {
            this.active = false;
            return;
        }

        ctx.save();
        ctx.globalCompositeOperation = this.composite;
        ctx.globalAlpha = alpha;
        ctx.drawImage(this.canvas, 0, 0, this.width, this.height, 0, 0, width, height);
        ctx.restore();
    },
};

// =============================================================================
// ELECTRICITY SYSTEM - Organic Electric Effects
// =============================================================================

const ElectricitySystem = {
    time: 0,
    pulses: [],        // Traveling pulses along paths
    arcs: [],          // Active arc sparks
    lastCrackle: 0,

    // Enhanced multi-octave noise for organic movement
    noise(x, y, t) {
        // Layer 1: Large scale undulation
        const large = Math.sin(x * 0.08 + t * 0.9) * Math.cos(y * 0.08 + t * 0.6) * 0.4;
        // Layer 2: Medium frequency
        const medium = Math.sin(x * 0.15 - t * 1.3) * Math.cos(y * 0.12 + t * 0.8) * 0.3;
        // Layer 3: High frequency detail
        const detail = Math.sin(x * 0.25 + t * 2.1) * Math.cos(y * 0.22 - t * 1.7) * 0.15;
        // Layer 4: Rapid shimmer
        const shimmer = Math.sin(x * 0.4 + y * 0.3 + t * 4) * 0.1;

        return large + medium + detail + shimmer;
    },

    // Initialize pulses for a path
    createPulses(pathPoints, color, count = 8) {
        const pulses = [];
        for (let i = 0; i < count; i++) {
            pulses.push({
                progress: i / count,  // 0-1 along path
                speed: CONFIG.electricity.pulseSpeed * (0.8 + Math.random() * 0.4),
                brightness: 0.6 + Math.random() * 0.4,
                size: 0.8 + Math.random() * 0.4,
            });
        }
        return pulses;
    },

    // ASMR SATISFACTION: Single elegant sweep instead of chaotic pulses
    // One slow, graceful gradient that glides along the path
    createSweep() {
        return {
            progress: 0,           // 0-1 along path (head position)
            speed: 0.0008,         // Very slow - full sweep takes ~1250 frames (~20s at 60fps)
            tailLength: 0.35,      // 35% of path glows behind the head
            brightness: 1.0,
            startTime: performance.now()
        };
    },

    // Render elegant single sweep along path (ASMR-satisfying)
    renderSweep(ctx, pathPoints, color, intensity, sweep) {
        if (pathPoints.length < 2 || !sweep) return;

        // Update sweep position with easing
        const elapsed = (performance.now() - sweep.startTime) / 1000;
        // Ease in-out cubic for smooth start/stop feel
        const duration = 3.2; // Faster sweep cadence
        const cycleTime = elapsed % (duration * 2); // ping-pong
        let rawProgress;
        if (cycleTime < duration) {
            rawProgress = cycleTime / duration;
        } else {
            rawProgress = 1 - (cycleTime - duration) / duration;
        }
        // Cubic ease in-out
        const eased = rawProgress < 0.5
            ? 4 * rawProgress * rawProgress * rawProgress
            : 1 - Math.pow(-2 * rawProgress + 2, 3) / 2;

        sweep.progress = eased;

        const headProgress = sweep.progress;
        const tailProgress = Math.max(0, headProgress - sweep.tailLength);

        if (headProgress <= 0) return;

        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Calculate path total length and segment lengths
        const totalSegments = pathPoints.length - 1;

        // Get points for the sweep segment
        const sweepPoints = [];
        for (let i = 0; i < pathPoints.length; i++) {
            const segmentProgress = i / totalSegments;
            if (segmentProgress >= tailProgress && segmentProgress <= headProgress) {
                sweepPoints.push({
                    point: pathPoints[i],
                    localProgress: (segmentProgress - tailProgress) / (headProgress - tailProgress)
                });
            }
        }

        // Interpolate head and tail positions for smooth gradient
        const getPointAtProgress = (progress) => {
            const segmentFloat = progress * totalSegments;
            const segmentIndex = Math.min(Math.floor(segmentFloat), totalSegments - 1);
            const segmentProgress = segmentFloat - segmentIndex;
            const p1 = pathPoints[segmentIndex];
            const p2 = pathPoints[Math.min(segmentIndex + 1, pathPoints.length - 1)];
            return {
                x: p1.x + (p2.x - p1.x) * segmentProgress,
                y: p1.y + (p2.y - p1.y) * segmentProgress
            };
        };

        const tailPoint = getPointAtProgress(tailProgress);
        const headPoint = getPointAtProgress(headProgress);

        // Create gradient from tail to head
        const gradient = ctx.createLinearGradient(tailPoint.x, tailPoint.y, headPoint.x, headPoint.y);

        // Gradient: transparent tail -> colored body -> bright white head
        gradient.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);
        gradient.addColorStop(0.3, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.6 * intensity})`);
        gradient.addColorStop(0.7, `rgba(${color.r}, ${color.g}, ${color.b}, ${1.0 * intensity})`);
        gradient.addColorStop(0.9, `rgba(255, 255, 255, ${0.9 * intensity})`);
        gradient.addColorStop(1.0, `rgba(255, 255, 255, ${1.0 * intensity})`);

        // Draw the sweep segment with multiple layers for glow
        const drawSweepSegment = (width, alpha) => {
            ctx.strokeStyle = gradient;
            ctx.lineWidth = width;
            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.moveTo(tailPoint.x, tailPoint.y);

            // Draw through intermediate points
            for (const sp of sweepPoints) {
                ctx.lineTo(sp.point.x, sp.point.y);
            }
            ctx.lineTo(headPoint.x, headPoint.y);
            ctx.stroke();
        };

        // Layered glow effect
        drawSweepSegment(28, 0.25);  // Wide atmospheric glow
        drawSweepSegment(16, 0.55);  // Mid glow
        drawSweepSegment(7, 0.95);   // Core
        drawSweepSegment(3, 1.0);    // Bright center

        // Bright orb at the head for that satisfying leading edge
        const orbSize = 12 + Math.sin(elapsed * 2) * 3; // Subtle breathing
        const orbGradient = ctx.createRadialGradient(
            headPoint.x, headPoint.y, 0,
            headPoint.x, headPoint.y, orbSize
        );
        orbGradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 * intensity})`);
        orbGradient.addColorStop(0.3, `rgba(${color.r}, ${color.g}, ${color.b}, ${0.7 * intensity})`);
        orbGradient.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);

        ctx.fillStyle = orbGradient;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(headPoint.x, headPoint.y, orbSize, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    },

    // Create arc spark between two points
    createArc(x1, y1, x2, y2, color) {
        this.arcs.push({
            x1, y1, x2, y2,
            color,
            life: 1.0,
            decay: 0.15 + Math.random() * 0.1,
            segments: this.generateLightningPath(x1, y1, x2, y2),
        });

        // Play crackle sound (throttled)
        if (performance.now() - this.lastCrackle > 100) {
            SoundEngine.crackle();
            this.lastCrackle = performance.now();
        }
    },

    // Generate jagged lightning path between two points
    generateLightningPath(x1, y1, x2, y2) {
        const segments = [];
        const steps = 4 + Math.floor(Math.random() * 3);
        const dx = (x2 - x1) / steps;
        const dy = (y2 - y1) / steps;

        let px = x1, py = y1;
        segments.push({ x: px, y: py });

        for (let i = 1; i < steps; i++) {
            const jitter = 8 + Math.random() * 12;
            px = x1 + dx * i + (Math.random() - 0.5) * jitter;
            py = y1 + dy * i + (Math.random() - 0.5) * jitter;
            segments.push({ x: px, y: py });
        }
        segments.push({ x: x2, y: y2 });

        return segments;
    },

    // Update system
    update(deltaTime) {
        this.time += deltaTime * 0.001;

        // Update arcs
        for (let i = this.arcs.length - 1; i >= 0; i--) {
            this.arcs[i].life -= this.arcs[i].decay;
            if (this.arcs[i].life <= 0) {
                this.arcs.splice(i, 1);
            }
        }
    },

    clearArcs() {
        this.arcs = [];
    },

    // Get flicker multiplier for organic pulsing - enhanced with more natural variation
    getFlicker() {
        const t = this.time;
        // Slow breathing rhythm
        const breath = Math.sin(t * 4.5) * 0.06;
        // Primary electrical pulse
        const pulse = Math.sin(t * 17) * 0.04;
        // Fast high-frequency shimmer
        const shimmer = Math.sin(t * 53) * 0.025;
        // Very fast micro-flicker
        const micro = Math.sin(t * 97) * 0.015;
        // Organic randomness
        const random = (Math.random() - 0.5) * CONFIG.electricity.flickerIntensity * 0.8;
        // Occasional intensity spike
        const spike = Math.max(0, Math.sin(t * 2.3) - 0.85) * 0.3;

        return 1 + breath + pulse + shimmer + micro + random + spike;
    },

    // Get wobble offset for a point
    getWobble(x, y) {
        const wx = this.noise(x, y, this.time * 2) * CONFIG.electricity.wobbleAmount;
        const wy = this.noise(x + 100, y + 100, this.time * 2) * CONFIG.electricity.wobbleAmount;
        return { wx, wy };
    },

    // Render electricity effects for edges
    renderElectrifiedEdges(ctx, edges, color, intensity, isActive) {
        if (edges.length === 0) return;

        const flicker = this.getFlicker();
        const effectiveIntensity = intensity * flicker;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Helper to check if edge is valid (not crossing horizon)
        const maxSegmentLength = 3000;
        const isValidEdge = (edge) => {
            if (!isFinite(edge.from.x) || !isFinite(edge.from.y) ||
                !isFinite(edge.to.x) || !isFinite(edge.to.y)) return false;
            const dx = edge.to.x - edge.from.x;
            const dy = edge.to.y - edge.from.y;
            return (dx * dx + dy * dy) < maxSegmentLength * maxSegmentLength;
        };

        // Outer glow
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.2 * effectiveIntensity})`;
        ctx.lineWidth = isActive ? 14 : 10;

        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            const w1 = this.getWobble(edge.from.x, edge.from.y);
            const w2 = this.getWobble(edge.to.x, edge.to.y);
            ctx.moveTo(edge.from.x + w1.wx, edge.from.y + w1.wy);
            ctx.lineTo(edge.to.x + w2.wx, edge.to.y + w2.wy);
        }
        ctx.stroke();

        // Mid glow
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.5 * effectiveIntensity})`;
        ctx.lineWidth = isActive ? 6 : 4;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            const w1 = this.getWobble(edge.from.x, edge.from.y);
            const w2 = this.getWobble(edge.to.x, edge.to.y);
            ctx.moveTo(edge.from.x + w1.wx, edge.from.y + w1.wy);
            ctx.lineTo(edge.to.x + w2.wx, edge.to.y + w2.wy);
        }
        ctx.stroke();

        // Core
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${0.9 * effectiveIntensity})`;
        ctx.lineWidth = isActive ? 2 : 1.5;
        ctx.beginPath();
        for (const edge of edges) {
            if (!isValidEdge(edge)) continue;
            const w1 = this.getWobble(edge.from.x, edge.from.y);
            const w2 = this.getWobble(edge.to.x, edge.to.y);
            ctx.moveTo(edge.from.x + w1.wx, edge.from.y + w1.wy);
            ctx.lineTo(edge.to.x + w2.wx, edge.to.y + w2.wy);
        }
        ctx.stroke();

        // Random arc sparks for active rounds
        if (isActive && Math.random() < CONFIG.electricity.arcFrequency && edges.length > 0) {
            const edge = edges[Math.floor(Math.random() * edges.length)];
            // Find nearby edge for arc
            const nearbyEdge = edges.find(e =>
                e !== edge &&
                Math.abs(e.from.x - edge.to.x) < 50 &&
                Math.abs(e.from.y - edge.to.y) < 50
            );
            if (nearbyEdge) {
                this.createArc(edge.to.x, edge.to.y, nearbyEdge.from.x, nearbyEdge.from.y, color);
            }
        }
    },

    // Render traveling pulses along a path
    renderPulses(ctx, pathPoints, color, intensity, pulses) {
        if (pathPoints.length < 2 || !pulses) return;

        ctx.globalCompositeOperation = 'lighter';
        const sprite = AmbientViz.sprites.glowWhite;

        for (const pulse of pulses) {
            // Update pulse position
            pulse.progress += pulse.speed;
            if (pulse.progress > 1) pulse.progress -= 1;

            // Find position along path
            const totalSegments = pathPoints.length - 1;
            const segmentFloat = pulse.progress * totalSegments;
            const segmentIndex = Math.floor(segmentFloat);
            const segmentProgress = segmentFloat - segmentIndex;

            if (segmentIndex < pathPoints.length - 1) {
                const p1 = pathPoints[segmentIndex];
                const p2 = pathPoints[segmentIndex + 1];
                const x = p1.x + (p2.x - p1.x) * segmentProgress;
                const y = p1.y + (p2.y - p1.y) * segmentProgress;

                const size = AmbientViz.spriteSize * 0.4 * pulse.size;
                ctx.globalAlpha = pulse.brightness * intensity * this.getFlicker();
                ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
            }
        }
        ctx.globalAlpha = 1;
    },

    // Render arc sparks
    renderArcs(ctx) {
        ctx.globalCompositeOperation = 'lighter';

        for (const arc of this.arcs) {
            const { color, life, segments } = arc;

            ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${life})`;
            ctx.lineWidth = 2 * life;

            ctx.beginPath();
            ctx.moveTo(segments[0].x, segments[0].y);
            for (let i = 1; i < segments.length; i++) {
                ctx.lineTo(segments[i].x, segments[i].y);
            }
            ctx.stroke();

            // White core
            ctx.strokeStyle = `rgba(255, 255, 255, ${life * 0.8})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(segments[0].x, segments[0].y);
            for (let i = 1; i < segments.length; i++) {
                ctx.lineTo(segments[i].x, segments[i].y);
            }
            ctx.stroke();
        }
    },

    // Render user path - THINNER with different opacity to distinguish from optimal
    // Uses SAME color as round for visual unity - NO dashed lines (better performance)
    renderUserPathElectricity(ctx, pathPoints, intensity, userPathColor) {
        if (pathPoints.length < 2) return;

        // Use provided color EXACTLY - no adjustments to maintain round unity
        const uc = userPathColor || CONFIG.color.getUserPathColor();
        const flicker = this.getFlicker();
        const effectiveIntensity = intensity * flicker;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalCompositeOperation = 'lighter';

        // Build path with segment-level clipping (skip horizon-crossing segments)
        const maxSegmentLength = 3000;
        const buildClippedPath = () => {
            ctx.beginPath();
            let pathStarted = false;
            for (let i = 0; i < pathPoints.length - 1; i++) {
                const p1 = pathPoints[i];
                const p2 = pathPoints[i + 1];
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const segmentLength = Math.sqrt(dx * dx + dy * dy);

                if (segmentLength < maxSegmentLength) {
                    if (!pathStarted) {
                        ctx.moveTo(p1.x, p1.y);
                        pathStarted = true;
                    }
                    ctx.lineTo(p2.x, p2.y);
                } else {
                    pathStarted = false;
                }
            }
        };

        // User path is THINNER than optimal - distinguishes without dashing (better perf)
        // Outer glow
        ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.15 * effectiveIntensity})`;
        ctx.lineWidth = 10;
        buildClippedPath();
        ctx.stroke();

        // Core - slightly dimmer than optimal to visually separate
        ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.6 * effectiveIntensity})`;
        ctx.lineWidth = 3;
        buildClippedPath();
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';
    }
};

// =============================================================================
// MAPLIBRE COMPATIBILITY SHIM - Minimal API translation layer
// =============================================================================

/**
 * Convert geo coordinates to screen coordinates
 * MapLibre uses [lng, lat] order, returns {x, y}
 */
function geoToScreen(lat, lng) {
    if (!GameState.map) return { x: 0, y: 0 };
    const point = GameState.map.project([lng, lat]);
    return { x: point.x, y: point.y };
}

/**
 * Convert screen coordinates to geo coordinates
 * MapLibre returns LngLat object
 */
function screenToGeo(x, y) {
    if (!GameState.map) return { lat: 0, lng: 0 };
    const lngLat = GameState.map.unproject([x, y]);
    return { lat: lngLat.lat, lng: lngLat.lng };
}

function getMapContainerSize() {
    const container = document.getElementById('map-container');
    return {
        width: container?.offsetWidth || 0,
        height: container?.offsetHeight || 0,
    };
}

function getPresentationCanvasSize() {
    const { width: containerWidth, height: containerHeight } = getMapContainerSize();
    return {
        width: GameState.vizCanvas?.width || GameState.drawCanvas?.width || containerWidth,
        height: GameState.vizCanvas?.height || GameState.drawCanvas?.height || containerHeight,
    };
}

function getMapPresentationStateKey() {
    if (!GameState.map) return null;

    const center = GameState.map.getCenter();
    const zoom = GameState.map.getZoom();
    const pitch = GameState.map.getPitch ? GameState.map.getPitch() : 0;
    const bearing = GameState.map.getBearing ? GameState.map.getBearing() : 0;
    const { width, height } = getPresentationCanvasSize();

    return [
        center.lat.toFixed(7),
        center.lng.toFixed(7),
        zoom.toFixed(4),
        pitch.toFixed(2),
        bearing.toFixed(2),
        width,
        height,
    ].join('|');
}

function clearScreenSpaceTransientEffects(options = {}) {
    const { preservePreview = false } = options;

    if (typeof ElectricitySystem !== 'undefined' &&
        typeof ElectricitySystem.clearArcs === 'function') {
        ElectricitySystem.clearArcs();
    }

    if (typeof ExplorerHistory !== 'undefined') {
        ExplorerHistory.sparks = [];
    }

    if (typeof VisualizerHistory !== 'undefined') {
        VisualizerHistory.sparks = [];
    }

    if (typeof VisualizerPhaseBlend !== 'undefined' &&
        typeof VisualizerPhaseBlend.clear === 'function') {
        VisualizerPhaseBlend.clear();
    }

    GameState.traceAnimation = {
        active: false,
        segments: [],
        progress: 0,
        startTime: 0,
        duration: GameState.traceAnimation?.duration || 150,
    };

    if (!preservePreview) {
        clearSnapPreview({ redraw: false });
    }
}

function markPathProjectionCachesDirty(paths = []) {
    for (const path of paths) {
        path.cacheValid = false;
        path.lastMapState = null;
        path.screenEdgesCache = null;
        path.optimalPointsCache = null;
        path.userPointsCache = null;
    }
}

function invalidateProjectedCaches() {
    ScreenCoordCache.invalidate();
    GameState.presentationDirty = true;
    GameState.presentationSyncKey = null;
    clearScreenSpaceTransientEffects({ preservePreview: shouldRenderInteractivePathOverlay() });

    if (typeof ExplorerHistory !== 'undefined') {
        markPathProjectionCachesDirty(ExplorerHistory.paths);
    }

    if (typeof VisualizerHistory !== 'undefined') {
        markPathProjectionCachesDirty(VisualizerHistory.paths);
    }

    if (typeof VisualizerVibeRenderer !== 'undefined' &&
        typeof VisualizerVibeRenderer.invalidateProjectionState === 'function') {
        VisualizerVibeRenderer.invalidateProjectionState();
    }

    if (typeof WebGLRenderer !== 'undefined' &&
        typeof WebGLRenderer.invalidateProjectionState === 'function') {
        WebGLRenderer.invalidateProjectionState();
    }
}

function syncProjectedLayers(force = false) {
    if (!GameState.map) return;

    const presentationKey = getMapPresentationStateKey();
    if (!force && !GameState.presentationDirty && presentationKey && GameState.presentationSyncKey === presentationKey) {
        return;
    }

    if (GameState.useWebGL && WebGLRenderer.canUseWebGL) {
        WebGLRenderer.updateEdgePositions(force);
    }

    updateMarkerPositions();
    syncInteractivePathOverlay();
    GameState.presentationDirty = false;
    GameState.presentationSyncKey = presentationKey;
}

function ensureMapPresentationSync() {
    if (!GameState.map) return;

    const { width, height } = getMapContainerSize();
    if (!width || !height) return;

    const webglCanvas = WebGLRenderer.canvas;
    const canvasesNeedResize =
        GameState.drawCanvas?.width !== width ||
        GameState.drawCanvas?.height !== height ||
        GameState.vizCanvas?.width !== width ||
        GameState.vizCanvas?.height !== height ||
        GameState.previewCanvas?.width !== width ||
        GameState.previewCanvas?.height !== height ||
        (webglCanvas && (webglCanvas.width !== width || webglCanvas.height !== height));

    if (canvasesNeedResize) {
        resizeCanvases();
    }

    const presentationKey = getMapPresentationStateKey();
    if (!presentationKey) return;

    const isMapMoving = typeof GameState.map.isMoving === 'function' && GameState.map.isMoving();
    const forceSync = isMapMoving || GameState.mapWasMoving;
    GameState.mapWasMoving = isMapMoving;

    if (!forceSync && !GameState.presentationDirty && GameState.presentationSyncKey === presentationKey) {
        return;
    }

    syncProjectedLayers(forceSync);
}

function requestPresentationSync() {
    GameState.presentationDirty = true;

    if (GameState.pendingPresentationSync) return;
    GameState.pendingPresentationSync = true;

    const run = () => {
        GameState.pendingPresentationSync = false;
        ensureMapPresentationSync();
    };

    requestAnimationFrame(run);
    setTimeout(run, 160);
}

// =============================================================================
// SCREEN COORDINATE CACHE - Avoid recalculating every frame
// =============================================================================

const ScreenCoordCache = {
    edges: [],           // Array of {from: {x,y}, to: {x,y}, visible: bool} for each edge
    dirty: true,         // Needs refresh when map moves/zooms
    lastRefresh: 0,      // Timestamp of last refresh
    stateKey: null,      // Map projection snapshot used for the cached edges

    // Refresh all edge screen coordinates
    refresh() {
        if (!GameState.map || !GameState.edgeList || GameState.edgeList.length === 0) {
            this.edges = [];
            this.stateKey = null;
            return;
        }

        const map = GameState.map;
        const canvas = GameState.vizCanvas || GameState.drawCanvas;
        const width = canvas ? canvas.width : window.innerWidth;
        const height = canvas ? canvas.height : window.innerHeight;

        // Tight clipping for 3D pitch - only allow small overflow
        // When pitched, horizon points project to extreme coordinates
        const padding = 100;  // Just 100px overflow allowed
        const minX = -padding;
        const maxX = width + padding;
        const minY = -padding;
        const maxY = height + padding;

        // Helper to check if a point is valid and in bounds
        const isValidPoint = (p) => {
            // Check for NaN/Infinity (can happen with extreme projections)
            if (!isFinite(p.x) || !isFinite(p.y)) return false;
            // Check bounds
            return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
        };

        this.edges = new Array(GameState.edgeList.length);

        for (let i = 0; i < GameState.edgeList.length; i++) {
            const edge = GameState.edgeList[i];
            // MapLibre uses [lng, lat] order and project() method
            const fromScreen = map.project([edge.fromPos.lng, edge.fromPos.lat]);
            const toScreen = map.project([edge.toPos.lng, edge.toPos.lat]);

            // Check if edge is within viewport (handles 3D pitch clipping)
            const fromInBounds = isValidPoint(fromScreen);
            const toInBounds = isValidPoint(toScreen);

            this.edges[i] = {
                from: { x: fromScreen.x, y: fromScreen.y },
                to: { x: toScreen.x, y: toScreen.y },
                edgeKey: `${Math.min(edge.from, edge.to)}-${Math.max(edge.from, edge.to)}`,
                visible: fromInBounds || toInBounds  // Visible if either endpoint is in bounds
            };
        }

        this.dirty = false;
        this.lastRefresh = performance.now();
        this.stateKey = getMapPresentationStateKey();
    },

    // Mark cache as needing refresh
    invalidate() {
        this.dirty = true;
        this.stateKey = null;
    },

    // Get cached coordinates, refresh if needed
    getEdges() {
        const currentStateKey = getMapPresentationStateKey();
        if (this.dirty || this.edges.length === 0 || this.stateKey !== currentStateKey) {
            this.refresh();
        }
        return this.edges;
    }
};

// =============================================================================
// GAME STATE
// =============================================================================

const GameState = {
    map: null,
    tileLayerId: null,      // Reference to MapLibre tile layer ID for toggle
    showCustomRoads: true,  // Toggle state for custom road view
    drawCanvas: null,
    drawCtx: null,
    vizCanvas: null,
    vizCtx: null,
    previewCanvas: null,
    previewCtx: null,
    useWebGL: false,        // Whether WebGL rendering is available

    // Road network
    nodes: new Map(),
    edges: new Map(),
    edgeList: [],
    edgeLookup: new Map(),  // Fast lookup: edgeKey -> edge object
    roadNetworkBounds: null,

    // Debug state
    debug: {
        enabled: false,
        showGraph: false,
        snapFailures: 0,
        snapSuccesses: 0,
        lastSnapDetails: [],
        graphComponents: 0,
        largestComponent: 0,
    },

    // Game mode
    gameMode: 'competitive',  // 'competitive' | 'explorer' | 'visualizer'
    difficulty: 'medium',     // 'easy' | 'medium' | 'hard' - controls max segment distance

    // Visualizer mode state
    visualizerState: {
        active: false,
        paused: false,
        currentVisualization: 0,
        maxPerCity: 5,
        loopTimeout: null,
        loopRunning: false,
        delayBetweenRuns: 120,  // brief breath; the history keeps animating
        runId: 0,                // Monotonic token to cancel stale async work
    },

    // Explorer mode state
    explorerState: {
        placingStart: false,
        placingEnd: false,
        customStart: null,
        customEnd: null,
    },

    // Continuous play state
    continuousPlay: {
        enabled: false,
        citiesCompleted: 0,
        preloadedCity: null,
        preloadedData: null,
        preloadRequestId: 0,
        cityScores: [],
    },

    // Road network load coordination
    roadLoadRequestId: 0,

    // Game state
    startNode: null,
    endNode: null,
    startMarker: null,
    endMarker: null,
    startLabel: null,
    endLabel: null,
    endpointSelection: {
        recentBearings: [],
        recentRoutes: [],
        cityKey: null,
        preparedRounds: new Map(),
        currentPreparedRoute: null,
        idlePrecomputeId: null,
        idlePrecomputeKind: null,
    },
    roadGraphVersion: 0,

    // User drawing - SINGLE SOURCE OF TRUTH
    isDrawing: false,
    pathLockInActive: false,
    userPathNodes: [],      // Array of node IDs (snapped to road network)
    userDrawnPoints: [],    // Raw lat/lng points (actual mouse path for distance calc)
    userDistance: 0,        // Distance in km (single value used everywhere)
    userPathLayer: null,
    virtualNodeIds: new Set(),
    snapPreview: {
        active: false,
        point: null,
        pathCoords: [],
        inputType: null,
        signature: null,
    },
    snapPreviewInput: {
        frameId: null,
        pending: null,
        lastClientX: null,
        lastClientY: null,
        lastInputType: null,
    },
    previewRouteCache: new Map(),
    mobileClickHandlerAdded: false,
    pathPreviewHandlersAdded: false,
    touchPreviewActive: false,
    suppressNextMapClickUntil: 0,

    // Electric trace animation for new path segments
    traceAnimation: {
        active: false,
        segments: [],       // Array of {from, to} screen coords to animate
        progress: 0,        // 0-1 animation progress
        startTime: 0,
        duration: 150,      // ms per segment
    },

    // User path electricity animation (continuous)
    userPathElectricity: {
        pulses: [],         // Energy pulses traveling along path
        lastPulseTime: 0,   // For spawning new pulses
        phase: 0,           // Animation phase for wobble
    },

    // Results presentation timing
    resultsPresentation: {
        enteredAt: 0,
    },

    // A* results
    exploredNodes: [],
    optimalPath: [],

    // Replay state
    replaySpeed: 1,
    isReplaying: false,

    // Visualization state
    vizState: {
        active: false,
        exploredSet: new Set(),
        nodeHeat: new Map(),
        edgeHeat: new Map(),
        discoveryTime: new Map(),
        particles: [],
        animationId: null,
        phase: 'idle',
        pathProgress: 0,
        pulsePhase: 0,
        optimalRevealStartTime: 0,
        optimalRevealEndTime: 0,
        settleStartTime: 0,
        settleDuration: 0,
    },

    // Layers
    exploredLayer: null,
    optimalLayer: null,

    // Game progress
    currentRound: 1,
    totalScore: 0,
    gamesCompleted: parseInt(localStorage.getItem('pathfindr_games_completed') || '0', 10),
    isLoading: true,
    roundTransitionInFlight: false,
    presentationDirty: true,
    presentationSyncKey: null,
    mapWasMoving: false,
    containerResizeObserver: null,
    layoutMutationObserver: null,
    pendingPresentationSync: false,
    gameStarted: false,
    canDraw: false,

    // Location settings
    locationMode: 'us',  // 'local', 'us', or 'global'
    currentCity: null,   // Current city object
};

window.GameState = GameState;
window.StreamConfig = StreamConfig;
window.GamePhase = GamePhase;
window.GameController = GameController;
window.AmbientViz = AmbientViz;
window.RoundHistory = RoundHistory;

// =============================================================================
// MOBILE BROWSER DETECTION
// =============================================================================

/**
 * Detect mobile browsers with bottom address bars and apply appropriate CSS classes
 * Also sets up dynamic viewport height for accurate mobile sizing
 */
function initMobileBrowserDetection() {
    const ua = navigator.userAgent || navigator.vendor || window.opera;

    // Detect iOS
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;

    // Detect iOS Safari (not Chrome or other browsers on iOS)
    const isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);

    // Detect Android
    const isAndroid = /Android/.test(ua);

    // Detect mobile (general)
    const isMobile = isIOS || isAndroid || /webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);

    // Detect if likely has bottom address bar
    // iOS Safari and some Android Chrome versions put address bar at bottom
    const hasBottomBar = isIOSSafari || (isAndroid && /Chrome/i.test(ua) && window.innerHeight < window.screen.height * 0.85);

    // Apply classes
    if (isMobile) {
        document.body.classList.add('mobile-browser');
    }

    if (hasBottomBar) {
        document.body.classList.add('mobile-bottom-bar');
    }

    if (isIOSSafari) {
        document.body.classList.add('ios-safari');
    }

    // Set up dynamic viewport height
    // This gives us an accurate vh unit that accounts for browser UI
    const setVh = () => {
        const vh = window.innerHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
    };

    setVh();
    window.addEventListener('resize', setVh);
    window.addEventListener('orientationchange', () => {
        setTimeout(setVh, 100); // Delay to let orientation change complete
    });

    // Log detection results for debugging
    console.log('[Mobile] Detection:', {
        isMobile,
        isIOS,
        isIOSSafari,
        isAndroid,
        hasBottomBar,
        viewportHeight: window.innerHeight,
        screenHeight: window.screen.height
    });
}

function shouldUseLegacyMobileSync() {
    return document.body?.classList.contains('mobile-browser') ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        false;
}

// =============================================================================
// INITIALIZATION
// =============================================================================

document.addEventListener('DOMContentLoaded', () => {
    initMobileBrowserDetection();  // Detect mobile browser type first
    initMap();
    initCanvases();
    AmbientViz.init();  // Initialize glow sprites
    initEventListeners();
    initSoundListeners();
    initModeSelector();
    initLocationSelector();
    initVisualizerUI();
    initExplorerUI();
    initChallengeCreationUI();  // Admin challenge creation
    initInlineLocationSearch();  // Click-to-search on location display
    initCustomCursor();  // Custom cursor for web version
    initSplashScreen();  // Show splash screen first
    initCityControls();
    scheduleLobbyCityPreparation();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleLobbyCityPreparation();});
});

// Initialize sound on first user interaction
function initSoundListeners() {
    // Add hover/click sounds to all buttons (including HUD buttons)
    document.querySelectorAll('.btn, .speed-btn, .replay-btn, .location-option, .hud-btn').forEach(btn => {
        btn.addEventListener('mouseenter', () => {
            SoundEngine.init();
            SoundEngine.hover();
        });
        btn.addEventListener('click', () => {
            SoundEngine.init();
            SoundEngine.click();
        });
    });

    // Keyboard shortcut for mute
    document.addEventListener('keydown', (e) => {
        if (e.key === 'm' || e.key === 'M') {
            SoundEngine.init();
            const muted = SoundEngine.toggleMute();
            updateMuteButton(muted);
        }
        // View toggle
        if (e.key === 'v' || e.key === 'V') {
            toggleMapView();
        }
    });

    // View toggle button
    document.getElementById('toggle-view-btn').addEventListener('click', toggleMapView);
}

function initMap() {
    // Detect mobile for touch-specific settings
    const isMobile = window.innerWidth <= 768 || ('ontouchstart' in window);

    // MapLibre GL JS initialization
    GameState.map = new maplibregl.Map({
        container: 'map',
        style: {
            version: 8,
            sources: {
                'osm': {
                    type: 'raster',
                    tiles: [CONFIG.tileUrl.replace('{s}', 'a')], // MapLibre doesn't use {s} subdomains
                    tileSize: 256,
                    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
                }
            },
            layers: [{
                id: 'osm-tiles',
                type: 'raster',
                source: 'osm',
                layout: { visibility: window.PathfindrRendererPolicy?.cinematic ? 'none' : 'visible' }
            }]
        },
        center: [CONFIG.defaultLocation.lng, CONFIG.defaultLocation.lat], // MapLibre uses [lng, lat]
        zoom: CONFIG.defaultLocation.zoom,
        maxPitch: 60,
        // Touch/interaction settings
        dragPan: { linearity: 0.28, deceleration: 2400, maxSpeed: 1200 },
        touchZoomRotate: true, // Enable pinch-to-zoom
        doubleClickZoom: !isMobile,
        dragRotate: true, // Enable rotation with right-click drag
        touchPitch: true, // Enable pitch with two-finger gesture
        cooperativeGestures: false, // Full-screen map: one finger navigates outside the captured trace.
    });

    PathfindrCity.init(GameState.map);
    PathfindrMapFrame.init(GameState.map);

    // Add navigation control (zoom + compass) - hidden on mobile
    if (!isMobile) {
        GameState.map.addControl(new maplibregl.NavigationControl({
            visualizePitch: true,
            showCompass: true
        }), 'top-right');
    }

    // Store reference for toggle functionality (MapLibre uses style layers)
    GameState.tileLayerId = 'osm-tiles';

    // Start with custom road view mode if enabled
    if (GameState.showCustomRoads) {
        document.getElementById('map-container').classList.add('custom-roads-mode');
    }

    // Layer groups not needed in MapLibre - we use canvas overlays instead
    // These are kept for compatibility but are unused
    GameState.exploredLayer = null;
    GameState.optimalLayer = null;
    GameState.userPathLayer = null;

    // Unified map change handler
    function onMapChange() {
        invalidateProjectedCaches();
        if (window.PathfindrDashboard?.updateMobileCompass) {
            window.PathfindrDashboard.updateMobileCompass();
        }
    }

    function onMapRender() {
        if(window.PathfindrRendererPolicy?.cinematic){ensureMapPresentationSync();return;}
        const isMapMoving = typeof GameState.map?.isMoving === 'function' && GameState.map.isMoving();
        const shouldMapDriveRender = !shouldUseLegacyMobileSync() && isMapMoving;
        if (!GameState.presentationDirty && !isMapMoving) return;
        ensureMapPresentationSync();

        const ctx = GameState.vizCtx;
        if (!ctx) return;

        if (GameController.animationId && !shouldMapDriveRender) {
            return;
        }

        GameController.renderCurrentPhaseFrame(ctx, 0, { advanceState: false });
    }

    // MapLibre events - includes pitch and rotate
    GameState.map.on('move', onMapChange);
    GameState.map.on('zoom', onMapChange);
    GameState.map.on('resize', onMapChange);
    GameState.map.on('pitch', onMapChange);
    GameState.map.on('rotate', onMapChange);
    GameState.map.on('render', onMapRender);
}

function initCanvases() {
    GameState.drawCanvas = document.getElementById('draw-canvas');
    GameState.drawCtx = GameState.drawCanvas.getContext('2d');

    GameState.vizCanvas = document.getElementById('viz-canvas');
    GameState.vizCtx = GameState.vizCanvas.getContext('2d');

    GameState.previewCanvas = document.getElementById('preview-canvas');
    GameState.previewCtx = GameState.previewCanvas.getContext('2d');

    // Allocate the old road context only for an explicit or automatic fallback.
    const initLegacyRoads=()=>{
        if(window.PathfindrRendererPolicy?.cinematic)return;
        if(!WebGLRenderer.initialized)GameState.useWebGL=WebGLRenderer.init();
        if(WebGLRenderer.initialized&&GameState.edgeList.length)GameState.useWebGL=WebGLRenderer.buildEdgeBuffers();
        resizeCanvases();
    };
    GameState.useWebGL=false;
    initLegacyRoads();
    window.addEventListener('pathfindr:rendererchange',initLegacyRoads);

    resizeCanvases();
    window.addEventListener('resize', resizeCanvases);
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', resizeCanvases);
    }

    const mapContainer = document.getElementById('map-container');
    if (window.ResizeObserver && mapContainer && !GameState.containerResizeObserver) {
        GameState.containerResizeObserver = new ResizeObserver(() => {
            requestPresentationSync();
        });
        GameState.containerResizeObserver.observe(mapContainer);
    }

    if (window.MutationObserver && !GameState.layoutMutationObserver) {
        const mutationTargets = [
            document.body,
            document.getElementById('results-panel'),
            document.getElementById('adsense-banner'),
        ].filter(Boolean);

        if (mutationTargets.length > 0) {
            GameState.layoutMutationObserver = new MutationObserver(() => {
                requestPresentationSync();
            });

            for (const target of mutationTargets) {
                GameState.layoutMutationObserver.observe(target, {
                    attributes: true,
                    attributeFilter: ['class', 'style'],
                    childList: true,
                    subtree: target.id === 'results-panel' || target.id === 'adsense-banner',
                });
            }
        }
    }
}

function resizeCanvases() {
    const container = document.getElementById('map-container');
    if (!container) return;

    const width = container.offsetWidth;
    const height = container.offsetHeight;
    if (!width || !height) return;

    for(const canvas of [GameState.drawCanvas,GameState.vizCanvas,GameState.previewCanvas]){
        if(canvas.width!==width)canvas.width=width;
        if(canvas.height!==height)canvas.height=height;
    }

    // Resize WebGL canvas
    if (GameState.useWebGL && WebGLRenderer.canUseWebGL) {
        WebGLRenderer.resize();
    }

    if (GameState.map?.resize) {
        GameState.map.resize();
    }

    refreshMapPresentation();
}

function refreshMapPresentation() {
    invalidateProjectedCaches();
    syncProjectedLayers(true);
}

function scheduleMapPresentationRefresh(options = {}) {
    const { watchMoveEnd = false } = options;
    const runSync = () => requestPresentationSync();

    runSync();

    if (watchMoveEnd && GameState.map?.once && typeof GameState.map.isMoving === 'function' && GameState.map.isMoving()) {
        GameState.map.once('moveend', () => runSync());
    }
}

function initEventListeners() {
    // Drawing
    GameState.drawCanvas.addEventListener('mousedown', startDrawing);
    GameState.drawCanvas.addEventListener('mousemove', draw);
    GameState.drawCanvas.addEventListener('mouseup', stopDrawing);
    GameState.drawCanvas.addEventListener('mouseleave', stopDrawing);

    // Touch
    GameState.drawCanvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    GameState.drawCanvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    GameState.drawCanvas.addEventListener('touchend', stopDrawing);

    // Prevent pinch-zoom on the game canvas (iOS gesture events)
    GameState.drawCanvas.addEventListener('gesturestart', (e) => e.preventDefault());
    GameState.drawCanvas.addEventListener('gesturechange', (e) => e.preventDefault());
    GameState.drawCanvas.addEventListener('gestureend', (e) => e.preventDefault());

    // Prevent double-tap zoom on the game canvas
    let lastTouchEnd = 0;
    GameState.drawCanvas.addEventListener('touchend', (e) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
            e.preventDefault();
        }
        lastTouchEnd = now;
    }, { passive: false });

    // Buttons with UI sounds
    document.getElementById('start-game-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        startGame();
    });
    document.getElementById('clear-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        clearUserPath();
    });
    document.getElementById('undo-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        undoLastSegment();
    });
    document.getElementById('submit-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        submitRoute();
    });
    document.getElementById('next-round-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        nextRound();
    });
    document.getElementById('play-again-btn').addEventListener('click', () => {
        SoundEngine.uiClick();
        playAgain();
    });
    document.getElementById('mute-btn').addEventListener('click', toggleMute);

    // Optional controls (may be hidden in new UI)
    const searchBtn = document.getElementById('search-btn');
    if (searchBtn) searchBtn.addEventListener('click', searchLocation);

    const centerBtn = document.getElementById('center-btn');
    if (centerBtn) centerBtn.addEventListener('click', centerOnRoute);

    const replayBtn = document.getElementById('replay-btn');
    if (replayBtn) replayBtn.addEventListener('click', replayVisualization);

    // Speed buttons (optional, may not exist in new UI)
    document.querySelectorAll('.speed-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.speed-btn').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            GameState.replaySpeed = parseFloat(e.target.dataset.speed);
        });
    });

    const locationSearch = document.getElementById('location-search');
    if (locationSearch) {
        locationSearch.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') searchLocation();
        });
    }

    // Wheel zoom passthrough
    GameState.drawCanvas.addEventListener('wheel', (e) => {
        const mapContainer = document.getElementById('map');
        const wheelEvent = new WheelEvent('wheel', {
            deltaY: e.deltaY,
            deltaX: e.deltaX,
            clientX: e.clientX,
            clientY: e.clientY,
            bubbles: true
        });
        mapContainer.dispatchEvent(wheelEvent);
    }, { passive: true });

    // Middle mouse button panning
    let middleMousePanning = false;
    let panStart = { x: 0, y: 0 };

    GameState.drawCanvas.addEventListener('mousedown', (e) => {
        if (e.button === 1) {
            e.preventDefault();
            middleMousePanning = true;
            panStart = { x: e.clientX, y: e.clientY };
            GameState.drawCanvas.style.cursor = 'grabbing';
        }
    });

    GameState.drawCanvas.addEventListener('mousemove', (e) => {
        if (middleMousePanning) {
            const dx = e.clientX - panStart.x;
            const dy = e.clientY - panStart.y;
            GameState.map.panBy([-dx, -dy], { animate: false });
            panStart = { x: e.clientX, y: e.clientY };
        }
    });

    GameState.drawCanvas.addEventListener('mouseup', (e) => {
        if (e.button === 1) {
            middleMousePanning = false;
            GameState.drawCanvas.style.cursor = '';
        }
    });

    GameState.drawCanvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
    });

    // === MOBILE UI HANDLING ===
    initMobileUI();
}

// =============================================================================
// MOBILE UI
// =============================================================================

/**
 * Initialize mobile-specific UI elements and touch handling
 */
function initMobileUI() {
    // Wire up mobile control buttons
    const mobileUndo = document.getElementById('mobile-undo-btn');
    const mobileClear = document.getElementById('mobile-clear-btn');
    const mobileMute = document.getElementById('mobile-mute-btn');

    if (mobileUndo) mobileUndo.addEventListener('click', undoLastSegment);
    if (mobileClear) mobileClear.addEventListener('click', clearUserPath);
    if (mobileMute) mobileMute.addEventListener('click', () => {
        toggleMute();
        // Sync mute state with button appearance
        mobileMute.classList.toggle('muted', GameState.isMuted);
    });

    // Sync mute state when main mute button is clicked
    const mainMute = document.getElementById('mute-btn');
    if (mainMute) {
        const originalClick = mainMute.onclick;
        mainMute.addEventListener('click', () => {
            if (mobileMute) mobileMute.classList.toggle('muted', GameState.isMuted);
        });
    }

    // Mobile overflow menu
    const menuBtn = document.getElementById('hud-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    const menuBackdrop = mobileMenu?.querySelector('.mobile-menu-backdrop');

    if (menuBtn && mobileMenu) {
        // Toggle menu
        menuBtn.addEventListener('click', () => {
            mobileMenu.classList.toggle('hidden');
        });

        // Close on backdrop click
        if (menuBackdrop) {
            menuBackdrop.addEventListener('click', () => {
                mobileMenu.classList.add('hidden');
            });
        }

        // Wire up menu items
        const menuUndo = document.getElementById('menu-undo');
        const menuClear = document.getElementById('menu-clear');
        const menuSound = document.getElementById('menu-sound');
        const menuExit = document.getElementById('menu-exit');

        if (menuUndo) {
            menuUndo.addEventListener('click', () => {
                undoLastSegment();
                mobileMenu.classList.add('hidden');
            });
        }

        if (menuClear) {
            menuClear.addEventListener('click', () => {
                clearUserPath();
                mobileMenu.classList.add('hidden');
            });
        }

        if (menuSound) {
            menuSound.addEventListener('click', () => {
                toggleMute();
                // Update sound icon text
                const iconSpan = menuSound.querySelector('.mobile-menu-icon');
                if (iconSpan) {
                    iconSpan.textContent = GameState.isMuted ? '🔇' : '🔊';
                }
                const labelSpan = menuSound.querySelector('.mobile-menu-label');
                if (labelSpan) {
                    labelSpan.textContent = GameState.isMuted ? 'Sound Off' : 'Sound On';
                }
            });
        }

        if (menuExit) {
            menuExit.addEventListener('click', () => {
                mobileMenu.classList.add('hidden');
                exitToMenu();
            });
        }
    }

    // Improved touch handling for mobile
    setupMobileTouchHandling();
}

/**
 * Sync mobile bottom bar stats with game state
 * Call this whenever stats change
 */
function updateMobileStats() {
    const mobileRound = document.getElementById('mobile-round');
    const mobileDistance = document.getElementById('mobile-distance');
    const mobileScore = document.getElementById('mobile-score');
    const mobileCityNumber = document.getElementById('mobile-city-number');
    const mobileRoundLegend = document.getElementById('mobile-round-legend');

    if (mobileRound) mobileRound.textContent = GameState.currentRound;
    if (mobileScore) mobileScore.textContent = GameState.totalScore;
    if (mobileCityNumber) mobileCityNumber.textContent = GameState.currentRound;

    // Update round progress dots
    if (mobileRoundLegend) {
        const dots = mobileRoundLegend.querySelectorAll('.mobile-round-dot');
        dots.forEach((dot, index) => {
            dot.classList.remove('completed', 'current');
            if (index < GameState.currentRound - 1) {
                dot.classList.add('completed');
            } else if (index === GameState.currentRound - 1) {
                dot.classList.add('current');
            }
        });
    }
}

/**
 * Update mobile distance display
 * @param {number} distance - Distance in km
 */
function updateMobileDistance(distance) {
    const mobileDistance = document.getElementById('mobile-distance');
    if (mobileDistance) {
        mobileDistance.textContent = distance.toFixed(2);
    }
}

/**
 * Setup path input handling on top of the MapLibre surface.
 * The draw canvas stays visual-only; clicks/touches land on the map beneath it.
 */
function setupMobileTouchHandling() {
    const canvas = GameState.drawCanvas;
    if (!canvas || !GameState.map) return;
    const inputSurface = GameState.map.getCanvasContainer();

    // Make canvas non-interactive - let pointer/touch events reach MapLibre
    canvas.style.pointerEvents = 'none';

    // Remove any old touch listeners from canvas
    canvas.removeEventListener('touchstart', handleTouchStart);
    canvas.removeEventListener('touchmove', handleTouchMove);
    canvas.removeEventListener('touchend', stopDrawing);

    // Desktop click/tap fallback via MapLibre click events
    if (!GameState.mobileClickHandlerAdded) {
        GameState.map.on('click', (e) => {
            if (!shouldHandlePathInput()) return;
            if (PathfindrTrace.mode === 'trace') return;
            if (Date.now() < GameState.suppressNextMapClickUntil) return;

            const rect = canvas.getBoundingClientRect();
            handlePathClick({
                clientX: rect.left + e.point.x,
                clientY: rect.top + e.point.y
            });

            if (window.Capacitor?.Plugins?.Haptics) {
                window.Capacitor.Plugins.Haptics.impact({ style: 'light' });
            }
        });
        GameState.mobileClickHandlerAdded = true;
    }

    if (GameState.pathPreviewHandlersAdded) return;

    inputSurface.addEventListener('mousemove', (e) => {
        if (PathfindrTrace.mode === 'trace') return;
        if (!shouldHandlePathInput()) {
            clearSnapPreview();
            return;
        }

        if ((e.buttons || 0) !== 0) {
            clearSnapPreview();
            return;
        }
        scheduleSnapPreviewFromClient(e.clientX, e.clientY, 'mouse');
    });

    inputSurface.addEventListener('mouseleave', () => {
        clearSnapPreview();
    });

    inputSurface.addEventListener('touchstart', (e) => {
        if (PathfindrTrace.mode === 'trace') return;
        if (e.touches.length !== 1 || !shouldHandlePathInput()) {
            GameState.touchPreviewActive = false;
            clearSnapPreview();
            return;
        }

        const touch = e.touches[0];
        GameState.touchPreviewActive = true;
        updateSnapPreviewFromClient(touch.clientX, touch.clientY, 'touch');
        e.preventDefault();
    }, { passive: false });

    inputSurface.addEventListener('touchmove', (e) => {
        if (PathfindrTrace.mode === 'trace') return;
        if (!GameState.touchPreviewActive || e.touches.length !== 1) {
            if (e.touches.length > 1) {
                GameState.touchPreviewActive = false;
                clearSnapPreview();
            }
            return;
        }

        const touch = e.touches[0];
        scheduleSnapPreviewFromClient(touch.clientX, touch.clientY, 'touch');
        e.preventDefault();
    }, { passive: false });

    inputSurface.addEventListener('touchend', (e) => {
        if (PathfindrTrace.mode === 'trace') return;
        if (!GameState.touchPreviewActive) {
            clearSnapPreview();
            return;
        }

        GameState.touchPreviewActive = false;
        const touch = e.changedTouches?.[0];
        if (touch && shouldHandlePathInput()) {
            GameState.suppressNextMapClickUntil = Date.now() + 400;
            const { lat, lng } = getLatLngFromClient(touch.clientX, touch.clientY);
            commitPathPoint(lat, lng);

            if (window.Capacitor?.Plugins?.Haptics) {
                window.Capacitor.Plugins.Haptics.impact({ style: 'light' });
            }
        } else {
            clearSnapPreview();
        }

        e.preventDefault();
    }, { passive: false });

    inputSurface.addEventListener('touchcancel', () => {
        GameState.touchPreviewActive = false;
        clearSnapPreview();
    }, { passive: true });

    GameState.pathPreviewHandlersAdded = true;
}

// =============================================================================
// ROAD NETWORK LOADING
// =============================================================================

const RoadNetworkCache = {
    dbName: 'pathfindr-road-cache',
    storeName: 'networks',
    schemaVersion: 1,
    dataVersion: 2,
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
    maxEntries: 8,
    openPromise: null,

    open() {
        if (!('indexedDB' in window)) return Promise.resolve(null);
        if (this.openPromise) return this.openPromise;

        this.openPromise = new Promise((resolve) => {
            const request = indexedDB.open(this.dbName, this.schemaVersion);
            request.onupgradeneeded = () => {
                const db = request.result;
                const store = db.objectStoreNames.contains(this.storeName)
                    ? request.transaction.objectStore(this.storeName)
                    : db.createObjectStore(this.storeName, { keyPath: 'key' });
                if (!store.indexNames.contains('accessedAt')) {
                    store.createIndex('accessedAt', 'accessedAt');
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => {
                console.warn('[RoadCache] IndexedDB unavailable:', request.error);
                this.openPromise = null;
                resolve(null);
            };
        });

        return this.openPromise;
    },

    createKey(bounds) {
        const round = (value) => Number(value).toFixed(4);
        const read = (methodName, propertyName) => typeof bounds[methodName] === 'function'
            ? bounds[methodName]()
            : bounds[propertyName];
        return [
            `v${this.dataVersion}`,
            round(read('getSouth', 'south')),
            round(read('getWest', 'west')),
            round(read('getNorth', 'north')),
            round(read('getEast', 'east')),
        ].join(':');
    },

    async get(key) {
        const db = await this.open();
        if (!db) return null;

        return new Promise((resolve) => {
            const transaction = db.transaction(this.storeName, 'readwrite');
            const store = transaction.objectStore(this.storeName);
            const request = store.get(key);

            request.onsuccess = () => {
                const entry = request.result;
                if (!entry || entry.version !== this.dataVersion || !entry.data?.elements) {
                    resolve(null);
                    return;
                }

                if ((Date.now() - entry.createdAt) > this.maxAgeMs) {
                    store.delete(key);
                    resolve(null);
                    return;
                }

                entry.accessedAt = Date.now();
                store.put(entry);
                resolve(entry.data);
            };
            request.onerror = () => resolve(null);
        });
    },

    async set(key, data) {
        if (!data?.elements?.length) return;
        const db = await this.open();
        if (!db) return;

        await new Promise((resolve) => {
            const transaction = db.transaction(this.storeName, 'readwrite');
            transaction.objectStore(this.storeName).put({
                key,
                version: this.dataVersion,
                createdAt: Date.now(),
                accessedAt: Date.now(),
                data,
            });
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => resolve();
            transaction.onabort = () => resolve();
        });

        await this.trim(db);
        console.log(`[RoadCache] Stored ${data.elements.length} elements for future sessions`);
    },

    async trim(db) {
        return new Promise((resolve) => {
            const transaction = db.transaction(this.storeName, 'readwrite');
            const store = transaction.objectStore(this.storeName);
            const countRequest = store.count();

            countRequest.onsuccess = () => {
                let entriesToDelete = Math.max(0, countRequest.result - this.maxEntries);
                if (entriesToDelete === 0) return;

                const cursorRequest = store.index('accessedAt').openCursor();
                cursorRequest.onsuccess = () => {
                    const cursor = cursorRequest.result;
                    if (!cursor || entriesToDelete === 0) return;
                    store.delete(cursor.primaryKey);
                    entriesToDelete--;
                    cursor.continue();
                };
            };

            transaction.oncomplete = () => resolve();
            transaction.onerror = () => resolve();
            transaction.onabort = () => resolve();
        });
    },
};

async function completeRoadNetworkLoad(data, location, source = 'network') {
    if (await processRoadData(data) === false || location!==GameState.currentCity) return;
    PathfindrPerformance.graphProcessing.source = source;

    document.getElementById('current-location').textContent = location.name;
    hideLoading();
    if (location?.name && GameState.gameMode !== 'explorer' && GameState.gameMode !== 'visualizer') {
        CityFacts.startTicker(location);
    }

    if (GameState.gameMode === 'explorer') {
        startExplorerMode();
    } else if (GameState.gameMode !== 'visualizer' && GameState.gameMode !== 'challenge') {
        showInstructions();
    }
}

async function loadRoadNetwork(location, retryCount = 0, serverIndex = 0, requestId = null) {
    if(window.PathfindrPreparedCatalog&&!location.custom){await PathfindrPreparedCatalog.resolve(location);PathfindrPreparedCatalog.frame(location);}
    const prepared=preparedLocationRoads.get(location);
    if(prepared){preparedLocationRoads.delete(location);GameState.roadLoadRequestId=(GameState.roadLoadRequestId||0)+1;return completeRoadNetworkLoad(prepared,location,'complete-reserve');}
    const bundled = window.PathfindrCityPacks?.[location.packId];
    if(bundled){GameState.roadLoadRequestId=(GameState.roadLoadRequestId||0)+1;return completeRoadNetworkLoad(bundled.roads,location,'bundled');}
    if(location.packId)throw Error('Prepared city package unavailable; live fallback is disabled.');
    if (requestId === null) {
        GameState.roadLoadRequestId = (GameState.roadLoadRequestId || 0) + 1;
        requestId = GameState.roadLoadRequestId;
    }

    if (requestId !== GameState.roadLoadRequestId) return;
    const isStale = () => requestId !== GameState.roadLoadRequestId;

    const maxRetries = 4; // More retries since we have multiple servers
    const baseDelay = 1500;
    const servers = CONFIG.overpassServers;

    // Calming loading messages
    const loadingMessages = [
        'Mapping the streets...',
        'Discovering routes...',
        'Charting the city...',
        'Building the network...'
    ];

    const retryMessages = [
        'Still working on it...',
        'Taking a moment...',
        'Almost there...',
        'Patience, pathfinder...'
    ];

    if (retryCount === 0) {
        showLoading(loadingMessages[Math.floor(Math.random() * loadingMessages.length)], false, location);
    } else {
        showLoading(retryMessages[Math.min(retryCount - 1, retryMessages.length - 1)], false, location);
    }

    // Rotate through servers on retries
    const currentServer = servers[serverIndex % servers.length];

    try {
        const bounds = GameState.map.getBounds();
        const cacheKey = RoadNetworkCache.createKey(bounds);
        const query = buildRoadNetworkQuery({
            south: bounds.getSouth(),
            west: bounds.getWest(),
            north: bounds.getNorth(),
            east: bounds.getEast(),
        });

        if (retryCount === 0) {
            const cachedData = await RoadNetworkCache.get(cacheKey);
            if (isStale()) return;
            if (cachedData) {
                console.log(`[RoadCache] Loaded ${cachedData.elements.length} elements from IndexedDB`);
                await completeRoadNetworkLoad(cachedData, location, 'cache');
                return;
            }
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 20000); // 20 second timeout

        const response = await fetch(currentServer, {
            method: 'POST',
            body: `data=${encodeURIComponent(query)}`,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (isStale()) return;
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);

        const data = await response.json();

        if (isStale()) return;
        // Validate we got actual data
        if (!data.elements || data.elements.length === 0) {
            throw new Error('No road data returned');
        }

        if (isStale()) return;
        RoadNetworkCache.set(cacheKey, data).catch((cacheError) => {
            console.warn('[RoadCache] Could not persist road data:', cacheError);
        });
        await completeRoadNetworkLoad(data, location, 'network');

    } catch (error) {
        if (isStale()) return;
        console.error(`Road network loading (server ${serverIndex + 1}, attempt ${retryCount + 1}):`, error);

        if (retryCount < maxRetries) {
            // Shorter delay, rotate servers
            const delay = baseDelay + (Math.random() * 500); // 1.5-2s with jitter
            const nextServer = (serverIndex + 1) % servers.length;

            // Calming wait messages
            const waitMessages = [
                'Trying another route...',
                'Good things take time...',
                'Preparing your adventure...',
                'One moment please...'
            ];
            showLoading(waitMessages[Math.floor(Math.random() * waitMessages.length)]);

            await new Promise(resolve => setTimeout(resolve, delay));
            if (isStale()) return;
            return loadRoadNetwork(location, retryCount + 1, nextServer, requestId);
        } else {
            // Max retries exceeded - friendly message with retry button
            showLoading(`
                <div style="text-align: center;">
                    <div style="margin-bottom: 12px; opacity: 0.8;">The map servers are busy</div>
                    <button onclick="loadRoadNetwork(GameState.currentCity, 0, ${(serverIndex + 1) % servers.length})" class="btn btn-primary" style="padding: 10px 24px; cursor: pointer;">
                        Try Again
                    </button>
                </div>
            `);
        }
    }
}

// Uniform geographic grid used by interactive snapping. The cell size is large
// enough to keep queries cheap while still narrowing dense city graphs sharply.
const RoadSpatialIndex = {
    cellSizeDeg: 0.0015,
    nodeCells: new Map(),
    edgeCells: new Map(),
    ready: false,

    clear() {
        this.nodeCells.clear();
        this.edgeCells.clear();
        this.ready = false;
    },

    getCellKey(latCell, lngCell) {
        return `${latCell}:${lngCell}`;
    },

    getCellCoords(lat, lng) {
        return {
            latCell: Math.floor(lat / this.cellSizeDeg),
            lngCell: Math.floor(lng / this.cellSizeDeg),
        };
    },

    addToCell(cells, key, value) {
        let bucket = cells.get(key);
        if (!bucket) {
            bucket = [];
            cells.set(key, bucket);
        }
        bucket.push(value);
    },

    build() {
        this.clear();
        const validNodes = GameState.debug.largestComponentNodes;

        for (const [nodeId, pos] of GameState.nodes) {
            if (pos?.virtual) continue;
            if (validNodes instanceof Set && !validNodes.has(nodeId)) continue;
            const { latCell, lngCell } = this.getCellCoords(pos.lat, pos.lng);
            this.addToCell(this.nodeCells, this.getCellKey(latCell, lngCell), nodeId);
        }

        for (const edge of GameState.edgeList) {
            if (validNodes instanceof Set && (!validNodes.has(edge.from) || !validNodes.has(edge.to))) continue;

            const minLat = Math.min(edge.fromPos.lat, edge.toPos.lat);
            const maxLat = Math.max(edge.fromPos.lat, edge.toPos.lat);
            const minLng = Math.min(edge.fromPos.lng, edge.toPos.lng);
            const maxLng = Math.max(edge.fromPos.lng, edge.toPos.lng);
            const minCell = this.getCellCoords(minLat, minLng);
            const maxCell = this.getCellCoords(maxLat, maxLng);

            for (let latCell = minCell.latCell; latCell <= maxCell.latCell; latCell++) {
                for (let lngCell = minCell.lngCell; lngCell <= maxCell.lngCell; lngCell++) {
                    this.addToCell(this.edgeCells, this.getCellKey(latCell, lngCell), edge);
                }
            }
        }

        this.ready = true;
    },

    getCellRange(lat, lng, radiusMeters) {
        const metersPerDegLat = 111320;
        const metersPerDegLng = Math.max(1, metersPerDegLat * Math.cos(lat * Math.PI / 180));
        const latRadius = radiusMeters / metersPerDegLat;
        const lngRadius = radiusMeters / metersPerDegLng;
        return {
            min: this.getCellCoords(lat - latRadius, lng - lngRadius),
            max: this.getCellCoords(lat + latRadius, lng + lngRadius),
        };
    },

    query(cells, lat, lng, radiusMeters) {
        if (!this.ready) return null;
        const range = this.getCellRange(lat, lng, radiusMeters);
        const matches = new Set();

        for (let latCell = range.min.latCell; latCell <= range.max.latCell; latCell++) {
            for (let lngCell = range.min.lngCell; lngCell <= range.max.lngCell; lngCell++) {
                const bucket = cells.get(this.getCellKey(latCell, lngCell));
                if (!bucket) continue;
                for (const value of bucket) matches.add(value);
            }
        }

        return Array.from(matches);
    },

    queryNodeIds(lat, lng, radiusMeters) {
        return this.query(this.nodeCells, lat, lng, radiusMeters);
    },

    queryEdges(lat, lng, radiusMeters) {
        return this.query(this.edgeCells, lat, lng, radiusMeters);
    },
};

const PathfindrPerformance = window.PathfindrPerformance = window.PathfindrPerformance || {
    graphProcessing: null,
    endpointSelection: null,
};

function calculateRoadNetworkBounds() {
    const validNodes = GameState.debug.largestComponentNodes;
    let south = Infinity;
    let west = Infinity;
    let north = -Infinity;
    let east = -Infinity;

    for (const [nodeId, pos] of GameState.nodes) {
        if (pos?.virtual) continue;
        if (validNodes instanceof Set && !validNodes.has(nodeId)) continue;
        south = Math.min(south, pos.lat);
        west = Math.min(west, pos.lng);
        north = Math.max(north, pos.lat);
        east = Math.max(east, pos.lng);
    }

    if (![south, west, north, east].every(Number.isFinite)) return null;
    return {
        south,
        west,
        north,
        east,
        centerLat: (south + north) * 0.5,
        centerLng: (west + east) * 0.5,
    };
}

async function processRoadData(data) {
    const preparationStartedAt = performance.now();
    const city = GameState.currentCity, request = GameState.roadLoadRequestId, selection = lobbySelectionVersion;
    const preparationId = GameState.roadGraphPreparationId = (GameState.roadGraphPreparationId || 0) + 1;
    const prepared = await PathfindrRoadGraph.take(data);
    if (preparationId !== GameState.roadGraphPreparationId || city !== GameState.currentCity || request !== GameState.roadLoadRequestId || selection !== lobbySelectionVersion) return false;
    window.PathfindrArchive?.graph(data, GameState.currentCity);
    const preparationMs = performance.now() - preparationStartedAt;
    const processStartedAt = performance.now();
    const stages = {}; let stageStart = processStartedAt;
    const mark = name => {const now = performance.now(); stages[name] = now - stageStart; stageStart = now;};
    cancelEndpointPrecompute();
    GameState.roadGraphVersion++;
    GameState.endpointSelection.preparedRounds.clear();
    GameState.endpointSelection.currentPreparedRoute = null;
    GameState.endpointSelection.recentRoutes = [];
    GameState.nodes = prepared.nodes;
    GameState.edges = prepared.edges;
    GameState.edgeList = prepared.edgeList;
    GameState.edgeLookup = prepared.edgeLookup;
    GameState.virtualNodeIds.clear();
    GameState.previewRouteCache.clear();
    RoadSpatialIndex.clear();
    clearScreenSpaceTransientEffects();

    // Commit the worker result only after request/city validation. No partial graph is published.
    Object.assign(GameState.debug, prepared.debug);
    PathfindrRoadMotion.adopt(GameState.edgeList, prepared.junctions);
    AmbientViz.initParticlePool();
    RoadSpatialIndex.nodeCells = prepared.nodeCells;
    RoadSpatialIndex.edgeCells = prepared.edgeCells;
    RoadSpatialIndex.ready = true;
    GameState.roadNetworkBounds = prepared.bounds;
    mark('commit');

    // Invalidate all projected caches - new road data loaded
    invalidateProjectedCaches();

    mark('invalidate');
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

    mark('legacyBuffers');
    // Draw road network if custom view is enabled
    if (GameState.showCustomRoads) {
        drawRoadNetwork();
    }

    mark('initialDraw');
    PathfindrPerformance.graphProcessing = {
        stages,
        preparationMs,
        preparationSource: PathfindrRoadGraph.stats.source,
        workerComputeMs: PathfindrRoadGraph.stats.workMs,
        workerSendMs: PathfindrRoadGraph.stats.sendMs,
        durationMs: performance.now() - processStartedAt,
        nodes: GameState.nodes.size,
        edges: GameState.edgeList.length,
        indexedNodeCells: RoadSpatialIndex.nodeCells.size,
        indexedEdgeCells: RoadSpatialIndex.edgeCells.size,
    };
    if (GameState.currentCity) await PathfindrCity.load(GameState.currentCity, GameState.edgeList, data);
    if (preparationId !== GameState.roadGraphPreparationId || city !== GameState.currentCity || request !== GameState.roadLoadRequestId || selection !== lobbySelectionVersion) return false;
    await window.PathfindrCinemaModuleReady;
    if (window.PathfindrRendererPolicy?.cinematic) await window.PathfindrCinemaGame?.whenPrepared?.();
    if (preparationId !== GameState.roadGraphPreparationId || city !== GameState.currentCity || request !== GameState.roadLoadRequestId || selection !== lobbySelectionVersion) return false;
    console.log(
        `[Performance] Processed ${GameState.nodes.size} nodes and ${GameState.edgeList.length} edges in ` +
        `${PathfindrPerformance.graphProcessing.durationMs.toFixed(1)}ms commit; ${preparationMs.toFixed(1)}ms preparation`
    );
    return true;
}

// =============================================================================
// GAME FLOW
// =============================================================================

async function startGame() {
    if (GameState.gameStarted||window.PathfindrRanked?.starting) return;
    await PathfindrRanked.start(GameState.currentCity);
    if(GameState.gameMode==='competitive')requestVisualizerFullscreen();
    document.getElementById('fullscreen-btn')?.classList.remove('hidden');
    window.PathfindrSharedGame?.clear();
    SoundEngine.init();
    GameHaptics.init();
    // Old ambient drone removed - using wav files now
    hideInstructions();
    GameState.gameStarted = true;
    disableDrawing();
    GameController.enterPhase(GamePhase.IDLE);
    GameController.startLoop();
    try {
        if (!await prepareAndApplyEndpoints()) return;
    } catch (error) {
        console.error('[First round preparation]', error);
        if (GameController.phase !== GamePhase.IDLE) return;
        GameState.gameStarted = false;
        showInstructions();
        return;
    }
    await PathfindrRanked.begin(GameState.currentRound);
    enableDrawing();
    GameController.enterPhase(GamePhase.PLAYING);
    scheduleNextRoundEndpointPrecompute();

    // Give the next city the full session to prepare, not only the final rounds.
    if(GameState.gameMode==='competitive'&&GameState.continuousPlay.enabled&&GameState.locationMode!=='local')preloadNextCity();

    // Initialize AmbientViz particles (loop handled by GameController)
    AmbientViz.start();
    if (GameState.currentCity?.name) {
        CityFacts.startTicker(GameState.currentCity);
    }

    // Analytics: Track game start and first round
    if (typeof PathfindrAnalytics !== 'undefined') {
        const cityName = GameState.currentCity?.name || 'Unknown';
        PathfindrAnalytics.trackGameStart(GameState.locationMode, cityName);
        PathfindrAnalytics.trackRoundStart(1, cityName);
        PathfindrAnalytics.trackTimeBasedEvent();
    }
}

async function nextRound() {
    if (GameState.roundTransitionInFlight) return;
    GameState.roundTransitionInFlight = true;

    try {
        await window.PathfindrRanked?.settle();
        if(window.PathfindrSharedGame?.active()){await PathfindrSharedGame.next();return;}
        // The completed-round counter is global to free solo play, rather than
        // restarting at each five-round city. Claim the cadence after the
        // player has seen their recap and before the next route begins.
        const shouldShowAd = typeof PathfindrAds !== 'undefined' &&
                             PathfindrAds.takeInterstitialDue();

        hideResults();
        GameController.enterPhase(GamePhase.IDLE);

        // Show interstitial ad if configured for this round
        if (shouldShowAd) {
            await PathfindrAds.showInterstitial();
        }

        if(GameState.currentRound>=CONFIG.totalRounds&&GameState.continuousPlay.enabled){
            await transitionToNextCity();
            return;
        }

        clearVisualization();
        clearUserPath();

        // Reset comparison bars for next round
        const userBar = document.getElementById('user-bar');
        const optimalBar = document.getElementById('optimal-bar');
        if (userBar) userBar.style.width = '0%';
        if (optimalBar) optimalBar.style.width = '0%';

        // Reset round score display
        const roundScore = document.getElementById('round-score');
        if (roundScore) roundScore.textContent = '0';

        // Reset ambient visuals for new round
        AmbientViz.reset();
        scheduleMapPresentationRefresh();

        if (GameState.currentRound < CONFIG.totalRounds) {
            GameState.currentRound++;
            updateRoundDisplay();

            // Trigger preload earlier (round 2) if continuous play is enabled
            if (GameState.currentRound === 2 && GameState.continuousPlay.enabled) {
                preloadNextCity();
            }

            // Prepared routes activate immediately; a cold route yields between search batches.
            if (!await prepareAndApplyEndpoints()) return;
            await PathfindrRanked.begin(GameState.currentRound);
            enableDrawing();
            GameController.enterPhase(GamePhase.PLAYING);
            scheduleNextRoundEndpointPrecompute();

            // Analytics: Track round start for rounds 2-5
            if (typeof PathfindrAnalytics !== 'undefined') {
                PathfindrAnalytics.trackRoundStart(GameState.currentRound, GameState.currentCity?.name || 'Unknown');
            }
        } else {
            // End of 5 rounds - check for continuous play
            if (GameState.continuousPlay.enabled) {
                await transitionToNextCity();
            } else {
                showGameOver();
                AmbientViz.stop();
            }
        }
    } catch(error) {
        console.error('[Next round]',error);
        document.getElementById('city-transition')?.classList.add('hidden');
        if(GameState.gameStarted&&GameController.phase!==GamePhase.MENU){
            GameController.enterPhase(GamePhase.RESULTS);showResults();
            document.getElementById('next-round-btn').querySelector('span').textContent='Retry next city';
            showToast('Next city is not ready yet. Your result is saved—tap Retry next city.',6000);
        }
    } finally {
        GameState.roundTransitionInFlight = false;
    }
}

function playAgain() {
    window.PathfindrSharedGame?.clear();
    window.PathfindrCollections?.beginRound(1, true);
    cancelEndpointPrecompute();
    GameState.endpointSelection.preparedRounds.clear();
    GameState.endpointSelection.currentPreparedRoute = null;
    hideGameOver();
    GameState.currentRound = 1;
    GameState.totalScore = 0;
    GameState.roundScores = []; // Reset round history
    GameState.gameStarted = false;
    updateScoreDisplay();
    clearRoundLegend();
    updateRoundDisplay();
    clearVisualization();
    clearUserPath();

    // Reset comparison bars
    const userBar = document.getElementById('user-bar');
    const optimalBar = document.getElementById('optimal-bar');
    if (userBar) userBar.style.width = '0%';
    if (optimalBar) optimalBar.style.width = '0%';

    // Reset ambient visuals
    AmbientViz.stop();
    AmbientViz.reset();

    // Clear persistent round history
    RoundHistory.clear();

    // Reset game mode to competitive
    GameState.gameMode = 'competitive';

    // Reset continuous play state and remove HUD indicator
    disableContinuousPlay();
    removeContinuousHUD();

    // Show mode selector for new game
    showModeSelector();
}

function getEndpointPairKey(startNode, endNode) {
    return String(startNode) < String(endNode)
        ? `${startNode}|${endNode}`
        : `${endNode}|${startNode}`;
}

function getRouteEdgeSignature(path = []) {
    const edgeKeys = new Set();
    for (let i = 1; i < path.length; i++) {
        edgeKeys.add(getCanonicalEdgeKey(path[i - 1], path[i]));
    }
    return edgeKeys;
}

function getRouteContainmentOverlap(edgeKeysA, edgeKeysB) {
    if (!edgeKeysA?.size || !edgeKeysB?.size) return 0;
    const smaller = edgeKeysA.size <= edgeKeysB.size ? edgeKeysA : edgeKeysB;
    const larger = smaller === edgeKeysA ? edgeKeysB : edgeKeysA;
    let shared = 0;
    for (const edgeKey of smaller) {
        if (larger.has(edgeKey)) shared++;
    }
    return shared / smaller.size;
}

function rememberAppliedRoute(candidate) {
    const path = candidate?.preparedRoute?.path || [];
    if (path.length < 2) return;

    const routeRecord = {
        pairKey: getEndpointPairKey(candidate.startNode, candidate.endNode),
        edgeKeys: getRouteEdgeSignature(path),
        startPos: candidate.startPos || GameState.nodes.get(candidate.startNode),
        endPos: candidate.endPos || GameState.nodes.get(candidate.endNode),
        round: GameState.currentRound,
    };

    const recentRoutes = GameState.endpointSelection.recentRoutes || [];
    GameState.endpointSelection.recentRoutes = [...recentRoutes.slice(-3), routeRecord];
}

function applyEndpointCandidate(candidate, options = {}) {
    const { deferMarkerPlacement = true, markerDelayMs = 100, adjustViewport = true } = options;
    if (!candidate || !GameState.nodes.has(candidate.startNode) || !GameState.nodes.has(candidate.endNode)) {
        return false;
    }

    GameState.startNode = candidate.startNode;
    GameState.endNode = candidate.endNode;
    GameState.endpointSelection.currentPreparedRoute = candidate.preparedRoute ? {
        ...candidate.preparedRoute,
        startNode: candidate.startNode,
        endNode: candidate.endNode,
        graphVersion: GameState.roadGraphVersion,
    } : null;
    const recentBearings = GameState.endpointSelection.recentBearings || [];
    GameState.endpointSelection.recentBearings = [
        ...recentBearings.slice(-3),
        candidate.bearing,
    ];

    const startPos = GameState.nodes.get(GameState.startNode);
    const endPos = GameState.nodes.get(GameState.endNode);
    const bounds = [
        [Math.min(startPos.lng, endPos.lng), Math.min(startPos.lat, endPos.lat)],
        [Math.max(startPos.lng, endPos.lng), Math.max(startPos.lat, endPos.lat)]
    ];

    if (adjustViewport) {
        GameState.map.resize();
        void PathfindrRouteCamera.frame({map:GameState.map,points:[startPos,endPos],padding:getRouteCameraPadding()});
        scheduleMapPresentationRefresh({ watchMoveEnd: true });
    } else {
        scheduleMapPresentationRefresh();
    }

    if (deferMarkerPlacement) {
        setTimeout(() => {
            placeMarkers();
            scheduleMapPresentationRefresh();
        }, markerDelayMs);
    } else {
        placeMarkers();
        scheduleMapPresentationRefresh();
    }

    rememberAppliedRoute(candidate);
    console.log(
        `[RouteDiversity] Round ${GameState.currentRound} pair ` +
        `${getEndpointPairKey(candidate.startNode, candidate.endNode)} ` +
        `overlap ${Math.round((candidate.routeOverlap || 0) * 100)}%`
    );

    return true;
}

function selectRandomEndpoints(options = {}) {
    const selection = createEndpointSelection(options);
    let step;
    do { step = selection.next(); } while (!step.done);
    return step.value;
}

function* createEndpointSelection(options = {}) {
    const selectionStartedAt = performance.now();
    const {
        applySelection = true,
        preselectedCandidate = null,
        roundOverride = null,
    } = options;
    const selectionRound = roundOverride || GameState.currentRound || 1;
    const ranked=window.PathfindrRanked?.candidate(selectionRound);
    if(ranked){if(applySelection)applyEndpointCandidate(ranked,options);return ranked;}

    if (preselectedCandidate && applySelection && PathfindrEndpointRules.safe(preselectedCandidate.startNode,GameState) && PathfindrEndpointRules.safe(preselectedCandidate.endNode,GameState)) {
        const applied = applyEndpointCandidate(preselectedCandidate, options);
        if (applied) {
            PathfindrPerformance.endpointSelection = {
                durationMs: performance.now() - selectionStartedAt,
                routeSearches: 0,
                candidatePoolSize: 1,
                round: selectionRound,
                source: 'prepared',
                routeOverlap: preselectedCandidate.routeOverlap || 0,
                endpointNovelty: preselectedCandidate.endpointNovelty || 0,
            };
            console.log(`[Performance] Applied prepared round ${selectionRound} endpoints in ` +
                `${PathfindrPerformance.endpointSelection.durationMs.toFixed(1)}ms ` +
                `(overlap ${(PathfindrPerformance.endpointSelection.routeOverlap * 100).toFixed(0)}%)`);
            return preselectedCandidate;
        }
    }

    // Only use nodes from the largest connected component to ensure paths exist
    const largestComponentNodes = GameState.debug.largestComponentNodes;
    const nodeIds = [];
    const pool = largestComponentNodes?.size ? largestComponentNodes : GameState.nodes.keys();
    let poolWork = 0;
    for (const nodeId of pool) {
        if (PathfindrEndpointRules.safe(nodeId,GameState)) nodeIds.push(nodeId);
        if (++poolWork % 256 === 0) yield;
    }

    if (nodeIds.length < 2) {
        console.error('Not enough nodes!');
        return;
    }

    // Endpoint selection must use stable graph bounds. The live map camera is
    // fitted to each route and would otherwise make later rounds search inside
    // the previous route's viewport.
    const graphBounds = GameState.roadNetworkBounds;
    const mapBounds = GameState.map.getBounds();
    const centerLat = graphBounds?.centerLat ?? mapBounds.getCenter().lat;
    const centerLng = graphBounds?.centerLng ?? mapBounds.getCenter().lng;
    const boundsWidth = graphBounds
        ? graphBounds.east - graphBounds.west
        : mapBounds.getEast() - mapBounds.getWest();
    const boundsHeight = graphBounds
        ? graphBounds.north - graphBounds.south
        : mapBounds.getNorth() - mapBounds.getSouth();

    const vizSpan = GameState.gameMode === 'visualizer' ? (window.PathfindrVisualizerStudio?.getConfig?.()?.span || 'citywide') : null;
    const marginFrac = vizSpan === 'citywide' ? 0.495 : 0.46;
    const eligibleNodes = [];
    for (const nodeId of nodeIds) {
        const pos = GameState.nodes.get(nodeId);
        if (pos && Math.abs(pos.lat - centerLat) < boundsHeight * marginFrac && Math.abs(pos.lng - centerLng) < boundsWidth * marginFrac) eligibleNodes.push(nodeId);
        if (++poolWork % 256 === 0) yield;
    }

    const nodesToUse = eligibleNodes.length >= 20 ? eligibleNodes : nodeIds;

    // Scale distance based on round number (round 1 = short, round 5 = epic cityscape)
    // EXCEPTION: Visualizer mode uses Studio span (City-Wide edge-to-edge by default)
    let scale;
    if (GameState.gameMode === 'visualizer') {
        const diagKm = haversineDistance(
            centerLat - boundsHeight / 2,
            centerLng - boundsWidth / 2,
            centerLat + boundsHeight / 2,
            centerLng + boundsWidth / 2
        );
        if (vizSpan === 'neighborhood') {
            scale = { min: 1.2, max: 2.6 };
        } else {
            scale = { min: Math.max(2.4, diagKm * 0.55), max: Math.max(6.2, diagKm * 0.96) };
        }
    } else {
        const distanceScales = [
            { min: 0.3, max: 0.6 },   // Round 1: warm up (~3-6 blocks)
            { min: 0.5, max: 1.0 },   // Round 2: getting comfortable
            { min: 1.0, max: 2.0 },   // Round 3: neighborhood scale
            { min: 2.0, max: 3.5 },   // Round 4: cross-neighborhood
            { min: 3.0, max: 6.0 }    // Round 5: epic cityscape (~quarter city)
        ];
        scale = distanceScales[Math.min(selectionRound - 1, 4)];
    }

    const spanKm=Math.hypot(haversineDistance(centerLat,centerLng,centerLat+boundsHeight,centerLng),haversineDistance(centerLat,centerLng,centerLat,centerLng+boundsWidth));
    if(GameState.gameMode!=='visualizer'){scale={...scale};scale.max=Math.min(scale.max,spanKm*.68);scale.min=Math.min(scale.min,scale.max*.6);}
    const context=window.PathfindrCityPacks?.[GameState.currentCity?.packId]?.contextRoads;
    if(context&&vizSpan!=='citywide'){scale={...scale,max:Math.min(scale.max,context.radiusMeters*.0004)};scale.min=Math.min(scale.min,scale.max*.55);}
    else if(vizSpan==='citywide'){scale={min:Math.max(1.8,spanKm*.52),max:Math.max(3.6,spanKm*.92)};}
    const cityKey = GameState.currentCity?.name || 'default';
    if (GameState.endpointSelection.cityKey !== cityKey) {
        GameState.endpointSelection.cityKey = cityKey;
        GameState.endpointSelection.recentBearings = [];
        GameState.endpointSelection.recentRoutes = [];
    }

    const getUndirectedBearing = (startPos, endPos) => {
        const lat1 = startPos.lat * Math.PI / 180;
        const lat2 = endPos.lat * Math.PI / 180;
        const deltaLng = (endPos.lng - startPos.lng) * Math.PI / 180;
        const y = Math.sin(deltaLng) * Math.cos(lat2);
        const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);
        const raw = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
        return raw >= 180 ? raw - 180 : raw;
    };

    const getAngularDifference = (a, b) => {
        const diff = Math.abs(a - b) % 180;
        return diff > 90 ? 180 - diff : diff;
    };

    const recentBearings = GameState.endpointSelection.recentBearings || [];
    const recentRoutes = GameState.endpointSelection.recentRoutes || [];
    const idealDistance = (scale.min + scale.max) * 0.5;
    const minBalance = selectionRound >= 3 ? 0.26 : 0.18;
    const minAngleDelta = recentBearings.length > 0 ? (selectionRound >= 3 ? 28 : 20) : 0;
    const routeShapePool = [];
    const routeShapeCache = new Map();
    let routeSearchCount = 0;

    const getEndpointNovelty = (startPos, endPos) => {
        if (recentRoutes.length === 0) return 1;
        const noveltyTargetKm = Math.max(0.35, scale.min * 0.65);
        let closestAverageKm = Infinity;

        for (const previous of recentRoutes) {
            if (!previous.startPos || !previous.endPos) continue;
            const sameDirection = (
                haversineDistance(startPos.lat, startPos.lng, previous.startPos.lat, previous.startPos.lng) +
                haversineDistance(endPos.lat, endPos.lng, previous.endPos.lat, previous.endPos.lng)
            ) * 0.5;
            const reverseDirection = (
                haversineDistance(startPos.lat, startPos.lng, previous.endPos.lat, previous.endPos.lng) +
                haversineDistance(endPos.lat, endPos.lng, previous.startPos.lat, previous.startPos.lng)
            ) * 0.5;
            closestAverageKm = Math.min(closestAverageKm, sameDirection, reverseDirection);
        }

        return Math.min(1, closestAverageKm / noveltyTargetKm);
    };

    const rememberRouteCandidate = (candidate) => {
        routeShapePool.push(candidate);
        routeShapePool.sort((a, b) => b.score - a.score);
        if (routeShapePool.length > 20) routeShapePool.length = 20;
    };

    const getRouteShapeMetrics = function* (candidate) {
        const cached = routeShapeCache.get(candidate);
        if (cached) return cached;

        routeSearchCount++;
        const path = (yield* createAStarSearch(candidate.startNode, candidate.endNode, { trackExplored: false, excludeVirtual: true, yieldEvery: 32 })).path;
        if (!path || path.length < 2) {
            const result = {
                path,
                score: -10,
                turnScore: 0,
                routeBalance: 0,
                straightness: 1,
                maxRouteOverlap: 1,
            };
            routeShapeCache.set(candidate, result);
            return result;
        }

        let minLat = Infinity;
        let maxLat = -Infinity;
        let minLng = Infinity;
        let maxLng = -Infinity;
        let previousBearing = null;
        let meaningfulTurns = 0;

        for (let i = 0; i < path.length; i++) {
            const pos = GameState.nodes.get(path[i]);
            if (!pos) continue;
            minLat = Math.min(minLat, pos.lat);
            maxLat = Math.max(maxLat, pos.lat);
            minLng = Math.min(minLng, pos.lng);
            maxLng = Math.max(maxLng, pos.lng);

            if (i > 0) {
                const prev = GameState.nodes.get(path[i - 1]);
                if (!prev) continue;
                const bearing = getUndirectedBearing(prev, pos);
                if (previousBearing !== null) {
                    const turn = getAngularDifference(previousBearing, bearing);
                    if (turn >= 24) meaningfulTurns++;
                }
                previousBearing = bearing;
            }
        }

        const routeLatKm = haversineDistance(minLat, minLng, maxLat, minLng);
        const routeLngKm = haversineDistance(minLat, minLng, minLat, maxLng);
        const routeDominant = Math.max(routeLatKm, routeLngKm, 0.001);
        const routeBalance = Math.min(routeLatKm, routeLngKm) / routeDominant;
        const routedDistance = calculateNodePathDistance(path);
        const directDistance = haversineDistance(
            candidate.startPos.lat,
            candidate.startPos.lng,
            candidate.endPos.lat,
            candidate.endPos.lng
        );
        const straightness = directDistance / Math.max(routedDistance, 0.001);
        const turnScore = Math.min(meaningfulTurns / 3, 1);
        const routeBalanceScore = Math.min(routeBalance / 0.34, 1);
        const straightnessScore = straightness > 0.92
            ? Math.max(0, (1 - straightness) / 0.08)
            : Math.min(straightness / 0.58, 1);
        const pathEdges = getRouteEdgeSignature(path);
        const maxRouteOverlap = recentRoutes.reduce((maxOverlap, previous) => {
            return Math.max(maxOverlap, getRouteContainmentOverlap(pathEdges, previous.edgeKeys));
        }, 0);

        const result = {
            path,
            score: (turnScore * 2.4) + (routeBalanceScore * 1.8) + (straightnessScore * 1.2),
            turnScore,
            routeBalance,
            straightness,
            maxRouteOverlap,
        };
        routeShapeCache.set(candidate, result);
        return result;
    };

    let bestQualified = null;
    let bestFallback = null;
    let minDistance = scale.min;
    let maxDistance = scale.max;

    for (let wave = 0; wave < 3; wave++) {
        const samples = 160;

        for (let attempt = 0; attempt < samples; attempt++) {
            if (attempt % 32 === 0) yield;
            const startIdx = Math.floor(Math.random() * nodesToUse.length);
            let endIdx;
            do {
                endIdx = Math.floor(Math.random() * nodesToUse.length);
            } while (endIdx === startIdx);

            const startNode = nodesToUse[startIdx];
            const endNode = nodesToUse[endIdx];
            const pairKey = getEndpointPairKey(startNode, endNode);
            if (recentRoutes.some((route) => route.pairKey === pairKey)) continue;

            const startPos = GameState.nodes.get(startNode);
            const endPos = GameState.nodes.get(endNode);
            if (!startPos || !endPos) continue;
            if(vizSpan!=='citywide'&&!PathfindrFramingPolicy.fits(window.PathfindrCityPacks?.[GameState.currentCity?.packId]?.contextRoads,[startPos,endPos]))continue;
            if(!PathfindrEndpointRules.separation(startPos,endPos,recentRoutes,haversineDistance,Math.min(.25,Math.max(.12,spanKm*.055))))continue;

            const dist = haversineDistance(startPos.lat, startPos.lng, endPos.lat, endPos.lng);
            if (dist < minDistance || dist > maxDistance) continue;

            const latKm = haversineDistance(startPos.lat, startPos.lng, endPos.lat, startPos.lng);
            const lngKm = haversineDistance(startPos.lat, startPos.lng, startPos.lat, endPos.lng);
            const dominantAxis = Math.max(latKm, lngKm, 0.001);
            const minorAxis = Math.min(latKm, lngKm);
            const balance = minorAxis / dominantAxis;
            const componentRatio = minorAxis / Math.max(dist, 0.001);
            const bearing = getUndirectedBearing(startPos, endPos);
            const angleDelta = recentBearings.length > 0
                ? Math.min(...recentBearings.map((prev) => getAngularDifference(prev, bearing)))
                : 90;

            const distanceScore = 1 - Math.min(Math.abs(dist - idealDistance) / Math.max(idealDistance, 0.001), 1);
            const balanceScore = Math.min(balance / 0.45, 1);
            const angleScore = Math.min(angleDelta / 45, 1);
            const componentScore = Math.min(componentRatio / 0.34, 1);
            const endpointNovelty = getEndpointNovelty(startPos, endPos);
            const score = (distanceScore * 1.1) + (balanceScore * 1.9) + (angleScore * 1.4) +
                (componentScore * 1.6) + (endpointNovelty * 1.8);

            const candidate = {
                startNode,
                endNode,
                startPos,
                endPos,
                bearing,
                score,
                balance,
                angleDelta,
                componentRatio,
                endpointNovelty,
            };
            const qualifies = balance >= minBalance && componentRatio >= 0.16 && angleDelta >= minAngleDelta;
            rememberRouteCandidate(candidate);

            if (qualifies && (!bestQualified || candidate.score > bestQualified.score)) {
                bestQualified = candidate;
            }

            if (!bestFallback || candidate.score > bestFallback.score) {
                bestFallback = candidate;
            }
        }

        if (bestQualified) break;
        minDistance *= 0.85;
        maxDistance *= 1.1;
    }

    const selected = bestQualified || bestFallback;
    const shapeCandidates = routeShapePool.length > 0 ? routeShapePool : [selected].filter(Boolean);
    let shapedSelected = null;

    for (const candidate of shapeCandidates) {
        const shape = yield* getRouteShapeMetrics(candidate);
        const shapedScore = candidate.score + shape.score +
            ((1 - shape.maxRouteOverlap) * 2.8) + (candidate.endpointNovelty * 1.2);
        const shapeQualifies = shape.path?.length >= 4
            && shape.turnScore >= 0.34
            && shape.routeBalance >= 0.18
            && shape.straightness < 0.94
            && shape.maxRouteOverlap <= 0.58;

        if (shapeQualifies && (!shapedSelected || shapedScore > shapedSelected.shapedScore)) {
            shapedSelected = { ...candidate, shapedScore, routeOverlap: shape.maxRouteOverlap };
        }
    }

    if (!shapedSelected) {
        const fallbackSelections = [];
        for (const candidate of shapeCandidates) {
            const shape = yield* getRouteShapeMetrics(candidate);
            const shapedScore = candidate.score + shape.score +
                ((1 - shape.maxRouteOverlap) * 3.2) + (candidate.endpointNovelty * 1.2);
            fallbackSelections.push({
                ...candidate,
                shapedScore,
                routeOverlap: shape.maxRouteOverlap,
            });
        }

        const meaningfullyDifferent = fallbackSelections.filter((candidate) => candidate.routeOverlap <= 0.78);
        const fallbackPool = meaningfullyDifferent.length > 0 ? meaningfullyDifferent : fallbackSelections;
        for (const candidate of fallbackPool) {
            if (!shapedSelected || candidate.shapedScore > shapedSelected.shapedScore) {
                shapedSelected = candidate;
            }
        }
    }

    let finalSelected = shapedSelected || selected;
    if (!finalSelected) {
        console.error('Failed to find endpoint pair!');
        return;
    }

    // Preserve the full visualization result so submit and future-round activation
    // do not need to run A* again on the interaction path.
    const preparedRoute = yield* createAStarSearch(finalSelected.startNode, finalSelected.endNode, { excludeVirtual: true, yieldEvery: 32 });
    routeSearchCount++;
    finalSelected = { ...finalSelected, preparedRoute };

    if (applySelection) {
        applyEndpointCandidate(finalSelected, options);
    }

    PathfindrPerformance.endpointSelection = {
        durationMs: performance.now() - selectionStartedAt,
        routeSearches: routeSearchCount,
        candidatePoolSize: shapeCandidates.length,
        round: selectionRound,
        source: applySelection ? 'foreground' : 'background',
        routeOverlap: finalSelected.routeOverlap || 0,
        endpointNovelty: finalSelected.endpointNovelty || 0,
    };
    console.log(
        `[Performance] Selected round endpoints with ${routeSearchCount} route searches in ` +
        `${PathfindrPerformance.endpointSelection.durationMs.toFixed(1)}ms ` +
        `(overlap ${(PathfindrPerformance.endpointSelection.routeOverlap * 100).toFixed(0)}%)`
    );
    return finalSelected;
}

async function prepareAndApplyEndpoints() {
    cancelEndpointPrecompute();
    const graph = GameState.roadGraphVersion, round = GameState.currentRound, city = GameState.currentCity;
    const valid = () => GameController.phase === GamePhase.IDLE && GameState.roadGraphVersion === graph &&
        GameState.currentRound === round && GameState.currentCity === city;
    const cached = takePreparedEndpointCandidate(round);
    if (cached) {applyEndpointCandidate(cached); return true;}
    const job = PathfindrWorkQueue.run(createEndpointSelection({applySelection: false}), {valid, budgetMs: 3});
    GameState.endpointSelection.selectionJob = job;
    try {
        const candidate = await job;
        if (!candidate || !valid()) return false;
        applyEndpointCandidate(candidate);
        return true;
    } finally {
        if (GameState.endpointSelection.selectionJob === job) GameState.endpointSelection.selectionJob = null;
    }
}

function cancelEndpointPrecompute() {
    const endpointState = GameState.endpointSelection;
    endpointState.selectionJob?.cancel();
    endpointState.selectionJob = null;
    endpointState.backgroundJob?.cancel();
    endpointState.backgroundJob = null;
    if (endpointState.idlePrecomputeId === null) return;

    if (endpointState.idlePrecomputeKind === 'idle' && typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(endpointState.idlePrecomputeId);
    } else {
        clearTimeout(endpointState.idlePrecomputeId);
    }

    endpointState.idlePrecomputeId = null;
    endpointState.idlePrecomputeKind = null;
}

function scheduleNextRoundEndpointPrecompute() {
    cancelEndpointPrecompute();
    if (GameState.gameMode !== 'competitive') return;
    if (GameState.currentRound >= CONFIG.totalRounds) return;

    const targetRound = GameState.currentRound + 1;
    const graphVersion = GameState.roadGraphVersion;
    const cityKey = GameState.currentCity?.name || 'default';

    const prepare = () => {
        GameState.endpointSelection.idlePrecomputeId = null;
        GameState.endpointSelection.idlePrecomputeKind = null;
        const valid=()=>GameState.gameMode==='competitive' && !GameState.roundTransitionInFlight &&
            GameState.currentRound+1===targetRound && GameState.roadGraphVersion===graphVersion &&
            (GameState.currentCity?.name||'default')===cityKey && GameController.phase!==GamePhase.MENU;
        if(!valid())return;
        const job=PathfindrWorkQueue.run(createEndpointSelection({applySelection:false,roundOverride:targetRound}),{
            valid,paused:()=>document.hidden || (window.PathfindrRendererPolicy?.cinematic && !window.PathfindrCinemaGame?.active) || window.PathfindrTrace?.active || GameState.map.isMoving() ||
                ![GamePhase.PLAYING,GamePhase.RESULTS].includes(GameController.phase),budgetMs:2,minIntervalMs:16,
        });
        GameState.endpointSelection.backgroundJob=job;
        job.then(candidate=>{
            if(candidate&&valid())GameState.endpointSelection.preparedRounds.set(targetRound,{candidate,graphVersion,cityKey});
        }).catch(error=>console.warn('[Endpoint preparation]',error)).finally(()=>{
            if(GameState.endpointSelection.backgroundJob===job)GameState.endpointSelection.backgroundJob=null;
        });
    };

    if (typeof requestIdleCallback === 'function') {
        GameState.endpointSelection.idlePrecomputeKind = 'idle';
        GameState.endpointSelection.idlePrecomputeId = requestIdleCallback(prepare, { timeout: 1200 });
    } else {
        GameState.endpointSelection.idlePrecomputeKind = 'timeout';
        GameState.endpointSelection.idlePrecomputeId = setTimeout(prepare, 250);
    }
}

function takePreparedEndpointCandidate(round) {
    const prepared = GameState.endpointSelection.preparedRounds.get(round);
    GameState.endpointSelection.preparedRounds.delete(round);
    if (!prepared) return null;
    if (prepared.graphVersion !== GameState.roadGraphVersion) return null;
    if (prepared.cityKey !== (GameState.currentCity?.name || 'default')) return null;
    return prepared.candidate;
}

function centerOnRoute() {
    if (!GameState.startNode || !GameState.endNode) return;

    const startPos = GameState.nodes.get(GameState.startNode);
    const endPos = GameState.nodes.get(GameState.endNode);

    if (!startPos || !endPos) return;

    // Frame the whole comparison, not just endpoints: detours may extend beyond them.
    const positions=GameController.phase===GamePhase.RESULTS
        ? [...GameState.userPathNodes,...GameState.optimalPath].map(id=>GameState.nodes.get(id)).filter(Boolean)
        : [startPos,endPos];
    positions.push(startPos,endPos);
    const bounds = [
        [Math.min(...positions.map(p=>p.lng)),Math.min(...positions.map(p=>p.lat))],
        [Math.max(...positions.map(p=>p.lng)),Math.max(...positions.map(p=>p.lat))]
    ];

    if(GameController.phase===GamePhase.RESULTS)for(const id of GameState.exploredNodes||[]){const p=GameState.nodes.get(id);if(p)positions.push(p);}
    void PathfindrRouteCamera.frame({map:GameState.map,points:positions,padding:getRouteCameraPadding()});
}

function placeMarkers() {
    // Clear existing markers from DOM container
    const markerContainer = document.getElementById('marker-container');
    if (GameState.startMarkerEl) {
        GameState.startMarkerEl.remove();
        GameState.startMarkerEl = null;
    }
    if (GameState.endMarkerEl) {
        GameState.endMarkerEl.remove();
        GameState.endMarkerEl = null;
    }

    // Clear legacy markers if present
    if (GameState.startMarker) {
        GameState.map.removeLayer(GameState.startMarker);
        GameState.startMarker = null;
    }
    if (GameState.endMarker) {
        GameState.map.removeLayer(GameState.endMarker);
        GameState.endMarker = null;
    }

    const startPos = GameState.nodes.get(GameState.startNode);
    const endPos = GameState.nodes.get(GameState.endNode);

    if (!startPos || !endPos) {
        console.error('Invalid start or end position!', startPos, endPos);
        return;
    }

    // Create start marker element
    const startMarker = document.createElement('div');
    startMarker.className = 'custom-marker start-marker';
    startMarker.textContent = 'S';
    markerContainer.appendChild(startMarker);
    GameState.startMarkerEl = startMarker;

    // Create end marker element
    const endMarker = document.createElement('div');
    endMarker.className = 'custom-marker end-marker';
    endMarker.textContent = 'E';
    markerContainer.appendChild(endMarker);
    GameState.endMarkerEl = endMarker;

    // Store lat/lng for position updates
    GameState.startMarkerLatLng = { lat: startPos.lat, lng: startPos.lng };
    GameState.endMarkerLatLng = { lat: endPos.lat, lng: endPos.lng };

    // Position markers initially
    updateMarkerPositions();

    // Labels no longer needed - integrated into markers
    GameState.startLabel = null;
    GameState.endLabel = null;
}

function updateMarkerPositions() {
    if (!GameState.map) return;

    // Marker is 28px, so offset by 14 to center
    // MapLibre project() takes [lng, lat] and returns {x, y}
    if (GameState.startMarkerEl && GameState.startMarkerLatLng) {
        const startPt = GameState.map.project([GameState.startMarkerLatLng.lng, GameState.startMarkerLatLng.lat]);
        GameState.startMarkerEl.style.transform = `translate(${startPt.x - 14}px, ${startPt.y - 14}px)`;
    }

    if (GameState.endMarkerEl && GameState.endMarkerLatLng) {
        const endPt = GameState.map.project([GameState.endMarkerLatLng.lng, GameState.endMarkerLatLng.lat]);
        GameState.endMarkerEl.style.transform = `translate(${endPt.x - 14}px, ${endPt.y - 14}px)`;
    }
}

// =============================================================================
// DRAWING
// =============================================================================

function enableDrawing() {
    GameState.drawCanvas.classList.add('drawing-ready');
    GameState.drawCanvas.classList.remove('drawing-active');
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    GameState.canDraw = true;
}

function disableDrawing() {
    GameState.drawCanvas.classList.remove('drawing-ready');
    GameState.drawCanvas.classList.remove('drawing-active');
    GameState.canDraw = false;
    clearSnapPreview({ redraw: false });
}

function shouldHandlePathInput() {
    if(document.querySelector('.route-share-dialog[open]'))return false;
    if (!GameState.gameStarted || !GameState.canDraw) return false;
    if (GameState.vizState.active) return false;
    return GameState.gameMode === 'competitive' || GameState.gameMode === 'challenge' || GameState.gameMode === 'explorer';
}

function getActivePathAnchorNode() {
    if (GameState.userPathNodes.length > 0) {
        return GameState.userPathNodes[GameState.userPathNodes.length - 1];
    }

    return GameState.startNode || null;
}

function getLatLngFromClient(clientX, clientY) {
    const rect = GameState.drawCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const lngLat = GameState.map.unproject([x, y]);
    return { lat: lngLat.lat, lng: lngLat.lng };
}

function getLatLngFromEvent(e) {
    return getLatLngFromClient(e.clientX, e.clientY);
}

function buildNodePathCoords(nodeIds) {
    return (nodeIds || [])
        .map((nodeId) => GameState.nodes.get(nodeId))
        .filter((pos) => !!pos)
        .map((pos) => ({ lat: pos.lat, lng: pos.lng }));
}

function cloneLatLng(coord) {
    if (!coord) return null;
    return { lat: coord.lat, lng: coord.lng };
}

function capturePathCoords(nodeIds) {
    return buildNodePathCoords(nodeIds).map(cloneLatLng).filter(Boolean);
}

function captureExploredSegments(edgeKeys, options = {}) {
    const { sampleStride = 1 } = options;
    const keys = Array.from(edgeKeys || []);
    const segments = [];

    for (let i = 0; i < keys.length; i++) {
        if ((i % sampleStride) !== 0) continue;

        const edge = GameState.edgeLookup.get(keys[i]);
        if (!edge) continue;

        segments.push({
            from: { lat: edge.fromPos.lat, lng: edge.fromPos.lng },
            to: { lat: edge.toPos.lat, lng: edge.toPos.lng },
        });
    }

    return segments;
}

function createHistoryVisualSnapshot(exploredEdges, optimalPath, userPath = [], options = {}) {
    const { sampleStride = 1 } = options;
    const exploredEdgeKeys = Array.from(exploredEdges || []);

    return {
        // Historical rendering must not depend on mutable live graph state.
        exploredEdges: new Set(exploredEdgeKeys),
        exploredSegments: captureExploredSegments(exploredEdgeKeys, { sampleStride }),
        optimalPath: [...(optimalPath || [])],
        optimalPathCoords: capturePathCoords(optimalPath),
        userPath: [...(userPath || [])],
        userPathCoords: capturePathCoords(userPath),
    };
}

function projectPathCoordsToScreen(pathCoords) {
    if (!pathCoords || pathCoords.length < 2 || !GameState.map) return [];

    return pathCoords
        .map((coord) => {
            const point = GameState.map.project([coord.lng, coord.lat]);
            if (!isFinite(point.x) || !isFinite(point.y)) return null;
            return point;
        })
        .filter(Boolean);
}

function projectEdgeSegmentsToScreen(segments, options = {}) {
    if (!segments || segments.length === 0 || !GameState.map) return [];

    const { width, height } = getPresentationCanvasSize();
    const padding = options.padding ?? 100;
    const visibleSegments = [];

    for (const segment of segments) {
        if (!segment?.from || !segment?.to) continue;

        const from = GameState.map.project([segment.from.lng, segment.from.lat]);
        const to = GameState.map.project([segment.to.lng, segment.to.lat]);

        if (!isProjectedSegmentDrawable(from, to, width, height, padding)) continue;
        visibleSegments.push({ from, to });
    }

    return visibleSegments;
}

function calculateCoordPathDistance(coords) {
    if (!coords || coords.length < 2) return 0;

    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) {
        total += haversineDistance(
            coords[i].lat,
            coords[i].lng,
            coords[i + 1].lat,
            coords[i + 1].lng
        );
    }
    return total;
}

function clearSnapPreview(options = {}) {
    const { redraw = true } = options;

    const previewInput = GameState.snapPreviewInput;
    if (previewInput?.frameId !== null) {
        cancelAnimationFrame(previewInput.frameId);
        previewInput.frameId = null;
    }
    if (previewInput) {
        previewInput.pending = null;
        previewInput.lastClientX = null;
        previewInput.lastClientY = null;
        previewInput.lastInputType = null;
    }

    GameState.snapPreview.active = false;
    GameState.snapPreview.point = null;
    GameState.snapPreview.pathCoords = [];
    GameState.snapPreview.inputType = null;
    GameState.snapPreview.signature = null;

    if (GameState.previewCtx && GameState.previewCanvas) {
        GameState.previewCtx.clearRect(0, 0, GameState.previewCanvas.width, GameState.previewCanvas.height);
    }

    if (redraw && GameState.drawCtx) {
        redrawUserPath();
    }
}

function clearInteractivePathOverlay() {
    if (GameState.drawCtx && GameState.drawCanvas) {
        GameState.drawCtx.clearRect(0, 0, GameState.drawCanvas.width, GameState.drawCanvas.height);
    }

    if (GameState.previewCtx && GameState.previewCanvas) {
        GameState.previewCtx.clearRect(0, 0, GameState.previewCanvas.width, GameState.previewCanvas.height);
    }
}

function getVisualSceneState() {
    const phase = GameController.phase;
    const gameMode = GameState.gameMode;
    const isResultsPhase = phase === GamePhase.RESULTS;
    const isVisualizerMode = gameMode === 'visualizer';
    const isExplorerMode = gameMode === 'explorer';

    return {
        phase,
        gameMode,
        isResultsPhase,
        isVisualizerMode,
        isExplorerMode,
        roadOpacity: isResultsPhase ? 0.28 : 1.0,
        showRoundReview: isResultsPhase && !isExplorerMode && !isVisualizerMode,
        showInteractivePath: phase === GamePhase.PLAYING &&
            GameState.gameStarted &&
            (GameState.canDraw || GameState.pathLockInActive),
    };
}

function shouldRenderInteractivePathOverlay() {
    return getVisualSceneState().showInteractivePath;
}

function syncInteractivePathOverlay() {
    if (!shouldRenderInteractivePathOverlay()) {
        clearInteractivePathOverlay();
        return;
    }

    redrawUserPath();
}

function buildPreviewPathCoords(anchorNodeId, snapTarget) {
    const anchorPos = GameState.nodes.get(anchorNodeId);
    if (!anchorPos || !snapTarget) return [];

    if (snapTarget.type === 'node') {
        const targetNodeId = snapTarget.nodeId;
        if (targetNodeId === anchorNodeId) return [];

        const pathNodes = getCachedPreviewNodePath(anchorNodeId, targetNodeId);
        return buildNodePathCoords(pathNodes);
    }

    const edgeKey = getCanonicalEdgeKey(snapTarget.fromNode, snapTarget.toNode);
    if (anchorPos.virtual && anchorPos.edgeKey === edgeKey) {
        return [
            { lat: anchorPos.lat, lng: anchorPos.lng },
            { lat: snapTarget.point.lat, lng: snapTarget.point.lng },
        ];
    }

    if (anchorNodeId === snapTarget.fromNode || anchorNodeId === snapTarget.toNode) {
        return [
            { lat: anchorPos.lat, lng: anchorPos.lng },
            { lat: snapTarget.point.lat, lng: snapTarget.point.lng },
        ];
    }

    const endpointOptions = [snapTarget.fromNode, snapTarget.toNode]
        .map((endpointNodeId) => {
            const endpointPos = GameState.nodes.get(endpointNodeId);
            if (!endpointPos) return null;

            const pathNodes = getCachedPreviewNodePath(anchorNodeId, endpointNodeId);
            if (pathNodes.length === 0) return null;

            const nodePathCoords = buildNodePathCoords(pathNodes);
            const segmentToSnap = haversineDistance(
                endpointPos.lat,
                endpointPos.lng,
                snapTarget.point.lat,
                snapTarget.point.lng
            );

            return {
                totalDistance: calculateNodePathDistance(pathNodes) + segmentToSnap,
                coords: [
                    ...nodePathCoords,
                    { lat: snapTarget.point.lat, lng: snapTarget.point.lng },
                ],
            };
        })
        .filter((option) => !!option)
        .sort((a, b) => a.totalDistance - b.totalDistance);

    return endpointOptions[0]?.coords || [];
}

function getCachedPreviewNodePath(startNode, endNode) {
    const cache = GameState.previewRouteCache;
    const limit=PathfindrExplorerRange.isUnlimited()?Infinity:getRouteReachKm()*4.5+.12;
    const cacheKey = `${startNode}|${endNode}|${limit}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const path = findShortestPathBetween(startNode, endNode,limit);
    cache.set(cacheKey, path);

    // Pointer exploration can touch many targets; keep the cache deliberately small.
    if (cache.size > 120) {
        cache.delete(cache.keys().next().value);
    }

    return path;
}

function updateSnapPreview(lat, lng, inputType = 'mouse') {
    if (!shouldHandlePathInput()) {
        clearSnapPreview();
        return null;
    }

    const anchorContext = getAnchorSnapContext();
    const anchorNodeId = anchorContext?.anchorNodeId || getActivePathAnchorNode();
    const anchorPos = anchorContext?.anchorPos || (anchorNodeId ? GameState.nodes.get(anchorNodeId) : null);
    if (!anchorPos) {
        clearSnapPreview();
        return null;
    }

    const snapTarget = findSnapTarget(lat, lng);
    if (!snapTarget) {
        clearSnapPreview();
        return null;
    }

    const previewPoint = snapTarget.type === 'node'
        ? GameState.nodes.get(snapTarget.nodeId)
        : snapTarget.point;

    if (!previewPoint) {
        clearSnapPreview();
        return null;
    }

    const maxDistance = getRouteReachKm();
    const clickDistance = haversineDistance(anchorPos.lat, anchorPos.lng, previewPoint.lat, previewPoint.lng);
    if (!PathfindrExplorerRange.isUnlimited() && clickDistance > maxDistance) {
        clearSnapPreview();
        return null;
    }

    const pathCoords = buildPreviewPathCoords(anchorNodeId, snapTarget);
    if (pathCoords.length < 2) {
        clearSnapPreview();
        return null;
    }

    if (!PathfindrExplorerRange.isUnlimited()) {
        const routedDistance = calculateCoordPathDistance(pathCoords);
        const maxRouteDistance = getMaxRoutedSegmentDistanceKm(clickDistance, snapTarget, anchorContext);
        if (routedDistance > maxRouteDistance) {
            clearSnapPreview();
            return null;
        }
    }

    const previewSignature = snapTarget.type === 'node'
        ? `node:${snapTarget.nodeId}`
        : `edge:${snapTarget.fromNode}:${snapTarget.toNode}:${previewPoint.lat.toFixed(4)}:${previewPoint.lng.toFixed(4)}`;
    const shouldPlayPreviewCue = GameState.snapPreview.signature !== previewSignature;

    GameState.snapPreview.active = true;
    GameState.snapPreview.point = { lat: previewPoint.lat, lng: previewPoint.lng };
    GameState.snapPreview.pathCoords = pathCoords;
    GameState.snapPreview.inputType = inputType;
    GameState.snapPreview.signature = previewSignature;

    if (shouldPlayPreviewCue && typeof SoundEngine !== 'undefined') {
        SoundEngine.previewLock(previewSignature);
    }

    redrawUserPath();
    return GameState.snapPreview;
}

function updateSnapPreviewFromClient(clientX, clientY, inputType = 'mouse') {
    const { lat, lng } = getLatLngFromClient(clientX, clientY);
    return updateSnapPreview(lat, lng, inputType);
}

function scheduleSnapPreviewFromClient(clientX, clientY, inputType = 'mouse') {
    const previewInput = GameState.snapPreviewInput;
    if (!previewInput) return updateSnapPreviewFromClient(clientX, clientY, inputType);

    const sameInputType = previewInput.lastInputType === inputType;
    const movement = previewInput.lastClientX === null
        ? Infinity
        : Math.hypot(clientX - previewInput.lastClientX, clientY - previewInput.lastClientY);

    // Sub-pixel pointer noise produces the same snap target and route preview.
    if (sameInputType && movement < 3) return null;

    previewInput.pending = { clientX, clientY, inputType };
    if (previewInput.frameId !== null) return null;

    previewInput.frameId = requestAnimationFrame(() => {
        previewInput.frameId = null;
        const pending = previewInput.pending;
        previewInput.pending = null;
        if (!pending) return;

        previewInput.lastClientX = pending.clientX;
        previewInput.lastClientY = pending.clientY;
        previewInput.lastInputType = pending.inputType;
        updateSnapPreviewFromClient(pending.clientX, pending.clientY, pending.inputType);
    });

    return null;
}

function commitPathPoint(lat, lng, options = {}) {
    if (!shouldHandlePathInput()) return false;

    // Start challenge timer on first click (for fair timing)
    if (GameState.gameMode === 'challenge' && !GameState.challengeState.startTime) {
        GameState.challengeState.startTime = Date.now();
        console.log('[Challenge] Timer started on first click');
    }

    // Initialize path from start node on first click
    if (GameState.userPathNodes.length === 0) {
        GameState.userPathNodes.push(GameState.startNode);
        const startPos = GameState.nodes.get(GameState.startNode);
        if (startPos) {
            GameState.userDrawnPoints.push({ lat: startPos.lat, lng: startPos.lng });
        }
        recalculateUserDistance();
        updateAllDistanceDisplays();
    }

    GameState.userDrawnPoints.push({ lat, lng });
    clearSnapPreview({ redraw: false });

    if (addPointToUserPath(lat, lng)) {
        if(!PathfindrTrace.active){const clean=PathfindrRouteInput.pruneShortReturns(GameState.userPathNodes,GameState.nodes,p=>GameState.map.project([p.lng,p.lat]));if(clean.length<GameState.userPathNodes.length){GameState.userPathNodes=clean;recalculateUserDistance();updateAllDistanceDisplays();}}
        if(!PathfindrTrace.active){const p=GameState.map.project([lng,lat]),r=GameState.map.getContainer().getBoundingClientRect();window.PathfindrPlayFeedback?.tap({x:p.x+r.left,y:p.y+r.top},true);}
        redrawUserPath();
        if(!PathfindrTrace.active&&shouldHandlePathInput())nudgeRouteHeadIntoView();
        SoundEngine.init();
        if (!options.quiet) {
            SoundEngine.click();
            GameState.drawCanvas.classList.add('click-feedback');
            setTimeout(() => GameState.drawCanvas.classList.remove('click-feedback'), 100);
        }
        return true;
    }

    if(!PathfindrTrace.active){const p=GameState.map.project([lng,lat]),r=GameState.map.getContainer().getBoundingClientRect();window.PathfindrPlayFeedback?.tap({x:p.x+r.left,y:p.y+r.top},false);}
    redrawUserPath();
    return false;
}

/**
 * Handle click to add waypoint - uses micro A* routing to connect to last point.
 * This is the primary interaction method (no dragging needed).
 */
function handlePathClick(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const point = getLatLngFromEvent(e);
    commitPathPoint(point.lat, point.lng);
}

/**
 * Handle touch tap to add waypoint.
 */
function handleTouchTap(e) {
    e.preventDefault();
    // Only handle single taps, not multi-touch gestures
    if (e.touches.length === 1) {
        handlePathClick({ clientX: e.touches[0].clientX, clientY: e.touches[0].clientY });
    }
}

// Legacy functions kept for compatibility but simplified
function startDrawing(e) {
    handlePathClick(e);
}

function draw(e) {
    // No-op: dragging is disabled, we use click-only
}

function stopDrawing() {
    // No-op: no continuous drawing state to manage
}

function handleTouchStart(e) {
    // Only handle single-finger taps for drawing
    // Multi-touch should be allowed for map navigation
    if (e.touches.length === 1) {
        e.preventDefault(); // Prevent scroll/zoom for single touch
        handleTouchTap(e);
    }
    // Multi-touch (2+ fingers) is not prevented - allows map pinch-zoom
}

function handleTouchMove(e) {
    // Prevent scrolling when touching the canvas
    // But allow multi-touch for map navigation
    if (e.touches.length === 1) {
        e.preventDefault();
    }
}

function redrawUserPath() {
    if (window.PathfindrRendererPolicy?.cinematic || window.PathfindrCinemaGame?.active) {
        if (GameState.previewCtx && GameState.previewCanvas) GameState.previewCtx.clearRect(0,0,GameState.previewCanvas.width,GameState.previewCanvas.height);
        return;
    }
    const ctx = GameState.drawCtx;
    ctx.clearRect(0, 0, GameState.drawCanvas.width, GameState.drawCanvas.height);
    if (GameState.previewCtx && GameState.previewCanvas) {
        GameState.previewCtx.clearRect(0, 0, GameState.previewCanvas.width, GameState.previewCanvas.height);
    }
    const time = performance.now() * 0.001;

    // Always render click radius indicator during PLAYING phase, even before the first click
    if (GameController.phase === GamePhase.PLAYING && getActivePathAnchorNode()) {
        renderClickRadiusIndicator(ctx, time);
    }

    const points = [];
    for (let i = 0; i < GameState.userPathNodes.length; i++) {
        const nodeId = GameState.userPathNodes[i];
        const pos = GameState.nodes.get(nodeId);
        if (!pos) continue;
        points.push(GameState.map.project([pos.lng, pos.lat]));
    }

    if (points.length >= 2) {
        // ALWAYS use consistent warm orange for user path - instant recognition across all rounds
        const uc = CONFIG.color.getUserPathColor();

        // Get animation state
        const elec = GameState.userPathElectricity;
        elec.phase = time;

        // Organic flicker - more pronounced for "human" feel
        const flicker = 0.88 + PathfindrAudio.state.energy * .08;

        // Add subtle wobble to points for "hand-drawn" feel
        const wobblePoints = points; // Route geometry is stable; only its light moves.

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // === DARK OUTLINE ===
        // Draw a dark outline FIRST (underneath everything) to make path pop against round history
        ctx.globalCompositeOperation = 'source-over';

        // Outer dark edge - creates separation from background paths
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.lineWidth = 10;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Inner dark edge - sharper contrast
        ctx.strokeStyle = 'rgba(20, 10, 30, 0.85)';
        ctx.lineWidth = 6;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Use lighter composite for glow
        ctx.globalCompositeOperation = 'lighter';

        // Outer atmospheric glow - warm orange haze
        ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.08 * flicker})`;
        ctx.lineWidth = 20;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Outer glow with flicker
        ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.18 * flicker})`;
        ctx.lineWidth = 12;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Mid glow - slightly brighter, warmer
        ctx.strokeStyle = `rgba(${uc.r}, ${Math.min(255, uc.g + 20)}, ${uc.b}, ${0.16 * flicker})`;
        ctx.lineWidth = 7;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Inner glow - brightest
        ctx.strokeStyle = `rgba(${uc.r}, ${Math.min(255, uc.g + 40)}, ${uc.b}, ${0.12 * flicker})`;
        ctx.lineWidth = 4;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';

        // Core line - bright warm orange with flicker
        ctx.setLineDash([20,9,2,9]);
        ctx.lineDashOffset=PathfindrMotion.reduced()?0:-(time*34)%40;
        ctx.strokeStyle = `rgba(${uc.r}, ${Math.min(255, uc.g + 30)}, ${uc.b}, ${0.95})`;
        ctx.lineWidth = 8;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // White hot center for extra pop
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.4 * flicker})`;
        ctx.lineWidth = 1;
        drawWobblyPath(ctx, wobblePoints);
        ctx.stroke();

        // Energy pulses traveling along the path
        ctx.setLineDash([]);ctx.lineDashOffset=0;
        window.PathfindrMusicalRoutes?.draw(ctx,points,uc,'drawing',true);
    }

    renderSnapPreview(time);
    if(PathfindrTrace.active&&PathfindrTrace.focus){
        const rect=GameState.map.getCanvas().getBoundingClientRect(),p=PathfindrTrace.focus;
        const x=p.x-rect.left,y=p.y-rect.top;
        ctx.save();ctx.globalCompositeOperation='source-over';ctx.setLineDash([]);
        const aura=ctx.createRadialGradient(x,y,10,x,y,44);aura.addColorStop(0,'rgba(255,208,140,0)');aura.addColorStop(.65,'rgba(255,208,140,.11)');aura.addColorStop(1,'rgba(255,208,140,0)');
        ctx.fillStyle=aura;ctx.fillRect(x-44,y-44,88,88);
        ctx.strokeStyle='rgba(255,224,166,.7)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,23,0,Math.PI*2);ctx.stroke();ctx.restore();
    }
    if (GameController.phase === GamePhase.PLAYING) {
        const tip=GameState.nodes.get(getActivePathAnchorNode());
        if(tip){
            const p=GameState.map.project([tip.lng,tip.lat]);
            const pulse=matchMedia('(prefers-reduced-motion: reduce)').matches?0:(time*.75)%1;
            ctx.save();ctx.globalAlpha=1;ctx.shadowBlur=0;
            ctx.beginPath();ctx.arc(p.x,p.y,12+pulse*13,0,Math.PI*2);
            ctx.strokeStyle=`rgba(255,210,143,${.8*(1-pulse)})`;ctx.lineWidth=2;ctx.stroke();
            ctx.beginPath();ctx.arc(p.x,p.y,8,0,Math.PI*2);ctx.fillStyle='#f4ca89';ctx.fill();
            ctx.strokeStyle='#172321';ctx.lineWidth=3;ctx.stroke();
            ctx.font='600 11px sans-serif';ctx.textAlign='center';
            ctx.fillStyle='#172321';ctx.fillRect(p.x-26,p.y-36,52,18);
            ctx.fillStyle='#fff3dd';ctx.fillText('YOU',p.x,p.y-23);ctx.restore();
        }
    }
}

// Render click radius indicator around last path node
function renderClickRadiusIndicator(ctx, time) {
    const lastNodeId = getActivePathAnchorNode();
    if (!lastNodeId) return;

    const lastPos = GameState.nodes.get(lastNodeId);
    if (!lastPos) return;

    // Check if we're at the end node (path complete) - don't show indicator
    if (lastNodeId === GameState.endNode) return;

    const screen = GameState.map.project([lastPos.lng, lastPos.lat]);

    // Get the max click distance for current difficulty
    const maxDistance = getRouteReachKm();
    if (!Number.isFinite(maxDistance)) return;

    // Convert km to pixels at current zoom level
    // Account for latitude distortion (longitude degrees are shorter at higher latitudes)
    const latRadians = lastPos.lat * Math.PI / 180;
    const kmPerDegreeLng = 111 * Math.cos(latRadians);
    const offset = maxDistance / kmPerDegreeLng;
    const refScreen = GameState.map.project([lastPos.lng + offset, lastPos.lat]);
    const pixelRadius = Math.abs(refScreen.x - screen.x);

    // Pulsing animation
    const pulse = 0.6 + 0.4 * Math.sin(time * 2.5);
    const slowPulse = 0.7 + 0.3 * Math.sin(time * 1.2);

    ctx.globalCompositeOperation = 'source-over';

    // Soft radial gradient fill showing clickable area
    const gradient = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, pixelRadius);
    gradient.addColorStop(0, `rgba(255, 180, 80, ${0.03 * slowPulse})`);
    gradient.addColorStop(0.7, `rgba(255, 150, 50, ${0.06 * slowPulse})`);
    gradient.addColorStop(0.9, `rgba(255, 120, 30, ${0.12 * pulse})`);
    gradient.addColorStop(1, 'rgba(255, 100, 20, 0)');

    ctx.beginPath();
    ctx.arc(screen.x, screen.y, pixelRadius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    // Outer ring - animated dashed circle (more visible)
    ctx.save();
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, pixelRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 180, 80, ${0.35 * slowPulse})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -time * 40; // Animated dash
    ctx.stroke();
    ctx.restore();

    // Inner glow ring
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, pixelRadius * 0.92, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 200, 100, ${0.15 * pulse})`;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Glow sprite at the last point for "you are here" indicator
    if (AmbientViz.sprites && AmbientViz.sprites.glowOrange) {
        const sprite = AmbientViz.sprites.glowOrange;
        const size = 50 * pulse;
        ctx.globalAlpha = 0.4 * slowPulse;
        ctx.drawImage(sprite, screen.x - size / 2, screen.y - size / 2, size, size);
        ctx.globalAlpha = 1;
    }
}

function getPointAlongPolyline(points, progress) {
    if (!points || points.length === 0) return null;
    if (points.length === 1) return points[0];

    const clamped = Math.max(0, Math.min(1, progress));
    const segmentLengths = [];
    let totalLength = 0;

    for (let i = 0; i < points.length - 1; i++) {
        const dx = points[i + 1].x - points[i].x;
        const dy = points[i + 1].y - points[i].y;
        const len = Math.sqrt((dx * dx) + (dy * dy));
        segmentLengths.push(len);
        totalLength += len;
    }

    if (totalLength === 0) return points[0];

    const targetDistance = totalLength * clamped;
    let accumulated = 0;

    for (let i = 0; i < segmentLengths.length; i++) {
        const segLen = segmentLengths[i];
        if (accumulated + segLen >= targetDistance) {
            const segmentProgress = (targetDistance - accumulated) / segLen;
            return {
                x: points[i].x + (points[i + 1].x - points[i].x) * segmentProgress,
                y: points[i].y + (points[i + 1].y - points[i].y) * segmentProgress,
            };
        }
        accumulated += segLen;
    }

    return points[points.length - 1];
}

function renderSnapPreview(time) {
    if(window.PathfindrRendererPolicy?.cinematic)return;
    const ctx = GameState.previewCtx;
    const preview = GameState.snapPreview;
    if (window.PathfindrCinemaGame?.active && ctx && GameState.previewCanvas) ctx.clearRect(0,0,GameState.previewCanvas.width,GameState.previewCanvas.height);
    if (!ctx || !preview.active || !preview.point || !GameState.map) return;

    const previewPoints = preview.pathCoords
        .map((pos) => GameState.map.project([pos.lng, pos.lat]));

    const previewColor = PathfindrPalette.rgb('pink');
    const accentColor = { r: 255, g: 90, b: 214 };
    const pulse = 0.65 + 0.35 * Math.sin(time * 4.6);
    const shimmer = 0.55 + 0.45 * Math.sin(time * 8.4 + 0.8);

    if (previewPoints.length >= 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i <= 10; i++) {
            const point = getPointAlongPolyline(previewPoints, i / 10);
            if (!point) continue;
            const corridor = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, 42);
            corridor.addColorStop(0, 'rgba(4, 3, 12, 0.18)');
            corridor.addColorStop(0.45, 'rgba(4, 3, 12, 0.10)');
            corridor.addColorStop(1, 'rgba(4, 3, 12, 0)');
            ctx.fillStyle = corridor;
            ctx.beginPath();
            ctx.arc(point.x, point.y, 42, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, ${0.1 + 0.12 * pulse})`;
        ctx.lineWidth = 16;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${accentColor.r}, ${accentColor.g}, ${accentColor.b}, ${0.05 + 0.08 * shimmer})`;
        ctx.lineWidth = 10;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.16 + 0.12 * pulse})`;
        ctx.lineWidth = 7;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
        ctx.lineWidth = 3.4;
        ctx.setLineDash([]);
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, 0.98)`;
        ctx.lineWidth = 2.3;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = -time * 82;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${accentColor.r}, ${accentColor.g}, ${accentColor.b}, 0.88)`;
        ctx.lineWidth = 1.35;
        ctx.setLineDash([3, 16]);
        ctx.lineDashOffset = time * 64;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.52 + 0.28 * shimmer})`;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([1.5, 20]);
        ctx.lineDashOffset = -time * 120;
        drawWobblyPath(ctx, previewPoints);
        ctx.stroke();

        const spriteTrail = [
            { sprite: AmbientViz.sprites?.glowWhite, size: 26, alpha: 0.92, speed: 0.54, offset: 0.00 },
            { sprite: AmbientViz.sprites?.glowCyan,  size: 22, alpha: 0.82, speed: 0.41, offset: 0.22 },
            { sprite: AmbientViz.sprites?.glowPink,  size: 20, alpha: 0.62, speed: 0.31, offset: 0.47 },
            { sprite: AmbientViz.sprites?.glowWhite, size: 18, alpha: 0.52, speed: 0.22, offset: 0.74 },
        ];

        ctx.globalCompositeOperation = 'lighter';
        for (const trail of spriteTrail) {
            if (!trail.sprite) continue;
            const point = getPointAlongPolyline(previewPoints, (time * trail.speed + trail.offset) % 1);
            if (!point) continue;
            const size = trail.size + pulse * 7;
            ctx.globalAlpha = trail.alpha;
            ctx.drawImage(trail.sprite, point.x - size / 2, point.y - size / 2, size, size);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
    }

    const targetScreen = GameState.map.project([preview.point.lng, preview.point.lat]);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const targetDim = ctx.createRadialGradient(targetScreen.x, targetScreen.y, 0, targetScreen.x, targetScreen.y, 52);
    targetDim.addColorStop(0, 'rgba(4, 3, 12, 0.20)');
    targetDim.addColorStop(0.5, 'rgba(4, 3, 12, 0.10)');
    targetDim.addColorStop(1, 'rgba(4, 3, 12, 0)');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = targetDim;
    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    if (AmbientViz.sprites?.glowWhite) {
        const size = 58 + pulse * 12;
        ctx.globalAlpha = 0.7;
        ctx.drawImage(AmbientViz.sprites.glowWhite, targetScreen.x - size / 2, targetScreen.y - size / 2, size, size);
    }
    if (AmbientViz.sprites?.glowCyan) {
        const size = 46 + pulse * 10;
        ctx.globalAlpha = 0.82;
        ctx.drawImage(AmbientViz.sprites.glowCyan, targetScreen.x - size / 2, targetScreen.y - size / 2, size, size);
    }
    if (AmbientViz.sprites?.glowPink) {
        const size = 34 + shimmer * 8;
        ctx.globalAlpha = 0.56;
        ctx.drawImage(AmbientViz.sprites.glowPink, targetScreen.x - size / 2, targetScreen.y - size / 2, size, size);
    }

    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 22 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, ${0.12 + 0.08 * pulse})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 17 + pulse * 3, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 + 0.25 * shimmer})`;
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 8]);
    ctx.lineDashOffset = -time * 85;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 10 + pulse * 2, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${accentColor.r}, ${accentColor.g}, ${accentColor.b}, ${0.8 + 0.15 * shimmer})`;
    ctx.lineWidth = 2.3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(${previewColor.r}, ${previewColor.g}, ${previewColor.b}, 0.95)`;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(targetScreen.x, targetScreen.y, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 1)';
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + 0.25 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(targetScreen.x - 18, targetScreen.y);
    ctx.lineTo(targetScreen.x - 6, targetScreen.y);
    ctx.moveTo(targetScreen.x + 6, targetScreen.y);
    ctx.lineTo(targetScreen.x + 18, targetScreen.y);
    ctx.moveTo(targetScreen.x, targetScreen.y - 18);
    ctx.lineTo(targetScreen.x, targetScreen.y - 6);
    ctx.moveTo(targetScreen.x, targetScreen.y + 6);
    ctx.lineTo(targetScreen.x, targetScreen.y + 18);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
}

// Helper to draw a slightly wobbly path (human feel)
function drawWobblyPath(ctx, points) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
    }
}

// Render energy pulses along user path
function renderUserPathPulses(ctx, points, time, userColor) {
    if (points.length < 2) return;

    const elec = GameState.userPathElectricity;
    const uc = userColor || CONFIG.color.getTheme(1).mid; // Fallback to round 1 mid

    // Spawn new pulses periodically
    if (time - elec.lastPulseTime > 0.8) { // New pulse every 0.8 seconds
        elec.pulses.push({
            progress: 0,
            speed: 0.4 + Math.random() * 0.2, // Vary speed slightly
            size: 0.8 + Math.random() * 0.4,
        });
        elec.lastPulseTime = time;

        // Limit pulse count
        if (elec.pulses.length > 4) {
            elec.pulses.shift();
        }
    }

    // Calculate total path length for pulse positioning
    let totalLength = 0;
    const segmentLengths = [];
    for (let i = 1; i < points.length; i++) {
        const dx = points[i].x - points[i-1].x;
        const dy = points[i].y - points[i-1].y;
        const len = Math.sqrt(dx * dx + dy * dy);
        segmentLengths.push(len);
        totalLength += len;
    }

    if (totalLength === 0) return;

    ctx.globalCompositeOperation = 'lighter';

    // Update and render each pulse
    for (let p = elec.pulses.length - 1; p >= 0; p--) {
        const pulse = elec.pulses[p];
        pulse.progress += pulse.speed * 0.016; // Assuming ~60fps

        if (pulse.progress > 1) {
            elec.pulses.splice(p, 1);
            continue;
        }

        // Find position along path
        const targetDist = pulse.progress * totalLength;
        let accDist = 0;
        let pulseX = points[0].x;
        let pulseY = points[0].y;

        for (let i = 0; i < segmentLengths.length; i++) {
            if (accDist + segmentLengths[i] >= targetDist) {
                const segProgress = (targetDist - accDist) / segmentLengths[i];
                pulseX = points[i].x + (points[i+1].x - points[i].x) * segProgress;
                pulseY = points[i].y + (points[i+1].y - points[i].y) * segProgress;
                break;
            }
            accDist += segmentLengths[i];
        }

        // Draw pulse glow
        const pulseAlpha = Math.sin(pulse.progress * Math.PI); // Fade in/out
        const size = 24 * pulse.size * (0.8 + 0.2 * pulseAlpha);

        // Use sprite if available, otherwise gradient
        const sprite = AmbientViz.sprites?.glowWhite;
        if (sprite) {
            ctx.globalAlpha = pulseAlpha * 0.7;
            ctx.drawImage(sprite, pulseX - size/2, pulseY - size/2, size, size);
        } else {
            // Use theme-based user path colors for gradient
            const gradient = ctx.createRadialGradient(pulseX, pulseY, 0, pulseX, pulseY, size/2);
            gradient.addColorStop(0, `rgba(255, ${Math.min(255, uc.g + 80)}, ${Math.min(255, uc.b + 80)}, ${pulseAlpha * 0.9})`);
            gradient.addColorStop(0.5, `rgba(${uc.r}, ${Math.min(255, uc.g + 30)}, ${uc.b}, ${pulseAlpha * 0.5})`);
            gradient.addColorStop(1, `rgba(${uc.r}, ${uc.g}, ${uc.b}, 0)`);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(pulseX, pulseY, size/2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
}

function clearUserPath() {
    PathfindrTrace.undoStack = [];
    resetUserPath();
}

function undoLastSegment() {
    if (PathfindrTrace.undo()) return;
    if (GameState.userPathNodes.length > 1) {
        // Remove last few nodes
        GameState.userPathNodes.splice(-Math.min(5, GameState.userPathNodes.length - 1));
        pruneUnusedVirtualNodes(getReferencedVirtualNodeIds(GameState.userPathNodes));
        recalculateUserDistance();
        updateAllDistanceDisplays();
        redrawUserPath();
        if (GameState.userPathNodes.length < CONFIG.minRoutePoints) {
            const submitBtn = document.getElementById('submit-btn');
            if (submitBtn) submitBtn.disabled = true;
        }
    }
}

// updateRouteInfo() removed - replaced by updateAllDistanceDisplays()

// =============================================================================
// A* ALGORITHM
// =============================================================================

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
    const { trackExplored = true, excludeVirtual = false, yieldEvery = 128 } = options;
    const openSet = new MinHeap();
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map();
    const exploredOrder = trackExplored ? [] : null;
    const frontier = trackExplored ? new Map() : null;
    if (frontier) AStarFrontiers.set(exploredOrder, frontier);
    if (frontier) AStarMusicalTrees.set(exploredOrder,cameFrom);

    gScore.set(startNode, 0);
    const endPos = GameState.nodes.get(endNode);
    openSet.insert({ node: startNode, priority: heuristic(GameState.nodes.get(startNode), endPos) });

    let iterations = 0;
    while (!openSet.isEmpty()) {
        if (++iterations % yieldEvery === 0) yield;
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
            if (excludeVirtual && GameState.nodes.get(neighbor)?.virtual) continue;
            if (closedSet.has(neighbor)) continue;

            const tentativeG = gScore.get(current) + weight;
            if (!gScore.has(neighbor) || tentativeG < gScore.get(neighbor)) {
                cameFrom.set(neighbor, current);
                if (frontier) discovered.push(neighbor);
                gScore.set(neighbor, tentativeG);
                const f = tentativeG + heuristic(GameState.nodes.get(neighbor), endPos);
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
// =============================================================================

async function submitRoute() {
    if (!shouldHandlePathInput()) return;
    window.PathfindrRanked?.finish();
    const graphVersion = GameState.roadGraphVersion;
    const round = GameState.currentRound;
    const stillCurrent = () => GameState.roadGraphVersion === graphVersion && GameState.currentRound === round;
    SoundEngine.submit();
    disableDrawing();
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;

    // Keep user path as line on map (convert node IDs to lat/lng)
    const userLatLngs = GameState.userPathNodes
        .map(nodeId => GameState.nodes.get(nodeId))
        .filter(pos => pos !== undefined)
        .map(pos => [pos.lat, pos.lng]);

    // === HERO ANIMATION: User path "locks in" with dramatic effect ===
    await playUserPathLockInAnimation();

    // User path is rendered via canvas overlays
    // Clear the draw canvas before A* visualization
    GameState.drawCtx.clearRect(0, 0, GameState.drawCanvas.width, GameState.drawCanvas.height);

    // Camera anticipation replaces the old stationary pause.
    if (!stillCurrent() || GameController.phase !== GamePhase.PLAYING) return;

    const preparedRoute = GameState.endpointSelection.currentPreparedRoute;
    const canUsePreparedRoute = preparedRoute
        && preparedRoute.graphVersion === GameState.roadGraphVersion
        && preparedRoute.startNode === GameState.startNode
        && preparedRoute.endNode === GameState.endNode;
    const { path, explored } = canUsePreparedRoute
        ? preparedRoute
        : runAStar(GameState.startNode, GameState.endNode);
    GameState.endpointSelection.currentPreparedRoute = null;
    GameState.optimalPath = path;
    GameState.exploredNodes = explored;

    const revealCamera=createRouteRevealCamera(path);
    await revealCamera.begin();
    if (!stillCurrent() || GameController.phase !== GamePhase.PLAYING) {revealCamera.dispose();return;}

    // Enter VISUALIZING phase (GameController handles vizState.active)
    GameController.enterPhase(GamePhase.VISUALIZING);

    // Start visualization
    try {
        await runEpicVisualization(explored, path, stillCurrent, {onFrame:progress=>revealCamera.update(progress)});
    } finally {revealCamera.dispose();}
    if (!stillCurrent() || GameController.phase !== GamePhase.VISUALIZING) return;

    // Enter RESULTS phase immediately - no additional delay
    GameController.enterPhase(GamePhase.RESULTS);

    calculateAndShowScore();
}

// Hero animation: User path "locks in" with flash and surge effect
async function playUserPathLockInAnimation() {
    const ctx = GameState.drawCtx;
    const points = [];

    for (let i = 0; i < GameState.userPathNodes.length; i++) {
        const nodeId = GameState.userPathNodes[i];
        const pos = GameState.nodes.get(nodeId);
        if (!pos) continue;
        points.push(GameState.map.project([pos.lng, pos.lat]));
    }

    if (points.length < 2) return;

    const uc = CONFIG.color.getUserPathColor();
    const duration = PathfindrMotion.reduced() ? 1 : 280;
    const startTime = performance.now();
    GameState.pathLockInActive = true;

    // Animate flash and lock-in
    return new Promise(resolve => {
        function animate() {
            const elapsed = performance.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);

            ctx.clearRect(0, 0, GameState.drawCanvas.width, GameState.drawCanvas.height);

            // Easing for dramatic effect
            const easeOut = 1 - Math.pow(1 - progress, 3);
            const flashIntensity = progress < 0.3 ? progress / 0.3 : 1 - ((progress - 0.3) / 0.7);

            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalCompositeOperation = 'lighter';

            // Big flash at the start
            if (flashIntensity > 0) {
                ctx.strokeStyle = `rgba(255, 255, 255, ${flashIntensity * 0.5})`;
                ctx.lineWidth = 30 + flashIntensity * 20;
                ctx.beginPath();
                ctx.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    ctx.lineTo(points[i].x, points[i].y);
                }
                ctx.stroke();
            }

            // Path solidifies
            const solidOpacity = easeOut;

            // Outer glow
            ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.2 * solidOpacity})`;
            ctx.lineWidth = 16;
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length; i++) {
                ctx.lineTo(points[i].x, points[i].y);
            }
            ctx.stroke();

            // Core
            ctx.strokeStyle = `rgba(${uc.r}, ${uc.g}, ${uc.b}, ${0.9 * solidOpacity})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length; i++) {
                ctx.lineTo(points[i].x, points[i].y);
            }
            ctx.stroke();

            ctx.globalCompositeOperation = 'source-over';

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                GameState.pathLockInActive = false;
                resolve();
            }
        }
        animate();
    });
}

// Comparison animation: Both paths pulse together for easy comparison
async function playComparisonAnimation() {
    // This runs after the optimal path is drawn
    // Brief moment where both paths pulse together before showing results
    const duration = 150; // Very quick - results panel slides in immediately after
    const startTime = performance.now();

    return new Promise(resolve => {
        function pulse() {
            const elapsed = performance.now() - startTime;
            if (elapsed >= duration) {
                resolve();
                return;
            }
            requestAnimationFrame(pulse);
        }
        pulse();
    });
}

async function runEpicVisualization(explored, path, shouldContinue = null, options = {}) {
    const viz = GameState.vizState;
    const graph = GameState.roadGraphVersion, phase = GameController.phase;
    const valid = () => graph === GameState.roadGraphVersion && phase === GameController.phase &&
        (typeof shouldContinue !== 'function' || shouldContinue());
    if (!valid() || path.length < 2) return;
    const speed = Math.max(0.1, GameState.replaySpeed);
    viz.active = true;
    viz.exploredSet.clear(); viz.nodeHeat.clear(); viz.edgeHeat.clear(); viz.discoveryTime.clear();
    viz.particles = []; viz.pathProgress = 0; viz.pulsePhase = 0; viz.phase = 'exploring';
    viz.optimalRevealStartTime = 0; viz.optimalRevealEndTime = 0;
    viz.coolingEdges=[];viz.lastHeatFrame=performance.now();
    viz.settleProgress = 0;
    startRenderLoop(); SoundEngine.scanning();
    const started = performance.now();
    const stopBeforePath = Boolean(options.stopBeforePath);
    const exploreMs = Number.isFinite(options.exploreMs)
        ? Math.max(400, options.exploreMs)
        : Math.min(5200, 2300 + explored.length * 1.1) / speed;
    const pathDelayRatio = Number.isFinite(options.pathDelayRatio) ? options.pathDelayRatio : 0.88;
    const pathStart = exploreMs * pathDelayRatio;
    const pathMs = Number.isFinite(options.pathMs) ? Math.max(400, options.pathMs) : 1150 / speed;
    const settleStart = pathStart + pathMs;
    // Interactive rounds hand off immediately; autonomous visualizer may linger.
    const settleMs = Number.isFinite(options.settleMs)
        ? Math.max(80, options.settleMs)
        : (GameState.gameMode === 'visualizer' ? 2200 : 120) / speed;
    viz.shockOrigin = GameState.nodes.get(path[0]);
    viz.shockRadiusLng = explored.reduce((radius,id)=>{
        const p=GameState.nodes.get(id);return p && viz.shockOrigin ? Math.max(radius,Math.hypot(p.lng-viz.shockOrigin.lng,(p.lat-viz.shockOrigin.lat)/Math.cos(p.lat*Math.PI/180))) : radius;
    },0.002);
    const holdMs = stopBeforePath ? Math.max(0, Number(options.holdMs) || 0) : 0;
    const duration = stopBeforePath ? exploreMs + holdMs : settleStart + settleMs;
    const distances = PathfindrMotion.distances(path, GameState.nodes, haversineDistance);
    const events = AStarFrontiers.get(explored);
    viz.musicalTree=window.PathfindrMusicalRoutes?.tree(AStarMusicalTrees.get(explored)||new Map(),path[0],GameState.nodes,haversineDistance);
    let cursor = 0, settled = false;
    const isPaused = typeof options.isPaused === 'function' ? options.isPaused : () => false;
    const completed = await PathfindrMotion.animate(duration, progress => {
        const t = progress * duration;
        viz.sequenceMs = t;
        options.onFrame?.(Math.min(1,t/exploreMs));
        const limit = Math.min(explored.length, Math.ceil(t / exploreMs * explored.length));
        for (; cursor < limit; cursor++) {
            const node = explored[cursor];
            viz.exploredSet.add(node); viz.nodeHeat.set(node, 1);
            viz.discoveryTime.set(node, performance.now() - started);
            const discoveries = events?.get(node) ||
                (GameState.edges.get(node) || []).filter(e => viz.exploredSet.has(e.neighbor)).map(e => e.neighbor);
            for (const neighbor of discoveries) {
                const key = getCanonicalEdgeKey(node, neighbor);
                viz.edgeHeat.set(key, 1);
                if (GameState.useWebGL && WebGLRenderer.canUseWebGL) WebGLRenderer.setEdgeHeat(key, 1);
            }
            if (!PathfindrMotion.reduced() && cursor % 3 === 0 && viz.particles.length < 70) {
                const pos = GameState.nodes.get(node);
                if (pos) viz.particles.push(createParticle(pos, 'explore'));
            }
        }
        if (stopBeforePath) {
            viz.phase = 'exploring';
            viz.pathProgress = 0;
            return;
        }
        if (t >= pathStart) {
            if (!viz.optimalRevealStartTime) viz.optimalRevealStartTime = performance.now();
            viz.phase = 'path';
            const fraction = Math.min(1, (t - pathStart) / pathMs);
            // Continuous spatial velocity; no node-density-dependent stepping.
            viz.pathProgress = PathfindrMotion.indexAt(distances, fraction);
        }
        if (t >= settleStart) {
            viz.settleProgress = Math.min(1, (t - settleStart) / settleMs);
            if (!settled) {
                settled = true;
                viz.optimalRevealEndTime = performance.now();
                viz.settleStartTime = performance.now();
                viz.settleDuration = settleMs;
                viz.coolingEdges=[...viz.edgeHeat.keys()].slice(-24);
                if (typeof options.onBeforeSettling === 'function') {
                    try { options.onBeforeSettling(); } catch(error) { console.warn('[Visualization] Settle callback:',error); }
                }
                const end = GameState.nodes.get(path.at(-1));
                if (end && !PathfindrMotion.reduced()) for (let i = 0; i < 6; i++) viz.particles.push(createParticle(end, 'finale'));
            }
            viz.phase = 'settling';
        }
    }, valid, isPaused);
    if (!completed && SoundEngine.initialized) SoundEngine.stopScanning();
}

async function replayVisualization() {
    if (GameState.isReplaying || GameState.exploredNodes.length === 0) return;

    GameState.isReplaying = true;

    // Clear current visualization
    clearVisualizationState();

    // Replay with stored data
    await runEpicVisualization(GameState.exploredNodes, GameState.optimalPath);

    GameState.isReplaying = false;
}

function createParticle(pos, type) {
    const angle = Math.random() * Math.PI * 2;
    const speed = type === 'finale' ? 1.5 + Math.random() * 2 : 0.4 + Math.random() * 1;

    return {
        lat: pos.lat,
        lng: pos.lng,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        decay: type === 'finale' ? 0.02 : 0.025 + Math.random() * 0.02,
        size: type === 'finale' ? 3 + Math.random() * 3 : 2 + Math.random() * 2,
        type: type
    };
}

function startRenderLoop() {
    // If GameController is running the unified loop, don't start a competing loop
    // GameController._renderFrame() will call renderVisualization() when in VISUALIZING phase
    if (GameController.animationId) {
        console.log('[startRenderLoop] Deferring to GameController');
        return;
    }

    function render() {
        if (!GameState.vizState.active) return;

        renderVisualization();
        GameState.vizState.animationId = requestAnimationFrame(render);
    }
    render();
}

// Ambient road network - subtle glow that stays locked to roads
function drawAmbientRoads(ctx, time, width, height, opacity = 1) {
    opacity *= getAmbientRoadVisibility();
    if (!opacity) return;
    const edges = ScreenCoordCache.getEdges();
    if (edges.length === 0) return;

    // Get ambient colors from unified color system
    const ambient = CONFIG.color.getAmbient();

    // Gentle breathing pulse
    const breathe = 0.85 + 0.15 * Math.sin(time * 0.6);

    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Helper to check if edge is valid (not crossing horizon - segment length check)
    const maxSegmentLengthSq = 3000 * 3000;
    const isValidEdge = (edge) => {
        if (!edge.visible) return false;
        const dx = edge.to.x - edge.from.x;
        const dy = edge.to.y - edge.from.y;
        return (dx * dx + dy * dy) < maxSegmentLengthSq;
    };

    // Outer warm glow layer - using ambient.outer
    ctx.strokeStyle = `rgba(${ambient.outer.r}, ${ambient.outer.g}, ${ambient.outer.b}, ${0.2 * breathe * opacity})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        if (!isValidEdge(edge)) continue;
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    // Mid glow layer - using ambient.mid
    ctx.strokeStyle = `rgba(${ambient.mid.r}, ${ambient.mid.g}, ${ambient.mid.b}, ${0.22 * breathe * opacity})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        if (!isValidEdge(edge)) continue;
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    // Core roads - using ambient.core (warm amber)
    ctx.strokeStyle = `rgba(${ambient.core.r}, ${ambient.core.g}, ${ambient.core.b}, ${0.15 * breathe * opacity})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < edges.length; i++) {
        const edge = edges[i];
        if (!isValidEdge(edge)) continue;
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();
}

// Helper: Get current visualization color theme based on game mode
function getCurrentVizTheme() {
    let colorIndex;
    if (GameState.gameMode === 'visualizer') {
        colorIndex = GameState.visualizerState.themeIndex ?? VisualizerHistory.pathIndex;
    } else if (GameState.gameMode === 'explorer') {
        colorIndex = ExplorerHistory.pathIndex;
    } else {
        // Competitive mode - use round number (1-indexed, convert to 0-indexed)
        colorIndex = (GameState.currentRound || 1) - 1;
    }
    return CONFIG.color.getThemeByIndex(colorIndex);
}

function getSearchCoolingGain(now=performance.now()){
    const viz=GameState.vizState;
    if(viz.phase!=='settling')return 1;
    if(GameState.gameMode==='visualizer'){
        const t=viz.settleProgress ?? Math.min(1,Math.max(0,(now-viz.settleStartTime)/(viz.settleDuration||2200)));
        return 1-t*t*(3-2*t);
    }
    return PathfindrSearchAfterglow.gain(now-viz.settleStartTime,PathfindrMotion.reduced());
}

function renderSearchEmbers(ctx,now){
    const viz=GameState.vizState;
    if(GameState.gameMode==='visualizer'||viz.phase!=='settling'||PathfindrMotion.reduced()||now-viz.settleStartTime>18000)return;
    const sprite=AmbientViz.sprites.glowWhite;if(!sprite)return;
    ctx.save();ctx.globalCompositeOperation='lighter';
    for(let i=0;i<(viz.coolingEdges?.length||0);i++){
        const edge=GameState.edgeLookup.get(viz.coolingEdges[i]);if(!edge)continue;
        const a=GameState.map.project([edge.fromPos.lng,edge.fromPos.lat]),b=GameState.map.project([edge.toPos.lng,edge.toPos.lat]);
        if(Math.hypot(b.x-a.x,b.y-a.y)>3000)continue;
        const p=PathfindrSearchAfterglow.packet(now-viz.settleStartTime,i);
        const t=(viz.discoveryTime.get(edge.from)||0)>(viz.discoveryTime.get(edge.to)||0)?1-p.position:p.position;
        const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
        if(x<0||y<0||x>GameState.vizCanvas.width||y>GameState.vizCanvas.height)continue;
        ctx.globalAlpha=p.alpha;ctx.drawImage(sprite,x-p.size,y-p.size,p.size*2,p.size*2);
    }
    ctx.restore();
}

function renderVisualization(options = {}) {
    if(window.PathfindrCinemaGame?.active)return;
    const { advanceState = true } = options;
    const ctx = GameState.vizCtx;
    const viz = GameState.vizState;
    const width = GameState.vizCanvas.width;
    const height = GameState.vizCanvas.height;
    const scene = getVisualSceneState();

    ctx.clearRect(0, 0, width, height);

    // Ownership remains explicit while the algorithm searches/reveals.
    if(GameState.gameMode!=='visualizer'&&!scene.isResultsPhase){
        const userPoints=AmbientViz.projectNodePath(GameState.userPathNodes);
        PathfindrRouteCinema.tag(ctx,userPoints,'YOUR ROUTE','#ffb869',.35);
    }
    // Render persistent history FIRST (underneath current visualization)
    // This ensures previous paths stay visible during new visualizations
    if (scene.isExplorerMode && ExplorerHistory.hasHistory()) {
        AmbientViz.renderPathHistory(ctx, 16, ExplorerHistory.getPaths(), true);
    } else if (scene.isVisualizerMode && VisualizerHistory.hasHistory()) {
        const elapsed = Math.max(0, performance.now() - (viz.settleStartTime || 0));
        const t = viz.phase === 'settling' ? (viz.settleProgress ?? Math.min(1, elapsed / (viz.settleDuration || 2200))) : 0;
        const entry = Math.min(1, Math.max(0, (performance.now() - GameState.visualizerState.searchStartedAt) / 500));
        VisualizerVibeRenderer.render(ctx, width, height, (1 - t * t * (3 - 2 * t)) * entry * entry * (3 - 2 * entry));
    } else if (!scene.isExplorerMode && !scene.isVisualizerMode) {
        // Competitive mode - render round history
        AmbientViz.renderRoundHistory(ctx, 16, true,scene.isResultsPhase?GameState.currentRound:null);
    }

    if (advanceState) {
        viz.pulsePhase += CONFIG.viz.pulseSpeed;
    }

    const now = performance.now();
    const time = now * 0.001;
    // Enhanced organic flicker - multiple layered sine waves with phase offsets
    const flicker = 0.88 +
        Math.sin(time * 23) * 0.03 +           // Primary pulse
        Math.sin(time * 7.3) * 0.04 +          // Slow breathing
        Math.sin(time * 47) * 0.015 +          // High frequency shimmer
        Math.sin(time * 3.7 + 1.2) * 0.02 +    // Very slow undulation
        Math.sin(time * 5.1 + 2.4) * 0.02;    // Continuous shimmer, no per-frame random jump

    // === SETTLING PHASE: Calculate crossfade progress ===
    let settleProgress = 0;
    let heatOpacity = 1.0;
    let ambientOpacity = 0.0;
    const isVisualizerMode = scene.isVisualizerMode;

    if (viz.phase === 'settling') {
        const elapsed = performance.now() - viz.settleStartTime;
        const settleDuration = viz.settleDuration || (isVisualizerMode ? 1150 : 800);
        settleProgress = isVisualizerMode ? (viz.settleProgress ?? Math.min(1, elapsed / settleDuration)) : Math.min(1, elapsed / settleDuration);

        // Ease-out curve for smooth deceleration
        const easeOut = 1 - Math.pow(1 - settleProgress, 2);

        // VISUALIZER MODE: Blend from live heat into persistent history instead of hard-switch.
        if (isVisualizerMode) {
            const holdRatio = 0.16;
            const blendT = Math.max(0, (settleProgress - holdRatio) / (1 - holdRatio));
            const smoothBlend = blendT * blendT * (3 - 2 * blendT); // smoothstep
            heatOpacity = getSearchCoolingGain(now);
            ambientOpacity = 0.08 + (smoothBlend * 0.92);
        } else {
            // Keep the same live network through the recap, cooling to a visible floor.
            heatOpacity = getSearchCoolingGain(now);
            ambientOpacity = 0;
        }
    }

    // Decay heat values with floor - explored edges never fully fade
    // During settling, decay faster but KEEP a floor for ambient blending
    // NOTE: When using WebGL, decay is GPU-side (time-based in shader)
    // This CPU loop is only needed for Canvas 2D fallback
    const baseDecay = CONFIG.viz.heatDecay;
    const settlingDecay = viz.phase === 'settling'
        ? (isVisualizerMode
            ? Math.pow(baseDecay, 1 + settleProgress * 4.5)
            : Math.pow(baseDecay, 1 + settleProgress * 2))
        : baseDecay;
    // Keep floor at minimum 20% during settling so heat blends into ambient
    const heatFloor = viz.phase === 'settling'
        ? (isVisualizerMode
            ? Math.max(0.04, CONFIG.viz.heatFloor * (1 - settleProgress * 0.98))
            : Math.max(0.2, CONFIG.viz.heatFloor * (1 - settleProgress * 0.7)))
        : CONFIG.viz.heatFloor;

    // Only run CPU decay loop for Canvas 2D fallback
    if (advanceState && (!GameState.useWebGL || !WebGLRenderer.canUseWebGL)) {
        const frameScale=Math.min(100,Math.max(0,now-(viz.lastHeatFrame||now)))/(1000/60);
        viz.lastHeatFrame=now;
        for (const [nodeId, heat] of viz.nodeHeat) {
            const newHeat = heat * Math.pow(settlingDecay,frameScale);
            viz.nodeHeat.set(nodeId, Math.max(newHeat, heatFloor));
        }
        for (const [edgeKey, heat] of viz.edgeHeat) {
            const newHeat = heat * Math.pow(settlingDecay,frameScale);
            viz.edgeHeat.set(edgeKey, Math.max(newHeat, heatFloor));
        }
    }

    // During settling, render ambient underneath with increasing opacity
    if (!isVisualizerMode && viz.phase === 'settling' && ambientOpacity > 0.1) {
        ctx.save();
        ctx.globalAlpha = ambientOpacity;

        // Render ambient history layer
        if (scene.isExplorerMode && ExplorerHistory.hasHistory()) {
            AmbientViz.renderPathHistory(ctx, 16, ExplorerHistory.getPaths(), false);
        } else if (scene.isVisualizerMode && VisualizerHistory.hasHistory()) {
            VisualizerVibeRenderer.render(ctx, width, height, false);
        } else if (!scene.isExplorerMode && !scene.isVisualizerMode) {
            AmbientViz.renderRoundHistory(ctx, 16, false);
        }

        ctx.restore();
    }

    // Dim background roads during optimal path reveal
    const optimalDimMin = 0.45;
    let roadOpacity = 1;
    if (viz.phase === 'path') {
        const t = Math.min(1, Math.max(0, (now - viz.optimalRevealStartTime) / 420));
        roadOpacity = isVisualizerMode ? 1 - (1 - optimalDimMin) * t * t * (3 - 2 * t) : optimalDimMin;
    } else if (viz.phase === 'settling' && isVisualizerMode) {
        roadOpacity = optimalDimMin + (1 - optimalDimMin) * settleProgress * settleProgress * (3 - 2 * settleProgress);
    } else if(viz.phase==='settling'&&!isVisualizerMode){
        roadOpacity=optimalDimMin+(1-optimalDimMin)*(1-getSearchCoolingGain(now));
    } else if (viz.phase === 'complete' && viz.optimalRevealEndTime) {
        const t = Math.min(1, (now - viz.optimalRevealEndTime) / 600);
        const easeOut = 1 - Math.pow(1 - t, 2);
        roadOpacity = optimalDimMin + (1 - optimalDimMin) * easeOut;
    }

    // Use WebGL for road and heat rendering
    if (GameState.useWebGL && WebGLRenderer.canUseWebGL) {
        WebGLRenderer.setGlobalOpacity(roadOpacity);
        WebGLRenderer.render(performance.now());
    } else {
        // Canvas 2D fallback - draw ambient road network
        drawAmbientRoads(ctx, time, width, height, roadOpacity);

        // Batch render explored edges
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Apply heat opacity during settling phase (fades out heat map)
        if (viz.phase === 'settling') {
            ctx.save();
            ctx.globalAlpha = heatOpacity;
        }

        const edgesByHeat = { high: [], medium: [], low: [] };
        const cachedEdges = ScreenCoordCache.getEdges();

        // Helper to check if edge is valid (not crossing horizon)
        const maxSegmentLengthSq = 3000 * 3000;
        const isValidEdge = (edge) => {
            if (!edge.visible) return false;
            const dx = edge.to.x - edge.from.x;
            const dy = edge.to.y - edge.from.y;
            return (dx * dx + dy * dy) < maxSegmentLengthSq;
        };

        for (let i = 0; i < cachedEdges.length; i++) {
            const cached = cachedEdges[i];
            if (!isValidEdge(cached)) continue;  // Skip invalid edges (viewport + length check)

            const heat = viz.edgeHeat.get(cached.edgeKey) || 0;

            if (heat < 0.03) continue;

            if (heat > 0.7) {
                edgesByHeat.high.push(cached);
            } else if (heat > 0.3) {
                edgesByHeat.medium.push(cached);
            } else {
                edgesByHeat.low.push(cached);
            }
        }

        // Get current visualization color - mode-aware
        const theme = getCurrentVizTheme();
        const c = theme.base;  // SINGLE color for all heat levels - unity!
        const glowMult = CONFIG.viz.glowIntensity;

        // ENHANCED heat map - dramatic glow with multiple layers
        // High heat - FRONTIER GLOW - brightest, most dramatic
        if (edgesByHeat.high.length > 0) {
            // Widest atmospheric bloom
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.12 * glowMult})`;
            ctx.lineWidth = 20;
            ctx.beginPath();
            for (const edge of edgesByHeat.high) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            // Outer glow
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.2 * glowMult})`;
            ctx.lineWidth = 12;
            ctx.beginPath();
            for (const edge of edgesByHeat.high) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            // Core glow
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.5 * flicker * glowMult})`;
            ctx.lineWidth = 5;
            ctx.beginPath();
            for (const edge of edgesByHeat.high) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            // White-hot center for frontier
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.3 * flicker})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (const edge of edgesByHeat.high) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();
        }

        // Medium heat - explored areas, still visible
        if (edgesByHeat.medium.length > 0) {
            // Outer glow
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.1 * glowMult})`;
            ctx.lineWidth = 14;
            ctx.beginPath();
            for (const edge of edgesByHeat.medium) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            // Mid glow
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.25 * flicker * glowMult})`;
            ctx.lineWidth = 6;
            ctx.beginPath();
            for (const edge of edgesByHeat.medium) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            // Core
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.4 * flicker})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (const edge of edgesByHeat.medium) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();
        }

        // Low heat - ambient explored, keeps map "alive"
        if (edgesByHeat.low.length > 0) {
            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.08 * glowMult})`;
            ctx.lineWidth = 8;
            ctx.beginPath();
            for (const edge of edgesByHeat.low) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();

            ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.15 * flicker})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (const edge of edgesByHeat.low) {
                ctx.moveTo(edge.from.x, edge.from.y);
                ctx.lineTo(edge.to.x, edge.to.y);
            }
            ctx.stroke();
        }

        // Restore context after settling opacity changes
        if (viz.phase === 'settling') {
            ctx.restore();
        }
    }

    // Draw frontier nodes using sprites (always on Canvas 2D)
    // OPTIMIZED: Only render highest-heat nodes, limit total count
    ctx.globalCompositeOperation = 'lighter';
    const spriteSize = AmbientViz.spriteSize;
    const maxFrontierNodes = 50; // Limit to prevent performance issues on dense maps
    let frontierCount = 0;

    // Only draw during active exploration phase, not during path/complete
    if (viz.phase === 'exploring') {
        for (const [nodeId, heat] of viz.nodeHeat) {
            if (heat < 0.7) continue; // Higher threshold for better performance
            if (frontierCount >= maxFrontierNodes) break;

            const pos = GameState.nodes.get(nodeId);
            if (!pos) continue;

            const screen = GameState.map.project([pos.lng, pos.lat]);
            const size = spriteSize * heat * 0.8;
            const spriteToUse = heat > 0.9 ? AmbientViz.sprites.glowWhite :
                               AmbientViz.sprites.glowCyan;

            ctx.globalAlpha = heat * flicker * 0.8;
            ctx.drawImage(spriteToUse, screen.x - size / 2, screen.y - size / 2, size, size);
            frontierCount++;
        }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Draw optimal path (always on Canvas 2D)
    // The winning route remains legible while the surrounding search cools.
    if (!scene.isResultsPhase && (viz.phase === 'path' || viz.phase === 'complete' || viz.phase === 'settling')) {
        if (viz.phase === 'settling') {
            ctx.save();
            ctx.globalAlpha = isVisualizerMode ? heatOpacity : 1;
        }
        drawOptimalPath(ctx);
        if (viz.phase === 'settling') {
            ctx.restore();
        }
    }

    // Update and draw particles
    if (advanceState) {
        updateParticles();
    }
    drawParticles(ctx);
    renderSearchEmbers(ctx,now);
    window.PathfindrMusicalRoutes?.network(ctx,viz.musicalTree,GameState.map,(a,b)=>viz.edgeHeat.has(getCanonicalEdgeKey(a,b)),getCurrentVizTheme().hot,getSearchCoolingGain(now));
    if(scene.isResultsPhase)AmbientViz.renderRoundReview(ctx,0);

    // Crossfade layer for phase handoffs (ambient->viz and viz->ambient).
    if (GameState.gameMode === 'visualizer') {
        VisualizerPhaseBlend.render(ctx, width, height);
    }
}

// LEGACY: Heat color interpolation - now uses current round's exploration color instead
// Kept for potential future use, returns theme-based exploration color
function getHeatColor(heat) {
    const theme = getCurrentVizTheme();
    const ec = theme.base;
    // Modulate brightness by heat
    const brightness = 0.3 + heat * 0.7;
    return {
        r: Math.round(ec.r * brightness),
        g: Math.round(ec.g * brightness),
        b: Math.round(ec.b * brightness)
    };
}

// Helper: Draw smooth bezier curve through points
function drawSmoothPath(ctx, points) {
    if (points.length < 2) return;

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);

    if (points.length === 2) {
        // Just a line for 2 points
        ctx.lineTo(points[1].x, points[1].y);
    } else {
        // Use quadratic bezier curves for smooth interpolation
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];

            if (i === 0) {
                // First segment - line to midpoint
                const midX = (p0.x + p1.x) / 2;
                const midY = (p0.y + p1.y) / 2;
                ctx.lineTo(midX, midY);
            } else if (i === points.length - 2) {
                // Last segment - curve to end point
                ctx.quadraticCurveTo(p0.x, p0.y, p1.x, p1.y);
            } else {
                // Middle segments - curve to midpoint of next segment
                const p2 = points[i + 2];
                const midX = (p1.x + p2.x) / 2;
                const midY = (p1.y + p2.y) / 2;
                ctx.quadraticCurveTo(p1.x, p1.y, midX, midY);
            }
        }
    }
}

function drawOptimalPath(ctx) {
    const path = GameState.optimalPath;
    const progress = GameState.vizState.pathProgress;
    const viz = GameState.vizState;

    if (path.length < 2) return;

    // Use round-specific hot color for optimal path (round-coded)
    const theme = getCurrentVizTheme();
    const oc = CONFIG.color.getOptimalPathColor();

    const drawTo = Math.min(Math.floor(progress), path.length - 1);

    const points = [];
    for (let i = 0; i <= drawTo; i++) {
        const pos = GameState.nodes.get(path[i]);
        if (!pos) continue;
        points.push(GameState.map.project([pos.lng, pos.lat]));
    }
    if (drawTo < path.length - 1 && progress > drawTo) {
        const a = GameState.nodes.get(path[drawTo]), b = GameState.nodes.get(path[drawTo + 1]);
        const fraction = progress - drawTo;
        if (a && b) points.push(GameState.map.project([a.lng + (b.lng - a.lng) * fraction, a.lat + (b.lat - a.lat) * fraction]));
    }

    if (points.length < 2) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';

    // CLEAN OPTIMAL PATH TRACE - Saturated filament and soft atmospheric halo
    // Dark outline pass for separation against busy backgrounds
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(10, 10, 18, 0.55)`;
    ctx.lineWidth = 6;
    drawSmoothPath(ctx, points);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';

    // Wide atmospheric bloom
    ctx.strokeStyle = `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0.06)`;
    ctx.lineWidth = 24;
    drawSmoothPath(ctx, points);
    ctx.stroke();

    // Outer glow
    ctx.strokeStyle = `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0.16)`;
    ctx.lineWidth = 12;
    drawSmoothPath(ctx, points);
    ctx.stroke();

    // Main colored line: dashes encode algorithm ownership, independent of color.
    ctx.setLineDash([8,10]);
    ctx.lineDashOffset=PathfindrMotion.reduced()?0:-(performance.now()*.026)%18;
    ctx.strokeStyle = `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0.95)`;
    ctx.lineWidth = 5;
    drawSmoothPath(ctx, points);
    ctx.stroke();

    // Bright white core - crisp definition
    ctx.strokeStyle = 'rgba(230, 255, 251, 0.65)';
    ctx.lineWidth = 1;
    drawSmoothPath(ctx, points);
    ctx.stroke();

    ctx.setLineDash([]);
    PathfindrRouteCinema.tag(ctx,points,'A* SHORTEST','#55dfe2',.7);
    window.PathfindrMusicalRoutes?.draw(ctx,points,oc,'optimal');
    ctx.globalCompositeOperation = 'source-over';

    // LEAD POINT during tracing - boosted visibility with particle-like head
    if (progress < path.length - 1 && points.length > 0) {
        const leadPoint = points[points.length - 1];
        const t = performance.now() * 0.001;
        const pulse = 0.6 + 0.4 * Math.sin(t * 6.0);
        const ringPulse = 0.4 + 0.6 * Math.sin(t * 3.2 + 1.7);

        ctx.globalCompositeOperation = 'lighter';

        // Core glow
        const radius = 18 + 4 * pulse + PathfindrAudio.state.mid * 8;
        const gradient = ctx.createRadialGradient(leadPoint.x, leadPoint.y, 0, leadPoint.x, leadPoint.y, radius);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
        gradient.addColorStop(0.3, `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0.9)`);
        gradient.addColorStop(1, `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0)`);

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(leadPoint.x, leadPoint.y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Pulsing ring
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = `rgba(${oc.r}, ${oc.g}, ${oc.b}, ${0.35 + 0.35 * ringPulse})`;
        ctx.beginPath();
        ctx.arc(leadPoint.x, leadPoint.y, radius * 0.9, 0, Math.PI * 2);
        ctx.stroke();

        // Particle sprite on the head if available
        const sprite = AmbientViz.sprites?.glowWhite || AmbientViz.sprites?.glowCyan;
        if (sprite) {
            const size = 24 + 8 * pulse;
            ctx.globalAlpha = 0.9;
            ctx.drawImage(sprite, leadPoint.x - size / 2, leadPoint.y - size / 2, size, size);
        }

        // Subtle spark tail behind the head (uses last few points)
        const tailCount = Math.min(12, points.length);
        for (let i = 1; i <= tailCount; i++) {
            const idx = points.length - 1 - i;
            if (idx < 0) break;
            const p = points[idx];
            const fade = 1 - i / (tailCount + 1);
            const tailSize = 16 + 10 * fade;
            ctx.globalAlpha = 0.55 * fade;
            if (sprite) {
                ctx.drawImage(sprite, p.x - tailSize / 2, p.y - tailSize / 2, tailSize, tailSize);
            } else {
                ctx.fillStyle = `rgba(${oc.r}, ${oc.g}, ${oc.b}, ${0.55 * fade})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, tailSize * 0.35, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    }

    // COMPLETED STATE: Multiple traveling pulses for "living" feel
    if (viz.phase === 'complete' && points.length > 1) {
        const time = performance.now() * 0.001;
        ctx.globalCompositeOperation = 'lighter';

        // 3 pulses traveling at different speeds
        const pulseConfigs = [
            { speed: 0.15, size: 8, brightness: 0.7 },
            { speed: 0.22, size: 6, brightness: 0.5 },
            { speed: 0.08, size: 10, brightness: 0.6 },
        ];

        for (const cfg of pulseConfigs) {
            const t = (time * cfg.speed) % 1;
            const totalLen = points.length - 1;
            const idx = Math.floor(t * totalLen);
            const frac = (t * totalLen) - idx;

            if (idx < points.length - 1) {
                const x = points[idx].x + (points[idx + 1].x - points[idx].x) * frac;
                const y = points[idx].y + (points[idx + 1].y - points[idx].y) * frac;

                const gradient = ctx.createRadialGradient(x, y, 0, x, y, cfg.size);
                gradient.addColorStop(0, `rgba(255, 255, 255, ${cfg.brightness})`);
                gradient.addColorStop(0.5, `rgba(${oc.r}, ${oc.g}, ${oc.b}, ${cfg.brightness * 0.5})`);
                gradient.addColorStop(1, `rgba(${oc.r}, ${oc.g}, ${oc.b}, 0)`);
                ctx.fillStyle = gradient;
                ctx.beginPath();
                ctx.arc(x, y, cfg.size, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalCompositeOperation = 'source-over';
    }
}

function updateParticles() {
    const particles = GameState.vizState.particles;
    const dt = Math.min(3, (GameController.frameDelta || 16.67) / 16.67);

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        p.lat += p.vy * 0.00001 * dt;
        p.lng += p.vx * 0.00001 * dt;

        p.life -= p.decay * dt;
        p.vx *= Math.pow(0.97, dt);
        p.vy *= Math.pow(0.97, dt);

        if (p.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

function drawParticles(ctx) {
    if (GameState.vizState.particles.length === 0) return;

    // Use sprites for particles (no shadowBlur!)
    ctx.globalCompositeOperation = 'lighter';
    const sprites = AmbientViz.sprites;
    const spriteSize = AmbientViz.spriteSize;

    for (const p of GameState.vizState.particles) {
        const screen = GameState.map.project([p.lng, p.lat]);

        // Pick sprite based on particle type
        let sprite;
        if (p.type === 'explore') {
            sprite = p.life > 0.5 ? sprites.glowCyan : sprites.glowPurple;
        } else if (p.type === 'path') {
            sprite = sprites.glowCyan;
        } else {
            sprite = sprites.glowWhite;
        }

        const size = spriteSize * p.size * p.life * 0.5;
        ctx.globalAlpha = p.life * 0.7;
        ctx.drawImage(sprite, screen.x - size / 2, screen.y - size / 2, size, size);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
}

function clearVisualizationState() {
    const viz = GameState.vizState;

    viz.exploredSet.clear();
    viz.nodeHeat.clear();
    viz.edgeHeat.clear();
    viz.discoveryTime.clear();
    viz.particles = [];
    viz.phase = 'idle';
    viz.pathProgress = 0;
    viz.optimalRevealStartTime = 0;
    viz.optimalRevealEndTime = 0;
    viz.settleStartTime = 0;
    viz.settleDuration = 0;
    viz.coolingEdges=[];viz.lastHeatFrame=0;

    // Clear WebGL heat data
    if (GameState.useWebGL && WebGLRenderer.canUseWebGL) {
        WebGLRenderer.clearHeat();
    }

    GameState.vizCtx.clearRect(0, 0, GameState.vizCanvas.width, GameState.vizCanvas.height);
}

function clearVisualization() {
    const viz = GameState.vizState;

    viz.active = false;
    if (viz.animationId) {
        cancelAnimationFrame(viz.animationId);
        viz.animationId = null;
    }

    clearVisualizationState();
    clearScreenSpaceTransientEffects({ preservePreview: shouldRenderInteractivePathOverlay() });

    // Clear visualization canvas
    if (GameState.vizCtx) {
        GameState.vizCtx.clearRect(0, 0, GameState.vizCanvas.width, GameState.vizCanvas.height);
    }

    // Redraw road network if custom view is enabled
    if (GameState.showCustomRoads) {
        drawRoadNetwork();
    }
}

// =============================================================================
// PATH DISTANCE SYSTEM - Single Source of Truth
// =============================================================================

/**
 * Add a point to the user's path using micro A* routing.
 * Finds the shortest path from the last node to the clicked location.
 * This ensures the path always follows valid roads.
 */
function addPointToUserPath(lat, lng) {
    const anchorContext = getAnchorSnapContext();
    const snapTarget = findSnapTarget(lat, lng);
    if (!snapTarget) return false;

    let clickDistance = 0;

    const targetNode = snapTarget.type === 'node'
        ? snapTarget.nodeId
        : createVirtualNode(snapTarget.point, snapTarget.fromNode, snapTarget.toNode);

    const lastNode = GameState.userPathNodes[GameState.userPathNodes.length - 1];

    // Avoid duplicate consecutive nodes
    if (targetNode === lastNode) return false;

    // Start challenge timer on first actual click (not the initial start node)
    if (GameState.gameMode === 'challenge' && GameState.challengeState && !GameState.challengeState.startTime) {
        GameState.challengeState.startTime = Date.now();
        console.log('[Challenge] Timer started');
    }

    // Check max segment distance (prevents clicking directly on endpoint unless Explorer Unlimited is selected)
    if (!PathfindrExplorerRange.isUnlimited()) {
        const lastPos = GameState.nodes.get(lastNode);
        const targetPos = GameState.nodes.get(targetNode);
        if (lastPos && targetPos) {
            clickDistance = haversineDistance(lastPos.lat, lastPos.lng, targetPos.lat, targetPos.lng);
            const maxDistance = getRouteReachKm();
            if (clickDistance > maxDistance) {
                showDistanceRejectionFeedback();
                return false;
            }
        }
    }

    // Use micro A* to find the path along roads
    const microPath = findShortestPathBetween(lastNode, targetNode);

    // Check actual routed distance (prevents highway detours)
    if (microPath.length > 1 && !PathfindrExplorerRange.isUnlimited()) {
        const routedDistance = calculateNodePathDistance(microPath);
        const maxRouteDistance = getMaxRoutedSegmentDistanceKm(clickDistance, snapTarget, anchorContext);

        if (routedDistance > maxRouteDistance) {
            showDistanceRejectionFeedback();
            return false;
        }
    }

    if (microPath.length === 0) {
        // Never invent a connection across a railway, bridge deck or disconnected road.
        pruneUnusedVirtualNodes(getReferencedVirtualNodeIds(GameState.userPathNodes));
        return false;
    } else {
        // Add all nodes from the micro path (skip first since it's already in path)
        const newNodes = microPath.slice(1);

        // Start trace animation for visual feedback
        if (!PathfindrTrace.active) startTraceAnimation(microPath);

        // Add all intermediate nodes
        for (const nodeId of newNodes) {
            if(PathfindrTrace.active&&GameState.userPathNodes.at(-2)===nodeId){GameState.userPathNodes.pop();continue;}
            GameState.userPathNodes.push(nodeId);
        }
    }

    // Haptic feedback when node is snapped
    if (!PathfindrTrace.active) GameHaptics.nodeSnap();

    recalculateUserDistance();
    updateAllDistanceDisplays();

    // Auto-complete: if user reached (or is very close to) the end node
    if (GameState.userPathNodes.length >= CONFIG.minRoutePoints) {
        const endPos = GameState.nodes.get(GameState.endNode);
        const lastAddedNode = GameState.userPathNodes[GameState.userPathNodes.length - 1];
        const nodePos = GameState.nodes.get(lastAddedNode);

        // Check if exact match OR within 30 meters of end node
        const isAtEnd = lastAddedNode === GameState.endNode ||
            (endPos && nodePos && haversineDistance(nodePos.lat, nodePos.lng, endPos.lat, endPos.lng) < 0.03);

        if (isAtEnd) {
            if (PathfindrTrace.active) return true;
            // Haptic feedback when path reaches destination
            GameHaptics.pathComplete();

            // If close but not exactly at end, add endNode to complete the path
            if (lastAddedNode !== GameState.endNode) {
                const finalPath = findShortestPathBetween(lastAddedNode, GameState.endNode);
                if (finalPath.length > 1) {
                    for (const nodeId of finalPath.slice(1)) {
                        GameState.userPathNodes.push(nodeId);
                    }
                } else {
                    GameState.userPathNodes.push(GameState.endNode);
                }
                recalculateUserDistance();
                updateAllDistanceDisplays();
            }

            // Handle completion based on game mode
            if (GameState.gameMode === 'explorer') {
                // In explorer mode, show comparison visualization
                setTimeout(() => {
                    if (!GameState.vizState.active) {
                        showExplorerComparison();
                    }
                }, 300);
            } else {
                // Competitive mode - auto-submit
                setTimeout(() => {
                    if (!GameState.vizState.active) {
                        submitRoute();
                    }
                }, 300);
            }
        }
    }

    return true;
}

/**
 * Show visual feedback when a click is rejected due to distance limit.
 */
function showDistanceRejectionFeedback() {
    if (GameState.drawCanvas) {
        GameState.drawCanvas.classList.add('distance-rejected');
        setTimeout(() => {
            GameState.drawCanvas.classList.remove('distance-rejected');
        }, 300);
    }
    // Play a subtle error sound if audio is available
    if (typeof playSound === 'function') {
        playSound('error', 0.3);
    }
    // Haptic warning for rejected tap
    GameHaptics.warning();
}

/**
 * Start the electric trace animation for a new path segment.
 */
function startTraceAnimation(pathNodes) {
    if (pathNodes.length < 2) return;

    // Convert path nodes to screen coordinates
    const segments = [];
    for (let i = 0; i < pathNodes.length - 1; i++) {
        const fromPos = GameState.nodes.get(pathNodes[i]);
        const toPos = GameState.nodes.get(pathNodes[i + 1]);
        if (fromPos && toPos) {
            segments.push({
                fromLat: fromPos.lat, fromLng: fromPos.lng,
                toLat: toPos.lat, toLng: toPos.lng
            });
        }
    }

    GameState.traceAnimation = {
        active: true,
        segments,
        progress: 0,
        startTime: performance.now(),
        duration: Math.min(150, 50 + segments.length * 15), // Scale with path length, max 150ms
    };
}

/**
 * Render the electric trace animation.
 * Called from the ambient render loop.
 */
function renderTraceAnimation(ctx) {
    const trace = GameState.traceAnimation;
    if (!trace.active || trace.segments.length === 0) return;

    // Get current visualization's exploration color for trace animation
    const theme = getCurrentVizTheme();
    const tc = theme.base; // Trace uses exploration color

    const elapsed = performance.now() - trace.startTime;
    const totalDuration = trace.duration;
    trace.progress = Math.min(1, elapsed / totalDuration);

    // Calculate how many segments to show and the progress within the current segment
    const totalSegments = trace.segments.length;
    const overallProgress = trace.progress * totalSegments;
    const completedSegments = Math.floor(overallProgress);
    const currentSegmentProgress = overallProgress - completedSegments;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw completed segments (full glow)
    for (let i = 0; i < completedSegments && i < totalSegments; i++) {
        const seg = trace.segments[i];
        const from = GameState.map.project([seg.fromLng, seg.fromLat]);
        const to = GameState.map.project([seg.toLng, seg.toLat]);

        // Glow - using exploration color
        ctx.strokeStyle = `rgba(${tc.r}, ${tc.g}, ${tc.b}, 0.4)`;
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();

        // Core
        ctx.strokeStyle = `rgba(${tc.r}, ${tc.g}, ${tc.b}, 0.9)`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
    }

    // Draw current segment (partial, with bright leading edge)
    if (completedSegments < totalSegments) {
        const seg = trace.segments[completedSegments];
        const from = GameState.map.project([seg.fromLng, seg.fromLat]);
        const to = GameState.map.project([seg.toLng, seg.toLat]);

        // Interpolate position
        const currentX = from.x + (to.x - from.x) * currentSegmentProgress;
        const currentY = from.y + (to.y - from.y) * currentSegmentProgress;

        // Trail glow
        ctx.strokeStyle = `rgba(${tc.r}, ${tc.g}, ${tc.b}, 0.3)`;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currentX, currentY);
        ctx.stroke();

        // Trail core
        ctx.strokeStyle = `rgba(${tc.r}, ${tc.g}, ${tc.b}, 0.8)`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(currentX, currentY);
        ctx.stroke();

        // Bright leading edge (white hot)
        const sprite = AmbientViz.sprites.glowWhite;
        if (sprite) {
            const size = 40;
            ctx.globalAlpha = 0.9;
            ctx.drawImage(sprite, currentX - size/2, currentY - size/2, size, size);
            ctx.globalAlpha = 1;
        }
    }

    // End animation when complete
    if (trace.progress >= 1) {
        trace.active = false;
    }

    ctx.globalCompositeOperation = 'source-over';
}

/**
 * Recalculate the user's path distance from raw drawn points.
 * This measures the actual line the user drew, not snapped nodes.
 */
function recalculateUserDistance() {
    // With click-based routing, calculate distance from the actual snapped path
    GameState.userDistance = calculateNodePathDistance(GameState.userPathNodes);
}

/**
 * Calculate the total distance of a path defined by node IDs.
 * Used for A* optimal path calculation.
 */
function calculateNodePathDistance(nodeIds) {
    if (!nodeIds || nodeIds.length < 2) return 0;

    let total = 0;
    for (let i = 0; i < nodeIds.length - 1; i++) {
        const posA = GameState.nodes.get(nodeIds[i]);
        const posB = GameState.nodes.get(nodeIds[i + 1]);
        if (posA && posB) {
            total += haversineDistance(posA.lat, posA.lng, posB.lat, posB.lng);
        }
    }
    return total;
}

/**
 * Update ALL distance displays from the single source of truth.
 * This ensures consistency across the entire UI.
 */
function updateAllDistanceDisplays() {
    const distStr = GameState.userDistance.toFixed(2);

    // HUD display (new floating bar) - has nested km unit
    const hudDist = document.getElementById('drawn-distance');
    if (hudDist) {
        hudDist.innerHTML = `${distStr}<span class="hud-unit">km</span>`;
    }

    // Mobile bottom bar distance
    const mobileDist = document.getElementById('mobile-distance');
    if (mobileDist) mobileDist.textContent = distStr;

    // Bottom bar display (results panel)
    const bottomDist = document.getElementById('user-distance');
    if (bottomDist) bottomDist.textContent = `${distStr} km`;

    // Debug panel (if visible)
    const debugDist = document.getElementById('debug-user-dist');
    if (debugDist) debugDist.textContent = `${distStr} km`;

    // Points count
    const pointsEl = document.getElementById('drawn-points');
    if (pointsEl) pointsEl.textContent = GameState.userPathNodes.length;
}

/**
 * Clear the user's path completely.
 */
function resetUserPath() {
    GameState.assistedRound = false;
    PathfindrTrace.undoStack = [];
    pruneUnusedVirtualNodes();
    GameState.userPathNodes = [];
    GameState.userDrawnPoints = [];  // Reset raw drawn points
    GameState.userDistance = 0;
    GameState.touchPreviewActive = false;
    clearSnapPreview({ redraw: false });
    if (GameState.drawCtx) {
        GameState.drawCtx.clearRect(0, 0, GameState.drawCanvas.width, GameState.drawCanvas.height);
    }

    // Clear electricity animation state
    GameState.userPathElectricity.pulses = [];
    GameState.userPathElectricity.lastPulseTime = 0;

    // Handle hidden submit button gracefully
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.disabled = true;

    const distLabel = document.getElementById('distance-label');
    if (distLabel) distLabel.textContent = 'Distance';

    updateAllDistanceDisplays();
}

// =============================================================================
// SCORING
// =============================================================================

function calculateAndShowScore() {
    // User distance comes from the SINGLE SOURCE OF TRUTH
    const userDistance = GameState.userDistance;

    // Calculate optimal distance using the same function
    const optimalDistance = calculateNodePathDistance(GameState.optimalPath);

    let efficiency;
    if (optimalDistance === 0 || userDistance === 0) {
        efficiency = 0;
    } else {
        efficiency = Math.min(100, (optimalDistance / userDistance) * 100);
    }

    const routeScore = GameState.assistedRound ? 0 : Math.round((efficiency / 100) * CONFIG.maxScore);
    const collectionBonus = window.PathfindrCollections?.consumeBonus() || 0;
    const roundScore = routeScore + collectionBonus;
    GameState.totalScore += roundScore;

    // Store round data for game-over summary
    if (!GameState.roundScores) GameState.roundScores = [];
    GameState.roundScores.push({
        round: GameState.currentRound,
        elapsedMs: window.PathfindrRoundTimer?.elapsed() || 0,
        score: roundScore, routeScore, collectionBonus,
        assisted: !!GameState.assistedRound,
        efficiency: efficiency,
        userDistance: userDistance,
        optimalDistance: optimalDistance
    });
    window.PathfindrRanked?.score();
    window.PathfindrSharedGame?.capture({score:routeScore,userDistance,optimalDistance,elapsedMs:window.PathfindrRoundTimer?.elapsed()||0,assisted:!!GameState.assistedRound});

    // Only regular solo rounds advance ad pacing. Shared runs and spectator
    // modes never contribute or surface an interstitial.
    if (!window.PathfindrSharedGame?.active() &&
        (GameState.gameMode === 'competitive' || GameState.gameMode === 'challenge') &&
        typeof PathfindrAds !== 'undefined') {
        PathfindrAds.recordCompletedRound();
    }

    // Update the round legend in HUD
    updateRoundLegend();

    // Save round to persistent history for visualization
    const exploredEdgeKeys = Array.from(GameState.vizState.edgeHeat.keys());
    RoundHistory.addRound(
        GameState.currentRound,
        exploredEdgeKeys,
        GameState.optimalPath,
        GameState.userPathNodes
    );

    // Submit score to Supabase (if logged in)
    if (!GameState.assistedRound && !window.PathfindrSharedGame?.active() && typeof PathfindrAuth !== 'undefined' && PathfindrAuth.isLoggedIn()) {
        const mapCenter = GameState.map.getCenter();
        const locationName = document.getElementById('current-location')?.textContent || 'Unknown';

        // Convert node IDs to lat/lng coordinates for storage
        const userPathCoords = GameState.userPathNodes
            .map(nodeId => GameState.nodes.get(nodeId))
            .filter(pos => pos != null)
            .map(pos => ({ lat: pos.lat, lng: pos.lng }));

        const optimalPathCoords = GameState.optimalPath
            .map(nodeId => GameState.nodes.get(nodeId))
            .filter(pos => pos != null)
            .map(pos => ({ lat: pos.lat, lng: pos.lng }));

        PathfindrAuth.submitScore({
            efficiency: efficiency,
            locationName: locationName,
            centerLat: mapCenter.lat,
            centerLng: mapCenter.lng,
            zoomLevel: GameState.map.getZoom(),
            roundNumber: GameState.currentRound,
            userPath: userPathCoords,
            optimalPath: optimalPathCoords,
        }).then(result => {
            if (result.success) {
                console.log('[Game] Score submitted for round', GameState.currentRound);
            }
        }).catch(err => {
            console.warn('[Game] Score submission failed:', err);
        });

        // Update city leaderboard
        if (!window.PathfindrRanked && typeof CityLeaderboard !== 'undefined') {
            CityLeaderboard.submitScore(locationName, efficiency);
        }

        // Submit challenge entry if in challenge mode
        if (GameState.gameMode === 'challenge' && GameState.challengeState?.activeChallenge) {
            submitChallengeEntry(efficiency, {
                userPath: userPathCoords,
                optimalPath: optimalPathCoords,
                userDistance: userDistance,
                optimalDistance: optimalDistance,
            }).then(result => {
                if (result) {
                    console.log('[Challenge] Entry submitted, rank:', result.new_rank);
                    // Show challenge-specific results
                    showChallengeResults(efficiency, result.new_rank);
                }
            }).catch(err => {
                console.warn('[Challenge] Entry submission failed:', err);
            });
        }
    }

    // Analytics: Track round completion
    if (typeof PathfindrAnalytics !== 'undefined') {
        PathfindrAnalytics.trackRoundComplete(
            GameState.currentRound,
            efficiency,
            userDistance * 1000,  // Convert to meters
            optimalDistance * 1000
        );
    }

    // Check for new achievements after round
    if (typeof PathfindrAchievements !== 'undefined' && PathfindrAuth?.isLoggedIn()) {
        PathfindrAchievements.checkAchievements();
    }

    // Play the path found sound and haptic
    SoundEngine.pathFound();
    GameHaptics.roundEnd();

    // Update displays - user distance already shown via updateAllDistanceDisplays()
    document.getElementById('optimal-distance').textContent = `${optimalDistance.toFixed(2)} km`;
    document.getElementById('efficiency').textContent = `${efficiency.toFixed(0)}%`;

    // Update result meta (round and total)
    const resultRound = document.getElementById('result-round');
    if (resultRound) resultRound.textContent = GameState.currentRound;

    const resultTotal = document.getElementById('result-total');
    if (resultTotal) resultTotal.textContent = GameState.totalScore;

    // Update comparison bars (animate width based on distances)
    const maxDist = Math.max(userDistance, optimalDistance);
    const userBar = document.getElementById('user-bar');
    const optimalBar = document.getElementById('optimal-bar');

    if (userBar && optimalBar && maxDist > 0) {
        // Delay bar animation for visual effect
        setTimeout(() => {
            userBar.style.width = `${(userDistance / maxDist) * 100}%`;
            optimalBar.style.width = `${(optimalDistance / maxDist) * 100}%`;
        }, 100);
    }

    // Update debug panel optimal distance
    const debugOptimal = document.getElementById('debug-optimal-dist');
    if (debugOptimal) debugOptimal.textContent = `${optimalDistance.toFixed(3)} km`;

    // Update next button text
    const nextBtn = document.getElementById('next-round-btn');
    if (nextBtn) {
        if (GameState.currentRound >= (window.PathfindrSharedGame?.roundCount() || CONFIG.totalRounds)) {
            nextBtn.innerHTML = `<span>${GameState.continuousPlay.enabled?'Next City':'Session Results'}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>`;
        } else {
            nextBtn.innerHTML = `<span>Next Round</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>`;
        }
    }

    if (window.PathfindrPinnedChallenge?.handleResult?.({
        roundScore,
        efficiency,
        userDistance,
        optimalDistance,
        assisted: Boolean(GameState.assistedRound),
        userPathNodes: GameState.userPathNodes,
        optimalPath: GameState.optimalPath,
    })) {
        return;
    }

    showResults();
    let assistance=document.getElementById('assisted-result');
    if(!assistance){assistance=document.createElement('p');assistance.id='assisted-result';document.getElementById('results-panel').prepend(assistance);}
    assistance.hidden=!GameState.assistedRound;
    assistance.textContent='Assisted finish · unranked · 0 points';

    // Animate score count-up with ticks
    animateScoreCountUp(roundScore, efficiency);
}

async function animateScoreCountUp(targetScore, targetEfficiency) {
    const scoreEl = document.getElementById('round-score');
    const headerScoreEl = document.getElementById('current-score');
    const efficiencyEl = document.getElementById('efficiency');
    const previousTotal = GameState.totalScore - targetScore;
    const round = GameState.currentRound;
    const valid = () => GameController.phase === GamePhase.RESULTS && GameState.currentRound === round;
    const dial = efficiencyEl?.closest('.hero-efficiency');
    const setEfficiency = value => {
        if (efficiencyEl) efficiencyEl.textContent = `${Math.round(value)}%`;
        dial?.style.setProperty('--efficiency', Math.max(0, Math.min(100, value)));
    };

    let currentScore = matchMedia('(prefers-reduced-motion: reduce)').matches ? targetScore : 0;
    let currentEfficiency = 0;
    const scoreIncrement = Math.max(1, Math.ceil(targetScore / 30)); // ~30 ticks
    const efficiencyIncrement = targetEfficiency / 30;
    const delay = 35; // ms between ticks

    while (currentScore < targetScore) {
        if (!valid()) return;
        currentScore = Math.min(currentScore + scoreIncrement, targetScore);
        currentEfficiency = Math.min(currentEfficiency + efficiencyIncrement, targetEfficiency);

        scoreEl.textContent = currentScore;
        headerScoreEl.textContent = previousTotal + currentScore;
        setEfficiency(currentEfficiency);

        SoundEngine.tick();
        await sleep(delay);
    }

    // A fast Next Round must not let a stale count-up overwrite the new HUD.
    if (!valid()) return;
    scoreEl.textContent = targetScore;
    headerScoreEl.textContent = GameState.totalScore;
    setEfficiency(targetEfficiency);
}

// snapPathToRoads() removed - snapping now happens in real-time via addPointToUserPath()

function getSnapRadiusMeters() {
    const map=GameState.map,center=map.getCenter();
    const pixel=map.project([center.lng,center.lat]);
    const radius=PathfindrRouteInput.targetPixels(map.getZoom(),matchMedia('(pointer: coarse)').matches);
    const edge=map.unproject([pixel.x+radius,pixel.y]);
    return Math.min(1200,Math.max(12,haversineDistance(center.lat,center.lng,edge.lat,edge.lng)*1000));
}

const EXPLORER_RANGE_KEY = 'pathfindr_explorer_range_v1';
const EXPLORER_RANGE_PRESETS = [
    { id: 'classic', label: 'Classic (200m)', shortLabel: 'Classic', km: 0.2 },
    { id: 'tight', label: 'Strict (100m)', shortLabel: '100m', km: 0.1 },
    { id: 'wide', label: 'Wide (500m)', shortLabel: '500m', km: 0.5 },
    { id: 'free', label: 'Unlimited', shortLabel: 'Free', km: Infinity },
];

const PathfindrExplorerRange = (() => {
    let current = 'classic';
    try {
        const saved = localStorage.getItem(EXPLORER_RANGE_KEY);
        if (EXPLORER_RANGE_PRESETS.some(p => p.id === saved)) current = saved;
    } catch {}
    return {
        presets: EXPLORER_RANGE_PRESETS,
        get() { return EXPLORER_RANGE_PRESETS.find(p => p.id === current) || EXPLORER_RANGE_PRESETS[0]; },
        set(id) {
            if (!EXPLORER_RANGE_PRESETS.some(p => p.id === id)) return;
            current = id;
            try { localStorage.setItem(EXPLORER_RANGE_KEY, id); } catch {}
            GameState.previewRouteCache?.clear?.();
            window.PathfindrModeDock?.render?.();
        },
        cycle() {
            const idx = EXPLORER_RANGE_PRESETS.findIndex(p => p.id === current);
            const next = EXPLORER_RANGE_PRESETS[(idx + 1) % EXPLORER_RANGE_PRESETS.length];
            this.set(next.id);
            showToast(`Tap range: ${next.label}`, 2000);
            return next;
        },
        isUnlimited() { return GameState.gameMode === 'explorer' && this.get().km === Infinity; },
    };
})();
window.PathfindrExplorerRange = PathfindrExplorerRange;

function getRouteReachKm(){
    if (GameState.gameMode === 'explorer') {
        const preset = PathfindrExplorerRange.get();
        if (!Number.isFinite(preset.km)) return Infinity;
        const base = preset.km;
        const map=GameState.map,anchor=GameState.nodes.get(getActivePathAnchorNode());
        if(!map||!anchor)return base;
        const p=map.project([anchor.lng,anchor.lat]),edge=map.unproject([p.x+64,p.y]);
        return Math.min(base*4,Math.max(base,haversineDistance(anchor.lat,anchor.lng,edge.lat,edge.lng)));
    }
    const base=CONFIG.segmentDistance[GameState.difficulty]||CONFIG.segmentDistance.medium;
    const map=GameState.map,anchor=GameState.nodes.get(getActivePathAnchorNode());
    if(!map||!anchor)return base;
    const p=map.project([anchor.lng,anchor.lat]),edge=map.unproject([p.x+64,p.y]);
    return Math.min(base*4,Math.max(base,haversineDistance(anchor.lat,anchor.lng,edge.lat,edge.lng)));
}

async function finishRouteAssisted(){
    if(!shouldHandlePathInput() || GameState.assistedRound)return false;
    PathfindrTrace.cancel?.();
    const anchor=getActivePathAnchorNode(),tail=findShortestPathBetween(anchor,GameState.endNode);
    window.PathfindrRouteReports?.record({build:PathfindrConfig.app.buildId,city:GameState.currentCity?.name||'Unknown',mode:GameState.gameMode,zoom:GameState.map.getZoom(),input:PathfindrTrace.mode,anchor:GameState.nodes.get(anchor),end:GameState.nodes.get(GameState.endNode),reason:tail.length?'assisted_finish':'disconnected_graph'});
    if(!tail.length)return false;
    GameState.assistedRound=true;
    if(!GameState.userPathNodes.length)GameState.userPathNodes=[anchor];
    GameState.userPathNodes.push(...tail.slice(1));
    recalculateUserDistance();updateAllDistanceDisplays();redrawUserPath();
    await submitRoute();return true;
}

function getCanonicalEdgeKey(nodeA, nodeB) {
    return nodeA < nodeB ? `${nodeA}-${nodeB}` : `${nodeB}-${nodeA}`;
}

function normalizeLayerValue(layer) {
    const parsed = Number(layer);
    return Number.isFinite(parsed) ? parsed : 0;
}

function getEdgeStructureSignature(edge) {
    if (!edge) return 'surface:0';

    if (edge.tunnel) return `tunnel:${normalizeLayerValue(edge.layer)}`;
    if (edge.bridge) return `bridge:${normalizeLayerValue(edge.layer)}`;
    return `surface:${normalizeLayerValue(edge.layer)}`;
}

function getHighwaySnapPenalty(highway) {
    if (!highway) return 0;
    return SNAP_HIGHWAY_PENALTIES[highway] || 0;
}

function getAnchorSnapContext() {
    const anchorNodeId = getActivePathAnchorNode();
    if (!anchorNodeId) return null;

    const anchorPos = GameState.nodes.get(anchorNodeId);
    if (!anchorPos) return null;

    let previousNodeId = null;
    if (GameState.userPathNodes.length >= 2 && GameState.userPathNodes[GameState.userPathNodes.length - 1] === anchorNodeId) {
        previousNodeId = GameState.userPathNodes[GameState.userPathNodes.length - 2];
    }

    let edgeKey = null;
    if (anchorPos.virtual && anchorPos.edgeKey) {
        edgeKey = anchorPos.edgeKey;
    } else if (previousNodeId != null) {
        edgeKey = getCanonicalEdgeKey(previousNodeId, anchorNodeId);
    }

    const edge = edgeKey ? GameState.edgeLookup.get(edgeKey) : null;
    let forward = null;

    if (previousNodeId != null) {
        const previousPos = GameState.nodes.get(previousNodeId);
        if (previousPos) {
            const scale = Math.cos(anchorPos.lat * Math.PI / 180);
            const dx = (anchorPos.lng - previousPos.lng) * scale;
            const dy = anchorPos.lat - previousPos.lat;
            const length = Math.sqrt((dx * dx) + (dy * dy));
            if (length > 0) {
                forward = { x: dx / length, y: dy / length };
            }
        }
    }

    return {
        anchorNodeId,
        anchorPos,
        previousNodeId,
        edgeKey,
        edge,
        structure: getEdgeStructureSignature(edge),
        forward,
    };
}

function scoreSnapEdgeCandidate(edge, distanceMeters, snappedPoint, anchorContext) {
    let score = distanceMeters;
    if (!edge) return score;

    const anchorEdge = anchorContext?.edge;
    const candidateEdgeKey = getCanonicalEdgeKey(edge.from, edge.to);
    const candidateStructure = getEdgeStructureSignature(edge);
    const sameStructure = !!anchorEdge && candidateStructure === anchorContext.structure;
    const sameName = !!anchorEdge?.name && !!edge.name && anchorEdge.name === edge.name;
    const sameHighway = !!anchorEdge?.highway && anchorEdge.highway === edge.highway;

    if (candidateEdgeKey === anchorContext?.edgeKey) score -= 34;
    if (sameName) score -= 18;
    if (sameHighway) score -= 8;
    if (sameStructure && candidateStructure !== 'surface:0') score -= 16;

    let highwayPenalty = getHighwaySnapPenalty(edge.highway);
    if (sameName || sameHighway || candidateEdgeKey === anchorContext?.edgeKey) {
        highwayPenalty *= 0.35;
    }
    score += highwayPenalty;

    if (anchorContext?.forward && snappedPoint) {
        const scale = Math.cos(anchorContext.anchorPos.lat * Math.PI / 180);
        const dx = (snappedPoint.lng - anchorContext.anchorPos.lng) * scale;
        const dy = snappedPoint.lat - anchorContext.anchorPos.lat;
        const length = Math.sqrt((dx * dx) + (dy * dy));

        if (length > 0) {
            const alignment = ((dx / length) * anchorContext.forward.x) + ((dy / length) * anchorContext.forward.y);
            if (alignment >= 0) {
                score -= alignment * 10;
            } else {
                score += Math.abs(alignment) * 16;
            }
        }
    }

    // Continuity is a tie-breaker, not permission to ignore the pointer.
    return distanceMeters + Math.max(-6, Math.min(10, score-distanceMeters));
}

function getSnapEdgeMeta(snapTarget) {
    if (!snapTarget || snapTarget.type !== 'edge') return null;
    return GameState.edgeLookup.get(getCanonicalEdgeKey(snapTarget.fromNode, snapTarget.toNode)) || null;
}

function getMaxRoutedSegmentDistanceKm(clickDistanceKm, snapTarget, anchorContext) {
    const maxDistanceKm = getRouteReachKm();
    let maxRouteDistanceKm = maxDistanceKm * 3;

    const snapEdge = getSnapEdgeMeta(snapTarget);
    const anchorEdge = anchorContext?.edge;
    const sameNamedRoad = !!anchorEdge?.name && !!snapEdge?.name && anchorEdge.name === snapEdge.name;
    const sameStructuredRoad = !!anchorEdge && !!snapEdge &&
        getEdgeStructureSignature(anchorEdge) === getEdgeStructureSignature(snapEdge) &&
        getEdgeStructureSignature(snapEdge) !== 'surface:0';

    if (sameNamedRoad || sameStructuredRoad) {
        maxRouteDistanceKm = Math.max(maxRouteDistanceKm, maxDistanceKm * 4.5);
    } else if (snapEdge?.highway?.endsWith('_link')) {
        maxRouteDistanceKm = Math.max(maxRouteDistanceKm, maxDistanceKm * 3.75);
    }

    return Math.max(maxRouteDistanceKm, clickDistanceKm + 0.12);
}

function upsertEdgeNeighbor(nodeId, neighborId, weight) {
    if (!GameState.edges.has(nodeId)) GameState.edges.set(nodeId, []);

    const neighbors = GameState.edges.get(nodeId);
    const existing = neighbors.find((edge) => edge.neighbor === neighborId);
    if (existing) {
        existing.weight = Math.min(existing.weight, weight);
        return;
    }

    neighbors.push({ neighbor: neighborId, weight });
}

function connectNodesBidirectionally(nodeA, nodeB, weight) {
    upsertEdgeNeighbor(nodeA, nodeB, weight);
    upsertEdgeNeighbor(nodeB, nodeA, weight);
}

function removeEdgeNeighbor(nodeId, neighborId) {
    const neighbors = GameState.edges.get(nodeId);
    if (!neighbors) return;

    const filtered = neighbors.filter((edge) => edge.neighbor !== neighborId);
    if (filtered.length === 0) {
        GameState.edges.delete(nodeId);
        return;
    }

    GameState.edges.set(nodeId, filtered);
}

function getReferencedVirtualNodeIds(nodeIds = []) {
    const keep = new Set();

    for (const nodeId of nodeIds) {
        if (GameState.nodes.get(nodeId)?.virtual) {
            keep.add(nodeId);
        }
    }

    return keep;
}

function pruneUnusedVirtualNodes(keepNodeIds = new Set()) {
    if (!GameState.virtualNodeIds || GameState.virtualNodeIds.size === 0) return;

    const removableNodeIds = Array.from(GameState.virtualNodeIds).filter((nodeId) => !keepNodeIds.has(nodeId));
    if (removableNodeIds.length === 0) return;

    GameState.previewRouteCache.clear();

    for (const nodeId of removableNodeIds) {
        const neighbors = [...(GameState.edges.get(nodeId) || [])];
        for (const edge of neighbors) {
            removeEdgeNeighbor(edge.neighbor, nodeId);
        }

        GameState.edges.delete(nodeId);
        GameState.nodes.delete(nodeId);
        GameState.virtualNodeIds.delete(nodeId);
    }
}

function findReusableVirtualNode(point, edgeKey) {
    const reuseThresholdKm = 0.005; // 5 meters keeps repeated clicks on the same spot stable

    for (const nodeId of GameState.virtualNodeIds) {
        const nodePos = GameState.nodes.get(nodeId);
        if (!nodePos?.virtual || nodePos.edgeKey !== edgeKey) continue;

        const dist = haversineDistance(point.lat, point.lng, nodePos.lat, nodePos.lng);
        if (dist <= reuseThresholdKm) {
            return nodeId;
        }
    }

    return null;
}

function findNearestNodeWithDist(lat, lng, options = {}) {
    const { ignoreVirtual = true, maxDistanceMeters = null } = options;
    let nearestNode = null;
    let nearestDist = Infinity;

    // Only search within the largest connected component to avoid disconnected nodes
    const validNodes = GameState.debug.largestComponentNodes || GameState.nodes;
    const indexedNodeIds = Number.isFinite(maxDistanceMeters)
        ? RoadSpatialIndex.queryNodeIds(lat, lng, maxDistanceMeters)
        : null;
    const nodeIds = indexedNodeIds || GameState.nodes.keys();

    for (const nodeId of nodeIds) {
        const pos = GameState.nodes.get(nodeId);
        if (!pos) continue;
        // Skip nodes not in the largest component
        if (validNodes instanceof Set && !validNodes.has(nodeId)) continue;
        if (ignoreVirtual && pos?.virtual) continue;

        const dist = haversineDistance(lat, lng, pos.lat, pos.lng) * 1000; // meters
        if (dist < nearestDist) {
            nearestDist = dist;
            nearestNode = nodeId;
        }
    }

    return { nodeId: nearestNode, distance: nearestDist };
}

function findNearestNode(lat, lng) {
    return findNearestNodeWithDist(lat, lng).nodeId;
}

function findNearestEdgePoint(lat, lng, maxDistanceMeters, options = {}) {
    const { anchorContext = null } = options;
    const originLat = lat;
    const originLng = lng;
    const originLatRad = originLat * Math.PI / 180;
    const metersPerDegLat = 111320;
    const metersPerDegLng = 111320 * Math.cos(originLatRad);

    const maxLatDelta = maxDistanceMeters / metersPerDegLat;
    const maxLngDelta = metersPerDegLng > 0 ? maxDistanceMeters / metersPerDegLng : maxLatDelta;

    let best = null;
    const candidates=[];
    let bestDist = Infinity;
    let bestScore = Infinity;

    const validNodes = GameState.debug.largestComponentNodes;

    const indexedEdges = RoadSpatialIndex.queryEdges(lat, lng, maxDistanceMeters);
    const candidateEdges = indexedEdges || GameState.edgeList;

    for (const edge of candidateEdges) {
        const posA = edge.fromPos;
        const posB = edge.toPos;

        // Skip edges not in the largest component (if available)
        if (validNodes instanceof Set && (!validNodes.has(edge.from) || !validNodes.has(edge.to))) continue;

        // Quick bounding box filter around the click
        if (posA.lat < originLat - maxLatDelta && posB.lat < originLat - maxLatDelta) continue;
        if (posA.lat > originLat + maxLatDelta && posB.lat > originLat + maxLatDelta) continue;
        if (posA.lng < originLng - maxLngDelta && posB.lng < originLng - maxLngDelta) continue;
        if (posA.lng > originLng + maxLngDelta && posB.lng > originLng + maxLngDelta) continue;

        // Convert to local meters with click as origin
        const ax = (posA.lng - originLng) * metersPerDegLng;
        const ay = (posA.lat - originLat) * metersPerDegLat;
        const bx = (posB.lng - originLng) * metersPerDegLng;
        const by = (posB.lat - originLat) * metersPerDegLat;

        const abx = bx - ax;
        const aby = by - ay;
        const abLenSq = (abx * abx) + (aby * aby);
        if (abLenSq === 0) continue;

        // Project origin (0,0) onto segment AB
        let t = -((ax * abx) + (ay * aby)) / abLenSq;
        t = Math.max(0, Math.min(1, t));

        const cx = ax + abx * t;
        const cy = ay + aby * t;
        const dist = Math.sqrt((cx * cx) + (cy * cy));
        if (dist > maxDistanceMeters) continue;

        const snappedLat = originLat + (cy / metersPerDegLat);
        const snappedLng = originLng + (cx / metersPerDegLng);
        const snappedPoint = { lat: snappedLat, lng: snappedLng };
        const score = scoreSnapEdgeCandidate(edge, dist, snappedPoint, anchorContext);
        candidates.push({fromNode:edge.from,toNode:edge.to,point:snappedPoint,distance:dist,score});

        if (score < bestScore || (score === bestScore && dist < bestDist)) {
            bestDist = dist;
            bestScore = score;
            best = {
                fromNode: edge.from,
                toNode: edge.to,
                point: snappedPoint,
                distance: dist,
                score,
            };
        }
    }

    return options.allCandidates ? candidates.sort((a,b)=>a.score-b.score).slice(0,8) : best;
}

function findSnapTarget(lat, lng) {
    const maxSnapDist = getSnapRadiusMeters();
    const anchorContext = getAnchorSnapContext();
    const nearestNode = findNearestNodeWithDist(lat, lng, {
        ignoreVirtual: true,
        maxDistanceMeters: maxSnapDist,
    });
    const edgeCandidates = findNearestEdgePoint(lat, lng, maxSnapDist, { anchorContext,allCandidates:true });
    const nearestEdge=edgeCandidates[0];

    if(anchorContext){
        const candidates=edgeCandidates.map(e=>({...e,type:'edge'}));
        if(nearestNode.nodeId&&nearestNode.distance<=maxSnapDist)candidates.push({type:'node',nodeId:nearestNode.nodeId,score:nearestNode.distance-2});
        if(!PathfindrTrace.active)for(const candidate of candidates)candidate.score+=(PathfindrRouteInput.intentPenalty(candidate,GameState.map,GameState.nodes,anchorContext.anchorPos,{lat,lng})*maxSnapDist/PathfindrRouteInput.targetPixels(GameState.map.getZoom(),matchMedia('(pointer: coarse)').matches));
        candidates.sort((a,b)=>a.score-b.score);
        for(const candidate of candidates){
            const coords=buildPreviewPathCoords(anchorContext.anchorNodeId,candidate);
            if(coords.length<2)continue;
            const end=coords.at(-1),direct=haversineDistance(anchorContext.anchorPos.lat,anchorContext.anchorPos.lng,end.lat,end.lng);
            if(direct<.001)continue;
            if(!PathfindrExplorerRange.isUnlimited()&&(direct>getRouteReachKm()||calculateCoordPathDistance(coords)>getMaxRoutedSegmentDistanceKm(direct,candidate,anchorContext)))continue;
            if(PathfindrTrace.active&&!PathfindrRouteInput.followsGesture(coords,GameState.map,anchorContext.anchorPos,{lat,lng},22))continue;
            if(PathfindrTrace.active&&window.PathfindrTraceGuide){
                const project=p=>GameState.map.project([p.lng,p.lat]);
                const tail=GameState.userPathNodes.slice(-40).map(id=>GameState.nodes.get(id)).filter(Boolean).map(project);
                if(!PathfindrTraceGuide.allows(tail,coords.map(project),project({lat,lng}),PathfindrTrace.pointerType==='touch'))continue;
            }
            return candidate;
        }
        return null;
    }

    if (!nearestEdge && (!nearestNode.nodeId || nearestNode.distance > maxSnapDist)) {
        return null;
    }

    const nodeLockMeters = Math.min(14, Math.max(8, maxSnapDist * 0.12));
    if (nearestNode.nodeId && nearestNode.distance <= nodeLockMeters) {
        return { type: 'node', nodeId: nearestNode.nodeId };
    }

    if (nearestEdge && nearestEdge.distance <= maxSnapDist) {
        return {
            type: 'edge',
            fromNode: nearestEdge.fromNode,
            toNode: nearestEdge.toNode,
            point: nearestEdge.point
        };
    }

    if (nearestNode.nodeId && nearestNode.distance <= maxSnapDist) {
        return { type: 'node', nodeId: nearestNode.nodeId };
    }

    return null;
}

function createVirtualNode(point, fromNode, toNode) {
    const edgeKey = getCanonicalEdgeKey(fromNode, toNode);
    const reusableNodeId = findReusableVirtualNode(point, edgeKey);
    if (reusableNodeId) return reusableNodeId;

    GameState.previewRouteCache.clear();

    const nodeId = `virtual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    GameState.nodes.set(nodeId, {
        lat: point.lat,
        lng: point.lng,
        virtual: true,
        edgeKey,
        fromNode,
        toNode,
    });

    const posA = GameState.nodes.get(fromNode);
    const posB = GameState.nodes.get(toNode);
    if (!posA || !posB) {
        GameState.virtualNodeIds.add(nodeId);
        return nodeId;
    }

    const weightA = haversineDistance(point.lat, point.lng, posA.lat, posA.lng);
    const weightB = haversineDistance(point.lat, point.lng, posB.lat, posB.lng);

    connectNodesBidirectionally(nodeId, fromNode, weightA);
    connectNodesBidirectionally(nodeId, toNode, weightB);

    // Virtual points on the same base edge must connect directly; otherwise
    // repeated clicks along a long street can detour via an endpoint and get rejected.
    for (const existingNodeId of GameState.virtualNodeIds) {
        const existingNode = GameState.nodes.get(existingNodeId);
        if (!existingNode?.virtual || existingNode.edgeKey !== edgeKey) continue;

        const directWeight = haversineDistance(point.lat, point.lng, existingNode.lat, existingNode.lng);
        connectNodesBidirectionally(nodeId, existingNodeId, directWeight);
    }

    GameState.virtualNodeIds.add(nodeId);

    return nodeId;
}

/**
 * Find a direct edge between two nodes if one exists.
 * Returns the edge object { neighbor, weight } or null.
 */
function findEdgeBetween(nodeA, nodeB) {
    const edges = GameState.edges.get(nodeA);
    if (!edges) return null;
    return edges.find(e => e.neighbor === nodeB) || null;
}

function findShortestPathBetween(startNode, endNode, maxDistance=Infinity) {
    if (startNode === endNode) return [startNode];

    // Quick check for direct neighbors
    const neighbors = GameState.edges.get(startNode) || [];
    for (const { neighbor } of neighbors) {
        if (neighbor === endNode) {
            return [startNode, endNode];
        }
    }

    const openSet = new MinHeap();
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map();

    gScore.set(startNode, 0);
    const endPos = GameState.nodes.get(endNode);
    if (!endPos) {
        GameState.debug.snapFailures++;
        return []; // Invalid end node
    }

    openSet.insert({
        node: startNode,
        priority: heuristic(GameState.nodes.get(startNode), endPos)
    });

    // No arbitrary iteration limit - let A* complete properly
    while (!openSet.isEmpty()) {
        const current = openSet.extractMin().node;

        if (current === endNode) {
            const path = [current];
            let node = current;
            while (cameFrom.has(node)) {
                node = cameFrom.get(node);
                path.unshift(node);
            }
            GameState.debug.snapSuccesses++;
            return path;
        }

        if (closedSet.has(current)) continue;
        closedSet.add(current);

        for (const { neighbor, weight } of (GameState.edges.get(current) || [])) {
            if (closedSet.has(neighbor)) continue;

            const tentativeG = gScore.get(current) + weight;
            if(tentativeG>maxDistance)continue;
            if (!gScore.has(neighbor) || tentativeG < gScore.get(neighbor)) {
                cameFrom.set(neighbor, current);
                gScore.set(neighbor, tentativeG);
                const f = tentativeG + heuristic(GameState.nodes.get(neighbor), endPos);
                openSet.insert({ node: neighbor, priority: f });
            }
        }
    }

    // No path found - nodes are disconnected in the graph
    GameState.debug.snapFailures++;
    return []; // Return empty array, NOT a fake path
}

// Old distance functions removed - replaced by calculateNodePathDistance() in PATH DISTANCE SYSTEM section

// =============================================================================
// LOCATION SEARCH
// =============================================================================

async function searchLocation() {
    const query = document.getElementById('location-search').value.trim();
    if (!query) return;

    showLoading('Finding your destination...');

    try {
        const response = await fetch(
            `${CONFIG.nominatimUrl}?format=json&q=${encodeURIComponent(query)}&limit=1`,
            { headers: { 'User-Agent': 'AStarPathfindingGame/1.0' } }
        );

        if (!response.ok) throw new Error('Search failed');
        const data = await response.json();

        if (data.length === 0) {
            hideLoading();
            alert('Location not found.');
            return;
        }

        const result = data[0];
        const lat = parseFloat(result.lat);
        const lng = parseFloat(result.lon);
        const name = result.display_name.split(',').slice(0, 2).join(', ');

        GameState.map.jumpTo({ center: [lng, lat], zoom: 15 });
        clearVisualization();
        clearUserPath();
        if (GameState.startMarker) GameState.map.removeLayer(GameState.startMarker);
        if (GameState.endMarker) GameState.map.removeLayer(GameState.endMarker);
        if (GameState.startLabel) GameState.map.removeLayer(GameState.startLabel);
        if (GameState.endLabel) GameState.map.removeLayer(GameState.endLabel);

        GameState.gameStarted = false;
        GameState.currentRound = 1;
        GameState.totalScore = 0;
        updateScoreDisplay();
        updateRoundDisplay();

        await loadRoadNetwork({ lat, lng, name });

    } catch (error) {
        console.error('Search error:', error);
        hideLoading();
        alert('Error searching location.');
    }
}

// =============================================================================
// UI HELPERS
// =============================================================================

function showLoading(text, allowHtml = false, targetCity = null) {
    const loadingText = document.getElementById('loading-text');
    if (allowHtml || text.includes('<')) {
        loadingText.innerHTML = text;
    } else {
        loadingText.textContent = text;
    }
    document.getElementById('loading-overlay').classList.remove('hidden');

    // Update city name
    const cityEl = document.getElementById('loading-city');
    if (cityEl) cityEl.textContent = targetCity?.name || '';

    // Start map zoom animation if we have valid coordinates
    if (targetCity && targetCity.lat && targetCity.lng) {
        MapTransition.start(targetCity.lat, targetCity.lng, targetCity.name || '', targetCity.zoom || 15);
    }
}

function hideLoading() {
    document.getElementById('loading-overlay').classList.add('hidden');
    MapTransition.stop();

    // Clear city name
    const cityEl = document.getElementById('loading-city');
    if (cityEl) cityEl.textContent = '';
}

/**
 * Show a toast notification
 */
function showToast(message, duration = 3000) {
    // Remove existing toast
    const existing = document.querySelector('.toast-notification');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.textContent = message;
    toast.style.cssText = `
        position: fixed;
        bottom: 100px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(13, 10, 20, 0.95);
        border: 1px solid var(--neon-cyan);
        color: var(--text-bright);
        padding: 0.75rem 1.5rem;
        border-radius: 8px;
        font-family: var(--font-mono);
        font-size: 0.85rem;
        z-index: 10000;
        animation: toast-in 0.3s ease;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4), 0 0 20px rgba(65, 217, 217, 0.2);
    `;

    // Add animation keyframes if not exists
    if (!document.getElementById('toast-styles')) {
        const style = document.createElement('style');
        style.id = 'toast-styles';
        style.textContent = `
            @keyframes toast-in {
                from { opacity: 0; transform: translateX(-50%) translateY(20px); }
                to { opacity: 1; transform: translateX(-50%) translateY(0); }
            }
            @keyframes toast-out {
                from { opacity: 1; transform: translateX(-50%) translateY(0); }
                to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
            }
        `;
        document.head.appendChild(style);
    }

    document.body.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toast-out 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// =============================================================================
// MODE SELECTOR
// =============================================================================

function initModeSelector() {
    // Mode buttons
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('mouseenter', () => SoundEngine.uiHover());
        btn.addEventListener('click', () => {
            SoundEngine.uiClick();
            const mode = btn.dataset.mode;
            selectGameMode(mode);
        });
    });

    // Difficulty buttons
    document.querySelectorAll('.difficulty-btn').forEach(btn => {
        btn.addEventListener('mouseenter', () => SoundEngine.uiHover());
        btn.addEventListener('click', () => {
            SoundEngine.uiClick();
            const difficulty = btn.dataset.difficulty;
            setDifficulty(difficulty);
        });
    });
}

function setDifficulty(difficulty) {
    // Update game state
    GameState.difficulty = difficulty;

    // Update button active states
    document.querySelectorAll('.difficulty-btn').forEach(btn => {
        if (btn.dataset.difficulty === difficulty) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    console.log(`[Game] Difficulty set to: ${difficulty} (${CONFIG.segmentDistance[difficulty]}km max segment)`);
}

// =============================================================================
// SPLASH SCREEN
// =============================================================================

function initSplashScreen() {
    const splashScreen = document.getElementById('splash-screen');
    const introVideo = document.getElementById('splash-intro-video');
    const skipBtn = document.getElementById('splash-skip-btn');

    if (shouldAutostartStreamVisualizer() && checkPremiumAccess('visualizer')) {
        if (splashScreen) splashScreen.classList.add('hidden');
        applyStreamUiMode();
        GameState.gameMode = 'visualizer';
        startVisualizerMode();
        return;
    }

    if (!splashScreen) {
        // If splash screen doesn't exist, go straight to mode selector
        showModeSelector();
        return;
    }

    // Check if user has seen splash before (optional: remove this to always show)
    // const hasSeenSplash = localStorage.getItem('pathfindr_seen_splash_v01');
    // if (hasSeenSplash) {
    //     splashScreen.classList.add('hidden');
    //     showModeSelector();
    //     return;
    // }

    // Show splash screen
    splashScreen.classList.remove('hidden');

    let welcomeVisible = false;
    let introFallbackTimer = null;
    let revealCleanupTimer = null;
    let introProgressPoll = null;
    let introStarted = false;

    const revealWelcome = ({ immediate = false } = {}) => {
        if (welcomeVisible) return;
        welcomeVisible = true;

        if (introFallbackTimer) {
            clearTimeout(introFallbackTimer);
            introFallbackTimer = null;
        }

        if (revealCleanupTimer) {
            clearTimeout(revealCleanupTimer);
            revealCleanupTimer = null;
        }
        if (introProgressPoll) {
            clearInterval(introProgressPoll);
            introProgressPoll = null;
        }

        if (introVideo) {
            introVideo.pause();
        }

        SoundEngine.init();
        SoundEngine.playSoundtrack();

        if (immediate) {
            splashScreen.classList.add('splash-no-motion');
            splashScreen.classList.remove('splash-transitioning');
            splashScreen.classList.add('splash-show-welcome');
            requestAnimationFrame(() => {
                splashScreen.classList.remove('splash-no-motion');
            });
            return;
        }

        splashScreen.classList.add('splash-transitioning');
        splashScreen.classList.add('splash-show-welcome');
        revealCleanupTimer = setTimeout(() => {
            splashScreen.classList.remove('splash-transitioning');
            revealCleanupTimer = null;
        }, 900);
    };

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // The lobby is already visible in the initial HTML. Never hide it while
    // the runtime, soundtrack, city reserve or optional intro video loads.
    if (splashScreen.classList.contains('splash-show-welcome')) {
        revealWelcome({ immediate: true });
        return;
    }

    const scheduleIntroFallback = () => {
        if (welcomeVisible) return;
        const durationMs = Number.isFinite(introVideo?.duration) && introVideo.duration > 0
            ? Math.ceil(introVideo.duration * 1000) + 1200
            : 15000;

        if (introFallbackTimer) {
            clearTimeout(introFallbackTimer);
        }

        introFallbackTimer = setTimeout(() => {
            revealWelcome({ immediate: true });
        }, durationMs);
    };

    const beginIntroPlayback = async ({ restart = false } = {}) => {
        if (!introVideo || introStarted) return;
        introStarted = true;

        if (restart) {
            introVideo.currentTime = 0;
        }
        introVideo.volume = 1;
        introVideo.muted = true;

        try {
            await introVideo.play();
        } catch (error) {
            introStarted = false;
            introVideo.pause();
            revealWelcome({ immediate: true });
        }
    };

    if (!introVideo || prefersReducedMotion) {
        revealWelcome({ immediate: true });
    } else {
        introVideo.addEventListener('ended', () => revealWelcome(), { once: true });
        introVideo.addEventListener('error', () => revealWelcome({ immediate: true }), { once: true });
        introVideo.addEventListener('timeupdate', () => {
            if (!welcomeVisible && Number.isFinite(introVideo.duration) && introVideo.duration > 0 && introVideo.currentTime >= introVideo.duration - 0.08) {
                revealWelcome();
            }
        });
        introVideo.addEventListener('pause', () => {
            if (!welcomeVisible && Number.isFinite(introVideo.duration) && introVideo.duration > 0 && introVideo.currentTime >= introVideo.duration - 0.08) {
                revealWelcome();
            }
        });
        introProgressPoll = setInterval(() => {
            if (welcomeVisible) return;
            if (Number.isFinite(introVideo.duration) && introVideo.duration > 0 && introVideo.currentTime >= introVideo.duration - 0.08) {
                revealWelcome();
            }
        }, 250);

        introVideo.addEventListener('loadedmetadata', () => {
            scheduleIntroFallback();
        }, { once: true });

        scheduleIntroFallback();

        SoundEngine.init();
        SoundEngine.playSoundtrack();
        beginIntroPlayback({ restart: true });
    }

    if (skipBtn) {
        skipBtn.addEventListener('click', () => {
            SoundEngine.init();
            SoundEngine.uiClick();
            revealWelcome();
        });
    }
}

function showModeSelector() {
    lobbySelectionVersion++;
    scheduleLobbyCityPreparation();
    if (StreamConfig.enabled) return;
    document.getElementById('loading-overlay').classList.add('hidden');
    const splashScreen = document.getElementById('splash-screen');
    const introVideo = document.getElementById('splash-intro-video');
    document.getElementById('mode-selector').classList.add('hidden');

    if (splashScreen) {
        splashScreen.classList.remove('hidden');
        splashScreen.classList.remove('splash-transitioning');
        splashScreen.classList.add('splash-show-welcome');
    }

    if (window.PathfindrDashboard && typeof window.PathfindrDashboard.showLobby === 'function') {
        window.PathfindrDashboard.showLobby();
    }

    if (introVideo) {
        introVideo.pause();
        introVideo.currentTime = 0;
    }

    SoundEngine.playSoundtrack();
    SoundEngine.uiTransition();

    // Fetch and display active challenge info
    updateChallengeButton();
}

function hideModeSelector() {
    document.getElementById('mode-selector').classList.add('hidden');
    const splashScreen = document.getElementById('splash-screen');
    if (splashScreen) splashScreen.classList.add('hidden');
    if (window.PathfindrDashboard && typeof window.PathfindrDashboard.hide === 'function') {
        window.PathfindrDashboard.hide();
    }
}

// Local dev-only premium bypass:
// Visit with ?unlock=1 once to enable on local/private hosts.
// Visit with ?unlock=0 to disable.
const DEBUG_BYPASS_PREMIUM = (() => {
    const host = window.location.hostname || '';
    const isPrivateHost =
        host === 'localhost' ||
        host.endsWith('.local') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (!isPrivateHost) return false;

    const params = new URLSearchParams(window.location.search);
    const storageKey = 'pathfindr_dev_unlock';

    if (params.get('unlock') === '1') {
        localStorage.setItem(storageKey, '1');
    } else if (params.get('unlock') === '0') {
        localStorage.removeItem(storageKey);
    }

    return localStorage.getItem(storageKey) === '1';
})();

function checkPremiumAccess(mode) {
    // Debug bypass
    if (DEBUG_BYPASS_PREMIUM) return true;

    // Check if user has premium access
    if (typeof PathfindrAuth !== 'undefined') {
        // Admin users always have access
        if (typeof PathfindrConfig !== 'undefined' && PathfindrConfig.isAdmin()) {
            return true;
        }
        // Purchased users have access
        if (PathfindrAuth.hasPurchased()) {
            return true;
        }
    }
    return false;
}

async function showPremiumRequired(modeName) {
    // Create and show premium prompt modal
    const existingModal = document.getElementById('premium-prompt-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'premium-prompt-modal';
    modal.className = 'modal-overlay';
    const titleText =
        modeName === 'Custom locations'
            ? 'Play Anywhere on Earth'
            : `Unlock ${modeName} + Anywhere on Earth`;
    modal.innerHTML = `
        <div class="premium-prompt-content">
            <div class="premium-prompt-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="12" cy="12" r="10"/>
                    <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                </svg>
            </div>
            <h2>${titleText}</h2>
            <p class="premium-subtitle">Run Pathfindr’s street-routing engine and live A* visualizer on any city, town, or neighborhood on Earth.</p>
            <div class="premium-features-list">
                <div class="premium-feature"><span class="feature-check">✓</span> Search &amp; play any city or neighborhood on Earth</div>
                <div class="premium-feature"><span class="feature-check">✓</span> Explorer Sandbox: drop your own pins &amp; test shortcuts</div>
                <div class="premium-feature"><span class="feature-check">✓</span> Visualizer Mode: ambient A* lightshow + 6 live skins</div>
                <div class="premium-feature"><span class="feature-check">✓</span> Ad-free forever — one $2 unlock, no subscription</div>
            </div>
            <div class="premium-price">$2 <span>one-time · worldwide access</span></div>
            <div class="premium-prompt-buttons">
                <button id="premium-buy-btn" class="btn btn-primary">Unlock Pro · $2</button>
                <button id="premium-cancel-btn" class="btn btn-secondary">Maybe Later</button>
            </div>
            ${typeof PathfindrAuth !== 'undefined' && !PathfindrAuth.isLoggedIn() ?
              '<p class="premium-login-hint">Already Pro? <a href="#" id="premium-login-link">Sign in</a> to restore.</p>' :
              '<p class="premium-restore-hint"><a href="#" id="premium-restore-link">Restore purchases</a></p>'}
        </div>
    `;

    // Add styles if not present
    if (!document.getElementById('premium-prompt-styles')) {
        const styles = document.createElement('style');
        styles.id = 'premium-prompt-styles';
        styles.textContent = `
            #premium-prompt-modal {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.9);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10000;
                animation: fadeIn 0.3s ease;
            }
            .premium-prompt-content {
                background: linear-gradient(135deg, var(--deep) 0%, var(--surface) 100%);
                border: 1px solid var(--neon-cyan);
                border-radius: var(--radius-lg);
                padding: 2rem;
                max-width: 400px;
                width: 90%;
                text-align: center;
                box-shadow: var(--glow-cyan);
            }
            .premium-prompt-icon svg {
                width: 48px;
                height: 48px;
                stroke: var(--sunset-gold);
                filter: drop-shadow(0 0 10px rgba(255, 216, 102, 0.5));
            }
            .premium-prompt-content h2 {
                font-family: var(--font-display);
                color: var(--text-bright);
                margin: 0.75rem 0 0.5rem;
            }
            .premium-subtitle {
                color: var(--text-dim);
                font-size: 0.88rem;
                line-height: 1.5;
                margin: 0 auto 1.1rem;
                max-width: 320px;
            }
            .premium-features-list {
                text-align: left;
                margin: 0 auto 1.25rem;
                max-width: 320px;
            }
            .premium-feature {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                padding: 0.35rem 0;
                color: var(--text-dim);
                font-size: 0.9rem;
            }
            .premium-feature .feature-check {
                color: var(--neon-cyan);
                font-weight: bold;
            }
            .premium-price {
                font-size: 1.5rem;
                font-weight: bold;
                color: var(--neon-cyan);
                margin-bottom: 1.5rem;
            }
            .premium-price span {
                font-size: 0.8rem;
                font-weight: normal;
                color: var(--text-muted);
            }
            .premium-prompt-buttons {
                display: flex;
                gap: 1rem;
                justify-content: center;
                margin-bottom: 1rem;
            }
            .premium-prompt-buttons .btn {
                flex: 1;
                max-width: 150px;
            }
            .premium-login-hint,
            .premium-restore-hint {
                font-size: 0.8rem;
                color: var(--text-muted);
            }
            .premium-login-hint a,
            .premium-restore-hint a {
                color: var(--neon-cyan);
                text-decoration: underline;
            }
        `;
        document.head.appendChild(styles);
    }

    document.body.appendChild(modal);
    try {
        if (typeof window.va === 'function') {
            window.va('event', { name: 'pro_modal_open', data: { source: String(modeName || 'unknown') } });
        }
    } catch {}

    // Event handlers
    document.getElementById('premium-buy-btn').addEventListener('click', async () => {
        try {
            if (typeof window.va === 'function') {
                window.va('event', { name: 'pro_checkout_start', data: { source: String(modeName || 'unknown') } });
            }
        } catch {}
        modal.remove();
        // Check if logged in
        if (typeof PathfindrAuth !== 'undefined' && !PathfindrAuth.isLoggedIn()) {
            // Show auth modal first
            PathfindrAuth.showAuthModal('login');
            return;
        }
        // Trigger purchase
        if (typeof PathfindrPayments !== 'undefined') {
            const result = await PathfindrPayments.showPurchasePrompt();
            if (result.success) {
                // Refresh premium status and retry action
                alert('Thank you! You are now Pro. Enjoy!');
            }
        }
    });

    document.getElementById('premium-cancel-btn').addEventListener('click', () => {
        modal.remove();
    });

    const loginLink = document.getElementById('premium-login-link');
    if (loginLink) {
        loginLink.addEventListener('click', (e) => {
            e.preventDefault();
            modal.remove();
            PathfindrAuth.showAuthModal('login');
        });
    }

    const restoreLink = document.getElementById('premium-restore-link');
    if (restoreLink) {
        restoreLink.addEventListener('click', async (e) => {
            e.preventDefault();
            if (typeof PathfindrPayments !== 'undefined') {
                const result = await PathfindrPayments.restorePurchases();
                if (result.isPremium) {
                    modal.remove();
                    alert('Purchases restored! You are now Pro.');
                } else {
                    alert('No previous purchases found.');
                }
            }
        });
    }

    // Close on background click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.remove();
    });
}

function selectGameMode(mode) {
    // Check premium access for explorer and visualizer modes
    if ((mode === 'explorer' || mode === 'visualizer')) {
        if (!checkPremiumAccess(mode)) {
            showPremiumRequired(mode === 'explorer' ? 'Explorer' : 'Visualizer');
            // Analytics: Track premium modal view
            if (typeof PathfindrAnalytics !== 'undefined') {
                PathfindrAnalytics.trackPremiumViewed();
            }
            return;
        }
    }

    // Challenge mode requires login
    if (mode === 'challenge') {
        if (!PathfindrAuth.isLoggedIn()) {
            PathfindrAuth.showAuthModal('login');
            return;
        }
        void PathfindrRanked.daily();
        return;
    }

    window.PathfindrRanked?.clear();
    GameState.gameMode = mode;
    hideModeSelector();
    updateSearchProBadge();

    // Analytics: Track mode selection
    if (typeof PathfindrAnalytics !== 'undefined') {
        PathfindrAnalytics.trackModeSelected(mode);
    }

    if (mode === 'visualizer') {
        showLocationSelector();
    } else if (mode === 'competitive') {
        // Enable continuous play for competitive mode
        enableContinuousPlay();
        showLocationSelector();
    } else {
        // Explorer mode
        disableContinuousPlay();
        showLocationSelector();
    }
}

// =============================================================================
// VISUALIZER MODE
// =============================================================================

function initVisualizerUI() {
    // Unified mode exit button in HUD
    const modeExitBtn = document.getElementById('mode-exit-btn');
    if (modeExitBtn) {
        modeExitBtn.addEventListener('click', () => {
            if (StreamConfig.enabled && StreamConfig.noEscExit) return;
            if (GameState.visualizerState.active) {
                stopVisualizerMode();
            } else if (GameState.gameMode === 'explorer') {
                stopExplorerMode();
            }
        });
    }

    // Fullscreen button
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', enterFullscreenMode);
    }
}

// =============================================================================
// LOCATION SEARCH - Now handled by inline search (click location display)
// Legacy functions kept as no-ops for compatibility
// =============================================================================

function initLocationSearch() {
    // Legacy - search now handled by initInlineLocationSearch()
}

// Legacy no-op functions (search now integrated into location display)
function showLocationSearch() {}
function hideLocationSearch() {}

async function navigateToCity(city) {
    let preparedCity;
    try{if(PathfindrPreparedCatalog.find(city))preparedCity=await PathfindrPreparedCatalog.resolve({...city});else {const pack=await PathfindrPlaceAccess.prepare(city);preparedCity=pack.location;}}catch(error){return;}
    PathfindrTrace.cancel?.();
    window.PathfindrRanked?.clear();
    const switchedToCustomExplorer = Boolean(preparedCity.custom && !GameState.visualizerState.active);
    if(preparedCity.custom){GameState.map.setMaxBounds(null);PathfindrPreparedCamera.bind(GameState.map,null);if(GameState.gameMode==='competitive'||GameState.gameMode==='challenge')GameState.gameMode='explorer';}
    GameController.enterPhase(GamePhase.LOADING);
    console.log('Navigating to:', city.name);
    const runId = GameState.visualizerState.active
        ? VisualizerTimeline.createRunId()
        : GameState.visualizerState.runId;

    // Update current city
    GameState.currentCity = {
        name: `${city.name}${city.country ? ', ' + city.country : ''}`,
        lat: city.lat,
        lng: city.lng,
        zoom: 15
    };
    if(preparedCity)Object.assign(GameState.currentCity,preparedCity);
    hideLocationSelector();
    hideModeSelector();
    if (GameState.map?.jumpTo) {
        GameState.map.jumpTo({ center: [GameState.currentCity.lng, GameState.currentCity.lat], zoom: GameState.currentCity.zoom || 15, pitch: 0, bearing: 0 });
    }

    // Update location display
    const locationEl = document.getElementById('current-location');
    if (locationEl) locationEl.textContent = GameState.currentCity.name;

    // Show loading with map transition (transition handles the map view)
    showLoading('Discovering routes...', false, GameState.currentCity);

    // Clear existing visualization
    clearVisualization();
    VisualizerHistory.clear();
    VisualizerTimeline.clearHeroState();
    if (SoundEngine.initialized) {
        SoundEngine.stopScanning();
    }

    try {
        if (GameState.visualizerState.active && GameState.visualizerState.loopTimeout) {
            clearTimeout(GameState.visualizerState.loopTimeout);
            GameState.visualizerState.loopTimeout = null;
        }
        await loadRoadNetwork(GameState.currentCity);
        if (GameState.visualizerState.active && !VisualizerTimeline.isRunActive(runId)) return;
        hideLoading();
        document.getElementById('loading-overlay')?.classList.add('hidden');

        // Start facts ticker for new city
        CityFacts.startTicker(GameState.currentCity);

        // If in visualizer mode, restart the loop
        if (GameState.visualizerState.active) {
            frameVisualizerCityScale(false);
            GameController.enterPhase(GamePhase.IDLE);
            GameState.visualizerState.loopRunning=false;
            GameState.visualizerState.paused=false;
            GameState.visualizerState.currentVisualization = 0;
            updateModeStats(1, GameState.visualizerState.maxPerCity);
            runVisualizerLoop();
        } else if (switchedToCustomExplorer || GameState.gameMode === 'explorer') {
            startExplorerMode();
            if (switchedToCustomExplorer) showToast('Explorer Sandbox ready — tap any road to drop Start & End pins.', 3600);
        }
        window.PathfindrModeDock?.render();
    } catch (error) {
        console.error('Failed to load city:', error);
    }
}

function hasInterruptibleRouteInProgress() {
    const phase = typeof GameController !== 'undefined' ? GameController.phase : null;
    return Boolean(
        GameState.gameStarted ||
        (Array.isArray(GameState.userPath) && GameState.userPath.length > 1) ||
        GameState.visualizerState?.active ||
        GameState.gameMode === 'explorer' ||
        phase === GamePhase.PLAYING ||
        phase === GamePhase.VISUALIZING
    );
}

async function confirmMapChange(city) {
    const modal = document.getElementById('city-change-modal');
    const copyEl = document.getElementById('city-change-copy');
    const currentEl = document.getElementById('city-change-current');
    const nextEl = document.getElementById('city-change-next');
    const confirmBtn = document.getElementById('city-change-confirm');
    const cancelBtn = document.getElementById('city-change-cancel');

    if (!modal || !confirmBtn || !cancelBtn) return true;
    if (!hasInterruptibleRouteInProgress()) return true;

    const currentCityName = GameState.currentCity?.name || 'Current route';
    const nextCityName = `${city.name}${city.country ? `, ${city.country}` : ''}`;

    if (currentEl) currentEl.textContent = currentCityName;
    if (nextEl) nextEl.textContent = nextCityName;
    if (copyEl) {
        copyEl.textContent = `You are mid-run in ${currentCityName}. Loading ${nextCityName} will reset the active route and move the session to a new map.`;
    }

    modal.classList.remove('hidden');

    return new Promise((resolve) => {
        let settled = false;

        const cleanup = () => {
            modal.classList.add('hidden');
            confirmBtn.removeEventListener('click', onConfirm);
            cancelBtn.removeEventListener('click', onCancel);
            modal.removeEventListener('click', onBackdrop);
            document.removeEventListener('keydown', onKeydown);
        };

        const finish = (accepted) => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(accepted);
        };

        const onConfirm = () => finish(true);
        const onCancel = () => finish(false);
        const onBackdrop = (event) => {
            if (event.target === modal) finish(false);
        };
        const onKeydown = (event) => {
            if (event.key === 'Escape') finish(false);
            if (event.key === 'Enter') finish(true);
        };

        confirmBtn.addEventListener('click', onConfirm);
        cancelBtn.addEventListener('click', onCancel);
        modal.addEventListener('click', onBackdrop);
        document.addEventListener('keydown', onKeydown);
    });
}

// =============================================================================
// INLINE LOCATION SEARCH - Click location to search in any mode
// =============================================================================

function initInlineLocationSearch() {
    const display=document.getElementById('location-display'),inline=document.getElementById('location-search-inline');
    const input=document.getElementById('inline-location-search'),close=document.getElementById('close-search-btn');
    if(!display||!inline||!input)return;
    const results=document.createElement('div');results.id='inline-search-results';results.className='inline-search-results hidden';results.setAttribute('role','listbox');results.setAttribute('aria-label','Cities');document.body.append(results);
    input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',results.id);input.setAttribute('aria-expanded','false');
    let timer=null,controller=null,request=0,active=-1;
    const options=()=>[...results.querySelectorAll('[role=option]')];
    function position(){
        if(results.classList.contains('hidden'))return;
        const r=inline.getBoundingClientRect(),viewport=window.visualViewport;
        const width=Math.min(Math.max(r.width,280),innerWidth-24),height=viewport?.height||innerHeight;
        results.style.width=`${width}px`;results.style.left=`${Math.max(12,Math.min(r.left,innerWidth-width-12))}px`;
        results.style.top=`${r.bottom+8}px`;results.style.maxHeight=`${Math.max(80,Math.min(320,height-r.bottom-20))}px`;
    }
    function cancel(){clearTimeout(timer);controller?.abort();controller=null;request++;}
    function closeSearch(restoreFocus=false){cancel();inline.classList.add('hidden');display.classList.remove('hidden');input.value='';results.replaceChildren();results.classList.add('hidden');input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;if(restoreFocus)display.focus();}
    function reveal(){results.classList.remove('hidden');input.setAttribute('aria-expanded','true');position();}
    function message(text){results.replaceChildren();const row=document.createElement('div');row.className='inline-search-message';row.setAttribute('role','status');row.textContent=text;results.append(row);active=-1;input.removeAttribute('aria-activedescendant');reveal();}
    function select(index){const rows=options();active=index;rows.forEach((row,i)=>row.setAttribute('aria-selected',String(i===index)));if(rows[index])input.setAttribute('aria-activedescendant',rows[index].id);else input.removeAttribute('aria-activedescendant');}
    display.addEventListener('click',async()=>{
        if(GameState.gameMode==='competitive'&&!PathfindrConfig.isAdFree()){
            if(typeof PathfindrPayments!=='undefined')await PathfindrPayments.showPurchasePrompt();
            return;
        }
        display.classList.add('hidden');inline.classList.remove('hidden');requestAnimationFrame(()=>input.focus());
    });
    close.addEventListener('click',e=>{e.stopPropagation();closeSearch(true);});
    input.addEventListener('input',()=>{
        cancel();const query=input.value.trim(),id=request;
        active=-1;input.removeAttribute('aria-activedescendant');
        if(query.length<2){results.replaceChildren();results.classList.add('hidden');input.setAttribute('aria-expanded','false');return;}
        message('Searching…');
        timer=setTimeout(async()=>{
            controller=new AbortController();
            try{
                let cities;
                if(window.PathfindrPlaceAccess)cities=await PathfindrPlaceAccess.search(query,controller.signal);
                else {
                const response=await fetch(`${PathfindrConfig.supabase.url}/rest/v1/cities?name=ilike.*${encodeURIComponent(query)}*&limit=6&order=population.desc.nullslast`,{signal:controller.signal,headers:{apikey:PathfindrConfig.supabase.anonKey,Authorization:`Bearer ${PathfindrConfig.supabase.anonKey}`}});
                if(!response.ok)throw Error('Search failed');
                cities=await response.json();
                }
                if(id!==request||inline.classList.contains('hidden'))return;
                results.replaceChildren();
                const valid=Array.isArray(cities)?cities.filter(c=>Number.isFinite(Number(c.lat))&&Number.isFinite(Number(c.lng))).slice(0,6):[];
                let customAuto=[];
                if(window.PathfindrPlaceAccess&&PathfindrConfig.isAdFree()&&(GameState.gameMode==='explorer'||!valid.length)){
                    customAuto=await PathfindrPlaceAccess.customSearch(query,{silent:true});
                    if(id!==request||inline.classList.contains('hidden'))return;
                }
                const seenLabels=new Set();
                const renderRow=(city,badge,idx)=>{
                    const key=`${city.name}|${Number(city.lat).toFixed(3)}|${Number(city.lng).toFixed(3)}`;
                    if(seenLabels.has(key))return;seenLabels.add(key);
                    const item=document.createElement('button');item.type='button';item.className='inline-search-result';item.id=`city-option-${id}-${idx}`;item.setAttribute('role','option');item.setAttribute('aria-selected','false');item.tabIndex=-1;
                    const label=city.country&&!String(city.name).includes(city.country)?`${city.name}, ${city.country}`:city.name;
                    item.textContent=badge?`${label} · ${badge}`:label;
                    item.addEventListener('pointerenter',()=>select(idx));
                    item.addEventListener('click',async()=>{const next={...city,name:city.name,country:city.country||'',lat:Number(city.lat),lng:Number(city.lng)};if(!await confirmMapChange(next))return;navigateToCity(next);closeSearch();});
                    results.append(item);
                };
                let rowIdx=0;
                valid.forEach(c=>renderRow(c,c.preparedSlug?'Instant':'Live OSM',rowIdx++));
                customAuto.slice(0,5).forEach(c=>renderRow(c,'Live OSM',rowIdx++));
                if(!rowIdx)message('No matches yet. Search anywhere on Earth with Pro.');
                if(!customAuto.length){
                    const custom=document.createElement('button');custom.className='inline-search-result';custom.type='button';custom.textContent=`Search "${query}" anywhere on Earth (Live OSM)`;custom.onclick=async()=>{const places=await PathfindrPlaceAccess.customSearch(query);if(!places.length)return;results.replaceChildren();for(const city of places){const item=document.createElement('button');item.className='inline-search-result';item.textContent=`${city.name} · Live OSM`;item.onclick=async()=>{if(await confirmMapChange(city)){closeSearch();await navigateToCity(city);}};results.append(item);}reveal();};results.append(custom);
                }
                reveal();
            }catch(error){if(error.name==='AbortError'||id!==request)return;message('Search unavailable. Try again.');}
        },250);
    });
    input.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.preventDefault();closeSearch(true);return;}
        const rows=options();if(!rows.length)return;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();select((active+(e.key==='ArrowDown'?1:rows.length-1)+rows.length)%rows.length);rows[active].scrollIntoView({block:'nearest'});}
        else if(e.key==='Enter'){e.preventDefault();rows[active<0?0:active].click();}
    });
    document.addEventListener('click',e=>{if(!e.target.closest('#location-search-inline,#inline-search-results,#location-display')&&!inline.classList.contains('hidden'))closeSearch();});
    window.addEventListener('resize',position);window.visualViewport?.addEventListener('resize',position);
}

// =============================================================================
// CUSTOM CURSOR - Web version aesthetic cursor (animated, marker-style)
// =============================================================================

function initCustomCursor() {
    // Only apply on web, not native apps
    if (PathfindrConfig.platform !== 'web') return;

    // Create custom cursor element - animated, like the start/end markers
    const cursor = document.createElement('div');
    cursor.id = 'custom-cursor';
    cursor.innerHTML = `
        <div class="cursor-outer"></div>
        <div class="cursor-ring"></div>
        <div class="cursor-rotating">
            <div class="cursor-dot"></div>
            <div class="cursor-dot"></div>
            <div class="cursor-dot"></div>
        </div>
        <div class="cursor-center"></div>
    `;
    document.body.appendChild(cursor);

    // Create styles for the animated cursor
    const style = document.createElement('style');
    style.id = 'custom-cursor-style';
    style.textContent = `
        /* Hide default cursor on game areas */
        #map,
        #pathCanvas,
        #roadCanvas,
        .maplibregl-map {
            cursor: none !important;
        }

        /* Custom animated cursor */
        #custom-cursor {
            position: fixed;
            pointer-events: none;
            z-index: 99999;
            width: 28px;
            height: 28px;
            transform: translate(-50%, -50%);
            opacity: 0;
            transition: opacity 0.15s ease;
        }

        #custom-cursor.visible {
            opacity: 1;
        }

        /* Outer glow ring */
        .cursor-outer {
            position: absolute;
            top: 50%;
            left: 50%;
            width: 26px;
            height: 26px;
            border-radius: 50%;
            border: 2px solid rgba(255, 255, 255, 0.15);
            transform: translate(-50%, -50%);
            box-shadow: 0 0 12px rgba(255, 107, 157, 0.3);
        }

        /* Main white ring */
        .cursor-ring {
            position: absolute;
            top: 50%;
            left: 50%;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            border: 2px solid rgba(255, 255, 255, 0.9);
            transform: translate(-50%, -50%);
            box-shadow: 0 0 6px rgba(255, 255, 255, 0.5);
        }

        /* Rotating pink element */
        .cursor-rotating {
            position: absolute;
            top: 50%;
            left: 50%;
            width: 22px;
            height: 22px;
            transform: translate(-50%, -50%);
            animation: cursor-rotate 3s linear infinite;
        }

        @keyframes cursor-rotate {
            from { transform: translate(-50%, -50%) rotate(0deg); }
            to { transform: translate(-50%, -50%) rotate(360deg); }
        }

        .cursor-dot {
            position: absolute;
            width: 4px;
            height: 4px;
            background: #ff6b9d;
            border-radius: 50%;
            box-shadow: 0 0 6px #ff6b9d, 0 0 10px rgba(255, 107, 157, 0.6);
        }

        .cursor-dot:nth-child(1) {
            top: 0;
            left: 50%;
            transform: translateX(-50%);
        }

        .cursor-dot:nth-child(2) {
            bottom: 3px;
            left: 3px;
        }

        .cursor-dot:nth-child(3) {
            bottom: 3px;
            right: 3px;
        }

        /* Center dot */
        .cursor-center {
            position: absolute;
            top: 50%;
            left: 50%;
            width: 4px;
            height: 4px;
            background: white;
            border-radius: 50%;
            transform: translate(-50%, -50%);
            box-shadow: 0 0 4px white;
        }

        /* Pointer cursor for interactive elements */
        .btn,
        .speed-btn,
        .replay-btn,
        .location-option,
        .mode-option,
        .location-display,
        .inline-search-result,
        .search-result-item,
        a,
        button,
        [role="button"] {
            cursor: pointer !important;
        }

        /* Text cursor for inputs */
        input,
        textarea {
            cursor: text !important;
        }
    `;
    document.head.appendChild(style);

    // Track mouse position
    let cursorVisible = false;
    const gameAreas = ['map', 'pathCanvas', 'roadCanvas'];

    document.addEventListener('mousemove', (e) => {
        cursor.style.left = e.clientX + 'px';
        cursor.style.top = e.clientY + 'px';

        // Check if hovering over game area
        const target = e.target;
        const isOverGameArea = gameAreas.some(id => {
            const el = document.getElementById(id);
            return el && (el === target || el.contains(target));
        }) || target.closest('.maplibregl-map');

        if (isOverGameArea && !cursorVisible) {
            cursor.classList.add('visible');
            cursorVisible = true;
        } else if (!isOverGameArea && cursorVisible) {
            cursor.classList.remove('visible');
            cursorVisible = false;
        }
    });

    // Hide cursor when leaving window
    document.addEventListener('mouseleave', () => {
        cursor.classList.remove('visible');
        cursorVisible = false;
    });

    console.log('[UI] Animated custom cursor initialized for web');
}

// =============================================================================
// FULLSCREEN MODE - Immersive visualization viewing
// =============================================================================

const FullscreenMode = {
    active: false,
    mouseMoveHandler: null,
    hintElement: null,

    enter() {
        if (this.active) return;
        this.active = true;

        // Add fullscreen class to body
        document.body.classList.add('fullscreen-mode');

        // Show hint
        this.showHint();

        // Set up mouse movement listener (with small delay to prevent immediate exit)
        setTimeout(() => {
            this.mouseMoveHandler = () => this.exit();
            document.addEventListener('mousemove', this.mouseMoveHandler, { once: true });
        }, 500);
    },

    exit() {
        if (!this.active) return;
        this.active = false;

        // Remove fullscreen class
        document.body.classList.remove('fullscreen-mode');

        // Remove hint if still present
        if (this.hintElement) {
            this.hintElement.remove();
            this.hintElement = null;
        }

        // Clean up listener if still attached
        if (this.mouseMoveHandler) {
            document.removeEventListener('mousemove', this.mouseMoveHandler);
            this.mouseMoveHandler = null;
        }
    },

    showHint() {
        // Create hint element
        this.hintElement = document.createElement('div');
        this.hintElement.className = 'fullscreen-exit-hint';
        this.hintElement.innerHTML = 'Fullscreen Mode<span>MOVE MOUSE TO EXIT</span>';
        document.body.appendChild(this.hintElement);

        // Remove hint after animation
        setTimeout(() => {
            if (this.hintElement) {
                this.hintElement.remove();
                this.hintElement = null;
            }
        }, 3000);
    }
};

function enterFullscreenMode() {
    if(document.fullscreenElement||document.webkitFullscreenElement)exitVisualizerFullscreen();
    else requestVisualizerFullscreen();
}

function exitFullscreenMode() {
    FullscreenMode.exit();
}

// =============================================================================
// HUD MODE MANAGEMENT
// =============================================================================

/**
 * Set HUD to display a specific mode (visualizer, explorer, or competitive)
 * Uses body class for CSS-based hiding of extra stats
 * @param {string} mode - 'visualizer', 'explorer', or 'competitive'
 */
function setHUDMode(mode) {
    const modeSection = document.getElementById('hud-mode-section');
    const modeBadge = document.getElementById('hud-mode-badge');
    const modeExitBtn = document.getElementById('mode-exit-btn');
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    const competitiveControls = document.querySelectorAll('.competitive-control');
    const primaryLabel = document.getElementById('stat-primary-label');

    // Remove all mode classes from body, add new one
    document.body.classList.remove('mode-competitive', 'mode-visualizer', 'mode-explorer');
    document.body.classList.add(`mode-${mode}`);

    if (mode === 'competitive') {
        // Hide mode badge, show competitive controls, show fullscreen button
        if (modeSection) modeSection.classList.add('hidden');
        if (modeExitBtn) modeExitBtn.classList.add('hidden');
        if (fullscreenBtn) fullscreenBtn.classList.remove('hidden'); // Show fullscreen for ALL modes
        competitiveControls.forEach(el => el.classList.remove('hidden'));

        // Set primary stat label to "Round"
        if (primaryLabel) primaryLabel.textContent = 'Round';
    } else {
        // Show mode badge, hide competitive controls
        if (modeSection) modeSection.classList.remove('hidden');
        if (modeExitBtn) modeExitBtn.classList.remove('hidden');
        if (fullscreenBtn) fullscreenBtn.classList.remove('hidden');
        competitiveControls.forEach(el => el.classList.add('hidden'));

        // Set badge style and text
        if (modeBadge) {
            modeBadge.classList.remove('visualizer', 'explorer');
            modeBadge.classList.add(mode);
            modeBadge.textContent = mode.toUpperCase();
        }

        // Set primary stat label to "Pathfind"
        if (primaryLabel) primaryLabel.textContent = 'Pathfind';
    }
}

/**
 * Update the unified stats display
 * @param {number} current - Current round/pathfind number
 * @param {number} total - Total rounds/pathfinds
 * @param {string} label - Optional label override
 */
function updateModeStats(current, total, label = null) {
    const labelEl = document.getElementById('stat-primary-label');
    const currentEl = document.getElementById('stat-primary-value');
    const totalEl = document.getElementById('stat-primary-total');

    if (label && labelEl) labelEl.textContent = label;
    if (currentEl) currentEl.textContent = current;
    if (totalEl) totalEl.textContent = total;
}

// =============================================================================
// FULLSCREEN API - True immersive fullscreen for Visualizer mode
// =============================================================================

/**
 * Request true fullscreen mode (hides browser chrome like Netflix/YouTube)
 */
function requestVisualizerFullscreen() {
    const elem = document.documentElement;
    if(document.fullscreenElement||document.webkitFullscreenElement)return;

    // Check if fullscreen is supported and we're not already in fullscreen
    if (document.fullscreenEnabled && !document.fullscreenElement) {
        elem.requestFullscreen().catch(err => {
            console.log('[Fullscreen] Could not enter fullscreen:', err.message);
        });
    } else if (elem.webkitRequestFullscreen) {
        // Safari fallback
        try{const result=elem.webkitRequestFullscreen();result?.catch?.(()=>{});}catch{}
    } else if (elem.msRequestFullscreen) {
        // IE/Edge fallback
        elem.msRequestFullscreen();
    }
}

/**
 * Exit fullscreen mode
 */
function exitVisualizerFullscreen() {
    if (document.fullscreenElement) {
        document.exitFullscreen().catch(err => {
            console.log('[Fullscreen] Could not exit fullscreen:', err.message);
        });
    } else if (document.webkitFullscreenElement) {
        document.webkitExitFullscreen();
    } else if (document.msFullscreenElement) {
        document.msExitFullscreen();
    }
}

// Keep fullscreen button synced; exiting fullscreen leaves Visualizer running in-window
document.addEventListener('fullscreenchange', () => {
    GameState.map?.resize();
    const button=document.getElementById('fullscreen-btn');
    if(button){const active=!!document.fullscreenElement;button.setAttribute('aria-pressed',String(active));button.title=active?'Exit fullscreen':'Enter fullscreen';}
    window.PathfindrModeDock?.render();
});

document.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()!=='f'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if([GamePhase.PLAYING,GamePhase.VISUALIZING,GamePhase.RESULTS,GamePhase.IDLE].includes(GameController.phase)){e.preventDefault();enterFullscreenMode();}
});

function frameVisualizerCityScale(animate = false) {
    const map = GameState.map;
    const b = GameState.roadNetworkBounds;
    if (!map || !b) return;
    const studioCfg = window.PathfindrVisualizerStudio?.getConfig?.() || {};
    const isCityWide = (studioCfg.span || 'citywide') === 'citywide';
    const targetPitch = studioCfg.tilt3d === false ? 0 : 36;
    if (!isCityWide) {
        if (GameState.startNode && GameState.endNode) {
            centerOnRoute();
        }
        return;
    }
    // Inset graph bounds slightly so the full city street web fills the screen edge-to-edge without blank void
    const dLat = (b.north - b.south) * 0.06;
    const dLng = (b.east - b.west) * 0.06;
    const bounds = [
        [b.west + dLng, b.south + dLat],
        [b.east - dLng, b.north - dLat],
    ];
    const cam = map.cameraForBounds(bounds, {
        padding: { top: 44, bottom: 56, left: 32, right: 32 },
        bearing: map.getBearing(),
        pitch: targetPitch,
        maxZoom: 13.4,
    });
    if (!cam) return;
    const zoom = Math.max(11.4, Math.min(13.4, cam.zoom));
    if (animate && map.easeTo) {
        map.easeTo({ center: cam.center, zoom, pitch: targetPitch, duration: 850 });
    } else {
        map.jumpTo({ center: cam.center, zoom, pitch: targetPitch });
    }
}
window.frameVisualizerCityScale = frameVisualizerCityScale;

const VisualizerTimeline = {
    config: {
        preDropDelayMs: 90,
        markerGapMs: 180,
        postDropHoldMs: 160,
        mapSettleTimeoutMs: 600,
    },

    createRunId() {
        GameState.visualizerState.runId += 1;
        return GameState.visualizerState.runId;
    },

    invalidateRuns() {
        window.PathfindrVisualizerCamera?.stop();
        GameState.visualizerState.runId += 1;
        this.clearHeroState();
    },

    isRunActive(runId) {
        return GameState.visualizerState.active &&
            GameState.gameMode === 'visualizer' &&
            GameState.visualizerState.runId === runId;
    },

    clearHeroState() {
        const mapContainer = document.getElementById('map-container');
        if (mapContainer) mapContainer.classList.remove('visualizer-hero-active');
        if (GameState.startMarkerEl) {
            GameState.startMarkerEl.classList.remove('viz-marker-hidden', 'viz-marker-pop');
        }
        if (GameState.endMarkerEl) {
            GameState.endMarkerEl.classList.remove('viz-marker-hidden', 'viz-marker-pop');
        }
    },

    waitForMapSettle(timeoutMs = this.config.mapSettleTimeoutMs) {
        return new Promise(resolve => {
            const map = GameState.map;
            if (!map) {
                resolve();
                return;
            }
            if (!map.isMoving || !map.isMoving()) {
                resolve();
                return;
            }

            let resolved = false;
            const done = () => {
                if (resolved) return;
                resolved = true;
                clearTimeout(timeoutId);
                map.off('moveend', done);
                resolve();
            };

            const timeoutId = setTimeout(done, timeoutMs);
            map.once('moveend', done);
        });
    },

    async playHeroIntro(runId) {
        if (!this.isRunActive(runId)) return false;

        this.clearHeroState();
        const mapContainer = document.getElementById('map-container');
        if (mapContainer) mapContainer.classList.add('visualizer-hero-active');

        // Visualizer-only: keep camera stable during loops to avoid zoom/pan jumpiness.
        const graph = GameState.roadGraphVersion;
        const selection = createEndpointSelection({ applySelection: false });
        let step, sliceStarted = performance.now();
        do {
            if (!this.isRunActive(runId) || graph !== GameState.roadGraphVersion) return false;
            step = selection.next();
            if (!step.done && performance.now() - sliceStarted >= 4) {
                await new Promise(resolve => setTimeout(resolve, 0));
                sliceStarted = performance.now();
            }
        } while (!step.done);
        if (!step.value) return false;
        selectRandomEndpoints({ preselectedCandidate: step.value, deferMarkerPlacement: false, adjustViewport: false });
        // Keep City-Wide Visualizer framed across the whole city; only fall back to centerOnRoute in Neighborhood mode
        const map = GameState.map;
        const sPos = GameState.nodes.get(GameState.startNode);
        const ePos = GameState.nodes.get(GameState.endNode);
        const studioSpan = window.PathfindrVisualizerStudio?.getConfig?.()?.span || 'citywide';
        if (map && sPos && ePos) {
            const p1 = map.project([sPos.lng, sPos.lat]);
            const p2 = map.project([ePos.lng, ePos.lat]);
            const w = map.getCanvas()?.clientWidth || window.innerWidth;
            const h = map.getCanvas()?.clientHeight || window.innerHeight;
            const padX = w * 0.08, padY = h * 0.1;
            const outOfFrame = (pt) => pt.x < padX || pt.x > w - padX || pt.y < padY || pt.y > h - padY;
            if (studioSpan === 'citywide') {
                if (map.getZoom() > 13.6 || outOfFrame(p1) || outOfFrame(p2)) {
                    frameVisualizerCityScale(true);
                }
            } else if (outOfFrame(p1) || outOfFrame(p2)) {
                centerOnRoute();
            }
        }
        window.PathfindrVisualizerCamera?.follow(GameState.map,[GameState.startNode,GameState.endNode],[],GameState.nodes);
        await this.waitForMapSettle();
        if (!this.isRunActive(runId)) {
            this.clearHeroState();
            return false;
        }

        updateMarkerPositions();

        const startEl = GameState.startMarkerEl;
        const endEl = GameState.endMarkerEl;
        if (!startEl || !endEl) {
            this.clearHeroState();
            return false;
        }

        startEl.classList.add('viz-marker-hidden');
        endEl.classList.add('viz-marker-hidden');

        await sleep(this.config.preDropDelayMs);
        if (!this.isRunActive(runId)) {
            this.clearHeroState();
            return false;
        }

        startEl.classList.remove('viz-marker-hidden');
        startEl.classList.add('viz-marker-pop');
        if (SoundEngine.initialized) SoundEngine.hover();

        await sleep(this.config.markerGapMs);
        if (!this.isRunActive(runId)) {
            this.clearHeroState();
            return false;
        }

        endEl.classList.remove('viz-marker-hidden');
        endEl.classList.add('viz-marker-pop');
        if (SoundEngine.initialized) SoundEngine.hover();

        await sleep(this.config.postDropHoldMs);
        this.clearHeroState();

        return this.isRunActive(runId);
    },
};

function startVisualizerMode(selectedCity=null) {
    window.PathfindrRanked?.clear();
    // Keep the entitlement check at the actual entry point as well as every
    // menu button. This protects profile shortcuts, stream URLs and future UI.
    if (!checkPremiumAccess('visualizer')) {
        showPremiumRequired('Visualizer');
        return false;
    }
    GameState.gameMode='visualizer';
    GameState.gameStarted=false;
    window.PathfindrVisualizerCamera?.startSession();
    window.PathfindrSharedGame?.clear();
    GameState.visualizerState.active = true;
    GameState.visualizerState.paused = false;
    GameState.visualizerState.currentVisualization = 0;
    VisualizerTimeline.invalidateRuns();
    const bootRunId = VisualizerTimeline.createRunId();

    if (GameState.visualizerState.loopTimeout) {
        clearTimeout(GameState.visualizerState.loopTimeout);
        GameState.visualizerState.loopTimeout = null;
    }
    GameState.visualizerState.loopRunning = false;
    if (SoundEngine.initialized) {
        SoundEngine.stopScanning();
    }

    // Request true fullscreen (like Netflix/YouTube)
    if (!StreamConfig.enabled) {
        requestVisualizerFullscreen();
    }

    // Switch HUD to visualizer mode
    setHUDMode('visualizer');
    applyStreamUiMode();

    // Show location search bar
    showLocationSearch();

    // Load road network and start the loop
    GameController.enterPhase(GamePhase.LOADING);
    document.getElementById('loading-overlay').classList.remove('hidden');
    document.getElementById('loading-text').textContent = 'Loading visualizer...';

    return (selectedCity ? Promise.resolve(selectedCity) : getNextVisualizerCity())
        .then(city => {
            if (!city || !VisualizerTimeline.isRunActive(bootRunId)) return null;
            GameState.currentCity = city;

            // Update location and stats
            const locationEl = document.getElementById('current-location');
            if (locationEl) locationEl.textContent = city.name;
            updateModeStats(1, GameState.visualizerState.maxPerCity);

            GameState.map.setMaxBounds(null);
            GameState.map.jumpTo({ center: [city.lng, city.lat], zoom: city.zoom || 15, pitch: 0, bearing: 0 });
            pushStreamState('city_loaded', city);
            return loadRoadNetwork(city).then(() => city);
        })
        .then(city => {
            if (!city || !VisualizerTimeline.isRunActive(bootRunId)) return;
            // Start unified animation loop (replaces AmbientViz.start())
            GameController.startLoop();
            // Frame entire loaded city at sweeping city scale before first wave
            frameVisualizerCityScale(false);
            // Start facts ticker for visualizer mode
            CityFacts.startTicker(city);
            // Enter IDLE phase, then start visualizer loop
            GameController.enterPhase(GamePhase.IDLE);
            window.PathfindrVisualizerStudio?.syncEffects();
            window.PathfindrModeDock?.render();
            runVisualizerLoop();
        })
        .catch(error => {
            if (VisualizerTimeline.isRunActive(bootRunId)) {
                console.error('[Visualizer] Failed to start mode:', error);
                hideLoading();GameState.visualizerState.active=false;GameController.enterPhase(GamePhase.MENU);showLocationSelector();showToast('Map could not load. Choose a prepared destination.',4000);
            }
        });
}

function updateVisualizerUI(cityName, count) {
    // Update location in main HUD
    const locationEl = document.getElementById('current-location');
    if (locationEl) locationEl.textContent = cityName;

    // Update mode stats counter
    updateModeStats(count, GameState.visualizerState.maxPerCity);
}

async function runVisualizerLoop() {
    // Use GameController for clean exit checking (fixes race condition)
    if (!GameState.visualizerState.active || !GameController.shouldContinue(GamePhase.IDLE)) {
        return;
    }

    if (GameState.visualizerState.loopRunning) {
        return;
    }

    const runId = VisualizerTimeline.createRunId();
    GameState.visualizerState.loopRunning = true;

    try {
        pushStreamState('heartbeat', GameState.currentCity || null);

        GameState.visualizerState.currentVisualization++;
        updateVisualizerUI(
            GameState.currentCity?.name || 'Unknown',
            GameState.visualizerState.currentVisualization
        );

        // Cinematic marker intro before each run
        const introOk = await VisualizerTimeline.playHeroIntro(runId);
        if (!introOk) return;

        // Run the A* visualization
        await runVisualizerAStar(runId);

        // Check again after async operation (user might have exited during viz)
        if (!VisualizerTimeline.isRunActive(runId)) return;

        // Check if we should load a new city
        if (GameState.visualizerState.currentVisualization >= GameState.visualizerState.maxPerCity) {
            GameState.visualizerState.currentVisualization = 0;
            await loadNextVisualizerCity(runId);
        }

        // Check AGAIN after potential city load (user might have exited)
        if (!VisualizerTimeline.isRunActive(runId)) return;

        // Return to IDLE phase after visualization completes
        GameController.enterPhase(GamePhase.IDLE);

        // Continue the loop after a delay (unless paused)
        if (GameState.visualizerState.loopTimeout) {
            clearTimeout(GameState.visualizerState.loopTimeout);
            GameState.visualizerState.loopTimeout = null;
        }
        if (!GameState.visualizerState.paused) {
            GameState.visualizerState.loopTimeout = setTimeout(
                () => {
                    // Prevent stale scheduled callbacks from previous runs.
                    if (VisualizerTimeline.isRunActive(runId) && !GameState.visualizerState.paused) {
                        runVisualizerLoop();
                    }
                },
                GameState.visualizerState.delayBetweenRuns
            );
        }
    } finally {
        if(VisualizerTimeline.isRunActive(runId)){GameState.visualizerState.loopRunning = false;VisualizerTimeline.clearHeroState();}
        window.PathfindrModeDock?.render();
    }
}

window.PathfindrVisualizerControls = {
    isPaused() {
        return Boolean(GameState.visualizerState?.paused);
    },
    togglePause() {
        if (!GameState.visualizerState?.active) return;
        const nextPaused = !GameState.visualizerState.paused;
        GameState.visualizerState.paused = nextPaused;
        if (nextPaused) {
            if (GameState.visualizerState.loopTimeout) {
                clearTimeout(GameState.visualizerState.loopTimeout);
                GameState.visualizerState.loopTimeout = null;
            }
            if (SoundEngine.initialized) SoundEngine.stopScanning();
        } else if (!GameState.visualizerState.loopRunning) {
            GameController.enterPhase(GamePhase.IDLE);
            runVisualizerLoop();
        }
        window.PathfindrModeDock?.render();
    },
    nextRoute() {
        if (!GameState.visualizerState?.active) return;
        GameState.visualizerState.paused = false;
        if (GameState.visualizerState.loopTimeout) {
            clearTimeout(GameState.visualizerState.loopTimeout);
            GameState.visualizerState.loopTimeout = null;
        }
        VisualizerTimeline.invalidateRuns();
        GameState.visualizerState.loopRunning = false;
        clearVisualizationState();
        if (SoundEngine.initialized) SoundEngine.stopScanning();
        GameController.enterPhase(GamePhase.IDLE);
        window.PathfindrModeDock?.render();
        runVisualizerLoop();
    },
    async nextCity() {
        if (!GameState.visualizerState?.active) return;
        GameState.visualizerState.paused = false;
        if (GameState.visualizerState.loopTimeout) {
            clearTimeout(GameState.visualizerState.loopTimeout);
            GameState.visualizerState.loopTimeout = null;
        }
        VisualizerTimeline.invalidateRuns();
        const runId = VisualizerTimeline.createRunId();
        GameState.visualizerState.loopRunning = true;
        GameState.visualizerState.currentVisualization = 0;
        if (SoundEngine.initialized) SoundEngine.stopScanning();
        try {
            await loadNextVisualizerCity(runId);
            if (!VisualizerTimeline.isRunActive(runId)) return;
            GameController.enterPhase(GamePhase.IDLE);
        } finally {
            if (VisualizerTimeline.isRunActive(runId)) {
                GameState.visualizerState.loopRunning = false;
            }
            window.PathfindrModeDock?.render();
        }
        if (VisualizerTimeline.isRunActive(runId)) {
            runVisualizerLoop();
        }
    },
};

async function runVisualizerAStar(runId) {
    const graphVersion = GameState.roadGraphVersion;
    const runSearch = async (fromId, toId) => {
        const search = createAStarSearch(fromId, toId);
        let step, sliceStarted = performance.now();
        do {
            if (!VisualizerTimeline.isRunActive(runId) || graphVersion !== GameState.roadGraphVersion) return null;
            step = search.next();
            if (!step.done && performance.now() - sliceStarted >= 4) {
                await new Promise(resolve => setTimeout(resolve, 0));
                sliceStarted = performance.now();
            }
        } while (!step.done);
        return step.value;
    };

    const result = await runSearch(GameState.startNode, GameState.endNode);
    if (!result || !VisualizerTimeline.isRunActive(runId)) return;

    // Visualizer Studio: optional simultaneous multi-wave A* searches across the city
    const studioCfg = window.PathfindrVisualizerStudio?.getConfig?.() || {};
    const waveCount = Math.max(1, Math.min(3, Number(studioCfg.waves) || 1));
    const speedMult = Math.max(0.5, Math.min(2.5, Number(studioCfg.speed) || 1));
    const extraResults = [];

    for (let w = 1; w < waveCount; w++) {
        if (!VisualizerTimeline.isRunActive(runId) || graphVersion !== GameState.roadGraphVersion) return;
        const pick = createEndpointSelection({ applySelection: false });
        let pStep, pSlice = performance.now();
        do {
            if (!VisualizerTimeline.isRunActive(runId) || graphVersion !== GameState.roadGraphVersion) return;
            pStep = pick.next();
            if (!pStep.done && performance.now() - pSlice >= 4) {
                await new Promise(resolve => setTimeout(resolve, 0));
                pSlice = performance.now();
            }
        } while (!pStep.done);
        const cand = pStep.value;
        if (cand?.startNode && cand?.endNode && cand.startNode !== GameState.startNode) {
            const extra = await runSearch(cand.startNode, cand.endNode);
            if (extra?.path?.length > 1) extraResults.push(extra);
        }
    }

    // Interleave explored streams across waves so multiple glowing A* fronts erupt simultaneously
    let exploredStream = result.explored;
    if (extraResults.length > 0) {
        const allWaves = [result.explored, ...extraResults.map(r => r.explored)];
        const merged = [];
        const seen = new Set();
        const maxLen = Math.max(...allWaves.map(a => a.length));
        for (let i = 0; i < maxLen; i++) {
            for (const wave of allWaves) {
                if (i < wave.length && !seen.has(wave[i])) {
                    seen.add(wave[i]);
                    merged.push(wave[i]);
                }
            }
        }
        // Merge frontier edge discovery maps so Cinema draws directional comet fronts for every wave
        const mergedFrontiers = new Map();
        for (const wave of allWaves) {
            const fMap = AStarFrontiers.get(wave);
            if (!fMap) continue;
            for (const [node, nbrs] of fMap.entries()) {
                if (!mergedFrontiers.has(node)) mergedFrontiers.set(node, [...nbrs]);
                else mergedFrontiers.get(node).push(...nbrs);
            }
        }
        AStarFrontiers.set(merged, mergedFrontiers);
        exploredStream = merged;
    }

    GameState.visualizerState.themeIndex = VisualizerHistory.pathIndex;
    GameState.visualizerState.searchStartedAt = performance.now();
    VisualizerPhaseBlend.clear();

    // Clear previous visualization state
    clearVisualizationState();

    GameState.optimalPath = result.path;
    GameState.exploredNodes = exploredStream;

    if(GameState.gameMode==='visualizer')window.PathfindrVisualizerCamera?.follow(GameState.map,result.path,exploredStream,GameState.nodes);

    // Enter VISUALIZING phase (enables viz rendering in GameController loop)
    GameController.enterPhase(GamePhase.VISUALIZING);

    // Run A* and visualize

    if (result.path.length > 0) {
        let committedToHistory = false;
        const commitToHistory = () => {
            if (committedToHistory) return;
            const exploredEdgeKeys = Array.from(GameState.vizState.edgeHeat.keys());
            for (const extra of extraResults) {
                VisualizerHistory.addPath([], extra.path);
            }
            VisualizerHistory.addPath(exploredEdgeKeys, result.path);
            committedToHistory = true;
        };

        const baseExploreMs = Math.min(5400, 2300 + exploredStream.length * 0.9) / speedMult;
        // Run the epic visualization (it's async)
        await runEpicVisualization(
            exploredStream,
            result.path,
            () => VisualizerTimeline.isRunActive(runId) && GameController.phase === GamePhase.VISUALIZING,
            {
                exploreMs: baseExploreMs,
                isPaused: () => Boolean(GameState.visualizerState.paused),
                onBeforeSettling: () => {
                    if (VisualizerTimeline.isRunActive(runId)) {
                        commitToHistory();
                    }
                }
            }
        );

        if (!VisualizerTimeline.isRunActive(runId)) return;

        // Visualizer mode does not call score flow, so trigger completion cue here.
        if (SoundEngine.initialized) {
            SoundEngine.pathFound();
            void SoundEngine.fadeOutScanning(250);
        }

        // Fallback commit if callback path was skipped.
        commitToHistory();
    } else if (SoundEngine.initialized) {
        await SoundEngine.fadeOutScanning(180);
    }

    // Exit VISUALIZING phase (GameController cleans up vizState.active)
    // Phase transition happens in runVisualizerLoop after this returns
}

async function loadNextVisualizerCity(runId) {
    if (!VisualizerTimeline.isRunActive(runId)) return;

    // Leave the cooling scene visible while selecting the next location.
    const city = await getNextVisualizerCity();
    if (!VisualizerTimeline.isRunActive(runId)) return;

    // Retire the outgoing director BEFORE moving the map or awaiting network work.
    window.PathfindrVisualizerCamera?.stop();
    GameState.map.stop();
    GameController.enterPhase(GamePhase.LOADING);

    // Clear current visualization and history for new city
    clearVisualization();
    VisualizerHistory.clear();
    VisualizerTimeline.clearHeroState();

    // Remove markers
    if (GameState.startMarker) {
        GameState.map.removeLayer(GameState.startMarker);
        GameState.startMarker = null;
    }
    if (GameState.endMarker) {
        GameState.map.removeLayer(GameState.endMarker);
        GameState.endMarker = null;
    }

    // Pick next city (stream override first, random fallback)
    GameState.startMarkerEl?.remove();
    GameState.endMarkerEl?.remove();
    GameState.startMarkerEl = null;
    GameState.endMarkerEl = null;
    GameState.currentCity = city;

    updateVisualizerUI(city.name, 1);
    pushStreamState('city_loaded', city);

    // Update facts ticker for new city
    CityFacts.updateTickerCity(city);

    // Show loading briefly
    document.getElementById('loading-overlay').classList.remove('hidden');
    document.getElementById('loading-text').textContent = `Loading ${city.name}...`;

    // Pan to new city and load road network
    GameState.map.setMaxBounds(null);
    GameState.map.jumpTo({ center: [city.lng, city.lat], zoom: city.zoom || 15, pitch: 0, bearing: 0 });
    await loadRoadNetwork(city);
    if (!VisualizerTimeline.isRunActive(runId)) return;
    frameVisualizerCityScale(false);
    document.getElementById('loading-overlay').classList.add('hidden');
}

function stopVisualizerMode() {
    if (StreamConfig.enabled && StreamConfig.noEscExit) return;

    // Mark visualizer as inactive FIRST (stops loop callbacks)
    GameState.visualizerState.active = false;
    GameState.visualizerState.paused = false;
    window.PathfindrVisualizerStudio?.close();
    window.PathfindrVisualizerStudio?.clearIdle();
    document.body.classList.remove('visualizer-hide-facts');
    VisualizerTimeline.invalidateRuns();

    // Exit fullscreen if we're in it
    exitVisualizerFullscreen();

    // Clear any pending timeout (prevents stale callbacks)
    if (GameState.visualizerState.loopTimeout) {
        clearTimeout(GameState.visualizerState.loopTimeout);
        GameState.visualizerState.loopTimeout = null;
    }
    GameState.visualizerState.loopRunning = false;

    // Use GameController to cleanly exit VISUALIZING phase (if active)
    // This handles vizState.active cleanup automatically
    GameController.enterPhase(GamePhase.MENU);

    // Hide location search bar
    hideLocationSearch();

    // Stop facts ticker
    CityFacts.stopTicker();

    // Fade out sounds smoothly
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.fadeOutScanning(400);
    }

    // Reset state
    GameState.visualizerState.currentVisualization = 0;

    // Reset HUD to competitive mode
    setHUDMode('competitive');

    // Clear visualization and history
    clearVisualization();
    VisualizerPhaseBlend.clear();
    VisualizerHistory.clear();

    // Remove markers (DOM-based)
    if (GameState.startMarker) {
        GameState.map.removeLayer(GameState.startMarker);
        GameState.startMarker = null;
    }
    if (GameState.endMarker) {
        GameState.map.removeLayer(GameState.endMarker);
        GameState.endMarker = null;
    }
    if (GameState.startMarkerEl) {
        GameState.startMarkerEl.remove();
        GameState.startMarkerEl = null;
    }
    if (GameState.endMarkerEl) {
        GameState.endMarkerEl.remove();
        GameState.endMarkerEl = null;
    }

    // Return to mode selector
    GameState.gameMode = 'competitive';
    window.PathfindrModeDock?.render();
    showModeSelector();
}

// =============================================================================
// EXPLORER MODE
// =============================================================================

function initExplorerUI() {
    // Context menu event listeners
    document.querySelectorAll('.context-option').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = btn.dataset.action;
            handleContextMenuAction(action);
        });
    });

    // Click outside to dismiss context menu (with debounce to prevent immediate close)
    document.addEventListener('mousedown', (e) => {
        const menu = document.getElementById('explorer-context-menu');
        if (!menu || menu.classList.contains('hidden')) return;

        // Check if click is inside the menu
        if (menu.contains(e.target)) return;

        // Check if menu was just shown (within 200ms)
        const showTime = menu.dataset.showTime;
        if (showTime && (Date.now() - parseInt(showTime)) < 200) return;

        hideExplorerContextMenu();
    });

    // Keyboard shortcuts for context menu
    document.addEventListener('keydown', (e) => {
        const menu = document.getElementById('explorer-context-menu');
        if (menu && !menu.classList.contains('hidden')) {
            if (e.key === 's' || e.key === 'S') {
                e.preventDefault();
                handleContextMenuAction('start');
            } else if (e.key === 'e' || e.key === 'E') {
                e.preventDefault();
                handleContextMenuAction('end');
            } else if (e.key === 'Escape') {
                hideExplorerContextMenu();
            }
        }
    });
}

function startExplorerMode() {
    window.PathfindrRanked?.clear();
    window.PathfindrSharedGame?.clear();
    window.PathfindrPinnedChallenge?.clear();
    GameState.gameMode = 'explorer';
    GameState.gameStarted = false;
    disableDrawing();
    GameState.explorerState = {
        placingStart: false,
        placingEnd: false,
        customStart: null,
        customEnd: null,
        pendingNode: null,
        pendingLatLng: null,
    };

    // Switch HUD to explorer mode
    setHUDMode('explorer');

    // Show location search bar
    showLocationSearch();

    // Start unified animation loop and enter IDLE phase (waiting for user to place markers)
    GameController.startLoop();
    GameController.enterPhase(GamePhase.IDLE);

    // Initialize AmbientViz particles (loop handled by GameController)
    AmbientViz.start();

    // Enable map clicking for marker placement
    GameState.map.off('click', handleExplorerMapClick);
    GameState.map.on('click', handleExplorerMapClick);

    // Start facts ticker for explorer mode
    CityFacts.startTicker(GameState.currentCity);

    window.PathfindrModeDock?.clearExplorerResult();
    updateExplorerButtons();
}

function handleExplorerMapClick(e) {
    if (GameState.gameMode !== 'explorer'||GameState.gameStarted||PathfindrTrace.active||Date.now()<(GameState.suppressNextMapClickUntil||0)) return;

    // MapLibre uses e.lngLat instead of e.latlng
    const { lat, lng } = e.lngLat;
    const nearestNode = findNearestNode(lat, lng);

    if (nearestNode === null) return;

    const nodePos = GameState.nodes.get(nearestNode);
    if (!nodePos) return;

    // Store pending location for context menu
    GameState.explorerState.pendingNode = nearestNode;
    GameState.explorerState.pendingLatLng = { lat: nodePos.lat, lng: nodePos.lng };

    // Get viewport position for context menu
    // Use the original event's screen position for accurate placement
    const originalEvent = e.originalEvent;
    const screenX = originalEvent?.clientX ?? originalEvent?.touches?.[0]?.clientX ?? 0;
    const screenY = originalEvent?.clientY ?? originalEvent?.touches?.[0]?.clientY ?? 0;

    // Show context menu at tap position
    showExplorerContextMenu(screenX, screenY, nodePos.lat, nodePos.lng);
}

function showExplorerContextMenu(x, y, lat, lng) {
    const menu = document.getElementById('explorer-context-menu');

    if (!menu) return;

    // Update actions section visibility based on whether both markers are placed
    const actionsSection = document.getElementById('context-actions');
    const hasStart = GameState.explorerState.customStart !== null;
    const hasEnd = GameState.explorerState.customEnd !== null;
    const hasBoth = hasStart && hasEnd;

    if (actionsSection) {
        actionsSection.style.display = hasBoth ? 'flex' : 'none';
    }

    // Update admin save challenge button visibility
    updateAdminChallengeButton();

    // Measure actual rendered dimensions (without visual flicker) so the menu NEVER clips off-screen
    menu.style.visibility = 'hidden';
    menu.classList.remove('hidden', 'visible');
    menu.style.transform = 'none';
    menu.style.left = '0px';
    menu.style.top = '0px';
    const rect = menu.getBoundingClientRect();
    const menuW = Math.max(150, rect.width || 180);
    const menuH = Math.max(96, rect.height || 180);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const hudRect = document.querySelector('.hud, #hud, .top-hud')?.getBoundingClientRect?.();
    const dockRect = document.getElementById('mode-dock')?.getBoundingClientRect?.();
    const safeTop = Math.max(76, (hudRect && hudRect.bottom > 0 && hudRect.bottom < vh * 0.25) ? hudRect.bottom + 12 : 76);
    const safeBottom = Math.min(vh - 16, (dockRect && dockRect.height > 0) ? dockRect.top - 12 : vh - 86);
    const safeLeft = 14;
    const safeRight = vw - 14;

    // Prefer above tap point; flip below if not enough room above; then strictly clamp within safe viewport
    let posX = x - menuW / 2;
    let posY = y - menuH - 14;
    if (posY < safeTop) {
        const belowY = y + 16;
        posY = (belowY + menuH <= safeBottom) ? belowY : safeTop;
    }
    posX = Math.max(safeLeft, Math.min(posX, safeRight - menuW));
    posY = Math.max(safeTop, Math.min(posY, Math.max(safeTop, safeBottom - menuH)));

    menu.style.left = `${Math.round(posX)}px`;
    menu.style.top = `${Math.round(posY)}px`;
    menu.style.visibility = '';

    // Track when menu was shown (for click-outside debounce)
    menu.dataset.showTime = Date.now().toString();

    // Show with animation
    menu.classList.add('visible');
}

function hideExplorerContextMenu() {
    const menu = document.getElementById('explorer-context-menu');
    if (menu) {
        menu.classList.remove('visible');
        menu.classList.add('hidden');
    }
}

function handleContextMenuAction(action) {
    hideExplorerContextMenu();

    // Handle marker placement actions
    if (action === 'start' || action === 'end') {
        const nodeId = GameState.explorerState.pendingNode;
        const latlng = GameState.explorerState.pendingLatLng;

        if (!nodeId || !latlng) return;

        placeExplorerMarker(action, nodeId, latlng);

        // Clear pending
        GameState.explorerState.pendingNode = null;
        GameState.explorerState.pendingLatLng = null;
        return;
    }

    // Handle other actions
    switch (action) {
        case 'challenge':
            startExplorerChallenge();
            break;
        case 'showroute':
            explorerShowRoute();
            break;
        case 'clearpaths':
            clearExplorerPaths();
            break;
        case 'reset':
            resetExplorer();
            break;
        case 'exit':
            stopExplorerMode();
            break;
        case 'savechallenge':
            showChallengeCreationModal();
            break;
    }
}

function clearExplorerPaths() {
    if (GameState.explorerState) GameState.explorerState.keepRouteVisible = false;
    // Clear the persistent path history
    ExplorerHistory.clear();
    // Also clear current visualization
    clearVisualization();
    console.log('[Explorer] Cleared all path history');
}

function placeExplorerMarker(type, nodeId, nodePos) {
    if(!GameState.debug.largestComponentNodes?.has(nodeId)){showToast('Choose a point on the connected road network.',3500);return;}
    if (GameState.explorerState) GameState.explorerState.keepRouteVisible = false;
    const markerContainer = document.getElementById('marker-container');
    if (!markerContainer) return;

    if (type === 'start') {
        // Remove old start marker (DOM element)
        if (GameState.startMarkerEl) {
            GameState.startMarkerEl.remove();
        }
        // Also remove legacy marker reference if exists
        if (GameState.startMarker) {
            GameState.map.removeLayer(GameState.startMarker);
            GameState.startMarker = null;
        }

        GameState.startNode = nodeId;
        GameState.explorerState.customStart = nodeId;

        // Create DOM marker (same as competitive mode)
        const marker = document.createElement('div');
        marker.className = 'custom-marker start-marker';
        marker.textContent = 'S';
        markerContainer.appendChild(marker);

        GameState.startMarkerEl = marker;
        GameState.startMarkerLatLng = { lat: nodePos.lat, lng: nodePos.lng };

    } else {
        // Remove old end marker (DOM element)
        if (GameState.endMarkerEl) {
            GameState.endMarkerEl.remove();
        }
        // Also remove legacy marker reference if exists
        if (GameState.endMarker) {
            GameState.map.removeLayer(GameState.endMarker);
            GameState.endMarker = null;
        }

        GameState.endNode = nodeId;
        GameState.explorerState.customEnd = nodeId;

        // Create DOM marker (same as competitive mode)
        const marker = document.createElement('div');
        marker.className = 'custom-marker end-marker';
        marker.textContent = 'E';
        markerContainer.appendChild(marker);

        GameState.endMarkerEl = marker;
        GameState.endMarkerLatLng = { lat: nodePos.lat, lng: nodePos.lng };
    }

    // Update marker positions on screen
    updateMarkerPositions();

    updateExplorerButtons();
}

function updateExplorerButtons() {
    // Update context menu actions section visibility
    const actionsSection = document.getElementById('context-actions');
    const hasStart = GameState.explorerState.customStart !== null;
    const hasEnd = GameState.explorerState.customEnd !== null;
    const hasBoth = hasStart && hasEnd;

    if (actionsSection) {
        actionsSection.style.display = hasBoth ? 'flex' : 'none';
    }
    window.PathfindrModeDock?.render();
}

function startExplorerChallenge() {
    if (!GameState.explorerState.customStart || !GameState.explorerState.customEnd) return;
    if(GameState.startNode===GameState.endNode||!runAStar(GameState.startNode,GameState.endNode).path.length){showToast('Choose two connected points on the playable roads.',4000);return;}
    GameState.explorerState.keepRouteVisible = false;
    GameController.enterPhase(GamePhase.PLAYING);
    centerOnRoute();

    // Clear any previous visualization state
    if (GameState.vizState) {
        GameState.vizState.active = false;
        GameState.vizState.paused = true;
    }
    clearVisualization();
    clearUserPath();

    // Stop any playing sounds
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.stopScanning();
    }

    // CRITICAL: Set gameStarted to true so drawing works
    GameState.gameStarted = true;

    // Initialize user path from start
    GameState.userPathNodes = [GameState.startNode];
    GameState.userDrawnPoints = [];
    GameState.userDistance = 0;

    // Add the start position to drawn points
    const startPos = GameState.nodes.get(GameState.startNode);
    if (startPos) {
        GameState.userDrawnPoints.push({ lat: startPos.lat, lng: startPos.lng });
    }

    // Enable drawing
    enableDrawing();

    // Hide context menu if open
    hideExplorerContextMenu();
    window.PathfindrModeDock?.clearExplorerResult();

    console.log('[Explorer] Challenge started - draw your path to the end marker!');
}

async function explorerShowRoute() {
    if (!GameState.explorerState.customStart || !GameState.explorerState.customEnd) return;
    const graph = GameState.roadGraphVersion;
    const valid = () => GameState.gameMode === 'explorer' && GameState.roadGraphVersion === graph;

    // Clear any existing visualization state
    clearVisualizationState();
    clearUserPath();

    // Stop any playing sounds first
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.stopScanning();
    }

    // Run A* between the two points
    const result = runAStar(GameState.startNode, GameState.endNode);
    if (!result.path.length) {
        showToast('No connected road route between those two pins.', 3500);
        return;
    }

    // Populate GameState BEFORE entering VISUALIZING so Cinema Three.js draws A* synapses & goal lock-in
    GameState.optimalPath = result.path;
    GameState.exploredNodes = result.explored;
    GameState.explorerState.keepRouteVisible = false;

    const revealCamera = createRouteRevealCamera(result.path);
    await revealCamera.begin();
    if (!valid()) { revealCamera.dispose(); return; }

    GameController.enterPhase(GamePhase.VISUALIZING);
    window.PathfindrModeDock?.render();

    // Deliberate, unhurried 2-beat cadence: A* wave reaches E cleanly, then optimal path sweeps in
    const exploreMs = Math.min(5400, Math.max(2600, 1900 + result.explored.length * 1.45));
    const pathMs = Math.min(1950, Math.max(1250, 900 + result.path.length * 16));

    try {
        await runEpicVisualization(result.explored, result.path, () => valid() && GameController.phase === GamePhase.VISUALIZING, {
            exploreMs,
            pathDelayRatio: 1.0,
            pathMs,
            settleMs: 420,
            onFrame: progress => revealCamera.update(progress),
        });
    } finally {
        revealCamera.dispose();
    }
    if (!valid()) return;

    // Keep BOTH the A* explored network AND the luminous final path drawn on the map until cleared
    GameState.vizState.pathProgress = result.path.length;
    GameState.explorerState.keepRouteVisible = true;

    // Add to persistent history for continuous visualization
    const exploredEdgeKeys = Array.from(GameState.vizState.edgeHeat.keys());
    ExplorerHistory.addPath(exploredEdgeKeys, result.path, []);

    // Return to IDLE phase (Cinema keeps A* + optimal route rendered via keepRouteVisible)
    GameController.enterPhase(GamePhase.IDLE);
    window.PathfindrModeDock?.render();

    // Stop sounds after visualization completes
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.stopScanning();
    }
}

async function showExplorerComparison() {
    const graph=GameState.roadGraphVersion;
    const valid=()=>GameState.gameMode==='explorer'&&GameState.roadGraphVersion===graph&&
        [GamePhase.PLAYING,GamePhase.VISUALIZING].includes(GameController.phase);
    // Disable further drawing
    disableDrawing();

    // Run A* to get optimal path
    const result = runAStar(GameState.startNode, GameState.endNode);

    // Calculate user's path distance vs optimal
    const userDistance = GameState.userDistance;
    let optimalDistance = 0;
    for (let i = 1; i < result.path.length; i++) {
        const from = GameState.nodes.get(result.path[i - 1]);
        const to = GameState.nodes.get(result.path[i]);
        if (from && to) {
            optimalDistance += haversineDistance(from.lat, from.lng, to.lat, to.lng);
        }
    }

    const efficiency = optimalDistance > 0 && userDistance > 0 ? Math.min(100, (optimalDistance / userDistance) * 100) : 100;

    console.log(`[Explorer] Your path: ${userDistance.toFixed(2)}km, Optimal: ${optimalDistance.toFixed(2)}km, Efficiency: ${efficiency.toFixed(1)}%`);

    // Save user path before visualization clears it
    const userPathCopy = [...GameState.userPathNodes];

    // Show the A* visualization to compare
    if (result.path.length > 0) {
        GameState.optimalPath=result.path;GameState.exploredNodes=result.explored;
        const revealCamera=createRouteRevealCamera(result.path);
        await revealCamera.begin();
        if(!valid()){revealCamera.dispose();return;}
        // Enter VISUALIZING phase
        GameState.explorerState.keepRouteVisible = false;
        GameController.enterPhase(GamePhase.VISUALIZING);

        const exploreMs = Math.min(5200, Math.max(2500, 1850 + result.explored.length * 1.4));
        const pathMs = Math.min(1850, Math.max(1200, 880 + result.path.length * 15));

        try {
            await runEpicVisualization(result.explored, result.path, valid, {
                exploreMs,
                pathDelayRatio: 1.0,
                pathMs,
                settleMs: 380,
                onFrame: progress => revealCamera.update(progress),
            });
        } finally {
            revealCamera.dispose();
        }
        if(!valid())return;

        // Keep A* + optimal route + player trace visible for comparison until cleared/retried
        GameState.vizState.pathProgress = result.path.length;
        GameState.explorerState.keepRouteVisible = true;

        // Add to persistent history (with user path)
        const exploredEdgeKeys = Array.from(GameState.vizState.edgeHeat.keys());
        ExplorerHistory.addPath(exploredEdgeKeys, result.path, userPathCopy);

        // Return to IDLE phase
        GameController.enterPhase(GamePhase.IDLE);
    }

    // Stop sounds after visualization completes
    if (typeof SoundEngine !== 'undefined') {
        SoundEngine.stopScanning();
    }

    // Reset game started state
    GameState.gameStarted = false;

    // Show on-screen comparison recap in the unified Mode Dock
    window.PathfindrModeDock?.showExplorerResult({
        userDistance,
        optimalDistance,
        efficiency,
        cityName: GameState.currentCity?.name || '',
    });
}

function resetExplorer() {
    if (GameState.explorerState) GameState.explorerState.keepRouteVisible = false;
    // Clear DOM-based markers
    if (GameState.startMarkerEl) {
        GameState.startMarkerEl.remove();
        GameState.startMarkerEl = null;
        GameState.startMarkerLatLng = null;
    }
    if (GameState.endMarkerEl) {
        GameState.endMarkerEl.remove();
        GameState.endMarkerEl = null;
        GameState.endMarkerLatLng = null;
    }

    // Also clear legacy marker references if they exist
    if (GameState.startMarker) {
        GameState.map.removeLayer(GameState.startMarker);
        GameState.startMarker = null;
    }
    if (GameState.endMarker) {
        GameState.map.removeLayer(GameState.endMarker);
        GameState.endMarker = null;
    }

    // Clear state
    GameState.startNode = null;
    GameState.endNode = null;
    GameState.explorerState.customStart = null;
    GameState.explorerState.customEnd = null;
    GameState.explorerState.placingStart = false;
    GameState.explorerState.placingEnd = false;
    GameState.explorerState.pendingNode = null;
    GameState.explorerState.pendingLatLng = null;

    // Hide context menu if open
    hideExplorerContextMenu();

    // Clear visualization
    clearVisualization();
    clearUserPath();

    // Update buttons
    updateExplorerButtons();

    // Reset cursor
    const mapContainer = document.getElementById('map-container');
    if (mapContainer) mapContainer.style.cursor = '';
}

function stopExplorerMode() {
    // Use GameController to cleanly exit current phase
    GameController.enterPhase(GamePhase.MENU);

    // Hide location search bar
    hideLocationSearch();

    // Stop facts ticker
    CityFacts.stopTicker();

    // Remove map click listener
    GameState.map.off('click', handleExplorerMapClick);

    // Reset explorer
    resetExplorer();

    // Clear explorer history
    ExplorerHistory.clear();

    // Hide context menu if open
    hideExplorerContextMenu();

    // Reset HUD to competitive mode
    setHUDMode('competitive');

    // Return to mode selector
    GameState.gameMode = 'competitive';
    window.PathfindrModeDock?.clearExplorerResult();
    showModeSelector();
}

// =============================================================================
// DAILY/WEEKLY CHALLENGE SYSTEM
// =============================================================================

// Challenge state stored in GameState
GameState.challengeState = {
    activeChallenge: null,      // Currently selected challenge
    activeChallenges: [],       // All active challenges (for hourly system)
    userEntries: new Map(),     // Map<challengeId, entry> for user's completed challenges
    userEntry: null,            // Legacy: current challenge entry
    startTime: null,
    leaderboard: [],
    optimalPath: null,          // A* result for scoring
    optimalDistance: null,      // Distance for efficiency calc
    preloadCache: new Map(),    // Map<challengeId, {city, data, timestamp}> for preloaded road networks
};

/**
 * Fetch active challenges and update the mode selector button
 */
async function updateChallengeButton() {
    if(window.PathfindrPreparedCatalog){await PathfindrRanked.updateDaily();return;}
    const btn = document.getElementById('daily-challenge-btn');
    const badge = document.getElementById('challenge-badge');
    const desc = document.getElementById('challenge-desc');

    if (!btn || !badge || !desc) return;

    // Wait for auth to be ready (max 3 seconds)
    let attempts = 0;
    while (!PathfindrAuth.client && attempts < 30) {
        await new Promise(r => setTimeout(r, 100));
        attempts++;
    }

    if (!PathfindrAuth.client) {
        console.warn('[Challenge] Auth client not ready after timeout');
        badge.textContent = 'UNAVAILABLE';
        desc.textContent = 'Challenges unavailable. Classic is ready.';
        return;
    }

    try {
        // Fetch all active challenges (hourly and daily)
        const challenges = await fetchActiveChallenges();

        if (!challenges || challenges.length === 0) {
            // No active challenges
            btn.classList.add('no-challenge');
            badge.textContent = 'NONE';
            desc.textContent = 'No active challenges';
            GameState.challengeState.activeChallenges = [];
            return;
        }

        GameState.challengeState.activeChallenges = challenges;
        btn.classList.remove('no-challenge');

        // Set badge to show count of active challenges
        badge.textContent = `${challenges.length} ACTIVE`;

        // Check completion status if logged in
        if (PathfindrAuth.isLoggedIn()) {
            const challengeIds = challenges.map(c => c.id);
            const entries = await fetchUserChallengeEntries(challengeIds);

            // Store in map for quick lookup
            GameState.challengeState.userEntries = new Map(
                entries.map(e => [e.challenge_id, e])
            );

            const completedCount = entries.length;
            const unplayedCount = challenges.length - completedCount;

            if (unplayedCount > 0) {
                btn.classList.remove('completed');
                desc.textContent = `${unplayedCount} new · Play now`;

                // Preload top uncompleted challenges in background
                preloadTopChallenges(3);
            } else {
                btn.classList.add('completed');
                desc.textContent = `All ${completedCount} completed · View results`;
            }
        } else {
            btn.classList.remove('completed');
            desc.textContent = `${challenges.length} challenge${challenges.length !== 1 ? 's' : ''} · Login to compete`;
        }

    } catch (error) {
        console.error('[Challenge] Failed to fetch active challenges:', error);
        btn.classList.add('no-challenge');
        badge.textContent = 'ERROR';
        desc.textContent = 'Failed to load';
    }
}

/**
 * Fetch active challenge from database (legacy - single challenge)
 */
async function fetchActiveChallenge(type = 'daily') {
    if (!PathfindrAuth.client) {
        console.log('[Challenge] No Supabase client');
        return null;
    }

    try {
        const { data, error } = await PathfindrAuth.client
            .rpc('get_active_challenge', { p_type: type });

        if (error) {
            console.error('[Challenge] RPC error:', error);
            return null;
        }

        return data && data.length > 0 ? data[0] : null;
    } catch (error) {
        console.error('[Challenge] Fetch error:', error);
        return null;
    }
}

/**
 * Fetch all active challenges (hourly system)
 */
async function fetchActiveChallenges(limit = 50) {
    if (!PathfindrAuth.client) {
        console.log('[Challenge] No Supabase client');
        return [];
    }

    try {
        // Try to fetch hourly challenges first
        let { data, error } = await PathfindrAuth.client
            .rpc('get_active_challenges', { p_type: 'hourly', p_limit: limit });

        // If no hourly challenges or RPC doesn't exist, fall back to daily
        if (error || !data || data.length === 0) {
            // Try daily challenges
            const dailyResult = await PathfindrAuth.client
                .rpc('get_active_challenge', { p_type: 'daily' });

            if (!dailyResult.error && dailyResult.data && dailyResult.data.length > 0) {
                return dailyResult.data;
            }
            return [];
        }

        return data || [];
    } catch (error) {
        console.error('[Challenge] Fetch active challenges error:', error);
        return [];
    }
}

/**
 * Fetch user's entries for multiple challenges
 */
async function fetchUserChallengeEntries(challengeIds) {
    if (!PathfindrAuth.client || !PathfindrAuth.currentUser || !challengeIds.length) {
        return [];
    }

    try {
        // Try using the new RPC function
        const { data, error } = await PathfindrAuth.client
            .rpc('get_user_challenge_entries', {
                p_user_id: PathfindrAuth.currentUser.id,
                p_challenge_ids: challengeIds
            });

        if (!error && data) {
            return data;
        }

        // Fallback: Query directly
        const { data: fallbackData, error: fallbackError } = await PathfindrAuth.client
            .from('challenge_entries')
            .select('challenge_id, efficiency, duration_ms, submitted_at')
            .eq('user_id', PathfindrAuth.currentUser.id)
            .in('challenge_id', challengeIds);

        if (fallbackError) {
            console.error('[Challenge] Entries fetch error:', fallbackError);
            return [];
        }

        return fallbackData || [];
    } catch (error) {
        console.error('[Challenge] Fetch user entries error:', error);
        return [];
    }
}

/**
 * Check if user has already completed a challenge
 */
async function fetchUserChallengeEntry(challengeId) {
    if (!PathfindrAuth.client || !PathfindrAuth.currentUser) {
        return null;
    }

    try {
        const { data, error } = await PathfindrAuth.client
            .from('challenge_entries')
            .select('*')
            .eq('challenge_id', challengeId)
            .eq('user_id', PathfindrAuth.currentUser.id)
            .single();

        if (error && error.code !== 'PGRST116') {
            console.error('[Challenge] Entry fetch error:', error);
        }

        return data || null;
    } catch (error) {
        return null;
    }
}

/**
 * Show the multi-challenge list modal
 */
async function showChallengeList() {
    // Clear any stale activeChallenge reference (SSOT)
    GameState.challengeState.activeChallenge = null;

    const challenges = GameState.challengeState.activeChallenges;
    const userEntries = GameState.challengeState.userEntries;

    // If no challenges cached, refetch
    if (!challenges || challenges.length === 0) {
        showToast('No active challenges available');
        return;
    }

    // Create overlay
    const overlay = document.createElement('div');
    overlay.id = 'challenge-list-overlay';
    overlay.className = 'overlay';

    // Calculate time remaining helper
    const getTimeRemaining = (activeUntil) => {
        const now = new Date();
        const end = new Date(activeUntil);
        const diffMs = end - now;

        if (diffMs <= 0) return 'Expired';

        const hours = Math.floor(diffMs / (1000 * 60 * 60));
        const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

        if (hours > 24) {
            const days = Math.floor(hours / 24);
            return `${days}d ${hours % 24}h left`;
        }
        return hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`;
    };

    // Render challenge cards
    const renderChallengeCards = () => {
        return challenges.map((challenge, index) => {
            const entry = userEntries.get(challenge.id);
            const isCompleted = !!entry;
            const timeRemaining = getTimeRemaining(challenge.active_until);

            return `
                <div class="challenge-card ${isCompleted ? 'completed' : ''}" data-challenge-index="${index}">
                    <div class="challenge-card-header">
                        <span class="challenge-card-city">${challenge.city_name}</span>
                        <span class="challenge-card-time">${timeRemaining}</span>
                    </div>
                    <div class="challenge-card-info">
                        <span class="challenge-card-difficulty ${challenge.difficulty || 'medium'}">${(challenge.difficulty || 'medium').charAt(0).toUpperCase() + (challenge.difficulty || 'medium').slice(1)}</span>
                        ${challenge.top_score ? `<span class="challenge-card-top">Top: ${challenge.top_score}%</span>` : ''}
                    </div>
                    ${isCompleted ? `
                        <div class="challenge-card-result">
                            <span class="challenge-card-score">Your score: ${entry.efficiency}%</span>
                            <button class="btn btn-sm btn-secondary view-result-btn" data-challenge-id="${challenge.id}">View Results</button>
                        </div>
                    ` : `
                        <button class="btn btn-sm btn-primary play-challenge-btn" data-challenge-index="${index}">Play</button>
                    `}
                </div>
            `;
        }).join('');
    };

    // Count stats
    const completedCount = Array.from(userEntries.values()).length;
    const unplayedCount = challenges.length - completedCount;

    overlay.innerHTML = `
        <div class="overlay-content challenge-list-modal">
            <button class="modal-close" id="challenge-list-close">&times;</button>
            <h2>Hourly Challenges</h2>
            <p class="challenge-list-subtitle">${unplayedCount} new challenge${unplayedCount !== 1 ? 's' : ''} · ${completedCount} completed</p>

            <div class="challenge-list-container">
                ${renderChallengeCards()}
            </div>

            <div class="challenge-list-footer">
                <button class="btn btn-secondary" id="view-alltime-btn">View All-Time Rankings</button>
                <button class="btn btn-secondary" id="challenge-list-back">Back to Menu</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Event handlers
    document.getElementById('challenge-list-close').addEventListener('click', () => {
        overlay.remove();
    });

    document.getElementById('challenge-list-back').addEventListener('click', () => {
        overlay.remove();
        showModeSelector();
    });

    document.getElementById('view-alltime-btn').addEventListener('click', () => {
        overlay.remove();
        // Show all-time leaderboard (use first challenge ID for reference)
        showChallengeLeaderboard(challenges[0]?.id);
    });

    // Play buttons
    overlay.querySelectorAll('.play-challenge-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const index = parseInt(btn.dataset.challengeIndex);
            const challenge = challenges[index];
            if (challenge) {
                overlay.remove();
                // Set as active challenge and show info screen
                GameState.challengeState.activeChallenge = challenge;
                showChallengeInfoScreen(challenge);
            }
        });
    });

    // View result buttons
    overlay.querySelectorAll('.view-result-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const challengeId = btn.dataset.challengeId;
            overlay.remove();
            showChallengeLeaderboard(challengeId);
        });
    });
}

/**
 * Fetch challenge leaderboard
 */
async function fetchChallengeLeaderboard(challengeId, limit = 20) {
    if (!PathfindrAuth.client) return [];

    try {
        const { data, error } = await PathfindrAuth.client
            .rpc('get_challenge_leaderboard', {
                p_challenge_id: challengeId,
                p_limit: limit
            });

        if (error) {
            console.error('[Challenge] Leaderboard error:', error);
            return [];
        }

        return data || [];
    } catch (error) {
        console.error('[Challenge] Leaderboard fetch error:', error);
        return [];
    }
}

/**
 * Start challenge mode - show pre-game info screen
 */
async function startChallengeMode() {
    const challenge = GameState.challengeState.activeChallenge;

    if (!challenge) {
        showToast('No active challenge available');
        return;
    }

    // Check if already completed
    if (GameState.challengeState.userEntry) {
        // Show results/leaderboard instead
        showChallengeLeaderboard(challenge.id);
        return;
    }

    // Hide mode selector
    hideModeSelector();

    // Show challenge info screen
    showChallengeInfoScreen(challenge);
}

/**
 * Show pre-challenge info screen
 */
async function showChallengeInfoScreen(challenge) {
    // Start preloading this challenge's road network while user reads info
    preloadChallengeCity(challenge);

    // Fetch leaderboard preview
    const leaderboard = await fetchChallengeLeaderboard(challenge.id, 3);

    // Create info overlay
    const overlay = document.createElement('div');
    overlay.id = 'challenge-info-overlay';
    overlay.className = 'overlay';
    overlay.innerHTML = `
        <div class="overlay-content challenge-info-panel">
            <div class="challenge-info-header">
                <div class="challenge-info-badge">${challenge.challenge_type.toUpperCase()} CHALLENGE</div>
                <div class="challenge-info-city">${challenge.city_name}</div>
                <div class="challenge-info-difficulty">${challenge.difficulty || 'Medium'} difficulty</div>
            </div>

            <div class="challenge-info-stats">
                <div class="challenge-stat">
                    <div class="challenge-stat-value">${challenge.top_score ? challenge.top_score + '%' : '-'}</div>
                    <div class="challenge-stat-label">Top Score</div>
                </div>
            </div>

            ${leaderboard.length > 0 ? `
                <div class="challenge-info-leaderboard">
                    <div class="challenge-leaderboard-title">Top Players</div>
                    <div class="challenge-leaderboard-preview">
                        ${leaderboard.map((entry, i) => `
                            <div class="leaderboard-preview-row">
                                <span class="leaderboard-rank ${['gold', 'silver', 'bronze'][i] || ''}">#${entry.rank}</span>
                                <span class="leaderboard-name">${entry.username}</span>
                                <span class="leaderboard-score">${entry.efficiency}%</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}

            <div class="challenge-info-warning">
                You only get ONE attempt!
            </div>

            <button id="start-challenge-btn" class="btn btn-primary btn-glow">Start Challenge</button>
            <button id="cancel-challenge-btn" class="btn btn-secondary" style="margin-top: 0.5rem;">Back</button>
        </div>
    `;

    document.body.appendChild(overlay);

    // Event handlers
    document.getElementById('start-challenge-btn').addEventListener('click', () => {
        overlay.remove();
        beginChallengeGame(challenge);
    });

    document.getElementById('cancel-challenge-btn').addEventListener('click', () => {
        overlay.remove();
        showModeSelector();
    });
}

/**
 * Begin the actual challenge game
 */
async function beginChallengeGame(challenge) {
    window.PathfindrSharedGame?.clear();
    GameState.gameMode = 'challenge';
    GameState.challengeState.activeChallenge = challenge;
    // Don't set startTime yet - set it on first user click for fair timing
    GameState.challengeState.startTime = null;

    // Set difficulty - use medium for better UX (hard's 100m radius is too restrictive)
    setDifficulty('medium');

    // IMPORTANT: Hide the mode selector to show the map
    hideModeSelector();

    // Show loading
    showLoading(`Loading ${challenge.city_name}...`, false, {
        lat: parseFloat(challenge.center_lat),
        lng: parseFloat(challenge.center_lng),
        name: challenge.city_name,
        zoom: challenge.zoom_level || 15
    });

    // Set up the map location
    const location = {
        lat: parseFloat(challenge.center_lat),
        lng: parseFloat(challenge.center_lng),
        zoom: challenge.zoom_level || 15,
        name: challenge.city_name
    };

    GameState.currentCity = location;

    // Initialize map if needed
    if (!GameState.map) {
        initMap();
    }

    // Move map to challenge location and wait for it to settle
    GameState.map.jumpTo({ center: [location.lng, location.lat], zoom: location.zoom });

    // Check if we have preloaded data for this challenge
    const preloadedData = GameState.challengeState.preloadCache?.get(challenge.id);

    // Load road network
    try {
        if (preloadedData) {
            console.log('[Challenge] Using preloaded data for', challenge.city_name);
            // Use preloaded road network data directly
            if (await processRoadData(preloadedData.data) === false) return;
            // Invalidate screen coord cache since we're on a new map area
            ScreenCoordCache.invalidate();
        } else {
            await loadRoadNetwork(location);
        }

        // Find nearest nodes to challenge start/end coordinates
        const startNode = findNearestNode(
            parseFloat(challenge.start_lat),
            parseFloat(challenge.start_lng)
        );
        const endNode = findNearestNode(
            parseFloat(challenge.end_lat),
            parseFloat(challenge.end_lng)
        );

        if (!startNode || !endNode) {
            throw new Error('Could not find valid route points. Try another challenge.');
        }

        GameState.startNode = startNode;
        GameState.endNode = endNode;

        // Create markers
        placeMarkers();

        // Hide loading
        hideLoading();

        // Start the game
        GameState.gameStarted = true;
        GameState.currentRound = 1;

        // Initialize user path at start node (like competitive mode)
        GameState.userPathNodes = [GameState.startNode];
        GameState.userDistance = 0;

        // Start game controller loop
        GameController.startLoop();

        // Start ambient visualization
        AmbientViz.start();

        // Update HUD for challenge mode (use competitive layout)
        setHUDMode('competitive');

        // Update location display
        const locationEl = document.getElementById('current-location');
        if (locationEl) locationEl.textContent = challenge.city_name;

        // Enter PLAYING phase so user can draw
        GameController.enterPhase(GamePhase.PLAYING);

        // Enable drawing so user can click to create path
        enableDrawing();

        // Draw initial click radius indicator around start node
        redrawUserPath();

        console.log('[Challenge] Map ready, waiting for user to draw path');

    } catch (error) {
        console.error('[Challenge] Failed to start:', error);
        hideLoading();
        showToast(error.message || 'Failed to load challenge. Try another one.');
        showModeSelector();
    }
}

/**
 * Submit challenge entry
 */
async function submitChallengeEntry(efficiency, pathData) {
    const challenge = GameState.challengeState.activeChallenge;
    if (!challenge || !PathfindrAuth.currentUser) return null;

    // Calculate duration
    const duration = GameState.challengeState.startTime
        ? Date.now() - GameState.challengeState.startTime
        : 0;

    try {
        const { data, error } = await PathfindrAuth.client
            .rpc('submit_challenge_entry', {
                p_challenge_id: challenge.id,
                p_user_id: PathfindrAuth.currentUser.id,
                p_username: PathfindrAuth.getUsername() || 'Anonymous',
                p_efficiency: efficiency,
                p_path_data: pathData,
                p_duration_ms: duration
            });

        if (error) {
            console.error('[Challenge] Submit error:', error);
            return null;
        }

        return data && data.length > 0 ? data[0] : null;
    } catch (error) {
        console.error('[Challenge] Submit exception:', error);
        return null;
    }
}

/**
 * Fetch all-time challenge leaderboard
 */
async function fetchAllTimeLeaderboard(limit = 50) {
    if (!PathfindrAuth.client) return [];

    try {
        const { data, error } = await PathfindrAuth.client.rpc('get_alltime_challenge_leaderboard', {
            p_limit: limit
        });

        if (error) {
            console.error('[Challenge] All-time leaderboard error:', error);
            return [];
        }

        return data || [];
    } catch (error) {
        console.error('[Challenge] All-time leaderboard exception:', error);
        return [];
    }
}

/**
 * Show challenge leaderboard modal with tabs for Today and All-Time
 */
async function showChallengeLeaderboard(challengeId) {
    const [todayLeaderboard, allTimeLeaderboard] = await Promise.all([
        fetchChallengeLeaderboard(challengeId, 50),
        fetchAllTimeLeaderboard(50)
    ]);

    const modal = document.createElement('div');
    modal.id = 'challenge-leaderboard-overlay';
    modal.className = 'overlay';

    const currentUserId = PathfindrAuth.currentUser?.id;

    const renderTodayList = () => {
        return todayLeaderboard.length === 0
            ? '<p style="color: var(--text-dim); text-align: center;">No entries yet</p>'
            : todayLeaderboard.map(entry => `
                <div class="leaderboard-row ${entry.user_id === currentUserId ? 'current-user' : ''}">
                    <span class="rank ${entry.rank <= 3 ? 'top-3' : ''}">#${entry.rank}</span>
                    <span class="username">${entry.username}</span>
                    <span class="efficiency">${entry.efficiency}%</span>
                    <span class="time">${formatDuration(entry.duration_ms)}</span>
                </div>
            `).join('');
    };

    const renderAllTimeList = () => {
        return allTimeLeaderboard.length === 0
            ? '<p style="color: var(--text-dim); text-align: center;">Complete 3+ challenges to qualify</p>'
            : allTimeLeaderboard.map(entry => `
                <div class="leaderboard-row ${entry.user_id === currentUserId ? 'current-user' : ''}">
                    <span class="rank ${entry.rank <= 3 ? 'top-3' : ''}">#${entry.rank}</span>
                    <span class="username">${entry.username}</span>
                    <span class="efficiency">${entry.avg_efficiency}%</span>
                    <span class="challenges-count">${entry.challenges_completed} played</span>
                </div>
            `).join('');
    };

    modal.innerHTML = `
        <div class="overlay-content challenge-leaderboard-modal">
            <button class="modal-close" id="leaderboard-close">&times;</button>
            <h2>Challenge Leaderboard</h2>

            <div class="leaderboard-tabs">
                <button class="leaderboard-tab active" data-tab="today">Today</button>
                <button class="leaderboard-tab" data-tab="alltime">All-Time</button>
            </div>

            <div class="leaderboard-list" id="leaderboard-today">
                ${renderTodayList()}
            </div>

            <div class="leaderboard-list hidden" id="leaderboard-alltime">
                ${renderAllTimeList()}
            </div>

            <button class="btn btn-secondary" id="leaderboard-back" style="margin-top: 1rem;">Back to Menu</button>
        </div>
    `;

    document.body.appendChild(modal);

    // Tab switching
    modal.querySelectorAll('.leaderboard-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            modal.querySelectorAll('.leaderboard-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const tabName = tab.dataset.tab;
            document.getElementById('leaderboard-today').classList.toggle('hidden', tabName !== 'today');
            document.getElementById('leaderboard-alltime').classList.toggle('hidden', tabName !== 'alltime');
        });
    });

    document.getElementById('leaderboard-close').addEventListener('click', () => modal.remove());
    document.getElementById('leaderboard-back').addEventListener('click', () => {
        modal.remove();
        showModeSelector();
    });
}

/**
 * Format duration in ms to human readable
 */
function formatDuration(ms) {
    if (!ms) return '-';
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return minutes > 0 ? `${minutes}:${secs.toString().padStart(2, '0')}` : `${secs}s`;
}

/**
 * Show challenge results after completion
 */
async function showChallengeResults(efficiency, rank) {
    const challenge = GameState.challengeState.activeChallenge;
    if (!challenge) return;

    // Calculate time taken
    const timeTaken = GameState.challengeState.startTime
        ? formatDuration(Date.now() - GameState.challengeState.startTime)
        : '-';

    // Create results overlay (replaces normal results)
    const overlay = document.createElement('div');
    overlay.id = 'challenge-results-overlay';
    overlay.className = 'overlay';
    overlay.innerHTML = `
        <div class="overlay-content challenge-results-panel">
            <div class="challenge-info-badge">${challenge.challenge_type.toUpperCase()} CHALLENGE</div>
            <h2>${challenge.city_name}</h2>

            <div class="challenge-results-rank">#${rank}</div>
            <div class="challenge-results-rank-label">Current rank</div>

            <div class="challenge-info-stats">
                <div class="challenge-stat">
                    <div class="challenge-stat-value">${efficiency.toFixed(1)}%</div>
                    <div class="challenge-stat-label">Efficiency</div>
                </div>
                <div class="challenge-stat">
                    <div class="challenge-stat-value">${timeTaken}</div>
                    <div class="challenge-stat-label">Time</div>
                </div>
            </div>

            <p class="challenge-results-message">${
                rank === 1 ? "You're in first place!" :
                rank <= 3 ? "You made the podium!" :
                rank <= 10 ? "Great job! Top 10 finish!" :
                "Challenge complete!"
            }</p>

            <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-top: 1rem;">
                <button class="btn btn-primary" id="next-challenge-btn">Next Challenge</button>
                <button class="btn btn-secondary" id="view-leaderboard-btn">View Leaderboard</button>
                <button class="btn btn-secondary" id="back-to-menu-btn">Back to Menu</button>
            </div>
        </div>
    `;

    // Hide normal results panel
    const resultsPanel = document.getElementById('results-panel');
    if (resultsPanel) resultsPanel.classList.remove('visible');

    document.body.appendChild(overlay);

    document.getElementById('next-challenge-btn').addEventListener('click', async () => {
        overlay.remove();
        await goToNextChallenge();
    });

    document.getElementById('view-leaderboard-btn').addEventListener('click', () => {
        overlay.remove();
        showChallengeLeaderboard(challenge.id);
    });

    document.getElementById('back-to-menu-btn').addEventListener('click', () => {
        overlay.remove();
        exitChallengeMode();
    });
}

/**
 * Go to the next uncompleted challenge
 */
async function goToNextChallenge() {
    // Reset current challenge state
    resetChallengeState();
    clearVisualization();
    clearUserPath();

    // Refresh the challenge list to get updated completion status
    await updateChallengeButton();

    const challenges = GameState.challengeState.activeChallenges || [];
    const userEntries = GameState.challengeState.userEntries || new Map();

    // Find the first uncompleted challenge
    const nextChallenge = challenges.find(c => !userEntries.has(c.id));

    if (nextChallenge) {
        // Start the next challenge
        showChallengeInfoScreen(nextChallenge);
    } else {
        // All challenges completed
        showToast('All challenges completed! Check back later for more.');
        exitChallengeMode();
    }
}

/**
 * Reset all challenge-specific state (SSOT cleanup)
 * Call this whenever exiting challenge mode to ensure no stale references persist
 */
function resetChallengeState() {
    GameState.challengeState.activeChallenge = null;
    GameState.challengeState.startTime = null;
    GameState.challengeState.optimalPath = null;
    GameState.challengeState.optimalDistance = null;
}

/**
 * Exit challenge mode and return to menu
 */
function exitChallengeMode() {
    // Reset challenge state first (SSOT - single source of truth)
    resetChallengeState();

    // Reset game state
    GameState.gameMode = 'competitive';
    GameState.gameStarted = false;

    // Disable drawing
    disableDrawing();

    // Clear visualization
    clearVisualization();
    clearUserPath();

    // Hide results
    const resultsPanel = document.getElementById('results-panel');
    if (resultsPanel) resultsPanel.classList.remove('visible');

    // Enter MENU phase
    GameController.enterPhase(GamePhase.MENU);

    // Show mode selector
    showModeSelector();
}

// =============================================================================
// ADMIN: CHALLENGE CREATION
// =============================================================================

/**
 * Update admin button visibility in Explorer context menu
 */
function updateAdminChallengeButton() {
    const btn = document.getElementById('save-challenge-btn');
    if (!btn) return;

    // Only show for admin users with both markers set
    const isAdmin = PathfindrAuth.isAdmin();
    const hasMarkers = GameState.explorerState?.customStart && GameState.explorerState?.customEnd;

    btn.style.display = (isAdmin && hasMarkers) ? 'flex' : 'none';
}

/**
 * Show challenge creation modal (admin only)
 */
function showChallengeCreationModal() {
    if (!PathfindrAuth.isAdmin()) {
        console.warn('[Challenge] Non-admin tried to create challenge');
        return;
    }

    const modal = document.getElementById('challenge-modal');
    if (!modal) return;

    // Set default dates
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    document.getElementById('challenge-start-date').value = today.toISOString().split('T')[0];
    document.getElementById('challenge-end-date').value = tomorrow.toISOString().split('T')[0];

    // Set preview values
    const cityName = GameState.currentCity?.name || 'Unknown';
    const zoom = GameState.map?.getZoom() || 16;

    document.getElementById('challenge-preview-city').textContent = cityName;
    document.getElementById('challenge-preview-zoom').textContent = Math.round(zoom);

    // Clear any previous errors
    document.getElementById('challenge-error').textContent = '';

    modal.classList.remove('hidden');
}

/**
 * Handle challenge creation form submission
 */
async function handleChallengeCreation(e) {
    e.preventDefault();

    if (!PathfindrAuth.isAdmin()) return;

    const errorEl = document.getElementById('challenge-error');
    const submitBtn = document.getElementById('challenge-submit');

    // Get form values
    const challengeType = document.getElementById('challenge-type').value;
    const difficulty = document.getElementById('challenge-difficulty').value;
    const title = document.getElementById('challenge-title').value.trim() || null;

    const startDate = document.getElementById('challenge-start-date').value;
    const startTime = document.getElementById('challenge-start-time').value;
    const endDate = document.getElementById('challenge-end-date').value;
    const endTime = document.getElementById('challenge-end-time').value;

    // Build timestamps (interpret as local time, then convert to UTC ISO)
    const activeFrom = new Date(`${startDate}T${startTime}:00`).toISOString();
    const activeUntil = new Date(`${endDate}T${endTime}:00`).toISOString();

    // Get map center and zoom
    const center = GameState.map.getCenter();
    const zoom = Math.round(GameState.map.getZoom());

    // Get start/end node positions
    const startNodePos = GameState.nodes.get(GameState.explorerState.customStart);
    const endNodePos = GameState.nodes.get(GameState.explorerState.customEnd);

    if (!startNodePos || !endNodePos) {
        errorEl.textContent = 'Invalid start/end markers';
        return;
    }

    // Disable button
    submitBtn.disabled = true;
    submitBtn.querySelector('span').textContent = 'Creating...';

    try {
        const { data, error } = await PathfindrAuth.client
            .from('challenges')
            .insert({
                challenge_type: challengeType,
                title: title,
                city_name: GameState.currentCity?.name || 'Unknown',
                center_lat: center.lat,
                center_lng: center.lng,
                zoom_level: zoom,
                start_lat: startNodePos.lat,
                start_lng: startNodePos.lng,
                end_lat: endNodePos.lat,
                end_lng: endNodePos.lng,
                difficulty: difficulty,
                active_from: activeFrom,
                active_until: activeUntil,
            })
            .select()
            .single();

        if (error) {
            throw error;
        }

        // Success - close modal and show confirmation
        document.getElementById('challenge-modal').classList.add('hidden');
        showToast(`Challenge created: ${challengeType}`);
        console.log('[Admin] Challenge created:', data);

    } catch (error) {
        console.error('[Admin] Challenge creation failed:', error);
        errorEl.textContent = error.message || 'Failed to create challenge';
    } finally {
        submitBtn.disabled = false;
        submitBtn.querySelector('span').textContent = 'Create Challenge';
    }
}

/**
 * Initialize challenge creation UI
 */
function initChallengeCreationUI() {
    // Modal close button
    const closeBtn = document.getElementById('challenge-modal-close');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            document.getElementById('challenge-modal').classList.add('hidden');
        });
    }

    // Form submission
    const form = document.getElementById('challenge-form');
    if (form) {
        form.addEventListener('submit', handleChallengeCreation);
    }
}

// =============================================================================
// CONTINUOUS COMPETITIVE PLAY
// =============================================================================

async function preloadNextCity() {
    if(window.PathfindrPreparedCatalog)return; // Next prepared bundle is selected by the reserve loader.
    const state=GameState.continuousPlay;
    if(!state.enabled||GameState.locationMode==='local'||GameState.currentCity?.packId)return;
    if(state.preloadedData)return;
    if(state.preloadTask)return state.preloadTask;
    const requestId=++state.preloadRequestId;
    state.preloadDetails='preparing';
    const task=getLobbyCityPreparation().take(GameState.locationMode==='global'?'global':'us',{replenish:false}).then(reserve=>{
        if(!state.enabled||state.preloadRequestId!==requestId)return null;
        if(!reserve?.city||!reserve.data?.elements?.some(e=>e.type==='way'&&e.nodes?.length>1))throw Error('Next city roads unavailable');
        state.preloadedCity=reserve.city;
        state.preloadedData=reserve.data;
        state.preloadDetails=reserve.scene?'ready':'unavailable';
        if(reserve.scene)PathfindrCity.prime(reserve.city,reserve.scene);
        return reserve;
    }).catch(error=>{
        if(state.preloadRequestId===requestId){state.preloadDetails='unavailable';console.warn('[City preload]',error.message);}
        return null;
    }).finally(()=>{
        if(state.preloadTask===task)state.preloadTask=null;
    });
    state.preloadTask=task;
    return task;
}

/**
 * Preload road network data for a challenge city (fire-and-forget)
 * @param {Object} challenge - Challenge object with center_lat, center_lng, city_name, id
 */
async function preloadChallengeCity(challenge) {
    if(window.PathfindrPreparedCatalog)return; // Historical challenges need their original snapshot, never a substituted map.
    // Skip if already preloaded
    if (GameState.challengeState.preloadCache.has(challenge.id)) {
        return;
    }

    // Calculate bounds for the challenge location
    const lat = parseFloat(challenge.center_lat);
    const lng = parseFloat(challenge.center_lng);
    const zoom = challenge.zoom_level || 15;
    const latOffset = 0.015 * Math.pow(2, 15 - zoom);
    const lngOffset = 0.02 * Math.pow(2, 15 - zoom);

    const bounds = {
        south: lat - latOffset,
        north: lat + latOffset,
        west: lng - lngOffset,
        east: lng + lngOffset
    };
    const cacheKey = RoadNetworkCache.createKey(bounds);

    const cachedData = await RoadNetworkCache.get(cacheKey);
    if (cachedData) {
        GameState.challengeState.preloadCache.set(challenge.id, {
            city: challenge.city_name,
            data: cachedData,
            timestamp: Date.now(),
        });
        console.log(`[Challenge] Prepared ${challenge.city_name} from IndexedDB`);
        return;
    }

    // Build the Overpass query
    const query = buildRoadNetworkQuery(bounds);

    // Fetch in background
    const servers = CONFIG.overpassServers;
    const server = servers[Math.floor(Math.random() * servers.length)];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    fetch(server, {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: controller.signal,
    })
    .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        return response.json();
    })
    .then(data => {
        if (data.elements && data.elements.length > 0) {
            GameState.challengeState.preloadCache.set(challenge.id, {
                city: challenge.city_name,
                data: data,
                timestamp: Date.now()
            });
            RoadNetworkCache.set(cacheKey, data).catch(() => {});
            console.log(`[Challenge] Preloaded ${challenge.city_name}: ${data.elements.length} elements`);
        }
    })
    .catch(error => {
        console.warn(`[Challenge] Preload failed for ${challenge.city_name}:`, error);
    })
    .finally(() => {
        clearTimeout(timeoutId);
    });
}

/**
 * Preload road network data for the top N uncompleted challenges
 * @param {number} count - Number of challenges to preload (default: 3)
 */
function preloadTopChallenges(count = 3) {
    const challenges = GameState.challengeState.activeChallenges || [];
    const userEntries = GameState.challengeState.userEntries || new Map();

    // Filter to uncompleted challenges and take first N
    const toPreload = challenges
        .filter(c => !userEntries.has(c.id))
        .slice(0, count);

    console.log(`[Challenge] Preloading ${toPreload.length} challenge cities...`);

    toPreload.forEach(challenge => {
        preloadChallengeCity(challenge);
    });
}

async function transitionToNextCity() {
    const transitionGraphVersion=GameState.roadGraphVersion;
    const transitionId=GameState.cityTransitionId=(GameState.cityTransitionId||0)+1;
    const current=()=>GameState.cityTransitionId===transitionId&&GameState.continuousPlay.enabled&&GameState.roadGraphVersion===transitionGraphVersion;
    GameState.map.stop();
    // For local mode, stay in the same location - just reset rounds
    if (GameState.locationMode === 'local') {
        GameController.enterPhase(GamePhase.IDLE);
        GameState.continuousPlay.citiesCompleted++;
        GameState.currentRound = 1;
        GameState.totalScore = 0;
        GameState.roundScores = [];
        updateScoreDisplay();
        updateRoundDisplay();
        clearRoundLegend();
        clearVisualization();
        clearUserPath();
        RoundHistory.clear();

        // Reset comparison bars
        const userBar = document.getElementById('user-bar');
        const optimalBar = document.getElementById('optimal-bar');
        if (userBar) userBar.style.width = '0%';
        if (optimalBar) optimalBar.style.width = '0%';

        // Stay in same location, pick new endpoints
        if (!await prepareAndApplyEndpoints()) return;
        enableDrawing();
        GameController.enterPhase(GamePhase.PLAYING);
        return;
    }

    GameController.enterPhase(GamePhase.IDLE);

    // Show transition overlay
    const overlay = document.getElementById('city-transition');
    const cityName = document.getElementById('transition-city-name');
    const citiesCount = document.getElementById('transition-cities-count');
    if(cityName)cityName.textContent='Preparing next city…';
    if(citiesCount)citiesCount.textContent=GameState.continuousPlay.citiesCompleted;
    if(overlay)overlay.classList.remove('hidden');
    CityFacts.stopTicker();

    // Determine next city (atomically consume preload slot if present).
    // This prevents late preload responses from a consumed city from writing
    // back into shared state and blocking future preloads.
    // If a player finishes unusually quickly, reuse the bounded in-flight
    // request rather than starting a duplicate fetch for the same city.
    let usedPreloadedCity = GameState.continuousPlay.preloadedCity;
    let usedPreloadedData = GameState.continuousPlay.preloadedData;
    if(!usedPreloadedData){
        let timer;
        const reserve=await Promise.race([
            GameState.continuousPlay.preloadTask || getLobbyCityPreparation().take(GameState.locationMode==='global'?'global':'us'),
            new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('City preparation timed out')),12000);})
        ]).catch(error=>{if(!current())return null;throw error;}).finally(()=>clearTimeout(timer));
        if(!current()){if(overlay)overlay.classList.add('hidden');return;}
        if(!reserve)throw Error('Next city preparation failed; retry is available');
        usedPreloadedCity=reserve.city;usedPreloadedData=reserve.data;
        if(reserve.scene)PathfindrCity.prime(reserve.city,reserve.scene);
    }

    if(!usedPreloadedCity||!usedPreloadedData?.elements?.some(e=>e.type==='way'&&e.nodes?.length>1))throw Error('Next city roads unavailable');

    let nextCity = usedPreloadedCity;
    if (usedPreloadedCity) {
        GameState.continuousPlay.preloadedCity = null;
        GameState.continuousPlay.preloadedData = null;
        GameState.continuousPlay.preloadRequestId += 1; // Invalidate in-flight preload callbacks
    } else {
        nextCity = getRandomCity(GameState.locationMode);
    }

    if (cityName) cityName.textContent = nextCity.name;
    if (citiesCount) citiesCount.textContent = GameState.continuousPlay.citiesCompleted;
    if (overlay) overlay.classList.remove('hidden');

    // Show a fact about the next city in the transition
    CityFacts.stopTicker();
    CityFacts.showFactInTransition(nextCity);

    // Wait before committing: an exit or failed preparation must preserve the completed city.
    await window.PathfindrDestinationGlobe?.travel(GameState.currentCity,nextCity);
    if(!current()){if(overlay)overlay.classList.add('hidden');return;}
    GameState.continuousPlay.cityScores.push({city:GameState.currentCity?.name||'Unknown',score:GameState.totalScore});
    GameState.continuousPlay.citiesCompleted++;

    // Reset game state for new city
    GameState.currentRound = 1;
    GameState.totalScore = 0;
    GameState.roundScores = [];
    updateScoreDisplay();
    updateRoundDisplay();
    clearRoundLegend();
    clearVisualization();
    clearUserPath();

    // Reset comparison bars
    const userBar = document.getElementById('user-bar');
    const optimalBar = document.getElementById('optimal-bar');
    if (userBar) userBar.style.width = '0%';
    if (optimalBar) optimalBar.style.width = '0%';

    // Clear persistent competitive history so the old city's routes don't sit on top of the new map.
    RoundHistory.clear();

    // Move map to new city
    GameState.currentCity = nextCity;
    await PathfindrRanked.start(nextCity);
    globalThis.window?.PathfindrPreparedCatalog?.frame(nextCity);
    GameState.map.stop();
    GameState.map.jumpTo({ center: [nextCity.lng, nextCity.lat], zoom: nextCity.zoom || 15,pitch:0,bearing:0 });
    if (!shouldUseLegacyMobileSync() && GameState.map?.resize) {
        GameState.map.resize();
    }
    scheduleMapPresentationRefresh();
    updateLocationDisplay(nextCity.name);

    // Update HUD with new city number
    updateContinuousHUD();

    // Use atomically captured preloaded data if available
    if (usedPreloadedData) {
        if (await processRoadData(usedPreloadedData) === false) return;

        await PathfindrRanked.begin(1);
        // Hide transition, start new round
        if (overlay) overlay.classList.add('hidden');
        scheduleMapPresentationRefresh();
        if (!await prepareAndApplyEndpoints()) return;
        enableDrawing();
        GameController.enterPhase(GamePhase.PLAYING);
    } else {
        // Fetch fresh
        if (overlay) overlay.classList.add('hidden');
        showLoading('Mapping new territory...', false, nextCity);
        await loadRoadNetworkForContinuous(nextCity);
        hideInstructions();await PathfindrRanked.begin(1);selectRandomEndpoints();enableDrawing();GameController.enterPhase(GamePhase.PLAYING);
    }
    if(GameController.phase===GamePhase.PLAYING){CityFacts.startTicker(nextCity);scheduleNextRoundEndpointPrecompute();preloadNextCity();}
}

async function loadRoadNetworkForContinuous(location) {
    if(window.PathfindrPreparedCatalog)return loadRoadNetwork(location);
    const servers = CONFIG.overpassServers;
    const server = servers[Math.floor(Math.random() * servers.length)];

    const bounds = GameState.map.getBounds();
    const query = buildRoadNetworkQuery({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
    });

    try {
        const response = await fetch(server, {
            method: 'POST',
            body: `data=${encodeURIComponent(query)}`,
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        const data = await response.json();

        if (data.elements && data.elements.length > 0) {
            if (await processRoadData(data) === false) return;
            hideLoading();
            if (!shouldUseLegacyMobileSync() && GameState.map?.resize) {
                GameState.map.resize();
            }
            scheduleMapPresentationRefresh();
            if (!await prepareAndApplyEndpoints()) return;
            enableDrawing();
            GameController.enterPhase(GamePhase.PLAYING);
        } else {
            throw new Error('No road data');
        }
    } catch (error) {
        console.error('Continuous load failed:', error);
        hideLoading();
        // Fall back to mode selector on failure
        showModeSelector();
    }
}

function enableContinuousPlay() {
    GameState.continuousPlay.enabled = true;
    GameState.continuousPlay.citiesCompleted = 0;
    GameState.continuousPlay.cityScores = [];
    GameState.continuousPlay.preloadedCity = null;
    GameState.continuousPlay.preloadedData = null;
    GameState.continuousPlay.preloadTask = null;
    GameState.continuousPlay.preloadRequestId += 1;

    // Update HUD to show continuous mode
    updateContinuousHUD();
}

function disableContinuousPlay() {
    GameState.cityTransitionId=(GameState.cityTransitionId||0)+1;
    document.getElementById('city-transition')?.classList.add('hidden');
    GameState.continuousPlay.enabled = false;
    GameState.continuousPlay.preloadedCity = null;
    GameState.continuousPlay.preloadedData = null;
    GameState.continuousPlay.preloadTask = null;
    GameState.continuousPlay.preloadRequestId += 1;
}

function updateContinuousHUD() {
    // City indicator removed - users see city count in the round recap
}

function removeContinuousHUD() {
    const cityIndicator = document.getElementById('city-indicator');
    if (cityIndicator) {
        cityIndicator.remove();
    }
}

// =============================================================================
// LOCATION SELECTOR
// =============================================================================

function initLocationSelector() {
    // Add click handlers for location options
    document.querySelectorAll('.location-option').forEach(btn => {
        btn.addEventListener('click', () => {
            const mode = btn.dataset.mode;
            selectLocationMode(mode);
        });
    });
}

function showLocationSelector() {
    // Hide loading overlay first
    document.getElementById('loading-overlay').classList.add('hidden');
    document.getElementById('location-selector').classList.remove('hidden');
}

function hideLocationSelector() {
    document.getElementById('location-selector').classList.add('hidden');
}

function selectLocationMode(mode) {
    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.select(mode);
    const selectionVersion=++lobbySelectionVersion;
    GameState.roadLoadRequestId=(GameState.roadLoadRequestId||0)+1;
    GameState.locationMode = mode;
    hideLocationSelector();
    if(mode==='miami'){
        const pack=window.PathfindrCityPacks.miami;
        GameState.continuousPlay.enabled=false;
        GameState.map.setMaxBounds([[pack.bounds[0],pack.bounds[1]],[pack.bounds[2],pack.bounds[3]]]);
        startGameWithLocation({...pack.location});return;
    }
    GameState.map.setMaxBounds(null);
    if (mode === 'washington') {
        GameState.locationMode = 'us';
        startGameWithLocation({lat:38.8895,lng:-77.0353,name:'Washington, DC',zoom:15});
        return;
    }

    // Analytics: Track location mode selection
    if (typeof PathfindrAnalytics !== 'undefined') {
        PathfindrAnalytics.trackLocationSelected(mode, null);  // City name tracked later
    }

    // Show loading overlay (no map animation yet - we don't have the city)
    document.getElementById('loading-overlay').classList.remove('hidden');
    document.getElementById('loading-text').textContent = 'Finding your destination...';
    document.getElementById('loading-city').textContent = '';

    if (mode === 'local') {
        // Use browser geolocation
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const location = {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                        zoom: 15,
                        name: 'Your Location'
                    };
                    // Try to get city name via reverse geocoding
                    reverseGeocode(location.lat, location.lng).then(name => {
                        location.name = name || 'Your Location';
                        startGameWithLocation(location);
                    });
                },
                (error) => {
                    console.warn('Geolocation failed:', error);
                    // Fall back to random US city
                    const fallback = getRandomCity('us');
                    startGameWithLocation(fallback);
                },
                { timeout: 10000, enableHighAccuracy: false }
            );
        } else {
            // Geolocation not supported, fall back
            const fallback = getRandomCity('us');
            startGameWithLocation(fallback);
        }
    } else if (mode === 'us' || mode === 'global') {
        getLobbyCityPreparation().take(mode).then(({city,data,scene})=>{
            if(selectionVersion!==lobbySelectionVersion||GameState.locationMode!==mode)return;
            if(scene)PathfindrCity.prime(city,scene);
            startGameWithLocation(city||getRandomCity(mode),data);
        });
    }
}

function getRandomCity(mode) {
    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.pick(mode);
    const cities = mode === 'us' ? CONFIG.usCities : CONFIG.globalCities;
    const city = cities[Math.floor(Math.random() * cities.length)];
    return maybePickDistrict(city);
}

/**
 * Async version of getRandomCity that optionally uses the Supabase cities database
 * Falls back to hardcoded lists if DB is disabled or fails
 */
async function getRandomCityAsync(mode) {
    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.resolve(PathfindrPreparedCatalog.pick(mode));
    // Try database if enabled
    if (CityDB.enabled) {
        try {
            let city = null;

            if (mode === 'us') {
                city = await CityDB.getRandomUSCity();
            } else if (mode === 'global') {
                city = await CityDB.getRandomWorldCity();
            }

            if (city) {
                console.log(`[CityDB] Got city from database: ${city.name}`);
                return city;
            }
        } catch (error) {
            console.warn('[CityDB] Database fetch failed, using fallback:', error);
        }
    }

    // Fallback to hardcoded lists
    return getRandomCity(mode);
}

/**
 * Pick the default district for a city (used for first-time visits)
 */
function pickDefaultDistrict(city) {
    if (!city.districts || city.districts.length === 0) {
        return city;
    }

    // Find the default district, or use the first one
    const defaultDistrict = city.districts.find(d => d.isDefault) || city.districts[0];

    return {
        lat: defaultDistrict.lat,
        lng: defaultDistrict.lng,
        zoom: defaultDistrict.zoom || city.zoom,
        name: `${defaultDistrict.name}, ${city.name.split(',')[0]}`,
        parentCity: city.name,
        wikiName: city.wikiName,
        isDistrict: true,
    };
}

/**
 * If a city has districts, randomly decide whether to use the main city
 * or one of its districts (50% chance of using a district)
 */
function maybePickDistrict(city) {
    if (!city.districts || city.districts.length === 0) {
        return city;
    }

    // 50% chance to pick a district, 50% to use the main city center
    if (Math.random() < 0.5) {
        return city;  // Use main city
    }

    // Pick a random district
    const district = city.districts[Math.floor(Math.random() * city.districts.length)];

    // Return district with parent city info for display
    return {
        lat: district.lat,
        lng: district.lng,
        zoom: district.zoom || city.zoom,
        name: `${district.name}, ${city.name.split(',')[0]}`,  // e.g. "Shibuya, Tokyo"
        parentCity: city.name,
        wikiName: city.wikiName,
        isDistrict: true,
    };
}

/**
 * Get all districts for a city (for future district selector UI)
 */
function getCityDistricts(cityName) {
    const allCities = [...CONFIG.usCities, ...CONFIG.globalCities];
    const city = allCities.find(c => c.name === cityName);
    return city?.districts || [];
}

async function reverseGeocode(lat, lng) {
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
            { headers: { 'User-Agent': 'pathfindr-game' } }
        );
        const data = await response.json();
        if (data.address) {
            const city = data.address.city || data.address.town || data.address.village || data.address.municipality;
            const state = data.address.state;
            const countryCode = data.address.country_code?.toUpperCase();
            const countryName = data.address.country;

            // Build full location: City, State/Province, Country
            const parts = [];
            if (city) parts.push(city);
            if (state) parts.push(state);
            if (countryName) parts.push(countryName);

            if (parts.length > 0) {
                return parts.join(', ');
            }
        }
        return null;
    } catch (e) {
        console.warn('Reverse geocoding failed:', e);
        return null;
    }
}

const preparedLocationRoads=new WeakMap();
let lobbyCityPreparation=null,lobbyPreparationTimer=null,lobbySelectionVersion=0,lobbyPreparationIntentsBound=false;
function getLobbyCityPreparation(){
    if(window.PathfindrPreparedCatalog)return PathfindrPreparedCatalog.reserves;
    if(!lobbyCityPreparation)lobbyCityPreparation=PathfindrLobbyPreload.create({
        async restore(mode){const saved=await RoadNetworkCache.get(`lobby-reserve-v3:${mode}`);if(!saved?.scene||saved.city?.packId)return null;return {city:saved.city,data:{elements:saved.elements},scene:saved.scene};},
        save:(mode,reserve)=>RoadNetworkCache.set(`lobby-reserve-v3:${mode}`,{city:reserve.city,elements:reserve.data.elements,scene:reserve.scene}),
        city:getRandomCityAsync,
        details:location=>PathfindrCity.prepare(location),
        graph:data=>PathfindrRoadGraph.prepare(data),
        async roads(location){
            const pack=window.PathfindrCityPacks?.[location.packId];
            if(pack)return pack.roads;
            if(location.packId)throw Error('Prepared city package unavailable; live fallback is disabled.');
            const scale=Math.pow(2,15-(location.zoom||15));
            const bounds={south:location.lat-.015*scale,north:location.lat+.015*scale,west:location.lng-.02*scale,east:location.lng+.02*scale};
            const key=RoadNetworkCache.createKey(bounds),cached=await RoadNetworkCache.get(key);
            if(cached)return cached;
            const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
            try{
                const response=await fetch(CONFIG.overpassServers[0],{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:`data=${encodeURIComponent(buildRoadNetworkQuery(bounds))}`,signal:controller.signal});
                if(!response.ok)throw Error(`Road preparation failed (${response.status})`);
                const data=await response.json();if(data.remark||!data.elements?.some(e=>e.type==='way'&&e.nodes?.length>1))throw Error('Incomplete roads');
                RoadNetworkCache.set(key,data).catch(()=>{});return data;
            }finally{clearTimeout(timeout);}
        }
    });
    return lobbyCityPreparation;
}
function scheduleLobbyCityPreparation(){
    if(lobbyPreparationTimer||lobbyPreparationIntentsBound||StreamConfig.enabled)return;
    lobbyPreparationTimer=setTimeout(()=>{
        lobbyPreparationTimer=null;lobbyPreparationIntentsBound=true;
        for(const button of document.querySelectorAll('.location-option[data-mode="us"],.location-option[data-mode="global"]')){
            const warm=()=>{
                if(!document.hidden&&GameController.phase===GamePhase.MENU)getLobbyCityPreparation().warm(button.dataset.mode);
            };
            button.addEventListener('pointerenter',warm);
            button.addEventListener('focus',warm);
            button.addEventListener('pointerdown',warm,{passive:true});
        }
    },0);
}

function startGameWithLocation(location,preparedRoads=null) {
    globalThis.window?.PathfindrPreparedCatalog?.frame(location);
    lobbySelectionVersion++;
    CityFacts.stopTicker();
    GameState.currentCity = location;
    updateLocationDisplay(location.name);

    // Start the map transition animation with the target city
    // The transition handles the map view, zooming from global to street level
    showLoading('Discovering routes...', false, location);

    // Preload facts for this city (non-blocking)
    CityFacts.preload(location);

    if(preparedRoads){
        GameState.roadLoadRequestId=(GameState.roadLoadRequestId||0)+1;
        completeRoadNetworkLoad(preparedRoads,location,'lobby-preload');
    }else loadRoadNetwork(location);
}

function updateLocationDisplay(name) {
    const el = document.getElementById('current-location');
    if (el) { el.textContent = name; el.title = name; }
    updateSearchProBadge();
}

function updateSearchProBadge() {
    const locationDisplay = document.getElementById('location-display');
    if (!locationDisplay) return;

    // Remove existing badge if any
    const existingBadge = locationDisplay.querySelector('.search-pro-badge');
    if (existingBadge) existingBadge.remove();

    // Add PRO badge in competitive mode for non-premium users
    if (GameState.gameMode === 'competitive') {
        const isPremium = typeof PathfindrConfig !== 'undefined' && PathfindrConfig.isAdFree();
        if (!isPremium) {
            const badge = document.createElement('span');
            badge.className = 'search-pro-badge';
            badge.textContent = 'PRO';
            locationDisplay.appendChild(badge);
        }
    }
}

function showInstructions() {
    document.getElementById('instructions-overlay').classList.remove('hidden');
}

function hideInstructions() {
    document.getElementById('instructions-overlay').classList.add('hidden');
}

/**
 * Determine if an ad should show based on games completed and current round
 * Progressive ad frequency:
 * - Game 1: No ads (first experience is clean)
 * - Game 2: Rounds 1, 3
 * - Game 3: Rounds 1, 3, 5
 * - Game 4+: Every round
 */
function shouldShowRoundAd() {
    const gamesCompleted = GameState.gamesCompleted;
    const round = GameState.currentRound;

    // First game: no ads
    if (gamesCompleted === 0) return false;

    // Second game: rounds 1 and 3
    if (gamesCompleted === 1) return round === 1 || round === 3;

    // Third game: rounds 1, 3, and 5
    if (gamesCompleted === 2) return round === 1 || round === 3 || round === 5;

    // Fourth game and beyond: every round
    return true;
}

function showResults() {
    SoundEngine.slide();
    document.getElementById('results-panel').classList.add('visible');
    document.getElementById('results-panel').scrollTop = 0;
    requestPresentationSync();
    requestAnimationFrame(() => {
        if (GameController.phase === GamePhase.RESULTS) centerOnRoute();
    });
    CityFacts.stopTicker();

    // Reuse the city facts warmed during play; do not delay the results for a fetch.
    void CityFacts.showFactInResults(GameState.currentCity).catch(()=>{});

    // Show banner ad during round recaps (progressive frequency, delayed)
    if (PathfindrConfig.ads.showBannerBetweenRounds && typeof PathfindrAds !== 'undefined') {
        if (shouldShowRoundAd()) {
            setTimeout(() => {
                if (GameController.phase !== GamePhase.RESULTS) return;
                PathfindrAds.showBanner(PathfindrConfig.ads.bannerPosition || 'top');
                requestPresentationSync();
            }, 600);
        }
    }

    // Show inline interstitial above Next Round button (0.5s delay)
    if (PathfindrConfig.ads.showInlineBetweenRounds && typeof PathfindrAds !== 'undefined') {
        setTimeout(() => {
            if (GameController.phase !== GamePhase.RESULTS) return;
            PathfindrAds.showInlineInterstitial();
            requestPresentationSync();
        }, 500);
    }
}

function hideResults() {
    document.getElementById('results-panel').classList.remove('visible');
    requestPresentationSync();

    if (GameState.gameMode === 'competitive' && GameState.currentCity?.name && GameState.gameStarted) {
        CityFacts.startTicker(GameState.currentCity);
    }

    // Hide banner ad when leaving round recap
    if (typeof PathfindrAds !== 'undefined') {
        PathfindrAds.hideBanner();
        PathfindrAds.hideInlineInterstitial();
        requestPresentationSync();
    }
}

async function showGameOver() {
    // Increment games completed counter (persists to localStorage)
    GameState.gamesCompleted++;
    localStorage.setItem('pathfindr_games_completed', GameState.gamesCompleted.toString());

    // Heavy haptic for game over
    GameHaptics.gameOver();

    // Animate the final score count-up
    const finalScoreEl = document.getElementById('final-score');
    animateFinalScore(GameState.totalScore, finalScoreEl);

    const maxPossible = (window.PathfindrSharedGame?.roundCount() || CONFIG.totalRounds) * CONFIG.maxScore;
    const percentage = (GameState.totalScore / maxPossible) * 100;

    let message;
    if (percentage >= 90) message = "Pathfinding mastery achieved. Impressive.";
    else if (percentage >= 75) message = "Excellent navigation instincts.";
    else if (percentage >= 60) message = "Solid performance. Room to optimize.";
    else if (percentage >= 40) message = "Not bad. Keep calibrating.";
    else message = "The optimal path remains elusive.";

    document.getElementById('rank-message').textContent = message;

    // Generate round summary
    const summaryContainer = document.getElementById('rounds-summary');
    if (summaryContainer && GameState.roundScores) {
        summaryContainer.innerHTML = GameState.roundScores.map(r => `
            <div class="round-row">
                <span class="round-row-label">Round ${r.round}</span>
                <span class="round-row-efficiency">${r.efficiency.toFixed(0)}%</span>
                <span class="round-row-score">${r.score}</span>
            </div>
        `).join('');
    }

    document.getElementById('gameover-overlay').classList.remove('hidden');

    // Analytics: Track game completion
    if (typeof PathfindrAnalytics !== 'undefined') {
        const avgEfficiency = GameState.roundScores?.length > 0
            ? GameState.roundScores.reduce((sum, r) => sum + r.efficiency, 0) / GameState.roundScores.length
            : 0;
        PathfindrAnalytics.trackGameComplete(
            GameState.totalScore,
            avgEfficiency,
            GameState.currentCity?.name || 'Unknown',
            GameState.locationMode
        );
    }

    // Check achievements after full game
    if (typeof PathfindrAchievements !== 'undefined' && PathfindrAuth?.isLoggedIn()) {
        PathfindrAchievements.checkAchievements();
    }
}

async function animateFinalScore(targetScore, element) {
    let currentScore = 0;
    const increment = Math.max(1, Math.ceil(targetScore / 40));
    const delay = 30;

    while (currentScore < targetScore) {
        if (!valid()) return;
        currentScore = Math.min(currentScore + increment, targetScore);
        element.textContent = currentScore;
        SoundEngine.tick();
        await sleep(delay);
    }

    element.textContent = targetScore;
}

function hideGameOver() {
    document.getElementById('gameover-overlay').classList.add('hidden');
}

function updateScoreDisplay() {
    document.getElementById('current-score').textContent = GameState.totalScore;
    // Sync mobile stats
    const mobileScore = document.getElementById('mobile-score');
    if (mobileScore) mobileScore.textContent = GameState.totalScore;
}

function updateRoundDisplay() {
    const total=document.getElementById('stat-primary-total');if(total)total.textContent=window.PathfindrSharedGame?.roundCount()||CONFIG.totalRounds;
    const roundEl = document.getElementById('stat-primary-value');
    if (!roundEl) return;
    roundEl.textContent = GameState.currentRound;

    // Color the round number to match the round's theme color
    const theme = CONFIG.color.getTheme(GameState.currentRound);
    const roundColor = `rgb(${theme.base.r}, ${theme.base.g}, ${theme.base.b})`;
    roundEl.style.color = roundColor;
    // Add subtle text shadow for glow effect
    roundEl.style.textShadow = `0 0 8px ${roundColor}, 0 0 15px ${roundColor}50`;

    // Sync mobile stats
    const mobileRound = document.getElementById('mobile-round');
    const mobileCityNumber = document.getElementById('mobile-city-number');
    if (mobileRound) {
        mobileRound.textContent = GameState.currentRound;
        mobileRound.style.color = roundColor;
        mobileRound.style.textShadow = `0 0 8px ${roundColor}`;
    }
    if (mobileCityNumber) {
        mobileCityNumber.textContent = GameState.currentRound;
        mobileCityNumber.style.color = roundColor;
    }
    // Update mobile round dots
    updateMobileRoundDots();
}

function updateMobileRoundDots() {
    const mobileRoundLegend = document.getElementById('mobile-round-legend');
    if (!mobileRoundLegend) return;

    const dots = mobileRoundLegend.querySelectorAll('.mobile-round-dot');
    dots.forEach((dot, index) => {
        dot.classList.remove('completed', 'current');
        if (index < GameState.currentRound - 1) {
            dot.classList.add('completed');
        } else if (index === GameState.currentRound - 1) {
            dot.classList.add('current');
        }
    });
}

// Update the round legend showing completed rounds with colors and scores
function updateRoundLegend() {
    const legendEl = document.getElementById('hud-round-legend');
    const itemsEl = document.getElementById('legend-items');

    if (!legendEl || !itemsEl) return;

    // Only show legend if there are completed rounds
    if (!GameState.roundScores || GameState.roundScores.length === 0) {
        legendEl.classList.add('hidden');
        return;
    }

    // Show the legend
    legendEl.classList.remove('hidden');

    // Build legend items
    itemsEl.innerHTML = GameState.roundScores.map(r => {
        const theme = CONFIG.color.getTheme(r.round);
        const color = theme.base;
        const colorStr = `rgb(${color.r}, ${color.g}, ${color.b})`;

        return `
            <div class="legend-item" title="Round ${r.round}: ${r.efficiency.toFixed(0)}% efficiency">
                <span class="legend-round">R${r.round}</span>
                <span class="legend-dot solid" style="background: ${colorStr}; color: ${colorStr};"></span>
                <span class="legend-score">${r.score}</span>
            </div>
        `;
    }).join('');
}

// Clear the round legend (for new games)
function clearRoundLegend() {
    const legendEl = document.getElementById('hud-round-legend');
    const itemsEl = document.getElementById('legend-items');

    if (legendEl) legendEl.classList.add('hidden');
    if (itemsEl) itemsEl.innerHTML = '';
}

function updateMuteButton(muted) {
    const btn = document.getElementById('mute-btn');
    if (!btn) return;

    if (muted) {
        btn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 5L6 9H2v6h4l5 4V5z"/>
                <line x1="23" y1="9" x2="17" y2="15"/>
                <line x1="17" y1="9" x2="23" y2="15"/>
            </svg>
        `;
        btn.classList.add('muted');
        btn.title = 'Sound Off (M)';
    } else {
        btn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
        `;
        btn.classList.remove('muted');
        btn.title = 'Sound On (M)';
    }
}

function toggleMute() {
    SoundEngine.init();
    const muted = SoundEngine.toggleMute();
    updateMuteButton(muted);
}

// =============================================================================
// UTILITIES
// =============================================================================

function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg) {
    return deg * (Math.PI / 180);
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function isProjectedSegmentDrawable(from, to, width, height, padding = 100) {
    if (!isFinite(from.x) || !isFinite(from.y) || !isFinite(to.x) || !isFinite(to.y)) {
        return false;
    }

    if (from.x < -padding && to.x < -padding) return false;
    if (from.x > width + padding && to.x > width + padding) return false;
    if (from.y < -padding && to.y < -padding) return false;
    if (from.y > height + padding && to.y > height + padding) return false;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const maxSegmentLength = Math.max(width, height) * 3.5;
    return ((dx * dx) + (dy * dy)) <= (maxSegmentLength * maxSegmentLength);
}

// =============================================================================
// CUSTOM ROAD NETWORK RENDERING
// =============================================================================

function buildVirtualEdgesForRender(width, height) {
    if (!GameState.map || !GameState.virtualNodeIds || GameState.virtualNodeIds.size === 0) {
        return [];
    }

    if (!shouldRenderInteractivePathOverlay()) {
        return [];
    }

    const activeVirtualNodeIds = GameState.userPathNodes.filter((nodeId) => GameState.nodes.get(nodeId)?.virtual);
    if (activeVirtualNodeIds.length === 0) {
        return [];
    }

    const visibleEdges = [];
    const seen = new Set();
    const padding = 100;

    for (const nodeId of activeVirtualNodeIds) {
        const nodePos = GameState.nodes.get(nodeId);
        if (!nodePos) continue;

        const neighbors = GameState.edges.get(nodeId) || [];
        for (const edge of neighbors) {
            const neighborId = edge.neighbor;
            const neighborPos = GameState.nodes.get(neighborId);
            if (!neighborPos) continue;

            const keyA = String(nodeId);
            const keyB = String(neighborId);
            const edgeKey = keyA < keyB ? `${keyA}-${keyB}` : `${keyB}-${keyA}`;
            if (seen.has(edgeKey)) continue;
            seen.add(edgeKey);

            const from = GameState.map.project([nodePos.lng, nodePos.lat]);
            const to = GameState.map.project([neighborPos.lng, neighborPos.lat]);

            if (!isProjectedSegmentDrawable(from, to, width, height, padding)) continue;

            visibleEdges.push({ from, to });
        }
    }

    return visibleEdges;
}

function drawVirtualEdgesOverlay(ctx, width, height, intensity = 1) {
    intensity *= getAmbientRoadVisibility();
    if (!intensity) return;
    const visibleEdges = buildVirtualEdgesForRender(width, height);
    if (visibleEdges.length === 0) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 190, 120, ${0.18 * intensity})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255, 190, 120, ${0.55 * intensity})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();
}

/**
 * Draw the road network with cyberpunk CRT aesthetic.
 * Always visible as the base layer - the "canvas" for pathfinding.
 * Uses WebGL when available, falls back to Canvas 2D.
 */
function getAmbientRoadVisibility() {
    if (window.PathfindrCity?.state.enabled === false) return 1;
    const t = Math.max(0, Math.min(1, ((GameState.map?.getPitch?.() || 0) - 3) / 22));
    return 1 - t * t * (3 - 2 * t);
}

function drawRoadNetwork(ctx) {
    if (window.PathfindrRendererPolicy?.cinematic) return;
    if (!getAmbientRoadVisibility()) return;
    // Use WebGL if available
    if (GameState.useWebGL && WebGLRenderer.canUseWebGL) {
        WebGLRenderer.render(performance.now());
        ctx = ctx || GameState.vizCtx;
        if (ctx) {
            const width = GameState.vizCanvas.width;
            const height = GameState.vizCanvas.height;
            ctx.clearRect(0, 0, width, height);
            drawVirtualEdgesOverlay(ctx, width, height, 1);
        }
        return;
    }

    // Canvas 2D fallback
    ctx = ctx || GameState.vizCtx;
    const width = GameState.vizCanvas.width;
    const height = GameState.vizCanvas.height;

    if (GameState.edgeList.length === 0) return;

    // CRT flicker effect
    const time = performance.now() * 0.001;
    const flicker = 0.85 + Math.sin(time * 30) * 0.02 + Math.sin(time * 7) * 0.03 + (Math.random() - 0.5) * 0.05;
    const breathing = 0.95 + Math.sin(time * 0.5) * 0.05;
    const crtIntensity = flicker * breathing;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Build visible edges array first
    const visibleEdges = [];
    for (const edge of GameState.edgeList) {
        const from = GameState.map.project([edge.fromPos.lng, edge.fromPos.lat]);
        const to = GameState.map.project([edge.toPos.lng, edge.toPos.lat]);

        if (!isProjectedSegmentDrawable(from, to, width, height, 100)) continue;

        visibleEdges.push({ from, to });
    }

    // Use lighter composite for glow effect
    ctx.globalCompositeOperation = 'lighter';

    // Outer glow layer
    ctx.strokeStyle = `rgba(255, 140, 50, ${0.08 * crtIntensity})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    // Mid glow layer
    ctx.strokeStyle = `rgba(255, 140, 50, ${0.15 * crtIntensity})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';

    // Core line
    ctx.strokeStyle = `rgba(255, 140, 50, ${0.5 * crtIntensity})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    drawVirtualEdgesOverlay(ctx, width, height, crtIntensity);
}

/**
 * Draw road network with soft ambient glow during A* visualization.
 * Simple, performant, warm effect - BATCHED rendering for performance.
 */
function drawRoadNetworkScanning(ctx, time, pulsePhase) {
    ctx = ctx || GameState.vizCtx;
    const width = GameState.vizCanvas.width;
    const height = GameState.vizCanvas.height;

    if (GameState.edgeList.length === 0) return;

    // Soft breathing - very slow, gentle pulse
    const breathe = 0.9 + Math.sin(time * 0.7) * 0.1;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Build visible edges array (BATCHED - no per-edge calculations)
    const visibleEdges = [];
    for (const edge of GameState.edgeList) {
        const from = GameState.map.project([edge.fromPos.lng, edge.fromPos.lat]);
        const to = GameState.map.project([edge.toPos.lng, edge.toPos.lat]);

        if (!isProjectedSegmentDrawable(from, to, width, height, 100)) continue;

        visibleEdges.push({ from, to });
    }

    // Soft outer glow - SINGLE batched draw call
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 140, 50, ${0.08 * breathe})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    // Core lines - SINGLE batched draw call
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255, 140, 50, ${0.35 * breathe})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const edge of visibleEdges) {
        ctx.moveTo(edge.from.x, edge.from.y);
        ctx.lineTo(edge.to.x, edge.to.y);
    }
    ctx.stroke();

    drawVirtualEdgesOverlay(ctx, width, height, breathe);
}

/**
 * Clear the road network canvas.
 */
function clearRoadNetwork() {
    const ctx = GameState.vizCtx;
    ctx.clearRect(0, 0, GameState.vizCanvas.width, GameState.vizCanvas.height);
}

/**
 * Toggle between custom road view and standard map view.
 */
function toggleMapView() {
    GameState.showCustomRoads = !GameState.showCustomRoads;

    const btn = document.getElementById('toggle-view-btn');
    const text = document.getElementById('view-mode-text');
    const mapContainer = document.getElementById('map-container');

    if (GameState.showCustomRoads) {
        mapContainer.classList.add('custom-roads-mode');
        drawRoadNetwork();
        if (text) text.textContent = 'Map View';
        if (btn) btn.classList.add('active');
    } else {
        mapContainer.classList.remove('custom-roads-mode');
        clearRoadNetwork();
        if (text) text.textContent = 'Road View';
        if (btn) btn.classList.remove('active');
    }

}

// =============================================================================
// DEBUG SYSTEM
// =============================================================================

function analyzeGraphConnectivity() {
    const visited = new Set();
    const components = [];

    for (const nodeId of GameState.nodes.keys()) {
        if (visited.has(nodeId)) continue;

        // BFS to find all nodes in this component
        const component = [];
        const queue = [nodeId];
        visited.add(nodeId);
        let head = 0;
        while (head < queue.length) {
            const current = queue[head++];
            component.push(current);

            const neighbors = GameState.edges.get(current) || [];
            for (const { neighbor } of neighbors) {
                if (!visited.has(neighbor)) {
                    visited.add(neighbor);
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

function toggleDebugMode() {
    GameState.debug.enabled = !GameState.debug.enabled;

    if (GameState.debug.enabled) {
        createDebugPanel();
        updateDebugPanel();
    } else {
        removeDebugPanel();
        clearDebugOverlay();
    }
}

function createDebugPanel() {
    // Remove existing panel if any
    removeDebugPanel();

    const panel = document.createElement('div');
    panel.id = 'debug-panel';
    panel.style.cssText = `
        position: fixed;
        top: 60px;
        left: 10px;
        width: 280px;
        background: rgba(0, 0, 0, 0.9);
        border: 1px solid #00f0ff;
        border-radius: 8px;
        padding: 15px;
        font-family: 'Courier New', monospace;
        font-size: 12px;
        color: #00f0ff;
        z-index: 10000;
        max-height: 80vh;
        overflow-y: auto;
    `;

    panel.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px solid #00f0ff; padding-bottom: 8px;">
            <strong style="color: #fff;">DEBUG MODE</strong>
            <span style="color: #666; font-size: 10px;">Press D to close</span>
        </div>
        <div id="debug-content">Loading...</div>
        <div style="margin-top: 15px; border-top: 1px solid #333; padding-top: 10px;">
            <button id="debug-show-graph" style="
                background: #1a1a2e;
                border: 1px solid #00f0ff;
                color: #00f0ff;
                padding: 8px 12px;
                cursor: pointer;
                font-family: inherit;
                font-size: 11px;
                border-radius: 4px;
                margin-right: 5px;
            ">Toggle Graph Overlay</button>
            <button id="debug-test-astar" style="
                background: #1a1a2e;
                border: 1px solid #ff6b35;
                color: #ff6b35;
                padding: 8px 12px;
                cursor: pointer;
                font-family: inherit;
                font-size: 11px;
                border-radius: 4px;
            ">Test A* Path</button>
        </div>
    `;

    document.body.appendChild(panel);

    // Add event listeners
    document.getElementById('debug-show-graph').addEventListener('click', toggleGraphOverlay);
    document.getElementById('debug-test-astar').addEventListener('click', testAStarPath);
}

function removeDebugPanel() {
    const panel = document.getElementById('debug-panel');
    if (panel) panel.remove();
}

function updateDebugPanel() {
    const content = document.getElementById('debug-content');
    if (!content) return;

    const debug = GameState.debug;
    const totalNodes = GameState.nodes.size;
    const totalEdges = GameState.edgeList.length;

    // Check if start/end are in the same component
    let startEndConnected = 'N/A';
    if (GameState.startNode && GameState.endNode && debug.largestComponentNodes) {
        const startInLargest = debug.largestComponentNodes.has(GameState.startNode);
        const endInLargest = debug.largestComponentNodes.has(GameState.endNode);
        if (startInLargest && endInLargest) {
            startEndConnected = '<span style="color: #39ff14;">YES (same component)</span>';
        } else {
            startEndConnected = '<span style="color: #ff2a6d;">NO (different components!)</span>';
        }
    }

    content.innerHTML = `
        <div style="margin-bottom: 12px;">
            <div style="color: #888; font-size: 10px; margin-bottom: 4px;">GRAPH STATS</div>
            <div>Nodes: <strong>${totalNodes.toLocaleString()}</strong></div>
            <div>Edges: <strong>${totalEdges.toLocaleString()}</strong></div>
            <div>Components: <strong style="color: ${debug.graphComponents > 1 ? '#ff6b35' : '#39ff14'}">${debug.graphComponents}</strong></div>
            <div>Largest: <strong>${debug.largestComponent.toLocaleString()}</strong> nodes (${((debug.largestComponent / totalNodes) * 100).toFixed(1)}%)</div>
        </div>

        <div style="margin-bottom: 12px;">
            <div style="color: #888; font-size: 10px; margin-bottom: 4px;">CURRENT ROUND</div>
            <div>Start Node: <strong>${GameState.startNode || 'None'}</strong></div>
            <div>End Node: <strong>${GameState.endNode || 'None'}</strong></div>
            <div>Connected: ${startEndConnected}</div>
        </div>

        <div style="margin-bottom: 12px;">
            <div style="color: #888; font-size: 10px; margin-bottom: 4px;">LAST SNAP OPERATION</div>
            <div>Successes: <strong style="color: #39ff14;">${debug.snapSuccesses}</strong></div>
            <div>Failures: <strong style="color: ${debug.snapFailures > 0 ? '#ff2a6d' : '#39ff14'};">${debug.snapFailures}</strong></div>
            ${debug.lastSnapDetails.length > 0 ? `
                <div style="color: #ff6b35; font-size: 10px; margin-top: 5px;">
                    Disconnected segments: ${debug.lastSnapDetails.length}
                </div>
            ` : ''}
        </div>

        <div>
            <div style="color: #888; font-size: 10px; margin-bottom: 4px;">DISTANCES</div>
            <div>User Path (snapped): <strong id="debug-user-dist">-</strong></div>
            <div>Optimal Path: <strong id="debug-optimal-dist">-</strong></div>
        </div>
    `;
}

function toggleGraphOverlay() {
    GameState.debug.showGraph = !GameState.debug.showGraph;

    const btn = document.getElementById('debug-show-graph');
    if (btn) {
        btn.style.background = GameState.debug.showGraph ? '#00f0ff' : '#1a1a2e';
        btn.style.color = GameState.debug.showGraph ? '#000' : '#00f0ff';
    }

    if (GameState.debug.showGraph) {
        drawGraphOverlay();
    } else {
        clearDebugOverlay();
    }
}

function drawGraphOverlay() {
    // Use the viz canvas for debug overlay
    const ctx = GameState.vizCtx;
    const width = GameState.vizCanvas.width;
    const height = GameState.vizCanvas.height;

    // Don't clear if visualization is active
    if (GameState.vizState.active) return;

    ctx.clearRect(0, 0, width, height);

    // Draw all edges
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
    ctx.lineWidth = 1;

    for (const edge of GameState.edgeList) {
        const fromScreen = GameState.map.project([edge.fromPos.lng, edge.fromPos.lat]);
        const toScreen = GameState.map.project([edge.toPos.lng, edge.toPos.lat]);

        // Check if edge is on screen
        if (fromScreen.x < -50 || fromScreen.x > width + 50 ||
            fromScreen.y < -50 || fromScreen.y > height + 50) continue;

        ctx.beginPath();
        ctx.moveTo(fromScreen.x, fromScreen.y);
        ctx.lineTo(toScreen.x, toScreen.y);
        ctx.stroke();
    }

    // Draw nodes in largest component vs others
    const largestNodes = GameState.debug.largestComponentNodes || new Set();

    for (const [nodeId, pos] of GameState.nodes) {
        const screen = GameState.map.project([pos.lng, pos.lat]);

        if (screen.x < -10 || screen.x > width + 10 ||
            screen.y < -10 || screen.y > height + 10) continue;

        const inLargest = largestNodes.has(nodeId);
        ctx.fillStyle = inLargest ? 'rgba(0, 240, 255, 0.5)' : 'rgba(255, 107, 53, 0.8)';

        ctx.beginPath();
        ctx.arc(screen.x, screen.y, inLargest ? 2 : 3, 0, Math.PI * 2);
        ctx.fill();
    }

    // Draw disconnected segment indicators if any
    if (GameState.debug.lastSnapDetails.length > 0) {
        ctx.strokeStyle = '#ff2a6d';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);

        for (const detail of GameState.debug.lastSnapDetails) {
            const fromPos = GameState.nodes.get(detail.from);
            const toPos = GameState.nodes.get(detail.to);
            if (!fromPos || !toPos) continue;

            const fromScreen = GameState.map.project([fromPos.lng, fromPos.lat]);
            const toScreen = GameState.map.project([toPos.lng, toPos.lat]);

            ctx.beginPath();
            ctx.moveTo(fromScreen.x, fromScreen.y);
            ctx.lineTo(toScreen.x, toScreen.y);
            ctx.stroke();
        }

        ctx.setLineDash([]);
    }
}

function clearDebugOverlay() {
    if (!GameState.vizState.active) {
        GameState.vizCtx.clearRect(0, 0, GameState.vizCanvas.width, GameState.vizCanvas.height);
    }
}

function testAStarPath() {
    if (!GameState.startNode || !GameState.endNode) {
        alert('No start/end nodes selected. Start a game first.');
        return;
    }

    // Run A* and show results
    const startTime = performance.now();
    const { path, explored } = runAStar(GameState.startNode, GameState.endNode);
    const endTime = performance.now();

    const distance = calculateNodePathDistance(path);

    let message = `A* Test Results:\n\n`;
    message += `Time: ${(endTime - startTime).toFixed(2)}ms\n`;
    message += `Nodes explored: ${explored.length}\n`;
    message += `Path length: ${path.length} nodes\n`;
    message += `Distance: ${distance.toFixed(3)} km\n\n`;

    if (path.length === 0) {
        message += `WARNING: No path found!\n`;
        message += `Start and end nodes may be in different graph components.`;
    } else {
        message += `Path found successfully.`;
    }

    alert(message);

    // Update debug distances
    const optimalDist = document.getElementById('debug-optimal-dist');
    if (optimalDist) {
        optimalDist.textContent = `${distance.toFixed(3)} km`;
    }
}

// Redraw graph overlay on map move if enabled
const originalOnMove = GameState.map ? GameState.map.on : null;
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        if (GameState.map) {
            GameState.map.on('move', () => {
                if (GameState.debug.enabled && GameState.debug.showGraph && !GameState.vizState.active) {
                    drawGraphOverlay();
                }
            });
            GameState.map.on('zoom', () => {
                if (GameState.debug.enabled && GameState.debug.showGraph && !GameState.vizState.active) {
                    drawGraphOverlay();
                }
            });
        }
    }, 1000);
});

// =============================================================================
// MODE SWITCHING FROM PROFILE
// =============================================================================

/**
 * Exit current game and return to main menu
 */
function exitToMenu() {
    CityFacts.stopTicker();
    window.PathfindrSharedGame?.clear();
    // Stop any active modes
    if (GameState.gameMode === 'explorer') {
        stopExplorerMode();
        return; // stopExplorerMode already shows mode selector
    }
    if (GameState.gameMode === 'visualizer') {
        stopVisualizerMode();
        return; // stopVisualizerMode already shows mode selector
    }

    // For competitive mode, reset and show menu
    exitVisualizerFullscreen();
    hideResults();
    hideGameOver();
    clearVisualization();
    clearUserPath();
    AmbientViz.stop();
    RoundHistory.clear();

    // Reset game state
    GameState.currentRound = 1;
    GameState.totalScore = 0;
    GameState.roundScores = [];
    GameState.gameStarted = false;
    GameState.canDraw = false;
    clearRoundLegend();
    disableContinuousPlay();
    removeContinuousHUD();

    // Reset comparison bars
    const userBar = document.getElementById('user-bar');
    const optimalBar = document.getElementById('optimal-bar');
    if (userBar) userBar.style.width = '0%';
    if (optimalBar) optimalBar.style.width = '0%';

    // Keep phase-owned HUD/overlay visibility in sync with the lobby. Merely
    // showing its DOM lets the next gameplay frame cover it again.
    GameController.enterPhase(GamePhase.MENU);
    showModeSelector();
}

/**
 * Switch directly to explorer mode
 */
function switchToExplorerMode() {
    // Check premium access
    if (!checkPremiumAccess('explorer')) {
        showPremiumRequired('Explorer');
        return;
    }

    // Exit current mode if active
    if (GameState.gameMode === 'visualizer') {
        GameState.visualizerState.active = false;
        if (GameState.visualizerState.loopTimeout) {
            clearTimeout(GameState.visualizerState.loopTimeout);
        }
        const vizUI = document.getElementById('visualizer-ui');
        if (vizUI) vizUI.classList.add('hidden');
        VisualizerHistory.clear();
    }

    // Reset competitive state if needed
    hideResults();
    hideGameOver();
    clearVisualization();
    clearUserPath();
    RoundHistory.clear();
    disableContinuousPlay();
    removeContinuousHUD();

    // Start explorer mode
    GameState.gameMode = 'explorer';
    startExplorerMode();
}

/**
 * Switch directly to visualizer mode
 */
function switchToVisualizerMode() {
    // Check premium access
    if (!checkPremiumAccess('visualizer')) {
        showPremiumRequired('Visualizer');
        return;
    }

    // Exit explorer mode if active
    if (GameState.gameMode === 'explorer') {
        GameState.map.off('click', handleExplorerMapClick);
        resetExplorer();
        ExplorerHistory.clear();
        const badge = document.getElementById('explorer-badge');
        if (badge) badge.classList.add('hidden');
        hideExplorerContextMenu();
    }

    // Reset competitive state if needed
    hideResults();
    hideGameOver();
    clearVisualization();
    clearUserPath();
    RoundHistory.clear();
    disableContinuousPlay();
    removeContinuousHUD();

    // Start visualizer mode
    GameState.gameMode = 'visualizer';
    startVisualizerMode();
}
