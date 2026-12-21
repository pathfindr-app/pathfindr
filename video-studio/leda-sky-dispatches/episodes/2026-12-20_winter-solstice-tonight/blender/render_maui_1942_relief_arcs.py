"""
Leda Sky Dispatches — Dispatch #01 Beat b03a_maui_relief_arcs
==============================================================
Mathematically & Astronomically Exact 3D Blender 4.2.3 LTS EEVEE Next Explainer
built natively on the real 1942 Harold T. Stearns USGS Geologic & Topographic Map
of the Island of Maui, Hawaii:

  "Solstice literally means Sun stands still. From Haleakala's summit on Maui,
   the June noon Sun climbs eighty-seven degrees overhead."

Real Source Assets (loaded natively in Blender 4.2 via numpy — zero shortcuts):
  - DEM heightfield (km): blend_dem_rel_km.npy  (933 x 1400, max 3.0487 km at row=548, col=813)
  - Plinth mask:          blend_plinth_mask.npy (933 x 1400)
  - Restored 1942 plate:  albedo_restored_draft.png (3600 x 2400 lossless warm archival paper)
  - Physical extents:     width_km = 107.377 -> 10.7377 m, height_km = 71.584 -> 7.1584 m
  - Vertical scale:       Z_EXAG = 1.95x (+ 0.036m chamfered coastline plinth lift) so even at
                          33-38 deg oblique camera angles, 1942 map textures stay razor-sharp
                          with ZERO vertical stretching.

Astronomical Geometry over Haleakala Summit (20.7097 deg N, 156.2533 deg W):
  - Map axes: +Y = True North, -Y = True South, +X = True East, -X = True West, +Z = Zenith.
  - Exact spherical-astronomy diurnal sky-dome paths centered on Haleakala Summit (R = 1.26 m):
      sin(alt) = sin(phi)*sin(dec) + cos(phi)*cos(dec)*cos(H)
      sin(az)  = -cos(dec)*sin(H) / cos(alt)
      cos(az)  = (sin(dec) - sin(phi)*sin(alt)) / (cos(phi)*cos(alt))
  - June 21 Solstice (dec = +23.435 deg): H0 = +-99.43 deg
      Rises ENE (az = 64.84 deg) -> Solar Noon alt = 87.27 deg N (2.73 deg N of zenith) -> Sets WNW (az = 295.16 deg).
  - Dec  21 Solstice (dec = -23.436 deg): H0 = +-80.57 deg
      Rises ESE (az = 115.16 deg) -> Solar Noon alt = 45.85 deg S (41.42 deg lower!) -> Sets WSW (az = 244.84 deg).
  - Antique-brass S-to-N Meridian Guide Hoop retained as zenith & altitude scale.

Mandatory Lookdev Stack (blender_lookdev_kit.py):
  - BLENDER_EEVEE_NEXT + AgX - Medium High Contrast + Raytracing
  - Compositor FOG_GLOW Bloom + Chromatic Aberration (Dispersion=0.0055, Distort=-0.004)
  - Physical PBR imperfections on all brass, hammered gold, and archival paper materials.

Usage:
  Preview 3 hero QA frames (f001, f136, f240):
    blender.exe -b --python render_maui_1942_relief_arcs.py -- --preview-only --samples 26
  Full 272-frame 24fps 9:16 animation pass:
    blender.exe -b --python render_maui_1942_relief_arcs.py -- --samples 28
"""

import argparse
import json
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
STUDIO_SCRIPTS = Path(r"C:\Workhorse\Projects\Pathfindr\video-studio\leda-sky-dispatches\scripts")
if str(STUDIO_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(STUDIO_SCRIPTS))

from blender_lookdev_kit import (
    aim_camera,
    configure_eevee_studio_scene,
    hex_to_linear,
    make_arc_glow_mat,
    make_hammered_gold_mat,
    make_imperfect_brass_mat,
    make_solar_glow_mat,
    setup_studio_compositor,
)

# =============================================================================
# SOURCE ASSET PATHS & PHYSICAL CONSTANTS
# =============================================================================
MAUI_WORK_DIR = Path(r"C:\Workhorse\Projects\Pathfindr\output\vintage-relief-blends\_work\maui_1942")
DEM_PATH = MAUI_WORK_DIR / "blend_dem_rel_km.npy"
PLINTH_PATH = MAUI_WORK_DIR / "blend_plinth_mask.npy"
ALBEDO_PNG_PATH = MAUI_WORK_DIR / "albedo_restored_draft.png"
ALBEDO_JPG_PATH = MAUI_WORK_DIR / "blend_plate_albedo.jpg"

# Map physical dimensions (1 Blender meter = 10 km)
WIDTH_KM = 107.377
HEIGHT_KM = 71.584
MAP_W = WIDTH_KM / 10.0   # 10.7377 m along X (-W/2 West .. +W/2 East)
MAP_H = HEIGHT_KM / 10.0  # 7.1584 m along Y (+H/2 North .. -H/2 South)

# Crisp, zero-warp vertical relief exaggeration (strictly in 1.85x..2.1x range!)
Z_EXAG = 1.95
PLINTH_LIFT_M = 0.036
MESH_STRIDE = 2  # (933, 1400) -> (467, 700) = 326,900 verts

def _load_maui_solstice_truth():
    """Load exact VSOP87B Haleakala solstice parameters from truth_receipt.json / dispatch.json."""
    ep_dir = SCRIPT_DIR.parent
    defaults = {
        "lat_deg": 20.7097,
        "elev_m": 3055.0,
        "june_decl_deg": 23.4375,
        "dec_decl_deg": -23.437649,
        "refraction_deg": -0.833,
        "summit_dip_deg": math.degrees(math.acos(6371000.0 / (6371000.0 + 3055.0))),
    }
    dispatch_path = ep_dir / "dispatch.json"
    if dispatch_path.exists():
        try:
            d = json.loads(dispatch_path.read_text(encoding="utf-8"))
            ref = d.get("observer_reference") or {}
            if ref.get("lat_deg") is not None:
                defaults["lat_deg"] = float(ref["lat_deg"])
        except Exception:
            pass
    truth_path = ep_dir / "truth_receipt.json"
    if truth_path.exists():
        try:
            tr = json.loads(truth_path.read_text(encoding="utf-8"))
            ws = tr.get("winterSolstice2026") or {}
            ss = tr.get("summerSolstice") or {}
            hg = tr.get("haleakalaSolsticeGeometry") or {}
            if hg.get("latDeg") is not None:
                defaults["lat_deg"] = float(hg["latDeg"])
            if hg.get("elevM") is not None:
                defaults["elev_m"] = float(hg["elevM"])
            if ss.get("solarDeclinationDeg") is not None:
                defaults["june_decl_deg"] = float(ss["solarDeclinationDeg"])
            if ws.get("solarDeclinationDeg") is not None:
                defaults["dec_decl_deg"] = float(ws["solarDeclinationDeg"])
            if hg.get("refractionHorizonDeg") is not None:
                defaults["refraction_deg"] = float(hg["refractionHorizonDeg"])
            if hg.get("summitDipDeg") is not None:
                defaults["summit_dip_deg"] = float(hg["summitDipDeg"])
        except Exception:
            pass
    defaults["apparent_horizon_alt_deg"] = defaults["refraction_deg"] - defaults["summit_dip_deg"]
    return defaults


_MAUI_TRUTH = _load_maui_solstice_truth()

# Solar dome & exact spherical-astronomy constants for Haleakala Summit (synced to truth_receipt.json)
DOME_RADIUS = 1.26
HALEAKALA_LAT_DEG = _MAUI_TRUTH["lat_deg"]
HALEAKALA_ELEV_M = _MAUI_TRUTH["elev_m"]
JUNE_DECL_DEG = _MAUI_TRUTH["june_decl_deg"]
DEC_DECL_DEG = _MAUI_TRUTH["dec_decl_deg"]
REFRACTION_HORIZON_DEG = _MAUI_TRUTH["refraction_deg"]
SUMMIT_DIP_DEG = _MAUI_TRUTH["summit_dip_deg"]
APPARENT_HORIZON_ALT_DEG = _MAUI_TRUTH["apparent_horizon_alt_deg"]

# Render timing
FPS = 24
TOTAL_FRAMES = 272  # 11.333s @ 24fps (beat b03a = 11.200s)
WIDTH = 1080
HEIGHT = 1920


# =============================================================================
# EASING HELPERS
# =============================================================================
def clamp01(t: float) -> float:
    return max(0.0, min(1.0, t))


def ease_in_out_cubic(t: float) -> float:
    t = clamp01(t)
    return 4.0 * t * t * t if t < 0.5 else 1.0 - ((-2.0 * t + 2.0) ** 3) / 2.0


def ease_in_out_sine(t: float) -> float:
    t = clamp01(t)
    return -0.5 * (math.cos(math.pi * t) - 1.0)


def ease_out_cubic(t: float) -> float:
    t = clamp01(t)
    return 1.0 - (1.0 - t) ** 3


