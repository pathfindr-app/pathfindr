bl_info = {
    "name": "Pathfindr Relief Studio",
    "author": "Pathfindr Maps",
    "version": (2, 0, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar (N) > Pathfindr",
    "description": "Artist-first 3D cartographic & vintage relief studio: 1-click GeoTIFF/GeoPDF, Find & Pin TPS registration, Custom DEM Carto Shader, Neatline & 3D Cards, and backwards-compatible v1.0 rig controls.",
    "category": "3D View",
}

import math
from pathlib import Path

import bpy
from bpy.app.handlers import persistent
from bpy.props import (
    BoolProperty,
    EnumProperty,
    FloatProperty,
    FloatVectorProperty,
    PointerProperty,
    StringProperty,
)
from bpy.types import AddonPreferences, PropertyGroup

from . import compat, operators, panels, scene_builder, worker_bridge

_SYNCING = False


# ---------------------------------------------------------------------------
# Add-on Preferences (Portable Geospatial Engine + Tile Cache)
# ---------------------------------------------------------------------------


class PATHFINDR_AddonPreferences(AddonPreferences):
    bl_idname = __package__

    python_executable: StringProperty(
        name="Geospatial Python",
        description="Optional path to Python interpreter with rasterio, pyproj, scipy, numpy, pillow, pymupdf, requests",
        subtype="FILE_PATH",
        default="",
    )
    cache_dir: StringProperty(
        name="Cache Folder",
        description="Local disk cache for USGS 3DEP / Copernicus DEM tiles and project files (defaults to ~/.cache/pathfindr_relief)",
        subtype="DIR_PATH",
        default="",
    )

    def draw(self, context):
        layout = self.layout
        box = layout.box()
        box.label(text="Geospatial Engine", icon="WORLD_DATA")
        resolved = worker_bridge.resolve_geo_python()
        if resolved:
            box.label(text=f"Active Python: {resolved}", icon="CHECKMARK")
        else:
            box.label(text="Not configured yet — click Setup below", icon="ERROR")
        box.prop(self, "python_executable")
        box.prop(self, "cache_dir")
        row = box.row(align=True)
        row.operator("pathfindr.setup_geo_engine", icon="IMPORT")
        row.operator("pathfindr.check_geo_engine", icon="FILE_REFRESH")


# ---------------------------------------------------------------------------
# Property Update Callbacks
# ---------------------------------------------------------------------------


def _update_relief(self, context):
    if _SYNCING:
        return
    ob = compat.find_terrain_object(context)
    if ob is None:
        return
    mod = compat.find_relief_modifier(ob)
    if mod is not None:
        compat.set_gn_input(mod, "Exaggeration", float(self.exaggeration))
        compat.set_gn_input(mod, "Nonlinear Lift", float(self.nonlinear_lift))
        compat.set_gn_input(mod, "Lift Gamma", float(self.lift_gamma))
        compat.set_gn_input(mod, "Plinth (m)", float(self.plinth_m))
        compat.tag_object(ob)
    else:
        disp = compat.find_displace_modifier(ob)
        if disp is not None:
            disp.strength = float(self.exaggeration)
            compat.tag_object(ob)
        else:
            ob.scale.z = float(self.exaggeration)
            compat.tag_object(ob)

    if self.auto_lift_clouds:
        _apply_clouds(self, context)
    compat.redraw_viewports()


def _update_cards(self, context):
    if _SYNCING:
        return
    cards = compat.find_cards_object(context.scene)
    if cards is None:
        return
    cards.hide_viewport = not self.show_cards
    cards.hide_render = not self.show_cards
    scale_norm = float(context.scene.get("pathfindr_scale_norm", cards.get("pathfindr_scale_norm", 1.0)))
    target_h_km = (float(self.card_height_m) * scale_norm) / 1000.0
    mod = compat.find_cards_modifier(cards)
    if mod is not None:
        compat.set_gn_input(mod, "Card Height (km)", target_h_km)
    else:
        base_h_km = float(cards.get("pathfindr_base_card_height_km", 0.28 * scale_norm))
        cards.scale.z = (target_h_km / base_h_km) if base_h_km > 1e-6 else 1.0
    compat.tag_object(cards)
    compat.redraw_viewports()


def _update_lighting(self, context):
    if _SYNCING:
        return
    scene = context.scene
    sun_ob = compat.find_sun_object(scene)
    if sun_ob is not None:
        sun_ob.rotation_euler = compat.compass_to_sun_euler(self.sun_azimuth_deg, self.sun_elevation_deg)
        sun_ob.data.energy = float(self.sun_energy)
        sun_ob.data.angle = math.radians(float(self.sun_angle_deg))
        compat.tag_object(sun_ob)
    wnt = compat.ensure_node_tree(scene.world)
    if wnt is not None:
        bg = wnt.nodes.get("Background")
        if bg is not None and len(bg.inputs) > 1:
            bg.inputs[1].default_value = float(self.sky_strength)
    compat.redraw_viewports()


def _apply_clouds(props, context):
    scene = context.scene
    clouds = compat.find_cloud_objects(scene)
    if not clouds:
        return
    defaults = compat.get_edition_defaults(scene, compat.find_terrain_object(context))
    base_exag = float(defaults.get("land_exaggeration", 4.0))
    z_max_km = float(scene.get("pathfindr_z_max_km", 0.0))
    ratio = (float(props.exaggeration) / base_exag) if base_exag > 1e-5 else 1.0

    for co in clouds:
        co.hide_viewport = not props.show_clouds
        co.hide_render = not props.show_clouds

        base_z = float(co.get("pathfindr_base_loc_z", co.location.z))
        local_ref_km = float(co.get("pathfindr_local_terrain_km", z_max_km * 0.5))
        if props.auto_lift_clouds and local_ref_km > 0.0:
            delta_z = local_ref_km * (ratio - 1.0)
        else:
            delta_z = 0.0
        co.location.z = base_z + delta_z + float(props.cloud_altitude_offset_km)

        if co.data and co.data.materials:
            mat = co.data.materials[0]
            nt = compat.ensure_node_tree(mat)
            if nt is not None:
                for node in nt.nodes:
                    if node.type == "VOLUME_PRINCIPLED":
                        base_dens = float(co.get("pathfindr_base_density", node.inputs["Density"].default_value))
                        node.inputs["Density"].default_value = base_dens * float(props.cloud_density_mult)
        compat.tag_object(co)


def _update_clouds(self, context):
    if _SYNCING:
        return
    _apply_clouds(self, context)
    compat.redraw_viewports()


def _update_surface(self, context):
    if _SYNCING:
        return
    scene = context.scene
    mat = compat.find_surface_material(scene, compat.find_terrain_object(context))
    nt = compat.ensure_node_tree(mat)
    if nt is None:
        return

    bsdf = nt.nodes.get("Pathfindr_BSDF") or nt.nodes.get("Principled BSDF")
    if bsdf is not None:
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = float(self.paper_roughness)
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = float(self.paper_specular)

    bc = nt.nodes.get("Pathfindr_MapAdjust")
    if bc is not None:
        bc.inputs["Bright"].default_value = float(self.map_brightness)
        bc.inputs["Contrast"].default_value = float(self.map_contrast)

    mode_val = {"LITHO": 0.0, "CLAY": 1.0, "HYPSO": 2.0}.get(self.surface_mode, 0.0)
    mix_clay = nt.nodes.get("Pathfindr_MixClay")
    mix_hypso = nt.nodes.get("Pathfindr_MixHypso")
    if mix_clay is not None and mix_hypso is not None:
        mix_clay.inputs[0].default_value = 1.0 if mode_val == 1.0 else 0.0
        mix_hypso.inputs[0].default_value = 1.0 if mode_val == 2.0 else 0.0
    compat.redraw_viewports()


def _update_custom_palette(self, context):
    global _SYNCING
    if _SYNCING:
        return
    mat = compat.find_surface_material(context.scene, compat.find_terrain_object(context))
    if not compat.is_custom_material(mat):
        return
    scene_builder.apply_palette_to_custom_material(mat, self.custom_palette)
    pal = compat.CUSTOM_PALETTES.get(self.custom_palette) or compat.CUSTOM_PALETTES["PARCHMENT_OCHRE"]
    _SYNCING = True
    try:
        self.water_color = pal["water"]
        self.contour_color = pal["contour"]
    finally:
        _SYNCING = False
    _update_custom_shader(self, context)


def _update_custom_shader(self, context):
    if _SYNCING:
        return
    mat = compat.find_surface_material(context.scene, compat.find_terrain_object(context))
    if not compat.is_custom_material(mat):
        return
    nt = compat.ensure_node_tree(mat)
    if nt is None:
        return

    g_mul = nt.nodes.get("Pathfindr_PaperGrainMul")
    if g_mul is not None:
        g_mul.inputs[0].default_value = float(self.paper_grain_strength)

    rock_r = nt.nodes.get("Pathfindr_RockThreshold")
    if rock_r is not None:
        rock_r.inputs["To Max"].default_value = float(self.rock_accent_strength)

    snow_r = nt.nodes.get("Pathfindr_SnowRange")
    if snow_r is not None:
        snow_r.inputs["From Min"].default_value = min(0.97, float(self.snow_line))
        snow_r.inputs["To Max"].default_value = float(self.snow_amount)

    w_en = nt.nodes.get("Pathfindr_WaterEnable")
    if w_en is not None:
        w_en.inputs[1].default_value = 1.0 if self.water_mask_enabled else 0.0
    w_mix = nt.nodes.get("Pathfindr_WaterMix")
    if w_mix is not None:
        w_mix.inputs[7].default_value = tuple(self.water_color)

    c_int = nt.nodes.get("Pathfindr_ContourInterval")
    if c_int is not None:
        c_int.inputs[1].default_value = max(5.0, float(self.contour_interval_m))
    c_w = nt.nodes.get("Pathfindr_ContourWeight")
    if c_w is not None:
        interval_scale = min(2.5, max(0.25, 100.0 / max(10.0, float(self.contour_interval_m))))
        c_w.inputs[1].default_value = float(self.contour_weight) * interval_scale
    c_op = nt.nodes.get("Pathfindr_ContourOpacity")
    if c_op is not None:
        c_op.inputs[1].default_value = float(self.contour_opacity) if self.show_contours else 0.0
    c_mix = nt.nodes.get("Pathfindr_ContourMix")
    if c_mix is not None:
        c_mix.inputs[7].default_value = tuple(self.contour_color)

    compat.redraw_viewports()


def _update_guide(self, context):
    if _SYNCING:
        return
    guide = compat.find_dem_guide(context.scene)
    if guide is None:
        return
    guide.hide_viewport = not self.show_dem_guide
    if guide.data and guide.data.materials:
        nt = compat.ensure_node_tree(guide.data.materials[0])
        if nt is not None:
            bsdf = nt.nodes.get("Guide_BSDF")
            if bsdf is not None and "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = float(self.guide_opacity)
    compat.tag_object(guide)
    compat.redraw_viewports()


# ---------------------------------------------------------------------------
# Sync scene -> UI properties (non-destructive)
# ---------------------------------------------------------------------------


def sync_props_from_scene(scene):
    global _SYNCING
    if scene is None or not hasattr(scene, "pathfindr_relief"):
        return
    props = scene.pathfindr_relief
    _SYNCING = True
    try:
        ob = None
        for o in scene.objects:
            if o.type == "MESH" and (o.get("pathfindr_role") == "terrain" or o.name == "PathfindrVintageReliefObj"):
                ob = o
                break
        if ob is not None:
            mod = compat.find_relief_modifier(ob)
            if mod is not None:
                v_exag = compat.get_gn_input(mod, "Exaggeration")
                v_nl = compat.get_gn_input(mod, "Nonlinear Lift")
                v_gam = compat.get_gn_input(mod, "Lift Gamma")
                v_pl = compat.get_gn_input(mod, "Plinth (m)")
                if v_exag is not None:
                    props.exaggeration = float(v_exag)
                if v_nl is not None:
                    props.nonlinear_lift = float(v_nl)
                if v_gam is not None:
                    props.lift_gamma = float(v_gam)
                if v_pl is not None:
                    props.plinth_m = float(v_pl)
            else:
                disp = compat.find_displace_modifier(ob)
                props.exaggeration = float(disp.strength) if disp is not None else float(ob.scale.z)

        cards = compat.find_cards_object(scene)
        if cards is not None:
            props.show_cards = not cards.hide_viewport
            scale_norm = float(scene.get("pathfindr_scale_norm", cards.get("pathfindr_scale_norm", 1.0)))
            cmod = compat.find_cards_modifier(cards)
            if cmod is not None:
                ch_km = compat.get_gn_input(cmod, "Card Height (km)")
                if ch_km is not None and scale_norm > 1e-6:
                    props.card_height_m = float(ch_km) * 1000.0 / scale_norm
            else:
                base_h_m = float(cards.get("pathfindr_base_card_height_m", 280.0))
                props.card_height_m = base_h_m * float(cards.scale.z)

        sun_ob = compat.find_sun_object(scene)
        if sun_ob is not None:
            az, el = compat.sun_euler_to_compass(sun_ob.rotation_euler)
            props.sun_azimuth_deg = az
            props.sun_elevation_deg = el
            props.sun_energy = float(sun_ob.data.energy)
            props.sun_angle_deg = math.degrees(float(sun_ob.data.angle))
        wnt = compat.ensure_node_tree(scene.world)
        if wnt is not None:
            bg = wnt.nodes.get("Background")
            if bg is not None and len(bg.inputs) > 1:
                props.sky_strength = float(bg.inputs[1].default_value)

        clouds = compat.find_cloud_objects(scene)
        if clouds:
            props.show_clouds = not clouds[0].hide_viewport
            props.cloud_altitude_offset_km = 0.0
            props.cloud_density_mult = 1.0

        guide = compat.find_dem_guide(scene)
        if guide is not None:
            props.show_dem_guide = not guide.hide_viewport

        mat = compat.find_surface_material(scene, ob)
        nt = compat.ensure_node_tree(mat)
        if nt is not None:
            bsdf = nt.nodes.get("Pathfindr_BSDF") or nt.nodes.get("Principled BSDF")
            if bsdf is not None:
                if "Roughness" in bsdf.inputs:
                    props.paper_roughness = float(bsdf.inputs["Roughness"].default_value)
                if "Specular IOR Level" in bsdf.inputs:
                    props.paper_specular = float(bsdf.inputs["Specular IOR Level"].default_value)
            bc = nt.nodes.get("Pathfindr_MapAdjust")
            if bc is not None:
                props.map_brightness = float(bc.inputs["Bright"].default_value)
                props.map_contrast = float(bc.inputs["Contrast"].default_value)
            mix_clay = nt.nodes.get("Pathfindr_MixClay")
            mix_hypso = nt.nodes.get("Pathfindr_MixHypso")
            if mix_hypso is not None and mix_hypso.inputs[0].default_value > 0.5:
                props.surface_mode = "HYPSO"
            elif mix_clay is not None and mix_clay.inputs[0].default_value > 0.5:
                props.surface_mode = "CLAY"
            else:
                props.surface_mode = "LITHO"

            if compat.is_custom_material(mat):
                g_mul = nt.nodes.get("Pathfindr_PaperGrainMul")
                if g_mul is not None:
                    props.paper_grain_strength = float(g_mul.inputs[0].default_value)
                rock_r = nt.nodes.get("Pathfindr_RockThreshold")
                if rock_r is not None:
                    props.rock_accent_strength = float(rock_r.inputs["To Max"].default_value)
                snow_r = nt.nodes.get("Pathfindr_SnowRange")
                if snow_r is not None:
                    props.snow_line = float(snow_r.inputs["From Min"].default_value)
                    props.snow_amount = float(snow_r.inputs["To Max"].default_value)
                w_en = nt.nodes.get("Pathfindr_WaterEnable")
                if w_en is not None:
                    props.water_mask_enabled = bool(w_en.inputs[1].default_value > 0.5)
                w_mix = nt.nodes.get("Pathfindr_WaterMix")
                if w_mix is not None:
                    props.water_color = tuple(w_mix.inputs[7].default_value)
                c_int = nt.nodes.get("Pathfindr_ContourInterval")
                if c_int is not None:
                    props.contour_interval_m = float(c_int.inputs[1].default_value)
                c_w = nt.nodes.get("Pathfindr_ContourWeight")
                if c_w is not None:
                    props.contour_weight = float(c_w.inputs[1].default_value)
                c_op = nt.nodes.get("Pathfindr_ContourOpacity")
                if c_op is not None:
                    op_v = float(c_op.inputs[1].default_value)
                    props.show_contours = op_v > 0.01
                    if op_v > 0.01:
                        props.contour_opacity = op_v
                c_mix = nt.nodes.get("Pathfindr_ContourMix")
                if c_mix is not None:
                    props.contour_color = tuple(c_mix.inputs[7].default_value)
    finally:
        _SYNCING = False


@persistent
def _on_load_post(_dummy):
    for scene in bpy.data.scenes:
        sync_props_from_scene(scene)


# ---------------------------------------------------------------------------
# PropertyGroup (v1.0 Preserved + v2.0 Controls)
# ---------------------------------------------------------------------------


class PATHFINDR_PG_ReliefSettings(PropertyGroup):
    # --- v2.0 Import / Geo / Pin / Custom Controls ---
    workflow_tab: EnumProperty(
        name="Workflow",
        items=[
            ("GEOREF", "Georef", "1-Click Georeferenced GeoTIFF / GeoPDF"),
            ("UNGEOREF", "Un-Georef", "Plain Scan -> Find & Pin"),
            ("CUSTOM", "Custom", "New Original DEM Relief Map"),
        ],
        default="GEOREF",
    )
    source_file: StringProperty(
        name="Map File",
        description="Path to a vintage GeoTIFF, USGS GeoPDF, or plain image scan",
        subtype="FILE_PATH",
        default="",
    )
    mesh_res_preset: EnumProperty(
        name="Mesh Resolution",
        items=[
            ("DRAFT_1200", "Draft (1200 px)", "Fast 1200px long-edge mesh for rapid iteration"),
            ("STUDIO_2000", "Studio (2000 px)", "Balanced 2000px long-edge mesh for crisp relief"),
            ("PRINT_3200", "Print Master (3200 px)", "Ultra-dense 3200px long-edge mesh for 24x36 prints"),
        ],
        default="STUDIO_2000",
    )
    dem_source: EnumProperty(
        name="DEM Source",
        items=[
            ("auto", "Auto (3DEP US / GLO-30 Global)", "USGS 3DEP 10m inside US, Copernicus GLO-30 worldwide"),
            ("usgs_3dep", "USGS 3DEP 10m", "Prefer USGS 3DEP 1/3-arcsec"),
            ("copernicus", "Copernicus GLO-30", "Global 30m Copernicus DEM"),
            ("terrarium", "AWS Terrarium", "Global Mapzen Terrarium elevation tiles"),
        ],
        default="auto",
    )
    flat_field_leveling: FloatProperty(
        name="Paper Flat-Field",
        description="Gentle scan lighting leveling while preserving archival warmth",
        default=0.35,
        min=0.0,
        max=0.85,
        step=5,
        precision=2,
    )
    place_query: StringProperty(
        name="Place Search",
        description="Search a mountain, park, island, or town via Nominatim",
        default="",
    )
    custom_title: StringProperty(name="Map Title", default="")
    last_geocode_title: StringProperty(default="")
    geocode_status: StringProperty(default="")
    bbox_west: FloatProperty(name="West Lon", default=-110.90, min=-180.0, max=180.0, precision=4)
    bbox_south: FloatProperty(name="South Lat", default=43.65, min=-85.0, max=85.0, precision=4)
    bbox_east: FloatProperty(name="East Lon", default=-110.70, min=-180.0, max=180.0, precision=4)
    bbox_north: FloatProperty(name="North Lat", default=43.85, min=-85.0, max=85.0, precision=4)
    aspect_preset: EnumProperty(
        name="Print Aspect",
        items=[
            ("24x36", "24x36 Portrait", "Prodigi 24x36 in (2:3)"),
            ("36x24", "36x24 Landscape", "Prodigi 36x24 in (3:2)"),
            ("18x24", "18x24 Portrait", "Prodigi 18x24 in (3:4)"),
            ("24x18", "24x18 Landscape", "Prodigi 24x18 in (4:3)"),
            ("12x16", "12x16 Portrait", "Prodigi 12x16 in (3:4)"),
            ("24x32", "24x32 Portrait", "Prodigi 24x32 in (3:4)"),
            ("auto", "Native / Auto", "Match exact map bounds aspect"),
        ],
        default="24x36",
    )
    padding_pct: FloatProperty(
        name="Margin Padding %",
        default=10.0,
        min=0.0,
        max=50.0,
        step=100,
        precision=1,
    )
    camera_fit_mode: EnumProperty(
        name="Camera Fit",
        items=[
            ("FIT_SHEET", "Fit Whole Sheet", "Keep entire sheet inside camera frame"),
            ("CROP_ASPECT", "Fill Print Aspect", "Zoom OrthoPlateCam tightly to fill chosen Prodigi aspect"),
        ],
        default="FIT_SHEET",
    )

    # Pin & Align
    show_dem_guide: BoolProperty(
        name="Show Guide",
        default=True,
        update=_update_guide,
    )
    guide_opacity: FloatProperty(
        name="Guide Opacity",
        default=0.45,
        min=0.0,
        max=1.0,
        step=5,
        precision=2,
        update=_update_guide,
    )
    pin_warp_status: StringProperty(default="")

    # Neatline Mask
    neatline_bevel_px: FloatProperty(
        name="Neatline Bevel (px)",
        description="Edge transition smoothness at the neatline border",
        default=1.5,
        min=0.0,
        max=8.0,
        step=25,
        precision=1,
    )

    # Custom Original Map Procedural Shader
    custom_palette: EnumProperty(
        name="Palette",
        items=[(k, v["label"], v["label"]) for k, v in compat.CUSTOM_PALETTES.items()],
        default="PARCHMENT_OCHRE",
        update=_update_custom_palette,
    )
    paper_grain_strength: FloatProperty(
        name="Rag Paper Grain",
        default=0.45,
        min=0.0,
        max=1.0,
        step=5,
        precision=2,
        update=_update_custom_shader,
    )
    rock_accent_strength: FloatProperty(
        name="Cliff / Slope Accent",
        default=0.45,
        min=0.0,
        max=1.0,
        step=5,
        precision=2,
        update=_update_custom_shader,
    )
    snow_line: FloatProperty(
        name="Ridge / Snow Line",
        default=0.72,
        min=0.10,
        max=0.98,
        step=2,
        precision=2,
        update=_update_custom_shader,
    )
    snow_amount: FloatProperty(
        name="Ridge / Snow Tint",
        default=0.55,
        min=0.0,
        max=1.0,
        step=5,
        precision=2,
        update=_update_custom_shader,
    )
    water_mask_enabled: BoolProperty(
        name="Water / Ocean Mask",
        default=True,
        update=_update_custom_shader,
    )
    water_color: FloatVectorProperty(
        name="Water Color",
        subtype="COLOR",
        size=4,
        default=(0.16, 0.28, 0.34, 1.0),
        min=0.0,
        max=1.0,
        update=_update_custom_shader,
    )
    show_contours: BoolProperty(
        name="Elevation Contours",
        default=False,
        update=_update_custom_shader,
    )
    contour_interval_m: FloatProperty(
        name="Interval (m)",
        default=100.0,
        min=5.0,
        max=1000.0,
        step=500,
        precision=0,
        update=_update_custom_shader,
    )
    contour_weight: FloatProperty(
        name="Line Weight",
        default=0.75,
        min=0.1,
        max=3.0,
        step=10,
        precision=2,
        update=_update_custom_shader,
    )
    contour_opacity: FloatProperty(
        name="Contour Opacity",
        default=0.55,
        min=0.0,
        max=1.0,
        step=5,
        precision=2,
        update=_update_custom_shader,
    )
    contour_color: FloatVectorProperty(
        name="Contour Color",
        subtype="COLOR",
        size=4,
        default=(0.20, 0.16, 0.13, 1.0),
        min=0.0,
        max=1.0,
        update=_update_custom_shader,
    )

    # --- v1.0 Preserved Properties (DO NOT RENAME) ---
    exaggeration: FloatProperty(
        name="Relief Exaggeration",
        description="Vertical relief exaggeration multiplier (1.0x = true physical elevation scale)",
        default=4.2,
        min=0.0,
        max=25.0,
        soft_min=0.0,
        soft_max=10.0,
        step=10,
        precision=2,
        subtype="FACTOR",
        update=_update_relief,
    )
    nonlinear_lift: FloatProperty(
        name="Valley / Footstep Lift",
        description="Pathfindr nonlinear power-curve lift that makes gentle ridges and foothills pop without spiking peaks",
        default=0.16,
        min=0.0,
        max=1.0,
        soft_min=0.0,
        soft_max=0.5,
        step=1,
        precision=3,
        update=_update_relief,
    )
    lift_gamma: FloatProperty(
        name="Lift Curve (Gamma)",
        description="Exponent for nonlinear elevation lift (lower = stronger foothill boost, Pathfindr default = 0.62)",
        default=0.62,
        min=0.20,
        max=1.60,
        soft_min=0.35,
        soft_max=1.10,
        step=2,
        precision=2,
        update=_update_relief,
    )
    plinth_m: FloatProperty(
        name="Coastal / Base Plinth (m)",
        description="Architectural shoreline or base step height in physical meters",
        default=0.0,
        min=0.0,
        max=500.0,
        soft_min=0.0,
        soft_max=200.0,
        step=50,
        precision=1,
        update=_update_relief,
    )
    show_cards: BoolProperty(
        name="Show 3D Cards",
        description="Toggle 3D beveled legend swatch tiles and detail insets",
        default=True,
        update=_update_cards,
    )
    card_height_m: FloatProperty(
        name="Card Height (m)",
        description="Uniform height of beveled 3D legend swatches and detail insets (scaled cleanly to sheet width)",
        default=280.0,
        min=0.0,
        max=1200.0,
        soft_min=0.0,
        soft_max=600.0,
        step=100,
        precision=0,
        update=_update_cards,
    )
    sun_azimuth_deg: FloatProperty(
        name="Sun Azimuth (°)",
        description="Compass bearing the sun shines FROM (0=N, 90=E, 180=S, 270=W, 312=NW Pathfindr Signature)",
        default=312.0,
        min=0.0,
        max=360.0,
        step=100,
        precision=1,
        update=_update_lighting,
    )
    sun_elevation_deg: FloatProperty(
        name="Sun Elevation (°)",
        description="Sun angle above the horizon (lower = longer, more dramatic raking shadows)",
        default=24.0,
        min=3.0,
        max=85.0,
        soft_min=8.0,
        soft_max=65.0,
        step=50,
        precision=1,
        update=_update_lighting,
    )
    sun_angle_deg: FloatProperty(
        name="Sun Softness (°)",
        description="Solar disc angular diameter (larger = softer penumbra shadows, Pathfindr default = 5.0°)",
        default=5.0,
        min=0.2,
        max=25.0,
        soft_min=0.5,
        soft_max=14.0,
        step=25,
        precision=1,
        update=_update_lighting,
    )
    sun_energy: FloatProperty(
        name="Sun Strength",
        description="Key sun lamp irradiance",
        default=2.7,
        min=0.0,
        max=15.0,
        soft_min=0.5,
        soft_max=6.0,
        step=10,
        precision=2,
        update=_update_lighting,
    )
    sky_strength: FloatProperty(
        name="Sky Fill Strength",
        description="Slate-indigo ambient sky fill strength (controls shadow depth)",
        default=0.5,
        min=0.0,
        max=4.0,
        soft_min=0.05,
        soft_max=1.5,
        step=5,
        precision=2,
        update=_update_lighting,
    )
    show_clouds: BoolProperty(
        name="Show Volumetric Clouds",
        description="Toggle CC0 OpenVDB alpine clouds",
        default=True,
        update=_update_clouds,
    )
    auto_lift_clouds: BoolProperty(
        name="Auto-Lift Clouds with Relief",
        description="Automatically raise/lower clouds when dragging Relief Exaggeration to preserve summit clearance",
        default=True,
        update=_update_clouds,
    )
    cloud_altitude_offset_km: FloatProperty(
        name="Cloud Altitude Offset (km)",
        description="Manual vertical offset applied to all VDB cloud banks",
        default=0.0,
        min=-10.0,
        max=25.0,
        soft_min=-3.0,
        soft_max=8.0,
        step=10,
        precision=2,
        update=_update_clouds,
    )
    cloud_density_mult: FloatProperty(
        name="Cloud Density Scale",
        description="Multiplier on volumetric cloud optical density",
        default=1.0,
        min=0.05,
        max=5.0,
        soft_min=0.2,
        soft_max=2.5,
        step=5,
        precision=2,
        update=_update_clouds,
    )
    surface_mode: EnumProperty(
        name="Surface Mode",
        description="Switch between map surface, neutral clay shading pass, and elevation heatmap QA",
        items=[
            ("LITHO", "Map Art", "Vintage lithograph or procedural custom carto shader"),
            ("CLAY", "Clay Pass", "Neutral matte rag-paper shading pass"),
            ("HYPSO", "Elevation QA", "Hypsometric elevation color ramp for inspecting relief curves"),
        ],
        default="LITHO",
        update=_update_surface,
    )
    paper_roughness: FloatProperty(
        name="Paper Roughness",
        description="Matte archival cotton-rag roughness (Pathfindr default = 0.93)",
        default=0.93,
        min=0.2,
        max=1.0,
        step=2,
        precision=2,
        update=_update_surface,
    )
    paper_specular: FloatProperty(
        name="Paper Specular",
        description="Specular IOR level (Pathfindr default = 0.08)",
        default=0.08,
        min=0.0,
        max=0.5,
        step=1,
        precision=2,
        update=_update_surface,
    )
    map_brightness: FloatProperty(
        name="Map Brightness",
        description="Fine brightness trim on the vintage plate texture",
        default=0.0,
        min=-0.4,
        max=0.4,
        step=2,
        precision=2,
        update=_update_surface,
    )
    map_contrast: FloatProperty(
        name="Map Contrast",
        description="Fine contrast trim on the vintage plate texture",
        default=0.0,
        min=-0.4,
        max=0.4,
        step=2,
        precision=2,
        update=_update_surface,
    )


CLASSES = (
    PATHFINDR_AddonPreferences,
    PATHFINDR_PG_ReliefSettings,
    *operators.CLASSES,
    *panels.CLASSES,
)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)
    bpy.types.Scene.pathfindr_relief = PointerProperty(type=PATHFINDR_PG_ReliefSettings)
    if _on_load_post not in bpy.app.handlers.load_post:
        bpy.app.handlers.load_post.append(_on_load_post)


def unregister():
    if _on_load_post in bpy.app.handlers.load_post:
        bpy.app.handlers.load_post.remove(_on_load_post)
    if hasattr(bpy.types.Scene, "pathfindr_relief"):
        del bpy.types.Scene.pathfindr_relief
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
