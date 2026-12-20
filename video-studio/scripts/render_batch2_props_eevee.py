#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 2 Precision Blender 5.3 EEVEE Astronomical Props
Renders 5 ultra-crisp, museum-grade 9:16 (1080x1920 @ 24fps) precision Blender EEVEE hero props:
  1. Ep 09: Babylon 7-Tier Planetary Ziggurat Rings + 12-House Brass Zodiac Wheel
  2. Ep 10: HISTORICALLY ACCURATE Carved Louvre Dendera Zodiac Sandstone Relief + Ahsoka Laser Constellation Overlays
  3. Ep 11: Caroline Herschel Machined Brass Comet Sweeper + 8 Parabolic Luminous Comet Orbits
  4. Ep 12: Wobbling 23.4° Earth Axial Precession Top + 25,772-Year Golden Cone
  5. Ep 14: Cecilia Payne Optical Crystal Spectrograph Prism + Hydrogen Balmer Emission Spectrum (H-alpha/beta/gamma)

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch2_props_eevee.py -- --only ep10
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_ROOT = REPO_ROOT / "video-studio"
FONT_EB = REPO_ROOT / "output" / "heavens-variants" / "design-a" / "assets" / "fonts" / "EBGaramond.ttf"
VENV_PY = REPO_ROOT / "output" / "vintage-relief-blends" / "_venv" / "bin" / "python"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 12
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.0
    return scene


def point_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def add_edge_split(obj, deg=35.0):
    bpy.context.view_layer.objects.active = obj
    for p in obj.data.polygons:
        p.use_smooth = True
    mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
    mod.use_edge_angle = True
    mod.split_angle = math.radians(deg)


def make_pbr_mat(name, color, metallic=0.0, roughness=0.35, coat=0.0, emission=None, emit_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_laser_mat(name, color, strength=5.0, alpha=0.92):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1.0)
    em.inputs["Strength"].default_value = strength
    # Drive opacity automatically from emission strength so strength=0 is 100% INVISIBLE (never black rings!)
    str_val = nt.nodes.new("ShaderNodeValue")
    str_val.outputs[0].default_value = strength
    alpha_map = nt.nodes.new("ShaderNodeMapRange")
    alpha_map.clamp = True
    alpha_map.inputs["From Min"].default_value = 0.0
    alpha_map.inputs["From Max"].default_value = 1.2
    alpha_map.inputs["To Min"].default_value = 0.0
    alpha_map.inputs["To Max"].default_value = alpha
    nt.links.new(str_val.outputs[0], em.inputs["Strength"])
    nt.links.new(str_val.outputs[0], alpha_map.inputs["Value"])
    nt.links.new(alpha_map.outputs["Result"], mix.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], mix.inputs[1])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat, str_val


def setup_world(scene, color=(0.04, 0.07, 0.12), strength=0.7):
    w = bpy.data.worlds.new("PropWorld")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (*color, 1.0)
    bg.inputs[1].default_value = strength
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_area_light(scene, name, loc, target, energy, color=(1.0, 0.94, 0.85), size=3.5, shadow=True):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.color = color
    ld.size = size
    ld.use_shadow = shadow
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.location = Vector(loc)
    point_at(lo, target)
    return lo


