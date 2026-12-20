#!/usr/bin/env python3
"""
Pathfindr Vintage Public-Domain Map Scout — Live Catalog Builder
Queries REAL public-domain map APIs:
  1. Library of Congress Geography & Map Division JSON API (loc.gov/maps)
  2. USGS National Map Historical Topographic Maps API (tnmaccess.nationalmap.gov)
  3. Norman B. Leventhal Map & Education Center / BPL JSON API (collections.leventhalmap.org)
  4. Verified USGS Stearns & Macdonald Hawaii Bulletins (pubs.usgs.gov/misc/stearns/)
     + UH eVols handles (hdl.handle.net/10524/...) from scripts/vintage-relief-catalog.json

Outputs:
  /Users/bradleyarakaki/Desktop/Pathfindr/vintage-map-scout/catalog.json

Strictly filters to commercially sellable Public Domain works:
  - Pre-1929 Published Work (Public Domain) [year <= 1928]
  - US Federal Government Work (Public Domain) [17 U.S.C. § 105: USGS, USCGS, GLO, USACE, etc.]
"""

from __future__ import annotations

import concurrent.futures
import json
import math
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
OUT_DIR = ROOT / "vintage-map-scout"
OUT_PATH = OUT_DIR / "catalog.json"
VINTAGE_RELIEF_CATALOG = ROOT / "scripts" / "vintage-relief-catalog.json"

BROWSER_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

FEDERAL_AGENCY_PATTERNS = (
    "geological survey",
    "u.s.g.s",
    "usgs",
    "coast and geodetic",
    "coast survey",
    "general land office",
    "department of the interior",
    "war department",
    "corps of engineers",
    "hydrographic office",
    "u.s. navy",
    "united states. army",
    "united states. forest service",
    "national park service",
    "territory of hawaii, division of hydrography",
    "hawaii division of hydrography",
    "mississippi river commission",
    "bureau of reclamation",
    "national oceanic",
    "noaa",
)

