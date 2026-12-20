#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 02 v2 Assembler
Upgrades from v1 per owner direction:
1. ZERO older flat Personal Atlas prints anywhere in the cut — ONLY flagship 3D raytraced vintage relief prints
   (Maui 1942 Geology, Kauaʻi 1912 Topo, Hawaiʻi 1945 Geology) + Map of the Heavens, used more sparingly.
2. NEW Beat 03: Geographically verified (Natural Earth 50m) sunlit archival animated dashed-line route map
   tracking Alexandria -> Baghdad -> Córdoba -> Damascus -> Aleppo synced to Leda's exact spoken cities.
3. Same punchy frame-1 anti-scroll hook, locked Mariam courtyard & workshop, and hypnotic esoteric yoga Lyria 3.5 score.
"""

import json
import math
import re
import subprocess
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
EP1_CLIPS = REPO_ROOT / "video-studio" / "episodes" / "01-astrolabe" / "video-clips"
EP2_DIR = REPO_ROOT / "video-studio" / "episodes" / "02-mariam-al-astrulabi"
CLIPS_DIR = EP2_DIR / "video-clips"
AUDIO_DIR = EP2_DIR / "audio"
EDIT_DIR = EP2_DIR / "edit"
OVERLAYS_DIR = EDIT_DIR / "overlays"
QA_DIR = EP2_DIR / "qa"

FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920
FPS = 24
TOTAL_DUR = 55.20
SR = 48000

# Pre-dissolve segments sum = 46.17s; Beat 06 (Heavens Portal) cross-dissolves at 45.87s -> 55.20s exact!
SEGMENTS = [
    # Beat 01 — Punchy 4-Cut Anti-Scroll Hook (0.00 – 8.10s) — 3D Relief prints ONLY!
    {"id": "01a", "src": EP1_CLIPS / "beat03_tympan_rete_precision.mp4",  "start": 0.00,  "dur": 1.25, "src_start": 4.40, "speed": 1.40,   "keep_foley": False},
    {"id": "01b", "src": CLIPS_DIR / "beat01_v2_relief_fan.mp4",          "start": 1.25,  "dur": 2.40, "src_start": 0.00, "speed": 1.25,   "keep_foley": False},
    {"id": "01c", "src": EP1_CLIPS / "beat02_exploded_stack.mp4",         "start": 3.65,  "dur": 1.70, "src_start": 0.35, "speed": 1.50,   "keep_foley": False},
    # Keep beat06_astrolabe_poster_tease strictly before 4.10s so ZERO flat Maui corner appears
    {"id": "01d", "src": EP1_CLIPS / "beat06_astrolabe_poster_tease.mp4", "start": 5.35,  "dur": 2.75, "src_start": 1.25, "speed": 1.00,   "keep_foley": False},
    # Beat 02 — Ancient Alexandria Origins (8.10 – 17.92s)
    {"id": "02",  "src": CLIPS_DIR / "beat02_alexandria_projection.mp4",  "start": 8.10,  "dur": 9.82, "src_start": 0.00, "speed": 1.018,  "keep_foley": False},
    # NEW Beat 03 — Animated Geographically Verified Baghdad -> Córdoba -> Damascus -> Aleppo Route Map (17.92 – 27.72s)
    {"id": "03",  "src": CLIPS_DIR / "beat03_v2_golden_age_route_map.mp4","start": 17.92, "dur": 9.80, "src_start": 0.00, "speed": 1.0204, "keep_foley": False},
    # Beat 04a — Mariam al-Astrulabi Royal Courtyard (27.72 – 33.23s)
    {"id": "04a", "src": CLIPS_DIR / "beat04a_mariam_aleppo_court.mp4",   "start": 27.72, "dur": 5.51, "src_start": 0.00, "speed": 1.089,  "keep_foley": True},
    # Beat 04b — Mariam Engraving Workshop (33.23 – 38.00s)
    {"id": "04b", "src": EP1_CLIPS / "beat06_mariam_workshop.mp4",        "start": 33.23, "dur": 4.77, "src_start": 0.00, "speed": 1.048,  "keep_foley": True},
    # Beat 05a — Concentric Astrolabe onto Archival Map of the Heavens (38.00 – 40.40s, strictly <= 4.15s source)
    {"id": "05a", "src": EP1_CLIPS / "beat06_astrolabe_poster_tease.mp4", "start": 38.00, "dur": 2.40, "src_start": 1.75, "speed": 1.00,   "keep_foley": False},
    # NEW Beat 05b — Lighter 3D Vintage Relief Gallery Sweep (Maui 1942 -> Hawaiʻi 1945 -> Map of the Heavens, 40.40 – 46.17s)
    {"id": "05b", "src": CLIPS_DIR / "beat05_v2_relief_gallery.mp4",      "start": 40.40, "dur": 5.77, "src_start": 0.00, "speed": 1.0398, "keep_foley": False},
]

CAPTIONS = [
    (0.04,  1.22, ["Before GPS—"], "Before GPS—", "light"),
    (1.30,  2.65, ["before compasses—"], "compasses—", "light"),
    (2.75,  5.18, ["ancient astronomers mapped", "the entire universe"], "entire universe", "light"),
    (5.22,  8.02, ["onto a single brass disk."], "brass disk.", "light"),

    (8.18, 11.45, ["It began two thousand years ago", "in Alexandria,"], "Alexandria,", "light"),
    (11.48, 14.55, ["where minds like Hipparchus", "and Hypatia"], "Hipparchus", "light"),
    (14.58, 17.80, ["projected a curved sky of stars", "onto a flat circle."], "flat circle.", "light"),

    (18.02, 21.85, ["Centuries later, scholars across", "Baghdad, Córdoba, and Damascus"], "Baghdad, Córdoba,", "light"),
    (21.88, 24.95, ["perfected it—using star math", "to cross oceans,"], "cross oceans,", "light"),
    (25.05, 27.50, ["measure time, and chart the Earth."], "chart the Earth.", "light"),

    (27.98, 30.85, ["In tenth-century Aleppo,", "one maker stood apart:"], "Aleppo,", "light"),
    (30.88, 33.15, ["Mariam al-Astrulabi."], "Mariam al-Astrulabi.", "light"),
    (33.32, 35.65, ["Her astrolabes were so precise,"], "so precise,", "light"),
    (35.68, 37.85, ["the royal court commissioned", "them for the palace."], "royal court", "light"),

    (38.18, 42.45, ["For a thousand years, sky maps", "and earth maps were one art—"], "one art—", "light"),
    (42.58, 45.70, ["finding where you stood meant", "reading the heavens above."], "heavens above.", "light"),

    (46.08, 49.05, ["That exact lineage inspired", "every Pathfindr map—"], "Pathfindr map—", "dark"),
    (49.08, 51.45, ["and our live Map of the Heavens."], "Map of the Heavens.", "dark"),
    (51.60, 53.30, ["Follow along for part three."], "part three.", "dark"),
]


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def run(cmd):
    subprocess.run(cmd, check=True)


def synth_v2_foley(out_wav: Path):
    """Same punchy anti-scroll & esoteric soundscape + subtle cartographic compass-node chimes on Beat 03 cities."""
    n = int(TOTAL_DUR * SR)
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(2026)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=3.5):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        sig = np.zeros(m, dtype=np.float64)
        for f, a, d in zip(freqs, amps, decays):
            sig += a * np.sin(2 * np.pi * f * t) * np.exp(-t / d)
        atk = min(int((atk_ms / 1000.0) * SR), m)
        if atk > 1:
            sig[:atk] *= np.linspace(0, 1, atk)
        sig *= gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_brass_snap(t_sec, pitch=1.0, gain=0.20, pan=0.0):
        add_tone(
            t_sec, 0.35,
            freqs=[880 * pitch, 1760 * pitch, 3120 * pitch, 5240 * pitch],
            amps=[0.42, 0.52, 0.38, 0.20],
            decays=[0.11, 0.055, 0.025, 0.010],
            gain=gain, pan=pan, atk_ms=1.5,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.12, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.01],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.55, dur * 0.42, dur * 0.28, dur * 0.18],
            gain=gain, pan=pan, atk_ms=18.0,
        )

    def add_paper_snap(t_sec, dur=0.30, gain=0.19, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 10 if crisp else 18
        k2 = 55 if crisp else 85
        low1 = np.convolve(white, np.ones(k1) / k1, mode="same")
        low2 = np.convolve(white, np.ones(k2) / k2, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        env = (np.sin(np.pi * t) ** 1.1) * np.exp(-2.0 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    # Beat 01 Anti-Scroll Hook
    add_brass_snap(0.02, pitch=1.10, gain=0.24, pan=-0.08)
    add_crystal_bowl(0.04, f0=528.0, dur=1.6, gain=0.11, pan=0.05)
    add_paper_snap(1.24, dur=0.28, gain=0.22, pan=-0.18, crisp=True)
    add_paper_snap(1.50, dur=0.26, gain=0.18, pan=0.16, crisp=True)
    add_brass_snap(1.78, pitch=1.22, gain=0.15, pan=0.10)
    add_brass_snap(3.64, pitch=0.92, gain=0.20, pan=-0.12)
    add_brass_snap(4.02, pitch=1.08, gain=0.18, pan=0.12)
    add_brass_snap(4.42, pitch=1.25, gain=0.18, pan=0.0)
    add_paper_snap(5.32, dur=0.34, gain=0.16, pan=0.0, crisp=False)
    add_crystal_bowl(5.40, f0=440.0, dur=2.2, gain=0.10, pan=0.0)

    # Beat 02 Alexandria
    add_paper_snap(8.08, dur=0.34, gain=0.13, pan=-0.1, crisp=False)
    add_crystal_bowl(8.20, f0=396.0, dur=3.0, gain=0.09, pan=0.1)

    # NEW Beat 03 Animated Route Map — subtle quill/paper sweep + delicate brass compass-node ticks on Baghdad / Córdoba / Damascus / Aleppo!
    add_paper_snap(17.90, dur=0.36, gain=0.15, pan=-0.15, crisp=False)
    add_brass_snap(20.15, pitch=1.05, gain=0.12, pan=0.18)   # Baghdad node
    add_brass_snap(21.45, pitch=1.16, gain=0.12, pan=-0.22)  # Córdoba node
    add_brass_snap(22.65, pitch=1.24, gain=0.11, pan=0.10)   # Damascus node
    add_crystal_bowl(26.25, f0=528.0, dur=1.8, gain=0.08, pan=0.08)  # Aleppo beacon teaser!

    # Beat 04 Mariam Courtyard & Workshop
    add_crystal_bowl(27.72, f0=528.0, dur=2.4, gain=0.08, pan=-0.08)
    add_brass_snap(33.22, pitch=1.15, gain=0.12, pan=0.08)

    # Beat 05 Concentric Poster -> 3D Relief Gallery Wall
    add_brass_snap(38.02, pitch=0.98, gain=0.14, pan=0.0)
    add_paper_snap(40.38, dur=0.34, gain=0.14, pan=0.08, crisp=False)

    # Beat 06 Finale Map of the Heavens
    add_crystal_bowl(45.87, f0=432.0, dur=4.5, gain=0.13, pan=0.0)
    add_crystal_bowl(46.05, f0=648.0, dur=3.8, gain=0.08, pan=0.18)

    pcm = np.clip(buf, -0.95, 0.95)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())


def main():
    EDIT_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)

    # Reuse already-rendered crisp v1 canonical caption PNGs & Beat 06 poster neatline PNG!
    caption_files = [(t0, t1, OVERLAYS_DIR / f"caption_{i:02d}.png") for i, (t0, t1, _, _, _) in enumerate(CAPTIONS, 1)]
    poster_frame_png = OVERLAYS_DIR / "beat06_poster_frame.png"
    for _, _, p in caption_files:
        assert p.exists(), f"Missing caption overlay {p}"
    assert poster_frame_png.exists(), f"Missing poster frame {poster_frame_png}"

    print("1/4 Synthesizing Episode 02 v2 foley with Baghdad/Córdoba/Damascus/Aleppo compass chimes...")
    foley_wav = EDIT_DIR / "ep02_v2_foley_sfx.wav"
    synth_v2_foley(foley_wav)

    print("2/4 Conforming all 10 v2 segments (3D relief + animated route map, ZERO old flat atlases)...")
    seg_paths = []
    omni_foley_inputs = []
    for s in SEGMENTS:
        seg = EDIT_DIR / f"_ep2v2_seg_{s['id']}.mp4"
        vf = f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
        run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{s['src_start']:.3f}",
            "-i", str(s["src"]),
            "-t", f"{s['dur']:.3f}",
            "-vf", vf,
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(seg),
        ])
        seg_paths.append(seg)

        if s["keep_foley"]:
            foley_clip = EDIT_DIR / f"_ep2v2_omni_foley_{s['id']}.wav"
            atempo = max(0.5, min(2.0, s["speed"]))
            run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{s['src_start']:.3f}",
                "-i", str(s["src"]),
                "-t", f"{s['dur']:.3f}",
                "-vn", "-af", f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.15,afade=t=out:st={s['dur']-0.20:.3f}:d=0.20",
                "-ac", "2", "-ar", str(SR),
                str(foley_clip),
            ])
            omni_foley_inputs.append((s["start"], foley_clip))

    video_base = EDIT_DIR / "_ep2v2_video_base.mp4"
    c_inputs = []
    c_filters = []
    c_labels = []
    for i, sp in enumerate(seg_paths):
        c_inputs += ["-i", str(sp)]
        c_filters.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
        c_labels.append(f"[s{i}]")
    c_inputs += ["-i", str(EP1_CLIPS / "beat07_heavens_portal.mp4")]
    c_filters.append(f"{''.join(c_labels)}concat=n={len(seg_paths)}:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v_pre]")
    c_filters.append(
        f"[{len(seg_paths)}:v]setpts=(PTS-STARTPTS)/0.720,fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,"
        f"crop={W}:{H},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=0.40,settb=AVTB,setpts=PTS-STARTPTS[v06]"
    )
    c_filters.append(f"[v_pre][v06]xfade=transition=fade:duration=0.30:offset=45.87,trim=0:{TOTAL_DUR:.2f},setpts=PTS-STARTPTS[vout]")
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *c_inputs,
        "-filter_complex", ";".join(c_filters),
        "-map", "[vout]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    print("3/4 Compositing captions & Pathfindr poster neatline + mastering esoteric yoga mix...")
    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.1f}", "-i", str(poster_frame_png),
    ]
    for _, _, cp in caption_files:
        ov_inputs += ["-i", str(cp)]

    f_chains = [
        "[1:v]format=rgba,fade=t=in:st=46.60:d=0.60:alpha=1,fade=t=out:st=54.55:d=0.55:alpha=1[pframe]",
        "[0:v][pframe]overlay=0:0:eof_action=pass:enable='between(t,46.55,55.15)'[v_cur0]",
    ]
    cur = "v_cur0"
    for idx, (t0, t1, _) in enumerate(caption_files):
        in_idx = 2 + idx
        nxt = f"v_cap{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt

    video_titled = EDIT_DIR / "_ep2v2_video_titled.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", f"[{cur}]",
        "-t", f"{TOTAL_DUR:.2f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_path = AUDIO_DIR / "ep02_vo_master.wav"
    score_path = AUDIO_DIR / "ep02_score_esoteric_yoga.mp3"
    mix_raw = EDIT_DIR / "_ep2v2_audio_mix_raw.wav"

    a_inputs = ["-i", str(vo_path), "-ss", "25.5", "-i", str(score_path), "-i", str(foley_wav)]
    a_chains = [
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.2f},volume=1.0[vo]",
        f"[1:a]atrim=0:{TOTAL_DUR:.2f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,"
        f"volume='if(lt(t,52.6),0.22,if(lt(t,53.6),0.22+0.20*(t-52.6)/1.0,0.42))':eval=frame,"
        f"afade=t=in:st=0:d=0.30,afade=t=out:st=53.90:d=1.30[score]",
        f"[2:a]aresample={SR},aformat=channel_layouts=stereo,volume=0.88[sfx]",
    ]
    mix_labels = ["[vo]", "[score]", "[sfx]"]
    for j, (delay_s, fpath) in enumerate(omni_foley_inputs):
        in_i = 3 + j
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(f"[{in_i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.2f},atrim=0:{TOTAL_DUR:.2f},volume=0.16[{lbl}]")
        mix_labels.append(f"[{lbl}]")

    a_chains.append(f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,alimiter=limit=-1.5dB:level=false[amix]")
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.2f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    trim_db = -14.0 - float(stats["input_i"])

    final_mp4 = EDIT_DIR / "ep02_mariam_history_v2.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(video_titled),
        "-i", str(mix_raw),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy",
        "-af", f"volume={trim_db:.2f}dB,alimiter=limit=-1.5dB:level=false",
        "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
        "-shortest", "-movflags", "+faststart",
        str(final_mp4),
    ])

    proc2 = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc2.stderr)
    final_stats = json.loads(m2.group(0))

    print("4/4 Extracting Episode 02 v2 poster + 8-frame QA contact sheet...")
    poster_png = EDIT_DIR / "ep02_v2_poster.png"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "23.80", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = QA_DIR / "ep02_v2_contact_sheet_8f.png"
    # Highlighting every v2 upgrade: Early 3D Relief Fan (2.2s), Alexandria (12.0s), Animated Baghdad-Córdoba-Damascus Map (22.8s & 26.8s),
    # Mariam Courtyard (31.5s), Mariam Workshop (35.5s), Lighter 3D Relief Gallery Wall (42.8s), Heavens Finale (50.8s)
    sample_ts = [2.2, 12.0, 22.8, 26.8, 31.5, 35.5, 42.8, 50.8]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep2v2_qa_f{k}.png"
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        f_ts = load_sans(22, bold=True)
        d.rounded_rectangle([10, 10, 110, 44], radius=8, fill=(46, 36, 33, 200))
        d.text((22, 14), f"{ts:04.1f}s", font=f_ts, fill=(250, 243, 230, 255))
        thumbs.append(im)

    sheet = Image.new("RGB", (360 * 4 + 20 * 5, 640 * 2 + 20 * 3), (250, 243, 230))
    for k, im in enumerate(thumbs):
        r, c = divmod(k, 4)
        sheet.paste(im, (20 + c * 380, 20 + r * 660))
    sheet.save(qa_sheet)

    meta = {
        "file": str(final_mp4),
        "duration_sec": TOTAL_DUR,
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
    }
    (EDIT_DIR / "ep02_v2_manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
