#!/usr/bin/env python3
"""
Pathfindr Celestial Night Timelapse — 18s (540f @ 30fps) Native Blender 5.3 3D Relief Builder
==============================================================================================
Builds the live, self-contained, Sunset-to-Sunrise Maui celestial 3D gold-foil relief animation:
    /Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/maui_night_timelapse_2026_12_13.blend

Stage 1 (QA Keyframes + Benchmark):
    /opt/homebrew/bin/blender --background --python-exit-code 1 \
        --python scripts/build_celestial_night_anim_blend.py -- \
        --render-keyframes --samples 36

Stage 2 (Full 540-Frame Render after QA Tier 1–3 Sign-Off):
    /opt/homebrew/bin/blender --background --python-exit-code 1 -y \
        /Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/maui_night_timelapse_2026_12_13.blend \
        -s 1 -e 540 -a
"""

import argparse
import json
import math
import random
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

import pathfindr_celestial_night_ui as night_ui

DEFAULT_EPHEM = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_2026_12_13_full.json"
DEFAULT_CONST = REPO_ROOT / "output" / "celestial-heavens" / "data" / "constellation_sphere_vectors.json"
DEFAULT_LAYOUT = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_anim_layout.json"
DEFAULT_BLEND = REPO_ROOT / "output" / "celestial-heavens" / "maui_night_timelapse_2026_12_13.blend"
DEFAULT_KF_DIR = REPO_ROOT / "output" / "celestial-heavens" / "renders" / "anim_keyframes"
UI_SCRIPT_PATH = REPO_ROOT / "scripts" / "pathfindr_celestial_night_ui.py"

LAT_DEG = 20.7984


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Build 18s Maui Sunset-to-Sunrise 3D Relief Animation .blend.")
    p.add_argument("--ephem", type=str, default=str(DEFAULT_EPHEM))
    p.add_argument("--constellations", type=str, default=str(DEFAULT_CONST))
    p.add_argument("--layout", type=str, default=str(DEFAULT_LAYOUT))
    p.add_argument("--out-blend", type=str, default=str(DEFAULT_BLEND))
    p.add_argument("--kf-dir", type=str, default=str(DEFAULT_KF_DIR))
    p.add_argument("--preset", type=str, default="GILDED_OBSIDIAN_HERO")
    p.add_argument("--render-keyframes", action="store_true")
    p.add_argument("--samples", type=int, default=36)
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


def _sanitize(name: str) -> str:
    return "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in name.strip()).strip("_")


def _configure_cycles_metal(scene, res_x: int = 1080, res_y: int = 1350, samples: int = 36):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.018
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 12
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
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 540
    scene.frame_current = 1
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return used_backend


def _project_xyz_py(ex: float, ey: float, ez: float, lst_deg: float, lat_deg: float = LAT_DEG):
    """Exact CPU mirror of our Geometry Nodes stereographic projection."""
    lst = math.radians(lst_deg)
    lat = math.radians(lat_deg)
    c_l, s_l = math.cos(lst), math.sin(lst)
    c_p, s_p = math.cos(lat), math.sin(lat)
    xH = ex * c_l + ey * s_l
    yH = ex * s_l - ey * c_l
    Uz = xH * c_p + ez * s_p
    UN = -xH * s_p + ez * c_p
    denom = max(0.08, 1.0 + Uz)
    u = yH / denom
    v = UN / denom
    alt_deg = math.degrees(math.asin(max(-1.0, min(1.0, Uz))))
    return u, v, math.hypot(u, v), alt_deg, Uz


def _add_safe_driver(target_owner, prop_name: str, ctrl_ob, ctrl_prop: str, index: int = -1):
    """Zero-Python Blender AVERAGE single-property driver (works even with Auto Run Scripts = OFF!)."""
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


# ==============================================================================
# 1. MATERIALS (OBSIDIAN COTTON RAG + LUMINOUS CHAMPAGNE 22K GOLD FOIL)
# ==============================================================================

def _new_material(name: str):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.node_tree.nodes.clear()
    return mat, mat.node_tree


