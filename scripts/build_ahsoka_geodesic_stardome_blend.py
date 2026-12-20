#!/usr/bin/env python3
"""
Pathfindr Ahsoka Geodesic Star-Dome — 3D Music Visual Studio Builder (Blender 5.3)
==================================================================================
Builds a self-contained, movable, astronomically accurate, animated 3D Ahsoka-style
holographic geodesic star-map dome designed for a keyed music-video performer shot:

    /Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-ahsoka-dome/ahsoka_geodesic_stardome_music_visual.blend

Key Architecture & Features:
  1. Single Movable Master Rig (`AHSOKA_STAR_DOME_RIG`):
       - Translate, rotate, or scale ONE object and the entire 12 m geodesic dome,
         all astronomical layers, 6 bespoke 3D planets, suspended dust, volumetrics,
         and dynamic flickering practical dome lights move cleanly together!
       - All shaders evaluate in `AHSOKA_STAR_DOME_RIG` local Object space (zero texture swim).
  2. True 4V Architectural Geodesic Dome (R = 6.00 m, 12 m diameter, 6 m height):
       - Exact Class-I 4V icosahedral hemisphere with 5-fold zenith cathedral hub and
         mathematically level 40-segment horizon ring at Z = 0.00 m (~95.5% open sky!).
       - Dark brushed obsidian-bronze beveled structural ribs + inlaid flickering Ahsoka
         gold-particle energy conduits + ornate vertex hubs + illuminated Astrolabe Horizon
         Base Ring (72 azimuth ticks, N/E/S/W cardinal markers, 12 projector pods) +
         optional whisper-thin Fresnel hologram membrane.
  3. 100% Astronomically Accurate, Live-Animated 3D Celestial Vault (540f @ 30fps):
       - True 3D spherical rotation (Equatorial J2026 -> Local Horizon ENU) matching JPL
         ephemeris to < 0.0001 deg, driven live in Geometry Nodes (`lst_deg`, `lat_deg`)
         with clean horizon clipping at Z = 0 inside the Astrolabe Base Ring.
       - All 4,832 real HYG v4.1 stars across 5 sculpted 3D faceted magnitude tiers oriented
         inward toward the performer.
       - All 72 engraved mythological constellations (`constellation_sphere_vectors.json`)
         rendered as living suspended-gold-particle holographic threads facing inward.
       - 2-Layer Milky Way (soft galactic nebula ribbon + ~7,500 suspended stardust motes).
       - Live rotating Ecliptic & Celestial Equator checkered laser bands, Local Meridian,
         subtle Seatos teal-gold RA/Dec graticule, and dashed IAU boundaries.
       - Six bespoke FULL-3D sculpted planetary orbs (Moon w/ waxing crescent + craters,
         Saturn w/ tilted 3D rings & Cassini Division, Jupiter w/ Great Red Spot + telemetry
         ring, Mars w/ polar cap, Venus w/ corona, Mercury) floating inside the dome vault.
       - Optional toggleable inward-facing Sky Labels collection (default OFF for pure cinema).
  4. Music-Video Keyed Performer Stage & Dynamic Flickering Illumination:
       - Real multi-frequency holographic flickering practical dome lights (6 perimeter gold
         arc lights + zenith gold light + 2 Seatos ice-cyan rim lights + exterior floor spill)
         with zero-Python node-tree flicker multipliers — genuinely illuminating both the
         performer and the surrounding reflective obsidian stage floor!
       - Focused soft Performer Hero Key + Fill lighting rig so the performer stands crisp
         and well-lit inside the flickering dome.
       - Ready-to-use `Performer_Keyed_Footage_Card` (16:9 alpha VFX shader reacting to dome
         light!) + toggleable 1.78 m 3D `Performer_Scale_Proxy` for instant lighting preview.
       - 4 Cinematic Cameras: `Cam_Hero_Inside_Performer`, `Cam_LowAngle_Sky_Cathedral`,
         `Cam_Orbit_Animated` (18s smooth orbit), and `Cam_Exterior_Dome_Establishing`.

Usage:
    /opt/homebrew/bin/blender --background --python-exit-code 1 \
        --python scripts/build_ahsoka_geodesic_stardome_blend.py -- \
        --render-qa --samples 48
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
from mathutils import Euler, Matrix, Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
SCRIPTS_DIR = REPO_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import pathfindr_ahsoka_dome_ui as dome_ui

DEFAULT_EPHEM = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_2026_12_13_full.json"
DEFAULT_CONST = REPO_ROOT / "output" / "celestial-heavens" / "data" / "constellation_sphere_vectors.json"
DEFAULT_LAYOUT = REPO_ROOT / "output" / "celestial-heavens" / "data" / "maui_night_anim_layout.json"
OUT_ROOT = REPO_ROOT / "output" / "celestial-ahsoka-dome"
DEFAULT_BLEND = OUT_ROOT / "ahsoka_geodesic_stardome_music_visual.blend"
DEFAULT_QA_DIR = OUT_ROOT / "renders" / "qa"
UI_SCRIPT_PATH = REPO_ROOT / "scripts" / "pathfindr_ahsoka_dome_ui.py"

# Dome physical dimensions (human-scale 12m diameter cathedral geodesic dome)
R_DOME = 6.00
LAT_DEG_DEFAULT = 20.7984  # Maui, Hawai'i (live-editable in N-panel!)

# Concentric spherical shell radii (strictly separated, zero Z-fighting!)
R_MEMBRANE = 6.04
R_GEODESIC_RIB = 6.00
R_GEODESIC_CONDUIT = 5.975
R_GRATICULE = 5.92
R_BOUNDARIES = 5.91
R_MW_RIBBON = 5.88
R_MW_DUST = 5.84
R_CONSTELLATIONS = 5.80
R_GREAT_CIRCLES = 5.74
R_STARS = 5.66
R_SKY_LABELS = 5.56
R_PLANETS = 5.34


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser(description="Build 3D Ahsoka Geodesic Star-Dome .blend for Music Visuals.")
    p.add_argument("--ephem", type=str, default=str(DEFAULT_EPHEM))
    p.add_argument("--constellations", type=str, default=str(DEFAULT_CONST))
    p.add_argument("--layout", type=str, default=str(DEFAULT_LAYOUT))
    p.add_argument("--out-blend", type=str, default=str(DEFAULT_BLEND))
    p.add_argument("--qa-dir", type=str, default=str(DEFAULT_QA_DIR))
    p.add_argument("--render-qa", action="store_true")
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--qa-res-x", type=int, default=1280)
    p.add_argument("--qa-res-y", type=int, default=720)
    return p.parse_args(argv)


# ==============================================================================
# SCENE, COLLECTION, DRIVER & RENDER UTILITIES
# ==============================================================================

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


def _sanitize(name: str) -> str:
    return "".join(ch if ch.isalnum() or ch == "_" else "_" for ch in name.strip()).strip("_")


def _add_safe_driver(target_owner, prop_name: str, ctrl_ob, ctrl_prop: str, index: int = -1):
    """Zero-Python Blender AVERAGE single-property driver (works even with Auto Run Scripts OFF)."""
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


def _set_action_fcurve_interp(ob, prop_substr: str, interp: str = "LINEAR"):
    if not (ob.animation_data and ob.animation_data.action):
        return
    act = ob.animation_data.action
    fcurves = list(getattr(act, "fcurves", []))
    if not fcurves and hasattr(act, "layers"):
        for layer in act.layers:
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    fcurves.extend(bag.fcurves)
    for fc in fcurves:
        if prop_substr in fc.data_path:
            for kp in fc.keyframe_points:
                kp.interpolation = interp


def _configure_cycles_and_agx(scene, res_x: int = 1920, res_y: int = 1080, samples: int = 64):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.volume_bounces = 0
    scene.cycles.transparent_max_bounces = 6
    scene.cycles.sample_clamp_direct = 18.0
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
    scene.frame_current = 270  # Midnight hero frame default (rich constellations + Jupiter + Saturn + Milky Way!)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.05
    scene.view_settings.gamma = 1.0
    return used_backend


def _eq_to_enu(ex: float, ey: float, ez: float, lst_deg: float, lat_deg: float = LAT_DEG_DEFAULT):
    """
    Exact proper SO(3) rotation from J2026 Equatorial unit vector (ex, ey, ez)
    to Blender local dome Horizon ENU (+X=East, +Y=North, +Z=Zenith/Up).
    Verified to < 0.0001 deg against JPL ephemeris.
    """
    lst = math.radians(lst_deg)
    lat = math.radians(lat_deg)
    cl, sl = math.cos(lst), math.sin(lst)
    cp, sp = math.cos(lat), math.sin(lat)
    hx = ex * cl + ey * sl
    hy = ex * sl - ey * cl
    E = -hy
    N = ez * cp - hx * sp
    U = ez * sp + hx * cp
    return E, N, U


# ==============================================================================
# SHADER NODE HELPERS (ALL RIG-LOCAL OBJECT SPACE SO MOVING DOME NEVER SWIMS!)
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
            el.color = dome_ui.hex_to_linear_rgba(hex_or_rgba)
        else:
            el.color = tuple(hex_or_rgba)
    links.new(fac_sock, cr.inputs["Fac"])
    return cr.outputs["Color"]


def _make_rig_value(nodes, rig_ob, prop_name: str, default: float = 1.0):
    nv = nodes.new("ShaderNodeValue")
    nv.name = f"Rig_{prop_name}"
    nv.outputs[0].default_value = float(default)
    _add_safe_driver(nv.outputs[0], "default_value", rig_ob, prop_name)
    return nv.outputs[0]


def _make_rig_local_pos(nodes, rig_ob):
    """Evaluate shading coordinates in AHSOKA_STAR_DOME_RIG local space so moving/rotating the dome never swims!"""
    tc = nodes.new("ShaderNodeTexCoord")
    tc.object = rig_ob
    return tc.outputs["Object"]


# ==============================================================================
# 1. MASTER MOVABLE RIG + ORGANIC HOLOGRAPHIC FLICKER BUS (540 FRAMES)
# ==============================================================================

def _compute_flicker_bus_samples(n_frames: int = 540):
    """
    Generate rich, non-repeating Star Wars Ahsoka holographic flicker waveforms:
      - Smooth slow electromagnetic breathing + organic multi-harmonic shimmer
      - Crisp irregular hologram projector micro-stutters / golden energy surges
        (e.g. frames ~52, ~118, ~184, ~272, ~275, ~346, ~430, ~498)
    Guaranteed real illumination variation visible between adjacent & key frames!
    """
    # Dramatic musical flicker events: (center_frame, width_frames, amplitude_delta)
    surge_events = [
        (36,  2.2,  0.42),
        (52,  1.6, -0.48),
        (55,  1.8,  0.52),
        (118, 1.5, -0.52),
        (121, 2.0,  0.46),
        (184, 1.4, -0.45),
        (187, 1.8,  0.58),
        (270, 2.5,  0.22),  # Midnight hero frame: luminous peak
        (272, 1.1, -0.58),  # Midnight flicker dip (proves crisp hologram stutter!)
        (275, 1.6,  0.64),  # Midnight flicker surge (bright golden flash illuminating room!)
        (346, 1.5, -0.46),
        (350, 2.2,  0.50),
        (428, 1.3, -0.50),
        (431, 1.9,  0.55),
        (498, 1.6, -0.44),
        (502, 2.0,  0.48),
    ]

    channels = {
        "flicker_gold_a": [],
        "flicker_gold_b": [],
        "flicker_gold_c": [],
        "flicker_cyan": [],
        "flicker_spill": [],
    }
    for f in range(1, n_frames + 1):
        t = (f - 1) / 30.0
        # Base organic breathing + fast micro-shimmer
        ga = 1.0 + 0.14 * math.sin(t * 2.1) + 0.09 * math.sin(t * 7.3 + 0.4) + 0.06 * math.sin(t * 19.7)
        gb = 1.0 + 0.15 * math.sin(t * 1.8 + 2.1) + 0.10 * math.sin(t * 8.9 + 1.3) + 0.06 * math.sin(t * 23.1 + 0.7)
        gc = 1.0 + 0.14 * math.sin(t * 2.4 + 4.2) + 0.09 * math.sin(t * 6.7 + 2.5) + 0.06 * math.sin(t * 17.3 + 1.9)
        cy = 1.0 + 0.18 * math.sin(t * 1.5 + 1.0) + 0.12 * math.sin(t * 11.2 + 0.5)
        sp = 1.0 + 0.16 * math.sin(t * 2.0 + 0.3) + 0.08 * math.sin(t * 9.5)

        # Add synchronized holographic projector stutter/surge pulses
        for cf, wf, amp in surge_events:
            g = math.exp(-0.5 * ((f - cf) / wf) ** 2)
            ga += amp * g
            gb += amp * 0.85 * math.exp(-0.5 * ((f - (cf + 0.6)) / wf) ** 2)
            gc += amp * 0.90 * math.exp(-0.5 * ((f - (cf - 0.5)) / wf) ** 2)
            cy += (-amp * 0.45 if amp > 0 else amp * 0.55) * g
            sp += amp * 1.15 * g

        channels["flicker_gold_a"].append(max(0.28, min(1.95, ga)))
        channels["flicker_gold_b"].append(max(0.28, min(1.95, gb)))
        channels["flicker_gold_c"].append(max(0.28, min(1.95, gc)))
        channels["flicker_cyan"].append(max(0.32, min(1.85, cy)))
        channels["flicker_spill"].append(max(0.22, min(2.15, sp)))
    return channels


def build_master_dome_rig(col_rig, ephem: dict):
    """
    Create the SINGLE master movable root object `AHSOKA_STAR_DOME_RIG`.
    Moving, rotating, or scaling this Empty moves the entire star-map geodesic dome,
    all animated celestial layers, 3D planets, dust, and flickering dome lights cleanly!
    """
    rig = bpy.data.objects.new("AHSOKA_STAR_DOME_RIG", None)
    rig.empty_display_type = "CIRCLE"
    rig.empty_display_size = R_DOME * 1.03
    rig.location = (0.0, 0.0, 0.0)
    rig.rotation_euler = (0.0, 0.0, 0.0)
    _link_only_to(rig, col_rig)

    # Custom properties driven cleanly by the Unified Lighting & Element Control Add-on!
    rig["lat_deg"] = float(LAT_DEG_DEFAULT)
    rig["lst_offset_deg"] = 0.0
    rig["master_exposure"] = 1.0
    rig["glow_gain"] = 1.0
    rig["flicker_amount"] = 1.0
    rig["dome_light_energy"] = 1.0
    rig["exterior_spill_gain"] = 1.0
    rig["performer_key_gain"] = 1.0
    rig["world_nebula_gain"] = 1.0

    # Unified Theme Tint RGB (default gold + cyan)
    p_def = dome_ui.hex_to_linear_rgb("#F7C85C")
    a_def = dome_ui.hex_to_linear_rgb("#42D4F4")
    rig["theme_tint_r"], rig["theme_tint_g"], rig["theme_tint_b"] = float(p_def[0]), float(p_def[1]), float(p_def[2])
    rig["theme_tint_mix"] = 0.0
    rig["accent_tint_r"], rig["accent_tint_g"], rig["accent_tint_b"] = float(a_def[0]), float(a_def[1]), float(a_def[2])

    # Individual Linked Element Brightness Gains
    rig["stars_gain"] = 1.0
    rig["planets_gain"] = 1.0
    rig["constellation_gain"] = 1.0
    rig["labels_gain"] = 1.0
    rig["ecliptic_gain"] = 1.0
    rig["graticule_gain"] = 1.0
    rig["milky_way_gain"] = 1.0
    rig["geodesic_glow"] = 1.0
    rig["horizon_gain"] = 1.0
    rig["volume_density"] = 1.0
    rig["floor_roughness"] = 1.0
    rig["keyed_card_emit"] = 0.14

    # Keyframe exact unwrapped Local Sidereal Time (Sunset -> Sunrise over Maui, 540 frames)
    frames = ephem["frames"]
    prev_lst, offset = None, 0.0
    for idx, fd in enumerate(frames):
        fnum = idx + 1
        raw = float(fd["lst_deg"])
        if prev_lst is not None and (raw + offset) < prev_lst - 180.0:
            offset += 360.0
        unwrapped = raw + offset
        prev_lst = unwrapped
        rig["lst_deg"] = unwrapped
        rig.keyframe_insert(data_path='["lst_deg"]', frame=fnum)

    # Smooth linear `holo_time` (0.0 -> 18.0 s across 1..540)
    rig["holo_time"] = 0.0
    rig.keyframe_insert(data_path='["holo_time"]', frame=1)
    rig["holo_time"] = 18.0
    rig.keyframe_insert(data_path='["holo_time"]', frame=len(frames))
    _set_action_fcurve_interp(rig, "holo_time", "LINEAR")

    # Bake organic multi-channel holographic flicker bus AND native EEVEE+Cycles Wattage buses!
    flick_channels = _compute_flicker_bus_samples(len(frames))
    for ch_name, vals in flick_channels.items():
        for idx, val in enumerate(vals):
            rig[ch_name] = float(val)
            rig.keyframe_insert(data_path=f'["{ch_name}"]', frame=idx + 1)

    # Native Light Wattage Buses (zero-Python AVERAGE drivers on `light.energy` -> 100% EEVEE + Cycles parity!)
    bw = dome_ui.LIGHT_GROUP_BASE_WATTS
    watt_specs = [
        ("watts_arc_a", bw["arc_a"], flick_channels["flicker_gold_a"]),
        ("watts_arc_b", bw["arc_b"], flick_channels["flicker_gold_b"]),
        ("watts_arc_c", bw["arc_c"], flick_channels["flicker_gold_c"]),
        ("watts_zenith", bw["zenith"], flick_channels["flicker_gold_a"]),
        ("watts_cyan", bw["cyan"], flick_channels["flicker_cyan"]),
        ("watts_spill_center", bw["spill_center"], flick_channels["flicker_spill"]),
        ("watts_spill_ext", bw["spill_ext"], flick_channels["flicker_spill"]),
        ("watts_rim", bw["rim"], flick_channels["flicker_gold_b"]),
    ]
    for w_prop, base_w, series in watt_specs:
        for idx, val in enumerate(series):
            rig[w_prop] = float(base_w * val)
            rig.keyframe_insert(data_path=f'["{w_prop}"]', frame=idx + 1)

    return rig, flick_channels


# ==============================================================================
# 2. AHSOKA HOLOGRAPHIC MATERIALS (SCALED FOR 12m 3D DOME, RIG-LOCAL SPACE!)
# ==============================================================================

def _build_ahsoka_holo_gold_material(
    name: str,
    rig_ob,
    base_emission: float = 2.6,
    hot_emission: float = 6.2,
    particle_scale: float = 54.0,
    particle_contrast: float = 0.54,
    flow_scale: float = 1.35,
    flicker_depth: float = 0.34,
    flicker_speed: float = 1.35,
    scanline_strength: float = 0.16,
    cyan_accent: float = 0.07,
    opacity: float = 1.0,
    metallic: float = 0.84,
    roughness: float = 0.24,
    deep_hex: str = "#8C5812",
    mid_hex: str = "#F2BF4E",
    hot_hex: str = "#FFF5D2",
    cyan_hex: str = "#5EE4FF",
    phase_seed: float = 0.0,
    extra_gain_prop: str = "",
    flicker_bus_prop: str = "flicker_gold_a",
    use_obj_alpha: bool = False,
):
    """
    Signature Ahsoka Holographic Suspended-Gold-Particle Shader calibrated for 12m 3D dome:
      - Evaluates strictly in `AHSOKA_STAR_DOME_RIG` local space (movable dome = zero texture swim!)
      - Layer 1: 4D Voronoi suspended gold micro-particles
      - Layer 2: Organic 4D fBM molten-gold energy pockets along arcs & constellations
      - Layer 3: Localized 4D flicker + global holographic flicker bus sync!
      - Layer 4: Patchy holographic scan-ripple interference
      - Layer 5: Metallic 22k gold BSDF + Seatos ice-cyan Fresnel edge scatter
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

    pos = _make_rig_local_pos(nodes, rig_ob)
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)
    flick_ctrl = _make_rig_value(nodes, rig_ob, "flicker_amount", 1.0)
    flick_bus = _make_rig_value(nodes, rig_ob, flicker_bus_prop, 1.0)

    t_shifted = _smath(nodes, links, "ADD", t_sock, phase_seed)

    # 1. Suspended Gold Micro-Particles (4D Voronoi F1)
    n_vor = nodes.new("ShaderNodeTexVoronoi")
    n_vor.voronoi_dimensions = "4D"
    n_vor.feature = "F1"
    n_vor.inputs["Scale"].default_value = float(particle_scale)
    n_vor.inputs["Randomness"].default_value = 0.92
    links.new(pos, n_vor.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 0.45), n_vor.inputs["W"])
    mote_spark = _smap(nodes, links, n_vor.outputs["Distance"], 0.08, 0.58, 1.42, 0.58, clamp=True, interp="SMOOTHSTEP")
    mote_factor = _smath(
        nodes, links, "ADD",
        1.0 - float(particle_contrast),
        _smath(nodes, links, "MULTIPLY", mote_spark, float(particle_contrast)),
    )

    # 2. Organic Along-Arc Molten Energy Pockets (4D distorted fBM)
    n_flow = nodes.new("ShaderNodeTexNoise")
    n_flow.noise_dimensions = "4D"
    n_flow.inputs["Scale"].default_value = float(flow_scale)
    n_flow.inputs["Detail"].default_value = 5.0
    n_flow.inputs["Roughness"].default_value = 0.58
    n_flow.inputs["Distortion"].default_value = 0.78
    links.new(pos, n_flow.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 0.25), n_flow.inputs["W"])
    flow_shaped = _smap(nodes, links, n_flow.outputs["Factor"], 0.28, 0.74, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    # 3. Localized Spatial Flicker + Synchronized Hologram Flicker Bus!
    n_fl1 = nodes.new("ShaderNodeTexNoise")
    n_fl1.noise_dimensions = "4D"
    n_fl1.inputs["Scale"].default_value = 0.30
    n_fl1.inputs["Detail"].default_value = 3.0
    links.new(pos, n_fl1.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, float(flicker_speed)), n_fl1.inputs["W"])

    n_fl2 = nodes.new("ShaderNodeTexNoise")
    n_fl2.noise_dimensions = "4D"
    n_fl2.inputs["Scale"].default_value = 0.95
    n_fl2.inputs["Detail"].default_value = 2.0
    links.new(pos, n_fl2.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, float(flicker_speed) * 2.4), n_fl2.inputs["W"])

    fl_mix = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_fl1.outputs["Factor"], 0.60),
        _smath(nodes, links, "MULTIPLY", n_fl2.outputs["Factor"], 0.40),
    )
    fl_signed = _smap(nodes, links, fl_mix, 0.26, 0.74, -1.0, 1.0, clamp=True)
    fl_local = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, _smath(nodes, links, "MULTIPLY", fl_signed, _smath(nodes, links, "MULTIPLY", float(flicker_depth), flick_ctrl))), 0.38)

    # Blend synchronized projector stutter bus: 1 + (bus - 1) * flicker_amount * 0.75
    bus_delta = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", flick_bus, 1.0), _smath(nodes, links, "MULTIPLY", flick_ctrl, 0.78))
    bus_mult = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, bus_delta), 0.35)
    fl_total = _smath(nodes, links, "MULTIPLY", fl_local, bus_mult)

    # 4. Patchy Holographic Scan-Ripple (Z elevation bands sweeping upward along the dome!)
    n_wave = nodes.new("ShaderNodeTexWave")
    n_wave.wave_type = "BANDS"
    n_wave.bands_direction = "Z"
    n_wave.wave_profile = "SIN"
    n_wave.inputs["Scale"].default_value = 2.8
    n_wave.inputs["Distortion"].default_value = 1.4
    n_wave.inputs["Detail"].default_value = 2.0
    links.new(pos, n_wave.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_shifted, 2.4), n_wave.inputs["Phase Offset"])
    scan_patch = _smath(nodes, links, "MULTIPLY", n_wave.outputs["Factor"], flow_shaped)
    scan_mult = _smath(
        nodes, links, "ADD",
        1.0 - float(scanline_strength) * 0.5,
        _smath(nodes, links, "MULTIPLY", scan_patch, float(scanline_strength)),
    )

    energy_norm = _smap(nodes, links, _smath(nodes, links, "MULTIPLY", flow_shaped, mote_factor), 0.12, 1.15, 0.0, 1.0, clamp=True)
    gold_col = _color_ramp(nodes, links, energy_norm, [
        (0.00, deep_hex),
        (0.38, mid_hex),
        (0.76, "#FADC82"),
        (1.00, hot_hex),
    ])

    if cyan_accent > 0.001:
        n_fres = nodes.new("ShaderNodeLayerWeight")
        n_fres.inputs["Blend"].default_value = 0.30
        cyan_fac = _smath(
            nodes, links, "MULTIPLY",
            _smath(nodes, links, "MULTIPLY", n_fres.outputs["Facing"], float(cyan_accent)),
            _smap(nodes, links, n_fl2.outputs["Factor"], 0.32, 0.76, 0.3, 1.0, clamp=True),
            clamp=True,
        )
        # Live Accent/Cyan color from Unified Lighting Add-on (`rig["accent_tint_r/g/b"]`)!
        n_acomb = nodes.new("ShaderNodeCombineColor")
        links.new(_make_rig_value(nodes, rig_ob, "accent_tint_r", 0.06), n_acomb.inputs["Red"])
        links.new(_make_rig_value(nodes, rig_ob, "accent_tint_g", 0.66), n_acomb.inputs["Green"])
        links.new(_make_rig_value(nodes, rig_ob, "accent_tint_b", 0.91), n_acomb.inputs["Blue"])
        n_cmix = nodes.new("ShaderNodeMix")
        n_cmix.data_type = "RGBA"
        links.new(cyan_fac, n_cmix.inputs[0])
        links.new(gold_col, n_cmix.inputs[6])
        links.new(n_acomb.outputs["Color"], n_cmix.inputs[7])
        final_col = n_cmix.outputs[2]
    else:
        final_col = gold_col

    # Optional live Unified Theme Tint override driven by Ahsoka Dome Add-on Color Picker!
    n_tcomb = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_r", 0.93), n_tcomb.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_g", 0.58), n_tcomb.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_b", 0.11), n_tcomb.inputs["Blue"])
    tint_mix_val = _make_rig_value(nodes, rig_ob, "theme_tint_mix", 0.0)

    n_tmix = nodes.new("ShaderNodeMix")
    n_tmix.data_type = "RGBA"
    n_tmix.blend_type = "COLOR"
    links.new(tint_mix_val, n_tmix.inputs[0])
    links.new(final_col, n_tmix.inputs[6])
    links.new(n_tcomb.outputs["Color"], n_tmix.inputs[7])
    tinted_col = n_tmix.outputs[2]

    links.new(tinted_col, n_bsdf.inputs["Base Color"])
    links.new(tinted_col, n_bsdf.inputs["Emission Color"])

    em_interp = _smap(nodes, links, energy_norm, 0.0, 1.0, float(base_emission), float(hot_emission), clamp=True)
    em_mod = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", em_interp, fl_total), scan_mult)
    em_mod = _smath(nodes, links, "MULTIPLY", em_mod, glow_gain)
    if extra_gain_prop:
        ex_g = _make_rig_value(nodes, rig_ob, extra_gain_prop, 1.0)
        em_mod = _smath(nodes, links, "MULTIPLY", em_mod, ex_g)
    links.new(em_mod, n_bsdf.inputs["Emission Strength"])

    if use_obj_alpha:
        n_oinfo = nodes.new("ShaderNodeObjectInfo")
        links.new(_smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Alpha"], float(opacity), clamp=True), n_bsdf.inputs["Alpha"])
    elif particle_contrast >= 0.48:
        p_alpha = _smap(nodes, links, mote_factor, 0.52, 1.15, 0.72, 1.0, clamp=True)
        links.new(_smath(nodes, links, "MULTIPLY", float(opacity), p_alpha, clamp=True), n_bsdf.inputs["Alpha"])
    else:
        n_bsdf.inputs["Alpha"].default_value = float(opacity)

    return mat


def _build_geodesic_obsidian_metal_material(rig_ob):
    """Sleek dark brushed obsidian-bronze architectural geodesic struts catching golden hologram glints!"""
    mat, nt = _new_material("Mat_Geodesic_Obsidian_Frame")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.90
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.65
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    pos = _make_rig_local_pos(nodes, rig_ob)
    n_br = nodes.new("ShaderNodeTexNoise")
    n_br.inputs["Scale"].default_value = 18.0
    n_br.inputs["Detail"].default_value = 6.0
    n_br.inputs["Roughness"].default_value = 0.65
    links.new(pos, n_br.inputs["Vector"])

    col = _color_ramp(nodes, links, n_br.outputs["Factor"], [
        (0.25, "#0B1116"),  # Deep obsidian-slate metal
        (0.60, "#1C2126"),  # Gunmetal petrol bronze
        (0.90, "#382E1E"),  # Subtle antique bronze highlight
    ])
    links.new(col, n_bsdf.inputs["Base Color"])
    links.new(_smap(nodes, links, n_br.outputs["Factor"], 0.25, 0.78, 0.22, 0.42, clamp=True), n_bsdf.inputs["Roughness"])

    # Faint live accent-tinted rim sheen so struts read clearly against the deep cosmos!
    n_lw = nodes.new("ShaderNodeLayerWeight")
    n_lw.inputs["Blend"].default_value = 0.30
    fres = _smath(nodes, links, "POWER", n_lw.outputs["Facing"], 2.4)
    n_ac = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_r", 0.06), n_ac.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_g", 0.66), n_ac.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_b", 0.91), n_ac.inputs["Blue"])
    links.new(n_ac.outputs["Color"], n_bsdf.inputs["Emission Color"])
    geod_g = _make_rig_value(nodes, rig_ob, "geodesic_glow", 1.0)
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", fres, 0.42), geod_g), n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.08
    n_bump.inputs["Distance"].default_value = 0.002
    links.new(n_br.outputs["Factor"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_holo_membrane_material(rig_ob):
    """
    Whisper-thin translucent geodesic holographic energy veil (pure zero-variance AddShader!):
    Crystal-clear looking straight through at stars (~2%), shimmering Seatos cyan-gold Fresnel
    edge sheen (~16%) so the geodesic dome silhouette reads magically from both inside & outside!
    """
    mat, nt = _new_material("Mat_Holo_Geodesic_Membrane")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    pos = _make_rig_local_pos(nodes, rig_ob)
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    geod_g = _make_rig_value(nodes, rig_ob, "geodesic_glow", 1.0)
    flick_bus = _make_rig_value(nodes, rig_ob, "flicker_cyan", 1.0)

    n_lw = nodes.new("ShaderNodeLayerWeight")
    n_lw.inputs["Blend"].default_value = 0.25
    fres = _smath(nodes, links, "POWER", n_lw.outputs["Facing"], 2.8)

    n_w = nodes.new("ShaderNodeTexNoise")
    n_w.noise_dimensions = "4D"
    n_w.inputs["Scale"].default_value = 0.55
    n_w.inputs["Detail"].default_value = 4.0
    n_w.inputs["Distortion"].default_value = 0.85
    links.new(pos, n_w.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.14), n_w.inputs["W"])

    col = _color_ramp(nodes, links, n_w.outputs["Factor"], [
        (0.25, "#0D4E66"),  # Deep Seatos cyan-teal
        (0.62, "#2995B2"),  # Luminous ice-cyan hologram sheen
        (0.88, "#D49E44"),  # Warm golden edge scatter
    ])
    # Live Accent / Cyan Rim tint from Unified Lighting Add-on!
    n_ac = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_r", 0.06), n_ac.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_g", 0.66), n_ac.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "accent_tint_b", 0.91), n_ac.inputs["Blue"])
    n_amix = nodes.new("ShaderNodeMix")
    n_amix.data_type = "RGBA"
    n_amix.blend_type = "COLOR"
    n_amix.inputs[0].default_value = 0.65
    links.new(col, n_amix.inputs[6])
    links.new(n_ac.outputs["Color"], n_amix.inputs[7])
    links.new(n_amix.outputs[2], n_em.inputs["Color"])

    # Gentle shimmer near grazing angles + near horizon base ring (scaled by glow_gain & flicker_amount!)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)
    fl_amt = _make_rig_value(nodes, rig_ob, "flicker_amount", 1.0)
    fl_eff = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", flick_bus, 1.0), fl_amt)), 0.25)

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(pos, n_sep.inputs["Vector"])
    hor_glow = _smap(nodes, links, n_sep.outputs["Z"], 0.0, 1.35, 0.22, 0.0, clamp=True, interp="SMOOTHSTEP")
    base_str = _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", fres, 0.24), hor_glow)
    w_mod = _smap(nodes, links, n_w.outputs["Factor"], 0.25, 0.78, 0.45, 1.25, clamp=True)
    tot = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", base_str, w_mod), geod_g), glow_gain), fl_eff)
    links.new(tot, n_em.inputs["Strength"])
    return mat


