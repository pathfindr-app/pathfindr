#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 36
("How Two Royal Women Claimed Half the Northern Sky: Cassiopeia & Andromeda")
Batch 6 Female-Facing `ROSE_AMETHYST` (Archival Rose Pink Cardstock) Modular Assembler:
  - 1080x1920 @ 24fps, 48 kHz stereo, -14.0 +/- 0.3 LUFS, TP <= -1.2 dBTP
  - STRICT LOW-CPU MODE: Every ffmpeg subprocess uses `nice -n 15` and `-threads 2`!
  - ZERO AHSOKA_HOLO · ZERO macro_stars · Strict 1.0x uncropped ROSE_AMETHYST Zenith!
  - Seamless 0.00s solid-underneath top plaques (`y=116..248`), 2x-supersampled EB Garamond captions (`y=1482..1608`),
    elastic gilded crown + Andromeda spiral galaxy pop-in, `2.5 MILLION LIGHT-YEARS` archival badge,
    Archival Rose cardstock macro glide -> 22k Gold-Foil Dual Tarot Card Reveal on `pathfindr.world` CTA!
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
NICE_FFMPEG = ["nice", "-n", "15", FFMPEG]

EP36_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/36-cassiopeia-andromeda-women-sky-journey")
STUDIO_DIR = EP36_DIR.parent.parent
EDIT_DIR = EP36_DIR / "edit"
QA_DIR = EP36_DIR / "qa"
TIMELINE_PATH = EDIT_DIR / "timeline.json"

