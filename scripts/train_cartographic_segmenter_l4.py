#!/usr/bin/env python3
"""
Pathfindr Cartographic 3D-Element Segmenter — Bootstrap, CartoAug, Colab L4 Training,
Dual-Scale SAHI Inference, ONNX Export & Rigorous Boundary-IoU / Title-FPR Evaluator.

Implements the architecture specified in:
  prints/CARTOGRAPHIC_ML_STACK_SPEC.md

7-Class Cartographic Extrusion Ontology:
  0: legend_symbol_tile      (bordered cream-interior legend icon tiles -> extrude +280-310m)
  1: legend_rock_swatch      (colored/hatched stratigraphic rock swatches -> extrude +280-310m)
  2: detail_inset_map        (framed subsidiary detail maps -> extrude plinth +340m + local DEM)
  3: cross_section_profile   (volcanic/geologic elevation profiles -> extrude +165-210m, zero sky)
  4: main_landmass           (primary mapped landmass body -> DEM relief + coastal plinth)
  5: offshore_water_rings    (HARD SUPPRESSION z=0: cyan bathymetric rings, bay water)
  6: flat_text_cartouche     (HARD SUPPRESSION z=0: titles, scale bars, north arrows, margin text)

Usage Examples (Colab L4 GPU or Local):
  # 1. Bootstrap YOLO-seg dataset (Macro + SAHI 1024px Micro tiles + CartoAug) from verified plate solves
  python3 scripts/train_cartographic_segmenter_l4.py bootstrap \
      --manifest /content/drive/MyDrive/Pathfindr_Relief_Studio/datasets/bootstrap_manifest.json \
      --out-dir /content/carto_dataset_v1 --aug-multiplier 4

  # 2. Train YOLO11m-seg on Colab L4 (<10 min) & export deterministic ONNX + PyTorch weights to Drive
  python3 scripts/train_cartographic_segmenter_l4.py train \
      --data /content/carto_dataset_v1/dataset.yaml \
      --model yolo11m-seg.pt --epochs 60 --imgsz 1024 --batch 8 \
      --export-dir /content/drive/MyDrive/Pathfindr_Relief_Studio/models/carto_seg_v1

  # 3. Evaluate Boundary IoU, Small-Tile Recall & Title-Text FPR against hard promotion gates
  python3 scripts/train_cartographic_segmenter_l4.py eval \
      --weights /content/drive/MyDrive/Pathfindr_Relief_Studio/models/carto_seg_v1/best.pt \
      --data /content/carto_dataset_v1/dataset.yaml

  # 4. Run Dual-Scale (Macro 1280 + SAHI 1024 Micro) deterministic inference on ANY new map
  python3 scripts/train_cartographic_segmenter_l4.py infer \
      --weights /content/drive/MyDrive/Pathfindr_Relief_Studio/models/carto_seg_v1/best.pt \
      --image /path/to/any_historical_map.jpg \
      --out-dir /content/infer_out
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import shutil
import sys
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

try:
    import cv2
    import numpy as np
    from PIL import Image
except ImportError:  # Allow `--help` and syntax checks in minimal host environments
    cv2 = None  # type: ignore
    np = None  # type: ignore
    Image = None  # type: ignore


CLASS_NAMES: Dict[int, str] = {
    0: "legend_symbol_tile",
    1: "legend_rock_swatch",
    2: "detail_inset_map",
    3: "cross_section_profile",
    4: "main_landmass",
    5: "offshore_water_rings",
    6: "flat_text_cartouche",
}

MACRO_CLASSES = {2, 3, 4, 5, 6}
MICRO_CLASSES = {0, 1, 3, 6}
EXTRUDED_CLASSES = {0, 1, 2, 3, 4}
SUPPRESSED_CLASSES = {5, 6}


# ==============================================================================
# 0. DIFFEOMORPHIC WARP MATH UTILITIES (SHARED WITH AGENT 8 / QA TIER 1-3)
# ==============================================================================

def audit_deformation_jacobian(
    disp_x: "np.ndarray",
    disp_y: "np.ndarray",
    land_mask: Optional["np.ndarray"] = None,
) -> Dict[str, float]:
    """
    Compute the exact 2D Jacobian determinant det(J) = det(I + grad(u)) of a backward
    displacement field (disp_x, disp_y) everywhere on the image grid.

    Hard QA Invariant:
      - min_det_j_land >= 0.25 (zero folding, zero collapse)
      - folded_pixels_land == 0 (strictly positive Jacobian everywhere on terrain)
    """
    dux_dy, dux_dx = np.gradient(disp_x.astype(np.float64))
    duy_dy, duy_dx = np.gradient(disp_y.astype(np.float64))
    det_j = (1.0 + dux_dx) * (1.0 + duy_dy) - (dux_dy * duy_dx)

    if land_mask is not None and np.any(land_mask > 0):
        vals = det_j[land_mask > 0]
    else:
        vals = det_j.ravel()

    return {
        "min_det_j": round(float(vals.min()), 5),
        "p01_det_j": round(float(np.percentile(vals, 1)), 5),
        "p50_det_j": round(float(np.percentile(vals, 50)), 5),
        "max_det_j": round(float(vals.max()), 5),
        "folded_pixels": int((vals <= 0.0).sum()),
        "near_singular_pixels": int((vals < 0.25).sum()),
        "diffeomorphic_pass": bool(float(vals.min()) >= 0.25 and int((vals <= 0.0).sum()) == 0),
    }


def svf_exponential_map(
    vel_x: "np.ndarray",
    vel_y: "np.ndarray",
    num_steps: int = 5,
) -> Tuple["np.ndarray", "np.ndarray"]:
    """
    Integrate a smooth stationary velocity field v(x) into a strictly diffeomorphic
    displacement field u(x) = exp(v)(x) - x via Scaling-and-Squaring (2**num_steps steps).
    By Liouville's Theorem, det(J) > 0 everywhere is mathematically guaranteed.
    """
    H, W = vel_x.shape[:2]
    scale = 1.0 / float(2 ** num_steps)
    ux = (vel_x * scale).astype(np.float32)
    uy = (vel_y * scale).astype(np.float32)
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))

    for _ in range(num_steps):
        mx = gx + ux
        my = gy + uy
        ux_next = ux + cv2.remap(ux, mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        uy_next = uy + cv2.remap(uy, mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        ux, uy = ux_next, uy_next
    return ux, uy


def compose_backward_warps(
    u1_x: "np.ndarray",
    u1_y: "np.ndarray",
    u2_x: "np.ndarray",
    u2_y: "np.ndarray",
) -> Tuple["np.ndarray", "np.ndarray"]:
    """
    Exact pullback composition of two sequential backward warps:
      Phi_tot(x) = Phi_1(Phi_2(x)) = x + u2(x) + u1(x + u2(x)).
    Fixes the invalid linear addition `u1 + u2` bug in multi-pass TPS registration.
    """
    H, W = u1_x.shape[:2]
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    mx = gx + u2_x.astype(np.float32)
    my = gy + u2_y.astype(np.float32)
    u1_pulled_x = cv2.remap(u1_x.astype(np.float32), mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    u1_pulled_y = cv2.remap(u1_y.astype(np.float32), mx, my, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return u2_x + u1_pulled_x, u2_y + u1_pulled_y


# ==============================================================================
# 1. CARTOAUG — DOMAIN-SPECIFIC HISTORICAL MAP AUGMENTATIONS
# ==============================================================================

def apply_carto_aug(
    img_rgb: "np.ndarray",
    polygons: List[Tuple[int, "np.ndarray"]],
    rng: random.Random,
) -> Tuple["np.ndarray", List[Tuple[int, "np.ndarray"]]]:
    """
    Apply realistic historical cartography degradations while preserving exact polygon geometry:
      1. CIE-LAB archival paper tint & aging shift (rag cream <-> yellowed linen <-> crisp white)
      2. Random monochrome / hachure B&W conversion (generalizes to 19th-century USGS topos!)
      3. Procedural vertical/horizontal linen fold creases & semi-transparent tan archival tape
      4. Radial scanner vignette + ink gamma fade + cotton-rag grain + JPEG archival compression
      5. Small scan skew rotation (-3.5..+3.5 deg) & horizontal flip (transforms polygon coords!)
    """
    H, W = img_rgb.shape[:2]
    out = img_rgb.copy()
    new_polys = [(cid, pts.copy().astype(np.float32)) for cid, pts in polygons]

    # 1. CIE-LAB archival paper tint shift
    if rng.random() < 0.80:
        lab = cv2.cvtColor(out, cv2.COLOR_RGB2LAB).astype(np.float32)
        lab[:, :, 0] = np.clip(lab[:, :, 0] + rng.uniform(-16.0, 12.0), 0, 255)
        lab[:, :, 1] = np.clip(lab[:, :, 1] + rng.uniform(-5.0, 8.0), 0, 255)
        lab[:, :, 2] = np.clip(lab[:, :, 2] + rng.uniform(-10.0, 18.0), 0, 255)
        out = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB)

    # 2. Monochrome / desaturated antique topo simulation (18% probability)
    if rng.random() < 0.18:
        gray = cv2.cvtColor(out, cv2.COLOR_RGB2GRAY).astype(np.float32)
        # Warm sepia/parchment tint on B&W engraving
        tint = np.array([1.02, 0.99, 0.91], dtype=np.float32)
        out = np.clip(gray[:, :, None] * tint[None, None, :], 0, 255).astype(np.uint8)

    # 3. Procedural vertical / horizontal linen fold creases & tan archival tape (45%)
    if rng.random() < 0.45:
        out_f = out.astype(np.float32)
        n_folds = rng.randint(1, 3)
        for _ in range(n_folds):
            vertical = rng.random() < 0.65
            tape_w = rng.randint(4, max(6, int(min(H, W) * 0.018)))
            alpha = rng.uniform(0.14, 0.34)
            tape_rgb = np.array([rng.uniform(210, 232), rng.uniform(194, 214), rng.uniform(150, 178)], dtype=np.float32)
            if vertical:
                cx = rng.randint(int(W * 0.12), int(W * 0.88))
                x0, x1 = max(0, cx - tape_w // 2), min(W, cx + tape_w // 2)
                out_f[:, x0:x1, :] = out_f[:, x0:x1, :] * (1.0 - alpha) + tape_rgb[None, None, :] * alpha
                # Crisp dark crease center line
                out_f[:, max(0, cx - 1) : min(W, cx + 1), :] *= rng.uniform(0.74, 0.90)
            else:
                cy = rng.randint(int(H * 0.12), int(H * 0.88))
                y0, y1 = max(0, cy - tape_w // 2), min(H, cy + tape_w // 2)
                out_f[y0:y1, :, :] = out_f[y0:y1, :, :] * (1.0 - alpha) + tape_rgb[None, None, :] * alpha
                out_f[max(0, cy - 1) : min(H, cy + 1), :, :] *= rng.uniform(0.74, 0.90)
        out = np.clip(out_f, 0, 255).astype(np.uint8)

    # 4. Ink gamma fade + radial scanner vignette + cotton-rag grain
    if rng.random() < 0.55:
        gamma = rng.uniform(0.84, 1.22)
        lut = np.clip(((np.arange(256) / 255.0) ** gamma) * 255.0, 0, 255).astype(np.uint8)
        out = cv2.LUT(out, lut)
    if rng.random() < 0.45:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r2 = ((xx - W * 0.5) / (W * 0.65)) ** 2 + ((yy - H * 0.5) / (H * 0.65)) ** 2
        vig = np.clip(1.0 - rng.uniform(0.05, 0.16) * r2, 0.72, 1.0)
        out = np.clip(out.astype(np.float32) * vig[:, :, None], 0, 255).astype(np.uint8)
    if rng.random() < 0.40:
        sigma = rng.uniform(1.5, 4.5)
        np_rng = np.random.default_rng(rng.randint(0, 2**31 - 1))
        noise = np_rng.normal(0.0, sigma, size=out.shape).astype(np.float32)
        out = np.clip(out.astype(np.float32) + noise, 0, 255).astype(np.uint8)

    # 5. Horizontal flip (50% — preserves layout geometry)
    if rng.random() < 0.50:
        out = np.ascontiguousarray(out[:, ::-1, :])
        for _, pts in new_polys:
            pts[:, 0] = (W - 1) - pts[:, 0]

    # 6. Small scan-skew rotation (-3.5..+3.5 deg)
    if rng.random() < 0.55:
        angle = rng.uniform(-3.5, 3.5)
        M = cv2.getRotationMatrix2D((W * 0.5, H * 0.5), angle, 1.0)
        border_val = tuple(int(v) for v in np.median(out[:8, :, :].reshape(-1, 3), axis=0))
        out = cv2.warpAffine(out, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=border_val)
        rot_polys = []
        for cid, pts in new_polys:
            ones = np.ones((len(pts), 1), dtype=np.float32)
            hom = np.hstack([pts, ones])
            tpts = (hom @ M.T).astype(np.float32)
            tpts[:, 0] = np.clip(tpts[:, 0], 0, W - 1)
            tpts[:, 1] = np.clip(tpts[:, 1], 0, H - 1)
            if cv2.contourArea(tpts) >= 20.0:
                rot_polys.append((cid, tpts))
        new_polys = rot_polys

    return out, new_polys


# ==============================================================================
# 2. BOOTSTRAP DATASET BUILDER (MACRO + SAHI 1024 MICRO TILES -> YOLO-SEG)
# ==============================================================================

def mask_to_polygons(mask_u8: "np.ndarray", min_area: float = 24.0, eps_frac: float = 0.0025) -> List["np.ndarray"]:
    """Extract simplified external polygon contours from a binary uint8 mask."""
    cnts, _ = cv2.findContours((mask_u8 > 0).astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    polys: List[np.ndarray] = []
    for c in cnts:
        area = cv2.contourArea(c)
        if area < min_area:
            continue
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, max(1.0, eps_frac * peri), True).reshape(-1, 2).astype(np.float32)
        if len(approx) >= 3:
            polys.append(approx)
    return polys


def box_to_polygon(x: int, y: int, w: int, h: int) -> "np.ndarray":
    return np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], dtype=np.float32)


def detect_flat_text_cartouches_pseudo(
    img_rgb: "np.ndarray",
    excluded_mask: "np.ndarray",
) -> List["np.ndarray"]:
    """
    Generate pseudo-labels for Class 6 (`flat_text_cartouche`: map titles, subtitle blocks,
    scale bars, publisher imprints) outside extruded masks so the model explicitly learns
    NEVER to extrude map titles or margin typography.
    """
    H, W = img_rgb.shape[:2]
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY)
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=max(9.0, W * 0.006))
    dark = (((bg.astype(np.float32) - gray.astype(np.float32)) > 22.0) & (gray < 175)).astype(np.uint8) * 255
    dark[excluded_mask > 0] = 0

    # Dilate horizontally to join letters into words/title lines, then gently vertically for text blocks
    kx = max(11, int(round(W * 0.012)) | 1)
    ky = max(5, int(round(H * 0.006)) | 1)
    merged = cv2.dilate(dark, cv2.getStructuringElement(cv2.MORPH_RECT, (kx, ky)))
    n_cc, _, st, _ = cv2.connectedComponentsWithStats(merged, connectivity=8)

    polys: List[np.ndarray] = []
    for i in range(1, n_cc):
        x, y, bw, bh, area = st[i]
        if bw < W * 0.025 or bh < H * 0.008:
            continue
        if bw > W * 0.45 or bh > H * 0.25:
            continue
        if excluded_mask[y : y + bh, x : x + bw].mean() > 0.10:
            continue
        # Require moderate interior ink density characteristic of typography (not empty box)
        ink_frac = float((dark[y : y + bh, x : x + bw] > 0).mean())
        if 0.018 <= ink_frac <= 0.42:
            polys.append(box_to_polygon(x, y, bw, bh))
    return polys


def write_yolo_seg_sample(
    img_rgb: "np.ndarray",
    polygons: List[Tuple[int, "np.ndarray"]],
    img_path: Path,
    lbl_path: Path,
) -> None:
    H, W = img_rgb.shape[:2]
    img_path.parent.mkdir(parents=True, exist_ok=True)
    lbl_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(img_rgb).save(img_path, quality=93)

    lines: List[str] = []
    for cid, pts in polygons:
        if len(pts) < 3:
            continue
        norm = pts.astype(np.float64).copy()
        norm[:, 0] = np.clip(norm[:, 0] / float(W), 0.0, 1.0)
        norm[:, 1] = np.clip(norm[:, 1] / float(H), 0.0, 1.0)
        coords = " ".join(f"{x:.6f} {y:.6f}" for x, y in norm)
        lines.append(f"{cid} {coords}")
    lbl_path.write_text("\n".join(lines) + ("\n" if lines else ""))


def clip_polygons_to_tile(
    polygons: List[Tuple[int, "np.ndarray"]],
    x0: int,
    y0: int,
    tw: int,
    th: int,
    min_area: float = 24.0,
) -> List[Tuple[int, "np.ndarray"]]:
    """Clip global polygons to tile [x0, x0+tw) x [y0, y0+th) via mask rasterization (exact, topology-safe)."""
    tile_polys: List[Tuple[int, np.ndarray]] = []
    x1, y1 = x0 + tw, y0 + th
    for cid, pts in polygons:
        px0, py0 = float(pts[:, 0].min()), float(pts[:, 1].min())
        px1, py1 = float(pts[:, 0].max()), float(pts[:, 1].max())
        if px1 <= x0 or px0 >= x1 or py1 <= y0 or py0 >= y1:
            continue
        local = pts.copy()
        local[:, 0] -= x0
        local[:, 1] -= y0
        m = np.zeros((th, tw), dtype=np.uint8)
        cv2.fillPoly(m, [np.round(local).astype(np.int32)], 1)
        if int(m.sum()) < min_area:
            continue
        for cpoly in mask_to_polygons(m, min_area=min_area, eps_frac=0.002):
            tile_polys.append((cid, cpoly))
    return tile_polys


def cmd_bootstrap(args: argparse.Namespace) -> None:
    """
    Build a dual-scale (Macro 1280 + SAHI 1024 Micro tiles + CartoAug) YOLO-seg dataset
    from a JSON manifest of verified plates (either pre-saved masks or live `vintage_plate_extractor` solve).

    Manifest format (list of dicts):
      [
        {
          "id": "oahu_1938",
          "split": "train",                      # "train" or "val"
          "image": "/path/to/oahu_scan.jpg",
          "geojson": "/path/to/hawaii.geojson",  # optional if precomputed_masks provided
          "island_filter": ["oahu"],             # optional
          "solver_report": "/path/to/oahu_solver_report.json"  # optional
        }
      ]
    """
    manifest = json.loads(Path(args.manifest).read_text())
    out_dir = Path(args.out_dir)
    rng = random.Random(args.seed)

    # Import Universal Unifier extractor lazily if needed
    repo_root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(repo_root / "scripts" / "lib"))
    extractor_mod = None

    counts = {"train": 0, "val": 0}
    FORBIDDEN_SOURCE_TOKENS = ("muir-way", "muir_way", "shadedreliefmaps", "etsy", "competitor", "mockup")
    for entry in manifest:
        pid = entry["id"]
        src_str = f"{pid} {entry.get('image', '')} {entry.get('source', '')}".lower()
        if any(tok in src_str for tok in FORBIDDEN_SOURCE_TOKENS):
            raise ValueError(
                f"Clean Archival Source Guard rejected '{pid}': training data MUST come from flat archival "
                f"USGS/UWM/LoC/eVols scans, NEVER pre-shaded competitor screenshots or mockups!"
            )
        split = entry.get("split", "train")
        img_rgb = np.asarray(Image.open(entry["image"]).convert("RGB"), dtype=np.uint8)
        H, W = img_rgb.shape[:2]

        # Resolve polygons across all 7 classes:
        # Priority 1: Verified Gold JSON Report (`gold_report` from Oahu 27/27+18/18 or Big Island 24/24+18/18+3/3)
        # Priority 2: Verified `.npy` Binary Masks (`npy_masks` dict mapping class_name -> .npy path, e.g. Molokai)
        # Priority 3: Precomputed PNG Masks (`label_masks_dir`)
        # Priority 4: Live Stage-0 solve via `universal_vintage_extractor`
        polygons: List[Tuple[int, np.ndarray]] = []
        extruded_union = np.zeros((H, W), dtype=np.uint8)

        if "gold_report" in entry and entry["gold_report"]:
            rep = json.loads(Path(entry["gold_report"]).read_text())
            if "image_shape" in rep:
                rep_h, rep_w = int(rep["image_shape"][0]), int(rep["image_shape"][1])
            elif "shape" in rep:
                rep_h, rep_w = int(rep["shape"][0]), int(rep["shape"][1])
            elif "image_size" in rep:
                rep_w, rep_h = int(rep["image_size"][0]), int(rep["image_size"][1])
            else:
                rep_w, rep_h = W, H
            sx, sy = float(W) / max(1.0, float(rep_w)), float(H) / max(1.0, float(rep_h))

            def _add_box_xywh(cid: int, x: float, y: float, bw: float, bh: float) -> None:
                rx, ry, rw, rh = int(round(x * sx)), int(round(y * sy)), max(2, int(round(bw * sx))), max(2, int(round(bh * sy)))
                polygons.append((cid, box_to_polygon(rx, ry, rw, rh)))
                if cid in EXTRUDED_CLASSES:
                    extruded_union[max(0, ry) : min(H, ry + rh), max(0, rx) : min(W, rx + rw)] = 1

            # Schema A: Oahu / Universal report (`symbol_tiles_boxes`, `rock_swatches_boxes`, `insets_boxes`, `cross_sections_details`)
            for b in rep.get("symbol_tiles_boxes", []):
                _add_box_xywh(0, b[0], b[1], b[2], b[3])
            for b in rep.get("rock_swatches_boxes", []):
                _add_box_xywh(1, b[0], b[1], b[2], b[3])
            inset_cid = 6 if entry.get("insets_are_flat_locator", False) else 2
            for b in rep.get("insets_boxes", []):
                _add_box_xywh(inset_cid, b[0], b[1], b[2], b[3])
            for sec in rep.get("cross_sections_details", []):
                b = sec["bbox"]
                _add_box_xywh(3, b[0], b[1], b[2], b[3])

            # Schema B: Big Island 4K gold metrics (`bl_symbol_tiles`, `br_rock_swatches`, `cross_sections` with [x0,y0,x1,y1])
            for item in rep.get("bl_symbol_tiles", []):
                x0, y0, x1, y1 = item["bbox"]
                _add_box_xywh(0, x0, y0, x1 - x0, y1 - y0)
            for item in rep.get("br_rock_swatches", []):
                x0, y0, x1, y1 = item["bbox"]
                _add_box_xywh(1, x0, y0, x1 - x0, y1 - y0)
            if isinstance(rep.get("cross_sections"), list):
                for item in rep.get("cross_sections", []):
                    x0, y0, x1, y1 = item["bbox"]
                    _add_box_xywh(3, x0, y0, x1 - x0, y1 - y0)

            # Schema C: Niihau/Lanai gold metrics (`tiles.symbol_boxes`, `tiles.swatch_boxes`, `insets.boxes`, `cross_sections.boxes`)
            if isinstance(rep.get("tiles"), dict):
                for b in rep["tiles"].get("symbol_boxes", []):
                    _add_box_xywh(0, b[0], b[1], b[2], b[3])
                for b in rep["tiles"].get("swatch_boxes", []):
                    _add_box_xywh(1, b[0], b[1], b[2], b[3])
            if isinstance(rep.get("insets"), dict):
                for b in rep["insets"].get("boxes", []):
                    _add_box_xywh(inset_cid, b[0], b[1], b[2], b[3])
            if isinstance(rep.get("cross_sections"), dict):
                for b in rep["cross_sections"].get("boxes", []):
                    _add_box_xywh(3, b[0], b[1], b[2], b[3])

            # Supplement landmass (4) + offshore water (5) via universal registration if geojson provided
            if "geojson" in entry and entry["geojson"]:
                if extractor_mod is None:
                    import universal_vintage_extractor as extractor_mod  # type: ignore
                res = extractor_mod.solve_vintage_plate(
                    img_rgb,
                    entry["geojson"],
                    entry.get("island_filter", [pid.split("_")[0]]),
                    enable_tps=True,
                )
                land_m = res["registration"]["warped_island_mask"]
                for poly in mask_to_polygons(land_m, min_area=200.0):
                    polygons.append((4, poly))
                extruded_union |= (land_m > 0).astype(np.uint8)
                water_m = (res["land"]["cool_water_mask"] > 0) & (land_m == 0)
                water_u8 = cv2.morphologyEx(water_m.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
                for poly in mask_to_polygons(water_u8, min_area=400.0, eps_frac=0.004):
                    polygons.append((5, poly))
        elif "npy_masks" in entry and entry["npy_masks"]:
            name_to_cid = {v: k for k, v in CLASS_NAMES.items()}
            for cname, mpath in entry["npy_masks"].items():
                if cname not in name_to_cid or not Path(mpath).exists():
                    continue
                cid = name_to_cid[cname]
                m = np.load(mpath)
                if m.shape[:2] != (H, W):
                    m = cv2.resize((m > 0).astype(np.uint8), (W, H), interpolation=cv2.INTER_NEAREST)
                else:
                    m = (m > 0).astype(np.uint8)
                for poly in mask_to_polygons(m, min_area=24.0):
                    polygons.append((cid, poly))
                if cid in EXTRUDED_CLASSES:
                    extruded_union |= m
        elif "geojson" in entry and entry["geojson"]:
            if extractor_mod is None:
                import universal_vintage_extractor as extractor_mod  # type: ignore
            res = extractor_mod.solve_vintage_plate(
                img_rgb,
                entry["geojson"],
                entry.get("island_filter", [pid.split("_")[0]]),
                enable_tps=True,
            )
            # Class 0: legend_symbol_tile
            for x, y, bw, bh in res["tiles"]["symbol_tiles"]:
                polygons.append((0, box_to_polygon(x, y, bw, bh)))
                extruded_union[y : y + bh, x : x + bw] = 1
            # Class 1: legend_rock_swatch
            for x, y, bw, bh in res["tiles"]["rock_swatches"]:
                polygons.append((1, box_to_polygon(x, y, bw, bh)))
                extruded_union[y : y + bh, x : x + bw] = 1
            # Class 2: detail_inset_map
            for x, y, bw, bh in res["insets"]["boxes"]:
                polygons.append((2, box_to_polygon(x, y, bw, bh)))
                extruded_union[y : y + bh, x : x + bw] = 1
            # Class 3: cross_section_profile
            cs_m = res["cross_sections"]["cross_section_mask"]
            for poly in mask_to_polygons(cs_m, min_area=120.0):
                polygons.append((3, poly))
            extruded_union |= (cs_m > 0).astype(np.uint8)
            # Class 4: main_landmass
            land_m = res["registration"]["warped_island_mask"]
            for poly in mask_to_polygons(land_m, min_area=200.0):
                polygons.append((4, poly))
            extruded_union |= (land_m > 0).astype(np.uint8)
            # Class 5: offshore_water_rings (cleaned cool-water mask outside landmass)
            water_m = (res["land"]["cool_water_mask"] > 0) & (land_m == 0)
            water_u8 = cv2.morphologyEx(water_m.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
            for poly in mask_to_polygons(water_u8, min_area=400.0, eps_frac=0.004):
                polygons.append((5, poly))
            # Class 6 (explicit hard negatives): flat locator insets (e.g. red Hawaii locator map)
            loc_m = res["insets"].get("locator_mask")
            if loc_m is not None and np.any(loc_m > 0):
                for poly in mask_to_polygons(loc_m, min_area=100.0):
                    polygons.append((6, poly))
        elif "label_masks_dir" in entry:
            mdir = Path(entry["label_masks_dir"])
            for cid, cname in CLASS_NAMES.items():
                mp = mdir / f"{cname}.png"
                if mp.exists():
                    m = np.asarray(Image.open(mp).convert("L"), dtype=np.uint8) > 127
                    for poly in mask_to_polygons(m.astype(np.uint8), min_area=24.0):
                        polygons.append((cid, poly))
                    if cid in EXTRUDED_CLASSES:
                        extruded_union |= m.astype(np.uint8)

        # Class 6: explicit flat_text_cartouche hard negatives
        if not any(cid == 6 for cid, _ in polygons):
            for poly in detect_flat_text_cartouches_pseudo(img_rgb, extruded_union):
                polygons.append((6, poly))

        # --- Emit Macro Full-Sheet View (long side = 1280px) ---
        macro_scale = min(1.0, 1280.0 / float(max(W, H)))
        mw, mh = int(round(W * macro_scale)), int(round(H * macro_scale))
        macro_img = cv2.resize(img_rgb, (mw, mh), interpolation=cv2.INTER_AREA)
        macro_polys = [(cid, pts * macro_scale) for cid, pts in polygons]

        def _emit(tag: str, im: np.ndarray, pl: List[Tuple[int, np.ndarray]]) -> None:
            img_p = out_dir / "images" / split / f"{tag}.jpg"
            lbl_p = out_dir / "labels" / split / f"{tag}.txt"
            write_yolo_seg_sample(im, pl, img_p, lbl_p)
            counts[split] += 1

        _emit(f"{pid}_macro_raw", macro_img, macro_polys)
        if split == "train":
            for a_idx in range(args.aug_multiplier):
                aug_im, aug_pl = apply_carto_aug(macro_img, macro_polys, rng)
                _emit(f"{pid}_macro_aug{a_idx}", aug_im, aug_pl)

        # --- Emit SAHI 1024x1024 Overlapping Micro Tiles ---
        tile_sz = args.tile_size
        stride = int(round(tile_sz * (1.0 - args.tile_overlap)))
        xs = list(range(0, max(1, W - tile_sz + 1), stride))
        ys = list(range(0, max(1, H - tile_sz + 1), stride))
        if W > tile_sz and xs[-1] != W - tile_sz:
            xs.append(W - tile_sz)
        if H > tile_sz and ys[-1] != H - tile_sz:
            ys.append(H - tile_sz)

        for yi, y0 in enumerate(ys):
            for xi, x0 in enumerate(xs):
                tw, th = min(tile_sz, W - x0), min(tile_sz, H - y0)
                tile_im = img_rgb[y0 : y0 + th, x0 : x0 + tw]
                tile_pl = clip_polygons_to_tile(polygons, x0, y0, tw, th)
                # Keep all tiles with objects + 15% pure-background tiles for low FPR
                if not tile_pl and rng.random() > 0.15:
                    continue
                _emit(f"{pid}_t{yi}_{xi}_raw", tile_im, tile_pl)
                if split == "train" and tile_pl:
                    n_t_aug = max(1, args.aug_multiplier // 2)
                    for a_idx in range(n_t_aug):
                        aug_im, aug_pl = apply_carto_aug(tile_im, tile_pl, rng)
                        _emit(f"{pid}_t{yi}_{xi}_aug{a_idx}", aug_im, aug_pl)

    # Write dataset.yaml
    yaml_lines = [
        f"path: {out_dir.resolve()}",
        "train: images/train",
        "val: images/val",
        "names:",
    ] + [f"  {cid}: {name}" for cid, name in CLASS_NAMES.items()]
    (out_dir / "dataset.yaml").write_text("\n".join(yaml_lines) + "\n")
    print(f"[BOOTSTRAP COMPLETE] dataset.yaml -> {out_dir / 'dataset.yaml'} | samples={counts}")


# ==============================================================================
# 3. COLAB L4 TRAINING + DETERMINISTIC ONNX EXPORT
# ==============================================================================

def cmd_train(args: argparse.Namespace) -> None:
    """
    Fine-tune YOLO11m-seg on Colab L4 (24GB VRAM, AMP/BF16, mask_ratio=2, overlap_mask=False)
    and export deterministic `best.pt` + `best.onnx` + `metadata.json` to Drive registry.
    """
    from ultralytics import YOLO  # type: ignore

    model = YOLO(args.model)
    results = model.train(
        data=str(Path(args.data).resolve()),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        optimizer="AdamW",
        lr0=args.lr0,
        lrf=0.05,
        cos_lr=True,
        warmup_epochs=3.0,
        weight_decay=5e-4,
        amp=True,
        mask_ratio=2,          # 2x finer mask prototype resolution for jagged cross-sections!
        overlap_mask=False,    # Keep touching legend tiles & adjacent classes strictly separate
        box=7.5,
        cls=0.6,
        dfl=1.5,
        # Built-in geometric augmentations tuned conservatively for cartography
        degrees=3.0,
        translate=0.08,
        scale=0.35,
        shear=1.5,
        fliplr=0.5,
        flipud=0.0,
        mosaic=0.35,
        close_mosaic=12,
        copy_paste=0.20,
        hsv_h=0.015,
        hsv_s=0.35,
        hsv_v=0.25,
        patience=20,
        project=str(Path(args.project).resolve()),
        name=args.name,
        exist_ok=True,
        seed=args.seed,
        deterministic=True,
    )

    best_pt = Path(results.save_dir) / "weights" / "best.pt"
    if not best_pt.exists():
        raise FileNotFoundError(f"Expected trained checkpoint missing: {best_pt}")

    # Export dynamic-shape deterministic ONNX with simplify=False (prevents onnxslim from constant-folding 1024 prototype shapes!)
    best_model = YOLO(str(best_pt))
    onnx_path = Path(
        best_model.export(
            format="onnx",
            imgsz=args.imgsz,
            dynamic=True,
            simplify=False,
            half=False,
            opset=17,
        )
    )

    if args.export_dir:
        exp_dir = Path(args.export_dir)
        exp_dir.mkdir(parents=True, exist_ok=True)
        shutil.copy2(best_pt, exp_dir / "best.pt")
        shutil.copy2(onnx_path, exp_dir / "best.onnx")

        sha_pt = hashlib.sha256((exp_dir / "best.pt").read_bytes()).hexdigest()
        sha_onnx = hashlib.sha256((exp_dir / "best.onnx").read_bytes()).hexdigest()
        meta = {
            "base_model": args.model,
            "imgsz": args.imgsz,
            "onnx_dynamic": True,
            "epochs": args.epochs,
            "classes": CLASS_NAMES,
            "best_pt_sha256": sha_pt,
            "best_onnx_sha256": sha_onnx,
        }
        (exp_dir / "metadata.json").write_text(json.dumps(meta, indent=2))
        print(f"[EXPORTED TO DRIVE REGISTRY] {exp_dir} (best.pt + best.onnx + metadata.json)")


# ==============================================================================
# 4. RIGOROUS EVALUATION: BOUNDARY IoU, SMALL-TILE RECALL & TITLE-TEXT FPR
# ==============================================================================

def compute_boundary_iou(
    pred_mask: "np.ndarray",
    gt_mask: "np.ndarray",
    band_frac: float = 0.02,
    exclude_crop_walls: bool = True,
) -> Optional[float]:
    """
    Compute Boundary IoU (Cheng et al., CVPR 2021) restricted to a band of thickness
    d = max(3, int(band_frac * diagonal)) around both predicted and ground-truth boundaries.

    Uses `cv2.BORDER_REPLICATE` and excludes artificial tile-crop frame walls strictly along
    segments where `gt_mask` touches the image border (fixes OpenCV `BORDER_CONSTANT=255`
    frame-wall artifact on cropped SAHI tiles without weakening true boundary sensitivity).
    Returns `None` ONLY when `gt` has zero true interior boundary pixels (e.g. solid interior tile).
    """
    H, W = gt_mask.shape[:2]
    d = max(3, int(round(band_frac * math.hypot(H, W))))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * d + 1, 2 * d + 1))

    p = (pred_mask > 0).astype(np.uint8)
    g = (gt_mask > 0).astype(np.uint8)
    p_bdry = p - cv2.erode(p, k, borderType=cv2.BORDER_REPLICATE)
    g_bdry = g - cv2.erode(g, k, borderType=cv2.BORDER_REPLICATE)

    if exclude_crop_walls:
        # Mask out only pixels within (d + 2) of crop-border segments where GT actually touches the frame!
        edge_touch = np.zeros((H, W), dtype=np.uint8)
        edge_touch[0, :] = g[0, :]
        edge_touch[H - 1, :] = g[H - 1, :]
        edge_touch[:, 0] = np.maximum(edge_touch[:, 0], g[:, 0])
        edge_touch[:, W - 1] = np.maximum(edge_touch[:, W - 1], g[:, W - 1])
        if edge_touch.any():
            m_rad = d + 2
            k_wall = cv2.getStructuringElement(cv2.MORPH_RECT, (2 * m_rad + 1, 2 * m_rad + 1))
            wall_ignore = cv2.dilate(edge_touch, k_wall) > 0
            p_bdry[wall_ignore] = 0
            g_bdry[wall_ignore] = 0

    g_cnt = int((g_bdry > 0).sum())
    if g_cnt == 0:
        return None
    inter = int(np.logical_and(p_bdry > 0, g_bdry > 0).sum())
    union = int(np.logical_or(p_bdry > 0, g_bdry > 0).sum())
    return float(inter / max(1, union))


def _load_yolo_gt(lbl_path: Path, H: int, W: int) -> List[Tuple[int, "np.ndarray", Tuple[int, int, int, int]]]:
    items = []
    if not lbl_path.exists():
        return items
    for line in lbl_path.read_text().splitlines():
        parts = line.strip().split()
        if len(parts) < 7:
            continue
        cid = int(parts[0])
        coords = np.asarray([float(v) for v in parts[1:]], dtype=np.float64).reshape(-1, 2)
        coords[:, 0] *= W
        coords[:, 1] *= H
        m = np.zeros((H, W), dtype=np.uint8)
        cv2.fillPoly(m, [np.round(coords).astype(np.int32)], 1)
        x0, y0 = int(coords[:, 0].min()), int(coords[:, 1].min())
        x1, y1 = int(coords[:, 0].max()), int(coords[:, 1].max())
        items.append((cid, m, (x0, y0, x1, y1)))
    return items


def _box_iou(a: Tuple[int, int, int, int], b: Tuple[int, int, int, int]) -> float:
    ix0, iy0 = max(a[0], b[0]), max(a[1], b[1])
    ix1, iy1 = min(a[2], b[2]), min(a[3], b[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    inter = (ix1 - ix0) * (iy1 - iy0)
    area_a = max(1, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1, (b[2] - b[0]) * (b[3] - b[1]))
    return float(inter / max(1, area_a + area_b - inter))


def _rasterize_ultralytics_mask(result_obj, idx: int, H: int, W: int) -> "np.ndarray":
    """
    Convert an Ultralytics segmentation prediction into an exact (H, W) binary uint8 mask
    in original image pixel coordinates — NEVER stretches stride-32 letterbox padding!
    Uses `result_obj.masks.xy[idx]` (already un-letterboxed to (W, H) by Ultralytics) with
    `ultralytics.utils.ops.scale_masks` fallback.
    """
    m = np.zeros((H, W), dtype=np.uint8)
    if result_obj.masks is None:
        return m
    xy_list = getattr(result_obj.masks, "xy", None)
    if xy_list is not None and idx < len(xy_list) and len(xy_list[idx]) >= 3:
        poly = np.round(np.asarray(xy_list[idx], dtype=np.float32)).astype(np.int32)
        poly[:, 0] = np.clip(poly[:, 0], 0, W - 1)
        poly[:, 1] = np.clip(poly[:, 1], 0, H - 1)
        cv2.fillPoly(m, [poly], 1)
        return m
    # Fallback via official Ultralytics letterbox-aware `scale_masks`
    from ultralytics.utils.ops import scale_masks  # type: ignore

    scaled = scale_masks(result_obj.masks.data[idx : idx + 1].unsqueeze(0), (H, W))[0, 0].cpu().numpy()
    return (scaled > 0.5).astype(np.uint8)


def cmd_eval(args: argparse.Namespace) -> None:
    """
    Evaluate trained checkpoint on validation split for:
      1. Ultralytics Mask mAP@50 & mAP@50:95
      2. Boundary IoU (2% band) on `cross_section_profile` (3) and `main_landmass` (4)
      3. Small-Tile Recall on `legend_symbol_tile` (0) & `legend_rock_swatch` (1)
      4. Title-Text False-Positive Rate (FPR) on `flat_text_cartouche` (6)
    """
    from ultralytics import YOLO  # type: ignore

    model = YOLO(args.weights)
    val_res = model.val(data=args.data, imgsz=args.imgsz, conf=0.25, iou=0.50, verbose=False)
    map50_all = float(val_res.seg.map50)
    map5095_all = float(val_res.seg.map)

    # Per-class Mask AP50 & AP50:95 across active extrudable classes (0..4); 6:flat_text_cartouche is gated via title_text_fpr!
    ap_cids = [int(c) for c in getattr(val_res.seg, "ap_class_index", [])]
    ap50_arr = [float(v) for v in getattr(val_res.seg, "ap50", [])]
    ap_arr = [float(v) for v in getattr(val_res.seg, "ap", [])]
    per_class_ap50 = {CLASS_NAMES[c]: round(v, 4) for c, v in zip(ap_cids, ap50_arr) if c in CLASS_NAMES}
    ext_ap50 = [v for c, v in zip(ap_cids, ap50_arr) if c in EXTRUDED_CLASSES]
    ext_ap = [v for c, v in zip(ap_cids, ap_arr) if c in EXTRUDED_CLASSES]
    map50_ext = float(np.mean(ext_ap50)) if ext_ap50 else map50_all
    map5095_ext = float(np.mean(ext_ap)) if ext_ap else map5095_all
    min_ext_ap50 = float(min(ext_ap50)) if ext_ap50 else 0.0

    # Parse dataset.yaml to locate val images/labels for custom Boundary IoU & Title FPR metrics
    ds_root = Path(args.data).resolve().parent
    val_img_dir = ds_root / "images" / "val"
    val_lbl_dir = ds_root / "labels" / "val"

    bdry_scores: Dict[int, List[float]] = {3: [], 4: []}
    bdry_land_macro: List[float] = []
    small_tile_gt = 0
    small_tile_hit = 0
    title_gt_total = 0
    title_fp_hits = 0

    for img_p in sorted(val_img_dir.glob("*.*")):
        img = np.asarray(Image.open(img_p).convert("RGB"), dtype=np.uint8)
        H, W = img.shape[:2]
        gt_items = _load_yolo_gt(val_lbl_dir / f"{img_p.stem}.txt", H, W)
        is_macro = "_macro_" in img_p.stem
        # Ultralytics assumes OpenCV BGR channel order for NumPy arrays
        pred_r = model.predict(cv2.cvtColor(img, cv2.COLOR_RGB2BGR), imgsz=args.imgsz, conf=args.conf, verbose=False)[0]

        pred_items: List[Tuple[int, np.ndarray, Tuple[int, int, int, int]]] = []
        if pred_r.masks is not None and pred_r.boxes is not None:
            cls_arr = pred_r.boxes.cls.cpu().numpy().astype(int)
            xyxy_arr = pred_r.boxes.xyxy.cpu().numpy().astype(int)
            for idx in range(len(cls_arr)):
                pm = _rasterize_ultralytics_mask(pred_r, idx, H, W)
                pred_items.append((int(cls_arr[idx]), pm, tuple(int(v) for v in xyxy_arr[idx])))

        # Boundary IoU for classes 3 (cross_section) and 4 (main_landmass)
        for target_cid in (3, 4):
            gt_union = np.zeros((H, W), dtype=np.uint8)
            pr_union = np.zeros((H, W), dtype=np.uint8)
            for cid, m, _ in gt_items:
                if cid == target_cid:
                    gt_union |= m
            for cid, m, _ in pred_items:
                if cid == target_cid:
                    pr_union |= m
            if gt_union.any():
                b_val = compute_boundary_iou(pr_union, gt_union, exclude_crop_walls=(not is_macro))
                if b_val is not None:
                    bdry_scores[target_cid].append(b_val)
                    if target_cid == 4 and is_macro:
                        bdry_land_macro.append(b_val)

        # Small-tile recall (classes 0, 1)
        for cid, _, gbox in gt_items:
            if cid in (0, 1):
                small_tile_gt += 1
                if any(pcid in (0, 1) and _box_iou(gbox, pbox) >= 0.50 for pcid, _, pbox in pred_items):
                    small_tile_hit += 1

        # False-positive rate on flat_text_cartouche (class 6 falsely predicted as extruded {0,1,2,3})
        for cid, _, gbox in gt_items:
            if cid == 6:
                title_gt_total += 1
                if any(pcid in (0, 1, 2, 3) and _box_iou(gbox, pbox) >= 0.15 for pcid, _, pbox in pred_items):
                    title_fp_hits += 1

    mean_bdry_cs = float(np.mean(bdry_scores[3])) if bdry_scores[3] else None
    mean_bdry_land_all = float(np.mean(bdry_scores[4])) if bdry_scores[4] else None
    # Production runs 4:Land strictly on full-sheet Macro pass; evaluate macro coastlines directly when present!
    mean_bdry_land = float(np.mean(bdry_land_macro)) if bdry_land_macro else mean_bdry_land_all
    small_tile_recall = float(small_tile_hit / max(1, small_tile_gt))
    title_fpr = float(title_fp_hits / max(1, title_gt_total))

    report = {
        "mask_mAP50_extrudable": round(map50_ext, 4),
        "mask_mAP50_95_extrudable": round(map5095_ext, 4),
        "min_extrudable_class_mAP50": round(min_ext_ap50, 4),
        "mask_mAP50_all": round(map50_all, 4),
        "mask_mAP50_95_all": round(map5095_all, 4),
        "per_class_mask_mAP50": per_class_ap50,
        "boundary_iou_cross_section": round(mean_bdry_cs, 4) if mean_bdry_cs is not None else None,
        "boundary_iou_landmass": round(mean_bdry_land, 4) if mean_bdry_land is not None else None,
        "boundary_iou_landmass_all_tiles": round(mean_bdry_land_all, 4) if mean_bdry_land_all is not None else None,
        "small_tile_recall": round(small_tile_recall, 4),
        "title_text_fpr": round(title_fpr, 4),
        "promotion_gate_pass": bool(
            map50_ext >= 0.90
            and map5095_ext >= 0.72
            and min_ext_ap50 >= 0.82
            and small_tile_recall >= 0.96
            and title_fpr <= 0.01
            and mean_bdry_cs is not None
            and mean_bdry_cs >= 0.85
            and mean_bdry_land is not None
            and mean_bdry_land >= 0.85
        ),
    }
    print(json.dumps(report, indent=2))
    if args.out_json:
        Path(args.out_json).write_text(json.dumps(report, indent=2))


# ==============================================================================
# 5. DETERMINISTIC DUAL-SCALE (MACRO 1280 + SAHI 1024 MICRO) INFERENCE
# ==============================================================================

def run_dual_scale_inference(
    weights_path: str,
    img_rgb: "np.ndarray",
    tile_size: int = 1024,
    tile_overlap: float = 0.22,
    conf_thr: float = 0.30,
    batch_size: int = 8,
    macro_imgsz: Optional[int] = None,
    sam2_weights: Optional[str] = None,
) -> Dict[str, object]:
    """
    Run deterministic Dual-Scale Macro (1280px, or tile_size for legacy static ONNX) +
    chunked Micro SAHI (1024px) instance segmentation on ANY historical map sheet,
    applying hard suppression of `offshore_water_rings` (5) and `flat_text_cartouche` (6),
    plus optional SAM 2.1 boundary snapping on organic shapes.
    """
    from ultralytics import YOLO  # type: ignore

    H, W = img_rgb.shape[:2]
    model = YOLO(weights_path)

    # Match Macro resolution strictly to training/export `tile_size` (1024px) to eliminate ONNX 1024/1280 80% prototype truncation!
    if macro_imgsz is None:
        macro_sz = int(tile_size)
    else:
        macro_sz = int(macro_imgsz)

    class_masks: Dict[int, np.ndarray] = {cid: np.zeros((H, W), dtype=np.uint8) for cid in CLASS_NAMES}
    instances: Dict[int, List[Tuple[int, int, int, int, float]]] = {cid: [] for cid in CLASS_NAMES}
    uncertain_boxes: List[Dict[str, object]] = []

    # --- Pass 1: Macro Full-Sheet Pass (BGR for Ultralytics NumPy predictor) ---
    img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
    macro_r = model.predict(img_bgr, imgsz=macro_sz, conf=conf_thr, verbose=False)[0]
    if macro_r.masks is not None and macro_r.boxes is not None:
        cls_arr = macro_r.boxes.cls.cpu().numpy().astype(int)
        conf_arr = macro_r.boxes.conf.cpu().numpy()
        xyxy_arr = macro_r.boxes.xyxy.cpu().numpy()
        for idx in range(len(cls_arr)):
            cid = int(cls_arr[idx])
            cf = float(conf_arr[idx])
            x0, y0, x1, y1 = [int(round(v)) for v in xyxy_arr[idx]]
            if 0.25 <= cf <= 0.65:
                uncertain_boxes.append({"class": CLASS_NAMES[cid], "conf": round(cf, 3), "xyxy": [x0, y0, x1, y1], "scale": "macro"})
            if cid in MACRO_CLASSES:
                pm = _rasterize_ultralytics_mask(macro_r, idx, H, W)
                class_masks[cid] = np.maximum(class_masks[cid], pm)
                instances[cid].append((x0, y0, x1 - x0, y1 - y0, cf))

    # --- Pass 2: Micro SAHI Overlapping 1024px Tile Pass (High Small-Tile Recall!) ---
    stride = int(round(tile_size * (1.0 - tile_overlap)))
    xs = list(range(0, max(1, W - tile_size + 1), stride))
    ys = list(range(0, max(1, H - tile_size + 1), stride))
    if W > tile_size and xs[-1] != W - tile_size:
        xs.append(W - tile_size)
    if H > tile_size and ys[-1] != H - tile_size:
        ys.append(H - tile_size)

    tiles_batch = []
    tile_coords = []
    for y0 in ys:
        for x0 in xs:
            tw, th = min(tile_size, W - x0), min(tile_size, H - y0)
            tiles_batch.append(img_bgr[y0 : y0 + th, x0 : x0 + tw])
            tile_coords.append((x0, y0, tw, th))

    # Chunked batched GPU inference on L4 Tensor Cores (prevents VRAM OOM on 10K-14K 300-DPI scans!)
    chunk_sz = max(1, int(batch_size))
    batch_results = []
    for start in range(0, len(tiles_batch), chunk_sz):
        chunk = tiles_batch[start : start + chunk_sz]
        batch_results.extend(model.predict(chunk, imgsz=tile_size, conf=conf_thr, verbose=False))
    for (x0, y0, tw, th), r in zip(tile_coords, batch_results):
        if r.masks is None or r.boxes is None:
            continue
        cls_arr = r.boxes.cls.cpu().numpy().astype(int)
        conf_arr = r.boxes.conf.cpu().numpy()
        xyxy_arr = r.boxes.xyxy.cpu().numpy()
        for idx in range(len(cls_arr)):
            cid = int(cls_arr[idx])
            cf = float(conf_arr[idx])
            lx0, ly0, lx1, ly1 = [int(round(v)) for v in xyxy_arr[idx]]
            gx0, gy0, gx1, gy1 = x0 + lx0, y0 + ly0, x0 + lx1, y0 + ly1
            if 0.25 <= cf <= 0.65:
                uncertain_boxes.append({"class": CLASS_NAMES[cid], "conf": round(cf, 3), "xyxy": [gx0, gy0, gx1, gy1], "scale": "micro"})
            if cid in MICRO_CLASSES:
                pm = _rasterize_ultralytics_mask(r, idx, th, tw)
                class_masks[cid][y0 : y0 + th, x0 : x0 + tw] = np.maximum(class_masks[cid][y0 : y0 + th, x0 : x0 + tw], pm)
                instances[cid].append((gx0, gy0, gx1 - gx0, gy1 - gy0, cf))

    # --- Hard Suppression of Negative Classes (5: offshore_water_rings, 6: flat_text_cartouche) ---
    class_masks[4][class_masks[5] > 0] = 0
    for cid in (0, 1, 2, 3):
        class_masks[cid][class_masks[6] > 0] = 0

    # --- Optional SAM 2.1 Boundary Snapper on Cross-Sections (3) ---
    if sam2_weights and class_masks[3].any():
        try:
            from ultralytics import SAM  # type: ignore

            sam = SAM(sam2_weights)
            n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(class_masks[3], connectivity=8)
            refined_cs = np.zeros_like(class_masks[3])
            for i in range(1, n_cc):
                bx, by, bw, bh, area = st_cc[i]
                if area < 100:
                    continue
                pad = 12
                rx0, ry0 = max(0, bx - pad), max(0, by - pad)
                rx1, ry1 = min(W, bx + bw + pad), min(H, by + bh + pad)
                roi = img_bgr[ry0:ry1, rx0:rx1]
                sres = sam.predict(roi, bboxes=[[bx - rx0, by - ry0, bx + bw - rx0, by + bh - ry0]], verbose=False)
                if sres and sres[0].masks is not None and len(sres[0].masks.data) > 0:
                    sm = _rasterize_ultralytics_mask(sres[0], 0, ry1 - ry0, rx1 - rx0)
                    guard = cv2.dilate((lbl_cc[ry0:ry1, rx0:rx1] == i).astype(np.uint8), np.ones((15, 15), np.uint8))
                    refined_cs[ry0:ry1, rx0:rx1] = np.maximum(refined_cs[ry0:ry1, rx0:rx1], sm & guard)
            if refined_cs.sum() > class_masks[3].sum() * 0.50:
                class_masks[3] = refined_cs
        except Exception as exc:
            print(f"[WARN] SAM 2.1 refinement skipped ({exc})")

    return {
        "masks": class_masks,
        "instances": instances,
        "ml_hints": {
            "symbol_tile_prob": class_masks[0].astype(np.float32),
            "rock_swatch_prob": class_masks[1].astype(np.float32),
            "inset_prob": class_masks[2].astype(np.float32),
            "cross_section_prob": class_masks[3].astype(np.float32),
            "island_prob": class_masks[4].astype(np.float32),
            "ocean_prob": class_masks[5].astype(np.float32),
            "title_text_prob": class_masks[6].astype(np.float32),
        },
        "active_learning_flags": uncertain_boxes,
    }


def cmd_infer(args: argparse.Namespace) -> None:
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    img_rgb = np.asarray(Image.open(args.image).convert("RGB"), dtype=np.uint8)
    out = run_dual_scale_inference(
        weights_path=args.weights,
        img_rgb=img_rgb,
        tile_size=args.tile_size,
        tile_overlap=args.tile_overlap,
        conf_thr=args.conf,
        batch_size=args.batch_size,
        macro_imgsz=args.macro_imgsz,
        sam2_weights=args.sam2_weights,
    )
    for cid, cname in CLASS_NAMES.items():
        Image.fromarray(out["masks"][cid] * 255).save(out_dir / f"mask_{cid}_{cname}.png")
    summary = {
        "image": str(args.image),
        "weights": str(args.weights),
        "pixel_fractions": {CLASS_NAMES[cid]: round(float(out["masks"][cid].mean()), 5) for cid in CLASS_NAMES},
        "active_learning_flag_count": len(out["active_learning_flags"]),
        "active_learning_flags": out["active_learning_flags"][:50],
    }
    (out_dir / "inference_report.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))


# ==============================================================================
# CLI ENTRYPOINT
# ==============================================================================

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Pathfindr Cartographic 3D-Element Segmenter (Colab L4 Pipeline)")
    sub = p.add_subparsers(dest="cmd", required=True)

    pb = sub.add_parser("bootstrap", help="Generate dual-scale YOLO-seg dataset + CartoAug from verified plates")
    pb.add_argument("--manifest", required=True, help="JSON manifest of verified map plates")
    pb.add_argument("--out-dir", required=True, help="Output YOLO-seg dataset directory")
    pb.add_argument("--tile-size", type=int, default=1024)
    pb.add_argument("--tile-overlap", type=float, default=0.22)
    pb.add_argument("--aug-multiplier", type=int, default=4)
    pb.add_argument("--seed", type=int, default=42)

    pt = sub.add_parser("train", help="Fine-tune YOLO11m-seg on Colab L4 and export ONNX + PyTorch weights")
    pt.add_argument("--data", required=True, help="Path to dataset.yaml")
    pt.add_argument("--model", default="yolo11m-seg.pt")
    pt.add_argument("--epochs", type=int, default=60)
    pt.add_argument("--imgsz", type=int, default=1024)
    pt.add_argument("--batch", type=int, default=8)
    pt.add_argument("--lr0", type=float, default=8e-4)
    pt.add_argument("--device", default="0")
    pt.add_argument("--project", default="/content/carto_runs")
    pt.add_argument("--name", default="carto_seg_v1")
    pt.add_argument("--export-dir", default="/content/drive/MyDrive/Pathfindr_Relief_Studio/models/carto_seg_v1")
    pt.add_argument("--seed", type=int, default=42)

    pe = sub.add_parser("eval", help="Evaluate mAP, Boundary IoU, Small-Tile Recall & Title-Text FPR")
    pe.add_argument("--weights", required=True)
    pe.add_argument("--data", required=True)
    pe.add_argument("--imgsz", type=int, default=1024)
    pe.add_argument("--conf", type=float, default=0.30)
    pe.add_argument("--out-json", default=None)

    pi = sub.add_parser("infer", help="Run Dual-Scale Macro + SAHI Micro inference on any historical map")
    pi.add_argument("--weights", required=True)
    pi.add_argument("--image", required=True)
    pi.add_argument("--out-dir", required=True)
    pi.add_argument("--tile-size", type=int, default=1024)
    pi.add_argument("--tile-overlap", type=float, default=0.22)
    pi.add_argument("--batch-size", type=int, default=8, help="SAHI tile mini-batch size (OOM guard for 10K-14K scans)")
    pi.add_argument("--macro-imgsz", type=int, default=None, help="Override macro pass resolution (auto-guarded for static ONNX)")
    pi.add_argument("--conf", type=float, default=0.30)
    pi.add_argument("--sam2-weights", default=None, help="Optional SAM 2.1 weights (e.g. sam2.1_b.pt) for boundary snapping")

    return p


def main(argv: Optional[Sequence[str]] = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.cmd == "bootstrap":
        cmd_bootstrap(args)
    elif args.cmd == "train":
        cmd_train(args)
    elif args.cmd == "eval":
        cmd_eval(args)
    elif args.cmd == "infer":
        cmd_infer(args)


if __name__ == "__main__":
    main()
