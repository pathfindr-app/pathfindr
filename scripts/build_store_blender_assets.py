#!/usr/bin/env python3
"""
Pathfindr — Museum-Grade Blender 4.2 Cycles 3D Storefront Asset Builder
=======================================================================
Builds and renders three production storefront deliverables:

1. Esoteric Altar Tarot Scene (1600x1200, Cycles OptiX + OIDN, AgX High Contrast):
   - prints/assets/mockups/tarot-altar-scene-v3.jpg   (empty brass slot for live compositing)
   - prints/assets/mockups/tarot-altar-hero-v3.jpg    (proof render with 22k gold-foil 5x7 card)
   - prints/assets/mockups/tarot-altar-calibration.json (exact world_to_camera_view coords)

2. Sculpted 3D Heavyweight Boxy T-Shirt GLB (Comfort Colors 1717 Size L):
   - prints/assets/models/heavyweight-tee.glb         (< 750 KB, ~16k-22k tris, Three.js Y-up)
   - QA proof render (re-imported GLB front + back):
     C:\\Users\\18082\\.gemini\\antigravity\\brain\\dd6be922-a1c6-41f3-8c29-5d460ed0c3d7\\scratch\\tee_glb_qa.jpg

3. Real Material Cotton Studio Proof (1200x900, Cycles OptiX + OIDN):
   - prints/assets/mockups/tee-real-material-v3.jpg   (close-up 6.1oz ring-spun cotton, double-needle collar & gold ink)

Usage:
  & 'C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe' --background --python scripts/build_store_blender_assets.py
  Optional filter: -- --only altar | tee | material
"""
import json
import math
import os
import random
import sys

import bpy
import bmesh
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
MOCKUP_DIR = os.path.join(ROOT, "prints", "assets", "mockups")
MODEL_DIR = os.path.join(ROOT, "prints", "assets", "models")
V5_DIR = os.path.join(ROOT, "output", "merch-mockups", "tarot-5x7-v1")
QA_DIR = r"C:\Users\18082\.gemini\antigravity\brain\dd6be922-a1c6-41f3-8c29-5d460ed0c3d7\scratch"

FRONT_TEX = os.path.join(V5_DIR, "tarot_5x7_v5_front_goldfoil.png")
FRONT_MASK = os.path.join(V5_DIR, "tarot_5x7_v5_front_FOIL_MASK.png")
BACK_TEX = os.path.join(V5_DIR, "tarot_5x7_v5_back_goldfoil.png")
BACK_MASK = os.path.join(V5_DIR, "tarot_5x7_v5_back_FOIL_MASK.png")

# Exact QPMN 5x7" supplier dimensions in meters
CARD_W = 0.1270      # 127.0 mm (5.00 in)
CARD_H = 0.1778      # 177.8 mm (7.00 in)
CARD_T = 0.00048     # 0.48 mm (400gsm rigid stock)
CORNER_R = 0.0030    # 3.0 mm rounded tarot corner

# Brushed solid brass slotted stand (exact physical meters)
STAND_W = 0.1380     # 138.0 mm wide
STAND_D = 0.0300     # 30.0 mm deep
STAND_H = 0.0200     # 20.0 mm tall
SLOT_DEPTH = 0.0045  # 4.5 mm slot recess


def parse_only_arg():
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1 :]
        if "--only" in extra:
            idx = extra.index("--only")
            if idx + 1 < len(extra):
                return extra[idx + 1].strip().lower()
    return "all"


def reset_cycles_scene(exposure=-0.82, max_bounces=10, transmission_bounces=8):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = max_bounces
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 6
    scene.cycles.transmission_bounces = transmission_bounces
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.volume_bounces = 2
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = True
    scene.cycles.sample_clamp_indirect = 10.0

    prefs = bpy.context.preferences.addons["cycles"].preferences
    configured = False
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpu_found = False
            for d in prefs.devices:
                if d.type == backend:
                    d.use = True
                    gpu_found = True
                else:
                    d.use = False
            if gpu_found:
                configured = True
                print(f"[Blender] Cycles GPU configured: {backend}")
                break
        except Exception as e:
            print(f"[Blender] {backend} init skipped: {e}")
    if not configured:
        scene.cycles.device = "CPU"
        print("[Blender] Falling back to CPU Cycles")

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = exposure
    scene.view_settings.gamma = 1.0
    return scene


def set_smooth(obj, smooth=True):
    if obj.type == "MESH" and obj.data and len(obj.data.polygons) > 0:
        obj.data.polygons.foreach_set("use_smooth", [smooth] * len(obj.data.polygons))
        obj.data.update()


def aim_object_at(obj, target_vec):
    direction = Vector(target_vec) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_still(scene, out_path, res_x, res_y, samples=96, quality=94):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = quality
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Blender] Rendered: {out_path} ({os.path.getsize(out_path)} bytes)")


# =============================================================================
# PART 1: ESOTERIC ALTAR TAROT SCENE
# =============================================================================

