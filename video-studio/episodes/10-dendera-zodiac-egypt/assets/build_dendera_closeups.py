#!/usr/bin/env python3
"""
Generates 4 museum-grade 3x-magnified circular carved-stone loupe medallions
directly from the authentic 2048x2048 Louvre Dendera Zodiac stone relief
with precision glowing vector constellation overlays & classical zodiac symbols.

Outputs (1024x1024 RGBA transparent PNG):
  - ep10_closeup_leo.png
  - ep10_closeup_taurus.png
  - ep10_closeup_libra.png
  - ep10_closeup_pisces.png
"""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ASSETS_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/10-dendera-zodiac-egypt/assets")
SRC_IMG = ASSETS_DIR / "dendera_zodiac_louvre_clean_square.png"
FONT_SERIF = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond.ttf")
FONT_SYM = Path("/System/Library/Fonts/Apple Symbols.ttf")

OUT_SIZE = 1024
CX = OUT_SIZE // 2
CY = OUT_SIZE // 2
LOUPE_R = 408  # Crisp circular stone medallion radius leaving room for brass bezel, symbol badge, title pill & soft drop shadow

# Verified Louvre Dendera coordinates (x, y in Blender [-2.45..+2.45] -> pixel coords on 2048x2048)
# Coordinates of nodes/edges are in normalized crop space [0..1]x[0..1] matched directly to the real carved sandstone!
SPECS = [
    {
        "key": "leo",
        "label": "LEO",
        "symbol": "♌",
        "bx": -0.58,
        "by": -0.84,
        "half_px": 232,
        "color": (255, 190, 56),      # Radiant Solar Gold
        "glow": (255, 150, 20),
        # Nodes directly tracing the real carved walking Lion on the Louvre stone
        "nodes": [
            (0.60, 0.43),  # 0: Snout
            (0.64, 0.39),  # 1: Brow / Sickle top
            (0.69, 0.42),  # 2: Mane crown
            (0.70, 0.49),  # 3: Chest (Regulus)
            (0.66, 0.56),  # 4: Foreleg knee
            (0.68, 0.65),  # 5: Front paw on serpent
            (0.54, 0.44),  # 6: Arched back
            (0.43, 0.45),  # 7: Haunch
            (0.36, 0.41),  # 8: Curled tail tip (Denebola)
            (0.41, 0.53),  # 9: Hind leg knee
            (0.45, 0.60),  # 10: Hind paw
            (0.56, 0.52),  # 11: Belly
        ],
        "edges": [
            (0, 1), (1, 2), (2, 3), (3, 4), (4, 5),
            (2, 6), (6, 7), (7, 8), (7, 9), (9, 10),
            (3, 11), (11, 7),
        ],
        "hero_nodes": {3, 8, 1},
    },
    {
        "key": "taurus",
        "label": "TAURUS",
        "symbol": "♉",
        "bx": 0.56,
        "by": 0.46,
        "half_px": 232,
        "color": (255, 146, 72),      # Warm Amber-Coral
        "glow": (255, 92, 32),
        # Nodes directly tracing the real carved charging Bull & horns on the Louvre stone
        "nodes": [
            (0.58, 0.33),  # 0: Left horn tip (Elnath)
            (0.63, 0.37),  # 1: Right horn tip
            (0.53, 0.41),  # 2: Bull brow (Aldebaran)
            (0.46, 0.40),  # 3: Muscular neck crest
            (0.39, 0.38),  # 4: Upper charging forehoof
            (0.39, 0.45),  # 5: Lower charging forehoof
            (0.51, 0.51),  # 6: Powerful torso
            (0.45, 0.61),  # 7: Hind leg 1
            (0.52, 0.67),  # 8: Hind leg 2
            (0.58, 0.57),  # 9: Tail
        ],
        "edges": [
            (0, 2), (1, 2), (2, 3), (3, 4), (3, 5),
            (2, 6), (3, 6), (6, 7), (6, 8), (6, 9),
        ],
        "hero_nodes": {2, 0, 1},
    },
    {
        "key": "libra",
        "label": "LIBRA",
        "symbol": "♎",
        "bx": -0.42,   # Centered cleanly over the real carved Harpocrates equinox disc & hanging balance scales!
        "by": -0.43,
        "half_px": 218,
        "color": (64, 240, 208),      # Luminous Turquoise
        "glow": (18, 210, 175),
        # Nodes tracing the REAL carved Egyptian balance scales directly beneath the circular Harpocrates disc:
        # beam runs left (0.40, 0.48) -> center fulcrum (0.51, 0.49) -> right (0.63, 0.50),
        # with hanging left pan at (0.39, 0.59) and hanging right pan at (0.63, 0.61), apex at (0.51, 0.39)
        "nodes": [
            (0.51, 0.39),  # 0: Equinox balance apex inside Harpocrates disc (Zubeneschamali)
            (0.40, 0.48),  # 1: Left balance beam end
            (0.51, 0.49),  # 2: Central balance fulcrum (Zubenelgenubi)
            (0.63, 0.50),  # 3: Right balance beam end
            (0.36, 0.59),  # 4: Left hanging pan left corner
            (0.42, 0.59),  # 5: Left hanging pan right corner
            (0.60, 0.61),  # 6: Right hanging pan left corner
            (0.66, 0.61),  # 7: Right hanging pan right corner
        ],
        "edges": [
            (0, 1), (0, 2), (0, 3),
            (1, 2), (2, 3),
            (1, 4), (1, 5), (4, 5),
            (3, 6), (3, 7), (6, 7),
        ],
        "hero_nodes": {0, 1, 3},
    },
    {
        "key": "pisces",
        "label": "PISCES",
        "symbol": "♓",
        "bx": -0.10,   # Shifted slightly right so the full carved V-cord knot + BOTH fishes + square water pool sit dead-center!
        "by": 0.76,
        "half_px": 228,
        "color": (108, 198, 255),     # Electric Azure-Cyan
        "glow": (42, 145, 255),
        # Nodes tracing the REAL carved V-ribbons meeting at the knot on the right -> BOTH carved fishes flanking the water basin!
        "nodes": [
            (0.69, 0.38),  # 0: Carved ribbon knot apex (Alrescha)
            (0.58, 0.40),  # 1: Upper ribbon mid-star
            (0.47, 0.42),  # 2: Upper fish head
            (0.42, 0.47),  # 3: Upper fish body
            (0.38, 0.52),  # 4: Upper fish tail
            (0.61, 0.49),  # 5: Lower ribbon mid-star
            (0.54, 0.58),  # 6: Lower fish head
            (0.50, 0.64),  # 7: Lower fish body
            (0.46, 0.70),  # 8: Lower fish tail
        ],
        "edges": [
            (0, 1), (1, 2), (2, 3), (3, 4),
            (0, 5), (5, 6), (6, 7), (7, 8),
        ],
        "hero_nodes": {0, 2, 6},
    },
]


