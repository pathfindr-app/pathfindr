#!/usr/bin/env python3
"""
Pathfindr 24h Render Review Gallery (http://127.0.0.1:8788/).

Serves a clean, zoomable browser gallery of all recent Pathfindr 3D Vintage Relief
renders (full qa_03 previews + qa_04 macro crops + direct Google Drive links).
"""

from __future__ import annotations

import html
import http.server
import os
import socketserver
import time
from pathlib import Path
from urllib.parse import unquote

PORT = int(os.environ.get("PATHFINDR_GALLERY_PORT", "8788"))

RENDERS = [
    {
        "id": "hawaii_1971_imw_bathy",
        "title": "Hawaii 1971 IMW Topo-Bathy (Pass 2)",
        "group": "Hawaii",
        "badge": "0 Flags • Pass 3 Polish Queued",
        "rendered_at": "Dec 13, 4:05 PM HST",
        "drive_id": "1YTw5dD03IafQHmqVLURCWZQfN8jqd1io",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/c4eaec5e-28f8-4185-9296-425b69d0fee6/scratch/pass2_qa/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/c4eaec5e-28f8-4185-9296-425b69d0fee6/scratch/pass2_qa/qa_04_macro_crops_draft.jpg",
        "notes": "3600×2700 DRAFT • 15/15 tint swatches locked <=1px • cov=100%, detJ=1.00 • unified sea-level-zero pass",
    },
    {
        "id": "maui_nui_1974_topo",
        "title": "Maui Nui 1974 1:250,000 Topo Relief (Pass 4)",
        "group": "Hawaii",
        "badge": "4-Agent QA In Progress",
        "rendered_at": "Dec 13, 4:05 PM HST",
        "drive_id": "1gU2tPL8430Wf6tg2i_MjoObSbiyfPjOK",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/ad621dd5-7e14-4253-a671-d4cb9ac0fcec/scratch/qa_pass4/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/ad621dd5-7e14-4253-a671-d4cb9ac0fcec/scratch/qa_pass4/qa_04_macro_crops_draft.jpg",
        "notes": "3600×2700 DRAFT • IoU=98.50%, Err=1.54px (Old Hawaiian EPSG:4135) • warm rag tint",
    },
    {
        "id": "kauai_1960",
        "title": "Kauai 1960 Geologic Relief (Pass 2)",
        "group": "Hawaii",
        "badge": "4-Agent QA In Progress",
        "rendered_at": "Dec 13, 4:05 PM HST",
        "drive_id": "1BJ9BplkmIFX07_UF3fcQmNuJv8Qmicq7",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/8ee1fede-4f1a-4f93-994d-51e6e7f99128/scratch/kauai_1960_qa/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/8ee1fede-4f1a-4f93-994d-51e6e7f99128/scratch/kauai_1960_qa/qa_04_macro_crops_draft.jpg",
        "notes": "3600×2400 DRAFT • IoU=98.24%, folded=0 • 25 symbol tiles extracted",
    },
    {
        "id": "san_juan_wolf_creek_1956_geology",
        "title": "[Ski 4/9] Wolf Creek & San Juan Region (1956)",
        "group": "Ski Lodges",
        "badge": "Stage 1 DRAFT Complete (Clouds OFF)",
        "rendered_at": "Dec 13, 2:14 PM HST",
        "drive_id": "1WjSTl9-n57ZtSvQvDeVkJYF3Sbbe8bNz",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/f20e0e53-f686-489c-8bac-8fac21eb7cb3/scratch/san_juan_wolf_creek/pass2/qa/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/f20e0e53-f686-489c-8bac-8fac21eb7cb3/scratch/san_juan_wolf_creek/pass2/qa/qa_04_macro_crops.jpg",
        "notes": "3600×2400 DRAFT • 70/70 swatches + stepped Index Map • cov=100%, 0 flags",
    },
    {
        "id": "central_black_hills_1925_geology",
        "title": "[Ski 3/9] Central Black Hills Dome (Folio 219, 1925)",
        "group": "Ski Lodges",
        "badge": "Tier-3 QA PASSED — Awaiting MASTER OK",
        "rendered_at": "Dec 13, 10:56 AM HST",
        "drive_id": "1ou3vMWm8JozQcAhUC-HRebsANI4Ktd7O",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/6929e031-aac1-4a73-b8d7-ef7195d0224b/scratch/central_black_hills/colab_pass5/qa_04_macro_crops_draft.jpg",
        "notes": "2700×3600 Portrait DRAFT • 4-Agent Adversarial QA PASSED",
    },
    {
        "id": "northern_black_hills_1909_geology",
        "title": "[Ski 2/9] Northern Black Hills & Devils Tower (1909)",
        "group": "Ski Lodges",
        "badge": "Tier-3 QA PASSED — Awaiting MASTER OK",
        "rendered_at": "Dec 12, 10:31 PM HST",
        "drive_id": "14Diuc9YviZk97hbzcC4Io1hldWhu7xLw",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/qa/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/34c4faa5-78e6-4d2a-99c2-93ff44686c26/scratch/northern_black_hills/pass3_colab/qa/qa_04_macro_crops_draft.jpg",
        "notes": "3600×2700 Landscape DRAFT • 4-Agent Adversarial QA PASSED",
    },
    {
        "id": "deadwood_lead_1925_geology",
        "title": "[Ski 1/9] Deadwood & Terry Peak (Lead Quad 1925)",
        "group": "Ski Lodges",
        "badge": "Tier-3 QA PASSED — Awaiting MASTER OK",
        "rendered_at": "Dec 12, 8:29 PM HST",
        "drive_id": "1K0OpiTq6Nr8pPdmGN3183Lg3PN9oWJA_",
        "local_qa03": "/Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_03_draft_preview.jpg",
        "local_qa04": "/Users/bradleyarakaki/.gemini/antigravity/brain/fd275bb0-b1bf-4ba6-a43d-f97093680a54/scratch/deadwood_lead/pass6_colab/qa/qa_04_macro_crops_draft.jpg",
        "notes": "2700×3600 Portrait DRAFT • 32/32 swatches locked • 4-Agent Adversarial QA PASSED",
    },
]