def make_altar_world(scene):
    world = bpy.data.worlds.new("EsotericAltarWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.006, 0.005, 0.004, 1.0)
    bg.inputs["Strength"].default_value = 0.05
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_altar_slate_walnut_mat():
    """Dark honed slate / weathered dark walnut altar surface with tactile grain & subtle satin sheen."""
    mat = bpy.data.materials.new("AltarHonedSlate")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (3.0, 18.0, 4.0)

    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 5.5
    n_macro.inputs["Detail"].default_value = 11.0
    n_macro.inputs["Roughness"].default_value = 0.65
    n_macro.inputs["Distortion"].default_value = 0.95

    n_micro = nt.nodes.new("ShaderNodeTexNoise")
    n_micro.inputs["Scale"].default_value = 115.0
    n_micro.inputs["Detail"].default_value = 8.0
    n_micro.inputs["Roughness"].default_value = 0.72

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    ramp_col.color_ramp.elements[0].position = 0.20
    ramp_col.color_ramp.elements[0].color = (0.007, 0.006, 0.005, 1.0)
    e_mid = ramp_col.color_ramp.elements.new(0.54)
    e_mid.color = (0.017, 0.013, 0.010, 1.0)
    ramp_col.color_ramp.elements[-1].position = 0.85
    ramp_col.color_ramp.elements[-1].color = (0.032, 0.024, 0.018, 1.0)

    ramp_rough = nt.nodes.new("ShaderNodeValToRGB")
    ramp_rough.color_ramp.elements[0].position = 0.22
    ramp_rough.color_ramp.elements[0].color = (0.26, 0.26, 0.26, 1.0)
    ramp_rough.color_ramp.elements[1].position = 0.82
    ramp_rough.color_ramp.elements[1].color = (0.56, 0.56, 0.56, 1.0)

    bump_macro = nt.nodes.new("ShaderNodeBump")
    bump_macro.inputs["Strength"].default_value = 0.085
    bump_macro.inputs["Distance"].default_value = 0.0014

    bump_micro = nt.nodes.new("ShaderNodeBump")
    bump_micro.inputs["Strength"].default_value = 0.055
    bump_micro.inputs["Distance"].default_value = 0.0004

    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.09
        bsdf.inputs["Coat Roughness"].default_value = 0.34

    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], n_macro.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n_micro.inputs["Vector"])
    nt.links.new(n_macro.outputs["Fac"], ramp_col.inputs["Fac"])
    nt.links.new(n_macro.outputs["Fac"], ramp_rough.inputs["Fac"])
    nt.links.new(n_macro.outputs["Fac"], bump_macro.inputs["Height"])
    nt.links.new(n_micro.outputs["Fac"], bump_micro.inputs["Height"])
    nt.links.new(bump_macro.outputs["Normal"], bump_micro.inputs["Normal"])

    nt.links.new(ramp_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_rough.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump_micro.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_altar_plaster_wall_mat():
    """Moody dark Venetian lime plaster wall with subtle troweled texture & warm candlelight responsiveness."""
    mat = bpy.data.materials.new("MoodyDarkPlaster")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    n_plaster = nt.nodes.new("ShaderNodeTexNoise")
    n_plaster.inputs["Scale"].default_value = 4.6
    n_plaster.inputs["Detail"].default_value = 10.0
    n_plaster.inputs["Roughness"].default_value = 0.68
    n_plaster.inputs["Distortion"].default_value = 0.45

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 52.0
    n_fine.inputs["Detail"].default_value = 6.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.010, 0.009, 0.008, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.032, 0.026, 0.021, 1.0)

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.25
    ramp_r.color_ramp.elements[0].color = (0.72, 0.72, 0.72, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.80
    ramp_r.color_ramp.elements[1].color = (0.93, 0.93, 0.93, 1.0)

    bump1 = nt.nodes.new("ShaderNodeBump")
    bump1.inputs["Strength"].default_value = 0.10
    bump1.inputs["Distance"].default_value = 0.0025

    bump2 = nt.nodes.new("ShaderNodeBump")
    bump2.inputs["Strength"].default_value = 0.04
    bump2.inputs["Distance"].default_value = 0.0006

    nt.links.new(tc.outputs["Object"], n_plaster.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n_fine.inputs["Vector"])
    nt.links.new(n_plaster.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(n_plaster.outputs["Fac"], ramp_r.inputs["Fac"])
    nt.links.new(n_plaster.outputs["Fac"], bump1.inputs["Height"])
    nt.links.new(n_fine.outputs["Fac"], bump2.inputs["Height"])
    nt.links.new(bump1.outputs["Normal"], bump2.inputs["Normal"])

    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump2.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_brushed_brass_mat(name="BrushedBrassStand"):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (8.0, 240.0, 240.0)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 10.0
    noise.inputs["Detail"].default_value = 8.0

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.22
    ramp_r.color_ramp.elements[0].color = (0.19, 0.19, 0.19, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.80
    ramp_r.color_ramp.elements[1].color = (0.35, 0.35, 0.35, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.03
    bump.inputs["Distance"].default_value = 0.00035

    bsdf.inputs["Base Color"].default_value = (0.72, 0.53, 0.22, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    if "Anisotropic" in bsdf.inputs:
        bsdf.inputs["Anisotropic"].default_value = 0.55

    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp_r.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_hammered_antique_brass_mat():
    mat = bpy.data.materials.new("HammeredAntiqueBrass")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "SMOOTH_F1"
    vor.inputs["Scale"].default_value = 175.0
    vor.inputs["Smoothness"].default_value = 0.32

    patina = nt.nodes.new("ShaderNodeTexNoise")
    patina.inputs["Scale"].default_value = 30.0
    patina.inputs["Detail"].default_value = 8.0

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    ramp_col.color_ramp.elements[0].position = 0.25
    ramp_col.color_ramp.elements[0].color = (0.30, 0.20, 0.09, 1.0)
    ramp_col.color_ramp.elements[1].position = 0.72
    ramp_col.color_ramp.elements[1].color = (0.62, 0.44, 0.17, 1.0)

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.20
    ramp_r.color_ramp.elements[0].color = (0.24, 0.24, 0.24, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.80
    ramp_r.color_ramp.elements[1].color = (0.46, 0.46, 0.46, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.24
    bump.inputs["Distance"].default_value = 0.0014

    bsdf.inputs["Metallic"].default_value = 0.96

    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], patina.inputs["Vector"])
    nt.links.new(patina.outputs["Fac"], ramp_col.inputs["Fac"])
    nt.links.new(patina.outputs["Fac"], ramp_r.inputs["Fac"])
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(ramp_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_quartz_crystal_mat(name="AmethystCrystal", is_amethyst=True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    if is_amethyst:
        ramp_col.color_ramp.elements[0].position = 0.08
        ramp_col.color_ramp.elements[0].color = (0.76, 0.70, 0.84, 1.0)
        e_mid = ramp_col.color_ramp.elements.new(0.45)
        e_mid.color = (0.44, 0.16, 0.66, 1.0)
        ramp_col.color_ramp.elements[-1].position = 0.88
        ramp_col.color_ramp.elements[-1].color = (0.24, 0.06, 0.45, 1.0)
    else:
        ramp_col.color_ramp.elements[0].position = 0.08
        ramp_col.color_ramp.elements[0].color = (0.86, 0.84, 0.80, 1.0)
        ramp_col.color_ramp.elements[1].position = 0.75
        ramp_col.color_ramp.elements[1].color = (0.97, 0.95, 0.91, 1.0)

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.0
    ramp_r.color_ramp.elements[0].color = (0.22, 0.22, 0.22, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.40
    ramp_r.color_ramp.elements[1].color = (0.04, 0.04, 0.04, 1.0)

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.5, 1.5, 85.0)
    striation = nt.nodes.new("ShaderNodeTexNoise")
    striation.inputs["Scale"].default_value = 6.0
    striation.inputs["Detail"].default_value = 5.0

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.045
    bump.inputs["Distance"].default_value = 0.0003

    bsdf.inputs["IOR"].default_value = 1.544
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.92 if is_amethyst else 0.95
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.28
        bsdf.inputs["Coat Roughness"].default_value = 0.03

    nt.links.new(sep.outputs["Z"], ramp_col.inputs["Fac"])
    nt.links.new(sep.outputs["Z"], ramp_r.inputs["Fac"])
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], striation.inputs["Vector"])
    nt.links.new(striation.outputs["Fac"], bump.inputs["Height"])

    nt.links.new(ramp_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_mineral_matrix_mat():
    mat = bpy.data.materials.new("QuartzMatrixRock")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 65.0
    n.inputs["Detail"].default_value = 10.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.04, 0.034, 0.044, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (0.12, 0.10, 0.14, 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.28
    bump.inputs["Distance"].default_value = 0.002
    bsdf.inputs["Roughness"].default_value = 0.82
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_ceramic_incense_mat():
    mat = bpy.data.materials.new("DarkSpeckledStoneware")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 180.0
    n.inputs["Detail"].default_value = 8.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.20
    ramp.color_ramp.elements[0].color = (0.020, 0.018, 0.016, 1.0)
    ramp.color_ramp.elements[1].position = 0.45
    ramp.color_ramp.elements[1].color = (0.082, 0.072, 0.062, 1.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.0007
    bsdf.inputs["Roughness"].default_value = 0.56
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.14
        bsdf.inputs["Coat Roughness"].default_value = 0.30
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_beeswax_mat():
    """Authentic rich golden-honey beeswax taper with warm internal flame translucency (no white blowout!)."""
    mat = bpy.data.materials.new("WarmBeeswaxTaper")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")

    ramp_emit = nt.nodes.new("ShaderNodeValToRGB")
    ramp_emit.color_ramp.elements[0].position = 0.72
    ramp_emit.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_emit.color_ramp.elements[1].position = 0.99
    ramp_emit.color_ramp.elements[1].color = (0.85, 0.34, 0.05, 1.0)

    bsdf.inputs["Base Color"].default_value = (0.44, 0.25, 0.08, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.38
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.65
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.012
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.65

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp_emit.inputs["Fac"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(ramp_emit.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_candle_flame_mat():
    mat = bpy.data.materials.new("CandleFlameGlow")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    ramp_col.color_ramp.elements[0].position = 0.04
    ramp_col.color_ramp.elements[0].color = (0.20, 0.30, 0.95, 1.0)
    e1 = ramp_col.color_ramp.elements.new(0.28)
    e1.color = (1.0, 0.78, 0.32, 1.0)
    ramp_col.color_ramp.elements[-1].position = 0.85
    ramp_col.color_ramp.elements[-1].color = (1.0, 0.34, 0.04, 1.0)

    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 18.0

    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")

    math_fade = nt.nodes.new("ShaderNodeMath")
    math_fade.operation = "SUBTRACT"
    math_fade.inputs[0].default_value = 1.0

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp_col.inputs["Fac"])
    nt.links.new(ramp_col.outputs["Color"], emit.inputs["Color"])
    nt.links.new(lw.outputs["Facing"], math_fade.inputs[1])
    nt.links.new(math_fade.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(emit.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_incense_smoke_mat():
    """Delicate translucent incense smoke curl backlit warmly by candlelight & rim light."""
    mat = bpy.data.materials.new("IncenseSmokeWisp")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")

    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (14.0, 14.0, 5.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.4
    noise.inputs["Detail"].default_value = 5.0
    noise.inputs["Distortion"].default_value = 1.35

    # Horizontal ribbon edge feather (soft along U=0 and U=1)
    ramp_u = nt.nodes.new("ShaderNodeValToRGB")
    ramp_u.color_ramp.elements[0].position = 0.0
    ramp_u.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    eu = ramp_u.color_ramp.elements.new(0.50)
    eu.color = (1.0, 1.0, 1.0, 1.0)
    ramp_u.color_ramp.elements[-1].position = 1.0
    ramp_u.color_ramp.elements[-1].color = (0.0, 0.0, 0.0, 1.0)

    # Vertical rise fade
    ramp_v = nt.nodes.new("ShaderNodeValToRGB")
    ramp_v.color_ramp.elements[0].position = 0.0
    ramp_v.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    e1 = ramp_v.color_ramp.elements.new(0.10)
    e1.color = (0.58, 0.58, 0.58, 1.0)
    e2 = ramp_v.color_ramp.elements.new(0.55)
    e2.color = (0.34, 0.34, 0.34, 1.0)
    ramp_v.color_ramp.elements[-1].position = 1.0
    ramp_v.color_ramp.elements[-1].color = (0.0, 0.0, 0.0, 1.0)

    ramp_n = nt.nodes.new("ShaderNodeValToRGB")
    ramp_n.color_ramp.elements[0].position = 0.28
    ramp_n.color_ramp.elements[0].color = (0.12, 0.12, 0.12, 1.0)
    ramp_n.color_ramp.elements[1].position = 0.78
    ramp_n.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    m_mul1 = nt.nodes.new("ShaderNodeMath")
    m_mul1.operation = "MULTIPLY"
    m_mul2 = nt.nodes.new("ShaderNodeMath")
    m_mul2.operation = "MULTIPLY"

    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.82, 0.78, 0.74, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (0.78, 0.72, 0.65, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.32

    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    mix = nt.nodes.new("ShaderNodeMixShader")

    nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(sep.outputs["X"], ramp_u.inputs["Fac"])
    nt.links.new(sep.outputs["Y"], ramp_v.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], ramp_n.inputs["Fac"])

    nt.links.new(ramp_u.outputs["Color"], m_mul1.inputs[0])
    nt.links.new(ramp_v.outputs["Color"], m_mul1.inputs[1])
    nt.links.new(m_mul1.outputs["Value"], m_mul2.inputs[0])
    nt.links.new(ramp_n.outputs["Color"], m_mul2.inputs[1])

    nt.links.new(m_mul2.outputs["Value"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(bsdf.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_gilded_edge_mat():
    mat = bpy.data.materials.new("GildedGoldEdge22k")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.92, 0.73, 0.28, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.15
    return mat


def make_tarot_face_mat(name, color_path, foil_mask_path):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    img_col = nt.nodes.new("ShaderNodeTexImage")
    if os.path.exists(color_path):
        img_col.image = bpy.data.images.load(color_path, check_existing=True)
        img_col.extension = "EXTEND"

    img_mask = nt.nodes.new("ShaderNodeTexImage")
    if os.path.exists(foil_mask_path):
        img_mask.image = bpy.data.images.load(foil_mask_path, check_existing=True)
        img_mask.image.colorspace_settings.name = "Non-Color"
        img_mask.extension = "EXTEND"

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["A"].default_value = (0.008, 0.008, 0.010, 1.0)
    mix_col.inputs["B"].default_value = (1.00, 0.79, 0.27, 1.0)

    mix_art = nt.nodes.new("ShaderNodeMix")
    mix_art.data_type = "RGBA"
    mix_art.inputs["Factor"].default_value = 0.86

    map_rough = nt.nodes.new("ShaderNodeMapRange")
    map_rough.inputs["To Min"].default_value = 0.86
    map_rough.inputs["To Max"].default_value = 0.13

    map_metal = nt.nodes.new("ShaderNodeMapRange")
    map_metal.inputs["To Min"].default_value = 0.0
    map_metal.inputs["To Max"].default_value = 1.0

    cotton_noise = nt.nodes.new("ShaderNodeTexNoise")
    cotton_noise.inputs["Scale"].default_value = 340.0
    cotton_noise.inputs["Detail"].default_value = 8.0

    math_comb = nt.nodes.new("ShaderNodeMath")
    math_comb.operation = "MULTIPLY_ADD"
    math_comb.inputs[1].default_value = 0.16

    math_foil_bump = nt.nodes.new("ShaderNodeMath")
    math_foil_bump.operation = "MULTIPLY"
    math_foil_bump.inputs[1].default_value = -0.35

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.13
    bump.inputs["Distance"].default_value = 0.00025

    nt.links.new(tc.outputs["UV"], img_col.inputs["Vector"])
    nt.links.new(tc.outputs["UV"], img_mask.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], cotton_noise.inputs["Vector"])

    nt.links.new(img_mask.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(img_col.outputs["Color"], mix_art.inputs["A"])
    nt.links.new(mix_col.outputs["Result"], mix_art.inputs["B"])
    nt.links.new(mix_art.outputs["Result"], bsdf.inputs["Base Color"])

    nt.links.new(img_mask.outputs["Color"], map_rough.inputs["Value"])
    nt.links.new(map_rough.outputs["Result"], bsdf.inputs["Roughness"])

    nt.links.new(img_mask.outputs["Color"], map_metal.inputs["Value"])
    nt.links.new(map_metal.outputs["Result"], bsdf.inputs["Metallic"])

    nt.links.new(img_mask.outputs["Color"], math_foil_bump.inputs[0])
    nt.links.new(cotton_noise.outputs["Fac"], math_comb.inputs[0])
    nt.links.new(math_foil_bump.outputs["Value"], math_comb.inputs[2])
    nt.links.new(math_comb.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_rounded_tarot_card(name, front_mat, back_mat, edge_mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(front_mat)
    obj.data.materials.append(back_mat)
    obj.data.materials.append(edge_mat)

    bm = bmesh.new()
    hw = CARD_W / 2.0
    hh = CARD_H
    ht = CARD_T / 2.0
    r = CORNER_R
    segs = 8

    pts_2d = []
    corners = [
        (hw - r, r, -math.pi / 2, 0.0),
        (hw - r, hh - r, 0.0, math.pi / 2),
        (-hw + r, hh - r, math.pi / 2, math.pi),
        (-hw + r, r, math.pi, 1.5 * math.pi),
    ]
    for cx, cz, a0, a1 in corners:
        for i in range(segs + 1):
            a = a0 + (a1 - a0) * (i / segs)
            pts_2d.append((cx + r * math.cos(a), cz + r * math.sin(a)))

    front_verts = [bm.verts.new((x, -ht, z)) for (x, z) in pts_2d]
    back_verts = [bm.verts.new((x, +ht, z)) for (x, z) in pts_2d]

    f_front = bm.faces.new(front_verts)
    f_front.material_index = 0
    f_back = bm.faces.new(list(reversed(back_verts)))
    f_back.material_index = 1

    n = len(pts_2d)
    for i in range(n):
        j = (i + 1) % n
        side = bm.faces.new([front_verts[i], back_verts[i], back_verts[j], front_verts[j]])
        side.material_index = 2

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = (co.x + hw) / CARD_W
            v = co.z / CARD_H
            if face.material_index == 1:
                u = 1.0 - u
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [p.material_index == 2 for p in mesh.polygons])
    mesh.update()
    return obj


def create_brass_stand(brass_mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, STAND_H / 2.0))
    stand = bpy.context.active_object
    stand.name = "BrassTarotStand"
    stand.scale = (STAND_W, STAND_D, STAND_H)
    bpy.ops.object.transform_apply(scale=True)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, STAND_H - SLOT_DEPTH / 2.0 + 0.001))
    cutter = bpy.context.active_object
    cutter.scale = (STAND_W + 0.01, 0.0022, SLOT_DEPTH + 0.002)
    bpy.ops.object.transform_apply(scale=True)

    mod = stand.modifiers.new("CardSlot", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.object = cutter
    bpy.context.view_layer.objects.active = stand
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)

    bev = stand.modifiers.new("MachinedBevel", "BEVEL")
    bev.width = 0.0008
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)

    stand.data.materials.append(brass_mat)
    return stand


def create_single_quartz_point(name, radius, shaft_h, tip_h, asym_seed, mat):
    rng = random.Random(asym_seed)
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    radii = [radius * (1.0 + (0.08 if i % 2 == 0 else -0.06) + rng.uniform(-0.03, 0.03)) for i in range(6)]
    angles = [i * (math.pi / 3.0) + rng.uniform(-0.04, 0.04) for i in range(6)]

    v_bot = [bm.verts.new((radii[i] * math.cos(angles[i]), radii[i] * math.sin(angles[i]), 0.0)) for i in range(6)]
    v_top = [
        bm.verts.new(
            (
                radii[i] * 0.94 * math.cos(angles[i]),
                radii[i] * 0.94 * math.sin(angles[i]),
                shaft_h + rng.uniform(-0.0025, 0.0025),
            )
        )
        for i in range(6)
    ]
    tip_offset_x = rng.uniform(-radius * 0.14, radius * 0.14)
    tip_offset_y = rng.uniform(-radius * 0.14, radius * 0.14)
    v_tip = bm.verts.new((tip_offset_x, tip_offset_y, shaft_h + tip_h))

    bm.faces.new(list(reversed(v_bot)))
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new([v_bot[i], v_bot[j], v_top[j], v_top[i]])
        bm.faces.new([v_top[i], v_top[j], v_tip])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    bev = obj.modifiers.new("CrystalEdgeBevel", "BEVEL")
    bev.width = radius * 0.045
    bev.segments = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bev.name)

    set_smooth(obj, False)
    obj.data.materials.append(mat)
    return obj


def create_crystal_cluster(center_xy, amethyst_mat, quartz_mat, matrix_mat):
    """Grounded amethyst & clear quartz cluster sitting 100% in frame, left foreground/midground, flat on Z = 0."""
    cx, cy = center_xy
    objs = []

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.029, location=(cx, cy, 0.005))
    base = bpy.context.active_object
    base.name = "CrystalMatrixBase"
    base.scale = (1.15, 0.92, 0.34)
    bpy.ops.object.transform_apply(scale=True)

    bm = bmesh.new()
    bm.from_mesh(base.data)
    rng = random.Random(42)
    for v in bm.verts:
        if v.co.z <= 0.001:
            v.co.z = 0.0
        else:
            v.co.x += rng.uniform(-0.0025, 0.0025)
            v.co.y += rng.uniform(-0.0025, 0.0025)
            v.co.z += rng.uniform(-0.0012, 0.0022)
            v.co.z = max(0.0, v.co.z)
    bm.to_mesh(base.data)
    bm.free()
    base.data.materials.append(matrix_mat)
    objs.append(base)

    specs = [
        (0.000,   0.002, 0.0015, 0.0086, 0.042, 0.016,  -7.0,  -5.0,  18.0, True),
        (-0.013, -0.003, 0.0010, 0.0072, 0.034, 0.014, -12.0, -18.0,  48.0, True),
        (0.014,  -0.005, 0.0010, 0.0070, 0.030, 0.013, -16.0,  14.0, -25.0, False),
        (-0.004,  0.012, 0.0010, 0.0076, 0.037, 0.014,  13.0,  -8.0,  82.0, True),
        (0.011,   0.010, 0.0010, 0.0062, 0.027, 0.011,  15.0,  17.0, 120.0, True),
        (-0.019,  0.006, 0.0010, 0.0058, 0.024, 0.010,   8.0, -28.0,  30.0, False),
        (0.002,  -0.014, 0.0005, 0.0060, 0.021, 0.009, -24.0,   4.0,  65.0, False),
        (-0.009, -0.012, 0.0005, 0.0052, 0.019, 0.008, -22.0, -16.0, 110.0, True),
    ]
    for idx, (dx, dy, dz, r, sh, th, rx, ry, rz, is_am) in enumerate(specs):
        pt = create_single_quartz_point(
            f"QuartzPoint_{idx}",
            r,
            sh,
            th,
            100 + idx * 17,
            amethyst_mat if is_am else quartz_mat,
        )
        pt.location = (cx + dx, cy + dy, dz)
        pt.rotation_euler = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ")
        objs.append(pt)

    # Loose clear quartz point resting horizontally on altar beside the cluster
    loose = create_single_quartz_point("LooseQuartzPoint", 0.0052, 0.028, 0.010, 909, quartz_mat)
    loose.rotation_euler = Euler((math.radians(90.0), math.radians(15.0), math.radians(-52.0)), "XYZ")
    loose.location = (cx + 0.036, cy - 0.018, 0.0048)
    objs.append(loose)
    return objs


def create_hammered_brass_bowl(center_xy, brass_mat, amethyst_mat, quartz_mat, matrix_mat):
    cx, cy = center_xy
    objs = []

    profile = [
        (0.000, 0.000),
        (0.022, 0.000),
        (0.025, 0.003),
        (0.034, 0.009),
        (0.041, 0.018),
        (0.0435, 0.027),
        (0.0445, 0.031),
        (0.0422, 0.0315),
        (0.0405, 0.028),
        (0.0378, 0.018),
        (0.0305, 0.0105),
        (0.0195, 0.0065),
        (0.000, 0.0055),
    ]
    segs = 64
    mesh = bpy.data.meshes.new("HammeredOfferingBowl")
    bowl = bpy.data.objects.new("HammeredOfferingBowl", mesh)
    bpy.context.collection.objects.link(bowl)
    bm = bmesh.new()

    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * s / segs), r * math.sin(2 * math.pi * s / segs), z)) for s in range(segs)])

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1:
            for s in range(segs):
                bm.faces.new([r0[0], r1[(s + 1) % segs], r1[s]])
        elif len(r1) == 1:
            for s in range(segs):
                bm.faces.new([r0[s], r0[(s + 1) % segs], r1[0]])
        else:
            for s in range(segs):
                s2 = (s + 1) % segs
                bm.faces.new([r0[s], r0[s2], r1[s2], r1[s]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    bowl.location = (cx, cy, 0.0)
    set_smooth(bowl, True)
    bowl.data.materials.append(brass_mat)
    objs.append(bowl)

    rng = random.Random(77)
    stone_specs = [
        (-0.012, -0.005, 0.0135, 0.010, amethyst_mat),
        (0.010,  -0.007, 0.0130, 0.009, quartz_mat),
        (0.000,   0.009, 0.0135, 0.0095, amethyst_mat),
        (-0.014,  0.010, 0.0145, 0.008, matrix_mat),
        (0.014,   0.007, 0.0145, 0.0085, amethyst_mat),
        (0.001,  -0.001, 0.0195, 0.0085, quartz_mat),
    ]
    for i, (dx, dy, dz, rad, smat) in enumerate(stone_specs):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=rad, location=(cx + dx, cy + dy, dz))
        st = bpy.context.active_object
        st.name = f"BowlTumbledStone_{i}"
        st.scale = (rng.uniform(0.9, 1.25), rng.uniform(0.75, 1.15), rng.uniform(0.65, 0.85))
        st.rotation_euler = Euler((rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3)), "XYZ")
        bpy.ops.object.transform_apply(scale=True)
        set_smooth(st, True)
        st.data.materials.append(smat)
        objs.append(st)

    # Dried botanical sage sprigs arching gracefully up from the brass bowl
    bot_mat = bpy.data.materials.new("DriedBotanicalSage")
    bot_mat.use_nodes = True
    bsdf = bot_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.14, 0.12, 0.072, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.84

    for b_idx, (ang_z, pitch) in enumerate([(22.0, 12.0), (-15.0, 18.0)]):
        curve_data = bpy.data.curves.new(f"BotanicalStem_{b_idx}", "CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = 0.00075
        curve_data.bevel_resolution = 3
        spline = curve_data.splines.new("BEZIER")
        spline.bezier_points.add(2)
        pts = [
            (0.0, 0.0, 0.018),
            (-0.018, 0.010, 0.036),
            (-0.042, 0.022, 0.048),
        ]
        for p, co in zip(spline.bezier_points, pts):
            p.co = co
            p.handle_left_type = "AUTO"
            p.handle_right_type = "AUTO"
        stem = bpy.data.objects.new(f"BotanicalStem_{b_idx}", curve_data)
        bpy.context.collection.objects.link(stem)
        stem.location = (cx, cy, 0.0)
        stem.rotation_euler = Euler((0.0, math.radians(pitch), math.radians(ang_z)), "XYZ")
        stem.data.materials.append(bot_mat)
        objs.append(stem)

        for li in range(4):
            t = 0.35 + li * 0.19
            lx = -0.042 * t
            ly = 0.022 * t + (0.005 if li % 2 == 0 else -0.005)
            lz = 0.022 + 0.026 * t
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.0040, location=(0, 0, 0))
            leaf = bpy.context.active_object
            leaf.name = f"DriedLeaf_{b_idx}_{li}"
            leaf.scale = (1.6, 0.65, 0.22)
            bpy.ops.object.transform_apply(scale=True)
            leaf.parent = stem
            leaf.location = (lx, ly, lz)
            leaf.rotation_euler = Euler((0.2, -0.25, 0.6 if li % 2 == 0 else -0.6), "XYZ")
            set_smooth(leaf, True)
            leaf.data.materials.append(bot_mat)
            objs.append(leaf)

    return objs


def create_incense_holder_and_smoke(center_xy, ceramic_mat, smoke_mat):
    """Ceramic stoneware boat grounded at Z = 0 + angled stick pointing IN-FRAME with glowing ember + rising smoke curl!"""
    cx, cy = center_xy
    objs = []

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.024, depth=0.011, location=(cx, cy, 0.0055))
    dish = bpy.context.active_object
    dish.name = "CeramicIncenseDish"
    dish.scale = (1.65, 0.85, 1.0)
    dish.rotation_euler = Euler((0.0, 0.0, math.radians(-28.0)), "XYZ")
    bpy.ops.object.transform_apply(scale=True)

    bm = bmesh.new()
    bm.from_mesh(dish.data)
    for v in bm.verts:
        if v.co.z > 0.004:
            d = math.hypot(v.co.x / 1.65, v.co.y / 0.85)
            if d < 0.020:
                v.co.z = 0.0042 + 0.0068 * ((d / 0.020) ** 2)
        else:
            v.co.z = 0.0
    bm.to_mesh(dish.data)
    bm.free()

    sub = dish.modifiers.new("SmoothDish", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 2
    bpy.context.view_layer.objects.active = dish
    bpy.ops.object.modifier_apply(modifier=sub.name)
    for v in dish.data.vertices:
        if v.co.z < 0.0005:
            v.co.z = 0.0
    set_smooth(dish, True)
    dish.data.materials.append(ceramic_mat)
    objs.append(dish)

    # Socket at right-front end of dish, stick angling UP & slightly BACK-LEFT so ember & smoke sit cleanly in frame!
    socket_pos = Vector((cx + 0.020, cy - 0.006, 0.009))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.0068, location=socket_pos)
    mound = bpy.context.active_object
    mound.name = "IncenseSocketMound"
    mound.scale = (1.0, 1.0, 0.72)
    bpy.ops.object.transform_apply(scale=True)
    set_smooth(mound, True)
    mound.data.materials.append(ceramic_mat)
    objs.append(mound)

    stick_mat = bpy.data.materials.new("CharcoalIncenseStick")
    stick_mat.use_nodes = True
    bsdf = stick_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.020, 0.017, 0.015, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88

    # Stick stays well right of card (starts at X=+0.155, ends at X=+0.118, Y=+0.088, Z=+0.072 — 100% in frame, NEVER near card!)
    stick_len = 0.095
    stick_dir = Vector((-0.38, 0.62, 0.68)).normalized()
    stick_mid = socket_pos + stick_dir * (stick_len * 0.5)
    ember_pos = socket_pos + stick_dir * stick_len

    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0012, depth=stick_len, location=stick_mid)
    stick = bpy.context.active_object
    stick.name = "IncenseStick"
    stick.rotation_euler = stick_dir.to_track_quat("Z", "Y").to_euler()
    set_smooth(stick, True)
    stick.data.materials.append(stick_mat)
    objs.append(stick)

    # Tiny pale ash collar just beneath ember
    ash_mat = bpy.data.materials.new("IncenseAsh")
    ash_mat.use_nodes = True
    ash_mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.38, 0.36, 0.34, 1.0)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=12,
        radius=0.00135,
        depth=0.0045,
        location=ember_pos - stick_dir * 0.0025,
    )
    ash = bpy.context.active_object
    ash.name = "IncenseAshCollar"
    ash.rotation_euler = stick_dir.to_track_quat("Z", "Y").to_euler()
    ash.data.materials.append(ash_mat)
    objs.append(ash)

    # Glowing orange-red ember tip
    ember_mat = bpy.data.materials.new("IncenseEmberGlow")
    ember_mat.use_nodes = True
    bsdf_e = ember_mat.node_tree.nodes.get("Principled BSDF")
    bsdf_e.inputs["Base Color"].default_value = (0.18, 0.14, 0.12, 1.0)
    if "Emission Color" in bsdf_e.inputs:
        bsdf_e.inputs["Emission Color"].default_value = (1.0, 0.22, 0.02, 1.0)
        bsdf_e.inputs["Emission Strength"].default_value = 30.0

    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.0018, location=ember_pos)
    ember = bpy.context.active_object
    ember.name = "IncenseEmber"
    set_smooth(ember, True)
    ember.data.materials.append(ember_mat)
    objs.append(ember)

    # Delicate rising translucent smoke curl rising gracefully above the ember tip (Z = 0.074 -> 0.215!)
    smoke_mesh = bpy.data.meshes.new("IncenseSmokeCurl")
    smoke_obj = bpy.data.objects.new("IncenseSmokeCurl", smoke_mesh)
    bpy.context.collection.objects.link(smoke_obj)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    steps = 48
    smoke_h = 0.140
    for ribbon_phase in (0.0, math.pi * 0.5):
        prev_v = None
        for i in range(steps + 1):
            t = i / float(steps)
            z = ember_pos.z + 0.001 + t * smoke_h
            x = ember_pos.x + 0.012 * math.sin(t * 7.8) * (t ** 0.72) + 0.006 * t
            y = ember_pos.y + 0.008 * math.cos(t * 6.2) * (t ** 0.8)
            width = 0.0020 + 0.015 * (t ** 0.85)
            twist = t * 4.2 + ribbon_phase
            dx = math.cos(twist) * width
            dy = math.sin(twist) * width
            v0 = bm.verts.new((x - dx, y - dy, z))
            v1 = bm.verts.new((x + dx, y + dy, z))
            if prev_v is not None:
                f = bm.faces.new([prev_v[0], prev_v[1], v1, v0])
                t_prev = (i - 1) / float(steps)
                for loop, uv in zip(f.loops, [(0.0, t_prev), (1.0, t_prev), (1.0, t), (0.0, t)]):
                    loop[uv_layer].uv = uv
            prev_v = (v0, v1)

    bm.to_mesh(smoke_mesh)
    bm.free()
    set_smooth(smoke_obj, True)
    smoke_obj.data.materials.append(smoke_mat)
    smoke_obj.visible_shadow = False
    objs.append(smoke_obj)
    return objs


def create_taper_candle(center_xy, brass_mat, wax_mat, flame_mat):
    cx, cy = center_xy
    objs = []

    profile = [
        (0.000, 0.000),
        (0.032, 0.000),
        (0.036, 0.003),
        (0.037, 0.007),
        (0.035, 0.008),
        (0.029, 0.005),
        (0.0145, 0.006),
        (0.0145, 0.025),
        (0.0165, 0.027),
        (0.0120, 0.027),
        (0.0110, 0.008),
        (0.000, 0.008),
    ]
    segs = 48
    mesh = bpy.data.meshes.new("BrassCandleHolder")
    holder = bpy.data.objects.new("BrassCandleHolder", mesh)
    bpy.context.collection.objects.link(holder)
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-5:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * s / segs), r * math.sin(2 * math.pi * s / segs), z)) for s in range(segs)])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        if len(r0) == 1:
            for s in range(segs):
                bm.faces.new([r0[0], r1[(s + 1) % segs], r1[s]])
        elif len(r1) == 1:
            for s in range(segs):
                bm.faces.new([r0[s], r0[(s + 1) % segs], r1[0]])
        else:
            for s in range(segs):
                s2 = (s + 1) % segs
                bm.faces.new([r0[s], r0[s2], r1[s2], r1[s]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    holder.location = (cx, cy, 0.0)
    set_smooth(holder, True)
    holder.data.materials.append(brass_mat)
    objs.append(holder)

    candle_h = 0.122
    candle_z0 = 0.012
    candle_top = candle_z0 + candle_h
    bpy.ops.mesh.primitive_cone_add(
        vertices=36,
        radius1=0.0108,
        radius2=0.0092,
        depth=candle_h,
        location=(cx, cy, candle_z0 + candle_h / 2.0),
    )
    candle = bpy.context.active_object
    candle.name = "BeeswaxTaperCandle"
    bm = bmesh.new()
    bm.from_mesh(candle.data)
    for v in bm.verts:
        if v.co.z > candle_h * 0.45:
            r = math.hypot(v.co.x, v.co.y)
            ang = math.atan2(v.co.y, v.co.x)
            v.co.z += 0.0016 * math.sin(ang * 3.0 + 0.7)
            if r < 0.005:
                v.co.z -= 0.0025
    bm.to_mesh(candle.data)
    bm.free()
    set_smooth(candle, True)
    candle.data.materials.append(wax_mat)
    objs.append(candle)

    wick_mat = bpy.data.materials.new("CandleWick")
    wick_mat.use_nodes = True
    wick_mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.02, 0.018, 0.015, 1.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.0007, depth=0.011, location=(cx, cy, candle_top + 0.004))
    wick = bpy.context.active_object
    wick.name = "CandleWick"
    wick.rotation_euler = Euler((0.08, 0.05, 0.0), "XYZ")
    wick.data.materials.append(wick_mat)
    objs.append(wick)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.0064, location=(cx, cy, candle_top + 0.018))
    flame = bpy.context.active_object
    flame.name = "CandleFlame"
    bm = bmesh.new()
    bm.from_mesh(flame.data)
    for v in bm.verts:
        if v.co.z > 0:
            t = min(1.0, v.co.z / 0.0064)
            v.co.z *= 2.80
            taper = max(0.08, max(0.0, 1.0 - t) ** 0.75)
            v.co.x *= taper * 0.80
            v.co.y *= taper * 0.80
        else:
            v.co.z *= 1.15
            v.co.x *= 0.80
            v.co.y *= 0.80
    bm.to_mesh(flame.data)
    bm.free()
    set_smooth(flame, True)
    flame.data.materials.append(flame_mat)
    flame.visible_shadow = False
    objs.append(flame)

    bpy.ops.object.light_add(type="POINT", location=(cx, cy, candle_top + 0.022))
    clight = bpy.context.active_object
    clight.name = "CandleWarmLight"
    clight.data.energy = 7.2
    clight.data.color = (1.0, 0.54, 0.18)
    clight.data.shadow_soft_size = 0.020
    objs.append(clight)
    return objs


