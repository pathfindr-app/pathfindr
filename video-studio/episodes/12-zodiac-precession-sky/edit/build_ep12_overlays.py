#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 12 (Wait… Why Doesn't Your Zodiac Sign Match Tonight's Sky?),
matching Pathfindr Celestial Story Studio's locked Batch 2 archival watercolor & cut-paper diorama visual language:
  - Beat 01a Frame-1 curiosity hook banner (`IS YOUR ZODIAC` / `SIGN WRONG?`)
  - Beat 02b subtle dark-twilight gold plaque (`25,772-YEAR PRECESSION CYCLE · 23.4° Axial Wobble`)
  - Beat 03 brushed-brass archival portrait medallion (`HIPPARCHUS · c. 130 BCE`) cleanly positioned above Rhodes/Alexandria/Babylon
  - Beat 04b 3 engraved zodiac shift callouts (`ARIES ♈`, `PISCES ♓`, `AQUARIUS ♒`) with custom 2x vector-drawn brass glyphs
    (zero emoji fallback!) cleanly positioned in the quiet twilight band above the Stargazer (y=775)
  - Beat 05a/b Tropical vs. Sidereal contrast tags (`TROPICAL ZODIAC`, `SIDEREAL SKY`)
  - Beat 06 whisper-subtle non-ad `Pathfindr · Map of the Heavens` archival watermark & hairline neatline
    tucked at y=266..328 — completely BELOW the live `ASTRONOMY / ASTROLOGY` pill (y=95..190) and ABOVE `NORTH HORIZON` (y=455)!
  - 21 canonical speech-synced editorial captions (mobile-safe y=1560, light parchment & dark twilight indigo)
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP12_DIR = STUDIO_DIR / "episodes" / "12-zodiac-precession-sky"
OVERLAYS_DIR = EP12_DIR / "edit" / "overlays"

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
    era: str = None,
    era_size: int = None,
    era_color: tuple = None,
    dot_color: tuple = None,
    align: str = "center",
):
    """Render museum-grade EB Garamond small-caps (with optional '· era' suffix) centered or left-aligned."""
    f_cap = ImageFont.truetype(str(font_path), cap_size)
    f_sc = ImageFont.truetype(str(font_path), sc_size)
    f_era = ImageFont.truetype(str(font_path), era_size or sc_size)

    bb_cap = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    bb_sc = draw.textbbox((0, 0), "H", font=f_sc, stroke_width=bold_stroke)
    bb_era = draw.textbbox((0, 0), "0", font=f_era, stroke_width=0)
    sc_nudge = bb_cap[3] - bb_sc[3]
    era_nudge = bb_cap[3] - bb_era[3]
    dot_bb = draw.textbbox((0, 0), "·", font=f_era)
    dot_nudge = int(round((bb_cap[1] + bb_cap[3]) / 2.0 - (dot_bb[1] + dot_bb[3]) / 2.0))

    tokens = []
    words = label.split(" ")
    for w_idx, word in enumerate(words):
        if w_idx > 0:
            tokens.append((" ", f_sc, color, 0, sc_nudge))
        for c_idx, ch in enumerate(word):
            if c_idx == 0 or ch.isdigit() or ch in ",.-":
                tokens.append((ch.upper(), f_cap, color, bold_stroke, 0))
            else:
                tokens.append((ch.upper(), f_sc, color, bold_stroke, sc_nudge))

    if era:
        tokens.append(("  ·  ", f_era, dot_color or color, 1, dot_nudge))
        for ch in era:
            if ch.isalpha() and ch.isupper():
                tokens.append((ch, f_sc, era_color or color, 0, sc_nudge))
            else:
                tokens.append((ch, f_era, era_color or color, 0, era_nudge))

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


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled tactile editorial curiosity hook plaque for Beat 01a (0–2s hook):
    `IS YOUR ZODIAC` / `SIGN WRONG?` in sunlit warm parchment + double brushed-gold bezel.
    """
    S = 2
    CW, CH = 740, 224
    cw, ch = CW * S, CH * S

    x0, y0 = int(24 * S), int(22 * S)
    x1, y1 = cw - int(24 * S), ch - int(22 * S)
    cx = cw // 2
    rad = int(24 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(11 * S), x1 + int(6 * S), y1 + int(11 * S)],
        radius=rad,
        fill=(46, 36, 33, 64),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 245))
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 250), width=int(2.8 * S))
    cd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
        radius=rad - int(5 * S),
        outline=(46, 36, 33, 68),
        width=int(1.2 * S),
    )

    sr = int(2.8 * S)
    for sx in (x0 + int(18 * S), x1 - int(18 * S)):
        for sy in (y0 + int(18 * S), y1 - int(18 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

    f1 = load_sans(int(40 * S), bold=True)
    f2 = load_sans(int(56 * S), bold=True)

    w1 = cd.textlength(line1, font=f1)
    bb1 = cd.textbbox((0, 0), line1, font=f1)
    h1 = bb1[3] - bb1[1]
    y1_pos = y0 + int(50 * S) - h1 / 2.0 - bb1[1]
    cd.text((cx - w1 / 2.0, y1_pos), line1, font=f1, fill=(46, 36, 33, 255))

    rule_y = y0 + int(50 * S)
    gap = int(w1 / 2.0 + 22 * S)
    if cx - gap > x0 + int(42 * S):
        cd.line([(x0 + int(42 * S), rule_y), (cx - gap, rule_y)], fill=(198, 160, 78, 185), width=int(1.6 * S))
        cd.line([(cx + gap, rule_y), (x1 - int(42 * S), rule_y)], fill=(198, 160, 78, 185), width=int(1.6 * S))

    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    y2_pos = y0 + int(122 * S) - h2 / 2.0 - bb2[1]
    cd.text((cx - w2 / 2.0, y2_pos), line2, font=f2, fill=(202, 86, 66, 255))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_tilt_micro_badge(label: str) -> Image.Image:
    """
    2x-supersampled sleek floating archival micro-badge (`23.4° TILT`) for Beat 02a
    over the wobbling Blender Earth globe: dark twilight translucent glass + champagne-gold
    double border + crisp vector-drawn 23.4° tilted axis & vertical reference plumb line.
    """
    S = 2
    CW, CH = 300, 92
    cw, ch = CW * S, CH * S

    x0, y0 = int(14 * S), int(14 * S)
    x1, y1 = cw - int(14 * S), ch - int(14 * S)
    rad = int(19 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    glow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(232, 194, 106, 56))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=8 * S))
    canvas.alpha_composite(glow)

    badge = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bd = ImageDraw.Draw(badge)
    bd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(14, 24, 42, 224))
    bd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(238, 200, 110, 245), width=int(2.2 * S))
    bd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 243, 230, 56),
        width=int(1.0 * S),
    )

    # Crisp vector 23.4° axial tilt diagram icon on left
    icx = x0 + int(34 * S)
    icy = (y0 + y1) // 2
    ir = int(17 * S)
    bd.ellipse([icx - ir, icy - ir, icx + ir, icy + ir], fill=(238, 200, 110, 32), outline=(238, 200, 110, 200), width=int(1.6 * S))
    # Faint vertical reference dashed line
    bd.line([(icx, icy - int(13 * S)), (icx, icy + int(13 * S))], fill=(250, 243, 230, 95), width=int(1.2 * S))
    # 23.4° tilted gold axis rod + small globe circle
    ang = math.radians(23.4)
    dx = math.sin(ang) * (15.0 * S)
    dy = math.cos(ang) * (15.0 * S)
    bd.line([(icx - dx, icy + dy), (icx + dx, icy - dy)], fill=(255, 212, 108, 255), width=int(2.2 * S))
    gr = int(7.5 * S)
    bd.ellipse([icx - gr, icy - gr, icx + gr, icy + gr], fill=(74, 152, 174, 210), outline=(255, 218, 128, 240), width=int(1.4 * S))

    sep_x = x0 + int(62 * S)
    bd.line([(sep_x, y0 + int(12 * S)), (sep_x, y1 - int(12 * S))], fill=(232, 194, 106, 155), width=int(1.2 * S))

    text_cx = (sep_x + x1 - int(8 * S)) / 2.0
    draw_small_caps_text(
        bd,
        center_x=text_cx,
        center_y=(y0 + y1) / 2.0,
        label=label,
        font_path=FONT_SERIF,
        cap_size=int(26.0 * S),
        sc_size=int(21.0 * S),
        color=(250, 243, 230, 255),
        tracking=1.5 * S,
        bold_stroke=1,
    )

    canvas.alpha_composite(badge)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_split_comparison_tag(left_title: str, left_sub: str, right_title: str, right_sub: str) -> Image.Image:
    """
    2x-supersampled crisp side-by-side archival split tag (`TROPICAL (Seasons)  ≠  SIDEREAL (Stars)`)
    staying strictly inside mobile safe margins (`812x116` px -> x=134..946 at cx=540):
      - Left panel: sunlit warm archival parchment + champagne-brass bezel (`TROPICAL` / `(Seasons)`)
      - Center medallion: brushed gold & cinnabar `≠` vector glyph disc
      - Right panel: deep twilight indigo + starlight-cyan/gold bezel (`SIDEREAL` / `(Stars)`)
    """
    S = 2
    CW, CH = 812, 118
    cw, ch = CW * S, CH * S
    cx, cy = cw // 2, ch // 2

    pad_x, pad_y = int(16 * S), int(14 * S)
    gap_half = int(20 * S)
    lx0, ly0, lx1, ly1 = pad_x, pad_y, cx - gap_half, ch - pad_y
    rx0, ry0, rx1, ry1 = cx + gap_half, pad_y, cw - pad_x, ch - pad_y
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Subtle unified cast shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([lx0 + int(4 * S), ly0 + int(8 * S), lx1 + int(4 * S), ly1 + int(8 * S)], radius=rad, fill=(24, 18, 16, 78))
    sd.rounded_rectangle([rx0 + int(4 * S), ry0 + int(8 * S), rx1 + int(4 * S), ry1 + int(8 * S)], radius=rad, fill=(6, 12, 24, 96))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=9 * S))
    canvas.alpha_composite(shadow)

    layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    # Left panel: TROPICAL (Seasons) — warm sunlit archival parchment
    d.rounded_rectangle([lx0, ly0, lx1, ly1], radius=rad, fill=(250, 243, 230, 248))
    d.rounded_rectangle([lx0, ly0, lx1, ly1], radius=rad, outline=(198, 160, 78, 250), width=int(2.4 * S))
    d.rounded_rectangle(
        [lx0 + int(4 * S), ly0 + int(4 * S), lx1 - int(4 * S), ly1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(46, 36, 33, 62),
        width=int(1.0 * S),
    )

    l_cx = (lx0 + lx1) / 2.0 - int(6 * S)
    draw_small_caps_text(
        d,
        center_x=l_cx,
        center_y=ly0 + int(31 * S),
        label=left_title,
        font_path=FONT_SERIF,
        cap_size=int(27.0 * S),
        sc_size=int(21.5 * S),
        color=(46, 36, 33, 255),
        tracking=1.5 * S,
        bold_stroke=1,
    )
    f_sub = load_serif(int(22.5 * S), italic=True)
    lw_s = d.textlength(left_sub, font=f_sub)
    lb_s = d.textbbox((0, 0), left_sub, font=f_sub)
    lh_s = lb_s[3] - lb_s[1]
    d.text((l_cx - lw_s / 2.0, ly0 + int(64 * S) - lh_s / 2.0 - lb_s[1]), left_sub, font=f_sub, fill=(142, 76, 58, 255))

    # Right panel: SIDEREAL (Stars) — deep twilight indigo + starlight-gold/cyan
    d.rounded_rectangle([rx0, ry0, rx1, ry1], radius=rad, fill=(12, 22, 40, 236))
    d.rounded_rectangle([rx0, ry0, rx1, ry1], radius=rad, outline=(112, 224, 255, 240), width=int(2.4 * S))
    d.rounded_rectangle(
        [rx0 + int(4 * S), ry0 + int(4 * S), rx1 - int(4 * S), ry1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(232, 198, 118, 92),
        width=int(1.0 * S),
    )

    r_cx = (rx0 + rx1) / 2.0 + int(6 * S)
    draw_small_caps_text(
        d,
        center_x=r_cx,
        center_y=ry0 + int(31 * S),
        label=right_title,
        font_path=FONT_SERIF,
        cap_size=int(27.0 * S),
        sc_size=int(21.5 * S),
        color=(250, 243, 230, 255),
        tracking=1.5 * S,
        bold_stroke=1,
    )
    rw_s = d.textlength(right_sub, font=f_sub)
    rb_s = d.textbbox((0, 0), right_sub, font=f_sub)
    rh_s = rb_s[3] - rb_s[1]
    d.text((r_cx - rw_s / 2.0, ry0 + int(64 * S) - rh_s / 2.0 - rb_s[1]), right_sub, font=f_sub, fill=(138, 232, 255, 250))

    # Center medallion disc with crisp vector-drawn ≠ (not-equal) symbol
    mr = int(28 * S)
    d.ellipse([cx - mr, cy - mr, cx + mr, cy + mr], fill=(198, 82, 64, 255), outline=(244, 212, 134, 255), width=int(2.6 * S))
    d.ellipse([cx - mr + int(4 * S), cy - mr + int(4 * S), cx + mr - int(4 * S), cy + mr - int(4 * S)], outline=(250, 243, 230, 95), width=int(1.0 * S))
    # Two horizontal bars + crisp diagonal slash
    bw = int(12.5 * S)
    bh = int(5.2 * S)
    lw = int(3.0 * S)
    d.line([(cx - bw, cy - bh), (cx + bw, cy - bh)], fill=(255, 250, 240, 255), width=lw)
    d.line([(cx - bw, cy + bh), (cx + bw, cy + bh)], fill=(255, 250, 240, 255), width=lw)
    d.line([(cx - int(8.5 * S), cy + int(12.5 * S)), (cx + int(8.5 * S), cy - int(12.5 * S))], fill=(255, 250, 240, 255), width=lw)

    canvas.alpha_composite(layer)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, theme: str = "light") -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag:
      - `light`: warm sunlit parchment + champagne-brass bezel
      - `dark_gold`: subtle deep twilight indigo translucent plaque + luminous champagne-gold border
    """
    S = 2
    is_wide = len(title) >= 20 or len(era) >= 22
    CW, CH = (640 if is_wide else 470), 152
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    shad_col = (4, 10, 20, 108) if theme == "dark_gold" else (46, 36, 33, 56)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(9 * S), x1 + int(5 * S), y1 + int(9 * S)],
        radius=rad,
        fill=shad_col,
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    if theme == "dark_gold":
        bg = (14, 24, 40, 212)
        border_outer = (232, 194, 106, 232)
        border_inner = (232, 194, 106, 86)
        title_col = (250, 243, 230, 255)
        era_col = (238, 202, 120, 242)
        div_col = (232, 194, 106, 175)
        stud_col = (232, 194, 106, 225)
    else:
        bg = (250, 243, 230, 246)
        border_outer = (198, 160, 78, 245)
        border_inner = (46, 36, 33, 66)
        title_col = (46, 36, 33, 255)
        era_col = (102, 78, 64, 255)
        div_col = (198, 160, 78, 185)
        stud_col = (198, 160, 78, 225)

    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=border_outer, width=int(2.4 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=border_inner,
        width=int(1.0 * S),
    )

    sr = int(2.3 * S)
    for sx in (x0 + int(14 * S), x1 - int(14 * S)):
        for sy in (y0 + int(14 * S), y1 - int(14 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=stud_col)

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(39 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int((26.5 if is_wide else 28.5) * S),
        sc_size=int((20.8 if is_wide else 22.5) * S),
        color=title_col,
        tracking=1.35 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(68 * S)
    line_half = int((165 if is_wide else 112) * S)
    pd.line([(cx - line_half, div_y), (cx - int(10 * S), div_y)], fill=div_col, width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + line_half, div_y)], fill=div_col, width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=stud_col)

    f_era = load_serif(int(24.0 * S), italic=True)
    ew = pd.textlength(era, font=f_era)
    eb = pd.textbbox((0, 0), era, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, y0 + int(91 * S) - eh / 2.0 - eb[1]),
        era,
        font=f_era,
        fill=era_col,
    )

    canvas.alpha_composite(plaque)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def draw_zodiac_glyph(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, kind: str, accent_rgb: tuple, S: int):
    """
    Vector-draw crisp engraved zodiac astronomical glyphs (`aries`, `pisces`, `aquarius`)
    at 2x supersampling inside a glowing dark-enamel brass medallion disc — zero emoji fallback!
    """
    lw = max(2, int(round(2.4 * S)))
    col = (*accent_rgb, 255)
    # Tinted glowing celestial enamel disc
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*accent_rgb, 42), outline=(*accent_rgb, 225), width=int(1.8 * S))

    if kind == "aries":
        # Classic Aries ram horns (♈): twin graceful outward-curling top arcs meeting into a central stem
        stem_bot = cy + int(r * 0.54)
        stem_top = cy - int(r * 0.08)
        draw.line([(cx, stem_top), (cx, stem_bot)], fill=col, width=lw)
        # Left curling horn
        pts_l = []
        pts_r = []
        for k in range(25):
            u = k / 24.0
            # Parametric ram-horn curve from center stem up and curling outward
            ang = math.pi * (0.0 + 1.15 * u)
            hx = (0.34 * r) * (1.0 - math.cos(ang)) + (0.06 * r) * u
            hy = -0.08 * r - (0.44 * r) * math.sin(ang * 0.88)
            pts_l.append((cx - hx, cy + hy))
            pts_r.append((cx + hx, cy + hy))
        draw.line(pts_l, fill=col, width=lw, joint="curve")
        draw.line(pts_r, fill=col, width=lw, joint="curve")

    elif kind == "pisces":
        # Classic Pisces twin arcs bound by a horizontal bar (♓)
        bar_w = int(r * 0.58)
        draw.line([(cx - bar_w, cy), (cx + bar_w, cy)], fill=col, width=lw)
        pts_l = []
        pts_r = []
        for k in range(25):
            u = -1.0 + 2.0 * (k / 24.0)  # -1..1
            # Left arc bows right toward center; right arc bows left toward center
            y_off = u * r * 0.56
            x_bow = (0.22 * r) + (0.28 * r) * (u * u)
            pts_l.append((cx - x_bow, cy + y_off))
            pts_r.append((cx + x_bow, cy + y_off))
        draw.line(pts_l, fill=col, width=lw, joint="curve")
        draw.line(pts_r, fill=col, width=lw, joint="curve")

    else:
        # Classic Aquarius twin celestial zig-zag waves (♒)
        for row_off in (-int(r * 0.20), int(r * 0.22)):
            pts = []
            w_span = r * 0.62
            amp = r * 0.14
            for k in range(5):
                px = cx - w_span + (2.0 * w_span) * (k / 4.0)
                py = cy + row_off + (amp if k % 2 == 1 else -amp)
                pts.append((px, py))
            draw.line(pts, fill=col, width=lw, joint="curve")


