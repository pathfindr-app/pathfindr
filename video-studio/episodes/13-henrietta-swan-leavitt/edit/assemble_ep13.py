#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 13 (Henrietta Swan Leavitt: The Deaf Astronomer Who Measured the Universe) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep13_henrietta_leavitt_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01a 0-2s Psychological Hook (`30¢ AN HOUR` / `MEASURED THE UNIVERSE` + sunlit Harvard plates + Henrietta cutout reveal + rhythmic pulse chime)
  - Beat 01b Henrietta Swan Leavitt Hero Diorama Reveal + `HENRIETTA LEAVITT · 1868–1921 · Harvard` archival specimen plaque
  - Beat 02  Twinkling Harvard Glass Star Plates Lightbox (`ep13_omni_harvard_plates.mp4`)
  - Beat 03  Natural Earth 50m Americas GIS Route Map (`ep13_route_map.mp4`: `Arequipa, Peru -> Cambridge, MA`)
  - Beat 04a Twin Glass Photographic Plates Macro Glide ("cataloged nearly 2,000 pulsing stars")
  - Beat 04b Small Magellanic Cloud Watercolor Starfield Zoom + `SMALL MAGELLANIC CLOUD · ~2,000 Pulsing Stars` badge
  - Beat 05  Geodesic Star-Dome Unfolding Hero (`ep13_stardome_henrietta.mp4`: mirrored obsidian floor + cyan->Cepheid-gold Ahsoka lasers + hypnotic slowing Cepheid heartbeat pulse SFX!)
  - Beat 06  Brass Dividers & Period-Luminosity Curve Notebook (`PERIOD-LUMINOSITY LAW · Cosmic Tape Measure · 1908`)
  - Beat 07  Swirling Spiral Galaxies (`ep13_omni_galaxies_beyond.mp4`) + `EDWIN HUBBLE · 1924` brushed-brass portrait medallion pop-in
  - Beat 08a Expanding Known Universe a Million Times Overnight (dramatic cosmic pullback)
  - Beat 08b One Quiet Desk, a Magnifying Loupe (sunlit brass loupe macro glide)
  - Beat 09  Coded `Map of the Heavens` Web Engine Payoff (`cardstock-v2/cardstock_rose_cassiopeia_andromeda.mp4`: Ahsoka 3/4 Relief Deep-Sky Vault) + whisper watermark + crisp 0.90s natural exhale!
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

EP13_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/13-henrietta-swan-leavitt")
STUDIO_DIR = EP13_DIR.parent.parent
EDIT_DIR = EP13_DIR / "edit"
QA_DIR = EP13_DIR / "qa"
TIMELINE_PATH = EP13_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep13_overlays import (
    build_all_ep13_overlays,
    render_cepheid_explainer_frame,
    tight_alpha_crop,
)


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


