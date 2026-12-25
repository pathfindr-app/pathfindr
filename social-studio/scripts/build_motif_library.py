#!/usr/bin/env python3
"""
Pathfindr Signature Upbeat Motif & Playful Music Library Builder
================================================================
Generates recurring, upbeat, cheeky, genre-matched 100% original music beds &
signature stinger motifs using Gemini Lyria API (plus crisp synthesized stingers)
saved permanently in `video-studio/audio-beds/motifs/` so EVERY Pathfindr video
builds instant recognizable sonic rapport (zero sleepy BBC drones!).
"""
import base64
import json
import math
import os
import urllib.request
import wave
from pathlib import Path
import numpy as np

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
MOTIF_DIR = REPO / "video-studio" / "audio-beds" / "motifs"
MOTIF_DIR.mkdir(parents=True, exist_ok=True)
SR = 48000


def get_key() -> str:
    env = Path(os.environ["LOCALAPPDATA"]) / "hermes/.env"
    for line in env.read_text(encoding="utf-8").splitlines():
        if line.strip().startswith("GEMINI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get("GEMINI_API_KEY", "")


def find_lyria_model(key: str) -> str | None:
    url = f"https://generativelanguage.googleapis.com/v1beta/models?key={key}&pageSize=200"
    res = json.loads(urllib.request.urlopen(url, timeout=20).read().decode())
    candidates = []
    for m in res.get("models", []):
        n = m.get("name", "")
        if "lyria" in n.lower():
            candidates.append((n, m.get("supportedGenerationMethods", [])))
    print("Lyria models found:", candidates)
    # Prefer lyria-4 or lyria-3-pro / lyria-3-clip with generateContent
    for pref in ("lyria-4", "lyria-3-pro", "lyria-3-clip", "lyria"):
        for n, meths in candidates:
            if pref in n.lower() and "generateContent" in meths:
                return n.replace("models/", "")
    return candidates[0][0].replace("models/", "") if candidates else None


def generate_lyria_track(key: str, model: str, prompt: str, out_mp3: Path) -> bool:
    if out_mp3.exists() and out_mp3.stat().st_size > 20_000:
        print("CACHED:", out_mp3.name)
        return True
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseModalities": ["AUDIO", "TEXT"]},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        resp = json.loads(urllib.request.urlopen(req, timeout=180).read().decode())
        for cand in resp.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    raw = base64.b64decode(inline["data"])
                    out_mp3.write_bytes(raw)
                    print(f"GENERATED {out_mp3.name} ({len(raw)} bytes, mime={inline.get('mimeType')})")
                    return True
        print(f"WARN no audio inlineData for {out_mp3.name}: {str(resp)[:260]}")
    except Exception as e:
        print(f"ERR generating {out_mp3.name}: {e}")
    return False


def write_wav(path: Path, arr: np.ndarray):
    clipped = np.clip(arr, -0.999, 0.999)
    pcm = np.round(clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def build_signature_stingers():
    """Crisp repeatable Pathfindr audio motifs (WAV 48k stereo) for comedic hits, reveals & transitions."""
    # 1. Punchline cheeky bass+rimshot sting (0.55s)
    m = int(0.55 * SR)
    t = np.arange(m) / SR
    sub = np.sin(2 * np.pi * np.cumsum(38 + 90 * np.exp(-t / 0.045)) / SR) * np.exp(-t / 0.14)
    snap = np.sin(2 * np.pi * 1680 * t) * np.exp(-t / 0.015) * 0.5
    chord = (np.sin(2 * np.pi * 523.25 * t) + 0.7 * np.sin(2 * np.pi * 659.25 * t) + 0.5 * np.sin(2 * np.pi * 783.99 * t)) * np.exp(-np.maximum(0, t - 0.06) / 0.12) * (t >= 0.06) * 0.28
    sig = (sub * 0.75 + snap + chord).astype(np.float32)
    sig /= (np.max(np.abs(sig)) + 1e-9)
    write_wav(MOTIF_DIR / "stinger_punchline_hit.wav", np.column_stack([sig, sig]))

    # 2. Signature Pathfindr Starlight Harp Reveal Motif (4-note ascending Lydian sparkle: C5-E5-G5-B5-D6, 1.35s)
    m = int(1.35 * SR)
    out = np.zeros((m, 2), dtype=np.float32)
    notes = [(0.00, 523.25, -0.35), (0.09, 659.25, -0.15), (0.18, 783.99, 0.05), (0.27, 987.77, 0.25), (0.37, 1174.66, 0.40)]
    for t0, f, pan in notes:
        i0 = int(t0 * SR)
        ln = m - i0
        tt = np.arange(ln) / SR
        env = (1.0 - np.exp(-tt / 0.004)) * np.exp(-tt / 0.32)
        tone = (0.65 * np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(2 * np.pi * f * 2.0 * tt) + 0.10 * np.sin(2 * np.pi * f * 3.0 * tt)) * env
        gl = math.sqrt(0.5 * (1.0 - pan))
        gr = math.sqrt(0.5 * (1.0 + pan))
        out[i0:, 0] += tone * gl
        out[i0:, 1] += tone * gr
    out /= (np.max(np.abs(out)) + 1e-9)
    write_wav(MOTIF_DIR / "stinger_starlight_reveal.wav", out * 0.9)

    # 3. Cheeky Vinyl Record-Drop / Whoosh Cut (0.42s) for funny interview smash-cuts!
    m = int(0.42 * SR)
    t = np.arange(m) / SR
    f_sweep = 480.0 * np.exp(-t / 0.09) + 42.0
    ph = 2 * np.pi * np.cumsum(f_sweep) / SR
    sig = (np.tanh(np.sin(ph) * 1.5) * np.exp(-t / 0.12)).astype(np.float32)
    sig /= (np.max(np.abs(sig)) + 1e-9)
    write_wav(MOTIF_DIR / "stinger_smash_drop.wav", np.column_stack([sig, sig]))
    print("Built 3 signature WAV stingers.")


TRACKS = [
    (
        "motif_01_cheeky_heist_groove.mp3",
        "Upbeat, cheeky, mischievous instrumental heist caper groove at 114 BPM: snappy pizzicato strings, warm bouncy upright funk bass, crisp brushed snare & finger snaps, playful Rhodes chords, zero vocals, clean crisp mix with punchy rhythmic energy for a fun pop-culture billionaire mystery reel.",
    ),
    (
        "motif_02_vice_city_synth_bounce.mp3",
        "Upbeat, stylish modern 80s Vice City twilight synthwave bounce at 118 BPM: punchy retro drum machine kick and snare, warm nostalgic analog bassline, sparkling sunset arpeggios, confident playful Miami drive vibe, strictly instrumental, zero vocals.",
    ),
    (
        "motif_03_playful_conspiracy_pluck.mp3",
        "Playful, witty, upbeat modern investigative pop instrumental at 112 BPM: crisp plucked marimba and muted guitar riff, tight sub-kick groove, quirky sparkling synth chimes, mischievous storytelling energy (not dark or sleepy), strictly instrumental, zero vocals.",
    ),
    (
        "motif_04_pop_culture_sparkle_bounce.mp3",
        "Upbeat, bubbly, stylish indie-pop / dream-pop instrumental groove at 122 BPM: bright crisp drums, warm melodic bass, shimmering bell synths and cosmic chimes, playful modern creator vibe, strictly instrumental, zero vocals.",
    ),
    (
        "motif_05_pathfindr_upbeat_outro.mp3",
        "Catchy, triumphant, feel-good 120 BPM instrumental cosmic pop bumper jingle: sparkly harp & glockenspiel ascending motif over crisp upbeat drums, warm brass stabs, resolving cleanly on an iconic uplifting stinger chord, strictly instrumental, zero vocals.",
    ),
]


def main():
    build_signature_stingers()
    key = get_key()
    model = find_lyria_model(key)
    if not model:
        print("No Lyria model found.")
        return
    print("Using Lyria model:", model)
    manifest = {"model": model, "tracks": [], "stingers": [
        str(MOTIF_DIR / "stinger_punchline_hit.wav"),
        str(MOTIF_DIR / "stinger_starlight_reveal.wav"),
        str(MOTIF_DIR / "stinger_smash_drop.wav"),
    ]}
    for fn, pr in TRACKS:
        out = MOTIF_DIR / fn
        ok = generate_lyria_track(key, model, pr, out)
        manifest["tracks"].append({"name": fn, "path": str(out), "ok": ok, "prompt": pr})
    (MOTIF_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("Motif library ready:", MOTIF_DIR)


if __name__ == "__main__":
    main()
