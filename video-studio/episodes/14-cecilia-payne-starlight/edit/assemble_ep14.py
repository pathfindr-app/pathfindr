#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 14 (Cecilia Payne: She Proved What Every Star Is Made Of)
Week-Two Finale Modular Assembler (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01a Frame-1 Psychological Hook (`"IMPOSSIBLE."` / `HARVARD, 1925` over prism light-splitting diorama + Cecilia cutout reveal + crisp glass chime hit!)
  - Beat 01b Cecilia Payne Hero Diorama Reveal + `CECILIA PAYNE · Harvard · 1925` archival specimen plaque
  - Beat 02  Macro Observatory Desk & Prism Glide + `THE IRON CONSENSUS · 1925 Astronomy` badge
  - Beat 03  Natural Earth 50m Transatlantic GIS Route Map (`Cambridge, UK -> Cambridge, MA`, `ep14_route_map.mp4`)
  - Beat 04  Harvard Prism Desk Light-Splitting Omni Clip (`ep14_omni_prism_desk.mp4`)
  - Beat 05a Macro Prism Spectrum Punch-In ("Her math revealed something shocking:")
  - Beat 05b Archival Hydrogen Balmer Spectroscopy Plate (`ep14_balmer_spectrum_plate.mp4` — H-delta/gamma/beta, He D3, H-alpha + 74% Hydrogen / 24% Helium reveal, captions strictly below y=1530!)
  - Beat 06  Harvard Desk + Cecilia Cutout + `HENRY NORRIS RUSSELL · Princeton` brushed-brass medallion pop-in
  - Beat 07  Star-Dome Finale Hero (`ep14_stardome_cecilia.mp4`, starlight gold -> Hydrogen-alpha ruby-rose & Balmer-cyan Ahsoka lasers + soaring crystal-prism laser unfold SFX!)
  - Beat 08  Showstopping 3-Colorway Coded `Map of the Heavens` Finale (`Archival 1850` -> `Gilded` -> `Ahsoka` + `Zenith` -> `3/4 Relief`) with crisp ~0.9s exhale (ZERO ad CTA!)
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

EP14_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/14-cecilia-payne-starlight")
STUDIO_DIR = EP14_DIR.parent.parent
EDIT_DIR = EP14_DIR / "edit"
QA_DIR = EP14_DIR / "qa"
TIMELINE_PATH = EP14_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep14_overlays import build_all_ep14_overlays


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


def make_cutout_with_shadow(cutout_path: Path, target_h: int, crop_bottom_frac: float = 1.0):
    """
    Load transparent cutout, trim tightly, optionally crop waist-up / 3/4 editorial portrait
    (`crop_bottom_frac < 1.0` removes lower skirt/shoes cleanly), Lanczos-scale, and add warm drop shadow.
    Returns (rgba_canvas, pad_px).
    """
    im = Image.open(cutout_path).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    if crop_bottom_frac < 0.999:
        ch = max(2, int(round(im.height * crop_bottom_frac)))
        im = im.crop((0, 0, im.width, ch))
    ratio = target_h / float(im.height)
    tw = max(2, int(round(im.width * ratio)))
    scaled = im.resize((tw, target_h), Image.Resampling.LANCZOS)

    pad = 40
    canvas = Image.new("RGBA", (tw + pad * 2, target_h + pad * 2), (0, 0, 0, 0))
    alpha = scaled.split()[3]
    shad_alpha = alpha.point(lambda p: int(p * 0.36))
    shad = Image.new("RGBA", scaled.size, (38, 26, 20, 0))
    shad.putalpha(shad_alpha)
    shad_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shad_layer.alpha_composite(shad, (pad + 12, pad + 12))
    shad_layer = shad_layer.filter(ImageFilter.GaussianBlur(radius=14))

    canvas.alpha_composite(shad_layer)
    canvas.alpha_composite(scaled, (pad, pad))
    return canvas, pad


def render_ken_burns_segment(spec: dict, out_mp4: Path, W: int, H: int, FPS: int):
    """
    Render a silky-smooth sub-pixel float Lanczos Ken Burns plate clip (optionally with a
    2.5D parallax waist-up / 3/4 editorial portrait cutout rising cleanly from the bottom edge)
    directly to H.264 MP4 @ 24fps.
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
    c_pad = 40
    if has_cutout:
        crop_frac = float(spec.get("cutout_crop_bottom_frac", 1.0))
        cutout_im, c_pad = make_cutout_with_shadow(
            STUDIO_DIR / spec["cutout_src"],
            int(spec["cutout_height_px"]),
            crop_bottom_frac=crop_frac,
        )
        c_enter = spec.get("cutout_enter_sec", 0.0)
        c_dur = spec.get("cutout_enter_dur_sec", 0.30)
        c_ax, c_ay = spec["cutout_anchor_xy"]
        c_bottom_y = spec.get("cutout_bottom_y", None)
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
                        s_val = 0.86 + 0.14 * sp
                        alpha = min(1.0, cu / 0.42)
                        dy = (1.0 - sp) * 85.0
                    else:
                        s_val = 1.0
                        alpha = 1.0
                        dy = 0.0

                    dx = c_drift_x * ue
                    breath = 1.0 + 0.006 * math.sin(2.0 * math.pi * (t / 4.2))
                    sc = s_val * breath

                    if abs(sc - 1.0) > 1e-3:
                        nw = max(2, int(round(cutout_im.width * sc)))
                        nh = max(2, int(round(cutout_im.height * sc)))
                        c_draw = cutout_im.resize((nw, nh), Image.Resampling.BILINEAR)
                    else:
                        c_draw = cutout_im

                    if alpha < 0.999:
                        arr = np.array(c_draw, dtype=np.uint8)
                        arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * alpha, 0, 255).astype(np.uint8)
                        c_draw = Image.fromarray(arr)

                    px = int(round(c_ax + dx - c_draw.width / 2.0))
                    if c_bottom_y is not None:
                        # Pin bottom edge of cropped 3/4 portrait cleanly to bottom_y (rises from frame edge!)
                        py = int(round(c_bottom_y + dy - c_draw.height + c_pad * sc))
                    else:
                        py = int(round(c_ay + dy - c_draw.height / 2.0))

                    # Fast region-only alpha composite (only touching cutout bounds)
                    frame.paste(c_draw, (px, py), c_draw)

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
    Render lossless RGBA MOV (`png` codec, 24fps) covering Frame-1 Hook Banner,
    Cecilia Payne & Iron Consensus plaques, and Henry Norris Russell archival medallion
    with crisp Lanczos spring motion (Frame 0 immediately legible for hook banner!).
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        list(tl["overlays"]["hook_banners"])
        + list(tl["overlays"]["title_tags"])
        + list(tl["overlays"].get("icon_popins", []))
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
                    if pid == "hook_title":
                        # Frame-1 immediate hook legibility: starts at 0.90 scale & 0.90 alpha on Frame 0!
                        s_val = 0.90 + 0.10 * spring_ease_out(u)
                        alpha = min(1.0, 0.90 + 0.10 * u)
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


def render_all_captions_mov(tl: dict, out_mov: Path):
    """
    Pack all 21 static speech-synced caption PNGs into ONE cached lossless RGBA MOV (`png` codec, 24fps)
    so ffmpeg performs only 1 single caption overlay instead of 21 chained yuv420p<->rgba passes!
    """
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
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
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


def synth_ep14_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 14 optical-prism & spectroscopy tactile Foley/SFX:
      - Frame-1 crisp glass prism chime hit + crystalline shimmer for `"IMPOSSIBLE." · HARVARD, 1925`
      - Tactile cut-paper standee pop as Cecilia Payne appears (1.25s) & plaque reveals (4.72s, 8.45s)
      - Transatlantic GIS map unfurl + Cambridge UK -> Cambridge MA twin compass beacon chimes (13.50s, 14.30s, 16.50s)
      - Delicate optical glass refraction glints as starlight splits through the prism (19.75s, 21.30s, 25.00s)
      - Ascending spectral Balmer line glass harmonics (H-delta, H-gamma, H-beta, He D3, H-alpha) +
        Hydrogen 74% / Helium 24% reveal bloom (27.85s .. 32.80s)
      - Brushed-brass archival medallion pop-in right on "Henry Norris Russell" (37.90s)
      - Soaring Star-Dome crystal-prism laser unfold whoosh + starlight gold -> ruby-rose & Balmer-cyan harmonic chord (41.88s, 44.55s)
      - 3-Colorway Finale crystalline singing-bowl blooms synced to Archival 1850 (47.13s) -> Gilded (49.00s) -> Ahsoka (50.80s) + crisp 0.90s exhale!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261414)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=3.0):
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

    def add_glass_prism_chime(t_sec, pitch=1.0, gain=0.20, pan=0.0, dur=0.95):
        """Crisp optical crystal-glass prism ping with shimmering overtone shimmer."""
        add_tone(
            t_sec, dur,
            freqs=[1056 * pitch, 2114 * pitch, 3172 * pitch, 5280 * pitch],
            amps=[0.46, 0.34, 0.16, 0.08],
            decays=[dur * 0.48, dur * 0.30, dur * 0.18, dur * 0.09],
            gain=gain, pan=pan, atk_ms=1.6,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.006],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.56, dur * 0.42, dur * 0.28, dur * 0.16],
            gain=gain, pan=pan, atk_ms=18.0,
        )

    def add_paper_whoosh(t_sec, dur=0.28, gain=0.15, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 10 if crisp else 20
        k2 = 54 if crisp else 104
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18, glass=True):
        i0 = int(t_sec * SR)
        m = min(int(0.105 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (205.0 * pitch) + (280.0 * pitch) * np.exp(-t / 0.019)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.025)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.56) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.56) * rg
        add_paper_whoosh(t_sec, dur=0.15, gain=gain * 0.70, pan=pan, crisp=True)
        if glass:
            add_glass_prism_chime(t_sec + 0.010, pitch=pitch * 0.88, gain=gain * 0.72, pan=pan, dur=0.68)

    def add_crystal_laser_unfold(t_sec, dur=1.75, gain=0.22, f_start=290.0, f_end=1160.0):
        """Soaring crystal-prism Star-Dome laser unfold whoosh + stereo harmonic shimmer."""
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
        u = t / dur
        f_inst = f_start * ((f_end / f_start) ** (u ** 0.74))
        phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
        tone_l = (
            0.46 * np.sin(phase)
            + 0.30 * np.sin(phase * 1.501)
            + 0.18 * np.sin(phase * 2.004)
            + 0.10 * np.sin(phase * 3.012)
        )
        tone_r = (
            0.46 * np.sin(phase + 0.32)
            + 0.30 * np.sin(phase * 1.501 - 0.24)
            + 0.18 * np.sin(phase * 2.004 + 0.18)
            + 0.10 * np.sin(phase * 3.012)
        )
        wn_l = rng.standard_normal(m)
        wn_r = rng.standard_normal(m)
        air_l = np.convolve(wn_l, np.ones(14) / 14.0, mode="same") - np.convolve(wn_l, np.ones(78) / 78.0, mode="same")
        air_r = np.convolve(wn_r, np.ones(14) / 14.0, mode="same") - np.convolve(wn_r, np.ones(78) / 78.0, mode="same")
        air_l /= (np.max(np.abs(air_l)) + 1e-6)
        air_r /= (np.max(np.abs(air_r)) + 1e-6)

        env = (np.sin(np.pi * (u ** 0.78)) ** 1.32) * np.exp(-0.85 * u)
        buf[i0:i0 + m, 0] += (tone_l * 0.66 + air_l * 0.34) * env * gain
        buf[i0:i0 + m, 1] += (tone_r * 0.66 + air_r * 0.34) * env * gain

    def add_iron_clang_to_starlight(t_sec, gain=0.21, pan_iron=-0.22, pan_star=0.22):
        """Crisp forged-iron metallic clang immediately resolving into a shimmering starlight prism chime."""
        # 1. Forged metallic iron clang (inharmonic metallic bell partials + short metallic strike transient)
        add_tone(
            t_sec, 0.52,
            freqs=[292.0, 618.0, 964.0, 1525.0, 2240.0],
            amps=[0.42, 0.34, 0.24, 0.16, 0.10],
            decays=[0.24, 0.18, 0.12, 0.08, 0.05],
            gain=gain, pan=pan_iron, atk_ms=1.2,
        )
        add_paper_whoosh(t_sec, dur=0.14, gain=gain * 0.55, pan=pan_iron, crisp=True)
        # 2. Shimmering starlight prism chimebloom sweeping right onto the radiant H/He star
        add_glass_prism_chime(t_sec + 0.16, pitch=1.18, gain=gain * 0.92, pan=pan_star, dur=1.05)
        add_crystal_bowl(t_sec + 0.20, f0=528.0, dur=1.75, gain=gain * 0.45, pan=pan_star)

    # === Beat 01a: Frame-1 Psychological Hook (`"IMPOSSIBLE." · HARVARD, 1925`) ===
    add_paper_whoosh(0.01, dur=0.26, gain=0.17, pan=-0.06, crisp=True)
    add_glass_prism_chime(0.015, pitch=1.08, gain=0.24, pan=0.04, dur=1.10)
    add_crystal_bowl(0.04, f0=528.0, dur=1.65, gain=0.095, pan=-0.04)
    # Cecilia Payne standee pop-in at 1.25s
    add_card_pop(1.25, pitch=1.04, pan=0.18, gain=0.18, glass=True)

    # === Beat 01b: Cecilia Hero Reveal + Harvard 1925 Plaque (4.50s / 4.72s) ===
    add_paper_whoosh(4.50, dur=0.24, gain=0.14, pan=-0.10, crisp=False)
    add_card_pop(4.72, pitch=1.06, pan=0.20, gain=0.18, glass=True)

    # === Beat 02: Iron vs. Hydrogen Split Icon Pop-In + Metallic Clang -> Starlight Chime (8.00s / 8.40s) ===
    add_paper_whoosh(8.00, dur=0.28, gain=0.13, pan=0.0, crisp=False)
    add_iron_clang_to_starlight(8.40, gain=0.22, pan_iron=-0.22, pan_star=0.22)
    add_paper_whoosh(13.05, dur=0.16, gain=0.09, pan=0.0, crisp=False)

    # === Beat 03: Transatlantic GIS Route Map (13.50s -> 19.75s) ===
    add_paper_whoosh(13.50, dur=0.32, gain=0.15, pan=-0.10, crisp=False)
    add_glass_prism_chime(14.30, pitch=0.94, gain=0.13, pan=0.20, dur=0.58)   # Cambridge, UK departure
    add_glass_prism_chime(16.55, pitch=1.14, gain=0.15, pan=-0.20, dur=0.72)  # Cambridge, MA / Harvard arrival
    add_crystal_bowl(16.75, f0=432.0, dur=2.2, gain=0.075, pan=0.0)

    # === Beat 04 & 05a: Harvard Prism Omni Clip & Spectrum Punch-In (19.75s -> 27.25s) ===
    add_paper_whoosh(19.75, dur=0.28, gain=0.13, pan=-0.06, crisp=True)
    add_glass_prism_chime(21.15, pitch=1.22, gain=0.15, pan=0.10, dur=0.85)   # "split starlight through glass prisms"
    add_glass_prism_chime(25.00, pitch=1.32, gain=0.14, pan=-0.08, dur=0.75)  # Beat 05a macro prism punch-in

    # === Beat 05b: Archival Balmer Spectroscopy Plate + Iron vs. Hydrogen Reprise (27.25s -> 36.00s) ===
    add_paper_whoosh(27.25, dur=0.28, gain=0.14, pan=0.0, crisp=False)
    add_iron_clang_to_starlight(27.80, gain=0.16, pan_iron=-0.18, pan_star=0.18)
    # Ascending spectral Balmer harmonics as H-delta, H-gamma, H-beta, He D3, H-alpha ignite!
    add_glass_prism_chime(27.90, pitch=0.88, gain=0.10, pan=-0.24, dur=0.55)  # H-delta
    add_glass_prism_chime(29.10, pitch=1.00, gain=0.11, pan=-0.14, dur=0.55)  # H-gamma
    add_glass_prism_chime(30.25, pitch=1.12, gain=0.12, pan=-0.02, dur=0.60)  # H-beta
    add_glass_prism_chime(31.50, pitch=1.26, gain=0.15, pan=0.12, dur=0.78)   # He D3 + Hydrogen/Helium bars surge!
    add_glass_prism_chime(32.55, pitch=1.42, gain=0.16, pan=0.24, dur=0.92)   # H-alpha ruby + 74% / 24% reveal!
    add_crystal_bowl(31.65, f0=528.0, dur=3.2, gain=0.095, pan=0.0)

    # === Beat 06: Henry Norris Russell Medallion Pop-In (36.00s / 37.90s) ===
    add_paper_whoosh(36.00, dur=0.26, gain=0.13, pan=-0.08, crisp=False)
    add_card_pop(37.90, pitch=1.02, pan=0.16, gain=0.20, glass=True)
    # Warm resonant academic chord on Russell medallion
    add_tone(37.98, 0.85, freqs=[396.0, 594.0, 792.0], amps=[0.36, 0.28, 0.14], decays=[0.42, 0.30, 0.18], gain=0.10, pan=0.14)
    add_paper_whoosh(41.55, dur=0.18, gain=0.09, pan=0.0, crisp=False)

    # === Beat 07: Star-Dome Finale Hero (41.875s -> 47.375s) ===
    add_crystal_bowl(41.88, f0=396.0, dur=3.0, gain=0.11, pan=0.0)
    # Soaring crystal-prism laser unfold whoosh!
    add_crystal_laser_unfold(41.95, dur=1.80, gain=0.23, f_start=280.0, f_end=1180.0)
    add_glass_prism_chime(43.25, pitch=1.18, gain=0.16, pan=-0.12, dur=0.95)
    # Hydrogen-alpha ruby-rose & Balmer-cyan shift right on "proved she had been right all along"
    add_crystal_laser_unfold(44.50, dur=1.45, gain=0.18, f_start=432.0, f_end=1360.0)
    add_crystal_bowl(44.65, f0=528.0, dur=2.6, gain=0.11, pan=0.12)

    # === Beat 08: Showstopping 3-Colorway Finale (47.125s -> 52.667s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    # Archival 1850 bloom
    add_crystal_bowl(xf_t, f0=432.0, dur=4.8, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.18, f0=648.0, dur=3.6, gain=0.075, pan=0.16)
    # Gilded 3/4 Relief transition glint (~49.00s)
    add_glass_prism_chime(49.00, pitch=1.15, gain=0.12, pan=-0.12, dur=0.80)
    # Ahsoka 3/4 Relief transition glint (~50.80s)
    add_glass_prism_chime(50.80, pitch=1.34, gain=0.14, pan=0.12, dur=0.95)

    # Crisp ~0.90s natural singing-bowl exhale after VO ends (51.68s -> 52.67s)
    add_crystal_bowl(51.60, f0=528.0, dur=1.06, gain=0.105, pan=0.0)
    tail_n = int(0.86 * SR)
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

    print("1/5 Building Episode 14 overlays (Frame-1 Hook Plaque, Cecilia Tag, Iron vs Hydrogen Icon Pop-Ins, Russell Medallion, Whisper Watermark, 21 Captions)...")
    cards_info = build_all_ep14_overlays(tl)
    popin_mov = EDIT_DIR / "_ep14_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    caps_mov = EDIT_DIR / "_ep14_captions_anim.mov"
    render_all_captions_mov(tl, caps_mov)
    print(f"    Packed 21 captions into single lossless RGBA stream ({caps_mov.name})")

    print("2/5 Synthesizing Episode 14 optical-prism & Star-Dome Foley/SFX (glass chimes, Balmer harmonics, crystal-prism laser unfold, 0.9s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep14_foley(tl, foley_wav)

    print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        seg = EDIT_DIR / f"_ep14_seg_{s['id']}.mp4"
        kind = s["kind"]

        if kind in ("ken_burns_plate", "ken_burns_diorama"):
            render_ken_burns_segment(s, seg, W, H, FPS)
        elif kind == "video_zoom":
            src_path = STUDIO_DIR / s["src"]
            assert src_path.exists(), f"Missing clip: {src_path}"
            cz = s.get("crop_zoom", 1.24)
            cy_frac = s.get("crop_center_y_frac", 0.48)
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
            foley_clip = EDIT_DIR / f"_ep14_omni_foley_{s['id']}.wav"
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

    video_base = EDIT_DIR / "_ep14_video_base.mp4"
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

    print("4/5 Compositing animated overlays, Iron vs Hydrogen pop-ins, Russell medallion, 21 canonical captions, whisper watermark & mastering -14.0 LUFS...")
    fw = tl["overlays"]["finale_watermark"]
    fw_png = STUDIO_DIR / fw["png"]
    assert fw_png.exists(), f"Missing finale watermark: {fw_png}"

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
    cur = "v_final"

    video_titled = EDIT_DIR / "_ep14_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep14_audio_mix_raw.wav"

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

    print("5/5 Extracting Episode 14 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Hero poster at Beat 01a (t=1.80s: Harvard prism diorama + Cecilia Payne cutout + `"IMPOSSIBLE."` / `HARVARD, 1925`)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.80", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep14_qa_f{k}.png"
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

    # Extra 3-frame Beat 08 Finale Colorways QA strip (`Archival 1850`, `Gilded`, `Ahsoka`)
    fin_qa_png = STUDIO_DIR / tl["outputs"]["qa_finale_3colorways_png"]
    fin_ts_labels = [
        (tl["outputs"]["qa_finale_timestamps_sec"][0], f"{tl['outputs']['qa_finale_timestamps_sec'][0]:.1f}s · Archival 1850 (Orion)"),
        (tl["outputs"]["qa_finale_timestamps_sec"][1], f"{tl['outputs']['qa_finale_timestamps_sec'][1]:.1f}s · Gilded (Orion)"),
        (tl["outputs"]["qa_finale_timestamps_sec"][2], f"{tl['outputs']['qa_finale_timestamps_sec'][2]:.1f}s · Ahsoka (Orion)"),
    ]
    fin_strip = Image.new("RGB", (360 * 3 + 20 * 4, 640 + 76), (14, 20, 32))
    sd_fin = ImageDraw.Draw(fin_strip)
    f_hdr = load_sans(22, bold=True)
    for k, (ts, lbl) in enumerate(fin_ts_labels):
        tp = EDIT_DIR / f"_ep14_qa_fin{k}.png"
        run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        x_col = 20 + k * 380
        tw = sd_fin.textlength(lbl, font=f_hdr)
        sd_fin.text((x_col + (360 - tw) / 2.0, 16), lbl, font=f_hdr, fill=(250, 243, 230, 255))
        fin_strip.paste(im, (x_col, 56))
    fin_strip.save(fin_qa_png)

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
        "qa_finale_3colorways": str(fin_qa_png),
        "poster": str(poster_png),
        "rejected_assets_excluded": ["ep14_blender_hydrogen_prism.mp4"],
        "caption_safe_y_min": 1534,
        "stardome_caption_y_center": 1675,
        "qa_fixes_applied": [
            "3/4 waist-up editorial portrait Cecilia cutout rising from bottom edge (zero tiny shoes on tabletop papers)",
            "Beat 02 & Beat 05b Iron vs Hydrogen split-icon spring pop-in (`popin_iron_vs_hydrogen.png`) + metallic clang -> starlight chime SFX",
            "Beat 07 Star-Dome lifted 168px + ruby-rose grade + captions at y_center=1675 clearing shoes & mirror seam",
            "Beat 08 swapped to 3/4 Relief ORION-ONLY 3-colorway spotlight (`cardstock-v2/cardstock_rose_orion_spotlight.mp4`: Archival 1850 -> Gilded -> Ahsoka) + opaque dark-twilight watermark plaque",
            "Updated route map with CAMBRIDGE, MA legible + dedicated 3-colorway Orion-focus finale QA strip",
        ],
        "canonical_spellings_verified": [
            "1925",
            "Cecilia Payne",
            "Cambridge, England",
            "Harvard",
            "glass prisms",
            "hydrogen and helium",
            "Henry Norris Russell",
            "Princeton",
            "spurious",
            "Pathfindr · Map of the Heavens",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
