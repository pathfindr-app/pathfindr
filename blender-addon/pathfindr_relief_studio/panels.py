"""
Pathfindr Relief Studio v2.0 — Sidebar N-Panel UI
"""

from __future__ import annotations

from bpy.types import Panel

from . import compat, worker_bridge


class PATHFINDR_PT_ImportNewMapPanel(Panel):
    bl_label = "Import / New Map"
    bl_idname = "PATHFINDR_PT_import_new"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"

    def draw(self, context):
        layout = self.layout
        props = context.scene.pathfindr_relief

        # Geospatial Engine health banner
        if not worker_bridge.resolve_geo_python():
            warn = layout.box()
            warn.label(text="Geospatial Engine Required", icon="ERROR")
            warn.operator("pathfindr.setup_geo_engine", icon="IMPORT")
            warn.operator("pathfindr.check_geo_engine", icon="FILE_REFRESH")

        # Mode switcher
        row = layout.row(align=True)
        row.prop(props, "workflow_tab", expand=True)

        if props.workflow_tab == "GEOREF":
            box = layout.box()
            box.label(text="GeoTIFF / GeoPDF (1-Click)", icon="WORLD_DATA")
            box.prop(props, "source_file", text="File")
            col = box.column(align=True)
            col.prop(props, "mesh_res_preset", text="Mesh")
            col.prop(props, "dem_source", text="DEM")
            col.prop(props, "flat_field_leveling", text="Paper Level", slider=True)
            go = box.row()
            go.scale_y = 1.35
            go.operator("pathfindr.build_georef_map", icon="MOD_DISPLACE")

        elif props.workflow_tab == "UNGEOREF":
            box = layout.box()
            box.label(text="Plain Scan (Find & Pin)", icon="IMAGE_DATA")
            box.prop(props, "source_file", text="Scan")
            col = box.column(align=True)
            col.prop(props, "mesh_res_preset", text="Mesh")
            col.prop(props, "flat_field_leveling", text="Paper Level", slider=True)
            go = box.row()
            go.scale_y = 1.3
            go.operator("pathfindr.load_ungeoref_scan", icon="IMAGE_PLANE")
            sub = box.row()
            sub.scale_y = 0.8
            sub.label(text="Next: open 'Pin & Align' below", icon="DOWNARROW_HLT")

        else:  # CUSTOM
            box = layout.box()
            box.label(text="Custom Original Relief", icon="RNDCURVE")
            row_q = box.row(align=True)
            row_q.prop(props, "place_query", text="")
            row_q.operator("pathfindr.search_place", text="", icon="VIEWZOOM")
            if props.geocode_status:
                sub = box.row()
                sub.scale_y = 0.75
                sub.label(text=props.geocode_status[:44], icon="CHECKMARK")

            box.prop(props, "custom_title", text="Title")
            grid = box.grid_flow(row_major=True, columns=2, align=True)
            grid.prop(props, "bbox_west", text="W")
            grid.prop(props, "bbox_east", text="E")
            grid.prop(props, "bbox_south", text="S")
            grid.prop(props, "bbox_north", text="N")

            col = box.column(align=True)
            col.prop(props, "aspect_preset", text="Aspect")
            col.prop(props, "padding_pct", text="Margin %", slider=True)
            col.prop(props, "mesh_res_preset", text="Mesh")
            col.prop(props, "dem_source", text="DEM")
            col.prop(props, "custom_palette", text="Palette")
            go = box.row()
            go.scale_y = 1.35
            go.operator("pathfindr.build_custom_map", icon="MESH_GRID")


