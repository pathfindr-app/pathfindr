"""
Pathfindr Celestial Ahsoka Hologram Studio — Live 540-Frame Static-Camera HUD & Shader Controls (Blender 5.3)
=============================================================================================================
Auto-registers inside `maui_heavens_ahsoka_2026_12_13.blend` (`use_module = True`).
Provides:
  1. Zero-jitter per-frame `frame_change_pre` HUD updater reading packed `maui_night_hud_540.json`:
       - 27 fixed tabular curved character slots for the arched rim clock
       - Live `STARS VISIBLE` 1st-5th magnitude counts
       - Live bottom-right `LST` & twilight phase colophon line
       - Live dynamic `MOON (22%)` -> `MOON (23%)` phase label
  2. Live Ahsoka Hologram Studio N-Panel (View3D > Sidebar > Ahsoka Holo):
       - Hologram Glow Gain, Particle Flicker, Volumetric Haze, Suspended Dust
       - Layer visibility toggles (synced viewport + render)
"""

import json
import bpy
from bpy.app.handlers import persistent

bl_info = {
    "name": "Pathfindr Celestial Ahsoka Hologram Studio",
    "author": "Pathfindr Studio",
    "version": (1, 0, 0),
    "blender": (5, 3, 0),
    "location": "View3D > Sidebar (N) > Ahsoka Holo",
    "description": "Live 18-second Maui Sunset-to-Sunrise Static-Camera Ahsoka Holographic Celestial Animation.",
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
# STRICT MONOTONIC 3D HOLOGRAPHIC DEPTH STACK (ZERO Z-FIGHTING!)
# ==============================================================================
# Sky layers float cleanly inside the recessed holographic aperture well.
# `Paper_Aperture_Bezel` sits cleanly above moving sky layers, masking rising
# and setting stars/constellations/bands with zero popping!
# Outer frame furniture + suspended floating gold dust motes hover above!
HOLO_LAYER_STACK = [
    ("graticule",        0.000040, "low",  0.000040),
    ("boundaries",       0.000040, "low",  0.000040),
    ("milky_way_ribbon", 0.000030, "flat", 0.000050),
    ("milky_way",        0.000420, "low",  0.000080),
    ("constellation_art",0.000120, "low",  0.000100),
    ("asterism",         0.000060, "low",  0.000040),
    ("gc_meridian_ko",   0.000010, "flat", 0.000050),
    ("gc_meridian",      0.000140, "low",  0.000040),
    ("gc_equator_ko",    0.000010, "flat", 0.000050),
    ("gc_equator",       0.000140, "low",  0.000040),
    ("gc_ecliptic_ko",   0.000010, "flat", 0.000050),
    ("gc_ecliptic",      0.000140, "low",  0.000040),
    ("star_knockouts",   0.000010, "flat", 0.000060),
    ("stars",            0.000360, "hero", 0.000060),
    ("planet_knockouts", 0.000010, "flat", 0.000080),
    ("planets",          0.002200, "orb",  0.000120),
    ("sky_text_ko",      0.000010, "flat", 0.000160),
    ("sky_typography",   0.000120, "font", 0.000050),
]


def compute_holo_z_state(depth_scale: float = 1.0) -> dict:
    """Strictly monotonic holographic Z stack with generous room for 3D planetary orbs."""
    d = max(0.3, float(depth_scale))
    s_low = 1.0 * d
    s_hero = 1.0 * d
    font_ext = 0.000032
    font_bev = 0.000010

    state = {}
    z_cursor = 0.000040
    for key, local_h, grp, gap in HOLO_LAYER_STACK:
        z_bot = z_cursor + gap * d
        if grp == "flat":
            z_scale, z_loc, actual_h = 1.0, z_bot, local_h
        elif grp == "low":
            z_scale, z_loc, actual_h = s_low, z_bot, local_h * s_low
        elif grp == "hero":
            z_scale, z_loc, actual_h = s_hero, z_bot, local_h * s_hero
        elif grp == "orb":
            # 3D sculpted planetary orbs centered cleanly above knockout disc
            z_scale = 1.0
            z_loc = z_bot + local_h * 0.50
            actual_h = local_h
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
    z_bezel = z_cursor + 0.000150
    state["aperture_bezel"] = {"z_bot": 0.0, "z_loc": z_bezel, "z_top": z_bezel, "z_scale": 1.0}

    # Outer frame furniture anchored flush on top of aperture bezel!
    z_rim = z_bezel + 0.000050
    state["neatline"] = {
        "z_bot": z_rim, "z_loc": z_rim, "z_top": z_rim + 0.000220, "z_scale": 1.0,
    }
    state["legend_stars"] = {
        "z_bot": z_rim + 0.000040, "z_loc": z_rim + 0.000040,
        "z_top": z_rim + 0.000260, "z_scale": 1.0,
    }
    half_hf = font_ext + font_bev
    z_f = z_rim + 0.000060
    state["frame_typography"] = {
        "z_bot": z_f, "z_loc": z_f + half_hf, "z_top": z_f + 2.0 * half_hf,
        "z_scale": 1.0, "font_extrude": font_ext, "font_bevel": font_bev,
    }
    state["suspended_dust"] = {
        "z_bot": z_f + 0.0020, "z_loc": z_f + 0.0020, "z_top": z_f + 0.0450, "z_scale": 1.0,
    }
    return state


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
    """Update the 27 fixed tabular clock slots, STARS VISIBLE counts, LST colophon, and Moon %."""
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

    # 4. Update dynamic Moon phase percentage label (`MOON (22%)` -> `MOON (23%)`)
    moon_lbl = bpy.data.objects.get("Lbl_Planet_Moon")
    if moon_lbl is not None and moon_lbl.type == "FONT":
        m_str = str(fd.get("moon_label", ""))
        if m_str and moon_lbl.data.body != m_str:
            moon_lbl.data.body = m_str


@persistent
def _on_frame_change_pre(scene, depsgraph=None):
    update_hud_for_frame(scene.frame_current)


def _set_col_vis(name: str, vis: bool):
    col = bpy.data.collections.get(name)
    if col is not None:
        col.hide_viewport = not vis
        col.hide_render = not vis


def apply_ahsoka_controls(scene=None):
    if scene is None:
        scene = bpy.context.scene
    props = getattr(scene, "ahsoka_holo", None)
    ctrl = bpy.data.objects.get("HOLO_CONTROLS")
    if props is None or ctrl is None:
        return
    ctrl["glow_gain"] = float(props.glow_gain)
    ctrl["flicker_amount"] = float(props.flicker_amount)
    ctrl["volume_density"] = float(props.volume_density)
    ctrl.update_tag()

    _set_col_vis("04_Milky_Way_Stipple", bool(props.vis_milky_way))
    _set_col_vis("05_Constellation_Illustrations", bool(props.vis_constellations))
    _set_col_vis("03_Great_Circles_Graticule", bool(props.vis_great_circles))
    _set_col_vis("07_Engraved_Stars_Planets", bool(props.vis_stars))
    _set_col_vis("08_Typography_Labels", bool(props.vis_labels))
    _set_col_vis("10_Holo_Atmosphere_Dust", bool(props.vis_atmosphere))
    try:
        if bpy.context.view_layer is not None:
            bpy.context.view_layer.update()
    except Exception:
        pass


def _on_prop_update(self, context):
    apply_ahsoka_controls(context.scene)


class AhsokaHoloProperties(bpy.types.PropertyGroup):
    glow_gain: bpy.props.FloatProperty(name="Hologram Glow Gain", default=1.0, min=0.2, max=2.5, update=_on_prop_update)
    flicker_amount: bpy.props.FloatProperty(name="Subtle Flicker", default=1.0, min=0.0, max=2.0, update=_on_prop_update)
    volume_density: bpy.props.FloatProperty(name="Volumetric Haze", default=1.0, min=0.0, max=2.5, update=_on_prop_update)
    vis_milky_way: bpy.props.BoolProperty(name="Milky Way Stardust", default=True, update=_on_prop_update)
    vis_constellations: bpy.props.BoolProperty(name="Constellation Threads", default=True, update=_on_prop_update)
    vis_great_circles: bpy.props.BoolProperty(name="Ecliptic / Equator / Grid", default=True, update=_on_prop_update)
    vis_stars: bpy.props.BoolProperty(name="Stars & Planets", default=True, update=_on_prop_update)
    vis_labels: bpy.props.BoolProperty(name="Sky Labels", default=True, update=_on_prop_update)
    vis_atmosphere: bpy.props.BoolProperty(name="Volumetrics & Gold Dust", default=True, update=_on_prop_update)


class AHSOKA_PT_holo_studio(bpy.types.Panel):
    bl_label = "Ahsoka Hologram Studio"
    bl_idname = "AHSOKA_PT_holo_studio"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Ahsoka Holo"

    def draw(self, context):
        layout = self.layout
        props = context.scene.ahsoka_holo
        box = layout.box()
        box.label(text="Holographic Energy & VFX", icon="SHADERFX")
        box.prop(props, "glow_gain", slider=True)
        box.prop(props, "flicker_amount", slider=True)
        box.prop(props, "volume_density", slider=True)
        box2 = layout.box()
        box2.label(text="Layer Visibility", icon="OUTLINER_COLLECTION")
        for attr in (
            "vis_milky_way", "vis_constellations", "vis_great_circles",
            "vis_stars", "vis_labels", "vis_atmosphere",
        ):
            box2.prop(props, attr)


_CLASSES = (AhsokaHoloProperties, AHSOKA_PT_holo_studio)


def register():
    for cls in _CLASSES:
        try:
            bpy.utils.register_class(cls)
        except ValueError:
            pass
    bpy.types.Scene.ahsoka_holo = bpy.props.PointerProperty(type=AhsokaHoloProperties)
    if _on_frame_change_pre not in bpy.app.handlers.frame_change_pre:
        bpy.app.handlers.frame_change_pre.append(_on_frame_change_pre)


def unregister():
    if _on_frame_change_pre in bpy.app.handlers.frame_change_pre:
        bpy.app.handlers.frame_change_pre.remove(_on_frame_change_pre)
    if hasattr(bpy.types.Scene, "ahsoka_holo"):
        del bpy.types.Scene.ahsoka_holo
    for cls in reversed(_CLASSES):
        try:
            bpy.utils.unregister_class(cls)
        except RuntimeError:
            pass


if __name__ == "__main__":
    register()
