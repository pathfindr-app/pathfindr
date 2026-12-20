#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 04 (Hypatia of Alexandria & The Spinning Armillary Sphere) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep04_hypatia_armillary_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01 Fast 3-cut Anti-Scroll Hook (01a golden armillary spin flash -> 01b glowing zodiac ecliptic macro -> 01c 1.25s 3D relief tease)
  - Beat 02 Precision Armillary Ring Anatomy + 4 archival ring callout pills (`HORIZON`, `MERIDIAN`, `EQUATOR`, `ZODIAC ECLIPTIC`) with ascending brass chimes
  - Beat 03a Natural Earth 50m Alexandria Converging GIS Map (Rome / Athens / Antioch -> Alexandria)
  - Beat 03b Hypatia of Alexandria teaching beside marble columns + crisp archival `HYPATIA OF ALEXANDRIA · c. 400 CE` title tag
  - Beat 04 Spinning Sky & Zodiac Houses macro orbit
  - Beat 05 Alexandria's great halls & sunlit scrolls legacy
  - Beat 06 Tight live coded `Map of the Heavens` Astronomy/Astrology switch payoff (top switch 100% unobstructed!) -> 45.55s exact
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

EP4_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/04-hypatia-armillary-sphere")
STUDIO_DIR = EP4_DIR.parent.parent
EDIT_DIR = EP4_DIR / "edit"
QA_DIR = EP4_DIR / "qa"
TIMELINE_PATH = EP4_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep04_overlays import build_all_ep04_overlays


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


