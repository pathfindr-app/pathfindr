#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 13 (Henrietta Swan Leavitt: The Deaf Astronomer Who Measured the Universe),
matching Pathfindr Celestial Story Studio's locked sunlit watercolor & cut-paper diorama visual language:
  - Beat 01a bold editorial hook banner (`30¢ AN HOUR` / `MEASURED THE UNIVERSE`)
  - Beat 01b archival specimen plaque (`HENRIETTA LEAVITT` / `1868–1921 · Harvard`)
  - Beat 04b archival specimen plaque (`SMALL MAGELLANIC CLOUD` / `~2,000 Pulsing Stars`)
  - Beat 06  archival specimen plaque (`PERIOD-LUMINOSITY LAW` / `Cosmic Tape Measure · 1908`)
  - Beat 07  brushed-brass archival portrait medallion pop-in (`EDWIN HUBBLE · 1924`)
  - Beat 09  subtle whisper `Pathfindr · Map of the Heavens` archival watermark & thin gold neatline (zero pushy ad CTA!)
  - 19 canonical speech-synced editorial captions (mobile-safe y=1520, light parchment & dark twilight indigo)
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP13_DIR = STUDIO_DIR / "episodes" / "13-henrietta-swan-leavitt"
OVERLAYS_DIR = EP13_DIR / "edit" / "overlays"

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