sys.path.insert(0, str(EDIT_DIR))
from build_ep36_overlays import build_all_ep36_overlays, load_serif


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
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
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
      - 5 seamless 0.00s-handover solid-underneath top plaques (`y=116..248`)
      - 1 elastic RGBA gilded crown + Andromeda spiral galaxy medallion pop-in
      - 1 archival `2.5 MILLION LIGHT-YEARS` Andromeda Galaxy badge
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]

    top_plaque_ids = {p["id"] for p in tl["overlays"]["top_plaques"]}
    icon_popin_ids = {p["id"] for p in tl["overlays"].get("icon_popins", [])}

    popins = (
        list(tl["overlays"]["top_plaques"])
        + list(tl["overlays"].get("badges", []))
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
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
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
                    # Seamless 0.00s solid-underneath handover:
                    # Outgoing plaque holds alpha=1.0 during crossfade window while incoming plaque dissolves 0->1 on top!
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
                    if t < t_in + d_in:
                        u = (t - t_in) / max(1e-4, d_in)
                        sp = spring_ease_out(u)
                        s_val = 0.56 + 0.44 * sp
                        alpha = min(1.0, u / 0.36)
                        dy = (1.0 - sp) * 42.0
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
                        s_val = 0.78 + 0.22 * sp
                        alpha = min(1.0, u / 0.42)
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
    """Pack all 24 speech-synced 2x-supersampled caption PNGs into ONE cached lossless RGBA MOV."""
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
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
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


def synth_ep36_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 36 subtle celestial Foley/SFX layer (complementing studio oracle whisper bell & tarot foil shimmer):
      - Beat 01a (0.02s): Soft sea-breeze whoosh + celestial star chime
      - Beat 01b (5.50s): Silky zenith globe turn whoosh + delicate chime
      - Beat 02  (10.75s): Archival transition brush
      - Beat 03a (18.00s): Parchment GIS map unfurl whoosh + coastal wave shimmer
      - Beat 03b (24.05s): Dramatic wave swell + star chime on Princess Andromeda
      - Beat 04  (29.45s): Ascending northern vault quartz chord
      - Beat 05  (35.10s, 39.15s, 41.35s): Starfield shimmer + tactile elastic pop on Crown & Andromeda Medallion + M31 badge bell
      - Beat 06a/b (47.10s, 50.55s, 54.50s): Cardstock page glide + warm sanctuary quartz exhale!
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20263636)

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

    def add_star_chime(t_sec, pitch=1.0, gain=0.15, pan=0.0, dur=0.90):
        add_tone(
            t_sec, dur,
            freqs=[880 * pitch, 1762 * pitch, 2644 * pitch, 4400 * pitch],
            amps=[0.48, 0.32, 0.16, 0.08],
            decays=[dur * 0.50, dur * 0.32, dur * 0.18, dur * 0.09],
            gain=gain, pan=pan, atk_ms=2.0,
        )

    def add_sanctuary_bowl(t_sec, f0=220.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 1.498, f0 * 2.003, f0 * 3.005],
            amps=[0.52, 0.24, 0.20, 0.09],
            decays=[dur * 0.62, dur * 0.45, dur * 0.34, dur * 0.20],
            gain=gain, pan=pan, atk_ms=26.0,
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
            buf[i0:i0 + m, 0] += pop * (gain * 0.52) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.52) * rg
        add_whoosh(t_sec, dur=0.16, gain=gain * 0.60, pan=pan, crisp=True)
        add_star_chime(t_sec + 0.015, pitch=pitch * 0.98, gain=gain * 0.68, pan=pan, dur=0.85)

    # Beat 01a: Opening Hook
    add_whoosh(0.01, dur=0.28, gain=0.11, pan=-0.05, crisp=True)
    add_star_chime(0.04, pitch=1.06, gain=0.14, pan=0.08, dur=1.00)

    # Beat 01b: ROSE_AMETHYST Zenith Globe
    add_whoosh(5.48, dur=0.28, gain=0.11, pan=0.05, crisp=False)
    add_star_chime(5.55, pitch=1.12, gain=0.12, pan=-0.08, dur=0.85)

    # Beat 02: Queen Cassiopeia of Aethiopia
    add_whoosh(10.72, dur=0.30, gain=0.11, pan=0.0, crisp=False)

    # Beat 03a: GIS Mythic Route Map (Aethiopia -> Jaffa Coast -> Aegean Sea)
    add_whoosh(17.98, dur=0.34, gain=0.14, pan=-0.08, crisp=False)
    add_star_chime(18.25, pitch=0.96, gain=0.11, pan=0.12, dur=0.70)

    # Beat 03b: Princess Andromeda Defiant
    add_whoosh(24.02, dur=0.32, gain=0.13, pan=0.06, crisp=True)
    add_sanctuary_bowl(24.10, f0=246.9, dur=2.6, gain=0.085, pan=-0.05)

    # Beat 04: Lifted into the Northern Vault (Cassiopeia & Andromeda ROSE_AMETHYST)
    add_whoosh(29.42, dur=0.30, gain=0.12, pan=0.0, crisp=True)
    add_sanctuary_bowl(29.50, f0=261.6, dur=3.2, gain=0.10, pan=0.0)

    # Beat 05: Andromeda Galaxy (M31) 2.5 Million Light-Years + Medallion Pop-In
    add_whoosh(35.08, dur=0.30, gain=0.12, pan=0.0, crisp=True)
    add_card_pop(39.15, pitch=1.08, pan=0.0, gain=0.19)
    add_star_chime(41.35, pitch=1.22, gain=0.16, pan=0.12, dur=1.05)
    add_sanctuary_bowl(41.40, f0=329.6, dur=2.8, gain=0.085, pan=-0.08)

    # Beat 06a/b: Archival Rose Cardstock Glide -> 22k Gold-Foil Dual Tarot Reveal
    add_whoosh(47.08, dur=0.30, gain=0.11, pan=-0.06, crisp=False)
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_sanctuary_bowl(xf_t, f0=216.0, dur=4.8, gain=0.11, pan=0.0)
    add_sanctuary_bowl(xf_t + 0.16, f0=324.0, dur=4.0, gain=0.08, pan=0.14)
    add_star_chime(xf_t + 0.10, pitch=1.15, gain=0.13, pan=-0.12, dur=1.10)
    add_sanctuary_bowl(54.40, f0=432.0, dur=1.25, gain=0.09, pan=0.0)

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

    print("1/5 Building Episode 36 ROSE_AMETHYST EB Garamond overlays (5 Seamless Top Plaques, Crown+Galaxy Pop-In, 2.5M Light-Years Badge, Finale Plaque, 24 2x Captions)...")
    cards_info = build_all_ep36_overlays(tl)
    popin_mov = EDIT_DIR / "_ep36_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")
    caps_mov = EDIT_DIR / "_ep36_captions_anim.mov"
    render_all_captions_mov(tl, caps_mov)
    print(f"    Packed {len(tl['overlays']['captions'])} 2x-supersampled captions into lossless RGBA stream ({caps_mov.name})")

    print("2/5 Synthesizing Episode 36 celestial Foley/SFX stem...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep36_foley(tl, foley_wav)

    reuse_base = "--reuse-video-base" in sys.argv
    video_base = EDIT_DIR / "_ep36_video_base.mp4"
    omni_foley_inputs = []

    if reuse_base and video_base.exists():
        print("3/5 Reusing cached conformed _ep36_video_base.mp4 & Omni foley stems (--reuse-video-base)...")
        for s in tl["clips"]:
            if s.get("keep_foley"):
                foley_clip = EDIT_DIR / f"_ep36_omni_foley_{s['id']}.wav"
                assert foley_clip.exists(), f"Missing cached foley stem: {foley_clip}"
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.16)))
    else:
        print(f"3/5 Rendering & conforming all {len(tl['clips'])} modular clips under LOW-CPU mode (nice -n 15, -threads 2)...")
        seg_paths = []
        for s in tl["clips"]:
            seg = EDIT_DIR / f"_ep36_seg_{s['id']}.mp4"
            kind = s["kind"]

            if kind == "ken_burns_plate":
                render_ken_burns_segment(s, seg, W, H, FPS)
            else:
                src_path = STUDIO_DIR / s["src"]
                assert src_path.exists(), f"Missing clip: {src_path}"
                stop_pad = float(s.get("stop_pad_sec", 0.35))
                if s.get("blend_slowmo"):
                    fps_stage = f"minterpolate=fps={FPS}:mi_mode=blend"
                else:
                    fps_stage = f"fps={FPS}"
                # Strict 1.0x uncropped handling for 1080x1920 clips (scale exact 1080:1920 with zero crop)
                if s.get("strict_uncropped"):
                    scale_stage = f"scale={W}:{H}:flags=lanczos,setsar=1"
                else:
                    scale_stage = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
                vf = (
                    f"setpts=(PTS-STARTPTS)/{s['speed']:.6f},{fps_stage},"
                    f"{scale_stage},"
                    f"tpad=stop_mode=clone:stop_duration={stop_pad:.2f}"
                )
                run([
                    *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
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
                foley_clip = EDIT_DIR / f"_ep36_omni_foley_{s['id']}.wav"
                atempo = max(0.5, min(2.0, s["speed"]))
                fade_out_st = max(0.05, s["duration_sec"] - 0.24)
                run([
                    *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                    "-ss", f"{s['src_start_sec']:.3f}",
                    "-i", str(src_path),
                    "-t", f"{s['duration_sec']:.4f}",
                    "-vn", "-af",
                    f"atempo={atempo:.4f},aresample={SR},afade=t=in:st=0:d=0.18,afade=t=out:st={fade_out_st:.3f}:d=0.24",
                    "-ac", "2", "-ar", str(SR),
                    str(foley_clip),
                ])
                omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.16)))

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
            f"tpad=stop_mode=clone:stop_duration=0.60,settb=AVTB,setpts=PTS-STARTPTS[v_fin]"
        )
        c_filters.append(
            f"[v_pre][v_fin]xfade=transition={fin['xfade_type']}:duration={fin['xfade_duration_sec']:.4f}:"
            f"offset={fin['xfade_offset_sec']:.4f},trim=0:{TOTAL_DUR:.4f},setpts=PTS-STARTPTS[vout]"
        )
        run([
            *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            *c_inputs,
            "-filter_complex", ";".join(c_filters),
            "-map", "[vout]", "-r", str(FPS),
            "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
            str(video_base),
        ])

    print("4/5 Compositing seamless top plaques, Crown+Galaxy pop-in, M31 badge, finale header plaque, 24 captions & mastering -14.0 LUFS...")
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

    video_titled = EDIT_DIR / "_ep36_video_titled.mp4"
    run([
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *ov_inputs,
        "-filter_complex", ";".join(f_chains),
        "-map", "[v_final]",
        "-t", f"{TOTAL_DUR:.4f}",
        "-c:v", "libx264", "-threads", "2", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(video_titled),
    ])

    vo_cfg = tl["audio"]["voiceover"]
    sc_cfg = tl["audio"]["score"]
    vo_path = STUDIO_DIR / vo_cfg["src"]
    score_path = STUDIO_DIR / sc_cfg["src"]
    mix_raw = EDIT_DIR / "_ep36_audio_mix_raw.wav"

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
    next_in = 3

    for j, stem in enumerate(tl["audio"].get("studio_sfx_stems", [])):
        spath = STUDIO_DIR / stem["src"]
        assert spath.exists(), f"Missing studio SFX stem: {spath}"
        a_inputs += ["-i", str(spath)]
        delay_ms = int(round(stem["delay_sec"] * 1000))
        lbl = f"st{j}"
        a_chains.append(
            f"[{next_in}:a]aresample={SR},aformat=channel_layouts=stereo,"
            f"adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.4f},atrim=0:{TOTAL_DUR:.4f},"
            f"volume={stem['volume']:.2f}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")
        next_in += 1

    for j, (delay_s, fpath, fvol) in enumerate(omni_foley_inputs):
        a_inputs += ["-i", str(fpath)]
        delay_ms = int(round(delay_s * 1000))
        lbl = f"of{j}"
        a_chains.append(
            f"[{next_in}:a]adelay={delay_ms}|{delay_ms},apad=whole_dur={TOTAL_DUR:.4f},atrim=0:{TOTAL_DUR:.4f},volume={fvol:.2f}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")
        next_in += 1

    a_chains.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:normalize=0,"
        f"alimiter=limit=-1.5dB:level=false[amix]"
    )
    run([
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *a_inputs,
        "-filter_complex", ";".join(a_chains),
        "-map", "[amix]", "-t", f"{TOTAL_DUR:.4f}", "-ar", str(SR), "-ac", "2",
        str(mix_raw),
    ])

    # Two-pass loudnorm verification & gain trim to hit -14.0 +/- 0.3 LUFS, TP <= -1.2 dBTP
    proc = subprocess.run(
        [*NICE_FFMPEG, "-hide_banner", "-threads", "2", "-i", str(mix_raw), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc.stderr)
    stats = json.loads(m.group(0))
    trim_db = fmt["target_lufs"] - float(stats["input_i"])

    final_mp4 = STUDIO_DIR / tl["outputs"]["master_mp4"]
    run([
        *NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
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
        [*NICE_FFMPEG, "-hide_banner", "-threads", "2", "-i", str(final_mp4), "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    m2 = re.search(r"\{[\s\S]*\"input_i\"[\s\S]*\}", proc2.stderr)
    final_stats = json.loads(m2.group(0))

    dur_out = subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(final_mp4),
    ], text=True).strip()
    actual_dur = round(float(dur_out), 2)

    print("5/5 Extracting Episode 36 clean caption-free hero poster + post-MP4 8-frame QA contact sheet...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    poster_ts = tl["outputs"].get("poster_timestamp_sec", 2.52)
    run([*NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2", "-ss", f"{poster_ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    f_ts = load_serif(22, weight=750, italic=False)
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep36_qa_f{k}.png"
        run([*NICE_FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2", "-ss", f"{ts:.2f}", "-i", str(final_mp4), "-vframes", "1", str(tp)])
        im = Image.open(tp).resize((360, 640), Image.Resampling.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([10, 10, 108, 44], radius=8, fill=(34, 15, 30, 236), outline=(226, 182, 118, 236), width=1)
        d.text((22, 13), f"{ts:04.1f}s", font=f_ts, fill=(254, 232, 162, 255))
        thumbs.append(im)

    sheet = Image.new("RGB", (360 * 4 + 20 * 5, 640 * 2 + 20 * 3), (26, 12, 24))
    for k, im in enumerate(thumbs):
        r, c = divmod(k, 4)
        sheet.paste(im, (20 + c * 380, 20 + r * 660))
    sheet.save(qa_sheet)

    meta = {
        "episode_id": tl["episode_id"],
        "version": tl["version"],
        "theme": tl["theme"],
        "file": str(final_mp4),
        "timeline_json": str(TIMELINE_PATH),
        "duration_sec": actual_dur,
        "target_duration_sec": round(TOTAL_DUR, 2),
        "resolution": f"{W}x{H}",
        "fps": FPS,
        "sample_rate_hz": SR,
        "channels": 2,
        "master_lufs": round(float(final_stats["input_i"]), 2),
        "master_true_peak_dbtp": round(float(final_stats["input_tp"]), 2),
        "size_mb": round(final_mp4.stat().st_size / (1024 * 1024), 2),
        "qa_contact_sheet": str(qa_sheet),
        "poster": str(poster_png),
        "poster_timestamp_sec": poster_ts,
        "c8_mtime_gt_mp4_mtime": qa_sheet.stat().st_mtime > final_mp4.stat().st_mtime,
        "typography": "EB Garamond Variable (400..800, Regular + Italic) — ZERO DejaVu Sans",
        "safe_zones": {
            "top_plaques_y": "116..248 (0.00s solid-underneath seamless handovers)",
            "captions_y": "1482..1608 (2x-supersampled, max 2 lines)",
        },
        "zero_ahsoka_zero_macro_stars": True,
        "zenith_uncropped_1x": True,
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE Episode 36 v1:")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