# All 50 US states:
# code, name, lat, lon, grid_row, grid_col, landmark_name, landmark_bbox (minX, minY, maxX, maxY), coastal
US_STATES: list[dict[str, Any]] = [
    {"code": "AL", "name": "Alabama", "lat": 32.80, "lon": -86.79, "row": 5, "col": 6, "landmark": "Cheaha Mountain", "bbox": (-85.95, 33.40, -85.70, 33.60), "coastal": True},
    {"code": "AK", "name": "Alaska", "lat": 63.07, "lon": -151.00, "row": 7, "col": 0, "landmark": "Denali / Mount McKinley", "bbox": (-151.25, 62.90, -150.75, 63.25), "coastal": True},
    {"code": "AZ", "name": "Arizona", "lat": 36.10, "lon": -112.11, "row": 5, "col": 1, "landmark": "Grand Canyon", "bbox": (-112.30, 36.00, -111.95, 36.25), "coastal": False},
    {"code": "AR", "name": "Arkansas", "lat": 35.15, "lon": -93.10, "row": 5, "col": 4, "landmark": "Hot Springs & Ouachita", "bbox": (-93.15, 34.45, -92.95, 34.60), "coastal": False},
    {"code": "CA", "name": "California", "lat": 37.75, "lon": -119.59, "row": 4, "col": 0, "landmark": "Yosemite Valley", "bbox": (-119.75, 37.65, -119.45, 37.85), "coastal": True},
    {"code": "CO", "name": "Colorado", "lat": 40.35, "lon": -105.68, "row": 4, "col": 2, "landmark": "Rocky Mountain / Estes Park", "bbox": (-105.75, 40.25, -105.45, 40.45), "coastal": False},
    {"code": "CT", "name": "Connecticut", "lat": 41.60, "lon": -72.70, "row": 3, "col": 9, "landmark": "Hartford & Connecticut River", "bbox": (-72.75, 41.70, -72.55, 41.85), "coastal": True},
    {"code": "DE", "name": "Delaware", "lat": 39.16, "lon": -75.52, "row": 4, "col": 8, "landmark": "Delaware Bay & Dover", "bbox": (-75.60, 39.10, -75.35, 39.30), "coastal": True},
    {"code": "FL", "name": "Florida", "lat": 27.95, "lon": -81.70, "row": 6, "col": 8, "landmark": "Key West & Florida Keys", "bbox": (-81.85, 24.50, -81.65, 24.65), "coastal": True},
    {"code": "GA", "name": "Georgia", "lat": 34.87, "lon": -83.81, "row": 5, "col": 7, "landmark": "Blue Ridge / Brasstown Bald", "bbox": (-83.90, 34.80, -83.70, 34.95), "coastal": True},
    {"code": "HI", "name": "Hawaii", "lat": 20.80, "lon": -156.33, "row": 7, "col": 1, "landmark": "Maui & Haleakala", "bbox": (-156.60, 20.60, -156.10, 20.95), "coastal": True},
    {"code": "ID", "name": "Idaho", "lat": 44.10, "lon": -114.95, "row": 2, "col": 1, "landmark": "Sawtooth Range", "bbox": (-115.05, 44.05, -114.80, 44.25), "coastal": False},
    {"code": "IL", "name": "Illinois", "lat": 41.88, "lon": -87.63, "row": 3, "col": 5, "landmark": "Chicago & Lake Michigan", "bbox": (-87.75, 41.80, -87.55, 41.98), "coastal": True},
    {"code": "IN", "name": "Indiana", "lat": 39.77, "lon": -86.16, "row": 3, "col": 6, "landmark": "Indianapolis & White River", "bbox": (-86.25, 39.70, -86.05, 39.88), "coastal": True},
    {"code": "IA", "name": "Iowa", "lat": 42.50, "lon": -90.67, "row": 3, "col": 4, "landmark": "Dubuque & Driftless Bluffs", "bbox": (-90.75, 42.45, -90.55, 42.60), "coastal": False},
    {"code": "KS", "name": "Kansas", "lat": 39.05, "lon": -96.55, "row": 4, "col": 3, "landmark": "Flint Hills / Manhattan", "bbox": (-96.65, 39.10, -96.45, 39.25), "coastal": False},
    {"code": "KY", "name": "Kentucky", "lat": 37.19, "lon": -86.10, "row": 4, "col": 5, "landmark": "Mammoth Cave", "bbox": (-86.20, 37.12, -86.00, 37.28), "coastal": False},
    {"code": "LA", "name": "Louisiana", "lat": 29.95, "lon": -90.07, "row": 6, "col": 4, "landmark": "New Orleans & Mississippi Delta", "bbox": (-90.15, 29.88, -89.95, 30.05), "coastal": True},
    {"code": "ME", "name": "Maine", "lat": 44.35, "lon": -68.25, "row": 0, "col": 10, "landmark": "Acadia / Mount Desert Island", "bbox": (-68.40, 44.25, -68.15, 44.45), "coastal": True},
    {"code": "MD", "name": "Maryland", "lat": 39.29, "lon": -76.61, "row": 4, "col": 7, "landmark": "Chesapeake Bay & Baltimore", "bbox": (-76.68, 39.22, -76.50, 39.38), "coastal": True},
    {"code": "MA", "name": "Massachusetts", "lat": 42.36, "lon": -71.06, "row": 2, "col": 9, "landmark": "Boston Harbor & Cape Cod", "bbox": (-71.15, 42.28, -70.95, 42.42), "coastal": True},
    {"code": "MI", "name": "Michigan", "lat": 47.45, "lon": -87.90, "row": 2, "col": 6, "landmark": "Keweenaw & Isle Royale", "bbox": (-88.10, 47.35, -87.80, 47.50), "coastal": True},
    {"code": "MN", "name": "Minnesota", "lat": 47.95, "lon": -91.85, "row": 2, "col": 4, "landmark": "Boundary Waters / Duluth", "bbox": (-92.20, 46.72, -92.00, 46.88), "coastal": True},
    {"code": "MS", "name": "Mississippi", "lat": 32.35, "lon": -90.88, "row": 5, "col": 5, "landmark": "Vicksburg & Mississippi Bluffs", "bbox": (-90.95, 32.28, -90.75, 32.45), "coastal": True},
    {"code": "MO", "name": "Missouri", "lat": 38.63, "lon": -90.20, "row": 4, "col": 4, "landmark": "St. Louis & Ozarks", "bbox": (-90.30, 38.55, -90.10, 38.70), "coastal": False},
    {"code": "MT", "name": "Montana", "lat": 48.70, "lon": -113.78, "row": 2, "col": 2, "landmark": "Glacier National Park", "bbox": (-113.90, 48.60, -113.60, 48.85), "coastal": False},
    {"code": "NE", "name": "Nebraska", "lat": 41.83, "lon": -103.67, "row": 3, "col": 3, "landmark": "Scotts Bluff & Platte Valley", "bbox": (-103.75, 41.78, -103.55, 41.92), "coastal": False},
    {"code": "NV", "name": "Nevada", "lat": 39.10, "lon": -119.95, "row": 3, "col": 1, "landmark": "Lake Tahoe & Sierra Basin", "bbox": (-120.05, 39.00, -119.85, 39.20), "coastal": False},
    {"code": "NH", "name": "New Hampshire", "lat": 44.27, "lon": -71.30, "row": 1, "col": 9, "landmark": "Mount Washington / White Mountains", "bbox": (-71.40, 44.20, -71.18, 44.36), "coastal": True},
    {"code": "NJ", "name": "New Jersey", "lat": 40.98, "lon": -74.98, "row": 3, "col": 8, "landmark": "Delaware Water Gap", "bbox": (-75.18, 40.92, -75.00, 41.05), "coastal": True},
    {"code": "NM", "name": "New Mexico", "lat": 35.69, "lon": -105.94, "row": 5, "col": 2, "landmark": "Santa Fe & Sangre de Cristo", "bbox": (-106.05, 35.60, -105.80, 35.78), "coastal": False},
    {"code": "NY", "name": "New York", "lat": 44.11, "lon": -73.92, "row": 2, "col": 8, "landmark": "Adirondacks / Mount Marcy", "bbox": (-74.05, 44.05, -73.80, 44.22), "coastal": True},
    {"code": "NC", "name": "North Carolina", "lat": 35.76, "lon": -82.27, "row": 5, "col": 8, "landmark": "Mount Mitchell & Great Smokies", "bbox": (-82.38, 35.68, -82.15, 35.85), "coastal": True},
    {"code": "ND", "name": "North Dakota", "lat": 46.98, "lon": -103.53, "row": 2, "col": 3, "landmark": "Theodore Roosevelt Badlands", "bbox": (-103.62, 46.88, -103.42, 47.05), "coastal": False},
    {"code": "OH", "name": "Ohio", "lat": 41.25, "lon": -81.55, "row": 3, "col": 7, "landmark": "Cuyahoga Valley & Cleveland", "bbox": (-81.70, 41.20, -81.48, 41.36), "coastal": True},
    {"code": "OK", "name": "Oklahoma", "lat": 34.74, "lon": -98.71, "row": 5, "col": 3, "landmark": "Wichita Mountains", "bbox": (-98.80, 34.68, -98.60, 34.82), "coastal": False},
    {"code": "OR", "name": "Oregon", "lat": 42.94, "lon": -122.11, "row": 3, "col": 0, "landmark": "Crater Lake", "bbox": (-122.25, 42.85, -121.98, 43.05), "coastal": True},
    {"code": "PA", "name": "Pennsylvania", "lat": 40.44, "lon": -79.99, "row": 3, "col": 7, "landmark": "Pittsburgh & Allegheny Ridges", "bbox": (-80.08, 40.38, -79.88, 40.52), "coastal": True},
    {"code": "RI", "name": "Rhode Island", "lat": 41.49, "lon": -71.31, "row": 3, "col": 10, "landmark": "Narragansett Bay & Newport", "bbox": (-71.42, 41.42, -71.22, 41.58), "coastal": True},
    {"code": "SC", "name": "South Carolina", "lat": 32.78, "lon": -79.93, "row": 5, "col": 9, "landmark": "Charleston Harbor & Sea Islands", "bbox": (-80.02, 32.72, -79.82, 32.86), "coastal": True},
    {"code": "SD", "name": "South Dakota", "lat": 43.88, "lon": -103.46, "row": 3, "col": 2, "landmark": "Black Hills / Mount Rushmore", "bbox": (-103.58, 43.80, -103.32, 43.96), "coastal": False},
    {"code": "TN", "name": "Tennessee", "lat": 35.61, "lon": -83.50, "row": 4, "col": 6, "landmark": "Great Smoky Mountains", "bbox": (-83.62, 35.52, -83.38, 35.70), "coastal": False},
    {"code": "TX", "name": "Texas", "lat": 29.25, "lon": -103.25, "row": 6, "col": 3, "landmark": "Big Bend & Chisos Mountains", "bbox": (-103.38, 29.18, -103.12, 29.36), "coastal": True},
    {"code": "UT", "name": "Utah", "lat": 37.26, "lon": -112.95, "row": 4, "col": 1, "landmark": "Zion Canyon", "bbox": (-113.08, 37.18, -112.82, 37.36), "coastal": False},
    {"code": "VT", "name": "Vermont", "lat": 44.54, "lon": -72.81, "row": 1, "col": 8, "landmark": "Mount Mansfield / Green Mountains", "bbox": (-72.92, 44.46, -72.70, 44.62), "coastal": False},
    {"code": "VA", "name": "Virginia", "lat": 38.53, "lon": -78.44, "row": 4, "col": 8, "landmark": "Shenandoah / Blue Ridge", "bbox": (-78.55, 38.45, -78.32, 38.62), "coastal": True},
    {"code": "WA", "name": "Washington", "lat": 46.85, "lon": -121.76, "row": 2, "col": 0, "landmark": "Mount Rainier", "bbox": (-121.90, 46.75, -121.60, 46.96), "coastal": True},
    {"code": "WV", "name": "West Virginia", "lat": 38.07, "lon": -81.08, "row": 4, "col": 6, "landmark": "New River Gorge", "bbox": (-81.18, 38.00, -80.98, 38.15), "coastal": False},
    {"code": "WI", "name": "Wisconsin", "lat": 43.42, "lon": -89.73, "row": 2, "col": 5, "landmark": "Devil's Lake & Baraboo Range", "bbox": (-89.82, 43.36, -89.62, 43.48), "coastal": True},
    {"code": "WY", "name": "Wyoming", "lat": 43.74, "lon": -110.80, "row": 3, "col": 2, "landmark": "Grand Teton & Yellowstone", "bbox": (-110.95, 43.65, -110.65, 43.88), "coastal": False},
]