class PATHFINDR_PT_PinAlignPanel(Panel):
    bl_label = "Pin & Align"
    bl_idname = "PATHFINDR_PT_pin_align"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"
    bl_options = {"DEFAULT_CLOSED"}

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        props = scene.pathfindr_relief

        box = layout.box()
        box.label(text="1. Reference DEM Guide", icon="VIEWZOOM")
        row_q = box.row(align=True)
        row_q.prop(props, "place_query", text="")
        row_q.operator("pathfindr.search_place", text="", icon="VIEWZOOM")

        grid = box.grid_flow(row_major=True, columns=2, align=True)
        grid.prop(props, "bbox_west", text="W")
        grid.prop(props, "bbox_east", text="E")
        grid.prop(props, "bbox_south", text="S")
        grid.prop(props, "bbox_north", text="N")
        box.prop(props, "dem_source", text="DEM")
        box.operator("pathfindr.fetch_dem_guide", icon="MOD_OCEAN")

        guide_ob = compat.find_dem_guide(scene)
        if guide_ob is not None:
            g_row = box.row(align=True)
            g_row.prop(props, "show_dem_guide", toggle=True, icon="HIDE_OFF" if props.show_dem_guide else "HIDE_ON")
            g_row.prop(props, "guide_opacity", text="Opacity", slider=True)

        layout.separator(factor=0.3)
        box2 = layout.box()
        box2.label(text="2. Pin Landmarks or 4 Corners", icon="TRACKER")
        row_c = box2.row(align=True)
        row_c.operator("pathfindr.spawn_corner_pins", text="4 Corners", icon="SELECT_SET")
        op_wc = row_c.operator("pathfindr.warp_dem_to_pins", text="Warp 4 Corners", icon="MOD_WARP")
        op_wc.mode = "CORNERS"

        row_p = box2.row(align=True)
        row_p.operator("pathfindr.add_pin_pair", text="Add Pin Pair", icon="ADD")
        row_p.operator("pathfindr.clear_pins", text="", icon="TRASH")

        n_pairs = len(compat.find_pin_pairs(scene))
        n_corners = len(compat.find_corner_pins(scene))
        info = box2.row()
        info.scale_y = 0.8
        info.label(text=f"Active: {n_pairs} pin pair(s) | {n_corners} corner pin(s)")

        go = box2.row()
        go.scale_y = 1.3
        op_wp = go.operator("pathfindr.warp_dem_to_pins", text="Warp DEM to Pins", icon="CHECKMARK")
        op_wp.mode = "AUTO"

        if props.pin_warp_status:
            st = box2.row()
            st.scale_y = 0.78
            st.label(text=props.pin_warp_status[:48], icon="INFO")


class PATHFINDR_PT_NeatlineCardsPanel(Panel):
    bl_label = "Neatline & 3D Cards"
    bl_idname = "PATHFINDR_PT_neatline_cards"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"
    bl_options = {"DEFAULT_CLOSED"}

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        props = scene.pathfindr_relief

        box_n = layout.box()
        box_n.label(text="Neatline Margin Mask", icon="MOD_MASK")
        box_n.operator("pathfindr.create_neatline_frame", icon="MESH_PLANE")
        box_n.prop(props, "neatline_bevel_px", slider=True)
        row_n = box_n.row(align=True)
        row_n.operator("pathfindr.apply_neatline_mask", icon="CHECKMARK")
        row_n.operator("pathfindr.reset_neatline_mask", text="Full Sheet", icon="LOOP_BACK")

        layout.separator(factor=0.3)
        box_c = layout.box()
        box_c.label(text="3D Legend & Inset Cards", icon="MOD_SOLIDIFY")
        row_g = box_c.row(align=True)
        row_g.operator("pathfindr.add_card_box", icon="ADD")
        row_g.operator("pathfindr.toggle_card_guides", text="", icon="HIDE_OFF")

        n_guides = len(compat.find_card_guides(scene))
        if n_guides > 0:
            sub = box_c.row()
            sub.scale_y = 0.8
            sub.label(text=f"{n_guides} card guide box(es) in 02b_Card_Guides")
            box_c.operator("pathfindr.bake_3d_cards", icon="MESH_CUBE")

        cards_ob = compat.find_cards_object(scene)
        if cards_ob is not None:
            box_c.prop(props, "show_cards", toggle=True, icon="MOD_SOLIDIFY")
            col = box_c.column(align=True)
            col.enabled = props.show_cards
            col.prop(props, "card_height_m", slider=True)
            row = col.row(align=True)
            for lbl, val in (("Flat", 0.0), ("150m", 150.0), ("280m", 280.0), ("450m", 450.0)):
                op = row.operator("pathfindr.set_card_height_preset", text=lbl)
                op.value = val


