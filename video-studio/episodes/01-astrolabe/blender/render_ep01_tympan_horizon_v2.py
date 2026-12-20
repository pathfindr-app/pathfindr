"""
Pathfindr Celestial Story Studio — Episode 01 V2 Surgical Addition
Renders a crystal-clear 3.5s (84f @ 24fps, 1080x1920) Blender 5.3 EEVEE close-up
showing ONLY the engraved brass City Horizon Plate (Tympan) hovering above the Mater
recess and lowering smoothly into place, so the viewer immediately understands
"A plate engraved for your city's horizon."
"""
import math
import os
import subprocess
import sys
import bpy
from mathutils import Vector

BASE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe"
BLEND_PATH = os.path.join(BASE_DIR, "blender", "ep01_astrolabe_eevee.blend")
OUT_MP4 = os.path.join(BASE_DIR, "video-clips", "beat03a_tympan_city_horizon.mp4")
OUT_SHEET = os.path.join(BASE_DIR, "video-clips", "beat03a_tympan_contact_sheet.png")
FRAMES_DIR = os.path.join(BASE_DIR, "video-clips", "_frames_beat03a_tympan")
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FPS = 24
NUM_FRAMES = 84  # 3.50s

os.makedirs(FRAMES_DIR, exist_ok=True)


def smootherstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def aim_camera(cam, loc, target, lens_mm):
    cam.location = loc
    cam.data.lens = lens_mm
    cam.data.dof.use_dof = False
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def set_hierarchy_vis(obj, visible):
    if obj is None:
        return
    for o in [obj] + list(obj.children_recursive):
        o.hide_render = not visible
        o.hide_viewport = not visible


def main():
    bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 67
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 94
    scene.eevee.taa_render_samples = 8
    scene.eevee.use_raytracing = False
    scene.eevee.use_fast_gi = False
    scene.eevee.use_shadows = False
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"

    for l in bpy.data.lights:
        if l.type == "AREA":
            l.use_shadow = False
        elif l.type == "SUN":
            l.use_shadow = True

    for m in bpy.data.materials:
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_NOISE" and n.inputs["Detail"].default_value > 4.5:
                    n.inputs["Detail"].default_value = 4.0

    master = bpy.data.objects["Astrolabe_Master"]
    mater = bpy.data.objects["Astrolabe_Mater_Root"]
    tympan = bpy.data.objects["Astrolabe_Tympan_Root"]
    rete = bpy.data.objects["Astrolabe_Rete_Root"]
    alidade = bpy.data.objects["Astrolabe_Alidade_Root"]
    pin = bpy.data.objects["Astrolabe_Pin_Root"]
    axis_guide = bpy.data.objects.get("Exploded_Axis_Guide")
    heavens_root = bpy.data.objects.get("Heavens_Vault_Root")
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam

    # Show sunlit studio backdrop + Mater + engraved Tympan ONLY (hide Rete/Pin/Alidade/Heavens so the City Horizon Plate is 100% unobstructed!)
    for cname in ("Studio_Backdrop", "Paper_Clouds", "Astrolabe_Hero"):
        col = bpy.data.collections.get(cname)
        if col:
            col.hide_render = False
            col.hide_viewport = False
    for cname in ("Heavens_Vault",):
        col = bpy.data.collections.get(cname)
        if col:
            col.hide_render = True
            col.hide_viewport = True

    set_hierarchy_vis(mater, True)
    set_hierarchy_vis(tympan, True)
    set_hierarchy_vis(rete, False)
    set_hierarchy_vis(alidade, False)
    set_hierarchy_vis(pin, False)
    set_hierarchy_vis(axis_guide, False)
    set_hierarchy_vis(heavens_root, False)

    # Slight editorial tilt of the Mater so we clearly see the circular Tympan hovering & nesting into the brass cavity!
    master.location = (0.0, 0.0, 0.0)
    master.rotation_euler = (math.radians(16.0), math.radians(-6.0), math.radians(4.0))
    mater.location = (0.0, 0.0, 0.0)
    mater.rotation_euler = (0.0, 0.0, 0.0)

    # Render 84 frames: Tympan starts lifted cleanly above Mater (z=0.58) angled slightly so you see it's a removable engraved plate,
    # then glides smoothly down and seats magnetically into the Mater recess (z=0.015) while camera pushes in onto the engraved horizon arcs!
    for f in range(NUM_FRAMES):
        t = f / (NUM_FRAMES - 1)
        e_drop = smootherstep(min(1.0, max(0.0, (t - 0.14) / 0.66)))
        e_cam = smootherstep(t)

        # Tympan plate descends smoothly into the Mater dish with a subtle alignment twist
        tympan.location = (0.0, 0.0, 0.56 * (1.0 - e_drop) + 0.015)
        tympan.rotation_euler = (
            math.radians(8.0 * (1.0 - e_drop)),
            math.radians(-5.0 * (1.0 - e_drop)),
            math.radians(-12.0 * (1.0 - e_drop)),
        )

        # Pulled-back 3/4 view so the ENTIRE circular city-horizon plate + brass Mater dish are visible as it drops cleanly into place!
        cam_loc = Vector((
            -0.55 + 0.55 * e_cam,
            -4.15 + 0.65 * e_cam,
            3.55 - 0.15 * e_cam,
        ))
        target = Vector((0.0, 0.0, 0.28 * (1.0 - e_drop) + 0.02))
        aim_camera(cam, cam_loc, target, lens_mm=48.0 + 7.0 * e_cam)

        scene.frame_set(f + 1)
        scene.render.filepath = os.path.join(FRAMES_DIR, f"frame_{f+1:04d}.jpg")
        bpy.ops.render.render(write_still=True)

    # Encode crisp 1080x1920 MP4 + 4-panel contact sheet
    subprocess.run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-framerate", str(FPS),
        "-i", os.path.join(FRAMES_DIR, "frame_%04d.jpg"),
        "-vf", "scale=1080:1920:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-movflags", "+faststart",
        OUT_MP4,
    ], check=True)

    picks = [1, 28, 56, 84]
    cmd_s = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error"]
    for pf in picks:
        cmd_s += ["-i", os.path.join(FRAMES_DIR, f"frame_{pf:04d}.jpg")]
    cmd_s += [
        "-filter_complex", "[0:v]scale=360:640[a];[1:v]scale=360:640[b];[2:v]scale=360:640[c];[3:v]scale=360:640[d];[a][b][c][d]hstack=inputs=4[out]",
        "-map", "[out]", OUT_SHEET,
    ]
    subprocess.run(cmd_s, check=True)
    # Clean raw frames
    for fn in os.listdir(FRAMES_DIR):
        os.remove(os.path.join(FRAMES_DIR, fn))
    os.rmdir(FRAMES_DIR)
    print(f"DONE: {OUT_MP4} | sheet: {OUT_SHEET}")


if __name__ == "__main__":
    main()
