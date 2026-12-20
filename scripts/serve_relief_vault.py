#!/usr/bin/env python3
"""
Pathfindr Relief Vault — Local Interactive Gallery & Antigravity Agent Dispatcher

Serves output/map-vault/ on http://127.0.0.1:8790 with:
  GET  /api/state          -> catalog metadata, stars, dispatches, live built .blend status
  POST /api/star           -> toggle star on a map ID (persisted to output/map-vault/stars.json)
  POST /api/dispatch       -> spawn a new Antigravity agent conversation to flip map(s) into .blend
  POST /api/clear-stars    -> clear all stars
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
VAULT_DIR = ROOT / "output" / "map-vault"
BLENDS_DIR = ROOT / "output" / "vintage-relief-blends"
CATALOG_PATH = VAULT_DIR / "catalog.json"
STARS_PATH = VAULT_DIR / "stars.json"
DISPATCHES_PATH = VAULT_DIR / "dispatches.json"

LS_ADDRESS = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "")
CSRF_TOKEN = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "")
PROJECT_ID = os.environ.get("ANTIGRAVITY_PROJECT_ID", "49138b42-b069-45d0-b373-32a8f8043cc7")
PORT = int(os.environ.get("RELIEF_VAULT_PORT", "8790"))


def load_json(path: Path, default: Any) -> Any:
    try:
        if path.exists():
            return json.loads(path.read_text())
    except Exception:
        pass
    return default


def save_json(path: Path, data: Any) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2))
    tmp.replace(path)


def build_flip_prompt(m: dict[str, Any]) -> str:
    mid = m["id"]
    title = m["title"]
    loc = m["location"]
    state = m["state"]
    yr = m.get("year") or ""
    series = m.get("series") or ""
    src_url = m["source_url"]
    is_geotiff = m.get("georeferenced", False)
    kind_note = (
        "This source is ALREADY a georeferenced USGS Historical Topographic GeoTIFF (`_geo.tif`). "
        "You can read its exact CRS/affine transform directly with `rasterio` (or `blender-addon/pathfindr_relief_studio/geo_worker.py` Workflow A) — zero manual guessing!"
        if is_geotiff
        else "This source is an official USGS high-resolution geologic plate PDF (`pubs.usgs.gov`). "
        "Render the largest map page cleanly via `pymupdf` (300 DPI / up to 10,800–14,400 px), georegister its neatline/control points to 10m USGS 3DEP DEM with verified `detJ > 0` and `folded = 0`, and extract crisp 1px-locked 3D legend swatch cards (`Carto_3D_Cards`) where present."
    )

    return f"""Build a self-contained, pre-pinned Pathfindr 3D relief `.blend` file for **{title}** (`{mid}`) and upload it to Google Drive `Blender_Studio/`.

### Map Metadata (Verified Public Domain)
- **Edition ID:** `{mid}`
- **Title:** {title} ({yr})
- **Location:** {loc} ({state})
- **Series:** {series}
- **Direct Verified Source URL:** {src_url}
- **Registration Note:** {kind_note}

