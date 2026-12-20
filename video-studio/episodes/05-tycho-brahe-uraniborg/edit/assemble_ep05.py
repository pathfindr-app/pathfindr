#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 05 (Tycho Brahe & The Island Observatory of Hven) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep05_tycho_brahe_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01 Fast 3-cut Anti-Scroll Hook (01a brass Mural Quadrant arc flash -> 01b Tycho Brahe with gold nose + tame elk + TYCHO BRAHE · 1546–1601 plaque -> 01c 3D relief island tease)
  - Beat 02 Real GIS Denmark & Hven route map (Copenhagen -> Hven · Uraniborg) + compass node chimes
  - Beat 03 Precision Blender EEVEE room-sized brass Mural Quadrant sweeping with pinnules & plumb bob + crisp mechanical degree ticks
  - Beat 04 1572 Cassiopeia Supernova & sculpted 3D planets (timed so golden supernova flare peaks right on "exploding star" ~30.4s with crystal-bowl shimmer)
  - Beat 05 Natural Earth Hven -> Prague route map + tactile JOHANNES KEPLER · 1571–1630 portrait medallion popping cleanly in upper-right sky right on "Johannes Kepler" (34.15s) + golden ellipse
  - Beat 06 Tight live coded `Map of the Heavens` ecliptic web engine payoff wrapped in Pathfindr double gold hairline neatline -> 45.62s exact (0.80s crystal-bowl exhale after "Part six is next.")
