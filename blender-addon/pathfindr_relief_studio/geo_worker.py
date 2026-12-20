#!/usr/bin/env python3
"""
Pathfindr Relief Studio v2.0 — Portable Geospatial & DEM Worker
===============================================================
Standalone CLI invoked by the Pathfindr Blender add-on (zero `bpy` dependency).
Dependencies: rasterio, pyproj, scipy, numpy, Pillow, PyMuPDF (pymupdf), requests.

Subcommands:
  --cmd check        Verify geospatial packages and print capabilities JSON.
  --cmd geocode      Query Nominatim for a place bounding box.
  --cmd georef_build Process a georeferenced GeoTIFF or USGS GeoPDF (Workflow A).
  --cmd prepare_scan Load an un-georeferenced scan/PDF onto an editable sheet (Workflow B).
  --cmd fetch_guide  Fetch DEM & render hillshade guide for Find & Pin (Workflow B).
  --cmd warp_to_pins Projective / Diffeomorphic TPS warp DEM onto scan grid (Workflow B).
  --cmd custom_build Fetch DEM & compute attributes for Custom Original Map (Workflow C).
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import traceback
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates, sobel

Image.MAX_IMAGE_PIXELS = None

DEFAULT_CACHE_DIR = Path.home() / ".cache" / "pathfindr_relief"
USER_AGENT = "PathfindrReliefStudio/2.0 (https://www.pathfindr.world)"

# ---------------------------------------------------------------------------
# Helpers & Logging
# ---------------------------------------------------------------------------


def _log(msg: str) -> None:
    print(f"[PathfindrGeo] {msg}", file=sys.stderr, flush=True)


def _default_dem_cache(cache_dir: Optional[Path]) -> Path:
    root = cache_dir if cache_dir else DEFAULT_CACHE_DIR
    d = root / "dem"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _normalize_lon(lon: float) -> float:
    return ((float(lon) + 180.0) % 360.0) - 180.0


def _is_us_bounds(lon0: float, lat0: float, lon1: float, lat1: float) -> bool:
    """Return True if bbox intersects CONUS, Alaska, Hawaii, or PR/USVI."""
    boxes = (
        (-125.5, 24.0, -66.5, 49.6),   # CONUS
        (-179.9, 51.0, -129.0, 71.6),  # Alaska main
        (171.5, 51.0, 179.99, 56.0),   # Western Aleutians
        (-161.0, 18.5, -154.5, 22.5),  # Hawaii
        (-68.2, 17.5, -64.4, 18.6),    # PR / USVI
    )
    for bx0, by0, bx1, by1 in boxes:
        if lon1 >= bx0 and lon0 <= bx1 and lat1 >= by0 and lat0 <= by1:
            return True
    return False


def _choose_utm_epsg(lon_c: float, lat_c: float) -> str:
    lon_n = _normalize_lon(lon_c)
    zone = int(math.floor((lon_n + 180.0) / 6.0)) + 1
    zone = max(1, min(60, zone))
    prefix = 326 if lat_c >= 0.0 else 327
    return f"EPSG:{prefix}{zone:02d}"


# ---------------------------------------------------------------------------
# GeoTIFF / GeoPDF Inspection & Rendering
# ---------------------------------------------------------------------------


def _ogc_datum_to_proj4(datum: str) -> str:
    d = (datum or "").strip().upper()
    if d.startswith("NAS") or "NAD27" in d or "CLARKE" in d:
        return "+datum=NAD27"
    if d.startswith("NAR") or "NAD83" in d:
        return "+datum=NAD83"
    if d.startswith("OHI") or d.startswith("OHA") or "HAWAII" in d:
        return "+ellps=clrk66 +towgs84=61,-285,-181,0,0,0,0"
    if d.startswith("WGE") or d.startswith("WGD") or "WGS" in d:
        return "+datum=WGS84"
    return "+datum=WGS84"


def _ogc_units_to_proj4(units: str) -> str:
    u = (units or "M").strip().upper()
    if u in ("M", "METER", "METERS", "METRE"):
        return "+units=m"
    if u in ("USFT", "FT_US", "US_FT"):
        return "+units=us-ft"
    if u in ("FT", "FOOT", "FEET"):
        return "+units=ft"
    return "+units=m"


def _extract_pdf_parens_or_num(block: str, key: str) -> Optional[str]:
    m = re.search(rf"/{re.escape(key)}\s*\(([^)]*)\)", block)
    if m:
        return m.group(1).strip()
    m2 = re.search(rf"/{re.escape(key)}\s+([-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?)", block)
    if m2:
        return m2.group(1).strip()
    return None


def _extract_pdf_bracket_numbers(block: str, key: str) -> List[float]:
    m = re.search(rf"/{re.escape(key)}\s*\[([^\]]+)\]", block, re.S)
    if not m:
        return []
    inner = m.group(1)
    # Handle both `(num)` and plain `num`
    tokens = re.findall(r"[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?", inner)
    return [float(t) for t in tokens]


def _resolve_pdf_refs(doc, text: str, depth: int = 0) -> str:
    if depth > 4:
        return text
    def _sub(m):
        xref = int(m.group(1))
        try:
            obj_txt = doc.xref_object(xref)
            return _resolve_pdf_refs(doc, obj_txt, depth + 1)
        except Exception:
            return m.group(0)
    return re.sub(r"(\d+)\s+0\s+R\b", _sub, text)


def _solve_affine_least_squares(src_xy: np.ndarray, dst_xy: np.ndarray):
    """Solve dst = M @ [src_x, src_y, 1] returning rasterio.Affine + RMS error in dst units."""
    from rasterio.transform import Affine

    A = np.column_stack([src_xy[:, 0], src_xy[:, 1], np.ones(len(src_xy), dtype=np.float64)])
    cx, _, _, _ = np.linalg.lstsq(A, dst_xy[:, 0], rcond=None)
    cy, _, _, _ = np.linalg.lstsq(A, dst_xy[:, 1], rcond=None)
    pred_x = A @ cx
    pred_y = A @ cy
    rms = float(np.sqrt(np.mean((pred_x - dst_xy[:, 0]) ** 2 + (pred_y - dst_xy[:, 1]) ** 2)))
    aff = Affine(float(cx[0]), float(cx[1]), float(cx[2]), float(cy[0]), float(cy[1]), float(cy[2]))
    return aff, rms


def _extract_top_level_dicts(text: str) -> List[str]:
    """Extract top-level PDF dictionaries `<< ... >>` without splitting nested sub-dictionaries."""
    blocks: List[str] = []
    i = 0
    n = len(text)
    depth = 0
    start = -1
    in_parens = 0
    while i < n - 1:
        ch = text[i]
        if ch == "\\" and in_parens > 0:
            i += 2
            continue
        if ch == "(":
            in_parens += 1
            i += 1
            continue
        if ch == ")" and in_parens > 0:
            in_parens -= 1
            i += 1
            continue
        if in_parens == 0:
            if text[i : i + 2] == "<<":
                if depth == 0:
                    start = i
                depth += 1
                i += 2
                continue
            if text[i : i + 2] == ">>":
                if depth > 0:
                    depth -= 1
                    if depth == 0 and start >= 0:
                        blocks.append(text[start : i + 2])
                        start = -1
                i += 2
                continue
        i += 1
    return blocks


def _parse_geopdf_metadata(pdf_path: Path, page_index: int = 0) -> Optional[Dict[str, Any]]:
    """
    Parse OGC `/LGIDict` or ISO 32000 `/VP /Measure` geospatial dictionaries directly via PyMuPDF.
    Returns CRS, pixel-to-CRS mapping info in page.rect coordinates, and neatline points in page.rect.
    """
    import pymupdf
    from pyproj import CRS, Transformer

    doc = pymupdf.open(str(pdf_path))
    if len(doc) == 0:
        raise RuntimeError(f"PDF has no pages: {pdf_path}")
    page = doc[min(page_index, len(doc) - 1)]
    page_w_pt = float(page.rect.width)
    page_h_pt = float(page.rect.height)
    inv_t = ~page.transformation_matrix

    # 1. Try OGC /LGIDict
    lgi_type, lgi_raw = doc.xref_get_key(page.xref, "LGIDict")
    if lgi_type != "null" and lgi_raw:
        resolved = _resolve_pdf_refs(doc, lgi_raw)
        blocks = _extract_top_level_dicts(resolved)
        best_info = None
        best_area = -1.0
        for blk in blocks:
            if "/CTM" not in blk and "/Registration" not in blk:
                continue
            proj_match = re.search(r"/Projection\s*<<(.*?)>>", blk, re.S)
            if not proj_match:
                proj_match = re.search(r"/Display\s*<<(.*?)>>", blk, re.S)
            if not proj_match:
                continue
            pblk = proj_match.group(1)
            ptype = (_extract_pdf_parens_or_num(pblk, "ProjectionType") or "").upper()
            datum = _extract_pdf_parens_or_num(pblk, "Datum") or "WGE"
            units = _extract_pdf_parens_or_num(pblk, "Units") or "M"
            cm = float(_extract_pdf_parens_or_num(pblk, "CentralMeridian") or 0.0)
            lat0 = float(_extract_pdf_parens_or_num(pblk, "OriginLatitude") or 0.0)
            fe = float(_extract_pdf_parens_or_num(pblk, "FalseEasting") or 0.0)
            fn = float(_extract_pdf_parens_or_num(pblk, "FalseNorthing") or 0.0)
            sf = float(_extract_pdf_parens_or_num(pblk, "ScaleFactor") or 1.0)
            sp1 = _extract_pdf_parens_or_num(pblk, "StandardParallelOne")
            sp2 = _extract_pdf_parens_or_num(pblk, "StandardParallelTwo")
            zone = _extract_pdf_parens_or_num(pblk, "Zone")

            datum_p4 = _ogc_datum_to_proj4(datum)
            units_p4 = _ogc_units_to_proj4(units)
            if ptype == "PH":
                p4 = f"+proj=poly +lat_0={lat0} +lon_0={cm} +x_0={fe} +y_0={fn} {datum_p4} {units_p4} +no_defs"
            elif ptype == "TM":
                p4 = f"+proj=tmerc +lat_0={lat0} +lon_0={cm} +k={sf} +x_0={fe} +y_0={fn} {datum_p4} {units_p4} +no_defs"
            elif ptype == "UT":
                z_num = int(round(abs(float(zone)))) if zone else int(math.floor((cm + 180.0) / 6.0)) + 1
                south = "+south " if (zone and float(zone) < 0) or lat0 < 0 else ""
                p4 = f"+proj=utm +zone={z_num} {south}{datum_p4} {units_p4} +no_defs"
            elif ptype in ("LE", "LC", "LA"):
                s1 = float(sp1) if sp1 is not None else lat0
                s2 = float(sp2) if sp2 is not None else s1
                p4 = f"+proj=lcc +lat_1={s1} +lat_2={s2} +lat_0={lat0} +lon_0={cm} +x_0={fe} +y_0={fn} {datum_p4} {units_p4} +no_defs"
            elif ptype == "AC":
                s1 = float(sp1) if sp1 is not None else lat0
                s2 = float(sp2) if sp2 is not None else s1
                p4 = f"+proj=aea +lat_1={s1} +lat_2={s2} +lat_0={lat0} +lon_0={cm} +x_0={fe} +y_0={fn} {datum_p4} {units_p4} +no_defs"
            elif ptype in ("GE", "GEO"):
                p4 = f"+proj=longlat {datum_p4} +no_defs"
            else:
                continue

            crs = CRS.from_proj4(p4)
            # Extract Registration pairs OR CTM
            reg_m = re.search(r"/Registration\s*\[(.*?)\]\s*(?:/[A-Z]|>>)", blk, re.S)
            page_pts = []
            crs_pts = []
            if reg_m:
                quads = re.findall(r"\[([^\[\]]+)\]", reg_m.group(1))
                for q in quads:
                    vals = [float(t) for t in re.findall(r"[-+]?[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?", q)]
                    if len(vals) >= 4:
                        pt = pymupdf.Point(vals[0], vals[1]) * inv_t
                        page_pts.append([float(pt.x), float(pt.y)])
                        crs_pts.append([vals[2], vals[3]])
            if len(page_pts) < 3:
                ctm = _extract_pdf_bracket_numbers(blk, "CTM")
                if len(ctm) == 6:
                    a, b, c, d, tx, ty = ctm
                    for px_p, py_p in ((0.0, 0.0), (page_w_pt, 0.0), (page_w_pt, page_h_pt), (0.0, page_h_pt)):
                        p_pdf = pymupdf.Point(px_p, py_p) * page.transformation_matrix
                        cx = a * p_pdf.x + c * p_pdf.y + tx
                        cy = b * p_pdf.x + d * p_pdf.y + ty
                        page_pts.append([px_p, py_p])
                        crs_pts.append([cx, cy])
            if len(page_pts) < 3:
                continue

            neat_nums = _extract_pdf_bracket_numbers(blk, "Neatline")
            neat_page_pts = []
            if len(neat_nums) >= 6:
                for k in range(0, len(neat_nums) - 1, 2):
                    pt = pymupdf.Point(neat_nums[k], neat_nums[k + 1]) * inv_t
                    neat_page_pts.append([float(pt.x), float(pt.y)])
                xs = [p[0] for p in neat_page_pts]
                ys = [p[1] for p in neat_page_pts]
                area = (max(xs) - min(xs)) * (max(ys) - min(ys))
            else:
                xs = [p[0] for p in page_pts]
                ys = [p[1] for p in page_pts]
                area = (max(xs) - min(xs)) * (max(ys) - min(ys))

            if area > best_area:
                best_area = area
                aff_page, rms_m = _solve_affine_least_squares(np.array(page_pts), np.array(crs_pts))
                best_info = {
                    "format": "GeoPDF_LGIDict",
                    "crs": crs,
                    "crs_wkt": crs.to_wkt(),
                    "page_w_pt": page_w_pt,
                    "page_h_pt": page_h_pt,
                    "page_to_crs_affine": aff_page,
                    "neatline_page_pts": neat_page_pts,
                    "rms_m": rms_m,
                    "description": _extract_pdf_parens_or_num(blk, "Description") or pdf_path.stem,
                }
        if best_info is not None:
            return best_info

    # 2. Try ISO 32000 /VP + /Measure
    vp_type, vp_raw = doc.xref_get_key(page.xref, "VP")
    if vp_type != "null" and vp_raw:
        resolved = _resolve_pdf_refs(doc, vp_raw)
        vp_blocks = _extract_top_level_dicts(resolved)
        best_info = None
        best_area = -1.0
        for blk in vp_blocks:
            if "/Measure" not in blk and "/GPTS" not in blk:
                continue
            bbox = _extract_pdf_bracket_numbers(blk, "BBox")
            gpts = _extract_pdf_bracket_numbers(blk, "GPTS")
            lpts = _extract_pdf_bracket_numbers(blk, "LPTS")
            wkt_m = re.search(r"/WKT\s*\(((?:\\.|[^()])*)\)", blk, re.S)
            epsg_m = re.search(r"/EPSG\s+(\d+)", blk)
            if len(bbox) < 4 or len(gpts) < 6 or (not wkt_m and not epsg_m):
                continue

            if wkt_m:
                wkt = wkt_m.group(1).replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\")
                crs = CRS.from_wkt(wkt)
            else:
                crs = CRS.from_epsg(int(epsg_m.group(1)))

            bx0, by0, bx1, by1 = bbox[:4]
            if not lpts or len(lpts) != len(gpts):
                lpts = [0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0]

            # Build PDF points from BBox + LPTS, verify lat polarity against page_y!
            def _make_pts(y_top_first: bool):
                p_pts = []
                for k in range(0, min(len(lpts), len(gpts)) - 1, 2):
                    lx, ly = lpts[k], lpts[k + 1]
                    if y_top_first:
                        px_pdf = bx0 + lx * (bx1 - bx0)
                        py_pdf = by0 + ly * (by1 - by0)
                    else:
                        # Standard [llx, lly, urx, ury] where ly=0 is bottom
                        x_lo, x_hi = min(bx0, bx1), max(bx0, bx1)
                        y_lo, y_hi = min(by0, by1), max(by0, by1)
                        px_pdf = x_lo + lx * (x_hi - x_lo)
                        py_pdf = y_lo + ly * (y_hi - y_lo)
                    pt = pymupdf.Point(px_pdf, py_pdf) * inv_t
                    p_pts.append([float(pt.x), float(pt.y)])
                return p_pts

            lat_vals = [gpts[k] for k in range(0, len(gpts) - 1, 2)]
            lon_vals = [gpts[k + 1] for k in range(0, len(gpts) - 1, 2)]
            pts_direct = _make_pts(True)
            pts_ll = _make_pts(False)
            # North (higher lat) MUST have smaller page_y (top of page)!
            corr_direct = np.corrcoef([p[1] for p in pts_direct], lat_vals)[0, 1] if len(lat_vals) >= 3 else -1.0
            corr_ll = np.corrcoef([p[1] for p in pts_ll], lat_vals)[0, 1] if len(lat_vals) >= 3 else 0.0
            page_pts = pts_direct if corr_direct <= corr_ll else pts_ll

            tf = Transformer.from_crs("EPSG:4326", crs, always_xy=True)
            crs_pts = [list(tf.transform(lon, lat)) for lon, lat in zip(lon_vals, lat_vals)]

            neat_corners = [
                pymupdf.Point(min(bx0, bx1), min(by0, by1)) * inv_t,
                pymupdf.Point(max(bx0, bx1), min(by0, by1)) * inv_t,
                pymupdf.Point(max(bx0, bx1), max(by0, by1)) * inv_t,
                pymupdf.Point(min(bx0, bx1), max(by0, by1)) * inv_t,
            ]
            xs = [p.x for p in neat_corners]
            ys = [p.y for p in neat_corners]
            area = (max(xs) - min(xs)) * (max(ys) - min(ys))
            if area > best_area:
                best_area = area
                aff_page, rms_m = _solve_affine_least_squares(np.array(page_pts), np.array(crs_pts))
                best_info = {
                    "format": "GeoPDF_ISO32000_VP",
                    "crs": crs,
                    "crs_wkt": crs.to_wkt(),
                    "page_w_pt": page_w_pt,
                    "page_h_pt": page_h_pt,
                    "page_to_crs_affine": aff_page,
                    "neatline_page_pts": [[float(p.x), float(p.y)] for p in neat_corners],
                    "rms_m": rms_m,
                    "description": pdf_path.stem,
                }
        if best_info is not None:
            return best_info

    return None


def _render_pdf_to_rgb(pdf_path: Path, max_long_px: int = 4800, page_index: int = 0) -> Tuple[np.ndarray, float, float]:
    import pymupdf

    doc = pymupdf.open(str(pdf_path))
    page = doc[min(page_index, len(doc) - 1)]
    w_pt, h_pt = float(page.rect.width), float(page.rect.height)
    scale = float(max_long_px) / max(1.0, max(w_pt, h_pt))
    scale = max(0.5, min(6.0, scale))
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    if pix.n == 4:
        arr = arr[:, :, :3]
    elif pix.n == 1:
        arr = np.repeat(arr, 3, axis=2)
    return arr.copy(), w_pt, h_pt


def _read_raster_rgb(src_path: Path, max_long_px: int = 4800) -> Tuple[np.ndarray, int, int]:
    """Read a GeoTIFF or plain image into an 8-bit RGB array capped at max_long_px (never altering aspect)."""
    suf = src_path.suffix.lower()
    if suf in (".tif", ".tiff"):
        import rasterio

        with rasterio.open(str(src_path)) as ds:
            raw_w, raw_h = ds.width, ds.height
            scale = min(1.0, float(max_long_px) / float(max(raw_w, raw_h)))
            out_w = max(16, int(round(raw_w * scale)))
            out_h = max(16, int(round(raw_h * scale)))
            if ds.count >= 3:
                arr = ds.read([1, 2, 3], out_shape=(3, out_h, out_w))
                rgb = np.transpose(arr, (1, 2, 0))
            elif ds.count == 1:
                band = ds.read(1, out_shape=(out_h, out_w))
                try:
                    cmap = ds.colormap(1)
                except Exception:
                    cmap = None
                if cmap:
                    lut = np.zeros((256, 3), dtype=np.uint8)
                    for k, v in cmap.items():
                        if 0 <= int(k) < 256:
                            lut[int(k)] = v[:3]
                    rgb = lut[np.clip(band, 0, 255).astype(np.uint8)]
                else:
                    rgb = np.repeat(band[:, :, None], 3, axis=2)
            else:
                rgb = np.repeat(ds.read(1, out_shape=(out_h, out_w))[:, :, None], 3, axis=2)
            if rgb.dtype != np.uint8:
                rmin, rmax = float(np.nanmin(rgb)), float(np.nanmax(rgb))
                if rmax > rmin:
                    rgb = np.clip(((rgb.astype(np.float32) - rmin) / (rmax - rmin)) * 255.0, 0, 255).astype(np.uint8)
                else:
                    rgb = np.zeros((out_h, out_w, 3), dtype=np.uint8)
            return rgb.copy(), raw_w, raw_h

    im = Image.open(str(src_path)).convert("RGB")
    raw_w, raw_h = im.size
    if max(raw_w, raw_h) > max_long_px:
        scale = float(max_long_px) / float(max(raw_w, raw_h))
        im = im.resize((max(16, int(round(raw_w * scale))), max(16, int(round(raw_h * scale)))), Image.Resampling.LANCZOS)
    return np.asarray(im, dtype=np.uint8), raw_w, raw_h


# ---------------------------------------------------------------------------
# Pure-NumPy / SciPy Neatline Detector
# ---------------------------------------------------------------------------


def _detect_neatline_uv_pure(rgb: np.ndarray) -> Tuple[float, float, float, float, bool]:
    """
    Lightweight pure-NumPy/SciPy rectangular neatline detector returning (u0, v0, u1, v1, detected).
    Scores strong ink border lines that separate mapped interior from bright paper margins.
    Falls back cleanly to full-frame (0.0, 0.0, 1.0, 1.0, False) if no clear frame exists.
    """
    H, W = rgb.shape[:2]
    gray = 0.299 * rgb[:, :, 0].astype(np.float32) + 0.587 * rgb[:, :, 1].astype(np.float32) + 0.114 * rgb[:, :, 2].astype(np.float32)

    b = max(4, int(min(W, H) * 0.02))
    border_vals = np.concatenate([gray[:b, :].ravel(), gray[-b:, :].ravel(), gray[:, :b].ravel(), gray[:, -b:].ravel()])
    paper_g = float(np.percentile(border_vals, 75))
    dark_line = ((paper_g - gray) > 28.0).astype(np.float32)

    def _find_edge(axis: int, lo_frac: float, hi_frac: float, outer_is_less: bool) -> Optional[float]:
        n = H if axis == 0 else W
        lo, hi = max(4, int(n * lo_frac)), min(n - 5, int(n * hi_frac))
        if hi <= lo + 4:
            return None
        mid_a, mid_b = int((W if axis == 0 else H) * 0.18), int((W if axis == 0 else H) * 0.82)
        if axis == 0:
            prof = dark_line[lo:hi, mid_a:mid_b].mean(axis=1)
        else:
            prof = dark_line[mid_a:mid_b, lo:hi].mean(axis=0)

        pad = max(8, int(n * 0.015))
        cand_idxs = np.where(prof >= 0.45)[0]
        if len(cand_idxs) == 0:
            return None

        best_score = -1e9
        best_abs = None
        for ci in cand_idxs:
            idx_abs = lo + int(ci)
            if axis == 0:
                a_out = gray[max(0, idx_abs - pad) : max(1, idx_abs - 2), mid_a:mid_b]
                a_in = gray[min(H - 1, idx_abs + 3) : min(H, idx_abs + pad + 2), mid_a:mid_b]
            else:
                a_out = gray[mid_a:mid_b, max(0, idx_abs - pad) : max(1, idx_abs - 2)]
                a_in = gray[mid_a:mid_b, min(W - 1, idx_abs + 3) : min(W, idx_abs + pad + 2)]
            if not outer_is_less:
                a_out, a_in = a_in, a_out
            if a_out.size == 0 or a_in.size == 0:
                continue
            out_g = float(a_out.mean())
            in_g = float(a_in.mean())
            jump = out_g - in_g
            is_paper_outer = out_g >= (paper_g - 32.0)
            score = float(prof[ci]) * 40.0 + jump * 1.6 + (35.0 if is_paper_outer else -30.0)
            if score > best_score:
                best_score = score
                best_abs = idx_abs

        if best_abs is None or best_score < 25.0:
            return None
        return float(best_abs) / float(n)

    v0 = _find_edge(0, 0.015, 0.24, True)
    v1 = _find_edge(0, 0.72, 0.985, False)
    u0 = _find_edge(1, 0.015, 0.24, True)
    u1 = _find_edge(1, 0.72, 0.985, False)
    if None in (u0, v0, u1, v1):
        return 0.0, 0.0, 1.0, 1.0, False
    if (u1 - u0) < 0.45 or (v1 - v0) < 0.45:
        return 0.0, 0.0, 1.0, 1.0, False
    return round(float(u0), 5), round(float(v0), 5), round(float(u1), 5), round(float(v1), 5), True


# ---------------------------------------------------------------------------
# DEM Fetcher & Local Disk Cache (3DEP 1/3s -> 3DEP 1s -> Copernicus -> Terrarium)
# ---------------------------------------------------------------------------


def _quantize_bounds(lon0: float, lat0: float, lon1: float, lat1: float, step: float = 0.05) -> Tuple[float, float, float, float]:
    ql0 = math.floor(lon0 / step) * step
    qb0 = math.floor(lat0 / step) * step
    ql1 = math.ceil(lon1 / step) * step
    qb1 = math.ceil(lat1 / step) * step
    return round(ql0, 4), round(qb0, 4), round(ql1, 4), round(qb1, 4)


def _3dep_tile_names(lon0: float, lat0: float, lon1: float, lat1: float) -> List[str]:
    pad = 0.005
    lat_lo = int(math.floor(lat0 - pad))
    lat_hi = int(math.floor(lat1 + pad))
    lon_lo = int(math.floor(lon0 - pad))
    lon_hi = int(math.floor(lon1 + pad))
    tiles = []
    for lt in range(lat_lo, lat_hi + 1):
        nw_lat = lt + 1
        ns = "n" if nw_lat >= 0 else "s"
        for ln in range(lon_lo, lon_hi + 1):
            ew = "e" if ln >= 0 else "w"
            tiles.append(f"{ns}{abs(nw_lat):02d}{ew}{abs(ln):03d}")
    return sorted(set(tiles))


def _copernicus_tile_names(lon0: float, lat0: float, lon1: float, lat1: float) -> List[str]:
    pad = 0.005
    lat_lo = int(math.floor(lat0 - pad))
    lat_hi = int(math.floor(lat1 + pad))
    lon_lo = int(math.floor(lon0 - pad))
    lon_hi = int(math.floor(lon1 + pad))
    tiles = []
    for lt in range(lat_lo, lat_hi + 1):
        ns = "N" if lt >= 0 else "S"
        for ln in range(lon_lo, lon_hi + 1):
            ew = "E" if ln >= 0 else "W"
            tiles.append(f"Copernicus_DSM_COG_10_{ns}{abs(lt):02d}_00_{ew}{abs(ln):03d}_00_DEM")
    return sorted(set(tiles))


def _tnm_discover_3dep_urls(lon0: float, lat0: float, lon1: float, lat1: float, arcsec: str = "1/3") -> List[str]:
    import requests

    dataset = (
        "National Elevation Dataset (NED) 1/3 arc-second"
        if arcsec == "1/3"
        else "National Elevation Dataset (NED) 1 arc-second"
    )
    try:
        r = requests.get(
            "https://tnmaccess.nationalmap.gov/api/v1/products",
            params={
                "datasets": dataset,
                "bbox": f"{lon0:.4f},{lat0:.4f},{lon1:.4f},{lat1:.4f}",
                "prodFormats": "GeoTIFF",
                "max": 25,
            },
            headers={"User-Agent": USER_AGENT},
            timeout=15,
        )
        if r.status_code != 200:
            return []
        items = r.json().get("items") or []
        urls = [it.get("downloadURL") for it in items if it.get("downloadURL", "").lower().endswith(".tif")]
        return [u for u in urls if u]
    except Exception:
        return []


def _read_cog_window_cached(
    url: str,
    cache_path: Path,
    bbox: Tuple[float, float, float, float],
    target_m_per_px: float = 30.0,
) -> Optional[Path]:
    """Read a quantized COG overview window via HTTP byte-range requests and save locally as GeoTIFF."""
    if cache_path.is_file() and cache_path.stat().st_size > 1024:
        return cache_path
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import Affine
    from rasterio.windows import from_bounds

    lon0, lat0, lon1, lat1 = bbox
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        with rasterio.open(url) as src:
            bb = (
                max(lon0, src.bounds.left),
                max(lat0, src.bounds.bottom),
                min(lon1, src.bounds.right),
                min(lat1, src.bounds.top),
            )
            if bb[0] >= bb[2] or bb[1] >= bb[3]:
                return None
            win = from_bounds(*bb, src.transform).round_offsets().round_lengths()
            win = win.intersection(rasterio.windows.Window(0, 0, src.width, src.height))
            if win.width <= 0 or win.height <= 0:
                return None

            # Use COG overviews matching ~2x target mesh resolution (fast HTTP byte-range reads!)
            lat_mid = 0.5 * (bb[1] + bb[3])
            m_per_deg = 111320.0 * max(0.2, math.cos(math.radians(lat_mid)))
            src_m_per_px = abs(float(src.transform.a)) * m_per_deg
            desired_m = max(src_m_per_px, float(target_m_per_px) * 0.45)
            downsample = max(1.0, desired_m / max(1e-3, src_m_per_px))
            out_w = max(32, min(int(win.width), 2400, int(round(win.width / downsample))))
            out_h = max(32, min(int(win.height), 2400, int(round(win.height / downsample))))

            arr = src.read(1, window=win, out_shape=(out_h, out_w), resampling=Resampling.bilinear).astype(np.float32)
            tr_win = src.window_transform(win)
            tr = tr_win * Affine.scale(float(win.width) / float(out_w), float(win.height) / float(out_h))
            nodata = float(src.nodata) if src.nodata is not None else -999999.0
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = cache_path.with_suffix(".tmp.tif")
            with rasterio.open(
                str(tmp_path),
                "w",
                driver="GTiff",
                height=arr.shape[0],
                width=arr.shape[1],
                count=1,
                dtype="float32",
                crs=src.crs,
                transform=tr,
                nodata=nodata,
                compress="deflate",
            ) as dst:
                dst.write(arr, 1)
            tmp_path.replace(cache_path)
            return cache_path


def _reproject_tif_into(tif_path: Path, z_out: np.ndarray, dst_transform, dst_crs) -> None:
    import rasterio
    from rasterio.warp import Resampling, reproject

    with rasterio.open(str(tif_path)) as src:
        arr = src.read(1).astype(np.float32)
        reproject(
            arr,
            z_out,
            src_transform=src.transform,
            src_crs=src.crs,
            src_nodata=src.nodata,
            dst_transform=dst_transform,
            dst_crs=dst_crs,
            dst_nodata=-9999.0,
            resampling=Resampling.bilinear,
            init_dest_nodata=False,
        )


def _fetch_terrarium_into(
    lon0: float,
    lat0: float,
    lon1: float,
    lat1: float,
    z_out: np.ndarray,
    dst_transform,
    dst_crs,
    dem_cache: Path,
    target_m_per_px: float = 40.0,
) -> bool:
    import requests
    from rasterio.transform import from_bounds
    from rasterio.warp import Resampling, reproject

    lat_c = max(-85.0, min(85.0, 0.5 * (lat0 + lat1)))
    m_per_px_z0 = 156543.03 * math.cos(math.radians(lat_c))
    zoom = int(round(math.log2(max(1.0, m_per_px_z0 / max(15.0, target_m_per_px)))))
    zoom = max(6, min(13, zoom))

    def _deg2tile(lon_d: float, lat_d: float, z: int) -> Tuple[int, int]:
        lat_r = math.radians(max(-85.0511, min(85.0511, lat_d)))
        n = 2 ** z
        xt = int((lon_d + 180.0) / 360.0 * n)
        yt = int((1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n)
        return max(0, min(n - 1, xt)), max(0, min(n - 1, yt))

    def _tile2deg(xt: int, yt: int, z: int) -> Tuple[float, float]:
        n = 2 ** z
        lon_d = xt / n * 360.0 - 180.0
        lat_r = math.atan(math.sinh(math.pi * (1.0 - 2.0 * yt / n)))
        return lon_d, math.degrees(lat_r)

    x0, y1_t = _deg2tile(lon0, lat0, zoom)
    x1, y0_t = _deg2tile(lon1, lat1, zoom)
    if (x1 - x0 + 1) * (y1_t - y0_t + 1) > 64:
        zoom = max(5, zoom - 2)
        x0, y1_t = _deg2tile(lon0, lat0, zoom)
        x1, y0_t = _deg2tile(lon1, lat1, zoom)

    t_dir = dem_cache / "terrarium"
    t_dir.mkdir(parents=True, exist_ok=True)
    nx = x1 - x0 + 1
    ny = y1_t - y0_t + 1
    mosaic = np.full((ny * 256, nx * 256), -9999.0, dtype=np.float32)
    got_any = False

    for ty in range(y0_t, y1_t + 1):
        for tx in range(x0, x1 + 1):
            cp = t_dir / f"{zoom}_{tx}_{ty}.png"
            if not cp.is_file() or cp.stat().st_size < 100:
                url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{tx}/{ty}.png"
                try:
                    resp = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=15)
                    if resp.status_code == 200 and len(resp.content) > 100:
                        cp.write_bytes(resp.content)
                except Exception:
                    continue
            if cp.is_file():
                try:
                    arr = np.asarray(Image.open(cp).convert("RGB"), dtype=np.float32)
                    elev = (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0
                    oy = (ty - y0_t) * 256
                    ox = (tx - x0) * 256
                    mosaic[oy : oy + 256, ox : ox + 256] = elev
                    got_any = True
                except Exception:
                    pass

    if not got_any:
        return False

    from pyproj import Transformer

    w_lon, n_lat = _tile2deg(x0, y0_t, zoom)
    e_lon, s_lat = _tile2deg(x1 + 1, y1_t + 1, zoom)
    tf = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
    mx0, my1 = tf.transform(w_lon, n_lat)
    mx1, my0 = tf.transform(e_lon, s_lat)
    src_tr = from_bounds(mx0, my0, mx1, my1, mosaic.shape[1], mosaic.shape[0])
    reproject(
        mosaic,
        z_out,
        src_transform=src_tr,
        src_crs="EPSG:3857",
        src_nodata=-9999.0,
        dst_transform=dst_transform,
        dst_crs=dst_crs,
        dst_nodata=-9999.0,
        resampling=Resampling.bilinear,
        init_dest_nodata=False,
    )
    return True


def fetch_dem_to_grid(
    lon0: float,
    lat0: float,
    lon1: float,
    lat1: float,
    dst_shape: Tuple[int, int],
    dst_transform,
    dst_crs,
    dem_source: str = "auto",
    cache_dir: Optional[Path] = None,
    target_m_per_px: float = 30.0,
) -> Tuple[np.ndarray, np.ndarray, List[str]]:
    """
    Fetch & cache elevation DEM covering (lon0, lat0, lon1, lat1) and reproject onto dst grid.
    Priority:
      - US bounds (`auto`/`usgs_3dep`): 3DEP 1/3-arcsec (~10m) -> 3DEP 1-arcsec -> Copernicus GLO-30 -> Terrarium
      - Worldwide (`auto`/`copernicus`): Copernicus GLO-30 (~30m) -> Terrarium
    Returns `(z_out_m, valid_mask_u8, sources_used)`.
    """
    dem_cache = _default_dem_cache(cache_dir)
    qlon0, qlat0, qlon1, qlat1 = _quantize_bounds(lon0 - 0.01, lat0 - 0.01, lon1 + 0.01, lat1 + 0.01, step=0.05)
    res_bucket = 10 if target_m_per_px <= 25.0 else (30 if target_m_per_px <= 65.0 else 60)
    qtag = f"w{qlon0:.2f}_s{qlat0:.2f}_e{qlon1:.2f}_n{qlat1:.2f}_r{res_bucket}m".replace("-", "m").replace(".", "p")
    qbbox = (qlon0, qlat0, qlon1, qlat1)

    if dem_source == "usgs_3dep":
        chain = ["3dep_13", "3dep_1", "copernicus", "terrarium"]
    elif dem_source == "copernicus":
        chain = ["copernicus", "terrarium"]
    elif dem_source == "terrarium":
        chain = ["terrarium"]
    else:
        chain = (
            ["3dep_13", "3dep_1", "copernicus", "terrarium"]
            if _is_us_bounds(lon0, lat0, lon1, lat1)
            else ["copernicus", "terrarium"]
        )

    z_out = np.full(dst_shape, -9999.0, dtype=np.float32)
    sources_used: List[str] = []

    def _valid_frac() -> float:
        return float((np.isfinite(z_out) & (z_out > -500.0) & (z_out < 9500.0)).mean())

    for src_kind in chain:
        if _valid_frac() >= 0.992:
            break

        if src_kind == "3dep_13":
            tiles = _3dep_tile_names(lon0, lat0, lon1, lat1)
            _log(f"DEM [USGS 3DEP 1/3-arcsec ~10m] checking tiles {tiles}...")
            loaded = 0
            for tile in tiles:
                cp = dem_cache / f"3dep13_{tile}_{qtag}.tif"
                url = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
                try:
                    got = _read_cog_window_cached(url, cp, qbbox, target_m_per_px)
                    if got is not None:
                        _reproject_into_unset(got, z_out, dst_transform, dst_crs)
                        loaded += 1
                except Exception as exc:
                    _log(f"  3DEP 1/3 tile {tile} direct failed ({exc}); trying TNM discovery...")
            if loaded == 0:
                for idx_u, turl in enumerate(_tnm_discover_3dep_urls(lon0, lat0, lon1, lat1, "1/3")):
                    cp = dem_cache / f"3dep13_tnm_{idx_u}_{qtag}.tif"
                    try:
                        got = _read_cog_window_cached(turl, cp, qbbox, target_m_per_px)
                        if got is not None:
                            _reproject_into_unset(got, z_out, dst_transform, dst_crs)
                            loaded += 1
                    except Exception:
                        pass
            if loaded > 0:
                sources_used.append("USGS_3DEP_10m")

        elif src_kind == "3dep_1":
            tiles = _3dep_tile_names(lon0, lat0, lon1, lat1)
            _log(f"DEM [USGS 3DEP 1-arcsec ~30m] fallback tiles {tiles}...")
            loaded = 0
            for tile in tiles:
                cp = dem_cache / f"3dep1_{tile}_{qtag}.tif"
                url = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/{tile}/USGS_1_{tile}.tif"
                try:
                    got = _read_cog_window_cached(url, cp, qbbox, target_m_per_px)
                    if got is not None:
                        _reproject_into_unset(got, z_out, dst_transform, dst_crs)
                        loaded += 1
                except Exception:
                    pass
            if loaded > 0:
                sources_used.append("USGS_3DEP_30m")

        elif src_kind == "copernicus":
            tiles = _copernicus_tile_names(lon0, lat0, lon1, lat1)
            _log(f"DEM [Copernicus GLO-30 ~30m] checking tiles {tiles}...")
            loaded = 0
            for tile in tiles:
                cp = dem_cache / f"cop30_{tile}_{qtag}.tif"
                url = f"https://copernicus-dem-30m.s3.amazonaws.com/{tile}/{tile}.tif"
                try:
                    got = _read_cog_window_cached(url, cp, qbbox, target_m_per_px)
                    if got is not None:
                        _reproject_into_unset(got, z_out, dst_transform, dst_crs)
                        loaded += 1
                except Exception as exc:
                    _log(f"  Copernicus tile {tile} skipped ({exc})")
            if loaded > 0:
                sources_used.append("Copernicus_GLO30")

        elif src_kind == "terrarium":
            _log("DEM [AWS Terrarium] fallback fill...")
            tmp_z = np.full(dst_shape, -9999.0, dtype=np.float32)
            if _fetch_terrarium_into(lon0, lat0, lon1, lat1, tmp_z, dst_transform, dst_crs, dem_cache, target_m_per_px):
                unset = ~(np.isfinite(z_out) & (z_out > -500.0) & (z_out < 9500.0))
                t_ok = np.isfinite(tmp_z) & (tmp_z > -500.0) & (tmp_z < 9500.0)
                fill = unset & t_ok
                if fill.any():
                    z_out = np.where(fill, tmp_z, z_out)
                    sources_used.append("AWS_Terrarium")

    valid_mask = (np.isfinite(z_out) & (z_out > -500.0) & (z_out < 9500.0)).astype(np.uint8)
    # Nearest-neighbor fill for small leftover edge voids (<10%) if valid data exists
    if valid_mask.any() and not valid_mask.all():
        nn_idx = distance_transform_edt(valid_mask == 0, return_distances=False, return_indices=True)
        z_out = z_out[nn_idx[0], nn_idx[1]].astype(np.float32)
    return z_out.astype(np.float32), valid_mask, sources_used


def _reproject_into_unset(tif_path: Path, z_out: np.ndarray, dst_transform, dst_crs) -> None:
    """Reproject a local GeoTIFF only into currently unset pixels of z_out (preserving higher-res priority)."""
    tmp_z = np.full(z_out.shape, -9999.0, dtype=np.float32)
    _reproject_tif_into(tif_path, tmp_z, dst_transform, dst_crs)
    unset = ~(np.isfinite(z_out) & (z_out > -500.0) & (z_out < 9500.0))
    ok_new = np.isfinite(tmp_z) & (tmp_z > -500.0) & (tmp_z < 9500.0)
    mask = unset & ok_new
    if mask.any():
        z_out[mask] = tmp_z[mask]


# ---------------------------------------------------------------------------
# Terrain Attributes & Masking
# ---------------------------------------------------------------------------


def _compute_relief_arrays(
    z_m: np.ndarray,
    valid_mask: np.ndarray,
    neatline_uv: Tuple[float, float, float, float],
    W_km: float,
    H_km: float,
    coastal_plinth_m: float = 0.0,
) -> Dict[str, np.ndarray | float]:
    MH, MW = z_m.shape
    z_valid = z_m[valid_mask > 0] if valid_mask.any() else z_m.ravel()
    z_min_m = float(np.min(z_valid)) if z_valid.size else 0.0
    z_max_raw_m = float(np.max(z_valid)) if z_valid.size else 100.0

    # Coastal water check (>= 3% pixels <= 0.5m and land above 5m exists)
    near_sea = float((z_valid <= 0.5).mean()) if z_valid.size else 0.0
    is_coastal = (near_sea >= 0.03) and (z_max_raw_m >= 5.0) and (z_min_m <= 1.0)
    z_floor_m = 0.0 if is_coastal else float(np.percentile(z_valid, 0.5)) if z_valid.size else 0.0

    water_mask = ((z_m <= 0.25).astype(np.float32) if is_coastal else np.zeros((MH, MW), dtype=np.float32))
    if is_coastal:
        water_mask = np.clip(gaussian_filter(water_mask, sigma=0.9), 0.0, 1.0).astype(np.float32)

    z_rel_m = np.where(water_mask > 0.5, 0.0, np.maximum(0.0, z_m - z_floor_m)).astype(np.float32)
    z_max_rel_m = max(1.0, float(z_rel_m.max()))
    dem_unmasked_rel_km = (z_rel_m / 1000.0).astype(np.float32)
    dem_unmasked_norm = np.clip(z_rel_m / z_max_rel_m, 0.0, 1.0).astype(np.float32)

    u0, v0, u1, v1 = neatline_uv
    has_neatline = (u0 > 0.005) or (v0 > 0.005) or (u1 < 0.995) or (v1 < 0.995)
    if has_neatline:
        nx0 = max(0, int(round(u0 * MW)))
        ny0 = max(0, int(round(v0 * MH)))
        nx1 = min(MW, int(round(u1 * MW)))
        ny1 = min(MH, int(round(v1 * MH)))
        nmask = np.zeros((MH, MW), dtype=np.float32)
        nmask[ny0:ny1, nx0:nx1] = 1.0
        edge_aa = np.clip(gaussian_filter(nmask, sigma=1.1), 0.0, 1.0).astype(np.float32)
    else:
        edge_aa = np.ones((MH, MW), dtype=np.float32)

    dem_rel_km = (dem_unmasked_rel_km * edge_aa).astype(np.float32)
    dem_norm = (dem_unmasked_norm * edge_aa).astype(np.float32)
    if is_coastal:
        land_soft = np.clip(1.0 - water_mask, 0.0, 1.0)
        plinth_mask = (land_soft * edge_aa).astype(np.float32)
    else:
        plinth_mask = edge_aa.astype(np.float32)

    # Physical slope & curvature for Custom Map Shader
    dx_m = max(1.0, (W_km * 1000.0) / max(1, MW - 1))
    dy_m = max(1.0, (H_km * 1000.0) / max(1, MH - 1))
    gy, gx = np.gradient(z_m.astype(np.float32), dy_m, dx_m)
    slope_deg = np.degrees(np.arctan(np.hypot(gx, gy)))
    slope_norm = np.clip(slope_deg / 50.0, 0.0, 1.0).astype(np.float32)
    smooth_z = gaussian_filter(z_m.astype(np.float32), sigma=2.0)
    lap = z_m.astype(np.float32) - smooth_z
    l_std = max(1.0, float(np.std(lap)))
    curvature_norm = np.clip(0.5 + lap / (4.0 * l_std), 0.0, 1.0).astype(np.float32)

    return {
        "dem_raw_m": z_m.astype(np.float32),
        "dem_unmasked_rel_km": dem_unmasked_rel_km,
        "dem_unmasked_norm": dem_unmasked_norm,
        "dem_rel_km": dem_rel_km,
        "dem_norm": dem_norm,
        "plinth_mask": plinth_mask,
        "water_mask": water_mask,
        "slope_norm": slope_norm,
        "curvature_norm": curvature_norm,
        "z_max_km": z_max_rel_m / 1000.0,
        "z_min_m": z_min_m,
        "z_max_m": z_max_raw_m,
        "z_floor_m": z_floor_m,
        "is_coastal": bool(is_coastal),
    }


def _export_albedo_jpg(rgb: np.ndarray, out_path: Path, flat_field: float = 0.0) -> None:
    arr = rgb.astype(np.float32)
    H, W = arr.shape[:2]
    if flat_field > 0.01:
        sw, sh = max(16, W // 16), max(16, H // 16)
        small = np.asarray(Image.fromarray(arr.astype(np.uint8)).resize((sw, sh), Image.Resampling.BOX), dtype=np.float32)
        bg = gaussian_filter(small, sigma=(max(2.0, min(sw, sh) * 0.05), max(2.0, min(sw, sh) * 0.05), 0.0))
        bg_full = np.asarray(Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8)).resize((W, H), Image.Resampling.BILINEAR), dtype=np.float32)
        paper_rgb = np.percentile(small.reshape(-1, 3), 90, axis=0)
        target_bg = np.maximum(paper_rgb, 185.0)[None, None, :]
        gain = np.clip(target_bg / np.maximum(bg_full, 125.0), 0.88, 1.14)
        arr = np.clip(arr * (1.0 - flat_field + flat_field * gain), 0.0, 255.0)
    Image.fromarray(arr.astype(np.uint8)).save(str(out_path), quality=94, subsampling=0)


def _save_bundle(out_dir: Path, arrays: Dict[str, Any], metadata: Dict[str, Any]) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for k, v in arrays.items():
        if isinstance(v, np.ndarray):
            np.save(out_dir / f"{k}.npy", v.astype(np.float32))
    (out_dir / "metadata.json").write_text(json.dumps(metadata, indent=2))


# ---------------------------------------------------------------------------
# Subcommand 1: check
# ---------------------------------------------------------------------------


def cmd_check(_args) -> Dict[str, Any]:
    versions = {}
    missing = []
    for mod_name, pkg_name in (
        ("numpy", "numpy"),
        ("scipy", "scipy"),
        ("PIL", "pillow"),
        ("rasterio", "rasterio"),
        ("pyproj", "pyproj"),
        ("pymupdf", "pymupdf"),
        ("requests", "requests"),
    ):
        try:
            m = __import__(mod_name)
            versions[pkg_name] = getattr(m, "__version__", "installed")
        except Exception as exc:
            missing.append(f"{pkg_name}: {exc}")
    return {"ok": len(missing) == 0, "versions": versions, "missing": missing, "python": sys.executable}


# ---------------------------------------------------------------------------
# Subcommand 2: geocode (Nominatim)
# ---------------------------------------------------------------------------


def cmd_geocode(args) -> Dict[str, Any]:
    import requests

    q = (args.query or "").strip()
    if not q:
        raise ValueError("Search query is empty.")
    resp = requests.get(
        "https://nominatim.openstreetmap.org/search",
        params={"q": q, "format": "jsonv2", "limit": 5},
        headers={"User-Agent": USER_AGENT},
        timeout=15,
    )
    resp.raise_for_status()
    hits = resp.json() or []
    results = []
    for h in hits:
        bb = h.get("boundingbox") or []
        if len(bb) == 4:
            s, n, w, e = [float(x) for x in bb]
            # Expand tiny point bboxes to at least ~15 km span
            if (n - s) < 0.08:
                c = 0.5 * (s + n)
                s, n = c - 0.08, c + 0.08
            if (e - w) < 0.08:
                c = 0.5 * (w + e)
                w, e = c - 0.08, c + 0.08
            results.append({
                "display_name": h.get("display_name", q),
                "south": round(s, 5),
                "north": round(n, 5),
                "west": round(w, 5),
                "east": round(e, 5),
                "lat": float(h.get("lat", 0.5 * (s + n))),
                "lon": float(h.get("lon", 0.5 * (w + e))),
                "is_us": _is_us_bounds(w, s, e, n),
            })
    return {"ok": True, "query": q, "results": results}


# ---------------------------------------------------------------------------
# Subcommand 3: georef_build (Workflow A)
# ---------------------------------------------------------------------------


def cmd_georef_build(args) -> Dict[str, Any]:
    from pyproj import CRS, Transformer
    from rasterio.transform import Affine

    src_path = Path(args.input).expanduser().resolve()
    if not src_path.is_file():
        raise FileNotFoundError(f"Input file not found: {src_path}")

    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(args.cache_dir).expanduser().resolve() if args.cache_dir else DEFAULT_CACHE_DIR

    suf = src_path.suffix.lower()
    src_crs = None
    T_albedo = None
    neatline_uv = None
    crs_summary = ""

    if suf == ".pdf":
        gpdf = _parse_geopdf_metadata(src_path, page_index=0)
        if gpdf is None:
            return {
                "ok": False,
                "error_code": "NOT_GEOREFERENCED",
                "error": f"{src_path.name} has no GeoPDF metadata (/LGIDict or /VP). Use 'Un-Georef Scan -> Pin & Align' instead.",
            }
        rgb, w_pt, h_pt = _render_pdf_to_rgb(src_path, max_long_px=args.albedo_long)
        ah, aw = rgb.shape[:2]
        src_crs = gpdf["crs"]
        crs_summary = f"{gpdf['format']} ({src_crs.name or src_crs.to_string()[:48]})"
        # page_to_crs_affine maps page.rect pts -> CRS. Scale pixel -> page.rect pt:
        sx_pt = w_pt / float(aw)
        sy_pt = h_pt / float(ah)
        T_albedo = gpdf["page_to_crs_affine"] * Affine.scale(sx_pt, sy_pt)

        npts = gpdf.get("neatline_page_pts") or []
        if len(npts) >= 3:
            us = [max(0.0, min(1.0, p[0] / w_pt)) for p in npts]
            vs = [max(0.0, min(1.0, p[1] / h_pt)) for p in npts]
            neatline_uv = (round(min(us), 5), round(min(vs), 5), round(max(us), 5), round(max(vs), 5))
    else:
        import rasterio

        with rasterio.open(str(src_path)) as ds:
            if ds.crs is None:
                return {
                    "ok": False,
                    "error_code": "NOT_GEOREFERENCED",
                    "error": f"{src_path.name} has no GeoTIFF CRS. Use 'Un-Georef Scan -> Pin & Align' instead.",
                }
            src_crs = CRS.from_user_input(ds.crs)
            T_raw = ds.transform
            raw_w, raw_h = ds.width, ds.height
            crs_summary = f"GeoTIFF ({src_crs.name or src_crs.to_string()[:48]})"
        rgb, raw_w, raw_h = _read_raster_rgb(src_path, max_long_px=args.albedo_long)
        ah, aw = rgb.shape[:2]
        T_albedo = T_raw * Affine.scale(float(raw_w) / float(aw), float(raw_h) / float(ah))

    if neatline_uv is None:
        u0, v0, u1, v1, det_ok = _detect_neatline_uv_pure(rgb)
        neatline_uv = (u0, v0, u1, v1)
    else:
        det_ok = True

    # Mesh resolution matching exact un-warped scan aspect ratio
    mesh_s = float(args.mesh_long) / float(max(aw, ah))
    MW = max(64, int(round(aw * mesh_s)))
    MH = max(64, int(round(ah * mesh_s)))
    T_mesh = T_albedo * Affine.scale(float(aw) / float(MW), float(ah) / float(MH))

    # Compute WGS84 bounds by sampling perimeter of mesh grid
    xs_s = np.linspace(0.0, float(MW), 16)
    ys_s = np.linspace(0.0, float(MH), 16)
    gxx, gyy = np.meshgrid(xs_s, ys_s)
    cx_crs, cy_crs = T_mesh * (gxx.ravel(), gyy.ravel())
    tf_wgs = Transformer.from_crs(src_crs, "EPSG:4326", always_xy=True)
    lons, lats = tf_wgs.transform(cx_crs, cy_crs)
    lon0, lon1 = float(np.nanmin(lons)), float(np.nanmax(lons))
    lat0, lat1 = float(np.nanmin(lats)), float(np.nanmax(lats))

    # Compute true physical sheet dimensions (km) preserving exact un-warped pixel aspect ratio
    tf_utm = Transformer.from_crs("EPSG:4326", _choose_utm_epsg(0.5 * (lon0 + lon1), 0.5 * (lat0 + lat1)), always_xy=True)
    ux, uy = tf_utm.transform(lons, lats)
    ux_2d = np.array(ux).reshape(16, 16)
    uy_2d = np.array(uy).reshape(16, 16)
    span_x_km = float(np.hypot(ux_2d[:, -1] - ux_2d[:, 0], uy_2d[:, -1] - uy_2d[:, 0]).mean()) / 1000.0
    span_y_km = float(np.hypot(ux_2d[-1, :] - ux_2d[0, :], uy_2d[-1, :] - uy_2d[0, :]).mean()) / 1000.0
    gs_km = max(1e-5, 0.5 * (span_x_km / float(MW) + span_y_km / float(MH)))
    W_km = max(0.5, float(MW) * gs_km)
    H_km = max(0.5, float(MH) * gs_km)
    target_m_per_px = max(10.0, gs_km * 1000.0)

    _log(f"Georef grid {MW}x{MH} | Sheet {W_km:.2f}x{H_km:.2f} km | Bounds [{lon0:.4f}, {lat0:.4f}, {lon1:.4f}, {lat1:.4f}]")
    z_m, valid_mask, sources_used = fetch_dem_to_grid(
        lon0, lat0, lon1, lat1,
        dst_shape=(MH, MW),
        dst_transform=T_mesh,
        dst_crs=src_crs,
        dem_source=args.dem_source,
        cache_dir=cache_dir,
        target_m_per_px=target_m_per_px,
    )
    dem_cov = float(valid_mask.mean())
    if dem_cov < 0.25:
        raise RuntimeError(f"DEM coverage too low ({dem_cov * 100:.1f}%) for bounds [{lon0:.3f}, {lat0:.3f}, {lon1:.3f}, {lat1:.3f}]")

    albedo_path = out_dir / "albedo.jpg"
    _export_albedo_jpg(rgb, albedo_path, flat_field=float(args.flat_field))

    arrays = _compute_relief_arrays(z_m, valid_mask, neatline_uv, W_km, H_km)
    scale_norm = W_km / 92.0
    meta = {
        "ok": True,
        "workflow": "georef",
        "edition_id": re.sub(r"[^a-zA-Z0-9_-]+", "_", src_path.stem).strip("_")[:48] or "vintage_georef",
        "title": src_path.stem.replace("_", " "),
        "source_file": str(src_path),
        "albedo_path": str(albedo_path),
        "raw_wh": [int(aw), int(ah)],
        "mesh_wh": [int(MW), int(MH)],
        "width_km": round(W_km, 4),
        "height_km": round(H_km, 4),
        "scale_norm": round(scale_norm, 6),
        "z_max_km": round(float(arrays["z_max_km"]), 5),
        "z_min_m": round(float(arrays["z_min_m"]), 2),
        "z_max_m": round(float(arrays["z_max_m"]), 2),
        "z_floor_m": round(float(arrays["z_floor_m"]), 2),
        "is_coastal": bool(arrays["is_coastal"]),
        "neatline_uv": list(neatline_uv),
        "neatline_detected": bool(det_ok),
        "bounds_wgs84": [round(lon0, 5), round(lat0, 5), round(lon1, 5), round(lat1, 5)],
        "crs_summary": crs_summary,
        "dem_sources": sources_used,
        "dem_coverage": round(dem_cov, 4),
    }
    _save_bundle(out_dir, arrays, meta)
    return meta


# ---------------------------------------------------------------------------
# Subcommand 4: prepare_scan (Workflow B Step 1)
# ---------------------------------------------------------------------------


def cmd_prepare_scan(args) -> Dict[str, Any]:
    src_path = Path(args.input).expanduser().resolve()
    if not src_path.is_file():
        raise FileNotFoundError(f"Scan file not found: {src_path}")
    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    if src_path.suffix.lower() == ".pdf":
        rgb, _, _ = _render_pdf_to_rgb(src_path, max_long_px=args.albedo_long)
    else:
        rgb, _, _ = _read_raster_rgb(src_path, max_long_px=args.albedo_long)

    ah, aw = rgb.shape[:2]
    mesh_s = float(args.mesh_long) / float(max(aw, ah))
    MW = max(64, int(round(aw * mesh_s)))
    MH = max(64, int(round(ah * mesh_s)))
    u0, v0, u1, v1, det_ok = _detect_neatline_uv_pure(rgb)

    albedo_path = out_dir / "albedo.jpg"
    _export_albedo_jpg(rgb, albedo_path, flat_field=float(args.flat_field))

    W_km = 100.0 if aw >= ah else 100.0 * (float(aw) / float(ah))
    H_km = W_km * (float(ah) / float(aw))
    zeros = np.zeros((MH, MW), dtype=np.float32)
    ones = np.ones((MH, MW), dtype=np.float32)

    meta = {
        "ok": True,
        "workflow": "ungeoref_scan",
        "edition_id": re.sub(r"[^a-zA-Z0-9_-]+", "_", src_path.stem).strip("_")[:48] or "vintage_scan",
        "title": src_path.stem.replace("_", " "),
        "source_file": str(src_path),
        "albedo_path": str(albedo_path),
        "raw_wh": [int(aw), int(ah)],
        "mesh_wh": [int(MW), int(MH)],
        "width_km": round(W_km, 4),
        "height_km": round(H_km, 4),
        "scale_norm": round(W_km / 92.0, 6),
        "z_max_km": 1.0,
        "neatline_uv": [u0, v0, u1, v1],
        "neatline_detected": bool(det_ok),
    }
    _save_bundle(
        out_dir,
        {
            "dem_raw_m": zeros,
            "dem_unmasked_rel_km": zeros,
            "dem_unmasked_norm": zeros,
            "dem_rel_km": zeros,
            "dem_norm": zeros,
            "plinth_mask": ones,
        },
        meta,
    )
    return meta


# ---------------------------------------------------------------------------
# Subcommand 5: fetch_guide (Workflow B Step 2)
# ---------------------------------------------------------------------------


def _render_hillshade_guide(z_m: np.ndarray, valid_mask: np.ndarray, dx_m: float, dy_m: float) -> np.ndarray:
    """Render high-contrast NW 312° hillshade + subtle hypsometric tint for easy landmark pinning."""
    gy, gx = np.gradient(z_m.astype(np.float32), dy_m, dx_m)
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)  # standard GIS aspect
    az = math.radians(312.0)
    el = math.radians(32.0)
    hs = np.sin(el) * np.cos(slope) + np.cos(el) * np.sin(slope) * np.cos(az - aspect)
    hs = np.clip(0.5 + 0.65 * (hs - 0.5), 0.08, 1.0)

    z_ok = z_m[valid_mask > 0] if valid_mask.any() else z_m.ravel()
    z_lo = float(np.percentile(z_ok, 1)) if z_ok.size else 0.0
    z_hi = max(z_lo + 10.0, float(np.percentile(z_ok, 99.5)) if z_ok.size else 100.0)
    t = np.clip((z_m - z_lo) / (z_hi - z_lo), 0.0, 1.0)

    # Subtle cyan-slate lowlands -> warm tan ridges -> pale cream summits
    r = (0.28 + 0.62 * t) * hs
    g = (0.45 + 0.42 * np.sin(t * math.pi * 0.75)) * hs
    b = (0.55 - 0.12 * t) * hs

    # Sea-level shoreline highlight if coastal
    if float((z_m <= 0.5).mean()) > 0.03 and z_hi > 15.0:
        sea = (z_m <= 0.25)
        r = np.where(sea, 0.16, r)
        g = np.where(sea, 0.36, g)
        b = np.where(sea, 0.48, b)

    rgb = np.stack([r, g, b], axis=-1)
    return np.clip(rgb * 255.0, 0.0, 255.0).astype(np.uint8)


def cmd_fetch_guide(args) -> Dict[str, Any]:
    from pyproj import CRS, Transformer
    from rasterio.transform import from_bounds

    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(args.cache_dir).expanduser().resolve() if args.cache_dir else DEFAULT_CACHE_DIR

    lon0, lat0, lon1, lat1 = float(args.west), float(args.south), float(args.east), float(args.north)
    if lon1 <= lon0 or lat1 <= lat0:
        raise ValueError("Invalid bounds: East must be > West and North must be > South.")

    utm_epsg = _choose_utm_epsg(0.5 * (lon0 + lon1), 0.5 * (lat0 + lat1))
    dst_crs = CRS.from_user_input(utm_epsg)
    tf = Transformer.from_crs("EPSG:4326", dst_crs, always_xy=True)
    xs, ys = tf.transform([lon0, lon1, lon0, lon1], [lat0, lat0, lat1, lat1])
    ux0, ux1 = float(min(xs)), float(max(xs))
    uy0, uy1 = float(min(ys)), float(max(ys))
    span_x = max(500.0, ux1 - ux0)
    span_y = max(500.0, uy1 - uy0)

    guide_long = int(args.guide_long or 1200)
    if span_x >= span_y:
        GW = guide_long
        GH = max(64, int(round(guide_long * (span_y / span_x))))
    else:
        GH = guide_long
        GW = max(64, int(round(guide_long * (span_x / span_y))))

    dst_tr = from_bounds(ux0, uy0, ux1, uy1, GW, GH)
    target_m = max(10.0, 0.5 * (span_x / GW + span_y / GH))
    z_m, valid_mask, sources_used = fetch_dem_to_grid(
        lon0, lat0, lon1, lat1,
        dst_shape=(GH, GW),
        dst_transform=dst_tr,
        dst_crs=dst_crs,
        dem_source=args.dem_source,
        cache_dir=cache_dir,
        target_m_per_px=target_m,
    )

    hs_rgb = _render_hillshade_guide(z_m, valid_mask, span_x / GW, span_y / GH)
    guide_img_path = out_dir / "dem_guide.png"
    Image.fromarray(hs_rgb).save(str(guide_img_path))

    np.savez_compressed(
        out_dir / "guide_dem.npz",
        z_m=z_m.astype(np.float32),
        valid_mask=valid_mask.astype(np.uint8),
        utm_epsg=np.array([utm_epsg]),
        bounds_utm=np.array([ux0, uy0, ux1, uy1], dtype=np.float64),
        bounds_wgs84=np.array([lon0, lat0, lon1, lat1], dtype=np.float64),
    )
    return {
        "ok": True,
        "guide_image_path": str(guide_img_path),
        "guide_wh": [GW, GH],
        "width_km": round(span_x / 1000.0, 4),
        "height_km": round(span_y / 1000.0, 4),
        "bounds_wgs84": [lon0, lat0, lon1, lat1],
        "utm_epsg": utm_epsg,
        "dem_sources": sources_used,
        "dem_coverage": round(float(valid_mask.mean()), 4),
    }


# ---------------------------------------------------------------------------
# Subcommand 6: warp_to_pins (Workflow B Step 3 — Projective / Diffeomorphic TPS)
# ---------------------------------------------------------------------------


def _fit_projective_homography(src_xy: np.ndarray, dst_xy: np.ndarray) -> np.ndarray:
    """Solve 3x3 homography H mapping src (x, y, 1) -> dst (x', y', 1) via normalized DLT."""
    A = []
    for (x, y), (u, v) in zip(src_xy, dst_xy):
        A.append([-x, -y, -1.0, 0.0, 0.0, 0.0, u * x, u * y, u])
        A.append([0.0, 0.0, 0.0, -x, -y, -1.0, v * x, v * y, v])
    A_mat = np.asarray(A, dtype=np.float64)
    _, _, vt = np.linalg.svd(A_mat)
    H = vt[-1].reshape(3, 3)
    if abs(H[2, 2]) > 1e-12:
        H = H / H[2, 2]
    return H


def _apply_homography(H: np.ndarray, pts_xy: np.ndarray) -> np.ndarray:
    hom = np.column_stack([pts_xy[:, 0], pts_xy[:, 1], np.ones(len(pts_xy), dtype=np.float64)])
    out = hom @ H.T
    w = np.where(np.abs(out[:, 2]) < 1e-9, 1e-9, out[:, 2])
    return np.column_stack([out[:, 0] / w, out[:, 1] / w])


def _audit_map_jacobian(map_gx: np.ndarray, map_gy: np.ndarray, roi_mask: Optional[np.ndarray] = None) -> Dict[str, Any]:
    """Compute Jacobian determinant of mapping scan_px -> guide_px normalized by global scale."""
    dgx_dy, dgx_dx = np.gradient(map_gx.astype(np.float64))
    dgy_dy, dgy_dx = np.gradient(map_gy.astype(np.float64))
    det_j = dgx_dx * dgy_dy - dgx_dy * dgy_dx
    # Check global orientation sign (must be positive area-preserving)
    vals = det_j[roi_mask > 0] if (roi_mask is not None and np.any(roi_mask > 0)) else det_j.ravel()
    med_det = float(np.median(vals)) if vals.size else 1.0
    scale_ref = max(1e-8, abs(med_det))
    det_rel = vals / scale_ref
    folded = int((det_rel <= 0.0).sum())
    min_det = float(det_rel.min()) if det_rel.size else 0.0
    return {
        "min_det_j": round(min_det, 4),
        "p01_det_j": round(float(np.percentile(det_rel, 1)), 4) if det_rel.size else 0.0,
        "p50_det_j": round(float(np.median(det_rel)), 4) if det_rel.size else 1.0,
        "folded_pixels": folded,
        "diffeomorphic_pass": bool(min_det > 0.15 and folded == 0 and med_det > 0.0),
    }


def cmd_warp_to_pins(args) -> Dict[str, Any]:
    from pyproj import Transformer

    out_dir = Path(args.out_dir).expanduser().resolve()
    pins_cfg = json.loads(Path(args.pins_json).read_text())
    meta = json.loads((out_dir / "metadata.json").read_text())
    MW, MH = int(meta["mesh_wh"][0]), int(meta["mesh_wh"][1])

    guide_npz = np.load(out_dir / "guide_dem.npz")
    gz_m = guide_npz["z_m"].astype(np.float32)
    gvalid = guide_npz["valid_mask"].astype(np.uint8)
    GH, GW = gz_m.shape
    ux0, uy0, ux1, uy1 = [float(v) for v in guide_npz["bounds_utm"]]
    utm_epsg = str(guide_npz["utm_epsg"][0])
    wgs = [float(v) for v in guide_npz["bounds_wgs84"]]

    mode = pins_cfg.get("mode", "pairs")
    if mode == "corners":
        # Expect 4 corners in order NW, NE, SE, SW: map_uvs = [[u, v], ...], optional wgs84_bounds
        map_uvs = np.array(pins_cfg["map_uvs"], dtype=np.float64)
        if len(map_uvs) != 4:
            raise ValueError("4-Corner mode requires exactly 4 map corner coordinates [NW, NE, SE, SW].")
        cb = pins_cfg.get("bounds_wgs84") or wgs
        cw, cs, ce, cn = [float(v) for v in cb]
        tf = Transformer.from_crs("EPSG:4326", utm_epsg, always_xy=True)
        # NW, NE, SE, SW lon/lat -> guide pixels
        clons = [cw, ce, ce, cw]
        clats = [cn, cn, cs, cs]
        cux, cuy = tf.transform(clons, clats)
        gx_pts = ((np.array(cux) - ux0) / max(1e-6, ux1 - ux0)) * float(GW - 1)
        gy_pts = ((uy1 - np.array(cuy)) / max(1e-6, uy1 - uy0)) * float(GH - 1)
        dst_g = np.column_stack([gx_pts, gy_pts])
        src_m = np.column_stack([map_uvs[:, 0] * float(MW - 1), map_uvs[:, 1] * float(MH - 1)])
        neatline_uv = (
            round(float(map_uvs[:, 0].min()), 5),
            round(float(map_uvs[:, 1].min()), 5),
            round(float(map_uvs[:, 0].max()), 5),
            round(float(map_uvs[:, 1].max()), 5),
        )
    else:
        pairs = pins_cfg.get("pairs") or []
        if len(pairs) < 3:
            raise ValueError(f"Need at least 3 pin pairs (got {len(pairs)}).")
        src_m = np.array([[float(p[0]) * (MW - 1), float(p[1]) * (MH - 1)] for p in pairs], dtype=np.float64)
        dst_g = np.array([[float(p[2]) * (GW - 1), float(p[3]) * (GH - 1)] for p in pairs], dtype=np.float64)
        neatline_uv = tuple(float(v) for v in (pins_cfg.get("neatline_uv") or meta.get("neatline_uv", [0.0, 0.0, 1.0, 1.0])))

    mx_grid, my_grid = np.meshgrid(np.arange(MW, dtype=np.float64), np.arange(MH, dtype=np.float64))
    flat_m = np.column_stack([mx_grid.ravel(), my_grid.ravel()])

    roi_mask = np.zeros((MH, MW), dtype=np.uint8)
    nx0, ny0 = max(0, int(round(neatline_uv[0] * MW))), max(0, int(round(neatline_uv[1] * MH)))
    nx1, ny1 = min(MW, int(round(neatline_uv[2] * MW))), min(MH, int(round(neatline_uv[3] * MH)))
    roi_mask[ny0:ny1, nx0:nx1] = 1

    # Always compute global affine baseline
    A_mat = np.column_stack([src_m[:, 0], src_m[:, 1], np.ones(len(src_m), dtype=np.float64)])
    cx, _, _, _ = np.linalg.lstsq(A_mat, dst_g[:, 0], rcond=None)
    cy, _, _, _ = np.linalg.lstsq(A_mat, dst_g[:, 1], rcond=None)
    aff_pred_pins = np.column_stack([A_mat @ cx, A_mat @ cy])

    warp_method = "affine"
    if len(src_m) == 4:
        H_mat = _fit_projective_homography(src_m, dst_g)
        mapped = _apply_homography(H_mat, flat_m)
        map_gx = mapped[:, 0].reshape(MH, MW)
        map_gy = mapped[:, 1].reshape(MH, MW)
        jac = _audit_map_jacobian(map_gx, map_gy, roi_mask)
        if jac["diffeomorphic_pass"]:
            warp_method = "projective"
            pin_pred = _apply_homography(H_mat, src_m)
        else:
            mapped_a = np.column_stack([cx[0] * flat_m[:, 0] + cx[1] * flat_m[:, 1] + cx[2], cy[0] * flat_m[:, 0] + cy[1] * flat_m[:, 1] + cy[2]])
            map_gx = mapped_a[:, 0].reshape(MH, MW)
            map_gy = mapped_a[:, 1].reshape(MH, MW)
            jac = _audit_map_jacobian(map_gx, map_gy, roi_mask)
            pin_pred = aff_pred_pins
    elif len(src_m) >= 5:
        res_g = dst_g - aff_pred_pins
        base_scale = float(max(MW, MH))
        accepted_tps = False
        for smooth_mult in (0.002, 0.01, 0.05, 0.25, 1.0, 4.0, 16.0):
            lam = smooth_mult * (base_scale ** 2) * 0.01
            rbf = RBFInterpolator(src_m, res_g, kernel="thin_plate_spline", smoothing=lam)
            corr = rbf(flat_m)
            cand_gx = (cx[0] * flat_m[:, 0] + cx[1] * flat_m[:, 1] + cx[2] + corr[:, 0]).reshape(MH, MW)
            cand_gy = (cy[0] * flat_m[:, 0] + cy[1] * flat_m[:, 1] + cy[2] + corr[:, 1]).reshape(MH, MW)
            jac_cand = _audit_map_jacobian(cand_gx, cand_gy, roi_mask)
            if jac_cand["diffeomorphic_pass"]:
                map_gx, map_gy = cand_gx, cand_gy
                jac = jac_cand
                pin_pred = aff_pred_pins + rbf(src_m)
                warp_method = f"tps_smooth_{smooth_mult:g}"
                accepted_tps = True
                break
        if not accepted_tps:
            map_gx = (cx[0] * mx_grid + cx[1] * my_grid + cx[2])
            map_gy = (cy[0] * mx_grid + cy[1] * my_grid + cy[2])
            jac = _audit_map_jacobian(map_gx, map_gy, roi_mask)
            pin_pred = aff_pred_pins
            warp_method = "affine_fallback"
    else:
        map_gx = (cx[0] * mx_grid + cx[1] * my_grid + cx[2])
        map_gy = (cy[0] * mx_grid + cy[1] * my_grid + cy[2])
        jac = _audit_map_jacobian(map_gx, map_gy, roi_mask)
        pin_pred = aff_pred_pins

    # Compute RMS error in scan pixels (using inverse Jacobian scale)
    px_scale = max(1e-6, math.hypot(float(cx[0]), float(cy[0])))
    rms_guide_px = float(np.sqrt(np.mean(np.sum((pin_pred - dst_g) ** 2, axis=1))))
    rms_scan_px = rms_guide_px / px_scale

    # Sample guide DEM onto scan mesh grid
    coords = np.stack([map_gy.ravel(), map_gx.ravel()], axis=0)
    z_warped = map_coordinates(gz_m, coords, order=1, mode="nearest").reshape(MH, MW).astype(np.float32)
    in_bounds = (map_gx >= 0.0) & (map_gx <= GW - 1.0) & (map_gy >= 0.0) & (map_gy <= GH - 1.0)
    v_warped = (in_bounds & (map_coordinates(gvalid.astype(np.float32), coords, order=0, mode="constant", cval=0.0).reshape(MH, MW) > 0.5)).astype(np.uint8)

    # Physical sheet width/height in km from UTM span per scan pixel
    m_per_guide_px = 0.5 * ((ux1 - ux0) / max(1, GW - 1) + (uy1 - uy0) / max(1, GH - 1))
    m_per_scan_px = m_per_guide_px * px_scale
    W_km = max(0.5, (float(MW) * m_per_scan_px) / 1000.0)
    H_km = max(0.5, (float(MH) * m_per_scan_px) / 1000.0)

    arrays = _compute_relief_arrays(z_warped, v_warped, neatline_uv, W_km, H_km)
    meta.update({
        "ok": True,
        "workflow": "ungeoref_pinned",
        "width_km": round(W_km, 4),
        "height_km": round(H_km, 4),
        "scale_norm": round(W_km / 92.0, 6),
        "z_max_km": round(float(arrays["z_max_km"]), 5),
        "z_min_m": round(float(arrays["z_min_m"]), 2),
        "z_max_m": round(float(arrays["z_max_m"]), 2),
        "z_floor_m": round(float(arrays["z_floor_m"]), 2),
        "is_coastal": bool(arrays["is_coastal"]),
        "neatline_uv": list(neatline_uv),
        "warp_method": warp_method,
        "rms_px": round(rms_scan_px, 2),
        **jac,
    })
    _save_bundle(out_dir, arrays, meta)
    return meta


# ---------------------------------------------------------------------------
# Subcommand 7: custom_build (Workflow C — Custom Original Map)
# ---------------------------------------------------------------------------


def cmd_custom_build(args) -> Dict[str, Any]:
    from pyproj import CRS, Transformer
    from rasterio.transform import from_bounds

    out_dir = Path(args.out_dir).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = Path(args.cache_dir).expanduser().resolve() if args.cache_dir else DEFAULT_CACHE_DIR

    lon0, lat0, lon1, lat1 = float(args.west), float(args.south), float(args.east), float(args.north)
    if lon1 <= lon0 or lat1 <= lat0:
        raise ValueError("Invalid bounds: East must be > West and North must be > South.")

    utm_epsg = _choose_utm_epsg(0.5 * (lon0 + lon1), 0.5 * (lat0 + lat1))
    dst_crs = CRS.from_user_input(utm_epsg)
    tf_to_utm = Transformer.from_crs("EPSG:4326", dst_crs, always_xy=True)
    tf_to_wgs = Transformer.from_crs(dst_crs, "EPSG:4326", always_xy=True)

    xs, ys = tf_to_utm.transform([lon0, lon1, lon0, lon1], [lat0, lat0, lat1, lat1])
    ux0, ux1 = float(min(xs)), float(max(xs))
    uy0, uy1 = float(min(ys)), float(max(ys))
    cx_u, cy_u = 0.5 * (ux0 + ux1), 0.5 * (uy0 + uy1)
    pad = 1.0 + max(0.0, float(args.padding_pct)) / 100.0
    span_x = max(1000.0, (ux1 - ux0) * pad)
    span_y = max(1000.0, (uy1 - uy0) * pad)

    # Fit exact print aspect ratio if specified (expand symmetrically so requested area stays inside)
    aspect_str = (args.aspect or "auto").strip().lower()
    aspect_map = {
        "24x36": 24.0 / 36.0,
        "36x24": 36.0 / 24.0,
        "18x24": 18.0 / 24.0,
        "24x18": 24.0 / 18.0,
        "12x16": 12.0 / 16.0,
        "16x12": 16.0 / 12.0,
        "24x32": 24.0 / 32.0,
        "32x24": 32.0 / 24.0,
    }
    target_ar = aspect_map.get(aspect_str)
    if target_ar is not None:
        if (span_x / span_y) < target_ar:
            span_x = span_y * target_ar
        else:
            span_y = span_x / target_ar

    ux0, ux1 = cx_u - 0.5 * span_x, cx_u + 0.5 * span_x
    uy0, uy1 = cy_u - 0.5 * span_y, cy_u + 0.5 * span_y
    w_lon0, w_lat0, w_lon1, w_lat1 = tf_to_wgs.transform_bounds(ux0, uy0, ux1, uy1)

    mesh_long = int(args.mesh_long or 1600)
    if span_x >= span_y:
        MW = mesh_long
        MH = max(64, int(round(mesh_long * (span_y / span_x))))
    else:
        MH = mesh_long
        MW = max(64, int(round(mesh_long * (span_x / span_y))))

    dst_tr = from_bounds(ux0, uy0, ux1, uy1, MW, MH)
    W_km = span_x / 1000.0
    H_km = span_y / 1000.0
    target_m = max(10.0, 0.5 * (span_x / MW + span_y / MH))

    _log(f"Custom map {MW}x{MH} | {W_km:.2f}x{H_km:.2f} km | {utm_epsg} | source={args.dem_source}")
    z_m, valid_mask, sources_used = fetch_dem_to_grid(
        w_lon0, w_lat0, w_lon1, w_lat1,
        dst_shape=(MH, MW),
        dst_transform=dst_tr,
        dst_crs=dst_crs,
        dem_source=args.dem_source,
        cache_dir=cache_dir,
        target_m_per_px=target_m,
    )
    dem_cov = float(valid_mask.mean())
    if dem_cov < 0.20:
        raise RuntimeError(f"DEM coverage too low ({dem_cov * 100:.1f}%)")

    arrays = _compute_relief_arrays(z_m, valid_mask, (0.0, 0.0, 1.0, 1.0), W_km, H_km)
    title = (args.title or "").strip() or f"Custom Relief ({0.5 * (lat0 + lat1):.3f}, {0.5 * (lon0 + lon1):.3f})"
    eid = re.sub(r"[^a-zA-Z0-9_-]+", "_", title).strip("_")[:48] or "custom_relief"

    meta = {
        "ok": True,
        "workflow": "custom",
        "edition_id": eid,
        "title": title,
        "mesh_wh": [int(MW), int(MH)],
        "width_km": round(W_km, 4),
        "height_km": round(H_km, 4),
        "scale_norm": round(W_km / 92.0, 6),
        "z_max_km": round(float(arrays["z_max_km"]), 5),
        "z_min_m": round(float(arrays["z_min_m"]), 2),
        "z_max_m": round(float(arrays["z_max_m"]), 2),
        "z_floor_m": round(float(arrays["z_floor_m"]), 2),
        "is_coastal": bool(arrays["is_coastal"]),
        "neatline_uv": [0.0, 0.0, 1.0, 1.0],
        "bounds_wgs84": [round(w_lon0, 5), round(w_lat0, 5), round(w_lon1, 5), round(w_lat1, 5)],
        "crs_summary": utm_epsg,
        "aspect": aspect_str,
        "dem_sources": sources_used,
        "dem_coverage": round(dem_cov, 4),
    }
    _save_bundle(out_dir, arrays, meta)
    return meta


# ---------------------------------------------------------------------------
# Main CLI Dispatch
# ---------------------------------------------------------------------------


def main() -> int:
    parser = argparse.ArgumentParser(description="Pathfindr Relief Studio v2.0 Geospatial Worker")
    parser.add_argument("--cmd", required=True, choices=["check", "geocode", "georef_build", "prepare_scan", "fetch_guide", "warp_to_pins", "custom_build"])
    parser.add_argument("--out-json", type=Path, help="Optional JSON output path")
    parser.add_argument("--cache-dir", type=Path, default=None)
    parser.add_argument("--out-dir", type=Path, default=None)
    parser.add_argument("--input", type=str, default="")
    parser.add_argument("--query", type=str, default="")
    parser.add_argument("--title", type=str, default="")
    parser.add_argument("--mesh-long", type=int, default=2000)
    parser.add_argument("--albedo-long", type=int, default=4800)
    parser.add_argument("--guide-long", type=int, default=1200)
    parser.add_argument("--dem-source", type=str, default="auto")
    parser.add_argument("--flat-field", type=float, default=0.35)
    parser.add_argument("--west", type=float, default=0.0)
    parser.add_argument("--south", type=float, default=0.0)
    parser.add_argument("--east", type=float, default=0.0)
    parser.add_argument("--north", type=float, default=0.0)
    parser.add_argument("--aspect", type=str, default="24x36")
    parser.add_argument("--padding-pct", type=float, default=10.0)
    parser.add_argument("--pins-json", type=Path, default=None)
    args = parser.parse_args()

    dispatch = {
        "check": cmd_check,
        "geocode": cmd_geocode,
        "georef_build": cmd_georef_build,
        "prepare_scan": cmd_prepare_scan,
        "fetch_guide": cmd_fetch_guide,
        "warp_to_pins": cmd_warp_to_pins,
        "custom_build": cmd_custom_build,
    }
    try:
        res = dispatch[args.cmd](args)
    except Exception as exc:
        res = {
            "ok": False,
            "error": str(exc),
            "traceback": traceback.format_exc(),
        }

    payload = json.dumps(res, indent=2)
    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(payload)
    print(payload)
    return 0 if res.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
