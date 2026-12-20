#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 01 (The Astrolabe) MVP Assembler
Cuts Beats 01–07 tightly to the transcribed Gemini 3.8 Flash TTS (Leda) VO,
composites crisp native lo-fi editorial captions + Beat 02 anatomical callouts +
Beat 07 Map of the Heavens end tag, synthesizes tactile ASMR foley, mixes Lyria 3.5
score with voice-priority ducking, and exports the 1080x1920 24fps H.264/AAC MVP.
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
EP_DIR = REPO_ROOT / "video-studio" / "episodes" / "01-astrolabe"
CLIPS_DIR = EP_DIR / "video-clips"
AUDIO_DIR = EP_DIR / "audio"
EDIT_DIR = EP_DIR / "edit"
OVERLAYS_DIR = EDIT_DIR / "overlays"
QA_DIR = EP_DIR / "qa"

FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920
FPS = 24
TOTAL_DUR = 40.00
SR = 48000

# Exact VO-synced beat windows (sum = 40.00s)
BEATS = [
    {"id": "01", "src": CLIPS_DIR / "beat01_astrolabe_hero.mp4",       "start": 0.00,  "dur": 5.65, "src_start": 0.00, "speed": 1.00, "keep_foley": False},
    {"id": "02", "src": CLIPS_DIR / "beat02_exploded_stack.mp4",       "start": 5.65,  "dur": 4.70, "src_start": 0.00, "speed": 1.00, "keep_foley": False},
    {"id": "03", "src": CLIPS_DIR / "beat03_tympan_rete_precision.mp4","start": 10.35, "dur": 7.30, "src_start": 0.30, "speed": 1.00, "keep_foley": False},
    {"id": "04", "src": CLIPS_DIR / "beat04_mariam_sighting.mp4",      "start": 17.65, "dur": 4.80, "src_start": 0.00, "speed": 1.25, "keep_foley": True},
    {"id": "05", "src": CLIPS_DIR / "beat05_three_reads_diorama.mp4",  "start": 22.45, "dur": 5.40, "src_start": 0.45, "speed": 1.16, "keep_foley": False},
    {"id": "06", "src": CLIPS_DIR / "beat06_mariam_workshop.mp4",      "start": 27.85, "dur": 5.20, "src_start": 0.00, "speed": 0.9615, "keep_foley": True},
    {"id": "07", "src": CLIPS_DIR / "beat07_heavens_portal.mp4",       "start": 33.05, "dur": 6.95, "src_start": 0.00, "speed": 1.00, "keep_foley": False},
]

# Crisp lo-fi social captions synced directly to ep01_vo_subtitles.srt
CAPTIONS = [
    (0.05,  2.55, ["A thousand years before", "smartphones,"], "smartphones,", "light"),
    (2.55,  5.48, ["this brass disk modeled", "the entire sky."], "entire sky.", "light"),
    (5.85,  7.05, ["It's an astrolabe."], "astrolabe.", "light"),
    (7.25, 10.18, ["And you didn't just hold it,", "you stacked it."], "stacked it.", "light"),
    (10.55, 13.75, ["A plate engraved for your", "city's horizon,"], "city's horizon,", "light"),
    (13.75, 17.40, ["a spinning star map where every", "pointer marks a real star."], "real star.", "light"),
    (17.95, 20.55, ["Flip it over, sight a star", "through two back pinholes"], "two back pinholes", "light"),
    (20.55, 22.30, ["and turn the dial."], "turn the dial.", "light"),
    (22.65, 25.35, ["You could read the hour,", "sunrise,"], "hour,", "light"),
    (25.35, 27.60, ["even the zodiac rising", "overhead."], "zodiac", "light"),
    (28.15, 30.75, ["Makers like Mariam al-Astrulabi"], "Mariam al-Astrulabi", "light"),
    (30.75, 32.80, ["turned sky math into pure art."], "pure art.", "light"),
    (33.35, 36.62, ["That same geometry powers our", "live Map of the Heavens."], "Map of the Heavens.", "dark"),
    (36.75, 38.35, ["Come see how it works."], "how it works.", "dark"),
]