def ease_out_back(t: float, overshoot: float = 1.35) -> float:
    t = clamp01(t)
    c1 = overshoot
    c3 = c1 + 1.0
    return 1.0 + c3 * ((t - 1.0) ** 3) + c1 * ((t - 1.0) ** 2)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth_mesh(obj):
    mesh = obj.data
    n_poly = len(mesh.polygons)
    if n_poly > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n_poly)
    mesh.update()


# =============================================================================
# CUSTOM MATERIALS (1942 ARCHIVAL PAPER, OBSERVATORY DRAFTING TABLE, GLOWS)
# =============================================================================
def make_maui_1942_plate_mat(albedo_path: Path, name="Mat_Maui_1942_Plate"):
    """Authentic 1942 Stearns USGS cotton-rag archival paper shader with micro-fiber grain."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (720, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (380, 0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.08
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # UV-mapped 1942 restored plate image
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-680, 120)

    img_node = nt.nodes.new("ShaderNodeTexImage")
    img_node.location = (-340, 220)
    img = bpy.data.images.load(str(albedo_path), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    img_node.image = img
    img_node.interpolation = "Cubic"
    img_node.extension = "EXTEND"
    nt.links.new(tc.outputs["UV"], img_node.inputs["Vector"])

    # Very subtle archival warmth preservation (keep authentic 1942 palette!)
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.location = (-20, 220)
    hsv.inputs["Hue"].default_value = 0.5
    hsv.inputs["Saturation"].default_value = 1.04
    hsv.inputs["Value"].default_value = 1.00
    nt.links.new(img_node.outputs["Color"], hsv.inputs["Color"])
    nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])

    # Dual-scale cotton-rag paper fiber tooth & fine bump
    n_tooth = nt.nodes.new("ShaderNodeTexNoise")
    n_tooth.location = (-360, -120)
    n_tooth.inputs["Scale"].default_value = 55.0
    n_tooth.inputs["Detail"].default_value = 8.0
    n_tooth.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n_tooth.inputs["Vector"])

    n_fiber = nt.nodes.new("ShaderNodeTexNoise")
    n_fiber.location = (-360, -340)
    n_fiber.inputs["Scale"].default_value = 210.0
    n_fiber.inputs["Detail"].default_value = 10.0
    n_fiber.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], n_fiber.inputs["Vector"])

    # Roughness modulated between 0.87 and 0.94 (authentic matte rag paper)
    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.location = (40, -60)
    mr_r.inputs["From Min"].default_value = 0.25
    mr_r.inputs["From Max"].default_value = 0.75
    mr_r.inputs["To Min"].default_value = 0.87
    mr_r.inputs["To Max"].default_value = 0.94
    nt.links.new(n_tooth.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    # Delicate cotton paper micro-bump
    b1 = nt.nodes.new("ShaderNodeBump")
    b1.location = (0, -240)
    b1.inputs["Strength"].default_value = 0.032
    b1.inputs["Distance"].default_value = 0.0025
    nt.links.new(n_tooth.outputs["Fac"], b1.inputs["Height"])

    b2 = nt.nodes.new("ShaderNodeBump")
    b2.location = (180, -260)
    b2.inputs["Strength"].default_value = 0.028
    b2.inputs["Distance"].default_value = 0.0012
    nt.links.new(n_fiber.outputs["Fac"], b2.inputs["Height"])
    nt.links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    nt.links.new(b2.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def make_paper_edge_mat(name="Mat_Paper_Deckle_Edge"):
    """Warm cream archival paper stock edge for the physical 1942 plate thickness."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear("#CEB999")
    bsdf.inputs["Roughness"].default_value = 0.92
    bsdf.inputs["Specular IOR Level"].default_value = 0.08
    return m


def make_observatory_desk_mat(name="Mat_Observatory_Drafting_Table"):
    """Deep archival observatory slate-teal matte drafting desk with fine linen weave & warm falloff."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (740, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (400, 0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.16
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-740, 0)

    # Radial distance from map center to gently darken outer horizon edge (smooth HUD backdrop)
    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    vlen.location = (-460, 220)
    nt.links.new(tc.outputs["Object"], vlen.inputs[0])

    mr_rad = nt.nodes.new("ShaderNodeMapRange")
    mr_rad.location = (-220, 220)
    mr_rad.inputs["From Min"].default_value = 4.0
    mr_rad.inputs["From Max"].default_value = 22.0
    mr_rad.inputs["To Min"].default_value = 0.0
    mr_rad.inputs["To Max"].default_value = 1.0
    nt.links.new(vlen.outputs["Value"], mr_rad.inputs["Value"])

    # Subtle woven baize/linen drafting cloth grain
    n_weave = nt.nodes.new("ShaderNodeTexNoise")
    n_weave.location = (-460, -80)
    n_weave.inputs["Scale"].default_value = 38.0
    n_weave.inputs["Detail"].default_value = 10.0
    n_weave.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], n_weave.inputs["Vector"])

    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.location = (-460, -280)
    n_macro.inputs["Scale"].default_value = 1.6
    n_macro.inputs["Detail"].default_value = 5.0
    n_macro.inputs["Roughness"].default_value = 0.55
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    # Deep observatory slate-teal near plate -> richer midnight teal further out
    mix_rad = nt.nodes.new("ShaderNodeMix")
    mix_rad.data_type = "RGBA"
    mix_rad.location = (60, 180)
    mix_rad.inputs["A"].default_value = hex_to_linear("#183340")  # Jewel observatory slate-teal
    mix_rad.inputs["B"].default_value = hex_to_linear("#09161E")  # Deep midnight observatory rim
    nt.links.new(mr_rad.outputs["Result"], mix_rad.inputs["Factor"])

    # Subtle tonal mottling so desk feels tactile, never flat plastic
    mix_mot = nt.nodes.new("ShaderNodeMix")
    mix_mot.data_type = "RGBA"
    mix_mot.location = (220, 120)
    mix_mot.inputs["B"].default_value = hex_to_linear("#21414F")
    mr_m = nt.nodes.new("ShaderNodeMapRange")
    mr_m.location = (-120, -240)
    mr_m.inputs["From Min"].default_value = 0.3
    mr_m.inputs["From Max"].default_value = 0.75
    mr_m.inputs["To Min"].default_value = 0.0
    mr_m.inputs["To Max"].default_value = 0.22
    nt.links.new(n_macro.outputs["Fac"], mr_m.inputs["Value"])
    nt.links.new(mr_m.outputs["Result"], mix_mot.inputs["Factor"])
    nt.links.new(mix_rad.outputs["Result"], mix_mot.inputs["A"])
    nt.links.new(mix_mot.outputs["Result"], bsdf.inputs["Base Color"])

    # Roughness variation (matte drafting linen 0.78..0.92)
    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.location = (120, -80)
    mr_r.inputs["To Min"].default_value = 0.78
    mr_r.inputs["To Max"].default_value = 0.92
    nt.links.new(n_weave.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.location = (160, -240)
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.003
    nt.links.new(n_weave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def make_emissive_line_mat(name: str, color_hex: str, strength: float = 3.5, metallic: float = 0.4):
    """Clean luminous filament / sightline material driving EEVEE Compositor FOG_GLOW."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    col = hex_to_linear(color_hex)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = 0.25
    bsdf.inputs["Emission Color"].default_value = col
    bsdf.inputs["Emission Strength"].default_value = strength
    return m


def setup_world_environment(scene):
    """Deep calm observatory slate-teal zenith fading smoothly into warm-cool horizon mist."""
    world = bpy.data.worlds.new("Leda_Maui_Observatory_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (560, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (280, 0)
    bg.inputs["Strength"].default_value = 0.58
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-560, 0)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-340, 0)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.location = (-60, 0)
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear("#0D212C")
    e_mid = cr.elements.new(0.45)
    e_mid.color = hex_to_linear("#163544")
    cr.elements[1].position = 1.0
    cr.elements[1].color = hex_to_linear("#264B5D")
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])


