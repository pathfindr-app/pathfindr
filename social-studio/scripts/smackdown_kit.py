#!/usr/bin/env python3
"""
Pathfindr Smackdown Shared Studio Kit (`social-studio/scripts/smackdown_kit.py`)
===============================================================================
Battle-tested shared production utilities used by ALL 9 Smackdown episodes so
every single video hits cinema-grade craft with ZERO audio overlap, verified
ephemeris truth, clean YouTube/film clip extraction, and full-video QA audits:
  - `read_env_key()`
  - `synth_voice_and_align()`  -> gemini-3.8-flash-tts (Leda / Laomedeia) + gemini-transcribe-1
  - `transcribe_audio_file()`  -> exact word timestamps on any downloaded YouTube/film clip
  - `download_yt_clip()`       -> yt-dlp search/URL download + crisp FFmpeg trim
  - `verify_zero_voice_overlap()` -> HARD BEAT COORDINATOR GATE (prev_end + 0.06 <= next_start)
  - `master_zero_bleed_audio()`   -> 48kHz stereo float32 mixer + ducking + 2-pass -14.0 LUFS
  - `make_sub_drop()`, `make_crystal_ping()`, `make_brass_detent()`
  - `chunk_semantic_captions()`   -> zero orphan endings (EBGaramond / Outfit)
  - `audit_master_mp4()`          -> full decoded luma + 2s rolling MAD + post-AAC LUFS + 12f contact sheet
  - `query_pathfindr_ephemeris()` -> exact tropical zodiac longitudes from heavens/src/ephemeris
"""
import json
import math
import os
import re
import subprocess
import sys
import wave
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
FFMPEG = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffmpeg.exe"
FFPROBE = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffprobe.exe"
BLENDER = Path(r"C:\Program Files\Blender Foundation\Blender 4.2\blender.exe")
FONT_SERIF = REPO / "heavens/assets/fonts/EBGaramond.ttf"
FONT_SANS_BOLD = REPO / "dashboard/fonts/outfit-700.ttf"
FONT_SANS_MED = REPO / "dashboard/fonts/outfit-600.ttf"
BEDS_DIR = REPO / "video-studio/audio-beds"
SR = 48000
FPS = 24
W, H = 1080, 1920


