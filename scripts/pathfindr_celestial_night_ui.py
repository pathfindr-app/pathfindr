"""
Pathfindr Celestial Night Studio — Live 540-Frame Animation HUD & Drip N-Panel (Blender 5.3)
============================================================================================
Auto-registers inside `maui_night_timelapse_2026_12_13.blend` (`use_module = True`).
Provides:
  1. Zero-jitter per-frame `frame_change_pre` HUD updater reading packed `maui_night_hud_540.json`:
       - 27 fixed tabular curved character slots for the arched rim clock
       - Live `STARS VISIBLE` 1st–5th magnitude counts
       - Live bottom-right `LST` & twilight phase colophon line
  2. Full 1-click Museum Style Presets (works across ALL 540 frames!):
       - `GILDED_OBSIDIAN_HERO` (Hero default: luminous 22k champagne gold on obsidian cotton rag,
                                 calibrated for BOTH straight-down overhead AND 3/4 raking glint!)
       - `ASA_SMITH_1850` (Classic warm charcoal & aged matte cream archival engraving)
       - `PRUSSIAN_INDIGO` (Deep observatory indigo & brushed antique silver)
       - `ANTIQUE_PARCHMENT` (Warm cotton rag vellum & iron-gall sepia ink)
  3. Live Relief Emboss, Foil Metallic/Roughness, Paper Grain, Layer Opacities,
     Synced Viewport+Render Layer Visibility Toggles, and Camera Switching!
"""

import json
import math
import bpy
from bpy.app.handlers import persistent
from mathutils import Vector