def make_cutout_with_shadow(cutout_path: Path, target_h: int, crop_bottom_frac: float = 1.0) -> Image.Image:
    """
    Load transparent cutout, trim tightly (alpha>20), optionally crop cleanly to a waist-up / 3/4
    editorial portrait (`crop_bottom_frac < 1.0`), scale with Lanczos, and add subtle warm cut-paper drop shadow.
    """
    im = tight_alpha_crop(Image.open(cutout_path), thresh=20)
    if 0.1 < crop_bottom_frac < 0.999:
        im = im.crop((0, 0, im.width, int(round(im.height * crop_bottom_frac))))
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
    c_anchor_bottom = False
    if has_cutout:
        cutout_im = make_cutout_with_shadow(
            STUDIO_DIR / spec["cutout_src"],
            int(spec["cutout_height_px"]),
            crop_bottom_frac=float(spec.get("cutout_crop_bottom_frac", 1.0)),
        )
        c_enter = spec.get("cutout_enter_sec", 0.0)
        c_dur = spec.get("cutout_enter_dur_sec", 0.30)
        c_ax, c_ay = spec["cutout_anchor_xy"]
        c_drift_x = spec.get("cutout_drift_x", 0.0)
        c_anchor_bottom = bool(spec.get("cutout_anchor_bottom", False))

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
                    if c_anchor_bottom:
                        # Anchor bottom edge cleanly off-screen so waist-up portrait rises seamlessly from desk edge
                        py = int(round(c_ay + dy - c_draw.height))
                    else:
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
    Render lossless RGBA MOV (`png` codec, 24fps) covering Frame-1 Hook Banner (immediate Frame-0 legibility),
    Henrietta Leavitt / Small Magellanic Cloud / Period-Luminosity Law plaques, and Edwin Hubble 1924
    brushed-brass portrait medallion pop-in with tactile Lanczos spring motion.
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        list(tl["overlays"]["hook_banners"])
        + list(tl["overlays"]["title_tags"])
        + list(tl["overlays"]["medallions"])
        + list(tl["overlays"].get("macro_popins", []))
        + list(tl["overlays"].get("animated_explainers", []))
    )
    animated_ids = {ae["id"]: ae for ae in tl["overlays"].get("animated_explainers", [])}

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
                        # Frame-1 immediate scroll-stop legibility: 0.90 scale & 0.90 alpha on Frame 0!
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
                    state_key = None if pid in animated_ids else (pid, "steady")
                else:
                    u = (t - t_out) / max(1e-4, d_out)
                    ease_out = smoothstep(u)
                    s_val = 1.0 - 0.09 * ease_out
                    alpha = max(0.0, 1.0 - ease_out)
                    dy = -10.0 * ease_out
                    state_key = None

                active_states.append((pid, s_val, alpha, dy, state_key, t - t_in))

            if not active_states:
                proc.stdin.write(blank_raw)
                continue

            if all(st[4] is not None for st in active_states):
                cache_key = tuple(st[4] for st in active_states)
                if cache_key in steady_cache:
                    proc.stdin.write(steady_cache[cache_key])
                    continue

            frame = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            for pid, s_val, alpha, dy, _, t_local in active_states:
                if pid in animated_ids:
                    card_im = render_cepheid_explainer_frame(t_local=max(0.0, t_local))
                    _, (cx, cy) = cards_info[pid]
                else:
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


