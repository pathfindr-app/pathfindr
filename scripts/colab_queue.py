#!/usr/bin/env python3
"""
Pathfindr Unified Colab GPU Render Queue & Exclusive Lease Manager.

Enforces MAX_CONCURRENT_COLAB_GPUS = 1 across ALL Antigravity conversations
(Hawaii, Ski Lodges, National Parks, DRAFT & MASTER renders) so concurrent
agents never collide on Google Colab GPU session limits or leave orphaned
runtimes connected.

State file : tmp/colab-render-queue.json  (gitignored runtime state)
Lock file  : tmp/colab-gpu-lease.lock     (atomic fcntl mutex)

Usage:
  python3 scripts/colab_queue.py status
  python3 scripts/colab_queue.py enqueue --edition <id> --title <title> [--kind DRAFT|MASTER] [--priority 10] [--cid <id>] [--notebook-url <url>] [--notes <text>]
  python3 scripts/colab_queue.py acquire --edition <id> --cid <id> [--notebook-url <url>] [--gpu G4] [--ttl-min 120] [--force]
  python3 scripts/colab_queue.py heartbeat --edition <id> [--cid <id>] [--note <text>]
  python3 scripts/colab_queue.py release --edition <id> --outcome <draft_qa_passed|master_done|paused_oauth|failed|cancelled> --runtime-disconnected <true|false> [--note <text>]
  python3 scripts/colab_queue.py next
  python3 scripts/colab_queue.py set-priority --edition <id> --priority <int>
  python3 scripts/colab_queue.py set-status --edition <id> --status <queued|running|paused_oauth|awaiting_owner_approval|done|failed|cancelled> [--note <text>]
  python3 scripts/colab_queue.py sync-antigravity
"""

from __future__ import annotations

import argparse
import contextlib
import datetime as dt
import fcntl
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
STATE_PATH = REPO_ROOT / "tmp" / "colab-render-queue.json"
LOCK_PATH = REPO_ROOT / "tmp" / "colab-gpu-lease.lock"

VALID_STATUSES = {
    "queued",
    "running",
    "paused_oauth",
    "awaiting_owner_approval",
    "done",
    "failed",
    "cancelled",
}


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_iso(ts: str | None) -> dt.datetime | None:
    if not ts:
        return None
    try:
        return dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


def default_state() -> dict[str, Any]:
    return {
        "schema_version": 1,
        "max_concurrent_gpus": 1,
        "coordinator_conversation_id": None,
        "project_id": "49138b42-b069-45d0-b373-32a8f8043cc7",
        "updated_at": iso_now(),
        "active_lease": None,
        "jobs": [],
        "history": [],
    }


@contextlib.contextmanager
def locked_state():
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(LOCK_PATH, "a+", encoding="utf-8") as lock_fh:
        fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
        try:
            if STATE_PATH.exists():
                with open(STATE_PATH, "r", encoding="utf-8") as fh:
                    state = json.load(fh)
            else:
                state = default_state()
            yield state
            state["updated_at"] = iso_now()
            tmp_path = STATE_PATH.with_suffix(".json.tmp")
            with open(tmp_path, "w", encoding="utf-8") as fh:
                json.dump(state, fh, indent=2, ensure_ascii=False)
                fh.write("\n")
            os.replace(tmp_path, STATE_PATH)
        finally:
            fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)


def read_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return default_state()
    with open(STATE_PATH, "r", encoding="utf-8") as fh:
        return json.load(fh)


def query_conversation_state(cid: str | None) -> dict[str, Any] | None:
    if not cid:
        return None
    addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS")
    csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN")
    if not addr or not csrf:
        return None
    url = f"http://{addr}/product.v1.ConversationService/GetConversation"
    payload = json.dumps({"conversationId": cid}).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": csrf,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("conversation", data)
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        return None


def find_job(state: dict[str, Any], edition_id: str, kind: str | None = None) -> dict[str, Any] | None:
    for job in state["jobs"]:
        if job["edition_id"] == edition_id and (kind is None or job.get("kind", "DRAFT") == kind):
            return job
    return None


def sorted_queued_jobs(state: dict[str, Any]) -> list[dict[str, Any]]:
    queued = [j for j in state["jobs"] if j.get("status") == "queued"]
    return sorted(queued, key=lambda j: (int(j.get("priority", 50)), j.get("enqueued_at") or ""))