def load_sans(size: int, bold: bool = True):
    try:
        # Avenir Next.ttc index 1 = Demi Bold, index 0 = Regular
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
    # Lower social safe zone (above Reels/TikTok bottom captions/UI bar, below focal subject)
    y_center = 1545
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 18, 24, 120)
        bg_col = (12, 46, 58, 222)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 36)
        bg_col = (250, 243, 230, 232)
        border_col = (198, 155, 73, 130)
        base_col = (46, 36, 33, 255)
        hi_col = (209, 93, 74, 255)

    # Soft cast shadow + rounded archival card pill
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
    """Crisp editorial anatomical callout labels aligned to the 5 exploded layers in beat02_exploded_stack.mp4."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font_lbl = load_serif(30, italic=False)
    font_sub = load_serif(22, italic=True)

    # Coordinates calibrated visually against beat02_contact_sheet.png frames 3–4 (1080x1920)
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
        # Hairline pointer + coral dot
        lx0 = tx + tw + 18
        lx1 = max(lx0 + 24, target_x)
        draw.line([(lx0, y + 2), (lx1, y + 2)], fill=line_col, width=2)
        draw.ellipse([lx1 - 5, y - 3, lx1 + 5, y + 7], fill=accent)

    out = OVERLAYS_DIR / "beat02_callouts.png"
    img.save(out)
    return out


def render_beat07_endtag_png() -> Path:
    """Clean, understated non-ad editorial end title sitting in open deep-teal sky above the Rete."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font_title = load_serif(58, italic=False)
    font_sub = load_serif(32, italic=True)

    title = "MAP OF THE HEAVENS"
    sub = "pathfindr.world"
    cx = W / 2.0

    # Subtle translucent dark halo for crystal readability over stars
    tw = draw.textlength(title, font=font_title)
    sw = draw.textlength(sub, font=font_sub)
    bw = max(tw, sw) + 96
    draw.rounded_rectangle([cx - bw / 2, 185, cx + bw / 2, 340], radius=24, fill=(8, 34, 44, 175), outline=(246, 204, 98, 120), width=2)

    draw.text((cx - tw / 2, 204), title, font=font_title, fill=(246, 204, 98, 255))
    draw.line([(cx - 110, 278), (cx + 110, 278)], fill=(246, 204, 98, 150), width=2)
    draw.text((cx - sw / 2, 288), sub, font=font_sub, fill=(250, 243, 230, 235))

    out = OVERLAYS_DIR / "beat07_endtag.png"
    img.save(out)
    return out


