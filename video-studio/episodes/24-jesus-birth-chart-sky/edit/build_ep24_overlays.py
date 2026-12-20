#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 24 ("What Would Jesus's Birth Chart Actually Look Like?"),
locked to Pathfindr Celestial Story Studio's Batch 4 zero-defect museum typography & safe zones:
  - Font: Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans, ZERO tofu boxes!
  - Top Plaques: Opaque dark-twilight gold/cyan-bezeled plaques strictly in y = 115..249 (`cy=182`, `CH=132`)
                 with seamless 0.00s handovers (ZERO blank gaps!).
  - Crisp In-Scene PIL Hairline Callouts on uncropped 1.0x `ep24_gp_bethlehem_dual_chart.mp4`:
      1) `DEC 25 · SUN IN EARLY CAPRICORN` (upper-left pointing cleanly to glowing gold Capricorn node `(422, 695)`!)
      2) `7 BCE · JUPITER + SATURN IN PISCES` (right-mid elbowed bracket pointing cleanly to twin cyan Jupiter `(810, 878)`
         and amber Saturn `(818, 935)` nodes!)
  - Elastic RGBA Pop-In Seals:
      1) `popin_capricorn_solstice_seal.png` (`SUN IN EARLY CAPRICORN · DEC 25, 1 BCE`)
      2) `popin_pisces_ichthys_seal.png` (`PISCES · THE ICHTHYS TWIN FISH`)
  - Beat 04 Royal Horoscope archival badge (`ROYAL HOROSCOPE · ARIES`).
  - Beat 05 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` / `BETHLEHEM · 31.70° N`)
    + delicate champagne-gold double neatline frame.
  - 25 Word-Exact Captions strictly inside y = 1480..1610 (`y_center=1545`, 2 lines max, high-contrast pill).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP24_DIR = STUDIO_DIR / "episodes" / "24-jesus-birth-chart-sky"
OVERLAYS_DIR = EP24_DIR / "edit" / "overlays"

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
    2x-supersampled opaque dark-twilight gold-bezeled top header plaque (`780x132` px RGBA).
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

    # Line 1: Bold EB Garamond tracked uppercase title (auto-fit long lines cleanly!)
    sz1 = 33 if len(line1) <= 24 else (29 if len(line1) <= 30 else 26)
    tr1 = 2.0 if len(line1) <= 26 else 1.3
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(39 * S), line1, f1, line1_col, tracking=tr1 * S)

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
    gd.ellipse([x - r_g, y - r_g, x + r_g, y + r_g], fill=(*rgb, 125))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    r_o = int(5.4 * S)
    r_i = int(2.7 * S)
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
    pad_x: int = 34,
    pill_h: int = 66,
):
    """Draw a 2x-supersampled museum dark-twilight pill centered at (cx, cy) and return (x0, y0, x1, y1)."""
    d_tmp = ImageDraw.Draw(canvas)
    f = load_serif(int(font_size * S), weight=750, italic=False)
    tw = tracked_text_width(d_tmp, text, f, tracking * S)
    pw = min(canvas.width - int(64 * S), tw + int(pad_x * 2 * S))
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
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 248), outline=(*accent_rgb, 248), width=int(2.2 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 240, 212, 78),
        width=int(1.0 * S),
    )
    draw_tracked_text(cd, cx, cy, text, f, text_rgba, tracking=tracking * S)
    canvas.alpha_composite(card)
    return x0, y0, x1, y1


def render_gp_callout_capricorn() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for uncropped 1.0x `ep24_gp_bethlehem_dual_chart.mp4`:
    `DEC 25 · SUN IN EARLY CAPRICORN` positioned in the upper-left sky (`cx=410, cy=468`) with a crisp
    champagne-gold hairline leader dropping directly to the exact measured Capricorn Solstice Sun node `(422, 695)`
    framed by a subtle concentric sighting ring!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gold = (242, 202, 112)
    line_col = (244, 208, 122, 236)
    d = ImageDraw.Draw(canvas)

    # Exact measured Capricorn Solstice Sun centroid on ep24_gp_bethlehem_dual_chart.mp4: (422, 695)
    nx, ny = 422 * S, 695 * S
    ring_r = int(34 * S)
    pill_cx, pill_cy = 415 * S, 468 * S
    pill_bottom = (468 + 33) * S
    tip_y = ny - ring_r - int(4 * S)

    # Subtle glowing gold sighting ring around the Capricorn Sun node
    d.ellipse([nx - ring_r, ny - ring_r, nx + ring_r, ny + ring_r], outline=(248, 214, 128, 215), width=int(1.8 * S))
    # Precision vertical hairline straight down to the ring apex
    d.line([(nx, pill_bottom), (nx, tip_y)], fill=line_col, width=int(2.0 * S))
    _draw_beacon_dot(canvas, nx, tip_y, gold, S)

    _draw_hairline_pill(
        canvas,
        pill_cx,
        pill_cy,
        "DEC 25  ·  SUN IN EARLY CAPRICORN",
        accent_rgb=gold,
        text_rgba=(252, 228, 148, 255),
        S=S,
        font_size=23,
        tracking=1.2,
        pad_x=30,
        pill_h=66,
    )
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_gp_callout_pisces() -> Image.Image:
    """
    Full-frame 1080x1920 2x-supersampled PIL hairline callout for uncropped 1.0x `ep24_gp_bethlehem_dual_chart.mp4`:
    `7 BCE · JUPITER + SATURN IN PISCES` in upper-right sky (`cx=635, cy=468`) with a clean right-mid
    dual hairline bracket descending outside the brass wheel (`x=898`) and pointing straight to BOTH exact
    measured Pisces nodes: cyan Jupiter `(810, 878)` and warm amber Saturn `(818, 935)` + crisp micro-tags!
    """
    S = 2
    canvas = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    cyan = (132, 222, 246)
    amber = (246, 198, 108)
    line_cyan = (138, 226, 248, 232)
    line_amber = (246, 202, 114, 228)
    d = ImageDraw.Draw(canvas)

    pill_cx, pill_cy = 610 * S, 468 * S

    # Exact measured twin Pisces conjunction centroids:
    # Jupiter (top, cyan-white): (810, 878) -> right rim at x=836
    # Saturn (bottom, amber-gold): (818, 935) -> right rim at x=842
    rail_x = 898 * S
    jup_y = 878 * S
    sat_y = 935 * S
    jup_tip_x = 844 * S
    sat_tip_x = 850 * S

    # Render main header pill onto its own layer first so we lock the elbow to its exact right edge (px1, pill_cy)!
    pill_layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    px0, py0, px1, py1 = _draw_hairline_pill(
        pill_layer,
        pill_cx,
        pill_cy,
        "7 BCE  ·  JUPITER + SATURN IN PISCES",
        accent_rgb=cyan,
        text_rgba=(236, 248, 255, 255),
        S=S,
        font_size=22,
        tracking=1.1,
        pad_x=28,
        pill_h=66,
    )

    # Outer subtle reticle rings framing both Pisces conjunction nodes
    rj = int(26 * S)
    rs = int(24 * S)
    d.ellipse([810 * S - rj, jup_y - rj, 810 * S + rj, jup_y + rj], outline=(138, 226, 248, 205), width=int(1.6 * S))
    d.ellipse([818 * S - rs, sat_y - rs, 818 * S + rs, sat_y + rs], outline=(246, 202, 114, 205), width=int(1.6 * S))

    # Crisp horizontal cyan elbow emerging seamlessly from exact right edge of pill (px1, pill_cy) -> (rail_x, pill_cy) -> down to twin nodes!
    d.line([(px1 - int(4 * S), pill_cy), (rail_x, pill_cy), (rail_x, jup_y), (jup_tip_x, jup_y)], fill=line_cyan, width=int(2.0 * S))
    d.line([(rail_x, jup_y), (rail_x, sat_y), (sat_tip_x, sat_y)], fill=line_amber, width=int(2.0 * S))
    # Subtle micro-joint tick at the elbow corner for museum blueprint polish
    er = int(2.6 * S)
    d.ellipse([rail_x - er, pill_cy - er, rail_x + er, pill_cy + er], fill=(138, 226, 248, 245))

    _draw_beacon_dot(canvas, jup_tip_x, jup_y, cyan, S)
    _draw_beacon_dot(canvas, sat_tip_x, sat_y, amber, S)

    # Crisp micro-tags nestled cleanly in right margin (x = 910..1046)
    _draw_hairline_pill(
        canvas,
        980 * S,
        jup_y,
        "JUPITER",
        accent_rgb=cyan,
        text_rgba=(214, 246, 255, 255),
        S=S,
        font_size=16,
        tracking=1.0,
        pad_x=14,
        pill_h=34,
    )
    _draw_hairline_pill(
        canvas,
        980 * S,
        sat_y,
        "SATURN",
        accent_rgb=amber,
        text_rgba=(255, 232, 166, 255),
        S=S,
        font_size=16,
        tracking=1.0,
        pad_x=14,
        pill_h=34,
    )

    canvas.alpha_composite(pill_layer)
    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_archival_badge(title: str, subtitle: str, accent: str = "gold") -> Image.Image:
    """2x-supersampled compact opaque dark-twilight gold-bezeled archival badge."""
    S = 2
    CW = 580 if len(title) > 18 else 430
    CH = 104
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
        bg = (10, 18, 32, 246)
        bd = (130, 214, 236, 250)
        c1 = (232, 248, 255, 255)
        c2 = (168, 228, 248, 248)
    else:
        bg = (10, 18, 32, 248)
        bd = (214, 176, 94, 250)
        c1 = (252, 224, 138, 255)
        c2 = (242, 234, 216, 248)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg, outline=bd, width=int(2.3 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(255, 244, 214, 72),
        width=int(1.0 * S),
    )

    f1 = load_serif(int(26 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(32 * S), title, f1, c1, tracking=1.4 * S)

    f2 = load_serif(int(20 * S), weight=550, italic=True)
    w2 = cd.textlength(subtitle, font=f2)
    bb2 = cd.textbbox((0, 0), subtitle, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(65 * S) - h2 / 2.0 - bb2[1]), subtitle, font=f2, fill=c2)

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
    2x-supersampled transparent RGBA medallion seal pop-in card (Capricorn Solstice / Pisces Ichthys)
    with clean alpha-fringe trim, radiant twilight halo, and crisp opaque EB Garamond nameplate underneath.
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

    pad = int(22 * S)
    pill_h = int(98 * S)
    pill_w = int(pill_w_px * S) if pill_w_px else max(int(540 * S), min(int(700 * S), iw + int(120 * S)))
    cw = max(iw, pill_w) + pad * 2
    ch = ih + pill_h + pad * 2 + int(14 * S)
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
    py0 = iy + ih + int(10 * S)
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
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=(10, 18, 32, 248), outline=(214, 176, 94, 252), width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 236, 198, 82),
        width=int(1.0 * S),
    )

    sz1 = 22 if len(pill_title) > 32 else 25
    tr1 = 1.1 if len(pill_title) > 32 else 1.5
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int(30 * S), pill_title, f1, (252, 224, 138, 255), tracking=tr1 * S)

    f2 = load_serif(int(20 * S), weight=550, italic=True)
    w2 = pd.textlength(pill_sub, font=f2)
    bb2 = pd.textbbox((0, 0), pill_sub, font=f2)
    h2 = bb2[3] - bb2[1]
    pd.text((cx - w2 / 2.0, py0 + int(63 * S) - h2 / 2.0 - bb2[1]), pill_sub, font=f2, fill=(246, 238, 222, 250))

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
    High-contrast EB Garamond editorial caption pill locked STRICTLY inside y = 1480..1610!
    2 lines max (`y = 1485..1605`!). ZERO DejaVu Sans, ZERO tofu boxes!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_serif(44, weight=700, italic=False)

    line_h = 46
    pad_x, pad_y = 34, 16
    widths = [draw.textlength(ln, font=font) for ln in lines]
    if max(widths) > W - 160:
        font = load_serif(40, weight=700, italic=False)
        widths = [draw.textlength(ln, font=font) for ln in lines]

    box_w = min(W - 88, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 4

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1482.0, min(1608.0 - box_h, y_center - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    if theme == "light":
        shadow_col = (38, 28, 22, 52)
        bg_col = (250, 243, 230, 244)
        border_col = (198, 155, 73, 220)
        base_col = (36, 26, 22, 255)
        hi_col = (188, 62, 46, 255)
    else:
        shadow_col = (2, 6, 16, 158)
        bg_col = (10, 18, 32, 240)
        border_col = (232, 194, 106, 212)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 214, 108, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=22, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22, fill=bg_col, outline=border_col, width=2)

    bb_ref = draw.textbbox((0, 0), "Ag", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    total_text_h = (len(lines) - 1) * line_h + ref_h
    y_cursor = (y0 + y1) / 2.0 - total_text_h / 2.0 - bb_ref[1]
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Beat 05 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` / `BETHLEHEM · 31.70° N`)
    strictly in `y = 115..249` (`cy=182`, `CH=132`) + whisper-thin champagne-gold double neatline frame!
    Zero ad CTA, zero collision with intact 360° gilded circular Bethlehem Zenith wheel!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Museum-grade hairline double neatline frame
    draw.rectangle([38, 46, W - 38, H - 46], outline=(228, 196, 122, 148), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(228, 196, 122, 82), width=1)

    # Opaque dark-twilight top header plaque centered at (540, 182) -> y = 116..248
    plaque = render_top_plaque(line1, line2, accent="gold")
    img.alpha_composite(plaque, (W // 2 - plaque.width // 2, 182 - plaque.height // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep24_overlays(tl: dict) -> dict:
    """
    Build all Episode 24 animated overlays (4 seamless top plaques, 2 GP hairline callouts,
    1 Aries royal badge, 2 elastic medallion seal pop-ins, finale header plaque, and 25 word-exact captions).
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

    for gc in tl["overlays"].get("gp_callouts", []):
        gid = gc["id"]
        kind = gc["kind"]
        if kind == "capricorn_solstice":
            card = render_gp_callout_capricorn()
        elif kind == "pisces_conjunction":
            card = render_gp_callout_pisces()
        else:
            raise ValueError(f"Unknown gp_callout kind: {kind}")
        cx, cy = gc["center_xy"]
        cards_info[gid] = (card, (cx, cy))
        card.save(STUDIO_DIR / gc["resting_overlay_png"])

    for bg in tl["overlays"].get("badges", []):
        bid = bg["id"]
        card = render_archival_badge(bg["title"], bg["subtitle"], accent=bg.get("accent", "gold"))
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
    tl = json.loads((EP24_DIR / "timeline.json").read_text())
    cards = build_all_ep24_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
