#!/usr/bin/env python3
"""
Full-Night Sunset-to-Sunrise Spherical Ephemeris & 540-Frame Timeline Compiler
for the 18-second (540 frames @ 30fps) Maui 3D Relief Celestial Animation.

Reuses verified JPL-accurate ephemeris & precession math from `scripts/celestial_ephemeris.py`.

Exact Closed-Form Blender Geometry Nodes Projection (J2026 equatorial unit vector -> disc):
  Given star/curve unit vector e = (ex, ey, ez) at J2026 midpoint epoch `jd_ref_utc`,
  observer latitude phi = radians(lat_deg), and frame Local Sidereal Time theta = radians(lst_deg):
      hx    = ex * cos(theta) + ey * sin(theta)
      hy    = ex * sin(theta) - ey * cos(theta)
      z_hor = ez * sin(phi)   + hx * cos(phi)
      u     = hy / (1.0 + z_hor)                          # East = -u (LEFT), West = +u (RIGHT)
      v     = (ez * cos(phi) - hx * sin(phi)) / (1.0 + z_hor)  # North = +v (TOP), South = -v (BOTTOM)
      r     = hypot(u, v)                                 # r <= 1.0  <=>  z_hor >= 0.0 (above horizon)

Matches `ra_dec_to_disc()` to < 1e-12 precision with zero atan2/asin/tan nodes!
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.ops import unary_union

# Import verified ephemeris & projection primitives from celestial_ephemeris.py
_SCRIPT_DIR = Path(__file__).resolve().parent
if str(_SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPT_DIR))

from celestial_ephemeris import (  # noqa: E402
    _deg_to_dms,
    _deg_to_hms,
    _radec_to_unit_vec,
    _unit_vec_to_radec,
    alt_az_to_disc,
    compute_delta_t_sec,
    compute_solar_system,
    datetime_to_jd,
    densify_spherical_ring,
    jd_to_gmst_deg,
    mag_to_tier,
    mean_obliquity_deg,
    parse_tz_offset,
    precess_j2000_to_date,
    ra_dec_to_alt_az,
    ra_dec_to_disc,
)


# =============================================================================
# 1. CLOSED-FORM EQUATORIAL UNIT-VECTOR PROJECTION (Matches Blender GN 1:1)
# =============================================================================

def project_equatorial_vecs_to_disc(
    vecs: np.ndarray,
    lst_deg: float,
    lat_deg: float,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Vectorized closed-form stereographic projection matching Blender Geometry Nodes 1:1.
    vecs: shape (N, 3) of J2026 equatorial unit vectors [ex, ey, ez].
    Returns (u, v, r, z_hor) each shape (N,).
    """
    th = math.radians(lst_deg)
    ph = math.radians(lat_deg)
    ct, st = math.cos(th), math.sin(th)
    cp, sp = math.cos(ph), math.sin(ph)

    ex = vecs[:, 0]
    ey = vecs[:, 1]
    ez = vecs[:, 2]

    hx = ex * ct + ey * st
    hy = ex * st - ey * ct
    z_hor = ez * sp + hx * cp
    denom = np.maximum(1e-6, 1.0 + z_hor)
    u = hy / denom
    v = (ez * cp - hx * sp) / denom
    r = np.hypot(u, v)
    return u, v, r, z_hor


def _make_time_state_from_utc(dt_utc: datetime, tz_delta: timedelta, lon_deg: float) -> Dict[str, Any]:
    dt_utc = dt_utc.astimezone(timezone.utc)
    dt_local = dt_utc.astimezone(timezone(tz_delta))
    jd_utc = datetime_to_jd(dt_utc)
    jd_tt = jd_utc + compute_delta_t_sec(jd_utc) / 86400.0
    gmst_deg = jd_to_gmst_deg(jd_utc)
    lst_deg = (gmst_deg + lon_deg) % 360.0
    return {
        "dt_utc": dt_utc,
        "dt_local": dt_local,
        "datetime_utc": dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "datetime_local": dt_local.isoformat(),
        "jd_utc": jd_utc,
        "jd_tt": jd_tt,
        "gmst_deg": gmst_deg,
        "lst_deg": lst_deg,
        "obliquity_deg": mean_obliquity_deg(jd_tt),
    }


def _format_hst_label(dt_local: datetime, tz_name: str = "HST") -> str:
    mon = dt_local.strftime("%b").upper()
    day = dt_local.day
    hr24 = dt_local.hour
    ampm = "AM" if hr24 < 12 else "PM"
    hr12 = hr24 % 12 or 12
    return f"{mon} {day} · {hr12}:{dt_local.minute:02d} {ampm} {tz_name}"


def _format_lst_hm(lst_deg: float) -> str:
    hrs = (lst_deg % 360.0) / 15.0
    h = int(hrs)
    m = int(round((hrs - h) * 60.0))
    if m == 60:
        h = (h + 1) % 24
        m = 0
    return f"{h:02d}h {m:02d}m"


# =============================================================================
# 2. EXACT SUNSET / SUNRISE & PLANETARY RISE / SET / CULMINATION SOLVER
# =============================================================================

def _body_alt_at(body_name: str, dt_utc: datetime, tz_delta: timedelta, lat_deg: float, lon_deg: float) -> float:
    ts = _make_time_state_from_utc(dt_utc, tz_delta, lon_deg)
    bodies = compute_solar_system(ts, lat_deg)
    for b in bodies:
        if b["name"] == body_name:
            return float(b["alt_deg"])
    raise KeyError(body_name)


def _bisect_altitude_crossing(
    body_name: str,
    t_lo: datetime,
    t_hi: datetime,
    target_alt: float,
    tz_delta: timedelta,
    lat_deg: float,
    lon_deg: float,
    rising: bool,
) -> datetime:
    """Binary-search exact UTC instant when body crosses target_alt (precision < 0.2s)."""
    lo, hi = t_lo, t_hi
    for _ in range(28):
        mid = lo + (hi - lo) * 0.5
        alt = _body_alt_at(body_name, mid, tz_delta, lat_deg, lon_deg)
        if rising:
            if alt < target_alt:
                lo = mid
            else:
                hi = mid
        else:
            if alt > target_alt:
                lo = mid
            else:
                hi = mid
    return lo + (hi - lo) * 0.5


