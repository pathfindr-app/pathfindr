#!/usr/bin/env python3
"""
Pathfindr Celestial Heavens — Native Blender 5.3 Procedural Scene & Drip Studio Builder (v2)
============================================================================================
Builds a 100% native, live, modular, self-contained `.blend` file for tonight's Maui sky
(`output/celestial-heavens/maui_heavens_2026_12_13.blend`) — ZERO baked flat artwork cheats!

All QA Tier 1 / Tier 2 / Tier 3 Track D & E Fixes Integrated:
  - B3: Bright naked-eye Moon (22.8% waxing crescent) & Saturn ONLY (zero unlabeled Uranus glyph)
  - B4 + T2-B2: Strict cumulative monotonic Z-stack (`Meridian < Equator < Ecliptic`, dedicated
                `Planet_Knockout_Halos` ABOVE `Stars_Mag1..5`, zero Z-inversion at emboss 0..8)
  - T2-M2: Dynamic Moon crescent angle from `moon_bright_limb_pa_disc_deg` (`~ -7.95 deg`)
  - B6 + T3-M1: Lush Muir-Way Mag 1–2 starburst jewels, fine pinpoint Mag 5 (`0.25-0.32 mm`),
                knockout halos on Mag 1–4 stars & sky labels, tactile cotton-rag albedo+bump
                paper (`bg_std ~ 2.2-3.2` surviving Cycles OIDN denoising!)
  - B7 + T2-B3 + M6 + T2-M1 + T2-M4 + m4: Live Blender 5.3 GeoNodes `update_tag()`, synced
                viewport+render layer toggles, true Principled BSDF Alpha transparency, zero-Python
                native Blender `AVERAGE` drivers on `DRIP_CONTROLS`, crisp `f/14` Gold Foil macro!
"""

import argparse
import json
import math
import random
import subprocess
import sys
import time
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
SCRIPTS_DIR = REPO_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import pathfindr_celestial_studio_ui as drip_ui

DEFAULT_ASTRO = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_2026_12_13_2111.json"
DEFAULT_CONST = REPO_ROOT / "output" / "celestial-heavens" / "data" / "constellation_vectors.json"
DEFAULT_LAYOUT = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_layout_2026_12_13.json"
DEFAULT_BLEND = REPO_ROOT / "output" / "celestial-heavens" / "maui_heavens_2026_12_13.blend"
DEFAULT_RENDER_DIR = REPO_ROOT / "output" / "celestial-heavens" / "renders"
UI_SCRIPT_PATH = REPO_ROOT / "scripts" / "pathfindr_celestial_studio_ui.py"


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Build native Blender 5.3 Celestial Heavens scene (v2).")
    p.add_argument("--astro", type=str, default=str(DEFAULT_ASTRO))
    p.add_argument("--constellations", type=str, default=str(DEFAULT_CONST))
    p.add_argument("--layout", type=str, default=str(DEFAULT_LAYOUT))
    p.add_argument("--out-blend", type=str, default=str(DEFAULT_BLEND))
    p.add_argument("--render-dir", type=str, default=str(DEFAULT_RENDER_DIR))
    p.add_argument("--preset", type=str, default="ASA_SMITH_1850")
    p.add_argument("--render-all", action="store_true")
    p.add_argument("--samples", type=int, default=40)
    p.add_argument("--include-mag6", action="store_true")
    return p.parse_args(argv)