class PATHFINDR_PT_ReliefShadingPanel(Panel):
    bl_label = "Relief & Shading"
    bl_idname = "PATHFINDR_PT_relief_shading"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        props = scene.pathfindr_relief
        terrain_ob = compat.find_terrain_object(context)
        mod = compat.find_relief_modifier(terrain_ob)

        ed_id = scene.get("pathfindr_edition_id") or (terrain_ob.get("pathfindr_edition_id") if terrain_ob else None)
        ed_title = scene.get("pathfindr_edition_title")
        header_box = layout.box()
        if ed_id:
            header_box.label(text=str(ed_id), icon="WORLD_DATA")
            if ed_title:
                sub = header_box.row()
                sub.scale_y = 0.75
                sub.label(text=str(ed_title)[:44])
        elif terrain_ob is not None:
            mode_txt = "Displace" if compat.find_displace_modifier(terrain_ob) else "Z-Scale"
            header_box.label(text=f"Mesh ({mode_txt}): {terrain_ob.name}", icon="MESH_GRID")
        else:
            header_box.label(text="Import or create a map above", icon="INFO")
            return

        # Hero Exaggeration Slider
        col = layout.column(align=True)
        big = col.row(align=True)
        big.scale_y = 1.4
        big.prop(props, "exaggeration", text="Relief Exaggeration", slider=True)

        row = col.row(align=True)
        for lbl, val in (("Flat", 0.0), ("1x", 1.0), ("2.5x", 2.5), ("4x", 4.0), ("6x", 6.0), ("8x", 8.0)):
            op = row.operator("pathfindr.set_exaggeration_preset", text=lbl)
            op.value = val

        if mod is not None:
            layout.separator(factor=0.3)
            box = layout.box()
            box.label(text="Relief Curve & Plinth", icon="FCURVE")
            c = box.column(align=True)
            c.prop(props, "nonlinear_lift", slider=True)
            c.prop(props, "lift_gamma", slider=True)
            c.prop(props, "plinth_m", slider=True)

            z_max_km = float(scene.get("pathfindr_z_max_km", 0.0))
            w_km = float(scene.get("pathfindr_width_km", 0.0))
            h_km = float(scene.get("pathfindr_height_km", 0.0))
            if z_max_km > 0.0:
                peak_km = (z_max_km + props.nonlinear_lift * z_max_km) * props.exaggeration + props.plinth_m / 1000.0
                span_km = max(1e-3, max(w_km, h_km))
                ratio_pct = (peak_km / span_km) * 100.0
                info = box.column(align=True)
                info.scale_y = 0.8
                info.label(text=f"Peak Relief: {peak_km:.2f} km ({ratio_pct:.1f}% of sheet)")
                info.label(text=f"True 1x dZ: {z_max_km * 1000.0:.0f} m  |  {w_km:.1f}x{h_km:.1f} km")

        layout.separator(factor=0.3)
        mat = compat.find_surface_material(scene, terrain_ob)
        is_custom = compat.is_custom_material(mat)
        sbox = layout.box()
        sbox.label(text="Surface & Paper", icon="MATERIAL")
        srow = sbox.row(align=True)
        srow.prop(props, "surface_mode", expand=True)
        scol = sbox.column(align=True)
        scol.prop(props, "paper_roughness", slider=True)
        scol.prop(props, "paper_specular", slider=True)

        if is_custom:
            scol.separator(factor=0.3)
            scol.prop(props, "custom_palette", text="Palette")
            scol.prop(props, "paper_grain_strength", slider=True)
            scol.prop(props, "rock_accent_strength", slider=True)
            scol.prop(props, "snow_line", slider=True)
            scol.prop(props, "snow_amount", slider=True)

            wbox = sbox.box()
            wrow = wbox.row(align=True)
            wrow.prop(props, "water_mask_enabled", toggle=True)
            wrow.prop(props, "water_color", text="")

            cbox = sbox.box()
            crow = cbox.row(align=True)
            crow.prop(props, "show_contours", toggle=True, icon="MESH_CIRCLE")
            crow.prop(props, "contour_color", text="")
            if props.show_contours:
                ccol = cbox.column(align=True)
                ccol.prop(props, "contour_interval_m")
                ccol.prop(props, "contour_weight", slider=True)
                ccol.prop(props, "contour_opacity", slider=True)
        else:
            scol.prop(props, "map_brightness", slider=True)
            scol.prop(props, "map_contrast", slider=True)

        layout.separator(factor=0.3)
        r_btn = layout.row(align=True)
        r_btn.operator("pathfindr.reset_defaults", icon="LOOP_BACK")
        r_btn.operator("pathfindr.sync_from_scene", text="", icon="FILE_REFRESH")