bl_info = {
    "name": "Pathfindr Celestial Night Studio",
    "author": "Pathfindr Studio",
    "version": (3, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar (N) > Celestial Drip",
    "description": "Live 18-second Maui Sunset-to-Sunrise 3D Relief Celestial Animation & Drip Controls.",
    "category": "3D View",
}


def srgb_to_linear_channel(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.strip().lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (
        srgb_to_linear_channel(r),
        srgb_to_linear_channel(g),
        srgb_to_linear_channel(b),
        float(alpha),
    )


# ==============================================================================
# STRICT MONOTONIC 3D RELIEF Z-STACK FOR RECESSED PLANISPHERE APERTURE
# ==============================================================================
# Sky objects live cleanly inside the recessed obsidian planisphere well (`Z = 0 .. Z_bezel`).
# `Paper_Aperture_Bezel` sits at `Z_bezel` with a circular window at `r = R_disc` (`0.1705 m`),
# seamlessly masking every rising/setting star, constellation, Milky Way dot & railroad bar!
# Outer frame furniture (double gold horizon ring, neatline, arched clock, legend, colophon)
# sits anchored flush on top of `Paper_Aperture_Bezel` (`Z_bezel`)!
SKY_LAYER_STACK = [
    ("graticule",        0.000028, "low",  0.000018),
    ("boundaries",       0.000028, "low",  0.000014),
    ("milky_way",        0.000042, "low",  0.000014),
    ("constellation_art",0.000056, "low",  0.000016),
    ("asterism",         0.000038, "low",  0.000014),
    ("gc_meridian_ko",   0.000004, "flat", 0.000014),
    ("gc_meridian",      0.000062, "low",  0.000012),
    ("gc_equator_ko",    0.000004, "flat", 0.000014),
    ("gc_equator",       0.000062, "low",  0.000012),
    ("gc_ecliptic_ko",   0.000004, "flat", 0.000014),
    ("gc_ecliptic",      0.000062, "low",  0.000012),
    ("star_knockouts",   0.000004, "flat", 0.000016),
    ("stars",            0.000145, "hero", 0.000012),
    ("planet_knockouts", 0.000004, "flat", 0.000016),
    ("planets",          0.000155, "hero", 0.000012),
    ("sky_text_ko",      0.000004, "flat", 0.000014),
    ("sky_typography",   0.000070, "font", 0.000012),
]


def compute_night_z_state(emboss: float) -> dict:
    """
    Guarantees strict Z monotonicity across ALL 17 sky layers + recessed aperture bezel + outer furniture
    for every `relief_emboss` in [0.0, 8.0]!
    """
    e = max(0.0, float(emboss))
    s_low = max(0.20, 0.18 + 0.22 * e)
    s_hero = max(0.22, 0.28 + 0.56 * e)
    font_ext = 0.000026 * max(0.20, 0.25 + 0.34 * e)
    font_bev = 0.000008 * min(1.8, max(0.15, 0.25 + 0.28 * e))

    state = {}
    z_cursor = 0.000005
    for key, local_h, grp, gap in SKY_LAYER_STACK:
        z_bot = z_cursor + gap
        if grp == "flat":
            z_scale, z_loc, actual_h = 1.0, z_bot, local_h
        elif grp == "low":
            z_scale, z_loc, actual_h = s_low, z_bot, local_h * s_low
        elif grp == "hero":
            z_scale, z_loc, actual_h = s_hero, z_bot, local_h * s_hero
        else:  # font
            z_scale = 1.0
            half_h = font_ext + font_bev
            z_loc = z_bot + half_h
            actual_h = 2.0 * half_h
        z_top = z_bot + actual_h
        state[key] = {
            "z_bot": z_bot,
            "z_loc": z_loc,
            "z_top": z_top,
            "z_scale": z_scale,
            "font_extrude": font_ext,
            "font_bevel": font_bev,
        }
        z_cursor = z_top

    # Recessed Planisphere Aperture Bezel sits cleanly ABOVE all moving sky layers!
    z_bezel = z_cursor + 0.000030
    state["aperture_bezel"] = {"z_bot": 0.0, "z_loc": z_bezel, "z_top": z_bezel, "z_scale": 1.0}

    # Outer furniture sits anchored flush ON TOP of `Paper_Aperture_Bezel`!
    z_rim = z_bezel + 0.000016
    state["neatline"] = {
        "z_bot": z_rim, "z_loc": z_rim, "z_top": z_rim + 0.000105 * s_hero, "z_scale": s_hero,
    }
    state["legend_stars"] = {
        "z_bot": z_rim + 0.000010, "z_loc": z_rim + 0.000010,
        "z_top": z_rim + 0.000010 + 0.000145 * s_hero, "z_scale": s_hero,
    }
    half_hf = font_ext + font_bev
    z_f = z_rim + 0.000015
    state["frame_typography"] = {
        "z_bot": z_f, "z_loc": z_f + half_hf, "z_top": z_f + 2.0 * half_hf,
        "z_scale": 1.0, "font_extrude": font_ext, "font_bevel": font_bev,
    }
    return state


PRESETS = {
    "GILDED_OBSIDIAN_HERO": {
        "label": "Gilded Obsidian 3D Hero",
        "paper_hex": "#111113",            # Deep velvet obsidian cotton rag
        "paper_mottle_hex": "#232226",     # Warm obsidian rag fiber tooth (bg_std ~2.4-2.9!)
        "paper_roughness": 0.93,
        "paper_specular": 0.13,
        "paper_grain": 0.78,
        "ink_primary_hex": "#f2cf78",      # Luminous 22k champagne gold (pops overhead AND 3/4!)
        "ink_greatcircle_hex": "#dfb962",  # Refined brushed gold railroad tracks
        "ink_art_hex": "#d4ae5a",          # Warm hammered champagne gold burin contours
        "ink_stipple_hex": "#dfba66",      # Gold dust Milky Way river
        "ink_graticule_hex": "#8a7342",    # Quiet antique bronze graticule
        "ink_boundaries_hex": "#705d36",   # Subdued bronze dashed IAU bounds
        "ink_asterism_hex": "#b8954c",
        "foil_metallic": 0.90,             # 0.90 satin gold catches overhead softbox AND raking gleams!
        "foil_roughness": 0.29,            # Rich satin brushed gold (never black overhead, gleaming in 3/4!)
        "relief_emboss": 2.65,             # Sculpted physical 3D relief visible in both macro & overhead!
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.90,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.55,
        "graticule_opacity": 0.70,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.85,
        "milky_way_density": 0.92,
        "raking_light_angle": 252.0,
        "raking_light_elevation": 26.0,
        "raking_light_intensity": 2.35,
        "overhead_softbox_intensity": 1.05,
        "rim_light_intensity": 1.45,
        "world_strength": 0.08,
    },
    "ASA_SMITH_1850": {
        "label": "1850 Asa Smith Archival",
        "paper_hex": "#161614",
        "paper_mottle_hex": "#35342f",
        "paper_roughness": 0.93,
        "paper_specular": 0.12,
        "paper_grain": 0.78,
        "ink_primary_hex": "#dfd5bd",
        "ink_greatcircle_hex": "#c8bea6",
        "ink_art_hex": "#b7ad96",
        "ink_stipple_hex": "#b5ac95",
        "ink_graticule_hex": "#797264",
        "ink_boundaries_hex": "#6a6458",
        "ink_asterism_hex": "#a89f8a",
        "foil_metallic": 0.0,
        "foil_roughness": 0.88,
        "relief_emboss": 0.35,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.80,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.65,
        "graticule_opacity": 0.80,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.78,
        "milky_way_density": 0.88,
        "raking_light_angle": 315.0,
        "raking_light_elevation": 52.0,
        "raking_light_intensity": 0.90,
        "overhead_softbox_intensity": 1.05,
        "rim_light_intensity": 0.15,
        "world_strength": 0.06,
    },
    "PRUSSIAN_INDIGO": {
        "label": "Prussian Indigo & Silver",
        "paper_hex": "#122032",
        "paper_mottle_hex": "#21364f",
        "paper_roughness": 0.91,
        "paper_specular": 0.14,
        "paper_grain": 0.68,
        "ink_primary_hex": "#e8e7e0",
        "ink_greatcircle_hex": "#d2d6dc",
        "ink_art_hex": "#c3c7ce",
        "ink_stipple_hex": "#cfd4da",
        "ink_graticule_hex": "#788ba1",
        "ink_boundaries_hex": "#65778c",
        "ink_asterism_hex": "#9facbd",
        "foil_metallic": 0.72,
        "foil_roughness": 0.30,
        "relief_emboss": 2.10,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.86,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.60,
        "graticule_opacity": 0.75,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.82,
        "milky_way_density": 0.90,
        "raking_light_angle": 255.0,
        "raking_light_elevation": 28.0,
        "raking_light_intensity": 1.90,
        "overhead_softbox_intensity": 0.95,
        "rim_light_intensity": 1.10,
        "world_strength": 0.07,
    },
    "ANTIQUE_PARCHMENT": {
        "label": "Antique Parchment & Sepia",
        "paper_hex": "#e2d7be",
        "paper_mottle_hex": "#efe6d2",
        "paper_roughness": 0.92,
        "paper_specular": 0.12,
        "paper_grain": 0.62,
        "ink_primary_hex": "#28211b",
        "ink_greatcircle_hex": "#382f26",
        "ink_art_hex": "#453a2e",
        "ink_stipple_hex": "#4d4135",
        "ink_graticule_hex": "#7a6d5c",
        "ink_boundaries_hex": "#8a7d6b",
        "ink_asterism_hex": "#665a4a",
        "foil_metallic": 0.0,
        "foil_roughness": 0.86,
        "relief_emboss": 0.65,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.84,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.65,
        "graticule_opacity": 0.80,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.78,
        "milky_way_density": 0.88,
        "raking_light_angle": 315.0,
        "raking_light_elevation": 46.0,
        "raking_light_intensity": 1.00,
        "overhead_softbox_intensity": 1.00,
        "rim_light_intensity": 0.18,
        "world_strength": 0.06,
    },
}


# ==============================================================================
# LIVE PER-FRAME HUD UPDATER (ZERO-JITTER 27-SLOT CLOCK + STARS VISIBLE + LST)
# ==============================================================================
_HUD_CACHE = None


def _load_hud_data():
    global _HUD_CACHE
    if _HUD_CACHE is not None:
        return _HUD_CACHE
    txt = bpy.data.texts.get("maui_night_hud_540.json")
    if txt is None:
        return None
    try:
        _HUD_CACHE = json.loads(txt.as_string())
    except Exception:
        _HUD_CACHE = None
    return _HUD_CACHE


def update_hud_for_frame(frame_num: int):
    """Update the 27 fixed tabular clock slots, STARS VISIBLE counts, and LST colophon line."""
    hud = _load_hud_data()
    if not hud:
        return
    frames = hud.get("frames") or []
    if not frames:
        return
    idx = max(0, min(len(frames) - 1, int(frame_num) - 1))
    fd = frames[idx]

    # 1. Update 27 fixed tabular arched clock slots (0.000 mm horizontal jitter!)
    clock_str = str(fd.get("clock_str", ""))
    n_slots = int(hud.get("n_clock_slots", 27))
    padded = clock_str.ljust(n_slots)[:n_slots]
    for s_idx in range(n_slots):
        ob = bpy.data.objects.get(f"Arched_Clock_Slot_{s_idx:02d}")
        if ob is not None and ob.type == "FONT":
            ch = padded[s_idx]
            if ob.data.body != ch:
                ob.data.body = ch

    # 2. Update live STARS VISIBLE 1st..5th counts
    counts = fd.get("star_counts") or {}
    for tier in range(1, 6):
        ob = bpy.data.objects.get(f"Legend_Row_{tier}_Count")
        if ob is not None and ob.type == "FONT":
            c_str = str(counts.get(str(tier), counts.get(tier, "")))
            if ob.data.body != c_str:
                ob.data.body = c_str

    # 3. Update live LST / phase colophon line
    lst_ob = bpy.data.objects.get("Colophon_Live_LST")
    if lst_ob is not None and lst_ob.type == "FONT":
        line = str(fd.get("col_lst_phase_str", fd.get("colophon_live_line", fd.get("lst_str", ""))))
        if line and lst_ob.data.body != line:
            lst_ob.data.body = line

    # 4. Update dynamic Moon phase percentage label (`MOON (22%)` at Sunset -> `MOON (23%)` later!)
    moon_lbl = bpy.data.objects.get("Lbl_Planet_Moon")
    if moon_lbl is not None and moon_lbl.type == "FONT":
        m_str = str(fd.get("moon_label", ""))
        if m_str and moon_lbl.data.body != m_str:
            moon_lbl.data.body = m_str


@persistent
def _on_frame_change_pre(scene, depsgraph=None):
    update_hud_for_frame(scene.frame_current)


def _set_gn_input(mod, socket_name: str, value) -> None:
    if mod is None or mod.node_group is None:
        return
    ng = mod.node_group
    sid = None
    for item in ng.interface.items_tree:
        if getattr(item, "item_type", None) == "SOCKET" and getattr(item, "in_out", None) == "INPUT":
            if item.name == socket_name:
                sid = item.identifier
                break
    if sid is None:
        return
    updated = False
    try:
        if hasattr(mod, "properties") and hasattr(mod.properties, "inputs") and sid in mod.properties.inputs:
            mod.properties.inputs[sid]["value"] = value
            updated = True
    except Exception:
        pass
    if not updated:
        try:
            mod[sid] = value
        except Exception:
            pass
    if mod.id_data is not None:
        mod.id_data.update_tag()


def _update_paper_material(mat, base_rgba, mottle_rgba, roughness: float, specular: float, grain: float):
    if mat is None or mat.node_tree is None:
        return
    nt = mat.node_tree
    n_mix = nt.nodes.get("Paper_Color_Mix")
    if n_mix is not None:
        n_mix.inputs[6].default_value = base_rgba
        n_mix.inputs[7].default_value = mottle_rgba
    n_grain = nt.nodes.get("Paper_Grain_Value")
    if n_grain is not None:
        n_grain.outputs[0].default_value = float(grain)
    n_bump = nt.nodes.get("Paper_Fiber_Bump")
    if n_bump is not None:
        n_bump.inputs["Strength"].default_value = float(grain) * 0.44
    n_bsdf = nt.nodes.get("Paper_BSDF") or nt.nodes.get("Principled BSDF")
    if n_bsdf is not None:
        n_bsdf.inputs["Roughness"].default_value = float(roughness)
        if "Specular IOR Level" in n_bsdf.inputs:
            n_bsdf.inputs["Specular IOR Level"].default_value = float(specular)


def _update_ink_material(mat, base_rgba, metallic: float, roughness: float, opacity: float = None, grain: float = 0.5):
    if mat is None or mat.node_tree is None:
        return
    nt = mat.node_tree
    n_col = nt.nodes.get("Ink_Base_Color")
    if n_col is not None:
        n_col.outputs[0].default_value = base_rgba
    if opacity is not None:
        n_alpha = nt.nodes.get("Ink_Alpha_Value")
        if n_alpha is not None:
            n_alpha.outputs[0].default_value = max(0.0, min(1.0, float(opacity)))
    n_grain = nt.nodes.get("Ink_Micro_Bump")
    if n_grain is not None:
        n_grain.inputs["Strength"].default_value = float(grain) * (0.14 if metallic < 0.5 else 0.08)
    n_bsdf = nt.nodes.get("Ink_BSDF") or nt.nodes.get("Principled BSDF")
    if n_bsdf is not None:
        n_bsdf.inputs["Metallic"].default_value = max(0.0, min(1.0, float(metallic)))
        n_bsdf.inputs["Roughness"].default_value = max(0.06, min(0.98, float(roughness)))
        if "Coat Weight" in n_bsdf.inputs:
            n_bsdf.inputs["Coat Weight"].default_value = 0.16 * max(0.0, min(1.0, float(metallic)))
            n_bsdf.inputs["Coat Roughness"].default_value = 0.18


def _set_col_visibility(col_name: str, visible: bool):
    col = bpy.data.collections.get(col_name)
    if col is not None:
        col.hide_viewport = not visible
        col.hide_render = not visible


def _set_obj_visibility(obj_name: str, visible: bool):
    ob = bpy.data.objects.get(obj_name)
    if ob is not None:
        ob.hide_viewport = not visible
        ob.hide_render = not visible


def apply_drip_controls(scene=None, state_override: dict = None):
    if scene is None:
        scene = bpy.context.scene
    props = getattr(scene, "celestial_drip", None)
    if state_override is not None:
        st = dict(state_override)
    elif props is not None:
        base = dict(PRESETS.get(props.preset, PRESETS["GILDED_OBSIDIAN_HERO"]))
        base.update({
            "preset": props.preset,
            "relief_emboss": float(props.relief_emboss),
            "foil_metallic": float(props.foil_metallic),
            "foil_roughness": float(props.foil_roughness),
            "constellation_opacity": float(props.constellation_opacity),
            "constellation_stroke_weight": float(props.constellation_stroke_weight),
            "asterism_opacity": float(props.asterism_opacity),
            "boundaries_opacity": float(props.boundaries_opacity),
            "graticule_opacity": float(props.graticule_opacity),
            "railroad_opacity": float(props.railroad_opacity),
            "milky_way_scale": float(props.milky_way_scale),
            "milky_way_density": float(props.milky_way_density),
            "paper_grain": float(props.paper_grain),
            "raking_light_angle": float(props.raking_light_angle),
            "raking_light_elevation": float(props.raking_light_elevation),
            "raking_light_intensity": float(props.raking_light_intensity),
        })
        st = base
    else:
        st = dict(PRESETS["GILDED_OBSIDIAN_HERO"])
        st["preset"] = "GILDED_OBSIDIAN_HERO"

    emboss = max(0.0, float(st.get("relief_emboss", 2.65)))
    metallic = max(0.0, min(1.0, float(st.get("foil_metallic", 0.90))))
    roughness = max(0.06, min(0.98, float(st.get("foil_roughness", 0.29))))
    const_op = max(0.0, min(1.0, float(st.get("constellation_opacity", 1.0))))
    const_wt = max(0.25, min(3.0, float(st.get("constellation_stroke_weight", 0.90))))
    aster_op = max(0.0, min(1.0, float(st.get("asterism_opacity", 0.0))))
    bnd_op = max(0.0, min(1.0, float(st.get("boundaries_opacity", 0.55))))
    grat_op = max(0.0, min(1.0, float(st.get("graticule_opacity", 0.70))))
    rr_op = max(0.0, min(1.0, float(st.get("railroad_opacity", 0.92))))
    mw_scale = max(0.0, min(3.0, float(st.get("milky_way_scale", 0.85))))
    mw_dens = max(0.0, min(1.0, float(st.get("milky_way_density", 0.92))))
    grain = max(0.0, min(1.0, float(st.get("paper_grain", 0.78))))

    # Sync DRIP_CONTROLS (NEVER overwrite animated `lst_deg`!)
    ctrl = bpy.data.objects.get("DRIP_CONTROLS")
    if ctrl is not None:
        for k, v in st.items():
            if k != "lst_deg" and isinstance(v, (int, float, str, bool)):
                ctrl[k] = v
        ctrl.update_tag()

    paper_rgba = hex_to_linear_rgba(st.get("paper_hex", "#111113"))
    mottle_rgba = hex_to_linear_rgba(st.get("paper_mottle_hex", "#232226"))
    ink_primary_rgba = hex_to_linear_rgba(st.get("ink_primary_hex", "#f2cf78"))
    ink_gc_rgba = hex_to_linear_rgba(st.get("ink_greatcircle_hex", "#dfb962"))
    ink_art_rgba = hex_to_linear_rgba(st.get("ink_art_hex", "#d4ae5a"))
    ink_stipple_rgba = hex_to_linear_rgba(st.get("ink_stipple_hex", "#dfba66"))
    ink_graticule_rgba = hex_to_linear_rgba(st.get("ink_graticule_hex", "#8a7342"))
    ink_boundaries_rgba = hex_to_linear_rgba(st.get("ink_boundaries_hex", "#705d36"))
    ink_asterism_rgba = hex_to_linear_rgba(st.get("ink_asterism_hex", "#b8954c"))

    for mname in ("Mat_Archival_Paper", "Mat_Knockout_Paper"):
        _update_paper_material(
            bpy.data.materials.get(mname),
            paper_rgba, mottle_rgba,
            roughness=float(st.get("paper_roughness", 0.93)),
            specular=float(st.get("paper_specular", 0.13)),
            grain=grain,
        )
    # Sync paper color/grain onto per-label fading knockout pads too (preserve keyframed Alpha!)
    for mat in bpy.data.materials:
        if mat.name.startswith("Mat_SkyKO_"):
            _update_paper_material(
                mat, paper_rgba, mottle_rgba,
                roughness=float(st.get("paper_roughness", 0.93)),
                specular=float(st.get("paper_specular", 0.13)),
                grain=grain,
            )

    _update_ink_material(bpy.data.materials.get("Mat_Ink_Stars_Frame"), ink_primary_rgba, metallic, roughness, 1.0, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_Typography"), ink_primary_rgba, metallic * 0.92, min(0.95, roughness + 0.04), 1.0, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_GreatCircles"), ink_gc_rgba, metallic * 0.90, min(0.95, roughness + 0.05), rr_op, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_ConstellationArt"), ink_art_rgba, metallic * 0.88, min(0.95, roughness + 0.07), const_op, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_MilkyWay"), ink_stipple_rgba, metallic * 0.85, min(0.95, roughness + 0.08), 1.0, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_Graticule"), ink_graticule_rgba, metallic * 0.65, min(0.96, roughness + 0.14), grat_op, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_Boundaries"), ink_boundaries_rgba, metallic * 0.60, min(0.96, roughness + 0.15), bnd_op, grain)
    _update_ink_material(bpy.data.materials.get("Mat_Ink_Asterism"), ink_asterism_rgba, metallic * 0.70, min(0.95, roughness + 0.10), aster_op, grain)

    # Also sync color/metallic/roughness onto per-label animated sky label materials (preserve their keyframed Alpha!)
    for mat in bpy.data.materials:
        if mat.name.startswith("Mat_SkyLbl_"):
            _update_ink_material(mat, ink_primary_rgba, metallic * 0.92, min(0.95, roughness + 0.04), opacity=None, grain=grain)

    # Strict monotonic Z-stack for sky + recessed aperture bezel + outer furniture
    z_state = compute_night_z_state(emboss)

    # Update shared GN parameters (burin stroke weight & emboss height)
    ng_curve = bpy.data.node_groups.get("GN_Celestial_Curve_Project")
    if ng_curve is not None:
        nw = ng_curve.nodes.get("GN_Stroke_Weight_Val")
        if nw is not None:
            nw.outputs[0].default_value = const_wt
        nz = ng_curve.nodes.get("GN_Emboss_Z_Val")
        if nz is not None:
            nz.outputs[0].default_value = z_state["constellation_art"]["z_scale"]

    # Update Milky Way GeoNodes
    mw_ob = bpy.data.objects.get("MilkyWay_Stipple_Cloud")
    if mw_ob is not None:
        mod = mw_ob.modifiers.get("GN_MilkyWay_Project")
        _set_gn_input(mod, "Point Scale", mw_scale)
        _set_gn_input(mod, "Density", mw_dens)
        _set_gn_input(mod, "Emboss Z Scale", z_state["milky_way"]["z_scale"])

    # Update Star Tier Point-Cloud GeoNodes emboss Z scale
    for sname in (
        "Stars_Mag1_Sunburst", "Stars_Mag2_Starburst", "Stars_Mag3_CrossStar",
        "Stars_Mag4_Diamond", "Stars_Mag5_Pinpoint",
    ):
        sob = bpy.data.objects.get(sname)
        if sob is not None:
            mod = sob.modifiers.get("GN_Star_Project")
            _set_gn_input(mod, "Emboss Z Scale", z_state["stars"]["z_scale"])

    # Update Plate Deboss on Aperture Bezel
    bezel_ob = bpy.data.objects.get("Paper_Aperture_Bezel")
    if bezel_ob is not None:
        mod = bezel_ob.modifiers.get("GN_Plate_Deboss")
        _set_gn_input(mod, "Deboss Depth", 0.00026 * max(0.30, min(2.0, emboss)))

    # Update every tagged object's Z location / scale (never clobber animated X/Y!)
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
                # Child knockout pad parented to sky label -> keep exact relative offset!
                ob.location.z = zs["z_loc"] - z_state[p_zk]["z_loc"]
            else:
                ob.location.z = zs["z_loc"]
        else:
            ob.location.z = zs["z_loc"]
        role = ob.get("celestial_layer_role", "")
        if role in ("planets", "legend_stars", "neatline", "gc_meridian"):
            ob.scale.z = zs["z_scale"]
        elif ob.type == "FONT":
            ob.data.extrude = zs["font_extrude"]
            ob.data.bevel_depth = zs["font_bevel"]

    # Synced viewport + render visibility toggles
    vis_art = (const_op > 0.005) and (bool(props.vis_constellations) if props is not None else True)
    _set_col_visibility("05_Constellation_Illustrations", vis_art)
    vis_ast = (aster_op > 0.005) and (bool(props.vis_asterisms) if props is not None else True)
    _set_col_visibility("06_Asterism_Trace_Lines", vis_ast)
    _set_obj_visibility("IAU_Constellation_Boundaries", (bnd_op > 0.005) and (bool(props.vis_boundaries) if props is not None else True))
    _set_obj_visibility("Graticule_RA_Dec", (grat_op > 0.005) and (bool(props.vis_graticule) if props is not None else True))
    vis_rr = (rr_op > 0.005) and (bool(props.vis_great_circles) if props is not None else True)
    for rname in (
        "GreatCircle_Meridian", "GreatCircle_Meridian_Knockout",
        "GreatCircle_Equator_Rails", "GreatCircle_Equator_Light", "GreatCircle_Equator_Knockout",
        "GreatCircle_Ecliptic_Rails", "GreatCircle_Ecliptic_Light", "GreatCircle_Ecliptic_Knockout",
    ):
        _set_obj_visibility(rname, vis_rr)
    vis_mw = (mw_scale > 0.001 and mw_dens > 0.001) and (bool(props.vis_milky_way) if props is not None else True)
    _set_col_visibility("04_Milky_Way_Stipple", vis_mw)
    if props is not None:
        _set_col_visibility("07_Engraved_Stars_Planets", bool(props.vis_stars))
        _set_col_visibility("08_Typography_Labels", bool(props.vis_labels))
        _set_col_visibility("02_Neatline_Frame_Furniture", bool(props.vis_neatline))

    # Update 3-Light Museum Gallery Rig (overhead reflection softbox + raking key + rim!)
    az = math.radians(float(st.get("raking_light_angle", 252.0)))
    el = math.radians(max(6.0, min(85.0, float(st.get("raking_light_elevation", 26.0)))))
    dist = 0.85
    kx, ky, kz = dist * math.sin(az) * math.cos(el), dist * math.cos(az) * math.cos(el), dist * math.sin(el)

    key_ob = bpy.data.objects.get("Light_Gallery_Raking_Key")
    if key_ob is not None and key_ob.type == "LIGHT":
        key_ob.location = (kx, ky, kz)
        key_ob.rotation_euler = (Vector((0, 0, 0)) - Vector((kx, ky, kz))).to_track_quat("-Z", "Y").to_euler()
        key_ob.data.energy = float(key_ob.get("base_energy", 4.2)) * float(st.get("raking_light_intensity", 2.35))

    soft_ob = bpy.data.objects.get("Light_Overhead_Softbox")
    if soft_ob is not None and soft_ob.type == "LIGHT":
        soft_ob.data.energy = float(soft_ob.get("base_energy", 10.5)) * float(st.get("overhead_softbox_intensity", 1.05))

    rim_ob = bpy.data.objects.get("Light_Foil_Rim")
    if rim_ob is not None and rim_ob.type == "LIGHT":
        raz = az + math.pi * 0.92
        rx = dist * math.sin(raz) * math.cos(math.radians(20.0))
        ry = dist * math.cos(raz) * math.cos(math.radians(20.0))
        rz = dist * math.sin(math.radians(20.0))
        rim_ob.location = (rx, ry, rz)
        rim_ob.rotation_euler = (Vector((0, 0, 0)) - Vector((rx, ry, rz))).to_track_quat("-Z", "Y").to_euler()
        rim_ob.data.energy = float(rim_ob.get("base_energy", 3.6)) * float(st.get("rim_light_intensity", 1.45))

    if scene.world and scene.world.node_tree:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg is not None:
            bg.inputs[1].default_value = float(st.get("world_strength", 0.08))

    try:
        if bpy.context.view_layer is not None:
            bpy.context.view_layer.update()
    except Exception:
        pass


