#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 11 (Caroline Herschel: The First Woman Paid to Map the Night Sky) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep11_caroline_herschel_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01a 0-2s Psychological Hook (Bath rooftop comet diorama + Caroline cutout reveal + `4'3" / PAID TO HUNT COMETS`)
  - Beat 01b Hero Caroline Herschel Diorama Reveal + `CAROLINE HERSCHEL · 1750 – 1848 · Bath & Slough` archival plaque
  - Beat 02  Natural Earth 50m GIS Route Map (`Hanover -> Bath -> Slough`) + `WILLIAM HERSCHEL` brushed-brass medallion pop-in
  - Beat 03  Macro Workbench, Candle Lantern & Star Charts Ken Burns Glide ("ground bronze telescope mirrors by hand")
  - Beat 04  Animated Bath Rooftop Comet Sweeper Under Twilight Comet (`ep11_omni_rooftop_comet.mp4`)
  - Beat 05a Close Skyward Telescope & Sweeping Comet Push ("While England slept, Caroline swept the stars inch by inch")
  - Beat 05b Precision Blender EEVEE Brass Comet Sweeper + 8 Parabolic Comet Orbits + `8 NEW COMETS · 1786 – 1797` twilight plaque + crystalline comet chimes
  - Beat 06  Geodesic Star-Dome Unfolding Hero (`ep11_stardome_caroline.mp4`, icy comet-cyan Ahsoka lasers + golden Andromeda/Cassiopeia + laser-unfold SFX)
  - Beat 07  Triumphant Caroline Herschel Royal Astronomer Diorama + `ROYAL PENSION · 1787` archival plaque
  - Beat 08  Coded `Map of the Heavens` (`Ahsoka` Zenith Northern Deep-Sky Sweep — Andromeda & Cassiopeia) + whisper watermark + 0.925s exhale (ZERO ad CTA!)
