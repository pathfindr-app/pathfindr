#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 09 (Babylon's Seven-Story Sky Temples),
matching our locked sunlit archival watercolor & cut-paper diorama studio visual language:
  - Frame-1 curiosity hook plaque (`7 DAYS · 12 SIGNS` / `ONE TEMPLE`)
  - 7 Beat 03 archival planetary callout pills (`SUN`, `MOON`, `MARS`, `MERCURY`, `JUPITER`, `VENUS`, `SATURN`)
    arranged cleanly in a 2-3-2 celestial constellation in the twilight indigo upper zone above the Blender 7-tier wheel
  - 2 archival title tags (`ETEMENANKI · Babylon · c. 600 BCE`, `BABYLONIAN SKY-WATCHERS · Astronomical Diaries · 750 BCE`)
  - 22 canonical speech-synced editorial captions (light parchment & dark gilded twilight)
  - Beat 06b Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS · pathfindr.world` plaque
    placed cleanly BELOW the live `ASTRONOMY / ASTROLOGY` switch pill (y=96..196) and ABOVE `NORTH HORIZON` (y=450)
"""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP9_DIR = STUDIO_DIR / "episodes" / "09-babylon-sky-temples"
OVERLAYS_DIR = EP9_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def load_serif(size: int, italic: bool = False):
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    return ImageFont.truetype(str(p), size)


def draw_small_caps_text(
    draw: ImageDraw.ImageDraw,
    center_x: float,
    center_y: float,
    label: str,
    font_path: Path,
    cap_size: int,
    sc_size: int,
    color: tuple,
    tracking: float = 1.4,
    bold_stroke: int = 1,
    align: str = "center",
):
    """Render museum-grade EB Garamond small-caps centered or left-aligned."""
    f_cap = ImageFont.truetype(str(font_path), cap_size)
    f_sc = ImageFont.truetype(str(font_path), sc_size)

    bb_cap = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    bb_sc = draw.textbbox((0, 0), "H", font=f_sc, stroke_width=bold_stroke)
    sc_nudge = bb_cap[3] - bb_sc[3]

    tokens = []
    words = label.split(" ")
    for w_idx, word in enumerate(words):
        if w_idx > 0:
            tokens.append((" ", f_sc, color, 0, sc_nudge))
        for c_idx, ch in enumerate(word):
            if ch == "·":
                tokens.append((ch, f_cap, (198, 160, 78, 255), 0, 0))
            elif c_idx == 0 or ch.isdigit():
                tokens.append((ch.upper(), f_cap, color, bold_stroke, 0))
            else:
                tokens.append((ch.upper(), f_sc, color, bold_stroke, sc_nudge))

    widths = []
    for text, fnt, _, st, _ in tokens:
        if text == " ":
            widths.append(draw.textlength(" ", font=fnt) * 1.02)
        else:
            bb = draw.textbbox((0, 0), text, font=fnt, stroke_width=st)
            widths.append(bb[2] - bb[0])

    total_w = sum(widths) + tracking * max(0, len(tokens) - 1)
    x = center_x - total_w / 2.0 if align == "center" else center_x

    ref_h = bb_cap[3] - bb_cap[1]
    y_top = center_y - ref_h / 2.0 - bb_cap[1]

    for (text, fnt, col, st, y_nudge), w in zip(tokens, widths):
        if text != " ":
            draw.text((x, y_top + y_nudge), text, font=fnt, fill=col, stroke_width=st, stroke_fill=col)
        x += w + tracking


def draw_planet_glyph(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, kind: str, accent_rgb: tuple, S: int):
    """
    Draw a crisp, high-contrast vector-drawn golden classical astronomical planet symbol
    (`☉ ☽ ♂ ☿ ♃ ♀ ♄`) inside a dark twilight-navy circular medallion with a champagne-gold bezel.
    Bold strokes ensure unmistakable legibility even at small mobile thumbnail sizes.
    """
    navy_bg = (16, 28, 50, 255)
    bezel_gold = (224, 182, 88, 255)
    sym_gold = (252, 220, 128, 255)
    sym_silver = (244, 240, 224, 255)
    lw = max(2, int(round(2.7 * S)))

    # Deep twilight-navy disc + crisp gold bezel ring
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=navy_bg, outline=bezel_gold, width=int(2.2 * S))

    if kind == "sun":
        # Classic Sun symbol (☉): bold golden circle + solid central dot + 8 short radiant rays
        ir = int(r * 0.44)
        draw.ellipse([cx - ir, cy - ir, cx + ir, cy + ir], outline=sym_gold, width=lw)
        dr = max(2, int(round(3.4 * S)))
        draw.ellipse([cx - dr, cy - dr, cx + dr, cy + dr], fill=sym_gold)
        for k in range(8):
            ang = k * math.pi / 4.0
            x1 = cx + math.cos(ang) * (ir + 3.0 * S)
            y1 = cy + math.sin(ang) * (ir + 3.0 * S)
            x2 = cx + math.cos(ang) * (r - 3.0 * S)
            y2 = cy + math.sin(ang) * (r - 3.0 * S)
            draw.line([(x1, y1), (x2, y2)], fill=bezel_gold, width=max(1, int(round(1.9 * S))))
    elif kind == "moon":
        # Crisp luminous crescent Moon (☽) carved cleanly against dark twilight navy
        mr = int(r * 0.58)
        draw.ellipse([cx - mr, cy - mr, cx + mr, cy + mr], fill=sym_silver)
        off_x, off_y = int(mr * 0.46), -int(mr * 0.08)
        cr = int(mr * 0.86)
        draw.ellipse(
            [cx + off_x - cr, cy + off_y - cr, cx + off_x + cr, cy + off_y + cr],
            fill=navy_bg,
        )
        # Re-stroke outer bezel cleanly in case carving touched the edge
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=bezel_gold, width=int(2.2 * S))
    elif kind == "mars":
        # Classic Mars (♂): bold gold circle + diagonal spear shaft + wide arrowhead
        cr = int(r * 0.38)
        ox, oy = cx - int(3.8 * S), cy + int(3.8 * S)
        draw.ellipse([ox - cr, oy - cr, ox + cr, oy + cr], outline=sym_gold, width=lw)
        ax1, ay1 = ox + int(cr * 0.70), oy - int(cr * 0.70)
        ax2, ay2 = cx + int(r * 0.58), cy - int(r * 0.58)
        draw.line([(ax1, ay1), (ax2, ay2)], fill=sym_gold, width=lw)
        head = int(6.8 * S)
        draw.line([(ax2, ay2), (ax2 - head, ay2)], fill=sym_gold, width=lw)
        draw.line([(ax2, ay2), (ax2, ay2 + head)], fill=sym_gold, width=lw)
    elif kind == "mercury":
        # Classic Mercury (☿): top crescent horns + bold central circle + bottom cross
        cr = int(r * 0.30)
        oy = cy - int(1.0 * S)
        draw.ellipse([cx - cr, oy - cr, cx + cr, oy + cr], outline=sym_gold, width=lw)
        # Top horns (open upward arc)
        hr = int(r * 0.30)
        draw.arc(
            [cx - hr, oy - cr - int(hr * 1.55), cx + hr, oy - cr + int(hr * 0.35)],
            start=15, end=165, fill=sym_gold, width=lw,
        )
        # Bottom cross
        y_bot = cy + int(r * 0.68)
        draw.line([(cx, oy + cr), (cx, y_bot)], fill=sym_gold, width=lw)
        cross_y = cy + int(r * 0.44)
        draw.line([(cx - int(5.6 * S), cross_y), (cx + int(5.6 * S), cross_y)], fill=sym_gold, width=lw)
    elif kind == "jupiter":
        # Classic Jupiter (♃): bold curved '2' loop on left + horizontal bar + tall vertical stem
        vx = cx + int(r * 0.22)
        y_top = cy - int(r * 0.56)
        y_bot = cy + int(r * 0.58)
        hy = cy + int(r * 0.22)
        # Tall vertical stem
        draw.line([(vx, y_top), (vx, y_bot)], fill=sym_gold, width=lw)
        # Bold horizontal crossbar
        draw.line([(cx - int(r * 0.52), hy), (cx + int(r * 0.54), hy)], fill=sym_gold, width=lw)
        # Smooth sweeping upper-left hook of '♃' via polyline
        pts = []
        for k in range(25):
            u = k / 24.0
            ang = math.radians(205 - u * 235)
            rx_l = r * 0.30
            ry_l = r * 0.28
            lx = (cx - r * 0.26) + rx_l * math.cos(ang)
            ly = (cy - r * 0.24) - ry_l * math.sin(ang)
            pts.append((lx, ly))
        pts.append((cx - r * 0.46, hy))
        draw.line(pts, fill=sym_gold, width=lw, joint="curve")
    elif kind == "venus":
        # Classic Venus (♀): bold upper gold circle + crisp bottom cross
        cr = int(r * 0.36)
        oy = cy - int(r * 0.22)
        draw.ellipse([cx - cr, oy - cr, cx + cr, oy + cr], outline=sym_gold, width=lw)
        y_bot = cy + int(r * 0.66)
        draw.line([(cx, oy + cr), (cx, y_bot)], fill=sym_gold, width=lw)
        cross_y = cy + int(r * 0.40)
        draw.line([(cx - int(6.2 * S), cross_y), (cx + int(6.2 * S), cross_y)], fill=sym_gold, width=lw)
    else:
        # Classic Saturn (♄ / ringed planet): bold gold sphere + wide tilted golden ring
        pr = int(r * 0.34)
        draw.ellipse([cx - pr, cy - pr, cx + pr, cy + pr], fill=sym_gold)
        # Back-and-front tilted Saturn ring ellipse
        pts = []
        rx, ry = r * 0.74, r * 0.25
        tilt = -0.40
        for k in range(41):
            a = 2 * math.pi * k / 40.0
            lx, ly = rx * math.cos(a), ry * math.sin(a)
            px = cx + lx * math.cos(tilt) - ly * math.sin(tilt)
            py = cy + lx * math.sin(tilt) + ly * math.cos(tilt)
            pts.append((px, py))
        draw.line(pts, fill=sym_gold, width=max(2, int(round(2.3 * S))))
        # Subtle navy inner shadow line across top-front of sphere for depth
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=bezel_gold, width=int(2.2 * S))


def render_hook_plaque(top_line: str, bottom_line: str) -> Image.Image:
    """
    2x-supersampled Frame-1 curiosity hook plaque:
    `7 DAYS  ·  12 SIGNS` / `ONE TEMPLE`
    Sunlit archival parchment with double champagne-brass hairline border and star ornament.
    """
    S = 2
    CW, CH = 640, 178
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(22 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Warm drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(10 * S), x1 + int(5 * S), y1 + int(10 * S)],
        radius=rad,
        fill=(32, 24, 22, 68),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=11 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 246))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 250), width=int(2.6 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(46, 36, 33, 68),
        width=int(1.1 * S),
    )

    # Corner brass rivets
    sr = int(2.6 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

    # Top line: `7 DAYS  ·  12 SIGNS`
    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(44 * S),
        label=top_line,
        font_path=FONT_SERIF,
        cap_size=int(32.0 * S),
        sc_size=int(25.0 * S),
        color=(46, 36, 33, 255),
        tracking=1.8 * S,
        bold_stroke=1,
    )

    # Gold hairline divider with central 4-point celestial star
    div_y = y0 + int(76 * S)
    pd.line([(cx - int(185 * S), div_y), (cx - int(14 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.5 * S))
    pd.line([(cx + int(14 * S), div_y), (cx + int(185 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.5 * S))
    dr = int(5.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(209, 93, 74, 245))

    # Bottom line: `ONE TEMPLE` in terracotta/cinnabar accent
    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(106 * S),
        label=bottom_line,
        font_path=FONT_SERIF,
        cap_size=int(28.0 * S),
        sc_size=int(22.5 * S),
        color=(188, 76, 58, 255),
        tracking=2.8 * S,
        bold_stroke=1,
    )

    canvas.alpha_composite(plaque)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_planet_callout_pill(label: str, icon_kind: str, accent_rgb: tuple) -> Image.Image:
    """
    2x-supersampled compact tactile cut-paper archival planet badge for Beat 03.
    Sized cleanly (`304x96` or `314x96`) so our 2-3-2 celestial constellation fits
    with generous breathing room above the Blender 7-tier planetary ziggurat.
    """
    S = 2
    is_wide = len(label) >= 7
    CW = 318 if is_wide else 292
    CH = 104
    cw, ch = CW * S, CH * S

    pad_x, pad_y = int(15 * S), int(15 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(20 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Subtle twilight cast shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(7 * S), x1 + int(3 * S), y1 + int(7 * S)],
        radius=rad,
        fill=(6, 12, 22, 118),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=8 * S))
    canvas.alpha_composite(shadow)

    # Warm archival parchment pill + champagne-brass double border
    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 248))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(214, 174, 84, 255), width=int(2.4 * S))
    pd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(46, 36, 33, 60),
        width=int(1.0 * S),
    )

    # Crisp dark-navy medallion with bold vector-drawn golden planet glyph on left
    glyph_cx = x0 + int(38 * S)
    glyph_cy = (y0 + y1) // 2
    draw_planet_glyph(pd, glyph_cx, glyph_cy, int(23 * S), icon_kind, accent_rgb, S)

    # Vertical gold hairline separator
    sep_x = x0 + int(70 * S)
    pd.line([(sep_x, y0 + int(13 * S)), (sep_x, y1 - int(13 * S))], fill=(198, 160, 78, 155), width=int(1.2 * S))

    # EB Garamond small-caps planet name
    text_cx = (sep_x + x1 - int(8 * S)) / 2.0
    draw_small_caps_text(
        pd,
        center_x=text_cx,
        center_y=(y0 + y1) / 2.0,
        label=label,
        font_path=FONT_SERIF,
        cap_size=int((23.5 if is_wide else 26.5) * S),
        sc_size=int((19.0 if is_wide else 21.5) * S),
        color=(46, 36, 33, 255),
        tracking=(1.05 if is_wide else 1.55) * S,
        bold_stroke=1,
    )

    canvas.alpha_composite(pill)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """2x-supersampled tactile archival specimen title tag floating cleanly in open sky."""
    S = 2
    is_wide = len(title) >= 16 or len(era) >= 22
    CW, CH = (548 if is_wide else 460), 152
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(9 * S), x1 + int(5 * S), y1 + int(9 * S)],
        radius=rad,
        fill=(46, 36, 33, 58),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 244))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 245), width=int(2.4 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(46, 36, 33, 66),
        width=int(1.0 * S),
    )

    sr = int(2.3 * S)
    for sx in (x0 + int(14 * S), x1 - int(14 * S)):
        for sy in (y0 + int(14 * S), y1 - int(14 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 225))

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(38 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int((26.0 if is_wide else 28.0) * S),
        sc_size=int((20.5 if is_wide else 22.0) * S),
        color=(46, 36, 33, 255),
        tracking=1.35 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(67 * S)
    line_half = int((145 if is_wide else 112) * S)
    pd.line([(cx - line_half, div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + line_half, div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(198, 160, 78, 240))

    f_era = load_serif(int(23.5 * S), italic=True)
    ew = pd.textlength(era, font=f_era)
    eb = pd.textbbox((0, 0), era, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, y0 + int(90 * S) - eh / 2.0 - eb[1]),
        era,
        font=f_era,
        fill=(102, 78, 64, 255),
    )

    canvas.alpha_composite(plaque)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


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


def render_caption_png(out_path: Path, lines, highlight: str, theme: str, y_center: int = 1560) -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_sans(44, bold=True)

    line_h = 56
    pad_x, pad_y = 38, 22
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 96, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (6, 10, 18, 138)
        bg_col = (14, 20, 32, 226)
        border_col = (242, 201, 107, 160)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 238)
        border_col = (198, 155, 73, 140)
        base_col = (46, 36, 33, 255)
        hi_col = (209, 93, 74, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=24, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_beat06_poster_frame_png(out_path: Path) -> Path:
    """
    Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS · pathfindr.world` plaque
    tailored for the `Gilded` Birth Chart obsidian velvet colorway.
    CRITICAL LAYOUT CONSTRAINT:
      - Live `ASTRONOMY / ASTROLOGY` switch pill in `heavens_b2_ep09_gilded_birth_chart.mp4` sits at y=96..196.
      - Circular gilded chart (`NORTH HORIZON`) begins at y=450.
      - Therefore our sleek plaque sits cleanly at y=246..382 — 50px BELOW switch and 68px ABOVE star map!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (232, 192, 104, 165)
    gold_inner = (232, 192, 104, 95)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)
    for tx in (38, W - 38):
        for ty in (224, H - 220):
            dx = 14 if tx == 38 else -14
            draw.line([(tx, ty), (tx + dx, ty)], fill=gold_outer, width=1)

    font_title = load_serif(46, italic=False)
    font_sub = load_serif(27, italic=True)

    title = "MAP OF THE HEAVENS"
    sub = "pathfindr.world"
    cx = W / 2.0

    tw = draw.textlength(title, font=font_title)
    sw = draw.textlength(sub, font=font_sub)
    bw = max(tw, sw) + 92

    y0, y1 = 246, 382
    draw.rounded_rectangle(
        [cx - bw / 2, y0, cx + bw / 2, y1],
        radius=20,
        fill=(14, 13, 12, 192),
        outline=(236, 196, 106, 148),
        width=2,
    )

    draw.text((cx - tw / 2, y0 + 18), title, font=font_title, fill=(242, 202, 106, 255))
    draw.line([(cx - 104, y0 + 82), (cx + 104, y0 + 82)], fill=(236, 196, 106, 155), width=2)
    draw.text((cx - sw / 2, y0 + 92), sub, font=font_sub, fill=(250, 243, 230, 242))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep09_overlays(tl: dict) -> dict:
    """
    Build Frame-1 hook plaque, 7 Beat 03 planet callout pills, 2 archival title tags,
    22 canonical captions, and Beat 06b neatline from `timeline.json`.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    # 1. Frame-1 Curiosity Hook Plaque
    hp = tl["overlays"]["hook_plaque"]
    hcard = render_hook_plaque(hp["top_line"], hp["bottom_line"])
    hcx, hcy = hp["center_xy"]
    cards_info[hp["id"]] = (hcard, (hcx, hcy))
    full_h = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full_h.alpha_composite(hcard, (hcx - hcard.width // 2, hcy - hcard.height // 2))
    full_h.save(STUDIO_DIR / hp["resting_overlay_png"])

    # 2. Beat 03 — 7 Archival Planetary Callout Pills
    for pc in tl["overlays"]["planet_callouts"]:
        pid = pc["id"]
        card = render_planet_callout_pill(
            label=pc["label"],
            icon_kind=pc["icon_kind"],
            accent_rgb=tuple(pc["accent_rgb"]),
        )
        cx, cy = pc["center_xy"]
        cards_info[pid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / pc["resting_overlay_png"])

    # 3. Archival Title Tags (Etemenanki, Babylonian Sky-Watchers)
    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(
            title=tt["title"],
            era=tt["era"],
        )
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    # 4. Beat 06b — Pathfindr Double Gold Hairline Neatline + Unobstructive Plaque
    render_beat06_poster_frame_png(STUDIO_DIR / tl["overlays"]["poster_neatline"]["png"])

    # 5. Canonical Editorial Captions (1..22)
    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=cap.get("y_center", 1560),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP9_DIR / "timeline.json").read_text())
    cards = build_all_ep09_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and Beat 06b neatline.")
