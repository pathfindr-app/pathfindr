#!/usr/bin/env python3
"""
Build all tactile archival CELESTIAL_EMERALD + ARCHIVAL_SUN overlays for Episode 37
("Why Ancient Yoga, Zen, and Qi All Timed Human Breath to the Movements of the Sky"),
locked to Pathfindr Celestial Story Studio's Batch 6 gold-standard typography & safe zones:
  - Font: Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans, ZERO tofu!
  - Theme: CELESTIAL_EMERALD (Archival Sage Green Cardstock — deep forest-jade plaques, burnished solar-gold & celadon-sage bezels) + ARCHIVAL_SUN
  - Top Plaques: Opaque solid-underneath 2x-supersampled plaques strictly in y = 116..248 (`cy=182`, `CH=132`), 0.00s seamless handovers.
  - Beat 02 Elastic Surya Lotus Medallion Pop-In (`popin_surya_qi_breath.png`) + `SURYA · PRANA & QI` pill.
  - Beat 04 Three Pixel-Locked 2x PIL Hairline Callouts with Haloed Circular Elbows (`draw_clean_polyline`),
    each anchored 20px inside its pill and pointing flush onto the Colab G4 Cycles GP Surya & 24 Solar Terms disc:
      1) `PRANA & QI · BREATH OF THE SKY` -> central glowing Surya Sun core rim `(538, 1044)`
      2) `12 SURYA SOLAR STATIONS` -> upper-left golden Surya Solar Station node `(278, 796)`
      3) `24 DAOIST SOLAR TERMS (15°)` -> outer 24 Daoist Solar Terms ring & 15° tick `(842, 666)`
  - Beat 07 Finale Opaque Forest-Jade Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `Mindful Sky Rhythms · Follow & Join Our Community`)
    + delicate burnished-gold double neatline frame over strict 1.0x uncropped CELESTIAL_EMERALD 360° Zenith!
  - 22 Word-Exact 2x-Supersampled Captions strictly inside y = 1482..1608 (`y_center=1545`, max 2 lines).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP37_DIR = STUDIO_DIR / "episodes" / "37-yoga-zen-chi-cosmic-rhythm"
OVERLAYS_DIR = EP37_DIR / "edit" / "overlays"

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
    widths = [draw.textlength(" ", font=font) * 1.05 if ch == " " else draw.textlength(ch, font=font) for ch in text]
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    bb_ref = draw.textbbox((0, 0), "HY", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    x = center_x - total_w / 2.0
    y = center_y - ref_h / 2.0 - bb_ref[1]
    for ch, w in zip(text, widths):
        if ch != " ":
            draw.text((x, y), ch, font=font, fill=fill)
        x += w + tracking


def render_top_plaque(line1: str, line2: str, accent: str = "solar_gold") -> Image.Image:
    """
    2x-supersampled opaque CELESTIAL_EMERALD deep forest-jade top header plaque (`780x132` px RGBA).
    When centered at `(540, 182)`, spans `y = 116..248` — strictly inside `y = 116..248`!
    """
    S = 2
    CW, CH = 780, 132
    cw, ch = CW * S, CH * S
    x0, y0 = int(12 * S), int(6 * S)
    x1, y1 = cw - int(12 * S), ch - int(6 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Deep emerald-forest drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(4, 16, 12, 162),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    # Opaque deep CELESTIAL_EMERALD forest-jade body + solar-gold or celadon-sage double bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(12, 34, 28, 250))

    if accent == "sage_jade":
        outer_bd = (162, 218, 190, 250)
        line1_col = (246, 252, 246, 255)
        line2_col = (188, 234, 208, 255)
        rule_col = (162, 218, 190, 180)
    else:
        outer_bd = (226, 188, 108, 252)
        line1_col = (254, 232, 158, 255)
        line2_col = (244, 240, 226, 255)
        rule_col = (226, 188, 108, 188)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=outer_bd, width=int(2.4 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(244, 238, 214, 86),
        width=int(1.0 * S),
    )

    # 4 engraved brass/jade corner studs
    sr = int(2.4 * S)
    for sx in (x0 + int(16 * S), x1 - int(16 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=outer_bd)

    # Line 1: Bold EB Garamond tracked uppercase title
    sz1 = 33 if len(line1) <= 24 else (28 if len(line1) <= 30 else 25)
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(39 * S), line1, f1, line1_col, tracking=1.8 * S)

    # Hairline divider + center diamond
    div_y = y0 + int(69 * S)
    cd.line([(cx - int(185 * S), div_y), (cx - int(11 * S), div_y)], fill=rule_col, width=int(1.2 * S))
    cd.line([(cx + int(11 * S), div_y), (cx + int(185 * S), div_y)], fill=rule_col, width=int(1.2 * S))
    dr = int(3.8 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=outer_bd)

    # Line 2: Crisp EB Garamond italic subtitle
    sz2 = 24 if len(line2) <= 46 else 22
    f2 = load_serif(int(sz2 * S), weight=550, italic=True)
    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(94 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=line2_col)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def _draw_beacon_dot(canvas: Image.Image, x: float, y: float, rgb: tuple, S: int, dark_ring: bool = True):
    glow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r_g = int(10 * S)
    gd.ellipse([x - r_g, y - r_g, x + r_g, y + r_g], fill=(*rgb, 130))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    if dark_ring:
        r_d = int(7.4 * S)
        d.ellipse([x - r_d, y - r_d, x + r_d, y + r_d], fill=(10, 28, 22, 238))
    r_o = int(5.0 * S)
    r_i = int(2.4 * S)
    d.ellipse([x - r_o, y - r_o, x + r_o, y + r_o], fill=(*rgb, 252))
    d.ellipse([x - r_i, y - r_i, x + r_i, y + r_i], fill=(255, 253, 245, 255))


def _draw_hairline_pill(
    canvas: Image.Image,
    cx: float,
    cy: float,
    text: str,
    accent_rgb: tuple,
    text_rgba: tuple,
    S: int,
    font_size: int = 20,
    tracking: float = 1.1,
    pad_x: int = 24,
    pill_h: int = 56,
):
    """Draw a 2x-supersampled CELESTIAL_EMERALD forest-jade pill centered at (cx, cy) and return (x0, y0, x1, y1)."""
    d_tmp = ImageDraw.Draw(canvas)
    f = load_serif(int(font_size * S), weight=750, italic=False)
    tw = tracked_text_width(d_tmp, text, f, tracking * S)
    pw = min(canvas.width - int(64 * S), tw + int(pad_x * 2 * S))
    ph = int(pill_h * S)
    x0 = cx - pw / 2.0
    y0 = cy - ph / 2.0
    x1 = cx + pw / 2.0
    y1 = cy + ph / 2.0
    rad = int(18 * S)

    shad = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(4, 16, 12, 174),
    )
    shad = shad.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(shad)

    card = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=rad,
        fill=(12, 34, 28, 250),
        outline=(*accent_rgb, 250),
        width=int(2.2 * S),
    )
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(244, 238, 214, 82),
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
    shadow_rgba: tuple = (10, 28, 22, 236),
    shadow_extra_px: float = 3.4,
):
    """
    Draw a razor-clean 2x-supersampled polyline with circular elbow-join discs (zero miter gaps)
    and a deep forest-jade halo backing stroke for crisp legibility over both dark emerald sky & bright sage disc.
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


