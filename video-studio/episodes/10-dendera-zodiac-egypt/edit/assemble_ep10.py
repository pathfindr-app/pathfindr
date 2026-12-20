#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Episode 10 (The 2,000-Year-Old Star Map Carved Into an Egyptian Temple Ceiling) Modular Assembler
Reads declarative `timeline.json` and builds `edit/ep10_dendera_zodiac_v1.mp4` (`1080x1920`, `24fps`, `-14.0 LUFS`):
  - Beat 01a Frame-1 Curiosity Hook (`CARVED IN STONE · 50 BCE` / `THE DENDERA ZODIAC` + sunlit Temple of Hathor push-in + temple chime)
  - Beat 01b Authentic Louvre Carved Dendera Zodiac Medallion Reveal (slow rotation & push-in over twilight indigo)
  - Beat 02a Animated Sunlit Temple of Hathor Along the Nile (`ep10_omni_dendera_temple.mp4`)
  - Beat 02b Tactile Cut-Paper Diorama (Egyptian Temple Astronomer cutout + Temple of Hathor plate + archival tag)
  - Beat 03a Geodesic Star-Dome Unfolding Hero (`ep10_stardome_dendera.mp4`, desert turquoise -> solar gold Ahsoka lasers + unfold whoosh SFX)
  - Beat 03b Macro Inspection Glide Across Carved Louvre Sandstone Relief ("Look closely at the stone—")
  - Beat 04  CROWN JEWEL: Historically Accurate Carved Louvre Dendera Relief + Ahsoka Laser Constellation Highlights
             (`ep10_blender_dendera_relief.mp4`) + 4 synced archival zodiac callout badges (`LEO`, `TAURUS`, `LIBRA`, `PISCES`)
             with ascending metallic chimes locked to Leda's exact vocal onsets!
  - Beat 05  Authentic Louvre Outer Perimeter Pullback (Egyptian sky goddesses & falcon-headed spirits holding the stone disc aloft)
  - Beat 06a Animated Solar & Lunar Eclipses Frozen in Stone (`ep10_omni_eclipse_date.mp4`)
  - Beat 06b Nile Astronomical Dividers & `DATED BY ECLIPSES · 51–50 BCE` Plaque
  - Beat 07  Natural Earth 50m GIS Route Map (`ep10_route_map.mp4`: `Dendera -> Alexandria -> Paris / Louvre`)
  - Beat 08  Coded `Map of the Heavens` Web Engine (`Archival 1850 -> Ahsoka` + live `Astronomy / Astrology` switch)
             with tight `~0.90s` natural exhale ending cleanly at `53.99s` (ZERO ad CTA)!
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

EP10_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/10-dendera-zodiac-egypt")
STUDIO_DIR = EP10_DIR.parent.parent
EDIT_DIR = EP10_DIR / "edit"
QA_DIR = EP10_DIR / "qa"
TIMELINE_PATH = EP10_DIR / "timeline.json"

FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

sys.path.insert(0, str(EDIT_DIR))
from build_ep10_overlays import build_all_ep10_overlays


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


def make_twilight_backdrop(W: int, H: int) -> Image.Image:
    """Deep twilight indigo museum gallery gradient with subtle warm sandstone center glow."""
    yy, xx = np.ogrid[:H, :W]
    nx = (xx - W * 0.5) / (W * 0.65)
    ny = (yy - H * 0.49) / (H * 0.42)
    r2 = np.clip(nx * nx + ny * ny, 0.0, 2.5)
    glow = np.exp(-r2 * 1.45)

    # Twilight indigo (#0F1D2E) -> warm bronze-amber museum spotlight halo near the stone slab
    c_bg = np.array([15.0, 29.0, 46.0])
    c_mid = np.array([48.0, 56.0, 68.0])
    c_warm = np.array([86.0, 72.0, 56.0])
    rgb = c_bg[None, None, :] + (c_mid - c_bg)[None, None, :] * (glow[..., None] ** 0.7) + (c_warm - c_mid)[None, None, :] * (glow[..., None] ** 2.2)
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")


