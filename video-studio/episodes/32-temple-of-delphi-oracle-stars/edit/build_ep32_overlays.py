#!/usr/bin/env python3
"""
Build all tactile archival ROSE_AMETHYST overlays for Episode 32
("The Temple of Delphi: Earth Vapors, Dreams, and Apollo's Sky Calendar"),
locked to Pathfindr Celestial Story Studio's Batch 6 museum typography & safe zones:
  - Font: Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans!
  - Theme: Female-Facing ROSE_AMETHYST (deep plum-amethyst velvet plaques, champagne rose-gold & blush-pearl bezels)
  - Top Plaques: Opaque solid-underneath 2x-supersampled plaques strictly in y = 116..248 (`cy=182`, `CH=132`).
  - Beat 02b Elastic 2K Bronze Delphic Tripod Medallion Pop-In (`popin_delphi_tripod_oracle.png`).
  - Beat 03b 3 Precision 2x PIL Hairline Callouts with haloed circular elbows (`draw_clean_polyline`)
    pixel-locked to Colab G4 Cycles GP (`ep32_gp_delphi_faults_stars.mp4`, strict 1.0x uncropped):
      1) `INTERSECTING FAULT LINES` -> dual rose leaders flush to Fault B (215, 1328) & Fault A (675, 1388)
      2) `ETHYLENE VAPOR · OMPHALOS` -> misty-sage leaders flush to vapor plume (485, 892) & Omphalos orb (586, 1098)
      3) `DELPHINUS · 7TH-DAY MOON` -> champagne-gold leaders flush to Delphinus crown (458, 354) & 7th-day Moon (992, 684)
  - Beat 06 Finale Opaque Plum-Amethyst Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` +
    `DELPHI · ARCHIVAL ROSE SKY`) + delicate champagne rose-gold double neatline frame.
  - 24 Word-Exact 2x-Supersampled Captions strictly inside y = 1482..1608 (`y_center=1545`, 2 lines max).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP32_DIR = STUDIO_DIR / "episodes" / "32-temple-of-delphi-oracle-stars"
OVERLAYS_DIR = EP32_DIR / "edit" / "overlays"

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


def render_top_plaque(line1: str, line2: str, accent: str = "rose_gold") -> Image.Image:
    """
    2x-supersampled opaque ROSE_AMETHYST velvet top header plaque (`780x132` px RGBA).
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

    # Deep plum-velvet drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(14, 4, 12, 152),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    # Opaque deep plum-amethyst body + rose-gold or blush-pearl double bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(34, 15, 30, 250))

    if accent == "blush_pearl":
        outer_bd = (236, 186, 202, 250)
        line1_col = (254, 244, 246, 255)
        line2_col = (248, 214, 224, 255)
        rule_col = (236, 186, 202, 178)
    else:
        outer_bd = (226, 182, 118, 252)
        line1_col = (254, 232, 162, 255)
        line2_col = (250, 236, 238, 255)
        rule_col = (226, 182, 118, 185)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=outer_bd, width=int(2.4 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(252, 234, 226, 90),
        width=int(1.0 * S),
    )

    # 4 engraved rose-gold corner studs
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
        r_d = int(7.2 * S)
        d.ellipse([x - r_d, y - r_d, x + r_d, y + r_d], fill=(34, 15, 30, 232))
    r_o = int(5.0 * S)
    r_i = int(2.4 * S)
    d.ellipse([x - r_o, y - r_o, x + r_o, y + r_o], fill=(*rgb, 250))
    d.ellipse([x - r_i, y - r_i, x + r_i, y + r_i], fill=(255, 252, 246, 255))