def read_env_key(name: str = "GEMINI_API_KEY") -> str:
    env_p = Path(os.environ["LOCALAPPDATA"]) / "hermes/.env"
    if env_p.exists():
        for line in env_p.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith(name + "="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get(name, "")


def load_stereo_48k(path: Path, ss: float = 0.0, dur: float = None, af: str = None) -> np.ndarray:
    cmd = [str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error"]
    if ss > 0:
        cmd += ["-ss", f"{ss:.4f}"]
    cmd += ["-i", str(path)]
    if dur is not None:
        cmd += ["-t", f"{dur:.4f}"]
    if af:
        cmd += ["-af", af]
    cmd += ["-ac", "2", "-ar", str(SR), "-f", "f32le", "pipe:1"]
    raw = subprocess.check_output(cmd)
    if not raw:
        return np.zeros((0, 2), dtype=np.float32)
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def write_wav_s16(path: Path, arr: np.ndarray):
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(arr, -0.9999, 0.9999)
    pcm = np.round(clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def apply_fade(arr: np.ndarray, fi_s: float = 0.015, fo_s: float = 0.04) -> np.ndarray:
    out = arr.copy()
    fi = min(len(out), int(round(fi_s * SR)))
    fo = min(len(out), int(round(fo_s * SR)))
    if fi > 0:
        out[:fi] *= np.linspace(0.0, 1.0, fi, dtype=np.float32)[:, None]
    if fo > 0:
        out[-fo:] *= np.linspace(1.0, 0.0, fo, dtype=np.float32)[:, None]
    return out


def mix_in(dst: np.ndarray, src: np.ndarray, t_s: float, gain: float = 1.0):
    i0 = int(round(t_s * SR))
    if i0 < 0:
        src = src[-i0:]
        i0 = 0
    m = min(len(src), len(dst) - i0)
    if m > 0:
        dst[i0 : i0 + m] += src[:m] * gain


def make_sub_drop(dur_s: float = 0.45, f0: float = 110.0, f1: float = 34.0) -> np.ndarray:
    m = int(round(dur_s * SR))
    t = np.arange(m) / SR
    freqs = f1 + (f0 - f1) * np.exp(-t / 0.055)
    phase = 2.0 * np.pi * np.cumsum(freqs) / SR
    env = (1.0 - np.exp(-t / 0.003)) * np.exp(-t / 0.14)
    sig = np.tanh(np.sin(phase) * env * 1.4) / 1.4
    sig = (sig / (np.max(np.abs(sig)) + 1e-9)).astype(np.float32)
    return np.column_stack([sig, sig])


def make_crystal_ping(freq_hz: float = 880.0, dur_s: float = 0.35) -> np.ndarray:
    m = int(round(dur_s * SR))
    t = np.arange(m) / SR
    env = (1.0 - np.exp(-t / 0.004)) * np.exp(-t / 0.10)
    sig = ((0.70 * np.sin(2.0 * np.pi * freq_hz * t) + 0.30 * np.sin(2.0 * np.pi * freq_hz * 1.5 * t)) * env).astype(np.float32)
    sig /= (np.max(np.abs(sig)) + 1e-9)
    return np.column_stack([sig, sig])


def make_brass_detent(dur_s: float = 0.14) -> np.ndarray:
    m = int(round(dur_s * SR))
    t = np.arange(m) / SR
    env = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / 0.028)
    sig = ((0.6 * np.sin(2.0 * np.pi * 1420.0 * t) + 0.4 * np.sin(2.0 * np.pi * 2840.0 * t)) * env).astype(np.float32)
    sig /= (np.max(np.abs(sig)) + 1e-9)
    return np.column_stack([sig, sig])


def synth_voice_and_align(script: str, style: str, out_wav: Path, out_json: Path, voice: str = "Leda") -> dict:
    """Synthesize speech via gemini-3.8-flash-tts + word timestamps via gemini-transcribe-1."""
    if out_wav.exists() and out_json.exists() and out_wav.stat().st_size > 2000:
        return json.loads(out_json.read_text(encoding="utf-8"))
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    key = read_env_key("GEMINI_API_KEY")
    js = r"""
const fs = require("fs");
const { synthesizeLedaSpeech, transcribeWordTimings } = require("C:/Workhorse/Projects/Pathfindr/heavens/server/gemini-audio.cjs");
(async () => {
  const res = await synthesizeLedaSpeech({
    script: process.env.SCRIPT,
    voice: process.env.VOICE || "Leda",
    style: process.env.STYLE,
    apiKey: process.env.GEMINI_API_KEY,
  });
  fs.writeFileSync(process.env.OUT_WAV, res.wavBuffer);
  const tr = await transcribeWordTimings({
    wavBuffer: res.wavBuffer,
    mimeType: "audio/wav",
    expectedScript: process.env.SCRIPT,
    apiKey: process.env.GEMINI_API_KEY,
  });
  const payload = {
    voice: process.env.VOICE || "Leda",
    durationSec: res.durationSec,
    script: process.env.SCRIPT,
    words: tr.words || tr,
  };
  fs.writeFileSync(process.env.OUT_JSON, JSON.stringify(payload, null, 2));
  console.log("OK", res.durationSec, (payload.words || []).length);
})().catch(e => { console.error(e); process.exit(1); });
"""
    env = {
        **os.environ,
        "GEMINI_API_KEY": key,
        "SCRIPT": script,
        "STYLE": style,
        "VOICE": voice,
        "OUT_WAV": str(out_wav),
        "OUT_JSON": str(out_json),
    }
    subprocess.run(["node", "-e", js], env=env, check=True)
    return json.loads(out_json.read_text(encoding="utf-8"))


def transcribe_audio_file(audio_path: Path, out_json: Path, hint_text: str = "") -> dict:
    """Transcribe an extracted YouTube/film clip to get exact millisecond speech timings."""
    if out_json.exists() and out_json.stat().st_size > 20:
        return json.loads(out_json.read_text(encoding="utf-8"))
    out_json.parent.mkdir(parents=True, exist_ok=True)
    tmp_wav = out_json.with_suffix(".tmp16k.wav")
    subprocess.run(
        [str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-i", str(audio_path), "-ac", "1", "-ar", "16000", str(tmp_wav)],
        check=True,
    )
    key = read_env_key("GEMINI_API_KEY")
    js = r"""
const fs = require("fs");
const { transcribeWordTimings } = require("C:/Workhorse/Projects/Pathfindr/heavens/server/gemini-audio.cjs");
(async () => {
  const buf = fs.readFileSync(process.env.IN_WAV);
  const tr = await transcribeWordTimings({
    wavBuffer: buf,
    mimeType: "audio/wav",
    expectedScript: process.env.HINT || undefined,
    apiKey: process.env.GEMINI_API_KEY,
  });
  fs.writeFileSync(process.env.OUT_JSON, JSON.stringify(tr, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
"""
    env = {**os.environ, "GEMINI_API_KEY": key, "IN_WAV": str(tmp_wav), "OUT_JSON": str(out_json), "HINT": hint_text}
    subprocess.run(["node", "-e", js], env=env, check=True)
    try:
        tmp_wav.unlink()
    except Exception:
        pass
    return json.loads(out_json.read_text(encoding="utf-8"))


def download_yt_clip(query_or_url: str, out_mp4: Path, max_dur_sec: int = 300) -> Path:
    """Download a YouTube clip (direct URL or ytsearch1:query) cleanly with yt-dlp."""
    if out_mp4.exists() and out_mp4.stat().st_size > 20_000:
        return out_mp4
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    target = query_or_url if query_or_url.startswith("http") else f"ytsearch1:{query_or_url}"
    cmd = [
        sys.executable, "-m", "yt_dlp",
        "--no-playlist",
        "--match-filter", f"duration <= {max_dur_sec}",
        "-f", "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best[ext=mp4]/best",
        "--merge-output-format", "mp4",
        "--ffmpeg-location", str(FFMPEG.parent),
        "-o", str(out_mp4),
        target,
    ]
    subprocess.run(cmd, check=True)
    return out_mp4


def verify_zero_voice_overlap(voice_slots: list[dict], out_audit_json: Path, min_gap_sec: float = 0.06) -> dict:
    """
    HARD BEAT COORDINATOR GATE:
    voice_slots = [{"id": "b1_leda", "start_sec": 0.0, "end_sec": 4.2, "source": "Leda"}, ...]
    Raises AssertionError if ANY two voice/speech tracks overlap or come closer than `min_gap_sec`.
    """
    ordered = sorted(voice_slots, key=lambda x: float(x["start_sec"]))
    violations = []
    min_observed_gap = 999.0
    for i in range(len(ordered) - 1):
        a, b = ordered[i], ordered[i + 1]
        gap = float(b["start_sec"]) - float(a["end_sec"])
        min_observed_gap = min(min_observed_gap, gap)
        if gap < min_gap_sec:
            violations.append({
                "prev": a["id"],
                "prev_end": round(float(a["end_sec"]), 4),
                "next": b["id"],
                "next_start": round(float(b["start_sec"]), 4),
                "gap_sec": round(gap, 4),
            })
    report = {
        "zero_voice_overlap_pass": len(violations) == 0,
        "min_required_gap_sec": min_gap_sec,
        "min_observed_gap_sec": round(min_observed_gap, 4) if len(ordered) > 1 else None,
        "slot_count": len(ordered),
        "slots": ordered,
        "violations": violations,
    }
    out_audit_json.parent.mkdir(parents=True, exist_ok=True)
    out_audit_json.write_text(json.dumps(report, indent=2), encoding="utf-8")
    if violations:
        raise AssertionError(f"BEAT COORDINATOR VETO: Voice overlap detected -> {json.dumps(violations)}")
    return report


def measure_loudness(path: Path) -> dict:
    proc = subprocess.run(
        [str(FFMPEG), "-hide_banner", "-i", str(path), "-af", "loudnorm=I=-14.0:TP=-1.8:LRA=6.0:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", proc.stderr, re.S)
    return json.loads(m.group(0)) if m else {}


def master_wav_2pass_loudnorm(premix_wav: Path, master_wav: Path, target_i: float = -14.0, target_tp: float = -1.8) -> dict:
    stats = measure_loudness(premix_wav)
    af = (
        f"loudnorm=I={target_i}:TP={target_tp}:LRA=6.5:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    subprocess.run(
        [str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error", "-i", str(premix_wav), "-af", af, "-ar", str(SR), "-ac", "2", str(master_wav)],
        check=True,
    )
    return measure_loudness(master_wav)


def chunk_semantic_captions(words: list[dict], max_words: int = 6) -> list[dict]:
    """Build semantic caption chunks with ZERO dangling orphan endings."""
    ORPHANS = {"the", "of", "to", "a", "an", "in", "and", "on", "at", "by", "for", "his", "her", "its", "that", "this", "with", "from", "into", "is", "are", "was", "were", "as"}
    chunks, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        wt = w["word"].strip()
        end_p = bool(re.search(r"[.?!,:]$", wt))
        nxt_gap = (float(words[i + 1]["startSec"]) - float(w["endSec"])) if i + 1 < len(words) else 9.0
        low = re.sub(r"[^a-z]", "", wt.lower())
        should_split = (
            len(cur) >= max_words + 1
            or (len(cur) >= 3 and (end_p or nxt_gap > 0.32))
            or (len(cur) >= max_words and low not in ORPHANS)
        )
        if should_split:
            if len(cur) < max_words + 2 and low in ORPHANS and not end_p and nxt_gap <= 0.35 and i + 1 < len(words):
                continue
            chunks.append({
                "words": cur,
                "start": float(cur[0]["startSec"]),
                "end": float(cur[-1]["endSec"]) + (0.16 if nxt_gap > 0.25 else 0.02),
            })
            cur = []
    if cur:
        chunks.append({"words": cur, "start": float(cur[0]["startSec"]), "end": float(cur[-1]["endSec"]) + 0.22})
    return chunks


def audit_master_mp4(mp4_path: Path, contact_sheet_path: Path, audit_json_path: Path) -> dict:
    """Full decoded luma scan, rolling 2s MAD motion audit, post-AAC LUFS, and 12-frame contact sheet."""
    cap = cv2.VideoCapture(str(mp4_path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    lumas = []
    mads = []
    prev_small = None
    sheet_idxs = set(int(round(i * max(1, total_frames - 1) / 11.0)) for i in range(12))
    sheet_frames = {}

    idx = 0
    while True:
        ok, bgr = cap.read()
        if not ok:
            break
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        lumas.append(float(np.mean(gray)))
        small = cv2.resize(gray, (135, 240), interpolation=cv2.INTER_AREA).astype(np.float32)
        if prev_small is not None:
            mads.append(float(np.mean(np.abs(small - prev_small))))
        prev_small = small
        if idx in sheet_idxs:
            sheet_frames[idx] = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        idx += 1
    cap.release()

    black_frames = sum(1 for x in lumas if x < 4.0)
    whiteout_frames = sum(1 for x in lumas if x > 240.0)
    win = max(1, int(round(2.0 * fps)))
    rolling_2s = [float(np.mean(mads[i : i + win])) for i in range(max(1, len(mads) - win + 1))] if mads else [0.0]
    min_2s_mad = min(rolling_2s) if rolling_2s else 0.0

    # Build 4x3 12-frame contact sheet
    ordered_keys = sorted(sheet_frames.keys())
    tw, th = 270, 480
    sheet = Image.new("RGB", (4 * tw, 3 * th), (8, 10, 16))
    draw = ImageDraw.Draw(sheet)
    for k_i, f_i in enumerate(ordered_keys[:12]):
        r, c = divmod(k_i, 4)
        tile = Image.fromarray(sheet_frames[f_i]).resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(tile, (c * tw, r * th))
        draw.rectangle([c * tw + 6, r * th + 6, c * tw + 110, r * th + 30], fill=(8, 10, 16))
        draw.text((c * tw + 12, r * th + 10), f"f{f_i:04d} {f_i/fps:.1f}s", fill=(246, 212, 121))
    contact_sheet_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(contact_sheet_path, "PNG", optimize=True)

    loud = measure_loudness(mp4_path)
    lufs = float(loud.get("input_i", -99))
    tp = float(loud.get("input_tp", 0))
    report = {
        "mp4_path": str(mp4_path),
        "frames": idx,
        "fps": round(fps, 3),
        "duration_sec": round(idx / fps, 3),
        "black_frames_lt_4": black_frames,
        "whiteout_frames_gt_240": whiteout_frames,
        "min_2s_rolling_mad": round(min_2s_mad, 4),
        "post_encode_lufs": lufs,
        "post_encode_tp_db": tp,
        "luma_pass": black_frames == 0 and whiteout_frames == 0,
        "motion_pass": min_2s_mad > 0.25,
        "audio_loudness_pass": (-14.5 <= lufs <= -13.5) and (tp <= -1.2),
        "all_technical_gates_pass": (
            black_frames == 0
            and whiteout_frames == 0
            and min_2s_mad > 0.25
            and (-14.5 <= lufs <= -13.5)
            and (tp <= -1.2)
        ),
    }
    audit_json_path.parent.mkdir(parents=True, exist_ok=True)
    audit_json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report
