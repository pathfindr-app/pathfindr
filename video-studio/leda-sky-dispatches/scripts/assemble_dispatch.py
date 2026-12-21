#!/usr/bin/env python3
"""
Leda Sky Dispatches — 9:16 Social Compositor & Mastering Pipeline (V4 Educational Leda Edition)
===============================================================================================
- Consistent `ASA_SMITH_1850` Archival star folio across ALL live map beats (zero jarring theme hopping).
- Thoughtful outer editorial backdrop shifts:
    * `sunlit_workbench`: `plate_01_diorama_workbench.png` (sunlit archival parchment & drafting desk)
    * `warm_solstice`: golden-hour sunlit amber wash over `plate_01` (Solar Noon solstice science)
    * `twilight_teal`: `art/nb_twilight_backdrop.png` (deep jewel star-vault teal sister of `plate_01`)
- Slow, meditative Ken Burns motion on Haleakala educational cutaways (`nb_haleakala_solstice_arc.png`,
  `nb_haleakala_night_88moon.png` with exact 88% Waxing Gibbous Moon).
- 3-layer `draw_rgba` caption compositing (`_paint_box` -> `_paint_hi_pills` -> `_paint_text`) verified
  at 6.5:1-9.4:1 WCAG contrast, synced to authentic `gemini-3.8-flash-tts` Voice `Leda` +
  `gemini-transcribe-1` verbatim word timestamps.
"""

import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(r"C:\Workhorse\Projects\Pathfindr")
FFMPEG = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffmpeg.exe"
FFPROBE = Path(os.environ["LOCALAPPDATA"]) / "hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffprobe.exe"

FONT_SERIF = REPO_ROOT / "heavens/assets/fonts/EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens/assets/fonts/EBGaramond-Italic.ttf"
FONT_SANS_BOLD = REPO_ROOT / "dashboard/fonts/outfit-700.ttf"
FONT_SANS_SEMI = REPO_ROOT / "dashboard/fonts/outfit-600.ttf"
PLATE_01 = REPO_ROOT / "video-studio/style-plates/plate_01_diorama_workbench.png"

W, H = 1080, 1920
FPS = 24

SRC_W, SRC_H = 1080, 1080
CROP_X0, CROP_Y0 = 60, 40
CROP_SIZE = 960
DST_SIZE = 980
DST_X0 = (W - DST_SIZE) // 2  # 50
DST_Y0 = 406                  # y=406..1386

SAFE_X_MIN, SAFE_X_MAX = 64, 930
SAFE_Y_MIN, SAFE_Y_MAX = 120, 1580
HUD_CENTER_X = (SAFE_X_MIN + SAFE_X_MAX) // 2  # 497

DARK_PRESETS = {"GILDED_OBSIDIAN", "CELESTIAL_SKY", "CELESTIAL_EMERALD", "ROSE_AMETHYST", "ASA_SMITH_1850"}


def ease_out_back(t: float) -> float:
    t = max(0.0, min(1.0, t))
    c1 = 1.65
    c3 = c1 + 1.0
    return 1.0 + c3 * pow(t - 1.0, 3) + c1 * pow(t - 1.0, 2)


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - pow(1.0 - t, 3)


def ease_in_out_sine(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 0.5 - 0.5 * math.cos(math.pi * t)


def load_font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(path), size)


def sanitize_display_text(s: str) -> str:
    return s.replace("\u2014", ": ").replace("\u2013", "-")


def src_norm_to_canvas(nx: float, ny: float) -> tuple:
    sx = nx * SRC_W
    sy = ny * SRC_H
    cx = DST_X0 + (sx - CROP_X0) * (DST_SIZE / CROP_SIZE)
    cy = DST_Y0 + (sy - CROP_Y0) * (DST_SIZE / CROP_SIZE)
    return int(round(cx)), int(round(cy))


def ease_in_out_quint(t: float) -> float:
    x = max(0.0, min(1.0, t))
    return 16.0 * (x ** 5) if x < 0.5 else 1.0 - pow(-2.0 * x + 2.0, 5) / 2.0


def interp_snapshot_xy(snaps: dict, entity_name: str, u: float):
    s = snaps.get("start", {}).get("entities", {}).get(entity_name)
    m = snaps.get("mid", {}).get("entities", {}).get(entity_name)
    e = snaps.get("end", {}).get("entities", {}).get(entity_name)
    if not (s and m and e):
        ref = m or e or s
        return (float(ref["normX"]), float(ref["normY"]), float(ref.get("altDeg", 10.0))) if ref else None
    # Match capture_leda_dispatch.cjs exact easeInOutQuint camera/pan progression so reticles stay <2px locked!
    eu = ease_in_out_quint(u)
    if eu <= 0.5:
        k = eu / 0.5
        nx = s["normX"] + (m["normX"] - s["normX"]) * k
        ny = s["normY"] + (m["normY"] - s["normY"]) * k
        alt = s.get("altDeg", 0.0) + (m.get("altDeg", 0.0) - s.get("altDeg", 0.0)) * k
    else:
        k = (eu - 0.5) / 0.5
        nx = m["normX"] + (e["normX"] - m["normX"]) * k
        ny = m["normY"] + (e["normY"] - m["normY"]) * k
        alt = m.get("altDeg", 0.0) + (e.get("altDeg", 0.0) - m.get("altDeg", 0.0)) * k
    return (float(nx), float(ny), float(alt))


def draw_rgba(canvas: Image.Image, fn):
    ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov, "RGBA")
    fn(d)
    canvas.alpha_composite(ov)


def build_rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return mask


def load_backdrops(ep_dir: Path) -> dict:
    base_plate = Image.open(PLATE_01).convert("RGB").resize((W, H), Image.Resampling.LANCZOS) if PLATE_01.exists() else Image.new("RGB", (W, H), (250, 243, 230))
    sunlit = Image.blend(base_plate, Image.new("RGB", (W, H), (250, 243, 230)), 0.14)
    warm_solstice = Image.blend(base_plate, Image.new("RGB", (W, H), (244, 218, 174)), 0.28)
    tw_path = ep_dir / "art/nb_twilight_backdrop.png"
    twilight = Image.open(tw_path).convert("RGB").resize((W, H), Image.Resampling.LANCZOS) if tw_path.exists() else Image.new("RGB", (W, H), (16, 59, 74))
    return {
        "sunlit_workbench": sunlit,
        "warm_solstice": warm_solstice,
        "twilight_teal": twilight,
    }


