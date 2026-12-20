#!/usr/bin/env python3
"""
Upload all 38 Pathfindr Celestial Story Studio episodes + 22k Gold-Foil Tarot macro glides
+ 6-Colorway Magic Square gallery into organized phone-friendly folders in Google Drive.
Idempotent: skips any file already present in its destination subfolder.
"""

import concurrent.futures
import json
import re
import subprocess
import sys
import time
from pathlib import Path

STUDIO = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
sys.path.insert(0, str(STUDIO / "tools"))
import serve_studio_preview as S

ROOT_FOLDER_ID = "1zHH0wjXkBNgN65Jf5E7TjxfBc3_i7QiB"

BATCH_FOLDERS = [
    ("00_NEW_Batch6_Mysteries_Goddesses_Tarot_Ep32-38", S.WEEK6_EPISODES),
    ("01_Upgraded_Batch5_World_Astrology_Ep27-31", S.WEEK5_EPISODES),
    ("02_Batch1_Instruments_Ep01-07", S.EPISODES),
    ("03_Batch2_Women_and_Origins_Ep08-14", S.WEEK2_EPISODES),
    ("04_Batch3_Sacred_Geometry_Temples_Ep15-21", S.WEEK3_EPISODES),
    ("05_Batch4_Winter_Skies_Whales_Ep22-26", S.WEEK4_EPISODES),
]

BONUS_FOLDER_NAME = "06_Bonus_22k_Gold_Foil_Tarot_and_Magic_Squares"
BONUS_FILES = [
    (STUDIO / "library/tarot-foil/cycles_tarot_front_macro_glide.mp4", "video/mp4"),
    (STUDIO / "library/tarot-foil/cycles_tarot_back_magic_square_glide.mp4", "video/mp4"),
    (STUDIO / "library/tarot-foil/cycles_tarot_dual_reveal.mp4", "video/mp4"),
    (STUDIO / "library/tarot-foil/cycles_magic_square_rose_cardstock.mp4", "video/mp4"),
    (STUDIO / "library/magic-squares/ms_01_virgo_archival_rose_tarot_back.png", "image/png"),
    (STUDIO / "library/magic-squares/ms_02_leo_obsidian_gold_tarot_back.png", "image/png"),
    (STUDIO / "library/magic-squares/ms_03_taurus_sage_emerald_tarot_back.png", "image/png"),
    (STUDIO / "library/magic-squares/ms_04_pisces_archival_sky_tarot_back.png", "image/png"),
    (STUDIO / "library/magic-squares/ms_05_scorpio_dune_tarot_tarot_back.png", "image/png"),
    (STUDIO / "library/magic-squares/ms_06_aquarius_archival_sun_tarot_back.png", "image/png"),
]


def run_cmd(cmd, max_retries=7):
    backoff = [6, 12, 22, 35, 50, 65, 75]
    for attempt in range(max_retries):
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if res.returncode == 0:
            return res.stdout
        out = res.stdout or ""
        if any(k in out for k in ("RATE_LIMIT_EXCEEDED", "rateLimitExceeded", "userRateLimitExceeded", "429", "500", "502", "503", "504", "timeout", "EOF")):
            wait_s = backoff[min(attempt, len(backoff) - 1)]
            print(f"  [RETRY {attempt+1}/{max_retries} in {wait_s}s] transient Drive API limit on {' '.join(cmd[:4])}", flush=True)
            time.sleep(wait_s)
            continue
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}\n{out}")
    raise RuntimeError(f"Exhausted retries for: {' '.join(cmd)}")


def list_folder_map(folder_id: str) -> dict:
    """Return {name: id} for items inside folder_id."""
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
    m = re.search(r"\(ID:\s*([A-Za-z0-9_-]+)\)", out)
    if not m:
        raise RuntimeError(f"Could not parse folder ID from: {out}")
    fid = m.group(1)
    print(f"[FOLDER CREATED] {name} -> {fid}", flush=True)
    return fid