def lease_expired(lease: dict[str, Any] | None) -> bool:
    if not lease:
        return True
    exp = parse_iso(lease.get("expires_at"))
    if exp is None:
        return False
    return utc_now() > exp


def cmd_status(args: argparse.Namespace) -> int:
    state = read_state()
    lease = state.get("active_lease")
    if args.json:
        print(json.dumps(state, indent=2, ensure_ascii=False))
        return 0

    print("=" * 88)
    print(f"PATHFINDR UNIFIED COLAB RENDER QUEUE  (MAX_CONCURRENT_GPUS={state.get('max_concurrent_gpus', 1)})")
    print(f"Coordinator CID : {state.get('coordinator_conversation_id') or 'unset'}")
    print(f"Updated At      : {state.get('updated_at')}")
    print("=" * 88)

    if lease:
        exp_flag = " [EXPIRED]" if lease_expired(lease) else " [ACTIVE]"
        live_info = ""
        if args.live:
            conv = query_conversation_state(lease.get("conversation_id"))
            if conv:
                live_info = f" | live={conv.get('state', {}).get('runState', '?')}"
        print(f"ACTIVE GPU LEASE{exp_flag}:")
        print(
            f"  Edition   : {lease['edition_id']} ({lease.get('kind', 'DRAFT')}) | GPU={lease.get('gpu', 'G4')}{live_info}"
        )
        print(f"  CID       : {lease.get('conversation_id')}")
        print(f"  Notebook  : {lease.get('notebook_url') or 'n/a'}")
        print(
            f"  Acquired  : {lease.get('acquired_at')} | Heartbeat: {lease.get('heartbeat_at')} | Expires: {lease.get('expires_at')}"
        )
        if lease.get("note"):
            print(f"  Note      : {lease['note']}")
    else:
        print("ACTIVE GPU LEASE: NONE (Colab GPU slot is FREE)")

    print("-" * 88)
    groups = [
        ("RUNNING", ["running"]),
        ("QUEUED (Execution Order)", ["queued"]),
        ("PAUSED / NEEDS ACTION", ["paused_oauth"]),
        ("AWAITING OWNER APPROVAL (Stage 1 DRAFT Passed)", ["awaiting_owner_approval"]),
        ("DONE / FAILED / CANCELLED", ["done", "failed", "cancelled"]),
    ]
    for label, statuses in groups:
        items = [j for j in state["jobs"] if j.get("status") in statuses]
        if label.startswith("QUEUED"):
            items = sorted(items, key=lambda j: (int(j.get("priority", 50)), j.get("enqueued_at") or ""))
        if not items:
            continue
        print(f"\n{label} ({len(items)}):")
        for idx, j in enumerate(items, 1):
            live_str = ""
            if args.live and j.get("conversation_id"):
                conv = query_conversation_state(j["conversation_id"])
                if conv:
                    live_str = f" [{conv.get('state', {}).get('runState', '?')}]"
            cid_short = (j.get("conversation_id") or "new-conv")[:8]
            print(
                f"  {idx:2d}. [P{int(j.get('priority', 50)):02d}] {j['edition_id']:36s} | {j.get('kind','DRAFT'):6s} | "
                f"{j.get('status'):23s} | cid={cid_short}{live_str} | {j.get('title','')}"
            )
            if j.get("notes"):
                print(f"       -> {j['notes']}")
    print("=" * 88)
    return 0


def cmd_enqueue(args: argparse.Namespace) -> int:
    with locked_state() as state:
        if args.coordinator_cid:
            state["coordinator_conversation_id"] = args.coordinator_cid
        job = find_job(state, args.edition, args.kind)
        now = iso_now()
        if job is None:
            job = {
                "edition_id": args.edition,
                "kind": args.kind,
                "title": args.title or args.edition,
                "group": args.group or "general",
                "priority": args.priority,
                "status": args.status or "queued",
                "conversation_id": args.cid,
                "notebook_url": args.notebook_url,
                "gpu_preference": args.gpu,
                "prompt": args.prompt,
                "notes": args.notes or "",
                "enqueued_at": now,
                "updated_at": now,
            }
            state["jobs"].append(job)
            action = "ENQUEUED"
        else:
            if args.title:
                job["title"] = args.title
            if args.group:
                job["group"] = args.group
            if args.priority is not None:
                job["priority"] = args.priority
            if args.status:
                job["status"] = args.status
            if args.cid:
                job["conversation_id"] = args.cid
            if args.notebook_url:
                job["notebook_url"] = args.notebook_url
            if args.gpu:
                job["gpu_preference"] = args.gpu
            if args.prompt:
                job["prompt"] = args.prompt
            if args.notes is not None:
                job["notes"] = args.notes
            job["updated_at"] = now
            action = "UPDATED"
    print(f"{action}: {args.edition} ({args.kind}) priority={job['priority']} status={job['status']}")
    return 0


