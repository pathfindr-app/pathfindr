const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const GAME_JS = fs.readFileSync(path.join(ROOT, 'game.js'), 'utf8');
const HEAVENS_APP_JS = fs.readFileSync(path.join(ROOT, 'heavens', 'src', 'app.js'), 'utf8');
const HEAVENS_ONBOARDING_JS = fs.readFileSync(path.join(ROOT, 'heavens', 'src', 'ui', 'onboarding-tour.js'), 'utf8');

function extractGameSoundEngineHarness({ nativePlatform = false, deferPlay = false } = {}) {
    const startIdx = GAME_JS.indexOf('const SoundEngine = {');
    const endIdx = GAME_JS.indexOf('// =============================================================================\n// HAPTICS ENGINE');
    assert.ok(startIdx >= 0 && endIdx > startIdx, 'Could not locate SoundEngine + lifecycle block in game.js');

    const snippet = GAME_JS.slice(startIdx, endIdx) + '\n;globalThis.__SoundEngine = SoundEngine;';

    const docListeners = new Map();
    const winListeners = new Map();
    const capListeners = new Map();
    const audioInstances = [];
    const ctxCalls = { suspend: 0, resume: 0 };
    const pendingPlayResolvers = [];

    const addTo = (map, type, fn) => {
        if (!map.has(type)) map.set(type, []);
        map.get(type).push(fn);
    };
    const emit = (map, type, arg) => {
        for (const fn of map.get(type) || []) fn(arg);
    };

    const doc = {
        hidden: false,
        visibilityState: 'visible',
        _focused: true,
        hasFocus() { return this._focused; },
        addEventListener(type, fn) { addTo(docListeners, type, fn); },
    };

    const storage = new Map();
    const localStorage = {
        getItem(k) { return storage.has(k) ? storage.get(k) : null; },
        setItem(k, v) { storage.set(k, String(v)); },
    };

    class FakeAudioContext {
        constructor() {
            this.state = 'running';
            this.currentTime = 0;
            this.destination = {};
        }
        createGain() {
            return {
                gain: { value: 1, setTargetAtTime() {} },
                connect() {},
            };
        }
        suspend() {
            ctxCalls.suspend++;
            this.state = 'suspended';
            return Promise.resolve();
        }
        resume() {
            ctxCalls.resume++;
            this.state = 'running';
            return Promise.resolve();
        }
    }

    class FakeAudio {
        constructor() {
            this.paused = true;
            this.volume = 1;
            this.currentTime = 0;
            this.preload = '';
            this.loop = false;
            this._src = '';
            this.playCalls = 0;
            this.pauseCalls = 0;
            this._listeners = new Map();
            audioInstances.push(this);
        }
        get src() { return this._src; }
        set src(v) { this._src = v; }
        getAttribute(name) { return name === 'src' ? (this._src || null) : null; }
        removeAttribute(name) { if (name === 'src') this._src = ''; }
        load() {}
        addEventListener(type, fn) { addTo(this._listeners, type, fn); }
        play() {
            this.playCalls++;
            if (deferPlay) {
                return new Promise((resolve) => {
                    pendingPlayResolvers.push(() => {
                        this.paused = false;
                        resolve();
                    });
                });
            }
            this.paused = false;
            return Promise.resolve();
        }
        pause() {
            this.pauseCalls++;
            this.paused = true;
        }
    }

    const win = {
        AudioContext: FakeAudioContext,
        addEventListener(type, fn) { addTo(winListeners, type, fn); },
    };

    if (nativePlatform) {
        win.Capacitor = {
            isNativePlatform: () => true,
            Plugins: {
                App: {
                    addListener(type, fn) { addTo(capListeners, type, fn); },
                },
            },
        };
    }

    const sandbox = {
        window: win,
        document: doc,
        localStorage,
        Audio: FakeAudio,
        MUSIC_TRACKS: [{ title: 'Cloud Veil', src: 'music/Cloud Veil.mp3' }],
        SOUNDTRACK_VOLUME: 0.45,
        PathfindrAudio: { attach() {} },
        performance: { now: () => 0 },
        console,
        setTimeout,
        clearTimeout,
        Promise,
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(snippet, sandbox);

    return {
        SoundEngine: sandbox.__SoundEngine,
        doc,
        win,
        ctxCalls,
        audioInstances,
        pendingPlayResolvers,
        emitDoc: (type, arg) => emit(docListeners, type, arg),
        emitWin: (type, arg) => emit(winListeners, type, arg),
        emitCap: (type, arg) => emit(capListeners, type, arg),
    };
}

test('Pathfindr game music turns off immediately on desktop app switch (window blur) even when tab is visible', async () => {
    const h = extractGameSoundEngineHarness();
    h.SoundEngine.playSoundtrack();
    await Promise.resolve();
    const audio = h.audioInstances[0];
    assert.ok(audio, 'musicPlayer should be created');
    assert.equal(audio.paused, false, 'music should start playing');

    // User switches to another desktop app while browser window stays visible behind it
    h.doc._focused = false;
    h.emitWin('blur');
    assert.equal(audio.paused, true, 'music must turn off immediately on window blur');
    assert.equal(h.SoundEngine.isPageBackgrounded(), true);

    // Tab visibility firing while still unfocused must NOT resume music
    h.doc.hidden = false;
    h.doc.visibilityState = 'visible';
    h.emitDoc('visibilitychange');
    await Promise.resolve();
    assert.equal(audio.paused, true, 'music must stay off while browser window is unfocused');

    // User focuses the browser window again
    h.doc._focused = true;
    h.emitWin('focus');
    await Promise.resolve();
    assert.equal(audio.paused, false, 'music resumes cleanly once user returns to focused browser');
});

test('Pathfindr game handles sequential blur + visibilitychange + pagehide without losing resume state', async () => {
    const h = extractGameSoundEngineHarness();
    h.SoundEngine.playSoundtrack();
    await Promise.resolve();
    const audio = h.audioInstances[0];
    assert.equal(audio.paused, false);

    // Mobile/desktop browser fires blur -> visibilitychange(hidden) -> pagehide in rapid succession
    h.doc._focused = false;
    h.emitWin('blur');
    h.doc.hidden = true;
    h.doc.visibilityState = 'hidden';
    h.emitDoc('visibilitychange');
    h.emitWin('pagehide');

    assert.equal(audio.paused, true);
    assert.equal(h.SoundEngine.musicWasPlayingBeforePause, true, 'repeated background events must preserve resume state');

    // Mobile Safari returns via visibilitychange + pageshow (even if focus does not fire)
    h.doc.hidden = false;
    h.doc.visibilityState = 'visible';
    h.doc._focused = true;
    h.emitWin('pageshow');
    h.emitDoc('visibilitychange');
    await Promise.resolve();
    assert.equal(audio.paused, false, 'music resumes when returning to visible focused mobile browser');
});

test('Pathfindr game kills async audio.play() that resolves after user already left the browser', async () => {
    const h = extractGameSoundEngineHarness({ deferPlay: true });
    h.SoundEngine.playSoundtrack();
    const audio = h.audioInstances[0];
    assert.equal(h.pendingPlayResolvers.length, 1);

    // User switches apps BEFORE the play() promise resolves
    h.doc._focused = false;
    h.emitWin('blur');

    // Now the browser resolves the earlier audio.play() promise
    h.pendingPlayResolvers.shift()();
    await new Promise((r) => setImmediate(r));

    assert.equal(audio.paused, true, 'stale play() resolution must immediately pause when user already left');
});

test('Pathfindr game handles Capacitor appStateChange and respects muted preference on return', async () => {
    const h = extractGameSoundEngineHarness({ nativePlatform: true });
    h.SoundEngine.playSoundtrack();
    await Promise.resolve();
    const audio = h.audioInstances[0];
    assert.equal(audio.paused, false);

    // Native app backgrounded
    h.emitCap('appStateChange', { isActive: false });
    assert.equal(audio.paused, true, 'music must stop when native app backgrounds');

    // Native app foregrounded
    h.emitCap('appStateChange', { isActive: true });
    await Promise.resolve();
    assert.equal(audio.paused, false, 'music resumes when native app foregrounds');

    // User mutes, backgrounds, then returns — must stay muted/off
    h.SoundEngine.toggleMute();
    assert.equal(audio.paused, true);
    h.emitWin('blur');
    h.emitWin('focus');
    await Promise.resolve();
    assert.equal(audio.paused, true, 'muted music must never turn back on when returning');
});

test('Heavens sound-engine suspends/resumes AudioContext and blocks SFX while document is hidden', async () => {
    const modUrl = pathToFileURL(path.join(ROOT, 'heavens', 'src', 'ui', 'sound-engine.js')).href;
    const { createSoundEngine } = await import(modUrl);

    let suspended = 0;
    let resumed = 0;
    const origWindow = global.window;
    const origDocument = global.document;

    class MockAudioCtx {
        constructor() {
            this.state = 'running';
            this.currentTime = 0;
            this.sampleRate = 44100;
            this.destination = {};
        }
        createBiquadFilter() {
            return {
                type: 'lowpass',
                frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                Q: { setValueAtTime() {} },
                connect() {},
                disconnect() {},
            };
        }
        createGain() {
            return {
                gain: { value: 0.18, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
                connect() {},
                disconnect() {},
            };
        }
        createBuffer() {
            return { duration: 0.45, getChannelData: () => new Float32Array(16) };
        }
        createBufferSource() {
            return { buffer: null, loop: false, connect() {}, disconnect() {}, start() {}, onended: null };
        }
        createOscillator() {
            return {
                type: 'sine',
                frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                detune: { setValueAtTime() {} },
                connect() {},
                disconnect() {},
                start() {},
                stop() {},
                onended: null,
            };
        }
        suspend() { suspended++; this.state = 'suspended'; return Promise.resolve(); }
        resume() { resumed++; this.state = 'running'; return Promise.resolve(); }
    }

    try {
        global.window = { AudioContext: MockAudioCtx };
        global.document = { hidden: false, visibilityState: 'visible' };

        const engine = createSoundEngine({ storageKey: null, throttleMs: 0 });
        assert.equal(engine.unlock(), true);
        assert.equal(engine.play('tapSoft'), true);

        global.document.hidden = true;
        global.document.visibilityState = 'hidden';
        assert.equal(engine.suspend(), true);
        assert.equal(suspended, 1);
        assert.equal(engine.play('tapSoft'), false, 'SFX must not play while tab is hidden');
        assert.equal(engine.resume(), false, 'AudioContext must not resume while tab is hidden');

        global.document.hidden = false;
        global.document.visibilityState = 'visible';
        assert.equal(engine.resume(), true);
        assert.equal(resumed, 1);
    } finally {
        global.window = origWindow;
        global.document = origDocument;
    }
});

test('Heavens app.js and onboarding-tour.js wire complete background/app-switch music shutdown', () => {
    assert.match(HEAVENS_APP_JS, /function isBrowserAudioInactive\(\)/);
    assert.match(HEAVENS_APP_JS, /function pauseAllHeavensAudioForBackground\(\)/);
    assert.match(HEAVENS_APP_JS, /function resumeHeavensAudioAfterForeground\(\)/);
    assert.match(HEAVENS_APP_JS, /document\.addEventListener\("visibilitychange"/);
    assert.match(HEAVENS_APP_JS, /document\.addEventListener\("freeze"/);
    assert.match(HEAVENS_APP_JS, /window\.addEventListener\("blur"/);
    assert.match(HEAVENS_APP_JS, /window\.addEventListener\("focus"/);
    assert.match(HEAVENS_APP_JS, /window\.addEventListener\("pagehide"/);
    assert.match(HEAVENS_APP_JS, /window\.addEventListener\("beforeunload"/);
    assert.match(HEAVENS_APP_JS, /Plugins\.App\.addListener\("appStateChange"/);
    assert.match(HEAVENS_APP_JS, /if \(!isGuidedTourOpen \|\| !guidedState\.musicEnabled \|\| isBrowserAudioInactive\(\)\) return;/);
    assert.match(HEAVENS_APP_JS, /!isGuidedTourOpen \|\| !guidedState\.musicEnabled \|\| isBrowserAudioInactive\(\)[\s\S]*?stopGuidedMusic\(\)/);
    assert.match(HEAVENS_APP_JS, /onboardingController\?\.pauseAudio\?\.\(\)/);
    assert.match(HEAVENS_APP_JS, /soundEngine\.suspend\?\.\(\)/);

    assert.match(HEAVENS_ONBOARDING_JS, /function pauseTourAudio\(\)/);
    assert.match(HEAVENS_ONBOARDING_JS, /pauseAudio:\s*pauseTourAudio/);
});