def draw_star_sparkle(draw, x, y, r, color, core=(255, 255, 255)):
    # 4-point celestial sparkle rays
    ray = int(r * 2.8)
    draw.line([(x - ray, y), (x + ray, y)], fill=(*color, 235), width=max(2, int(r * 0.45)))
    draw.line([(x, y - ray), (x, y + ray)], fill=(*color, 235), width=max(2, int(r * 0.45)))
    diag = int(r * 1.45)
    draw.line([(x - diag, y - diag), (x + diag, y + diag)], fill=(*color, 175), width=max(1, int(r * 0.28)))
    draw.line([(x - diag, y + diag), (x + diag, y - diag)], fill=(*color, 175), width=max(1, int(r * 0.28)))
    # Outer colored disc + white star core
    draw.ellipse([(x - r, y - r), (x + r, y + r)], fill=(*color, 255))
    cr = max(2, int(r * 0.56))
    draw.ellipse([(x - cr, y - cr), (x + cr, y + cr)], fill=(*core, 255))


def build_medallion(src_img: Image.Image, spec: dict):
    W, H = src_img.size
    cx_src = (spec["bx"] / 4.90 + 0.5) * W
    cy_src = (0.5 - spec["by"] / 4.90) * H
    half = spec["half_px"]

    crop = src_img.crop((int(cx_src - half), int(cy_src - half), int(cx_src + half), int(cy_src + half)))
    dia = LOUPE_R * 2
    crop = crop.resize((dia, dia), Image.LANCZOS)
    # Enhance carved sandstone bas-relief contrast & warmth so ancient stone carvings pop crisply!
    crop = ImageEnhance.Contrast(crop).enhance(1.26)
    crop = ImageEnhance.Sharpness(crop).enhance(1.45)
    crop = ImageEnhance.Brightness(crop).enhance(1.06)

    canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))

    # 1. Soft dark-espresso circular drop shadow under loupe bezel
    shadow = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse(
        [(CX - LOUPE_R - 22, CY - LOUPE_R - 14), (CX + LOUPE_R + 22, CY + LOUPE_R + 30)],
        fill=(14, 10, 8, 155),
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=22))
    canvas.alpha_composite(shadow)

    # 2. Circular mask for authentic carved Louvre sandstone interior
    stone_layer = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    stone_layer.paste(crop.convert("RGBA"), (CX - LOUPE_R, CY - LOUPE_R))

    # Gentle radial dark vignette near the edge of the stone lens so the center carving & glowing constellation pop
    vig = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vig)
    for ring_i in range(40):
        frac = ring_i / 40.0
        rr = int(LOUPE_R * (0.72 + 0.28 * frac))
        alpha = int(115 * (frac ** 2.1))
        vd.ellipse([(CX - rr, CY - rr), (CX + rr, CY + rr)], outline=(18, 12, 8, alpha), width=6)
    vig = vig.filter(ImageFilter.GaussianBlur(radius=14))
    stone_layer.alpha_composite(vig)

    mask = Image.new("L", (OUT_SIZE, OUT_SIZE), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([(CX - LOUPE_R, CY - LOUPE_R), (CX + LOUPE_R, CY + LOUPE_R)], fill=255)
    canvas.paste(stone_layer, (0, 0), mask)

    # 3. Luminous Glowing Vector Constellation Overlay right over the real stone carving!
    col = spec["color"]
    glow_col = spec["glow"]

    pts = [
        (CX - LOUPE_R + nx * dia, CY - LOUPE_R + ny * dia)
        for (nx, ny) in spec["nodes"]
    ]

    # Wide soft bloom pass
    glow_layer = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow_layer)
    for a, b in spec["edges"]:
        gd.line([pts[a], pts[b]], fill=(*glow_col, 220), width=14)
    for idx, (px, py) in enumerate(pts):
        rr = 18 if idx in spec["hero_nodes"] else 12
        gd.ellipse([(px - rr, py - rr), (px + rr, py + rr)], fill=(*glow_col, 235))
    glow_wide = glow_layer.filter(ImageFilter.GaussianBlur(radius=18))
    glow_tight = glow_layer.filter(ImageFilter.GaussianBlur(radius=6))

    # Clip glows cleanly inside stone medallion circle
    canvas.paste(glow_wide, (0, 0), Image.composite(glow_wide.split()[3], Image.new("L", (OUT_SIZE, OUT_SIZE), 0), mask))
    canvas.paste(glow_tight, (0, 0), Image.composite(glow_tight.split()[3], Image.new("L", (OUT_SIZE, OUT_SIZE), 0), mask))

    # Crisp luminous vector lines + white-gold star cores
    vec_layer = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    vd2 = ImageDraw.Draw(vec_layer)
    for a, b in spec["edges"]:
        vd2.line([pts[a], pts[b]], fill=(*col, 245), width=5)
        vd2.line([pts[a], pts[b]], fill=(255, 250, 235, 210), width=2)
    for idx, (px, py) in enumerate(pts):
        r = 10.5 if idx in spec["hero_nodes"] else 6.8
        draw_star_sparkle(vd2, px, py, r, col)

    # Subtle inner holographic guide circle framing the carving
    vd2.ellipse(
        [(CX - LOUPE_R + 18, CY - LOUPE_R + 18), (CX + LOUPE_R - 18, CY + LOUPE_R - 18)],
        outline=(*col, 130),
        width=2,
    )
    canvas.alpha_composite(vec_layer)

    # 4. Machined Champagne-Brass Loupe Bezel Frame + Engraved Degree Ticks
    bezel = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bezel)
    # Dark outer rim outline (espresso ink contour matching series aesthetic)
    bd.ellipse([(CX - LOUPE_R - 20, CY - LOUPE_R - 20), (CX + LOUPE_R + 20, CY + LOUPE_R + 20)], outline=(46, 36, 33, 255), width=5)
    # Rich antique-bronze band
    bd.ellipse([(CX - LOUPE_R - 16, CY - LOUPE_R - 16), (CX + LOUPE_R + 16, CY + LOUPE_R + 16)], outline=(146, 108, 48, 255), width=16)
    # Polished champagne-brass highlight ring
    bd.ellipse([(CX - LOUPE_R - 12, CY - LOUPE_R - 12), (CX + LOUPE_R + 12, CY + LOUPE_R + 12)], outline=(232, 194, 108, 255), width=8)
    # Bright inner bevel catchlight
    bd.ellipse([(CX - LOUPE_R - 3, CY - LOUPE_R - 3), (CX + LOUPE_R + 3, CY + LOUPE_R + 3)], outline=(255, 234, 170, 230), width=3)

    # 72 Fine engraved astronomical tick marks around the brass bezel
    for i in range(72):
        ang = math.radians(i * 5.0)
        r0 = LOUPE_R + (2 if i % 6 == 0 else 5)
        r1 = LOUPE_R + (16 if i % 6 == 0 else 13)
        x0, y0 = CX + math.cos(ang) * r0, CY + math.sin(ang) * r0
        x1, y1 = CX + math.cos(ang) * r1, CY + math.sin(ang) * r1
        bd.line([(x0, y0), (x1, y1)], fill=(62, 44, 24, 215), width=3 if i % 6 == 0 else 2)

    canvas.alpha_composite(bezel)

    # 5. Top Circular Classical Zodiac Symbol Medallion Badge
    badge_r = 52
    bx_c, by_c = CX, CY - LOUPE_R - 6
    badge = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    bdr = ImageDraw.Draw(badge)
    # Glow behind badge
    bdr.ellipse([(bx_c - badge_r - 10, by_c - badge_r - 10), (bx_c + badge_r + 10, by_c + badge_r + 10)], fill=(*glow_col, 140))
    badge = badge.filter(ImageFilter.GaussianBlur(radius=10))
    canvas.alpha_composite(badge)

    badge_fg = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    bf = ImageDraw.Draw(badge_fg)
    bf.ellipse([(bx_c - badge_r, by_c - badge_r), (bx_c + badge_r, by_c + badge_r)], fill=(18, 34, 46, 250), outline=(232, 194, 108, 255), width=5)
    bf.ellipse([(bx_c - badge_r - 3, by_c - badge_r - 3), (bx_c + badge_r + 3, by_c + badge_r + 3)], outline=(46, 36, 33, 255), width=2)

    sym_font = ImageFont.truetype(str(FONT_SYM), 58)
    sb = bf.textbbox((0, 0), spec["symbol"], font=sym_font)
    sw, sh = sb[2] - sb[0], sb[3] - sb[1]
    bf.text((bx_c - sw / 2 - sb[0], by_c - sh / 2 - sb[1] - 1), spec["symbol"], font=sym_font, fill=(*col, 255))
    canvas.alpha_composite(badge_fg)

    # 6. Bottom Engraved Archival Nameplate Pill (EB Garamond)
    pill_w, pill_h = 264, 62
    px0, py0 = CX - pill_w // 2, CY + LOUPE_R - 24
    pill_fg = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
    pf = ImageDraw.Draw(pill_fg)
    pf.rounded_rectangle([(px0, py0), (px0 + pill_w, py0 + pill_h)], radius=31, fill=(20, 32, 42, 248), outline=(232, 194, 108, 255), width=4)
    pf.rounded_rectangle([(px0 - 2, py0 - 2), (px0 + pill_w + 2, py0 + pill_h + 2)], radius=33, outline=(46, 36, 33, 255), width=2)

    txt_font = ImageFont.truetype(str(FONT_SERIF), 38)
    spaced_label = " ".join(list(spec["label"]))
    tb = pf.textbbox((0, 0), spaced_label, font=txt_font)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    pf.text((CX - tw / 2 - tb[0], py0 + pill_h / 2 - th / 2 - tb[1] - 1), spaced_label, font=txt_font, fill=(252, 240, 212, 255))
    canvas.alpha_composite(pill_fg)

    out_path = ASSETS_DIR / f"ep10_closeup_{spec['key']}.png"
    canvas.save(out_path)
    print(f"Saved {out_path.name} ({out_path.stat().st_size / 1e6:.2f} MB) mode={canvas.mode} size={canvas.size}")


def main():
    src = Image.open(SRC_IMG).convert("RGB")
    for spec in SPECS:
        build_medallion(src, spec)


if __name__ == "__main__":
    main()