def synth_asmr_foley(out_wav: Path):
    """Synthesize subtle, organic ASMR mechanical brass, paper-flip, and harmonic chime cues at 48kHz stereo."""
    n = int(TOTAL_DUR * SR)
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
        # Soft anti-click 4ms attack
        atk = min(int(0.004 * SR), m)
        sig[:atk] *= np.linspace(0, 1, atk)
        sig *= gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_brass_click(t_sec, pitch=1.0, gain=0.14, pan=0.0):
        # Crisp tactile machined-brass detent click (short metallic transient + muted resonance)
        add_tone(
            t_sec, 0.22,
            freqs=[1680 * pitch, 2890 * pitch, 4620 * pitch, 6400 * pitch],
            amps=[0.55, 0.40, 0.25, 0.12],
            decays=[0.045, 0.028, 0.014, 0.008],
            gain=gain, pan=pan,
        )

    def add_paper_turn(t_sec, dur=0.38, gain=0.13, pan=0.0):
        # Shaped filtered noise simulating heavy archival cotton cardstock sliding softly
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        # Simple 2-stage moving-average smoothing -> gentle bandpass feel
        low1 = np.convolve(white, np.ones(18) / 18, mode="same")
        low2 = np.convolve(white, np.ones(85) / 85, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        env = np.sin(np.pi * t) ** 1.6 * np.exp(-1.2 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    # 1. Opening gentle brass shimmer on Beat 01 hero reveal
    add_tone(0.12, 1.8, [587.33, 880.0, 1760.0, 2637.0], [0.45, 0.35, 0.18, 0.08], [0.75, 0.55, 0.32, 0.18], gain=0.10, pan=-0.1)

    # 2. Beat 02 mechanical 5-layer separation clicks (aligned to frames 15–75 of beat02 starting at 5.65s)
    add_brass_click(6.28, pitch=0.88, gain=0.15, pan=-0.15)
    add_brass_click(7.05, pitch=1.00, gain=0.14, pan=0.05)
    add_brass_click(7.78, pitch=1.14, gain=0.14, pan=0.15)
    add_brass_click(8.48, pitch=1.28, gain=0.15, pan=-0.05)

    # 3. Beat 03 crystalline star-pointer chime glints over spinning Rete
    add_tone(14.35, 1.3, [1318.5, 1975.5, 2637.0], [0.4, 0.3, 0.15], [0.55, 0.38, 0.22], gain=0.075, pan=0.2)
    add_tone(15.65, 1.5, [1567.98, 2349.3, 3135.9], [0.4, 0.25, 0.12], [0.60, 0.40, 0.20], gain=0.08, pan=-0.2)

    # 4. Beat 04 subtle brass alidade tick as Mariam turns dial
    add_brass_click(20.65, pitch=1.08, gain=0.10, pan=0.1)
    add_brass_click(21.10, pitch=1.12, gain=0.09, pan=0.12)

    # 5. Beat 05 archival cotton-paper folio turns synced to exact card swaps (23.78s -> sunrise, 25.50s -> zodiac)
    add_paper_turn(22.42, dur=0.34, gain=0.13, pan=-0.15)
    add_paper_turn(23.75, dur=0.38, gain=0.15, pan=0.10)
    add_paper_turn(25.48, dur=0.38, gain=0.15, pan=-0.10)

    # 6. Beat 07 luminous harmonic celestial chime bloom entering Map of the Heavens vault
    add_tone(33.05, 3.2, [440.0, 659.25, 880.0, 1318.5, 1760.0], [0.42, 0.32, 0.26, 0.15, 0.08], [1.4, 1.2, 0.95, 0.65, 0.42], gain=0.11, pan=0.0)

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

    print("1/5 Generating editorial caption, callout & end-tag RGBA overlays...")
    caption_files = []
    for i, (t0, t1, lines, hi, theme) in enumerate(CAPTIONS, 1):
        p = render_caption_png(i, lines, hi, theme)
        caption_files.append((t0, t1, p))
    callout_png = render_beat02_callouts_png()
    endtag_png = render_beat07_endtag_png()

    print("2/5 Synthesizing organic ASMR brass/paper/chime foley bed...")
    foley_wav = EDIT_DIR / "ep01_foley_sfx.wav"
    synth_asmr_foley(foley_wav)

    print("3/5 Normalizing & conforming all 7 video beats to exact VO timeline (1080x1920 @ 24fps)...")
    seg_paths = []
    omni_foley_inputs = []
    for b in BEATS:
        seg = EDIT_DIR / f"_seg_beat{b['id']}.mp4"
        vf = f"setpts=(PTS-STARTPTS)/{b['speed']:.6f},fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
        run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{b['src_start']:.3f}",
            "-i", str(b["src"]),
            "-t", f"{b['dur']:.3f}",
            "-vf", vf,
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(seg),
        ])
        seg_paths.append(seg)

        if b["keep_foley"]:
            # Extract & time-stretch native Omni foley slightly tucked in mix
            foley_clip = EDIT_DIR / f"_omni_foley_beat{b['id']}.wav"
            atempo = max(0.5, min(2.0, b["speed"]))
            run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{b['src_start']:.3f}",
                "-i", str(b["src"]),
                "-t", f"{b['dur']:.3f}",
                "-vn", "-af", f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.15,afade=t=out:st={b['dur']-0.20:.3f}:d=0.20",
                "-ac", "2", "-ar", str(SR),
                str(foley_clip),
            ])
            omni_foley_inputs.append((b["start"], foley_clip))

    # Re-encode cleanly via filter_complex concat (uniform timebase 1/24000, zero PTS jump!) + 0.25s dissolve into Beat 07
    video_base = EDIT_DIR / "_video_base.mp4"
    c_inputs = []
    c_filters = []
    c_labels = []
    for i, sp in enumerate(seg_paths[:6]):
        c_inputs += ["-i", str(sp)]
        c_filters.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
        c_labels.append(f"[s{i}]")
    c_inputs += ["-i", str(CLIPS_DIR / "beat07_heavens_portal.mp4")]
    c_filters.append(f"{''.join(c_labels)}concat=n=6:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v01_06]")
    c_filters.append(
        f"[6:v]fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p,"
        f"tpad=stop_mode=clone:stop_duration=0.40,settb=AVTB,setpts=PTS-STARTPTS[v07]"
    )
    c_filters.append(f"[v01_06][v07]xfade=transition=fade:duration=0.25:offset=32.80,trim=0:{TOTAL_DUR:.2f},setpts=PTS-STARTPTS[vout]")
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *c_inputs,
        "-filter_complex", ";".join(c_filters),
        "-map", "[vout]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    print("4/5 Compositing captions, Beat 02 callouts & Beat 07 end tag + mastering audio mix...")
    # Build fast overlay filtergraph (use -loop 1 -t 40 on faded PNGs instead of slow loop=-1 filter)
    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", "11.0", "-i", str(callout_png),
        "-loop", "1", "-framerate", str(FPS), "-t", "40.0", "-i", str(endtag_png),
    ]
    for _, _, cp in caption_files:
        ov_inputs += ["-i", str(cp)]

    f_chains = []
    f_chains.append("[1:v]format=rgba,fade=t=in:st=8.00:d=0.25:alpha=1,fade=t=out:st=10.00:d=0.25:alpha=1[callouts]")
    f_chains.append("[2:v]format=rgba,fade=t=in:st=36.60:d=0.40:alpha=1,fade=t=out:st=39.45:d=0.45:alpha=1[endtag]")
    f_chains.append("[0:v][callouts]overlay=0:0:eof_action=pass:enable='between(t,7.95,10.30)'[v_c0]")
    f_chains.append("[v_c0][endtag]overlay=0:0:eof_action=pass:enable='between(t,36.55,39.95)'[v_cur0]")

    cur = "v_cur0"
    for idx, (t0, t1, _) in enumerate(caption_files):
        in_idx = 3 + idx
        nxt = f"v_cap{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt

    video_titled = EDIT_DIR / "_video_titled.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", f"[{cur}]",
        "-t", f"{TOTAL_DUR:.2f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    # Master audio mix: VO (-14 LUFS) + ducked Lyria 3.5 score + synthesized ASMR foley + Beat 04 & 06 Omni foley
    vo_path = AUDIO_DIR / "ep01_vo_master.wav"
    score_path = AUDIO_DIR / "ep01_score_lyria.mp3"
    mix_raw = EDIT_DIR / "_audio_mix_raw.wav"

    a_inputs = ["-i", str(vo_path), "-i", str(score_path), "-i", str(foley_wav)]
    a_chains = [
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.2f},volume=1.0[vo]",
        # Ducked score (-11.5 dB under VO, smooth swell from 37.6s to 39.2s, soft fade out to 40.0s)
        f"[1:a]atrim=0:{TOTAL_DUR:.2f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,"
        f"volume='if(lt(t,37.6),0.25,if(lt(t,38.4),0.25+0.20*(t-37.6)/0.8,0.45))':eval=frame,"
        f"afade=t=in:st=0:d=0.45,afade=t=out:st=39.00:d=1.00[score]",
        f"[2:a]aresample={SR},aformat=channel_layouts=stereo,volume=0.85[sfx]",
    ]
    mix_labels = ["[vo]", "[score]", "[sfx]"]
    for j, (delay_s, fpath) in enumerate(omni_foley_inputs):
        in_i = 3 + j
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(f"[{in_i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.2f},atrim=0:{TOTAL_DUR:.2f},volume=0.18[{lbl}]")
        mix_labels.append(f"[{lbl}]")

    a_chains.append(f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,alimiter=limit=-1.5dB:level=false[amix]")
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.2f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Measure integrated LUFS of final mix & gently trim to -14.0 LUFS
    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    cur_i = float(stats["input_i"])
    trim_db = -14.0 - cur_i
    print(f"   Raw mix loudness: {cur_i:.2f} LUFS -> applying {trim_db:+.2f} dB master trim")

    final_mp4 = EDIT_DIR / "ep01_astrolabe_mvp_v1.mp4"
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

    # Measure final master loudness & ffprobe specs
    proc2 = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc2.stderr)
    final_stats = json.loads(m2.group(0))

    print("5/5 Extracting 8-frame QA contact sheet + poster frame of final MVP...")
    poster_png = EDIT_DIR / "ep01_mvp_poster.png"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-ss", "1.50", "-i", str(final_mp4), "-vframes", "1", str(poster_png),
    ])

    qa_sheet = QA_DIR / "ep01_mvp_v1_contact_sheet_8f.png"
    # Extract 8 representative frames across all 7 beats (1.5s, 6.2s, 9.2s, 14.5s, 20.0s, 26.2s, 30.2s, 37.8s)
    sample_ts = [1.5, 6.2, 9.2, 14.5, 20.0, 26.2, 30.2, 37.8]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_qa_f{k}.png"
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
    (EDIT_DIR / "ep01_mvp_v1_manifest.json").write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
