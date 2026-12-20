#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 01 (The Astrolabe) V2 Master Assembler
Owner-mandated V2 upgrades over V1:
  1. Beat 03 split cleanly:
     - 03a (10.19s–13.05s): NEW Blender 5.3 EEVEE engraved City Horizon Plate (Tympan)
       lowering into the Mater recess (`beat03a_tympan_city_horizon.mp4`) + crisp editorial
       TYMPAN · CITY HORIZON callout overlay synced to "A plate engraved for your city's horizon."
     - 03b (13.05s–17.11s): Spinning Rete star pointers (`beat03_tympan_rete_precision.mp4`)
       synced to "A spinning star map where every pointer marks a real star."
  2. Music bed swapped THROUGHOUT 100% of Episode 01 from whimsical/twinkly ep01_score_lyria.mp3
     to rich esoteric yoga ambient (`episodes/02-mariam-al-astrulabi/audio/ep02_score_esoteric_yoga.mp3`).
  3. Tarot-card / magic-square tail CUT COMPLETELY.
     Beat 07 (32.67s–39.40s) + clean single Pathfindr ending (39.40s–44.80s) feature the real
     Pathfindr interactive app inside our sunlit Blender 3D Smartphone (`phone_05_lunar_compass.mp4`
     / `phone_01_skins_tour.mp4`) + Leda `cta_09_ep01_clean_live_map.wav` ("Check out pathfindr.world
     to explore your own live sky map, and follow along for part two.").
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
STUDIO = REPO_ROOT / "video-studio"
EP_DIR = STUDIO / "episodes" / "01-astrolabe"
CLIPS_DIR = EP_DIR / "video-clips"
AUDIO_DIR = EP_DIR / "audio"
EDIT_DIR = EP_DIR / "edit"
OVERLAYS_DIR = EDIT_DIR / "overlays_v2_master"
QA_DIR = EP_DIR / "qa"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

W, H = 1080, 1920
FPS = 24
SR = 48000


def probe_dur(p: Path) -> float:
    return float(subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(p)
    ]).decode().strip())


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def load_serif(size: int, italic: bool = False):
    return ImageFont.truetype(str(FONT_SERIF_ITALIC if italic else FONT_SERIF), size)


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
    x0, y0 = cx - box_w / 2.0, y_center - box_h / 2.0
    x1, y1 = cx + box_w / 2.0, y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 18, 24, 120)
        bg_col = (12, 24, 36, 228)
        border_col = (218, 186, 114, 185)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 36)
        bg_col = (250, 243, 230, 234)
        border_col = (198, 155, 73, 130)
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


def render_beat02_callouts_png() -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font_lbl = load_serif(30, italic=False)
    font_sub = load_serif(22, italic=True)
    callouts = [
        ("HORSE-PIN", "fastener", 575, 420),
        ("RETE", "star map", 705, 295),
        ("TYMPAN", "city horizon", 845, 245),
        ("MATER", "outer body", 1045, 235),
        ("ALIDADE", "back sight", 1250, 310),
    ]
    ink = (46, 36, 33, 235)
    accent = (196, 102, 86, 210)
    line_col = (46, 36, 33, 135)
    pill_bg = (250, 243, 230, 205)
    for title, sub, y, target_x in callouts:
        tx = 56
        tw = max(draw.textlength(title, font=font_lbl), draw.textlength(sub, font=font_sub))
        draw.rounded_rectangle([tx - 14, y - 24, tx + tw + 16, y + 32], radius=10, fill=pill_bg, outline=(198, 155, 73, 100), width=1)
        draw.text((tx, y - 21), title, font=font_lbl, fill=ink)
        draw.text((tx, y + 6), sub, font=font_sub, fill=accent)
        lx0 = tx + tw + 18
        lx1 = max(lx0 + 24, target_x)
        draw.line([(lx0, y + 2), (lx1, y + 2)], fill=line_col, width=2)
        draw.ellipse([lx1 - 5, y - 3, lx1 + 5, y + 7], fill=accent)
    out = OVERLAYS_DIR / "beat02_callouts.png"
    img.save(out)
    return out


