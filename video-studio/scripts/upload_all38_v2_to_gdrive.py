#!/usr/bin/env python3
"""
Upload ALL 38 Pathfindr Celestial Story Studio V2 Master Episodes + 5 AI-Generated T-Shirt Videos
into a brand-new phone-friendly `Pathfindr_Celestial_Studio_V2` folder inside Google Drive.
Idempotent: skips any file already present in its destination subfolder.
"""
import concurrent.futures
import json
import re
import subprocess
import time
from pathlib import Path

STUDIO = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
V2_MASTERS = STUDIO / "v2-masters"
TSHIRT_DIR = STUDIO / "library/tshirt-videos"
PARENT_ROOT_ID = "1zHH0wjXkBNgN65Jf5E7TjxfBc3_i7QiB"
V2_ROOT_NAME = "Pathfindr_Celestial_Studio_V2"

BATCH_FOLDERS = [
    "01_Batch1_Instruments_Ep01-07_V2",
    "02_Batch2_Women_and_Origins_Ep08-14_V2",
    "03_Batch3_Sacred_Geometry_Temples_Ep15-21_V2",
    "04_Batch4_Winter_Skies_Whales_Ep22-26_V2",
    "05_Batch5_World_Astrology_Ep27-31_V2",
    "06_Batch6_Mysteries_Goddesses_Tarot_Ep32-38_V2",
]
TSHIRT_FOLDER_NAME = "07_TShirt_Product_Videos_5_Options"


def run_cmd(cmd, max_retries=7):
    backoff = [6, 12, 22, 35, 50, 65, 75]
    for attempt in range(max_retries):
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if res.returncode == 0:
            return res.stdout
        out = res.stdout or ""
        if any(k in out for k in ("RATE_LIMIT_EXCEEDED", "rateLimitExceeded", "userRateLimitExceeded", "429", "500", "502", "503", "504", "timeout", "EOF")):
            wait_s = backoff[min(attempt, len(backoff) - 1)]
            print(f"  [RETRY {attempt+1}/{max_retries} in {wait_s}s] transient Drive API error", flush=True)
            time.sleep(wait_s)
            continue
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}\n{out}")
    raise RuntimeError(f"Exhausted retries for: {' '.join(cmd)}")


def list_folder_map(folder_id: str) -> dict:
    out = run_cmd(["gdrive", "readonly", "ls", folder_id, "--json"])
    items = json.loads(out) if out.strip() else []
    if isinstance(items, dict):
        items = items.get("files") or items.get("items") or []
    return {it["name"]: it["id"] for it in items if "name" in it and "id" in it}


def ensure_subfolder(parent_id: str, name: str, existing: dict) -> str:
    if name in existing:
        print(f"[FOLDER EXISTS] {name} -> {existing[name]}", flush=True)
        return existing[name]
    out = run_cmd(["gdrive", "mutate", "mkdir", name, "--parent", parent_id])
    m = re.search(r"\(ID:\s*([A-Za-z0-9_-]+)\)", out) or re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
    if not m:
        ref = list_folder_map(parent_id)
        fid = ref[name]
    else:
        fid = m.group(1)
    print(f"[FOLDER CREATED] {name} -> {fid}", flush=True)
    return fid


def upload_one(fpath: Path, parent_id: str, existing: dict):
    name = fpath.name
    if name in existing:
        fid = existing[name]
        print(f"  [SKIP EXISTS] {name} -> https://drive.google.com/file/d/{fid}/view", flush=True)
        return name, fid
    sz_mb = fpath.stat().st_size / (1024 * 1024)
    print(f"  [UPLOADING {sz_mb:.1f}MB] {name} ...", flush=True)
    out = run_cmd(["gdrive", "mutate", "upload", str(fpath), "--parent", parent_id, "--mime-type", "video/mp4"])
    m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
    if not m:
        fid = list_folder_map(parent_id).get(name, "")
    else:
        fid = m.group(1)
    print(f"  [DONE] {name} -> https://drive.google.com/file/d/{fid}/view", flush=True)
    return name, fid


def main():
    parent_map = list_folder_map(PARENT_ROOT_ID)
    v2_root_id = ensure_subfolder(PARENT_ROOT_ID, V2_ROOT_NAME, parent_map)
    v2_existing = list_folder_map(v2_root_id)

    manifest = {
        "v2_root_id": v2_root_id,
        "v2_root_url": f"https://drive.google.com/drive/folders/{v2_root_id}",
        "folders": {},
        "episodes": {},
        "tshirt_videos": {},
    }
    out_json = STUDIO / "episodes/gdrive_38_v2_links.json"

    # Upload all 6 V2 batch folders (38 episodes)
    for bname in BATCH_FOLDERS:
        bfid = ensure_subfolder(v2_root_id, bname, v2_existing)
        manifest["folders"][bname] = {"id": bfid, "url": f"https://drive.google.com/drive/folders/{bfid}"}
        bdir = V2_MASTERS / bname
        mp4s = sorted(bdir.glob("*.mp4")) if bdir.exists() else []
        existing = list_folder_map(bfid)
        print(f"\n=== UPLOADING {bname} ({len(mp4s)} V2 episodes) ===", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
            futs = [ex.submit(upload_one, mp4, bfid, existing) for mp4 in mp4s]
            for fut in concurrent.futures.as_completed(futs):
                name, fid = fut.result()
                manifest["episodes"][name] = {
                    "folder": bname,
                    "id": fid,
                    "url": f"https://drive.google.com/file/d/{fid}/view",
                }
        out_json.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Upload 5 AI-generated T-Shirt Product Videos
    tfid = ensure_subfolder(v2_root_id, TSHIRT_FOLDER_NAME, v2_existing)
    manifest["folders"][TSHIRT_FOLDER_NAME] = {"id": tfid, "url": f"https://drive.google.com/drive/folders/{tfid}"}
    t_existing = list_folder_map(tfid)
    tees = sorted(TSHIRT_DIR.glob("tee_*.mp4"))
    print(f"\n=== UPLOADING {TSHIRT_FOLDER_NAME} ({len(tees)} T-shirt videos) ===", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(upload_one, mp4, tfid, t_existing) for mp4 in tees]
        for fut in concurrent.futures.as_completed(futs):
            name, fid = fut.result()
            manifest["tshirt_videos"][name] = {
                "folder": TSHIRT_FOLDER_NAME,
                "id": fid,
                "url": f"https://drive.google.com/file/d/{fid}/view",
            }

    out_json.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nALL V2 UPLOADS COMPLETE! {len(manifest['episodes'])} episodes + {len(manifest['tshirt_videos'])} T-shirt videos -> {manifest['v2_root_url']}")


if __name__ == "__main__":
    main()