def upload_one(fpath: Path, parent_id: str, mime: str, existing_in_folder: dict):
    name = fpath.name
    if name in existing_in_folder:
        fid = existing_in_folder[name]
        print(f"  [SKIP EXISTS] {name} -> https://drive.google.com/file/d/{fid}/view", flush=True)
        return name, fid
    sz_mb = fpath.stat().st_size / (1024 * 1024)
    print(f"  [UPLOADING {sz_mb:.1f}MB] {name} ...", flush=True)
    out = run_cmd(["gdrive", "mutate", "upload", str(fpath), "--parent", parent_id, "--mime-type", mime])
    m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", out)
    if not m:
        # fallback: parse JSON or re-list
        refreshed = list_folder_map(parent_id)
        fid = refreshed.get(name, "")
    else:
        fid = m.group(1)
    print(f"  [DONE] {name} -> https://drive.google.com/file/d/{fid}/view", flush=True)
    return name, fid


def main():
    root_existing = list_folder_map(ROOT_FOLDER_ID)
    manifest = {
        "root_folder_id": ROOT_FOLDER_ID,
        "root_folder_url": f"https://drive.google.com/drive/folders/{ROOT_FOLDER_ID}",
        "folders": {},
        "files": {},
    }

    # Create all subfolders first
    folder_ids = {}
    for fname, _ in BATCH_FOLDERS:
        fid = ensure_subfolder(ROOT_FOLDER_ID, fname, root_existing)
        folder_ids[fname] = fid
        manifest["folders"][fname] = {
            "id": fid,
            "url": f"https://drive.google.com/drive/folders/{fid}",
        }
    bonus_fid = ensure_subfolder(ROOT_FOLDER_ID, BONUS_FOLDER_NAME, root_existing)
    folder_ids[BONUS_FOLDER_NAME] = bonus_fid
    manifest["folders"][BONUS_FOLDER_NAME] = {
        "id": bonus_fid,
        "url": f"https://drive.google.com/drive/folders/{bonus_fid}",
    }

    # Upload batch-by-batch in priority order (Batch 6 first -> Batch 5 -> Batch 1..4 -> Bonus)
    # 3 concurrent uploads keeps network fast with near-zero CPU load
    out_json = STUDIO / "episodes/gdrive_38_links.json"
    for fname, ep_list in BATCH_FOLDERS:
        fid = folder_ids[fname]
        existing = list_folder_map(fid)
        print(f"\n=== UPLOADING {fname} ({len(ep_list)} episodes) ===", flush=True)
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
            futs = {}
            for ep in ep_list:
                mp4 = STUDIO / ep["mp4"]
                futs[ex.submit(upload_one, mp4, fid, "video/mp4", existing)] = ep
            for fut in concurrent.futures.as_completed(futs):
                ep = futs[fut]
                name, file_id = fut.result()
                manifest["files"][name] = {
                    "day": ep["day"],
                    "title": ep["title"],
                    "folder": fname,
                    "id": file_id,
                    "url": f"https://drive.google.com/file/d/{file_id}/view",
                }
        out_json.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Upload Bonus Tarot macro glides & Magic Square cards
    print(f"\n=== UPLOADING {BONUS_FOLDER_NAME} ({len(BONUS_FILES)} files) ===", flush=True)
    b_existing = list_folder_map(bonus_fid)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        futs = [ex.submit(upload_one, p, bonus_fid, m, b_existing) for p, m in BONUS_FILES if p.exists()]
        for fut in concurrent.futures.as_completed(futs):
            name, file_id = fut.result()
            manifest["files"][name] = {
                "folder": BONUS_FOLDER_NAME,
                "id": file_id,
                "url": f"https://drive.google.com/file/d/{file_id}/view",
            }

    out_json.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\nALL UPLOADS COMPLETE! Total files: {len(manifest['files'])} -> {out_json}", flush=True)


if __name__ == "__main__":
    main()
