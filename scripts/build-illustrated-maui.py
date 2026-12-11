#!/usr/bin/env python3
"""Build reproducible woodland density cells for the illustrated Maui prototype.

Input tiles are ESA WorldCover 2021 v200 GeoTIFFs. The checked-in output is a
small, print-scale sample; the original rasters remain outside public output.
"""
import hashlib
import json
import math
import os
from pathlib import Path

import rasterio

ROOT = Path(__file__).resolve().parents[1]
TILES = [ROOT / "output/story-map/source/N18W159.tif", ROOT / "output/story-map/source/N18W156.tif"]
DEST = ROOT / "prints/data/maui-story-layers.json"
BOUNDS = [-156.95, 20.4, -155.85, 21.0]
STEP = 0.009
OFFSETS = [-0.003, -0.0015, 0, 0.0015, 0.003]


def main():
    missing = [str(path) for path in TILES if not path.exists()]
    if missing:
        raise SystemExit("Missing WorldCover tiles: " + ", ".join(missing))
    sources = [rasterio.open(path) for path in TILES]
    cells = []
    samples = []
    cell_info = []
    cols = math.ceil((BOUNDS[2] - BOUNDS[0]) / STEP)
    rows = math.ceil((BOUNDS[3] - BOUNDS[1]) / STEP)
    for row in range(rows):
        lat = BOUNDS[1] + (row + 0.5) * STEP
        for col in range(cols):
            lon = BOUNDS[0] + (col + 0.5) * STEP
            points = [(lon + dx, lat + dy) for dy in OFFSETS for dx in OFFSETS]
            samples.extend(points)
            cell_info.append((round(lon, 6), round(lat, 6)))
    values = [None] * len(samples)
    for source in sources:
        indices = [i for i, (lon, lat) in enumerate(samples) if source.bounds.left <= lon < source.bounds.right and source.bounds.bottom <= lat < source.bounds.top]
        for index, value in zip(indices, source.sample((samples[i] for i in indices))):
            values[index] = int(value[0])
    for i, (lon, lat) in enumerate(cell_info):
        group = values[i * 25:(i + 1) * 25]
        valid = [v for v in group if v not in (None, 0, 80)]  # 80 is permanent water.
        if not valid:
            continue
        tree = sum(v == 10 for v in valid)
        if tree >= 4:
            cells.append([lon, lat, round(tree / len(valid), 2)])
    payload = {
        "schema": 1,
        "sourceId": "esa-worldcover-2021-v200",
        "landCoverClass": 10,
        "method": "25 nearest-class samples per 0.009 degree cell; tree-cover fraction among non-water samples",
        "bounds": BOUNDS,
        "cells": cells,
        "inputSha256": {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in TILES},
    }
    DEST.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    for source in sources:
        source.close()
    print(f"Wrote {len(cells)} tree-cover cells to {DEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
