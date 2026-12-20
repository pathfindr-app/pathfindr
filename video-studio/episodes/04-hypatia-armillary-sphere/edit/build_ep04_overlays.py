#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 04 (Hypatia of Alexandria & The Spinning Armillary Sphere),
matching Episode 03's sunlit watercolor & cut-paper diorama studio visual language 1:1:
  - 4 Beat 02 archival ring callout pills (`HORIZON`, `MERIDIAN`, `EQUATOR`, `ZODIAC ECLIPTIC`) in upper sunlit zone
  - Beat 03b archival title tag (`HYPATIA OF ALEXANDRIA · c. 400 CE`) in open upper-right sky
  - 18 canonical speech-synced editorial captions (light parchment & dark Ahsoka teal)
  - Beat 06 Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS · pathfindr.world` plaque
    placed cleanly BELOW the live `ASTRONOMY / ASTROLOGY` switch pill (y=96..200) and ABOVE the sky dome (y=461..1417)
"""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP4_DIR = STUDIO_DIR / "episodes" / "04-hypatia-armillary-sphere"
OVERLAYS_DIR = EP4_DIR / "edit" / "overlays"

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
    align: str = "center",
):
    """Render museum-grade small-caps (with optional '· era' suffix) centered or left-aligned."""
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
    x = center_x - total_w / 2.0 if align == "center" else center_x

    ref_h = bb_cap[3] - bb_cap[1]
    y_top = center_y - ref_h / 2.0 - bb_cap[1]

    for (text, fnt, col, st, y_nudge), w in zip(tokens, widths):
        if text != " ":
            draw.text((x, y_top + y_nudge), text, font=fnt, fill=col, stroke_width=st, stroke_fill=col)
        x += w + tracking


def draw_ring_glyph(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, kind: str, accent_rgb: tuple, S: int):
    """Draw a miniature engraved brass armillary ring emblem inside each Beat 02 callout pill."""
    brass = (186, 146, 66, 255)
    ink = (46, 36, 33, 215)
    accent = (*accent_rgb, 245)

    # Soft tinted enamel disc
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(*accent_rgb, 56), outline=brass, width=int(1.8 * S))

    ir = int(r * 0.72)
    if kind == "horizon":
        # Horizontal perspective ring + subtle sphere outline
        draw.ellipse([cx - ir, cy - ir, cx + ir, cy + ir], outline=(46, 36, 33, 70), width=int(1.0 * S))
        draw.ellipse([cx - ir, cy - int(ir * 0.36), cx + ir, cy + int(ir * 0.36)], outline=ink, width=int(2.1 * S))
        draw.line([(cx - ir - int(2 * S), cy), (cx + ir + int(2 * S), cy)], fill=brass, width=int(1.4 * S))
    elif kind == "meridian":
        # Vertical meridian ring + north/south pole ticks
        draw.ellipse([cx - ir, cy - ir, cx + ir, cy + ir], outline=ink, width=int(2.1 * S))
        draw.line([(cx, cy - ir - int(2 * S)), (cx, cy + ir + int(2 * S))], fill=brass, width=int(1.6 * S))
        draw.ellipse([cx - int(ir * 0.36), cy - ir, cx + int(ir * 0.36), cy + ir], outline=(46, 36, 33, 120), width=int(1.2 * S))
    elif kind == "equator":
        # Equator ring tilted subtly with central celestial dot
        draw.ellipse([cx - ir, cy - ir, cx + ir, cy + ir], outline=(46, 36, 33, 75), width=int(1.1 * S))
        draw.ellipse([cx - ir, cy - int(ir * 0.44), cx + ir, cy + int(ir * 0.44)], outline=brass, width=int(2.2 * S))
        dr = int(2.8 * S)
        draw.ellipse([cx - dr, cy - dr, cx + dr, cy + dr], fill=ink)
    else:
        # Zodiac ecliptic: tilted diagonal band with gold degree ticks
        draw.ellipse([cx - ir, cy - ir, cx + ir, cy + ir], outline=(46, 36, 33, 70), width=int(1.0 * S))
        dx, dy = int(ir * 0.86), int(ir * 0.52)
        draw.line([(cx - dx, cy + dy), (cx + dx, cy - dy)], fill=accent, width=int(4.4 * S))
        draw.line([(cx - dx, cy + dy), (cx + dx, cy - dy)], fill=ink, width=int(1.4 * S))
        for frac in (-0.55, 0.0, 0.55):
            px = int(cx + dx * frac)
            py = int(cy - dy * frac)
            dot_r = int(2.1 * S)
            draw.ellipse([px - dot_r, py - dot_r, px + dot_r, py + dot_r], fill=(250, 243, 230, 255), outline=ink, width=int(0.8 * S))


def render_ring_callout_pill(label: str, icon_kind: str, accent_rgb: tuple) -> Image.Image:
    """
    2x-supersampled tactile cut-paper archival ring callout badge for Beat 02.
    Crisp parchment pill, champagne-brass double border, miniature engraved ring emblem,
    and EB Garamond small-caps label.
    """
    S = 2
    is_wide = len(label) >= 12
    CW = 418 if is_wide else 348
    CH = 112
    cw, ch = CW * S, CH * S

    pad_x, pad_y = int(22 * S), int(22 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(22 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(8 * S), x1 + int(4 * S), y1 + int(8 * S)],
        radius=rad,
        fill=(46, 36, 33, 54),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=9 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment pill + double champagne-brass hairline border
    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 248))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 245), width=int(2.2 * S))
    pd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(46, 36, 33, 62),
        width=int(1.0 * S),
    )

    # 3. Engraved miniature armillary ring emblem on left
    glyph_cx = x0 + int(38 * S)
    glyph_cy = (y0 + y1) // 2
    draw_ring_glyph(pd, glyph_cx, glyph_cy, int(19 * S), icon_kind, accent_rgb, S)

    # Subtle vertical gold rule separator
    sep_x = x0 + int(68 * S)
    pd.line([(sep_x, y0 + int(15 * S)), (sep_x, y1 - int(15 * S))], fill=(198, 160, 78, 145), width=int(1.2 * S))

    # 4. Crisp EB Garamond small-caps label centered in remaining pill area
    text_cx = (sep_x + x1 - int(10 * S)) / 2.0
    draw_small_caps_text(
        pd,
        center_x=text_cx,
        center_y=(y0 + y1) / 2.0,
        label=label,
        font_path=FONT_SERIF,
        cap_size=int((25.0 if is_wide else 28.0) * S),
        sc_size=int((20.0 if is_wide else 22.5) * S),
        color=(46, 36, 33, 255),
        tracking=(1.25 if is_wide else 1.8) * S,
        bold_stroke=1,
    )

    canvas.alpha_composite(pill)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag for Beat 03b:
    `HYPATIA OF ALEXANDRIA` / `c. 400 CE` designed to float cleanly in open upper-right sky.
    """
    S = 2
    CW, CH = 472, 154
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(9 * S), x1 + int(5 * S), y1 + int(9 * S)],
        radius=rad,
        fill=(46, 36, 33, 56),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment archival plaque + double brass bezel + corner studs
    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 244))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 245), width=int(2.4 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(46, 36, 33, 66),
        width=int(1.0 * S),
    )

    sr = int(2.3 * S)
    for sx in (x0 + int(14 * S), x1 - int(14 * S)):
        for sy in (y0 + int(14 * S), y1 - int(14 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 225))

    # 3. Title line (EB Garamond small caps)
    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(39 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int(27.0 * S),
        sc_size=int(21.5 * S),
        color=(46, 36, 33, 255),
        tracking=1.35 * S,
        bold_stroke=1,
    )

    # Hairline champagne-brass divider with tiny central diamond star
    div_y = y0 + int(68 * S)
    pd.line([(cx - int(112 * S), div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + int(112 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(198, 160, 78, 240))

    # 4. Era line (`c. 400 CE`)
    f_era = load_serif(int(24.0 * S), italic=True)
    ew = pd.textlength(era, font=f_era)
    eb = pd.textbbox((0, 0), era, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, y0 + int(91 * S) - eh / 2.0 - eb[1]),
        era,
        font=f_era,
        fill=(102, 78, 64, 255),
    )

    canvas.alpha_composite(plaque)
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
    font = load_sans(44, bold=True)

    line_h = 56
    pad_x, pad_y = 38, 22
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 96, max(widths) + pad_x * 2)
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
    Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS · pathfindr.world` plaque.
    CRITICAL LAYOUT CONSTRAINT:
      - Live `ASTRONOMY / ASTROLOGY` switch pill in `heavens_web_astro_switch.mp4` sits at y=96..200.
      - Live circular star map starts at y=461 (`NORTH HORIZON` label).
      - Therefore our neatline frames the full screen (y=46..1874) and our sleek title plaque
        sits cleanly at y=256..406 — 56px BELOW the live switch and 55px ABOVE the circular sky map,
        leaving the live ASTRONOMY / ASTROLOGY switch 100% UNOBSTRUCTED!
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

    # Sleek plaque cleanly tucked in open space BELOW top switch (y=96..200) and ABOVE sky dome (y=461)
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


def build_all_ep04_overlays(tl: dict) -> dict:
    """
    Build all Beat 02 ring callouts, Beat 03b Hypatia title tag, 18 canonical captions,
    and Beat 06 neatline from `timeline.json`.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    # 1. Beat 02 — 4 Archival Ring Callout Pills
    for rc in tl["overlays"]["ring_callouts"]:
        rid = rc["id"]
        card = render_ring_callout_pill(
            label=rc["label"],
            icon_kind=rc["icon_kind"],
            accent_rgb=tuple(rc["accent_rgb"]),
        )
        cx, cy = rc["center_xy"]
        cards_info[rid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / rc["resting_overlay_png"])

    # 2. Beat 03b — Hypatia of Alexandria Archival Title Tag
    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(
            title=tt["title"],
            era=tt["era"],
        )
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    # 3. Beat 06 — Pathfindr Double Gold Hairline Neatline + Unobstructive Plaque
    render_beat06_poster_frame_png(STUDIO_DIR / tl["overlays"]["poster_neatline"]["png"])

    # 4. Canonical Editorial Captions (1..18)
    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP4_DIR / "timeline.json").read_text())
    cards = build_all_ep04_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and Beat 06 neatline.")
