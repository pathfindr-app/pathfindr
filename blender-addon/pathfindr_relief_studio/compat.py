"""
Pathfindr Relief Studio v2.0 — Blender 4.2–5.3 Compatibility, Scene Discovery & Presets
"""

from __future__ import annotations

import json
import math
from typing import Dict, List, Optional, Tuple

import bpy
from mathutils import Euler, Vector

# ---------------------------------------------------------------------------
# Prodigi Print Ratios & Curated Custom Map Palettes
# ---------------------------------------------------------------------------

PRODIGI_ASPECTS = {
    "24x36": (24, 36, 7200, 10800),
    "36x24": (36, 24, 10800, 7200),
    "18x24": (18, 24, 5400, 7200),
    "24x18": (24, 18, 7200, 5400),
    "12x16": (12, 16, 3600, 4800),
    "16x12": (16, 12, 4800, 3600),
    "24x32": (24, 32, 7200, 9600),
    "32x24": (32, 24, 9600, 7200),
}

CUSTOM_PALETTES: Dict[str, Dict] = {
    "PARCHMENT_OCHRE": {
        "label": "Archival Parchment & Ochre",
        "stops": [
            (0.00, (0.86, 0.82, 0.72, 1.0)),  # Warm cotton parchment valley
            (0.22, (0.64, 0.68, 0.52, 1.0)),  # Muted sage foothill
            (0.48, (0.76, 0.60, 0.36, 1.0)),  # Warm ochre ridge
            (0.74, (0.60, 0.33, 0.22, 1.0)),  # Burnt sienna high slope
            (1.00, (0.95, 0.92, 0.85, 1.0)),  # Ivory alpine crest
        ],
        "water": (0.16, 0.28, 0.34, 1.0),
        "rock": (0.28, 0.24, 0.20, 1.0),
        "snow": (0.97, 0.95, 0.91, 1.0),
        "contour": (0.20, 0.16, 0.13, 1.0),
    },
    "ALPINE_SLATE": {
        "label": "Alpine Slate & Snow",
        "stops": [
            (0.00, (0.17, 0.27, 0.28, 1.0)),  # Deep valley pine slate
            (0.24, (0.31, 0.43, 0.38, 1.0)),  # Conifer mid-slope
            (0.52, (0.48, 0.51, 0.49, 1.0)),  # Granite gray ridge
            (0.76, (0.68, 0.68, 0.66, 1.0)),  # High alpine stone
            (1.00, (0.96, 0.97, 0.98, 1.0)),  # Crisp glacier snow
        ],
        "water": (0.10, 0.21, 0.29, 1.0),
        "rock": (0.22, 0.24, 0.27, 1.0),
        "snow": (0.97, 0.98, 0.99, 1.0),
        "contour": (0.11, 0.14, 0.16, 1.0),
    },
    "VOLCANIC_SAGE": {
        "label": "Volcanic Basalt & Sage",
        "stops": [
            (0.00, (0.24, 0.27, 0.22, 1.0)),  # Dark olivine valley
            (0.26, (0.42, 0.47, 0.32, 1.0)),  # Highland sagebrush
            (0.54, (0.58, 0.46, 0.33, 1.0)),  # Weathered cinder
            (0.78, (0.46, 0.26, 0.21, 1.0)),  # Iron basalt ridge
            (1.00, (0.85, 0.80, 0.72, 1.0)),  # Pale pumice summit
        ],
        "water": (0.09, 0.20, 0.26, 1.0),
        "rock": (0.18, 0.16, 0.16, 1.0),
        "snow": (0.90, 0.87, 0.81, 1.0),
        "contour": (0.14, 0.11, 0.10, 1.0),
    },
    "BATHY_TEAL_SAND": {
        "label": "Bathymetric Teal & Sand",
        "stops": [
            (0.00, (0.84, 0.78, 0.64, 1.0)),  # Warm coastal sand
            (0.20, (0.56, 0.65, 0.48, 1.0)),  # Coastal eucalyptus green
            (0.48, (0.69, 0.58, 0.41, 1.0)),  # Warm sandstone ridge
            (0.76, (0.56, 0.43, 0.34, 1.0)),  # Canyon umber
            (1.00, (0.93, 0.91, 0.86, 1.0)),  # Sunlit peak mist
        ],
        "water": (0.11, 0.33, 0.40, 1.0),
        "rock": (0.31, 0.26, 0.22, 1.0),
        "snow": (0.95, 0.94, 0.90, 1.0),
        "contour": (0.18, 0.22, 0.23, 1.0),
    },
    "MUSEUM_CLAY": {
        "label": "Monochrome Museum Clay",
        "stops": [
            (0.00, (0.58, 0.57, 0.55, 1.0)),  # Cool warm-gray valley
            (0.35, (0.68, 0.67, 0.64, 1.0)),  # Mid plaster tone
            (0.70, (0.78, 0.76, 0.73, 1.0)),  # Elevated ridge stone
            (1.00, (0.91, 0.89, 0.86, 1.0)),  # Crisp chalk summit
        ],
        "water": (0.44, 0.46, 0.48, 1.0),
        "rock": (0.42, 0.41, 0.39, 1.0),
        "snow": (0.94, 0.93, 0.90, 1.0),
        "contour": (0.24, 0.23, 0.22, 1.0),
    },
}