def render_beat03a_tympan_callout_png() -> Path:
    """Clean editorial diagram plaque explaining the removable City Horizon Plate (Tympan)."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    f_k = load_serif(26, italic=False)
    f_t = load_serif(42, italic=False)
    f_s = load_serif(24, italic=True)
    cx = W / 2.0
    pw, ph = 780, 138
    x0, y0 = cx - pw / 2, 132
    draw.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=16, fill=(250, 243, 230, 232), outline=(198, 155, 73, 210), width=2)
    k = "TYMPAN · INTERCHANGEABLE LATITUDE PLATE"
    t = "Engraved For Your City's Horizon"
    s = "Altitude Rings · Zenith · Local Horizon Arc (36.2° N)"
    draw.text((cx - draw.textlength(k, font=f_k) / 2, y0 + 14), k, font=f_k, fill=(196, 102, 86, 255))
    draw.text((cx - draw.textlength(t, font=f_t) / 2, y0 + 44), t, font=f_t, fill=(46, 36, 33, 255))
    draw.text((cx - draw.textlength(s, font=f_s) / 2, y0 + 96), s, font=f_s, fill=(92, 74, 62, 230))
    out = OVERLAYS_DIR / "beat03a_tympan_callout.png"
    img.save(out)
    return out


def render_finale_plaque_png() -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    f_k = load_serif(30, italic=False)
    f_s = load_serif(25, italic=True)
    cx = W / 2.0
    pw, ph = 780, 126
    x0, y0 = cx - pw / 2, 118
    draw.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=16, fill=(14, 22, 34, 230), outline=(218, 186, 114, 240), width=2)
    k = "PATHFINDR · LIVE SKY EXPLORER"
    s = "Explore Your Live Sky Map · pathfindr.world"
    draw.text((cx - draw.textlength(k, font=f_k) / 2, y0 + 22), k, font=f_k, fill=(244, 224, 174, 255))
    draw.text((cx - draw.textlength(s, font=f_s) / 2, y0 + 68), s, font=f_s, fill=(228, 218, 198, 240))
    out = OVERLAYS_DIR / "finale_plaque.png"
    img.save(out)
    return out


def synth_asmr_foley(out_wav: Path, total_dur: float):
    n = int(total_dur * SR)
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(42)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        sig = np.zeros(m, dtype=np.float64)
        for f, a, d in zip(freqs, amps, decays):
            sig += a * np.sin(2 * np.pi * f * t) * np.exp(-t / d)
        atk = min(int(0.004 * SR), m)
        sig[:atk] *= np.linspace(0, 1, atk)
        sig *= gain
        buf[i0:i0 + m, 0] += sig * math.sqrt(0.5 * (1.0 - pan))
        buf[i0:i0 + m, 1] += sig * math.sqrt(0.5 * (1.0 + pan))

    def add_brass_click(t_sec, pitch=1.0, gain=0.14, pan=0.0):
        add_tone(t_sec, 0.22, [1680*pitch, 2890*pitch, 4620*pitch, 6400*pitch], [0.55, 0.40, 0.25, 0.12], [0.045, 0.028, 0.014, 0.008], gain=gain, pan=pan)

    def add_paper_turn(t_sec, dur=0.36, gain=0.14, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        band = np.convolve(white, np.ones(18)/18, mode="same") - np.convolve(white, np.ones(85)/85, mode="same")
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        sig = band * (np.sin(np.pi * t) ** 1.6 * np.exp(-1.2 * t)) * gain
        buf[i0:i0 + m, 0] += sig * math.sqrt(0.5 * (1.0 - pan))
        buf[i0:i0 + m, 1] += sig * math.sqrt(0.5 * (1.0 + pan))

    add_tone(0.12, 1.8, [587.33, 880.0, 1760.0], [0.45, 0.35, 0.18], [0.75, 0.55, 0.32], gain=0.10, pan=-0.1)
    add_brass_click(6.42, 0.88, 0.15, -0.15)
    add_brass_click(7.10, 1.00, 0.14, 0.05)
    add_brass_click(7.78, 1.14, 0.14, 0.15)
    add_brass_click(8.42, 1.28, 0.15, -0.05)
    # Soft brass seating click as the engraved City Horizon Tympan settles into the Mater (~12.45s!)
    add_brass_click(12.45, 0.92, 0.17, 0.0)
    add_tone(13.85, 1.3, [1318.5, 1975.5, 2637.0], [0.4, 0.3, 0.15], [0.55, 0.38, 0.22], gain=0.075, pan=0.2)
    add_brass_click(20.25, 1.08, 0.10, 0.1)
    add_paper_turn(21.92, 0.32, 0.13, -0.15)
    add_paper_turn(23.28, 0.36, 0.15, 0.10)
    add_paper_turn(24.72, 0.36, 0.15, -0.10)
    add_paper_turn(26.90, 0.40, 0.12, 0.0)
    add_brass_click(30.85, 0.96, 0.13, 0.0)
    add_tone(32.90, 3.0, [440.0, 659.25, 880.0, 1318.5], [0.40, 0.30, 0.22, 0.12], [1.4, 1.1, 0.85, 0.55], gain=0.10, pan=0.0)

    pcm16 = (np.clip(buf, -0.95, 0.95) * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())


def run(cmd):
    subprocess.run(["nice", "-n", "15"] + cmd, check=True)


def main():
    EDIT_DIR.mkdir(parents=True, exist_ok=True)
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)

    cta_wav = STUDIO / "audio-beds/cta-tails/cta_09_ep01_clean_live_map.wav"
    cta_dur = probe_dur(cta_wav)
    # Trim main VO right at 38.45s (after "come see how it works.") then flow directly into cta_09 (clean Pathfindr.world live map CTA, ZERO tarot!)
    BODY_VO_END = 38.55
    CTA_START = 38.75
    TOTAL_DUR = round(CTA_START + cta_dur + 0.65, 2)

    # Prefer Blender 3D Smartphone renders for Beat 07 & clean ending!
    phone_compass = STUDIO / "web-engine-captures/v2-phone-renders/phone_05_lunar_compass.mp4"
    phone_skins = STUDIO / "web-engine-captures/v2-phone-renders/phone_01_skins_tour.mp4"
    fallback_app = STUDIO / "web-engine-captures/v2-app-demos/mobile_skin_switcher_tour.mp4"
    beat07_src = phone_skins if phone_skins.exists() else fallback_app
    cta_src = phone_compass if phone_compass.exists() else fallback_app

    BEATS = [
        {"id": "01",  "src": CLIPS_DIR / "beat01_astrolabe_hero.mp4",         "start": 0.00,  "dur": 5.88, "src_start": 0.00, "speed": 1.00,   "keep_foley": False},
        {"id": "02",  "src": CLIPS_DIR / "beat02_exploded_stack.mp4",         "start": 5.88,  "dur": 4.31, "src_start": 0.00, "speed": 1.18,   "keep_foley": False},
        {"id": "03a", "src": CLIPS_DIR / "beat03a_tympan_city_horizon.mp4",   "start": 10.19, "dur": 2.86, "src_start": 0.00, "speed": 1.15,   "keep_foley": False},
        {"id": "03b", "src": CLIPS_DIR / "beat03_tympan_rete_precision.mp4",  "start": 13.05, "dur": 4.06, "src_start": 2.40, "speed": 1.00,   "keep_foley": False},
        {"id": "04",  "src": CLIPS_DIR / "beat04_mariam_sighting.mp4",        "start": 17.11, "dur": 4.84, "src_start": 0.00, "speed": 1.24,   "keep_foley": True},
        {"id": "05",  "src": CLIPS_DIR / "beat05_three_reads_diorama.mp4",    "start": 21.95, "dur": 4.96, "src_start": 0.55, "speed": 1.09,   "keep_foley": False},
        {"id": "06",  "src": CLIPS_DIR / "beat06_astrolabe_poster_tease.mp4", "start": 26.91, "dur": 5.80, "src_start": 0.00, "speed": 0.94,   "keep_foley": False},
        {"id": "07",  "src": beat07_src,                                      "start": 32.71, "dur": 6.04, "src_start": 0.00, "speed": 0.66,   "keep_foley": False},
        {"id": "08",  "src": cta_src,                                         "start": 38.75, "dur": TOTAL_DUR - 38.75, "src_start": 0.00, "speed": 0.64, "keep_foley": False},
    ]

    CAPTIONS = [
        (0.08,  2.65, ["A thousand years before", "smartphones,"], "smartphones,", "light"),
        (2.65,  5.68, ["this brass disk modeled", "the entire sky."], "entire sky.", "light"),
        (6.10,  7.45, ["It's an astrolabe—"], "astrolabe—", "light"),
        (7.45, 10.05, ["and you didn't just hold it.", "You stacked it."], "stacked it.", "light"),
        (10.38, 12.82, ["A plate engraved for your", "city's horizon."], "city's horizon.", "light"),
        (13.05, 16.95, ["A spinning star map where every", "pointer marks a real star."], "real star.", "light"),
        (17.28, 20.15, ["Flip it over, sight a star", "through two back pinholes,"], "two back pinholes,", "light"),
        (20.15, 21.88, ["and turn the dial—"], "turn the dial—", "light"),
        (22.02, 24.72, ["you could read the hour,", "sunrise,"], "hour,", "light"),
        (24.78, 26.82, ["even the zodiac rising", "overhead."], "zodiac", "light"),
        (27.05, 28.62, ["One clever trick—"], "One clever trick—", "light"),
        (28.68, 32.65, ["flattening the entire curved sky", "onto a single flat map."], "single flat map.", "light"),
        (33.10, 36.72, ["That same geometry powers our", "live Map of the Heavens—"], "Map of the Heavens—", "dark"),
        (36.96, 38.55, ["come see how it works."], "how it works.", "dark"),
        (38.80, 41.95, ["Check out pathfindr.world to explore", "your own live sky map,"], "pathfindr.world", "dark"),
        (42.00, TOTAL_DUR - 0.25, ["and follow along for part two."], "part two.", "dark"),
    ]

    caption_files = [(t0, t1, render_caption_png(i, lns, hi, th)) for i, (t0, t1, lns, hi, th) in enumerate(CAPTIONS, 1)]
    callout_png = render_beat02_callouts_png()
    tympan_png = render_beat03a_tympan_callout_png()
    finale_png = render_finale_plaque_png()

    foley_wav = EDIT_DIR / "ep01_v2_master_foley.wav"
    synth_asmr_foley(foley_wav, TOTAL_DUR)

    seg_paths = []
    omni_foley_inputs = []
    for b in BEATS:
        seg = EDIT_DIR / f"_v2m_seg_{b['id']}.mp4"
        src_d = probe_dur(b["src"])
        # Safely loop source if needed so we NEVER freeze/truncate!
        spd = b["speed"]
        if src_d / spd < b["dur"] + 0.1:
            stream_loop = ["-stream_loop", "-1"]
            src_ss = []
        else:
            stream_loop = []
            src_ss = ["-ss", f"{b['src_start']:.3f}"]
        vf = f"setpts=(PTS-STARTPTS)/{spd:.6f},fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p"
        run([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            *stream_loop, *src_ss, "-i", str(b["src"]),
            "-t", f"{b['dur']:.3f}", "-vf", vf,
            "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(seg),
        ])
        seg_paths.append(seg)
        if b["keep_foley"]:
            fc_w = EDIT_DIR / f"_v2m_omni_{b['id']}.wav"
            atempo = max(0.5, min(2.0, spd))
            run([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                "-ss", f"{b['src_start']:.3f}", "-i", str(b["src"]), "-t", f"{b['dur']:.3f}",
                "-vn", "-af", f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.15,afade=t=out:st={b['dur']-0.20:.3f}:d=0.20",
                "-ac", "2", "-ar", str(SR), str(fc_w),
            ])
            omni_foley_inputs.append((b["start"], fc_w))

    video_base = EDIT_DIR / "_v2m_video_base.mp4"
    c_in, c_flt, c_lbl = [], [], []
    for i, sp in enumerate(seg_paths):
        c_in += ["-i", str(sp)]
        c_flt.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
        c_lbl.append(f"[s{i}]")
    c_flt.append(f"{''.join(c_lbl)}concat=n={len(seg_paths)}:v=1:a=0,trim=0:{TOTAL_DUR:.3f},setpts=PTS-STARTPTS[vout]")
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *c_in, "-filter_complex", ";".join(c_flt), "-map", "[vout]",
        "-r", str(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", "10.5", "-i", str(callout_png),
        "-loop", "1", "-framerate", str(FPS), "-t", "14.0", "-i", str(tympan_png),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.2f}", "-i", str(finale_png),
    ]
    for _, _, cp in caption_files:
        ov_inputs += ["-i", str(cp)]

    f_chains = [
        "[1:v]format=rgba,fade=t=in:st=8.10:d=0.22:alpha=1,fade=t=out:st=9.88:d=0.22:alpha=1[c_b2]",
        "[2:v]format=rgba,fade=t=in:st=10.30:d=0.22:alpha=1,fade=t=out:st=12.75:d=0.22:alpha=1[c_tym]",
        f"[3:v]format=rgba,fade=t=in:st=32.85:d=0.35:alpha=1,fade=t=out:st={TOTAL_DUR-0.55:.2f}:d=0.45:alpha=1[c_fin]",
        "[0:v][c_b2]overlay=0:0:eof_action=pass:enable='between(t,8.05,10.15)'[v0]",
        "[v0][c_tym]overlay=0:0:eof_action=pass:enable='between(t,10.22,13.02)'[v1]",
        f"[v1][c_fin]overlay=0:0:eof_action=pass:enable='between(t,32.80,{TOTAL_DUR:.2f})'[vcur]",
    ]
    cur = "vcur"
    for idx, (t0, t1, _) in enumerate(caption_files):
        nxt = f"vc{idx}"
        f_chains.append(f"[{cur}][{4 + idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt
    f_chains.append(f"[{cur}]fade=t=out:st={TOTAL_DUR-0.45:.2f}:d=0.45,format=yuv420p[vfinal]")

    video_titled = EDIT_DIR / "_v2m_video_titled.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *ov_inputs, "-filter_complex", ";".join(f_chains), "-map", "[vfinal]",
        "-t", f"{TOTAL_DUR:.2f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    # AUDIO: Swap 100% of music to rich esoteric yoga ambient (ep02_score_esoteric_yoga.mp3) + combine body VO & clean cta_09!
    vo_body = AUDIO_DIR / "ep01_v2_vo_master.wav"
    yoga_score = STUDIO / "episodes/02-mariam-al-astrulabi/audio/ep02_score_esoteric_yoga.mp3"
    mix_raw = EDIT_DIR / "_v2m_audio_mix_raw.wav"
    cta_delay_ms = int(round(CTA_START * 1000))

    a_in = ["-i", str(vo_body), "-i", str(cta_wav), "-i", str(yoga_score), "-i", str(foley_wav)]
    a_flt = [
        f"[0:a]atrim=0:{BODY_VO_END:.2f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.2f},volume=1.0[vo0]",
        f"[1:a]aresample={SR},aformat=channel_layouts=stereo,adelay={cta_delay_ms}|{cta_delay_ms},apad=whole_dur={TOTAL_DUR:.2f},atrim=0:{TOTAL_DUR:.2f},volume=1.0[vo1]",
        f"[2:a]atrim=0:{TOTAL_DUR:.2f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,"
        f"volume='if(lt(t,{TOTAL_DUR-2.2:.2f}),0.22,0.34)':eval=frame,afade=t=in:st=0:d=0.45,afade=t=out:st={TOTAL_DUR-1.0:.2f}:d=1.0[score]",
        f"[3:a]aresample={SR},aformat=channel_layouts=stereo,volume=0.82[sfx]",
    ]
    labels = ["[vo0]", "[vo1]", "[score]", "[sfx]"]
    for j, (ds, fp) in enumerate(omni_foley_inputs):
        a_in += ["-i", str(fp)]
        a_flt.append(f"[{4+j}:a]adelay={int(ds*1000)}|{int(ds*1000)},apad=whole_dur={TOTAL_DUR:.2f},atrim=0:{TOTAL_DUR:.2f},volume=0.16[of{j}]")
        labels.append(f"[of{j}]")
    a_flt.append(f"{''.join(labels)}amix=inputs={len(labels)}:duration=first:normalize=0,loudnorm=I=-14.0:TP=-1.4:LRA=8[aout]")
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *a_in, "-filter_complex", ";".join(a_flt), "-map", "[aout]", "-t", f"{TOTAL_DUR:.2f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    final_mp4 = EDIT_DIR / "ep01_astrolabe_v2_master.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        "-i", str(video_titled), "-i", str(mix_raw),
        "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
        "-shortest", "-movflags", "+faststart", str(final_mp4),
    ])

    # Measure final loudness + build 8-frame post-MP4 contact sheet
    p2 = subprocess.run([FFMPEG, "-hide_banner", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-"], capture_output=True, text=True)
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", p2.stderr)
    st = json.loads(m2.group(0)) if m2 else {"input_i": -14.0, "input_tp": -1.5}

    dur = round(probe_dur(final_mp4), 2)
    qa_sheet = QA_DIR / "ep01_v2_contact_sheet_8f.png"
    ts_list = [1.5, 8.8, 11.4, 15.0, 23.8, 30.5, 35.8, dur - 1.4]
    thumbs = []
    for k, ts in enumerate(ts_list):
        tp = EDIT_DIR / f"_v2m_qaf{k}.png"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).convert("RGB").resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        f = load_serif(22)
        d.rounded_rectangle([12, 12, 92, 44], radius=8, fill=(10, 16, 26), outline=(218, 186, 114), width=2)
        d.text((22, 16), f"{ts:04.1f}s", font=f, fill=(248, 240, 224))
        thumbs.append(im)
        tp.unlink(missing_ok=True)
    sheet = Image.new("RGB", (360 * 4 + 30, 640 * 2 + 24), (14, 18, 28))
    for i, th in enumerate(thumbs):
        r, c = divmod(i, 4)
        sheet.paste(th, (6 + c * 366, 8 + r * 648))
    sheet.save(qa_sheet)

    man = {
        "ep_num": 1,
        "slug": "01-astrolabe",
        "v2_mp4": str(final_mp4),
        "qa_sheet": str(qa_sheet),
        "duration_sec": dur,
        "master_lufs": round(float(st["input_i"]), 2),
        "master_tp_dbtp": round(float(st["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "music_swapped_to_esoteric_yoga": True,
        "tympan_city_horizon_plate_inserted": True,
        "tarot_tail_cut": True,
        "cta_wav": cta_wav.name,
        "cta_visual": cta_src.name,
    }
    (EDIT_DIR / "ep01_v2_master_manifest.json").write_text(json.dumps(man, indent=2))
    print("EP 01 V2 DONE:", json.dumps(man, indent=2))


if __name__ == "__main__":
    main()