def solve_sunset_sunrise_and_events(
    date_str: str,
    tz_offset_str: str,
    lat_deg: float,
    lon_deg: float,
    tz_name: str = "HST",
) -> Tuple[datetime, datetime, Dict[str, Any]]:
    """
    Find exact Sunset on `date_str` and Sunrise on `date_str + 1 day` (apparent solar
    altitude = -0.833°, upper limb + 34' standard refraction), plus all planetary &
    lunar rise/set/culmination events during the night.
    """
    tz_delta = parse_tz_offset(tz_offset_str)
    tz_info = timezone(tz_delta)
    noon_local = datetime.strptime(f"{date_str} 12:00:00", "%Y-%m-%d %H:%M:%S").replace(tzinfo=tz_info)
    noon_utc = noon_local.astimezone(timezone.utc)

    # Scan every 10 min from noon to next noon to bracket Sunset (-0.833 desc) & Sunrise (-0.833 asc)
    target_sun = -0.833
    sunset_utc: Optional[datetime] = None
    sunrise_utc: Optional[datetime] = None

    prev_t = noon_utc
    prev_alt = _body_alt_at("Sun", prev_t, tz_delta, lat_deg, lon_deg)
    for step in range(1, 145):
        cur_t = noon_utc + timedelta(minutes=10 * step)
        cur_alt = _body_alt_at("Sun", cur_t, tz_delta, lat_deg, lon_deg)
        if sunset_utc is None and prev_alt >= target_sun > cur_alt:
            sunset_utc = _bisect_altitude_crossing("Sun", prev_t, cur_t, target_sun, tz_delta, lat_deg, lon_deg, rising=False)
        elif sunset_utc is not None and sunrise_utc is None and prev_alt <= target_sun < cur_alt:
            sunrise_utc = _bisect_altitude_crossing("Sun", prev_t, cur_t, target_sun, tz_delta, lat_deg, lon_deg, rising=True)
            break
        prev_t, prev_alt = cur_t, cur_alt

    if sunset_utc is None or sunrise_utc is None:
        raise RuntimeError("Could not bracket sunset/sunrise for given location & date.")

    # Scan planetary/lunar events every 10 min across [sunset_utc, sunrise_utc]
    events: List[Dict[str, Any]] = []
    event_bodies = ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    n_scan = int(math.ceil((sunrise_utc - sunset_utc).total_seconds() / 600.0))
    scan_times = [sunset_utc + timedelta(seconds=(sunrise_utc - sunset_utc).total_seconds() * k / n_scan) for k in range(n_scan + 1)]

    # Precompute body tables along scan_times
    body_series: Dict[str, List[Tuple[datetime, float, float]]] = {b: [] for b in event_bodies}
    for t in scan_times:
        ts = _make_time_state_from_utc(t, tz_delta, lon_deg)
        sol = compute_solar_system(ts, lat_deg)
        by_name = {p["name"]: p for p in sol}
        for b in event_bodies:
            p = by_name[b]
            body_series[b].append((t, float(p["alt_deg"]), float(p["az_deg"])))

    for b in event_bodies:
        series = body_series[b]
        # Moon rise/set uses -0.833° (upper limb + 34' standard refraction);
        # planets use -0.5667° (-34' standard atmospheric refraction at horizon)
        alt_thr = -0.833 if b == "Moon" else -0.5667
        for i in range(len(series) - 1):
            t0, a0, _ = series[i]
            t1, a1, _ = series[i + 1]
            if a0 < alt_thr <= a1:
                tc = _bisect_altitude_crossing(b, t0, t1, alt_thr, tz_delta, lat_deg, lon_deg, rising=True)
                ts_c = _make_time_state_from_utc(tc, tz_delta, lon_deg)
                p_c = next(p for p in compute_solar_system(ts_c, lat_deg) if p["name"] == b)
                events.append({
                    "body": b,
                    "event": "rise",
                    "utc_iso": tc.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "hst_label": _format_hst_label(tc.astimezone(tz_info), tz_name),
                    "az_deg": round(p_c["az_deg"], 2),
                    "alt_deg": alt_thr,
                    "mag": p_c["mag"],
                })
            elif a0 >= alt_thr > a1:
                tc = _bisect_altitude_crossing(b, t0, t1, alt_thr, tz_delta, lat_deg, lon_deg, rising=False)
                ts_c = _make_time_state_from_utc(tc, tz_delta, lon_deg)
                p_c = next(p for p in compute_solar_system(ts_c, lat_deg) if p["name"] == b)
                events.append({
                    "body": b,
                    "event": "set",
                    "utc_iso": tc.strftime("%Y-%m-%dT%H:%M:%SZ"),
                    "hst_label": _format_hst_label(tc.astimezone(tz_info), tz_name),
                    "az_deg": round(p_c["az_deg"], 2),
                    "alt_deg": alt_thr,
                    "mag": p_c["mag"],
                })

        # Peak culmination if strictly interior local maximum > 15°
        best_i = max(range(len(series)), key=lambda idx: series[idx][1])
        if 0 < best_i < len(series) - 1 and series[best_i][1] > 15.0:
            # Refine peak by golden-section search in [best_i-1, best_i+1]
            a_t, b_t = series[best_i - 1][0], series[best_i + 1][0]
            for _ in range(18):
                dt_s = (b_t - a_t).total_seconds()
                m1 = a_t + timedelta(seconds=dt_s * 0.381966)
                m2 = a_t + timedelta(seconds=dt_s * 0.618034)
                if _body_alt_at(b, m1, tz_delta, lat_deg, lon_deg) < _body_alt_at(b, m2, tz_delta, lat_deg, lon_deg):
                    a_t = m1
                else:
                    b_t = m2
            tp = a_t + (b_t - a_t) * 0.5
            ts_p = _make_time_state_from_utc(tp, tz_delta, lon_deg)
            p_p = next(p for p in compute_solar_system(ts_p, lat_deg) if p["name"] == b)
            events.append({
                "body": b,
                "event": "culmination",
                "utc_iso": tp.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "hst_label": _format_hst_label(tp.astimezone(tz_info), tz_name),
                "az_deg": round(p_p["az_deg"], 2),
                "alt_deg": round(p_p["alt_deg"], 2),
                "mag": p_p["mag"],
            })

    events.sort(key=lambda e: e["utc_iso"])

    # Also compute twilight transition timestamps (civil -6°, nautical -12°, astronomical -18°).
    # Verify actual crossing across [sunset_utc, sunrise_utc] so high-latitude summers where
    # twilight persists all night return None cleanly instead of fabricating sunset + 2h!
    sun_night_series: List[Tuple[datetime, float]] = [
        (t, _body_alt_at("Sun", t, tz_delta, lat_deg, lon_deg)) for t in scan_times
    ]
    twilight: Dict[str, Optional[str]] = {}
    for label, alt_thr in [("civil_dusk", -6.0), ("nautical_dusk", -12.0), ("astronomical_dusk", -18.0)]:
        crossed: Optional[str] = None
        for i in range(len(sun_night_series) - 1):
            t0, a0 = sun_night_series[i]
            t1, a1 = sun_night_series[i + 1]
            if a0 >= alt_thr > a1:
                t_c = _bisect_altitude_crossing("Sun", t0, t1, alt_thr, tz_delta, lat_deg, lon_deg, rising=False)
                crossed = t_c.strftime("%Y-%m-%dT%H:%M:%SZ")
                break
        twilight[label] = crossed
    for label, alt_thr in [("astronomical_dawn", -18.0), ("nautical_dawn", -12.0), ("civil_dawn", -6.0)]:
        crossed = None
        for i in range(len(sun_night_series) - 2, -1, -1):
            t0, a0 = sun_night_series[i]
            t1, a1 = sun_night_series[i + 1]
            if a0 <= alt_thr < a1:
                t_c = _bisect_altitude_crossing("Sun", t0, t1, alt_thr, tz_delta, lat_deg, lon_deg, rising=True)
                crossed = t_c.strftime("%Y-%m-%dT%H:%M:%SZ")
                break
        twilight[label] = crossed

    return sunset_utc, sunrise_utc, {"planetary_events": events, "twilight_utc": twilight}


# =============================================================================
# 3. FULL-NIGHT MAX-ALTITUDE HELPER (Exact Analytical Over Swept LST Arc)
# =============================================================================

