#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 06 (Celestial Globes & Ancient Star Atlases),
matching Pathfindr Celestial Story Studio's sunlit watercolor & cut-paper diorama visual language 1:1:
  - Beat 03 TWO 2x-supersampled archival portrait medallions:
      * CLAUDIUS PTOLEMY · c. 150 CE (upper-right clear margin, strictly clear of route & labels)
      * ANDREAS CELLARIUS · 1660 (upper-left clear margin, strictly clear of AMSTERDAM & route)
  - 18 canonical speech-synced editorial captions (light parchment & dark Ahsoka cosmic teal)
  - Beat 06 Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS / pathfindr.world` plaque
    placed cleanly BELOW the live `ASTRONOMY / ASTROLOGY` switch pill (y=96..200) and ABOVE `NORTH HORIZON` (y=461)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP6_DIR = STUDIO_DIR / "episodes" / "06-celestial-globes-zodiac-atlases"
OVERLAYS_DIR = EP6_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920


def load_sans(size: int, bold: bool = True):
    try:
        return ImageFont.truetype(str(FONT_SANS), size, index=1 if bold else 0)
    except Exception:
        return ImageFont.truetype(str(FONT_GEORGIA_BOLD), size)


def load_serif(size: int, italic: bool = False):
    p = FONT_SERIF_ITALIC if italic else FONT_SERIF
    return ImageFont.truetype(str(p), size)


def clean_alpha_crop(src: Image.Image, alpha_thresh: int = 16) -> Image.Image:
    """Crop RGBA asset strictly to visible pixels (ignoring tiny near-zero alpha fringe)."""
    rgba = src.convert("RGBA")
    arr = np.array(rgba)
    mask = arr[..., 3] > alpha_thresh
    ys, xs = np.where(mask)
    if len(xs) == 0 or len(ys) == 0:
        return rgba
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    arr[..., 3] = np.where(arr[..., 3] <= 6, 0, arr[..., 3])
    return Image.fromarray(arr[y0:y1, x0:x1], mode="RGBA")


def draw_small_caps_text(
    draw: ImageDraw.ImageDraw,
    center_x: float,
    center_y: float,
    label: str,
    font_path: Path,
    cap_size: int,
    sc_size: int,
    color: tuple,
    tracking: float = 1.4,
    bold_stroke: int = 1,
    era: str = None,
    era_size: int = None,
    era_color: tuple = None,
    dot_color: tuple = None,
):
    """Render museum-grade small-caps (with optional '· era' suffix) centered on (center_x, center_y)."""
    f_cap = ImageFont.truetype(str(font_path), cap_size)
    f_sc = ImageFont.truetype(str(font_path), sc_size)
    f_era = ImageFont.truetype(str(font_path), era_size or sc_size)

    bb_cap = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    bb_sc = draw.textbbox((0, 0), "H", font=f_sc, stroke_width=bold_stroke)
    bb_era = draw.textbbox((0, 0), "0", font=f_era, stroke_width=0)
    sc_nudge = bb_cap[3] - bb_sc[3]
    era_nudge = bb_cap[3] - bb_era[3]
    dot_bb = draw.textbbox((0, 0), "·", font=f_era)
    dot_nudge = int(round((bb_cap[1] + bb_cap[3]) / 2.0 - (dot_bb[1] + dot_bb[3]) / 2.0))

    tokens = []
    words = label.split(" ")
    for w_idx, word in enumerate(words):
        if w_idx > 0:
            tokens.append((" ", f_sc, color, 0, sc_nudge))
        for c_idx, ch in enumerate(word):
            if c_idx == 0:
                tokens.append((ch.upper(), f_cap, color, bold_stroke, 0))
            else:
                tokens.append((ch.upper(), f_sc, color, bold_stroke, sc_nudge))

    if era:
        tokens.append(("  ·  ", f_era, dot_color or color, 1, dot_nudge))
        for ch in era:
            if ch.isalpha() and ch.isupper():
                tokens.append((ch, f_sc, era_color or color, 0, sc_nudge))
            else:
                tokens.append((ch, f_era, era_color or color, 0, era_nudge))

    widths = []
    for text, fnt, _, st, _ in tokens:
        if text == " ":
            widths.append(draw.textlength(" ", font=fnt) * 1.05)
        else:
            bb = draw.textbbox((0, 0), text, font=fnt, stroke_width=st)
            widths.append(bb[2] - bb[0])

    total_w = sum(widths) + tracking * max(0, len(tokens) - 1)
    x = center_x - total_w / 2.0

    ref_h = bb_cap[3] - bb_cap[1]
    y_top = center_y - ref_h / 2.0 - bb_cap[1]

    for (text, fnt, col, st, y_nudge), w in zip(tokens, widths):
        if text != " ":
            draw.text((x, y_top + y_nudge), text, font=fnt, fill=col, stroke_width=st, stroke_fill=col)
        x += w + tracking


def render_portrait_medallion_card(
    portrait_path: Path,
    name: str,
    era: str,
    bg_tint_outer: tuple,
    portrait_scale: float = 1.08,
    portrait_y_offset: float = -4.0,
    portrait_x_offset: float = 0.0,
) -> Image.Image:
    """
    2x-supersampled tactile cut-paper archival portrait medallion matching Pathfindr studio DNA 1:1.
    Compact 432x396 px RGBA canvas (visible footprint ~392x336 px) so Claudius Ptolemy (upper-right)
    and Andreas Cellarius (upper-left) both sit in wide clear margins with 100px+ clearance from
    AMSTERDAM, ALEXANDRIA, the terracotta-coral route line, and each other!
    """
    S = 2
    CW, CH = 432, 396
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(146 * S)
    r_paper = int(116 * S)
    r_brass_outer = int(108 * S)
    r_brass_inner = int(102 * S)
    r_aperture = int(100 * S)

    pill_w = int(390 * S)
    pill_h = int(50 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(282 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(15 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(6 * S), int(10 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(46, 36, 33, 62),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(4 * S), pill_y0 + int(8 * S), pill_x1 + int(4 * S), pill_y1 + int(8 * S)],
        radius=pill_rad,
        fill=(46, 36, 33, 54),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment paper-cut medallion backing
    base_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bd = ImageDraw.Draw(base_layer)
    bd.ellipse([cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper], fill=(250, 243, 230, 255))
    bd.ellipse(
        [cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper],
        outline=(46, 36, 33, 130),
        width=int(1.8 * S),
    )
    canvas.alpha_composite(base_layer)

    # 3. Radial sunlit watercolor backdrop inside aperture
    yy, xx = np.ogrid[:ch, :cw]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    t = np.clip(dist / float(r_aperture), 0.0, 1.0)
    c_in = np.array([253.0, 248.0, 238.0])
    c_out = np.array(bg_tint_outer, dtype=np.float64)
    grad = c_in[None, None, :] * (1.0 - t[..., None] ** 1.35) + c_out[None, None, :] * (t[..., None] ** 1.35)
    vig = 1.0 - 0.075 * np.clip((t - 0.80) / 0.20, 0.0, 1.0) ** 2
    grad = np.clip(grad * vig[..., None], 0, 255).astype(np.uint8)
    alpha_ap = np.clip((r_aperture + 1.0 - dist) * 255.0, 0, 255).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(np.dstack([grad, alpha_ap]), mode="RGBA"))

    # 4. Illustrated bust portrait cleanly clipped to aperture
    src = clean_alpha_crop(Image.open(portrait_path))
    target_h = int(r_aperture * 1.94 * portrait_scale)
    ratio = target_h / src.height
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(8 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    p_arr = np.array(port_layer)
    p_arr[..., 3] = (p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0)).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

    # 5. Engraved champagne brushed-brass double bezel + 4 cardinal brass studs
    bezel = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bzd = ImageDraw.Draw(bezel)
    bzd.ellipse(
        [cx - r_brass_outer, cy - r_brass_outer, cx + r_brass_outer, cy + r_brass_outer],
        outline=(198, 160, 78, 255),
        width=int(2.8 * S),
    )
    bzd.ellipse(
        [cx - r_brass_inner, cy - r_brass_inner, cx + r_brass_inner, cy + r_brass_inner],
        outline=(226, 198, 128, 220),
        width=int(1.2 * S),
    )
    bzd.ellipse(
        [cx - r_aperture, cy - r_aperture, cx + r_aperture, cy + r_aperture],
        outline=(46, 36, 33, 110),
        width=int(1.1 * S),
    )
    r_stud = int(112.0 * S)
    sr = int(2.2 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

    # 6. Archival cream nameplate pill underneath
    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([pill_x0, pill_y0, pill_x1, pill_y1], radius=pill_rad, fill=(250, 243, 230, 248))
    pd.rounded_rectangle(
        [pill_x0, pill_y0, pill_x1, pill_y1],
        radius=pill_rad,
        outline=(198, 160, 78, 245),
        width=int(2.2 * S),
    )
    pd.rounded_rectangle(
        [pill_x0 + int(4 * S), pill_y0 + int(4 * S), pill_x1 - int(4 * S), pill_y1 - int(4 * S)],
        radius=pill_rad - int(3 * S),
        outline=(46, 36, 33, 65),
        width=int(1.0 * S),
    )

    is_long = len(name) + len(era) >= 24
    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=(pill_y0 + pill_y1) / 2.0,
        label=name,
        era=era,
        font_path=FONT_SERIF,
        cap_size=int((21.0 if is_long else 22.5) * S),
        sc_size=int((17.0 if is_long else 18.5) * S),
        era_size=int((17.5 if is_long else 19.0) * S),
        color=(46, 36, 33, 255),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=(0.55 if is_long else 0.75) * S,
        bold_stroke=1,
    )
    canvas.alpha_composite(pill)

    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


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


def render_caption_png(out_path: Path, lines, highlight: str, theme: str) -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    font_size = 44
    pad_x, pad_y = 38, 22
    max_box_w = W - 96
    while font_size >= 36:
        font = load_sans(font_size, bold=True)
        widths = [draw.textlength(ln, font=font) for ln in lines]
        if max(widths) + pad_x * 2 <= max_box_w:
            break
        font_size -= 2

    line_h = int(round(font_size * 1.27))
    box_w = min(max_box_w, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    y_center = 1560
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 18, 24, 120)
        bg_col = (12, 46, 58, 224)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 36)
        bg_col = (250, 243, 230, 236)
        border_col = (198, 155, 73, 135)
        base_col = (46, 36, 33, 255)
        hi_col = (209, 93, 74, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=24, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_beat06_poster_frame_png(out_path: Path) -> Path:
    """
    Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS / pathfindr.world` plaque.
    CRITICAL LAYOUT CONSTRAINT (matching Episode 04 1:1):
      - Live `ASTRONOMY / ASTROLOGY` switch pill in `heavens_web_astro_switch.mp4` sits at y=96..200.
      - Live circular star map starts at y=461 (`NORTH HORIZON` label).
      - Neatline frames the full screen (y=46..1874) and our sleek title plaque sits cleanly at
        y=262..398 — 62px BELOW the live switch and 63px ABOVE `NORTH HORIZON`, leaving the live
        ASTRONOMY / ASTROLOGY switch 100% UNOBSTRUCTED!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (242, 201, 107, 165)
    gold_inner = (242, 201, 107, 100)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)
    for tx in (38, W - 38):
        for ty in (228, H - 220):
            dx = 14 if tx == 38 else -14
            draw.line([(tx, ty), (tx + dx, ty)], fill=gold_outer, width=1)

    font_title = load_serif(46, italic=False)
    font_sub = load_serif(27, italic=True)

    title = "MAP OF THE HEAVENS"
    sub = "pathfindr.world"
    cx = W / 2.0

    tw = draw.textlength(title, font=font_title)
    sw = draw.textlength(sub, font=font_sub)
    bw = max(tw, sw) + 92

    y0, y1 = 262, 398
    draw.rounded_rectangle(
        [cx - bw / 2, y0, cx + bw / 2, y1],
        radius=20,
        fill=(8, 34, 44, 182),
        outline=(246, 204, 98, 138),
        width=2,
    )

    draw.text((cx - tw / 2, y0 + 18), title, font=font_title, fill=(246, 204, 98, 255))
    draw.line([(cx - 104, y0 + 82), (cx + 104, y0 + 82)], fill=(246, 204, 98, 155), width=2)
    draw.text((cx - sw / 2, y0 + 92), sub, font=font_sub, fill=(250, 243, 230, 242))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep06_overlays(tl: dict) -> dict:
    """
    Build Beat 03 Ptolemy & Cellarius archival portrait medallions, 18 canonical captions,
    and Beat 06 neatline from `timeline.json`.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    # 1. Beat 03 — Claudius Ptolemy & Andreas Cellarius Archival Portrait Medallions
    for p in tl["overlays"]["portrait_popins"]:
        pid = p["id"]
        card = render_portrait_medallion_card(
            STUDIO_DIR / p["portrait_src"],
            name=p["name"],
            era=p["era"],
            bg_tint_outer=tuple(p["bg_tint_outer"]),
            portrait_scale=p.get("portrait_scale", 1.08),
            portrait_y_offset=p.get("portrait_y_offset", -4.0),
            portrait_x_offset=p.get("portrait_x_offset", 0.0),
        )
        cx, cy = p["center_xy"]
        cards_info[pid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / p["resting_overlay_png"])

    # 2. Beat 06 — Pathfindr Double Gold Hairline Neatline + Unobstructive Plaque
    render_beat06_poster_frame_png(STUDIO_DIR / tl["overlays"]["poster_neatline"]["png"])

    # 3. Canonical Editorial Captions (1..18)
    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP6_DIR / "timeline.json").read_text())
    cards = build_all_ep06_overlays(tl)
    print(f"Built {len(cards)} portrait medallions, {len(tl['overlays']['captions'])} captions, and Beat 06 neatline.")
