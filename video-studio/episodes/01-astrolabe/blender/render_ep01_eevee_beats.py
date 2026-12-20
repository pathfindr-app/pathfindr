"""
Pathfindr Celestial Story Studio — Episode 01: The Astrolabe
Render ALL FOUR animated precision hero clips directly from the verified ep01_astrolabe_eevee.blend
(Blender 5.3 EEVEE, 1080x1920, 9:16, 24fps, crisp H.264 MP4 + 4-frame QA contact sheets).

Outputs under /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/video-clips/:
  1. beat01_astrolabe_hero.mp4          (6.0s / 144 frames) + beat01_contact_sheet.png
  2. beat02_exploded_stack.mp4          (5.5s / 132 frames) + beat02_contact_sheet.png
  3. beat03_tympan_rete_precision.mp4   (8.5s / 204 frames) + beat03_contact_sheet.png
  4. beat07_heavens_portal.mp4          (7.0s / 168 frames) + beat07_contact_sheet.png

CLI args (after `--`):
  --beat beat01|beat02|beat03|beat07|all   (default: all)
  --preview-only                           (render only 1 midpoint frame per requested beat for fast visual QA)
  --samples 24                             (EEVEE TAA render samples, default 24)
"""

import argparse
import math
import os
import shutil
import subprocess
import sys
import time
import bpy
from mathutils import Vector

BASE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe"
BLEND_PATH = os.path.join(BASE_DIR, "blender", "ep01_astrolabe_eevee.blend")
OUT_DIR = os.path.join(BASE_DIR, "video-clips")
PREVIEW_DIR = os.path.join(OUT_DIR, "_preview_checks")
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FPS = 24

os.makedirs(OUT_DIR, exist_ok=True)


def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def get_or_build_portal_world():
    if "World_Celestial_Portal" in bpy.data.worlds:
        return bpy.data.worlds["World_Celestial_Portal"]
    w = bpy.data.worlds.new("World_Celestial_Portal")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.25
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.8
    mr.inputs["From Max"].default_value = 0.9
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear("#164A5B")
    e1 = cr.elements.new(0.50)
    e1.color = hex_to_linear("#6FA3B0")
    cr.elements[1].position = 0.88
    cr.elements[1].color = hex_to_linear("#FFE8B6")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def smootherstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def ease_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return a.lerp(b, t)


def aim_camera(cam, loc, target, lens_mm):
    cam.location = loc
    cam.data.lens = lens_mm
    cam.data.dof.use_dof = False
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def set_col_vis(name, visible):
    col = bpy.data.collections.get(name)
    if col is not None:
        col.hide_render = not visible
        col.hide_viewport = not visible


def set_hierarchy_vis(obj, visible):
    if obj is None:
        return
    for o in [obj] + list(obj.children_recursive):
        o.hide_render = not visible
        o.hide_viewport = not visible


def load_clean_scene(samples=24, use_rt=False):
    bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 0  # Uncompressed temp PNGs -> faster disk I/O + ffmpeg read!

    scene.eevee.taa_render_samples = samples
    scene.eevee.use_raytracing = use_rt
    scene.eevee.use_fast_gi = True
    scene.eevee.use_shadows = True
    scene.eevee.shadow_ray_count = 1
    scene.eevee.shadow_step_count = 6
    scene.eevee.shadow_resolution_scale = 0.75

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"

    # Keep crisp soft shadows on Sun_Warm_Key; disable redundant overlapping shadows on soft fill/rim/bounce areas
    for l in bpy.data.lights:
        if l.type == "AREA":
            l.use_shadow = False
        elif l.type == "SUN":
            l.use_shadow = True

    # Optimize heavy 10-octave paper noise to 4.0 (visually identical at 1080p, significantly faster!)
    for m in bpy.data.materials:
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_NOISE" and n.inputs["Detail"].default_value > 4.5:
                    n.inputs["Detail"].default_value = 4.0

    # Gather core scene objects
    objs = {
        "master":       bpy.data.objects["Astrolabe_Master"],
        "mater":        bpy.data.objects["Astrolabe_Mater_Root"],
        "tympan":       bpy.data.objects["Astrolabe_Tympan_Root"],
        "rete":         bpy.data.objects["Astrolabe_Rete_Root"],
        "alidade":      bpy.data.objects["Astrolabe_Alidade_Root"],
        "pin":          bpy.data.objects["Astrolabe_Pin_Root"],
        "axis_guide":   bpy.data.objects["Exploded_Axis_Guide"],
        "heavens_root": bpy.data.objects["Heavens_Vault_Root"],
        "portal_bezel": bpy.data.objects.get("Portal_Outer_Brass_Bezel"),
        "portal_ticks": bpy.data.objects.get("Portal_Bezel_Ticks"),
        "sun":          bpy.data.objects["Sun_Warm_Key"],
        "fill":         bpy.data.objects["Area_Warm_Fill"],
        "rim":          bpy.data.objects["Area_Gold_Rim"],
        "cam_hero":     bpy.data.objects["Cam_01_Hero"],
        "cam_exploded": bpy.data.objects["Cam_02_Exploded"],
        "cam_portal":   bpy.data.objects["Cam_03_HeavensPortal"],
    }
    return scene, objs