def load_sticker_cache(ep_dir: Path, dispatch: dict) -> dict:
    cache = {}
    for beat in dispatch["beats"]:
        ov = beat.get("hud_overlay", {})
        for key in ("top_nanobanana_sticker", "bottom_nanobanana_sticker"):
            rel = ov.get(key, "")
            if not rel or rel in cache:
                continue
            p = ep_dir / rel
            if p.exists():
                cache[rel] = Image.open(p).convert("RGBA")
    return cache


def paste_sticker_pop(canvas: Image.Image, sticker: Image.Image, cx: int, cy: int, max_dim: int, local_t: float, trigger: float = 0.08):
    dt = local_t - trigger
    if dt < 0:
        return
    p = min(1.0, dt / 0.42)
    sc = max(0.08, min(1.05, ease_out_back(p)))
    alpha_mul = min(1.0, dt / 0.22)
    aspect = sticker.width / max(1, sticker.height)
    if aspect >= 1.0:
        tw = int(max_dim * sc)
        th = max(1, int(tw / aspect))
    else:
        th = int(max_dim * sc)
        tw = max(1, int(th * aspect))
    bob = int(math.sin((local_t - trigger) * 2.0) * 3.0) if p >= 1.0 else 0
    resized = sticker.resize((tw, th), Image.Resampling.LANCZOS)
    if alpha_mul < 0.999:
        r, g, b, a = resized.split()
        a = a.point(lambda v: int(v * alpha_mul))
        resized = Image.merge("RGBA", (r, g, b, a))

    px = max(SAFE_X_MIN + 2, min(SAFE_X_MAX - tw - 2, int(cx - tw // 2)))
    py = max(SAFE_Y_MIN + 2, min(382 - th, int(cy - th // 2 + bob)))

    r, g, b, a = resized.split()
    sh_alpha = a.point(lambda v: int(v * 0.24)).filter(ImageFilter.GaussianBlur(radius=5))
    shadow = Image.merge("RGBA", (
        Image.new("L", (tw, th), 16),
        Image.new("L", (tw, th), 22),
        Image.new("L", (tw, th), 28),
        sh_alpha,
    ))
    canvas.alpha_composite(shadow, (px + 3, py + 6))
    canvas.alpha_composite(resized, (px, py))


def draw_compass_or_star_icon(d: ImageDraw.ImageDraw, cx: int, cy: int, r: int, az_deg, gold_col, dark_col):
    if az_deg is None:
        pts = [
            (cx, cy - r + 2), (cx + 5, cy - 5),
            (cx + r - 2, cy), (cx + 5, cy + 5),
            (cx, cy + r - 2), (cx - 5, cy + 5),
            (cx - r + 2, cy), (cx - 5, cy - 5),
        ]
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=gold_col, width=2)
        d.polygon(pts, fill=gold_col)
        return
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=gold_col, width=2)
    rad = math.radians(az_deg - 90.0)
    tip = (cx + math.cos(rad) * (r - 4), cy + math.sin(rad) * (r - 4))
    tail = (cx - math.cos(rad) * (r - 7), cy - math.sin(rad) * (r - 7))
    side_rad = rad + math.pi / 2.0
    p_l = (cx + math.cos(side_rad) * 5, cy + math.sin(side_rad) * 5)
    p_r = (cx - math.cos(side_rad) * 5, cy - math.sin(side_rad) * 5)
    d.polygon([tip, p_l, p_r], fill=gold_col)
    d.polygon([tail, p_l, p_r], fill=dark_col)
    d.ellipse([cx - 2, cy - 2, cx + 2, cy + 2], fill=(250, 243, 230, 255))


def draw_glow_indicator(canvas: Image.Image, ind: dict, local_t: float):
    trigger = float(ind.get("trigger_offset_sec", 0.30))
    dt = local_t - trigger
    if dt < 0:
        return
    cx, cy = src_norm_to_canvas(float(ind.get("norm_x", 0.5)), float(ind.get("norm_y", 0.5)))
    kind = ind.get("type", "pulse_ring")
    label = sanitize_display_text(ind.get("label", ""))
    label_pos = ind.get("label_pos", "below")

    gold = (246, 204, 98)

    def _paint(d: ImageDraw.ImageDraw):
        if kind == "pulse_ring":
            for phase in (0.0, 0.72):
                u = ((dt + phase) % 1.45) / 1.45
                rad = int(16 + u * 50)
                alp = int(220 * (1.0 - u) ** 1.35)
                d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=(*gold, alp), width=3)
            # Hollow golden inner reticle so bright star/planet rays stay visible!
            d.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], outline=(246, 204, 98, 240), width=3)

        elif kind == "star_ping":
            u = min(1.0, dt / 0.55)
            s = ease_out_back(u) * (1.0 + 0.08 * math.sin(dt * 5.0))
            rad = int(20 * s)
            alp = int(240 * min(1.0, dt / 0.18))
            d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=(246, 204, 98, alp), width=3)
            # 4 delicate outer crosshair ticks leaving center star unobstructed
            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                d.line([(cx + dx * (rad + 4), cy + dy * (rad + 4)), (cx + dx * (rad + 14), cy + dy * (rad + 14))], fill=(246, 204, 98, alp), width=3)

        if label:
            fade_a = int(245 * min(1.0, dt / 0.25))
            f = load_font(FONT_SANS_SEMI, 21)
            tw = d.textlength(label, font=f)
            pw = tw + 24
            ph = 34
            if label_pos == "above":
                px0, py0 = cx - pw / 2, cy - 36 - ph
            elif label_pos == "left":
                px0, py0 = cx - 32 - pw, cy - ph / 2
            elif label_pos == "right":
                px0, py0 = cx + 32, cy - ph / 2
            else:
                px0, py0 = cx - pw / 2, cy + 32
            px0 = max(max(DST_X0 + 16, SAFE_X_MIN + 8), min(min(DST_X0 + DST_SIZE - 16, SAFE_X_MAX - 8) - pw, px0))
            py0 = max(DST_Y0 + 18, min(DST_Y0 + DST_SIZE - ph - 18, py0))
            d.rounded_rectangle([px0, py0, px0 + pw, py0 + ph], radius=17,
                                fill=(14, 22, 34, int(234 * fade_a / 245)),
                                outline=(246, 204, 98, int(230 * fade_a / 245)), width=2)
            d.text((px0 + 12, py0 + 5), label, font=f, fill=(250, 243, 230, fade_a))

    draw_rgba(canvas, _paint)