FILE_MAP: dict[str, Path] = {}
for item in RENDERS:
    FILE_MAP[f"/img/{item['id']}/qa03.jpg"] = Path(item["local_qa03"])
    FILE_MAP[f"/img/{item['id']}/qa04.jpg"] = Path(item["local_qa04"])


def render_html() -> str:
    cards = []
    for item in RENDERS:
        eid = html.escape(item["id"])
        title = html.escape(item["title"])
        badge = html.escape(item["badge"])
        group = html.escape(item["group"])
        rendered_at = html.escape(item["rendered_at"])
        notes = html.escape(item["notes"])
        drive_url = f"https://drive.google.com/file/d/{item['drive_id']}/view"
        qa03_url = f"/img/{eid}/qa03.jpg"
        qa04_url = f"/img/{eid}/qa04.jpg"
        cards.append(
            f"""
            <article class="card">
              <div class="thumb-wrap" onclick="openLightbox('{qa03_url}', '{title}', '{drive_url}')">
                <img src="{qa03_url}" alt="{title}" loading="lazy" />
                <span class="zoom-hint">Click to zoom full-res</span>
              </div>
              <div class="meta">
                <div class="top-row">
                  <span class="pill group">{group}</span>
                  <span class="pill status">{badge}</span>
                </div>
                <h2>{title}</h2>
                <p class="notes">{notes}</p>
                <div class="time">Rendered: {rendered_at}</div>
                <div class="actions">
                  <a class="btn primary" href="{qa03_url}" target="_blank">Full Preview</a>
                  <a class="btn" href="{qa04_url}" target="_blank">Macro Crops</a>
                  <a class="btn" href="{drive_url}" target="_blank">Google Drive ↗</a>
                </div>
              </div>
            </article>
            """
        )
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Pathfindr — Last 24h Renders Gallery</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; background: #0e1014; color: #f2f4f8; }}
  header {{ padding: 24px 32px 12px; border-bottom: 1px solid #222630; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 12px; }}
  header h1 {{ margin: 0; font-size: 22px; font-weight: 600; }}
  header p {{ margin: 0; color: #9aa3b2; font-size: 13px; }}
  main {{ padding: 24px 32px 64px; display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 24px; }}
  .card {{ background: #161922; border: 1px solid #262b38; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }}
  .thumb-wrap {{ position: relative; background: #0a0c10; cursor: zoom-in; aspect-ratio: 4/3; display: flex; align-items: center; justify-content: center; overflow: hidden; }}
  .thumb-wrap img {{ width: 100%; height: 100%; object-fit: contain; transition: transform .2s ease; }}
  .thumb-wrap:hover img {{ transform: scale(1.02); }}
  .zoom-hint {{ position: absolute; bottom: 10px; right: 10px; background: rgba(0,0,0,.72); color: #fff; font-size: 11px; padding: 4px 8px; border-radius: 6px; }}
  .meta {{ padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 8px; flex: 1; }}
  .top-row {{ display: flex; gap: 8px; flex-wrap: wrap; }}
  .pill {{ font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 999px; }}
  .pill.group {{ background: #222b3d; color: #8cb4ff; }}
  .pill.status {{ background: #1c3128; color: #6ee7b7; }}
  h2 {{ margin: 2px 0 0; font-size: 16px; line-height: 1.3; }}
  .notes {{ margin: 0; font-size: 13px; color: #b4bcc9; line-height: 1.45; }}
  .time {{ font-size: 12px; color: #7e8796; }}
  .actions {{ display: flex; gap: 8px; margin-top: auto; padding-top: 8px; flex-wrap: wrap; }}
  .btn {{ text-decoration: none; font-size: 12px; font-weight: 600; padding: 7px 12px; border-radius: 8px; border: 1px solid #303747; color: #e5e9f0; background: #1d2230; }}
  .btn:hover {{ background: #272e40; }}
  .btn.primary {{ background: #2563eb; border-color: #2563eb; color: #fff; }}
  .btn.primary:hover {{ background: #1d4ed8; }}
  #lightbox {{ display: none; position: fixed; inset: 0; background: rgba(5,7,10,.95); z-index: 999; flex-direction: column; }}
  #lightbox.open {{ display: flex; }}
  .lb-bar {{ display: flex; justify-content: space-between; align-items: center; padding: 12px 20px; border-bottom: 1px solid #222630; }}
  .lb-body {{ flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 16px; }}
  .lb-body img {{ max-width: 100%; max-height: 100%; cursor: zoom-in; }}
  .lb-body img.zoomed {{ max-width: none; max-height: none; cursor: zoom-out; }}
</style>
</head>
<body>
  <header>
    <h1>Pathfindr — Renders (Last 24 Hours)</h1>
    <p>7 Stage-1 DRAFT editions • Click any map for full-resolution 1:1 inspection or open directly in Google Drive</p>
  </header>
  <main>
    {''.join(cards)}
  </main>
  <div id="lightbox">
    <div class="lb-bar">
      <strong id="lb-title"></strong>
      <div style="display:flex;gap:10px;align-items:center;">
        <a id="lb-drive" class="btn" href="#" target="_blank">Open in Google Drive ↗</a>
        <button class="btn" onclick="closeLightbox()">Close (Esc)</button>
      </div>
    </div>
    <div class="lb-body">
      <img id="lb-img" src="" onclick="this.classList.toggle('zoomed')" />
    </div>
  </div>
  <script>
    function openLightbox(src, title, driveUrl) {{
      const lb = document.getElementById('lightbox');
      const img = document.getElementById('lb-img');
      img.classList.remove('zoomed');
      img.src = src;
      document.getElementById('lb-title').textContent = title + ' (click image to toggle 1:1 full-res)';
      document.getElementById('lb-drive').href = driveUrl;
      lb.classList.add('open');
    }}
    function closeLightbox() {{ document.getElementById('lightbox').classList.remove('open'); }}
    document.addEventListener('keydown', e => {{ if (e.key === 'Escape') closeLightbox(); }});
  </script>
</body>
</html>
"""


class GalleryHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])
        if path in ("/", "/index.html"):
            body = render_html().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        target = FILE_MAP.get(path)
        if target and target.exists():
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
            return
        self.send_error(404, "Not found")

    def log_message(self, fmt, *args):
        pass


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("127.0.0.1", PORT), GalleryHandler) as httpd:
        print(f"Pathfindr Render Gallery listening at http://127.0.0.1:{PORT}/", flush=True)
        httpd.serve_forever()
