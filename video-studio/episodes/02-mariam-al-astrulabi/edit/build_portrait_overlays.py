#!/usr/bin/env python3
"""
Build tactile archival medallion pop-in cards for Hipparchus & Hypatia
matching Pathfindr Celestial Story Studio's sunlit watercolor & cut-paper diorama DNA.
Outputs:
  - edit/overlays/pop_hipparchus.png (1080x1920 RGBA resting overlay)
  - edit/overlays/pop_hypatia.png    (1080x1920 RGBA resting overlay)
Also exposes `render_medallion_card(...)` returning a compact 2x-supersampled RGBA card
and its target center (cx, cy) for silky spring pop-in animation in assemble_ep02_v3.py.
"""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
EP2_DIR = REPO_ROOT / "video-studio" / "episodes" / "02-mariam-al-astrulabi"
LOOKDEV_DIR = EP2_DIR / "lookdev"
OVERLAYS_DIR = EP2_DIR / "edit" / "overlays"
FONT_SERIF = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SERIF_ITALIC = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond-Italic.ttf"

W, H = 1080, 1920


def draw_small_caps_line(
    draw: ImageDraw.ImageDraw,
    center_x: float,
    center_y: float,
    name: str,
    era: str,
    font_path: Path,
    cap_size: int,
    sc_size: int,
    era_size: int,
    name_color: tuple,
    era_color: tuple,
    dot_color: tuple,
    tracking: float = 2.0,
    bold_stroke: int = 1,
):
    """Render museum-grade small-caps: e.g. 'HIPPARCHUS · c. 150 BCE' centered on (center_x, center_y)."""
    f_cap = ImageFont.truetype(str(font_path), cap_size)
    f_sc = ImageFont.truetype(str(font_path), sc_size)
    f_era = ImageFont.truetype(str(font_path), era_size)

    # Measure baseline offsets via anchor 'H' and '0' so all tokens share exact typographic baseline
    bb_cap = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    bb_sc = draw.textbbox((0, 0), "H", font=f_sc, stroke_width=bold_stroke)
    bb_era = draw.textbbox((0, 0), "0", font=f_era, stroke_width=0)
    sc_nudge = bb_cap[3] - bb_sc[3]
    era_nudge = bb_cap[3] - bb_era[3]
    dot_nudge = int(round((bb_cap[1] + bb_cap[3]) / 2.0 - (draw.textbbox((0, 0), "·", font=f_era)[1] + draw.textbbox((0, 0), "·", font=f_era)[3]) / 2.0))

    # Build glyph tokens: (char, font, color, stroke, y_nudge)
    tokens = []
    for idx, ch in enumerate(name):
        if idx == 0:
            tokens.append((ch.upper(), f_cap, name_color, bold_stroke, 0))
        else:
            tokens.append((ch.upper(), f_sc, name_color, bold_stroke, sc_nudge))

    # Subtle separator dot
    tokens.append(("  ·  ", f_era, dot_color, 1, dot_nudge))

    # Era text (keep 'c.' lowercase, 'BCE'/'CE' crisp small caps, all baseline-locked)
    for ch in era:
        if ch.isalpha() and ch.isupper():
            tokens.append((ch, f_sc, era_color, 0, sc_nudge))
        else:
            tokens.append((ch, f_era, era_color, 0, era_nudge))

    # Measure total width
    widths = []
    for text, fnt, _, st, _ in tokens:
        bb = draw.textbbox((0, 0), text, font=fnt, stroke_width=st)
        w = bb[2] - bb[0]
        widths.append(w)

    total_w = sum(widths) + tracking * (len(tokens) - 1)
    x = center_x - total_w / 2.0

    # Measure cap baseline height to vertically center cleanly
    bb_ref = draw.textbbox((0, 0), "H", font=f_cap, stroke_width=bold_stroke)
    ref_h = bb_ref[3] - bb_ref[1]
    y_top = center_y - ref_h / 2.0 - bb_ref[1]

    for (text, fnt, col, st, y_nudge), w in zip(tokens, widths):
        draw.text((x, y_top + y_nudge), text, font=fnt, fill=col, stroke_width=st, stroke_fill=col)
        x += w + tracking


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
    Render a 2x-supersampled tactile cut-paper archival medallion card,
    then Lanczos-downsample to 440x500 px RGBA (centered visible footprint ~360x420 px).
    """
    S = 2  # 2x supersampling
    CW, CH = 440, 500
    cw, ch = CW * S, CH * S

    # Medallion circle center inside local card canvas
    cx = cw // 2
    cy = int(202 * S)
    r_paper = int(156 * S)
    r_brass_outer = int(145 * S)
    r_brass_inner = int(138 * S)
    r_aperture = int(136 * S)

    # Pill nameplate below medallion (overlapping outer shadow slightly, cleanly under brass rim)
    pill_w = int(360 * S)
    pill_h = int(60 * S)
    pill_x0 = cx - pill_w // 2
    pill_y0 = int(372 * S)
    pill_x1 = cx + pill_w // 2
    pill_y1 = pill_y0 + pill_h
    pill_rad = int(16 * S)

    canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))

    # 1. Warm cast paper drop shadow (matching sunlit Beat 02 paper-craft clouds)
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
    # Subtle soft warm outer ink contour matching Beat 02 linework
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
    # Soft recessed vignette along inner rim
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
    # Fit bust comfortably into diameter = 2 * r_aperture
    target_h = int(r_aperture * 1.92 * portrait_scale)
    ratio = target_h / src.height
    target_w = int(round(src.width * ratio))
    src_resized = src.resize((target_w, target_h), Image.Resampling.LANCZOS)

    port_layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    px = int(round(cx - target_w / 2.0 + portrait_x_offset * S))
    py = int(round(cy - r_aperture + int(16 * S) + portrait_y_offset * S))
    port_layer.alpha_composite(src_resized, (px, py))

    # Intersect portrait alpha with anti-aliased circular aperture mask
    p_arr = np.array(port_layer)
    p_arr[..., 3] = ((p_arr[..., 3].astype(np.float32) * (alpha_ap.astype(np.float32) / 255.0))).astype(np.uint8)
    canvas.alpha_composite(Image.fromarray(p_arr, mode="RGBA"))

    # 5. Engraved champagne brushed-brass double bezel + 4 subtle compass pips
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
    # Tiny cardinal brass studs at N/E/S/W between paper edge and brass bezel
    r_stud = int(150.5 * S)
    sr = int(2.6 * S)
    for dx, dy in [(0, -r_stud), (r_stud, 0), (0, r_stud), (-r_stud, 0)]:
        bzd.ellipse([cx + dx - sr, cy + dy - sr, cx + dx + sr, cy + dy + sr], fill=(198, 160, 78, 240))
    canvas.alpha_composite(bezel)

    # 6. Archival cream nameplate pill directly underneath
    pill = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle([pill_x0, pill_y0, pill_x1, pill_y1], radius=pill_rad, fill=(250, 243, 230, 248))
    # Outer brass + subtle espresso double trim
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

    draw_small_caps_line(
        pd,
        center_x=cx,
        center_y=(pill_y0 + pill_y1) / 2.0,
        name=name,
        era=era,
        font_path=FONT_SERIF,
        cap_size=int(27 * S),
        sc_size=int(22.5 * S),
        era_size=int(22.5 * S),
        name_color=(46, 36, 33, 255),
        era_color=(96, 76, 66, 255),
        dot_color=(196, 152, 70, 255),
        tracking=1.1 * S,
        bold_stroke=1,
    )
    canvas.alpha_composite(pill)

    return canvas.resize((CW, CH), Image.Resampling.LANCZOS)


def build_all_portrait_overlays():
    OVERLAYS_DIR.mkdir(parents=True, exist_ok=True)

    hipp_card = render_medallion_card(
        LOOKDEV_DIR / "portrait_hipparchus.png",
        name="Hipparchus",
        era="c. 150 BCE",
        bg_tint_outer=(228, 236, 224),  # Soft sage-parchment halo
        portrait_scale=1.15,
        portrait_y_offset=-10.0,
        portrait_x_offset=3.0,
    )
    hypa_card = render_medallion_card(
        LOOKDEV_DIR / "portrait_hypatia.png",
        name="Hypatia",
        era="c. 400 CE",
        bg_tint_outer=(246, 229, 220),  # Soft shell-blush parchment halo
        portrait_scale=1.14,
        portrait_y_offset=-11.0,
        portrait_x_offset=-3.0,
    )

    # Position centers so visible medallion+pill spans x≈110..470, y≈220..640 (left)
    # and x≈610..970, y≈220..640 (right)
    hipp_center = (290, 428)
    hypa_center = (790, 428)

    full_hipp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full_hipp.alpha_composite(hipp_card, (hipp_center[0] - hipp_card.width // 2, hipp_center[1] - hipp_card.height // 2))
    hipp_out = OVERLAYS_DIR / "pop_hipparchus.png"
    full_hipp.save(hipp_out)

    full_hypa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    full_hypa.alpha_composite(hypa_card, (hypa_center[0] - hypa_card.width // 2, hypa_center[1] - hypa_card.height // 2))
    hypa_out = OVERLAYS_DIR / "pop_hypatia.png"
    full_hypa.save(hypa_out)

    print("Saved:", hipp_out, hypa_out)
    return (hipp_card, hipp_center, hipp_out), (hypa_card, hypa_center, hypa_out)


if __name__ == "__main__":
    (hc, hpos, _), (yc, ypos, _) = build_all_portrait_overlays()
    # Composite preview onto Beat 02 frame to inspect visually!
    bg_path = Path("/Users/bradleyarakaki/.gemini/antigravity/brain/dd1ff98e-c8b7-40f6-a415-9f37699989f7/scratch/beat02_t14p1.png")
    if bg_path.exists():
        bg = Image.open(bg_path).convert("RGBA").resize((W, H), Image.Resampling.LANCZOS)
        bg.alpha_composite(hc, (hpos[0] - hc.width // 2, hpos[1] - hc.height // 2))
        bg.alpha_composite(yc, (ypos[0] - yc.width // 2, ypos[1] - yc.height // 2))
        cap = OVERLAYS_DIR / "caption_06.png"
        if cap.exists():
            bg.alpha_composite(Image.open(cap).convert("RGBA"))
        prev = Path("/Users/bradleyarakaki/.gemini/antigravity/brain/dd1ff98e-c8b7-40f6-a415-9f37699989f7/scratch/beat02_portraits_preview.png")
        bg.convert("RGB").save(prev)
        print("Saved preview:", prev)
