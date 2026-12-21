#!/usr/bin/env python3
"""
Authoritative, parametric astronomical ephemeris & zenith-centered stereographic
sky-projection engine for 1850 Asa Smith / Muir Way celestial charts.

Coordinate & Chirality Convention (Looking UP at the Heavens):
  - Unit disc: r <= 1.0, where Zenith (Alt = 90°) is at (u, v) = (0, 0)
    and Horizon (Alt = 0°) is at r = hypot(u, v) = 1.0.
  - Stereographic radius: r = tan(radians(90.0 - alt_deg) / 2.0)
  - North (Az = 0°):   +v (top)
  - South (Az = 180°): -v (bottom)
  - East  (Az = 90°):  -u (LEFT, matching looking up & Asa Smith 1850 plates)
  - West  (Az = 270°): +u (RIGHT)
  - Formulas:
      u = -r * sin(radians(az_deg))
      v = +r * cos(radians(az_deg))

Importable API for sibling agents (constellation-engraving-artist,
typography-layout-director, blender-scene-architect):
  - compute_time_state(date_str, time_str, tz_offset_str, lon_deg)
  - precess_j2000_to_date(ra_deg, dec_deg, jd_utc)
  - ra_dec_to_alt_az(ra_deg, dec_deg, lst_deg, lat_deg)
  - alt_az_to_disc(alt_deg, az_deg)
  - ra_dec_to_disc(ra_deg, dec_deg, lst_deg, lat_deg, jd_utc=None)
  - disc_to_alt_az(u, v)
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import shutil
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
try:
    from shapely.geometry import MultiPolygon, Point, Polygon
    from shapely.ops import unary_union
except ImportError:  # Optional: only required by polygon boundary clipping helpers
    MultiPolygon = Point = Polygon = unary_union = None

_HEAVENS_EPHEMERIS_JS = Path(__file__).resolve().parent.parent / "heavens" / "src" / "ephemeris" / "ephemeris.js"


# =============================================================================
# 1. TIME, SIDEREAL TIME & PRECESSION (Meeus Astronomical Algorithms)
# =============================================================================

def parse_tz_offset(tz_str: str) -> timedelta:
    """Parse timezone offset string like '-10:00', '+05:30', '-10', 'UTC'."""
    s = tz_str.strip().upper()
    if s in ("Z", "UTC", "GMT"):
        return timedelta(0)
    m = re.match(r"^([+-]?)(\d{1,2})(?::?(\d{2}))?$", s)
    if not m:
        raise ValueError(f"Invalid timezone offset: {tz_str!r}")
    sign = -1 if m.group(1) == "-" else 1
    hours = int(m.group(2))
    mins = int(m.group(3) or 0)
    return timedelta(minutes=sign * (hours * 60 + mins))


def datetime_to_jd(dt_utc: datetime) -> float:
    """Exact Julian Date from a UTC datetime (Meeus Ch. 7)."""
    if dt_utc.tzinfo is not None:
        dt_utc = dt_utc.astimezone(timezone.utc)
    y = dt_utc.year
    m = dt_utc.month
    day_frac = (
        dt_utc.day
        + (dt_utc.hour + (dt_utc.minute + (dt_utc.second + dt_utc.microsecond * 1e-6) / 60.0) / 60.0)
        / 24.0
    )
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + (a // 4)
    return math.floor(365.25 * (y + 4716)) + math.floor(30.6001 * (m + 1)) + day_frac + b - 1524.5


def jd_to_gmst_deg(jd_utc: float) -> float:
    """Greenwich Mean Sidereal Time in degrees [0, 360) (IAU 1982 / Meeus Eq. 12.4)."""
    t = (jd_utc - 2451545.0) / 36525.0
    gmst = (
        280.46061837
        + 360.98564736629 * (jd_utc - 2451545.0)
        + 0.000387933 * t * t
        - (t * t * t) / 38710000.0
    )
    return gmst % 360.0


def mean_obliquity_deg(jd: float) -> float:
    """Mean obliquity of the ecliptic in degrees (Meeus Eq. 22.2)."""
    t = (jd - 2451545.0) / 36525.0
    sec = 21.448 - t * (46.8150 + t * (0.00059 - t * 0.001813))
    return 23.0 + (26.0 + sec / 60.0) / 60.0


def compute_delta_t_sec(jd_utc: float) -> float:
    """
    NASA Espenak & Meeus (2006) piecewise polynomial Delta-T = TT - UT1 in seconds.
    Matches heavens/src/ephemeris/ephemeris.js SSOT across historical & modern epochs.
    """
    y = 2000.0 + (jd_utc - 2451545.0) / 365.25
    if y < -500.0:
        u = (y - 1820.0) / 100.0
        return -20.0 + 32.0 * u * u
    if y < 500.0:
        u = y / 100.0
        return (
            10583.6
            - 1014.41 * u
            + 33.78311 * u**2
            - 5.952053 * u**3
            - 0.1798452 * u**4
            + 0.022174192 * u**5
            + 0.0090316521 * u**6
        )
    if y < 1600.0:
        u = (y - 1000.0) / 100.0
        return (
            1574.2
            - 556.01 * u
            + 71.23472 * u**2
            + 0.319781 * u**3
            - 0.8503463 * u**4
            - 0.005050998 * u**5
            + 0.0083572073 * u**6
        )
    if y < 1700.0:
        t = y - 1600.0
        return 120.0 - 0.9808 * t - 0.01532 * t**2 + (t**3) / 7129.0
    if y < 1800.0:
        t = y - 1700.0
        return 8.83 + 0.1603 * t - 0.0059285 * t**2 + 0.00013336 * t**3 - (t**4) / 1174000.0
    if y < 1860.0:
        t = y - 1800.0
        return (
            13.72
            - 0.332447 * t
            + 0.0068612 * t**2
            + 0.0041116 * t**3
            - 0.00037436 * t**4
            + 0.0000121272 * t**5
            - 0.0000001699 * t**6
            + 0.000000000875 * t**7
        )
    if y < 1900.0:
        t = y - 1860.0
        return 7.62 + 0.5737 * t - 0.251754 * t**2 + 0.01680668 * t**3 - 0.0004473624 * t**4 + (t**5) / 233174.0
    if y < 1920.0:
        t = y - 1900.0
        return -2.79 + 1.494119 * t - 0.0598939 * t**2 + 0.0061966 * t**3 - 0.000197 * t**4
    if y < 1941.0:
        t = y - 1920.0
        return 21.20 + 0.84493 * t - 0.076100 * t**2 + 0.0020936 * t**3
    if y < 1961.0:
        t = y - 1950.0
        return 29.07 + 0.407 * t - (t**2) / 233.0 + (t**3) / 2547.0
    if y < 1986.0:
        t = y - 1975.0
        return 45.45 + 1.067 * t - (t**2) / 260.0 - (t**3) / 718.0
    if y < 2005.0:
        t = y - 2000.0
        return 63.86 + 0.3345 * t - 0.060374 * t**2 + 0.0017275 * t**3 + 0.000651814 * t**4 + 0.00002373599 * t**5
    if y < 2027.0:
        # Observed IERS Bulletin A/C plateau (~69.20s across 2020-2026), synced 1:1 with ephemeris.js
        iers_nodes = (
            (2005.0, 64.69),
            (2010.0, 66.07),
            (2015.0, 67.64),
            (2017.0, 68.59),
            (2020.0, 69.36),
            (2022.0, 69.23),
            (2024.0, 69.18),
            (2025.0, 69.20),
            (2027.0, 69.20),
        )
        for i in range(len(iers_nodes) - 1):
            y0, dt0 = iers_nodes[i]
            y1, dt1 = iers_nodes[i + 1]
            if y <= y1:
                f = (y - y0) / (y1 - y0)
                return dt0 + f * (dt1 - dt0)
        return 69.20
    if y < 2050.0:
        # Smooth bridge from IERS 2027 (69.20s) to Espenak & Meeus 2050 (93.00s)
        t = y - 2027.0
        return 69.20 + 0.32217 * t + 0.030985 * t**2
    if y < 2150.0:
        u = (y - 1820.0) / 100.0
        return -20.0 + 32.0 * u * u - 0.5628 * (2150.0 - y)
    u = (y - 1820.0) / 100.0
    return -20.0 + 32.0 * u * u


def compute_time_state(
    date_str: str,
    time_str: str,
    tz_offset_str: str,
    lon_deg: float,
) -> Dict[str, Any]:
    """Compute UTC/local timestamps, JD, GMST, and LST (degrees)."""
    tz_delta = parse_tz_offset(tz_offset_str)
    tz_info = timezone(tz_delta)
    dt_naive = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M:%S")
    dt_local = dt_naive.replace(tzinfo=tz_info)
    dt_utc = dt_local.astimezone(timezone.utc)
    jd_utc = datetime_to_jd(dt_utc)
    delta_t_sec = compute_delta_t_sec(jd_utc)
    jd_tt = jd_utc + delta_t_sec / 86400.0
    gmst_deg = jd_to_gmst_deg(jd_utc)
    lst_deg = (gmst_deg + lon_deg) % 360.0
    return {
        "datetime_local": dt_local.isoformat(),
        "datetime_utc": dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "jd_utc": jd_utc,
        "jd_tt": jd_tt,
        "delta_t_sec": delta_t_sec,
        "gmst_deg": gmst_deg,
        "lst_deg": lst_deg,
        "lon_deg": lon_deg,
        "obliquity_deg": mean_obliquity_deg(jd_tt),
    }


def precess_j2000_to_date(ra_deg: float, dec_deg: float, jd_utc: float) -> Tuple[float, float]:
    """Rigorous IAU 1976 / Meeus Ch. 21 precession from J2000.0 to epoch jd_utc."""
    t = (jd_utc - 2451545.0) / 36525.0
    if abs(t) < 1e-9:
        return ra_deg % 360.0, dec_deg
    zeta = math.radians((2306.2181 * t + 0.30188 * t * t + 0.017998 * t**3) / 3600.0)
    z = math.radians((2306.2181 * t + 1.09468 * t * t + 0.018203 * t**3) / 3600.0)
    theta = math.radians((2004.3109 * t - 0.42665 * t * t - 0.041833 * t**3) / 3600.0)

    a0 = math.radians(ra_deg)
    d0 = math.radians(dec_deg)
    ca, sa = math.cos(a0 + zeta), math.sin(a0 + zeta)
    cd, sd = math.cos(d0), math.sin(d0)
    ct, st = math.cos(theta), math.sin(theta)

    A = cd * sa
    B = ct * cd * ca - st * sd
    C = st * cd * ca + ct * sd

    ra = (math.degrees(math.atan2(A, B) + z)) % 360.0
    dec = math.degrees(math.asin(max(-1.0, min(1.0, C))))
    return ra, dec


# =============================================================================
# 2. HORIZONTAL CONVERSION & STEREOGRAPHIC SKY-DOME PROJECTION
# =============================================================================

def ra_dec_to_alt_az(
    ra_deg: float,
    dec_deg: float,
    lst_deg: float,
    lat_deg: float,
) -> Tuple[float, float]:
    """
    Convert equatorial (RA, Dec) in degrees (of-date) to horizontal (Alt, Az) in degrees.
    Azimuth is measured East of North: 0°=N, 90°=E, 180°=S, 270°=W.
    """
    ha = math.radians((lst_deg - ra_deg) % 360.0)
    dec = math.radians(dec_deg)
    lat = math.radians(lat_deg)

    sin_alt = math.sin(dec) * math.sin(lat) + math.cos(dec) * math.cos(lat) * math.cos(ha)
    sin_alt = max(-1.0, min(1.0, sin_alt))
    alt = math.asin(sin_alt)

    # Azimuth measured clockwise from North (0=N, 90=E, 180=S, 270=W)
    y_az = -math.sin(ha) * math.cos(dec)
    x_az = math.sin(dec) * math.cos(lat) - math.cos(dec) * math.sin(lat) * math.cos(ha)
    az = math.degrees(math.atan2(y_az, x_az)) % 360.0
    return math.degrees(alt), az


def alt_az_to_disc(alt_deg: float, az_deg: float) -> Tuple[float, float, float]:
    """
    Zenith-centered stereographic sky-dome projection looking UP at the heavens:
      r = tan((90° - Alt) / 2)
      u = -r * sin(Az)   (East = -u LEFT, West = +u RIGHT)
      v = +r * cos(Az)   (North = +v TOP, South = -v BOTTOM)
    Returns (u, v, r). Horizon is r = 1.0; Zenith is r = 0.0.
    """
    # Clamp near nadir (-90°) to avoid division by zero
    clamped_alt = max(-88.0, min(90.0, alt_deg))
    r = math.tan(math.radians(90.0 - clamped_alt) * 0.5)
    az_rad = math.radians(az_deg)
    u = -r * math.sin(az_rad)
    v = r * math.cos(az_rad)
    return u, v, r


def ra_dec_to_disc(
    ra_deg: float,
    dec_deg: float,
    lst_deg: float,
    lat_deg: float,
    jd_utc: Optional[float] = None,
) -> Tuple[float, float, float, float]:
    """
    Authoritative shared projection function for all team agents.

    If `jd_utc` is supplied, input (ra_deg, dec_deg) are treated as J2000.0
    and precessed to `jd_utc` before horizontal conversion.
    If `jd_utc` is None, input (ra_deg, dec_deg) are projected directly as of-date.

    Returns:
      (u, v, alt_deg, az_deg)
    where (u, v) is on the zenith-centered stereographic unit disc:
      - r = hypot(u, v) <= 1.0 for objects above horizon (alt_deg >= 0)
      - North = +v, South = -v, East = -u (LEFT), West = +u (RIGHT)
    """
    if jd_utc is not None:
        ra_use, dec_use = precess_j2000_to_date(ra_deg, dec_deg, jd_utc)
    else:
        ra_use, dec_use = ra_deg, dec_deg
    alt_deg, az_deg = ra_dec_to_alt_az(ra_use, dec_use, lst_deg, lat_deg)
    u, v, _ = alt_az_to_disc(alt_deg, az_deg)
    return u, v, alt_deg, az_deg


def disc_to_alt_az(u: float, v: float) -> Tuple[float, float]:
    """Inverse stereographic projection from disc (u, v) back to (alt_deg, az_deg)."""
    r = math.hypot(u, v)
    alt_deg = 90.0 - 2.0 * math.degrees(math.atan(r))
    az_deg = math.degrees(math.atan2(-u, v)) % 360.0
    return alt_deg, az_deg


# =============================================================================
# 3. ANALYTICAL PLANETARY, SOLAR & LUNAR EPHEMERIS (JPL Standish + Meeus ELP)
# =============================================================================

# JPL Standish (1992/2006) Keplerian elements (Table 1: 1800 AD - 2050 AD)
# Format: (a0, a_dot, e0, e_dot, I0, I_dot, L0, L_dot, wbar0, wbar_dot, Omega0, Omega_dot)
_PLANET_ELEMENTS: Dict[str, Tuple[float, ...]] = {
    "Mercury": (0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749,
                252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081),
    "Venus":   (0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890,
                181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418),
    "Earth":   (1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668,
                100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0),
    "Mars":    (1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131,
                -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343),
    "Jupiter": (5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714,
                34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106),
    "Saturn":  (9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609,
                49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794),
    "Uranus":  (19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939,
                313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589),
    "Neptune": (30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372,
                -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664),
}

_PLANET_SYMBOLS: Dict[str, str] = {
    "Sun": "☉",
    "Moon": "☽",
    "Mercury": "☿",
    "Venus": "♀",
    "Mars": "♂",
    "Jupiter": "♃",
    "Saturn": "♄",
    "Uranus": "♅",
    "Neptune": "♆",
    "Pluto": "♇",
}


def _heliocentric_ecliptic_xyz(name: str, t_centuries: float) -> Tuple[float, float, float]:
    """Heliocentric J2000 ecliptic rectangular coordinates (AU) via Standish 1800-2050 elements."""
    (a0, ad, e0, ed, i0, idot, l0, ldot, wb0, wbdot, om0, omdot) = _PLANET_ELEMENTS[name]
    a = a0 + ad * t_centuries
    e = e0 + ed * t_centuries
    inc = math.radians(i0 + idot * t_centuries)
    L = l0 + ldot * t_centuries
    wbar = wb0 + wbdot * t_centuries
    omega_node = math.radians(om0 + omdot * t_centuries)
    w = math.radians(wbar - (om0 + omdot * t_centuries))

    M_deg = ((L - wbar + 180.0) % 360.0) - 180.0
    M = math.radians(M_deg)

    # Solve Kepler's equation E - e*sin(E) = M via Newton-Raphson
    E = M + e * math.sin(M)
    for _ in range(12):
        dE = (E - e * math.sin(E) - M) / (1.0 - e * math.cos(E))
        E -= dE
        if abs(dE) < 1e-12:
            break

    xp = a * (math.cos(E) - e)
    yp = a * math.sqrt(1.0 - e * e) * math.sin(E)

    cw, sw = math.cos(w), math.sin(w)
    co, so = math.cos(omega_node), math.sin(omega_node)
    ci, si = math.cos(inc), math.sin(inc)

    x = (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp
    y = (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp
    z = (sw * si) * xp + (cw * si) * yp
    return x, y, z


def _ecliptic_j2000_to_eq_j2000(x_e: float, y_e: float, z_e: float) -> Tuple[float, float, float]:
    """Rotate J2000 ecliptic Cartesian (AU) to J2000 equatorial (RA_deg, Dec_deg, dist_AU)."""
    eps0 = math.radians(23.43929111)
    ce, se = math.cos(eps0), math.sin(eps0)
    x_q = x_e
    y_q = ce * y_e - se * z_e
    z_q = se * y_e + ce * z_e
    dist = math.sqrt(x_q * x_q + y_q * y_q + z_q * z_q)
    ra_deg = math.degrees(math.atan2(y_q, x_q)) % 360.0
    dec_deg = math.degrees(math.asin(max(-1.0, min(1.0, z_q / dist))))
    return ra_deg, dec_deg, dist


def _planet_visual_mag(name: str, r_au: float, delta_au: float, phase_deg: float) -> float:
    """Meeus Ch. 41 / Mallama-Hilton visual magnitude estimates."""
    p = phase_deg
    base = 5.0 * math.log10(max(1e-6, r_au * delta_au))
    if name == "Mercury":
        return -0.42 + base + 0.0380 * p - 0.000273 * p * p + 0.000002 * p**3
    if name == "Venus":
        return -4.40 + base + 0.0009 * p + 0.000239 * p * p - 0.00000065 * p**3
    if name == "Mars":
        return -1.52 + base + 0.016 * p
    if name == "Jupiter":
        return -9.40 + base + 0.005 * p
    if name == "Saturn":
        # Approximate ring brightness near 2025-2026 edge-on/low tilt (B ~ 4-6 deg)
        return -8.88 + base + 0.044 * p - 0.15
    if name == "Uranus":
        return -7.19 + base
    if name == "Neptune":
        return -6.87 + base
    return 0.0


def _compute_moon_topocentric(
    jd_tt: float,
    jd_utc: float,
    lst_deg: float,
    lat_deg: float,
    sun_ecl_lon_deg: float,
) -> Dict[str, Any]:
    """
    High-accuracy lunar position (Meeus Ch. 47 ELP-2000/82 periodic terms) with
    topocentric parallax correction for observer latitude/LST.
    Accuracy: ~1-2 arcmin topocentric.
    """
    T = (jd_tt - 2451545.0) / 36525.0
    Lp = (218.3164477 + 481267.88123421 * T - 0.0015786 * T**2 + T**3 / 538841.0 - T**4 / 65194000.0) % 360.0
    D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T**2 + T**3 / 545868.0 - T**4 / 113065000.0) % 360.0
    M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T**2 + T**3 / 24490000.0) % 360.0
    Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T**2 + T**3 / 69699.0 - T**4 / 14712000.0) % 360.0
    F = (93.2720950 + 483202.0175233 * T - 0.0036539 * T**2 - T**3 / 3526000.0 + T**4 / 863310000.0) % 360.0

    A1 = (119.75 + 131.849 * T) % 360.0
    A2 = (53.09 + 479264.290 * T) % 360.0
    A3 = (313.45 + 481266.484 * T) % 360.0
    E = 1.0 - 0.002516 * T - 0.0000074 * T * T

    # Meeus Table 47.A (D, M, Mp, F, coeff_l, coeff_r) - top 36 terms
    lr_terms = [
        (0, 0, 1, 0, 6288774, -20905355),
        (2, 0, -1, 0, 1274027, -3699111),
        (2, 0, 0, 0, 658314, -2955968),
        (0, 0, 2, 0, 213618, -569925),
        (0, 1, 0, 0, -185116, 48888),
        (0, 0, 0, 2, -114332, -3149),
        (2, 0, -2, 0, 58793, 246158),
        (2, -1, -1, 0, 57066, -152138),
        (2, 0, 1, 0, 53322, -170733),
        (2, -1, 0, 0, 45758, -204586),
        (0, 1, -1, 0, -40923, -129620),
        (1, 0, 0, 0, -34720, 108743),
        (0, 1, 1, 0, -30383, 104755),
        (2, 0, 0, -2, 15327, 10321),
        (0, 0, 1, 2, -12528, 0),
        (0, 0, 1, -2, 10980, 79661),
        (4, 0, -1, 0, 10675, -34782),
        (0, 0, 3, 0, 10034, -23210),
        (4, 0, -2, 0, 8548, -21636),
        (2, 1, -1, 0, -7888, 24208),
        (2, 1, 0, 0, -6766, 30824),
        (1, 0, -1, 0, -5163, -8379),
        (1, 1, 0, 0, 4987, -16675),
        (2, -1, 1, 0, 4036, -12831),
        (2, 0, 2, 0, 3994, -10445),
        (4, 0, 0, 0, 3861, -11650),
        (2, 0, -3, 0, 3665, 14403),
        (0, 1, -2, 0, -2689, -7003),
        (2, 0, -1, 2, -2602, 0),
        (2, -1, -2, 0, 2390, 10056),
        (1, 0, 1, 0, -2348, 6322),
        (2, -2, 0, 0, 2236, -9884),
        (0, 1, 2, 0, -2120, 5751),
        (0, 2, 0, 0, -2069, 0),
        (2, -2, -1, 0, 2048, -4950),
        (2, 0, 1, -2, -1773, 4130),
    ]

    # Meeus Table 47.B (D, M, Mp, F, coeff_b) - top 24 terms
    b_terms = [
        (0, 0, 0, 1, 5128122),
        (0, 0, 1, 1, 280602),
        (0, 0, 1, -1, 277693),
        (2, 0, 0, -1, 173237),
        (2, 0, -1, 1, 55413),
        (2, 0, -1, -1, 46271),
        (2, 0, 0, 1, 32573),
        (0, 0, 2, 1, 17198),
        (2, 0, 1, -1, 9266),
        (0, 0, 2, -1, 8822),
        (2, -1, 0, -1, 8216),
        (2, 0, -2, -1, 4324),
        (2, 0, 1, 1, 4200),
        (2, 1, 0, -1, -3359),
        (2, -1, -1, 1, 2463),
        (2, -1, 0, 1, 2211),
        (2, -1, -1, -1, 2065),
        (0, 1, -1, -1, -1870),
        (4, 0, -1, -1, 1828),
        (0, 1, 0, 1, -1794),
        (0, 0, 0, 3, -1749),
        (0, 1, -1, 1, -1565),
        (1, 0, 0, 1, -1491),
        (0, 1, 1, 1, -1475),
    ]

    sum_l = 0.0
    sum_r = 0.0
    for d_c, m_c, mp_c, f_c, cl, cr in lr_terms:
        arg = math.radians(d_c * D + m_c * M + mp_c * Mp + f_c * F)
        ef = E ** abs(m_c) if m_c != 0 else 1.0
        sum_l += cl * ef * math.sin(arg)
        sum_r += cr * ef * math.cos(arg)

    sum_l += 3958.0 * math.sin(math.radians(A1)) + 1962.0 * math.sin(math.radians(Lp - F)) + 318.0 * math.sin(math.radians(A2))

    sum_b = 0.0
    for d_c, m_c, mp_c, f_c, cb in b_terms:
        arg = math.radians(d_c * D + m_c * M + mp_c * Mp + f_c * F)
        ef = E ** abs(m_c) if m_c != 0 else 1.0
        sum_b += cb * ef * math.sin(arg)

    sum_b += (
        -2235.0 * math.sin(math.radians(Lp))
        + 382.0 * math.sin(math.radians(A3))
        + 175.0 * math.sin(math.radians(A1 - F))
        + 175.0 * math.sin(math.radians(A1 + F))
        + 127.0 * math.sin(math.radians(Lp - Mp))
        - 115.0 * math.sin(math.radians(Lp + Mp))
    )

    lon_deg = (Lp + sum_l / 1e6) % 360.0
    lat_ecl_deg = sum_b / 1e6
    dist_km = 385000.56 + sum_r / 1000.0

    # Convert ecliptic of-date -> equatorial of-date
    eps = math.radians(mean_obliquity_deg(jd_tt))
    lam = math.radians(lon_deg)
    bet = math.radians(lat_ecl_deg)
    ra_geo = math.degrees(
        math.atan2(math.sin(lam) * math.cos(eps) - math.tan(bet) * math.sin(eps), math.cos(lam))
    ) % 360.0
    dec_geo = math.degrees(
        math.asin(max(-1.0, min(1.0, math.sin(bet) * math.cos(eps) + math.cos(bet) * math.sin(eps) * math.sin(lam))))
    )

    # Topocentric parallax correction (Meeus Ch. 40)
    earth_r_km = 6378.137
    sin_pi = earth_r_km / dist_km
    phi = math.radians(lat_deg)
    # Geocentric latitude flattening for WGS84
    u_geo = math.atan(0.99664719 * math.tan(phi))
    rho_sin_phi = 0.99664719 * math.sin(u_geo)
    rho_cos_phi = math.cos(u_geo)

    H = math.radians((lst_deg - ra_geo) % 360.0)
    dec_r = math.radians(dec_geo)
    delta_ra = math.atan2(
        -rho_cos_phi * sin_pi * math.sin(H),
        math.cos(dec_r) - rho_cos_phi * sin_pi * math.cos(H),
    )
    ra_topo = (ra_geo + math.degrees(delta_ra)) % 360.0
    H_prime = H - delta_ra
    dec_topo = math.degrees(
        math.atan2(
            (math.sin(dec_r) - rho_sin_phi * sin_pi) * math.cos(delta_ra),
            math.cos(dec_r) - rho_cos_phi * sin_pi * math.cos(H),
        )
    )

    # Illuminated fraction & phase name (Meeus Ch. 48)
    elong_deg = (lon_deg - sun_ecl_lon_deg) % 360.0
    cos_psi = math.cos(math.radians(lat_ecl_deg)) * math.cos(math.radians(elong_deg))
    psi = math.acos(max(-1.0, min(1.0, cos_psi)))
    # Approximate phase angle i
    i_rad = math.pi - psi
    phase_frac = 0.5 * (1.0 + math.cos(i_rad))
    waxing = elong_deg < 180.0

    if phase_frac < 0.02:
        phase_name = "New Moon"
    elif phase_frac > 0.98:
        phase_name = "Full Moon"
    elif abs(phase_frac - 0.5) < 0.04:
        phase_name = "First Quarter" if waxing else "Last Quarter"
    elif phase_frac < 0.5:
        phase_name = "Waxing Crescent" if waxing else "Waning Crescent"
    else:
        phase_name = "Waxing Gibbous" if waxing else "Waning Gibbous"

    # Approximate lunar visual magnitude
    p_deg = math.degrees(i_rad)
    mag = -12.73 + 0.026 * p_deg + 4e-9 * (p_deg**4)

    alt_deg, az_deg = ra_dec_to_alt_az(ra_topo, dec_topo, lst_deg, lat_deg)
    u, v, r = alt_az_to_disc(alt_deg, az_deg)

    return {
        "name": "Moon",
        "symbol": _PLANET_SYMBOLS["Moon"],
        "ra_deg": round(ra_topo, 5),
        "dec_deg": round(dec_topo, 5),
        "alt_deg": round(alt_deg, 4),
        "az_deg": round(az_deg, 4),
        "u": round(u, 6),
        "v": round(v, 6),
        "x": round(u, 6),
        "y": round(v, 6),
        "r": round(r, 6),
        "mag": round(mag, 2),
        "visible": alt_deg >= 0.0,
        "phase_frac": round(phase_frac, 4),
        "phase_pct": round(phase_frac * 100.0, 1),
        "phase_name": phase_name,
        "waxing": waxing,
        "elongation_deg": round(elong_deg, 2),
        "dist_km": round(dist_km, 1),
    }


def compute_sun_apparent_ecl_lon_deg(jd_tt: float) -> float:
    """
    Meeus Ch. 25 apparent geocentric solar ecliptic longitude of-date (deg [0, 360)),
    including equation of center, geocentric Earth-Moon barycenter reflex shift
    (+0.00179° * sin(D)), light-time aberration (-20.49"), and nutation in longitude.
    Matches heavens/src/ephemeris/ephemeris.js SSOT.
    """
    T = (jd_tt - 2451545.0) / 36525.0
    T2 = T * T
    L0 = (280.46646 + 36000.76983 * T + 0.0003032 * T2) % 360.0
    M = (357.52911 + 35999.05029 * T - 0.0001537 * T2) % 360.0
    Mr = math.radians(M)
    C = (
        (1.914602 - 0.004817 * T - 0.000014 * T2) * math.sin(Mr)
        + (0.019993 - 0.000101 * T) * math.sin(2.0 * Mr)
        + 0.000289 * math.sin(3.0 * Mr)
    )
    true_lon = L0 + C
    omega = math.radians(125.04 - 1934.136 * T)
    # Geocentric Earth-Moon barycenter reflex shift (+6.44" * sin(D), D = Moon-Sun elongation)
    moon_D = math.radians((297.8501921 + 445267.1114034 * T) % 360.0)
    bary_shift_deg = 0.00179 * math.sin(moon_D)
    return (true_lon + bary_shift_deg - 0.00569 - 0.00478 * math.sin(omega)) % 360.0


_NODE_EPHEMERIS_BRIDGE_SCRIPT = r"""
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const raw = fs.readFileSync(0, 'utf8');
const req = JSON.parse(raw);
const eph = await import(pathToFileURL(req.ephemerisPath).href);
const ts = eph.computeTimeState({ jdUtc: req.jdUtc, lonDeg: req.lonDeg });
const rawBodies = eph.computeSolarSystem(ts, req.latDeg);
const seen = new Set();
const bodies = [];
for (const b of rawBodies || []) {
  if (!b || !b.name || seen.has(b.name)) continue;
  seen.add(b.name);
  bodies.push(b);
}
if (!seen.has('Pluto') && typeof eph.computePluto === 'function') {
  const pluto = eph.computePluto(ts, req.latDeg);
  if (pluto && pluto.name === 'Pluto') bodies.push(pluto);
}
const enriched = bodies.map((b) => {
  const altDeg = Number(b.altDeg);
  const refractedAltDeg = typeof eph.applyAtmosphericRefractionDeg === 'function'
    ? eph.applyAtmosphericRefractionDeg(altDeg)
    : altDeg;
  return {
    name: b.name,
    symbol: b.symbol || null,
    ra_deg: Number(Number(b.raDeg).toFixed(6)),
    dec_deg: Number(Number(b.decDeg).toFixed(6)),
    ecl_lon_deg: b.eclLonDeg != null ? Number(Number(b.eclLonDeg).toFixed(6)) : null,
    alt_deg: Number(altDeg.toFixed(5)),
    refracted_alt_deg: Number(Number(refractedAltDeg).toFixed(5)),
    az_deg: Number(Number(b.azDeg).toFixed(5)),
    u: Number(Number(b.u).toFixed(6)),
    v: Number(Number(b.v).toFixed(6)),
    x: Number(Number(b.u).toFixed(6)),
    y: Number(Number(b.v).toFixed(6)),
    r: Number(Number(b.r).toFixed(6)),
    mag: b.mag != null ? Number(Number(b.mag).toFixed(2)) : null,
    visible: Boolean(b.visible ?? (altDeg >= 0.0)),
    is_retrograde: Boolean(b.isRetrograde),
    ...(b.phaseFrac != null ? { phase_frac: Number(Number(b.phaseFrac).toFixed(4)) } : {}),
    ...(b.phasePct != null ? { phase_pct: Number(Number(b.phasePct).toFixed(1)) } : {}),
    ...(b.phaseName != null ? { phase_name: b.phaseName } : {}),
    ...(b.waxing != null ? { waxing: Boolean(b.waxing) } : {}),
    ...(b.elongationDeg != null ? { elongation_deg: Number(Number(b.elongationDeg).toFixed(2)) } : {}),
    ...(b.distKm != null ? { dist_km: Number(Number(b.distKm).toFixed(1)) } : {}),
    ...(b.moonBrightLimbPaDiscDeg != null ? { moon_bright_limb_pa_disc_deg: Number(Number(b.moonBrightLimbPaDiscDeg).toFixed(4)) } : {}),
    ...(b.moonBrightLimbTangentDiscDeg != null ? { moon_bright_limb_tangent_disc_deg: Number(Number(b.moonBrightLimbTangentDiscDeg).toFixed(4)) } : {}),
    engine_source: 'heavens_vsop87b_node_bridge',
  };
});
process.stdout.write(JSON.stringify({
  time_state: {
    jd_utc: ts.jdUtc,
    jd_tt: ts.jdTt,
    delta_t_sec: ts.deltaTSec,
    gmst_deg: ts.gmstDeg,
    gast_deg: ts.gastDeg ?? ts.gmstDeg,
    lst_deg: ts.lstDeg,
    obliquity_deg: ts.obliquityDeg,
    true_obliquity_deg: ts.trueObliquityDeg ?? ts.obliquityDeg,
  },
  planets: enriched,
}));
"""


def _compute_solar_system_via_node(
    time_state: Dict[str, Any],
    lat_deg: float,
) -> Optional[List[Dict[str, Any]]]:
    """
    Exact Node ESM bridge to `heavens/src/ephemeris/ephemeris.js` (VSOP87B + DE441 Pluto
    + 60-term ELP + IAU 2006 + nutation + atmospheric refraction) for < 1" parity with Web.
    Returns None cleanly if Node or the repo ephemeris module is unavailable.
    """
    if os.environ.get("PATHFINDR_EPHEMERIS_NO_NODE") == "1":
        return None
    if not _HEAVENS_EPHEMERIS_JS.exists():
        return None
    node_bin = shutil.which("node")
    if not node_bin:
        return None

    jd_utc = float(time_state["jd_utc"])
    if "lon_deg" in time_state and time_state["lon_deg"] is not None:
        lon_deg = float(time_state["lon_deg"])
    else:
        lon_deg = ((float(time_state["lst_deg"]) - float(time_state["gmst_deg"]) + 180.0) % 360.0) - 180.0

    payload = json.dumps({
        "ephemerisPath": str(_HEAVENS_EPHEMERIS_JS),
        "jdUtc": jd_utc,
        "lonDeg": lon_deg,
        "latDeg": float(lat_deg),
    })
    try:
        proc = subprocess.run(
            [node_bin, "--input-type=module", "-e", _NODE_EPHEMERIS_BRIDGE_SCRIPT],
            input=payload,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=15,
            check=False,
        )
        if proc.returncode != 0 or not proc.stdout.strip():
            return None
        parsed = json.loads(proc.stdout)
        planets = parsed.get("planets")
        if not isinstance(planets, list) or len(planets) < 10:
            return None
        # Fill in symbol fallback and bright-limb tangent angles if not emitted by Node
        sun_obj = next((b for b in planets if b.get("name") == "Sun"), None)
        moon_obj = next((b for b in planets if b.get("name") == "Moon"), None)
        for b in planets:
            if not b.get("symbol"):
                b["symbol"] = _PLANET_SYMBOLS.get(b.get("name", ""), "")
        if moon_obj and sun_obj and "moon_bright_limb_pa_disc_deg" not in moon_obj:
            chord_deg = math.degrees(math.atan2(sun_obj["v"] - moon_obj["v"], sun_obj["u"] - moon_obj["u"]))
            vm = _radec_to_unit_vec(moon_obj["ra_deg"], moon_obj["dec_deg"])
            vs = _radec_to_unit_vec(sun_obj["ra_deg"], sun_obj["dec_deg"])
            dot_ms = vm[0] * vs[0] + vm[1] * vs[1] + vm[2] * vs[2]
            tx, ty, tz = vs[0] - dot_ms * vm[0], vs[1] - dot_ms * vm[1], vs[2] - dot_ms * vm[2]
            tn = math.sqrt(tx * tx + ty * ty + tz * tz)
            if tn > 1e-12:
                step = math.radians(0.05)
                ra_step, dec_step = _unit_vec_to_radec(
                    vm[0] + step * tx / tn, vm[1] + step * ty / tn, vm[2] + step * tz / tn
                )
                lst_use = float((parsed.get("time_state") or {}).get("lst_deg", time_state["lst_deg"]))
                u_step, v_step, _, _ = ra_dec_to_disc(ra_step, dec_step, lst_use, lat_deg)
                tangent_deg = math.degrees(math.atan2(v_step - moon_obj["v"], u_step - moon_obj["u"]))
            else:
                tangent_deg = chord_deg
            moon_obj["moon_bright_limb_pa_disc_deg"] = round(chord_deg, 4)
            moon_obj["moon_bright_limb_tangent_disc_deg"] = round(tangent_deg, 4)
        return planets
    except Exception:
        return None


def compute_solar_system(time_state: Dict[str, Any], lat_deg: float) -> List[Dict[str, Any]]:
    """
    Compute Sun, Moon, and all 8 planets + Pluto (10 bodies total) for the given time_state & latitude.
    Prefers exact Node ESM bridge to `heavens/src/ephemeris/ephemeris.js` (VSOP87B + DE441 Pluto
    + 60-term ELP + IAU 2006 + nutation + atmospheric refraction) for < 1" parity with Web;
    falls back cleanly to standalone Python analytical math only if Node is unavailable.
    """
    bridged = _compute_solar_system_via_node(time_state, lat_deg)
    if bridged is not None:
        return bridged

    jd_tt = time_state["jd_tt"]
    jd_utc = time_state["jd_utc"]
    lst_deg = time_state["lst_deg"]
    t_c = (jd_tt - 2451545.0) / 36525.0

    xe, ye, ze = _heliocentric_ecliptic_xyz("Earth", t_c)

    # Sun: derive apparent equatorial (ra_deg, dec_deg) directly from the exact same
    # apparent solar ecliptic longitude + true obliquity (Meeus Eq. 25.8) so zero frame split occurs!
    sun_ecl_lon_date = compute_sun_apparent_ecl_lon_deg(jd_tt)
    omega_rad = math.radians(125.04 - 1934.136 * t_c)
    sun_true_eps_rad = math.radians(mean_obliquity_deg(jd_tt) + 0.00256 * math.cos(omega_rad))
    sun_lam_rad = math.radians(sun_ecl_lon_date)
    sun_ra = math.degrees(
        math.atan2(math.sin(sun_lam_rad) * math.cos(sun_true_eps_rad), math.cos(sun_lam_rad))
    ) % 360.0
    sun_dec = math.degrees(
        math.asin(max(-1.0, min(1.0, math.sin(sun_true_eps_rad) * math.sin(sun_lam_rad))))
    )
    sun_alt, sun_az = ra_dec_to_alt_az(sun_ra, sun_dec, lst_deg, lat_deg)
    sun_u, sun_v, sun_r = alt_az_to_disc(sun_alt, sun_az)

    results: List[Dict[str, Any]] = [
        {
            "name": "Sun",
            "symbol": _PLANET_SYMBOLS["Sun"],
            "ra_deg": round(sun_ra, 5),
            "dec_deg": round(sun_dec, 5),
            "ecl_lon_deg": round(sun_ecl_lon_date, 5),
            "alt_deg": round(sun_alt, 4),
            "az_deg": round(sun_az, 4),
            "u": round(sun_u, 6),
            "v": round(sun_v, 6),
            "x": round(sun_u, 6),
            "y": round(sun_v, 6),
            "r": round(sun_r, 6),
            "mag": -26.74,
            "visible": sun_alt >= 0.0,
        }
    ]

    # Moon
    moon_obj = _compute_moon_topocentric(jd_tt, jd_utc, lst_deg, lat_deg, sun_ecl_lon_date)
    # Dynamic Moon crescent bright-limb angle in stereographic disc coordinates (T2-M2):
    # 1) Direct stereographic vector Moon -> Sun: atan2(v_sun - v_moon, u_sun - u_moon)
    chord_deg = math.degrees(math.atan2(sun_v - moon_obj["v"], sun_u - moon_obj["u"]))
    # 2) Exact conformal spherical great-circle tangent at Moon pointing toward Sun
    vm = _radec_to_unit_vec(moon_obj["ra_deg"], moon_obj["dec_deg"])
    vs = _radec_to_unit_vec(sun_ra, sun_dec)
    dot_ms = vm[0] * vs[0] + vm[1] * vs[1] + vm[2] * vs[2]
    tx, ty, tz = vs[0] - dot_ms * vm[0], vs[1] - dot_ms * vm[1], vs[2] - dot_ms * vm[2]
    tn = math.sqrt(tx * tx + ty * ty + tz * tz)
    if tn > 1e-12:
        step = math.radians(0.05)
        ra_step, dec_step = _unit_vec_to_radec(
            vm[0] + step * tx / tn, vm[1] + step * ty / tn, vm[2] + step * tz / tn
        )
        u_step, v_step, _, _ = ra_dec_to_disc(ra_step, dec_step, lst_deg, lat_deg)
        tangent_deg = math.degrees(math.atan2(v_step - moon_obj["v"], u_step - moon_obj["u"]))
    else:
        tangent_deg = chord_deg
    moon_obj["moon_bright_limb_pa_disc_deg"] = round(chord_deg, 4)
    moon_obj["moon_bright_limb_tangent_disc_deg"] = round(tangent_deg, 4)
    results.append(moon_obj)

    # Planets
    for name in ("Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"):
        xp, yp, zp = _heliocentric_ecliptic_xyz(name, t_c)
        dx, dy, dz = xp - xe, yp - ye, zp - ze
        r_au = math.sqrt(xp * xp + yp * yp + zp * zp)
        delta_au = math.sqrt(dx * dx + dy * dy + dz * dz)

        # Light-time correction (1 AU / c ≈ 0.0057755 days)
        t_lt = t_c - (0.0057755183 * delta_au) / 36525.0
        xp, yp, zp = _heliocentric_ecliptic_xyz(name, t_lt)
        dx, dy, dz = xp - xe, yp - ye, zp - ze
        r_au = math.sqrt(xp * xp + yp * yp + zp * zp)
        delta_au = math.sqrt(dx * dx + dy * dy + dz * dz)

        # Phase angle
        r_e = math.sqrt(xe * xe + ye * ye + ze * ze)
        cos_phase = (r_au * r_au + delta_au * delta_au - r_e * r_e) / max(1e-9, 2.0 * r_au * delta_au)
        phase_deg = math.degrees(math.acos(max(-1.0, min(1.0, cos_phase))))

        ra_j2000, dec_j2000, _ = _ecliptic_j2000_to_eq_j2000(dx, dy, dz)
        ra_d, dec_d = precess_j2000_to_date(ra_j2000, dec_j2000, jd_utc)
        alt_d, az_d = ra_dec_to_alt_az(ra_d, dec_d, lst_deg, lat_deg)
        u, v, r = alt_az_to_disc(alt_d, az_d)
        mag = _planet_visual_mag(name, r_au, delta_au, phase_deg)

        results.append(
            {
                "name": name,
                "symbol": _PLANET_SYMBOLS[name],
                "ra_deg": round(ra_d, 5),
                "dec_deg": round(dec_d, 5),
                "alt_deg": round(alt_d, 4),
                "az_deg": round(az_d, 4),
                "u": round(u, 6),
                "v": round(v, 6),
                "x": round(u, 6),
                "y": round(v, 6),
                "r": round(r, 6),
                "mag": round(mag, 2),
                "visible": alt_d >= 0.0,
                "phase_frac": round(0.5 * (1.0 + math.cos(math.radians(phase_deg))), 4),
            }
        )

    return results


# =============================================================================
# 4. GEOMETRIC CLIPPING TO UNIT HORIZON DISC (r <= 1.0)
# =============================================================================

def _clip_segment_to_unit_disc(
    p1: Tuple[float, float],
    p2: Tuple[float, float],
    r_max: float = 1.0,
) -> Optional[Tuple[Tuple[float, float], Tuple[float, float]]]:
    """Exact line-segment clip against circle u^2 + v^2 <= r_max^2."""
    x1, y1 = p1
    x2, y2 = p2
    dx = x2 - x1
    dy = y2 - y1
    a = dx * dx + dy * dy
    if a < 1e-16:
        return (p1, p2) if (x1 * x1 + y1 * y1) <= r_max * r_max else None

    b = 2.0 * (x1 * dx + y1 * dy)
    c = x1 * x1 + y1 * y1 - r_max * r_max
    disc = b * b - 4.0 * a * c
    if disc < 0.0:
        return None

    sq = math.sqrt(max(0.0, disc))
    t0 = (-b - sq) / (2.0 * a)
    t1 = (-b + sq) / (2.0 * a)
    lo = max(0.0, t0)
    hi = min(1.0, t1)
    if hi < lo:
        return None
    q1 = (x1 + lo * dx, y1 + lo * dy)
    q2 = (x1 + hi * dx, y1 + hi * dy)
    return q1, q2


def clip_polyline_to_disc(
    pts: Sequence[Tuple[float, float]],
    r_max: float = 1.0,
    max_step: float = 0.65,
) -> List[List[List[float]]]:
    """
    Split and clip a 2D stereographic polyline cleanly to r <= r_max with zero
    horizon chord-crossing artifacts. Also rejects giant nadir-jump chords.
    """
    if len(pts) < 2:
        return []
    polylines: List[List[List[float]]] = []
    cur: List[List[float]] = []

    for i in range(len(pts) - 1):
        p1, p2 = pts[i], pts[i + 1]
        # Skip degenerate nadir wrap jumps if both are far outside
        if math.hypot(p1[0], p1[1]) > 3.0 and math.hypot(p2[0], p2[1]) > 3.0:
            if cur:
                if len(cur) >= 2:
                    polylines.append(cur)
                cur = []
            continue
        clipped = _clip_segment_to_unit_disc(p1, p2, r_max=r_max)
        if clipped is None:
            if cur:
                if len(cur) >= 2:
                    polylines.append(cur)
                cur = []
            continue
        q1, q2 = clipped
        if math.hypot(q2[0] - q1[0], q2[1] - q1[1]) > max_step:
            if cur:
                if len(cur) >= 2:
                    polylines.append(cur)
                cur = []
            continue
        if not cur:
            cur = [[round(q1[0], 5), round(q1[1], 5)], [round(q2[0], 5), round(q2[1], 5)]]
        else:
            last = cur[-1]
            if math.hypot(q1[0] - last[0], q1[1] - last[1]) < 1e-4:
                cur.append([round(q2[0], 5), round(q2[1], 5)])
            else:
                if len(cur) >= 2:
                    polylines.append(cur)
                cur = [[round(q1[0], 5), round(q1[1], 5)], [round(q2[0], 5), round(q2[1], 5)]]

    if len(cur) >= 2:
        polylines.append(cur)
    return _stitch_polylines(polylines)


def _stitch_polylines(polylines: List[List[List[float]]], tol: float = 1e-3) -> List[List[List[float]]]:
    """Merge any two polylines whose endpoints meet (e.g., 0°/360° wrap seam above horizon)."""
    if len(polylines) <= 1:
        return polylines
    segs = [list(s) for s in polylines]
    changed = True
    while changed and len(segs) > 1:
        changed = False
        for i in range(len(segs)):
            for j in range(len(segs)):
                if i == j:
                    continue
                if math.hypot(segs[i][-1][0] - segs[j][0][0], segs[i][-1][1] - segs[j][0][1]) <= tol:
                    segs[i] = segs[i] + segs[j][1:]
                    segs.pop(j)
                    changed = True
                    break
            if changed:
                break
    return segs


def _radec_to_unit_vec(ra_deg: float, dec_deg: float) -> Tuple[float, float, float]:
    r = math.radians(ra_deg)
    d = math.radians(dec_deg)
    cd = math.cos(d)
    return cd * math.cos(r), cd * math.sin(r), math.sin(d)


def _unit_vec_to_radec(x: float, y: float, z: float) -> Tuple[float, float]:
    n = math.sqrt(x * x + y * y + z * z)
    if n < 1e-12:
        return 0.0, 0.0
    x, y, z = x / n, y / n, z / n
    ra = math.degrees(math.atan2(y, x)) % 360.0
    dec = math.degrees(math.asin(max(-1.0, min(1.0, z))))
    return ra, dec


def densify_spherical_ring(
    lon_lat_pts: Sequence[Sequence[float]],
    max_deg: float = 1.5,
) -> List[Tuple[float, float]]:
    """Densify a spherical polyline/ring along great-circle arcs so edges curve smoothly."""
    out: List[Tuple[float, float]] = []
    n = len(lon_lat_pts)
    if n == 0:
        return out
    for i in range(n - 1):
        ra1, dec1 = lon_lat_pts[i][0] % 360.0, float(lon_lat_pts[i][1])
        ra2, dec2 = lon_lat_pts[i + 1][0] % 360.0, float(lon_lat_pts[i + 1][1])
        v1 = _radec_to_unit_vec(ra1, dec1)
        v2 = _radec_to_unit_vec(ra2, dec2)
        dot = max(-1.0, min(1.0, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]))
        ang_deg = math.degrees(math.acos(dot))
        steps = max(1, int(math.ceil(ang_deg / max_deg)))
        for s in range(steps):
            t = s / steps
            if ang_deg < 1e-4:
                out.append((ra1, dec1))
            else:
                # Linear blend + normalize (accurate for small angular steps & fast)
                vx = (1.0 - t) * v1[0] + t * v2[0]
                vy = (1.0 - t) * v1[1] + t * v2[1]
                vz = (1.0 - t) * v1[2] + t * v2[2]
                out.append(_unit_vec_to_radec(vx, vy, vz))
    out.append((lon_lat_pts[-1][0] % 360.0, float(lon_lat_pts[-1][1])))
    return out


# =============================================================================
# 5. GREAT CIRCLES, GRATICULE & HORIZON TICKS
# =============================================================================

def build_great_circles_and_graticule(
    lst_deg: float,
    lat_deg: float,
    obliquity_deg: float,
) -> Tuple[Dict[str, Any], Dict[str, Any], List[Dict[str, Any]]]:
    """
    Build Ecliptic, Celestial Equator, Local Meridian (with 15° ticks & tangents),
    RA/Dec graticule arcs, and Horizon azimuth + RA intersection ticks.
    """
    eps = math.radians(obliquity_deg)

    def _ecliptic_pt(lam_deg: float) -> Tuple[float, float]:
        lam = math.radians(lam_deg)
        ra = math.degrees(math.atan2(math.sin(lam) * math.cos(eps), math.cos(lam))) % 360.0
        dec = math.degrees(math.asin(max(-1.0, min(1.0, math.sin(eps) * math.sin(lam)))))
        u, v, _, _ = ra_dec_to_disc(ra, dec, lst_deg, lat_deg)
        return u, v

    def _equator_pt(ra_deg: float) -> Tuple[float, float]:
        u, v, _, _ = ra_dec_to_disc(ra_deg, 0.0, lst_deg, lat_deg)
        return u, v

    def _bisect_horizon_crossing(pt_fn, deg_out: float, deg_in: float) -> Tuple[float, float, float]:
        """Binary-search exact r = 1.0 (alt = 0°) crossing between deg_out (r>1) and deg_in (r<=1)."""
        lo, hi = deg_out, deg_in
        # Unwrap across 0/360 boundary if needed
        if hi - lo > 180.0:
            lo += 360.0
        elif lo - hi > 180.0:
            hi += 360.0
        for _ in range(52):
            mid = 0.5 * (lo + hi)
            um, vm = pt_fn(mid % 360.0)
            if math.hypot(um, vm) <= 1.0:
                hi = mid
            else:
                lo = mid
        deg_exact = (0.5 * (lo + hi)) % 360.0
        ue, ve = pt_fn(deg_exact)
        rn = math.hypot(ue, ve)
        if rn > 1e-12:
            ue, ve = ue / rn, ve / rn  # Force exact r = 1.000000 on horizon rim
        return ue, ve, deg_exact

    def _continuous_deg_samples(pt_fn) -> Tuple[List[List[float]], List[List[List[float]]]]:
        """
        Return BOTH:
          - pts_deg: contiguous horizon-to-horizon [u, v, deg] at exact entry (r=1.0),
            all interior 1° sky-angle steps, and exact exit (r=1.0)
          - dense_segs: 0.5°-sampled polyline starting and ending at exact r = 1.000000
        Guarantees zero horizon stub gaps (B5).
        """
        raw = []
        for deg in range(360):
            u, v = pt_fn(float(deg))
            raw.append((deg, u, v, math.hypot(u, v) <= 1.0))

        # Find transition from outside (r > 1) to inside (r <= 1)
        start_idx = None
        for i in range(360):
            if raw[i][3] and not raw[(i - 1) % 360][3]:
                start_idx = i
                break
        if start_idx is None:
            # Either completely above or completely below horizon
            inside_all = [r for r in raw if r[3]]
            if not inside_all:
                return [], []
            pts_deg = [[round(u, 6), round(v, 6), deg] for deg, u, v, _ in raw]
            dense = [[round(pt_fn(k * 0.5)[0], 6), round(pt_fn(k * 0.5)[1], 6)] for k in range(721)]
            return pts_deg, [dense]

        # Collect contiguous inside integer degrees
        inside_degs = []
        for k in range(360):
            deg, u, v, inside = raw[(start_idx + k) % 360]
            if inside:
                inside_degs.append((deg, u, v))
            elif inside_degs:
                break

        first_in_deg = float(inside_degs[0][0])
        prev_out_deg = float((inside_degs[0][0] - 1) % 360)
        last_in_deg = float(inside_degs[-1][0])
        next_out_deg = float((inside_degs[-1][0] + 1) % 360)

        u_ent, v_ent, deg_ent = _bisect_horizon_crossing(pt_fn, prev_out_deg, first_in_deg)
        u_ext, v_ext, deg_ext = _bisect_horizon_crossing(pt_fn, next_out_deg, last_in_deg)

        # Build horizon-flush pts_deg
        pts_deg: List[List[float]] = [[round(u_ent, 6), round(v_ent, 6), round(deg_ent, 4)]]
        for deg, u, v in inside_degs:
            # Avoid duplicate if crossing lands right on integer degree
            if math.hypot(u - u_ent, v - v_ent) > 1e-5 and math.hypot(u - u_ext, v - v_ext) > 1e-5:
                pts_deg.append([round(u, 6), round(v, 6), deg])
        pts_deg.append([round(u_ext, 6), round(v_ext, 6), round(deg_ext, 4)])

        # Build horizon-flush dense 0.5° polyline from exact deg_ent -> deg_ext
        span = (deg_ext - deg_ent) % 360.0
        n_steps = max(2, int(round(span * 2.0)))
        dense: List[List[float]] = [[round(u_ent, 6), round(v_ent, 6)]]
        for s in range(1, n_steps):
            d_cur = (deg_ent + span * (s / n_steps)) % 360.0
            uc, vc = pt_fn(d_cur)
            if math.hypot(uc, vc) <= 1.000001:
                dense.append([round(uc, 6), round(vc, 6)])
        dense.append([round(u_ext, 6), round(v_ext, 6)])
        return pts_deg, [dense]

    # Ecliptic curve (horizon-flush exact r=1.000000 endpoints)
    ecl_pts_deg, ecl_segs = _continuous_deg_samples(_ecliptic_pt)
    ecl_ticks: List[Dict[str, Any]] = []
    for deg in range(0, 360, 15):
        u, v = _ecliptic_pt(float(deg))
        if math.hypot(u, v) <= 0.992:
            u2, v2 = _ecliptic_pt(deg + 0.5)
            u1, v1 = _ecliptic_pt(deg - 0.5)
            tang = math.degrees(math.atan2(v2 - v1, u2 - u1))
            ecl_ticks.append(
                {"deg": deg, "u": round(u, 5), "v": round(v, 5), "tangent_deg": round(tang, 2)}
            )

    # Celestial Equator curve (horizon-flush exact r=1.000000 endpoints)
    eq_pts_deg, eq_segs = _continuous_deg_samples(_equator_pt)
    eq_ticks: List[Dict[str, Any]] = []
    for deg in range(0, 360, 15):
        u, v = _equator_pt(float(deg))
        if math.hypot(u, v) <= 0.992:
            u2, v2 = _equator_pt(deg + 0.5)
            u1, v1 = _equator_pt(deg - 0.5)
            tang = math.degrees(math.atan2(v2 - v1, u2 - u1))
            eq_ticks.append(
                {"deg": deg, "u": round(u, 5), "v": round(v, 5), "tangent_deg": round(tang, 2)}
            )

    # Local Meridian: straight vertical line u=0 from South (v=-1.0) to North (v=+1.0)
    # Valid in BOTH hemispheres: South horizon dec = |lat| - 90°, North horizon dec = 90° - |lat|
    meridian_segs = [[[0.0, round(-1.0 + i * 0.02, 5)] for i in range(101)]]
    south_dec_exact = round(abs(lat_deg) - 90.0, 4)
    north_dec_exact = round(90.0 - abs(lat_deg), 4)
    meridian_pts_deg: List[List[float]] = [[0.0, -1.0, south_dec_exact]]
    if lat_deg < 0.0:
        # Southern Hemisphere: South horizon -> SCP (-90°) via lower culmination (RA = LST + 180°),
        # then SCP (-90°) -> Zenith -> North horizon via upper culmination (RA = LST)
        for dec in range(-1, -90, -1):
            u, v, alt, _ = ra_dec_to_disc((lst_deg + 180.0) % 360.0, float(dec), lst_deg, lat_deg)
            if alt > 0.01 and abs(v) < 0.9999:
                meridian_pts_deg.append([round(u, 6), round(v, 6), dec])
        for dec in range(-90, 91, 1):
            u, v, alt, _ = ra_dec_to_disc(lst_deg, float(dec), lst_deg, lat_deg)
            if alt > 0.01 and abs(v) < 0.9999:
                meridian_pts_deg.append([round(u, 6), round(v, 6), dec])
    else:
        # Northern Hemisphere: South horizon -> Zenith -> NCP (+90°) via upper culmination (RA = LST),
        # then NCP (+90°) -> North horizon via lower culmination (RA = LST + 180°)
        for dec in range(-90, 91, 1):
            u, v, alt, _ = ra_dec_to_disc(lst_deg, float(dec), lst_deg, lat_deg)
            if alt > 0.01 and abs(v) < 0.9999:
                meridian_pts_deg.append([round(u, 6), round(v, 6), dec])
        for dec in range(89, 0, -1):
            u, v, alt, _ = ra_dec_to_disc((lst_deg + 180.0) % 360.0, float(dec), lst_deg, lat_deg)
            if alt > 0.01 and abs(v) < 0.9999:
                meridian_pts_deg.append([round(u, 6), round(v, 6), dec])
    meridian_pts_deg.append([0.0, 1.0, north_dec_exact])
    meridian_ticks: List[Dict[str, Any]] = []
    # Upper culmination (RA = LST) for dec from -90 to +90
    for dec in range(-90, 91, 15):
        u, v, alt, _ = ra_dec_to_disc(lst_deg, float(dec), lst_deg, lat_deg)
        if alt >= 0.5 and math.hypot(u, v) <= 0.992:
            meridian_ticks.append(
                {"deg": dec, "branch": "upper", "u": round(u, 5), "v": round(v, 5), "tangent_deg": 90.0}
            )
    # Lower culmination (RA = LST + 180) between elevated Celestial Pole and poleward horizon (circumpolar!)
    lower_decs = range(-75, 0, 15) if lat_deg < 0.0 else range(75, 0, -15)
    for dec in lower_decs:
        u, v, alt, _ = ra_dec_to_disc((lst_deg + 180.0) % 360.0, float(dec), lst_deg, lat_deg)
        if alt >= 0.5 and math.hypot(u, v) <= 0.992:
            meridian_ticks.append(
                {"deg": dec, "branch": "lower", "u": round(u, 5), "v": round(v, 5), "tangent_deg": 90.0}
            )

    great_circles = {
        "ecliptic": ecl_segs,
        "equator": eq_segs,
        "meridian": meridian_segs,
        "ecliptic_ticks": ecl_ticks,
        "equator_ticks": eq_ticks,
        "meridian_ticks": meridian_ticks,
        "ecliptic_pts_deg": ecl_pts_deg,
        "equator_pts_deg": eq_pts_deg,
        "meridian_pts_deg": meridian_pts_deg,
    }

    # Graticule: RA hour circles every 15° (Dec -80°..+80°) & Dec parallels every 15°
    ra_lines: List[Dict[str, Any]] = []
    for ra_deg in range(0, 360, 15):
        pts = [ra_dec_to_disc(float(ra_deg), dec * 1.0, lst_deg, lat_deg)[:2] for dec in range(-80, 81, 1)]
        segs = clip_polyline_to_disc(pts, r_max=1.0)
        if segs:
            ra_lines.append({"ra_deg": ra_deg, "segments": segs})

    dec_circles: List[Dict[str, Any]] = []
    for dec_deg in (-75, -60, -45, -30, -15, 15, 30, 45, 60, 75):
        pts = [ra_dec_to_disc(float(ra), float(dec_deg), lst_deg, lat_deg)[:2] for ra in range(0, 361, 1)]
        segs = clip_polyline_to_disc(pts, r_max=1.0)
        if segs:
            dec_circles.append({"dec_deg": dec_deg, "segments": segs})

    graticule = {
        "ra_lines": ra_lines,
        "dec_circles": dec_circles,
    }

    # Horizon ticks: exact horizon RA degree markers (every 15° RA where hour circle crosses horizon)
    # Plus exact azimuth reference points every 15° (0=N, 90=E on left, 180=S, 270=W on right)
    horizon_ticks: List[Dict[str, Any]] = []
    for az in range(0, 360, 5):
        u, v, _ = alt_az_to_disc(0.0, float(az))
        # Compute RA/Dec of horizon point at this Az
        # sin(dec) = cos(lat)*cos(az)
        lat_r = math.radians(lat_deg)
        az_r = math.radians(az)
        dec_h = math.asin(max(-1.0, min(1.0, math.cos(lat_r) * math.cos(az_r))))
        ha_h = math.atan2(-math.sin(az_r), -math.sin(lat_r) * math.cos(az_r))
        ra_h = (lst_deg - math.degrees(ha_h)) % 360.0
        horizon_ticks.append(
            {
                "az_deg": az,
                "u": round(u, 5),
                "v": round(v, 5),
                "ra_deg": round(ra_h, 2),
                "dec_deg": round(math.degrees(dec_h), 2),
                "major": (az % 15 == 0),
                "cardinal": {0: "N", 90: "E", 180: "S", 270: "W"}.get(az, ""),
            }
        )

    return great_circles, graticule, horizon_ticks


# =============================================================================
# 6. MILKY WAY POLYGONS & ORGANIC ASA SMITH STIPPLE SAMPLING
# =============================================================================

def _clip_spherical_multipolygon_to_disc(
    mp_coords: List[Any],
    lst_deg: float,
    lat_deg: float,
    jd_utc: float,
    disc_poly: Polygon,
) -> Any:
    """
    Project a GeoJSON MultiPolygon on the celestial sphere to the stereographic
    unit disc and clip cleanly against `disc_poly` with zero chord artifacts.
    """
    polys: List[Polygon] = []
    for poly_rings in mp_coords:
        if not poly_rings:
            continue
        # d3-celestial mw.json stores detached Milky Way islands as sibling rings in poly_rings
        # (not polygon holes), so treat each ring as its own exterior island ring.
        for ring in poly_rings:
            if not ring:
                continue
            ext_dens = densify_spherical_ring(ring, max_deg=1.5)
            # Skip rings completely below -25° altitude (never touch horizon)
            ext_proj = [ra_dec_to_disc(ra, dec, lst_deg, lat_deg, jd_utc=jd_utc) for ra, dec in ext_dens]
            if all(p[2] < -25.0 for p in ext_proj):
                continue
            ext_2d = [(p[0], p[1]) for p in ext_proj]
            if len(ext_2d) < 4:
                continue
            try:
                g = Polygon(ext_2d)
                if not g.is_valid:
                    g = g.buffer(0)
                clipped = g.intersection(disc_poly)
                if not clipped.is_empty:
                    polys.append(clipped)
            except Exception:
                continue

    if not polys:
        return Polygon()
    merged = unary_union(polys)
    if not merged.is_valid:
        merged = merged.buffer(0)
    return merged


def _geom_to_polygon_coords(geom: Any) -> List[List[List[List[float]]]]:
    """Convert Shapely Polygon/MultiPolygon to [[[u, v], ...], ...] (exterior + holes)."""
    if geom.is_empty:
        return []
    geoms = []
    if isinstance(geom, Polygon):
        geoms = [geom]
    elif isinstance(geom, MultiPolygon):
        geoms = list(geom.geoms)
    elif hasattr(geom, "geoms"):
        for g in geom.geoms:
            if isinstance(g, Polygon):
                geoms.append(g)
            elif isinstance(g, MultiPolygon):
                geoms.extend(list(g.geoms))

    out: List[List[List[List[float]]]] = []
    for p in geoms:
        if p.area < 1e-5:
            continue
        rings = [[[round(x, 5), round(y, 5)] for x, y in p.exterior.coords]]
        for interior in p.interiors:
            if len(interior.coords) >= 4:
                rings.append([[round(x, 5), round(y, 5)] for x, y in interior.coords])
        out.append(rings)
    return out


def build_milky_way(
    mw_path: Path,
    lst_deg: float,
    lat_deg: float,
    jd_utc: float,
    target_stipples: int = 24000,
) -> Tuple[List[Dict[str, Any]], List[List[float]]]:
    """
    Project & horizon-clip the 5 Milky Way isophote tiers (`ol1`..`ol5`),
    and sample organic Asa Smith-style edge + core stipples `[u, v, weight]`.
    """
    with mw_path.open("r", encoding="utf-8") as f:
        mw_data = json.load(f)

    disc_poly = Point(0.0, 0.0).buffer(1.0, resolution=128)
    inner_clip = Point(0.0, 0.0).buffer(0.996, resolution=128)

    tiers: List[Dict[str, Any]] = []
    tier_geoms: List[Tuple[int, str, Any]] = []

    for idx, feat in enumerate(mw_data["features"], start=1):
        fid = feat.get("id", f"ol{idx}")
        clipped = _clip_spherical_multipolygon_to_disc(
            feat["geometry"]["coordinates"], lst_deg, lat_deg, jd_utc, disc_poly
        )
        poly_coords = _geom_to_polygon_coords(clipped)
        tiers.append(
            {
                "id": fid,
                "level": idx,
                "area": round(float(clipped.area), 5) if not clipped.is_empty else 0.0,
                "polygons": poly_coords,
            }
        )
        if not clipped.is_empty:
            tier_geoms.append((idx, fid, clipped.intersection(inner_clip)))

    # Sample organic stipple points:
    # 1) Edge-contour stipple bands along boundaries of ol1..ol5 (Asa Smith look!)
    # 2) Interior density stipples weighted by isophote tier
    rng = np.random.default_rng(18502026)
    stipples: List[List[float]] = []

    # Boundary contour stipples (~35% of budget)
    edge_spacing_by_level = {1: 0.0055, 2: 0.0065, 3: 0.0075, 4: 0.0085, 5: 0.010}
    weight_by_level = {1: 0.55, 2: 0.72, 3: 0.85, 4: 0.95, 5: 1.0}

    for level, _fid, geom in tier_geoms:
        if geom.is_empty:
            continue
        spacing = edge_spacing_by_level.get(level, 0.007)
        w = weight_by_level.get(level, 0.75)
        polys = [geom] if isinstance(geom, Polygon) else [g for g in getattr(geom, "geoms", []) if isinstance(g, Polygon)]
        for poly in polys:
            for ring in [poly.exterior] + list(poly.interiors):
                length = ring.length
                n_pts = max(4, int(length / spacing))
                dists = np.linspace(0.0, length, n_pts, endpoint=False)
                for d in dists:
                    pt = ring.interpolate(float(d))
                    # Skip boundary segments lying directly on the horizon rim
                    if math.hypot(pt.x, pt.y) > 0.988:
                        continue
                    # Subtle organic engraving jitter perpendicular/isotropic
                    ju = pt.x + float(rng.normal(0.0, 0.0022))
                    jv = pt.y + float(rng.normal(0.0, 0.0022))
                    if ju * ju + jv * jv < 0.992 * 0.992:
                        stipples.append([round(ju, 5), round(jv, 5), round(w, 2)])

    # Interior area stipples (~remaining budget, proportional to tier area * density)
    remaining = max(4000, target_stipples - len(stipples))
    density_mult = {1: 1.0, 2: 1.6, 3: 2.3, 4: 3.0, 5: 3.8}
    total_weighted_area = sum(float(g.area) * density_mult.get(lvl, 1.0) for lvl, _, g in tier_geoms if not g.is_empty)

    if total_weighted_area > 1e-6:
        for level, _fid, geom in tier_geoms:
            if geom.is_empty or geom.area < 1e-5:
                continue
            share = (float(geom.area) * density_mult.get(level, 1.0)) / total_weighted_area
            n_target = int(round(remaining * share))
            if n_target <= 0:
                continue
            minx, miny, maxx, maxy = geom.bounds
            bbox_area = max(1e-6, (maxx - minx) * (maxy - miny))
            fill_ratio = max(0.02, float(geom.area) / bbox_area)
            # Vectorized rejection sampling in batches
            collected = 0
            w_base = weight_by_level.get(level, 0.7)
            from shapely import contains_xy

            attempts = 0
            while collected < n_target and attempts < 12:
                attempts += 1
                batch = int(min(120000, max(500, (n_target - collected) / fill_ratio * 1.35)))
                xs = rng.uniform(minx, maxx, size=batch)
                ys = rng.uniform(miny, maxy, size=batch)
                in_disc = (xs * xs + ys * ys) < (0.994 * 0.994)
                xs = xs[in_disc]
                ys = ys[in_disc]
                if len(xs) == 0:
                    continue
                mask = contains_xy(geom, xs, ys)
                xs_in = xs[mask]
                ys_in = ys[mask]
                take = min(len(xs_in), n_target - collected)
                if take > 0:
                    ws = np.clip(w_base + rng.normal(0.0, 0.12, size=take), 0.35, 1.0)
                    for k in range(take):
                        stipples.append(
                            [round(float(xs_in[k]), 5), round(float(ys_in[k]), 5), round(float(ws[k]), 2)]
                        )
                    collected += take

    return tiers, stipples


# =============================================================================
# 7. STARS (HYG v4.1), CONSTELLATIONS & MESSIER CATALOG
# =============================================================================

def mag_to_tier(mag: float) -> int:
    """
    Strictly consistent half-open magnitude bounds across all 5 legend tiers (T3-B1):
      1st: mag < 1.5
      2nd: 1.5 <= mag < 2.5
      3rd: 2.5 <= mag < 3.5
      4th: 3.5 <= mag < 4.5
      5th: 4.5 <= mag < 5.5
      6th: 5.5 <= mag <= 6.5 (faint background stars)
    """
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


def load_and_project_stars(
    hyg_path: Path,
    lst_deg: float,
    lat_deg: float,
    jd_utc: float,
    mag_limit: float = 6.5,
    star_r_max: float = 0.996,
    dedup_arcsec: float = 60.0,
) -> Tuple[List[Dict[str, Any]], Dict[str, int], Dict[str, Dict[str, Any]], int]:
    """
    Load HYG v4.1 star catalog, exclude Sol and HYG v4.1 supplemental binary companion
    duplicates (id >= 118000), precess J2000 -> epoch, project to disc, deduplicate any
    fainter star within `dedup_arcsec` (default 60") of a brighter star (T3-B1), and
    clip visible stars + counts at exact `r <= star_r_max` (0.996) to match Blender
    rendering 1:1 (M5).

    Returns:
      - visible_stars: deduplicated stars with mag <= mag_limit and r <= star_r_max
      - counts_by_mag: {"1": ..., "2": ..., "3": ..., "4": ..., "5": ..., "6": ...}
      - hip_lookup: HIP -> projected coords for ALL HIP stars with mag <= 8.0 (alt >= -40°)
      - dedup_dropped_count: number of unresolved visual companion duplicates removed
    """
    raw_candidates: List[Tuple[float, Tuple[float, float, float], Dict[str, Any]]] = []
    hip_lookup: Dict[str, Dict[str, Any]] = {}

    with hyg_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            row_id = int(row["id"])
            if row_id == 0 or row["proper"] == "Sol":
                continue
            # T3-B1: Drop HYG v4.1 un-HIP'd supplemental companion duplicates (id >= 118000)
            if row_id >= 118000:
                continue
            try:
                mag = float(row["mag"])
            except (ValueError, TypeError):
                continue
            if mag > 8.0:
                continue

            ra_j2000 = float(row["ra"]) * 15.0  # HYG ra is in hours!
            dec_j2000 = float(row["dec"])
            ra_date, dec_date = precess_j2000_to_date(ra_j2000, dec_j2000, jd_utc)
            alt_deg, az_deg = ra_dec_to_alt_az(ra_date, dec_date, lst_deg, lat_deg)

            hip_str = row["hip"].strip()
            if alt_deg < -40.0:
                continue

            u, v, r = alt_az_to_disc(alt_deg, az_deg)

            ci_val: Optional[float] = None
            if row.get("ci"):
                try:
                    ci_val = round(float(row["ci"]), 3)
                except ValueError:
                    ci_val = None

            proper = row["proper"].strip()
            bayer = row.get("bayer", "").strip()
            flam = row.get("flam", "").strip()
            con = row.get("con", "").strip()

            if hip_str:
                hip_lookup[hip_str] = {
                    "hip": int(hip_str),
                    "ra_deg": round(ra_date, 5),
                    "dec_deg": round(dec_date, 5),
                    "ra_j2000_deg": round(ra_j2000, 5),
                    "dec_j2000_deg": round(dec_j2000, 5),
                    "alt_deg": round(alt_deg, 4),
                    "az_deg": round(az_deg, 4),
                    "u": round(u, 6),
                    "v": round(v, 6),
                    "x": round(u, 6),
                    "y": round(v, 6),
                    "mag": round(mag, 3),
                    "vmag": round(mag, 3),
                    "visible": (alt_deg >= 0.0 and r <= star_r_max),
                    "proper": proper,
                    "bayer": bayer,
                    "con": con,
                }

            # M5: Use exact same inner horizon clip r <= star_r_max (0.996) as Blender renderer
            if alt_deg >= 0.0 and mag <= mag_limit and r <= star_r_max:
                tier = mag_to_tier(mag)
                uvec = _radec_to_unit_vec(ra_date, dec_date)
                raw_candidates.append(
                    (
                        mag,
                        uvec,
                        {
                            "id": row_id,
                            "hip": int(hip_str) if hip_str else None,
                            "name": proper,
                            "proper": proper,
                            "bayer": bayer,
                            "flamsteed": flam,
                            "con": con,
                            "ra_deg": round(ra_date, 5),
                            "dec_deg": round(dec_date, 5),
                            "ra_j2000_deg": round(ra_j2000, 5),
                            "dec_j2000_deg": round(dec_j2000, 5),
                            "alt_deg": round(alt_deg, 4),
                            "az_deg": round(az_deg, 4),
                            "u": round(u, 6),
                            "v": round(v, 6),
                            "x": round(u, 6),
                            "y": round(v, 6),
                            "mag": round(mag, 3),
                            "tier": tier,
                            "mag_class": tier,
                            "bv": ci_val,
                            "ci": ci_val,
                        },
                    )
                )

    # Sort brightest first and deduplicate any fainter star within < dedup_arcsec (60")
    raw_candidates.sort(key=lambda item: item[0])
    cos_thresh = math.cos(math.radians(dedup_arcsec / 3600.0))
    accepted_vecs: List[Tuple[float, float, float]] = []
    visible_stars: List[Dict[str, Any]] = []
    counts_by_mag: Dict[str, int] = {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0}
    dedup_dropped = 0

    # Use spatial bucketing on (vx, vy, vz) grid for fast O(N) angular dedup
    cell = math.radians(dedup_arcsec / 3600.0) * 2.0
    buckets: Dict[Tuple[int, int, int], List[Tuple[float, float, float]]] = {}

    for _mag, uvec, star_dict in raw_candidates:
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
        accepted_vecs.append(uvec)
        visible_stars.append(star_dict)
        counts_by_mag[str(star_dict["tier"])] += 1

    return visible_stars, counts_by_mag, hip_lookup, dedup_dropped


def build_constellations_and_messier(
    raw_dir: Path,
    visible_stars: List[Dict[str, Any]],
    lst_deg: float,
    lat_deg: float,
    jd_utc: float,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Project & clip IAU constellation boundaries, asterism trace lines, visible
    constellation summaries (with visibility fraction), and bright Messier objects.
    """
    with (raw_dir / "constellations.json").open("r", encoding="utf-8") as f:
        cons_meta = json.load(f)
    with (raw_dir / "constellations.bounds.json").open("r", encoding="utf-8") as f:
        cons_bounds = json.load(f)
    with (raw_dir / "constellations.lines.json").open("r", encoding="utf-8") as f:
        cons_lines = json.load(f)
    with (raw_dir / "messier.json").open("r", encoding="utf-8") as f:
        messier_raw = json.load(f)

    disc_poly = Point(0.0, 0.0).buffer(1.0, resolution=128)

    # Map constellation star counts and brightest stars (by IAU 3-letter code)
    star_counts_by_con: Dict[str, int] = {}
    brightest_by_con: Dict[str, float] = {}
    for st in visible_stars:
        c = st["con"]
        if not c:
            continue
        star_counts_by_con[c] = star_counts_by_con.get(c, 0) + 1
        if c not in brightest_by_con or st["mag"] < brightest_by_con[c]:
            brightest_by_con[c] = st["mag"]

    # 1. Boundaries (preserve both Serpens Caput & Serpens Cauda via feature index)
    boundaries_out: List[Dict[str, Any]] = []
    vis_area_by_key: Dict[str, Tuple[float, float, Tuple[float, float]]] = {}
    ser_seen = 0

    for feat in cons_bounds["features"]:
        cid = feat["id"]
        if cid == "Ser":
            ser_seen += 1
            key = "SerCap" if ser_seen == 1 else "SerCau"
        else:
            key = cid

        rings = feat["geometry"]["coordinates"]
        if feat["geometry"]["type"] == "Polygon":
            outer = rings[0]
        else:
            outer = rings[0][0]

        dens = densify_spherical_ring(outer, max_deg=1.2)
        proj = [ra_dec_to_disc(ra, dec, lst_deg, lat_deg, jd_utc=jd_utc) for ra, dec in dens]
        pts_2d = [(p[0], p[1]) for p in proj]
        segs = clip_polyline_to_disc(pts_2d, r_max=1.0)

        # Estimate visibility fraction by sampling vertices above horizon
        above_frac = sum(1 for p in proj if p[2] >= 0.0) / max(1, len(proj))

        # Compute clipped polygon area & centroid for accurate label placement
        clipped_area = 0.0
        cent = (0.0, 0.0)
        if any(p[2] > -5.0 for p in proj):
            try:
                pg = Polygon(pts_2d)
                if not pg.is_valid:
                    pg = pg.buffer(0)
                cl = pg.intersection(disc_poly)
                if not cl.is_empty and cl.area > 1e-5:
                    clipped_area = float(cl.area)
                    c_pt = cl.representative_point()
                    cent = (float(c_pt.x), float(c_pt.y))
            except Exception:
                pass

        vis_area_by_key[key] = (above_frac, clipped_area, cent)
        if segs:
            boundaries_out.append({"con": cid, "key": key, "segments": segs})

    # 2. Asterism lines
    asterisms_out: List[Dict[str, Any]] = []
    ser_seen = 0
    for feat in cons_lines["features"]:
        cid = feat["id"]
        if cid == "Ser":
            ser_seen += 1
            key = "SerCap" if ser_seen == 1 else "SerCau"
        else:
            key = cid

        clipped_segs: List[List[List[float]]] = []
        for line in feat["geometry"]["coordinates"]:
            if len(line) < 2:
                continue
            pts_2d = [
                ra_dec_to_disc(pt[0] % 360.0, float(pt[1]), lst_deg, lat_deg, jd_utc=jd_utc)[:2]
                for pt in line
            ]
            # Clip each star-to-star edge cleanly
            for i in range(len(pts_2d) - 1):
                c_seg = _clip_segment_to_unit_disc(pts_2d[i], pts_2d[i + 1], r_max=1.0)
                if c_seg is not None:
                    q1, q2 = c_seg
                    if math.hypot(q2[0] - q1[0], q2[1] - q1[1]) < 1.2:
                        clipped_segs.append(
                            [[round(q1[0], 5), round(q1[1], 5)], [round(q2[0], 5), round(q2[1], 5)]]
                        )
        if clipped_segs:
            asterisms_out.append({"con": cid, "key": key, "segments": clipped_segs})

    # 3. Visible constellations summary
    visible_constellations: List[Dict[str, Any]] = []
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
        ra_c = lon_c % 360.0
        dec_c = float(lat_c)
        u_c, v_c, alt_c, az_c = ra_dec_to_disc(ra_c, dec_c, lst_deg, lat_deg, jd_utc=jd_utc)
        above_frac, clipped_area, rep_pt = vis_area_by_key.get(key, (0.0, 0.0, (u_c, v_c)))
        star_cnt = star_counts_by_con.get(cid, 0)

        if above_frac > 0.05 or (alt_c >= 0.0 and clipped_area > 1e-4):
            # Use official centroid if well inside disc, else clipped representative point
            use_u, use_v = (u_c, v_c) if math.hypot(u_c, v_c) <= 0.94 else rep_pt
            # Prominence score combines visible area, bright stars, and star count
            bright_mag = brightest_by_con.get(cid, 6.5)
            prominence = round(clipped_area * 100.0 + max(0.0, 5.5 - bright_mag) * 2.5 + star_cnt * 0.05, 3)
            visible_constellations.append(
                {
                    "id": cid,
                    "iau_code": cid,
                    "key": key,
                    "name": name,
                    "latin": props.get("la", name),
                    "rank": int(props.get("rank", 3)),
                    "ra_j2000_deg": round(ra_c, 3),
                    "dec_j2000_deg": round(dec_c, 3),
                    "alt_deg": round(alt_c, 3),
                    "az_deg": round(az_c, 3),
                    "u": round(use_u, 5),
                    "v": round(use_v, 5),
                    "x": round(use_u, 5),
                    "y": round(use_v, 5),
                    "visibility_frac": round(above_frac, 3),
                    "visible_area": round(clipped_area, 5),
                    "star_count": star_cnt,
                    "brightest_mag": round(bright_mag, 2) if cid in brightest_by_con else None,
                    "prominence": prominence,
                }
            )

    visible_constellations.sort(key=lambda c: c["prominence"], reverse=True)

    # 4. Bright visible Messier objects
    messier_out: List[Dict[str, Any]] = []
    for feat in messier_raw["features"]:
        props = feat["properties"]
        lon_m, lat_m = feat["geometry"]["coordinates"]
        ra_m = lon_m % 360.0
        dec_m = float(lat_m)
        u_m, v_m, alt_m, az_m = ra_dec_to_disc(ra_m, dec_m, lst_deg, lat_deg, jd_utc=jd_utc)
        if alt_m >= 0.0:
            messier_out.append(
                {
                    "id": feat["id"],
                    "name": props.get("alt") or feat["id"],
                    "desig": props.get("desig", ""),
                    "type": props.get("type", ""),
                    "mag": float(props.get("mag", 99.0)),
                    "alt_deg": round(alt_m, 3),
                    "az_deg": round(az_m, 3),
                    "u": round(u_m, 5),
                    "v": round(v_m, 5),
                    "x": round(u_m, 5),
                    "y": round(v_m, 5),
                }
            )
    messier_out.sort(key=lambda m: m["mag"])

    return boundaries_out, asterisms_out, visible_constellations, messier_out


# =============================================================================
# 8. MAIN COMPILER & CLI
# =============================================================================

def compile_sky_dataset(
    date_str: str,
    time_str: str,
    tz_offset_str: str,
    lat_deg: float,
    lon_deg: float,
    location: str,
    raw_dir: Path,
    out_path: Path,
    mag_limit: float = 6.5,
    mw_stipples_count: int = 24000,
) -> Dict[str, Any]:
    """Compile complete astronomical sky dataset JSON for a given place & instant."""
    time_state = compute_time_state(date_str, time_str, tz_offset_str, lon_deg)
    lst_deg = time_state["lst_deg"]
    jd_utc = time_state["jd_utc"]

    # Pole Star & Zenith
    pole_u, pole_v, pole_alt, pole_az = ra_dec_to_disc(37.9545, 89.2641, lst_deg, lat_deg, jd_utc=jd_utc)
    ncp_u, ncp_v, ncp_alt, ncp_az = ra_dec_to_disc(0.0, 90.0, lst_deg, lat_deg)

    visible_stars, counts_by_mag, hip_lookup, dedup_dropped = load_and_project_stars(
        raw_dir / "hygdata_v41.csv",
        lst_deg,
        lat_deg,
        jd_utc,
        mag_limit=mag_limit,
        star_r_max=0.996,
        dedup_arcsec=60.0,
    )

    planets = compute_solar_system(time_state, lat_deg)
    moon_entry = next((p for p in planets if p["name"] == "Moon"), None)
    great_circles, graticule, horizon_ticks = build_great_circles_and_graticule(
        lst_deg, lat_deg, time_state["obliquity_deg"]
    )
    mw_polygons, mw_stipples = build_milky_way(
        raw_dir / "mw.json", lst_deg, lat_deg, jd_utc, target_stipples=mw_stipples_count
    )
    boundaries, asterisms, visible_cons, messier_objs = build_constellations_and_messier(
        raw_dir, visible_stars, lst_deg, lat_deg, jd_utc
    )

    total_mag55 = sum(counts_by_mag[str(k)] for k in range(1, 6))
    dataset: Dict[str, Any] = {
        "metadata": {
            "location": location,
            "lat_deg": lat_deg,
            "lon_deg": lon_deg,
            "coords_dms": f"{_deg_to_dms(lat_deg, 'N', 'S')}, {_deg_to_dms(lon_deg, 'E', 'W')}",
            "catalog_version": "HYG v4.1 (deduped 60\") + d3-celestial (IAU Delporte / Milky Way)",
            "datetime_local": time_state["datetime_local"],
            "datetime_utc": time_state["datetime_utc"],
            "tz_offset": tz_offset_str,
            "jd_utc": round(jd_utc, 8),
            "gmst_deg": round(time_state["gmst_deg"], 6),
            "lst_deg": round(lst_deg, 6),
            "lst_hms": _deg_to_hms(lst_deg),
            "obliquity_deg": round(time_state["obliquity_deg"], 6),
            "projection": "zenith_stereographic_looking_up",
            "chirality": {
                "north": "+v (top)",
                "south": "-v (bottom)",
                "east": "-u (left)",
                "west": "+u (right)",
                "formula": "r = tan((90 - alt)/2); u = -r*sin(az); v = +r*cos(az)",
            },
            "mag_limit": mag_limit,
            "mag_tier_bounds": "half-open: <1.5, <2.5, <3.5, <4.5, <5.5 (6th: 5.5..6.5)",
            "star_r_max": 0.996,
            "dedup_arcsec": 60.0,
            "dedup_companions_removed": dedup_dropped,
            "moon_bright_limb_pa_disc_deg": moon_entry["moon_bright_limb_pa_disc_deg"] if moon_entry else None,
            "moon_bright_limb_tangent_disc_deg": moon_entry["moon_bright_limb_tangent_disc_deg"] if moon_entry else None,
            "star_counts_by_mag": counts_by_mag,
            "stars_visible_counts": counts_by_mag,
            "total_stars": len(visible_stars),
            "total_stars_mag55": total_mag55,
            "milky_way_stipple_count": len(mw_stipples),
            "visible_constellation_count": len(visible_cons),
        },
        "special_points": {
            "zenith": {"u": 0.0, "v": 0.0, "x": 0.0, "y": 0.0, "alt_deg": 90.0, "az_deg": 0.0},
            "north_celestial_pole": {
                "u": round(ncp_u, 6),
                "v": round(ncp_v, 6),
                "x": round(ncp_u, 6),
                "y": round(ncp_v, 6),
                "alt_deg": round(ncp_alt, 4),
                "az_deg": round(ncp_az, 4),
            },
            "polaris": {
                "hip": 11767,
                "u": round(pole_u, 6),
                "v": round(pole_v, 6),
                "x": round(pole_u, 6),
                "y": round(pole_v, 6),
                "alt_deg": round(pole_alt, 4),
                "az_deg": round(pole_az, 4),
            },
        },
        "stars": visible_stars,
        "planets": planets,
        "messier": messier_objs,
        "great_circles": great_circles,
        "graticule": graticule,
        "horizon_ticks": horizon_ticks,
        "milky_way_polygons": mw_polygons,
        "milky_way_stipples": mw_stipples,
        "constellation_boundaries": boundaries,
        "asterism_lines": asterisms,
        "visible_constellations": visible_cons,
        "hip_lookup": hip_lookup,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(dataset, f, separators=(",", ":"))
    return dataset


def _deg_to_hms(deg: float) -> str:
    hrs = (deg % 360.0) / 15.0
    h = int(hrs)
    m = int((hrs - h) * 60.0)
    s = (hrs - h - m / 60.0) * 3600.0
    return f"{h:02d}h {m:02d}m {s:05.2f}s"


def _deg_to_dms(deg: float, pos_hem: str, neg_hem: str) -> str:
    hem = pos_hem if deg >= 0 else neg_hem
    val = abs(deg)
    d = int(val)
    m = int((val - d) * 60.0)
    s = (val - d - m / 60.0) * 3600.0
    return f"{d}° {m:02d}' {s:04.1f}\" {hem}"


def print_sanity_report(data: Dict[str, Any]) -> None:
    meta = data["metadata"]
    print("=" * 78)
    print(f"CELESTIAL EPHEMERIS REPORT: {meta['location']}")
    print(f"  Local: {meta['datetime_local']}  |  UTC: {meta['datetime_utc']}")
    print(f"  Lat: {meta['lat_deg']:.4f}° N, Lon: {meta['lon_deg']:.4f}° E")
    print(f"  JD(UTC): {meta['jd_utc']:.6f}  |  GMST: {meta['gmst_deg']:.4f}°  |  LST: {meta['lst_deg']:.4f}° ({meta['lst_hms']})")
    print(f"  Visible Stars (mag <= {meta['mag_limit']}): {meta['total_stars']}  (mag <= 5.5: {meta['total_stars_mag55']})")
    print(f"  STARS VISIBLE counts: {meta['star_counts_by_mag']}")
    print(f"  Visible Constellations: {meta['visible_constellation_count']}  |  MW Stipples: {meta['milky_way_stipple_count']}")
    print("-" * 78)

    print("PLANETS & MOON:")
    for p in data["planets"]:
        vis = "ABOVE" if p["visible"] else "below"
        extra = f"  phase={p['phase_pct']}% ({p['phase_name']})" if p["name"] == "Moon" else ""
        print(
            f"  {p['name']:8s} [{vis:5s}] RA={p['ra_deg']:7.3f}° Dec={p['dec_deg']:+7.3f}° "
            f"Alt={p['alt_deg']:+6.2f}° Az={p['az_deg']:6.2f}° (u={p['u']:+.3f}, v={p['v']:+.3f}) mag={p['mag']:+.2f}{extra}"
        )

    print("-" * 78)
    print("BRIGHT LANDMARK STARS (HIP verification):")
    landmarks = [
        (11767, "Polaris"),
        (32349, "Sirius"),
        (24436, "Rigel"),
        (27989, "Betelgeuse"),
        (26311, "Alnilam (Orion Belt)"),
        (21421, "Aldebaran"),
        (24608, "Capella"),
        (37279, "Procyon"),
        (17702, "Alcyone (Pleiades)"),
        (3179, "Schedar (Cassiopeia)"),
        (113963, "Markab (Pegasus)"),
        (677, "Alpheratz (Andromeda)"),
        (113368, "Fomalhaut"),
        (15863, "Mirfak (Perseus)"),
        (9884, "Hamal (Aries)"),
    ]
    hip_map = data["hip_lookup"]
    for hip, label in landmarks:
        s = hip_map.get(str(hip))
        if s:
            vis = "UP" if s["alt_deg"] >= 0 else "DN"
            print(
                f"  {label:22s} [{vis}] Alt={s['alt_deg']:+6.2f}° Az={s['az_deg']:6.2f}° "
                f"(u={s['u']:+.3f}, v={s['v']:+.3f}) mag={s['mag']:+.2f}"
            )

    print("-" * 78)
    print("TOP 20 VISIBLE CONSTELLATIONS:")
    for c in data["visible_constellations"][:20]:
        print(
            f"  {c['id']:4s} ({c['name']:18s}) vis={c['visibility_frac']*100:5.1f}% "
            f"area={c['visible_area']:.4f} stars={c['star_count']:3d} "
            f"cent=(u={c['u']:+.3f}, v={c['v']:+.3f}) alt={c['alt_deg']:+5.1f}°"
        )
    print("=" * 78)


def main() -> None:
    ap = argparse.ArgumentParser(description="Compile stereographic celestial sky dataset JSON.")
    ap.add_argument("--date", default="2026-12-13", help="Local date YYYY-MM-DD")
    ap.add_argument("--time", default="21:11:15", help="Local time HH:MM:SS")
    ap.add_argument("--tz-offset", default="-10:00", help="Timezone offset e.g. -10:00")
    ap.add_argument("--lat", type=float, default=20.7984, help="Observer latitude (deg N)")
    ap.add_argument("--lon", type=float, default=-156.3319, help="Observer longitude (deg E, W negative)")
    ap.add_argument("--location", default="Maui, Hawaii", help="Display location name")
    ap.add_argument(
        "--raw-dir",
        default="output/celestial-heavens/data/raw",
        help="Directory with hygdata_v41.csv and d3-celestial JSONs",
    )
    ap.add_argument(
        "--out",
        default="output/celestial-heavens/data/maui_2026_12_13_2111.json",
        help="Output compiled JSON path",
    )
    ap.add_argument("--mag-limit", type=float, default=6.5, help="Faintest visible star magnitude")
    ap.add_argument("--mw-stipples", type=int, default=24000, help="Target Milky Way stipple dot count")
    args = ap.parse_args()

    data = compile_sky_dataset(
        date_str=args.date,
        time_str=args.time,
        tz_offset_str=args.tz_offset,
        lat_deg=args.lat,
        lon_deg=args.lon,
        location=args.location,
        raw_dir=Path(args.raw_dir),
        out_path=Path(args.out),
        mag_limit=args.mag_limit,
        mw_stipples_count=args.mw_stipples,
    )
    print_sanity_report(data)
    size_mb = os.path.getsize(args.out) / (1024 * 1024)
    print(f"Saved: {args.out} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