def _build_paper_material(name: str, base_hex="#111113", mottle_hex="#232226", with_alpha: bool = False):
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Paper_BSDF"
    n_bsdf.inputs["Roughness"].default_value = 0.93
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.13
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    if with_alpha:
        n_alpha = nodes.new("ShaderNodeValue")
        n_alpha.name = "Paper_KO_Alpha"
        n_alpha.outputs[0].default_value = 1.0
        links.new(n_alpha.outputs[0], n_bsdf.inputs["Alpha"])

    n_geom = nodes.new("ShaderNodeNewGeometry")

    n_grain_val = nodes.new("ShaderNodeValue")
    n_grain_val.name = "Paper_Grain_Value"
    n_grain_val.outputs[0].default_value = 0.78

    n_m1 = nodes.new("ShaderNodeTexNoise")
    n_m1.inputs["Scale"].default_value = 24.0
    n_m1.inputs["Detail"].default_value = 5.0
    n_m1.inputs["Roughness"].default_value = 0.60
    links.new(n_geom.outputs["Position"], n_m1.inputs["Vector"])

    n_m2 = nodes.new("ShaderNodeTexNoise")
    n_m2.inputs["Scale"].default_value = 145.0
    n_m2.inputs["Detail"].default_value = 8.0
    n_m2.inputs["Roughness"].default_value = 0.72
    links.new(n_geom.outputs["Position"], n_m2.inputs["Vector"])

    n_m3 = nodes.new("ShaderNodeTexNoise")
    n_m3.inputs["Scale"].default_value = 520.0
    n_m3.inputs["Detail"].default_value = 12.0
    n_m3.inputs["Roughness"].default_value = 0.82
    links.new(n_geom.outputs["Position"], n_m3.inputs["Vector"])

    n_mix1 = nodes.new("ShaderNodeMix")
    n_mix1.data_type = "FLOAT"
    n_mix1.inputs[0].default_value = 0.52
    links.new(n_m1.outputs["Fac"], n_mix1.inputs[2])
    links.new(n_m2.outputs["Fac"], n_mix1.inputs[3])

    n_mix2 = nodes.new("ShaderNodeMix")
    n_mix2.data_type = "FLOAT"
    n_mix2.inputs[0].default_value = 0.42
    links.new(n_mix1.outputs[0], n_mix2.inputs[2])
    links.new(n_m3.outputs["Fac"], n_mix2.inputs[3])

    n_ramp = nodes.new("ShaderNodeMapRange")
    n_ramp.clamp = True
    n_ramp.inputs["From Min"].default_value = 0.415
    n_ramp.inputs["From Max"].default_value = 0.585
    links.new(n_mix2.outputs[0], n_ramp.inputs["Value"])

    n_center = nodes.new("ShaderNodeMix")
    n_center.data_type = "FLOAT"
    n_center.inputs[2].default_value = 0.45
    links.new(n_grain_val.outputs[0], n_center.inputs[0])
    links.new(n_ramp.outputs["Result"], n_center.inputs[3])

    n_col_mix = nodes.new("ShaderNodeMix")
    n_col_mix.name = "Paper_Color_Mix"
    n_col_mix.data_type = "RGBA"
    n_col_mix.inputs[6].default_value = night_ui.hex_to_linear_rgba(base_hex)
    n_col_mix.inputs[7].default_value = night_ui.hex_to_linear_rgba(mottle_hex)
    links.new(n_center.outputs[0], n_col_mix.inputs[0])
    links.new(n_col_mix.outputs[2], n_bsdf.inputs["Base Color"])

    n_bmix = nodes.new("ShaderNodeMix")
    n_bmix.data_type = "FLOAT"
    n_bmix.inputs[0].default_value = 0.48
    links.new(n_m2.outputs["Fac"], n_bmix.inputs[2])
    links.new(n_m3.outputs["Fac"], n_bmix.inputs[3])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.name = "Paper_Fiber_Bump"
    n_bump.inputs["Strength"].default_value = 0.34
    n_bump.inputs["Distance"].default_value = 0.00032
    links.new(n_bmix.outputs[0], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _build_ink_material(name: str, ink_hex="#f2cf78", metallic=0.90, roughness=0.29, opacity=1.0):
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Ink_BSDF"
    n_bsdf.inputs["Metallic"].default_value = float(metallic)
    n_bsdf.inputs["Roughness"].default_value = float(roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.40
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")

    n_base = nodes.new("ShaderNodeRGB")
    n_base.name = "Ink_Base_Color"
    n_base.outputs[0].default_value = night_ui.hex_to_linear_rgba(ink_hex)

    n_alpha = nodes.new("ShaderNodeValue")
    n_alpha.name = "Ink_Alpha_Value"
    n_alpha.outputs[0].default_value = float(opacity)
    links.new(n_alpha.outputs[0], n_bsdf.inputs["Alpha"])

    n_noise = nodes.new("ShaderNodeTexNoise")
    n_noise.inputs["Scale"].default_value = 280.0
    n_noise.inputs["Detail"].default_value = 6.0
    n_noise.inputs["Roughness"].default_value = 0.65
    links.new(n_geom.outputs["Position"], n_noise.inputs["Vector"])

    n_var = nodes.new("ShaderNodeMapRange")
    n_var.inputs["From Min"].default_value = 0.25
    n_var.inputs["From Max"].default_value = 0.75
    n_var.inputs["To Min"].default_value = 0.92
    n_var.inputs["To Max"].default_value = 1.07
    links.new(n_noise.outputs["Fac"], n_var.inputs["Value"])

    n_hsv = nodes.new("ShaderNodeHueSaturation")
    links.new(n_base.outputs[0], n_hsv.inputs["Color"])
    links.new(n_var.outputs["Result"], n_hsv.inputs["Value"])
    links.new(n_hsv.outputs["Color"], n_bsdf.inputs["Base Color"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.name = "Ink_Micro_Bump"
    n_bump.inputs["Strength"].default_value = 0.06
    n_bump.inputs["Distance"].default_value = 0.00012
    links.new(n_noise.outputs["Fac"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def build_all_materials():
    return {
        "paper": _build_paper_material("Mat_Archival_Paper"),
        "knockout": _build_paper_material("Mat_Knockout_Paper"),
        "stars": _build_ink_material("Mat_Ink_Stars_Frame", "#f2cf78"),
        "typography": _build_ink_material("Mat_Ink_Typography", "#f2cf78"),
        "great_circles": _build_ink_material("Mat_Ink_GreatCircles", "#dfb962", opacity=0.92),
        "constellation": _build_ink_material("Mat_Ink_ConstellationArt", "#d4ae5a"),
        "milky_way": _build_ink_material("Mat_Ink_MilkyWay", "#dfba66"),
        "graticule": _build_ink_material("Mat_Ink_Graticule", "#8a7342", opacity=0.70),
        "boundaries": _build_ink_material("Mat_Ink_Boundaries", "#705d36", opacity=0.55),
        "asterism": _build_ink_material("Mat_Ink_Asterism", "#b8954c", opacity=0.0),
    }


# ==============================================================================
# 2. LIVE GEOMETRY NODES STEREOGRAPHIC PROJECTION ENGINE (ZERO POPPING!)
# ==============================================================================

def _gn_math(nodes, links, op, a, b=None):
    nd = nodes.new("ShaderNodeMath")
    nd.operation = op
    if isinstance(a, (int, float)):
        nd.inputs[0].default_value = float(a)
    else:
        links.new(a, nd.inputs[0])
    if b is not None:
        if isinstance(b, (int, float)):
            nd.inputs[1].default_value = float(b)
        else:
            links.new(b, nd.inputs[1])
    return nd.outputs["Value"]


def _build_stereographic_subnode(ctrl_ob, disc_cx: float, disc_cy: float, disc_r: float, lat_deg: float = LAT_DEG):
    """
    Shared reusable Geometry Nodes sub-group `GN_Stereo_Math`:
      Input: Position (ex, ey, ez)
      Outputs: Projected Pos `(x_m, y_m, 0)`, `Uz (sin alt)`, `R_disc (hypot(u,v))`
    Driven by ONE single zero-Python `AVERAGE` driver on `LST_Deg_Val` reading `DRIP_CONTROLS["lst_deg"]`!
    """
    ng = bpy.data.node_groups.new("GN_Stereo_Math", "GeometryNodeTree")
    ng.interface.new_socket(name="Projected", in_out="OUTPUT", socket_type="NodeSocketVector")
    ng.interface.new_socket(name="Uz", in_out="OUTPUT", socket_type="NodeSocketFloat")
    ng.interface.new_socket(name="R_Norm", in_out="OUTPUT", socket_type="NodeSocketFloat")

    nodes, links = ng.nodes, ng.links
    n_out = nodes.new("NodeGroupOutput")

    # Shared live LST driver value (single driver controls ALL 80+ celestial objects!)
    n_lst = nodes.new("ShaderNodeValue")
    n_lst.name = "LST_Deg_Val"
    n_lst.outputs[0].default_value = 343.07
    _add_safe_driver(n_lst.outputs[0], "default_value", ctrl_ob, "lst_deg")

    n_pos = nodes.new("GeometryNodeInputPosition")
    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_pos.outputs["Position"], n_sep.inputs["Vector"])

    lst_rad = _gn_math(nodes, links, "RADIANS", n_lst.outputs[0])
    c_lst = _gn_math(nodes, links, "COSINE", lst_rad)
    s_lst = _gn_math(nodes, links, "SINE", lst_rad)
    lat_r = math.radians(lat_deg)
    c_lat, s_lat = math.cos(lat_r), math.sin(lat_r)

    ex, ey, ez = n_sep.outputs["X"], n_sep.outputs["Y"], n_sep.outputs["Z"]
    xH = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", ex, c_lst), _gn_math(nodes, links, "MULTIPLY", ey, s_lst))
    yH = _gn_math(nodes, links, "SUBTRACT", _gn_math(nodes, links, "MULTIPLY", ex, s_lst), _gn_math(nodes, links, "MULTIPLY", ey, c_lst))
    Uz = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", xH, c_lat), _gn_math(nodes, links, "MULTIPLY", ez, s_lat))
    UN = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", xH, -s_lat), _gn_math(nodes, links, "MULTIPLY", ez, c_lat))

    denom = _gn_math(nodes, links, "MAXIMUM", _gn_math(nodes, links, "ADD", Uz, 1.0), 0.08)
    u = _gn_math(nodes, links, "DIVIDE", yH, denom)
    v = _gn_math(nodes, links, "DIVIDE", UN, denom)
    r_norm = _gn_math(nodes, links, "SQRT", _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", u, u), _gn_math(nodes, links, "MULTIPLY", v, v)))

    xm = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", u, disc_r), disc_cx)
    ym = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", v, disc_r), disc_cy)

    n_comb = nodes.new("ShaderNodeCombineXYZ")
    links.new(xm, n_comb.inputs["X"])
    links.new(ym, n_comb.inputs["Y"])

    links.new(n_comb.outputs["Vector"], n_out.inputs["Projected"])
    links.new(Uz, n_out.inputs["Uz"])
    links.new(r_norm, n_out.inputs["R_Norm"])
    return ng


def _build_profile_2d(name: str, proto_col, half_w: float = 1.0, height: float = 0.44, flat_top_frac: float = 0.72):
    """2D profile oriented with negative Y & CW order so CurveToMesh ('Z Up') puts top face at +Z with normal +1.0!"""
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "2D"
    sp = cd.splines.new("POLY")
    hw_t = half_w * flat_top_frac
    pts = [
        (-half_w, 0.0, 0.0, 1.0),
        (-hw_t, -height, 0.0, 1.0),
        ( hw_t, -height, 0.0, 1.0),
        ( half_w, 0.0, 0.0, 1.0),
    ]
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = p
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cd)
    _link_only_to(ob, proto_col)
    return ob


def _build_curve_project_gn(
    name: str,
    ng_stereo,
    profile_ob,
    mat,
    uz_clip: float = -0.14,
    use_shared_stroke_weight: bool = False,
    fixed_scale: float = 1.0,
    fixed_z_scale: float = 1.0,
):
    """
    Projects 3D equatorial unit-sphere POLY curve -> stereographic XY -> deletes points below `uz_clip`
    -> sets curve normal `Z Up` -> sweeps crisp beveled 3D profile at exact physical millimeter width!
    """
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # First delete far-below-horizon points BEFORE projection (zero nadir wrap chords!)
    n_st1 = nodes.new("GeometryNodeGroup")
    n_st1.node_tree = ng_stereo
    n_del = nodes.new("GeometryNodeDeleteGeometry")
    n_del.domain = "POINT"
    links.new(n_in.outputs["Geometry"], n_del.inputs["Geometry"])
    links.new(_gn_math(nodes, links, "LESS_THAN", n_st1.outputs["Uz"], uz_clip), n_del.inputs["Selection"])

    # Now project surviving equatorial vertices to stereographic XY!
    n_st2 = nodes.new("GeometryNodeGroup")
    n_st2.node_tree = ng_stereo
    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_del.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_st2.outputs["Projected"], n_setp.inputs["Position"])

    # Force Z Up normal so beveled profile top ALWAYS faces strictly +Z!
    n_norm = nodes.new("GeometryNodeSetCurveNormal")
    n_norm.inputs["Mode"].default_value = "Z Up"
    links.new(n_setp.outputs["Geometry"], n_norm.inputs["Curve"])

    # Transform 2D profile X (stroke width) and Y (vertical relief height) independently!
    n_pinfo = nodes.new("GeometryNodeObjectInfo")
    n_pinfo.inputs["Object"].default_value = profile_ob

    n_tx = nodes.new("GeometryNodeTransform")
    links.new(n_pinfo.outputs["Geometry"], n_tx.inputs["Geometry"])
    n_sc = nodes.new("ShaderNodeCombineXYZ")
    n_sc.inputs["Z"].default_value = 1.0

    if use_shared_stroke_weight:
        nw = nodes.new("ShaderNodeValue")
        nw.name = "GN_Stroke_Weight_Val"
        nw.outputs[0].default_value = 0.90
        nz = nodes.new("ShaderNodeValue")
        nz.name = "GN_Emboss_Z_Val"
        nz.outputs[0].default_value = 0.76
        links.new(nw.outputs[0], n_sc.inputs["X"])
        links.new(nz.outputs[0], n_sc.inputs["Y"])
    else:
        n_sc.inputs["X"].default_value = float(fixed_scale)
        n_sc.inputs["Y"].default_value = float(fixed_z_scale)
    links.new(n_sc.outputs["Vector"], n_tx.inputs["Scale"])

    n_rad = nodes.new("GeometryNodeInputRadius")
    n_c2m = nodes.new("GeometryNodeCurveToMesh")
    n_c2m.inputs["Fill Caps"].default_value = True
    links.new(n_norm.outputs["Curve"], n_c2m.inputs["Curve"])
    links.new(n_tx.outputs["Geometry"], n_c2m.inputs["Profile Curve"])
    links.new(n_rad.outputs["Radius"], n_c2m.inputs["Scale"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat
    links.new(n_c2m.outputs["Mesh"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


def _build_twin_rails_profile(name: str, proto_col, inner_x: float = 0.80, outer_x: float = 1.08, height: float = 0.14):
    """Paired continuous double side-rail 2D profile (2 splines: left rail + right rail, CW for +Z normal!)."""
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "2D"
    for x_lo, x_hi in ((-outer_x, -inner_x), (inner_x, outer_x)):
        xm = 0.5 * (x_lo + x_hi)
        xhw = 0.5 * (x_hi - x_lo) * 0.78
        sp = cd.splines.new("POLY")
        pts = [
            (x_lo, 0.0, 0.0, 1.0),
            (xm - xhw, -height, 0.0, 1.0),
            (xm + xhw, -height, 0.0, 1.0),
            (x_hi, 0.0, 0.0, 1.0),
        ]
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = p
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cd)
    _link_only_to(ob, proto_col)
    return ob


def _build_point_project_gn(
    name: str,
    ng_stereo,
    proto_ob,
    mat,
    radius_attr: str = "point_radius",
    use_density: bool = False,
    r_max_clip: float = 0.996,
):
    """
    [ANIM-B1 FIX]: Evaluates `GN_Stereo_Math` on RAW 3D equatorial unit vectors `(ex, ey, ez)`
    and deletes below-horizon / out-of-disc points STRICTLY BEFORE `Set Position`!
    Guarantees exact 1:1 star count parity with HUD `STARS VISIBLE` and ZERO escaped stars!
    """
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_scale = ng.interface.new_socket(name="Point Scale", in_out="INPUT", socket_type="NodeSocketFloat")
    s_scale.default_value = 1.0
    s_scale.min_value = 0.0
    s_scale.max_value = 3.0

    s_dens = ng.interface.new_socket(name="Density", in_out="INPUT", socket_type="NodeSocketFloat")
    s_dens.default_value = 1.0
    s_dens.min_value = 0.0
    s_dens.max_value = 1.0

    s_z = ng.interface.new_socket(name="Emboss Z Scale", in_out="INPUT", socket_type="NodeSocketFloat")
    s_z.default_value = 1.0
    s_z.min_value = 0.05
    s_z.max_value = 8.0

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # STEP 1: Delete points outside visible hemisphere (Uz <= 0 or R_Norm > r_max_clip) BEFORE SetPosition!
    n_st1 = nodes.new("GeometryNodeGroup")
    n_st1.node_tree = ng_stereo
    keep_uz = _gn_math(nodes, links, "GREATER_THAN", n_st1.outputs["Uz"], 0.0)
    keep_r = _gn_math(nodes, links, "LESS_THAN", n_st1.outputs["R_Norm"], float(r_max_clip))
    keep_vis = _gn_math(nodes, links, "MULTIPLY", keep_uz, keep_r)
    del_sel = _gn_math(nodes, links, "LESS_THAN", keep_vis, 0.5)

    n_del = nodes.new("GeometryNodeDeleteGeometry")
    n_del.domain = "POINT"
    links.new(n_in.outputs["Geometry"], n_del.inputs["Geometry"])
    links.new(del_sel, n_del.inputs["Selection"])

    # STEP 2: Project ONLY surviving 3D equatorial points to stereographic XY meters!
    n_st2 = nodes.new("GeometryNodeGroup")
    n_st2.node_tree = ng_stereo
    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_del.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_st2.outputs["Projected"], n_setp.inputs["Position"])

    # STEP 3: Instance crisp 3D faceted stars / stipples (optional density uses point_rand, independent of Position!)
    n_rad = nodes.new("GeometryNodeInputNamedAttribute")
    n_rad.data_type = "FLOAT"
    n_rad.inputs["Name"].default_value = radius_attr
    xy_sc = _gn_math(nodes, links, "MULTIPLY", n_rad.outputs["Attribute"], n_in.outputs["Point Scale"])

    n_vec = nodes.new("ShaderNodeCombineXYZ")
    links.new(xy_sc, n_vec.inputs["X"])
    links.new(xy_sc, n_vec.inputs["Y"])
    links.new(n_in.outputs["Emboss Z Scale"], n_vec.inputs["Z"])

    n_obj = nodes.new("GeometryNodeObjectInfo")
    n_obj.inputs["Object"].default_value = proto_ob

    n_inst = nodes.new("GeometryNodeInstanceOnPoints")
    links.new(n_setp.outputs["Geometry"], n_inst.inputs["Points"])
    if use_density:
        n_rnd = nodes.new("GeometryNodeInputNamedAttribute")
        n_rnd.data_type = "FLOAT"
        n_rnd.inputs["Name"].default_value = "point_rand"
        sel_d = _gn_math(nodes, links, "LESS_THAN", n_rnd.outputs["Attribute"], n_in.outputs["Density"])
        links.new(sel_d, n_inst.inputs["Selection"])
    links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    links.new(n_vec.outputs["Vector"], n_inst.inputs["Scale"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat
    links.new(n_inst.outputs["Instances"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


# ==============================================================================
# 3. COLLECTION 01: RECESSED PLANISPHERE SUBSTRATE + OPAQUE APERTURE BEZEL
# ==============================================================================

def _build_plate_deboss_gn():
    ng = bpy.data.node_groups.new("GN_Plate_Deboss", "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    s_d = ng.interface.new_socket(name="Deboss Depth", in_out="INPUT", socket_type="NodeSocketFloat")
    s_d.default_value = 0.00024
    nodes, links = ng.nodes, ng.links
    n_in, n_out = nodes.new("NodeGroupInput"), nodes.new("NodeGroupOutput")
    n_attr = nodes.new("GeometryNodeInputNamedAttribute")
    n_attr.data_type = "FLOAT"
    n_attr.inputs["Name"].default_value = "plate_deboss_mask"
    z_off = _gn_math(nodes, links, "MULTIPLY", _gn_math(nodes, links, "MULTIPLY", n_attr.outputs["Attribute"], n_in.outputs["Deboss Depth"]), -1.0)
    n_xyz = nodes.new("ShaderNodeCombineXYZ")
    links.new(z_off, n_xyz.inputs["Z"])
    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_in.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_xyz.outputs["Vector"], n_setp.inputs["Offset"])
    links.new(n_setp.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


def build_planisphere_substrate(col, mat_paper, sheet_w: float, sheet_h: float, disc: dict, neatline_outer: dict, z_bezel: float):
    """
    Build the two-piece physical obsidian cotton-rag planisphere substrate:
      1. `Paper_Sky_Floor`: Solid circular cotton-rag paper plate at Z = 0.0 beneath the moving sky.
      2. `Paper_Aperture_Bezel`: Solid rectangular 16x20" sheet at Z = z_bezel with a razor-crisp
         360-segment circular window at exact r = R_disc (0.1705 m) and a physical vertical inner
         wall skirt dropping cleanly to Z = 0.0! Every rising/setting constellation, star, stipple,
         and Ecliptic bar passes physically UNDERNEATH this bezel — ZERO popping!
    """
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    n_seg = 360

    # 1. Sky Floor Disc (Z = 0.0, extends cleanly 14 mm under the aperture bezel!)
    bm_fl = bmesh.new()
    r_fl = r_disc + 0.014
    v_c = bm_fl.verts.new((cx, cy, 0.0))
    ring_fl = [bm_fl.verts.new((cx + r_fl * math.cos(2 * math.pi * i / n_seg),
                                cy + r_fl * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    for i in range(n_seg):
        bm_fl.faces.new((v_c, ring_fl[i], ring_fl[(i + 1) % n_seg]))
    bmesh.ops.recalc_face_normals(bm_fl, faces=bm_fl.faces)
    m_fl = bpy.data.meshes.new("Paper_Sky_Floor_Mesh")
    bm_fl.to_mesh(m_fl)
    bm_fl.free()
    m_fl.update()
    ob_fl = bpy.data.objects.new("Paper_Sky_Floor", m_fl)
    ob_fl.data.materials.append(mat_paper)
    _link_only_to(ob_fl, col)

    # 2. Outer Aperture Bezel with exact 360-segment circular window at r = r_disc!
    # Build as radial annulus from r_disc out to the rectangular sheet boundary (`0.4064 x 0.5080 m`)!
    bm_bz = bmesh.new()
    hw, hh = sheet_w * 0.5, sheet_h * 0.5

    def _ray_to_sheet_edge(ang):
        dx, dy = math.cos(ang), math.sin(ang)
        ts = []
        if abs(dx) > 1e-8:
            t1 = ( hw - cx) / dx
            t2 = (-hw - cx) / dx
            if t1 > 0: ts.append(t1)
            if t2 > 0: ts.append(t2)
        if abs(dy) > 1e-8:
            t3 = ( hh - cy) / dy
            t4 = (-hh - cy) / dy
            if t3 > 0: ts.append(t3)
            if t4 > 0: ts.append(t4)
        t_min = min(ts)
        return (cx + t_min * dx, cy + t_min * dy)

    # 18 radial rings from r_disc -> sheet edge so plate-mark deboss groove is silky smooth!
    n_rad = 18
    rings = []
    for k in range(n_rad + 1):
        frac = k / n_rad
        ring_k = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ex, ey = _ray_to_sheet_edge(ang)
            ix = cx + r_disc * math.cos(ang)
            iy = cy + r_disc * math.sin(ang)
            px = ix + frac * (ex - ix)
            py = iy + frac * (ey - iy)
            ring_k.append(bm_bz.verts.new((px, py, 0.0)))
        rings.append(ring_k)

    for k in range(n_rad):
        for i in range(n_seg):
            j = (i + 1) % n_seg
            f = bm_bz.faces.new((rings[k][i], rings[k + 1][i], rings[k + 1][j], rings[k][j]))
            f.smooth = True

    # Vertical inner aperture wall dropping down from bezel top (`0.0` local -> `z_bezel` world) to sky floor (`-z_bezel`)
    wall_drop = -max(0.0020, z_bezel + 0.0005)
    inner_bot = [bm_bz.verts.new((v.co.x, v.co.y, wall_drop)) for v in rings[0]]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm_bz.faces.new((rings[0][i], rings[0][j], inner_bot[j], inner_bot[i]))

    # Outer paper slab thickness edge (`-0.0035 m` below bezel)
    outer_bot = [bm_bz.verts.new((v.co.x, v.co.y, -0.0035)) for v in rings[-1]]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm_bz.faces.new((rings[-1][j], rings[-1][i], outer_bot[i], outer_bot[j]))

    bmesh.ops.recalc_face_normals(bm_bz, faces=bm_bz.faces)
    m_bz = bpy.data.meshes.new("Paper_Aperture_Bezel_Mesh")
    bm_bz.to_mesh(m_bz)
    bm_bz.free()

    # Plate-mark deboss attribute on bezel top vertices
    pm_xmin = float(neatline_outer["xmin"]) - 0.0045
    pm_xmax = float(neatline_outer["xmax"]) + 0.0045
    pm_ymin = float(neatline_outer["ymin"]) - 0.0045
    pm_ymax = float(neatline_outer["ymax"]) + 0.0045
    groove_w = 0.0018

    n_verts = len(m_bz.vertices)
    co = np.empty(n_verts * 3, dtype=np.float32)
    m_bz.vertices.foreach_get("co", co)
    vx, vy, vz = co[0::3], co[1::3], co[2::3]
    vdx = np.maximum(pm_xmin - vx, vx - pm_xmax)
    vdy = np.maximum(pm_ymin - vy, vy - pm_ymax)
    vsdf = np.hypot(np.maximum(vdx, 0.0), np.maximum(vdy, 0.0)) + np.minimum(np.maximum(vdx, vdy), 0.0)
    attr_vals = np.where(vz > -0.0002, np.exp(-0.5 * (vsdf / groove_w) ** 2), 0.0).astype(np.float32)
    attr = m_bz.attributes.new(name="plate_deboss_mask", type="FLOAT", domain="POINT")
    attr.data.foreach_set("value", attr_vals)
    m_bz.update()

    ob_bz = bpy.data.objects.new("Paper_Aperture_Bezel", m_bz)
    ob_bz.data.materials.append(mat_paper)
    ob_bz.visible_shadow = False  # [T2-ANIM-M1 FIX]: Zero inner-rim cliff shadow under 24° raking light!
    _link_only_to(ob_bz, col)
    _tag_layer(ob_bz, "aperture_bezel", "aperture_bezel")

    ng_deb = _build_plate_deboss_gn()
    mod = ob_bz.modifiers.new("GN_Plate_Deboss", "NODES")
    mod.node_group = ng_deb
    return ob_fl, ob_bz


# ==============================================================================
# 4. REUSABLE BMESH GEOMETRY BUILDERS (STAR JEWELS, PLANETS, BEVELED RIBS)
# ==============================================================================

def _add_beveled_quad_strip(bm, p0, p1, half_w: float, height: float, bevel_frac: float = 0.22):
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    seg_len = math.hypot(dx, dy)
    if seg_len < 1e-7:
        return
    nx, ny = -dy / seg_len, dx / seg_len
    hw_t = half_w * (1.0 - bevel_frac)
    b0l, b0r = bm.verts.new((p0[0] + nx * half_w, p0[1] + ny * half_w, 0.0)), bm.verts.new((p0[0] - nx * half_w, p0[1] - ny * half_w, 0.0))
    b1r, b1l = bm.verts.new((p1[0] - nx * half_w, p1[1] - ny * half_w, 0.0)), bm.verts.new((p1[0] + nx * half_w, p1[1] + ny * half_w, 0.0))
    t0l, t0r = bm.verts.new((p0[0] + nx * hw_t, p0[1] + ny * hw_t, height)), bm.verts.new((p0[0] - nx * hw_t, p0[1] - ny * hw_t, height))
    t1r, t1l = bm.verts.new((p1[0] - nx * hw_t, p1[1] - ny * hw_t, height)), bm.verts.new((p1[0] + nx * hw_t, p1[1] + ny * hw_t, height))
    bm.faces.new((t0l, t0r, t1r, t1l))
    bm.faces.new((b0l, t0l, t1l, b1l))
    bm.faces.new((b0r, b1r, t1r, t0r))
    bm.faces.new((b0r, t0r, t0l, b0l))
    bm.faces.new((b1l, t1l, t1r, b1r))


def _add_beveled_polyline(bm, pts, half_w: float, height: float, closed: bool = False):
    clean = [pts[0]]
    for p in pts[1:]:
        if math.hypot(p[0] - clean[-1][0], p[1] - clean[-1][1]) > 1e-6:
            clean.append(p)
    if closed and len(clean) > 2 and math.hypot(clean[0][0] - clean[-1][0], clean[0][1] - clean[-1][1]) < 1e-6:
        clean.pop()
    n = len(clean)
    if n < 2:
        return
    hw_t = half_w * 0.78
    bl, br, tl, tr = [], [], [], []
    for i in range(n):
        p = clean[i]
        prev_p = clean[-1] if (i == 0 and closed) else (None if i == 0 else clean[i - 1])
        next_p = clean[0] if (i == n - 1 and closed) else (None if i == n - 1 else clean[i + 1])
        if prev_p is None:
            tx, ty = next_p[0] - p[0], next_p[1] - p[1]
            l = math.hypot(tx, ty) or 1.0
            nx, ny, miter = -ty / l, tx / l, 1.0
        elif next_p is None:
            tx, ty = p[0] - prev_p[0], p[1] - prev_p[1]
            l = math.hypot(tx, ty) or 1.0
            nx, ny, miter = -ty / l, tx / l, 1.0
        else:
            t1x, t1y = p[0] - prev_p[0], p[1] - prev_p[1]; l1 = math.hypot(t1x, t1y) or 1.0
            t2x, t2y = next_p[0] - p[0], next_p[1] - p[1]; l2 = math.hypot(t2x, t2y) or 1.0
            n1x, n1y, n2x, n2y = -t1y / l1, t1x / l1, -t2y / l2, t2x / l2
            mx, my = n1x + n2x, n1y + n2y; ml = math.hypot(mx, my)
            if ml < 1e-5:
                nx, ny, miter = n1x, n1y, 1.0
            else:
                nx, ny = mx / ml, my / ml
                miter = min(2.2, 1.0 / max(0.35, nx * n1x + ny * n1y))
        bl.append(bm.verts.new((p[0] + nx * half_w * miter, p[1] + ny * half_w * miter, 0.0)))
        br.append(bm.verts.new((p[0] - nx * half_w * miter, p[1] - ny * half_w * miter, 0.0)))
        tl.append(bm.verts.new((p[0] + nx * hw_t * miter, p[1] + ny * hw_t * miter, height)))
        tr.append(bm.verts.new((p[0] - nx * hw_t * miter, p[1] - ny * hw_t * miter, height)))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        bm.faces.new((tl[i], tr[i], tr[j], tl[j]))
        bm.faces.new((bl[i], tl[i], tl[j], bl[j]))
        bm.faces.new((br[i], br[j], tr[j], tr[i]))
    if not closed:
        bm.faces.new((br[0], tr[0], tl[0], bl[0]))
        bm.faces.new((bl[-1], tl[-1], tr[-1], br[-1]))


def _add_quad_beveled(bm, quad_pts, height: float):
    if len(quad_pts) != 4:
        return
    cx = sum(p[0] for p in quad_pts) * 0.25
    cy = sum(p[1] for p in quad_pts) * 0.25
    area = sum(quad_pts[i][0] * quad_pts[(i + 1) % 4][1] - quad_pts[(i + 1) % 4][0] * quad_pts[i][1] for i in range(4))
    pts = list(quad_pts) if area >= 0 else list(reversed(quad_pts))
    bv = [bm.verts.new((p[0], p[1], 0.0)) for p in pts]
    tv = [bm.verts.new((cx + (p[0] - cx) * 0.88, cy + (p[1] - cy) * 0.88, height)) for p in pts]
    bm.faces.new(tv)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((bv[i], bv[j], tv[j], tv[i]))


def _add_faceted_star_to_bm(bm, cx: float, cy: float, r_outer: float, tier: int, crown_h: float):
    ring_pts = []
    if tier == 1:
        for i in range(16):
            ang = math.pi * 0.5 + i * math.pi / 8.0
            r = (r_outer if ((i // 2) % 2 == 0) else r_outer * 0.73) if (i % 2 == 0) else r_outer * 0.31
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    elif tier == 2:
        for i in range(12):
            ang = math.pi * 0.5 + i * math.pi / 6.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.29
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    elif tier == 3:
        for ray in range(4):
            a0 = math.pi * 0.5 + ray * (math.pi / 2.0)
            a_next = a0 + math.pi / 2.0
            ring_pts.append((cx + r_outer * math.cos(a0), cy + r_outer * math.sin(a0)))
            ring_pts.append((cx + r_outer * 0.38 * math.cos(a0 + 0.18 * math.pi / 2.0), cy + r_outer * 0.38 * math.sin(a0 + 0.18 * math.pi / 2.0)))
            ring_pts.append((cx + r_outer * 0.26 * math.cos(0.5 * (a0 + a_next)), cy + r_outer * 0.26 * math.sin(0.5 * (a0 + a_next))))
            ring_pts.append((cx + r_outer * 0.38 * math.cos(a_next - 0.18 * math.pi / 2.0), cy + r_outer * 0.38 * math.sin(a_next - 0.18 * math.pi / 2.0)))
    elif tier == 4:
        for i in range(8):
            ang = math.pi * 0.5 + i * math.pi / 4.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.34
            ring_pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    else:
        n_seg = 8
        br = [bm.verts.new((cx + r_outer * math.cos(2 * math.pi * i / n_seg), cy + r_outer * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
        tr = [bm.verts.new((cx + r_outer * 0.72 * math.cos(2 * math.pi * i / n_seg), cy + r_outer * 0.72 * math.sin(2 * math.pi * i / n_seg), crown_h)) for i in range(n_seg)]
        bm.faces.new(tr)
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new((br[i], br[j], tr[j], tr[i]))
        return

    m = len(ring_pts)
    bv = [bm.verts.new((px, py, 0.0)) for px, py in ring_pts]
    sv = [bm.verts.new((cx + (px - cx) * 0.88, cy + (py - cy) * 0.88, crown_h * 0.42)) for px, py in ring_pts]
    apex = bm.verts.new((cx, cy, crown_h))
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((bv[i], bv[j], sv[j], sv[i]))
        bm.faces.new((sv[i], sv[j], apex))


def _build_star_prototype(name: str, tier: int, crown_h: float, proto_col, mat):
    bm = bmesh.new()
    _add_faceted_star_to_bm(bm, 0.0, 0.0, 1.0, tier, crown_h)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    _link_only_to(ob, proto_col)
    return ob


def _build_flat_disc_prototype(name: str, proto_col, mat, n_seg: int = 20):
    bm = bmesh.new()
    ring = [bm.verts.new((math.cos(2 * math.pi * i / n_seg), math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    bm.faces.new(ring)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0.0:
            f.normal_flip()
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    _link_only_to(ob, proto_col)
    return ob


def _finalize_bmesh_object(name, bm, mat, col, role, z_key, force_up_normals=False, cast_shadow=True):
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
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    if not cast_shadow:
        ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key)
    return ob


# ==============================================================================
# 5. TYPOGRAPHY & STATIC FRAME FURNITURE (COLLECTION 02)
# ==============================================================================

def _load_fonts(layout: dict):
    fp = layout.get("font_paths", {})
    reg_p = Path(fp.get("regular", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond.ttf"))
    ita_p = Path(fp.get("italic", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond-Italic.ttf"))
    fonts = {}
    fonts["regular"] = bpy.data.fonts.load(str(reg_p), check_existing=True) if reg_p.is_file() else bpy.data.fonts.get("Bfont")
    fonts["italic"] = bpy.data.fonts.load(str(ita_p), check_existing=True) if ita_p.is_file() else fonts["regular"]
    return fonts


def _create_font_ob(name, text, x_m, y_m, size_mm, angle_deg, font, mat, col, align_x="CENTER", align_y="CENTER", tracking=1.0, z_key="frame_typography", parent=None):
    fc = bpy.data.curves.new(name + "_Font", type="FONT")
    fc.body = str(text)
    if font is not None:
        fc.font = font
    fc.size = max(0.0010, float(size_mm) * 0.001)
    tr = float(tracking)
    fc.space_character = (1.0 + tr) if tr < 0.70 else tr
    fc.align_x = align_x
    fc.align_y = align_y
    fc.fill_mode = "BOTH"
    fc.extrude = 0.000028
    fc.bevel_depth = 0.000008
    fc.bevel_resolution = 1
    fc.resolution_u = 8

    ob = bpy.data.objects.new(name, fc)
    ob.data.materials.append(mat)
    ob.location = (float(x_m), float(y_m), 0.0)
    ob.rotation_euler = (0.0, 0.0, math.radians(float(angle_deg)))
    _link_only_to(ob, col)
    _tag_layer(ob, "typography", z_key)
    if parent is not None:
        ob.parent = parent
    return ob


def build_frame_furniture(col, layout: dict, mats: dict, fonts: dict):
    nl = layout["neatline"]
    disc = layout["disc"]
    cx, cy = float(disc["cx_m"]), float(disc["cy_m"])
    r_in = float(disc.get("inner_rim_r_m", disc["r_m"]))
    r_out = float(disc.get("outer_rim_r_m", r_in + 0.0028))

    # 1. Double mitered neatline
    for key, obj_name, h_val in (("outer", "Neatline_Outer", 0.000105), ("inner", "Neatline_Inner", 0.000075)):
        box = nl[key]
        x0, x1, y0, y1 = float(box["xmin"]), float(box["xmax"]), float(box["ymin"]), float(box["ymax"])
        hw = float(box.get("stroke_mm", 0.90 if key == "outer" else 0.35)) * 0.0005
        bm = bmesh.new()
        _add_beveled_polyline(bm, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], hw, h_val, closed=True)
        _finalize_bmesh_object(obj_name, bm, mats["stars"], col, "neatline", "neatline")

    # 2. Double gold horizon rim + 72 degree ticks (anchored right on top of the circular bezel edge!)
    bm_rim = bmesh.new()
    n_seg = 360
    pts_in = [(cx + r_in * math.cos(2 * math.pi * i / n_seg), cy + r_in * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    pts_out = [(cx + r_out * math.cos(2 * math.pi * i / n_seg), cy + r_out * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    _add_beveled_polyline(bm_rim, pts_out, float(disc.get("outer_rim_stroke_mm", 0.45)) * 0.0005, 0.000105, closed=True)
    _add_beveled_polyline(bm_rim, pts_in, float(disc.get("inner_rim_stroke_mm", 0.65)) * 0.0005, 0.000105, closed=True)

    for tk in layout.get("horizon_ticks", []):
        _add_beveled_quad_strip(
            bm_rim,
            (float(tk["x0_m"]), float(tk["y0_m"])),
            (float(tk["x1_m"]), float(tk["y1_m"])),
            float(tk.get("stroke_mm", 0.36 if tk.get("major") else 0.20)) * 0.0005,
            0.000090,
        )
    _finalize_bmesh_object("Horizon_Rim_and_Ticks", bm_rim, mats["stars"], col, "neatline", "neatline")

    # Delicate Zenith crosshair reticle inside the sky (at gc_meridian Z)
    zm = layout.get("zenith_marker")
    if zm:
        bm_z = bmesh.new()
        zx, zy = float(zm.get("x_m", cx)), float(zm.get("y_m", cy))
        zr = float(zm.get("radius_mm", 1.45)) * 0.001
        _add_beveled_quad_strip(bm_z, (zx - zr, zy), (zx + zr, zy), 0.00010, 0.000060)
        _add_beveled_quad_strip(bm_z, (zx, zy - zr), (zx, zy + zr), 0.00010, 0.000060)
        _finalize_bmesh_object("Zenith_Reticle", bm_z, mats["stars"], col, "gc_meridian", "gc_meridian")

    # 3. Left Static Arched Title ("VISIBLE HEAVENS OVER MAUI")
    title_arc = layout.get("arched_title_static")
    if isinstance(title_arc, dict) and title_arc.get("chars"):
        grp = bpy.data.objects.new("Arched_Title_Left", None)
        grp.empty_display_size = 0.004
        _link_only_to(grp, col)
        _tag_layer(grp, "typography_group", "frame_typography")
        sz = float(title_arc.get("size_mm", 6.35))
        for i, ch in enumerate(title_arc["chars"]):
            c = str(ch.get("char", ""))
            if not c.strip():
                continue
            _create_font_ob(
                f"Arched_Title_L_{i:02d}", c, ch["x_m"], ch["y_m"],
                float(ch.get("size_mm", sz)), ch["angle_deg"],
                fonts["regular"], mats["typography"], col, z_key="frame_typography", parent=grp,
            )

    # 4. Right Zero-Jitter 27-Slot Tabular Live Arched Clock!
    clock_spec = layout.get("arched_clock_spec") or {}
    slots = clock_spec.get("tabular_slots") or []
    init_str = str(clock_spec.get("template", "DEC 13, 2026 · 05:46 PM HST"))
    if slots:
        grp_c = bpy.data.objects.new("Arched_Clock_Right", None)
        grp_c.empty_display_size = 0.004
        _link_only_to(grp_c, col)
        _tag_layer(grp_c, "typography_group", "frame_typography")
        sz_c = float(clock_spec.get("size_mm", 6.35))
        padded = init_str.ljust(len(slots))[:len(slots)]
        for i, sl in enumerate(slots):
            _create_font_ob(
                f"Arched_Clock_Slot_{i:02d}", padded[i], sl["x_m"], sl["y_m"],
                sz_c, sl["angle_deg"],
                fonts["regular"], mats["typography"], col, z_key="frame_typography", parent=grp_c,
            )

    # 5. Horizon Cardinal Labels + Outer Azimuth Numerals
    for idx, hlbl in enumerate(layout.get("horizon_labels", [])):
        chars = hlbl.get("chars") or []
        sz_h = float(hlbl.get("size_mm", 3.2))
        if chars:
            grp_h = bpy.data.objects.new(f"Horizon_Label_{idx:02d}", None)
            grp_h.empty_display_size = 0.004
            _link_only_to(grp_h, col)
            _tag_layer(grp_h, "typography_group", "frame_typography")
            for ci, ch in enumerate(chars):
                if str(ch.get("char", "")).strip():
                    _create_font_ob(
                        f"Horizon_Label_{idx:02d}_{ci:02d}", ch["char"], ch["x_m"], ch["y_m"],
                        sz_h, ch["angle_deg"], fonts["regular"], mats["typography"], col,
                        z_key="frame_typography", parent=grp_h,
                    )
    for idx, num in enumerate(layout.get("horizon_numerals", [])):
        _create_font_ob(
            f"Horizon_Deg_{idx:02d}", num["text"], num["x_m"], num["y_m"],
            float(num.get("size_mm", 2.9)), float(num.get("angle_deg", 0.0)),
            fonts["regular"], mats["typography"], col, z_key="frame_typography",
        )

    # 6. Bottom-Left STARS VISIBLE Legend (live per-frame counts updated by HUD handler!)
    leg = layout.get("legend")
    if leg:
        _create_font_ob(
            "Legend_Title", leg.get("title", "STARS VISIBLE"),
            leg["title_x_m"], leg["title_y_m"], float(leg.get("title_size_mm", 5.6)), 0.0,
            fonts["regular"], mats["typography"], col, align_x="LEFT",
            tracking=float(leg.get("title_tracking", 0.14)), z_key="frame_typography",
        )
        if "header_y_m" in leg:
            hy = float(leg["header_y_m"])
            hsz = float(leg.get("header_size_mm", 3.5))
            _create_font_ob(
                "Legend_Col_No", leg.get("col_no_text", "No."),
                float(leg.get("col_no_x_m", leg["title_x_m"])), hy, hsz, 0.0,
                fonts["italic"], mats["typography"], col,
                align_x=str(leg.get("col_no_align", "RIGHT")).upper(), z_key="frame_typography",
            )
            _create_font_ob(
                "Legend_Col_Mag", leg.get("col_mag_text", "MAG."),
                float(leg.get("col_mag_x_m", leg["title_x_m"] + 0.062)), hy, hsz, 0.0,
                fonts["regular"], mats["typography"], col, align_x="CENTER", z_key="frame_typography",
            )
        bm_ls = bmesh.new()
        leg_r = {1: 0.0034, 2: 0.0025, 3: 0.00175, 4: 0.00110, 5: 0.00032}
        leg_h = {1: 0.000145, 2: 0.000125, 3: 0.00010, 4: 0.000085, 5: 0.000060}
        for ridx, row in enumerate(leg.get("rows", [])):
            tier = int(row.get("mag_tier", ridx + 1))
            ry = float(row["row_y_m"])
            _create_font_ob(
                f"Legend_Row_{tier}_Count", str(row.get("count_str", row.get("count", ""))),
                float(row["count_x_m"]), ry, float(leg.get("row_count_size_mm", 4.0)), 0.0,
                fonts["regular"], mats["typography"], col,
                align_x=str(row.get("count_align", "RIGHT")).upper(), z_key="frame_typography",
            )
            if row.get("connector"):
                _create_font_ob(
                    f"Legend_Row_{tier}_Conn", row["connector"],
                    float(row["connector_x_m"]), ry, float(leg.get("row_connector_size_mm", 3.5)), 0.0,
                    fonts["italic"], mats["typography"], col, align_x="LEFT", z_key="frame_typography",
                )
            if row.get("ordinal"):
                _create_font_ob(
                    f"Legend_Row_{tier}_Ord", row["ordinal"],
                    float(row["ordinal_x_m"]), ry, float(leg.get("row_ordinal_size_mm", 3.8)), 0.0,
                    fonts["regular"], mats["typography"], col,
                    align_x=str(row.get("ordinal_align", "RIGHT")).upper(), z_key="frame_typography",
                )
            gs = row.get("glyph_spec") or {}
            gr = float(gs.get("outer_radius_mm", leg_r[tier] * 1000.0)) * 0.001
            if tier == 5:
                gr = min(gr, 0.00036)
            _add_faceted_star_to_bm(bm_ls, float(row["glyph_x_m"]), ry, gr, tier, leg_h[tier])
        _finalize_bmesh_object("Legend_Star_Glyphs", bm_ls, mats["stars"], col, "legend_stars", "legend_stars")

    # 7. Bottom-Right Colophon (with live `Colophon_Live_LST` object!)
    for cidx, line in enumerate(layout.get("colophon", [])):
        is_live = bool(line.get("dynamic")) or bool(line.get("live_lst")) or ("LST" in str(line.get("text", "")))
        ob_name = "Colophon_Live_LST" if is_live else f"Colophon_Line_{cidx:02d}"
        font = fonts["italic"] if "italic" in str(line.get("font_style", "")).lower() else fonts["regular"]
        _create_font_ob(
            ob_name, line["text"], line["x_m"], line["y_m"],
            float(line.get("size_mm", 3.5)), float(line.get("angle_deg", 0.0)),
            font, mats["typography"], col,
            align_x=str(line.get("align", "RIGHT")).upper(),
            tracking=float(line.get("tracking", 0.06)),
            z_key="frame_typography",
        )


# ==============================================================================
# 6. COLLECTION 03: FIXED LOCAL MERIDIAN + LIVE ROTATING 360° ECLIPTIC/EQUATOR/GRATICULE
# ==============================================================================

def _build_sphere_curve_obj(name: str, splines_xyz: list, radii: list, col, ng_mod, z_key: str, role: str, cast_shadow: bool = True):
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "3D"
    for pts, rad in zip(splines_xyz, radii):
        if len(pts) < 2:
            continue
        sp = cd.splines.new("POLY")
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (float(p[0]), float(p[1]), float(p[2]), 1.0)
            sp.points[i].radius = float(rad)
    ob = bpy.data.objects.new(name, cd)
    if not cast_shadow:
        ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key)
    mod = ob.modifiers.new("GN_Stereo_Project", "NODES")
    mod.node_group = ng_mod
    return ob


def build_great_circles_and_graticule(col, proto_col, ephem: dict, layout: dict, mats: dict, ng_stereo):
    # 1. Fixed Local Meridian (from layout.local_meridian, stays anchored at u=0!)
    lm = layout.get("local_meridian")
    if lm:
        bm_l, bm_d = bmesh.new(), bmesh.new()
        rhw = float(lm.get("rail_stroke_mm", 0.15)) * 0.0005
        for rail in lm.get("rails", []):
            if len(rail) >= 2:
                _add_beveled_polyline(bm_l, rail, rhw, 0.000060, closed=False)
        for q in lm.get("light_segments", []):
            _add_quad_beveled(bm_l, q, 0.000060)
        for q in lm.get("dark_segments", []):
            if len(q) == 4:
                area = sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))
                qp = list(q) if area >= 0 else list(reversed(q))
                bm_d.faces.new([bm_d.verts.new((p[0], p[1], 0.0)) for p in qp])
        if len(bm_d.verts) > 0:
            _finalize_bmesh_object("GreatCircle_Meridian_Knockout", bm_d, mats["knockout"], col, "gc_meridian_ko", "gc_meridian_ko", force_up_normals=True, cast_shadow=False)
        else:
            bm_d.free()
        _finalize_bmesh_object("GreatCircle_Meridian", bm_l, mats["great_circles"], col, "gc_meridian", "gc_meridian")

    # 2. Live Rotating 360° Celestial Equator & Ecliptic Checkered Railroad Tracks (WITH Paired Continuous Double Rails — ANIM-M1 fix!)
    prof_bar = _build_profile_2d("Profile_Railroad_Bar", proto_col, half_w=0.82, height=0.14, flat_top_frac=0.86)
    prof_rails = _build_twin_rails_profile("Profile_Twin_Rails", proto_col, inner_x=0.80, outer_x=1.08, height=0.14)
    prof_ko = _build_profile_2d("Profile_Railroad_KO", proto_col, half_w=0.86, height=0.006, flat_top_frac=0.98)
    prof_line = _build_profile_2d("Profile_Hairline", proto_col, half_w=1.0, height=0.42, flat_top_frac=0.72)

    ng_gc_light = _build_curve_project_gn("GN_GC_Light_Project", ng_stereo, prof_bar, mats["great_circles"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=1.0)
    ng_gc_rails = _build_curve_project_gn("GN_GC_Rails_Project", ng_stereo, prof_rails, mats["great_circles"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=1.0)
    ng_gc_ko = _build_curve_project_gn("GN_GC_KO_Project", ng_stereo, prof_ko, mats["knockout"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=1.0)
    ng_grat = _build_curve_project_gn("GN_Graticule_Project", ng_stereo, prof_line, mats["graticule"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=1.0)
    ng_bnd = _build_curve_project_gn("GN_Boundaries_Project", ng_stereo, prof_line, mats["boundaries"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=1.0)

    for key, label, ko_z, trk_z in (
        ("equator_sphere", "GreatCircle_Equator", "gc_equator_ko", "gc_equator"),
        ("ecliptic_sphere", "GreatCircle_Ecliptic", "gc_ecliptic_ko", "gc_ecliptic"),
    ):
        gc_d = ephem.get(key) or {}
        bars = gc_d.get("bars") or []
        light_splines, dark_splines = [], []
        for b in bars:
            pts = b.get("pts") or []
            if len(pts) < 2:
                continue
            if int(b.get("parity", 0)) == 0:
                light_splines.append(pts)
            else:
                dark_splines.append(pts)
        # Slim refined 0.86 mm outer railroad width (`half_w = 0.00043 m`!) matching v2 Muir delicacy
        bar_hw = 0.00043
        _build_sphere_curve_obj(label + "_Knockout", dark_splines, [bar_hw] * len(dark_splines), col, ng_gc_ko, ko_z, "railroad_dark", cast_shadow=False)
        _build_sphere_curve_obj(label + "_Light", light_splines, [bar_hw] * len(light_splines), col, ng_gc_light, trk_z, "great_circles")

        # Paired continuous twin gold side rails flanking the checkered bars (ANIM-M1 fix!)
        poly = gc_d.get("polyline") or []
        if len(poly) >= 2:
            pts_rail = [[p[0], p[1], p[2]] for p in poly]
            _build_sphere_curve_obj(label + "_Rails", [pts_rail], [bar_hw], col, ng_gc_rails, trk_z, "great_circles")

    # 3. Live Rotating RA/Dec Hairline Graticule
    grat = ephem.get("ra_dec_graticule_sphere") or {}
    g_splines = []
    for item in grat.get("ra_lines", []):
        if len(item.get("pts", [])) >= 2:
            g_splines.append(item["pts"])
    for item in grat.get("dec_circles", []):
        if len(item.get("pts", [])) >= 2:
            g_splines.append(item["pts"])
    _build_sphere_curve_obj("Graticule_RA_Dec", g_splines, [0.000048] * len(g_splines), col, ng_grat, "graticule", "graticule")

    # 4. Live Rotating Dashed IAU Constellation Boundaries (pre-dashed cleanly in 3D spherical arc segments!)
    bnd_dashes = []
    for item in ephem.get("iau_bounds_sphere", []):
        pts = item.get("pts") or []
        # Emit alternating ~1.0° dashes (every other pair along 1°-sampled IAU boundary!)
        for i in range(0, len(pts) - 1, 2):
            bnd_dashes.append([pts[i], pts[i + 1]])
    _build_sphere_curve_obj("IAU_Constellation_Boundaries", bnd_dashes, [0.000050] * len(bnd_dashes), col, ng_bnd, "boundaries", "boundaries")


# ==============================================================================
# 7. COLLECTION 04: LIVE ROTATING MILKY WAY STIPPLES (GEONODES)
# ==============================================================================

def build_milky_way_sphere(col, proto_col, ephem: dict, mats: dict, ng_stereo):
    rng = random.Random(20261213)
    pts = ephem.get("milky_way_stipples_sphere") or []
    coords, radii, rands = [], [], []
    for p in pts:
        w = float(p[3]) if len(p) > 3 else 0.6
        coords.append((float(p[0]), float(p[1]), float(p[2])))
        radii.append(0.00012 + 0.00013 * max(0.0, min(1.0, w)))
        rands.append(rng.random())

    mesh = bpy.data.meshes.new("MilkyWay_Stipple_Cloud_Mesh")
    if coords:
        mesh.vertices.add(len(coords))
        mesh.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
        a_r = mesh.attributes.new("point_radius", "FLOAT", "POINT")
        a_r.data.foreach_set("value", np.array(radii, dtype=np.float32))
        a_d = mesh.attributes.new("point_rand", "FLOAT", "POINT")
        a_d.data.foreach_set("value", np.array(rands, dtype=np.float32))
    mesh.update()

    ob = bpy.data.objects.new("MilkyWay_Stipple_Cloud", mesh)
    ob.data.materials.append(mats["milky_way"])
    _link_only_to(ob, col)
    _tag_layer(ob, "milky_way", "milky_way")

    proto_dot = _build_star_prototype("Glyph_Stipple_Dot", 5, 0.000042, proto_col, mats["milky_way"])
    ng_mw = _build_point_project_gn("GN_MilkyWay_Project", ng_stereo, proto_dot, mats["milky_way"], use_density=True, r_max_clip=0.994)
    mod = ob.modifiers.new("GN_MilkyWay_Project", "NODES")
    mod.node_group = ng_mw
    return ob, len(coords)


# ==============================================================================
# 8. COLLECTION 05 & 06: LIVE ROTATING CONSTELLATION ART & ASTERISMS
# ==============================================================================

def build_constellations_sphere(col_art, col_ast, proto_col, const_data: dict, ephem: dict, mats: dict, ng_stereo):
    prof_burin = _build_profile_2d("Profile_Burin_Bevel", proto_col, half_w=1.0, height=0.44, flat_top_frac=0.72)
    ng_art = _build_curve_project_gn("GN_Celestial_Curve_Project", ng_stereo, prof_burin, mats["constellation"], uz_clip=-0.16, use_shared_stroke_weight=True)
    ng_ast = _build_curve_project_gn("GN_Asterism_Project", ng_stereo, prof_burin, mats["asterism"], uz_clip=-0.16, fixed_scale=1.0, fixed_z_scale=0.65)

    weight_hw = {"primary_contour": 0.000120, "primary": 0.000120, "secondary": 0.000088, "fine_detail": 0.000062, "detail": 0.000062}
    n_cons, n_strokes = 0, 0
    for con in const_data.get("constellations", []):
        cname = con.get("name") or con.get("iau_code") or f"Con_{n_cons}"
        strokes = con.get("strokes") or []
        if not strokes:
            continue
        cd = bpy.data.curves.new(f"ConstArt_{_sanitize(cname)}_Curve", "CURVE")
        cd.dimensions = "3D"
        added = 0
        for st in strokes:
            pts = st.get("points") or st.get("points_xyz") or []
            if len(pts) < 2:
                continue
            closed = bool(st.get("closed", False))
            w_key = str(st.get("weight", "primary_contour")).lower()
            base_rad = min(0.000125, float(st["width_mm"]) * 0.0005 if "width_mm" in st else weight_hw.get(w_key, 0.00010))

            sp = cd.splines.new("POLY")
            sp.points.add(len(pts) - 1)
            n_p = len(pts)
            for i, p in enumerate(pts):
                sp.points[i].co = (float(p[0]), float(p[1]), float(p[2]), 1.0)
                if closed or n_p < 5:
                    taper = 1.0
                else:
                    s_f = i / max(1, n_p - 1)
                    edge = min(s_f, 1.0 - s_f)
                    taper = (0.38 + 0.62 * (edge / 0.14)) if edge < 0.14 else (0.94 + 0.12 * math.sin(math.pi * s_f))
                sp.points[i].radius = base_rad * taper
            # Always keep spline open (`use_cyclic_u = False`; closed loops repeat start point!)
            # so GN horizon clipping NEVER draws a wrap-around chord!
            sp.use_cyclic_u = False
            added += 1
            n_strokes += 1

        if added == 0:
            bpy.data.curves.remove(cd)
            continue
        ob = bpy.data.objects.new(f"ConstArt_{_sanitize(cname)}", cd)
        ob.data.materials.append(mats["constellation"])
        _link_only_to(ob, col_art)
        _tag_layer(ob, "constellation_art", "constellation_art")
        mod = ob.modifiers.new("GN_Stereo_Project", "NODES")
        mod.node_group = ng_art
        n_cons += 1

    # Toggleable Asterism Traces (hidden by default!)
    n_ast = 0
    for item in ephem.get("asterism_lines_sphere", []):
        con = item.get("con") or item.get("key") or f"Ast_{n_ast}"
        segs = item.get("segments") or []
        if not segs:
            continue
        _build_sphere_curve_obj(f"Asterism_{_sanitize(con)}", segs, [0.000095] * len(segs), col_ast, ng_ast, "asterism", "asterism")
        n_ast += 1

    return n_cons, n_strokes, n_ast


# ==============================================================================
# 9. COLLECTION 07: LIVE ROTATING 5-TIER STARS + KEYFRAMED 6 NIGHT PLANETS & MOON
# ==============================================================================

def _star_radius_m(tier: int, mag: float) -> float:
    if tier == 1:
        t = max(0.0, min(1.0, (1.5 - mag) / 3.0))
        return 0.0038 + 0.0013 * t
    if tier == 2:
        t = max(0.0, min(1.0, (2.5 - mag) / 1.0))
        return 0.00255 + 0.00060 * t
    if tier == 3:
        t = max(0.0, min(1.0, (3.5 - mag) / 1.0))
        return 0.00168 + 0.00035 * t
    if tier == 4:
        t = max(0.0, min(1.0, (4.5 - mag) / 1.0))
        return 0.00105 + 0.00022 * t
    t = max(0.0, min(1.0, (5.5 - mag) / 1.0))
    return 0.00026 + 0.00008 * t


def _build_planet_mesh_obj(name: str, col, mat, crown_h: float = 0.000155):
    """Build classical 1850 3D faceted gold glyphs for Moon, Saturn, Jupiter, Mars, Venus, Mercury!"""
    bm = bmesh.new()
    if name == "Moon":
        r = 0.0040
        k = 1.0 - 2.0 * 0.228  # 22.8% waxing crescent
        n_seg = 40
        outer = [(r * math.cos(-math.pi * 0.5 + math.pi * i / n_seg), r * math.sin(-math.pi * 0.5 + math.pi * i / n_seg)) for i in range(n_seg + 1)]
        inner = [(r * k * math.cos(-math.pi * 0.5 + math.pi * i / n_seg), r * math.sin(-math.pi * 0.5 + math.pi * i / n_seg)) for i in range(n_seg + 1)]
        for i in range(n_seg):
            o0, o1, in0, in1 = outer[i], outer[i + 1], inner[i], inner[i + 1]
            if i == 0:
                v0, v1, v2 = bm.verts.new((o0[0], o0[1], 0)), bm.verts.new((o1[0], o1[1], 0)), bm.verts.new((in1[0], in1[1], 0))
                t0, t1, t2 = bm.verts.new((o0[0], o0[1], crown_h * 0.5)), bm.verts.new((o1[0], o1[1], crown_h)), bm.verts.new((in1[0], in1[1], crown_h))
                bm.faces.new((t0, t1, t2)); bm.faces.new((v0, v1, t1, t0)); bm.faces.new((v2, v0, t0, t2))
            elif i == n_seg - 1:
                v0, v1, v2 = bm.verts.new((o0[0], o0[1], 0)), bm.verts.new((o1[0], o1[1], 0)), bm.verts.new((in0[0], in0[1], 0))
                t0, t1, t2 = bm.verts.new((o0[0], o0[1], crown_h)), bm.verts.new((o1[0], o1[1], crown_h * 0.5)), bm.verts.new((in0[0], in0[1], crown_h))
                bm.faces.new((t0, t1, t2)); bm.faces.new((v0, v1, t1, t0)); bm.faces.new((v1, v2, t2, t1))
            else:
                b0, b1, b2, b3 = bm.verts.new((o0[0], o0[1], 0)), bm.verts.new((o1[0], o1[1], 0)), bm.verts.new((in1[0], in1[1], 0)), bm.verts.new((in0[0], in0[1], 0))
                t0, t1, t2, t3 = bm.verts.new((o0[0], o0[1], crown_h)), bm.verts.new((o1[0], o1[1], crown_h)), bm.verts.new((in1[0], in1[1], crown_h)), bm.verts.new((in0[0], in0[1], crown_h))
                bm.faces.new((t0, t1, t2, t3)); bm.faces.new((b0, b1, t1, t0)); bm.faces.new((b2, b3, t3, t2))
        ring = [(r * math.cos(2 * math.pi * i / 48), r * math.sin(2 * math.pi * i / 48)) for i in range(48)]
        _add_beveled_polyline(bm, ring, 0.000085, crown_h * 0.55, closed=True)
    elif name == "Saturn":
        r_orb = 0.00185
        n_seg = 16
        br = [bm.verts.new((r_orb * math.cos(2 * math.pi * i / n_seg), r_orb * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
        mr = [bm.verts.new((r_orb * 0.72 * math.cos(2 * math.pi * i / n_seg), r_orb * 0.72 * math.sin(2 * math.pi * i / n_seg), crown_h * 0.75)) for i in range(n_seg)]
        apex = bm.verts.new((0.0, 0.0, crown_h))
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new((br[i], br[j], mr[j], mr[i])); bm.faces.new((mr[i], mr[j], apex))
        a, b = 0.0041, 0.00125
        ct, st = math.cos(math.radians(23.0)), math.sin(math.radians(23.0))
        rpts = [(a * math.cos(2 * math.pi * i / 48) * ct - b * math.sin(2 * math.pi * i / 48) * st,
                 a * math.cos(2 * math.pi * i / 48) * st + b * math.sin(2 * math.pi * i / 48) * ct) for i in range(48)]
        _add_beveled_polyline(bm, rpts, 0.00022, crown_h * 0.85, closed=True)
    elif name in ("Jupiter", "Venus"):
        # Radiant 12-point Morning Star / Royal Jovian sunburst + fine engraved outer ring!
        r_out = 0.0052 if name == "Venus" else 0.0048
        ring_pts = []
        for i in range(24):
            ang = math.pi * 0.5 + i * math.pi / 12.0
            r = (r_out if ((i // 2) % 2 == 0) else r_out * 0.70) if (i % 2 == 0) else r_out * 0.34
            ring_pts.append((r * math.cos(ang), r * math.sin(ang)))
        m = len(ring_pts)
        bv = [bm.verts.new((px, py, 0.0)) for px, py in ring_pts]
        sv = [bm.verts.new((px * 0.88, py * 0.88, crown_h * 0.45)) for px, py in ring_pts]
        apex = bm.verts.new((0.0, 0.0, crown_h))
        for i in range(m):
            j = (i + 1) % m
            bm.faces.new((bv[i], bv[j], sv[j], sv[i])); bm.faces.new((sv[i], sv[j], apex))
        halo = [(r_out * 0.62 * math.cos(2 * math.pi * i / 36), r_out * 0.62 * math.sin(2 * math.pi * i / 36)) for i in range(36)]
        _add_beveled_polyline(bm, halo, 0.00010, crown_h * 0.65, closed=True)
    elif name == "Mars":
        _add_faceted_star_to_bm(bm, 0.0, 0.0, 0.0038, 1, crown_h * 0.95)
        ring = [(0.0020 * math.cos(2 * math.pi * i / 28), 0.0020 * math.sin(2 * math.pi * i / 28)) for i in range(28)]
        _add_beveled_polyline(bm, ring, 0.00010, crown_h * 0.65, closed=True)
    else:  # Mercury
        _add_faceted_star_to_bm(bm, 0.0, 0.0, 0.0031, 2, crown_h * 0.85)

    return _finalize_bmesh_object(f"Planet_{name}", bm, mat, col, "planets", "planets")


def build_stars_and_planets_animated(col, proto_col, ephem: dict, layout: dict, mats: dict, ng_stereo):
    disc = layout["disc"]
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    # 1. 5-Tier Live Rotating Star Point-Clouds + Shadowless Star Knockout Halos
    tier_pts = {t: ([], []) for t in range(1, 6)}
    ko_pts, ko_rads = [], []
    for st in ephem.get("stars_sphere", []):
        tier = int(st.get("tier", st.get("mag_class", 5)))
        if tier < 1 or tier > 5:
            continue
        rad = _star_radius_m(tier, float(st.get("mag", 5.0)))
        co = (float(st["ex"]), float(st["ey"]), float(st["ez"]))
        tier_pts[tier][0].append(co)
        tier_pts[tier][1].append(rad)
        if tier in (1, 2, 3, 4):
            ko_pts.append(co)
            ko_rads.append(rad * {1: 0.78, 2: 0.76, 3: 0.74, 4: 0.76}[tier])

    tier_meta = {
        1: ("Stars_Mag1_Sunburst", 0.000145),
        2: ("Stars_Mag2_Starburst", 0.000125),
        3: ("Stars_Mag3_CrossStar", 0.000100),
        4: ("Stars_Mag4_Diamond", 0.000080),
        5: ("Stars_Mag5_Pinpoint", 0.000055),
    }
    for t in range(1, 6):
        name, ch = tier_meta[t]
        coords, rads = tier_pts[t]
        mesh = bpy.data.meshes.new(name + "_Mesh")
        if coords:
            mesh.vertices.add(len(coords))
            mesh.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
            ar = mesh.attributes.new("point_radius", "FLOAT", "POINT")
            ar.data.foreach_set("value", np.array(rads, dtype=np.float32))
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        ob.data.materials.append(mats["stars"])
        _link_only_to(ob, col)
        _tag_layer(ob, "stars", "stars")
        proto = _build_star_prototype(f"Glyph_Star_Mag{t}", t, ch, proto_col, mats["stars"])
        ng = _build_point_project_gn(f"GN_Stars_Mag{t}", ng_stereo, proto, mats["stars"], r_max_clip=0.996)
        mod = ob.modifiers.new("GN_Star_Project", "NODES")
        mod.node_group = ng

    # Shadowless Star Knockouts (Mag 1..4)
    m_ko = bpy.data.meshes.new("Star_Knockout_Halos_Mesh")
    if ko_pts:
        m_ko.vertices.add(len(ko_pts))
        m_ko.vertices.foreach_set("co", np.array(ko_pts, dtype=np.float32).ravel())
        ar = m_ko.attributes.new("point_radius", "FLOAT", "POINT")
        ar.data.foreach_set("value", np.array(ko_rads, dtype=np.float32))
    m_ko.update()
    ob_ko = bpy.data.objects.new("Star_Knockout_Halos", m_ko)
    ob_ko.data.materials.append(mats["knockout"])
    ob_ko.visible_shadow = False
    _link_only_to(ob_ko, col)
    _tag_layer(ob_ko, "star_knockouts", "star_knockouts")
    proto_ko = _build_flat_disc_prototype("Glyph_Knockout_Disc", proto_col, mats["knockout"])
    ng_ko = _build_point_project_gn("GN_Star_Knockouts", ng_stereo, proto_ko, mats["knockout"], r_max_clip=0.996)
    mod_ko = ob_ko.modifiers.new("GN_Star_Project", "NODES")
    mod_ko.node_group = ng_ko

    # 2. All 6 Bright Night Planets (Moon, Saturn, Jupiter, Mars, Venus, Mercury) — Keyframed 1..540!
    frames = ephem["frames"]
    planet_names = ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    planet_ko_rads = {"Moon": 0.0044, "Saturn": 0.0043, "Jupiter": 0.0048, "Venus": 0.0052, "Mars": 0.0038, "Mercury": 0.0032}
    planet_obs = {}

    for pname in planet_names:
        p_ob = _build_planet_mesh_obj(pname, col, mats["stars"])
        # Dedicated Planet Knockout seated STRICTLY ABOVE Stars_Mag1..5!
        bm_pko = bmesh.new()
        rk = planet_ko_rads[pname]
        ring = [bm_pko.verts.new((rk * math.cos(2 * math.pi * i / 32), rk * math.sin(2 * math.pi * i / 32), 0.0)) for i in range(32)]
        bm_pko.faces.new(ring)
        pko_ob = _finalize_bmesh_object(f"PlanetKO_{pname}", bm_pko, mats["knockout"], col, "planet_knockouts", "planet_knockouts", force_up_normals=True, cast_shadow=False)
        planet_obs[pname] = (p_ob, pko_ob)

        # Keyframe every 5 frames (plus exact visibility transitions!) for silky smooth F-curves
        prev_vis = None
        for idx, fd in enumerate(frames):
            fnum = idx + 1
            pd = (fd.get("planets") or {}).get(pname) or {}
            r_val = float(pd.get("r", 9.9))
            vis = bool(pd.get("visible", False)) or (r_val <= 1.035)
            must_key = (idx == 0) or (idx == len(frames) - 1) or (idx % 5 == 0) or (vis != prev_vis)
            if not must_key:
                continue
            prev_vis = vis
            xm = cx + float(pd.get("u", 2.0)) * r_disc
            ym = cy + float(pd.get("v", 2.0)) * r_disc
            # Keep far below-horizon planets tucked off-disc & hidden!
            for ob_t in (p_ob, pko_ob):
                ob_t.location.x = xm
                ob_t.location.y = ym
                ob_t.keyframe_insert(data_path="location", index=0, frame=fnum)
                ob_t.keyframe_insert(data_path="location", index=1, frame=fnum)
                ob_t.hide_viewport = not vis
                ob_t.hide_render = not vis
                ob_t.keyframe_insert(data_path="hide_viewport", frame=fnum)
                ob_t.keyframe_insert(data_path="hide_render", frame=fnum)
            if pname == "Moon" and pd.get("moon_bright_limb_pa_disc_deg") is not None:
                p_ob.rotation_euler.z = math.radians(float(pd["moon_bright_limb_pa_disc_deg"]))
                p_ob.keyframe_insert(data_path="rotation_euler", index=2, frame=fnum)

    return {t: len(tier_pts[t][0]) for t in range(1, 6)}, planet_obs


# ==============================================================================
# 10. COLLECTION 08: FIXED + SMOOTHLY GLIDING & HORIZON-FADING SKY LABELS
# ==============================================================================

def _create_label_knockout_pad(name: str, parent_ob, half_w: float, half_h: float, col, mat_ko):
    """Create tight shadowless +Z matte-paper pill knockout pad parented to a sky label (ANIM-B3 fix!)."""
    bm = bmesh.new()
    c = min(half_w, half_h) * 0.35
    local = [
        (-half_w + c, -half_h), ( half_w - c, -half_h),
        ( half_w,     -half_h + c), ( half_w,      half_h - c),
        ( half_w - c,  half_h), (-half_w + c,  half_h),
        (-half_w,      half_h - c), (-half_w,     -half_h + c),
    ]
    bm.faces.new([bm.verts.new((lx, ly, 0.0)) for lx, ly in local])
    ob = _finalize_bmesh_object(name, bm, mat_ko, col, "sky_text_ko", "sky_text_ko", force_up_normals=True, cast_shadow=False)
    ob.parent = parent_ob
    ob.location = (0.0, 0.0, 0.0)
    return ob


def build_animated_sky_labels(col, ephem: dict, layout: dict, mats: dict, fonts: dict):
    disc = layout["disc"]
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    frames = ephem["frames"]
    built = 0

    # 1. Fixed sky labels (ZENITH, POLE STAR) + fixed Local Meridian degree labels (WITH shadowless KO pads!)
    fixed_all = list(layout.get("fixed_sky_labels", [])) + list((layout.get("local_meridian") or {}).get("degree_labels", []))
    for idx, fl in enumerate(fixed_all):
        text = str(fl.get("text", "")).strip()
        if not text:
            continue
        sz_mm = float(fl.get("size_mm", 3.3))
        tr = float(fl.get("tracking", 0.12))
        font = fonts["italic"] if "italic" in str(fl.get("font_style", "")).lower() else fonts["regular"]
        ob = _create_font_ob(
            f"Lbl_Fixed_{_sanitize(fl.get('id', text))}_{idx:02d}", text,
            float(fl["x_m"]), float(fl["y_m"]),
            sz_mm, float(fl.get("angle_deg", 0.0)),
            font, mats["typography"], col,
            align_x=str(fl.get("align", "CENTER")).upper(),
            tracking=tr,
            z_key="sky_typography",
        )
        sz_m = sz_mm * 0.001
        tr_fac = (1.0 + tr) if tr < 0.70 else tr
        est_w = max(sz_m * 0.9, len(text) * sz_m * 0.54 * tr_fac)
        _create_label_knockout_pad(f"KO_{ob.name}", ob, est_w * 0.5 + 0.0005, sz_m * 0.44 + 0.0004, col, mats["knockout"])
        built += 1

    # 2. Celestial-sphere gliding labels (Constellations, Milky Way, Ecliptic, Equator)
    # Keyframed smoothly in XY (horizontal 0°) with per-label smooth BSDF Alpha fade + synced KO pad!
    for idx, cl in enumerate(layout.get("celestial_labels", [])):
        text = str(cl.get("text", "")).strip()
        if not text:
            continue
        if "ex" in cl and "ey" in cl and "ez" in cl:
            ex, ey, ez = float(cl["ex"]), float(cl["ey"]), float(cl["ez"])
        else:
            ra, dec = math.radians(float(cl["ra_deg"])), math.radians(float(cl["dec_deg"]))
            ex, ey, ez = math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)

        lid = _sanitize(str(cl.get("id", f"cel_{text}_{idx}")))
        fstyle = str(cl.get("font_style", "regular")).lower()
        font = fonts["italic"] if "italic" in fstyle else fonts["regular"]
        max_op = float(cl.get("opacity", 0.95))
        # Clean rim fade window (0.92 -> 0.975) so Draco, Lyra, Scorpius & Ophiuchus stay legible!
        r_fade_in = max(0.91, float(cl.get("fade_r_start", 0.92)))
        r_fade_out = max(r_fade_in + 0.045, float(cl.get("fade_r_end", 0.975)))

        l_mat = _build_ink_material(f"Mat_SkyLbl_{lid}", "#f2cf78", metallic=0.84, roughness=0.33, opacity=0.0)
        n_alpha = l_mat.node_tree.nodes["Ink_Alpha_Value"].outputs[0]

        ko_mat = _build_paper_material(f"Mat_SkyKO_{lid}", with_alpha=True)
        n_ko_alpha = ko_mat.node_tree.nodes["Paper_KO_Alpha"].outputs[0]

        lines = cl.get("lines") or [text]
        body_txt = "\n".join(lines)
        sz_mm = float(cl.get("size_mm", 3.65))
        tr = float(cl.get("tracking", 0.10))
        ob = _create_font_ob(
            f"Lbl_Sky_{lid}", body_txt, cx, cy,
            sz_mm, 0.0,
            font, l_mat, col, align_x="CENTER", align_y="CENTER",
            tracking=tr, z_key="sky_typography",
        )
        ob.data.space_line = 1.05

        sz_m = sz_mm * 0.001
        tr_fac = (1.0 + tr) if tr < 0.70 else tr
        max_line_len = max(len(s) for s in lines)
        est_w = float(cl["box_w_mm"]) * 0.001 if "box_w_mm" in cl else max(sz_m * 0.9, max_line_len * sz_m * 0.54 * tr_fac)
        est_h = float(cl["box_h_mm"]) * 0.001 if "box_h_mm" in cl else (len(lines) * sz_m * 0.95)
        ko_ob = _create_label_knockout_pad(f"KO_Sky_{lid}", ob, est_w * 0.5 + 0.0005, est_h * 0.5 + 0.0004, col, ko_mat)

        for f_idx in range(0, len(frames)):
            if f_idx != 0 and f_idx != len(frames) - 1 and (f_idx % 6 != 0):
                continue
            fnum = f_idx + 1
            lst = float(frames[f_idx]["lst_deg"])
            u, v, rn, alt_d, uz = _project_xyz_py(ex, ey, ez, lst)
            if uz <= 0.0 or rn >= r_fade_out:
                alpha = 0.0
                vis = False
            elif rn <= r_fade_in:
                alpha = max_op
                vis = True
            else:
                t = (r_fade_out - rn) / max(1e-4, r_fade_out - r_fade_in)
                alpha = max_op * (t * t * (3.0 - 2.0 * t))
                vis = alpha > 0.01

            ob.location.x = cx + max(-1.05, min(1.05, u)) * r_disc
            ob.location.y = cy + max(-1.05, min(1.05, v)) * r_disc
            ob.keyframe_insert(data_path="location", index=0, frame=fnum)
            ob.keyframe_insert(data_path="location", index=1, frame=fnum)
            for t_ob in (ob, ko_ob):
                t_ob.hide_viewport = not vis
                t_ob.hide_render = not vis
                t_ob.keyframe_insert(data_path="hide_viewport", frame=fnum)
                t_ob.keyframe_insert(data_path="hide_render", frame=fnum)
            n_alpha.default_value = float(alpha)
            n_alpha.keyframe_insert(data_path="default_value", frame=fnum)
            n_ko_alpha.default_value = float(min(1.0, alpha / max(0.01, max_op)))
            n_ko_alpha.keyframe_insert(data_path="default_value", frame=fnum)

        built += 1

    # 3. Live Moving Planet Labels (MOON dynamic %, SATURN, JUPITER, MARS, VENUS, MERCURY — WITH KO pads!)
    pl_specs = layout.get("planet_label_specs") or {}
    moon_init_pct = round(float(((frames[0].get("planets") or {}).get("Moon") or {}).get("phase_pct", 22.0)))
    default_pl_labels = {
        "Moon": (f"MOON ({moon_init_pct}%)", 0.0, 0.0085),
        "Saturn": ("SATURN", 0.0, -0.0082),
        "Jupiter": ("JUPITER", 0.0065, -0.0082),  # Clear of Leo's mane!
        "Mars": ("MARS", -0.0020, -0.0078),
        "Venus": ("VENUS", 0.0, 0.0090),
        "Mercury": ("MERCURY", 0.0, 0.0078),
    }
    for pname, (def_txt, dx_d, dy_d) in default_pl_labels.items():
        sp = pl_specs.get(pname) or pl_specs.get(pname.lower()) or {}
        lbl_txt = str(sp.get("text", def_txt)) if pname != "Moon" else def_txt
        off_mm = sp.get("offset_mm")
        if isinstance(off_mm, (list, tuple)) and len(off_mm) >= 2:
            dx_m = float(off_mm[0]) * 0.001
            dy_m = float(off_mm[1]) * 0.001
        else:
            dx_m = float(sp.get("dx_mm", dx_d * 1000.0)) * 0.001
            dy_m = float(sp.get("dy_mm", dy_d * 1000.0)) * 0.001
        sz_mm = float(sp.get("size_mm", 3.65))

        p_mat = _build_ink_material(f"Mat_SkyLbl_Planet_{pname}", "#f2cf78", metallic=0.88, roughness=0.30, opacity=0.0)
        n_alpha = p_mat.node_tree.nodes["Ink_Alpha_Value"].outputs[0]
        ko_mat = _build_paper_material(f"Mat_SkyKO_Planet_{pname}", with_alpha=True)
        n_ko_alpha = ko_mat.node_tree.nodes["Paper_KO_Alpha"].outputs[0]

        p_lbl = _create_font_ob(
            f"Lbl_Planet_{pname}", lbl_txt, cx, cy, sz_mm, 0.0,
            fonts["italic"], p_mat, col, tracking=0.09, z_key="sky_typography",
        )
        sz_m = sz_mm * 0.001
        est_w = max(sz_m * 1.2, len(lbl_txt) * sz_m * 0.56 * 1.09)
        ko_p = _create_label_knockout_pad(f"KO_Planet_{pname}", p_lbl, est_w * 0.5 + 0.0006, sz_m * 0.48 + 0.0005, col, ko_mat)

        for f_idx in range(0, len(frames)):
            if f_idx != 0 and f_idx != len(frames) - 1 and (f_idx % 5 != 0):
                continue
            fnum = f_idx + 1
            pd = (frames[f_idx].get("planets") or {}).get(pname) or {}
            rn = float(pd.get("r", 9.9))
            vis_p = bool(pd.get("visible", False)) and rn < 0.965
            if not vis_p:
                alpha = 0.0
            elif rn <= 0.90:
                alpha = 0.98
            else:
                t = (0.965 - rn) / 0.065
                alpha = 0.98 * (t * t * (3.0 - 2.0 * t))
            p_lbl.location.x = cx + float(pd.get("u", 2.0)) * r_disc + dx_m
            p_lbl.location.y = cy + float(pd.get("v", 2.0)) * r_disc + dy_m
            p_lbl.keyframe_insert(data_path="location", index=0, frame=fnum)
            p_lbl.keyframe_insert(data_path="location", index=1, frame=fnum)
            show = alpha > 0.01
            for t_ob in (p_lbl, ko_p):
                t_ob.hide_viewport = not show
                t_ob.hide_render = not show
                t_ob.keyframe_insert(data_path="hide_viewport", frame=fnum)
                t_ob.keyframe_insert(data_path="hide_render", frame=fnum)
            n_alpha.default_value = float(alpha)
            n_alpha.keyframe_insert(data_path="default_value", frame=fnum)
            n_ko_alpha.default_value = float(min(1.0, alpha / 0.98))
            n_ko_alpha.keyframe_insert(data_path="default_value", frame=fnum)
        built += 1

    return built


# ==============================================================================
# 11. COLLECTION 09: KEYFRAMED LST, 18-SECOND CINEMATIC CAMERA & 3-LIGHT RIG
# ==============================================================================

def _set_smooth_bezier_fcurves(ob):
    """Apply buttery-smooth AUTO_CLAMPED Bezier easing to all keyframed F-curves on `ob`."""
    if not ob.animation_data or not ob.animation_data.action:
        return
    act = ob.animation_data.action
    # Blender 5.x layered action support + legacy fcurves fallback
    fcurves = []
    if hasattr(act, "fcurves"):
        fcurves = list(act.fcurves)
    if not fcurves and hasattr(act, "layers"):
        for layer in act.layers:
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    fcurves.extend(bag.fcurves)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def build_rig_cameras_lights_and_animation(col, scene, ephem: dict, layout: dict):
    sheet_w = float(layout["sheet"]["width_m"])
    sheet_h = float(layout["sheet"]["height_m"])
    frames = ephem["frames"]

    # 1. DRIP_CONTROLS Empty + Keyframed Monotonic Unwrapped `lst_deg` across frames 1..540!
    ctrl = bpy.data.objects.new("DRIP_CONTROLS", None)
    ctrl.empty_display_type = "SPHERE"
    ctrl.empty_display_size = 0.018
    ctrl.location = (sheet_w * 0.5 + 0.04, sheet_h * 0.5 - 0.04, 0.01)
    for k, v in night_ui.PRESETS["GILDED_OBSIDIAN_HERO"].items():
        if isinstance(v, (int, float, str, bool)):
            ctrl[k] = v
    _link_only_to(ctrl, col)

    # Unwrap lst_deg monotonically (`343.07° -> 540.47°`) so ZERO 360° wrap jump occurs!
    prev_lst = None
    offset = 0.0
    for idx, fd in enumerate(frames):
        raw = float(fd["lst_deg"])
        if prev_lst is not None and (raw + offset) < prev_lst - 180.0:
            offset += 360.0
        unwrapped = raw + offset
        prev_lst = unwrapped
        # Keyframe every frame for exact 1:1 LST match with astronomical clock & sunrise 15f hold!
        ctrl["lst_deg"] = unwrapped
        ctrl.keyframe_insert(data_path='["lst_deg"]', frame=idx + 1)

    # 2. World Environment (warm subtle museum ceiling)
    world = bpy.data.worlds.new("Celestial_Night_Gallery_World")
    if world.node_tree is None:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs[0].default_value = (1.0, 0.96, 0.88, 1.0)
        bg.inputs[1].default_value = 0.08
    scene.world = world

    # 3. 3-Light Champagne-Gold Museum Rig (crisp overhead reflection softbox + dramatic raking key + rim!)
    l_soft = bpy.data.lights.new("Light_Overhead_Softbox", "AREA")
    l_soft.shape = "RECTANGLE"
    l_soft.size = 1.35
    l_soft.size_y = 1.55
    l_soft.color = (1.0, 0.965, 0.90)  # Warm champagne overhead card makes straight-down gold LUMINOUS!
    l_soft.energy = 10.5
    soft_ob = bpy.data.objects.new("Light_Overhead_Softbox", l_soft)
    soft_ob.location = (0.0, 0.0, 1.25)
    soft_ob["base_energy"] = 10.5
    _link_only_to(soft_ob, col)

    l_key = bpy.data.lights.new("Light_Gallery_Raking_Key", "AREA")
    l_key.shape = "RECTANGLE"
    l_key.size = 0.52
    l_key.size_y = 0.52
    l_key.color = (1.0, 0.94, 0.82)
    l_key.energy = 4.2
    key_ob = bpy.data.objects.new("Light_Gallery_Raking_Key", l_key)
    key_ob["base_energy"] = 4.2
    _link_only_to(key_ob, col)

    l_rim = bpy.data.lights.new("Light_Foil_Rim", "AREA")
    l_rim.shape = "RECTANGLE"
    l_rim.size = 0.65
    l_rim.size_y = 0.34
    l_rim.color = (1.0, 0.95, 0.86)
    l_rim.energy = 3.6
    rim_ob = bpy.data.objects.new("Light_Foil_Rim", l_rim)
    rim_ob["base_energy"] = 3.6
    _link_only_to(rim_ob, col)

    # 4. Continuous 18-Second Cinematic Hero Camera (`Cam_Anim_Hero`) — EXPLICIT BANK-FREE EULER (ANIM-B2 FIX!)
    # Zero Track-To gimbal whip! Overhead entry/exit stays locked at exact `euler.z = 0.0°`!
    cam_a = bpy.data.cameras.new("Cam_Anim_Hero")
    cam_a.type = "PERSP"
    cam_a.sensor_fit = "VERTICAL"
    cam_a.sensor_height = 24.0
    cam_a.lens = 75.0
    cam_a.clip_start = 0.01
    cam_a.clip_end = 10.0
    cam_a.dof.use_dof = True
    cam_a.dof.aperture_fstop = 22.0

    cam_a_ob = bpy.data.objects.new("Cam_Anim_Hero", cam_a)
    cam_a_ob.rotation_mode = "XYZ"
    _link_only_to(cam_a_ob, col)

    def _aim_euler_and_dist(cpos, tpos, zero_yaw: bool = False):
        dx = tpos[0] - cpos[0]
        dy = tpos[1] - cpos[1]
        dz = tpos[2] - cpos[2]
        horiz = math.hypot(dx, dy)
        dist = math.hypot(horiz, dz)
        rx = math.atan2(horiz, abs(dz))
        rz = 0.0 if (zero_yaw or horiz < 1e-4) else math.atan2(-dx, dy)
        return (rx, 0.0, rz), dist

    # Carefully choreographed smooth 18s arc (ZERO overhead Z-roll: `euler.z == 0.000°` for ALL `rx < 14°`!):
    #   F001..F165: Pure dead-level overhead -> smooth pitch-forward dive (`euler.z == 0.000°`!)
    #   F165..F240: Swoop into 3/4 gold-foil macro over Orion/Taurus/Auriga/Gemini
    #   F240..F375: Graceful low 3D vault sweep across Midnight -> Jupiter & Mars in Leo
    #   F375..F440: Unwind yaw cleanly back to `0.000°` while still pitched at `rx ~ 15°`!
    #   F440..F525: Dead-upright (`euler.z == 0.000°`!) majestic pullout back to centered 4:5 Sunrise hero!
    #   F526..F540: Rock-steady 15-frame Sunrise hold!
    cam_keys = [
        # (frame, cam_xyz, target_xyz, fstop, zero_yaw)
        (1,   ( 0.000,  0.000, 1.595), ( 0.000,  0.000, 0.001), 22.0, True),   # F001 Sunset full 4:5 hero (0° roll)
        (100, ( 0.000, -0.015, 1.510), ( 0.000,  0.004, 0.001), 20.0, True),   # F100 Evening gentle push (0° roll)
        (165, ( 0.000, -0.145, 0.600), ( 0.000,  0.014, 0.001), 16.0, True),   # F165 Pitched rx=14.8°, STILL 0.000° roll!
        (240, ( 0.068, -0.242, 0.228), (-0.015,  0.015, 0.001), 14.0, False),  # F240 3D Relief Reveal (Orion/Taurus/Auriga!)
        (310, (-0.018, -0.256, 0.224), (-0.024,  0.018, 0.001), 14.0, False),  # F310 Midnight 3D vault glide
        (375, (-0.078, -0.226, 0.246), (-0.012,  0.016, 0.001), 15.0, False),  # F375 Deep Night 3:08 AM (Jupiter/Mars/Leo!)
        (440, ( 0.000, -0.148, 0.610), ( 0.000,  0.012, 0.001), 17.0, True),   # F440 Yaw unwound to 0.000° while rx=14.7°!
        (485, ( 0.000, -0.032, 1.240), ( 0.000,  0.002, 0.001), 20.0, True),   # F485 Dead-upright pullout (`rot.z = 0.000°`!)
        (525, ( 0.000,  0.000, 1.595), ( 0.000,  0.000, 0.001), 22.0, True),   # F525 Sunrise exact 4:5 arrival
        (540, ( 0.000,  0.000, 1.595), ( 0.000,  0.000, 0.001), 22.0, True),   # F540 15-frame crisp Sunrise hold
    ]
    for fnum, cpos, tpos, fstop, zyaw in cam_keys:
        rot, fdist = _aim_euler_and_dist(cpos, tpos, zero_yaw=zyaw)
        cam_a_ob.location = cpos
        cam_a_ob.keyframe_insert(data_path="location", frame=fnum)
        cam_a_ob.rotation_euler = rot
        cam_a_ob.keyframe_insert(data_path="rotation_euler", frame=fnum)
        cam_a.dof.focus_distance = fdist
        cam_a.dof.keyframe_insert(data_path="focus_distance", frame=fnum)
        cam_a.dof.aperture_fstop = fstop
        cam_a.dof.keyframe_insert(data_path="aperture_fstop", frame=fnum)

    _set_smooth_bezier_fcurves(cam_a_ob)
    _set_smooth_bezier_fcurves(cam_a)

    # 5. Bonus Static Cameras (Cam_Print_Front & Cam_Drip_Macro_3Q for owner still exports!)
    cam_f = bpy.data.cameras.new("Cam_Print_Front")
    cam_f.type = "ORTHO"; cam_f.sensor_fit = "VERTICAL"; cam_f.ortho_scale = sheet_h
    cam_f_ob = bpy.data.objects.new("Cam_Print_Front", cam_f)
    cam_f_ob.location = (0.0, 0.0, 1.25)
    _link_only_to(cam_f_ob, col)

    cam_m = bpy.data.cameras.new("Cam_Drip_Macro_3Q")
    cam_m.type = "PERSP"; cam_m.lens = 65.0; cam_m.dof.use_dof = True; cam_m.dof.aperture_fstop = 14.0
    cam_m_ob = bpy.data.objects.new("Cam_Drip_Macro_3Q", cam_m)
    cam_m_ob.location = (0.075, -0.225, 0.195)
    aim = Vector((-0.015, 0.015, 0.001)) - cam_m_ob.location
    cam_m.dof.focus_distance = aim.length
    cam_m_ob.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    _link_only_to(cam_m_ob, col)

    scene.camera = cam_a_ob
    return ctrl, cam_a_ob


def wire_native_drip_drivers(ctrl_ob):
    wired = 0
    for mname in ("Mat_Ink_Stars_Frame", "Mat_Ink_Typography", "Mat_Ink_GreatCircles", "Mat_Ink_ConstellationArt", "Mat_Ink_MilkyWay"):
        mat = bpy.data.materials.get(mname)
        if mat and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Ink_BSDF")
            if bsdf and _add_safe_driver(bsdf.inputs["Metallic"], "default_value", ctrl_ob, "foil_metallic"):
                wired += 1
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
            if nv and _add_safe_driver(nv.outputs[0], "default_value", ctrl_ob, prop):
                wired += 1
    for mname in ("Mat_Archival_Paper", "Mat_Knockout_Paper"):
        mat = bpy.data.materials.get(mname)
        if mat and mat.node_tree:
            nv = mat.node_tree.nodes.get("Paper_Grain_Value")
            if nv and _add_safe_driver(nv.outputs[0], "default_value", ctrl_ob, "paper_grain"):
                wired += 1
    ng_curve = bpy.data.node_groups.get("GN_Celestial_Curve_Project")
    if ng_curve:
        nw = ng_curve.nodes.get("GN_Stroke_Weight_Val")
        if nw and _add_safe_driver(nw.outputs[0], "default_value", ctrl_ob, "constellation_stroke_weight"):
            wired += 1
    return wired


def embed_hud_and_ui_scripts(layout: dict, ephem: dict):
    # 1. Pack compact 540-frame HUD JSON directly inside the .blend (with dynamic Moon phase text — T2-ANIM-M3!)
    hud_frames = [dict(h) for h in (layout.get("frame_hud") or [])]
    ep_frames = ephem["frames"]
    if not hud_frames:
        for fd in ep_frames:
            hud_frames.append({
                "frame": fd["frame_num"],
                "clock_str": fd["hst_label"],
                "lst_str": f"LST {fd['lst_str']}",
                "col_lst_phase_str": f"LST {fd['lst_str']} · {fd.get('twilight_phase', 'NIGHT').upper()}",
                "star_counts": fd["stars_visible_counts"],
            })
    for idx, hf in enumerate(hud_frames):
        if "moon_label" not in hf and idx < len(ep_frames):
            mpct = float(((ep_frames[idx].get("planets") or {}).get("Moon") or {}).get("phase_pct", 22.0))
            hf["moon_label"] = f"MOON ({round(mpct)}%)"
    n_slots = len((layout.get("arched_clock_spec") or {}).get("tabular_slots") or []) or 27
    hud_payload = {"n_clock_slots": n_slots, "frames": hud_frames}
    txt_hud = bpy.data.texts.get("maui_night_hud_540.json") or bpy.data.texts.new("maui_night_hud_540.json")
    txt_hud.clear()
    txt_hud.write(json.dumps(hud_payload, separators=(",", ":")))

    # 2. Embed auto-registering Night Studio UI + frame_change_pre HUD handler!
    if UI_SCRIPT_PATH.is_file():
        txt_ui = bpy.data.texts.get("pathfindr_celestial_night_ui.py") or bpy.data.texts.new("pathfindr_celestial_night_ui.py")
        txt_ui.clear()
        txt_ui.write(UI_SCRIPT_PATH.read_text(encoding="utf-8"))
        txt_ui.use_module = True


# ==============================================================================
# 12. HARD AUTOMATED STAGE-1 INTEGRITY AUDIT (ANIM-B1, ANIM-B2, T2-ANIM-M1!)
# ==============================================================================

def verify_night_anim_integrity(scene, ephem: dict, layout: dict):
    """Hard build-time assertions blocking any regression on ANIM-B1, ANIM-B2, or T2-ANIM-M1!"""
    disc = layout["disc"]
    dcx, dcy = float(disc["cx_m"]), float(disc["cy_m"])

    # 1. Verify Paper_Aperture_Bezel casts ZERO shadows (T2-ANIM-M1)
    bz = bpy.data.objects.get("Paper_Aperture_Bezel")
    assert bz is not None and bz.visible_shadow is False, "T2-ANIM-M1: Paper_Aperture_Bezel.visible_shadow must be False!"

    # 2. Verify ANIM-B1: Exact 1:1 star instance parity & zero escaped stars at 5 keyframes!
    tier_obs = {
        "1": bpy.data.objects["Stars_Mag1_Sunburst"],
        "2": bpy.data.objects["Stars_Mag2_Starburst"],
        "3": bpy.data.objects["Stars_Mag3_CrossStar"],
        "4": bpy.data.objects["Stars_Mag4_Diamond"],
        "5": bpy.data.objects["Stars_Mag5_Pinpoint"],
    }
    for fnum in (1, 100, 240, 375, 535):
        scene.frame_set(fnum)
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        expected = ephem["frames"][fnum - 1]["stars_visible_counts"]
        actual = {k: 0 for k in tier_obs}
        max_r = 0.0
        for inst in deps.object_instances:
            if not inst.is_instance or inst.parent is None:
                continue
            orig = inst.parent.original
            for tk, tob in tier_obs.items():
                if orig == tob:
                    actual[tk] += 1
                    p = inst.matrix_world.translation
                    r = math.hypot(p.x - dcx, p.y - dcy)
                    if r > max_r:
                        max_r = r
                    break
        assert max_r <= 0.174, f"ANIM-B1 FAILED at F{fnum}: escaped star at r={max_r:.4f} m > 0.174 m!"
        for tk in ("1", "2", "3", "4", "5"):
            diff = abs(actual[tk] - int(expected[tk]))
            assert diff == 0, f"ANIM-B1 COUNT MISMATCH at F{fnum} Tier {tk}: evaluated={actual[tk]} vs HUD={expected[tk]}!"
    print("  [AUDIT PASS] ANIM-B1: Exact 1:1 star count parity across F001/F100/F240/F375/F535 & max_r <= 0.174 m!", flush=True)

    # 3. Verify ANIM-B2: Zero overhead Z-roll & max single-frame angular velocity <= 0.9 deg/frame across ALL 540 frames!
    cam_ob = bpy.data.objects["Cam_Anim_Hero"]
    prev_e = None
    max_delta_deg = 0.0
    max_overhead_rz_deg = 0.0
    for fnum in range(1, 541):
        scene.frame_set(fnum)
        e = cam_ob.matrix_world.to_euler("XYZ")
        rx_d, ry_d, rz_d = math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)
        if rx_d < 8.0:
            max_overhead_rz_deg = max(max_overhead_rz_deg, abs(rz_d))
        if prev_e is not None:
            dmax = max(abs(rx_d - prev_e[0]), abs(ry_d - prev_e[1]), abs(rz_d - prev_e[2]))
            if dmax > max_delta_deg:
                max_delta_deg = dmax
        prev_e = (rx_d, ry_d, rz_d)
    assert max_overhead_rz_deg < 0.5, f"ANIM-B2 FAILED: overhead |euler.z| reached {max_overhead_rz_deg:.2f} deg (>= 0.5 deg)!"
    assert max_delta_deg <= 0.9, f"ANIM-B2 FAILED: single-frame angular jump reached {max_delta_deg:.2f} deg/frame (> 0.9 deg/f)!"
    print(f"  [AUDIT PASS] ANIM-B2: All 540f smooth! max_overhead_|rz|={max_overhead_rz_deg:.3f} deg, max_delta={max_delta_deg:.3f} deg/frame!", flush=True)
    scene.frame_set(1)


# ==============================================================================
# 13. STAGE 1: 6 FULL-RES (1080×1350) CYCLES QA KEYFRAMES + EXACT BENCHMARK
# ==============================================================================

def render_stage1_keyframes(scene, kf_dir: Path, samples: int = 36):
    kf_dir.mkdir(parents=True, exist_ok=True)
    keyframes = [
        (1,   "anim_kf_001_sunset.png"),
        (100, "anim_kf_100_evening.png"),
        (240, "anim_kf_240_midnight_3q.png"),
        (375, "anim_kf_375_deepnight_3q.png"),
        (495, "anim_kf_495_pullout.png"),
        (535, "anim_kf_535_sunrise.png"),
    ]
    scene.camera = bpy.data.objects["Cam_Anim_Hero"]
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1350
    scene.cycles.samples = int(samples)

    times = []
    for fnum, fname in keyframes:
        scene.frame_set(fnum)
        night_ui.update_hud_for_frame(fnum)
        bpy.context.view_layer.update()
        out_p = kf_dir / fname
        scene.render.filepath = str(out_p)
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        times.append(dt)
        print(f"[STAGE 1 KF] Frame {fnum:03d} -> {fname} ({dt:.2f}s @ {samples} spp Cycles Metal GPU)", flush=True)

    avg_s = sum(times) / len(times)
    est_min = avg_s * 540.0 / 60.0
    print(f"[BENCHMARK] Avg={avg_s:.2f}s/frame ({samples} spp Cycles, 1080x1350) -> Est. 540f local M1 = {est_min:.1f} min (Colab G4 ~6-9 min!)", flush=True)
    return avg_s, est_min


def main():
    t0 = time.time()
    args = parse_args()

    ephem = json.loads(Path(args.ephem).read_text(encoding="utf-8"))
    const_data = json.loads(Path(args.constellations).read_text(encoding="utf-8"))
    layout = json.loads(Path(args.layout).read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Maui_Night_Timelapse_2026_12_13"

    night_ui.register()
    backend = _configure_cycles_metal(scene, res_x=1080, res_y=1350, samples=args.samples)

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
    disc = layout["disc"]
    sheet_w, sheet_h = float(layout["sheet"]["width_m"]), float(layout["sheet"]["height_m"])

    # Build rig & keyframed LST first so all GN nodes bind cleanly to DRIP_CONTROLS["lst_deg"]!
    ctrl_ob, _ = build_rig_cameras_lights_and_animation(col_09, scene, ephem, layout)
    ng_stereo = _build_stereographic_subnode(ctrl_ob, float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"]), LAT_DEG)

    # Compute initial hero bezel height for recessed aperture wall
    z_init = night_ui.compute_night_z_state(night_ui.PRESETS[args.preset]["relief_emboss"])
    build_planisphere_substrate(col_01, mats["paper"], sheet_w, sheet_h, disc, layout["neatline"]["outer"], z_init["aperture_bezel"]["z_loc"])
    build_frame_furniture(col_02, layout, mats, fonts)
    build_great_circles_and_graticule(col_03, col_proto, ephem, layout, mats, ng_stereo)
    _, n_mw = build_milky_way_sphere(col_04, col_proto, ephem, mats, ng_stereo)
    n_cons, n_strokes, n_ast = build_constellations_sphere(col_05, col_06, col_proto, const_data, ephem, mats, ng_stereo)
    star_counts, planet_obs = build_stars_and_planets_animated(col_07, col_proto, ephem, layout, mats, ng_stereo)
    n_labels = build_animated_sky_labels(col_08, ephem, layout, mats, fonts)

    n_drv = wire_native_drip_drivers(ctrl_ob)
    embed_hud_and_ui_scripts(layout, ephem)
    night_ui.apply_preset(scene, args.preset)
    scene.frame_set(1)
    night_ui.update_hud_for_frame(1)

    # Hard automated verification BEFORE saving or rendering (ANIM-B1, ANIM-B2, T2-ANIM-M1)!
    verify_night_anim_integrity(scene, ephem, layout)

    try:
        bpy.ops.file.pack_all()
    except Exception as exc:
        print(f"[WARN] pack_all: {exc}", flush=True)

    out_blend = Path(args.out_blend)
    out_blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)

    packed_fonts = [(f.name, f.packed_file is not None) for f in bpy.data.fonts]
    print(
        f"[NIGHT ANIM BLEND SAVED in {time.time() - t0:.1f}s] {out_blend} ({out_blend.stat().st_size / 1e6:.2f} MB)\n"
        f"  Backend: {backend} | Preset: {args.preset} | Safe Native Drivers: {n_drv + 1}\n"
        f"  Live GN Constellations: {n_cons} ({n_strokes} strokes) | Asterisms: {n_ast}\n"
        f"  Live GN Full-Night Stars: {star_counts} | Planets: {list(planet_obs.keys())}\n"
        f"  Live GN Milky Way Stipples: {n_mw} | Animated Sky Labels: {n_labels}\n"
        f"  Packed Fonts: {packed_fonts}",
        flush=True,
    )

    if args.render_keyframes:
        render_stage1_keyframes(scene, Path(args.kf_dir), samples=args.samples)


if __name__ == "__main__":
    main()
