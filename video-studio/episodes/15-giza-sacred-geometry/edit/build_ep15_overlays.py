#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 15
(The Great Pyramid of Giza: Earth's Hidden Dimensions):
  - Beat 01a Frame-1 Hook Plaque (`GIZA × 43,200 = EARTH` / `GREAT PYRAMID · 29.98° N`) in y = 115..249
  - 12 continuous script-synced dark-twilight archival plaques strictly in y = 115..249 (ZERO blank header gaps!)
    including Beat 03 `2.3 MILLION BLOCKS` & Beat 07a `MATHEMATICAL SCALE MODEL`
  - 3 crisp in-scene architectural diagram callout pills with hairline pointer leader lines on Beat 04a/04b
    (`51.84° SEKED SLOPE`, `2πH = PERIMETER`, `φ = 1.618 APOTHEM`)
  - 2 elastic RGBA pop-in showcase cards (`popin_earth_scale_pyramid.png` & compact `popin_limestone_blocks.png`)
  - Beat 08 Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `GIZA · 29.98° N`)
    + delicate gold hairline neatline (zero collision with star map rim or stars!)
  - 22 canonical speech-synced editorial captions locked strictly inside y = 1480..1610
    (2 lines max, crisp dark translucent pill, zero DejaVu Sans!)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP15_DIR = STUDIO_DIR / "episodes" / "15-giza-sacred-geometry"
OVERLAYS_DIR = EP15_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920