def cmd_acquire(args: argparse.Namespace) -> int:
    with locked_state() as state:
        lease = state.get("active_lease")
        if lease and not args.force:
            same_owner = lease.get("edition_id") == args.edition and (
                not args.cid or lease.get("conversation_id") == args.cid
            )
            if not same_owner:
                expired = lease_expired(lease)
                live_running = False
                conv = query_conversation_state(lease.get("conversation_id"))
                if conv and conv.get("state", {}).get("runState") == "RUN_STATE_RUNNING":
                    live_running = True
                if not expired or live_running:
                    print(
                        f"DENIED: Colab GPU slot is currently held by '{lease['edition_id']}' "
                        f"(cid={lease.get('conversation_id')}, gpu={lease.get('gpu')}, "
                        f"acquired={lease.get('acquired_at')}, expires={lease.get('expires_at')}, "
                        f"live_running={live_running}).\n"
                        f"Do NOT connect a Colab runtime or run cells! Enqueue your job and wait for the Render Queue Coordinator.",
                        file=sys.stderr,
                    )
                    return 2
                else:
                    state["history"].append(
                        {
                            "event": "lease_expired_auto_reclaimed",
                            "at": iso_now(),
                            "previous_lease": lease,
                            "reclaimed_by": args.edition,
                        }
                    )

        now = utc_now()
        exp = now + dt.timedelta(minutes=args.ttl_min)
        new_lease = {
            "edition_id": args.edition,
            "kind": args.kind,
            "conversation_id": args.cid,
            "notebook_url": args.notebook_url,
            "gpu": args.gpu,
            "acquired_at": now.isoformat(timespec="seconds").replace("+00:00", "Z"),
            "heartbeat_at": now.isoformat(timespec="seconds").replace("+00:00", "Z"),
            "expires_at": exp.isoformat(timespec="seconds").replace("+00:00", "Z"),
            "note": args.note or "",
        }
        state["active_lease"] = new_lease

        job = find_job(state, args.edition, args.kind)
        if job is None:
            job = {
                "edition_id": args.edition,
                "kind": args.kind,
                "title": args.edition,
                "group": "ad-hoc",
                "priority": 50,
                "status": "running",
                "conversation_id": args.cid,
                "notebook_url": args.notebook_url,
                "gpu_preference": args.gpu,
                "prompt": None,
                "notes": args.note or "",
                "enqueued_at": new_lease["acquired_at"],
                "updated_at": new_lease["acquired_at"],
            }
            state["jobs"].append(job)
        else:
            job["status"] = "running"
            if args.cid:
                job["conversation_id"] = args.cid
            if args.notebook_url:
                job["notebook_url"] = args.notebook_url
            if args.note:
                job["notes"] = args.note
            job["updated_at"] = new_lease["acquired_at"]

        state["history"].append(
            {
                "event": "lease_acquired",
                "at": new_lease["acquired_at"],
                "edition_id": args.edition,
                "kind": args.kind,
                "cid": args.cid,
                "gpu": args.gpu,
            }
        )
    print(f"GRANTED: Colab GPU lease acquired for '{args.edition}' ({args.kind}) on {args.gpu} until {new_lease['expires_at']}")
    return 0


def cmd_heartbeat(args: argparse.Namespace) -> int:
    with locked_state() as state:
        lease = state.get("active_lease")
        if not lease or lease.get("edition_id") != args.edition:
            print(f"ERROR: '{args.edition}' does not hold the active GPU lease.", file=sys.stderr)
            return 1
        now = utc_now()
        exp = now + dt.timedelta(minutes=args.ttl_min)
        lease["heartbeat_at"] = now.isoformat(timespec="seconds").replace("+00:00", "Z")
        lease["expires_at"] = exp.isoformat(timespec="seconds").replace("+00:00", "Z")
        if args.note:
            lease["note"] = args.note
    print(f"HEARTBEAT OK: '{args.edition}' extended to {lease['expires_at']}")
    return 0


