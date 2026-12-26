#!/usr/bin/env python3
"""
Pathfindr Google Drive "Melting Pot" Queue Manager & Curator (`Pathfindr_Ready_To_Post_Queue`)
==============================================================================================
Powered by the dedicated `drive-melting-pot-curator` role/skill:
  - `init`: Ensures `Pathfindr_Ready_To_Post_Queue`, `Pathfindr_Posted_Archive`, and
            `Pathfindr_Posted_Archive/Superseded_Versions` exist and are shared cleanly.
  - `upload --file local::drive_name ...`:
            Uploads a QA-passed episode package into `Pathfindr_Ready_To_Post_Queue`
            AND automatically runs `dedupe-latest` so superseded V1/V2 versions for the
            same episode slot are immediately archived out!
  - `dedupe-latest`:
            Scans `Pathfindr_Ready_To_Post_Queue`, groups files by episode slot prefix
            (e.g. `04_`, `06_`, `12_`), detects the single highest/latest version prefix
            for each slot, and moves any superseded older versions into
            `Pathfindr_Posted_Archive/Superseded_Versions`.
  - `archive-posted --match <substring_or_file_id>`:
            Moves live-posted (or back-burnered) files OUT of `Pathfindr_Ready_To_Post_Queue`
            and into `Pathfindr_Posted_Archive`.
  - `list`: Lists all current clean ready-to-post files in `Pathfindr_Ready_To_Post_Queue`.
"""
import argparse
import json
import mimetypes
import os
import re
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
CONFIG_PATH = REPO / "social-studio" / "DRIVE_MELTING_POT.json"
PARENT_STUDIO_FOLDER_ID = "1-EDph2uM0WAGGI-7mowixU2Cznw5VmZV"

ASSET_SUFFIX_RE = re.compile(r"_(Master\.mp4|Cover_9x16\.jpg|ContactSheet_12f\.png|POST_PACK\.md)$", re.IGNORECASE)
SLOT_RE = re.compile(r"^(\d{2,3})_")
VER_RE = re.compile(r"_V(\d+)([a-z]?)(?:_|$)", re.IGNORECASE)


def get_headers() -> dict:
    tok_path = Path(os.environ["LOCALAPPDATA"]) / "hermes/google_tokens/kyle_at_stayautomatic.com.json"
    tok = json.loads(tok_path.read_text(encoding="utf-8"))
    data = urllib.parse.urlencode({
        "client_id": tok["client_id"],
        "client_secret": tok["client_secret"],
        "refresh_token": tok["refresh_token"],
        "grant_type": "refresh_token",
    }).encode()
    resp = json.loads(
        urllib.request.urlopen(
            urllib.request.Request(tok.get("token_uri", "https://oauth2.googleapis.com/token"), data=data)
        ).read().decode()
    )
    return {"Authorization": f"Bearer {resp['access_token']}"}