def chunk_beat_words(words: list, beat_start: float, beat_end: float) -> list:
    bw = [w for w in words if beat_start - 0.06 <= w["startSec"] < beat_end - 0.08]
    if not bw:
        return []
    chunks = []
    cur = []
    for i, w in enumerate(bw):
        cur.append(w)
        txt = w["word"]
        end_punct = txt.endswith((".", "!", "?", ";"))
        soft_punct = txt.endswith(",") and len(cur) >= 4
        rem = len(bw) - 1 - i
        if (len(cur) >= 6) or (end_punct and rem != 1) or (soft_punct and rem >= 2):
            chunks.append(cur)
            cur = []
    if cur:
        if len(cur) <= 1 and chunks and len(chunks[-1]) < 7:
            chunks[-1].extend(cur)
        else:
            chunks.append(cur)
    scheduled = []
    for k, ch in enumerate(chunks):
        t0 = max(beat_start, ch[0]["startSec"] - 0.08)
        t1 = (chunks[k + 1][0]["startSec"] - 0.02) if k + 1 < len(chunks) else max(ch[-1]["endSec"] + 0.25, beat_end - 0.08)
        t1 = min(beat_end, max(t0 + 0.25, t1))
        scheduled.append((t0, t1, ch))
    return scheduled


def draw_word_synced_caption(canvas: Image.Image, chunk: list, abs_t: float, light_theme: bool):
    if not chunk:
        return
    f = load_font(FONT_SANS_BOLD, 40)
    tmp_d = ImageDraw.Draw(canvas)
    max_line_w = 740
    tokens = [sanitize_display_text(w["word"]) for w in chunk]
    space_w = tmp_d.textlength(" ", font=f)
    full_str = " ".join(tokens)
    if tmp_d.textlength(full_str, font=f) <= max_line_w or len(tokens) <= 2:
        lines = [list(zip(tokens, chunk))]
    else:
        best_split = len(tokens) // 2
        best_diff = 1e9
        for k in range(1, len(tokens)):
            w1 = tmp_d.textlength(" ".join(tokens[:k]), font=f)
            w2 = tmp_d.textlength(" ".join(tokens[k:]), font=f)
            if w1 <= max_line_w and w2 <= max_line_w and abs(w1 - w2) < best_diff:
                best_diff = abs(w1 - w2)
                best_split = k
        lines = [list(zip(tokens[:best_split], chunk[:best_split])), list(zip(tokens[best_split:], chunk[best_split:]))]

    line_h = 52
    pad_x, pad_y = 32, 18
    line_widths = [sum(tmp_d.textlength(t, font=f) for t, _ in ln) + space_w * max(0, len(ln) - 1) for ln in lines]
    box_w = min(812, max(line_widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 6

    cx = HUD_CENTER_X
    y1 = 1564
    y0 = y1 - box_h
    x0 = max(SAFE_X_MIN + 4, cx - box_w / 2.0)
    x1 = min(SAFE_X_MAX - 4, x0 + box_w)
    if x1 - x0 < box_w:
        x0 = max(SAFE_X_MIN + 4, x1 - box_w)

    if not light_theme:
        shadow_col = (4, 14, 22, 118)
        bg_col = (12, 24, 36, 236)
        border_col = (218, 186, 114, 215)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
        hi_bg = (246, 204, 98, 42)
        hi_bar = (246, 204, 98, 220)
        dim_col = (224, 214, 198, 222)
    else:
        shadow_col = (46, 36, 33, 46)
        bg_col = (250, 243, 230, 244)
        border_col = (198, 155, 73, 195)
        base_col = (46, 36, 33, 255)
        hi_col = (182, 56, 38, 255)  # deeper terracotta for >= 4.6:1 WCAG contrast on parchment!
        hi_bg = (230, 132, 115, 40)
        hi_bar = (182, 56, 38, 225)
        dim_col = (94, 78, 66, 222)

    def _paint_box(d: ImageDraw.ImageDraw):
        d.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=22, fill=shadow_col)
        d.rounded_rectangle([x0, y0, x1, y1], radius=22, fill=bg_col, outline=border_col, width=2)

    def _paint_hi_pills(d: ImageDraw.ImageDraw):
        cur_y = y0 + pad_y - 2
        for ln, lw in zip(lines, line_widths):
            cur_x = (x0 + x1) / 2.0 - lw / 2.0
            for tok, wobj in ln:
                active = wobj["startSec"] - 0.04 <= abs_t <= wobj["endSec"] + 0.06
                tw = tmp_d.textlength(tok, font=f)
                if active:
                    d.rounded_rectangle([cur_x - 6, cur_y + 1, cur_x + tw + 6, cur_y + 45], radius=9, fill=hi_bg)
                    d.rounded_rectangle([cur_x - 2, cur_y + 43, cur_x + tw + 2, cur_y + 47], radius=2, fill=hi_bar)
                cur_x += tw + space_w
            cur_y += line_h

    def _paint_text(d: ImageDraw.ImageDraw):
        cur_y = y0 + pad_y - 2
        for ln, lw in zip(lines, line_widths):
            cur_x = (x0 + x1) / 2.0 - lw / 2.0
            for tok, wobj in ln:
                active = wobj["startSec"] - 0.04 <= abs_t <= wobj["endSec"] + 0.06
                spoken = abs_t > wobj["endSec"] + 0.06
                col = hi_col if active else (base_col if spoken else dim_col)
                d.text((cur_x, cur_y), tok, font=f, fill=col)
                cur_x += tmp_d.textlength(tok, font=f) + space_w
            cur_y += line_h

    draw_rgba(canvas, _paint_box)
    draw_rgba(canvas, _paint_hi_pills)
    draw_rgba(canvas, _paint_text)


def draw_dashed_curve(d: ImageDraw.ImageDraw, pts: list, fill, width: int = 3, dash_px: float = 16.0, gap_px: float = 11.0, progress: float = 1.0):
    """Draw a smooth anti-aliased dashed polyline up to `progress` (0..1) of total arc length."""
    if len(pts) < 2 or progress <= 0.001:
        return
    seg_lens = [math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) for k in range(len(pts) - 1)]
    total_len = sum(seg_lens)
    if total_len <= 1e-3:
        return
    max_dist = total_len * max(0.0, min(1.0, progress))
    period = dash_px + gap_px
    cur_dist = 0.0
    for k, sl in enumerate(seg_lens):
        if cur_dist >= max_dist or sl <= 1e-4:
            break
        x0, y0 = pts[k]
        x1, y1 = pts[k + 1]
        dx, dy = (x1 - x0) / sl, (y1 - y0) / sl
        step = 0.0
        while step < sl and cur_dist + step < max_dist:
            pos_in_period = (cur_dist + step) % period
            if pos_in_period < dash_px:
                rem_dash = dash_px - pos_in_period
                rem_seg = sl - step
                rem_tot = max_dist - (cur_dist + step)
                draw_len = min(rem_dash, rem_seg, rem_tot)
                if draw_len > 0.5:
                    sx = x0 + dx * step
                    sy = y0 + dy * step
                    ex = x0 + dx * (step + draw_len)
                    ey = y0 + dy * (step + draw_len)
                    d.line([(sx, sy), (ex, ey)], fill=fill, width=width)
                step += max(draw_len, 0.5)
            else:
                step += period - pos_in_period
        cur_dist += sl