def render_kenburns_plate_mp4(spec: dict, W: int, H: int, FPS: int):
    """Render a silky sub-pixel Lanczos zoom/pan 24fps MP4 from a high-res archival plate."""
    src_img = Image.open(STUDIO_DIR / spec["src_image"]).convert("RGB")
    sw, sh = src_img.size
    out_mp4 = STUDIO_DIR / spec["out_mp4"]
    n_frames = int(round(spec["duration_sec"] * FPS))

    z0, z1 = spec["zoom_start"], spec["zoom_end"]
    cx0 = spec.get("center_x_start", 0.50)
    cx1 = spec.get("center_x_end", 0.50)
    cy0 = spec.get("center_y_start", 0.50)
    cy1 = spec.get("center_y_end", 0.50)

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
            e = 0.30 * u + 0.70 * smoothstep(u)
            z = z0 + (z1 - z0) * e
            cx_frac = cx0 + (cx1 - cx0) * e
            cy_frac = cy0 + (cy1 - cy0) * e

            crop_h = min(sh, sh / z)
            crop_w = crop_h * (W / H)
            if crop_w > sw:
                crop_w = min(sw, sw / z)
                crop_h = crop_w * (H / W)

            cx = sw * cx_frac
            cy = sh * cy_frac
            x0 = max(0.0, min(sw - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(sh - crop_h, cy - crop_h / 2.0))
            frame = src_img.resize((W, H), Image.Resampling.LANCZOS, box=(x0, y0, x0 + crop_w, y0 + crop_h))
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Ken Burns encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_louvre_medallion_reveal_mp4(spec: dict, W: int, H: int, FPS: int):
    """
    Beat 01b — Anti-scroll authentic carved Louvre Dendera Zodiac reveal:
    Presents the real public-domain circular sandstone ceiling slab framed with a brushed-brass
    museum bezel over our deep twilight-indigo backdrop, gliding & gently rotating so the ENTIRE
    circular star map reads unmistakably on Frame 2.4s!
    """
    raw = Image.open(STUDIO_DIR / spec["src_image"]).convert("RGBA")
    # Build a crisp circular medallion with warm sandstone relief + brushed champagne-brass rim
    size = 1160
    sq = raw.resize((size, size), Image.Resampling.LANCZOS)
    yy, xx = np.ogrid[:size, :size]
    c = size / 2.0
    dist = np.sqrt((xx - c) ** 2 + (yy - c) ** 2)
    r_stone = size * 0.482
    alpha = np.clip((r_stone + 1.5 - dist) * 255.0, 0, 255).astype(np.uint8)
    sq_arr = np.array(sq)
    sq_arr[..., 3] = alpha
    medallion = Image.fromarray(sq_arr, mode="RGBA")

    # Add subtle brushed-brass museum rim + turquoise inner hairline
    rim_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim_layer)
    r_out = int(r_stone + 4)
    r_in = int(r_stone - 10)
    rd.ellipse([c - r_out, c - r_out, c + r_out, c + r_out], outline=(206, 168, 86, 235), width=9)
    rd.ellipse([c - r_in, c - r_in, c + r_in, c + r_in], outline=(98, 212, 206, 130), width=3)
    medallion.alpha_composite(rim_layer)

    bg_base = make_twilight_backdrop(W, H).convert("RGBA")
    out_mp4 = STUDIO_DIR / spec["out_mp4"]
    n_frames = int(round(spec["duration_sec"] * FPS))
    s0, s1 = spec["scale_start"], spec["scale_end"]
    r0, r1 = spec["rot_deg_start"], spec["rot_deg_end"]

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
            e = 0.35 * u + 0.65 * smoothstep(u)
            sc = s0 + (s1 - s0) * e
            ang = r0 + (r1 - r0) * e

            rot = medallion.rotate(ang, resample=Image.Resampling.BICUBIC, expand=False)
            tw = int(round(W * 0.94 * sc))
            scaled = rot.resize((tw, tw), Image.Resampling.LANCZOS)

            frame = bg_base.copy()
            px = int(round(W * 0.50 - tw / 2.0))
            py = int(round(H * 0.505 - tw / 2.0))
            frame.alpha_composite(scaled, (px, py))
            proc.stdin.write(frame.convert("RGB").tobytes())
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Louvre medallion reveal encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_louvre_spirits_pullback_mp4(spec: dict, W: int, H: int, FPS: int):
    """
    Beat 05 — Authentic Louvre Outer Perimeter Pullback:
    Begins close on the carved kneeling falcon-headed spirits & outstretched Egyptian sky goddesses
    at the top of the real Louvre sandstone ceiling slab, then smoothly pulls back into the twilight
    indigo frame to reveal all four cardinal sky goddesses & falcon-headed spirits supporting the zodiac!
    """
    src = Image.open(STUDIO_DIR / spec["src_image"]).convert("RGBA")
    size = 1280
    sq = src.resize((size, size), Image.Resampling.LANCZOS)

    # Soft square sandstone slab framing with subtle warm beveled brass edge
    slab = Image.new("RGBA", (size + 28, size + 28), (0, 0, 0, 0))
    sd = ImageDraw.Draw(slab)
    sd.rounded_rectangle([4, 4, size + 24, size + 24], radius=16, fill=(24, 18, 14, 160), outline=(204, 164, 82, 210), width=4)
    slab.alpha_composite(sq, (14, 14))

    bg_base = make_twilight_backdrop(W, H).convert("RGBA")
    out_mp4 = STUDIO_DIR / spec["out_mp4"]
    n_frames = int(round(spec["duration_sec"] * FPS))
    s0, s1 = spec["scale_start"], spec["scale_end"]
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
            e = 0.28 * u + 0.72 * smoothstep(u)
            sc = s0 + (s1 - s0) * e
            cy_frac = cy0 + (cy1 - cy0) * e

            tw = int(round(W * 0.94 * sc))
            scaled = slab.resize((tw, tw), Image.Resampling.LANCZOS)

            frame = bg_base.copy()
            # Anchor chosen point cy_frac of slab near vertical center (y=960)
            px = int(round(W * 0.50 - tw / 2.0))
            py = int(round(H * 0.505 - tw * cy_frac))
            frame.alpha_composite(scaled, (px, py))
            proc.stdin.write(frame.convert("RGB").tobytes())
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Louvre spirits pullback encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_cutout_diorama_mp4(spec: dict, W: int, H: int, FPS: int):
    """
    Beat 02b — Tactile Cut-Paper Diorama:
    Sunlit Temple of Hathor columns pushing gently in along the Nile while the transparent
    Egyptian Temple Astronomer cutout (holding her star plumb-bob merkhet) glides smoothly into
    right-center foreground with warm cast cut-paper shadow — leaving the upper sky y=0..460 clear
    for our `TEMPLE OF HATHOR` archival tag and lower-third y=1480..1920 clear for captions!
    """
    bg_src = Image.open(STUDIO_DIR / spec["bg_image"]).convert("RGB")
    bw, bh = bg_src.size
    cutout_raw = Image.open(STUDIO_DIR / spec["cutout_image"]).convert("RGBA")
    bbox = cutout_raw.getbbox()
    if bbox:
        cutout_raw = cutout_raw.crop(bbox)

    target_h = 930
    scale = target_h / cutout_raw.height
    target_w = int(round(cutout_raw.width * scale))
    astro = cutout_raw.resize((target_w, target_h), Image.Resampling.LANCZOS)

    pad = 44
    p_with_shadow = Image.new("RGBA", (target_w + pad * 2, target_h + pad * 2), (0, 0, 0, 0))
    alpha_mask = astro.split()[3]
    shad_layer = Image.new("RGBA", astro.size, (42, 30, 24, 94))
    shad_layer.putalpha(alpha_mask.point(lambda a: int(a * 0.36)))
    p_with_shadow.alpha_composite(shad_layer, (pad + 12, pad + 18))
    p_with_shadow = p_with_shadow.filter(ImageFilter.GaussianBlur(radius=11))
    p_with_shadow.alpha_composite(astro, (pad, pad))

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

            z = 1.04 + 0.095 * e
            crop_h = bh / z
            crop_w = crop_h * (W / H)
            cx = bw * (0.48 - 0.025 * e)
            cy = bh * (0.52 - 0.02 * e)
            x0 = max(0.0, min(bw - crop_w, cx - crop_w / 2.0))
            y0 = max(0.0, min(bh - crop_h, cy - crop_h / 2.0))
            frame = bg_src.resize((W, H), Image.Resampling.LANCZOS, box=(x0, y0, x0 + crop_w, y0 + crop_h)).convert("RGBA")

            t = k / float(FPS)
            ent = spring_ease_out(min(1.0, t / 0.42))
            # Standee enters gently from right, framing the sunlit Nile river & lotus columns on the left
            px_base = 626 - 24 * e + (1.0 - ent) * 72.0
            py_base = 1042 - 14 * e + (1.0 - ent) * 28.0
            ps = (0.98 + 0.04 * e) * (1.0 + 0.006 * math.sin(2.0 * math.pi * (t / 4.4)))
            if abs(ps - 1.0) > 0.002:
                pw = int(round(p_with_shadow.width * ps))
                ph = int(round(p_with_shadow.height * ps))
                p_cur = p_with_shadow.resize((pw, ph), Image.Resampling.LANCZOS)
            else:
                p_cur = p_with_shadow

            alpha_fade = min(1.0, t / 0.22)
            if alpha_fade < 0.999:
                arr = np.array(p_cur, dtype=np.uint8)
                arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * alpha_fade, 0, 255).astype(np.uint8)
                p_cur = Image.fromarray(arr, mode="RGBA")

            ix = int(round(px_base - p_cur.width / 2.0))
            iy = int(round(py_base - p_cur.height / 2.0))
            frame.alpha_composite(p_cur, (ix, iy))
            proc.stdin.write(frame.convert("RGB").tobytes())

        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError(f"Cutout diorama encode failed for {spec['id']}")
    except Exception:
        proc.kill()
        raise