def cmd_release(args: argparse.Namespace) -> int:
    disconnected = args.runtime_disconnected.lower() in ("true", "1", "yes")
    if not disconnected and not args.force:
        print(
            "REFUSED: You MUST execute 'Runtime -> Disconnect and delete runtime' in Colab BEFORE releasing the GPU lease "
            "(pass --runtime-disconnected true after verifying the runtime is disconnected, or --force only if no runtime ever attached).",
            file=sys.stderr,
        )
        return 3

    outcome_to_status = {
        "draft_qa_passed": "awaiting_owner_approval",
        "master_done": "done",
        "paused_oauth": "paused_oauth",
        "requeue": "queued",
        "failed": "failed",
        "cancelled": "cancelled",
    }
    new_status = outcome_to_status[args.outcome]

    with locked_state() as state:
        lease = state.get("active_lease")
        if lease and lease.get("edition_id") != args.edition and not args.force:
            print(
                f"ERROR: Active lease is held by '{lease.get('edition_id')}', not '{args.edition}'. Use --force to override.",
                file=sys.stderr,
            )
            return 1

        now = iso_now()
        if lease and (lease.get("edition_id") == args.edition or args.force):
            state["active_lease"] = None

        job = find_job(state, args.edition, args.kind)
        if job:
            job["status"] = new_status
            if args.note:
                job["notes"] = args.note
            job["updated_at"] = now
            if new_status in ("awaiting_owner_approval", "done"):
                job["completed_at"] = now

        state["history"].append(
            {
                "event": "lease_released",
                "at": now,
                "edition_id": args.edition,
                "outcome": args.outcome,
                "new_status": new_status,
                "runtime_disconnected": disconnected,
                "note": args.note or "",
            }
        )
        nxt = sorted_queued_jobs(state)
        next_job = nxt[0] if nxt else None

    print(f"RELEASED: '{args.edition}' -> status={new_status} (runtime_disconnected={disconnected})")
    if next_job:
        print(
            f"NEXT UP : [P{int(next_job.get('priority', 50)):02d}] {next_job['edition_id']} "
            f"({next_job.get('kind', 'DRAFT')}) | cid={next_job.get('conversation_id') or 'new-conv'} | {next_job.get('title')}"
        )
    else:
        print("NEXT UP : Queue is empty!")
    return 0


def cmd_next(args: argparse.Namespace) -> int:
    state = read_state()
    lease = state.get("active_lease")
    nxt = sorted_queued_jobs(state)
    result = {
        "slot_free": lease is None or lease_expired(lease),
        "active_lease": lease,
        "next_job": nxt[0] if nxt else None,
        "remaining_queued": len(nxt),
    }
    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
        return 0
    if not result["slot_free"]:
        print(f"BUSY: GPU held by {lease['edition_id']} (cid={lease.get('conversation_id')})")
    else:
        print("FREE: Colab GPU slot is available.")
    if result["next_job"]:
        j = result["next_job"]
        print(
            f"NEXT: [P{int(j.get('priority', 50)):02d}] {j['edition_id']} ({j.get('kind','DRAFT')}) | "
            f"cid={j.get('conversation_id') or 'new-conv'} | {j.get('title')}"
        )
    else:
        print("NEXT: None (queue empty)")
    return 0


def cmd_set_priority(args: argparse.Namespace) -> int:
    with locked_state() as state:
        job = find_job(state, args.edition, args.kind)
        if not job:
            print(f"ERROR: Edition '{args.edition}' not found in queue.", file=sys.stderr)
            return 1
        job["priority"] = args.priority
        job["updated_at"] = iso_now()
    print(f"PRIORITY UPDATED: {args.edition} -> P{args.priority:02d}")
    return 0


def cmd_set_status(args: argparse.Namespace) -> int:
    if args.status not in VALID_STATUSES:
        print(f"ERROR: Invalid status '{args.status}'. Choose from {sorted(VALID_STATUSES)}", file=sys.stderr)
        return 1
    with locked_state() as state:
        job = find_job(state, args.edition, args.kind)
        if not job:
            print(f"ERROR: Edition '{args.edition}' not found in queue.", file=sys.stderr)
            return 1
        job["status"] = args.status
        if args.note is not None:
            job["notes"] = args.note
        job["updated_at"] = iso_now()
    print(f"STATUS UPDATED: {args.edition} -> {args.status}")
    return 0