def encode_mp4_and_sheet(frames_dir, mp4_path, sheet_path, num_frames):
    # 1. Encode crisp H.264 24fps MP4
    cmd_mp4 = [
        FFMPEG, "-y",
        "-framerate", str(FPS),
        "-i", os.path.join(frames_dir, "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
        "-movflags", "+faststart",
        mp4_path,
    ]
    subprocess.run(cmd_mp4, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    # 2. Extract 4 evenly spaced keyframes into a crisp 4-panel horizontal contact sheet
    picks = [
        1,
        max(2, int(round(num_frames * 0.34))),
        max(3, int(round(num_frames * 0.67))),
        num_frames,
    ]
    inputs = []
    for pf in picks:
        inputs.extend(["-i", os.path.join(frames_dir, f"frame_{pf:04d}.png")])
    cmd_sheet = [FFMPEG, "-y"] + inputs + [
        "-filter_complex",
        "[0:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p0];"
        "[1:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p1];"
        "[2:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p2];"
        "[3:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p3];"
        "[p0][p1][p2][p3]hstack=inputs=4[out]",
        "-map", "[out]", "-frames:v", "1", "-update", "1", sheet_path,
    ]
    subprocess.run(cmd_sheet, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    shutil.rmtree(frames_dir, ignore_errors=True)


def render_beat_frames(scene, beat_name, num_frames, mp4_name, sheet_name, preview_only=False):
    t0 = time.time()
    scene.frame_start = 1
    scene.frame_end = num_frames

    if preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        mid_f = max(1, int(round(num_frames * 0.65)))
        scene.frame_set(mid_f)
        out_p = os.path.join(PREVIEW_DIR, f"{beat_name}_f{mid_f:03d}.png")
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        print(f"[Preview {beat_name}] frame {mid_f}/{num_frames} -> {out_p} ({time.time()-t0:.2f}s)")
        return

    frames_dir = os.path.join(OUT_DIR, f"_tmp_{beat_name}")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t0

    mp4_path = os.path.join(OUT_DIR, mp4_name)
    sheet_path = os.path.join(OUT_DIR, sheet_name)
    encode_mp4_and_sheet(frames_dir, mp4_path, sheet_path, num_frames)
    dt_tot = time.time() - t0
    print(f"[DONE {beat_name}] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={dt_tot:.1f}s")


# ===========================================================================
# BEAT 01: Sunlit Hero Reveal (6.0s / 144 frames @ 24fps)
# ===========================================================================
def run_beat01(samples=24, preview_only=False):
    scene, o = load_clean_scene(samples=samples, use_rt=False)
    scene.world = bpy.data.worlds["World_Sunlit_Editorial"]
    scene.view_settings.exposure = 0.14
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", True)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", False)

    for k in ("mater", "tympan", "rete", "alidade", "pin"):
        set_hierarchy_vis(o[k], True)
        o[k].location = (0.0, 0.0, 0.0)
        o[k].rotation_euler = (0.0, 0.0, 0.0)

    # Authentic back-mounted Alidade (clean unobstructed front face!)
    o["alidade"].location = (0.0, 0.0, -0.122)
    o["alidade"].rotation_euler = (math.pi, 0.0, math.radians(32.0))
    o["pin"].location = (0.0, 0.0, -0.020)
    o["pin"].rotation_euler = (0.0, 0.0, math.radians(28.0))

    # Capture initial cloud positions for gentle sunlit background drift
    clouds = [obj for obj in bpy.data.collections["02_Sunlit_Diorama"].objects if obj.name.startswith("Cloud_")]
    cloud_base = {c.name: c.location.copy() for c in clouds}

    cam = o["cam_hero"]
    scene.camera = cam
    N = 144

    for f in range(1, N + 1):
        t = (f - 1) / float(N - 1)
        ts = smootherstep(t)

        # Gentle hover + smooth tactile 3D tilt (-12° -> +8° light sweep across champagne brass!)
        hover_z = 0.045 * math.sin(2.0 * math.pi * t)
        o["master"].location = (0.0, 0.0, hover_z)
        o["master"].rotation_euler = (
            math.radians(lerp(11.0, -7.5, ts)),
            math.radians(lerp(-10.5, 7.5, ts)),
            math.radians(lerp(-5.0, 3.0, ts)),
        )
        o["master"].keyframe_insert("location", frame=f)
        o["master"].keyframe_insert("rotation_euler", frame=f)

        # Smooth ~18° clockwise Rete rotation over Aleppo Tympan!
        o["rete"].rotation_euler = (0.0, 0.0, math.radians(lerp(-16.0, -35.0, ts)))
        o["rete"].keyframe_insert("rotation_euler", frame=f)

        # Gentle sunlit cloud parallax drift
        for idx, c in enumerate(clouds):
            sign = 1.0 if idx % 2 == 0 else -1.0
            base = cloud_base[c.name]
            c.location = (base.x + sign * 0.16 * (ts - 0.5), base.y + 0.05 * math.sin(math.pi * t), base.z)
            c.keyframe_insert("location", frame=f)

        # Subtle push-in camera preserving generous 9:16 margins on all 4 sides
        cam_loc = vlerp(Vector((0.55, -3.38, 6.95)), Vector((0.48, -3.05, 6.42)), ts)
        cam_tgt = vlerp(Vector((0.0, 0.25, 0.02)),   Vector((0.0, 0.22, 0.03)), ts)
        aim_camera(cam, cam_loc, cam_tgt, lerp(59.0, 61.5, ts))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    render_beat_frames(scene, "beat01", N, "beat01_astrolabe_hero.mp4", "beat01_contact_sheet.png", preview_only)


# ===========================================================================
# BEAT 02: Exploded Stack ("You stacked it!") (5.5s / 132 frames @ 24fps)
# ===========================================================================
def run_beat02(samples=24, preview_only=False):
    scene, o = load_clean_scene(samples=samples, use_rt=False)
    scene.world = bpy.data.worlds["World_Sunlit_Editorial"]
    scene.view_settings.exposure = 0.15
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", True)
    set_col_vis("03_Exploded_Guides", True)
    set_col_vis("04_Heavens_Vault", False)

    for k in ("mater", "tympan", "rete", "alidade", "pin"):
        set_hierarchy_vis(o[k], True)
        o[k].location = (0.0, 0.0, 0.0)
        o[k].rotation_euler = (0.0, 0.0, 0.0)

    cam = o["cam_exploded"]
    scene.camera = cam
    N = 132

    for f in range(1, N + 1):
        t_all = (f - 1) / float(N - 1)

        # Crisp smooth ease-out staggered mechanical separation (frames 15..75)
        t_pin    = ease_out_cubic((f - 15.0) / 48.0)
        t_rete   = ease_out_cubic((f - 20.0) / 52.0)
        t_tympan = ease_out_cubic((f - 24.0) / 50.0)
        t_alid   = ease_out_cubic((f - 22.0) / 53.0)
        t_stack  = ease_out_cubic((f - 15.0) / 60.0)
        t_axis   = smootherstep((f - 22.0) / 42.0)

        # Subtle breathing hover during hold (frames 75..132)
        hold_t = max(0.0, (f - 75.0) / float(N - 75))
        breath = 0.025 * math.sin(2.0 * math.pi * hold_t)

        # Keep Mater rotated -48° so ornate scalloped Throne + Ring stay 100% unoccluded on the right!
        o["master"].location = (0.0, 0.0, lerp(0.28, 0.62, t_stack) + breath)
        o["master"].rotation_euler = (0.0, 0.0, math.radians(-48.0 + 3.5 * math.sin(math.pi * hold_t)))
        o["master"].keyframe_insert("location", frame=f)
        o["master"].keyframe_insert("rotation_euler", frame=f)

        # 1. Back Sighting Alidade drops cleanly below Mater, flipping smoothly so BOTH pierced pinhole vanes shine!
        alid_z = lerp(-0.122, -1.04, t_alid)
        alid_rx = lerp(math.pi, 0.0, smootherstep((f - 30.0) / 38.0))
        alid_rz = lerp(math.radians(32.0), math.radians(78.0), t_alid)
        o["alidade"].location = (0.0, 0.0, alid_z)
        o["alidade"].rotation_euler = (alid_rx, 0.0, alid_rz)
        o["alidade"].keyframe_insert("location", frame=f)
        o["alidade"].keyframe_insert("rotation_euler", frame=f)

        # 2. Mater stays anchored cleanly at local Z = 0
        o["mater"].location = (0.0, 0.0, 0.0)
        o["mater"].keyframe_insert("location", frame=f)

        # 3. Tympan floats smoothly upward above Mater
        o["tympan"].location = (0.0, 0.0, lerp(0.0, 0.54, t_tympan))
        o["tympan"].keyframe_insert("location", frame=f)

        # 4. Rete floats above Tympan AND executes a graceful 25° clockwise spin!
        o["rete"].location = (0.0, 0.0, lerp(0.0, 1.08, t_rete))
        o["rete"].rotation_euler = (0.0, 0.0, math.radians(lerp(18.0, -7.0, t_rete)))
        o["rete"].keyframe_insert("location", frame=f)
        o["rete"].keyframe_insert("rotation_euler", frame=f)

        # 5. Horse-Pin pops cleanly to apex
        o["pin"].location = (0.0, 0.0, lerp(-0.020, 1.58, t_pin))
        o["pin"].rotation_euler = (0.0, 0.0, math.radians(lerp(28.0, 65.0, t_pin)))
        o["pin"].keyframe_insert("location", frame=f)
        o["pin"].keyframe_insert("rotation_euler", frame=f)

        # Dotted coral vertical centerline scales in smoothly as layers separate
        sc_z = max(0.01, t_axis)
        o["axis_guide"].scale = (1.0, 1.0, sc_z)
        o["axis_guide"].keyframe_insert("scale", frame=f)

        # Subtle camera pull-back & gentle breathing drift so all 5 layers stay luxuriously framed
        cam_loc = vlerp(Vector((4.25, -7.20, 4.65)), Vector((4.95, -8.35, 5.05)), t_stack)
        cam_loc += Vector((0.28 * math.sin(math.pi * hold_t), 0.0, 0.14 * math.sin(2.0 * math.pi * hold_t)))
        cam_tgt = vlerp(Vector((0.14, 0.08, 0.42)), Vector((0.18, 0.08, 0.84)), t_stack)
        aim_camera(cam, cam_loc, cam_tgt, lerp(60.0, 56.0, t_stack))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    render_beat_frames(scene, "beat02", N, "beat02_exploded_stack.mp4", "beat02_contact_sheet.png", preview_only)


# ===========================================================================
# BEAT 03: Tympan & Rete Precision Close-Up (8.5s / 204 frames @ 24fps)
# ===========================================================================
def run_beat03(samples=24, preview_only=False):
    scene, o = load_clean_scene(samples=samples, use_rt=False)
    scene.world = bpy.data.worlds["World_Sunlit_Editorial"]
    scene.view_settings.exposure = 0.14
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", True)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", False)

    for k in ("mater", "tympan", "rete", "alidade", "pin"):
        set_hierarchy_vis(o[k], True)
        o[k].location = (0.0, 0.0, 0.0)
        o[k].rotation_euler = (0.0, 0.0, 0.0)

    o["alidade"].location = (0.0, 0.0, -0.122)
    o["alidade"].rotation_euler = (math.pi, 0.0, math.radians(32.0))
    o["pin"].location = (0.0, 0.0, -0.020)
    o["pin"].rotation_euler = (0.0, 0.0, math.radians(28.0))
    o["master"].location = (0.0, 0.0, 0.0)
    o["master"].rotation_euler = (0.0, 0.0, 0.0)

    cam = o["cam_hero"]
    scene.camera = cam
    N = 204

    for f in range(1, N + 1):
        # Phase A (F01..F96 = 4.0s): Smooth macro glide across the Aleppo 36.2°N Tympan stereographic arcs!
        # Phase B (F97..F204 = 4.5s): Smooth tilt-up & pullback onto pierced Rete rotating clockwise ~45°!
        t_a = smootherstep((f - 1.0) / 95.0)
        t_b = smootherstep((f - 96.0) / 108.0)

        # Keep Rete gently hovering slightly higher during first 2.5s so Aleppo Tympan grid shines wide open,
        # then smoothly seats back down onto the Tympan right as Phase B begins and spins 45° clockwise!
        t_seat = smootherstep((f - 62.0) / 36.0)
        o["rete"].location = (0.0, 0.0, lerp(0.55, 0.0, t_seat))
        o["pin"].location  = (0.0, 0.0, lerp(0.75, -0.020, t_seat))
        o["rete"].rotation_euler = (0.0, 0.0, math.radians(lerp(-10.0, -56.0, smootherstep((f - 78.0) / 126.0))))
        o["rete"].keyframe_insert("location", frame=f)
        o["rete"].keyframe_insert("rotation_euler", frame=f)
        o["pin"].keyframe_insert("location", frame=f)

        # Gentle sun-key sweep so champagne-brass pointers & coral star jewels glint warmly as Rete turns!
        o["sun"].rotation_euler = (
            math.radians(lerp(28.0, 34.0, t_b)),
            math.radians(lerp(18.0, 32.0, t_b)),
            math.radians(lerp(-28.0, -12.0, t_b)),
        )
        o["sun"].keyframe_insert("rotation_euler", frame=f)

        # Two-stage smooth camera path:
        #   Start (F01): Macro glide left-to-right close over Aleppo almucantars & zenith
        #   Mid   (F96): Centered macro looking down at Tympan as Rete settles into place
        #   End   (F204): Hero 3/4 view framing full spinning Rete + 20 real star pointers + ecliptic!
        if f <= 96:
            cam_loc = vlerp(Vector((-0.42, -1.62, 2.28)), Vector((0.32, -1.58, 2.55)), t_a)
            cam_tgt = vlerp(Vector((-0.08,  0.34, 0.00)), Vector((0.02,  0.18, 0.02)), t_a)
            lens = lerp(68.0, 64.0, t_a)
        else:
            cam_loc = vlerp(Vector((0.32, -1.58, 2.55)), Vector((0.28, -2.25, 4.45)), t_b)
            cam_tgt = vlerp(Vector((0.02,  0.18, 0.02)), Vector((0.00,  0.04, 0.02)), t_b)
            lens = lerp(64.0, 58.0, t_b)

        aim_camera(cam, cam_loc, cam_tgt, lens)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    render_beat_frames(scene, "beat03", N, "beat03_tympan_rete_precision.mp4", "beat03_contact_sheet.png", preview_only)


# ===========================================================================
# BEAT 07: Map of the Heavens Portal Climax (7.0s / 168 frames @ 24fps)
# ===========================================================================
def run_beat07(samples=24, preview_only=False):
    scene, o = load_clean_scene(samples=samples, use_rt=False)
    scene.world = get_or_build_portal_world()
    scene.view_settings.exposure = 0.25
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", False)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", True)

    # Hide solid backplates — keep ONLY the openwork Rete + outer engraved 72-tick Portal Bezel framing the star vault!
    for k in ("mater", "tympan", "alidade", "pin"):
        set_hierarchy_vis(o[k], False)
    set_hierarchy_vis(o["rete"], True)
    o["rete"].location = (0.0, 0.0, 0.0)

    # Unparent the 4 foreground corner paper-craft clouds cleanly (Heavens_Vault_Root is at origin, so local==world!)
    bpy.context.view_layer.update()
    corner_clouds = [obj for obj in bpy.data.collections["04_Heavens_Vault"].objects if obj.name.startswith("Portal_Corner_")]
    corner_base = {}
    for c in corner_clouds:
        loc_orig = c.location.copy()
        rot_orig = c.rotation_euler.copy()
        scl_orig = c.scale.copy()
        c.parent = None
        c.location = loc_orig
        c.rotation_euler = rot_orig
        c.scale = scl_orig
        corner_base[c.name] = loc_orig.copy()

    # Warm champagne brass front/rim boost against deep teal star dome
    o["sun"].data.energy = 2.7
    o["fill"].data.energy = 320.0
    o["rim"].data.energy = 360.0

    # Grab star emission nodes for delicate organic star twinkle!
    em_gold = None
    em_white = None
    for mat_name, target in [("Mat_star_gold", "gold"), ("Mat_star_white", "white")]:
        m = bpy.data.materials.get(mat_name)
        if m and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "EMISSION":
                    if target == "gold":
                        em_gold = n.inputs["Strength"]
                    else:
                        em_white = n.inputs["Strength"]

    cam = o["cam_portal"]
    scene.camera = cam
    N = 168

    for f in range(1, N + 1):
        t = (f - 1) / float(N - 1)
        ts = smootherstep(t)

        # Openwork Rete spins smoothly clockwise 42° while gently expanding like a golden celestial iris!
        o["master"].location = (0.0, 0.0, 0.0)
        o["master"].rotation_euler = (
            math.radians(lerp(8.5, 2.0, ts)),
            math.radians(lerp(-5.0, 2.5, ts)),
            0.0,
        )
        sc = lerp(1.00, 1.05, ts)
        o["master"].scale = (sc, sc, sc)
        o["master"].keyframe_insert("rotation_euler", frame=f)
        o["master"].keyframe_insert("scale", frame=f)

        o["rete"].rotation_euler = (0.0, 0.0, math.radians(lerp(18.0, -26.0, ts)))
        o["rete"].keyframe_insert("rotation_euler", frame=f)

        # Real HYG star vault + 831 constellation vectors drift live in sidereal motion!
        o["heavens_root"].rotation_euler = (
            math.radians(lerp(0.0, 2.8, ts)),
            math.radians(lerp(0.0, -3.2, ts)),
            math.radians(lerp(0.0, -6.5, ts)),
        )
        o["heavens_root"].keyframe_insert("rotation_euler", frame=f)

        # Corner paper-craft clouds softly part slightly outward as the celestial portal opens!
        for c in corner_clouds:
            b = corner_base[c.name]
            dx = 0.20 * ts * (1.0 if b.x > 0 else -1.0)
            dy = 0.14 * ts * (1.0 if b.y > 0 else -1.0)
            c.location = (b.x + dx, b.y + dy, b.z)
            c.keyframe_insert("location", frame=f)

        # Subtle warm celestial star twinkle
        if em_gold is not None:
            em_gold.default_value = 6.4 + 1.2 * math.sin(2.0 * math.pi * t * 3.0)
            em_gold.keyframe_insert("default_value", frame=f)
        if em_white is not None:
            em_white.default_value = 5.4 + 0.9 * math.cos(2.0 * math.pi * t * 2.5)
            em_white.keyframe_insert("default_value", frame=f)

        # Smooth slow push-in toward the glowing Map of the Heavens vault keeping full bezel cleanly framed!
        cam_loc = vlerp(Vector((0.0, -0.78, 5.68)), Vector((0.0, -0.50, 5.05)), ts)
        cam_tgt = vlerp(Vector((0.0,  0.02, 0.00)), Vector((0.0,  0.00, 0.00)), ts)
        aim_camera(cam, cam_loc, cam_tgt, lerp(44.0, 42.5, ts))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    render_beat_frames(scene, "beat07", N, "beat07_heavens_portal.mp4", "beat07_contact_sheet.png", preview_only)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--beat", default="all", choices=["beat01", "beat02", "beat03", "beat07", "all"])
    p.add_argument("--preview-only", action="store_true")
    p.add_argument("--samples", type=int, default=24)
    return p.parse_args(argv)


def main():
    args = parse_args()
    t0 = time.time()
    beats = ["beat01", "beat02", "beat03", "beat07"] if args.beat == "all" else [args.beat]
    runners = {
        "beat01": run_beat01,
        "beat02": run_beat02,
        "beat03": run_beat03,
        "beat07": run_beat07,
    }
    for b in beats:
        runners[b](samples=args.samples, preview_only=args.preview_only)
    print(f"[ALL DONE] beats={beats} preview_only={args.preview_only} elapsed={time.time()-t0:.1f}s")


if __name__ == "__main__":
    main()