def apply_preset(scene, preset_id: str):
    if preset_id not in PRESETS:
        preset_id = "GILDED_OBSIDIAN_HERO"
    p = PRESETS[preset_id]
    props = getattr(scene, "celestial_drip", None)
    if props is not None:
        props["_updating"] = True
        try:
            props.preset = preset_id
            props.relief_emboss = float(p["relief_emboss"])
            props.foil_metallic = float(p["foil_metallic"])
            props.foil_roughness = float(p["foil_roughness"])
            props.constellation_opacity = float(p["constellation_opacity"])
            props.constellation_stroke_weight = float(p["constellation_stroke_weight"])
            props.asterism_opacity = float(p["asterism_opacity"])
            props.boundaries_opacity = float(p["boundaries_opacity"])
            props.graticule_opacity = float(p["graticule_opacity"])
            props.railroad_opacity = float(p["railroad_opacity"])
            props.milky_way_scale = float(p["milky_way_scale"])
            props.milky_way_density = float(p["milky_way_density"])
            props.paper_grain = float(p["paper_grain"])
            props.raking_light_angle = float(p["raking_light_angle"])
            props.raking_light_elevation = float(p["raking_light_elevation"])
            props.raking_light_intensity = float(p["raking_light_intensity"])
            props.vis_asterisms = (float(p["asterism_opacity"]) > 0.005)
            props.vis_constellations = True
            props.vis_milky_way = True
            props.vis_great_circles = True
            props.vis_graticule = True
            props.vis_boundaries = True
            props.vis_stars = True
            props.vis_labels = True
            props.vis_neatline = True
        finally:
            props["_updating"] = False
    st = dict(p)
    st["preset"] = preset_id
    apply_drip_controls(scene, state_override=st)


