#!/usr/bin/env python3
"""
Build all tactile archival ROSE_AMETHYST overlays for Episode 36
("How Two Royal Women Claimed Half the Northern Sky: Cassiopeia & Andromeda"),
locked to Pathfindr Celestial Story Studio's Batch 6 museum typography & safe zones:
  - Font: Variable EB Garamond (weights 400..800, Regular + Italic) — ZERO DejaVu Sans, ZERO tofu boxes!
  - Theme: Female-Facing ROSE_AMETHYST (deep plum-amethyst velvet plaques, champagne rose-gold & blush-pearl bezels)
  - Top Plaques: Opaque solid-underneath 2x-supersampled plaques strictly in y = 116..248 (`cy=182`, `CH=132`).
  - Beat 05 Elastic Gilded Royal Crown & Andromeda Spiral Galaxy Pop-In (`popin_cassiopeia_crown_galaxy.png`)
    + `2.5 MILLION LIGHT-YEARS` Andromeda Galaxy (M31) archival badge.
  - Beat 06 Finale Opaque Plum-Amethyst Top Header Plaque (`PATHFINDR · MAP OF THE HEAVENS` +
    `Northern Sky Maps & Gold-Foil Tarot · pathfindr.world`) + delicate rose-gold double neatline frame.
  - 24 Word-Exact 2x-Supersampled Captions strictly inside y = 1482..1608 (`y_center=1545`, 2 lines max).
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP36_DIR = STUDIO_DIR / "episodes" / "36-cassiopeia-andromeda-women-sky-journey"
OVERLAYS_DIR = EP36_DIR / "edit" / "overlays"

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
        fill=(14, 4, 12, 150),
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


def render_archival_badge(title: str, subtitle: str, accent: str = "blush_pearl") -> Image.Image:
    """2x-supersampled opaque plum-amethyst museum badge for celestial distance/highlight callouts."""
    S = 2
    CW = 660 if len(title) > 18 else 480
    CH = 108
    cw, ch = CW * S, CH * S
    x0, y0 = int(12 * S), int(8 * S)
    x1, y1 = cw - int(12 * S), ch - int(8 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(3 * S), y0 + int(5 * S), x1 + int(3 * S), y1 + int(5 * S)],
        radius=rad,
        fill=(14, 4, 12, 160),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5 * S))
    canvas.alpha_composite(shadow)

    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    if accent == "blush_pearl":
        bg = (36, 16, 32, 248)
        bd = (236, 186, 202, 250)
        c1 = (254, 242, 244, 255)
        c2 = (250, 214, 224, 252)
    else:
        bg = (34, 15, 30, 248)
        bd = (226, 182, 118, 250)
        c1 = (254, 232, 162, 255)
        c2 = (250, 236, 238, 248)

    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg, outline=bd, width=int(2.3 * S))
    cd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(255, 236, 230, 76),
        width=int(1.0 * S),
    )

    f1 = load_serif(int(27 * S), weight=750, italic=False)
    draw_tracked_text(cd, cx, y0 + int(33 * S), title, f1, c1, tracking=1.5 * S)

    f2 = load_serif(int(21 * S), weight=550, italic=True)
    w2 = cd.textlength(subtitle, font=f2)
    bb2 = cd.textbbox((0, 0), subtitle, font=f2)
    h2 = bb2[3] - bb2[1]
    cd.text((cx - w2 / 2.0, y0 + int(68 * S) - h2 / 2.0 - bb2[1]), subtitle, font=f2, fill=c2)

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
    2x-supersampled transparent RGBA medallion pop-in card (Gilded Crown & Andromeda Spiral Galaxy)
    with clean alpha-fringe trim, luminous rose-champagne halo, and crisp opaque EB Garamond nameplate.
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
        halo = Image.new("RGBA", scaled.size, (252, 214, 158, 0))
        halo.putalpha(alpha.point(lambda p: int(p * 0.44)))
        hl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        hl.alpha_composite(halo, (ix, iy))
        hl = hl.filter(ImageFilter.GaussianBlur(radius=14 * S))
        canvas.alpha_composite(hl)
    else:
        shad = Image.new("RGBA", scaled.size, (42, 22, 34, 0))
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
        fill=(14, 4, 12, 150),
    )
    p_shad = p_shad.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(p_shad)

    pl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pl)
    pd.rounded_rectangle([px0, py0, px1, py1], radius=rad, fill=(34, 15, 30, 248), outline=(226, 182, 118, 252), width=int(2.4 * S))
    pd.rounded_rectangle(
        [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(252, 234, 226, 86),
        width=int(1.0 * S),
    )

    sz1 = 24 if len(pill_title) > 25 else 26
    f1 = load_serif(int(sz1 * S), weight=750, italic=False)
    draw_tracked_text(pd, cx, py0 + int(30 * S), pill_title, f1, (254, 232, 162, 255), tracking=1.4 * S)

    f2 = load_serif(int(20 * S), weight=550, italic=True)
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
    2x-supersampled high-contrast EB Garamond editorial caption pill locked STRICTLY inside y = 1482..1608!
    2 lines max (`box_h <= 120px` -> `y = 1485..1605`). ZERO DejaVu Sans!
    """
    S = 2
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_serif(44 * S, weight=700, italic=False)

    line_h = 46 * S
    pad_x, pad_y = 34 * S, 16 * S
    widths = [draw.textlength(ln, font=font) for ln in lines]
    if max(widths) > (W - 160) * S:
        font = load_serif(40 * S, weight=700, italic=False)
        widths = [draw.textlength(ln, font=font) for ln in lines]

    box_w = min((W - 88) * S, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 4 * S

    cx = (W * S) / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1482.0 * S, min(1608.0 * S - box_h, y_center * S - box_h / 2.0))
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    if theme in ("light", "rose_light"):
        shadow_col = (48, 22, 34, 62)
        bg_col = (253, 245, 242, 248)
        border_col = (192, 138, 102, 236)
        base_col = (46, 22, 34, 255)
        hi_col = (168, 44, 74, 255)
    else:
        shadow_col = (12, 4, 10, 168)
        bg_col = (32, 14, 28, 244)
        border_col = (228, 184, 122, 224)
        base_col = (252, 242, 238, 255)
        hi_col = (255, 218, 124, 255)

    draw.rounded_rectangle([x0, y0 + 5 * S, x1, y1 + 5 * S], radius=22 * S, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22 * S, fill=bg_col, outline=border_col, width=int(2.2 * S))

    bb_ref = draw.textbbox((0, 0), "Ag", font=font)
    ref_h = bb_ref[3] - bb_ref[1]
    total_text_h = (len(lines) - 1) * line_h + ref_h
    y_cursor = (y0 + y1) / 2.0 - total_text_h / 2.0 - bb_ref[1]
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.resize((W, H), Image.Resampling.LANCZOS).save(out_path)
    return out_path


