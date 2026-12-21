#!/usr/bin/env python3
"""
Leda Sky Dispatches — Authentic Leda Audio, Word-Timestamp Sync & Mastering
===========================================================================
Primary (Locked Brand Voice):
  - Calls `heavens/server/gemini-audio.cjs` (`gemini-3.8-flash-tts` Voice `Leda`
    + `gemini-transcribe-1` verbatim word-level timestamps) whenever `GEMINI_API_KEY`
    is present in `%LOCALAPPDATA%\\hermes\\.env` or environment.
  - Warm, cozy, unhurried educational Leda pacing (matches *Instruments of the Sky*
    and in-app Map of the Heavens).
  - Synthesizes delicate ASMR brass/chime/paper foley + ducks `score_esoteric_winter_solstice.mp3`
    (-24 LUFS) under VO (-14 LUFS) with 2-pass EBU R128 loudnorm (-14.0 LUFS, <= -1.2 dBTP).
"""

import json
import math
import os
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

REPO_ROOT = Path(r"C:\Workhorse\Projects\Pathfindr")
FFMPEG = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffmpeg.exe"
FFPROBE = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffprobe.exe"
ENV_FILE = Path(os.environ["LOCALAPPDATA"]) / "hermes/.env"
SR = 48000

LEDA_EDUCATIONAL_STYLE = (
    "Warm, cozy, intimate close-mic storytelling; genuinely human, calm, curious, and "
    "unhurried like a knowledgeable friend explaining the solstice sky on a quiet mountain "
    "overlook, with natural breathing room between thoughts, crisp diction, zero announcer "
    "polish, zero rushed listicle energy, zero whisperiness."
)


