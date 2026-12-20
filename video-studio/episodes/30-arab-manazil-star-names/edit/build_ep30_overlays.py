#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 30 ("Why Almost Every Bright Star in Western Astronomy Has an Arabic Name"),
locked to Pathfindr Celestial Story Studio's Batch 5 zero-defect museum typography & safe zones:
  - Font: 100% Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans, ZERO Avenir Next, ZERO tofu boxes!
    Verified clean glyphs for Córdoba (Ó/ó), Manāzil (Ā/ā), Al-Thurayyā, Banāt Na'sh, ·, —, →.
  - Top Plaques: 6 opaque dark-twilight gold/cyan-bezeled plaques strictly in y = 115..249 (`cy=182`, `CH=132`), 0.00s seamless handovers.
  - Beat 06 Elastic Engraved Brass Astrolabe Pop-In (`popin_arabic_star_astrolabe.png`) + `GOLDEN AGE BRASS ASTROLABE` nameplate.
  - Beat 07 Crisp 2x-Supersampled In-Scene PIL Hairline Callouts for the uncropped 1.0x Blender GP Arabic Star Anatomy:
      1) `RIGEL · FOOT` with ice-cyan hairline rising straight to Rigel's measured ring bottom rim `(502, 1189)`
      2) `BETELGEUSE · HAND` with warm-amber hairline dropping straight to Betelgeuse's measured ring top rim `(299, 773)`
      3) `ALDEBARAN · FOLLOWER` with champagne-gold hairline rising to Aldebaran's measured ring bottom rim `(668, 942)`
  - 3 Archival Event Badges (`28 MANĀZIL`, `BANĀT NA'SH · CELESTIAL BIER`, `THE PLEIADES · AL-THURAYYĀ`).
  - Beat 09 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · GREEK MYTH, ARABIC STARS`)
    + museum double-hairline gold neatline frame.
  - 22 Word-Exact 2x-Supersampled Editorial Captions strictly inside y = 1480..1610 (`y_center=1545`, 2 lines max).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP30_DIR = STUDIO_DIR / "episodes" / "30-arab-manazil-star-names"
EDIT_DIR = EP30_DIR / "edit"
OVERLAYS_DIR = EDIT_DIR / "overlays"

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
    sz2 = 24 if len(line2) <= 44 else (21 if len(line2) <= 56 else 19)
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
    gd.ellipse([x - r_g, y - r_g, x + r_g, y + r_g], fill=(*rgb, 118))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    r_o = int(5.2 * S)
    r_i = int(2.6 * S)
    d.ellipse([x - r_o, y - r_o, x + r_o, y + r_o], fill=(*rgb, 248))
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
    pad_x: int = 30,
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
    sd.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(2, 6, 14, 165))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(shad)

    card = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 246), outline=(*accent_rgb, 250), width=int(2.2 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 240, 212, 76),
        width=int(1.0 * S),
    )
    draw_tracked_text(cd, cx, cy, text, f, text_rgba, tracking=tracking * S)
    canvas.alpha_composite(card)
    return x0, y0, x1, y1


def render_gp_callout_big_dipper_litter() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled glowing Big Dipper (`Banāt Na'sh`) star diagram for Beat 04b:
    Real IAU J2000 7-star Big Dipper geometry projected crisply over our Pathfindr slate-blue cardstock sky:
      - 4-star trapezoidal `CELESTIAL FUNERAL LITTER` (Dubhe, Merak, Phecda, Megrez) highlighted in warm gold
      - 3 curved handle stars (`3 MOURNING DAUGHTERS`: Alioth, Mizar, Alkaid) highlighted in luminous ice-cyan
      - Soft deep-twilight backdrop halo behind lines & stars for razor-sharp legibility over slate-blue cardstock!
    Zero overlap with Top Plaque (`y=116..248`), Badge (`y=1242..1348`), or Captions (`y=1484..1606`)!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (242, 204, 114)
    cyan = (158, 232, 252)

    # Authentic IAU J2000 Big Dipper projection in 1080x1920 space (cleanly framed in y=775..975, x=210..880)
    dubhe = (221, 775)
    merak = (210, 916)
    phecda = (409, 975)
    megrez = (472, 873)
    alioth = (614, 858)
    mizar = (727, 836)
    alkaid = (880, 917)

    litter_pts = [dubhe, merak, phecda, megrez, dubhe]
    daughters_pts = [megrez, alioth, mizar, alkaid]

    # Soft deep-twilight contrast halo behind asterism so lines & stars pop crisply over slate-blue cardstock
    scrim = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    sd.line([(x * S, y * S) for x, y in litter_pts], fill=(8, 16, 30, 175), width=int(24 * S), joint="curve")
    sd.line([(x * S, y * S) for x, y in daughters_pts], fill=(8, 16, 30, 175), width=int(24 * S), joint="curve")
    for (x, y) in [dubhe, merak, phecda, megrez, alioth, mizar, alkaid]:
        rs = int(34 * S)
        sd.ellipse([x * S - rs, y * S - rs, x * S + rs, y * S + rs], fill=(8, 16, 30, 185))
    scrim = scrim.filter(ImageFilter.GaussianBlur(radius=16 * S))
    canvas.alpha_composite(scrim)

    # Soft golden/cyan glow layer for constellation lines + stars
    glow = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.line([(x * S, y * S) for x, y in litter_pts], fill=(246, 206, 114, 195), width=int(8 * S), joint="curve")
    gd.line([(x * S, y * S) for x, y in daughters_pts], fill=(152, 228, 252, 190), width=int(8 * S), joint="curve")
    for (x, y), col in [
        (dubhe, gold), (merak, gold), (phecda, gold), (megrez, gold),
        (alioth, cyan), (mizar, cyan), (alkaid, cyan),
    ]:
        r = int(20 * S)
        gd.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=(*col, 195))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=8 * S))
    canvas.alpha_composite(glow)

    d = ImageDraw.Draw(canvas)
    # Crisp dark-ink underlay stroke + bright metallic constellation lines
    d.line([(x * S, y * S) for x, y in litter_pts], fill=(10, 18, 32, 210), width=int(6.2 * S), joint="curve")
    d.line([(x * S, y * S) for x, y in daughters_pts], fill=(10, 18, 32, 210), width=int(6.2 * S), joint="curve")
    d.line([(x * S, y * S) for x, y in litter_pts], fill=(252, 228, 158, 250), width=int(3.2 * S), joint="curve")
    d.line([(x * S, y * S) for x, y in daughters_pts], fill=(208, 246, 255, 250), width=int(3.2 * S), joint="curve")

    # Star cores + dark contrast rim + bright metallic outer rings
    for (x, y), col, r_core in [
        (dubhe, gold, 10.0), (merak, gold, 8.8), (phecda, gold, 8.6), (megrez, gold, 7.6),
        (alioth, cyan, 10.0), (mizar, cyan, 9.0), (alkaid, cyan, 9.4),
    ]:
        rd = int((r_core + 9.0) * S)
        ro = int((r_core + 6.5) * S)
        ri = int(r_core * S)
        d.ellipse([x * S - rd, y * S - rd, x * S + rd, y * S + rd], fill=(10, 18, 32, 195))
        d.ellipse([x * S - ro, y * S - ro, x * S + ro, y * S + ro], outline=(*col, 245), width=int(2.2 * S))
        d.ellipse([x * S - ri, y * S - ri, x * S + ri, y * S + ri], fill=(255, 253, 246, 255))

    # Hairline 1: CELESTIAL FUNERAL LITTER (4 STARS) cleanly above bowl at (375, 585)
    # Connect straight down to midpoint of top edge of the bowl (Dubhe->Megrez at x=346, y=824)
    d.line([(346 * S, (585 + 31) * S), (346 * S, 816 * S)], fill=(10, 18, 32, 200), width=int(4.2 * S))
    d.line([(346 * S, (585 + 31) * S), (346 * S, 816 * S)], fill=(246, 214, 132, 248), width=int(2.0 * S))
    _draw_beacon_dot(canvas, 346 * S, 816 * S, gold, S)
    _draw_hairline_pill(
        canvas,
        388 * S,
        585 * S,
        "CELESTIAL FUNERAL LITTER  (4 STARS)",
        accent_rgb=gold,
        text_rgba=(252, 228, 152, 255),
        S=S,
        font_size=21,
        tracking=1.1,
        pad_x=24,
        pill_h=62,
    )

    # Hairline 2: 3 MOURNING DAUGHTERS cleanly below handle at (735, 1086)
    # Connect cleanly up to Mizar (middle mourning daughter at 727, 856)
    d.line([(727 * S, (1086 - 31) * S), (727 * S, 856 * S)], fill=(10, 18, 32, 200), width=int(4.2 * S))
    d.line([(727 * S, (1086 - 31) * S), (727 * S, 856 * S)], fill=(176, 238, 255, 248), width=int(2.0 * S))
    _draw_beacon_dot(canvas, 727 * S, 856 * S, cyan, S)
    _draw_hairline_pill(
        canvas,
        735 * S,
        1086 * S,
        "3 MOURNING DAUGHTERS",
        accent_rgb=cyan,
        text_rgba=(236, 250, 255, 255),
        S=S,
        font_size=21,
        tracking=1.3,
        pad_x=26,
        pill_h=62,
    )

    return canvas.resize((W, H), Image.Resampling.LANCZOS)


