#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 18
("Hawaiʻi's Ancient Star Temples & Sacred Sky Paths" · Batch 3 — Week Three):
  - Beat 01a Frame-1 Viral Hook Plaque (`HAWAIʻI · STAR TEMPLES` / `SACRED HEIAU · PACIFIC SKY`) in y = 115..249
  - 10 script-synced dark-twilight archival plaques strictly in y = 115..249 with 100% authentic Hawaiian
    diacritics (`ʻ` ʻokina & macrons `ā ē ī ō ū Ā Ē Ī Ō Ū` verified in EB Garamond!)
  - Elastic RGBA showcase pop-in card: `popin_makahiki_lono.png` (`MAKAHIKI · AKUA LOA`)
  - Custom 2x-supersampled PIL vector `32-HOUSE KŪKULU STAR COMPASS` mini-diagram medallion pop-in
  - Beat 07 Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `HAWAIʻI · 20.8° N`)
    + delicate gold hairline neatline over Ahsoka Maui 3/4 Relief stars-only payoff
  - 22 canonical speech-synced editorial captions locked strictly inside y = 1480..1610
    (2 lines max, crisp dark translucent pill, authentic Hawaiian diacritics, zero DejaVu Sans!)
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP18_DIR = STUDIO_DIR / "episodes" / "18-hawaii-star-temples"
OVERLAYS_DIR = EP18_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920

# Palette — Obsidian Pacific Twilight + Brushed Gold + Luminous Sea-Teal Accent + Archival Ivory
TWILIGHT_BG = (11, 17, 30, 248)
TWILIGHT_PILL = (11, 17, 29, 234)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 175)
GOLD_TEXT = (255, 214, 114, 255)
TEAL_ACCENT = (116, 206, 218, 210)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (224, 214, 194, 244)


def load_sans(size: int, bold: bool = True, italic: bool = False):
    try:
        # Avenir Next.ttc indices: 0=Bold, 1=Bold Italic, 2=Demi Bold, 7=Regular
        idx = 1 if (bold and italic) else (0 if bold else 7)
        return ImageFont.truetype(str(FONT_SANS), size, index=idx)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def load_serif(size: int, italic: bool = False):
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    return ImageFont.truetype(str(p), size)


def draw_centered_tracked_text(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: tuple,
    tracking: float = 1.6,
    stroke_width: int = 0,
):
    """Draw horizontally centered tracked text preserving natural glyph advance for Hawaiian ʻokina & macrons."""
    advances = []
    for ch in text:
        if ch == " ":
            advances.append(draw.textlength(" ", font=font) * 1.05)
        else:
            adv = draw.textlength(ch, font=font)
            bb = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
            advances.append(max(adv, bb[2] - bb[0]))
    total_w = sum(advances) + tracking * max(0, len(text) - 1)
    ref_bb = draw.textbbox((0, 0), "H0", font=font, stroke_width=stroke_width)
    ref_h = ref_bb[3] - ref_bb[1]
    y_top = cy - ref_h / 2.0 - ref_bb[1]
    x = cx - total_w / 2.0
    for ch, adv in zip(text, advances):
        if ch != " ":
            draw.text((x, y_top), ch, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=fill)
        x += adv + tracking
    return total_w