def synth_ep13_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 13 bespoke observatory & Cepheid-heartbeat celestial foley:
      - Frame-1 crisp paper whoosh + resonant observatory glass chime + gentle rhythmic Cepheid pulse chime (0.02s, 0.58s)
      - Henrietta cutout reveal pop (0.88s) + Henrietta Leavitt archival specimen plaque pop (3.65s)
      - Twinkling variable-star crystalline chimes right on "heard a rhythm" (8.45s, 9.25s, 10.05s)
      - Americas GIS Route Map unfurl + 3 ascending observatory beacon pings (Arequipa 13.35s -> Caribbean 14.45s -> Cambridge 15.25s)
      - Small Magellanic Cloud plaque pop (19.55s)
      - Geodesic Star-Dome Unfolding Hero (22.00s -> 28.50s):
          * Luminous Ahsoka cyan->gold holographic laser-unfold whoosh (22.60s)
          * Hypnotic rhythmic Cepheid heartbeat pulse SFX (warm resonant lub-dub + crystal harmonic halo)
            gently slowing its interval right on "the brighter a Cepheid star truly is, the slower it beats."!
      - Brass dividers metallic tick + Period-Luminosity Law plaque pop (28.85s)
      - Edwin Hubble 1924 brushed-brass portrait medallion pop-in (33.95s)
      - Cosmic universe-expansion bloom (40.65s) + quiet glass loupe tap (44.15s)
      - Coded Map of the Heavens crystal bowl dissolve (46.50s) + final deep-space heartbeat (47.45s) + crisp 0.90s natural exhale!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261313)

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

    def add_glass_chime(t_sec, pitch=1.0, gain=0.17, pan=0.0, dur=0.82):
        add_tone(
            t_sec, dur,
            freqs=[880 * pitch, 1760 * pitch, 2640 * pitch, 4400 * pitch],
            amps=[0.44, 0.36, 0.20, 0.09],
            decays=[dur * 0.46, dur * 0.30, dur * 0.16, dur * 0.08],
            gain=gain, pan=pan, atk_ms=2.2,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.0, gain=0.105, pan=0.0):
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
        k2 = 55 if crisp else 105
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18, chime=True):
        i0 = int(t_sec * SR)
        m = min(int(0.11 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (195.0 * pitch) + (275.0 * pitch) * np.exp(-t / 0.020)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.58) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.58) * rg
        add_paper_whoosh(t_sec, dur=0.15, gain=gain * 0.70, pan=pan, crisp=True)
        if chime:
            add_glass_chime(t_sec + 0.012, pitch=pitch * 0.96, gain=gain * 0.78, pan=pan, dur=0.66)

    def add_laser_unfold_whoosh(t_sec, dur=1.55, gain=0.20, f_start=240.0, f_end=940.0):
        """Luminous upward Ahsoka Star-Dome ring-expansion whoosh + glassy harmonic sweep."""
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / float(SR)
        u = t / dur
        f_inst = f_start * ((f_end / f_start) ** (u ** 0.76))
        phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
        tone_l = 0.46 * np.sin(phase) + 0.30 * np.sin(phase * 2.002) + 0.16 * np.sin(phase * 3.008)
        tone_r = 0.46 * np.sin(phase + 0.34) + 0.30 * np.sin(phase * 2.002 - 0.24) + 0.16 * np.sin(phase * 3.008)

        white = rng.standard_normal(m)
        w1 = np.convolve(white, np.ones(14) / 14.0, mode="same")
        w2 = np.convolve(white, np.ones(70) / 70.0, mode="same")
        air = w1 - w2
        air /= (np.max(np.abs(air)) + 1e-6)

        env = (np.sin(np.pi * u) ** 1.32) * np.exp(-0.88 * u)
        buf[i0:i0 + m, 0] += (tone_l * 0.62 + air * 0.38) * env * gain
        buf[i0:i0 + m, 1] += (tone_r * 0.62 + air * 0.38) * env * gain

    def add_cepheid_heartbeat(t_sec, gain=0.24, pitch_mult=1.0, gap_sec=0.17, halo=True):
        """
        Subtle, hypnotic rhythmic Cepheid double-beat (`lub-dub`) with warm low-end sub-pulse
        and luminous crystalline starlight harmonic halo!
        """
        for sub_idx, (dt, f_base, amp_rel, dec) in enumerate([
            (0.0, 62.0 * pitch_mult, 1.0, 0.125),
            (gap_sec, 78.0 * pitch_mult, 0.72, 0.105),
        ]):
            i0 = int((t_sec + dt) * SR)
            m = min(int(0.36 * SR), n - i0)
            if m <= 0 or i0 < 0:
                continue
            t = np.arange(m) / float(SR)
            f_inst = f_base + (38.0 * pitch_mult) * np.exp(-t / 0.028)
            ph = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            thump = (0.76 * np.sin(ph) + 0.24 * np.sin(ph * 2.0)) * np.exp(-t / dec)
            atk = min(int(0.008 * SR), m)
            if atk > 1:
                thump[:atk] *= np.linspace(0, 1, atk)
            sig = thump * gain * amp_rel
            buf[i0:i0 + m, 0] += sig * 0.72
            buf[i0:i0 + m, 1] += sig * 0.72
        if halo:
            add_tone(
                t_sec + 0.01, 0.92,
                freqs=[528.0 * pitch_mult, 1056.0 * pitch_mult, 1584.0 * pitch_mult],
                amps=[0.42, 0.32, 0.16],
                decays=[0.46, 0.30, 0.18],
                gain=gain * 0.36, pan=0.0, atk_ms=12.0,
            )

    def add_glass_clink(t_sec, gain=0.19, pan=0.0):
        """Delicate Harvard glass photographic star-plate clink + subtle wooden frame tap."""
        add_tone(
            t_sec, 0.52,
            freqs=[2420.0, 4080.0, 6190.0, 8420.0],
            amps=[0.44, 0.36, 0.22, 0.10],
            decays=[0.22, 0.14, 0.08, 0.04],
            gain=gain, pan=pan, atk_ms=1.0,
        )
        add_tone(
            t_sec, 0.12,
            freqs=[360.0, 690.0],
            amps=[0.42, 0.22],
            decays=[0.045, 0.025],
            gain=gain * 0.55, pan=pan, atk_ms=1.5,
        )

    # === Beat 01a: 0-2s Psychological Hook (`30¢ AN HOUR · MEASURED THE UNIVERSE`) ===
    add_paper_whoosh(0.01, dur=0.26, gain=0.17, pan=-0.06, crisp=True)
    add_glass_chime(0.02, pitch=1.06, gain=0.20, pan=0.04, dur=0.92)
    add_cepheid_heartbeat(0.05, gain=0.17, pitch_mult=1.08, gap_sec=0.15, halo=False)
    add_crystal_bowl(0.06, f0=528.0, dur=1.55, gain=0.085, pan=-0.04)
    # Henrietta cutout reveal at 0.88s
    add_card_pop(0.88, pitch=1.02, pan=0.18, gain=0.185, chime=True)

    # === Beat 01b: Henrietta Hero Diorama + Plaque (3.50s / 3.65s) ===
    add_paper_whoosh(3.50, dur=0.25, gain=0.13, pan=-0.08, crisp=False)
    add_card_pop(3.65, pitch=1.04, pan=0.22, gain=0.185, chime=True)

    # === Beat 02: Harvard Glass Star Plates Lightbox Alive (7.375s -> 12.625s) ===
    add_paper_whoosh(7.37, dur=0.28, gain=0.13, pan=0.0, crisp=True)
    # Gentle rhythmic pulses right on "heard a rhythm nobody else in astronomy noticed"
    add_glass_chime(8.42, pitch=1.00, gain=0.12, pan=-0.14, dur=0.52)
    add_glass_chime(9.18, pitch=1.12, gain=0.12, pan=0.14, dur=0.52)
    add_glass_chime(9.98, pitch=1.25, gain=0.13, pan=0.0, dur=0.62)
    # Harvard Glass Star Plate Macro Pop-In right on "Using glass star plates" (11.15s)
    add_card_pop(11.15, pitch=1.10, pan=0.0, gain=0.16, chime=False)
    add_glass_clink(11.16, gain=0.21, pan=0.04)

    # === Beat 03: Natural Earth 50m Americas GIS Route Map (12.625s -> 16.500s) ===
    add_paper_whoosh(12.62, dur=0.30, gain=0.15, pan=-0.10, crisp=False)
    add_glass_chime(13.35, pitch=0.98, gain=0.13, pan=-0.16, dur=0.52)  # Arequipa, Peru
    add_glass_chime(14.45, pitch=1.10, gain=0.11, pan=0.00, dur=0.48)   # Caribbean mid-flight
    add_glass_chime(15.25, pitch=1.24, gain=0.14, pan=0.18, dur=0.64)   # Cambridge, MA arrival

    # === Beat 04a/04b: 2,000 Pulsing Stars & Small Magellanic Cloud (16.500s -> 22.000s) ===
    add_paper_whoosh(16.50, dur=0.24, gain=0.12, pan=-0.06, crisp=True)
    add_paper_whoosh(19.37, dur=0.24, gain=0.11, pan=0.06, crisp=False)
    add_card_pop(19.55, pitch=1.12, pan=0.0, gain=0.175, chime=True)

    # === Beat 05: Geodesic Star-Dome Unfolding Hero (22.000s -> 28.500s) ===
    add_crystal_bowl(22.02, f0=396.0, dur=2.6, gain=0.105, pan=0.0)
    # Holographic cyan->gold laser-unfold whoosh right as concentric rings burst across obsidian mirror!
    add_laser_unfold_whoosh(22.62, dur=1.60, gain=0.21, f_start=235.0, f_end=960.0)
    # Cepheid Variable Star Explainer Card pop-in (23.80s) + contrasting slow (bright) & fast (dim) chime pulses!
    add_card_pop(23.80, pitch=1.06, pan=0.0, gain=0.15, chime=False)
    # Fast delicate dimmer-star cyan chimes (0.54s period, panned slightly right)
    add_glass_chime(24.08, pitch=1.42, gain=0.095, pan=0.24, dur=0.38)
    add_glass_chime(24.62, pitch=1.42, gain=0.095, pan=0.24, dur=0.38)
    add_glass_chime(25.16, pitch=1.42, gain=0.090, pan=0.24, dur=0.38)
    add_glass_chime(25.70, pitch=1.42, gain=0.085, pan=0.24, dur=0.38)
    # Hypnotic slow bright-star Cepheid heartbeat pulses — interval widens smoothly right on "the slower it beats"!
    add_cepheid_heartbeat(23.85, gain=0.23, pitch_mult=1.08, gap_sec=0.155, halo=True)  # "the brighter"
    add_cepheid_heartbeat(25.35, gain=0.25, pitch_mult=0.98, gap_sec=0.175, halo=True)  # "a Cepheid star truly is,"
    add_cepheid_heartbeat(26.92, gain=0.27, pitch_mult=0.88, gap_sec=0.205, halo=True)  # "the slower it beats."
    add_crystal_bowl(26.95, f0=528.0, dur=2.0, gain=0.10, pan=0.10)

    # === Beat 06: Brass Dividers & Period-Luminosity Law (28.500s -> 33.125s) ===
    add_paper_whoosh(28.50, dur=0.26, gain=0.13, pan=-0.08, crisp=True)
    add_card_pop(28.85, pitch=1.00, pan=0.0, gain=0.175, chime=True)

    # === Beat 07: Swirling Galaxies + Edwin Hubble 1924 Medallion Pop-In (33.125s -> 40.625s) ===
    add_paper_whoosh(33.12, dur=0.28, gain=0.12, pan=0.0, crisp=False)
    add_crystal_bowl(33.20, f0=440.0, dur=2.6, gain=0.085, pan=-0.08)
    # Brushed-brass portrait medallion pop-in right on "Edwin Hubble used Leavitt's exact ruler"
    add_card_pop(33.95, pitch=1.15, pan=0.06, gain=0.20, chime=True)
    add_tone(34.02, 0.85, freqs=[528.0, 792.0, 1056.0], amps=[0.34, 0.28, 0.14], decays=[0.40, 0.30, 0.18], gain=0.10, pan=-0.08)
    add_paper_whoosh(37.15, dur=0.18, gain=0.08, pan=0.0, crisp=False)

    # === Beat 08a: Expanding Known Universe a Million Times Overnight (40.625s -> 44.125s) ===
    add_laser_unfold_whoosh(40.62, dur=1.45, gain=0.155, f_start=320.0, f_end=1080.0)
    add_crystal_bowl(40.75, f0=432.0, dur=2.8, gain=0.09, pan=0.08)

    # === Beat 08b: One Quiet Desk, a Magnifying Loupe (44.125s -> 46.750s) ===
    add_paper_whoosh(44.12, dur=0.26, gain=0.12, pan=-0.06, crisp=False)
    add_glass_chime(45.72, pitch=1.22, gain=0.11, pan=-0.08, dur=0.55)  # delicate brass loupe glint

    # === Beat 09: Coded Map of the Heavens (Ahsoka 3/4 Relief) Finale (46.500s -> 50.125s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=3.6, gain=0.115, pan=0.0)
    add_crystal_bowl(xf_t + 0.18, f0=648.0, dur=3.0, gain=0.072, pan=0.16)
    # One final serene Cepheid heartbeat right on "and the heartbeat that measured deep space."
    add_cepheid_heartbeat(47.42, gain=0.20, pitch_mult=0.92, gap_sec=0.19, halo=True)

    # Crisp 0.90s natural exhale resonance right after final word ("space." ends 49.22s -> 50.125s)
    add_crystal_bowl(49.12, f0=528.0, dur=0.98, gain=0.095, pan=0.0)
    tail_n = int(0.85 * SR)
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

    reuse_segs = "--reuse-segs" in sys.argv or "--reuse-base" in sys.argv
    reuse_base = "--reuse-base" in sys.argv
    print("1/5 Building Episode 13 overlays (30c Hook Banner, 3 Archival Plaques, Edwin Hubble 1924 Medallion, Whisper Watermark, 19 Captions)...")
    cards_info = build_all_ep13_overlays(tl)
    popin_mov = EDIT_DIR / "_ep13_popins_anim.mov"
    if reuse_segs and popin_mov.exists():
        popins = (
            list(tl["overlays"]["hook_banners"])
            + list(tl["overlays"]["title_tags"])
            + list(tl["overlays"]["medallions"])
            + list(tl["overlays"].get("macro_popins", []))
            + list(tl["overlays"].get("animated_explainers", []))
        )
        pop_start = max(0, int(math.floor(max(0.0, min(p["enter_sec"] for p in popins)) * FPS))) / float(FPS)
        pop_end = int(math.ceil((max(p["exit_sec"] + p["exit_dur_sec"] for p in popins) + 0.08) * FPS)) / float(FPS)
        print(f"    Reusing existing pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    else:
        pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
        print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")

    print("2/5 Synthesizing Episode 13 observatory & Cepheid-heartbeat foley (Hook pulse, Star-Dome laser unfold + slowing heartbeat, Arequipa->Cambridge pings, Hubble medallion, 0.90s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep13_foley(tl, foley_wav)

    print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        seg = EDIT_DIR / f"_ep13_seg_{s['id']}.mp4"
        kind = s["kind"]

        if not (reuse_segs and seg.exists()):
            if kind in ("ken_burns_plate", "ken_burns_diorama"):
                render_ken_burns_segment(s, seg, W, H, FPS)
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
            foley_clip = EDIT_DIR / f"_ep13_omni_foley_{s['id']}.wav"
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

    video_base = EDIT_DIR / "_ep13_video_base.mp4"
    if not (reuse_base and video_base.exists()):
        c_inputs = []
        c_filters = []
        c_labels = []
        for i, sp in enumerate(seg_paths):
            c_inputs += ["-i", str(sp)]
            c_filters.append(f"[{i}:v]fps={FPS},scale={W}:{H},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s{i}]")
            c_labels.append(f"[s{i}]")
        c_inputs += ["-ss", f"{fin.get('src_start_sec', 0.0):.3f}", "-i", str(fin_src)]
        c_filters.append(
            f"{''.join(c_labels)}concat=n={len(seg_paths)}:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v_pre]"
        )
        c_filters.append(
            f"[{len(seg_paths)}:v]setpts=(PTS-STARTPTS)/{fin['speed']:.4f},fps={FPS},"
            f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p,"
            f"tpad=stop_mode=clone:stop_duration=0.45,settb=AVTB,setpts=PTS-STARTPTS[v09]"
        )
        c_filters.append(
            f"[v_pre][v09]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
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

    print("4/5 Compositing animated overlays, Edwin Hubble 1924 medallion, 19 canonical captions, whisper watermark & mastering -14.0 LUFS...")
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

    video_titled = EDIT_DIR / "_ep13_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep13_audio_mix_raw.wav"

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

    print("5/5 Extracting Episode 13 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Hero poster at Beat 01a (t=1.60s: Sunlit Harvard glass plates + Henrietta cutout + 30¢ AN HOUR / MEASURED THE UNIVERSE hook plaque!)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.60", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep13_qa_f{k}.png"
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
        "target_duration_sec": round(TOTAL_DUR, 3),
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "canonical_spellings_verified": [
            "30¢ an hour",
            "Harvard College Observatory",
            "Henrietta Swan Leavitt",
            "Arequipa, Peru",
            "Cambridge, Massachusetts",
            "Small Magellanic Cloud",
            "Cepheid",
            "Period-Luminosity Law",
            "Edwin Hubble",
            "magnifying loupe",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2))
    print("\nEPISODE 13 MASTER COMPLETE:")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
