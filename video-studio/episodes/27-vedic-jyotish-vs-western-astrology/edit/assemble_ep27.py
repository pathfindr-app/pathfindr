#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 27 v2
("Why Your Indian (Vedic) Zodiac Sign Is Different From Your Western Sign")
Low-CPU (`nice -n 15`, `ffmpeg -threads 2`) Gold-Standard Modular Assembler
(`1080x1920`, `24fps`, `48kHz stereo`, `58.54s`, `-14.0 ± 0.3 LUFS`, `TP <= -1.2 dBTP`):
  - Beat 01  (0.00–6.18s):   Hero Omni 1.2 Flash Jantar Mantar + Elastic Leo (0.42s + growl SFX) & Cancer (2.24s + water chime SFX) Gold Medallions
  - Beat 02a (6.18–11.92s):  ASA_SMITH_1850 Archival Cardstock isolating Leo (`cardstock_archival_3d_leo_cancer.mp4`) — Myth Bust: Planets vs. Stars?
  - Beat 02b (11.92–18.54s): Strict 1.0x Uncropped DUNE_TAROT 360° Zenith (`cardstock_dune_tarot_zenith.mp4`) — Same Sun, Moon & Planets, Different Backdrop
  - Beat 03a (18.54–23.45s): Sunlit Jantar Mantar Plate Ken Burns (`ep27_plate_jantar_mantar_stars.png`) — Jyotish, Science of Light
  - Beat 03b (23.45–26.85s): 22k Gold-Foil Leo Magic Square Macro Glide (`cycles_tarot_back_magic_square_glide.mp4`) + Staggered Mesha/Karka/Simha Cascade
  - Beat 04a (26.85–29.70s): Blender GP Part 1 (Strict 1.0x Uncropped) + Pixel-Locked Inner Sidereal Hairline Callout
  - Beat 04b (29.70–34.05s): Blender GP Part 2 (Strict 1.0x Uncropped) + Pixel-Locked Outer Tropical & Inner Sidereal Callouts
  - Beat 05a (34.05–36.26s): ASA_SMITH_1850 Archival Cardstock Tilt + Axial Precession Badge
  - Beat 05b (36.26–42.55s): Blender GP Part 3 (Strict 1.0x Uncropped) + Pixel-Locked Coral 24° Ayanamsa & Dual Ring Callouts
  - Beat 06a (42.55–47.48s): Blender GP Part 4 (Strict 1.0x Uncropped) + Pixel-Locked 27 Nakshatras Spoke Fan Callout
  - Beat 06b (47.48–50.60s): Strict 1.0x Uncropped DUNE_TAROT Zenith + Elastic Nakshatra Moon Medallion (`popin_vedic_nakshatra_moon.png`) + Rohini/Chitra Badge
  - Beat 07a (50.30–54.40s): Strict 1.0x Uncropped Gilded Obsidian 360° Zenith + Live 24° Brass Compass Sweep (`heavens_b5_ep27_gilded_sidereal_24deg.mp4`)
  - Beat 07b (54.40–58.54s): 22k Gold-Foil Leo Magic Square Macro Glide CTA Payoff (`pathfindr.world`) + 0.90s Warm Exhale!
