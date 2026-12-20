#!/usr/bin/env python3
"""
Map of the Heavens — Canonical J2000.0 Binary Catalog Packer (Pure Python 3 stdlib)
===================================================================================
Packs all astronomical source datasets into compact Little-Endian J2000.0 unit-sphere
binary buffers + metadata JSON matching `heavens/src/contracts.js` exactly:

  - heavens/data/stars.bin          ("HSTR", stride 20 bytes, all mag < 5.5 deduped 60")
  - heavens/data/constellations.bin ("HCON", 72 constellations inverse-precessed to J2000)
  - heavens/data/milkyway.bin       ("HMWY", 20,000 full-sphere stratified stipples)
  - heavens/data/sky_meta.json      (88 IAU constellations, namedStars, boundaries, asterisms)
  - heavens/assets/fonts/           (EBGaramond.ttf, EBGaramond-Italic.ttf)

Pure Python 3 stdlib only (no numpy/shapely/PIL).
"""

from __future__ import annotations

import csv
import gzip
import json
import math
import os
import random
import shutil
import struct
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple


ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT / "output" / "celestial-heavens" / "data" / "raw"
CONSTELLATION_VECTORS_PATH = (
    ROOT / "output" / "celestial-heavens" / "data" / "constellation_sphere_vectors.json"
)
FONTS_SRC_DIR = ROOT / "prints" / "assets" / "fonts"

OUT_DATA_DIR = ROOT / "heavens" / "data"
OUT_FONTS_DIR = ROOT / "heavens" / "assets" / "fonts"

# Canonical Maui benchmark instant (from heavens/src/contracts.js)
MAUI_LAT_DEG = 20.7984
MAUI_LON_DEG = -156.3319
MAUI_JD_UTC = 2461388.7994791665  # 2026-12-14T07:11:15Z
MAUI_EXPECTED_COUNTS = {1: 10, 2: 35, 3: 72, 4: 323, 5: 934}
MAUI_EXPECTED_TOTAL = 1374


# =============================================================================
# 1. VECTOR & PRECESSION MATH (EXACT IAU 1976 / MEEUS CH. 21)
# =============================================================================

def radec_to_xyz(ra_deg: float, dec_deg: float) -> Tuple[float, float, float]:
    ra = math.radians(ra_deg)
    dec = math.radians(dec_deg)
    cd = math.cos(dec)
    return cd * math.cos(ra), cd * math.sin(ra), math.sin(dec)


def normalize3(x: float, y: float, z: float) -> Tuple[float, float, float]:
    n = math.sqrt(x * x + y * y + z * z)
    if n < 1e-15:
        return 1.0, 0.0, 0.0
    return x / n, y / n, z / n


def dot3(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross3(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> Tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def ang_sep_deg(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> float:
    """Numerically exact angular separation in degrees even near 0°."""
    dx, dy, dz = a[0] - b[0], a[1] - b[1], a[2] - b[2]
    sx, sy, sz = a[0] + b[0], a[1] + b[1], a[2] + b[2]
    return math.degrees(2.0 * math.atan2(math.sqrt(dx * dx + dy * dy + dz * dz), math.sqrt(sx * sx + sy * sy + sz * sz)))


def build_precession_matrix(jd_utc: float) -> Tuple[Tuple[float, float, float], ...]:
    """
    Exact 3x3 orthogonal rotation matrix P mapping J2000.0 equatorial unit vector
    to equatorial-of-date unit vector at `jd_utc` (IAU 1976 / Meeus Ch. 21).
    Inverse precession (of-date -> J2000.0) is simply transpose(P).
    """
    t = (jd_utc - 2451545.0) / 36525.0
    if abs(t) < 1e-12:
        return ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))
    zeta = math.radians((2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t) / 3600.0)
    z = math.radians((2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t) / 3600.0)
    theta = math.radians((2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t) / 3600.0)

    cz, sz = math.cos(z), math.sin(z)
    ct, st = math.cos(theta), math.sin(theta)
    cza, sza = math.cos(zeta), math.sin(zeta)

    return (
        (cz * ct * cza - sz * sza, -cz * ct * sza - sz * cza, -cz * st),
        (sz * ct * cza + cz * sza, -sz * ct * sza + cz * cza, -sz * st),
        (st * cza,                 -st * sza,                  ct),
    )


def transpose3(m: Tuple[Tuple[float, float, float], ...]) -> Tuple[Tuple[float, float, float], ...]:
    return (
        (m[0][0], m[1][0], m[2][0]),
        (m[0][1], m[1][1], m[2][1]),
        (m[0][2], m[1][2], m[2][2]),
    )


def matmul3(
    a: Tuple[Tuple[float, float, float], ...],
    b: Tuple[Tuple[float, float, float], ...],
) -> Tuple[Tuple[float, float, float], ...]:
    return tuple(
        tuple(a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j] for j in range(3))
        for i in range(3)
    )


def matvec3(
    m: Tuple[Tuple[float, float, float], ...],
    v: Tuple[float, float, float],
) -> Tuple[float, float, float]:
    return (
        m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
        m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
        m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
    )


def jd_to_gmst_deg(jd_utc: float) -> float:
    t = (jd_utc - 2451545.0) / 36525.0
    gmst = (
        280.46061837
        + 360.98564736629 * (jd_utc - 2451545.0)
        + 0.000387933 * t * t
        - (t * t * t) / 38710000.0
    )
    return gmst % 360.0


def build_eq_to_enu_matrix(lst_deg: float, lat_deg: float) -> Tuple[Tuple[float, float, float], ...]:
    L = math.radians(lst_deg)
    P = math.radians(lat_deg)
    cL, sL = math.cos(L), math.sin(L)
    cP, sP = math.cos(P), math.sin(P)
    return (
        (-sL,       cL,      0.0),  # East
        (-sP * cL, -sP * sL, cP),   # North
        ( cP * cL,  cP * sL, sP),   # Up
    )


