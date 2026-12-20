#!/usr/bin/env python3
"""
Resumable Apple Metal GPU Cycles 540-Frame Master Renderer + MP4 Encoder
for Pathfindr Celestial Heavens — Maui Sunset-to-Sunrise (Dec 13-14, 2026).

Usage:
  caffeinate -i /opt/homebrew/bin/blender -b output/celestial-heavens/maui_night_timelapse_2026_12_13.blend \
      -y --python-exit-code 1 --python scripts/render_maui_night_540f_local.py
"""
from __future__ import annotations

import hashlib
import json
import subprocess
import time
from pathlib import Path

import bpy

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
OUT_ROOT = REPO_ROOT / "output" / "celestial-heavens" / "renders"
FRAMES_DIR = OUT_ROOT / "anim_frames_540"
PROGRESS_JSON = OUT_ROOT / "anim_540_progress.json"
MP4_OUT = OUT_ROOT / "maui_night_sunset_to_sunrise_2026_12_13.mp4"
SHEET_OUT = OUT_ROOT / "maui_night_540f_contact_sheet.png"

TOTAL_FRAMES = 540
MIN_PNG_BYTES = 80_000


def configure_metal_cycles() -> str:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 0
    scene.cycles.volume_bounces = 0
    scene.cycles.transparent_max_bounces = 6
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"

    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1350
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.use_persistent_data = False

    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    gpu_names = []
    for d in prefs.devices:
        use_dev = (d.type == "METAL")
        d.use = use_dev
        if use_dev:
            gpu_names.append(d.name)
    assert gpu_names, "No Apple Metal GPU device found for Cycles!"
    return f"METAL ({', '.join(gpu_names)})"


def encode_mp4_and_sheet() -> dict:
    missing = [
        f
        for f in range(1, TOTAL_FRAMES + 1)
        if not (FRAMES_DIR / f"frame_{f:04d}.png").exists()
        or (FRAMES_DIR / f"frame_{f:04d}.png").stat().st_size < MIN_PNG_BYTES
    ]
    assert not missing, f"Missing/corrupt frames ({len(missing)}): {missing[:10]}"

    ffmpeg_cmd = [
        "/opt/homebrew/bin/ffmpeg",
        "-y",
        "-framerate",
        "30",
        "-i",
        str(FRAMES_DIR / "frame_%04d.png"),
        "-c:v",
        "libx264",
        "-profile:v",
        "high",
        "-level",
        "4.2",
        "-crf",
        "15",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        str(MP4_OUT),
    ]
    subprocess.run(ffmpeg_cmd, check=True)

    probe_raw = subprocess.check_output(
        [
            "/opt/homebrew/bin/ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-count_frames",
            "-show_entries",
            "stream=width,height,r_frame_rate,nb_read_frames,pix_fmt,duration",
            "-of",
            "json",
            str(MP4_OUT),
        ],
        text=True,
    )
    probe = json.loads(probe_raw)
    stream = probe["streams"][0]
    assert int(stream["nb_read_frames"]) == TOTAL_FRAMES, f"Bad frame count: {stream}"
    assert int(stream["width"]) == 1080 and int(stream["height"]) == 1350

    py_venv = str(REPO_ROOT / "output" / "vintage-relief-blends" / "_venv" / "bin" / "python")
    sheet_code = f"""
from pathlib import Path
from PIL import Image, ImageDraw

frames_dir = Path({str(FRAMES_DIR)!r})
sample_frames = [1, 70, 140, 210, 270, 340, 410, 495, 535]
tw, th = 540, 675
sheet = Image.new("RGB", (tw * 3, th * 3), (18, 18, 18))
draw = ImageDraw.Draw(sheet)
for idx, fn in enumerate(sample_frames):
    im = Image.open(frames_dir / f"frame_{{fn:04d}}.png").resize((tw, th), Image.Resampling.LANCZOS)
    gx, gy = (idx % 3) * tw, (idx // 3) * th
    sheet.paste(im, (gx, gy))
    draw.rectangle([gx + 8, gy + 8, gx + 145, gy + 36], fill=(14, 14, 14))
    draw.text((gx + 14, gy + 14), f"F{{fn:03d}} ({{(fn-1)/30:.1f}}s)", fill=(235, 210, 145))
sheet.save({str(SHEET_OUT)!r}, "PNG")
print("SHEET_SAVED:", {str(SHEET_OUT)!r})
"""
    subprocess.run([py_venv, "-c", sheet_code], check=True)

    mp4_sha = hashlib.sha256(MP4_OUT.read_bytes()).hexdigest()
    return {
        "status": "DONE",
        "frames": TOTAL_FRAMES,
        "width": int(stream["width"]),
        "height": int(stream["height"]),
        "r_frame_rate": stream["r_frame_rate"],
        "pix_fmt": stream["pix_fmt"],
        "duration_sec": float(stream["duration"]),
        "mp4_path": str(MP4_OUT),
        "mp4_bytes": MP4_OUT.stat().st_size,
        "mp4_sha256": mp4_sha,
        "contact_sheet": str(SHEET_OUT),
    }


