#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 02 (History of the Astrolabe & Mariam al-Astrulabi) Assembler
- Hyper-punchy 4-cut anti-scroll hook (0.00–8.10s) with frame-1 ASMR impacts & early Pathfindr map fan
- Peppers 5 real canonical Pathfindr maps across Early (Beat 01), Middle (Beat 03), Late (Beat 05), and Finale (Beat 06)
- Cuts strictly to ep02_vo_master.wav (Leda, 52.78s -> 55.20s master) with canonical spellings & zero L-cut overhang
- Mixes ep02_score_esoteric_yoga.mp3 starting at -ss 25.5 so handpan drives Beat 01 and bansuri flute blooms at Beat 06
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
    # Beat 01 — Punchy 4-Cut Anti-Scroll Hook (0.00 – 8.10s)
    {"id": "01a", "src": EP1_CLIPS / "beat03_tympan_rete_precision.mp4", "start": 0.00,  "dur": 1.25, "src_start": 4.40, "speed": 1.40,   "keep_foley": False},
    {"id": "01b", "src": CLIPS_DIR / "beat01_hook_map_fan.mp4",          "start": 1.25,  "dur": 2.40, "src_start": 0.00, "speed": 1.25,   "keep_foley": False},
    {"id": "01c", "src": EP1_CLIPS / "beat02_exploded_stack.mp4",        "start": 3.65,  "dur": 1.70, "src_start": 0.35, "speed": 1.50,   "keep_foley": False},
    {"id": "01d", "src": EP1_CLIPS / "beat06_astrolabe_poster_tease.mp4","start": 5.35,  "dur": 2.75, "src_start": 2.10, "speed": 1.00,   "keep_foley": False},
    # Beat 02 — Ancient Alexandria Origins (8.10 – 17.92s)
    {"id": "02",  "src": CLIPS_DIR / "beat02_alexandria_projection.mp4", "start": 8.10,  "dur": 9.82, "src_start": 0.00, "speed": 1.018,  "keep_foley": False},
    # Beat 03 — Islamic Golden Age × 4-Map Glide (17.92 – 27.72s)
    {"id": "03",  "src": CLIPS_DIR / "beat03_golden_age_maps_glide.mp4", "start": 17.92, "dur": 9.80, "src_start": 0.00, "speed": 0.969,  "keep_foley": False},
    # Beat 04a — Mariam al-Astrulabi Royal Courtyard (27.72 – 33.23s)
    {"id": "04a", "src": CLIPS_DIR / "beat04a_mariam_aleppo_court.mp4",  "start": 27.72, "dur": 5.51, "src_start": 0.00, "speed": 1.089,  "keep_foley": True},
    # Beat 04b — Mariam Engraving Workshop (33.23 – 38.00s)
    {"id": "04b", "src": EP1_CLIPS / "beat06_mariam_workshop.mp4",       "start": 33.23, "dur": 4.77, "src_start": 0.00, "speed": 1.048,  "keep_foley": True},
    # Beat 05a — Sky Meets Earth Concentric Lock (38.00 – 40.50s)
    {"id": "05a", "src": EP1_CLIPS / "beat06_astrolabe_poster_tease.mp4","start": 38.00, "dur": 2.50, "src_start": 3.00, "speed": 1.00,   "keep_foley": False},
    # Beat 05b — Sunlit Framed Gallery Wall Sweep ending on Ahsoka Map of the Heavens (40.50 – 46.17s; dissolves at 45.87s)
    {"id": "05b", "src": CLIPS_DIR / "beat05_gallery_wall_sweep.mp4",    "start": 40.50, "dur": 5.67, "src_start": 0.00, "speed": 1.146,  "keep_foley": False},
]

# Exact canonical spellings from SCRIPT_AND_SHOTLIST.md synced to ep02_vo_master.wav timestamps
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


def load_serif(size: int, italic: bool = False):
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    return ImageFont.truetype(str(p), size)


def draw_highlighted_line(draw, x_center, y_top, line_text, highlight, font, base_col, hi_col):
    total_w = draw.textlength(line_text, font=font)
    x = x_center - total_w / 2.0
    if highlight and highlight in line_text:
        idx = line_text.index(highlight)
        parts = [
            (line_text[:idx], base_col),
            (highlight, hi_col),
            (line_text[idx + len(highlight):], base_col),
        ]
    else:
        parts = [(line_text, base_col)]
    for seg, col in parts:
        if not seg:
            continue
        draw.text((x, y_top), seg, font=font, fill=col)
        x += draw.textlength(seg, font=font)