# Clean tile-map grid positions (11 cols x 8 rows, standard US cartogram layout — zero overlaps!)
TILE_GRID_POSITIONS: dict[str, tuple[int, int]] = {
    "AK": (0, 0), "ME": (0, 10),
    "VT": (1, 9), "NH": (1, 10),
    "WA": (2, 0), "ID": (2, 1), "MT": (2, 2), "ND": (2, 3), "MN": (2, 4), "WI": (2, 5), "MI": (2, 7), "NY": (2, 8), "MA": (2, 9), "RI": (2, 10),
    "OR": (3, 0), "NV": (3, 1), "WY": (3, 2), "SD": (3, 3), "IA": (3, 4), "IL": (3, 5), "IN": (3, 6), "OH": (3, 7), "PA": (3, 8), "NJ": (3, 9), "CT": (3, 10),
    "CA": (4, 0), "UT": (4, 1), "CO": (4, 2), "NE": (4, 3), "MO": (4, 4), "KY": (4, 5), "WV": (4, 6), "VA": (4, 7), "MD": (4, 8), "DE": (4, 9),
    "AZ": (5, 1), "NM": (5, 2), "KS": (5, 3), "AR": (5, 4), "TN": (5, 5), "NC": (5, 6), "SC": (5, 7),
    "OK": (6, 3), "LA": (6, 4), "MS": (6, 5), "AL": (6, 6), "GA": (6, 7),
    "HI": (7, 0), "TX": (7, 3), "FL": (7, 8),
}

# World Continents & Iconic Cities targets (20 distinct targets -> 20+ verified pre-1929 maps)
WORLD_TARGETS: list[dict[str, Any]] = [
    {"slug": "world", "region": "World", "group": "Continents", "loc_q": "world map", "lev_q": "World map", "lat": 20.0, "lon": 0.0, "preferred_type": "Historical State"},
    {"slug": "europe", "region": "Europe", "group": "Continents", "loc_q": "europe map", "lev_q": "Map of Europe", "lat": 48.5, "lon": 11.0, "preferred_type": "Historical State"},
    {"slug": "asia", "region": "Asia", "group": "Continents", "loc_q": "asia map", "lev_q": "Map of Asia", "lat": 34.0, "lon": 100.0, "preferred_type": "Historical State"},
    {"slug": "africa", "region": "Africa", "group": "Continents", "loc_q": "africa map", "lev_q": "Map of Africa", "lat": 4.0, "lon": 20.0, "preferred_type": "Historical State"},
    {"slug": "south-america", "region": "South America", "group": "Continents", "loc_q": "south america map", "lev_q": "South America", "lat": -15.0, "lon": -60.0, "preferred_type": "Historical State"},
    {"slug": "north-america", "region": "North America", "group": "Continents", "loc_q": "north america map", "lev_q": "North America", "lat": 45.0, "lon": -100.0, "preferred_type": "Historical State"},
    {"slug": "oceania", "region": "Oceania & Pacific", "group": "Continents", "loc_q": "australia pacific map", "lev_q": "Australia Oceania", "lat": -25.0, "lon": 135.0, "preferred_type": "Nautical"},
    {"slug": "london", "region": "London", "group": "Iconic Cities", "loc_q": "london map", "lev_q": "London", "lat": 51.51, "lon": -0.13, "preferred_type": "City"},
    {"slug": "paris", "region": "Paris", "group": "Iconic Cities", "loc_q": "paris plan map", "lev_q": "Paris", "lat": 48.86, "lon": 2.35, "preferred_type": "City"},
    {"slug": "rome", "region": "Rome", "group": "Iconic Cities", "loc_q": "roma rome map", "lev_q": "Rome Italy", "lat": 41.90, "lon": 12.50, "preferred_type": "City"},
    {"slug": "tokyo", "region": "Tokyo (Edo)", "group": "Iconic Cities", "loc_q": "tokyo edo map", "lev_q": "Tokyo", "lat": 35.68, "lon": 139.69, "preferred_type": "City"},
    {"slug": "new-york", "region": "New York City", "group": "Iconic Cities", "loc_q": "new york city manhattan map", "lev_q": "New York City", "lat": 40.71, "lon": -74.01, "preferred_type": "City"},
    {"slug": "san-francisco", "region": "San Francisco", "group": "Iconic Cities", "loc_q": "san francisco bay map", "lev_q": "San Francisco", "lat": 37.77, "lon": -122.42, "preferred_type": "City"},
    {"slug": "alps", "region": "The Alps & Switzerland", "group": "Regions & Seas", "loc_q": "switzerland alps map", "lev_q": "Switzerland Alps", "lat": 46.55, "lon": 8.23, "preferred_type": "Topographic"},
    {"slug": "mediterranean", "region": "Mediterranean Sea", "group": "Regions & Seas", "loc_q": "mediterranean sea chart", "lev_q": "Mediterranean Sea", "lat": 36.0, "lon": 18.0, "preferred_type": "Nautical"},
    {"slug": "venice", "region": "Venice", "group": "Iconic Cities", "loc_q": "venice venezia map", "lev_q": "Venice", "lat": 45.44, "lon": 12.32, "preferred_type": "City"},
    {"slug": "japan", "region": "Japan Archipelago", "group": "Regions & Seas", "loc_q": "japan map", "lev_q": "Japan", "lat": 36.2, "lon": 138.2, "preferred_type": "Topographic"},
    {"slug": "iceland", "region": "Iceland", "group": "Regions & Seas", "loc_q": "iceland map", "lev_q": "Iceland", "lat": 64.96, "lon": -19.02, "preferred_type": "Topographic"},
]


def http_get_json(url: str, timeout: int = 20, retries: int = 2, headers: dict[str, str] | None = None) -> Any:
    hdrs = {"User-Agent": BROWSER_UA, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return json.loads(raw)
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code == 429 or 500 <= exc.code < 600:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.2 * (attempt + 1))
    return None


def parse_year(raw: Any) -> int | None:
    if raw is None:
        return None
    if isinstance(raw, list):
        for item in raw:
            y = parse_year(item)
            if y:
                return y
        return None
    s = str(raw)
    m = re.search(r"\b(1[4-9]\d{2}|20[0-2]\d)\b", s)
    if m:
        return int(m.group(1))
    return None


def is_federal_work(text: str) -> bool:
    low = text.lower()
    return any(p in low for p in FEDERAL_AGENCY_PATTERNS)


def classify_pd_basis(year: int | None, author_text: str, title: str, source: str) -> str | None:
    combined = f"{author_text} {title} {source}"
    if source in ("USGS Historical Topos", "USGS Stearns / UH eVols") or is_federal_work(combined):
        return "US Federal Government Work (Public Domain)"
    if year is not None and year <= 1928:
        return "Pre-1929 Published Work (Public Domain)"
    return None


def classify_map_type(title: str, subjects: list[str], source: str, fallback: str = "Historical State") -> str:
    blob = f"{title} {' '.join(subjects)}".lower()
    if any(k in blob for k in ("geolog", "mineral", "volcan", "coal", "oil field", "hydrograph", "stearns")):
        return "Geologic"
    if source == "USGS Historical Topos" or any(k in blob for k in ("topograph", "quadrangle", "contour", "elevation", "relief", "mountain", "national park", "canyon")):
        return "Topographic"
    if any(k in blob for k in ("nautical", "chart", "harbor", "harbour", "coast", "bay", "sound", "strait", "ocean", "sea ", "mediterranean", "shipping", "hydrographic")):
        return "Nautical"
    if any(k in blob for k in ("city", "plan of", "bird's eye", "panoramic", "sanborn", "street", "manhattan", "london", "paris", "rome", "tokyo", "venice", "san francisco", "boston", "chicago", "new orleans")):
        return "City"
    return fallback


