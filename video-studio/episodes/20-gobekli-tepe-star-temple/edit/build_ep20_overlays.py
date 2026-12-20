#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 20
("Göbekli Tepe: The 11,600-Year-Old Star Temple" · Batch 3 — Week Three):
  - Beat 01a Frame-1 Hook Plaque (`GÖBEKLI TEPE · 11,600 YRS AGO` / `ANATOLIA · 37.22° N`) in y = 115..249
  - Crisp 2x-supersampled PIL Timeline Comparison Bar (`GÖBEKLI TEPE 9600 BCE · STONEHENGE 3000 BCE · GIZA 2560 BCE`)
    floating cleanly in the open twilight sky band (y = 277..411)
  - 14 script-synced dark-twilight archival data plaques strictly in y = 115..249
    (including bold `ONLY 5% EXCAVATED` stat plaque with 5% gold excavation bar!)
  - Elastic RGBA pop-in showcase card (`popin_t_pillar_scale.png` -> `16-TON T-PILLARS · 5.5 METERS`)
  - Beat 08 Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `GÖBEKLI TEPE · 37.22° N`)
    + delicate gold hairline neatline (zero collision with Scorpius constellation!)
  - 26 canonical speech-synced editorial captions locked strictly inside y = 1480..1610
    (2 lines max, upright Avenir Next Bold, crisp ö/Ö glyphs, ZERO DejaVu Sans!)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP20_DIR = STUDIO_DIR / "episodes" / "20-gobekli-tepe-star-temple"
OVERLAYS_DIR = EP20_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920

# Palette — Obsidian Anatolian Twilight + Brushed Gold + Archival Limestone Ivory
TWILIGHT_BG = (11, 17, 30, 248)
TWILIGHT_BAR_BG = (11, 17, 30, 236)
TWILIGHT_PILL = (11, 17, 29, 234)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 175)
GOLD_TEXT = (255, 214, 114, 255)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (224, 214, 194, 244)
TRACK_DIM = (112, 98, 72, 165)


def load_sans(size: int, bold: bool = True):
    """Load upright Avenir Next Bold (index=0) or Demi Bold (index=2). Never DejaVu Sans."""
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=0 if bold else 2)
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
    widths = []
    for ch in text:
        if ch == " ":
            widths.append(draw.textlength(" ", font=font) * 1.05)
        else:
            bb = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
            widths.append(max(draw.textlength(ch, font=font), bb[2] - bb[0]))
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    ref_bb = draw.textbbox((0, 0), "H0", font=font, stroke_width=stroke_width)
    ref_h = ref_bb[3] - ref_bb[1]
    y_top = cy - ref_h / 2.0 - ref_bb[1]
    x = cx - total_w / 2.0
    for ch, w in zip(text, widths):
        if ch != " ":
            draw.text((x, y_top), ch, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=fill)
        x += w + tracking
    return total_w