def build_and_render_esoteric_altar():
    print("\n=== PART 1: ESOTERIC ALTAR TAROT SCENE ===")
    scene = reset_cycles_scene(exposure=-0.82, max_bounces=10, transmission_bounces=8)
    # CRITICAL: Set exact 4:3 resolution BEFORE world_to_camera_view calibration!
    res_x, res_y = 1600, 1200
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100

    make_altar_world(scene)

    table_mat = make_altar_slate_walnut_mat()
    wall_mat = make_altar_plaster_wall_mat()
    brass_mat = make_brushed_brass_mat()
    hammered_brass_mat = make_hammered_antique_brass_mat()
    amethyst_mat = make_quartz_crystal_mat("AmethystCrystal", is_amethyst=True)
    quartz_mat = make_quartz_crystal_mat("ClearQuartzCrystal", is_amethyst=False)
    matrix_mat = make_mineral_matrix_mat()
    ceramic_mat = make_ceramic_incense_mat()
    smoke_mat = make_incense_smoke_mat()
    wax_mat = make_beeswax_mat()
    flame_mat = make_candle_flame_mat()
    edge_mat = make_gilded_edge_mat()
    front_mat = make_tarot_face_mat("TarotFront22kFoil", FRONT_TEX, FRONT_MASK)
    back_mat = make_tarot_face_mat("TarotBack22kFoil", BACK_TEX, BACK_MASK)

    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0.0, 0.10, 0.0))
    table = bpy.context.active_object
    table.name = "EsotericAltarTable"
    table.data.materials.append(table_mat)

    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0.0, 0.34, 0.55), rotation=(math.pi / 2, 0.0, 0.0))
    wall = bpy.context.active_object
    wall.name = "EsotericAltarWall"
    wall.data.materials.append(wall_mat)

    # Center Hero: 138 mm brushed brass stand + exact QPMN 5x7" tarot card
    stand = create_brass_stand(brass_mat)
    card_z_base = STAND_H - SLOT_DEPTH
    card = create_rounded_tarot_card("TarotCard5x7_AltarHero", front_mat, back_mat, edge_mat)
    card.location = (0.0, 0.0, card_z_base)

    # Left foreground/midground props (100% cleanly inside frame, grounded on Z = 0, ZERO card occlusion!)
    create_crystal_cluster((-0.122, -0.052), amethyst_mat, quartz_mat, matrix_mat)
    create_hammered_brass_bowl((-0.152, 0.095), hammered_brass_mat, amethyst_mat, quartz_mat, matrix_mat)

    # Right midground/background props (100% in frame, glowing ember + rising smoke curl + warm bokeh beeswax candle!)
    create_incense_holder_and_smoke((0.135, 0.036), ceramic_mat, smoke_mat)
    create_taper_candle((0.184, 0.195), hammered_brass_mat, wax_mat, flame_mat)

    # Museum editorial lighting + intimate candlelit mood
    bpy.ops.object.light_add(type="AREA", location=(-0.38, -0.46, 0.44))
    key = bpy.context.active_object
    key.name = "AltarKeyWarm"
    key.data.shape = "RECTANGLE"
    key.data.size = 0.25
    key.data.size_y = 0.34
    key.data.energy = 16.5
    key.data.color = (1.0, 0.87, 0.68)
    aim_object_at(key, (-0.02, 0.0, 0.10))

    bpy.ops.object.light_add(type="AREA", location=(0.30, -0.56, 0.28))
    fill = bpy.context.active_object
    fill.name = "AltarSpecularCard"
    fill.data.shape = "RECTANGLE"
    fill.data.size = 0.50
    fill.data.size_y = 0.42
    fill.data.energy = 3.0
    fill.data.color = (1.0, 0.91, 0.78)
    aim_object_at(fill, (0.0, 0.0, 0.10))

    bpy.ops.object.light_add(type="AREA", location=(0.02, 0.06, 0.46))
    rim = bpy.context.active_object
    rim.name = "AltarRimLight"
    rim.data.shape = "RECTANGLE"
    rim.data.size = 0.46
    rim.data.size_y = 0.12
    rim.data.energy = 8.8
    rim.data.color = (1.0, 0.85, 0.62)
    aim_object_at(rim, (0.0, 0.02, 0.08))

    bpy.ops.object.light_add(type="SPOT", location=(-0.22, 0.12, 0.20))
    c_rim = bpy.context.active_object
    c_rim.name = "CrystalRefractRim"
    c_rim.data.energy = 5.5
    c_rim.data.color = (0.94, 0.84, 1.0)
    c_rim.data.spot_size = math.radians(36.0)
    c_rim.data.spot_blend = 0.65
    c_rim.data.shadow_soft_size = 0.028
    aim_object_at(c_rim, (-0.122, -0.052, 0.026))

    # Camera centered cleanly on 5x7 card & brass stand with generous margin & locked shallow DOF (f/2.4)
    card_mid_z = card_z_base + CARD_H * 0.48
    cam_loc = Vector((0.0, -0.805, card_mid_z + 0.008))
    cam_tgt = Vector((0.0, 0.0, card_mid_z - 0.007))
    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.active_object
    cam.name = "AltarCamera"
    cam.data.lens = 80.0
    cam.data.sensor_width = 36.0
    aim_object_at(cam, cam_tgt)

    card_front_center = Vector((0.0, -CARD_T / 2.0, card_mid_z))
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (card_front_center - cam_loc).length
    cam.data.dof.aperture_fstop = 2.4
    cam.data.dof.aperture_blades = 9
    scene.camera = cam
    bpy.context.view_layer.update()

    # Exact pixel calibration at 1600 x 1200 (now AFTER resolution_x/y are set!)
    hw = CARD_W / 2.0
    ht = CARD_T / 2.0
    mw = card.matrix_world
    corner_pts = {
        "tl": Vector((-hw, -ht, CARD_H)),
        "tr": Vector((+hw, -ht, CARD_H)),
        "br": Vector((+hw, -ht, 0.0)),
        "bl": Vector((-hw, -ht, 0.0)),
    }
    corners_px = {}
    for k, pt in corner_pts.items():
        ndc = world_to_camera_view(scene, cam, mw @ pt)
        corners_px[k] = [round(ndc.x * res_x, 2), round((1.0 - ndc.y) * res_y, 2)]

    xs = [p[0] for p in corners_px.values()]
    ys = [p[1] for p in corners_px.values()]
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys), max(ys)

    stand_lip_ndc = world_to_camera_view(scene, cam, Vector((0.0, -STAND_D / 2.0, STAND_H)))
    stand_min_ndc = world_to_camera_view(scene, cam, Vector((-STAND_W / 2.0, -STAND_D / 2.0, STAND_H)))
    stand_max_ndc = world_to_camera_view(scene, cam, Vector((+STAND_W / 2.0, -STAND_D / 2.0, STAND_H)))

    calib = {
        "renderedBy": "Blender 4.2.3 LTS Cycles OptiX",
        "sceneFile": "/prints/assets/mockups/tarot-altar-scene-v3.jpg",
        "heroFile": "/prints/assets/mockups/tarot-altar-hero-v3.jpg",
        "width": res_x,
        "height": res_y,
        "cardPhysicalMm": {"w": 127.0, "h": 177.8, "thickness": 0.45, "cornerRadius": 3.0},
        "standPhysicalMm": {"w": 138.0, "d": 30.0, "h": 20.0, "slotDepth": 4.5},
        "cardRect": {
            "x": round(x0),
            "y": round(y0),
            "w": round(x1 - x0),
            "h": round(y1 - y0),
        },
        "standLipY": round((1.0 - stand_lip_ndc.y) * res_y),
        "standSlotMinX": round(stand_min_ndc.x * res_x),
        "standSlotMaxX": round(stand_max_ndc.x * res_x),
        "pxPerInch": round((x1 - x0) / 5.0, 3),
        "cornersPx": corners_px,
        "dof": {
            "lensMm": 80.0,
            "fStop": 2.4,
            "focusDistanceM": round(cam.data.dof.focus_distance, 4),
        },
    }

    calib_path = os.path.join(MOCKUP_DIR, "tarot-altar-calibration.json")
    os.makedirs(MOCKUP_DIR, exist_ok=True)
    with open(calib_path, "w", encoding="utf-8") as f:
        json.dump(calib, f, indent=2)
    print(f"[Blender] Calibration JSON written: {calib_path}")
    print(json.dumps(calib, indent=2))

    hero_path = os.path.join(MOCKUP_DIR, "tarot-altar-hero-v3.jpg")
    render_still(scene, hero_path, res_x, res_y, samples=112)

    card.hide_render = True
    scene_path = os.path.join(MOCKUP_DIR, "tarot-altar-scene-v3.jpg")
    render_still(scene, scene_path, res_x, res_y, samples=96)
    card.hide_render = False
    return calib


