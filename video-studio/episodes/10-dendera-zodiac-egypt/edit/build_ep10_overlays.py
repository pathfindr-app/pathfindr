#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 10 (The 2,000-Year-Old Star Map Carved Into an Egyptian Temple Ceiling),
matching our locked Batch 2 archival watercolor & cut-paper diorama studio visual language:
  - Frame-1 curiosity hook plaque (`CARVED IN STONE · 50 BCE` / `THE DENDERA ZODIAC`)
  - 4 sleek Beat 04 archival zodiac callout badges (`LEO`, `TAURUS`, `LIBRA`, `PISCES`) arranged cleanly in a
    single horizontal museum ribbon across the dark twilight upper margin (y=108) with custom vector classical
    zodiac glyphs — zero overlap with the real carved Louvre Dendera stone relief or glowing Ahsoka laser rings!
  - 3 archival specimen title tags (`TEMPLE OF HATHOR`, `EGYPTIAN SKY GODDESSES`, `DATED BY ECLIPSES`)
  - 22 canonical speech-synced editorial captions at y=1560 (light parchment & dark gilded twilight)
  - Beat 08 Pathfindr double gold hairline neatline + sleek `MAP OF THE HEAVENS · pathfindr.world` whisper plaque
    placed cleanly at y=248..384 — 61px BELOW the live `ASTRONOMY / ASTROLOGY` switch (y=96..187) and 77px ABOVE
    `NORTH HORIZON` (y=461). Zero ad CTA.
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP10_DIR = STUDIO_DIR / "episodes" / "10-dendera-zodiac-egypt"
OVERLAYS_DIR = EP10_DIR / "edit" / "overlays"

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
    align: str = "center",
    uniform_caps: bool = True,
):
    """Render museum-grade EB Garamond uppercase (uniform_caps=True) or small-caps centered/left-aligned."""
    f_cap = ImageFont.truetype(str(font_path), cap_size)
    f_sc = ImageFont.truetype(str(font_path), sc_size)

    bb_cap = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    bb_sc = draw.textbbox((0, 0), "H", font=f_sc, stroke_width=bold_stroke)
    sc_nudge = bb_cap[3] - bb_sc[3]

    tokens = []
    words = label.split(" ")
    for w_idx, word in enumerate(words):
        if w_idx > 0:
            tokens.append((" ", f_cap if uniform_caps else f_sc, color, 0, 0 if uniform_caps else sc_nudge))
        is_acronym = word.upper() in ("BCE", "CE", "BC", "AD")
        for c_idx, ch in enumerate(word):
            if ch == "·":
                tokens.append((ch, f_cap, (198, 160, 78, 255), 0, 0))
            elif uniform_caps or is_acronym or c_idx == 0 or ch.isdigit():
                tokens.append((ch.upper(), f_cap, color, bold_stroke, 0))
            else:
                tokens.append((ch.upper(), f_sc, color, bold_stroke, sc_nudge))

    widths = []
    for text, fnt, _, st, _ in tokens:
        if text == " ":
            widths.append(draw.textlength(" ", font=fnt) * 1.02)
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