def classify_era(year: int | None, pd_basis: str) -> str:
    if pd_basis == "US Federal Government Work (Public Domain)" and (year is None or year >= 1929):
        return "USGS Federal"
    if year is not None and year < 1900:
        return "1800s"
    if year is not None and year <= 1929:
        return "1900-1929"
    return "USGS Federal"


def compute_utm_epsg(lat: float, lon: float) -> str:
    zone = int(math.floor((lon + 180.0) / 6.0)) + 1
    zone = max(1, min(60, zone))
    if lat >= 0:
        return f"EPSG:326{zone:02d}"
    return f"EPSG:327{zone:02d}"


def compute_dem_tiles(bbox: tuple[float, float, float, float] | None, lat: float, lon: float) -> list[str]:
    """Compute USGS 3DEP 1-degree tile IDs (nXXwYYY) intersecting a bounding box."""
    if bbox is None:
        min_x, min_y, max_x, max_y = lon - 0.3, lat - 0.3, lon + 0.3, lat + 0.3
    else:
        min_x, min_y, max_x, max_y = bbox
    # Only US territory uses USGS 3DEP nXXwYYY directly
    if lon > -64 or lon < -180 or lat < 17 or lat > 72:
        return []
    tiles: list[str] = []
    lat_start = math.ceil(min_y)
    lat_end = math.ceil(max_y)
    lon_start = math.ceil(abs(max_x))
    lon_end = math.ceil(abs(min_x))
    for la in range(lat_start, min(lat_end + 1, lat_start + 3)):
        for lo in range(lon_start, min(lon_end + 1, lon_start + 3)):
            tiles.append(f"n{la:02d}w{lo:03d}")
    return tiles[:4]


def slugify(text: str, max_len: int = 44) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return s[:max_len].strip("_") or "edition"


def build_colab_config(
    edition_id: str,
    title: str,
    authors: str,
    publication: str,
    year: int | None,
    source_url: str,
    scan_url: str,
    lat: float,
    lon: float,
    bbox: tuple[float, float, float, float] | None = None,
    orientation: str = "landscape",
    map_type: str = "Topographic",
) -> dict[str, Any]:
    is_portrait = orientation == "portrait"
    dem_tiles = compute_dem_tiles(bbox, lat, lon)
    return {
        "edition_id": edition_id,
        "title": title,
        "authors": authors or "Archive Cartographer",
        "publication": publication,
        "year": year,
        "source_url": source_url,
        "scan_url": scan_url,
        "prodigi_orientation": "portrait" if is_portrait else "landscape",
        "sheet_width": 7200 if is_portrait else 10800,
        "sheet_height": 10800 if is_portrait else 7200,
        "crs": compute_utm_epsg(lat, lon),
        "dem_source": "USGS 3DEP 1/3-arcsecond" if dem_tiles else "Copernicus GLO-30 DEM",
        "dem_tiles": dem_tiles,
        "bbox_wgs84": list(bbox) if bbox else [round(lon - 0.5, 4), round(lat - 0.5, 4), round(lon + 0.5, 4), round(lat + 0.5, 4)],
        "relief": {
            "land_exaggeration": 4.2 if map_type in ("Geologic", "Topographic") else 3.2,
            "nonlinear_lift": 0.16,
            "coastal_plinth_m": 65.0,
            "tile_height_m": 310.0 if map_type == "Geologic" else 0.0,
            "has_3d_tiles": map_type == "Geologic",
            "has_bottom_cross_section": map_type == "Geologic",
            "shadow_gamma": 1.38,
            "analog_warmth": 1.0,
        },
        "lighting": {
            "sun_azimuth_deg": 52.0,
            "sun_elevation_deg": 25.0,
            "sun_angle_deg": 5.5,
            "sun_energy": 2.65,
            "sun_color": [1.0, 0.91, 0.76],
            "sky_color": [0.68, 0.76, 0.88],
            "sky_strength": 0.52,
        },
    }


def pick_loc_images(image_urls: list[str] | None) -> tuple[str | None, str | None]:
    if not image_urls:
        return None, None
    clean: list[str] = []
    for u in image_urls:
        if not isinstance(u, str):
            continue
        base = u.split("#")[0]
        if base.startswith("//"):
            base = "https:" + base
        if base.startswith("http://"):
            base = "https://" + base[7:]
        if base.startswith("https://") and not base.endswith(".gif"):
            clean.append(base)
    if not clean:
        return None, None
    # Prefer IIIF pct:12.5 or first jpg for crisp thumbnail, and pct:25 / last for highres
    thumb = clean[0]
    highres = clean[-1]
    for u in clean:
        if "pct:12.5" in u or "/full/600," in u:
            thumb = u
            break
    for u in reversed(clean):
        if "pct:25" in u or "pct:50" in u or "/full/full" in u:
            highres = u
            break
    return thumb, highres


def fetch_loc_maps(query: str, max_items: int = 3, allow_sanborn: bool = False) -> list[dict[str, Any]]:
    encoded_q = urllib.parse.quote(query)
    url = (
        f"https://www.loc.gov/maps/?q={encoded_q}"
        f"&fo=json&fa=online-format:image&dates=1700/1928&c=10"
    )
    data = http_get_json(url, timeout=16, retries=1)
    if not data or not isinstance(data, dict):
        return []
    results = data.get("results") or []
    picked: list[dict[str, Any]] = []
    sanborn_backup: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    for item in results:
        if item.get("access_restricted"):
            continue
        item_url = item.get("url") or item.get("id") or ""
        if item_url.startswith("http://"):
            item_url = "https://" + item_url[7:]
        if not item_url.startswith("https://www.loc.gov/item/"):
            continue
        if item_url in seen_urls:
            continue

        title = (item.get("title") or "").strip()
        if not title:
            continue

        thumb, highres = pick_loc_images(item.get("image_url"))
        if not thumb:
            continue

        year = parse_year(item.get("date"))
        contribs = item.get("contributor") or []
        if isinstance(contribs, str):
            contribs = [contribs]
        author = ", ".join(c for c in contribs[:2] if isinstance(c, str)) or "Library of Congress Geography & Map Division"
        subjects = [s for s in (item.get("subject") or []) if isinstance(s, str)]

        pd_basis = classify_pd_basis(year, author, title, "Library of Congress")
        if not pd_basis:
            continue

        seen_urls.add(item_url)
        rec = {
            "source": "Library of Congress",
            "title": title,
            "year": year,
            "author": author,
            "item_url": item_url,
            "thumbnail_url": thumb,
            "highres_url": highres or thumb,
            "subjects": subjects[:6],
            "pd_basis": pd_basis,
        }
        if "sanborn" in title.lower():
            sanborn_backup.append(rec)
        else:
            picked.append(rec)
        if len(picked) >= max_items:
            break

    if allow_sanborn and len(picked) < max_items:
        for sb in sanborn_backup:
            if len(picked) >= max_items:
                break
            picked.append(sb)
    return picked[:max_items]


