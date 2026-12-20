#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 25
("Do Humpback Whales Navigate to Hawaiʻi by the Stars?" · Batch 4 — Sacred Winter Skies)
Modular Episode Assembler (`1080x1920`, `24fps`, H.264 CRF 17, 48kHz stereo AAC 192k, `-14.0 LUFS`):
  - Beat 01a/b Viral Hook (`ep25_omni_whale_spyhop_maui.mp4` + plate push-in + `NO SONAR · 3,000 MILES`)
  - Beat 02a/b/c Alaska -> Hawaiʻi `<1°` Great-Circle GIS Track (`ep25_route_map.mp4` 1.0x uncropped, ZERO overlapping pop-ins!)
                + underwater baleen whale (`ep25_omni_whale_underwater_stars.mp4`)
                + `ALASKA → HAWAIʻI`, `NO ECHOLOCATION · BALEEN WHALE`, `TRAVIS HORTON STUDY · <1° HEADING`
  - Beat 03a/b Underwater Starlight Refraction (`ep25_omni_whale_underwater_stars.mp4` + plate push-in + `MAGNETIC THEORIES UNPROVEN`)
  - Beat 04a Dual-Focus Cetacean Eye Optics (`popin_whale_eye_optics.png` elastic pop-in + `FLATTENED CORNEA · SPHERICAL LENS`)
  - Beat 04b Spyhopping Star-Elevation Sightline (`ep25_plate_whale_spyhop_maui.png` + pixel-locked 2x-supersampled PIL
                golden optical sightline + brass elevation protractor arc + Pleiades reticle + `SPYHOPPING · SKY SIGHTLINE`)
  - Beat 05a/b Polynesian Star Corridors (`macro_stars_pleiades_hero.mp4` 1.0x unzoomed, all 7 stars cleanly in-frame + `POLYNESIAN STAR CORRIDORS`)
  - Beat 06 Natural Pathfindr Payoff (`cardstock-v2/cardstock_sky_zenith_lunar.mp4` Ahsoka 3/4 Relief pure stars-only over Maui 20.8° N
                + opaque dark-twilight top header plaque `PATHFINDR · MAP OF THE HEAVENS` / `MAUI WINTER SKY · 20.8° N` + 0.90s exhale!)