def max_alt_over_lst_arc(
    ra_deg: float,
    dec_deg: float,
    lst_start_deg: float,
    lst_span_deg: float,
    lat_deg: float,
) -> float:
    """
    Exact maximum altitude (degrees) reached by equatorial (ra_deg, dec_deg)
    as LST increases monotonically from lst_start_deg by lst_span_deg (> 0).
    """
    # Check if RA falls inside the swept LST arc [lst_start, lst_start + lst_span]
    delta = (ra_deg - lst_start_deg) % 360.0
    if delta <= lst_span_deg:
        # Upper culmination occurs during the night!
        return 90.0 - abs(lat_deg - dec_deg)
    a1, _ = ra_dec_to_alt_az(ra_deg, dec_deg, lst_start_deg, lat_deg)
    a2, _ = ra_dec_to_alt_az(ra_deg, dec_deg, (lst_start_deg + lst_span_deg) % 360.0, lat_deg)
    return max(a1, a2)


# =============================================================================
# 4. FULL-NIGHT DEDUPLICATED SPHERICAL STAR CATALOG (`stars_sphere`)
# =============================================================================

def build_full_night_stars(
    hyg_path: Path,
    jd_ref_utc: float,
    lst_start_deg: float,
    lst_span_deg: float,
    lat_deg: float,
    mag_limit: float = 6.0,
    min_max_alt_deg: float = -5.0,
    dedup_arcsec: float = 60.0,
) -> Tuple[List[Dict[str, Any]], np.ndarray, np.ndarray, int]:
    """
    Build deduplicated full-night J2026 spherical star catalog (id < 118000,
    min angular sep >= 60", strict half-open magnitude tiers <1.5..<5.5 + 6th 5.5..6.0)
    for every star reaching max_alt > min_max_alt_deg between Sunset and Sunrise.
    """
    candidates: List[Tuple[float, Tuple[float, float, float], Dict[str, Any]]] = []

    with hyg_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            row_id = int(row["id"])
            if row_id == 0 or row["proper"] == "Sol" or row_id >= 118000:
                continue
            try:
                mag = float(row["mag"])
            except (ValueError, TypeError):
                continue
            if mag > mag_limit:
                continue

            ra_j2000 = float(row["ra"]) * 15.0
            dec_j2000 = float(row["dec"])
            ra_d, dec_d = precess_j2000_to_date(ra_j2000, dec_j2000, jd_ref_utc)

            m_alt = max_alt_over_lst_arc(ra_d, dec_d, lst_start_deg, lst_span_deg, lat_deg)
            if m_alt <= min_max_alt_deg:
                continue

            ex, ey, ez = _radec_to_unit_vec(ra_d, dec_d)
            hip_str = row["hip"].strip()
            tier = mag_to_tier(mag)

            ci_val: Optional[float] = None
            if row.get("ci"):
                try:
                    ci_val = round(float(row["ci"]), 3)
                except ValueError:
                    ci_val = None

            candidates.append(
                (
                    mag,
                    (ex, ey, ez),
                    {
                        "id": row_id,
                        "hip": int(hip_str) if hip_str else None,
                        "proper": row["proper"].strip(),
                        "bayer": row.get("bayer", "").strip(),
                        "con": row.get("con", "").strip(),
                        "ra_deg": round(ra_d, 5),
                        "dec_deg": round(dec_d, 5),
                        "ex": round(ex, 6),
                        "ey": round(ey, 6),
                        "ez": round(ez, 6),
                        "mag": round(mag, 3),
                        "mag_class": tier,
                        "tier": tier,
                        "bv": ci_val,
                        "max_alt_deg": round(m_alt, 2),
                    },
                )
            )

    # Sort brightest first and deduplicate any fainter star within < 60"
    candidates.sort(key=lambda x: x[0])
    cos_thresh = math.cos(math.radians(dedup_arcsec / 3600.0))
    cell = math.radians(dedup_arcsec / 3600.0) * 2.0
    buckets: Dict[Tuple[int, int, int], List[Tuple[float, float, float]]] = {}

    stars_out: List[Dict[str, Any]] = []
    vecs_list: List[Tuple[float, float, float]] = []
    tiers_list: List[int] = []
    dedup_dropped = 0

    for _mag, uvec, sdict in candidates:
        vx, vy, vz = uvec
        bx, by, bz = int(math.floor(vx / cell)), int(math.floor(vy / cell)), int(math.floor(vz / cell))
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
        stars_out.append(sdict)
        vecs_list.append(uvec)
        tiers_list.append(sdict["mag_class"])

    return stars_out, np.array(vecs_list, dtype=np.float64), np.array(tiers_list, dtype=np.int32), dedup_dropped


# =============================================================================
# 5. FULL-SPHERE CELESTIAL GEOMETRY (Ecliptic, Equator, Graticule, IAU, Milky Way)
# =============================================================================

def build_sphere_great_circles_and_graticule(
    obliquity_deg: float,
    lst_start_deg: float,
    lst_span_deg: float,
    lat_deg: float,
) -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any]]:
    """
    Build full-360° Ecliptic & Equator (polylines + 2.5° alternating checkered bars +
    15° ticks with sphere tangents) and RA/Dec graticule as J2026 [ex, ey, ez].
    """
    eps = math.radians(obliquity_deg)
    ce, se = math.cos(eps), math.sin(eps)

    def _ecl_vec(lam_deg: float) -> Tuple[float, float, float]:
        lam = math.radians(lam_deg)
        return math.cos(lam), math.sin(lam) * ce, math.sin(lam) * se

    def _eq_vec(ra_deg: float) -> Tuple[float, float, float]:
        r = math.radians(ra_deg)
        return math.cos(r), math.sin(r), 0.0

    def _build_circle(vec_fn, bar_deg: float = 2.5, sub_steps: int = 5) -> Dict[str, Any]:
        polyline = []
        for k in range(721):
            deg = k * 0.5
            x, y, z = vec_fn(deg)
            polyline.append([round(x, 6), round(y, 6), round(z, 6), deg])

        bars = []
        n_bars = int(round(360.0 / bar_deg))
        for b_idx in range(n_bars):
            d0 = b_idx * bar_deg
            pts = []
            for s in range(sub_steps + 1):
                x, y, z = vec_fn(d0 + bar_deg * (s / sub_steps))
                pts.append([round(x, 6), round(y, 6), round(z, 6)])
            bars.append({
                "bar_index": b_idx,
                "parity": b_idx % 2,
                "deg_start": round(d0, 2),
                "deg_end": round(d0 + bar_deg, 2),
                "pts": pts,
            })

        ticks = []
        for deg in range(0, 360, 15):
            x, y, z = vec_fn(float(deg))
            x2, y2, z2 = vec_fn(float(deg) + 0.5)
            x1, y1, z1 = vec_fn(float(deg) - 0.5)
            tx, ty, tz = x2 - x1, y2 - y1, z2 - z1
            tn = max(1e-12, math.sqrt(tx * tx + ty * ty + tz * tz))
            ticks.append({
                "deg": deg,
                "ex": round(x, 6),
                "ey": round(y, 6),
                "ez": round(z, 6),
                "tx": round(tx / tn, 6),
                "ty": round(ty / tn, 6),
                "tz": round(tz / tn, 6),
            })
        return {"polyline": polyline, "bars": bars, "ticks": ticks}

    ecliptic_sphere = _build_circle(_ecl_vec, bar_deg=2.5, sub_steps=5)
    equator_sphere = _build_circle(_eq_vec, bar_deg=2.5, sub_steps=5)

    # Graticule: RA meridians every 15° (Dec -70°..+80° every 2°) & Dec parallels every 15° (-60°..+75°)
    ra_lines = []
    for ra_deg in range(0, 360, 15):
        pts = []
        any_up = False
        for dec_deg in range(-70, 81, 2):
            if max_alt_over_lst_arc(float(ra_deg), float(dec_deg), lst_start_deg, lst_span_deg, lat_deg) > -5.0:
                any_up = True
            ex, ey, ez = _radec_to_unit_vec(float(ra_deg), float(dec_deg))
            pts.append([round(ex, 6), round(ey, 6), round(ez, 6)])
        if any_up:
            ra_lines.append({"ra_deg": ra_deg, "pts": pts})

    dec_circles = []
    for dec_deg in (-60, -45, -30, -15, 15, 30, 45, 60, 75):
        # Skip dec parallels that never reach > -5° (for lat 20.8°, min reachable dec is -69.2°)
        if 90.0 - abs(lat_deg - dec_deg) <= -5.0:
            continue
        pts = []
        for ra_deg in range(0, 361, 2):
            ex, ey, ez = _radec_to_unit_vec(float(ra_deg), float(dec_deg))
            pts.append([round(ex, 6), round(ey, 6), round(ez, 6)])
        dec_circles.append({"dec_deg": dec_deg, "pts": pts})

    graticule_sphere = {"ra_lines": ra_lines, "dec_circles": dec_circles}
    return ecliptic_sphere, equator_sphere, graticule_sphere


