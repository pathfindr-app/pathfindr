#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 15
("The Great Pyramid of Giza: Earth's Hidden Dimensions" · Batch 3 — Week Three)
Modular Episode Assembler (`1080x1920`, `24fps`, H.264 CRF 17, 48kHz stereo AAC 192k, `-14.0 LUFS`):
  - Beat 01a Viral Hook (`ep15_omni_giza_golden.mp4` + `GIZA × 43,200 = EARTH` + elastic `popin_earth_scale_pyramid.png`)
  - Beat 01b Earth-Scale Showcase (`ep15_plate_giza_golden.png` Ken Burns + `POLAR RADIUS · EQUATOR`)
  - Beat 02  Nile Quarry GIS Route Map (`ep15_route_map.mp4`: Aswan -> Memphis -> Giza Plateau -> Heliopolis)
  - Beat 03  Nile Quarry Zoom + elastic `popin_limestone_blocks.png` + `2.3 MILLION BLOCKS`
  - Beat 04a Blender 5.3 Grease Pencil Hero Part 1 (`ep15_gp_giza_geometry.mp4` + `51.84° SLOPE`)
  - Beat 04b Blender 5.3 Grease Pencil Hero Part 2 (`π = PERIMETER ÷ 2H` & `φ = GOLDEN RATIO`)
  - Beat 05a True North Cardinal Meridian Lock (`heavens_b3_ep15_gilded_meridian_compass.mp4` zoom + `TRUE NORTH · S · E · W`)
  - Beat 05b 0.05° Precision Compass Vertex Macro (`0.05° TRUE NORTH`)
  - Beat 05c Sunlit Giza Monolith Precision Breath (`ep15_plate_giza_golden.png` push-in)
  - Beat 06a/b/c Draco / Thuban Macro Star-Field Precession (`macro_stars_giza_zenith.mp4` + `WHY 43,200?`, `72 YRS = 1°`, `600 × 72 = 43,200`)
  - Beat 07a Golden Giza Bookend (`ep15_omni_giza_golden.mp4`)
  - Beat 08  Natural Pathfindr Payoff (`heavens_b3_ep15_gilded_meridian_compass.mp4` live 3D brass drafting compass
             + opaque dark-twilight top header plaque `PATHFINDR · MAP OF THE HEAVENS` / `GIZA · 29.98° N` + 0.90s exhale!)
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

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

EP15_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/15-giza-sacred-geometry")
STUDIO_DIR = EP15_DIR.parent.parent
EDIT_DIR = EP15_DIR / "edit"
QA_DIR = EP15_DIR / "qa"
TIMELINE_PATH = EP15_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep15_overlays import build_all_ep15_overlays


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


def smoothstep(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3.0 - 2.0 * u)


