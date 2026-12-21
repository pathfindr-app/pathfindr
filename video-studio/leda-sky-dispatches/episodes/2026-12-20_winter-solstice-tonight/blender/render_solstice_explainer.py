"""
Leda Sky Dispatches — Dispatch #01 Beat b02_tilt_meaning (V7 "100% Astronomically Ironclad")
=============================================================================
Mathematically & Astronomically Exact 3D Blender 4.2.3 LTS EEVEE Next Explainer:
  "Earth tilts twenty-three point four degrees on its axis. On December
   twenty-first at ten fifty Hawaii time, the Northern Hemisphere leans
   farthest away from the Sun."

V7 Astronomical Precision & Framing Upgrades (verified against 2026-12-21T20:50:00Z):
  1. Exact 10:50 AM HST solar hour angle for Haleakala, Maui (-156.2533 W vs
     subsolar longitude -132.93 W => hour angle -23.32 deg, Sun 40.35 deg alt SSE):
     glowing Hawaiian Islands + 3D hammered-gold Maui pin hold prominently in
     bright mid-morning sunlight (NOT on the dawn terminator!).
  2. Smooth +210 deg CCW (West-to-East) easeOutCubic planetary spin (f=1..136) ->
     clean intentional STOP / PAUSE (f=136..272 with subtle 2 deg life-drift)
     presenting sunlit Hawaii + Pacific prominently while the North Pole leans
     unmistakably away (-23.439 deg) from the Sun on +X.
  3. Subtle +X/-Y orbital camera arc keeping tilted Earth, all 4 animated 3D dashed
     sightlines, mechanical brass museum pedestal, and full radiant Sun orb + corona
     cleanly framed inside 9:16 portrait margins with uncluttered top/bottom safe zones.

Timing & Output:
  - Beat b02_tilt_meaning = 11.200s (7.900s -> 19.100s in audio/word_timestamps.json).
  - TOTAL_FRAMES = 272 (11.333s @ 24 fps) so compositor never runs short.
  - Mandatory Blender 4.2 EEVEE Next + AgX - Medium High Contrast + Compositor
    FOG_GLOW Bloom + 0.0055 Chromatic Aberration via blender_lookdev_kit.py.

Usage:
  Preview key frames (f001, f136, f210):
    blender.exe -b --python render_solstice_explainer.py -- --preview-only
  Full 272-frame 24fps 9:16 render:
    blender.exe -b --python render_solstice_explainer.py -- --samples 28
"""

import argparse
import json
import math
import sys
import time
from pathlib import Path

import bpy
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
    make_archival_earth_mat,
    make_basalt_stone_mat,
    make_hammered_gold_mat,
    make_imperfect_brass_mat,
    make_solar_glow_mat,
    setup_studio_compositor,
)

def _load_solstice_truth():
    """Load exact VSOP87B solstice constants dynamically from truth_receipt.json / dispatch.json."""
    ep_dir = SCRIPT_DIR.parent
    defaults = {
        "axial_tilt_deg": 23.437649,
        "haleakala_lat_deg": 20.7097,
        "haleakala_lon_deg": -156.2533,
        "subsolar_lon_deg": -132.9913,
        "maui_hour_angle_deg": -23.262,
        "maui_solar_alt_deg": 40.375,
        "solstice_utc_iso": "2026-12-21T20:50:12.740Z",
    }
    dispatch_path = ep_dir / "dispatch.json"
    if dispatch_path.exists():
        try:
            d = json.loads(dispatch_path.read_text(encoding="utf-8"))
            ref = d.get("observer_reference") or {}
            if ref.get("lat_deg") is not None:
                defaults["haleakala_lat_deg"] = float(ref["lat_deg"])
            if ref.get("lon_deg") is not None:
                defaults["haleakala_lon_deg"] = float(ref["lon_deg"])
        except Exception:
            pass
    truth_path = ep_dir / "truth_receipt.json"
    if truth_path.exists():
        try:
            tr = json.loads(truth_path.read_text(encoding="utf-8"))
            ws = tr.get("winterSolstice2026") or {}
            if ws.get("trueObliquityDeg") is not None:
                defaults["axial_tilt_deg"] = float(ws["trueObliquityDeg"])
            if ws.get("subsolarLonDeg") is not None:
                defaults["subsolar_lon_deg"] = float(ws["subsolarLonDeg"])
            if ws.get("exactUtcIso"):
                defaults["solstice_utc_iso"] = str(ws["exactUtcIso"])
            hal = ws.get("haleakalaAtSolstice") or {}
            if hal.get("latDeg") is not None:
                defaults["haleakala_lat_deg"] = float(hal["latDeg"])
            if hal.get("lonDeg") is not None:
                defaults["haleakala_lon_deg"] = float(hal["lonDeg"])
            if hal.get("hourAngleDeg") is not None:
                defaults["maui_hour_angle_deg"] = float(hal["hourAngleDeg"])
            if hal.get("solarAltDeg") is not None:
                defaults["maui_solar_alt_deg"] = float(hal["solarAltDeg"])
        except Exception:
            pass
    return defaults


_TRUTH = _load_solstice_truth()

# Astronomical & Timing Constants (dynamically synced to truth_receipt.json / VSOP87B)
AXIAL_TILT_DEG = _TRUTH["axial_tilt_deg"]
AXIAL_TILT_RAD = math.radians(AXIAL_TILT_DEG)
HALEAKALA_LAT_DEG = _TRUTH["haleakala_lat_deg"]
HALEAKALA_LON_DEG = _TRUTH["haleakala_lon_deg"]
SUBSOLAR_LON_DEG = _TRUTH["subsolar_lon_deg"]
MAUI_SOLSTICE_HOUR_ANGLE_DEG = _TRUTH["maui_hour_angle_deg"]
MAUI_SOLSTICE_ALT_DEG = _TRUTH["maui_solar_alt_deg"]

FPS = 24
TOTAL_FRAMES = 272  # 11.333s @ 24fps (beat b02_tilt_meaning = 11.200s)
STOP_FRAME = 136    # Clean intentional stop / pause begins at f=136 (~5.67s)
WIDTH = 1080
HEIGHT = 1920

# Scene spatial coordinates (portrait 9:16 optimized, keeping y=0..320 and y=1420..1620 clean!)
ECLIPTIC_Z = 0.24
EARTH_CENTER = Vector((-0.52, 0.0, ECLIPTIC_Z))
EARTH_RADIUS = 1.06
SUN_CENTER = Vector((2.00, 0.06, ECLIPTIC_Z))
SUN_RADIUS = 0.52
PLINTH_TOP_Z = -1.78