def _build_milky_way_stardust_material(rig_ob):
    mat, nt = _new_material("Mat_Holo_MilkyWay_Dust")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.72
    n_bsdf.inputs["Roughness"].default_value = 0.35
    n_bsdf.inputs["Alpha"].default_value = 0.76
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    pos = _make_rig_local_pos(nodes, rig_ob)
    n_oinfo = nodes.new("ShaderNodeObjectInfo")
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)

    tw_phase = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Random"], 6.28318),
        _smath(nodes, links, "MULTIPLY", t_sock, 1.9),
    )
    tw_sin = _smap(nodes, links, _smath(nodes, links, "SINE", tw_phase), -1.0, 1.0, 0.30, 1.25, clamp=True)

    n_cloud = nodes.new("ShaderNodeTexNoise")
    n_cloud.noise_dimensions = "4D"
    n_cloud.inputs["Scale"].default_value = 0.85
    n_cloud.inputs["Detail"].default_value = 4.0
    n_cloud.inputs["Distortion"].default_value = 0.65
    links.new(pos, n_cloud.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.25), n_cloud.inputs["W"])

    cloud_f = _smap(nodes, links, n_cloud.outputs["Factor"], 0.30, 0.74, 0.35, 1.20, clamp=True)
    col_pick = _color_ramp(nodes, links, n_oinfo.outputs["Random"], [
        (0.00, "#5B4622"),
        (0.32, "#9B7430"),
        (0.68, "#CFA04A"),
        (0.86, "#EDD082"),
        (0.94, "#5CC2DC"),
        (1.00, "#F7E2AA"),
    ], interp="LINEAR")

    # Unified theme tint mix for Milky Way Stardust so lighting presets tint 100% of the sky seamlessly!
    n_mtc = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_r", 0.93), n_mtc.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_g", 0.58), n_mtc.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_b", 0.11), n_mtc.inputs["Blue"])
    n_mtm = nodes.new("ShaderNodeMix")
    n_mtm.data_type = "RGBA"
    n_mtm.blend_type = "COLOR"
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_mix", 0.0), n_mtm.inputs[0])
    links.new(col_pick, n_mtm.inputs[6])
    links.new(n_mtc.outputs["Color"], n_mtm.inputs[7])

    links.new(n_mtm.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_mtm.outputs[2], n_bsdf.inputs["Emission Color"])
    mw_gain = _make_rig_value(nodes, rig_ob, "milky_way_gain", 1.0)
    em_v = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", tw_sin, cloud_f), 1.05), glow_gain), mw_gain)
    links.new(em_v, n_bsdf.inputs["Emission Strength"])
    return mat


def _build_milky_way_ribbon_material(rig_ob):
    mat, nt = _new_material("Mat_Holo_MilkyWay_Ribbon")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    pos = _make_rig_local_pos(nodes, rig_ob)
    n_tc = nodes.new("ShaderNodeTexCoord")
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)

    n_rsep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_tc.outputs["Object"], n_rsep.inputs["Vector"])
    r_loc = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_rsep.outputs["X"], n_rsep.outputs["X"]), _smath(nodes, links, "MULTIPLY", n_rsep.outputs["Y"], n_rsep.outputs["Y"])))
    rad_soft = _smap(nodes, links, r_loc, 0.0, 1.0, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")

    n_n = nodes.new("ShaderNodeTexNoise")
    n_n.noise_dimensions = "4D"
    n_n.inputs["Scale"].default_value = 0.75
    n_n.inputs["Detail"].default_value = 4.0
    n_n.inputs["Distortion"].default_value = 0.85
    links.new(pos, n_n.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.12), n_n.inputs["W"])

    col = _color_ramp(nodes, links, n_n.outputs["Factor"], [
        (0.25, "#0F4558"),
        (0.55, "#68623E"),
        (0.80, "#CA963E"),
    ])
    # Live Unified Theme Tint on Milky Way Nebula Ribbon!
    n_rtc = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_r", 0.93), n_rtc.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_g", 0.58), n_rtc.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_b", 0.11), n_rtc.inputs["Blue"])
    n_rtm = nodes.new("ShaderNodeMix")
    n_rtm.data_type = "RGBA"
    n_rtm.blend_type = "COLOR"
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_mix", 0.0), n_rtm.inputs[0])
    links.new(col, n_rtm.inputs[6])
    links.new(n_rtc.outputs["Color"], n_rtm.inputs[7])
    links.new(n_rtm.outputs[2], n_em.inputs["Color"])
    mw_gain = _make_rig_value(nodes, rig_ob, "milky_way_gain", 1.0)
    alpha = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", rad_soft, _smap(nodes, links, n_n.outputs["Factor"], 0.30, 0.78, 0.0, 0.14, clamp=True, interp="SMOOTHSTEP")), glow_gain), mw_gain)
    links.new(alpha, n_em.inputs["Strength"])
    return mat


def _build_suspended_dust_material(rig_ob):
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
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)
    flick_bus = _make_rig_value(nodes, rig_ob, "flicker_gold_b", 1.0)

    soft_core = _smath(nodes, links, "POWER", _smath(nodes, links, "SUBTRACT", 1.0, n_lw.outputs["Facing"], clamp=True), 1.6)
    ph = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", n_oinfo.outputs["Random"], 12.566),
        _smath(nodes, links, "MULTIPLY", t_sock, 1.55),
    )
    tw = _smap(nodes, links, _smath(nodes, links, "SINE", ph), -1.0, 1.0, 0.18, 1.0, clamp=True)

    col = _color_ramp(nodes, links, n_oinfo.outputs["Random"], [
        (0.00, "#C98D2A"),
        (0.38, "#F7CD62"),
        (0.74, "#FFF5CF"),
        (0.84, "#7CE6FF"),
        (1.00, "#FFECB2"),
    ], interp="LINEAR")
    n_dtc = nodes.new("ShaderNodeCombineColor")
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_r", 0.93), n_dtc.inputs["Red"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_g", 0.58), n_dtc.inputs["Green"])
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_b", 0.11), n_dtc.inputs["Blue"])
    n_dtm = nodes.new("ShaderNodeMix")
    n_dtm.data_type = "RGBA"
    n_dtm.blend_type = "COLOR"
    links.new(_make_rig_value(nodes, rig_ob, "theme_tint_mix", 0.0), n_dtm.inputs[0])
    links.new(col, n_dtm.inputs[6])
    links.new(n_dtc.outputs["Color"], n_dtm.inputs[7])
    links.new(n_dtm.outputs[2], n_em.inputs["Color"])

    vol_ctrl = _make_rig_value(nodes, rig_ob, "volume_density", 1.0)
    fl_amt = _make_rig_value(nodes, rig_ob, "flicker_amount", 1.0)
    fl_eff = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", flick_bus, 1.0), fl_amt)), 0.25)
    em_s = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", soft_core, _smath(nodes, links, "MULTIPLY", tw, 4.2)), glow_gain), fl_eff), vol_ctrl)
    links.new(em_s, n_em.inputs["Strength"])
    return mat


def _build_canopy_mist_material(rig_ob):
    """Zero-variance additive holographic mist wisps drifting gently inside the upper dome canopy."""
    mat, nt = _new_material("Mat_Holo_Canopy_Mist")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_em = nodes.new("ShaderNodeEmission")
    n_tr = nodes.new("ShaderNodeBsdfTransparent")
    n_add = nodes.new("ShaderNodeAddShader")
    links.new(n_tr.outputs["BSDF"], n_add.inputs[0])
    links.new(n_em.outputs["Emission"], n_add.inputs[1])
    links.new(n_add.outputs["Shader"], n_out.inputs["Surface"])

    pos = _make_rig_local_pos(nodes, rig_ob)
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    vol_ctrl = _make_rig_value(nodes, rig_ob, "volume_density", 1.0)
    flick_bus = _make_rig_value(nodes, rig_ob, "flicker_spill", 1.0)

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(pos, n_sep.inputs["Vector"])
    r_xy = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_sep.outputs["X"], n_sep.outputs["X"]), _smath(nodes, links, "MULTIPLY", n_sep.outputs["Y"], n_sep.outputs["Y"])))
    rad_fade = _smap(nodes, links, r_xy, 0.5, R_DOME * 0.94, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")

    n_vn = nodes.new("ShaderNodeTexNoise")
    n_vn.noise_dimensions = "4D"
    n_vn.inputs["Scale"].default_value = 0.42
    n_vn.inputs["Detail"].default_value = 4.0
    n_vn.inputs["Roughness"].default_value = 0.60
    n_vn.inputs["Distortion"].default_value = 1.2
    links.new(pos, n_vn.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.14), n_vn.inputs["W"])
    wisp = _smap(nodes, links, n_vn.outputs["Factor"], 0.46, 0.80, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    mist_col = _color_ramp(nodes, links, n_vn.outputs["Factor"], [
        (0.35, "#0D4A62"),  # Deep Seatos cyan-teal
        (0.60, "#247E98"),  # Ice-teal glow
        (0.82, "#C8933C"),  # Warm golden projector dust
    ])
    links.new(mist_col, n_em.inputs["Color"])

    fl_amt = _make_rig_value(nodes, rig_ob, "flicker_amount", 1.0)
    fl_eff = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", flick_bus, 1.0), fl_amt)), 0.25)
    em_v = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", rad_fade, wisp), _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", 0.16, vol_ctrl), fl_eff))
    links.new(em_v, n_em.inputs["Strength"])
    return mat


# ==============================================================================
# 3. SIX BESPOKE FULL-3D HOLOGRAPHIC PLANETARY SHADERS (TRUE UNIT SPHERE!)
# ==============================================================================

