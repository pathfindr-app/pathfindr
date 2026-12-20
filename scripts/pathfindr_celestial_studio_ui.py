"""
Pathfindr Celestial Studio — Live Blender 5.3 N-Panel & Drip-Out Controller
===========================================================================
Auto-registers inside `maui_heavens_2026_12_13.blend` (Text datablock `use_module=True`)
and can also be imported headlessly by `scripts/build_celestial_heavens_blend.py`.

Upgrades (QA Tier 3 Hard-Veto Resolution):
  - B7: Calls `mod.id_data.update_tag()` + `view_layer.update()` on every GeoNodes edit
  - T2-B2: Strict cumulative monotonic Z-stack solver `compute_layer_z_state(emboss)`
           guaranteeing zero coplanar Z-fighting & zero Z-inversion for ALL emboss in [0, 8]
  - T2-B3: Synced Viewport + Cycles Render visibility checkboxes (+ auto-bump asterism alpha)
  - M6: True Principled BSDF Alpha transparency (no opaque paper-color tube blending)
  - T2-M1: Synced with zero-Python native Blender Single-Property Drivers on `DRIP_CONTROLS`
  - T2-M4: Clean `GILDED_OBSIDIAN` default (`asterism_opacity = 0.0`) & tactile obsidian tooth
  - m4: Dedicated live controls for IAU Boundaries, Graticule Hairlines & Railroad Opacity
"""

import math
import bpy
from mathutils import Vector