def draw_zodiac_glyph(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, kind: str, accent_rgb: tuple, S: int):
    """Draw a crisp miniature vector classical zodiac glyph (Leo, Taurus, Libra, Pisces) with zero tofu."""
    glow_col = (*accent_rgb, 255)
    disc_fill = (*accent_rgb, 48)
    lw = max(2, int(round(1.9 * S)))

    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=disc_fill, outline=(*accent_rgb, 220), width=int(1.6 * S))

    if kind == "leo":
        # Classical Leo loop: small circle bottom-left + soaring mane arch + tail curl bottom-right
        cr = int(r * 0.25)
        ox, oy = cx - int(r * 0.36), cy + int(r * 0.14)
        draw.ellipse([ox - cr, oy - cr, ox + cr, oy + cr], outline=glow_col, width=lw)
        # Rising mane arch
        pts = []
        for k in range(25):
            u = k / 24.0
            ang = math.pi * (1.10 - 1.28 * u)
            px = cx + int(r * (0.04 + 0.42 * math.cos(ang)))
            py = cy - int(r * (0.06 + 0.48 * math.sin(ang)))
            pts.append((px, py))
        draw.line(pts, fill=glow_col, width=lw)
        # Descending tail swoop + curl
        tail = [
            pts[-1],
            (cx + int(r * 0.26), cy + int(r * 0.38)),
            (cx + int(r * 0.48), cy + int(r * 0.44)),
            (cx + int(r * 0.56), cy + int(r * 0.26)),
        ]
        draw.line(tail, fill=glow_col, width=lw)

    elif kind == "taurus":
        # Classical Taurus: lower bull disc + curved upper horns
        cr = int(r * 0.34)
        oy = cy + int(r * 0.16)
        draw.ellipse([cx - cr, oy - cr, cx + cr, oy + cr], outline=glow_col, width=lw)
        # Curved crescent horns resting atop circle
        hr = int(r * 0.44)
        draw.arc([cx - hr, oy - cr - int(hr * 1.15), cx + hr, oy - cr + int(hr * 0.25)], start=15, end=165, fill=glow_col, width=lw)

    elif kind == "libra":
        # Classical Libra scales: bottom balance beam + upper beam with central omega arch
        bx0, bx1 = cx - int(r * 0.56), cx + int(r * 0.56)
        by_bot = cy + int(r * 0.32)
        by_mid = cy + int(r * 0.04)
        draw.line([(bx0, by_bot), (bx1, by_bot)], fill=glow_col, width=lw)
        # Left & right upper arms
        ar = int(r * 0.26)
        draw.line([(bx0, by_mid), (cx - ar, by_mid)], fill=glow_col, width=lw)
        draw.line([(cx + ar, by_mid), (bx1, by_mid)], fill=glow_col, width=lw)
        # Upper solar arch of the scales
        draw.arc([cx - ar, by_mid - ar * 1.45, cx + ar, by_mid + ar * 0.55], start=180, end=360, fill=glow_col, width=lw)

    else:
        # Classical Pisces: twin opposing crescents joined by horizontal cosmic cord
        h_span = int(r * 0.50)
        v_span = int(r * 0.52)
        # Left arc curving right: )
        draw.arc([cx - int(r * 0.72), cy - v_span, cx - int(r * 0.14), cy + v_span], start=295, end=65, fill=glow_col, width=lw)
        # Right arc curving left: (
        draw.arc([cx + int(r * 0.14), cy - v_span, cx + int(r * 0.72), cy + v_span], start=115, end=245, fill=glow_col, width=lw)
        # Horizontal connecting bar
        draw.line([(cx - h_span, cy), (cx + h_span, cy)], fill=glow_col, width=lw)


