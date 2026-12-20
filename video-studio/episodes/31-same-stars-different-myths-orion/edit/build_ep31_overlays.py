#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 31 ("One Constellation, Five Civilizations: How the World Saw Orion Differently"),
locked to Pathfindr Celestial Story Studio's Batch 5 zero-defect museum typography & safe zones:
  - Font: 100% Unified Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO Avenir Next, ZERO DejaVu Sans, ZERO tofu boxes!
    Verified full glyph support for Hawaiʻi (U+02BB), Ke Kā o Makaliʻi (ā + ʻ), and Shēn (ē).
  - Top Plaques: Opaque dark-twilight gold/cyan-bezeled plaques strictly in y = 116..248 (`cy=182`, `CH=132`, inside `115..249`).
  - Beat 02b / 04b / 05a Precision 2x PIL Hairline Callouts pixel-locked to uncropped 1.0x Blender GP Orion (`ep31_gp_orion_five_cultures.mp4`):
      1) `ORION · THE GIANT HUNTER` with champagne-gold hairlines & micro-pills (`BETELGEUSE`, `BELLATRIX`) locked to shoulders `(420, 773)` & `(679, 792)`
      2) `SIRIUS · THE BLAZING ARROW` with coral-gold hairline locked straight up to Sirius `(307, 1140)`
      3) `SHĒN · 3 ROYAL GENERALS` with 3 precision gold hairlines locked straight down to Orion's 3 belt stars `(504, 973)`, `(560, 953)`, `(615, 927)`
  - Beat 04a & 06b Elastic True-RGBA Medallion Pop-Ins (`popin_mrigashira_deer_seal.png` & `popin_hawaii_bailer_seal.png`) with golden halo & EB Garamond nameplate.
  - Beat 07 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · FIVE ANCIENT SKIES`) + champagne-gold double neatline.
  - 20 2x-Supersampled Word-Exact Captions strictly inside y = 1480..1610 (`y_center=1545`, 2 lines max).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP31_DIR = STUDIO_DIR / "episodes" / "31-same-stars-different-myths-orion"
OVERLAYS_DIR = EP31_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"

W, H = 1080, 1920


def load_serif(size: int, weight: int = 500, italic: bool = False) -> ImageFont.FreeTypeFont:
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    f = ImageFont.truetype(str(p), size)
    try:
        f.set_variation_by_axes([max(400, min(800, int(weight)))])
    except Exception:
        pass
    return f


def tracked_text_width(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, tracking: float) -> float:
    widths = [draw.textlength(" ", font=font) * 1.05 if ch == " " else draw.textlength(ch, font=font) for ch in text]
    return sum(widths) + tracking * max(0, len(text) - 1)


def draw_tracked_text(
    draw: ImageDraw.ImageDraw,
    center_x: float,
    center_y: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple,
    tracking: float = 1.6,
):
    """Draw horizontally centered, vertically centered tracked text."""
    widths = []
    for ch in text:
        if ch == " ":
            widths.append(draw.textlength(" ", font=font) * 1.05)
        else:
            widths.append(draw.textlength(ch, font=font))
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    bb_ref = draw.textbbox((0, 0), "HY", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    x = center_x - total_w / 2.0
    y = center_y - ref_h / 2.0 - bb_ref[1]
    for ch, w in zip(text, widths):
        if ch != " ":
            draw.text((x, y), ch, font=font, fill=fill)
        x += w + tracking


def render_top_plaque(line1: str, line2: str, accent: str = "gold") -> Image.Image:
    """
    2x-supersampled opaque dark-twilight gold/cyan-bezeled top header plaque (`780x132` px RGBA).
    When centered at `(540, 182)`, spans `y = 116..248` — strictly inside `y = 115..249`!
    """
    S = 2
    CW, CH = 780, 132
    cw, ch = CW * S, CH * S
    x0, y0 = int(12 * S), int(6 * S)
    x1, y1 = cw - int(12 * S), ch - int(6 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Deep twilight drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(2, 6, 14, 148),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    # Opaque dark-twilight body + gold or cyan double bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 250))

    if accent == "cyan":
        outer_bd = (130, 214, 236, 250)
        line1_col = (248, 244, 232, 255)
        line2_col = (158, 226, 246, 255)
        rule_col = (130, 214, 236, 175)
    else:
        outer_bd = (214, 176, 94, 252)
        line1_col = (252, 224, 138, 255)
        line2_col = (246, 238, 222, 255)
        rule_col = (214, 176, 94, 185)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=outer_bd, width=int(2.4 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(244, 228, 186, 88),
        width=int(1.0 * S),
    )

    # 4 engraved brass corner studs
    sr = int(2.4 * S)
    for sx in (x0 + int(16 * S), x1 - int(16 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=outer_bd)

    # Line 1: Bold EB Garamond tracked uppercase title
    sz1 = 33 if len(line1) <= 24 else 29
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(39 * S), line1, f1, line1_col, tracking=2.0 * S)

    # Hairline divider + center diamond
    div_y = y0 + int(69 * S)
    cd.line([(cx - int(185 * S), div_y), (cx - int(11 * S), div_y)], fill=rule_col, width=int(1.2 * S))
    cd.line([(cx + int(11 * S), div_y), (cx + int(185 * S), div_y)], fill=rule_col, width=int(1.2 * S))
    dr = int(3.8 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=outer_bd)

    # Line 2: Crisp EB Garamond italic subtitle
    sz2 = 24 if len(line2) <= 42 else 22
    f2 = load_serif(int(sz2 * S), weight=550, italic=True)
    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(94 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=line2_col)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def _draw_beacon_dot(canvas: Image.Image, x: float, y: float, rgb: tuple, S: int):
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r_g = int(10 * S)
    gd.ellipse([x - r_g, y - r_g, x + r_g, y + r_g], fill=(*rgb, 120))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    r_o = int(5.2 * S)
    r_i = int(2.6 * S)
    d.ellipse([x - r_o, y - r_o, x + r_o, y + r_o], fill=(*rgb, 245))
    d.ellipse([x - r_i, y - r_i, x + r_i, y + r_i], fill=(255, 252, 242, 255))


def _draw_hairline_pill(
    canvas: Image.Image,
    cx: float,
    cy: float,
    text: str,
    accent_rgb: tuple,
    text_rgba: tuple,
    S: int,
    font_size: int = 23,
    tracking: float = 1.4,
    pad_x: int = 34,
    pill_h: int = 66,
):
    """Draw a 2x-supersampled museum dark-twilight pill centered at (cx, cy) and return (x0, y0, x1, y1)."""
    d_tmp = ImageDraw.Draw(canvas)
    f = load_serif(int(font_size * S), weight=750, italic=False)
    tw = tracked_text_width(d_tmp, text, f, tracking * S)
    pw = min(canvas.width - int(72 * S), tw + int(pad_x * 2 * S))
    ph = int(pill_h * S)
    x0 = cx - pw / 2.0
    y0 = cy - ph / 2.0
    x1 = cx + pw / 2.0
    y1 = cy + ph / 2.0
    rad = int(20 * S)

    shad = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(2, 6, 14, 160))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(shad)

    card = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 246), outline=(*accent_rgb, 248), width=int(2.2 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 240, 212, 76),
        width=int(1.0 * S),
    )
    draw_tracked_text(cd, cx, cy, text, f, text_rgba, tracking=tracking * S)
    canvas.alpha_composite(card)
    return x0, y0, x1, y1


def draw_clean_polyline(
    canvas: Image.Image,
    pts: list,
    stroke_rgba: tuple,
    width_px: float,
    S: int,
    shadow_rgba: tuple = None,
    shadow_extra_px: float = 2.8,
):
    """
    Draw a razor-clean 2x-supersampled polyline with circular elbow-join discs (zero miter gaps)
    and an optional dark-twilight halo backing stroke for unmistakable contrast over bright surfaces.
    """
    d = ImageDraw.Draw(canvas)

    def _stroke(col, w_px):
        w_s = max(1, int(round(w_px * S)))
        r = w_s / 2.0
        for p0, p1 in zip(pts[:-1], pts[1:]):
            d.line([p0, p1], fill=col, width=w_s)
        for px, py in pts[1:-1]:
            d.ellipse([px - r, py - r, px + r, py + r], fill=col)

    if shadow_rgba is not None:
        _stroke(shadow_rgba, width_px + shadow_extra_px)
    _stroke(stroke_rgba, width_px)


def render_gp_callout_betelgeuse_orion() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 02b (Ancient Greece · Orion):
    `ORION · THE GIANT HUNTER` at y=505 with dual champagne-gold hairlines & micro-pills (`BETELGEUSE`, `BELLATRIX`)
    pointing straight down to Betelgeuse `(420, 773)` and Bellatrix `(679, 792)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (232, 194, 108)
    coral_gold = (242, 174, 118)
    line_col = (232, 194, 108, 228)

    pill_cx = 540 * S
    pill_cy = 505 * S
    # Start 6px inside the pill bottom so drawing the pill ON TOP guarantees zero gap
    pill_join_y = (505 + 33 - 6) * S

    # Exact measured shoulders during src 0.25..2.50s:
    # Betelgeuse (golden-orange): (420, 773) -> stop cleanly above halo at y=734
    # Bellatrix (blue-white):     (679, 792) -> stop cleanly above halo at y=754
    shoulders = [
        (420, 734, "BETELGEUSE", coral_gold),
        (679, 754, "BELLATRIX", gold),
    ]
    for sx, sy_tip, label, col in shoulders:
        draw_clean_polyline(canvas, [(sx * S, pill_join_y), (sx * S, sy_tip * S)], line_col, 1.8, S)

    for sx, sy_tip, label, col in shoulders:
        _draw_beacon_dot(canvas, sx * S, sy_tip * S, col, S)
        _draw_hairline_pill(
            canvas,
            sx * S,
            634 * S,
            label,
            accent_rgb=col,
            text_rgba=(252, 236, 188, 255),
            S=S,
            font_size=17,
            tracking=1.2,
            pad_x=16,
            pill_h=36,
        )

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "ORION  ·  THE GIANT HUNTER",
        accent_rgb=gold,
        text_rgba=(252, 228, 152, 255),
        S=S,
        font_size=23,
        tracking=1.3,
        pad_x=34,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_sirius_arrow() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 04b (Vedic India · Pierced by Sirius):
    `SIRIUS  ·  THE BLAZING ARROW` at y=1345 (cleanly on turntable pedestal, >100px above captions)
    with a crisp dark-haloed 2.4px terracotta-coral architectural elbow rising squarely from inside the
    pill's flat top edge `(375, 1312)` via a 45-deg bend at `(307, 1244)` straight up to Sirius `(307, 1182)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    coral = (238, 138, 110)
    line_col = (244, 148, 120, 248)
    shadow_col = (10, 18, 32, 210)

    pill_cx = 540 * S
    pill_cy = 1345 * S

    # Start squarely inside the pill's flat top border (well right of the x0~311 rounded corner),
    # route 45-deg architectural chamfer to x=307, then rise vertically to beacon dot below Sirius (307, 1140).
    pts = [
        (385 * S, 1322 * S),  # tucked 10px inside pill top edge -> clipped seamlessly when pill draws on top
        (307 * S, 1244 * S),  # crisp 45-degree elbow with circular join disc
        (307 * S, 1182 * S),  # directly below Sirius glow halo
    ]
    draw_clean_polyline(
        canvas,
        pts,
        stroke_rgba=line_col,
        width_px=2.4,
        S=S,
        shadow_rgba=shadow_col,
        shadow_extra_px=3.0,
    )
    _draw_beacon_dot(canvas, 307 * S, 1182 * S, coral, S)

    # Draw pill ON TOP of polyline start so join is 100% seamless with zero floating gap!
    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "SIRIUS  ·  THE BLAZING ARROW",
        accent_rgb=coral,
        text_rgba=(255, 232, 220, 255),
        S=S,
        font_size=23,
        tracking=1.3,
        pad_x=34,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_shen_generals() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 05a (Ancient China · Shēn):
    `SHĒN  ·  3 ROYAL GENERALS` at y=580 with THREE precision cyan/gold hairlines descending straight
    to the exact measured 3 belt stars `(504, 973)`, `(560, 953)`, `(615, 927)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    cyan = (130, 218, 242)
    gold = (236, 200, 112)
    line_col = (142, 224, 246, 228)

    pill_cx = 540 * S
    pill_cy = 580 * S
    # Start 6px inside pill bottom so drawing pill ON TOP guarantees zero gap
    pill_join_y = (580 + 33 - 6) * S

    # Exact measured 3 belt stars during src 3.14..4.96s:
    # Alnitak: (504, 973) -> tip at y=944
    # Alnilam: (560, 953) -> tip at y=924
    # Mintaka: (615, 927) -> tip at y=898
    belt_stars = [
        (504, 944),
        (560, 924),
        (615, 898),
    ]
    for bx, by_tip in belt_stars:
        draw_clean_polyline(canvas, [(bx * S, pill_join_y), (bx * S, by_tip * S)], line_col, 1.7, S)
    for bx, by_tip in belt_stars:
        _draw_beacon_dot(canvas, bx * S, by_tip * S, gold, S)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "SHĒN  ·  3 ROYAL GENERALS",
        accent_rgb=cyan,
        text_rgba=(236, 248, 255, 255),
        S=S,
        font_size=23,
        tracking=1.3,
        pad_x=34,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_icon_popin_card(
    icon_path: Path,
    max_w_px: int,
    max_h_px: int,
    pill_title: str,
    pill_sub: str,
    dark_bg: bool = True,
    pill_w_px: int = None,
) -> Image.Image:
    """
    2x-supersampled transparent RGBA watercolor medallion pop-in card (Mrigashira Deer / Ke Kā o Makaliʻi Bailer)
    with clean alpha-fringe trim, luminous golden halo, and crisp opaque EB Garamond nameplate underneath.
    """
    S = 2
    src = Image.open(icon_path).convert("RGBA")
    arr = np.array(src)
    arr[..., 3] = np.where(arr[..., 3] <= 10, 0, arr[..., 3])
    src = Image.fromarray(arr)
    ys, xs = np.where(arr[..., 3] > 20)
    src = src.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    scale = min((max_w_px * S) / float(src.width), (max_h_px * S) / float(src.height))
    iw = max(2, int(round(src.width * scale)))
    ih = max(2, int(round(src.height * scale)))
    scaled = src.resize((iw, ih), Image.Resampling.LANCZOS)

    pad = int(20 * S)
    pill_h = int(96 * S)
    pill_w = int(pill_w_px * S) if pill_w_px else max(int(560 * S), min(int(720 * S), iw + int(120 * S)))
    cw = max(iw, pill_w) + pad * 2
    ch = ih + pill_h + pad * 2 + int(12 * S)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    ix = (cw - iw) // 2
    iy = pad

    alpha = scaled.split()[3]
    if dark_bg:
        halo = Image.new("RGBA", scaled.size, (248, 214, 128, 0))
        halo.putalpha(alpha.point(lambda p: int(p * 0.44)))
        hl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        hl.alpha_composite(halo, (ix, iy))
        hl = hl.filter(ImageFilter.GaussianBlur(radius=14 * S))
        canvas.alpha_composite(hl)
    else:
        shad = Image.new("RGBA", scaled.size, (38, 28, 22, 0))
        shad.putalpha(alpha.point(lambda p: int(p * 0.36)))
        sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        sl.alpha_composite(shad, (ix + int(8 * S), iy + int(12 * S)))
        sl = sl.filter(ImageFilter.GaussianBlur(radius=12 * S))
        canvas.alpha_composite(sl)

    canvas.alpha_composite(scaled, (ix, iy))

    px0 = (cw - pill_w) // 2
    py0 = iy + ih + int(8 * S)
    px1 = px0 + pill_w
    py1 = py0 + pill_h - int(6 * S)
    cx = cw // 2
    rad = int(18 * S)

    p_shad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(p_shad)
    psd.rounded_rectangle([px0 + int(4 * S), py0 + int(6 * S), px1 + int(4 * S), py1 + int(6 * S)], radius=rad, fill=(4, 10, 20, 145))
    p_shad = p_shad.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(p_shad)

    pl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=(10, 18, 32, 248), outline=(214, 176, 94, 250), width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 236, 198, 82),
        width=int(1.0 * S),
    )

    sz1 = 24 if len(pill_title) > 26 else 26
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int(30 * S), pill_title, f1, (252, 224, 138, 255), tracking=1.4 * S)

    f2 = load_serif(int(21 * S), weight=550, italic=True)
    w2 = pd.textlength(pill_sub, font=f2)
    bb2 = pd.textbbox((0, 0), pill_sub, font=f2)
    h2 = bb2[3] - bb2[1]
    pd.text((cx - w2 / 2.0, py0 + int(62 * S) - h2 / 2.0 - bb2[1]), pill_sub, font=f2, fill=(246, 238, 222, 250))

    canvas.alpha_composite(pl)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def draw_highlighted_line(draw, x_center, y_top, line_text, highlight, font, base_col, hi_col):
    total_w = draw.textlength(line_text, font=font)
    x = x_center - total_w / 2.0
    if highlight and highlight in line_text:
        idx = line_text.index(highlight)
        parts = [
            (line_text[:idx], base_col),
            (highlight, hi_col),
            (line_text[idx + len(highlight):], base_col),
        ]
    else:
        parts = [(line_text, base_col)]
    for seg, col in parts:
        if not seg:
            continue
        draw.text((x, y_top), seg, font=font, fill=col)
        x += draw.textlength(seg, font=font)


def render_caption_png(out_path: Path, lines, highlight: str, theme: str, y_center: int = 1545) -> Path:
    """
    2x-supersampled high-contrast EB Garamond editorial caption pill locked STRICTLY inside y = 1480..1610!
    2 lines max (`box_h <= 120px` -> `y = 1485..1605`!). ZERO DejaVu Sans, ZERO Avenir Next!
    """
    S = 2
    img_hi = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img_hi)
    font = load_serif(44 * S, weight=700, italic=False)

    line_h = 46 * S
    pad_x, pad_y = 34 * S, 16 * S
    widths = [draw.textlength(ln, font=font) for ln in lines]
    if max(widths) > (W - 150) * S:
        font = load_serif(40 * S, weight=700, italic=False)
        widths = [draw.textlength(ln, font=font) for ln in lines]

    box_w = min((W - 84) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 4 * S

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1482.0 * S, min(1608.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    if theme == "light":
        shadow_col = (38, 28, 22, 56)
        bg_col = (250, 243, 230, 246)
        border_col = (198, 155, 73, 228)
        base_col = (36, 26, 22, 255)
        hi_col = (188, 62, 46, 255)
    else:
        shadow_col = (2, 6, 16, 162)
        bg_col = (10, 18, 32, 242)
        border_col = (232, 194, 106, 220)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 214, 108, 255)

    draw.rounded_rectangle([x0, y0 + 5 * S, x1, y1 + 5 * S], radius=22 * S, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22 * S, fill=bg_col, outline=border_col, width=2 * S)

    bb_ref = draw.textbbox((0, 0), "Ag", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    total_text_h = (len(lines) - 1) * line_h + ref_h
    y_cursor = (y0 + y1) / 2.0 - total_text_h / 2.0 - bb_ref[1]
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    img = img_hi.resize((W, H), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Beat 07 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · FIVE ANCIENT SKIES`)
    strictly in `y = 116..248` (`cy=182`, `CH=132`) + whisper-thin champagne-gold double neatline frame!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Museum-grade hairline double neatline frame
    draw.rectangle([38, 46, W - 38, H - 46], outline=(228, 196, 122, 148), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(228, 196, 122, 82), width=1)

    plaque = render_top_plaque(line1, line2, accent="gold")
    img.alpha_composite(plaque, (W // 2 - plaque.width // 2, 182 - plaque.height // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep31_overlays(tl: dict) -> dict:
    """
    Build all Episode 31 animated overlays (6 seamless top plaques, 3 GP hairline callouts,
    Mrigashira Deer & Ke Kā o Makaliʻi Bailer medallion pop-ins, finale header plaque, and 20 captions).
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    for tp in tl["overlays"]["top_plaques"]:
        pid = tp["id"]
        card = render_top_plaque(tp["line1"], tp["line2"], accent=tp.get("accent", "gold"))
        cx, cy = tp["center_xy"]
        cards_info[pid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tp["resting_overlay_png"])

    gp_builders = {
        "callout_betelgeuse_orion": render_gp_callout_betelgeuse_orion,
        "callout_sirius_arrow": render_gp_callout_sirius_arrow,
        "callout_shen_generals": render_gp_callout_shen_generals,
    }
    for gc in tl["overlays"].get("gp_callouts", []):
        gid = gc["id"]
        card = gp_builders[gid]()
        cx, cy = gc["center_xy"]
        cards_info[gid] = (card, (cx, cy))
        card.save(STUDIO_DIR / gc["resting_overlay_png"])

    for ip in tl["overlays"].get("icon_popins", []):
        iid = ip["id"]
        card = render_icon_popin_card(
            icon_path=STUDIO_DIR / ip["icon_src"],
            max_w_px=int(ip["max_w_px"]),
            max_h_px=int(ip["max_h_px"]),
            pill_title=ip["pill_title"],
            pill_sub=ip["pill_sub"],
            dark_bg=bool(ip.get("dark_bg", True)),
            pill_w_px=ip.get("pill_w_px"),
        )
        cx, cy = ip["center_xy"]
        cards_info[iid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ip["resting_overlay_png"])

    fw = tl["overlays"]["finale_watermark"]
    render_finale_header_plaque(STUDIO_DIR / fw["png"], fw["line1"], fw["line2"])

    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=cap.get("y_center", 1545),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP31_DIR / "edit" / "timeline.json").read_text())
    cards = build_all_ep31_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