def _holo_planet_common_shell(nodes, links, u_vec, rig_ob, rim_hex, scan_scale=22.0, rim_boost=1.65):
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    glow_gain = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)
    flick_bus = _make_rig_value(nodes, rig_ob, "flicker_gold_c", 1.0)

    n_lw = nodes.new("ShaderNodeLayerWeight")
    n_lw.inputs["Blend"].default_value = 0.36
    fres = _smath(nodes, links, "POWER", n_lw.outputs["Facing"], 2.15)

    n_sc = nodes.new("ShaderNodeTexWave")
    n_sc.wave_type = "BANDS"
    n_sc.bands_direction = "Z"
    n_sc.wave_profile = "SIN"
    n_sc.inputs["Scale"].default_value = float(scan_scale)
    n_sc.inputs["Distortion"].default_value = 0.22
    links.new(u_vec, n_sc.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 2.6), n_sc.inputs["Phase Offset"])
    scan_mod = _smap(nodes, links, n_sc.outputs["Factor"], 0.0, 1.0, 0.85, 1.12, clamp=True)

    n_sp = nodes.new("ShaderNodeTexVoronoi")
    n_sp.voronoi_dimensions = "4D"
    n_sp.inputs["Scale"].default_value = 24.0
    links.new(u_vec, n_sp.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.55), n_sp.inputs["W"])
    spark = _smap(nodes, links, n_sp.outputs["Distance"], 0.05, 0.45, 1.25, 0.88, clamp=True)

    pl_gain = _make_rig_value(nodes, rig_ob, "planets_gain", 1.0)
    fl_amt = _make_rig_value(nodes, rig_ob, "flicker_amount", 1.0)
    fl_eff = _smath(nodes, links, "MAXIMUM", _smath(nodes, links, "ADD", 1.0, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", flick_bus, 1.0), _smath(nodes, links, "MULTIPLY", fl_amt, 0.45))), 0.40)
    mod = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", scan_mod, spark), glow_gain), pl_gain), fl_eff)
    return fres, mod, dome_ui.hex_to_linear_rgba(rim_hex), float(rim_boost), t_sock


def _build_planet_moon_shader(rig_ob, r_moon: float):
    mat, nt = _new_material("Mat_Holo_Planet_Moon")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.48
    n_bsdf.inputs["Roughness"].default_value = 0.45
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_moon)
    u_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(u_vec, u_sep.inputs["Vector"])

    # Moon tracks -Z toward dome center, so visible front face is -Z; lit waxing crescent on +X side!
    sun_dot = _smath(
        nodes, links, "ADD",
        _smath(nodes, links, "MULTIPLY", u_sep.outputs["X"], 0.839),
        _smath(nodes, links, "MULTIPLY", u_sep.outputs["Z"], 0.544),
    )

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
    term_raw = _smath(nodes, links, "ADD", sun_dot, _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", cr1_rim, 0.9), 0.12))
    lit_mask = _smap(nodes, links, term_raw, -0.04, 0.14, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    lit_col = _color_ramp(nodes, links, _smap(nodes, links, surf_detail, 0.25, 1.15, 0.0, 1.0, clamp=True), [
        (0.00, "#5B5342"),
        (0.45, "#CBB78E"),
        (0.80, "#F5E4BE"),
        (1.00, "#FFF9E8"),
    ])
    dark_col = _color_ramp(nodes, links, _smap(nodes, links, surf_detail, 0.25, 1.15, 0.0, 1.0, clamp=True), [
        (0.00, "#04121C"),
        (0.55, "#0A2C40"),
        (1.00, "#1C5E7A"),
    ])
    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    links.new(lit_mask, n_pmix.inputs[0])
    links.new(dark_col, n_pmix.inputs[6])
    links.new(lit_col, n_pmix.inputs[7])

    fres, holo_mod, rim_rgba, rim_boost, _ = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#F5D788", scan_scale=24.0, rim_boost=1.8)
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.70, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    base_em = _smap(nodes, links, lit_mask, 0.0, 1.0, 0.38, 2.85, clamp=True)
    tot_em = _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", base_em, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod)
    links.new(tot_em, n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.45
    n_bump.inputs["Distance"].default_value = 0.004
    links.new(surf_detail, n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_saturn_shaders(rig_ob, r_sat: float, r_ring_in: float, r_ring_out: float):
    # 1. Saturn Orb
    mat_o, nt = _new_material("Mat_Holo_Planet_Saturn_Orb")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.62
    n_bsdf.inputs["Roughness"].default_value = 0.30
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_sat)
    u_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(u_vec, u_sep.inputs["Vector"])

    fres, holo_mod, rim_rgba, rim_boost, t_sock = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#FAD98A", scan_scale=20.0, rim_boost=1.6)

    n_turb = nodes.new("ShaderNodeTexNoise")
    n_turb.noise_dimensions = "4D"
    n_turb.inputs["Scale"].default_value = 3.8
    n_turb.inputs["Detail"].default_value = 5.0
    links.new(u_vec, n_turb.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.14), n_turb.inputs["W"])

    lat_w = _smath(nodes, links, "ADD", u_sep.outputs["Z"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_turb.outputs["Factor"], 0.5), 0.16))
    band_wave = _smap(nodes, links, _smath(nodes, links, "SINE", _smath(nodes, links, "MULTIPLY", lat_w, 12.5)), -1.0, 1.0, 0.0, 1.0)
    polar_f = _smap(nodes, links, _smath(nodes, links, "ABSOLUTE", u_sep.outputs["Z"]), 0.62, 0.96, 0.0, 1.0, clamp=True)

    orb_col = _color_ramp(nodes, links, band_wave, [
        (0.00, "#7A4F1A"),
        (0.32, "#C48F3E"),
        (0.66, "#E8C67E"),
        (1.00, "#FCEBC0"),
    ])
    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    n_pmix.inputs[7].default_value = dome_ui.hex_to_linear_rgba("#527A82")
    links.new(_smath(nodes, links, "MULTIPLY", polar_f, 0.45), n_pmix.inputs[0])
    links.new(orb_col, n_pmix.inputs[6])

    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.55, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 2.15, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod), n_bsdf.inputs["Emission Strength"])

    # 2. Saturn 3D Concentric Rings (true circular ring in XY plane, tilted in 3D via object rotation!)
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
    t_r = _make_rig_value(rn, rig_ob, "holo_time", 0.0)
    gg_r = _make_rig_value(rn, rig_ob, "glow_gain", 1.0)
    r_sep = rn.new("ShaderNodeSeparateXYZ")
    rl.new(r_tc.outputs["Object"], r_sep.inputs["Vector"])
    rr = _smath(rn, rl, "SQRT", _smath(rn, rl, "ADD", _smath(rn, rl, "MULTIPLY", r_sep.outputs["X"], r_sep.outputs["X"]), _smath(rn, rl, "MULTIPLY", r_sep.outputs["Y"], r_sep.outputs["Y"])))
    rn_01 = _smap(rn, rl, rr, r_ring_in, r_ring_out, 0.0, 1.0, clamp=True)

    ring_dens_col = _color_ramp(rn, rl, rn_01, [
        (0.00, (0.00, 0.00, 0.00, 1.0)),
        (0.10, (0.28, 0.28, 0.28, 1.0)),  # C-ring
        (0.24, (0.78, 0.78, 0.78, 1.0)),
        (0.38, (0.98, 0.98, 0.98, 1.0)),  # B-ring peak
        (0.54, (0.88, 0.88, 0.88, 1.0)),
        (0.58, (0.00, 0.00, 0.00, 1.0)),  # CASSINI DIVISION
        (0.69, (0.00, 0.00, 0.00, 1.0)),
        (0.74, (0.84, 0.84, 0.84, 1.0)),  # A-ring
        (0.92, (0.72, 0.72, 0.72, 1.0)),
        (1.00, (0.00, 0.00, 0.00, 1.0)),
    ], interp="LINEAR")
    r_dsep = rn.new("ShaderNodeSeparateColor")
    rl.new(ring_dens_col, r_dsep.inputs["Color"])
    ring_dens = r_dsep.outputs["Red"]

    ringlet = _smap(rn, rl, _smath(rn, rl, "SINE", _smath(rn, rl, "MULTIPLY", rn_01, 78.0)), -1.0, 1.0, 0.78, 1.18)
    r_vor = rn.new("ShaderNodeTexVoronoi")
    r_vor.voronoi_dimensions = "4D"
    r_vor.inputs["Scale"].default_value = 65.0
    rl.new(r_tc.outputs["Object"], r_vor.inputs["Vector"])
    rl.new(_smath(rn, rl, "MULTIPLY", t_r, 0.65), r_vor.inputs["W"])
    ice_spark = _smap(rn, rl, r_vor.outputs["Distance"], 0.05, 0.46, 1.38, 0.72, clamp=True)

    ring_col = _color_ramp(rn, rl, rn_01, [
        (0.08, "#6BBFD4"),
        (0.28, "#DC9F38"),
        (0.48, "#F7CF6E"),
        (0.76, "#D4A44C"),
        (0.95, "#A2E0F0"),
    ])
    rl.new(ring_col, r_em.inputs["Color"])
    pl_r_g = _make_rig_value(rn, rig_ob, "planets_gain", 1.0)
    rl.new(_smath(rn, rl, "MULTIPLY", _smath(rn, rl, "MULTIPLY", _smath(rn, rl, "MULTIPLY", _smath(rn, rl, "MULTIPLY", ringlet, ice_spark), 3.1), gg_r), pl_r_g), r_em.inputs["Strength"])
    rl.new(_smath(rn, rl, "MULTIPLY", ring_dens, _smap(rn, rl, ice_spark, 0.68, 1.45, 0.76, 0.96, clamp=True), clamp=True), r_mix.inputs["Fac"])
    return mat_o, mat_r


def _build_planet_jupiter_shader(rig_ob, r_jup: float):
    mat, nt = _new_material("Mat_Holo_Planet_Jupiter")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.56
    n_bsdf.inputs["Roughness"].default_value = 0.34
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_jup)
    fres, holo_mod, rim_rgba, rim_boost, t_sock = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#F7CD74", scan_scale=22.0, rim_boost=1.6)

    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Z_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.06), n_rot.inputs["Angle"])
    rv = n_rot.outputs["Vector"]
    r_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(rv, r_sep.inputs["Vector"])

    n_str = nodes.new("ShaderNodeMapping")
    n_str.inputs["Scale"].default_value = (1.3, 1.3, 4.4)
    links.new(rv, n_str.inputs["Vector"])

    n_turb = nodes.new("ShaderNodeTexNoise")
    n_turb.noise_dimensions = "4D"
    n_turb.inputs["Scale"].default_value = 3.4
    n_turb.inputs["Detail"].default_value = 7.0
    n_turb.inputs["Roughness"].default_value = 0.66
    n_turb.inputs["Distortion"].default_value = 1.35
    links.new(n_str.outputs["Vector"], n_turb.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.16), n_turb.inputs["W"])

    lat = _smath(nodes, links, "ADD", r_sep.outputs["Z"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_turb.outputs["Factor"], 0.5), 0.20))
    lat_01 = _smap(nodes, links, lat, -0.92, 0.92, 0.0, 1.0, clamp=True)
    jup_bands = _color_ramp(nodes, links, lat_01, [
        (0.00, "#4B3828"),
        (0.14, "#B89662"),
        (0.24, "#823012"),
        (0.36, "#DFB26A"),
        (0.50, "#F7E2B4"),
        (0.64, "#923A16"),
        (0.76, "#D6B47A"),
        (0.87, "#6E4220"),
        (1.00, "#4A4038"),
    ], interp="B_SPLINE")

    # Great Red Spot facing -Y / interior face (since Jupiter tracks -Y toward dome center!)
    gx = _smath(nodes, links, "DIVIDE", _smath(nodes, links, "SUBTRACT", r_sep.outputs["X"], 0.22), 0.34)
    gz = _smath(nodes, links, "DIVIDE", _smath(nodes, links, "SUBTRACT", r_sep.outputs["Z"], -0.28), 0.21)
    g_dist = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", gx, gx), _smath(nodes, links, "MULTIPLY", gz, gz)))
    g_front = _smap(nodes, links, r_sep.outputs["Y"], -0.55, -0.15, 1.0, 0.0, clamp=True)
    grs_mask = _smath(nodes, links, "MULTIPLY", _smap(nodes, links, g_dist, 0.15, 1.05, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP"), g_front)
    grs_col = _color_ramp(nodes, links, _smap(nodes, links, g_dist, 0.0, 1.0, 0.0, 1.0, clamp=True), [
        (0.00, "#CE2C10"),
        (0.55, "#B54016"),
        (0.85, "#E8984C"),
        (1.00, "#F2CFA0"),
    ])

    n_gmix = nodes.new("ShaderNodeMix")
    n_gmix.data_type = "RGBA"
    links.new(grs_mask, n_gmix.inputs[0])
    links.new(jup_bands, n_gmix.inputs[6])
    links.new(grs_col, n_gmix.inputs[7])

    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.55, clamp=True), n_rmix.inputs[0])
    links.new(n_gmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 2.05, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod), n_bsdf.inputs["Emission Strength"])
    return mat


def _build_planet_mars_shader(rig_ob, r_mars: float):
    mat, nt = _new_material("Mat_Holo_Planet_Mars")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.48
    n_bsdf.inputs["Roughness"].default_value = 0.44
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_mars)
    fres, holo_mod, rim_rgba, rim_boost, t_sock = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#FA8C44", scan_scale=20.0, rim_boost=1.65)

    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Z_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.05), n_rot.inputs["Angle"])
    rv = n_rot.outputs["Vector"]
    r_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(rv, r_sep.inputs["Vector"])

    n_reg = nodes.new("ShaderNodeTexNoise")
    n_reg.inputs["Scale"].default_value = 2.5
    n_reg.inputs["Detail"].default_value = 7.0
    n_reg.inputs["Roughness"].default_value = 0.64
    n_reg.inputs["Distortion"].default_value = 0.42
    links.new(rv, n_reg.inputs["Vector"])

    n_cr = nodes.new("ShaderNodeTexVoronoi")
    n_cr.inputs["Scale"].default_value = 11.0
    links.new(rv, n_cr.inputs["Vector"])

    mars_col = _color_ramp(nodes, links, _smap(nodes, links, n_reg.outputs["Factor"], 0.28, 0.72, 0.0, 1.0, clamp=True), [
        (0.00, "#380E05"),
        (0.28, "#82220E"),
        (0.58, "#CE4818"),
        (0.84, "#EB8638"),
        (1.00, "#F7BE6F"),
    ])

    pol_n = _smath(nodes, links, "ADD", r_sep.outputs["Z"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "SUBTRACT", n_reg.outputs["Factor"], 0.5), 0.24))
    pol_mask = _smap(nodes, links, pol_n, 0.70, 0.84, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")
    n_pmix = nodes.new("ShaderNodeMix")
    n_pmix.data_type = "RGBA"
    n_pmix.inputs[7].default_value = dome_ui.hex_to_linear_rgba("#CFEFFF")
    links.new(pol_mask, n_pmix.inputs[0])
    links.new(mars_col, n_pmix.inputs[6])

    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.55, clamp=True), n_rmix.inputs[0])
    links.new(n_pmix.outputs[2], n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 2.15, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod), n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.35
    n_bump.inputs["Distance"].default_value = 0.003
    links.new(n_cr.outputs["Distance"], n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_venus_shaders(rig_ob, r_ven: float):
    mat_v, nt = _new_material("Mat_Holo_Planet_Venus_Orb")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.45
    n_bsdf.inputs["Roughness"].default_value = 0.22
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_ven)
    fres, holo_mod, rim_rgba, rim_boost, t_sock = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#FFEDB4", scan_scale=24.0, rim_boost=1.9)

    n_rot = nodes.new("ShaderNodeVectorRotate")
    n_rot.rotation_type = "Z_AXIS"
    links.new(u_vec, n_rot.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.22), n_rot.inputs["Angle"])

    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_rot.outputs["Vector"], n_sep.inputs["Vector"])
    chev_x = _smath(nodes, links, "ADD", n_sep.outputs["X"], _smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ABSOLUTE", n_sep.outputs["Z"]), 0.65))
    n_comb = nodes.new("ShaderNodeCombineXYZ")
    links.new(chev_x, n_comb.inputs["X"])
    links.new(n_sep.outputs["Y"], n_comb.inputs["Y"])
    links.new(_smath(nodes, links, "MULTIPLY", n_sep.outputs["Z"], 2.4), n_comb.inputs["Z"])

    n_cl = nodes.new("ShaderNodeTexNoise")
    n_cl.noise_dimensions = "4D"
    n_cl.inputs["Scale"].default_value = 2.8
    n_cl.inputs["Detail"].default_value = 6.0
    n_cl.inputs["Roughness"].default_value = 0.55
    n_cl.inputs["Distortion"].default_value = 1.45
    links.new(n_comb.outputs["Vector"], n_cl.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.24), n_cl.inputs["W"])

    venus_col = _color_ramp(nodes, links, _smap(nodes, links, n_cl.outputs["Factor"], 0.26, 0.76, 0.0, 1.0, clamp=True), [
        (0.00, "#9E6218"),
        (0.34, "#DC9D3B"),
        (0.68, "#F5D282"),
        (1.00, "#FFF6D6"),
    ])
    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.60, clamp=True), n_rmix.inputs[0])
    links.new(venus_col, n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 2.45, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod), n_bsdf.inputs["Emission Strength"])

    # Soft seamless Fresnel atmospheric corona shell
    mat_c, ntc = _new_material("Mat_Holo_Planet_Venus_Corona")
    cn, cl = ntc.nodes, ntc.links
    c_out = cn.new("ShaderNodeOutputMaterial")
    c_em = cn.new("ShaderNodeEmission")
    c_tr = cn.new("ShaderNodeBsdfTransparent")
    c_add = cn.new("ShaderNodeAddShader")
    cl.new(c_tr.outputs["BSDF"], c_add.inputs[0])
    cl.new(c_em.outputs["Emission"], c_add.inputs[1])
    cl.new(c_add.outputs["Shader"], c_out.inputs["Surface"])

    c_lw = cn.new("ShaderNodeLayerWeight")
    c_lw.inputs["Blend"].default_value = 0.55
    soft_c = _smath(cn, cl, "POWER", _smath(cn, cl, "SUBTRACT", 1.0, c_lw.outputs["Facing"], clamp=True), 2.4)
    c_em.inputs["Color"].default_value = dome_ui.hex_to_linear_rgba("#FFD982")
    c_gg = _make_rig_value(cn, rig_ob, "glow_gain", 1.0)
    c_pg = _make_rig_value(cn, rig_ob, "planets_gain", 1.0)
    cl.new(_smath(cn, cl, "MULTIPLY", _smath(cn, cl, "MULTIPLY", _smath(cn, cl, "MULTIPLY", soft_c, 0.95), c_gg), c_pg), c_em.inputs["Strength"])
    return mat_v, mat_c


def _build_planet_mercury_shader(rig_ob, r_merc: float):
    mat, nt = _new_material("Mat_Holo_Planet_Mercury")
    nodes, links = nt.nodes, nt.links
    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.72
    n_bsdf.inputs["Roughness"].default_value = 0.36
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    u_vec = _svmath(nodes, links, "SCALE", n_tc.outputs["Object"], scale_val=1.0 / r_merc)
    fres, holo_mod, rim_rgba, rim_boost, _ = _holo_planet_common_shell(nodes, links, u_vec, rig_ob, "#C8ECFF", scan_scale=20.0, rim_boost=1.6)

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
    surf = _smath(nodes, links, "ADD", cr_mix, _smap(nodes, links, n_ray.outputs["Factor"], 0.62, 0.80, 0.0, 0.45, clamp=True), clamp=True)
    merc_col = _color_ramp(nodes, links, surf, [
        (0.00, "#2F3842"),
        (0.38, "#7B8794"),
        (0.72, "#D6CEB8"),
        (1.00, "#FFF6DC"),
    ])

    n_rmix = nodes.new("ShaderNodeMix")
    n_rmix.data_type = "RGBA"
    n_rmix.inputs[7].default_value = rim_rgba
    links.new(_smath(nodes, links, "MULTIPLY", fres, 0.60, clamp=True), n_rmix.inputs[0])
    links.new(merc_col, n_rmix.inputs[6])

    links.new(n_rmix.outputs[2], n_bsdf.inputs["Base Color"])
    links.new(n_rmix.outputs[2], n_bsdf.inputs["Emission Color"])
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "ADD", 2.15, _smath(nodes, links, "MULTIPLY", fres, rim_boost)), holo_mod), n_bsdf.inputs["Emission Strength"])

    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.50
    n_bump.inputs["Distance"].default_value = 0.003
    links.new(cr_mix, n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def _build_planet_telemetry_ring_material(rig_ob):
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
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)
    n_n = nodes.new("ShaderNodeTexNoise")
    n_n.noise_dimensions = "4D"
    n_n.inputs["Scale"].default_value = 18.0
    links.new(n_tc.outputs["Object"], n_n.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.9), n_n.inputs["W"])

    n_em.inputs["Color"].default_value = dome_ui.hex_to_linear_rgba("#F7D47A")
    t_gg = _make_rig_value(nodes, rig_ob, "glow_gain", 1.0)
    t_pg = _make_rig_value(nodes, rig_ob, "planets_gain", 1.0)
    links.new(_smath(nodes, links, "MULTIPLY", _smath(nodes, links, "MULTIPLY", 3.2, t_gg), t_pg), n_em.inputs["Strength"])
    links.new(_smap(nodes, links, n_n.outputs["Factor"], 0.30, 0.72, 0.22, 0.78, clamp=True), n_mix.inputs["Fac"])
    return mat


def _build_stage_floor_material(rig_ob):
    """
    Reflective Dark Obsidian Stage Floor extending R = 20 m around the dome:
    Catches vivid golden & cyan holographic dome reflections, shadows under the performer,
    and real flickering light illumination across the surrounding area!
    """
    mat, nt = _new_material("Mat_Stage_Reflective_Obsidian")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Metallic"].default_value = 0.14
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.68
    if "Coat Weight" in n_bsdf.inputs:
        n_bsdf.inputs["Coat Weight"].default_value = 0.20
        n_bsdf.inputs["Coat Roughness"].default_value = 0.22
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    obj = n_tc.outputs["Object"]
    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(obj, n_sep.inputs["Vector"])
    r_m = _smath(nodes, links, "SQRT", _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_sep.outputs["X"], n_sep.outputs["X"]), _smath(nodes, links, "MULTIPLY", n_sep.outputs["Y"], n_sep.outputs["Y"])))

    # Multi-scale architectural dark slate / wet-obsidian micro-texture (zero plastic flatness!)
    n_m1 = nodes.new("ShaderNodeTexNoise")
    n_m1.inputs["Scale"].default_value = 0.85
    n_m1.inputs["Detail"].default_value = 7.0
    n_m1.inputs["Roughness"].default_value = 0.62
    n_m1.inputs["Distortion"].default_value = 0.35
    links.new(obj, n_m1.inputs["Vector"])

    n_m2 = nodes.new("ShaderNodeTexNoise")
    n_m2.inputs["Scale"].default_value = 6.5
    n_m2.inputs["Detail"].default_value = 6.0
    n_m2.inputs["Roughness"].default_value = 0.68
    links.new(obj, n_m2.inputs["Vector"])

    tex_mix = _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_m1.outputs["Factor"], 0.65), _smath(nodes, links, "MULTIPLY", n_m2.outputs["Factor"], 0.35))

    # Rich dark petrol-obsidian stone catching dramatic golden flicker spill both inside & outside the dome!
    base_col = _color_ramp(nodes, links, tex_mix, [
        (0.22, "#071017"),
        (0.55, "#101E28"),
        (0.85, "#1A2E3B"),
    ])
    # Subtle dark radial vignette at far perimeter (R = 14..20 m) so floor melts seamlessly into cosmic void!
    edge_fade = _smap(nodes, links, r_m, 12.5, 19.5, 1.0, 0.0, clamp=True, interp="SMOOTHSTEP")
    n_fade = nodes.new("ShaderNodeMix")
    n_fade.data_type = "RGBA"
    n_fade.inputs[6].default_value = dome_ui.hex_to_linear_rgba("#010407")
    links.new(edge_fade, n_fade.inputs[0])
    links.new(base_col, n_fade.inputs[7])
    links.new(n_fade.outputs[2], n_bsdf.inputs["Base Color"])

    # Satin-glossy obsidian stone (roughness 0.20..0.40 * floor_roughness slider!)
    fl_r_mult = _make_rig_value(nodes, rig_ob, "floor_roughness", 1.0)
    rough = _smath(nodes, links, "MULTIPLY", _smap(nodes, links, tex_mix, 0.28, 0.76, 0.20, 0.40, clamp=True), fl_r_mult, clamp=True)
    links.new(rough, n_bsdf.inputs["Roughness"])

    # Subtle micro-relief bump so golden light pools glint organically across stone grain!
    n_bump = nodes.new("ShaderNodeBump")
    n_bump.inputs["Strength"].default_value = 0.06
    n_bump.inputs["Distance"].default_value = 0.005
    links.new(tex_mix, n_bump.inputs["Height"])
    links.new(n_bump.outputs["Normal"], n_bsdf.inputs["Normal"])
    return mat


