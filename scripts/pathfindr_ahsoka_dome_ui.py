"""
Pathfindr Ahsoka Geodesic Star-Dome Studio — Unified Lighting & Star-Map Add-on (Blender 5.3)
=============================================================================================
Works BOTH auto-embedded inside `ahsoka_geodesic_stardome_music_visual.blend` (`use_module = True`)
AND as a standalone installable Blender add-on (`Edit > Preferences > Add-ons > Install...`).

Provides ONE unified control deck in `View3D > Sidebar (N) > Ahsoka Dome`:
  1. Unified Lighting System (Synced across EEVEE + Cycles!):
       - 5 One-Click Cinema Mood Presets (Ahsoka Seatos Gold/Cyan, Warm Amber Temple,
         Ice Cyan Astral, Music Video High-Contrast, Pure Starlight Dark)
       - Master Exposure, Live RGB Primary & Accent Theme Tint Pickers, Dome Spill Lighting,
         Exterior Surrounding-Area Spill, Unified Flicker Intensity, Performer Hero Key +
         Color Picker, and World Cosmos Nebula Gain
  2. Linked Star-Map & Architectural Element Deck (Visibility + Live Brightness Slider for every layer):
       - Stars (4,832 HYG v4.1)
       - Planets (6 Sculpted 3D Orbs)
       - Constellation Artwork (72 Mythological)
       - Sky Names & Labels
       - Precession / Ecliptic, Equator & Meridian Bands
       - Celestial Grid (RA/Dec) & IAU Boundaries
       - Milky Way (Stardust + Nebula Ribbon)
       - Geodesic Dome Frame, Conduits & Hologram Membrane
       - Horizon Astrolabe Ring & Cardinal Compass
       - Floating Gold Dust & Canopy Mist
       - Reflective Obsidian Stage Floor + Roughness
  3. Astronomy, Movable Rig, Keyed Performer VFX Setup, Camera Switcher & Engine Toggle.
"""

import json
import math
import bpy
from bpy.app.handlers import persistent

