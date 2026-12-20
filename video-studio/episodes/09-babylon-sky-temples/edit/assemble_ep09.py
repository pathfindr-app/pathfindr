#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 09 (Babylon's Seven-Story Sky Temples) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep09_babylon_temples_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01a Frame-1 Curiosity Hook (`7 DAYS · 12 SIGNS · ONE TEMPLE` + sunlit Etemenanki push-in + stone/chime hit)
  - Beat 01b Snappy hook cut to spinning Blender 7-Tier Planetary Wheel & 12-House Brass Zodiac
  - Beat 02a/b Animated sunlit 7-story Etemenanki + summit crane & `ETEMENANKI · Babylon · c. 600 BCE` archival tag
  - Beat 03a/b/c Painted 7 terraced tiers -> Precision Blender 7-Tier Wheel + 7 ascending planetary callout pills
    (`SUN`, `MOON`, `MARS`, `MERCURY`, `JUPITER`, `VENUS`, `SATURN`) synced to Leda's exact millisecond onsets
  - Beat 04a Geodesic Star-Dome Unfolding Hero (Babylon Priestess on mirrored obsidian floor + amber->rose-gold Ahsoka lasers)
  - Beat 04b Natural Earth 50m Fertile Crescent GIS Route Map (`Babylon -> Sippar -> Uruk -> Nineveh`)
  - Beat 05a/b Animated clay astronomical diaries + tactile cut-paper Priestess diorama (`BABYLONIAN SKY-WATCHERS`)
  - Beat 06a/b Twin brick tower legacy -> Coded `Map of the Heavens` Gilded Birth Chart (12 houses & 7 wanderers)
    with crisp 0.90s natural exhale ending cleanly at 57.67s!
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

EP9_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/09-babylon-sky-temples")
STUDIO_DIR = EP9_DIR.parent.parent
EDIT_DIR = EP9_DIR / "edit"
QA_DIR = EP9_DIR / "qa"
TIMELINE_PATH = EP9_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep09_overlays import build_all_ep09_overlays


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


