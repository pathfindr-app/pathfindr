#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 22
("Why Christmas Is on December 25th — The Sun Standing Still" · Batch 4 — Sacred Winter Skies):
  - Unified Typography: 100% EB Garamond (variable weight 400..800 + EB Garamond Italic) across
    EVERY plaque, diagram callout, pop-in card, finale header, and lower-third caption (ZERO DejaVu Sans!).
  - Frame-1 Hook Plaque (`DECEMBER 25TH · THE SOLSTICE` / `WHY NOT DECEMBER 21ST?`) strictly in y = 115..249.
  - 10 continuous dark-twilight gold-bezel plaques strictly in y = 115..249 (ZERO blank top-plaque gaps!).
  - 2 crisp PIL hairline diagram callouts with angled leader lines + target rings on Blender GP Solstice scene:
      * `DEC 21–24 · SOLSTITIUM (3-DAY PAUSE)` -> glowing standstill ring
      * `DEC 25 · SUN CLIMBS NORTH` -> rising golden rebirth arc
  - 1 elastic RGBA pop-in showcase card (`popin_sol_invictus_sun.png` -> `DIES NATALIS SOLIS INVICTI` / `46 BCE Roman Winter Solstice`).
  - Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` / `WINTER SOLSTICE · 0° CAPRICORN`)
    + delicate brushed-gold hairline neatline over uncropped 1.0x intact 360° Zenith.
  - 22 canonical speech-synced editorial captions in EB Garamond SemiBold strictly inside y = 1480..1610 (2 lines max).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP22_DIR = STUDIO_DIR / "episodes" / "22-christmas-december-25-solstice"
OVERLAYS_DIR = EP22_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"

W, H = 1080, 1920

# Palette — Gilded Obsidian Winter Twilight + Brushed Roman Gold + Archival Ivory + Celestial Cyan
TWILIGHT_BG = (11, 17, 30, 248)
TWILIGHT_PILL = (11, 17, 29, 234)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 175)
GOLD_TEXT = (255, 214, 114, 255)
CYAN_ACCENT = (138, 216, 228, 245)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (224, 214, 194, 244)


def load_serif(size: int, weight: int = 500, italic: bool = False) -> ImageFont.FreeTypeFont:
    """Load unified EB Garamond with true variable-font optical weight (400..800)."""
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    font = ImageFont.truetype(str(p), size)
    try:
        font.set_variation_by_axes([max(400, min(800, int(weight)))])
    except Exception:
        pass
    return font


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
            widths.append(bb[2] - bb[0])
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
    """2x-supersampled Frame-1 viral hook plaque (`CW=880, CH=134` -> strictly y=115..249 at cy=182)."""
    S = 2
    CW, CH = 880, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(36 * S), weight=700, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), line1, f1, GOLD_TEXT, tracking=1.9 * S, stroke_width=0
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(56 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 178), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(56 * S), div_y)], fill=(218, 178, 88, 178), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(23 * S), weight=600, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, IVORY_TEXT, tracking=2.6 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False) -> Image.Image:
    """2x-supersampled dark-twilight gold-bezel museum data badge (`CW=880, CH=134`, strictly y=115..249 at cy=182)."""
    S = 2
    CW = 476 if compact else 880
    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    if compact:
        t_sz = 29 if len(title) > 15 else 31
        tr = 1.1
    elif len(title) >= 24:
        t_sz = 33
        tr = 1.4
    else:
        t_sz = 36 if len(title) > 18 else 38
        tr = 1.7

    f1 = load_serif(int(t_sz * S), weight=700, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), title, f1, GOLD_TEXT, tracking=tr * S, stroke_width=0
    )

    div_y = y0 + int(68 * S)
    rule_span = int((CW * 0.34) * S)
    cd.line([(cx - rule_span, div_y), (cx - int(10 * S), div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    cd.line([(cx + int(10 * S), div_y), (cx + rule_span, div_y)], fill=(218, 178, 88, 168), width=int(1.2 * S))
    dr = int(3.8 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    s_sz = 22.5 if compact else 25.0
    f2 = load_serif(int(s_sz * S), weight=500, italic=True)
    ew = cd.textlength(era, font=f2)
    eb = cd.textbbox((0, 0), era, font=f2)
    eh = eb[3] - eb[1]
    cd.text(
        (cx - ew / 2.0, y0 + int(91 * S) - eh / 2.0 - eb[1]),
        era,
        font=f2,
        fill=SUB_IVORY,
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_diagram_callout(label: str, pill_center_xy: tuple, target_xy: tuple, accent: str = "gold"):
    """
    Render a crisp in-scene astronomical diagram callout pill in EB Garamond with hairline angled
    leader line and glowing anchor dot pointing directly onto the Blender GP solstice diagram.
    Returns (cropped_rgba_card, (card_cx, card_cy), full_1x).
    """
    S = 2
    full = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(full)

    px, py = pill_center_xy[0] * S, pill_center_xy[1] * S
    tx, ty = target_xy[0] * S, target_xy[1] * S

    f_sz = 22.5 if len(label) > 28 else 24.5
    f = load_serif(int(f_sz * S), weight=700, italic=False)
    tracking = (1.15 if len(label) > 28 else 1.35) * S
    widths = []
    for ch in label:
        if ch == " ":
            widths.append(d.textlength(" ", font=f) * 1.02)
        else:
            bb = d.textbbox((0, 0), ch, font=f)
            widths.append(bb[2] - bb[0])
    tw = sum(widths) + tracking * max(0, len(label) - 1)

    pw = int(tw + 44 * S)
    ph = int(52 * S)
    x0 = max(int(28 * S), min(W * S - int(28 * S) - pw, int(px - pw / 2.0)))
    x1 = x0 + pw
    px_eff = (x0 + x1) / 2.0
    y0, y1 = int(py - ph / 2.0), int(py + ph / 2.0)

    col_accent = CYAN_ACCENT if accent == "cyan" else GOLD_OUTER
    col_text = (202, 242, 250, 255) if accent == "cyan" else GOLD_TEXT

    # Clean leader line from bottom/top edge of pill near horizontal alignment of target
    start_x = max(x0 + int(32 * S), min(x1 - int(32 * S), tx + (int(44 * S) if px_eff > tx else -int(44 * S))))
    start_y = y1 if ty > py else y0
    elbow_x = start_x
    elbow_y = start_y + (int(42 * S) if ty > py else -int(42 * S))

    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=(6, 10, 18, 170), width=int(4.6 * S))
    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=col_accent, width=int(2.2 * S))

    r_ring = int(10.0 * S)
    r_dot = int(4.8 * S)
    d.ellipse([tx - r_ring, ty - r_ring, tx + r_ring, ty + r_ring], outline=col_accent, width=int(2.0 * S))
    d.ellipse([tx - r_dot, ty - r_dot, tx + r_dot, ty + r_dot], fill=(255, 252, 242, 255))

    shad = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=int(14 * S),
        fill=(4, 8, 16, 152),
    )
    shad = shad.filter(ImageFilter.GaussianBlur(radius=5 * S))
    full.alpha_composite(shad)

    d = ImageDraw.Draw(full)
    d.rounded_rectangle([x0, y0, x1, y1], radius=int(14 * S), fill=(11, 17, 30, 242), outline=col_accent, width=int(2.2 * S))
    draw_centered_tracked_text(d, px_eff, py, label, f, col_text, tracking=tracking, stroke_width=0)

    full_1x = full.resize((W, H), Image.Resampling.LANCZOS)
    bbox = full_1x.getbbox()
    pad = 8
    bx0 = max(0, bbox[0] - pad)
    by0 = max(0, bbox[1] - pad)
    bx1 = min(W, bbox[2] + pad)
    by1 = min(H, bbox[3] + pad)
    cropped = full_1x.crop((bx0, by0, bx1, by1))
    card_cx = (bx0 + bx1) / 2.0
    card_cy = (by0 + by1) / 2.0
    return cropped, (card_cx, card_cy), full_1x


def render_icon_popin_card(
    icon_path: Path,
    target_w: int,
    badge_title: str,
    badge_sub: str,
    compact_pill: bool = False,
) -> Image.Image:
    """
    2x-supersampled elastic RGBA cutout showcase card with clean alpha trim, warm cast drop shadow,
    and an integrated dark-twilight brushed-gold data plaque tucked neatly underneath.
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

    pad_x = int(76 * S)
    pad_top = int(20 * S)
    pill_h = int(56 * S) if compact_pill else int(100 * S)
    gap_y = int(10 * S) if compact_pill else int(16 * S)
    pad_bot = int(16 * S)

    min_w = int(500 * S) if compact_pill else int(740 * S)
    cw = max(iw + pad_x * 2, min_w)
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (14, 18, 28, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.45)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(10 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(11 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    pill_w = int(460 * S) if compact_pill else int(690 * S)
    px0 = cx - pill_w // 2
    py0 = pad_top + ih + gap_y
    px1 = cx + pill_w // 2
    py1 = py0 + pill_h
    rad = int(15 * S) if compact_pill else int(18 * S)

    pshad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(pshad)
    psd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(6 * S), px1 + int(4 * S), py1 + int(6 * S)],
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

    if compact_pill:
        f_t = load_serif(int(24 * S), weight=700, italic=False)
        draw_centered_tracked_text(
            pd, cx, py0 + pill_h / 2.0, badge_title, f_t, GOLD_TEXT, tracking=1.3 * S, stroke_width=0
        )
    else:
        f_t = load_serif(int(29 * S), weight=700, italic=False)
        draw_centered_tracked_text(
            pd, cx, py0 + int(33 * S), badge_title, f_t, GOLD_TEXT, tracking=1.4 * S, stroke_width=0
        )
        f_s = load_serif(int(22.5 * S), weight=500, italic=True)
        sw = pd.textlength(badge_sub, font=f_s)
        sb = pd.textbbox((0, 0), badge_sub, font=f_s)
        sh = sb[3] - sb[1]
        pd.text((cx - sw / 2.0, py0 + int(71 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """Opaque dark-twilight top header plaque strictly inside y = 115..249 + brushed-gold hairline neatline."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    draw.rectangle([38, 46, W - 38, H - 46], outline=(232, 204, 134, 136), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(232, 204, 134, 78), width=1)

    S = 2
    CW, CH = 880, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(33 * S), weight=600, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), line1, f1, IVORY_TEXT, tracking=2.3 * S, stroke_width=0
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(64 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(64 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(26 * S), weight=700, italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(92 * S), line2, f2, GOLD_TEXT, tracking=2.7 * S, stroke_width=0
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
    Lower-third crisp dark translucent caption pill strictly inside y = 1480..1610.
    Unified Batch 4 typography: 2x-supersampled EB Garamond SemiBold (weight=650),
    strictly 2 lines max, ZERO DejaVu Sans, ZERO tofu boxes!
    """
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    max_chars = max(len(ln) for ln in lines)
    font_size = 40 if max_chars > 30 else 44
    font = load_serif(int(font_size * S), weight=650, italic=False)

    line_h = int(49 * S)
    pad_x, pad_y = int(34 * S), int(15 * S)
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min((W - 80) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - int(4 * S)

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1480.0 * S, min(1610.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    shadow_col = (4, 8, 16, 152)
    bg_col = TWILIGHT_PILL
    border_col = (228, 190, 102, 174)
    base_col = IVORY_TEXT
    hi_col = GOLD_TEXT

    draw.rounded_rectangle([x0, y0 + int(5 * S), x1, y1 + int(5 * S)], radius=int(20 * S), fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int(20 * S), fill=bg_col, outline=border_col, width=int(2 * S))

    # Measure ascender/descender so vertical centering inside the pill is optically exact
    ref_bb = draw.textbbox((0, 0), "Hg", font=font)
    ref_h = ref_bb[3] - ref_bb[1]
    total_text_h = (len(lines) - 1) * line_h + ref_h
    first_y = (y0 + y1) / 2.0 - total_text_h / 2.0 - ref_bb[1]

    for i, ln in enumerate(lines):
        draw_highlighted_line(draw, cx, first_y + i * line_h, ln, highlight, font, base_col, hi_col)

    out_1x = img.resize((W, H), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_1x.save(out_path)
    return out_path


def build_all_ep22_overlays(tl: dict) -> dict:
    """Build all Episode 22 plaques, GP diagram callouts, elastic Sol Invictus pop-in, finale header, and 22 captions."""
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

    for dc in tl["overlays"].get("diagram_callouts", []):
        did = dc["id"]
        card, (cx, cy), full_1x = render_diagram_callout(
            label=dc["label"],
            pill_center_xy=tuple(dc["pill_center_xy"]),
            target_xy=tuple(dc["target_xy"]),
            accent=dc.get("accent", "gold"),
        )
        cards_info[did] = (card, (cx, cy))
        full_1x.save(STUDIO_DIR / dc["resting_overlay_png"])

    for ip in tl["overlays"].get("icon_popins", []):
        iid = ip["id"]
        card = render_icon_popin_card(
            icon_path=STUDIO_DIR / ip["icon_src"],
            target_w=int(ip["width_px"]),
            badge_title=ip["badge_title"],
            badge_sub=ip["badge_sub"],
            compact_pill=bool(ip.get("compact_pill", False)),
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
    tl = json.loads((EP22_DIR / "timeline.json").read_text())
    cards = build_all_ep22_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