def render_clean_heavens_finale_mp4(fin: dict, W: int, H: int, FPS: int) -> Path:
    """
    Clean `cardstock-v2/cardstock_dune_tarot_zenith.mp4`:
      1. Trim off the flickering tail after `clean_trim_end_sec` (e.g., 5.083s).
      2. Automatically detect any mid-clip single-frame luminance drop (such as frame 109 at 4.54s)
         and seamlessly interpolate from its clean neighboring frames so there is ZERO flicker anywhere!
    """
    src_mp4 = STUDIO_DIR / fin["src"]
    out_mp4 = STUDIO_DIR / fin["clean_out_mp4"]
    trim_end = float(fin.get("clean_trim_end_sec", 5.083))
    n_frames = int(round(trim_end * FPS))

    dec = subprocess.Popen(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "error",
            "-i", str(src_mp4),
            "-t", f"{trim_end + 0.15:.3f}",
            "-vf", f"fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
        ],
        stdout=subprocess.PIPE,
    )
    frame_bytes = W * H * 3
    frames = []
    lums = []
    try:
        while len(frames) < n_frames:
            raw = dec.stdout.read(frame_bytes)
            if len(raw) < frame_bytes:
                break
            arr = np.frombuffer(raw, dtype=np.uint8).reshape(H, W, 3)
            frames.append(arr)
            # Fast subsampled mean luminance
            lums.append(float(arr[::16, ::16].mean()))
        dec.stdout.close()
        dec.wait()
    except Exception:
        dec.kill()
        raise

    # Repair any single-frame luminance blink/drop cleanly by averaging adjacent frames
    repaired = 0
    for k in range(1, len(frames) - 1):
        nbr_lum = 0.5 * (lums[k - 1] + lums[k + 1])
        if nbr_lum > 4.0 and lums[k] < nbr_lum * 0.72:
            frames[k] = ((frames[k - 1].astype(np.uint16) + frames[k + 1].astype(np.uint16)) // 2).astype(np.uint8)
            repaired += 1

    enc = subprocess.Popen(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{W}x{H}", "-r", str(FPS),
            "-i", "-",
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "15", "-pix_fmt", "yuv420p",
            str(out_mp4),
        ],
        stdin=subprocess.PIPE,
    )
    try:
        for arr in frames:
            enc.stdin.write(arr.tobytes())
        enc.stdin.close()
        if enc.wait() != 0:
            raise RuntimeError("Failed encoding clean Heavens finale clip")
    except Exception:
        enc.kill()
        raise
    print(f"    Cleaned Heavens finale: {len(frames)} frames ({len(frames)/FPS:.3f}s), repaired {repaired} blink frame(s) -> {out_mp4.name}")
    return out_mp4


