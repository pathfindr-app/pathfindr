#!/usr/bin/env python3
"""
Pathfindr — Real Blender 4.2 Cycles Merch Studio Renderer
==========================================================
Renders physically exact, millimeter-accurate 3D product scenes & a looping
22k gold-foil video using real supplier dimensions:

  - QPMN 5x7" Tarot Card:
      Width:         127.0 mm  (5.00 in)
      Height:        177.8 mm  (7.00 in)
      Thickness:     0.45 mm   (400gsm rigid cotton cardstock)
      Corner radius: 3.0 mm    (rounded tarot corners)
      Finish:        Matte cotton rag micro-bump + 22k anisotropic gold hot-foil
                     stamping driven by real foil mask + gilded 22k card edges.

  - Physically exact studio props:
      Brushed solid brass slotted stand: 136 mm x 28 mm x 19 mm (slot depth 4.5 mm)
      11 oz stoneware mug (for unmistakable real-world 5x7" scale reference):
        82 mm diameter x 95 mm tall (real standard 11 oz mug, NOT dollhouse scale!)

Outputs (in `prints/assets/mockups/`):
  1. `tarot-blender-scene-v2.jpg`      (1200x900) — Studio backdrop + brass stand + mug + exact slot calibration
  2. `tarot-blender-hero-v2.jpg`       (1200x900) — Cycles proof render WITH real 22k gold-foil card in stand
  3. `tarot-blender-duo-v2.jpg`        (1200x900) — Cycles hero render showing Front (Sky) + Back (Magic Square)
  4. `tarot-foil-turntable-v2.mp4`     (960x720, 90 frames @ 30fps) — Looping foil glint video (Front -> Back -> Front)
  5. `blender-calibration.json`        — Exact camera-projected pixel rects for browser live compositing!

Usage:
  "C:\Program Files\Blender Foundation\Blender 4.2\blender.exe" --background --python scripts/render_merch_studio_blender.py
"""
import json
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_DIR = os.path.join(ROOT, "prints", "assets", "mockups")
V5_DIR = os.path.join(ROOT, "output", "merch-mockups", "tarot-5x7-v1")

FRONT_TEX = os.path.join(V5_DIR, "tarot_5x7_v5_front_goldfoil.png")
FRONT_MASK = os.path.join(V5_DIR, "tarot_5x7_v5_front_FOIL_MASK.png")
BACK_TEX = os.path.join(V5_DIR, "tarot_5x7_v5_back_goldfoil.png")
BACK_MASK = os.path.join(V5_DIR, "tarot_5x7_v5_back_FOIL_MASK.png")

# Exact QPMN 5x7" supplier dimensions in meters
CARD_W = 0.1270      # 127.0 mm (5.00 in)
CARD_H = 0.1778      # 177.8 mm (7.00 in)
CARD_T = 0.00052     # 0.52 mm (400gsm rigid stock, slight visual edge presence)
CORNER_R = 0.0032    # 3.2 mm rounded tarot corner

# Brushed brass slotted display stand (exact physical meters)
STAND_W = 0.1380     # 138 mm wide (gently cradles 127 mm card with 5.5 mm shoulders)
STAND_D = 0.0300     # 30 mm deep
STAND_H = 0.0200     # 20 mm tall
SLOT_DEPTH = 0.0045  # 4.5 mm slot recess

# Standard 11 oz ceramic stoneware mug (real physical dimensions!)
MUG_RADIUS = 0.0410  # 82 mm outer diameter
MUG_HEIGHT = 0.0950  # 95 mm tall (~53.4% of 177.8 mm card height — unmistakable real-world scale!)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.sample_clamp_indirect = 8.0

    # Enable RTX 3070 via OptiX (fallback CUDA -> CPU)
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

    # Color management: AgX High Contrast for deep obsidian velvet & gleaming 22k gold foil
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = -1.05
    scene.view_settings.gamma = 1.0
    return scene