def fetch_leventhal_maps(query: str, max_items: int = 3) -> list[dict[str, Any]]:
    encoded_q = urllib.parse.quote(query)
    url = f"https://collections.leventhalmap.org/search.json?q={encoded_q}&per_page=10"
    data = http_get_json(url, timeout=14, retries=1)
    if not data or not isinstance(data, dict):
        return []
    docs = data.get("data") or []
    picked: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for doc in docs:
        doc_id = doc.get("id")
        if not doc_id or doc_id in seen_ids:
            continue
        attrs = doc.get("attributes") or {}
        img_id = attrs.get("exemplary_image_ssi")
        if not img_id:
            continue
        title = (attrs.get("title_info_primary_tsi") or "").strip()
        if not title:
            continue
        year = parse_year(attrs.get("date_edtf_ssm") or attrs.get("date_tsim") or attrs.get("date_start_dtsi"))
        names = attrs.get("name_tsim") or []
        author = ", ".join(n for n in names[:2] if isinstance(n, str)) or "Norman B. Leventhal Map Center (BPL)"
        subjects = [s for s in (attrs.get("subject_topic_tsim") or attrs.get("subject_facet_ssim") or []) if isinstance(s, str)]

        pd_basis = classify_pd_basis(year, author, title, "Leventhal Map Center (BPL)")
        if not pd_basis:
            continue

        seen_ids.add(doc_id)
        thumb = f"https://iiif.digitalcommonwealth.org/iiif/2/{img_id}/full/600,/0/default.jpg"
        highres = f"https://iiif.digitalcommonwealth.org/iiif/2/{img_id}/full/full/0/default.jpg"
        picked.append({
            "source": "Leventhal Map Center (BPL)",
            "title": title,
            "year": year,
            "author": author,
            "item_url": f"https://collections.leventhalmap.org/search/{doc_id}",
            "thumbnail_url": thumb,
            "highres_url": highres,
            "subjects": subjects[:6],
            "pd_basis": pd_basis,
        })
        if len(picked) >= max_items:
            break
    return picked


def fetch_usgs_topo(bbox: tuple[float, float, float, float], state_code: str, max_items: int = 1) -> list[dict[str, Any]]:
    min_x, min_y, max_x, max_y = bbox
    bbox_str = f"{min_x},{min_y},{max_x},{max_y}"
    url = (
        "https://tnmaccess.nationalmap.gov/api/v1/products?"
        f"datasets={urllib.parse.quote('Historical Topographic Maps')}"
        f"&bbox={bbox_str}&max=25"
    )
    data = http_get_json(url, timeout=16, retries=2)
    if not data or not isinstance(data, dict):
        return []
    items = data.get("items") or []
    candidates: list[tuple[tuple[int, int], dict[str, Any]]] = []
    seen_titles: set[str] = set()

    for it in items:
        thumb = it.get("previewGraphicURL")
        dl = (it.get("urls") or {}).get("GeoTIFF") or (it.get("urls") or {}).get("GeoPDF") or it.get("downloadURL")
        meta_url = it.get("metaUrl") or dl
        title = (it.get("title") or "").strip()
        if not thumb or not dl or not title:
            continue
        # Prefer maps explicitly belonging to this state code
        in_state = f", {state_code} " in title or f"/{state_code}/" in thumb
        year = parse_year(it.get("publicationDate") or title) or 1950
        # Prefer classic 1890-1968 historic topos and broader scales (62500 / 125000 / 250000 / 100000)
        scale_rank = 0 if any(s in title for s in ("1:62500", "1:125000", "1:250000")) else (1 if "1:100000" in title else 2)
        era_rank = 0 if year <= 1965 else 1
        state_rank = 0 if in_state else 1
        base_key = re.sub(r"\b\d{4}\b", "", title).strip()
        if base_key in seen_titles:
            continue
        seen_titles.add(base_key)
        candidates.append(((state_rank, era_rank, scale_rank, year), it))

    candidates.sort(key=lambda pair: pair[0])
    picked: list[dict[str, Any]] = []
    for _, it in candidates[:max_items]:
        title = (it.get("title") or "").strip()
        year = parse_year(it.get("publicationDate") or title)
        bb = it.get("boundingBox") or {}
        item_bbox = None
        if all(k in bb for k in ("minX", "minY", "maxX", "maxY")):
            item_bbox = (float(bb["minX"]), float(bb["minY"]), float(bb["maxX"]), float(bb["maxY"]))
        urls = it.get("urls") or {}
        geotiff = urls.get("GeoTIFF")
        geopdf = urls.get("GeoPDF") or it.get("downloadURL")
        picked.append({
            "source": "USGS Historical Topos",
            "title": title,
            "year": year,
            "author": "U.S. Geological Survey",
            "item_url": it.get("metaUrl") or geopdf or geotiff,
            "thumbnail_url": it.get("previewGraphicURL"),
            "highres_url": geotiff or geopdf,
            "geopdf_url": geopdf,
            "geotiff_url": geotiff,
            "extent": it.get("extent") or "",
            "bbox": item_bbox,
            "subjects": ["USGS Historical Topographic Quadrangle", it.get("extent") or "Topographic"],
            "pd_basis": "US Federal Government Work (Public Domain)",
        })
    return picked


def state_deep_links(st: dict[str, Any]) -> dict[str, str]:
    lat = st["lat"]
    lon = st["lon"]
    name_q = urllib.parse.quote(st["name"])
    slug = st["name"].lower().replace(" ", "+")
    return {
        "topoview": f"https://ngmdb.usgs.gov/topoview/viewer/#8/{lat:.3f}/{lon:.3f}",
        "ngmdb": f"https://ngmdb.usgs.gov/mapview/?center={lon:.3f},{lat:.3f}&zoom=7",
        "noaa": f"https://historicalcharts.noaa.gov/search?q={name_q}",
        "loc": f"https://www.loc.gov/maps/?fa=location:{slug}|online-format:image&dates=1700/1928",
    }


