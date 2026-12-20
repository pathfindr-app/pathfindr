#!/usr/bin/env python3
"""
V6 Custom Birth-Sky Tee DTG Extractor, Compositor & QA Proof Generator
======================================================================
Takes the live 2400x3000 WebGL sky capture (with constellation figure art OFF)
plus Playwright-rasterized transparent RGBA masters (front, arch, ephemeris),
and outputs:
  1. front_dtg.png                (1600 x 1860 RGBA, 300 DPI, transparent)
  2. back_dtg.png                 (2600 x 3220 RGBA, 300 DPI, transparent)
  3. front_printify_4500x5400.png (4500 x 5400 RGBA, 300 DPI, Printify Monster Digital front)
  4. back_printify_4500x5400.png  (4500 x 5400 RGBA, 300 DPI, Printify Monster Digital back)
  5. qa_proof.png                 (Composite visual QA proof + 1:1 legibility crops)
"""
import argparse
import hashlib
import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
V3_DIR = os.path.join(ROOT, "output", "merch-mockups", "arcane-natal-v3")
CAT_DIR = os.path.join(V3_DIR, "printify_catalog")
FONT_REG = os.path.join(ROOT, "heavens", "assets", "fonts", "EBGaramond.ttf")


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def extract_clean_sky_disc(raw_rgb_path, ink_mode):
    """
    Extract ONLY the circular sky map (horizon rim + azimuth numerals + all 5-tier stars,
    constellation names, planets, grid, Milky Way) with transparent background and
    crisp DTG-optimized tonal contrast for dark or light cotton!
    """
    raw = Image.open(raw_rgb_path).convert("RGB")
    arr = np.asarray(raw, dtype=np.float32)
    H, W = arr.shape[:2]

    # Exact disc center & radius on the 2400x3000 zenith plate
    cx, cy = 1200.0, 1345.0
    r_outer = 986.0
    yy, xx = np.mgrid[0:H, 0:W]
    rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)

    circ_mask = np.clip((r_outer - rr) / 14.0, 0.0, 1.0)
    south_cut = np.clip(((cy + 956.0) - yy) / 8.0, 0.0, 1.0)
    circ_mask = circ_mask * south_cut

    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    disc_lums = lum[rr < 850]
    bg_floor = float(np.percentile(disc_lums, 18)) + 5.0
    sig = np.clip((lum - bg_floor) / max(120.0, 235.0 - bg_floor), 0.0, 1.0)

    if ink_mode == "dark":
        alpha = np.power(sig, 0.72) * circ_mask
        alpha = np.where(sig < 0.045, 0.0, alpha)
        alpha = np.clip(alpha * 1.12, 0.0, 1.0)
        hi_col = np.array([252.0, 231.0, 155.0], dtype=np.float32)
        lo_col = np.array([214.0, 170.0, 82.0], dtype=np.float32)
        t = np.clip(np.power(sig, 0.85), 0.0, 1.0)[:, :, None]
        rgb = lo_col * (1.0 - t) + hi_col * t
    else:
        alpha = np.power(sig, 0.68) * circ_mask
        alpha = np.where(sig < 0.050, 0.0, alpha)
        alpha = np.clip(alpha * 1.18, 0.0, 1.0)
        hi_col = np.array([22.0, 18.0, 16.0], dtype=np.float32)
        lo_col = np.array([96.0, 68.0, 34.0], dtype=np.float32)
        t = np.clip(np.power(sig, 0.65), 0.0, 1.0)[:, :, None]
        rgb = lo_col * (1.0 - t) + hi_col * t

    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    pad = int(r_outer) + 12
    x0, y0 = int(cx - pad), int(cy - pad)
    x1, y1 = int(cx + pad), int(cy + pad)
    return Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")