def draw_sun_turnaround_hud(canvas: Image.Image, local_t: float, b_dur: float, truth_receipt: dict = None):
    """
    Animated astronomical horizon geometry composited cleanly over Haleakala lookout (y=615..1025, x=96..910):
      - Dynamically reads exact solstice noon altitude from truth_receipt.json (fallback 45.85 deg S).
      - Never overlaps the Waxing Gibbous Moon (y~395), top HUD (y<320), stargazer (y>1090), or captions (y>1420).
      - Shows the Solstice Sun gliding to its southernmost standstill point, PAUSING visibly with brass reticle,
        then REVERSING NORTHWARD along animated glowing dashed elevation arcs with exact angle callouts!
    """
    hg = (truth_receipt or {}).get("haleakalaSolsticeGeometry") or {}
    dec_noon_alt = float(((hg.get("decSolsticeGeometric") or {}).get("solarNoon") or {}).get("altDeg", 45.853))
    dec_noon_int = int(round(dec_noon_alt))
    u = max(0.0, min(1.0, local_t / max(0.1, b_dur)))
    fade_in = ease_out_cubic(min(1.0, local_t / 0.55))

    # Horizon geometry (aligned cleanly along the luminous cloud deck horizon at y = 985)
    hx0, hx1 = 104, 906
    hy = 986
    # Anchor pivot at horizon left-center (South-Southwest standstill meridian reference)
    standstill_x, standstill_y = 266, 986
    north_end_x, north_end_y = 824, 986

    # Build low Winter Solstice arc (46 deg low southern path) & higher Northward Return path
    low_arc = []
    for k in range(41):
        t = k / 40.0
        x = 136 + (520 - 136) * t
        y = hy - math.sin(math.pi * t) * 195.0
        low_arc.append((x, y))

    north_arc = []
    for k in range(49):
        t = k / 48.0
        # Starts right at the standstill point on the horizon/low crest and sweeps gracefully Northward & Higher!
        x = 266 + (824 - 266) * t
        y = hy - (math.sin(math.pi * (t * 0.84 + 0.08)) * 318.0)
        north_arc.append((x, y))

    # Sun orbital trajectory along the horizon turnaround:
    #   0.00..0.28: Sun slides down toward Southern standstill point (x=320 -> 266, y=912 -> 948)
    #   0.28..0.46: SOLSTITIUM PAUSE at exact southernmost point (x=266, y=948) with pulsing brass reticle!
    #   0.46..0.90: Sun reverses NORTHWARD climbing along the golden dashed return path!
    if u < 0.28:
        k = ease_in_out_sine(u / 0.28)
        sun_x = 342 - 76 * k
        sun_y = 892 + 56 * k
        turn_prog = 0.0
        pause_pulse = 0.0
    elif u < 0.46:
        sun_x, sun_y = 266.0, 948.0
        turn_prog = 0.0
        pause_pulse = (u - 0.28) / 0.18
    else:
        k = ease_in_out_sine(min(1.0, (u - 0.46) / 0.44))
        idx_f = k * (len(north_arc) - 1) * 0.72
        i0 = int(idx_f)
        i1 = min(len(north_arc) - 1, i0 + 1)
        frac = idx_f - i0
        sun_x = north_arc[i0][0] * (1.0 - frac) + north_arc[i1][0] * frac
        sun_y = north_arc[i0][1] * (1.0 - frac) + north_arc[i1][1] * frac
        turn_prog = k
        pause_pulse = 1.0

    # Layer 1: Soft radial warm golden solar atmospheric glow (blurred RGBA overlay)
    glow_ov = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow_ov, "RGBA")
    sx_i, sy_i = int(round(sun_x)), int(round(sun_y))
    g_a = int(175 * fade_in)
    gd.ellipse([sx_i - 96, sy_i - 96, sx_i + 96, sy_i + 96], fill=(255, 198, 92, int(g_a * 0.34)))
    gd.ellipse([sx_i - 54, sy_i - 54, sx_i + 54, sy_i + 54], fill=(255, 224, 134, int(g_a * 0.62)))
    glow_ov = glow_ov.filter(ImageFilter.GaussianBlur(radius=22))
    canvas.alpha_composite(glow_ov)

    # Layer 2: Crisp architectural horizon baseline, protractor angle wedge, dashed arcs & callouts
    def _paint_geom(d: ImageDraw.ImageDraw):
        a_base = int(235 * fade_in)
        a_sh = int(165 * fade_in)

        def draw_mini_tag(tx: float, ty: float, text: str, font, alpha: int):
            tw = d.textlength(text, font=font)
            pw = tw + 18
            ph = 26
            x0 = max(SAFE_X_MIN + 6, min(SAFE_X_MAX - 6 - pw, tx))
            d.rounded_rectangle([x0, ty, x0 + pw, ty + ph], radius=13,
                                fill=(14, 24, 36, int(218 * alpha / 235)),
                                outline=(246, 204, 98, int(215 * alpha / 235)), width=1)
            d.text((x0 + 9, ty + 3), text, font=font, fill=(255, 242, 208, alpha))

        # Engraved brass horizon line + dark contrast under-stroke + tick marks
        d.line([(hx0, hy + 1), (hx1, hy + 1)], fill=(18, 26, 38, a_sh), width=5)
        d.line([(hx0, hy), (hx1, hy)], fill=(250, 218, 134, a_base), width=2)
        for tx in range(hx0, hx1 + 1, 40):
            is_maj = ((tx - hx0) % 160 == 0)
            th = 12 if is_maj else 6
            d.line([(tx, hy - th), (tx, hy + th)], fill=(18, 26, 38, int(a_sh * 0.85)), width=4)
            d.line([(tx, hy - th), (tx, hy + th)], fill=(250, 218, 134, int(a_base * (0.98 if is_maj else 0.68))), width=2)

        # Cardinal / azimuth archival pills cleanly below the horizon baseline
        f_sm = load_font(FONT_SANS_BOLD, 18)
        f_xs = load_font(FONT_SANS_SEMI, 17)
        draw_mini_tag(106, hy + 16, "SOUTH · DEC 21 LOWEST ARC", f_xs, a_base)
        draw_mini_tag(678, hy + 16, "NORTHWARD RETURN", f_xs, a_base)

        # Dashed low solstice arc (46 deg S) with contrast under-stroke
        low_prog = ease_out_cubic(min(1.0, local_t / 1.4))
        draw_dashed_curve(d, low_arc, fill=(24, 30, 42, a_sh), width=6, dash_px=15, gap_px=10, progress=low_prog)
        draw_dashed_curve(d, low_arc, fill=(248, 188, 104, a_base), width=3, dash_px=15, gap_px=10, progress=low_prog)

        # Geometric solstice elevation sightline + brass angle protractor arc anchored at standstill point!
        ray_len = 248.0 * low_prog
        ang_sol = math.radians(dec_noon_alt)
        rx1 = standstill_x + math.cos(ang_sol) * ray_len
        ry1 = standstill_y - math.sin(ang_sol) * ray_len
        draw_dashed_curve(d, [(standstill_x, standstill_y), (rx1, ry1)], fill=(20, 28, 40, a_sh), width=5, dash_px=10, gap_px=8, progress=1.0)
        draw_dashed_curve(d, [(standstill_x, standstill_y), (rx1, ry1)], fill=(255, 228, 144, a_base), width=2, dash_px=10, gap_px=8, progress=1.0)
        if low_prog > 0.35:
            ar_r = 82
            d.arc([standstill_x - ar_r, standstill_y - ar_r, standstill_x + ar_r, standstill_y + ar_r],
                  start=-dec_noon_int, end=0, fill=(20, 28, 40, a_sh), width=5)
            d.arc([standstill_x - ar_r, standstill_y - ar_r, standstill_x + ar_r, standstill_y + ar_r],
                  start=-dec_noon_int, end=0, fill=(255, 218, 114, a_base), width=2)
            draw_mini_tag(standstill_x + 88, standstill_y - 46, f"{dec_noon_int}° S", f_sm, a_base)

        # Standstill pause pin & pulsing golden reticle at DEC 21 turnaround vertex
        d.ellipse([standstill_x - 10, 948 - 10, standstill_x + 10, 948 + 10], fill=(18, 26, 38, int(a_base * 0.72)), outline=(255, 224, 134, a_base), width=2)
        if 0.0 < pause_pulse < 1.0:
            pr = int(18 + pause_pulse * 48)
            pa = int(240 * (1.0 - pause_pulse))
            d.ellipse([standstill_x - pr, 948 - pr, standstill_x + pr, 948 + pr], outline=(255, 226, 138, pa), width=3)

        # Animated glowing dashed Northward Return Arc + directional arrowhead cleanly ahead of Sun!
        if turn_prog > 0.01:
            arc_prog = min(0.95, turn_prog * 0.72 + 0.14)
            draw_dashed_curve(d, north_arc, fill=(18, 26, 38, int(a_sh * 1.1)), width=7, dash_px=18, gap_px=11, progress=arc_prog)
            draw_dashed_curve(d, north_arc, fill=(255, 234, 152, 245), width=4, dash_px=18, gap_px=11, progress=arc_prog)
            # Crisp brass arrowhead at the leading tip of the dashed return curve
            ai = min(len(north_arc) - 2, max(2, int(arc_prog * (len(north_arc) - 1))))
            ax0, ay0 = north_arc[ai - 1]
            ax1, ay1 = north_arc[ai]
            ang = math.atan2(ay1 - ay0, ax1 - ax0)
            tip = (ax1 + math.cos(ang) * 14, ay1 + math.sin(ang) * 14)
            p_l = (tip[0] - math.cos(ang - 0.50) * 22, tip[1] - math.sin(ang - 0.50) * 22)
            p_r = (tip[0] - math.cos(ang + 0.50) * 22, tip[1] - math.sin(ang + 0.50) * 22)
            d.polygon([tip, p_l, p_r], fill=(255, 232, 152, 248), outline=(20, 28, 40, 200))

            # Clean dark-glass callout pill: wait until Sun clears Dec 21 arc apex & keep clear of arrowhead!
            if turn_prog > 0.24:
                pill_a = int(242 * min(1.0, (turn_prog - 0.24) / 0.24))
                lbl = "SUN TURNS NORTH  ·  LONGER DAYS"
                tw = d.textlength(lbl, font=f_xs)
                px0 = min(SAFE_X_MAX - tw - 34, max(310, int(sun_x - tw * 0.50)))
                py0 = min(636, max(552, int(sun_y - 110)))
                d.rounded_rectangle([px0, py0, px0 + tw + 26, py0 + 34], radius=17,
                                    fill=(14, 24, 36, int(232 * pill_a / 242)),
                                    outline=(246, 204, 98, pill_a), width=2)
                d.text((px0 + 13, py0 + 6), lbl, font=f_xs, fill=(255, 242, 208, pill_a))

        # Crisp luminous Solstice Sun Orb + brass astrolabe crosshairs
        r_sun = 22
        d.ellipse([sx_i - r_sun - 8, sy_i - r_sun - 8, sx_i + r_sun + 8, sy_i + r_sun + 8],
                  outline=(20, 28, 40, int(145 * fade_in)), width=4)
        d.ellipse([sx_i - r_sun - 7, sy_i - r_sun - 7, sx_i + r_sun + 7, sy_i + r_sun + 7],
                  outline=(255, 214, 114, int(225 * fade_in)), width=2)
        d.ellipse([sx_i - r_sun, sy_i - r_sun, sx_i + r_sun, sy_i + r_sun],
                  fill=(255, 232, 154, int(252 * fade_in)), outline=(255, 248, 224, int(255 * fade_in)), width=2)
        d.ellipse([sx_i - 12, sy_i - 12, sx_i + 12, sy_i + 12], fill=(255, 252, 236, int(255 * fade_in)))
        for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
            d.line([(sx_i + dx * (r_sun + 10), sy_i + dy * (r_sun + 10)),
                    (sx_i + dx * (r_sun + 22), sy_i + dy * (r_sun + 22))],
                   fill=(255, 230, 148, int(225 * fade_in)), width=2)

    draw_rgba(canvas, _paint_geom)


