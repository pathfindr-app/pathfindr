#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 16 (Why the Pyramids of Giza Mirror Orion's Belt),
locked to Pathfindr Celestial Story Studio's Batch 3 museum-grade typography & safe zones:
  - Font: Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans!
  - Top Plaques: Opaque dark-twilight gold-bezeled plaques strictly in y = 115..250 (`cy=182`, `CH=132`).
  - Beat 01 Crooked 3-Star Alignment Reticle (`~7° OFFSET · KHUFU · KHAFRE · MENKAURE`).
  - Beat 02 Elastic Osiris/Orion Pop-In (`popin_osiris_orion.png`) + `OSIRIS · LORD OF REBIRTH` pill.
  - Beat 03 Four Floating Star-Shaft Angle Callouts (`45° ALNITAK`, `39.5° SIRIUS`, `32.5° THUBAN`, `39° KOCHAB`)
            + `SEALED SHUT · NOT FOR AIR` badge below the pyramid cutaway.
  - Beat 04 Elastic Isis/Sirius Pop-In (`popin_isis_sirius.png`) + `ISIS · BLAZING SIRIUS` pill.
  - Beat 05 Circumpolar Star Plaques (`THUBAN · 2500 BCE NORTH STAR` & `KOCHAB`).
  - Beat 06 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · GIZA SKY`)
            + delicate double-hairline gold neatline frame.
  - 25 Word-Exact Captions strictly inside y = 1480..1610 (`y_center=1545`, 2 lines max, high-contrast pill).
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP16_DIR = STUDIO_DIR / "episodes" / "16-giza-orion-star-shafts"
OVERLAYS_DIR = EP16_DIR / "edit" / "overlays"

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
    When centered at `(540, 182)`, spans `y = 116..248` — strictly inside `y = 115..250`!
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
        fill=(2, 6, 14, 140),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    # Opaque dark-twilight body + champagne-gold double bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 248))

    if accent == "cyan":
        outer_bd = (130, 214, 236, 248)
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
        outline=(244, 228, 186, 85),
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
    f2 = load_serif(int(24 * S), weight=550, italic=True)
    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(94 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=line2_col)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_orion_crooked_reticle() -> Image.Image:
    """
    2x-supersampled subtle golden crooked 3-star alignment reticle for Beat 01:
    Visualizes the ~7° crooked offset shared by Orion's Belt (Alnitak, Alnilam, Mintaka)
    and the three Great Pyramids of Giza (Khufu, Khafre, Menkaure).
    """
    S = 2
    CW, CH = 640, 320
    cw, ch = CW * S, CH * S
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)

    # Straight ideal axis line (dashed champagne gold)
    p_start = (int(120 * S), int(185 * S))
    p_end = (int(520 * S), int(65 * S))
    steps = 26
    for i in range(0, steps, 2):
        u0 = i / float(steps)
        u1 = min(1.0, (i + 1.15) / float(steps))
        ax0 = p_start[0] + (p_end[0] - p_start[0]) * u0
        ay0 = p_start[1] + (p_end[1] - p_start[1]) * u0
        ax1 = p_start[0] + (p_end[0] - p_start[0]) * u1
        ay1 = p_start[1] + (p_end[1] - p_start[1]) * u1
        d.line([(ax0, ay0), (ax1, ay1)], fill=(238, 206, 128, 175), width=int(2.0 * S))

    # Three crooked belt stars: Alnitak (bottom-left), Alnilam (middle), Mintaka (offset upward-left by ~7°!)
    stars = [
        (int(180 * S), int(167 * S), "ALNITAK", 22),
        (int(320 * S), int(125 * S), "ALNILAM", 22),
        (int(452 * S), int(64 * S), "MINTAKA (~7°)", 19),
    ]

    # Connect actual crooked polyline in glowing cyan-gold
    d.line([(stars[0][0], stars[0][1]), (stars[1][0], stars[1][1])], fill=(252, 224, 140, 235), width=int(2.8 * S))
    d.line([(stars[1][0], stars[1][1]), (stars[2][0], stars[2][1])], fill=(138, 228, 250, 245), width=int(2.8 * S))

    # Draw delicate concentric target rings + 4-point star sparkle on each star
    for sx, sy, lbl, rad_px in stars:
        r = int(rad_px * S)
        # Soft glow halo
        glow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(252, 224, 140, 68))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=6 * S))
        canvas.alpha_composite(glow)
        d = ImageDraw.Draw(canvas)

        # Outer sighting ring + crosshairs
        d.ellipse([sx - r, sy - r, sx + r, sy + r], outline=(248, 214, 124, 235), width=int(1.8 * S))
        r_in = int(r * 0.55)
        d.ellipse([sx - r_in, sy - r_in, sx + r_in, sy + r_in], outline=(255, 248, 225, 195), width=int(1.1 * S))
        tk = int(7 * S)
        d.line([(sx - r - tk, sy), (sx - r + int(3 * S), sy)], fill=(248, 214, 124, 235), width=int(1.6 * S))
        d.line([(sx + r - int(3 * S), sy), (sx + r + tk, sy)], fill=(248, 214, 124, 235), width=int(1.6 * S))
        d.line([(sx, sy - r - tk), (sx, sy - r + int(3 * S))], fill=(248, 214, 124, 235), width=int(1.6 * S))
        d.line([(sx, sy + r - int(3 * S)), (sx, sy + r + tk)], fill=(248, 214, 124, 235), width=int(1.6 * S))
        # Star core
        cr = int(4.5 * S)
        d.ellipse([sx - cr, sy - cr, sx + cr, sy + cr], fill=(255, 252, 238, 255))

    # Crisp dark-twilight micro-pill underneath naming the crooked offset (exact tracked width + generous padding!)
    pill_txt = "~7° CROOKED OFFSET  ·  ORION'S BELT = GIZA"
    f_p = load_serif(int(19 * S), weight=700, italic=False)
    tr_p = 1.0 * S
    tw = tracked_text_width(d, pill_txt, f_p, tr_p)
    pw = min(cw - int(24 * S), tw + int(56 * S))
    ph = int(48 * S)
    cx = cw // 2
    py_c = int(266 * S)
    d.rounded_rectangle(
        [cx - pw / 2.0, py_c - ph / 2.0, cx + pw / 2.0, py_c + ph / 2.0],
        radius=int(24 * S),
        fill=(10, 18, 32, 240),
        outline=(214, 176, 94, 240),
        width=int(2.0 * S),
    )
    draw_tracked_text(d, cx, py_c, pill_txt, f_p, (252, 224, 138, 255), tracking=tr_p)

    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_angle_callout(angle: str, star: str, accent_rgb: tuple) -> Image.Image:
    """
    2x-supersampled compact dark-twilight floating star-shaft callout pill:
    e.g. `45° ALNITAK`, `39.5° SIRIUS`, `32.5° THUBAN`, `39° KOCHAB`.
    """
    S = 2
    CW, CH = 300, 74
    cw, ch = CW * S, CH * S
    x0, y0 = int(10 * S), int(8 * S)
    x1, y1 = cw - int(10 * S), ch - int(8 * S)
    rad = int(28 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(2, 6, 14, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=4 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    bd_col = (*accent_rgb, 245)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 18, 32, 242), outline=bd_col, width=int(2.2 * S))

    # Glowing star beacon dot on left
    dot_x = x0 + int(28 * S)
    dot_y = ch // 2
    cd.ellipse([dot_x - int(10 * S), dot_y - int(10 * S), dot_x + int(10 * S), dot_y + int(10 * S)], fill=(*accent_rgb, 72))
    cd.ellipse([dot_x - int(5.5 * S), dot_y - int(5.5 * S), dot_x + int(5.5 * S), dot_y + int(5.5 * S)], fill=(255, 252, 240, 255))

    f_ang = load_serif(int(26 * S), weight=800, italic=False)
    f_st = load_serif(int(24 * S), weight=700, italic=False)
    tx_start = dot_x + int(20 * S)
    bb_a = cd.textbbox((0, 0), "45°", font=f_ang)
    h_a = bb_a[3] - bb_a[1]
    y_a = dot_y - h_a / 2.0 - bb_a[1]
    cd.text((tx_start, y_a), angle, font=f_ang, fill=(*accent_rgb, 255))

    ang_w = cd.textlength(angle, font=f_ang)
    bb_s = cd.textbbox((0, 0), star, font=f_st)
    h_s = bb_s[3] - bb_s[1]
    y_s = dot_y - h_s / 2.0 - bb_s[1]
    cd.text((tx_start + ang_w + int(11 * S), y_s), star, font=f_st, fill=(250, 243, 230, 255))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_badge(title: str, subtitle: str, accent: str = "gold") -> Image.Image:
    """
    2x-supersampled compact opaque dark-twilight badge for `SEALED SHUT · NOT FOR AIR`,
    `THUBAN · 2500 BCE NORTH STAR`, and `KOCHAB`.
    """
    S = 2
    CW = 580 if len(title) > 18 else 390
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
    if accent == "crimson_gold":
        bg = (36, 16, 18, 246)
        bd = (238, 156, 98, 250)
        c1 = (255, 214, 134, 255)
        c2 = (248, 234, 222, 245)
    elif accent == "silver":
        bg = (12, 20, 36, 244)
        bd = (196, 218, 244, 245)
        c1 = (232, 242, 255, 255)
        c2 = (192, 214, 238, 245)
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
    dark_bg: bool = False,
    pill_w_px: int = None,
) -> Image.Image:
    """
    2x-supersampled transparent RGBA watercolor pop-in card (Osiris / Isis) with clean alpha-fringe
    trim, soft golden-twilight luminous shadow, and crisp opaque EB Garamond nameplate underneath.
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
    pill_h = int(88 * S) if (pill_w_px and pill_w_px < 440) else int(96 * S)
    pill_w = int(pill_w_px * S) if pill_w_px else max(int(480 * S), min(int(640 * S), iw))
    cw = max(iw, pill_w) + pad * 2
    ch = ih + pill_h + pad * 2 + int(10 * S)
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    ix = (cw - iw) // 2
    iy = pad

    # Subtle radiant halo on dark starfield OR warm paper drop-shadow on parchment map
    alpha = scaled.split()[3]
    if dark_bg:
        halo = Image.new("RGBA", scaled.size, (248, 214, 128, 0))
        halo.putalpha(alpha.point(lambda p: int(p * 0.42)))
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

    # Crisp opaque dark-twilight gold-bezeled nameplate pill underneath
    px0 = (cw - pill_w) // 2
    py0 = iy + ih + int(6 * S)
    px1 = px0 + pill_w
    py1 = py0 + pill_h - int(6 * S)
    cx = cw // 2
    rad = int(18 * S)

    p_shad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(p_shad)
    psd.rounded_rectangle([px0 + int(4 * S), py0 + int(6 * S), px1 + int(4 * S), py1 + int(6 * S)], radius=rad, fill=(4, 10, 20, 130))
    p_shad = p_shad.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(p_shad)

    pl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=(10, 18, 32, 246), outline=(214, 176, 94, 250), width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 236, 198, 80),
        width=int(1.0 * S),
    )

    compact_pill = bool(pill_w_px and pill_w_px < 440)
    f1 = load_serif(int((21 if compact_pill else 26) * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int((27 if compact_pill else 30) * S), pill_title, f1, (252, 224, 138, 255), tracking=(1.1 if compact_pill else 1.6) * S)

    f2 = load_serif(int((18 if compact_pill else 21) * S), weight=550, italic=True)
    w2 = pd.textlength(pill_sub, font=f2)
    bb2 = pd.textbbox((0, 0), pill_sub, font=f2)
    h2 = bb2[3] - bb2[1]
    pd.text((cx - w2 / 2.0, py0 + int((56 if compact_pill else 62) * S) - h2 / 2.0 - bb2[1]), pill_sub, font=f2, fill=(246, 238, 222, 250))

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
    2 lines max (`box_h = 120px` -> `y = 1485..1605`!). ZERO DejaVu Sans!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_serif(44, weight=700, italic=False)

    line_h = 46
    pad_x, pad_y = 34, 16
    widths = [draw.textlength(ln, font=font) for ln in lines]
    # Shrink font slightly only if a rare long line approaches horizontal safe margin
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
        bg_col = (10, 18, 32, 238)
        border_col = (232, 194, 106, 210)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 214, 108, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=22, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22, fill=bg_col, outline=border_col, width=2)

    # Center lines vertically inside pill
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
    Beat 06 Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `ORION · GIZA SKY`)
    strictly in `y = 115..250` (`cy=182`, `CH=132`) + whisper-thin champagne-gold double neatline frame!
    Zero ad CTA, zero collision with Orion stars or constellation labels!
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


def build_all_ep16_overlays(tl: dict) -> dict:
    """
    Build all Episode 16 animated overlays (top plaques, crooked reticle, 4 star-shaft angle tags,
    sealed/circumpolar badges, Osiris & Isis RGBA pop-ins, finale header plaque, and 25 word-exact captions).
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

    for ret in tl["overlays"].get("reticles", []):
        rid = ret["id"]
        card = render_orion_crooked_reticle()
        cx, cy = ret["center_xy"]
        cards_info[rid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ret["resting_overlay_png"])

    for ac in tl["overlays"].get("angle_callouts", []):
        aid = ac["id"]
        card = render_angle_callout(ac["angle"], ac["star"], tuple(ac["accent_rgb"]))
        cx, cy = ac["center_xy"]
        cards_info[aid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ac["resting_overlay_png"])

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
            dark_bg=bool(ip.get("dark_bg", False)),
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
    tl = json.loads((EP16_DIR / "timeline.json").read_text())
    cards = build_all_ep16_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