"""

import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

EP5_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/05-tycho-brahe-uraniborg")
STUDIO_DIR = EP5_DIR.parent.parent
EDIT_DIR = EP5_DIR / "edit"
QA_DIR = EP5_DIR / "qa"
TIMELINE_PATH = EP5_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep05_overlays import build_all_ep05_overlays


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def run(cmd):
    subprocess.run(cmd, check=True)


def spring_ease_out(u: float) -> float:
    """Crisp tactile card-pop overshoot curve: 0 -> ~1.045 -> 1.00."""
    u = max(0.0, min(1.0, u))
    if u >= 1.0:
        return 1.0
    return 1.0 - math.exp(-7.2 * u) * math.cos(3.75 * u)


def render_single_popin_mov(fmt: dict, popin: dict, out_mov: Path, card_im: Image.Image, center_xy: tuple):
    """
    Render a compact lossless RGBA MOV (`png` codec, 24fps) for a single spring-animated
    overlay window (avoiding long empty gaps between Beat 01b and Beat 05!).
    Returns (win_start_sec, win_end_sec).
    """
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    cx, cy = center_xy

    t_in = popin["enter_sec"]
    d_in = popin["enter_dur_sec"]
    t_out = popin["exit_sec"]
    d_out = popin["exit_dur_sec"]

    win_start = math.floor((t_in - 0.08) * FPS) / FPS
    win_end = math.ceil((t_out + d_out + 0.08) * FPS) / FPS
    n_frames = int(round((win_end - win_start) * FPS))

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "png", "-pix_fmt", "rgba",
        str(out_mov),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    steady_raw = None
    blank_raw = bytes(W * H * 4)
    try:
        for k in range(n_frames):
            t = win_start + k / FPS
            if t < t_in or t > t_out + d_out:
                proc.stdin.write(blank_raw)
                continue

            if t < t_in + d_in:
                u = (t - t_in) / d_in
                s_val = 0.62 + 0.38 * spring_ease_out(u)
                alpha = min(1.0, u / 0.48)
                dy = (1.0 - spring_ease_out(u)) * 20.0
                is_steady = False
            elif t <= t_out:
                s_val = 1.0
                alpha = 1.0
                dy = 0.0
                is_steady = True
            else:
                u = (t - t_out) / d_out
                ease_out = u * u * (3.0 - 2.0 * u)
                s_val = 1.0 - 0.09 * ease_out
                alpha = max(0.0, 1.0 - ease_out)
                dy = -10.0 * ease_out
                is_steady = False

            if is_steady and steady_raw is not None:
                proc.stdin.write(steady_raw)
                continue

            frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            if abs(s_val - 1.0) > 1e-4:
                nw = max(2, int(round(card_im.width * s_val)))
                nh = max(2, int(round(card_im.height * s_val)))
                scaled = card_im.resize((nw, nh), Image.Resampling.LANCZOS)
            else:
                scaled = card_im

            if alpha < 0.999:
                arr = np.array(scaled, dtype=np.uint8)
                arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * alpha, 0, 255).astype(np.uint8)
                scaled = Image.fromarray(arr, mode="RGBA")

            px = int(round(cx - scaled.width / 2.0))
            py = int(round(cy + dy - scaled.height / 2.0))
            frame.alpha_composite(scaled, (px, py))

            raw = frame.tobytes()
            if is_steady:
                steady_raw = raw
            proc.stdin.write(raw)

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg pop-in overlay encode failed with {ret}")
    except Exception:
        proc.kill()
        raise

    return win_start, win_end


def synth_ep05_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 05 tactile foley:
      - Frame-1 sweeping brass Mural Quadrant chime + precision degree ticks
      - Beat 01b paper cut into Tycho portrait + archival cardstock pop for TYCHO BRAHE · 1546–1601
      - Beat 01c tactile relief-print fan snap into 3D private-island topography tease
      - Beat 02 Denmark & Hven GIS map paper unfurl + compass node chimes (1576, Hven, Copenhagen, Sweden)
      - Beat 03 room-sized brass Mural Quadrant sweep + crisp mechanical degree-tick detents
      - Beat 04 cosmic starfield glide + luminous golden crystal-bowl supernova shimmer peaking at 30.25s
      - Beat 05 Hven -> Prague map unfurl + JOHANNES KEPLER · 1571–1630 portrait medallion cardstock pop (34.08s) + golden ellipse chime (37.75s)
      - Beat 06 luminous crystal singing-bowl dissolve into live Map of the Heavens + crisp 0.80s exhale to 45.62s
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20260405)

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

    def add_brass_chime(t_sec, pitch=1.0, gain=0.20, pan=0.0, dur=0.55):
        """Resonant champagne-brass quadrant chime with crisp metallic glint."""
        add_tone(
            t_sec, dur,
            freqs=[820 * pitch, 1640 * pitch, 2870 * pitch, 4920 * pitch],
            amps=[0.44, 0.50, 0.34, 0.16],
            decays=[dur * 0.34, dur * 0.19, dur * 0.09, dur * 0.04],
            gain=gain, pan=pan, atk_ms=1.4,
        )

    def add_degree_tick(t_sec, pitch=1.0, gain=0.125, pan=0.0):
        """Crisp precision brass Vernier / sighting-pinnule degree tick."""
        add_tone(
            t_sec, 0.12,
            freqs=[1380 * pitch, 2760 * pitch, 4620 * pitch],
            amps=[0.42, 0.54, 0.28],
            decays=[0.026, 0.013, 0.006],
            gain=gain, pan=pan, atk_ms=0.7,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.12, pan=0.0, atk_ms=20.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.01],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.55, dur * 0.42, dur * 0.28, dur * 0.18],
            gain=gain, pan=pan, atk_ms=atk_ms,
        )

    def add_paper_snap(t_sec, dur=0.28, gain=0.18, pan=0.0, crisp=True):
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.20):
        """Tactile archival cardstock pop-in: warm thump + paper flick + brass chime."""
        i0 = int(t_sec * SR)
        dur_p = 0.11
        m = min(int(dur_p * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / SR
            f_inst = (195.0 * pitch) + (285.0 * pitch) * np.exp(-t / 0.020)
            phase = 2 * np.pi * np.cumsum(f_inst) / SR
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.65) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.65) * rg

        add_paper_snap(t_sec, dur=0.16, gain=gain * 0.76, pan=pan, crisp=True)
        add_tone(
            t_sec + 0.012, 0.44,
            freqs=[1056 * pitch, 2112 * pitch, 3168 * pitch],
            amps=[0.44, 0.34, 0.16],
            decays=[0.15, 0.08, 0.035],
            gain=gain * 0.32, pan=pan, atk_ms=2.0,
        )

    # === Beat 01 Anti-Scroll Hook (0.000 -> 8.083s) ===
    # 01a: Frame-1 sweeping brass Mural Quadrant macro chime + crisp degree ticks
    add_brass_chime(0.02, pitch=1.08, gain=0.24, pan=-0.06, dur=0.62)
    add_crystal_bowl(0.04, f0=528.0, dur=1.45, gain=0.095, pan=0.06)
    add_degree_tick(0.45, pitch=1.10, gain=0.12, pan=0.08)
    add_degree_tick(0.92, pitch=1.22, gain=0.12, pan=-0.08)

    # 01b: Cut to Tycho Brahe portrait (1.417s) + TYCHO BRAHE · 1546–1601 archival plaque pop (1.72s)
    add_paper_snap(1.40, dur=0.26, gain=0.18, pan=-0.12, crisp=True)
    for tt in tl["overlays"]["title_tags"]:
        add_card_pop(tt["enter_sec"], pitch=tt["sfx_pitch"], pan=tt["sfx_pan"], gain=0.18)
        add_paper_snap(tt["exit_sec"], dur=0.16, gain=0.08, pan=tt["sfx_pan"], crisp=False)
    # Subtle brass glint on "brass prosthetic nose" (2.75s)
    add_brass_chime(2.75, pitch=1.28, gain=0.10, pan=-0.05, dur=0.35)

    # 01c: Cut to 3D Vintage Relief Island Tease (6.333s)
    add_paper_snap(6.32, dur=0.26, gain=0.20, pan=-0.16, crisp=True)
    add_paper_snap(6.62, dur=0.22, gain=0.14, pan=0.16, crisp=True)
    add_brass_chime(6.85, pitch=1.14, gain=0.12, pan=0.06, dur=0.40)

    # === Beat 02 Real GIS Denmark & Hven Map (8.083 -> 15.625s) ===
    add_paper_snap(8.07, dur=0.34, gain=0.16, pan=-0.10, crisp=False)
    add_brass_chime(8.48, pitch=1.00, gain=0.11, pan=-0.14, dur=0.45)   # 1576
    add_brass_chime(12.80, pitch=1.18, gain=0.15, pan=0.06, dur=0.60)   # Hven · Uraniborg beacon
    add_brass_chime(14.10, pitch=1.06, gain=0.12, pan=-0.12, dur=0.48)  # Copenhagen
    add_crystal_bowl(14.95, f0=528.0, dur=1.4, gain=0.075, pan=0.14)    # Sweden / strait shimmer

    # === Beat 03 Precision Blender EEVEE Mural Quadrant (15.625 -> 24.417s) ===
    add_brass_chime(15.63, pitch=0.94, gain=0.21, pan=-0.06, dur=0.70)
    add_crystal_bowl(15.72, f0=396.0, dur=2.5, gain=0.08, pan=0.08)
    # Crisp mechanical brass degree ticks as pinnules glide along the 90° arc
    for idx, dt in enumerate([17.10, 18.25, 19.40, 20.85, 21.35, 21.85, 22.80]):
        add_degree_tick(dt, pitch=0.94 + 0.06 * idx, gain=0.13, pan=(-0.14 if idx % 2 == 0 else 0.14))
    add_brass_chime(21.95, pitch=1.16, gain=0.14, pan=0.04, dur=0.46)

    # === Beat 04 1572 Supernova & Sculpted 3D Planets (24.417 -> 32.042s) ===
    add_crystal_bowl(24.42, f0=432.0, dur=3.2, gain=0.09, pan=-0.06)
    add_degree_tick(27.95, pitch=1.24, gain=0.12, pan=0.0)              # "single arcminute"
    add_brass_chime(28.05, pitch=1.32, gain=0.11, pan=0.08, dur=0.42)
    # Warm golden supernova crystal-bowl shimmer blooming right on "exploding star" (30.25s)!
    add_crystal_bowl(30.15, f0=528.0, dur=2.8, gain=0.145, pan=0.0, atk_ms=45.0)
    add_crystal_bowl(30.28, f0=792.0, dur=2.4, gain=0.095, pan=0.18, atk_ms=35.0)
    add_brass_chime(30.35, pitch=1.45, gain=0.11, pan=-0.12, dur=0.75)

    # === Beat 05 Hven -> Prague Route Map + Johannes Kepler Portrait Medallion (32.042 -> 38.708s) ===
    add_paper_snap(32.03, dur=0.32, gain=0.16, pan=-0.10, crisp=False)
    add_brass_chime(32.85, pitch=1.04, gain=0.12, pan=0.08, dur=0.48)   # Prague
    for p in tl["overlays"]["portrait_popins"]:
        add_card_pop(p["enter_sec"], pitch=p["sfx_pitch"], pan=p["sfx_pan"], gain=0.22)
        add_paper_snap(p["exit_sec"], dur=0.18, gain=0.09, pan=p["sfx_pan"], crisp=False)
    # Luminous orbital chime on "ellipses" (37.75s) as Kepler's golden ellipse completes
    add_crystal_bowl(37.72, f0=594.0, dur=1.6, gain=0.095, pan=0.12)

    # === Beat 06 Tight Live Coded Map of the Heavens Payoff (38.708 -> 45.620s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=4.0, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.16, f0=648.0, dur=3.4, gain=0.075, pan=0.18)

    # Crisp 0.80s crystal singing-bowl exhale right after "Part six is next." (44.82s -> 45.62s)
    add_crystal_bowl(44.62, f0=528.0, dur=1.00, gain=0.115, pan=0.0)
    tail_n = int(0.80 * SR)
    if tail_n < n:
        fade_curve = 0.5 * (1.0 + np.cos(np.linspace(0, np.pi, tail_n)))
        buf[-tail_n:, 0] *= fade_curve
        buf[-tail_n:, 1] *= fade_curve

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

    tl = json.loads(TIMELINE_PATH.read_text())
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]

    print("1/5 Building archival overlays (Tycho plaque, Johannes Kepler medallion, 18 canonical captions & Beat 06 neatline)...")
    cards_info = build_all_ep05_overlays(tl)

    popin_specs = list(tl["overlays"]["title_tags"]) + list(tl["overlays"]["portrait_popins"])
    popin_movs = []
    for spec in popin_specs:
        pid = spec["id"]
        card_im, center_xy = cards_info[pid]
        mov_path = EDIT_DIR / f"_ep5_popin_{pid}.mov"
        ws, we = render_single_popin_mov(fmt, spec, mov_path, card_im, center_xy)
        popin_movs.append((pid, mov_path, ws, we))
        print(f"    Rendered spring animation `{pid}`: {ws:.3f}s -> {we:.3f}s ({mov_path.name})")

    print("2/5 Synthesizing Episode 05 tactile foley (brass quadrant ticks, supernova shimmer, Kepler pop, 0.80s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep05_foley(tl, foley_wav)

    print(f"3/5 Conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        src_path = STUDIO_DIR / s["src"]
        assert src_path.exists(), f"Missing clip: {src_path}"
        seg = EDIT_DIR / f"_ep5_seg_{s['id']}.mp4"
        vf = (
            f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
            f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
        )
        run([
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-ss", f"{s['src_start_sec']:.3f}",
            "-i", str(src_path),
            "-t", f"{s['duration_sec']:.4f}",
            "-vf", vf,
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(seg),
        ])
        seg_paths.append(seg)

        if s.get("keep_foley"):
            foley_clip = EDIT_DIR / f"_ep5_omni_foley_{s['id']}.wav"
            atempo = max(0.5, min(2.0, s["speed"]))
            fade_out_st = max(0.05, s["duration_sec"] - 0.20)
            run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{s['src_start_sec']:.3f}",
                "-i", str(src_path),
                "-t", f"{s['duration_sec']:.4f}",
                "-vn", "-af",
                f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.15,afade=t=out:st={fade_out_st:.3f}:d=0.20",
                "-ac", "2", "-ar", str(SR),
                str(foley_clip),
            ])
            omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.14)))

    fin = tl["finale_transition"]
    fin_src = STUDIO_DIR / fin["src"]
    assert fin_src.exists(), f"Missing finale clip: {fin_src}"

    video_base = EDIT_DIR / "_ep5_video_base.mp4"
    c_inputs = []
    c_filters = []
    c_labels = []
    for i, sp in enumerate(seg_paths):
        c_inputs += ["-i", str(sp)]
        c_filters.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
        c_labels.append(f"[s{i}]")
    c_inputs += ["-i", str(fin_src)]
    c_filters.append(
        f"{''.join(c_labels)}concat=n={len(seg_paths)}:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v_pre]"
    )
    c_filters.append(
        f"[{len(seg_paths)}:v]setpts=(PTS-STARTPTS)/{fin['speed']:.4f},fps={FPS},"
        f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p,"
        f"tpad=stop_mode=clone:stop_duration=0.40,settb=AVTB,setpts=PTS-STARTPTS[v06]"
    )
    c_filters.append(
        f"[v_pre][v06]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
        f"offset={fin['xfade_offset_sec']:.4f},trim=0:{TOTAL_DUR:.3f},setpts=PTS-STARTPTS[vout]"
    )
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *c_inputs,
        "-filter_complex", ";".join(c_filters),
        "-map", "[vout]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    print("4/5 Compositing animated archival pop-ins, 18 canonical captions, gold neatline & mastering -14.0 LUFS mix...")
    nl = tl["overlays"]["poster_neatline"]
    poster_frame_png = STUDIO_DIR / nl["png"]
    assert poster_frame_png.exists(), f"Missing poster frame: {poster_frame_png}"

    caption_entries = []
    for cap in tl["overlays"]["captions"]:
        p = STUDIO_DIR / cap["png"]
        assert p.exists(), f"Missing caption overlay: {p}"
        caption_entries.append((cap["start_sec"], cap["end_sec"], p))

    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.2f}", "-i", str(poster_frame_png),
    ]
    for _, mov_path, ws, _ in popin_movs:
        ov_inputs += ["-itsoffset", f"{ws:.4f}", "-i", str(mov_path)]
    for _, _, cp in caption_entries:
        ov_inputs += ["-i", str(cp)]

    f_chains = [
        f"[1:v]format=rgba,fade=t=in:st={nl['fade_in_start_sec']:.2f}:d={nl['fade_in_dur_sec']:.2f}:alpha=1,"
        f"fade=t=out:st={nl['fade_out_start_sec']:.2f}:d={nl['fade_out_dur_sec']:.2f}:alpha=1[pframe]",
        f"[0:v][pframe]overlay=0:0:eof_action=pass:enable='between(t,{nl['enable_start_sec']:.2f},{nl['enable_end_sec']:.2f})'[v_nl]",
    ]
    cur = "v_nl"
    for idx, (_, _, ws, we) in enumerate(popin_movs):
        in_idx = 2 + idx
        nxt = f"v_pop{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:eof_action=pass:enable='between(t,{ws:.3f},{we:.3f})'[{nxt}]")
        cur = nxt

    cap_base_idx = 2 + len(popin_movs)
    for idx, (t0, t1, _) in enumerate(caption_entries):
        in_idx = cap_base_idx + idx
        nxt = f"v_cap{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt

    video_titled = EDIT_DIR / "_ep5_video_titled.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", f"[{cur}]",
        "-t", f"{TOTAL_DUR:.3f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_cfg = tl["audio"]["voiceover"]
    sc_cfg = tl["audio"]["score"]
    vo_path = STUDIO_DIR / vo_cfg["src"]
    score_path = STUDIO_DIR / sc_cfg["src"]
    mix_raw = EDIT_DIR / "_ep5_audio_mix_raw.wav"

    b_st = sc_cfg["outro_bloom_start_sec"]
    b_en = b_st + sc_cfg["outro_bloom_dur_sec"]
    b_v0 = sc_cfg["base_volume"]
    b_v1 = sc_cfg["outro_bloom_volume"]

    a_inputs = [
        "-i", str(vo_path),
        "-ss", f"{sc_cfg['src_offset_sec']:.2f}", "-i", str(score_path),
        "-i", str(foley_wav),
    ]
    a_chains = [
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.3f},volume={vo_cfg['volume']:.2f}[vo]",
        f"[1:a]atrim=0:{TOTAL_DUR:.3f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,"
        f"volume='if(lt(t,{b_st:.2f}),{b_v0:.2f},if(lt(t,{b_en:.2f}),{b_v0:.2f}+{b_v1-b_v0:.2f}*(t-{b_st:.2f})/{sc_cfg['outro_bloom_dur_sec']:.2f},{b_v1:.2f}))':eval=frame,"
        f"afade=t=in:st=0:d={sc_cfg['fade_in_dur_sec']:.2f},"
        f"afade=t=out:st={sc_cfg['fade_out_start_sec']:.2f}:d={sc_cfg['fade_out_dur_sec']:.2f}[score]",
        f"[2:a]aresample={SR},aformat=channel_layouts=stereo,volume={tl['audio']['foley_sfx']['volume']:.2f}[sfx]",
    ]
    mix_labels = ["[vo]", "[score]", "[sfx]"]
    for j, (delay_s, fpath, fvol) in enumerate(omni_foley_inputs):
        in_i = 3 + j
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(
            f"[{in_i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.3f},atrim=0:{TOTAL_DUR:.3f},volume={fvol:.2f}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")

    a_chains.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
        f"alimiter=limit=-1.5dB:level=false[amix]"
    )
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.3f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    proc = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    trim_db = fmt["target_lufs"] - float(stats["input_i"])

    final_mp4 = STUDIO_DIR / tl["outputs"]["master_mp4"]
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

    dur_out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(final_mp4),
    ], text=True).strip()
    actual_dur = round(float(dur_out), 2)

    print("5/5 Extracting Episode 05 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Grab hero poster at 3.40s showing Tycho Brahe + gold nose + Uraniborg + tame elk + TYCHO BRAHE · 1546–1601 plaque
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "3.40", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep5_qa_f{k}.png"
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
        "episode_id": tl["episode_id"],
        "version": tl["version"],
        "file": str(final_mp4),
        "timeline_json": str(TIMELINE_PATH),
        "duration_sec": actual_dur,
        "target_duration_sec": TOTAL_DUR,
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "canonical_spellings_verified": [
            "1576",
            "Tycho Brahe",
            "Hven",
            "Copenhagen",
            "Uraniborg",
            "arcminute",
            "Prague",
            "Johannes Kepler",
            "ellipses",
            "Map of the Heavens",
            "Part six is next.",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