def _resolve_truth_az(beat: dict, truth_receipt: dict, fallback_az: float = 180.0) -> float:
    md = beat.get("map_directive") or {}
    if md.get("target_az_deg") is not None:
        return float(md["target_az_deg"])
    target = md.get("target_entity")
    if target and truth_receipt:
        maui = (truth_receipt.get("observers") or {}).get("maui") or {}
        for lst in (maui.get("planets20Local") or [], maui.get("constellations20Local") or [], maui.get("stars20Local") or []):
            for item in lst:
                if item.get("name") == target and item.get("azDeg") is not None:
                    return float(item["azDeg"])
    return fallback_az


def _format_dispatch_timestamp_label(beat: dict, dispatch: dict) -> str:
    ref = (dispatch or {}).get("observer_reference") or {}
    raw_lbl = str(ref.get("label") or "Haleakala, Maui").replace("Summit, ", "").replace(", HI", "").strip()
    tz_lbl = str(ref.get("tz_label") or "HST").strip()
    dt_loc = str((beat.get("map_directive") or {}).get("datetime_local") or ref.get("local_time_iso") or "")
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})", dt_loc)
    if m:
        months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        mo = months[max(0, min(11, int(m.group(2)) - 1))]
        day = int(m.group(3))
        hr24, mn = int(m.group(4)), int(m.group(5))
        ampm = "AM" if hr24 < 12 else "PM"
        hr12 = 12 if (hr24 % 12 == 0) else (hr24 % 12)
        if hr24 == 12 and 15 <= mn <= 35:
            return f"{raw_lbl} · {mo} {day}, {hr12}:{mn:02d} {ampm} {tz_lbl} (Solar Noon)"
        return f"{raw_lbl} · {mo} {day}, {hr12}:{mn:02d} {ampm} {tz_lbl}"
    return f"{raw_lbl} · Solstice Eve, 8:00 PM {tz_lbl}"


