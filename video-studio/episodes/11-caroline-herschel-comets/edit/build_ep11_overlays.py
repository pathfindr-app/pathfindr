#!/usr/bin/env python3
"""
Build all tactile archival overlays for Episode 11
(Caroline Herschel: The First Woman Paid to Map the Night Sky),
matching Pathfindr Celestial Story Studio's locked Batch 2 + Owner Revision visual language:
  - Beat 01a Viral Frame-1 Hook Banner (`ONLY 4'3" TALL` / `THE FIRST WOMAN` / `PAID TO HUNT COMETS`)
  - Beat 01a Archival Vertical Brass Height Scale (`4'3"` vs `6'0"` tick scale aligned directly to Caroline's cutout!)
  - Beat 01b Archival Specimen Plaque (`CAROLINE HERSCHEL · 1750 – 1848 · Bath & Slough`)
  - Beat 02  William Herschel Brushed-Brass Portrait Medallion (`WILLIAM HERSCHEL · 1738 – 1822`, cleanly above NORTH SEA)
  - Beat 04  Comet Sweeper Optical Cutaway Explainer Card (`COMET SWEEPER · Short Wide-Field Telescope`)
  - Beat 05b Twilight Archival Header Plaque (`8 NEW COMETS · 1786 – 1797`) over Blender comet orbits
  - Beat 06  Royal Pension Wax Seal & Coins Pop-In (`popin_royal_pension_crest.png` + `ROYAL PENSION · King George III · 1787`)
  - Beat 07  Royal Astronomer Specimen Plaque (`ROYAL PENSION · 1787 · First Salaried Woman Astronomer`)
  - Beat 08  Opaque Archival 1850 Top Header Plaque (`MAP OF THE HEAVENS · Pathfindr · Archival 1850`) + double gold neatline
  - 20 canonical speech-synced editorial captions (mobile-safe, light parchment, dark twilight, and archival dark)
"""

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_DIR = REPO_ROOT / "video-studio"
EP11_DIR = STUDIO_DIR / "episodes" / "11-caroline-herschel-comets"
OVERLAYS_DIR = EP11_DIR / "edit" / "overlays"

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
            if c_idx == 0 or ch.isdigit() or ch in ("·", "–", "-"):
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