def draw_plaque_shell(cw: int, ch: int, S: int, rad_px: int = 18, bg_col: tuple = TWILIGHT_BG):
    """Create 2x-supersampled opaque dark-twilight double-gold-bezel museum plaque."""
    pad_x = int(10 * S)
    pad_y = int(10 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(rad_px * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Soft cast shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(4, 7, 14, 122),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(shadow)

    # Opaque dark-twilight body + double champagne-gold bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg_col)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=GOLD_OUTER, width=int(2.6 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=max(4, rad - int(4 * S)),
        outline=GOLD_INNER,
        width=int(1.1 * S),
    )

    # 4 corner brass studs
    sr = int(2.4 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=GOLD_OUTER)

    return canvas, card, cd, (x0, y0, x1, y1)


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled Frame-1 viral hook plaque (`CW=890, CH=134` -> strictly y=115..249 at cy=182):
    `GÖBEKLI TEPE · 11,600 YRS AGO` in radiant brushed gold over `ANATOLIA · 37.22° N`.
    """
    S = 2
    CW, CH = 890, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    # Line 1: Bold EB Garamond display gold title (clean Ö umlaut clearance!)
    f1 = load_serif(int(36 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(40 * S), line1, f1, GOLD_TEXT, tracking=1.6 * S, stroke_width=int(1.0 * S)
    )

    # Gold hairline divider + center diamond
    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(58 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 178), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(58 * S), div_y)], fill=(218, 178, 88, 178), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    # Line 2: Crisp archival ivory tracked subtitle
    f2 = load_serif(int(23 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, IVORY_TEXT, tracking=2.6 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_timeline_comparison_bar() -> Image.Image:
    """
    2x-supersampled museum-grade chronological comparison bar (`CW=940, CH=134`, y=277..411 at cy=344):
    Proportional BCE axis comparing:
      - GÖBEKLI TEPE (9600 BCE) — gleaming gold beacon on far left
      - STONEHENGE (3000 BCE) — warm ivory beacon (+6,600 yrs)
      - GIZA (2560 BCE) — warm ivory beacon (+7,040 yrs)
    """
    S = 2
    CW, CH = 940, 134
    cw, ch = CW * S, CH * S

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18, bg_col=TWILIGHT_BAR_BG)

    # Proportional timeline coordinates inside the card
    # Span: 9600 BCE -> 2560 BCE (7,040 years total)
    # Give Giza & Stonehenge clean horizontal separation while staying visually true to the 6,600-year chasm!
    tx_left = x0 + int(118 * S)
    tx_right = x1 - int(94 * S)
    axis_y = y0 + int(56 * S)

    # Marker x-positions: Göbekli Tepe (0.00), Stonehenge (0.74 -> clear visual gap to Giza at 1.00)
    x_gt = tx_left
    x_sh = int(tx_left + (tx_right - tx_left) * 0.72)
    x_gz = tx_right

    # Subtle background axis rail
    cd.rounded_rectangle(
        [tx_left, axis_y - int(3 * S), tx_right, axis_y + int(3 * S)],
        radius=int(3 * S),
        fill=(84, 74, 56, 190),
    )
    # Luminous gold highlight bar spanning the 6,600-year gap from Göbekli Tepe -> Stonehenge
    cd.rounded_rectangle(
        [x_gt, axis_y - int(3.5 * S), x_sh, axis_y + int(3.5 * S)],
        radius=int(3 * S),
        fill=(232, 192, 98, 235),
    )

    # Tick marks every ~1,000 yrs along the rail
    for frac in (0.144, 0.288, 0.432, 0.576, 0.86):
        tx = int(tx_left + (tx_right - tx_left) * frac)
        cd.line([(tx, axis_y - int(7 * S)), (tx, axis_y + int(7 * S))], fill=(218, 178, 88, 130), width=int(1.2 * S))

    # Span callout pill centered above the 6,600-year gold gap with crisp PIL vector arrows (zero missing glyphs!)
    gap_cx = (x_gt + x_sh) // 2
    f_span = load_sans(int(17 * S), bold=True)
    span_txt = "6,600 YEARS OLDER"
    span_w = draw_centered_tracked_text(cd, gap_cx, y0 + int(27 * S), span_txt, f_span, GOLD_TEXT, tracking=1.1 * S)
    arr_y = y0 + int(27 * S)
    arr_gap = int(14 * S)
    arr_lx1 = int(gap_cx - span_w / 2.0 - arr_gap)
    arr_lx0 = max(x_gt + int(18 * S), arr_lx1 - int(46 * S))
    arr_rx0 = int(gap_cx + span_w / 2.0 + arr_gap)
    arr_rx1 = min(x_sh - int(18 * S), arr_rx0 + int(46 * S))
    ah = int(4.5 * S)
    aw = int(6.5 * S)
    # Left gold vector arrow
    cd.line([(arr_lx0, arr_y), (arr_lx1, arr_y)], fill=GOLD_OUTER, width=int(1.6 * S))
    cd.polygon([(arr_lx0, arr_y), (arr_lx0 + aw, arr_y - ah), (arr_lx0 + aw, arr_y + ah)], fill=GOLD_TEXT)
    # Right gold vector arrow
    cd.line([(arr_rx0, arr_y), (arr_rx1, arr_y)], fill=GOLD_OUTER, width=int(1.6 * S))
    cd.polygon([(arr_rx1, arr_y), (arr_rx1 - aw, arr_y - ah), (arr_rx1 - aw, arr_y + ah)], fill=GOLD_TEXT)

    # Node 1: GÖBEKLI TEPE (glowing gold diamond + outer halo ring)
    r_outer = int(12 * S)
    r_inner = int(7.5 * S)
    cd.ellipse([x_gt - r_outer, axis_y - r_outer, x_gt + r_outer, axis_y + r_outer], fill=(255, 214, 114, 72))
    cd.polygon(
        [(x_gt, axis_y - r_inner), (x_gt + r_inner, axis_y), (x_gt, axis_y + r_inner), (x_gt - r_inner, axis_y)],
        fill=GOLD_TEXT,
        outline=(255, 248, 224, 255),
        width=int(1.5 * S),
    )

    # Node 2: STONEHENGE & Node 3: GIZA (crisp ivory-gold circles)
    for nx in (x_sh, x_gz):
        nr = int(6.5 * S)
        cd.ellipse(
            [nx - nr, axis_y - nr, nx + nr, axis_y + nr],
            fill=IVORY_TEXT,
            outline=GOLD_OUTER,
            width=int(2.0 * S),
        )

    # Labels underneath each monument
    f_name_hi = load_serif(int(21.5 * S), italic=False)
    f_name = load_serif(int(19.5 * S), italic=False)
    f_yr_hi = load_sans(int(16.5 * S), bold=True)
    f_yr = load_sans(int(15.5 * S), bold=False)

    # Göbekli Tepe label (left-anchored nicely centered under x_gt)
    draw_centered_tracked_text(cd, x_gt + int(12 * S), y0 + int(81 * S), "GÖBEKLI TEPE", f_name_hi, GOLD_TEXT, tracking=1.0 * S, stroke_width=int(0.6 * S))
    draw_centered_tracked_text(cd, x_gt + int(12 * S), y0 + int(102 * S), "9600 BCE", f_yr_hi, IVORY_TEXT, tracking=1.0 * S)

    # Stonehenge label
    draw_centered_tracked_text(cd, x_sh - int(8 * S), y0 + int(81 * S), "STONEHENGE", f_name, IVORY_TEXT, tracking=0.9 * S)
    draw_centered_tracked_text(cd, x_sh - int(8 * S), y0 + int(102 * S), "3000 BCE", f_yr, SUB_IVORY, tracking=0.9 * S)

    # Giza label
    draw_centered_tracked_text(cd, x_gz - int(4 * S), y0 + int(81 * S), "GIZA", f_name, IVORY_TEXT, tracking=1.2 * S)
    draw_centered_tracked_text(cd, x_gz - int(4 * S), y0 + int(102 * S), "2560 BCE", f_yr, SUB_IVORY, tracking=0.9 * S)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False, stat_progress_pct: int = 0) -> Image.Image:
    """
    2x-supersampled dark-twilight gold-bezel museum data badge (`CH=134`, strictly y=115..249 at cy=182).
    If `stat_progress_pct` > 0 (e.g., 5 for `ONLY 5% EXCAVATED`), renders a sleek gold micro-progress bar in the divider!
    """
    S = 2
    if compact:
        CW = 476
    elif len(title) >= 24:
        CW = 860
    elif len(title) >= 18:
        CW = 780
    else:
        CW = 680
    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    # Line 1: Bold EB Garamond gold headline
    if compact:
        t_sz = 29 if len(title) > 15 else 31
        tr = 1.1
    elif len(title) >= 24:
        t_sz = 33
        tr = 1.4
    elif len(title) >= 18:
        t_sz = 35
        tr = 1.6
    else:
        t_sz = 39
        tr = 1.8

    f1 = load_serif(int(t_sz * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), title, f1, GOLD_TEXT, tracking=tr * S, stroke_width=int(1.0 * S)
    )

    div_y = y0 + int(68 * S)
    if stat_progress_pct > 0:
        # Bold excavation stat micro-bar (5% bright gold fill on 95% dark bronze track!)
        bar_w = int(380 * S)
        bar_h = int(8 * S)
        bx0 = cx - bar_w // 2
        by0 = div_y - bar_h // 2
        cd.rounded_rectangle([bx0, by0, bx0 + bar_w, by0 + bar_h], radius=int(4 * S), fill=TRACK_DIM)
        fill_w = max(int(24 * S), int(bar_w * (stat_progress_pct / 100.0)))
        cd.rounded_rectangle([bx0, by0, bx0 + fill_w, by0 + bar_h], radius=int(4 * S), fill=GOLD_TEXT)
        cd.rounded_rectangle([bx0, by0, bx0 + bar_w, by0 + bar_h], radius=int(4 * S), outline=GOLD_INNER, width=int(1.0 * S))
    else:
        # Hairline gold rule + diamond
        rule_span = int((CW * 0.35) * S)
        cd.line([(cx - rule_span, div_y), (cx - int(10 * S), div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
        cd.line([(cx + int(10 * S), div_y), (cx + rule_span, div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
        dr = int(3.8 * S)
        cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    # Line 2: Italic EB Garamond archival subtitle
    s_sz = 22.5 if compact else 24.5
    f2 = load_serif(int(s_sz * S), italic=True)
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


def render_icon_popin_card(icon_path: Path, target_w: int, badge_title: str, badge_sub: str) -> Image.Image:
    """
    2x-supersampled elastic RGBA cutout showcase card (`popin_t_pillar_scale.png`)
    with clean alpha trim, warm cast drop shadow, and an integrated dark-twilight
    brushed-gold data plaque tucked neatly underneath.
    """
    S = 2
    src = Image.open(icon_path).convert("RGBA")
    arr = np.array(src)
    arr[..., 3] = np.where(arr[..., 3] <= 12, 0, arr[..., 3])
    src = Image.fromarray(arr)
    ys, xs = np.where(arr[..., 3] > 20)
    src = src.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))

    iw = int(target_w * S)
    ih = int(round(iw * src.height / float(src.width)))
    scaled = src.resize((iw, ih), Image.Resampling.LANCZOS)

    pad_x = int(90 * S)
    pad_top = int(22 * S)
    pill_h = int(98 * S)
    gap_y = int(12 * S)
    pad_bot = int(20 * S)

    pill_w = int(680 * S)
    cw = max(iw + pad_x * 2, pill_w + int(60 * S))
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Drop shadow behind cut-paper illustration
    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (10, 14, 24, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.46)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(12 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(12 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    # Integrated museum badge pill underneath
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
        fill=(6, 10, 18, 132),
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
        pd, cx, py0 + int(32 * S), badge_title, f_t, GOLD_TEXT, tracking=1.4 * S, stroke_width=int(0.9 * S)
    )
    f_s = load_serif(int(21.5 * S), italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(69 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Opaque dark-twilight top header plaque (`PATHFINDR · MAP OF THE HEAVENS` + `GÖBEKLI TEPE · 37.22° N`)
    strictly inside y = 115..249 + delicate brushed-gold hairline neatline over Beat 08 payoff.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Delicate archival gold hairline neatline framing 9:16 canvas
    draw.rectangle([38, 46, W - 38, H - 46], outline=(232, 204, 134, 134), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(232, 204, 134, 76), width=1)

    # 2x-supersampled opaque dark-twilight top header plaque (CW=860, CH=134 -> y=115..249!)
    S = 2
    CW, CH = 860, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(33 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), line1, f1, IVORY_TEXT, tracking=2.3 * S, stroke_width=int(0.8 * S)
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(64 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(64 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(26 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(92 * S), line2, f2, GOLD_TEXT, tracking=2.8 * S, stroke_width=int(0.8 * S)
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
    (2 lines max, upright Avenir Next Bold, crisp ö/Ö, zero DejaVu Sans).
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    max_chars = max(len(ln) for ln in lines)
    font_size = 38 if max_chars > 28 else 41
    font = load_sans(font_size, bold=True)

    line_h = 48
    pad_x, pad_y = 32, 16
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 88, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 6  # 1-line: 74px, 2-line: 122px

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1480.0, min(1610.0 - box_h, y_center - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    shadow_col = (4, 8, 16, 152)
    bg_col = TWILIGHT_PILL
    border_col = (228, 190, 102, 172)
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


def build_all_ep20_overlays(tl: dict) -> dict:
    """Build all Episode 20 plaques, timeline comparison bar, elastic T-pillar pop-in, finale header, and 26 captions."""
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

    for tb in tl["overlays"].get("timeline_bars", []):
        tbid = tb["id"]
        card = render_timeline_comparison_bar()
        cx, cy = tb["center_xy"]
        cards_info[tbid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tb["resting_overlay_png"])

    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(
            title=tt["title"],
            era=tt["era"],
            compact=bool(tt.get("compact", False)),
            stat_progress_pct=int(tt.get("stat_progress_pct", 0)),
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
            y_center=cap.get("y_center", 1545),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP20_DIR / "timeline.json").read_text())
    cards = build_all_ep20_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
