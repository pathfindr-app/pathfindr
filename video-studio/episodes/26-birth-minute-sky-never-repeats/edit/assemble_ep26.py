#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 26 ("Why the Exact Sky the Minute You Were Born Will Never Repeat")
Batch 4 Grand Finale Modular Assembler (`1080x1920`, `24fps`, `48kHz stereo`, `-14.0 LUFS`):
  - Beat 01a/b Opening Viral Hook & Three Cosmic Clocks:
               Hero Archival Diorama Omni 1.2 Flash (`ep26_omni_birth_sky_window.mp4`) +
               Ken Burns upward into arched starry sky (`ep26_plate_birth_sky_window.png`) +
               Frame-1 `ONCE IN 25,772 YEARS` plaque + elastic `popin_three_cosmic_clocks.png`
               (`THREE INTERLOCKING COSMIC CLOCKS`) right on "how many cosmic clocks had to lock together"
  - Beat 02    24-Hour Spin & Horizon Tilt:
               Blender 5.3 Grease Pencil Nested 3-Ring Cosmic Clock (`ep26_gp_cosmic_clock_rings.mp4`, 1.0x uncropped) +
               `24-HOUR HORIZON SPIN` cyan hairline callout pointing cleanly onto inner glowing cyan ring
  - Beat 03a/b Moon 13°/Day & 5 Wandering Planets:
               3D Macro Star-Field DoF (`macro_stars_orion_sirius.mp4`) +
               Blender 5.3 GP Cosmic Clock Part 2 (1.0x uncropped) +
               `MOON (13°/DAY) · 5 PLANETS` golden hairline callout pointing cleanly onto middle planetary ring
  - Beat 04a/b 25,772-Year Axial Wobble:
               Blender 5.3 GP Cosmic Clock Part 3 (1.0x uncropped) +
               `25,772-YR PRECESSION CYCLE` golden hairline callout pointing cleanly onto outer golden brass ring +
               3D Macro Star-Field DoF (`macro_stars_solstice_arc.mp4`) under `25,772-YEAR AXIAL WOBBLE` plaque
  - Beat 05a/b Natural Pathfindr 3-Colorway Grand Finale:
               Warm archival watercolor breath (`ep26_plate_birth_sky_window.png`) -> smooth 0.30s xfade into
               real-time pure-stars `3/4 Relief` 3-Colorway Morph (`cardstock-v2/cardstock_3colorway_stars_morph.mp4`:
               Archival 1850 -> Gilded Obsidian -> Ahsoka Hologram) + opaque dark-twilight top header plaque
               (`PATHFINDR · MAP OF THE HEAVENS` / `YOUR EXACT SKY · ONCE IN HISTORY`) + 0.90s non-ad exhale!