def render_all_popins_mov(tl: dict, out_mov: Path, cards_info: dict):
    """
    Render a compact lossless RGBA MOV (`png` codec, 24fps) covering Beat 02's
    4 ring callout pills and Beat 03b's Hypatia title tag with Lanczos spring motion.
    Returns (win_start_sec, win_end_sec).
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = list(tl["overlays"]["ring_callouts"]) + list(tl["overlays"]["title_tags"])

    win_start = min(p["enter_sec"] for p in popins) - 0.08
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
                    u = (t - t_in) / d_in
                    s_val = 0.62 + 0.38 * spring_ease_out(u)
                    alpha = min(1.0, u / 0.48)
                    dy = (1.0 - spring_ease_out(u)) * 18.0
                    state_key = None
                elif t <= t_out:
                    s_val = 1.0
                    alpha = 1.0
                    dy = 0.0
                    state_key = (pid, "steady")
                else:
                    u = (t - t_out) / d_out
                    ease_out = u * u * (3.0 - 2.0 * u)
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


def synth_ep04_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 04 tactile foley:
      - Frame-1 resonant golden armillary brass ring chime + crystal shimmer
      - Brushed-brass glide on Beat 01b zodiac ecliptic macro + crisp paper fan snap on Beat 01c 3D relief tease
      - 4 ascending resonant brass ring chimes + tactile cardstock pops for HORIZON, MERIDIAN, EQUATOR, ZODIAC ECLIPTIC
      - Alexandria GIS map unfurl + converging pings (Rome, Athens, Antioch -> Alexandria golden beacon)
      - Hypatia archival title tag pop-in + delicate celestial chimes on stars/planets/zodiac
      - Alexandria sunlit scroll unfurl + luminous crystal singing-bowl dissolve into Map of the Heavens
      - Subtle toggle chime on live ASTRONOMY / ASTROLOGY switch + crisp 0.80s exhale to 45.55s
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20260404)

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

    def add_brass_ring_chime(t_sec, pitch=1.0, gain=0.19, pan=0.0, dur=0.75):
        """Resonant champagne-brass armillary ring chime with luminous upper shimmer."""
        add_tone(
            t_sec, dur,
            freqs=[792 * pitch, 1584 * pitch, 2376 * pitch, 3960 * pitch],
            amps=[0.46, 0.42, 0.24, 0.12],
            decays=[dur * 0.42, dur * 0.26, dur * 0.15, dur * 0.08],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.12, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.01],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.55, dur * 0.42, dur * 0.28, dur * 0.18],
            gain=gain, pan=pan, atk_ms=18.0,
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

    def add_card_pop(t_sec, pitch=1.0, pan=0.0, gain=0.19, brass_ring=True):
        """Tactile archival cardstock pop-in paired with resonant brass ring chime."""
        i0 = int(t_sec * SR)
        dur_p = 0.11
        m = min(int(dur_p * SR), n - i0)
        if m > 0 and i0 >= 0:
            t = np.arange(m) / SR
            f_inst = (195.0 * pitch) + (280.0 * pitch) * np.exp(-t / 0.020)
            phase = 2 * np.pi * np.cumsum(f_inst) / SR
            pop = np.sin(phase) * np.exp(-t / 0.026)
            atk = min(int(0.002 * SR), m)
            if atk > 1:
                pop[:atk] *= np.linspace(0, 1, atk)
            lg = math.sqrt(0.5 * (1.0 - pan))
            rg = math.sqrt(0.5 * (1.0 + pan))
            buf[i0:i0 + m, 0] += pop * (gain * 0.62) * lg
            buf[i0:i0 + m, 1] += pop * (gain * 0.62) * rg

        add_paper_snap(t_sec, dur=0.15, gain=gain * 0.72, pan=pan, crisp=True)
        if brass_ring:
            add_brass_ring_chime(t_sec + 0.010, pitch=pitch * 0.92, gain=gain * 0.85, pan=pan, dur=0.68)

    # === Beat 01 Anti-Scroll Hook (0.000 -> 6.542s) ===
    add_brass_ring_chime(0.02, pitch=1.08, gain=0.23, pan=-0.06, dur=0.95)
    add_crystal_bowl(0.04, f0=528.0, dur=1.6, gain=0.095, pan=0.06)
    # Cut to Beat 01b glowing zodiac ecliptic band (1.500s)
    add_brass_ring_chime(1.49, pitch=0.96, gain=0.14, pan=0.10, dur=0.62)
    add_paper_snap(1.48, dur=0.22, gain=0.13, pan=-0.12, crisp=False)
    # Cut to Beat 01c 3D Vintage Relief Print Tease (5.292s)
    add_paper_snap(5.28, dur=0.26, gain=0.20, pan=-0.16, crisp=True)
    add_paper_snap(5.54, dur=0.22, gain=0.14, pan=0.16, crisp=True)
    add_brass_ring_chime(5.76, pitch=1.18, gain=0.12, pan=0.08, dur=0.55)

    # === Beat 02 Armillary Ring Anatomy (6.542 -> 15.417s) ===
    add_brass_ring_chime(6.54, pitch=0.90, gain=0.19, pan=0.0, dur=0.88)
    add_crystal_bowl(6.62, f0=396.0, dur=2.2, gain=0.08, pan=0.08)
    for rc in tl["overlays"]["ring_callouts"]:
        add_card_pop(rc["enter_sec"], pitch=rc["sfx_pitch"], pan=rc["sfx_pan"], gain=0.20, brass_ring=True)
    # Soft synchronized paper lift as the 4 ring pills exit cleanly before Beat 03a
    add_paper_snap(tl["overlays"]["ring_callouts"][0]["exit_sec"], dur=0.18, gain=0.09, pan=0.0, crisp=False)

    # === Beat 03a Alexandria Converging GIS Map (15.417 -> 18.083s) ===
    add_paper_snap(15.41, dur=0.32, gain=0.16, pan=-0.12, crisp=False)
    add_brass_ring_chime(15.95, pitch=1.00, gain=0.11, pan=-0.24, dur=0.45)   # Rome route launch
    add_brass_ring_chime(16.45, pitch=1.10, gain=0.11, pan=-0.04, dur=0.45)   # Athens route
    add_brass_ring_chime(16.95, pitch=1.20, gain=0.11, pan=0.24, dur=0.45)    # Antioch route
    add_crystal_bowl(17.36, f0=528.0, dur=1.2, gain=0.085, pan=0.08)          # Alexandria golden beacon arrival

    # === Beat 03b Hypatia of Alexandria Character (18.083 -> 24.042s) ===
    add_paper_snap(18.08, dur=0.26, gain=0.13, pan=-0.08, crisp=False)
    for tt in tl["overlays"]["title_tags"]:
        add_card_pop(tt["enter_sec"], pitch=tt["sfx_pitch"], pan=tt["sfx_pan"], gain=0.20, brass_ring=True)
        add_paper_snap(tt["exit_sec"], dur=0.18, gain=0.09, pan=tt["sfx_pan"], crisp=False)

    # === Beat 04 Spinning Sky & Zodiac Houses (24.042 -> 31.458s) ===
    add_brass_ring_chime(24.04, pitch=0.95, gain=0.16, pan=0.0, dur=0.80)
    add_brass_ring_chime(27.20, pitch=1.18, gain=0.11, pan=-0.16, dur=0.52)   # "stars rise"
    add_brass_ring_chime(28.15, pitch=1.28, gain=0.11, pan=0.16, dur=0.52)    # "planets wander"
    add_brass_ring_chime(29.30, pitch=1.40, gain=0.12, pan=0.0, dur=0.60)     # "zodiac houses"

    # === Beat 05 Alexandria Scrolls Legacy (31.458 -> 38.375s) ===
    add_paper_snap(31.46, dur=0.34, gain=0.15, pan=-0.10, crisp=False)
    add_crystal_bowl(31.58, f0=440.0, dur=2.5, gain=0.075, pan=-0.08)
    add_brass_ring_chime(36.90, pitch=1.14, gain=0.10, pan=0.10, dur=0.70)    # "fifteen centuries"

    # === Beat 06 Tight Live Map of the Heavens Payoff (38.375 -> 45.550s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=4.2, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.16, f0=648.0, dur=3.4, gain=0.075, pan=0.18)
    # Subtle celestial chime synced to live ASTRONOMY -> ASTROLOGY toggle (~41.48s)
    add_brass_ring_chime(41.48, pitch=1.32, gain=0.13, pan=0.0, dur=0.65)

    # Crisp 0.80s crystal singing-bowl exhale right after "Part five is next." (44.75s -> 45.55s)
    add_crystal_bowl(44.62, f0=528.0, dur=0.93, gain=0.11, pan=0.0)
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

    print("1/5 Building Episode 04 overlays (4 Beat 02 ring callouts, Hypatia tag, 18 canonical captions & Beat 06 neatline)...")
    cards_info = build_all_ep04_overlays(tl)
    popin_mov = EDIT_DIR / "_ep4_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")

    print("2/5 Synthesizing Episode 04 tactile foley (brass armillary chimes, Alexandria pings, 0.80s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep04_foley(tl, foley_wav)

    print(f"3/5 Conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        src_path = STUDIO_DIR / s["src"]
        assert src_path.exists(), f"Missing clip: {src_path}"
        seg = EDIT_DIR / f"_ep4_seg_{s['id']}.mp4"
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
            foley_clip = EDIT_DIR / f"_ep4_omni_foley_{s['id']}.wav"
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

    video_base = EDIT_DIR / "_ep4_video_base.mp4"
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

    print("4/5 Compositing animated callouts, Hypatia title tag, 18 canonical captions, Beat 06 neatline & mastering -14.0 LUFS mix...")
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

    video_titled = EDIT_DIR / "_ep4_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep4_audio_mix_raw.wav"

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

    print("5/5 Extracting Episode 04 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Hero poster at Beat 03b (Hypatia beside golden armillary sphere + crisp archival title tag!)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "20.60", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep4_qa_f{k}.png"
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
            "armillary sphere",
            "twelve signs of the zodiac",
            "fourth-century",
            "Alexandria",
            "Hypatia",
            "Mediterranean",
            "sky-reading",
            "fifteen centuries",
            "Map of the Heavens",
            "astronomy and astrology",
            "Part five is next.",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2) + "\n")
    print("DONE:", json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
