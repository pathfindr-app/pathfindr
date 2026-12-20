#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 08 (Enheduanna: The First Named Author Was a Moon Priestess),
matching Pathfindr Celestial Story Studio's locked sunlit watercolor & cut-paper diorama visual language:
  - Beat 01a bold editorial hook banner (`WHO SIGNED THE FIRST STORY?`)
  - Beat 02a archival specimen plaque (`ENHEDUANNA · c. 2285 BCE · Ur`)
  - Beat 02b ancient location badge (`CITY OF UR · Ancient Sumer`)
  - Beat 07 warm archival portrait medallion pop-in (`HOMER · c. 800 BCE`)
  - Beat 09 subtle whisper `Pathfindr · Map of the Heavens` archival watermark & thin gold neatline (zero pushy ad CTA!)
  - 19 canonical speech-synced editorial captions (mobile-safe y=1520, light parchment & dark twilight indigo)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP8_DIR = STUDIO_DIR / "episodes" / "08-enheduanna-ur"
OVERLAYS_DIR = EP8_DIR / "edit" / "overlays"

FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"
FONT_SANS = Path("/System/Library/Fonts/Avenir Next.ttc")
FONT_GEORGIA_BOLD = Path("/System/Library/Fonts/Supplemental/Georgia Bold.ttf")

W, H = 1080, 1920