# =============================================================================
# PART 2: SCULPTED 3D HEAVYWEIGHT BOXY T-SHIRT (COMFORT COLORS 1717 SIZE L)
# =============================================================================

def eval_torso_point(z_norm, theta):
    """
    Tailored Comfort Colors 1717 Size L relaxed boxy tee silhouette (Blender Z-up -> glTF Y-up):
      +X = viewer right from front (wearer's left)
      -Y = FRONT (+Z in Three.js)
      +Y = BACK  (-Z in Three.js)
      +Z = UP    (+Y in Three.js)
    """
    z = -0.370 + z_norm * 0.740
    ct = math.cos(theta)
    st = math.sin(theta)

    # Boxy Comfort Colors 1717 chest width (~0.56 m = ±0.280 m) with natural squared-off dropped shoulders!
    if z_norm < 0.62:
        half_w = 0.281 - 0.006 * math.sin(z_norm / 0.62 * math.pi)
    elif z_norm < 0.89:
        t = (z_norm - 0.62) / 0.27
        half_w = 0.280 + 0.012 * math.sin(t * math.pi * 0.80)
    else:
        # Smooth rounded shoulder-top transition into collar edge (±0.094 m)
        t = (z_norm - 0.89) / 0.11
        ease = t * t * (3.0 - 2.0 * t)
        half_w = 0.289 * (1.0 - ease) + 0.094 * ease

    # Sculpted ghost-mannequin depth (C2-smooth chest & collarbone contour — zero sharp horizontal shelf!)
    t_top = max(0.0, (z_norm - 0.58) / 0.42)
    smooth_top = t_top * t_top * (3.0 - 2.0 * t_top)
    if st < 0:
        chest_bump = 0.018 * math.exp(-((z_norm - 0.68) / 0.22) ** 2)
        base_d = (0.072 + 0.012 * math.sin(z_norm * math.pi * 0.82) + chest_bump) * (1.0 - 0.28 * (smooth_top ** 1.6))
    else:
        blade_bump = 0.015 * math.exp(-((z_norm - 0.72) / 0.22) ** 2)
        base_d = (0.070 + 0.011 * math.sin(z_norm * math.pi * 0.88) + blade_bump) * (1.0 - 0.26 * (smooth_top ** 1.6))

    p = 2.38 - 0.30 * smooth_top
    sx = math.copysign(abs(ct) ** (2.0 / p), ct)
    sy = math.copysign(abs(st) ** (2.0 / p), st)

    x = half_w * sx
    y = base_d * sy

    # Tailored Comfort Colors gentle shoulder slope (~16 deg) + smooth organic crewneck scoop
    if z_norm > 0.78:
        t = (z_norm - 0.78) / 0.22
        ease_t = t * t * (3.0 - 2.0 * t)
        sh_frac = max(0.0, min(1.0, (abs(x) - 0.090) / 0.198))
        z -= 0.044 * (sh_frac ** 1.15) * ease_t

        neck_blend = max(0.0, (z_norm - 0.85) / 0.15)
        neck_blend = neck_blend * neck_blend * (3.0 - 2.0 * neck_blend)
        if neck_blend > 0.0:
            frontness = (1.0 - st) * 0.5
            neck_dip = 0.010 + 0.064 * (frontness ** 1.55)
            z -= neck_dip * neck_blend * (1.0 - 0.65 * sh_frac)

    # Tactile heavyweight 6.1oz cotton drape folds (natural gravity pleats + subtle organic chest movement)
    hem_weight = max(0.0, (0.68 - z_norm) / 0.68) ** 1.2
    pleats = (
        0.0085 * math.sin(theta * 5.0 + 0.45)
        + 0.0052 * math.sin(theta * 8.0 - 1.15)
        + 0.0032 * math.cos(theta * 11.0 + z_norm * 4.5)
    ) * hem_weight

    # Soft diagonal underarm & chest-side drape creases
    side_prox = abs(ct) ** 3.0
    armpit_band = math.exp(-((z_norm - 0.58) / 0.14) ** 2)
    armpit_fold = 0.0062 * math.sin((z_norm * 24.0) + abs(st) * 4.2) * side_prox * armpit_band

    # Subtle gentle chest/back organic fabric undulation (<= 2 mm in print zones so garment feels alive!)
    mid_drape = (
        0.0024 * math.sin(theta * 6.0 + z_norm * 5.0)
        + 0.0014 * math.cos(theta * 9.0 - z_norm * 7.0)
    ) * math.sin(z_norm * math.pi)

    if z_norm < 0.22:
        zw = (1.0 - z_norm / 0.22) ** 1.4
        z += 0.0052 * math.sin(theta * 4.0 + 0.5) * zw + 0.0028 * math.cos(theta * 7.0) * zw

    radial = Vector((x, y, 0.0))
    if radial.length > 1e-5:
        radial_dir = radial.normalized()
        x += radial_dir.x * (pleats + armpit_fold + mid_drape)
        y += radial_dir.y * (pleats + armpit_fold + mid_drape)

    return Vector((x, y, z))