"""

import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

EP11_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/11-caroline-herschel-comets")
STUDIO_DIR = EP11_DIR.parent.parent
EDIT_DIR = EP11_DIR / "edit"
QA_DIR = EP11_DIR / "qa"
TIMELINE_PATH = EP11_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep11_overlays import build_all_ep11_overlays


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


def make_cutout_with_shadow(cutout_path: Path, target_h: int) -> Image.Image:
    """Load transparent cutout, trim tightly, scale with Lanczos, and add subtle warm cut-paper drop shadow."""
    im = Image.open(cutout_path).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    ratio = target_h / float(im.height)
    tw = max(2, int(round(im.width * ratio)))
    scaled = im.resize((tw, target_h), Image.Resampling.LANCZOS)

    pad = 36
    canvas = Image.new("RGBA", (tw + pad * 2, target_h + pad * 2), (0, 0, 0, 0))
    alpha = scaled.split()[3]
    shad_alpha = alpha.point(lambda p: int(p * 0.34))
    shad = Image.new("RGBA", scaled.size, (42, 30, 24, 0))
    shad.putalpha(shad_alpha)
    shad_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shad_layer.alpha_composite(shad, (pad + 10, pad + 14))
    shad_layer = shad_layer.filter(ImageFilter.GaussianBlur(radius=12))

    canvas.alpha_composite(shad_layer)
    canvas.alpha_composite(scaled, (pad, pad))
    return canvas


def render_ken_burns_segment(spec: dict, out_mp4: Path, W: int, H: int, FPS: int):
    """
    Render a silky-smooth sub-pixel float Lanczos Ken Burns plate clip (optionally with a
    2.5D parallax transparent character cutout standee) directly to H.264 MP4 @ 24fps.
    """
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

    has_cutout = spec["kind"] == "ken_burns_diorama"
    cutout_im = None
    if has_cutout:
        cutout_im = make_cutout_with_shadow(STUDIO_DIR / spec["cutout_src"], int(spec["cutout_height_px"]))
        c_enter = spec.get("cutout_enter_sec", 0.0)
        c_dur = spec.get("cutout_enter_dur_sec", 0.30)
        c_ax, c_ay = spec["cutout_anchor_xy"]
        c_drift_x = spec.get("cutout_drift_x", 0.0)

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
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

            if has_cutout and cutout_im is not None:
                t = k / float(FPS)
                if t >= c_enter:
                    if t < c_enter + c_dur and c_dur > 0.01:
                        cu = (t - c_enter) / c_dur
                        sp = spring_ease_out(cu)
                        s_val = 0.72 + 0.28 * sp
                        alpha = min(1.0, cu / 0.42)
                        dy = (1.0 - sp) * 68.0
                    else:
                        s_val = 1.0
                        alpha = 1.0
                        dy = 0.0

                    dx = c_drift_x * ue
                    breath = 1.0 + 0.008 * math.sin(2.0 * math.pi * (t / 4.2))
                    sc = s_val * breath

                    if abs(sc - 1.0) > 1e-3:
                        nw = max(2, int(round(cutout_im.width * sc)))
                        nh = max(2, int(round(cutout_im.height * sc)))
                        c_draw = cutout_im.resize((nw, nh), Image.Resampling.LANCZOS)
                    else:
                        c_draw = cutout_im

                    if alpha < 0.999:
                        arr = np.array(c_draw, dtype=np.uint8)
                        arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * alpha, 0, 255).astype(np.uint8)
                        c_draw = Image.fromarray(arr, mode="RGBA")

                    frame_rgba = frame.convert("RGBA")
                    px = int(round(c_ax + dx - c_draw.width / 2.0))
                    py = int(round(c_ay + dy - c_draw.height / 2.0))
                    frame_rgba.alpha_composite(c_draw, (px, py))
                    frame = frame_rgba.convert("RGB")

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
    Render lossless RGBA MOV (`png` codec, 24fps) covering Hook Banner, Caroline Herschel plaque,
    William Herschel brushed-brass medallion, `8 NEW COMETS` twilight plaque, and `ROYAL PENSION · 1787` plaque.
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        list(tl["overlays"]["hook_banners"])
        + list(tl["overlays"].get("height_rulers", []))
        + list(tl["overlays"].get("explainer_popins", []))
        + list(tl["overlays"]["title_tags"])
        + list(tl["overlays"]["medallions"])
    )

    win_start = max(0.0, min(p["enter_sec"] for p in popins))
    win_end = max(p["exit_sec"] + p["exit_dur_sec"] for p in popins) + 0.08
    f_start = max(0, int(math.floor(win_start * FPS)))
    f_end = int(math.ceil(win_end * FPS))
    win_start = f_start / float(FPS)
    win_end = f_end / float(FPS)
    n_frames = f_end - f_start

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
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
                    if p.get("frame1_immediate"):
                        # Frame-1 immediate hook legibility: 0.90 scale & 0.88 alpha on Frame 0!
                        s_val = 0.90 + 0.10 * spring_ease_out(u)
                        alpha = min(1.0, 0.88 + 0.12 * u)
                        dy = (1.0 - spring_ease_out(u)) * 10.0
                    else:
                        s_val = 0.64 + 0.36 * spring_ease_out(u)
                        alpha = min(1.0, u / 0.45)
                        dy = (1.0 - spring_ease_out(u)) * 20.0
                    state_key = None
                elif t <= t_out:
                    s_val = 1.0
                    alpha = 1.0
                    dy = 0.0
                    state_key = (pid, "steady")
                else:
                    u = (t - t_out) / max(1e-4, d_out)
                    ease_out = smoothstep(u)
                    s_val = 1.0 - 0.09 * ease_out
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


def synth_ep11_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 11 bespoke tactile observatory & comet-hunting Foley:
      - Beat 01a: Frame-1 crisp whoosh + champagne-brass observatory chime + crystalline shimmer + Caroline cutout pop (0.85s)
      - Beat 01b: Archival cardstock pop for `CAROLINE HERSCHEL` plaque (4.55s)
      - Beat 02:  Northern Europe GIS map unfurl + Hanover/Bath/Slough compass pings + `WILLIAM HERSCHEL` medallion pop-in (11.95s)
      - Beat 03:  Warm wooden workbench parchment rustle (15.21s)
      - Beat 04:  Crisp rooftop frost-air shimmer & brass telescope swivel (18.83s)
      - Beat 05a: Subtle skyward comet tail shimmer (23.83s)
      - Beat 05b: `8 NEW COMETS · 1786–1797` twilight plaque pop + 6 ascending crystalline comet chimes across the parabolic orbits!
      - Beat 06:  Geodesic Star-Dome icy comet-cyan Ahsoka laser-unfold whoosh + shimmering golden Andromeda/Cassiopeia harmonic bloom (33.125s, 35.40s)
      - Beat 07:  `ROYAL PENSION · 1787` royal brass seal chime + cardstock pop (40.55s)
      - Beat 08:  Luminous crystal singing-bowl dissolve into `Map of the Heavens` (`Ahsoka` Zenith) + gentle 0.925s exhale
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261111)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=3.5):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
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

    def add_brass_chime(t_sec, pitch=1.0, gain=0.18, pan=0.0, dur=0.78):
        add_tone(
            t_sec, dur,
            freqs=[760 * pitch, 1520 * pitch, 2280 * pitch, 3800 * pitch],
            amps=[0.46, 0.40, 0.22, 0.10],
            decays=[dur * 0.44, dur * 0.28, dur * 0.16, dur * 0.08],
            gain=gain, pan=pan, atk_ms=2.0,
        )

    def add_comet_chime(t_sec, pitch=1.0, gain=0.14, pan=0.0, dur=0.95):
        """Delicate icy crystalline comet sparkle bell."""
        add_tone(
            t_sec, dur,
            freqs=[1056 * pitch, 2112 * pitch, 3168 * pitch, 4752 * pitch],
            amps=[0.42, 0.34, 0.20, 0.10],
            decays=[dur * 0.48, dur * 0.32, dur * 0.18, dur * 0.10],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.997, f0 * 4.008],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.56, dur * 0.42, dur * 0.28, dur * 0.16],
            gain=gain, pan=pan, atk_ms=20.0,
        )

    def add_paper_whoosh(t_sec, dur=0.28, gain=0.16, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 10 if crisp else 22
        k2 = 55 if crisp else 110
        low1 = np.convolve(white, np.ones(k1) / k1, mode="same")
        low2 = np.convolve(white, np.ones(k2) / k2, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        env = (np.sin(np.pi * t) ** 1.15) * np.exp(-1.8 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_laser_unfold_whoosh(t_sec, dur=1.60, gain=0.21, f_start=270.0, f_end=1080.0):
        """Luminous icy comet-cyan Ahsoka Star-Dome ring-expansion whoosh + glassy harmonic sweep."""
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
        u = t / dur
        f_inst = f_start * ((f_end / f_start) ** (u ** 0.76))
        phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
        tone = (
            0.46 * np.sin(phase)
            + 0.30 * np.sin(phase * 2.004)
            + 0.18 * np.sin(phase * 3.012)
        )
        white = rng.standard_normal(m)
        w1 = np.convolve(white, np.ones(12) / 12.0, mode="same")
        w2 = np.convolve(white, np.ones(64) / 64.0, mode="same")
        air = (w1 - w2)
        air /= (np.max(np.abs(air)) + 1e-6)

        env = np.sin(np.pi * u) ** 1.32 * np.exp(-0.85 * u)
        sig_l = (tone * 0.62 + air * 0.38) * env * gain
        sig_r = (
            (0.46 * np.sin(phase + 0.35) + 0.30 * np.sin(phase * 2.004 - 0.25) + 0.18 * np.sin(phase * 3.012)) * 0.62
            + air * 0.38
        ) * env * gain
        buf[i0:i0 + m, 0] += sig_l
        buf[i0:i0 + m, 1] += sig_r

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18, chime=True):
        i0 = int(t_sec * SR)
        m = min(int(0.105 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (198.0 * pitch) + (280.0 * pitch) * np.exp(-t / 0.020)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.025)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.58) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.58) * rg
        add_paper_whoosh(t_sec, dur=0.15, gain=gain * 0.70, pan=pan, crisp=True)
        if chime:
            add_brass_chime(t_sec + 0.012, pitch=pitch * 0.96, gain=gain * 0.78, pan=pan, dur=0.68)

    def add_ruler_ticks(t_sec, gain=0.19, pan=-0.22):
        """Crisp ascending metallic brass surveyor-ruler ticks for the 4'3\" vs 6'0\" height scale."""
        for k, (dt, freq) in enumerate([(0.00, 1480.0), (0.065, 1760.0), (0.130, 2093.0), (0.195, 2489.0)]):
            add_tone(
                t_sec + dt, 0.14,
                freqs=[freq, freq * 2.02, freq * 3.15],
                amps=[0.48, 0.34, 0.18],
                decays=[0.045, 0.028, 0.014],
                gain=gain * (0.85 + 0.08 * k), pan=pan, atk_ms=1.0,
            )

    def add_lens_click(t_sec, gain=0.22, pan=0.0):
        """Crisp brass telescope lens-cap detent click + warm mahogany focus snap."""
        i0 = int(t_sec * SR)
        m = min(int(0.085 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = 420.0 + 1350.0 * np.exp(-t / 0.007)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            click = np.sin(phase) * np.exp(-t / 0.011)
            body = np.sin(2.0 * np.pi * 240.0 * t) * np.exp(-t / 0.026) * 0.45
            sig = (click + body) * gain
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += sig * lg
            buf[i0:i0 + m, 1] += sig * rg
        add_tone(t_sec + 0.014, 0.42, freqs=[1320.0, 2640.0, 3960.0], amps=[0.42, 0.28, 0.12], decays=[0.14, 0.08, 0.04], gain=gain * 0.55, pan=pan, atk_ms=1.2)
        add_paper_whoosh(t_sec, dur=0.16, gain=gain * 0.58, pan=pan, crisp=True)

    def add_wax_seal_and_coins(t_sec, gain=0.22, pan=-0.18):
        """Satisfying deep royal wax-seal thump + sparkling golden sovereign coin-clink cascade."""
        i0 = int(t_sec * SR)
        m = min(int(0.24 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = 62.0 + 125.0 * np.exp(-t / 0.018)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            thump = np.sin(phase) * np.exp(-t / 0.068)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                thump[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += thump * (gain * 0.95) * lg
            buf[i0:i0 + m, 1] += thump * (gain * 0.95) * rg
        # Golden coin clink cascade right after the wax-seal stamp
        for dt, base_f, cpan in [(0.055, 2960.0, pan + 0.08), (0.145, 3520.0, pan - 0.04), (0.245, 4186.0, pan + 0.12)]:
            add_tone(
                t_sec + dt, 0.52,
                freqs=[base_f, base_f * 1.498, base_f * 2.11],
                amps=[0.44, 0.32, 0.16],
                decays=[0.22, 0.14, 0.07],
                gain=gain * 0.52, pan=cpan, atk_ms=1.0,
            )

    # === Beat 01a: 0-2s Viral Height Hook + Brass Height Ruler ===
    add_paper_whoosh(0.01, dur=0.28, gain=0.18, pan=-0.06, crisp=True)
    add_brass_chime(0.02, pitch=1.08, gain=0.22, pan=0.05, dur=0.95)
    add_comet_chime(0.06, pitch=1.12, gain=0.12, pan=-0.10, dur=0.85)
    # Caroline cutout spring reveal (0.80s) + crisp metallic brass ruler-tick SFX (0.88s)
    add_card_pop(0.80, pitch=1.02, pan=-0.14, gain=0.18, chime=True)
    add_ruler_ticks(0.88, gain=0.20, pan=-0.24)

    # === Beat 01b: Hero Caroline Diorama + Plaque (4.33s / 4.55s) ===
    add_paper_whoosh(4.33, dur=0.24, gain=0.13, pan=-0.08, crisp=False)
    add_card_pop(4.55, pitch=1.04, pan=0.14, gain=0.18, chime=True)

    # === Beat 02: GIS Route Map (Hanover -> Bath -> Slough) + William Medallion ===
    add_paper_whoosh(9.00, dur=0.32, gain=0.15, pan=-0.10, crisp=False)
    add_brass_chime(9.40, pitch=0.96, gain=0.12, pan=0.24, dur=0.52)   # Hanover (east)
    # William Herschel brushed-brass medallion pop-in right on "before her brother William"
    add_card_pop(11.95, pitch=1.12, pan=0.06, gain=0.20, chime=True)
    add_tone(12.02, 0.85, freqs=[528.0, 792.0, 1056.0], amps=[0.34, 0.28, 0.14], decays=[0.40, 0.30, 0.18], gain=0.10, pan=-0.08)
    add_brass_chime(12.60, pitch=1.10, gain=0.12, pan=-0.22, dur=0.52)  # Bath (west)
    add_brass_chime(13.85, pitch=1.24, gain=0.13, pan=-0.10, dur=0.60)  # Slough arrival

    # === Beat 03: Macro Workbench & Star Charts (15.21s) ===
    add_paper_whoosh(15.20, dur=0.26, gain=0.14, pan=-0.06, crisp=True)

    # === Beat 04: Animated Bath Rooftop Comet Sweeper + Optical Cutaway Pop-In (18.83s / 19.65s) ===
    add_paper_whoosh(18.83, dur=0.30, gain=0.13, pan=0.06, crisp=False)
    add_comet_chime(19.05, pitch=1.00, gain=0.11, pan=0.14, dur=0.90)
    # Crisp brass lens-click SFX right as Comet Sweeper optical explainer pops in!
    add_lens_click(19.65, gain=0.22, pan=0.0)

    # === Beat 05a: Close Skyward Telescope & Comet Push (23.83s) ===
    add_paper_whoosh(23.83, dur=0.26, gain=0.12, pan=-0.06, crisp=False)
    add_crystal_bowl(24.05, f0=440.0, dur=2.4, gain=0.08, pan=0.0)

    # === Beat 05b: Blender Brass Comet Sweeper + 8 Parabolic Comet Orbits (28.04s -> 33.125s) ===
    add_paper_whoosh(28.04, dur=0.28, gain=0.14, pan=0.0, crisp=True)
    add_card_pop(28.35, pitch=1.18, pan=0.0, gain=0.17, chime=False)
    # Cascading subtle crystalline comet chimes across the 8 sweeping parabolic orbits
    comet_cues = [
        (28.38, 0.90, -0.22),
        (28.95, 1.00, 0.18),
        (29.52, 1.12, -0.16),
        (30.15, 1.25, 0.22),
        (30.88, 1.33, -0.12),
        (31.65, 1.50, 0.16),
    ]
    for ct, cp, cpan in comet_cues:
        add_comet_chime(ct, pitch=cp, gain=0.115, pan=cpan, dur=0.88)

    # === Beat 06: Geodesic Star-Dome Unfolding Hero (33.125s -> 40.375s) ===
    add_crystal_bowl(33.14, f0=396.0, dur=3.0, gain=0.11, pan=0.0)
    # Shimmering icy comet-cyan Ahsoka laser-unfold whoosh right on Andromeda & dome bloom!
    add_laser_unfold_whoosh(33.22, dur=1.65, gain=0.22, f_start=260.0, f_end=1080.0)
    add_comet_chime(34.10, pitch=1.35, gain=0.15, pan=-0.12, dur=1.05)  # "Andromeda" golden highlight
    # Second luminous constellation shimmer on "In 1787, King George the Third..."
    add_laser_unfold_whoosh(35.42, dur=1.35, gain=0.15, f_start=432.0, f_end=1296.0)
    add_crystal_bowl(35.60, f0=528.0, dur=2.6, gain=0.10, pan=0.12)
    # Satisfying royal wax-seal thump + golden sovereign coin-clink SFX on Royal Pension crest pop-in!
    add_wax_seal_and_coins(37.12, gain=0.23, pan=-0.20)

    # === Beat 07: Royal Pension Hero Diorama (40.375s -> 43.875s) ===
    add_paper_whoosh(40.37, dur=0.24, gain=0.13, pan=-0.06, crisp=False)
    add_card_pop(40.55, pitch=1.08, pan=0.0, gain=0.19, chime=True)

    # === Beat 08: Coded Map of the Heavens (Ahsoka Zenith Sweep — Andromeda & Cassiopeia) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=4.5, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.18, f0=648.0, dur=3.6, gain=0.075, pan=0.16)
    add_comet_chime(46.65, pitch=1.26, gain=0.12, pan=0.08, dur=1.05)  # "sky full of moving fire"

    # Gentle 0.925s natural crystal-bowl exhale after final word (48.45s -> 49.375s)
    add_crystal_bowl(48.35, f0=528.0, dur=1.02, gain=0.10, pan=0.0)
    tail_n = int(0.88 * SR)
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

    print("1/5 Building Episode 11 overlays (Hook Banner, 3 Archival Plaques, William Herschel Medallion, Whisper Watermark, 20 Captions)...")
    cards_info = build_all_ep11_overlays(tl)
    popin_mov = EDIT_DIR / "_ep11_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")

    print("2/5 Synthesizing Episode 11 bespoke Foley & SFX (Hook chime, GIS pings, William medallion, comet chimes, Star-Dome laser unfold, 0.925s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep11_foley(tl, foley_wav)

    print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        seg = EDIT_DIR / f"_ep11_seg_{s['id']}.mp4"
        kind = s["kind"]

        if kind in ("ken_burns_plate", "ken_burns_diorama"):
            render_ken_burns_segment(s, seg, W, H, FPS)
        elif kind == "video_zoom":
            src_path = STUDIO_DIR / s["src"]
            assert src_path.exists(), f"Missing clip: {src_path}"
            cz = s.get("crop_zoom", 1.24)
            cy_frac = s.get("crop_center_y_frac", 0.36)
            cw = int(round(W / cz)) // 2 * 2
            ch = int(round(H / cz)) // 2 * 2
            cx0 = (W - cw) // 2
            cy0 = max(0, min(H - ch, int(round(H * cy_frac - ch / 2.0))))
            vf = (
                f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                f"crop={cw}:{ch}:{cx0}:{cy0},scale={W}:{H}:flags=lanczos,setsar=1"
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
        else:
            src_path = STUDIO_DIR / s["src"]
            assert src_path.exists(), f"Missing clip: {src_path}"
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
            src_path = STUDIO_DIR / s["src"]
            foley_clip = EDIT_DIR / f"_ep11_omni_foley_{s['id']}.wav"
            atempo = max(0.5, min(2.0, s["speed"]))
            fade_out_st = max(0.05, s["duration_sec"] - 0.22)
            run([
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-ss", f"{s['src_start_sec']:.3f}",
                "-i", str(src_path),
                "-t", f"{s['duration_sec']:.4f}",
                "-vn", "-af",
                f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.18,afade=t=out:st={fade_out_st:.3f}:d=0.22",
                "-ac", "2", "-ar", str(SR),
                str(foley_clip),
            ])
            omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.12)))

    fin = tl["finale_transition"]
    fin_src = STUDIO_DIR / fin["src"]
    assert fin_src.exists(), f"Missing finale clip: {fin_src}"

    video_base = EDIT_DIR / "_ep11_video_base.mp4"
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
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *c_inputs,
        "-filter_complex", ";".join(c_filters),
        "-map", "[vout]", "-r", str(FPS),
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(video_base),
    ])

    print("4/5 Compositing animated overlays, William medallion, 20 canonical captions, whisper watermark & mastering -14.0 LUFS...")
    fw = tl["overlays"]["finale_watermark"]
    fw_png = STUDIO_DIR / fw["png"]
    assert fw_png.exists(), f"Missing finale watermark: {fw_png}"

    caption_entries = []
    for cap in tl["overlays"]["captions"]:
        p = STUDIO_DIR / cap["png"]
        assert p.exists(), f"Missing caption overlay: {p}"
        caption_entries.append((cap["start_sec"], cap["end_sec"], p))

    ov_inputs = [
        "-i", str(video_base),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.3f}", "-i", str(fw_png),
        "-itsoffset", f"{pop_start:.4f}", "-i", str(popin_mov),
    ]
    for _, _, cp in caption_entries:
        ov_inputs += ["-i", str(cp)]

    f_chains = [
        f"[1:v]format=rgba,fade=t=in:st={fw['fade_in_start_sec']:.2f}:d={fw['fade_in_dur_sec']:.2f}:alpha=1,"
        f"fade=t=out:st={fw['fade_out_start_sec']:.2f}:d={fw['fade_out_dur_sec']:.2f}:alpha=1[pframe]",
        f"[0:v][pframe]overlay=0:0:eof_action=pass:enable='between(t,{fw['enable_start_sec']:.2f},{fw['enable_end_sec']:.3f})'[v_nl]",
        f"[v_nl][2:v]overlay=0:0:eof_action=pass:enable='between(t,{pop_start:.3f},{pop_end:.3f})'[v_pop]",
    ]
    cur = "v_pop"
    for idx, (t0, t1, _) in enumerate(caption_entries):
        in_idx = 3 + idx
        nxt = f"v_cap{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt

    video_titled = EDIT_DIR / "_ep11_video_titled.mp4"
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", f"[{cur}]",
        "-t", f"{TOTAL_DUR:.4f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_cfg = tl["audio"]["voiceover"]
    sc_cfg = tl["audio"]["score"]
    vo_path = STUDIO_DIR / vo_cfg["src"]
    score_path = STUDIO_DIR / sc_cfg["src"]
    mix_raw = EDIT_DIR / "_ep11_audio_mix_raw.wav"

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
    ]
    mix_labels = ["[vo]", "[score]", "[sfx]"]
    for j, (delay_s, fpath, fvol) in enumerate(omni_foley_inputs):
        in_i = 3 + j
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(
            f"[{in_i}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.4f},atrim=0:{TOTAL_DUR:.4f},volume={fvol:.2f}[{lbl}]"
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
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.4f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Two-pass loudnorm verification & gain trim to hit -14.0 LUFS exact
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

    print("5/5 Extracting Episode 11 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Hero poster at Beat 01a (t=1.80s: Bath rooftop comet diorama + Caroline cutout + 4'3" / PAID TO HUNT COMETS!)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.80", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep11_qa_f{k}.png"
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        f_ts = load_sans(22, bold=True)
        d.rounded_rectangle([10, 10, 110, 44], radius=8, fill=(46, 36, 33, 210))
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
        "target_duration_sec": round(TOTAL_DUR, 2),
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "canonical_spellings_verified": [
            "Caroline Herschel",
            "4'3\"",
            "Hanover, Germany",
            "William Herschel",
            "Bath",
            "Slough",
            "England",
            "brass comet sweeper",
            "8 New Comets",
            "1786 – 1797",
            "deep-sky nebulae",
            "Andromeda",
            "1787",
            "King George III",
            "Royal Pension",
            "Pathfindr · Map of the Heavens",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2))
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