def load_sans(size: int, bold: bool = True):
    try:
        # Avenir Next.ttc index 1 = Demi Bold, index 0 = Regular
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


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled tactile editorial hook plaque for Beat 01a (0–2s psychological hook):
    `WHO SIGNED THE` / `FIRST STORY?` in warm sunlit parchment + brushed gold double bezel + crescent emblem.
    """
    S = 2
    CW, CH = 760, 232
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
        fill=(46, 36, 33, 62),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment archival card + double gold bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 244))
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

    # Delicate crescent moon motif flanking line 1
    f1 = load_sans(int(40 * S), bold=True)
    f2 = load_sans(int(56 * S), bold=True)

    w1 = cd.textlength(line1, font=f1)
    bb1 = cd.textbbox((0, 0), line1, font=f1)
    h1 = bb1[3] - bb1[1]
    y1_pos = y0 + int(52 * S) - h1 / 2.0 - bb1[1]
    cd.text((cx - w1 / 2.0, y1_pos), line1, font=f1, fill=(46, 36, 33, 255))

    # Thin gold hairline rules flanking line 1
    rule_y = y0 + int(52 * S)
    gap = int(w1 / 2.0 + 22 * S)
    if cx - gap > x0 + int(44 * S):
        cd.line([(x0 + int(44 * S), rule_y), (cx - gap, rule_y)], fill=(198, 160, 78, 180), width=int(1.6 * S))
        cd.line([(cx + gap, rule_y), (x1 - int(44 * S), rule_y)], fill=(198, 160, 78, 180), width=int(1.6 * S))

    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    y2_pos = y0 + int(126 * S) - h2 / 2.0 - bb2[1]
    cd.text((cx - w2 / 2.0, y2_pos), line2, font=f2, fill=(202, 86, 66, 255))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag:
    e.g. `ENHEDUANNA` / `c. 2285 BCE · Ur` floating cleanly in open sunlit sky.
    """
    S = 2
    CW, CH = 430, 152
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
        fill=(46, 36, 33, 56),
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
        cap_size=int(29.0 * S),
        sc_size=int(23.0 * S),
        color=(46, 36, 33, 255),
        tracking=1.5 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(68 * S)
    pd.line([(cx - int(105 * S), div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + int(105 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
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
    2x-supersampled tactile cut-paper archival portrait medallion card (matching Ep02 gold standard),
    Lanczos-downsampled to 450x510 px RGBA.
    """
    S = 2
    CW, CH = 450, 510
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(206 * S)
    r_paper = int(160 * S)
    r_brass_outer = int(149 * S)
    r_brass_inner = int(142 * S)
    r_aperture = int(140 * S)

    pill_w = int(350 * S)
    pill_h = int(60 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(380 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(16 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(7 * S), int(13 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(46, 36, 33, 66),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(5 * S), pill_y0 + int(9 * S), pill_x1 + int(5 * S), pill_y1 + int(9 * S)],
        radius=pill_rad,
        fill=(46, 36, 33, 58),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=13 * S))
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

    # 4. Illustrated bust portrait cleanly clipped to the inner medallion aperture
    src = Image.open(portrait_path).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)
    target_h = int(r_aperture * 1.94 * portrait_scale)
    ratio = target_h / src.height
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(14 * S) + portrait_y_offset * S))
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
        outline=(226, 198, 128, 220),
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
        cap_size=int(27 * S),
        sc_size=int(22.5 * S),
        color=(46, 36, 33, 255),
        era=era,
        era_size=int(22.5 * S),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=1.1 * S,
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
        bg_col = (14, 26, 42, 222)
        border_col = (242, 201, 107, 150)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 204, 96, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 238)
        border_col = (198, 155, 73, 145)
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


def render_finale_whisper_watermark(out_path: Path, text: str) -> Path:
    """
    Sleek opaque dark-twilight archival plaque (`MAP OF THE HEAVENS` / `pathfindr.world`)
    matching Ep 09/10 gold standard + thin gold hairline neatline for Beat 09 over the
    live coded `Map of the Heavens` (`Archival 1850` -> `3/4 Relief` Moon).
    Opaque fill (`rgba(10, 16, 26, 236)`) prevents ANY background star-map text (`LYNX`)
    from bleeding through while keeping AURIGA, GEMINI, ORION, and MOON (100%) 100% clear.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Whisper-thin archival gold double hairline frame
    gold_outer = (232, 204, 134, 155)
    gold_inner = (232, 204, 134, 88)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)
    for tx in (38, W - 38):
        for ty in (236, H - 220):
            dx = 14 if tx == 38 else -14
            draw.line([(tx, ty), (tx + dx, ty)], fill=gold_outer, width=1)

    font_title = load_serif(42, italic=False)
    font_sub = load_serif(25, italic=True)

    title = "MAP OF THE HEAVENS"
    sub = "pathfindr.world"
    cx = W / 2.0

    tw = draw.textlength(title, font=font_title)
    sw = draw.textlength(sub, font=font_sub)
    bw = max(tw, sw) + 96

    # Sleek opaque dark-twilight archival plaque centered near top (y=112..220)
    y0, y1 = 112, 220
    x0, x1 = cx - bw / 2.0, cx + bw / 2.0
    draw.rounded_rectangle(
        [x0, y0, x1, y1],
        radius=18,
        fill=(10, 16, 26, 236),
        outline=(236, 198, 108, 210),
        width=2,
    )
    draw.rounded_rectangle(
        [x0 + 5, y0 + 5, x1 - 5, y1 - 5],
        radius=14,
        outline=(236, 198, 108, 86),
        width=1,
    )

    draw.text((cx - tw / 2.0, y0 + 14), title, font=font_title, fill=(244, 206, 114, 255))
    draw.line([(cx - 98, y0 + 66), (cx + 98, y0 + 66)], fill=(236, 198, 108, 165), width=1)
    draw.text((cx - sw / 2.0, y0 + 74), sub, font=font_sub, fill=(250, 243, 230, 245))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep08_overlays(tl: dict) -> dict:
    """
    Build all animated pop-in cards (hook title, Enheduanna plaque, Ur badge, Homer medallion),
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

    # 2. Archival Title Tags (Enheduanna + City of Ur)
    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(title=tt["title"], era=tt["era"])
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    # 3. Homer Archival Portrait Medallion Pop-In
    for med in tl["overlays"]["medallions"]:
        mid = med["id"]
        card = render_medallion_card(
            portrait_path=STUDIO_DIR / med["portrait_src"],
            name=med["name"],
            era=med["era"],
            bg_tint_outer=tuple(med["bg_tint_outer"]),
            portrait_scale=1.02,
            portrait_y_offset=4.0,
        )
        cx, cy = med["center_xy"]
        cards_info[mid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / med["resting_overlay_png"])

    # 4. Beat 09 Subtle Whisper Watermark + Hairline Neatline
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
    tl = json.loads((EP8_DIR / "timeline.json").read_text())
    cards = build_all_ep08_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale watermark.")