def render_png_seq_to_mp4(scene, tmp_dir: Path, out_mp4: Path, qa_png: Path, start_f: int, end_f: int):
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    scene.frame_start = start_f
    scene.frame_end = end_f
    scene.render.filepath = str(tmp_dir / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    print(f"Rendered {end_f - start_f + 1} frames in {time.time()-t0:.1f}s -> {out_mp4.name}", flush=True)

    mid = (start_f + end_f) // 2
    mid_png = tmp_dir / f"frame_{mid:04d}.png"
    if mid_png.exists():
        qa_png.parent.mkdir(parents=True, exist_ok=True)
        qa_png.write_bytes(mid_png.read_bytes())

    cmd = [
        "/opt/homebrew/bin/ffmpeg", "-y", "-framerate", "24",
        "-start_number", str(start_f),
        "-i", str(tmp_dir / "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
        "-movflags", "+faststart", str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # Clean frame PNGs after encoding
    for p in tmp_dir.glob("frame_*.png"):
        p.unlink()


# ==============================================================================
# EP 09 — BABYLON 7-TIER PLANETARY ZIGGURAT RINGS + 12-HOUSE BRASS ZODIAC WHEEL
# ==============================================================================
def render_ep09_babylon_wheel():
    scene = clear_scene()
    # Rich twilight-indigo sanctuary tabletop so the 7 jewel-toned glazed Babylonian tiers & brass 12-house ring POP!
    setup_world(scene, color=(0.042, 0.072, 0.132), strength=0.80)
    scene.view_settings.exposure = 0.05

    bpy.ops.mesh.primitive_plane_add(size=22.0, location=(0, 0, -0.02))
    bg = bpy.context.active_object
    bg.data.materials.append(make_pbr_mat("ObsidianTable", (0.018, 0.028, 0.048), metallic=0.22, roughness=0.18, coat=0.75))

    mat_brass = make_pbr_mat("Brass", (0.88, 0.68, 0.26), metallic=0.94, roughness=0.18)
    mat_dark_brass = make_pbr_mat("DarkBrass", (0.45, 0.32, 0.14), metallic=0.90, roughness=0.30)

    # 7 Rich Glazed Ceramic Babylonian Planetary Ziggurat Tiers (Saturn->Moon, deep saturated jewel hues)
    tier_specs = [
        ("Saturn",  2.15, 0.22, (0.06, 0.07, 0.10), (0.86, 0.76, 0.48)),  # Obsidian-black
        ("Jupiter", 1.85, 0.22, (0.72, 0.28, 0.10), (1.00, 0.72, 0.36)),  # Burnt terracotta-orange
        ("Mars",    1.56, 0.22, (0.64, 0.10, 0.10), (0.98, 0.28, 0.20)),  # Deep vermilion-red
        ("Sun",     1.28, 0.22, (0.88, 0.62, 0.12), (1.00, 0.80, 0.22)),  # Burnished gold
        ("Venus",   1.02, 0.22, (0.86, 0.78, 0.56), (1.00, 0.90, 0.68)),  # Warm cream-ivory
        ("Mercury", 0.78, 0.22, (0.06, 0.22, 0.56), (0.18, 0.64, 1.00)),  # Royal lapis-lazuli blue
        ("Moon",    0.54, 0.24, (0.76, 0.84, 0.92), (0.85, 0.95, 1.00)),  # Luminous silver-pearl
    ]

    pivot = bpy.data.objects.new("Babylon_Pivot", None)
    scene.collection.objects.link(pivot)

    for idx, (name, rad, h, col, orb_col) in enumerate(tier_specs):
        z = idx * h + h * 0.5
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=rad, depth=h * 0.92, location=(0, 0, z))
        cyl = bpy.context.active_object
        cyl.name = f"Tier_{name}"
        cyl.parent = pivot
        add_edge_split(cyl)
        cyl.data.materials.append(make_pbr_mat(f"Mat_{name}", col, metallic=0.12 if name != "Sun" else 0.78, roughness=0.38, coat=0.35))

        # Brass inlay trim rim around every tier
        bpy.ops.mesh.primitive_torus_add(major_radius=rad + 0.01, minor_radius=0.018, major_segments=72, location=(0, 0, z + h * 0.44))
        rim = bpy.context.active_object
        rim.parent = pivot
        rim.data.materials.append(mat_brass)

        # Orbiting classical wanderer sphere riding on a slender brass track!
        orb_piv = bpy.data.objects.new(f"OrbPivot_{name}", None)
        scene.collection.objects.link(orb_piv)
        orb_piv.parent = pivot
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.075 if name != "Sun" else 0.10, location=(rad - 0.10, 0, z + h * 0.58))
        orb = bpy.context.active_object
        orb.parent = orb_piv
        add_edge_split(orb)
        orb.data.materials.append(make_pbr_mat(f"MatOrb_{name}", orb_col, metallic=0.45, roughness=0.18, emission=orb_col, emit_str=1.6 if name in ("Sun", "Moon") else 0.45))
        ang0 = idx * 52.0
        orb_piv.rotation_euler = (0, 0, math.radians(ang0))
        orb_piv.keyframe_insert("rotation_euler", frame=1)
        orb_piv.rotation_euler = (0, 0, math.radians(ang0 + 130.0 + idx * 25.0))
        orb_piv.keyframe_insert("rotation_euler", frame=120)

    # Outer 12-House Precision Brass Zodiac Ecliptic Ring (30° per house!)
    ring_piv = bpy.data.objects.new("Zodiac_12House_Ring", None)
    scene.collection.objects.link(ring_piv)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.65, minor_radius=0.055, major_segments=96, location=(0, 0, 0.10))
    outer = bpy.context.active_object
    outer.parent = ring_piv
    outer.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_torus_add(major_radius=2.32, minor_radius=0.025, major_segments=96, location=(0, 0, 0.10))
    inner = bpy.context.active_object
    inner.parent = ring_piv
    inner.data.materials.append(mat_dark_brass)

    # 12 Exact 30° Zodiac House Spoke Dividers + glowing house markers
    mat_glow = make_pbr_mat("HouseGlow", (1.0, 0.78, 0.28), metallic=0.6, roughness=0.2, emission=(1.0, 0.72, 0.22), emit_str=2.6)
    for h_idx in range(12):
        ang = math.radians(h_idx * 30.0)
        mx = math.cos(ang) * 2.48
        my = math.sin(ang) * 2.48
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(mx, my, 0.11))
        spoke = bpy.context.active_object
        spoke.scale = (0.34, 0.028, 0.045)
        spoke.rotation_euler = (0, 0, ang)
        spoke.parent = ring_piv
        spoke.data.materials.append(mat_brass)

        # Mid-house star jewel
        ang_mid = math.radians(h_idx * 30.0 + 15.0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.045, location=(math.cos(ang_mid) * 2.48, math.sin(ang_mid) * 2.48, 0.13))
        jewel = bpy.context.active_object
        jewel.parent = ring_piv
        jewel.data.materials.append(mat_glow)

    ring_piv.rotation_euler = (0, 0, 0)
    ring_piv.keyframe_insert("rotation_euler", frame=1)
    ring_piv.rotation_euler = (0, 0, math.radians(-48.0))
    ring_piv.keyframe_insert("rotation_euler", frame=120)

    # Lighting + 9:16 Camera
    add_area_light(scene, "Key", (4.5, -5.0, 6.5), (0, 0, 0.6), 950.0, (1.0, 0.94, 0.82), size=4.5)
    add_area_light(scene, "Fill", (-5.0, -3.0, 4.0), (0, 0, 0.5), 420.0, (0.85, 0.92, 1.0), size=5.0, shadow=False)
    add_area_light(scene, "Rim", (0.0, 5.5, 4.5), (0, 0, 0.8), 550.0, (1.0, 0.82, 0.52), size=3.5, shadow=False)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 42.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.0, -7.8, 6.2))
    point_at(cam, (0, 0, 0.55))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.6, -6.5, 5.1))
    point_at(cam, (0, 0, 0.62))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "09-babylon-sky-temples"
    render_png_seq_to_mp4(scene, ep / "blender" / "tmp_wheel", ep / "blender" / "ep09_blender_babylon_wheel.mp4", ep / "qa" / "ep09_blender_wheel_qa.png", 1, 120)