"""

import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

EP25_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/25-humpback-whales-hawaii-stars")
STUDIO_DIR = EP25_DIR.parent.parent
EDIT_DIR = EP25_DIR / "edit"
QA_DIR = EP25_DIR / "qa"
TIMELINE_PATH = EP25_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep25_overlays import build_all_ep25_overlays, load_serif, render_spyhop_sightline_overlay


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=0 if bold else 7)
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
    darken = float(spec.get("darken_factor", 1.0))
    if darken < 0.999:
        plate = ImageEnhance.Brightness(plate).enhance(darken)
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


def render_spyhop_sightline_segment(spec: dict, out_mp4: Path, W: int, H: int, FPS: int):
    """
    Render Beat 04b Spyhopping Celestial Sightline clip:
    Composites animated 2x-supersampled PIL golden optical sightline + brass elevation protractor arc
    + glowing Pleiades target reticle onto canonical 1080x1920 `ep25_plate_whale_spyhop_maui.png`
    BEFORE applying smooth Ken Burns push-in, guaranteeing 100% pixel-lock to the whale's eye & Pleiades!
    """
    base_plate = Image.open(STUDIO_DIR / spec["plate_src"]).convert("RGBA").resize((W, H), Image.Resampling.LANCZOS)
    dur = spec["duration_sec"]
    n_frames = max(1, int(round(dur * FPS)))

    z0 = spec.get("zoom_start", 1.0)
    z1 = spec.get("zoom_end", 1.06)
    px0 = spec.get("pan_x_start", 0.0)
    px1 = spec.get("pan_x_end", 0.0)
    py0 = spec.get("pan_y_start", 0.0)
    py1 = spec.get("pan_y_end", -0.012)

    eye_xy = tuple(spec.get("eye_xy_1080", [563, 1202]))
    pleiades_xy = tuple(spec.get("pleiades_xy_1080", [586, 504]))
    horizon_y = int(spec.get("horizon_y_1080", 1068))

    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "15", "-pix_fmt", "yuv420p",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    steady_overlay = None
    try:
        for k in range(n_frames):
            u = k / float(max(1, n_frames - 1))
            if u >= 0.64:
                if steady_overlay is None:
                    steady_overlay = render_spyhop_sightline_overlay(1.0, eye_xy, pleiades_xy, horizon_y)
                ov = steady_overlay
            else:
                ov = render_spyhop_sightline_overlay(u, eye_xy, pleiades_xy, horizon_y)

            comp = base_plate.copy()
            comp.alpha_composite(ov)
            comp_rgb = comp.convert("RGB")

            ue = 0.65 * u + 0.35 * smoothstep(u)
            z = z0 + (z1 - z0) * ue
            pan_x = px0 + (px1 - px0) * ue
            pan_y = py0 + (py1 - py0) * ue

            crop_w = W / z
            crop_h = H / z
            cx = W * (0.5 + pan_x)
            cy = H * (0.5 + pan_y)
            x0 = max(0.0, min(W - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(H - crop_h, cy - crop_h / 2.0))
            frame = comp_rgb.resize((W, H), Image.Resampling.LANCZOS, box=(x0, y0, x0 + crop_w, y0 + crop_h))
            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg sightline encode failed for {spec['id']} with code {ret}")
    except Exception:
        proc.kill()
        raise


def render_all_popins_mov(tl: dict, out_mov: Path, cards_info: dict):
    """
    Render lossless RGBA MOV (`png` codec, 24fps) covering:
      - 8 seamless 0.00s-handover top plaques (outgoing holds solid alpha=1.0 during overlap
        while incoming dissolves cleanly 0 -> 1 at 1.0x scale ON TOP — ZERO blank gap & ZERO 0.62x flash!)
      - Elastic tactile spring bounce for `popin_whale_eye` (`icon_popins`).
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]

    top_plaque_ids = {p["id"] for p in tl["overlays"]["hook_banners"]} | {p["id"] for p in tl["overlays"]["title_tags"]}
    icon_popin_ids = {p["id"] for p in tl["overlays"].get("icon_popins", [])}

    popins = (
        list(tl["overlays"]["hook_banners"])
        + list(tl["overlays"]["title_tags"])
        + list(tl["overlays"].get("icon_popins", []))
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

                if pid in top_plaque_ids:
                    # Seamless 0.00s solid-underneath crossfade pattern:
                    # Outgoing plaque holds solid alpha=1.0 during the overlap while incoming dissolves 0->1 at 1.0x ON TOP!
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        if pid == "hook_title":
                            s_val = 0.96 + 0.04 * spring_ease_out(u)
                            alpha = min(1.0, 0.96 + 0.04 * u)
                            dy = (1.0 - spring_ease_out(u)) * 4.0
                        else:
                            s_val = 1.0
                            alpha = smoothstep(u)
                            dy = 0.0
                        state_key = None
                    elif t <= t_out + d_out:
                        s_val = 1.0
                        alpha = 1.0
                        dy = 0.0
                        state_key = (pid, "steady")
                    else:
                        continue
                elif pid in icon_popin_ids:
                    # Elastic tactile spring bounce for Dual-Focus Cetacean Eye brass cross-section!
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        sp = spring_ease_out(u)
                        s_val = 0.58 + 0.42 * sp
                        alpha = min(1.0, u / 0.36)
                        dy = (1.0 - sp) * 38.0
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
                else:
                    continue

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
    """Pack all 25 static speech-synced caption PNGs into ONE cached lossless RGBA MOV."""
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


def synth_ep25_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 25 Pacific ocean-whale & celestial navigation Foley/SFX:
      - Soft Pacific ocean swell whooshes on beat transitions
      - Subtle deep oceanic humpback-inspired harmonic swells tucked gently under VO
      - Crisp brass optical / sextant clicks on whale-eye cutaway & spyhopping sightline lock
      - Crystalline Pleiades starlight chimes & 432 Hz / 528 Hz celestial singing bowls
      - Clean warm celestial bowl exhale on Beat 06 Maui payoff (50.90s -> 51.96s)!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20262525)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.14, pan=0.0, atk_ms=4.0):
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

    def add_star_chime(t_sec, pitch=1.0, gain=0.17, pan=0.0, dur=0.95):
        add_tone(
            t_sec, dur,
            freqs=[864 * pitch, 1296 * pitch, 2160 * pitch, 3456 * pitch],
            amps=[0.46, 0.28, 0.16, 0.08],
            decays=[dur * 0.48, dur * 0.34, dur * 0.20, dur * 0.10],
            gain=gain, pan=pan, atk_ms=2.0,
        )

    def add_whale_swell(t_sec, f_start=152.0, f_end=228.0, dur=2.2, gain=0.068, pan=0.0):
        """Warm distant atmospheric oceanic harmonic glide tucked softly under VO."""
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        u = np.linspace(0.0, 1.0, m)
        f_inst = f_start + (f_end - f_start) * (0.5 - 0.5 * np.cos(np.pi * u))
        phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
        env = np.sin(np.pi * u) ** 1.6
        sig = (0.62 * np.sin(phase) + 0.26 * np.sin(2.0 * phase) + 0.10 * np.sin(3.0 * phase)) * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_optic_tick(t_sec, pitch=1.0, gain=0.11, pan=0.0):
        add_tone(
            t_sec, 0.048,
            freqs=[2240 * pitch, 3960 * pitch, 6100 * pitch],
            amps=[0.48, 0.34, 0.18],
            decays=[0.011, 0.007, 0.004],
            gain=gain, pan=pan, atk_ms=0.6,
        )

    def add_celestial_bowl(t_sec, f0=432.0, dur=3.2, gain=0.10, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 1.50, f0 * 2.002, f0 * 3.004],
            amps=[0.46, 0.24, 0.20, 0.10],
            decays=[dur * 0.58, dur * 0.44, dur * 0.34, dur * 0.20],
            gain=gain, pan=pan, atk_ms=22.0,
        )

    def add_whoosh(t_sec, dur=0.30, gain=0.13, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 12 if crisp else 28
        k2 = 64 if crisp else 136
        low1 = np.convolve(white, np.ones(k1) / k1, mode="same")
        low2 = np.convolve(white, np.ones(k2) / k2, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0.0, 1.0, m)
        env = (np.sin(np.pi * t) ** 1.15) * np.exp(-1.55 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.17):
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
            buf[i0:i0 + m, 0] += pop * (gain * 0.50) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.50) * rg
        add_whoosh(t_sec, dur=0.16, gain=gain * 0.62, pan=pan, crisp=True)
        add_star_chime(t_sec + 0.012, pitch=pitch * 0.94, gain=gain * 0.74, pan=pan, dur=0.72)

    # Beat 01: Opening Hook Spyhopping Humpback off Maui (0.00s -> 6.875s)
    add_whoosh(0.01, dur=0.34, gain=0.14, pan=-0.06, crisp=False)
    add_star_chime(0.015, pitch=1.00, gain=0.18, pan=0.04, dur=1.15)
    add_whale_swell(0.25, f_start=146.0, f_end=210.0, dur=2.4, gain=0.064, pan=-0.06)
    add_whoosh(5.00, dur=0.26, gain=0.11, pan=0.06, crisp=False)

    # Beat 02a: Alaska -> Hawaiʻi Great-Circle GIS Track (6.875s -> 10.958s)
    add_whoosh(6.875, dur=0.30, gain=0.14, pan=-0.10, crisp=True)
    add_star_chime(6.95, pitch=1.06, gain=0.15, pan=-0.10, dur=0.75)
    add_optic_tick(8.65, pitch=1.04, gain=0.09, pan=0.08)

    # Beat 02b: Underwater Baleen Whale (10.958s -> 14.750s)
    add_whoosh(10.958, dur=0.32, gain=0.13, pan=0.0, crisp=False)
    add_whale_swell(11.15, f_start=188.0, f_end=134.0, dur=2.6, gain=0.062, pan=0.08)

    # Beat 02c: Travis Horton <1° Heading GIS Track (14.750s -> 20.500s)
    add_whoosh(14.75, dur=0.28, gain=0.14, pan=0.08, crisp=True)
    add_star_chime(14.84, pitch=1.14, gain=0.15, pan=0.08, dur=0.80)
    for k, tk in enumerate([16.50, 17.90, 19.30]):
        add_optic_tick(tk, pitch=0.98 + 0.06 * k, gain=0.085, pan=-0.08 + 0.08 * k)

    # Beat 03a/b: Underwater Starlight Refraction Across Shifting Currents (20.500s -> 28.375s)
    add_whoosh(20.50, dur=0.32, gain=0.13, pan=-0.08, crisp=False)
    add_celestial_bowl(20.65, f0=384.0, dur=3.2, gain=0.085, pan=-0.08)
    add_whoosh(24.50, dur=0.28, gain=0.12, pan=0.06, crisp=False)
    add_whale_swell(24.75, f_start=140.0, f_end=196.0, dur=2.5, gain=0.060, pan=0.0)

    # Beat 04a: Dual-Focus Cetacean Eye Optics Elastic Pop-In (28.375s -> 36.250s)
    add_whoosh(28.375, dur=0.26, gain=0.13, pan=0.0, crisp=True)
    add_card_pop(28.58, pitch=1.08, pan=0.0, gain=0.19)
    add_optic_tick(30.35, pitch=1.12, gain=0.095, pan=-0.10)
    add_optic_tick(31.85, pitch=1.22, gain=0.095, pan=0.10)
    add_star_chime(33.40, pitch=1.18, gain=0.13, pan=0.0, dur=0.85)

    # Beat 04b: Spyhopping Celestial Sightline Lock (36.250s -> 39.625s)
    add_whoosh(36.25, dur=0.28, gain=0.14, pan=0.0, crisp=True)
    add_optic_tick(36.52, pitch=1.05, gain=0.10, pan=0.0)
    add_optic_tick(37.12, pitch=1.18, gain=0.10, pan=0.06)
    add_star_chime(37.65, pitch=1.28, gain=0.17, pan=0.08, dur=1.05)  # Pleiades reticle lock!

    # Beat 05a/b: Polynesian Star Corridors — 3D Macro Pleiades (39.625s -> 46.875s)
    add_whoosh(39.625, dur=0.30, gain=0.13, pan=-0.06, crisp=False)
    add_celestial_bowl(39.72, f0=432.0, dur=3.6, gain=0.092, pan=-0.10)
    add_star_chime(41.20, pitch=1.15, gain=0.14, pan=0.10, dur=0.90)
    add_celestial_bowl(43.45, f0=528.0, dur=3.2, gain=0.085, pan=0.10)

    # Beat 06: Natural Pathfindr Payoff — Ahsoka Maui 20.8° N + 0.90s Exhale (46.625s -> 51.958s)
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_celestial_bowl(xf_t, f0=432.0, dur=5.2, gain=0.11, pan=0.0)
    add_celestial_bowl(xf_t + 0.18, f0=648.0, dur=4.2, gain=0.070, pan=0.14)
    add_star_chime(xf_t + 0.12, pitch=1.20, gain=0.15, pan=-0.06, dur=1.20)
    add_whale_swell(47.45, f_start=164.0, f_end=216.0, dur=2.4, gain=0.052, pan=0.0)

    # Warm natural celestial bowl exhale (50.85s -> 51.96s)
    add_celestial_bowl(50.85, f0=528.0, dur=1.08, gain=0.095, pan=0.0)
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

    print("1/5 Building Episode 25 overlays (Hook Plaque, 7 Pacific Plaques, Whale Eye Cutaway Pop-In, Finale Header, 25 Captions)...")
    cards_info = build_all_ep25_overlays(tl)
    popin_mov = EDIT_DIR / "_ep25_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    caps_mov = EDIT_DIR / "_ep25_captions_anim.mov"
    render_all_captions_mov(tl, caps_mov)
    print(f"    Packed {len(tl['overlays']['captions'])} captions into single lossless RGBA stream ({caps_mov.name})")

    print("2/5 Synthesizing Episode 25 Pacific ocean-whale & celestial navigation Foley/SFX...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep25_foley(tl, foley_wav)

    video_base = EDIT_DIR / "_ep25_video_base.mp4"
    reuse_base = ("--reuse-base" in sys.argv) and video_base.exists()
    if reuse_base:
        print(f"3/5 Reusing freshly rendered base video ({video_base.name})...")
    else:
        print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
        seg_paths = []
        for s in tl["clips"]:
            seg = EDIT_DIR / f"_ep25_seg_{s['id']}.mp4"
            kind = s["kind"]

            if kind == "ken_burns_plate":
                render_ken_burns_segment(s, seg, W, H, FPS)
            elif kind == "spyhop_sightline_plate":
                render_spyhop_sightline_segment(s, seg, W, H, FPS)
            else:
                src_path = STUDIO_DIR / s["src"]
                assert src_path.exists(), f"Missing clip: {src_path}"
                rev_part = "reverse," if s.get("reverse") else ""
                flip_part = "hflip," if s.get("hflip") else ""
                vf = (
                    f"{rev_part}"
                    f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                    f"{flip_part}"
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
            f"tpad=stop_mode=clone:stop_duration=0.45,settb=AVTB,setpts=PTS-STARTPTS[v_fin]"
        )
        c_filters.append(
            f"[v_pre][v_fin]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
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

    print("4/5 Compositing seamless 0.00s top plaques, finale plaque ON TOP, EB Garamond captions & mastering -14.0 LUFS...")
    fw = tl["overlays"]["finale_watermark"]
    fw_png = STUDIO_DIR / fw["png"]
    assert fw_png.exists(), f"Missing finale header plaque: {fw_png}"

    # Composite popin_mov FIRST, then finale_watermark ON TOP so the 46.625s handover has 0.00s gap & 100% solid alpha!
    ov_inputs = [
        "-i", str(video_base),
        "-itsoffset", f"{pop_start:.4f}", "-i", str(popin_mov),
        "-loop", "1", "-framerate", str(FPS), "-t", f"{TOTAL_DUR:.3f}", "-i", str(fw_png),
        "-i", str(caps_mov),
    ]
    f_chains = [
        f"[0:v][1:v]overlay=0:0:eof_action=pass:enable='between(t,{pop_start:.3f},{pop_end:.3f})'[v_pop]",
        f"[2:v]format=rgba,fade=t=in:st={fw['fade_in_start_sec']:.3f}:d={fw['fade_in_dur_sec']:.2f}:alpha=1[pframe]",
        f"[v_pop][pframe]overlay=0:0:eof_action=pass:enable='between(t,{fw['enable_start_sec']:.3f},{fw['enable_end_sec']:.3f})'[v_nl]",
        f"[v_nl][3:v]overlay=0:0:eof_action=pass[v_final]",
    ]

    video_titled = EDIT_DIR / "_ep25_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep25_audio_mix_raw.wav"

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

    print("5/5 Extracting clean caption-free hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Clean caption-free Hero Poster: `_ep25_video_base.mp4` @ t=1.65s + `hook_title.png` ONLY!
    poster_raw = EDIT_DIR / "_ep25_poster_base.png"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.65", "-i", str(video_base), "-vframes", "1", str(poster_raw)])
    hook_png = STUDIO_DIR / tl["overlays"]["hook_banners"][0]["resting_overlay_png"]
    p_base = Image.open(poster_raw).convert("RGBA")
    p_hook = Image.open(hook_png).convert("RGBA")
    p_base.alpha_composite(p_hook)
    p_base.convert("RGB").save(poster_png)

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    f_ts = load_serif(22, weight=750, italic=False)
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep25_qa_f{k}.png"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([10, 10, 108, 44], radius=8, fill=(10, 18, 32, 232), outline=(214, 176, 94, 230), width=1)
        d.text((22, 13), f"{ts:04.1f}s", font=f_ts, fill=(252, 224, 138, 255))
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
        "typography": "2x-Supersampled Variable EB Garamond (400..800, Regular + Italic) — ZERO Avenir Next / DejaVu Sans",
        "top_plaque_safe_y": "116..248 (strictly inside 115..249, 0.00s flush solid-underneath crossfades)",
        "caption_safe_y": "1482..1608 (strictly inside 1480..1610)",
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