def _on_prop_update(self, context):
    if not self.get("_updating", False):
        apply_drip_controls(context.scene)


def _on_asterism_vis_update(self, context):
    if self.get("_updating", False):
        return
    if self.vis_asterisms and self.asterism_opacity < 0.05:
        self["_updating"] = True
        try:
            self.asterism_opacity = 0.45
        finally:
            self["_updating"] = False
    apply_drip_controls(context.scene)


def _on_preset_update(self, context):
    if not self.get("_updating", False):
        apply_preset(context.scene, self.preset)


class CelestialNightDripProperties(bpy.types.PropertyGroup):
    preset: bpy.props.EnumProperty(
        name="Style Preset",
        items=[
            ("GILDED_OBSIDIAN_HERO", "Gilded Obsidian 3D Hero", "Luminous 22k champagne gold relief on obsidian cotton rag"),
            ("ASA_SMITH_1850", "1850 Asa Smith Archival", "Warm charcoal cotton rag & aged matte cream ink"),
            ("PRUSSIAN_INDIGO", "Prussian Indigo & Silver", "Deep observatory indigo & brushed antique silver"),
            ("ANTIQUE_PARCHMENT", "Antique Parchment & Sepia", "Warm cotton rag vellum & iron-gall sepia ink"),
        ],
        default="GILDED_OBSIDIAN_HERO",
        update=_on_preset_update,
    )
    relief_emboss: bpy.props.FloatProperty(name="Relief Emboss", default=2.65, min=0.0, max=8.0, soft_max=5.0, update=_on_prop_update)
    foil_metallic: bpy.props.FloatProperty(name="Foil Metallic", default=0.90, min=0.0, max=1.0, update=_on_prop_update)
    foil_roughness: bpy.props.FloatProperty(name="Foil Roughness", default=0.29, min=0.08, max=0.96, update=_on_prop_update)
    constellation_opacity: bpy.props.FloatProperty(name="Constellation Art", default=1.0, min=0.0, max=1.0, update=_on_prop_update)
    constellation_stroke_weight: bpy.props.FloatProperty(name="Art Burin Weight", default=0.90, min=0.35, max=2.4, update=_on_prop_update)
    asterism_opacity: bpy.props.FloatProperty(name="Asterism Traces", default=0.0, min=0.0, max=1.0, update=_on_prop_update)
    boundaries_opacity: bpy.props.FloatProperty(name="IAU Boundaries", default=0.55, min=0.0, max=1.0, update=_on_prop_update)
    graticule_opacity: bpy.props.FloatProperty(name="Graticule Hairlines", default=0.70, min=0.0, max=1.0, update=_on_prop_update)
    railroad_opacity: bpy.props.FloatProperty(name="Great Circles", default=0.92, min=0.0, max=1.0, update=_on_prop_update)
    milky_way_scale: bpy.props.FloatProperty(name="Milky Way Stipple", default=0.85, min=0.0, max=2.5, update=_on_prop_update)
    milky_way_density: bpy.props.FloatProperty(name="Milky Way Density", default=0.92, min=0.0, max=1.0, update=_on_prop_update)
    paper_grain: bpy.props.FloatProperty(name="Paper Grain & Mottle", default=0.78, min=0.0, max=1.0, update=_on_prop_update)
    raking_light_angle: bpy.props.FloatProperty(name="Raking Light Angle", default=252.0, min=0.0, max=360.0, update=_on_prop_update)
    raking_light_elevation: bpy.props.FloatProperty(name="Raking Elevation", default=26.0, min=8.0, max=82.0, update=_on_prop_update)
    raking_light_intensity: bpy.props.FloatProperty(name="Raking Intensity", default=2.35, min=0.1, max=4.5, update=_on_prop_update)

    vis_milky_way: bpy.props.BoolProperty(name="Milky Way Stipple", default=True, update=_on_prop_update)
    vis_constellations: bpy.props.BoolProperty(name="Constellation Art", default=True, update=_on_prop_update)
    vis_asterisms: bpy.props.BoolProperty(name="Asterism Trace Lines", default=False, update=_on_asterism_vis_update)
    vis_great_circles: bpy.props.BoolProperty(name="Great Circles (Railroad)", default=True, update=_on_prop_update)
    vis_graticule: bpy.props.BoolProperty(name="RA/Dec Graticule", default=True, update=_on_prop_update)
    vis_boundaries: bpy.props.BoolProperty(name="IAU Dashed Boundaries", default=True, update=_on_prop_update)
    vis_stars: bpy.props.BoolProperty(name="Stars & Planets", default=True, update=_on_prop_update)
    vis_labels: bpy.props.BoolProperty(name="Typography Labels", default=True, update=_on_prop_update)
    vis_neatline: bpy.props.BoolProperty(name="Neatline & Legend", default=True, update=_on_prop_update)