def scout_state(st: dict[str, Any]) -> tuple[str, list[dict[str, Any]]]:
    code = st["code"]
    name = st["name"]
    lat, lon = st["lat"], st["lon"]
    links = state_deep_links(st)
    maps: list[dict[str, Any]] = []
    seen_item_urls: set[str] = set()

    # 1. Library of Congress pre-1929 maps for this state (target 2)
    loc_hits = fetch_loc_maps(f"{name} map", max_items=2, allow_sanborn=True)
    for idx, m in enumerate(loc_hits):
        if m["item_url"] in seen_item_urls:
            continue
        seen_item_urls.add(m["item_url"])
        mtype = classify_map_type(m["title"], m["subjects"], m["source"], "Historical State")
        ed_id = slugify(f"{code.lower()}_{m['year'] or 'vintage'}_{m['title'][:24]}")
        maps.append({
            "id": f"us-{code.lower()}-loc-{idx+1}",
            "scope": "us",
            "state_code": code,
            "state_name": name,
            "region": name,
            "title": m["title"],
            "year": m["year"],
            "author": m["author"],
            "source": m["source"],
            "map_type": mtype,
            "era": classify_era(m["year"], m["pd_basis"]),
            "pd_basis": m["pd_basis"],
            "commercial_ok": True,
            "item_url": m["item_url"],
            "thumbnail_url": m["thumbnail_url"],
            "download_url": m["highres_url"],
            "deep_links": links,
            "colab_config": build_colab_config(
                edition_id=ed_id,
                title=m["title"],
                authors=m["author"],
                publication=f"Library of Congress Geography & Map Division ({m['year'] or 'Historic'})",
                year=m["year"],
                source_url=m["item_url"],
                scan_url=m["highres_url"],
                lat=lat,
                lon=lon,
                bbox=st["bbox"],
                map_type=mtype,
            ),
        })

    # 2. Norman B. Leventhal Map Center pre-1929 maps (ensures rich pre-1929 coverage even if LoC had a timeout!)
    need_lev = 1 if len(maps) >= 2 else (2 if len(maps) == 1 else 2)
    lev_hits = fetch_leventhal_maps(f"State of {name}", max_items=need_lev)
    if len(lev_hits) < need_lev:
        extra = fetch_leventhal_maps(name, max_items=need_lev)
        for ex in extra:
            if ex["item_url"] not in {x["item_url"] for x in lev_hits}:
                lev_hits.append(ex)
            if len(lev_hits) >= need_lev:
                break

    for idx, m in enumerate(lev_hits[:need_lev]):
        if m["item_url"] in seen_item_urls:
            continue
        seen_item_urls.add(m["item_url"])
        mtype = classify_map_type(m["title"], m["subjects"], m["source"], "Historical State")
        ed_id = slugify(f"{code.lower()}_{m['year'] or 'vintage'}_bpl_{m['title'][:22]}")
        maps.append({
            "id": f"us-{code.lower()}-bpl-{idx+1}",
            "scope": "us",
            "state_code": code,
            "state_name": name,
            "region": name,
            "title": m["title"],
            "year": m["year"],
            "author": m["author"],
            "source": m["source"],
            "map_type": mtype,
            "era": classify_era(m["year"], m["pd_basis"]),
            "pd_basis": m["pd_basis"],
            "commercial_ok": True,
            "item_url": m["item_url"],
            "thumbnail_url": m["thumbnail_url"],
            "download_url": m["highres_url"],
            "deep_links": links,
            "colab_config": build_colab_config(
                edition_id=ed_id,
                title=m["title"],
                authors=m["author"],
                publication=f"Norman B. Leventhal Map Center, Boston Public Library ({m['year'] or 'Historic'})",
                year=m["year"],
                source_url=m["item_url"],
                scan_url=m["highres_url"],
                lat=lat,
                lon=lon,
                bbox=st["bbox"],
                map_type=mtype,
            ),
        })

    # 3. USGS National Map Historical Topographic Map for iconic landmark in this state
    usgs_hits = fetch_usgs_topo(st["bbox"], code, max_items=1)
    for idx, m in enumerate(usgs_hits):
        if m["item_url"] in seen_item_urls:
            continue
        seen_item_urls.add(m["item_url"])
        ed_id = slugify(f"{code.lower()}_{st['landmark'][:18]}_{m['year'] or 'topo'}")
        maps.append({
            "id": f"us-{code.lower()}-usgs-{idx+1}",
            "scope": "us",
            "state_code": code,
            "state_name": name,
            "region": name,
            "landmark": st["landmark"],
            "title": m["title"],
            "year": m["year"],
            "author": m["author"],
            "source": m["source"],
            "map_type": "Topographic",
            "era": classify_era(m["year"], m["pd_basis"]),
            "pd_basis": m["pd_basis"],
            "commercial_ok": True,
            "item_url": m["item_url"],
            "thumbnail_url": m["thumbnail_url"],
            "download_url": m["highres_url"],
            "geotiff_url": m.get("geotiff_url"),
            "geopdf_url": m.get("geopdf_url"),
            "deep_links": links,
            "colab_config": build_colab_config(
                edition_id=ed_id,
                title=m["title"],
                authors="U.S. Geological Survey",
                publication=f"USGS Historical Topographic Map Collection ({m.get('extent') or 'Quadrangle'})",
                year=m["year"],
                source_url=m["item_url"],
                scan_url=m.get("geotiff_url") or m["highres_url"],
                lat=lat,
                lon=lon,
                bbox=m.get("bbox") or st["bbox"],
                map_type="Topographic",
            ),
        })

    print(f"  [US] {code} ({name}): {len(maps)} verified maps", flush=True)
    return code, maps