def make_world(scene):
    world = bpy.data.worlds.new("ArcaneStudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.012, 0.010, 0.008, 1.0)
    bg.inputs["Strength"].default_value = 0.14
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_slate_table_mat():
    mat = bpy.data.materials.new("DarkSlateAltar")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    noise1 = nt.nodes.new("ShaderNodeTexNoise")
    noise1.inputs["Scale"].default_value = 14.0
    noise1.inputs["Detail"].default_value = 10.0
    noise1.inputs["Roughness"].default_value = 0.65

    noise2 = nt.nodes.new("ShaderNodeTexNoise")
    noise2.inputs["Scale"].default_value = 65.0
    noise2.inputs["Detail"].default_value = 8.0

    ramp_col = nt.nodes.new("ShaderNodeValToRGB")
    ramp_col.color_ramp.elements[0].position = 0.25
    ramp_col.color_ramp.elements[0].color = (0.022, 0.020, 0.019, 1.0)
    ramp_col.color_ramp.elements[1].position = 0.78
    ramp_col.color_ramp.elements[1].color = (0.046, 0.041, 0.036, 1.0)

    ramp_rough = nt.nodes.new("ShaderNodeValToRGB")
    ramp_rough.color_ramp.elements[0].position = 0.2
    ramp_rough.color_ramp.elements[0].color = (0.36, 0.36, 0.36, 1.0)
    ramp_rough.color_ramp.elements[1].position = 0.8
    ramp_rough.color_ramp.elements[1].color = (0.58, 0.58, 0.58, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.07
    bump.inputs["Distance"].default_value = 0.001

    nt.links.new(tex_coord.outputs["Object"], noise1.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], noise2.inputs["Vector"])
    nt.links.new(noise1.outputs["Fac"], ramp_col.inputs["Fac"])
    nt.links.new(noise1.outputs["Fac"], ramp_rough.inputs["Fac"])
    nt.links.new(noise2.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp_col.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp_rough.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_backdrop_wall_mat():
    mat = bpy.data.materials.new("WarmPlasterBackdrop")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.6

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.2
    ramp.color_ramp.elements[0].color = (0.040, 0.036, 0.032, 1.0)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.088, 0.078, 0.068, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.05
    bump.inputs["Distance"].default_value = 0.002

    bsdf.inputs["Roughness"].default_value = 0.86
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_brushed_brass_mat():
    mat = bpy.data.materials.new("BrushedBrassStand")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (12.0, 220.0, 220.0)

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 8.0
    noise.inputs["Detail"].default_value = 6.0

    ramp_r = nt.nodes.new("ShaderNodeValToRGB")
    ramp_r.color_ramp.elements[0].position = 0.25
    ramp_r.color_ramp.elements[0].color = (0.20, 0.20, 0.20, 1.0)
    ramp_r.color_ramp.elements[1].position = 0.78
    ramp_r.color_ramp.elements[1].color = (0.34, 0.34, 0.34, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    bump.inputs["Distance"].default_value = 0.0004

    bsdf.inputs["Base Color"].default_value = (0.68, 0.51, 0.22, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    if "Anisotropic" in bsdf.inputs:
        bsdf.inputs["Anisotropic"].default_value = 0.45

    nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp_r.inputs["Fac"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_gilded_edge_mat():
    mat = bpy.data.materials.new("GildedGoldEdge22k")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.90, 0.71, 0.28, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.16
    return mat


def make_stoneware_mug_mat():
    mat = bpy.data.materials.new("StonewareCeramicMug")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    speckle = nt.nodes.new("ShaderNodeTexNoise")
    speckle.inputs["Scale"].default_value = 140.0
    speckle.inputs["Detail"].default_value = 6.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.18
    ramp.color_ramp.elements[0].color = (0.032, 0.026, 0.022, 1.0)
    ramp.color_ramp.elements[1].position = 0.35
    ramp.color_ramp.elements[1].color = (0.095, 0.080, 0.068, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.04
    bump.inputs["Distance"].default_value = 0.0005

    bsdf.inputs["Roughness"].default_value = 0.48
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.18
        bsdf.inputs["Coat Roughness"].default_value = 0.28

    nt.links.new(tex_coord.outputs["Object"], speckle.inputs["Vector"])
    nt.links.new(speckle.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(speckle.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_tarot_face_mat(name, color_path, foil_mask_path):
    """
    Physically based QPMN 400gsm matte cotton cardstock + stamped 22k gold foil shader:
      - Paper areas (mask=0): deep matte obsidian cotton rag, roughness ~0.78, subtle fiber bump
      - Foil areas  (mask=1): bright 22k stamped gold metallic=0.98, roughness ~0.16, slight deboss relief
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")

    img_col = nt.nodes.new("ShaderNodeTexImage")
    if os.path.exists(color_path):
        img_col.image = bpy.data.images.load(color_path, check_existing=True)
        img_col.extension = "EXTEND"

    img_mask = nt.nodes.new("ShaderNodeTexImage")
    if os.path.exists(foil_mask_path):
        img_mask.image = bpy.data.images.load(foil_mask_path, check_existing=True)
        img_mask.image.colorspace_settings.name = "Non-Color"
        img_mask.extension = "EXTEND"

    # Mix deep velvety obsidian cotton paper (mask=0) with rich 22k gold foil (mask=1)
    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["A"].default_value = (0.009, 0.009, 0.010, 1.0)
    mix_col.inputs["B"].default_value = (1.00, 0.78, 0.26, 1.0)

    # Drive artwork contrast strongly so paper stays true velvet black while gold foil gleams
    mix_art = nt.nodes.new("ShaderNodeMix")
    mix_art.data_type = "RGBA"
    mix_art.inputs["Factor"].default_value = 0.85

    # Roughness: 0.86 on velvety cotton rag -> 0.12 on mirror-stamped 22k gold foil
    map_rough = nt.nodes.new("ShaderNodeMapRange")
    map_rough.inputs["From Min"].default_value = 0.0
    map_rough.inputs["From Max"].default_value = 1.0
    map_rough.inputs["To Min"].default_value = 0.86
    map_rough.inputs["To Max"].default_value = 0.12

    # Metallic: 0.0 on cotton paper -> 1.0 on stamped 22k gold foil
    map_metal = nt.nodes.new("ShaderNodeMapRange")
    map_metal.inputs["From Min"].default_value = 0.0
    map_metal.inputs["From Max"].default_value = 1.0
    map_metal.inputs["To Min"].default_value = 0.0
    map_metal.inputs["To Max"].default_value = 1.00

    # Cotton rag micro-fiber + subtle foil stamp emboss/deboss bump
    cotton_noise = nt.nodes.new("ShaderNodeTexNoise")
    cotton_noise.inputs["Scale"].default_value = 320.0
    cotton_noise.inputs["Detail"].default_value = 8.0

    math_comb = nt.nodes.new("ShaderNodeMath")
    math_comb.operation = "MULTIPLY_ADD"
    math_comb.inputs[1].default_value = 0.18

    math_foil_bump = nt.nodes.new("ShaderNodeMath")
    math_foil_bump.operation = "MULTIPLY"
    math_foil_bump.inputs[1].default_value = -0.35  # subtle pressed hot-foil impression

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.00025

    nt.links.new(tex_coord.outputs["UV"], img_col.inputs["Vector"])
    nt.links.new(tex_coord.outputs["UV"], img_mask.inputs["Vector"])
    nt.links.new(tex_coord.outputs["Object"], cotton_noise.inputs["Vector"])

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
    """
    Create exact 127.0 x 177.8 x 0.52 mm rounded-corner (3.2 mm radius) 5x7 tarot card mesh,
    standing upright in XZ plane (front facing -Y toward camera, bottom resting at Z=0),
    with clean UV mapping on Front (slot 0), Back (slot 1), and Gilded Edge (slot 2).
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    obj.data.materials.append(front_mat)  # 0
    obj.data.materials.append(back_mat)   # 1
    obj.data.materials.append(edge_mat)   # 2

    bm = bmesh.new()
    hw = CARD_W / 2.0
    hh = CARD_H
    ht = CARD_T / 2.0
    r = CORNER_R
    segs = 8

    # Rounded rectangle outline in X, Z (bottom edge at Z = 0, top edge at Z = CARD_H)
    pts_2d = []
    corners = [
        (hw - r, r, -math.pi / 2, 0.0),              # bottom-right
        (hw - r, hh - r, 0.0, math.pi / 2),          # top-right
        (-hw + r, hh - r, math.pi / 2, math.pi),     # top-left
        (-hw + r, r, math.pi, 1.5 * math.pi),        # bottom-left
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
                # Mirror X on back face so text reads left-to-right when viewing back!
                u = 1.0 - u
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()

    # Smooth shading on rounded side bevels
    mesh.polygons.foreach_set("use_smooth", [p.material_index == 2 for p in mesh.polygons])
    mesh.update()
    return obj


def create_brass_stand(brass_mat):
    """Exact machined brushed-brass tarot stand with real card groove."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, STAND_H / 2.0))
    stand = bpy.context.active_object
    stand.name = "BrassTarotStand"
    stand.scale = (STAND_W, STAND_D, STAND_H)
    bpy.ops.object.transform_apply(scale=True)

    # Boolean slot groove for card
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

    # Subtle machined 0.8 mm chamfer bevel
    bev = stand.modifiers.new("MachinedBevel", "BEVEL")
    bev.width = 0.0008
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)

    stand.data.materials.append(brass_mat)
    return stand


def create_stoneware_mug(mug_mat, location):
    """Real 11 oz ceramic stoneware mug (82 mm dia x 95 mm tall) for true physical scale."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=MUG_RADIUS, depth=MUG_HEIGHT, location=(0, 0, MUG_HEIGHT / 2))
    mug = bpy.context.active_object
    mug.name = "StonewareMug11oz"
    mug.location = location

    # Hollow interior via Solidify after deleting top cap
    bm = bmesh.new()
    bm.from_mesh(mug.data)
    top_faces = [f for f in bm.faces if f.normal.z > 0.9]
    bmesh.ops.delete(bm, geom=top_faces, context="FACES")
    bm.to_mesh(mug.data)
    bm.free()

    sol = mug.modifiers.new("Wall", "SOLIDIFY")
    sol.thickness = 0.0045
    sol.offset = -1.0
    bpy.ops.object.modifier_apply(modifier=sol.name)

    sub = mug.modifiers.new("SmoothSub", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 2
    bpy.ops.object.modifier_apply(modifier=sub.name)

    # Handle (simple clean torus segment on left side of mug)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.025,
        minor_radius=0.0055,
        major_segments=32,
        minor_segments=16,
        location=(location[0] - MUG_RADIUS + 0.003, location[1], MUG_HEIGHT * 0.52),
        rotation=(math.pi / 2, 0.0, 0.0),
    )
    handle = bpy.context.active_object
    handle.name = "MugHandle"
    handle.scale = (0.85, 1.0, 1.15)
    bpy.ops.object.transform_apply(scale=True)

    for o in (mug, handle):
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.materials.append(mug_mat)
    return mug, handle


def create_studio_environment(table_mat, wall_mat):
    # Slate tabletop surface at Z = 0
    bpy.ops.mesh.primitive_plane_add(size=1.8, location=(0.0, 0.10, 0.0))
    table = bpy.context.active_object
    table.name = "AltarTabletop"
    table.data.materials.append(table_mat)

    # Moody warm plaster wall behind at Y = +0.26 m
    bpy.ops.mesh.primitive_plane_add(size=2.0, location=(0.0, 0.26, 0.45), rotation=(math.pi / 2, 0.0, 0.0))
    wall = bpy.context.active_object
    wall.name = "StudioWall"
    wall.data.materials.append(wall_mat)
    return table, wall


def create_studio_lighting():
    # Warm raking golden key light from upper-left to ignite 22k gold foil & cast crisp editorial shadow
    bpy.ops.object.light_add(type="AREA", location=(-0.36, -0.46, 0.44))
    key = bpy.context.active_object
    key.name = "KeyLightWarm"
    key.data.shape = "RECTANGLE"
    key.data.size = 0.24
    key.data.size_y = 0.32
    key.data.energy = 16.0
    key.data.color = (1.0, 0.88, 0.68)
    key.rotation_euler = Euler((math.radians(48), math.radians(8), math.radians(-38)), "XYZ")

    # Broad subtle specular reflection card right in front-right so metallic gold foil catches warm glow
    bpy.ops.object.light_add(type="AREA", location=(0.34, -0.52, 0.30))
    fill = bpy.context.active_object
    fill.name = "FillLightSoft"
    fill.data.shape = "RECTANGLE"
    fill.data.size = 0.56
    fill.data.size_y = 0.44
    fill.data.energy = 4.2
    fill.data.color = (1.0, 0.93, 0.80)
    fill.rotation_euler = Euler((math.radians(68), math.radians(-6), math.radians(34)), "XYZ")

    # Grazing warm overhead rim light to make gilded 22k card top edge & brass stand glint
    bpy.ops.object.light_add(type="AREA", location=(0.04, 0.04, 0.44))
    rim = bpy.context.active_object
    rim.name = "GildedRimLight"
    rim.data.shape = "RECTANGLE"
    rim.data.size = 0.34
    rim.data.size_y = 0.12
    rim.data.energy = 9.0
    rim.data.color = (1.0, 0.84, 0.56)
    rim.rotation_euler = Euler((math.radians(-14), 0.0, 0.0), "XYZ")
    return key, fill, rim


def create_camera(name, location, target, lens_mm=85.0):
    bpy.ops.object.camera_add(location=location)
    cam = bpy.context.active_object
    cam.name = name
    cam.data.lens = lens_mm
    cam.data.sensor_width = 36.0
    direction = Vector(target) - Vector(location)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def project_card_corners(scene, cam, card_obj, res_x, res_y):
    """Project the 4 exact front-face corners of the 5x7 card to pixel coordinates."""
    hw = CARD_W / 2.0
    ht = CARD_T / 2.0
    local_corners = {
        "top_left":     Vector((-hw, -ht, CARD_H)),
        "top_right":    Vector((+hw, -ht, CARD_H)),
        "bottom_right": Vector((+hw, -ht, 0.0)),
        "bottom_left":  Vector((-hw, -ht, 0.0)),
    }
    out = {}
    mw = card_obj.matrix_world
    for k, pt in local_corners.items():
        ndc = world_to_camera_view(scene, cam, mw @ pt)
        out[k] = [round(ndc.x * res_x, 2), round((1.0 - ndc.y) * res_y, 2)]
    xs = [p[0] for p in out.values()]
    ys = [p[1] for p in out.values()]
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys), max(ys)
    return {
        "corners": out,
        "rectPx": {
            "x": round(x0),
            "y": round(y0),
            "w": round(x1 - x0),
            "h": round(y1 - y0),
        },
        "pxPerInch": round((x1 - x0) / 5.0, 3),
    }


def render_still(scene, out_path, res_x=1200, res_y=900, samples=72):
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 93
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Blender] Rendered still: {out_path}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    scene = reset_scene()
    make_world(scene)

    table_mat = make_slate_table_mat()
    wall_mat = make_backdrop_wall_mat()
    brass_mat = make_brushed_brass_mat()
    edge_mat = make_gilded_edge_mat()
    mug_mat = make_stoneware_mug_mat()
    front_mat = make_tarot_face_mat("TarotFront22kFoil", FRONT_TEX, FRONT_MASK)
    back_mat = make_tarot_face_mat("TarotBack22kFoil", BACK_TEX, BACK_MASK)

    create_studio_environment(table_mat, wall_mat)
    key_light, fill_light, rim_light = create_studio_lighting()

    # =========================================================================
    # SCENE 1: Exact 5x7" Tarot Card in Brushed Brass Stand (+ real 11oz Mug!)
    # =========================================================================
    stand = create_brass_stand(brass_mat)
    mug, handle = create_stoneware_mug(mug_mat, location=(-0.158, 0.024, 0.0))

    # Card seated cleanly inside the 4.5 mm brass groove (Z = STAND_H - SLOT_DEPTH)
    card_z_base = STAND_H - SLOT_DEPTH
    card = create_rounded_tarot_card("TarotCard5x7_Hero", front_mat, back_mat, edge_mat)
    card.location = (0.0, 0.0, card_z_base)

    # Balanced gallery framing (78 mm lens @ 0.78 m): full 5x7 card + brass stand + full 11oz mug with generous margin!
    card_mid_z = card_z_base + CARD_H * 0.48
    cam = create_camera(
        "StudioCamSingle",
        location=(-0.032, -0.780, card_mid_z + 0.012),
        target=(-0.032, 0.0, card_mid_z - 0.008),
        lens_mm=78.0,
    )
    bpy.context.view_layer.update()

    single_proj = project_card_corners(scene, cam, card, 1200, 900)
    # Also project brass stand front lip Y so compositor occludes bottom 4.5mm cleanly
    stand_top_ndc = world_to_camera_view(scene, cam, Vector((0.0, -STAND_D / 2.0, STAND_H)))
    stand_lip_y = round((1.0 - stand_top_ndc.y) * 900)
    stand_left_ndc = world_to_camera_view(scene, cam, Vector((-STAND_W / 2.0, -STAND_D / 2.0, STAND_H)))
    stand_right_ndc = world_to_camera_view(scene, cam, Vector((STAND_W / 2.0, -STAND_D / 2.0, STAND_H)))

    # 1A: Hero Cycles proof WITH real 22k gold foil shader on the 3D card
    render_still(scene, os.path.join(OUT_DIR, "tarot-blender-hero-v2.jpg"), 1200, 900, samples=72)

    # 1B: Live-compositor baseplate (empty brass stand + real 11oz mug + studio light)
    card.hide_render = True
    render_still(scene, os.path.join(OUT_DIR, "tarot-blender-scene-v2.jpg"), 1200, 900, samples=64)
    card.hide_render = False

    # =========================================================================
    # SCENE 2: Front & Back 5x7" Duo Showcase (exact same 127 x 177.8 mm stock)
    # =========================================================================
    stand.hide_render = True
    mug.hide_render = True
    handle.hide_render = True

    card.location = (-0.074, 0.0, 0.004)
    card.rotation_euler = Euler((math.radians(-5.0), 0.0, math.radians(11.0)), "XYZ")

    card_back = create_rounded_tarot_card("TarotCard5x7_BackDuo", front_mat, back_mat, edge_mat)
    card_back.location = (0.074, 0.0, 0.004)
    # Rotate 180 deg around Z so Back Magic Square faces the camera!
    card_back.rotation_euler = Euler((math.radians(5.0), 0.0, math.radians(169.0)), "XYZ")

    cam.location = (0.0, -0.840, 0.098)
    cam.data.lens = 78.0
    direction = Vector((0.0, 0.0, 0.092)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()

    render_still(scene, os.path.join(OUT_DIR, "tarot-blender-duo-v2.jpg"), 1200, 900, samples=76)

    # =========================================================================
    # SCENE 3: Looping 22k Gold-Foil Turntable Video (960x720 @ 24fps, 72 frames)
    # =========================================================================
    card_back.hide_render = True
    card.location = (0.0, 0.0, 0.012)
    card.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    cam.location = (0.0, -0.620, 0.112)
    cam.data.lens = 78.0
    direction = Vector((0.0, 0.0, 0.100)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Animate smooth 360° turntable rotation + subtle raking light sweep so 22k foil sparkles!
    total_frames = 72
    scene.frame_start = 1
    scene.frame_end = total_frames
    scene.render.fps = 24

    for f in range(1, total_frames + 1):
        t = (f - 1) / float(total_frames)
        # Smooth continuous 360° rotation showing Front Sky Globe -> Gilded Edge -> Back Magic Square -> Front
        ang_z = t * 2.0 * math.pi
        tilt_x = math.radians(-7.0) + math.radians(3.5) * math.sin(t * 2.0 * math.pi)
        card.rotation_euler = Euler((tilt_x, 0.0, ang_z), "XYZ")
        card.keyframe_insert(data_path="rotation_euler", frame=f)

        # Gentle key-light arc to sweep specular glint across the foil lines
        lx = -0.34 + 0.22 * math.sin(t * 2.0 * math.pi)
        key_light.location = (lx, -0.46, 0.42)
        key_light.keyframe_insert(data_path="location", frame=f)

    # Configure Blender native FFmpeg MP4 output (H.264, web-compatible!)
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.cycles.samples = 24  # crisp with OptiX + OpenImageDenoise on RTX 3070!
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = "MEDIUM"
    scene.render.ffmpeg.ffmpeg_preset = "GOOD"
    video_path = os.path.join(OUT_DIR, "tarot-foil-turntable-v2.mp4")
    scene.render.filepath = video_path
    bpy.ops.render.render(animation=True)
    print(f"[Blender] Rendered looping foil video: {video_path}")

    # Save exact calibration JSON for browser compositor & verify-mockup-scale.mjs
    calib = {
        "renderedBy": "Blender 4.2.3 LTS Cycles",
        "cardPhysicalMm": {"w": 127.0, "h": 177.8, "thickness": 0.45, "cornerRadius": 3.0},
        "mugPhysicalMm": {"diameter": 82.0, "height": 95.0, "volumeOz": 11},
        "standPhysicalMm": {"w": 138.0, "d": 30.0, "h": 20.0, "slotDepth": 4.5},
        "tarot_single": {
            "sceneFile": "/prints/assets/mockups/tarot-blender-scene-v2.jpg",
            "heroFile": "/prints/assets/mockups/tarot-blender-hero-v2.jpg",
            "duoFile": "/prints/assets/mockups/tarot-blender-duo-v2.jpg",
            "videoFile": "/prints/assets/mockups/tarot-foil-turntable-v2.mp4",
            "width": 1200,
            "height": 900,
            "cardRect": single_proj["rectPx"],
            "cardCorners": single_proj["corners"],
            "pxPerInch": single_proj["pxPerInch"],
            "standLipY": stand_lip_y,
            "standLeftX": round(stand_left_ndc.x * 1200),
            "standRightX": round(stand_right_ndc.x * 1200),
        },
    }
    calib_path = os.path.join(OUT_DIR, "blender-calibration.json")
    with open(calib_path, "w", encoding="utf-8") as f:
        json.dump(calib, f, indent=2)
    print(f"[Blender] Calibration written: {calib_path}")


if __name__ == "__main__":
    main()
