#!/usr/bin/env python3
"""
Render a 7.0-second (168 frames @ 24fps, 1280x720 HD) Multi-Shot Music-Visual Demo Reel
directly from `ahsoka_geodesic_stardome_music_visual.blend` using Blender 5.3 EEVEE + AgX + Bloom!

Showcase Sequence (168 frames @ 24fps = 7.00s):
  - Shot 1 (Frames 001..048, 2.00s): Hero Performer Inside Dome (`Cam_Hero_Inside_Performer`,
      sky F255..F302 including dramatic F272 flicker dip -> F275 golden flicker surge!).
  - Shot 2 (Frames 049..096, 2.00s): Smooth Cinematic Orbit Timelapse Inside Dome
      (`Cam_Orbit_Animated`, sky F060..F295 step 5 showing live accurate star/planet motion!).
  - Shot 3 (Frames 097..128, 1.33s): Unified Lighting Add-on Mood Shift Demo
      (`Cam_LowAngle_Sky_Cathedral`, live transition from Ahsoka Seatos Gold -> Ice Cyan Astral!).
  - Shot 4 (Frames 129..168, 1.67s): Exterior Geodesic Dome Establishing Push-In
      (`Cam_Exterior_Dome_Establishing`, sky F265..F304 showing the glowing movable 4V dome
      flickering and illuminating the surrounding obsidian stage area + performer inside!).
"""

import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
SCRIPTS_DIR = REPO_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import pathfindr_ahsoka_dome_ui as dome_ui

OUT_ROOT = REPO_ROOT / "output" / "celestial-ahsoka-dome"
BLEND_PATH = OUT_ROOT / "ahsoka_geodesic_stardome_music_visual.blend"
FRAMES_DIR = OUT_ROOT / "renders" / "demo_frames"
OUT_MP4 = OUT_ROOT / "ahsoka_geodesic_stardome_demo.mp4"


def _lerp_rgb(c0, c1, t: float):
    return (
        c0[0] + (c1[0] - c0[0]) * t,
        c0[1] + (c1[1] - c0[1]) * t,
        c0[2] + (c1[2] - c0[2]) * t,
    )


def main():
    t_start = time.time()
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    for old_f in FRAMES_DIR.glob("demo_*.png"):
        old_f.unlink()

    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    dome_ui.register()

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 8
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    cam_hero = bpy.data.objects["Cam_Hero_Inside_Performer"]
    cam_orbit = bpy.data.objects["Cam_Orbit_Animated"]
    cam_low = bpy.data.objects["Cam_LowAngle_Sky_Cathedral"]
    cam_ext = bpy.data.objects["Cam_Exterior_Dome_Establishing"]

    gold_preset = dome_ui.LIGHTING_PRESETS["AHSOKA_SEATOS"]
    ice_preset = dome_ui.LIGHTING_PRESETS["ICE_ASTRAL"]

    ext_base_loc = cam_ext.location.copy()
    ext_target = Vector((0.0, 0.0, 2.35))

    plan = []
    # Shot 1: 48 frames (2.00s) — Hero Inside Performer + Flicker Dip/Surge (F255..F302)
    for i in range(48):
        plan.append(("shot1_hero", cam_hero, 255 + i, 0.0, 0.0))
    # Shot 2: 48 frames (2.00s) — Animated Orbit Timelapse Inside Dome (F060..F295 step 5)
    for i in range(48):
        plan.append(("shot2_orbit", cam_orbit, 60 + i * 5, 0.0, 0.0))
    # Shot 3: 32 frames (1.33s) — Low-Angle Cathedral + Live Unified Lighting Preset Shift (Gold -> Ice Cyan!)
    for i in range(32):
        # Smooth ease 0 -> 1 over first 18 frames, hold Ice Cyan for 14 frames
        u = min(1.0, i / 17.0)
        blend_ice = u * u * (3.0 - 2.0 * u)
        plan.append(("shot3_preset", cam_low, 260 + i * 2, blend_ice, 0.0))
    # Shot 4: 40 frames (1.67s) — Exterior Geodesic Dome Establishing Push-In (F265..F304)
    for i in range(40):
        push_t = i / 39.0
        plan.append(("shot4_ext", cam_ext, 265 + i, 0.0, push_t))

    total = len(plan)
    print(f"[DEMO RENDER] Rendering {total} frames (7.0s @ 24fps, 1280x720 EEVEE)...", flush=True)

    for idx, (tag, cam_ob, sky_fnum, ice_blend, ext_push) in enumerate(plan, start=1):
        scene.camera = cam_ob
        scene.frame_set(int(sky_fnum))

        props = scene.ahsoka_dome
        if ice_blend <= 1e-4:
            props.primary_color = gold_preset["primary_color"]
            props.accent_color = gold_preset["accent_color"]
            props.performer_key_color = gold_preset["performer_key_color"]
            props.theme_tint_mix = 0.0
            props.world_nebula_gain = 1.0
        else:
            props.primary_color = _lerp_rgb(gold_preset["primary_color"], ice_preset["primary_color"], ice_blend)
            props.accent_color = _lerp_rgb(gold_preset["accent_color"], ice_preset["accent_color"], ice_blend)
            props.performer_key_color = _lerp_rgb(gold_preset["performer_key_color"], ice_preset["performer_key_color"], ice_blend)
            props.theme_tint_mix = 0.72 * ice_blend
            props.world_nebula_gain = 1.0 + 0.35 * ice_blend

        if tag == "shot4_ext":
            # Gentle cinematic establishing push-in + slight lateral arc around the glowing geodesic dome
            ang = math.radians(-10.0 + 20.0 * ext_push)
            r_cam = 15.2 - 1.4 * ext_push
            z_cam = 4.45 - 0.35 * ext_push
            loc = Vector((r_cam * math.sin(ang), -r_cam * math.cos(ang), z_cam))
            cam_ext.location = loc
            cam_ext.rotation_euler = (ext_target - loc).to_track_quat("-Z", "Y").to_euler()
        else:
            cam_ext.location = ext_base_loc

        dome_ui.apply_dome_controls(scene)
        bpy.context.view_layer.update()

        out_png = FRAMES_DIR / f"demo_{idx:04d}.png"
        scene.render.filepath = str(out_png)
        tf = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - tf
        if idx == 1 or idx % 12 == 0 or idx == total:
            elapsed = time.time() - t_start
            eta = (elapsed / idx) * (total - idx)
            print(f"  [{idx:03d}/{total}] {tag:12s} sky=F{sky_fnum:03d} ({dt:.2f}s/f | elapsed={elapsed:.0f}s | ETA={eta:.0f}s)", flush=True)

    # Encode silky-smooth high-bitrate H.264 MP4 compatible with QuickTime, Telegram, Drive, Premiere/Resolve!
    cmd = [
        "/opt/homebrew/bin/ffmpeg", "-y",
        "-framerate", "24",
        "-i", str(FRAMES_DIR / "demo_%04d.png"),
        "-c:v", "libx264",
        "-preset", "slow",
        "-crf", "17",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(OUT_MP4),
    ]
    subprocess.run(cmd, check=True)
    print(f"\n[DEMO VIDEO COMPLETE in {time.time() - t_start:.1f}s] {OUT_MP4} ({OUT_MP4.stat().st_size / 1e6:.2f} MB)", flush=True)


if __name__ == "__main__":
    main()