def render_hook_banner(line1: str, line2: str, line3: str = "") -> Image.Image:
    """
    2x-supersampled bold viral Frame-1 editorial hook plaque:
    `ONLY 4'3" TALL` / `THE FIRST WOMAN` / `PAID TO HUNT COMETS`
    in sunlit archival parchment + brushed gold double bezel.
    """
    S = 2
    CW, CH = 800, 276 if line3 else 228
    cw, ch = CW * S, CH * S

    x0, y0 = int(26 * S), int(22 * S)
    x1, y1 = cw - int(26 * S), ch - int(22 * S)
    cx = cw // 2
    rad = int(24 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(11 * S), x1 + int(6 * S), y1 + int(11 * S)],
        radius=rad,
        fill=(46, 36, 33, 68),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit warm parchment archival card + double gold bezel
    card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(250, 243, 230, 248))
    cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 255), width=int(3.0 * S))
    cd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
        radius=rad - int(5 * S),
        outline=(46, 36, 33, 72),
        width=int(1.2 * S),
    )

    sr = int(2.8 * S)
    for sx in (x0 + int(18 * S), x1 - int(18 * S)):
        for sy in (y0 + int(18 * S), y1 - int(18 * S)):
            cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 240))

    f1 = load_sans(int(48 * S), bold=True)
    f2 = load_sans(int(44 * S), bold=True)
    f3 = load_sans(int(46 * S), bold=True)

    max_w = (x1 - x0) - int(72 * S)
    if cd.textlength(line3, font=f3) > max_w:
        f3 = load_sans(int(42 * S), bold=True)

    # Line 1: ONLY 4'3" TALL (espresso bold + flanking brass rules)
    w1 = cd.textlength(line1, font=f1)
    bb1 = cd.textbbox((0, 0), line1, font=f1)
    h1 = bb1[3] - bb1[1]
    l1_cy = y0 + int(50 * S)
    cd.text((cx - w1 / 2.0, l1_cy - h1 / 2.0 - bb1[1]), line1, font=f1, fill=(46, 36, 33, 255))

    gap = int(w1 / 2.0 + 24 * S)
    if cx - gap > x0 + int(44 * S):
        cd.line([(x0 + int(44 * S), l1_cy), (cx - gap, l1_cy)], fill=(198, 160, 78, 210), width=int(2.0 * S))
        cd.line([(cx + gap, l1_cy), (x1 - int(44 * S), l1_cy)], fill=(198, 160, 78, 210), width=int(2.0 * S))
        dr = int(4.5 * S)
        for dx in (cx - gap + int(10 * S), cx + gap - int(10 * S)):
            cd.polygon([(dx, l1_cy - dr), (dx + dr, l1_cy), (dx, l1_cy + dr), (dx - dr, l1_cy)], fill=(198, 160, 78, 245))

    # Thin gold divider rule beneath Line 1
    div_y = y0 + int(88 * S)
    cd.line([(x0 + int(56 * S), div_y), (x1 - int(56 * S), div_y)], fill=(198, 160, 78, 135), width=int(1.2 * S))

    if line3:
        w2 = cd.textlength(line2, font=f2)
        bb2 = cd.textbbox((0, 0), line2, font=f2)
        h2 = bb2[3] - bb2[1]
        cd.text((cx - w2 / 2.0, y0 + int(124 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=(198, 82, 62, 255))

        w3 = cd.textlength(line3, font=f3)
        bb3 = cd.textbbox((0, 0), line3, font=f3)
        h3 = bb3[3] - bb3[1]
        cd.text((cx - w3 / 2.0, y0 + int(178 * S) - h3 / 2.0 - bb3[1]), line3, font=f3, fill=(198, 82, 62, 255))
    else:
        w2 = cd.textlength(line2, font=f2)
        bb2 = cd.textbbox((0, 0), line2, font=f2)
        h2 = bb2[3] - bb2[1]
        cd.text((cx - w2 / 2.0, y0 + int(126 * S) - h2 / 2.0 - bb2[1]), line2, font=f2, fill=(198, 82, 62, 255))

    canvas.alpha_composite(card)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_height_ruler_card(baseline_y: int, caroline_top_y: int, px_per_inch: float, center_xy: tuple) -> Image.Image:
    """
    2x-supersampled sleek archival vertical brass height scale (`4'3"` vs `6'0"` tick scale)
    mathematically aligned to Caroline Herschel's cutout height on Beat 01a so viewers
    immediately *feel* her 4'3" stature in the first 2 seconds.
    """
    S = 2
    CW, CH = 240, 1080
    cw, ch = CW * S, CH * S

    # Map global y -> local card y
    card_top_global_y = center_xy[1] - CH / 2.0

    def gy(val_y: float) -> float:
        return (val_y - card_top_global_y) * S

    y_6ft = gy(baseline_y - 72.0 * px_per_inch)
    y_4ft3 = gy(caroline_top_y)
    y_0ft = gy(baseline_y)

    bar_x0 = int(26 * S)
    bar_x1 = int(146 * S)
    bar_y0 = int(y_6ft - 34 * S)
    bar_y1 = int(y_0ft + 18 * S)
    rad = int(16 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast drop shadow behind brass ruler strip
    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [bar_x0 + int(5 * S), bar_y0 + int(8 * S), bar_x1 + int(5 * S), bar_y1 + int(8 * S)],
        radius=rad,
        fill=(38, 28, 22, 68),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=9 * S))
    canvas.alpha_composite(shadow)

    # 2. Sunlit archival parchment & brushed brass vertical surveyor's rule
    ruler = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ruler)
    rd.rounded_rectangle([bar_x0, bar_y0, bar_x1, bar_y1], radius=rad, fill=(250, 243, 230, 248))
    # Opaque warm honey-parchment fill from 0'0" up to 4'3" highlighting Caroline's actual height!
    rd.rectangle([bar_x0 + int(4 * S), int(y_4ft3), bar_x1 - int(4 * S), int(y_0ft)], fill=(244, 227, 192, 248))
    rd.rounded_rectangle([bar_x0, bar_y0, bar_x1, bar_y1], radius=rad, outline=(196, 156, 74, 255), width=int(2.6 * S))
    rd.rounded_rectangle(
        [bar_x0 + int(4 * S), bar_y0 + int(4 * S), bar_x1 - int(4 * S), bar_y1 - int(4 * S)],
        radius=rad - int(3 * S),
        outline=(46, 36, 33, 62),
        width=int(1.0 * S),
    )

    # 3. Precision engraved foot & 3-inch ticks (0'0" .. 6'0")
    f_tick = load_sans(int(21 * S), bold=True)
    f_badge = load_sans(int(26 * S), bold=True)
    f_6ft = load_sans(int(23 * S), bold=True)

    for inch in range(0, 73, 3):
        ty = gy(baseline_y - inch * px_per_inch)
        is_foot = (inch % 12 == 0)
        is_half = (inch % 6 == 0) and not is_foot
        tick_len = int(28 * S) if is_foot else (int(18 * S) if is_half else int(11 * S))
        t_col = (46, 36, 33, 220) if is_foot else (128, 98, 62, 175)
        t_w = int(2.2 * S) if is_foot else int(1.3 * S)
        rd.line([(bar_x1 - int(6 * S) - tick_len, ty), (bar_x1 - int(6 * S), ty)], fill=t_col, width=t_w)

        if is_foot and inch in (12, 24, 36, 48, 60):
            ft = inch // 12
            lbl = f"{ft}'0\""
            # Skip 4'0" label overlap with prominent 4'3" badge right above it
            if ft == 4:
                continue
            bb = rd.textbbox((0, 0), lbl, font=f_tick)
            th = bb[3] - bb[1]
            rd.text((bar_x0 + int(14 * S), ty - th / 2.0 - bb[1]), lbl, font=f_tick, fill=(88, 68, 54, 225))

    # 4. Prominent `6'0"` reference marker at top of scale
    rd.line([(bar_x0 + int(8 * S), y_6ft), (bar_x1 + int(34 * S), y_6ft)], fill=(96, 74, 60, 210), width=int(2.2 * S))
    lbl6 = "6'0\""
    bb6 = rd.textbbox((0, 0), lbl6, font=f_6ft)
    h6 = bb6[3] - bb6[1]
    rd.rounded_rectangle(
        [bar_x0 + int(10 * S), y_6ft - int(18 * S), bar_x0 + int(82 * S), y_6ft + int(16 * S)],
        radius=int(8 * S),
        fill=(70, 56, 48, 232),
    )
    w6 = rd.textlength(lbl6, font=f_6ft)
    rd.text((bar_x0 + int(46 * S) - w6 / 2.0, y_6ft - int(1 * S) - h6 / 2.0 - bb6[1]), lbl6, font=f_6ft, fill=(250, 243, 230, 255))

    # 5. Bold vermilion-terracotta & gold `4'3"` callout arrow + sightline pointing straight to Caroline's head!
    # Dashed horizontal sightline extending right toward Caroline's bonnet
    dash_x = bar_x1 + int(10 * S)
    while dash_x < cw - int(8 * S):
        rd.line([(dash_x, y_4ft3), (min(dash_x + int(10 * S), cw - int(8 * S)), y_4ft3)], fill=(202, 82, 62, 245), width=int(2.6 * S))
        dash_x += int(17 * S)
    # Crisp arrowhead pointing right at Caroline's top of head
    ax = cw - int(6 * S)
    rd.polygon(
        [(ax, y_4ft3), (ax - int(12 * S), y_4ft3 - int(7 * S)), (ax - int(12 * S), y_4ft3 + int(7 * S))],
        fill=(202, 82, 62, 255),
    )

    # Prominent vermilion-gold `4'3"` pill badge straddling the 4'3" line
    b_x0, b_x1 = bar_x0 + int(6 * S), bar_x1 + int(12 * S)
    b_y0, b_y1 = int(y_4ft3 - 24 * S), int(y_4ft3 + 24 * S)
    rd.rounded_rectangle([b_x0, b_y0, b_x1, b_y1], radius=int(12 * S), fill=(202, 82, 62, 252), outline=(248, 224, 162, 255), width=int(2.2 * S))
    lbl43 = "4'3\""
    w43 = rd.textlength(lbl43, font=f_badge)
    bb43 = rd.textbbox((0, 0), lbl43, font=f_badge)
    h43 = bb43[3] - bb43[1]
    rd.text(((b_x0 + b_x1) / 2.0 - w43 / 2.0, (b_y0 + b_y1) / 2.0 - h43 / 2.0 - bb43[1]), lbl43, font=f_badge, fill=(255, 250, 240, 255))

    # Subtle `0'0"` ground tick baseline
    rd.line([(bar_x0 + int(10 * S), y_0ft), (bar_x1 + int(28 * S), y_0ft)], fill=(196, 156, 74, 215), width=int(2.0 * S))

    canvas.alpha_composite(ruler)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_explainer_card(
    image_src: Path,
    title: str,
    subtitle: str,
    kind: str = "parchment_card",
    width_px: int = 560,
    height_px: int = 585,
) -> Image.Image:
    """
    2x-supersampled tactile explainer pop-in:
      - `parchment_card`: Clean sunlit archival parchment frame + brushed-gold double bezel + optical cutaway diagram + bottom title band (Comet Sweeper!)
      - `floating_crest`: Transparent royal wax seal & gold coins illustration with soft luminous cast shadow + compact dark-gold archival ribbon underneath (Royal Pension!)
    """
    S = 2
    CW, CH = int(width_px), int(height_px)
    cw, ch = CW * S, CH * S
    cx = cw // 2
    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    src = Image.open(image_src).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)

    if kind == "parchment_card":
        x0, y0 = int(22 * S), int(20 * S)
        x1, y1 = cw - int(22 * S), ch - int(22 * S)
        rad = int(24 * S)

        # Warm paper drop shadow
        shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.rounded_rectangle(
            [x0 + int(7 * S), y0 + int(12 * S), x1 + int(7 * S), y1 + int(12 * S)],
            radius=rad,
            fill=(42, 30, 24, 72),
        )
        shadow = shadow.filter(ImageFilter.GaussianBlur(radius=13 * S))
        canvas.alpha_composite(shadow)

        # Parchment card backing + radial warm ivory glow
        card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        cd = ImageDraw.Draw(card)
        cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(251, 245, 233, 248))
        cd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(198, 160, 78, 255), width=int(2.8 * S))
        cd.rounded_rectangle(
            [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
            radius=rad - int(5 * S),
            outline=(46, 36, 33, 68),
            width=int(1.2 * S),
        )
        sr = int(2.8 * S)
        for sx in (x0 + int(18 * S), x1 - int(18 * S)):
            for sy in (y0 + int(18 * S), y1 - int(18 * S)):
                cd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(198, 160, 78, 235))

        # Fit cutaway diagram cleanly in upper 76% of card
        label_band_h = int(116 * S)
        avail_w = (x1 - x0) - int(56 * S)
        avail_h = (y1 - y0) - label_band_h - int(28 * S)
        scale = min(avail_w / float(src.width), avail_h / float(src.height))
        dw = max(2, int(round(src.width * scale)))
        dh = max(2, int(round(src.height * scale)))
        diag = src.resize((dw, dh), Image.Resampling.LANCZOS)
        dx = cx - dw // 2
        dy = y0 + int(20 * S) + (avail_h - dh) // 2
        card.alpha_composite(diag, (dx, dy))

        # Gold hairline divider above title band
        div_y = y1 - label_band_h + int(6 * S)
        cd.line([(x0 + int(42 * S), div_y), (cx - int(12 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.4 * S))
        cd.line([(cx + int(12 * S), div_y), (x1 - int(42 * S), div_y)], fill=(198, 160, 78, 195), width=int(1.4 * S))
        dr = int(4.2 * S)
        cd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(198, 160, 78, 245))

        # Title + subtitle
        draw_small_caps_text(
            cd,
            center_x=cx,
            center_y=div_y + int(34 * S),
            label=title,
            font_path=FONT_SERIF,
            cap_size=int(30.0 * S),
            sc_size=int(24.0 * S),
            color=(46, 36, 33, 255),
            tracking=1.5 * S,
            bold_stroke=1,
        )
        f_sub = load_serif(int(24.5 * S), italic=True)
        sw = cd.textlength(subtitle, font=f_sub)
        sb = cd.textbbox((0, 0), subtitle, font=f_sub)
        sh = sb[3] - sb[1]
        cd.text((cx - sw / 2.0, div_y + int(76 * S) - sh / 2.0 - sb[1]), subtitle, font=f_sub, fill=(104, 78, 62, 255))

        canvas.alpha_composite(card)
        return canvas.resize((CW, CH), Image.Resampling.LANCZOS)

    else:
        # `floating_crest`: transparent Royal Wax Seal & Coins with soft golden rim glow + dark archival pill underneath
        pill_h = int(78 * S)
        avail_w = cw - int(36 * S)
        avail_h = ch - pill_h - int(28 * S)
        scale = min(avail_w / float(src.width), avail_h / float(src.height))
        dw = max(2, int(round(src.width * scale)))
        dh = max(2, int(round(src.height * scale)))
        crest = src.resize((dw, dh), Image.Resampling.LANCZOS)

        cx_pos = cx - dw // 2
        cy_pos = int(14 * S) + (avail_h - dh) // 2

        # Soft warm candle-gold aura behind wax seal so it pops crisply off the twilight indigo Star-Dome!
        glow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        a_mask = crest.split()[3]
        glow_tint = Image.new("RGBA", crest.size, (245, 206, 118, 0))
        glow_tint.putalpha(a_mask.point(lambda p: int(p * 0.42)))
        glow.alpha_composite(glow_tint, (cx_pos, cy_pos))
        glow = glow.filter(ImageFilter.GaussianBlur(radius=16 * S))
        canvas.alpha_composite(glow)

        canvas.alpha_composite(crest, (cx_pos, cy_pos))

        # Sleek twilight-gold archival nameplate pill directly underneath
        pw = int(312 * S)
        px0 = cx - pw // 2
        px1 = cx + pw // 2
        py0 = ch - pill_h - int(6 * S)
        py1 = ch - int(8 * S)
        prad = int(16 * S)

        pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        pd = ImageDraw.Draw(pill)
        pd.rounded_rectangle([px0, py0, px1, py1], radius=prad, fill=(14, 26, 42, 236))
        pd.rounded_rectangle([px0, py0, px1, py1], radius=prad, outline=(228, 194, 112, 250), width=int(2.2 * S))
        pd.rounded_rectangle(
            [px0 + int(4 * S), py0 + int(4 * S), px1 - int(4 * S), py1 - int(4 * S)],
            radius=prad - int(3 * S),
            outline=(128, 224, 255, 95),
            width=int(1.0 * S),
        )
        draw_small_caps_text(
            pd,
            center_x=cx,
            center_y=py0 + int(24 * S),
            label=title,
            font_path=FONT_SERIF,
            cap_size=int(23.5 * S),
            sc_size=int(19.0 * S),
            color=(250, 243, 230, 255),
            tracking=1.2 * S,
            bold_stroke=1,
        )
        f_sub = load_serif(int(19.5 * S), italic=True)
        sw = pd.textlength(subtitle, font=f_sub)
        sb = pd.textbbox((0, 0), subtitle, font=f_sub)
        sh = sb[3] - sb[1]
        pd.text((cx - sw / 2.0, py0 + int(53 * S) - sh / 2.0 - sb[1]), subtitle, font=f_sub, fill=(242, 208, 126, 255))

        canvas.alpha_composite(pill)
        return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_archival_title_tag(title: str, era: str, style: str = "light", width_px: int = 480) -> Image.Image:
    """
    2x-supersampled tactile archival specimen title tag:
      - `light`: sunlit cream parchment card + brushed gold double bezel
      - `twilight`: deep midnight-indigo translucent archival plaque + champagne gold bezel
    """
    S = 2
    CW, CH = int(width_px), 152
    cw, ch = CW * S, CH * S

    x0, y0 = int(20 * S), int(20 * S)
    x1, y1 = cw - int(20 * S), ch - int(20 * S)
    cx = cw // 2
    rad = int(18 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    if style == "twilight":
        shad_col = (4, 10, 20, 128)
        bg_col = (15, 29, 48, 232)
        outer_rim = (224, 192, 114, 245)
        inner_rim = (128, 224, 255, 110)
        stud_col = (224, 192, 114, 235)
        title_col = (250, 244, 232, 255)
        div_col = (128, 224, 255, 195)
        dia_col = (232, 200, 118, 245)
        era_col = (196, 228, 248, 255)
    else:
        shad_col = (46, 36, 33, 56)
        bg_col = (250, 243, 230, 246)
        outer_rim = (198, 160, 78, 245)
        inner_rim = (46, 36, 33, 66)
        stud_col = (198, 160, 78, 225)
        title_col = (46, 36, 33, 255)
        div_col = (198, 160, 78, 185)
        dia_col = (198, 160, 78, 240)
        era_col = (102, 78, 64, 255)

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(9 * S), x1 + int(5 * S), y1 + int(9 * S)],
        radius=rad,
        fill=shad_col,
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=10 * S))
    canvas.alpha_composite(shadow)

    plaque = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=bg_col)
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=outer_rim, width=int(2.4 * S))
    pd.rounded_rectangle(
        [x0 + int(5 * S), y0 + int(5 * S), x1 - int(5 * S), y1 - int(5 * S)],
        radius=rad - int(4 * S),
        outline=inner_rim,
        width=int(1.0 * S),
    )

    sr = int(2.3 * S)
    for sx in (x0 + int(14 * S), x1 - int(14 * S)):
        for sy in (y0 + int(14 * S), y1 - int(14 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=stud_col)

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(39 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int(28.5 * S),
        sc_size=int(22.5 * S),
        color=title_col,
        tracking=1.4 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(68 * S)
    pd.line([(cx - int(115 * S), div_y), (cx - int(10 * S), div_y)], fill=div_col, width=int(1.3 * S))
    pd.line([(cx + int(10 * S), div_y), (cx + int(115 * S), div_y)], fill=div_col, width=int(1.3 * S))
    dr = int(4.0 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=dia_col)

    f_era = load_serif(int(23.5 * S), italic=True)
    ew = pd.textlength(era, font=f_era)
    if ew > (x1 - x0) - int(44 * S):
        f_era = load_serif(int(20.5 * S), italic=True)
        ew = pd.textlength(era, font=f_era)
    eb = pd.textbbox((0, 0), era, font=f_era)
    eh = eb[3] - eb[1]
    pd.text(
        (cx - ew / 2.0, y0 + int(91 * S) - eh / 2.0 - eb[1]),
        era,
        font=f_era,
        fill=era_col,
    )

    canvas.alpha_composite(plaque)
    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def render_medallion_card(
    portrait_path: Path,
    name: str,
    era: str,
    bg_tint_outer: tuple,
    portrait_scale: float = 1.02,
    portrait_y_offset: float = 6.0,
    portrait_x_offset: float = 0.0,
) -> Image.Image:
    """
    2x-supersampled tactile cut-paper archival portrait medallion card
    (brushed-brass double bezel + cream nameplate pill underneath),
    Lanczos-downsampled to 440x485 px RGBA.
    """
    S = 2
    CW, CH = 440, 485
    cw, ch = CW * S, CH * S

    cx = cw // 2
    cy = int(196 * S)
    r_paper = int(152 * S)
    r_brass_outer = int(142 * S)
    r_brass_inner = int(135 * S)
    r_aperture = int(133 * S)

    pill_w = int(386 * S)
    pill_h = int(58 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(364 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(15 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    shadow = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    off_x, off_y = int(7 * S), int(12 * S)
    sd.ellipse(
        [cx - r_paper + off_x, cy - r_paper + off_y, cx + r_paper + off_x, cy + r_paper + off_y],
        fill=(46, 36, 33, 66),
    )
    sd.rounded_rectangle(
        [pill_x0 + int(5 * S), pill_y0 + int(9 * S), pill_x1 + int(5 * S), pill_y1 + int(9 * S)],
        radius=pill_rad,
        fill=(46, 36, 33, 58),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=12 * S))
    canvas.alpha_composite(shadow)

    base_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    bd = ImageDraw.Draw(base_layer)
    bd.ellipse([cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper], fill=(250, 243, 230, 255))
    bd.ellipse(
        [cx - r_paper, cy - r_paper, cx + r_paper, cy + r_paper],
        outline=(46, 36, 33, 130),
        width=int(2 * S),
    )
    canvas.alpha_composite(base_layer)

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

    src = Image.open(portrait_path).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)
    target_h = int(r_aperture * 1.96 * portrait_scale)
    ratio = target_h / src.height
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(12 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    p_arr = np.array(port_layer)
    p_arr[..., 3] = ((p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0))).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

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
    r_stud = int(147.0 * S)
    sr = int(2.5 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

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
        cap_size=int(23.5 * S),
        sc_size=int(19.5 * S),
        color=(46, 36, 33, 255),
        era=era,
        era_size=int(19.5 * S),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=0.9 * S,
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
        hi_col = (128, 228, 255, 255)
    elif theme == "archival_dark":
        shadow_col = (0, 0, 0, 150)
        bg_col = (28, 26, 23, 246)
        border_col = (212, 184, 122, 195)
        base_col = (246, 239, 226, 255)
        hi_col = (238, 196, 112, 255)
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


def render_finale_archival_header(out_path: Path, title: str, subtitle: str) -> Path:
    """
    Museum-grade opaque archival top header plaque + delicate warm-brass double hairline neatline
    for Beat 08 over `heavens_b2r_ep11_archival_stars_clean.mp4` (`Archival 1850`, pure stars,
    intact circular borders from y=485..1435). Centered cleanly in open top space (y=148..296),
    ZERO ad CTA and ZERO overlap with NORTH HORIZON.
    """
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Delicate archival brass double hairline outer frame
    gold_outer = (212, 184, 124, 150)
    gold_inner = (212, 184, 124, 82)
    draw.rectangle([38, 46, W - 38, H - 46], outline=gold_outer, width=2)
    draw.rectangle([48, 56, W - 48, H - 56], outline=gold_inner, width=1)

    # 2x-supersampled opaque warm-parchment archival top header plaque matching Archival 1850 engraving plate!
    S = 2
    PW, PH = 560, 152
    pw, ph = PW * S, PH * S
    plaque = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    pd = ImageDraw.Draw(plaque)

    x0, y0 = int(16 * S), int(14 * S)
    x1, y1 = pw - int(16 * S), ph - int(14 * S)
    cx = pw // 2
    rad = int(16 * S)

    # Opaque warm archival parchment fill (alpha=255) + double antique brass bezel
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, fill=(244, 236, 220, 255))
    pd.rounded_rectangle([x0, y0, x1, y1], radius=rad, outline=(196, 158, 80, 255), width=int(2.6 * S))
    pd.rounded_rectangle(
        [x0 + int(6 * S), y0 + int(6 * S), x1 - int(6 * S), y1 - int(6 * S)],
        radius=rad - int(4 * S),
        outline=(44, 34, 28, 90),
        width=int(1.2 * S),
    )

    sr = int(2.4 * S)
    for sx in (x0 + int(15 * S), x1 - int(15 * S)):
        for sy in (y0 + int(15 * S), y1 - int(15 * S)):
            pd.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(196, 158, 80, 240))

    draw_small_caps_text(
        pd,
        center_x=cx,
        center_y=y0 + int(42 * S),
        label=title,
        font_path=FONT_SERIF,
        cap_size=int(31.0 * S),
        sc_size=int(24.5 * S),
        color=(36, 28, 24, 255),
        tracking=1.8 * S,
        bold_stroke=1,
    )

    div_y = y0 + int(73 * S)
    pd.line([(cx - int(145 * S), div_y), (cx - int(12 * S), div_y)], fill=(196, 158, 80, 200), width=int(1.4 * S))
    pd.line([(cx + int(12 * S), div_y), (cx + int(145 * S), div_y)], fill=(196, 158, 80, 200), width=int(1.4 * S))
    dr = int(4.2 * S)
    pd.polygon([(cx, div_y - dr), (cx + dr, div_y), (cx, div_y + dr), (cx - dr, div_y)], fill=(196, 158, 80, 245))

    f_sub = load_serif(int(23.5 * S), italic=True)
    sw = pd.textlength(subtitle, font=f_sub)
    sb = pd.textbbox((0, 0), subtitle, font=f_sub)
    sh = sb[3] - sb[1]
    pd.text((cx - sw / 2.0, y0 + int(98 * S) - sh / 2.0 - sb[1]), subtitle, font=f_sub, fill=(88, 66, 52, 255))

    plaque_ds = plaque.resize((PW, PH), Image.Resampling.LANCZOS)
    img.alpha_composite(plaque_ds, ((W - PW) // 2, 165))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path)
    return out_path


def build_all_ep11_overlays(tl: dict) -> dict:
    """
    Build all animated pop-in cards (viral hook banner, vertical brass height ruler,
    Comet Sweeper diagram card, Royal Pension wax seal & coins pop-in, 3 archival plaques,
    William Herschel medallion), opaque Archival 1850 finale header, and 20 speech-synced captions.
    Returns `cards_info`: dict mapping overlay_id -> (card_rgba_image, (cx, cy)).
    """
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)
    cards_info = {}

    for hb in tl["overlays"]["hook_banners"]:
        hid = hb["id"]
        card = render_hook_banner(hb["line1"], hb["line2"], hb.get("line3", ""))
        cx, cy = hb["center_xy"]
        cards_info[hid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / hb["resting_overlay_png"])

    for hr in tl["overlays"].get("height_rulers", []):
        rid = hr["id"]
        cx, cy = hr["center_xy"]
        card = render_height_ruler_card(
            baseline_y=hr["baseline_y"],
            caroline_top_y=hr["caroline_top_y"],
            px_per_inch=hr["px_per_inch"],
            center_xy=(cx, cy),
        )
        cards_info[rid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / hr["resting_overlay_png"])

    for ep in tl["overlays"].get("explainer_popins", []):
        eid = ep["id"]
        card = render_explainer_card(
            image_src=STUDIO_DIR / ep["image_src"],
            title=ep["title"],
            subtitle=ep["subtitle"],
            kind=ep.get("kind", "parchment_card"),
            width_px=ep.get("width_px", 560),
            height_px=ep.get("height_px", 585),
        )
        cx, cy = ep["center_xy"]
        cards_info[eid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / ep["resting_overlay_png"])

    for tt in tl["overlays"]["title_tags"]:
        tid = tt["id"]
        card = render_archival_title_tag(
            title=tt["title"],
            era=tt["era"],
            style=tt.get("style", "light"),
            width_px=tt.get("width_px", 480),
        )
        cx, cy = tt["center_xy"]
        cards_info[tid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / tt["resting_overlay_png"])

    for med in tl["overlays"]["medallions"]:
        mid = med["id"]
        card = render_medallion_card(
            portrait_path=STUDIO_DIR / med["portrait_src"],
            name=med["name"],
            era=med["era"],
            bg_tint_outer=tuple(med["bg_tint_outer"]),
            portrait_scale=1.02,
            portrait_y_offset=6.0,
        )
        cx, cy = med["center_xy"]
        cards_info[mid] = (card, (cx, cy))
        full = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        full.alpha_composite(card, (cx - card.width // 2, cy - card.height // 2))
        full.save(STUDIO_DIR / med["resting_overlay_png"])

    fw = tl["overlays"]["finale_watermark"]
    render_finale_archival_header(STUDIO_DIR / fw["png"], fw["title"], fw["subtitle"])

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
    tl = json.loads((EP11_DIR / "timeline.json").read_text())
    cards = build_all_ep11_overlays(tl)
    print(f"Built {len(cards)} animated overlays, {len(tl['overlays']['captions'])} captions, and Archival 1850 finale header.")