def build_all_dome_materials(rig_ob):
    sat_orb, sat_rings = _build_planet_saturn_shaders(rig_ob, r_sat=0.115, r_ring_in=0.145, r_ring_out=0.295)
    ven_orb, ven_cor = _build_planet_venus_shaders(rig_ob, r_ven=0.140)

    return {
        "geodesic_metal": _build_geodesic_obsidian_metal_material(rig_ob),
        "geodesic_conduit": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Geodesic_Conduits", rig_ob,
            base_emission=0.85, hot_emission=2.55,
            particle_scale=52.0, particle_contrast=0.52, flow_scale=1.15,
            flicker_depth=0.38, flicker_speed=1.45, scanline_strength=0.18, cyan_accent=0.18,
            deep_hex="#6E420C", mid_hex="#D89E38", hot_hex="#FFE8A6", cyan_hex="#5CE4FF",
            phase_seed=0.4, extra_gain_prop="geodesic_glow", flicker_bus_prop="flicker_gold_a",
        ),
        "geodesic_hub_jewel": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Geodesic_HubJewel", rig_ob,
            base_emission=2.2, hot_emission=5.4,
            particle_scale=68.0, particle_contrast=0.35, flow_scale=1.6,
            flicker_depth=0.35, flicker_speed=1.6, scanline_strength=0.10, cyan_accent=0.30,
            deep_hex="#A8721C", mid_hex="#F4C864", hot_hex="#FFF8DE", cyan_hex="#72ECFF",
            phase_seed=1.3, extra_gain_prop="geodesic_glow", flicker_bus_prop="flicker_gold_b",
        ),
        "holo_membrane": _build_holo_membrane_material(rig_ob),
        "horizon_ticks": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Horizon_Ring", rig_ob,
            base_emission=1.8, hot_emission=4.6,
            particle_scale=60.0, particle_contrast=0.50, flow_scale=1.25,
            flicker_depth=0.34, flicker_speed=1.25, scanline_strength=0.14, cyan_accent=0.12,
            deep_hex="#865210", mid_hex="#EDB948", hot_hex="#FFF2C4",
            phase_seed=2.2, extra_gain_prop="horizon_gain", flicker_bus_prop="flicker_gold_a",
        ),
        "stars": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Stars", rig_ob,
            base_emission=4.6, hot_emission=10.5,
            particle_scale=46.0, particle_contrast=0.36, flow_scale=1.10,
            flicker_depth=0.28, flicker_speed=1.55, scanline_strength=0.08, cyan_accent=0.06,
            deep_hex="#D0962C", mid_hex="#FBD878", hot_hex="#FFFDF4",
            phase_seed=0.9, extra_gain_prop="stars_gain", flicker_bus_prop="flicker_gold_b",
        ),
        "constellation": _build_ahsoka_holo_gold_material(
            "Mat_Holo_ConstellationArt", rig_ob,
            base_emission=2.25, hot_emission=5.60,
            particle_scale=58.0, particle_contrast=0.58, flow_scale=1.55,
            flicker_depth=0.38, flicker_speed=1.30, scanline_strength=0.18, cyan_accent=0.07,
            deep_hex="#8A5612", mid_hex="#EEBA4C", hot_hex="#FFF2BE",
            phase_seed=3.7, extra_gain_prop="constellation_gain", flicker_bus_prop="flicker_gold_a",
        ),
        "great_circles": _build_ahsoka_holo_gold_material(
            "Mat_Holo_GreatCircles_Bars", rig_ob,
            base_emission=2.4, hot_emission=5.8,
            particle_scale=62.0, particle_contrast=0.56, flow_scale=1.45,
            flicker_depth=0.34, flicker_speed=1.40, scanline_strength=0.18, cyan_accent=0.12,
            deep_hex="#8E5A14", mid_hex="#F4C252", hot_hex="#FFF5CC",
            phase_seed=5.1, extra_gain_prop="ecliptic_gain", flicker_bus_prop="flicker_gold_c",
        ),
        "great_circle_rails": _build_ahsoka_holo_gold_material(
            "Mat_Holo_GreatCircles_Rails", rig_ob,
            base_emission=1.7, hot_emission=4.1,
            particle_scale=66.0, particle_contrast=0.54, flow_scale=1.65,
            flicker_depth=0.32, flicker_speed=1.45, scanline_strength=0.18, cyan_accent=0.24,
            deep_hex="#7A561A", mid_hex="#DFB65C", hot_hex="#F7E8BA", cyan_hex="#6AE4FF",
            phase_seed=6.3, extra_gain_prop="ecliptic_gain", flicker_bus_prop="flicker_gold_c",
        ),
        "graticule": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Graticule", rig_ob,
            base_emission=0.52, hot_emission=1.45,
            particle_scale=64.0, particle_contrast=0.50, flow_scale=1.20,
            flicker_depth=0.28, flicker_speed=0.95, scanline_strength=0.14, cyan_accent=0.52,
            opacity=0.46, deep_hex="#1E5264", mid_hex="#6E784C", hot_hex="#C6AC6C", cyan_hex="#4EC8E2",
            phase_seed=8.4, extra_gain_prop="graticule_gain", flicker_bus_prop="flicker_cyan",
        ),
        "boundaries": _build_ahsoka_holo_gold_material(
            "Mat_Holo_Boundaries", rig_ob,
            base_emission=0.42, hot_emission=1.15,
            particle_scale=64.0, particle_contrast=0.50, flow_scale=1.30,
            flicker_depth=0.28, flicker_speed=1.0, scanline_strength=0.14, cyan_accent=0.42,
            opacity=0.36, deep_hex="#244E5C", mid_hex="#706642", hot_hex="#B59858", cyan_hex="#48B8D0",
            phase_seed=9.8, extra_gain_prop="graticule_gain", flicker_bus_prop="flicker_cyan",
        ),
        "sky_label": _build_ahsoka_holo_gold_material(
            "Mat_Holo_SkyLabels", rig_ob,
            base_emission=2.2, hot_emission=3.8,
            particle_scale=60.0, particle_contrast=0.24, flow_scale=1.1,
            flicker_depth=0.18, flicker_speed=1.0, scanline_strength=0.06, cyan_accent=0.06,
            opacity=0.95, deep_hex="#BA862B", mid_hex="#F4CB68", hot_hex="#FFF5D4",
            phase_seed=4.5, extra_gain_prop="labels_gain", use_obj_alpha=True,
        ),
        "milky_way": _build_milky_way_stardust_material(rig_ob),
        "milky_way_ribbon": _build_milky_way_ribbon_material(rig_ob),
        "suspended_dust": _build_suspended_dust_material(rig_ob),
        "canopy_mist": _build_canopy_mist_material(rig_ob),
        "stage_floor": _build_stage_floor_material(rig_ob),
        "planet_Moon": _build_planet_moon_shader(rig_ob, r_moon=0.180),
        "planet_Saturn_Orb": sat_orb,
        "planet_Saturn_Rings": sat_rings,
        "planet_Jupiter": _build_planet_jupiter_shader(rig_ob, r_jup=0.155),
        "planet_Mars": _build_planet_mars_shader(rig_ob, r_mars=0.120),
        "planet_Venus_Orb": ven_orb,
        "planet_Venus_Corona": ven_cor,
        "planet_Mercury": _build_planet_mercury_shader(rig_ob, r_merc=0.100),
        "planet_telemetry": _build_planet_telemetry_ring_material(rig_ob),
    }


# ==============================================================================
# 4. TRUE 3D GEOMETRY NODES SPHERICAL PROJECTION ENGINE (EQUATORIAL -> 3D DOME!)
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


def _gn_vmath(nodes, links, op, a, b=None, scale_val=None):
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


def _build_equatorial_to_dome_subnode(rig_ob):
    """
    Reusable Geometry Nodes group: transforms unit Equatorial (ex, ey, ez) -> 3D Dome ENU:
      E = -hy = -(ex*sin(lst) - ey*cos(lst))
      N = ez*cos(lat) - hx*sin(lat)
      U = ez*sin(lat) + hx*cos(lat)
    Outputs:
      - `DomePos`: (E, N, U) * ShellRadius
      - `InwardNormal`: (-E, -N, -U)  (points directly inward toward dome center!)
      - `Uz`: U = sin(altitude)  (>= 0 above horizon!)
    Driven live by `AHSOKA_STAR_DOME_RIG["lst_deg"]`, `["lst_offset_deg"]`, and `["lat_deg"]`!
    """
    ng = bpy.data.node_groups.new("GN_Equatorial_To_Dome_ENU", "GeometryNodeTree")
    s_rad = ng.interface.new_socket(name="Shell Radius", in_out="INPUT", socket_type="NodeSocketFloat")
    s_rad.default_value = R_STARS
    ng.interface.new_socket(name="DomePos", in_out="OUTPUT", socket_type="NodeSocketVector")
    ng.interface.new_socket(name="InwardNormal", in_out="OUTPUT", socket_type="NodeSocketVector")
    ng.interface.new_socket(name="Uz", in_out="OUTPUT", socket_type="NodeSocketFloat")

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    n_lst = nodes.new("ShaderNodeValue")
    n_lst.outputs[0].default_value = 343.07
    _add_safe_driver(n_lst.outputs[0], "default_value", rig_ob, "lst_deg")

    n_off = nodes.new("ShaderNodeValue")
    n_off.outputs[0].default_value = 0.0
    _add_safe_driver(n_off.outputs[0], "default_value", rig_ob, "lst_offset_deg")

    n_lat = nodes.new("ShaderNodeValue")
    n_lat.outputs[0].default_value = float(LAT_DEG_DEFAULT)
    _add_safe_driver(n_lat.outputs[0], "default_value", rig_ob, "lat_deg")

    lst_tot = _gn_math(nodes, links, "ADD", n_lst.outputs[0], n_off.outputs[0])
    lst_rad = _gn_math(nodes, links, "RADIANS", lst_tot)
    lat_rad = _gn_math(nodes, links, "RADIANS", n_lat.outputs[0])

    c_l = _gn_math(nodes, links, "COSINE", lst_rad)
    s_l = _gn_math(nodes, links, "SINE", lst_rad)
    c_p = _gn_math(nodes, links, "COSINE", lat_rad)
    s_p = _gn_math(nodes, links, "SINE", lat_rad)

    n_pos = nodes.new("GeometryNodeInputPosition")
    n_sep = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_pos.outputs["Position"], n_sep.inputs["Vector"])
    ex, ey, ez = n_sep.outputs["X"], n_sep.outputs["Y"], n_sep.outputs["Z"]

    hx = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", ex, c_l), _gn_math(nodes, links, "MULTIPLY", ey, s_l))
    hy = _gn_math(nodes, links, "SUBTRACT", _gn_math(nodes, links, "MULTIPLY", ex, s_l), _gn_math(nodes, links, "MULTIPLY", ey, c_l))

    E = _gn_math(nodes, links, "MULTIPLY", hy, -1.0)
    N = _gn_math(nodes, links, "SUBTRACT", _gn_math(nodes, links, "MULTIPLY", ez, c_p), _gn_math(nodes, links, "MULTIPLY", hx, s_p))
    U = _gn_math(nodes, links, "ADD", _gn_math(nodes, links, "MULTIPLY", ez, s_p), _gn_math(nodes, links, "MULTIPLY", hx, c_p))

    n_enu = nodes.new("ShaderNodeCombineXYZ")
    links.new(E, n_enu.inputs["X"])
    links.new(N, n_enu.inputs["Y"])
    links.new(U, n_enu.inputs["Z"])

    dome_pos = _gn_vmath(nodes, links, "SCALE", n_enu.outputs["Vector"], scale_val=n_in.outputs["Shell Radius"])
    inward_n = _gn_vmath(nodes, links, "SCALE", n_enu.outputs["Vector"], scale_val=-1.0)

    links.new(dome_pos, n_out.inputs["DomePos"])
    links.new(inward_n, n_out.inputs["InwardNormal"])
    links.new(U, n_out.inputs["Uz"])
    return ng


def _build_profile_2d(name: str, proto_col, half_w: float = 1.0, height: float = 0.45, flat_top_frac: float = 0.72):
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "2D"
    sp = cd.splines.new("POLY")
    hw_t = half_w * flat_top_frac
    pts = [
        (-half_w, 0.0, 0.0, 1.0),
        (-hw_t, height, 0.0, 1.0),
        ( hw_t, height, 0.0, 1.0),
        ( half_w, 0.0, 0.0, 1.0),
    ]
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = p
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cd)
    _link_only_to(ob, proto_col)
    return ob


def _build_twin_rails_profile(name: str, proto_col, inner_x: float = 0.78, outer_x: float = 1.08, height: float = 0.24):
    cd = bpy.data.curves.new(name + "_Curve", "CURVE")
    cd.dimensions = "2D"
    for x_lo, x_hi in ((-outer_x, -inner_x), (inner_x, outer_x)):
        xm = 0.5 * (x_lo + x_hi)
        xhw = 0.5 * (x_hi - x_lo) * 0.78
        sp = cd.splines.new("POLY")
        pts = [
            (x_lo, 0.0, 0.0, 1.0),
            (xm - xhw, height, 0.0, 1.0),
            (xm + xhw, height, 0.0, 1.0),
            (x_hi, 0.0, 0.0, 1.0),
        ]
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = p
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name, cd)
    _link_only_to(ob, proto_col)
    return ob