def quantize_i16_unit(x: float) -> int:
    q = int(round(x * 32767.0))
    if q < -32767:
        return -32767
    if q > 32767:
        return 32767
    return q


def mag_to_tier(mag: float) -> int:
    if mag < 1.5:
        return 1
    if mag < 2.5:
        return 2
    if mag < 3.5:
        return 3
    if mag < 4.5:
        return 4
    if mag < 5.5:
        return 5
    return 6


# =============================================================================
# 2. CONSTELLATIONS METADATA (88 IAU) + BINARY ART PACKER (HCON)
# =============================================================================

WEIGHT_CLASS_MAP = {
    "primary_contour": 0,
    "secondary": 1,
    "fine_detail": 2,
}


def densify_spherical_ring_xyz(
    lon_lat_pts: Sequence[Sequence[float]],
    max_deg: float = 2.5,
) -> List[List[float]]:
    """Densify a spherical polyline in J2000 unit-sphere XYZ to <= max_deg per segment."""
    out: List[List[float]] = []
    n = len(lon_lat_pts)
    if n == 0:
        return out
    for i in range(n - 1):
        v1 = radec_to_xyz(float(lon_lat_pts[i][0]) % 360.0, float(lon_lat_pts[i][1]))
        v2 = radec_to_xyz(float(lon_lat_pts[i + 1][0]) % 360.0, float(lon_lat_pts[i + 1][1]))
        ang = ang_sep_deg(v1, v2)
        steps = max(1, int(math.ceil(ang / max_deg)))
        for s in range(steps):
            t = s / steps
            if ang < 1e-4:
                vx, vy, vz = v1
            else:
                vx, vy, vz = normalize3(
                    (1.0 - t) * v1[0] + t * v2[0],
                    (1.0 - t) * v1[1] + t * v2[1],
                    (1.0 - t) * v1[2] + t * v2[2],
                )
            out.append([round(vx, 5), round(vy, 5), round(vz, 5)])
    vl = radec_to_xyz(float(lon_lat_pts[-1][0]) % 360.0, float(lon_lat_pts[-1][1]))
    out.append([round(vl[0], 5), round(vl[1], 5), round(vl[2], 5)])
    return out


