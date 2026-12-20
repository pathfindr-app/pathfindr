"""
Pathfindr Relief Studio v2.0 — Geospatial Python Discovery, Setup & Worker Bridge
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import bpy

ADDON_DIR = Path(__file__).resolve().parent
GEO_WORKER_PATH = ADDON_DIR / "geo_worker.py"
DEFAULT_VENV_DIR = Path.home() / ".pathfindr_relief_venv"
DEFAULT_CACHE_DIR = Path.home() / ".cache" / "pathfindr_relief"
REQ_PACKAGES = ("rasterio", "pyproj", "scipy", "numpy", "pillow", "pymupdf", "requests")

_CACHED_PYTHON: Optional[str] = None


def _is_win() -> bool:
    return sys.platform.startswith("win")


def _venv_python_path(venv_dir: Path) -> Path:
    return (venv_dir / "Scripts" / "python.exe") if _is_win() else (venv_dir / "bin" / "python")


def get_addon_prefs():
    addons = bpy.context.preferences.addons
    if __package__ and __package__ in addons:
        return addons[__package__].preferences
    for key in addons.keys():
        if key.endswith("pathfindr_relief_studio"):
            return addons[key].preferences
    return None


def get_cache_dir() -> Path:
    prefs = get_addon_prefs()
    if prefs and getattr(prefs, "cache_dir", "").strip():
        p = Path(prefs.cache_dir.strip()).expanduser()
        p.mkdir(parents=True, exist_ok=True)
        return p
    DEFAULT_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return DEFAULT_CACHE_DIR


def _probe_python_ok(py_path: Path) -> bool:
    if not py_path.is_file():
        return False
    try:
        res = subprocess.run(
            [str(py_path), "-c", "import rasterio, pyproj, scipy, numpy, PIL, pymupdf, requests"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        return res.returncode == 0
    except Exception:
        return False


def resolve_geo_python(force_refresh: bool = False) -> Optional[str]:
    """Locate a Python interpreter that has the geospatial stack installed."""
    global _CACHED_PYTHON
    if _CACHED_PYTHON and not force_refresh and Path(_CACHED_PYTHON).is_file():
        return _CACHED_PYTHON

    candidates: List[Path] = []
    prefs = get_addon_prefs()
    if prefs and getattr(prefs, "python_executable", "").strip():
        candidates.append(Path(prefs.python_executable.strip()).expanduser())

    env_py = os.environ.get("PATHFINDR_GEO_PYTHON", "").strip()
    if env_py:
        candidates.append(Path(env_py).expanduser())

    # Portable user venv (~/.pathfindr_relief_venv)
    candidates.append(_venv_python_path(DEFAULT_VENV_DIR))

    # Repo auto-detection: check beside .blend, beside add-on, and standard Pathfindr path
    search_roots = [ADDON_DIR]
    if bpy.data.filepath:
        search_roots.append(Path(bpy.data.filepath).resolve().parent)
    for root in search_roots:
        for parent in [root] + list(root.parents)[:5]:
            candidates.append(_venv_python_path(parent / "output" / "vintage-relief-blends" / "_venv"))
    candidates.append(_venv_python_path(Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/vintage-relief-blends/_venv")))

    for cand in candidates:
        if cand.is_file() and _probe_python_ok(cand):
            _CACHED_PYTHON = os.path.abspath(str(cand))
            return _CACHED_PYTHON

    for sys_name in ("python3", "python"):
        found = shutil.which(sys_name)
        if found:
            p = Path(found)
            if _probe_python_ok(p):
                _CACHED_PYTHON = os.path.abspath(str(p))
                return _CACHED_PYTHON
    return None


def _find_uv_binary() -> Optional[str]:
    for cand in (
        shutil.which("uv"),
        str(Path.home() / ".local" / "bin" / "uv"),
        "/opt/homebrew/bin/uv",
        "/usr/local/bin/uv",
    ):
        if cand and Path(cand).is_file():
            return cand
    return None


def _find_host_python() -> Optional[str]:
    for cand in (
        shutil.which("python3"),
        shutil.which("python"),
        "/opt/homebrew/bin/python3",
        "/usr/local/bin/python3",
        sys.executable,
    ):
        if cand and Path(cand).is_file():
            return cand
    return None


def setup_geo_venv(venv_dir: Optional[Path] = None) -> Tuple[bool, str]:
    """Create ~/.pathfindr_relief_venv and install geospatial packages via uv or pip."""
    global _CACHED_PYTHON
    target_dir = (venv_dir or DEFAULT_VENV_DIR).expanduser()
    v_py = _venv_python_path(target_dir)

    if _probe_python_ok(v_py):
        _CACHED_PYTHON = os.path.abspath(str(v_py))
        return True, f"Geospatial engine already ready at {v_py}"

    uv_bin = _find_uv_binary()
    if uv_bin:
        try:
            r1 = subprocess.run([uv_bin, "venv", str(target_dir)], capture_output=True, text=True, timeout=60)
            if r1.returncode == 0:
                r2 = subprocess.run(
                    [uv_bin, "pip", "install", "--python", str(v_py), *REQ_PACKAGES],
                    capture_output=True,
                    text=True,
                    timeout=300,
                )
                if r2.returncode == 0 and _probe_python_ok(v_py):
                    _CACHED_PYTHON = os.path.abspath(str(v_py))
                    return True, f"Installed geospatial engine via uv at {v_py}"
                return False, f"uv pip install failed: {(r2.stderr or r2.stdout)[-600:]}"
        except Exception as exc:
            return False, f"uv setup failed: {exc}"

    host_py = _find_host_python()
    if not host_py:
        return False, "No Python 3 interpreter found on system. Install Python 3.10+ or uv first."

    try:
        r1 = subprocess.run([host_py, "-m", "venv", str(target_dir)], capture_output=True, text=True, timeout=60)
        if r1.returncode != 0 or not v_py.is_file():
            return False, f"venv creation failed: {(r1.stderr or r1.stdout)[-600:]}"
        r2 = subprocess.run(
            [str(v_py), "-m", "pip", "install", "--upgrade", "pip", *REQ_PACKAGES],
            capture_output=True,
            text=True,
            timeout=600,
        )
        if r2.returncode != 0 or not _probe_python_ok(v_py):
            return False, f"pip install failed: {(r2.stderr or r2.stdout)[-600:]}"
        _CACHED_PYTHON = os.path.abspath(str(v_py))
        return True, f"Installed geospatial engine at {v_py}"
    except Exception as exc:
        return False, f"Engine setup failed: {exc}"


def run_geo_worker(cmd: str, extra_args: List[str], timeout: int = 240) -> Dict:
    """Invoke geo_worker.py synchronously and return parsed JSON dictionary."""
    py_bin = resolve_geo_python()
    if not py_bin:
        raise RuntimeError(
            "Geospatial Python engine not found. Click 'Setup Geospatial Engine' in Pathfindr panel or Add-on Preferences."
        )

    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as tf:
        out_json = Path(tf.name)

    try:
        full_cmd = [
            py_bin,
            str(GEO_WORKER_PATH),
            "--cmd",
            cmd,
            "--out-json",
            str(out_json),
            "--cache-dir",
            str(get_cache_dir()),
            *extra_args,
        ]
        res = subprocess.run(full_cmd, capture_output=True, text=True, timeout=timeout)
        if res.stderr:
            for line in res.stderr.splitlines():
                print(line, flush=True)
        if out_json.is_file() and out_json.stat().st_size > 0:
            data = json.loads(out_json.read_text())
        else:
            data = json.loads(res.stdout) if res.stdout.strip().startswith("{") else {"ok": False, "error": res.stderr[-800:] or res.stdout[-800:]}
        if not data.get("ok"):
            err = data.get("error") or f"geo_worker {cmd} failed (exit {res.returncode})"
            raise RuntimeError(err)
        return data
    finally:
        try:
            out_json.unlink(missing_ok=True)
        except Exception:
            pass