# ==============================================================================
# EP 10 — HISTORICALLY ACCURATE CARVED LOUVRE DENDERA ZODIAC + AHSOKA LASERS
# ==============================================================================
def render_ep10_dendera_relief():
    # First crop the authentic Louvre Dendera Zodiac cleanly inside its carved circular stone frame using PIL
    ep = STUDIO_ROOT / "episodes" / "10-dendera-zodiac-egypt"
    raw_jpg = ep / "assets" / "dendera_zodiac_louvre_authentic.jpg"
    clean_tex = ep / "assets" / "dendera_zodiac_louvre_clean_square.png"
    bump_tex = ep / "assets" / "dendera_zodiac_louvre_bump.png"

    prep_code = f"""
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
im = Image.open(r"{raw_jpg}").convert("RGB")
w, h = im.size
# Crop out the thin grey museum steel bracket on the far right (x: 0..0.91*w, centered square)
side = int(min(w * 0.905, h * 0.975))
x0 = int(w * 0.008)
y0 = (h - side) // 2
sq = im.crop((x0, y0, x0 + side, y0 + side)).resize((2048, 2048), Image.LANCZOS)
# Enhance warm sandstone clarity gently without distorting historical carvings
sq = ImageEnhance.Contrast(sq).enhance(1.18)
sq = ImageEnhance.Color(sq).enhance(1.12)
sq.save(r"{clean_tex}")
# High-pass relief bump map from actual stone shading
gray = ImageOps.grayscale(sq)
blur = gray.filter(ImageFilter.GaussianBlur(radius=18))
import numpy as np
g = np.asarray(gray, dtype=np.float32)
b = np.asarray(blur, dtype=np.float32)
hp = np.clip(128.0 + (g - b) * 2.2, 0, 255).astype(np.uint8)
Image.fromarray(hp).save(r"{bump_tex}")
print("Prepared authentic Dendera square + bump:", sq.size)
"""
    subprocess.run([str(VENV_PY), "-c", prep_code], check=True)

    scene = clear_scene()
    setup_world(scene, color=(0.035, 0.055, 0.095), strength=0.65)
    scene.view_settings.exposure = 0.05

    # Sculpted circular sandstone ceiling slab carrying the REAL Louvre Dendera Zodiac!
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=2.45, depth=0.22, location=(0, 0, -0.11))
    slab = bpy.context.active_object
    slab.name = "Dendera_Authentic_Stone_Slab"
    add_edge_split(slab, 30.0)

    # Project top face UVs cleanly to [0..1]
    img_col = bpy.data.images.load(str(clean_tex), check_existing=True)
    img_col.colorspace_settings.name = "sRGB"
    img_bmp = bpy.data.images.load(str(bump_tex), check_existing=True)
    img_bmp.colorspace_settings.name = "Non-Color"

    mat = bpy.data.materials.new("Mat_Dendera_Authentic_Sandstone")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    # Object coords [-2.45..+2.45] -> UV [0..1]
    mp.inputs["Location"].default_value = (0.5, 0.5, 0.0)
    mp.inputs["Scale"].default_value = (1.0 / 4.90, 1.0 / 4.90, 1.0)
    tcol = nt.nodes.new("ShaderNodeTexImage")
    tcol.image = img_col
    tbmp = nt.nodes.new("ShaderNodeTexImage")
    tbmp.image = img_bmp
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.65
    bump.inputs["Distance"].default_value = 0.035

    bsdf.inputs["Roughness"].default_value = 0.72
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tcol.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tbmp.inputs["Vector"])
    nt.links.new(tcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tbmp.outputs["Color"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    slab.data.materials.append(mat)

    # Outer carved bronze/sandstone bezel ring (smooth shaded!)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.48, minor_radius=0.07, major_segments=128, location=(0, 0, 0.01))
    bezel = bpy.context.active_object
    add_edge_split(bezel, 45.0)
    bezel.data.materials.append(make_pbr_mat("TempleBronze", (0.58, 0.44, 0.24), metallic=0.82, roughness=0.32))

    # Enable real Blender 5.3 Compositor FOG_GLOW bloom so Dendera rings radiate true Ahsoka holographic laser light!
    scene.render.use_compositing = True
    try:
        ng = bpy.data.node_groups.new("Dendera_Laser_Glow_Comp", "CompositorNodeTree")
        scene.compositing_node_group = ng
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        rl = ng.nodes.new("CompositorNodeRLayers")
        gl = ng.nodes.new("CompositorNodeGlare")
        if hasattr(gl, "glare_type"):
            gl.glare_type = "FOG_GLOW"
        for inp in gl.inputs:
            if inp.name == "Threshold":
                inp.default_value = 0.95
            elif inp.name == "Strength":
                inp.default_value = 0.85
            elif inp.name == "Size":
                inp.default_value = 0.72
        go = ng.nodes.new("NodeGroupOutput")
        ng.links.new(rl.outputs["Image"], gl.inputs[0])
        ng.links.new(gl.outputs[0], go.inputs[0])
    except Exception as e:
        print("Compositor glow note:", e)

    # Subtle single outer celestial guide ring (128 smooth segs, zero inner-ring collisions!)
    ring_mat, ring_str = make_laser_mat("Dendera_Laser_Ring", (0.06, 0.78, 0.84), strength=0.0, alpha=0.82)
    for r, z_h in [(1.62, 0.026), (2.34, 0.024)]:
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.009, major_segments=128, location=(0, 0, z_h))
        lr = bpy.context.active_object
        lr.data.materials.append(ring_mat)

    ring_str.outputs[0].default_value = 0.0
    ring_str.outputs[0].keyframe_insert("default_value", frame=1)
    ring_str.outputs[0].default_value = 3.2
    ring_str.outputs[0].keyframe_insert("default_value", frame=30)
    ring_str.outputs[0].default_value = 3.8
    ring_str.outputs[0].keyframe_insert("default_value", frame=144)

    # Archaeologically verified Louvre Dendera carved coordinates (checked on 2x zoom Blender XY grid!):
    # ZERO ring collisions! Distinct warm/jewel laser colors with genuine compositor bloom!
    # Leo (walking lion on serpent): (-0.58, -0.84), r=0.25
    # Taurus (charging bull facing left): (+0.56, +0.46), r=0.25
    # Libra (hanging balance scales + Harpocrates disc): (-0.41, -0.39), r=0.19
    # Pisces (twin fishes joined to square water pool): (-0.14, +0.76), r=0.24
    zodiac_spots = [
        ("Leo",    (-0.58, -0.84, 0.045), 0.25, 34, 62, (1.00, 0.62, 0.08)),  # Radiant Solar Gold
        ("Taurus", ( 0.56,  0.46, 0.045), 0.25, 60, 88, (1.00, 0.44, 0.14)),  # Warm Amber-Coral
        ("Libra",  (-0.41, -0.39, 0.045), 0.19, 86, 114, (0.06, 0.90, 0.72)), # Luminous Turquoise
        ("Pisces", (-0.14,  0.76, 0.045), 0.24, 112, 144, (0.28, 0.64, 1.00)),# Electric Azure-Cyan
    ]
    for zname, pos, rad, f_on, f_off, col in zodiac_spots:
        zmat, zstr = make_laser_mat(f"Dendera_HL_{zname}", col, strength=0.0, alpha=0.96)
        bpy.ops.mesh.primitive_torus_add(major_radius=rad, minor_radius=0.015, major_segments=96, location=pos)
        hl = bpy.context.active_object
        hl.data.materials.append(zmat)
        zstr.outputs[0].default_value = 0.0
        zstr.outputs[0].keyframe_insert("default_value", frame=max(1, f_on - 6))
        zstr.outputs[0].default_value = 9.5
        zstr.outputs[0].keyframe_insert("default_value", frame=f_on)
        zstr.outputs[0].default_value = 8.5
        zstr.outputs[0].keyframe_insert("default_value", frame=f_off)
        zstr.outputs[0].default_value = 3.2
        zstr.outputs[0].keyframe_insert("default_value", frame=min(144, f_off + 8))

    # Warm raking Egyptian temple torchlight so EVERY carved bas-relief figure casts genuine crisp relief shadows!
    add_area_light(scene, "RakingTorchL", (-5.2, -3.5, 2.2), (0, 0, 0.0), 1400.0, (1.0, 0.82, 0.54), size=2.2)
    add_area_light(scene, "CoolSanctuaryFill", (4.5, 3.0, 4.8), (0, 0, 0.0), 320.0, (0.55, 0.78, 0.96), size=5.0, shadow=False)

    # Slow dramatic orbital camera glide across the authentic carved ceiling medallion
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 45.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.85, -3.25, 6.20))
    point_at(cam, (0.0, -0.05, 0.0))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.75, -1.65, 5.45))
    point_at(cam, (-0.10, 0.05, 0.0))
    cam.keyframe_insert("location", frame=144)
    cam.keyframe_insert("rotation_euler", frame=144)

    render_png_seq_to_mp4(scene, ep / "blender" / "tmp_dendera", ep / "blender" / "ep10_blender_dendera_relief.mp4", ep / "qa" / "ep10_blender_dendera_qa.png", 1, 144)