def render_caption_png(idx: int, lines, highlight: str, theme: str) -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_sans(44, bold=True)

    line_h = 56
    pad_x, pad_y = 38, 22
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 96, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    y_center = 1545
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 18, 24, 120)
        bg_col = (12, 46, 58, 224)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 36)
        bg_col = (250, 243, 230, 236)
        border_col = (198, 155, 73, 135)
        base_col = (46, 36, 33, 255)
        hi_col = (209, 93, 74, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=24, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out = OVERLAYS_DIR / f"caption_{idx:02d}.png"
    img.save(out)
    return out


def render_beat06_poster_frame_png() -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (242, 201, 107, 155)
    gold_inner = (242, 201, 107, 95)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)
    for tx in (38, W - 38):
        for ty in (220, H - 220):
            dx = 14 if tx == 38 else -14
            draw.line([(tx, ty), (tx + dx, ty)], fill=gold_outer, width=1)

    font_kicker = load_serif(22, italic=False)
    font_title = load_serif(56, italic=False)
    font_sub = load_serif(30, italic=True)

    kicker = "STEREOGRAPHIC CELESTIAL ATLAS"
    title = "MAP OF THE HEAVENS"
    sub = "pathfindr.world"
    cx = W / 2.0

    kw = draw.textlength(kicker, font=font_kicker)
    tw = draw.textlength(title, font=font_title)
    sw = draw.textlength(sub, font=font_sub)
    bw = max(kw, tw, sw) + 96
    draw.rounded_rectangle([cx - bw / 2, 168, cx + bw / 2, 354], radius=22, fill=(8, 34, 44, 178), outline=(246, 204, 98, 125), width=2)

    draw.text((cx - kw / 2, 184), kicker, font=font_kicker, fill=(242, 201, 107, 205))
    draw.text((cx - tw / 2, 214), title, font=font_title, fill=(246, 204, 98, 255))
    draw.line([(cx - 110, 286), (cx + 110, 286)], fill=(246, 204, 98, 150), width=2)
    draw.text((cx - sw / 2, 298), sub, font=font_sub, fill=(250, 243, 230, 235))

    out = OVERLAYS_DIR / "beat06_poster_frame.png"
    img.save(out)
    return out


def synth_punchy_esoteric_foley(out_wav: Path):
    """
    Synthesize punchy frame-1 anti-scroll impacts + tactile cotton-paper snaps +
    warm crystal singing-bowl / resonant brass hits tuned to Episode 02's esoteric soundscape.
    """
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
        # Punchy tactile machined-brass ring snap (crisp transient + warm metallic body)
        add_tone(
            t_sec, 0.35,
            freqs=[880 * pitch, 1760 * pitch, 3120 * pitch, 5240 * pitch],
            amps=[0.42, 0.52, 0.38, 0.20],
            decays=[0.11, 0.055, 0.025, 0.010],
            gain=gain, pan=pan, atk_ms=1.5,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.12, pan=0.0):
        # Warm meditative crystal singing bowl harmonic shimmer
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

    # === BEAT 01 ANTI-SCROLL HOOK (0.00 – 8.10s): IMMEDIATE FRAME-1 PUNCH! ===
    # 0.02s: Crisp machined brass snap + bright bowl ring right on frame 1
    add_brass_snap(0.02, pitch=1.10, gain=0.24, pan=-0.08)
    add_crystal_bowl(0.04, f0=528.0, dur=1.6, gain=0.11, pan=0.05)
    # 1.25s: Crisp triple archival paper fan snap as Kauaʻi / Ibiza / Maui fan open!
    add_paper_snap(1.24, dur=0.28, gain=0.22, pan=-0.20, crisp=True)
    add_paper_snap(1.48, dur=0.26, gain=0.18, pan=0.15, crisp=True)
    add_brass_snap(1.75, pitch=1.22, gain=0.15, pan=0.10)
    # 3.65s: Fast mechanical triple pop-lock as astrolabe snaps apart!
    add_brass_snap(3.64, pitch=0.92, gain=0.20, pan=-0.12)
    add_brass_snap(4.02, pitch=1.08, gain=0.18, pan=0.12)
    add_brass_snap(4.42, pitch=1.25, gain=0.18, pan=0.0)
    # 5.35s: Concentric brass-onto-archival poster lock shimmer!
    add_paper_snap(5.32, dur=0.34, gain=0.16, pan=0.0, crisp=False)
    add_crystal_bowl(5.40, f0=440.0, dur=2.2, gain=0.10, pan=0.0)

    # === BEAT 02 (8.10s): Alexandria golden projection harmonic bloom ===
    add_paper_snap(8.08, dur=0.34, gain=0.13, pan=-0.1, crisp=False)
    add_crystal_bowl(8.20, f0=396.0, dur=3.0, gain=0.09, pan=0.1)

    # === BEAT 03 (17.92s): Golden Age 4-Map cartographer's desk glide ===
    add_paper_snap(17.90, dur=0.36, gain=0.15, pan=-0.15, crisp=False)
    add_brass_snap(21.40, pitch=1.02, gain=0.10, pan=0.12)
    add_paper_snap(24.90, dur=0.34, gain=0.12, pan=0.15, crisp=False)

    # === BEAT 04 (27.72s & 33.23s): Mariam Aleppo court -> workshop ===
    add_crystal_bowl(27.72, f0=528.0, dur=2.4, gain=0.08, pan=-0.08)
    add_brass_snap(33.22, pitch=1.15, gain=0.12, pan=0.08)

    # === BEAT 05 (38.00s & 40.50s): Concentric poster lock -> Gallery Wall ===
    add_brass_snap(38.02, pitch=0.98, gain=0.14, pan=0.0)
    add_paper_snap(40.48, dur=0.34, gain=0.14, pan=0.08, crisp=False)

    # === BEAT 06 FINALE (45.87s): Deep luminous singing-bowl bloom into Map of the Heavens ===
    add_crystal_bowl(45.87, f0=432.0, dur=4.5, gain=0.13, pan=0.0)
    add_crystal_bowl(46.05, f0=648.0, dur=3.8, gain=0.08, pan=0.18)

    pcm = np.clip(buf, -0.95, 0.95)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())