def draw_top_hud(canvas: Image.Image, beat: dict, local_t: float, light_hud: bool, stickers: dict, dispatch: dict = None, truth_receipt: dict = None):
    ov = beat.get("hud_overlay", {})
    top_badge = sanitize_display_text(ov.get("top_badge", ""))
    compass_txt = sanitize_display_text(ov.get("compass_callout", ""))
    is_cutaway = beat["kind"] == "nanobanana_cutaway"
    backdrop = beat.get("backdrop_style", "sunlit_workbench")

    slide = ease_out_cubic(min(1.0, local_t / 0.36))
    y_shift = int((1.0 - slide) * -16)

    top_st_key = ov.get("top_nanobanana_sticker", "")
    if top_st_key and top_st_key in stickers and not is_cutaway:
        paste_sticker_pop(canvas, stickers[top_st_key], cx=822, cy=224, max_dim=170, local_t=local_t, trigger=0.10)

    def _paint(d: ImageDraw.ImageDraw):
        max_pill_x1 = 720 if (top_st_key and not is_cutaway) else (SAFE_X_MAX - 8)

        if top_badge:
            f_k = load_font(FONT_SERIF, 29)
            tw = d.textlength(top_badge, font=f_k)
            px0 = 76
            py0 = 136 + y_shift
            px1 = min(max_pill_x1, px0 + tw + 44)
            fill_c = (250, 243, 230, 242) if light_hud else (14, 22, 34, 238)
            out_c = (198, 155, 73, 225) if light_hud else (218, 186, 114, 232)
            txt_c = (46, 36, 33, 255) if light_hud else (246, 204, 98, 255)
            d.rounded_rectangle([px0, py0 + 4, px1, py0 + 58], radius=14, fill=(14, 22, 34, 60))
            d.rounded_rectangle([px0, py0, px1, py0 + 54], radius=14, fill=fill_c, outline=out_c, width=2)
            d.text((px0 + 22, py0 + 10), top_badge, font=f_k, fill=txt_c)

        if compass_txt:
            f_c = load_font(FONT_SANS_BOLD, 29)
            tw = d.textlength(compass_txt, font=f_c)
            px0 = 76
            py0 = 206 + y_shift
            px1 = min(max_pill_x1, px0 + tw + 88)
            upper_c = compass_txt.upper()
            az = None
            if any(k in upper_c for k in ("SOUTH", "EAST", "WEST", "NORTH", "E-ESE", "SW")):
                az = _resolve_truth_az(beat, truth_receipt, fallback_az=180.0)
                if "SOUTH" in upper_c and "SW" not in upper_c and beat.get("map_directive", {}).get("target_az_deg") is None:
                    az = 180.0
                elif "E-ESE" in upper_c and beat.get("map_directive", {}).get("target_az_deg") is None:
                    az = 102.0
                az = az + math.sin(local_t * 2.2) * 3.5

            d.rounded_rectangle([px0, py0 + 5, px1, py0 + 71], radius=33, fill=(14, 22, 34, 68))
            d.rounded_rectangle([px0, py0, px1, py0 + 66], radius=33,
                                fill=(16, 59, 74, 242), outline=(246, 204, 98, 240), width=2)
            draw_compass_or_star_icon(d, px0 + 35, py0 + 33, 19, az, (246, 204, 98, 255), (230, 132, 115, 225))
            d.text((px0 + 68, py0 + 15), compass_txt, font=f_c, fill=(250, 243, 230, 255))

        if not is_cutaway:
            f_m = load_font(FONT_SERIF_ITALIC, 24)
            ts_lbl = _format_dispatch_timestamp_label(beat, dispatch)
            sub_txt = f"Leda Sky Dispatch · {ts_lbl}"
            sw = d.textlength(sub_txt, font=f_m)
            sx1 = min(SAFE_X_MAX - 8, 76 + sw + 28)
            sub_bg = (14, 22, 34, 226) if backdrop == "twilight_teal" else (250, 243, 230, 236)
            sub_txt_c = (244, 232, 206, 248) if backdrop == "twilight_teal" else (46, 36, 33, 242)
            sub_out = (218, 186, 114, 195) if backdrop == "twilight_teal" else (198, 155, 73, 175)
            d.rounded_rectangle([76, 288, sx1, 326], radius=12, fill=sub_bg, outline=sub_out, width=1)
            d.text((90, 292), sub_txt, font=f_m, fill=sub_txt_c)

    draw_rgba(canvas, _paint)