def _draw_hairline_pill(
    canvas: Image.Image,
    cx: float,
    cy: float,
    text: str,
    accent_rgb: tuple,
    text_rgba: tuple,
    S: int,
    font_size: int = 20,
    tracking: float = 1.2,
    pad_x: int = 26,
    pill_h: int = 56,
):
    """Draw a 2x-supersampled ROSE_AMETHYST dark-plum pill centered at (cx, cy) and return (x0, y0, x1, y1)."""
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
        fill=(14, 4, 12, 165),
    )
    shad = shad.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(shad)

    card = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=rad,
        fill=(34, 15, 30, 248),
        outline=(*accent_rgb, 250),
        width=int(2.2 * S),
    )
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(252, 238, 232, 78),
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
    shadow_rgba: tuple = (34, 15, 30, 228),
    shadow_extra_px: float = 3.0,
):
    """
    Draw a razor-clean 2x-supersampled polyline with circular elbow-join discs (zero miter gaps)
    and a deep plum-amethyst halo backing stroke for unmistakable contrast over bright cream cardstock.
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


def render_gp_callout_fault_lines() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 03b GP Diorama:
    `INTERSECTING FAULT LINES` pill centered at (405, 1412) with dual haloed rose-blush polylines
    pointing flush to BOTH intersecting tectonic fault lines beneath the Omphalos:
      - Fault B (SW-NE) at (215, 1328)
      - Fault A (NW-SE) at (675, 1388)
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    rose = (242, 168, 178)
    line_col = (*rose, 245)

    pill_cx = 405 * S
    pill_cy = 1412 * S

    # Left leader: starts inside pill top at (232, 1390) -> crisp circular elbow to (215, 1362) -> flush onto Fault B (215, 1328)
    draw_clean_polyline(
        canvas,
        [(232 * S, 1392 * S), (215 * S, 1392 * S), (215 * S, 1328 * S)],
        stroke_rgba=line_col,
        width_px=2.1,
        S=S,
        shadow_rgba=(34, 15, 30, 236),
        shadow_extra_px=3.4,
    )

    # Right leader: starts inside pill right at (585, 1412) -> horizontal to (675, 1412) -> circular elbow up to Fault A (675, 1388)
    draw_clean_polyline(
        canvas,
        [(585 * S, 1412 * S), (675 * S, 1412 * S), (675 * S, 1388 * S)],
        stroke_rgba=line_col,
        width_px=2.1,
        S=S,
        shadow_rgba=(34, 15, 30, 236),
        shadow_extra_px=3.4,
    )

    _draw_beacon_dot(canvas, 215 * S, 1328 * S, rose, S, dark_ring=True)
    _draw_beacon_dot(canvas, 675 * S, 1388 * S, rose, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "INTERSECTING FAULT LINES",
        accent_rgb=rose,
        text_rgba=(254, 240, 244, 255),
        S=S,
        font_size=20,
        tracking=1.1,
        pad_x=24,
        pill_h=56,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_ethylene_omphalos() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 03b GP Diorama:
    `ETHYLENE VAPOR · OMPHALOS` pill centered in open right dark sky at (796, 902) with dual haloed
    misty pearl-sage polylines pointing flush to:
      - Rising ethylene vapor plume at (485, 892)
      - Glowing Omphalos orb edge at (586, 1098)
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    vapor = (174, 226, 216)
    line_col = (*vapor, 242)

    pill_cx = 796 * S
    pill_cy = 902 * S

    # Left leader to ethylene vapor plume (485, 892) — start 22px inside pill so join is 100% flush with zero gap!
    draw_clean_polyline(
        canvas,
        [(632 * S, 892 * S), (485 * S, 892 * S)],
        stroke_rgba=line_col,
        width_px=2.0,
        S=S,
        shadow_rgba=(28, 12, 26, 225),
        shadow_extra_px=3.2,
    )

    # Bottom leader with crisp circular elbow down and left to Omphalos orb edge (586, 1098)
    draw_clean_polyline(
        canvas,
        [(682 * S, 922 * S), (682 * S, 1098 * S), (586 * S, 1098 * S)],
        stroke_rgba=line_col,
        width_px=2.0,
        S=S,
        shadow_rgba=(28, 12, 26, 225),
        shadow_extra_px=3.2,
    )

    _draw_beacon_dot(canvas, 485 * S, 892 * S, vapor, S, dark_ring=True)
    _draw_beacon_dot(canvas, 586 * S, 1098 * S, vapor, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "ETHYLENE VAPOR  ·  OMPHALOS",
        accent_rgb=vapor,
        text_rgba=(232, 252, 248, 255),
        S=S,
        font_size=19,
        tracking=1.0,
        pad_x=22,
        pill_h=56,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_delphinus_moon() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for Beat 03b GP Diorama:
    `DELPHINUS · 7TH-DAY MOON` pill centered cleanly at (540, 298) below the top plaque
    with dual haloed champagne rose-gold polylines pointing flush to:
      - 5-Star Delphinus crown star at (458, 354)
      - Glowing 7th-day Moon on right at (992, 684)
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (234, 192, 126)
    line_col = (*gold, 242)

    pill_cx = 540 * S
    pill_cy = 298 * S

    # Straight leader down from pill bottom into Delphinus crown (458, 354)
    draw_clean_polyline(
        canvas,
        [(458 * S, 318 * S), (458 * S, 354 * S)],
        stroke_rgba=line_col,
        width_px=2.0,
        S=S,
        shadow_rgba=(28, 12, 26, 225),
        shadow_extra_px=3.0,
    )

    # Right stepped leader routing cleanly through open dark sky to 7th-day Moon (992, 684) — start inside pill for flush join!
    draw_clean_polyline(
        canvas,
        [(708 * S, 298 * S), (934 * S, 298 * S), (934 * S, 684 * S), (992 * S, 684 * S)],
        stroke_rgba=line_col,
        width_px=2.0,
        S=S,
        shadow_rgba=(28, 12, 26, 225),
        shadow_extra_px=3.0,
    )

    _draw_beacon_dot(canvas, 458 * S, 354 * S, gold, S, dark_ring=True)
    _draw_beacon_dot(canvas, 992 * S, 684 * S, gold, S, dark_ring=True)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "DELPHINUS  ·  7TH-DAY MOON",
        accent_rgb=gold,
        text_rgba=(254, 236, 174, 255),
        S=S,
        font_size=20,
        tracking=1.1,
        pad_x=26,
        pill_h=54,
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
    2x-supersampled transparent RGBA medallion pop-in card (Bronze Delphic Tripod)
    with clean alpha-fringe trim, warm rose-gold halo, and opaque ROSE_AMETHYST nameplate underneath.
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
        halo = Image.new("RGBA", scaled.size, (242, 204, 148, 0))
        halo.putalpha(alpha.point(lambda p: int(p * 0.46)))
        hl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        hl.alpha_composite(halo, (ix, iy))
        hl = hl.filter(ImageFilter.GaussianBlur(radius=14 * S))
        canvas.alpha_composite(hl)
    else:
        shad = Image.new("RGBA", scaled.size, (46, 22, 34, 0))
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
        fill=(14, 4, 12, 152),
    )
    p_shad = p_shad.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(p_shad)

    pl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle(
        [px0, py0, px1, py1],
        radius=rad,
        fill=(34, 15, 30, 248),
        outline=(226, 182, 118, 250),
        width=int(2.4 * S),
    )
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(252, 236, 224, 82),
        width=int(1.0 * S),
    )

    sz1 = 24 if len(pill_title) > 26 else 26
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int(30 * S), pill_title, f1, (254, 232, 162, 255), tracking=1.4 * S)

    f2 = load_serif(int(21 * S), weight=550, italic=True)
    w2 = pd.textlength(pill_sub, font=f2)
    bb2 = pd.textbbox((0, 0), pill_sub, font=f2)
    h2 = bb2[3] - bb2[1]
    pd.text((cx - w2 / 2.0, py0 + int(62 * S) - h2 / 2.0 - bb2[1]), pill_sub, font=f2, fill=(250, 236, 238, 250))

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
    2x-supersampled high-contrast ROSE_AMETHYST EB Garamond editorial caption pill
    locked STRICTLY inside y = 1482..1608! 2 lines max (`box_h <= 120px`). ZERO DejaVu Sans!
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
        shadow_col = (46, 22, 34, 62)
        bg_col = (252, 242, 240, 246)
        border_col = (204, 152, 128, 232)
        base_col = (42, 20, 32, 255)
        hi_col = (168, 52, 74, 255)
    else:
        # Rich deep plum-amethyst velvet with champagne rose-gold border — ultra-legible over both dark & blush scenes!
        shadow_col = (14, 4, 12, 168)
        bg_col = (34, 15, 30, 244)
        border_col = (228, 184, 126, 228)
        base_col = (252, 244, 240, 255)
        hi_col = (255, 222, 134, 255)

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
    Beat 06 Finale Opaque Plum-Amethyst Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `DELPHI · ARCHIVAL ROSE SKY`)
    strictly in `y = 116..248` (`cy=182`, `CH=132`) + whisper-thin champagne rose-gold double neatline frame!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Museum-grade hairline double neatline frame in soft champagne rose-gold
    draw.rectangle([38, 46, W - 38, H - 46], outline=(236, 198, 152, 156), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(236, 198, 152, 86), width=1)

    plaque = render_top_plaque(line1, line2, accent="rose_gold")
    img.alpha_composite(plaque, (W // 2 - plaque.width // 2, 182 - plaque.height // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep32_overlays(tl: dict) -> dict:
    """
    Build all Episode 32 animated overlays (7 seamless ROSE_AMETHYST top plaques,
    3 pixel-locked GP hairline callouts with haloed circular elbows, Bronze Delphic Tripod
    medallion pop-in, finale header plaque, and 24 2x-supersampled captions).
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    for tp in tl["overlays"]["top_plaques"]:
        pid = tp["id"]
        card = render_top_plaque(tp["line1"], tp["line2"], accent=tp.get("accent", "rose_gold"))
        cx, cy = tp["center_xy"]
        cards_info[pid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tp["resting_overlay_png"])

    gp_builders = {
        "callout_fault_lines": render_gp_callout_fault_lines,
        "callout_ethylene_omphalos": render_gp_callout_ethylene_omphalos,
        "callout_delphinus_moon": render_gp_callout_delphinus_moon,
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
    tl = json.loads((EP32_DIR / "edit" / "timeline.json").read_text())
    cards = build_all_ep32_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
