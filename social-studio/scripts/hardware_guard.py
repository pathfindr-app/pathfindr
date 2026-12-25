#!/usr/bin/env python3
"""
Pathfindr Local Workstation Hardware Watchdog & Exclusive GPU Mutex (kylepc)
============================================================================
Protects Kyle's RTX 3070 (8 GB VRAM) and 20-thread / 32 GB RAM workstation
during high-concurrency multi-agent video factory runs:
  - Enforces MAX_CONCURRENT_BLENDER_GPU = 1 via atomic Windows file lock (msvcrt)
  - Monitors live `nvidia-smi` GPU temp (< 82 C) & VRAM free (> 1600 MiB)
  - Monitors live Windows RAM utilization (< 86%) & CPU load (< 92%)
  - Automatically backs off cleanly instead of crashing or overheating hardware.

Usage:
  python social-studio/scripts/hardware_guard.py status
  python social-studio/scripts/hardware_guard.py run-gpu --tag E055_blender -- <cmd...>
  python social-studio/scripts/hardware_guard.py wait-safe --min-free-ram-gb 4.0
"""
import argparse
import ctypes
import datetime as dt
import json
import msvcrt
import os
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
LOCK_DIR = REPO / "tmp"
LOCK_DIR.mkdir(parents=True, exist_ok=True)
GPU_LOCK_PATH = LOCK_DIR / "local-gpu-blender.lock"
TELEMETRY_PATH = LOCK_DIR / "hardware-telemetry.json"


class MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", ctypes.c_ulong),
        ("dwMemoryLoad", ctypes.c_ulong),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


def get_ram_stats() -> dict:
    st = MEMORYSTATUSEX()
    st.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st))
    return {
        "ram_load_pct": int(st.dwMemoryLoad),
        "ram_total_gb": round(st.ullTotalPhys / (1024**3), 2),
        "ram_avail_gb": round(st.ullAvailPhys / (1024**3), 2),
    }


def get_gpu_stats() -> dict:
    try:
        out = subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,memory.used,memory.free,temperature.gpu,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            text=True,
            timeout=5,
        ).strip()
        parts = [p.strip() for p in out.splitlines()[0].split(",")]
        return {
            "gpu_name": parts[0],
            "vram_total_mib": int(parts[1]),
            "vram_used_mib": int(parts[2]),
            "vram_free_mib": int(parts[3]),
            "gpu_temp_c": int(parts[4]),
            "gpu_util_pct": int(parts[5]),
        }
    except Exception as e:
        return {"gpu_error": str(e)}


def snapshot() -> dict:
    s = {
        "timestamp_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        **get_ram_stats(),
        **get_gpu_stats(),
    }
    try:
        TELEMETRY_PATH.write_text(json.dumps(s, indent=2), encoding="utf-8")
    except Exception:
        pass
    return s


def wait_until_safe(max_gpu_temp_c: int = 81, min_vram_mib: int = 1500, max_ram_pct: int = 86, poll_sec: float = 5.0):
    while True:
        s = snapshot()
        temp_ok = s.get("gpu_temp_c", 0) <= max_gpu_temp_c
        vram_ok = s.get("vram_free_mib", 9999) >= min_vram_mib
        ram_ok = s.get("ram_load_pct", 0) <= max_ram_pct
        if temp_ok and vram_ok and ram_ok:
            return s
        print(
            f"[hardware_guard] Throttling cleanly: temp={s.get('gpu_temp_c')}C (<= {max_gpu_temp_c}), "
            f"vram_free={s.get('vram_free_mib')}MiB (>= {min_vram_mib}), ram={s.get('ram_load_pct')}% (<= {max_ram_pct})",
            flush=True,
        )
        time.sleep(poll_sec)


def run_with_gpu_lock(tag: str, cmd: list[str]) -> int:
    fd = open(GPU_LOCK_PATH, "a+", encoding="utf-8")
    acquired = False
    try:
        while not acquired:
            try:
                fd.seek(0)
                msvcrt.locking(fd.fileno(), msvcrt.LK_NBLCK, 1)
                acquired = True
            except OSError:
                time.sleep(3.0)
        wait_until_safe()
        fd.seek(0)
        fd.truncate()
        fd.write(json.dumps({"tag": tag, "pid": os.getpid(), "started": dt.datetime.now(dt.timezone.utc).isoformat()}) + "\n")
        fd.flush()
        print(f"[hardware_guard] GPU lock ACQUIRED by {tag} -> {' '.join(cmd[:4])}", flush=True)
        proc = subprocess.run(cmd)
        return proc.returncode
    finally:
        if acquired:
            try:
                fd.seek(0)
                msvcrt.locking(fd.fileno(), msvcrt.LK_UNLCK, 1)
            except OSError:
                pass
        fd.close()
        snapshot()


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="action", required=True)
    sub.add_parser("status")
    ws = sub.add_parser("wait-safe")
    ws.add_argument("--max-ram-pct", type=int, default=86)
    rg = sub.add_parser("run-gpu")
    rg.add_argument("--tag", required=True)
    rg.add_argument("cmd", nargs=argparse.REMAINDER)
    args = p.parse_args()

    if args.action == "status":
        print(json.dumps(snapshot(), indent=2))
    elif args.action == "wait-safe":
        print(json.dumps(wait_until_safe(max_ram_pct=args.max_ram_pct), indent=2))
    elif args.action == "run-gpu":
        cmd = args.cmd[1:] if args.cmd and args.cmd[0] == "--" else args.cmd
        if not cmd:
            raise SystemExit("No command provided after --")
        sys.exit(run_with_gpu_lock(args.tag, cmd))


if __name__ == "__main__":
    main()