# ---------------------------------------------------------------------------
# Cross-version Blender 4.2+ / 5.3+ Geometry Nodes & NodeTree helpers
# ---------------------------------------------------------------------------


def ensure_node_tree(datablock):
    """Access node_tree without triggering Blender 5.3+ Material/World.use_nodes deprecation warnings."""
    if datablock is None:
        return None
    nt = getattr(datablock, "node_tree", None)
    if nt is None and hasattr(datablock, "use_nodes"):
        datablock.use_nodes = True
        nt = getattr(datablock, "node_tree", None)
    return nt


def get_gn_socket_id(mod, name: str) -> Optional[str]:
    ng = getattr(mod, "node_group", None)
    if ng is None or not hasattr(ng, "interface"):
        return None
    for item in ng.interface.items_tree:
        if getattr(item, "item_type", None) == "SOCKET" and getattr(item, "in_out", None) == "INPUT":
            if item.name == name:
                return item.identifier
    return None


def get_gn_input(mod, name: str, default=None):
    if mod is None or mod.type != "NODES":
        return default
    sid = get_gn_socket_id(mod, name)
    if sid is None:
        return default
    props = getattr(mod, "properties", None)
    if props is not None and hasattr(props, "inputs") and sid in props.inputs:
        grp = props.inputs[sid]
        try:
            if "value" in grp:
                return grp["value"]
        except TypeError:
            pass
    try:
        if sid in mod:
            return mod[sid]
    except TypeError:
        pass
    ng = mod.node_group
    for item in ng.interface.items_tree:
        if getattr(item, "identifier", None) == sid and hasattr(item, "default_value"):
            return item.default_value
    return default


def set_gn_input(mod, name: str, value) -> bool:
    if mod is None or mod.type != "NODES":
        return False
    sid = get_gn_socket_id(mod, name)
    if sid is None:
        return False
    props = getattr(mod, "properties", None)
    if props is not None and hasattr(props, "inputs") and sid in props.inputs:
        grp = props.inputs[sid]
        try:
            grp["value"] = value
            return True
        except Exception:
            pass
    try:
        mod[sid] = value
        return True
    except Exception:
        return False


def tag_object(ob) -> None:
    if ob is None:
        return
    ob.update_tag()
    if getattr(ob, "data", None) is not None:
        ob.data.update_tag()


def redraw_viewports() -> None:
    wm = getattr(bpy.context, "window_manager", None)
    if wm is None:
        return
    for win in wm.windows:
        for area in win.screen.areas:
            if area.type in {"VIEW_3D", "PROPERTIES"}:
                area.tag_redraw()


def ensure_collection(name: str, scene=None):
    scene = scene or bpy.context.scene
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    if col.name not in scene.collection.children:
        try:
            scene.collection.children.link(col)
        except Exception:
            pass
    return col


def link_only_to(ob, col) -> None:
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


# ---------------------------------------------------------------------------
# Scene Object Discovery
# ---------------------------------------------------------------------------


def find_terrain_object(context):
    scene = context.scene
    for ob in scene.objects:
        if ob.type == "MESH" and ob.get("pathfindr_role") == "terrain":
            return ob
    ob = scene.objects.get("PathfindrVintageReliefObj")
    if ob is not None and ob.type == "MESH":
        return ob
    for ob in scene.objects:
        if ob.type == "MESH" and "Pathfindr_Relief_Control" in ob.modifiers:
            return ob
    active = getattr(context, "active_object", None)
    if active is not None and active.type == "MESH" and active.get("pathfindr_role") not in {"card_guide", "dem_guide"}:
        return active
    return None


def find_relief_modifier(ob):
    if ob is None or ob.type != "MESH":
        return None
    mod = ob.modifiers.get("Pathfindr_Relief_Control")
    if mod is not None and mod.type == "NODES":
        return mod
    for m in ob.modifiers:
        if m.type == "NODES" and m.node_group and get_gn_socket_id(m, "Exaggeration") is not None:
            return m
    return None


def find_displace_modifier(ob):
    if ob is None or ob.type != "MESH":
        return None
    for m in ob.modifiers:
        if m.type == "DISPLACE":
            return m
    return None