def build_sphere_milky_way_stipples(
    mw_path: Path,
    jd_ref_utc: float,
    lst_start_deg: float,
    lst_span_deg: float,
    lat_deg: float,
    target_stipples: int = 15500,
) -> List[List[float]]:
    """
    Sample ~15,500 organic Asa Smith Milky Way stipple points `[ex, ey, ez, size_weight]`
    across the FULL celestial sphere for all Milky Way regions reaching `max_alt > -5°`
    during tonight's Sunset-to-Sunrise arc.

    Uses isotropic equal-area spherical sampling (uniform in sin(dec) & RA) plus crisp
    spherical contour-rim stipples along ol1..ol5 edges — zero polar bunching!
    """
    with mw_path.open("r", encoding="utf-8") as f:
        mw_data = json.load(f)

    # Minimum declination that can ever reach alt > -5° at observer latitude:
    min_dec_reach = lat_deg - 95.0  # For Maui (20.8° N), min_dec ≈ -74.2°

    # Build Shapely polygons in wrapped lon [-180, 180] x lat [-90, 90] for fast point-in-polygon
    # Split polygons crossing the ±180° seam cleanly via dual-shift test
    tier_polys: List[Tuple[int, Any, List[List[Tuple[float, float]]]]] = []
    for idx, feat in enumerate(mw_data["features"], start=1):
        polys_lonlat: List[Polygon] = []
        raw_rings: List[List[Tuple[float, float]]] = []
        for poly_rings in feat["geometry"]["coordinates"]:
            if not poly_rings:
                continue
            # d3-celestial mw.json stores detached Milky Way islands as sibling rings in poly_rings
            # (not polygon holes), so treat each ring as its own exterior island ring.
            for ring in poly_rings:
                pts = [(float(p[0]), float(p[1])) for p in ring]
                if len(pts) < 4:
                    continue
                raw_rings.append(pts)
                try:
                    g = Polygon(pts)
                    if not g.is_valid:
                        g = g.buffer(0)
                    if not g.is_empty:
                        polys_lonlat.append(g)
                except Exception:
                    continue
        if polys_lonlat:
            merged = unary_union(polys_lonlat)
            if not merged.is_valid:
                merged = merged.buffer(0)
            tier_polys.append((idx, merged, raw_rings))

    rng = np.random.default_rng(20261213)
    stipples: List[List[float]] = []

    weight_by_level = {1: 0.55, 2: 0.72, 3: 0.85, 4: 0.95, 5: 1.0}
    edge_step_deg = {1: 0.95, 2: 1.05, 3: 1.15, 4: 1.25, 5: 1.40}

    # 1) Crisp Asa Smith contour-edge stipple dots (~32% of budget) along spherical arc length
    for level, _geom, rings in tier_polys:
        step_deg = edge_step_deg.get(level, 1.1)
        w = weight_by_level.get(level, 0.75)
        for ring in rings:
            accum = 0.0
            for i in range(len(ring) - 1):
                lon1, lat1 = ring[i]
                lon2, lat2 = ring[i + 1]
                # Skip antimeridian wrap jumps in raw GeoJSON
                if abs(lon2 - lon1) > 120.0:
                    continue
                if max(lat1, lat2) < min_dec_reach:
                    continue
                v1 = _radec_to_unit_vec(lon1 % 360.0, lat1)
                v2 = _radec_to_unit_vec(lon2 % 360.0, lat2)
                dot = max(-1.0, min(1.0, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]))
                ang = math.degrees(math.acos(dot))
                if ang < 1e-5:
                    continue
                pos = step_deg - accum
                while pos <= ang:
                    t = pos / ang
                    vx = (1.0 - t) * v1[0] + t * v2[0]
                    vy = (1.0 - t) * v1[1] + t * v2[1]
                    vz = (1.0 - t) * v1[2] + t * v2[2]
                    ra0, dec0 = _unit_vec_to_radec(vx, vy, vz)
                    ra_d, dec_d = precess_j2000_to_date(ra0, dec0, jd_ref_utc)
                    if max_alt_over_lst_arc(ra_d, dec_d, lst_start_deg, lst_span_deg, lat_deg) > -5.0:
                        # Subtle organic isotropic jitter (~0.18° on sphere)
                        ra_j = (ra_d + float(rng.normal(0.0, 0.18)) / max(0.2, math.cos(math.radians(dec_d)))) % 360.0
                        dec_j = max(-89.5, min(89.5, dec_d + float(rng.normal(0.0, 0.18))))
                        ex, ey, ez = _radec_to_unit_vec(ra_j, dec_j)
                        stipples.append([round(ex, 6), round(ey, 6), round(ez, 6), round(w, 2)])
                    pos += step_deg
                accum = (accum + ang) % step_deg

    # 2) Equal-area isotropic interior stipples across all 5 tiers (~remaining budget)
    remaining = max(3000, target_stipples - len(stipples))
    from shapely import contains_xy

    # Generate a large pool of equal-area spherical points (uniform in sin(dec), lon in [-180, 180])
    sin_min = math.sin(math.radians(max(-89.9, min_dec_reach)))
    pool_n = 280000
    lons_pool = rng.uniform(-180.0, 180.0, size=pool_n)
    sin_decs = rng.uniform(sin_min, 1.0, size=pool_n)
    decs_pool = np.degrees(np.arcsin(sin_decs))

    # Filter pool to points that reach max_alt > -5° tonight (vectorized fast check!)
    ras_pool = lons_pool % 360.0
    # Quick conservative pre-filter on J2000 (precession is ~0.37° so use -6° margin, refine exact after)
    delta_arc = (ras_pool - lst_start_deg) % 360.0
    in_culm = delta_arc <= lst_span_deg
    alt_culm = 90.0 - np.abs(lat_deg - decs_pool)

    ph = math.radians(lat_deg)
    sp, cp = math.sin(ph), math.cos(ph)
    dec_r = np.radians(decs_pool)
    sd, cd = np.sin(dec_r), np.cos(dec_r)
    ha1 = np.radians((lst_start_deg - ras_pool) % 360.0)
    ha2 = np.radians(((lst_start_deg + lst_span_deg) - ras_pool) % 360.0)
    alt1 = np.degrees(np.arcsin(np.clip(sd * sp + cd * cp * np.cos(ha1), -1.0, 1.0)))
    alt2 = np.degrees(np.arcsin(np.clip(sd * sp + cd * cp * np.cos(ha2), -1.0, 1.0)))
    max_alt_pool = np.where(in_culm, alt_culm, np.maximum(alt1, alt2))
    keep_mask = max_alt_pool > -5.5
    lons_v = lons_pool[keep_mask]
    decs_v = decs_pool[keep_mask]

    # Classify each valid pool point by tier containment
    density_mult = {1: 1.0, 2: 1.6, 3: 2.3, 4: 3.1, 5: 4.0}
    tier_hits: List[Tuple[int, np.ndarray, np.ndarray]] = []
    total_weighted = 0.0
    for level, geom, _rings in tier_polys:
        m = contains_xy(geom, lons_v, decs_v)
        cnt = int(np.sum(m))
        if cnt > 0:
            tier_hits.append((level, lons_v[m], decs_v[m]))
            total_weighted += cnt * density_mult.get(level, 1.0)

    if total_weighted > 0:
        for level, lx, dx in tier_hits:
            share = (len(lx) * density_mult.get(level, 1.0)) / total_weighted
            n_take = min(len(lx), int(round(remaining * share)))
            if n_take <= 0:
                continue
            idx_sel = rng.choice(len(lx), size=n_take, replace=False)
            w_base = weight_by_level.get(level, 0.7)
            ws = np.clip(w_base + rng.normal(0.0, 0.12, size=n_take), 0.35, 1.0)
            for k, ii in enumerate(idx_sel):
                ra_d, dec_d = precess_j2000_to_date(float(lx[ii]) % 360.0, float(dx[ii]), jd_ref_utc)
                if max_alt_over_lst_arc(ra_d, dec_d, lst_start_deg, lst_span_deg, lat_deg) > -5.0:
                    ex, ey, ez = _radec_to_unit_vec(ra_d, dec_d)
                    stipples.append([round(ex, 6), round(ey, 6), round(ez, 6), round(float(ws[k]), 2)])

    return stipples