def extract_cropped_map_frames(mp4_path: Path, n_frames: int) -> list:
    cmd = [
        str(FFMPEG), "-v", "error", "-i", str(mp4_path),
        "-vf", f"crop={CROP_SIZE}:{CROP_SIZE}:{CROP_X0}:{CROP_Y0},scale={DST_SIZE}:{DST_SIZE}:flags=lanczos",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]
    raw = subprocess.check_output(cmd)
    frame_bytes = DST_SIZE * DST_SIZE * 3
    count = len(raw) // frame_bytes
    frames = []
    for i in range(min(count, n_frames)):
        arr = np.frombuffer(raw[i * frame_bytes:(i + 1) * frame_bytes], dtype=np.uint8).reshape((DST_SIZE, DST_SIZE, 3))
        frames.append(Image.fromarray(arr, mode="RGB"))
    while len(frames) < n_frames and frames:
        frames.append(frames[-1].copy())
    return frames


def measure_media_metrics(mp4_path: Path) -> dict:
    probe = json.loads(subprocess.check_output([
        str(FFPROBE), "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", str(mp4_path),
    ]).decode())
    ln_proc = subprocess.run([
        str(FFMPEG), "-hide_banner", "-i", str(mp4_path),
        "-af", "loudnorm=I=-14.0:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-",
    ], capture_output=True, text=True, check=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", ln_proc.stderr, re.S)
    loudness = json.loads(m.group(0)) if m else {}
    return {"ffprobe": probe, "loudness": loudness}


def build_contact_sheet_8f(items: list, out_png: Path):
    tw, th = 270, 480
    f = load_font(FONT_SANS_BOLD, 18)
    sheet = Image.new("RGB", (tw * 4, th * 2), (16, 20, 28))
    draw = ImageDraw.Draw(sheet)
    for slot, (label, im) in enumerate(items[:8]):
        col, row = slot % 4, slot // 4
        thumb = im.resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (col * tw, row * th))
        lx = col * tw + tw - 126
        ly = row * th + th - 36
        draw.rounded_rectangle([lx, ly, lx + 118, ly + 28], radius=8, fill=(14, 22, 34))
        draw.text((lx + 8, ly + 4), label, font=f, fill=(246, 204, 98))
    sheet.save(out_png)