def api_json(url: str, hdr: dict, method: str = "GET", body: dict = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    headers = {**hdr}
    if data is not None:
        headers["Content-Type"] = "application/json; charset=UTF-8"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    return json.loads(urllib.request.urlopen(req).read().decode())


def share_item(fid: str, hdr: dict):
    for perm in (
        {"type": "user", "role": "writer", "emailAddress": "pathfindr.game@gmail.com"},
        {"type": "anyone", "role": "reader"},
    ):
        try:
            api_json(
                f"https://www.googleapis.com/drive/v3/files/{fid}/permissions?sendNotificationEmail=false",
                hdr,
                method="POST",
                body=perm,
            )
        except Exception:
            pass


def find_or_create_folder(name: str, parent_id: str, hdr: dict) -> str:
    q = f"name='{name}' and mimeType='application/vnd.google-apps.folder' and '{parent_id}' in parents and trashed=false"
    res = api_json(
        "https://www.googleapis.com/drive/v3/files?" + urllib.parse.urlencode({"q": q, "fields": "files(id,name)"}),
        hdr,
    )
    if res.get("files"):
        fid = res["files"][0]["id"]
    else:
        created = api_json(
            "https://www.googleapis.com/drive/v3/files?fields=id,name",
            hdr,
            method="POST",
            body={"name": name, "mimeType": "application/vnd.google-apps.folder", "parents": [parent_id]},
        )
        fid = created["id"]
    share_item(fid, hdr)
    return fid


def ensure_config(hdr: dict) -> dict:
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8")) if CONFIG_PATH.exists() else {}
    q_id = cfg.get("queue_folder_id") or find_or_create_folder("Pathfindr_Ready_To_Post_Queue", PARENT_STUDIO_FOLDER_ID, hdr)
    a_id = cfg.get("archive_folder_id") or find_or_create_folder("Pathfindr_Posted_Archive", PARENT_STUDIO_FOLDER_ID, hdr)
    s_id = cfg.get("superseded_folder_id") or find_or_create_folder("Superseded_Versions", a_id, hdr)
    cfg = {
        "parent_studio_folder_id": PARENT_STUDIO_FOLDER_ID,
        "queue_folder_name": "Pathfindr_Ready_To_Post_Queue",
        "queue_folder_id": q_id,
        "queue_folder_url": f"https://drive.google.com/drive/folders/{q_id}",
        "archive_folder_name": "Pathfindr_Posted_Archive",
        "archive_folder_id": a_id,
        "archive_folder_url": f"https://drive.google.com/drive/folders/{a_id}",
        "superseded_folder_id": s_id,
        "superseded_folder_url": f"https://drive.google.com/drive/folders/{s_id}",
    }
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    return cfg


def list_queue(cfg: dict, hdr: dict) -> list[dict]:
    q = f"'{cfg['queue_folder_id']}' in parents and trashed=false"
    all_files: list[dict] = []
    page_token = None
    while True:
        params = {
            "q": q,
            "pageSize": 1000,
            "fields": "nextPageToken,files(id,name,mimeType,size,modifiedTime)",
            "orderBy": "name",
        }
        if page_token:
            params["pageToken"] = page_token
        res = api_json(
            "https://www.googleapis.com/drive/v3/files?" + urllib.parse.urlencode(params),
            hdr,
        )
        all_files.extend(res.get("files", []))
        page_token = res.get("nextPageToken")
        if not page_token:
            break
    return all_files


def move_file(fid: str, from_parent: str, to_parent: str, hdr: dict):
    api_json(
        f"https://www.googleapis.com/drive/v3/files/{fid}?"
        + urllib.parse.urlencode({"addParents": to_parent, "removeParents": from_parent, "fields": "id,name"}),
        hdr,
        method="PATCH",
        body={},
    )


def version_rank(prefix: str, max_mtime: str) -> tuple:
    m = VER_RE.search(prefix)
    v_num = int(m.group(1)) if m else 1
    v_sub = m.group(2).lower() if m else ""
    return (v_num, v_sub, max_mtime)


def dedupe_latest(cfg: dict, hdr: dict) -> dict:
    """Ensure every numeric episode slot (`01_`, `04_`, `12_`...) keeps ONLY its single latest version prefix."""
    files = list_queue(cfg, hdr)
    by_slot = defaultdict(lambda: defaultdict(list))
    for f in files:
        m = SLOT_RE.match(f["name"])
        if not m:
            continue
        slot = m.group(1)
        prefix = ASSET_SUFFIX_RE.sub("", f["name"])
        by_slot[slot][prefix].append(f)

    archived = []
    kept_slots = {}
    for slot, pref_map in sorted(by_slot.items()):
        # Also dedupe identical names inside same prefix (keep newest modifiedTime)
        scored = []
        for pref, flist in pref_map.items():
            max_mt = max(x.get("modifiedTime", "") for x in flist)
            has_mp4 = any(x["name"].lower().endswith(".mp4") for x in flist)
            scored.append(((1 if has_mp4 else 0,) + version_rank(pref, max_mt), pref, flist))
        scored.sort(key=lambda x: x[0], reverse=True)
        winner_pref = scored[0][1]
        kept_slots[slot] = winner_pref
        # Archive all losing prefixes for this slot!
        for _, pref, flist in scored[1:]:
            for f in flist:
                move_file(f["id"], cfg["queue_folder_id"], cfg["superseded_folder_id"], hdr)
                archived.append({"slot": slot, "name": f["name"], "id": f["id"], "replaced_by": winner_pref})
        # Dedupe exact duplicate filenames within winner prefix (keep newest)
        by_name = defaultdict(list)
        for f in scored[0][2]:
            by_name[f["name"]].append(f)
        for nm, dups in by_name.items():
            if len(dups) > 1:
                dups.sort(key=lambda x: x.get("modifiedTime", ""), reverse=True)
                for old_f in dups[1:]:
                    move_file(old_f["id"], cfg["queue_folder_id"], cfg["superseded_folder_id"], hdr)
                    archived.append({"slot": slot, "name": old_f["name"], "id": old_f["id"], "replaced_by": "newer_duplicate"})

    return {
        "queue_folder_url": cfg["queue_folder_url"],
        "superseded_folder_url": cfg["superseded_folder_url"],
        "active_slots": kept_slots,
        "archived_superseded_count": len(archived),
        "archived_superseded": archived,
    }


def upload_resumable(fp: Path, name: str, folder_id: str, hdr: dict) -> str:
    mime = mimetypes.guess_type(str(fp))[0] or "application/octet-stream"
    if fp.suffix.lower() == ".md":
        mime = "text/markdown"
    q = f"name='{name}' and '{folder_id}' in parents and trashed=false"
    existing = api_json(
        "https://www.googleapis.com/drive/v3/files?" + urllib.parse.urlencode({"q": q, "fields": "files(id)"}),
        hdr,
    ).get("files", [])
    raw = fp.read_bytes()
    if existing:
        fid = existing[0]["id"]
        init_req = urllib.request.Request(
            f"https://www.googleapis.com/upload/drive/v3/files/{fid}?uploadType=resumable&fields=id",
            data=b"{}",
            headers={**hdr, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": str(len(raw))},
            method="PATCH",
        )
    else:
        meta = json.dumps({"name": name, "parents": [folder_id]}).encode()
        init_req = urllib.request.Request(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
            data=meta,
            headers={**hdr, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": str(len(raw))},
            method="POST",
        )
    upload_url = urllib.request.urlopen(init_req).headers["Location"]
    res = json.loads(
        urllib.request.urlopen(
            urllib.request.Request(upload_url, data=raw, headers={"Content-Type": mime, "Content-Length": str(len(raw))}, method="PUT")
        ).read().decode()
    )
    share_item(res["id"], hdr)
    return res["id"]


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    sub.add_parser("list")
    sub.add_parser("dedupe-latest")
    up = sub.add_parser("upload")
    up.add_argument("--subfolder", default="")
    up.add_argument("--file", action="append", required=True, help="local_path[::drive_name]")
    cp = sub.add_parser("copy-existing")
    cp.add_argument("--file-id", required=True)
    cp.add_argument("--name", required=True)
    ar = sub.add_parser("archive-posted")
    ar.add_argument("--match", required=True)
    args = p.parse_args()

    hdr = get_headers()
    cfg = ensure_config(hdr)

    if args.cmd == "init":
        print(json.dumps(cfg, indent=2))
    elif args.cmd == "list":
        print(json.dumps({"queue_folder_url": cfg["queue_folder_url"], "files": list_queue(cfg, hdr)}, indent=2))
    elif args.cmd == "dedupe-latest":
        print(json.dumps(dedupe_latest(cfg, hdr), indent=2))
    elif args.cmd == "copy-existing":
        existing = [f for f in list_queue(cfg, hdr) if f["name"] == args.name]
        if existing:
            fid = existing[0]["id"]
        else:
            res = api_json(
                f"https://www.googleapis.com/drive/v3/files/{args.file_id}/copy?fields=id,name",
                hdr,
                method="POST",
                body={"name": args.name, "parents": [cfg["queue_folder_id"]]},
            )
            fid = res["id"]
            share_item(fid, hdr)
        dedupe_latest(cfg, hdr)
        print(json.dumps({"id": fid, "name": args.name, "url": f"https://drive.google.com/file/d/{fid}/view"}, indent=2))
    elif args.cmd == "upload":
        target_folder = cfg["queue_folder_id"]
        if args.subfolder:
            target_folder = find_or_create_folder(args.subfolder, cfg["queue_folder_id"], hdr)
        out = []
        for spec in args.file:
            if "::" in spec:
                lp, dn = spec.split("::", 1)
            else:
                lp, dn = spec, Path(spec).name
            fp = Path(lp)
            fid = upload_resumable(fp, dn, target_folder, hdr)
            out.append({"name": dn, "id": fid, "url": f"https://drive.google.com/file/d/{fid}/view"})
        curator = dedupe_latest(cfg, hdr) if not args.subfolder else {}
        print(json.dumps({
            "queue_folder_url": cfg["queue_folder_url"],
            "target_folder_url": f"https://drive.google.com/drive/folders/{target_folder}",
            "uploaded": out,
            "curator_cleanup": curator,
        }, indent=2))
    elif args.cmd == "archive-posted":
        moved = []
        for f in list_queue(cfg, hdr):
            if args.match.lower() in f["name"].lower() or args.match == f["id"]:
                move_file(f["id"], cfg["queue_folder_id"], cfg["archive_folder_id"], hdr)
                moved.append({"id": f["id"], "name": f["name"]})
        print(json.dumps({"moved_to_archive": moved, "archive_folder_url": cfg["archive_folder_url"]}, indent=2))


if __name__ == "__main__":
    main()