def build_sphere_constellations_and_bounds(
    raw_dir: Path,
    stars_sphere: List[Dict[str, Any]],
    jd_ref_utc: float,
    lst_start_deg: float,
    lst_span_deg: float,
    lat_deg: float,
    frame_lsts: List[float],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Build:
      - `iau_bounds_sphere`: full-sphere J2026 [ex, ey, ez] IAU boundaries for all
        constellations rising above -5° during the night.
      - `night_constellations`: complete ranked list of ALL constellations visible
        at any point during the night, with peak altitude, active frame window,
        peak disc (u, v), star count, and prominence!
    """
    with (raw_dir / "constellations.json").open("r", encoding="utf-8") as f:
        cons_meta = json.load(f)
    with (raw_dir / "constellations.bounds.json").open("r", encoding="utf-8") as f:
        cons_bounds = json.load(f)
    with (raw_dir / "constellations.lines.json").open("r", encoding="utf-8") as f:
        cons_lines = json.load(f)

    # Star stats by IAU code
    stars_by_con: Dict[str, List[Dict[str, Any]]] = {}
    for st in stars_sphere:
        c = st["con"]
        if c:
            stars_by_con.setdefault(c, []).append(st)

    # 1. IAU boundaries
    iau_bounds_out: List[Dict[str, Any]] = []
    max_bound_alt_by_key: Dict[str, float] = {}
    ser_seen = 0
    for feat in cons_bounds["features"]:
        cid = feat["id"]
        if cid == "Ser":
            ser_seen += 1
            key = "SerCap" if ser_seen == 1 else "SerCau"
        else:
            key = cid
        rings = feat["geometry"]["coordinates"]
        outer = rings[0] if feat["geometry"]["type"] == "Polygon" else rings[0][0]
        dens = densify_spherical_ring(outer, max_deg=2.0)

        pts_vec: List[List[float]] = []
        best_alt = -90.0
        for ra0, dec0 in dens:
            ra_d, dec_d = precess_j2000_to_date(ra0, dec0, jd_ref_utc)
            m_alt = max_alt_over_lst_arc(ra_d, dec_d, lst_start_deg, lst_span_deg, lat_deg)
            if m_alt > best_alt:
                best_alt = m_alt
            ex, ey, ez = _radec_to_unit_vec(ra_d, dec_d)
            pts_vec.append([round(ex, 6), round(ey, 6), round(ez, 6)])

        max_bound_alt_by_key[key] = best_alt
        if best_alt > -5.0:
            iau_bounds_out.append({"con": cid, "key": key, "pts": pts_vec})

    # 2. Night constellations summary across all 540 frames
    lst_arr = np.array(frame_lsts, dtype=np.float64)
    n_frames = len(frame_lsts)
    night_cons: List[Dict[str, Any]] = []
    ser_seen = 0

    for feat in cons_meta["features"]:
        cid = feat["id"]
        props = feat["properties"]
        name = props.get("name", cid)
        if cid == "Ser":
            ser_seen += 1
            key = "SerCap" if ser_seen == 1 else "SerCau"
        else:
            key = cid

        lon_c, lat_c = feat["geometry"]["coordinates"]
        ra_c, dec_c = precess_j2000_to_date(lon_c % 360.0, float(lat_c), jd_ref_utc)
        ex_c, ey_c, ez_c = _radec_to_unit_vec(ra_c, dec_c)

        # Evaluate centroid altitude across all frames
        alts = np.array([ra_dec_to_alt_az(ra_c, dec_c, float(l), lat_deg)[0] for l in lst_arr])
        peak_idx = int(np.argmax(alts))
        peak_alt = float(alts[peak_idx])
        peak_u, peak_v, _, _ = ra_dec_to_disc(ra_c, dec_c, float(lst_arr[peak_idx]), lat_deg)

        above_0 = np.where(alts >= 0.0)[0]
        above_8 = np.where(alts >= 8.0)[0]
        frames_above_0 = int(len(above_0))
        frames_above_8 = int(len(above_8))

        con_stars = stars_by_con.get(cid, [])
        bright_stars = [s for s in con_stars if s["mag"] < 5.5]
        max_star_alt = max((s["max_alt_deg"] for s in bright_stars), default=-90.0)
        brightest_mag = min((s["mag"] for s in bright_stars), default=6.5)

        # Include if centroid reaches >= 5° OR bright stars reach >= 8° (e.g. Crux, Centaurus, Argo Navis)
        if peak_alt >= 5.0 or (max_star_alt >= 8.0 and len(bright_stars) >= 3):
            if peak_alt >= 18.0 and frames_above_8 >= 60:
                vis_tier = "hero"
            elif peak_alt >= 8.0 or max_star_alt >= 12.0:
                vis_tier = "secondary"
            else:
                vis_tier = "horizon_grazer"

            prominence = round(
                max(0.0, peak_alt) * 0.25
                + (frames_above_8 / max(1, n_frames)) * 20.0
                + max(0.0, 5.5 - brightest_mag) * 3.5
                + len(bright_stars) * 0.15,
                2,
            )

            night_cons.append({
                "id": cid,
                "iau_code": cid,
                "key": key,
                "name": name,
                "latin": props.get("la", name),
                "tier": vis_tier,
                "ra_deg": round(ra_c, 4),
                "dec_deg": round(dec_c, 4),
                "ex": round(ex_c, 6),
                "ey": round(ey_c, 6),
                "ez": round(ez_c, 6),
                "peak_alt_deg": round(peak_alt, 2),
                "max_star_alt_deg": round(max_star_alt, 2),
                "peak_frame": peak_idx + 1,
                "peak_u": round(peak_u, 5),
                "peak_v": round(peak_v, 5),
                "first_frame_above_0": int(above_0[0]) + 1 if len(above_0) else None,
                "last_frame_above_0": int(above_0[-1]) + 1 if len(above_0) else None,
                "frames_above_0": frames_above_0,
                "frames_above_8": frames_above_8,
                "star_count_mag55": len(bright_stars),
                "brightest_mag": round(brightest_mag, 2) if bright_stars else None,
                "prominence": prominence,
            })

    night_cons.sort(key=lambda c: c["prominence"], reverse=True)

    # 3. Full-night asterism lines in J2026 [ex, ey, ez]
    asterisms_sphere: List[Dict[str, Any]] = []
    ser_seen = 0
    for feat in cons_lines["features"]:
        cid = feat["id"]
        if cid == "Ser":
            ser_seen += 1
            key = "SerCap" if ser_seen == 1 else "SerCau"
        else:
            key = cid
        segs_vec: List[List[List[float]]] = []
        any_up = False
        for line in feat["geometry"]["coordinates"]:
            if len(line) < 2:
                continue
            pts_l = []
            for pt in line:
                ra_d, dec_d = precess_j2000_to_date(pt[0] % 360.0, float(pt[1]), jd_ref_utc)
                if max_alt_over_lst_arc(ra_d, dec_d, lst_start_deg, lst_span_deg, lat_deg) > -5.0:
                    any_up = True
                ex, ey, ez = _radec_to_unit_vec(ra_d, dec_d)
                pts_l.append([round(ex, 6), round(ey, 6), round(ez, 6)])
            segs_vec.append(pts_l)
        if any_up and segs_vec:
            asterisms_sphere.append({"con": cid, "key": key, "segments": segs_vec})

    return iau_bounds_out, asterisms_sphere, night_cons


# =============================================================================
# 6. 540-FRAME TIMELINE BUILDER (30fps = 18.0s, Smooth Clock + 15f Sunrise Hold)
# =============================================================================

def build_540_frame_timeline(
    sunset_utc: datetime,
    sunrise_utc: datetime,
    tz_offset_str: str,
    tz_name: str,
    lat_deg: float,
    lon_deg: float,
    star_vecs: np.ndarray,
    star_tiers: np.ndarray,
    total_frames: int = 540,
    hold_frames: int = 15,
    star_r_max: float = 0.996,
) -> List[Dict[str, Any]]:
    """
    Build exact per-frame timeline (`frames[0..539]` = Blender frames `1..540`).
    Frames `0..(total_frames - hold_frames - 1)` sweep linearly from Sunset -> Sunrise;
    final `hold_frames` hold cleanly at exact Sunrise so viewers savor the pre-dawn sky.
    """
    tz_delta = parse_tz_offset(tz_offset_str)
    tz_info = timezone(tz_delta)
    active_steps = total_frames - hold_frames - 1  # 524 steps -> frame 525 hits exact Sunrise
    duration_sec = (sunrise_utc - sunset_utc).total_seconds()

    # Pre-filter star_vecs to tiers 1..5 for fast live stars_visible_counts
    mask_15 = star_tiers <= 5
    vecs_15 = star_vecs[mask_15]
    tiers_15 = star_tiers[mask_15]

    keep_planets = ("Sun", "Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    frames: List[Dict[str, Any]] = []

    for i in range(total_frames):
        t_norm = min(1.0, i / float(active_steps))
        dt_utc = sunset_utc + timedelta(seconds=duration_sec * t_norm)
        ts = _make_time_state_from_utc(dt_utc, tz_delta, lon_deg)
        lst_deg = ts["lst_deg"]

        # Exact live visible star counts (r <= 0.996) using the EXACT Geometry Nodes formula
        _, _, r_arr, z_arr = project_equatorial_vecs_to_disc(vecs_15, lst_deg, lat_deg)
        vis_mask = (z_arr >= 0.0) & (r_arr <= star_r_max)
        vis_tiers = tiers_15[vis_mask]
        counts = {str(k): int(np.sum(vis_tiers == k)) for k in range(1, 6)}
        total_15 = sum(counts.values())

        # Exact live planets & Moon
        sol = compute_solar_system(ts, lat_deg)
        planets_frame: Dict[str, Any] = {}
        sun_alt = -90.0
        for p in sol:
            name = p["name"]
            if name not in keep_planets:
                continue
            ex, ey, ez = _radec_to_unit_vec(p["ra_deg"], p["dec_deg"])
            p_rec: Dict[str, Any] = {
                "name": name,
                "symbol": p["symbol"],
                "ra_deg": p["ra_deg"],
                "dec_deg": p["dec_deg"],
                "ex": round(ex, 6),
                "ey": round(ey, 6),
                "ez": round(ez, 6),
                "alt_deg": p["alt_deg"],
                "az_deg": p["az_deg"],
                "u": p["u"],
                "v": p["v"],
                "r": p["r"],
                "mag": p["mag"],
                "visible": (p["alt_deg"] >= 0.0 and p["r"] <= star_r_max),
            }
            if name == "Sun":
                sun_alt = float(p["alt_deg"])
            elif name == "Moon":
                p_rec["phase_pct"] = p["phase_pct"]
                p_rec["phase_frac"] = p["phase_frac"]
                p_rec["phase_name"] = p["phase_name"]
                p_rec["moon_bright_limb_pa_disc_deg"] = p["moon_bright_limb_pa_disc_deg"]
                p_rec["moon_bright_limb_tangent_disc_deg"] = p["moon_bright_limb_tangent_disc_deg"]
            planets_frame[name] = p_rec

        # Twilight stage classification
        if i == 0:
            tw = "sunset"
        elif i >= total_frames - hold_frames - 1:
            tw = "sunrise"
        elif sun_alt > -6.0:
            tw = "civil_twilight"
        elif sun_alt > -12.0:
            tw = "nautical_twilight"
        elif sun_alt > -18.0:
            tw = "astronomical_twilight"
        else:
            tw = "night"

        frames.append({
            "frame_num": i + 1,
            "t_norm": round(t_norm, 6),
            "utc_iso": ts["datetime_utc"],
            "hst_iso": ts["datetime_local"],
            "hst_label": _format_hst_label(ts["dt_local"], tz_name),
            "jd_utc": round(ts["jd_utc"], 8),
            "lst_deg": round(lst_deg, 5),
            "lst_str": _format_lst_hm(lst_deg),
            "sun_alt_deg": round(sun_alt, 3),
            "twilight_phase": tw,
            "stars_visible_counts": counts,
            "total_stars_mag55": total_15,
            "planets": planets_frame,
        })

    return frames


# =============================================================================
# 7. MAIN COMPILER & CLI
# =============================================================================

def compile_night_dataset(
    date_str: str,
    tz_offset_str: str,
    tz_name: str,
    lat_deg: float,
    lon_deg: float,
    location: str,
    raw_dir: Path,
    out_path: Path,
    total_frames: int = 540,
    fps: int = 30,
    hold_frames: int = 15,
    mw_stipples_count: int = 15500,
) -> Dict[str, Any]:
    tz_delta = parse_tz_offset(tz_offset_str)
    tz_info = timezone(tz_delta)

    sunset_utc, sunrise_utc, ev_info = solve_sunset_sunrise_and_events(
        date_str, tz_offset_str, lat_deg, lon_deg, tz_name=tz_name
    )

    ts_start = _make_time_state_from_utc(sunset_utc, tz_delta, lon_deg)
    ts_end = _make_time_state_from_utc(sunrise_utc, tz_delta, lon_deg)
    mid_utc = sunset_utc + (sunrise_utc - sunset_utc) * 0.5
    ts_mid = _make_time_state_from_utc(mid_utc, tz_delta, lon_deg)

    jd_ref_utc = ts_mid["jd_utc"]
    lst_start_deg = ts_start["lst_deg"]
    duration_days = (sunrise_utc - sunset_utc).total_seconds() / 86400.0
    lst_span_deg = duration_days * 360.98564736629  # Exact sidereal degrees swept

    # Build deduplicated full-night star catalog
    stars_sphere, star_vecs, star_tiers, dedup_dropped = build_full_night_stars(
        raw_dir / "hygdata_v41.csv",
        jd_ref_utc=jd_ref_utc,
        lst_start_deg=lst_start_deg,
        lst_span_deg=lst_span_deg,
        lat_deg=lat_deg,
        mag_limit=6.0,
        min_max_alt_deg=-5.0,
        dedup_arcsec=60.0,
    )

    # Build 540-frame timeline
    frames = build_540_frame_timeline(
        sunset_utc=sunset_utc,
        sunrise_utc=sunrise_utc,
        tz_offset_str=tz_offset_str,
        tz_name=tz_name,
        lat_deg=lat_deg,
        lon_deg=lon_deg,
        star_vecs=star_vecs,
        star_tiers=star_tiers,
        total_frames=total_frames,
        hold_frames=hold_frames,
        star_r_max=0.996,
    )

    # Attach exact frame_num to every planetary event
    active_steps = total_frames - hold_frames - 1
    duration_sec = (sunrise_utc - sunset_utc).total_seconds()
    for ev in ev_info["planetary_events"]:
        ev_dt = datetime.strptime(ev["utc_iso"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        frac = max(0.0, min(1.0, (ev_dt - sunset_utc).total_seconds() / duration_sec))
        ev["frame_num"] = int(round(frac * active_steps)) + 1

    # Build full-sphere great circles, graticule, IAU bounds, night constellations, Milky Way
    ecl_sphere, eq_sphere, grat_sphere = build_sphere_great_circles_and_graticule(
        obliquity_deg=ts_mid["obliquity_deg"],
        lst_start_deg=lst_start_deg,
        lst_span_deg=lst_span_deg,
        lat_deg=lat_deg,
    )
    frame_lsts = [f["lst_deg"] for f in frames]
    iau_bounds_sphere, asterism_lines_sphere, night_constellations = build_sphere_constellations_and_bounds(
        raw_dir=raw_dir,
        stars_sphere=stars_sphere,
        jd_ref_utc=jd_ref_utc,
        lst_start_deg=lst_start_deg,
        lst_span_deg=lst_span_deg,
        lat_deg=lat_deg,
        frame_lsts=frame_lsts,
    )
    mw_stipples_sphere = build_sphere_milky_way_stipples(
        raw_dir / "mw.json",
        jd_ref_utc=jd_ref_utc,
        lst_start_deg=lst_start_deg,
        lst_span_deg=lst_span_deg,
        lat_deg=lat_deg,
        target_stipples=mw_stipples_count,
    )

    # 4 canonical QA epochs: Sunset, ~9 PM HST, ~1 AM HST, Sunrise
    def _nearest_frame_to_local(target_iso: str) -> Dict[str, Any]:
        t_dt = datetime.fromisoformat(target_iso).astimezone(timezone.utc)
        best = min(frames, key=lambda fr: abs((datetime.strptime(fr["utc_iso"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc) - t_dt).total_seconds()))
        return {
            "frame_num": best["frame_num"],
            "utc_iso": best["utc_iso"],
            "hst_label": best["hst_label"],
            "lst_deg": best["lst_deg"],
            "lst_str": best["lst_str"],
        }

    qa_epochs = {
        "sunset": {
            "frame_num": frames[0]["frame_num"],
            "utc_iso": frames[0]["utc_iso"],
            "hst_label": frames[0]["hst_label"],
            "lst_deg": frames[0]["lst_deg"],
            "lst_str": frames[0]["lst_str"],
        },
        "evening_9pm": _nearest_frame_to_local(f"{date_str}T21:11:15{tz_offset_str}"),
        "late_night_1am": _nearest_frame_to_local(
            (datetime.strptime(date_str, "%Y-%m-%d") + timedelta(days=1)).strftime(f"%Y-%m-%dT01:00:00{tz_offset_str}")
        ),
        "sunrise": {
            "frame_num": frames[active_steps]["frame_num"],
            "utc_iso": frames[active_steps]["utc_iso"],
            "hst_label": frames[active_steps]["hst_label"],
            "lst_deg": frames[active_steps]["lst_deg"],
            "lst_str": frames[active_steps]["lst_str"],
        },
    }

    # Special fixed sky points in equatorial J2026
    pol_ra, pol_dec = precess_j2000_to_date(37.9545, 89.2641, jd_ref_utc)
    pol_ex, pol_ey, pol_ez = _radec_to_unit_vec(pol_ra, pol_dec)

    dataset: Dict[str, Any] = {
        "metadata": {
            "location": location,
            "lat_deg": lat_deg,
            "lon_deg": lon_deg,
            "coords_dms": f"{_deg_to_dms(lat_deg, 'N', 'S')}, {_deg_to_dms(lon_deg, 'E', 'W')}",
            "tz_offset": tz_offset_str,
            "tz_name": tz_name,
            "catalog_version": "HYG v4.1 (deduped 60\", id<118000) + d3-celestial (IAU / mw)",
            "sunset_utc": sunset_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sunset_hst": _format_hst_label(sunset_utc.astimezone(tz_info), tz_name),
            "sunset_hst_exact": sunset_utc.astimezone(tz_info).strftime("%Y-%m-%d %H:%M:%S %Z"),
            "sunrise_utc": sunrise_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "sunrise_hst": _format_hst_label(sunrise_utc.astimezone(tz_info), tz_name),
            "sunrise_hst_exact": sunrise_utc.astimezone(tz_info).strftime("%Y-%m-%d %H:%M:%S %Z"),
            "night_duration_hours": round(duration_sec / 3600.0, 4),
            "jd_ref_utc": round(jd_ref_utc, 8),
            "obliquity_deg": round(ts_mid["obliquity_deg"], 6),
            "lst_start_deg": round(lst_start_deg, 5),
            "lst_end_deg": round(ts_end["lst_deg"], 5),
            "lst_span_deg": round(lst_span_deg, 5),
            "fps": fps,
            "total_frames": total_frames,
            "active_motion_frames": active_steps + 1,
            "sunrise_hold_frames": hold_frames,
            "duration_seconds": round(total_frames / float(fps), 2),
            "star_r_max": 0.996,
            "mag_limit": 6.0,
            "mag_tier_bounds": "half-open: <1.5, <2.5, <3.5, <4.5, <5.5 (6th: 5.5..6.0)",
            "dedup_arcsec": 60.0,
            "dedup_companions_removed": dedup_dropped,
            "stars_sphere_count": len(stars_sphere),
            "stars_sphere_mag55_count": int(np.sum(star_tiers <= 5)),
            "milky_way_stipples_sphere_count": len(mw_stipples_sphere),
            "night_constellations_count": len(night_constellations),
            "gn_projection_formula": {
                "equatorial_unit_vec": "ex = cos(dec)*cos(ra), ey = cos(dec)*sin(ra), ez = sin(dec) [J2026 jd_ref_utc]",
                "step1": "hx = ex*cos(lst) + ey*sin(lst); hy = ex*sin(lst) - ey*cos(lst)",
                "step2": "z_hor = ez*sin(lat) + hx*cos(lat)",
                "step3": "u = hy / (1 + z_hor); v = (ez*cos(lat) - hx*sin(lat)) / (1 + z_hor)",
                "clip": "visible <=> z_hor >= 0 and hypot(u, v) <= 0.996",
                "chirality": "North=+v (top), South=-v (bottom), East=-u (left), West=+u (right)",
            },
            "qa_epochs": qa_epochs,
        },
        "events": ev_info,
        "special_points_sphere": {
            "north_celestial_pole": {"ex": 0.0, "ey": 0.0, "ez": 1.0, "u": 0.0, "v": round(math.tan(math.radians(90.0 - lat_deg) * 0.5), 6)},
            "polaris": {"hip": 11767, "ra_deg": round(pol_ra, 5), "dec_deg": round(pol_dec, 5), "ex": round(pol_ex, 6), "ey": round(pol_ey, 6), "ez": round(pol_ez, 6)},
            "zenith_disc": {"u": 0.0, "v": 0.0},
        },
        "stars_sphere": stars_sphere,
        "ecliptic_sphere": ecl_sphere,
        "equator_sphere": eq_sphere,
        "ra_dec_graticule_sphere": grat_sphere,
        "iau_bounds_sphere": iau_bounds_sphere,
        "asterism_lines_sphere": asterism_lines_sphere,
        "milky_way_stipples_sphere": mw_stipples_sphere,
        "night_constellations": night_constellations,
        "frames": frames,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(dataset, f, separators=(",", ":"))
    return dataset


def print_night_report(data: Dict[str, Any]) -> None:
    m = data["metadata"]
    print("=" * 82)
    print(f"MAUI FULL-NIGHT ANIMATION EPHEMERIS: {m['location']} ({m['coords_dms']})")
    print(f"  Sunset : {m['sunset_hst_exact']}  ({m['sunset_utc']})  | LST = {m['lst_start_deg']:.3f}°")
    print(f"  Sunrise: {m['sunrise_hst_exact']}  ({m['sunrise_utc']})  | LST = {m['lst_end_deg']:.3f}°")
    print(f"  Duration: {m['night_duration_hours']:.3f} hrs  |  LST sweep: {m['lst_span_deg']:.2f}°  |  jd_ref_utc: {m['jd_ref_utc']}")
    print(f"  Timeline: {m['total_frames']} frames @ {m['fps']}fps ({m['duration_seconds']}s; {m['active_motion_frames']} active + {m['sunrise_hold_frames']} hold)")
    print(f"  Spherical Stars (max_alt>-5°): {m['stars_sphere_count']} total ({m['stars_sphere_mag55_count']} mag<5.5; {m['dedup_companions_removed']} dupes removed)")
    print(f"  Spherical MW Stipples: {m['milky_way_stipples_sphere_count']}  |  Night Constellations: {m['night_constellations_count']}")
    print("-" * 82)
    print("ASTRONOMICAL EVENTS ACROSS THE NIGHT:")
    for ev in data["events"]["planetary_events"]:
        print(f"  Frame {ev['frame_num']:3d} | {ev['hst_label']:22s} | {ev['body']:7s} {ev['event']:11s} Az={ev['az_deg']:6.1f}° Alt={ev['alt_deg']:+5.1f}° mag={ev['mag']:+.2f}")
    print("-" * 82)
    print("4 QA EPOCHS & LIVE STARS VISIBLE COUNTS:")
    for k, ep in m["qa_epochs"].items():
        fr = data["frames"][ep["frame_num"] - 1]
        vis_pl = [f"{pn}({pd['alt_deg']:+.0f}°)" for pn, pd in fr["planets"].items() if pn != "Sun" and pd["visible"]]
        print(f"  {k:15s} F{ep['frame_num']:03d} {ep['hst_label']:22s} LST={ep['lst_str']} | counts={fr['stars_visible_counts']} (tot={fr['total_stars_mag55']}) | vis={', '.join(vis_pl)}")
    print("-" * 82)
    heroes = [c["id"] for c in data["night_constellations"] if c["tier"] == "hero"]
    secs = [c["id"] for c in data["night_constellations"] if c["tier"] == "secondary"]
    graz = [c["id"] for c in data["night_constellations"] if c["tier"] == "horizon_grazer"]
    print(f"NIGHT CONSTELLATIONS ({len(data['night_constellations'])} total):")
    print(f"  Hero ({len(heroes)}): {', '.join(heroes)}")
    print(f"  Secondary ({len(secs)}): {', '.join(secs)}")
    print(f"  Grazers ({len(graz)}): {', '.join(graz)}")
    print("=" * 82)


def main() -> None:
    ap = argparse.ArgumentParser(description="Compile full-night 540-frame spherical sky animation JSON.")
    ap.add_argument("--date", default="2026-12-13", help="Sunset local date YYYY-MM-DD")
    ap.add_argument("--tz-offset", default="-10:00", help="Timezone offset")
    ap.add_argument("--tz-name", default="HST", help="Timezone display abbreviation")
    ap.add_argument("--lat", type=float, default=20.7984)
    ap.add_argument("--lon", type=float, default=-156.3319)
    ap.add_argument("--location", default="Maui, Hawaii")
    ap.add_argument("--raw-dir", default="output/celestial-heavens/data/raw")
    ap.add_argument("--out", default="output/celestial-heavens/data/maui_night_2026_12_13_full.json")
    ap.add_argument("--frames", type=int, default=540)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--hold-frames", type=int, default=15)
    ap.add_argument("--mw-stipples", type=int, default=15500)
    args = ap.parse_args()

    data = compile_night_dataset(
        date_str=args.date,
        tz_offset_str=args.tz_offset,
        tz_name=args.tz_name,
        lat_deg=args.lat,
        lon_deg=args.lon,
        location=args.location,
        raw_dir=Path(args.raw_dir),
        out_path=Path(args.out),
        total_frames=args.frames,
        fps=args.fps,
        hold_frames=args.hold_frames,
        mw_stipples_count=args.mw_stipples,
    )
    print_night_report(data)
    size_mb = os.path.getsize(args.out) / (1024 * 1024)
    print(f"Saved: {args.out} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