def ease_in_out_sine(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return -0.5 * (math.cos(math.pi * t) - 1.0)


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def latlon_to_local_vec(lat_deg: float, lon_deg: float, radius: float = 1.0) -> Vector:
    """
    Exact Blender primitive_uv_sphere_add local coordinate convention:
      u = (lon + 180) / 360  -> lon = -180 at (-1,0,0), lon = -90 at (0,-1,0), lon = 0 at (+1,0,0)
      v = (lat + 90)  / 180  -> lat = +90 at (0,0,+1), lat = -90 at (0,0,-1)
    """
    lat_r = math.radians(lat_deg)
    lon_r = math.radians(lon_deg)
    return Vector((
        radius * math.cos(lat_r) * math.cos(lon_r),
        radius * math.cos(lat_r) * math.sin(lon_r),
        radius * math.sin(lat_r),
    ))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(obj):
    if obj.type == "MESH" and obj.data:
        for poly in obj.data.polygons:
            poly.use_smooth = True


def make_observatory_world(scene):
    """Rich dark teal-charcoal observatory twilight with subtle sunward (+X) warm horizon glow."""
    world = bpy.data.worlds.new("Observatory_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (900, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (650, 0)
    bg.inputs["Strength"].default_value = 1.06

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-700, 0)

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-480, 120)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    # Vertical twilight gradient (#0D2630 zenith -> #214351 warm slate horizon)
    mr_z = nt.nodes.new("ShaderNodeMapRange")
    mr_z.location = (-260, 220)
    mr_z.inputs["From Min"].default_value = -0.25
    mr_z.inputs["From Max"].default_value = 0.65
    mr_z.inputs["To Min"].default_value = 1.0
    mr_z.inputs["To Max"].default_value = 0.0
    nt.links.new(sep.outputs["Z"], mr_z.inputs["Value"])

    mix_vert = nt.nodes.new("ShaderNodeMix")
    mix_vert.data_type = "RGBA"
    mix_vert.location = (-20, 220)
    mix_vert.inputs["A"].default_value = hex_to_linear("#0D2630")
    mix_vert.inputs["B"].default_value = hex_to_linear("#224554")
    nt.links.new(mr_z.outputs["Result"], mix_vert.inputs["Factor"])

    # Sunward (+X) warm golden-twilight atmospheric scatter
    mr_x = nt.nodes.new("ShaderNodeMapRange")
    mr_x.location = (-260, -40)
    mr_x.inputs["From Min"].default_value = -0.05
    mr_x.inputs["From Max"].default_value = 0.88
    mr_x.inputs["To Min"].default_value = 0.0
    mr_x.inputs["To Max"].default_value = 0.65
    nt.links.new(sep.outputs["X"], mr_x.inputs["Value"])

    mix_sun = nt.nodes.new("ShaderNodeMix")
    mix_sun.data_type = "RGBA"
    mix_sun.location = (220, 120)
    mix_sun.inputs["B"].default_value = hex_to_linear("#5E482E")
    nt.links.new(mr_x.outputs["Result"], mix_sun.inputs["Factor"])
    nt.links.new(mix_vert.outputs["Result"], mix_sun.inputs["A"])

    # Subtle distant starfield pinpoint specks in upper sky
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.location = (-260, -280)
    vor.inputs["Scale"].default_value = 120.0
    nt.links.new(tc.outputs["Generated"], vor.inputs["Vector"])

    ramp_star = nt.nodes.new("ShaderNodeValToRGB")
    ramp_star.location = (-20, -280)
    ramp_star.color_ramp.elements[0].position = 0.0
    ramp_star.color_ramp.elements[0].color = (1.0, 0.94, 0.78, 1.0)
    ramp_star.color_ramp.elements[1].position = 0.042
    ramp_star.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vor.outputs["Distance"], ramp_star.inputs["Fac"])

    mix_stars = nt.nodes.new("ShaderNodeMix")
    mix_stars.data_type = "RGBA"
    mix_stars.blend_type = "ADD"
    mix_stars.location = (430, 80)
    mix_stars.inputs["Factor"].default_value = 0.60
    nt.links.new(mix_sun.outputs["Result"], mix_stars.inputs["A"])
    nt.links.new(ramp_star.outputs["Color"], mix_stars.inputs["B"])

    nt.links.new(mix_stars.outputs["Result"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def make_textured_archival_earth_mat():
    """
    Real-world cartographic archival Earth material with:
      - earth_archival_albedo.png   (jewel-teal ocean, sage-parchment land, bright gold-ivory Hawaii)
      - earth_archival_mask.png     (satin ocean vs matte land roughness + beveled continent relief)
      - earth_archival_emissive.png (luminous golden-amber Hawaiian Islands + Maui Haleakala reticle)
    Animated Emission Strength pulses gently during the intentional pause (f=136..272)!
    """
    albedo_path = SCRIPT_DIR / "textures" / "earth_archival_albedo.png"
    mask_path = SCRIPT_DIR / "textures" / "earth_archival_mask.png"
    emissive_path = SCRIPT_DIR / "textures" / "earth_archival_emissive.png"

    m = make_archival_earth_mat("Mat_Archival_Earth_Hero")
    if not (albedo_path.exists() and mask_path.exists()):
        print("[WARN] Earth textures missing; falling back to procedural make_archival_earth_mat")
        return m

    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (780, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (440, 0)
    bsdf.inputs["Specular IOR Level"].default_value = 0.50
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.14
        bsdf.inputs["Coat Roughness"].default_value = 0.28
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-820, 0)

    # 1. Albedo Image Texture
    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.location = (-440, 280)
    img_alb = bpy.data.images.load(str(albedo_path), check_existing=False)
    img_alb.colorspace_settings.name = "sRGB"
    tex_alb.image = img_alb
    nt.links.new(tc.outputs["UV"], tex_alb.inputs["Vector"])

    # 2. Elevation / Roughness Mask Image Texture
    tex_mask = nt.nodes.new("ShaderNodeTexImage")
    tex_mask.location = (-440, -40)
    img_mask = bpy.data.images.load(str(mask_path), check_existing=False)
    img_mask.colorspace_settings.name = "Non-Color"
    tex_mask.image = img_mask
    nt.links.new(tc.outputs["UV"], tex_mask.inputs["Vector"])

    # 3. Dedicated Emissive Map (Glowing Hawaiian Islands + Maui Compass Reticle!)
    if emissive_path.exists():
        tex_em = nt.nodes.new("ShaderNodeTexImage")
        tex_em.location = (-440, -340)
        img_em = bpy.data.images.load(str(emissive_path), check_existing=False)
        img_em.colorspace_settings.name = "sRGB"
        tex_em.image = img_em
        nt.links.new(tc.outputs["UV"], tex_em.inputs["Vector"])
        nt.links.new(tex_em.outputs["Color"], bsdf.inputs["Emission Color"])

        # Smoothly animate Emission Strength: 1.8 -> ramp up -> pulsing 2.6..3.4 during pause!
        em_in = bsdf.inputs["Emission Strength"]
        for f in range(1, TOTAL_FRAMES + 1):
            if f <= 96:
                val = 1.8
            elif f <= STOP_FRAME:
                u = ease_in_out_sine((f - 96) / float(STOP_FRAME - 96))
                val = 1.8 + 1.2 * u  # 1.8 -> 3.0 as Hawaii glides to the stop!
            else:
                phase = 2.0 * math.pi * (f - STOP_FRAME) / 68.0
                val = 3.0 + 0.4 * math.sin(phase)  # Softly pulses 2.6 .. 3.4 during hold!
            em_in.default_value = val
            em_in.keyframe_insert(data_path="default_value", frame=f)
    else:
        print("[WARN] earth_archival_emissive.png not found!")

    # Fine cotton-paper / antique globe enamel grain (physical imperfection!)
    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.location = (-440, -620)
    n_grain.inputs["Scale"].default_value = 95.0
    n_grain.inputs["Detail"].default_value = 10.0
    n_grain.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n_grain.inputs["Vector"])

    # Subtle paper patina tonal variation so continents never look flat digital
    n_patina = nt.nodes.new("ShaderNodeTexNoise")
    n_patina.location = (-440, 500)
    n_patina.inputs["Scale"].default_value = 6.5
    n_patina.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], n_patina.inputs["Vector"])

    mr_tint = nt.nodes.new("ShaderNodeMapRange")
    mr_tint.location = (-160, 500)
    mr_tint.inputs["To Min"].default_value = 0.88
    mr_tint.inputs["To Max"].default_value = 1.08
    nt.links.new(n_patina.outputs["Fac"], mr_tint.inputs["Value"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "MULTIPLY"
    mix_col.location = (120, 280)
    mix_col.inputs["Factor"].default_value = 0.52
    nt.links.new(tex_alb.outputs["Color"], mix_col.inputs["A"])
    nt.links.new(mr_tint.outputs["Result"], mix_col.inputs["B"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    # Satin reflective oceans (0.25) vs matte cotton-parchment continents (0.78) + smudge noise
    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.location = (-40, -40)
    mr_r.inputs["To Min"].default_value = 0.25
    mr_r.inputs["To Max"].default_value = 0.78
    nt.links.new(tex_mask.outputs["Color"], mr_r.inputs["Value"])

    math_r = nt.nodes.new("ShaderNodeMath")
    math_r.operation = "ADD"
    math_r.location = (180, -60)
    nt.links.new(mr_r.outputs["Result"], math_r.inputs[0])

    mr_gn_r = nt.nodes.new("ShaderNodeMapRange")
    mr_gn_r.location = (-40, -220)
    mr_gn_r.inputs["To Min"].default_value = -0.05
    mr_gn_r.inputs["To Max"].default_value = 0.05
    nt.links.new(n_grain.outputs["Fac"], mr_gn_r.inputs["Value"])
    nt.links.new(mr_gn_r.outputs["Result"], math_r.inputs[1])
    nt.links.new(math_r.outputs["Value"], bsdf.inputs["Roughness"])

    # Physical raised continent bevel + tactile enamel/paper micro-grain bump
    b_land = nt.nodes.new("ShaderNodeBump")
    b_land.location = (0, -560)
    b_land.inputs["Strength"].default_value = 0.26
    b_land.inputs["Distance"].default_value = 0.015
    nt.links.new(tex_mask.outputs["Color"], b_land.inputs["Height"])

    b_grain = nt.nodes.new("ShaderNodeBump")
    b_grain.location = (220, -560)
    b_grain.inputs["Strength"].default_value = 0.08
    b_grain.inputs["Distance"].default_value = 0.003
    nt.links.new(n_grain.outputs["Fac"], b_grain.inputs["Height"])
    nt.links.new(b_land.outputs["Normal"], b_grain.inputs["Normal"])
    nt.links.new(b_grain.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def make_earth_atmosphere_mat():
    """Delicate translucent atmospheric Fresnel limb scatter (warm sunlit rim + soft teal airglow)."""
    m = bpy.data.materials.new("Mat_Earth_Atmosphere")
    m.use_nodes = True
    if hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"
    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (700, 0)
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    trans.location = (220, 120)
    em = nt.nodes.new("ShaderNodeEmission")
    em.location = (220, -80)
    em.inputs["Strength"].default_value = 2.4

    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (480, 0)
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.location = (-460, 160)
    lw.inputs["Blend"].default_value = 0.22

    pow_rim = nt.nodes.new("ShaderNodeMath")
    pow_rim.operation = "POWER"
    pow_rim.location = (-240, 160)
    pow_rim.inputs[1].default_value = 3.4
    nt.links.new(lw.outputs["Facing"], pow_rim.inputs[0])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    geom.location = (-640, -140)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-460, -140)
    nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])

    mr_sun = nt.nodes.new("ShaderNodeMapRange")
    mr_sun.location = (-240, -140)
    mr_sun.inputs["From Min"].default_value = -0.35
    mr_sun.inputs["From Max"].default_value = 0.75
    mr_sun.inputs["To Min"].default_value = 0.08
    mr_sun.inputs["To Max"].default_value = 0.42
    nt.links.new(sep.outputs["X"], mr_sun.inputs["Value"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.location = (-20, -160)
    mix_col.inputs["A"].default_value = hex_to_linear("#3A8CA8")
    mix_col.inputs["B"].default_value = hex_to_linear("#F7D48C")
    nt.links.new(mr_sun.outputs["Result"], mix_col.inputs["Factor"])
    nt.links.new(mix_col.outputs["Result"], em.inputs["Color"])

    mul_alpha = nt.nodes.new("ShaderNodeMath")
    mul_alpha.operation = "MULTIPLY"
    mul_alpha.location = (20, 80)
    nt.links.new(pow_rim.outputs["Value"], mul_alpha.inputs[0])
    nt.links.new(mr_sun.outputs["Result"], mul_alpha.inputs[1])
    nt.links.new(mul_alpha.outputs["Value"], mix.inputs["Fac"])

    return m


def make_solar_beam_mat(name="Mat_Solar_Ray", opacity=0.14, strength=2.6):
    """Soft volumetric-style translucent horizontal solar ray ribbon (subtle halo behind crisp 3D dashes)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    if hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"
    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (760, 0)
    trans = nt.nodes.new("ShaderNodeBsdfTransparent")
    trans.location = (240, 120)
    em = nt.nodes.new("ShaderNodeEmission")
    em.location = (240, -80)
    em.inputs["Color"].default_value = hex_to_linear("#FFD982")
    em.inputs["Strength"].default_value = strength

    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.location = (520, 0)
    nt.links.new(trans.outputs["BSDF"], mix.inputs[1])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.location = (-480, 140)
    lw.inputs["Blend"].default_value = 0.5

    inv_f = nt.nodes.new("ShaderNodeMath")
    inv_f.operation = "SUBTRACT"
    inv_f.location = (-260, 140)
    inv_f.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs["Facing"], inv_f.inputs[1])

    pow_f = nt.nodes.new("ShaderNodeMath")
    pow_f.operation = "POWER"
    pow_f.location = (-60, 140)
    pow_f.inputs[1].default_value = 1.85
    nt.links.new(inv_f.outputs["Value"], pow_f.inputs[0])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-660, -140)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sep.location = (-480, -140)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    ramp_len = nt.nodes.new("ShaderNodeValToRGB")
    ramp_len.location = (-260, -140)
    cr = ramp_len.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    e1 = cr.elements.new(0.20)
    e1.color = (0.55, 0.55, 0.55, 1.0)
    e2 = cr.elements.new(0.85)
    e2.color = (1.0, 1.0, 1.0, 1.0)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(sep.outputs["Z"], ramp_len.inputs["Fac"])

    mul1 = nt.nodes.new("ShaderNodeMath")
    mul1.operation = "MULTIPLY"
    mul1.location = (80, 20)
    nt.links.new(pow_f.outputs["Value"], mul1.inputs[0])
    nt.links.new(ramp_len.outputs["Color"], mul1.inputs[1])

    mul2 = nt.nodes.new("ShaderNodeMath")
    mul2.operation = "MULTIPLY"
    mul2.location = (260, 20)
    mul2.inputs[1].default_value = opacity
    nt.links.new(mul1.outputs["Value"], mul2.inputs[0])
    nt.links.new(mul2.outputs["Value"], mix.inputs["Fac"])

    return m


def add_beveled_ring(name, radius, width, height, mat, location=(0, 0, 0), rotation=(0, 0, 0), segments=128, parent=None):
    """Create a crisp machined brass ring (rectangular profile with subtle chamfer) around local Z."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    if parent:
        obj.parent = parent

    verts = []
    faces = []
    r_in = radius - width * 0.5
    r_out = radius + width * 0.5
    hz = height * 0.5
    cham = min(width, height) * 0.16

    profile = [
        (r_in + cham, -hz),
        (r_out - cham, -hz),
        (r_out, -hz + cham),
        (r_out, hz - cham),
        (r_out - cham, hz),
        (r_in + cham, hz),
        (r_in, hz - cham),
        (r_in, -hz + cham),
    ]
    n_p = len(profile)
    for i in range(segments):
        ang = 2.0 * math.pi * i / segments
        ca, sa = math.cos(ang), math.sin(ang)
        for r, z in profile:
            verts.append((r * ca, r * sa, z))

    for i in range(segments):
        nxt = (i + 1) % segments
        base0 = i * n_p
        base1 = nxt * n_p
        for j in range(n_p):
            jn = (j + 1) % n_p
            faces.append((base0 + j, base1 + j, base1 + jn, base0 + jn))

    mesh.from_pydata(verts, [], faces)
    mesh.update()
    set_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def add_arc_tube(name, radius, tube_r, deg_start, deg_end, mat, plane="XZ", parent=None, location=(0, 0, 0), steps=48):
    """Build a smooth cylindrical 3D arc along XZ or XY plane."""
    curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = tube_r
    curve_data.bevel_resolution = 6
    curve_data.resolution_u = 12

    spline = curve_data.splines.new("POLY")
    spline.points.add(steps)
    for i in range(steps + 1):
        t = i / steps
        ang = math.radians(deg_start + (deg_end - deg_start) * t)
        if plane == "XZ":
            x = -radius * math.sin(ang)
            y = 0.0
            z = radius * math.cos(ang)
        else:
            x = radius * math.cos(ang)
            y = radius * math.sin(ang)
            z = 0.0
        spline.points[i].co = (x, y, z, 1.0)

    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    if parent:
        obj.parent = parent
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, radius, depth, mat, location=(0, 0, 0), rotation=(0, 0, 0), vertices=48, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    if parent:
        obj.parent = parent
    set_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def add_box(name, size_xyz, mat, location=(0, 0, 0), rotation=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size_xyz
    if parent:
        obj.parent = parent
    obj.data.materials.append(mat)
    return obj


def add_uv_sphere(name, radius, mat, location=(0, 0, 0), segments=96, rings=48, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=location)
    obj = bpy.context.active_object
    obj.name = name
    if parent:
        obj.parent = parent
    set_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def add_animated_dashed_line(
    name_prefix,
    p_start,
    p_end,
    dash_len,
    gap_len,
    radius,
    mat,
    f_reveal_start,
    f_reveal_end,
    parent=None,
    visible_shadow=False,
):
    """
    Create crisp glowing 3D machined dash capsules cleanly aligned from p_start -> p_end,
    progressively revealing along the segment from f_reveal_start to f_reveal_end.
    """
    p0 = Vector(p_start)
    p1 = Vector(p_end)
    delta = p1 - p0
    total_len = delta.length
    if total_len < 1e-5:
        return []
    direction = delta.normalized()
    rot = direction.to_track_quat("Z", "Y").to_euler()

    step = dash_len + gap_len
    n_dashes = max(1, int((total_len + gap_len * 0.5) // step))
    dashes = []
    for i in range(n_dashes):
        d0 = i * step
        d1 = min(d0 + dash_len, total_len)
        seg_len = d1 - d0
        if seg_len < dash_len * 0.25:
            continue
        mid = p0 + direction * (0.5 * (d0 + d1))
        seg = add_cylinder(
            f"{name_prefix}_Dash_{i:02d}",
            radius=radius,
            depth=seg_len,
            mat=mat,
            location=mid,
            rotation=rot,
            vertices=20,
            parent=parent,
        )
        seg.visible_shadow = visible_shadow

        # Progressive smooth pop-in along p_start -> p_end
        frac = i / float(max(1, n_dashes - 1))
        f_on = int(round(f_reveal_start + frac * (f_reveal_end - f_reveal_start)))
        f_full = f_on + 6

        seg.scale = (0.001, 0.001, 0.001)
        seg.keyframe_insert(data_path="scale", frame=1)
        if f_on > 1:
            seg.scale = (0.001, 0.001, 0.001)
            seg.keyframe_insert(data_path="scale", frame=f_on)
        seg.scale = (1.0, 1.0, 1.0)
        seg.keyframe_insert(data_path="scale", frame=f_full)
        dashes.append(seg)
    return dashes


def build_solstice_orrery(scene):
    # Materials (all using mandatory imperfect PBR lookdev kit!)
    mat_brass = make_imperfect_brass_mat(
        "Mat_Orrery_Brass", base_hex="#DFBD6E", patina_hex="#745728", rough_min=0.17, rough_max=0.38
    )
    mat_brass_dark = make_imperfect_brass_mat(
        "Mat_Orrery_Bronze", base_hex="#A88446", patina_hex="#4A381D", rough_min=0.22, rough_max=0.45
    )
    mat_gold = make_hammered_gold_mat(
        "Mat_Orrery_Hammered_Gold", base_hex="#F4CE70", patina_hex="#A67A2D"
    )
    mat_basalt = make_basalt_stone_mat(
        "Mat_Plinth_Basalt", dark_hex="#171413", cinder_hex="#3A251F", dust_hex="#473A33"
    )
    for n in mat_basalt.node_tree.nodes:
        if n.type == "TEX_VORONOI":
            n.inputs["Scale"].default_value = 18.0
        elif n.type == "BUMP" and n.inputs["Strength"].default_value > 0.30:
            n.inputs["Strength"].default_value = 0.22

    mat_earth = make_textured_archival_earth_mat()
    mat_atmo = make_earth_atmosphere_mat()
    mat_sun = make_solar_glow_mat("Mat_Solstice_Sun", core_hex="#FFF1BA", edge_hex="#EC8D44", strength=8.4)
    mat_ecliptic_glow = make_arc_glow_mat("Mat_Ecliptic_Glow", color_hex="#F7CF68", strength=2.6)
    mat_tilt_glow = make_arc_glow_mat("Mat_Tilt_Arc_Glow", color_hex="#FFE084", strength=3.6)

    # Crisp luminous sightline & Maui beacon materials (tuned for AgX color richness without clipping flat white!)
    mat_dash_vertical = make_arc_glow_mat("Mat_Dash_Vertical_Ref", color_hex="#FFE8A6", strength=2.2)
    mat_dash_axis = make_arc_glow_mat("Mat_Dash_Tilted_Axis", color_hex="#FFD25A", strength=2.9)
    mat_dash_solstice_ray = make_arc_glow_mat("Mat_Dash_Solstice_Ray", color_hex="#FFCA48", strength=3.2)
    mat_dash_arctic = make_arc_glow_mat("Mat_Dash_Arctic_Tangent", color_hex="#8ED2F5", strength=1.85)
    mat_maui_gem = make_arc_glow_mat("Mat_Maui_Beacon_Gem", color_hex="#FFF0A8", strength=4.6)
    mat_maui_halo = make_arc_glow_mat("Mat_Maui_Halo_Ring", color_hex="#FFCC54", strength=3.2)

    # Subtle volumetric rays behind crisp 3D dashed sightlines
    mat_beam_main = make_solar_beam_mat("Mat_Solar_Beam_Main", opacity=0.22, strength=3.2)
    mat_beam_soft = make_solar_beam_mat("Mat_Solar_Beam_Soft", opacity=0.14, strength=2.4)

    # Animate Tilt Arc glow strength (lights up cleanly as Leda speaks "23.4 degrees"!)
    tilt_bsdf = next(n for n in mat_tilt_glow.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for f, val in ((1, 0.45), (20, 0.55), (52, 3.8), (TOTAL_FRAMES, 3.8)):
        tilt_bsdf.inputs["Emission Strength"].default_value = val
        tilt_bsdf.inputs["Emission Strength"].keyframe_insert(data_path="default_value", frame=f)

    # Animate Maui beacon gem glow pulse during hold!
    maui_gem_bsdf = next(n for n in mat_maui_gem.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for f in range(1, TOTAL_FRAMES + 1):
        if f <= 100:
            v = 3.2
        elif f <= STOP_FRAME:
            v = 3.2 + 1.4 * ease_in_out_sine((f - 100) / float(STOP_FRAME - 100))
        else:
            v = 4.6 + 0.9 * math.sin(2.0 * math.pi * (f - STOP_FRAME) / 68.0)
        maui_gem_bsdf.inputs["Emission Strength"].default_value = v
        maui_gem_bsdf.inputs["Emission Strength"].keyframe_insert(data_path="default_value", frame=f)

    # =========================================================================
    # 1. EARTH TILT PIVOT (EXACT -23.439 DEG AROUND Y -> NORTH POLE LEANS -X!)
    # =========================================================================
    tilt_pivot = bpy.data.objects.new("Earth_Tilt_Pivot", None)
    bpy.context.collection.objects.link(tilt_pivot)
    tilt_pivot.location = EARTH_CENTER
    tilt_pivot.rotation_euler = Euler((0.0, -AXIAL_TILT_RAD, 0.0), "XYZ")

    north_world = (Matrix.Rotation(-AXIAL_TILT_RAD, 4, "Y") @ Vector((0, 0, 1))).normalized()
    capricorn_world = (
        Matrix.Rotation(-AXIAL_TILT_RAD, 4, "Y")
        @ Vector((math.cos(-AXIAL_TILT_RAD), 0.0, math.sin(-AXIAL_TILT_RAD)))
    ).normalized()
    assert north_world.x < -0.39 and north_world.z > 0.91, f"North pole must lean away from +X Sun! Got {north_world}"
    assert abs(capricorn_world.x - 1.0) < 1e-4 and abs(capricorn_world.z) < 1e-4, f"Capricorn must face +X! Got {capricorn_world}"

    # Hero Earth Globe (parented to tilt_pivot)
    earth = add_uv_sphere("Earth_Globe", EARTH_RADIUS, mat_earth, location=(0, 0, 0), segments=128, rings=64, parent=tilt_pivot)

    # Smooth +210 deg CCW (West-to-East) easeOutCubic rotation (f=1..136) -> CLEAN INTENTIONAL STOP (f=136..272)!
    # Dynamically synced to truth_receipt.json exact VSOP87B solstice subsolar longitude & Maui hour angle:
    target_maui_az_deg = MAUI_SOLSTICE_HOUR_ANGLE_DEG
    stop_spin_deg = target_maui_az_deg - HALEAKALA_LON_DEG
    start_spin_deg = stop_spin_deg - 210.0

    # Verify Maui world vector & exact solar altitude at STOP_FRAME mathematically!
    maui_local = latlon_to_local_vec(HALEAKALA_LAT_DEG, HALEAKALA_LON_DEG, 1.0)
    maui_stop_world = (
        Matrix.Rotation(-AXIAL_TILT_RAD, 4, "Y")
        @ Matrix.Rotation(math.radians(stop_spin_deg), 4, "Z")
        @ maui_local
    ).normalized()
    maui_solar_alt_deg = math.degrees(math.asin(maui_stop_world.x))
    assert maui_stop_world.x > 0.63 and maui_stop_world.y < -0.30 and maui_stop_world.z > 0.45, (
        f"Maui must sit in bright mid-morning sunlight facing camera! Got {maui_stop_world}"
    )
    assert abs(maui_solar_alt_deg - MAUI_SOLSTICE_ALT_DEG) < 0.25, (
        f"Maui solar altitude at solstice must match {MAUI_SOLSTICE_ALT_DEG:.2f} deg! Got {maui_solar_alt_deg:.2f} deg"
    )
    print(
        f"[ASTRONOMY VERIFIED] UTC={_TRUTH['solstice_utc_iso']} | Tilt={AXIAL_TILT_DEG:.4f} deg "
        f"| North=({north_world.x:.4f},{north_world.z:.4f}) "
        f"| Maui@stop_world=({maui_stop_world.x:.4f}, {maui_stop_world.y:.4f}, {maui_stop_world.z:.4f}) "
        f"| MauiSolarAlt={maui_solar_alt_deg:.2f} deg (truth={MAUI_SOLSTICE_ALT_DEG:.2f} deg)"
    )

    for f in range(1, TOTAL_FRAMES + 1):
        if f <= STOP_FRAME:
            t = (f - 1) / float(STOP_FRAME - 1)
            spin_deg = start_spin_deg + 210.0 * ease_out_cubic(t)
        else:
            u = (f - STOP_FRAME) / float(TOTAL_FRAMES - STOP_FRAME)
            spin_deg = stop_spin_deg + 2.0 * ease_in_out_sine(u)  # Clean hold with subtle 2 deg life-drift
        earth.rotation_euler = (0.0, 0.0, math.radians(spin_deg))
        earth.keyframe_insert(data_path="rotation_euler", index=2, frame=f)

    # =========================================================================
    # 1B. PRECISION 3D HAMMERED-GOLD MAUI / HALEAKALA BEACON PIN + MICRO HALO
    # =========================================================================
    maui_root = bpy.data.objects.new("Maui_Haleakala_Beacon_Root", None)
    bpy.context.collection.objects.link(maui_root)
    maui_root.parent = earth
    maui_root.location = maui_local * EARTH_RADIUS
    maui_root.rotation_euler = maui_local.to_track_quat("Z", "Y").to_euler()

    # Tiny machined hammered-gold collar seated flush on Maui
    add_cylinder("Maui_Pin_Base_Collar", radius=0.022, depth=0.014, mat=mat_gold, location=(0, 0, 0.005), vertices=28, parent=maui_root)
    # Sleek tapered hammered-gold beacon needle rising radially outward
    add_cylinder("Maui_Pin_Stem", radius=0.0055, depth=0.062, mat=mat_gold, location=(0, 0, 0.036), vertices=20, parent=maui_root)
    # Gleaming luminous golden beacon gem at pin tip (drives subtle Compositor Bloom!)
    gem = add_uv_sphere("Maui_Pin_Gem", radius=0.018, mat=mat_maui_gem, location=(0, 0, 0.068), segments=24, rings=16, parent=maui_root)
    gem.visible_shadow = False
    # Floating delicate micro halo ring hovering parallel to Maui's tangent plane
    halo_ring = add_beveled_ring(
        "Maui_Beacon_Halo_Ring",
        radius=0.048,
        width=0.0075,
        height=0.0055,
        mat=mat_maui_halo,
        location=(0, 0, 0.020),
        segments=48,
        parent=maui_root,
    )
    halo_ring.visible_shadow = False
    for f in range(1, TOTAL_FRAMES + 1):
        if f <= STOP_FRAME:
            sc = 1.0
        else:
            sc = 1.04 + 0.10 * math.sin(2.0 * math.pi * (f - STOP_FRAME) / 68.0)
        halo_ring.scale = (sc, sc, 1.0)
        halo_ring.keyframe_insert(data_path="scale", frame=f)

    # Subtle atmospheric limb halo shell
    atmo = add_uv_sphere("Earth_Atmosphere", EARTH_RADIUS * 1.028, mat_atmo, location=(0, 0, 0), segments=72, rings=36, parent=tilt_pivot)
    atmo.visible_shadow = False

    # =========================================================================
    # 2. POLAR AXIS ROD, BEARING HUBS, EQUATORIAL RING & CALIBRATED MERIDIAN ARCH
    # =========================================================================
    merid_r = EARTH_RADIUS + 0.295  # 1.355 — cleanly outside equatorial ring (1.28) & inside ecliptic ring (1.44)!
    eq_r = EARTH_RADIUS + 0.140     # 1.200
    ecl_r = EARTH_RADIUS + 0.425    # 1.485

    # Polar axis rod piercing North & South poles through meridian bearings into finials
    add_cylinder("Polar_Axis_Rod", radius=0.023, depth=3.24, mat=mat_brass, location=(0, 0, 0), parent=tilt_pivot)

    for sign, label in ((1.0, "North"), (-1.0, "South")):
        # Globe pole collar seated flush on polar cap
        add_cylinder(f"Pole_Collar_{label}", radius=0.068, depth=0.042, mat=mat_brass_dark, location=(0, 0, sign * (EARTH_RADIUS + 0.014)), parent=tilt_pivot)
        add_cylinder(f"Pole_Flange_{label}", radius=0.046, depth=0.085, mat=mat_brass, location=(0, 0, sign * (EARTH_RADIUS + 0.066)), parent=tilt_pivot)

        # Machined Meridian Bearing Hub right at z = +-merid_r (connects Meridian_Cradle_Arch solidly to polar axis!)
        add_cylinder(f"Meridian_Bearing_Hub_{label}", radius=0.056, depth=0.090, mat=mat_brass_dark, location=(0, 0, sign * merid_r), parent=tilt_pivot)
        add_cylinder(f"Meridian_Bearing_Flange_In_{label}", radius=0.070, depth=0.018, mat=mat_brass, location=(0, 0, sign * (merid_r - 0.040)), parent=tilt_pivot)
        add_cylinder(f"Meridian_Bearing_Flange_Out_{label}", radius=0.070, depth=0.018, mat=mat_gold, location=(0, 0, sign * (merid_r + 0.040)), parent=tilt_pivot)

        # Decorative turned brass & hammered-gold finial cleanly outboard of bearing hub
        add_cylinder(f"Finial_Ring_{label}", radius=0.076, depth=0.018, mat=mat_brass, location=(0, 0, sign * 1.49), parent=tilt_pivot)
        add_uv_sphere(f"Finial_Orb_{label}", radius=0.062, mat=mat_gold, location=(0, 0, sign * 1.565), segments=40, rings=24, parent=tilt_pivot)
        bpy.ops.mesh.primitive_cone_add(
            vertices=32,
            radius1=0.042,
            radius2=0.004,
            depth=0.20,
            location=(0, 0, sign * 1.71),
            rotation=(0.0 if sign > 0 else math.pi, 0.0, 0.0),
        )
        cone = bpy.context.active_object
        cone.name = f"Finial_Tip_{label}"
        cone.parent = tilt_pivot
        set_smooth(cone)
        cone.data.materials.append(mat_gold)

    # Slim engraved equatorial brass ring (in Earth's tilted equatorial plane!)
    add_beveled_ring("Equatorial_Brass_Ring", radius=eq_r, width=0.048, height=0.022, mat=mat_brass, location=(0, 0, 0), parent=tilt_pivot)
    add_beveled_ring("Equatorial_Gold_Inlay", radius=eq_r - 0.020, width=0.013, height=0.026, mat=mat_gold, location=(0, 0, 0), parent=tilt_pivot)

    for deg in range(0, 360, 15):
        ang = math.radians(deg)
        is_major = (deg % 45 == 0)
        tick_len = 0.048 if is_major else 0.028
        r_tick = eq_r + 0.025 + tick_len * 0.5
        add_box(
            f"Eq_Tick_{deg}",
            (tick_len, 0.011 if is_major else 0.007, 0.016),
            mat_gold if is_major else mat_brass,
            location=(r_tick * math.cos(ang), r_tick * math.sin(ang), 0.0),
            rotation=(0.0, 0.0, ang),
            parent=tilt_pivot,
        )

    # Calibrated Brass Meridian Half-Arch cradling BOTH North & South bearing hubs
    # AND passing directly through the machined Meridian Cradle Shoe at world -Z!
    add_arc_tube(
        "Meridian_Cradle_Arch",
        radius=merid_r,
        tube_r=0.026,
        deg_start=0.0,
        deg_end=180.0,
        mat=mat_brass_dark,
        plane="XZ",
        parent=tilt_pivot,
        steps=72,
    )
    add_arc_tube(
        "Meridian_Cradle_Gold_Inlay",
        radius=merid_r - 0.016,
        tube_r=0.0085,
        deg_start=4.0,
        deg_end=176.0,
        mat=mat_gold,
        plane="XZ",
        parent=tilt_pivot,
        steps=64,
    )
    # Fine calibrated degree notches along the outer rim of the meridian cradle arch
    for deg in range(15, 175, 15):
        ang = math.radians(deg)
        is_maj = (deg % 45 == 0)
        rm = merid_r + 0.028
        add_box(
            f"Merid_Tick_{deg}",
            (0.018 if is_maj else 0.012, 0.014, 0.022 if is_maj else 0.013),
            mat_gold if is_maj else mat_brass,
            location=(-rm * math.sin(ang), 0.0, rm * math.cos(ang)),
            rotation=(0.0, -ang, 0.0),
            parent=tilt_pivot,
        )

    # =========================================================================
    # 3. HORIZONTAL ECLIPTIC RING (0 DEG PLANE), CARDINAL BOSSES & 23.4 PROTRACTOR
    # =========================================================================
    ecliptic_root = bpy.data.objects.new("Ecliptic_Reference_Root", None)
    bpy.context.collection.objects.link(ecliptic_root)
    ecliptic_root.location = EARTH_CENTER

    add_beveled_ring("Ecliptic_Brass_Ring", radius=ecl_r, width=0.066, height=0.024, mat=mat_brass, parent=ecliptic_root)
    add_beveled_ring("Ecliptic_Glow_Rail", radius=ecl_r - 0.036, width=0.014, height=0.016, mat=mat_ecliptic_glow, parent=ecliptic_root)

    # Degree ticks around horizontal ecliptic ring
    for deg in range(0, 360, 10):
        ang = math.radians(deg)
        is_card = (deg % 90 == 0)
        is_maj = (deg % 30 == 0)
        tlen = 0.075 if is_card else (0.048 if is_maj else 0.026)
        rt = ecl_r + 0.034 + tlen * 0.5
        add_box(
            f"Ecl_Tick_{deg}",
            (tlen, 0.015 if is_card else 0.008, 0.016),
            mat_gold if is_maj else mat_brass,
            location=(rt * math.cos(ang), rt * math.sin(ang), 0.0),
            rotation=(0.0, 0.0, ang),
            parent=ecliptic_root,
        )

    # Crisp Machined Brass Cardinal Index Bosses at 0 deg (+X Sun), 90, 180, 270 deg on Ecliptic Ring!
    for deg, cname in ((0, "Solstice_0"), (90, "Cardinal_90"), (180, "Cardinal_180"), (270, "Cardinal_270")):
        ang = math.radians(deg)
        is_sun_idx = (deg == 0)
        cx = ecl_r * math.cos(ang)
        cy = ecl_r * math.sin(ang)
        # Machined hexagonal/cylindrical brass index boss seated flush on the ring
        add_cylinder(
            f"Ecl_Cardinal_Boss_{cname}",
            radius=0.056 if is_sun_idx else 0.044,
            depth=0.046 if is_sun_idx else 0.038,
            mat=mat_brass_dark,
            location=(cx, cy, 0.0),
            vertices=8,
            parent=ecliptic_root,
        )
        add_uv_sphere(
            f"Ecl_Cardinal_Cap_{cname}",
            radius=0.030 if is_sun_idx else 0.022,
            mat=mat_gold,
            location=(cx, cy, 0.024 if is_sun_idx else 0.019),
            segments=20,
            rings=12,
            parent=ecliptic_root,
        )
        if is_sun_idx:
            # Prominent hammered-gold Winter Solstice pointer needle aimed toward +X Sun!
            bpy.ops.mesh.primitive_cone_add(
                vertices=4,
                radius1=0.030,
                radius2=0.003,
                depth=0.11,
                location=(cx + 0.088, cy, 0.0),
                rotation=(0.0, math.pi * 0.5, 0.0),
            )
            ptr = bpy.context.active_object
            ptr.name = "Ecl_Solstice_Index_Pointer"
            ptr.parent = ecliptic_root
            ptr.data.materials.append(mat_gold)

    # Glowing 23.439 deg protractor arc connecting vertical (0 deg) to tilted North Pole (23.439 deg)!
    add_arc_tube(
        "Axial_Tilt_Angle_Arc_Glow",
        radius=1.46,
        tube_r=0.013,
        deg_start=0.0,
        deg_end=AXIAL_TILT_DEG,
        mat=mat_tilt_glow,
        plane="XZ",
        parent=ecliptic_root,
        steps=32,
    )
    add_arc_tube(
        "Axial_Tilt_Angle_Arc_Brass",
        radius=1.52,
        tube_r=0.009,
        deg_start=-2.0,
        deg_end=AXIAL_TILT_DEG + 2.0,
        mat=mat_gold,
        plane="XZ",
        parent=ecliptic_root,
        steps=32,
    )
    for d in (0.0, 5.0, 10.0, 15.0, 20.0, AXIAL_TILT_DEG):
        a = math.radians(d)
        r_m = 1.545
        add_box(
            f"Tilt_Protractor_Tick_{d:.1f}",
            (0.010, 0.012, 0.045 if d in (0.0, AXIAL_TILT_DEG) else 0.026),
            mat_gold,
            location=(-r_m * math.sin(a), 0.0, r_m * math.cos(a)),
            rotation=(0.0, -a, 0.0),
            parent=ecliptic_root,
        )

    # =========================================================================
    # 3B. CRISP ANIMATED 3D DASHED SIGHTLINES & GEOMETRIC CALLOUTS (UPGRADE #4!)
    # =========================================================================
    # Sightline A: Vertical Ecliptic-Normal Dashed Line (+Z straight up, 0 deg reference!)
    add_animated_dashed_line(
        "Sightline_Vertical_Normal",
        p_start=(0.0, 0.0, EARTH_RADIUS + 0.10),
        p_end=(0.0, 0.0, 2.08),
        dash_len=0.068,
        gap_len=0.044,
        radius=0.011,
        mat=mat_dash_vertical,
        f_reveal_start=6,
        f_reveal_end=42,
        parent=ecliptic_root,
    )
    zenith_tip = add_uv_sphere(
        "Sightline_Vertical_Zenith_Node",
        radius=0.026,
        mat=mat_gold,
        location=(0.0, 0.0, 2.13),
        segments=24,
        rings=16,
        parent=ecliptic_root,
    )
    zenith_tip.visible_shadow = False
    zenith_tip.scale = (0.001, 0.001, 0.001)
    zenith_tip.keyframe_insert(data_path="scale", frame=1)
    zenith_tip.keyframe_insert(data_path="scale", frame=40)
    zenith_tip.scale = (1.0, 1.0, 1.0)
    zenith_tip.keyframe_insert(data_path="scale", frame=48)

    # Sightline B: Tilted Polar Axis Dashed Extension beyond North Pole finial (-23.439 deg!)
    add_animated_dashed_line(
        "Sightline_Tilted_Axis_Ext",
        p_start=(0.0, 0.0, 1.85),
        p_end=(0.0, 0.0, 2.34),
        dash_len=0.066,
        gap_len=0.044,
        radius=0.0115,
        mat=mat_dash_axis,
        f_reveal_start=18,
        f_reveal_end=54,
        parent=tilt_pivot,
    )

    # Sightline C: Horizontal Dashed Solstice Ray (+X Sun -> subsolar Tropic of Capricorn!)
    ray_x_sun = SUN_CENTER.x - SUN_RADIUS - 0.14   # +1.34
    ray_x_earth = EARTH_CENTER.x + EARTH_RADIUS + 0.03  # +0.57
    add_animated_dashed_line(
        "Sightline_Solstice_Ray_Capricorn",
        p_start=(ray_x_sun, -0.02, ECLIPTIC_Z),
        p_end=(ray_x_earth, -0.02, ECLIPTIC_Z),
        dash_len=0.068,
        gap_len=0.044,
        radius=0.0125,
        mat=mat_dash_solstice_ray,
        f_reveal_start=48,
        f_reveal_end=100,
        parent=None,
    )
    # Crisp glowing miniature subsolar impact reticle + arrowhead right on Earth's Tropic of Capricorn (-23.439 S)
    subsolar_ring = add_beveled_ring(
        "Subsolar_Capricorn_Reticle",
        radius=0.056,
        width=0.011,
        height=0.008,
        mat=mat_dash_solstice_ray,
        location=(EARTH_CENTER.x + EARTH_RADIUS + 0.018, -0.02, ECLIPTIC_Z),
        rotation=(0.0, math.pi * 0.5, 0.0),
        segments=40,
    )
    subsolar_ring.visible_shadow = False
    subsolar_ring.scale = (0.001, 0.001, 0.001)
    subsolar_ring.keyframe_insert(data_path="scale", frame=1)
    subsolar_ring.keyframe_insert(data_path="scale", frame=98)
    subsolar_ring.scale = (1.0, 1.0, 1.0)
    subsolar_ring.keyframe_insert(data_path="scale", frame=108)

    bpy.ops.mesh.primitive_cone_add(
        vertices=20,
        radius1=0.028,
        radius2=0.002,
        depth=0.075,
        location=(EARTH_CENTER.x + EARTH_RADIUS + 0.072, -0.02, ECLIPTIC_Z),
        rotation=(0.0, -math.pi * 0.5, 0.0),
    )
    ray_arrow = bpy.context.active_object
    ray_arrow.name = "Solstice_Ray_Arrowhead"
    set_smooth(ray_arrow)
    ray_arrow.data.materials.append(mat_dash_solstice_ray)
    ray_arrow.visible_shadow = False
    ray_arrow.scale = (0.001, 0.001, 0.001)
    ray_arrow.keyframe_insert(data_path="scale", frame=1)
    ray_arrow.keyframe_insert(data_path="scale", frame=96)
    ray_arrow.scale = (1.0, 1.0, 1.0)
    ray_arrow.keyframe_insert(data_path="scale", frame=104)

    # Sightline D: Delicate Glowing Dashed Arctic Tangent Sightline skimming past darkened Arctic Circle (+66.561 N)!
    arctic_z = ECLIPTIC_Z + EARTH_RADIUS  # Exact grazing horizontal ray touching +66.561 N!
    add_animated_dashed_line(
        "Sightline_Arctic_Tangent",
        p_start=(SUN_CENTER.x - SUN_RADIUS - 0.14, -0.02, arctic_z),
        p_end=(EARTH_CENTER.x - 0.40, -0.02, arctic_z),
        dash_len=0.058,
        gap_len=0.050,
        radius=0.0072,
        mat=mat_dash_arctic,
        f_reveal_start=74,
        f_reveal_end=128,
        parent=None,
    )
    # Tiny glowing tangent marker node right at the Arctic Circle grazing point (x = EARTH_CENTER.x, z = arctic_z)
    arctic_node = add_uv_sphere(
        "Arctic_Tangent_Marker",
        radius=0.022,
        mat=mat_dash_arctic,
        location=(EARTH_CENTER.x, -0.02, arctic_z),
        segments=20,
        rings=12,
    )
    arctic_node.visible_shadow = False
    arctic_node.scale = (0.001, 0.001, 0.001)
    arctic_node.keyframe_insert(data_path="scale", frame=1)
    arctic_node.keyframe_insert(data_path="scale", frame=118)
    arctic_node.scale = (1.0, 1.0, 1.0)
    arctic_node.keyframe_insert(data_path="scale", frame=126)

    # =========================================================================
    # 4. RADIANT GRANULATED GOLDEN SUN + HAMMERED-GOLD ASTROLABE CORONA (+X)
    # =========================================================================
    sun_root = bpy.data.objects.new("Sun_Root", None)
    bpy.context.collection.objects.link(sun_root)
    sun_root.location = SUN_CENTER

    sun_orb = add_uv_sphere("Solstice_Sun_Orb", SUN_RADIUS, mat_sun, location=(0, 0, 0), segments=72, rings=36, parent=sun_root)
    sun_orb.visible_shadow = False
    sun_orb.rotation_euler = (0.0, 0.0, 0.0)
    sun_orb.keyframe_insert(data_path="rotation_euler", index=2, frame=1)
    sun_orb.rotation_euler = (0.0, 0.0, math.radians(32.0))
    sun_orb.keyframe_insert(data_path="rotation_euler", index=2, frame=TOTAL_FRAMES)

    corona_ring = add_beveled_ring("Sun_Corona_Ring", radius=SUN_RADIUS + 0.13, width=0.044, height=0.030, mat=mat_gold, parent=sun_root)
    corona_ring.rotation_euler = (math.radians(82.0), math.radians(-12.0), 0.0)
    corona_ring.visible_shadow = False

    for i in range(16):
        ang = 2.0 * math.pi * i / 16.0
        is_long = (i % 2 == 0)
        slen = 0.22 if is_long else 0.12
        r_base = SUN_RADIUS + 0.155 + slen * 0.48
        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=0.030 if is_long else 0.018,
            radius2=0.002,
            depth=slen,
            location=(r_base * math.cos(ang), r_base * math.sin(ang), 0.0),
            rotation=(0.0, math.pi * 0.5, ang),
        )
        ray = bpy.context.active_object
        ray.name = f"Sun_Corona_Spike_{i}"
        ray.parent = corona_ring
        ray.visible_shadow = False
        ray.data.materials.append(mat_gold if is_long else mat_brass)

    # =========================================================================
    # 5. SUBTLE PARALLEL HORIZONTAL GOLDEN SOLAR BEAM HALOS (+X -> -X)
    # =========================================================================
    beam_specs = [
        (0.00, 0.02, 0.030, EARTH_CENTER.x + EARTH_RADIUS + 0.04, SUN_CENTER.x - SUN_RADIUS - 0.14, mat_beam_main),
        (-0.42, 0.01, 0.016, EARTH_CENTER.x + EARTH_RADIUS * 0.92, SUN_CENTER.x - SUN_RADIUS - 0.16, mat_beam_soft),
        (0.42, 0.01, 0.016, EARTH_CENTER.x + EARTH_RADIUS * 0.92, SUN_CENTER.x - SUN_RADIUS - 0.16, mat_beam_soft),
    ]
    for idx, (dz, dy, r_beam, x0, x1, bmat) in enumerate(beam_specs):
        length = x1 - x0
        xc = 0.5 * (x0 + x1)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=r_beam,
            depth=length,
            end_fill_type="NOTHING",
            location=(xc, dy, ECLIPTIC_Z + dz),
            rotation=(0.0, math.pi * 0.5, 0.0),
        )
        beam = bpy.context.active_object
        beam.name = f"Solar_Ray_Beam_{idx}"
        set_smooth(beam)
        beam.data.materials.append(bmat)
        beam.visible_shadow = False

    # =========================================================================
    # 6. MECHANICALLY ACCURATE VOLCANIC BASALT & BRASS MUSEUM PEDESTAL (UPGRADE #3!)
    # =========================================================================
    plinth_root = bpy.data.objects.new("Haleakala_Plinth_Root", None)
    bpy.context.collection.objects.link(plinth_root)
    plinth_root.location = (EARTH_CENTER.x, 0.0, PLINTH_TOP_Z)

    # Stepped volcanic basalt drum pedestal (dark rich stone texture behind caption zone!)
    add_cylinder("Plinth_Basalt_Top", radius=1.95, depth=0.26, mat=mat_basalt, location=(0, 0, -0.13), vertices=96, parent=plinth_root)
    add_cylinder("Plinth_Basalt_Mid", radius=2.28, depth=0.42, mat=mat_basalt, location=(0, 0, -0.45), vertices=96, parent=plinth_root)
    add_cylinder("Plinth_Basalt_Base", radius=2.75, depth=1.65, mat=mat_basalt, location=(0, 0, -1.42), vertices=96, parent=plinth_root)

    # Concentric inlaid brushed-brass compass rose rings flush on top of basalt plinth
    add_beveled_ring("Plinth_Brass_Inlay_Outer", radius=1.82, width=0.075, height=0.026, mat=mat_brass, location=(0, 0, 0.008), parent=plinth_root)
    add_beveled_ring("Plinth_Brass_Inlay_Mid", radius=1.32, width=0.042, height=0.022, mat=mat_brass_dark, location=(0, 0, 0.006), parent=plinth_root)
    add_beveled_ring("Plinth_Brass_Inlay_Inner", radius=0.58, width=0.055, height=0.028, mat=mat_gold, location=(0, 0, 0.010), parent=plinth_root)

    # Fine compass rose degree ticks + 4 Cardinal Index Bosses on plinth top (0, 90, 180, 270 deg)
    for deg in range(0, 360, 15):
        ang = math.radians(deg)
        is_maj = (deg % 45 == 0)
        tlen = 0.24 if is_maj else 0.11
        rt = 1.56
        add_box(
            f"Plinth_Tick_{deg}",
            (tlen, 0.022 if is_maj else 0.010, 0.018),
            mat_gold if is_maj else mat_brass,
            location=(rt * math.cos(ang), rt * math.sin(ang), 0.008),
            rotation=(0.0, 0.0, ang),
            parent=plinth_root,
        )

    for deg in (0, 90, 180, 270):
        ang = math.radians(deg)
        is_sun_side = (deg == 0)
        bx = 1.82 * math.cos(ang)
        by = 1.82 * math.sin(ang)
        add_cylinder(
            f"Plinth_Cardinal_Boss_{deg}",
            radius=0.078 if is_sun_side else 0.062,
            depth=0.040,
            mat=mat_brass_dark,
            location=(bx, by, 0.018),
            vertices=8,
            parent=plinth_root,
        )
        add_uv_sphere(
            f"Plinth_Cardinal_Stud_{deg}",
            radius=0.040 if is_sun_side else 0.030,
            mat=mat_gold,
            location=(bx, by, 0.040),
            segments=20,
            rings=12,
            parent=plinth_root,
        )

    # Turned museum brass central stanchion rising from basalt plinth to gimbal boss
    add_cylinder("Orrery_Base_Flange", radius=0.30, depth=0.055, mat=mat_brass, location=(0, 0, 0.028), vertices=64, parent=plinth_root)
    add_cylinder("Orrery_Base_Hub", radius=0.22, depth=0.14, mat=mat_brass_dark, location=(0, 0, 0.10), vertices=48, parent=plinth_root)
    add_beveled_ring("Orrery_Base_Collar_Ring", radius=0.13, width=0.055, height=0.032, mat=mat_gold, location=(0, 0, 0.18), parent=plinth_root)
    add_cylinder("Orrery_Center_Pillar", radius=0.072, depth=0.40, mat=mat_brass, location=(0, 0, 0.36), vertices=48, parent=plinth_root)
    add_beveled_ring("Orrery_Pillar_Neck_Ring", radius=0.095, width=0.036, height=0.028, mat=mat_gold, location=(0, 0, 0.48), parent=plinth_root)

    gimbal_z = 0.56  # World Z = PLINTH_TOP_Z + 0.56 = -1.22
    add_uv_sphere("Orrery_Gimbal_Boss", radius=0.115, mat=mat_gold, location=(0, 0, gimbal_z), segments=32, rings=20, parent=plinth_root)

    # MACHINED BRASS MERIDIAN CRADLE SHOE mounted solidly atop the Gimbal Boss!
    # Exact mathematical height of Meridian_Cradle_Arch's lowest world point:
    #   world_z_merid_low = ECLIPTIC_Z - merid_r = 0.24 - 1.355 = -1.115
    #   plinth_local_z_merid = -1.115 - (-1.78) = +0.665
    merid_low_local_z = (ECLIPTIC_Z - merid_r) - PLINTH_TOP_Z
    neck_h = merid_low_local_z - gimbal_z
    assert neck_h > 0.04, f"Meridian shoe neck height invalid: {neck_h}"

    # Solid machined saddle neck joining Gimbal Boss directly to Meridian Cradle Shoe (ZERO GAP!)
    add_cylinder(
        "Meridian_Shoe_Neck",
        radius=0.058,
        depth=neck_h + 0.04,
        mat=mat_brass_dark,
        location=(0, 0, gimbal_z + neck_h * 0.5),
        vertices=32,
        parent=plinth_root,
    )
    # Machined U-channel saddle block seated cleanly around Meridian_Cradle_Arch
    add_box(
        "Meridian_Shoe_Base",
        (0.16, 0.092, 0.052),
        mat_brass_dark,
        location=(0, 0, merid_low_local_z - 0.014),
        parent=plinth_root,
    )
    # Twin front & rear machined cheek plates hugging the meridian arch at y = +-0.036
    for y_sign, y_lbl in ((-1.0, "Front"), (1.0, "Rear")):
        add_box(
            f"Meridian_Shoe_Cheek_{y_lbl}",
            (0.15, 0.022, 0.082),
            mat_brass,
            location=(0, y_sign * 0.037, merid_low_local_z + 0.008),
            parent=plinth_root,
        )
    # Hammered-gold locking clamp screw & knurled knob projecting forward (-Y) on the shoe!
    add_cylinder(
        "Meridian_Shoe_Lock_Shaft",
        radius=0.018,
        depth=0.095,
        mat=mat_brass,
        location=(0, -0.042, merid_low_local_z + 0.004),
        rotation=(math.pi * 0.5, 0.0, 0.0),
        vertices=24,
        parent=plinth_root,
    )
    add_cylinder(
        "Meridian_Shoe_Lock_Knob",
        radius=0.036,
        depth=0.024,
        mat=mat_gold,
        location=(0, -0.090, merid_low_local_z + 0.004),
        rotation=(math.pi * 0.5, 0.0, 0.0),
        vertices=24,
        parent=plinth_root,
    )

    # Curved brass cradle arms supporting the horizontal ecliptic ring at X = -ecl_r and X = +ecl_r
    ecl_local_z = ECLIPTIC_Z - PLINTH_TOP_Z
    for side, sign in (("Left", -1.0), ("Right", 1.0)):
        c_data = bpy.data.curves.new(f"Cradle_Arm_{side}_Curve", type="CURVE")
        c_data.dimensions = "3D"
        c_data.bevel_depth = 0.026
        c_data.bevel_resolution = 6
        sp = c_data.splines.new("BEZIER")
        sp.bezier_points.add(2)
        p0, p1, p2 = sp.bezier_points
        p0.co = (0.0, 0.0, gimbal_z)
        p0.handle_left = (-sign * 0.25, 0.0, gimbal_z)
        p0.handle_right = (sign * 0.55, 0.0, gimbal_z)
        p1.co = (sign * (ecl_r * 0.84), 0.0, 1.06)
        p1.handle_left = (sign * (ecl_r * 0.54), 0.0, 0.65)
        p1.handle_right = (sign * (ecl_r * 1.02), 0.0, 1.40)
        p2.co = (sign * ecl_r, 0.0, ecl_local_z - 0.018)
        p2.handle_left = (sign * ecl_r, 0.0, ecl_local_z - 0.34)
        p2.handle_right = (sign * ecl_r, 0.0, ecl_local_z + 0.14)

        arm = bpy.data.objects.new(f"Cradle_Arm_{side}", c_data)
        bpy.context.collection.objects.link(arm)
        arm.parent = plinth_root
        arm.data.materials.append(mat_brass_dark)

        # Flush machined brass support collar & clamping bracket underneath the ecliptic ring!
        add_cylinder(
            f"Ecliptic_Arm_Collar_{side}",
            radius=0.052,
            depth=0.058,
            mat=mat_brass,
            location=(sign * ecl_r, 0.0, ecl_local_z - 0.036),
            vertices=32,
            parent=plinth_root,
        )
        add_beveled_ring(
            f"Ecliptic_Arm_Flange_{side}",
            radius=0.058,
            width=0.024,
            height=0.020,
            mat=mat_gold,
            location=(sign * ecl_r, 0.0, ecl_local_z - 0.020),
            segments=32,
            parent=plinth_root,
        )

    # =========================================================================
    # 7. LIGHTING RIG (ASTRONOMICALLY EXACT +X SOLAR TERMINATOR + RIM)
    # =========================================================================
    sun_ld = bpy.data.lights.new("Solar_Key_Light", type="SUN")
    sun_ld.energy = 6.8
    sun_ld.color = hex_to_linear("#FFF0CC")[:3]
    sun_ld.angle = math.radians(1.1)
    sun_light = bpy.data.objects.new("Solar_Key_Light", sun_ld)
    bpy.context.collection.objects.link(sun_light)
    sun_light.location = (6.0, 0.0, ECLIPTIC_Z)
    sun_light.rotation_euler = Vector((-1.0, 0.0, 0.0)).to_track_quat("-Z", "Y").to_euler()

    light_dir = (sun_light.rotation_euler.to_matrix() @ Vector((0, 0, -1))).normalized()
    assert light_dir.x < -0.999 and abs(light_dir.y) < 1e-4 and abs(light_dir.z) < 1e-4, f"Bad sun dir: {light_dir}"

    # Local warm amber Sun-side accent (makes brass rings & hammered gold finials glint richly!)
    pt_ld = bpy.data.lights.new("Sun_Spec_Accent", type="POINT")
    pt_ld.energy = 68.0
    pt_ld.color = hex_to_linear("#FFCE76")[:3]
    pt_ld.shadow_soft_size = 0.70
    pt_obj = bpy.data.objects.new("Sun_Spec_Accent", pt_ld)
    bpy.context.collection.objects.link(pt_obj)
    pt_obj.location = (1.92, -0.58, ECLIPTIC_Z - 0.12)

    # Gentle cool observatory skylight rim from (-X, -Y, +Z) so dark Arctic cap & night continents stay legible
    rim_ld = bpy.data.lights.new("Observatory_Cool_Rim", type="AREA")
    rim_ld.energy = 44.0
    rim_ld.color = hex_to_linear("#62A8C2")[:3]
    rim_ld.size = 4.6
    rim_obj = bpy.data.objects.new("Observatory_Cool_Rim", rim_ld)
    bpy.context.collection.objects.link(rim_obj)
    rim_obj.location = (-4.2, -4.4, 2.4)
    rim_obj.rotation_euler = (EARTH_CENTER - rim_obj.location).to_track_quat("-Z", "Y").to_euler()

    # Subtle dark-plinth warm edge grazing light (highlights brass inlays & meridian shoe while lower stone stays dark!)
    pl_ld = bpy.data.lights.new("Plinth_Brass_Glint", type="AREA")
    pl_ld.energy = 16.0
    pl_ld.color = hex_to_linear("#E8C482")[:3]
    pl_ld.size = 2.0
    pl_obj = bpy.data.objects.new("Plinth_Brass_Glint", pl_ld)
    bpy.context.collection.objects.link(pl_obj)
    pl_obj.location = (2.2, -2.8, -0.82)
    pl_obj.rotation_euler = (Vector((EARTH_CENTER.x, 0.0, PLINTH_TOP_Z + 0.35)) - pl_obj.location).to_track_quat("-Z", "Y").to_euler()

    # =========================================================================
    # 8. CINEMATIC MUSEUM-ORRERY CAMERA DOLLY / ARC (easeInOutSine)
    # =========================================================================
    cam_data = bpy.data.cameras.new("Leda_Orrery_Cam")
    cam_data.sensor_fit = "AUTO"
    cam_data.sensor_width = 36.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 100.0
    cam = bpy.data.objects.new("Leda_Orrery_Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    # Wide majestic museum framing at start -> glides smoothly closer & arcs gently toward +X/-Y
    # so tilted Earth stays cleanly left-of-center, full radiant Sun + corona stay unclipped on right,
    # and glowing Hawaii + 3D Maui pin shine prominently in bright 10:50 AM HST mid-morning sunlight!
    loc_start = Vector((0.42, -11.35, 1.15))
    loc_end = Vector((1.75, -10.30, 0.96))
    tgt_start = Vector((0.26, 0.0, 0.02))
    tgt_end = Vector((0.36, 0.0, 0.12))
    lens_start = 42.0
    lens_end = 42.5

    for f in range(1, TOTAL_FRAMES + 1):
        u = ease_in_out_sine((f - 1) / float(TOTAL_FRAMES - 1))
        loc = loc_start.lerp(loc_end, u)
        loc.x += 0.12 * math.sin(math.pi * u)
        tgt = tgt_start.lerp(tgt_end, u)
        lens_mm = lens_start + (lens_end - lens_start) * u

        aim_camera(cam, loc, tgt, lens_mm=lens_mm, dof_fstop=5.6)
        cam.keyframe_insert(data_path="location", frame=f)
        cam.keyframe_insert(data_path="rotation_euler", frame=f)
        cam.data.keyframe_insert(data_path="lens", frame=f)
        cam.data.dof.keyframe_insert(data_path="focus_distance", frame=f)

    return cam


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview-only", action="store_true", help="Render hero QA frames f001, f136, f210")
    parser.add_argument("--samples", type=int, default=28, help="EEVEE Next render samples")
    args = parser.parse_args(argv)

    t0 = time.time()
    clear_scene()
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = TOTAL_FRAMES

    # Mandatory Blender 4.2 EEVEE Next + AgX + Raytracing + Compositor Bloom & Chromatic Aberration!
    configure_eevee_studio_scene(scene, width=WIDTH, height=HEIGHT, fps=FPS, samples=args.samples)
    setup_studio_compositor(
        scene,
        bloom_threshold=1.05,
        bloom_mix=-0.30,
        bloom_size=7,
        chromatic_aberration=0.0055,
        lens_distort=-0.004,
    )
    scene.render.use_compositing = True

    make_observatory_world(scene)
    build_solstice_orrery(scene)

    frames_dir = SCRIPT_DIR / "frames_b02"
    frames_dir.mkdir(parents=True, exist_ok=True)

    if args.preview_only:
        for f_idx, fname in ((1, "preview_f001.png"), (136, "preview_f136.png"), (210, "preview_f210.png")):
            out_p = SCRIPT_DIR / fname
            scene.frame_set(f_idx)
            scene.render.filepath = str(out_p)
            bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        print(f"[PREVIEW DONE] preview_f001/f136/f210 rendered in {dt:.2f}s")
    else:
        scene.render.filepath = str(frames_dir / "frame_")
        bpy.ops.render.render(animation=True)
        dt = time.time() - t0
        print(f"[FULL RENDER DONE] {TOTAL_FRAMES} frames in {frames_dir} ({dt:.2f}s total, {dt / TOTAL_FRAMES:.3f}s/frame)")


if __name__ == "__main__":
    main()