# ==============================================================================
# EP 11 — CAROLINE HERSCHEL BRASS COMET SWEEPER + 8 LUMINOUS COMET ORBITS
# ==============================================================================
def render_ep11_herschel_comets():
    scene = clear_scene()
    setup_world(scene, color=(0.045, 0.078, 0.138), strength=0.90)
    scene.view_settings.exposure = 0.05

    mat_brass = make_pbr_mat("Brass", (0.86, 0.68, 0.30), metallic=0.92, roughness=0.20)
    mat_mahog = make_pbr_mat("Mahogany", (0.28, 0.13, 0.07), metallic=0.05, roughness=0.35, coat=0.4)
    mat_sun = make_pbr_mat("Sun", (1.0, 0.80, 0.32), metallic=0.0, roughness=0.2, emission=(1.0, 0.72, 0.22), emit_str=5.5)

    # Golden solar heart at focal point
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.28, location=(0, 0, 0.8))
    sun = bpy.context.active_object
    sun.data.materials.append(mat_sun)

    # 8 Luminous Parabolic/Elliptical Comet Orbits discovered by Caroline Herschel (1786-1797)!
    orbit_mat, _ = make_laser_mat("CometTrack", (0.14, 0.82, 1.0), strength=3.4, alpha=0.72)
    comet_mat = make_pbr_mat("CometHead", (0.85, 0.96, 1.0), emission=(0.42, 0.90, 1.0), emit_str=7.5)

    for i in range(8):
        inc = math.radians(18.0 + (i % 4) * 18.0) * (1 if i % 2 == 0 else -1)
        yaw = math.radians(i * 45.0)
        rx = 1.65 + (i % 3) * 0.42
        ry = 0.95 + (i % 2) * 0.25

        curve_d = bpy.data.curves.new(f"CometOrbit_{i}", type="CURVE")
        curve_d.dimensions = "3D"
        curve_d.bevel_depth = 0.011
        sp = curve_d.splines.new("POLY")
        n_pts = 64
        sp.points.add(n_pts - 1)
        pts = []
        for k in range(n_pts):
            t = (k / (n_pts - 1)) * 2.0 * math.pi
            p = Vector((math.cos(t) * rx + rx * 0.55, math.sin(t) * ry, 0.0))
            p.rotate(Euler((inc, 0.0, yaw), "XYZ"))
            p += Vector((0, 0, 0.8))
            sp.points[k].co = (p.x, p.y, p.z, 1.0)
            pts.append(p)
        sp.use_cyclic_u = True
        cobj = bpy.data.objects.new(f"CometOrbit_{i}", curve_d)
        scene.collection.objects.link(cobj)
        cobj.data.materials.append(orbit_mat)

        # Animated glowing comet gliding along its exact orbit!
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.055, location=pts[0])
        com = bpy.context.active_object
        com.data.materials.append(comet_mat)
        for kf in range(0, 121, 10):
            idx = int(((kf / 120.0) * 0.55 + i * 0.11) * n_pts) % n_pts
            com.location = pts[idx]
            com.keyframe_insert("location", frame=max(1, kf))

    # Foreground precision brass Newtonian Comet-Sweeper Telescope angled up toward the 8 comet arcs!
    scope_piv = bpy.data.objects.new("ScopePivot", None)
    scene.collection.objects.link(scope_piv)
    scope_piv.location = Vector((-0.65, -2.15, -0.55))

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.14, depth=1.85, location=(0, 0, 0))
    tube = bpy.context.active_object
    tube.parent = scope_piv
    add_edge_split(tube)
    tube.data.materials.append(mat_mahog)

    for z_off in (-0.88, -0.25, 0.40, 0.88):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.148, minor_radius=0.022, major_segments=48, location=(0, 0, z_off))
        band = bpy.context.active_object
        band.parent = scope_piv
        band.data.materials.append(mat_brass)

    scope_piv.rotation_euler = (math.radians(-52), 0, math.radians(-22))
    scope_piv.keyframe_insert("rotation_euler", frame=1)
    scope_piv.rotation_euler = (math.radians(-44), 0, math.radians(-10))
    scope_piv.keyframe_insert("rotation_euler", frame=120)

    add_area_light(scene, "Key", (3.5, -4.5, 4.5), (0, 0, 0.5), 750.0, (1.0, 0.88, 0.68), size=3.5)
    add_area_light(scene, "CyanRim", (-4.0, 3.0, 3.5), (0, 0, 0.8), 620.0, (0.35, 0.82, 1.0), size=4.0, shadow=False)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 34.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.35, -6.4, 2.3))
    point_at(cam, (0.0, 0.0, 0.65))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((-0.45, -5.5, 2.8))
    point_at(cam, (0.0, 0.0, 0.72))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "11-caroline-herschel-comets"
    render_png_seq_to_mp4(scene, ep / "blender" / "tmp_comets", ep / "blender" / "ep11_blender_herschel_comets.mp4", ep / "qa" / "ep11_blender_comets_qa.png", 1, 120)