class PATHFINDR_PT_LightingCloudsPanel(Panel):
    bl_label = "Lighting & Clouds"
    bl_idname = "PATHFINDR_PT_lighting_clouds"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"
    bl_options = {"DEFAULT_CLOSED"}

    def draw(self, context):
        layout = self.layout
        scene = context.scene
        props = scene.pathfindr_relief

        col = layout.column(align=True)
        col.prop(props, "sun_azimuth_deg", slider=True)
        row = col.row(align=True)
        for lbl, az in (("NW 312°", 312.0), ("W 270°", 270.0), ("WSW 240°", 240.0), ("SW 225°", 225.0)):
            op = row.operator("pathfindr.set_sun_azimuth_preset", text=lbl)
            op.azimuth = az

        col2 = layout.column(align=True)
        col2.prop(props, "sun_elevation_deg", slider=True)
        col2.prop(props, "sun_angle_deg", slider=True)
        col2.prop(props, "sun_energy", slider=True)
        col2.prop(props, "sky_strength", slider=True)

        layout.separator(factor=0.4)
        cbox = layout.box()
        cbox.label(text="Volumetric Clouds (OpenVDB)", icon="VOLUME_DATA")
        cbox.operator("pathfindr.import_vdb_cloud", icon="IMPORT")
        clouds = compat.find_cloud_objects(scene)
        if clouds:
            cbox.prop(props, "show_clouds", toggle=True)
            ccol = cbox.column(align=True)
            ccol.enabled = props.show_clouds
            ccol.prop(props, "auto_lift_clouds")
            ccol.prop(props, "cloud_altitude_offset_km", slider=True)
            ccol.prop(props, "cloud_density_mult", slider=True)


class PATHFINDR_PT_PrintCameraPanel(Panel):
    bl_label = "Print Camera & Export"
    bl_idname = "PATHFINDR_PT_print_export"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Pathfindr"
    bl_options = {"DEFAULT_CLOSED"}

    def draw(self, context):
        layout = self.layout
        props = context.scene.pathfindr_relief

        box = layout.box()
        box.label(text="Print Aspect & Camera", icon="CAMERA_DATA")
        box.prop(props, "aspect_preset", text="Prodigi")
        box.prop(props, "camera_fit_mode", text="Fit")
        box.operator("pathfindr.apply_print_aspect", icon="LOCKED")

        layout.separator(factor=0.3)
        row = layout.row(align=True)
        for lbl, mode in (("Top Print", "CAMERA"), ("3/4 Relief", "ISO34"), ("Profile", "SIDE")):
            op = row.operator("pathfindr.set_view_preset", text=lbl)
            op.mode = mode

        row2 = layout.row(align=True)
        for lbl, sh in (("Solid", "SOLID"), ("Material", "MATERIAL"), ("Cycles", "RENDERED")):
            op = row2.operator("pathfindr.set_viewport_shading", text=lbl)
            op.shading = sh

        layout.separator(factor=0.4)
        layout.operator("pathfindr.render_quick_preview", icon="RENDER_STILL")
        layout.operator("pathfindr.render_print_master", icon="OUTPUT")


CLASSES = (
    PATHFINDR_PT_ImportNewMapPanel,
    PATHFINDR_PT_PinAlignPanel,
    PATHFINDR_PT_NeatlineCardsPanel,
    PATHFINDR_PT_ReliefShadingPanel,
    PATHFINDR_PT_LightingCloudsPanel,
    PATHFINDR_PT_PrintCameraPanel,
)