def find_cards_object(scene):
    for ob in scene.objects:
        if ob.type == "MESH" and ob.get("pathfindr_role") == "cards":
            return ob
    ob = scene.objects.get("Carto_3D_Cards")
    if ob is not None and ob.type == "MESH":
        return ob
    return None


def find_cards_modifier(ob):
    if ob is None or ob.type != "MESH":
        return None
    mod = ob.modifiers.get("Pathfindr_Cards_Height")
    if mod is not None and mod.type == "NODES":
        return mod
    return None


def find_sun_object(scene):
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type == "SUN" and ob.get("pathfindr_role") == "sun":
            return ob
    ob = scene.objects.get("PathfindrNWGoldenSun")
    if ob is not None and ob.type == "LIGHT" and ob.data.type == "SUN":
        return ob
    for ob in scene.objects:
        if ob.type == "LIGHT" and ob.data.type == "SUN":
            return ob
    return None


def find_cloud_objects(scene):
    clouds = [
        ob for ob in scene.objects
        if ob.type == "VOLUME" and (ob.get("pathfindr_role") == "cloud" or ob.name.startswith("CloudVDB_"))
    ]
    return sorted(clouds, key=lambda o: o.name)


def find_surface_material(scene, terrain_ob=None):
    if terrain_ob is not None and terrain_ob.data and terrain_ob.data.materials:
        m = terrain_ob.data.materials[0]
        if m is not None:
            return m
    return bpy.data.materials.get("PathfindrCustomCarto") or bpy.data.materials.get("PathfindrVintageLitho")


def is_custom_material(mat) -> bool:
    return mat is not None and (mat.name.startswith("PathfindrCustomCarto") or mat.get("pathfindr_shader_kind") == "custom")


def find_neatline_frame(scene):
    for ob in scene.objects:
        if ob.get("pathfindr_role") == "neatline_frame":
            return ob
    return scene.objects.get("Pathfindr_Neatline_Frame")


def find_dem_guide(scene):
    for ob in scene.objects:
        if ob.get("pathfindr_role") == "dem_guide":
            return ob
    return scene.objects.get("Pathfindr_DEM_Guide")


def find_card_guides(scene) -> List:
    return sorted(
        [ob for ob in scene.objects if ob.type == "MESH" and ob.get("pathfindr_role") == "card_guide"],
        key=lambda o: o.name,
    )


def find_corner_pins(scene) -> Dict[str, object]:
    out = {}
    for ob in scene.objects:
        if ob.get("pathfindr_role") == "corner_pin":
            tag = str(ob.get("pathfindr_corner") or ob.name)
            out[tag] = ob
    return out


def find_pin_pairs(scene) -> List[Tuple[int, object, object]]:
    by_id: Dict[int, Dict[str, object]] = {}
    for ob in scene.objects:
        role = ob.get("pathfindr_role")
        if role in ("pin_map", "pin_dem"):
            pid = int(ob.get("pathfindr_pin_id", 0))
            if pid > 0:
                by_id.setdefault(pid, {})[role] = ob
    pairs = []
    for pid in sorted(by_id):
        d = by_id[pid]
        if "pin_map" in d and "pin_dem" in d:
            pairs.append((pid, d["pin_map"], d["pin_dem"]))
    return pairs


def get_edition_defaults(scene, terrain_ob=None) -> dict:
    raw = scene.get("pathfindr_defaults_json")
    if not raw and terrain_ob is not None:
        raw = terrain_ob.get("pathfindr_defaults_json")
    if raw:
        try:
            return json.loads(str(raw))
        except Exception:
            pass
    return {}


# ---------------------------------------------------------------------------
# Sun math (Pathfindr Compass Convention: 0=N/+Y, 90=E/+X, 312=NW -> SE shadows)
# ---------------------------------------------------------------------------


def compass_to_sun_euler(azimuth_deg: float, elevation_deg: float) -> Euler:
    az = math.radians(azimuth_deg)
    el = math.radians(elevation_deg)
    sx = math.sin(az) * math.cos(el)
    sy = math.cos(az) * math.cos(el)
    sz = math.sin(el)
    ray_dir = Vector((-sx, -sy, -sz)).normalized()
    return ray_dir.to_track_quat("-Z", "Y").to_euler()


def sun_euler_to_compass(euler: Euler) -> Tuple[float, float]:
    ray_dir = (euler.to_matrix() @ Vector((0.0, 0.0, -1.0))).normalized()
    sun_vec = -ray_dir
    el = math.degrees(math.asin(max(-1.0, min(1.0, sun_vec.z))))
    az = math.degrees(math.atan2(sun_vec.x, sun_vec.y)) % 360.0
    return az, max(0.0, min(90.0, el))
