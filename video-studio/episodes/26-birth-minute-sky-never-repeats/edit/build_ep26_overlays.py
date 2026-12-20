#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 26
("Why the Exact Sky the Minute You Were Born Will Never Repeat" · Batch 4 Grand Finale):
  - Unified Typography: 100% EB Garamond (variable weight 400..800 + EB Garamond Italic) across
    EVERY plaque, hairline diagram callout, pop-in card, finale header, and lower-third caption
    (ZERO DejaVu Sans, ZERO tofu boxes!).
  - Continuous Opaque Dark-Twilight Gold-Bezeled Top Plaques strictly in y = 115..249 (`cy=182`, `CH=134`)
    with ZERO blank top-plaque gaps across the entire 50.67s episode!
  - 3 Crisp In-Scene PIL Hairline Callouts on Blender 5.3 GP Nested 3-Ring Cosmic Clock (1.0x uncropped):
      * `24-HOUR HORIZON SPIN` (cyan accent -> inner glowing cyan ring)
      * `MOON (13°/DAY) · 5 PLANETS` (gold accent -> middle planetary brass ring)
      * `25,772-YR PRECESSION CYCLE` (gold accent -> outer golden brass ring)
  - Elastic RGBA Pop-In Showcase Card (`popin_three_cosmic_clocks.png` -> `THREE INTERLOCKING COSMIC CLOCKS`).
  - Finale Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` / `YOUR EXACT SKY · ONCE IN HISTORY`)
    + delicate brushed-gold hairline double neatline frame over the real-time 3-Colorway `/heavens/` morph!
  - 22 Word-Exact Speech-Synced Captions in 2x-supersampled EB Garamond SemiBold strictly inside y = 1480..1610.
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP26_DIR = STUDIO_DIR / "episodes" / "26-birth-minute-sky-never-repeats"
OVERLAYS_DIR = EP26_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"

W, H = 1080, 1920

# Palette — Gilded Obsidian Celestial Twilight + Brushed Gold + Archival Ivory + Luminous Horizon Cyan
TWILIGHT_BG = (10, 17, 30, 248)
TWILIGHT_PILL = (10, 17, 30, 236)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 172)
GOLD_TEXT = (255, 216, 118, 255)
CYAN_OUTER = (132, 216, 238, 248)
CYAN_TEXT = (196, 240, 252, 255)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (228, 218, 200, 246)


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
):
    """Draw horizontally and vertically optically-centered tracked text."""
    widths = []
    for ch in text:
        if ch == " ":
            widths.append(draw.textlength(" ", font=font) * 1.04)
        else:
            widths.append(draw.textlength(ch, font=font))
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    ref_bb = draw.textbbox((0, 0), "H0", font=font)
    ref_h = ref_bb[3] - ref_bb[1]
    y_top = cy - ref_h / 2.0 - ref_bb[1]
    x = cx - total_w / 2.0
    for ch, w in zip(text, widths):
        if ch != " ":
            draw.text((x, y_top), ch, font=font, fill=fill)
        x += w + tracking
    return total_w


def draw_plaque_shell(cw: int, ch: int, S: int, accent: str = "gold", rad_px: int = 18):
    """Create 2x-supersampled opaque dark-twilight double-bezel museum plaque."""
    pad_x = int(10 * S)
    pad_y = int(8 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(rad_px * S)

    outer_bd = CYAN_OUTER if accent == "cyan" else GOLD_OUTER
    inner_bd = (176, 232, 246, 130) if accent == "cyan" else GOLD_INNER

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(3, 6, 14, 136),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=TWILIGHT_BG)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=outer_bd, width=int(2.5 * S))
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=max(4, rad - int(4 * S)),
        outline=inner_bd,
        width=int(1.1 * S),
    )

    # 4 engraved brass/cyan corner studs
    sr = int(2.4 * S)
    for sx in (x0 + int(16 * S), x1 - int(16 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=outer_bd)

    return canvas, card, cd, (x0, y0, x1, y1), outer_bd


def render_top_plaque(line1: str, line2: str, accent: str = "gold") -> Image.Image:
    """
    2x-supersampled opaque dark-twilight top header plaque (`820x134` px RGBA).
    Centered at `(540, 182)` -> spans `y = 115..249` strictly inside `y = 115..249`!
    """
    S = 2
    CW = 840 if len(line1) >= 22 else 780
    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1), outer_bd = draw_plaque_shell(cw, ch, S, accent=accent, rad_px=18)

    line1_col = IVORY_TEXT if accent == "cyan" else GOLD_TEXT
    line2_col = CYAN_TEXT if accent == "cyan" else SUB_IVORY
    rule_col = (132, 216, 238, 175) if accent == "cyan" else (218, 178, 88, 182)

    sz1 = 31 if len(line1) >= 24 else 35
    tr1 = 1.5 if len(line1) >= 24 else 1.9
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_centered_tracked_text(cd, cx, y0 + int(39 * S), line1, f1, line1_col, tracking=tr1 * S)

    div_y = y0 + int(68 * S)
    rule_span = int((CW * 0.34) * S)
    cd.line([(cx - rule_span, div_y), (cx - int(11 * S), div_y)], fill=rule_col, width=int(1.2 * S))
    cd.line([(cx + int(11 * S), div_y), (cx + rule_span, div_y)], fill=rule_col, width=int(1.2 * S))
    dr = int(3.9 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=outer_bd)

    f2 = load_serif(int(24.5 * S), weight=550, italic=True)
    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(92 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=line2_col)

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_diagram_callout(label: str, pill_center_xy: tuple, target_xy: tuple, accent: str = "gold"):
    """
    Render a crisp in-scene astronomical diagram callout pill in EB Garamond with hairline angled
    leader line and glowing target ring pointing directly onto the Blender 5.3 GP cosmic clock ring.
    Returns (cropped_rgba_card, (card_cx, card_cy), full_1x).
    """
    S = 2
    full = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(full)

    px, py = pill_center_xy[0] * S, pill_center_xy[1] * S
    tx, ty = target_xy[0] * S, target_xy[1] * S

    f_sz = 23.0 if len(label) >= 24 else 25.0
    f = load_serif(int(f_sz * S), weight=750, italic=False)
    tracking = (1.25 if len(label) >= 24 else 1.45) * S
    widths = [d.textlength(" ", font=f) * 1.02 if ch == " " else d.textlength(ch, font=f) for ch in label]
    tw = sum(widths) + tracking * max(0, len(label) - 1)

    pw = int(tw + 48 * S)
    ph = int(54 * S)
    x0 = max(int(28 * S), min(W * S - int(28 * S) - pw, int(px - pw / 2.0)))
    x1 = x0 + pw
    px_eff = (x0 + x1) / 2.0
    y0, y1 = int(py - ph / 2.0), int(py + ph / 2.0)

    col_accent = CYAN_OUTER if accent == "cyan" else GOLD_OUTER
    col_text = CYAN_TEXT if accent == "cyan" else GOLD_TEXT

    # Clean angled architectural leader line: vertical drop from pill edge to crisp elbow, then diagonal straight to ring target
    if abs(tx - px_eff) < int(50 * S):
        start_x = px_eff - int(48 * S) if tx <= px_eff else px_eff + int(48 * S)
    else:
        start_x = max(x0 + int(38 * S), min(x1 - int(38 * S), px_eff + (int(84 * S) if tx > px_eff else -int(84 * S))))
    start_y = y1 if ty > py else y0
    elbow_x = start_x
    elbow_y = start_y + (int(44 * S) if ty > py else -int(44 * S))

    # Subtle dark halo behind hairline so it stays razor-crisp over bright starfield & rings
    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=(5, 9, 18, 195), width=int(5.2 * S))
    d.line([(start_x, start_y), (elbow_x, elbow_y), (tx, ty)], fill=col_accent, width=int(2.2 * S))

    # Luminous concentric target ring + pinpoint star core
    r_outer = int(12.0 * S)
    r_dot = int(5.0 * S)
    glow = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([tx - int(18 * S), ty - int(18 * S), tx + int(18 * S), ty + int(18 * S)], fill=(*col_accent[:3], 95))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    full.alpha_composite(glow)

    d = ImageDraw.Draw(full)
    d.ellipse([tx - r_outer, ty - r_outer, tx + r_outer, ty + r_outer], outline=col_accent, width=int(2.2 * S))
    d.ellipse([tx - r_dot, ty - r_dot, tx + r_dot, ty + r_dot], fill=(255, 253, 245, 255))

    # Pill drop shadow
    shad = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=int(14 * S),
        fill=(3, 7, 15, 165),
    )
    shad = shad.filter(ImageFilter.GaussianBlur(radius=5 * S))
    full.alpha_composite(shad)

    d = ImageDraw.Draw(full)
    d.rounded_rectangle([x0, y0, x1, y1], radius=int(14 * S), fill=(10, 17, 30, 244), outline=col_accent, width=int(2.2 * S))
    d.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=int(11 * S),
        outline=(255, 244, 214, 72),
        width=int(1.0 * S),
    )
    draw_centered_tracked_text(d, px_eff, py, label, f, col_text, tracking=tracking)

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
) -> Image.Image:
    """
    2x-supersampled elastic RGBA watercolor astrolabe showcase card with clean alpha trim,
    soft twilight shadow + golden aura, and opaque EB Garamond nameplate underneath.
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

    pad_x = int(60 * S)
    pad_top = int(20 * S)
    pill_h = int(104 * S)
    gap_y = int(16 * S)
    pad_bot = int(18 * S)

    pill_w = int(780 * S)
    cw = max(iw + pad_x * 2, pill_w + int(48 * S))
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (10, 15, 28, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.52)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(8 * S), pad_top + int(12 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(13 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    px0 = cx - pill_w // 2
    py0 = pad_top + ih + gap_y
    px1 = cx + pill_w // 2
    py1 = py0 + pill_h
    rad = int(18 * S)

    pshad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    psd = ImageDraw.Draw(pshad)
    psd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(6 * S), px1 + int(4 * S), py1 + int(6 * S)],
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

    f_t = load_serif(int(27 * S), weight=750, italic=False)
    draw_centered_tracked_text(pd, cx, py0 + int(34 * S), badge_title, f_t, GOLD_TEXT, tracking=1.35 * S)

    f_s = load_serif(int(22.5 * S), weight=550, italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(73 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Grand Finale Opaque Dark-Twilight Top Header Plaque strictly inside y = 115..249
    (`PATHFINDR · MAP OF THE HEAVENS` / `YOUR EXACT SKY · ONCE IN HISTORY`)
    + delicate brushed-gold hairline double neatline over the real-time 3-Colorway morph!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Museum-grade hairline double neatline frame
    draw.rectangle([38, 46, W - 38, H - 46], outline=(232, 202, 130, 146), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(232, 202, 130, 82), width=1)

    S = 2
    CW, CH = 860, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1), outer_bd = draw_plaque_shell(cw, ch, S, accent="gold", rad_px=18)

    f1 = load_serif(int(32 * S), weight=650, italic=False)
    draw_centered_tracked_text(cd, cx, y0 + int(39 * S), line1, f1, IVORY_TEXT, tracking=2.1 * S)

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(62 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 182), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(62 * S), div_y)], fill=(218, 178, 88, 182), width=int(1.2 * S))
    dr = int(4.0 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=outer_bd)

    f2 = load_serif(int(24.5 * S), weight=750, italic=False)
    draw_centered_tracked_text(cd, cx, y0 + int(92 * S), line2, f2, GOLD_TEXT, tracking=2.3 * S)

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
    High-contrast 2x-supersampled EB Garamond SemiBold caption pill strictly inside y = 1480..1610.
    Strictly 2 lines max, ZERO DejaVu Sans, ZERO tofu boxes!
    """
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    max_chars = max(len(ln) for ln in lines)
    font_size = 40 if max_chars > 28 else 44
    font = load_serif(int(font_size * S), weight=650, italic=False)

    line_h = int(49 * S)
    pad_x, pad_y = int(34 * S), int(15 * S)
    widths = [draw.textlength(ln, font=font) for ln in lines]
    if max(widths) > (W - 140) * S:
        font = load_serif(int(38 * S), weight=650, italic=False)
        widths = [draw.textlength(ln, font=font) for ln in lines]

    box_w = min((W - 80) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - int(4 * S)

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1480.0 * S, min(1610.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    shadow_col = (4, 8, 16, 156)
    bg_col = TWILIGHT_PILL
    border_col = (228, 190, 102, 182)
    base_col = IVORY_TEXT
    hi_col = GOLD_TEXT

    draw.rounded_rectangle([x0, y0 + int(5 * S), x1, y1 + int(5 * S)], radius=int(20 * S), fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=int(20 * S), fill=bg_col, outline=border_col, width=int(2 * S))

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


def build_all_ep26_overlays(tl: dict) -> dict:
    """
    Build all Episode 26 animated overlays (6 continuous top plaques, 3 GP hairline ring callouts,
    elastic Three Cosmic Clocks pop-in, grand finale header plaque, and 22 word-exact captions).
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
            target_w=int(ip["target_w_px"]),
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
    tl = json.loads((EP26_DIR / "timeline.json").read_text())
    cards = build_all_ep26_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