def read_env_key(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text(encoding="utf-8", errors="ignore").splitlines():
            if line.startswith(f"{name}="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def probe_duration(path: Path) -> float:
    out = subprocess.check_output([
        str(FFPROBE), "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(path),
    ]).decode().strip()
    return float(out)


def synthesize_gemini_leda_with_timestamps(text: str, out_raw_wav: Path, gemini_key: str) -> dict:
    """Invoke Pathfindr's official `heavens/server/gemini-audio.cjs` for Voice Leda + word timestamps."""
    js_runner = r"""
const fs = require("fs");
const { synthesizeLedaSpeech, transcribeWordTimings } = require("C:/Workhorse/Projects/Pathfindr/heavens/server/gemini-audio.cjs");

(async () => {
  const payload = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const res = await synthesizeLedaSpeech({
    script: payload.script,
    voice: "Leda",
    style: payload.style,
    model: "gemini-3.8-flash-tts",
    timeoutMs: 30000,
    apiKey: process.env.GEMINI_API_KEY,
  });
  fs.writeFileSync(payload.outWav, res.audioBuffer);
  const stt = await transcribeWordTimings({
    audioBuffer: res.audioBuffer,
    mimeType: res.mimeType || "audio/wav",
    model: "gemini-transcribe-1",
    timeoutMs: 20000,
    apiKey: process.env.GEMINI_API_KEY,
  });
  fs.writeFileSync(payload.outMeta, JSON.stringify({
    engine: "gemini-3.8-flash-tts",
    model_id: res.model,
    transcribe_model: "gemini-transcribe-1",
    voice_name: res.voice,
    voice_id: res.voice,
    duration_sec: res.durationSec,
    wav_metrics: res.wavMetrics,
    transcript_text: stt.text,
    words: stt.wordTimings,
  }, null, 2));
})().catch((e) => {
  console.error("GEMINI_LEDA_ERR:", e.status || "", e.message);
  process.exit(1);
});
"""
    with tempfile.TemporaryDirectory() as td:
        td_p = Path(td)
        js_path = td_p / "run_leda.cjs"
        in_path = td_p / "in.json"
        meta_path = td_p / "meta.json"
        js_path.write_text(js_runner, encoding="utf-8")
        in_path.write_text(json.dumps({
            "script": text,
            "style": LEDA_EDUCATIONAL_STYLE,
            "outWav": str(out_raw_wav),
            "outMeta": str(meta_path),
        }), encoding="utf-8")
        env = os.environ.copy()
        env["GEMINI_API_KEY"] = gemini_key
        subprocess.run(["node", str(js_path), str(in_path)], env=env, check=True)
        return json.loads(meta_path.read_text(encoding="utf-8"))


def norm_tok(s: str) -> str:
    t = re.sub(r"[^a-z0-9]", "", s.lower())
    # Normalize common STT numeral/word equivalents for robust beat alignment
    repl = {
        "21st": "twentyfirst", "21": "twentyfirst",
        "23": "twentythree", "234": "twentythree",
        "1050": "ten", "87": "eightyseven", "46": "fortysix",
        "8": "eight", "800": "eight", "88": "eightyeight",
    }
    return repl.get(t, t)


def compute_beat_timings(beats: list, words: list, vo_dur: float):
    cursor = 0
    raw_starts = []
    for i, beat in enumerate(beats):
        btoks = [norm_tok(t) for t in beat["vo_text"].split() if norm_tok(t)]
        if i == 0:
            raw_starts.append(0.0)
            cursor = min(len(words), max(1, len(btoks) - 3))
            continue
        # Search for first 1-2 distinctive words of beat after cursor
        found = None
        for offset in range(0, min(3, len(btoks))):
            t0 = btoks[offset]
            t1 = btoks[offset + 1] if offset + 1 < len(btoks) else ""
            for idx in range(max(0, cursor - 2), min(len(words), cursor + 16)):
                w0 = norm_tok(words[idx]["word"])
                if w0 == t0 or (len(t0) >= 5 and w0.startswith(t0[:5])):
                    if not t1 or (idx + 1 < len(words) and (norm_tok(words[idx + 1]["word"]) == t1 or (len(t1) >= 4 and norm_tok(words[idx + 1]["word"]).startswith(t1[:4])))):
                        found = max(0, idx - offset)
                        break
            if found is not None:
                break
        if found is None:
            t0 = btoks[0] if btoks else ""
            for idx in range(max(0, cursor - 2), len(words)):
                w0 = norm_tok(words[idx]["word"])
                if w0 == t0 or (len(t0) >= 5 and w0.startswith(t0[:5])):
                    found = idx
                    break
        if found is not None:
            raw_starts.append(max(raw_starts[-1] + 1.5, words[found]["startSec"] - 0.14))
            cursor = found + max(1, len(btoks) - 3)
        else:
            raw_starts.append(min(vo_dur - 2.0, raw_starts[-1] + beat["duration_sec"]))
            cursor += len(btoks)

    total_dur = round(max(vo_dur + 1.10, (words[-1]["endSec"] + 1.15) if words else vo_dur + 1.10), 3)
    beat_timings = []
    for i, beat in enumerate(beats):
        t0 = round(raw_starts[i], 3)
        t1 = round(raw_starts[i + 1] if i + 1 < len(beats) else total_dur, 3)
        btoks = [norm_tok(t) for t in beat["vo_text"].split() if norm_tok(t)]
        beat_timings.append({
            "beat_id": beat["beat_id"],
            "start_sec": t0,
            "end_sec": t1,
            "duration_sec": round(t1 - t0, 3),
            "word_count": len(btoks),
        })
    return beat_timings, total_dur


def synth_sfx_track(out_wav: Path, total_dur: float, dispatch: dict, beat_timings: list):
    n = int(math.ceil(total_dur * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261221)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.11, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        sig = np.zeros(m, dtype=np.float64)
        for f, a, d in zip(freqs, amps, decays):
            sig += a * np.sin(2 * np.pi * f * t) * np.exp(-t / d)
        atk = min(int(0.006 * SR), m)
        if atk > 0:
            sig[:atk] *= np.linspace(0, 1, atk)
        sig *= gain
        buf[i0:i0 + m, 0] += sig * math.sqrt(0.5 * (1.0 - pan))
        buf[i0:i0 + m, 1] += sig * math.sqrt(0.5 * (1.0 + pan))

    def add_brass_click(t_sec, pitch=1.0, gain=0.11, pan=0.0):
        add_tone(
            t_sec, 0.24,
            [1680 * pitch, 2890 * pitch, 4620 * pitch, 6400 * pitch],
            [0.55, 0.40, 0.25, 0.12],
            [0.050, 0.030, 0.015, 0.008],
            gain=gain, pan=pan,
        )

    def add_celestial_chime(t_sec, root=587.33, gain=0.075, pan=0.0):
        add_tone(
            t_sec, 1.90,
            [root, root * 1.5, root * 2.0, root * 3.0],
            [0.45, 0.30, 0.18, 0.08],
            [0.85, 0.60, 0.38, 0.24],
            gain=gain, pan=pan,
        )

    def add_paper_pop(t_sec, dur=0.34, gain=0.11, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        band = np.convolve(white, np.ones(18) / 18, mode="same") - np.convolve(white, np.ones(85) / 85, mode="same")
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        sig = band * (np.sin(np.pi * t) ** 1.5 * np.exp(-1.3 * t)) * gain
        buf[i0:i0 + m, 0] += sig * math.sqrt(0.5 * (1.0 - pan))
        buf[i0:i0 + m, 1] += sig * math.sqrt(0.5 * (1.0 + pan))

    def add_soft_whoosh(t_sec, dur=0.55, gain=0.09, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        low = np.convolve(white, np.ones(70) / 70, mode="same")
        low /= (np.max(np.abs(low)) + 1e-6)
        t = np.linspace(0, 1, m)
        sig = low * (np.sin(np.pi * t) ** 2.0) * gain
        buf[i0:i0 + m, 0] += sig * math.sqrt(0.5 * (1.0 - pan))
        buf[i0:i0 + m, 1] += sig * math.sqrt(0.5 * (1.0 + pan))

    def add_compass_sweep(t_sec, dur=0.75, gain=0.07):
        for k in range(5):
            add_brass_click(t_sec + k * (dur / 5.0), pitch=0.90 + k * 0.07, gain=gain, pan=-0.30 + k * 0.15)

    cue_sheet = []
    timing_map = {bt["beat_id"]: bt for bt in beat_timings}
    chime_roots = [523.25, 587.33, 659.25, 587.33, 698.46, 783.99]
    chime_idx = 0
    for b_idx, beat in enumerate(dispatch["beats"]):
        bt = timing_map[beat["beat_id"]]
        for cue in beat.get("sfx_cues", []):
            abs_t = round(bt["start_sec"] + float(cue.get("offset_sec", 0.0)), 3)
            st = cue["sfx_type"]
            if st == "brass_click":
                add_brass_click(abs_t, pitch=0.95 + 0.05 * (b_idx % 4), gain=0.11, pan=(-0.10 if b_idx % 2 == 0 else 0.10))
            elif st == "celestial_chime":
                add_celestial_chime(abs_t, root=chime_roots[chime_idx % len(chime_roots)], gain=0.075, pan=(0.08 if chime_idx % 2 == 0 else -0.08))
                chime_idx += 1
            elif st == "paper_pop":
                add_paper_pop(abs_t, gain=0.11, pan=(-0.12 if b_idx % 2 == 0 else 0.12))
            elif st == "compass_sweep":
                add_compass_sweep(abs_t, gain=0.07)
            elif st == "soft_whoosh":
                add_soft_whoosh(abs_t, gain=0.09)
            cue_sheet.append({"beat_id": beat["beat_id"], "sfx_type": st, "time_sec": abs_t})

    pcm16 = (np.clip(buf, -0.95, 0.95) * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())
    return cue_sheet


def measure_loudness(path: Path) -> dict:
    proc = subprocess.run([
        str(FFMPEG), "-hide_banner", "-i", str(path),
        "-af", "loudnorm=I=-14.0:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-",
    ], capture_output=True, text=True, check=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", proc.stderr, re.S)
    return json.loads(m.group(0)) if m else {}


def main():
    ep_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO_ROOT / "video-studio/leda-sky-dispatches/episodes/2026-12-20_winter-solstice-tonight"
    dispatch_path = ep_dir / "dispatch.json"
    audio_dir = ep_dir / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)

    dispatch = json.loads(dispatch_path.read_text(encoding="utf-8"))
    full_script = " ".join(b["vo_text"].strip() for b in dispatch["beats"])
    print(f"[SCRIPT] {len(full_script.split())} words: {full_script}")
    if "\u2014" in full_script or "\u2013" in full_script:
        raise ValueError("HARD VETO: Em/en dash detected in script!")

    vo_raw_wav = audio_dir / "vo_leda_raw.wav"
    vo_wav = audio_dir / "vo_leda.wav"

    gemini_key = read_env_key("GEMINI_API_KEY")
    if not gemini_key:
        raise RuntimeError("GEMINI_API_KEY is required for authentic Voice Leda (gemini-3.8-flash-tts).")

    print("[TTS] Synthesizing authentic Voice Leda via gemini-3.8-flash-tts + gemini-transcribe-1...")
    meta = synthesize_gemini_leda_with_timestamps(full_script, vo_raw_wav, gemini_key)

    # Subtle close-mic warm polish -> 48kHz stereo WAV
    subprocess.run([
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(vo_raw_wav),
        "-af", "highpass=f=75,acompressor=threshold=-21dB:ratio=2.2:attack=14:release=120:makeup=1.5,aresample=48000",
        "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(vo_wav),
    ], check=True)

    vo_dur = probe_duration(vo_wav)
    words = meta["words"]
    beat_timings, total_dur = compute_beat_timings(dispatch["beats"], words, vo_dur)
    print(f"[VO] engine={meta['model_id']} voice={meta['voice_name']} dur={vo_dur:.3f}s total={total_dur:.3f}s words={len(words)}")
    for bt in beat_timings:
        print(f"  {bt['beat_id']:24s} {bt['start_sec']:6.3f} -> {bt['end_sec']:6.3f} ({bt['duration_sec']:5.3f}s)")

    (audio_dir / "word_timestamps.json").write_text(json.dumps({
        "engine": meta["engine"],
        "model_id": meta["model_id"],
        "transcribe_model": meta["transcribe_model"],
        "voice_name": meta["voice_name"],
        "voice_id": meta["voice_id"],
        "script": full_script,
        "transcript_text": meta.get("transcript_text", ""),
        "vo_duration_sec": round(vo_dur, 3),
        "total_duration_sec": total_dur,
        "beat_timings": beat_timings,
        "words": words,
    }, indent=2), encoding="utf-8")

    sfx_wav = audio_dir / "sfx_stem.wav"
    cue_sheet = synth_sfx_track(sfx_wav, total_dur, dispatch, beat_timings)
    (audio_dir / "sfx_cue_sheet.json").write_text(json.dumps(cue_sheet, indent=2), encoding="utf-8")

    bed_path = REPO_ROOT / dispatch["audio_plan"]["music_bed_path"]
    bed_offset = float(dispatch["audio_plan"].get("music_bed_offset_sec", 18.0))
    bell_wav = REPO_ROOT / "video-studio/audio-beds/sfx_oracle_whisper_bell.wav"
    premix_wav = audio_dir / "_premix.wav"
    master_wav = audio_dir / "master_mix.wav"

    fade_out_start = max(1.0, total_dur - 2.2)
    inputs = [
        "-i", str(vo_wav),
        "-i", str(sfx_wav),
        "-ss", str(bed_offset), "-t", str(total_dur + 0.6), "-i", str(bed_path),
    ]
    filter_parts = [
        f"[0:a]volume=1.0,apad=whole_dur={total_dur:.3f}[vo]",
        f"[1:a]volume=0.82,apad=whole_dur={total_dur:.3f}[sfx]",
        f"[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=-11.5dB,afade=t=in:st=0:d=1.0,afade=t=out:st={fade_out_start:.3f}:d=2.2,atrim=0:{total_dur:.3f}[bed]",
    ]
    mix_inputs = "[vo][sfx][bed]"
    mix_n = 3
    if bell_wav.exists():
        inputs += ["-i", str(bell_wav)]
        filter_parts.append(f"[3:a]aresample=48000,aformat=channel_layouts=stereo,volume=-15dB,adelay=150|150,apad=whole_dur={total_dur:.3f}[bell]")
        mix_inputs += "[bell]"
        mix_n += 1
    filter_parts.append(f"{mix_inputs}amix=inputs={mix_n}:duration=longest:dropout_transition=0:normalize=0,atrim=0:{total_dur:.3f}[aout]")

    subprocess.run([
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        *inputs, "-filter_complex", ";".join(filter_parts),
        "-map", "[aout]", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(premix_wav),
    ], check=True)

    m = measure_loudness(premix_wav)
    ln_filter = (
        f"loudnorm=I=-14.0:TP=-1.5:LRA=11:"
        f"measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
        f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:"
        f"offset={m['target_offset']}:linear=true:print_format=summary"
    )
    subprocess.run([
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(premix_wav), "-af", ln_filter,
        "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(master_wav),
    ], check=True)
    premix_wav.unlink(missing_ok=True)

    final_m = measure_loudness(master_wav)
    print(f"[MASTER] {master_wav} | I={final_m.get('input_i')} LUFS | TP={final_m.get('input_tp')} dBTP | LRA={final_m.get('input_lra')}")
    (audio_dir / "master_loudness.json").write_text(json.dumps(final_m, indent=2), encoding="utf-8")

    timing_map = {bt["beat_id"]: bt for bt in beat_timings}
    for beat in dispatch["beats"]:
        bt = timing_map[beat["beat_id"]]
        beat["start_sec"] = bt["start_sec"]
        beat["end_sec"] = bt["end_sec"]
        beat["duration_sec"] = bt["duration_sec"]
    dispatch["total_duration_sec"] = total_dur
    dispatch_path.write_text(json.dumps(dispatch, indent=2, ensure_ascii=False), encoding="utf-8")
    print("[UPDATED] dispatch.json locked to exact authentic Leda waveform timings.")


if __name__ == "__main__":
    main()