class CELESTIAL_OT_apply_preset(bpy.types.Operator):
    bl_idname = "celestial.apply_preset"
    bl_label = "Apply Style Preset"
    preset_id: bpy.props.StringProperty(default="GILDED_OBSIDIAN_HERO")

    def execute(self, context):
        apply_preset(context.scene, self.preset_id)
        return {"FINISHED"}


class CELESTIAL_OT_switch_camera(bpy.types.Operator):
    bl_idname = "celestial.switch_camera"
    bl_label = "Switch Camera"
    cam_name: bpy.props.StringProperty(default="Cam_Anim_Hero")

    def execute(self, context):
        cam_ob = bpy.data.objects.get(self.cam_name)
        if cam_ob is not None and cam_ob.type == "CAMERA":
            context.scene.camera = cam_ob
            if self.cam_name == "Cam_Anim_Hero":
                context.scene.render.resolution_x = 1080
                context.scene.render.resolution_y = 1350
            elif self.cam_name == "Cam_Print_Front":
                context.scene.render.resolution_x = 2400
                context.scene.render.resolution_y = 3000
            else:
                context.scene.render.resolution_x = 1600
                context.scene.render.resolution_y = 1200
        return {"FINISHED"}


class CELESTIAL_PT_drip_studio(bpy.types.Panel):
    bl_label = "Pathfindr Celestial Night Studio"
    bl_idname = "CELESTIAL_PT_drip_studio"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Celestial Drip"

    def draw(self, context):
        layout = self.layout
        props = context.scene.celestial_drip

        box = layout.box()
        box.label(text="1-Click Animation Style Presets", icon="MATERIAL")
        box.prop(props, "preset", text="")
        row = box.row(align=True)
        op1 = row.operator("celestial.apply_preset", text="Gold Foil 3D")
        op1.preset_id = "GILDED_OBSIDIAN_HERO"
        op2 = row.operator("celestial.apply_preset", text="1850 Archival")
        op2.preset_id = "ASA_SMITH_1850"
        row2 = box.row(align=True)
        op3 = row2.operator("celestial.apply_preset", text="Indigo Silver")
        op3.preset_id = "PRUSSIAN_INDIGO"
        op4 = row2.operator("celestial.apply_preset", text="Parchment")
        op4.preset_id = "ANTIQUE_PARCHMENT"

        box2 = layout.box()
        box2.label(text="Physical 3D Relief & Foil", icon="MOD_SOLIDIFY")
        box2.prop(props, "relief_emboss", slider=True)
        box2.prop(props, "foil_metallic", slider=True)
        box2.prop(props, "foil_roughness", slider=True)
        box2.prop(props, "paper_grain", slider=True)

        box3 = layout.box()
        box3.label(text="Celestial Engraving Layers", icon="OUTLINER_OB_CURVE")
        box3.prop(props, "constellation_opacity", slider=True)
        box3.prop(props, "constellation_stroke_weight", slider=True)
        box3.prop(props, "asterism_opacity", slider=True)
        box3.prop(props, "boundaries_opacity", slider=True)
        box3.prop(props, "graticule_opacity", slider=True)
        box3.prop(props, "railroad_opacity", slider=True)
        box3.prop(props, "milky_way_scale", slider=True)
        box3.prop(props, "milky_way_density", slider=True)

        box4 = layout.box()
        box4.label(text="Museum Gallery Lighting", icon="LIGHT_AREA")
        box4.prop(props, "raking_light_angle", slider=True)
        box4.prop(props, "raking_light_elevation", slider=True)
        box4.prop(props, "raking_light_intensity", slider=True)

        box5 = layout.box()
        box5.label(text="Cameras", icon="CAMERA_DATA")
        c0 = box5.operator("celestial.switch_camera", text="18s Hero Animation Cam (4:5)")
        c0.cam_name = "Cam_Anim_Hero"
        rowc = box5.row(align=True)
        c1 = rowc.operator("celestial.switch_camera", text="Static Ortho Print")
        c1.cam_name = "Cam_Print_Front"
        c2 = rowc.operator("celestial.switch_camera", text="3/4 Macro")
        c2.cam_name = "Cam_Drip_Macro_3Q"

        box6 = layout.box()
        box6.label(text="Layer Visibility (Viewport + F12)", icon="OUTLINER_COLLECTION")
        for attr in (
            "vis_milky_way", "vis_constellations", "vis_asterisms",
            "vis_great_circles", "vis_graticule", "vis_boundaries",
            "vis_stars", "vis_labels", "vis_neatline",
        ):
            box6.prop(props, attr)


_CLASSES = (
    CelestialNightDripProperties,
    CELESTIAL_OT_apply_preset,
    CELESTIAL_OT_switch_camera,
    CELESTIAL_PT_drip_studio,
)


def register():
    for cls in _CLASSES:
        try:
            bpy.utils.register_class(cls)
        except ValueError:
            pass
    bpy.types.Scene.celestial_drip = bpy.props.PointerProperty(type=CelestialNightDripProperties)
    # Register per-frame HUD handler cleanly (idempotent)
    if _on_frame_change_pre not in bpy.app.handlers.frame_change_pre:
        bpy.app.handlers.frame_change_pre.append(_on_frame_change_pre)


def unregister():
    if _on_frame_change_pre in bpy.app.handlers.frame_change_pre:
        bpy.app.handlers.frame_change_pre.remove(_on_frame_change_pre)
    if hasattr(bpy.types.Scene, "celestial_drip"):
        del bpy.types.Scene.celestial_drip
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


if __name__ == "__main__":
    register()