def build_heavyweight_tee_meshes(patch_offset_m=0.0014):
    """
    Builds clean sculpted Comfort Colors 1717 Size L boxy tee (~18k-22k tris total, < 550 KB GLB):
      - TeeBody, TeeCollar, FrontPrintPatch, BackPrintPatch
    """
    bm = bmesh.new()

    # Clean quad topology -> ~19k-21k total tris across all 4 meshes (strictly inside 12k-24k target!)
    n_theta = 28  # 0 = +X, 7 = +Y (back), 14 = -X, 21 = -Y (front)
    z_levels = [
        0.00, 0.07, 0.17, 0.28, 0.39, 0.50,
        0.60, 0.68, 0.77, 0.85, 0.91, 0.96, 1.00
    ]
    n_z = len(z_levels)

    grid = []
    for iz, zn in enumerate(z_levels):
        ring = []
        for it in range(n_theta):
            th = (it / float(n_theta)) * 2.0 * math.pi
            ring.append(bm.verts.new(eval_torso_point(zn, th)))
        grid.append(ring)

    # Armhole windows: iz in [6..10) (z_norm 0.60..0.91 -> natural relaxed boxy armhole)
    arm_iz0, arm_iz1 = 6, 10
    arm_r_span = {26, 27, 0, 1}   # 4 cols around +X
    arm_l_span = {12, 13, 14, 15} # 4 cols around -X

    def is_armhole_quad(iz, it):
        return (arm_iz0 <= iz < arm_iz1) and (it in arm_r_span or it in arm_l_span)

    for iz in range(n_z - 1):
        for it in range(n_theta):
            if is_armhole_quad(iz, it):
                continue
            it2 = (it + 1) % n_theta
            bm.faces.new([grid[iz][it], grid[iz][it2], grid[iz + 1][it2], grid[iz + 1][it]])

    # Seamless dropped-shoulder relaxed half-sleeves (~0.94 m total wingspan!)
    for side_sign, span_start in ((+1.0, 26), (-1.0, 12)):
        cols = [(span_start + k) % n_theta for k in range(5)]
        rows = list(range(arm_iz0, arm_iz1 + 1))

        loop_verts = []
        for c in cols[:-1]:
            loop_verts.append(grid[rows[0]][c])
        for r in rows[:-1]:
            loop_verts.append(grid[r][cols[-1]])
        for c in reversed(cols[1:]):
            loop_verts.append(grid[rows[-1]][c])
        for r in reversed(rows[1:]):
            loop_verts.append(grid[r][cols[0]])

        centroid = sum((v.co for v in loop_verts), Vector((0, 0, 0))) / len(loop_verts)
        sleeve_len = 0.205  # authentic Size L relaxed half-sleeve -> ~0.94 m total wingspan
        n_sleeve_rings = 5
        prev_ring = loop_verts

        loop_angles = [math.atan2(v.co.z - centroid.z, v.co.y - centroid.y) for v in loop_verts]

        for si in range(1, n_sleeve_rings + 1):
            t = si / float(n_sleeve_rings)
            cx_s = centroid.x + side_sign * (0.012 + sleeve_len * 0.74 * t)
            cy_s = centroid.y - 0.007 * math.sin(t * math.pi)
            cz_s = centroid.z - sleeve_len * (0.64 * (t ** 1.15))

            axis_ang = math.radians(44.0 * (0.40 + 0.60 * t))
            r_y = 0.084 * (1.0 - 0.08 * t)
            r_z = 0.104 * (1.0 - 0.14 * t)

            t_vec = Vector((side_sign * math.cos(axis_ang), 0.0, -math.sin(axis_ang))).normalized()
            up_vec = Vector((side_sign * math.sin(axis_ang), 0.0, math.cos(axis_ang))).normalized()
            fwd_vec = Vector((0.0, 1.0, 0.0))

            new_ring = []
            for idx_v, ang in enumerate(loop_angles):
                ca, sa = math.cos(ang), math.sin(ang)
                drape_drop = -0.006 * max(0.0, -sa) * t
                fold = 0.0032 * math.sin(ang * 3.0 + t * 4.2) * (t ** 0.7)
                oval_offset = fwd_vec * (r_y * ca) + up_vec * (r_z * sa + drape_drop)
                pt_oval = Vector((cx_s, cy_s, cz_s)) + oval_offset + (oval_offset.normalized() * fold)
                if si == 1:
                    root_ext = prev_ring[idx_v].co + t_vec * (sleeve_len / n_sleeve_rings * 0.85)
                    pt = root_ext.lerp(pt_oval, 0.60)
                else:
                    pt = pt_oval
                new_ring.append(bm.verts.new(pt))

            m = len(prev_ring)
            for k in range(m):
                k2 = (k + 1) % m
                bm.faces.new([prev_ring[k], prev_ring[k2], new_ring[k2], new_ring[k]])
            prev_ring = new_ring

        # Turned-in sleeve cuff lip + interior depth
        cuff_center = sum((v.co for v in prev_ring), Vector((0, 0, 0))) / len(prev_ring)
        inward_axis = Vector((-side_sign * math.cos(math.radians(44.0)), 0.0, math.sin(math.radians(44.0)))).normalized()
        cuff_lip_ring = []
        cuff_inner_ring = []
        for v in prev_ring:
            r_in = (v.co - cuff_center).normalized() * (-0.0032)
            cuff_lip_ring.append(bm.verts.new(v.co + r_in + inward_axis * 0.003))
            cuff_inner_ring.append(bm.verts.new(v.co + r_in * 1.6 + inward_axis * 0.030))
        m = len(prev_ring)
        for k in range(m):
            k2 = (k + 1) % m
            bm.faces.new([prev_ring[k], prev_ring[k2], cuff_lip_ring[k2], cuff_lip_ring[k]])
            bm.faces.new([cuff_lip_ring[k], cuff_lip_ring[k2], cuff_inner_ring[k2], cuff_inner_ring[k]])

    # Turned-in bottom hem lip + interior depth
    hem_ring = grid[0]
    hem_lip = []
    hem_inner = []
    for v in hem_ring:
        rad = Vector((v.co.x, v.co.y, 0.0)).normalized()
        hem_lip.append(bm.verts.new(v.co - rad * 0.0032 + Vector((0, 0, 0.0025))))
        hem_inner.append(bm.verts.new(v.co - rad * 0.0055 + Vector((0, 0, 0.026))))
    for it in range(n_theta):
        it2 = (it + 1) % n_theta
        bm.faces.new([hem_ring[it2], hem_ring[it], hem_lip[it], hem_lip[it2]])
        bm.faces.new([hem_lip[it2], hem_lip[it], hem_inner[it], hem_inner[it2]])

    neck_ring_pts = [v.co.copy() for v in grid[-1]]

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body_mesh = bpy.data.meshes.new("TeeBodyMesh")
    body_obj = bpy.data.objects.new("TeeBody", body_mesh)
    bpy.context.collection.objects.link(body_obj)
    bm.to_mesh(body_mesh)
    bm.free()

    sub = body_obj.modifiers.new("GarmentSubsurf", "SUBSURF")
    sub.levels = 2
    sub.render_levels = 2
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.modifier_apply(modifier=sub.name)

    sm = body_obj.modifiers.new("DrapeRelax", "SMOOTH")
    sm.factor = 0.35
    sm.iterations = 2
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Subtle physical double-needle hem stitch ridge 18 mm above bottom hem
    for v in body_obj.data.vertices:
        if -0.356 < v.co.z < -0.346 and math.hypot(v.co.x, v.co.y) > 0.06:
            d = abs(v.co.z - (-0.351))
            ridge = math.exp(-((d / 0.0022) ** 2)) * 0.0010
            rad = Vector((v.co.x, v.co.y, 0.0)).normalized()
            v.co += rad * ridge

    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            if co.y <= 0.0:
                u = (co.x + 0.50) / 1.00 * 0.50
            else:
                u = 0.50 + (-co.x + 0.50) / 1.00 * 0.50
            v_uv = (co.z + 0.40) / 0.80
            loop[uv_layer].uv = (u, v_uv)
    bm.to_mesh(body_obj.data)
    bm.free()
    set_smooth(body_obj, True)

    # --- 2. Build Smooth Tailored 2.5 cm Ribbed Crewneck Collar (TeeCollar) ---
    n_col_seg = 72
    n_src = len(neck_ring_pts)
    neck_pts = []
    for i in range(n_col_seg):
        f_idx = (i / float(n_col_seg)) * n_src
        i0 = int(f_idx) % n_src
        i1 = (i0 + 1) % n_src
        im1 = (i0 - 1) % n_src
        i2 = (i1 + 1) % n_src
        t = f_idx - int(f_idx)
        t2, t3 = t * t, t * t * t
        p0, p1, p2, p3 = neck_ring_pts[im1], neck_ring_pts[i0], neck_ring_pts[i1], neck_ring_pts[i2]
        pt = 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )
        neck_pts.append(pt)

    # Extra smoothing pass on collar Z so neckline flows like real cut-and-sew cotton (zero side ears!)
    for _ in range(3):
        smoothed_z = []
        for i in range(n_col_seg):
            zm = neck_pts[(i - 1) % n_col_seg].z
            z0 = neck_pts[i].z
            zp = neck_pts[(i + 1) % n_col_seg].z
            smoothed_z.append(0.25 * zm + 0.50 * z0 + 0.25 * zp)
        for i in range(n_col_seg):
            neck_pts[i].z = smoothed_z[i]

    neck_center = sum(neck_pts, Vector((0, 0, 0))) / len(neck_pts)
    collar_mesh = bpy.data.meshes.new("TeeCollarMesh")
    collar_obj = bpy.data.objects.new("TeeCollar", collar_mesh)
    bpy.context.collection.objects.link(collar_obj)

    bm_c = bmesh.new()
    # 2.5 cm thick Comfort Colors topstitched ribbed crewneck band (lies flush and naturally on shoulders!)
    collar_profile = [
        (-0.0020, -0.024),  # deep inner facing tucked inside neck
        (-0.0024, -0.007),
        (-0.0014,  0.003),
        ( 0.0014,  0.0068), # natural low-profile rounded collar crest
        ( 0.0048,  0.0055),
        ( 0.0058, -0.002),
        ( 0.0055, -0.010),
        ( 0.0044, -0.0175), # 2.5 cm outer rib band overlapping TeeBody seamlessly
        ( 0.0010, -0.0195),
    ]
    n_prof = len(collar_profile)
    c_rings = []
    for i in range(n_col_seg):
        p = neck_pts[i]
        out_dir = Vector((p.x - neck_center.x, p.y - neck_center.y, 0.0))
        out_dir = out_dir.normalized() if out_dir.length > 1e-5 else Vector((0, -1, 0))
        rib_bump = 0.00050 if (i % 2 == 0) else -0.00032

        ring = []
        for kp, (ro, zo) in enumerate(collar_profile):
            rb = rib_bump if 2 <= kp <= 7 else 0.0
            top_lean = -0.0035 * max(0.0, zo / 0.0068)
            pos = p + out_dir * (ro + rb + top_lean) + Vector((0.0, 0.0, zo))
            ring.append(bm_c.verts.new(pos))
        c_rings.append(ring)

    uv_c = bm_c.loops.layers.uv.new("UVMap")
    for i in range(n_col_seg):
        i2 = (i + 1) % n_col_seg
        for k in range(n_prof):
            k2 = (k + 1) % n_prof
            f = bm_c.faces.new([c_rings[i][k], c_rings[i2][k], c_rings[i2][k2], c_rings[i][k2]])
            u0, u1 = i / float(n_col_seg), (i + 1) / float(n_col_seg)
            v0, v1 = k / float(n_prof), (k + 1) / float(n_prof)
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_c].uv = uv

    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    bm_c.to_mesh(collar_mesh)
    bm_c.free()
    set_smooth(collar_obj, True)

    # --- 3. Build Conformal Print Patches via BVHTree Raycast onto Final TeeBody ---
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_body = body_obj.evaluated_get(depsgraph)
    bvh = BVHTree.FromObject(eval_body, depsgraph)

    def create_conformal_patch(name, x_center, z_center, width_m, height_m, nx, nz, is_front, offset_m):
        pmesh = bpy.data.meshes.new(name + "Mesh")
        pobj = bpy.data.objects.new(name, pmesh)
        bpy.context.collection.objects.link(pobj)

        bm_p = bmesh.new()
        uv_p = bm_p.loops.layers.uv.new("UVMap")

        p_grid = []
        ray_y_start = -0.60 if is_front else +0.60
        ray_dir = Vector((0.0, +1.0, 0.0)) if is_front else Vector((0.0, -1.0, 0.0))
        fallback_n = Vector((0.0, -1.0, 0.0)) if is_front else Vector((0.0, +1.0, 0.0))

        hits = 0
        total = (nx + 1) * (nz + 1)
        for j in range(nz + 1):
            v_param = j / float(nz)
            z = z_center - height_m / 2.0 + v_param * height_m
            row = []
            for i in range(nx + 1):
                u_param = i / float(nx)
                if is_front:
                    x = (x_center - width_m / 2.0) + u_param * width_m
                else:
                    x = (x_center + width_m / 2.0) - u_param * width_m

                origin = Vector((x, ray_y_start, z))
                loc, norm, idx_f, dist = bvh.ray_cast(origin, ray_dir)
                if loc is not None:
                    hits += 1
                    n_out = norm.normalized()
                    if n_out.dot(fallback_n) < 0:
                        n_out = -n_out
                    pos = loc + n_out * offset_m
                else:
                    loc2, norm2, idx2, dist2 = bvh.find_nearest(Vector((x, -0.09 if is_front else 0.09, z)))
                    n_out = norm2.normalized() if norm2 is not None else fallback_n
                    if n_out.dot(fallback_n) < 0:
                        n_out = -n_out
                    pos = (loc2 if loc2 is not None else Vector((x, -0.09 if is_front else 0.09, z))) + n_out * offset_m
                row.append((bm_p.verts.new(pos), u_param, v_param))
            p_grid.append(row)

        print(f"[TeePatch] {name}: raycast hits {hits}/{total}, size {width_m*1000:.1f}x{height_m*1000:.1f} mm")

        for j in range(nz):
            for i in range(nx):
                v00, u00, w00 = p_grid[j][i]
                v10, u10, w10 = p_grid[j][i + 1]
                v11, u11, w11 = p_grid[j + 1][i + 1]
                v01, u01, w01 = p_grid[j + 1][i]
                f = bm_p.faces.new([v00, v10, v11, v01])
                for loop, uv in zip(f.loops, [(u00, w00), (u10, w10), (u11, w11), (u01, w01)]):
                    loop[uv_p].uv = uv

        avg_ny = sum(f.normal.y for f in bm_p.faces) / max(1, len(bm_p.faces))
        if (is_front and avg_ny > 0) or ((not is_front) and avg_ny < 0):
            bmesh.ops.reverse_faces(bm_p, faces=bm_p.faces)

        bm_p.to_mesh(pmesh)
        bm_p.free()
        set_smooth(pobj, True)
        return pobj

    # Front Left Chest Print Patch: 0.095 x 0.111 m (wearer's left chest = viewer RIGHT on +Z front = +X in Blender!)
    front_patch = create_conformal_patch(
        "FrontPrintPatch",
        x_center=+0.098,
        z_center=+0.156,
        width_m=0.095,
        height_m=0.111,
        nx=14,
        nz=16,
        is_front=True,
        offset_m=patch_offset_m,
    )

    # Back Upper-to-Mid Graphic Print Patch: 0.412 x 0.505 m (exact 2600:3188 / 900:1104 aspect ratio!)
    # Positioned high on upper back (Z = -0.2145 to +0.2905 m, 100% raycast hits below shoulder crest!)
    # so the wide circular sky globe spans across & slightly past both shoulder blades,
    # with the borderless Ephemeris cleanly underneath!
    back_patch = create_conformal_patch(
        "BackPrintPatch",
        x_center=0.0,
        z_center=+0.038,
        width_m=0.412,
        height_m=0.505,
        nx=26,
        nz=30,
        is_front=False,
        offset_m=patch_offset_m,
    )

    # --- 4. Clean Three.js-Ready Materials (authentic dark Comfort Colors Pepper default, cleanly tintable!) ---
    mat_fabric = bpy.data.materials.new("TeeFabric")
    mat_fabric.use_nodes = True
    bsdf_f = mat_fabric.node_tree.nodes.get("Principled BSDF")
    bsdf_f.inputs["Base Color"].default_value = (0.032, 0.031, 0.034, 1.0)
    bsdf_f.inputs["Roughness"].default_value = 0.90
    bsdf_f.inputs["Metallic"].default_value = 0.0
    if "Sheen Weight" in bsdf_f.inputs:
        bsdf_f.inputs["Sheen Weight"].default_value = 0.22
        bsdf_f.inputs["Sheen Roughness"].default_value = 0.65
    body_obj.data.materials.append(mat_fabric)

    mat_collar = bpy.data.materials.new("TeeCollar")
    mat_collar.use_nodes = True
    bsdf_c = mat_collar.node_tree.nodes.get("Principled BSDF")
    bsdf_c.inputs["Base Color"].default_value = (0.029, 0.028, 0.031, 1.0)
    bsdf_c.inputs["Roughness"].default_value = 0.92
    bsdf_c.inputs["Metallic"].default_value = 0.0
    if "Sheen Weight" in bsdf_c.inputs:
        bsdf_c.inputs["Sheen Weight"].default_value = 0.24
    collar_obj.data.materials.append(mat_collar)

    for patch_obj, mname in ((front_patch, "FrontPrintMat"), (back_patch, "BackPrintMat")):
        mp = bpy.data.materials.new(mname)
        mp.use_nodes = True
        bsdf_p = mp.node_tree.nodes.get("Principled BSDF")
        bsdf_p.inputs["Base Color"].default_value = (0.85, 0.72, 0.40, 1.0)
        bsdf_p.inputs["Roughness"].default_value = 0.72
        bsdf_p.inputs["Metallic"].default_value = 0.05
        patch_obj.data.materials.append(mp)

    return body_obj, collar_obj, front_patch, back_patch