# Palette — Gilded Obsidian Twilight + Brushed Egyptian Gold + Archival Ivory + Blueprint Cyan
TWILIGHT_BG = (11, 17, 30, 248)
TWILIGHT_PILL = (11, 17, 29, 232)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 175)
GOLD_TEXT = (255, 214, 114, 255)
CYAN_ACCENT = (138, 216, 228, 245)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (224, 214, 194, 242)


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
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
    """2x-supersampled Frame-1 viral hook plaque (`CW=820, CH=134` -> strictly y=115..249 at cy=182)."""
    S = 2
    CW, CH = 820, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(40 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), line1, f1, GOLD_TEXT, tracking=2.0 * S, stroke_width=int(1.2 * S)
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(54 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(54 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(23 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, IVORY_TEXT, tracking=2.6 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False) -> Image.Image:
    """2x-supersampled dark-twilight gold-bezel museum data badge (`CH=134`, strictly y=115..249 at cy=182)."""
    S = 2
    if compact:
        CW = 476
    elif len(title) >= 22:
        CW = 810
    elif len(title) >= 16:
        CW = 720
    else:
        CW = 610
    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    if compact:
        t_sz = 29 if len(title) > 15 else 31
        tr = 1.1
    elif len(title) >= 22:
        t_sz = 34
        tr = 1.5
    else:
        t_sz = 36 if len(title) > 16 else 39
        tr = 1.8

    f1 = load_serif(int(t_sz * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), title, f1, GOLD_TEXT, tracking=tr * S, stroke_width=int(1.0 * S)
    )

    div_y = y0 + int(68 * S)
    rule_span = int((CW * 0.34) * S)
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
        (cx - ew / 2.0, y0 + int(91 * S) - eh / 2.0 - eb[1]),
        era,
        font=f2,
        fill=SUB_IVORY,
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_diagram_callout(label: str, pill_center_xy: tuple, target_xy: tuple, accent: str = "gold"):
    """
    Render a crisp in-scene architectural diagram callout pill with hairline angled leader line
    and glowing anchor dot pointing directly onto the Blender Grease Pencil pyramid diagram.
    Returns (cropped_rgba_card, (card_cx, card_cy)) so pop-in animation lands on exact target pixels!
    """
    S = 2
    full = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(full)

    px, py = pill_center_xy[0] * S, pill_center_xy[1] * S
    tx, ty = target_xy[0] * S, target_xy[1] * S

    f = load_serif(int(24.5 * S), italic=False)
    # Measure tracked text width
    tracking = 1.4 * S
    widths = []
    for ch in label:
        if ch == " ":
            widths.append(d.textlength(" ", font=f) * 1.05)
        else:
            bb = d.textbbox((0, 0), ch, font=f, stroke_width=int(0.8 * S))
            widths.append(bb[2] - bb[0])
    tw = sum(widths) + tracking * max(0, len(label) - 1)

    pw = int(tw + 44 * S)
    ph = int(52 * S)
    x0, y0 = int(px - pw / 2.0), int(py - ph / 2.0)
    x1, y1 = int(px + pw / 2.0), int(py + ph / 2.0)

    col_accent = CYAN_ACCENT if accent == "cyan" else GOLD_OUTER
    col_text = (196, 240, 248, 255) if accent == "cyan" else GOLD_TEXT

    # Compute clean exit point on pill edge nearest target
    start_x = x1 - int(16 * S) if tx > px else x0 + int(16 * S)
    start_y = y1 if ty > py else y0
    elbow_x = start_x + (int(28 * S) if tx > px else -int(28 * S))
    elbow_y = start_y + (int(24 * S) if ty > py else -int(24 * S))

    # Leader line shadow + crisp hairline
    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=(6, 10, 18, 160), width=int(4.5 * S))
    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=col_accent, width=int(2.2 * S))

    # Glowing target anchor dot + outer target ring
    r_ring = int(9.5 * S)
    r_dot = int(4.5 * S)
    d.ellipse([tx - r_ring, ty - r_ring, tx + r_ring, ty + r_ring], outline=col_accent, width=int(1.8 * S))
    d.ellipse([tx - r_dot, ty - r_dot, tx + r_dot, ty + r_dot], fill=(255, 252, 242, 255))

    # Pill shadow
    shad = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=int(14 * S),
        fill=(4, 8, 16, 145),
    )
    shad = shad.filter(ImageFilter.GaussianBlur(radius=5 * S))
    full.alpha_composite(shad)

    # Pill body
    d = ImageDraw.Draw(full)
    d.rounded_rectangle([x0, y0, x1, y1], radius=int(14 * S), fill=(11, 17, 30, 236), outline=col_accent, width=int(2.2 * S))
    draw_centered_tracked_text(d, px, py, label, f, col_text, tracking=tracking, stroke_width=int(0.8 * S))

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
    pill_h = int(56 * S) if compact_pill else int(96 * S)
    gap_y = int(10 * S) if compact_pill else int(14 * S)
    pad_bot = int(16 * S)

    min_w = int(500 * S) if compact_pill else int(680 * S)
    cw = max(iw + pad_x * 2, min_w)
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (14, 18, 28, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.42)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(10 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(11 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    pill_w = int(460 * S) if compact_pill else int(620 * S)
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
        fill=(6, 10, 18, 128),
    )
    pshad = pshad.filter(ImageFilter.GaussianBlur(radius=7 * S))
    canvas.alpha_composite(pshad)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=TWILIGHT_BG)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, outline=GOLD_OUTER, width=int(2.2 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=GOLD_INNER,
        width=int(1.0 * S),
    )

    if compact_pill:
        f_t = load_serif(int(24 * S), italic=False)
        draw_centered_tracked_text(
            pd, cx, py0 + pill_h / 2.0, badge_title, f_t, GOLD_TEXT, tracking=1.3 * S, stroke_width=int(0.9 * S)
        )
    else:
        f_t = load_serif(int(31 * S), italic=False)
        draw_centered_tracked_text(
            pd, cx, py0 + int(31 * S), badge_title, f_t, GOLD_TEXT, tracking=1.6 * S, stroke_width=int(1.0 * S)
        )
        f_s = load_serif(int(21.5 * S), italic=True)
        sw = pd.textlength(badge_sub, font=f_s)
        sb = pd.textbbox((0, 0), badge_sub, font=f_s)
        sh = sb[3] - sb[1]
        pd.text((cx - sw / 2.0, py0 + int(68 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """Opaque dark-twilight top header plaque strictly inside y = 115..249 + brushed-gold hairline neatline."""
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
        cd, cx, y0 + int(39 * S), line1, f1, IVORY_TEXT, tracking=2.4 * S, stroke_width=int(0.8 * S)
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(64 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(64 * S), div_y)], fill=(218, 178, 88, 180), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(26 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, GOLD_TEXT, tracking=3.2 * S, stroke_width=int(0.8 * S)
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
    """Lower-third crisp dark translucent caption pill strictly inside y = 1480..1610."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    max_chars = max(len(ln) for ln in lines)
    font_size = 38 if max_chars > 30 else 41
    font = load_sans(font_size, bold=True)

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


def build_all_ep15_overlays(tl: dict) -> dict:
    """Build all Episode 15 plaques, diagram callouts, elastic pop-in showcase cards, finale header, and 22 captions."""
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
    tl = json.loads((EP15_DIR / "timeline.json").read_text())
    cards = build_all_ep15_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