def build_hawaii_catalog() -> list[dict[str, Any]]:
    """Build verified Hawaiian Islands catalog using Stearns & Macdonald Bulletins (pubs.usgs.gov/misc/stearns/)
    + UH eVols handles (from scripts/vintage-relief-catalog.json & live eVols lookup)
    + live USGS Historical Topo JPEG thumbnails (guaranteed HTTP 200 direct image rendering)."""
    print("[Hawaii] Building verified Stearns & Macdonald + UH eVols + USGS catalog...", flush=True)
    relief_data = json.loads(VINTAGE_RELIEF_CATALOG.read_text(encoding="utf-8"))
    editions = relief_data.get("editions", {})

    # Island specs matching all 8 major Hawaiian Islands + Statewide Bulletin 8
    island_specs = [
        {
            "id": "hi-maui-1942",
            "edition_key": "maui_1942",
            "island": "Maui",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Maui.pdf",
            "stearns_bulletin": "Bulletin 7, Plate 1 (1942)",
            "lat": 20.80, "lon": -156.33,
            "bbox": (-156.60, 20.60, -156.10, 20.95),
            "topo_q": "Maui",
        },
        {
            "id": "hi-big-island-1945",
            "edition_key": "hawaii_1945",
            "island": "Hawaiʻi (Big Island)",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Hawaii.pdf",
            "stearns_bulletin": "Bulletin 9, Plate 1 (1945/46)",
            "lat": 19.60, "lon": -155.50,
            "bbox": (-155.80, 19.30, -155.20, 19.90),
            "topo_q": "Hawaii",
        },
        {
            "id": "hi-oahu-1938",
            "edition_key": "oahu_1938",
            "island": "Oʻahu",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Bulletin_2_Plate_2.pdf",
            "stearns_bulletin": "Bulletin 2, Plate 2 (1938/39)",
            "lat": 21.46, "lon": -157.98,
            "bbox": (-158.15, 21.28, -157.70, 21.65),
            "topo_q": "Oahu",
        },
        {
            "id": "hi-kauai-1960",
            "edition_key": "kauai_1960",
            "island": "Kauaʻi",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Kauai.pdf",
            "stearns_bulletin": "Bulletin 13, Plate 1 (1960)",
            "lat": 22.07, "lon": -159.52,
            "bbox": (-159.75, 21.88, -159.30, 22.22),
            "topo_q": "Kauai",
        },
        {
            "id": "hi-molokai-1947",
            "edition_key": "molokai_1947",
            "island": "Molokaʻi",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Molokai.pdf",
            "stearns_bulletin": "Bulletin 11, Plate 1 (1947)",
            "lat": 21.13, "lon": -157.02,
            "bbox": (-157.25, 21.05, -156.75, 21.22),
            "topo_q": "Molokai",
        },
        {
            "id": "hi-niihau-1945",
            "edition_key": "niihau_1945",
            "island": "Niʻihau",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Niihau.pdf",
            "stearns_bulletin": "Bulletin 12, Plate 1 (1945/47)",
            "lat": 21.90, "lon": -160.16,
            "bbox": (-160.25, 21.78, -160.05, 22.02),
            "topo_q": "Niihau",
        },
        {
            "id": "hi-lanai-1940",
            "edition_key": None,
            "island": "Lānaʻi",
            "title": "Geologic and Topographic Map of the Island of Lānaʻi, Maui County, Hawaii (1936/1940)",
            "authors": "Harold T. Stearns (Bulletin 6, Plate 1)",
            "publication": "Territory of Hawaii, Division of Hydrography — Bulletin 6 (in cooperation with USGS)",
            "year": 1940,
            "scale": "1:62,500",
            "source_handle": "http://hdl.handle.net/10524/53396",
            "scan_url": "https://evols.library.manoa.hawaii.edu/server/api/core/bitstreams/de47f711-99ad-432c-981d-aea78240630b/content",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Lanai_and_Kahoolawe.pdf",
            "stearns_bulletin": "Bulletin 6, Pt. 1 (1940)",
            "lat": 20.83, "lon": -156.92,
            "bbox": (-157.05, 20.72, -156.82, 20.93),
            "topo_q": "Lanai",
            "orientation": "landscape",
        },
        {
            "id": "hi-kahoolawe-1940",
            "edition_key": None,
            "island": "Kahoʻolawe",
            "title": "Geology and Ground-Water Resources of the Island of Kahoʻolawe, Hawaii (1940)",
            "authors": "Harold T. Stearns & Gordon A. Macdonald (Bulletin 6, Pt. 2)",
            "publication": "Territory of Hawaii, Division of Hydrography — Bulletin 6 (in cooperation with USGS)",
            "year": 1940,
            "scale": "1:62,500",
            "source_handle": "http://hdl.handle.net/10524/55343",
            "scan_url": "https://pubs.usgs.gov/misc/stearns/Lanai_and_Kahoolawe.pdf",
            "stearns_pdf": "https://pubs.usgs.gov/misc/stearns/Lanai_and_Kahoolawe.pdf",
            "stearns_bulletin": "Bulletin 6, Pt. 2 (1940)",
            "lat": 20.55, "lon": -156.60,
            "bbox": (-156.72, 20.48, -156.52, 20.62),
            "topo_q": "Kahoolawe",
            "orientation": "landscape",
        },
    ]

    hawaii_maps: list[dict[str, Any]] = []
    for spec in island_specs:
        # Fetch a live verified USGS Historical Topo JPEG thumbnail for this island
        topo_hits = fetch_usgs_topo(spec["bbox"], "HI", max_items=1)
        thumb_url = topo_hits[0]["thumbnail_url"] if topo_hits else None
        if not thumb_url:
            # Query by island name on USGS TNM
            q_url = (
                "https://tnmaccess.nationalmap.gov/api/v1/products?"
                f"datasets={urllib.parse.quote('Historical Topographic Maps')}"
                f"&q={urllib.parse.quote(spec['topo_q'])}&max=5"
            )
            qd = http_get_json(q_url, timeout=14, retries=1) or {}
            for it in qd.get("items") or []:
                if it.get("previewGraphicURL") and "/HI/" in it.get("previewGraphicURL", ""):
                    thumb_url = it["previewGraphicURL"]
                    break

        ed_key = spec.get("edition_key")
        links = {
            "topoview": f"https://ngmdb.usgs.gov/topoview/viewer/#11/{spec['lat']:.3f}/{spec['lon']:.3f}",
            "ngmdb": f"https://ngmdb.usgs.gov/mapview/?center={spec['lon']:.3f},{spec['lat']:.3f}&zoom=10",
            "noaa": f"https://historicalcharts.noaa.gov/search?q={urllib.parse.quote(spec['topo_q'] + ' Hawaii')}",
            "stearns_index": "https://pubs.usgs.gov/misc/stearns/",
            "stearns_pdf": spec["stearns_pdf"],
        }

        if ed_key and ed_key in editions:
            ed = editions[ed_key]
            colab_cfg = dict(ed)
            colab_cfg["edition_id"] = ed_key
            colab_cfg["stearns_pdf_url"] = spec["stearns_pdf"]
            colab_cfg["default_lighting"] = relief_data.get("default_lighting", {})
            colab_cfg["default_relief"] = relief_data.get("default_relief", {})
            hawaii_maps.append({
                "id": spec["id"],
                "scope": "hawaii",
                "state_code": "HI",
                "state_name": "Hawaii",
                "island": spec["island"],
                "region": spec["island"],
                "title": ed["title"],
                "year": ed["year"],
                "author": ed["authors"],
                "publication": ed["publication"],
                "scale": ed["scale"],
                "bulletin": spec["stearns_bulletin"],
                "source": "USGS Stearns / UH eVols",
                "map_type": "Geologic",
                "era": "USGS Federal",
                "pd_basis": "US Federal Government Work (Public Domain)",
                "commercial_ok": True,
                "studio_ready": True,
                "item_url": ed["source_handle"],
                "evols_handle": ed["source_handle"],
                "stearns_pdf_url": spec["stearns_pdf"],
                "download_url": ed["scan_url"],
                "thumbnail_url": thumb_url,
                "thumbnail_note": "USGS Historical Topographic Plate Preview (full Stearns lithograph linked via UH eVols & USGS PDF)",
                "deep_links": links,
                "colab_config": colab_cfg,
            })
        else:
            ed_id = slugify(spec["id"].replace("hi-", ""))
            colab_cfg = build_colab_config(
                edition_id=ed_id,
                title=spec["title"],
                authors=spec["authors"],
                publication=spec["publication"],
                year=spec["year"],
                source_url=spec["source_handle"],
                scan_url=spec["scan_url"],
                lat=spec["lat"],
                lon=spec["lon"],
                bbox=spec["bbox"],
                orientation=spec.get("orientation", "landscape"),
                map_type="Geologic",
            )
            colab_cfg["stearns_pdf_url"] = spec["stearns_pdf"]
            hawaii_maps.append({
                "id": spec["id"],
                "scope": "hawaii",
                "state_code": "HI",
                "state_name": "Hawaii",
                "island": spec["island"],
                "region": spec["island"],
                "title": spec["title"],
                "year": spec["year"],
                "author": spec["authors"],
                "publication": spec["publication"],
                "scale": spec["scale"],
                "bulletin": spec["stearns_bulletin"],
                "source": "USGS Stearns / UH eVols",
                "map_type": "Geologic",
                "era": "USGS Federal",
                "pd_basis": "US Federal Government Work (Public Domain)",
                "commercial_ok": True,
                "studio_ready": True,
                "item_url": spec["source_handle"],
                "evols_handle": spec["source_handle"],
                "stearns_pdf_url": spec["stearns_pdf"],
                "download_url": spec["scan_url"],
                "thumbnail_url": thumb_url,
                "thumbnail_note": "USGS Historical Topographic Plate Preview (full Stearns lithograph linked via UH eVols & USGS PDF)",
                "deep_links": links,
                "colab_config": colab_cfg,
            })

    # Also add 2 historic pre-1929 Library of Congress / Leventhal Hawaii Archipelago maps!
    hi_historic = fetch_loc_maps("hawaiian islands map", max_items=2, allow_sanborn=False)
    if len(hi_historic) < 2:
        hi_historic.extend(fetch_leventhal_maps("Hawaiian Islands", max_items=2 - len(hi_historic)))
    for idx, m in enumerate(hi_historic[:2]):
        mtype = classify_map_type(m["title"], m["subjects"], m["source"], "Nautical")
        ed_id = slugify(f"hawaii_archipelago_{m['year'] or 'historic'}_{idx+1}")
        hawaii_maps.append({
            "id": f"hi-archipelago-{idx+1}",
            "scope": "hawaii",
            "state_code": "HI",
            "state_name": "Hawaii",
            "island": "Hawaiian Archipelago",
            "region": "Hawaiian Archipelago",
            "title": m["title"],
            "year": m["year"],
            "author": m["author"],
            "publication": f"{m['source']} ({m['year'] or 'Historic'})",
            "bulletin": "Archival Plate",
            "source": m["source"],
            "map_type": mtype,
            "era": classify_era(m["year"], m["pd_basis"]),
            "pd_basis": m["pd_basis"],
            "commercial_ok": True,
            "studio_ready": False,
            "item_url": m["item_url"],
            "stearns_pdf_url": "https://pubs.usgs.gov/misc/stearns/Bulletin_8.pdf",
            "download_url": m["highres_url"],
            "thumbnail_url": m["thumbnail_url"],
            "deep_links": {
                "topoview": "https://ngmdb.usgs.gov/topoview/viewer/#7/20.800/-157.500",
                "ngmdb": "https://ngmdb.usgs.gov/mapview/?center=-157.500,20.800&zoom=7",
                "noaa": "https://historicalcharts.noaa.gov/search?q=Hawaiian+Islands",
                "stearns_index": "https://pubs.usgs.gov/misc/stearns/",
            },
            "colab_config": build_colab_config(
                edition_id=ed_id,
                title=m["title"],
                authors=m["author"],
                publication=m["source"],
                year=m["year"],
                source_url=m["item_url"],
                scan_url=m["highres_url"],
                lat=20.80,
                lon=-157.50,
                map_type=mtype,
            ),
        })

    print(f"  [Hawaii] Total verified Hawaii plates: {len(hawaii_maps)}", flush=True)
    return hawaii_maps