bl_info = {
    "name": "Pathfindr Ahsoka Geodesic Star-Dome Studio",
    "author": "Pathfindr Studio",
    "version": (2, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar (N) > Ahsoka Dome",
    "description": "Unified lighting, flicker, and star-map element controller for the Ahsoka 3D Geodesic Star-Dome.",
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


def hex_to_linear_rgb(hex_str: str):
    r, g, b, _ = hex_to_linear_rgba(hex_str)
    return (r, g, b)


# Base wattages for each light group (matched 1:1 with builder baked curves!)
LIGHT_GROUP_BASE_WATTS = {
    "arc_a": 240.0,
    "arc_b": 240.0,
    "arc_c": 240.0,
    "zenith": 420.0,
    "cyan": 150.0,
    "spill_center": 1150.0,
    "spill_ext": 950.0,
    "key": 460.0,
    "fill": 155.0,
    "rim": 320.0,
}

LIGHTING_PRESETS = {
    "AHSOKA_SEATOS": {
        "label": "Ahsoka Seatos (Gold + Cyan)",
        "master_exposure": 1.0,
        "primary_color": hex_to_linear_rgb("#F7C85C"),
        "accent_color": hex_to_linear_rgb("#42D4F4"),
        "performer_key_color": hex_to_linear_rgb("#FFF0D8"),
        "dome_light_energy": 1.0,
        "exterior_spill_gain": 1.0,
        "flicker_amount": 1.0,
        "performer_key_gain": 1.0,
        "world_nebula_gain": 1.0,
        "stars_gain": 1.0,
        "constellation_gain": 1.0,
        "geodesic_glow": 1.0,
    },
    "WARM_TEMPLE": {
        "label": "Warm Amber Temple",
        "master_exposure": 1.05,
        "primary_color": hex_to_linear_rgb("#FFAE38"),
        "accent_color": hex_to_linear_rgb("#E8862E"),
        "performer_key_color": hex_to_linear_rgb("#FFE4B8"),
        "dome_light_energy": 1.25,
        "exterior_spill_gain": 1.35,
        "flicker_amount": 1.15,
        "performer_key_gain": 1.05,
        "world_nebula_gain": 0.72,
        "stars_gain": 1.05,
        "constellation_gain": 1.15,
        "geodesic_glow": 1.20,
    },
    "ICE_ASTRAL": {
        "label": "Ice Cyan Astral",
        "master_exposure": 1.05,
        "primary_color": hex_to_linear_rgb("#6EE0FF"),
        "accent_color": hex_to_linear_rgb("#9BF0FF"),
        "performer_key_color": hex_to_linear_rgb("#EBF6FF"),
        "dome_light_energy": 1.15,
        "exterior_spill_gain": 1.25,
        "flicker_amount": 0.95,
        "performer_key_gain": 1.10,
        "world_nebula_gain": 1.35,
        "stars_gain": 1.20,
        "constellation_gain": 1.10,
        "geodesic_glow": 1.05,
    },
    "MUSIC_VIDEO_PUNCH": {
        "label": "Music Video High-Contrast",
        "master_exposure": 1.12,
        "primary_color": hex_to_linear_rgb("#FFD166"),
        "accent_color": hex_to_linear_rgb("#2EC4F0"),
        "performer_key_color": hex_to_linear_rgb("#FFF8EC"),
        "dome_light_energy": 1.30,
        "exterior_spill_gain": 1.55,
        "flicker_amount": 1.45,
        "performer_key_gain": 1.35,
        "world_nebula_gain": 0.85,
        "stars_gain": 1.25,
        "constellation_gain": 1.15,
        "geodesic_glow": 0.95,
    },
    "PURE_STARLIGHT": {
        "label": "Pure Starlight Dark",
        "master_exposure": 0.88,
        "primary_color": hex_to_linear_rgb("#F5D88A"),
        "accent_color": hex_to_linear_rgb("#3A9EC4"),
        "performer_key_color": hex_to_linear_rgb("#FFF2E0"),
        "dome_light_energy": 0.55,
        "exterior_spill_gain": 0.45,
        "flicker_amount": 0.65,
        "performer_key_gain": 0.85,
        "world_nebula_gain": 0.60,
        "stars_gain": 1.35,
        "constellation_gain": 0.72,
        "geodesic_glow": 0.45,
    },
}


_META_CACHE = None


def _load_dome_meta():
    global _META_CACHE
    if _META_CACHE is not None:
        return _META_CACHE
    txt = bpy.data.texts.get("ahsoka_dome_timeline_meta.json")
    if txt is None:
        return None
    try:
        _META_CACHE = json.loads(txt.as_string())
    except Exception:
        _META_CACHE = None
    return _META_CACHE


def _set_col_vis(name: str, vis: bool):
    col = bpy.data.collections.get(name)
    if col is not None:
        col.hide_viewport = not vis
        col.hide_render = not vis


def _set_obj_vis(name: str, vis: bool):
    ob = bpy.data.objects.get(name)
    if ob is not None:
        ob.hide_viewport = not vis
        ob.hide_render = not vis


def _gain_to_ev(gain: float) -> float:
    return math.log2(max(1e-4, float(gain)))


def _eq_to_enu_live(ex: float, ey: float, ez: float, lst_deg: float, lat_deg: float):
    lst = math.radians(lst_deg)
    lat = math.radians(lat_deg)
    cl, sl = math.cos(lst), math.sin(lst)
    cp, sp = math.cos(lat), math.sin(lat)
    hx = ex * cl + ey * sl
    hy = ex * sl - ey * cl
    return -hy, ez * cp - hx * sp, ez * sp + hx * cp


def sync_live_planets_and_labels(scene=None):
    """
    Keep all 6 3D Planets and 78 Sky Labels in 100% astronomical lockstep with Geometry Nodes
    whenever the user changes `Observer Latitude (lat_deg)` or `Sky Rotation Offset (lst_offset_deg)`!
    """
    from mathutils import Matrix, Vector

    if scene is None:
        scene = bpy.context.scene
    rig = bpy.data.objects.get("AHSOKA_STAR_DOME_RIG")
    meta = _load_dome_meta()
    if rig is None or not meta:
        return

    lat_deg = float(rig.get("lat_deg", 20.7984))
    lst_off = float(rig.get("lst_offset_deg", 0.0))

    frames = meta.get("frames") or []
    if not frames:
        return
    idx = max(0, min(len(frames) - 1, int(scene.frame_current) - 1))
    fd = frames[idx]
    lst_tot = float(rig.get("lst_deg", fd.get("lst_deg", 0.0))) + lst_off

    r_planets = float(meta.get("r_planets", 5.34))
    r_labels = float(meta.get("r_sky_labels", 5.56))

    # 1. Reproject all 6 Full-3D Planetary Orbs cleanly to live (lat_deg, lst_deg + lst_offset_deg)
    p_vecs = fd.get("planets_eq") or {}
    for pname, xyz in p_vecs.items():
        p_ob = bpy.data.objects.get(f"Planet_{pname}")
        if p_ob is None or len(xyz) < 3:
            continue
        E, N, U = _eq_to_enu_live(float(xyz[0]), float(xyz[1]), float(xyz[2]), lst_tot, lat_deg)
        vis = U > 0.015
        pos = Vector((E * r_planets, N * r_planets, max(0.18, U * r_planets)))
        p_ob.location = pos
        to_center = (Vector((0.0, 0.0, 1.5)) - pos).normalized()
        q = to_center.to_track_quat("-Z", "Y") if pname == "Moon" else to_center.to_track_quat("-Y", "Z")
        p_ob.rotation_euler = q.to_euler()
        p_ob.hide_viewport = not vis
        p_ob.hide_render = not vis
        for ch in p_ob.children:
            ch.hide_viewport = not vis
            ch.hide_render = not vis

    # 2. Reproject all 78 Optional Sky Labels cleanly to live (lat_deg, lst_deg + lst_offset_deg)
    for item in (meta.get("sky_labels_eq") or []):
        ob = bpy.data.objects.get(item.get("name", ""))
        if ob is None:
            continue
        E, N, U = _eq_to_enu_live(float(item["ex"]), float(item["ey"]), float(item["ez"]), lst_tot, lat_deg)
        vis = U > 0.08
        pos = Vector((E * r_labels, N * r_labels, max(0.3, U * r_labels)))
        ob.location = pos
        inward = (-pos).normalized()
        up_ref = Vector((0.0, 0.0, 1.0)) if abs(inward.z) < 0.94 else Vector((0.0, 1.0, 0.0))
        x_ax = up_ref.cross(inward).normalized()
        y_ax = inward.cross(x_ax).normalized()
        ob.rotation_euler = Matrix((x_ax, y_ax, inward)).transposed().to_euler()
        ob.color[3] = min(0.95, max(0.0, (U - 0.08) / 0.12)) if vis else 0.0
        ob.hide_viewport = not vis
        ob.hide_render = not vis


def sync_unified_lights(scene=None):
    """Sync every dome & performer light's exposure and RGB color cleanly for BOTH EEVEE & Cycles."""
    if scene is None:
        scene = bpy.context.scene
    props = getattr(scene, "ahsoka_dome", None)
    rig = bpy.data.objects.get("AHSOKA_STAR_DOME_RIG")
    if props is None or rig is None:
        return

    master = max(0.01, float(props.master_exposure))
    dome_g = max(0.0, float(props.dome_light_energy))
    ext_g = max(0.0, float(props.exterior_spill_gain))
    perf_g = max(0.0, float(props.performer_key_gain))
    fl_amt = max(0.0, float(props.flicker_amount))

    p_col = tuple(props.primary_color)
    a_col = tuple(props.accent_color)
    k_col = tuple(props.performer_key_color)

    # Blend cool subtle fill from accent & key colors
    fill_col = (
        0.55 * k_col[0] + 0.45 * a_col[0],
        0.55 * k_col[1] + 0.45 * a_col[1],
        0.55 * k_col[2] + 0.45 * a_col[2],
    )

    for ob in bpy.data.objects:
        if ob.type != "LIGHT" or ob.data is None:
            continue
        role = ob.get("dome_light_role", "")
        if not role:
            continue
        ld = ob.data
        bus_prop = ob.get("dome_flicker_bus", "")

        # Compute custom flicker adjustment relative to baked 1.0 flicker curve
        fl_ratio = 1.0
        if bus_prop and bus_prop in rig:
            bus_v = max(0.15, float(rig[bus_prop]))
            eff_bus = max(0.14, 1.0 + (bus_v - 1.0) * fl_amt)
            fl_ratio = eff_bus / bus_v

        if role in ("dome_gold", "dome_zenith"):
            ld.color = p_col
            ld.exposure = _gain_to_ev(master * dome_g * fl_ratio) if dome_g > 1e-4 else -20.0
        elif role == "dome_cyan":
            ld.color = a_col
            ld.exposure = _gain_to_ev(master * dome_g * fl_ratio) if dome_g > 1e-4 else -20.0
        elif role == "dome_spill":
            ld.color = p_col
            ld.exposure = _gain_to_ev(master * dome_g * ext_g * fl_ratio) if (dome_g * ext_g) > 1e-4 else -20.0
        elif role == "performer_key":
            ld.color = k_col
            ld.exposure = _gain_to_ev(master * perf_g) if perf_g > 1e-4 else -20.0
        elif role == "performer_fill":
            ld.color = fill_col
            ld.exposure = _gain_to_ev(master * perf_g) if perf_g > 1e-4 else -20.0
        elif role == "performer_rim":
            ld.color = p_col
            ld.exposure = _gain_to_ev(master * perf_g * fl_ratio) if perf_g > 1e-4 else -20.0


def apply_dome_controls(scene=None):
    if scene is None:
        scene = bpy.context.scene
    props = getattr(scene, "ahsoka_dome", None)
    rig = bpy.data.objects.get("AHSOKA_STAR_DOME_RIG")
    if props is None or rig is None:
        return

    # 1. Unified Lighting & Theme Tint properties on AHSOKA_STAR_DOME_RIG
    rig["master_exposure"] = float(props.master_exposure)
    rig["glow_gain"] = float(props.master_exposure)
    rig["flicker_amount"] = float(props.flicker_amount)
    rig["dome_light_energy"] = float(props.dome_light_energy)
    rig["exterior_spill_gain"] = float(props.exterior_spill_gain)
    rig["performer_key_gain"] = float(props.performer_key_gain)
    rig["world_nebula_gain"] = float(props.world_nebula_gain)

    # Normalized tint RGB ratios relative to default gold (#F7C85C -> linear ~ 0.93, 0.58, 0.11)
    # Using HSV hue/color blend factor via shader Mix RGB directly!
    p_col = tuple(props.primary_color)
    a_col = tuple(props.accent_color)
    rig["theme_tint_r"] = float(p_col[0])
    rig["theme_tint_g"] = float(p_col[1])
    rig["theme_tint_b"] = float(p_col[2])
    rig["theme_tint_mix"] = float(props.theme_tint_mix)
    rig["accent_tint_r"] = float(a_col[0])
    rig["accent_tint_g"] = float(a_col[1])
    rig["accent_tint_b"] = float(a_col[2])

    # 2. Individual Linked Star-Map & Architectural Element Gains
    rig["stars_gain"] = float(props.stars_gain)
    rig["planets_gain"] = float(props.planets_gain)
    rig["constellation_gain"] = float(props.constellation_gain)
    rig["labels_gain"] = float(props.labels_gain)
    rig["ecliptic_gain"] = float(props.ecliptic_gain)
    rig["graticule_gain"] = float(props.graticule_gain)
    rig["milky_way_gain"] = float(props.milky_way_gain)
    rig["geodesic_glow"] = float(props.geodesic_glow)
    rig["horizon_gain"] = float(props.horizon_gain)
    rig["volume_density"] = float(props.volume_density)
    rig["floor_roughness"] = float(props.floor_roughness)
    rig["keyed_card_emit"] = float(props.keyed_card_emit)

    # 3. Astronomy Controls
    rig["lat_deg"] = float(props.lat_deg)
    rig["lst_offset_deg"] = float(props.lst_offset_deg)
    rig.update_tag()

    # 4. Sync All Practical Lights (EEVEE + Cycles parity!) AND Live Astronomy Bodies/Labels!
    sync_unified_lights(scene)
    sync_live_planets_and_labels(scene)

    # 5. Sync All Linked Element Collection Visibilities (Viewport + Render!)
    _set_col_vis("01a_Geodesic_Frame_Conduits", bool(props.vis_geodesic_dome))
    _set_obj_vis("Dome_Holo_Membrane", bool(props.vis_geodesic_dome and props.vis_holo_membrane))
    _set_col_vis("01b_Horizon_Astrolabe_Ring", bool(props.vis_horizon_ring))
    _set_col_vis("02a_Precession_Ecliptic_Equator", bool(props.vis_precession_lines))
    _set_col_vis("02b_Graticule_IAU_Grid", bool(props.vis_graticule_grid))
    _set_col_vis("03_Milky_Way", bool(props.vis_milky_way))
    _set_col_vis("04_Constellation_Illustrations", bool(props.vis_constellations))
    _set_col_vis("05a_Stars", bool(props.vis_stars))
    _set_col_vis("05b_Planets", bool(props.vis_planets))
    _set_col_vis("06_Sky_Labels", bool(props.vis_sky_labels))
    _set_col_vis("07_Holo_Atmosphere_Dust", bool(props.vis_atmosphere_dust))
    _set_obj_vis("Stage_Floor_Reflective", bool(props.vis_stage_floor))
    _set_obj_vis("Stage_Performer_Mark_Ring", bool(props.vis_stage_floor))

    # Performer proxy vs keyed footage card
    _set_col_vis("09a_Performer_Scale_Proxy", bool(props.vis_performer_proxy))
    _set_obj_vis("Performer_Keyed_Footage_Card", bool(props.vis_keyed_card))

    # Update live keyed card emission strength if material exists
    m_card = bpy.data.materials.get("Mat_Performer_Keyed_Footage")
    if m_card and m_card.node_tree:
        bsdf = m_card.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = float(props.keyed_card_emit)

    try:
        if bpy.context.view_layer is not None:
            bpy.context.view_layer.update()
    except Exception:
        pass


@persistent
def _on_frame_change_post(scene, depsgraph=None):
    sync_unified_lights(scene)
    sync_live_planets_and_labels(scene)


def _on_prop_update(self, context):
    apply_dome_controls(context.scene)


class AHSOKA_DOME_OT_apply_preset(bpy.types.Operator):
    bl_idname = "ahsoka_dome.apply_preset"
    bl_label = "Apply Lighting Preset"
    bl_description = "Apply a unified lighting & color mood preset across the entire dome"

    preset_id: bpy.props.StringProperty()

    def execute(self, context):
        p = LIGHTING_PRESETS.get(self.preset_id)
        if not p:
            return {"CANCELLED"}
        props = context.scene.ahsoka_dome
        for k, v in p.items():
            if k == "label":
                continue
            if hasattr(props, k):
                setattr(props, k, v)
        # Enable tint blend cleanly for non-default color moods!
        props.theme_tint_mix = 0.0 if self.preset_id == "AHSOKA_SEATOS" else (0.72 if self.preset_id == "ICE_ASTRAL" else 0.32)
        apply_dome_controls(context.scene)
        return {"FINISHED"}


class AHSOKA_DOME_OT_switch_camera(bpy.types.Operator):
    bl_idname = "ahsoka_dome.switch_camera"
    bl_label = "Switch Active Camera"
    bl_description = "Set the active scene camera to this preset"

    cam_name: bpy.props.StringProperty()

    def execute(self, context):
        cam = bpy.data.objects.get(self.cam_name)
        if cam is None:
            self.report({"WARNING"}, f"Camera '{self.cam_name}' not found")
            return {"CANCELLED"}
        context.scene.camera = cam
        return {"FINISHED"}


class AHSOKA_DOME_OT_select_obj(bpy.types.Operator):
    bl_idname = "ahsoka_dome.select_obj"
    bl_label = "Select Object"
    bl_description = "Select and make active this rig or VFX object"

    obj_name: bpy.props.StringProperty()

    def execute(self, context):
        ob = bpy.data.objects.get(self.obj_name)
        if ob is None:
            self.report({"WARNING"}, f"Object '{self.obj_name}' not found")
            return {"CANCELLED"}
        bpy.ops.object.select_all(action="DESELECT")
        ob.hide_viewport = False
        ob.select_set(True)
        context.view_layer.objects.active = ob
        return {"FINISHED"}


class AHSOKA_DOME_OT_set_engine(bpy.types.Operator):
    bl_idname = "ahsoka_dome.set_engine"
    bl_label = "Switch Render Engine"
    bl_description = "Toggle between Cycles (cinema path-tracer) and EEVEE (fast real-time preview)"

    engine_id: bpy.props.StringProperty()

    def execute(self, context):
        context.scene.render.engine = self.engine_id
        sync_unified_lights(context.scene)
        return {"FINISHED"}


class AhsokaDomeProperties(bpy.types.PropertyGroup):
    # --- Unified Lighting System ---
    master_exposure: bpy.props.FloatProperty(
        name="Master Brightness", default=1.0, min=0.1, max=3.0, update=_on_prop_update
    )
    primary_color: bpy.props.FloatVectorProperty(
        name="Primary Dome Tint", subtype="COLOR", size=3, min=0.0, max=1.0,
        default=hex_to_linear_rgb("#F7C85C"), update=_on_prop_update
    )
    theme_tint_mix: bpy.props.FloatProperty(
        name="Shader Tint Override", default=0.0, min=0.0, max=1.0,
        description="0 = classic Ahsoka gold ramp, >0 = tint all holographic elements toward Primary Dome Tint",
        update=_on_prop_update
    )
    accent_color: bpy.props.FloatVectorProperty(
        name="Accent / Cyan Rim", subtype="COLOR", size=3, min=0.0, max=1.0,
        default=hex_to_linear_rgb("#42D4F4"), update=_on_prop_update
    )
    dome_light_energy: bpy.props.FloatProperty(
        name="Dome Spill Lighting", default=1.0, min=0.0, max=3.5, update=_on_prop_update
    )
    exterior_spill_gain: bpy.props.FloatProperty(
        name="Surrounding Area Spill", default=1.0, min=0.0, max=4.0, update=_on_prop_update
    )
    flicker_amount: bpy.props.FloatProperty(
        name="Unified Flicker", default=1.0, min=0.0, max=2.5, update=_on_prop_update
    )
    performer_key_gain: bpy.props.FloatProperty(
        name="Performer Hero Key", default=1.0, min=0.0, max=3.0, update=_on_prop_update
    )
    performer_key_color: bpy.props.FloatVectorProperty(
        name="Performer Key Tint", subtype="COLOR", size=3, min=0.0, max=1.0,
        default=hex_to_linear_rgb("#FFF0D8"), update=_on_prop_update
    )
    world_nebula_gain: bpy.props.FloatProperty(
        name="Cosmos Void Nebula", default=1.0, min=0.0, max=3.0, update=_on_prop_update
    )

    # --- Individual Star-Map & Architectural Elements (Visibility + Gain) ---
    vis_stars: bpy.props.BoolProperty(name="Stars", default=True, update=_on_prop_update)
    stars_gain: bpy.props.FloatProperty(name="Stars Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_planets: bpy.props.BoolProperty(name="Planets", default=True, update=_on_prop_update)
    planets_gain: bpy.props.FloatProperty(name="Planets Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_constellations: bpy.props.BoolProperty(name="Constellations", default=True, update=_on_prop_update)
    constellation_gain: bpy.props.FloatProperty(name="Constellations Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_sky_labels: bpy.props.BoolProperty(name="Sky Names", default=False, update=_on_prop_update)
    labels_gain: bpy.props.FloatProperty(name="Names Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_precession_lines: bpy.props.BoolProperty(name="Ecliptic / Equator", default=True, update=_on_prop_update)
    ecliptic_gain: bpy.props.FloatProperty(name="Ecliptic / Precession", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_graticule_grid: bpy.props.BoolProperty(name="RA/Dec Grid & Bounds", default=True, update=_on_prop_update)
    graticule_gain: bpy.props.FloatProperty(name="Grid Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_milky_way: bpy.props.BoolProperty(name="Milky Way", default=True, update=_on_prop_update)
    milky_way_gain: bpy.props.FloatProperty(name="Milky Way Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_geodesic_dome: bpy.props.BoolProperty(name="Geodesic Dome", default=True, update=_on_prop_update)
    vis_holo_membrane: bpy.props.BoolProperty(name="Holo Veil Membrane", default=True, update=_on_prop_update)
    geodesic_glow: bpy.props.FloatProperty(name="Geodesic Conduits", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_horizon_ring: bpy.props.BoolProperty(name="Horizon Astrolabe", default=True, update=_on_prop_update)
    horizon_gain: bpy.props.FloatProperty(name="Horizon Glow", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_atmosphere_dust: bpy.props.BoolProperty(name="Gold Dust & Mist", default=True, update=_on_prop_update)
    volume_density: bpy.props.FloatProperty(name="Dust / Mist", default=1.0, min=0.0, max=3.0, update=_on_prop_update)

    vis_stage_floor: bpy.props.BoolProperty(name="Obsidian Stage Floor", default=True, update=_on_prop_update)
    floor_roughness: bpy.props.FloatProperty(name="Floor Matte/Gloss", default=1.0, min=0.4, max=2.2, update=_on_prop_update)

    # --- Astronomy & Performer Setup ---
    lat_deg: bpy.props.FloatProperty(
        name="Observer Latitude (°)", default=20.7984, min=-90.0, max=90.0, precision=3, update=_on_prop_update
    )
    lst_offset_deg: bpy.props.FloatProperty(
        name="Sky Rotation Offset (°)", default=0.0, min=-360.0, max=360.0, precision=1, update=_on_prop_update
    )
    vis_performer_proxy: bpy.props.BoolProperty(name="3D Scale Proxy (Preview)", default=True, update=_on_prop_update)
    vis_keyed_card: bpy.props.BoolProperty(name="Keyed Footage Card (RGBA)", default=False, update=_on_prop_update)
    keyed_card_emit: bpy.props.FloatProperty(name="Keyed Card Self-Lit", default=0.14, min=0.0, max=1.5, update=_on_prop_update)


class AHSOKA_DOME_PT_lighting(bpy.types.Panel):
    bl_label = "Unified Lighting & Mood"
    bl_idname = "AHSOKA_DOME_PT_lighting"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Ahsoka Dome"

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        props = scene.ahsoka_dome

        # Live Epoch Readout + Render Engine Switch
        meta = _load_dome_meta()
        if meta and meta.get("frames"):
            frames = meta["frames"]
            idx = max(0, min(len(frames) - 1, int(scene.frame_current) - 1))
            fd = frames[idx]
            b_info = layout.box()
            b_info.label(text=f"{fd.get('hst_label', '')}  |  LST {fd.get('lst_str', '')}", icon="WORLD")

        row_eng = layout.row(align=True)
        op_c = row_eng.operator("ahsoka_dome.set_engine", text="Cycles (Cinema)", depress=(scene.render.engine == "CYCLES"))
        op_c.engine_id = "CYCLES"
        op_e = row_eng.operator("ahsoka_dome.set_engine", text="EEVEE (Fast)", depress=(scene.render.engine == "BLENDER_EEVEE"))
        op_e.engine_id = "BLENDER_EEVEE"

        # 5 One-Click Mood Presets
        b_pre = layout.box()
        b_pre.label(text="One-Click Lighting Presets", icon="PRESET")
        for pid in ("AHSOKA_SEATOS", "WARM_TEMPLE", "ICE_ASTRAL", "MUSIC_VIDEO_PUNCH", "PURE_STARLIGHT"):
            op = b_pre.operator("ahsoka_dome.apply_preset", text=LIGHTING_PRESETS[pid]["label"], icon="LIGHT_SUN")
            op.preset_id = pid

        # Master Unified Lighting Controls
        b_lit = layout.box()
        b_lit.label(text="Master Lighting Controls", icon="LIGHT")
        b_lit.prop(props, "master_exposure", slider=True)
        b_lit.prop(props, "dome_light_energy", slider=True)
        b_lit.prop(props, "exterior_spill_gain", slider=True)
        b_lit.prop(props, "flicker_amount", slider=True)
        b_lit.prop(props, "performer_key_gain", slider=True)
        b_lit.prop(props, "world_nebula_gain", slider=True)

        b_col = layout.box()
        b_col.label(text="Unified Color Palette", icon="COLOR")
        b_col.prop(props, "primary_color")
        b_col.prop(props, "theme_tint_mix", slider=True)
        b_col.prop(props, "accent_color")
        b_col.prop(props, "performer_key_color")


class AHSOKA_DOME_PT_elements(bpy.types.Panel):
    bl_label = "Star-Map & Dome Elements"
    bl_idname = "AHSOKA_DOME_PT_elements"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Ahsoka Dome"

    def draw(self, context):
        layout = self.layout
        props = context.scene.ahsoka_dome

        def _elem_row(box, vis_attr, gain_attr, label):
            row = box.row(align=True)
            row.prop(props, vis_attr, text="", icon="HIDE_OFF" if getattr(props, vis_attr) else "HIDE_ON")
            sub = row.row(align=True)
            sub.enabled = bool(getattr(props, vis_attr))
            sub.prop(props, gain_attr, text=label, slider=True)

        b_sky = layout.box()
        b_sky.label(text="Celestial Elements (Linked)", icon="OUTLINER_OB_LIGHT")
        _elem_row(b_sky, "vis_stars", "stars_gain", "Stars (4,832)")
        _elem_row(b_sky, "vis_planets", "planets_gain", "Planets (6 Full-3D)")
        _elem_row(b_sky, "vis_constellations", "constellation_gain", "Constellations (72)")
        _elem_row(b_sky, "vis_sky_labels", "labels_gain", "Sky Names / Labels")
        _elem_row(b_sky, "vis_precession_lines", "ecliptic_gain", "Ecliptic / Equator")
        _elem_row(b_sky, "vis_graticule_grid", "graticule_gain", "Grid & IAU Bounds")
        _elem_row(b_sky, "vis_milky_way", "milky_way_gain", "Milky Way")

        b_arch = layout.box()
        b_arch.label(text="Dome Architecture & Atmosphere", icon="MESH_ICOSPHERE")
        _elem_row(b_arch, "vis_geodesic_dome", "geodesic_glow", "Geodesic Conduits")
        if props.vis_geodesic_dome:
            b_arch.prop(props, "vis_holo_membrane")
        _elem_row(b_arch, "vis_horizon_ring", "horizon_gain", "Horizon Astrolabe")
        _elem_row(b_arch, "vis_atmosphere_dust", "volume_density", "Gold Dust & Mist")
        _elem_row(b_arch, "vis_stage_floor", "floor_roughness", "Floor Roughness")


class AHSOKA_DOME_PT_rig_performer(bpy.types.Panel):
    bl_label = "Movable Rig, Keying & Cameras"
    bl_idname = "AHSOKA_DOME_PT_rig_performer"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Ahsoka Dome"

    def draw(self, context):
        layout = self.layout
        props = context.scene.ahsoka_dome

        b_ast = layout.box()
        b_ast.label(text="Astronomy & Movable Dome Rig", icon="ORIENTATION_GIMBAL")
        op_sel = b_ast.operator("ahsoka_dome.select_obj", text="Select Movable Dome Rig", icon="OBJECT_ORIGIN")
        op_sel.obj_name = "AHSOKA_STAR_DOME_RIG"
        b_ast.prop(props, "lat_deg")
        b_ast.prop(props, "lst_offset_deg", slider=True)

        b_perf = layout.box()
        b_perf.label(text="Performer Keyed Shot Setup", icon="OUTLINER_OB_ARMATURE")
        b_perf.prop(props, "vis_performer_proxy")
        b_perf.prop(props, "vis_keyed_card")
        if props.vis_keyed_card:
            b_perf.prop(props, "keyed_card_emit", slider=True)
            op_card = b_perf.operator("ahsoka_dome.select_obj", text="Select Keyed Footage Card", icon="IMAGE_DATA")
            op_card.obj_name = "Performer_Keyed_Footage_Card"

        b_cam = layout.box()
        b_cam.label(text="Cinematic Cameras", icon="CAMERA_DATA")
        for label, cname in (
            ("Hero Inside (Performer)", "Cam_Hero_Inside_Performer"),
            ("Low-Angle Cathedral", "Cam_LowAngle_Sky_Cathedral"),
            ("Animated 18s Orbit", "Cam_Orbit_Animated"),
            ("Exterior Geodesic Dome", "Cam_Exterior_Dome_Establishing"),
        ):
            op = b_cam.operator("ahsoka_dome.switch_camera", text=label, icon="VIEW_CAMERA")
            op.cam_name = cname


_CLASSES = (
    AHSOKA_DOME_OT_apply_preset,
    AHSOKA_DOME_OT_switch_camera,
    AHSOKA_DOME_OT_select_obj,
    AHSOKA_DOME_OT_set_engine,
    AhsokaDomeProperties,
    AHSOKA_DOME_PT_lighting,
    AHSOKA_DOME_PT_elements,
    AHSOKA_DOME_PT_rig_performer,
)


def register():
    for cls in _CLASSES:
        try:
            bpy.utils.register_class(cls)
        except ValueError:
            pass
    bpy.types.Scene.ahsoka_dome = bpy.props.PointerProperty(type=AhsokaDomeProperties)
    if _on_frame_change_post not in bpy.app.handlers.frame_change_post:
        bpy.app.handlers.frame_change_post.append(_on_frame_change_post)


def unregister():
    if _on_frame_change_post in bpy.app.handlers.frame_change_post:
        bpy.app.handlers.frame_change_post.remove(_on_frame_change_post)
    if hasattr(bpy.types.Scene, "ahsoka_dome"):
        del bpy.types.Scene.ahsoka_dome
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


if __name__ == "__main__":
    register()