def render_zodiac_callout_pill(label: str, glyph_kind: str, accent_rgb: tuple, boost_glow: bool = False) -> Image.Image:
    """
    2x-supersampled sleek twilight-indigo luminous zodiac pill for Beat 04b Star-Dome hero:
    (`ARIES ♈` in Tropical Gold, `PISCES ♓` in Sidereal Cyan, `AQUARIUS ♒` in bright Sidereal Violet).
    Sized cleanly (`258x84` px) so all 3 stay strictly within the mobile safe zone (`x = 126..954`)
    at `y = 635`, with generous breathing room below the glowing constellations and above the Stargazer!
    """
    S = 2
    CW, CH = 258, 84
    cw, ch = CW * S, CH * S

    pad_x, pad_y = int(12 * S), int(12 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(17 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Luminous subtle twilight aura behind the pill matching the Star-Dome laser hue
    glow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    glow_alpha = 104 if boost_glow else 68
    gd.rounded_rectangle([x0 - int(2 * S), y0 - int(2 * S), x1 + int(2 * S), y1 + int(2 * S)], radius=rad, fill=(*accent_rgb, glow_alpha))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=(10 if boost_glow else 8) * S))
    canvas.alpha_composite(glow)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    bg_fill = (20, 22, 46, 232) if boost_glow else (10, 18, 34, 226)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg_fill)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(*accent_rgb, 255 if boost_glow else 242), width=int((2.6 if boost_glow else 2.2) * S))
    pd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(255, 250, 242, 74 if boost_glow else 50),
        width=int(1.0 * S),
    )

    # Custom vector-drawn zodiac glyph on left
    glyph_cx = x0 + int(30 * S)
    glyph_cy = (y0 + y1) // 2
    draw_zodiac_glyph(pd, glyph_cx, glyph_cy, int(15.5 * S), glyph_kind, accent_rgb, S)

    # Fine glowing vertical hairline separator
    sep_x = x0 + int(54 * S)
    pd.line([(sep_x, y0 + int(11 * S)), (sep_x, y1 - int(11 * S))], fill=(*accent_rgb, 185 if boost_glow else 150), width=int(1.3 * S))

    # Crisp EB Garamond small-caps zodiac name
    is_wide = len(label) >= 7
    text_cx = (sep_x + x1 - int(6 * S)) / 2.0
    text_col = (255, 252, 246, 255) if boost_glow else (250, 243, 230, 255)
    draw_small_caps_text(
        pd,
        center_x=text_cx,
        center_y=(y0 + y1) / 2.0,
        label=label,
        font_path=FONT_SERIF,
        cap_size=int((21.0 if is_wide else 24.0) * S),
        sc_size=int((16.8 if is_wide else 19.0) * S),
        color=text_col,
        tracking=(0.95 if is_wide else 1.55) * S,
        bold_stroke=1,
    )

    canvas.alpha_composite(pill)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_medallion_card(
    portrait_path: Path,
    name: str,
    era: str,
    bg_tint_outer: tuple,
    portrait_scale: float = 1.0,
    portrait_y_offset: float = 0.0,
    portrait_x_offset: float = 0.0,
) -> Image.Image:
    """
    2x-supersampled tactile cut-paper archival brushed-brass portrait medallion card
    (`HIPPARCHUS · c. 130 BCE`), Lanczos-downsampled to 420x476 px RGBA so it fits
    with clean breathing room above Rhodes, Alexandria & Babylon on the GIS route map.
    """
    S = 2
    CW, CH = 420, 476
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(190 * S)
    r_paper = int(148 * S)
    r_brass_outer = int(138 * S)
    r_brass_inner = int(131 * S)
    r_aperture = int(129 * S)

    pill_w = int(344 * S)
    pill_h = int(58 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(352 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(15 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(7 * S), int(12 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(46, 36, 33, 64),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(5 * S), pill_y0 + int(8 * S), pill_x1 + int(5 * S), pill_y1 + int(8 * S)],
        radius=pill_rad,
        fill=(46, 36, 33, 56),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    base_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bd = ImageDraw.Draw(base_layer)
    bd.ellipse([cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper], fill=(250, 243, 230, 255))
    bd.ellipse(
        [cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper],
        outline=(46, 36, 33, 130),
        width=int(2 * S),
    )
    canvas.alpha_composite(base_layer)

    yy, xx = np.ogrid[:ch, :cw]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    t = np.clip(dist / float(r_aperture), 0.0, 1.0)
    c_in = np.array([253.0, 248.0, 238.0])
    c_out = np.array(bg_tint_outer, dtype=np.float64)
    grad = c_in[None, None, :] * (1.0 - t[..., None] ** 1.35) + c_out[None, None, :] * (t[..., None] ** 1.35)
    vig = 1.0 - 0.075 * np.clip((t - 0.80) / 0.20, 0.0, 1.0) ** 2
    grad = np.clip(grad * vig[..., None], 0, 255).astype(np.uint8)
    alpha_ap = np.clip((r_aperture + 1.0 - dist) * 255.0, 0, 255).astype(np.uint8)
    ap_rgba = np.dstack([grad, alpha_ap])
    canvas.alpha_composite(Image.fromarray(ap_rgba, mode="RGBA"))

    src = Image.open(portrait_path).convert("RGBA")
    # Remove near-white studio background cleanly if portrait is opaque RGB/white-backed
    s_arr = np.array(src)
    if s_arr[..., 3].min() > 240:
        lum = 0.299 * s_arr[..., 0] + 0.587 * s_arr[..., 1] + 0.114 * s_arr[..., 2]
        sat = s_arr[..., :3].max(axis=2) - s_arr[..., :3].min(axis=2)
        bg_mask = (lum > 244) & (sat < 14)
        s_arr[..., 3] = np.where(bg_mask, 0, 255).astype(np.uint8)
        src = Image.fromarray(s_arr, mode="RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)
    target_h = int(r_aperture * 1.92 * portrait_scale)
    ratio = target_h / src.height
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(14 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    p_arr = np.array(port_layer)
    p_arr[..., 3] = ((p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0))).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

    bezel = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bzd = ImageDraw.Draw(bezel)
    bzd.ellipse(
        [cx - r_brass_outer, cy - r_brass_outer, cx + r_brass_outer, cy + r_brass_outer],
        outline=(198, 160, 78, 255),
        width=int(3.2 * S),
    )
    bzd.ellipse(
        [cx - r_brass_inner, cy - r_brass_inner, cx + r_brass_inner, cy + r_brass_inner],
        outline=(226, 198, 128, 220),
        width=int(1.4 * S),
    )
    bzd.ellipse(
        [cx - r_aperture, cy - r_aperture, cx + r_aperture, cy + r_aperture],
        outline=(46, 36, 33, 110),
        width=int(1.2 * S),
    )
    r_stud = int(143.0 * S)
    sr = int(2.4 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([pill_x0, pill_y0, pill_x1, pill_y1], radius=pill_rad, fill=(250, 243, 230, 248))
    pd.rounded_rectangle(
        [pill_x0, pill_y0, pill_x1, pill_y1],
        radius=pill_rad,
        outline=(198, 160, 78, 245),
        width=int(2.4 * S),
    )
    pd.rounded_rectangle(
        [pill_x0 + int(4 * S), pill_y0 + int(4 * S), pill_x1 - int(4 * S), pill_y1 - int(4 * S)],
        radius=pill_rad - int(3 * S),
        outline=(46, 36, 33, 65),
        width=int(1.0 * S),
    )

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=(pill_y0 + pill_y1) / 2.0,
        label=name,
        font_path=FONT_SERIF,
        cap_size=int(25.5 * S),
        sc_size=int(21.0 * S),
        color=(46, 36, 33, 255),
        era=era,
        era_size=int(21.0 * S),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=1.05 * S,
        bold_stroke=1,
    )
    canvas.alpha_composite(pill)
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
    font = load_sans(43, bold=True)

    line_h = 54
    pad_x, pad_y = 36, 20
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 84, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 10, 20, 132)
        bg_col = (14, 22, 36, 224)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 204, 96, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 238)
        border_col = (198, 155, 73, 145)
        base_col = (46, 36, 33, 255)
        hi_col = (204, 86, 66, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=24, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_finale_whisper_watermark(out_path: Path, text: str) -> Path:
    """
    Subtle, museum-grade non-ad whisper watermark + delicate gold hairline neatline for Beat 06
    over the live coded `Map of the Heavens` (`Gilded` live `ASTRONOMY / ASTROLOGY` switch).
    CRITICAL LAYOUT CONSTRAINT (verified against heavens_b2_ep12_gilded_astro_switch.mp4):
      - Live `ASTRONOMY / ASTROLOGY` switch pill sits at y=95..190 -> NEVER obstruct!
      - Circular gilded star chart (`NORTH HORIZON`) begins at y=455 -> NEVER obstruct!
      - Therefore our whisper watermark pill sits cleanly at y=268..330 (78px below switch, 125px above chart!).
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (232, 198, 118, 130)
    gold_inner = (232, 198, 118, 72)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)

    cx = W / 2.0
    font_w = load_serif(31, italic=True)
    tw = draw.textlength(text, font=font_w)
    tb = draw.textbbox((0, 0), text, font=font_w)
    th = tb[3] - tb[1]
    bw = tw + 70
    y0, y1 = 286, 348
    draw.rounded_rectangle(
        [cx - bw / 2.0, y0, cx + bw / 2.0, y1],
        radius=31,
        fill=(14, 13, 12, 148),
        outline=(232, 198, 118, 124),
        width=1,
    )
    draw.text(
        (cx - tw / 2.0, (y0 + y1) / 2.0 - th / 2.0 - tb[1]),
        text,
        font=font_w,
        fill=(244, 236, 218, 224),
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep12_overlays(tl: dict) -> dict:
    """
    Build all animated pop-in cards (Hook Banner, 25,772-Year Precession Plaque, Tropical/Sidereal tags,
    Hipparchus brushed-brass medallion, Aries/Pisces/Aquarius zodiac shift pills),
    finale whisper watermark, and 21 canonical speech-synced captions from `timeline.json`.
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    for hb in tl["overlays"]["hook_banners"]:
        hid = hb["id"]
        card = render_hook_banner(hb["line1"], hb["line2"])
        cx, cy = hb["center_xy"]
        cards_info[hid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / hb["resting_overlay_png"])

    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        tkind = tt.get("kind", "archival_tag")
        if tkind == "tilt_micro_badge":
            card = render_tilt_micro_badge(label=tt["label"])
        elif tkind == "split_comparison":
            card = render_split_comparison_tag(
                left_title=tt["left_title"],
                left_sub=tt["left_sub"],
                right_title=tt["right_title"],
                right_sub=tt["right_sub"],
            )
        else:
            card = render_archival_title_tag(title=tt["title"], era=tt["era"], theme=tt.get("theme", "light"))
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    for med in tl["overlays"]["medallions"]:
        mid = med["id"]
        card = render_medallion_card(
            portrait_path=STUDIO_DIR / med["portrait_src"],
            name=med["name"],
            era=med["era"],
            bg_tint_outer=tuple(med["bg_tint_outer"]),
            portrait_scale=1.02,
            portrait_y_offset=4.0,
        )
        cx, cy = med["center_xy"]
        cards_info[mid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / med["resting_overlay_png"])

    for zc in tl["overlays"]["zodiac_callouts"]:
        zid = zc["id"]
        card = render_zodiac_callout_pill(
            label=zc["label"],
            glyph_kind=zc["glyph_kind"],
            accent_rgb=tuple(zc["accent_rgb"]),
            boost_glow=bool(zc.get("boost_glow", False)),
        )
        cx, cy = zc["center_xy"]
        cards_info[zid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / zc["resting_overlay_png"])

    fw = tl["overlays"]["finale_watermark"]
    render_finale_whisper_watermark(STUDIO_DIR / fw["png"], fw["text"])

    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=int(cap.get("y_center", 1560)),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP12_DIR / "timeline.json").read_text())
    cards = build_all_ep12_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale watermark.")
