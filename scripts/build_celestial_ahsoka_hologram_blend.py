#!/usr/bin/env python3
"""
Pathfindr Celestial Ahsoka Hologram — 18s (540f @ 30fps) Static-Camera Native Blender 5.3 Builder
==================================================================================================
Builds the self-contained, Sunset-to-Sunrise Maui celestial Ahsoka holographic gold-particle animation:
    /Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-ahsoka/maui_heavens_ahsoka_2026_12_13.blend

Key Design Pillars (Owner-Directed + Dual Ahsoka Reference Fidelity):
  1. Static locked overhead camera (`Cam_Static_Hero`, 0.000 deg roll/tilt across all 540 frames),
     preserving exact 18.0s (540f @ 30fps, 1080x1350) Sunset-to-Sunrise timing & Maui sky coverage.
  2. Deep midnight petrol-teal space void with subtle animated nebula depth wisps (Ref 1),
     paired with multi-layer suspended-gold-particle holographic shaders (NOT flat straight beams!)
     featuring 4D Voronoi micro-sparkle, along-line luminance modulation, motion-reactive world-space
     interference, and subtle localized flicker across BOTH moving sky & static outer frame elements.
  3. Accurate, clean sidereal motion of the Milky Way (2-layer 3D suspended gold stardust cloud +
     nebula ribbon) and the Ecliptic, Celestial Equator & Local Meridian dashed holographic energy bands.
  4. Intentional structured 3D volumetric haze (radial + vertical gradient * 4D curl-like noise —
     NEVER a uniform blanket fog) + drifting 3D suspended gold dust motes + calibrated multi-tier
     Blender 5.3 Compositor Bloom / Fog Glow / delicate Star Streaks.
  5. Six bespoke, sculpted 3D holographic planetary orbs & dedicated procedural shaders:
     Moon (22.8% waxing crescent + craters + maria + earthshine), Saturn (banded orb + tilted
     multi-band translucent rings w/ Cassini Division & orbiting ice/gold particles), Jupiter
     (turbulent zonal belts + Great Red Spot vortex), Mars (iron-oxide rust regolith + Syrtis
     dark basalt + frosted polar ice cap), Venus (super-rotating pearl-gold cloud swirls + radiant
     atmospheric corona), and Mercury (heavily cratered quicksilver-gold ejecta basins).
  6. Bottom-left `STARS VISIBLE` clarified cleanly (`Live count by brightness (mag.)`, `COUNT`,
     `MAG.`, `Brightest` / `Faintest` anchors) with ZERO extra information added anywhere else.

Stage 1 (QA Keyframes + 6-Panel Planet Macro + Legend Crop + Reference Comparison):
    /opt/homebrew/bin/blender --background --python-exit-code 1 \
        --python scripts/build_celestial_ahsoka_hologram_blend.py -- \
        --render-keyframes --samples 40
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

import pathfindr_celestial_ahsoka_ui as holo_ui

DEFAULT_EPHEM = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_2026_12_13_full.json"
DEFAULT_CONST = REPO_ROOT / "output" / "celestial-heavens" / "data" / "constellation_sphere_vectors.json"
DEFAULT_LAYOUT = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_anim_layout.json"
OUT_ROOT = REPO_ROOT / "output" / "celestial-ahsoka"
DEFAULT_BLEND = OUT_ROOT / "maui_heavens_ahsoka_2026_12_13.blend"
DEFAULT_KF_DIR = OUT_ROOT / "renders" / "keyframes"
UI_SCRIPT_PATH = REPO_ROOT / "scripts" / "pathfindr_celestial_ahsoka_ui.py"

LAT_DEG = 20.7984


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Build 18s Static-Camera Ahsoka Hologram Maui Heavens .blend.")
    p.add_argument("--ephem", type=str, default=str(DEFAULT_EPHEM))
    p.add_argument("--constellations", type=str, default=str(DEFAULT_CONST))
    p.add_argument("--layout", type=str, default=str(DEFAULT_LAYOUT))
    p.add_argument("--out-blend", type=str, default=str(DEFAULT_BLEND))
    p.add_argument("--kf-dir", type=str, default=str(DEFAULT_KF_DIR))
    p.add_argument("--render-keyframes", action="store_true")
    p.add_argument("--samples", type=int, default=40)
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


def _add_safe_driver(target_owner, prop_name: str, ctrl_ob, ctrl_prop: str, index: int = -1):
    """Zero-Python Blender AVERAGE single-property driver (works even with Auto Run Scripts = OFF)."""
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


def _configure_cycles_and_agx(scene, res_x: int = 1080, res_y: int = 1350, samples: int = 40):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 1
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.volume_bounces = 0
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.sample_clamp_direct = 18.0
    scene.cycles.sample_clamp_indirect = 6.0
    scene.cycles.adaptive_threshold = 0.022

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

    # AgX preserves rich saturated gold highlights transitioning gracefully to luminous champagne-white!
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.05
    scene.view_settings.gamma = 1.0
    return used_backend


def _project_xyz_py(ex: float, ey: float, ez: float, lst_deg: float, lat_deg: float = LAT_DEG):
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


# ==============================================================================
# SHADER UTILITY HELPERS (CLEAN NODE MATH)
# ==============================================================================

def _new_material(name: str):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    mat.node_tree.nodes.clear()
    return mat, mat.node_tree


def _smath(nodes, links, op, a, b=None, clamp: bool = False):
    nd = nodes.new("ShaderNodeMath")
    nd.operation = op
    nd.use_clamp = clamp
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


def _smap(nodes, links, val, fmin, fmax, tmin, tmax, clamp=True, interp="LINEAR"):
    nd = nodes.new("ShaderNodeMapRange")
    nd.clamp = clamp
    nd.interpolation_type = interp
    if isinstance(val, (int, float)):
        nd.inputs["Value"].default_value = float(val)
    else:
        links.new(val, nd.inputs["Value"])
    nd.inputs["From Min"].default_value = float(fmin)
    nd.inputs["From Max"].default_value = float(fmax)
    nd.inputs["To Min"].default_value = float(tmin)
    nd.inputs["To Max"].default_value = float(tmax)
    return nd.outputs["Result"]


def _svmath(nodes, links, op, a, b=None, scale_val=None):
    nd = nodes.new("ShaderNodeVectorMath")
    nd.operation = op
    if isinstance(a, (tuple, list)):
        nd.inputs[0].default_value = tuple(a)
    else:
        links.new(a, nd.inputs[0])
    if b is not None:
        if isinstance(b, (tuple, list)):
            nd.inputs[1].default_value = tuple(b)
        else:
            links.new(b, nd.inputs[1])
    if scale_val is not None and "Scale" in nd.inputs:
        if isinstance(scale_val, (int, float)):
            nd.inputs["Scale"].default_value = float(scale_val)
        else:
            links.new(scale_val, nd.inputs["Scale"])
    return nd.outputs["Vector"] if "Vector" in nd.outputs else nd.outputs["Value"]


def _color_ramp(nodes, links, fac_sock, stops, interp="B_SPLINE"):
    cr = nodes.new("ShaderNodeValToRGB")
    cr.color_ramp.interpolation = interp
    elems = cr.color_ramp.elements
    while len(elems) > 2:
        elems.remove(elems[-1])
    for i, (pos, hex_or_rgba) in enumerate(stops):
        el = elems[i] if i < 2 else elems.new(float(pos))
        el.position = float(pos)
        if isinstance(hex_or_rgba, str):
            el.color = holo_ui.hex_to_linear_rgba(hex_or_rgba)
        else:
            el.color = tuple(hex_or_rgba)
    links.new(fac_sock, cr.inputs["Fac"])
    return cr.outputs["Color"]


def _make_holo_time_node(nodes, ctrl_ob):
    nt = nodes.new("ShaderNodeValue")
    nt.name = "Holo_Time_Val"
    nt.outputs[0].default_value = 0.0
    _add_safe_driver(nt.outputs[0], "default_value", ctrl_ob, "holo_time")
    return nt.outputs[0]


def _make_ctrl_value(nodes, ctrl_ob, prop_name: str, default: float = 1.0):
    nv = nodes.new("ShaderNodeValue")
    nv.name = f"Ctrl_{prop_name}"
    nv.outputs[0].default_value = float(default)
    _add_safe_driver(nv.outputs[0], "default_value", ctrl_ob, prop_name)
    return nv.outputs[0]


# ==============================================================================
# 1. AHSOKA DEEP MIDNIGHT-TEAL SPACE VOID + SUSPENDED GOLD-PARTICLE HOLO SHADERS
# ==============================================================================

def _build_ahsoka_void_material(name: str, ctrl_ob, disc_cx: float, disc_cy: float, disc_r: float, with_alpha: bool = False):
    """
    Deep nocturnal midnight petrol-teal space void matching Ref 1 (Ahsoka credits map):
    Abyssal dark navy-teal (#01060A) enriched with slow-breathing deep teal nebula clouds
    (#051E2A -> #0B3547) inside the celestial disc and velvety edge falloff, ZERO flat grey!
    Evaluated purely in world Position so knockout pads match the void seamlessly (zero grey boxes!).
    """
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Void_BSDF"
    n_bsdf.inputs["Roughness"].default_value = 0.94
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.06
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    if with_alpha:
        # Soft radial-feathered knockout alpha so labels float effortlessly over subtle Milky Way mist (zero hard dark boxes!)
        n_oinfo = nodes.new("ShaderNodeObjectInfo")
        n_tc_ko = nodes.new("ShaderNodeTexCoord")
        n_ko_sep = nodes.new("ShaderNodeSeparateXYZ")
        links.new(n_tc_ko.outputs["Generated"], n_ko_sep.inputs["Vector"])
        # Generated UV on pill pad is [0..1] -> center (0.5, 0.5), distance in [0..0.5]
        kdx = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_ko_sep.outputs["X"], 0.5), 2.0)
        kdy = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_ko_sep.outputs["Y"], 0.5), 2.0)
        kr = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", kdx, kdx), _smath(nodes, links, "MULTIPLY", kdy, kdy)))
        k_feather = _smap(nodes, links, kr, 0.38, 0.98, 0.84, 0.0, clamp=True, interp="SMOOTHSTEP")
        links.new(_smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Alpha"], k_feather, clamp=True), n_bsdf.inputs["Alpha"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    t_sock = _make_holo_time_node(nodes, ctrl_ob)

    # Radial disc mask (stronger deep-teal nebula richness inside & near the sky aperture!)
    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_geom.outputs["Position"], n_sep.inputs["Vector"])
    dx = _smath(nodes, links, "SUBTRACT", n_sep.outputs["X"], disc_cx)
    dy = _smath(nodes, links, "SUBTRACT", n_sep.outputs["Y"], disc_cy)
    r2 = _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", dx, dx), _smath(nodes, links, "MULTIPLY", dy, dy))
    r_m = _smath(nodes, links, "SQRT", r2)
    radial_neb = _smap(nodes, links, r_m, 0.0, disc_r * 1.48, 1.0, 0.28, clamp=True, interp="SMOOTHSTEP")

    # Multi-octave drifting deep petrol-teal nebula wisps (Ref 1 atmospheric depth!)
    n_neb1 = nodes.new("ShaderNodeTexNoise")
    n_neb1.noise_dimensions = "4D"
    n_neb1.inputs["Scale"].default_value = 6.2
    n_neb1.inputs["Detail"].default_value = 6.0
    n_neb1.inputs["Roughness"].default_value = 0.62
    n_neb1.inputs["Distortion"].default_value = 0.85
    links.new(n_geom.outputs["Position"], n_neb1.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.025), n_neb1.inputs["W"])

    n_neb2 = nodes.new("ShaderNodeTexNoise")
    n_neb2.noise_dimensions = "4D"
    n_neb2.inputs["Scale"].default_value = 18.5
    n_neb2.inputs["Detail"].default_value = 7.0
    n_neb2.inputs["Roughness"].default_value = 0.68
    n_neb2.inputs["Distortion"].default_value = 0.45
    links.new(n_geom.outputs["Position"], n_neb2.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.045), n_neb2.inputs["W"])

    n_fine = nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 180.0
    n_fine.inputs["Detail"].default_value = 6.0
    n_fine.inputs["Roughness"].default_value = 0.75
    links.new(n_geom.outputs["Position"], n_fine.inputs["Vector"])

    neb_blend = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_neb1.outputs["Factor"], 0.66),
        _smath(nodes, links, "MULTIPLY", n_neb2.outputs["Factor"], 0.34),
    )
    neb_shaped = _smap(nodes, links, neb_blend, 0.36, 0.72, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")
    neb_masked = _smath(nodes, links, "MULTIPLY", neb_shaped, radial_neb)

    # Rich midnight-teal cosmic color ramp matching Ref 1's iconic deep petrol-teal abyss & nebula clouds!
    neb_col = _color_ramp(nodes, links, neb_masked, [
        (0.00, "#020A10"),
        (0.26, "#041620"),
        (0.58, "#082938"),
        (0.84, "#0F4054"),
        (1.00, "#175870"),
    ])

    # Subtle micro-grain variation so void never looks flat/banded
    grain_v = _smap(nodes, links, n_fine.outputs["Factor"], 0.25, 0.75, 0.90, 1.10, clamp=True)
    n_hsv = nodes.new("ShaderNodeHueSaturation")
    links.new(neb_col, n_hsv.inputs["Color"])
    links.new(grain_v, n_hsv.inputs["Value"])
    links.new(n_hsv.outputs["Color"], n_bsdf.inputs["Base Color"])

    # Rich deep-teal nebula self-luminance so Ref 1 petrol-teal depth reads clearly under AgX!
    links.new(n_hsv.outputs["Color"], n_bsdf.inputs["Emission Color"])
    em_str = _smap(nodes, links, neb_masked, 0.0, 1.0, 0.14, 0.52, clamp=True)
    links.new(em_str, n_bsdf.inputs["Emission Strength"])

    return mat


def _build_ahsoka_holo_gold_material(
    name: str,
    ctrl_ob,
    base_emission: float = 2.1,
    hot_emission: float = 4.6,
    particle_scale: float = 1350.0,
    particle_contrast: float = 0.55,
    flow_scale: float = 26.0,
    flicker_depth: float = 0.26,
    flicker_speed: float = 1.15,
    scanline_strength: float = 0.14,
    cyan_accent: float = 0.05,
    opacity: float = 1.0,
    metallic: float = 0.86,
    roughness: float = 0.25,
    deep_hex: str = "#8C5914",
    mid_hex: str = "#F0BE4F",
    hot_hex: str = "#FFF4CE",
    cyan_hex: str = "#5CE0FF",
    phase_seed: float = 0.0,
):
    """
    Signature Ahsoka Holographic Suspended-Gold-Particle Shader (Ref 1 + Ref 2 synthesis):
      - NEVER a flat straight beam!
      - Layer 1: High-frequency 4D Voronoi micro-particles (suspended gold dust caught in laser light)
      - Layer 2: Organic medium-scale 4D distorted fBM along-line energy pockets (Ref 1 luminance variation)
      - Layer 3: Localized multi-lobe 4D holographic flicker & motion-reactive world-space interference
      - Layer 4: Subtle patchy holographic projection scan-ripple (modulated by noise, never a blanket stripe!)
      - Layer 5: Metallic 22k gold BSDF + multi-stop emissive gold ramp + subtle Seatos cyan edge scatter
    """
    mat, nt = _new_material(name)
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Holo_BSDF"
    n_bsdf.inputs["Metallic"].default_value = float(metallic)
    n_bsdf.inputs["Roughness"].default_value = float(roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.55
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_alpha = nodes.new("ShaderNodeValue")
    n_alpha.name = "Ink_Alpha_Value"
    n_alpha.outputs[0].default_value = float(opacity)

    n_geom = nodes.new("ShaderNodeNewGeometry")
    pos = n_geom.outputs["Position"]
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)
    flick_ctrl = _make_ctrl_value(nodes, ctrl_ob, "flicker_amount", 1.0)

    # Shift time by phase_seed so different layers shimmer organically out-of-phase
    t_shifted = _smath(nodes, links, "ADD", t_sock, phase_seed)

    # 1. Suspended Gold Micro-Particle Granularity (4D Voronoi F1 inverted -> tiny glittering motes!)
    n_vor = nodes.new("ShaderNodeTexVoronoi")
    n_vor.voronoi_dimensions = "4D"
    n_vor.feature = "F1"
    n_vor.inputs["Scale"].default_value = float(particle_scale)
    n_vor.inputs["Randomness"].default_value = 0.92
    links.new(pos, n_vor.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 0.42), n_vor.inputs["W"])
    # Sharp bright gold motes + subtle dark inter-grain micro-gaps
    mote_spark = _smap(nodes, links, n_vor.outputs["Distance"], 0.08, 0.58, 1.38, 0.62, clamp=True, interp="SMOOTHSTEP")
    mote_factor = _smath(
        nodes, links, "ADD",
        1.0 - float(particle_contrast),
        _smath(nodes, links, "MULTIPLY", mote_spark, float(particle_contrast)),
    )

    # 2. Organic Along-Line Energy Density & Hotspots (Ref 1 non-uniform molten gold arcs!)
    n_flow = nodes.new("ShaderNodeTexNoise")
    n_flow.noise_dimensions = "4D"
    n_flow.inputs["Scale"].default_value = float(flow_scale)
    n_flow.inputs["Detail"].default_value = 5.0
    n_flow.inputs["Roughness"].default_value = 0.58
    n_flow.inputs["Distortion"].default_value = 0.75
    links.new(pos, n_flow.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 0.24), n_flow.inputs["W"])
    flow_shaped = _smap(nodes, links, n_flow.outputs["Factor"], 0.28, 0.74, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    # 3. Localized Subtle Holographic Flicker (two spatial lobes so different parts breathe/flicker!)
    n_fl1 = nodes.new("ShaderNodeTexNoise")
    n_fl1.noise_dimensions = "4D"
    n_fl1.inputs["Scale"].default_value = 6.5
    n_fl1.inputs["Detail"].default_value = 3.0
    links.new(pos, n_fl1.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, float(flicker_speed)), n_fl1.inputs["W"])

    n_fl2 = nodes.new("ShaderNodeTexNoise")
    n_fl2.noise_dimensions = "4D"
    n_fl2.inputs["Scale"].default_value = 19.0
    n_fl2.inputs["Detail"].default_value = 2.0
    links.new(pos, n_fl2.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, float(flicker_speed) * 2.35), n_fl2.inputs["W"])

    fl_mix = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_fl1.outputs["Factor"], 0.62),
        _smath(nodes, links, "MULTIPLY", n_fl2.outputs["Factor"], 0.38),
    )
    # Center around 0.0 in [-1, +1], scale by flicker_depth * flick_ctrl
    fl_signed = _smap(nodes, links, fl_mix, 0.26, 0.74, -1.0, 1.0, clamp=True)
    fl_delta = _smath(nodes, links, "MULTIPLY", fl_signed, _smath(nodes, links, "MULTIPLY", float(flicker_depth), flick_ctrl))
    fl_mult = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, fl_delta), 0.42)

    # 4. Patchy Holographic Scan-Ripple (modulated by noise -> subtle laser interference, never uniform stripes!)
    n_wave = nodes.new("ShaderNodeTexWave")
    n_wave.wave_type = "BANDS"
    n_wave.bands_direction = "Y"
    n_wave.wave_profile = "SIN"
    n_wave.inputs["Scale"].default_value = 62.0
    n_wave.inputs["Distortion"].default_value = 1.6
    n_wave.inputs["Detail"].default_value = 2.0
    links.new(pos, n_wave.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 2.2), n_wave.inputs["Phase Offset"])

    scan_patch = _smath(nodes, links, "MULTIPLY", n_wave.outputs["Factor"], flow_shaped)
    scan_mult = _smath(
        nodes, links, "ADD",
        1.0 - float(scanline_strength) * 0.5,
        _smath(nodes, links, "MULTIPLY", scan_patch, float(scanline_strength)),
    )

    # Combine energy signal (0..1+) for BOTH color temperature AND emission intensity!
    energy_norm = _smath(nodes, links, "MULTIPLY", flow_shaped, mote_factor, clamp=False)
    energy_norm_c = _smap(nodes, links, energy_norm, 0.12, 1.15, 0.0, 1.0, clamp=True)

    gold_col = _color_ramp(nodes, links, energy_norm_c, [
        (0.00, deep_hex),
        (0.38, mid_hex),
        (0.76, "#F9D97C"),
        (1.00, hot_hex),
    ])

    # Optional subtle Seatos ice-cyan holographic interference edge tint (Ref 2 synergy!)
    if cyan_accent > 0.001:
        n_fres = nodes.new("ShaderNodeLayerWeight")
        n_fres.inputs["Blend"].default_value = 0.28
        cyan_fac = _smath(
            nodes, links, "MULTIPLY",
            _smath(nodes, links, "MULTIPLY", n_fres.outputs["Facing"], float(cyan_accent)),
            _smap(nodes, links, n_fl2.outputs["Factor"], 0.35, 0.75, 0.3, 1.0, clamp=True),
            clamp=True,
        )
        n_cmix = nodes.new("ShaderNodeMix")
        n_cmix.data_type = "RGBA"
        n_cmix.inputs[7].default_value = holo_ui.hex_to_linear_rgba(cyan_hex)
        links.new(cyan_fac, n_cmix.inputs[0])
        links.new(gold_col, n_cmix.inputs[6])
        final_col = n_cmix.outputs[2]
    else:
        final_col = gold_col

    links.new(final_col, n_bsdf.inputs["Base Color"])
    links.new(final_col, n_bsdf.inputs["Emission Color"])

    # Emission Strength: base -> hot modulated by particle sparkle, localized flicker, scan ripple, and master glow_gain!
    em_interp = _smap(nodes, links, energy_norm_c, 0.0, 1.0, float(base_emission), float(hot_emission), clamp=True)
    em_mod = _smath(nodes, links, "MULTIPLY", em_interp, fl_mult)
    em_mod = _smath(nodes, links, "MULTIPLY", em_mod, scan_mult)
    em_mod = _smath(nodes, links, "MULTIPLY", em_mod, glow_gain)
    links.new(em_mod, n_bsdf.inputs["Emission Strength"])

    # Slight holographic micro-transparency variation in quietest particle pockets (when particle_contrast > 0.35)
    # Keep typography crisp; sky labels read per-object animated Alpha (`ob.color[3]`) so ALL 96 labels share 1 fast shader!
    if name.startswith("Mat_Holo_SkyLbl"):
        n_oinfo_a = nodes.new("ShaderNodeObjectInfo")
        links.new(n_oinfo_a.outputs["Alpha"], n_bsdf.inputs["Alpha"])
    elif particle_contrast >= 0.48 and not name.startswith("Mat_Holo_Typo"):
        p_alpha = _smap(nodes, links, mote_factor, 0.55, 1.15, 0.76, 1.0, clamp=True)
        eff_alpha = _smath(nodes, links, "MULTIPLY", n_alpha.outputs[0], p_alpha, clamp=True)
        links.new(eff_alpha, n_bsdf.inputs["Alpha"])
    else:
        links.new(n_alpha.outputs[0], n_bsdf.inputs["Alpha"])

    # Fine gold-dust micro-bump so directional projector light catches physical facets too!
    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.09
    n_bump.inputs["Distance"].default_value = 0.00015
    links.new(n_vor.outputs["Distance"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])

    return mat


def _build_milky_way_stardust_material(ctrl_ob):
    """
    Whisper-Soft Ethereal Milky Way Micro-Stardust Shader:
    Quiet, restrained, deep bronze-gold & cosmic ice-teal micro-motes strictly BELOW optical bloom
    threshold so the Milky Way reads as an elegant translucent galactic river that NEVER overpowers
    constellations (Cygnus, Lyra, Aquila, Sagitta) or sky labels!
    """
    mat, nt = _new_material("Mat_Holo_MilkyWay_Dust")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.75
    n_bsdf.inputs["Roughness"].default_value = 0.35
    n_bsdf.inputs["Alpha"].default_value = 0.72
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_oinfo = nodes.new("ShaderNodeObjectInfo")
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    # Gentle per-mote shimmer well below bloom clipping!
    tw_phase = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Random"], 6.28318),
        _smath(nodes, links, "MULTIPLY", t_sock, 1.85),
    )
    tw_sin = _smap(nodes, links, _smath(nodes, links, "SINE", tw_phase), -1.0, 1.0, 0.25, 1.15, clamp=True)

    n_cloud = nodes.new("ShaderNodeTexNoise")
    n_cloud.noise_dimensions = "4D"
    n_cloud.inputs["Scale"].default_value = 22.0
    n_cloud.inputs["Detail"].default_value = 4.0
    n_cloud.inputs["Distortion"].default_value = 0.65
    links.new(n_geom.outputs["Position"], n_cloud.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.28), n_cloud.inputs["W"])

    cloud_f = _smap(nodes, links, n_cloud.outputs["Factor"], 0.30, 0.74, 0.32, 1.15, clamp=True)
    # Restrained smoky antique bronze-gold + subtle deep cosmic Seatos teal-silver stardust!
    col_pick = _color_ramp(nodes, links, n_oinfo.outputs["Random"], [
        (0.00, "#4B3B1E"),
        (0.32, "#876528"),
        (0.68, "#B88E42"),
        (0.86, "#DFBC6E"),
        (0.94, "#4C8FA6"),
        (1.00, "#EBD294"),
    ], interp="LINEAR")

    links.new(col_pick, n_bsdf.inputs["Base Color"])
    links.new(col_pick, n_bsdf.inputs["Emission Color"])

    # Strictly restrained emission (~0.48) so Milky Way NEVER blooms into a solid glittering wall!
    em_v = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", tw_sin, cloud_f), 0.52)
    em_v = _smath(nodes, links, "MULTIPLY", em_v, glow_gain)
    links.new(em_v, n_bsdf.inputs["Emission Strength"])
    return mat


def _build_milky_way_ribbon_material(ctrl_ob):
    """Zero-variance additive volumetric-feeling golden-teal galactic haze wisps beneath Milky Way motes."""
    mat, nt = _new_material("Mat_Holo_MilkyWay_Ribbon")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_tc = nodes.new("ShaderNodeTexCoord")
    t_sock = _make_holo_time_node(nodes, ctrl_ob)

    # Smooth radial Gaussian falloff per wisp disc (zero hard circle edges!)
    n_rsep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_tc.outputs["Object"], n_rsep.inputs["Vector"])
    r_loc = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_rsep.outputs["X"], n_rsep.outputs["X"]), _smath(nodes, links, "MULTIPLY", n_rsep.outputs["Y"], n_rsep.outputs["Y"])))
    rad_soft = _smap(nodes, links, r_loc, 0.0, 1.0, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")

    n_n = nodes.new("ShaderNodeTexNoise")
    n_n.inputs["Scale"].default_value = 22.0
    n_n.inputs["Detail"].default_value = 4.0
    n_n.inputs["Distortion"].default_value = 0.85
    n_shift = nodes.new("ShaderNodeCombineXYZ")
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.012), n_shift.inputs["Z"])
    links.new(_svmath(nodes, links, "ADD", n_geom.outputs["Position"], n_shift.outputs["Vector"]), n_n.inputs["Vector"])

    col = _color_ramp(nodes, links, n_n.outputs["Factor"], [
        (0.25, "#0E3C4C"),
        (0.55, "#5A5536"),
        (0.80, "#BA8A36"),
    ])
    links.new(col, n_em.inputs["Color"])

    alpha = _smath(nodes, links, "MULTIPLY", rad_soft, _smap(nodes, links, n_n.outputs["Factor"], 0.32, 0.78, 0.0, 0.14, clamp=True, interp="SMOOTHSTEP"))
    links.new(alpha, n_em.inputs["Strength"])
    return mat


def _build_suspended_dust_material(ctrl_ob):
    """
    Zero-variance additive floating 3D Suspended Gold & Ice-Cyan Dust Motes hovering gently
    in the projection chamber above the map — Ref 2 airborne gold particles catching light!
    """
    mat, nt = _new_material("Mat_Holo_Suspended_Dust")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    n_oinfo = nodes.new("ShaderNodeObjectInfo")
    n_lw = nodes.new("ShaderNodeLayerWeight")
    n_lw.inputs["Blend"].default_value = 0.45
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    # Soft bokeh-like radial edge fade on each tiny sphere via Facing
    soft_core = _smath(nodes, links, "POWER", _smath(nodes, links, "SUBTRACT", 1.0, n_lw.outputs["Facing"], clamp=True), 1.7)

    # Gentle organic drift shimmer per dust mote
    ph = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Random"], 12.566),
        _smath(nodes, links, "MULTIPLY", t_sock, 1.45),
    )
    tw = _smap(nodes, links, _smath(nodes, links, "SINE", ph), -1.0, 1.0, 0.15, 1.0, clamp=True)

    # 82% warm molten/champagne gold particles, 18% pale Seatos cyan-ice dust glints!
    col = _color_ramp(nodes, links, n_oinfo.outputs["Random"], [
        (0.00, "#C48828"),
        (0.40, "#F5CA60"),
        (0.75, "#FFF4CC"),
        (0.84, "#7CE4FF"),
        (1.00, "#FFEBB0"),
    ], interp="LINEAR")
    links.new(col, n_em.inputs["Color"])

    em_s = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", soft_core, _smath(nodes, links, "MULTIPLY", tw, 3.6)), glow_gain)
    links.new(em_s, n_em.inputs["Strength"])
    return mat


def _build_holo_volume_material(ctrl_ob, disc_cx: float, disc_cy: float, disc_r: float):
    """
    Zero-Variance Additive Volumetric Hologram Atmosphere (ILM Optical Mist Technique):
      - AddShader(Transparent, Emission * structured_mist_density) has ZERO stochastic ray-splitting!
      - Renders ~8x faster in Cycles Metal/OptiX with silky clean atmospheric depth!
      - Radial disc gradient * 4D curl-distorted wisp noise * Seatos cyan-teal & warm amber scatter.
    """
    mat, nt = _new_material("Mat_Holo_Volume_Chamber")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    n_geom = nodes.new("ShaderNodeNewGeometry")
    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_geom.outputs["Position"], n_sep.inputs["Vector"])

    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    vol_ctrl = _make_ctrl_value(nodes, ctrl_ob, "volume_density", 1.0)

    dx = _smath(nodes, links, "SUBTRACT", n_sep.outputs["X"], disc_cx)
    dy = _smath(nodes, links, "SUBTRACT", n_sep.outputs["Y"], disc_cy)
    r_m = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", dx, dx), _smath(nodes, links, "MULTIPLY", dy, dy)))
    rad_g = _smap(nodes, links, r_m, disc_r * 0.08, disc_r * 1.38, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")

    n_vn = nodes.new("ShaderNodeTexNoise")
    n_vn.noise_dimensions = "4D"
    n_vn.inputs["Scale"].default_value = 8.4
    n_vn.inputs["Detail"].default_value = 4.0
    n_vn.inputs["Roughness"].default_value = 0.60
    n_vn.inputs["Distortion"].default_value = 1.25
    links.new(n_geom.outputs["Position"], n_vn.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.14), n_vn.inputs["W"])
    wisp = _smap(nodes, links, n_vn.outputs["Factor"], 0.44, 0.80, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    n_cm = nodes.new("ShaderNodeTexNoise")
    n_cm.noise_dimensions = "4D"
    n_cm.inputs["Scale"].default_value = 4.6
    n_cm.inputs["Detail"].default_value = 3.0
    links.new(n_geom.outputs["Position"], n_cm.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.09), n_cm.inputs["W"])

    mist_col = _color_ramp(nodes, links, n_cm.outputs["Factor"], [
        (0.28, "#0F4D66"),  # Deep Seatos cyan-teal hologram mist
        (0.55, "#287C94"),  # Luminous ice-teal scatter
        (0.82, "#B88A3E"),  # Warm golden projector dust haze
    ])
    links.new(mist_col, n_em.inputs["Color"])

    em_v = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", rad_g, wisp), _smath(nodes, links, "MULTIPLY", 0.24, vol_ctrl))
    links.new(em_v, n_em.inputs["Strength"])
    return mat


# ==============================================================================
# 2. SIX BESPOKE, HIGH-CRAFT HOLOGRAPHIC PLANETARY SHADERS (NO CHEAPING OUT!)
# ==============================================================================

def _holo_planet_common_shell(nodes, links, obj_co, t_sock, glow_gain, rim_hex, scan_scale=52.0, rim_boost=2.4):
    """
    Shared Ahsoka holographic optical envelope for all 6 planets:
      - Crisp Fresnel holographic rim energy shell
      - Fine subtle horizontal holographic micro-scanlines
      - Delicate suspended-particle sparkle modulation
    Returns `(fresnel_rim_01, holo_flicker_mult, scan_mod)` so each planet integrates it
    authentically on top of its real planetary geology / atmosphere!
    """
    n_lw = nodes.new("ShaderNodeLayerWeight")
    n_lw.inputs["Blend"].default_value = 0.36
    fres = _smath(nodes, links, "POWER", n_lw.outputs["Facing"], 2.15)

    # Fine planetary holographic micro-scanlines (Object Y so they stay crisp across the orb!)
    n_sc = nodes.new("ShaderNodeTexWave")
    n_sc.wave_type = "BANDS"
    n_sc.bands_direction = "Y"
    n_sc.wave_profile = "SIN"
    n_sc.inputs["Scale"].default_value = float(scan_scale)
    n_sc.inputs["Distortion"].default_value = 0.25
    links.new(obj_co, n_sc.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 2.8), n_sc.inputs["Phase Offset"])
    scan_mod = _smap(nodes, links, n_sc.outputs["Factor"], 0.0, 1.0, 0.84, 1.12, clamp=True)

    # Subtle suspended gold-dust sparkle & localized shimmer
    n_sp = nodes.new("ShaderNodeTexVoronoi")
    n_sp.voronoi_dimensions = "4D"
    n_sp.inputs["Scale"].default_value = 26.0
    links.new(obj_co, n_sp.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.55), n_sp.inputs["W"])
    spark = _smap(nodes, links, n_sp.outputs["Distance"], 0.05, 0.45, 1.28, 0.88, clamp=True)

    n_fl = nodes.new("ShaderNodeTexNoise")
    n_fl.noise_dimensions = "4D"
    n_fl.inputs["Scale"].default_value = 3.5
    links.new(obj_co, n_fl.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 1.3), n_fl.inputs["W"])
    flick = _smap(nodes, links, n_fl.outputs["Factor"], 0.25, 0.75, 0.86, 1.16, clamp=True)

    mod = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", scan_mod, spark), flick)
    mod = _smath(nodes, links, "MULTIPLY", mod, glow_gain)
    return fres, mod, holo_ui.hex_to_linear_rgba(rim_hex), float(rim_boost)


def _build_planet_moon_shader(ctrl_ob):
    """
    MOON (22.8% Waxing Crescent):
    Analytical lunar phase terminator + multi-scale Voronoi impact craters + basaltic Maria
    (Sea of Tranquility / Oceanus Procellarum) + pearlescent champagne-silver sunlit crescent +
    deep holographic sapphire-teal earthshine nightside + crisp golden-silver limb halo!
    """
    mat, nt = _new_material("Mat_Holo_Planet_Moon")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.52
    n_bsdf.inputs["Roughness"].default_value = 0.46
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    obj = n_tc.outputs["Object"]
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(obj, n_sep.inputs["Vector"])

    # Un-squash local Z (mesh z_squash=0.22) so u_vec is a true 3D unit sphere!
    n_os = nodes.new("ShaderNodeSeparateXYZ")
    links.new(obj, n_os.inputs["Vector"])
    u_comb = nodes.new("ShaderNodeCombineXYZ")
    links.new(_smath(nodes, links, "MULTIPLY", n_os.outputs["X"], 217.4), u_comb.inputs["X"])
    links.new(_smath(nodes, links, "MULTIPLY", n_os.outputs["Y"], 217.4), u_comb.inputs["Y"])
    links.new(_smath(nodes, links, "MULTIPLY", n_os.outputs["Z"], 217.4 / 0.22), u_comb.inputs["Z"])
    u_vec = u_comb.outputs["Vector"]
    u_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(u_vec, u_sep.inputs["Vector"])

    # Exact analytical 22.8% waxing crescent terminator: cos(phase_angle) = 2*0.228 - 1 = -0.544!
    # Sun vector in local sphere coords = (+0.839, 0, -0.544) -> lit where dot(u_vec, sun) > 0!
    sun_dot = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", u_sep.outputs["X"], 0.839),
        _smath(nodes, links, "MULTIPLY", u_sep.outputs["Z"], -0.544),
    )

    # Multi-scale Lunar Maria (large dark basaltic basins) + Impact Craters (Voronoi rings + micro-pits)
    n_maria = nodes.new("ShaderNodeTexNoise")
    n_maria.inputs["Scale"].default_value = 2.6
    n_maria.inputs["Detail"].default_value = 6.0
    n_maria.inputs["Roughness"].default_value = 0.62
    n_maria.inputs["Distortion"].default_value = 0.35
    links.new(u_vec, n_maria.inputs["Vector"])
    maria_fac = _smap(nodes, links, n_maria.outputs["Factor"], 0.36, 0.66, 0.34, 1.0, clamp=True, interp="SMOOTHSTEP")

    n_cr1 = nodes.new("ShaderNodeTexVoronoi")
    n_cr1.inputs["Scale"].default_value = 8.0
    links.new(u_vec, n_cr1.inputs["Vector"])
    cr1_rim = _smap(nodes, links, n_cr1.outputs["Distance"], 0.08, 0.48, 0.48, 1.25, clamp=True)

    n_cr2 = nodes.new("ShaderNodeTexVoronoi")
    n_cr2.inputs["Scale"].default_value = 22.0
    links.new(u_vec, n_cr2.inputs["Vector"])
    cr2_rim = _smap(nodes, links, n_cr2.outputs["Distance"], 0.05, 0.42, 0.68, 1.18, clamp=True)

    surf_detail = _smath(nodes, links, "MULTIPLY", maria_fac, _smath(nodes, links, "MULTIPLY", cr1_rim, cr2_rim))

    # Terminator modulated subtly by crater relief (jagged sunlit crater rims along the crescent!)
    term_raw = _smath(nodes, links, "ADD", sun_dot, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", cr1_rim, 0.9), 0.12))
    lit_mask = _smap(nodes, links, term_raw, -0.04, 0.14, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    # Sunlit crescent palette: rich cratered champagne-silver with clear dark basalt Maria contrast!
    lit_col = _color_ramp(nodes, links, _smap(nodes, links, surf_detail, 0.25, 1.15, 0.0, 1.0, clamp=True), [
        (0.00, "#5B5342"),  # Lunar Maria basalt in deep champagne-pewter
        (0.45, "#CBB78E"),  # Highland regolith warm silver-gold
        (0.80, "#F5E4BE"),  # Bright crater ejecta
        (1.00, "#FFF9E8"),  # Peak specular rim
    ])

    # Nightside holographic earthshine: deep restrained sapphire-teal (never washes out the crescent!)
    dark_col = _color_ramp(nodes, links, _smap(nodes, links, surf_detail, 0.25, 1.15, 0.0, 1.0, clamp=True), [
        (0.00, "#030F17"),
        (0.55, "#082535"),
        (1.00, "#164E66"),
    ])

    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    links.new(lit_mask, n_pmix.inputs[0])
    links.new(dark_col, n_pmix.inputs[6])
    links.new(lit_col, n_pmix.inputs[7])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#F5D788", scan_scale=28.0, rim_boost=1.65)

    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.72, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])

    # Calibrated for AgX: crisp detailed craters on lit crescent (2.10), quiet sapphire earthshine (0.28)!
    base_em = _smap(nodes, links, lit_mask, 0.0, 1.0, 0.28, 2.10, clamp=True)
    rim_em = _smath(nodes, links, "MULTIPLY", fres, rim_boost)
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", base_em, rim_em), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.45
    n_bump.inputs["Distance"].default_value = 0.0004
    links.new(surf_detail, n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_saturn_shaders(ctrl_ob):
    """
    SATURN:
      1. `Mat_Holo_Planet_Saturn_Orb`: Banded pale butterscotch-champagne & antique-gold gas giant
         with subtle zonal jet turbulence, north polar hexagon tint, and warm holographic Fresnel rim.
      2. `Mat_Holo_Planet_Saturn_Rings`: Concentric holographic ice-and-gold rings with authentic
         translucent C-ring, radiant B-ring, razor-crisp dark CASSINI DIVISION gap, outer A-ring,
         and orbiting suspended Voronoi gold-ice ringlet particles!
    """
    # --- 1. SATURN ORB ---
    mat_o, nt = _new_material("Mat_Holo_Planet_Saturn_Orb")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.65
    n_bsdf.inputs["Roughness"].default_value = 0.30
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=425.0)
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    u_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(u_vec, u_sep.inputs["Vector"])

    # Gentle zonal jet distortion along latitude (Y axis on our tilted orb!)
    n_turb = nodes.new("ShaderNodeTexNoise")
    n_turb.noise_dimensions = "4D"
    n_turb.inputs["Scale"].default_value = 3.8
    n_turb.inputs["Detail"].default_value = 5.0
    links.new(u_vec, n_turb.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.14), n_turb.inputs["W"])

    lat_w = _smath(nodes, links, "ADD", u_sep.outputs["Y"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_turb.outputs["Factor"], 0.5), 0.16))
    band_wave = _smap(nodes, links, _smath(nodes, links, "SINE", _smath(nodes, links, "MULTIPLY", lat_w, 12.5)), -1.0, 1.0, 0.0, 1.0)
    polar_f = _smap(nodes, links, _smath(nodes, links, "ABSOLUTE", u_sep.outputs["Y"]), 0.62, 0.96, 0.0, 1.0, clamp=True)

    orb_col = _color_ramp(nodes, links, band_wave, [
        (0.00, "#754B18"),  # Deep antique amber-ochre belt
        (0.32, "#BD893A"),  # Warm butterscotch gold
        (0.66, "#E5C178"),  # Creamy pale gold zone
        (1.00, "#FAE8B8"),  # Equatorial champagne band
    ])
    # Cool muted teal-gold polar storm cap tint
    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    n_pmix.inputs[7].default_value = holo_ui.hex_to_linear_rgba("#527A82")
    links.new(_smath(nodes, links, "MULTIPLY", polar_f, 0.50), n_pmix.inputs[0])
    links.new(orb_col, n_pmix.inputs[6])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#FAD98A", scan_scale=24.0, rim_boost=1.40)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.58, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 1.65, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    # --- 2. SATURN HOLOGRAPHIC RINGS (C-Ring, B-Ring, Cassini Division, A-Ring + Orbiting Gold Dust!) ---
    mat_r, ntr = _new_material("Mat_Holo_Planet_Saturn_Rings")
    rn, rl = ntr.nodes, ntr.links
    r_out = rn.new("ShaderNodeOutputMaterial")
    r_em = rn.new("ShaderNodeEmission")
    r_tr = rn.new("ShaderNodeBsdfTransparent")
    r_mix = rn.new("ShaderNodeMixShader")
    rl.new(r_tr.outputs["BSDF"], r_mix.inputs[1])
    rl.new(r_em.outputs["Emission"], r_mix.inputs[2])
    rl.new(r_mix.outputs["Shader"], r_out.inputs["Surface"])

    r_tc = rn.new("ShaderNodeTexCoord")
    t_r = _make_holo_time_node(rn, ctrl_ob)
    gg_r = _make_ctrl_value(rn, ctrl_ob, "glow_gain", 1.0)

    r_sep = rn.new("ShaderNodeSeparateXYZ")
    rl.new(r_tc.outputs["Object"], r_sep.inputs["Vector"])
    # Elliptical normalized ring radius (`a = 0.00615m`, `b = 0.00265m`): r_ell = hypot(x/a, y/b) in [0.49..1.0] -> [0..1]!
    rx_n = _smath(rn, rl, "DIVIDE", r_sep.outputs["X"], 0.00615)
    ry_n = _smath(rn, rl, "DIVIDE", r_sep.outputs["Y"], 0.00265)
    rr = _smath(rn, rl, "SQRT", _smath(rn, rl, "ADD", _smath(rn, rl, "MULTIPLY", rx_n, rx_n), _smath(rn, rl, "MULTIPLY", ry_n, ry_n)))
    rn_01 = _smap(rn, rl, rr, 0.49, 1.00, 0.0, 1.0, clamp=True)

    # Exact radial profile with unmistakable dark Cassini Division gap at [0.56 .. 0.69] & clean inner gap!
    ring_dens_col = _color_ramp(rn, rl, rn_01, [
        (0.00, (0.00, 0.00, 0.00, 1.0)),  # Inner gap around orb
        (0.10, (0.24, 0.24, 0.24, 1.0)),  # C-ring delicate gauze
        (0.22, (0.72, 0.72, 0.72, 1.0)),  # Inner B-ring transition
        (0.36, (0.96, 0.96, 0.96, 1.0)),  # Radiant golden B-ring core
        (0.54, (0.88, 0.88, 0.88, 1.0)),  # Outer B-ring edge
        (0.58, (0.00, 0.00, 0.00, 1.0)),  # CASSINI DIVISION (razor-crisp dark gap!)
        (0.69, (0.00, 0.00, 0.00, 1.0)),  # CASSINI DIVISION end
        (0.74, (0.82, 0.82, 0.82, 1.0)),  # Crisp outer A-ring
        (0.92, (0.70, 0.70, 0.70, 1.0)),  # Outer F-ring edge glint
        (1.00, (0.00, 0.00, 0.00, 1.0)),  # Outer fade
    ], interp="LINEAR")
    # Extract scalar density from ColorRamp R channel
    r_dsep = rn.new("ShaderNodeSeparateColor")
    rl.new(ring_dens_col, r_dsep.inputs["Color"])
    ring_dens = r_dsep.outputs["Red"]

    # High-frequency concentric micro-ringlets + orbiting suspended ice-gold dust sparkles!
    ringlet = _smap(rn, rl, _smath(rn, rl, "SINE", _smath(rn, rl, "MULTIPLY", rn_01, 78.0)), -1.0, 1.0, 0.76, 1.18)
    r_vor = rn.new("ShaderNodeTexVoronoi")
    r_vor.voronoi_dimensions = "4D"
    r_vor.inputs["Scale"].default_value = 2800.0
    rl.new(r_tc.outputs["Object"], r_vor.inputs["Vector"])
    rl.new(_smath(rn, rl, "MULTIPLY", t_r, 0.65), r_vor.inputs["W"])
    ice_spark = _smap(rn, rl, r_vor.outputs["Distance"], 0.05, 0.46, 1.38, 0.70, clamp=True)

    # Rich antique-gold & champagne ring color (calibrated for AgX so rings NEVER bloom into a white blob!)
    ring_col = _color_ramp(rn, rl, rn_01, [
        (0.08, "#6BBFD4"),  # Faint Seatos ice-cyan inner C-ring gauze
        (0.28, "#D89A34"),  # Deep antique gold B-ring
        (0.48, "#F5CB68"),  # Radiant molten-gold B-ring crest
        (0.76, "#CFA046"),  # Outer A-ring warm gold
        (0.95, "#9FDCEB"),  # Crisp icy outer F-ring glint
    ])
    rl.new(ring_col, r_em.inputs["Color"])

    r_str = _smath(rn, rl, "MULTIPLY", _smath(rn, rl, "MULTIPLY", _smath(rn, rl, "MULTIPLY", ringlet, ice_spark), 2.35), gg_r)
    rl.new(r_str, r_em.inputs["Strength"])

    r_fac = _smath(rn, rl, "MULTIPLY", ring_dens, _smap(rn, rl, ice_spark, 0.68, 1.45, 0.72, 0.96, clamp=True), clamp=True)
    rl.new(r_fac, r_mix.inputs["Fac"])
    return mat_o, mat_r


def _build_planet_jupiter_shader(ctrl_ob):
    """
    JUPITER:
    Multi-band turbulent zonal belts & zones (creamy ivory-gold Equatorial Zone, rich burnt-ochre &
    terracotta Equatorial Belts, chevron festoons) + analytical Great Red Spot (GRS) copper-crimson
    elliptical storm vortex + gentle axial cloud drift + golden-amber holographic Fresnel shell!
    """
    mat, nt = _new_material("Mat_Holo_Planet_Jupiter")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.58
    n_bsdf.inputs["Roughness"].default_value = 0.34
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    # Un-squash local Z (r=0.0039m, z_squash=0.25) so unit sphere is exact and Great Red Spot sits cleanly on +Z face!
    n_jos = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_tc.outputs["Object"], n_jos.inputs["Vector"])
    n_jcomb = nodes.new("ShaderNodeCombineXYZ")
    links.new(_smath(nodes, links, "MULTIPLY", n_jos.outputs["X"], 256.4), n_jcomb.inputs["X"])
    links.new(_smath(nodes, links, "MULTIPLY", n_jos.outputs["Y"], 256.4), n_jcomb.inputs["Y"])
    links.new(_smath(nodes, links, "MULTIPLY", n_jos.outputs["Z"], 256.4 / 0.25), n_jcomb.inputs["Z"])
    u_vec = n_jcomb.outputs["Vector"]
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    # Rotate cloud coordinates gently in longitude with time!
    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Y_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.055), n_rot.inputs["Angle"])
    rv = n_rot.outputs["Vector"]

    r_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(rv, r_sep.inputs["Vector"])

    # Turbulent zonal shear distortion (stretch along X/Z longitude, compress in Y latitude)
    n_str = nodes.new("ShaderNodeMapping")
    n_str.inputs["Scale"].default_value = (1.3, 4.4, 1.3)
    links.new(rv, n_str.inputs["Vector"])

    n_turb = nodes.new("ShaderNodeTexNoise")
    n_turb.noise_dimensions = "4D"
    n_turb.inputs["Scale"].default_value = 3.4
    n_turb.inputs["Detail"].default_value = 7.0
    n_turb.inputs["Roughness"].default_value = 0.66
    n_turb.inputs["Distortion"].default_value = 1.35
    links.new(n_str.outputs["Vector"], n_turb.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.16), n_turb.inputs["W"])

    # Latitude coordinate warped by turbulent eddies
    lat = _smath(nodes, links, "ADD", r_sep.outputs["Y"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_turb.outputs["Factor"], 0.5), 0.20))
    lat_01 = _smap(nodes, links, lat, -0.92, 0.92, 0.0, 1.0, clamp=True)

    # Rich high-contrast AgX-calibrated Jovian belts & creamy zones!
    jup_bands = _color_ramp(nodes, links, lat_01, [
        (0.00, "#4B3828"),  # South Polar Region dark bronze
        (0.14, "#B89662"),  # South Temperate Zone
        (0.24, "#7E2E10"),  # South Equatorial Belt (deep terracotta!)
        (0.36, "#DFB26A"),  # Southern Tropical Zone
        (0.50, "#F7E2B4"),  # Radiant creamy ivory-gold Equatorial Zone!
        (0.64, "#8E3814"),  # North Equatorial Belt (rich burnt sienna!)
        (0.76, "#D6B47A"),  # North Temperate Zone
        (0.87, "#6E4220"),  # North Temperate Belt
        (1.00, "#4A4038"),  # North Polar haze
    ], interp="B_SPLINE")

    # Unmistakable Analytical GREAT RED SPOT (GRS) anticyclone vortex on visible +Z hemisphere!
    gx = _smath(nodes, links, "DIVIDE", _smath(nodes, links, "SUBTRACT", r_sep.outputs["X"], 0.22), 0.34)
    gy = _smath(nodes, links, "DIVIDE", _smath(nodes, links, "SUBTRACT", r_sep.outputs["Y"], -0.32), 0.21)
    g_dist = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", gx, gx), _smath(nodes, links, "MULTIPLY", gy, gy)))
    g_front = _smap(nodes, links, r_sep.outputs["Z"], 0.15, 0.55, 0.0, 1.0, clamp=True)
    grs_mask = _smath(nodes, links, "MULTIPLY", _smap(nodes, links, g_dist, 0.15, 1.05, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP"), g_front)
    grs_col = _color_ramp(nodes, links, _smap(nodes, links, g_dist, 0.0, 1.0, 0.0, 1.0, clamp=True), [
        (0.00, "#C92A0E"),  # Deep crimson-copper storm eye
        (0.55, "#B33E14"),  # Swirling terracotta vortex collar
        (0.85, "#E8964A"),  # Warm amber outer eddy
        (1.00, "#F2CFA0"),  # Cream boundary
    ])

    n_gmix = nodes.new("ShaderNodeMix")
    n_gmix.data_type = "RGBA"
    links.new(grs_mask, n_gmix.inputs[0])
    links.new(jup_bands, n_gmix.inputs[6])
    links.new(grs_col, n_gmix.inputs[7])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#F7CD74", scan_scale=26.0, rim_boost=1.40)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.55, clamp=True), n_rmix.inputs[0])
    links.new(n_gmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 1.55, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])
    return mat


def _build_planet_mars_shader(ctrl_ob):
    """
    MARS:
    Burnished copper-rust & iron-oxide regolith + dark basaltic Syrtis Major highlands +
    blazing amber-orange dusty deserts + unmistakable frosted pale ice-cyan/pearl North Polar Ice Cap +
    micro-crater relief + ember-gold holographic Fresnel shell!
    """
    mat, nt = _new_material("Mat_Holo_Planet_Mars")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.50
    n_bsdf.inputs["Roughness"].default_value = 0.45
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    # r = 0.0031m -> scale = 322.6
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=322.6)
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Y_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.05), n_rot.inputs["Angle"])
    rv = n_rot.outputs["Vector"]

    r_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(rv, r_sep.inputs["Vector"])

    # Continents of rust-ochre vs dark volcanic Syrtis Major basalt
    n_reg = nodes.new("ShaderNodeTexNoise")
    n_reg.inputs["Scale"].default_value = 2.5
    n_reg.inputs["Detail"].default_value = 7.0
    n_reg.inputs["Roughness"].default_value = 0.64
    n_reg.inputs["Distortion"].default_value = 0.42
    links.new(rv, n_reg.inputs["Vector"])

    n_cr = nodes.new("ShaderNodeTexVoronoi")
    n_cr.inputs["Scale"].default_value = 11.0
    links.new(rv, n_cr.inputs["Vector"])

    terr = _smap(nodes, links, n_reg.outputs["Factor"], 0.28, 0.72, 0.0, 1.0, clamp=True)
    mars_col = _color_ramp(nodes, links, terr, [
        (0.00, "#380E05"),  # Deep Syrtis Major volcanic basalt
        (0.28, "#7D200C"),  # Rich iron-oxide rust
        (0.58, "#C84416"),  # Burnished copper Martian highlands
        (0.84, "#E88234"),  # Warm ochre-amber dust plains
        (1.00, "#F7BA6B"),  # Sunlit dusty ridges
    ])

    # Frosted North Polar Ice Cap (y > 0.72 ragged by noise -> bright pearlescent ice-cyan!)
    pol_n = _smath(nodes, links, "ADD", r_sep.outputs["Y"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_reg.outputs["Factor"], 0.5), 0.24))
    pol_mask = _smap(nodes, links, pol_n, 0.70, 0.84, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    n_pmix.inputs[7].default_value = holo_ui.hex_to_linear_rgba("#CFEFFF")
    links.new(pol_mask, n_pmix.inputs[0])
    links.new(mars_col, n_pmix.inputs[6])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#FA8C44", scan_scale=24.0, rim_boost=1.45)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.58, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 1.60, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.38
    n_bump.inputs["Distance"].default_value = 0.0003
    links.new(n_cr.outputs["Distance"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_venus_shaders(ctrl_ob):
    """
    VENUS (Mag -4.58 Radiant Morning Star!):
      1. `Mat_Holo_Planet_Venus_Orb`: Dense super-rotating sulfuric-acid V-shaped chevron cloud swirls
         in incandescent pearl-champagne & liquid gold, with intense radiant atmospheric scatter!
      2. `Mat_Holo_Planet_Venus_Corona`: Translucent glowing golden-pearl outer atmospheric halo shell!
    """
    mat_v, nt = _new_material("Mat_Holo_Planet_Venus_Orb")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.45
    n_bsdf.inputs["Roughness"].default_value = 0.22
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    # r = 0.0036m -> scale = 277.8
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=277.8)
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    # Super-rotating V-shaped atmospheric chevron clouds!
    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Y_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.22), n_rot.inputs["Angle"])

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_rot.outputs["Vector"], n_sep.inputs["Vector"])
    # Chevron coordinate: X + 0.55 * |Y| creates Venus's iconic equatorial Y-cloud pattern!
    chev_x = _smath(nodes, links, "ADD", n_sep.outputs["X"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ABSOLUTE", n_sep.outputs["Y"]), 0.65))
    n_comb = nodes.new("ShaderNodeCombineXYZ")
    links.new(chev_x, n_comb.inputs["X"])
    links.new(_smath(nodes, links, "MULTIPLY", n_sep.outputs["Y"], 2.4), n_comb.inputs["Y"])
    links.new(n_sep.outputs["Z"], n_comb.inputs["Z"])

    n_cl = nodes.new("ShaderNodeTexNoise")
    n_cl.noise_dimensions = "4D"
    n_cl.inputs["Scale"].default_value = 2.8
    n_cl.inputs["Detail"].default_value = 6.0
    n_cl.inputs["Roughness"].default_value = 0.55
    n_cl.inputs["Distortion"].default_value = 1.45
    links.new(n_comb.outputs["Vector"], n_cl.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.24), n_cl.inputs["W"])

    venus_col = _color_ramp(nodes, links, _smap(nodes, links, n_cl.outputs["Factor"], 0.26, 0.76, 0.0, 1.0, clamp=True), [
        (0.00, "#9E6218"),  # Deep molten amber sulfuric trough
        (0.34, "#DC9D3B"),  # Liquid gold cloud bank
        (0.68, "#F5D282"),  # Pearl-champagne cloud deck
        (1.00, "#FFF6D6"),  # Radiant Morning Star chevron crest
    ])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#FFEDB4", scan_scale=28.0, rim_boost=1.75)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.62, clamp=True), n_rmix.inputs[0])
    links.new(venus_col, n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    # Calibrated for AgX: silky swirling liquid-gold clouds clearly visible while glowing brightest as Morning Star!
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 1.85, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    # Soft seamless cubic atmospheric aura shell (zero hard ring edge!)
    mat_c, ntc = _new_material("Mat_Holo_Planet_Venus_Corona")
    cn, cl = ntc.nodes, ntc.links
    c_out = cn.new("ShaderNodeOutputMaterial")
    c_em = cn.new("ShaderNodeEmission")
    c_tr = cn.new("ShaderNodeBsdfTransparent")
    c_add = cn.new("ShaderNodeAddShader")
    cl.new(c_tr.outputs["BSDF"], c_add.inputs[0])
    cl.new(c_em.outputs["Emission"], c_add.inputs[1])
    cl.new(c_add.outputs["Shader"], c_out.inputs["Surface"])

    c_tc = cn.new("ShaderNodeTexCoord")
    c_sep = cn.new("ShaderNodeSeparateXYZ")
    cl.new(c_tc.outputs["Object"], c_sep.inputs["Vector"])
    c_r = _smath(cn, cl, "SQRT", _smath(cn, cl, "ADD", _smath(cn, cl, "MULTIPLY", c_sep.outputs["X"], c_sep.outputs["X"]), _smath(cn, cl, "MULTIPLY", c_sep.outputs["Y"], c_sep.outputs["Y"])))
    c_norm = _smap(cn, cl, c_r, 0.0033, 0.0046, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")
    c_soft = _smath(cn, cl, "POWER", c_norm, 2.4)
    c_em.inputs["Color"].default_value = holo_ui.hex_to_linear_rgba("#FFD982")
    cl.new(_smath(cn, cl, "MULTIPLY", c_soft, 0.72), c_em.inputs["Strength"])
    return mat_v, mat_c


def _build_planet_mercury_shader(ctrl_ob):
    """
    MERCURY:
    Heavily cratered molten quicksilver-silver & pale platinum-gold surface with bright Caloris/Kuiper
    impact ejecta rays, crisp crater relief, and dual silver-gold holographic Fresnel edge!
    """
    mat, nt = _new_material("Mat_Holo_Planet_Mercury")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.74
    n_bsdf.inputs["Roughness"].default_value = 0.36
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    # r = 0.0026m -> scale = 384.6
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=384.6)
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    glow_gain = _make_ctrl_value(nodes, ctrl_ob, "glow_gain", 1.0)

    # Multi-scale heavy impact cratering + bright ejecta basins
    n_c1 = nodes.new("ShaderNodeTexVoronoi")
    n_c1.inputs["Scale"].default_value = 5.5
    links.new(u_vec, n_c1.inputs["Vector"])

    n_c2 = nodes.new("ShaderNodeTexVoronoi")
    n_c2.inputs["Scale"].default_value = 16.0
    links.new(u_vec, n_c2.inputs["Vector"])

    n_ray = nodes.new("ShaderNodeTexNoise")
    n_ray.inputs["Scale"].default_value = 6.5
    n_ray.inputs["Detail"].default_value = 8.0
    n_ray.inputs["Distortion"].default_value = 0.65
    links.new(u_vec, n_ray.inputs["Vector"])

    cr_mix = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", _smap(nodes, links, n_c1.outputs["Distance"], 0.06, 0.52, 0.15, 1.0, clamp=True), 0.55),
        _smath(nodes, links, "MULTIPLY", _smap(nodes, links, n_c2.outputs["Distance"], 0.05, 0.45, 0.25, 1.0, clamp=True), 0.45),
    )
    # Bright ejecta ray streaks on high noise peaks
    ejecta = _smap(nodes, links, n_ray.outputs["Factor"], 0.62, 0.80, 0.0, 0.45, clamp=True)
    surf = _smath(nodes, links, "ADD", cr_mix, ejecta, clamp=True)

    merc_col = _color_ramp(nodes, links, surf, [
        (0.00, "#2F3842"),  # Deep shadowed crater basins (cool iron-slate)
        (0.38, "#7B8794"),  # Cratered silicate plains (quicksilver)
        (0.72, "#D6CEB8"),  # Sun-baked platinum-gold rims
        (1.00, "#FFF6DC"),  # Bright Kuiper ejecta streaks!
    ])

    fres, holo_mod, rim_rgba, rim_boost = _holo_planet_common_shell(nodes, links, u_vec, t_sock, glow_gain, "#C8ECFF", scan_scale=24.0, rim_boost=1.45)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.60, clamp=True), n_rmix.inputs[0])
    links.new(merc_col, n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 1.65, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.52
    n_bump.inputs["Distance"].default_value = 0.00035
    links.new(cr_mix, n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_telemetry_ring_material(ctrl_ob):
    """Whisper-fine holographic orbital ring halo around Jupiter (subtle Ahsoka holomap precision)."""
    mat, nt = _new_material("Mat_Holo_Planet_TelemetryRing")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_mix = nodes.new("ShaderNodeMixShader")
    links.new(n_tr.outputs["BSDF"], n_mix.inputs[1])
    links.new(n_em.outputs["Emission"], n_mix.inputs[2])
    links.new(n_mix.outputs["Shader"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    t_sock = _make_holo_time_node(nodes, ctrl_ob)
    n_n = nodes.new("ShaderNodeTexNoise")
    n_n.noise_dimensions = "4D"
    n_n.inputs["Scale"].default_value = 260.0
    links.new(n_tc.outputs["Object"], n_n.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.8), n_n.inputs["W"])

    n_em.inputs["Color"].default_value = holo_ui.hex_to_linear_rgba("#F5CF74")
    n_em.inputs["Strength"].default_value = 2.6
    links.new(_smap(nodes, links, n_n.outputs["Factor"], 0.30, 0.72, 0.20, 0.72, clamp=True), n_mix.inputs["Fac"])
    return mat


def build_all_ahsoka_materials(ctrl_ob, disc: dict):
    dcx, dcy, dr = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    sat_orb, sat_rings = _build_planet_saturn_shaders(ctrl_ob)
    ven_orb, ven_cor = _build_planet_venus_shaders(ctrl_ob)

    return {
        "void": _build_ahsoka_void_material("Mat_Ahsoka_Void", ctrl_ob, dcx, dcy, dr, with_alpha=False),
        "knockout": _build_ahsoka_void_material("Mat_Ahsoka_KO_Void", ctrl_ob, dcx, dcy, dr, with_alpha=False),
        "knockout_alpha": _build_ahsoka_void_material("Mat_Ahsoka_KO_Void_Alpha", ctrl_ob, dcx, dcy, dr, with_alpha=True),
        # Shared fast per-object-alpha holographic sky label & planet label shaders (2 shaders instead of 192!)
        "sky_label": _build_ahsoka_holo_gold_material(
            "Mat_Holo_SkyLbl_Shared", ctrl_ob,
            base_emission=1.85, hot_emission=3.05,
            particle_scale=1500.0, particle_contrast=0.25, flow_scale=14.0,
            flicker_depth=0.16, flicker_speed=1.0, scanline_strength=0.07, cyan_accent=0.04,
            opacity=1.0, deep_hex="#BA862B", mid_hex="#F4CB68", hot_hex="#FFF5D4", phase_seed=1.9,
        ),
        "planet_label": _build_ahsoka_holo_gold_material(
            "Mat_Holo_SkyLbl_Planet_Shared", ctrl_ob,
            base_emission=2.20, hot_emission=3.55,
            particle_scale=1450.0, particle_contrast=0.22, flow_scale=14.0,
            flicker_depth=0.14, flicker_speed=1.05, scanline_strength=0.06, cyan_accent=0.08,
            opacity=1.0, deep_hex="#C99438", mid_hex="#F7D57A", hot_hex="#FFF8DE", phase_seed=2.7,
        ),
        # Tier 1: Stars (incandescent gold-white starbursts triggering crisp optical bloom!)
        "stars": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Stars", ctrl_ob,
            base_emission=3.2, hot_emission=6.8,
            particle_scale=1100.0, particle_contrast=0.40, flow_scale=16.0,
            flicker_depth=0.22, flicker_speed=1.35, scanline_strength=0.08, cyan_accent=0.04,
            deep_hex="#C88E28", mid_hex="#FAD572", hot_hex="#FFFBEF", phase_seed=0.7,
        ),
        # Outer Frame Neatline & Double Horizon Rim (living holographic projection with localized shimmer!)
        "frame_lines": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Frame_Lines", ctrl_ob,
            base_emission=1.65, hot_emission=3.95,
            particle_scale=1450.0, particle_contrast=0.58, flow_scale=14.0,
            flicker_depth=0.30, flicker_speed=1.05, scanline_strength=0.16, cyan_accent=0.07,
            deep_hex="#8A5612", mid_hex="#EDBB4E", hot_hex="#FFF2C4", phase_seed=2.1,
        ),
        # Typography (HUD, Arched Title/Clock, Horizon Labels — subtle alive shimmer, 100% razor-readable!)
        "typography": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Typo_Frame", ctrl_ob,
            base_emission=1.95, hot_emission=3.15,
            particle_scale=1500.0, particle_contrast=0.28, flow_scale=11.0,
            flicker_depth=0.16, flicker_speed=0.95, scanline_strength=0.08, cyan_accent=0.03,
            deep_hex="#B9842A", mid_hex="#F2C864", hot_hex="#FFF5D4", phase_seed=3.4,
        ),
        "typography_subtle": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Typo_Subtle", ctrl_ob,
            base_emission=1.55, hot_emission=2.45,
            particle_scale=1500.0, particle_contrast=0.26, flow_scale=12.0,
            flicker_depth=0.15, flicker_speed=0.90, scanline_strength=0.08, cyan_accent=0.14,
            deep_hex="#9A783C", mid_hex="#DFC076", hot_hex="#F7E8BC", phase_seed=4.2,
        ),
        # Great Circles: Ecliptic, Celestial Equator & Local Meridian (luminous dashed laser energy bands!)
        "great_circles": _build_ahsoka_holo_gold_material(
            "Mat_Holo_GreatCircles_Bars", ctrl_ob,
            base_emission=1.85, hot_emission=4.40,
            particle_scale=1550.0, particle_contrast=0.60, flow_scale=24.0,
            flicker_depth=0.30, flicker_speed=1.25, scanline_strength=0.18, cyan_accent=0.08,
            deep_hex="#8C5814", mid_hex="#F2BE4E", hot_hex="#FFF3C8", phase_seed=5.1,
        ),
        "great_circle_rails": _build_ahsoka_holo_gold_material(
            "Mat_Holo_GreatCircles_Rails", ctrl_ob,
            base_emission=1.45, hot_emission=3.40,
            particle_scale=1650.0, particle_contrast=0.58, flow_scale=28.0,
            flicker_depth=0.28, flicker_speed=1.40, scanline_strength=0.20, cyan_accent=0.18,
            deep_hex="#7D581C", mid_hex="#DFB65C", hot_hex="#F7E8BA", cyan_hex="#68E2FF", phase_seed=6.3,
        ),
        # Constellation Engravings (Ref 1 Loth-wolf golden thread energy — organic brightness along strokes!)
        "constellation": _build_ahsoka_holo_gold_material(
            "Mat_Holo_ConstellationArt", ctrl_ob,
            base_emission=1.15, hot_emission=2.95,
            particle_scale=1550.0, particle_contrast=0.62, flow_scale=22.0,
            flicker_depth=0.28, flicker_speed=1.10, scanline_strength=0.16, cyan_accent=0.05,
            deep_hex="#7A4C10", mid_hex="#DCAA44", hot_hex="#FFE8A6", phase_seed=7.8,
        ),
        # Milky Way: 3D Suspended Gold Stardust Cloud + Translucent Galactic Nebula Ribbon
        "milky_way": _build_milky_way_stardust_material(ctrl_ob),
        "milky_way_ribbon": _build_milky_way_ribbon_material(ctrl_ob),
        # Quiet Astrolabe Graticule & Dashed IAU Boundaries (whisper-subtle Seatos teal-gold threads!)
        "graticule": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Graticule", ctrl_ob,
            base_emission=0.42, hot_emission=1.15,
            particle_scale=1600.0, particle_contrast=0.55, flow_scale=18.0,
            flicker_depth=0.25, flicker_speed=0.85, scanline_strength=0.15, cyan_accent=0.45,
            opacity=0.62, deep_hex="#235464", mid_hex="#7A784C", hot_hex="#C4A868", cyan_hex="#4BC2DC", phase_seed=9.2,
        ),
        "boundaries": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Boundaries", ctrl_ob,
            base_emission=0.35, hot_emission=0.95,
            particle_scale=1600.0, particle_contrast=0.55, flow_scale=20.0,
            flicker_depth=0.26, flicker_speed=0.90, scanline_strength=0.15, cyan_accent=0.38,
            opacity=0.48, deep_hex="#28505C", mid_hex="#746944", hot_hex="#B59858", cyan_hex="#48B8D0", phase_seed=10.5,
        ),
        "asterism": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Asterism", ctrl_ob,
            base_emission=0.0, hot_emission=0.0, opacity=0.0,
        ),
        # Atmosphere: Volumetrics & Floating Suspended Gold Dust
        "volume": _build_holo_volume_material(ctrl_ob, dcx, dcy, dr),
        "suspended_dust": _build_suspended_dust_material(ctrl_ob),
        # Six Unique Planetary Hologram Shaders!
        "planet_Moon": _build_planet_moon_shader(ctrl_ob),
        "planet_Saturn_Orb": sat_orb,
        "planet_Saturn_Rings": sat_rings,
        "planet_Jupiter": _build_planet_jupiter_shader(ctrl_ob),
        "planet_Mars": _build_planet_mars_shader(ctrl_ob),
        "planet_Venus_Orb": ven_orb,
        "planet_Venus_Corona": ven_cor,
        "planet_Mercury": _build_planet_mercury_shader(ctrl_ob),
        "planet_telemetry": _build_planet_telemetry_ring_material(ctrl_ob),
    }


# ==============================================================================
# 3. LIVE GEOMETRY NODES STEREOGRAPHIC PROJECTION ENGINE (100% ACCURATE MOTION)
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
    ng = bpy.data.node_groups.new("GN_Stereo_Math", "GeometryNodeTree")
    ng.interface.new_socket(name="Projected", in_out="OUTPUT", socket_type="NodeSocketVector")
    ng.interface.new_socket(name="Uz", in_out="OUTPUT", socket_type="NodeSocketFloat")
    ng.interface.new_socket(name="R_Norm", in_out="OUTPUT", socket_type="NodeSocketFloat")

    nodes, links = ng.nodes, ng.links
    n_out = nodes.new("NodeGroupOutput")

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


def _build_twin_rails_profile(name: str, proto_col, inner_x: float = 0.80, outer_x: float = 1.08, height: float = 0.16):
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


def _build_curve_project_gn(name: str, ng_stereo, profile_ob, mat, uz_clip: float = -0.16, fixed_scale: float = 1.0, fixed_z_scale: float = 1.0):
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    n_st1 = nodes.new("GeometryNodeGroup")
    n_st1.node_tree = ng_stereo
    n_del = nodes.new("GeometryNodeDeleteGeometry")
    n_del.domain = "POINT"
    links.new(n_in.outputs["Geometry"], n_del.inputs["Geometry"])
    links.new(_gn_math(nodes, links, "LESS_THAN", n_st1.outputs["Uz"], uz_clip), n_del.inputs["Selection"])

    n_st2 = nodes.new("GeometryNodeGroup")
    n_st2.node_tree = ng_stereo
    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_del.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_st2.outputs["Projected"], n_setp.inputs["Position"])

    n_norm = nodes.new("GeometryNodeSetCurveNormal")
    n_norm.inputs["Mode"].default_value = "Z Up"
    links.new(n_setp.outputs["Geometry"], n_norm.inputs["Curve"])

    n_pinfo = nodes.new("GeometryNodeObjectInfo")
    n_pinfo.inputs["Object"].default_value = profile_ob
    n_tx = nodes.new("GeometryNodeTransform")
    links.new(n_pinfo.outputs["Geometry"], n_tx.inputs["Geometry"])
    n_sc = nodes.new("ShaderNodeCombineXYZ")
    n_sc.inputs["X"].default_value = float(fixed_scale)
    n_sc.inputs["Y"].default_value = float(fixed_z_scale)
    n_sc.inputs["Z"].default_value = 1.0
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


def _build_point_project_gn(
    name: str,
    ng_stereo,
    proto_ob,
    mat,
    radius_attr: str = "point_radius",
    use_z_jitter: bool = False,
    r_max_clip: float = 0.996,
):
    """Delete below-horizon points BEFORE SetPosition (exact 1:1 star count parity, zero escaped stars!)."""
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_scale = ng.interface.new_socket(name="Point Scale", in_out="INPUT", socket_type="NodeSocketFloat")
    s_scale.default_value = 1.0

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # STEP 1: Delete points outside visible hemisphere BEFORE SetPosition!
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

    # STEP 2: Project surviving points to stereographic XY (+ optional 3D Z depth scatter for Milky Way!)
    n_st2 = nodes.new("GeometryNodeGroup")
    n_st2.node_tree = ng_stereo
    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_del.outputs["Geometry"], n_setp.inputs["Geometry"])
    if use_z_jitter:
        n_zj = nodes.new("GeometryNodeInputNamedAttribute")
        n_zj.data_type = "FLOAT"
        n_zj.inputs["Name"].default_value = "point_z_off"
        n_off = nodes.new("ShaderNodeCombineXYZ")
        links.new(n_zj.outputs["Attribute"], n_off.inputs["Z"])
        links.new(n_st2.outputs["Projected"], n_setp.inputs["Position"])
        links.new(n_off.outputs["Vector"], n_setp.inputs["Offset"])
    else:
        links.new(n_st2.outputs["Projected"], n_setp.inputs["Position"])

    # STEP 3: Instance crisp 3D faceted stars / stardust motes
    n_rad = nodes.new("GeometryNodeInputNamedAttribute")
    n_rad.data_type = "FLOAT"
    n_rad.inputs["Name"].default_value = radius_attr
    xy_sc = _gn_math(nodes, links, "MULTIPLY", n_rad.outputs["Attribute"], n_in.outputs["Point Scale"])

    n_vec = nodes.new("ShaderNodeCombineXYZ")
    links.new(xy_sc, n_vec.inputs["X"])
    links.new(xy_sc, n_vec.inputs["Y"])
    n_vec.inputs["Z"].default_value = 1.0

    n_obj = nodes.new("GeometryNodeObjectInfo")
    n_obj.inputs["Object"].default_value = proto_ob

    n_inst = nodes.new("GeometryNodeInstanceOnPoints")
    links.new(n_setp.outputs["Geometry"], n_inst.inputs["Points"])
    links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    links.new(n_vec.outputs["Vector"], n_inst.inputs["Scale"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat
    links.new(n_inst.outputs["Instances"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


# ==============================================================================
# 4. BMESH PRIMITIVES & RECESSED APERTURE SUBSTRATE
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
    ob.visible_shadow = False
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


def _finalize_bmesh_object(name, bm, mat, col, role, z_key, force_up_normals=False, cast_shadow=False):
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
    ob.visible_shadow = bool(cast_shadow)
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key)
    return ob


def build_void_aperture_substrate(col, mat_void, sheet_w: float, sheet_h: float, disc: dict, z_bezel: float):
    """Recessed midnight-teal space void well + shadowless circular horizon aperture bezel (zero popping!)."""
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    n_seg = 360

    bm_fl = bmesh.new()
    r_fl = r_disc + 0.020
    v_c = bm_fl.verts.new((cx, cy, 0.0))
    ring_fl = [bm_fl.verts.new((cx + r_fl * math.cos(2 * math.pi * i / n_seg),
                                cy + r_fl * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    for i in range(n_seg):
        bm_fl.faces.new((v_c, ring_fl[i], ring_fl[(i + 1) % n_seg]))
    bmesh.ops.recalc_face_normals(bm_fl, faces=bm_fl.faces)
    m_fl = bpy.data.meshes.new("Void_Sky_Floor_Mesh")
    bm_fl.to_mesh(m_fl)
    bm_fl.free()
    ob_fl = bpy.data.objects.new("Void_Sky_Floor", m_fl)
    ob_fl.data.materials.append(mat_void)
    ob_fl.visible_shadow = False
    _link_only_to(ob_fl, col)

    # Outer Bezel extends slightly beyond 16x20" sheet so static camera edges stay rich dark midnight-teal!
    bm_bz = bmesh.new()
    hw, hh = sheet_w * 0.62, sheet_h * 0.62

    def _ray_to_edge(ang):
        dx, dy = math.cos(ang), math.sin(ang)
        ts = []
        if abs(dx) > 1e-8:
            t1, t2 = (hw - cx) / dx, (-hw - cx) / dx
            if t1 > 0: ts.append(t1)
            if t2 > 0: ts.append(t2)
        if abs(dy) > 1e-8:
            t3, t4 = (hh - cy) / dy, (-hh - cy) / dy
            if t3 > 0: ts.append(t3)
            if t4 > 0: ts.append(t4)
        t_min = min(ts)
        return (cx + t_min * dx, cy + t_min * dy)

    n_rad = 10
    rings = []
    for k in range(n_rad + 1):
        frac = k / n_rad
        ring_k = []
        for i in range(n_seg):
            ang = 2.0 * math.pi * i / n_seg
            ex, ey = _ray_to_edge(ang)
            ix, iy = cx + r_disc * math.cos(ang), cy + r_disc * math.sin(ang)
            ring_k.append(bm_bz.verts.new((ix + frac * (ex - ix), iy + frac * (ey - iy), 0.0)))
        rings.append(ring_k)

    for k in range(n_rad):
        for i in range(n_seg):
            j = (i + 1) % n_seg
            f = bm_bz.faces.new((rings[k][i], rings[k + 1][i], rings[k + 1][j], rings[k][j]))
            f.smooth = True

    wall_drop = -max(0.0045, z_bezel + 0.0005)
    inner_bot = [bm_bz.verts.new((v.co.x, v.co.y, wall_drop)) for v in rings[0]]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm_bz.faces.new((rings[0][i], rings[0][j], inner_bot[j], inner_bot[i]))

    bmesh.ops.recalc_face_normals(bm_bz, faces=bm_bz.faces)
    m_bz = bpy.data.meshes.new("Paper_Aperture_Bezel_Mesh")
    bm_bz.to_mesh(m_bz)
    bm_bz.free()
    ob_bz = bpy.data.objects.new("Paper_Aperture_Bezel", m_bz)
    ob_bz.data.materials.append(mat_void)
    ob_bz.visible_shadow = False
    _link_only_to(ob_bz, col)
    _tag_layer(ob_bz, "aperture_bezel", "aperture_bezel")
    return ob_fl, ob_bz


# ==============================================================================
# 5. FRAME FURNITURE & CLARIFIED BOTTOM-LEFT `STARS VISIBLE` LEGEND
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
    fc.extrude = 0.000032
    fc.bevel_depth = 0.000010
    fc.bevel_resolution = 1
    fc.resolution_u = 8

    ob = bpy.data.objects.new(name, fc)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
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

    # 1. Double mitered holographic neatline (with living subtle localized flicker!)
    for key, obj_name, h_val in (("outer", "Neatline_Outer", 0.00014), ("inner", "Neatline_Inner", 0.00010)):
        box = nl[key]
        x0, x1, y0, y1 = float(box["xmin"]), float(box["xmax"]), float(box["ymin"]), float(box["ymax"])
        hw = float(box.get("stroke_mm", 0.90 if key == "outer" else 0.35)) * 0.0005
        bm = bmesh.new()
        _add_beveled_polyline(bm, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], hw, h_val, closed=True)
        _finalize_bmesh_object(obj_name, bm, mats["frame_lines"], col, "neatline", "neatline")

    # 2. Double gold holographic horizon rim + 72 azimuth ticks
    bm_rim = bmesh.new()
    n_seg = 360
    pts_in = [(cx + r_in * math.cos(2 * math.pi * i / n_seg), cy + r_in * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    pts_out = [(cx + r_out * math.cos(2 * math.pi * i / n_seg), cy + r_out * math.sin(2 * math.pi * i / n_seg)) for i in range(n_seg)]
    _add_beveled_polyline(bm_rim, pts_out, float(disc.get("outer_rim_stroke_mm", 0.45)) * 0.0005, 0.00014, closed=True)
    _add_beveled_polyline(bm_rim, pts_in, float(disc.get("inner_rim_stroke_mm", 0.65)) * 0.0005, 0.00014, closed=True)
    for tk in layout.get("horizon_ticks", []):
        _add_beveled_quad_strip(
            bm_rim,
            (float(tk["x0_m"]), float(tk["y0_m"])),
            (float(tk["x1_m"]), float(tk["y1_m"])),
            float(tk.get("stroke_mm", 0.36 if tk.get("major") else 0.20)) * 0.0005,
            0.00011,
        )
    _finalize_bmesh_object("Horizon_Rim_and_Ticks", bm_rim, mats["frame_lines"], col, "neatline", "neatline")

    # Zenith reticle
    zm = layout.get("zenith_marker")
    if zm:
        bm_z = bmesh.new()
        zx, zy = float(zm.get("x_m", cx)), float(zm.get("y_m", cy))
        zr = float(zm.get("radius_mm", 1.45)) * 0.001
        _add_beveled_quad_strip(bm_z, (zx - zr, zy), (zx + zr, zy), 0.00011, 0.00008)
        _add_beveled_quad_strip(bm_z, (zx, zy - zr), (zx, zy + zr), 0.00011, 0.00008)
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

    # 4. Right Zero-Jitter 27-Slot Tabular Live Arched Clock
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
            fonts["regular"], mats["typography_subtle"], col, z_key="frame_typography",
        )

    # 6. CLARIFIED BOTTOM-LEFT `STARS VISIBLE` LEGEND (Owner-Requested Clarification, Zero Extra Bloat!)
    #    Replaces archaic "No. / of the / MAG." with crystal-clear plain-English astronomical key:
    #      STARS VISIBLE
    #      Live count by brightness (mag.)
    #      COUNT   MAG.
    #          7   1st   *   Brightest
    #         28   2nd   *
    #         78   3rd   +
    #        298   4th   ·
    #        921   5th   ·   Faintest
    leg = layout.get("legend") or {}
    lx_left = float(leg.get("title_x_m", -0.1725))
    ly_title = -0.1545
    _create_font_ob(
        "Legend_Title", "STARS VISIBLE",
        lx_left, ly_title, 6.35, 0.0,
        fonts["regular"], mats["typography"], col, align_x="LEFT",
        tracking=0.13, z_key="frame_typography",
    )
    _create_font_ob(
        "Legend_Subtitle", "Live count by brightness (mag.)",
        lx_left, -0.1636, 3.65, 0.0,
        fonts["italic"], mats["typography_subtle"], col, align_x="LEFT",
        tracking=0.04, z_key="frame_typography",
    )

    x_count = -0.1555   # Right-aligned live counts (up to 4 digits cleanly!)
    x_ord = -0.1335     # Right-aligned magnitude ordinal (1st..5th)
    x_glyph = -0.1205   # Centered exact 3D star glyph
    x_note = -0.1110    # Left-aligned Brightest / Faintest anchor

    y_col_hdr = -0.1742
    _create_font_ob(
        "Legend_Col_Count", "COUNT",
        x_count, y_col_hdr, 3.40, 0.0,
        fonts["regular"], mats["typography_subtle"], col, align_x="RIGHT",
        tracking=0.09, z_key="frame_typography",
    )
    _create_font_ob(
        "Legend_Col_Mag", "MAG.",
        x_ord, y_col_hdr, 3.40, 0.0,
        fonts["regular"], mats["typography_subtle"], col, align_x="RIGHT",
        tracking=0.09, z_key="frame_typography",
    )

    bm_ls = bmesh.new()
    leg_r = {1: 0.00335, 2: 0.00248, 3: 0.00172, 4: 0.00108, 5: 0.00035}
    leg_h = {1: 0.00018, 2: 0.00015, 3: 0.00012, 4: 0.00010, 5: 0.00007}
    row_ys = [-0.1842, -0.1939, -0.2036, -0.2133, -0.2230]
    row_ords = ["1st", "2nd", "3rd", "4th", "5th"]
    row_notes = {1: "Brightest", 5: "Faintest"}
    rows_src = leg.get("rows") or []

    for idx in range(5):
        tier = idx + 1
        ry = row_ys[idx]
        init_c = str(rows_src[idx].get("initial_count", "")) if idx < len(rows_src) else ""
        _create_font_ob(
            f"Legend_Row_{tier}_Count", init_c,
            x_count, ry, 4.45, 0.0,
            fonts["regular"], mats["typography"], col, align_x="RIGHT", z_key="frame_typography",
        )
        _create_font_ob(
            f"Legend_Row_{tier}_Ord", row_ords[idx],
            x_ord, ry, 4.25, 0.0,
            fonts["regular"], mats["typography"], col, align_x="RIGHT", z_key="frame_typography",
        )
        if tier in row_notes:
            _create_font_ob(
                f"Legend_Row_{tier}_Note", row_notes[tier],
                x_note, ry, 3.65, 0.0,
                fonts["italic"], mats["typography_subtle"], col, align_x="LEFT",
                tracking=0.03, z_key="frame_typography",
            )
        _add_faceted_star_to_bm(bm_ls, x_glyph, ry, leg_r[tier], tier, leg_h[tier])

    _finalize_bmesh_object("Legend_Star_Glyphs", bm_ls, mats["stars"], col, "legend_stars", "legend_stars")

    # 7. Bottom-Right Colophon (EXACT SAME information as original — zero extra text added!)
    for cidx, line in enumerate(layout.get("colophon", [])):
        is_live = bool(line.get("dynamic")) or bool(line.get("live_lst")) or ("LST" in str(line.get("text", "")))
        ob_name = "Colophon_Live_LST" if is_live else f"Colophon_Line_{cidx:02d}"
        font = fonts["italic"] if "italic" in str(line.get("font_style", "")).lower() else fonts["regular"]
        mat_c = mats["typography"] if cidx < 3 else mats["typography_subtle"]
        _create_font_ob(
            ob_name, line["text"], line["x_m"], line["y_m"],
            float(line.get("size_mm", 3.5)), float(line.get("angle_deg", 0.0)),
            font, mat_c, col,
            align_x=str(line.get("align", "RIGHT")).upper(),
            tracking=float(line.get("tracking", 0.06)),
            z_key="frame_typography",
        )


# ==============================================================================
# 6. GREAT CIRCLES (BANDS & DASHED LINES), MILKY WAY, CONSTELLATIONS
# ==============================================================================

def _build_sphere_curve_obj(name: str, splines_xyz: list, radii: list, col, ng_mod, z_key: str, role: str):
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
    ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key)
    mod = ob.modifiers.new("GN_Stereo_Project", "NODES")
    mod.node_group = ng_mod
    return ob


def build_great_circles_and_graticule(col, proto_col, ephem: dict, layout: dict, mats: dict, ng_stereo):
    # 1. Fixed Local Meridian (holographic dashed energy line running cleanly South -> North!)
    lm = layout.get("local_meridian")
    if lm:
        bm_bars, bm_rails, bm_ko = bmesh.new(), bmesh.new(), bmesh.new()
        rhw = float(lm.get("rail_stroke_mm", 0.15)) * 0.0005
        for rail in lm.get("rails", []):
            if len(rail) >= 2:
                _add_beveled_polyline(bm_rails, rail, rhw, 0.00009, closed=False)
        for q in lm.get("light_segments", []):
            _add_quad_beveled(bm_bars, q, 0.00010)
        for q in lm.get("dark_segments", []):
            if len(q) == 4:
                area = sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4))
                qp = list(q) if area >= 0 else list(reversed(q))
                bm_ko.faces.new([bm_ko.verts.new((p[0], p[1], 0.0)) for p in qp])
        if len(bm_ko.verts) > 0:
            _finalize_bmesh_object("GreatCircle_Meridian_Knockout", bm_ko, mats["knockout"], col, "gc_meridian_ko", "gc_meridian_ko", force_up_normals=True)
        else:
            bm_ko.free()
        _finalize_bmesh_object("GreatCircle_Meridian_Rails", bm_rails, mats["great_circle_rails"], col, "gc_meridian", "gc_meridian")
        _finalize_bmesh_object("GreatCircle_Meridian", bm_bars, mats["great_circles"], col, "gc_meridian", "gc_meridian")

    # 2. Live Rotating 360° Ecliptic & Celestial Equator Checkered Holographic Laser Bands!
    prof_bar = _build_profile_2d("Profile_Railroad_Bar", proto_col, half_w=0.82, height=0.18, flat_top_frac=0.86)
    prof_rails = _build_twin_rails_profile("Profile_Twin_Rails", proto_col, inner_x=0.80, outer_x=1.08, height=0.18)
    prof_ko = _build_profile_2d("Profile_Railroad_KO", proto_col, half_w=0.86, height=0.006, flat_top_frac=0.98)
    prof_line = _build_profile_2d("Profile_Hairline", proto_col, half_w=1.0, height=0.42, flat_top_frac=0.72)

    ng_gc_light = _build_curve_project_gn("GN_GC_Light_Project", ng_stereo, prof_bar, mats["great_circles"], uz_clip=-0.16)
    ng_gc_rails = _build_curve_project_gn("GN_GC_Rails_Project", ng_stereo, prof_rails, mats["great_circle_rails"], uz_clip=-0.16)
    ng_gc_ko = _build_curve_project_gn("GN_GC_KO_Project", ng_stereo, prof_ko, mats["knockout"], uz_clip=-0.16)
    ng_grat = _build_curve_project_gn("GN_Graticule_Project", ng_stereo, prof_line, mats["graticule"], uz_clip=-0.16)
    ng_bnd = _build_curve_project_gn("GN_Boundaries_Project", ng_stereo, prof_line, mats["boundaries"], uz_clip=-0.16)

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
        bar_hw = 0.00044
        _build_sphere_curve_obj(label + "_Knockout", dark_splines, [bar_hw] * len(dark_splines), col, ng_gc_ko, ko_z, "railroad_dark")
        _build_sphere_curve_obj(label + "_Light", light_splines, [bar_hw] * len(light_splines), col, ng_gc_light, trk_z, "great_circles")
        poly = gc_d.get("polyline") or []
        if len(poly) >= 2:
            pts_rail = [[p[0], p[1], p[2]] for p in poly]
            _build_sphere_curve_obj(label + "_Rails", [pts_rail], [bar_hw], col, ng_gc_rails, trk_z, "great_circles")

    # 3. Live Rotating RA/Dec Astrolabe Hairline Graticule
    grat = ephem.get("ra_dec_graticule_sphere") or {}
    g_splines = [item["pts"] for item in grat.get("ra_lines", []) if len(item.get("pts", [])) >= 2]
    g_splines += [item["pts"] for item in grat.get("dec_circles", []) if len(item.get("pts", [])) >= 2]
    _build_sphere_curve_obj("Graticule_RA_Dec", g_splines, [0.000050] * len(g_splines), col, ng_grat, "graticule", "graticule")

    # 4. Live Rotating Dashed IAU Constellation Boundaries
    bnd_dashes = []
    for item in ephem.get("iau_bounds_sphere", []):
        pts = item.get("pts") or []
        for i in range(0, len(pts) - 1, 2):
            bnd_dashes.append([pts[i], pts[i + 1]])
    _build_sphere_curve_obj("IAU_Constellation_Boundaries", bnd_dashes, [0.000052] * len(bnd_dashes), col, ng_bnd, "boundaries", "boundaries")


def build_milky_way_sphere(col, proto_col, ephem: dict, mats: dict, ng_stereo):
    """2-Layer Live Rotating Milky Way: Soft Galactic Nebula Ribbon + 3D Suspended Gold Stardust Motes."""
    rng = random.Random(20261213)
    pts = ephem.get("milky_way_stipples_sphere") or []
    coords, radii, z_offs = [], [], []
    rib_coords, rib_rads = [], []
    for idx, p in enumerate(pts):
        w = float(p[3]) if len(p) > 3 else 0.6
        c = (float(p[0]), float(p[1]), float(p[2]))
        # Thin dense Milky Way stipples (~48% kept) and shrink to delicate micro-stardust so constellations shine cleanly!
        if rng.random() < 0.48:
            coords.append(c)
            radii.append(0.000085 + 0.000085 * max(0.0, min(1.0, w)))
            z_offs.append(rng.uniform(0.0, 0.00032))
        # Subsample every 55th point for silky radial-feathered galactic haze wisps (low overdraw, super fast!)
        if idx % 55 == 0:
            rib_coords.append(c)
            rib_rads.append(0.0115 + 0.0065 * max(0.0, min(1.0, w)))

    # Layer 1: Soft translucent galactic haze ribbon
    m_rib = bpy.data.meshes.new("MilkyWay_Nebula_Ribbon_Mesh")
    if rib_coords:
        m_rib.vertices.add(len(rib_coords))
        m_rib.vertices.foreach_set("co", np.array(rib_coords, dtype=np.float32).ravel())
        ar = m_rib.attributes.new("point_radius", "FLOAT", "POINT")
        ar.data.foreach_set("value", np.array(rib_rads, dtype=np.float32))
    m_rib.update()
    ob_rib = bpy.data.objects.new("MilkyWay_Nebula_Ribbon", m_rib)
    ob_rib.data.materials.append(mats["milky_way_ribbon"])
    ob_rib.visible_shadow = False
    _link_only_to(ob_rib, col)
    _tag_layer(ob_rib, "milky_way_ribbon", "milky_way_ribbon")
    proto_rib = _build_flat_disc_prototype("Glyph_MW_Wisp", proto_col, mats["milky_way_ribbon"], n_seg=14)
    ng_rib = _build_point_project_gn("GN_MilkyWay_Ribbon", ng_stereo, proto_rib, mats["milky_way_ribbon"], r_max_clip=0.985)
    mod_rib = ob_rib.modifiers.new("GN_MilkyWay_Ribbon", "NODES")
    mod_rib.node_group = ng_rib

    # Layer 2: 3D Suspended Gold Stardust Motes
    mesh = bpy.data.meshes.new("MilkyWay_Stipple_Cloud_Mesh")
    if coords:
        mesh.vertices.add(len(coords))
        mesh.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
        a_r = mesh.attributes.new("point_radius", "FLOAT", "POINT")
        a_r.data.foreach_set("value", np.array(radii, dtype=np.float32))
        a_z = mesh.attributes.new("point_z_off", "FLOAT", "POINT")
        a_z.data.foreach_set("value", np.array(z_offs, dtype=np.float32))
    mesh.update()

    ob = bpy.data.objects.new("MilkyWay_Stipple_Cloud", mesh)
    ob.data.materials.append(mats["milky_way"])
    ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, "milky_way", "milky_way")

    proto_dot = _build_star_prototype("Glyph_Stipple_Dot", 5, 0.000055, proto_col, mats["milky_way"])
    ng_mw = _build_point_project_gn("GN_MilkyWay_Project", ng_stereo, proto_dot, mats["milky_way"], use_z_jitter=True, r_max_clip=0.994)
    mod = ob.modifiers.new("GN_MilkyWay_Project", "NODES")
    mod.node_group = ng_mw
    return ob, len(coords)


def build_constellations_sphere(col_art, proto_col, const_data: dict, mats: dict, ng_stereo):
    prof_burin = _build_profile_2d("Profile_Burin_Bevel", proto_col, half_w=1.0, height=0.44, flat_top_frac=0.72)
    ng_art = _build_curve_project_gn("GN_Celestial_Curve_Project", ng_stereo, prof_burin, mats["constellation"], uz_clip=-0.16, fixed_scale=0.96, fixed_z_scale=0.80)

    weight_hw = {"primary_contour": 0.000125, "primary": 0.000125, "secondary": 0.000092, "fine_detail": 0.000066, "detail": 0.000066}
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
            base_rad = min(0.000130, float(st["width_mm"]) * 0.0005 if "width_mm" in st else weight_hw.get(w_key, 0.000105))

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
                    taper = (0.40 + 0.60 * (edge / 0.14)) if edge < 0.14 else (0.94 + 0.12 * math.sin(math.pi * s_f))
                sp.points[i].radius = base_rad * taper
            sp.use_cyclic_u = False
            added += 1
            n_strokes += 1

        if added == 0:
            bpy.data.curves.remove(cd)
            continue
        ob = bpy.data.objects.new(f"ConstArt_{_sanitize(cname)}", cd)
        ob.data.materials.append(mats["constellation"])
        ob.visible_shadow = False
        _link_only_to(ob, col_art)
        _tag_layer(ob, "constellation_art", "constellation_art")
        mod = ob.modifiers.new("GN_Stereo_Project", "NODES")
        mod.node_group = ng_art
        n_cons += 1

    return n_cons, n_strokes


# ==============================================================================
# 7. STARS + 6 BESPOKE 3D HOLOGRAPHIC PLANETARY ORBS (MOON, SATURN, JUPITER, MARS, VENUS, MERCURY)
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
    return 0.00028 + 0.00009 * t


def _create_uv_sphere_ob(name: str, radius: float, z_squash: float, col, mat, segments: int = 40, rings: int = 24, role="planets", z_key="planets"):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co.z *= z_squash
    for f in bm.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    _link_only_to(ob, col)
    _tag_layer(ob, role, z_key)
    return ob


def _create_annulus_disc_ob(name: str, r_in: float, r_out: float, col, mat, n_seg: int = 72, parent=None, rot_euler=(0.0, 0.0, 0.0), y_ratio: float = 1.0, z_tilt_amp: float = 0.0):
    bm = bmesh.new()
    inner = [
        bm.verts.new((
            r_in * math.cos(2 * math.pi * i / n_seg),
            r_in * y_ratio * math.sin(2 * math.pi * i / n_seg),
            -z_tilt_amp * math.sin(2 * math.pi * i / n_seg),
        ))
        for i in range(n_seg)
    ]
    outer = [
        bm.verts.new((
            r_out * math.cos(2 * math.pi * i / n_seg),
            r_out * y_ratio * math.sin(2 * math.pi * i / n_seg),
            -z_tilt_amp * math.sin(2 * math.pi * i / n_seg),
        ))
        for i in range(n_seg)
    ]
    for i in range(n_seg):
        j = (i + 1) % n_seg
        f = bm.faces.new((inner[i], outer[i], outer[j], inner[j]))
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    ob.rotation_euler = rot_euler
    _link_only_to(ob, col)
    if parent is not None:
        ob.parent = parent
        ob.location = (0.0, 0.0, 0.0)
    return ob


def _build_holo_planet_rig(pname: str, col, mats: dict):
    """
    Create each celestial body's bespoke 3D holographic orb + secondary rings/corona!
    All Z-extents stay strictly inside the 2.2mm planet Z-slot (zero clipping into knockouts or bezel!).
    """
    children = []
    if pname == "Moon":
        root = _create_uv_sphere_ob("Planet_Moon", 0.0046, 0.22, col, mats["planet_Moon"], segments=48, rings=30)
    elif pname == "Saturn":
        # Oblate golden orb (2.30mm) + iconic foreshortened elliptical 3D rings (front in front, back behind orb!)
        root = _create_uv_sphere_ob("Planet_Saturn", 0.00230, 0.36, col, mats["planet_Saturn_Orb"], segments=40, rings=24)
        rings_ob = _create_annulus_disc_ob(
            "Planet_Saturn_Rings", 0.00302, 0.00615, col, mats["planet_Saturn_Rings"],
            n_seg=96, parent=root, rot_euler=(0.0, 0.0, math.radians(24.0)),
            y_ratio=0.431, z_tilt_amp=0.00058,
        )
        children.append(rings_ob)
    elif pname == "Jupiter":
        root = _create_uv_sphere_ob("Planet_Jupiter", 0.0039, 0.25, col, mats["planet_Jupiter"], segments=48, rings=28)
        tel = _create_annulus_disc_ob(
            "Planet_Jupiter_Telemetry", 0.00455, 0.00485, col, mats["planet_telemetry"],
            n_seg=64, parent=root, rot_euler=(0.0, 0.0, 0.0),
        )
        children.append(tel)
    elif pname == "Mars":
        root = _create_uv_sphere_ob("Planet_Mars", 0.0031, 0.30, col, mats["planet_Mars"], segments=40, rings=24)
    elif pname == "Venus":
        root = _create_uv_sphere_ob("Planet_Venus", 0.0036, 0.25, col, mats["planet_Venus_Orb"], segments=44, rings=26)
        cor = _create_uv_sphere_ob("Planet_Venus_Corona", 0.00455, 0.24, col, mats["planet_Venus_Corona"], segments=36, rings=20, role="planets_child", z_key="planets")
        cor.parent = root
        cor.location = (0.0, 0.0, 0.0)
        children.append(cor)
    else:  # Mercury
        root = _create_uv_sphere_ob("Planet_Mercury", 0.0026, 0.34, col, mats["planet_Mercury"], segments=36, rings=22)

    return root, children


def build_stars_and_planets_animated(col, proto_col, ephem: dict, layout: dict, mats: dict, ng_stereo):
    disc = layout["disc"]
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    # 1. 5-Tier Live Rotating Star Point-Clouds + Shadowless Star Void Knockouts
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
        1: ("Stars_Mag1_Sunburst", 0.00020),
        2: ("Stars_Mag2_Starburst", 0.00017),
        3: ("Stars_Mag3_CrossStar", 0.00013),
        4: ("Stars_Mag4_Diamond", 0.00010),
        5: ("Stars_Mag5_Pinpoint", 0.00007),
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
        ob.visible_shadow = False
        _link_only_to(ob, col)
        _tag_layer(ob, "stars", "stars")
        proto = _build_star_prototype(f"Glyph_Star_Mag{t}", t, ch, proto_col, mats["stars"])
        ng = _build_point_project_gn(f"GN_Stars_Mag{t}", ng_stereo, proto, mats["stars"], r_max_clip=0.996)
        mod = ob.modifiers.new("GN_Star_Project", "NODES")
        mod.node_group = ng

    # Shadowless Star Void Knockouts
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

    # 2. All 6 Bespoke Holographic Planetary Orbs — Keyframed 1..540!
    frames = ephem["frames"]
    planet_names = ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    planet_ko_rads = {"Moon": 0.0050, "Saturn": 0.0048, "Jupiter": 0.0046, "Venus": 0.0046, "Mars": 0.0036, "Mercury": 0.0031}
    planet_obs = {}

    for pname in planet_names:
        p_ob, p_children = _build_holo_planet_rig(pname, col, mats)
        bm_pko = bmesh.new()
        rk = planet_ko_rads[pname]
        ring = [bm_pko.verts.new((rk * math.cos(2 * math.pi * i / 32), rk * math.sin(2 * math.pi * i / 32), 0.0)) for i in range(32)]
        bm_pko.faces.new(ring)
        pko_ob = _finalize_bmesh_object(f"PlanetKO_{pname}", bm_pko, mats["knockout"], col, "planet_knockouts", "planet_knockouts", force_up_normals=True)
        planet_obs[pname] = (p_ob, pko_ob, p_children)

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
            for ob_t in (p_ob, pko_ob):
                ob_t.location.x = xm
                ob_t.location.y = ym
                ob_t.keyframe_insert(data_path="location", index=0, frame=fnum)
                ob_t.keyframe_insert(data_path="location", index=1, frame=fnum)
            for ob_t in [p_ob, pko_ob] + p_children:
                ob_t.hide_viewport = not vis
                ob_t.hide_render = not vis
                ob_t.keyframe_insert(data_path="hide_viewport", frame=fnum)
                ob_t.keyframe_insert(data_path="hide_render", frame=fnum)
            if pname == "Moon" and pd.get("moon_bright_limb_pa_disc_deg") is not None:
                p_ob.rotation_euler.z = math.radians(float(pd["moon_bright_limb_pa_disc_deg"]))
                p_ob.keyframe_insert(data_path="rotation_euler", index=2, frame=fnum)

    return {t: len(tier_pts[t][0]) for t in range(1, 6)}, planet_obs


# ==============================================================================
# 8. SKY LABELS (ZERO-COLLISION GLIDING + SEAMLESS VOID KNOCKOUTS)
# ==============================================================================

def _create_label_knockout_pad(name: str, parent_ob, half_w: float, half_h: float, col, mat_ko):
    bm = bmesh.new()
    c = min(half_w, half_h) * 0.35
    local = [
        (-half_w + c, -half_h), ( half_w - c, -half_h),
        ( half_w,     -half_h + c), ( half_w,      half_h - c),
        ( half_w - c,  half_h), (-half_w + c,  half_h),
        (-half_w,      half_h - c), (-half_w,     -half_h + c),
    ]
    bm.faces.new([bm.verts.new((lx, ly, 0.0)) for lx, ly in local])
    ob = _finalize_bmesh_object(name, bm, mat_ko, col, "sky_text_ko", "sky_text_ko", force_up_normals=True)
    ob.parent = parent_ob
    ob.location = (0.0, 0.0, 0.0)
    return ob


def build_animated_sky_labels(col, ctrl_ob, ephem: dict, layout: dict, mats: dict, fonts: dict):
    disc = layout["disc"]
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])
    frames = ephem["frames"]
    built = 0

    # 1. Fixed sky labels (ZENITH, POLE STAR, Meridian degrees)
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
            tracking=tr, z_key="sky_typography",
        )
        sz_m = sz_mm * 0.001
        tr_fac = (1.0 + tr) if tr < 0.70 else tr
        est_w = max(sz_m * 0.9, len(text) * sz_m * 0.54 * tr_fac)
        _create_label_knockout_pad(f"KO_{ob.name}", ob, est_w * 0.5 + 0.0005, sz_m * 0.44 + 0.0004, col, mats["knockout"])
        built += 1

    # 2. Gliding Celestial Labels (Constellations, Milky Way, Ecliptic, Equator)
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
        max_op = float(cl.get("opacity", 0.96))
        r_fade_in = max(0.91, float(cl.get("fade_r_start", 0.92)))
        r_fade_out = max(r_fade_in + 0.045, float(cl.get("fade_r_end", 0.975)))

        lines = cl.get("lines") or [text]
        body_txt = "\n".join(lines)
        sz_mm = float(cl.get("size_mm", 3.65))
        tr = float(cl.get("tracking", 0.10))
        ob = _create_font_ob(
            f"Lbl_Sky_{lid}", body_txt, cx, cy, sz_mm, 0.0,
            font, mats["sky_label"], col, align_x="CENTER", align_y="CENTER",
            tracking=tr, z_key="sky_typography",
        )
        ob.data.space_line = 1.05

        sz_m = sz_mm * 0.001
        tr_fac = (1.0 + tr) if tr < 0.70 else tr
        max_line_len = max(len(s) for s in lines)
        est_w = float(cl["box_w_mm"]) * 0.001 if "box_w_mm" in cl else max(sz_m * 0.9, max_line_len * sz_m * 0.54 * tr_fac)
        est_h = float(cl["box_h_mm"]) * 0.001 if "box_h_mm" in cl else (len(lines) * sz_m * 0.95)
        ko_ob = _create_label_knockout_pad(f"KO_Sky_{lid}", ob, est_w * 0.5 + 0.0005, est_h * 0.5 + 0.0004, col, mats["knockout_alpha"])

        for f_idx in range(0, len(frames)):
            if f_idx != 0 and f_idx != len(frames) - 1 and (f_idx % 6 != 0):
                continue
            fnum = f_idx + 1
            lst = float(frames[f_idx]["lst_deg"])
            u, v, rn, _, uz = _project_xyz_py(ex, ey, ez, lst)
            if uz <= 0.0 or rn >= r_fade_out:
                alpha, vis = 0.0, False
            elif rn <= r_fade_in:
                alpha, vis = max_op, True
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
            ob.color[3] = float(alpha)
            ob.keyframe_insert(data_path="color", index=3, frame=fnum)
            ko_ob.color[3] = float(min(1.0, alpha / max(0.01, max_op)))
            ko_ob.keyframe_insert(data_path="color", index=3, frame=fnum)
        built += 1

    # 3. Live Moving Planet Labels (crisp champagne-gold, synced with 6 bespoke planetary orbs!)
    pl_specs = layout.get("planet_label_specs") or {}
    moon_init_pct = round(float(((frames[0].get("planets") or {}).get("Moon") or {}).get("phase_pct", 22.0)))
    default_pl_labels = {
        "Moon": (f"MOON ({moon_init_pct}%)", 0.0, 0.0092),
        "Saturn": ("SATURN", 0.0, -0.0090),
        "Jupiter": ("JUPITER", 0.0068, -0.0088),
        "Mars": ("MARS", -0.0020, -0.0080),
        "Venus": ("VENUS", 0.0, 0.0095),
        "Mercury": ("MERCURY", 0.0, 0.0082),
    }
    for pidx, (pname, (def_txt, dx_d, dy_d)) in enumerate(default_pl_labels.items()):
        sp = pl_specs.get(pname) or pl_specs.get(pname.lower()) or {}
        lbl_txt = str(sp.get("text", def_txt)) if pname != "Moon" else def_txt
        off_mm = sp.get("offset_mm")
        if isinstance(off_mm, (list, tuple)) and len(off_mm) >= 2:
            dx_m = float(off_mm[0]) * 0.001
            dy_m = float(off_mm[1]) * 0.001
            # Slight extra clearance for sculpted 3D orbs & Saturn's tilted rings
            if abs(dy_m) < 0.0086:
                dy_m = math.copysign(0.0088, dy_m if dy_m != 0 else 1.0)
        else:
            dx_m, dy_m = dx_d, dy_d
        sz_mm = float(sp.get("size_mm", 3.70))

        p_lbl = _create_font_ob(
            f"Lbl_Planet_{pname}", lbl_txt, cx, cy, sz_mm, 0.0,
            fonts["italic"], mats["planet_label"], col, tracking=0.09, z_key="sky_typography",
        )
        sz_m = sz_mm * 0.001
        est_w = max(sz_m * 1.2, len(lbl_txt) * sz_m * 0.56 * 1.09)
        ko_p = _create_label_knockout_pad(f"KO_Planet_{pname}", p_lbl, est_w * 0.5 + 0.0006, sz_m * 0.48 + 0.0005, col, mats["knockout_alpha"])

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
            p_lbl.color[3] = float(alpha)
            p_lbl.keyframe_insert(data_path="color", index=3, frame=fnum)
            ko_p.color[3] = float(min(1.0, alpha / 0.98))
            ko_p.keyframe_insert(data_path="color", index=3, frame=fnum)
        built += 1

    return built


# ==============================================================================
# 9. COLLECTION 10: VOLUMETRIC HOLOGRAM CHAMBER + FLOATING SUSPENDED GOLD DUST
# ==============================================================================

def build_atmosphere_volumetrics_and_dust(col, proto_col, ctrl_ob, mats: dict, sheet_w: float, sheet_h: float, disc: dict, z_base_dust: float):
    cx, cy, r_disc = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    # 1. Zero-Variance Additive Volumetric Hologram Mist Plane (single fast plane, silky clean!)
    bm_v = bmesh.new()
    hw, hh = sheet_w * 0.54, sheet_h * 0.54
    z_plane = 0.0140
    v0 = bm_v.verts.new((-hw, -hh, z_plane))
    v1 = bm_v.verts.new(( hw, -hh, z_plane))
    v2 = bm_v.verts.new(( hw,  hh, z_plane))
    v3 = bm_v.verts.new((-hw,  hh, z_plane))
    bm_v.faces.new((v0, v1, v2, v3))
    bmesh.ops.recalc_face_normals(bm_v, faces=bm_v.faces)
    m_v = bpy.data.meshes.new("Holo_VolMist_Layer_1_Mesh")
    bm_v.to_mesh(m_v)
    bm_v.free()
    ob_v = bpy.data.objects.new("Holo_VolMist_Layer_1", m_v)
    ob_v.data.materials.append(mats["volume"])
    ob_v.visible_shadow = False
    _link_only_to(ob_v, col)

    # 2. Floating 3D Suspended Gold & Cyan Dust Motes (Ref 2 airborne gold dust catching the hologram!)
    rng = random.Random(20261214)
    n_motes = 640
    coords, rads, drifts = [], [], []
    for _ in range(n_motes):
        # Concentrate gracefully around the celestial disc & subtle corner spandrels (avoid dense HUD clutter!)
        if rng.random() < 0.76:
            rad = r_disc * math.sqrt(rng.uniform(0.02, 1.18))
            ang = rng.uniform(0.0, 2.0 * math.pi)
            px = cx + rad * math.cos(ang)
            py = cy + rad * math.sin(ang)
        else:
            px = rng.uniform(-sheet_w * 0.44, sheet_w * 0.44)
            py = rng.uniform(-sheet_h * 0.44, sheet_h * 0.44)
            # Keep bottom-left & bottom-right HUD clean
            if py < -0.145 and (px < -0.085 or px > 0.085):
                py = rng.uniform(0.16, sheet_h * 0.43)
        pz = z_base_dust + rng.uniform(0.003, 0.055)
        coords.append((px, py, pz))
        rads.append(rng.uniform(0.00024, 0.00072))
        drifts.append((rng.uniform(-0.0018, 0.0018), rng.uniform(0.0008, 0.0032), rng.uniform(-0.0005, 0.0008)))

    m_dust = bpy.data.meshes.new("Holo_Suspended_Gold_Motes_Mesh")
    m_dust.vertices.add(len(coords))
    m_dust.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
    a_r = m_dust.attributes.new("mote_radius", "FLOAT", "POINT")
    a_r.data.foreach_set("value", np.array(rads, dtype=np.float32))
    a_d = m_dust.attributes.new("mote_drift", "FLOAT_VECTOR", "POINT")
    a_d.data.foreach_set("vector", np.array(drifts, dtype=np.float32).ravel())
    m_dust.update()

    ob_d = bpy.data.objects.new("Holo_Suspended_Gold_Motes", m_dust)
    ob_d.data.materials.append(mats["suspended_dust"])
    ob_d.visible_shadow = False
    _link_only_to(ob_d, col)

    # Low-poly glowing sphere prototype for suspended dust motes
    bm_sp = bmesh.new()
    bmesh.ops.create_icosphere(bm_sp, subdivisions=1, radius=1.0)
    for f in bm_sp.faces:
        f.smooth = True
    m_sp = bpy.data.meshes.new("Glyph_Dust_Mote_Mesh")
    bm_sp.to_mesh(m_sp)
    bm_sp.free()
    proto_mote = bpy.data.objects.new("Glyph_Dust_Mote", m_sp)
    proto_mote.data.materials.append(mats["suspended_dust"])
    proto_mote.visible_shadow = False
    _link_only_to(proto_mote, proto_col)

    # GeoNodes modifier gently drifts suspended dust motes across the 18s animation via `holo_time`!
    ng_d = bpy.data.node_groups.new("GN_Suspended_Dust_Drift", "GeometryNodeTree")
    ng_d.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng_d.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    dn, dl = ng_d.nodes, ng_d.links
    d_in, d_out = dn.new("NodeGroupInput"), dn.new("NodeGroupOutput")

    n_ht = dn.new("ShaderNodeValue")
    n_ht.outputs[0].default_value = 0.0
    _add_safe_driver(n_ht.outputs[0], "default_value", ctrl_ob, "holo_time")

    n_dr = dn.new("GeometryNodeInputNamedAttribute")
    n_dr.data_type = "FLOAT_VECTOR"
    n_dr.inputs["Name"].default_value = "mote_drift"

    n_vsc = dn.new("ShaderNodeVectorMath")
    n_vsc.operation = "SCALE"
    dl.new(n_dr.outputs["Attribute"], n_vsc.inputs[0])
    dl.new(n_ht.outputs[0], n_vsc.inputs["Scale"])

    n_sp = dn.new("GeometryNodeSetPosition")
    dl.new(d_in.outputs["Geometry"], n_sp.inputs["Geometry"])
    dl.new(n_vsc.outputs["Vector"], n_sp.inputs["Offset"])

    n_mr = dn.new("GeometryNodeInputNamedAttribute")
    n_mr.data_type = "FLOAT"
    n_mr.inputs["Name"].default_value = "mote_radius"
    n_scv = dn.new("ShaderNodeCombineXYZ")
    dl.new(n_mr.outputs["Attribute"], n_scv.inputs["X"])
    dl.new(n_mr.outputs["Attribute"], n_scv.inputs["Y"])
    dl.new(n_mr.outputs["Attribute"], n_scv.inputs["Z"])

    n_oi = dn.new("GeometryNodeObjectInfo")
    n_oi.inputs["Object"].default_value = proto_mote
    n_inst = dn.new("GeometryNodeInstanceOnPoints")
    dl.new(n_sp.outputs["Geometry"], n_inst.inputs["Points"])
    dl.new(n_oi.outputs["Geometry"], n_inst.inputs["Instance"])
    dl.new(n_scv.outputs["Vector"], n_inst.inputs["Scale"])

    n_sm = dn.new("GeometryNodeSetMaterial")
    n_sm.inputs["Material"].default_value = mats["suspended_dust"]
    dl.new(n_inst.outputs["Instances"], n_sm.inputs["Geometry"])
    dl.new(n_sm.outputs["Geometry"], d_out.inputs["Geometry"])

    mod_d = ob_d.modifiers.new("GN_Suspended_Dust_Drift", "NODES")
    mod_d.node_group = ng_d
    return ob_v, ob_d


# ==============================================================================
# 10. BLENDER 5.3 MULTI-TIER OPTICAL BLOOM COMPOSITOR + STATIC CAMERA & LIGHTS
# ==============================================================================

def build_ahsoka_compositor(scene):
    """
    Professional VFX Multi-Tier Optical Bloom (Blender 5.3 CompositorNodeTree):
      1. Tight Core Bloom (`Bloom`, threshold=1.25, size=0.42, strength=0.34) — rich holographic halo!
      2. Wide Atmospheric Glow (`Fog Glow`, threshold=2.10, size=0.72, strength=0.20) — cinematic depth!
      3. Subtle 4-Point Starlight Streaks (`Streaks`, threshold=4.40, strength=0.085) — Mag 1 & Venus glint!
    Zero milky blanket wash — blacks remain deep abyssal midnight-teal!
    """
    ng = bpy.data.node_groups.new("Ahsoka_Holo_Compositor", "CompositorNodeTree")
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    nodes, links = ng.nodes, ng.links

    n_rl = nodes.new("CompositorNodeRLayers")

    # Stage 1: Tight golden optical bloom calibrated to keep fine harp strings (Lyra) & labels razor-sharp!
    n_g1 = nodes.new("CompositorNodeGlare")
    n_g1.name = "Glare_Core_Bloom"
    n_g1.inputs["Type"].default_value = "Bloom"
    n_g1.inputs["Quality"].default_value = "High"
    n_g1.inputs["Threshold"].default_value = 1.85
    n_g1.inputs["Smoothness"].default_value = 0.28
    n_g1.inputs["Strength"].default_value = 0.24
    n_g1.inputs["Size"].default_value = 0.42
    n_g1.inputs["Saturation"].default_value = 1.06
    n_g1.inputs["Tint"].default_value = (1.0, 0.94, 0.82, 1.0)
    links.new(n_rl.outputs["Image"], n_g1.inputs["Image"])

    # Stage 2: Wide cinematic atmospheric Fog Glow (only catches brighter stars/planets/peaks)
    n_g2 = nodes.new("CompositorNodeGlare")
    n_g2.name = "Glare_Wide_Atmosphere"
    n_g2.inputs["Type"].default_value = "Fog Glow"
    n_g2.inputs["Quality"].default_value = "High"
    n_g2.inputs["Threshold"].default_value = 2.45
    n_g2.inputs["Smoothness"].default_value = 0.30
    n_g2.inputs["Strength"].default_value = 0.18
    n_g2.inputs["Size"].default_value = 0.72
    n_g2.inputs["Tint"].default_value = (0.98, 0.92, 0.80, 1.0)
    links.new(n_g1.outputs["Image"], n_g2.inputs["Image"])

    # Stage 3: Delicate Star Wars anamorphic/starlight glint on brightest Mag 1 stars & Morning Star Venus!
    n_g3 = nodes.new("CompositorNodeGlare")
    n_g3.name = "Glare_Star_Streaks"
    n_g3.inputs["Type"].default_value = "Streaks"
    n_g3.inputs["Quality"].default_value = "High"
    n_g3.inputs["Threshold"].default_value = 4.50
    n_g3.inputs["Strength"].default_value = 0.08
    n_g3.inputs["Streaks"].default_value = 4
    n_g3.inputs["Streaks Angle"].default_value = math.radians(18.0)
    n_g3.inputs["Iterations"].default_value = 3
    n_g3.inputs["Fade"].default_value = 0.84
    n_g3.inputs["Color Modulation"].default_value = 0.18
    links.new(n_g2.outputs["Image"], n_g3.inputs["Image"])

    n_out = nodes.new("NodeGroupOutput")
    links.new(n_g3.outputs["Image"], n_out.inputs["Image"])

    scene.compositing_node_group = ng
    scene.use_nodes = True
    return ng


def build_rig_static_camera_and_lights(col, scene, ephem: dict, layout: dict):
    sheet_w = float(layout["sheet"]["width_m"])
    sheet_h = float(layout["sheet"]["height_m"])
    frames = ephem["frames"]

    # 1. HOLO_CONTROLS Empty with keyframed unwrapped `lst_deg` AND linear `holo_time` (0.0 -> 18.0s)!
    ctrl = bpy.data.objects.new("HOLO_CONTROLS", None)
    ctrl.empty_display_type = "SPHERE"
    ctrl.empty_display_size = 0.018
    ctrl.location = (sheet_w * 0.5 + 0.04, sheet_h * 0.5 - 0.04, 0.01)
    ctrl["glow_gain"] = 1.0
    ctrl["flicker_amount"] = 1.0
    ctrl["volume_density"] = 1.0
    _link_only_to(ctrl, col)

    prev_lst, offset = None, 0.0
    for idx, fd in enumerate(frames):
        fnum = idx + 1
        raw = float(fd["lst_deg"])
        if prev_lst is not None and (raw + offset) < prev_lst - 180.0:
            offset += 360.0
        unwrapped = raw + offset
        prev_lst = unwrapped
        ctrl["lst_deg"] = unwrapped
        ctrl.keyframe_insert(data_path='["lst_deg"]', frame=fnum)

    # Smooth linear `holo_time` (0.0s -> 18.0s across 1..540) driving all 4D procedural shaders & dust drift!
    ctrl["holo_time"] = 0.0
    ctrl.keyframe_insert(data_path='["holo_time"]', frame=1)
    ctrl["holo_time"] = 18.0
    ctrl.keyframe_insert(data_path='["holo_time"]', frame=540)
    # Force linear interpolation on holo_time so flicker & shimmer velocity never stalls at start/end!
    if ctrl.animation_data and ctrl.animation_data.action:
        act = ctrl.animation_data.action
        fcurves = list(getattr(act, "fcurves", []))
        if not fcurves and hasattr(act, "layers"):
            for layer in act.layers:
                for strip in layer.strips:
                    for bag in getattr(strip, "channelbags", []):
                        fcurves.extend(bag.fcurves)
        for fc in fcurves:
            if "holo_time" in fc.data_path:
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"

    # 2. Deep Space World (pure dark abyss so volumetrics & gold bloom pop with maximum dynamic range!)
    world = bpy.data.worlds.new("Ahsoka_Holo_Void_World")
    if world.node_tree is None:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is not None:
        bg.inputs[0].default_value = holo_ui.hex_to_linear_rgba("#020A10")
        bg.inputs[1].default_value = 0.04
    scene.world = world

    # 3. Sculpted Volumetric Projector Lights (warm golden key + cool Seatos cyan grazing rim!)
    # Warm golden projector softbox catching metallic gold facets & upper volumetric wisps
    l_gold = bpy.data.lights.new("Light_Holo_Gold_Key", "AREA")
    l_gold.shape = "DISK"
    l_gold.size = 0.42
    l_gold.color = (1.0, 0.86, 0.56)
    l_gold.energy = 6.5
    gold_ob = bpy.data.objects.new("Light_Holo_Gold_Key", l_gold)
    gold_ob.location = (0.14, 0.16, 0.65)
    gold_ob.rotation_euler = (Vector((0.0, 0.02, 0.0)) - gold_ob.location).to_track_quat("-Z", "Y").to_euler()
    _link_only_to(gold_ob, col)

    # Cool Seatos cyan-teal oblique volumetric accent beam (grazes the structured 3D volume noise!)
    l_cyan = bpy.data.lights.new("Light_Holo_Cyan_VolRim", "SPOT")
    l_cyan.spot_size = math.radians(52.0)
    l_cyan.spot_blend = 0.65
    l_cyan.shadow_soft_size = 0.08
    l_cyan.color = (0.28, 0.84, 1.0)
    l_cyan.energy = 8.5
    cyan_ob = bpy.data.objects.new("Light_Holo_Cyan_VolRim", l_cyan)
    cyan_ob.location = (-0.42, 0.24, 0.28)
    cyan_ob.rotation_euler = (Vector((0.02, 0.02, 0.02)) - cyan_ob.location).to_track_quat("-Z", "Y").to_euler()
    _link_only_to(cyan_ob, col)

    # Subtle warm amber counter-rim light from lower-right catching metallic planetary relief & volume!
    l_amb = bpy.data.lights.new("Light_Holo_Amber_Rim", "SPOT")
    l_amb.spot_size = math.radians(48.0)
    l_amb.spot_blend = 0.70
    l_amb.shadow_soft_size = 0.08
    l_amb.color = (1.0, 0.72, 0.34)
    l_amb.energy = 5.5
    amb_ob = bpy.data.objects.new("Light_Holo_Amber_Rim", l_amb)
    amb_ob.location = (0.40, -0.26, 0.26)
    amb_ob.rotation_euler = (Vector((-0.02, 0.01, 0.02)) - amb_ob.location).to_track_quat("-Z", "Y").to_euler()
    _link_only_to(amb_ob, col)

    # 4. ROCK-STILL STATIC OVERHEAD HERO CAMERA (`Cam_Static_Hero`) — ZERO MOTION ACROSS ALL 540 FRAMES!
    cam_s = bpy.data.cameras.new("Cam_Static_Hero")
    cam_s.type = "PERSP"
    cam_s.sensor_fit = "VERTICAL"
    cam_s.sensor_height = 24.0
    cam_s.lens = 75.0
    cam_s.clip_start = 0.01
    cam_s.clip_end = 10.0
    cam_s.dof.use_dof = False

    cam_s_ob = bpy.data.objects.new("Cam_Static_Hero", cam_s)
    cam_s_ob.location = (0.0, 0.0, 1.595)
    cam_s_ob.rotation_euler = (0.0, 0.0, 0.0)
    _link_only_to(cam_s_ob, col)

    # 5. Macro Inspection Camera (moved dynamically during Stage-1 QA to inspect all 6 planets & legend at 1:1!)
    cam_m = bpy.data.cameras.new("Cam_QA_Macro")
    cam_m.type = "ORTHO"
    cam_m.ortho_scale = 0.022
    cam_m.clip_start = 0.005
    cam_m.clip_end = 10.0
    cam_m_ob = bpy.data.objects.new("Cam_QA_Macro", cam_m)
    cam_m_ob.location = (0.0, 0.0, 0.45)
    cam_m_ob.rotation_euler = (0.0, 0.0, 0.0)
    _link_only_to(cam_m_ob, col)

    scene.camera = cam_s_ob
    return ctrl, cam_s_ob, cam_m_ob


def apply_static_z_stack(z_state: dict):
    for ob in bpy.data.objects:
        zk = ob.get("celestial_z_key")
        if not zk or zk not in z_state:
            continue
        zs = z_state[zk]
        if ob.parent is not None:
            p_zk = ob.parent.get("celestial_z_key")
            if p_zk == zk:
                ob.location.z = 0.0
            elif p_zk in z_state:
                ob.location.z = zs["z_loc"] - z_state[p_zk]["z_loc"]
            else:
                ob.location.z = zs["z_loc"]
        else:
            ob.location.z = zs["z_loc"]
        if ob.type == "FONT":
            ob.data.extrude = zs["font_extrude"]
            ob.data.bevel_depth = zs["font_bevel"]


def embed_hud_and_ui_scripts(layout: dict, ephem: dict):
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

    if UI_SCRIPT_PATH.is_file():
        txt_ui = bpy.data.texts.get("pathfindr_celestial_ahsoka_ui.py") or bpy.data.texts.new("pathfindr_celestial_ahsoka_ui.py")
        txt_ui.clear()
        txt_ui.write(UI_SCRIPT_PATH.read_text(encoding="utf-8"))
        txt_ui.use_module = True


# ==============================================================================
# 11. HARD AUTOMATED INTEGRITY AUDIT (STAR PARITY + STATIC CAMERA + ZERO ESCAPED STARS)
# ==============================================================================

def verify_ahsoka_integrity(scene, ephem: dict, layout: dict):
    disc = layout["disc"]
    dcx, dcy = float(disc["cx_m"]), float(disc["cy_m"])

    # 1. Verify zero shadow on aperture bezel
    bz = bpy.data.objects.get("Paper_Aperture_Bezel")
    assert bz is not None and bz.visible_shadow is False, "Paper_Aperture_Bezel.visible_shadow must be False!"

    # 2. Verify exact 1:1 star count parity & max_r <= 0.174 m across 6 epochs!
    tier_obs = {
        "1": bpy.data.objects["Stars_Mag1_Sunburst"],
        "2": bpy.data.objects["Stars_Mag2_Starburst"],
        "3": bpy.data.objects["Stars_Mag3_CrossStar"],
        "4": bpy.data.objects["Stars_Mag4_Diamond"],
        "5": bpy.data.objects["Stars_Mag5_Pinpoint"],
    }
    for fnum in (1, 100, 240, 375, 480, 535):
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
        assert max_r <= 0.174, f"Escaped star at F{fnum}: r={max_r:.4f} m!"
        for tk in ("1", "2", "3", "4", "5"):
            assert actual[tk] == int(expected[tk]), f"Star parity mismatch F{fnum} T{tk}: {actual[tk]} vs {expected[tk]}"
    print("  [AUDIT PASS] Exact 1:1 star count parity across F001/F100/F240/F375/F480/F535 & max_r <= 0.174 m!", flush=True)

    # 3. Verify ROCK-STILL STATIC CAMERA across ALL 540 frames (0.000000 motion!)
    cam_ob = bpy.data.objects["Cam_Static_Hero"]
    ref_loc = tuple(cam_ob.matrix_world.translation)
    ref_rot = tuple(cam_ob.matrix_world.to_euler("XYZ"))
    for fnum in (1, 90, 180, 270, 360, 450, 540):
        scene.frame_set(fnum)
        loc = tuple(cam_ob.matrix_world.translation)
        rot = tuple(cam_ob.matrix_world.to_euler("XYZ"))
        assert max(abs(a - b) for a, b in zip(loc, ref_loc)) < 1e-6, f"Static camera moved at F{fnum}!"
        assert max(abs(a - b) for a, b in zip(rot, ref_rot)) < 1e-6, f"Static camera rotated at F{fnum}!"
    print("  [AUDIT PASS] Static camera locked at (0.0, 0.0, 1.595), rot=(0,0,0) across ALL 540 frames!", flush=True)

    # 4. Verify all 6 unique planetary shaders exist & are assigned!
    for pname in ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury"):
        pob = bpy.data.objects.get(f"Planet_{pname}")
        assert pob is not None and len(pob.data.materials) >= 1, f"Missing bespoke planet {pname}!"
        assert pob.data.materials[0].name.startswith("Mat_Holo_Planet_"), f"Planet {pname} missing unique shader!"
    print("  [AUDIT PASS] All 6 celestial bodies have dedicated bespoke holographic shaders!", flush=True)
    scene.frame_set(1)


# ==============================================================================
# 12. STAGE-1 QA RENDERS: 6 FULL KEYFRAMES + MOTION-PAIR + 6-PLANET MACRO + LEGEND CROP
# ==============================================================================

def render_stage1_qa_suite(scene, ephem: dict, layout: dict, kf_dir: Path, samples: int = 40):
    kf_dir.mkdir(parents=True, exist_ok=True)
    disc = layout["disc"]
    dcx, dcy, dr = float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"])

    cam_hero = bpy.data.objects["Cam_Static_Hero"]
    cam_macro = bpy.data.objects["Cam_QA_Macro"]

    # 1. Six full-resolution static-camera keyframes across the full 18s Sunset -> Sunrise arc
    #    PLUS an adjacent motion/flicker pair (F270 + F273) to prove subtle realistic localized flicker!
    keyframes = [
        (1,   "ahsoka_kf_001_sunset.png"),
        (100, "ahsoka_kf_100_evening.png"),
        (270, "ahsoka_kf_270_midnight.png"),
        (273, "ahsoka_kf_273_midnight_flicker_pair.png"),
        (385, "ahsoka_kf_385_deepnight.png"),
        (465, "ahsoka_kf_465_predawn.png"),
        (535, "ahsoka_kf_535_sunrise.png"),
    ]
    scene.camera = cam_hero
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1350
    scene.cycles.samples = int(samples)

    times = []
    for fnum, fname in keyframes:
        scene.frame_set(fnum)
        holo_ui.update_hud_for_frame(fnum)
        bpy.context.view_layer.update()
        out_p = kf_dir / fname
        scene.render.filepath = str(out_p)
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        times.append(dt)
        print(f"[STAGE 1 KF] Frame {fnum:03d} -> {fname} ({dt:.2f}s @ {samples} spp)", flush=True)

    avg_s = sum(times) / len(times)
    print(f"[BENCHMARK] Avg={avg_s:.2f}s/frame ({samples} spp Cycles, 1080x1350) -> Est 540f local = {avg_s*540/60:.1f} min", flush=True)

    # 2. Dedicated 1:1 Macro Renders of ALL 6 Bespoke Planetary Shaders (512x512 each!)
    planet_macro_specs = [
        ("Moon",    45,  0.0165),
        ("Saturn",  120, 0.0175),
        ("Jupiter", 365, 0.0155),
        ("Mars",    385, 0.0135),
        ("Venus",   475, 0.0155),
        ("Mercury", 528, 0.0120),
    ]
    scene.camera = cam_macro
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.cycles.samples = max(48, int(samples))
    macro_dir = kf_dir / "macros"
    macro_dir.mkdir(parents=True, exist_ok=True)
    for pname, fnum, oscale in planet_macro_specs:
        scene.frame_set(fnum)
        holo_ui.update_hud_for_frame(fnum)
        bpy.context.view_layer.update()
        pob = bpy.data.objects[f"Planet_{pname}"]
        cam_macro.location = (pob.location.x, pob.location.y, 0.45)
        cam_macro.data.ortho_scale = oscale
        out_m = macro_dir / f"macro_planet_{pname.lower()}.png"
        scene.render.filepath = str(out_m)
        bpy.ops.render.render(write_still=True)
        print(f"[PLANET MACRO] {pname} @ F{fnum:03d} -> {out_m.name}", flush=True)

    # 3. Dedicated 1:1 Bottom-Left Clarified `STARS VISIBLE` Legend Macro (720x540)
    scene.frame_set(1)
    holo_ui.update_hud_for_frame(1)
    bpy.context.view_layer.update()
    cam_macro.location = (-0.130, -0.190, 0.45)
    cam_macro.data.ortho_scale = 0.095
    scene.render.resolution_x = 720
    scene.render.resolution_y = 540
    scene.render.filepath = str(macro_dir / "macro_bottom_left_legend.png")
    bpy.ops.render.render(write_still=True)
    print("[LEGEND MACRO] Saved macro_bottom_left_legend.png", flush=True)

    # Restore hero camera & resolution before saving/exiting!
    scene.camera = cam_hero
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1350
    scene.cycles.samples = int(samples)
    scene.frame_set(1)
    holo_ui.update_hud_for_frame(1)
    return avg_s


def main():
    t0 = time.time()
    args = parse_args()

    ephem = json.loads(Path(args.ephem).read_text(encoding="utf-8"))
    const_data = json.loads(Path(args.constellations).read_text(encoding="utf-8"))
    layout = json.loads(Path(args.layout).read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Maui_Heavens_Ahsoka_Hologram"

    holo_ui.register()
    backend = _configure_cycles_and_agx(scene, res_x=1080, res_y=1350, samples=args.samples)

    col_01 = _ensure_collection("01_Void_Aperture_Substrate")
    col_02 = _ensure_collection("02_Neatline_Frame_Furniture")
    col_03 = _ensure_collection("03_Great_Circles_Graticule")
    col_04 = _ensure_collection("04_Milky_Way_Stipple")
    col_05 = _ensure_collection("05_Constellation_Illustrations")
    col_07 = _ensure_collection("07_Engraved_Stars_Planets")
    col_08 = _ensure_collection("08_Typography_Labels")
    col_09 = _ensure_collection("09_Holo_Rig_Camera_Lights")
    col_10 = _ensure_collection("10_Holo_Atmosphere_Dust")
    col_proto = _ensure_collection("_Prototypes")
    col_proto.hide_viewport = True
    col_proto.hide_render = True

    disc = layout["disc"]
    sheet_w, sheet_h = float(layout["sheet"]["width_m"]), float(layout["sheet"]["height_m"])

    ctrl_ob, _, _ = build_rig_static_camera_and_lights(col_09, scene, ephem, layout)
    mats = build_all_ahsoka_materials(ctrl_ob, disc)
    fonts = _load_fonts(layout)
    ng_stereo = _build_stereographic_subnode(ctrl_ob, float(disc["cx_m"]), float(disc["cy_m"]), float(disc["r_m"]), LAT_DEG)

    z_state = holo_ui.compute_holo_z_state(1.0)
    build_void_aperture_substrate(col_01, mats["void"], sheet_w, sheet_h, disc, z_state["aperture_bezel"]["z_loc"])
    build_frame_furniture(col_02, layout, mats, fonts)
    build_great_circles_and_graticule(col_03, col_proto, ephem, layout, mats, ng_stereo)
    _, n_mw = build_milky_way_sphere(col_04, col_proto, ephem, mats, ng_stereo)
    n_cons, n_strokes = build_constellations_sphere(col_05, col_proto, const_data, mats, ng_stereo)
    star_counts, planet_obs = build_stars_and_planets_animated(col_07, col_proto, ephem, layout, mats, ng_stereo)
    n_labels = build_animated_sky_labels(col_08, ctrl_ob, ephem, layout, mats, fonts)
    build_atmosphere_volumetrics_and_dust(col_10, col_proto, ctrl_ob, mats, sheet_w, sheet_h, disc, z_state["suspended_dust"]["z_loc"])

    apply_static_z_stack(z_state)
    build_ahsoka_compositor(scene)
    embed_hud_and_ui_scripts(layout, ephem)

    scene.frame_set(1)
    holo_ui.update_hud_for_frame(1)
    verify_ahsoka_integrity(scene, ephem, layout)

    try:
        bpy.ops.file.pack_all()
    except Exception as exc:
        print(f"[WARN] pack_all: {exc}", flush=True)

    out_blend = Path(args.out_blend)
    out_blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)

    packed_fonts = [(f.name, f.packed_file is not None) for f in bpy.data.fonts]
    print(
        f"[AHSOKA HOLOGRAM BLEND SAVED in {time.time() - t0:.1f}s] {out_blend} ({out_blend.stat().st_size / 1e6:.2f} MB)\n"
        f"  Backend: {backend} | Static Camera Locked | AgX + 3-Tier Bloom Compositor + 3D Volumetrics\n"
        f"  Live GN Constellations: {n_cons} ({n_strokes} strokes) | Milky Way Motes: {n_mw}\n"
        f"  Live GN Stars: {star_counts} | Bespoke 3D Planets: {list(planet_obs.keys())}\n"
        f"  Animated Sky Labels: {n_labels} | Packed Fonts: {packed_fonts}",
        flush=True,
    )

    if args.render_keyframes:
        render_stage1_qa_suite(scene, ephem, layout, Path(args.kf_dir), samples=args.samples)


if __name__ == "__main__":
    main()