def draw_plaque_shell(cw: int, ch: int, S: int, rad_px: int = 20):
    """Create 2x-supersampled opaque dark-twilight double-gold-bezel museum plaque."""
    pad_x = int(10 * S)
    pad_y = int(10 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(rad_px * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(4, 7, 14, 118),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=TWILIGHT_BG)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=GOLD_OUTER, width=int(2.6 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=max(4, rad - int(4 * S)),
        outline=GOLD_INNER,
        width=int(1.1 * S),
    )

    sr = int(2.4 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=GOLD_OUTER)

    return canvas, card, cd, (x0, y0, x1, y1)


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled Frame-1 viral hook plaque (`CW=820, CH=134` -> strictly y=115..249 at cy=182):
    `HAWAIʻI · STAR TEMPLES` in radiant brushed gold over `SACRED HEIAU · PACIFIC SKY`.
    """
    S = 2
    CW, CH = 820, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(40 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(38 * S), line1, f1, GOLD_TEXT, tracking=2.0 * S, stroke_width=int(1.1 * S)
    )

    div_y = y0 + int(67 * S)
    cd.line([(x0 + int(54 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(54 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(23 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(93 * S), line2, f2, IVORY_TEXT, tracking=2.6 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False) -> Image.Image:
    """
    2x-supersampled dark-twilight gold-bezel museum data badge (`CH=134`, strictly y=115..249 at cy=182).
    Dynamically fits long Hawaiian sky-path titles (`KE ALA POLOHIWA A KĀNE (+23.4°)`) cleanly with generous bezel padding.
    """
    S = 2
    if compact:
        CW = 476
        t_sz = 28 if len(title) > 15 else 31
        tr = 1.1
    else:
        if len(title) >= 26:
            CW = 940
            t_sz = 31
            tr = 1.2
        elif len(title) >= 21:
            CW = 840
            t_sz = 34
            tr = 1.5
        elif len(title) >= 16:
            CW = 740
            t_sz = 36
            tr = 1.8
        else:
            CW = 630
            t_sz = 39
            tr = 1.8

    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    # Auto-shrink font slightly if title text ever approaches inner bezel
    f1 = load_serif(int(t_sz * S), italic=False)
    max_inner = (CW - 110) * S
    while t_sz > 22:
        est_w = sum(max(cd.textlength(c, font=f1), 1.0) for c in title) + (tr * S) * max(0, len(title) - 1)
        if est_w <= max_inner:
            break
        t_sz -= 1
        f1 = load_serif(int(t_sz * S), italic=False)

    draw_centered_tracked_text(
        cd, cx, y0 + int(38 * S), title, f1, GOLD_TEXT, tracking=tr * S, stroke_width=int(0.95 * S)
    )

    div_y = y0 + int(67 * S)
    rule_span = int((CW * 0.35) * S)
    cd.line([(cx - rule_span, div_y), (cx - int(10 * S), div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    cd.line([(cx + int(10 * S), div_y), (cx + rule_span, div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    dr = int(3.8 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    s_sz = 22.5 if compact else 25.0
    f2 = load_serif(int(s_sz * S), italic=True)
    ew = cd.textlength(era, font=f2)
    eb = cd.textbbox((0, 0), era, font=f2)
    eh = eb[3] - eb[1]
    cd.text(
        (cx - ew / 2.0, y0 + int(93 * S) - eh / 2.0 - eb[1]),
        era,
        font=f2,
        fill=SUB_IVORY,
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_icon_popin_card(
    icon_path: Path, target_w: int, badge_title: str, badge_sub: str, max_height_px: int = 680
) -> Image.Image:
    """
    2x-supersampled elastic RGBA cutout showcase card (`popin_makahiki_lono.png`)
    with clean alpha trim, aspect-preserving max-height cap, warm cast drop shadow,
    and an integrated dark-twilight brushed-gold data plaque tucked neatly underneath.
    """
    S = 2
    src = Image.open(icon_path).convert("RGBA")
    arr = np.array(src)
    arr[..., 3] = np.where(arr[..., 3] <= 12, 0, arr[..., 3])
    src = Image.fromarray(arr)
    ys, xs = np.where(arr[..., 3] > 20)
    src = src.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    # Scale to fit both target_w and max_height_px cleanly
    scale = min(target_w / float(src.width), max_height_px / float(src.height))
    iw = max(2, int(round(src.width * scale * S)))
    ih = max(2, int(round(src.height * scale * S)))
    scaled = src.resize((iw, ih), Image.Resampling.LANCZOS)

    pad_x = int(76 * S)
    pad_top = int(22 * S)
    pill_h = int(96 * S)
    gap_y = int(16 * S)
    pad_bot = int(20 * S)

    cw = max(iw + pad_x * 2, int(700 * S))
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Soft luminous twilight aura + cast shadow behind kapa standard so it reads cleanly on BOTH dark & sunlit frames
    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (10, 16, 28, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.50)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(12 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(14 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    # Integrated museum badge pill underneath
    pill_w = int(650 * S)
    px0 = cx - pill_w // 2
    py0 = pad_top + ih + gap_y
    px1 = cx + pill_w // 2
    py1 = py0 + pill_h
    rad = int(18 * S)

    pshad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(pshad)
    psd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(7 * S), px1 + int(4 * S), py1 + int(7 * S)],
        radius=rad,
        fill=(6, 10, 18, 134),
    )
    pshad = pshad.filter(ImageFilter.GaussianBlur(radius=7 * S))
    canvas.alpha_composite(pshad)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=TWILIGHT_BG)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, outline=GOLD_OUTER, width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=GOLD_INNER,
        width=int(1.0 * S),
    )

    f_t = load_serif(int(30 * S), italic=False)
    draw_centered_tracked_text(
        pd, cx, py0 + int(32 * S), badge_title, f_t, GOLD_TEXT, tracking=1.6 * S, stroke_width=int(0.9 * S)
    )
    f_s = load_serif(int(21.5 * S), italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(69 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_kukulu_compass_card(diameter_px: int, badge_title: str, badge_sub: str) -> Image.Image:
    """
    Museum-grade 2x-supersampled PIL vector `32-HOUSE KŪKULU STAR COMPASS` mini-diagram medallion:
      - Obsidian-twilight circular compass plate with brushed champagne-gold double bezel
      - 32 precision radial horizon houses (every 11.25°) with golden star nodes
      - Authentic Hawaiian cardinal axes (`ʻĀKAU`, `HIKINA`, `HEMA`, `KOMOHANA`)
      - 4 traditional Hawaiian star quadrants (`KOʻOLAU`, `MALANAI`, `KONA`, `HOʻOLUA`)
      - Glowing celestial star-track arcs & miniature double-hulled waʻa center emblem
      - Integrated dark-twilight gold-bezel data badge underneath
    """
    S = 2
    D = diameter_px * S
    R = D // 2
    pad_x = int(76 * S)
    pad_top = int(24 * S)
    gap_y = int(18 * S)
    pill_h = int(96 * S)
    pad_bot = int(20 * S)

    cw = max(D + pad_x * 2, int(740 * S))
    ch = pad_top + D + gap_y + pill_h + pad_bot
    cx = cw // 2
    cy = pad_top + R

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Drop shadow behind circular compass plate
    shad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.ellipse([cx - R + int(5 * S), cy - R + int(9 * S), cx + R + int(5 * S), cy + R + int(9 * S)], fill=(4, 8, 16, 155))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=int(12 * S)))
    canvas.alpha_composite(shad)

    disc = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    dd = ImageDraw.Draw(disc)

    # Outer obsidian-twilight circle & concentric celestial rings
    dd.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(10, 17, 30, 238), outline=GOLD_OUTER, width=int(3.2 * S))
    r_inner1 = int(R * 0.94)
    r_houses_out = int(R * 0.80)
    r_houses_in = int(R * 0.64)
    r_center = int(R * 0.34)

    dd.ellipse([cx - r_inner1, cy - r_inner1, cx + r_inner1, cy + r_inner1], outline=GOLD_INNER, width=int(1.2 * S))
    dd.ellipse([cx - r_houses_out, cy - r_houses_out, cx + r_houses_out, cy + r_houses_out], outline=(218, 178, 88, 210), width=int(1.8 * S))
    dd.ellipse([cx - r_houses_in, cy - r_houses_in, cx + r_houses_in, cy + r_houses_in], outline=(116, 206, 218, 155), width=int(1.4 * S))
    dd.ellipse([cx - r_center, cy - r_center, cx + r_center, cy + r_center], fill=(14, 25, 42, 235), outline=(218, 178, 88, 190), width=int(1.5 * S))

    # Subtle oceanic radial glow rings
    for rf, col in [(0.52, (116, 206, 218, 52)), (0.43, (218, 178, 88, 45))]:
        rr = int(R * rf)
        dd.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], outline=col, width=int(1.0 * S))

    # 32 precision Kūkulu horizon houses (every 11.25°)
    for i in range(32):
        deg = i * 11.25
        rad = math.radians(deg - 90.0)
        ca, sa = math.cos(rad), math.sin(rad)
        is_cardinal = (i % 8 == 0)
        is_intercardinal = (i % 4 == 0 and not is_cardinal)

        if is_cardinal:
            r0, r1 = r_center, r_houses_out
            col = GOLD_TEXT
            w = int(2.4 * S)
        elif is_intercardinal:
            r0, r1 = int(R * 0.56), r_houses_out
            col = (228, 194, 112, 200)
            w = int(1.6 * S)
        else:
            r0, r1 = r_houses_in, r_houses_out
            col = (218, 178, 88, 145)
            w = int(1.1 * S)

        dd.line([(cx + ca * r0, cy + sa * r0), (cx + ca * r1, cy + sa * r1)], fill=col, width=w)

        # Tiny star bead at outer edge of each of the 32 houses
        nr = int(3.2 * S) if is_cardinal else (int(2.4 * S) if is_intercardinal else int(1.8 * S))
        ncol = GOLD_TEXT if (is_cardinal or is_intercardinal) else TEAL_ACCENT
        nx, ny = cx + ca * r_houses_out, cy + sa * r_houses_out
        dd.ellipse([nx - nr, ny - nr, nx + nr, ny + nr], fill=ncol)

    # Highlighted golden star-rising track (Hikina NE -> Komohana NW, representing Makaliʻi / Kāne sky path)
    pts_arc_n = []
    pts_arc_s = []
    for k in range(41):
        u = k / 40.0
        # East to West graceful curved star track across upper (Kāne +23.4°) and lower (Kanaloa -23.4°) sky
        x_f = math.cos(math.pi * u) * (r_houses_in * 0.94)
        y_n = -r_houses_in * (0.28 + 0.14 * math.sin(math.pi * u))
        y_s = r_houses_in * (0.28 + 0.14 * math.sin(math.pi * u))
        pts_arc_n.append((cx + x_f, cy + y_n))
        pts_arc_s.append((cx + x_f, cy + y_s))
    dd.line(pts_arc_n, fill=(255, 214, 114, 190), width=int(2.0 * S))
    dd.line(pts_arc_s, fill=(116, 206, 218, 165), width=int(1.6 * S))

    # Sparkling 4-point star at Makaliʻi rising house (~22.5° N of East -> NE quadrant)
    m_rad = math.radians(-22.5)
    mx = cx + math.cos(m_rad) * r_houses_out
    my = cy + math.sin(m_rad) * r_houses_out
    sr_big = int(9.5 * S)
    sr_mid = int(2.6 * S)
    star_poly = [
        (mx, my - sr_big), (mx + sr_mid, my - sr_mid),
        (mx + sr_big, my), (mx + sr_mid, my + sr_mid),
        (mx, my + sr_big), (mx - sr_mid, my + sr_mid),
        (mx - sr_big, my), (mx - sr_mid, my - sr_mid),
    ]
    dd.polygon(star_poly, fill=(255, 240, 178, 255))

    # Crisp vector miniature double-hulled waʻa inside center circle (pointing NE toward Makaliʻi!)
    ang = math.radians(-28.0)
    ca, sa = math.cos(ang), math.sin(ang)

    def rot(px, py):
        return (cx + px * ca - py * sa, cy + px * sa + py * ca)

    hull_len = R * 0.21
    hull_sep = R * 0.065
    hull_w = R * 0.018
    for sign in (-1, 1):
        hy = sign * hull_sep
        hull_pts = [
            rot(-hull_len, hy),
            rot(-hull_len * 0.55, hy - hull_w),
            rot(hull_len * 0.55, hy - hull_w),
            rot(hull_len, hy),
            rot(hull_len * 0.55, hy + hull_w),
            rot(-hull_len * 0.55, hy + hull_w),
        ]
        dd.polygon(hull_pts, fill=(238, 198, 114, 245), outline=(255, 232, 164, 255))
    # Cross-beams (ʻiako) & central platform
    for bx in (-0.42, 0.0, 0.42):
        dd.line([rot(hull_len * bx, -hull_sep), rot(hull_len * bx, hull_sep)], fill=(250, 240, 214, 240), width=int(2.0 * S))
    # Crab-claw sail silhouette
    sail_pts = [
        rot(-hull_len * 0.15, 0),
        rot(hull_len * 0.42, -hull_sep * 1.15),
        rot(hull_len * 0.10, -hull_sep * 0.25),
    ]
    dd.polygon(sail_pts, fill=(252, 244, 224, 210), outline=GOLD_OUTER)

    # Authentic Hawaiian Cardinal Labels in outer ring (well clear of outer bezel)
    f_card = load_serif(int(18 * S), italic=False)
    r_lbl = int(R * 0.87)
    cardinals = [
        ("ʻĀKAU", 0, -r_lbl),
        ("HEMA", 0, r_lbl),
        ("HIKINA", int(R * 0.72), 0),
        ("KOMOHANA", -int(R * 0.68), 0),
    ]
    # Draw crisp dark backing pill behind E/W labels so they stay razor sharp over radial ticks
    for lbl, dx, dy in cardinals:
        lx, ly = cx + dx, cy + dy
        if dx != 0:
            tw = dd.textlength(lbl, font=f_card) + int(22 * S)
            th = int(28 * S)
            dd.rounded_rectangle([lx - tw / 2, ly - th / 2, lx + tw / 2, ly + th / 2], radius=int(8 * S), fill=(10, 17, 30, 244), outline=(218, 178, 88, 175), width=int(1.1 * S))
        draw_centered_tracked_text(dd, lx, ly, lbl, f_card, GOLD_TEXT, tracking=0.9 * S, stroke_width=int(0.55 * S))

    # 4 Hawaiian Star Quadrants nudged 15° off the 45° diagonal sector lines with crisp dark backing pills
    f_quad = load_serif(int(19.0 * S), italic=True)
    r_q = int(R * 0.49)
    quads = [
        ("Koʻolau", 30),
        ("Malanai", 150),
        ("Kona", 210),
        ("Hoʻolua", 330),
    ]
    for qname, qdeg in quads:
        qr = math.radians(qdeg - 90.0)
        qx = cx + math.cos(qr) * r_q
        qy = cy + math.sin(qr) * r_q
        qw = dd.textlength(qname, font=f_quad)
        qb = dd.textbbox((0, 0), qname, font=f_quad)
        qh = qb[3] - qb[1]
        pw = qw + int(18 * S)
        ph = qh + int(10 * S)
        dd.rounded_rectangle(
            [qx - pw / 2.0, qy - ph / 2.0, qx + pw / 2.0, qy + ph / 2.0],
            radius=int(8 * S),
            fill=(10, 17, 30, 236),
            outline=(218, 178, 88, 118),
            width=int(0.9 * S),
        )
        dd.text((qx - qw / 2.0, qy - qh / 2.0 - qb[1]), qname, font=f_quad, fill=IVORY_TEXT)

    canvas.alpha_composite(disc)

    # Integrated dark-twilight gold-bezel plaque underneath
    pill_w = int(680 * S)
    px0 = cx - pill_w // 2
    py0 = pad_top + D + gap_y
    px1 = cx + pill_w // 2
    py1 = py0 + pill_h
    rad_p = int(18 * S)

    pshad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(pshad)
    psd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(7 * S), px1 + int(4 * S), py1 + int(7 * S)],
        radius=rad_p,
        fill=(6, 10, 18, 134),
    )
    pshad = pshad.filter(ImageFilter.GaussianBlur(radius=7 * S))
    canvas.alpha_composite(pshad)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad_p, fill=TWILIGHT_BG)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad_p, outline=GOLD_OUTER, width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad_p - int(3 * S),
        outline=GOLD_INNER,
        width=int(1.0 * S),
    )

    f_t = load_serif(int(27 * S), italic=False)
    draw_centered_tracked_text(
        pd, cx, py0 + int(32 * S), badge_title, f_t, GOLD_TEXT, tracking=1.3 * S, stroke_width=int(0.9 * S)
    )
    f_s = load_serif(int(21.5 * S), italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(69 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_diagram_callout_card(label: str, pill_xy: tuple, target_xy: tuple, accent: str = "gold"):
    """
    2x-supersampled in-scene PIL diagram callout pill + sleek hairline leader tick + target anchor dot.
    Returns (cropped_card_rgba, (center_x, center_y)) in 1080x1920 screen coordinates so spring animation
    lands pixel-accurately on the Blender diagram feature!
    """
    S = 2
    full = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    px, py = pill_xy[0] * S, pill_xy[1] * S
    tx, ty = target_xy[0] * S, target_xy[1] * S

    is_teal = (accent == "teal")
    border_col = (122, 214, 226, 248) if is_teal else GOLD_OUTER
    inner_col = (158, 232, 240, 165) if is_teal else GOLD_INNER
    text_col = (164, 238, 246, 255) if is_teal else GOLD_TEXT
    line_col = (122, 214, 226, 224) if is_teal else (238, 202, 114, 228)

    font = load_serif(int(21.5 * S), italic=False)
    tmp_d = ImageDraw.Draw(full)
    tr = 1.0 * S
    advs = [
        tmp_d.textlength(" ", font=font) * 1.05 if c == " "
        else max(tmp_d.textlength(c, font=font), tmp_d.textbbox((0, 0), c, font=font, stroke_width=int(0.6 * S))[2] - tmp_d.textbbox((0, 0), c, font=font, stroke_width=int(0.6 * S))[0])
        for c in label
    ]
    text_w = sum(advs) + tr * max(0, len(label) - 1)
    pill_w = int(text_w + 46 * S)
    pill_h = int(52 * S)
    x0 = max(int(36 * S), min(W * S - int(36 * S) - pill_w, int(px - pill_w / 2.0)))
    y0 = int(py - pill_h / 2.0)
    x1 = x0 + pill_w
    y1 = y0 + pill_h
    pcx = (x0 + x1) / 2.0
    pcy = (y0 + y1) / 2.0
    rad = int(14 * S)

    # Leader start from top or bottom edge of pill depending on target_xy
    if ty >= pcy:
        lx0 = max(x0 + int(24 * S), min(x1 - int(24 * S), tx if abs(tx - pcx) < pill_w * 0.42 else pcx))
        ly0 = y1
    else:
        lx0 = max(x0 + int(24 * S), min(x1 - int(24 * S), tx if abs(tx - pcx) < pill_w * 0.42 else pcx))
        ly0 = y0

    # Soft shadow for pill + leader
    shad = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(4, 8, 16, 138))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=5 * S))
    full.alpha_composite(shad)

    # Leader line + subtle knee tick + luminous target dot
    ld = ImageDraw.Draw(full)
    # Dark outer halo behind hairline for readability on both light & dark zones
    ld.line([(lx0, ly0), (tx, ty)], fill=(8, 14, 24, 155), width=int(4.2 * S))
    ld.line([(lx0, ly0), (tx, ty)], fill=line_col, width=int(2.0 * S))
    r_ring = int(9.0 * S)
    r_dot = int(4.2 * S)
    ld.ellipse([tx - r_ring, ty - r_ring, tx + r_ring, ty + r_ring], fill=(10, 17, 30, 175), outline=border_col, width=int(1.8 * S))
    ld.ellipse([tx - r_dot, ty - r_dot, tx + r_dot, ty + r_dot], fill=text_col)

    # Opaque dark-twilight pill with double accent bezel
    ld.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(10, 17, 30, 244))
    ld.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=border_col, width=int(2.2 * S))
    ld.rounded_rectangle([x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)], radius=max(4, rad - int(3 * S)), outline=inner_col, width=int(0.9 * S))

    draw_centered_tracked_text(ld, pcx, pcy, label, font, text_col, tracking=tr, stroke_width=int(0.6 * S))

    # Downsample to 1080x1920 and crop tightly to non-transparent bounds
    full_1x = full.resize((W, H), Image.Resampling.LANCZOS)
    arr = np.array(full_1x)
    ys, xs = np.where(arr[..., 3] > 2)
    bx0, by0 = max(0, int(xs.min()) - 4), max(0, int(ys.min()) - 4)
    bx1, by1 = min(W, int(xs.max()) + 5), min(H, int(ys.max()) + 5)
    cropped = full_1x.crop((bx0, by0, bx1, by1))
    center_xy = ((bx0 + bx1) // 2, (by0 + by1) // 2)
    return cropped, center_xy, full_1x


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Opaque dark-twilight top header plaque (`PATHFINDR · MAP OF THE HEAVENS` + `HAWAIʻI · 20.8° N`)
    strictly inside y = 115..249 + delicate brushed-gold hairline neatline over Beat 07 Ahsoka Maui payoff.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    draw.rectangle([38, 46, W - 38, H - 46], outline=(232, 204, 134, 132), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(232, 204, 134, 74), width=1)

    S = 2
    CW, CH = 840, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(33 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(41 * S), line1, f1, IVORY_TEXT, tracking=2.4 * S, stroke_width=int(0.8 * S)
    )

    div_y = y0 + int(70 * S)
    cd.line([(x0 + int(64 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(64 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(26 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(92 * S), line2, f2, GOLD_TEXT, tracking=3.2 * S, stroke_width=int(0.8 * S)
    )

    canvas.alpha_composite(card)
    plaque = canvas.resize((CW, CH), Image.Resampling.LANCZOS)
    img.alpha_composite(plaque, ((W - CW) // 2, 182 - CH // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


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


def render_caption_png(out_path: Path, lines, highlight: str, y_center: int = 1545) -> Path:
    """
    Lower-third crisp dark translucent caption pill strictly inside y = 1480..1610
    (2 lines max, zero collision with bottom UI, upright Avenir Next Bold with crisp Hawaiian diacritics).
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    max_chars = max(len(ln) for ln in lines)
    font_size = 37 if max_chars > 28 else 41
    font = load_sans(font_size, bold=True, italic=False)

    line_h = 48
    pad_x, pad_y = 32, 16
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 88, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 6

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1480.0, min(1610.0 - box_h, y_center - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    shadow_col = (4, 8, 16, 148)
    bg_col = TWILIGHT_PILL
    border_col = (228, 190, 102, 168)
    base_col = IVORY_TEXT
    hi_col = GOLD_TEXT

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=20, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=20, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 4
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep18_overlays(tl: dict) -> dict:
    """Build all Episode 18 plaques, Makahiki pop-in, 32-House Kūkulu Compass medallion, finale header, and 22 captions."""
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
        card = render_archival_title_tag(
            title=tt["title"],
            era=tt["era"],
            compact=bool(tt.get("compact", False)),
        )
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    for ip in tl["overlays"].get("icon_popins", []):
        iid = ip["id"]
        card = render_icon_popin_card(
            icon_path=STUDIO_DIR / ip["icon_src"],
            target_w=int(ip["width_px"]),
            badge_title=ip["badge_title"],
            badge_sub=ip["badge_sub"],
            max_height_px=int(ip.get("max_height_px", 680)),
        )
        cx, cy = ip["center_xy"]
        cards_info[iid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ip["resting_overlay_png"])

    for med in tl["overlays"].get("medallions", []):
        mid = med["id"]
        if med.get("kind") == "kukulu_compass":
            card = render_kukulu_compass_card(
                diameter_px=int(med.get("diameter_px", 610)),
                badge_title=med["badge_title"],
                badge_sub=med["badge_sub"],
            )
            cx, cy = med["center_xy"]
            cards_info[mid] = (card, (cx, cy))
            full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
            full.save(STUDIO_DIR / med["resting_overlay_png"])

    for dc in tl["overlays"].get("diagram_callouts", []):
        did = dc["id"]
        card, cxy, full_1x = render_diagram_callout_card(
            label=dc["label"],
            pill_xy=tuple(dc["pill_xy"]),
            target_xy=tuple(dc["target_xy"]),
            accent=dc.get("accent", "gold"),
        )
        cards_info[did] = (card, cxy)
        full_1x.save(STUDIO_DIR / dc["resting_overlay_png"])

    fw = tl["overlays"]["finale_watermark"]
    render_finale_header_plaque(STUDIO_DIR / fw["png"], fw["line1"], fw["line2"])

    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            y_center=cap.get("y_center", 1545),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP18_DIR / "timeline.json").read_text())
    cards = build_all_ep18_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