def _ensure_collection(name: str, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        if parent is None:
            bpy.context.scene.collection.children.link(col)
        else:
            parent.children.link(col)
    return col


def _link_only_to(ob, col):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


def _tag_layer(ob, role: str, z_key: str):
    ob["celestial_layer_role"] = role
    ob["celestial_z_key"] = z_key


def _configure_cycles_metal(scene, res_x: int = 2400, res_y: int = 3000, samples: int = 40):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 12  # True BSDF Alpha clean through overlapping strokes!
    scene.cycles.sample_clamp_indirect = 6.0

    used_backend = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("METAL", "OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == backend]
                if gpus:
                    for d in prefs.devices:
                        d.use = (d.type == backend)
                    scene.cycles.device = "GPU"
                    used_backend = backend
                    break
            except Exception:
                pass
    except Exception:
        pass
    if used_backend == "CPU":
        scene.cycles.device = "CPU"

    scene.render.resolution_x = int(res_x)
    scene.render.resolution_y = int(res_y)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return used_backend


# ==============================================================================
# 1. PROCEDURAL TACTILE 1850 COTTON RAG PAPER & TRUE-ALPHA ENGRAVING SHADERS
# ==============================================================================

def _new_material(name: str):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    return mat, nt


def _build_paper_material(name: str, base_hex="#1d1d1b", mottle_hex="#302f2b"):
    """
    World-space 1850 archival cotton-rag paper shader:
      - Multi-scale albedo + bump texture anchored to World Position so `Mat_Knockout_Paper`
        inherits the EXACT same cotton fibers seamlessly!
      - Because Cycles feeds Albedo AOV into OIDN, authentic albedo-driven rag tooth + ink-roll
        mottle survives denoising cleanly (`bg_std ~ 2.2-3.2` matching `muir_full.jpg` 2.78!).
    """
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (920, 0)

    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Paper_BSDF"
    n_bsdf.location = (620, 0)
    n_bsdf.inputs["Roughness"].default_value = 0.93
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.12
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-1100, 0)

    # Master live Grain Value node (driven by DRIP_CONTROLS["paper_grain"]!)
    n_grain_val = nodes.new("ShaderNodeValue")
    n_grain_val.name = "Paper_Grain_Value"
    n_grain_val.outputs[0].default_value = 0.68
    n_grain_val.location = (-420, 420)

    # Octave 1: Broad letterpress ink-roller mottle (~18 mm patches)
    n_mottle_broad = nodes.new("ShaderNodeTexNoise")
    n_mottle_broad.location = (-840, 320)
    n_mottle_broad.inputs["Scale"].default_value = 24.0
    n_mottle_broad.inputs["Detail"].default_value = 5.0
    n_mottle_broad.inputs["Roughness"].default_value = 0.60
    links.new(n_geom.outputs["Position"], n_mottle_broad.inputs["Vector"])

    # Octave 2: Cold-press cotton-rag dimple & felt weave (~3-6 mm)
    n_rag_med = nodes.new("ShaderNodeTexNoise")
    n_rag_med.location = (-840, 90)
    n_rag_med.inputs["Scale"].default_value = 145.0
    n_rag_med.inputs["Detail"].default_value = 8.0
    n_rag_med.inputs["Roughness"].default_value = 0.72
    links.new(n_geom.outputs["Position"], n_rag_med.inputs["Vector"])

    # Octave 3: Crisp micro cotton-fiber speckle (~0.6-1.5 mm, survives OIDN via Albedo AOV!)
    n_rag_fine = nodes.new("ShaderNodeTexNoise")
    n_rag_fine.location = (-840, -140)
    n_rag_fine.inputs["Scale"].default_value = 520.0
    n_rag_fine.inputs["Detail"].default_value = 12.0
    n_rag_fine.inputs["Roughness"].default_value = 0.82
    links.new(n_geom.outputs["Position"], n_rag_fine.inputs["Vector"])

    # Combine octaves with realistic archival weights (broad mottle + cold-press tooth + fine rag fiber)
    n_mix1 = nodes.new("ShaderNodeMix")
    n_mix1.data_type = "FLOAT"
    n_mix1.inputs[0].default_value = 0.52
    n_mix1.location = (-560, 200)
    links.new(n_mottle_broad.outputs["Fac"], n_mix1.inputs[2])
    links.new(n_rag_med.outputs["Fac"], n_mix1.inputs[3])

    n_mix2 = nodes.new("ShaderNodeMix")
    n_mix2.data_type = "FLOAT"
    n_mix2.inputs[0].default_value = 0.42
    n_mix2.location = (-360, 140)
    links.new(n_mix1.outputs[0], n_mix2.inputs[2])
    links.new(n_rag_fine.outputs["Fac"], n_mix2.inputs[3])

    # Calibrated contrast ramp for 3-octave averaged Noise (which concentrates in [0.41, 0.59])
    # Produces authentic Muir-Way archival cotton-rag bg_std ~ 2.4-3.1 surviving OIDN!
    n_ramp = nodes.new("ShaderNodeMapRange")
    n_ramp.clamp = True
    n_ramp.location = (-160, 140)
    n_ramp.inputs["From Min"].default_value = 0.415
    n_ramp.inputs["From Max"].default_value = 0.585
    n_ramp.inputs["To Min"].default_value = 0.0
    n_ramp.inputs["To Max"].default_value = 1.0
    links.new(n_mix2.outputs[0], n_ramp.inputs["Value"])

    # Scale variation by Paper_Grain_Value (so 0 = uniform, 0.68 = Muir archival rag!)
    n_center = nodes.new("ShaderNodeMix")
    n_center.data_type = "FLOAT"
    n_center.inputs[2].default_value = 0.45  # Flat midpoint when grain = 0
    n_center.location = (60, 220)
    links.new(n_grain_val.outputs[0], n_center.inputs[0])
    links.new(n_ramp.outputs["Result"], n_center.inputs[3])

    n_col_mix = nodes.new("ShaderNodeMix")
    n_col_mix.name = "Paper_Color_Mix"
    n_col_mix.data_type = "RGBA"
    n_col_mix.inputs[6].default_value = drip_ui.hex_to_linear_rgba(base_hex)
    n_col_mix.inputs[7].default_value = drip_ui.hex_to_linear_rgba(mottle_hex)
    n_col_mix.location = (300, 180)
    links.new(n_center.outputs[0], n_col_mix.inputs[0])
    links.new(n_col_mix.outputs[2], n_bsdf.inputs["Base Color"])

    # Physical cotton-rag micro-bump (catches raking gallery light in 3/4 macro!)
    n_bump_mix = nodes.new("ShaderNodeMix")
    n_bump_mix.data_type = "FLOAT"
    n_bump_mix.inputs[0].default_value = 0.48
    n_bump_mix.location = (-360, -240)
    links.new(n_rag_med.outputs["Fac"], n_bump_mix.inputs[2])
    links.new(n_rag_fine.outputs["Fac"], n_bump_mix.inputs[3])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.name = "Paper_Fiber_Bump"
    n_bump.inputs["Strength"].default_value = 0.28
    n_bump.inputs["Distance"].default_value = 0.00032
    n_bump.location = (300, -200)
    links.new(n_bump_mix.outputs[0], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _build_ink_material(name: str, ink_hex="#dfd5bd", metallic=0.0, roughness=0.88, opacity=1.0):
    """
    True-Alpha Engraving Ink / Brushed Metallic Foil Shader (M6 fix!):
      - `Ink_Alpha_Value` drives `Principled BSDF.Alpha` directly (real Cycles transparency!)
      - Subtle antique hand-pulled ink grain modulation (`+/- 6%` value)
      - Micro-brushed / chalk tooth normal bump
    """
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (840, 0)

    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Ink_BSDF"
    n_bsdf.location = (520, 0)
    n_bsdf.inputs["Metallic"].default_value = float(metallic)
    n_bsdf.inputs["Roughness"].default_value = float(roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.35
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_geom.location = (-860, 0)

    n_base = nodes.new("ShaderNodeRGB")
    n_base.name = "Ink_Base_Color"
    n_base.outputs[0].default_value = drip_ui.hex_to_linear_rgba(ink_hex)
    n_base.location = (-240, 220)

    # True Alpha Value Node (linked directly to BSDF Alpha & DRIP_CONTROLS driver!)
    n_alpha = nodes.new("ShaderNodeValue")
    n_alpha.name = "Ink_Alpha_Value"
    n_alpha.outputs[0].default_value = float(opacity)
    n_alpha.location = (180, -40)
    links.new(n_alpha.outputs[0], n_bsdf.inputs["Alpha"])

    # Subtle antique letterpress ink-density grain
    n_ink_noise = nodes.new("ShaderNodeTexNoise")
    n_ink_noise.location = (-560, -80)
    n_ink_noise.inputs["Scale"].default_value = 260.0
    n_ink_noise.inputs["Detail"].default_value = 6.0
    n_ink_noise.inputs["Roughness"].default_value = 0.65
    links.new(n_geom.outputs["Position"], n_ink_noise.inputs["Vector"])

    n_ink_var = nodes.new("ShaderNodeMapRange")
    n_ink_var.location = (-300, -80)
    n_ink_var.inputs["From Min"].default_value = 0.25
    n_ink_var.inputs["From Max"].default_value = 0.75
    n_ink_var.inputs["To Min"].default_value = 0.91
    n_ink_var.inputs["To Max"].default_value = 1.07
    links.new(n_ink_noise.outputs["Fac"], n_ink_var.inputs["Value"])

    n_hsv = nodes.new("ShaderNodeHueSaturation")
    n_hsv.location = (180, 160)
    links.new(n_base.outputs[0], n_hsv.inputs["Color"])
    links.new(n_ink_var.outputs["Result"], n_hsv.inputs["Value"])
    links.new(n_hsv.outputs["Color"], n_bsdf.inputs["Base Color"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.name = "Ink_Micro_Bump"
    n_bump.inputs["Strength"].default_value = 0.05
    n_bump.inputs["Distance"].default_value = 0.00012
    n_bump.location = (220, -220)
    links.new(n_ink_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def build_all_materials():
    return {
        "paper": _build_paper_material("Mat_Archival_Paper"),
        "knockout": _build_paper_material("Mat_Knockout_Paper"),
        "stars": _build_ink_material("Mat_Ink_Stars_Frame", "#dfd5bd"),
        "typography": _build_ink_material("Mat_Ink_Typography", "#dfd5bd"),
        "great_circles": _build_ink_material("Mat_Ink_GreatCircles", "#c8bea6", opacity=0.92),
        "constellation": _build_ink_material("Mat_Ink_ConstellationArt", "#b7ad96"),
        "milky_way": _build_ink_material("Mat_Ink_MilkyWay", "#b5ac95"),
        "graticule": _build_ink_material("Mat_Ink_Graticule", "#797264", opacity=0.85),
        "boundaries": _build_ink_material("Mat_Ink_Boundaries", "#6a6458", opacity=0.72),
        "asterism": _build_ink_material("Mat_Ink_Asterism", "#a89f8a", opacity=0.0),
    }


# ==============================================================================
# 2. COLLECTION 01: ARCHIVAL PAPER PLATE SUBSTRATE + PLATE-MARK DEBOSS
# ==============================================================================

def _build_plate_deboss_gn():
    ng = bpy.data.node_groups.new("GN_Plate_Deboss", "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    s_d = ng.interface.new_socket(name="Deboss Depth", in_out="INPUT", socket_type="NodeSocketFloat")
    s_d.default_value = 0.00022
    s_d.min_value = 0.0
    s_d.max_value = 0.0030

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    n_attr = nodes.new("GeometryNodeInputNamedAttribute")
    n_attr.data_type = "FLOAT"
    n_attr.inputs["Name"].default_value = "plate_deboss_mask"

    n_mul = nodes.new("ShaderNodeMath")
    n_mul.operation = "MULTIPLY"
    links.new(n_attr.outputs["Attribute"], n_mul.inputs[0])
    links.new(n_in.outputs["Deboss Depth"], n_mul.inputs[1])

    n_neg = nodes.new("ShaderNodeMath")
    n_neg.operation = "MULTIPLY"
    n_neg.inputs[1].default_value = -1.0
    links.new(n_mul.outputs["Value"], n_neg.inputs[0])

    n_xyz = nodes.new("ShaderNodeCombineXYZ")
    links.new(n_neg.outputs["Value"], n_xyz.inputs["Z"])

    n_setpos = nodes.new("GeometryNodeSetPosition")
    links.new(n_in.outputs["Geometry"], n_setpos.inputs["Geometry"])
    links.new(n_xyz.outputs["Vector"], n_setpos.inputs["Offset"])
    links.new(n_setpos.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


def build_paper_substrate(col, mat_paper, sheet_w: float, sheet_h: float, neatline_outer: dict):
    nx, ny = 160, 200
    xs = np.linspace(-sheet_w * 0.5, sheet_w * 0.5, nx, dtype=np.float32)
    ys = np.linspace(-sheet_h * 0.5, sheet_h * 0.5, ny, dtype=np.float32)
    xx, yy = np.meshgrid(xs, ys)

    pm_xmin = float(neatline_outer["xmin"]) - 0.0045
    pm_xmax = float(neatline_outer["xmax"]) + 0.0045
    pm_ymin = float(neatline_outer["ymin"]) - 0.0045
    pm_ymax = float(neatline_outer["ymax"]) + 0.0045
    groove_w = 0.0017

    bm = bmesh.new()
    verts_grid = [[None] * nx for _ in range(ny)]
    for j in range(ny):
        for i in range(nx):
            verts_grid[j][i] = bm.verts.new((float(xx[j, i]), float(yy[j, i]), 0.0))

    for j in range(ny - 1):
        for i in range(nx - 1):
            f = bm.faces.new((
                verts_grid[j][i],
                verts_grid[j][i + 1],
                verts_grid[j + 1][i + 1],
                verts_grid[j + 1][i],
            ))
            f.smooth = True

    thick = -0.0022
    b_bl = bm.verts.new((-sheet_w * 0.5, -sheet_h * 0.5, thick))
    b_br = bm.verts.new((sheet_w * 0.5, -sheet_h * 0.5, thick))
    b_tr = bm.verts.new((sheet_w * 0.5, sheet_h * 0.5, thick))
    b_tl = bm.verts.new((-sheet_w * 0.5, sheet_h * 0.5, thick))
    bm.faces.new((b_bl, b_tl, b_tr, b_br))

    for i in range(nx - 1):
        v0, v1 = verts_grid[0][i], verts_grid[0][i + 1]
        bm.faces.new((v0, bm.verts.new((v0.co.x, v0.co.y, thick)), bm.verts.new((v1.co.x, v1.co.y, thick)), v1))
    for i in range(nx - 1):
        v0, v1 = verts_grid[ny - 1][i], verts_grid[ny - 1][i + 1]
        bm.faces.new((v1, bm.verts.new((v1.co.x, v1.co.y, thick)), bm.verts.new((v0.co.x, v0.co.y, thick)), v0))
    for j in range(ny - 1):
        v0, v1 = verts_grid[j][0], verts_grid[j + 1][0]
        bm.faces.new((v1, bm.verts.new((v1.co.x, v1.co.y, thick)), bm.verts.new((v0.co.x, v0.co.y, thick)), v0))
    for j in range(ny - 1):
        v0, v1 = verts_grid[j][nx - 1], verts_grid[j + 1][nx - 1]
        bm.faces.new((v0, bm.verts.new((v0.co.x, v0.co.y, thick)), bm.verts.new((v1.co.x, v1.co.y, thick)), v1))

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Paper_Plate_Substrate_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    n_verts = len(mesh.vertices)
    co = np.empty(n_verts * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", co)
    vx, vy, vz = co[0::3], co[1::3], co[2::3]
    vdx = np.maximum(pm_xmin - vx, vx - pm_xmax)
    vdy = np.maximum(pm_ymin - vy, vy - pm_ymax)
    vsdf = np.hypot(np.maximum(vdx, 0.0), np.maximum(vdy, 0.0)) + np.minimum(np.maximum(vdx, vdy), 0.0)
    attr_vals = np.where(vz > -0.0005, np.exp(-0.5 * (vsdf / groove_w) ** 2), 0.0).astype(np.float32)

    attr = mesh.attributes.new(name="plate_deboss_mask", type="FLOAT", domain="POINT")
    attr.data.foreach_set("value", attr_vals)
    mesh.update()

    ob = bpy.data.objects.new("Paper_Plate_Substrate", mesh)
    ob.data.materials.append(mat_paper)
    _link_only_to(ob, col)

    ng = _build_plate_deboss_gn()
    mod = ob.modifiers.new("GN_Plate_Deboss", "NODES")
    mod.node_group = ng
    return ob


# ==============================================================================
# 3. REUSABLE BMESH GEOMETRY HELPERS
# ==============================================================================

def _add_beveled_quad_strip(bm, p0, p1, half_w: float, height: float, bevel_frac: float = 0.22):
    dx = p1[0] - p0[0]
    dy = p1[1] - p0[1]
    seg_len = math.hypot(dx, dy)
    if seg_len < 1e-7:
        return
    nx = -dy / seg_len
    ny = dx / seg_len
    hw_top = half_w * (1.0 - bevel_frac)

    b0l = bm.verts.new((p0[0] + nx * half_w, p0[1] + ny * half_w, 0.0))
    b0r = bm.verts.new((p0[0] - nx * half_w, p0[1] - ny * half_w, 0.0))
    b1r = bm.verts.new((p1[0] - nx * half_w, p1[1] - ny * half_w, 0.0))
    b1l = bm.verts.new((p1[0] + nx * half_w, p1[1] + ny * half_w, 0.0))

    t0l = bm.verts.new((p0[0] + nx * hw_top, p0[1] + ny * hw_top, height))
    t0r = bm.verts.new((p0[0] - nx * hw_top, p0[1] - ny * hw_top, height))
    t1r = bm.verts.new((p1[0] - nx * hw_top, p1[1] - ny * hw_top, height))
    t1l = bm.verts.new((p1[0] + nx * hw_top, p1[1] + ny * hw_top, height))

    bm.faces.new((t0l, t0r, t1r, t1l))
    bm.faces.new((b0l, t0l, t1l, b1l))
    bm.faces.new((b0r, b1r, t1r, t0r))
    bm.faces.new((b0r, t0r, t0l, b0l))
    bm.faces.new((b1l, t1l, t1r, b1r))


def _add_beveled_polyline(bm, pts, half_w: float, height: float, closed: bool = False):
    n = len(pts)
    if n < 2:
        return
    clean = [pts[0]]
    for p in pts[1:]:
        if math.hypot(p[0] - clean[-1][0], p[1] - clean[-1][1]) > 1e-6:
            clean.append(p)
    if closed and len(clean) > 2 and math.hypot(clean[0][0] - clean[-1][0], clean[0][1] - clean[-1][1]) < 1e-6:
        clean.pop()
    n = len(clean)
    if n < 2:
        return

    hw_top = half_w * 0.78
    b_left, b_right, t_left, t_right = [], [], [], []

    for i in range(n):
        p = clean[i]
        if i == 0:
            prev_p, next_p = (clean[-1], clean[1]) if closed else (None, clean[1])
        elif i == n - 1:
            prev_p, next_p = (clean[n - 2], clean[0]) if closed else (clean[n - 2], None)
        else:
            prev_p, next_p = clean[i - 1], clean[i + 1]

        if prev_p is None:
            tx, ty = next_p[0] - p[0], next_p[1] - p[1]
            l = math.hypot(tx, ty) or 1.0
            nx, ny, miter = -ty / l, tx / l, 1.0
        elif next_p is None:
            tx, ty = p[0] - prev_p[0], p[1] - prev_p[1]
            l = math.hypot(tx, ty) or 1.0
            nx, ny, miter = -ty / l, tx / l, 1.0
        else:
            t1x, t1y = p[0] - prev_p[0], p[1] - prev_p[1]
            l1 = math.hypot(t1x, t1y) or 1.0
            n1x, n1y = -t1y / l1, t1x / l1
            t2x, t2y = next_p[0] - p[0], next_p[1] - p[1]
            l2 = math.hypot(t2x, t2y) or 1.0
            n2x, n2y = -t2y / l2, t2x / l2
            mx, my = n1x + n2x, n1y + n2y
            ml = math.hypot(mx, my)
            if ml < 1e-5:
                nx, ny, miter = n1x, n1y, 1.0
            else:
                nx, ny = mx / ml, my / ml
                dot = max(0.35, nx * n1x + ny * n1y)
                miter = min(2.2, 1.0 / dot)

        b_left.append(bm.verts.new((p[0] + nx * half_w * miter, p[1] + ny * half_w * miter, 0.0)))
        b_right.append(bm.verts.new((p[0] - nx * half_w * miter, p[1] - ny * half_w * miter, 0.0)))
        t_left.append(bm.verts.new((p[0] + nx * hw_top * miter, p[1] + ny * hw_top * miter, height)))
        t_right.append(bm.verts.new((p[0] - nx * hw_top * miter, p[1] - ny * hw_top * miter, height)))

    seg_count = n if closed else (n - 1)
    for i in range(seg_count):
        j = (i + 1) % n
        bm.faces.new((t_left[i], t_right[i], t_right[j], t_left[j]))
        bm.faces.new((b_left[i], t_left[i], t_left[j], b_left[j]))
        bm.faces.new((b_right[i], b_right[j], t_right[j], t_right[i]))

    if not closed:
        bm.faces.new((b_right[0], t_right[0], t_left[0], b_left[0]))
        bm.faces.new((b_left[-1], t_left[-1], t_right[-1], b_right[-1]))


def _add_dashed_polyline(bm, pts, half_w: float, height: float, dash_len: float = 0.0017, gap_len: float = 0.0015):
    if len(pts) < 2:
        return
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    total = cum[-1]
    if total < 1e-5:
        return

    def sample_at(s):
        s = max(0.0, min(total, s))
        lo, hi = 0, len(cum) - 1
        while lo + 1 < hi:
            mid = (lo + hi) // 2
            if cum[mid] <= s:
                lo = mid
            else:
                hi = mid
        seg = cum[hi] - cum[lo]
        t = (s - cum[lo]) / seg if seg > 1e-9 else 0.0
        return (
            pts[lo][0] + t * (pts[hi][0] - pts[lo][0]),
            pts[lo][1] + t * (pts[hi][1] - pts[lo][1]),
        )

    period = dash_len + gap_len
    s = 0.0
    while s < total:
        s_end = min(total, s + dash_len)
        if s_end - s > 0.00025:
            n_sub = max(2, int(math.ceil((s_end - s) / 0.0008)) + 1)
            sub_pts = [sample_at(s + (s_end - s) * k / (n_sub - 1)) for k in range(n_sub)]
            _add_beveled_polyline(bm, sub_pts, half_w, height, closed=False)
        s += period


def _add_quad_beveled(bm, quad_pts, height: float):
    if len(quad_pts) != 4:
        return
    cx = sum(p[0] for p in quad_pts) * 0.25
    cy = sum(p[1] for p in quad_pts) * 0.25
    area = sum(quad_pts[i][0] * quad_pts[(i + 1) % 4][1] - quad_pts[(i + 1) % 4][0] * quad_pts[i][1] for i in range(4))
    pts = list(quad_pts) if area >= 0 else list(reversed(quad_pts))

    shrink = 0.88
    bverts = [bm.verts.new((p[0], p[1], 0.0)) for p in pts]
    tverts = [bm.verts.new((cx + (p[0] - cx) * shrink, cy + (p[1] - cy) * shrink, height)) for p in pts]
    bm.faces.new(tverts)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((bverts[i], bverts[j], tverts[j], tverts[i]))


def _add_faceted_star_to_bm(bm, cx: float, cy: float, r_outer: float, tier: int, crown_h: float):
    """
    Muir-Way / 1850 Asa Smith Star Jewelry Proportions (B6 + T3-M1 fix!):
      - Tier 1: Lush broad-rayed 8-pt sunburst (fatter inner core 0.31*R, fuller diag 0.73*R!)
      - Tier 2: Bold 6-pt starburst (fatter inner core 0.29*R!)
      - Tier 3: Crisp 4-pt concave cross-star
      - Tier 4: Crisp 4-pt diamond/cross (clearly outweighs Mag 5!)
      - Tier 5: Delicate 1850 fine pinpoint (small 0.25-0.32 mm radius — ZERO polka dots!)
    """
    ring_pts = []
    if tier == 1:
        n_rays = 8
        for i in range(n_rays * 2):
            ang = math.pi * 0.5 + i * math.pi / n_rays
            if i % 2 == 0:
                ray_idx = i // 2
                r = r_outer if (ray_idx % 2 == 0) else (r_outer * 0.73)
            else:
                r = r_outer * 0.31
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    elif tier == 2:
        n_rays = 6
        for i in range(n_rays * 2):
            ang = math.pi * 0.5 + i * math.pi / n_rays
            r = r_outer if (i % 2 == 0) else (r_outer * 0.29)
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    elif tier == 3:
        n_rays = 4
        for ray in range(n_rays):
            a0 = math.pi * 0.5 + ray * (math.pi / 2.0)
            a_next = a0 + math.pi / 2.0
            a_mid = 0.5 * (a0 + a_next)
            a_q1 = a0 + 0.18 * (math.pi / 2.0)
            a_q3 = a_next - 0.18 * (math.pi / 2.0)
            ring_pts.append((cx + r_outer * math.cos(a0), cy + r_outer * math.sin(a0)))
            ring_pts.append((cx + (r_outer * 0.38) * math.cos(a_q1), cy + (r_outer * 0.38) * math.sin(a_q1)))
            ring_pts.append((cx + (r_outer * 0.26) * math.cos(a_mid), cy + (r_outer * 0.26) * math.sin(a_mid)))
            ring_pts.append((cx + (r_outer * 0.38) * math.cos(a_q3), cy + (r_outer * 0.38) * math.sin(a_q3)))
    elif tier == 4:
        n_rays = 4
        for i in range(n_rays * 2):
            ang = math.pi * 0.5 + i * math.pi / n_rays
            r = r_outer if (i % 2 == 0) else (r_outer * 0.34)
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    else:
        n_seg = 8 if tier == 5 else 6
        b_ring = [bm.verts.new((cx + r_outer * math.cos(2 * math.pi * i / n_seg),
                                cy + r_outer * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
        t_ring = [bm.verts.new((cx + r_outer * 0.72 * math.cos(2 * math.pi * i / n_seg),
                                cy + r_outer * 0.72 * math.sin(2 * math.pi * i / n_seg), crown_h)) for i in range(n_seg)]
        bm.faces.new(t_ring)
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new((b_ring[i], b_ring[j], t_ring[j], t_ring[i]))
        return

    m = len(ring_pts)
    base_v = [bm.verts.new((px, py, 0.0)) for px, py in ring_pts]
    shoulder_v = [
        bm.verts.new((cx + (px - cx) * 0.88, cy + (py - cy) * 0.88, crown_h * 0.42))
        for px, py in ring_pts
    ]
    apex_v = bm.verts.new((cx, cy, crown_h))
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((base_v[i], base_v[j], shoulder_v[j], shoulder_v[i]))
        bm.faces.new((shoulder_v[i], shoulder_v[j], apex_v))


def _add_flat_disc_to_bm(bm, cx: float, cy: float, radius: float, n_seg: int = 20):
    ring = [
        bm.verts.new((cx + radius * math.cos(2.0 * math.pi * i / n_seg),
                      cy + radius * math.sin(2.0 * math.pi * i / n_seg),
                      0.0))
        for i in range(n_seg)
    ]
    bm.faces.new(ring)


def _add_flat_pill_to_bm(bm, cx: float, cy: float, half_w: float, half_h: float, angle_deg: float):
    """Add a tight rotated stadium/pill micro-knockout behind a text label (strictly +Z normal)."""
    ang = math.radians(angle_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    # 8-vertex chamfered rectangle
    c = min(half_w, half_h) * 0.35
    local = [
        (-half_w + c, -half_h),
        ( half_w - c, -half_h),
        ( half_w,     -half_h + c),
        ( half_w,      half_h - c),
        ( half_w - c,  half_h),
        (-half_w + c,  half_h),
        (-half_w,      half_h - c),
        (-half_w,     -half_h + c),
    ]
    verts = [bm.verts.new((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, 0.0)) for lx, ly in local]
    bm.faces.new(verts)


def _finalize_bmesh_object(
    name: str,
    bm,
    mat,
    col,
    role: str,
    z_key: str,
    smooth: bool = False,
    force_up_normals: bool = False,
    cast_shadow: bool = True,
):
    if force_up_normals:
        bm.normal_update()
        for f in bm.faces:
            if f.normal.z < 0.0:
                f.normal_flip()
    else:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    if not cast_shadow:
        ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key=z_key)
    return ob


# ==============================================================================
# 4. TYPOGRAPHY HELPERS (REAL PACKED EB GARAMOND BLENDER FONT OBJECTS)
# ==============================================================================

def _load_fonts(layout: dict):
    fpaths = layout.get("font_paths", {})
    reg_p = Path(fpaths.get("regular", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond.ttf"))
    ita_p = Path(fpaths.get("italic", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond-Italic.ttf"))
    fonts = {}
    fonts["regular"] = bpy.data.fonts.load(str(reg_p), check_existing=True) if reg_p.is_file() else bpy.data.fonts.get("Bfont")
    fonts["italic"] = bpy.data.fonts.load(str(ita_p), check_existing=True) if ita_p.is_file() else fonts["regular"]
    return fonts


def _create_font_object(
    name: str,
    text: str,
    x_m: float,
    y_m: float,
    size_mm: float,
    angle_deg: float,
    font,
    mat,
    col,
    align_x: str = "CENTER",
    align_y: str = "CENTER",
    tracking: float = 1.0,
    z_key: str = "typography",
    parent=None,
):
    fc = bpy.data.curves.new(name=name + "_Font", type="FONT")
    fc.body = str(text)
    if font is not None:
        fc.font = font
    fc.size = max(0.0010, float(size_mm) * 0.001)
    tr = float(tracking)
    fc.space_character = (1.0 + tr) if tr < 0.70 else tr
    fc.align_x = align_x
    fc.align_y = align_y
    fc.fill_mode = "BOTH"
    fc.extrude = 0.000020
    fc.bevel_depth = 0.000006
    fc.bevel_resolution = 1
    fc.resolution_u = 8

    ob = bpy.data.objects.new(name, fc)
    ob.data.materials.append(mat)
    ob.location = (float(x_m), float(y_m), 0.0)
    ob.rotation_euler = (0.0, 0.0, math.radians(float(angle_deg)))
    _link_only_to(ob, col)
    _tag_layer(ob, "typography", z_key=z_key)
    if parent is not None:
        ob.parent = parent
    return ob


def _create_curved_chars_group(group_name: str, chars: list, size_mm: float, font, mat, col, z_key: str = "typography"):
    empty = bpy.data.objects.new(group_name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.004
    _link_only_to(empty, col)
    _tag_layer(empty, "typography_group", z_key=z_key)

    for idx, ch in enumerate(chars):
        c_str = ch.get("char", "")
        if not c_str or c_str.isspace():
            continue
        _create_font_object(
            name=f"{group_name}_{idx:02d}",
            text=c_str,
            x_m=float(ch["x_m"]),
            y_m=float(ch["y_m"]),
            size_mm=float(ch.get("size_mm", size_mm)),
            angle_deg=float(ch.get("angle_deg", 0.0)),
            font=font,
            mat=mat,
            col=col,
            align_x="CENTER",
            align_y="CENTER",
            tracking=1.0,
            z_key=z_key,
            parent=empty,
        )
    return empty


# ==============================================================================
# 5. COLLECTION 02: NEATLINE, HORIZON RIM, TICKS, ARCHED TITLE, LEGEND, COLOPHON
# ==============================================================================

def build_neatline_and_furniture(col, layout: dict, mats: dict, fonts: dict):
    nl = layout["neatline"]
    disc = layout["disc"]
    cx, cy = float(disc["cx_m"]), float(disc["cy_m"])
    r_in = float(disc.get("inner_rim_r_m", disc["r_m"]))
    r_out = float(disc.get("outer_rim_r_m", r_in + 0.0028))

    # 1. Double-ruled mitered rectangular neatline
    for key, obj_name, h_val in (("outer", "Neatline_Outer", 0.00010), ("inner", "Neatline_Inner", 0.000075)):
        box = nl[key]
        x0, x1 = float(box["xmin"]), float(box["xmax"])
        y0, y1 = float(box["ymin"]), float(box["ymax"])
        hw = float(box.get("stroke_mm", 0.90 if key == "outer" else 0.35)) * 0.0005
        bm = bmesh.new()
        _add_beveled_polyline(bm, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], hw, h_val, closed=True)
        _finalize_bmesh_object(obj_name, bm, mats["stars"], col, "neatline", "neatline")

    # 2. Concentric double circular horizon rim + 72 degree ticks + optional Zenith reticle
    bm_rim = bmesh.new()
    n_seg = 360
    pts_in = [(cx + r_in * math.cos(2 * math.pi * i / n_seg), cy + r_in * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    pts_out = [(cx + r_out * math.cos(2 * math.pi * i / n_seg), cy + r_out * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    hw_out = float(disc.get("outer_rim_stroke_mm", 0.45)) * 0.0005
    hw_in = float(disc.get("inner_rim_stroke_mm", 0.65)) * 0.0005
    _add_beveled_polyline(bm_rim, pts_out, hw_out, 0.000095, closed=True)
    _add_beveled_polyline(bm_rim, pts_in, hw_in, 0.000085, closed=True)

    for tk in layout.get("horizon_ticks", []):
        p0 = (float(tk["x0_m"]), float(tk["y0_m"]))
        p1 = (float(tk["x1_m"]), float(tk["y1_m"]))
        hw = float(tk.get("stroke_mm", 0.38 if tk.get("major") else 0.20)) * 0.0005
        _add_beveled_quad_strip(bm_rim, p0, p1, hw, 0.00008)

    # Delicate Zenith reticle crosshair if specified in layout
    zm = layout.get("zenith_marker")
    if zm:
        zx, zy = float(zm.get("x_m", cx)), float(zm.get("y_m", cy))
        zr = float(zm.get("radius_mm", 1.4)) * 0.001
        _add_beveled_quad_strip(bm_rim, (zx - zr, zy), (zx + zr, zy), 0.00010, 0.00008)
        _add_beveled_quad_strip(bm_rim, (zx, zy - zr), (zx, zy + zr), 0.00010, 0.00008)

    _finalize_bmesh_object("Horizon_Rim_and_Ticks", bm_rim, mats["stars"], col, "neatline", "neatline")

    # 3. Curved arched rim title(s)
    for idx, arc in enumerate(layout.get("arched_title", [])):
        fstyle = arc.get("font_style", "regular")
        font = fonts["italic"] if "italic" in str(fstyle).lower() else fonts["regular"]
        chars = arc.get("chars") or []
        if chars:
            _create_curved_chars_group(
                f"Arched_Title_{idx:02d}",
                chars,
                size_mm=float(arc.get("size_mm", 6.1)),
                font=font,
                mat=mats["typography"],
                col=col,
                z_key="typography",
            )

    # 4. Curved horizon cardinal labels
    for idx, hlbl in enumerate(layout.get("horizon_labels", [])):
        fstyle = hlbl.get("font_style", "regular")
        font = fonts["italic"] if "italic" in str(fstyle).lower() else fonts["regular"]
        chars = hlbl.get("chars") or []
        if chars:
            _create_curved_chars_group(
                f"Horizon_Rim_Label_{idx:02d}",
                chars,
                size_mm=float(hlbl.get("size_mm", 3.2)),
                font=font,
                mat=mats["typography"],
                col=col,
                z_key="typography",
            )
        elif hlbl.get("text"):
            _create_font_object(
                f"Horizon_Rim_Label_{idx:02d}",
                hlbl["text"],
                float(hlbl["x_m"]),
                float(hlbl["y_m"]),
                float(hlbl.get("size_mm", 3.2)),
                float(hlbl.get("angle_deg", 0.0)),
                font,
                mats["typography"],
                col,
                tracking=float(hlbl.get("tracking", 0.14)),
            )

    # 5. STARS VISIBLE Legend Table + Real 3D Faceted Star Glyphs
    leg = layout.get("legend")
    if leg:
        _create_font_object(
            "Legend_Title",
            leg.get("title", "STARS VISIBLE"),
            float(leg["title_x_m"]),
            float(leg["title_y_m"]),
            float(leg.get("title_size_mm", 5.2)),
            0.0,
            fonts["regular"],
            mats["typography"],
            col,
            align_x="LEFT",
            align_y="CENTER",
            tracking=float(leg.get("title_tracking", 0.15)),
        )
        if "header_y_m" in leg:
            hy = float(leg["header_y_m"])
            hsize = float(leg.get("header_size_mm", 3.4))
            _create_font_object(
                "Legend_Col_No",
                leg.get("col_no_text", "No."),
                float(leg.get("col_no_x_m", leg["title_x_m"])),
                hy,
                hsize,
                0.0,
                fonts["italic"],
                mats["typography"],
                col,
                align_x=str(leg.get("col_no_align", "LEFT")).upper(),
                align_y="CENTER",
            )
            _create_font_object(
                "Legend_Col_Mag",
                leg.get("col_mag_text", "MAG."),
                float(leg.get("col_mag_x_m", leg.get("glyph_x_m", leg["title_x_m"] + 0.064))),
                hy,
                hsize,
                0.0,
                fonts["regular"],
                mats["typography"],
                col,
                align_x="CENTER",
                align_y="CENTER",
            )

        bm_leg_stars = bmesh.new()
        legend_radii = {1: 0.0034, 2: 0.0025, 3: 0.00175, 4: 0.00110, 5: 0.00032}
        legend_crowns = {1: 0.000145, 2: 0.000125, 3: 0.00010, 4: 0.000085, 5: 0.000060}

        for ridx, row in enumerate(leg.get("rows", [])):
            ry = float(row["row_y_m"])
            tier = int(row.get("mag_tier", ridx + 1))
            sz_cnt = float(row.get("size_mm", leg.get("row_count_size_mm", 3.8)))
            sz_con = float(leg.get("row_connector_size_mm", 3.4))
            sz_ord = float(leg.get("row_ordinal_size_mm", 3.7))

            count_txt = str(row.get("count_str", row.get("count", "")))
            cx_no = float(row.get("count_x_m", leg.get("col_no_x_m", leg["title_x_m"])))
            _create_font_object(
                f"Legend_Row_{tier}_Count",
                count_txt,
                cx_no,
                ry,
                sz_cnt,
                0.0,
                fonts["regular"],
                mats["typography"],
                col,
                align_x=str(row.get("count_align", "RIGHT")).upper(),
                align_y="CENTER",
            )
            conn = row.get("connector", "")
            if conn:
                _create_font_object(
                    f"Legend_Row_{tier}_Conn",
                    conn,
                    float(row.get("connector_x_m", cx_no + 0.004)),
                    ry,
                    sz_con,
                    0.0,
                    fonts["italic"],
                    mats["typography"],
                    col,
                    align_x="LEFT",
                    align_y="CENTER",
                )
            ord_txt = row.get("ordinal", "")
            if ord_txt:
                _create_font_object(
                    f"Legend_Row_{tier}_Ord",
                    ord_txt,
                    float(row.get("ordinal_x_m", cx_no + 0.032)),
                    ry,
                    sz_ord,
                    0.0,
                    fonts["regular"],
                    mats["typography"],
                    col,
                    align_x=str(row.get("ordinal_align", "RIGHT")).upper(),
                    align_y="CENTER",
                )
            gx = float(row.get("glyph_x_m", leg.get("col_mag_x_m", cx_no + 0.048)))
            gspec = row.get("glyph_spec") or {}
            g_rad = float(gspec.get("outer_radius_mm", legend_radii.get(tier, 0.0010) * 1000.0)) * 0.001
            if tier == 5:
                g_rad = min(g_rad, 0.00038)
            _add_faceted_star_to_bm(bm_leg_stars, gx, ry, g_rad, tier, legend_crowns.get(tier, 0.00010))
        _finalize_bmesh_object("Legend_Star_Glyphs", bm_leg_stars, mats["stars"], col, "legend_stars", "legend_stars")

    # 6. Factual Colophon (bottom-right spandrel)
    for cidx, line in enumerate(layout.get("colophon", [])):
        fstyle = line.get("font_style", "regular")
        font = fonts["italic"] if "italic" in str(fstyle).lower() else fonts["regular"]
        align = str(line.get("align", "RIGHT")).upper()
        if align not in ("LEFT", "CENTER", "RIGHT"):
            align = "RIGHT"
        _create_font_object(
            f"Colophon_Line_{cidx:02d}",
            line["text"],
            float(line["x_m"]),
            float(line["y_m"]),
            float(line.get("size_mm", 3.4)),
            float(line.get("angle_deg", 0.0)),
            font,
            mats["typography"],
            col,
            align_x=align,
            align_y="CENTER",
            tracking=float(line.get("tracking", 0.06)),
        )


# ==============================================================================
# 6. COLLECTION 03: STAGGERED GREAT CIRCLES, GRATICULE & SUBDUED IAU BOUNDARIES
# ==============================================================================

def _uv_to_m(u: float, v: float, cx: float, cy: float, r: float):
    return (cx + float(u) * r, cy + float(v) * r)


def build_great_circles_and_graticule(col, astro: dict, layout: dict, mats: dict):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    # 1. Hairline RA/Dec Graticule
    bm_grat = bmesh.new()
    grat = astro.get("graticule", {})
    for ra_item in grat.get("ra_lines", []):
        segs = ra_item.get("segments", ra_item) if isinstance(ra_item, dict) else [ra_item]
        for seg in segs:
            pts_m = [_uv_to_m(p[0], p[1], cx, cy, r) for p in seg]
            _add_beveled_polyline(bm_grat, pts_m, 0.000050, 0.000028, closed=False)
    for dec_item in grat.get("dec_circles", []):
        segs = dec_item.get("segments", dec_item) if isinstance(dec_item, dict) else [dec_item]
        for seg in segs:
            pts_m = [_uv_to_m(p[0], p[1], cx, cy, r) for p in seg]
            _add_beveled_polyline(bm_grat, pts_m, 0.000050, 0.000028, closed=False)
    _finalize_bmesh_object("Graticule_RA_Dec", bm_grat, mats["graticule"], col, "graticule", "graticule")

    # 2. Subdued Dashed IAU Constellation Boundaries (dedicated material `Mat_Ink_Boundaries`!)
    bm_bnd = bmesh.new()
    for cb in astro.get("constellation_boundaries", []):
        for seg in cb.get("segments", []):
            pts_m = [_uv_to_m(p[0], p[1], cx, cy, r) for p in seg]
            _add_dashed_polyline(bm_bnd, pts_m, half_w=0.000055, height=0.000028, dash_len=0.0015, gap_len=0.0015)
    _finalize_bmesh_object("IAU_Constellation_Boundaries", bm_bnd, mats["boundaries"], col, "boundaries", "boundaries")

    # 3. Strictly Staggered Checkered Railroad Great Circles (T2-B2 fix: Meridian < Equator < Ecliptic!)
    rr_dict = layout.get("railroad_bands") or {}
    gc_specs = [
        (("local_meridian", "meridian"), "GreatCircle_Meridian", "gc_meridian_ko", "gc_meridian"),
        (("celestial_equator", "equator"), "GreatCircle_Equator", "gc_equator_ko", "gc_equator"),
        (("ecliptic",), "GreatCircle_Ecliptic", "gc_ecliptic_ko", "gc_ecliptic"),
    ]
    for keys, label, ko_zkey, track_zkey in gc_specs:
        band = None
        for k in keys:
            if k in rr_dict:
                band = rr_dict[k]
                break
        if band is None:
            continue

        rail_hw = float(band.get("rail_stroke_mm", 0.16)) * 0.0005
        bm_light = bmesh.new()
        bm_dark = bmesh.new()

        for rail in band.get("rails", []):
            if len(rail) >= 2:
                _add_beveled_polyline(bm_light, rail, rail_hw, 0.000066, closed=False)
        for quad in band.get("light_segments", []):
            _add_quad_beveled(bm_light, quad, 0.000066)
        for quad in band.get("dark_segments", []):
            if len(quad) == 4:
                area = sum(quad[i][0] * quad[(i + 1) % 4][1] - quad[(i + 1) % 4][0] * quad[i][1] for i in range(4))
                qpts = list(quad) if area >= 0 else list(reversed(quad))
                bm_dark.faces.new([bm_dark.verts.new((p[0], p[1], 0.0)) for p in qpts])

        if len(bm_dark.verts) > 0:
            _finalize_bmesh_object(
                label + "_Knockout",
                bm_dark,
                mats["knockout"],
                col,
                "railroad_dark",
                ko_zkey,
                force_up_normals=True,
                cast_shadow=False,
            )
        else:
            bm_dark.free()

        _finalize_bmesh_object(label, bm_light, mats["great_circles"], col, "great_circles", track_zkey)


# ==============================================================================
# 7. COLLECTION 04: MILKY WAY STIPPLE (GEOMETRY NODES POINT-CLOUD INSTANCING)
# ==============================================================================

def _build_stipple_prototype(proto_col, mat_mw):
    bm = bmesh.new()
    n_seg = 8
    r_base = 1.0
    h_base = 0.000044
    b_ring = [bm.verts.new((r_base * math.cos(2 * math.pi * i / n_seg), r_base * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    t_ring = [bm.verts.new((r_base * 0.72 * math.cos(2 * math.pi * i / n_seg), r_base * 0.72 * math.sin(2 * math.pi * i / n_seg), h_base)) for i in range(n_seg)]
    bm.faces.new(t_ring)
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm.faces.new((b_ring[i], b_ring[j], t_ring[j], t_ring[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Glyph_Stipple_Dot_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new("Glyph_Stipple_Dot", mesh)
    ob.data.materials.append(mat_mw)
    _link_only_to(ob, proto_col)
    return ob


def _build_milky_way_gn(proto_ob, mat_mw):
    ng = bpy.data.node_groups.new("GN_MilkyWay_Stipple", "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_scale = ng.interface.new_socket(name="Stipple Scale", in_out="INPUT", socket_type="NodeSocketFloat")
    s_scale.default_value = 0.76
    s_scale.min_value = 0.0
    s_scale.max_value = 3.0

    s_dens = ng.interface.new_socket(name="Density", in_out="INPUT", socket_type="NodeSocketFloat")
    s_dens.default_value = 0.88
    s_dens.min_value = 0.0
    s_dens.max_value = 1.0

    s_z = ng.interface.new_socket(name="Emboss Z Scale", in_out="INPUT", socket_type="NodeSocketFloat")
    s_z.default_value = 0.25
    s_z.min_value = 0.05
    s_z.max_value = 8.0

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    n_obj = nodes.new("GeometryNodeObjectInfo")
    n_obj.inputs["Object"].default_value = proto_ob

    n_rad = nodes.new("GeometryNodeInputNamedAttribute")
    n_rad.data_type = "FLOAT"
    n_rad.inputs["Name"].default_value = "stipple_radius"

    n_rnd = nodes.new("GeometryNodeInputNamedAttribute")
    n_rnd.data_type = "FLOAT"
    n_rnd.inputs["Name"].default_value = "stipple_rand"

    n_sel = nodes.new("ShaderNodeMath")
    n_sel.operation = "LESS_THAN"
    links.new(n_rnd.outputs["Attribute"], n_sel.inputs[0])
    links.new(n_in.outputs["Density"], n_sel.inputs[1])

    n_xy = nodes.new("ShaderNodeMath")
    n_xy.operation = "MULTIPLY"
    links.new(n_rad.outputs["Attribute"], n_xy.inputs[0])
    links.new(n_in.outputs["Stipple Scale"], n_xy.inputs[1])

    n_sc_vec = nodes.new("ShaderNodeCombineXYZ")
    links.new(n_xy.outputs["Value"], n_sc_vec.inputs["X"])
    links.new(n_xy.outputs["Value"], n_sc_vec.inputs["Y"])
    links.new(n_in.outputs["Emboss Z Scale"], n_sc_vec.inputs["Z"])

    n_inst = nodes.new("GeometryNodeInstanceOnPoints")
    links.new(n_in.outputs["Geometry"], n_inst.inputs["Points"])
    links.new(n_sel.outputs["Value"], n_inst.inputs["Selection"])
    links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    links.new(n_sc_vec.outputs["Vector"], n_inst.inputs["Scale"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat_mw
    links.new(n_inst.outputs["Instances"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


def build_milky_way_stipple(col, proto_col, astro: dict, layout: dict, mat_mw):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    rng = random.Random(18501213)

    coords, radii, rands = [], [], []
    mw_lay = layout.get("milky_way_stipples")
    if mw_lay and isinstance(mw_lay, dict) and (mw_lay.get("points") or mw_lay.get("border_dots")):
        for pt in mw_lay.get("points", []):
            x_m, y_m = float(pt[0]), float(pt[1])
            rad_m = float(pt[2]) * 0.001 if len(pt) > 2 else 0.00018
            coords.append((x_m, y_m, 0.0))
            radii.append(max(0.00010, min(0.00032, rad_m)))
            rands.append(rng.random())
        for bd in mw_lay.get("border_dots", []):
            x_m, y_m = float(bd[0]), float(bd[1])
            rad_m = float(bd[2]) * 0.001 if len(bd) > 2 else 0.00021
            coords.append((x_m, y_m, 0.0))
            radii.append(max(0.00012, min(0.00034, rad_m)))
            rands.append(rng.random() * 0.65)
    else:
        for pt in astro.get("milky_way_stipples", []):
            u, v = float(pt[0]), float(pt[1])
            if u * u + v * v > 0.992 * 0.992:
                continue
            w = float(pt[2]) if len(pt) > 2 else 0.65
            x_m, y_m = _uv_to_m(u, v, cx, cy, r)
            coords.append((x_m, y_m, 0.0))
            radii.append(0.00012 + 0.00012 * max(0.0, min(1.0, w)))
            rands.append(rng.random())

    n_pts = len(coords)
    mesh = bpy.data.meshes.new("MilkyWay_Stipple_Cloud_Mesh")
    if n_pts > 0:
        mesh.vertices.add(n_pts)
        mesh.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
        a_rad = mesh.attributes.new(name="stipple_radius", type="FLOAT", domain="POINT")
        a_rad.data.foreach_set("value", np.array(radii, dtype=np.float32))
        a_rnd = mesh.attributes.new(name="stipple_rand", type="FLOAT", domain="POINT")
        a_rnd.data.foreach_set("value", np.array(rands, dtype=np.float32))
    mesh.update()

    ob = bpy.data.objects.new("MilkyWay_Stipple_Cloud", mesh)
    ob.data.materials.append(mat_mw)
    _link_only_to(ob, col)
    _tag_layer(ob, "milky_way", "milky_way")

    proto_ob = _build_stipple_prototype(proto_col, mat_mw)
    ng = _build_milky_way_gn(proto_ob, mat_mw)
    mod = ob.modifiers.new("GN_MilkyWay_Stipple", "NODES")
    mod.node_group = ng
    return ob, n_pts


# ==============================================================================
# 8. COLLECTION 05: CLASSICAL CONSTELLATION ILLUSTRATIONS (LIVE BEVELED CURVES)
# ==============================================================================

def _build_burin_bevel_profile(name: str, proto_col, height_ratio: float = 0.44):
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "2D"
    sp = cd.splines.new("POLY")
    pts = [
        (-1.0, 0.0, 0.0, 1.0),
        (-0.72, height_ratio, 0.0, 1.0),
        (0.72, height_ratio, 0.0, 1.0),
        (1.0, 0.0, 0.0, 1.0),
    ]
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = p
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cd)
    _link_only_to(ob, proto_col)
    return ob


def _sanitize_name(name: str) -> str:
    return "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in name.strip()).strip("_")


def build_constellation_illustrations(col, proto_col, const_data: dict, layout: dict, mat_art):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    prof_ob = _build_burin_bevel_profile("Profile_Burin_Bevel", proto_col, height_ratio=0.44)

    weight_half_w = {
        "primary_contour": 0.000120,
        "primary":         0.000120,
        "secondary":       0.000088,
        "fine_detail":     0.000062,
        "detail":          0.000062,
        "hatching":        0.000052,
    }

    built_count, total_strokes = 0, 0
    for con in const_data.get("constellations", []):
        cname = con.get("name") or con.get("iau_code") or f"Con_{built_count}"
        strokes = con.get("strokes", [])
        if not strokes:
            continue

        cd = bpy.data.curves.new(f"ConstArt_{_sanitize_name(cname)}_Curve", "CURVE")
        cd.dimensions = "3D"
        cd.twist_mode = "Z_UP"
        cd.bevel_mode = "OBJECT"
        cd.bevel_object = prof_ob
        cd.use_fill_caps = True
        cd.resolution_u = 4

        n_added = 0
        for st in strokes:
            raw_pts = st.get("points", [])
            if len(raw_pts) < 2:
                continue
            pts_m = []
            for p in raw_pts:
                xm, ym = _uv_to_m(p[0], p[1], cx, cy, r)
                if not pts_m or math.hypot(xm - pts_m[-1][0], ym - pts_m[-1][1]) > 0.00004:
                    pts_m.append((xm, ym))
            if len(pts_m) < 2:
                continue

            closed = bool(st.get("closed", False))
            if closed and len(pts_m) > 2 and math.hypot(pts_m[0][0] - pts_m[-1][0], pts_m[0][1] - pts_m[-1][1]) < 0.00015:
                pts_m.pop()
            if len(pts_m) < 2:
                continue

            w_key = str(st.get("weight", "primary_contour")).lower()
            base_rad = float(st["width_mm"]) * 0.0005 if "width_mm" in st else weight_half_w.get(w_key, 0.00010)
            base_rad = min(base_rad, 0.000125)

            sp = cd.splines.new("POLY")
            sp.points.add(len(pts_m) - 1)

            cum = [0.0]
            for i in range(1, len(pts_m)):
                cum.append(cum[-1] + math.hypot(pts_m[i][0] - pts_m[i - 1][0], pts_m[i][1] - pts_m[i - 1][1]))
            total_l = cum[-1] or 1.0

            # Expressive 1850 copperplate burin pressure modulation along open strokes
            for i, (xm, ym) in enumerate(pts_m):
                sp.points[i].co = (xm, ym, 0.0, 1.0)
                if closed or total_l < 0.0018:
                    taper = 1.0
                else:
                    s_frac = cum[i] / total_l
                    edge = min(s_frac, 1.0 - s_frac)
                    if edge < 0.14:
                        taper = 0.35 + 0.65 * (edge / 0.14)
                    else:
                        # Subtle organic burin swell in the belly of curved strokes
                        taper = 0.94 + 0.12 * math.sin(math.pi * s_frac)
                sp.points[i].radius = base_rad * taper

            sp.use_cyclic_u = closed
            n_added += 1
            total_strokes += 1

        if n_added == 0:
            bpy.data.curves.remove(cd)
            continue

        ob = bpy.data.objects.new(f"ConstArt_{_sanitize_name(cname)}", cd)
        ob.data.materials.append(mat_art)
        ob["iau_code"] = str(con.get("iau_code", ""))
        _link_only_to(ob, col)
        _tag_layer(ob, "constellation_art", "constellation_art")
        built_count += 1

    return built_count, total_strokes


# ==============================================================================
# 9. COLLECTION 06: TOGGLEABLE ASTERISM TRACE LINES
# ==============================================================================

def build_asterism_traces(col, proto_col, astro: dict, layout: dict, mat_ast):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    prof_ob = _build_burin_bevel_profile("Profile_Asterism_Bevel", proto_col, height_ratio=0.35)

    count = 0
    for item in astro.get("asterism_lines", []):
        con = item.get("con") or item.get("key") or f"Ast_{count}"
        segs = item.get("segments", [])
        if not segs:
            continue
        cd = bpy.data.curves.new(f"Asterism_{_sanitize_name(con)}_Curve", "CURVE")
        cd.dimensions = "3D"
        cd.twist_mode = "Z_UP"
        cd.bevel_mode = "OBJECT"
        cd.bevel_object = prof_ob
        cd.use_fill_caps = True
        added = 0
        for seg in segs:
            if len(seg) < 2:
                continue
            sp = cd.splines.new("POLY")
            sp.points.add(len(seg) - 1)
            for i, p in enumerate(seg):
                xm, ym = _uv_to_m(p[0], p[1], cx, cy, r)
                sp.points[i].co = (xm, ym, 0.0, 1.0)
                sp.points[i].radius = 0.00010
            added += 1
        if added == 0:
            bpy.data.curves.remove(cd)
            continue
        ob = bpy.data.objects.new(f"Asterism_{_sanitize_name(con)}", cd)
        ob.data.materials.append(mat_ast)
        _link_only_to(ob, col)
        _tag_layer(ob, "asterism", "asterism")
        count += 1
    return count


# ==============================================================================
# 10. COLLECTION 07: MUIR-WAY STAR JEWELS, DEDICATED PLANET KNOCKOUTS & MOON/SATURN
# ==============================================================================

def _star_radius_m(tier: int, mag: float) -> float:
    """Calibrated Muir-Way 1850 star hierarchy (B6 + T3-M1 fix!):
       Bold radiant Mag 1–2 jewels, clean Mag 3–4 cross/diamonds, delicate fine Mag 5 pinpricks!"""
    if tier == 1:
        t = max(0.0, min(1.0, (1.5 - mag) / 3.0))
        return 0.0037 + 0.0013 * t   # 3.7..5.0 mm lush sunburst jewels!
    if tier == 2:
        t = max(0.0, min(1.0, (2.5 - mag) / 1.0))
        return 0.0025 + 0.00060 * t  # 2.5..3.1 mm bold 6-pt starbursts!
    if tier == 3:
        t = max(0.0, min(1.0, (3.5 - mag) / 1.0))
        return 0.00165 + 0.00035 * t # 1.65..2.00 mm crisp 4-pt concave cross!
    if tier == 4:
        t = max(0.0, min(1.0, (4.5 - mag) / 1.0))
        return 0.00105 + 0.00022 * t # 1.05..1.27 mm crisp 4-pt diamonds!
    if tier == 5:
        t = max(0.0, min(1.0, (5.5 - mag) / 1.0))
        return 0.00024 + 0.00008 * t # 0.24..0.32 mm delicate 1850 pinpricks (T3-M1 fix!)
    return 0.00018


def _resolve_moon_bright_limb_deg(astro: dict, moon_pl: dict) -> float:
    """Dynamic Moon crescent angle toward the exact Sun position (T2-M2 fix!)."""
    if "moon_bright_limb_pa_disc_deg" in moon_pl:
        return float(moon_pl["moon_bright_limb_pa_disc_deg"])
    meta = astro.get("metadata", {})
    if "moon_bright_limb_pa_disc_deg" in meta:
        return float(meta["moon_bright_limb_pa_disc_deg"])
    # Analytical fallback from Sun & Moon stereographic vectors
    sun = next((p for p in astro.get("planets", []) if p.get("name") == "Sun"), None)
    if sun is not None:
        return math.degrees(math.atan2(float(sun["v"]) - float(moon_pl["v"]), float(sun["u"]) - float(moon_pl["u"])))
    return -7.95


def _add_crescent_moon_to_bm(bm, cx: float, cy: float, radius: float, phase_frac: float, bright_limb_deg: float, crown_h: float):
    """Build classical 19th-century engraved Moon crescent aimed dynamically at `bright_limb_deg`!"""
    n_seg = 40
    k = 1.0 - 2.0 * max(0.05, min(0.95, phase_frac))  # ~ +0.54 for 22.8% waxing crescent
    tilt = math.radians(bright_limb_deg)
    ct, st = math.cos(tilt), math.sin(tilt)

    def rot_pt(lx, ly):
        return (cx + lx * ct - ly * st, cy + lx * st + ly * ct)

    # Outer illuminated limb points along local +X (rotated by bright_limb_deg to face Sun!)
    outer_pts, inner_pts = [], []
    for i in range(n_seg + 1):
        a = -math.pi * 0.5 + math.pi * i / n_seg
        outer_pts.append(rot_pt(radius * math.cos(a), radius * math.sin(a)))
        inner_pts.append(rot_pt(radius * k * math.cos(a), radius * math.sin(a)))

    for i in range(n_seg):
        o0, o1 = outer_pts[i], outer_pts[i + 1]
        in0, in1 = inner_pts[i], inner_pts[i + 1]
        if i == 0:
            v0, v1, v2 = bm.verts.new((o0[0], o0[1], 0.0)), bm.verts.new((o1[0], o1[1], 0.0)), bm.verts.new((in1[0], in1[1], 0.0))
            t0, t1, t2 = bm.verts.new((o0[0], o0[1], crown_h * 0.5)), bm.verts.new((o1[0], o1[1], crown_h)), bm.verts.new((in1[0], in1[1], crown_h))
            bm.faces.new((t0, t1, t2))
            bm.faces.new((v0, v1, t1, t0))
            bm.faces.new((v2, v0, t0, t2))
        elif i == n_seg - 1:
            v0, v1, v2 = bm.verts.new((o0[0], o0[1], 0.0)), bm.verts.new((o1[0], o1[1], 0.0)), bm.verts.new((in0[0], in0[1], 0.0))
            t0, t1, t2 = bm.verts.new((o0[0], o0[1], crown_h)), bm.verts.new((o1[0], o1[1], crown_h * 0.5)), bm.verts.new((in0[0], in0[1], crown_h))
            bm.faces.new((t0, t1, t2))
            bm.faces.new((v0, v1, t1, t0))
            bm.faces.new((v1, v2, t2, t1))
        else:
            b0, b1, b2, b3 = (
                bm.verts.new((o0[0], o0[1], 0.0)), bm.verts.new((o1[0], o1[1], 0.0)),
                bm.verts.new((in1[0], in1[1], 0.0)), bm.verts.new((in0[0], in0[1], 0.0)),
            )
            t0, t1, t2, t3 = (
                bm.verts.new((o0[0], o0[1], crown_h)), bm.verts.new((o1[0], o1[1], crown_h)),
                bm.verts.new((in1[0], in1[1], crown_h)), bm.verts.new((in0[0], in0[1], crown_h)),
            )
            bm.faces.new((t0, t1, t2, t3))
            bm.faces.new((b0, b1, t1, t0))
            bm.faces.new((b2, b3, t3, t2))

    # Subtle engraved dark-limb full lunar circle
    dark_ring = [rot_pt(radius * math.cos(2 * math.pi * i / 48), radius * math.sin(2 * math.pi * i / 48)) for i in range(48)]
    _add_beveled_polyline(bm, dark_ring, 0.000080, crown_h * 0.55, closed=True)


def _add_saturn_to_bm(bm, cx: float, cy: float, crown_h: float):
    r_orb = 0.00180
    n_seg = 16
    b_ring = [bm.verts.new((cx + r_orb * math.cos(2 * math.pi * i / n_seg), cy + r_orb * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    m_ring = [bm.verts.new((cx + r_orb * 0.72 * math.cos(2 * math.pi * i / n_seg), cy + r_orb * 0.72 * math.sin(2 * math.pi * i / n_seg), crown_h * 0.75)) for i in range(n_seg)]
    apex = bm.verts.new((cx, cy, crown_h))
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm.faces.new((b_ring[i], b_ring[j], m_ring[j], m_ring[i]))
        bm.faces.new((m_ring[i], m_ring[j], apex))

    a, b = 0.0040, 0.00120
    tilt = math.radians(23.0)
    ct, st = math.cos(tilt), math.sin(tilt)
    ring_pts = [(cx + (a * math.cos(2 * math.pi * i / 48)) * ct - (b * math.sin(2 * math.pi * i / 48)) * st,
                 cy + (a * math.cos(2 * math.pi * i / 48)) * st + (b * math.sin(2 * math.pi * i / 48)) * ct)
                for i in range(48)]
    _add_beveled_polyline(bm, ring_pts, 0.00021, crown_h * 0.82, closed=True)


def build_stars_and_planets(col, astro: dict, layout: dict, mats: dict, include_mag6: bool = False):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    tier_bms = {t: bmesh.new() for t in (1, 2, 3, 4, 5, 6)}
    tier_crowns = {1: 0.000145, 2: 0.000125, 3: 0.000100, 4: 0.000080, 5: 0.000055, 6: 0.000045}
    bm_star_halos = bmesh.new()
    bm_planet_halos = bmesh.new()

    counts = {t: 0 for t in (1, 2, 3, 4, 5, 6)}
    # Render ALL stars in maui_2026_12_13_2111.json (`r <= 1.0001`) for exact 1:1 count parity (M5 fix!)
    for st in astro.get("stars", []):
        u, v = float(st["u"]), float(st["v"])
        if u * u + v * v > 1.0001:
            continue
        tier = int(st.get("tier", st.get("mag_class", 5)))
        if tier < 1 or tier > 6:
            continue
        if tier == 6 and not include_mag6:
            continue
        mag = float(st.get("mag", 5.0))
        xm, ym = _uv_to_m(u, v, cx, cy, r)
        rad = _star_radius_m(tier, mag)
        _add_faceted_star_to_bm(tier_bms[tier], xm, ym, rad, tier, tier_crowns[tier])
        counts[tier] += 1

        # Shadowless paper knockout halos on Mag 1, 2, 3, AND 4 stars (B6 fix!)
        if tier in (1, 2, 3, 4):
            halo_scale = {1: 0.78, 2: 0.76, 3: 0.74, 4: 0.76}[tier]
            _add_flat_disc_to_bm(bm_star_halos, xm, ym, rad * halo_scale, n_seg=22 if tier <= 2 else 14)

    tier_names = {
        1: "Stars_Mag1_Sunburst",
        2: "Stars_Mag2_Starburst",
        3: "Stars_Mag3_CrossStar",
        4: "Stars_Mag4_Diamond",
        5: "Stars_Mag5_Pinpoint",
        6: "Stars_Mag6_Faint",
    }
    for t in (1, 2, 3, 4, 5, 6):
        bm = tier_bms[t]
        if len(bm.verts) > 0:
            _finalize_bmesh_object(tier_names[t], bm, mats["stars"], col, "stars", "stars")
        else:
            bm.free()

    # Naked-eye bright solar system bodies ONLY: Moon & Saturn (B3 fix: NO mystery Uranus!)
    bm_planets = bmesh.new()
    visible_planets = []
    for pl in astro.get("planets", []):
        if not pl.get("visible", False):
            continue
        name = str(pl.get("name", ""))
        if name not in ("Moon", "Saturn"):
            continue
        u, v = float(pl["u"]), float(pl["v"])
        if u * u + v * v > 1.0:
            continue
        xm, ym = _uv_to_m(u, v, cx, cy, r)
        if name == "Moon":
            pa_deg = _resolve_moon_bright_limb_deg(astro, pl)
            # Dedicated Planet_Knockout_Halos sits ABOVE Stars_Mag1..5 so ZERO stars pierce Moon dark limb!
            _add_flat_disc_to_bm(bm_planet_halos, xm, ym, 0.0044, n_seg=32)
            _add_crescent_moon_to_bm(
                bm_planets, xm, ym,
                radius=0.0039,
                phase_frac=float(pl.get("phase_frac", 0.228)),
                bright_limb_deg=pa_deg,
                crown_h=0.000155,
            )
            visible_planets.append(f"Moon (PA={pa_deg:.2f}deg)")
        elif name == "Saturn":
            _add_flat_disc_to_bm(bm_planet_halos, xm, ym, 0.0042, n_seg=28)
            _add_saturn_to_bm(bm_planets, xm, ym, crown_h=0.000155)
            visible_planets.append("Saturn")

    if len(bm_star_halos.verts) > 0:
        _finalize_bmesh_object(
            "Star_Knockout_Halos",
            bm_star_halos,
            mats["knockout"],
            col,
            "star_knockouts",
            "star_knockouts",
            force_up_normals=True,
            cast_shadow=False,
        )
    else:
        bm_star_halos.free()

    if len(bm_planet_halos.verts) > 0:
        _finalize_bmesh_object(
            "Planet_Knockout_Halos",
            bm_planet_halos,
            mats["knockout"],
            col,
            "planet_knockouts",
            "planet_knockouts",
            force_up_normals=True,
            cast_shadow=False,
        )
    else:
        bm_planet_halos.free()

    if len(bm_planets.verts) > 0:
        _finalize_bmesh_object("Planets_and_Moon", bm_planets, mats["stars"], col, "planets", "planets")
    else:
        bm_planets.free()

    return counts, visible_planets


# ==============================================================================
# 11. COLLECTION 08: TYPOGRAPHY LABELS + SHADOWLESS MICRO-KNOCKOUT PADS
# ==============================================================================

def build_typography_labels(col, layout: dict, mats: dict, fonts: dict):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    bm_txt_ko = bmesh.new()
    built = 0

    sky_ko_cats = {"constellation", "planet", "great_circle", "special", "great_circle_deg", "meridian_deg"}

    for idx, lbl in enumerate(layout.get("labels", [])):
        text = str(lbl.get("text", "")).strip()
        if not text:
            continue
        cat = str(lbl.get("category", "label"))
        lid = _sanitize_name(str(lbl.get("id", f"{cat}_{text}_{idx}")))
        fstyle = str(lbl.get("font_style", "regular")).lower()
        font = fonts["italic"] if "italic" in fstyle else fonts["regular"]
        size_mm = float(lbl.get("size_mm", 3.55))
        tracking = float(lbl.get("tracking", 0.08))
        align = str(lbl.get("align", "CENTER")).upper()
        if align not in ("LEFT", "CENTER", "RIGHT"):
            align = "CENTER"

        curved_chars = lbl.get("curved_chars") or lbl.get("chars")
        if curved_chars:
            _create_curved_chars_group(
                f"Lbl_{lid}",
                curved_chars,
                size_mm=size_mm,
                font=font,
                mat=mats["typography"],
                col=col,
                z_key="typography",
            )
            if cat in sky_ko_cats:
                pad_r = max(0.0012, size_mm * 0.00055)
                for ch in curved_chars:
                    if str(ch.get("char", "")).strip():
                        _add_flat_disc_to_bm(bm_txt_ko, float(ch["x_m"]), float(ch["y_m"]), pad_r, n_seg=12)
            built += 1
            continue

        if "x_m" in lbl and "y_m" in lbl:
            xm, ym = float(lbl["x_m"]), float(lbl["y_m"])
        elif "u" in lbl and "v" in lbl:
            xm, ym = _uv_to_m(lbl["u"], lbl["v"], cx, cy, r)
        else:
            continue

        angle_deg = float(lbl.get("angle_deg", 0.0))
        _create_font_object(
            f"Lbl_{lid}",
            text,
            xm,
            ym,
            size_mm,
            angle_deg,
            font,
            mats["typography"],
            col,
            align_x=align,
            align_y="CENTER",
            tracking=tracking,
            z_key="typography",
        )
        # Tight shadowless paper micro-knockout pad directly under sky labels (uses exact box_w_mm / box_h_mm!)
        if cat in sky_ko_cats:
            sz_m = size_mm * 0.001
            tr_fac = (1.0 + tracking) if tracking < 0.70 else tracking
            est_w = float(lbl["box_w_mm"]) * 0.001 if "box_w_mm" in lbl else max(sz_m * 0.9, len(text) * sz_m * 0.56 * tr_fac)
            est_h = float(lbl["box_h_mm"]) * 0.001 if "box_h_mm" in lbl else sz_m * 0.88
            half_w = est_w * 0.5 + 0.00055
            half_h = est_h * 0.5 + 0.00045
            cx_pad, ym_pad = xm, ym
            if align == "LEFT":
                cx_pad = xm + est_w * 0.5 * math.cos(math.radians(angle_deg))
                ym_pad = ym + est_w * 0.5 * math.sin(math.radians(angle_deg))
            elif align == "RIGHT":
                cx_pad = xm - est_w * 0.5 * math.cos(math.radians(angle_deg))
                ym_pad = ym - est_w * 0.5 * math.sin(math.radians(angle_deg))
            _add_flat_pill_to_bm(bm_txt_ko, cx_pad, ym_pad, half_w, half_h, angle_deg)
        built += 1

    if len(bm_txt_ko.verts) > 0:
        _finalize_bmesh_object(
            "Typography_Knockout_Halos",
            bm_txt_ko,
            mats["knockout"],
            col,
            "text_knockouts",
            "text_knockouts",
            force_up_normals=True,
            cast_shadow=False,
        )
    else:
        bm_txt_ko.free()

    return built


# ==============================================================================
# 12. COLLECTION 09: DRIP RIG, ZERO-PYTHON NATIVE DRIVERS, CAMERAS & LIGHTS
# ==============================================================================

def _add_safe_prop_driver(target_owner, prop_name: str, ctrl_ob, ctrl_prop: str, index: int = -1):
    """
    Create a 100% security-sandbox-safe Blender `AVERAGE` Single-Property Driver (T2-M1 fix!).
    Has ZERO Python expression — works live even when `Auto Run Python Scripts = OFF`!
    """
    try:
        fc = target_owner.driver_add(prop_name, index) if index >= 0 else target_owner.driver_add(prop_name)
        drv = fc.driver
        drv.type = "AVERAGE"
        var = drv.variables.new()
        var.name = "val"
        var.type = "SINGLE_PROP"
        tgt = var.targets[0]
        tgt.id_type = "OBJECT"
        tgt.id = ctrl_ob
        tgt.data_path = f'["{ctrl_prop}"]'
        return True
    except Exception:
        return False


def wire_native_drip_drivers(ctrl_ob):
    """Wire live zero-Python drivers from `DRIP_CONTROLS` custom props to core materials & curves."""
    wired = 0
    # 1. Metallic Foil driver on all hero ink/foil materials
    for mname in ("Mat_Ink_Stars_Frame", "Mat_Ink_Typography", "Mat_Ink_GreatCircles", "Mat_Ink_ConstellationArt", "Mat_Ink_MilkyWay"):
        mat = bpy.data.materials.get(mname)
        if mat and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Ink_BSDF")
            if bsdf and _add_safe_prop_driver(bsdf.inputs["Metallic"], "default_value", ctrl_ob, "foil_metallic"):
                wired += 1
    # 2. Foil Roughness driver on hero stars/frame
    mat_stars = bpy.data.materials.get("Mat_Ink_Stars_Frame")
    if mat_stars and mat_stars.node_tree:
        bsdf = mat_stars.node_tree.nodes.get("Ink_BSDF")
        if bsdf and _add_safe_prop_driver(bsdf.inputs["Roughness"], "default_value", ctrl_ob, "foil_roughness"):
            wired += 1
    # 3. True Alpha drivers for layer opacities
    for mname, prop in (
        ("Mat_Ink_ConstellationArt", "constellation_opacity"),
        ("Mat_Ink_Asterism", "asterism_opacity"),
        ("Mat_Ink_Boundaries", "boundaries_opacity"),
        ("Mat_Ink_Graticule", "graticule_opacity"),
        ("Mat_Ink_GreatCircles", "railroad_opacity"),
    ):
        mat = bpy.data.materials.get(mname)
        if mat and mat.node_tree:
            nv = mat.node_tree.nodes.get("Ink_Alpha_Value")
            if nv and _add_safe_prop_driver(nv.outputs[0], "default_value", ctrl_ob, prop):
                wired += 1
    # 4. Paper Grain driver on both Paper & Knockout materials
    for mname in ("Mat_Archival_Paper", "Mat_Knockout_Paper"):
        mat = bpy.data.materials.get(mname)
        if mat and mat.node_tree:
            nv = mat.node_tree.nodes.get("Paper_Grain_Value")
            if nv and _add_safe_prop_driver(nv.outputs[0], "default_value", ctrl_ob, "paper_grain"):
                wired += 1
    # 5. Burin stroke weight driver on Profile_Burin_Bevel.scale.x
    prof = bpy.data.objects.get("Profile_Burin_Bevel")
    if prof and _add_safe_prop_driver(prof, "scale", ctrl_ob, "constellation_stroke_weight", index=0):
        wired += 1
    return wired


def _find_orion_taurus_focus(astro: dict, layout: dict):
    disc = layout["disc"]
    cx, cy, r = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    targets = []
    for st in astro.get("stars", []):
        if st.get("proper") in ("Betelgeuse", "Aldebaran", "Bellatrix", "Alnilam", "Capella", "Elnath"):
            targets.append(_uv_to_m(st["u"], st["v"], cx, cy, r))
    if targets:
        return (sum(p[0] for p in targets) / len(targets), sum(p[1] for p in targets) / len(targets))
    return (cx - 0.048, cy - 0.012)


def build_rig_cameras_lights(col, scene, astro: dict, layout: dict):
    sheet_w = float(layout["sheet"]["width_m"])
    sheet_h = float(layout["sheet"]["height_m"])

    # 1. DRIP_CONTROLS Empty (synced with N-Panel + zero-Python native drivers!)
    ctrl = bpy.data.objects.new("DRIP_CONTROLS", None)
    ctrl.empty_display_type = "SPHERE"
    ctrl.empty_display_size = 0.018
    ctrl.location = (sheet_w * 0.5 + 0.04, sheet_h * 0.5 - 0.04, 0.01)
    # Initialize custom properties cleanly BEFORE wiring drivers!
    for k, v in drip_ui.PRESETS["ASA_SMITH_1850"].items():
        if isinstance(v, (int, float, str, bool)):
            ctrl[k] = v
    _link_only_to(ctrl, col)

    # 2. World Environment
    world = bpy.data.worlds.new("Celestial_Gallery_World")
    if world.node_tree is None:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs[0].default_value = (0.96, 0.94, 0.90, 1.0)
        bg.inputs[1].default_value = 0.06
    scene.world = world

    # 3. Calibrated 3-point gallery lighting rig
    l_key = bpy.data.lights.new("Light_Gallery_Raking_Key", "AREA")
    l_key.shape = "RECTANGLE"
    l_key.size = 0.55
    l_key.size_y = 0.55
    l_key.color = (1.0, 0.97, 0.92)
    l_key.energy = 3.6
    key_ob = bpy.data.objects.new("Light_Gallery_Raking_Key", l_key)
    key_ob["base_energy"] = 3.6
    _link_only_to(key_ob, col)

    l_fill = bpy.data.lights.new("Light_Archival_Overhead_Fill", "AREA")
    l_fill.shape = "RECTANGLE"
    l_fill.size = 1.45
    l_fill.size_y = 1.65
    l_fill.color = (0.985, 0.985, 0.99)
    l_fill.energy = 9.2
    fill_ob = bpy.data.objects.new("Light_Archival_Overhead_Fill", l_fill)
    fill_ob.location = (0.0, 0.0, 1.35)
    fill_ob["base_energy"] = 9.2
    _link_only_to(fill_ob, col)

    l_rim = bpy.data.lights.new("Light_Foil_Rim", "AREA")
    l_rim.shape = "RECTANGLE"
    l_rim.size = 0.65
    l_rim.size_y = 0.32
    l_rim.color = (1.0, 0.92, 0.78)
    l_rim.energy = 3.2
    rim_ob = bpy.data.objects.new("Light_Foil_Rim", l_rim)
    rim_ob["base_energy"] = 3.2
    _link_only_to(rim_ob, col)

    # 4. Cam_Print_Front (Exact 4:5 orthographic print camera)
    cam_f = bpy.data.cameras.new("Cam_Print_Front")
    cam_f.type = "ORTHO"
    cam_f.sensor_fit = "VERTICAL"
    cam_f.ortho_scale = sheet_h
    cam_f.clip_start = 0.05
    cam_f.clip_end = 5.0
    cam_f_ob = bpy.data.objects.new("Cam_Print_Front", cam_f)
    cam_f_ob.location = (0.0, 0.0, 1.20)
    _link_only_to(cam_f_ob, col)

    # 5. Cam_Drip_Macro_3Q (Crisp wider-DOF f/14 museum macro across Orion/Taurus/Auriga — T2-M4 fix!)
    fx, fy = _find_orion_taurus_focus(astro, layout)
    cam_m = bpy.data.cameras.new("Cam_Drip_Macro_3Q")
    cam_m.type = "PERSP"
    cam_m.lens = 65.0
    cam_m.clip_start = 0.01
    cam_m.clip_end = 5.0
    cam_m.dof.use_dof = True
    cam_m.dof.aperture_fstop = 14.0

    cam_m_pos = Vector((fx + 0.095, fy - 0.175, 0.140))
    target_pt = Vector((fx - 0.004, fy + 0.004, 0.0005))
    aim_vec = target_pt - cam_m_pos
    cam_m.dof.focus_distance = aim_vec.length

    cam_m_ob = bpy.data.objects.new("Cam_Drip_Macro_3Q", cam_m)
    cam_m_ob.location = cam_m_pos
    cam_m_ob.rotation_euler = aim_vec.to_track_quat("-Z", "Y").to_euler()
    _link_only_to(cam_m_ob, col)

    scene.camera = cam_f_ob
    return ctrl, cam_f_ob, cam_m_ob


def embed_studio_ui_script():
    if not UI_SCRIPT_PATH.is_file():
        return
    src = UI_SCRIPT_PATH.read_text(encoding="utf-8")
    name = "pathfindr_celestial_studio_ui.py"
    txt = bpy.data.texts.get(name) or bpy.data.texts.new(name)
    txt.clear()
    txt.write(src)
    txt.use_module = True


# ==============================================================================
# 13. AUTOMATED IN-BLENDER SELF-AUDIT (Z-STACK + GEONODES LIVE REFRESH)
# ==============================================================================

def verify_scene_integrity(scene):
    """Hard assertions run on every build: Z-stack monotonicity (0..8) + GeoNodes live refresh!"""
    # 1. Verify strict Z-monotonicity across all layers at emboss = 0.0, 0.30, 3.20, 8.00!
    order = [k for k, _, _, _ in drip_ui.LAYER_STACK_SPEC]
    for e_val in (0.0, 0.30, 3.20, 8.00):
        st = drip_ui.compute_layer_z_state(e_val)
        for i in range(1, len(order)):
            prev_k, cur_k = order[i - 1], order[i]
            assert st[cur_k]["z_bot"] > st[prev_k]["z_top"] + 1e-6, (
                f"Z-inversion at emboss={e_val}: {cur_k}.z_bot={st[cur_k]['z_bot']:.6f} <= {prev_k}.z_top={st[prev_k]['z_top']:.6f}"
            )

    # 2. Verify actual evaluated world-Z bounds at GILDED_OBSIDIAN (emboss=3.20) in Blender depsgraph!
    drip_ui.apply_preset(scene, "GILDED_OBSIDIAN")
    deps = bpy.context.evaluated_depsgraph_get()

    def _world_z_bounds(ob_name):
        ob = bpy.data.objects.get(ob_name)
        if ob is None or ob.hide_render:
            return None
        ev = ob.evaluated_get(deps)
        mesh = ev.to_mesh()
        if not mesh or len(mesh.vertices) == 0:
            if mesh:
                ev.to_mesh_clear()
            return None
        mat_w = ev.matrix_world
        zs = [(mat_w @ v.co).z for v in mesh.vertices]
        ev.to_mesh_clear()
        return (min(zs), max(zs))

    checks = [
        ("GreatCircle_Meridian", "GreatCircle_Equator"),
        ("GreatCircle_Equator", "GreatCircle_Ecliptic"),
        ("GreatCircle_Ecliptic", "Star_Knockout_Halos"),
        ("Star_Knockout_Halos", "Stars_Mag1_Sunburst"),
        ("Stars_Mag1_Sunburst", "Planet_Knockout_Halos"),
        ("Planet_Knockout_Halos", "Planets_and_Moon"),
        ("Planets_and_Moon", "Typography_Knockout_Halos"),
    ]
    for lo_name, hi_name in checks:
        b_lo = _world_z_bounds(lo_name)
        b_hi = _world_z_bounds(hi_name)
        if b_lo and b_hi:
            assert b_hi[0] > b_lo[1], (
                f"WORLD Z-INVERSION at GILDED_OBSIDIAN: {hi_name} z_min={b_hi[0]:.6f} <= {lo_name} z_max={b_lo[1]:.6f}"
            )

    # 3. Verify live Blender 5.3 GeoNodes Milky Way Density refresh (B7)!
    drip_ui.apply_preset(scene, "ASA_SMITH_1850")
    mw_ob = bpy.data.objects.get("MilkyWay_Stipple_Cloud")
    if mw_ob is not None:
        def _count_instances():
            d = bpy.context.evaluated_depsgraph_get()
            return sum(1 for inst in d.object_instances if inst.is_instance and inst.parent.original == mw_ob)

        c_hi = _count_instances()
        scene.celestial_drip.milky_way_density = 0.20
        c_lo = _count_instances()
        assert c_lo < c_hi * 0.40, f"B7 GeoNodes refresh failed! density=0.88->{c_hi}, density=0.20->{c_lo}"
        drip_ui.apply_preset(scene, "ASA_SMITH_1850")
        print(f"  [AUDIT PASS] GeoNodes live density refresh: {c_hi} -> {c_lo} instances | Z-stack strictly monotonic (0..8)!", flush=True)


# ==============================================================================
# 14. RENDER PROOFS + SIDE-BY-SIDE MUIR COMPARISON PLATE
# ==============================================================================

def _render_ortho_crop(scene, col_rig, cx: float, cy: float, span_m: float, out_path: Path, res: int = 1200, samples: int = 40):
    cam = bpy.data.cameras.new("_Tmp_Crop_Cam")
    cam.type = "ORTHO"
    cam.sensor_fit = "VERTICAL"
    cam.ortho_scale = float(span_m)
    cam.clip_start = 0.05
    cam.clip_end = 5.0
    cam_ob = bpy.data.objects.new("_Tmp_Crop_Cam", cam)
    cam_ob.location = (float(cx), float(cy), 1.20)
    col_rig.objects.link(cam_ob)

    old_cam = scene.camera
    scene.camera = cam_ob
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.cycles.samples = samples
    scene.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)

    scene.camera = old_cam
    bpy.data.objects.remove(cam_ob, do_unlink=True)
    bpy.data.cameras.remove(cam, do_unlink=True)


def _generate_comparison_plate(render_dir: Path):
    py_venv = REPO_ROOT / "output" / "vintage-relief-blends" / "_venv" / "bin" / "python"
    if not py_venv.is_file():
        return
    code = f"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
ref_p = Path({str(REPO_ROOT / 'output/celestial-heavens/reference/muir_detail_1.jpg')!r})
our_p = Path({str(render_dir / 'render_detail_crop_1.png')!r})
out_p = Path({str(render_dir / 'render_comparison_muir.png')!r})
font_p = Path({str(REPO_ROOT / 'prints/assets/fonts/EBGaramond.ttf')!r})
im_ref = Image.open(ref_p).convert('RGB').resize((1200, 1200), Image.Resampling.LANCZOS)
im_our = Image.open(our_p).convert('RGB').resize((1200, 1200), Image.Resampling.LANCZOS)
pad, hdr = 24, 64
canvas = Image.new('RGB', (1200*2 + pad*3, 1200 + hdr + pad*2), (24, 24, 22))
canvas.paste(im_ref, (pad, hdr + pad // 2))
canvas.paste(im_our, (pad*2 + 1200, hdr + pad // 2))
draw = ImageDraw.Draw(canvas)
font = ImageFont.truetype(str(font_p), 28) if font_p.is_file() else ImageFont.load_default()
ink = (218, 209, 188)
draw.text((pad + 600, hdr // 2 + 6), 'GOLD STANDARD · 1850 ASA SMITH (MUIR DETAIL 1)', fill=ink, font=font, anchor='mm')
draw.text((pad*2 + 1800, hdr // 2 + 6), 'PATHFINDR MAUI SKY · BLENDER 5.3 NATIVE CYCLES (DETAIL CROP 1)', fill=ink, font=font, anchor='mm')
canvas.save(out_p, quality=95)
print('[RENDER 6/6] Saved comparison plate:', out_p)
"""
    subprocess.run([str(py_venv), "-c", code], check=True)


def render_all_proofs(scene, col_rig, astro: dict, layout: dict, render_dir: Path, samples: int = 40):
    render_dir.mkdir(parents=True, exist_ok=True)
    cam_front = bpy.data.objects["Cam_Print_Front"]
    cam_macro = bpy.data.objects["Cam_Drip_Macro_3Q"]
    disc = layout["disc"]
    dcx, dcy, dr = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    # 1. Hero Full Archival Print (2400x3000)
    drip_ui.apply_preset(scene, "ASA_SMITH_1850")
    scene.camera = cam_front
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 3000
    scene.cycles.samples = int(samples)
    full_path = render_dir / "render_archival_full.png"
    scene.render.filepath = str(full_path)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[RENDER 1/6] {full_path.name} (2400x3000) in {time.time() - t0:.1f}s", flush=True)

    # 2. Detail Crop 1 (1200x1200 Orion/Taurus/Auriga/Perseus/Milky Way)
    fx1, fy1 = _find_orion_taurus_focus(astro, layout)
    crop1_path = render_dir / "render_detail_crop_1.png"
    t0 = time.time()
    _render_ortho_crop(scene, col_rig, fx1, fy1, span_m=0.130, out_path=crop1_path, res=1200, samples=samples)
    print(f"[RENDER 2/6] {crop1_path.name} (1200x1200) in {time.time() - t0:.1f}s", flush=True)

    # 3. Detail Crop 2 (1200x1200 Saturn/Ecliptic/Equator/Cetus/Pisces/Meridian)
    fx2, fy2 = dcx + 0.042, dcy - 0.025
    for pl in astro.get("planets", []):
        if pl.get("name") == "Saturn" and pl.get("visible"):
            fx2, fy2 = _uv_to_m(pl["u"], pl["v"], dcx, dcy, dr)
            break
    crop2_path = render_dir / "render_detail_crop_2.png"
    t0 = time.time()
    _render_ortho_crop(scene, col_rig, fx2, fy2, span_m=0.130, out_path=crop2_path, res=1200, samples=samples)
    print(f"[RENDER 3/6] {crop2_path.name} (1200x1200) in {time.time() - t0:.1f}s", flush=True)

    # 4. Phone 390px Proof (390x488)
    scene.camera = cam_front
    scene.render.resolution_x = 390
    scene.render.resolution_y = 488
    scene.cycles.samples = max(24, samples // 2)
    phone_path = render_dir / "render_phone_390.png"
    scene.render.filepath = str(phone_path)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[RENDER 4/6] {phone_path.name} (390x488) in {time.time() - t0:.1f}s", flush=True)

    # 5. Gilded Obsidian 22k Gold Foil 3/4 Raking-Light Macro (1600x1200)
    drip_ui.apply_preset(scene, "GILDED_OBSIDIAN")
    scene.camera = cam_macro
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.cycles.samples = max(48, samples)
    gold_path = render_dir / "render_drip_gold_macro.png"
    scene.render.filepath = str(gold_path)
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[RENDER 5/6] {gold_path.name} (1600x1200 Gilded Obsidian 3/4) in {time.time() - t0:.1f}s", flush=True)

    # 6. Side-by-Side Muir Gold Standard Comparison Plate
    _generate_comparison_plate(render_dir)

    # Restore hero archival preset & front camera
    drip_ui.apply_preset(scene, "ASA_SMITH_1850")
    scene.camera = cam_front
    scene.render.resolution_x = 2400
    scene.render.resolution_y = 3000


# ==============================================================================
# MAIN BUILD ENTRYPOINT
# ==============================================================================

def main():
    t_start = time.time()
    args = parse_args()

    astro_p = Path(args.astro)
    const_p = Path(args.constellations)
    layout_p = Path(args.layout)
    out_blend = Path(args.out_blend)
    render_dir = Path(args.render_dir)

    for label, p in (("astro", astro_p), ("constellations", const_p), ("layout", layout_p)):
        if not p.is_file():
            raise FileNotFoundError(f"Missing required upstream dataset ({label}): {p}")

    astro = json.loads(astro_p.read_text(encoding="utf-8"))
    const_data = json.loads(const_p.read_text(encoding="utf-8"))
    layout = json.loads(layout_p.read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Maui_Celestial_Heavens_2026_12_13"

    drip_ui.register()
    backend = _configure_cycles_metal(scene, res_x=2400, res_y=3000, samples=args.samples)

    col_01 = _ensure_collection("01_Paper_Plate_Substrate")
    col_02 = _ensure_collection("02_Neatline_Frame_Furniture")
    col_03 = _ensure_collection("03_Great_Circles_Graticule")
    col_04 = _ensure_collection("04_Milky_Way_Stipple")
    col_05 = _ensure_collection("05_Constellation_Illustrations")
    col_06 = _ensure_collection("06_Asterism_Trace_Lines")
    col_07 = _ensure_collection("07_Engraved_Stars_Planets")
    col_08 = _ensure_collection("08_Typography_Labels")
    col_09 = _ensure_collection("09_Drip_Rig_Camera_Lights")
    col_proto = _ensure_collection("_Prototypes")
    col_proto.hide_viewport = True
    col_proto.hide_render = True

    mats = build_all_materials()
    fonts = _load_fonts(layout)

    sheet_w = float(layout["sheet"]["width_m"])
    sheet_h = float(layout["sheet"]["height_m"])
    build_paper_substrate(col_01, mats["paper"], sheet_w, sheet_h, layout["neatline"]["outer"])
    build_neatline_and_furniture(col_02, layout, mats, fonts)
    build_great_circles_and_graticule(col_03, astro, layout, mats)
    _, n_stipples = build_milky_way_stipple(col_04, col_proto, astro, layout, mats["milky_way"])
    n_cons, n_strokes = build_constellation_illustrations(col_05, col_proto, const_data, layout, mats["constellation"])
    n_ast = build_asterism_traces(col_06, col_proto, astro, layout, mats["asterism"])
    star_counts, vis_planets = build_stars_and_planets(col_07, astro, layout, mats, include_mag6=args.include_mag6)
    n_labels = build_typography_labels(col_08, layout, mats, fonts)
    ctrl_ob, _, _ = build_rig_cameras_lights(col_09, scene, astro, layout)

    n_drivers = wire_native_drip_drivers(ctrl_ob)
    embed_studio_ui_script()
    drip_ui.apply_preset(scene, args.preset)

    # Hard automated verification BEFORE saving/rendering!
    verify_scene_integrity(scene)

    try:
        bpy.ops.file.pack_all()
    except Exception as exc:
        print(f"[WARN] pack_all warning: {exc}", flush=True)

    out_blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)

    packed_fonts = [(f.name, f.packed_file is not None) for f in bpy.data.fonts]
    print(
        f"[BUILD v2 COMPLETE in {time.time() - t_start:.1f}s] {out_blend} ({out_blend.stat().st_size / 1e6:.2f} MB)\n"
        f"  Backend: {backend} | Preset: {args.preset} | Native Safe Drivers: {n_drivers}\n"
        f"  Constellations: {n_cons} objects ({n_strokes} tapered burin curves) | Asterisms: {n_ast}\n"
        f"  Stars: {star_counts} | Planets/Moon: {vis_planets}\n"
        f"  Milky Way Stipples: {n_stipples} (live GeoNodes) | Typography Labels: {n_labels}\n"
        f"  Packed Fonts: {packed_fonts}",
        flush=True,
    )

    if args.render_all:
        render_all_proofs(scene, col_09, astro, layout, render_dir, samples=args.samples)


if __name__ == "__main__":
    main()