def place_on_printify_canvas(art_im, canvas_w, canvas_h, target_w_px, cx_norm, cy_norm):
    """Place transparent DTG master cleanly onto Printify 4500x5400 @ 300 DPI canvas."""
    scale = target_w_px / float(art_im.width)
    target_h_px = max(1, int(round(art_im.height * scale)))
    resized = art_im.resize((int(round(target_w_px)), target_h_px), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    px = int(round(canvas_w * cx_norm - resized.width / 2.0))
    py = int(round(canvas_h * cy_norm - resized.height / 2.0))
    out.alpha_composite(resized, (px, py))
    return out


def hex_to_rgba(hex_str):
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def measure_alpha_stats(im):
    arr = np.asarray(im)
    alpha = arr[:, :, 3]
    corners = [int(alpha[0, 0]), int(alpha[0, -1]), int(alpha[-1, 0]), int(alpha[-1, -1])]
    ink_frac = float((alpha > 8).mean())
    bbox = im.getbbox()
    return {
        "width": im.width,
        "height": im.height,
        "cornerAlphaMax": max(corners),
        "inkPixelPct": round(ink_frac * 100.0, 2),
        "bbox": list(bbox) if bbox else None,
    }


def build_qa_proof(front_im, back_im, garment_hex, ink_mode, meta, out_path):
    """
    Build a high-resolution composite QA proof showing:
      - Header metadata bar (order, birth profile, chart, color, template)
      - Left: Front DTG on garment swatch + 1:1 Magic Square Sanctum crop
      - Middle: Back DTG on garment swatch + 1:1 Ephemeris Natalis crop
      - Right (when Printify blanks exist): Real Comfort Colors 1717 flatlay front & model back preview
    """
    bg_rgba = hex_to_rgba(garment_hex)
    lum = 0.299 * bg_rgba[0] + 0.587 * bg_rgba[1] + 0.114 * bg_rgba[2]
    text_col = (246, 224, 150, 255) if lum < 120 else (28, 22, 18, 255)
    sub_col = (206, 174, 98, 255) if lum < 120 else (98, 70, 34, 255)
    board_bg = (16, 17, 20, 255)

    # Check if Printify blanks exist for live garment mockup column
    flat_p = os.path.join(CAT_DIR, "p706_11_flatlay_clean.png")
    back_p = os.path.join(CAT_DIR, "p706_05_66d952faa44fb08a9d0773e3.png")
    has_blanks = os.path.exists(flat_p) and os.path.exists(back_p)

    W = 2860 if has_blanks else 2060
    H = 2120
    proof = Image.new("RGBA", (W, H), board_bg)
    draw = ImageDraw.Draw(proof)

    try:
        font_title = ImageFont.truetype(FONT_REG, 40)
        font_sub = ImageFont.truetype(FONT_REG, 28)
        font_cap = ImageFont.truetype(FONT_REG, 24)
    except Exception:
        font_title = ImageFont.load_default()
        font_sub = font_title
        font_cap = font_title

    # Header bar
    draw.rectangle([0, 0, W, 150], fill=(22, 23, 27, 255))
    draw.line([(40, 148), (W - 40, 148)], fill=(196, 158, 78, 255), width=2)
    h1 = f"PATHFINDR CUSTOM BIRTH-SKY TEE QA PROOF  ·  TEMPLATE {meta.get('templateId', 'v6').upper()}  ·  {meta.get('colorName', 'Black').upper()} ({ink_mode.upper()} INK)"
    h2 = f"{meta.get('dateStr', '')}  ·  {meta.get('timeLabel', '')}  ·  {meta.get('locationLabel', '')}  ·  {meta.get('chartSummary', '')}"
    draw.text((48, 28), h1, fill=(250, 224, 140, 255), font=font_title)
    draw.text((48, 86), h2, fill=(224, 212, 184, 255), font=font_sub)

    # Column 1: Front DTG on Swatch + 1:1 Sanctum Crop
    c1_x, c1_y, c1_w = 48, 180, 740
    front_sw = Image.new("RGBA", front_im.size, bg_rgba)
    front_sw.alpha_composite(front_im)
    f_h = int(round(c1_w * (front_sw.height / float(front_sw.width))))
    proof.alpha_composite(front_sw.resize((c1_w, f_h), Image.Resampling.LANCZOS), (c1_x, c1_y + 42))
    draw.text((c1_x, c1_y), "FRONT 4x4 MAGIC SQUARE (1600x1860 @ 300 DPI)", fill=(238, 203, 114, 255), font=font_cap)

    # 1:1 Crop of central 2x2 constellation sanctum
    sanctum_crop = front_sw.crop((430, 560, 1170, 1300))
    proof.alpha_composite(sanctum_crop, (c1_x, c1_y + 42 + f_h + 48))
    draw.text((c1_x, c1_y + 42 + f_h + 12), "1:1 PIXEL CROP — SUN CONSTELLATION SANCTUM", fill=(207, 168, 83, 255), font=font_cap)

    # Column 2: Back DTG on Swatch + 1:1 Ephemeris Crop
    c2_x, c2_y, c2_w = 836, 180, 1140
    back_sw = Image.new("RGBA", back_im.size, bg_rgba)
    back_sw.alpha_composite(back_im)
    b_h = int(round(c2_w * (back_sw.height / float(back_sw.width))))
    proof.alpha_composite(back_sw.resize((c2_w, b_h), Image.Resampling.LANCZOS), (c2_x, c2_y + 42))
    draw.text((c2_x, c2_y), "BACK SKY DISC + BORDERLESS EPHEMERIS (2600x3220 @ 300 DPI)", fill=(238, 203, 114, 255), font=font_cap)

    eph_crop = back_sw.crop((410, 2480, 2190, 3150))
    eph_disp_w = c2_w
    eph_disp_h = int(round(eph_disp_w * (eph_crop.height / float(eph_crop.width))))
    proof.alpha_composite(eph_crop.resize((eph_disp_w, eph_disp_h), Image.Resampling.LANCZOS), (c2_x, c2_y + 42 + b_h + 48))
    draw.text((c2_x, c2_y + 42 + b_h + 12), "BORDERLESS OPEN-RULE EPHEMERIS NATALIS DETAIL", fill=(207, 168, 83, 255), font=font_cap)

    # Column 3: Official Comfort Colors 1717 Studio Mockups (when available)
    if has_blanks:
        sys.path.insert(0, V3_DIR)
        from build_printify_all_colors import extract_white_shirt_mask, dye_garment, composite_art_on_garment

        c3_x, c3_y, c3_w = 2024, 180, 780
        draw.text((c3_x, c3_y), "COMFORT COLORS 1717 STUDIO PREVIEW", fill=(238, 203, 114, 255), font=font_cap)

        flat_rgb = np.asarray(Image.open(flat_p).convert("RGB"))
        flat_mask = extract_white_shirt_mask(flat_rgb, "flatlay")
        flat_dyed = dye_garment(flat_rgb, flat_mask, garment_hex)
        flat_comp = composite_art_on_garment(flat_dyed, front_im, 0.604, 0.340, 0.090, ink_type=ink_mode, angle_deg=0.0, warp_strength=0.60)
        flat_pil = Image.fromarray(np.clip(flat_comp, 0, 255).astype(np.uint8)).resize((c3_w, c3_w), Image.Resampling.LANCZOS).convert("RGBA")
        proof.alpha_composite(flat_pil, (c3_x, c3_y + 42))

        back_rgb = np.asarray(Image.open(back_p).convert("RGB"))
        back_mask = extract_white_shirt_mask(back_rgb, "model")
        back_dyed = dye_garment(back_rgb, back_mask, garment_hex)
        back_comp = composite_art_on_garment(back_dyed, back_im, 0.484, 0.496, 0.258, ink_type=ink_mode, angle_deg=-0.6, warp_strength=0.95)
        back_pil = Image.fromarray(np.clip(back_comp, 0, 255).astype(np.uint8)).resize((c3_w, c3_w), Image.Resampling.LANCZOS).convert("RGBA")
        proof.alpha_composite(back_pil, (c3_x, c3_y + 42 + c3_w + 48))

    proof.convert("RGB").save(out_path, quality=94)
    return out_path


def main():
    parser = argparse.ArgumentParser(description="Compose V6 Custom Birth-Sky Tee 300 DPI DTG masters.")
    parser.add_argument("--raw-sky", required=True)
    parser.add_argument("--front-raw", required=True)
    parser.add_argument("--arch-raw", required=True)
    parser.add_argument("--ephemeris-raw", required=True)
    parser.add_argument("--ink", choices=["dark", "light"], required=True)
    parser.add_argument("--garment-hex", default="#1d1e21")
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--meta-json", default="{}")
    parser.add_argument("--spec-json", default="{}")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    meta = json.loads(args.meta_json)
    spec = json.loads(args.spec_json)

    disc = extract_clean_sky_disc(args.raw_sky, args.ink)
    arch = Image.open(args.arch_raw).convert("RGBA")
    ephemeris = Image.open(args.ephemeris_raw).convert("RGBA")
    front_im = Image.open(args.front_raw).convert("RGBA")

    W = int(spec.get("backCanvasW", 2600))
    H = int(spec.get("backCanvasH", 3220))
    disc_d = int(spec.get("discDiameterPx", 2220))
    disc_cx = int(spec.get("discCenterX", 1300))
    disc_cy = int(spec.get("discCenterY", 1300))

    back_im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    disc_res = disc.resize((disc_d, disc_d), Image.Resampling.LANCZOS)
    back_im.alpha_composite(disc_res, (disc_cx - disc_d // 2, disc_cy - disc_d // 2))
    back_im.alpha_composite(arch, (int(spec.get("archOffsetX", 0)), int(spec.get("archOffsetY", -40))))
    back_im.alpha_composite(ephemeris, (int(spec.get("ephemerisOffsetX", 0)), int(spec.get("ephemerisOffsetY", 2480))))

    front_out = os.path.join(args.out_dir, "front_dtg.png")
    back_out = os.path.join(args.out_dir, "back_dtg.png")
    front_im.save(front_out, dpi=(300, 300))
    back_im.save(back_out, dpi=(300, 300))

    # Printify 4500x5400 placement-locked canvases (so x=0.5, y=0.5, scale=1 is exact!)
    pw = int(spec.get("printifyCanvasW", 4500))
    ph = int(spec.get("printifyCanvasH", 5400))
    pf = spec.get("printifyFrontPlacement", {"targetWidthPx": 990, "centerXNorm": 0.635, "centerYNorm": 0.225})
    pb = spec.get("printifyBackPlacement", {"targetWidthPx": 3400, "centerXNorm": 0.50, "centerYNorm": 0.415})

    front_p_im = place_on_printify_canvas(front_im, pw, ph, pf["targetWidthPx"], pf["centerXNorm"], pf["centerYNorm"])
    back_p_im = place_on_printify_canvas(back_im, pw, ph, pb["targetWidthPx"], pb["centerXNorm"], pb["centerYNorm"])

    front_p_out = os.path.join(args.out_dir, "front_printify_4500x5400.png")
    back_p_out = os.path.join(args.out_dir, "back_printify_4500x5400.png")
    front_p_im.save(front_p_out, dpi=(300, 300))
    back_p_im.save(back_p_out, dpi=(300, 300))

    qa_out = os.path.join(args.out_dir, "qa_proof.png")
    build_qa_proof(front_im, back_im, args.garment_hex, args.ink, meta, qa_out)

    result = {
        "frontDtg": {"path": front_out, "sha256": sha256_file(front_out), **measure_alpha_stats(front_im)},
        "backDtg": {"path": back_out, "sha256": sha256_file(back_out), **measure_alpha_stats(back_im)},
        "frontPrintify": {"path": front_p_out, "sha256": sha256_file(front_p_out), **measure_alpha_stats(front_p_im)},
        "backPrintify": {"path": back_p_out, "sha256": sha256_file(back_p_out), **measure_alpha_stats(back_p_im)},
        "qaProof": {"path": qa_out, "sha256": sha256_file(qa_out)},
    }
    print(json.dumps(result))


if __name__ == "__main__":
    main()