render_gp_callout_big_dipper_bier = render_gp_callout_big_dipper_litter


def render_gp_callout_rigel_foot() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 07 GP Arabic Star Anatomy:
    `RIGEL · FOOT` at (502, 1320) cleanly on the celadon astrolabe plinth (well above captions y=1480),
    with a crisp ice-cyan hairline rising straight up to Rigel's measured ring bottom rim `(502, 1188)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    cyan = (146, 224, 246)
    line_col = (156, 232, 252, 238)
    d = ImageDraw.Draw(canvas)

    rx = 502 * S
    pill_cy = 1320 * S
    pill_top = (1320 - 33) * S
    tip_y = 1188 * S

    d.line([(rx, pill_top), (rx, tip_y)], fill=line_col, width=int(1.9 * S))
    _draw_beacon_dot(canvas, rx, tip_y, cyan, S)

    _draw_hairline_pill(
        canvas,
        rx,
        pill_cy,
        "RIGEL  ·  FOOT",
        accent_rgb=cyan,
        text_rgba=(236, 250, 255, 255),
        S=S,
        font_size=24,
        tracking=1.6,
        pad_x=34,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_betelgeuse_hand() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 07 GP Arabic Star Anatomy:
    `BETELGEUSE · HAND` at (320, 565) in open dark navy sky above Orion,
    with a warm-amber hairline dropping straight down to Betelgeuse's measured ring top rim `(299, 773)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    amber = (242, 174, 102)
    line_col = (246, 184, 114, 238)
    d = ImageDraw.Draw(canvas)

    bx = 299 * S
    pill_cx = 320 * S
    pill_cy = 565 * S
    pill_bottom = (565 + 33) * S
    tip_y = 773 * S

    d.line([(bx, pill_bottom), (bx, tip_y)], fill=line_col, width=int(1.9 * S))
    _draw_beacon_dot(canvas, bx, tip_y, amber, S)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "BETELGEUSE  ·  HAND",
        accent_rgb=amber,
        text_rgba=(255, 234, 198, 255),
        S=S,
        font_size=24,
        tracking=1.5,
        pad_x=32,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_aldebaran_follower() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 07 GP Arabic Star Anatomy:
    `ALDEBARAN · FOLLOWER` at (778, 1042) cleanly in open navy sky below-right of Aldebaran
    (leaving the entire golden curved chasing arrow to the Pleiades 100% unobstructed!),
    with a crisp champagne-gold hairline rising up-left to Aldebaran's measured ring bottom rim `(668, 940)`!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (232, 194, 108)
    line_col = (238, 204, 122, 238)
    d = ImageDraw.Draw(canvas)

    pill_cx = 778 * S
    pill_cy = 1042 * S
    pill_top = (1042 - 33) * S
    ax_tip = 668 * S
    ay_tip = 940 * S

    # Clean elbow hairline from pill top-left -> vertical up to Aldebaran's gold ring rim
    d.line([(718 * S, pill_top), (ax_tip, 974 * S), (ax_tip, ay_tip)], fill=line_col, width=int(1.9 * S))
    _draw_beacon_dot(canvas, ax_tip, ay_tip, gold, S)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "ALDEBARAN  ·  FOLLOWER",
        accent_rgb=gold,
        text_rgba=(252, 228, 152, 255),
        S=S,
        font_size=23,
        tracking=1.4,
        pad_x=30,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_archival_badge(title: str, subtitle: str, accent: str = "cyan") -> Image.Image:
    """2x-supersampled compact opaque dark-twilight badge for astronomical highlights."""
    S = 2
    CW = 660 if len(title) > 22 else 520
    CH = 106
    cw, ch = CW * S, CH * S
    x0, y0 = int(12 * S), int(8 * S)
    x1, y1 = cw - int(12 * S), ch - int(8 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(2, 6, 14, 155))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    if accent == "cyan":
        bg = (10, 20, 36, 246)
        bd = (130, 214, 236, 248)
        c1 = (242, 248, 255, 255)
        c2 = (162, 228, 248, 250)
    else:
        bg = (10, 18, 32, 246)
        bd = (214, 176, 94, 250)
        c1 = (252, 224, 138, 255)
        c2 = (242, 234, 216, 245)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg, outline=bd, width=int(2.3 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(255, 244, 214, 72),
        width=int(1.0 * S),
    )

    f1 = load_serif(int(25 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(33 * S), title, f1, c1, tracking=1.4 * S)

    f2 = load_serif(int(21 * S), weight=550, italic=True)
    w2 = cd.textlength(subtitle, font=f2)
    bb2 = cd.textbbox((0, 0), subtitle, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(67 * S) - h2 / 2.0 - bb2[1]), subtitle, font=f2, fill=c2)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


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
    2x-supersampled transparent RGBA watercolor pop-in card (Engraved Brass Arabic Astrolabe)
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
    2 lines max (`box_h <= 122px` -> `y = 1484..1606`!). ZERO DejaVu Sans, ZERO Avenir Next!
    """
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_serif(44 * S, weight=700, italic=False)

    line_h = 46 * S
    pad_x, pad_y = 34 * S, 16 * S
    widths = [draw.textlength(ln, font=font) for ln in lines]
    if max(widths) > (W - 160) * S:
        font = load_serif(40 * S, weight=700, italic=False)
        widths = [draw.textlength(ln, font=font) for ln in lines]

    box_w = min((W - 88) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 4 * S

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1482.0 * S, min(1608.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    if theme == "light":
        shadow_col = (38, 28, 22, 58)
        bg_col = (250, 243, 230, 246)
        border_col = (198, 155, 73, 228)
        base_col = (36, 26, 22, 255)
        hi_col = (188, 62, 46, 255)
    else:
        shadow_col = (2, 6, 16, 162)
        bg_col = (10, 18, 32, 242)
        border_col = (232, 194, 106, 218)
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

    final_img = img.resize((W, H), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(out_path)
    return out_path


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Beat 09 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · GREEK MYTH, ARABIC STARS`)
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


def build_all_ep30_overlays(tl: dict) -> dict:
    """
    Build all Episode 30 animated overlays (6 seamless top plaques, 3 GP hairline callouts,
    3 archival badges, engraved brass astrolabe pop-in, finale header plaque, and 22 2x-supersampled captions).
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
        "callout_big_dipper_litter": render_gp_callout_big_dipper_litter,
        "callout_big_dipper_bier": render_gp_callout_big_dipper_litter,
        "callout_rigel_foot": render_gp_callout_rigel_foot,
        "callout_betelgeuse_hand": render_gp_callout_betelgeuse_hand,
        "callout_aldebaran_follower": render_gp_callout_aldebaran_follower,
    }
    for gc in tl["overlays"].get("gp_callouts", []):
        gid = gc["id"]
        card = gp_builders[gid]()
        cx, cy = gc["center_xy"]
        cards_info[gid] = (card, (cx, cy))
        card.save(STUDIO_DIR / gc["resting_overlay_png"])

    for bg in tl["overlays"].get("badges", []):
        bid = bg["id"]
        card = render_archival_badge(bg["title"], bg["subtitle"], accent=bg.get("accent", "cyan"))
        cx, cy = bg["center_xy"]
        cards_info[bid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / bg["resting_overlay_png"])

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
    tl = json.loads((EDIT_DIR / "timeline.json").read_text())
    cards = build_all_ep30_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