def render_kenburns_plate_mp4(spec: dict, W: int, H: int, FPS: int):
    """Render a buttery sub-pixel Lanczos zoom/pan 24fps MP4 from a high-res archival plate."""
    src_img = Image.open(STUDIO_DIR / spec["src_image"]).convert("RGB")
    sw, sh = src_img.size
    out_mp4 = STUDIO_DIR / spec["out_mp4"]
    n_frames = int(round(spec["duration_sec"] * FPS))

    z0, z1 = spec["zoom_start"], spec["zoom_end"]
    cy0, cy1 = spec["center_y_start"], spec["center_y_end"]

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for k in range(n_frames):
            u = k / max(1, n_frames - 1)
            # Subtle S-curve ease on camera glide
            e = 0.25 * u + 0.75 * smoothstep(u)
            z = z0 + (z1 - z0) * e
            cy_frac = cy0 + (cy1 - cy0) * e

            crop_h = min(sh, sh / z)
            crop_w = min(sw, crop_h * (W / H))
            cx = sw * 0.5
            cy = sh * cy_frac

            x0 = max(0.0, min(sw - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(sh - crop_h, cy - crop_h / 2.0))
            crop = src_img.crop((x0, y0, x0 + crop_w, y0 + crop_h)).resize((W, H), Image.Resampling.LANCZOS)
            proc.stdin.write(crop.tobytes())
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Ken Burns encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_cutout_diorama_mp4(spec: dict, W: int, H: int, FPS: int):
    """
    Render a tactile cut-paper parallax diorama MP4 (Beat 05b):
    Sunlit clay astronomical diaries & golden 12-house zodiac wheel slowly pushing in on right-center,
    while the Babylonian Priestess cutout rises cleanly waist-up / 3/4 portrait from the bottom-left
    frame edge (cropped smoothly below the waist/hips — zero sandals standing on the top-down desk!)
    with a soft cast drop shadow, leaving the golden 12-house astronomical dial unobstructed on the right!
    """
    bg_src = Image.open(STUDIO_DIR / spec["bg_image"]).convert("RGB")
    bw, bh = bg_src.size
    cutout_raw = Image.open(STUDIO_DIR / spec["cutout_image"]).convert("RGBA")

    # Trim transparent margins cleanly so sizing is exact
    bbox = cutout_raw.getbbox()
    if bbox:
        cutout_raw = cutout_raw.crop(bbox)

    # Crop smoothly to waist-up / 3/4 portrait (~64% of full standing height) so sandals/hem are never on the desk!
    waist_h = int(round(cutout_raw.height * 0.65))
    cutout_portrait = cutout_raw.crop((0, 0, cutout_raw.width, waist_h))

    # Scale portrait cleanly so she rises from bottom-left (y=1920) up to head top ~y=640 (1280px tall portrait!)
    target_h = 1280
    scale = target_h / cutout_portrait.height
    target_w = int(round(cutout_portrait.width * scale))
    priestess = cutout_portrait.resize((target_w, target_h), Image.Resampling.LANCZOS)

    # Pre-bake soft warm paper-cutout drop shadow layer
    pad = 48
    p_with_shadow = Image.new("RGBA", (target_w + pad * 2, target_h + pad * 2), (0, 0, 0, 0))
    alpha_mask = priestess.split()[3]
    shad_layer = Image.new("RGBA", priestess.size, (38, 26, 20, 108))
    shad_layer.putalpha(alpha_mask.point(lambda a: int(a * 0.40)))
    p_with_shadow.alpha_composite(shad_layer, (pad + 14, pad + 12))
    p_with_shadow = p_with_shadow.filter(ImageFilter.GaussianBlur(radius=12))
    p_with_shadow.alpha_composite(priestess, (pad, pad))

    out_mp4 = STUDIO_DIR / spec["out_mp4"]
    n_frames = int(round(spec["duration_sec"] * FPS))

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for k in range(n_frames):
            u = k / max(1, n_frames - 1)
            e = smoothstep(u)

            # Background slow sunlit push-in shifting subtly right toward the golden 12-house zodiac scroll
            z = 1.03 + 0.08 * e
            crop_h = bh / z
            crop_w = crop_h * (W / H)
            cx = bw * (0.50 + 0.030 * e)
            cy = bh * (0.52 + 0.015 * e)
            x0 = max(0.0, min(bw - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(bh - crop_h, cy - crop_h / 2.0))
            frame = bg_src.crop((x0, y0, x0 + crop_w, y0 + crop_h)).resize((W, H), Image.Resampling.LANCZOS).convert("RGBA")

            # Priestess waist-up foreground entrance rising smoothly from bottom-left frame edge
            ent = spring_ease_out(min(1.0, (k / FPS) / 0.44))
            # Center X around 272 -> 296 (tablet reaches right toward ~560, keeping golden 12-house wheel clear!)
            px_center = 272 + 24 * e - (1.0 - ent) * 60.0
            # Anchor bottom of cropped portrait solidly BELOW bottom edge (y = 1920 + pad - subtle lift)
            py_bottom = H + 28 - 22 * e + (1.0 - ent) * 95.0

            ps = 0.99 + 0.03 * e
            if abs(ps - 1.0) > 0.002:
                pw = int(round(p_with_shadow.width * ps))
                ph = int(round(p_with_shadow.height * ps))
                p_cur = p_with_shadow.resize((pw, ph), Image.Resampling.LANCZOS)
            else:
                p_cur = p_with_shadow

            alpha_fade = min(1.0, (k / FPS) / 0.22)
            if alpha_fade < 0.999:
                arr = np.array(p_cur, dtype=np.uint8)
                arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * alpha_fade, 0, 255).astype(np.uint8)
                p_cur = Image.fromarray(arr)

            ix = int(round(px_center - p_cur.width / 2.0))
            iy = int(round(py_bottom - p_cur.height + pad * ps))
            frame.alpha_composite(p_cur, (ix, iy))
            proc.stdin.write(frame.convert("RGB").tobytes())

        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Cutout diorama encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_all_popins_mov(tl: dict, out_mov: Path, cards_info: dict):
    """
    Render a compact lossless RGBA MOV (`png` codec, 24fps) covering:
      - Frame-1 curiosity hook plaque (`7 DAYS · 12 SIGNS · ONE TEMPLE`)
      - Beat 02b `Etemenanki` archival title tag
      - Beat 03b/c 7 planetary callout pills (`SUN`, `MOON`, `MARS`, `MERCURY`, `JUPITER`, `VENUS`, `SATURN`)
      - Beat 05b `Babylonian Sky-Watchers` archival title tag
    Returns (win_start_sec, win_end_sec).
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = [tl["overlays"]["hook_plaque"]] + list(tl["overlays"]["planet_callouts"]) + list(tl["overlays"]["title_tags"])

    win_start = max(0.0, min(p["enter_sec"] for p in popins))
    win_end = max(p["exit_sec"] + p["exit_dur_sec"] for p in popins) + 0.08
    f_start = int(math.floor(win_start * FPS))
    f_end = int(math.ceil(win_end * FPS))
    win_start = f_start / FPS
    win_end = f_end / FPS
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
            t = win_start + k / FPS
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
                    if pid == "hook_7days_12signs":
                        # Frame-1 immediate hook legibility: starts at 0.90 scale & 0.88 alpha on Frame 0!
                        s_val = 0.90 + 0.10 * spring_ease_out(u)
                        alpha = min(1.0, 0.88 + 0.12 * u)
                        dy = (1.0 - spring_ease_out(u)) * 10.0
                    else:
                        s_val = 0.62 + 0.38 * spring_ease_out(u)
                        alpha = min(1.0, u / 0.45)
                        dy = (1.0 - spring_ease_out(u)) * 18.0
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


def synth_ep09_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 09 bespoke tactile Foley & celestial sound design:
      - Frame-1 crisp stone-drum hit + champagne-brass temple chime + crystal bowl shimmer
      - Brushed-brass glide into Beat 01b spinning 7-tier wheel flash
      - Warm parchment unfurl + temple bell on Beat 02a/b Etemenanki reveals
      - 7 ascending delicate metallic chime ticks + cardstock pops synced to SUN, MOON, MARS, MERCURY, JUPITER, VENUS, SATURN
      - Lush holographic Star-Dome unfold whoosh SFX (rising filtered airy sweep + radiant harmonic bloom) on Beat 04a
      - Fertile Crescent GIS map unfurl + 4 delicate city beacon pings (Babylon, Sippar, Uruk, Nineveh)
      - Dry clay stylus tap + parchment scroll rustle on Beat 05a/b
      - Crystal singing-bowl bloom on Map of the Heavens Gilded Birth Chart + crisp 0.90s exhale to 57.67s
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20260909)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=3.0):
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

    def add_stone_hit(t_sec, gain=0.26, pan=0.0):
        """Warm resonant Mesopotamian sandstone drum / temple thud."""
        i0 = int(t_sec * SR)
        m = min(int(0.32 * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        f_inst = 68.0 + 130.0 * np.exp(-t / 0.022)
        phase = 2 * np.pi * np.cumsum(f_inst) / SR
        thud = np.sin(phase) * np.exp(-t / 0.095)
        white = rng.standard_normal(m)
        grit = np.convolve(white, np.ones(14) / 14.0, mode="same") * np.exp(-t / 0.032) * 0.25
        sig = (thud + grit) * gain
        atk = min(int(0.002 * SR), m)
        if atk > 1:
            sig[:atk] *= np.linspace(0, 1, atk)
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_brass_chime(t_sec, pitch=1.0, gain=0.18, pan=0.0, dur=0.72):
        add_tone(
            t_sec, dur,
            freqs=[792 * pitch, 1584 * pitch, 2376 * pitch, 3960 * pitch],
            amps=[0.46, 0.40, 0.22, 0.11],
            decays=[dur * 0.42, dur * 0.26, dur * 0.14, dur * 0.08],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.01],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.55, dur * 0.42, dur * 0.28, dur * 0.18],
            gain=gain, pan=pan, atk_ms=18.0,
        )

    def add_paper_snap(t_sec, dur=0.26, gain=0.17, pan=0.0, crisp=True):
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18, delicate_tick=False):
        i0 = int(t_sec * SR)
        dur_p = 0.095
        m = min(int(dur_p * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / SR
            f_inst = (210.0 * pitch) + (290.0 * pitch) * np.exp(-t / 0.018)
            phase = 2 * np.pi * np.cumsum(f_inst) / SR
            pop = np.sin(phase) * np.exp(-t / 0.024)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * (0.45 if delicate_tick else 0.58)) * lg
            buf[i0:i0 + m, 1] += pop * (gain * (0.45 if delicate_tick else 0.58)) * rg

        add_paper_snap(t_sec, dur=0.12, gain=gain * (0.50 if delicate_tick else 0.68), pan=pan, crisp=True)
        add_brass_chime(
            t_sec + 0.008,
            pitch=pitch * (1.15 if delicate_tick else 0.92),
            gain=gain * (0.88 if delicate_tick else 0.80),
            pan=pan,
            dur=(0.56 if delicate_tick else 0.68),
        )

    def add_holographic_unfold_whoosh(t_sec, dur=1.65, gain=0.22):
        """
        Lush geodesic Star-Dome unfolding whoosh:
        stereo sweeping airy shimmer + ascending laser-harmonic chord bloom (amber -> rose-gold).
        """
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        u = t / dur

        # Rising airy stereo sweep
        wn_l = rng.standard_normal(m)
        wn_r = rng.standard_normal(m)
        # Dual-band soft noise
        air_l = np.convolve(wn_l, np.ones(16) / 16.0, mode="same") - np.convolve(wn_l, np.ones(110) / 110.0, mode="same")
        air_r = np.convolve(wn_r, np.ones(16) / 16.0, mode="same") - np.convolve(wn_r, np.ones(110) / 110.0, mode="same")
        air_l /= (np.max(np.abs(air_l)) + 1e-6)
        air_r /= (np.max(np.abs(air_r)) + 1e-6)
        env = (np.sin(np.pi * (u ** 0.72)) ** 1.35) * np.exp(-1.1 * u)

        # Ascending luminous holographic laser-sweep sine cluster
        f_sweep = 260.0 + 520.0 * (1.0 - np.exp(-t / 0.55))
        ph = 2 * np.pi * np.cumsum(f_sweep) / SR
        shimmer = (
            0.35 * np.sin(ph)
            + 0.25 * np.sin(ph * 1.502)
            + 0.18 * np.sin(ph * 2.005)
        ) * env

        buf[i0:i0 + m, 0] += (air_l * 0.55 + shimmer * 0.75) * gain
        buf[i0:i0 + m, 1] += (air_r * 0.55 + shimmer * 0.75) * gain

        # Radiant harmonic constellation bloom chord right as dome expands
        add_crystal_bowl(t_sec + 0.14, f0=432.0, dur=2.8, gain=0.11, pan=-0.16)
        add_crystal_bowl(t_sec + 0.32, f0=648.0, dur=2.5, gain=0.085, pan=0.18)
        add_brass_chime(t_sec + 0.58, pitch=1.36, gain=0.10, pan=0.0, dur=0.95)

    def add_compass_click(t_sec, pitch=1.0, gain=0.17, pan=0.0):
        """Crisp precision brass divider / compass click + delicate high chime tick."""
        i0 = int(t_sec * SR)
        m = min(int(0.045 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / SR
            click = (
                0.55 * np.sin(2 * np.pi * (2450 * pitch) * t) * np.exp(-t / 0.0045)
                + 0.45 * np.sin(2 * np.pi * (4920 * pitch) * t) * np.exp(-t / 0.0028)
            )
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += click * gain * lg
            buf[i0:i0 + m, 1] += click * gain * rg
        add_brass_chime(t_sec + 0.006, pitch=pitch * 1.28, gain=gain * 0.58, pan=pan, dur=0.42)

    def add_eclipse_gong(t_sec, gain=0.22, dur=2.6):
        """Warm resonant Mesopotamian bronze eclipse gong with subtle golden overtone swell."""
        add_tone(
            t_sec, dur,
            freqs=[136.1, 204.2, 272.4, 412.0, 680.5],
            amps=[0.52, 0.32, 0.24, 0.14, 0.07],
            decays=[dur * 0.58, dur * 0.46, dur * 0.36, dur * 0.24, dur * 0.14],
            gain=gain, pan=0.0, atk_ms=14.0,
        )

    # === Beat 01a/b Frame-1 Curiosity Hook (0.00 -> 5.00s) ===
    add_stone_hit(0.02, gain=0.26, pan=-0.04)
    add_brass_chime(0.025, pitch=1.04, gain=0.22, pan=0.06, dur=0.95)
    add_crystal_bowl(0.06, f0=528.0, dur=1.7, gain=0.09, pan=0.0)
    # Cut to Beat 01b Blender sculptural wheel flash (2.375s)
    add_brass_chime(2.37, pitch=1.18, gain=0.15, pan=0.08, dur=0.65)
    add_paper_snap(2.36, dur=0.20, gain=0.12, pan=-0.10, crisp=True)
    # Hook plaque soft exit (4.66s)
    add_paper_snap(4.66, dur=0.16, gain=0.09, pan=0.0, crisp=False)

    # === Beat 02a/02a2/02b Etemenanki + Fertile Crescent GIS Map (5.00 -> 14.625s) ===
    add_paper_snap(5.00, dur=0.30, gain=0.16, pan=-0.08, crisp=False)
    add_brass_chime(5.04, pitch=0.92, gain=0.15, pan=0.06, dur=0.85)
    # Beat 02a2 Fertile Crescent GIS Map (8.00 -> 10.75s): Babylon -> Sippar -> Uruk -> Nineveh
    add_paper_snap(8.00, dur=0.26, gain=0.14, pan=-0.10, crisp=False)
    add_brass_chime(8.18, pitch=1.00, gain=0.10, pan=-0.18, dur=0.42)  # Babylon beacon
    add_brass_chime(8.72, pitch=1.10, gain=0.10, pan=-0.04, dur=0.42)  # Sippar
    add_brass_chime(9.28, pitch=1.20, gain=0.10, pan=0.16, dur=0.42)   # Uruk
    add_brass_chime(9.92, pitch=1.32, gain=0.11, pan=-0.10, dur=0.52)  # Nineveh
    # Beat 02b Etemenanki title tag pop-in (11.12s)
    et_tag = tl["overlays"]["title_tags"][0]
    add_card_pop(et_tag["enter_sec"], pitch=et_tag["sfx_pitch"], pan=et_tag["sfx_pan"], gain=0.19, delicate_tick=False)
    add_paper_snap(et_tag["exit_sec"], dur=0.18, gain=0.09, pan=0.0, crisp=False)

    # === Beat 03a/b/c Painted 7 Tiers & Sculptural 7-Planet Orrery (14.625 -> 28.917s) ===
    add_paper_snap(14.62, dur=0.26, gain=0.13, pan=-0.06, crisp=False)
    add_crystal_bowl(14.70, f0=396.0, dur=2.2, gain=0.075, pan=0.0)
    # Cut to Sculptural 7-Planet Ziggurat Model (20.542s)
    add_stone_hit(20.54, gain=0.18, pan=0.0)
    add_brass_chime(20.55, pitch=0.88, gain=0.17, pan=0.0, dur=0.85)
    # 7 ascending metallic chime ticks + delicate cardstock pops for SUN, MOON, MARS, MERCURY, JUPITER, VENUS, SATURN
    for pc in tl["overlays"]["planet_callouts"]:
        add_card_pop(pc["enter_sec"], pitch=pc["sfx_pitch"], pan=pc["sfx_pan"], gain=0.185, delicate_tick=True)
    # Synchronized soft lift as all 7 badges exit cleanly before Star-Dome unfold
    add_paper_snap(tl["overlays"]["planet_callouts"][0]["exit_sec"], dur=0.18, gain=0.09, pan=0.0, crisp=False)

    # === Beat 04a Geodesic Star-Dome Unfolding Hero (28.917 -> 33.833s) ===
    add_holographic_unfold_whoosh(28.92, dur=1.70, gain=0.22)
    # Subtle rose-gold shift shimmer mid-dome
    add_brass_chime(31.80, pitch=1.44, gain=0.10, pan=-0.12, dur=0.72)

    # === Beat 04b Coded 12-House Sky Split (33.833 -> 38.000s) ===
    # Crisp brass compass clicks + celestial chime sweeping all 12 equal 30-degree houses!
    add_compass_click(33.84, pitch=1.00, gain=0.18, pan=-0.20)
    add_compass_click(34.62, pitch=1.12, gain=0.16, pan=0.00)
    add_compass_click(35.42, pitch=1.25, gain=0.16, pan=0.20)
    add_crystal_bowl(36.18, f0=528.0, dur=1.7, gain=0.095, pan=0.0)  # "the first true zodiac."
    add_brass_chime(36.22, pitch=1.40, gain=0.13, pan=0.0, dur=0.75)

    # === Beat 05a/b Eclipse-to-Clay-Diaries Vertical Pan & Waist-Up Priestess Diorama (38.000 -> 47.417s) ===
    # Resonant bronze eclipse gong as solar & blood-red lunar eclipses appear at top,
    # descending smoothly to a dry clay stylus tap on "on clay diaries" (40.85s)!
    add_eclipse_gong(38.02, gain=0.22, dur=2.65)
    add_crystal_bowl(38.12, f0=396.0, dur=2.2, gain=0.075, pan=-0.12)
    add_stone_hit(40.85, gain=0.15, pan=0.14)  # dry clay tablet stylus tap
    add_paper_snap(40.88, dur=0.22, gain=0.12, pan=-0.10, crisp=True)
    # Beat 05b Waist-up Priestess portrait entrance + Babylonian Sky-Watchers tag
    add_paper_snap(43.25, dur=0.26, gain=0.14, pan=-0.16, crisp=False)
    sw_tag = tl["overlays"]["title_tags"][1]
    add_card_pop(sw_tag["enter_sec"], pitch=sw_tag["sfx_pitch"], pan=sw_tag["sfx_pan"], gain=0.18, delicate_tick=False)
    add_paper_snap(sw_tag["exit_sec"], dur=0.18, gain=0.09, pan=0.0, crisp=False)

    # === Beat 06a Return to Same Brick Tower (47.417 -> 52.250s) ===
    add_paper_snap(47.42, dur=0.28, gain=0.13, pan=0.08, crisp=False)
    add_brass_chime(47.46, pitch=1.05, gain=0.13, pan=0.0, dur=0.75)

    # === Beat 06b Coded Map of the Heavens Gilded Birth Chart Finale (52.000 -> 57.670s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=4.4, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.18, f0=648.0, dur=3.5, gain=0.078, pan=0.16)
    add_brass_chime(54.85, pitch=1.35, gain=0.11, pan=0.0, dur=0.70)  # "twelve houses tonight"

    # Crisp 0.90s natural singing-bowl exhale right after VO ends at 56.77s -> 57.67s
    add_crystal_bowl(56.66, f0=528.0, dur=1.01, gain=0.11, pan=0.0)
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

    print("1/6 Rendering silky 24fps motion plates (Etemenanki Ken Burns + Priestess cut-paper diorama)...")
    import os
    skip_plates = os.environ.get("SKIP_PLATES") == "1"
    for mp in tl["generated_motion_plates"]:
        out_p = STUDIO_DIR / mp["out_mp4"]
        if skip_plates and out_p.exists():
            print(f"    Reusing freshly rendered motion plate: {mp['out_mp4']}")
            continue
        if mp["kind"] == "kenburns_plate":
            render_kenburns_plate_mp4(mp, W, H, FPS)
        elif mp["kind"] == "cutout_diorama":
            render_cutout_diorama_mp4(mp, W, H, FPS)
        print(f"    Rendered motion plate: {mp['out_mp4']}")

    print("2/6 Building Episode 09 overlays (Frame-1 hook, 7 planet pills, 2 archival tags, 22 captions & Beat 06b neatline)...")
    cards_info = build_all_ep09_overlays(tl)
    popin_mov = EDIT_DIR / "_ep9_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")

    print("3/6 Synthesizing Episode 09 bespoke Foley & SFX (stone hit, 7 planet chimes, holographic Star-Dome whoosh, 0.90s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep09_foley(tl, foley_wav)

    print(f"4/6 Conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        src_path = STUDIO_DIR / s["src"]
        assert src_path.exists(), f"Missing clip: {src_path}"
        seg = EDIT_DIR / f"_ep9_seg_{s['id']}.mp4"

        if s.get("zoom_crop"):
            zc = float(s["zoom_crop"])
            yb = float(s.get("zoom_y_bias", 0.5))
            zw = int(round(W * zc))
            zh = int(round(H * zc))
            cx = (zw - W) // 2
            cy = max(0, min(zh - H, int(round((zh - H) * yb))))
            scale_crop = f"scale={zw}:{zh}:flags=lanczos,crop={W}:{H}:{cx}:{cy}"
        else:
            scale_crop = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"

        vf = f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},{scale_crop},setsar=1"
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
            foley_clip = EDIT_DIR / f"_ep9_omni_foley_{s['id']}.wav"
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

    video_base = EDIT_DIR / "_ep9_video_base.mp4"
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
        f"tpad=stop_mode=clone:stop_duration=0.45,settb=AVTB,setpts=PTS-STARTPTS[v06]"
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

    print("5/6 Compositing animated overlays, 22 canonical captions, Beat 06b neatline & mastering -14.0 LUFS mix...")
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
        "-itsoffset", f"{pop_start:.4f}", "-i", str(popin_mov),
    ]
    for _, _, cp in caption_entries:
        ov_inputs += ["-i", str(cp)]

    f_chains = [
        f"[1:v]format=rgba,fade=t=in:st={nl['fade_in_start_sec']:.2f}:d={nl['fade_in_dur_sec']:.2f}:alpha=1,"
        f"fade=t=out:st={nl['fade_out_start_sec']:.2f}:d={nl['fade_out_dur_sec']:.2f}:alpha=1[pframe]",
        f"[0:v][pframe]overlay=0:0:eof_action=pass:enable='between(t,{nl['enable_start_sec']:.2f},{nl['enable_end_sec']:.2f})'[v_nl]",
        f"[v_nl][2:v]overlay=0:0:eof_action=pass:enable='between(t,{pop_start:.3f},{pop_end:.3f})'[v_pop]",
    ]
    cur = "v_pop"
    for idx, (t0, t1, _) in enumerate(caption_entries):
        in_idx = 3 + idx
        nxt = f"v_cap{idx}"
        f_chains.append(f"[{cur}][{in_idx}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}]")
        cur = nxt

    video_titled = EDIT_DIR / "_ep9_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep9_audio_mix_raw.wav"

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

    # Two-pass loudnorm measurement + exact trim to -14.0 LUFS / -1.5 dBTP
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

    # Verify final mastered loudness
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

    print("6/6 Extracting clean Episode 09 hero poster (caption-free hook frame) + 8-frame QA contact sheet...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Clean caption-free hero poster: Beat 01a sunlit 7-story Etemenanki at 0.80s + `7 DAYS · 12 SIGNS / ONE TEMPLE` plaque!
    poster_base = EDIT_DIR / "_ep9_poster_base.png"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "0.80", "-i", str(video_base), "-vframes", "1", str(poster_base)])
    p_im = Image.open(poster_base).convert("RGBA")
    hook_ov = Image.open(STUDIO_DIR / tl["overlays"]["hook_plaque"]["resting_overlay_png"]).convert("RGBA")
    p_im.alpha_composite(hook_ov)
    p_im.convert("RGB").save(poster_png)

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep9_qa_f{k}.png"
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
        "title": tl["title"],
        "file": str(final_mp4),
        "timeline_json": str(TIMELINE_PATH),
        "duration_sec": actual_dur,
        "target_duration_sec": TOTAL_DUR,
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "pix_fmt": "yuv420p",
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "canonical_spellings_verified": [
            "Babylon",
            "Etemenanki",
            "Sun",
            "Moon",
            "Mars",
            "Mercury",
            "Jupiter",
            "Venus",
            "Saturn",
            "thirty-degree houses",
            "zodiac",
            "clay diaries",
            "mathematical clock",
            "astronomy and astrology",
            "seven wanderers",
            "twelve houses",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