def render_finale_header_plaque(out_path: Path, line1: str, line2: str) -> Path:
    """
    Beat 06 Finale Opaque Plum-Amethyst Top Header Plaque strictly in `y = 116..248` (`cy=182`, `CH=132`)
    + whisper-thin champagne rose-gold double neatline frame!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    draw.rectangle([38, 46, W - 38, H - 46], outline=(228, 188, 126, 154), width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=(228, 188, 126, 86), width=1)

    plaque = render_top_plaque(line1, line2, accent="rose_gold")
    img.alpha_composite(plaque, (W // 2 - plaque.width // 2, 182 - plaque.height // 2))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep36_overlays(tl: dict) -> dict:
    """
    Build all Episode 36 ROSE_AMETHYST animated overlays (5 seamless top plaques, Andromeda M31 badge,
    Gilded Royal Crown & Spiral Galaxy pop-in, finale header plaque, and 24 2x-supersampled captions).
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

    for bg in tl["overlays"].get("badges", []):
        bid = bg["id"]
        card = render_archival_badge(bg["title"], bg["subtitle"], accent=bg.get("accent", "blush_pearl"))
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
    tl = json.loads((EP36_DIR / "edit" / "timeline.json").read_text())
    cards = build_all_ep36_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} 2x captions, and finale header plaque.")