def render_all_popins_mov(tl: dict, out_mov: Path, cards_info: dict):
    """
    Render compact lossless RGBA MOV (`png` codec, 24fps) covering:
      - Frame-1 hook plaque (`CARVED IN STONE · 50 BCE` / `THE DENDERA ZODIAC`)
      - 4 Beat 04 zodiac callout badges (`LEO`, `TAURUS`, `LIBRA`, `PISCES`)
      - 4 Beat 04 zoomed Louvre carving loupes (`loupe_leo`, `loupe_taurus`, `loupe_libra`, `loupe_pisces`)
      - 2 Beat 05 mythological cutout pop-ins (`cutout_sky_goddess`, `cutout_falcon_spirit`)
      - 3 archival specimen title tags (`TEMPLE OF HATHOR`, `EGYPTIAN SKY GODDESSES`, `DATED BY ECLIPSES`)
    """
    fmt = tl["format"]
    W, H, FPS = fmt["width"], fmt["height"], fmt["fps"]
    popins = (
        [tl["overlays"]["hook_plaque"]]
        + list(tl["overlays"]["zodiac_callouts"])
        + list(tl["overlays"].get("loupe_popins", []))
        + list(tl["overlays"].get("cutout_popins", []))
        + list(tl["overlays"]["title_tags"])
    )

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
                    if pid == "hook_dendera_stone":
                        # Frame-1 instant legibility (starts at 0.91 scale & 0.90 alpha on Frame 0!)
                        s_val = 0.91 + 0.09 * spring_ease_out(u)
                        alpha = min(1.0, 0.90 + 0.10 * u)
                        dy = (1.0 - spring_ease_out(u)) * 10.0
                    else:
                        s_val = 0.64 + 0.36 * spring_ease_out(u)
                        alpha = min(1.0, u / 0.45)
                        dy = (1.0 - spring_ease_out(u)) * 16.0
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


