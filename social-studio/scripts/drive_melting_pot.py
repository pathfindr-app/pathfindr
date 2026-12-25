#!/usr/bin/env python3
"""
Pathfindr Google Drive "Melting Pot" Queue Manager (`Pathfindr_Ready_To_Post_Queue`)
====================================================================================
Permanent going-forward Drive folder workflow:
  - `init`: Creates (or finds) `Pathfindr_Ready_To_Post_Queue` and `Pathfindr_Posted_Archive`
            under Pathfindr's shared Drive parent (`1-EDph2uM0WAGGI-7mowixU2Cznw5VmZV`),
            shares with `pathfindr.game@gmail.com` (writer) + anyone (reader),
            and writes `social-studio/DRIVE_MELTING_POT.json`.
  - `upload --ep <dir_or_id> --mp4 <path> [--cover <path>] [--sheet <path>] [--postpack <path>] --prefix <name>`:
            Uploads a QA-passed episode package into `Pathfindr_Ready_To_Post_Queue`.
  - `copy-existing --file-id <id> --name <new_name>`:
            Copies an already-uploaded Drive file directly into `Pathfindr_Ready_To_Post_Queue`.
  - `archive-posted --query <substring_or_file_id>`:
            MANDATORY POST-PUBLISH CLEANUP! Moves posted file(s) OUT of `Pathfindr_Ready_To_Post_Queue`
            and into `Pathfindr_Posted_Archive` so the Melting Pot only ever holds unposted ready masters.
  - `list`: Lists all files currently waiting in `Pathfindr_Ready_To_Post_Queue`.
"""
import argparse
import json
import mimetypes
import os
import urllib.parse
import urllib.request
from pathlib import Path

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
CONFIG_PATH = REPO / "social-studio" / "DRIVE_MELTING_POT.json"
PARENT_STUDIO_FOLDER_ID = "1-EDph2uM0WAGGI-7mowixU2Cznw5VmZV"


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
    if CONFIG_PATH.exists():
        cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        if cfg.get("queue_folder_id") and cfg.get("archive_folder_id"):
            return cfg
    q_id = find_or_create_folder("Pathfindr_Ready_To_Post_Queue", PARENT_STUDIO_FOLDER_ID, hdr)
    a_id = find_or_create_folder("Pathfindr_Posted_Archive", PARENT_STUDIO_FOLDER_ID, hdr)
    cfg = {
        "parent_studio_folder_id": PARENT_STUDIO_FOLDER_ID,
        "queue_folder_name": "Pathfindr_Ready_To_Post_Queue",
        "queue_folder_id": q_id,
        "queue_folder_url": f"https://drive.google.com/drive/folders/{q_id}",
        "archive_folder_name": "Pathfindr_Posted_Archive",
        "archive_folder_id": a_id,
        "archive_folder_url": f"https://drive.google.com/drive/folders/{a_id}",
    }
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    return cfg


def upload_resumable(fp: Path, name: str, folder_id: str, hdr: dict) -> str:
    mime = mimetypes.guess_type(str(fp))[0] or "application/octet-stream"
    if fp.suffix.lower() == ".md":
        mime = "text/markdown"
    # Replace if identical name already in folder to avoid duplicates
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


def list_queue(cfg: dict, hdr: dict) -> list[dict]:
    q = f"'{cfg['queue_folder_id']}' in parents and trashed=false"
    res = api_json(
        "https://www.googleapis.com/drive/v3/files?"
        + urllib.parse.urlencode({"q": q, "fields": "files(id,name,mimeType,size,modifiedTime)", "orderBy": "name"}),
        hdr,
    )
    return res.get("files", [])


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    sub.add_parser("list")
    up = sub.add_parser("upload")
    up.add_argument("--subfolder", default="", help="Optional episode subfolder inside Melting Pot")
    up.add_argument("--file", action="append", required=True, help="local_path[::drive_name]")
    cp = sub.add_parser("copy-existing")
    cp.add_argument("--file-id", required=True)
    cp.add_argument("--name", required=True)
    ar = sub.add_parser("archive-posted")
    ar.add_argument("--match", required=True, help="Substring or exact file/folder ID in queue to move to archive")
    args = p.parse_args()

    hdr = get_headers()
    cfg = ensure_config(hdr)

    if args.cmd == "init":
        print(json.dumps(cfg, indent=2))
    elif args.cmd == "list":
        print(json.dumps({"queue_folder_url": cfg["queue_folder_url"], "files": list_queue(cfg, hdr)}, indent=2))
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
        print(json.dumps({"queue_folder_url": cfg["queue_folder_url"], "target_folder_url": f"https://drive.google.com/drive/folders/{target_folder}", "uploaded": out}, indent=2))
    elif args.cmd == "archive-posted":
        moved = []
        for f in list_queue(cfg, hdr):
            if args.match.lower() in f["name"].lower() or args.match == f["id"]:
                api_json(
                    f"https://www.googleapis.com/drive/v3/files/{f['id']}?"
                    + urllib.parse.urlencode({"addParents": cfg["archive_folder_id"], "removeParents": cfg["queue_folder_id"], "fields": "id,name"}),
                    hdr,
                    method="PATCH",
                    body={},
                )
                moved.append({"id": f["id"], "name": f["name"]})
        print(json.dumps({"moved_to_archive": moved, "archive_folder_url": cfg["archive_folder_url"]}, indent=2))


if __name__ == "__main__":
    main()