# =============================================================================
# GEOMETRY PRIMITIVE HELPERS
# =============================================================================
def add_cylinder(name, radius, depth, mat, location=(0, 0, 0), rotation=(0, 0, 0), vertices=48, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_mesh(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def add_cone(name, r1, r2, depth, mat, location=(0, 0, 0), rotation=(0, 0, 0), vertices=48, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_mesh(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def add_sphere(name, radius, mat, location=(0, 0, 0), segments=40, rings=24, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=location)
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_mesh(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def add_torus(name, major_r, minor_r, mat, location=(0, 0, 0), rotation=(0, 0, 0), major_seg=96, minor_seg=20, parent=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    set_smooth_mesh(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def add_poly_curve(name, points, bevel_depth, mat, bevel_res=6, parent=None, use_fill_caps=True):
    c_data = bpy.data.curves.new(f"{name}_Curve", type="CURVE")
    c_data.dimensions = "3D"
    c_data.bevel_depth = bevel_depth
    c_data.bevel_resolution = bevel_res
    c_data.use_fill_caps = use_fill_caps
    c_data.bevel_factor_mapping_start = "SPLINE"
    c_data.bevel_factor_mapping_end = "SPLINE"

    sp = c_data.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        sp.points[i].co = (pt[0], pt[1], pt[2], 1.0)

    obj = bpy.data.objects.new(name, c_data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def add_dash_segment(name, p0: Vector, p1: Vector, radius: float, mat, parent=None, vertices=16):
    mid = (p0 + p1) * 0.5
    vec = p1 - p0
    length = vec.length
    if length < 1e-6:
        return None
    rot = vec.normalized().to_track_quat("Z", "Y").to_euler()
    return add_cylinder(name, radius=radius, depth=length, mat=mat, location=mid, rotation=rot, vertices=vertices, parent=parent)


# =============================================================================
# 1. REAL 1942 STEARNS MAUI 3D TERRAIN MESH (DIRECT FROM NUMPY DEM + MASK)
# =============================================================================
def smooth_box_2d(arr: np.ndarray, passes: int = 2) -> np.ndarray:
    """Fast 3x3 box smoothing in pure numpy for sleek coastline plinth bevels."""
    out = arr.astype(np.float32, copy=True)
    for _ in range(passes):
        p = np.pad(out, 1, mode="edge")
        out = (
            p[0:-2, 0:-2] + p[0:-2, 1:-1] + p[0:-2, 2:]
            + p[1:-1, 0:-2] + p[1:-1, 1:-1] + p[1:-1, 2:]
            + p[2:, 0:-2] + p[2:, 1:-1] + p[2:, 2:]
        ) / 9.0
    return out


def build_maui_1942_relief(mat_plate, mat_paper_edge, mat_brass_dark, mat_desk):
    """Construct crisp high-res UV-mapped 1942 Maui relief mesh + museum drafting table surround."""
    dem_full = np.load(str(DEM_PATH)).astype(np.float32)
    mask_full = np.load(str(PLINTH_PATH)).astype(np.float32)
    h_raw, w_raw = dem_full.shape

    # Locate exact Haleakala summit peak from full-res DEM
    peak_r, peak_c = np.unravel_index(np.argmax(dem_full), dem_full.shape)
    peak_r, peak_c = int(peak_r), int(peak_c)
    peak_km = float(dem_full[peak_r, peak_c])

    # Chamfer plinth coastline edge slightly so relief pops cleanly like a sculpted lithograph
    mask_smooth = smooth_box_2d(mask_full, passes=2)

    # Compute physical heightfield (1 Blender meter = 10 km, vertical exaggeration = Z_EXAG)
    z_full = (dem_full / 10.0) * Z_EXAG + mask_smooth * PLINTH_LIFT_M

    # Exact world coordinates of Haleakala Summit on full-res grid
    u_peak = peak_c / float(w_raw - 1)
    v_peak = 1.0 - peak_r / float(h_raw - 1)
    x_peak = (u_peak - 0.5) * MAP_W
    y_peak = (v_peak - 0.5) * MAP_H
    z_peak = float(z_full[peak_r, peak_c])

    print(
        f"[Maui 1942] DEM {dem_full.shape}, peak=(row={peak_r}, col={peak_c}), "
        f"elev={peak_km:.4f} km -> world=({x_peak:.4f}, {y_peak:.4f}, {z_peak:.4f}) m (Z_EXAG={Z_EXAG}x)"
    )

    # Subsample with exact border preservation (stride=2 -> 467x700)
    rows_idx = np.arange(0, h_raw, MESH_STRIDE)
    if rows_idx[-1] != h_raw - 1:
        rows_idx = np.append(rows_idx, h_raw - 1)
    cols_idx = np.arange(0, w_raw, MESH_STRIDE)
    if cols_idx[-1] != w_raw - 1:
        cols_idx = np.append(cols_idx, w_raw - 1)

    z_sub = z_full[np.ix_(rows_idx, cols_idx)]
    ny, nx = z_sub.shape

    # Coordinate grids: row 0 = North (+MAP_H/2, v=1), col 0 = West (-MAP_W/2, u=0)
    u_arr = cols_idx.astype(np.float32) / float(w_raw - 1)
    v_arr = 1.0 - (rows_idx.astype(np.float32) / float(h_raw - 1))
    x_arr = (u_arr - 0.5) * MAP_W
    y_arr = (v_arr - 0.5) * MAP_H

    xx, yy = np.meshgrid(x_arr, y_arr)  # (ny, nx)
    uu, vv = np.meshgrid(u_arr, v_arr)

    # Build Blender mesh super fast via foreach_set
    verts = np.stack([xx, yy, z_sub], axis=-1).reshape(-1, 3).astype(np.float32)
    uvs_vert = np.stack([uu, vv], axis=-1).reshape(-1, 2).astype(np.float32)

    # Quad indices: counter-clockwise when viewed from +Z so normals point +Z!
    # In our grid: r increases southward (-Y), c increases eastward (+X).
    # So (r+1, c) is SW, (r+1, c+1) is SE, (r, c+1) is NE, (r, c) is NW => CCW = [SW, SE, NE, NW]!
    r0 = np.arange(ny - 1, dtype=np.int32)[:, None]
    c0 = np.arange(nx - 1, dtype=np.int32)[None, :]
    v_nw = r0 * nx + c0
    v_ne = v_nw + 1
    v_sw = v_nw + nx
    v_se = v_sw + 1
    quads = np.stack([v_sw, v_se, v_ne, v_nw], axis=-1).reshape(-1, 4)

    n_verts = verts.shape[0]
    n_polys = quads.shape[0]
    n_loops = n_polys * 4

    mesh = bpy.data.meshes.new("Maui_1942_Relief_Mesh")
    mesh.vertices.add(n_verts)
    mesh.vertices.foreach_set("co", verts.ravel())

    mesh.loops.add(n_loops)
    loop_verts = quads.ravel()
    mesh.loops.foreach_set("vertex_index", loop_verts)

    mesh.polygons.add(n_polys)
    mesh.polygons.foreach_set("loop_start", np.arange(0, n_loops, 4, dtype=np.int32))
    mesh.polygons.foreach_set("loop_total", np.full(n_polys, 4, dtype=np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(n_polys, dtype=bool))

    uv_layer = mesh.uv_layers.new(name="UVMap")
    loop_uvs = uvs_vert[loop_verts].ravel()
    uv_layer.data.foreach_set("uv", loop_uvs)

    mesh.update(calc_edges=True)

    relief_obj = bpy.data.objects.new("Maui_1942_Relief", mesh)
    bpy.context.collection.objects.link(relief_obj)
    relief_obj.data.materials.append(mat_plate)

    # Sample exact terrain height at any (x, y) helper for stanchions & pin precision
    def sample_z(xq: float, yq: float) -> float:
        uq = clamp01(xq / MAP_W + 0.5)
        vq = clamp01(yq / MAP_H + 0.5)
        rq = (1.0 - vq) * (h_raw - 1)
        cq = uq * (w_raw - 1)
        ri = int(np.clip(round(rq), 0, h_raw - 1))
        ci = int(np.clip(round(cq), 0, w_raw - 1))
        return float(z_full[ri, ci])

    # Thick physical museum plate backing slab under z=0 so edges look like archival board
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, -0.022))
    slab = bpy.context.active_object
    slab.name = "Plate_Archival_Board"
    slab.scale = (MAP_W + 0.04, MAP_H + 0.04, 0.042)
    slab.data.materials.append(mat_paper_edge)

    # Fine antique-brass perimeter museum folio frame around the 1942 plate
    frame_t = 0.055
    frame_h = 0.048
    frame_z = -0.018
    for fname, loc, scl in [
        ("Plate_Frame_North", (0.0, MAP_H * 0.5 + frame_t * 0.5, frame_z), (MAP_W + frame_t * 2.0 + 0.04, frame_t, frame_h)),
        ("Plate_Frame_South", (0.0, -MAP_H * 0.5 - frame_t * 0.5, frame_z), (MAP_W + frame_t * 2.0 + 0.04, frame_t, frame_h)),
        ("Plate_Frame_East", (MAP_W * 0.5 + frame_t * 0.5, 0.0, frame_z), (frame_t, MAP_H + 0.04, frame_h)),
        ("Plate_Frame_West", (-MAP_W * 0.5 - frame_t * 0.5, 0.0, frame_z), (frame_t, MAP_H + 0.04, frame_h)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        fr = bpy.context.active_object
        fr.name = fname
        fr.scale = scl
        fr.data.materials.append(mat_brass_dark)

    # Vast seamless observatory drafting table (64m x 64m) — ZERO grey void at any camera angle!
    bpy.ops.mesh.primitive_plane_add(size=64.0, location=(0.0, 0.0, -0.044))
    desk = bpy.context.active_object
    desk.name = "Observatory_Drafting_Table"
    desk.data.materials.append(mat_desk)

    return relief_obj, Vector((x_peak, y_peak, z_peak)), sample_z


# =============================================================================
# 2. HALEAKALA SUMMIT MACHINED BRASS PIN + PULSING GLOWING RETICLE RINGS
# =============================================================================
def build_haleakala_pin(peak_pos: Vector, mat_brass, mat_brass_dark, mat_gold, mat_pin_glow, mat_reticle_glow):
    """Sculpted hammered-brass & gold summit map pin + 2 concentric pulsing glowing reticle rings."""
    pin_root = bpy.data.objects.new("Haleakala_Pin_Root", None)
    bpy.context.collection.objects.link(pin_root)
    pin_root.location = peak_pos.copy()

    # Tapered polished gold needle tip planting right onto Haleakala summit (z=0 -> 0.18m)
    add_cone("Pin_Needle", r1=0.0025, r2=0.022, depth=0.18, mat=mat_gold, location=(0, 0, 0.09), parent=pin_root)
    # Turned antique-brass stepped collar & fluted neck
    add_cylinder("Pin_Collar_Low", radius=0.036, depth=0.024, mat=mat_brass_dark, location=(0, 0, 0.19), parent=pin_root)
    add_cylinder("Pin_Shaft", radius=0.016, depth=0.11, mat=mat_brass, location=(0, 0, 0.255), parent=pin_root)
    add_cylinder("Pin_Collar_High", radius=0.044, depth=0.022, mat=mat_gold, location=(0, 0, 0.32), parent=pin_root)

    # Glowing golden compass-rose head orb + machined bezel ring + 4 cardinal gold finials
    head_z = 0.395
    add_sphere("Pin_Head_Glow_Orb", radius=0.062, mat=mat_pin_glow, location=(0, 0, head_z), segments=32, rings=20, parent=pin_root)
    add_torus("Pin_Head_Bezel", major_r=0.072, minor_r=0.011, mat=mat_gold, location=(0, 0, head_z), parent=pin_root)
    add_torus(
        "Pin_Head_Meridian",
        major_r=0.072,
        minor_r=0.008,
        mat=mat_brass,
        location=(0, 0, head_z),
        rotation=(0.0, math.pi * 0.5, 0.0),
        parent=pin_root,
    )
    for i, ang in enumerate([0.0, math.pi * 0.5, math.pi, 1.5 * math.pi]):
        fx = 0.092 * math.cos(ang)
        fy = 0.092 * math.sin(ang)
        rot = Vector((math.cos(ang), math.sin(ang), 0.0)).to_track_quat("Z", "Y").to_euler()
        add_cone(f"Pin_Finial_{i}", r1=0.011, r2=0.001, depth=0.042, mat=mat_gold, location=(fx, fy, head_z), rotation=rot, vertices=16, parent=pin_root)

    # Animate pin drop (f045..f085, easeOutBack crisp weighted arrival!)
    for f in range(1, TOTAL_FRAMES + 1):
        if f < 44:
            pin_root.location = (peak_pos.x, peak_pos.y, peak_pos.z + 3.4)
            pin_root.scale = (0.001, 0.001, 0.001)
            pin_root.rotation_euler = (0.0, 0.0, 0.0)
        elif f <= 85:
            t = (f - 45.0) / 40.0
            if t < 0.0:
                t = 0.0
            # Fast gravity drop then tiny machined settle bounce
            e = ease_out_back(t, overshoot=0.65)
            z_off = max(-0.012, 2.85 * (1.0 - e))
            pin_root.location = (peak_pos.x, peak_pos.y, peak_pos.z + z_off)
            sc = clamp01((f - 43.0) / 5.0)
            pin_root.scale = (sc, sc, sc)
            pin_root.rotation_euler = (0.0, 0.0, (1.0 - ease_out_cubic(t)) * math.radians(140.0))
        else:
            pin_root.location = peak_pos.copy()
            pin_root.scale = (1.0, 1.0, 1.0)
            # Slow regal compass-head breathing rotation
            pin_root.rotation_euler = (0.0, 0.0, math.radians((f - 85) * 0.35))

        pin_root.keyframe_insert(data_path="location", frame=f)
        pin_root.keyframe_insert(data_path="scale", frame=f)
        pin_root.keyframe_insert(data_path="rotation_euler", frame=f)

    # 2 Concentric glowing golden pulsing target reticle rings flush on Haleakala summit rim
    reticle_rings = []
    for idx, (r_maj, r_min, delay) in enumerate([(0.165, 0.011, 0), (0.310, 0.0085, 6)]):
        ring = add_torus(
            f"Summit_Reticle_Ring_{idx}",
            major_r=r_maj,
            minor_r=r_min,
            mat=mat_reticle_glow,
            location=(peak_pos.x, peak_pos.y, peak_pos.z + 0.018),
            major_seg=72,
            minor_seg=14,
        )
        reticle_rings.append((ring, delay))

    for f in range(1, TOTAL_FRAMES + 1):
        for idx, (ring, delay) in enumerate(reticle_rings):
            f_start = 74 + delay
            if f < f_start:
                s = 0.001
            elif f <= f_start + 20:
                s = ease_out_back((f - f_start) / 20.0, overshoot=1.1)
            else:
                phase = (f - (f_start + 20)) / 24.0
                pulse = 1.0 + (0.055 if idx == 0 else 0.08) * math.sin(phase * math.pi * 1.4 - idx * 0.9)
                s = pulse
            ring.scale = (s, s, 1.0)
            ring.keyframe_insert(data_path="scale", frame=f)

    return pin_root


# =============================================================================
# 3. MATHEMATICALLY EXACT SPHERICAL-ASTRONOMY DIURNAL SOLAR ARCS OVER HALEAKALA
# =============================================================================
def horizon_hour_angle_deg(lat_deg: float, decl_deg: float, horizon_alt_deg: float = APPARENT_HORIZON_ALT_DEG) -> float:
    """
    Exact horizon crossing half-day hour angle H0 (deg) including atmospheric refraction (-0.833 deg)
    and Haleakala 3,055m summit dip (~1.774 deg -> apparent horizon alt ~ -2.607 deg):
      cos(H0) = (sin(h0) - sin(phi)*sin(dec)) / (cos(phi)*cos(dec))
    """
    phi = math.radians(lat_deg)
    dec = math.radians(decl_deg)
    h0 = math.radians(horizon_alt_deg)
    cos_h0 = max(-1.0, min(1.0, (math.sin(h0) - math.sin(phi) * math.sin(dec)) / (math.cos(phi) * math.cos(dec))))
    return math.degrees(math.acos(cos_h0))


def diurnal_alt_az_deg(lat_deg: float, decl_deg: float, ha_deg: float):
    """Exact spherical-astronomy (alt_deg, az_deg) with az: 0=North (+Y), 90=East (+X), 180=South (-Y), 270=West (-X)."""
    phi = math.radians(lat_deg)
    dec = math.radians(decl_deg)
    H = math.radians(ha_deg)
    sin_alt = math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.cos(H)
    alt = math.asin(max(-1.0, min(1.0, sin_alt)))
    cos_alt = max(1e-7, math.cos(alt))
    sin_az = -math.cos(dec) * math.sin(H) / cos_alt
    cos_az = (math.sin(dec) - math.sin(phi) * sin_alt) / (math.cos(phi) * cos_alt)
    az = math.atan2(sin_az, cos_az)
    return math.degrees(alt), math.degrees(az) % 360.0


def diurnal_point(peak_pos: Vector, z_ring: float, radius: float, decl_deg: float, ha_deg: float) -> Vector:
    """
    Exact 3D spherical-astronomy diurnal sky-dome point over Haleakala Summit (phi = 20.7097 deg N):
      +X = East, -X = West, +Y = North, -Y = South, +Z = Zenith.
      ha_deg < 0: morning (East), ha_deg = 0: Solar Noon, ha_deg > 0: afternoon (West).
    """
    phi = math.radians(HALEAKALA_LAT_DEG)
    dec = math.radians(decl_deg)
    H = math.radians(ha_deg)
    sin_alt = math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.cos(H)
    alt = math.asin(max(-1.0, min(1.0, sin_alt)))
    cos_alt = max(1e-7, math.cos(alt))
    sin_az = -math.cos(dec) * math.sin(H) / cos_alt
    cos_az = (math.sin(dec) - math.sin(phi) * sin_alt) / (math.cos(phi) * cos_alt)
    az = math.atan2(sin_az, cos_az)
    x = peak_pos.x + radius * math.cos(alt) * math.sin(az)
    y = peak_pos.y + radius * math.cos(alt) * math.cos(az)
    z = z_ring + radius * math.sin(alt)
    return Vector((x, y, z))


def add_cardinal_label(letter: str, pos: Vector, mat_gold, parent=None, size: float = 0.16):
    """Sculpted 3D extruded brass cardinal letter (N/S/E/W) hovering cleanly beside compass ring."""
    txt_data = bpy.data.curves.new(f"Cardinal_{letter}_Font", type="FONT")
    txt_data.body = letter
    txt_data.size = size
    txt_data.extrude = 0.012
    txt_data.bevel_depth = 0.003
    txt_data.align_x = "CENTER"
    txt_data.align_y = "CENTER"
    obj = bpy.data.objects.new(f"Cardinal_{letter}", txt_data)
    bpy.context.collection.objects.link(obj)
    obj.location = pos
    # Tilt gently so letters read crisp from both high-angle and 3/4 oblique camera
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.data.materials.append(mat_gold)
    if parent is not None:
        obj.parent = parent
    return obj


def build_solar_dome(
    peak_pos: Vector,
    sample_z,
    mat_brass,
    mat_brass_dark,
    mat_gold,
    mat_june_glow,
    mat_june_aft_glow,
    mat_sun_plasma,
    mat_dec_glow,
    mat_sight_glow,
):
    """Build engraved brass horizon compass ring, true ENE->WNW June diurnal arc, Sun orb, sightlines & ESE->WSW Dec arc."""
    z_ring = peak_pos.z + 0.040
    dome_center = Vector((peak_pos.x, peak_pos.y, z_ring))

    # Compute & log exact astronomical horizon crossings (incl. -0.833 deg refraction + 3,055m summit dip) & Solar Noon
    june_h0 = horizon_hour_angle_deg(HALEAKALA_LAT_DEG, JUNE_DECL_DEG, APPARENT_HORIZON_ALT_DEG)
    dec_h0 = horizon_hour_angle_deg(HALEAKALA_LAT_DEG, DEC_DECL_DEG, APPARENT_HORIZON_ALT_DEG)

    j_sr_alt, j_sr_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, JUNE_DECL_DEG, -june_h0)
    j_nn_alt, j_nn_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, JUNE_DECL_DEG, 0.0)
    j_ss_alt, j_ss_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, JUNE_DECL_DEG, +june_h0)

    d_sr_alt, d_sr_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, DEC_DECL_DEG, -dec_h0)
    d_nn_alt, d_nn_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, DEC_DECL_DEG, 0.0)
    d_ss_alt, d_ss_az = diurnal_alt_az_deg(HALEAKALA_LAT_DEG, DEC_DECL_DEG, +dec_h0)

    print(
        f"[Astro Haleakala phi={HALEAKALA_LAT_DEG:.4f}N elev={HALEAKALA_ELEV_M:.0f}m h0={APPARENT_HORIZON_ALT_DEG:.3f}deg] "
        f"JUNE 21 (dec={JUNE_DECL_DEG:+.4f}): H0=+-{june_h0:.2f} deg | "
        f"Sunrise alt={j_sr_alt:.2f} az={j_sr_az:.2f} (ENE) | "
        f"Noon alt={j_nn_alt:.2f} az={j_nn_az:.2f} (N) | "
        f"Sunset alt={j_ss_alt:.2f} az={j_ss_az:.2f} (WNW)"
    )
    print(
        f"[Astro Haleakala phi={HALEAKALA_LAT_DEG:.4f}N elev={HALEAKALA_ELEV_M:.0f}m h0={APPARENT_HORIZON_ALT_DEG:.3f}deg] "
        f"DEC  21 (dec={DEC_DECL_DEG:+.4f}): H0=+-{dec_h0:.2f} deg | "
        f"Sunrise alt={d_sr_alt:.2f} az={d_sr_az:.2f} (ESE) | "
        f"Noon alt={d_nn_alt:.2f} az={d_nn_az:.2f} (S) | "
        f"Sunset alt={d_ss_alt:.2f} az={d_ss_az:.2f} (WSW)"
    )

    # Normal to the diurnal sky-dome plane (Earth's polar axis tilted phi above North +Y)
    phi_rad = math.radians(HALEAKALA_LAT_DEG)
    diurnal_plane_normal = Vector((0.0, math.cos(phi_rad), math.sin(phi_rad))).normalized()

    # --- A. ENGRAVED BRASS HORIZON COMPASS RING (r = 1.26m) ---
    compass_root = bpy.data.objects.new("Horizon_Compass_Root", None)
    bpy.context.collection.objects.link(compass_root)
    compass_root.location = dome_center.copy()

    # Double concentric machined brass bezel + subtle recessed glowing champagne hair-ring
    add_torus("Compass_Outer_Bezel", major_r=DOME_RADIUS + 0.032, minor_r=0.019, mat=mat_brass, parent=compass_root)
    add_torus("Compass_Inner_Bezel", major_r=DOME_RADIUS - 0.032, minor_r=0.014, mat=mat_brass_dark, parent=compass_root)
    add_torus("Compass_Glow_Hairline", major_r=DOME_RADIUS, minor_r=0.006, mat=mat_june_glow, parent=compass_root)

    # 72 engraved brass degree ticks (every 5 deg; medium every 15 deg; ornate cardinal pointers at N/E/S/W)
    for deg in range(0, 360, 5):
        ang = math.radians(deg)
        is_card = (deg % 90 == 0)
        is_med = (deg % 15 == 0)
        tlen = 0.135 if is_card else (0.075 if is_med else 0.038)
        twid = 0.019 if is_card else (0.011 if is_med else 0.006)
        r_mid = DOME_RADIUS + (0.04 if is_card else 0.0)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(r_mid * math.cos(ang), r_mid * math.sin(ang), 0.012))
        tk = bpy.context.active_object
        tk.name = f"Compass_Tick_{deg:03d}"
        tk.scale = (tlen, twid, 0.014 if is_card else 0.009)
        tk.rotation_euler = (0.0, 0.0, ang)
        tk.data.materials.append(mat_gold if is_card else mat_brass)
        tk.parent = compass_root

    # 4 slender antique-brass stanchion plumb pins anchoring the compass ring to the Maui terrain below
    for label, dx, dy in [("N", 0.0, DOME_RADIUS), ("S", 0.0, -DOME_RADIUS), ("E", DOME_RADIUS, 0.0), ("W", -DOME_RADIUS, 0.0)]:
        wx, wy = peak_pos.x + dx, peak_pos.y + dy
        zt = sample_z(wx, wy)
        drop_h = max(0.05, z_ring - zt)
        add_cylinder(
            f"Compass_Stanchion_{label}",
            radius=0.0075,
            depth=drop_h,
            mat=mat_brass_dark,
            location=(dx, dy, -drop_h * 0.5),
            vertices=16,
            parent=compass_root,
        )
        add_sphere(f"Compass_Foot_{label}", radius=0.018, mat=mat_gold, location=(dx, dy, -drop_h + 0.01), segments=16, rings=10, parent=compass_root)

    # 3D sculpted brass cardinal markers (N=+Y, S=-Y, E=+X, W=-X) — crisp gold on all 4 for E->W clarity!
    r_lbl = DOME_RADIUS + 0.195
    add_cardinal_label("N", Vector((0.0, r_lbl, 0.015)), mat_gold, parent=compass_root, size=0.170)
    add_cardinal_label("S", Vector((0.0, -r_lbl, 0.015)), mat_gold, parent=compass_root, size=0.170)
    add_cardinal_label("E", Vector((r_lbl, 0.0, 0.015)), mat_gold, parent=compass_root, size=0.165)
    add_cardinal_label("W", Vector((-r_lbl, 0.0, 0.015)), mat_gold, parent=compass_root, size=0.165)

    # Full S-to-N hairline antique-brass meridian guide hoop (0 -> 180 deg) with 15-deg graduation beads
    guide_pts = [
        (0.0, -DOME_RADIUS * math.cos(math.radians(a)), DOME_RADIUS * math.sin(math.radians(a)))
        for a in np.linspace(0.0, 180.0, 91)
    ]
    add_poly_curve("Meridian_Guide_Rail", guide_pts, bevel_depth=0.0065, mat=mat_brass_dark, parent=compass_root)
    for a in range(15, 180, 15):
        th = math.radians(a)
        add_sphere(
            f"Meridian_Grad_Bead_{a:03d}",
            radius=0.014 if a == 90 else 0.010,
            mat=mat_gold if a == 90 else mat_brass,
            location=(0.0, -DOME_RADIUS * math.cos(th), DOME_RADIUS * math.sin(th)),
            segments=14,
            rings=10,
            parent=compass_root,
        )

    # Full ENE -> 87.27 deg Overhead -> WNW delicate antique-brass diurnal guide wire (parented to compass_root!)
    # Makes the true East-to-West solar arch 100% unmistakable from the moment the brass instrument rises.
    zero_origin = Vector((0.0, 0.0, 0.0))
    june_full_local_pts = [
        tuple(diurnal_point(zero_origin, 0.0, DOME_RADIUS, JUNE_DECL_DEG, h))
        for h in np.linspace(-june_h0, +june_h0, 161)
    ]
    add_poly_curve("June_Diurnal_Guide_Wire", june_full_local_pts, bevel_depth=0.0072, mat=mat_brass, bevel_res=6, parent=compass_root)

    # Machined gold sunrise (ENE 64.8 deg) & sunset (WNW 295.2 deg) anchor nodes + hourly graduation beads
    for h_tag, h_val, rad, m_bead in [
        ("Sunrise_ENE", -june_h0, 0.022, mat_gold),
        ("Sunset_WNW", +june_h0, 0.020, mat_gold),
    ]:
        p_loc = diurnal_point(zero_origin, 0.0, DOME_RADIUS, JUNE_DECL_DEG, h_val)
        add_sphere(f"June_Node_{h_tag}", radius=rad, mat=m_bead, location=p_loc, segments=18, rings=12, parent=compass_root)
    for h_hr in range(-90, 91, 15):
        if h_hr == 0:
            continue
        p_loc = diurnal_point(zero_origin, 0.0, DOME_RADIUS, JUNE_DECL_DEG, float(h_hr))
        add_sphere(f"June_Hour_Bead_{h_hr:+04d}", radius=0.0105, mat=mat_gold, location=p_loc, segments=12, rings=8, parent=compass_root)

    # Animate compass ring, meridian guide & June ENE-to-WNW guide wire rising smoothly after pin impact (f076..f098)
    for f in range(1, TOTAL_FRAMES + 1):
        if f < 76:
            s = 0.001
            z_off = -0.08
        elif f <= 98:
            e = ease_out_cubic((f - 76.0) / 22.0)
            s = 0.001 + 0.999 * e
            z_off = -0.08 * (1.0 - e)
        else:
            s = 1.0
            z_off = 0.0
        compass_root.scale = (s, s, s)
        compass_root.location = (dome_center.x, dome_center.y, dome_center.z + z_off)
        compass_root.keyframe_insert(data_path="scale", frame=f)
        compass_root.keyframe_insert(data_path="location", frame=f)

    # --- B. HERO ANIMATED JUNE 21 DIURNAL ARC (EXACT ENE SUNRISE H=-99.43 -> SOLAR NOON H=0, 87.27 deg OVERHEAD!) ---
    june_morning_has = np.linspace(-june_h0, 0.0, 140)
    june_core_vecs = [diurnal_point(peak_pos, z_ring, DOME_RADIUS, JUNE_DECL_DEG, float(h)) for h in june_morning_has]
    june_core_pts = [tuple(p) for p in june_core_vecs]
    # Dual hammered-gold rails offset cleanly along +/- polar axis normal (exact parallel framing on the diurnal plane!)
    rail_offset = diurnal_plane_normal * 0.025
    june_rail_l_pts = [tuple(p - rail_offset) for p in june_core_vecs]
    june_rail_r_pts = [tuple(p + rail_offset) for p in june_core_vecs]

    june_core = add_poly_curve("June_87deg_Glow_Arc", june_core_pts, bevel_depth=0.021, mat=mat_june_glow, bevel_res=8)
    june_rail_l = add_poly_curve("June_87deg_Brass_Rail_L", june_rail_l_pts, bevel_depth=0.0095, mat=mat_gold, bevel_res=6)
    june_rail_r = add_poly_curve("June_87deg_Brass_Rail_R", june_rail_r_pts, bevel_depth=0.0095, mat=mat_gold, bevel_res=6)

    # Animate June hero arc sweeping cleanly from exact ENE sunrise up to 87.27 deg overhead Solar Noon (f088..f212)
    for f in range(1, TOTAL_FRAMES + 1):
        if f < 88:
            bf = 0.0
            vis = False
        elif f <= 212:
            bf = ease_in_out_sine((f - 88.0) / 124.0)
            vis = bf > 0.003
        else:
            bf = 1.0
            vis = True
        for obj in (june_core, june_rail_l, june_rail_r):
            obj.data.bevel_factor_end = max(0.001, bf)
            obj.data.keyframe_insert(data_path="bevel_factor_end", frame=f)
            obj.hide_render = not vis
            obj.hide_viewport = not vis
            obj.keyframe_insert(data_path="hide_render", frame=f)
            obj.keyframe_insert(data_path="hide_viewport", frame=f)

    # Subtle continued warm-gold glowing trail past Solar Noon toward exact WNW sunset (H = +6 deg -> +H0)
    june_aft_root = bpy.data.objects.new("June_Afternoon_Trail_Root", None)
    bpy.context.collection.objects.link(june_aft_root)
    n_aft_dashes = 11
    aft_start_h = 8.0
    aft_end_h = june_h0 - 2.0
    for i in range(n_aft_dashes):
        h0 = aft_start_h + (i / n_aft_dashes) * (aft_end_h - aft_start_h)
        h1 = h0 + 0.56 * ((aft_end_h - aft_start_h) / n_aft_dashes)
        p0 = diurnal_point(peak_pos, z_ring, DOME_RADIUS, JUNE_DECL_DEG, h0)
        p1 = diurnal_point(peak_pos, z_ring, DOME_RADIUS, JUNE_DECL_DEG, h1)
        add_dash_segment(f"June_Aft_Dash_{i:02d}", p0, p1, radius=0.0082, mat=mat_june_aft_glow, parent=june_aft_root)

    aft_children = list(june_aft_root.children)
    for f in range(1, TOTAL_FRAMES + 1):
        for idx_c, ch in enumerate(aft_children):
            f_on = 196.0 + idx_c * 3.0
            if f < f_on:
                vis = False
                sc_f = 0.001
            elif f <= f_on + 12.0:
                vis = True
                sc_f = ease_out_cubic((f - f_on) / 12.0)
            else:
                vis = True
                sc_f = 1.0
            ch.hide_render = not vis
            ch.hide_viewport = not vis
            ch.scale = (sc_f, sc_f, sc_f)
            ch.keyframe_insert(data_path="hide_render", frame=f)
            ch.keyframe_insert(data_path="hide_viewport", frame=f)
            ch.keyframe_insert(data_path="scale", frame=f)

    # --- C. RADIANT MINIATURE GLOWING GOLDEN SUN ORB CLIMBING FROM ENE SUNRISE TO 87.27 DEG OVERHEAD ---
    sun_root = bpy.data.objects.new("June_Sun_Orb_Root", None)
    bpy.context.collection.objects.link(sun_root)

    sun_r = 0.135
    add_sphere("June_Sun_Plasma_Core", radius=sun_r, mat=mat_sun_plasma, segments=40, rings=24, parent=sun_root)
    # Heirloom hammered-gold gimbal ring & 8 delicate solar corona spikes (framed facing SE-ESE camera!)
    sun_gimbal = bpy.data.objects.new("June_Sun_Gimbal_Pivot", None)
    bpy.context.collection.objects.link(sun_gimbal)
    sun_gimbal.parent = sun_root
    # Yaw -32 deg so the corona ring & spikes present a crisp silhouette halo from our hero SE-ESE camera
    sun_gimbal.rotation_euler = (0.0, 0.0, math.radians(-32.0))

    add_torus(
        "June_Sun_Gimbal_Ring",
        major_r=sun_r * 1.24,
        minor_r=0.011,
        mat=mat_gold,
        rotation=(0.0, math.pi * 0.5, 0.0),
        parent=sun_gimbal,
    )
    for k in range(8):
        ang = k * (math.pi / 4.0)
        dy = (sun_r * 1.48) * math.cos(ang)
        dz = (sun_r * 1.48) * math.sin(ang)
        rot = Vector((0.0, math.cos(ang), math.sin(ang))).to_track_quat("Z", "X").to_euler()
        add_cone(
            f"June_Sun_Ray_{k}",
            r1=0.016,
            r2=0.001,
            depth=0.085,
            mat=mat_gold,
            location=(0.0, dy, dz),
            rotation=rot,
            vertices=12,
            parent=sun_gimbal,
        )

    # Dynamic warm golden POINT light riding inside the climbing June Sun orb
    sun_pt_ld = bpy.data.lights.new("June_Sun_Orb_Light", type="POINT")
    sun_pt_ld.color = hex_to_linear("#FFD77A")[:3]
    sun_pt_ld.shadow_soft_size = 0.16
    sun_pt_obj = bpy.data.objects.new("June_Sun_Orb_Light", sun_pt_ld)
    bpy.context.collection.objects.link(sun_pt_obj)
    sun_pt_obj.parent = sun_root

    sun_start_ha = -96.0  # Just clearing exact ENE horizon (H0 = -99.43 deg)
    for f in range(1, TOTAL_FRAMES + 1):
        if f < 86:
            ha_deg = sun_start_ha
            sc = 0.001
            p_energy = 0.0
        elif f <= 212:
            u = ease_in_out_sine((f - 88.0) / 124.0) if f >= 88 else 0.0
            ha_deg = sun_start_ha + (0.0 - sun_start_ha) * u
            sc = ease_out_back(clamp01((f - 86.0) / 14.0), overshoot=1.15)
            p_energy = 58.0 * clamp01((f - 86.0) / 18.0)
        else:
            ha_deg = 0.0  # Exact Solar Noon peak: alt = 87.27 deg N!
            pulse = 1.0 + 0.030 * math.sin((f - 212) * 0.14)
            sc = pulse
            p_energy = 62.0 + 6.0 * math.sin((f - 212) * 0.14)

        pos = diurnal_point(peak_pos, z_ring, DOME_RADIUS, JUNE_DECL_DEG, ha_deg)
        sun_root.location = pos
        sun_root.scale = (sc, sc, sc)
        # Gentle spin of the corona gimbal around its local X normal so rays glint cinematically
        sun_gimbal.rotation_euler = (math.radians((f - 86) * 0.75), 0.0, math.radians(-32.0))
        sun_pt_ld.energy = p_energy

        sun_root.keyframe_insert(data_path="location", frame=f)
        sun_root.keyframe_insert(data_path="scale", frame=f)
        sun_gimbal.keyframe_insert(data_path="rotation_euler", frame=f)
        sun_pt_ld.keyframe_insert(data_path="energy", frame=f)

    # --- D. CRISP GLOWING 3D DASHED VERTICAL/ELEVATION SIGHTLINE (JUNE 87.27 DEG NOON SUN -> SUMMIT PIN) ---
    june_peak_pt = diurnal_point(peak_pos, z_ring, DOME_RADIUS, JUNE_DECL_DEG, 0.0)
    pin_target_pt = Vector((peak_pos.x, peak_pos.y, peak_pos.z + 0.45))

    n_dashes = 13
    june_dashes = []
    for i in range(n_dashes):
        # Leave clean margin near Sun orb and near pin head
        t0 = 0.11 + (i / n_dashes) * 0.85
        t1 = t0 + (0.56 / n_dashes) * 0.85
        p0 = june_peak_pt.lerp(pin_target_pt, t0)
        p1 = june_peak_pt.lerp(pin_target_pt, t1)
        seg = add_dash_segment(f"June_Sightline_Dash_{i:02d}", p0, p1, radius=0.011, mat=mat_sight_glow)
        if seg is not None:
            june_dashes.append((i, seg))

    # Cascade dashes straight down from the 87.27 deg June Sun to Haleakala Summit (f176..f222)
    for f in range(1, TOTAL_FRAMES + 1):
        for i, seg in june_dashes:
            f_on = 176 + i * 2.8
            if f < f_on:
                s = 0.001
                vis = False
            elif f <= f_on + 8:
                s = ease_out_cubic((f - f_on) / 8.0)
                vis = True
            else:
                s = 1.0
                vis = True
            seg.scale = (s, s, s)
            seg.hide_render = not vis
            seg.hide_viewport = not vis
            seg.keyframe_insert(data_path="scale", frame=f)
            seg.keyframe_insert(data_path="hide_render", frame=f)
            seg.keyframe_insert(data_path="hide_viewport", frame=f)

    # --- E. EXACT DECEMBER 21 DIURNAL COMPARISON ARC (ESE 115.2 -> 45.85 DEG S NOON -> WSW 244.8) ---
    dec_root = bpy.data.objects.new("Dec_45_9_Comparison_Root", None)
    bpy.context.collection.objects.link(dec_root)

    # Full exact Dec 21 diurnal dashed arch across the southern sky dome (both morning ESE->Noon & afternoon Noon->WSW!)
    # Morning dashes (ESE sunrise -> just before Noon reticle) and afternoon dashes (just after Noon reticle -> WSW sunset)
    n_dec_half = 9
    dec_noon_gap_ha = 7.0
    for side_tag, h_start, h_end in [
        ("AM", -dec_h0 + 2.0, -dec_noon_gap_ha),
        ("PM", +dec_noon_gap_ha, +dec_h0 - 2.0),
    ]:
        span = h_end - h_start
        for i in range(n_dec_half):
            h0 = h_start + (i / n_dec_half) * span
            h1 = h0 + 0.48 * (span / n_dec_half)
            p0 = diurnal_point(peak_pos, z_ring, DOME_RADIUS, DEC_DECL_DEG, h0)
            p1 = diurnal_point(peak_pos, z_ring, DOME_RADIUS, DEC_DECL_DEG, h1)
            add_dash_segment(f"Dec_Arc_{side_tag}_{i:02d}", p0, p1, radius=0.0095, mat=mat_dec_glow, parent=dec_root)

    # Cool sky-teal horizon anchor pips at exact Dec 21 ESE sunrise (115.2 deg) & WSW sunset (244.8 deg)
    for h_tag, h_val in [("ESE", -dec_h0), ("WSW", +dec_h0)]:
        p_hor = diurnal_point(peak_pos, z_ring, DOME_RADIUS, DEC_DECL_DEG, h_val)
        add_sphere(f"Dec_Horizon_Pip_{h_tag}", radius=0.022, mat=mat_dec_glow, location=p_hor, segments=16, rings=10, parent=dec_root)

    # Glowing cool sky-teal December Solstice Noon reticle ring at exact 45.85 deg S (H = 0 deg)
    dec_sun_pt = diurnal_point(peak_pos, z_ring, DOME_RADIUS, DEC_DECL_DEG, 0.0)
    add_torus(
        "Dec_Sun_Marker_Ring",
        major_r=0.076,
        minor_r=0.011,
        mat=mat_dec_glow,
        location=dec_sun_pt,
        rotation=(0.0, math.pi * 0.5, math.radians(-32.0)),
        parent=dec_root,
    )
    add_sphere("Dec_Sun_Marker_Core", radius=0.034, mat=mat_dec_glow, location=dec_sun_pt, segments=20, rings=14, parent=dec_root)

    # Dashed cooler sightline chord from Dec 45.85 deg S Noon marker down to Haleakala Summit Pin
    n_dec_chord = 10
    for i in range(n_dec_chord):
        t0 = 0.09 + (i / n_dec_chord) * 0.84
        t1 = t0 + (0.52 / n_dec_chord) * 0.84
        p0 = dec_sun_pt.lerp(pin_target_pt, t0)
        p1 = dec_sun_pt.lerp(pin_target_pt, t1)
        add_dash_segment(f"Dec_Chord_Dash_{i:02d}", p0, p1, radius=0.0085, mat=mat_dec_glow, parent=dec_root)

    # Gently reveal the full December 21 diurnal comparison arch during f182..f232
    dec_children = list(dec_root.children)
    for f in range(1, TOTAL_FRAMES + 1):
        if f < 182:
            vis = False
            sc_f = 0.001
        elif f <= 232:
            vis = True
            sc_f = ease_out_cubic((f - 182.0) / 50.0)
        else:
            vis = True
            sc_f = 1.0
        for ch in dec_children:
            ch.hide_render = not vis
            ch.hide_viewport = not vis
            ch.keyframe_insert(data_path="hide_render", frame=f)
            ch.keyframe_insert(data_path="hide_viewport", frame=f)
            # Subtle per-child thickness pop without disturbing world coordinates
            ch.scale = (sc_f, sc_f, sc_f)
            ch.keyframe_insert(data_path="scale", frame=f)

    return compass_root, sun_root


# =============================================================================
# 4. STUDIO RAKING LIGHTING RIG (WARM SUNLIGHT + SOFT SKY + BRASS RIM)
# =============================================================================
def build_lighting_rig(peak_pos: Vector):
    """Authentic 1942 relief raking sunlight (az=312 deg WNW, elev=24 deg) + soft sky & brass rim."""
    # Primary raking Sun light matching blend_scene_cfg.json (azimuth 312 deg = from WNW, elevation 24 deg)
    az_rad = math.radians(312.0)
    el_rad = math.radians(24.0)
    # Vector pointing FROM origin TOWARD the Sun (az=0 is +Y North, az=90 is +X East)
    sun_from = Vector((
        math.cos(el_rad) * math.sin(az_rad),
        math.cos(el_rad) * math.cos(az_rad),
        math.sin(el_rad),
    )).normalized()
    sun_dir = -sun_from  # Ray direction shining onto Maui relief

    sun_ld = bpy.data.lights.new("Maui_Raking_Sun", type="SUN")
    sun_ld.energy = 3.15
    sun_ld.color = (1.0, 0.90, 0.74)
    sun_ld.angle = math.radians(4.6)
    sun_obj = bpy.data.objects.new("Maui_Raking_Sun", sun_ld)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.location = sun_from * 15.0
    sun_obj.rotation_euler = sun_dir.to_track_quat("-Z", "Y").to_euler()

    # Soft overhead-NE cool-sky fill so crater & valley shadows keep rich vintage legibility
    fill_ld = bpy.data.lights.new("Observatory_Sky_Fill", type="AREA")
    fill_ld.energy = 260.0
    fill_ld.color = hex_to_linear("#A6C4DB")[:3]
    fill_ld.size = 12.0
    fill_obj = bpy.data.objects.new("Observatory_Sky_Fill", fill_ld)
    bpy.context.collection.objects.link(fill_obj)
    fill_obj.location = (peak_pos.x + 3.5, peak_pos.y + 4.0, 9.5)
    fill_obj.rotation_euler = (peak_pos - fill_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Warm gold observatory rim light from SSW catching brass compass ticks & summit pin bevels
    rim_ld = bpy.data.lights.new("Brass_Spec_Rim", type="AREA")
    rim_ld.energy = 115.0
    rim_ld.color = hex_to_linear("#FFDF9E")[:3]
    rim_ld.size = 3.2
    rim_obj = bpy.data.objects.new("Brass_Spec_Rim", rim_ld)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = (peak_pos.x + 3.2, peak_pos.y - 3.6, 3.8)
    rim_obj.rotation_euler = (Vector((peak_pos.x, peak_pos.y, peak_pos.z + 0.7)) - rim_obj.location).to_track_quat("-Z", "Y").to_euler()


# =============================================================================
# 5. CINEMATIC PORTRAIT CAMERA CHOREOGRAPHY (9:16 SAFE ZONES!)
# =============================================================================
def build_camera(scene, peak_pos: Vector):
    """
    2-stage smooth continuous portrait camera choreography (1080x1920):
      - f001..f088: High near-overhead view framing full 1942 Stearns Maui Geologic Map
                    (West Maui + Isthmus + East Maui), smoothly gliding down into Haleakala
                    Crater right as the brass summit pin drops!
      - f089..f272: Hero 3/4 oblique orbit from SSE -> ESE (pitch 34-40 deg, never flat grazing!)
                    so the viewer sees BOTH crisp 1942 Haleakala Crater geology underneath AND
                    the towering 87.2 deg glowing June Noon Sun arc rising cleanly in the hero
                    middle window (top y=0..330 and bottom y=1420..1620 uncluttered!).
    """
    cam_data = bpy.data.cameras.new("Maui_Relief_Cam")
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 36.0
    cam_data.clip_start = 0.08
    cam_data.clip_end = 150.0
    cam = bpy.data.objects.new("Maui_Relief_Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    # Key camera states (spherical orbit around drifting target: az from +X East toward -Y South, pitch above XY)
    # State 0 (f001): High near-overhead framing full Maui island cleanly in middle of 9:16 frame
    tgt_0 = Vector((0.02, 0.28, 0.22))
    dist_0 = 13.05
    az_0 = math.radians(-90.0)    # Pure North-up upright readable 1942 map plate!
    pitch_0 = math.radians(74.0)
    lens_0 = 35.0

    # State 1 (f090): Glided into Haleakala Crater as pin lands & brass compass ring appears
    tgt_1 = Vector((peak_pos.x, peak_pos.y - 0.04, peak_pos.z + 0.18))
    dist_1 = 6.15
    az_1 = math.radians(-58.0)    # SSE looking NNW across Haleakala Crater toward Isthmus/West Maui
    pitch_1 = math.radians(43.0)
    lens_1 = 41.0

    # State 2 (f272): Hero 3/4 SE-ESE oblique viewing BOTH true diurnal arcs with crisp 3D depth separation:
    # Tall June ENE->87.27 deg Overhead->WNW arch towers over Haleakala while low cool-teal Dec ESE->45.85 deg S->WSW
    # arch hugs the southern dome 41.4 deg lower! Unclipped inside 1080px width & clean top/bottom safe zones.
    tgt_2 = Vector((peak_pos.x, peak_pos.y - 0.06, peak_pos.z + 0.56))
    dist_2 = 6.30
    az_2 = math.radians(-32.0)    # SE-ESE: ENE sunrise cleanly screen-right, Dec southern arch clearly screen-left!
    pitch_2 = math.radians(33.0)
    lens_2 = 41.0

    def sample_cam(f: int):
        # Smoothly blend State 0 -> State 1 over f001..f100, and State 1 -> State 2 over f078..f272
        # Overlapping S-curves eliminate any velocity corner at the transition!
        u1 = ease_in_out_cubic((f - 1.0) / 96.0)
        u2 = ease_in_out_sine((f - 78.0) / float(TOTAL_FRAMES - 78))

        tgt_a = tgt_0.lerp(tgt_1, u1)
        tgt = tgt_a.lerp(tgt_2, u2)

        dist_a = dist_0 + (dist_1 - dist_0) * u1
        dist = dist_a + (dist_2 - dist_a) * u2

        az_a = az_0 + (az_1 - az_0) * u1
        az = az_a + (az_2 - az_a) * u2

        pitch_a = pitch_0 + (pitch_1 - pitch_0) * u1
        pitch = pitch_a + (pitch_2 - pitch_a) * u2

        lens_a = lens_0 + (lens_1 - lens_0) * u1
        lens = lens_a + (lens_2 - lens_a) * u2

        # Compute world camera location from spherical coordinates around tgt
        horiz = dist * math.cos(pitch)
        loc = Vector((
            tgt.x + horiz * math.cos(az),
            tgt.y + horiz * math.sin(az),
            tgt.z + dist * math.sin(pitch),
        ))
        return loc, tgt, lens

    for f in range(1, TOTAL_FRAMES + 1):
        loc, tgt, lens_mm = sample_cam(f)
        # Subtle museum macro depth-of-field (f/8 keeps entire 1942 map plate razor sharp!)
        aim_camera(cam, loc, tgt, lens_mm=lens_mm, dof_fstop=8.0)
        cam.keyframe_insert(data_path="location", frame=f)
        cam.keyframe_insert(data_path="rotation_euler", frame=f)
        cam.data.keyframe_insert(data_path="lens", frame=f)
        cam.data.dof.keyframe_insert(data_path="focus_distance", frame=f)

    return cam


# =============================================================================
# MAIN SCENE BUILD & RENDER ENTRYPOINT
# =============================================================================
def build_scene(samples: int = 28):
    clear_scene()
    scene = bpy.context.scene
    configure_eevee_studio_scene(scene, width=WIDTH, height=HEIGHT, fps=FPS, samples=samples)
    # Mandatory Leda Studio Compositor: crisp FOG_GLOW Bloom + tasteful 0.0055 Chromatic Aberration
    setup_studio_compositor(
        scene,
        bloom_threshold=1.10,
        bloom_mix=-0.34,
        bloom_size=7,
        chromatic_aberration=0.0055,
        lens_distort=-0.004,
    )
    scene.frame_start = 1
    scene.frame_end = TOTAL_FRAMES

    setup_world_environment(scene)

    # Pick lossless restored 1942 plate PNG if present, fallback to JPG
    albedo_path = ALBEDO_PNG_PATH if ALBEDO_PNG_PATH.exists() else ALBEDO_JPG_PATH
    print(f"[Maui 1942] Using archival plate albedo: {albedo_path}")

    # Mandatory PBR imperfect materials
    mat_plate = make_maui_1942_plate_mat(albedo_path)
    mat_paper_edge = make_paper_edge_mat()
    mat_desk = make_observatory_desk_mat()
    mat_brass = make_imperfect_brass_mat("Mat_Maui_Brass", base_hex="#DFBD6F", patina_hex="#7A5D2C", rough_min=0.18, rough_max=0.38)
    mat_brass_dark = make_imperfect_brass_mat("Mat_Maui_Brass_Dark", base_hex="#9A783C", patina_hex="#422F16", rough_min=0.34, rough_max=0.54)
    mat_gold = make_hammered_gold_mat("Mat_Maui_Hammered_Gold", base_hex="#F4D072", patina_hex="#9F742C")
    mat_sun_plasma = make_solar_glow_mat("Mat_June_Sun_Plasma", core_hex="#FFF1BA", edge_hex="#E88228", strength=7.8)
    mat_june_glow = make_arc_glow_mat("Mat_June_Arc_Glow", color_hex="#FFDE78", strength=4.8)
    mat_june_aft_glow = make_emissive_line_mat("Mat_June_Afternoon_Glow", color_hex="#F2C86A", strength=1.8, metallic=0.45)
    mat_pin_glow = make_solar_glow_mat("Mat_Pin_Head_Glow", core_hex="#FFF0B8", edge_hex="#E89E3E", strength=6.0)
    mat_reticle_glow = make_emissive_line_mat("Mat_Reticle_Glow", color_hex="#FFDC73", strength=4.4, metallic=0.6)
    mat_sight_glow = make_emissive_line_mat("Mat_Sightline_Glow", color_hex="#FFE796", strength=4.2, metallic=0.3)
    mat_dec_glow = make_emissive_line_mat("Mat_Dec_Comparison_Glow", color_hex="#7FE0F5", strength=2.8, metallic=0.2)

    # Build scene assemblies
    _, peak_pos, sample_z = build_maui_1942_relief(mat_plate, mat_paper_edge, mat_brass_dark, mat_desk)
    build_haleakala_pin(peak_pos, mat_brass, mat_brass_dark, mat_gold, mat_pin_glow, mat_reticle_glow)
    build_solar_dome(
        peak_pos,
        sample_z,
        mat_brass,
        mat_brass_dark,
        mat_gold,
        mat_june_glow,
        mat_june_aft_glow,
        mat_sun_plasma,
        mat_dec_glow,
        mat_sight_glow,
    )
    build_lighting_rig(peak_pos)
    build_camera(scene, peak_pos)

    return scene


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Render 1942 Stearns Maui Geologic Relief + 87.2 deg Solar Arc")
    parser.add_argument("--preview-only", action="store_true", help="Render preview QA frames (f001, f136, f240)")
    parser.add_argument("--samples", type=int, default=28, help="EEVEE Next render samples")
    parser.add_argument("--start-frame", type=int, default=1)
    parser.add_argument("--end-frame", type=int, default=TOTAL_FRAMES)
    args = parser.parse_args(argv)

    t0 = time.time()
    scene = build_scene(samples=args.samples)
    print(f"[Maui 1942] Scene built in {time.time() - t0:.2f}s (samples={args.samples})")

    if args.preview_only:
        preview_frames = [1, 136, 240]
        for pf in preview_frames:
            t_pf = time.time()
            scene.frame_set(pf)
            out_png = SCRIPT_DIR / f"preview_b03a_f{pf:03d}.png"
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            print(f"[Preview] Rendered {out_png.name} in {time.time() - t_pf:.2f}s")
        return

    frames_dir = SCRIPT_DIR / "frames_b03a"
    frames_dir.mkdir(parents=True, exist_ok=True)
    scene.frame_start = args.start_frame
    scene.frame_end = args.end_frame
    scene.render.filepath = str(frames_dir / "frame_")
    t_ren = time.time()
    bpy.ops.render.render(animation=True)
    print(f"[Full Render] Rendered frames {args.start_frame}..{args.end_frame} in {time.time() - t_ren:.2f}s")


if __name__ == "__main__":
    main()