def run(cmd):
    subprocess.run(cmd, check=True)


def main():
    EDIT_DIR.mkdir(parents=True, exist_ok=True)
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)

    print("1/5 Generating Episode 02 canonical captions & Beat 06 Pathfindr poster neatline...")
    caption_files = []
    for i, (t0, t1, lines, hi, theme) in enumerate(CAPTIONS, 1):
        p = render_caption_png(i, lines, hi, theme)
        caption_files.append((t0, t1, p))
    poster_frame_png = render_beat06_poster_frame_png()

    print("2/5 Synthesizing punchy anti-scroll & esoteric crystal-bowl/brass ASMR foley...")
    foley_wav = EDIT_DIR / "ep02_foley_sfx.wav"
    synth_punchy_esoteric_foley(foley_wav)

    print("3/5 Conforming all 10 segments (Beats 01a–05b) to exact Episode 02 VO timeline...")
    seg_paths = []
    omni_foley_inputs = []
    for s in SEGMENTS:
        seg = EDIT_DIR / f"_ep2_seg_{s['id']}.mp4"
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
            foley_clip = EDIT_DIR / f"_ep2_omni_foley_{s['id']}.wav"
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

    # Uniform-timebase filter_complex concat (Beats 01a..05b = 46.17s) + 0.30s luminous dissolve into Beat 06 portal!
    video_base = EDIT_DIR / "_ep2_video_base.mp4"
    c_inputs = []
    c_filters = []
    c_labels = []
    for i, sp in enumerate(seg_paths):
        c_inputs += ["-i", str(sp)]
        c_filters.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
        c_labels.append(f"[s{i}]")
    c_inputs += ["-i", str(EP1_CLIPS / "beat07_heavens_portal.mp4")]
    c_filters.append(f"{''.join(c_labels)}concat=n={len(seg_paths)}:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v_pre]")
    # Slow Beat 06 Heavens Portal gently (7.0s -> 9.65s silky sidereal drift) to cover 45.87..55.20s cleanly!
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

    print("4/5 Compositing captions & Pathfindr poster neatline + mastering esoteric yoga audio mix...")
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

    video_titled = EDIT_DIR / "_ep2_video_titled.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", f"[{cur}]",
        "-t", f"{TOTAL_DUR:.2f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    # Master Audio Mix: Leda VO + Esoteric Yoga Lyria 3.5 starting at -ss 25.5 (handpan on hook, bansuri flute at ~46.5s!) + ASMR foley
    vo_path = AUDIO_DIR / "ep02_vo_master.wav"
    score_path = AUDIO_DIR / "ep02_score_esoteric_yoga.mp3"
    mix_raw = EDIT_DIR / "_ep2_audio_mix_raw.wav"

    a_inputs = ["-i", str(vo_path), "-ss", "25.5", "-i", str(score_path), "-i", str(foley_wav)]
    a_chains = [
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.2f},volume=1.0[vo]",
        # Raw score is -11.52 LUFS -> volume=0.22 (~-13.1 dB -> ~-24.6 LUFS under VO), gentle swell at 52.6s for bansuri outro!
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
    cur_i = float(stats["input_i"])
    trim_db = -14.0 - cur_i

    final_mp4 = EDIT_DIR / "ep02_mariam_history_v1.mp4"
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

    print("5/5 Extracting Episode 02 poster + 8-frame QA contact sheet across all beats...")
    poster_png = EDIT_DIR / "ep02_poster.png"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-ss", "31.50", "-i", str(final_mp4), "-vframes", "1", str(poster_png),
    ])

    qa_sheet = QA_DIR / "ep02_v1_contact_sheet_8f.png"
    # 8 representative frames covering Early Map Hook (2.2s), Alexandria (12.0s), Golden Age 4-Map Glide (22.5s),
    # Mariam Courtyard (31.5s), Mariam Workshop (35.5s), Gallery Wall Island Prints (42.2s), Gallery Wall Ahsoka (45.2s), Heavens Finale (50.8s)
    sample_ts = [2.2, 12.0, 22.5, 31.5, 35.5, 42.2, 45.2, 50.8]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep2_qa_f{k}.png"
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
    (EDIT_DIR / "ep02_v1_manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
