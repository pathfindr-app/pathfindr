"""
Pathfindr Relief Studio v2.0 — Blender Operators
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import tempfile
from pathlib import Path
from typing import List

import bpy
from bpy.props import EnumProperty, FloatProperty, IntProperty, StringProperty
from bpy.types import Operator
from mathutils import Euler, Vector

from . import compat, scene_builder, worker_bridge


def _mesh_long_from_preset(preset: str) -> int:
    return {"DRAFT_1200": 1200, "STUDIO_2000": 2000, "PRINT_3200": 3200}.get(preset, 2000)


def _active_work_dir(scene) -> Path:
    raw = str(scene.get("pathfindr_work_dir") or "").strip()
    if raw:
        p = Path(raw)
        p.mkdir(parents=True, exist_ok=True)
        return p
    d = worker_bridge.get_cache_dir() / "projects" / "active_scene"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _run_with_wait_cursor(context, fn):
    win = getattr(context, "window", None)
    if win is not None:
        win.cursor_set("WAIT")
    try:
        return fn()
    finally:
        if win is not None:
            win.cursor_set("DEFAULT")


# ---------------------------------------------------------------------------
# Geospatial Engine Setup & Diagnostics
# ---------------------------------------------------------------------------


class PATHFINDR_OT_SetupGeoEngine(Operator):
    bl_idname = "pathfindr.setup_geo_engine"
    bl_label = "Setup Geospatial Engine"
    bl_description = "Create ~/.pathfindr_relief_venv and install rasterio, pyproj, scipy, numpy, pillow, pymupdf, requests"

    def execute(self, context):
        ok, msg = _run_with_wait_cursor(context, worker_bridge.setup_geo_venv)
        if not ok:
            self.report({"ERROR"}, msg)
            return {"CANCELLED"}
        prefs = worker_bridge.get_addon_prefs()
        py_bin = worker_bridge.resolve_geo_python(force_refresh=True)
        if prefs is not None and py_bin:
            prefs.python_executable = py_bin
        self.report({"INFO"}, msg)
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_CheckGeoEngine(Operator):
    bl_idname = "pathfindr.check_geo_engine"
    bl_label = "Verify Geospatial Engine"
    bl_description = "Verify that the configured geospatial Python interpreter has all required libraries"

    def execute(self, context):
        try:
            py_bin = worker_bridge.resolve_geo_python(force_refresh=True)
            if not py_bin:
                self.report({"WARNING"}, "No geospatial Python found. Click 'Setup Geospatial Engine'.")
                return {"CANCELLED"}
            res = worker_bridge.run_geo_worker("check", [])
            vers = res.get("versions", {})
            self.report({"INFO"}, f"OK ({Path(py_bin).name}): rasterio {vers.get('rasterio')}, pyproj {vers.get('pyproj')}, pymupdf {vers.get('pymupdf')}")
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


# ---------------------------------------------------------------------------
# Geocoding (Nominatim)
# ---------------------------------------------------------------------------


class PATHFINDR_OT_SearchPlace(Operator):
    bl_idname = "pathfindr.search_place"
    bl_label = "Search Place"
    bl_description = "Look up lat/lon bounding box via OpenStreetMap Nominatim"

    def execute(self, context):
        props = context.scene.pathfindr_relief
        q = props.place_query.strip()
        if not q:
            self.report({"WARNING"}, "Enter a place name first (e.g. 'Grand Teton', 'Kauai Hawaii', 'Matterhorn').")
            return {"CANCELLED"}
        try:
            data = _run_with_wait_cursor(context, lambda: worker_bridge.run_geo_worker("geocode", ["--query", q]))
            results = data.get("results") or []
            if not results:
                self.report({"WARNING"}, f"No bounding box found for '{q}'.")
                return {"CANCELLED"}
            top = results[0]
            props.bbox_west = float(top["west"])
            props.bbox_south = float(top["south"])
            props.bbox_east = float(top["east"])
            props.bbox_north = float(top["north"])
            if not props.custom_title.strip() or props.custom_title.strip() == props.last_geocode_title:
                props.custom_title = q
            props.last_geocode_title = props.custom_title
            props.geocode_status = top.get("display_name", q)[:72]
            self.report({"INFO"}, f"Found: {props.geocode_status}")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, f"Search failed: {exc}")
            return {"CANCELLED"}


# ---------------------------------------------------------------------------
# Workflow A: One-Click Georeferenced Vintage Scan
# ---------------------------------------------------------------------------


class PATHFINDR_OT_BuildGeorefMap(Operator):
    bl_idname = "pathfindr.build_georef_map"
    bl_label = "Build 3D Vintage Map"
    bl_description = "Inspect GeoTIFF/GeoPDF CRS, fetch & stitch matching DEM, and build live Pathfindr 3D relief rig"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        props = context.scene.pathfindr_relief
        src = bpy.path.abspath(props.source_file).strip()
        if not src or not Path(src).expanduser().is_file():
            self.report({"ERROR"}, "Select a valid GeoTIFF (.tif) or GeoPDF (.pdf) file first.")
            return {"CANCELLED"}

        src_path = Path(src).expanduser().resolve()
        work_dir = worker_bridge.get_cache_dir() / "projects" / f"georef_{src_path.stem[:32]}"
        mesh_long = _mesh_long_from_preset(props.mesh_res_preset)

        def _run():
            return worker_bridge.run_geo_worker(
                "georef_build",
                [
                    "--input", str(src_path),
                    "--out-dir", str(work_dir),
                    "--mesh-long", str(mesh_long),
                    "--albedo-long", "4800",
                    "--dem-source", props.dem_source,
                    "--flat-field", f"{props.flat_field_leveling:.3f}",
                ],
            )

        try:
            meta = _run_with_wait_cursor(context, _run)
            terrain_ob = scene_builder.build_scene_from_bundle(context, work_dir, meta)
            from . import sync_props_from_scene
            sync_props_from_scene(context.scene)
            dems = ", ".join(meta.get("dem_sources") or ["DEM"])
            self.report({"INFO"}, f"Built {terrain_ob.name} ({meta['mesh_wh'][0]}x{meta['mesh_wh'][1]}, {dems})")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


# ---------------------------------------------------------------------------
# Workflow B: Interactive "Find & Pin" for Un-Georeferenced Scans
# ---------------------------------------------------------------------------


class PATHFINDR_OT_LoadUngeorefScan(Operator):
    bl_idname = "pathfindr.load_ungeoref_scan"
    bl_label = "Load Scan for Pinning"
    bl_description = "Load any plain scan (.png/.jpg/.tif/.pdf) onto a flat 3D sheet ready for Find & Pin"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        props = context.scene.pathfindr_relief
        src = bpy.path.abspath(props.source_file).strip()
        if not src or not Path(src).expanduser().is_file():
            self.report({"ERROR"}, "Select a valid scan file (.png, .jpg, .tif, or .pdf) first.")
            return {"CANCELLED"}

        src_path = Path(src).expanduser().resolve()
        work_dir = worker_bridge.get_cache_dir() / "projects" / f"pin_{src_path.stem[:32]}"
        mesh_long = _mesh_long_from_preset(props.mesh_res_preset)

        def _run():
            return worker_bridge.run_geo_worker(
                "prepare_scan",
                [
                    "--input", str(src_path),
                    "--out-dir", str(work_dir),
                    "--mesh-long", str(mesh_long),
                    "--albedo-long", "4800",
                    "--flat-field", f"{props.flat_field_leveling:.3f}",
                ],
            )

        try:
            meta = _run_with_wait_cursor(context, _run)
            scene_builder.build_scene_from_bundle(context, work_dir, meta)
            from . import sync_props_from_scene
            sync_props_from_scene(context.scene)
            self.report({"INFO"}, f"Loaded {src_path.name}. Next: Search Place & Fetch DEM Guide in Pin & Align.")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class PATHFINDR_OT_FetchDemGuide(Operator):
    bl_idname = "pathfindr.fetch_dem_guide"
    bl_label = "Fetch DEM & Show Guide"
    bl_description = "Fetch DEM for the target lat/lon bounds and overlay a semi-transparent hillshade reference plane"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        work_dir = _active_work_dir(scene)

        def _run():
            return worker_bridge.run_geo_worker(
                "fetch_guide",
                [
                    "--out-dir", str(work_dir),
                    "--west", str(props.bbox_west),
                    "--south", str(props.bbox_south),
                    "--east", str(props.bbox_east),
                    "--north", str(props.bbox_north),
                    "--guide-long", "1200",
                    "--dem-source", props.dem_source,
                ],
            )

        try:
            res = _run_with_wait_cursor(context, _run)
            guide_path = Path(res["guide_image_path"])
            w_km = float(scene.get("pathfindr_width_km", res["width_km"]))
            h_km = w_km * (float(res["height_km"]) / max(1e-4, float(res["width_km"])))
            guide_ob = scene_builder.show_dem_guide_plane(scene, guide_path, w_km, h_km, opacity=props.guide_opacity)
            props.show_dem_guide = True
            self.report({"INFO"}, f"Loaded DEM guide ({', '.join(res.get('dem_sources') or [])}) onto {guide_ob.name}")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class PATHFINDR_OT_SpawnCornerPins(Operator):
    bl_idname = "pathfindr.spawn_corner_pins"
    bl_label = "Spawn 4 Corner Pins"
    bl_description = "Drop 4 corner Empty pins (NW, NE, SE, SW) at the neatline for fast 4-corner projective registration"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        work_dir = _active_work_dir(scene)
        nuv = [0.08, 0.08, 0.92, 0.92]
        meta_p = work_dir / "metadata.json"
        if meta_p.is_file():
            try:
                nuv = json.loads(meta_p.read_text()).get("neatline_uv") or nuv
            except Exception:
                pass
        if nuv == [0.0, 0.0, 1.0, 1.0]:
            nuv = [0.08, 0.08, 0.92, 0.92]
        pins = scene_builder.spawn_corner_pins(scene, nuv)
        self.report({"INFO"}, f"Spawned {len(pins)} corner pins (CornerPin_NW/NE/SE/SW). Align to map neatline corners.")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_AddPinPair(Operator):
    bl_idname = "pathfindr.add_pin_pair"
    bl_label = "Add Pin Pair"
    bl_description = "Create a linked landmark pin pair (Pin_XX_Map on vintage scan + Pin_XX_DEM on hillshade guide)"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        pid, ob_map, ob_dem = scene_builder.add_pin_pair(context.scene)
        bpy.ops.object.select_all(action="DESELECT")
        ob_map.select_set(True)
        context.view_layer.objects.active = ob_map
        self.report({"INFO"}, f"Added Pin Pair #{pid:02d} ({ob_map.name} & {ob_dem.name})")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_ClearPins(Operator):
    bl_idname = "pathfindr.clear_pins"
    bl_label = "Clear Pins"
    bl_description = "Remove all corner pins and landmark pin pairs from the scene"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        removed = 0
        for ob in list(context.scene.objects):
            if ob.get("pathfindr_role") in {"pin_map", "pin_dem", "corner_pin"}:
                bpy.data.objects.remove(ob, do_unlink=True)
                removed += 1
        context.scene.pathfindr_relief.pin_warp_status = ""
        self.report({"INFO"}, f"Removed {removed} pin objects")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_WarpDemToPins(Operator):
    bl_idname = "pathfindr.warp_dem_to_pins"
    bl_label = "Warp DEM to Pins"
    bl_description = "Warp the DEM onto the un-warped vintage scan using either 4 Corner Pins or Landmark Pin Pairs"
    bl_options = {"REGISTER", "UNDO"}

    mode: EnumProperty(
        items=[
            ("AUTO", "Auto", "Use Landmark Pin Pairs if >= 3 exist, otherwise 4 Corner Pins"),
            ("CORNERS", "4 Corners", "Projective warp from 4 corner pins + W/S/E/N bounds"),
            ("PAIRS", "Pin Pairs", "Affine/Projective/TPS warp from linked landmark pin pairs"),
        ],
        default="AUTO",
    )

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        work_dir = _active_work_dir(scene)
        if not (work_dir / "guide_dem.npz").is_file():
            self.report({"ERROR"}, "Fetch a DEM Guide first ('Fetch DEM & Show Guide').")
            return {"CANCELLED"}

        terrain_ob = compat.find_terrain_object(context)
        if terrain_ob is None:
            self.report({"ERROR"}, "No terrain scan mesh found in scene.")
            return {"CANCELLED"}

        W_km = float(scene.get("pathfindr_width_km", 100.0))
        H_km = float(scene.get("pathfindr_height_km", 100.0))
        inv_t = terrain_ob.matrix_world.inverted()

        pairs_objs = compat.find_pin_pairs(scene)
        corners_objs = compat.find_corner_pins(scene)

        use_mode = self.mode
        if use_mode == "AUTO":
            use_mode = "PAIRS" if len(pairs_objs) >= 3 else "CORNERS"

        if use_mode == "CORNERS":
            req = ("NW", "NE", "SE", "SW")
            if not all(k in corners_objs for k in req):
                self.report({"ERROR"}, "Need all 4 corner pins (NW, NE, SE, SW). Click 'Spawn 4 Corner Pins' first.")
                return {"CANCELLED"}
            map_uvs = []
            for k in req:
                loc = inv_t @ corners_objs[k].matrix_world.translation
                u = max(0.0, min(1.0, (loc.x / W_km) + 0.5))
                v = max(0.0, min(1.0, 0.5 - (loc.y / H_km)))
                map_uvs.append([u, v])
            payload = {
                "mode": "corners",
                "map_uvs": map_uvs,
                "bounds_wgs84": [props.bbox_west, props.bbox_south, props.bbox_east, props.bbox_north],
            }
        else:
            if len(pairs_objs) < 3:
                self.report({"ERROR"}, f"Need at least 3 Pin Pairs (currently {len(pairs_objs)}).")
                return {"CANCELLED"}
            guide_ob = compat.find_dem_guide(scene)
            if guide_ob is None:
                self.report({"ERROR"}, "Pathfindr_DEM_Guide not found.")
                return {"CANCELLED"}
            inv_g = guide_ob.matrix_world.inverted()
            gw_km = float(guide_ob.get("pathfindr_guide_width_km", W_km))
            gh_km = float(guide_ob.get("pathfindr_guide_height_km", H_km))
            pairs_uv = []
            for _pid, om, od in pairs_objs:
                lm = inv_t @ om.matrix_world.translation
                ld = inv_g @ od.matrix_world.translation
                mu = (lm.x / W_km) + 0.5
                mv = 0.5 - (lm.y / H_km)
                gu = (ld.x / gw_km) + 0.5
                gv = 0.5 - (ld.y / gh_km)
                pairs_uv.append([mu, mv, gu, gv])

            # Respect current Neatline Frame if present
            neat_uv = [0.0, 0.0, 1.0, 1.0]
            neat_ob = compat.find_neatline_frame(scene)
            if neat_ob is not None and len(neat_ob.data.vertices) >= 4:
                n_pts = [inv_t @ (neat_ob.matrix_world @ v.co) for v in neat_ob.data.vertices[:4]]
                us = [max(0.0, min(1.0, p.x / W_km + 0.5)) for p in n_pts]
                vs = [max(0.0, min(1.0, 0.5 - p.y / H_km)) for p in n_pts]
                neat_uv = [min(us), min(vs), max(us), max(vs)]
            payload = {"mode": "pairs", "pairs": pairs_uv, "neatline_uv": neat_uv}

        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tf:
            tf.write(json.dumps(payload))
            pins_path = Path(tf.name)

        try:
            meta = _run_with_wait_cursor(
                context,
                lambda: worker_bridge.run_geo_worker(
                    "warp_to_pins",
                    ["--out-dir", str(work_dir), "--pins-json", str(pins_path)],
                ),
            )
            # Rebuild mesh with warped DEM + physical km dimensions (keep existing cards if any!)
            scene_builder.build_scene_from_bundle(context, work_dir, meta, clear_existing=True)
            # Set responsive default exaggeration after warp so user immediately sees 3D mountains pop!
            scene.pathfindr_relief.exaggeration = 3.2
            scene.pathfindr_relief.show_dem_guide = False
            scene.pathfindr_relief.pin_warp_status = (
                f"{meta.get('warp_method')} | RMS={meta.get('rms_px', 0):.2f}px | "
                f"min_detJ={meta.get('min_det_j', 1):.2f} | folded={meta.get('folded_pixels', 0)}"
            )
            from . import sync_props_from_scene
            sync_props_from_scene(scene)
            self.report({"INFO"}, f"DEM warped! {scene.pathfindr_relief.pin_warp_status}")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}
        finally:
            try:
                pins_path.unlink(missing_ok=True)
            except Exception:
                pass


# ---------------------------------------------------------------------------
# Workflow C: Custom Original Relief Map Studio
# ---------------------------------------------------------------------------


class PATHFINDR_OT_BuildCustomMap(Operator):
    bl_idname = "pathfindr.build_custom_map"
    bl_label = "Build Custom Relief Map"
    bl_description = "Fetch 3DEP/Copernicus DEM for bounds + print aspect and build procedural Pathfindr carto rig"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        props = context.scene.pathfindr_relief
        if props.bbox_east <= props.bbox_west or props.bbox_north <= props.bbox_south:
            self.report({"ERROR"}, "Enter valid lat/lon bounds (or click 'Search Place' first).")
            return {"CANCELLED"}

        title = props.custom_title.strip() or props.place_query.strip() or "Custom Relief Map"
        slug = "".join(c if c.isalnum() else "_" for c in title).strip("_")[:32] or "custom_map"
        work_dir = worker_bridge.get_cache_dir() / "projects" / f"custom_{slug}"
        mesh_long = _mesh_long_from_preset(props.mesh_res_preset)

        def _run():
            return worker_bridge.run_geo_worker(
                "custom_build",
                [
                    "--out-dir", str(work_dir),
                    "--west", str(props.bbox_west),
                    "--south", str(props.bbox_south),
                    "--east", str(props.bbox_east),
                    "--north", str(props.bbox_north),
                    "--title", title,
                    "--aspect", props.aspect_preset,
                    "--padding-pct", f"{props.padding_pct:.1f}",
                    "--mesh-long", str(mesh_long),
                    "--dem-source", props.dem_source,
                ],
            )

        try:
            meta = _run_with_wait_cursor(context, _run)
            scene_builder.build_scene_from_bundle(context, work_dir, meta, custom_palette=props.custom_palette)
            from . import sync_props_from_scene
            sync_props_from_scene(context.scene)
            # Apply user's current custom shader toggles (e.g. contours, water) cleanly
            props.custom_palette = props.custom_palette
            dems = ", ".join(meta.get("dem_sources") or ["DEM"])
            self.report({"INFO"}, f"Built Custom Map '{title}' ({meta['mesh_wh'][0]}x{meta['mesh_wh'][1]}, {dems})")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class PATHFINDR_OT_ApplyCustomPalette(Operator):
    bl_idname = "pathfindr.apply_custom_palette"
    bl_label = "Apply Palette"
    bl_description = "Apply curated Pathfindr hypsometric palette preset to the custom terrain shader"
    bl_options = {"REGISTER", "UNDO"}

    palette: StringProperty(default="PARCHMENT_OCHRE")

    def execute(self, context):
        context.scene.pathfindr_relief.custom_palette = self.palette
        return {"FINISHED"}


# ---------------------------------------------------------------------------
# Interactive Neatline Frame & 3D Card Box Tools
# ---------------------------------------------------------------------------


class PATHFINDR_OT_CreateNeatlineFrame(Operator):
    bl_idname = "pathfindr.create_neatline_frame"
    bl_label = "Create / Select Neatline Frame"
    bl_description = "Create or select the interactive Pathfindr_Neatline_Frame rectangle gizmo"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        ob = compat.find_neatline_frame(scene)
        if ob is None:
            W_km = float(scene.get("pathfindr_width_km", 80.0))
            H_km = float(scene.get("pathfindr_height_km", 80.0))
            scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))
            nuv = [0.06, 0.06, 0.94, 0.94]
            ob = scene_builder.create_or_update_neatline_frame(scene, W_km, H_km, scale_norm, nuv)
        bpy.ops.object.select_all(action="DESELECT")
        ob.hide_viewport = False
        ob.select_set(True)
        context.view_layer.objects.active = ob
        self.report({"INFO"}, "Selected Pathfindr_Neatline_Frame. Scale/move or Edit corners (Tab), then click Apply Neatline Mask.")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_ApplyNeatlineMask(Operator):
    bl_idname = "pathfindr.apply_neatline_mask"
    bl_label = "Apply Neatline Mask"
    bl_description = "Keep outer paper margins flat and pop terrain strictly inside Pathfindr_Neatline_Frame"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        terrain_ob = compat.find_terrain_object(context)
        if terrain_ob is None:
            self.report({"ERROR"}, "No terrain object found.")
            return {"CANCELLED"}
        try:
            scene_builder.recompute_terrain_masks(
                scene,
                terrain_ob,
                bevel_px=float(scene.pathfindr_relief.neatline_bevel_px),
                apply_neatline=True,
            )
            self.report({"INFO"}, "Applied Pathfindr_Neatline_Frame mask to terrain.")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class PATHFINDR_OT_ResetNeatlineMask(Operator):
    bl_idname = "pathfindr.reset_neatline_mask"
    bl_label = "Reset Full Sheet"
    bl_description = "Restore unmasked elevation across the full map sheet"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        terrain_ob = compat.find_terrain_object(context)
        if terrain_ob is None:
            return {"CANCELLED"}
        try:
            scene_builder.recompute_terrain_masks(scene, terrain_ob, bevel_px=0.0, apply_neatline=False)
            self.report({"INFO"}, "Reset terrain mask to full sheet.")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


class PATHFINDR_OT_AddCardBox(Operator):
    bl_idname = "pathfindr.add_card_box"
    bl_label = "Add 3D Card Box"
    bl_description = "Drop a UV-locked rectangular card guide onto the map plane (position/scale/Shift+D, then Bake 3D Cards)"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        ob = scene_builder.add_card_box_guide(context.scene)
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        context.view_layer.objects.active = ob
        self.report({"INFO"}, f"Added {ob.name}. Position/scale (G/S) or duplicate (Shift+D), then click Bake 3D Cards.")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_ToggleCardGuides(Operator):
    bl_idname = "pathfindr.toggle_card_guides"
    bl_label = "Show / Hide Card Guides"
    bl_description = "Toggle viewport visibility of 3D Card Box guides"

    def execute(self, context):
        col = bpy.data.collections.get("02b_Card_Guides")
        if col is not None:
            col.hide_viewport = not col.hide_viewport
            compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_Bake3DCards(Operator):
    bl_idname = "pathfindr.bake_3d_cards"
    bl_label = "Bake 3D Cards"
    bl_description = "Extrude beveled 1px-UV-locked plinths into Carto_3D_Cards wired to live Card Height control"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        terrain_ob = compat.find_terrain_object(context)
        try:
            count = scene_builder.bake_cards_from_guides(
                scene,
                terrain_ob,
                card_height_m=float(scene.pathfindr_relief.card_height_m),
            )
            scene.pathfindr_relief.show_cards = True
            self.report({"INFO"}, f"Baked {count} 3D beveled legend/inset card(s) into Carto_3D_Cards.")
            compat.redraw_viewports()
            return {"FINISHED"}
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}


# ---------------------------------------------------------------------------
# Volumetric Clouds Import
# ---------------------------------------------------------------------------


class PATHFINDR_OT_ImportVDBCloud(Operator):
    bl_idname = "pathfindr.import_vdb_cloud"
    bl_label = "Import VDB Cloud"
    bl_description = "Import a CC0 OpenVDB (.vdb) cloud volume scaled cleanly above the terrain"
    bl_options = {"REGISTER", "UNDO"}

    filepath: StringProperty(subtype="FILE_PATH")
    filter_glob: StringProperty(default="*.vdb", options={"HIDDEN"})

    def invoke(self, context, _event):
        context.window_manager.fileselect_add(self)
        return {"RUNNING_MODAL"}

    def execute(self, context):
        vdb_p = Path(bpy.path.abspath(self.filepath)).expanduser()
        if not vdb_p.is_file():
            self.report({"ERROR"}, "Select a valid .vdb file.")
            return {"CANCELLED"}
        scene = context.scene
        col_clouds = compat.ensure_collection("04_Clouds", scene)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.ops.object.volume_import(filepath=str(vdb_p))
        co = context.active_object
        if co is None or co.type != "VOLUME":
            self.report({"ERROR"}, "Failed to import VDB volume.")
            return {"CANCELLED"}

        W_km = float(scene.get("pathfindr_width_km", 60.0))
        H_km = float(scene.get("pathfindr_height_km", 60.0))
        z_max_km = float(scene.get("pathfindr_z_max_km", 2.0))
        exag = float(scene.pathfindr_relief.exaggeration)
        bb = [Vector(v) for v in co.bound_box]
        dims = Vector((max(v.x for v in bb) - min(v.x for v in bb), max(v.y for v in bb) - min(v.y for v in bb), max(v.z for v in bb) - min(v.z for v in bb)))
        span = max(W_km, H_km)
        u_scale = (span * 0.14) / max(1e-4, max(dims.x, dims.y))
        z_cloud = max(1.0, z_max_km * exag * 0.85) + 0.5 * dims.z * u_scale

        cmat = bpy.data.materials.new(f"PathfindrVDBCloud_{len(compat.find_cloud_objects(scene))}")
        nt = compat.ensure_node_tree(cmat)
        nt.nodes.clear()
        n_out = nt.nodes.new("ShaderNodeOutputMaterial")
        n_vol = nt.nodes.new("ShaderNodeVolumePrincipled")
        n_vol.inputs["Color"].default_value = (0.98, 0.98, 0.99, 1.0)
        n_vol.inputs["Anisotropy"].default_value = 0.45
        n_vol.inputs["Density"].default_value = 3.8 / max(0.3, dims.z * u_scale)
        nt.links.new(n_vol.outputs["Volume"], n_out.inputs["Volume"])

        co.name = f"CloudVDB_{len(compat.find_cloud_objects(scene))}"
        co.scale = (u_scale, u_scale, u_scale)
        co.location = (0.0, 0.0, z_cloud)
        co.data.materials.append(cmat)
        co["pathfindr_role"] = "cloud"
        co["pathfindr_base_loc_z"] = float(co.location.z)
        co["pathfindr_local_terrain_km"] = z_max_km * 0.65
        co["pathfindr_base_density"] = float(n_vol.inputs["Density"].default_value)
        compat.link_only_to(co, col_clouds)
        scene.cycles.max_bounces = max(int(scene.cycles.max_bounces), 16)
        scene.cycles.volume_bounces = max(int(scene.cycles.volume_bounces), 16)
        self.report({"INFO"}, f"Imported {vdb_p.name} as {co.name}")
        compat.redraw_viewports()
        return {"FINISHED"}


# ---------------------------------------------------------------------------
# Camera, Aspect Lock & Rendering (+ ALL v1.0 Preserved Operators!)
# ---------------------------------------------------------------------------


class PATHFINDR_OT_ApplyPrintAspect(Operator):
    bl_idname = "pathfindr.apply_print_aspect"
    bl_label = "Lock Print Camera"
    bl_description = "Lock OrthoPlateCam & render resolution to the chosen Prodigi print aspect ratio"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        W_km = float(scene.get("pathfindr_width_km", 80.0))
        H_km = float(scene.get("pathfindr_height_km", 80.0))

        long_px = 2400
        if props.aspect_preset in compat.PRODIGI_ASPECTS:
            aw, ah, _, _ = compat.PRODIGI_ASPECTS[props.aspect_preset]
            ar = float(aw) / float(ah)
        else:
            ar = W_km / max(1e-4, H_km)

        if ar >= 1.0:
            rx, ry = long_px, max(64, int(round(long_px / ar)))
        else:
            ry, rx = long_px, max(64, int(round(long_px * ar)))

        scene.render.resolution_x = rx
        scene.render.resolution_y = ry
        scene.render.resolution_percentage = 100

        cam_ob = scene.camera or scene.objects.get("OrthoPlateCam")
        if cam_ob is not None and cam_ob.type == "CAMERA":
            cam_ob.data.type = "ORTHO"
            if props.camera_fit_mode == "CROP_ASPECT":
                # Fit tightly inside sheet (no blank collar borders)
                cam_ob.data.ortho_scale = min(W_km, H_km * ar) if ar >= 1.0 else min(H_km, W_km / ar)
            else:
                cam_ob.data.ortho_scale = max(W_km, H_km)
        self.report({"INFO"}, f"Camera locked to {rx}x{ry} ({props.aspect_preset}, {props.camera_fit_mode})")
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_SetExaggerationPreset(Operator):
    bl_idname = "pathfindr.set_exaggeration_preset"
    bl_label = "Set Relief Exaggeration"
    bl_description = "Apply a quick relief exaggeration preset"
    bl_options = {"REGISTER", "UNDO"}

    value: FloatProperty(default=4.0)

    def execute(self, context):
        context.scene.pathfindr_relief.exaggeration = self.value
        return {"FINISHED"}


class PATHFINDR_OT_SetCardHeightPreset(Operator):
    bl_idname = "pathfindr.set_card_height_preset"
    bl_label = "Set 3D Card Height"
    bl_description = "Apply a quick 3D card plinth height preset"
    bl_options = {"REGISTER", "UNDO"}

    value: FloatProperty(default=280.0)

    def execute(self, context):
        context.scene.pathfindr_relief.card_height_m = self.value
        return {"FINISHED"}


class PATHFINDR_OT_SetSunAzimuthPreset(Operator):
    bl_idname = "pathfindr.set_sun_azimuth_preset"
    bl_label = "Set Sun Azimuth"
    bl_description = "Set key sun compass azimuth"
    bl_options = {"REGISTER", "UNDO"}

    azimuth: FloatProperty(default=312.0)

    def execute(self, context):
        context.scene.pathfindr_relief.sun_azimuth_deg = self.azimuth
        return {"FINISHED"}


class PATHFINDR_OT_ResetDefaults(Operator):
    bl_idname = "pathfindr.reset_defaults"
    bl_label = "Reset to Catalog Defaults"
    bl_description = "Restore this edition's Pathfindr catalog relief, card height, and lighting defaults"
    bl_options = {"REGISTER", "UNDO"}

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        defaults = compat.get_edition_defaults(scene, compat.find_terrain_object(context))
        props.exaggeration = float(defaults.get("land_exaggeration", 4.2))
        props.nonlinear_lift = float(defaults.get("nonlinear_lift", 0.16))
        props.lift_gamma = float(defaults.get("lift_gamma", 0.62))
        props.plinth_m = float(defaults.get("plinth_m", defaults.get("coastal_plinth_m", 0.0)))
        props.card_height_m = float(defaults.get("card_height_m", 280.0))
        props.sun_azimuth_deg = float(defaults.get("sun_azimuth_deg", 312.0))
        props.sun_elevation_deg = float(defaults.get("sun_elevation_deg", 24.0))
        props.sun_angle_deg = float(defaults.get("sun_angle_deg", 5.0))
        props.sun_energy = float(defaults.get("sun_energy", 2.7))
        props.sky_strength = float(defaults.get("sky_strength", 0.5))
        props.paper_roughness = float(defaults.get("paper_roughness", 0.93))
        props.paper_specular = float(defaults.get("paper_specular", 0.08))
        props.map_brightness = 0.0
        props.map_contrast = 0.0
        props.cloud_altitude_offset_km = 0.0
        props.cloud_density_mult = 1.0
        self.report({"INFO"}, "Restored Pathfindr defaults")
        return {"FINISHED"}


class PATHFINDR_OT_SyncFromScene(Operator):
    bl_idname = "pathfindr.sync_from_scene"
    bl_label = "Sync From Scene"
    bl_description = "Re-read live modifier and lamp values from the current scene"

    def execute(self, context):
        from . import sync_props_from_scene
        sync_props_from_scene(context.scene)
        return {"FINISHED"}


class PATHFINDR_OT_SetViewPreset(Operator):
    bl_idname = "pathfindr.set_view_preset"
    bl_label = "Set Viewport Camera"
    bl_description = "Switch between Top-Down Print Camera and 3/4 Isometric Relief Inspection"

    mode: EnumProperty(
        items=[
            ("CAMERA", "Top-Down Print", "Look through OrthoPlateCam"),
            ("ISO34", "3/4 Relief Inspect", "Angle viewport to inspect 3D relief depth"),
            ("SIDE", "Low Profile", "Low oblique profile to gauge exaggeration height"),
        ],
        default="CAMERA",
    )

    def execute(self, context):
        rv3d = None
        for area in context.screen.areas:
            if area.type == "VIEW_3D":
                rv3d = area.spaces.active.region_3d
                break
        if rv3d is None:
            return {"CANCELLED"}

        scene = context.scene
        w_km = float(scene.get("pathfindr_width_km", 80.0))
        h_km = float(scene.get("pathfindr_height_km", 80.0))
        span = max(w_km, h_km)

        if self.mode == "CAMERA":
            rv3d.view_perspective = "CAMERA"
        elif self.mode == "ISO34":
            rv3d.view_perspective = "PERSP"
            rv3d.view_location = Vector((0.0, 0.0, 0.0))
            rv3d.view_distance = span * 1.15
            rv3d.view_rotation = Euler((math.radians(48.0), 0.0, math.radians(-22.0)), "XYZ").to_quaternion()
        elif self.mode == "SIDE":
            rv3d.view_perspective = "PERSP"
            rv3d.view_location = Vector((0.0, 0.0, 0.0))
            rv3d.view_distance = span * 1.10
            rv3d.view_rotation = Euler((math.radians(74.0), 0.0, math.radians(-30.0)), "XYZ").to_quaternion()
        compat.redraw_viewports()
        return {"FINISHED"}


class PATHFINDR_OT_SetViewportShading(Operator):
    bl_idname = "pathfindr.set_viewport_shading"
    bl_label = "Set Viewport Shading"
    bl_description = "Switch 3D Viewport shading mode"

    shading: EnumProperty(
        items=[
            ("SOLID", "Solid", "Fast workbench clay shading"),
            ("MATERIAL", "Material", "Material Preview"),
            ("RENDERED", "Cycles", "Live Cycles raytraced shadows & relief"),
        ],
        default="MATERIAL",
    )

    def execute(self, context):
        for area in context.screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.shading.type = self.shading
                if self.shading == "RENDERED":
                    context.scene.render.engine = "CYCLES"
        compat.redraw_viewports()
        return {"FINISHED"}


def _render_to_file(scene, out_path: Path, pct: int, samples: int, res_x_override: int = 0, res_y_override: int = 0) -> None:
    orig_fp = scene.render.filepath
    orig_pct = scene.render.resolution_percentage
    orig_rx = scene.render.resolution_x
    orig_ry = scene.render.resolution_y
    orig_samples = scene.cycles.samples
    try:
        scene.render.engine = "CYCLES"
        if res_x_override > 0 and res_y_override > 0:
            scene.render.resolution_x = res_x_override
            scene.render.resolution_y = res_y_override
        scene.render.resolution_percentage = pct
        scene.cycles.samples = samples
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
    finally:
        scene.render.filepath = orig_fp
        scene.render.resolution_percentage = orig_pct
        scene.render.resolution_x = orig_rx
        scene.render.resolution_y = orig_ry
        scene.cycles.samples = orig_samples


class PATHFINDR_OT_RenderQuickPreview(Operator):
    bl_idname = "pathfindr.render_quick_preview"
    bl_label = "Render Quick Preview PNG"
    bl_description = "Render a fast Cycles preview PNG into _previews/ beside this .blend or in cache"

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        if bpy.data.filepath:
            blend_path = Path(bpy.data.filepath)
            out_dir = blend_path.parent / "_previews"
            stem = blend_path.stem
        else:
            out_dir = worker_bridge.get_cache_dir() / "renders"
            stem = str(scene.get("pathfindr_edition_id", "pathfindr_preview"))
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / (
            f"{stem}_exag{props.exaggeration:.2f}x"
            f"_az{int(round(props.sun_azimuth_deg))}_el{int(round(props.sun_elevation_deg))}.png"
        )
        _run_with_wait_cursor(context, lambda: _render_to_file(scene, out_path, pct=50, samples=24))
        self.report({"INFO"}, f"Saved preview: {out_path}")
        return {"FINISHED"}


class PATHFINDR_OT_RenderPrintMaster(Operator):
    bl_idname = "pathfindr.render_print_master"
    bl_label = "Render 300 DPI Print PNG"
    bl_description = "Render full-resolution print master PNG matched to Prodigi preset or 4800px studio master"

    def execute(self, context):
        scene = context.scene
        props = scene.pathfindr_relief
        if bpy.data.filepath:
            blend_path = Path(bpy.data.filepath)
            out_dir = blend_path.parent / "_renders"
            stem = blend_path.stem
        else:
            out_dir = worker_bridge.get_cache_dir() / "renders"
            stem = str(scene.get("pathfindr_edition_id", "pathfindr_master"))
        out_dir.mkdir(parents=True, exist_ok=True)

        rx, ry = 0, 0
        if props.aspect_preset in compat.PRODIGI_ASPECTS:
            _, _, rx, ry = compat.PRODIGI_ASPECTS[props.aspect_preset]
        out_path = out_dir / f"{stem}_print_master.png"
        _run_with_wait_cursor(context, lambda: _render_to_file(scene, out_path, pct=100, samples=64, res_x_override=rx, res_y_override=ry))
        self.report({"INFO"}, f"Saved print master: {out_path}")
        return {"FINISHED"}


CLASSES = (
    PATHFINDR_OT_SetupGeoEngine,
    PATHFINDR_OT_CheckGeoEngine,
    PATHFINDR_OT_SearchPlace,
    PATHFINDR_OT_BuildGeorefMap,
    PATHFINDR_OT_LoadUngeorefScan,
    PATHFINDR_OT_FetchDemGuide,
    PATHFINDR_OT_SpawnCornerPins,
    PATHFINDR_OT_AddPinPair,
    PATHFINDR_OT_ClearPins,
    PATHFINDR_OT_WarpDemToPins,
    PATHFINDR_OT_BuildCustomMap,
    PATHFINDR_OT_ApplyCustomPalette,
    PATHFINDR_OT_CreateNeatlineFrame,
    PATHFINDR_OT_ApplyNeatlineMask,
    PATHFINDR_OT_ResetNeatlineMask,
    PATHFINDR_OT_AddCardBox,
    PATHFINDR_OT_ToggleCardGuides,
    PATHFINDR_OT_Bake3DCards,
    PATHFINDR_OT_ImportVDBCloud,
    PATHFINDR_OT_ApplyPrintAspect,
    PATHFINDR_OT_SetExaggerationPreset,
    PATHFINDR_OT_SetCardHeightPreset,
    PATHFINDR_OT_SetSunAzimuthPreset,
    PATHFINDR_OT_ResetDefaults,
    PATHFINDR_OT_SyncFromScene,
    PATHFINDR_OT_SetViewPreset,
    PATHFINDR_OT_SetViewportShading,
    PATHFINDR_OT_RenderQuickPreview,
    PATHFINDR_OT_RenderPrintMaster,
)