def cmd_sync_antigravity(args: argparse.Namespace) -> int:
    state = read_state()
    lease = state.get("active_lease")
    report: dict[str, Any] = {"active_lease": None, "jobs": []}
    if lease:
        conv = query_conversation_state(lease.get("conversation_id"))
        report["active_lease"] = {
            "edition_id": lease["edition_id"],
            "cid": lease.get("conversation_id"),
            "runState": conv.get("state", {}).get("runState") if conv else "UNKNOWN",
            "updateTime": conv.get("state", {}).get("updateTime") if conv else None,
            "expired": lease_expired(lease),
        }
    for j in state["jobs"]:
        if j.get("status") in ("running", "queued", "paused_oauth"):
            conv = query_conversation_state(j.get("conversation_id"))
            report["jobs"].append(
                {
                    "edition_id": j["edition_id"],
                    "status": j["status"],
                    "priority": j.get("priority", 50),
                    "cid": j.get("conversation_id"),
                    "runState": conv.get("state", {}).get("runState") if conv else None,
                    "updateTime": conv.get("state", {}).get("updateTime") if conv else None,
                }
            )
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Pathfindr Unified Colab GPU Render Queue & Lease Manager")
    sub = p.add_subparsers(dest="cmd", required=True)

    sp = sub.add_parser("status", help="Show active lease and unified render queue")
    sp.add_argument("--json", action="store_true")
    sp.add_argument("--live", action="store_true", help="Also query Antigravity ConversationService runState")
    sp.set_defaults(func=cmd_status)

    sp = sub.add_parser("enqueue", help="Add or update a render job in the unified queue")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--kind", default="DRAFT", choices=["DRAFT", "MASTER"])
    sp.add_argument("--title", default=None)
    sp.add_argument("--group", default=None)
    sp.add_argument("--priority", type=int, default=50)
    sp.add_argument("--status", default=None, choices=sorted(VALID_STATUSES))
    sp.add_argument("--cid", default=None)
    sp.add_argument("--notebook-url", default=None)
    sp.add_argument("--gpu", default="G4")
    sp.add_argument("--prompt", default=None)
    sp.add_argument("--notes", default=None)
    sp.add_argument("--coordinator-cid", default=None)
    sp.set_defaults(func=cmd_enqueue)

    sp = sub.add_parser("acquire", help="Atomically acquire the exclusive Colab GPU lease")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--kind", default="DRAFT", choices=["DRAFT", "MASTER"])
    sp.add_argument("--cid", required=True)
    sp.add_argument("--notebook-url", default=None)
    sp.add_argument("--gpu", default="G4")
    sp.add_argument("--ttl-min", type=int, default=120)
    sp.add_argument("--note", default=None)
    sp.add_argument("--force", action="store_true")
    sp.set_defaults(func=cmd_acquire)

    sp = sub.add_parser("heartbeat", help="Extend the active GPU lease TTL")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--ttl-min", type=int, default=90)
    sp.add_argument("--note", default=None)
    sp.set_defaults(func=cmd_heartbeat)

    sp = sub.add_parser("release", help="Release the GPU lease AFTER disconnecting Colab runtime")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--kind", default=None, choices=["DRAFT", "MASTER"])
    sp.add_argument(
        "--outcome",
        required=True,
        choices=["draft_qa_passed", "master_done", "paused_oauth", "requeue", "failed", "cancelled"],
    )
    sp.add_argument("--runtime-disconnected", required=True, help="true|false — must be true after disconnecting runtime")
    sp.add_argument("--note", default=None)
    sp.add_argument("--force", action="store_true")
    sp.set_defaults(func=cmd_release)

    sp = sub.add_parser("next", help="Show whether the GPU slot is free and the next queued job")
    sp.add_argument("--json", action="store_true")
    sp.set_defaults(func=cmd_next)

    sp = sub.add_parser("set-priority", help="Change a queued job's priority (lower runs first)")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--kind", default=None, choices=["DRAFT", "MASTER"])
    sp.add_argument("--priority", type=int, required=True)
    sp.set_defaults(func=cmd_set_priority)

    sp = sub.add_parser("set-status", help="Update a job's status directly")
    sp.add_argument("--edition", required=True)
    sp.add_argument("--kind", default=None, choices=["DRAFT", "MASTER"])
    sp.add_argument("--status", required=True, choices=sorted(VALID_STATUSES))
    sp.add_argument("--note", default=None)
    sp.set_defaults(func=cmd_set_status)

    sp = sub.add_parser("sync-antigravity", help="Poll Antigravity ConversationService for live runStates")
    sp.set_defaults(func=cmd_sync_antigravity)

    return p


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