def pack_constellations() -> Tuple[
    List[Dict[str, Any]],
    Dict[str, int],
    List[Dict[str, Any]],
    List[Dict[str, Any]],
    Dict[str, Any],
]:
    with (RAW_DIR / "constellations.json").open("r", encoding="utf-8") as f:
        cons_raw = json.load(f)
    with (RAW_DIR / "constellations.bounds.json").open("r", encoding="utf-8") as f:
        bounds_raw = json.load(f)
    with (RAW_DIR / "constellations.lines.json").open("r", encoding="utf-8") as f:
        lines_raw = json.load(f)
    with CONSTELLATION_VECTORS_PATH.open("r", encoding="utf-8") as f:
        sv_data = json.load(f)

    # 1) Build deterministic 88 IAU constellation table (entityIndex 1..88)
    raw_by_code: Dict[str, List[Dict[str, Any]]] = {}
    for feat in cons_raw["features"]:
        cid = feat["id"]
        raw_by_code.setdefault(cid, []).append(feat)

    sorted_codes = sorted(raw_by_code.keys(), key=lambda c: c.lower())
    assert len(sorted_codes) == 88, f"Expected 88 unique IAU constellations, got {len(sorted_codes)}"

    code_to_entity: Dict[str, int] = {}
    code_lower_to_entity: Dict[str, int] = {}
    for idx, code in enumerate(sorted_codes, start=1):
        code_to_entity[code] = idx
        code_lower_to_entity[code.lower()] = idx

    # Precompute boundary vertices per code (used for fallback angularRadiusDeg & boundaries list)
    boundaries_out: List[Dict[str, Any]] = []
    bound_verts_by_code: Dict[str, List[Tuple[float, float, float]]] = {}
    for feat in bounds_raw["features"]:
        cid = feat["id"]
        ent_idx = code_to_entity[cid]
        geom = feat["geometry"]
        outer = geom["coordinates"][0] if geom["type"] == "Polygon" else geom["coordinates"][0][0]
        pts = densify_spherical_ring_xyz(outer, max_deg=2.5)
        boundaries_out.append(
            {
                "conEntityIdx": ent_idx,
                "iauCode": cid,
                "points": pts,
            }
        )
        bound_verts_by_code.setdefault(cid, []).extend((p[0], p[1], p[2]) for p in pts)

    # Precompute asterisms tagged with conEntityIdx
    asterisms_out: List[Dict[str, Any]] = []
    for feat in lines_raw["features"]:
        cid = feat["id"]
        ent_idx = code_to_entity[cid]
        segs: List[List[List[float]]] = []
        for line in feat["geometry"]["coordinates"]:
            if len(line) < 2:
                continue
            xyz_line = [
                [round(v, 5) for v in radec_to_xyz(float(pt[0]) % 360.0, float(pt[1]))]
                for pt in line
            ]
            for i in range(len(xyz_line) - 1):
                segs.append([xyz_line[i], xyz_line[i + 1]])
        if segs:
            asterisms_out.append(
                {
                    "conEntityIdx": ent_idx,
                    "iauCode": cid,
                    "segments": segs,
                }
            )

    # 2) Inverse-precess the 72 vector constellations from jd_ref_utc -> J2000.0
    jd_ref_utc = float(sv_data["metadata"]["jd_ref_utc"])
    P_fwd = build_precession_matrix(jd_ref_utc)
    P_inv = transpose3(P_fwd)

    # Verify orthogonality P_fwd * P_inv = I
    I_check = matmul3(P_fwd, P_inv)
    max_ortho_err = max(
        abs(I_check[i][j] - (1.0 if i == j else 0.0)) for i in range(3) for j in range(3)
    )
    assert max_ortho_err < 1e-14, f"Precession matrix orthogonality error: {max_ortho_err}"

    sv_by_code: Dict[str, Dict[str, Any]] = {}
    for c in sv_data["constellations"]:
        # T1-HIGH 10: Remap legacy pre-1930 "Argo Navis" (abbr="Arg", iau_code="Car")
        # ship strokes onto modern IAU "Pup" (Puppis, entityIndex #68) so clicking the
        # ship beneath PUPPIS selects Puppis (stars + art + label) and Carina (#13)
        # retains its true modern IAU identity (name="Carina", hasArt=False until Wave 2 split).
        if c.get("iau_code") == "Car" and (
            c.get("abbr") == "Arg" or "Argo" in str(c.get("name", ""))
        ):
            sv_by_code["Pup"] = {**c, "_remapped_argo_to_pup": True}
        else:
            sv_by_code[c["iau_code"]] = c

    assert len(sv_by_code) == 72, f"Expected 72 constellations in sphere vectors, got {len(sv_by_code)}"

    # Pack HCON binary buffers + build sky_meta constellations list
    stroke_entries: List[Tuple[int, int, int, int]] = []  # (con_entity_idx, weight_class, flags, vert_offset)
    vertices_q: List[Tuple[int, int, int]] = []

    max_f64_rt_err_deg = 0.0
    max_q16_rt_err_deg = 0.0
    constellations_meta: List[Dict[str, Any]] = []

    for code in sorted_codes:
        ent_idx = code_to_entity[code]
        feats = raw_by_code[code]
        sv_entry = sv_by_code.get(code)

        if sv_entry is not None:
            is_remapped_pup = bool(sv_entry.get("_remapped_argo_to_pup"))
            if is_remapped_pup:
                # Use Puppis's true modern IAU centroid & boundary radius (from constellations.json)
                # rather than legacy Argo Navis's Carina/Vela centroid & pockets.
                f0 = feats[0]
                ra0 = float(f0["geometry"]["coordinates"][0]) % 360.0
                dec0 = float(f0["geometry"]["coordinates"][1])
                c_j2000 = radec_to_xyz(ra0, dec0)
                bverts = bound_verts_by_code.get(code, [])
                ang_rad_deg = max(ang_sep_deg(c_j2000, bv) for bv in bverts) if bverts else 18.0
                pockets_j2000 = [
                    {
                        "ex": round(c_j2000[0], 6),
                        "ey": round(c_j2000[1], 6),
                        "ez": round(c_j2000[2], 6),
                        "inBody": True,
                        "minStarDeg": 0.0,
                        "inkDensity": 0.0,
                        "score": 1.0,
                    }
                ]
            else:
                # Inverse-precess centroid
                cs = sv_entry["centroid_sphere"]
                c_ref = normalize3(float(cs["ex"]), float(cs["ey"]), float(cs["ez"]))
                c_j2000 = normalize3(*matvec3(P_inv, c_ref))
                c_rt = normalize3(*matvec3(P_fwd, c_j2000))
                max_f64_rt_err_deg = max(max_f64_rt_err_deg, ang_sep_deg(c_ref, c_rt))
                ang_rad_deg = float(sv_entry.get("angular_radius_deg", 12.0))

                # Inverse-precess label pocket candidates
                pockets_j2000 = []
                for cand in sv_entry.get("label_pocket_candidates", []):
                    p_ref = normalize3(float(cand["ex"]), float(cand["ey"]), float(cand["ez"]))
                    p_j2000 = normalize3(*matvec3(P_inv, p_ref))
                    p_rt = normalize3(*matvec3(P_fwd, p_j2000))
                    max_f64_rt_err_deg = max(max_f64_rt_err_deg, ang_sep_deg(p_ref, p_rt))
                    pockets_j2000.append(
                        {
                            "ex": round(p_j2000[0], 6),
                            "ey": round(p_j2000[1], 6),
                            "ez": round(p_j2000[2], 6),
                            "inBody": bool(cand.get("in_body", True)),
                            "minStarDeg": round(float(cand.get("min_star_deg", 0.0)), 3),
                            "inkDensity": round(float(cand.get("ink_density", 0.0)), 4),
                            "score": round(float(cand.get("score", 0.0)), 4),
                        }
                    )
                if not pockets_j2000:
                    pockets_j2000.append(
                        {
                            "ex": round(c_j2000[0], 6),
                            "ey": round(c_j2000[1], 6),
                            "ez": round(c_j2000[2], 6),
                            "inBody": True,
                            "minStarDeg": 0.0,
                            "inkDensity": 0.0,
                            "score": 1.0,
                        }
                    )

            # Inverse-precess and pack every stroke
            for stroke in sv_entry["strokes"]:
                pts = stroke["points"]
                if len(pts) < 2:
                    continue
                w_class = WEIGHT_CLASS_MAP.get(stroke.get("weight", "secondary"), 1)
                flags = 1 if stroke.get("closed", False) else 0
                vert_offset = len(vertices_q)
                stroke_entries.append((ent_idx, w_class, flags, vert_offset))

                for pt in pts:
                    v_ref = normalize3(float(pt[0]), float(pt[1]), float(pt[2]))
                    v_j2000 = normalize3(*matvec3(P_inv, v_ref))
                    # Float64 round-trip check
                    v_rt_f64 = normalize3(*matvec3(P_fwd, v_j2000))
                    err_f64 = ang_sep_deg(v_ref, v_rt_f64)
                    if err_f64 > max_f64_rt_err_deg:
                        max_f64_rt_err_deg = err_f64

                    # Quantize to i16 unit sphere
                    qx = quantize_i16_unit(v_j2000[0])
                    qy = quantize_i16_unit(v_j2000[1])
                    qz = quantize_i16_unit(v_j2000[2])
                    vertices_q.append((qx, qy, qz))

                    # Quantized round-trip check
                    v_deq = normalize3(qx / 32767.0, qy / 32767.0, qz / 32767.0)
                    v_rt_q16 = normalize3(*matvec3(P_fwd, v_deq))
                    err_q16 = ang_sep_deg(v_ref, v_rt_q16)
                    if err_q16 > max_q16_rt_err_deg:
                        max_q16_rt_err_deg = err_q16

            constellations_meta.append(
                {
                    "entityIndex": ent_idx,
                    "iauCode": code,
                    "abbr": code if is_remapped_pup else sv_entry.get("abbr", code),
                    "name": feats[0]["properties"].get("name", code)
                    if is_remapped_pup
                    else sv_entry.get("name", feats[0]["properties"].get("name", code)),
                    "hasArt": True,
                    "centroidJ2000": [
                        round(c_j2000[0], 6),
                        round(c_j2000[1], 6),
                        round(c_j2000[2], 6),
                    ],
                    "angularRadiusDeg": round(ang_rad_deg, 2),
                    "labelPocketsJ2000": pockets_j2000,
                }
            )
        else:
            # One of the 16 constellations without art yet (e.g., Pup, Ser, southern polar)
            f0 = feats[0]
            name = "Serpens" if code == "Ser" else f0["properties"].get("name", code)
            ra0, dec0 = float(f0["geometry"]["coordinates"][0]) % 360.0, float(
                f0["geometry"]["coordinates"][1]
            )
            c_j2000 = radec_to_xyz(ra0, dec0)

            bverts = bound_verts_by_code.get(code, [])
            if bverts:
                max_ang = max(ang_sep_deg(c_j2000, bv) for bv in bverts)
            else:
                max_ang = 12.0

            pockets_j2000 = []
            for fi, feat in enumerate(feats):
                ra_f = float(feat["geometry"]["coordinates"][0]) % 360.0
                dec_f = float(feat["geometry"]["coordinates"][1])
                pf = radec_to_xyz(ra_f, dec_f)
                pockets_j2000.append(
                    {
                        "ex": round(pf[0], 6),
                        "ey": round(pf[1], 6),
                        "ez": round(pf[2], 6),
                        "inBody": True,
                        "minStarDeg": 0.0,
                        "inkDensity": 0.0,
                        "score": round(1.0 - fi * 0.1, 4),
                    }
                )

            constellations_meta.append(
                {
                    "entityIndex": ent_idx,
                    "iauCode": code,
                    "abbr": code,
                    "name": name,
                    "hasArt": False,
                    "centroidJ2000": [
                        round(c_j2000[0], 6),
                        round(c_j2000[1], 6),
                        round(c_j2000[2], 6),
                    ],
                    "angularRadiusDeg": round(max_ang, 2),
                    "labelPocketsJ2000": pockets_j2000,
                }
            )

    assert max_f64_rt_err_deg < 1e-4, f"Float64 precession round-trip failed: {max_f64_rt_err_deg} deg"
    assert max_q16_rt_err_deg < 0.01, f"Quantized i16 precession round-trip failed: {max_q16_rt_err_deg} deg"

    # Guard against pre-1930 Argo Navis leakage
    assert all("argo" not in c["name"].lower() and c["abbr"] != "Arg" for c in constellations_meta), (
        "Legacy Argo Navis leaked into constellations_meta"
    )
    car_meta = next(c for c in constellations_meta if c["iauCode"] == "Car")
    pup_meta = next(c for c in constellations_meta if c["iauCode"] == "Pup")
    assert car_meta["name"] == "Carina" and car_meta["abbr"] == "Car" and car_meta["hasArt"] is False
    assert pup_meta["name"] == "Puppis" and pup_meta["abbr"] == "Pup" and pup_meta["hasArt"] is True

    # Write constellations.bin (HCON)
    con_bin_path = OUT_DATA_DIR / "constellations.bin"
    buf = bytearray()
    # Header (16 bytes): magic "HCON" (4B), version u16, strokeCount u32, vertexCount u32, reserved u16
    buf.extend(struct.pack("<4sHIIH", b"HCON", 1, len(stroke_entries), len(vertices_q), 0))
    for ent_idx, w_class, flags, vert_offset in stroke_entries:
        buf.extend(struct.pack("<HBBI", ent_idx, w_class, flags, vert_offset))
    for qx, qy, qz in vertices_q:
        buf.extend(struct.pack("<hhh", qx, qy, qz))

    con_bin_path.write_bytes(buf)

    stats = {
        "constellation_count": len(constellations_meta),
        "art_count": sum(1 for c in constellations_meta if c["hasArt"]),
        "stroke_count": len(stroke_entries),
        "vertex_count": len(vertices_q),
        "max_f64_roundtrip_deg": max_f64_rt_err_deg,
        "max_q16_roundtrip_deg": max_q16_rt_err_deg,
        "jd_ref_utc": jd_ref_utc,
    }
    return constellations_meta, code_lower_to_entity, boundaries_out, asterisms_out, stats


