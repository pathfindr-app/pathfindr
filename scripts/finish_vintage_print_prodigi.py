#!/usr/bin/env python3
"""
finish_vintage_print_prodigi.py — Production Auto-Crop, Seamless Non-Periodic Vintage Paper Fitter,
Prodigi 300 DPI Print Exporter, 1:1 Visual QA Proof Generator, and Staged Supabase Uploader.

Built for Pathfindr's vintage USGS geologic & topographic 3D relief prints.
Zero per-island hardcoding. Works on any portrait or landscape map scan or Blender render
at preview or full 300 DPI resolution.

Dependencies: Python 3 stdlib + Pillow (PIL) + NumPy (verified with /usr/bin/python3).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# Allow full 300 DPI archival masters (e.g. 10800x12600 = 136 MP) without PIL bomb errors.
Image.MAX_IMAGE_PIXELS = 300_000_000

REPO_ROOT = Path(__file__).resolve().parent.parent
SUPPLIER_CATALOG_PATH = REPO_ROOT / "prints" / "server" / "supplier-catalog.cjs"
DEFAULT_ENV_FILE = REPO_ROOT / ".env.local"

# Verified Pathfindr Prodigi catalog specs (exact mirror of prints/server/supplier-catalog.cjs
# and prints/server/commerce.cjs; dynamically refreshed from supplier-catalog.cjs when present).
# Dimensions below are PORTRAIT (short x long) at 300 DPI; landscape swaps width & height.
FALLBACK_PRODIGI_SPECS: Dict[str, Dict[str, Any]] = {
    "8x10": {
        "sku_size": "8X10",
        "inches": (8.0, 10.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-8X10", "width": 2400, "height": 3000, "paper": "EMA 200gsm"},
        "unframed_hpr": {"sku": "GLOBAL-HPR-8X10", "width": 2400, "height": 3000, "paper": "HPR 308gsm"},
        "framed": {
            "sku": "GLOBAL-CFP-8X10",
            "frame_profile_mm": 20.0,
            "mount": "No mount / Mat",
            "default": (2400, 3000),
            "color_overrides": {},
        },
    },
    "12x16": {
        "sku_size": "12X16",
        "inches": (12.0, 16.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-12X16", "width": 3600, "height": 4800, "paper": "EMA 200gsm"},
        "unframed_hpr": {"sku": "GLOBAL-HPR-12X16", "width": 3600, "height": 4800, "paper": "HPR 308gsm"},
        "framed": {
            "sku": "GLOBAL-CFP-12X16",
            "frame_profile_mm": 20.0,
            "mount": "No mount / Mat",
            "default": (3600, 4800),
            # Verified non-nominal Prodigi 12x16 black/white Classic frame print area
            # (supplier-catalog.cjs lines 349-350, 489-490).
            "color_overrides": {
                "black": (3614, 4795),
                "white": (3614, 4795),
            },
        },
    },
    "18x24": {
        "sku_size": "18X24",
        "inches": (18.0, 24.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-18X24", "width": 5400, "height": 7200, "paper": "EMA 200gsm"},
        "unframed_hpr": {"sku": "GLOBAL-HPR-18X24", "width": 5400, "height": 7200, "paper": "HPR 308gsm"},
        "framed": {
            "sku": "GLOBAL-CFP-18X24",
            "frame_profile_mm": 20.0,
            "mount": "No mount / Mat",
            "default": (5400, 7200),
            "color_overrides": {},
        },
    },
    "20x24": {
        "sku_size": "20X24",
        "inches": (20.0, 24.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-20X24", "width": 6000, "height": 7200, "paper": "EMA 200gsm"},
        "unframed_hpr": None,
        "framed": None,
    },
    "20x28": {
        "sku_size": "20X28",
        "inches": (20.0, 28.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-20X28", "width": 6000, "height": 8400, "paper": "EMA 200gsm"},
        "unframed_hpr": {"sku": "GLOBAL-HPR-20X28", "width": 6000, "height": 8400, "paper": "HPR 308gsm"},
        "framed": {
            "sku": "GLOBAL-CFP-20X28",
            "frame_profile_mm": 20.0,
            "mount": "No mount / mat",
            "default": (6000, 8400),
            "color_overrides": {},
        },
    },
    "24x24": {
        "sku_size": "24X24",
        "inches": (24.0, 24.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-24X24", "width": 7200, "height": 7200, "paper": "EMA 200gsm"},
        "unframed_hpr": None,
        "framed": {
            "sku": "GLOBAL-CFP-24X24",
            "frame_profile_mm": 20.0,
            "mount": "No mount / mat",
            "default": (7200, 7200),
            "color_overrides": {},
        },
    },
    "24x28": {
        "sku_size": "24X28",
        "inches": (24.0, 28.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-24X28", "width": 7200, "height": 8400, "paper": "EMA 200gsm"},
        "unframed_hpr": None,
        "framed": None,
    },
    "24x36": {
        "sku_size": "24X36",
        "inches": (24.0, 36.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-24X36", "width": 7200, "height": 10800, "paper": "EMA 200gsm"},
        "unframed_hpr": {"sku": "GLOBAL-HPR-24X36", "width": 7200, "height": 10800, "paper": "HPR 308gsm"},
        "framed": {
            "sku": "GLOBAL-CFP-24X36",
            "frame_profile_mm": 20.0,
            "mount": "No mount / mat",
            "default": (7200, 10800),
            "color_overrides": {},
        },
    },
    "36x42": {
        "sku_size": "36X42",
        "inches": (36.0, 42.0),
        "unframed_fap": {"sku": "GLOBAL-FAP-36X42", "width": 10800, "height": 12600, "paper": "EMA 200gsm"},
        "unframed_hpr": None,
        "framed": None,
    },
}

DEFAULT_ALL_SIZES = ["12x16", "18x24", "24x36"]
FRAME_COLORS_ALL = ["natural", "black", "white", "brown"]
SUPPORTED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}


@dataclass
class PrintTarget:
    size_canonical: str            # e.g. "12x16", "18x24", "24x36"
    size_oriented: str             # e.g. "16x12", "24x18", "36x24" (landscape) or "24x36" (portrait)
    orientation: str               # "landscape" or "portrait"
    delivery_format: str           # "unframed" or "framed"
    sku: str                       # exact Prodigi SKU
    attributes: Dict[str, str]     # exact Prodigi API attributes (valid single-value strings)
    frame_colors: List[str]        # list of compatible frame colors sharing this exact print area
    variant_tag: str               # e.g. "unframed", "framed-nominal", "framed-black-white"
    width: int                     # exact print area width in px
    height: int                    # exact print area height in px
    dpi: int
    rebate_mm: float               # 0.0 for unframed, e.g. 8.0 for framed
    frame_profile_mm: float        # 0.0 for unframed, 20.0 for framed


@dataclass
class MapGeometry:
    src_width: int
    src_height: int
    work_scale: float
    mat_box: Tuple[int, int, int, int]             # (x0, y0, x1, y1) inside outer synthetic mat
    sheet_box: Tuple[int, int, int, int]           # (x0, y0, x1, y1) clean authentic vintage paper
    ink_box: Tuple[int, int, int, int]             # (x0, y0, x1, y1) cartographic ink inside sheet
    structural_ink_box: Tuple[int, int, int, int]  # stronger neatline/title/legend/cross-section box
    paper_rgb: List[float]
    outer_bg_rgb: List[float]
    has_outer_mat: Dict[str, bool]
    scanner_trim_px: Dict[str, int]
    healed_edge_artifacts: List[Dict[str, Any]]
    sheet_aspect: float
    natural_orientation: str


def load_supplier_catalog_json(catalog_path: Path = SUPPLIER_CATALOG_PATH) -> Optional[Dict[str, Any]]:
    """Parse prints/server/supplier-catalog.cjs directly so print areas & attribute casing stay exact."""
    if not catalog_path.is_file():
        return None
    text = catalog_path.read_text(encoding="utf-8")
    idx = text.find("module.exports=")
    if idx < 0:
        idx = text.find("module.exports =")
    if idx < 0:
        return None
    body = text[text.find("{", idx) :].strip()
    if body.endswith(";"):
        body = body[:-1].strip()
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return None


def resolve_catalog_specs() -> Tuple[Dict[str, Dict[str, Any]], str]:
    """Load exact Prodigi print areas & attribute casing from supplier-catalog.cjs (fallback if unavailable)."""
    specs = json.loads(json.dumps(FALLBACK_PRODIGI_SPECS))
    raw = load_supplier_catalog_json()
    if not raw or "products" not in raw:
        return specs, "built-in-fallback"
    products = raw["products"]
    for size_key, entry in specs.items():
        sku_size = entry["sku_size"]
        for fmt_key, prefix in [("unframed_fap", "GLOBAL-FAP-"), ("unframed_hpr", "GLOBAL-HPR-")]:
            sku = prefix + sku_size
            if sku in products and products[sku].get("variants"):
                v0 = products[sku]["variants"][0]
                if entry[fmt_key] is None:
                    entry[fmt_key] = {"sku": sku, "paper": v0["attributes"].get("paperType", "")}
                entry[fmt_key]["width"] = int(v0["width"])
                entry[fmt_key]["height"] = int(v0["height"])
                entry[fmt_key]["paperType"] = str(v0["attributes"].get("paperType", "EMA"))
        cfp_sku = "GLOBAL-CFP-" + sku_size
        if cfp_sku in products and products[cfp_sku].get("variants"):
            variants = products[cfp_sku]["variants"]
            dims_by_color: Dict[str, Tuple[int, int]] = {}
            counts: Dict[Tuple[int, int], int] = {}
            mount_exact = str(variants[0]["attributes"].get("mount", "No mount / Mat"))
            glaze_exact = str(variants[0]["attributes"].get("glaze", "Acrylic / Perspex"))
            for v in variants:
                color = str(v["attributes"].get("color", "")).lower()
                dim = (int(v["width"]), int(v["height"]))
                if color:
                    dims_by_color[color] = dim
                counts[dim] = counts.get(dim, 0) + 1
            default_dim = max(counts.items(), key=lambda kv: kv[1])[0]
            overrides = {c: list(d) for c, d in dims_by_color.items() if d != default_dim}
            entry["framed"] = {
                "sku": cfp_sku,
                "frame_profile_mm": 20.0,
                "mount": mount_exact,
                "glaze": glaze_exact,
                "default": list(default_dim),
                "color_overrides": overrides,
            }
    return specs, str(SUPPLIER_CATALOG_PATH)


def normalize_size_token(token: str) -> Tuple[str, Optional[str]]:
    """
    Normalize size tokens like '12x16', '16x12', '36x24', '24x36'.
    Returns (canonical_portrait_size, implied_orientation_or_None).
    """
    t = token.strip().lower().replace("×", "x").replace(" ", "")
    m = re.match(r"^(\d+)x(\d+)$", t)
    if not m:
        raise ValueError(f"Invalid size specification: '{token}'")
    a, b = int(m.group(1)), int(m.group(2))
    if a == b:
        return f"{a}x{b}", None
    if a > b:
        return f"{b}x{a}", "landscape"
    return f"{a}x{b}", None


def build_print_targets(
    specs: Dict[str, Dict[str, Any]],
    sizes_arg: str,
    formats_arg: str,
    orientation_arg: str,
    natural_orientation: str,
    dpi: int,
    paper_type: str,
    frame_colors: Sequence[str],
    rebate_mm: float,
) -> List[PrintTarget]:
    """Expand CLI size/format/orientation flags into exact deduplicated Prodigi PrintTargets."""
    raw_tokens = DEFAULT_ALL_SIZES if sizes_arg.strip().lower() == "all" else [
        s.strip() for s in sizes_arg.split(",") if s.strip()
    ]
    fmt_mode = formats_arg.strip().lower()
    want_unframed = fmt_mode in ("unframed", "both", "all", "print")
    want_framed = fmt_mode in ("framed", "both", "all")
    if not want_unframed and not want_framed:
        raise ValueError(f"Unsupported --formats value: {formats_arg}")

    dpi_scale = dpi / 300.0
    targets: List[PrintTarget] = []

    for tok in raw_tokens:
        canon, implied_orient = normalize_size_token(tok)
        if canon not in specs:
            raise ValueError(f"Unsupported Prodigi size '{tok}' (canonical '{canon}'). Available: {sorted(specs.keys())}")
        spec = specs[canon]

        orient = (implied_orient or natural_orientation) if orientation_arg == "auto" else orientation_arg

        w_in, h_in = spec["inches"]
        size_oriented = f"{int(h_in)}x{int(w_in)}" if (orient == "landscape" and w_in != h_in) else f"{int(w_in)}x{int(h_in)}"

        if want_unframed:
            if paper_type == "cotton" and spec.get("unframed_hpr") is not None:
                u_spec = spec["unframed_hpr"]
                actual_paper_attr = "HPR"
                v_tag = "unframed-cotton"
            else:
                if paper_type == "cotton" and spec.get("unframed_hpr") is None:
                    print(
                        f"  [WARN] Cotton rag (HPR) is not available for Prodigi size '{canon}'; "
                        f"falling back to Enhanced Matte (GLOBAL-FAP, paperType=EMA).",
                        file=sys.stderr,
                    )
                u_spec = spec["unframed_fap"]
                actual_paper_attr = "EMA"
                v_tag = "unframed"
            pw, ph = int(round(u_spec["width"] * dpi_scale)), int(round(u_spec["height"] * dpi_scale))
            if orient == "landscape" and pw < ph:
                pw, ph = ph, pw
            elif orient == "portrait" and pw > ph:
                pw, ph = ph, pw
            targets.append(
                PrintTarget(
                    size_canonical=canon,
                    size_oriented=size_oriented,
                    orientation=orient,
                    delivery_format="unframed",
                    sku=u_spec["sku"],
                    attributes={"paperType": actual_paper_attr},
                    frame_colors=[],
                    variant_tag=v_tag,
                    width=pw,
                    height=ph,
                    dpi=dpi,
                    rebate_mm=0.0,
                    frame_profile_mm=0.0,
                )
            )

        if want_framed and spec.get("framed"):
            f_spec = spec["framed"]
            dim_groups: Dict[Tuple[int, int], List[str]] = {}
            overrides = f_spec.get("color_overrides", {})
            default_dim = tuple(f_spec["default"])
            for c in frame_colors:
                c_low = c.strip().lower()
                raw_dim = tuple(overrides.get(c_low, default_dim))
                pw, ph = int(round(raw_dim[0] * dpi_scale)), int(round(raw_dim[1] * dpi_scale))
                if orient == "landscape" and pw < ph:
                    pw, ph = ph, pw
                elif orient == "portrait" and pw > ph:
                    pw, ph = ph, pw
                if c_low not in dim_groups.setdefault((pw, ph), []):
                    dim_groups[(pw, ph)].append(c_low)

            multi_group = len(dim_groups) > 1
            mount_str = str(f_spec.get("mount", "No mount / Mat"))
            for (pw, ph), colors_in_group in dim_groups.items():
                if not multi_group:
                    tag = "framed"
                else:
                    is_override = any(c in overrides for c in colors_in_group)
                    tag = f"framed-{'-'.join(colors_in_group)}" if is_override else "framed-nominal"
                targets.append(
                    PrintTarget(
                        size_canonical=canon,
                        size_oriented=size_oriented,
                        orientation=orient,
                        delivery_format="framed",
                        sku=f_spec["sku"],
                        # Valid single-value Prodigi attribute dictionary matching exact supplier-catalog.cjs casing
                        attributes={
                            "frame": "Classic",
                            "color": colors_in_group[0],
                            "mount": mount_str,
                            "glaze": str(f_spec.get("glaze", "Acrylic / Perspex")),
                        },
                        frame_colors=list(colors_in_group),
                        variant_tag=tag,
                        width=pw,
                        height=ph,
                        dpi=dpi,
                        rebate_mm=rebate_mm,
                        frame_profile_mm=float(f_spec.get("frame_profile_mm", 20.0)),
                    )
                )
    return targets


# ---------------------------------------------------------------------------
# Stage 1–4: General-Purpose "Just-The-Map" Sheet, Seam, Edge-Tear & Ink Detector
# ---------------------------------------------------------------------------

def _luminance(rgb: np.ndarray) -> np.ndarray:
    return 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]


def _box_blur_rgb(arr: np.ndarray, radius: int) -> np.ndarray:
    """Fast box blur via Pillow on float32 RGB array."""
    if radius <= 0:
        return arr.copy()
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.BoxBlur(radius)), dtype=np.float32)


def _find_outer_mat_edge(
    arr: np.ndarray,
    gray: np.ndarray,
    is_row: bool,
    reverse: bool,
) -> Tuple[int, bool, np.ndarray, np.ndarray, np.ndarray]:
    """
    Detect outer synthetic mat / flat padding seam along one edge.
    Combines median high-frequency grain, along-line spatial MAD (immune to 1-LSB dithering
    on smooth mats), and perpendicular RGB step/deviation, requiring sustained transition
    (>=1.7% of image dimension) so centered outer footer watermarks are skipped cleanly.
    """
    h, w, _ = arr.shape
    dim = h if is_row else w
    max_scan = min(int(dim * 0.24), dim // 3)

    if is_row:
        c0, c1 = int(w * 0.18), int(w * 0.82)
        strip_rgb = arr[:, c0:c1, :]
        strip_g = gray[:, c0:c1]
        if reverse:
            strip_rgb = strip_rgb[::-1]
            strip_g = strip_g[::-1]
        strip_rgb = strip_rgb[:max_scan]
        strip_g = strip_g[:max_scan]
        hf_2d = np.abs(strip_g[:, 2:] - 2.0 * strip_g[:, 1:-1] + strip_g[:, :-2])
        hf_med = np.median(hf_2d, axis=1)
        rgb = np.median(strip_rgb, axis=1)
        line_mad = np.median(np.abs(strip_g - np.median(strip_g, axis=1, keepdims=True)), axis=1)
    else:
        r0, r1 = int(h * 0.18), int(h * 0.82)
        strip_rgb = arr[r0:r1, :, :]
        strip_g = gray[r0:r1, :]
        if reverse:
            strip_rgb = strip_rgb[:, ::-1, :]
            strip_g = strip_g[:, ::-1]
        strip_rgb = strip_rgb[:, :max_scan, :]
        strip_g = strip_g[:, :max_scan]
        hf_2d = np.abs(strip_g[2:, :] - 2.0 * strip_g[1:-1, :] + strip_g[:-2, :])
        hf_med = np.median(hf_2d, axis=0)
        rgb = np.median(strip_rgb, axis=0)
        line_mad = np.median(np.abs(strip_g - np.median(strip_g, axis=0, keepdims=True)), axis=0)

    jump = np.zeros(len(rgb), dtype=np.float32)
    if len(rgb) > 4:
        jump[2:-2] = np.linalg.norm(rgb[4:] - rgb[:-4], axis=1)

    outer_n = max(8, int(dim * 0.006))
    base_hf = float(np.median(hf_med[:outer_n]))
    base_mad = float(np.median(line_mad[:outer_n]))
    outer_rgb = np.median(rgb[:outer_n], axis=0)
    rgb_dev = np.linalg.norm(rgb - outer_rgb[None, :], axis=1)

    is_flat_outer = (base_hf < 0.45) or (base_mad < 1.15)
    if not is_flat_outer:
        return 0, False, jump, rgb, hf_med

    win = max(22, int(dim * 0.017))
    hf_thr = max(0.55, base_hf + 0.45)
    mad_thr = max(1.35, base_mad + 0.65)

    paper_like = ((hf_med > hf_thr) & ((rgb_dev > 1.6) | (line_mad > mad_thr) | (hf_med > base_hf + 0.85))) | (
        (line_mad > mad_thr) & (rgb_dev > 2.2)
    )

    onset: Optional[int] = None
    for i in range(4, len(rgb) - win):
        if float(np.mean(paper_like[i : i + win])) >= 0.78:
            onset = i
            break

    if onset is None:
        return 0, False, jump, rgb, hf_med

    # Snap onto crisp mat-edge jump peak ONLY at/just outside onset (never +8px inward onto a nearby neatline!)
    lo = max(2, onset - 8)
    hi = min(len(jump) - 3, onset + 2)
    pk = lo + int(np.argmax(jump[lo : hi + 1]))
    if jump[pk] >= 2.8:
        onset = pk

    return int(onset), True, jump, rgb, hf_med


def _longest_true_run(mask_1d: np.ndarray) -> int:
    """Return longest contiguous True run in a 1D boolean array."""
    if not np.any(mask_1d):
        return 0
    m = mask_1d.astype(np.int8)
    diff = np.diff(np.concatenate(([0], m, [0])))
    starts = np.where(diff == 1)[0]
    ends = np.where(diff == -1)[0]
    return int(np.max(ends - starts)) if len(starts) else 0


def load_rgb_image(path: Path) -> Image.Image:
    """
    Load any 8-bit or 16-bit archival scan (JPEG, PNG, TIFF including I;16/I;16B/I;16L/I/F)
    cleanly into 8-bit RGB without clipping 16-bit values to white.
    """
    with Image.open(path) as raw_im:
        mode = raw_im.mode
        if mode in ("I;16", "I;16B", "I;16L", "I;16N", "I"):
            arr = np.asarray(raw_im, dtype=np.float32)
            mx = float(arr.max()) if arr.size else 255.0
            scale = 255.0 / 65535.0 if mx > 255.0 else 1.0
            u8 = np.clip(np.round(arr * scale), 0, 255).astype(np.uint8)
            return Image.fromarray(u8).convert("RGB")
        if mode == "F":
            arr = np.asarray(raw_im, dtype=np.float32)
            mx = float(arr.max()) if arr.size else 1.0
            if mx <= 1.05:
                u8 = np.clip(np.round(arr * 255.0), 0, 255).astype(np.uint8)
            elif mx > 255.0:
                u8 = np.clip(np.round(arr * (255.0 / mx)), 0, 255).astype(np.uint8)
            else:
                u8 = np.clip(np.round(arr), 0, 255).astype(np.uint8)
            return Image.fromarray(u8).convert("RGB")
        return raw_im.convert("RGB")


def heal_perimeter_edge_artifacts(
    sheet_img: Image.Image,
    paper_rgb: Sequence[float],
) -> Tuple[Image.Image, List[Dict[str, Any]]]:
    """
    Memory-efficient general-purpose perimeter scanner-tear / dark edge-notch / corner-smudge cleaner.
    Operates strictly on thin uint8 perimeter strips (zero full-frame float32 allocation!).
    Detects any continuous parallel neatline inside each strip first so dark scanner tears/holes
    touching the cut edge EXTERIOR to a neatline are healed cleanly while leaving the neatline
    100% razor-sharp and untouched.
    """
    out_u8 = np.asarray(sheet_img, dtype=np.uint8).copy()
    h, w, _ = out_u8.shape
    ref = np.array(paper_rgb, dtype=np.float32)
    min_dim = min(w, h)
    depth = max(14, int(round(0.0115 * min_dim)))
    d_ext = min(min_dim // 4, depth + 12)
    max_span_y = max(56, int(round(0.05 * h)))
    max_span_x = max(56, int(round(0.05 * w)))

    rng = np.random.default_rng(1337)
    records: List[Dict[str, Any]] = []

    def process_side(side: str) -> None:
        if side == "left":
            sub = out_u8[:, :d_ext, :].astype(np.float32)
        elif side == "right":
            sub = out_u8[:, w - d_ext :, :][:, ::-1, :].astype(np.float32)
        elif side == "top":
            sub = np.transpose(out_u8[:d_ext, :, :], (1, 0, 2)).astype(np.float32)
        else:
            sub = np.transpose(out_u8[h - d_ext :, :, :][::-1, :, :], (1, 0, 2)).astype(np.float32)

        L = sub.shape[0]
        if L < 32 or d_ext < 8:
            return

        sub_g = _luminance(sub)
        ref_g_scalar = float(_luminance(ref))
        col_dark_frac = np.mean((ref_g_scalar - sub_g) > 45.0, axis=0)
        neat_cols = np.where(col_dark_frac[2:] >= 0.28)[0] + 2
        global_neat_col: Optional[int] = int(neat_cols[0]) if len(neat_cols) > 0 else None

        # Clean local paper reference along L from inner clean cols
        ref_cols_lo = min(d_ext - 4, global_neat_col + 3) if (global_neat_col is not None and global_neat_col >= 3) else max(4, depth - 2)
        ref_cols_hi = d_ext
        ref_band = sub[:, ref_cols_lo:ref_cols_hi, :] if ref_cols_hi > ref_cols_lo + 1 else sub[:, max(2, d_ext // 2) :, :]
        interior_ref = np.median(ref_band, axis=1)
        bad_ref = np.linalg.norm(interior_ref - ref[None, :], axis=1) > 22.0
        interior_ref[bad_ref] = ref
        rad = max(24, L // 40)
        k = 2 * rad + 1
        pad_r = np.pad(interior_ref, ((rad, rad), (0, 0)), mode="edge")
        csum = np.cumsum(np.vstack([np.zeros((1, 3), dtype=np.float32), pad_r]), axis=0)
        local_ref = (csum[k:] - csum[:-k]) / float(k)

        ref_g = _luminance(local_ref)[:, None]
        dark_drop = ref_g - sub_g
        diff_v = sub - local_ref[:, None, :]
        lum_v = diff_v.mean(axis=2, keepdims=True)
        chroma_dev = np.linalg.norm(diff_v - lum_v, axis=2)

        anom = (dark_drop > 28.0) | ((chroma_dev > 6.5) & (np.linalg.norm(diff_v, axis=2) > 8.5))
        max_tear_depth = min(depth, global_neat_col - 1) if (global_neat_col is not None and global_neat_col >= 3) else depth

        # Tear/smudge MUST directly touch the actual outer cut edge (col 0..1), NEVER an interior
        # handwritten letter starting 3-4px inside clean blank paper (e.g. cursive 'G' in corner)!
        edge_touch = np.any(anom[:, :2], axis=1)
        if not np.any(edge_touch):
            return

        idx = np.where(edge_touch)[0]
        groups: List[Tuple[int, int]] = []
        s = e = int(idx[0])
        for v in idx[1:]:
            iv = int(v)
            if iv <= e + 8:
                e = iv
            else:
                groups.append((s, e))
                s = e = iv
        groups.append((s, e))

        max_span = max_span_y if side in ("left", "right") else max_span_x
        strip_heal_mask = np.zeros((L, d_ext), dtype=np.float32)
        side_recs: List[Dict[str, Any]] = []

        for gs, ge in groups:
            span = ge - gs + 1
            if span < 3 or span > max_span:
                continue
            y0_b = max(0, gs - 4)
            y1_b = min(L, ge + 5)

            # Detect any slightly-tilted continuous parallel neatline LOCALLY right above & below [gs..ge]!
            # Use core dark threshold (>75 gray drop) so we lock onto the true ink neatline column
            # rather than 1-2px of outer anti-aliasing, healing the full tear right up to the neatline edge.
            local_neat: Optional[int] = global_neat_col
            above_lo, above_hi = max(0, gs - 80), max(0, gs - 6)
            below_lo, below_hi = min(L, ge + 6), min(L, ge + 80)
            flank_rows = []
            if above_hi - above_lo >= 16:
                flank_rows.append(dark_drop[above_lo:above_hi, :] > 72.0)
            if below_hi - below_lo >= 16:
                flank_rows.append(dark_drop[below_lo:below_hi, :] > 72.0)
            if flank_rows:
                flank = np.vstack(flank_rows)
                flank_frac = np.mean(flank, axis=0)
                flank_cols = np.where(flank_frac[2:] >= 0.45)[0] + 2
                if len(flank_cols) > 0:
                    c_flank = int(flank_cols[0])
                    local_neat = c_flank if local_neat is None else min(local_neat, c_flank)

            if local_neat is not None and local_neat >= 3:
                tear_stop = min(depth, local_neat)
                band_use = anom[y0_b:y1_b, :tear_stop]
            else:
                tear_stop = depth
                if np.any(anom[y0_b:y1_b, depth:]):
                    continue
                band_use = anom[y0_b:y1_b, :tear_stop]

            pen_cols = np.where(np.any(band_use, axis=0))[0]
            if len(pen_cols) == 0:
                continue
            max_pen = int(pen_cols.max()) + 1
            pad_start = max(0, gs - 6)
            pad_end = min(L, ge + 7)
            pad_pen = min(tear_stop, max_pen + 2)

            local_anom = anom[pad_start:pad_end, :pad_pen].astype(np.float32)
            patch_m = np.zeros_like(local_anom)
            for r_i in range(local_anom.shape[0]):
                cols_r = np.where(local_anom[r_i] > 0.5)[0]
                if len(cols_r) > 0:
                    c_end = min(pad_pen, int(cols_r.max()) + 2)
                    patch_m[r_i, :c_end] = 1.0
            pm_im = Image.fromarray((patch_m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=1.2))
            patch_m = np.clip(np.asarray(pm_im, dtype=np.float32) / 255.0 * 1.35, 0.0, 1.0)
            patch_m = np.maximum(patch_m, local_anom)
            if local_neat is not None and pad_pen > local_neat:
                patch_m[:, local_neat:] = 0.0

            strip_heal_mask[pad_start:pad_end, :pad_pen] = np.maximum(
                strip_heal_mask[pad_start:pad_end, :pad_pen], patch_m
            )
            rec = {
                "side": side,
                "pos": [gs, ge],
                "depth_px": max_pen,
                "tear_stop": tear_stop,
                "exterior_to_neatline": local_neat is not None,
            }
            side_recs.append(rec)
            records.append(rec)

        if not side_recs:
            return

        max_edit_col = max(r["tear_stop"] for r in side_recs)
        sub_out = sub[:, :max_edit_col, :].copy()
        for rec in side_recs:
            gs, ge = rec["pos"]
            ts_c = rec["tear_stop"]
            ry0, ry1 = max(0, gs - 28), min(L, ge + 29)
            sub_m = strip_heal_mask[ry0:ry1, :ts_c]
            cand_rgb = sub[ry0:ry1, :ts_c, :]
            cand_clean = cand_rgb[sub_m < 0.05]
            loc_med_ref = np.median(local_ref[ry0:ry1], axis=0)
            if len(cand_clean) >= 16:
                keep = np.linalg.norm(cand_clean - loc_med_ref[None, :], axis=1) < 16.0
                good = cand_clean[keep] if np.sum(keep) >= 16 else cand_clean
                local_col = np.median(good, axis=0)
                local_std = np.clip(np.std(good, axis=0), 0.8, 3.0)
            else:
                local_col = loc_med_ref
                local_std = np.array([1.8, 1.8, 1.8], dtype=np.float32)

            sh_p, sw_p = sub_m.shape
            lum_n = rng.normal(0.0, 1.0, (sh_p, sw_p, 1)).astype(np.float32)
            chr_n = rng.normal(0.0, 0.35, (sh_p, sw_p, 3)).astype(np.float32)
            fill = local_col[None, None, :] + (lum_n * 0.85 + chr_n * 0.35) * local_std[None, None, :]
            a = sub_m[..., None]
            sub_out[ry0:ry1, :ts_c] = a * fill + (1.0 - a) * sub_out[ry0:ry1, :ts_c]

        healed_u8 = np.clip(np.round(sub_out), 0, 255).astype(np.uint8)
        if side == "left":
            out_u8[:, :max_edit_col, :] = healed_u8
        elif side == "right":
            out_u8[:, w - max_edit_col :, :] = healed_u8[:, ::-1, :]
        elif side == "top":
            out_u8[:max_edit_col, :, :] = np.transpose(healed_u8, (1, 0, 2))
        else:
            out_u8[h - max_edit_col :, :, :] = np.transpose(healed_u8, (1, 0, 2))[::-1, :, :]

    for s in ("left", "right", "top", "bottom"):
        process_side(s)

    return Image.fromarray(out_u8), records


def detect_map_geometry(img: Image.Image) -> Tuple[MapGeometry, Image.Image]:
    """
    Detect:
      1. Outer synthetic mat / canvas padding seam (mat_box)
      2. Scanner-bed dark/cool border trim (sheet_box — 100% pure authentic vintage paper,
         distinguishing real long neatlines from tiny edge tears/notches!)
      3. General-purpose perimeter tear / corner smudge healing strictly at cut edges
      4. Cartographic ink bounds (ink_box & structural_ink_box — zero clipping guarantee)
    Returns (MapGeometry, clean_sheet_img_at_native_resolution).
    """
    src_w, src_h = img.size
    max_dim = max(src_w, src_h)
    work_scale = min(1.0, 2400.0 / float(max_dim))
    if work_scale < 0.999:
        ww = max(64, int(round(src_w * work_scale)))
        wh = max(64, int(round(src_h * work_scale)))
        work_im = img.resize((ww, wh), Image.Resampling.LANCZOS)
    else:
        work_scale = 1.0
        work_im = img
    arr = np.asarray(work_im, dtype=np.float32)
    h, w, _ = arr.shape
    gray = _luminance(arr)

    outer_samples = np.concatenate(
        [arr[:4].reshape(-1, 3), arr[-4:].reshape(-1, 3), arr[:, :4].reshape(-1, 3), arr[:, -4:].reshape(-1, 3)],
        axis=0,
    )
    outer_bg_rgb = np.median(outer_samples, axis=0)

    # Stage 2: Outer synthetic mat detection on all 4 sides
    mt, has_t, jt, rgbt, _ = _find_outer_mat_edge(arr, gray, is_row=True, reverse=False)
    mb, has_b, jb, rgbb, _ = _find_outer_mat_edge(arr, gray, is_row=True, reverse=True)
    ml, has_l, jl, rgbl, _ = _find_outer_mat_edge(arr, gray, is_row=False, reverse=False)
    mr, has_r, jr, rgbr, _ = _find_outer_mat_edge(arr, gray, is_row=False, reverse=True)

    my0, my1 = mt, h - mb
    mx0, mx1 = ml, w - mr
    if mx1 <= mx0 + 64 or my1 <= my0 + 64:
        mx0, my0, mx1, my1 = 0, 0, w, h
        mt = mb = ml = mr = 0
        has_t = has_b = has_l = has_r = False

    # Estimate global authentic vintage paper tone + local slowly-varying paper background inside mat_box
    sub = arr[my0:my1, mx0:mx1]
    sh, sw, _ = sub.shape
    sub_g = _luminance(sub)
    p60, p94 = np.percentile(sub_g, [60, 94])
    pmask = (sub_g >= p60) & (sub_g <= p94)
    global_paper = np.median(sub[pmask], axis=0) if np.any(pmask) else np.median(sub.reshape(-1, 3), axis=0)

    bw = max(32, min(sw, sh) // 24)
    bg_seed = sub.copy()
    non_paper = np.linalg.norm(sub - global_paper[None, None, :], axis=2) > 26.0
    bg_seed[non_paper] = global_paper
    bg_small = Image.fromarray(np.clip(bg_seed, 0, 255).astype(np.uint8)).resize(
        (max(8, sw // bw), max(8, sh // bw)), Image.Resampling.BOX
    )
    local_bg = np.asarray(bg_small.resize((sw, sh), Image.Resampling.BILINEAR), dtype=np.float32)
    local_bg_g = _luminance(local_bg)
    diff_g = local_bg_g - sub_g

    # Stage 3: Scanner-bed / cool-gray / dark-shadow edge refinement strictly outside real interior ink/neatlines
    def refine_scanner_edge(
        mat_d: int,
        has_mat: bool,
        jump: np.ndarray,
        rgb: np.ndarray,
        is_row: bool,
        reverse: bool,
    ) -> Tuple[int, int]:
        dim = h if is_row else w
        scan_max = min(int(dim * 0.038), len(rgb) - mat_d - 5)
        if scan_max <= 4:
            return mat_d, 0

        if is_row:
            strip_dg = diff_g if not reverse else diff_g[::-1]
            span = sw
        else:
            strip_dg = diff_g.T if not reverse else diff_g.T[::-1]
            span = sh

        # Locate the first genuine cartographic ink/neatline/corner-inscription stop:
        # Scan 1.2%..98.8% (NEVER excluding corners so inscriptions like "Gift from Publisher" are protected!).
        ink_stop = scan_max
        c0, c1 = int(span * 0.012), int(span * 0.988)
        min_run = max(35, int(span * 0.025))
        for d_in in range(2, scan_max - 4):
            row_dg = strip_dg[d_in, c0:c1]
            strong_mask = row_dg > 52.0
            strong_cnt = int(np.sum(strong_mask))
            strong_frac = strong_cnt / float(max(1, c1 - c0))
            if strong_frac > 0.030 or _longest_true_run(strong_mask) >= min_run:
                ink_stop = d_in
                break
            if strong_cnt >= 20:
                pts = np.where(strong_mask)[0]
                if int(pts[-1] - pts[0]) >= max(100, int(span * 0.06)):
                    ink_stop = d_in
                    break
            # Corner inscription / handwritten margin note protection
            if d_in >= 3 and strong_cnt >= 4 and strong_frac < 0.25:
                pts = np.where(row_dg > 55.0)[0]
                if len(pts) >= 4:
                    p_lo = max(0, int(pts.min()) - 6)
                    p_hi = min(c1 - c0, int(pts.max()) + 7)
                    next_rows = strip_dg[d_in + 1 : d_in + 5, c0 + p_lo : c0 + p_hi]
                    if np.all(np.sum(next_rows > 50.0, axis=1) >= 4):
                        fill_ratio = float(np.mean(next_rows > 50.0))
                        lat_span = int(pts.max() - pts.min())
                        if lat_span >= 22 or fill_ratio < 0.65:
                            ink_stop = d_in
                            break

        ref_end = min(len(rgb) - 1, mat_d + max(6, ink_stop - 3))
        ref_start = max(mat_d + 3, ref_end - max(8, int(dim * 0.010)))
        if ref_end > ref_start + 2:
            local_paper_ref = np.median(rgb[ref_start:ref_end], axis=0)
        else:
            local_paper_ref = global_paper

        limit_in = max(0, ink_stop - 5)
        cut_in = 0
        clean_streak = 0
        # Walk contiguously from mat_d inward and stop once we enter genuine clean vintage paper
        # (>= 6 consecutive clean scanlines) so a neatline jump 35px deeper NEVER pulls the cut inward!
        for d_in in range(0, limit_in):
            idx = mat_d + d_in
            if idx >= len(rgb):
                break
            dev = float(np.linalg.norm(rgb[idx] - local_paper_ref))
            ref_warm = float(local_paper_ref[0] - local_paper_ref[2])
            cur_warm = float(rgb[idx, 0] - rgb[idx, 2])
            warm_drop = ref_warm - cur_warm
            is_border_artifact = (dev > 7.0) or (ref_warm > 20.0 and warm_drop > 8.0) or (jump[idx] > 5.5)
            if is_border_artifact:
                cut_in = d_in + 1
                clean_streak = 0
            else:
                clean_streak += 1
                if clean_streak >= 6:
                    break

        base_pad = max(3, int(round(dim * 0.0028))) if (has_mat or cut_in > 0) else 0
        # Always stay strictly outside ink_stop (at least 2px clearance so corner inscriptions & neatlines are NEVER clipped!)
        final_in = min(max(0, ink_stop - 2), cut_in + base_pad)
        return mat_d + final_in, final_in

    st, trim_t = refine_scanner_edge(mt, has_t, jt, rgbt, is_row=True, reverse=False)
    sb, trim_b = refine_scanner_edge(mb, has_b, jb, rgbb, is_row=True, reverse=True)
    sl, trim_l = refine_scanner_edge(ml, has_l, jl, rgbl, is_row=False, reverse=False)
    sr, trim_r = refine_scanner_edge(mr, has_r, jr, rgbr, is_row=False, reverse=True)

    sy0_w, sy1_w = st, h - sb
    sx0_w, sx1_w = sl, w - sr

    # Map mat_box & sheet_box back to native resolution
    inv = 1.0 / work_scale

    def scale_box(b: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
        x0 = max(0, min(src_w - 1, int(round(b[0] * inv))))
        y0 = max(0, min(src_h - 1, int(round(b[1] * inv))))
        x1 = max(x0 + 1, min(src_w, int(round(b[2] * inv))))
        y1 = max(y0 + 1, min(src_h, int(round(b[3] * inv))))
        return (x0, y0, x1, y1)

    mat_box = scale_box((mx0, my0, mx1, my1))
    sheet_box = scale_box((sx0_w, sy0_w, sx1_w, sy1_w))

    # Re-estimate authentic paper RGB inside sheet_box
    sheet_arr_w = arr[sy0_w:sy1_w, sx0_w:sx1_w]
    sheet_g_w = _luminance(sheet_arr_w)
    sp65, sp95 = np.percentile(sheet_g_w, [65, 95])
    sp_mask = (sheet_g_w >= sp65) & (sheet_g_w <= sp95)
    paper_rgb = np.median(sheet_arr_w[sp_mask], axis=0) if np.any(sp_mask) else global_paper

    # Crop native sheet & heal any perimeter edge tears / corner smudges BEFORE measuring ink_box!
    native_sheet = img.crop(sheet_box)
    clean_sheet_img, healed_artifacts = heal_perimeter_edge_artifacts(native_sheet, paper_rgb)

    # Stage 4: Measure ink_box & structural_ink_box on the CLEANED sheet (so healed edge tears never pollute ink_box!)
    if work_scale < 0.999:
        csw = max(64, int(round(clean_sheet_img.width * work_scale)))
        csh = max(64, int(round(clean_sheet_img.height * work_scale)))
        clean_work = np.asarray(clean_sheet_img.resize((csw, csh), Image.Resampling.LANCZOS), dtype=np.float32)
    else:
        clean_work = np.asarray(clean_sheet_img, dtype=np.float32)
    ch_w, cw_w, _ = clean_work.shape
    cg_w = _luminance(clean_work)

    # Local paper background on clean_work
    cbw = max(32, min(cw_w, ch_w) // 24)
    c_seed = clean_work.copy()
    c_seed[np.linalg.norm(clean_work - paper_rgb[None, None, :], axis=2) > 26.0] = paper_rgb
    c_bg_sm = Image.fromarray(np.clip(c_seed, 0, 255).astype(np.uint8)).resize(
        (max(8, cw_w // cbw), max(8, ch_w // cbw)), Image.Resampling.BOX
    )
    c_lbg = np.asarray(c_bg_sm.resize((cw_w, ch_w), Image.Resampling.BILINEAR), dtype=np.float32)
    dg_s = _luminance(c_lbg) - cg_w
    dr_s = np.linalg.norm(clean_work - c_lbg, axis=2)

    def extract_ink_rel(dg_thr: float, dr_thr: float, min_nbr: int, min_line_px: int) -> Tuple[int, int, int, int]:
        mask = (dg_s > dg_thr) | (dr_s > dr_thr)
        u = mask.astype(np.uint8)
        p = np.pad(u, 1)
        nbr = (
            p[0:-2, 0:-2] + p[0:-2, 1:-1] + p[0:-2, 2:]
            + p[1:-1, 0:-2] + u + p[1:-1, 2:]
            + p[2:, 0:-2] + p[2:, 1:-1] + p[2:, 2:]
        )
        clean = mask & (nbr >= min_nbr)
        ys = np.where(clean.sum(axis=1) >= min_line_px)[0]
        xs = np.where(clean.sum(axis=0) >= min_line_px)[0]
        if len(ys) == 0 or len(xs) == 0:
            return (0, 0, cw_w, ch_w)
        return (int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1)

    ink_rel_w = extract_ink_rel(dg_thr=32.0, dr_thr=42.0, min_nbr=4, min_line_px=4)
    struct_rel_w = extract_ink_rel(dg_thr=44.0, dr_thr=54.0, min_nbr=5, min_line_px=8)

    sx0_n, sy0_n, sx1_n, sy1_n = sheet_box
    sheet_w_n = sx1_n - sx0_n
    sheet_h_n = sy1_n - sy0_n

    def rel_to_src(rb: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
        rx0 = max(0, min(sheet_w_n - 1, int(round(rb[0] * inv))))
        ry0 = max(0, min(sheet_h_n - 1, int(round(rb[1] * inv))))
        rx1 = max(rx0 + 1, min(sheet_w_n, int(round(rb[2] * inv))))
        ry1 = max(ry0 + 1, min(sheet_h_n, int(round(rb[3] * inv))))
        return (sx0_n + rx0, sy0_n + ry0, sx0_n + rx1, sy0_n + ry1)

    ink_box = rel_to_src(ink_rel_w)
    struct_box = rel_to_src(struct_rel_w)

    sheet_ar = sheet_w_n / float(sheet_h_n)
    natural_orient = "landscape" if sheet_w_n >= sheet_h_n else "portrait"

    geom = MapGeometry(
        src_width=src_w,
        src_height=src_h,
        work_scale=work_scale,
        mat_box=mat_box,
        sheet_box=sheet_box,
        ink_box=ink_box,
        structural_ink_box=struct_box,
        paper_rgb=[round(float(v), 2) for v in paper_rgb],
        outer_bg_rgb=[round(float(v), 2) for v in outer_bg_rgb],
        has_outer_mat={"top": has_t, "bottom": has_b, "left": has_l, "right": has_r},
        scanner_trim_px={
            "top": int(round(trim_t * inv)),
            "bottom": int(round(trim_b * inv)),
            "left": int(round(trim_l * inv)),
            "right": int(round(trim_r * inv)),
        },
        healed_edge_artifacts=healed_artifacts,
        sheet_aspect=round(sheet_ar, 5),
        natural_orientation=natural_orient,
    )
    return geom, clean_sheet_img


# ---------------------------------------------------------------------------
# Stage 5: Zero-Stretch Fit + C1-Continuous Seamless Non-Periodic Paper Extension
# ---------------------------------------------------------------------------

def _clean_paper_strip(strip: np.ndarray, ref_rgb: np.ndarray) -> np.ndarray:
    """Remove any stray ink/pencil/dust outliers from an edge paper strip before sampling."""
    out = strip.copy()
    dev_ref = np.linalg.norm(out - ref_rgb[None, None, :], axis=2)
    valid = dev_ref < 24.0
    local_med = np.median(out[valid], axis=0) if np.sum(valid) > 32 else ref_rgb
    dev = np.linalg.norm(out - local_med[None, None, :], axis=2)
    bad = (dev > 14.0) | (~valid)
    if np.any(bad):
        clean = out[~bad]
        out[bad] = np.median(clean, axis=0) if len(clean) > 32 else local_med
    return out


def _robust_edge_profile_1d(
    edge_strip: np.ndarray,
    axis_collapse: int,
    ref_rgb: np.ndarray,
    med_rad: int,
    smooth_rad: int,
) -> np.ndarray:
    """
    Compute a clean 1D color profile anchored to the EXACT outer boundary strip (narrow 8-14px strip),
    suppressing narrow edge stains/folds/stamps via robust 1D rolling median before gentle smoothing
    so localized stains never project streaks outward while local paper warmth matches pixel-for-pixel.
    """
    cleaned = _clean_paper_strip(edge_strip, ref_rgb)
    # Median across the thin boundary thickness (axis_collapse = 1 for L/R strips, 0 for T/B strips)
    prof = np.median(cleaned, axis=axis_collapse).astype(np.float32)  # (N, 3)
    n = len(prof)
    if n <= 4:
        return prof

    # Fast 1D outlier suppression (rolling window median sampled on strided grid, then interpolated)
    # Rejects narrow folds/pencil marks along the boundary without washing out genuine gradual paper warmth!
    if med_rad >= 4 and n > med_rad * 2:
        step = max(1, med_rad // 4)
        nodes = np.arange(0, n, step)
        if nodes[-1] != n - 1:
            nodes = np.append(nodes, n - 1)
        med_vals = np.empty((len(nodes), 3), dtype=np.float32)
        for idx, pos in enumerate(nodes):
            lo = max(0, int(pos) - med_rad)
            hi = min(n, int(pos) + med_rad + 1)
            med_vals[idx] = np.median(prof[lo:hi], axis=0)
        # Interpolate back to full length N
        x_full = np.arange(n, dtype=np.float32)
        robust = np.empty_like(prof)
        for c in range(3):
            robust[:, c] = np.interp(x_full, nodes.astype(np.float32), med_vals[:, c])
        # Pull only sharp local dips/spikes (> 3.0 RGB away from rolling median) back to rolling median
        dev = np.linalg.norm(prof - robust, axis=1)
        bad = dev > 3.0
        prof = np.where(bad[:, None], robust, prof)

    return _smooth_1d(prof, smooth_rad)


def _smooth_1d(arr: np.ndarray, radius: int) -> np.ndarray:
    """Two-pass 1D box smoothing (triangular/Gaussian-like C1 kernel) along axis 0 for an (N, 3) profile."""
    if radius <= 1 or len(arr) <= 2:
        return arr.copy()
    out = arr.astype(np.float32, copy=True)
    for _ in range(2):
        k = 2 * radius + 1
        pad = np.pad(out, ((radius, radius), (0, 0)), mode="edge")
        csum = np.cumsum(np.vstack([np.zeros((1, out.shape[1]), dtype=np.float32), pad]), axis=0)
        out = (csum[k:] - csum[:-k]) / float(k)
    return out


def _estimate_paper_grain_model(clean_strips: List[np.ndarray]) -> Dict[str, Any]:
    """
    Estimate a 100% non-periodic two-scale RGB paper fiber covariance model directly from the
    map's own high-pass filtered clean vintage paper strips (removes low-frequency stains/smudges
    so ZERO wallpaper blots or periodic 256x256 repeats ever appear!).
    """
    hp_samples: List[np.ndarray] = []
    mid_samples: List[np.ndarray] = []
    for st in clean_strips:
        sh, sw, _ = st.shape
        if sh < 6 or sw < 6:
            continue
        # High-pass micro-fiber (wavelength < ~6px)
        low3 = _box_blur_rgb(st, radius=2)
        hp = st - low3
        # Subtle mid-scale tooth (wavelength ~6-14px, strictly high-passed below blotch scale)
        low6 = _box_blur_rgb(st, radius=5)
        mid = low3 - low6
        hp_flat = hp.reshape(-1, 3)
        mid_flat = mid.reshape(-1, 3)
        # Subsample up to 40k pixels per strip for fast exact covariance
        step = max(1, len(hp_flat) // 40000)
        hp_samples.append(hp_flat[::step])
        mid_samples.append(mid_flat[::step])

    def safe_chol(samples: List[np.ndarray], max_std: float, scale_boost: float) -> np.ndarray:
        if not samples:
            return np.eye(3, dtype=np.float32) * 1.2
        data = np.vstack(samples)
        # Trim extreme 1% outliers before covariance
        mag = np.linalg.norm(data, axis=1)
        thr = float(np.percentile(mag, 98.5)) if len(mag) > 64 else 10.0
        good = data[mag <= max(thr, 1.0)]
        if len(good) < 32:
            good = data
        cov = np.cov(good.T).astype(np.float32)
        if cov.shape != (3, 3) or not np.all(np.isfinite(cov)):
            return np.eye(3, dtype=np.float32) * 1.2
        # Clamp variance gently so noise matches authentic paper without excess grit
        diag = np.sqrt(np.maximum(np.diag(cov), 1e-4))
        cap = np.minimum(1.0, max_std / diag)
        cov = cov * (cap[:, None] * cap[None, :]) * (scale_boost ** 2)
        cov += np.eye(3, dtype=np.float32) * 1e-4
        try:
            return np.linalg.cholesky(cov).astype(np.float32)
        except np.linalg.LinAlgError:
            return np.diag(np.sqrt(np.maximum(np.diag(cov), 0.1))).astype(np.float32)

    return {
        "L_hp": safe_chol(hp_samples, max_std=3.4, scale_boost=1.05),
        "L_mid": safe_chol(mid_samples, max_std=1.8, scale_boost=0.85),
    }


def _generate_nonperiodic_grain(
    h: int,
    w: int,
    model: Dict[str, Any],
    rng: np.random.Generator,
) -> np.ndarray:
    """
    Generate 100% non-periodic, spatially organic two-scale RGB paper grain for any (h, w) strip.
    Zero repeating tiles, zero smudges, exact RGB covariance match to the map's authentic scan!
    """
    if h <= 0 or w <= 0:
        return np.empty((max(0, h), max(0, w), 3), dtype=np.float32)

    # Scale 1: Fine micro-fiber grain (full resolution correlated Gaussian, tiny 1px softening via 3-tap average
    # to match LANCZOS upscaled scan MTF rather than harsh raw single-pixel digital white noise)
    z_hp = rng.standard_normal((h, w, 3), dtype=np.float32)
    g_hp = z_hp @ model["L_hp"].T
    # Fast 3-tap separable softening (0.25, 0.5, 0.25) gives organic paper fiber MTF with ~1.5px correlation
    if w >= 3:
        g_hp[:, 1:-1, :] = 0.22 * g_hp[:, :-2, :] + 0.56 * g_hp[:, 1:-1, :] + 0.22 * g_hp[:, 2:, :]
    if h >= 3:
        g_hp[1:-1, :, :] = 0.22 * g_hp[:-2, :, :] + 0.56 * g_hp[1:-1, :, :] + 0.22 * g_hp[2:, :, :]
    # Restore variance attenuated by 2D 3-tap smoothing (~0.62x -> multiply by 1.55)
    g_hp *= 1.52

    # Scale 2: Subtle medium paper tooth at 1/4 scale bilinearly upsampled (super fast, zero periodic repeats!)
    sh_c = max(4, (h + 3) // 4)
    sw_c = max(4, (w + 3) // 4)
    z_mid = rng.standard_normal((sh_c, sw_c, 3), dtype=np.float32)
    g_mid_small = z_mid @ model["L_mid"].T
    # Bilinear upsample via Pillow (uint8 offset by 128 for speed & low RAM)
    mid_u8 = np.clip(np.round(g_mid_small * 4.0 + 128.0), 0, 255).astype(np.uint8)
    mid_up = np.asarray(Image.fromarray(mid_u8).resize((w, h), Image.Resampling.BILINEAR), dtype=np.float32)
    g_mid = (mid_up - 128.0) * 0.25

    return g_hp + g_mid


def _ink_protection_mask_2d(patch_u8: np.ndarray, local_ref_1d: np.ndarray, axis_prof: int) -> np.ndarray:
    """
    Return a float32 mask in [0, 1] where 1.0 = genuine printed/handwritten dark ink stroke
    (MUST keep 100% original!) and 0.0 = blank vintage paper / low-contrast yellowed edge tape or
    fold shadow (allowed to feather smoothly out over the full paper margin!).
    """
    pf = patch_u8.astype(np.float32)
    ref = local_ref_1d[:, None, :] if axis_prof == 0 else local_ref_1d[None, :, :]
    diff_g = _luminance(ref) - _luminance(pf)
    diff_rgb = np.linalg.norm(pf - ref, axis=2)
    raw = ((diff_g > 24.0) | (diff_rgb > 36.0)).astype(np.float32)
    if not np.any(raw):
        return raw
    im = Image.fromarray((raw * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.8))
    return np.clip(np.asarray(im, dtype=np.float32) / 255.0 * 1.35, 0.0, 1.0)


def _bulk_clean_paper_clearances(placed_u8: np.ndarray, ref_rgb: np.ndarray) -> Tuple[int, int, int, int]:
    """
    Measure the 40th-percentile clean-paper clearance inward from each of the 4 edges of placed_u8.
    - Ignores isolated narrow margin pencil notes (<5% width) or vertical archival tape strips (<3% width)
      so feather width never collapses to 12px.
    - Strictly respects continuous neatlines / cross-sections spanning >60% of the edge so feathers
      and interior probes NEVER step across a neatline into colored map interior!
    """
    h, w, _ = placed_u8.shape
    max_scan_x = max(16, min(w // 6, 360))
    max_scan_y = max(16, min(h // 6, 360))
    ref_g = float(_luminance(ref_rgb))

    def ray_clearances(strip_u8: np.ndarray, is_row: bool) -> int:
        arr = strip_u8.astype(np.float32) if is_row else np.transpose(strip_u8, (1, 0, 2)).astype(np.float32)
        depth, span, _ = arr.shape
        xs = np.linspace(int(span * 0.12), max(int(span * 0.12) + 1, int(span * 0.88) - 1), 64).astype(int)
        rays = arr[:, xs, :]
        rays_g = _luminance(rays)
        dg = ref_g - rays_g
        dr = np.linalg.norm(rays - ref_rgb[None, None, :], axis=2)
        ink = (dg > 34.0) | (dr > 44.0)
        clears = []
        for j in range(ink.shape[1]):
            hits = np.where(ink[:, j])[0]
            clears.append(int(hits[0]) if len(hits) > 0 else depth)
        return int(round(float(np.percentile(clears, 40))))

    c_t = ray_clearances(placed_u8[:max_scan_y, :, :], is_row=True)
    c_b = ray_clearances(placed_u8[h - max_scan_y :, :, :][::-1, :, :], is_row=True)
    c_l = ray_clearances(placed_u8[:, :max_scan_x, :], is_row=False)
    c_r = ray_clearances(placed_u8[:, w - max_scan_x :, :][:, ::-1, :], is_row=False)
    return (c_l, c_t, c_r, c_b)


def audit_seams_windowed(
    out_u8: np.ndarray,
    px0: int,
    py0: int,
    px1: int,
    py1: int,
    feathers: Tuple[int, int, int, int],
    ref_rgb: np.ndarray,
) -> Dict[str, Any]:
    """
    Honest, blind-spot-free windowed seam & corner-junction audit:
      1. Boundary step: slides 96px windows across px0/px1/py0/py1 (outer_pad vs inner_boundary).
      2. Full-feather tonal delta: slides 96px windows comparing outer_pad right outside px0/px1/py0/py1
         against clean paper strictly INTERIOR PAST THE FEATHER (px0 + fl + 4 .. px0 + fl + 28),
         catching any vignette mismatch or broad tonal band that a narrow boundary probe would miss!
      3. Corner-junction lines: audits all 8 corner junction lines (y=py0/py1 and x=px0/px1).
    """
    out_h, out_w, _ = out_u8.shape
    pad_l, pad_t = px0, py0
    pad_r, pad_b = out_w - px1, out_h - py1
    fl, ft, fr, fb = feathers

    def paper_med(patch: np.ndarray) -> Optional[np.ndarray]:
        if patch.size == 0:
            return None
        pf = patch.reshape(-1, 3).astype(np.float32)
        # Filter out dark ink/neatlines & saturated map fills (>22 RGB away from local paper ref)
        keep = np.linalg.norm(pf - ref_rgb[None, :], axis=1) < 22.0
        if np.sum(keep) < max(16, int(0.65 * len(pf))):
            return None
        return np.median(pf[keep], axis=0)

    win = 96
    stride = 48
    d_probe = 8
    d_deep = 16
    extended_sides: List[str] = []
    boundary_stats: Dict[str, Dict[str, float]] = {}
    full_feather_stats: Dict[str, Dict[str, float]] = {}

    def scan_side(side: str) -> None:
        b_steps: List[float] = []
        f_steps: List[float] = []
        if side == "left" and pad_l > d_probe:
            extended_sides.append("left")
            in_lo = min(out_w - 1, px0 + fl + 4)
            in_hi = min(out_w, in_lo + d_deep)
            out_lo = max(0, px0 - 18)
            for y in range(py0 + 16, max(py0 + 17, py1 - 16 - win), stride):
                a = paper_med(out_u8[y : y + win, px0 - d_probe : px0])
                b = paper_med(out_u8[y : y + win, px0 + 2 : min(out_w, px0 + 2 + d_probe)])
                if a is not None and b is not None:
                    b_steps.append(float(np.linalg.norm(a - b)))
                oa = paper_med(out_u8[y : y + win, out_lo : max(out_lo + 1, px0 - 2)])
                ib = paper_med(out_u8[y : y + win, in_lo:in_hi])
                if oa is not None and ib is not None:
                    f_steps.append(float(np.linalg.norm(oa - ib)))
        elif side == "right" and pad_r > d_probe:
            extended_sides.append("right")
            in_hi = max(1, px1 - fr - 4)
            in_lo = max(0, in_hi - d_deep)
            out_hi = min(out_w, px1 + 18)
            for y in range(py0 + 16, max(py0 + 17, py1 - 16 - win), stride):
                a = paper_med(out_u8[y : y + win, px1 : min(out_w, px1 + d_probe)])
                b = paper_med(out_u8[y : y + win, max(0, px1 - 2 - d_probe) : max(1, px1 - 2)])
                if a is not None and b is not None:
                    b_steps.append(float(np.linalg.norm(a - b)))
                oa = paper_med(out_u8[y : y + win, min(out_hi - 1, px1 + 2) : out_hi])
                ib = paper_med(out_u8[y : y + win, in_lo:in_hi])
                if oa is not None and ib is not None:
                    f_steps.append(float(np.linalg.norm(oa - ib)))
        elif side == "top" and pad_t > d_probe:
            extended_sides.append("top")
            in_lo = min(out_h - 1, py0 + ft + 4)
            in_hi = min(out_h, in_lo + d_deep)
            out_lo = max(0, py0 - 18)
            for x in range(px0 + 16, max(px0 + 17, px1 - 16 - win), stride):
                a = paper_med(out_u8[py0 - d_probe : py0, x : x + win])
                b = paper_med(out_u8[py0 + 2 : min(out_h, py0 + 2 + d_probe), x : x + win])
                if a is not None and b is not None:
                    b_steps.append(float(np.linalg.norm(a - b)))
                oa = paper_med(out_u8[out_lo : max(out_lo + 1, py0 - 2), x : x + win])
                ib = paper_med(out_u8[in_lo:in_hi, x : x + win])
                if oa is not None and ib is not None:
                    f_steps.append(float(np.linalg.norm(oa - ib)))
        elif side == "bottom" and pad_b > d_probe:
            extended_sides.append("bottom")
            in_hi = max(1, py1 - fb - 4)
            in_lo = max(0, in_hi - d_deep)
            out_hi = min(out_h, py1 + 18)
            for x in range(px0 + 16, max(px0 + 17, px1 - 16 - win), stride):
                a = paper_med(out_u8[py1 : min(out_h, py1 + d_probe), x : x + win])
                b = paper_med(out_u8[max(0, py1 - 2 - d_probe) : max(1, py1 - 2), x : x + win])
                if a is not None and b is not None:
                    b_steps.append(float(np.linalg.norm(a - b)))
                oa = paper_med(out_u8[min(out_hi - 1, py1 + 2) : out_hi, x : x + win])
                ib = paper_med(out_u8[in_lo:in_hi, x : x + win])
                if oa is not None and ib is not None:
                    f_steps.append(float(np.linalg.norm(oa - ib)))

        if b_steps:
            boundary_stats[side] = {
                "median": round(float(np.median(b_steps)), 2),
                "p95": round(float(np.percentile(b_steps, 95)), 2),
                "max": round(float(np.max(b_steps)), 2),
                "windows": len(b_steps),
            }
        if f_steps:
            full_feather_stats[side] = {
                "median": round(float(np.median(f_steps)), 2),
                "p95": round(float(np.percentile(f_steps, 95)), 2),
                "max": round(float(np.max(f_steps)), 2),
                "windows": len(f_steps),
            }

    for s in ("left", "right", "top", "bottom"):
        scan_side(s)

    corner_steps: Dict[str, float] = {}

    def probe_line(a_patch: np.ndarray, b_patch: np.ndarray) -> float:
        if a_patch.size == 0 or b_patch.size == 0:
            return 0.0
        ma = np.median(a_patch.reshape(-1, 3).astype(np.float32), axis=0)
        mb = np.median(b_patch.reshape(-1, 3).astype(np.float32), axis=0)
        return round(float(np.linalg.norm(ma - mb)), 2)

    if pad_l > d_probe and pad_t > d_probe:
        corner_steps["tl_horiz"] = probe_line(out_u8[py0 - d_probe : py0, :px0], out_u8[py0 : py0 + d_probe, :px0])
        corner_steps["tl_vert"] = probe_line(out_u8[:py0, px0 - d_probe : px0], out_u8[:py0, px0 : px0 + d_probe])
    if pad_r > d_probe and pad_t > d_probe:
        corner_steps["tr_horiz"] = probe_line(out_u8[py0 - d_probe : py0, px1:], out_u8[py0 : py0 + d_probe, px1:])
        corner_steps["tr_vert"] = probe_line(out_u8[:py0, px1 - d_probe : px1], out_u8[:py0, px1 : px1 + d_probe])
    if pad_l > d_probe and pad_b > d_probe:
        corner_steps["bl_horiz"] = probe_line(out_u8[py1 - d_probe : py1, :px0], out_u8[py1 : py1 + d_probe, :px0])
        corner_steps["bl_vert"] = probe_line(out_u8[py1:, px0 - d_probe : px0], out_u8[py1:, px0 : px0 + d_probe])
    if pad_r > d_probe and pad_b > d_probe:
        corner_steps["br_horiz"] = probe_line(out_u8[py1 - d_probe : py1, px1:], out_u8[py1 : py1 + d_probe, px1:])
        corner_steps["br_vert"] = probe_line(out_u8[py1:, px1 - d_probe : px1], out_u8[py1:, px1 : px1 + d_probe])

    max_b_p95 = max((v["p95"] for v in boundary_stats.values()), default=0.0)
    max_b_med = max((v["median"] for v in boundary_stats.values()), default=0.0)
    max_ff_med = max((v["median"] for v in full_feather_stats.values()), default=0.0)
    max_ff_p95 = max((v["p95"] for v in full_feather_stats.values()), default=0.0)
    max_corner = max(corner_steps.values(), default=0.0)

    seam_pass = (
        (max_b_p95 <= 3.5)
        and (max_ff_med <= 3.5)
        and (max_ff_p95 <= 5.5)
        and (max_corner <= 3.0)
    )

    return {
        "extended_sides": extended_sides,
        "pad_px": {"left": pad_l, "top": pad_t, "right": pad_r, "bottom": pad_b},
        "feather_px": {"left": fl, "top": ft, "right": fr, "bottom": fb},
        "boundary_window_stats": boundary_stats,
        "full_feather_window_stats": full_feather_stats,
        "corner_junction_steps": corner_steps,
        "max_median_rgb_step": round(max_b_med, 2),
        "max_p95_rgb_step": round(max_b_p95, 2),
        "max_full_feather_med_rgb": round(max_ff_med, 2),
        "max_full_feather_p95_rgb": round(max_ff_p95, 2),
        "max_corner_rgb_step": round(max_corner, 2),
        "max_seam_rgb_step": round(max(max_b_p95, max_ff_p95, max_corner), 2),
        "seam_pass": seam_pass,
    }


def fit_sheet_to_prodigi(
    sheet_img: Image.Image,
    ink_rel: Tuple[int, int, int, int],
    struct_ink_rel: Tuple[int, int, int, int],
    target: PrintTarget,
    paper_rgb: Sequence[float],
) -> Tuple[Image.Image, Dict[str, Any]]:
    """
    Fit authentic vintage paper sheet to exact Prodigi print area (target.width, target.height):
      - NEVER stretches (strictly isotropic scaling, aspect_stretch_ratio == 1.0).
      - NEVER clips cartographic ink (neatlines, titles, legends, cross-sections, marginalia).
      - Enforces framed rebate safe clearance on BOTH structural ink (>= 8.0mm) AND strict ink (>= 6.5mm).
      - Uses exact boundary-anchored color profiles + wide ink-protected paper feathering +
        C1-continuous corner interpolation (alpha = dy^2/(dx^2+dy^2)) + non-periodic two-scale RGB paper grain!
    """
    sw, sh = sheet_img.size
    out_w, out_h = target.width, target.height
    target_ar = out_w / float(out_h)
    sheet_ar = sw / float(sh)

    ix0, iy0, ix1, iy1 = ink_rel
    sx0_i, sy0_i, sx1_i, sy1_i = struct_ink_rel

    rebate_px = int(round((target.rebate_mm / 25.4) * target.dpi)) if target.delivery_format == "framed" else 0
    min_unframed_px = max(12, int(round(min(out_w, out_h) * 0.012)))
    safe_margin_px = max(rebate_px, min_unframed_px)

    # Strict ink safe margin: on framed prints, ALWAYS >= 6.5mm (strictly inside the 6mm physical frame lip!)
    strict_safe_mm = max(6.5, target.rebate_mm * 0.85) if target.delivery_format == "framed" else 0.0
    strict_safe_px = (
        int(round((strict_safe_mm / 25.4) * target.dpi))
        if target.delivery_format == "framed"
        else max(8, int(round(min_unframed_px * 0.65)))
    )

    # Check Case A: Pure authentic-paper crop ONLY when ALL 4 sides preserve >= 1.5% margin
    # AND integer crop hits target_ar with ZERO stretching (< 0.05% aspect rounding tolerance)!
    used_mode = "seamless_paper_fit"
    pure_crop_box: Optional[Tuple[int, int, int, int]] = None

    if target.delivery_format == "unframed":
        min_keep = max(8, int(round(min(sw, sh) * 0.015)))
        has_all_four = (
            min(ix0, sx0_i) >= min_keep
            and min(sw - ix1, sw - sx1_i) >= min_keep
            and min(iy0, sy0_i) >= min_keep
            and min(sh - iy1, sh - sy1_i) >= min_keep
        )
        if has_all_four:
            avail_l = max(0, min(ix0, sx0_i) - min_keep)
            avail_r = max(0, min(sw - ix1, sw - sx1_i) - min_keep)
            avail_t = max(0, min(iy0, sy0_i) - min_keep)
            avail_b = max(0, min(sh - iy1, sh - sy1_i) - min_keep)

            cand: Optional[Tuple[int, int, int, int]] = None
            if sheet_ar >= target_ar:
                need_w = int(round(sh * target_ar))
                trim_total = sw - need_w
                if 0 <= trim_total <= (avail_l + avail_r):
                    tl = min(avail_l, int(round(trim_total * (avail_l / max(1, avail_l + avail_r)))))
                    tr = trim_total - tl
                    if tr > avail_r:
                        tr = avail_r
                        tl = trim_total - tr
                    if 0 <= tl <= avail_l and 0 <= tr <= avail_r:
                        cand = (tl, 0, sw - tr, sh)
            else:
                need_h = int(round(sw / target_ar))
                trim_total = sh - need_h
                if 0 <= trim_total <= (avail_t + avail_b):
                    tt = min(avail_t, int(round(trim_total * (avail_t / max(1, avail_t + avail_b)))))
                    tb = trim_total - tt
                    if tb > avail_b:
                        tb = avail_b
                        tt = trim_total - tb
                    if 0 <= tt <= avail_t and 0 <= tb <= avail_b:
                        cand = (0, tt, sw, sh - tb)

            # Enforce strict zero-stretch tolerance (< 0.05% AR difference)
            if cand is not None:
                cw_c, ch_c = cand[2] - cand[0], cand[3] - cand[1]
                if abs((cw_c / float(ch_c)) / target_ar - 1.0) < 0.0005:
                    pure_crop_box = cand

    if pure_crop_box is not None:
        used_mode = "pure_authentic_paper_crop"
        cx0, cy0, cx1, cy1 = pure_crop_box
        cropped = sheet_img.crop((cx0, cy0, cx1, cy1))
        final_img = cropped.resize((out_w, out_h), Image.Resampling.LANCZOS)
        scale_x = out_w / float(cx1 - cx0)
        scale_y = out_h / float(cy1 - cy0)
        ink_out = (
            int(round((ix0 - cx0) * scale_x)),
            int(round((iy0 - cy0) * scale_y)),
            int(round((ix1 - cx0) * scale_x)),
            int(round((iy1 - cy0) * scale_y)),
        )
        struct_out = (
            int(round((sx0_i - cx0) * scale_x)),
            int(round((sy0_i - cy0) * scale_y)),
            int(round((sx1_i - cx0) * scale_x)),
            int(round((sy1_i - cy0) * scale_y)),
        )
        struct_clr_px = int(min(struct_out[0], struct_out[1], out_w - struct_out[2], out_h - struct_out[3]))
        ink_clr_px = int(min(ink_out[0], ink_out[1], out_w - ink_out[2], out_h - ink_out[3]))
        metrics = {
            "fit_mode": used_mode,
            "scale_factor": round(scale_x, 5),
            "aspect_stretch_ratio": 1.0,
            "placed_sheet_box": [0, 0, out_w, out_h],
            "ink_box_out": list(ink_out),
            "structural_ink_box_out": list(struct_out),
            "min_ink_clearance_px": struct_clr_px,
            "min_ink_clearance_mm": round(struct_clr_px / target.dpi * 25.4, 2),
            "struct_min_margin_mm": round(struct_clr_px / target.dpi * 25.4, 2),
            "ink_min_margin_mm": round(ink_clr_px / target.dpi * 25.4, 2),
            "rebate_safe_mm_required": target.rebate_mm,
            "rebate_safe_pass": True,
            "seam_audit": {
                "extended_sides": [],
                "feather_px": {"left": 0, "top": 0, "right": 0, "bottom": 0},
                "boundary_window_stats": {},
                "full_feather_window_stats": {},
                "corner_junction_steps": {},
                "max_median_rgb_step": 0.0,
                "max_p95_rgb_step": 0.0,
                "max_full_feather_med_rgb": 0.0,
                "max_full_feather_p95_rgb": 0.0,
                "max_corner_rgb_step": 0.0,
                "max_seam_rgb_step": 0.0,
                "seam_pass": True,
            },
        }
        return final_img, metrics

    # Case B: Exact Isotropic Scale + C1-Continuous Seamless Non-Periodic Vintage Paper Extension
    # Compute exact upper bound on isotropic scale satisfying BOTH structural ink AND strict ink constraints
    # simultaneously (including all asymmetric single-side bounds!).
    struct_w = max(1, sx1_i - sx0_i)
    struct_h = max(1, sy1_i - sy0_i)
    strict_w = max(1, ix1 - ix0)
    strict_h = max(1, iy1 - iy0)

    scale_x_candidates = [
        out_w / float(sw),
        max(64, out_w - 2 * safe_margin_px) / float(struct_w),
        max(64, out_w - safe_margin_px) / float(max(1, sx1_i)),
        max(64, out_w - safe_margin_px) / float(max(1, sw - sx0_i)),
        max(64, out_w - 2 * strict_safe_px) / float(strict_w),
        max(64, out_w - strict_safe_px) / float(max(1, ix1)),
        max(64, out_w - strict_safe_px) / float(max(1, sw - ix0)),
        # Cross-constraint: left structural + right strict, and left strict + right structural
        max(64, out_w - safe_margin_px - strict_safe_px) / float(max(1, ix1 - sx0_i)),
        max(64, out_w - safe_margin_px - strict_safe_px) / float(max(1, sx1_i - ix0)),
    ]
    scale_y_candidates = [
        out_h / float(sh),
        max(64, out_h - 2 * safe_margin_px) / float(struct_h),
        max(64, out_h - safe_margin_px) / float(max(1, sy1_i)),
        max(64, out_h - safe_margin_px) / float(max(1, sh - sy0_i)),
        max(64, out_h - 2 * strict_safe_px) / float(strict_h),
        max(64, out_h - strict_safe_px) / float(max(1, iy1)),
        max(64, out_h - strict_safe_px) / float(max(1, sh - iy0)),
        max(64, out_h - safe_margin_px - strict_safe_px) / float(max(1, iy1 - sy0_i)),
        max(64, out_h - safe_margin_px - strict_safe_px) / float(max(1, sy1_i - iy0)),
    ]
    scale = min(min(scale_x_candidates), min(scale_y_candidates))

    placed_w = max(1, int(round(sw * scale)))
    placed_h = max(1, int(round(sh * scale)))
    placed_img = sheet_img.resize((placed_w, placed_h), Image.Resampling.LANCZOS)
    placed_u8 = np.asarray(placed_img, dtype=np.uint8)

    # Exact closed-form feasible placement interval [px0_lo, px0_hi] & [py0_lo, py0_hi]
    # satisfying BOTH structural ink >= safe_margin_px AND strict ink >= strict_safe_px!
    sx0_s, sy0_s = int(round(sx0_i * scale)), int(round(sy0_i * scale))
    sx1_s, sy1_s = int(round(sx1_i * scale)), int(round(sy1_i * scale))
    ix0_s, iy0_s = int(round(ix0 * scale)), int(round(iy0 * scale))
    ix1_s, iy1_s = int(round(ix1 * scale)), int(round(iy1 * scale))

    px0_lo = max(0, safe_margin_px - sx0_s, strict_safe_px - ix0_s)
    px0_hi = min(out_w - placed_w, out_w - safe_margin_px - sx1_s, out_w - strict_safe_px - ix1_s)
    py0_lo = max(0, safe_margin_px - sy0_s, strict_safe_px - iy0_s)
    py0_hi = min(out_h - placed_h, out_h - safe_margin_px - sy1_s, out_h - strict_safe_px - iy1_s)

    # Handle +/- 1px rounding cleanly
    if px0_lo > px0_hi:
        px0_mid = max(0, min(out_w - placed_w, (px0_lo + px0_hi) // 2))
        px0_lo = px0_hi = px0_mid
    if py0_lo > py0_hi:
        py0_mid = max(0, min(out_h - placed_h, (py0_lo + py0_hi) // 2))
        py0_lo = py0_hi = py0_mid

    # Optically center structural ink inside feasible interval
    ink_cx = (sx0_s + sx1_s) * 0.5
    ink_cy = (sy0_s + sy1_s) * 0.5
    px0 = int(round(out_w * 0.5 - ink_cx))
    py0 = int(round(out_h * 0.5 - ink_cy))
    px0 = max(px0_lo, min(px0_hi, px0))
    py0 = max(py0_lo, min(py0_hi, py0))

    px1 = px0 + placed_w
    py1 = py0 + placed_h
    pad_l, pad_t = px0, py0
    pad_r, pad_b = out_w - px1, out_h - py1

    ref_rgb = np.array(paper_rgb, dtype=np.float32)

    if pad_l == 0 and pad_t == 0 and pad_r == 0 and pad_b == 0:
        final_img = placed_img
        seam_audit = {
            "extended_sides": [],
            "feather_px": {"left": 0, "top": 0, "right": 0, "bottom": 0},
            "boundary_window_stats": {},
            "full_feather_window_stats": {},
            "corner_junction_steps": {},
            "max_median_rgb_step": 0.0,
            "max_p95_rgb_step": 0.0,
            "max_full_feather_med_rgb": 0.0,
            "max_full_feather_p95_rgb": 0.0,
            "max_corner_rgb_step": 0.0,
            "max_seam_rgb_step": 0.0,
            "seam_pass": True,
        }
    else:
        # 1. Measure bulk 40th-percentile clean-paper clearances (strictly outside neatlines while
        #    ignoring isolated narrow margin pencil notes / vertical archival tape strips!).
        bulk_l, bulk_t, bulk_r, bulk_b = _bulk_clean_paper_clearances(placed_u8, ref_rgb)
        max_f = max(64, int(round(0.024 * min(out_w, out_h))))
        narrow_thr = max(18, int(round(0.0085 * min(out_w, out_h))))

        def compute_feather(pad_v: int, bulk_c: int, cap_dim: int) -> int:
            if pad_v <= 0:
                return 0
            ratio = 0.88 if bulk_c < narrow_thr else 0.72
            f = min(max_f, max(12, int(round(ratio * max(12, bulk_c - 4)))))
            return min(f, max(0, cap_dim // 6))

        fl = compute_feather(pad_l, bulk_l, placed_w)
        fr = compute_feather(pad_r, bulk_r, placed_w)
        ft = compute_feather(pad_t, bulk_t, placed_h)
        fb = compute_feather(pad_b, bulk_b, placed_h)

        # 2. Anchor 1D edge profiles directly to clean INTERIOR paper right where the feather ends
        #    (and ONLY if native margin is genuinely razor-thin <0.85% of short edge, sample clean
        #    interior paper past the neatline so the extended parchment matches interior paper tone!).
        def interior_band_x(is_left: bool, f_w: int, bulk_c: int) -> np.ndarray:
            if bulk_c < narrow_thr:
                lo = max(6, f_w + 6)
                hi = min(placed_w // 5, lo + 32)
            else:
                hi = min(placed_w // 5, max(14, min(max(bulk_c - 2, f_w + 6), f_w + 14)))
                lo = max(4, min(hi - 10, max(4, f_w - 16)))
            if is_left:
                return placed_u8[:, lo:hi, :].astype(np.float32)
            return placed_u8[:, max(0, placed_w - hi) : max(1, placed_w - lo), :].astype(np.float32)

        def interior_band_y(is_top: bool, f_h: int, bulk_c: int) -> np.ndarray:
            if bulk_c < narrow_thr:
                lo = max(6, f_h + 6)
                hi = min(placed_h // 5, lo + 32)
            else:
                hi = min(placed_h // 5, max(14, min(max(bulk_c - 2, f_h + 6), f_h + 14)))
                lo = max(4, min(hi - 10, max(4, f_h - 16)))
            if is_top:
                return placed_u8[lo:hi, :, :].astype(np.float32)
            return placed_u8[max(0, placed_h - hi) : max(1, placed_h - lo), :, :].astype(np.float32)

        med_r_y = max(20, placed_h // 60)
        med_r_x = max(20, placed_w // 60)
        sm_r_y = max(14, placed_h // 90)
        sm_r_x = max(14, placed_w // 90)

        prof_l = _robust_edge_profile_1d(interior_band_x(True, fl or 24, bulk_l), 1, ref_rgb, med_r_y, sm_r_y)
        prof_r = _robust_edge_profile_1d(interior_band_x(False, fr or 24, bulk_r), 1, ref_rgb, med_r_y, sm_r_y)
        prof_t = _robust_edge_profile_1d(interior_band_y(True, ft or 24, bulk_t), 0, ref_rgb, med_r_x, sm_r_x)
        prof_b = _robust_edge_profile_1d(interior_band_y(False, fb or 24, bulk_b), 0, ref_rgb, med_r_x, sm_r_x)

        # Harmonize the 4 corner endpoints smoothly so prof_l[0]==prof_t[0], prof_r[0]==prof_t[-1], etc.
        c_blend = max(24, min(120, min(placed_w, placed_h) // 16))
        ramp = (0.5 * (1.0 + np.cos(np.pi * np.linspace(0.0, 1.0, c_blend, dtype=np.float32))))[:, None]
        for (c_val, p_a, p_b, rev_a, rev_b) in [
            (0.5 * (prof_l[0] + prof_t[0]), prof_l, prof_t, False, False),
            (0.5 * (prof_r[0] + prof_t[-1]), prof_r, prof_t, False, True),
            (0.5 * (prof_l[-1] + prof_b[0]), prof_l, prof_b, True, False),
            (0.5 * (prof_r[-1] + prof_b[-1]), prof_r, prof_b, True, True),
        ]:
            if not rev_a:
                p_a[:c_blend] = ramp * c_val[None, :] + (1.0 - ramp) * p_a[:c_blend]
            else:
                p_a[-c_blend:] = ramp[::-1] * c_val[None, :] + (1.0 - ramp[::-1]) * p_a[-c_blend:]
            if not rev_b:
                p_b[:c_blend] = ramp * c_val[None, :] + (1.0 - ramp) * p_b[:c_blend]
            else:
                p_b[-c_blend:] = ramp[::-1] * c_val[None, :] + (1.0 - ramp[::-1]) * p_b[-c_blend:]

        edge_global = np.median(np.vstack([prof_l, prof_r, prof_t, prof_b]), axis=0)

        grain_strips = [
            _clean_paper_strip(interior_band_x(True, fl or 24, bulk_l), ref_rgb),
            _clean_paper_strip(interior_band_x(False, fr or 24, bulk_r), ref_rgb),
            _clean_paper_strip(interior_band_y(True, ft or 24, bulk_t), ref_rgb),
            _clean_paper_strip(interior_band_y(False, fb or 24, bulk_b), ref_rgb),
        ]
        grain_model = _estimate_paper_grain_model(grain_strips)
        rng = np.random.default_rng(abs(hash((out_w, out_h, placed_w, placed_h))) % (2**32))

        decay_x = max(320.0, out_w * 0.28)
        decay_y = max(320.0, out_h * 0.28)

        def relax_weight(dist: np.ndarray, decay: float) -> np.ndarray:
            t = np.clip(dist / decay, 0.0, 1.0)
            return 0.78 + 0.22 * (0.5 * (1.0 + np.cos(np.pi * t)))

        out_u8 = np.empty((out_h, out_w, 3), dtype=np.uint8)
        out_u8[py0:py1, px0:px1] = placed_u8

        # Extended 1D edge profiles (corner-clamped cleanly at harmonized corner endpoints)
        full_prof_l = np.empty((out_h, 3), dtype=np.float32)
        full_prof_l[py0:py1] = prof_l
        if py0 > 0:
            full_prof_l[:py0] = prof_l[0]
        if py1 < out_h:
            full_prof_l[py1:] = prof_l[-1]

        full_prof_r = np.empty((out_h, 3), dtype=np.float32)
        full_prof_r[py0:py1] = prof_r
        if py0 > 0:
            full_prof_r[:py0] = prof_r[0]
        if py1 < out_h:
            full_prof_r[py1:] = prof_r[-1]

        full_prof_t = np.empty((out_w, 3), dtype=np.float32)
        full_prof_t[px0:px1] = prof_t
        if px0 > 0:
            full_prof_t[:px0] = prof_t[0]
        if px1 < out_w:
            full_prof_t[px1:] = prof_t[-1]

        full_prof_b = np.empty((out_w, 3), dtype=np.float32)
        full_prof_b[px0:px1] = prof_b
        if px0 > 0:
            full_prof_b[:px0] = prof_b[0]
        if px1 < out_w:
            full_prof_b[px1:] = prof_b[-1]

        # 1. Left exterior [py0:py1, :px0] + wide ink-protected left feather [py0:py1, px0:px0+fl]
        if pad_l > 0:
            d = np.arange(pad_l, 0, -1, dtype=np.float32)
            w_d = relax_weight(d, decay_x)[None, :, None]
            base = w_d * full_prof_l[py0:py1, None, :] + (1.0 - w_d) * edge_global[None, None, :]
            g = _generate_nonperiodic_grain(placed_h, pad_l, grain_model, rng)
            out_u8[py0:py1, :px0] = np.clip(np.round(base + g), 0, 255).astype(np.uint8)
            if fl > 0:
                a_1d = (0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, fl, dtype=np.float32))))[None, :]
                orig_u8 = out_u8[py0:py1, px0 : px0 + fl]
                ink_p = _ink_protection_mask_2d(orig_u8, prof_l, axis_prof=0)
                t_e = min(5, fl)
                ink_p[:, :t_e] *= np.linspace(0.0, 1.0, t_e, dtype=np.float32)[None, :]
                a = np.maximum(a_1d, ink_p)[..., None]
                synth = prof_l[:, None, :] + _generate_nonperiodic_grain(placed_h, fl, grain_model, rng)
                out_u8[py0:py1, px0 : px0 + fl] = np.clip(
                    np.round(a * orig_u8.astype(np.float32) + (1.0 - a) * synth), 0, 255
                ).astype(np.uint8)

        # 2. Right exterior [py0:py1, px1:] + wide ink-protected right feather [py0:py1, px1-fr:px1]
        if pad_r > 0:
            d = np.arange(1, pad_r + 1, dtype=np.float32)
            w_d = relax_weight(d, decay_x)[None, :, None]
            base = w_d * full_prof_r[py0:py1, None, :] + (1.0 - w_d) * edge_global[None, None, :]
            g = _generate_nonperiodic_grain(placed_h, pad_r, grain_model, rng)
            out_u8[py0:py1, px1:] = np.clip(np.round(base + g), 0, 255).astype(np.uint8)
            if fr > 0:
                a_1d = (0.5 * (1.0 - np.cos(np.pi * np.linspace(1.0, 0.0, fr, dtype=np.float32))))[None, :]
                orig_u8 = out_u8[py0:py1, px1 - fr : px1]
                ink_p = _ink_protection_mask_2d(orig_u8, prof_r, axis_prof=0)
                t_e = min(5, fr)
                ink_p[:, fr - t_e :] *= np.linspace(1.0, 0.0, t_e, dtype=np.float32)[None, :]
                a = np.maximum(a_1d, ink_p)[..., None]
                synth = prof_r[:, None, :] + _generate_nonperiodic_grain(placed_h, fr, grain_model, rng)
                out_u8[py0:py1, px1 - fr : px1] = np.clip(
                    np.round(a * orig_u8.astype(np.float32) + (1.0 - a) * synth), 0, 255
                ).astype(np.uint8)

        # 3. Top exterior [:py0, :] with C1-continuous corner blend: alpha_vert = dy^2 / (dx^2 + dy^2)!
        #    When dy -> 0 (meeting left/right strip at y=py0): alpha_vert -> 0 -> matches left_c/right_c!
        #    When dx -> 0 (meeting top strip at x=px0/px1):   alpha_vert -> 1 -> matches top_base!
        if pad_t > 0:
            dy = np.arange(pad_t, 0, -1, dtype=np.float32)
            w_dy = relax_weight(dy, decay_y)[:, None, None]
            top_base = w_dy * full_prof_t[None, :, :] + (1.0 - w_dy) * edge_global[None, None, :]
            if pad_l > 0:
                dx = np.arange(pad_l, 0, -1, dtype=np.float32)
                w_dx = relax_weight(dx, decay_x)[None, :, None]
                left_c = w_dx * full_prof_l[:py0, None, :] + (1.0 - w_dx) * edge_global[None, None, :]
                dy2 = (dy[:, None]) ** 2
                dx2 = (dx[None, :]) ** 2
                alpha_top = (dy2 / (dx2 + dy2 + 1e-5))[..., None]
                top_base[:, :px0] = alpha_top * top_base[:, :px0] + (1.0 - alpha_top) * left_c
            if pad_r > 0:
                dx = np.arange(1, pad_r + 1, dtype=np.float32)
                w_dx = relax_weight(dx, decay_x)[None, :, None]
                right_c = w_dx * full_prof_r[:py0, None, :] + (1.0 - w_dx) * edge_global[None, None, :]
                dy2 = (dy[:, None]) ** 2
                dx2 = (dx[None, :]) ** 2
                alpha_top = (dy2 / (dx2 + dy2 + 1e-5))[..., None]
                top_base[:, px1:] = alpha_top * top_base[:, px1:] + (1.0 - alpha_top) * right_c
            g = _generate_nonperiodic_grain(pad_t, out_w, grain_model, rng)
            out_u8[:py0, :] = np.clip(np.round(top_base + g), 0, 255).astype(np.uint8)
            if ft > 0:
                a_1d = (0.5 * (1.0 - np.cos(np.pi * np.linspace(0.0, 1.0, ft, dtype=np.float32))))[:, None]
                orig_u8 = out_u8[py0 : py0 + ft, px0:px1]
                ink_p = _ink_protection_mask_2d(orig_u8, prof_t, axis_prof=1)
                t_e = min(5, ft)
                ink_p[:t_e, :] *= np.linspace(0.0, 1.0, t_e, dtype=np.float32)[:, None]
                a = np.maximum(a_1d, ink_p)[..., None]
                synth = prof_t[None, :, :] + _generate_nonperiodic_grain(ft, placed_w, grain_model, rng)
                out_u8[py0 : py0 + ft, px0:px1] = np.clip(
                    np.round(a * orig_u8.astype(np.float32) + (1.0 - a) * synth), 0, 255
                ).astype(np.uint8)

        # 4. Bottom exterior [py1:, :] with C1-continuous corner blend: alpha_bot = dy^2 / (dx^2 + dy^2)!
        if pad_b > 0:
            dy = np.arange(1, pad_b + 1, dtype=np.float32)
            w_dy = relax_weight(dy, decay_y)[:, None, None]
            bot_base = w_dy * full_prof_b[None, :, :] + (1.0 - w_dy) * edge_global[None, None, :]
            if pad_l > 0:
                dx = np.arange(pad_l, 0, -1, dtype=np.float32)
                w_dx = relax_weight(dx, decay_x)[None, :, None]
                left_c = w_dx * full_prof_l[py1:, None, :] + (1.0 - w_dx) * edge_global[None, None, :]
                dy2 = (dy[:, None]) ** 2
                dx2 = (dx[None, :]) ** 2
                alpha_bot = (dy2 / (dx2 + dy2 + 1e-5))[..., None]
                bot_base[:, :px0] = alpha_bot * bot_base[:, :px0] + (1.0 - alpha_bot) * left_c
            if pad_r > 0:
                dx = np.arange(1, pad_r + 1, dtype=np.float32)
                w_dx = relax_weight(dx, decay_x)[None, :, None]
                right_c = w_dx * full_prof_r[py1:, None, :] + (1.0 - w_dx) * edge_global[None, None, :]
                dy2 = (dy[:, None]) ** 2
                dx2 = (dx[None, :]) ** 2
                alpha_bot = (dy2 / (dx2 + dy2 + 1e-5))[..., None]
                bot_base[:, px1:] = alpha_bot * bot_base[:, px1:] + (1.0 - alpha_bot) * right_c
            g = _generate_nonperiodic_grain(pad_b, out_w, grain_model, rng)
            out_u8[py1:, :] = np.clip(np.round(bot_base + g), 0, 255).astype(np.uint8)
            if fb > 0:
                a_1d = (0.5 * (1.0 - np.cos(np.pi * np.linspace(1.0, 0.0, fb, dtype=np.float32))))[:, None]
                orig_u8 = out_u8[py1 - fb : py1, px0:px1]
                ink_p = _ink_protection_mask_2d(orig_u8, prof_b, axis_prof=1)
                t_e = min(5, fb)
                ink_p[fb - t_e :, :] *= np.linspace(1.0, 0.0, t_e, dtype=np.float32)[:, None]
                a = np.maximum(a_1d, ink_p)[..., None]
                synth = prof_b[None, :, :] + _generate_nonperiodic_grain(fb, placed_w, grain_model, rng)
                out_u8[py1 - fb : py1, px0:px1] = np.clip(
                    np.round(a * orig_u8.astype(np.float32) + (1.0 - a) * synth), 0, 255
                ).astype(np.uint8)

        final_img = Image.fromarray(out_u8)
        seam_audit = audit_seams_windowed(out_u8, px0, py0, px1, py1, (fl, ft, fr, fb), ref_rgb)

    ink_out = (px0 + ix0_s, py0 + iy0_s, px0 + ix1_s, py0 + iy1_s)
    struct_out = (px0 + sx0_s, py0 + sy0_s, px0 + sx1_s, py0 + sy1_s)
    struct_clr_px = int(min(struct_out[0], struct_out[1], out_w - struct_out[2], out_h - struct_out[3]))
    ink_clr_px = int(min(ink_out[0], ink_out[1], out_w - ink_out[2], out_h - ink_out[3]))
    struct_clr_mm = round(struct_clr_px / float(target.dpi) * 25.4, 2)
    ink_clr_mm = round(ink_clr_px / float(target.dpi) * 25.4, 2)

    if target.delivery_format == "unframed":
        rebate_pass = True
    else:
        rebate_pass = (struct_clr_mm >= target.rebate_mm - 0.15) and (ink_clr_mm >= 6.0)

    metrics = {
        "fit_mode": used_mode,
        "scale_factor": round(scale, 5),
        "aspect_stretch_ratio": 1.0,
        "placed_sheet_box": [px0, py0, px1, py1],
        "ink_box_out": list(ink_out),
        "structural_ink_box_out": list(struct_out),
        "min_ink_clearance_px": struct_clr_px,
        "min_ink_clearance_mm": struct_clr_mm,
        "struct_min_margin_mm": struct_clr_mm,
        "ink_min_margin_mm": ink_clr_mm,
        "rebate_safe_mm_required": target.rebate_mm,
        "rebate_safe_pass": rebate_pass,
        "seam_audit": seam_audit,
    }
    return final_img, metrics


# ---------------------------------------------------------------------------
# Stage 6: Visual QA Proof Sheet Generator (Including 1:1 Corner & Contrast-Boosted Seam Audit!)
# ---------------------------------------------------------------------------

def _load_font(size: int) -> ImageFont.ImageFont:
    for p in [
        "/System/Library/Fonts/Helvetica.ttc",
        "/System/Library/Fonts/SFNSMono.ttf",
        "/Library/Fonts/Arial.ttf",
    ]:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def _contrast_boost_patch(im: Image.Image, gain: float = 5.0) -> Image.Image:
    """Mean-centered contrast boost so even subtle 1-2 RGB seams or grain patterns jump out immediately."""
    arr = np.asarray(im, dtype=np.float32)
    med = np.median(arr.reshape(-1, 3), axis=0)
    boosted = np.clip((arr - med[None, None, :]) * gain + 128.0, 0, 255).astype(np.uint8)
    return Image.fromarray(boosted)


def generate_qa_proof(
    src_img: Image.Image,
    geom: MapGeometry,
    final_unframed: Optional[Tuple[Image.Image, PrintTarget, Dict[str, Any]]],
    final_framed: Optional[Tuple[Image.Image, PrintTarget, Dict[str, Any]]],
    qa_path: Path,
    title: str,
) -> None:
    """
    Create a comprehensive visual QA proof sheet showing:
      - Row 1 Left:  Original input with Mat Seam (orange), Clean Sheet Cut (green), Ink Box (blue)
      - Row 1 Right: Final Framed output with Red 6mm Lip + Cyan 8mm Safe Zone
      - Row 2:       Magnified 4-Edge Strips (TOP, BOTTOM, LEFT, RIGHT)
      - Row 3:       1:1 Pixel Corner Crops (TL, TR, BL, BR right across corner junctions!)
                     + 5x Contrast-Boosted Seam Boundary Crops (L, R, T, B)
    """
    font_hdr = _load_font(22)
    font_sub = _load_font(15)
    font_lbl = _load_font(14)

    panel_w = 860
    panel_h = 820
    pad = 24
    hdr_h = 72
    strip_section_h = 390
    audit_1to1_h = 470
    total_w = pad * 3 + panel_w * 2
    total_h = hdr_h + pad + panel_h + pad + strip_section_h + pad + audit_1to1_h + pad

    proof = Image.new("RGB", (total_w, total_h), (26, 28, 30))
    draw = ImageDraw.Draw(proof)

    draw.rectangle([0, 0, total_w, hdr_h], fill=(18, 20, 22))
    draw.text((pad, 10), f"PRODIGI AUTO-CROP QA PROOF  |  {title}", fill=(242, 240, 232), font=font_hdr)

    primary = final_framed or final_unframed
    assert primary is not None
    p_img, p_target, p_metrics = primary
    sa = p_metrics["seam_audit"]
    status_txt = (
        f"Sheet: {geom.sheet_box[2]-geom.sheet_box[0]}x{geom.sheet_box[3]-geom.sheet_box[1]} (AR {geom.sheet_aspect:.3f}) "
        f"| {p_target.sku} {p_target.size_oriented} ({p_target.width}x{p_target.height}) "
        f"| Seam p95={sa['max_p95_rgb_step']:.2f} corner={sa['max_corner_rgb_step']:.2f} (pass={sa['seam_pass']}) "
        f"| Struct={p_metrics['struct_min_margin_mm']:.1f}mm Ink={p_metrics['ink_min_margin_mm']:.1f}mm (pass={p_metrics['rebate_safe_pass']})"
    )
    draw.text((pad, 42), status_txt, fill=(180, 215, 190) if (sa["seam_pass"] and p_metrics["rebate_safe_pass"]) else (255, 155, 135), font=font_sub)

    def fit_into(im: Image.Image, max_w: int, max_h: int) -> Tuple[Image.Image, float]:
        iw, ih = im.size
        sc = min(max_w / float(iw), max_h / float(ih))
        return im.resize((max(1, int(round(iw * sc))), max(1, int(round(ih * sc)))), Image.Resampling.LANCZOS), sc

    # Panel 1: Original annotated
    p1_x, p1_y = pad, hdr_h + pad
    draw.rectangle([p1_x, p1_y, p1_x + panel_w, p1_y + panel_h], fill=(38, 40, 44), outline=(70, 74, 80))
    draw.text((p1_x + 12, p1_y + 8), "BEFORE: Original Input  [Orange=Mat Seam | Green=Clean Sheet Cut | Blue=Ink Box]", fill=(235, 235, 235), font=font_lbl)
    src_fit, sc1 = fit_into(src_img, panel_w - 24, panel_h - 46)
    ox = p1_x + (panel_w - src_fit.width) // 2
    oy = p1_y + 34 + (panel_h - 46 - src_fit.height) // 2
    proof.paste(src_fit, (ox, oy))

    def draw_box(box: Tuple[int, int, int, int], color: Tuple[int, int, int], width: int) -> None:
        x0 = ox + int(round(box[0] * sc1))
        y0 = oy + int(round(box[1] * sc1))
        x1 = ox + int(round(box[2] * sc1))
        y1 = oy + int(round(box[3] * sc1))
        draw.rectangle([x0, y0, x1, y1], outline=color, width=width)

    draw_box(geom.mat_box, (255, 165, 40), 2)
    draw_box(geom.sheet_box, (45, 225, 95), 3)
    draw_box(geom.ink_box, (65, 155, 255), 2)

    # Panel 2: Final output with frame lip & safe zone
    p2_x, p2_y = pad * 2 + panel_w, hdr_h + pad
    draw.rectangle([p2_x, p2_y, p2_x + panel_w, p2_y + panel_h], fill=(38, 40, 44), outline=(70, 74, 80))
    lbl2 = f"AFTER: Final {p_target.delivery_format.upper()} {p_target.size_oriented} ({p_target.sku})"
    if p_target.delivery_format == "framed":
        lbl2 += f"  [Red=6mm Lip | Cyan={p_target.rebate_mm:.0f}mm Safe Zone]"
    draw.text((p2_x + 12, p2_y + 8), lbl2, fill=(235, 235, 235), font=font_lbl)
    out_fit, sc2 = fit_into(p_img, panel_w - 24, panel_h - 46)
    fx = p2_x + (panel_w - out_fit.width) // 2
    fy = p2_y + 34 + (panel_h - 46 - out_fit.height) // 2
    proof.paste(out_fit, (fx, fy))

    if p_target.delivery_format == "framed":
        lip_px = int(round((6.0 / 25.4) * p_target.dpi * sc2))
        safe_px = int(round((p_target.rebate_mm / 25.4) * p_target.dpi * sc2))
        draw.rectangle([fx + lip_px, fy + lip_px, fx + out_fit.width - lip_px, fy + out_fit.height - lip_px], outline=(240, 75, 75), width=2)
        draw.rectangle([fx + safe_px, fy + safe_px, fx + out_fit.width - safe_px, fy + out_fit.height - safe_px], outline=(70, 220, 235), width=2)

    # Panel 3: 4-Edge Magnified Strips
    zoom_src, zoom_t, _ = final_unframed or final_framed
    zw, zh = zoom_src.size
    s_y = hdr_h + pad + panel_h + pad
    s_w = total_w - 2 * pad
    draw.rectangle([pad, s_y, pad + s_w, s_y + strip_section_h], fill=(38, 40, 44), outline=(70, 74, 80))
    draw.text((pad + 12, s_y + 8), f"4-EDGE AUDIT STRIPS ({zoom_t.delivery_format.upper()} {zoom_t.size_oriented}, outer ~9% depth)", fill=(235, 235, 235), font=font_lbl)
    cell_w = (s_w - 36) // 2
    cell_h = (strip_section_h - 54) // 2
    depth_y = max(48, int(round(zh * 0.09)))
    depth_x = max(48, int(round(zw * 0.09)))
    cx0, cx1 = int(zw * 0.28), int(zw * 0.72)
    cy0, cy1 = int(zh * 0.28), int(zh * 0.72)
    strips = [
        ("TOP EDGE", zoom_src.crop((cx0, 0, cx1, depth_y))),
        ("BOTTOM EDGE", zoom_src.crop((cx0, zh - depth_y, cx1, zh))),
        ("LEFT EDGE (rot 90° CW)", zoom_src.crop((0, cy0, depth_x, cy1)).transpose(Image.Transpose.ROTATE_270)),
        ("RIGHT EDGE (rot 90° CCW)", zoom_src.crop((zw - depth_x, cy0, zw, cy1)).transpose(Image.Transpose.ROTATE_90)),
    ]
    for idx, (lbl, st_im) in enumerate(strips):
        r, c = divmod(idx, 2)
        bx = pad + 12 + c * (cell_w + 12)
        by = s_y + 32 + r * (cell_h + 10)
        draw.rectangle([bx, by, bx + cell_w, by + cell_h], fill=(24, 26, 28), outline=(65, 70, 76))
        draw.text((bx + 8, by + 4), lbl, fill=(210, 218, 224), font=font_lbl)
        fitted, _ = fit_into(st_im, cell_w - 16, cell_h - 26)
        proof.paste(fitted, (bx + (cell_w - fitted.width) // 2, by + 22 + (cell_h - 26 - fitted.height) // 2))

    # Panel 4: 1:1 Pixel Corner Crops (centered on actual corner junctions!) + 5x Contrast-Boosted Seam Crops!
    a_y = s_y + strip_section_h + pad
    draw.rectangle([pad, a_y, pad + s_w, a_y + audit_1to1_h], fill=(38, 40, 44), outline=(70, 74, 80))
    draw.text(
        (pad + 12, a_y + 8),
        f"1:1 PIXEL CORNER JUNCTIONS (top row) & 5x CONTRAST-BOOSTED SEAM BOUNDARIES (bottom row) — {p_target.delivery_format.upper()} {p_target.size_oriented}",
        fill=(235, 235, 235),
        font=font_lbl,
    )
    pw_p, ph_p = p_img.size
    pbx0, pby0, pbx1, pby1 = p_metrics["placed_sheet_box"]

    col_w = (s_w - 60) // 4
    row_h = (audit_1to1_h - 56) // 2
    crop_w = min(col_w - 12, 400)
    crop_h = min(row_h - 26, 180)

    def crop_1to1(cx: int, cy: int) -> Image.Image:
        x0 = max(0, min(pw_p - crop_w, cx - crop_w // 2))
        y0 = max(0, min(ph_p - crop_h, cy - crop_h // 2))
        return p_img.crop((x0, y0, x0 + crop_w, y0 + crop_h))

    # Top row: 1:1 native pixels right at the 4 corner junctions (pbx0,pby0), (pbx1,pby0), (pbx0,pby1), (pbx1,pby1)
    corners = [
        ("1:1 TL CORNER", crop_1to1(pbx0, pby0)),
        ("1:1 TR CORNER", crop_1to1(pbx1, pby0)),
        ("1:1 BL CORNER", crop_1to1(pbx0, pby1)),
        ("1:1 BR CORNER", crop_1to1(pbx1, pby1)),
    ]
    # Bottom row: 5x contrast-boosted 1:1 crops straddling L, R, T, B seam boundaries at midpoint
    seams_boost = [
        ("5x BOOST: LEFT SEAM", _contrast_boost_patch(crop_1to1(pbx0, ph_p // 2), 5.0)),
        ("5x BOOST: RIGHT SEAM", _contrast_boost_patch(crop_1to1(pbx1, ph_p // 2), 5.0)),
        ("5x BOOST: TOP SEAM", _contrast_boost_patch(crop_1to1(pw_p // 2, pby0), 5.0)),
        ("5x BOOST: BOTTOM SEAM", _contrast_boost_patch(crop_1to1(pw_p // 2, pby1), 5.0)),
    ]
    for row_idx, row_items in enumerate([corners, seams_boost]):
        for col_idx, (lbl, patch_im) in enumerate(row_items):
            bx = pad + 12 + col_idx * (col_w + 12)
            by = a_y + 32 + row_idx * (row_h + 10)
            draw.rectangle([bx, by, bx + col_w, by + row_h], fill=(24, 26, 28), outline=(65, 70, 76))
            draw.text((bx + 6, by + 4), lbl, fill=(210, 218, 224), font=font_lbl)
            proof.paste(patch_im, (bx + (col_w - patch_im.width) // 2, by + 22 + (row_h - 24 - patch_im.height) // 2))

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    proof.save(qa_path, format="JPEG", quality=93, subsampling=0)


# ---------------------------------------------------------------------------
# Stage 7: Pathfindr Supabase Storage Contract & Safe Uploader (Dry-Run Default)
# ---------------------------------------------------------------------------

def load_env_file(env_path: Path) -> Dict[str, str]:
    """Parse simple KEY=VALUE lines from .env.local without mutating or printing secrets."""
    out: Dict[str, str] = {}
    if not env_path.is_file():
        return out
    for raw in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip()
        if len(v) >= 2 and ((v[0] == '"' and v[-1] == '"') or (v[0] == "'" and v[-1] == "'")):
            v = v[1:-1]
        out[k] = v
    return out


def resolve_supabase_config(env_file: Path) -> Dict[str, Any]:
    """
    Resolve SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY from process env first, then .env.local.
    Never exposes secret values in logs or manifests.
    """
    file_env = load_env_file(env_file)
    url = os.environ.get("SUPABASE_URL") or file_env.get("SUPABASE_URL") or ""
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or file_env.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    url_source = "process.env" if os.environ.get("SUPABASE_URL") else (str(env_file) if file_env.get("SUPABASE_URL") else "missing")
    key_source = "process.env" if os.environ.get("SUPABASE_SERVICE_ROLE_KEY") else (str(env_file) if file_env.get("SUPABASE_SERVICE_ROLE_KEY") else "missing")

    host = ""
    if url:
        try:
            host = urllib.parse.urlparse(url).netloc
        except Exception:
            host = "<invalid-url>"
    masked_host = (host[:6] + "..." + host[-12:]) if len(host) > 22 else host

    return {
        "url": url.rstrip("/"),
        "key": key,
        "ready": bool(url and key),
        "url_status": f"set (host={masked_host}, source={url_source})" if url else "MISSING",
        "key_status": f"set (len={len(key)}, source={key_source})" if key else "MISSING",
    }


def make_slug(path: Path, explicit_slug: Optional[str]) -> str:
    if explicit_slug:
        s = re.sub(r"[^a-z0-9-]+", "-", explicit_slug.strip().lower()).strip("-")
        return s or "vintage-map"
    stem = path.stem.lower()
    stem = re.sub(r"(_preview)?(_\d+px)?$", "", stem)
    stem = re.sub(r"[^a-z0-9]+", "-", stem).strip("-")
    return stem or "vintage-map"


def build_storage_key(prefix: str, slug: str, target: PrintTarget, ext: str) -> str:
    clean_prefix = prefix.strip("/")
    base = f"{slug}-{target.size_oriented}"
    filename = f"{base}.{ext}" if target.variant_tag == "unframed" else f"{base}-{target.variant_tag}.{ext}"
    return f"{clean_prefix}/{filename}" if clean_prefix else filename


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def upload_to_supabase_storage(
    file_path: Path,
    bucket: str,
    object_key: str,
    content_type: str,
    sb_cfg: Dict[str, Any],
    dry_run: bool,
) -> Dict[str, Any]:
    """
    Upload file via Supabase Storage REST API (matches @supabase/supabase-js upload with upsert=true).
    STRICTLY NO NETWORK CALL when dry_run=True!
    """
    size_bytes = file_path.stat().st_size
    file_sha = sha256_file(file_path)
    encoded_key = "/".join(urllib.parse.quote(seg, safe="") for seg in object_key.split("/"))
    endpoint_path = f"/storage/v1/object/{urllib.parse.quote(bucket, safe='')}/{encoded_key}"

    record: Dict[str, Any] = {
        "mode": "dry-run" if dry_run else "live-upload",
        "bucket": bucket,
        "object_key": object_key,
        "endpoint_path": endpoint_path,
        "content_type": content_type,
        "bytes": size_bytes,
        "sha256": file_sha,
        "supabase_env_ready": sb_cfg["ready"],
        "uploaded": False,
    }

    if dry_run:
        record["status"] = "dry_run_ok" if sb_cfg["ready"] else "dry_run_missing_env"
        return record

    if not sb_cfg["ready"]:
        raise RuntimeError(
            f"Cannot upload: Supabase env incomplete (URL: {sb_cfg['url_status']}, KEY: {sb_cfg['key_status']})."
        )

    url = f"{sb_cfg['url']}{endpoint_path}"
    data = file_path.read_bytes()
    req = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={
            "Authorization": f"Bearer {sb_cfg['key']}",
            "apikey": sb_cfg["key"],
            "Content-Type": content_type,
            "x-upsert": "true",
            "cache-control": "max-age=3600",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            resp_body = resp.read().decode("utf-8", errors="replace")
            record["http_status"] = resp.status
            record["uploaded"] = 200 <= resp.status < 300
            record["response"] = resp_body[:300]
            record["status"] = "uploaded"
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Supabase Storage HTTP {e.code} for {bucket}/{object_key}: {err_body[:300]}") from e
    return record


# ---------------------------------------------------------------------------
# Main CLI Orchestration
# ---------------------------------------------------------------------------

def collect_input_files(input_path: Path) -> List[Path]:
    if input_path.is_file():
        return [input_path]
    if input_path.is_dir():
        return sorted(
            p for p in input_path.iterdir()
            if p.is_file() and p.suffix.lower() in SUPPORTED_IMAGE_EXTS and not p.name.startswith(".")
        )
    raise FileNotFoundError(f"Input path does not exist: {input_path}")


def process_single_image(
    src_path: Path,
    args: argparse.Namespace,
    specs: Dict[str, Dict[str, Any]],
    catalog_source: str,
    sb_cfg: Dict[str, Any],
    dry_run: bool,
) -> Dict[str, Any]:
    t0 = time.time()
    slug = make_slug(src_path, args.slug if len(args._inputs) == 1 else None)
    print(f"\n[{src_path.name}] -> slug='{slug}'")

    src_img = load_rgb_image(src_path)

    geom, sheet_img = detect_map_geometry(src_img)
    sx0, sy0, sx1, sy1 = geom.sheet_box
    ink_rel = (geom.ink_box[0] - sx0, geom.ink_box[1] - sy0, geom.ink_box[2] - sx0, geom.ink_box[3] - sy0)
    struct_rel = (
        geom.structural_ink_box[0] - sx0,
        geom.structural_ink_box[1] - sy0,
        geom.structural_ink_box[2] - sx0,
        geom.structural_ink_box[3] - sy0,
    )

    print(
        f"  Detected: src={geom.src_width}x{geom.src_height}, mat={geom.mat_box}, "
        f"sheet={geom.sheet_box} ({sx1-sx0}x{sy1-sy0}, AR={geom.sheet_aspect:.4f}, {geom.natural_orientation}), "
        f"ink={geom.ink_box}, healed_edge_artifacts={len(geom.healed_edge_artifacts)}"
    )

    frame_colors = FRAME_COLORS_ALL if args.frame_colors.strip().lower() == "all" else [
        c.strip().lower() for c in args.frame_colors.split(",") if c.strip()
    ]
    targets = build_print_targets(
        specs=specs,
        sizes_arg=args.sizes,
        formats_arg=args.formats,
        orientation_arg=args.orientation,
        natural_orientation=geom.natural_orientation,
        dpi=args.dpi,
        paper_type=args.paper_type,
        frame_colors=frame_colors,
        rebate_mm=args.frame_rebate_mm,
    )

    out_dir = Path(args.output_dir) / slug
    out_dir.mkdir(parents=True, exist_ok=True)
    ext = "png" if args.image_format == "png" else "jpg"
    content_type = "image/png" if ext == "png" else "image/jpeg"

    if args.save_native_crop:
        native_path = out_dir / f"{slug}-native-sheet.{ext}"
        if ext == "png":
            sheet_img.save(native_path, format="PNG", dpi=(args.dpi, args.dpi), optimize=True)
        else:
            sheet_img.save(native_path, format="JPEG", quality=98, subsampling=0, dpi=(args.dpi, args.dpi))

    exports_manifest: List[Dict[str, Any]] = []
    qa_unframed_pair: Optional[Tuple[Image.Image, PrintTarget, Dict[str, Any]]] = None
    qa_framed_pair: Optional[Tuple[Image.Image, PrintTarget, Dict[str, Any]]] = None

    for target in targets:
        final_img, fit_metrics = fit_sheet_to_prodigi(
            sheet_img=sheet_img,
            ink_rel=ink_rel,
            struct_ink_rel=struct_rel,
            target=target,
            paper_rgb=geom.paper_rgb,
        )

        if target.delivery_format == "unframed" and (qa_unframed_pair is None or target.size_canonical == "18x24"):
            qa_unframed_pair = (final_img, target, fit_metrics)
        if target.delivery_format == "framed" and (qa_framed_pair is None or target.size_canonical == "18x24"):
            qa_framed_pair = (final_img, target, fit_metrics)

        out_name = f"{slug}-{target.size_oriented}-{target.variant_tag}.{ext}"
        out_path = out_dir / out_name
        if ext == "png":
            final_img.save(out_path, format="PNG", dpi=(target.dpi, target.dpi), optimize=True)
        else:
            final_img.save(out_path, format="JPEG", quality=98, subsampling=0, dpi=(target.dpi, target.dpi))

        storage_key = build_storage_key(args.prefix, slug, target, ext)
        upload_rec = upload_to_supabase_storage(
            file_path=out_path,
            bucket=args.bucket,
            object_key=storage_key,
            content_type=content_type,
            sb_cfg=sb_cfg,
            dry_run=dry_run,
        )

        sa = fit_metrics["seam_audit"]
        print(
            f"  Export: {out_name} | {target.sku} {target.width}x{target.height}@{target.dpi}dpi "
            f"| seam(b95={sa['max_p95_rgb_step']:.2f}, ff_med={sa['max_full_feather_med_rgb']:.2f}, ff95={sa['max_full_feather_p95_rgb']:.2f}, corner={sa['max_corner_rgb_step']:.2f}, pass={sa['seam_pass']}) "
            f"| clr(struct={fit_metrics['struct_min_margin_mm']:.1f}mm, ink={fit_metrics['ink_min_margin_mm']:.1f}mm, pass={fit_metrics['rebate_safe_pass']}) "
            f"| {upload_rec['mode']}:{args.bucket}/{storage_key}"
        )

        exports_manifest.append(
            {
                "output_file": str(out_path),
                "target": asdict(target),
                "fit_metrics": fit_metrics,
                "supabase": upload_rec,
            }
        )

    qa_file_str: Optional[str] = None
    if args.qa_dir:
        qa_dir = Path(args.qa_dir)
        qa_path = qa_dir / f"{slug}_qa_proof.jpg"
        generate_qa_proof(
            src_img=src_img,
            geom=geom,
            final_unframed=qa_unframed_pair,
            final_framed=qa_framed_pair,
            qa_path=qa_path,
            title=f"{src_path.name} ({slug})",
        )
        qa_file_str = str(qa_path)
        print(f"  QA Proof: {qa_path}")

    manifest = {
        "source_file": str(src_path),
        "slug": slug,
        "catalog_source": catalog_source,
        "elapsed_sec": round(time.time() - t0, 2),
        "geometry": asdict(geom),
        "supabase_config": {
            "bucket": args.bucket,
            "prefix": args.prefix,
            "dry_run": dry_run,
            "url_status": sb_cfg["url_status"],
            "key_status": sb_cfg["key_status"],
        },
        "qa_proof": qa_file_str,
        "exports": exports_manifest,
    }
    manifest_path = out_dir / f"{slug}_prodigi_manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Auto-crop vintage 3D relief maps cleanly inside scanner/mat seams, "
        "fit seamlessly to exact Pathfindr Prodigi 300 DPI print areas with C1-continuous "
        "non-periodic vintage paper extension, generate 1:1 QA proofs, and stage Supabase Storage uploads.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )
    p.add_argument("input", type=str, help="Input image file or directory of vintage map renders/scans.")
    p.add_argument("--output-dir", type=str, required=True, help="Directory for 300 DPI Prodigi outputs & JSON manifests.")
    p.add_argument(
        "--sizes",
        type=str,
        default="12x16,18x24,24x36",
        help="Comma-separated Prodigi sizes (e.g. '12x16,18x24,24x36', '36x24', '20x28', or 'all').",
    )
    p.add_argument(
        "--formats",
        type=str,
        default="both",
        choices=["unframed", "framed", "both"],
        help="Export unframed prints, framed prints (with rebate safe margin), or both.",
    )
    p.add_argument(
        "--paper-type",
        type=str,
        default="fine-art",
        choices=["fine-art", "cotton"],
        help="Unframed paper SKU line: fine-art (GLOBAL-FAP-*, 200gsm EMA) or cotton (GLOBAL-HPR-*, 308gsm HPR).",
    )
    p.add_argument(
        "--frame-colors",
        type=str,
        default="natural,black",
        help="Comma-separated Classic frame colors ('natural,black', or 'all'). "
        "Automatically handles 12x16 black/white non-nominal 3614x4795 print area.",
    )
    p.add_argument(
        "--orientation",
        type=str,
        default="auto",
        choices=["auto", "landscape", "portrait"],
        help="Target print orientation ('auto' preserves the authentic sheet's natural aspect).",
    )
    p.add_argument("--dpi", type=int, default=300, help="Target output DPI metadata and print area scale.")
    p.add_argument(
        "--frame-rebate-mm",
        type=float,
        default=8.0,
        help="Minimum physical safe margin (mm) around structural cartographic ink on framed prints "
        "(strict ink also protected >= 6.5mm, clearing the 20mm Classic frame ~6mm inner lip).",
    )
    p.add_argument(
        "--image-format",
        type=str,
        default="jpg",
        choices=["jpg", "png"],
        help="Output image format ('jpg' matches Pathfindr studio-editions.js at Q98 4:4:4).",
    )
    p.add_argument("--save-native-crop", action="store_true", help="Also save the native-aspect clean authentic paper sheet crop.")
    p.add_argument("--qa-dir", type=str, default=None, help="Directory to output visual QA proof sheets (before/after + 4-edge + 1:1 corner & 5x seam boost).")
    p.add_argument("--slug", type=str, default=None, help="Custom edition slug for filenames and Supabase storage key (single-file input).")
    p.add_argument("--bucket", type=str, default="print-artwork", help="Supabase Storage bucket name.")
    p.add_argument("--prefix", type=str, default="studio-editions", help="Supabase Storage key prefix.")
    p.add_argument("--env-file", type=str, default=str(DEFAULT_ENV_FILE), help="Path to .env.local for Supabase env lookup.")
    p.add_argument(
        "--upload",
        action="store_true",
        help="Enable live Supabase Storage upload (OFF by default; also requires --confirm-approved and no --dry-run).",
    )
    p.add_argument(
        "--confirm-approved",
        action="store_true",
        help="Explicit confirmation that artwork has passed owner visual QA before writing to live Supabase Storage.",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Force dry-run mode (no remote Supabase writes, even if --upload is passed).",
    )
    return p.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv)
    inputs = collect_input_files(Path(args.input))
    if not inputs:
        print(f"No supported image files found at: {args.input}", file=sys.stderr)
        return 1
    args._inputs = inputs

    specs, catalog_source = resolve_catalog_specs()
    sb_cfg = resolve_supabase_config(Path(args.env_file))

    if args.upload and not args.dry_run and not args.confirm_approved:
        print(
            "ERROR: Refusing live Supabase upload without --confirm-approved. "
            "Run dry-run first, visually inspect QA proofs, then pass --upload --confirm-approved.",
            file=sys.stderr,
        )
        return 2
    dry_run = (not args.upload) or args.dry_run

    print("Pathfindr Vintage Print Prodigi Pipeline")
    print(f"  Catalog source : {catalog_source}")
    print(f"  Inputs         : {len(inputs)} file(s)")
    print(f"  Sizes / Formats: {args.sizes} | {args.formats} | orient={args.orientation} | {args.dpi} DPI")
    print(f"  Supabase mode  : {'DRY-RUN (no remote writes)' if dry_run else 'LIVE UPLOAD'} -> bucket='{args.bucket}', prefix='{args.prefix}'")
    print(f"  Supabase env   : SUPABASE_URL={sb_cfg['url_status']}, SUPABASE_SERVICE_ROLE_KEY={sb_cfg['key_status']}")

    batch_manifests: List[Dict[str, Any]] = []
    for src_path in inputs:
        m = process_single_image(src_path, args, specs, catalog_source, sb_cfg, dry_run)
        batch_manifests.append(m)

    summary_path = Path(args.output_dir) / "prodigi_batch_manifest.json"
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(
        json.dumps(
            {
                "catalog_source": catalog_source,
                "dry_run": dry_run,
                "count": len(batch_manifests),
                "items": batch_manifests,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\nDone. Processed {len(batch_manifests)} map(s). Batch manifest: {summary_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