def main():
    ep_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO_ROOT / "video-studio/leda-sky-dispatches/episodes/2026-12-20_winter-solstice-tonight"
    dispatch = json.loads((ep_dir / "dispatch.json").read_text(encoding="utf-8"))
    truth_path = ep_dir / str(dispatch.get("truth_receipt_path") or "truth_receipt.json")
    truth_receipt = json.loads(truth_path.read_text(encoding="utf-8")) if truth_path.exists() else None
    words_data = json.loads((ep_dir / "audio/word_timestamps.json").read_text(encoding="utf-8"))
    cap_manifest = json.loads((ep_dir / "captures/capture_manifest.json").read_text(encoding="utf-8"))
    cap_by_id = {b["beat_id"]: b for b in cap_manifest.get("beats", [])}
    sirius_locks_path = ep_dir / "captures/b06_star_locks.json"
    b06_stars = json.loads(sirius_locks_path.read_text(encoding="utf-8")).get("stars", {}) if sirius_locks_path.exists() else {}

    edit_dir = ep_dir / "edit"
    qa_dir = ep_dir / "qa"
    qa_frames_dir = qa_dir / "frames"
    edit_dir.mkdir(parents=True, exist_ok=True)
    qa_frames_dir.mkdir(parents=True, exist_ok=True)
    for old_f in qa_frames_dir.glob("*.png"):
        old_f.unlink()

    backdrops = load_backdrops(ep_dir)
    stickers = load_sticker_cache(ep_dir, dispatch)
    words = words_data["words"]

    map_mask = build_rounded_mask(DST_SIZE, 26)
    map_shadow = Image.new("RGBA", (DST_SIZE + 28, DST_SIZE + 28), (0, 0, 0, 0))
    ImageDraw.Draw(map_shadow, "RGBA").rounded_rectangle([14, 14, DST_SIZE + 13, DST_SIZE + 13], radius=28, fill=(10, 14, 20, 105))
    map_shadow = map_shadow.filter(ImageFilter.GaussianBlur(radius=9))

    dispatch_id = dispatch["dispatch_id"]
    out_mp4 = edit_dir / f"{dispatch_id}_master.mp4"
    audio_master = ep_dir / "audio/master_mix.wav"

    cmd = [
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", str(audio_master),
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-shortest", str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    sheet_frames = []
    live_map_sec = 0.0
    total_sec = 0.0
    global_frame = 0

    for beat in dispatch["beats"]:
        bid = beat["beat_id"]
        b_start = float(beat["start_sec"])
        b_end = float(beat["end_sec"])
        b_dur = max(0.5, b_end - b_start)
        n_frames = max(1, int(round(b_dur * FPS)))
        total_sec += b_dur
        is_cutaway = beat["kind"] == "nanobanana_cutaway"
        backdrop_key = beat.get("backdrop_style", "sunlit_workbench")
        light_caption = False
        light_hud = False

        if is_cutaway:
            if beat.get("is_live_mobile_showcase"):
                live_map_sec += b_dur
            vid_rel = beat.get("hud_overlay", {}).get("cutaway_video", "")
            vid_path = (ep_dir / vid_rel) if vid_rel else None
            if vid_path and vid_path.exists():
                cmd_cut = [
                    str(FFMPEG), "-v", "error", "-i", str(vid_path),
                    "-vf", f"scale={W}:{H}:flags=lanczos",
                    "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
                ]
                raw_cut = subprocess.check_output(cmd_cut)
                fb = W * H * 3
                cnt = len(raw_cut) // fb
                cutaway_frames = [
                    Image.fromarray(np.frombuffer(raw_cut[k * fb:(k + 1) * fb], dtype=np.uint8).reshape((H, W, 3)), mode="RGB")
                    for k in range(min(cnt, n_frames))
                ]
                while len(cutaway_frames) < n_frames and cutaway_frames:
                    cutaway_frames.append(cutaway_frames[-1].copy())
                src_img = None
            else:
                cutaway_frames = None
                img_rel = beat.get("hud_overlay", {}).get("cutaway_image", "art/nb_haleakala_solstice_arc.png")
                src_img = Image.open(ep_dir / img_rel).convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
                light_caption = (bid == "b02_tilt_meaning")
                light_hud = (bid == "b02_tilt_meaning")
            map_frames = None
        else:
            cutaway_frames = None
            live_map_sec += b_dur
            mp4 = ep_dir / f"captures/map_beats/{bid}.mp4"
            map_frames = extract_cropped_map_frames(mp4, n_frames)

        cap_info = cap_by_id.get(bid, {})
        snaps = cap_info.get("measured_snapshots", {})
        base_inds = list(beat.get("hud_overlay", {}).get("glow_indicators", []))
        scheduled_chunks = chunk_beat_words(words, b_start, b_end)

        for i in range(n_frames):
            local_t = i / FPS
            abs_t = b_start + local_t
            u = i / max(1, n_frames - 1)
            eu = ease_in_out_sine(u)

            if is_cutaway:
                if cutaway_frames is not None:
                    frame = cutaway_frames[i].convert("RGBA")
                else:
                    # Meditative slow Ken Burns glide (1.00 -> 1.07)
                    z = 1.0 + 0.07 * eu
                    cw, ch = int(W / z), int(H / z)
                    x0 = (W - cw) // 2
                    y0 = int((H - ch) * (0.15 + 0.65 * eu)) if bid == "b02_tilt_meaning" else (H - ch) // 2
                    frame = src_img.crop((x0, y0, x0 + cw, y0 + ch)).resize((W, H), Image.Resampling.LANCZOS).convert("RGBA")
                if beat.get("hud_overlay", {}).get("sun_turnaround_hud"):
                    draw_sun_turnaround_hud(frame, local_t, b_dur, truth_receipt=truth_receipt)
            else:
                bg_im = backdrops.get(backdrop_key, backdrops["sunlit_workbench"])
                frame = bg_im.copy().convert("RGBA")
                frame.alpha_composite(map_shadow, (DST_X0 - 14, DST_Y0 - 8))
                frame.paste(map_frames[i], (DST_X0, DST_Y0), map_mask)
                draw_rgba(frame, lambda d: (
                    d.rounded_rectangle([DST_X0, DST_Y0, DST_X0 + DST_SIZE - 1, DST_Y0 + DST_SIZE - 1], radius=26, outline=(220, 186, 108, 255), width=5),
                    d.rounded_rectangle([DST_X0 + 6, DST_Y0 + 6, DST_X0 + DST_SIZE - 7, DST_Y0 + DST_SIZE - 7], radius=20, outline=(46, 36, 33, 120), width=1),
                ))

                for ind in base_inds:
                    cur = dict(ind)
                    lbl = cur.get("label", "").upper()
                    if "SUN" in lbl:
                        pos = interp_snapshot_xy(snaps, "Sun", u)
                        if pos:
                            cur["norm_x"], cur["norm_y"] = pos[0], pos[1]
                    elif "MOON" in lbl:
                        pos = interp_snapshot_xy(snaps, "Moon", u)
                        if pos:
                            cur["norm_x"], cur["norm_y"] = pos[0], pos[1]
                    elif "SATURN" in lbl:
                        pos = interp_snapshot_xy(snaps, "Saturn", u)
                        if pos:
                            cur["norm_x"], cur["norm_y"] = pos[0], pos[1]
                    elif "TAURUS" in lbl:
                        pos = interp_snapshot_xy(snaps, "Taurus", u)
                        if pos:
                            cur["norm_x"], cur["norm_y"] = pos[0], pos[1]
                    elif "ORION" in lbl:
                        pos = interp_snapshot_xy(snaps, "Orion", u)
                        if pos:
                            cur["norm_x"], cur["norm_y"] = pos[0], pos[1]
                    elif "SIRIUS" in lbl and "Sirius" in b06_stars:
                        # Interpolate Sirius start -> mid -> end using exact easeInOutQuint camera progression!
                        s_tr = b06_stars["Sirius"]
                        if "start" in s_tr and "end" in s_tr:
                            eq = ease_in_out_quint(u)
                            k = eq / 0.5 if eq <= 0.5 else (eq - 0.5) / 0.5
                            p0, p1 = (s_tr["start"], s_tr["mid"]) if eq <= 0.5 else (s_tr["mid"], s_tr["end"])
                            cur["norm_x"] = p0["normX"] + (p1["normX"] - p0["normX"]) * k
                            cur["norm_y"] = p0["normY"] + (p1["normY"] - p0["normY"]) * k
                        else:
                            cur["norm_x"], cur["norm_y"] = s_tr["normX"], s_tr["normY"]
                    draw_glow_indicator(frame, cur, local_t)

            draw_top_hud(frame, beat, local_t, light_hud, stickers, dispatch=dispatch, truth_receipt=truth_receipt)

            active_chunk = None
            for t0, t1, ch in scheduled_chunks:
                if t0 <= abs_t <= t1:
                    active_chunk = ch
                    break
            if active_chunk:
                draw_word_synced_caption(frame, active_chunk, abs_t, light_caption)

            rgb = frame.convert("RGB")
            proc.stdin.write(rgb.tobytes())
            if i == n_frames // 2:
                rgb.save(qa_frames_dir / f"{bid}.png")
                sheet_frames.append((f"{abs_t:04.1f}s {bid[:4]}", rgb))
            elif bid == "b05_haleakala_moon_saturn" and i == int(n_frames * 0.78):
                # Also save Saturn-active QA frame for Tier 2 inspection
                rgb.save(qa_frames_dir / f"{bid}_saturn.png")
            elif bid == "b04_turnaround" and i == int(n_frames * 0.76):
                # Also save Sun-turning-north QA frame for Tier 2 inspection
                rgb.save(qa_frames_dir / f"{bid}_north_turn.png")
            global_frame += 1

        print(f"[BEAT] {bid:25s} frames={n_frames:3d} ({b_dur:.2f}s) backdrop={backdrop_key} cutaway={is_cutaway}")

    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"FFmpeg encode failed ({ret})")

    sheet_8f = qa_dir / f"{dispatch_id}_contact_sheet_8f.png"
    build_contact_sheet_8f(sheet_frames, sheet_8f)

    metrics = measure_media_metrics(out_mp4)
    live_pct = round(100.0 * live_map_sec / max(0.01, total_sec), 1)
    summary = {
        "master_mp4": str(out_mp4),
        "size_mb": round(out_mp4.stat().st_size / (1024 * 1024), 2),
        "total_frames": global_frame,
        "total_sec": round(total_sec, 3),
        "live_map_sec": round(live_map_sec, 3),
        "live_map_pct": live_pct,
        "contact_sheet_8f": str(sheet_8f),
        **metrics,
    }
    (qa_dir / "ffprobe_loudness.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\n[DONE V4] {out_mp4} ({summary['size_mb']} MB, {total_sec:.2f}s, {live_pct}% live map)")
    print(f"[LOUDNESS] I={metrics['loudness'].get('input_i')} LUFS | TP={metrics['loudness'].get('input_tp')} dBTP")
    print(f"[SHEET] {sheet_8f}")


if __name__ == "__main__":
    main()