"""

import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"

EP26_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/26-birth-minute-sky-never-repeats")
STUDIO_DIR = EP26_DIR.parent.parent
EDIT_DIR = EP26_DIR / "edit"
QA_DIR = EP26_DIR / "qa"
TIMELINE_PATH = EP26_DIR / "timeline.json"

sys.path.insert(0, str(EDIT_DIR))
from build_ep26_overlays import build_all_ep26_overlays, load_serif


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
    Render single lossless RGBA MOV (`png` codec, 24fps) covering all continuous top plaques,
    in-scene PIL hairline callouts, and elastic Three Cosmic Clocks RGBA pop-in with Lanczos spring motion.
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        list(tl["overlays"]["top_plaques"])
        + list(tl["overlays"].get("diagram_callouts", []))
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

                if t < t_in + d_in:
                    u = (t - t_in) / max(1e-4, d_in)
                    if pid == "hook_title":
                        # Frame-1 immediate hook legibility!
                        s_val = 0.94 + 0.06 * spring_ease_out(u)
                        alpha = min(1.0, 0.94 + 0.06 * u)
                        dy = (1.0 - spring_ease_out(u)) * 6.0
                    elif pid == "popin_cosmic_clocks":
                        # Elastic tactile bounce for Three Cosmic Clocks pop-in!
                        sp = spring_ease_out(u)
                        s_val = 0.56 + 0.44 * sp
                        alpha = min(1.0, u / 0.35)
                        dy = (1.0 - sp) * 44.0
                    elif pid.startswith("callout_"):
                        sp = spring_ease_out(u)
                        s_val = 0.86 + 0.14 * sp
                        alpha = min(1.0, u / 0.40)
                        dy = (1.0 - sp) * 14.0
                    else:
                        # Seamless top-plaque handoff (crisp crossfade, zero blank gap!)
                        sp = smoothstep(u)
                        s_val = 0.97 + 0.03 * sp
                        alpha = min(1.0, sp)
                        dy = (1.0 - sp) * 5.0
                    state_key = None
                elif t <= t_out:
                    s_val = 1.0
                    alpha = 1.0
                    dy = 0.0
                    state_key = (pid, "steady")
                else:
                    u = (t - t_out) / max(1e-4, d_out)
                    ease_out = smoothstep(u)
                    s_val = 1.0 - 0.04 * ease_out
                    alpha = max(0.0, 1.0 - ease_out)
                    dy = -6.0 * ease_out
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
    """Pack all 22 speech-synced caption PNGs into ONE cached lossless RGBA MOV."""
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


def synth_ep26_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 26 Celestial Clockwork & Birth-Minute Sky Studio Foley/SFX:
      - Beat 01a: Warm crystalline star shimmer + subtle brass armillary resonance (0.02s)
      - Beat 01b: Elastic astrolabe pop-in + 3 interlocking brass clockwork lock-clicks (8.05s..8.65s)
      - Beat 02:  Horizon spin silk whoosh (12.25s) + cyan harmonic shimmer on 24-HOUR HORIZON SPIN callout (12.65s)
      - Beat 03a: Starfield drift shimmer (20.00s) + crescent Moon bell harmonic (21.30s)
      - Beat 03b: 5 descending/ascending planetary orbit chimes (24.10s..26.50s) + callout lock (24.30s)
      - Beat 04a: Deep 25,772-year bronze precession bowl + vertical birth-beam ignition (29.95s)
      - Beat 04b: Solstice arc celestial breath whoosh (33.45s)
      - Beat 05a: Warm hearth/window glass chime (38.40s)
      - Beat 05b: Radiant 3-Colorway Morph harmonic chord at 43.15s + subtle colorway shift bells (45.6s, 47.8s) + soft exhale tail!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20262626)

    def add_tone(t_sec, dur, freqs, amps, decays, gain=0.13, pan=0.0, atk_ms=3.0):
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
            amps=[0.46, 0.30, 0.16, 0.08],
            decays=[dur * 0.50, dur * 0.32, dur * 0.18, dur * 0.09],
            gain=gain, pan=pan, atk_ms=2.0,
        )

    def add_brass_tick(t_sec, pitch=1.0, gain=0.14, pan=0.0):
        """Crisp miniature brass astrolabe gear-lock click."""
        add_tone(
            t_sec, 0.09,
            freqs=[1420 * pitch, 2890 * pitch, 4950 * pitch],
            amps=[0.45, 0.35, 0.20],
            decays=[0.018, 0.012, 0.008],
            gain=gain, pan=pan, atk_ms=0.6,
        )

    def add_singing_bowl(t_sec, f0=220.0, dur=3.2, gain=0.12, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 1.498, f0 * 2.002, f0 * 3.004],
            amps=[0.52, 0.24, 0.18, 0.08],
            decays=[dur * 0.62, dur * 0.45, dur * 0.32, dur * 0.18],
            gain=gain, pan=pan, atk_ms=24.0,
        )

    def add_whoosh(t_sec, dur=0.30, gain=0.13, pan=0.0, crisp=True):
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.19):
        i0 = int(t_sec * SR)
        m = min(int(0.11 * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / float(SR)
            f_inst = (195.0 * pitch) + (280.0 * pitch) * np.exp(-t / 0.020)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / float(SR)
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.55) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.55) * rg
        add_whoosh(t_sec, dur=0.16, gain=gain * 0.60, pan=pan, crisp=True)
        add_star_chime(t_sec + 0.015, pitch=pitch * 0.96, gain=gain * 0.72, pan=pan, dur=0.85)

    # Beat 01a: Sunlit Birth-Sky Window Opening
    add_singing_bowl(0.02, f0=220.0, dur=2.6, gain=0.11, pan=0.0)
    add_star_chime(0.04, pitch=1.06, gain=0.17, pan=0.05, dur=1.10)
    add_whoosh(0.01, dur=0.26, gain=0.12, pan=-0.05, crisp=True)

    # Beat 01b: Elastic Three Cosmic Clocks Pop-In + 3 interlocking brass astrolabe clicks!
    add_card_pop(8.05, pitch=1.02, pan=0.0, gain=0.20)
    add_brass_tick(8.22, pitch=0.92, gain=0.14, pan=-0.18)
    add_brass_tick(8.42, pitch=1.08, gain=0.15, pan=0.0)
    add_brass_tick(8.62, pitch=1.24, gain=0.16, pan=0.18)

    # Beat 02: 24-Hour Horizon Spin (GP Cosmic Clock Part 1)
    add_whoosh(12.25, dur=0.34, gain=0.14, pan=-0.08, crisp=True)
    add_singing_bowl(12.30, f0=261.63, dur=2.6, gain=0.095, pan=0.0)
    add_star_chime(12.65, pitch=1.16, gain=0.14, pan=0.12, dur=0.85)

    # Beat 03a: Moon 13°/Day Starfield Sweep
    add_whoosh(20.00, dur=0.32, gain=0.13, pan=0.0, crisp=True)
    add_star_chime(21.30, pitch=1.00, gain=0.15, pan=-0.14, dur=0.95)

    # Beat 03b: 5 Wandering Planets (GP Cosmic Clock Part 2)
    add_whoosh(24.00, dur=0.28, gain=0.12, pan=0.06, crisp=True)
    # 5 delicate planetary bell chimes (Mercury, Venus, Mars, Jupiter, Saturn)
    for idx, (pt, pp, pan_v) in enumerate([
        (24.30, 1.32, -0.24),
        (24.75, 1.18, -0.12),
        (25.18, 1.05, 0.0),
        (25.62, 0.94, 0.14),
        (26.10, 0.84, 0.26),
    ]):
        add_star_chime(pt, pitch=pp, gain=0.115, pan=pan_v, dur=0.68)

    # Beat 04a: 25,772-Year Axial Precession Ring Reveal
    add_whoosh(29.95, dur=0.34, gain=0.13, pan=0.0, crisp=False)
    add_singing_bowl(30.00, f0=196.0, dur=3.5, gain=0.12, pan=0.0)
    add_star_chime(30.15, pitch=0.90, gain=0.14, pan=0.18, dur=1.05)

    # Beat 04b: Full Circle of the Stars
    add_whoosh(33.45, dur=0.32, gain=0.12, pan=-0.06, crisp=True)
    add_star_chime(34.60, pitch=1.12, gain=0.12, pan=0.10, dur=0.95)

    # Beat 05a: Warm Archival Window Breath
    add_whoosh(38.40, dur=0.36, gain=0.11, pan=0.0, crisp=False)
    add_singing_bowl(38.48, f0=293.66, dur=3.0, gain=0.085, pan=0.0)

    # Beat 05b: Natural Pathfindr 3-Colorway Grand Finale + 0.90s Exhale
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_singing_bowl(xf_t, f0=220.0, dur=5.6, gain=0.115, pan=0.0)
    add_singing_bowl(xf_t + 0.18, f0=329.63, dur=4.4, gain=0.075, pan=0.15)
    add_star_chime(xf_t + 0.10, pitch=1.12, gain=0.13, pan=-0.14, dur=1.15)
    # Subtle crystalline shimmer on colorway morph beats (Gilded Obsidian ~45.6s, Ahsoka Hologram ~47.8s)
    add_star_chime(45.60, pitch=1.04, gain=0.11, pan=0.16, dur=0.95)
    add_star_chime(47.80, pitch=1.26, gain=0.12, pan=-0.14, dur=1.25)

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

    print("1/5 Building Episode 26 EB Garamond overlays (6 Continuous Top Plaques, 3 GP Hairline Callouts, Three Cosmic Clocks Pop-In, Finale Header, 22 Captions)...")
    cards_info = build_all_ep26_overlays(tl)
    popin_mov = EDIT_DIR / "_ep26_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    caps_mov = EDIT_DIR / "_ep26_captions_anim.mov"
    render_all_captions_mov(tl, caps_mov)
    print(f"    Packed {len(tl['overlays']['captions'])} captions into lossless RGBA stream ({caps_mov.name})")

    print("2/5 Synthesizing Episode 26 celestial clockwork & solstice studio Foley/SFX...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep26_foley(tl, foley_wav)

    reuse_base = "--reuse-video-base" in sys.argv
    video_base = EDIT_DIR / "_ep26_video_base.mp4"
    omni_foley_inputs = []

    if reuse_base and video_base.exists():
        print("3/5 Reusing cached conformed _ep26_video_base.mp4 & Omni foley stems (--reuse-video-base)...")
        for s in tl["clips"]:
            if s.get("keep_foley"):
                foley_clip = EDIT_DIR / f"_ep26_omni_foley_{s['id']}.wav"
                assert foley_clip.exists(), f"Missing cached foley stem: {foley_clip}"
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.30)))
    else:
        print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips from timeline.json...")
        seg_paths = []
        for s in tl["clips"]:
            seg = EDIT_DIR / f"_ep26_seg_{s['id']}.mp4"
            kind = s["kind"]

            if kind == "ken_burns_plate":
                render_ken_burns_segment(s, seg, W, H, FPS)
            else:
                src_path = STUDIO_DIR / s["src"]
                assert src_path.exists(), f"Missing clip: {src_path}"
                # Strict 1.0x uncropped framing (exact 1080x1920 -> 1080x1920!)
                vf = (
                    f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},fps={FPS},"
                    f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1,"
                    f"tpad=stop_mode=clone:stop_duration=0.25"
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

            if s.get("keep_foley"):
                src_path = STUDIO_DIR / s["src"]
                foley_clip = EDIT_DIR / f"_ep26_omni_foley_{s['id']}.wav"
                atempo = max(0.5, min(2.0, s["speed"]))
                fade_out_st = max(0.05, s["duration_sec"] - 0.24)
                run([
                    FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
                    "-ss", f"{s['src_start_sec']:.3f}",
                    "-i", str(src_path),
                    "-t", f"{s['duration_sec']:.4f}",
                    "-vn", "-af",
                    f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.18,afade=t=out:st={fade_out_st:.3f}:d=0.24",
                    "-ac", "2", "-ar", str(SR),
                    str(foley_clip),
                ])
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.30)))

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

    print("4/5 Compositing animated overlays, finale header plaque, 22 captions & mastering -14.0 LUFS...")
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

    video_titled = EDIT_DIR / "_ep26_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep26_audio_mix_raw.wav"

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
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.4f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Two-pass loudnorm verification & gain trim to hit -14.0 LUFS exact, TP <= -1.0 dBTP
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

    print("5/5 Extracting Episode 26 clean caption-free hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Clean caption-free Hero Poster: _ep26_video_base.mp4 @ t=1.80s + plaque_01_hook.png ONLY (ZERO caption fragment!)
    poster_base = EDIT_DIR / "_ep26_poster_base.png"
    run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.80", "-i", str(video_base), "-vframes", "1", str(poster_base)])
    hook_plaque_png = STUDIO_DIR / tl["overlays"]["top_plaques"][0]["resting_overlay_png"]
    p_im = Image.open(poster_base).convert("RGBA")
    p_plaque = Image.open(hook_plaque_png).convert("RGBA")
    p_im.alpha_composite(p_plaque)
    p_im.convert("RGB").save(poster_png)

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    f_ts = load_serif(22, weight=750, italic=False)
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep26_qa_f{k}.png"
        run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([10, 10, 106, 44], radius=8, fill=(10, 17, 30, 236), outline=(218, 178, 88, 232), width=1)
        d.text((22, 13), f"{ts:04.1f}s", font=f_ts, fill=(255, 216, 118, 255))
        thumbs.append(im)

    sheet = Image.new("RGB", (360 * 4 + 20 * 5, 640 * 2 + 20 * 3), (10, 17, 30))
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
        "typography": "EB Garamond Variable (400..800, Regular + Italic) — ZERO DejaVu Sans",
        "safe_zones": {
            "top_plaques_y": "115..249 (continuous, ZERO blank gaps)",
            "captions_y": "1480..1610 (2 lines max)",
        },
        "audio_score_offset_sec": sc_cfg["src_offset_sec"],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
