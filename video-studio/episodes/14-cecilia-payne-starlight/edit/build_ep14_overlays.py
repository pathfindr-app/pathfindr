#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 14 (Cecilia Payne: She Proved What Every Star Is Made Of),
matching Pathfindr Celestial Story Studio's locked sunlit watercolor & cut-paper diorama visual language:
  - Beat 01a Frame-1 psychological hook plaque (`"IMPOSSIBLE."` / `HARVARD, 1925`)
  - Beat 01b archival specimen plaque (`CECILIA PAYNE` / `Harvard · 1925`)
  - Beat 02 archival specimen badge (`THE IRON CONSENSUS` / `1925 Astronomy`)
  - Beat 06 warm brushed-brass archival portrait medallion (`HENRY NORRIS RUSSELL` / `Princeton`)
  - Beat 08 whisper-thin `Pathfindr · Map of the Heavens` neatline & top pill over 3-Colorway Finale (zero ad CTA!)
  - 21 canonical speech-synced editorial captions locked strictly below y=1530 (`y_center=1602`, 2-line top `y=1536`)
    so the Balmer Spectroscopy Hydrogen/Helium/Iron bars (`y=1265..1461`) stay 100% unobstructed!
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP14_DIR = STUDIO_DIR / "episodes" / "14-cecilia-payne-starlight"
OVERLAYS_DIR = EP14_DIR / "edit" / "overlays"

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