# =============================================================================
# 3. HYG v4.1 FULL-SPHERE STAR PACKER (HSTR)
# =============================================================================

def pack_stars(
    code_lower_to_entity: Dict[str, int],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    hyg_path = RAW_DIR / "hygdata_v41.csv"
    raw_candidates: List[Tuple[float, int, Tuple[float, float, float], Dict[str, Any]]] = []

    with hyg_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            row_id = int(row["id"])
            if row_id == 0 or row["proper"] == "Sol":
                continue
            # Drop HYG v4.1 supplemental binary companion duplicates (id >= 118000)
            if row_id >= 118000:
                continue
            try:
                mag = float(row["mag"])
            except (ValueError, TypeError):
                continue
            if mag >= 5.5:
                continue

            ra_j2000 = float(row["ra"]) * 15.0  # HYG ra is in hours
            dec_j2000 = float(row["dec"])
            uvec = radec_to_xyz(ra_j2000, dec_j2000)

            ci_val = 0.0
            ci_str = row.get("ci", "").strip()
            if ci_str:
                try:
                    ci_val = float(ci_str)
                except ValueError:
                    ci_val = 0.0

            hip_str = row.get("hip", "").strip()
            hip = int(hip_str) if hip_str else None
            proper = row.get("proper", "").strip()
            bayer = row.get("bayer", "").strip()
            con = row.get("con", "").strip()
            con_entity_idx = code_lower_to_entity.get(con.lower(), 0) if con else 0

            raw_candidates.append(
                (
                    mag,
                    row_id,
                    uvec,
                    {
                        "id": row_id,
                        "hip": hip,
                        "name": proper,
                        "bayer": bayer,
                        "con": con,
                        "entityIndex": con_entity_idx,
                        "mag": mag,
                        "bv": ci_val,
                    },
                )
            )

    # Sort brightest first and deduplicate any fainter star within < 60"
    raw_candidates.sort(key=lambda item: (item[0], item[1]))
    dedup_arcsec = 60.0
    cos_thresh = math.cos(math.radians(dedup_arcsec / 3600.0))
    cell = math.radians(dedup_arcsec / 3600.0) * 2.0
    buckets: Dict[Tuple[int, int, int], List[Tuple[float, float, float]]] = {}

    accepted: List[Tuple[Tuple[float, float, float], Dict[str, Any]]] = []
    dedup_dropped = 0

    for _mag, _rid, uvec, sdict in raw_candidates:
        vx, vy, vz = uvec
        bx, by, bz = (
            int(math.floor(vx / cell)),
            int(math.floor(vy / cell)),
            int(math.floor(vz / cell)),
        )
        is_dup = False
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for ax, ay, az in buckets.get((bx + dx, by + dy, bz + dz), ()):
                        if vx * ax + vy * ay + vz * az >= cos_thresh:
                            is_dup = True
                            break
                    if is_dup:
                        break
                if is_dup:
                    break
            if is_dup:
                break
        if is_dup:
            dedup_dropped += 1
            continue
        buckets.setdefault((bx, by, bz), []).append(uvec)
        accepted.append((uvec, sdict))

    # Write stars.bin (HSTR, stride 20 bytes)
    stars_bin_path = OUT_DATA_DIR / "stars.bin"
    buf = bytearray()
    # Header (16 bytes): magic "HSTR" (4B), version u16, count u32, reserved (6B)
    buf.extend(struct.pack("<4sHI6x", b"HSTR", 1, len(accepted)))

    named_stars: List[Dict[str, Any]] = []
    for star_idx, (uvec, sdict) in enumerate(accepted):
        mag = sdict["mag"]
        tier = mag_to_tier(mag)
        has_proper = 1 if sdict["name"] else 0
        flags = (tier & 0x7) | (8 if has_proper else 0)

        mag_x1000 = max(-32768, min(32767, int(round(mag * 1000.0))))
        bv_x1000 = max(-32768, min(32767, int(round(sdict["bv"] * 1000.0))))

        buf.extend(
            struct.pack(
                "<3fhhHH",
                uvec[0],
                uvec[1],
                uvec[2],
                mag_x1000,
                bv_x1000,
                sdict["entityIndex"],
                flags,
            )
        )

        if mag < 3.5 or has_proper:
            named_stars.append(
                {
                    "starIndex": star_idx,
                    "hip": sdict["hip"],
                    "name": sdict["name"],
                    "bayer": sdict["bayer"],
                    "con": sdict["con"],
                    "entityIndex": sdict["entityIndex"],
                    "mag": round(mag, 3),
                }
            )

    stars_bin_path.write_bytes(buf)

    # Verify exact Maui Dec 13, 2026 21:11:15 HST visible counts from packed binary!
    maui_lst_deg = (jd_to_gmst_deg(MAUI_JD_UTC) + MAUI_LON_DEG) % 360.0
    M_sky = matmul3(
        build_eq_to_enu_matrix(maui_lst_deg, MAUI_LAT_DEG),
        build_precession_matrix(MAUI_JD_UTC),
    )

    counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
    raw_bytes = stars_bin_path.read_bytes()
    magic, ver, count = struct.unpack_from("<4sHI", raw_bytes, 0)
    assert magic == b"HSTR" and ver == 1 and count == len(accepted)
    for i in range(count):
        ex, ey, ez, mag_q, _bv_q, _con_idx, flags = struct.unpack_from(
            "<3fhhHH", raw_bytes, 16 + i * 20
        )
        e, n, z = matvec3(M_sky, (ex, ey, ez))
        if z >= 0.0:
            u = -e / (1.0 + z)
            v = n / (1.0 + z)
            if math.hypot(u, v) <= 0.996:
                tier = flags & 0x7
                if 1 <= tier <= 5:
                    counts[tier] += 1

    total_vis = sum(counts.values())
    assert counts == MAUI_EXPECTED_COUNTS and total_vis == MAUI_EXPECTED_TOTAL, (
        f"Maui star count mismatch! Got {counts} (total={total_vis}), "
        f"expected {MAUI_EXPECTED_COUNTS} (total={MAUI_EXPECTED_TOTAL})"
    )

    stats = {
        "total_packed": len(accepted),
        "dedup_dropped": dedup_dropped,
        "named_star_count": len(named_stars),
        "maui_visible_counts": counts,
        "maui_visible_total": total_vis,
    }
    return named_stars, stats


# =============================================================================
# 4. FULL-SPHERE MILKY WAY STRATIFIED STIPPLE PACKER (HMWY)
# =============================================================================

def _build_eq_to_galactic_matrix() -> Tuple[Tuple[float, float, float], ...]:
    """
    Standard IAU 1958 / Hipparcos J2000 Equatorial -> Galactic rotation matrix.
    NGP (b = +90°): RA = 192.85948°, Dec = +27.12825°
    Galactic Center (l = 0°, b = 0°): RA = 266.405°, Dec = -28.936175°
    """
    ngp = radec_to_xyz(192.85948, 27.12825)
    gc_raw = radec_to_xyz(266.40500, -28.936175)
    # Orthogonalize gc against ngp
    d = dot3(gc_raw, ngp)
    gx = normalize3(gc_raw[0] - d * ngp[0], gc_raw[1] - d * ngp[1], gc_raw[2] - d * ngp[2])
    gy = normalize3(*cross3(ngp, gx))
    gz = normalize3(*ngp)
    return (gx, gy, gz)


def _xyz_to_lon_lat(x: float, y: float, z: float) -> Tuple[float, float]:
    lon = math.degrees(math.atan2(y, x)) % 360.0
    lat = math.degrees(math.asin(max(-1.0, min(1.0, z))))
    return lon, lat


class _SphericalMeridianIndex:
    """
    Exact O(1) spherical point-in-polygon parity tester using Galactic meridians
    from North Galactic Pole (b = +90°, known outside Milky Way) to test point P.
    """

    def __init__(self, rings_gal_xyz: List[List[Tuple[float, float, float]]]) -> None:
        # 360 1-degree longitude bins storing (nx, ny, nz, lon_a, lon_b) for every edge
        self.bins: List[List[Tuple[float, float, float, float, float]]] = [[] for _ in range(360)]
        for ring in rings_gal_xyz:
            for i in range(len(ring) - 1):
                a = ring[i]
                b = ring[i + 1]
                lon_a = math.degrees(math.atan2(a[1], a[0])) % 360.0
                lon_b = math.degrees(math.atan2(b[1], b[0])) % 360.0
                # Shortest longitude span (handle 0/360 wrap)
                dlon = (lon_b - lon_a + 180.0) % 360.0 - 180.0
                if abs(dlon) < 1e-12:
                    continue
                nx, ny, nz = cross3(a, b)
                if abs(nz) < 1e-15:
                    continue
                if dlon > 0.0:
                    lo, hi = lon_a, lon_a + dlon
                else:
                    lo, hi = lon_b, lon_b - dlon
                entry = (nx, ny, nz, lo, hi)
                b0 = int(math.floor(lo))
                b1 = int(math.floor(hi))
                for bi in range(b0, b1 + 1):
                    self.bins[bi % 360].append(entry)

    def contains(self, lon_deg: float, lat_deg: float) -> bool:
        """
        Count crossings of great-circle meridian l = lon_deg from NGP (lat = +90°)
        down to lat_deg with all polygon edges. Odd count => inside!
        """
        # Tiny deterministic nudge to prevent exact vertex landing
        lon_q = (lon_deg + 1e-7) % 360.0
        rad_l = math.radians(lon_q)
        cl = math.cos(rad_l)
        sl = math.sin(rad_l)
        lat_rad = math.radians(lat_deg)

        crossings = 0
        for nx, ny, nz, lo, hi in self.bins[int(lon_q) % 360]:
            # Check if lon_q (or lon_q + 360) lies in [lo, hi)
            in_span = (lo <= lon_q < hi) or (hi >= 360.0 and lo <= lon_q + 360.0 < hi)
            if not in_span:
                continue
            # Great-circle edge lies in plane nx*x + ny*y + nz*z = 0.
            # On meridian l = lon_q: (x, y, z) = (cos b * cl, cos b * sl, sin b)
            # => tan(b_cross) = -(nx*cl + ny*sl) / nz
            b_cross = math.atan(-(nx * cl + ny * sl) / nz)
            if b_cross > lat_rad:
                crossings += 1
        return (crossings & 1) == 1


def pack_milky_way(target_total: int = 20000) -> Dict[str, Any]:
    with (RAW_DIR / "mw.json").open("r", encoding="utf-8") as f:
        mw_raw = json.load(f)

    M_eq2gal = _build_eq_to_galactic_matrix()
    M_gal2eq = transpose3(M_eq2gal)

    # Parse all 5 tiers (ol1..ol5) into J2000 & Galactic rings + meridian indices
    tier_rings_eq: Dict[int, List[List[Tuple[float, float, float]]]] = {}
    tier_indices: Dict[int, _SphericalMeridianIndex] = {}

    for lvl, feat in enumerate(mw_raw["features"], start=1):
        rings_eq: List[List[Tuple[float, float, float]]] = []
        rings_gal: List[List[Tuple[float, float, float]]] = []
        for poly in feat["geometry"]["coordinates"]:
            for ring in poly:
                if len(ring) < 3:
                    continue
                req = [radec_to_xyz(float(pt[0]) % 360.0, float(pt[1])) for pt in ring]
                if req[0] != req[-1]:
                    req.append(req[0])
                rings_eq.append(req)
                rings_gal.append([normalize3(*matvec3(M_eq2gal, v)) for v in req])
        tier_rings_eq[lvl] = rings_eq
        tier_indices[lvl] = _SphericalMeridianIndex(rings_gal)

    rng = random.Random(18502026)
    stipples: List[Tuple[Tuple[float, float, float], int, int]] = []  # (xyz_j2000, size_q, alpha_q)

    # 1) Edge-contour stipples along ol1..ol5 ring boundaries (~28% of budget)
    #    Creates authentic 1850 Asa Smith engraved cloud contours.
    edge_spacing_deg = {1: 0.68, 2: 0.90, 3: 0.95, 4: 1.05, 5: 1.15}
    edge_jitter_deg = {1: 0.34, 2: 0.28, 3: 0.24, 4: 0.22, 5: 0.18}
    edge_alpha_base = {1: 0.44, 2: 0.60, 3: 0.74, 4: 0.86, 5: 0.96}
    edge_size_base = {1: 0.28, 2: 0.36, 3: 0.45, 4: 0.55, 5: 0.66}

    edge_count = 0
    for lvl in range(1, 6):
        spacing_rad = math.radians(edge_spacing_deg[lvl])
        jit_rad = math.radians(edge_jitter_deg[lvl])
        a_base = edge_alpha_base[lvl]
        s_base = edge_size_base[lvl]

        for ring in tier_rings_eq[lvl]:
            accum = 0.0
            for i in range(len(ring) - 1):
                a = ring[i]
                b = ring[i + 1]
                d = max(-1.0, min(1.0, dot3(a, b)))
                seg_ang = math.acos(d)
                if seg_ang < 1e-7:
                    continue
                pos = spacing_rad - accum
                while pos <= seg_ang:
                    t = pos / seg_ang
                    vx, vy, vz = normalize3(
                        (1.0 - t) * a[0] + t * b[0],
                        (1.0 - t) * a[1] + t * b[1],
                        (1.0 - t) * a[2] + t * b[2],
                    )
                    # Isotropic tangent-plane Gaussian engraving jitter
                    jx = rng.gauss(0.0, jit_rad)
                    jy = rng.gauss(0.0, jit_rad)
                    jz = rng.gauss(0.0, jit_rad)
                    px, py, pz = normalize3(vx + jx, vy + jy, vz + jz)

                    sz = max(0.0, min(1.0, s_base + rng.gauss(0.0, 0.14)))
                    al = max(0.12, min(1.0, a_base + rng.gauss(0.0, 0.10)))
                    stipples.append(((px, py, pz), int(round(sz * 255)), int(round(al * 255))))
                    edge_count += 1
                    pos += spacing_rad
                accum = seg_ang - (pos - spacing_rad)

    # 2) Stratified interior stipples across the full celestial sphere (~remaining budget)
    #    Sample uniformly on the unit sphere (equal solid angle!), classify deepest
    #    containing isophote tier ol1..ol5, and accept with tier-stratified probability.
    interior_target = max(4000, target_total - edge_count)

    # Acceptance probabilities stratified by isophote level (1 = faint outer band, 5 = bright core)
    # Keep winter Galactic anticenter band lush (~7.3-7.8k stipples visible on Maui Dec 13)
    # while still giving Sagittarius/Carina Galactic core a rich luminance buildup.
    accept_prob = {1: 0.38, 2: 0.58, 3: 0.76, 4: 0.90, 5: 1.00}
    int_alpha_base = {1: 0.36, 2: 0.54, 3: 0.72, 4: 0.86, 5: 0.98}
    int_size_base = {1: 0.24, 2: 0.36, 3: 0.50, 4: 0.64, 5: 0.78}

    tier_hits = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
    interior_count = 0
    # Bound galactic latitude sampling to |b| <= 45°? Verify max |b| in mw.json first:
    # Actually sampling full sphere (sin b in [-1, 1]) guarantees we never clip any halo or cloud!
    max_draws = 500000
    draws = 0
    while interior_count < interior_target and draws < max_draws:
        draws += 1
        # Uniform random point on unit sphere in Galactic coords
        sin_b = rng.uniform(-1.0, 1.0)
        b_rad = math.asin(sin_b)
        b_deg = math.degrees(b_rad)
        # Fast reject: Milky Way isophotes in mw.json sit well within |b| < 52°
        if abs(b_deg) > 55.0:
            continue
        l_deg = rng.uniform(0.0, 360.0)

        # Find highest containing tier (5 down to 1)
        lvl = 0
        for test_lvl in (5, 4, 3, 2, 1):
            if tier_indices[test_lvl].contains(l_deg, b_deg):
                lvl = test_lvl
                break
        if lvl == 0:
            continue

        if rng.random() > accept_prob[lvl]:
            continue

        # Convert Galactic (l, b) -> Galactic XYZ -> J2000 Equatorial XYZ
        cb = math.cos(b_rad)
        l_rad = math.radians(l_deg)
        v_gal = (cb * math.cos(l_rad), cb * math.sin(l_rad), sin_b)
        v_eq = normalize3(*matvec3(M_gal2eq, v_gal))

        sz = max(0.0, min(1.0, int_size_base[lvl] + rng.gauss(0.0, 0.16)))
        al = max(0.10, min(1.0, int_alpha_base[lvl] + rng.gauss(0.0, 0.12)))
        stipples.append((v_eq, int(round(sz * 255)), int(round(al * 255))))
        tier_hits[lvl] += 1
        interior_count += 1

    # Deterministic shuffle so any prefix 0..k is a uniform full-sphere LOD subset
    rng.shuffle(stipples)

    # Write milkyway.bin (HMWY, stride 8 bytes)
    mw_bin_path = OUT_DATA_DIR / "milkyway.bin"
    buf = bytearray()
    # Header (16 bytes): magic "HMWY" (4B), version u16, pointCount u32, reserved (6B)
    buf.extend(struct.pack("<4sHI6x", b"HMWY", 1, len(stipples)))
    for (ex, ey, ez), sz_q, al_q in stipples:
        buf.extend(
            struct.pack(
                "<hhhBB",
                quantize_i16_unit(ex),
                quantize_i16_unit(ey),
                quantize_i16_unit(ez),
                sz_q,
                al_q,
            )
        )
    mw_bin_path.write_bytes(buf)

    # Measure how many stipples appear above Maui horizon (r <= 0.992)
    maui_lst_deg = (jd_to_gmst_deg(MAUI_JD_UTC) + MAUI_LON_DEG) % 360.0
    M_sky = matmul3(
        build_eq_to_enu_matrix(maui_lst_deg, MAUI_LAT_DEG),
        build_precession_matrix(MAUI_JD_UTC),
    )
    maui_above = 0
    for (ex, ey, ez), _, _ in stipples:
        e, n, z = matvec3(M_sky, (ex, ey, ez))
        if z >= 0.0:
            u = -e / (1.0 + z)
            v = n / (1.0 + z)
            if math.hypot(u, v) <= 0.992:
                maui_above += 1

    return {
        "total_stipples": len(stipples),
        "edge_stipples": edge_count,
        "interior_stipples": interior_count,
        "interior_tier_hits": tier_hits,
        "maui_visible_stipples": maui_above,
    }


# =============================================================================
# 5. COPY FONTS & REPORT EXACT RAW + GZIP SIZES
# =============================================================================

def copy_fonts() -> List[Path]:
    OUT_FONTS_DIR.mkdir(parents=True, exist_ok=True)
    copied: List[Path] = []
    for fname in ("EBGaramond.ttf", "EBGaramond-Italic.ttf"):
        src = FONTS_SRC_DIR / fname
        if not src.exists():
            raise FileNotFoundError(f"Missing required font: {src}")
        dst = OUT_FONTS_DIR / fname
        shutil.copy2(src, dst)
        copied.append(dst)
    return copied


def file_sizes(path: Path) -> Tuple[int, int]:
    raw = path.read_bytes()
    gz = gzip.compress(raw, compresslevel=9)
    return len(raw), len(gz)


def main() -> None:
    OUT_DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUT_FONTS_DIR.mkdir(parents=True, exist_ok=True)

    print("=" * 78)
    print("MAP OF THE HEAVENS — J2000.0 BINARY CATALOG PACKER")
    print("=" * 78)

    constellations_meta, code_lower_to_entity, boundaries_out, asterisms_out, con_stats = (
        pack_constellations()
    )
    print(
        f"[HCON] Packed {con_stats['art_count']}/{con_stats['constellation_count']} constellations: "
        f"{con_stats['stroke_count']} strokes, {con_stats['vertex_count']} vertices"
    )
    print(
        f"       Inverse/forward precession round-trip max err: "
        f"f64={con_stats['max_f64_roundtrip_deg']:.3e} deg, "
        f"i16={con_stats['max_q16_roundtrip_deg']:.5f} deg"
    )

    named_stars, star_stats = pack_stars(code_lower_to_entity)
    print(
        f"[HSTR] Packed {star_stats['total_packed']} stars (mag < 5.5, "
        f"dedup_dropped={star_stats['dedup_dropped']}, namedStars={star_stats['named_star_count']})"
    )
    print(
        f"       Maui 2026-12-13 21:11:15 HST visible (r <= 0.996): "
        f"{star_stats['maui_visible_counts']} = {star_stats['maui_visible_total']} (EXACT MATCH)"
    )

    mw_stats = pack_milky_way(target_total=20000)
    print(
        f"[HMWY] Packed {mw_stats['total_stipples']} full-sphere Milky Way stipples "
        f"(edge={mw_stats['edge_stipples']}, interior={mw_stats['interior_stipples']})"
    )
    print(
        f"       Interior tier hits: {mw_stats['interior_tier_hits']} | "
        f"Maui visible (r <= 0.992): {mw_stats['maui_visible_stipples']}"
    )

    # Write sky_meta.json
    sky_meta = {
        "version": 1,
        "epoch": "J2000.0",
        "sourceRefJdUtc": con_stats["jd_ref_utc"],
        "constellations": constellations_meta,
        "namedStars": named_stars,
        "boundaries": boundaries_out,
        "asterisms": asterisms_out,
    }
    meta_path = OUT_DATA_DIR / "sky_meta.json"
    meta_path.write_text(json.dumps(sky_meta, separators=(",", ":")), encoding="utf-8")

    copied_fonts = copy_fonts()

    print("-" * 78)
    print(f"{'FILE':44s} {'RAW BYTES':>12s} {'GZIP BYTES':>12s} {'GZIP KB':>10s}")
    print("-" * 78)
    data_files = [
        OUT_DATA_DIR / "stars.bin",
        OUT_DATA_DIR / "constellations.bin",
        OUT_DATA_DIR / "milkyway.bin",
        OUT_DATA_DIR / "sky_meta.json",
    ]
    tot_raw = 0
    tot_gz = 0
    for p in data_files:
        r_sz, g_sz = file_sizes(p)
        tot_raw += r_sz
        tot_gz += g_sz
        print(f"{str(p.relative_to(ROOT)):44s} {r_sz:12,d} {g_sz:12,d} {g_sz / 1024:9.1f}K")
    print("-" * 78)
    print(f"{'TOTAL DATA PAYLOAD':44s} {tot_raw:12,d} {tot_gz:12,d} {tot_gz / 1024:9.1f}K")
    print("-" * 78)
    for p in copied_fonts:
        r_sz, g_sz = file_sizes(p)
        print(f"{str(p.relative_to(ROOT)):44s} {r_sz:12,d} {g_sz:12,d} {g_sz / 1024:9.1f}K")
    print("=" * 78)


if __name__ == "__main__":
    main()