def render_gp_callout_prana_qi() -> Image.Image:
    """
    Beat 04 GP Callout 1: `PRANA & QI · BREATH OF THE SKY` centered cleanly on the calm lower sage-jade disc
    at `(540, 1392)` (`y=1364..1420`, 62px clear above captions at y=1482!), with a solar-gold haloed
    circular-elbow polyline anchored 20px inside pill top at `(538, 1384)` rising cleanly up the open central
    symmetry channel flush onto the bottom rim of the glowing central Surya Sun core at `(538, 1044)`.
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (234, 198, 118)
    line_col = (*gold, 248)

    # Anchored 20px inside pill top (pill top y=1364 -> start y=1384) -> flush to Surya Sun core rim (538, 1044)
    draw_clean_polyline(
        canvas,
        [(538 * S, 1384 * S), (538 * S, 1044 * S)],
        stroke_rgba=line_col,
        width_px=2.1,
        S=S,
        shadow_rgba=(10, 28, 22, 238),
        shadow_extra_px=3.4,
    )
    _draw_beacon_dot(canvas, 538 * S, 1044 * S, gold, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        540 * S,
        1392 * S,
        "PRANA & QI  ·  BREATH OF THE SKY",
        accent_rgb=gold,
        text_rgba=(254, 234, 162, 255),
        S=S,
        font_size=19,
        tracking=1.1,
        pad_x=26,
        pill_h=56,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_surya_12() -> Image.Image:
    """
    Beat 04 GP Callout 2: `12 SURYA SOLAR STATIONS` centered cleanly in upper-left forest sky at `(322, 342)`
    (`y=314..370`, 66px clear below top plaque & 68px clear above Callout 3!), with a burnished-gold haloed
    circular-elbow polyline anchored 20px inside pill bottom at `(316, 350)` routing via circular elbows
    `(316, 524) -> (278, 524)` flush onto the upper-left Surya Namaskar Solar Station node at `(278, 796)`.
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (232, 196, 116)
    line_col = (*gold, 248)

    # Anchored 20px inside pill bottom (pill bottom y=370 -> start y=350) -> circular elbows -> Surya Node (278, 796)
    draw_clean_polyline(
        canvas,
        [(316 * S, 350 * S), (316 * S, 524 * S), (278 * S, 524 * S), (278 * S, 796 * S)],
        stroke_rgba=line_col,
        width_px=2.1,
        S=S,
        shadow_rgba=(8, 24, 18, 238),
        shadow_extra_px=3.4,
    )
    _draw_beacon_dot(canvas, 278 * S, 796 * S, gold, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        322 * S,
        342 * S,
        "12 SURYA SOLAR STATIONS",
        accent_rgb=gold,
        text_rgba=(254, 234, 162, 255),
        S=S,
        font_size=19,
        tracking=1.1,
        pad_x=24,
        pill_h=56,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_daoist_24() -> Image.Image:
    """
    Beat 04 GP Callout 3: `24 DAOIST SOLAR TERMS (15°)` centered cleanly in upper-right forest sky at `(716, 466)`
    (`y=438..494`, well clear of Callout 2 & disc!), with a luminous celadon-sage haloed circular-elbow polyline
    anchored 20px inside pill bottom at `(784, 474)` routing via circular elbows `(784, 558) -> (842, 558)`
    flush onto the outer 24 Daoist Solar Terms ring & 15° tick at `(842, 666)`.
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    jade = (168, 226, 196)
    line_col = (*jade, 248)

    # Anchored 20px inside pill bottom (pill bottom y=494 -> start y=474) -> circular elbows -> 24-Term outer tick (842, 666)
    draw_clean_polyline(
        canvas,
        [(784 * S, 474 * S), (784 * S, 558 * S), (842 * S, 558 * S), (842 * S, 666 * S)],
        stroke_rgba=line_col,
        width_px=2.1,
        S=S,
        shadow_rgba=(8, 24, 18, 238),
        shadow_extra_px=3.4,
    )
    _draw_beacon_dot(canvas, 842 * S, 666 * S, jade, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        716 * S,
        466 * S,
        "24 DAOIST SOLAR TERMS (15°)",
        accent_rgb=jade,
        text_rgba=(244, 252, 246, 255),
        S=S,
        font_size=19,
        tracking=1.0,
        pad_x=22,
        pill_h=56,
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
    2x-supersampled true-RGBA medallion pop-in card (`popin_surya_qi_breath.png`)
    with clean alpha-fringe trim, warm solar-gold halo, and crisp opaque CELESTIAL_EMERALD nameplate.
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
    pill_w = int(pill_w_px * S) if pill_w_px else max(int(580 * S), min(int(720 * S), iw + int(120 * S)))
    cw = max(iw, pill_w) + pad * 2
    ch = ih + pill_h + pad * 2 + int(12 * S)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    ix = (cw - iw) // 2
    iy = pad

    alpha = scaled.split()[3]
    if dark_bg:
        halo = Image.new("RGBA", scaled.size, (242, 208, 128, 0))
        halo.putalpha(alpha.point(lambda p: int(p * 0.44)))
        hl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        hl.alpha_composite(halo, (ix, iy))
        hl = hl.filter(ImageFilter.GaussianBlur(radius=14 * S))
        canvas.alpha_composite(hl)
    else:
        shad = Image.new("RGBA", scaled.size, (12, 30, 24, 0))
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
    psd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(6 * S), px1 + int(4 * S), py1 + int(6 * S)],
        radius=rad,
        fill=(4, 16, 12, 160),
    )
    p_shad = p_shad.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(p_shad)

    pl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=(12, 34, 28, 250), outline=(226, 188, 108, 252), width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(244, 238, 214, 86),
        width=int(1.0 * S),
    )

    sz1 = 24 if len(pill_title) > 25 else 26
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int(30 * S), pill_title, f1, (254, 232, 158, 255), tracking=1.4 * S)

    f2 = load_serif(int(21 * S), weight=550, italic=True)
    w2 = pd.textlength(pill_sub, font=f2)
    bb2 = pd.textbbox((0, 0), pill_sub, font=f2)
    h2 = bb2[3] - bb2[1]
    pd.text((cx - w2 / 2.0, py0 + int(62 * S) - h2 / 2.0 - bb2[1]), pill_sub, font=f2, fill=(244, 240, 226, 252))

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
    2x-supersampled high-contrast CELESTIAL_EMERALD / ARCHIVAL_SUN EB Garamond editorial caption pill
    locked STRICTLY inside y = 1482..1608! 2 lines max (`box_h <= 120px` -> `y = 1485..1605`). ZERO DejaVu Sans!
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

    if theme == "sun_dark":
        shadow_col = (24, 18, 10, 148)
        bg_col = (18, 34, 26, 246)
        border_col = (226, 188, 108, 238)
        base_col = (250, 246, 234, 255)
        hi_col = (254, 224, 130, 255)
    else:
        shadow_col = (4, 14, 10, 170)
        bg_col = (12, 34, 28, 244)
        border_col = (222, 188, 114, 228)
        base_col = (248, 246, 236, 255)
        hi_col = (254, 224, 130, 255)

    draw.rounded_rectangle([x0, y0 + 5 * S, x1, y1 + 5 * S], radius=22 * S, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22 * S, fill=bg_col, outline=border_col, width=int(2.2 * S))

    bb_ref = draw.textbbox((0, 0), "Ag", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    total_text_h = (len(lines) - 1) * line_h + ref_h
    y_cursor = (y0 + y1) / 2.0 - total_text_h / 2.0 - bb_ref[1]
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.resize((W, H), Image.Resampling.LANCZOS).save(out_path)
    return out_path


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Beat 07 Finale Opaque Forest-Jade Top Header Plaque strictly in `y = 116..248` (`cy=182`, `CH=132`)
    + whisper-thin burnished-gold double neatline frame over strict 1.0x uncropped CELESTIAL_EMERALD Zenith!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    draw.rectangle([38, 46, W - 38, H - 46], outline=(228, 198, 132, 168), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(228, 198, 132, 96), width=1)

    plaque = render_top_plaque(line1, line2, accent="solar_gold")
    img.alpha_composite(plaque, (W // 2 - plaque.width // 2, 182 - plaque.height // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep37_overlays(tl: dict) -> dict:
    """
    Build all Episode 37 CELESTIAL_EMERALD + ARCHIVAL_SUN animated overlays:
      - 6 seamless 0.00s top plaques (`y=116..248`)
      - 3 pixel-locked 2x GP hairline callouts with haloed circular elbows (`draw_clean_polyline`)
      - 1 elastic Surya Lotus Qi medallion pop-in
      - 1 finale header plaque + champagne-gold double neatline frame
      - 22 2x-supersampled word-exact captions (`y=1482..1608`)
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    for tp in tl["overlays"]["top_plaques"]:
        pid = tp["id"]
        card = render_top_plaque(tp["line1"], tp["line2"], accent=tp.get("accent", "solar_gold"))
        cx, cy = tp["center_xy"]
        cards_info[pid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tp["resting_overlay_png"])

    gp_builders = {
        "callout_prana_qi": render_gp_callout_prana_qi,
        "callout_surya_12": render_gp_callout_surya_12,
        "callout_daoist_24": render_gp_callout_daoist_24,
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
    tl = json.loads((EP37_DIR / "edit" / "timeline.json").read_text())
    cards = build_all_ep37_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} 2x captions, and finale header plaque.")