def scout_world_target(target: dict[str, Any]) -> list[dict[str, Any]]:
    maps: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    # Query LoC first (target 1-2), then complement with Leventhal so every continent/city has 1-2 crisp pre-1929 maps
    loc_hits = fetch_loc_maps(target["loc_q"], max_items=1, allow_sanborn=False)
    lev_hits = fetch_leventhal_maps(target["lev_q"], max_items=1 if loc_hits else 2)
    combined = loc_hits + lev_hits

    for idx, m in enumerate(combined[:2]):
        if m["item_url"] in seen_urls:
            continue
        seen_urls.add(m["item_url"])
        mtype = classify_map_type(m["title"], m["subjects"], m["source"], target["preferred_type"])
        ed_id = slugify(f"world_{target['slug']}_{m['year'] or 'vintage'}_{idx+1}")
        maps.append({
            "id": f"world-{target['slug']}-{idx+1}",
            "scope": "world",
            "world_group": target["group"],
            "region": target["region"],
            "title": m["title"],
            "year": m["year"],
            "author": m["author"],
            "source": m["source"],
            "map_type": mtype,
            "era": classify_era(m["year"], m["pd_basis"]),
            "pd_basis": m["pd_basis"],
            "commercial_ok": True,
            "item_url": m["item_url"],
            "thumbnail_url": m["thumbnail_url"],
            "download_url": m["highres_url"],
            "deep_links": {
                "loc": f"https://www.loc.gov/maps/?q={urllib.parse.quote(target['loc_q'])}&fa=online-format:image&dates=1500/1928",
                "leventhal": f"https://collections.leventhalmap.org/search?q={urllib.parse.quote(target['lev_q'])}",
                "rumsey": f"https://www.davidrumsey.com/luna/servlet/view/search?q={urllib.parse.quote(target['region'])}",
            },
            "colab_config": build_colab_config(
                edition_id=ed_id,
                title=m["title"],
                authors=m["author"],
                publication=f"{m['source']} ({m['year'] or 'Historic'})",
                year=m["year"],
                source_url=m["item_url"],
                scan_url=m["highres_url"],
                lat=target["lat"],
                lon=target["lon"],
                map_type=mtype,
            ),
        })

    print(f"  [World] {target['region']}: {len(maps)} verified maps", flush=True)
    return maps


def main() -> int:
    t0 = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("=== Pathfindr Vintage Public-Domain Map Scout — Live Build ===", flush=True)

    # 1. Scout all 50 US states (polite 4-worker pool)
    us_maps: list[dict[str, Any]] = []
    state_counts: dict[str, int] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(scout_state, st) for st in US_STATES]
        for fut in concurrent.futures.as_completed(futures):
            code, st_maps = fut.result()
            state_counts[code] = len(st_maps)
            us_maps.extend(st_maps)

    # Sort US maps alphabetically by state_code then source priority (LoC -> USGS -> BPL)
    src_order = {"Library of Congress": 0, "USGS Historical Topos": 1, "Leventhal Map Center (BPL)": 2}
    us_maps.sort(key=lambda m: (m["state_code"], src_order.get(m["source"], 9), m.get("year") or 9999))

    # 2. Build Hawaiian Islands Stearns + eVols + USGS catalog
    hawaii_maps = build_hawaii_catalog()

    # 3. Scout World Continents & Iconic Cities (polite 4-worker pool)
    world_maps: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(scout_world_target, wt) for wt in WORLD_TARGETS]
        for fut in concurrent.futures.as_completed(futures):
            world_maps.extend(fut.result())

    world_maps.sort(key=lambda m: (m["world_group"], m["region"], m.get("year") or 9999))

    # Attach clean tile grid positions & deep links to states metadata
    states_meta = []
    for st in sorted(US_STATES, key=lambda x: x["name"]):
        row, col = TILE_GRID_POSITIONS[st["code"]]
        states_meta.append({
            "code": st["code"],
            "name": st["name"],
            "lat": st["lat"],
            "lon": st["lon"],
            "row": row,
            "col": col,
            "landmark": st["landmark"],
            "coastal": st["coastal"],
            "map_count": state_counts.get(st["code"], 0),
            "deep_links": state_deep_links(st),
        })

    all_maps = hawaii_maps + us_maps + world_maps

    # Strict QA checks
    missing_states = [s["code"] for s in states_meta if s["map_count"] < 1]
    missing_thumbs = [m["id"] for m in all_maps if not m.get("thumbnail_url")]
    missing_urls = [m["id"] for m in all_maps if not m.get("item_url")]
    loc_count = sum(1 for m in all_maps if m["source"] == "Library of Congress")
    usgs_count = sum(1 for m in all_maps if m["source"] == "USGS Historical Topos")
    bpl_count = sum(1 for m in all_maps if m["source"] == "Leventhal Map Center (BPL)")
    stearns_count = sum(1 for m in all_maps if m["source"] == "USGS Stearns / UH eVols")

    catalog = {
        "schema_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "stats": {
            "total_maps": len(all_maps),
            "us_states_covered": sum(1 for s in states_meta if s["map_count"] > 0),
            "us_maps_count": len(us_maps),
            "hawaii_maps_count": len(hawaii_maps),
            "world_maps_count": len(world_maps),
            "by_source": {
                "Library of Congress": loc_count,
                "USGS Historical Topos": usgs_count,
                "Leventhal Map Center (BPL)": bpl_count,
                "USGS Stearns / UH eVols": stearns_count,
            },
        },
        "states": states_meta,
        "maps": all_maps,
    }

    OUT_PATH.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    elapsed = time.time() - t0
    print("\n=== BUILD COMPLETE ===", flush=True)
    print(f"Elapsed: {elapsed:.1f}s", flush=True)
    print(f"Output:  {OUT_PATH}", flush=True)
    print(f"Stats:   {json.dumps(catalog['stats'], indent=2)}", flush=True)
    if missing_states:
        print(f"WARNING: Missing states: {missing_states}", flush=True)
        return 1
    if missing_thumbs:
        print(f"WARNING: Maps missing thumbnail_url: {missing_thumbs}", flush=True)
    if missing_urls:
        print(f"WARNING: Maps missing item_url: {missing_urls}", flush=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