# ==============================================================================
# EP 12 — WOBBLING 23.4° EARTH AXIAL PRECESSION TOP (25,772-YEAR CYCLE)
# ==============================================================================
def render_ep12_earth_precession():
    scene = clear_scene()
    setup_world(scene, color=(0.042, 0.072, 0.130), strength=0.85)
    scene.view_settings.exposure = 0.05

    mat_brass = make_pbr_mat("Brass", (0.88, 0.68, 0.28), metallic=0.92, roughness=0.20)
    mat_teal = make_pbr_mat("ArchivalEarth", (0.14, 0.42, 0.52), metallic=0.18, roughness=0.32, coat=0.45)
    mat_gold_laser, _ = make_laser_mat("PrecessionLaser", (1.0, 0.66, 0.12), strength=5.0, alpha=0.94)
    mat_cyan_laser, _ = make_laser_mat("ZodiacRingLaser", (0.14, 0.78, 1.0), strength=3.2, alpha=0.78)

    # Outer ecliptic zodiac ring (stationary reference plane)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.25, minor_radius=0.032, major_segments=96, location=(0, 0, 0))
    ecl = bpy.context.active_object
    ecl.data.materials.append(mat_brass)

    # Glowing 25,772-year precession circle high above the North Pole (radius = 2.0 * sin(23.4°))
    r_prec = 2.05 * math.sin(math.radians(23.4))
    z_prec = 2.05 * math.cos(math.radians(23.4))
    bpy.ops.mesh.primitive_torus_add(major_radius=r_prec, minor_radius=0.022, major_segments=72, location=(0, 0, z_prec))
    prec_circle = bpy.context.active_object
    prec_circle.data.materials.append(mat_gold_laser)

    # Precession wobble pivot (rotates around world Z to show the 25,772-yr wobble!)
    wobble_piv = bpy.data.objects.new("Precession_Wobble_Pivot", None)
    scene.collection.objects.link(wobble_piv)

    # Tilted 23.4° axial holder
    tilt_piv = bpy.data.objects.new("Earth_Tilt_23_4", None)
    scene.collection.objects.link(tilt_piv)
    tilt_piv.parent = wobble_piv
    tilt_piv.rotation_euler = (math.radians(23.4), 0.0, 0.0)

    # Spinning archival teal-and-brass Earth globe
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.92, location=(0, 0, 0))
    earth = bpy.context.active_object
    earth.parent = tilt_piv
    add_edge_split(earth)
    earth.data.materials.append(mat_teal)

    # Brass latitude/longitude meridian bands around Earth so spin is unmistakable!
    for idx in range(4):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.935, minor_radius=0.014, major_segments=64, location=(0, 0, 0))
        mer = bpy.context.active_object
        mer.parent = earth
        mer.rotation_euler = (math.radians(90), 0, math.radians(idx * 45))
        mer.data.materials.append(mat_brass)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.94, minor_radius=0.020, major_segments=64, location=(0, 0, 0))
    eq = bpy.context.active_object
    eq.parent = earth
    eq.data.materials.append(mat_cyan_laser)

    # Golden North Axis Laser Pointer sweeping cleanly along the 25,772-year precession ring!
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.024, depth=4.15, location=(0, 0, 0))
    axis = bpy.context.active_object
    axis.parent = tilt_piv
    axis.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.075, location=(0, 0, 2.05))
    tip = bpy.context.active_object
    tip.parent = tilt_piv
    tip.data.materials.append(make_pbr_mat("TipGlow", (1.0, 0.85, 0.38), emission=(1.0, 0.72, 0.16), emit_str=7.5))

    # Animate rapid Earth daily spin + smooth majestic 360° precession wobble!
    earth.rotation_euler = (0, 0, 0)
    earth.keyframe_insert("rotation_euler", frame=1)
    earth.rotation_euler = (0, 0, math.radians(720.0))
    earth.keyframe_insert("rotation_euler", frame=132)

    wobble_piv.rotation_euler = (0, 0, 0)
    wobble_piv.keyframe_insert("rotation_euler", frame=1)
    wobble_piv.rotation_euler = (0, 0, math.radians(-360.0))
    wobble_piv.keyframe_insert("rotation_euler", frame=132)

    add_area_light(scene, "Key", (4.0, -5.0, 5.0), (0, 0, 0.4), 950.0, (1.0, 0.90, 0.72), size=4.0)
    add_area_light(scene, "CyanRim", (-4.5, 2.5, 3.5), (0, 0, 0.5), 550.0, (0.30, 0.78, 1.0), size=4.0, shadow=False)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 38.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.0, -6.5, 2.9))
    point_at(cam, (0, 0, 0.45))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.8, -5.8, 3.4))
    point_at(cam, (0, 0, 0.55))
    cam.keyframe_insert("location", frame=132)
    cam.keyframe_insert("rotation_euler", frame=132)

    ep = STUDIO_ROOT / "episodes" / "12-zodiac-precession-sky"
    render_png_seq_to_mp4(scene, ep / "blender" / "tmp_prec", ep / "blender" / "ep12_blender_earth_precession.mp4", ep / "qa" / "ep12_blender_precession_qa.png", 1, 132)


