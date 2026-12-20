#!/usr/bin/env python3
"""
Build all museum-grade archival overlays for Episode 21
("The Seven Sisters: The 100,000-Year-Old Sky Story" · Week Three Grand Finale):
  - Beat 01a Frame-1 Hook Plaque (`7 SISTERS · ONLY 6 STARS?` / `THE 100,000-YEAR-OLD SKY STORY`) in y = 115..249
  - 10 script-synced dark-twilight archival & cultural crest plaques strictly in y = 115..249:
    (`ONLY 6 VISIBLE STARS`, `GREECE · PLEIADES`, `AUSTRALIA · SEVEN SISTERS`,
     `JAPAN · SUBARU`, `HAWAIʻI · MAKALIʻI`, `EGYPT · HATHOR`,
     `WHY DID EVERY CULTURE SAY 7?`, `−100,000 YEARS · REWIND`,
     `−100,000 YRS · PLEIONE → ATLAS`, `6 STARS TODAY → 7 STARS THEN`)
  - 1 elastic RGBA pop-in showcase card (`popin_pleiades_six_vs_seven.png`) with integrated
    dark-twilight gold-bezel badge (`6 VISIBLE · 7 IN EVERY MYTH`)
  - Beat 06 Opaque Dark-Twilight Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` + `TAURUS · PLEIADES`)
    + delicate gold hairline neatline (zero collision with Taurus star map!)
  - 24 canonical speech-synced editorial captions locked strictly inside y = 1480..1610
    (2 lines max, crisp dark translucent pill, Avenir Next Bold upright, verified Hawaiʻi & Makaliʻi ʻokina, zero DejaVu Sans!)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP21_DIR = STUDIO_DIR / "episodes" / "21-pleiades-seven-sisters"
OVERLAYS_DIR = EP21_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "heavens" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920

# Palette — Celestial Sapphire Twilight + Starlight Brushed Gold + Archival Ivory
TWILIGHT_BG = (11, 17, 30, 248)
TWILIGHT_PILL = (11, 17, 29, 234)
GOLD_OUTER = (218, 178, 88, 252)
GOLD_INNER = (242, 212, 134, 175)
GOLD_TEXT = (255, 214, 114, 255)
IVORY_TEXT = (250, 244, 232, 255)
SUB_IVORY = (224, 214, 194, 242)


def load_sans(size: int, bold: bool = True):
    try:
        # index=0 is Avenir Next Bold (upright); index=2 is Demi Bold (upright)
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


def draw_plaque_shell(cw: int, ch: int, S: int, rad_px: int = 20):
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
        fill=(4, 7, 14, 118),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(shadow)

    # Opaque dark-twilight body + double champagne-gold bezel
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

    # 4 corner brass studs
    sr = int(2.4 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=GOLD_OUTER)

    return canvas, card, cd, (x0, y0, x1, y1)


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled Frame-1 viral hook plaque (`CW=840, CH=134` -> strictly y=115..249 at cy=182):
    `7 SISTERS · ONLY 6 STARS?` in radiant brushed gold over `THE 100,000-YEAR-OLD SKY STORY`.
    """
    S = 2
    CW, CH = 840, 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    f1 = load_serif(int(39 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(39 * S), line1, f1, GOLD_TEXT, tracking=2.0 * S, stroke_width=int(1.2 * S)
    )

    div_y = y0 + int(68 * S)
    cd.line([(x0 + int(54 * S), div_y), (cx - int(12 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    cd.line([(cx + int(12 * S), div_y), (x1 - int(54 * S), div_y)], fill=(218, 178, 88, 175), width=int(1.2 * S))
    dr = int(4.2 * S)
    cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=GOLD_OUTER)

    f2 = load_serif(int(22.5 * S), italic=False)
    draw_centered_tracked_text(
        cd, cx, y0 + int(91 * S), line2, f2, IVORY_TEXT, tracking=2.4 * S, stroke_width=0
    )

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, compact: bool = False) -> Image.Image:
    """
    2x-supersampled dark-twilight gold-bezel museum data & cultural crest badge
    (`CH=134`, strictly y=115..249 at cy=182). Auto-fits longer headlines cleanly.
    """
    S = 2
    if compact:
        CW = 476
    elif len(title) >= 24:
        CW = 860
    elif len(title) >= 18:
        CW = 780
    else:
        CW = 650
    CH = 134
    cw, ch = CW * S, CH * S
    cx = cw // 2

    canvas, card, cd, (x0, y0, x1, y1) = draw_plaque_shell(cw, ch, S, rad_px=18)

    if compact:
        t_sz = 29 if len(title) > 15 else 31
        tr = 1.1
    elif len(title) >= 26:
        t_sz = 31
        tr = 1.3
    elif len(title) >= 20:
        t_sz = 34
        tr = 1.5
    else:
        t_sz = 38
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

    s_sz = 22.5 if compact else 24.5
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


def render_icon_popin_card(icon_path: Path, target_w: int, badge_title: str, badge_sub: str) -> Image.Image:
    """
    2x-supersampled elastic RGBA cutout showcase card (`popin_pleiades_six_vs_seven.png`)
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
    pad_top = int(26 * S)
    pill_h = int(96 * S)
    gap_y = int(16 * S)
    pad_bot = int(20 * S)

    cw = max(iw + pad_x * 2, int(740 * S))
    ch = pad_top + ih + gap_y + pill_h + pad_bot
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # Drop shadow behind cut-paper medallion
    alpha = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (10, 14, 24, 0))
    shad.putalpha(alpha.point(lambda p: int(p * 0.44)))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ix0 = cx - iw // 2
    sl.alpha_composite(shad, (ix0 + int(6 * S), pad_top + int(12 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(12 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (ix0, pad_top))

    # Integrated museum badge pill underneath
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
        fill=(6, 10, 18, 128),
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
        pd, cx, py0 + int(31 * S), badge_title, f_t, GOLD_TEXT, tracking=1.5 * S, stroke_width=int(1.0 * S)
    )
    f_s = load_serif(int(21.5 * S), italic=True)
    sw = pd.textlength(badge_sub, font=f_s)
    sb = pd.textbbox((0, 0), badge_sub, font=f_s)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, py0 + int(68 * S) - sh / 2.0 - sb[1]), badge_sub, font=f_s, fill=SUB_IVORY)

    canvas.alpha_composite(pill)
    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Opaque dark-twilight top header plaque (`PATHFINDR · MAP OF THE HEAVENS` + `TAURUS · PLEIADES`)
    strictly inside y = 115..249 + delicate brushed-gold hairline neatline over Beat 06 payoff.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Delicate archival gold hairline neatline framing 9:16 canvas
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
    """
    Lower-third crisp dark translucent caption pill strictly inside y = 1480..1610
    (2 lines max, zero collision with bottom UI, Avenir Next Bold upright, zero DejaVu Sans).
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


def build_all_ep21_overlays(tl: dict) -> dict:
    """Build all Episode 21 plaques, elastic pop-in showcase card, finale header, and 24 captions."""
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
    tl = json.loads((EP21_DIR / "timeline.json").read_text())
    cards = build_all_ep21_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale header plaque.")