def render_hook_banner(line1: str, line2: str) -> Image.Image:
    """
    2x-supersampled tactile editorial hook plaque for Beat 01a (0–2s psychological hook):
    `"IMPOSSIBLE."` (bold crimson-terracotta) over `HARVARD, 1925` (espresso small-caps + gold rules)
    with a delicate prism spectrum accent strip tucked neatly under the bezel.
    """
    S = 2
    CW, CH = 760, 238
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
        fill=(46, 36, 33, 66),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment archival card + double gold bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 246))
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 252), width=int(2.8 * S))
    cd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
        radius=rad - int(5 * S),
        outline=(46, 36, 33, 70),
        width=int(1.2 * S),
    )

    # Corner brass studs
    sr = int(2.8 * S)
    for sx in (x0 + int(18 * S), x1 - int(18 * S)):
        for sy in (y0 + int(18 * S), y1 - int(18 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

    # Subtle Balmer prism spectrum accent bar (ruby -> gold -> cyan -> indigo) along top inner edge
    spec_y = y0 + int(16 * S)
    spec_w = int(220 * S)
    spec_cols = [
        (220, 82, 92, 210),   # H-alpha ruby
        (216, 174, 82, 210),  # He D3 gold
        (68, 182, 198, 210),  # H-beta cyan
        (110, 108, 188, 210), # H-gamma/delta violet
    ]
    seg_w = spec_w // len(spec_cols)
    sx0 = cx - spec_w // 2
    for i, col in enumerate(spec_cols):
        cd.rectangle([sx0 + i * seg_w, spec_y, sx0 + (i + 1) * seg_w, spec_y + int(3.5 * S)], fill=col)

    # Line 1: Bold punchy `"IMPOSSIBLE."`
    f1 = load_sans(int(62 * S), bold=True)
    f2 = load_sans(int(36 * S), bold=True)

    w1 = cd.textlength(line1, font=f1)
    bb1 = cd.textbbox((0, 0), line1, font=f1)
    h1 = bb1[3] - bb1[1]
    y1_pos = y0 + int(74 * S) - h1 / 2.0 - bb1[1]
    cd.text((cx - w1 / 2.0, y1_pos), line1, font=f1, fill=(202, 74, 62, 255))

    # Line 2: `HARVARD, 1925` flanked by hairline gold rules
    w2 = cd.textlength(line2, font=f2)
    bb2 = cd.textbbox((0, 0), line2, font=f2)
    h2 = bb2[3] - bb2[1]
    rule_y = y0 + int(144 * S)
    y2_pos = rule_y - h2 / 2.0 - bb2[1]
    cd.text((cx - w2 / 2.0, y2_pos), line2, font=f2, fill=(46, 36, 33, 255))

    gap = int(w2 / 2.0 + 24 * S)
    if cx - gap > x0 + int(48 * S):
        cd.line([(x0 + int(48 * S), rule_y), (cx - gap, rule_y)], fill=(198, 160, 78, 190), width=int(1.6 * S))
        cd.line([(cx + gap, rule_y), (x1 - int(48 * S), rule_y)], fill=(198, 160, 78, 190), width=int(1.6 * S))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str) -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag:
    e.g. `CECILIA PAYNE` / `Harvard · 1925` floating cleanly in open sunlit sky.
    """
    S = 2
    CW = 470 if len(title) > 14 else 430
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

    cap_sz = 27.0 if len(title) > 14 else 29.0
    sc_sz = 21.5 if len(title) > 14 else 23.0
    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(39 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int(cap_sz * S),
        sc_size=int(sc_sz * S),
        color=(46, 36, 33, 255),
        tracking=1.4 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(68 * S)
    pd.line([(cx - int(110 * S), div_y), (cx - int(10 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + int(110 * S), div_y)], fill=(198, 160, 78, 185), width=int(1.3 * S))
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


def render_iron_vs_hydrogen_card(icon_path: Path, target_w: int, dark_bg: bool = False) -> Image.Image:
    """
    2x-supersampled tactile cut-paper split-icon pop-in comparing crossed-out `HOT IRON` sphere
    against radiant `HYDROGEN · HELIUM` star, with alpha-fringe cleanup, warm cast paper shadow,
    and crisp archival comparison pills underneath each sphere.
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

    pad = int(28 * S)
    lbl_h = int(54 * S)
    cw, ch = iw + pad * 2, ih + pad * 2 + lbl_h
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    alpha = scaled.split()[3]
    shad_col = (10, 14, 24, 0) if dark_bg else (46, 36, 33, 0)
    shad = Image.new("RGBA", scaled.size, shad_col)
    shad.putalpha(alpha.point(lambda p: int(p * (0.45 if dark_bg else 0.34))))
    sl = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sl.alpha_composite(shad, (pad + int(6 * S), pad + int(10 * S)))
    sl = sl.filter(ImageFilter.GaussianBlur(radius=int(10 * S)))
    canvas.alpha_composite(sl)
    canvas.alpha_composite(scaled, (pad, pad))

    d = ImageDraw.Draw(canvas)
    f = load_sans(int(21 * S), bold=True)
    y_pill_c = pad + ih + int(24 * S)
    pills = [
        (pad + int(iw * 0.22), "HOT IRON", (202, 74, 62, 255) if not dark_bg else (246, 114, 102, 255)),
        (pad + int(iw * 0.74), "HYDROGEN · HELIUM", (46, 36, 33, 255) if not dark_bg else (255, 212, 118, 255)),
    ]
    for px_c, txt, txt_col in pills:
        tw = d.textlength(txt, font=f)
        tb = d.textbbox((0, 0), txt, font=f)
        th = tb[3] - tb[1]
        pw_p = tw + int(34 * S)
        ph_p = int(38 * S)
        x0, y0 = px_c - pw_p / 2.0, y_pill_c - ph_p / 2.0
        x1, y1 = px_c + pw_p / 2.0, y_pill_c + ph_p / 2.0
        if dark_bg:
            bg, bd = (14, 24, 40, 232), (232, 204, 134, 185)
        else:
            bg, bd = (250, 243, 230, 246), (198, 160, 78, 235)
        d.rounded_rectangle([x0, y0, x1, y1], radius=int(19 * S), fill=bg, outline=bd, width=int(2 * S))
        d.text((px_c - tw / 2.0, y_pill_c - th / 2.0 - tb[1]), txt, font=f, fill=txt_col)

    return canvas.resize((cw // S, ch // S), Image.Resampling.LANCZOS)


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
    2x-supersampled tactile cut-paper archival portrait medallion card with brushed-brass bezel
    and crisp 2-line cream nameplate (`HENRY NORRIS RUSSELL` / `Princeton`),
    Lanczos-downsampled to 480x540 px RGBA.
    """
    S = 2
    CW, CH = 480, 540
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(204 * S)
    r_paper = int(162 * S)
    r_brass_outer = int(151 * S)
    r_brass_inner = int(144 * S)
    r_aperture = int(142 * S)

    pill_w = int(420 * S)
    pill_h = int(84 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(382 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(7 * S), int(13 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(46, 36, 33, 68),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(5 * S), pill_y0 + int(9 * S), pill_x1 + int(5 * S), pill_y1 + int(9 * S)],
        radius=pill_rad,
        fill=(46, 36, 33, 60),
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
    py = int(round(cy - r_aperture + int(12 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    p_arr = np.array(port_layer)
    p_arr[..., 3] = (p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0)).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

    # 5. Engraved champagne brushed-brass double bezel + 4 cardinal studs
    bezel = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bzd = ImageDraw.Draw(bezel)
    bzd.ellipse(
        [cx - r_brass_outer, cy - r_brass_outer, cx + r_brass_outer, cy + r_brass_outer],
        outline=(198, 160, 78, 255),
        width=int(3.4 * S),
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
    r_stud = int(156.5 * S)
    sr = int(2.6 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

    # 6. Archival cream 2-line nameplate pill directly underneath (`HENRY NORRIS RUSSELL` / `Princeton`)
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
        center_y=pill_y0 + int(27 * S),
        label=name,
        font_path=FONT_SERIF,
        cap_size=int(24.5 * S),
        sc_size=int(20.0 * S),
        color=(46, 36, 33, 255),
        tracking=0.9 * S,
        bold_stroke=1,
    )

    f_era = load_serif(int(21.5 * S), italic=True)
    era_label = f"·  {era}  ·"
    ew = pd.textlength(era_label, font=f_era)
    eb = pd.textbbox((0, 0), era_label, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, pill_y0 + int(59 * S) - eh / 2.0 - eb[1]),
        era_label,
        font=f_era,
        fill=(104, 80, 66, 255),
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


def render_caption_png(out_path: Path, lines, highlight: str, theme: str, y_center: int = 1602) -> Path:
    """
    Lower-third editorial caption pill anchored cleanly BELOW y=1530 (`y_center=1602` default,
    `y_center=1675` on Beat 07 Star-Dome so Cecilia's T-strap shoes & obsidian mirror seam stay 100% unobstructed,
    while Balmer Spectroscopy Hydrogen/Helium/Iron bars `y=1265..1461` stay 100% unobstructed!).
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_sans(42, bold=True)

    line_h = 52
    pad_x, pad_y = 34, 18
    widths = [draw.textlength(ln, font=font) for ln in lines]
    box_w = min(W - 96, max(widths) + pad_x * 2)
    box_h = len(lines) * line_h + pad_y * 2 - 8

    cx = W / 2.0
    x0 = cx - box_w / 2.0
    y0 = max(1534.0, y_center - box_h / 2.0)
    x1 = cx + box_w / 2.0
    y1 = y0 + box_h

    if theme == "dark":
        shadow_col = (4, 10, 20, 138)
        bg_col = (14, 24, 40, 226)
        border_col = (242, 201, 107, 155)
        base_col = (250, 243, 230, 255)
        hi_col = (255, 206, 98, 255)
    else:
        shadow_col = (46, 36, 33, 38)
        bg_col = (250, 243, 230, 238)
        border_col = (198, 155, 73, 148)
        base_col = (46, 36, 33, 255)
        hi_col = (202, 78, 62, 255)

    draw.rounded_rectangle([x0, y0 + 5, x1, y1 + 5], radius=22, fill=shadow_col)
    draw.rounded_rectangle([x0, y0, x1, y1], radius=22, fill=bg_col, outline=border_col, width=2)

    y_cursor = y0 + pad_y - 2
    for ln in lines:
        draw_highlighted_line(draw, cx, y_cursor, ln, highlight, font, base_col, hi_col)
        y_cursor += line_h

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def render_finale_whisper_watermark(out_path: Path, text: str) -> Path:
    """
    Subtle, museum-grade non-ad whisper watermark + delicate gold hairline neatline for Beat 08
    over the 3-Colorway Coded `Map of the Heavens` Finale (`Archival 1850` -> `Gilded` -> `Ahsoka`).
    Zero ad CTA, zero obstruction of constellations!
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    gold_outer = (232, 204, 134, 128)
    gold_inner = (232, 204, 134, 74)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)

    cx = W / 2.0
    font_w = load_serif(31, italic=True)
    tw = draw.textlength(text, font=font_w)
    tb = draw.textbbox((0, 0), text, font=font_w)
    th = tb[3] - tb[1]
    bw = tw + 68
    y0, y1 = 104, 166
    draw.rounded_rectangle(
        [cx - bw / 2.0, y0, cx + bw / 2.0, y1],
        radius=31,
        fill=(10, 16, 28, 232),
        outline=(232, 204, 134, 195),
        width=2,
    )
    draw.text(
        (cx - tw / 2.0, (y0 + y1) / 2.0 - th / 2.0 - tb[1]),
        text,
        font=font_w,
        fill=(248, 240, 222, 245),
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep14_overlays(tl: dict) -> dict:
    """
    Build all animated pop-in cards (Hook plaque, Cecilia Payne & Iron Consensus tags,
    Henry Norris Russell medallion), finale whisper watermark, and 21 canonical speech-synced
    captions from `timeline.json`.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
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
        card = render_archival_title_tag(title=tt["title"], era=tt["era"])
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    for ip in tl["overlays"].get("icon_popins", []):
        iid = ip["id"]
        card = render_iron_vs_hydrogen_card(
            icon_path=STUDIO_DIR / ip["icon_src"],
            target_w=int(ip["width_px"]),
            dark_bg=(ip.get("theme") == "dark"),
        )
        cx, cy = ip["center_xy"]
        cards_info[iid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ip["resting_overlay_png"])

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

    fw = tl["overlays"]["finale_watermark"]
    render_finale_whisper_watermark(STUDIO_DIR / fw["png"], fw["text"])

    for cap in tl["overlays"]["captions"]:
        render_caption_png(
            STUDIO_DIR / cap["png"],
            lines=cap["lines"],
            highlight=cap["highlight"],
            theme=cap["theme"],
            y_center=cap.get("y_center", 1602),
        )

    return cards_info


if __name__ == "__main__":
    tl = json.loads((EP14_DIR / "timeline.json").read_text())
    cards = build_all_ep14_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and finale watermark.")