def synth_ep10_foley(tl: dict, out_wav: Path):
    """
    Synthesize Episode 10 sacred Egyptian sanctuary Foley & celestial sound design:
      - Frame-1 sandstone temple hit + resonant Egyptian sanctuary chime + crystal bowl bloom
      - Beat 01b stone relief flash whoosh + shimmering resonance (2.37s)
      - Beat 02b Temple of Hathor tactile cardstock pop + chime (10.12s)
      - Beat 03a Lush holographic Star-Dome unfold whoosh SFX (desert turquoise -> solar gold lasers, 14.38s)
      - Beat 04  Brass celestial engage (22.00s) + 4 ascending delicate metallic chimes & cardstock pops
                 locked to `LEO` (23.48s), `TAURUS` (24.62s), `LIBRA` (25.86s), `PISCES` (27.08s)
      - Beat 05  Egyptian Sky Goddesses specimen plaque pop (29.15s)
      - Beat 06a/b Eclipse shimmer (35.25s) + brass divider click & Dated by Eclipses plaque (38.45s)
      - Beat 07  Nile-to-Paris GIS map unfurl (42.15s) + 3 route pings (Dendera, Alexandria, Paris / Louvre)
      - Beat 08  Luminous crystal singing-bowl bloom on Map of the Heavens + crisp 0.90s natural exhale to 53.99s
    """
    fmt = tl["format"]
    TOTAL_DUR = fmt["total_duration_sec"]
    SR = fmt["sample_rate_hz"]
    n = int(round(TOTAL_DUR * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(20261010)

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

    def add_stone_hit(t_sec, gain=0.25, pan=0.0):
        i0 = int(t_sec * SR)
        m = min(int(0.32 * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        f_inst = 64.0 + 128.0 * np.exp(-t / 0.022)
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

    def add_temple_chime(t_sec, pitch=1.0, gain=0.18, pan=0.0, dur=0.78):
        add_tone(
            t_sec, dur,
            freqs=[792 * pitch, 1584 * pitch, 2376 * pitch, 3960 * pitch],
            amps=[0.46, 0.40, 0.22, 0.11],
            decays=[dur * 0.44, dur * 0.28, dur * 0.15, dur * 0.08],
            gain=gain, pan=pan, atk_ms=1.8,
        )

    def add_crystal_bowl(t_sec, f0=432.0, dur=3.2, gain=0.11, pan=0.0):
        add_tone(
            t_sec, dur,
            freqs=[f0, f0 * 2.002, f0 * 2.998, f0 * 4.01],
            amps=[0.50, 0.28, 0.14, 0.06],
            decays=[dur * 0.56, dur * 0.42, dur * 0.28, dur * 0.18],
            gain=gain, pan=pan, atk_ms=18.0,
        )

    def add_paper_snap(t_sec, dur=0.26, gain=0.16, pan=0.0, crisp=True):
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
        m = min(int(0.095 * SR), n - i0)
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
            buf[i0:i0 + m, 0] += pop * (gain * (0.44 if delicate_tick else 0.58)) * lg
            buf[i0:i0 + m, 1] += pop * (gain * (0.44 if delicate_tick else 0.58)) * rg

        add_paper_snap(t_sec, dur=0.12, gain=gain * (0.48 if delicate_tick else 0.68), pan=pan, crisp=True)
        add_temple_chime(
            t_sec + 0.008,
            pitch=pitch * (1.16 if delicate_tick else 0.94),
            gain=gain * (0.90 if delicate_tick else 0.80),
            pan=pan,
            dur=(0.62 if delicate_tick else 0.72),
        )

    def add_holographic_unfold_whoosh(t_sec, dur=1.65, gain=0.22):
        """Geodesic Star-Dome laser unfold whoosh (desert turquoise -> warm solar gold harmonic sweep)."""
        i0 = int(t_sec * SR)
        m = min(int(dur * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        u = t / dur

        wn_l = rng.standard_normal(m)
        wn_r = rng.standard_normal(m)
        air_l = np.convolve(wn_l, np.ones(16) / 16.0, mode="same") - np.convolve(wn_l, np.ones(110) / 110.0, mode="same")
        air_r = np.convolve(wn_r, np.ones(16) / 16.0, mode="same") - np.convolve(wn_r, np.ones(110) / 110.0, mode="same")
        air_l /= (np.max(np.abs(air_l)) + 1e-6)
        air_r /= (np.max(np.abs(air_r)) + 1e-6)
        env = (np.sin(np.pi * (u ** 0.72)) ** 1.35) * np.exp(-1.05 * u)

        f_sweep = 250.0 + 560.0 * (1.0 - np.exp(-t / 0.52))
        ph = 2 * np.pi * np.cumsum(f_sweep) / SR
        shimmer = (0.36 * np.sin(ph) + 0.26 * np.sin(ph * 1.502) + 0.18 * np.sin(ph * 2.005)) * env

        buf[i0:i0 + m, 0] += (air_l * 0.52 + shimmer * 0.78) * gain
        buf[i0:i0 + m, 1] += (air_r * 0.52 + shimmer * 0.78) * gain

        add_crystal_bowl(t_sec + 0.14, f0=432.0, dur=2.6, gain=0.11, pan=-0.16)
        add_crystal_bowl(t_sec + 0.34, f0=648.0, dur=2.4, gain=0.085, pan=0.18)
        add_temple_chime(t_sec + 0.56, pitch=1.32, gain=0.10, pan=0.0, dur=0.92)

    def add_chisel_tap(t_sec, pitch=1.0, gain=0.17, pan=0.0):
        """Crisp ancient bronze/iron chisel-on-sandstone tap + faint mineral flake grit."""
        i0 = int(t_sec * SR)
        m = min(int(0.14 * SR), n - i0)
        if m <= 0 or i0 < 0:
            return
        t = np.arange(m) / SR
        # Sharp metallic chisel ring + stone knock transient
        ring = (
            0.42 * np.sin(2 * np.pi * (2420.0 * pitch) * t) * np.exp(-t / 0.022)
            + 0.30 * np.sin(2 * np.pi * (4180.0 * pitch) * t) * np.exp(-t / 0.014)
            + 0.28 * np.sin(2 * np.pi * (580.0 * pitch) * t) * np.exp(-t / 0.016)
        )
        white = rng.standard_normal(m)
        grit = (np.convolve(white, np.ones(6) / 6.0, mode="same") - np.convolve(white, np.ones(28) / 28.0, mode="same"))
        grit /= (np.max(np.abs(grit)) + 1e-6)
        grit *= np.exp(-t / 0.028) * 0.48
        sig = (ring + grit) * gain
        atk = min(int(0.0012 * SR), m)
        if atk > 1:
            sig[:atk] *= np.linspace(0, 1, atk)
        lg = math.sqrt(0.5 * (1.0 - pan))
        rg = math.sqrt(0.5 * (1.0 + pan))
        buf[i0:i0 + m, 0] += sig * lg
        buf[i0:i0 + m, 1] += sig * rg

    # === Beat 01a/b: Frame-1 Hook & Authentic Louvre Stone Relief Flash ===
    add_stone_hit(0.02, gain=0.25, pan=-0.04)
    add_temple_chime(0.025, pitch=1.06, gain=0.22, pan=0.05, dur=0.95)
    add_crystal_bowl(0.06, f0=528.0, dur=1.6, gain=0.09, pan=0.0)
    # Cut to Beat 01b Louvre stone medallion flash (2.375s)
    add_paper_snap(2.36, dur=0.24, gain=0.14, pan=-0.08, crisp=True)
    add_temple_chime(2.38, pitch=1.18, gain=0.16, pan=0.08, dur=0.72)
    add_paper_snap(4.18, dur=0.16, gain=0.08, pan=0.0, crisp=False)

    # === Beat 02a/b: Sunlit Temple of Hathor & Nile Sandstone Sculpting Beat ===
    add_paper_snap(5.74, dur=0.28, gain=0.14, pan=-0.08, crisp=False)
    add_temple_chime(5.78, pitch=0.96, gain=0.14, pan=0.06, dur=0.80)
    add_paper_snap(9.62, dur=0.26, gain=0.14, pan=0.10, crisp=False)
    # Crisp rhythmic stone-chisel taps as artisans sculpt the Temple of Hathor along the Nile!
    add_chisel_tap(9.95, pitch=1.02, gain=0.16, pan=-0.22)
    add_chisel_tap(10.72, pitch=0.95, gain=0.14, pan=-0.08)
    add_chisel_tap(11.58, pitch=1.08, gain=0.15, pan=0.12)
    add_chisel_tap(12.52, pitch=0.98, gain=0.13, pan=-0.16)
    add_chisel_tap(13.38, pitch=1.05, gain=0.14, pan=0.18)
    # Temple of Hathor specimen plaque pop (10.12s)
    tt_hathor = tl["overlays"]["title_tags"][0]
    add_card_pop(tt_hathor["enter_sec"], pitch=tt_hathor["sfx_pitch"], pan=tt_hathor["sfx_pan"], gain=0.19, delicate_tick=False)
    add_paper_snap(tt_hathor["exit_sec"], dur=0.16, gain=0.08, pan=0.0, crisp=False)

    # === Beat 03a: Tactile Temple of Hathor Astronomer Cut-Paper Diorama (14.375s -> 18.500s) ===
    add_paper_snap(14.38, dur=0.28, gain=0.15, pan=0.10, crisp=False)
    add_crystal_bowl(14.45, f0=432.0, dur=2.8, gain=0.095, pan=0.0)
    add_temple_chime(14.52, pitch=1.04, gain=0.14, pan=0.12, dur=0.82)

    # === Beat 03b: Macro Carved Stone Inspection Glide (18.500s -> 22.000s) ===
    add_paper_snap(18.50, dur=0.28, gain=0.12, pan=0.0, crisp=False)
    add_crystal_bowl(18.55, f0=396.0, dur=2.2, gain=0.075, pan=0.0)

    # === Beat 04: CROWN JEWEL — Authentic Carved Louvre Dendera Relief + Ahsoka Laser Halos + 4x Loupes (22.000s -> 28.500s) ===
    add_stone_hit(22.00, gain=0.18, pan=0.0)
    add_temple_chime(22.02, pitch=0.90, gain=0.16, pan=0.0, dur=0.85)
    # Concentric turquoise laser rings ignite (~23.38s) + 4 ascending zodiac callouts & 3x loupes (Leo, Taurus, Libra, Pisces)
    add_crystal_bowl(23.35, f0=528.0, dur=2.4, gain=0.08, pan=0.0)
    for zc in tl["overlays"]["zodiac_callouts"]:
        add_card_pop(zc["enter_sec"], pitch=zc["sfx_pitch"], pan=zc["sfx_pan"], gain=0.20, delicate_tick=True)
    add_paper_snap(tl["overlays"]["zodiac_callouts"][0]["exit_sec"], dur=0.16, gain=0.08, pan=0.0, crisp=False)

    # === Beat 05: Egyptian Sky Goddesses & Falcon-Headed Spirits Cutout Reveals (28.500s -> 33.250s) ===
    add_paper_snap(28.50, dur=0.28, gain=0.13, pan=-0.06, crisp=False)
    tt_spirits = tl["overlays"]["title_tags"][1]
    add_card_pop(tt_spirits["enter_sec"], pitch=tt_spirits["sfx_pitch"], pan=tt_spirits["sfx_pan"], gain=0.16, delicate_tick=False)
    for cp in tl["overlays"].get("cutout_popins", []):
        add_stone_hit(cp["enter_sec"], gain=0.17, pan=cp["sfx_pan"])
        add_card_pop(cp["enter_sec"], pitch=cp["sfx_pitch"], pan=cp["sfx_pan"], gain=0.18, delicate_tick=False)
    add_paper_snap(tt_spirits["exit_sec"], dur=0.16, gain=0.08, pan=0.0, crisp=False)

    # === Beat 06a/b: Two Real Eclipses Frozen in Stone & 50 BCE Dating (33.250s -> 42.125s) ===
    add_paper_snap(33.25, dur=0.28, gain=0.14, pan=-0.08, crisp=True)
    add_crystal_bowl(35.25, f0=440.0, dur=2.5, gain=0.095, pan=0.06)  # "two real eclipses"
    add_paper_snap(37.50, dur=0.24, gain=0.12, pan=0.06, crisp=False)
    tt_eclipse = tl["overlays"]["title_tags"][2]
    add_card_pop(tt_eclipse["enter_sec"], pitch=tt_eclipse["sfx_pitch"], pan=tt_eclipse["sfx_pan"], gain=0.18, delicate_tick=False)
    add_paper_snap(tt_eclipse["exit_sec"], dur=0.16, gain=0.08, pan=0.0, crisp=False)

    # === Beat 07: Natural Earth 50m GIS Route Map (Dendera -> Alexandria -> Paris / Louvre, 42.125s -> 47.625s) ===
    add_paper_snap(42.13, dur=0.30, gain=0.15, pan=-0.10, crisp=False)
    add_temple_chime(42.35, pitch=1.00, gain=0.12, pan=0.18, dur=0.52)   # Dendera origin
    add_temple_chime(43.25, pitch=1.14, gain=0.12, pan=0.04, dur=0.52)   # Alexandria port
    add_temple_chime(44.30, pitch=1.30, gain=0.14, pan=-0.16, dur=0.68)  # Paris / Louvre arrival (visible by 44.2s!)

    # === Beat 08: Coded Map of the Heavens Finale (Archival 1850 -> Ahsoka, 47.375s -> 53.990s) ===
    xf_t = tl["finale_transition"]["xfade_offset_sec"]
    add_crystal_bowl(xf_t, f0=432.0, dur=4.4, gain=0.12, pan=0.0)
    add_crystal_bowl(xf_t + 0.18, f0=648.0, dur=3.4, gain=0.075, pan=0.16)
    # Delicate sparkle shimmer right as the live Astronomy -> Astrology / Ahsoka switch illuminates (~50.3s)
    add_temple_chime(50.32, pitch=1.36, gain=0.11, pan=0.0, dur=0.72)

    # Crisp 0.90s natural singing-bowl exhale right after VO ends at 53.09s -> 53.99s
    add_crystal_bowl(52.98, f0=528.0, dur=1.01, gain=0.11, pan=0.0)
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

    print("1/6 Rendering silky 24fps motion plates & zero-flicker Heavens finale...")
    for mp in tl["generated_motion_plates"]:
        out_p = STUDIO_DIR / mp["out_mp4"]
        src_keys = [k for k in ("src_image", "bg_image", "cutout_image") if k in mp]
        src_mtimes = [(STUDIO_DIR / mp[k]).stat().st_mtime for k in src_keys]
        if (not mp.get("force_render")) and out_p.exists() and out_p.stat().st_size > 100_000 and out_p.stat().st_mtime >= max(src_mtimes):
            print(f"    Reusing fresh motion plate: {mp['out_mp4']}")
            continue
        kind = mp["kind"]
        if kind == "kenburns_plate":
            render_kenburns_plate_mp4(mp, W, H, FPS)
        elif kind == "louvre_medallion_reveal":
            render_louvre_medallion_reveal_mp4(mp, W, H, FPS)
        elif kind == "louvre_spirits_pullback":
            render_louvre_spirits_pullback_mp4(mp, W, H, FPS)
        elif kind == "cutout_diorama":
            render_cutout_diorama_mp4(mp, W, H, FPS)
        else:
            raise ValueError(f"Unknown motion plate kind: {kind}")
        print(f"    Rendered motion plate: {mp['out_mp4']}")

    fin = tl["finale_transition"]
    fin_src = render_clean_heavens_finale_mp4(fin, W, H, FPS)

    print("2/6 Building Episode 10 overlays (Frame-1 hook, 4 Zodiac badges, 3 archival tags, 22 captions & Beat 08 whisper neatline)...")
    cards_info = build_all_ep10_overlays(tl)
    popin_mov = EDIT_DIR / "_ep10_popins_anim.mov"
    pop_start, pop_end = render_all_popins_mov(tl, popin_mov, cards_info)
    print(f"    Rendered pop-in spring animation: {pop_start:.3f}s -> {pop_end:.3f}s ({popin_mov.name})")

    print("3/6 Synthesizing Episode 10 sacred Egyptian Foley & SFX (Hook chime, Star-Dome unfold, Leo/Taurus/Libra/Pisces chimes, GIS pings, 0.9s exhale)...")
    foley_wav = STUDIO_DIR / tl["audio"]["foley_sfx"]["generated_wav"]
    synth_ep10_foley(tl, foley_wav)

    print(f"4/6 Conforming all {len(tl['clips'])} modular clips from timeline.json...")
    seg_paths = []
    omni_foley_inputs = []
    for s in tl["clips"]:
        src_path = STUDIO_DIR / s["src"]
        assert src_path.exists(), f"Missing clip: {src_path}"
        seg = EDIT_DIR / f"_ep10_seg_{s['id']}.mp4"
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
            foley_clip = EDIT_DIR / f"_ep10_omni_foley_{s['id']}.wav"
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
            omni_foley_inputs.append((s["start_sec"], foley_clip, s.get("foley_volume", 0.13)))

    assert fin_src.exists(), f"Missing cleaned finale clip: {fin_src}"

    video_base = EDIT_DIR / "_ep10_video_base.mp4"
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

    print("5/6 Compositing animated overlays, 22 canonical captions, Beat 08 whisper neatline & mastering -14.0 LUFS mix...")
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

    video_titled = EDIT_DIR / "_ep10_video_titled.mp4"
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
    mix_raw = EDIT_DIR / "_ep10_audio_mix_raw.wav"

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

    # Two-pass loudnorm verification & exact trim to -14.0 LUFS / -1.5 dBTP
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

    print("6/6 Extracting Episode 10 hero poster + 8-frame QA contact sheet across all beats...")
    poster_png = STUDIO_DIR / tl["outputs"]["poster_png"]
    # Hero poster at late Beat 04 (t=27.75s: Authentic Carved Louvre Dendera Relief + ALL 4 FOG_GLOW Ahsoka laser rings + LEO/TAURUS/LIBRA/PISCES badges!)
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-ss", "27.75", "-i", str(final_mp4), "-vframes", "1", str(poster_png)])

    qa_sheet = STUDIO_DIR / tl["outputs"]["qa_contact_sheet_8f"]
    sample_ts = tl["outputs"]["qa_sample_timestamps_sec"]
    thumbs = []
    for k, ts in enumerate(sample_ts):
        tp = EDIT_DIR / f"_ep10_qa_f{k}.png"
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
            "Dendera Zodiac",
            "50 BCE",
            "Temple of Hathor",
            "Nile",
            "Babylonian zodiac",
            "Leo",
            "Taurus",
            "Libra",
            "Pisces",
            "Egyptian sky goddesses",
            "falcon-headed spirits",
            "1821",
            "Louvre",
            "Paris",
        ],
        "assets_featured": [
            "ep10_plate_dendera_temple.png (Beat 01a steady centered hook + Beat 03a Temple of Hathor Astronomer diorama)",
            "dendera_zodiac_louvre_clean_square.png (Beat 01b medallion reveal + Beat 03b macro + Beat 05 spirits pullback)",
            "ep10_omni_dendera_temple.mp4 (Beat 02a)",
            "ep10_plate_sculpting_nile.png (Beat 02b Nile sandstone sculpting beat + stone-chisel tap SFX)",
            "cutout_egyptian_astronomer.png (Beat 03a tactile diorama — Geodesic Star-Dome dropped per owner note)",
            "ep10_blender_dendera_relief.mp4 (Beat 04 CROWN JEWEL carved Louvre relief + FOG_GLOW Ahsoka laser rings)",
            "ep10_closeup_leo/taurus/libra/pisces.png (Beat 04 4x zoomed authentic Louvre carving loupes)",
            "cutout_egyptian_sky_goddess.png & cutout_falcon_spirit.png (Beat 05 spring-pop cutouts)",
            "ep10_omni_eclipse_date.mp4 (Beat 06a)",
            "ep10_plate_eclipse_scroll.png (Beat 06b)",
            "ep10_route_map.mp4 (Beat 07 Natural Earth 50m GIS Dendera -> Alexandria -> Paris / Louvre)",
            "cardstock-v2/cardstock_dune_tarot_zenith.mp4 (Beat 08 Coded Map of the Heavens Archival 1850 -> Ahsoka, zero-flicker cleaned tail)",
        ],
    }
    manifest_path = STUDIO_DIR / tl["outputs"]["manifest_json"]
    manifest_path.write_text(json.dumps(meta, indent=2))
    print(f"\nDONE -> {final_mp4}")
    print(f"Manifest -> {manifest_path}")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