# ==============================================================================
# EP 14 — CECILIA PAYNE CRYSTAL SPECTROGRAPH PRISM + HYDROGEN BALMER SPECTRUM
# ==============================================================================
def render_ep14_hydrogen_prism():
    scene = clear_scene()
    setup_world(scene, color=(0.040, 0.065, 0.115), strength=0.80)
    scene.view_settings.exposure = 0.05

    # Dark walnut archival laboratory desk surface
    bpy.ops.mesh.primitive_plane_add(size=18.0, location=(0, 0, 0.0))
    desk = bpy.context.active_object
    desk.data.materials.append(make_pbr_mat("WalnutDesk", (0.10, 0.06, 0.04), metallic=0.08, roughness=0.22, coat=0.6))

    mat_brass = make_pbr_mat("Brass", (0.86, 0.68, 0.28), metallic=0.92, roughness=0.20)

    # Optical crystal glass triangular prism on a brass pedestal
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.68, depth=0.12, location=(0, 0, 0.06))
    ped = bpy.context.active_object
    ped.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_cylinder_add(vertices=3, radius=0.62, depth=1.55, location=(0, 0, 0.92))
    prism = bpy.context.active_object
    prism.rotation_euler = (0, 0, math.radians(15.0))
    add_edge_split(prism, 20.0)
    pmat = make_pbr_mat("OpticalCrystal", (0.92, 0.97, 1.0), metallic=0.05, roughness=0.04, coat=1.0, emission=(0.55, 0.78, 0.96), emit_str=0.35)
    prism.data.materials.append(pmat)

    # Incoming warm golden-white starlight beam entering the prism from left
    beam_in_mat, _ = make_laser_mat("StarlightIn", (1.0, 0.92, 0.74), strength=6.5, alpha=0.92)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-2.35, -0.15, 0.95))
    bin_obj = bpy.context.active_object
    bin_obj.scale = (3.8, 0.04, 0.24)
    bin_obj.rotation_euler = (0, 0, math.radians(-8.0))
    bin_obj.data.materials.append(beam_in_mat)

    # Physically dispersed Hydrogen Balmer Series spectral rays exiting right + glowing barcode lines!
    # H-alpha (656nm ruby red), H-beta (486nm bright cyan), H-gamma (434nm indigo-blue), H-delta (410nm violet)
    balmer = [
        ("H_alpha", (1.00, 0.16, 0.26), -14.0, 6.2),
        ("He_D3",   (1.00, 0.76, 0.14), -20.0, 4.4),
        ("H_beta",  (0.08, 0.86, 1.00), -27.0, 6.2),
        ("H_gamma", (0.28, 0.42, 1.00), -34.0, 5.4),
        ("H_delta", (0.62, 0.24, 1.00), -40.0, 4.8),
    ]
    for idx, (bname, bcol, ang_deg, str_v) in enumerate(balmer):
        bmat, bstr = make_laser_mat(f"Ray_{bname}", bcol, strength=0.0, alpha=0.92)
        ang = math.radians(ang_deg)
        length = 3.6
        cx = 0.25 + math.cos(ang) * (length * 0.5)
        cy = 0.0 + math.sin(ang) * (length * 0.5)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, 0.95))
        ray = bpy.context.active_object
        ray.scale = (length, 0.025, 0.22)
        ray.rotation_euler = (0, 0, ang)
        ray.data.materials.append(bmat)

        # Sequential bloom reveal of the Hydrogen & Helium barcode (invisible until lit!)
        f0 = 12 + idx * 10
        bstr.outputs[0].default_value = 0.0
        bstr.outputs[0].keyframe_insert("default_value", frame=max(1, f0 - 6))
        bstr.outputs[0].default_value = str_v
        bstr.outputs[0].keyframe_insert("default_value", frame=f0 + 8)
        bstr.outputs[0].default_value = str_v * 1.15
        bstr.outputs[0].keyframe_insert("default_value", frame=120)

    # Gentle prism rotation catching light
    prism.rotation_euler = (0, 0, math.radians(12.0))
    prism.keyframe_insert("rotation_euler", frame=1)
    prism.rotation_euler = (0, 0, math.radians(22.0))
    prism.keyframe_insert("rotation_euler", frame=120)

    add_area_light(scene, "WarmKey", (-3.5, -4.0, 4.5), (0, 0, 0.8), 650.0, (1.0, 0.90, 0.74), size=3.5)
    add_area_light(scene, "CoolRim", (3.5, 3.0, 3.5), (0, 0, 0.8), 420.0, (0.45, 0.78, 1.0), size=4.0, shadow=False)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 36.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.35, -5.2, 3.2))
    point_at(cam, (0.55, -0.35, 0.85))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.25, -4.4, 2.7))
    point_at(cam, (0.75, -0.45, 0.88))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "14-cecilia-payne-starlight"
    render_png_seq_to_mp4(scene, ep / "blender" / "tmp_prism", ep / "blender" / "ep14_blender_hydrogen_prism.mp4", ep / "qa" / "ep14_blender_prism_qa.png", 1, 120)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all", help="ep09,ep10,ep11,ep12,ep14 or all")
    args = ap.parse_args(argv)
    targets = ["ep09", "ep10", "ep11", "ep12", "ep14"] if args.only == "all" else [x.strip() for x in args.only.split(",")]
    runners = {
        "ep09": render_ep09_babylon_wheel,
        "ep10": render_ep10_dendera_relief,
        "ep11": render_ep11_herschel_comets,
        "ep12": render_ep12_earth_precession,
        "ep14": render_ep14_hydrogen_prism,
    }
    for t in targets:
        print(f"=== RENDERING PRECISION PROP {t.upper()} ===", flush=True)
        runners[t]()


if __name__ == "__main__":
    main()