def tight_alpha_crop(im: Image.Image, thresh: int = 20) -> Image.Image:
    """Crop RGBA image tightly to alpha > thresh so stray near-zero edge pixels don't distort centering."""
    im = im.convert("RGBA")
    arr = np.array(im)
    ys, xs = np.where(arr[..., 3] > thresh)
    if len(xs) == 0:
        return im
    return im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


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


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled tactile editorial hook plaque for Beat 01a (0-2s psychological hook):
    `30¢ AN HOUR` / `MEASURED THE UNIVERSE` in warm sunlit parchment + brushed gold double bezel.
    """
    S = 2
    CW, CH = 860, 236
    cw, ch = CW * S, CH * S

    x0, y0 = int(26 * S), int(24 * S)
    x1, y1 = cw - int(26 * S), ch - int(24 * S)
    cx = cw // 2
    rad = int(24 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(11 * S), x1 + int(6 * S), y1 + int(11 * S)],
        radius=rad,
        fill=(46, 36, 33, 64),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment archival card + double gold bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 246))
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 250), width=int(2.8 * S))
    cd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
        radius=rad - int(5 * S),
        outline=(46, 36, 33, 68),
        width=int(1.2 * S),
    )

    # Corner brass studs
    sr = int(2.8 * S)
    for sx in (x0 + int(18 * S), x1 - int(18 * S)):
        for sy in (y0 + int(18 * S), y1 - int(18 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

    f1 = load_sans(int(40 * S), bold=True)
    # Dynamically size line 2 so wide phrases always have crisp horizontal padding
    f2_size = 52
    f2 = load_sans(int(f2_size * S), bold=True)
    max_inner_w = (x1 - x0) - int(84 * S)
    while cd.textlength(line2, font=f2) > max_inner_w and f2_size > 34:
        f2_size -= 2
        f2 = load_sans(int(f2_size * S), bold=True)

    w1 = cd.textlength(line1, font=f1)
    bb1 = cd.textbbox((0, 0), line1, font=f1)
    h1 = bb1[3] - bb1[1]
    y1_pos = y0 + int(54 * S) - h1 / 2.0 - bb1[1]
    cd.text((cx - w1 / 2.0, y1_pos), line1, font=f1, fill=(46, 36, 33, 255))

    # Thin gold hairline rules flanking line 1
    rule_y = y0 + int(54 * S)
    gap = int(w1 / 2.0 + 22 * S)
    if cx - gap > x0 + int(44 * S):
        cd.line([(x0 + int(44 * S), rule_y), (cx - gap, rule_y)], fill=(198, 160, 78, 185), width=int(1.6 * S))
        cd.line([(cx + gap, rule_y), (x1 - int(44 * S), rule_y)], fill=(198, 160, 78, 185), width=int(1.6 * S))

    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    y2_pos = y0 + int(128 * S) - h2 / 2.0 - bb2[1]
    cd.text((cx - w2 / 2.0, y2_pos), line2, font=f2, fill=(202, 86, 66, 255))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag with dynamic width so longer astronomical
    names (`Small Magellanic Cloud`, `Period-Luminosity Law`) always fit with museum margins.
    """
    S = 2
    # Measure title width dynamically
    tmp_im = Image.new("RGBA", (10, 10))
    tmp_d = ImageDraw.Draw(tmp_im)
    f_measure = load_serif(28)
    est_w = tmp_d.textlength(title.upper(), font=f_measure) * 1.15
    CW = int(max(440, min(720, est_w + 130)))
    CH = 152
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
        fill=(46, 36, 33, 60),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 246))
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
        center_y=y0 + int(39 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int(28.0 * S),
        sc_size=int(22.5 * S),
        color=(46, 36, 33, 255),
        tracking=1.35 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(68 * S)
    half_rule = min(int(140 * S), (x1 - x0) // 2 - int(46 * S))
    pd.line([(cx - half_rule, div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + half_rule, div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(198, 160, 78, 240))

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


def render_medallion_card(
    portrait_path: Path,
    name: str,
    era: str,
    bg_tint_outer: tuple,
    portrait_scale: float = 1.0,
    portrait_y_offset: float = 0.0,
    portrait_x_offset: float = 0.0,
) -> Image.Image:
    """
    2x-supersampled tactile cut-paper archival brushed-brass portrait medallion card,
    Lanczos-downsampled to 480x510 px RGBA.
    """
    S = 2
    CW, CH = 480, 510
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(206 * S)
    r_paper = int(160 * S)
    r_brass_outer = int(149 * S)
    r_brass_inner = int(142 * S)
    r_aperture = int(140 * S)

    pill_w = int(406 * S)
    pill_h = int(60 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(380 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(16 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(7 * S), int(13 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(16, 18, 28, 105),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(5 * S), pill_y0 + int(9 * S), pill_x1 + int(5 * S), pill_y1 + int(9 * S)],
        radius=pill_rad,
        fill=(16, 18, 28, 92),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=14 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment paper-cut medallion backing
    base_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bd = ImageDraw.Draw(base_layer)
    bd.ellipse([cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper], fill=(250, 243, 230, 255))
    bd.ellipse(
        [cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper],
        outline=(46, 36, 33, 130),
        width=int(2 * S),
    )
    canvas.alpha_composite(base_layer)

    # 3. Radial sunlit watercolor backdrop inside the medallion aperture
    yy, xx = np.ogrid[:ch, :cw]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    t = np.clip(dist / float(r_aperture), 0.0, 1.0)
    c_in = np.array([253.0, 248.0, 238.0])
    c_out = np.array(bg_tint_outer, dtype=np.float64)
    grad = c_in[None, None, :] * (1.0 - t[..., None] ** 1.35) + c_out[None, None, :] * (t[..., None] ** 1.35)
    vig = 1.0 - 0.075 * np.clip((t - 0.80) / 0.20, 0.0, 1.0) ** 2
    grad = np.clip(grad * vig[..., None], 0, 255).astype(np.uint8)
    alpha_ap = np.clip((r_aperture + 1.0 - dist) * 255.0, 0, 255).astype(np.uint8)
    ap_rgba = np.dstack([grad, alpha_ap])
    canvas.alpha_composite(Image.fromarray(ap_rgba, mode="RGBA"))

    # 4. Illustrated bust portrait tightly cropped (alpha>20) & clipped to inner aperture
    src = tight_alpha_crop(Image.open(portrait_path), thresh=20)
    target_h = int(r_aperture * 1.94 * portrait_scale)
    ratio = target_h / float(src.height)
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(16 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    p_arr = np.array(port_layer)
    p_arr[..., 3] = ((p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0))).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

    # 5. Engraved champagne brushed-brass double bezel + 4 cardinal studs
    bezel = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bzd = ImageDraw.Draw(bezel)
    bzd.ellipse(
        [cx - r_brass_outer, cy - r_brass_outer, cx + r_brass_outer, cy + r_brass_outer],
        outline=(198, 160, 78, 255),
        width=int(3.2 * S),
    )
    bzd.ellipse(
        [cx - r_brass_inner, cy - r_brass_inner, cx + r_brass_inner, cy + r_brass_inner],
        outline=(226, 198, 128, 225),
        width=int(1.4 * S),
    )
    bzd.ellipse(
        [cx - r_aperture, cy - r_aperture, cx + r_aperture, cy + r_aperture],
        outline=(46, 36, 33, 110),
        width=int(1.2 * S),
    )
    r_stud = int(154.5 * S)
    sr = int(2.6 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

    # 6. Archival cream nameplate pill directly underneath
    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([pill_x0, pill_y0, pill_x1, pill_y1], radius=pill_rad, fill=(250, 243, 230, 248))
    pd.rounded_rectangle(
        [pill_x0, pill_y0, pill_x1, pill_y1],
        radius=pill_rad,
        outline=(198, 160, 78, 245),
        width=int(2.4 * S),
    )
    pd.rounded_rectangle(
        [pill_x0 + int(4 * S), pill_y0 + int(4 * S), pill_x1 - int(4 * S), pill_y1 - int(4 * S)],
        radius=pill_rad - int(3 * S),
        outline=(46, 36, 33, 65),
        width=int(1.0 * S),
    )

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=(pill_y0 + pill_y1) / 2.0,
        label=name,
        font_path=FONT_SERIF,
        cap_size=int(26.5 * S),
        sc_size=int(22.0 * S),
        color=(46, 36, 33, 255),
        era=era,
        era_size=int(22.0 * S),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=1.05 * S,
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


def render_caption_png(out_path: Path, lines, highlight: str, theme: str, y_center: int = 1520) -> Path:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_sans(43, bold=True)

    line_h = 54
    pad_x, pad_y = 36, 20
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 92, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = y_center - box_h / 2.0
    x1 = cx + box_w / 2.0
    y1 = y_center + box_h / 2.0

    if theme == "dark":
        shadow_col = (4, 12, 22, 130)
        bg_col = (14, 26, 42, 224)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 204, 96, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 240)
        border_col = (198, 155, 73, 148)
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


def render_macro_popin_card(src_path: Path, target_size_px: int = 560) -> Image.Image:
    """
    Load a transparent illustrated archival macro prop (e.g., Harvard glass star plate + brass loupe),
    tightly crop alpha>20, resize with Lanczos, and add a crisp warm cut-paper drop shadow.
    """
    im = tight_alpha_crop(Image.open(src_path), thresh=20)
    scale = target_size_px / float(max(im.width, im.height))
    nw = max(2, int(round(im.width * scale)))
    nh = max(2, int(round(im.height * scale)))
    scaled = im.resize((nw, nh), Image.Resampling.LANCZOS)

    pad = 44
    canvas = Image.new("RGBA", (nw + pad * 2, nh + pad * 2), (0, 0, 0, 0))
    alpha = scaled.split()[3]
    shad_alpha = alpha.point(lambda p: int(p * 0.36))
    shad = Image.new("RGBA", scaled.size, (36, 26, 20, 0))
    shad.putalpha(shad_alpha)
    shad_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    shad_layer.alpha_composite(shad, (pad + 10, pad + 16))
    shad_layer = shad_layer.filter(ImageFilter.GaussianBlur(radius=14))

    canvas.alpha_composite(shad_layer)
    canvas.alpha_composite(scaled, (pad, pad))
    return canvas


def _draw_pulsing_star(canvas: Image.Image, cx: float, cy: float, r_base: float, pulse_01: float, rgb: tuple):
    """Draw a luminous 8-point pulsing star + soft radial glow halo onto an RGBA canvas."""
    draw = ImageDraw.Draw(canvas)
    # Soft radial glow layers
    r_glow = r_base * (1.35 + 0.95 * pulse_01)
    for mult, a_frac in [(1.0, 0.14), (0.68, 0.24), (0.42, 0.42)]:
        rg = r_glow * mult
        a = int(round(255 * a_frac * (0.55 + 0.45 * pulse_01)))
        draw.ellipse([cx - rg, cy - rg, cx + rg, cy + rg], fill=(rgb[0], rgb[1], rgb[2], a))

    # Crisp 8-point star spikes
    r_long = r_base * (0.78 + 0.42 * pulse_01)
    r_diag = r_long * 0.46
    r_inner = r_long * 0.20
    pts = []
    for k in range(16):
        ang = (k * math.pi) / 8.0
        if k % 4 == 0:
            rr = r_long
        elif k % 2 == 0:
            rr = r_diag
        else:
            rr = r_inner
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    core_col = (
        min(255, int(rgb[0] * 0.45 + 255 * 0.55)),
        min(255, int(rgb[1] * 0.45 + 255 * 0.55)),
        min(255, int(rgb[2] * 0.45 + 255 * 0.55)),
        255,
    )
    draw.polygon(pts, fill=core_col)


def render_cepheid_explainer_frame(t_local: float) -> Image.Image:
    """
    2x-supersampled LIVE ANIMATED dark-twilight archival science explainer card (`920x214` px RGBA):
      Header: `CEPHEID VARIABLE STAR`
      Row 1:  [Slow pulsing bright gold star] [Wide golden sine wave]  `BRIGHTER STAR → SLOW PULSE`
      Row 2:  [Fast pulsing dimmer cyan star] [Tight cyan sine wave]   `DIMMER STAR → FAST PULSE`
    """
    S = 2
    CW, CH = 920, 214
    cw, ch = CW * S, CH * S

    x0, y0 = int(16 * S), int(12 * S)
    x1, y1 = cw - int(16 * S), ch - int(12 * S)
    cx = cw // 2
    rad = int(20 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Deep twilight cast shadow
    shad = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle([x0, y0 + int(6 * S), x1, y1 + int(6 * S)], radius=rad, fill=(2, 6, 14, 170))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=9 * S))
    canvas.alpha_composite(shad)

    # 2. Opaque dark-twilight card + brushed-gold double hairline bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=rad,
        fill=(10, 18, 34, 240),
        outline=(236, 198, 110, 220),
        width=int(2.2 * S),
    )
    cd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=(236, 198, 110, 78),
        width=int(1.0 * S),
    )
    # Corner gold studs
    sr = int(2.2 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(236, 198, 110, 215))

    # 3. Header: `CEPHEID VARIABLE STAR`
    hdr_y = y0 + int(25 * S)
    draw_small_caps_text(
        cd,
        center_x=cx,
        center_y=hdr_y,
        label="Cepheid Variable Star",
        font_path=FONT_SERIF,
        cap_size=int(22 * S),
        sc_size=int(17.5 * S),
        color=(244, 206, 118, 255),
        tracking=2.0 * S,
        bold_stroke=1,
    )
    cd.line([(x0 + int(34 * S), hdr_y), (cx - int(162 * S), hdr_y)], fill=(236, 198, 110, 130), width=int(1.2 * S))
    cd.line([(cx + int(162 * S), hdr_y), (x1 - int(34 * S), hdr_y)], fill=(236, 198, 110, 130), width=int(1.2 * S))
    # Subtle divider between Row 1 and Row 2
    mid_div = y0 + int(115 * S)
    cd.line([(x0 + int(32 * S), mid_div), (x1 - int(32 * S), mid_div)], fill=(120, 152, 192, 55), width=int(1.0 * S))

    canvas.alpha_composite(card)

    # 4. Two live-animated pulse rows
    # Row 1: Brighter Star -> Slow Pulse (period = 1.60s, warm Cepheid gold)
    # Row 2: Dimmer Star   -> Fast Pulse (period = 0.54s, luminous cosmic cyan)
    rows = [
        {
            "y": y0 + int(77 * S),
            "period": 1.60,
            "cycles": 1.75,
            "amp_px": 17.0 * S,
            "star_r": 21.0 * S,
            "rgb": (255, 210, 102),
            "label_left": "BRIGHTER STAR",
            "label_right": " → SLOW PULSE",
        },
        {
            "y": y0 + int(151 * S),
            "period": 0.54,
            "cycles": 5.25,
            "amp_px": 13.0 * S,
            "star_r": 14.0 * S,
            "rgb": (110, 227, 255),
            "label_left": "DIMMER STAR",
            "label_right": " → FAST PULSE",
        },
    ]

    wave_x0 = x0 + int(112 * S)
    wave_x1 = x0 + int(392 * S)
    wave_w = wave_x1 - wave_x0
    label_x = x0 + int(414 * S)
    f_lbl = load_sans(int(24.5 * S), bold=True)

    overlay = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)

    for row in rows:
        ry = row["y"]
        rgb = row["rgb"]
        phase_t = 2.0 * math.pi * (t_local / row["period"])
        pulse_01 = 0.5 + 0.5 * math.sin(phase_t)

        # Left pulsing star
        _draw_pulsing_star(overlay, x0 + int(62 * S), ry, row["star_r"], pulse_01, rgb)

        # Subtle baseline inside waveform plot
        od.line([(wave_x0, ry), (wave_x1, ry)], fill=(rgb[0], rgb[1], rgb[2], 45), width=int(1.0 * S))

        # Flowing sine brightness waveform
        pts = []
        n_pts = 96
        for j in range(n_pts + 1):
            u = j / float(n_pts)
            wx = wave_x0 + u * wave_w
            # Phase travels smoothly left-to-right so crest at right matches the star's pulse_01!
            ang = phase_t - (1.0 - u) * (2.0 * math.pi * row["cycles"])
            wy = ry - row["amp_px"] * math.sin(ang)
            pts.append((wx, wy))
        # Outer soft glow stroke + crisp inner bright wave
        od.line(pts, fill=(rgb[0], rgb[1], rgb[2], 95), width=int(5.2 * S), joint="curve")
        od.line(pts, fill=(rgb[0], rgb[1], rgb[2], 245), width=int(2.4 * S), joint="curve")

        # Live glowing bead riding the right-edge crest synced to the star pulse
        bx, by = pts[-1]
        br_g = int(7.5 * S)
        br_c = int(4.2 * S)
        od.ellipse([bx - br_g, by - br_g, bx + br_g, by + br_g], fill=(rgb[0], rgb[1], rgb[2], 125))
        od.ellipse([bx - br_c, by - br_c, bx + br_c, by + br_c], fill=(255, 255, 255, 255))

        # Crisp two-tone editorial label
        bb = od.textbbox((0, 0), row["label_left"], font=f_lbl)
        th = bb[3] - bb[1]
        ty = ry - th / 2.0 - bb[1]
        od.text((label_x, ty), row["label_left"], font=f_lbl, fill=(248, 242, 230, 250))
        lw = od.textlength(row["label_left"], font=f_lbl)
        od.text((label_x + lw, ty), row["label_right"], font=f_lbl, fill=(rgb[0], rgb[1], rgb[2], 255))

    canvas.alpha_composite(overlay)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_finale_whisper_watermark(out_path: Path, text: str) -> Path:
    """
    Sleek opaque dark-obsidian archival header plaque (`rgba(18, 17, 15, 0.96)`) with fine antique
    champagne-gold double hairline border + neatline for Beat 09 over `Map of the Heavens`
    (`Archival 1850 3/4 Relief` Pure Stars, constellations OFF).
    Positioned cleanly at y=72..176 so top edge labels are cleanly framed with zero bleed-through.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))

    # 1. Whisper-thin antique gold double hairline frame
    draw = ImageDraw.Draw(img)
    gold_outer = (232, 210, 150, 148)
    gold_inner = (232, 210, 150, 82)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)

    # 2. Sleek opaque archival dark-obsidian plaque at top (y=72..176)
    cx = W / 2.0
    font_w = load_serif(34, italic=True)
    tw = draw.textlength(text, font=font_w)
    tb = draw.textbbox((0, 0), text, font=font_w)
    th = tb[3] - tb[1]
    bw = max(640.0, tw + 136.0)
    x0, x1 = cx - bw / 2.0, cx + bw / 2.0
    y0, y1 = 72.0, 176.0
    rad = 22

    # Soft obsidian cast shadow behind plaque
    shad = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shad)
    sd.rounded_rectangle([x0, y0 + 6, x1, y1 + 6], radius=rad, fill=(6, 6, 5, 185))
    shad = shad.filter(ImageFilter.GaussianBlur(radius=10))
    img.alpha_composite(shad)

    # Opaque warm dark-obsidian archival card + double gold hairline border
    plaque = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=rad,
        fill=(18, 17, 15, 246),
        outline=(234, 210, 148, 228),
        width=2,
    )
    pd.rounded_rectangle(
        [x0 + 6, y0 + 6, x1 - 6, y1 - 6],
        radius=rad - 5,
        outline=(234, 210, 148, 96),
        width=1,
    )
    # Delicate gold corner studs
    for sx in (x0 + 16, x1 - 16):
        for sy in (y0 + 16, y1 - 16):
            pd.ellipse([sx - 2.2, sy - 2.2, sx + 2.2, sy + 2.2], fill=(234, 210, 148, 215))

    # Flanking micro gold hairline dashes + crisp serif title
    mid_y = (y0 + y1) / 2.0
    gap = tw / 2.0 + 18.0
    if cx - gap > x0 + 36:
        pd.line([(x0 + 34, mid_y), (cx - gap, mid_y)], fill=(234, 210, 148, 150), width=1)
        pd.line([(cx + gap, mid_y), (x1 - 34, mid_y)], fill=(234, 210, 148, 150), width=1)

    pd.text(
        (cx - tw / 2.0, mid_y - th / 2.0 - tb[1]),
        text,
        font=font_w,
        fill=(248, 241, 224, 252),
    )
    img.alpha_composite(plaque)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep13_overlays(tl: dict) -> dict:
    """
    Build all animated pop-in cards (hook title, archival tags, Edwin Hubble medallion),
    finale whisper watermark, and 19 canonical speech-synced captions from `timeline.json`.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    # 1. Beat 01a Hook Banner
    for hb in tl["overlays"]["hook_banners"]:
        hid = hb["id"]
        card = render_hook_banner(hb["line1"], hb["line2"])
        cx, cy = hb["center_xy"]
        cards_info[hid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / hb["resting_overlay_png"])

    # 2. Archival Title Tags
    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(title=tt["title"], era=tt["era"])
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    # 3. Edwin Hubble Brushed-Brass Portrait Medallion Pop-In
    for med in tl["overlays"]["medallions"]:
        mid = med["id"]
        card = render_medallion_card(
            portrait_path=STUDIO_DIR / med["portrait_src"],
            name=med["name"],
            era=med["era"],
            bg_tint_outer=tuple(med["bg_tint_outer"]),
            portrait_scale=1.06,
            portrait_y_offset=2.0,
            portrait_x_offset=4.0,
        )
        cx, cy = med["center_xy"]
        cards_info[mid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / med["resting_overlay_png"])

    # 3b. Macro Archival Prop Pop-Ins (Harvard Glass Star Plate + Brass Loupe)
    for mp in tl["overlays"].get("macro_popins", []):
        mpid = mp["id"]
        card = render_macro_popin_card(
            src_path=STUDIO_DIR / mp["src"],
            target_size_px=int(mp.get("target_size_px", 560)),
        )
        cx, cy = mp["center_xy"]
        cards_info[mpid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / mp["resting_overlay_png"])

    # 3c. Live Animated Explainer Cards (Cepheid Variable Star Pulse + Sine Waveforms)
    for ae in tl["overlays"].get("animated_explainers", []):
        aeid = ae["id"]
        sample_card = render_cepheid_explainer_frame(t_local=1.15)
        cx, cy = ae["center_xy"]
        cards_info[aeid] = (sample_card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(sample_card, (cx - sample_card.width // 2, cy - sample_card.height // 2))
        full.save(STUDIO_DIR / ae["resting_overlay_png"])

    # 4. Beat 09 Sleek Archival Obsidian Header Plaque + Hairline Neatline
    fw = tl["overlays"]["finale_watermark"]
    render_finale_whisper_watermark(STUDIO_DIR / fw["png"], fw["text"])

    # 5. Canonical Editorial Captions (1..19)
    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=cap.get("y_center", 1520),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP13_DIR / "timeline.json").read_text())
    cards = build_all_ep13_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale watermark.")