def render_hook_plaque(top_line: str, bottom_line: str) -> Image.Image:
    """
    2x-supersampled Frame-1 curiosity hook plaque:
    `CARVED IN STONE  ·  50 BCE` / `THE DENDERA ZODIAC`
    Sunlit archival parchment with double champagne-brass hairline border and turquoise-gold star ornament.
    """
    S = 2
    CW, CH = 668, 178
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(22 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(10 * S), x1 + int(5 * S), y1 + int(10 * S)],
        radius=rad,
        fill=(32, 24, 22, 72),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=11 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 246))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 250), width=int(2.6 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(46, 36, 33, 68),
        width=int(1.1 * S),
    )

    sr = int(2.6 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(44 * S),
        label=top_line,
        font_path=FONT_SERIF,
        cap_size=int(25.5 * S),
        sc_size=int(25.5 * S),
        color=(46, 36, 33, 255),
        tracking=1.8 * S,
        bold_stroke=1,
        uniform_caps=True,
    )

    div_y = y0 + int(76 * S)
    pd.line([(cx - int(200 * S), div_y), (cx - int(14 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.5 * S))
    pd.line([(cx + int(14 * S), div_y), (cx + int(200 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.5 * S))
    dr = int(5.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(42, 138, 134, 245))

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(106 * S),
        label=bottom_line,
        font_path=FONT_SERIF,
        cap_size=int(25.0 * S),
        sc_size=int(25.0 * S),
        color=(182, 74, 56, 255),
        tracking=2.4 * S,
        bold_stroke=1,
        uniform_caps=True,
    )

    canvas.alpha_composite(plaque)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_zodiac_callout_badge(label: str, icon_kind: str, accent_rgb: tuple) -> Image.Image:
    """
    2x-supersampled sleek twilight-archival museum zodiac callout badge for Beat 04 (`238x80`).
    Deep indigo-slate frosted museum glass + luminous gold/turquoise accent rim matching the
    real carved Louvre Dendera Ahsoka laser rings (`Leo`, `Taurus`, `Libra`, `Pisces`).
    """
    S = 2
    CW, CH = 238, 80
    cw, ch = CW * S, CH * S

    pad_x, pad_y = int(10 * S), int(10 * S)
    x0, y0 = pad_x, pad_y
    x1, y1 = cw - pad_x, ch - pad_y
    rad = int(17 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(2 * S), y0 + int(6 * S), x1 + int(2 * S), y1 + int(6 * S)],
        radius=rad,
        fill=(4, 10, 18, 135),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=6 * S))
    canvas.alpha_composite(shadow)

    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(14, 24, 38, 232))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(*accent_rgb, 235), width=int(2.2 * S))
    pd.rounded_rectangle(
        [x0 + int(4 * S), y0 + int(4 * S), x1 - int(4 * S), y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(250, 243, 230, 56),
        width=int(0.9 * S),
    )

    glyph_cx = x0 + int(31 * S)
    glyph_cy = (y0 + y1) // 2
    draw_zodiac_glyph(pd, glyph_cx, glyph_cy, int(16 * S), icon_kind, accent_rgb, S)

    sep_x = x0 + int(55 * S)
    pd.line([(sep_x, y0 + int(12 * S)), (sep_x, y1 - int(12 * S))], fill=(*accent_rgb, 145), width=int(1.2 * S))

    text_cx = (sep_x + x1 - int(6 * S)) / 2.0
    is_wide = len(label) >= 6
    draw_small_caps_text(
        pd,
        center_x=text_cx,
        center_y=(y0 + y1) / 2.0,
        label=label,
        font_path=FONT_SERIF,
        cap_size=int((20.0 if is_wide else 21.5) * S),
        sc_size=int((20.0 if is_wide else 21.5) * S),
        color=(250, 243, 230, 255),
        tracking=(1.25 if is_wide else 1.7) * S,
        bold_stroke=1,
        uniform_caps=True,
    )

    canvas.alpha_composite(pill)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """2x-supersampled tactile archival specimen title tag floating cleanly in open upper sky."""
    S = 2
    is_wide = len(title) >= 16 or len(era) >= 24
    CW, CH = (566 if is_wide else 492), 152
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(9 * S), x1 + int(5 * S), y1 + int(9 * S)],
        radius=rad,
        fill=(32, 24, 22, 62),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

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

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(38 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int((22.0 if is_wide else 23.5) * S),
        sc_size=int((22.0 if is_wide else 23.5) * S),
        color=(46, 36, 33, 255),
        tracking=1.6 * S,
        bold_stroke=1,
        uniform_caps=True,
    )

    div_y = y0 + int(67 * S)
    line_half = int((155 if is_wide else 120) * S)
    pd.line([(cx - line_half, div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + line_half, div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(42, 138, 134, 240))

    f_era = load_serif(int(23.5 * S), italic=True)
    ew = pd.textlength(era, font=f_era)
    eb = pd.textbbox((0, 0), era, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, y0 + int(90 * S) - eh / 2.0 - eb[1]),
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


def render_caption_png(out_path: Path, lines, highlight: str, theme: str, y_center: int = 1560) -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_sans(44, bold=True)

    line_h = 56
    pad_x, pad_y = 38, 22
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 96, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (6, 10, 18, 142)
        bg_col = (14, 22, 34, 228)
        border_col = (242, 201, 107, 162)
        base_col = (250, 243, 230, 255)
        hi_col = (246, 204, 98, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 238)
        border_col = (198, 155, 73, 142)
        base_col = (46, 36, 33, 255)
        hi_col = (204, 86, 66, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=24, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=24, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_beat08_poster_frame_png(out_path: Path) -> Path:
    """
    Pathfindr double gold hairline neatline + sleek whisper plaque (`MAP OF THE HEAVENS · pathfindr.world`)
    tailored for `heavens_b2_ep10_archival_to_ahsoka.mp4`.
    VERIFIED COLLISION-FREE GEOMETRY:
      - Live `ASTRONOMY / ASTROLOGY` switch pill sits at y=96..187.
      - Circular celestial map (`NORTH HORIZON`) starts at y=461.
      - Plaque sits cleanly at y=248..384 — 61px BELOW switch and 77px ABOVE star map!
      - Zero pushy ad CTA.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (232, 192, 104, 160)
    gold_inner = (232, 192, 104, 90)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)
    for tx in (38, W - 38):
        for ty in (224, H - 220):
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

    y0, y1 = 248, 384
    draw.rounded_rectangle(
        [cx - bw / 2, y0, cx + bw / 2, y1],
        radius=20,
        fill=(12, 16, 22, 188),
        outline=(236, 196, 106, 148),
        width=2,
    )

    draw.text((cx - tw / 2, y0 + 18), title, font=font_title, fill=(242, 202, 106, 255))
    draw.line([(cx - 104, y0 + 82), (cx + 104, y0 + 82)], fill=(96, 208, 204, 155), width=2)
    draw.text((cx - sw / 2, y0 + 92), sub, font=font_sub, fill=(250, 243, 230, 242))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def prepare_loupe_popin_card(src_png: Path, target_size_px: int) -> Image.Image:
    """Load zoomed Louvre carving loupe RGBA, trim tightly, scale cleanly, and add subtle twilight halo shadow."""
    im = Image.open(src_png).convert("RGBA")
    arr = np.array(im)
    alpha_mask = (arr[..., 3] > 12).astype(np.uint8) * 255
    bbox = Image.fromarray(alpha_mask).getbbox()
    if bbox:
        im = im.crop(bbox)
    ratio = target_size_px / float(max(im.width, im.height))
    tw = max(2, int(round(im.width * ratio)))
    th = max(2, int(round(im.height * ratio)))
    scaled = im.resize((tw, th), Image.Resampling.LANCZOS)

    pad = 26
    canvas = Image.new("RGBA", (tw + pad * 2, th + pad * 2), (0, 0, 0, 0))
    a = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (4, 10, 20, 0))
    shad.putalpha(a.point(lambda p: int(p * 0.56)))
    shad_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shad_layer.alpha_composite(shad, (pad + 4, pad + 10))
    shad_layer = shad_layer.filter(ImageFilter.GaussianBlur(radius=12))
    canvas.alpha_composite(shad_layer)
    canvas.alpha_composite(scaled, (pad, pad))
    return canvas


def prepare_cutout_popin_card(src_png: Path, target_h_px: int) -> Image.Image:
    """Load transparent mythological figure cutout, trim via alpha>20 (removes stray edge haze), add soft archival drop shadow."""
    im = Image.open(src_png).convert("RGBA")
    arr = np.array(im)
    # Zero out faint alpha<=15 edge dust before cropping
    arr[arr[..., 3] <= 15, 3] = 0
    im = Image.fromarray(arr, mode="RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    ratio = target_h_px / float(im.height)
    tw = max(2, int(round(im.width * ratio)))
    scaled = im.resize((tw, target_h_px), Image.Resampling.LANCZOS)

    pad = 32
    canvas = Image.new("RGBA", (tw + pad * 2, target_h_px + pad * 2), (0, 0, 0, 0))
    a = scaled.split()[3]
    shad = Image.new("RGBA", scaled.size, (6, 12, 22, 0))
    shad.putalpha(a.point(lambda p: int(p * 0.52)))
    shad_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shad_layer.alpha_composite(shad, (pad + 6, pad + 12))
    shad_layer = shad_layer.filter(ImageFilter.GaussianBlur(radius=14))
    canvas.alpha_composite(shad_layer)
    canvas.alpha_composite(scaled, (pad, pad))
    return canvas


def build_all_ep10_overlays(tl: dict) -> dict:
    """
    Build Frame-1 hook plaque, 4 Beat 04 zodiac callout badges (Leo, Taurus, Libra, Pisces),
    4 zoomed Louvre carving loupe pop-ins, 2 Beat 05 mythological cutout pop-ins (Sky Goddess & Falcon Spirit),
    3 archival specimen title tags, 22 canonical captions, and Beat 08 whisper neatline.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    # 1. Frame-1 Curiosity Hook Plaque
    hp = tl["overlays"]["hook_plaque"]
    hcard = render_hook_plaque(hp["top_line"], hp["bottom_line"])
    hcx, hcy = hp["center_xy"]
    cards_info[hp["id"]] = (hcard, (hcx, hcy))
    full_h = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full_h.alpha_composite(hcard, (hcx - hcard.width // 2, hcy - hcard.height // 2))
    full_h.save(STUDIO_DIR / hp["resting_overlay_png"])

    # 2. Beat 04 — 4 Archival Zodiac Callout Badges (Leo, Taurus, Libra, Pisces)
    for zc in tl["overlays"]["zodiac_callouts"]:
        zid = zc["id"]
        card = render_zodiac_callout_badge(
            label=zc["label"],
            icon_kind=zc["icon_kind"],
            accent_rgb=tuple(zc["accent_rgb"]),
        )
        cx, cy = zc["center_xy"]
        cards_info[zid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / zc["resting_overlay_png"])

    # 2b. Beat 04 — 4x Zoomed Authentic Louvre Carving Loupe Pop-Ins
    for lp in tl["overlays"].get("loupe_popins", []):
        lid = lp["id"]
        card = prepare_loupe_popin_card(STUDIO_DIR / lp["src_png"], int(lp["target_size_px"]))
        cx, cy = lp["center_xy"]
        cards_info[lid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / lp["resting_overlay_png"])

    # 2c. Beat 05 — Transparent Sky Goddess & Falcon Spirit Cutout Pop-Ins
    for cp in tl["overlays"].get("cutout_popins", []):
        cid = cp["id"]
        card = prepare_cutout_popin_card(STUDIO_DIR / cp["src_png"], int(cp["target_h_px"]))
        cx, cy = cp["center_xy"]
        cards_info[cid] = (card, (cx, cy))

        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / cp["resting_overlay_png"])

    # 3. Archival Specimen Title Tags (Temple of Hathor, Egyptian Sky Goddesses, Dated by Eclipses)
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

    # 4. Beat 08 — Pathfindr Double Gold Hairline Neatline + Unobstructive Whisper Plaque
    render_beat08_poster_frame_png(STUDIO_DIR / tl["overlays"]["poster_neatline"]["png"])

    # 5. Canonical Editorial Captions (1..22)
    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=cap.get("y_center", 1560),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP10_DIR / "timeline.json").read_text())
    cards = build_all_ep10_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and Beat 08 neatline.")