"""

import json
import math
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
FFMPEG_LOW_CPU = ["nice", "-n", "15", FFMPEG, "-threads", "2"]

EP27_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/27-vedic-jyotish-vs-western-astrology")
STUDIO_DIR = EP27_DIR.parent.parent
EDIT_DIR = EP27_DIR / "edit"
QA_DIR = EP27_DIR / "qa"
TIMELINE_PATH = EDIT_DIR / "timeline.json"
ROOT_TIMELINE_PATH = EP27_DIR / "timeline.json"

sys.path.insert(0, str(EDIT_DIR))
from build_ep27_overlays import build_all_ep27_overlays, load_serif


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
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "15", "-pix_fmt", "yuv420p",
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
    Render single lossless RGBA MOV (`png` codec, 24fps) covering:
      - 6 seamless 0.00s solid-underneath handover top plaques (outgoing holds alpha=1.0 through overlap!)
      - 5 pixel-locked 2x PIL GP hairline callouts
      - 11 museum archival badges (including staggered 3-tier Mesha / Karka / Simha cascade & pathfindr.world CTA)
      - 3 elastic RGBA medallion pop-ins (Leo Lion, Cancer Crab, Vedic Nakshatra Crescent Moon)
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    TOTAL_DUR = fmt["total_duration_sec"]

    top_plaque_ids = {p["id"] for p in tl["overlays"]["top_plaques"]}
    gp_callout_ids = {p["id"] for p in tl["overlays"].get("gp_callouts", [])}
    icon_popin_ids = {p["id"] for p in tl["overlays"].get("icon_popins", [])}

    popins = (
        list(tl["overlays"]["top_plaques"])
        + list(tl["overlays"].get("gp_callouts", []))
        + list(tl["overlays"].get("badges", []))
        + list(tl["overlays"].get("icon_popins", []))
    )

    win_start = max(0.0, min(p["enter_sec"] for p in popins))
    win_end = min(TOTAL_DUR + 0.08, max(p["exit_sec"] + p["exit_dur_sec"] for p in popins) + 0.08)
    f_start = max(0, int(math.floor(win_start * FPS)))
    f_end = int(math.ceil(win_end * FPS))
    win_start = f_start / float(FPS)
    win_end = f_end / float(FPS)
    n_frames = f_end - f_start

    cmd = [
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "png", "-threads", "2", "-pix_fmt", "rgba",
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
                elif pid in gp_callout_ids:
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        s_val = 1.0
                        alpha = smoothstep(u)
                        dy = (1.0 - smoothstep(u)) * 4.0
                        state_key = None
                    elif t <= t_out:
                        s_val = 1.0
                        alpha = 1.0
                        dy = 0.0
                        state_key = (pid, "steady")
                    else:
                        u = (t - t_out) / max(1e-4, d_out)
                        s_val = 1.0
                        alpha = max(0.0, 1.0 - smoothstep(u))
                        dy = 0.0
                        state_key = None
                elif pid in icon_popin_ids:
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        sp = spring_ease_out(u)
                        s_val = 0.54 + 0.46 * sp
                        alpha = min(1.0, u / 0.34)
                        dy = (1.0 - sp) * 44.0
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
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        sp = spring_ease_out(u)
                        s_val = 0.80 + 0.20 * sp
                        alpha = min(1.0, u / 0.40)
                        dy = (1.0 - sp) * 16.0
                        state_key = None
                    elif t <= t_out:
                        s_val = 1.0
                        alpha = 1.0
                        dy = 0.0
                        state_key = (pid, "steady")
                    else:
                        u = (t - t_out) / max(1e-4, d_out)
                        ease_out = smoothstep(u)
                        s_val = 1.0 - 0.06 * ease_out
                        alpha = max(0.0, 1.0 - ease_out)
                        dy = -8.0 * ease_out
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
    """Pack all speech-synced 2x-supersampled caption PNGs into ONE cached lossless RGBA MOV."""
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
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgba",
        "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "png", "-threads", "2", "-pix_fmt", "rgba",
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


def synth_ep27_foley(tl: dict, out_wav: Path):
    """Synthesize Episode 27 v2 Vedic Observatory & Sidereal Compass Studio Foley/SFX."""
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20262728)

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

    def add_star_chime(t_sec, pitch=1.0, gain=0.16, pan=0.0, dur=0.90):
        add_tone(
            t_sec, dur,
            freqs=[880 * pitch, 1762 * pitch, 2644 * pitch, 4400 * pitch],
            amps=[0.48, 0.32, 0.16, 0.08],
            decays=[dur * 0.50, dur * 0.32, dur * 0.18, dur * 0.09],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_brass_tick(t_sec, pitch=1.0, gain=0.16, pan=0.0):
        add_tone(
            t_sec, 0.42,
            freqs=[1680 * pitch, 2940 * pitch, 4620 * pitch],
            amps=[0.48, 0.34, 0.18],
            decays=[0.18, 0.12, 0.07],
            gain=gain, pan=pan, atk_ms=1.0,
        )

    def add_sanctuary_bowl(t_sec, f0=216.0, dur=3.2, gain=0.13, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 1.498, f0 * 2.003, f0 * 3.005],
            amps=[0.52, 0.24, 0.20, 0.09],
            decays=[dur * 0.62, dur * 0.45, dur * 0.34, dur * 0.20],
            gain=gain, pan=pan, atk_ms=22.0,
        )

    def add_whoosh(t_sec, dur=0.28, gain=0.13, pan=0.0, crisp=True):
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        white = rng.standard_normal(m)
        k1 = 10 if crisp else 22
        k2 = 58 if crisp else 110
        low1 = np.convolve(white, np.ones(k1) / k1, mode="same")
        low2 = np.convolve(white, np.ones(k2) / k2, mode="same")
        band = low1 - low2
        band /= (np.max(np.abs(band)) + 1e-6)
        t = np.linspace(0, 1, m)
        env = (np.sin(np.pi * t) ** 1.15) * np.exp(-1.7 * t)
        sig = band * env * gain
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.18):
        i0 = int(t_sec * SR)
        m = min(int(0.11 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (185.0 * pitch) + (280.0 * pitch) * np.exp(-t / 0.020)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.55) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.55) * rg
        add_whoosh(t_sec, dur=0.15, gain=gain * 0.58, pan=pan, crisp=True)
        add_star_chime(t_sec + 0.015, pitch=pitch * 0.95, gain=gain * 0.68, pan=pan, dur=0.75)

    # Beat 01: Opening Hook (custom Leo growl & Cancer chime handle 0.42s & 2.24s; add light tactile whooshes)
    add_sanctuary_bowl(0.02, f0=196.0, dur=2.4, gain=0.11, pan=0.0)
    add_whoosh(0.40, dur=0.14, gain=0.09, pan=-0.06, crisp=True)
    add_whoosh(2.22, dur=0.14, gain=0.09, pan=0.06, crisp=True)
    add_card_pop(4.68, pitch=1.02, pan=0.0, gain=0.15)

    # Beat 02a/b: Myth Bust -> Same Sun, Moon & Planets -> Different Reference Backdrop
    add_whoosh(6.18, dur=0.28, gain=0.13, pan=-0.04, crisp=False)
    add_star_chime(7.10, pitch=1.04, gain=0.13, pan=0.05, dur=0.80)
    add_whoosh(11.92, dur=0.30, gain=0.14, pan=0.04, crisp=True)
    add_sanctuary_bowl(12.35, f0=220.0, dur=2.6, gain=0.10, pan=0.0)
    add_star_chime(15.72, pitch=1.12, gain=0.15, pan=-0.06, dur=0.85)

    # Beat 03a/b: Jyotish + 22k Gold-Foil Mesha -> Karka -> Simha cascade
    add_whoosh(18.54, dur=0.28, gain=0.12, pan=-0.04, crisp=False)
    add_sanctuary_bowl(19.60, f0=261.6, dur=2.4, gain=0.09, pan=0.0)
    add_whoosh(23.45, dur=0.24, gain=0.12, pan=0.0, crisp=True)
    add_card_pop(23.58, pitch=0.92, pan=-0.14, gain=0.17)
    add_card_pop(24.72, pitch=1.06, pan=0.00, gain=0.17)
    add_card_pop(25.80, pitch=1.20, pan=0.14, gain=0.18)

    # Beat 04a/b: Blender GP Sidereal vs Tropical Wheel
    add_whoosh(26.85, dur=0.28, gain=0.14, pan=0.0, crisp=True)
    add_sanctuary_bowl(26.95, f0=220.0, dur=2.6, gain=0.10, pan=0.0)
    add_brass_tick(27.10, pitch=1.10, gain=0.16, pan=0.12)
    add_brass_tick(30.15, pitch=0.95, gain=0.16, pan=-0.12)

    # Beat 05a/b: Axial Precession + 24° Ayanamsa Coral Arc
    add_whoosh(34.05, dur=0.26, gain=0.12, pan=-0.06, crisp=False)
    add_sanctuary_bowl(34.25, f0=185.0, dur=2.2, gain=0.10, pan=0.0)
    add_whoosh(36.26, dur=0.30, gain=0.14, pan=0.06, crisp=True)
    add_star_chime(37.35, pitch=1.18, gain=0.17, pan=0.08, dur=1.00)
    add_brass_tick(40.68, pitch=1.04, gain=0.16, pan=0.0)

    # Beat 06a/b: 27 Nakshatras Spokes + Elastic Moon Medallion + Rohini & Chitra
    add_whoosh(42.55, dur=0.28, gain=0.13, pan=0.0, crisp=True)
    add_star_chime(44.80, pitch=1.02, gain=0.15, pan=-0.10, dur=0.90)
    add_star_chime(44.98, pitch=1.26, gain=0.13, pan=0.10, dur=0.85)
    add_card_pop(47.56, pitch=1.10, pan=0.0, gain=0.19)
    add_sanctuary_bowl(47.62, f0=293.7, dur=2.4, gain=0.10, pan=0.0)
    add_star_chime(48.20, pitch=1.22, gain=0.15, pan=0.12, dur=0.90)

    # Beat 07a/b: Gilded Obsidian 360° Zenith -> 22k Gold-Foil Leo Magic Square CTA + 0.90s Exhale
    xf1 = tl["finale_transition"]["xfade_offset_sec"]
    add_sanctuary_bowl(xf1, f0=216.0, dur=3.8, gain=0.12, pan=0.0)
    add_star_chime(xf1 + 0.14, pitch=1.12, gain=0.14, pan=-0.12, dur=1.05)

    if "finale_part2" in tl:
        xf2 = tl["finale_part2"]["xfade_offset_sec"]
        add_whoosh(xf2, dur=0.26, gain=0.11, pan=0.0, crisp=False)
        add_sanctuary_bowl(xf2 + 0.08, f0=324.0, dur=3.6, gain=0.095, pan=0.12)
        add_star_chime(xf2 + 0.18, pitch=1.18, gain=0.14, pan=0.0, dur=1.00)

    add_sanctuary_bowl(TOTAL_DUR - 1.05, f0=432.0, dur=1.00, gain=0.09, pan=0.0)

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

    shutil.copyfile(TIMELINE_PATH, ROOT_TIMELINE_PATH)
    tl = json.loads(TIMELINE_PATH.read_text())
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]

    resume_cached = "--resume-cached" in sys.argv
    popin_mov = EDIT_DIR / "_ep27_popins_anim.mov"
    caps_mov = EDIT_DIR / "_ep27_captions_anim.mov"
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]

    if resume_cached and popin_mov.exists() and caps_mov.exists() and foley_wav.exists():
        print("1-2/5 Reusing cached v2 overlays, pop-ins MOV, captions MOV & Foley WAV (--resume-cached)...")
        popins_all = (
            list(tl["overlays"]["top_plaques"])
            + list(tl["overlays"].get("gp_callouts", []))
            + list(tl["overlays"].get("badges", []))
            + list(tl["overlays"].get("icon_popins", []))
        )
        pop_start = max(0, int(math.floor(max(0.0, min(p["enter_sec"] for p in popins_all)) * FPS))) / float(FPS)
        pop_end = int(math.ceil(min(TOTAL_DUR + 0.08, max(p["exit_sec"] + p["exit_dur_sec"] for p in popins_all) + 0.08) * FPS)) / float(FPS)
    else:
        print(
            f"1/5 Building Episode 27 {tl['version']} 100% EB Garamond overlays "
            f"({len(tl['overlays']['top_plaques'])} Seamless Top Plaques, "
            f"{len(tl['overlays']['gp_callouts'])} GP Callouts, "
            f"{len(tl['overlays']['badges'])} Badges, "
            f"{len(tl['overlays']['icon_popins'])} Medallion Pop-Ins, Finale Plaque, "
            f"{len(tl['overlays']['captions'])} 2x Captions)..."
        )
        cards_info = build_all_ep27_overlays(tl)
        pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
        print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
        render_all_captions_mov(tl, caps_mov)
        print(f"    Packed {len(tl['overlays']['captions'])} 2x-supersampled captions into lossless RGBA stream ({caps_mov.name})")

        print("2/5 Synthesizing Episode 27 v2 Vedic observatory & sidereal compass Foley/SFX...")
        synth_ep27_foley(tl, foley_wav)

    reuse_base = "--reuse-video-base" in sys.argv
    video_base = EDIT_DIR / "_ep27_video_base.mp4"
    omni_foley_inputs = []

    if reuse_base and video_base.exists():
        print("3/5 Reusing cached conformed _ep27_video_base.mp4 & Omni foley stems (--reuse-video-base)...")
        for s in tl["clips"]:
            if s.get("keep_foley"):
                foley_clip = EDIT_DIR / f"_ep27_omni_foley_{s['id']}.wav"
                assert foley_clip.exists(), f"Missing cached foley stem: {foley_clip}"
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.20)))
    else:
        print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips + strict 1.0x Gilded Obsidian & 22k Gold-Foil finale...")
        seg_paths = []
        for s in tl["clips"]:
            seg = EDIT_DIR / f"_ep27_seg_{s['id']}.mp4"
            kind = s["kind"]

            skip_seg = False
            if resume_cached and seg.exists():
                chk = subprocess.run(
                    ["nice", "-n", "15", FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(seg)],
                    capture_output=True, text=True,
                )
                if chk.returncode == 0 and chk.stdout.strip():
                    seg_dur = float(chk.stdout.strip())
                    if abs(seg_dur - s["duration_sec"]) < 0.06:
                        print(f"    Reusing valid cached segment {seg.name} ({seg_dur:.3f}s)")
                        skip_seg = True

            if not skip_seg:
                if kind == "ken_burns_plate":
                    render_ken_burns_segment(s, seg, W, H, FPS)
                elif kind == "video_zoom":
                    src_path = STUDIO_DIR / s["src"]
                    assert src_path.exists(), f"Missing clip: {src_path}"
                    cz = s.get("crop_zoom", 1.16)
                    cx_frac = s.get("crop_center_x_frac", 0.50)
                    cy_frac = s.get("crop_center_y_frac", 0.50)
                    cw = int(round(W / cz)) // 2 * 2
                    ch = int(round(H / cz)) // 2 * 2
                    cx0 = max(0, min(W - cw, int(round(W * cx_frac - cw / 2.0))))
                    cy0 = max(0, min(H - ch, int(round(H * cy_frac - ch / 2.0))))
                    vf = (
                        f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                        f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                        f"crop={cw}:{ch}:{cx0}:{cy0},scale={W}:{H}:flags=lanczos,setsar=1,"
                        f"tpad=stop_mode=clone:stop_duration=0.45"
                    )
                    run([
                        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
                        "-ss", f"{s['src_start_sec']:.3f}",
                        "-i", str(src_path),
                        "-t", f"{s['duration_sec']:.4f}",
                        "-vf", vf,
                        "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                        str(seg),
                    ])
                else:
                    src_path = STUDIO_DIR / s["src"]
                    assert src_path.exists(), f"Missing clip: {src_path}"
                    stop_pad = float(s.get("stop_pad_sec", 0.35))
                    if s.get("blend_slowmo"):
                        fps_stage = f"minterpolate=fps={FPS}:mi_mode=blend"
                    else:
                        fps_stage = f"fps={FPS}"
                    vf = (
                        f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},{fps_stage},"
                        f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,"
                        f"tpad=stop_mode=clone:stop_duration={stop_pad:.2f}"
                    )
                    run([
                        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
                        "-ss", f"{s['src_start_sec']:.3f}",
                        "-i", str(src_path),
                        "-t", f"{s['duration_sec']:.4f}",
                        "-vf", vf,
                        "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
                        str(seg),
                    ])

            seg_paths.append(seg)

            if s.get("keep_foley"):
                src_path = STUDIO_DIR / s["src"]
                foley_clip = EDIT_DIR / f"_ep27_omni_foley_{s['id']}.wav"
                if not (resume_cached and foley_clip.exists() and skip_seg):
                    atempo = max(0.5, min(2.0, s["speed"]))
                    fade_out_st = max(0.05, s["duration_sec"] - 0.24)
                    run([
                        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
                        "-ss", f"{s['src_start_sec']:.3f}",
                        "-i", str(src_path),
                        "-t", f"{s['duration_sec']:.4f}",
                        "-vn", "-af",
                        f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.18,afade=t=out:st={fade_out_st:.3f}:d=0.24",
                        "-ac", "2", "-ar", str(SR),
                        str(foley_clip),
                    ])
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.20)))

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

        fin1_idx = len(seg_paths)
        if fin.get("src_start_sec", 0.0) > 0:
            c_inputs += ["-ss", f"{fin['src_start_sec']:.3f}"]
        c_inputs += ["-i", str(fin_src)]

        c_filters.append(
            f"{''.join(c_labels)}concat=n={len(seg_paths)}:v=1:a=0,fps={FPS},settb=AVTB,setpts=PTS-STARTPTS[v_pre]"
        )
        # STRICT 1.0x uncropped Heavens finale (1080x1920 -> 1080x1920, zero crop_zoom!)
        c_filters.append(
            f"[{fin1_idx}:v]setpts=(PTS-STARTPTS)/{fin['speed']:.4f},fps={FPS},"
            f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p,"
            f"tpad=stop_mode=clone:stop_duration=0.60,settb=AVTB,setpts=PTS-STARTPTS[v_fin1]"
        )

        if "finale_part2" in tl:
            fin2 = tl["finale_part2"]
            fin2_src = STUDIO_DIR / fin2["src"]
            assert fin2_src.exists(), f"Missing finale part 2 clip: {fin2_src}"
            fin2_idx = fin1_idx + 1
            if fin2.get("src_start_sec", 0.0) > 0:
                c_inputs += ["-ss", f"{fin2['src_start_sec']:.3f}"]
            c_inputs += ["-i", str(fin2_src)]
            fps2 = f"minterpolate=fps={FPS}:mi_mode=blend" if fin2.get("blend_slowmo") else f"fps={FPS}"
            c_filters.append(
                f"[{fin2_idx}:v]setpts=(PTS-STARTPTS)/{fin2['speed']:.4f},{fps2},"
                f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,format=yuv420p,"
                f"tpad=stop_mode=clone:stop_duration=0.70,settb=AVTB,setpts=PTS-STARTPTS[v_fin2]"
            )
            c_filters.append(
                f"[v_pre][v_fin1]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
                f"offset={fin['xfade_offset_sec']:.4f},settb=AVTB,setpts=PTS-STARTPTS[v_mid]"
            )
            c_filters.append(
                f"[v_mid][v_fin2]xfade=transition={fin2['xfade_type']}:duration={fin2['xfade_duration_sec']:.4f}:"
                f"offset={fin2['xfade_offset_sec']:.4f},trim=0:{TOTAL_DUR:.4f},setpts=PTS-STARTPTS[vout]"
            )
        else:
            c_filters.append(
                f"[v_pre][v_fin1]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
                f"offset={fin['xfade_offset_sec']:.4f},trim=0:{TOTAL_DUR:.4f},setpts=PTS-STARTPTS[vout]"
            )

        run([
            *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
            *c_inputs,
            "-filter_complex", ";".join(c_filters),
            "-map", "[vout]", "-r", str(FPS),
            "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(video_base),
        ])

    print("4/5 Compositing seamless top plaques, GP hairline callouts, Leo/Cancer/Moon pop-ins, finale plaque, 2x captions & mastering -14.0 LUFS...")
    fw = tl["overlays"]["finale_watermark"]
    fw_png = STUDIO_DIR / fw["png"]
    assert fw_png.exists(), f"Missing finale header plaque: {fw_png}"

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

    video_titled = EDIT_DIR / "_ep27_video_titled.mp4"
    run([
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", "[v_final]",
        "-t", f"{TOTAL_DUR:.4f}",
        "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_cfg = tl["audio"]["voiceover"]
    sc_cfg = tl["audio"]["score"]
    vo_path = STUDIO_DIR / vo_cfg["src"]
    score_path = STUDIO_DIR / sc_cfg["src"]
    mix_raw = EDIT_DIR / "_ep27_audio_mix_raw.wav"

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
    next_idx = 3

    for j, (delay_s, fpath, fvol) in enumerate(omni_foley_inputs):
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(
            f"[{next_idx}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.4f},atrim=0:{TOTAL_DUR:.4f},volume={fvol:.2f}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")
        next_idx += 1

    for k, sfx in enumerate(tl["audio"].get("sfx_clips", [])):
        sp = STUDIO_DIR / sfx["src"]
        assert sp.exists(), f"Missing SFX clip: {sp}"
        a_inputs += ["-i", str(sp)]
        delay_ms = int(round(sfx["start_sec"] * 1000))
        lbl = f"xsfx{k}"
        fi = float(sfx.get("fade_in_sec", 0.01))
        a_chains.append(
            f"[{next_idx}:a]aresample={SR},aformat=channel_layouts=stereo,"
            f"afade=t=in:st=0:d={fi:.3f},"
            f"adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.4f},atrim=0:{TOTAL_DUR:.4f},"
            f"volume={float(sfx['volume']):.3f}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")
        next_idx += 1

    a_chains.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
        f"alimiter=limit=-1.5dB:level=false[amix]"
    )
    run([
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.4f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Two-pass loudnorm verification & gain trim to hit -14.0 ± 0.3 LUFS, TP <= -1.2 dBTP
    proc = subprocess.run(
        [*FFMPEG_LOW_CPU, "-hide_banner", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    trim_db = fmt["target_lufs"] - float(stats["input_i"])

    final_mp4 = STUDIO_DIR / tl["outputs"]["master_mp4"]
    run([
        *FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(video_titled),
        "-i", str(mix_raw),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy",
        "-af", f"volume={trim_db:.2f}dB,alimiter=limit=-1.5dB:level=false",
        "-c:a", "aac", "-threads", "2", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
        "-t", f"{TOTAL_DUR:.4f}", "-movflags", "+faststart",
        str(final_mp4),
    ])

    proc2 = subprocess.run(
        [*FFMPEG_LOW_CPU, "-hide_banner", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc2.stderr)
    final_stats = json.loads(m2.group(0))

    dur_out = subprocess.check_output([
        "nice", "-n", "15", FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(final_mp4),
    ], text=True).strip()
    actual_dur = round(float(dur_out), 2)

    print("5/5 Generating clean caption-free Hero Poster + post-MP4 8-frame QA contact sheet...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    hero_raw = EDIT_DIR / "_ep27_poster_base.png"
    hero_clip = STUDIO_DIR / tl["clips"][0]["src"]
    run([*FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.20", "-i", str(hero_clip), "-vframes", "1", str(hero_raw)])
    base_im = Image.open(hero_raw).convert("RGBA")
    hook_plaque = Image.open(STUDIO_DIR / tl["overlays"]["top_plaques"][0]["resting_overlay_png"]).convert("RGBA")
    base_im.alpha_composite(hook_plaque)
    base_im.convert("RGB").save(poster_png)

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    f_ts = load_serif(22, weight=750, italic=False)
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep27_qa_f{k}.png"
        run([*FFMPEG_LOW_CPU, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([10, 10, 106, 44], radius=8, fill=(10, 18, 32, 232), outline=(214, 176, 94, 230), width=1)
        d.text((22, 13), f"{ts:04.1f}s", font=f_ts, fill=(252, 224, 138, 255))
        thumbs.append(im)

    sheet = Image.new("RGB", (360 * 4 + 20 * 5, 640 * 2 + 20 * 3), (12, 20, 34))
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
        "typography": "100% Unified EB Garamond Variable (400..800, Regular + Italic) — ZERO Avenir Next, ZERO DejaVu Sans, ZERO tofu",
        "safe_zones": {
            "top_plaques_y": "116..248 (strictly inside 115..249, 0.00s solid-underneath handovers)",
            "captions_y": "1482..1608 (strictly inside 1480..1610, 2x-supersampled)",
        },
        "v2_upgrades": [
            "New VO ep27_vo_v2.wav (57.64s -> 58.54s) explicitly debunking planets-vs-stars myth + warm pathfindr.world CTA",
            "0-4s elastic brass Leo & Cancer medallion pop-ins paired with sfx_leo_growl_soft.wav & sfx_cancer_chime_water.wav",
            "ZERO macro_stars_* generic bokeh filler & ZERO AHSOKA_HOLO — 100% real Pathfindr cardstock, 22k gold-foil Leo Magic Square, sunlit Jantar Mantar & 1.0x uncropped Blender GP + Heavens Zeniths",
            "All 5 verified pixel-locked Blender GP hairline callouts preserved at strict 1.0x uncropped",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2))
    print("\nEPISODE 27 v2 ASSEMBLED SUCCESSFULLY:")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
