#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 25
("Do Humpback Whales Navigate to Hawaiʻi by the Stars?" · Batch 4 — Sacred Winter Skies):
  - Beat 01 Frame-1 Viral Hook Plaque (`NO SONAR · 3,000 MILES` / `ALASKA → HAWAIʻI WINTER MIGRATION`) in y = 115..249
  - 7 script-synced dark-twilight archival plaques strictly in y = 115..249 with authentic Hawaiian
    ʻokina (`Hawaiʻi`, `Makaliʻi`) verified in EB Garamond (zero tofu boxes, zero DejaVu Sans!)
  - Elastic RGBA showcase pop-in card: `popin_whale_eye_optics.png` (`DUAL-FOCUS CETACEAN EYE`)
  - Animated 2x-supersampled PIL architectural golden optical sightline + brass elevation protractor arc
    + glowing Pleiades target reticle pixel-locked from the spyhopping whale's eye to Pleiades
  - Beat 06 Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `MAUI WINTER SKY · 20.8° N`)
    + delicate gold hairline neatline over Ahsoka Maui 3/4 Relief pure stars-only payoff
  - 25 canonical speech-synced editorial captions locked strictly inside y = 1480..1610 (2 lines max!)
"""

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP25_DIR = STUDIO_DIR / "episodes" / "25-humpback-whales-hawaii-stars"
OVERLAYS_DIR = EP25_DIR / "edit" / "overlays"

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
        idx = 1 if (bold and italic) else (0 if bold else 7)
        return ImageFont.truetype(str(FONT_SANS), size, index=idx)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def load_serif(size: int, weight: int = 550, italic: bool = False):
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    f = ImageFont.truetype(str(p), size)
    try:
        f.set_variation_by_axes([max(400, min(800, int(weight)))])
    except Exception:
        pass
    return f


def smoothstep(u: float) -> float:
    u = max(0.0, min(1.0, u))
    return u * u * (3.0 - 2.0 * u)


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
    """Draw horizontally centered tracked text preserving natural glyph advance for Hawaiian ʻokina."""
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


def draw_plaque_shell(cw: int, ch: int, S: int, rad_px: int = 18):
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
        fill=(4, 7, 14, 122),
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
    2x-supersampled Frame-1 viral hook plaque (`CW=920, CH=132` -> strictly y=116..248 at cy=182,
    uniform width across ALL top plaques for 0.00s flush bezel-to-bezel crossfades!).
    """
    S = 2
    CW, CH = 920, 132
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    t1_sz = 39
    tr1 = 1.9
    f1 = load_serif(int(t1_sz * S), weight=700, italic=False)
    max_inner = (CW - 110) * S
    while t1_sz > 24:
        est_w = sum(max(cd.textlength(c, font=f1), 1.0) for c in line1) + (tr1 * S) * max(0, len(line1) - 1)
        if est_w <= max_inner:
            break
        t1_sz -= 1
        f1 = load_serif(int(t1_sz * S), weight=700, italic=False)

    draw_centered_tracked_text(
        cd, cx, y0 + int(37 * S), line1, f1, GOLD_TEXT, tracking=tr1 * S, stroke_width=0
    )

    div_y = y0 + int(66 * S)
    cd.line([(x0 + int(54 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(54 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    t2_sz = 22
    tr2 = 2.0
    f2 = load_serif(int(t2_sz * S), weight=550, italic=False)
    while t2_sz > 16:
        est_w = sum(max(cd.textlength(c, font=f2), 1.0) for c in line2) + (tr2 * S) * max(0, len(line2) - 1)
        if est_w <= max_inner:
            break
        t2_sz -= 1
        f2 = load_serif(int(t2_sz * S), weight=550, italic=False)

    draw_centered_tracked_text(
        cd, cx, y0 + int(92 * S), line2, f2, IVORY_TEXT, tracking=tr2 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False) -> Image.Image:
    """
    2x-supersampled dark-twilight gold-bezel museum data badge (`CW=920, CH=132`, strictly y=116..248 at cy=182).
    Uniform width `920px` across all top plaques guarantees rock-steady flush bezel-to-bezel 0.00s dissolves!
    """
    S = 2
    if compact:
        CW = 476
        t_sz = 28 if len(title) > 15 else 31
        tr = 1.1
    else:
        CW = 920
        if len(title) >= 28:
            t_sz = 31
            tr = 1.15
        elif len(title) >= 22:
            t_sz = 34
            tr = 1.35
        else:
            t_sz = 37
            tr = 1.65

    CH = 132
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(t_sz * S), weight=700, italic=False)
    max_inner = (CW - 104) * S
    while t_sz > 20:
        est_w = sum(max(cd.textlength(c, font=f1), 1.0) for c in title) + (tr * S) * max(0, len(title) - 1)
        if est_w <= max_inner:
            break
        t_sz -= 1
        f1 = load_serif(int(t_sz * S), weight=700, italic=False)

    draw_centered_tracked_text(
        cd, cx, y0 + int(37 * S), title, f1, GOLD_TEXT, tracking=tr * S, stroke_width=0
    )

    div_y = y0 + int(66 * S)
    rule_span = int((CW * 0.36) * S)
    cd.line([(cx - rule_span, div_y), (cx - int(10 * S), div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    cd.line([(cx + int(10 * S), div_y), (cx + rule_span, div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    dr = int(3.8 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    s_sz = 22.5 if compact else 24.5
    f2 = load_serif(int(s_sz * S), weight=550, italic=True)
    while s_sz > 17:
        if cd.textlength(era, font=f2) <= max_inner:
            break
        s_sz -= 1
        f2 = load_serif(int(s_sz * S), weight=550, italic=True)
    ew = cd.textlength(era, font=f2)
    eb = cd.textbbox((0, 0), era, font=f2)
    eh = eb[3] - eb[1]
    cd.text(
        (cx - ew / 2.0, y0 + int(92 * S) - eh / 2.0 - eb[1]),
        era,
        font=f2,
        fill=SUB_IVORY,
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_icon_popin_card(
    icon_path: Path, target_w: int, badge_title: str, badge_sub: str, max_height_px: int = 640
) -> Image.Image:
    """
    2x-supersampled elastic RGBA cutout showcase card (`popin_whale_eye_optics.png`)
    with clean alpha trim, warm cast drop shadow, and an integrated dark-twilight brushed-gold
    museum badge pill tucked neatly underneath.
    """
    S = 2
    src = Image.open(icon_path).convert("RGBA")
    arr = np.array(src)
    arr[..., 3] = np.where(arr[..., 3] <= 12, 0, arr[..., 3])
    src = Image.fromarray(arr)
    ys, xs = np.where(arr[..., 3] > 20)
    src = src.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    scale = min(target_w / float(src.width), max_height_px / float(src.height))
    iw = max(2, int(round(src.width * scale * S)))
    ih = max(2, int(round(src.height * scale * S)))
    scaled = src.resize((iw, ih), Image.Resampling.LANCZOS)

    pad_x = int(76 * S)
    pad_top = int(24 * S)
    pill_h = int(98 * S)
    gap_y = int(18 * S)
    pad_bot = int(22 * S)

    cw = max(iw + pad_x * 2, int(740 * S))
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Cast twilight drop shadow behind brass optical medallion
    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (4, 8, 16, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.62)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(12 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(14 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    # Integrated dark-twilight gold-bezel museum badge underneath
    pill_w = int(680 * S)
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
        fill=(4, 8, 16, 148),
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

    f_t = load_serif(int(29 * S), italic=False)
    draw_centered_tracked_text(
        pd, cx, py0 + int(33 * S), badge_title, f_t, GOLD_TEXT, tracking=1.5 * S, stroke_width=int(0.9 * S)
    )
    f_s = load_serif(int(21.5 * S), italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(70 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def _draw_micro_callout_pill(
    canvas: Image.Image,
    label: str,
    pill_xy: tuple,
    target_xy: tuple,
    alpha_scale: float,
    S: int = 2,
):
    """Draw a 2x-supersampled dark-twilight brushed-gold micro-callout pill + hairline leader."""
    if alpha_scale <= 0.01:
        return
    a = max(0.0, min(1.0, alpha_scale))
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)

    px, py = pill_xy[0] * S, pill_xy[1] * S
    tx, ty = target_xy[0] * S, target_xy[1] * S

    font = load_serif(int(20.5 * S), italic=False)
    tr = 1.0 * S
    advs = [
        ld.textlength(" ", font=font) * 1.05 if c == " "
        else max(ld.textlength(c, font=font), ld.textbbox((0, 0), c, font=font, stroke_width=int(0.55 * S))[2] - ld.textbbox((0, 0), c, font=font, stroke_width=int(0.55 * S))[0])
        for c in label
    ]
    text_w = sum(advs) + tr * max(0, len(label) - 1)
    pill_w = int(text_w + 40 * S)
    pill_h = int(48 * S)
    x0 = max(int(36 * S), min(canvas.width - int(36 * S) - pill_w, int(px - pill_w / 2.0)))
    y0 = int(py - pill_h / 2.0)
    x1 = x0 + pill_w
    y1 = y0 + pill_h
    pcx = (x0 + x1) / 2.0
    pcy = (y0 + y1) / 2.0
    rad = int(13 * S)

    # Connect from left edge if target is left of pill, else right/top/bottom
    if tx < x0:
        lx0, ly0 = x0, pcy
    elif tx > x1:
        lx0, ly0 = x1, pcy
    elif ty >= pcy:
        lx0, ly0 = pcx, y1
    else:
        lx0, ly0 = pcx, y0

    # Leader hairline with dark micro-halo
    ld.line([(lx0, ly0), (tx, ty)], fill=(8, 14, 24, 175), width=int(4.2 * S))
    ld.line([(lx0, ly0), (tx, ty)], fill=(246, 212, 126, 238), width=int(2.0 * S))
    rr = int(7.5 * S)
    rd = int(3.5 * S)
    ld.ellipse([tx - rr, ty - rr, tx + rr, ty + rr], fill=(11, 17, 30, 185), outline=GOLD_OUTER, width=int(1.7 * S))
    ld.ellipse([tx - rd, ty - rd, tx + rd, ty + rd], fill=GOLD_TEXT)

    # Pill background + double gold border
    ld.rounded_rectangle([x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)], radius=rad, fill=(4, 8, 16, 132))
    ld.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(11, 17, 30, 244))
    ld.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=GOLD_OUTER, width=int(2.1 * S))
    ld.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=max(4, rad - int(3 * S)),
        outline=GOLD_INNER,
        width=int(0.85 * S),
    )
    draw_centered_tracked_text(ld, pcx, pcy, label, font, GOLD_TEXT, tracking=tr, stroke_width=int(0.55 * S))

    if a < 0.999:
        arr = np.array(layer, dtype=np.uint8)
        arr[..., 3] = np.clip(arr[..., 3].astype(np.float32) * a, 0, 255).astype(np.uint8)
        layer = Image.fromarray(arr, mode="RGBA")
    canvas.alpha_composite(layer)


def render_spyhop_sightline_overlay(
    u: float,
    eye_xy_1080=(563, 1202),
    pleiades_xy_1080=(586, 504),
    horizon_y_1080=1068,
) -> Image.Image:
    """
    2x-supersampled PIL architectural golden optical sightline overlay for Beat 04b
    (rendered in canonical 1080x1920 plate space so it stays 100% pixel-locked to the
    spyhopping humpback's eye and the Pleiades cluster overhead during Ken Burns motion!):
      - Glowing brushed-gold concentric eye anchor at `eye_xy_1080`
      - Soft translucent starlight sight-cone fanning from whale eye to Pleiades
      - Primary razor-sharp brushed-gold optical sightline sweeping smoothly up to Pleiades
      - Horizontal ocean-surface baseline + graduated brass elevation protractor arc with degree ticks
      - Concentric astronomical target reticle locking onto the Pleiades cluster
      - Two crisp museum micro-callouts (`PLEIADES · MAKALIʻI` & `CETACEAN EYE · SKY FIX`)
    """
    S = 2
    cw, ch = W * S, H * S
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)

    ex, ey = eye_xy_1080[0] * S, eye_xy_1080[1] * S
    px, py = pleiades_xy_1080[0] * S, pleiades_xy_1080[1] * S

    # Animation phases over u in [0, 1]
    eye_a = smoothstep((u - 0.02) / 0.14)
    ray_prog = smoothstep((u - 0.06) / 0.36)
    arc_prog = smoothstep((u - 0.16) / 0.30)
    ret_prog = smoothstep((u - 0.34) / 0.24)
    lbl_a = smoothstep((u - 0.42) / 0.20)

    # 1. Soft golden starlight sight-cone (whale eye -> bracketing Pleiades cluster)
    if ray_prog > 0.02:
        cone_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cd = ImageDraw.Draw(cone_layer)
        left_top = (px - int(118 * S), py + int(16 * S))
        right_top = (px + int(112 * S), py + int(6 * S))
        lx_cur = ex + (left_top[0] - ex) * ray_prog
        ly_cur = ey + (left_top[1] - ey) * ray_prog
        rx_cur = ex + (right_top[0] - ex) * ray_prog
        ry_cur = ey + (right_top[1] - ey) * ray_prog
        cd.polygon([(ex, ey), (lx_cur, ly_cur), (rx_cur, ry_cur)], fill=(255, 224, 136, int(34 * ray_prog)))
        # Delicate outer optical wedge rays
        cd.line([(ex, ey), (lx_cur, ly_cur)], fill=(248, 214, 128, int(118 * ray_prog)), width=int(1.4 * S))
        cd.line([(ex, ey), (rx_cur, ry_cur)], fill=(248, 214, 128, int(118 * ray_prog)), width=int(1.4 * S))
        canvas.alpha_composite(cone_layer)

    # 2. Horizontal eye-level ocean reference + graduated brass elevation protractor arc
    if arc_prog > 0.01:
        r_arc = int(172 * S)
        # Subtle sea-surface horizon baseline extending rightward from whale eye
        base_len = int(265 * S) * arc_prog
        # Dashed horizontal reference line with dark micro-halo
        dash_n = 16
        for k in range(dash_n):
            f0 = k / float(dash_n)
            f1 = (k + 0.58) / float(dash_n)
            x0 = ex + base_len * f0
            x1 = ex + base_len * min(1.0, f1)
            d.line([(x0, ey), (x1, ey)], fill=(10, 17, 30, int(140 * arc_prog)), width=int(3.6 * S))
            d.line([(x0, ey), (x1, ey)], fill=(244, 212, 132, int(200 * arc_prog)), width=int(1.7 * S))

        # Sightline angle (radians, standard screen coords where up is -y)
        ang_ray = math.atan2(py - ey, px - ex)  # ~ -1.54 rad (-88 deg)
        # Sweep protractor arc from 0 rad (rightward horizontal) up to ang_ray
        n_steps = 48
        arc_pts = []
        for k in range(n_steps + 1):
            a_k = ang_ray * (k / float(n_steps)) * arc_prog
            arc_pts.append((ex + math.cos(a_k) * r_arc, ey + math.sin(a_k) * r_arc))
        # Soft luminous wedge fill inside elevation protractor
        wedge = [(ex, ey)] + arc_pts
        wedge_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        wd = ImageDraw.Draw(wedge_layer)
        wd.polygon(wedge, fill=(255, 218, 120, int(36 * arc_prog)))
        canvas.alpha_composite(wedge_layer)

        # Double brass elevation arc strokes with dark readability halo
        if len(arc_pts) >= 2:
            d.line(arc_pts, fill=(10, 17, 30, int(165 * arc_prog)), width=int(5.2 * S))
            d.line(arc_pts, fill=(255, 218, 122, int(238 * arc_prog)), width=int(2.4 * S))
        # Inner concentric brass hairline arc
        r_arc_in = int(148 * S)
        arc_in_pts = [
            (ex + math.cos(ang_ray * (k / float(n_steps)) * arc_prog) * r_arc_in,
             ey + math.sin(ang_ray * (k / float(n_steps)) * arc_prog) * r_arc_in)
            for k in range(n_steps + 1)
        ]
        if len(arc_in_pts) >= 2:
            d.line(arc_in_pts, fill=(238, 200, 110, int(155 * arc_prog)), width=int(1.2 * S))

        # Fine brass degree ticks every 10 degrees along protractor arc
        max_deg = int(abs(math.degrees(ang_ray)) * arc_prog)
        for deg in range(10, max_deg, 10):
            ar = -math.radians(deg)
            t_in = r_arc - (int(14 * S) if deg % 30 == 0 else int(8 * S))
            t_out = r_arc + int(5 * S)
            d.line(
                [(ex + math.cos(ar) * t_in, ey + math.sin(ar) * t_in),
                 (ex + math.cos(ar) * t_out, ey + math.sin(ar) * t_out)],
                fill=(255, 224, 140, int(225 * arc_prog)),
                width=int(1.8 * S if deg % 30 == 0 else 1.2 * S),
            )

    # 3. Primary razor-sharp brushed-gold sightline ray (whale eye -> Pleiades center)
    if ray_prog > 0.01:
        rx = ex + (px - ex) * ray_prog
        ry = ey + (py - ey) * ray_prog
        # Soft luminous golden glow behind ray
        glow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.line([(ex, ey), (rx, ry)], fill=(255, 218, 118, 115), width=int(10 * S))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=int(5 * S)))
        canvas.alpha_composite(glow)

        # Dark contrast halo + crisp gold solid core ray
        d.line([(ex, ey), (rx, ry)], fill=(10, 17, 30, 175), width=int(5.6 * S))
        d.line([(ex, ey), (rx, ry)], fill=(255, 226, 144, 250), width=int(2.6 * S))

        # Subtle astronomical distance tick marks along sightline
        dx, dy = px - ex, py - ey
        dist = math.hypot(dx, dy)
        nx, ny = -dy / dist, dx / dist  # perpendicular unit vector
        for frac in (0.22, 0.38, 0.54, 0.70, 0.84):
            if frac <= ray_prog:
                mx = ex + dx * frac
                my = ey + dy * frac
                tl = int(9 * S)
                d.line([(mx - nx * tl, my - ny * tl), (mx + nx * tl, my + ny * tl)], fill=(255, 226, 144, 210), width=int(1.6 * S))

    # 4. Glowing brushed-gold whale eye anchor reticle
    if eye_a > 0.01:
        r_out = int(30 * S * (0.85 + 0.15 * eye_a))
        r_in = int(17 * S)
        r_dot = int(4.5 * S)
        a_out = int(242 * eye_a)
        d.ellipse([ex - r_out, ey - r_out, ex + r_out, ey + r_out], outline=(10, 17, 30, int(170 * eye_a)), width=int(5.2 * S))
        d.ellipse([ex - r_out, ey - r_out, ex + r_out, ey + r_out], outline=(255, 218, 118, a_out), width=int(2.4 * S))
        d.ellipse([ex - r_in, ey - r_in, ex + r_in, ey + r_in], outline=(255, 238, 180, int(195 * eye_a)), width=int(1.3 * S))
        d.ellipse([ex - r_dot, ey - r_dot, ex + r_dot, ey + r_dot], fill=(255, 240, 186, a_out))

    # 5. Concentric astronomical Pleiades target reticle
    if ret_prog > 0.01:
        s_ret = 0.72 + 0.28 * ret_prog
        r_big = int(124 * S * s_ret)
        r_mid = int(86 * S * s_ret)
        a_ret = int(242 * ret_prog)

        # Outer segmented brass astrolabe ring around Pleiades
        n_seg = 24
        for k in range(n_seg):
            a0 = (k / float(n_seg)) * 2.0 * math.pi
            a1 = ((k + 0.62) / float(n_seg)) * 2.0 * math.pi
            pts = [
                (px + math.cos(a0 + (a1 - a0) * j / 6.0) * r_big,
                 py + math.sin(a0 + (a1 - a0) * j / 6.0) * r_big)
                for j in range(7)
            ]
            d.line(pts, fill=(10, 17, 30, int(145 * ret_prog)), width=int(4.4 * S))
            d.line(pts, fill=(255, 218, 122, a_ret), width=int(2.1 * S))

        # Inner continuous hairline ring
        d.ellipse([px - r_mid, py - r_mid, px + r_mid, py + r_mid], outline=(116, 206, 218, int(190 * ret_prog)), width=int(1.5 * S))

        # 4 delicate cardinal crosshair ticks outside outer ring
        for deg in (0, 90, 180, 270):
            ar = math.radians(deg)
            t0 = r_big - int(10 * S)
            t1 = r_big + int(16 * S)
            d.line(
                [(px + math.cos(ar) * t0, py + math.sin(ar) * t0),
                 (px + math.cos(ar) * t1, py + math.sin(ar) * t1)],
                fill=(255, 226, 144, a_ret),
                width=int(2.2 * S),
            )

        # Small luminous target bead at Pleiades center
        rc = int(5.5 * S)
        d.ellipse([px - rc, py - rc, px + rc, py + rc], fill=(255, 244, 196, a_ret))

    # 6. Two crisp museum micro-callout pills (strictly clear of top plaque y=249 & captions y=1480)
    if lbl_a > 0.01:
        _draw_micro_callout_pill(
            canvas,
            label="PLEIADES · MAKALIʻI",
            pill_xy=(830, 398),
            target_xy=(690, 464),
            alpha_scale=lbl_a,
            S=S,
        )
        _draw_micro_callout_pill(
            canvas,
            label="CETACEAN EYE · SKY FIX",
            pill_xy=(812, 1265),
            target_xy=(592, 1208),
            alpha_scale=lbl_a,
            S=S,
        )

    return canvas.resize((W, H), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Opaque dark-twilight top header plaque (`PATHFINDR · MAP OF THE HEAVENS` + `MAUI WINTER SKY · 20.8° N`)
    strictly inside y = 115..249 + delicate brushed-gold double hairline neatline over Beat 06 Ahsoka Maui payoff.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    draw.rectangle([38, 46, W - 38, H - 46], outline=(232, 204, 134, 132), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(232, 204, 134, 74), width=1)

    S = 2
    CW, CH = 920, 132
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(33 * S), weight=700, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(40 * S), line1, f1, IVORY_TEXT, tracking=2.3 * S, stroke_width=0
    )

    div_y = y0 + int(69 * S)
    cd.line([(x0 + int(64 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(64 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(25 * S), weight=650, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, GOLD_TEXT, tracking=2.8 * S, stroke_width=0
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
    2x-supersampled EB Garamond (weight 700) museum editorial caption pill strictly inside y = 1480..1610
    (2 lines max, crisp dark translucent twilight pill, authentic Hawaiian ʻokina, ZERO Avenir Next / DejaVu Sans!).
    """
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    font_size = 44
    font = load_serif(font_size * S, weight=700, italic=False)
    while font_size > 34:
        widths = [draw.textlength(ln, font=font) for ln in lines]
        if max(widths) <= (W - 156) * S:
            break
        font_size -= 1
        font = load_serif(font_size * S, weight=700, italic=False)

    line_h = 46 * S
    pad_x, pad_y = 34 * S, 16 * S
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min((W - 88) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 4 * S

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1482.0 * S, min(1608.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    shadow_col = (2, 6, 16, 158)
    bg_col = (10, 18, 32, 240)
    border_col = (232, 194, 106, 212)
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

    out_1x = img.resize((W, H), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_1x.save(out_path)
    return out_path


def build_all_ep25_overlays(tl: dict) -> dict:
    """Build all Episode 25 plaques, Whale Eye Optics pop-in, finale header, and 25 captions."""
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
            max_height_px=int(ip.get("max_height_px", 640)),
        )
        cx, cy = ip["center_xy"]
        cards_info[iid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ip["resting_overlay_png"])

    fw = tl["overlays"]["finale_watermark"]
    render_finale_header_plaque(STUDIO_DIR / fw["png"], fw["line1"], fw["line2"])

    for cap in tl["overlays"]["captions"]:
        render_caption_png(STUDIO_DIR / cap["png"], cap["lines"], cap.get("highlight", ""))

    return cards_info