def render_ken_burns_segment(spec: dict, out_mp4: Path, W: int, H: int, FPS: int):
    """Render silky-smooth sub-pixel float Lanczos Ken Burns plate clip directly to H.264 MP4 @ 24fps."""
    plate = Image.open(STUDIO_DIR / spec["plate_src"]).convert("RGB")
    pw, ph = plate.size
    dur = spec["duration_sec"]
    n_frames = max(1, int(round(dur * FPS)))

    z0 = spec.get("zoom_start", 1.0)
    z1 = spec.get("zoom_end", 1.12)
    px0 = spec.get("pan_x_start", 0.0)
    px1 = spec.get("pan_x_end", 0.0)
    py0 = spec.get("pan_y_start", 0.0)
    py1 = spec.get("pan_y_end", 0.0)

    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "15", "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for k in range(n_frames):
            u = k / float(max(1, n_frames - 1))
            ue = 0.65 * u + 0.35 * smoothstep(u)
            z = z0 + (z1 - z0) * ue
            pan_x = px0 + (px1 - px0) * ue
            pan_y = py0 + (py1 - py0) * ue

            crop_w = pw / z
            crop_h = crop_w * (H / float(W))
            if crop_h > ph:
                crop_h = ph / z
                crop_w = crop_h * (W / float(H))

            cx = pw * (0.5 + pan_x)
            cy = ph * (0.5 + pan_y)
            x0 = max(0.0, min(pw - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(ph - crop_h, cy - crop_h / 2.0))
            frame = plate.resize((W, H), Image.Resampling.LANCZOS, box=(x0, y0, x0 + crop_w, y0 + crop_h))
            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg Ken Burns encode failed for {spec['id']} with code {ret}")
    except Exception:
        proc.kill()
        raise


def render_all_popins_mov(tl: dict, out_mov: Path, cards_info: dict):
    """
    Render lossless RGBA MOV (`png` codec, 24fps) covering Frame-1 Hook Plaque,
    all 10 archival math/data plaques, and both elastic RGBA showcase pop-ins
    with crisp Lanczos spring motion (Frame 0 immediately legible for hook_title!).
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        list(tl["overlays"]["hook_banners"])
        + list(tl["overlays"]["title_tags"])
        + list(tl["overlays"].get("diagram_callouts", []))
        + list(tl["overlays"].get("icon_popins", []))
        + list(tl["overlays"].get("medallions", []))
    )

    win_start = max(0.0, min(p["enter_sec"] for p in popins))
    win_end = max(p["exit_sec"] + p["exit_dur_sec"] for p in popins) + 0.08
    f_start = max(0, int(math.floor(win_start * FPS)))
    f_end = int(math.ceil(win_end * FPS))
    win_start = f_start / float(FPS)
    win_end = f_end / float(FPS)
    n_frames = f_end - f_start

    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "png", "-pix_fmt", "rgba",
        str(out_mov),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    steady_cache = {}
    blank_raw = bytes(W * H * 4)
    try:
        for k in range(n_frames):
            t = win_start + k / float(FPS)
            active_states = []
            for p in popins:
                pid = p["id"]
                t_in = p["enter_sec"]
                d_in = p["enter_dur_sec"]
                t_out = p["exit_sec"]
                d_out = p["exit_dur_sec"]

                if t < t_in or t > t_out + d_out:
                    continue

                if t < t_in + d_in:
                    u = (t - t_in) / max(1e-4, d_in)
                    if pid == "hook_title":
                        # Frame-1 immediate hook legibility: 0.94 scale & 0.96 alpha on Frame 0!
                        s_val = 0.94 + 0.06 * spring_ease_out(u)
                        alpha = min(1.0, 0.96 + 0.04 * u)
                        dy = (1.0 - spring_ease_out(u)) * 6.0
                    elif pid.startswith("callout_"):
                        s_val = 0.92 + 0.08 * spring_ease_out(u)
                        alpha = min(1.0, u / 0.45)
                        dy = (1.0 - spring_ease_out(u)) * 10.0
                    else:
                        s_val = 0.62 + 0.38 * spring_ease_out(u)
                        alpha = min(1.0, u / 0.42)
                        dy = (1.0 - spring_ease_out(u)) * 22.0
                    state_key = None
                elif t <= t_out:
                    s_val = 1.0
                    alpha = 1.0
                    dy = 0.0
                    state_key = (pid, "steady")
                else:
                    u = (t - t_out) / max(1e-4, d_out)
                    ease_out = smoothstep(u)
                    s_val = 1.0 - 0.08 * ease_out
                    alpha = max(0.0, 1.0 - ease_out)
                    dy = -10.0 * ease_out
                    state_key = None

                active_states.append((pid, s_val, alpha, dy, state_key))

            if not active_states:
                proc.stdin.write(blank_raw)
                continue

            if all(st[4] is not None for st in active_states):
                cache_key = tuple(st[4] for st in active_states)
                if cache_key in steady_cache:
                    proc.stdin.write(steady_cache[cache_key])
                    continue

            frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            for pid, s_val, alpha, dy, _ in active_states:
                card_im, (cx, cy) = cards_info[pid]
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
            if all(st[4] is not None for st in active_states):
                steady_cache[tuple(st[4] for st in active_states)] = raw
            proc.stdin.write(raw)

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg pop-in overlay encode failed with {ret}")
    except Exception:
        proc.kill()
        raise

    return win_start, win_end


def render_all_captions_mov(tl: dict, out_mov: Path):
    """Pack all 22 static speech-synced caption PNGs into ONE cached lossless RGBA MOV."""
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    TOTAL_DUR = fmt["total_duration_sec"]
    n_frames = int(math.ceil(TOTAL_DUR * FPS))

    cap_entries = []
    for cap in tl["overlays"]["captions"]:
        p = STUDIO_DIR / cap["png"]
        assert p.exists(), f"Missing caption overlay: {p}"
        raw = Image.open(p).convert("RGBA").tobytes()
        cap_entries.append((cap["start_sec"], cap["end_sec"], raw))

    blank_raw = bytes(W * H * 4)
    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "png", "-pix_fmt", "rgba",
        str(out_mov),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for k in range(n_frames):
            t = k / float(FPS)
            chosen = blank_raw
            for t0, t1, raw in cap_entries:
                if t0 <= t <= t1:
                    chosen = raw
                    break
            proc.stdin.write(chosen)
        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg captions overlay encode failed with {ret}")
    except Exception:
        proc.kill()
        raise


def synth_ep15_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 15 sacred-geometry & temple-stone studio Foley/SFX:
      - Crisp airy whooshes on scene transitions
      - Resonant brushed-brass & temple-stone chimes on pop-ins and math callout badges
      - Deep limestone block seat + brass plumb-bob ping on `2.3 MILLION BLOCKS`
      - Ascending golden-ratio (1 : 1.618) crystalline harmonic chime duo on `π` and `φ`
      - Subtle precision brass drafting-compass ticks on True North Meridian & Finale payoff
      - Warm 432 Hz / 648 Hz celestial singing-bowl shimmers on Draco star cuts + clean 0.90s exhale!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261515)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=3.0):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
        sig = np.zeros(m, dtype=np.float64)
        for f, a, d in zip(freqs, amps, decays):
            sig += a * np.sin(2.0 * np.pi * f * t) * np.exp(-t / d)
        atk = min(int((atk_ms / 1000.0) * SR), m)
        if atk > 1:
            sig[:atk] *= np.linspace(0.0, 1.0, atk)
        sig *= gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_brass_chime(t_sec, pitch=1.0, gain=0.20, pan=0.0, dur=0.95):
        """Warm resonant Egyptian brushed-brass chime with golden overtones."""
        add_tone(
            t_sec, dur,
            freqs=[864 * pitch, 1730 * pitch, 2598 * pitch, 4320 * pitch],
            amps=[0.48, 0.30, 0.16, 0.08],
            decays=[dur * 0.46, dur * 0.30, dur * 0.18, dur * 0.09],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_stone_thud(t_sec, gain=0.22, pan=0.0):
        """Deep resonant limestone block placement thud."""
        i0 = int(t_sec * SR)
        m = min(int(0.24 * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
        f_inst = 62.0 + 98.0 * np.exp(-t / 0.028)
        phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
        body = np.sin(phase) * np.exp(-t / 0.075)
        grit = rng.standard_normal(m)
        grit = np.convolve(grit, np.ones(18) / 18.0, mode="same")
        grit /= (np.max(np.abs(grit)) + 1e-6)
        sig = (body * 0.80 + grit * 0.20 * np.exp(-t / 0.032)) * gain
        atk = min(int(0.002 * SR), m)
        if atk > 1:
            sig[:atk] *= np.linspace(0.0, 1.0, atk)
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_compass_tick(t_sec, pitch=1.0, gain=0.11, pan=0.0):
        """Crisp mechanical brass drafting-compass escapement click."""
        add_tone(
            t_sec, 0.048,
            freqs=[2450 * pitch, 4180 * pitch, 6420 * pitch],
            amps=[0.48, 0.34, 0.18],
            decays=[0.011, 0.007, 0.004],
            gain=gain, pan=pan, atk_ms=0.6,
        )

    def add_celestial_bowl(t_sec, f0=432.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 1.50, f0 * 2.002, f0 * 3.004],
            amps=[0.46, 0.24, 0.20, 0.10],
            decays=[dur * 0.58, dur * 0.44, dur * 0.34, dur * 0.20],
            gain=gain, pan=pan, atk_ms=22.0,
        )

    def add_whoosh(t_sec, dur=0.28, gain=0.14, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 10 if crisp else 22
        k2 = 58 if crisp else 112
        low1 = np.convolve(white, np.ones(k1) / k1, mode="same")
        low2 = np.convolve(white, np.ones(k2) / k2, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0.0, 1.0, m)
        env = (np.sin(np.pi * t) ** 1.15) * np.exp(-1.7 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18, stone=False):
        i0 = int(t_sec * SR)
        m = min(int(0.11 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (195.0 * pitch) + (265.0 * pitch) * np.exp(-t / 0.020)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0.0, 1.0, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.54) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.54) * rg
        add_whoosh(t_sec, dur=0.16, gain=gain * 0.68, pan=pan, crisp=True)
        add_brass_chime(t_sec + 0.012, pitch=pitch * 0.94, gain=gain * 0.78, pan=pan, dur=0.72)
        if stone:
            add_stone_thud(t_sec + 0.004, gain=gain * 1.15, pan=pan)

    # === Beat 01a: Frame-1 Viral Hook + Earth-Scale Pop-In (0.00s -> 4.83s) ===
    add_whoosh(0.01, dur=0.28, gain=0.16, pan=-0.05, crisp=True)
    add_brass_chime(0.015, pitch=1.00, gain=0.23, pan=0.04, dur=1.15)
    add_celestial_bowl(0.04, f0=432.0, dur=1.80, gain=0.09, pan=0.0)
    # Elastic popin_earth_scale_pyramid on "by forty-three thousand two hundred" (3.40s)
    add_card_pop(3.40, pitch=1.08, pan=0.0, gain=0.21, stone=True)

    # === Beat 01b: Polar Radius / Equator Plaque (4.83s -> 9.33s) ===
    add_whoosh(4.83, dur=0.24, gain=0.13, pan=0.08, crisp=False)
    add_brass_chime(4.92, pitch=1.14, gain=0.15, pan=-0.08, dur=0.75)

    # === Beat 02 & 03: Nile Quarry Route Map + 2.3M Limestone Blocks (9.33s -> 14.83s) ===
    add_whoosh(9.33, dur=0.30, gain=0.15, pan=-0.10, crisp=False)
    add_brass_chime(9.52, pitch=0.92, gain=0.16, pan=0.0, dur=0.68)  # "Coincidence?"
    add_brass_chime(11.05, pitch=1.06, gain=0.12, pan=0.12, dur=0.58)  # Giza beacon arrival
    # Zoom cut + heavy limestone block pop-in at 12.28s
    add_whoosh(12.21, dur=0.22, gain=0.13, pan=0.06, crisp=True)
    add_card_pop(12.28, pitch=0.88, pan=0.0, gain=0.21, stone=True)

    # === Beat 04a & 04b: Blender Grease Pencil Sacred Geometry (14.83s -> 21.67s) ===
    add_whoosh(14.83, dur=0.28, gain=0.14, pan=-0.06, crisp=True)
    add_card_pop(15.05, pitch=1.05, pan=0.0, gain=0.17, stone=False)  # 51.84° SLOPE
    add_celestial_bowl(15.15, f0=384.0, dur=2.6, gain=0.08, pan=0.0)
    # Push-in + Golden Ratio harmonic pair on π (18.80s) & φ (19.45s)
    add_whoosh(18.67, dur=0.22, gain=0.13, pan=0.0, crisp=True)
    add_card_pop(18.80, pitch=1.00, pan=-0.24, gain=0.18, stone=False)  # π = PERIMETER ÷ 2H
    add_card_pop(19.45, pitch=1.28, pan=0.24, gain=0.19, stone=False)   # φ = GOLDEN RATIO (harmonic lift!)
    add_stone_thud(20.85, gain=0.15, pan=0.0)  # "directly into stone."

    # === Beat 05a, 05b, 05c: True North Alignment + Compass Ticks (21.67s -> 30.17s) ===
    add_whoosh(21.67, dur=0.28, gain=0.14, pan=0.0, crisp=False)
    add_brass_chime(21.85, pitch=1.12, gain=0.15, pan=0.0, dur=0.72)  # TRUE NORTH · S · E · W
    # Subtle brass compass precision ticks locking meridian
    for k, tk in enumerate([22.35, 22.95, 23.55, 24.15, 24.75]):
        add_compass_tick(tk, pitch=0.98 + 0.04 * (k % 2), gain=0.10, pan=-0.12 if k % 2 == 0 else 0.12)
    # Tight macro compass vertex + 0.05° TRUE NORTH lock
    add_whoosh(25.25, dur=0.22, gain=0.13, pan=0.05, crisp=True)
    add_card_pop(25.30, pitch=1.22, pan=0.0, gain=0.18, stone=False)
    for k, tk in enumerate([25.85, 26.35, 26.85]):
        add_compass_tick(tk, pitch=1.12 + 0.05 * k, gain=0.11, pan=0.08 if k % 2 == 0 else -0.08)
    # Sunlit Giza monolith breath (27.42s)
    add_whoosh(27.42, dur=0.26, gain=0.13, pan=-0.08, crisp=False)
    add_celestial_bowl(27.50, f0=432.0, dur=2.3, gain=0.075, pan=0.0)

    # === Beat 06a, 06b, 06c: Draco / Thuban Precession Star-Field (30.17s -> 39.54s) ===
    add_whoosh(30.17, dur=0.30, gain=0.14, pan=0.0, crisp=False)
    add_celestial_bowl(30.20, f0=324.0, dur=3.4, gain=0.095, pan=-0.10)
    add_brass_chime(30.28, pitch=1.02, gain=0.15, pan=0.0, dur=0.78)  # WHY 43,200?
    # 72 YRS = 1° wobble
    add_whoosh(32.21, dur=0.24, gain=0.12, pan=0.08, crisp=False)
    add_card_pop(32.35, pitch=1.10, pan=0.0, gain=0.17, stone=False)
    add_celestial_bowl(32.50, f0=432.0, dur=3.1, gain=0.09, pan=0.10)
    # 600 × 72 = 43,200 sacred-math climax
    add_whoosh(35.42, dur=0.28, gain=0.14, pan=-0.06, crisp=False)
    add_card_pop(35.52, pitch=1.24, pan=0.0, gain=0.19, stone=False)
    add_celestial_bowl(35.65, f0=528.0, dur=3.6, gain=0.10, pan=0.0)

    # === Beat 07a: Golden Giza Bookend + MATHEMATICAL SCALE MODEL Plaque (39.54s -> 41.67s) ===
    add_whoosh(39.54, dur=0.28, gain=0.14, pan=0.0, crisp=False)
    add_brass_chime(39.58, pitch=1.14, gain=0.14, pan=0.0, dur=0.72)
    add_stone_thud(39.62, gain=0.14, pan=0.0)

    # === Beat 08: Natural Pathfindr Payoff + Live 3D Brass Drafting Compass (41.42s -> 46.29s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_celestial_bowl(xf_t, f0=432.0, dur=4.7, gain=0.12, pan=0.0)
    add_celestial_bowl(xf_t + 0.16, f0=648.0, dur=3.8, gain=0.075, pan=0.14)
    add_brass_chime(xf_t + 0.12, pitch=1.18, gain=0.15, pan=-0.06, dur=1.10)
    # Delicate brass drafting-compass sweep ticks
    for k, tk in enumerate([42.15, 42.85, 43.55, 44.25, 44.95]):
        add_compass_tick(tk, pitch=1.04 + 0.03 * (k % 2), gain=0.09, pan=-0.10 if k % 2 == 0 else 0.10)

    # Warm natural celestial bowl exhale (45.30s -> 46.29s)
    add_celestial_bowl(45.28, f0=528.0, dur=1.00, gain=0.10, pan=0.0)
    tail_n = int(0.84 * SR)
    if tail_n < n:
        fade_curve = 0.5 * (1.0 + np.cos(np.linspace(0.0, np.pi, tail_n)))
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

    print("1/5 Building Episode 15 overlays (Hook Plaque, 10 Sacred-Math Plaques, 2 Elastic Pop-Ins, Finale Header Plaque, 22 Captions)...")
    cards_info = build_all_ep15_overlays(tl)
    popin_mov = EDIT_DIR / "_ep15_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    caps_mov = EDIT_DIR / "_ep15_captions_anim.mov"
    render_all_captions_mov(tl, caps_mov)
    print(f"    Packed {len(tl['overlays']['captions'])} captions into single lossless RGBA stream ({caps_mov.name})")

    print("2/5 Synthesizing Episode 15 temple-stone, brass-compass & celestial Foley/SFX...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep15_foley(tl, foley_wav)

    print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    for s in tl["clips"]:
        seg = EDIT_DIR / f"_ep15_seg_{s['id']}.mp4"
        kind = s["kind"]

        if kind == "ken_burns_plate":
            render_ken_burns_segment(s, seg, W, H, FPS)
        elif kind == "video_zoom":
            src_path = STUDIO_DIR / s["src"]
            assert src_path.exists(), f"Missing clip: {src_path}"
            cz = s.get("crop_zoom", 1.16)
            cy_frac = s.get("crop_center_y_frac", 0.48)
            cw = int(round(W / cz)) // 2 * 2
            ch = int(round(H / cz)) // 2 * 2
            cx0 = (W - cw) // 2
            cy0 = max(0, min(H - ch, int(round(H * cy_frac - ch / 2.0))))
            flip_part = "hflip," if s.get("hflip") else ""
            vf = (
                f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                f"{flip_part}"
                f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                f"crop={cw}:{ch}:{cx0}:{cy0},scale={W}:{H}:flags=lanczos,setsar=1"
            )
            run([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{s['src_start_sec']:.3f}",
                "-i", str(src_path),
                "-t", f"{s['duration_sec']:.4f}",
                "-vf", vf,
                "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                str(seg),
            ])
        else:
            src_path = STUDIO_DIR / s["src"]
            assert src_path.exists(), f"Missing clip: {src_path}"
            vf = (
                f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
            )
            run([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{s['src_start_sec']:.3f}",
                "-i", str(src_path),
                "-t", f"{s['duration_sec']:.4f}",
                "-vf", vf,
                "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                str(seg),
            ])
        seg_paths.append(seg)

    fin = tl["finale_transition"]
    fin_src = STUDIO_DIR / fin["src"]
    assert fin_src.exists(), f"Missing finale clip: {fin_src}"

    video_base = EDIT_DIR / "_ep15_video_base.mp4"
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
        f"tpad=stop_mode=clone:stop_duration=0.45,settb=AVTB,setpts=PTS-STARTPTS[v08]"
    )
    c_filters.append(
        f"[v_pre][v08]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
        f"offset={fin['xfade_offset_sec']:.4f},trim=0:{TOTAL_DUR:.4f},setpts=PTS-STARTPTS[vout]"
    )
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        *c_inputs,
        "-filter_complex", ";".join(c_filters),
        "-map", "[vout]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    print("4/5 Compositing overlays, captions, finale dark-twilight plaque & mastering audio to -14.0 LUFS...")
    fw = tl["overlays"]["finale_watermark"]
    fw_png = STUDIO_DIR / fw["png"]
    assert fw_png.exists(), f"Missing finale header plaque: {fw_png}"

    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.3f}", "-i", str(fw_png),
        "-itsoffset", f"{pop_start:.4f}", "-i", str(popin_mov),
        "-i", str(caps_mov),
    ]
    f_chains = [
        f"[1:v]format=rgba,fade=t=in:st={fw['fade_in_start_sec']:.2f}:d={fw['fade_in_dur_sec']:.2f}:alpha=1,"
        f"fade=t=out:st={fw['fade_out_start_sec']:.2f}:d={fw['fade_out_dur_sec']:.2f}:alpha=1[pframe]",
        f"[0:v][pframe]overlay=0:0:eof_action=pass:enable='between(t,{fw['enable_start_sec']:.2f},{fw['enable_end_sec']:.2f})'[v_nl]",
        f"[v_nl][2:v]overlay=0:0:eof_action=pass:enable='between(t,{pop_start:.3f},{pop_end:.3f})'[v_pop]",
        f"[v_pop][3:v]overlay=0:0:eof_action=pass[v_final]",
    ]

    video_titled = EDIT_DIR / "_ep15_video_titled.mp4"
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", "[v_final]",
        "-t", f"{TOTAL_DUR:.4f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_cfg = tl["audio"]["voiceover"]
    sc_cfg = tl["audio"]["score"]
    vo_path = STUDIO_DIR / vo_cfg["src"]
    score_path = STUDIO_DIR / sc_cfg["src"]
    mix_raw = EDIT_DIR / "_ep15_audio_mix_raw.wav"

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
        f"[0:a]aresample={SR},aformat=channel_layouts=stereo,apad=whole_dur={TOTAL_DUR:.4f},volume={vo_cfg['volume']:.2f}[vo]",
        f"[1:a]atrim=0:{TOTAL_DUR:.4f},asetpts=PTS-STARTPTS,aresample={SR},aformat=channel_layouts=stereo,"
        f"volume='if(lt(t,{b_st:.2f}),{b_v0:.3f},if(lt(t,{b_en:.2f}),{b_v0:.3f}+{b_v1-b_v0:.3f}*(t-{b_st:.2f})/{sc_cfg['outro_bloom_dur_sec']:.2f},{b_v1:.3f}))':eval=frame,"
        f"afade=t=in:st=0:d={sc_cfg['fade_in_dur_sec']:.2f},"
        f"afade=t=out:st={sc_cfg['fade_out_start_sec']:.2f}:d={sc_cfg['fade_out_dur_sec']:.2f}[score]",
        f"[2:a]aresample={SR},aformat=channel_layouts=stereo,volume={tl['audio']['foley_sfx']['volume']:.2f}[sfx]",
        "[vo][score][sfx]amix=inputs=3:duration=first:normalize=0,alimiter=limit=-1.5dB:level=false[amix]",
    ]
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.4f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Two-pass loudnorm verification & gain trim to hit -14.0 LUFS exact
    proc = subprocess.run(
        [FFMPEG, "-hide_banner", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    trim_db = fmt["target_lufs"] - float(stats["input_i"])

    final_mp4 = STUDIO_DIR / tl["outputs"]["master_mp4"]
    run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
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
        [FFMPEG, "-hide_banner", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc2.stderr)
    final_stats = json.loads(m2.group(0))

    dur_out = subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(final_mp4),
    ], text=True).strip()
    actual_dur = round(float(dur_out), 2)

    print("5/5 Extracting Episode 15 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Clean Hero Poster at t=0.12s: unobstructed sunlit Golden Giza Diorama + 'GIZA × 43,200 = EARTH' Hook Plaque (zero mid-sentence caption!)
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "0.12", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep15_qa_f{k}.png"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        f_ts = load_sans(22, bold=True)
        d.rounded_rectangle([10, 10, 110, 44], radius=8, fill=(11, 17, 30, 224))
        d.text((22, 14), f"{ts:04.1f}s", font=f_ts, fill=(255, 214, 114, 255))
        thumbs.append(im)

    sheet = Image.new("RGB", (360 * 4 + 20 * 5, 640 * 2 + 20 * 3), (11, 17, 30))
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
        "target_duration_sec": round(TOTAL_DUR, 2),
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "top_plaque_safe_y": "115..249",
        "caption_safe_y": "1480..1610",
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
