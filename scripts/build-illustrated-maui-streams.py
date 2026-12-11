#!/usr/bin/env python3
"""Fetch and generalize Maui's published State GIS stream lines for print."""
import json
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "prints/data/maui-story-streams.json"
URL = "https://geodata.hawaii.gov/arcgis/rest/services/FreshWater/MapServer/1/query"
BOUNDS = "-156.78,20.43,-155.86,21.1"
FILTER = "(type='PERENNIAL' AND length>2000) OR (type='NON-PERENNIAL' AND length>7000)"


def distance(point, first, last):
    ax, ay = first
    bx, by = last
    px, py = point
    dx, dy = bx - ax, by - ay
    if dx == dy == 0:
        return ((px - ax) ** 2 + (py - ay) ** 2) ** .5
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return ((px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2) ** .5


def simplify(points, tolerance=.00009):
    if len(points) <= 2:
        return points
    first, last = points[0], points[-1]
    index = max(range(1, len(points) - 1), key=lambda i: distance(points[i], first, last))
    if distance(points[index], first, last) <= tolerance:
        return [first, last]
    return simplify(points[:index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def main():
    params = {
        "f": "json", "where": FILTER, "geometry": BOUNDS,
        "geometryType": "esriGeometryEnvelope", "inSR": "4326", "outSR": "4326",
        "spatialRel": "esriSpatialRelIntersects", "outFields": "objectid,length,type,stream_nam",
        "returnGeometry": "true", "resultRecordCount": "5000",
    }
    response = requests.get(URL, params=params, timeout=90)
    response.raise_for_status()
    source = response.json()
    if source.get("error") or source.get("exceededTransferLimit"):
        raise SystemExit(f"Incomplete stream source: {source.get('error') or 'transfer limit'}")
    streams = []
    for item in source["features"]:
        a = item["attributes"]
        for raw in item.get("geometry", {}).get("paths", []):
            points = [[round(lon, 6), round(lat, 6)] for lon, lat in simplify(raw)]
            if len(points) >= 2:
                streams.append({"id": a["objectid"], "name": a["stream_nam"], "type": a["type"], "lengthMeters": round(a["length"]), "points": points})
    if len(streams) < 100:
        raise SystemExit(f"Unexpected stream count: {len(streams)}")
    DEST.write_text(json.dumps({"schema": 1, "sourceId": "hawaii-dar-streams", "query": FILTER, "generalizationDegrees": .00009, "streams": streams}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Wrote {len(streams)} stream paths to {DEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