def build_export_and_verify_tee_glb():
    print("\n=== PART 2: SCULPTED HEAVYWEIGHT BOXY T-SHIRT GLB ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body_obj, collar_obj, front_patch, back_patch = build_heavyweight_tee_meshes(patch_offset_m=0.0016)

    total_tris = 0
    for o in (body_obj, collar_obj, front_patch, back_patch):
        o.data.calc_loop_triangles()
        tris = len(o.data.loop_triangles)
        total_tris += tris
        print(f"[GLB Mesh] {o.name}: {len(o.data.vertices)} verts, {tris} tris, mat={o.data.materials[0].name}")
    print(f"[GLB Total] {total_tris} triangles")

    os.makedirs(MODEL_DIR, exist_ok=True)
    glb_path = os.path.join(MODEL_DIR, "heavyweight-tee.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    glb_size = os.path.getsize(glb_path)
    print(f"[GLB Exported] {glb_path} ({glb_size} bytes = {glb_size/1024:.1f} KB)")

    # --- RE-IMPORT VERIFICATION & CYCLES TURNTABLE QA RENDER ---
    scene = reset_cycles_scene(exposure=-0.25, max_bounces=6, transmission_bounces=4)
    world = bpy.data.worlds.new("TeeQAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.015, 0.015, 0.017, 1.0)
    bg.inputs["Strength"].default_value = 0.30

    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    print(f"[GLB Re-Import] Loaded {len(imported_objs)} meshes:")
    for o in imported_objs:
        bb = [o.matrix_world @ Vector(b) for b in o.bound_box]
        mins = Vector((min(p.x for p in bb), min(p.y for p in bb), min(p.z for p in bb)))
        maxs = Vector((max(p.x for p in bb), max(p.y for p in bb), max(p.z for p in bb)))
        size = maxs - mins
        print(f"  - {o.name} | mats={[m.name for m in o.data.materials]} | size=({size.x:.3f}, {size.y:.3f}, {size.z:.3f}) m")

    def apply_qa_graphic(obj_name, img_path, mask_path):
        obj = bpy.data.objects.get(obj_name)
        if obj is None:
            return
        obj.visible_shadow = False
        mat = obj.data.materials[0]
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        tc = nt.nodes.new("ShaderNodeTexCoord")

        msk = nt.nodes.new("ShaderNodeTexImage")
        msk.image = bpy.data.images.load(mask_path, check_existing=True)
        msk.image.colorspace_settings.name = "Non-Color"
        msk.extension = "CLIP"

        bsdf.inputs["Base Color"].default_value = (0.90, 0.72, 0.30, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.55
        bsdf.inputs["Metallic"].default_value = 0.35

        nt.links.new(tc.outputs["UV"], msk.inputs["Vector"])
        nt.links.new(msk.outputs["Color"], bsdf.inputs["Alpha"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    apply_qa_graphic("FrontPrintPatch", BACK_TEX, BACK_MASK)
    apply_qa_graphic("BackPrintPatch", FRONT_TEX, FRONT_MASK)

    front_root = bpy.data.objects.new("TeeQA_FrontRoot", None)
    bpy.context.collection.objects.link(front_root)
    front_root.location = (-0.52, 0.0, 0.0)

    back_root = bpy.data.objects.new("TeeQA_BackRoot", None)
    bpy.context.collection.objects.link(back_root)
    back_root.location = (+0.52, 0.0, 0.0)
    back_root.rotation_euler = Euler((0.0, 0.0, math.pi), "XYZ")

    for o in imported_objs:
        o.parent = front_root
        dup = o.copy()
        dup.data = o.data.copy()
        bpy.context.collection.objects.link(dup)
        dup.parent = back_root

    bpy.ops.object.light_add(type="AREA", location=(-1.1, -1.7, 0.9))
    l1 = bpy.context.active_object
    l1.data.size = 1.2
    l1.data.energy = 85.0
    l1.data.color = (1.0, 0.95, 0.88)
    aim_object_at(l1, (0.0, 0.0, 0.0))

    bpy.ops.object.light_add(type="AREA", location=(1.2, -1.5, 0.5))
    l2 = bpy.context.active_object
    l2.data.size = 1.4
    l2.data.energy = 38.0
    l2.data.color = (0.90, 0.94, 1.0)
    aim_object_at(l2, (0.0, 0.0, 0.0))

    bpy.ops.object.light_add(type="AREA", location=(0.0, 1.1, 1.2))
    l3 = bpy.context.active_object
    l3.data.size = 1.8
    l3.data.energy = 55.0
    l3.data.color = (1.0, 0.92, 0.80)
    aim_object_at(l3, (0.0, 0.0, 0.0))

    bpy.ops.object.camera_add(location=(0.0, -3.45, 0.02))
    cam = bpy.context.active_object
    cam.data.lens = 58.0
    aim_object_at(cam, (0.0, 0.0, 0.0))
    scene.camera = cam

    qa_path = os.path.join(QA_DIR, "tee_glb_qa.jpg")
    render_still(scene, qa_path, 1600, 900, samples=64)
    return {
        "glbPath": glb_path,
        "glbBytes": glb_size,
        "totalTris": total_tris,
        "qaPath": qa_path,
    }


# =============================================================================
# PART 3: REAL MATERIAL COTTON STUDIO PROOF (1200x900)
# =============================================================================

def make_real_6oz_cotton_shader(name="ComfortColors1717Pepper", is_collar=False):
    """
    Photorealistic Comfort Colors 1717 6.1oz garment-dyed Pepper cotton jersey:
      - Deep authentic charcoal-Pepper pigment dye with mineral seam/fold wash
      - Crisp multi-scale ring-spun jersey knit courses & wales bump
      - Subtle charcoal cotton microfiber sheen (never washed-out gray!)
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    m_knit = nt.nodes.new("ShaderNodeMapping")
    if is_collar:
        m_knit.inputs["Scale"].default_value = (155.0, 26.0, 1.0)
    else:
        # Fine authentic 6.1oz ring-spun cotton jersey interlocking knit (fine micro-weave, NOT corduroy!)
        m_knit.inputs["Scale"].default_value = (920.0, 1100.0, 1.0)

    w_vert = nt.nodes.new("ShaderNodeTexWave")
    w_vert.wave_type = "BANDS"
    w_vert.bands_direction = "X"
    w_vert.wave_profile = "SIN"
    w_vert.inputs["Scale"].default_value = 1.0
    w_vert.inputs["Distortion"].default_value = 2.4
    w_vert.inputs["Detail"].default_value = 4.0

    w_horiz = nt.nodes.new("ShaderNodeTexWave")
    w_horiz.wave_type = "BANDS"
    w_horiz.bands_direction = "Y"
    w_horiz.wave_profile = "SIN"
    w_horiz.inputs["Scale"].default_value = 1.15
    w_horiz.inputs["Distortion"].default_value = 2.2

    math_weave = nt.nodes.new("ShaderNodeMath")
    math_weave.operation = "MULTIPLY"

    slub = nt.nodes.new("ShaderNodeTexNoise")
    slub.inputs["Scale"].default_value = 420.0
    slub.inputs["Detail"].default_value = 12.0
    slub.inputs["Roughness"].default_value = 0.80

    pigment = nt.nodes.new("ShaderNodeTexNoise")
    pigment.inputs["Scale"].default_value = 16.0
    pigment.inputs["Detail"].default_value = 10.0
    pigment.inputs["Roughness"].default_value = 0.68

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 12
    ao.inputs["Distance"].default_value = 0.055

    # Authentic deep Comfort Colors 1717 Pepper linear albedo (rich washed charcoal!)
    ramp_dye = nt.nodes.new("ShaderNodeValToRGB")
    ramp_dye.color_ramp.elements[0].position = 0.18
    ramp_dye.color_ramp.elements[0].color = (0.011, 0.011, 0.012, 1.0)
    e_m = ramp_dye.color_ramp.elements.new(0.55)
    e_m.color = (0.021, 0.020, 0.022, 1.0)
    ramp_dye.color_ramp.elements[-1].position = 0.86
    ramp_dye.color_ramp.elements[-1].color = (0.036, 0.035, 0.038, 1.0)

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.65

    math_w_scale = nt.nodes.new("ShaderNodeMath")
    math_w_scale.operation = "MULTIPLY"
    math_w_scale.inputs[1].default_value = 0.55 if not is_collar else 1.0

    math_b = nt.nodes.new("ShaderNodeMath")
    math_b.operation = "ADD"

    bump_weave = nt.nodes.new("ShaderNodeBump")
    bump_weave.inputs["Strength"].default_value = 0.45 if is_collar else 0.32
    bump_weave.inputs["Distance"].default_value = 0.00042

    bsdf.inputs["Roughness"].default_value = 0.94
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.22
        bsdf.inputs["Sheen Roughness"].default_value = 0.65
        bsdf.inputs["Sheen Tint"].default_value = (0.38, 0.38, 0.39, 1.0)

    nt.links.new(tc.outputs["UV"], m_knit.inputs["Vector"])
    nt.links.new(m_knit.outputs["Vector"], w_vert.inputs["Vector"])
    nt.links.new(m_knit.outputs["Vector"], w_horiz.inputs["Vector"])
    nt.links.new(w_vert.outputs["Fac"], math_weave.inputs[0])
    nt.links.new(w_horiz.outputs["Fac"], math_weave.inputs[1])

    nt.links.new(tc.outputs["Object"], slub.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], pigment.inputs["Vector"])
    nt.links.new(pigment.outputs["Fac"], ramp_dye.inputs["Fac"])
    nt.links.new(ramp_dye.outputs["Color"], mix_ao.inputs["A"])
    nt.links.new(ao.outputs["Color"], mix_ao.inputs["B"])
    nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])

    nt.links.new(math_weave.outputs["Value"], math_w_scale.inputs[0])
    nt.links.new(math_w_scale.outputs["Value"], math_b.inputs[0])
    nt.links.new(slub.outputs["Fac"], math_b.inputs[1])
    nt.links.new(math_b.outputs["Value"], bump_weave.inputs["Height"])
    nt.links.new(bump_weave.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_cotton_gold_screenprint_mat(mask_path):
    """Crisp metallic antique-gold screenprint ink bonded directly into the cotton knit fibers (zero floating shadow!)."""
    mat = bpy.data.materials.new("GoldScreenprintOnCotton")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    msk = nt.nodes.new("ShaderNodeTexImage")
    msk.image = bpy.data.images.load(mask_path, check_existing=True)
    msk.image.colorspace_settings.name = "Non-Color"
    msk.extension = "CLIP"

    # Tighten alpha threshold cleanly so zero dark halo / box ever appears around the print!
    ramp_alpha = nt.nodes.new("ShaderNodeValToRGB")
    ramp_alpha.color_ramp.elements[0].position = 0.14
    ramp_alpha.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_alpha.color_ramp.elements[1].position = 0.42
    ramp_alpha.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)

    # Cotton knit weave telegraphing subtly through the gold screenprint ink!
    m_knit = nt.nodes.new("ShaderNodeMapping")
    m_knit.inputs["Scale"].default_value = (130.0, 155.0, 1.0)
    w1 = nt.nodes.new("ShaderNodeTexWave")
    w1.bands_direction = "X"
    w1.inputs["Distortion"].default_value = 1.4
    w2 = nt.nodes.new("ShaderNodeTexWave")
    w2.bands_direction = "Y"
    w2.inputs["Distortion"].default_value = 1.2
    m_mul = nt.nodes.new("ShaderNodeMath")
    m_mul.operation = "MULTIPLY"

    ink_noise = nt.nodes.new("ShaderNodeTexNoise")
    ink_noise.inputs["Scale"].default_value = 460.0
    ink_noise.inputs["Detail"].default_value = 6.0

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.25
    ramp_r.color_ramp.elements[0].color = (0.28, 0.28, 0.28, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.80
    ramp_r.color_ramp.elements[1].color = (0.46, 0.46, 0.46, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.0003

    bsdf.inputs["Base Color"].default_value = (0.90, 0.70, 0.26, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.62

    nt.links.new(tc.outputs["UV"], msk.inputs["Vector"])
    nt.links.new(msk.outputs["Color"], ramp_alpha.inputs["Fac"])
    nt.links.new(tc.outputs["UV"], m_knit.inputs["Vector"])
    nt.links.new(m_knit.outputs["Vector"], w1.inputs["Vector"])
    nt.links.new(m_knit.outputs["Vector"], w2.inputs["Vector"])
    nt.links.new(w1.outputs["Fac"], m_mul.inputs[0])
    nt.links.new(w2.outputs["Fac"], m_mul.inputs[1])
    nt.links.new(tc.outputs["Object"], ink_noise.inputs["Vector"])
    nt.links.new(ink_noise.outputs["Fac"], ramp_r.inputs["Fac"])

    nt.links.new(m_mul.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(ramp_alpha.outputs["Color"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_collar_double_needle_stitches(collar_obj, body_obj):
    """Creates real tactile 3D twin-needle topstitching threads along the base of the ribbed crewneck collar!"""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_body = body_obj.evaluated_get(depsgraph)
    bvh = BVHTree.FromObject(eval_body, depsgraph)

    # Extract bottom outer edge ring of collar (near z_offset = -0.0135)
    # Sample 110 individual thread dashes along two parallel twin-needle tracks just below the collar seam!
    stitch_mat = bpy.data.materials.new("TwinNeedleCottonThread")
    stitch_mat.use_nodes = True
    bsdf = stitch_mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.048, 0.046, 0.050, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.78

    mesh = bpy.data.meshes.new("CollarDoubleNeedleStitch")
    obj = bpy.data.objects.new("CollarDoubleNeedleStitch", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    n_stitches = 88
    for row_offset_z in (-0.021, -0.0255):
        for i in range(n_stitches):
            # Front/side visible arc around neck (theta from -15 to 195 deg -> st <= 0.25)
            th0 = (i / float(n_stitches)) * 2.0 * math.pi
            th1 = ((i + 0.62) / float(n_stitches)) * 2.0 * math.pi
            p0_base = eval_torso_point(0.992, th0) + Vector((0, 0, row_offset_z))
            p1_base = eval_torso_point(0.992, th1) + Vector((0, 0, row_offset_z))

            # Project onto body surface + 0.45 mm thread loft
            loc0, n0, _, _ = bvh.find_nearest(p0_base)
            loc1, n1, _, _ = bvh.find_nearest(p1_base)
            if loc0 is None or loc1 is None:
                continue
            a = loc0 + n0.normalized() * 0.00055
            b = loc1 + n1.normalized() * 0.00055
            seg = b - a
            if seg.length < 1e-4:
                continue
            side = seg.cross(n0.normalized()).normalized() * 0.00045
            up = n0.normalized() * 0.00045
            # Tiny 4-sided raised thread dash
            v0 = bm.verts.new(a - side)
            v1 = bm.verts.new(a + side)
            v2 = bm.verts.new(b + side)
            v3 = bm.verts.new(b - side)
            v4 = bm.verts.new(a + up)
            v5 = bm.verts.new(b + up)
            bm.faces.new([v0, v4, v5, v3])
            bm.faces.new([v4, v1, v2, v5])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(obj, True)
    obj.data.materials.append(stitch_mat)
    return obj


def build_and_render_real_material_proof():
    print("\n=== PART 3: REAL MATERIAL COTTON STUDIO PROOF (1200x900) ===")
    scene = reset_cycles_scene(exposure=-0.55, max_bounces=8, transmission_bounces=4)
    world = bpy.data.worlds.new("CottonStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.008, 0.008, 0.009, 1.0)
    bg.inputs["Strength"].default_value = 0.06

    # Ultra-tight patch offset (0.3 mm) + NO shadow casting so gold ink sits IN the cotton weave with zero floating shadow!
    body_obj, collar_obj, front_patch, back_patch = build_heavyweight_tee_meshes(patch_offset_m=0.0003)
    front_patch.visible_shadow = False
    back_patch.visible_shadow = False

    stitches = create_collar_double_needle_stitches(collar_obj, body_obj)

    cotton_mat = make_real_6oz_cotton_shader("ComfortColors1717PepperBody", is_collar=False)
    collar_mat = make_real_6oz_cotton_shader("ComfortColors1717PepperCollar", is_collar=True)
    gold_ink_front = make_cotton_gold_screenprint_mat(BACK_MASK)
    gold_ink_back = make_cotton_gold_screenprint_mat(FRONT_MASK)

    body_obj.data.materials[0] = cotton_mat
    collar_obj.data.materials[0] = collar_mat
    front_patch.data.materials[0] = gold_ink_front
    back_patch.data.materials[0] = gold_ink_back

    root = bpy.data.objects.new("MaterialProofRoot", None)
    bpy.context.collection.objects.link(root)
    for o in (body_obj, collar_obj, front_patch, back_patch, stitches):
        o.parent = root
    root.rotation_euler = Euler((math.radians(-5.0), math.radians(2.0), math.radians(-14.0)), "XYZ")

    # Dark moody editorial studio backdrop behind the garment
    bpy.ops.mesh.primitive_plane_add(size=3.0, location=(0.0, 0.65, 0.15), rotation=(math.pi / 2, 0.0, 0.0))
    bg_wall = bpy.context.active_object
    bg_mat = bpy.data.materials.new("StudioCharcoalBG")
    bg_mat.use_nodes = True
    bg_mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.009, 0.009, 0.010, 1.0)
    bg_mat.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.94
    bg_wall.data.materials.append(bg_mat)

    # Sculptural raking side-key lighting to reveal 6.1oz ring-spun jersey weave, ribbed collar, twin-needle stitching & gold ink sheen!
    bpy.ops.object.light_add(type="AREA", location=(-0.62, -0.32, 0.34))
    key = bpy.context.active_object
    key.data.shape = "RECTANGLE"
    key.data.size = 0.26
    key.data.size_y = 0.38
    key.data.energy = 14.5
    key.data.color = (1.0, 0.90, 0.74)
    aim_object_at(key, (0.05, -0.09, 0.19))

    # Gentle cool-charcoal fill from front-right (subtle!)
    bpy.ops.object.light_add(type="AREA", location=(0.50, -0.52, 0.22))
    fill = bpy.context.active_object
    fill.data.shape = "RECTANGLE"
    fill.data.size = 0.55
    fill.data.size_y = 0.45
    fill.data.energy = 2.8
    fill.data.color = (0.90, 0.93, 1.0)
    aim_object_at(fill, (0.04, -0.08, 0.19))

    # Controlled warm editorial rim light skimming the ribbed crewneck collar & shoulder edge without blowing out top!
    bpy.ops.object.light_add(type="AREA", location=(-0.10, 0.32, 0.58))
    rim = bpy.context.active_object
    rim.data.shape = "RECTANGLE"
    rim.data.size = 0.48
    rim.data.size_y = 0.16
    rim.data.energy = 6.5
    rim.data.color = (1.0, 0.87, 0.66)
    aim_object_at(rim, (0.04, -0.02, 0.28))

    # Editorial macro-3/4 framing showing ribbed crewneck collar + twin-needle stitching + shoulder drape + gold chest print!
    cam_loc = Vector((0.04, -0.84, 0.22))
    cam_tgt = Vector((0.045, -0.08, 0.215))
    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.active_object
    cam.data.lens = 78.0
    cam.data.sensor_width = 36.0
    aim_object_at(cam, cam_tgt)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (Vector((0.085, -0.095, 0.165)) - cam_loc).length
    cam.data.dof.aperture_fstop = 3.5
    cam.data.dof.aperture_blades = 9
    scene.camera = cam

    out_path = os.path.join(MOCKUP_DIR, "tee-real-material-v3.jpg")
    render_still(scene, out_path, 1200, 900, samples=112)
    return out_path


def main():
    only = parse_only_arg()
    print(f"[Pathfindr Blender Studio] Running build_store_blender_assets.py (mode={only})")

    if only in ("all", "altar"):
        build_and_render_esoteric_altar()
    if only in ("all", "tee"):
        build_export_and_verify_tee_glb()
    if only in ("all", "material"):
        build_and_render_real_material_proof()

    print("\n[Pathfindr Blender Studio] ALL REQUESTED DELIVERABLES COMPLETE!")


if __name__ == "__main__":
    main()