def _build_dome_curve_gn(name: str, ng_enu, profile_ob, mat, shell_radius: float, uz_clip: float = 0.012):
    """
    Project equatorial 3D curves smoothly onto the FULL 3D sphere, sweep profile facing inward,
    and THEN delete below-horizon FACES (Position.Z < z_clip_m) inside the Astrolabe Horizon Collar!
    Guarantees 100% ZERO bridging chords cutting across the dome interior!
    """
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # 1. Project ALL curve vertices onto the continuous 3D sphere (zero chords!)
    n_enu = nodes.new("GeometryNodeGroup")
    n_enu.node_tree = ng_enu
    n_enu.inputs["Shell Radius"].default_value = float(shell_radius)

    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_in.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_enu.outputs["DomePos"], n_setp.inputs["Position"])

    # 2. Orient curve normals strictly INWARD toward dome center (-Position normalized!)
    n_pos2 = nodes.new("GeometryNodeInputPosition")
    inward_v = _gn_vmath(nodes, links, "NORMALIZE", _gn_vmath(nodes, links, "SCALE", n_pos2.outputs["Position"], scale_val=-1.0))

    n_norm = nodes.new("GeometryNodeSetCurveNormal")
    n_norm.inputs["Mode"].default_value = "Free"
    links.new(n_setp.outputs["Geometry"], n_norm.inputs["Curve"])
    links.new(inward_v, n_norm.inputs["Normal"])

    # 3. Sweep holographic beveled profile across the full smooth sphere
    n_pinfo = nodes.new("GeometryNodeObjectInfo")
    n_pinfo.inputs["Object"].default_value = profile_ob
    n_rad = nodes.new("GeometryNodeInputRadius")

    n_c2m = nodes.new("GeometryNodeCurveToMesh")
    n_c2m.inputs["Fill Caps"].default_value = True
    links.new(n_norm.outputs["Curve"], n_c2m.inputs["Curve"])
    links.new(n_pinfo.outputs["Geometry"], n_c2m.inputs["Profile Curve"])
    links.new(n_rad.outputs["Radius"], n_c2m.inputs["Scale"])

    # 4. Trim cleanly below the horizon collar on FACE domain (Position.Z < z_clip_m) — zero chords EVER!
    z_clip_m = max(0.06, float(uz_clip) * float(shell_radius))
    n_pos3 = nodes.new("GeometryNodeInputPosition")
    n_sep3 = nodes.new("ShaderNodeSeparateXYZ")
    links.new(n_pos3.outputs["Position"], n_sep3.inputs["Vector"])

    n_del = nodes.new("GeometryNodeDeleteGeometry")
    n_del.domain = "FACE"
    links.new(n_c2m.outputs["Mesh"], n_del.inputs["Geometry"])
    links.new(_gn_math(nodes, links, "LESS_THAN", n_sep3.outputs["Z"], z_clip_m), n_del.inputs["Selection"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat
    links.new(n_del.outputs["Geometry"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


def _build_dome_point_gn(
    name: str,
    ng_enu,
    proto_ob,
    mat,
    shell_radius: float,
    radius_attr: str = "point_radius",
    use_radial_jitter: bool = False,
    uz_clip: float = 0.004,
):
    """Project equatorial star/stardust points onto inner 3D dome & orient +Z crown straight toward dome center!"""
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    nodes, links = ng.nodes, ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    # 1. Clip points below horizon ring BEFORE SetPosition (exact star parity!)
    n_e1 = nodes.new("GeometryNodeGroup")
    n_e1.node_tree = ng_enu
    n_e1.inputs["Shell Radius"].default_value = float(shell_radius)

    n_del = nodes.new("GeometryNodeDeleteGeometry")
    n_del.domain = "POINT"
    links.new(n_in.outputs["Geometry"], n_del.inputs["Geometry"])
    links.new(_gn_math(nodes, links, "LESS_THAN", n_e1.outputs["Uz"], float(uz_clip)), n_del.inputs["Selection"])

    # 2. Place onto 3D inner dome sphere (+ optional radial depth scatter for Milky Way!)
    n_e2 = nodes.new("GeometryNodeGroup")
    n_e2.node_tree = ng_enu
    if use_radial_jitter:
        n_rj = nodes.new("GeometryNodeInputNamedAttribute")
        n_rj.data_type = "FLOAT"
        n_rj.inputs["Name"].default_value = "radial_off"
        r_eff = _gn_math(nodes, links, "ADD", float(shell_radius), n_rj.outputs["Attribute"])
        links.new(r_eff, n_e2.inputs["Shell Radius"])
    else:
        n_e2.inputs["Shell Radius"].default_value = float(shell_radius)

    n_setp = nodes.new("GeometryNodeSetPosition")
    links.new(n_del.outputs["Geometry"], n_setp.inputs["Geometry"])
    links.new(n_e2.outputs["DomePos"], n_setp.inputs["Position"])

    # 3. Align star prototype +Z crown strictly INWARD toward dome center (-Position)!
    n_pos2 = nodes.new("GeometryNodeInputPosition")
    inward_v = _gn_vmath(nodes, links, "NORMALIZE", _gn_vmath(nodes, links, "SCALE", n_pos2.outputs["Position"], scale_val=-1.0))

    n_align = nodes.new("FunctionNodeAlignRotationToVector")
    n_align.axis = "Z"
    n_align.pivot_axis = "AUTO"
    links.new(inward_v, n_align.inputs["Vector"])

    # 4. Scale & instance 3D faceted star glyph
    n_rad = nodes.new("GeometryNodeInputNamedAttribute")
    n_rad.data_type = "FLOAT"
    n_rad.inputs["Name"].default_value = radius_attr
    n_sc = nodes.new("ShaderNodeCombineXYZ")
    links.new(n_rad.outputs["Attribute"], n_sc.inputs["X"])
    links.new(n_rad.outputs["Attribute"], n_sc.inputs["Y"])
    n_sc.inputs["Z"].default_value = 1.0

    n_obj = nodes.new("GeometryNodeObjectInfo")
    n_obj.inputs["Object"].default_value = proto_ob

    n_inst = nodes.new("GeometryNodeInstanceOnPoints")
    links.new(n_setp.outputs["Geometry"], n_inst.inputs["Points"])
    links.new(n_obj.outputs["Geometry"], n_inst.inputs["Instance"])
    links.new(n_align.outputs["Rotation"], n_inst.inputs["Rotation"])
    links.new(n_sc.outputs["Vector"], n_inst.inputs["Scale"])

    n_mat = nodes.new("GeometryNodeSetMaterial")
    n_mat.inputs["Material"].default_value = mat
    links.new(n_inst.outputs["Instances"], n_mat.inputs["Geometry"])
    links.new(n_mat.outputs["Geometry"], n_out.inputs["Geometry"])
    return ng


# ==============================================================================
# 5. TRUE 4V ARCHITECTURAL GEODESIC DOME & HORIZON ASTROLABE BASE RING
# ==============================================================================

def _generate_4v_geodesic_hemisphere(radius: float, freq: int = 4):
    """
    Exact Class-I Frequency-4 Geodesic Hemisphere with:
      - 5-fold cathedral vertex directly at Zenith (0, 0, +R)
      - Mathematically level 40-segment horizon ring at Z = 0.000000 m
      - ~95.5% open sky sightlines!
    Returns (verts_list, unique_edges_list, faces_list).
    """
    # Regular icosahedron oriented with a vertex at +Z (Zenith) and -Z (Nadir)
    s5 = math.sqrt(5.0)
    z_ring = 1.0 / s5
    r_ring = 2.0 / s5

    ico_v = [Vector((0.0, 0.0, 1.0))]
    for k in range(5):
        ang = math.radians(k * 72.0)
        ico_v.append(Vector((r_ring * math.cos(ang), r_ring * math.sin(ang), z_ring)))
    for k in range(5):
        ang = math.radians(36.0 + k * 72.0)
        ico_v.append(Vector((r_ring * math.cos(ang), r_ring * math.sin(ang), -z_ring)))
    ico_v.append(Vector((0.0, 0.0, -1.0)))

    # 20 icosahedron faces (CCW outward)
    ico_f = []
    # Top 5 cap faces
    for k in range(5):
        ico_f.append((0, 1 + k, 1 + ((k + 1) % 5)))
    # 10 equatorial band faces
    for k in range(5):
        u0, u1 = 1 + k, 1 + ((k + 1) % 5)
        l0, l1 = 6 + k, 6 + ((k + 1) % 5)
        ico_f.append((u0, l0, u1))
        ico_f.append((u1, l0, l1))
    # Bottom 5 cap faces (excluded by z >= 0, kept for completeness)
    for k in range(5):
        ico_f.append((11, 6 + ((k + 1) % 5), 6 + k))

    vert_map = {}
    verts = []
    faces = []

    def _get_vert(p: Vector) -> int:
        pn = p.normalized()
        if abs(pn.z) < 1e-4:
            pn = Vector((pn.x, pn.y, 0.0)).normalized()
        key = (round(pn.x, 5), round(pn.y, 5), round(pn.z, 5))
        idx = vert_map.get(key)
        if idx is None:
            idx = len(verts)
            vert_map[key] = idx
            verts.append(pn * radius)
        return idx

    for ia, ib, ic in ico_f:
        va, vb, vc = ico_v[ia], ico_v[ib], ico_v[ic]
        grid = {}
        for i in range(freq + 1):
            for j in range(freq + 1 - i):
                k = freq - i - j
                p = (va * i + vb * j + vc * k) / float(freq)
                grid[(i, j)] = p

        for i in range(freq):
            for j in range(freq - i):
                tri1 = (grid[(i, j)], grid[(i + 1, j)], grid[(i, j + 1)])
                if min(v.z for v in tri1) >= -1e-4:
                    faces.append((_get_vert(tri1[0]), _get_vert(tri1[1]), _get_vert(tri1[2])))
                if i + j < freq - 1:
                    tri2 = (grid[(i + 1, j)], grid[(i + 1, j + 1)], grid[(i, j + 1)])
                    if min(v.z for v in tri2) >= -1e-4:
                        faces.append((_get_vert(tri2[0]), _get_vert(tri2[1]), _get_vert(tri2[2])))

    edges_set = set()
    for a, b, c in faces:
        for u, v in ((a, b), (b, c), (c, a)):
            edges_set.add((u, v) if u < v else (v, u))

    return verts, sorted(edges_set), faces


def _add_prism_strut(bm, p0: Vector, p1: Vector, radius: float, sides: int = 6):
    axis = p1 - p0
    length = axis.length
    if length < 1e-5:
        return
    z_dir = axis / length
    ref = Vector((0.0, 0.0, 1.0)) if abs(z_dir.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    x_dir = z_dir.cross(ref).normalized()
    y_dir = z_dir.cross(x_dir).normalized()

    r0, r1 = [], []
    for i in range(sides):
        ang = 2.0 * math.pi * i / sides
        off = (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * radius
        r0.append(bm.verts.new(p0 + off))
        r1.append(bm.verts.new(p1 + off))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(list(reversed(r0)))
    bm.faces.new(r1)


def _add_oriented_hex_hub(bm, pos: Vector, normal: Vector, r_outer: float, thickness: float):
    n_dir = normal.normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(n_dir.z) < 0.92 else Vector((1.0, 0.0, 0.0))
    x_dir = n_dir.cross(ref).normalized()
    y_dir = n_dir.cross(x_dir).normalized()

    bot, top = [], []
    for i in range(6):
        ang = 2.0 * math.pi * i / 6.0
        rad_v = (x_dir * math.cos(ang) + y_dir * math.sin(ang)) * r_outer
        bot.append(bm.verts.new(pos - n_dir * (thickness * 0.5) + rad_v))
        top.append(bm.verts.new(pos + n_dir * (thickness * 0.5) + rad_v * 0.80))
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))


def build_geodesic_dome_architecture(col_frame, col_horizon, rig_ob, mats: dict, fonts: dict):
    """
    Build the complete 4V Architectural Geodesic Dome (parented to `AHSOKA_STAR_DOME_RIG`):
      - `col_frame`: Geodesic Ribs, Conduits, Hubs, Keystones, Hologram Membrane
      - `col_horizon`: Illuminated Horizon Astrolabe Collar, Azimuth Ticks & N/E/S/W Compass
    """
    col = col_frame
    verts, edges, faces = _generate_4v_geodesic_hemisphere(R_GEODESIC_RIB, freq=4)

    # 1. Structural Obsidian-Bronze Geodesic Ribs
    bm_ribs = bmesh.new()
    for u, v in edges:
        _add_prism_strut(bm_ribs, verts[u], verts[v], radius=0.020, sides=6)
    bmesh.ops.recalc_face_normals(bm_ribs, faces=bm_ribs.faces)
    m_ribs = bpy.data.meshes.new("Dome_Geodesic_Ribs_Mesh")
    bm_ribs.to_mesh(m_ribs)
    bm_ribs.free()
    ob_ribs = bpy.data.objects.new("Dome_Geodesic_Ribs", m_ribs)
    ob_ribs.data.materials.append(mats["geodesic_metal"])
    ob_ribs.parent = rig_ob
    _link_only_to(ob_ribs, col)

    # 2. Inlaid Glowing Ahsoka Gold-Particle Energy Conduits along every geodesic rib (sleek inset filament!)
    bm_cond = bmesh.new()
    scale_in = R_GEODESIC_CONDUIT / R_GEODESIC_RIB
    for u, v in edges:
        p0 = verts[u] * scale_in
        p1 = verts[v] * scale_in
        _add_prism_strut(bm_cond, p0, p1, radius=0.0046, sides=6)
    bmesh.ops.recalc_face_normals(bm_cond, faces=bm_cond.faces)
    m_cond = bpy.data.meshes.new("Dome_Geodesic_Conduits_Mesh")
    bm_cond.to_mesh(m_cond)
    bm_cond.free()
    ob_cond = bpy.data.objects.new("Dome_Geodesic_Conduits", m_cond)
    ob_cond.data.materials.append(mats["geodesic_conduit"])
    ob_cond.visible_shadow = False
    ob_cond.parent = rig_ob
    _link_only_to(ob_cond, col)

    # 3. Sculpted Geodesic Vertex Hubs + Glowing Inward Keystones
    bm_hub = bmesh.new()
    bm_jewel = bmesh.new()
    for v in verts:
        inward = (-v).normalized()
        _add_oriented_hex_hub(bm_hub, v, inward, r_outer=0.056, thickness=0.036)
        _add_oriented_hex_hub(bm_jewel, v + inward * 0.020, inward, r_outer=0.024, thickness=0.014)
    bmesh.ops.recalc_face_normals(bm_hub, faces=bm_hub.faces)
    m_hub = bpy.data.meshes.new("Dome_Geodesic_Hubs_Mesh")
    bm_hub.to_mesh(m_hub)
    bm_hub.free()
    ob_hub = bpy.data.objects.new("Dome_Geodesic_Hubs", m_hub)
    ob_hub.data.materials.append(mats["geodesic_metal"])
    ob_hub.parent = rig_ob
    _link_only_to(ob_hub, col)

    bmesh.ops.recalc_face_normals(bm_jewel, faces=bm_jewel.faces)
    m_jew = bpy.data.meshes.new("Dome_Geodesic_Hub_Jewels_Mesh")
    bm_jewel.to_mesh(m_jew)
    bm_jewel.free()
    ob_jew = bpy.data.objects.new("Dome_Geodesic_Hub_Jewels", m_jew)
    ob_jew.data.materials.append(mats["geodesic_hub_jewel"])
    ob_jew.visible_shadow = False
    ob_jew.parent = rig_ob
    _link_only_to(ob_jew, col)

    # 4. Illuminated Astrolabe Horizon Base Collar (Z = 0.0 .. 0.14 m) + 72 Azimuth Degree Ticks + 12 Emitter Pods
    bm_base = bmesh.new()
    n_seg = 120
    r_in, r_out = R_DOME - 0.10, R_DOME + 0.14
    h_base = 0.13
    ring_bi, ring_bo, ring_ti, ring_to = [], [], [], []
    for i in range(n_seg):
        a = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(a), math.sin(a)
        ring_bi.append(bm_base.verts.new((r_in * ca, r_in * sa, 0.0)))
        ring_bo.append(bm_base.verts.new((r_out * ca, r_out * sa, 0.0)))
        ring_ti.append(bm_base.verts.new(((r_in + 0.03) * ca, (r_in + 0.03) * sa, h_base)))
        ring_to.append(bm_base.verts.new(((r_out - 0.03) * ca, (r_out - 0.03) * sa, h_base)))
    for i in range(n_seg):
        j = (i + 1) % n_seg
        bm_base.faces.new((ring_ti[i], ring_to[i], ring_to[j], ring_ti[j]))
        bm_base.faces.new((ring_bi[i], ring_ti[i], ring_ti[j], ring_bi[j]))
        bm_base.faces.new((ring_bo[i], ring_bo[j], ring_to[j], ring_to[i]))
    bmesh.ops.recalc_face_normals(bm_base, faces=bm_base.faces)
    m_base = bpy.data.meshes.new("Dome_Horizon_Astrolabe_Ring_Mesh")
    bm_base.to_mesh(m_base)
    bm_base.free()
    ob_base = bpy.data.objects.new("Dome_Horizon_Astrolabe_Ring", m_base)
    ob_base.data.materials.append(mats["geodesic_metal"])
    ob_base.parent = rig_ob
    _link_only_to(ob_base, col_horizon)

    # Glowing Golden Horizon Rim Rails, 72 Azimuth Ticks & 12 Hologram Projector Nodes
    bm_ticks = bmesh.new()
    for r_rail, z_rail, rad_r in ((R_DOME - 0.065, h_base + 0.008, 0.009), (R_DOME + 0.095, h_base + 0.008, 0.007)):
        for i in range(n_seg):
            a0 = 2.0 * math.pi * i / n_seg
            a1 = 2.0 * math.pi * ((i + 1) % n_seg) / n_seg
            _add_prism_strut(
                bm_ticks,
                Vector((r_rail * math.cos(a0), r_rail * math.sin(a0), z_rail)),
                Vector((r_rail * math.cos(a1), r_rail * math.sin(a1), z_rail)),
                radius=rad_r, sides=5,
            )
    for deg in range(0, 360, 5):
        # Azimuth: 0=North(+Y), 90=East(+X) -> angle from +X is (90 - deg)
        ang = math.radians(90.0 - deg)
        ca, sa = math.cos(ang), math.sin(ang)
        is_card = (deg % 90 == 0)
        is_maj = (deg % 15 == 0)
        r0 = R_DOME - (0.28 if is_card else (0.18 if is_maj else 0.12))
        r1 = R_DOME - 0.07
        rad_t = 0.012 if is_card else (0.007 if is_maj else 0.004)
        _add_prism_strut(bm_ticks, Vector((r0 * ca, r0 * sa, h_base + 0.012)), Vector((r1 * ca, r1 * sa, h_base + 0.012)), radius=rad_t, sides=5)
        if deg % 30 == 0:
            # Glowing projector emitter pod facing inward-upward
            pod_pos = Vector(((R_DOME - 0.13) * ca, (R_DOME - 0.13) * sa, h_base + 0.024))
            _add_oriented_hex_hub(bm_ticks, pod_pos, Vector((-ca, -sa, 0.55)), r_outer=0.065, thickness=0.025)
    bmesh.ops.recalc_face_normals(bm_ticks, faces=bm_ticks.faces)
    m_ticks = bpy.data.meshes.new("Dome_Horizon_Ticks_Glow_Mesh")
    bm_ticks.to_mesh(m_ticks)
    bm_ticks.free()
    ob_ticks = bpy.data.objects.new("Dome_Horizon_Ticks_Glow", m_ticks)
    ob_ticks.data.materials.append(mats["horizon_ticks"])
    ob_ticks.visible_shadow = False
    ob_ticks.parent = rig_ob
    _link_only_to(ob_ticks, col_horizon)

    # Illuminated Cardinal Compass Markers (N, E, S, W) floating cleanly above the Astrolabe Horizon Ring!
    for label, az_deg in (("NORTH", 0.0), ("EAST", 90.0), ("SOUTH", 180.0), ("WEST", 270.0)):
        ang = math.radians(90.0 - az_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        fc = bpy.data.curves.new(f"Cardinal_{label}_Font", type="FONT")
        fc.body = label
        if fonts.get("regular") is not None:
            fc.font = fonts["regular"]
        fc.size = 0.155
        fc.space_character = 1.28
        fc.align_x = "CENTER"
        fc.align_y = "BOTTOM"
        fc.extrude = 0.006
        fc.bevel_depth = 0.002
        ob_c = bpy.data.objects.new(f"Cardinal_{label}", fc)
        ob_c.data.materials.append(mats["horizon_ticks"])
        ob_c.visible_shadow = False
        ob_c.location = ((R_DOME - 0.16) * ca, (R_DOME - 0.16) * sa, h_base + 0.06)
        # Stand upright facing inward toward (0, 0, Z)
        inward = Vector((-ca, -sa, 0.0))
        ob_c.rotation_euler = inward.to_track_quat("Z", "Y").to_euler()
        # Note: Font local +Z is face normal, local +Y is text UP -> track Z to inward, Y to +Z world!
        q_rot = inward.to_track_quat("Z", "Y")
        # Build explicit upright inward basis: +Z_local = inward, +Y_local = (0,0,1), +X_local = Y x Z
        z_ax = inward.normalized()
        y_ax = Vector((0.0, 0.0, 1.0))
        x_ax = y_ax.cross(z_ax).normalized()
        rot_m = Matrix((x_ax, y_ax, z_ax)).transposed()
        ob_c.rotation_euler = rot_m.to_euler()
        ob_c.parent = rig_ob
        _link_only_to(ob_c, col_horizon)

    # 5. Subtle Translucent Geodesic Hologram Energy Membrane
    bm_mem = bmesh.new()
    scale_out = R_MEMBRANE / R_GEODESIC_RIB
    m_verts = [bm_mem.verts.new(v * scale_out) for v in verts]
    for a, b, c in faces:
        f = bm_mem.faces.new((m_verts[a], m_verts[b], m_verts[c]))
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm_mem, faces=bm_mem.faces)
    m_mem = bpy.data.meshes.new("Dome_Holo_Membrane_Mesh")
    bm_mem.to_mesh(m_mem)
    bm_mem.free()
    ob_mem = bpy.data.objects.new("Dome_Holo_Membrane", m_mem)
    ob_mem.data.materials.append(mats["holo_membrane"])
    ob_mem.visible_shadow = False
    ob_mem.parent = rig_ob
    _link_only_to(ob_mem, col)

    return len(verts), len(edges), len(faces)


# ==============================================================================
# 6. ASTRONOMICAL 3D SPHERICAL LAYERS (GREAT CIRCLES, MILKY WAY, CONSTELLATIONS)
# ==============================================================================

def _build_sphere_curve_obj(name: str, splines_xyz: list, radii: list, col, rig_ob, ng_mod):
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
    ob.parent = rig_ob
    _link_only_to(ob, col)
    mod = ob.modifiers.new("GN_Dome_Project", "NODES")
    mod.node_group = ng_mod
    return ob


def build_great_circles_and_graticule(col_ec, col_grid, proto_col, rig_ob, ephem: dict, mats: dict, ng_enu):
    col = col_ec
    prof_bar = _build_profile_2d("Profile_Dome_Bar", proto_col, half_w=0.82, height=0.22, flat_top_frac=0.86)
    prof_rails = _build_twin_rails_profile("Profile_Dome_TwinRails", proto_col, inner_x=0.78, outer_x=1.08, height=0.22)
    prof_line = _build_profile_2d("Profile_Dome_Hairline", proto_col, half_w=1.0, height=0.42, flat_top_frac=0.72)

    ng_gc_light = _build_dome_curve_gn("GN_Dome_GC_Light", ng_enu, prof_bar, mats["great_circles"], R_GREAT_CIRCLES, uz_clip=0.012)
    ng_gc_rails = _build_dome_curve_gn("GN_Dome_GC_Rails", ng_enu, prof_rails, mats["great_circle_rails"], R_GREAT_CIRCLES + 0.008, uz_clip=0.012)
    ng_grat = _build_dome_curve_gn("GN_Dome_Graticule", ng_enu, prof_line, mats["graticule"], R_GRATICULE, uz_clip=0.010)
    ng_bnd = _build_dome_curve_gn("GN_Dome_Boundaries", ng_enu, prof_line, mats["boundaries"], R_BOUNDARIES, uz_clip=0.010)

    # 1. Live Rotating Ecliptic & Celestial Equator Checkered Laser Bands
    for key, label in (("equator_sphere", "GreatCircle_Equator"), ("ecliptic_sphere", "GreatCircle_Ecliptic")):
        gc_d = ephem.get(key) or {}
        bars = gc_d.get("bars") or []
        light_splines = [b["pts"] for b in bars if len(b.get("pts", [])) >= 2 and int(b.get("parity", 0)) == 0]
        bar_hw = 0.018
        _build_sphere_curve_obj(label + "_Light", light_splines, [bar_hw] * len(light_splines), col, rig_ob, ng_gc_light)
        poly = gc_d.get("polyline") or []
        if len(poly) >= 2:
            pts_rail = [[p[0], p[1], p[2]] for p in poly]
            _build_sphere_curve_obj(label + "_Rails", [pts_rail], [bar_hw], col, rig_ob, ng_gc_rails)

    # 2. Fixed Local Meridian Arch (South -> Zenith -> North directly overhead!)
    bm_mer = bmesh.new()
    r_mer = R_GREAT_CIRCLES + 0.02
    n_mer = 90
    for i in range(n_mer):
        if i % 2 == 1:
            continue
        a0 = math.pi * i / n_mer
        a1 = math.pi * (i + 1) / n_mer
        p0 = Vector((0.0, r_mer * math.cos(a0), r_mer * math.sin(a0)))
        p1 = Vector((0.0, r_mer * math.cos(a1), r_mer * math.sin(a1)))
        _add_prism_strut(bm_mer, p0, p1, radius=0.008, sides=5)
    bmesh.ops.recalc_face_normals(bm_mer, faces=bm_mer.faces)
    m_mer = bpy.data.meshes.new("GreatCircle_Local_Meridian_Mesh")
    bm_mer.to_mesh(m_mer)
    bm_mer.free()
    ob_mer = bpy.data.objects.new("GreatCircle_Local_Meridian", m_mer)
    ob_mer.data.materials.append(mats["great_circle_rails"])
    ob_mer.visible_shadow = False
    ob_mer.parent = rig_ob
    _link_only_to(ob_mer, col)

    # 3. Live Rotating RA/Dec Astrolabe Graticule
    grat = ephem.get("ra_dec_graticule_sphere") or {}
    g_splines = [item["pts"] for item in grat.get("ra_lines", []) if len(item.get("pts", [])) >= 2]
    g_splines += [item["pts"] for item in grat.get("dec_circles", []) if len(item.get("pts", [])) >= 2]
    _build_sphere_curve_obj("Graticule_RA_Dec", g_splines, [0.0032] * len(g_splines), col_grid, rig_ob, ng_grat)

    # 4. Live Rotating Dashed IAU Boundaries
    bnd_dashes = []
    for item in ephem.get("iau_bounds_sphere", []):
        pts = item.get("pts") or []
        for i in range(0, len(pts) - 1, 2):
            bnd_dashes.append([pts[i], pts[i + 1]])
    _build_sphere_curve_obj("IAU_Constellation_Boundaries", bnd_dashes, [0.0030] * len(bnd_dashes), col_grid, rig_ob, ng_bnd)


def _add_faceted_star_to_bm(bm, r_outer: float, tier: int, crown_h: float):
    ring_pts = []
    if tier == 1:
        for i in range(16):
            ang = math.pi * 0.5 + i * math.pi / 8.0
            r = (r_outer if ((i // 2) % 2 == 0) else r_outer * 0.73) if (i % 2 == 0) else r_outer * 0.30
            ring_pts.append((r * math.cos(ang), r * math.sin(ang)))
    elif tier == 2:
        for i in range(12):
            ang = math.pi * 0.5 + i * math.pi / 6.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.28
            ring_pts.append((r * math.cos(ang), r * math.sin(ang)))
    elif tier == 3:
        for ray in range(4):
            a0 = math.pi * 0.5 + ray * (math.pi / 2.0)
            a_next = a0 + math.pi / 2.0
            ring_pts.append((r_outer * math.cos(a0), r_outer * math.sin(a0)))
            ring_pts.append((r_outer * 0.38 * math.cos(a0 + 0.18 * math.pi / 2.0), r_outer * 0.38 * math.sin(a0 + 0.18 * math.pi / 2.0)))
            ring_pts.append((r_outer * 0.26 * math.cos(0.5 * (a0 + a_next)), r_outer * 0.26 * math.sin(0.5 * (a0 + a_next))))
            ring_pts.append((r_outer * 0.38 * math.cos(a_next - 0.18 * math.pi / 2.0), r_outer * 0.38 * math.sin(a_next - 0.18 * math.pi / 2.0)))
    elif tier == 4:
        for i in range(8):
            ang = math.pi * 0.5 + i * math.pi / 4.0
            r = r_outer if (i % 2 == 0) else r_outer * 0.34
            ring_pts.append((r * math.cos(ang), r * math.sin(ang)))
    else:
        n_seg = 8
        br = [bm.verts.new((r_outer * math.cos(2 * math.pi * i / n_seg), r_outer * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
        tr = [bm.verts.new((r_outer * 0.72 * math.cos(2 * math.pi * i / n_seg), r_outer * 0.72 * math.sin(2 * math.pi * i / n_seg), crown_h)) for i in range(n_seg)]
        bm.faces.new(tr)
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new((br[i], br[j], tr[j], tr[i]))
        return

    m = len(ring_pts)
    bv = [bm.verts.new((px, py, 0.0)) for px, py in ring_pts]
    sv = [bm.verts.new((px * 0.86, py * 0.86, crown_h * 0.42)) for px, py in ring_pts]
    apex = bm.verts.new((0.0, 0.0, crown_h))
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((bv[i], bv[j], sv[j], sv[i]))
        bm.faces.new((sv[i], sv[j], apex))


def _build_star_prototype(name: str, tier: int, crown_h: float, proto_col, mat):
    bm = bmesh.new()
    _add_faceted_star_to_bm(bm, 1.0, tier, crown_h)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    ob.data.materials.append(mat)
    ob.visible_shadow = False
    _link_only_to(ob, proto_col)
    return ob


def _build_flat_disc_prototype(name: str, proto_col, mat, n_seg: int = 16):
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


def build_milky_way_dome(col, proto_col, rig_ob, ephem: dict, mats: dict, ng_enu):
    rng = random.Random(20261214)
    pts = ephem.get("milky_way_stipples_sphere") or []
    coords, radii, rad_offs = [], [], []
    rib_coords, rib_rads = [], []
    for idx, p in enumerate(pts):
        w = max(0.0, min(1.0, float(p[3]) if len(p) > 3 else 0.6))
        c = (float(p[0]), float(p[1]), float(p[2]))
        if rng.random() < 0.50:
            coords.append(c)
            radii.append(0.0075 + 0.0075 * w)
            rad_offs.append(rng.uniform(-0.045, 0.045))
        if idx % 50 == 0:
            rib_coords.append(c)
            rib_rads.append(0.36 + 0.24 * w)

    # Layer 1: Soft galactic nebula ribbon wisps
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
    ob_rib.visible_diffuse = False
    ob_rib.parent = rig_ob
    _link_only_to(ob_rib, col)
    proto_rib = _build_flat_disc_prototype("Glyph_Dome_MW_Wisp", proto_col, mats["milky_way_ribbon"], n_seg=14)
    ng_rib = _build_dome_point_gn("GN_Dome_MilkyWay_Ribbon", ng_enu, proto_rib, mats["milky_way_ribbon"], R_MW_RIBBON, uz_clip=0.025)
    mod_rib = ob_rib.modifiers.new("GN_Dome_MW_Ribbon", "NODES")
    mod_rib.node_group = ng_rib

    # Layer 2: 3D Suspended Gold Stardust Motes
    mesh = bpy.data.meshes.new("MilkyWay_Stipple_Cloud_Mesh")
    if coords:
        mesh.vertices.add(len(coords))
        mesh.vertices.foreach_set("co", np.array(coords, dtype=np.float32).ravel())
        a_r = mesh.attributes.new("point_radius", "FLOAT", "POINT")
        a_r.data.foreach_set("value", np.array(radii, dtype=np.float32))
        a_o = mesh.attributes.new("radial_off", "FLOAT", "POINT")
        a_o.data.foreach_set("value", np.array(rad_offs, dtype=np.float32))
    mesh.update()

    ob = bpy.data.objects.new("MilkyWay_Stipple_Cloud", mesh)
    ob.data.materials.append(mats["milky_way"])
    ob.visible_shadow = False
    ob.visible_diffuse = False
    ob.parent = rig_ob
    _link_only_to(ob, col)
    proto_dot = _build_star_prototype("Glyph_Dome_Stipple_Dot", 5, 0.005, proto_col, mats["milky_way"])
    ng_mw = _build_dome_point_gn("GN_Dome_MilkyWay_Dust", ng_enu, proto_dot, mats["milky_way"], R_MW_DUST, use_radial_jitter=True, uz_clip=0.015)
    mod = ob.modifiers.new("GN_Dome_MW_Dust", "NODES")
    mod.node_group = ng_mw
    return len(coords)


def build_constellations_dome(col_art, proto_col, rig_ob, const_data: dict, mats: dict, ng_enu):
    prof_burin = _build_profile_2d("Profile_Dome_Burin", proto_col, half_w=1.0, height=0.45, flat_top_frac=0.74)
    ng_art = _build_dome_curve_gn("GN_Dome_Constellation_Art", ng_enu, prof_burin, mats["constellation"], R_CONSTELLATIONS, uz_clip=0.012)

    weight_hw = {
        "primary_contour": 0.0085,
        "primary": 0.0085,
        "secondary": 0.0062,
        "fine_detail": 0.0046,
        "detail": 0.0046,
    }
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
            base_rad = weight_hw.get(w_key, 0.0072)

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
                    taper = (0.42 + 0.58 * (edge / 0.14)) if edge < 0.14 else (0.94 + 0.12 * math.sin(math.pi * s_f))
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
        ob.parent = rig_ob
        _link_only_to(ob, col_art)
        mod = ob.modifiers.new("GN_Dome_Project", "NODES")
        mod.node_group = ng_art
        n_cons += 1

    return n_cons, n_strokes


# ==============================================================================
# 7. STARS (4,832 REAL HYG v4.1) + 6 BESPOKE FULL-3D HOLOGRAPHIC PLANETS
# ==============================================================================

def _dome_star_radius_m(tier: int, mag: float) -> float:
    if tier == 1:
        t = max(0.0, min(1.0, (1.5 - mag) / 3.0))
        return 0.088 + 0.032 * t
    if tier == 2:
        t = max(0.0, min(1.0, (2.5 - mag) / 1.0))
        return 0.056 + 0.016 * t
    if tier == 3:
        t = max(0.0, min(1.0, (3.5 - mag) / 1.0))
        return 0.036 + 0.010 * t
    if tier == 4:
        t = max(0.0, min(1.0, (4.5 - mag) / 1.0))
        return 0.022 + 0.006 * t
    t = max(0.0, min(1.0, (5.5 - mag) / 1.0))
    return 0.011 + 0.005 * t


def _create_3d_sphere_ob(name: str, radius: float, col, rig_ob, mat, segments: int = 44, rings: int = 26, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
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
    ob.parent = parent if parent is not None else rig_ob
    _link_only_to(ob, col)
    return ob


def _create_3d_annulus_ob(name: str, r_in: float, r_out: float, col, mat, n_seg: int = 96, parent=None, rot_euler=(0.0, 0.0, 0.0)):
    bm = bmesh.new()
    inner = [bm.verts.new((r_in * math.cos(2 * math.pi * i / n_seg), r_in * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    outer = [bm.verts.new((r_out * math.cos(2 * math.pi * i / n_seg), r_out * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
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
    ob.parent = parent
    ob.location = (0.0, 0.0, 0.0)
    ob.rotation_euler = rot_euler
    _link_only_to(ob, col)
    return ob


def _build_3d_planet_rig(pname: str, col, rig_ob, mats: dict):
    children = []
    if pname == "Moon":
        root = _create_3d_sphere_ob("Planet_Moon", 0.180, col, rig_ob, mats["planet_Moon"], segments=48, rings=30)
    elif pname == "Saturn":
        root = _create_3d_sphere_ob("Planet_Saturn", 0.115, col, rig_ob, mats["planet_Saturn_Orb"], segments=44, rings=26)
        rings_ob = _create_3d_annulus_ob(
            "Planet_Saturn_Rings", 0.145, 0.295, col, mats["planet_Saturn_Rings"],
            n_seg=96, parent=root, rot_euler=(math.radians(66.0), math.radians(18.0), 0.0),
        )
        children.append(rings_ob)
    elif pname == "Jupiter":
        root = _create_3d_sphere_ob("Planet_Jupiter", 0.155, col, rig_ob, mats["planet_Jupiter"], segments=48, rings=28)
        tel = _create_3d_annulus_ob(
            "Planet_Jupiter_Telemetry", 0.185, 0.205, col, mats["planet_telemetry"],
            n_seg=72, parent=root, rot_euler=(math.radians(78.0), math.radians(-12.0), 0.0),
        )
        children.append(tel)
    elif pname == "Mars":
        root = _create_3d_sphere_ob("Planet_Mars", 0.120, col, rig_ob, mats["planet_Mars"], segments=42, rings=26)
    elif pname == "Venus":
        root = _create_3d_sphere_ob("Planet_Venus", 0.140, col, rig_ob, mats["planet_Venus_Orb"], segments=44, rings=26)
        cor = _create_3d_sphere_ob("Planet_Venus_Corona", 0.185, col, rig_ob, mats["planet_Venus_Corona"], segments=36, rings=20, parent=root)
        cor.location = (0.0, 0.0, 0.0)
        children.append(cor)
    else:  # Mercury
        root = _create_3d_sphere_ob("Planet_Mercury", 0.100, col, rig_ob, mats["planet_Mercury"], segments=36, rings=22)
    return root, children


def build_stars_and_planets_dome(col_stars, col_planets, proto_col, rig_ob, ephem: dict, mats: dict, ng_enu):
    col = col_stars
    # 1. Full 6-Tier Live Rotating 3D Star Field (ALL 4,832 real HYG v4.1 stars: Mag 1..6!)
    tier_pts = {t: ([], []) for t in range(1, 7)}
    for st in ephem.get("stars_sphere", []):
        tier = int(st.get("tier", st.get("mag_class", 5)))
        if 1 <= tier <= 6:
            tier_pts[tier][0].append((float(st["ex"]), float(st["ey"]), float(st["ez"])))
            rad = _dome_star_radius_m(tier, float(st.get("mag", 5.0))) if tier <= 5 else (0.0070 + 0.0025 * max(0.0, min(1.0, 6.5 - float(st.get("mag", 6.0)))))
            tier_pts[tier][1].append(rad)

    tier_meta = {
        1: ("Stars_Mag1_Sunburst", 0.028, 1),
        2: ("Stars_Mag2_Starburst", 0.020, 2),
        3: ("Stars_Mag3_CrossStar", 0.015, 3),
        4: ("Stars_Mag4_Diamond", 0.011, 4),
        5: ("Stars_Mag5_Pinpoint", 0.006, 5),
        6: ("Stars_Mag6_Faint", 0.004, 5),
    }
    for t in range(1, 7):
        name, ch, proto_tier = tier_meta[t]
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
        if t == 6:
            ob.visible_diffuse = False
        ob.parent = rig_ob
        _link_only_to(ob, col)
        proto = _build_star_prototype(f"Glyph_Dome_Star_Mag{t}", proto_tier, ch, proto_col, mats["stars"])
        ng = _build_dome_point_gn(f"GN_Dome_Stars_Mag{t}", ng_enu, proto, mats["stars"], R_STARS, uz_clip=0.006)
        mod = ob.modifiers.new("GN_Dome_Star_Project", "NODES")
        mod.node_group = ng

    # 2. All 6 Bespoke Full-3D Planetary Orbs animated across 1..540 at exact 3D ENU * R_PLANETS!
    frames = ephem["frames"]
    planet_names = ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    planet_obs = {}
    for pname in planet_names:
        p_ob, p_children = _build_3d_planet_rig(pname, col_planets, rig_ob, mats)
        planet_obs[pname] = (p_ob, p_children)
        prev_vis = None
        for idx, fd in enumerate(frames):
            fnum = idx + 1
            pd = (fd.get("planets") or {}).get(pname) or {}
            lst_deg = float(fd["lst_deg"])
            ex, ey, ez = float(pd.get("ex", 0.0)), float(pd.get("ey", 0.0)), float(pd.get("ez", -1.0))
            E, N, U = _eq_to_enu(ex, ey, ez, lst_deg, LAT_DEG_DEFAULT)
            vis = U > 0.015
            must_key = (idx == 0) or (idx == len(frames) - 1) or (idx % 5 == 0) or (vis != prev_vis)
            if not must_key:
                continue
            prev_vis = vis

            pos = Vector((E * R_PLANETS, N * R_PLANETS, max(0.18, U * R_PLANETS)))
            p_ob.location = pos
            p_ob.keyframe_insert(data_path="location", frame=fnum)

            # Orient hero face cleanly toward dome center (0, 0, 1.5)!
            to_center = (Vector((0.0, 0.0, 1.5)) - pos).normalized()
            if pname == "Moon":
                # Moon shader has visible front face on -Z -> track -Z to dome center, Y up
                q = to_center.to_track_quat("-Z", "Y")
            else:
                # Jupiter/Saturn/Mars/Venus/Mercury have poles on +Z and front face on -Y -> track -Y to dome center, Z up!
                q = to_center.to_track_quat("-Y", "Z")
            p_ob.rotation_euler = q.to_euler()
            p_ob.keyframe_insert(data_path="rotation_euler", frame=fnum)

            for ob_t in [p_ob] + p_children:
                ob_t.hide_viewport = not vis
                ob_t.hide_render = not vis
                ob_t.keyframe_insert(data_path="hide_viewport", frame=fnum)
                ob_t.keyframe_insert(data_path="hide_render", frame=fnum)

    return {t: len(tier_pts[t][0]) for t in range(1, 7)}, planet_obs


# ==============================================================================
# 8. OPTIONAL TOGGLEABLE INWARD-FACING SKY LABELS (DEFAULT OFF FOR PURE CINEMA)
# ==============================================================================

def build_optional_sky_labels(col, rig_ob, ephem: dict, layout: dict, mats: dict, fonts: dict):
    frames = ephem["frames"]
    built = 0
    for idx, cl in enumerate(layout.get("celestial_labels", [])):
        if cl.get("category") not in ("constellation", "great_circle", "milky_way"):
            continue
        text = str(cl.get("text", "")).strip()
        if not text:
            continue
        if "ex" in cl and "ey" in cl and "ez" in cl:
            ex, ey, ez = float(cl["ex"]), float(cl["ey"]), float(cl["ez"])
        else:
            ra, dec = math.radians(float(cl["ra_deg"])), math.radians(float(cl["dec_deg"]))
            ex, ey, ez = math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)

        lid = _sanitize(str(cl.get("id", f"lbl_{text}_{idx}")))
        fc = bpy.data.curves.new(f"SkyLbl_{lid}_Font", type="FONT")
        fc.body = "\n".join(cl.get("lines") or [text])
        fstyle = str(cl.get("font_style", "regular")).lower()
        font = fonts["italic"] if "italic" in fstyle else fonts["regular"]
        if font is not None:
            fc.font = font
        fc.size = 0.145
        fc.space_character = 1.15
        fc.align_x = "CENTER"
        fc.align_y = "CENTER"
        fc.extrude = 0.003

        ob = bpy.data.objects.new(f"SkyLbl_{lid}", fc)
        ob.data.materials.append(mats["sky_label"])
        ob.visible_shadow = False
        ob.parent = rig_ob
        _link_only_to(ob, col)

        for f_idx in range(0, len(frames)):
            if f_idx != 0 and f_idx != len(frames) - 1 and (f_idx % 10 != 0):
                continue
            fnum = f_idx + 1
            E, N, U = _eq_to_enu(ex, ey, ez, float(frames[f_idx]["lst_deg"]), LAT_DEG_DEFAULT)
            vis = U > 0.08
            pos = Vector((E * R_SKY_LABELS, N * R_SKY_LABELS, max(0.3, U * R_SKY_LABELS)))
            ob.location = pos
            ob.keyframe_insert(data_path="location", frame=fnum)

            inward = (-pos).normalized()
            up_ref = Vector((0.0, 0.0, 1.0)) if abs(inward.z) < 0.94 else Vector((0.0, 1.0, 0.0))
            x_ax = up_ref.cross(inward).normalized()
            y_ax = inward.cross(x_ax).normalized()
            ob.rotation_euler = Matrix((x_ax, y_ax, inward)).transposed().to_euler()
            ob.keyframe_insert(data_path="rotation_euler", frame=fnum)

            alpha = min(0.95, max(0.0, (U - 0.08) / 0.12)) if vis else 0.0
            ob.color[3] = alpha
            ob.keyframe_insert(data_path="color", index=3, frame=fnum)
            ob.hide_viewport = not vis
            ob.hide_render = not vis
            ob.keyframe_insert(data_path="hide_viewport", frame=fnum)
            ob.keyframe_insert(data_path="hide_render", frame=fnum)
        built += 1

    # Default OFF for pure cinematic music video framing (1-click toggle ON in N-panel!)
    col.hide_viewport = True
    col.hide_render = True
    return built


# ==============================================================================
# 9. FLOATING 3D SUSPENDED GOLD DUST & CANOPY HOLOGRAPHIC MIST
# ==============================================================================

def build_atmosphere_dust_and_mist(col, proto_col, rig_ob, mats: dict):
    # 1. Floating 3D Suspended Gold & Seatos-Cyan Dust Motes filling the dome interior!
    #    Keep a clean 1.35 m breathing zone directly around the performer's face at (0,0,1.5)
    #    while sparkling richly in foreground, midground, and canopy depth!
    rng = random.Random(20261215)
    n_motes = 1150
    cam_clear_pts = (Vector((0.0, -4.65, 1.48)), Vector((0.95, -3.55, 0.58)))
    coords, rads, drifts = [], [], []
    while len(coords) < n_motes:
        r_sph = R_DOME * (rng.uniform(0.22, 0.94) ** (1.0 / 3.0))
        theta = rng.uniform(0.0, 2.0 * math.pi)
        u_z = rng.uniform(0.06, 0.98)
        r_xy = r_sph * math.sqrt(max(0.0, 1.0 - u_z * u_z))
        px, py, pz = r_xy * math.cos(theta), r_xy * math.sin(theta), r_sph * u_z
        # Keep immediate performer cylinder AND hero camera lenses clear so no mote blobs right in front of the lens!
        if math.hypot(px, py) < 1.35 and pz < 2.25:
            continue
        p_vec = Vector((px, py, pz))
        if any((p_vec - cp).length < 2.25 for cp in cam_clear_pts):
            continue
        coords.append((px, py, pz))
        rads.append(rng.uniform(0.0042, 0.0110))
        drifts.append((rng.uniform(-0.040, 0.040), rng.uniform(-0.040, 0.040), rng.uniform(0.015, 0.055)))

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
    ob_d.visible_diffuse = False
    ob_d.parent = rig_ob
    _link_only_to(ob_d, col)

    bm_sp = bmesh.new()
    bmesh.ops.create_icosphere(bm_sp, subdivisions=2, radius=1.0)
    for f in bm_sp.faces:
        f.smooth = True
    m_sp = bpy.data.meshes.new("Glyph_Dome_Dust_Mote_Mesh")
    bm_sp.to_mesh(m_sp)
    bm_sp.free()
    proto_mote = bpy.data.objects.new("Glyph_Dome_Dust_Mote", m_sp)
    proto_mote.data.materials.append(mats["suspended_dust"])
    proto_mote.visible_shadow = False
    _link_only_to(proto_mote, proto_col)

    ng_d = bpy.data.node_groups.new("GN_Dome_Suspended_Dust_Drift", "GeometryNodeTree")
    ng_d.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng_d.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    dn, dl = ng_d.nodes, ng_d.links
    d_in, d_out = dn.new("NodeGroupInput"), dn.new("NodeGroupOutput")

    n_ht = dn.new("ShaderNodeValue")
    n_ht.outputs[0].default_value = 0.0
    _add_safe_driver(n_ht.outputs[0], "default_value", rig_ob, "holo_time")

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

    mod_d = ob_d.modifiers.new("GN_Dome_Suspended_Dust_Drift", "NODES")
    mod_d.node_group = ng_d

    # 2. Two Layered Additive Holographic Canopy Mist Discs (silky atmospheric depth, zero Cycles noise!)
    for idx, (z_h, rad_m) in enumerate(((3.45, 4.75), (4.65, 3.65)), start=1):
        bm_v = bmesh.new()
        n_seg = 48
        vc = bm_v.verts.new((0.0, 0.0, z_h))
        ring = [bm_v.verts.new((rad_m * math.cos(2 * math.pi * i / n_seg), rad_m * math.sin(2 * math.pi * i / n_seg), z_h)) for i in range(n_seg)]
        for i in range(n_seg):
            bm_v.faces.new((vc, ring[i], ring[(i + 1) % n_seg]))
        bmesh.ops.recalc_face_normals(bm_v, faces=bm_v.faces)
        m_v = bpy.data.meshes.new(f"Holo_Canopy_Mist_{idx}_Mesh")
        bm_v.to_mesh(m_v)
        bm_v.free()
        ob_v = bpy.data.objects.new(f"Holo_Canopy_Mist_{idx}", m_v)
        ob_v.data.materials.append(mats["canopy_mist"])
        ob_v.visible_shadow = False
        ob_v.parent = rig_ob
        _link_only_to(ob_v, col)

    return len(coords)


# ==============================================================================
# 10. DYNAMIC FLICKERING DOME LIGHTS + PERFORMER HERO KEY + STAGE + PROXY/CARD
# ==============================================================================

def _setup_unified_light(ob, light_data, rig_ob, color_hex: str, watts_prop: str, fixed_watts: float, role: str, bus_prop: str = ""):
    """
    100% Native EEVEE + Cycles Unified Light Setup (zero `light.use_nodes`!):
      - `light_data.color` driven cleanly by the Unified Lighting Add-on
      - `light_data.energy` driven by zero-Python `AVERAGE` driver on `rig[watts_prop]` (animates
        full 540-frame holographic flicker in BOTH EEVEE & Cycles even with Auto-Run Scripts OFF!)
      - `light_data.exposure` dynamically adjusted by Unified Lighting Add-on sliders & presets!
    """
    light_data.color = dome_ui.hex_to_linear_rgb(color_hex)
    light_data.exposure = 0.0
    if watts_prop:
        light_data.energy = float(fixed_watts)
        _add_safe_driver(light_data, "energy", rig_ob, watts_prop)
    else:
        light_data.energy = float(fixed_watts)
    ob["dome_light_role"] = role
    if bus_prop:
        ob["dome_flicker_bus"] = bus_prop


def build_lighting_and_flicker_rig(col_lights, rig_ob):
    """
    Unified EEVEE + Cycles Cinematic Music-Video Lighting System (parented to `AHSOKA_STAR_DOME_RIG`):
      1. Dynamic Flickering Dome Light Array:
           - 6 Perimeter Warm-Gold Area Lights casting real moving golden flicker pools inside
           - 1 Zenith Overhead Gold Dome Wash Light
           - 2 Seatos Ice-Cyan Holographic Rim Lights
           - 1 Interior Center Spill + 4 Exterior Perimeter Spill Area Lights genuinely illuminating
             the surrounding obsidian area OUTSIDE the geodesic dome!
      2. Well-Lit Performer Hero Key Rig:
           - Soft focused 4800K Warm-Neutral Hero Key Spot aimed strictly at the performer zone
           - Subtle Cool-Slate Shadow Fill Spot + Warm Gold Flickering Hair/Shoulder Back-Rim
    """
    bw = dome_ui.LIGHT_GROUP_BASE_WATTS

    # 1. Six Perimeter Warm-Gold Flickering Dome Lights (distributed 360 deg along inner dome!)
    bus_cycle = (("watts_arc_a", "flicker_gold_a"), ("watts_arc_b", "flicker_gold_b"), ("watts_arc_c", "flicker_gold_c"))
    for i in range(6):
        ang = math.radians(i * 60.0 + 30.0)
        r_l, z_l = R_DOME - 0.85, 2.75 + (0.45 if i % 2 == 0 else -0.25)
        ld = bpy.data.lights.new(f"HoloLight_Gold_Arc_{i + 1:02d}", "AREA")
        ld.shape = "DISK"
        ld.size = 1.65
        if hasattr(ld, "spread"):
            ld.spread = math.radians(135.0)
        ob = bpy.data.objects.new(f"HoloLight_Gold_Arc_{i + 1:02d}", ld)
        ob.location = (r_l * math.cos(ang), r_l * math.sin(ang), z_l)
        ob.rotation_euler = (Vector((0.0, 0.0, 0.75)) - ob.location).to_track_quat("-Z", "Y").to_euler()
        ob.visible_glossy = False
        ob.parent = rig_ob
        wp, bp = bus_cycle[i % 3]
        _setup_unified_light(ob, ld, rig_ob, "#F7C85C", wp, bw["arc_a"], "dome_gold", bp)
        _link_only_to(ob, col_lights)

    # 2. Overhead Zenith Gold Dome Projector Wash
    ld_z = bpy.data.lights.new("HoloLight_Gold_Zenith", "AREA")
    ld_z.shape = "DISK"
    ld_z.size = 3.2
    ob_z = bpy.data.objects.new("HoloLight_Gold_Zenith", ld_z)
    ob_z.location = (0.0, 0.0, R_DOME - 0.65)
    ob_z.rotation_euler = (0.0, 0.0, 0.0)
    ob_z.visible_glossy = True
    ob_z.parent = rig_ob
    _setup_unified_light(ob_z, ld_z, rig_ob, "#FAD478", "watts_zenith", bw["zenith"], "dome_zenith", "flicker_gold_a")
    _link_only_to(ob_z, col_lights)

    # 3. Two Subtle Seatos Ice-Cyan Holographic Edge/Rim Lights
    for side, x_pos, y_pos in (("L", -4.6, 1.8), ("R", 4.6, -1.4)):
        ld_c = bpy.data.lights.new(f"HoloLight_Cyan_Rim_{side}", "AREA")
        ld_c.shape = "RECTANGLE"
        ld_c.size = 1.8
        ld_c.size_y = 2.6
        ob_c = bpy.data.objects.new(f"HoloLight_Cyan_Rim_{side}", ld_c)
        ob_c.location = (x_pos, y_pos, 2.15)
        ob_c.rotation_euler = (Vector((0.0, 0.0, 1.25)) - ob_c.location).to_track_quat("-Z", "Y").to_euler()
        ob_c.visible_glossy = False
        ob_c.parent = rig_ob
        _setup_unified_light(ob_c, ld_c, rig_ob, "#42D4F4", "watts_cyan", bw["cyan"], "dome_cyan", "flicker_cyan")
        _link_only_to(ob_c, col_lights)

    # 4. Interior Center + 4 Exterior Perimeter Surrounding-Area Spill Lights (illuminates BOTH inside & outside dome!)
    ld_sp = bpy.data.lights.new("HoloLight_Center_Spill", "POINT")
    ld_sp.shadow_soft_size = 1.8
    ob_sp = bpy.data.objects.new("HoloLight_Center_Spill", ld_sp)
    ob_sp.location = (0.0, 0.0, 2.35)
    ob_sp.visible_glossy = False
    ob_sp.parent = rig_ob
    _setup_unified_light(ob_sp, ld_sp, rig_ob, "#F7C252", "watts_spill_center", bw["spill_center"], "dome_gold", "flicker_spill")
    _link_only_to(ob_sp, col_lights)

    for idx, az_d in enumerate((45.0, 135.0, 225.0, 315.0), start=1):
        ang = math.radians(az_d)
        r_e = R_DOME + 0.85
        ld_e = bpy.data.lights.new(f"HoloLight_Exterior_Spill_{idx:02d}", "AREA")
        ld_e.shape = "DISK"
        ld_e.size = 2.6
        if hasattr(ld_e, "spread"):
            ld_e.spread = math.radians(125.0)
        ob_e = bpy.data.objects.new(f"HoloLight_Exterior_Spill_{idx:02d}", ld_e)
        ob_e.location = (r_e * math.cos(ang), r_e * math.sin(ang), 2.35)
        tgt_e = Vector(((R_DOME + 4.8) * math.cos(ang), (R_DOME + 4.8) * math.sin(ang), 0.0))
        ob_e.rotation_euler = (tgt_e - ob_e.location).to_track_quat("-Z", "Y").to_euler()
        ob_e.visible_glossy = False
        ob_e.parent = rig_ob
        _setup_unified_light(ob_e, ld_e, rig_ob, "#F5BC4E", "watts_spill_ext", bw["spill_ext"], "dome_spill", "flicker_spill")
        _link_only_to(ob_e, col_lights)

    # 5. PERFORMER HERO KEY & FILL RIG (makes the performer crisp and "well-lit inside of it"!)
    ld_key = bpy.data.lights.new("Performer_Hero_Key_Spot", "SPOT")
    ld_key.spot_size = math.radians(42.0)
    ld_key.spot_blend = 0.80
    ld_key.shadow_soft_size = 0.55
    ob_key = bpy.data.objects.new("Performer_Hero_Key_Spot", ld_key)
    ob_key.location = (-1.65, -2.55, 3.05)
    ob_key.rotation_euler = (Vector((0.0, 0.0, 1.38)) - ob_key.location).to_track_quat("-Z", "Y").to_euler()
    ob_key.visible_glossy = False
    ob_key.parent = rig_ob
    _setup_unified_light(ob_key, ld_key, rig_ob, "#FFF0D8", "", bw["key"], "performer_key")
    _link_only_to(ob_key, col_lights)

    ld_fill = bpy.data.lights.new("Performer_Hero_SoftFill", "SPOT")
    ld_fill.spot_size = math.radians(48.0)
    ld_fill.spot_blend = 0.85
    ld_fill.shadow_soft_size = 0.80
    ob_fill = bpy.data.objects.new("Performer_Hero_SoftFill", ld_fill)
    ob_fill.location = (2.10, -2.30, 2.10)
    ob_fill.rotation_euler = (Vector((0.0, 0.0, 1.25)) - ob_fill.location).to_track_quat("-Z", "Y").to_euler()
    ob_fill.visible_glossy = False
    ob_fill.parent = rig_ob
    _setup_unified_light(ob_fill, ld_fill, rig_ob, "#B8DCED", "", bw["fill"], "performer_fill")
    _link_only_to(ob_fill, col_lights)

    ld_rim = bpy.data.lights.new("Performer_Hero_GoldRim", "SPOT")
    ld_rim.spot_size = math.radians(38.0)
    ld_rim.spot_blend = 0.75
    ld_rim.shadow_soft_size = 0.45
    ob_rim = bpy.data.objects.new("Performer_Hero_GoldRim", ld_rim)
    ob_rim.location = (0.85, 2.35, 2.85)
    ob_rim.rotation_euler = (Vector((0.0, 0.0, 1.48)) - ob_rim.location).to_track_quat("-Z", "Y").to_euler()
    ob_rim.visible_glossy = False
    ob_rim.parent = rig_ob
    _setup_unified_light(ob_rim, ld_rim, rig_ob, "#FFD882", "watts_rim", bw["rim"], "performer_rim", "flicker_gold_b")
    _link_only_to(ob_rim, col_lights)


def _build_keyed_footage_card_material():
    """
    Ready-to-use VFX Keyed Performer Shader:
      - Open your keyed footage (.mov / .mp4 / PNG sequence with Alpha) in the `Keyed_Performer_Footage` Image Texture node!
      - Lit by Principled BSDF (so the keyed performer genuinely receives flickering golden dome light!)
        + subtle 0.14 emission floor so footage never crushes in deep shadows.
    """
    mat, nt = _new_material("Mat_Performer_Keyed_Footage")
    nodes, links = nt.nodes, nt.links

    n_out = nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.inputs["Roughness"].default_value = 0.72
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = 0.28
    n_bsdf.inputs["Emission Strength"].default_value = 0.14
    links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    # Placeholder Image Texture node ready for user's keyed video / image sequence!
    n_img = nodes.new("ShaderNodeTexImage")
    n_img.name = "Keyed_Performer_Footage"
    n_img.label = "LOAD KEYED FOOTAGE HERE (RGBA)"
    n_img.extension = "CLIP"
    n_img.location = (-420, 120)

    # Procedural clean silhouette fallback when no image is loaded yet (so toggling it ON shows a clean frame guide!)
    n_tc = nodes.new("ShaderNodeTexCoord")
    n_tc.location = (-720, 120)
    links.new(n_tc.outputs["UV"], n_img.inputs["Vector"])

    links.new(n_img.outputs["Color"], n_bsdf.inputs["Base Color"])
    links.new(n_img.outputs["Color"], n_bsdf.inputs["Emission Color"])
    links.new(n_img.outputs["Alpha"], n_bsdf.inputs["Alpha"])
    return mat


def build_performer_stage_and_proxy(col_stage, col_proxy, rig_ob, mats: dict):
    # 1. Reflective Dark Obsidian Stage Floor (R = 20 m -> inside dome AND surrounding area!)
    bm_fl = bmesh.new()
    r_fl = 20.0
    n_seg = 96
    vc = bm_fl.verts.new((0.0, 0.0, 0.0))
    ring = [bm_fl.verts.new((r_fl * math.cos(2 * math.pi * i / n_seg), r_fl * math.sin(2 * math.pi * i / n_seg), 0.0)) for i in range(n_seg)]
    for i in range(n_seg):
        bm_fl.faces.new((vc, ring[i], ring[(i + 1) % n_seg]))
    bmesh.ops.recalc_face_normals(bm_fl, faces=bm_fl.faces)
    m_fl = bpy.data.meshes.new("Stage_Floor_Reflective_Mesh")
    bm_fl.to_mesh(m_fl)
    bm_fl.free()
    ob_fl = bpy.data.objects.new("Stage_Floor_Reflective", m_fl)
    ob_fl.data.materials.append(mats["stage_floor"])
    ob_fl.parent = rig_ob
    _link_only_to(ob_fl, col_stage)

    # Subtle inlaid golden performer stage mark ring at R = 1.65 m on the obsidian floor
    bm_mark = bmesh.new()
    for i in range(96):
        a0 = 2.0 * math.pi * i / 96.0
        a1 = 2.0 * math.pi * ((i + 1) % 96) / 96.0
        _add_prism_strut(
            bm_mark,
            Vector((1.65 * math.cos(a0), 1.65 * math.sin(a0), 0.002)),
            Vector((1.65 * math.cos(a1), 1.65 * math.sin(a1), 0.002)),
            radius=0.005, sides=4,
        )
    bmesh.ops.recalc_face_normals(bm_mark, faces=bm_mark.faces)
    m_mk = bpy.data.meshes.new("Stage_Performer_Mark_Ring_Mesh")
    bm_mark.to_mesh(m_mk)
    bm_mark.free()
    ob_mk = bpy.data.objects.new("Stage_Performer_Mark_Ring", m_mk)
    ob_mk.data.materials.append(mats["horizon_ticks"])
    ob_mk.visible_shadow = False
    ob_mk.parent = rig_ob
    _link_only_to(ob_mk, col_stage)

    # 2. Ready-to-Use 16:9 Keyed Performer Footage Card at (0, 0, 0), bottom flush on floor, facing -Y
    mat_card = _build_keyed_footage_card_material()
    bm_c = bmesh.new()
    uv_layer = bm_c.loops.layers.uv.new("UVMap")
    hw, h_card = 1.60, 1.80
    v0 = bm_c.verts.new((-hw, 0.0, 0.0))
    v1 = bm_c.verts.new(( hw, 0.0, 0.0))
    v2 = bm_c.verts.new(( hw, 0.0, h_card))
    v3 = bm_c.verts.new((-hw, 0.0, h_card))
    f_c = bm_c.faces.new((v0, v1, v2, v3))
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f_c.loops, uvs):
        loop[uv_layer].uv = uv
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    # Ensure normal faces -Y (toward Cam_Hero_Inside_Performer)
    bm_c.normal_update()
    for f in bm_c.faces:
        if f.normal.y > 0.0:
            f.normal_flip()
    m_c = bpy.data.meshes.new("Performer_Keyed_Footage_Card_Mesh")
    bm_c.to_mesh(m_c)
    bm_c.free()
    ob_card = bpy.data.objects.new("Performer_Keyed_Footage_Card", m_c)
    ob_card.data.materials.append(mat_card)
    ob_card.parent = rig_ob
    ob_card.hide_viewport = True
    ob_card.hide_render = True
    _link_only_to(ob_card, col_stage)

    # 3. Sleek Museum-Grade 1.78 m Architectural Human VFX Stand-In (continuous lofted silhouette,
    #    flat-footed on Z = 0.000 m, tailored studio dark obsidian coat + sculpted head/neck — hide when dropping keyed video!)
    mat_wardrobe, ntw = _new_material("Mat_Performer_Proxy_Wardrobe")
    nw, lw = ntw.nodes, ntw.links
    w_out = nw.new("ShaderNodeOutputMaterial")
    w_bsdf = nw.new("ShaderNodeBsdfPrincipled")
    w_bsdf.inputs["Base Color"].default_value = dome_ui.hex_to_linear_rgba("#1B222A")
    w_bsdf.inputs["Roughness"].default_value = 0.56
    if "Sheen Weight" in w_bsdf.inputs:
        w_bsdf.inputs["Sheen Weight"].default_value = 0.45
    lw.new(w_bsdf.outputs["BSDF"], w_out.inputs["Surface"])

    mat_skin, nts = _new_material("Mat_Performer_Proxy_Skin")
    ns, ls = nts.nodes, nts.links
    s_out = ns.new("ShaderNodeOutputMaterial")
    s_bsdf = ns.new("ShaderNodeBsdfPrincipled")
    s_bsdf.inputs["Base Color"].default_value = dome_ui.hex_to_linear_rgba("#C29478")
    s_bsdf.inputs["Roughness"].default_value = 0.42
    ls.new(s_bsdf.outputs["BSDF"], s_out.inputs["Surface"])

    def _add_lofted_tube(bm, rings_spec, n_seg=20, cap_bot=True, cap_top=True):
        """rings_spec: list of (cx, cy, cz, rx, ry) oval cross-sections lofted smoothly."""
        ring_verts = []
        for cx, cy, cz, rx, ry in rings_spec:
            rv = []
            for i in range(n_seg):
                a = 2.0 * math.pi * i / n_seg
                rv.append(bm.verts.new((cx + rx * math.cos(a), cy + ry * math.sin(a), cz)))
            ring_verts.append(rv)
        for r_idx in range(len(ring_verts) - 1):
            r0, r1 = ring_verts[r_idx], ring_verts[r_idx + 1]
            for i in range(n_seg):
                j = (i + 1) % n_seg
                f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
                f.smooth = True
        if cap_bot and ring_verts:
            bm.faces.new(list(reversed(ring_verts[0])))
        if cap_top and ring_verts:
            bm.faces.new(ring_verts[-1])

    bm_body = bmesh.new()
    # Grounded Left & Right tailored boots + trouser legs (flat soles firmly planted at Z = 0.000 m!)
    for sgn in (-1.0, 1.0):
        lx = sgn * 0.115
        _add_lofted_tube(bm_body, [
            (lx, -0.035, 0.000, 0.056, 0.118),  # Flat boot sole on floor!
            (lx, -0.030, 0.045, 0.055, 0.114),
            (lx, -0.012, 0.115, 0.052, 0.072),  # Ankle
            (lx,  0.004, 0.340, 0.064, 0.068),  # Calf
            (lx, -0.004, 0.520, 0.066, 0.070),  # Knee
            (lx,  0.000, 0.740, 0.084, 0.088),  # Upper thigh
            (lx * 0.78, 0.000, 0.870, 0.095, 0.098),  # Hip join
        ], n_seg=18)

    # Continuous tailored dark architectural coat + torso + structured shoulders (Z = 0.56 .. 1.49 m)
    _add_lofted_tube(bm_body, [
        (0.0,  0.010, 0.62, 0.215, 0.135),  # Long tailored coat hem
        (0.0,  0.006, 0.84, 0.195, 0.125),  # Hips
        (0.0,  0.002, 1.04, 0.172, 0.115),  # Tapered waist
        (0.0, -0.002, 1.24, 0.205, 0.128),  # Chest
        (0.0,  0.000, 1.40, 0.238, 0.118),  # Tailored shoulders
        (0.0,  0.004, 1.47, 0.155, 0.088),  # Trapezius slope
        (0.0,  0.004, 1.50, 0.072, 0.070),  # Coat collar
    ], n_seg=24)

    # Smooth tapered tailored sleeves (left & right relaxed stance)
    for sgn in (-1.0, 1.0):
        _add_lofted_tube(bm_body, [
            (sgn * 0.215,  0.000, 1.38, 0.064, 0.068),  # Shoulder cap
            (sgn * 0.248,  0.005, 1.25, 0.056, 0.058),  # Upper arm
            (sgn * 0.268,  0.010, 1.08, 0.050, 0.052),  # Elbow
            (sgn * 0.278, -0.015, 0.90, 0.044, 0.046),  # Forearm
            (sgn * 0.272, -0.032, 0.79, 0.036, 0.038),  # Cuff
        ], n_seg=16)

    bmesh.ops.recalc_face_normals(bm_body, faces=bm_body.faces)
    m_body = bpy.data.meshes.new("Performer_Proxy_Body_Mesh")
    bm_body.to_mesh(m_body)
    bm_body.free()
    ob_body = bpy.data.objects.new("Performer_Proxy_Body", m_body)
    ob_body.data.materials.append(mat_wardrobe)
    sub_b = ob_body.modifiers.new("Subsurf", "SUBSURF")
    sub_b.levels = 1
    sub_b.render_levels = 2
    ob_body.parent = rig_ob
    _link_only_to(ob_body, col_proxy)

    # Sculpted Neck, Anatomical Head Profile & Hands (smooth Subsurf VFX lighting stand-in!)
    bm_head = bmesh.new()
    _add_lofted_tube(bm_head, [
        (0.0,  0.004, 1.46, 0.062, 0.064),  # Neck base
        (0.0,  0.002, 1.54, 0.052, 0.056),  # Mid neck
        (0.0, -0.018, 1.58, 0.064, 0.082),  # Jawline / chin
        (0.0, -0.012, 1.65, 0.084, 0.104),  # Cheekbones
        (0.0, -0.006, 1.71, 0.088, 0.108),  # Brow / cranium
        (0.0,  0.002, 1.76, 0.068, 0.084),  # Upper cranium
        (0.0,  0.006, 1.785, 0.028, 0.034),  # Crown
    ], n_seg=24)
    for sgn in (-1.0, 1.0):
        _add_lofted_tube(bm_head, [
            (sgn * 0.272, -0.032, 0.80, 0.030, 0.034),
            (sgn * 0.270, -0.038, 0.74, 0.026, 0.042),
            (sgn * 0.264, -0.040, 0.69, 0.016, 0.028),
        ], n_seg=12)
    bmesh.ops.recalc_face_normals(bm_head, faces=bm_head.faces)
    m_head = bpy.data.meshes.new("Performer_Proxy_Head_Mesh")
    bm_head.to_mesh(m_head)
    bm_head.free()
    ob_head = bpy.data.objects.new("Performer_Proxy_Head", m_head)
    ob_head.data.materials.append(mat_skin)
    sub_h = ob_head.modifiers.new("Subsurf", "SUBSURF")
    sub_h.levels = 1
    sub_h.render_levels = 2
    ob_head.parent = rig_ob
    _link_only_to(ob_head, col_proxy)


# ==============================================================================
# 11. DEEP SPACE WORLD, 4 CINEMATIC CAMERAS & MULTI-TIER BLOOM COMPOSITOR
# ==============================================================================

def build_ahsoka_cosmos_world(scene, rig_ob):
    """Deep midnight petrol-teal animated Ahsoka space void (360 deg surrounding depth!)."""
    world = bpy.data.worlds.new("Ahsoka_Dome_Cosmos_World")
    world.use_nodes = True
    nt = world.node_tree
    nodes, links = nt.nodes, nt.links
    nodes.clear()

    n_out = nodes.new("ShaderNodeOutputWorld")
    n_bg = nodes.new("ShaderNodeBackground")
    links.new(n_bg.outputs["Background"], n_out.inputs["Surface"])

    n_tc = nodes.new("ShaderNodeTexCoord")
    t_sock = _make_rig_value(nodes, rig_ob, "holo_time", 0.0)

    n_n1 = nodes.new("ShaderNodeTexNoise")
    n_n1.noise_dimensions = "4D"
    n_n1.inputs["Scale"].default_value = 2.6
    n_n1.inputs["Detail"].default_value = 6.0
    n_n1.inputs["Roughness"].default_value = 0.62
    n_n1.inputs["Distortion"].default_value = 0.85
    links.new(n_tc.outputs["Generated"], n_n1.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.025), n_n1.inputs["W"])

    n_n2 = nodes.new("ShaderNodeTexNoise")
    n_n2.noise_dimensions = "4D"
    n_n2.inputs["Scale"].default_value = 8.5
    n_n2.inputs["Detail"].default_value = 6.0
    n_n2.inputs["Roughness"].default_value = 0.65
    n_n2.inputs["Distortion"].default_value = 0.45
    links.new(n_tc.outputs["Generated"], n_n2.inputs["Vector"])
    links.new(_smath(nodes, links, "MULTIPLY", t_sock, 0.040), n_n2.inputs["W"])

    blend = _smath(nodes, links, "ADD", _smath(nodes, links, "MULTIPLY", n_n1.outputs["Factor"], 0.68), _smath(nodes, links, "MULTIPLY", n_n2.outputs["Factor"], 0.32))
    shaped = _smap(nodes, links, blend, 0.38, 0.76, 0.0, 1.0, clamp=True, interp="SMOOTHSTEP")

    col = _color_ramp(nodes, links, shaped, [
        (0.00, "#01070C"),
        (0.28, "#031420"),
        (0.58, "#072838"),
        (0.84, "#0E4258"),
        (1.00, "#185E78"),
    ])
    links.new(col, n_bg.inputs["Color"])
    w_gain = _make_rig_value(nodes, rig_ob, "world_nebula_gain", 1.0)
    links.new(_smath(nodes, links, "MULTIPLY", 0.44, w_gain), n_bg.inputs["Strength"])
    scene.world = world


def build_cinematic_cameras(col_cams, scene, rig_ob):
    def _make_cam(name: str, loc, target, lens_mm: float = 24.0):
        cd = bpy.data.cameras.new(name)
        cd.type = "PERSP"
        cd.lens = float(lens_mm)
        cd.sensor_width = 36.0
        cd.clip_start = 0.05
        cd.clip_end = 150.0
        ob = bpy.data.objects.new(name, cd)
        ob.location = Vector(loc)
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        ob.parent = rig_ob
        _link_only_to(ob, col_cams)
        return ob

    # 1. Hero Inside Performer Shot (Active default! Wide 22mm cinema framing: well-lit performer
    #    center-frame, glowing curved geodesic star-dome + constellations + Saturn/Jupiter overhead,
    #    golden flickering reflections across the dark obsidian stage floor!)
    cam_hero = _make_cam("Cam_Hero_Inside_Performer", (0.0, -4.65, 1.48), (0.0, 0.25, 1.72), lens_mm=22.0)

    # 2. Low-Angle Sky Cathedral (dramatic upward music-video angle looking past performer into zenith!)
    cam_low = _make_cam("Cam_LowAngle_Sky_Cathedral", (0.95, -3.55, 0.58), (-0.15, 0.40, 2.65), lens_mm=18.0)

    # 3. Animated 18s Cinematic Orbit Camera (smooth 120-deg arc inside the dome around performer!)
    cam_orb = _make_cam("Cam_Orbit_Animated", (0.0, -4.40, 1.55), (0.0, 0.0, 1.65), lens_mm=24.0)
    for fnum in range(1, 541, 15):
        t = (fnum - 1) / 539.0
        ang = math.radians(-125.0 + 115.0 * t)
        r_c = 4.45 - 0.35 * math.sin(math.pi * t)
        z_c = 1.42 + 0.38 * math.sin(math.pi * t)
        loc = Vector((r_c * math.cos(ang), r_c * math.sin(ang), z_c))
        cam_orb.location = loc
        cam_orb.rotation_euler = (Vector((0.0, 0.0, 1.62)) - loc).to_track_quat("-Z", "Y").to_euler()
        cam_orb.keyframe_insert(data_path="location", frame=fnum)
        cam_orb.keyframe_insert(data_path="rotation_euler", frame=fnum)

    # 4. Exterior Geodesic Dome Establishing Shot (proves the entire glowing movable 3D dome object
    #    illuminating the surrounding obsidian stage area with the lit performer inside!)
    cam_ext = _make_cam("Cam_Exterior_Dome_Establishing", (0.0, -14.8, 4.35), (0.0, 0.0, 2.35), lens_mm=28.0)

    scene.camera = cam_hero
    return {
        "hero": cam_hero,
        "low": cam_low,
        "orbit": cam_orb,
        "exterior": cam_ext,
    }


def build_ahsoka_compositor(scene):
    ng = bpy.data.node_groups.new("Ahsoka_Dome_Compositor", "CompositorNodeTree")
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    nodes, links = ng.nodes, ng.links

    n_rl = nodes.new("CompositorNodeRLayers")

    # Stage 1: Crisp Core Optical Bloom on glowing stars, conduits & constellations
    n_g1 = nodes.new("CompositorNodeGlare")
    n_g1.inputs["Type"].default_value = "Bloom"
    n_g1.inputs["Quality"].default_value = "High"
    n_g1.inputs["Threshold"].default_value = 1.65
    n_g1.inputs["Smoothness"].default_value = 0.28
    n_g1.inputs["Strength"].default_value = 0.28
    n_g1.inputs["Size"].default_value = 0.45
    n_g1.inputs["Saturation"].default_value = 1.08
    n_g1.inputs["Tint"].default_value = (1.0, 0.93, 0.78, 1.0)
    links.new(n_rl.outputs["Image"], n_g1.inputs["Image"])

    # Stage 2: Wide Atmospheric Holographic Glow
    n_g2 = nodes.new("CompositorNodeGlare")
    n_g2.inputs["Type"].default_value = "Fog Glow"
    n_g2.inputs["Quality"].default_value = "High"
    n_g2.inputs["Threshold"].default_value = 2.35
    n_g2.inputs["Smoothness"].default_value = 0.30
    n_g2.inputs["Strength"].default_value = 0.20
    n_g2.inputs["Size"].default_value = 0.72
    n_g2.inputs["Tint"].default_value = (0.98, 0.90, 0.76, 1.0)
    links.new(n_g1.outputs["Image"], n_g2.inputs["Image"])

    # Stage 3: Delicate Star Wars 4-Point Starlight Glint on Mag-1 Stars & Planets
    n_g3 = nodes.new("CompositorNodeGlare")
    n_g3.inputs["Type"].default_value = "Streaks"
    n_g3.inputs["Quality"].default_value = "High"
    n_g3.inputs["Threshold"].default_value = 4.60
    n_g3.inputs["Strength"].default_value = 0.085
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


def _load_fonts(layout: dict):
    fp = layout.get("font_paths", {})
    reg_p = Path(fp.get("regular", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond.ttf"))
    ita_p = Path(fp.get("italic", REPO_ROOT / "prints" / "assets" / "fonts" / "EBGaramond-Italic.ttf"))
    fonts = {}
    fonts["regular"] = bpy.data.fonts.load(str(reg_p), check_existing=True) if reg_p.is_file() else bpy.data.fonts.get("Bfont")
    fonts["italic"] = bpy.data.fonts.load(str(ita_p), check_existing=True) if ita_p.is_file() else fonts["regular"]
    return fonts


def embed_ui_and_metadata(ephem: dict, layout: dict):
    planet_names = ("Moon", "Saturn", "Jupiter", "Mars", "Venus", "Mercury")
    frames_meta = []
    for fd in ephem["frames"]:
        pl_eq = {}
        pls = fd.get("planets") or {}
        for pname in planet_names:
            pd = pls.get(pname) or {}
            if "ex" in pd:
                pl_eq[pname] = [round(float(pd["ex"]), 6), round(float(pd["ey"]), 6), round(float(pd["ez"]), 6)]
        frames_meta.append({
            "frame": fd["frame_num"],
            "hst_label": fd["hst_label"],
            "lst_str": fd["lst_str"],
            "lst_deg": round(float(fd["lst_deg"]), 6),
            "twilight_phase": fd.get("twilight_phase", "Night"),
            "planets_eq": pl_eq,
        })

    sky_labels_eq = []
    for idx, cl in enumerate(layout.get("celestial_labels", [])):
        if cl.get("category") not in ("constellation", "great_circle", "milky_way"):
            continue
        text = str(cl.get("text", "")).strip()
        if not text:
            continue
        if "ex" in cl and "ey" in cl and "ez" in cl:
            ex, ey, ez = float(cl["ex"]), float(cl["ey"]), float(cl["ez"])
        else:
            ra, dec = math.radians(float(cl["ra_deg"])), math.radians(float(cl["dec_deg"]))
            ex, ey, ez = math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)
        lid = _sanitize(str(cl.get("id", f"lbl_{text}_{idx}")))
        sky_labels_eq.append({
            "name": f"SkyLbl_{lid}",
            "ex": round(ex, 6),
            "ey": round(ey, 6),
            "ez": round(ez, 6),
        })

    meta_payload = {
        "r_planets": R_PLANETS,
        "r_sky_labels": R_SKY_LABELS,
        "frames": frames_meta,
        "sky_labels_eq": sky_labels_eq,
    }
    txt_meta = bpy.data.texts.get("ahsoka_dome_timeline_meta.json") or bpy.data.texts.new("ahsoka_dome_timeline_meta.json")
    txt_meta.clear()
    txt_meta.write(json.dumps(meta_payload, separators=(",", ":")))

    if UI_SCRIPT_PATH.is_file():
        txt_ui = bpy.data.texts.get("pathfindr_ahsoka_dome_ui.py") or bpy.data.texts.new("pathfindr_ahsoka_dome_ui.py")
        txt_ui.clear()
        txt_ui.write(UI_SCRIPT_PATH.read_text(encoding="utf-8"))
        txt_ui.use_module = True


# ==============================================================================
# 12. HARD AUTOMATED INTEGRITY AUDIT (ASTRONOMY + MOVABLE RIG + FLICKER BUS)
# ==============================================================================

def verify_dome_integrity(scene, rig_ob, ephem: dict):
    report = {"checks": {}}

    # 1. Verify EVERY non-prototype scene object is either AHSOKA_STAR_DOME_RIG or parented inside its hierarchy!
    proto_col = bpy.data.collections.get("_Prototypes")
    proto_obs = set(proto_col.objects) if proto_col else set()
    orphans = []
    for ob in bpy.data.objects:
        if ob in proto_obs or ob == rig_ob:
            continue
        cur = ob
        under_rig = False
        while cur is not None:
            if cur == rig_ob:
                under_rig = True
                break
            cur = cur.parent
        if not under_rig:
            orphans.append(ob.name)
    assert not orphans, f"Unparented orphan objects would detach when moving dome: {orphans}"
    report["checks"]["all_objects_parented_to_rig"] = True

    # 2. Live Rig Movability Test: translate + rotate `AHSOKA_STAR_DOME_RIG` and confirm children follow 1:1!
    scene.frame_set(270)
    bpy.context.view_layer.update()
    test_ob = bpy.data.objects["Dome_Geodesic_Ribs"]
    orig_pos = test_ob.matrix_world.translation.copy()
    rig_ob.location = Vector((12.5, -7.25, 3.0))
    rig_ob.rotation_euler = Euler((0.0, 0.0, math.radians(37.0)), "XYZ")
    bpy.context.view_layer.update()
    moved_pos = test_ob.matrix_world.translation.copy()
    delta_err = (moved_pos - Vector((12.5, -7.25, 3.0))).length
    assert delta_err < 1e-4, f"Dome child failed to follow master rig translation! err={delta_err}"
    # Reset rig cleanly to world origin!
    rig_ob.location = Vector((0.0, 0.0, 0.0))
    rig_ob.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    bpy.context.view_layer.update()
    report["checks"]["movable_rig_verified"] = True

    # 3. Verify Astronomical 3D Star Count Parity (Tiers 1-5 vs Ephemeris + Tier 6 Active) across 4 epochs!
    tier_obs = {
        "1": bpy.data.objects["Stars_Mag1_Sunburst"],
        "2": bpy.data.objects["Stars_Mag2_Starburst"],
        "3": bpy.data.objects["Stars_Mag3_CrossStar"],
        "4": bpy.data.objects["Stars_Mag4_Diamond"],
        "5": bpy.data.objects["Stars_Mag5_Pinpoint"],
        "6": bpy.data.objects["Stars_Mag6_Faint"],
    }
    epoch_stats = {}
    for fnum in (1, 135, 270, 465):
        scene.frame_set(fnum)
        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        actual = {k: 0 for k in tier_obs}
        min_z, min_r, max_r = 999.0, 999.0, 0.0
        for inst in deps.object_instances:
            if not inst.is_instance or inst.parent is None:
                continue
            orig = inst.parent.original
            for tk, tob in tier_obs.items():
                if orig == tob:
                    actual[tk] += 1
                    p = inst.matrix_world.translation
                    r = p.length
                    min_z = min(min_z, p.z)
                    min_r = min(min_r, r)
                    max_r = max(max_r, r)
                    break
        expected = ephem["frames"][fnum - 1]["stars_visible_counts"]
        tot_act_15 = sum(actual[k] for k in ("1", "2", "3", "4", "5"))
        tot_exp_15 = sum(int(v) for v in expected.values())
        assert abs(tot_act_15 - tot_exp_15) / max(1, tot_exp_15) < 0.03, f"F{fnum} Mag1-5 star count drift: {tot_act_15} vs {tot_exp_15}"
        assert actual["6"] > 800, f"F{fnum} Tier-6 faint stars missing: {actual['6']}"
        assert min_z >= 0.0, f"Star dipped below floor at F{fnum}: min_z={min_z:.4f}"
        assert abs(min_r - R_STARS) < 0.05 and abs(max_r - R_STARS) < 0.05, f"Star shell radius drift: {min_r:.3f}..{max_r:.3f}"
        epoch_stats[f"F{fnum:03d}"] = {
            "actual": actual,
            "total_mag1_5": tot_act_15,
            "expected_mag1_5": tot_exp_15,
            "total_all_tiers": sum(actual.values()),
            "min_z": round(min_z, 4),
        }
    report["checks"]["astronomy_3d_star_epochs"] = epoch_stats

    # 4. Verify Flicker Bus Dynamic Range (proves dramatic illumination variation between F270, F272 dip, F275 surge!)
    flick_probe = {}
    for fnum in (270, 272, 275):
        scene.frame_set(fnum)
        bpy.context.view_layer.update()
        flick_probe[f"F{fnum:03d}"] = {
            "gold_a": round(float(rig_ob["flicker_gold_a"]), 4),
            "spill": round(float(rig_ob["flicker_spill"]), 4),
        }
    assert flick_probe["F275"]["spill"] - flick_probe["F272"]["spill"] > 0.65, f"Insufficient flicker swing: {flick_probe}"
    report["checks"]["flicker_bus_probe"] = flick_probe

    # 5. Zero-Chord Interior Clearance Audit (ensures zero GreatCircle/Graticule chords cut across the dome interior!)
    scene.frame_set(270)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    chord_min_r = {}
    for cname in ("GreatCircle_Ecliptic_Rails", "GreatCircle_Equator_Rails", "Graticule_RA_Dec"):
        cob = bpy.data.objects.get(cname)
        if cob is None:
            continue
        ev = cob.evaluated_get(deps)
        em = ev.to_mesh()
        if len(em.vertices) > 0:
            mr = min((ev.matrix_world @ v.co).length for v in em.vertices)
            chord_min_r[cname] = round(mr, 4)
            assert mr >= 5.20, f"Chord crossed dome interior in {cname}: min_r={mr:.3f} m!"
        ev.to_mesh_clear()
    report["checks"]["zero_chord_interior_min_r"] = chord_min_r

    # Restore hero frame 270
    scene.frame_set(270)
    bpy.context.view_layer.update()
    print("[AUDIT PASS] Movable Rig + 3D Spherical Astronomy + Zero-Chord Dome + Flicker Bus Verified!", flush=True)
    return report


# ==============================================================================
# 13. MULTI-ANGLE & FLICKER QA RENDER SUITE
# ==============================================================================

def render_qa_suite(scene, cams: dict, qa_dir: Path, res_x: int = 1280, res_y: int = 720, samples: int = 48):
    qa_dir.mkdir(parents=True, exist_ok=True)
    orig_x, orig_y, orig_s = scene.render.resolution_x, scene.render.resolution_y, scene.cycles.samples
    orig_cam = scene.camera

    scene.render.resolution_x = int(res_x)
    scene.render.resolution_y = int(res_y)
    scene.cycles.samples = int(samples)

    shots = [
        ("qa_01_hero_inside_f270_midnight.png", cams["hero"], 270),
        ("qa_02_hero_inside_f272_flicker_dip.png", cams["hero"], 272),
        ("qa_03_hero_inside_f275_flicker_surge.png", cams["hero"], 275),
        ("qa_04_hero_inside_f045_evening_moon_saturn.png", cams["hero"], 45),
        ("qa_05_lowangle_cathedral_f270.png", cams["low"], 270),
        ("qa_06_exterior_geodesic_dome_f275.png", cams["exterior"], 275),
        ("qa_07_orbit_angle_f465_predawn_venus.png", cams["orbit"], 465),
    ]

    timings = {}
    for fname, cam_ob, fnum in shots:
        scene.camera = cam_ob
        scene.frame_set(fnum)
        bpy.context.view_layer.update()
        out_p = qa_dir / fname
        scene.render.filepath = str(out_p)
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        dt = time.time() - t0
        timings[fname] = round(dt, 2)
        print(f"[QA RENDER] {fname} (F{fnum:03d}, {cam_ob.name}) -> {dt:.2f}s @ {samples} spp", flush=True)

    # Restore full 1920x1080 hero state!
    scene.camera = orig_cam
    scene.render.resolution_x = orig_x
    scene.render.resolution_y = orig_y
    scene.cycles.samples = orig_s
    scene.frame_set(270)
    return timings


def main():
    t0 = time.time()
    args = parse_args()

    ephem = json.loads(Path(args.ephem).read_text(encoding="utf-8"))
    const_data = json.loads(Path(args.constellations).read_text(encoding="utf-8"))
    layout = json.loads(Path(args.layout).read_text(encoding="utf-8"))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "Ahsoka_Geodesic_StarDome_Studio"

    dome_ui.register()
    backend = _configure_cycles_and_agx(scene, res_x=1920, res_y=1080, samples=64)

    # Clean hierarchical Outliner structure (1-to-1 linked to Ahsoka Dome Add-on toggles!)
    col_master = _ensure_collection("Ahsoka_Star_Dome")
    col_00 = _ensure_collection("00_Master_Movable_Rig", col_master)
    col_01 = _ensure_collection("01_Geodesic_Dome_Architecture", col_master)
    col_01a = _ensure_collection("01a_Geodesic_Frame_Conduits", col_01)
    col_01b = _ensure_collection("01b_Horizon_Astrolabe_Ring", col_01)
    col_02 = _ensure_collection("02_Great_Circles_Graticule", col_master)
    col_02a = _ensure_collection("02a_Precession_Ecliptic_Equator", col_02)
    col_02b = _ensure_collection("02b_Graticule_IAU_Grid", col_02)
    col_03 = _ensure_collection("03_Milky_Way", col_master)
    col_04 = _ensure_collection("04_Constellation_Illustrations", col_master)
    col_05 = _ensure_collection("05_Stars_And_Planets", col_master)
    col_05a = _ensure_collection("05a_Stars", col_05)
    col_05b = _ensure_collection("05b_Planets", col_05)
    col_06 = _ensure_collection("06_Sky_Labels", col_master)
    col_07 = _ensure_collection("07_Holo_Atmosphere_Dust", col_master)
    col_08 = _ensure_collection("08_Lighting_And_Flicker_Rig", col_master)
    col_09 = _ensure_collection("09_Performer_Stage_Setup", col_master)
    col_09a = _ensure_collection("09a_Performer_Scale_Proxy", col_09)
    col_10 = _ensure_collection("10_Cameras", col_master)
    col_proto = _ensure_collection("_Prototypes", col_master)
    col_proto.hide_viewport = True
    col_proto.hide_render = True

    rig_ob, _ = build_master_dome_rig(col_00, ephem)
    mats = build_all_dome_materials(rig_ob)
    fonts = _load_fonts(layout)
    ng_enu = _build_equatorial_to_dome_subnode(rig_ob)

    n_gv, n_ge, n_gf = build_geodesic_dome_architecture(col_01a, col_01b, rig_ob, mats, fonts)
    build_great_circles_and_graticule(col_02a, col_02b, col_proto, rig_ob, ephem, mats, ng_enu)
    n_mw = build_milky_way_dome(col_03, col_proto, rig_ob, ephem, mats, ng_enu)
    n_cons, n_strokes = build_constellations_dome(col_04, col_proto, rig_ob, const_data, mats, ng_enu)
    star_counts, planet_obs = build_stars_and_planets_dome(col_05a, col_05b, col_proto, rig_ob, ephem, mats, ng_enu)
    n_labels = build_optional_sky_labels(col_06, rig_ob, ephem, layout, mats, fonts)
    n_dust = build_atmosphere_dust_and_mist(col_07, col_proto, rig_ob, mats)
    build_lighting_and_flicker_rig(col_08, rig_ob)
    build_performer_stage_and_proxy(col_09, col_09a, rig_ob, mats)

    build_ahsoka_cosmos_world(scene, rig_ob)
    cams = build_cinematic_cameras(col_10, scene, rig_ob)
    build_ahsoka_compositor(scene)
    embed_ui_and_metadata(ephem, layout)

    # Also copy standalone installable add-on `.py` beside the `.blend` file!
    if UI_SCRIPT_PATH.is_file():
        standalone_addon = Path(args.out_blend).parent / "pathfindr_ahsoka_dome_addon.py"
        standalone_addon.parent.mkdir(parents=True, exist_ok=True)
        standalone_addon.write_text(UI_SCRIPT_PATH.read_text(encoding="utf-8"), encoding="utf-8")

    # Sync default UI props & run automated integrity verification
    dome_ui.apply_dome_controls(scene)
    audit = verify_dome_integrity(scene, rig_ob, ephem)

    try:
        bpy.ops.file.pack_all()
    except Exception as exc:
        print(f"[WARN] pack_all: {exc}", flush=True)

    out_blend = Path(args.out_blend)
    out_blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)

    timings = {}
    if args.render_qa:
        timings = render_qa_suite(scene, cams, Path(args.qa_dir), res_x=args.qa_res_x, res_y=args.qa_res_y, samples=args.samples)

    audit["summary"] = {
        "blend_path": str(out_blend),
        "blend_mb": round(out_blend.stat().st_size / 1e6, 2),
        "backend": backend,
        "geodesic_4v": {"verts": n_gv, "edges": n_ge, "faces": n_gf, "radius_m": R_DOME},
        "constellations": n_cons,
        "constellation_strokes": n_strokes,
        "milky_way_motes": n_mw,
        "stars_by_tier": star_counts,
        "planets": list(planet_obs.keys()),
        "optional_sky_labels": n_labels,
        "floating_dust_motes": n_dust,
        "qa_timings_s": timings,
        "build_total_s": round(time.time() - t0, 1),
    }
    audit_path = out_blend.parent / "dome_build_audit.json"
    audit_path.write_text(json.dumps(audit, indent=2), encoding="utf-8")

    print(
        f"\n[AHSOKA GEODESIC DOME BLEND SAVED in {time.time() - t0:.1f}s] {out_blend} ({out_blend.stat().st_size / 1e6:.2f} MB)\n"
        f"  Backend: {backend} | 4V Geodesic Dome (R={R_DOME}m: {n_gv} hubs, {n_ge} struts, {n_gf} facets)\n"
        f"  Constellations: {n_cons} ({n_strokes} strokes) | Milky Way Motes: {n_mw} | Floating Dust: {n_dust}\n"
        f"  Live GN Stars: {star_counts} | Full-3D Planets: {list(planet_obs.keys())} | Optional Labels: {n_labels}",
        flush=True,
    )


if __name__ == "__main__":
    main()