def main() -> None:
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    backend = configure_metal_cycles()
    print(f"CYCLES_BACKEND: {backend}", flush=True)
    print(f"FRAME_HANDLERS: {len(bpy.app.handlers.frame_change_pre)}", flush=True)
    assert len(bpy.app.handlers.frame_change_pre) >= 1, (
        "frame_change_pre handler missing! Run Blender with -y!"
    )

    scene = bpy.context.scene
    t_start = time.time()
    rendered_now = 0

    for f in range(1, TOTAL_FRAMES + 1):
        out_png = FRAMES_DIR / f"frame_{f:04d}.png"
        if out_png.exists() and out_png.stat().st_size >= MIN_PNG_BYTES:
            continue

        ft0 = time.time()
        scene.frame_set(f)
        bpy.context.view_layer.update()
        scene.render.filepath = str(out_png)
        bpy.ops.render.render(write_still=True)

        assert out_png.exists() and out_png.stat().st_size >= MIN_PNG_BYTES, (
            f"Frame {f} output missing or too small: {out_png}"
        )
        rendered_now += 1
        dt_f = time.time() - ft0
        elapsed = time.time() - t_start
        avg_s = elapsed / max(rendered_now, 1)
        remaining_frames = sum(
            1
            for k in range(f + 1, TOTAL_FRAMES + 1)
            if not (FRAMES_DIR / f"frame_{k:04d}.png").exists()
            or (FRAMES_DIR / f"frame_{k:04d}.png").stat().st_size < MIN_PNG_BYTES
        )
        eta_min = (remaining_frames * avg_s) / 60.0

        lbl_lst = bpy.data.objects.get("Colophon_Line_2")
        lst_txt = lbl_lst.data.body if lbl_lst and lbl_lst.type == "FONT" else ""
        print(
            f"[F{f:03d}/{TOTAL_FRAMES}] {dt_f:.2f}s | avg {avg_s:.2f}s/f | ETA {eta_min:.1f}m | {lst_txt}",
            flush=True,
        )

        if f in (1, 2, 5, 10) or f % 10 == 0 or f == TOTAL_FRAMES:
            PROGRESS_JSON.write_text(
                json.dumps(
                    {
                        "status": "RENDERING",
                        "last_frame": f,
                        "total_frames": TOTAL_FRAMES,
                        "rendered_this_run": rendered_now,
                        "last_frame_sec": round(dt_f, 2),
                        "avg_sec_per_frame": round(avg_s, 2),
                        "eta_minutes": round(eta_min, 1),
                        "hud_line": lst_txt,
                        "updated_unix": int(time.time()),
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )

    summary = encode_mp4_and_sheet()
    summary["total_wall_minutes"] = round((time.time() - t_start) / 60.0, 2)
    PROGRESS_JSON.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("ALL_540_COMPLETE:", json.dumps(summary), flush=True)

    # Try direct gdrive upload + Telegram fallback ping if agent session isn't awake within 45s
    sentinel = OUT_ROOT / ".agent_notified"
    if sentinel.exists():
        sentinel.unlink()
    time.sleep(45)
    if not sentinel.exists():
        drive_url = ""
        gdrive_bin = subprocess.run(["which", "gdrive"], capture_output=True, text=True).stdout.strip()
        if gdrive_bin:
            for _ in range(3):
                r = subprocess.run(
                    [gdrive_bin, "mutate", "upload", str(MP4_OUT), "--parent", "167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr", "--json"],
                    capture_output=True,
                    text=True,
                )
                if r.returncode == 0:
                    import re
                    m = re.search(r"ID:\s*([A-Za-z0-9_-]+)", r.stdout)
                    if m:
                        drive_url = f"https://drive.google.com/file/d/{m.group(1)}/view"
                    break
                time.sleep(5)
        hermes_bin = "/Users/bradleyarakaki/.local/bin/hermes"
        msg = (
            f"Maui Sunset-to-Sunrise 18s 3D Gold-Foil Animation (540f, 1080x1350 Cycles) is DONE!\n"
            f"MP4: {drive_url or str(MP4_OUT)}\n"
            f"Blender .blend: https://drive.google.com/file/d/1ROMQ4pRRSuk9o1jsyB29fJKTELA4vo-R/view"
        )
        subprocess.run([hermes_bin, "send", "--to", "telegram", msg], check=False)
        if not drive_url and MP4_OUT.stat().st_size < 48_000_000:
            subprocess.run([hermes_bin, "send", "--to", "telegram", f"MEDIA:{MP4_OUT}"], check=False)


if __name__ == "__main__":
    main()