### Required Deliverables (Follow Pathfindr Blender `.blend` Handoff Workflow in `AGENTS.md`)
1. Download the full-resolution source file from `{src_url}` into `output/vintage-relief-blends/_cache/`.
2. Register the edition in `scripts/vintage-relief-catalog.json` (if not already listed) and build the aligned 10m USGS 3DEP DEM heightfield, verifying `detJ > 0`, `folded = 0`, clean coastline/neatline masking, and crisp 1px-locked 3D legend swatch cards (`Carto_3D_Cards`) if the plate has a geologic legend.
3. Export a self-contained `.blend` file to `output/vintage-relief-blends/{mid}.blend` (packed vintage texture + live `Pathfindr_Relief_Control` Geometry Nodes rig + NW 312° golden-hour lighting + locked `OrthoPlateCam` + `Carto_3D_Cards`) compatible with **Pathfindr Relief Studio v2.0**.
4. Render a quick verification preview PNG (`output/vintage-relief-blends/_previews/{mid}_preview.png`) and visually inspect it with `read_file` to confirm zero folds, crisp alignment, and clean framing before uploading (fail closed if anything looks misaligned or broken).
5. Upload `output/vintage-relief-blends/{mid}.blend` to Google Drive folder `Blender_Studio/` (`167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`) via `gdrive mutate upload`, and update `output/vintage-relief-blends/blend_manifest.json`.
6. Reply concisely with the clickable Google Drive `.blend` download link (`https://drive.google.com/file/d/<id>/view`) and verification metrics.
"""


def call_conversation_service(method: str, payload: dict[str, Any]) -> tuple[bool, Any]:
    if not LS_ADDRESS or not CSRF_TOKEN:
        return False, "Antigravity ConversationService credentials not present in server environment."
    url = f"http://{LS_ADDRESS}/product.v1.ConversationService/{method}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": CSRF_TOKEN,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return True, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")[:300]
        return False, f"HTTP {e.code}: {body}"
    except Exception as e:
        return False, str(e)


def refresh_dispatch_states(dispatches: dict[str, Any]) -> dict[str, Any]:
    changed = False
    for mid, rec in list(dispatches.items()):
        # Check if .blend now exists on disk!
        if (BLENDS_DIR / f"{mid}.blend").exists():
            if rec.get("status") != "built":
                rec["status"] = "built"
                rec["updated_at"] = datetime.now(timezone.utc).isoformat()
                changed = True
            continue
        cid = rec.get("conversation_id")
        if cid and rec.get("status") in ("running", "dispatched"):
            ok, data = call_conversation_service("GetConversation", {"conversationId": cid})
            if ok and isinstance(data, dict):
                rs = (data.get("state") or {}).get("runState", "")
                if rs == "RUN_STATE_RUNNING":
                    rec["status"] = "running"
                elif rs == "RUN_STATE_IDLE":
                    rec["status"] = "idle"
                rec["updated_at"] = datetime.now(timezone.utc).isoformat()
                changed = True
    if changed:
        save_json(DISPATCHES_PATH, dispatches)
    return dispatches


class VaultHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(VAULT_DIR), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        # Keep logs clean
        sys.stderr.write(f"[vault] {self.address_string()} {format % args}\n")

    def send_json(self, payload: Any, status: int = 200) -> None:
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def read_body_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        if self.path.split("?")[0] == "/api/state":
            stars = load_json(STARS_PATH, [])
            dispatches = refresh_dispatch_states(load_json(DISPATCHES_PATH, {}))
            built_ids = sorted(p.stem for p in BLENDS_DIR.glob("*.blend"))
            self.send_json({
                "stars": stars,
                "dispatches": dispatches,
                "built_ids": built_ids,
                "dispatcher_connected": bool(LS_ADDRESS and CSRF_TOKEN),
            })
            return
        super().do_GET()

    def do_POST(self) -> None:
        route = self.path.split("?")[0]
        try:
            body = self.read_body_json()
        except Exception as e:
            self.send_json({"ok": False, "error": f"Invalid JSON: {e}"}, 400)
            return

        if route == "/api/star":
            mid = str(body.get("id", "")).strip()
            starred = bool(body.get("starred", True))
            stars = load_json(STARS_PATH, [])
            if starred and mid and mid not in stars:
                stars.append(mid)
            elif not starred and mid in stars:
                stars.remove(mid)
            save_json(STARS_PATH, stars)
            self.send_json({"ok": True, "stars": stars})
            return

        if route == "/api/clear-stars":
            save_json(STARS_PATH, [])
            self.send_json({"ok": True, "stars": []})
            return

        if route == "/api/prompt":
            mid = str(body.get("id", "")).strip()
            cat = load_json(CATALOG_PATH, {"maps": []})
            by_id = {m["id"]: m for m in cat.get("maps", [])}
            m = by_id.get(mid)
            if not m:
                self.send_json({"ok": False, "error": "Map ID not found"}, 404)
                return
            self.send_json({"ok": True, "prompt": build_flip_prompt(m)})
            return

        if route == "/api/dispatch":
            ids = body.get("ids") or ([body["id"]] if body.get("id") else [])
            cat = load_json(CATALOG_PATH, {"maps": []})
            by_id = {m["id"]: m for m in cat.get("maps", [])}
            dispatches = load_json(DISPATCHES_PATH, {})
            results = []
            for mid in ids:
                m = by_id.get(mid)
                if not m:
                    results.append({"id": mid, "ok": False, "error": "Unknown map ID"})
                    continue
                prompt = build_flip_prompt(m)
                conv_title = f"[Flip .blend] {m['title'][:58]}"
                ok, resp = call_conversation_service("CreateConversation", {
                    "projectId": PROJECT_ID,
                    "title": conv_title,
                    "model": "pro",
                    "tags": ["relief-vault", "blend-flip"],
                    "prompt": [{"text": prompt}],
                })
                now = datetime.now(timezone.utc).isoformat()
                if ok:
                    cid = (resp.get("conversation") or {}).get("id")
                    dispatches[mid] = {
                        "id": mid,
                        "title": m["title"],
                        "conversation_id": cid,
                        "status": "running",
                        "dispatched_at": now,
                        "updated_at": now,
                    }
                    results.append({"id": mid, "ok": True, "conversation_id": cid})
                else:
                    dispatches[mid] = {
                        "id": mid,
                        "title": m["title"],
                        "conversation_id": None,
                        "status": "queued_manual",
                        "error": str(resp),
                        "dispatched_at": now,
                        "updated_at": now,
                    }
                    results.append({"id": mid, "ok": False, "error": str(resp), "prompt": prompt})
            save_json(DISPATCHES_PATH, dispatches)
            self.send_json({"ok": any(r["ok"] for r in results), "results": results, "dispatches": dispatches})
            return

        self.send_json({"ok": False, "error": "Unknown endpoint"}, HTTPStatus.NOT_FOUND)


def main() -> None:
    VAULT_DIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), VaultHandler)
    print(f"Pathfindr Relief Vault serving http://127.0.0.1:{PORT}/ (dispatcher={'LIVE' if (LS_ADDRESS and CSRF_TOKEN) else 'OFFLINE'})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