bl_info = {
    "name": "Pathfindr Celestial Studio",
    "author": "Pathfindr Studio",
    "version": (2, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar (N) > Celestial Drip",
    "description": "Live museum-grade celestial engraving & gold-foil relief controls.",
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
# STRICT CUMULATIVE MONOTONIC Z-STACK (ZERO COPLANAR Z-FIGHTING & ZERO INVERSION)
# ==============================================================================
# Ordered strictly bottom -> top:
#   (z_key, local_height_at_scale1_m, scale_group, gap_m)
#   scale_group:
#     "flat"  -> shadowless 0-thickness knockout sheet (always z_scale = 1.0)
#     "low"   -> finely embossed linework/stipple/railroads (s_low = max(0.18, 0.16 + 0.18 * emboss))
#     "hero"  -> sculpted 3D stars, planets, neatline, legend stars (s_hero = max(0.20, 0.25 + 0.52 * emboss))
#     "font"  -> Blender FontCurve (extrude extends symmetrically [-e-b, +e+b] around location.z!)
LAYER_STACK_SPEC = [
    ("graticule",        0.000030, "low",  0.000020),
    ("boundaries",       0.000030, "low",  0.000014),
    ("milky_way",        0.000045, "low",  0.000014),
    ("constellation_art",0.000056, "low",  0.000016),
    ("asterism",         0.000040, "low",  0.000014),
    # Strictly staggered Great Circles: Meridian < Equator < Ecliptic (ZERO coplanar crossings!)
    ("gc_meridian_ko",   0.000004, "flat", 0.000014),
    ("gc_meridian",      0.000068, "low",  0.000012),
    ("gc_equator_ko",    0.000004, "flat", 0.000014),
    ("gc_equator",       0.000068, "low",  0.000012),
    ("gc_ecliptic_ko",   0.000004, "flat", 0.000014),
    ("gc_ecliptic",      0.000068, "low",  0.000012),
    # Star knockouts strictly ABOVE all 3 Great Circles!
    ("star_knockouts",   0.000004, "flat", 0.000016),
    ("stars",            0.000150, "hero", 0.000012),
    # Dedicated Moon & Saturn dark-disc knockouts strictly ABOVE Stars_Mag1..5!
    ("planet_knockouts", 0.000004, "flat", 0.000016),
    ("planets",          0.000160, "hero", 0.000012),
    # Frame furniture (sits outside sky disc, still strictly monotonic!)
    ("neatline",         0.000100, "hero", 0.000014),
    ("legend_stars",     0.000150, "hero", 0.000012),
    # Shadowless micro-knockout pads under sky labels, strictly below typography!
    ("text_knockouts",   0.000004, "flat", 0.000016),
    ("typography",       0.000084, "font", 0.000014),
]


def compute_layer_z_state(emboss: float) -> dict:
    """
    Compute exact guaranteed-monotonic world Z bottom, location Z, Z scale, and top
    for EVERY layer at any `relief_emboss` in [0.0, 8.0].
    Mathematically guarantees: bottom(layer_i) >= top(layer_{i-1}) + gap_m!
    """
    e = max(0.0, float(emboss))
    s_low = max(0.18, 0.16 + 0.18 * e)
    s_hero = max(0.20, 0.25 + 0.52 * e)
    # FontCurve extrude + bevel extends BOTH down and up symmetrically by half_h
    font_ext = 0.000028 * max(0.18, 0.22 + 0.36 * e)
    font_bev = 0.000008 * min(1.8, max(0.15, 0.25 + 0.30 * e))

    state = {}
    z_cursor = 0.000005  # Paper surface is strictly at Z = 0.0
    for key, local_h, grp, gap in LAYER_STACK_SPEC:
        z_bot = z_cursor + gap
        if grp == "flat":
            z_scale = 1.0
            z_loc = z_bot
            actual_h = local_h
        elif grp == "low":
            z_scale = s_low
            z_loc = z_bot
            actual_h = local_h * z_scale
        elif grp == "hero":
            z_scale = s_hero
            z_loc = z_bot
            actual_h = local_h * z_scale
        else:  # "font"
            z_scale = 1.0
            half_h = font_ext + font_bev
            # Shift location.z up by half_h so the font's bottom face sits strictly at z_bot!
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
    return state


PRESETS = {
    "ASA_SMITH_1850": {
        "label": "1850 Asa Smith Archival",
        "paper_hex": "#161614",            # Deep cotton-rag tooth valley charcoal
        "paper_mottle_hex": "#35342f",     # Warm rag fiber highlight -> exact Muir mean ~RGB 37-39, bg_std ~2.6!
        "paper_roughness": 0.93,
        "paper_specular": 0.12,
        "paper_grain": 0.78,
        "ink_primary_hex": "#dfd5bd",      # Stars, Neatline, Labels (Muir p99 ~RGB 215,205,185)
        "ink_greatcircle_hex": "#c8bea6",  # Refined slimmer railroad bands (recede slightly behind Mag 1-2 stars!)
        "ink_art_hex": "#b7ad96",          # Constellation illustrations (authentic burin softness)
        "ink_stipple_hex": "#b5ac95",      # Airy Milky Way hand-stipple
        "ink_graticule_hex": "#797264",    # Quiet RA/Dec hairlines
        "ink_boundaries_hex": "#6a6458",   # Subdued IAU dashed boundaries (never fight classical art!)
        "ink_asterism_hex": "#a89f8a",     # Toggleable asterism traces
        "foil_metallic": 0.0,
        "foil_roughness": 0.88,
        "relief_emboss": 0.30,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.78,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.72,
        "graticule_opacity": 0.85,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.76,
        "milky_way_density": 0.88,
        "raking_light_angle": 315.0,
        "raking_light_elevation": 52.0,
        "raking_light_intensity": 1.00,
        "fill_light_intensity": 1.00,
        "rim_light_intensity": 0.15,
        "world_strength": 0.06,
    },
    "GILDED_OBSIDIAN": {
        "label": "Gilded Obsidian Gold Foil",
        "paper_hex": "#101012",
        "paper_mottle_hex": "#1f1f23",
        "paper_roughness": 0.94,
        "paper_specular": 0.12,
        "paper_grain": 0.75,
        "ink_primary_hex": "#ecc46a",      # Hammered 22k antique gold foil
        "ink_greatcircle_hex": "#d9b25a",  # Brushed gold railroad bands
        "ink_art_hex": "#cfa654",          # Warm brushed champagne gold
        "ink_stipple_hex": "#d9b462",      # Gold dust stipple
        "ink_graticule_hex": "#826c40",    # Muted antique bronze graticule
        "ink_boundaries_hex": "#6e5c37",   # Subtle bronze IAU bounds
        "ink_asterism_hex": "#b3904c",
        "foil_metallic": 0.96,
        "foil_roughness": 0.26,
        "relief_emboss": 3.20,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.92,
        "asterism_opacity": 0.0,           # Clean pure gold art by default (T2-M4!)
        "boundaries_opacity": 0.65,
        "graticule_opacity": 0.75,
        "railroad_opacity": 0.95,
        "milky_way_scale": 0.82,
        "milky_way_density": 0.88,
        "raking_light_angle": 248.0,       # Side-raking key (jewel glints without blinding mirror glare)
        "raking_light_elevation": 26.0,
        "raking_light_intensity": 2.40,
        "fill_light_intensity": 0.34,
        "rim_light_intensity": 1.45,
        "world_strength": 0.06,
    },
    "PRUSSIAN_INDIGO": {
        "label": "Prussian Indigo & Silver",
        "paper_hex": "#132030",
        "paper_mottle_hex": "#21354d",
        "paper_roughness": 0.91,
        "paper_specular": 0.14,
        "paper_grain": 0.62,
        "ink_primary_hex": "#e4e3dc",      # Warm antique silver
        "ink_greatcircle_hex": "#cfd3d9",
        "ink_art_hex": "#c0c4cb",
        "ink_stipple_hex": "#cbd0d6",
        "ink_graticule_hex": "#76889e",
        "ink_boundaries_hex": "#65778c",
        "ink_asterism_hex": "#9facbd",
        "foil_metallic": 0.55,
        "foil_roughness": 0.34,
        "relief_emboss": 1.35,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.84,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.70,
        "graticule_opacity": 0.80,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.80,
        "milky_way_density": 0.88,
        "raking_light_angle": 255.0,
        "raking_light_elevation": 32.0,
        "raking_light_intensity": 1.65,
        "fill_light_intensity": 0.72,
        "rim_light_intensity": 0.85,
        "world_strength": 0.06,
    },
    "ANTIQUE_PARCHMENT": {
        "label": "Antique Parchment & Sepia",
        "paper_hex": "#e2d7be",
        "paper_mottle_hex": "#efe6d2",
        "paper_roughness": 0.92,
        "paper_specular": 0.12,
        "paper_grain": 0.62,
        "ink_primary_hex": "#28211b",      # Deep iron-gall sepia ink
        "ink_greatcircle_hex": "#382f26",
        "ink_art_hex": "#453a2e",
        "ink_stipple_hex": "#4d4135",
        "ink_graticule_hex": "#7a6d5c",
        "ink_boundaries_hex": "#8a7d6b",
        "ink_asterism_hex": "#665a4a",
        "foil_metallic": 0.0,
        "foil_roughness": 0.86,
        "relief_emboss": 0.50,
        "constellation_opacity": 1.0,
        "constellation_stroke_weight": 0.82,
        "asterism_opacity": 0.0,
        "boundaries_opacity": 0.72,
        "graticule_opacity": 0.82,
        "railroad_opacity": 0.92,
        "milky_way_scale": 0.76,
        "milky_way_density": 0.88,
        "raking_light_angle": 315.0,
        "raking_light_elevation": 46.0,
        "raking_light_intensity": 1.05,
        "fill_light_intensity": 0.98,
        "rim_light_intensity": 0.18,
        "world_strength": 0.06,
    },
}


def _set_gn_input(mod, socket_name: str, value) -> None:
    """Set Geometry Nodes modifier input AND force Blender 5.3 depsgraph invalidation (B7 fix!)."""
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
            updated = True
        except Exception:
            pass
    # Mandatory Blender 5.3 depsgraph refresh so GeoNodes re-evaluate immediately!
    if mod.id_data is not None:
        mod.id_data.update_tag()
    try:
        if bpy.context.view_layer is not None:
            bpy.context.view_layer.update()
    except Exception:
        pass


def _update_paper_material(mat, base_rgba, mottle_rgba, roughness: float, specular: float, grain: float):
    if mat is None or mat.node_tree is None:
        return
    nt = mat.node_tree
    n_mix = nt.nodes.get("Paper_Color_Mix")
    if n_mix is not None:
        n_mix.inputs[6].default_value = base_rgba
        n_mix.inputs[7].default_value = mottle_rgba
    n_grain_val = nt.nodes.get("Paper_Grain_Value")
    if n_grain_val is not None:
        n_grain_val.outputs[0].default_value = float(grain)
    n_mottle_amt = nt.nodes.get("Paper_Mottle_Strength")
    if n_mottle_amt is not None and not n_mottle_amt.inputs[1].is_linked:
        n_mottle_amt.inputs[1].default_value = float(grain) * 0.95
    n_bump = nt.nodes.get("Paper_Fiber_Bump")
    if n_bump is not None:
        n_bump.inputs["Strength"].default_value = float(grain) * 0.42
    n_bsdf = nt.nodes.get("Paper_BSDF") or nt.nodes.get("Principled BSDF")
    if n_bsdf is not None:
        n_bsdf.inputs["Roughness"].default_value = float(roughness)
        if "Specular IOR Level" in n_bsdf.inputs:
            n_bsdf.inputs["Specular IOR Level"].default_value = float(specular)


def _update_ink_material(mat, base_rgba, metallic: float, roughness: float, opacity: float = 1.0, grain: float = 0.4):
    """Update engraving / foil material using TRUE Principled BSDF Alpha (M6 fix!)."""
    if mat is None or mat.node_tree is None:
        return
    nt = mat.node_tree
    n_col = nt.nodes.get("Ink_Base_Color")
    if n_col is not None:
        n_col.outputs[0].default_value = base_rgba
    n_alpha = nt.nodes.get("Ink_Alpha_Value")
    if n_alpha is not None:
        n_alpha.outputs[0].default_value = max(0.0, min(1.0, float(opacity)))
    n_grain = nt.nodes.get("Ink_Micro_Bump")
    if n_grain is not None:
        n_grain.inputs["Strength"].default_value = float(grain) * (0.14 if metallic < 0.5 else 0.08)
    n_bsdf = nt.nodes.get("Ink_BSDF") or nt.nodes.get("Principled BSDF")
    if n_bsdf is not None:
        n_bsdf.inputs["Metallic"].default_value = max(0.0, min(1.0, float(metallic)))
        n_bsdf.inputs["Roughness"].default_value = max(0.05, min(0.98, float(roughness)))
        if "Coat Weight" in n_bsdf.inputs:
            n_bsdf.inputs["Coat Weight"].default_value = 0.14 * max(0.0, min(1.0, float(metallic)))
            n_bsdf.inputs["Coat Roughness"].default_value = 0.18
        if "Alpha" in n_bsdf.inputs and not n_bsdf.inputs["Alpha"].is_linked:
            n_bsdf.inputs["Alpha"].default_value = max(0.0, min(1.0, float(opacity)))


def _sync_empty_props(scene, state: dict):
    ctrl = bpy.data.objects.get("DRIP_CONTROLS")
    if ctrl is None:
        return
    for k, v in state.items():
        if isinstance(v, (int, float, str, bool)):
            ctrl[k] = v
    ctrl.update_tag()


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
    """Apply all live Drip Studio parameters to materials, GeoNodes, curves, Z-stack, and lights."""
    if scene is None:
        scene = bpy.context.scene

    props = getattr(scene, "celestial_drip", None)
    if state_override is not None:
        st = dict(state_override)
    elif props is not None:
        preset_id = props.preset
        base = dict(PRESETS.get(preset_id, PRESETS["ASA_SMITH_1850"]))
        base.update({
            "preset": preset_id,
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
        st = dict(PRESETS["ASA_SMITH_1850"])
        st["preset"] = "ASA_SMITH_1850"

    emboss = max(0.0, float(st.get("relief_emboss", 0.30)))
    metallic = max(0.0, min(1.0, float(st.get("foil_metallic", 0.0))))
    roughness = max(0.05, min(0.98, float(st.get("foil_roughness", 0.88))))
    const_op = max(0.0, min(1.0, float(st.get("constellation_opacity", 1.0))))
    const_wt = max(0.25, min(3.0, float(st.get("constellation_stroke_weight", 0.78))))
    aster_op = max(0.0, min(1.0, float(st.get("asterism_opacity", 0.0))))
    bnd_op = max(0.0, min(1.0, float(st.get("boundaries_opacity", 0.72))))
    grat_op = max(0.0, min(1.0, float(st.get("graticule_opacity", 0.85))))
    rr_op = max(0.0, min(1.0, float(st.get("railroad_opacity", 0.92))))
    mw_scale = max(0.0, min(3.0, float(st.get("milky_way_scale", 0.76))))
    mw_dens = max(0.0, min(1.0, float(st.get("milky_way_density", 0.88))))
    grain = max(0.0, min(1.0, float(st.get("paper_grain", 0.68))))

    paper_rgba = hex_to_linear_rgba(st.get("paper_hex", "#1d1d1b"))
    mottle_rgba = hex_to_linear_rgba(st.get("paper_mottle_hex", "#302f2b"))
    ink_primary_rgba = hex_to_linear_rgba(st.get("ink_primary_hex", "#dfd5bd"))
    ink_gc_rgba = hex_to_linear_rgba(st.get("ink_greatcircle_hex", "#c8bea6"))
    ink_art_rgba = hex_to_linear_rgba(st.get("ink_art_hex", "#b7ad96"))
    ink_stipple_rgba = hex_to_linear_rgba(st.get("ink_stipple_hex", "#b5ac95"))
    ink_graticule_rgba = hex_to_linear_rgba(st.get("ink_graticule_hex", "#797264"))
    ink_boundaries_rgba = hex_to_linear_rgba(st.get("ink_boundaries_hex", "#6a6458"))
    ink_asterism_rgba = hex_to_linear_rgba(st.get("ink_asterism_hex", "#a89f8a"))

    # Sync DRIP_CONTROLS first so any single-property drivers evaluate fresh values!
    _sync_empty_props(scene, st)

    # 1. Update Paper & Knockout materials (world-space cotton-rag grain matches fiber-for-fiber!)
    for mname in ("Mat_Archival_Paper", "Mat_Knockout_Paper"):
        _update_paper_material(
            bpy.data.materials.get(mname),
            paper_rgba,
            mottle_rgba,
            roughness=float(st.get("paper_roughness", 0.93)),
            specular=float(st.get("paper_specular", 0.12)),
            grain=grain,
        )

    # 2. Update Ink / Foil materials (using true BSDF Alpha!)
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_Stars_Frame"),
        ink_primary_rgba, metallic=metallic, roughness=roughness, opacity=1.0, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_Typography"),
        ink_primary_rgba, metallic=metallic * 0.92, roughness=min(0.95, roughness + 0.04), opacity=1.0, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_GreatCircles"),
        ink_gc_rgba, metallic=metallic * 0.90, roughness=min(0.95, roughness + 0.05), opacity=rr_op, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_ConstellationArt"),
        ink_art_rgba, metallic=metallic * 0.88, roughness=min(0.95, roughness + 0.08), opacity=const_op, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_MilkyWay"),
        ink_stipple_rgba, metallic=metallic * 0.85, roughness=min(0.95, roughness + 0.10), opacity=1.0, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_Graticule"),
        ink_graticule_rgba, metallic=metallic * 0.65, roughness=min(0.96, roughness + 0.14), opacity=grat_op, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_Boundaries"),
        ink_boundaries_rgba, metallic=metallic * 0.60, roughness=min(0.96, roughness + 0.15), opacity=bnd_op, grain=grain,
    )
    _update_ink_material(
        bpy.data.materials.get("Mat_Ink_Asterism"),
        ink_asterism_rgba, metallic=metallic * 0.70, roughness=min(0.95, roughness + 0.10), opacity=aster_op, grain=grain,
    )

    # 3. Compute strict cumulative monotonic Z-stack state for ALL layers!
    z_state = compute_layer_z_state(emboss)

    # 4. Paper Plate-Mark Deboss GeoNodes (with Blender 5.3 update_tag!)
    paper_ob = bpy.data.objects.get("Paper_Plate_Substrate")
    if paper_ob is not None:
        mod = paper_ob.modifiers.get("GN_Plate_Deboss")
        _set_gn_input(mod, "Deboss Depth", 0.00028 * max(0.30, min(2.2, emboss)))

    # 5. Milky Way Stipple GeoNodes (with Blender 5.3 update_tag!)
    mw_ob = bpy.data.objects.get("MilkyWay_Stipple_Cloud")
    if mw_ob is not None:
        mod = mw_ob.modifiers.get("GN_MilkyWay_Stipple")
        mw_z = z_state["milky_way"]
        _set_gn_input(mod, "Stipple Scale", mw_scale)
        _set_gn_input(mod, "Density", mw_dens)
        _set_gn_input(mod, "Emboss Z Scale", mw_z["z_scale"])
        mw_ob.location.z = mw_z["z_loc"]
        vis_mw = (mw_scale > 0.001 and mw_dens > 0.001)
        if props is not None:
            vis_mw = vis_mw and bool(props.vis_milky_way)
        mw_ob.hide_viewport = not vis_mw
        mw_ob.hide_render = not vis_mw

    # 6. Constellation & Asterism Bevel Profiles (strictly bounded by z_state["low"]!)
    prof_burin = bpy.data.objects.get("Profile_Burin_Bevel")
    if prof_burin is not None:
        prof_burin.scale = (const_wt, z_state["constellation_art"]["z_scale"], 1.0)
        prof_burin.update_tag()

    prof_ast = bpy.data.objects.get("Profile_Asterism_Bevel")
    if prof_ast is not None:
        prof_ast.scale = (1.0, z_state["asterism"]["z_scale"], 1.0)
        prof_ast.update_tag()

    # Sync collection/object visibility (BOTH viewport AND render!)
    vis_art = (const_op > 0.005) and (bool(props.vis_constellations) if props is not None else True)
    _set_col_visibility("05_Constellation_Illustrations", vis_art)

    vis_ast = (aster_op > 0.005) and (bool(props.vis_asterisms) if props is not None else True)
    _set_col_visibility("06_Asterism_Trace_Lines", vis_ast)

    vis_bnd = (bnd_op > 0.005) and (bool(props.vis_boundaries) if props is not None else True)
    _set_obj_visibility("IAU_Constellation_Boundaries", vis_bnd)

    vis_grat = (grat_op > 0.005) and (bool(props.vis_graticule) if props is not None else True)
    _set_obj_visibility("Graticule_RA_Dec", vis_grat)

    vis_rr = (rr_op > 0.005) and (bool(props.vis_great_circles) if props is not None else True)
    for rname in (
        "GreatCircle_Meridian", "GreatCircle_Meridian_Knockout",
        "GreatCircle_Equator", "GreatCircle_Equator_Knockout",
        "GreatCircle_Ecliptic", "GreatCircle_Ecliptic_Knockout",
    ):
        _set_obj_visibility(rname, vis_rr)

    if props is not None:
        _set_col_visibility("04_Milky_Way_Stipple", bool(props.vis_milky_way) and mw_scale > 0.001 and mw_dens > 0.001)
        _set_col_visibility("07_Engraved_Stars_Planets", bool(props.vis_stars))
        _set_col_visibility("08_Typography_Labels", bool(props.vis_labels))
        _set_col_visibility("02_Neatline_Frame_Furniture", bool(props.vis_neatline))

    # 7. Apply exact monotonic Z location & Z scale across EVERY tagged object
    for ob in bpy.data.objects:
        z_key = ob.get("celestial_z_key")
        if not z_key or z_key not in z_state:
            continue
        zs = z_state[z_key]
        if ob.parent is not None and ob.parent.get("celestial_z_key") == z_key:
            # Child of a curved-label group Empty: keep local z = 0, parent carries z_loc!
            ob.location.z = 0.0
        else:
            ob.location.z = zs["z_loc"]

        role = ob.get("celestial_layer_role", "")
        if role in ("stars", "planets", "legend_stars", "great_circles", "neatline", "graticule", "boundaries"):
            ob.scale.z = zs["z_scale"]
        elif ob.type == "FONT":
            ob.data.extrude = zs["font_extrude"]
            ob.data.bevel_depth = zs["font_bevel"]

    # 8. Update Raking Gallery Lighting Rig
    az_deg = float(st.get("raking_light_angle", 315.0))
    el_deg = float(st.get("raking_light_elevation", 52.0))
    key_int = float(st.get("raking_light_intensity", 1.00))
    fill_int = float(st.get("fill_light_intensity", 1.00))
    rim_int = float(st.get("rim_light_intensity", 0.15))

    az = math.radians(az_deg)
    el = math.radians(max(6.0, min(85.0, el_deg)))
    dist = 0.85
    kx = dist * math.sin(az) * math.cos(el)
    ky = dist * math.cos(az) * math.cos(el)
    kz = dist * math.sin(el)

    key_ob = bpy.data.objects.get("Light_Gallery_Raking_Key")
    if key_ob is not None and key_ob.type == "LIGHT":
        key_ob.location = (kx, ky, kz)
        aim = Vector((0.0, 0.0, 0.0)) - Vector((kx, ky, kz))
        key_ob.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
        base_e = float(key_ob.get("base_energy", 3.6))
        key_ob.data.energy = base_e * key_int

    fill_ob = bpy.data.objects.get("Light_Archival_Overhead_Fill")
    if fill_ob is not None and fill_ob.type == "LIGHT":
        base_e = float(fill_ob.get("base_energy", 9.2))
        fill_ob.data.energy = base_e * fill_int

    rim_ob = bpy.data.objects.get("Light_Foil_Rim")
    if rim_ob is not None and rim_ob.type == "LIGHT":
        raz = az + math.pi * 0.92
        rx = dist * math.sin(raz) * math.cos(math.radians(22.0))
        ry = dist * math.cos(raz) * math.cos(math.radians(22.0))
        rz = dist * math.sin(math.radians(22.0))
        rim_ob.location = (rx, ry, rz)
        aim_r = Vector((0.0, 0.0, 0.0)) - Vector((rx, ry, rz))
        rim_ob.rotation_euler = aim_r.to_track_quat("-Z", "Y").to_euler()
        base_e = float(rim_ob.get("base_energy", 3.2))
        rim_ob.data.energy = base_e * rim_int

    if scene.world and scene.world.node_tree:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg is not None:
            bg.inputs[1].default_value = float(st.get("world_strength", 0.06))

    try:
        if bpy.context.view_layer is not None:
            bpy.context.view_layer.update()
    except Exception:
        pass


def apply_preset(scene, preset_id: str):
    """Apply a complete named museum preset and sync Scene PropertyGroup."""
    if preset_id not in PRESETS:
        preset_id = "ASA_SMITH_1850"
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
    if self.get("_updating", False):
        return
    apply_drip_controls(context.scene)


def _on_asterism_vis_update(self, context):
    if self.get("_updating", False):
        return
    # T2-B3 fix: turning ON Asterism Trace Lines auto-bumps opacity if currently 0!
    if self.vis_asterisms and self.asterism_opacity < 0.05:
        self["_updating"] = True
        try:
            self.asterism_opacity = 0.45
        finally:
            self["_updating"] = False
    apply_drip_controls(context.scene)


def _on_preset_update(self, context):
    if self.get("_updating", False):
        return
    apply_preset(context.scene, self.preset)


class CelestialDripProperties(bpy.types.PropertyGroup):
    preset: bpy.props.EnumProperty(
        name="Style Preset",
        items=[
            ("ASA_SMITH_1850", "1850 Asa Smith Archival", "Warm charcoal cotton rag & aged cream engraving ink"),
            ("GILDED_OBSIDIAN", "Gilded Obsidian Gold Foil", "Deep velvet obsidian & 22k raised brushed gold foil"),
            ("PRUSSIAN_INDIGO", "Prussian Indigo & Silver", "19th-century observatory indigo & warm antique silver"),
            ("ANTIQUE_PARCHMENT", "Antique Parchment & Sepia", "Warm cotton rag vellum & iron-gall sepia engraving"),
        ],
        default="ASA_SMITH_1850",
        update=_on_preset_update,
    )
    relief_emboss: bpy.props.FloatProperty(
        name="Relief Emboss",
        description="Physical 3D letterpress/foil relief height scale (0 = flat archival, 3.2+ = sculpted gold foil)",
        default=0.30, min=0.0, max=8.0, soft_max=5.0, step=5,
        update=_on_prop_update,
    )
    foil_metallic: bpy.props.FloatProperty(
        name="Foil Metallic",
        description="0 = matte chalk letterpress ink, 1 = brushed 22k gold/silver foil",
        default=0.0, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    foil_roughness: bpy.props.FloatProperty(
        name="Foil Roughness",
        description="Surface gloss/roughness of engraving ink or foil",
        default=0.88, min=0.08, max=0.96, step=2,
        update=_on_prop_update,
    )
    constellation_opacity: bpy.props.FloatProperty(
        name="Constellation Art",
        description="True BSDF alpha opacity of classical 1850 constellation illustrations",
        default=1.0, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    constellation_stroke_weight: bpy.props.FloatProperty(
        name="Art Burin Weight",
        description="Live burin stroke thickness multiplier for all constellation illustrations",
        default=0.78, min=0.35, max=2.4, step=2,
        update=_on_prop_update,
    )
    asterism_opacity: bpy.props.FloatProperty(
        name="Asterism Traces",
        description="True BSDF alpha opacity of star-to-star guide lines (0 = pure 1850 look)",
        default=0.0, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    boundaries_opacity: bpy.props.FloatProperty(
        name="IAU Boundaries",
        description="True BSDF alpha opacity of dashed IAU constellation boundaries",
        default=0.72, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    graticule_opacity: bpy.props.FloatProperty(
        name="Graticule Hairlines",
        description="True BSDF alpha opacity of RA/Dec celestial graticule lines",
        default=0.85, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    railroad_opacity: bpy.props.FloatProperty(
        name="Great Circles",
        description="True BSDF alpha opacity of Ecliptic, Equator & Meridian railroad bands",
        default=0.92, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    milky_way_scale: bpy.props.FloatProperty(
        name="Milky Way Stipple",
        description="Live Geometry Nodes dot scale for Milky Way stipples",
        default=0.76, min=0.0, max=2.5, step=2,
        update=_on_prop_update,
    )
    milky_way_density: bpy.props.FloatProperty(
        name="Milky Way Density",
        description="Live Geometry Nodes fraction of Milky Way stipple points displayed",
        default=0.88, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    paper_grain: bpy.props.FloatProperty(
        name="Paper Grain & Mottle",
        description="Cotton rag fiber tooth & vintage letterpress ink mottle strength",
        default=0.68, min=0.0, max=1.0, step=2,
        update=_on_prop_update,
    )
    raking_light_angle: bpy.props.FloatProperty(
        name="Raking Light Angle",
        description="Azimuth angle (degrees) of gallery raking key light",
        default=315.0, min=0.0, max=360.0, step=50,
        update=_on_prop_update,
    )
    raking_light_elevation: bpy.props.FloatProperty(
        name="Raking Elevation",
        description="Elevation angle (degrees) of raking light",
        default=52.0, min=8.0, max=82.0, step=20,
        update=_on_prop_update,
    )
    raking_light_intensity: bpy.props.FloatProperty(
        name="Raking Intensity",
        description="Intensity multiplier for raking key light",
        default=1.00, min=0.1, max=4.5, step=5,
        update=_on_prop_update,
    )

    # Synced Viewport + Cycles Render Visibility Toggles (T2-B3 fix!)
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
    preset_id: bpy.props.StringProperty(default="ASA_SMITH_1850")

    def execute(self, context):
        apply_preset(context.scene, self.preset_id)
        return {"FINISHED"}


class CELESTIAL_OT_switch_camera(bpy.types.Operator):
    bl_idname = "celestial.switch_camera"
    bl_label = "Switch Camera"
    cam_name: bpy.props.StringProperty(default="Cam_Print_Front")

    def execute(self, context):
        cam_ob = bpy.data.objects.get(self.cam_name)
        if cam_ob is not None and cam_ob.type == "CAMERA":
            context.scene.camera = cam_ob
            if self.cam_name == "Cam_Print_Front":
                context.scene.render.resolution_x = 2400
                context.scene.render.resolution_y = 3000
            else:
                context.scene.render.resolution_x = 1600
                context.scene.render.resolution_y = 1200
        return {"FINISHED"}


class CELESTIAL_PT_drip_studio(bpy.types.Panel):
    bl_label = "Pathfindr Celestial Studio"
    bl_idname = "CELESTIAL_PT_drip_studio"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Celestial Drip"

    def draw(self, context):
        layout = self.layout
        props = context.scene.celestial_drip

        box = layout.box()
        box.label(text="1-Click Style Presets", icon="MATERIAL")
        box.prop(props, "preset", text="")
        row = box.row(align=True)
        op1 = row.operator("celestial.apply_preset", text="1850 Archival")
        op1.preset_id = "ASA_SMITH_1850"
        op2 = row.operator("celestial.apply_preset", text="Gold Foil")
        op2.preset_id = "GILDED_OBSIDIAN"
        row2 = box.row(align=True)
        op3 = row2.operator("celestial.apply_preset", text="Indigo Silver")
        op3.preset_id = "PRUSSIAN_INDIGO"
        op4 = row2.operator("celestial.apply_preset", text="Parchment")
        op4.preset_id = "ANTIQUE_PARCHMENT"

        box2 = layout.box()
        box2.label(text="Physical Relief & Foil", icon="MOD_SOLIDIFY")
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
        rowc = box5.row(align=True)
        c1 = rowc.operator("celestial.switch_camera", text="Front Print (4:5)")
        c1.cam_name = "Cam_Print_Front"
        c2 = rowc.operator("celestial.switch_camera", text="3/4 Drip Macro")
        c2.cam_name = "Cam_Drip_Macro_3Q"

        box6 = layout.box()
        box6.label(text="Layer Visibility (Viewport + F12 Render)", icon="OUTLINER_COLLECTION")
        for attr in (
            "vis_milky_way",
            "vis_constellations",
            "vis_asterisms",
            "vis_great_circles",
            "vis_graticule",
            "vis_boundaries",
            "vis_stars",
            "vis_labels",
            "vis_neatline",
        ):
            box6.prop(props, attr)


_CLASSES = (
    CelestialDripProperties,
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
    bpy.types.Scene.celestial_drip = bpy.props.PointerProperty(type=CelestialDripProperties)


def unregister():
    if hasattr(bpy.types.Scene, "celestial_drip"):
        del bpy.types.Scene.celestial_drip
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


if __name__ == "__main__":
    register()
