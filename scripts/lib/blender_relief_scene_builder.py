"""
Pathfindr Vintage Relief — Interactive Non-Destructive Blender Scene Builder
============================================================================
Runs inside Blender 4.2+ / 5.3+ (headless):
    blender --background --python-exit-code 1 --python scripts/lib/blender_relief_scene_builder.py -- <scene_cfg.json>

Builds a clean, self-contained `.blend` file with:
  1. High-resolution UV-mapped flat base mesh (`PathfindrVintageReliefObj`) carrying
     32-bit float vertex attributes (`dem_rel_km`, `dem_norm`, `plinth_mask`) driven
     in real time by a Geometry Nodes modifier (`Pathfindr_Relief_Control`).
  2. 1px-locked crisp beveled 3D legend swatches & detail insets (`Carto_3D_Cards`)
     with UV mapping and independent real-time height Geometry Nodes (`Pathfindr_Cards_Height`).
  3. Dual-mode archival material (`PathfindrVintageLitho`) with packed vintage lithograph
     texture + instant Clay Shading Pass + Hypsometric Elevation QA mode.
  4. Pathfindr Signature Raking Sun (`PathfindrNWGoldenSun`), Slate-Indigo Sky, and
     pixel-locked orthographic print camera (`OrthoPlateCam`).
  5. Optional commercial-safe CC0 OpenVDB alpine clouds (`CloudVDB_*`) wired for
     auto-lifting above exaggerated summits via the Pathfindr Relief Studio add-on.
"""

import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector


def _set_gn_socket(mod, ng, name: str, value) -> None:
    sid = None
    for item in ng.interface.items_tree:
        if getattr(item, "item_type", None) == "SOCKET" and getattr(item, "in_out", None) == "INPUT":
            if item.name == name:
                sid = item.identifier
                break
    if sid is None:
        return
    if hasattr(mod, "properties") and hasattr(mod.properties, "inputs") and sid in mod.properties.inputs:
        mod.properties.inputs[sid]["value"] = value
        return
    try:
        mod[sid] = value
    except Exception:
        pass


def _ensure_collection(name: str):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def _link_only_to(ob, col):
    for c in list(ob.users_collection):
        c.objects.unlink(ob)
    col.objects.link(ob)


def _configure_cycles(scene, res_x: int, res_y: int, samples: int):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4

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
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "16"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return used_backend


def _build_relief_geonodes(defaults: dict, z_max_km: float):
    ng = bpy.data.node_groups.new("Pathfindr_Relief_Control_GN", "GeometryNodeTree")

    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_exag = ng.interface.new_socket(name="Exaggeration", in_out="INPUT", socket_type="NodeSocketFloat")
    s_exag.default_value = float(defaults["land_exaggeration"])
    s_exag.min_value = 0.0
    s_exag.max_value = 25.0

    s_nl = ng.interface.new_socket(name="Nonlinear Lift", in_out="INPUT", socket_type="NodeSocketFloat")
    s_nl.default_value = float(defaults["nonlinear_lift"])
    s_nl.min_value = 0.0
    s_nl.max_value = 1.0

    s_gam = ng.interface.new_socket(name="Lift Gamma", in_out="INPUT", socket_type="NodeSocketFloat")
    s_gam.default_value = float(defaults.get("lift_gamma", 0.62))
    s_gam.min_value = 0.20
    s_gam.max_value = 1.60

    s_pl = ng.interface.new_socket(name="Plinth (m)", in_out="INPUT", socket_type="NodeSocketFloat")
    s_pl.default_value = float(defaults["plinth_m"])
    s_pl.min_value = 0.0
    s_pl.max_value = 500.0

    s_zmax = ng.interface.new_socket(name="Z Max (km)", in_out="INPUT", socket_type="NodeSocketFloat")
    s_zmax.default_value = float(z_max_km)
    s_zmax.min_value = 0.001
    s_zmax.max_value = 100.0

    nodes = ng.nodes
    links = ng.links

    n_in = nodes.new("NodeGroupInput")
    n_in.location = (-900, 0)
    n_out = nodes.new("NodeGroupOutput")
    n_out.location = (900, 0)

    n_rel = nodes.new("GeometryNodeInputNamedAttribute")
    n_rel.data_type = "FLOAT"
    n_rel.inputs["Name"].default_value = "dem_rel_km"
    n_rel.location = (-680, 220)

    n_norm = nodes.new("GeometryNodeInputNamedAttribute")
    n_norm.data_type = "FLOAT"
    n_norm.inputs["Name"].default_value = "dem_norm"
    n_norm.location = (-680, 40)

    n_plinth_attr = nodes.new("GeometryNodeInputNamedAttribute")
    n_plinth_attr.data_type = "FLOAT"
    n_plinth_attr.inputs["Name"].default_value = "plinth_mask"
    n_plinth_attr.location = (-680, -260)

    # pow(max(dem_norm, 0), Lift Gamma)
    n_clamp = nodes.new("ShaderNodeMath")
    n_clamp.operation = "MAXIMUM"
    n_clamp.inputs[1].default_value = 0.0
    n_clamp.location = (-460, 40)
    links.new(n_norm.outputs["Attribute"], n_clamp.inputs[0])

    n_pow = nodes.new("ShaderNodeMath")
    n_pow.operation = "POWER"
    n_pow.location = (-260, 40)
    links.new(n_clamp.outputs["Value"], n_pow.inputs[0])
    links.new(n_in.outputs["Lift Gamma"], n_pow.inputs[1])

    # Nonlinear Lift * Z Max (km)
    n_nl_zmax = nodes.new("ShaderNodeMath")
    n_nl_zmax.operation = "MULTIPLY"
    n_nl_zmax.location = (-260, -110)
    links.new(n_in.outputs["Nonlinear Lift"], n_nl_zmax.inputs[0])
    links.new(n_in.outputs["Z Max (km)"], n_nl_zmax.inputs[1])

    # nl_term = nl * z_max * (dem_norm ^ gamma)
    n_nl_term = nodes.new("ShaderNodeMath")
    n_nl_term.operation = "MULTIPLY"
    n_nl_term.location = (-60, 40)
    links.new(n_pow.outputs["Value"], n_nl_term.inputs[0])
    links.new(n_nl_zmax.outputs["Value"], n_nl_term.inputs[1])

    # z_boosted = dem_rel_km + nl_term
    n_boosted = nodes.new("ShaderNodeMath")
    n_boosted.operation = "ADD"
    n_boosted.location = (120, 140)
    links.new(n_rel.outputs["Attribute"], n_boosted.inputs[0])
    links.new(n_nl_term.outputs["Value"], n_boosted.inputs[1])

    # z_exag = z_boosted * Exaggeration
    n_exag = nodes.new("ShaderNodeMath")
    n_exag.operation = "MULTIPLY"
    n_exag.location = (300, 140)
    links.new(n_boosted.outputs["Value"], n_exag.inputs[0])
    links.new(n_in.outputs["Exaggeration"], n_exag.inputs[1])

    # plinth_km = Plinth (m) * 0.001
    n_pl_km = nodes.new("ShaderNodeMath")
    n_pl_km.operation = "MULTIPLY"
    n_pl_km.inputs[1].default_value = 0.001
    n_pl_km.location = (-260, -260)
    links.new(n_in.outputs["Plinth (m)"], n_pl_km.inputs[0])

    # plinth_term = plinth_mask * plinth_km
    n_pl_term = nodes.new("ShaderNodeMath")
    n_pl_term.operation = "MULTIPLY"
    n_pl_term.location = (120, -220)
    links.new(n_plinth_attr.outputs["Attribute"], n_pl_term.inputs[0])
    links.new(n_pl_km.outputs["Value"], n_pl_term.inputs[1])

    # z_total = z_exag + plinth_term
    n_z_total = nodes.new("ShaderNodeMath")
    n_z_total.operation = "ADD"
    n_z_total.location = (470, 40)
    links.new(n_exag.outputs["Value"], n_z_total.inputs[0])
    links.new(n_pl_term.outputs["Value"], n_z_total.inputs[1])

    # Offset = (0, 0, z_total)
    n_xyz = nodes.new("ShaderNodeCombineXYZ")
    n_xyz.location = (620, -60)
    links.new(n_z_total.outputs["Value"], n_xyz.inputs["Z"])

    n_setpos = nodes.new("GeometryNodeSetPosition")
    n_setpos.location = (740, 120)
    links.new(n_in.outputs["Geometry"], n_setpos.inputs["Geometry"])
    links.new(n_xyz.outputs["Vector"], n_setpos.inputs["Offset"])

    n_smooth = nodes.new("GeometryNodeSetShadeSmooth")
    n_smooth.inputs["Shade Smooth"].default_value = True
    n_smooth.location = (820, 120)
    links.new(n_setpos.outputs["Geometry"], n_smooth.inputs["Mesh"])
    links.new(n_smooth.outputs["Mesh"], n_out.inputs["Geometry"])

    return ng


def _build_cards_geonodes(card_height_km: float):
    ng = bpy.data.node_groups.new("Pathfindr_Cards_Height_GN", "GeometryNodeTree")
    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_h = ng.interface.new_socket(name="Card Height (km)", in_out="INPUT", socket_type="NodeSocketFloat")
    s_h.default_value = float(card_height_km)
    s_h.min_value = 0.0
    s_h.max_value = 25.0

    nodes = ng.nodes
    links = ng.links
    n_in = nodes.new("NodeGroupInput")
    n_out = nodes.new("NodeGroupOutput")

    n_unit = nodes.new("GeometryNodeInputNamedAttribute")
    n_unit.data_type = "FLOAT"
    n_unit.inputs["Name"].default_value = "card_z_unit"

    n_mul = nodes.new("ShaderNodeMath")
    n_mul.operation = "MULTIPLY"
    links.new(n_unit.outputs["Attribute"], n_mul.inputs[0])
    links.new(n_in.outputs["Card Height (km)"], n_mul.inputs[1])

    n_xyz = nodes.new("ShaderNodeCombineXYZ")
    links.new(n_mul.outputs["Value"], n_xyz.inputs["Z"])

    n_setpos = nodes.new("GeometryNodeSetPosition")
    links.new(n_in.outputs["Geometry"], n_setpos.inputs["Geometry"])
    links.new(n_xyz.outputs["Vector"], n_setpos.inputs["Offset"])
    links.new(n_setpos.outputs["Geometry"], n_out.inputs["Geometry"])

    return ng


def _build_dual_mode_material(albedo_path: Path, paper_roughness: float, paper_specular: float):
    mat = bpy.data.materials.new("PathfindrVintageLitho")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (820, 0)

    n_bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Pathfindr_BSDF"
    n_bsdf.location = (520, 0)
    n_bsdf.inputs["Roughness"].default_value = float(paper_roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = float(paper_specular)

    # 1. Vintage Lithograph Texture Branch (packed into .blend!)
    n_uv = nt.nodes.new("ShaderNodeTexCoord")
    n_uv.location = (-860, 220)

    n_tex = nt.nodes.new("ShaderNodeTexImage")
    n_tex.name = "Pathfindr_MapTex"
    n_tex.extension = "EXTEND"
    n_tex.location = (-600, 220)
    if albedo_path.is_file():
        img = bpy.data.images.load(str(albedo_path), check_existing=True)
        img.name = albedo_path.name
        try:
            img.colorspace_settings.name = "sRGB"
        except Exception:
            pass
        img.pack()
        n_tex.image = img

    n_bc = nt.nodes.new("ShaderNodeBrightContrast")
    n_bc.name = "Pathfindr_MapAdjust"
    n_bc.inputs["Bright"].default_value = 0.0
    n_bc.inputs["Contrast"].default_value = 0.0
    n_bc.location = (-300, 220)
    nt.links.new(n_uv.outputs["UV"], n_tex.inputs["Vector"])
    nt.links.new(n_tex.outputs["Color"], n_bc.inputs["Color"])

    # 2. Mix -> Neutral Archival Clay Pass (0.68, 0.68, 0.68)
    n_mix_clay = nt.nodes.new("ShaderNodeMix")
    n_mix_clay.name = "Pathfindr_MixClay"
    n_mix_clay.data_type = "RGBA"
    n_mix_clay.inputs[0].default_value = 0.0  # 0 = Vintage Map, 1 = Clay
    n_mix_clay.inputs[7].default_value = (0.68, 0.68, 0.68, 1.0)
    n_mix_clay.location = (-40, 180)
    nt.links.new(n_bc.outputs["Color"], n_mix_clay.inputs[6])

    # 3. Hypsometric Elevation QA Branch (reads dem_norm attribute)
    n_attr = nt.nodes.new("ShaderNodeAttribute")
    n_attr.attribute_name = "dem_norm"
    n_attr.location = (-600, -180)

    n_ramp = nt.nodes.new("ShaderNodeValToRGB")
    n_ramp.location = (-320, -180)
    cr = n_ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.12, 0.22, 0.30, 1.0)  # sea / paper floor slate
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.96, 0.94, 0.90, 1.0)  # alpine summit snow
    e1 = cr.elements.new(0.18)
    e1.color = (0.28, 0.48, 0.34, 1.0)  # valley sage
    e2 = cr.elements.new(0.45)
    e2.color = (0.76, 0.66, 0.40, 1.0)  # warm ochre ridge
    e3 = cr.elements.new(0.76)
    e3.color = (0.62, 0.30, 0.20, 1.0)  # high volcanic / alpine crest
    nt.links.new(n_attr.outputs["Fac"], n_ramp.inputs["Fac"])

    n_mix_hypso = nt.nodes.new("ShaderNodeMix")
    n_mix_hypso.name = "Pathfindr_MixHypso"
    n_mix_hypso.data_type = "RGBA"
    n_mix_hypso.inputs[0].default_value = 0.0
    n_mix_hypso.location = (220, 60)
    nt.links.new(n_mix_clay.outputs[2], n_mix_hypso.inputs[6])
    nt.links.new(n_ramp.outputs["Color"], n_mix_hypso.inputs[7])

    nt.links.new(n_mix_hypso.outputs[2], n_bsdf.inputs["Base Color"])
    nt.links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    return mat


def _build_cards_mesh(card_boxes: list, W_km: float, H_km: float, card_h_km: float):
    max_bevel_km = max(0.015, (W_km / 2400.0) * 1.8)
    z_bot_km = -0.002
    cards_mesh = bpy.data.meshes.new("Carto_3D_Cards_Mesh")
    bm_all = bmesh.new()
    built_cards = 0

    for box in card_boxes:
        u0, v0, u1, v1 = [float(v) for v in box[:4]]
        box_h_km = float(box[4]) if len(box) >= 5 else card_h_km
        if box_h_km <= 1e-5:
            continue
        x0 = (u0 - 0.5) * W_km
        x1 = (u1 - 0.5) * W_km
        y_top = (0.5 - v0) * H_km
        y_bot = (0.5 - v1) * H_km
        bw_km = x1 - x0
        bh_km = y_top - y_bot
        if bw_km <= 1e-4 or bh_km <= 1e-4:
            continue

        bm_c = bmesh.new()
        v_bl0 = bm_c.verts.new((x0, y_bot, z_bot_km))
        v_br0 = bm_c.verts.new((x1, y_bot, z_bot_km))
        v_tr0 = bm_c.verts.new((x1, y_top, z_bot_km))
        v_tl0 = bm_c.verts.new((x0, y_top, z_bot_km))
        v_bl1 = bm_c.verts.new((x0, y_bot, box_h_km))
        v_br1 = bm_c.verts.new((x1, y_bot, box_h_km))
        v_tr1 = bm_c.verts.new((x1, y_top, box_h_km))
        v_tl1 = bm_c.verts.new((x0, y_top, box_h_km))

        prim_faces = [
            bm_c.faces.new((v_bl0, v_tl0, v_tr0, v_br0)),
            bm_c.faces.new((v_bl1, v_br1, v_tr1, v_tl1)),
            bm_c.faces.new((v_bl0, v_br0, v_br1, v_bl1)),
            bm_c.faces.new((v_br0, v_tr0, v_tr1, v_br1)),
            bm_c.faces.new((v_tr0, v_tl0, v_tl1, v_tr1)),
            bm_c.faces.new((v_tl0, v_bl0, v_bl1, v_tl1)),
        ]
        for f in prim_faces:
            f.smooth = False
        bm_c.edges.ensure_lookup_table()

        bevel_edges = [
            e for e in bm_c.edges
            if (e.verts[0].co.z > 0.0 and e.verts[1].co.z > 0.0)
            or (abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4)
        ]
        if len(box) >= 5:
            bevel_w = min(min(bw_km, bh_km) * 0.012, box_h_km * 0.08, max_bevel_km * 0.22)
        else:
            bevel_w = min(min(bw_km, bh_km) * 0.04, box_h_km * 0.22, max_bevel_km)
        if bevel_w > 1e-5 and bevel_edges:
            ret = bmesh.ops.bevel(
                bm_c,
                geom=bevel_edges,
                offset=bevel_w,
                offset_type="OFFSET",
                segments=3,
                profile=0.5,
                affect="EDGES",
                clamp_overlap=True,
            )
            for bf in ret.get("faces", []):
                bf.smooth = True

        bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
        v_map = {v: bm_all.verts.new(v.co) for v in bm_c.verts}
        for f in bm_c.faces:
            nf = bm_all.faces.new([v_map[v] for v in f.verts])
            nf.smooth = f.smooth
        bm_c.free()
        built_cards += 1

    bm_all.to_mesh(cards_mesh)
    bm_all.free()

    # Store normalized unit Z attribute for non-destructive Card Height Geometry Nodes,
    # and zero out positive Z on base mesh so Card Height (km) cleanly controls height!
    n_verts = len(cards_mesh.vertices)
    if n_verts > 0:
        coords = np.empty(n_verts * 3, dtype=np.float32)
        cards_mesh.vertices.foreach_get("co", coords)
        coords_3 = coords.reshape(n_verts, 3)
        z_orig = coords_3[:, 2].copy()
        unit_z = np.where(z_orig > 0.0, np.maximum(0.0, z_orig / max(1e-6, card_h_km)), 0.0).astype(np.float32)
        coords_3[:, 2] = np.where(z_orig > 0.0, 0.0, z_orig)
        cards_mesh.vertices.foreach_set("co", coords_3.ravel())

        attr = cards_mesh.attributes.new(name="card_z_unit", type="FLOAT", domain="POINT")
        attr.data.foreach_set("value", unit_z)

        # Analytic planar UV projection matching terrain sheet exactly (1px-locked!)
        uv_layer = cards_mesh.uv_layers.new(name="UVMap")
        n_loops = len(cards_mesh.loops)
        loop_vidx = np.empty(n_loops, dtype=np.int32)
        cards_mesh.loops.foreach_get("vertex_index", loop_vidx)
        lx = coords_3[loop_vidx, 0]
        ly = coords_3[loop_vidx, 1]
        lu = np.clip((lx / W_km) + 0.5, 0.0, 1.0).astype(np.float32)
        lv = np.clip((ly / H_km) + 0.5, 0.0, 1.0).astype(np.float32)
        uv_arr = np.stack([lu, lv], axis=-1).ravel()
        uv_layer.data.foreach_set("uv", uv_arr)

    cards_mesh.update()
    return cards_mesh, built_cards


_CC0_CLOUDPACK_ALLOWLIST = {f"cloud_{i:02d}_variant_0000.vdb" for i in range(1, 11)}
_CC0_NEG_MARKERS = ("not cc0", "no cc0", "non-commercial", "noncommercial", "by-sa", "sharealike", "all rights reserved")


def _is_cc0_vdb(p: Path) -> bool:
    if not p.is_file() or p.name not in _CC0_CLOUDPACK_ALLOWLIST:
        return False
    lic = p.parent / "LICENSE.txt"
    if not lic.is_file():
        return False
    txt = lic.read_text(errors="ignore").lower()
    if any(neg in txt for neg in _CC0_NEG_MARKERS):
        return False
    return ("cc0 1.0" in txt) or ("publicdomain/zero/1.0" in txt)


def _import_vdb_clouds(rcfg: dict, W_km: float, H_km: float, col_clouds):
    cloud_specs = rcfg.get("cloud_specs") or []
    if not cloud_specs:
        return []
    vdb_dir = Path(rcfg["clouds_vdb_dir"]).resolve() if rcfg.get("clouds_vdb_dir") else None
    avail = [vp for vp in sorted(vdb_dir.glob("*.vdb")) if _is_cc0_vdb(vp)] if (vdb_dir and vdb_dir.is_dir()) else []
    if not avail:
        print(f"  [VDB] No CC0 .vdb files found in {vdb_dir}; skipping cloud import.", flush=True)
        return []

    scene = bpy.context.scene
    scene.cycles.max_bounces = max(int(scene.cycles.max_bounces), 16)
    scene.cycles.volume_bounces = 16
    scene.cycles.volume_step_rate = 0.25
    scene.cycles.volume_max_steps = 512

    imported = []
    base_tau = float(rcfg.get("cloud_base_tau", 3.8))
    for ci, cspec in enumerate(cloud_specs):
        req_name = Path(str(cspec.get("vdb_file") or "")).name
        vdb_path = (vdb_dir / req_name) if (vdb_dir and req_name and _is_cc0_vdb(vdb_dir / req_name)) else avail[ci % len(avail)]

        bpy.ops.object.select_all(action="DESELECT")
        try:
            bpy.ops.object.volume_import(filepath=str(vdb_path))
        except Exception as exc:
            print(f"  [VDB SKIP] volume_import failed for {vdb_path.name}: {exc}", flush=True)
            continue
        co = bpy.context.active_object
        if co is None or co.type != "VOLUME":
            continue
        try:
            co.data.grids.load()
        except Exception:
            pass
        bb = [Vector(v) for v in co.bound_box]
        min_v = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        max_v = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        dims = max_v - min_v
        if dims.x < 1e-4 or dims.y < 1e-4 or dims.z < 1e-4:
            bpy.data.objects.remove(co, do_unlink=True)
            continue
        center = (min_v + max_v) * 0.5

        cu, cv = float(cspec["u"]), float(cspec["v"])
        cx = (cu - 0.5) * W_km
        cy = (0.5 - cv) * H_km
        cz = float(cspec["z_km"])
        s_km = float(cspec.get("scale_km", max(W_km, H_km) * 0.11))
        ang = math.radians(float(cspec.get("angle_deg", 28.0)))
        u_scale = s_km / float(max(dims.x, dims.y))
        thick_km = max(0.25, float(dims.z) * u_scale)

        density_scale = max(0.05, float(cspec.get("density_scale", 0.95)))
        full_density = (base_tau * density_scale) / thick_km
        aniso = max(0.35, min(0.55, float(cspec.get("anisotropy", rcfg.get("cloud_anisotropy", 0.45)))))

        cmat = bpy.data.materials.new(f"PathfindrVDBCloud_{ci}")
        cmat.use_nodes = True
        nt = cmat.node_tree
        nt.nodes.clear()
        n_out = nt.nodes.new("ShaderNodeOutputMaterial")
        n_vol = nt.nodes.new("ShaderNodeVolumePrincipled")
        n_vol.inputs["Color"].default_value = (0.98, 0.98, 0.99, 1.0)
        n_vol.inputs["Anisotropy"].default_value = aniso
        if "Density Attribute" in n_vol.inputs:
            n_vol.inputs["Density Attribute"].default_value = "density"
        n_vol.inputs["Density"].default_value = full_density
        nt.links.new(n_vol.outputs["Volume"], n_out.inputs["Volume"])

        ca, sa = math.cos(ang), math.sin(ang)
        off_x = (center.x * ca - center.y * sa) * u_scale
        off_y = (center.x * sa + center.y * ca) * u_scale
        off_z = center.z * u_scale

        co.name = f"CloudVDB_{ci}"
        co.scale = (u_scale, u_scale, u_scale)
        co.location = (cx - off_x, cy - off_y, cz - off_z)
        co.rotation_euler = (0.0, 0.0, ang)
        try:
            co.data.render.space = "OBJECT"
            co.data.render.step_size = 0.0
        except Exception:
            pass
        co.data.materials.append(cmat)
        co["pathfindr_role"] = "cloud"
        co["pathfindr_base_loc_z"] = float(co.location.z)
        co["pathfindr_local_terrain_km"] = float(cspec.get("local_terrain_km", 0.0))
        co["pathfindr_base_density"] = float(full_density)
        _link_only_to(co, col_clouds)
        imported.append(co)
    return imported


def main():
    cfg_path = Path(sys.argv[-1])
    rcfg = json.loads(cfg_path.read_text())
    work = Path(rcfg["work"])

    dem_rel_km = np.load(work / "blend_dem_rel_km.npy").astype(np.float32)
    dem_norm = np.load(work / "blend_dem_norm.npy").astype(np.float32)
    plinth_mask = np.load(work / "blend_plinth_mask.npy").astype(np.float32)

    h, w = dem_rel_km.shape
    W_km = float(rcfg["width_km"])
    H_km = float(rcfg["height_km"])
    z_max_km = float(rcfg["z_max_km"])
    scale_norm = float(rcfg["scale_norm"])
    defaults = rcfg["defaults"]

    # Reset scene cleanly
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = f"Pathfindr_{rcfg['edition_id']}"

    col_terrain = _ensure_collection("01_Terrain")
    col_cards = _ensure_collection("02_3D_Cards")
    col_lights = _ensure_collection("03_Lighting_and_Camera")
    col_clouds = _ensure_collection("04_Clouds")

    # Scene custom properties for Pathfindr Relief Studio add-on
    scene["pathfindr_edition_id"] = str(rcfg["edition_id"])
    scene["pathfindr_edition_title"] = str(rcfg["title"])
    scene["pathfindr_width_km"] = W_km
    scene["pathfindr_height_km"] = H_km
    scene["pathfindr_z_max_km"] = z_max_km
    scene["pathfindr_scale_norm"] = scale_norm
    scene["pathfindr_defaults_json"] = json.dumps(defaults)

    # Configure Cycles + Color Management
    backend = _configure_cycles(scene, rcfg["res_x"], rcfg["res_y"], rcfg.get("samples", 32))

    # Build Sky World
    world = bpy.data.worlds.new("PathfindrSlateIndigoSky")
    world.use_nodes = True
    sc = defaults["sky_color"]
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (float(sc[0]), float(sc[1]), float(sc[2]), 1.0)
    bg.inputs[1].default_value = float(defaults["sky_strength"])
    scene.world = world

    # Build Key Raking Sun
    az = math.radians(float(defaults["sun_azimuth_deg"]))
    el = math.radians(float(defaults["sun_elevation_deg"]))
    sx = math.sin(az) * math.cos(el)
    sy = math.cos(az) * math.cos(el)
    sz = math.sin(el)
    ray_dir = Vector((-sx, -sy, -sz)).normalized()

    sun = bpy.data.lights.new("PathfindrNWGoldenSun", "SUN")
    sun.energy = float(defaults["sun_energy"])
    sun.angle = math.radians(float(defaults["sun_angle_deg"]))
    sun.color = tuple(float(c) for c in defaults["sun_color"])
    sun_ob = bpy.data.objects.new("PathfindrNWGoldenSun", sun)
    sun_ob.rotation_euler = ray_dir.to_track_quat("-Z", "Y").to_euler()
    sun_ob.location = (0.0, 0.0, max(W_km, H_km) * 0.45)
    sun_ob["pathfindr_role"] = "sun"
    _link_only_to(sun_ob, col_lights)

    # Build Orthographic Print Camera
    ortho_s = max(W_km, H_km)
    cam = bpy.data.cameras.new("OrthoPlateCam")
    cam.type = "ORTHO"
    cam.ortho_scale = ortho_s
    cam.clip_start = 0.1
    cam.clip_end = max(500.0, ortho_s * 6.0)
    cam_ob = bpy.data.objects.new("OrthoPlateCam", cam)
    cam_ob.location = (0.0, 0.0, max(140.0, ortho_s * 1.5))
    cam_ob.rotation_euler = (0.0, 0.0, 0.0)
    _link_only_to(cam_ob, col_lights)
    scene.camera = cam_ob

    # Build Dual-Mode Archival Vintage Lithograph Material (packed image!)
    albedo_path = Path(rcfg["albedo_path"])
    mat = _build_dual_mode_material(
        albedo_path,
        paper_roughness=float(defaults["paper_roughness"]),
        paper_specular=float(defaults["paper_specular"]),
    )

    # Build Flat Base Terrain Mesh + 3 Float Vertex Attributes + Planar UVs
    xs = np.linspace(-W_km * 0.5, W_km * 0.5, w, dtype=np.float32)
    ys = np.linspace(H_km * 0.5, -H_km * 0.5, h, dtype=np.float32)
    xx, yy = np.meshgrid(xs, ys)
    zz = np.zeros_like(xx, dtype=np.float32)
    verts = np.stack([xx, yy, zz], axis=-1).reshape(-1).astype(np.float32)

    idx = np.arange(h * w, dtype=np.int32).reshape(h, w)
    f0 = idx[:-1, :-1].ravel()
    f1 = idx[1:, :-1].ravel()
    f2 = idx[1:, 1:].ravel()
    f3 = idx[:-1, 1:].ravel()
    loops = np.stack([f0, f1, f2, f3], axis=-1).ravel()
    n_faces = (h - 1) * (w - 1)

    mesh = bpy.data.meshes.new("PathfindrVintageReliefMesh")
    mesh.vertices.add(h * w)
    mesh.vertices.foreach_set("co", verts)
    mesh.loops.add(n_faces * 4)
    mesh.loops.foreach_set("vertex_index", loops)
    mesh.polygons.add(n_faces)
    mesh.polygons.foreach_set("loop_start", np.arange(0, n_faces * 4, 4, dtype=np.int32))
    mesh.polygons.foreach_set("loop_total", np.full(n_faces, 4, dtype=np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(n_faces, dtype=bool))

    # Vertex float attributes for real-time Geometry Nodes exaggeration
    for attr_name, arr in (
        ("dem_rel_km", dem_rel_km),
        ("dem_norm", dem_norm),
        ("plinth_mask", plinth_mask),
    ):
        attr = mesh.attributes.new(name=attr_name, type="FLOAT", domain="POINT")
        attr.data.foreach_set("value", arr.ravel().astype(np.float32))

    # Exact planar UV map (row 0 = top -> V=1, row h-1 = bottom -> V=0)
    u_lin = np.linspace(0.0, 1.0, w, dtype=np.float32)
    v_lin = np.linspace(1.0, 0.0, h, dtype=np.float32)
    uu, vv = np.meshgrid(u_lin, v_lin)
    uv_per_vert = np.stack([uu.ravel(), vv.ravel()], axis=-1)
    loop_uvs = uv_per_vert[loops].ravel().astype(np.float32)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    uv_layer.data.foreach_set("uv", loop_uvs)

    mesh.update()

    terrain_ob = bpy.data.objects.new("PathfindrVintageReliefObj", mesh)
    terrain_ob.data.materials.append(mat)
    terrain_ob["pathfindr_role"] = "terrain"
    terrain_ob["pathfindr_edition_id"] = str(rcfg["edition_id"])
    _link_only_to(terrain_ob, col_terrain)

    # Attach Non-Destructive Geometry Nodes Relief Control Modifier
    gn_relief = _build_relief_geonodes(defaults, z_max_km)
    mod_relief = terrain_ob.modifiers.new("Pathfindr_Relief_Control", "NODES")
    mod_relief.node_group = gn_relief
    _set_gn_socket(mod_relief, gn_relief, "Exaggeration", float(defaults["land_exaggeration"]))
    _set_gn_socket(mod_relief, gn_relief, "Nonlinear Lift", float(defaults["nonlinear_lift"]))
    _set_gn_socket(mod_relief, gn_relief, "Lift Gamma", float(defaults.get("lift_gamma", 0.62)))
    _set_gn_socket(mod_relief, gn_relief, "Plinth (m)", float(defaults["plinth_m"]))
    _set_gn_socket(mod_relief, gn_relief, "Z Max (km)", float(z_max_km))

    # Build 3D Beveled Legend Cards & Detail Insets (`Carto_3D_Cards`)
    card_boxes = rcfg.get("card_boxes") or []
    card_h_km = float(rcfg.get("card_height_km", 0.28 * scale_norm))
    built_cards = 0
    if card_boxes and card_h_km > 0.0:
        cards_mesh, built_cards = _build_cards_mesh(card_boxes, W_km, H_km, card_h_km)
        cards_ob = bpy.data.objects.new("Carto_3D_Cards", cards_mesh)
        cards_ob.data.materials.append(mat)
        cards_ob["pathfindr_role"] = "cards"
        cards_ob["pathfindr_scale_norm"] = scale_norm
        cards_ob["pathfindr_base_card_height_km"] = card_h_km
        cards_ob["pathfindr_base_card_height_m"] = float(defaults.get("card_height_m", 280.0))
        _link_only_to(cards_ob, col_cards)

        gn_cards = _build_cards_geonodes(card_h_km)
        mod_cards = cards_ob.modifiers.new("Pathfindr_Cards_Height", "NODES")
        mod_cards.node_group = gn_cards
        _set_gn_socket(mod_cards, gn_cards, "Card Height (km)", card_h_km)

    # Import Optional CC0 OpenVDB Volumetric Clouds
    clouds = _import_vdb_clouds(rcfg, W_km, H_km, col_clouds)

    # Select terrain object as active
    bpy.context.view_layer.objects.active = terrain_ob
    terrain_ob.select_set(True)

    # Sync add-on Scene properties if Pathfindr Relief Studio is loaded
    try:
        if hasattr(scene, "pathfindr_relief"):
            import pathfindr_relief_studio
            pathfindr_relief_studio.sync_props_from_scene(scene)
    except Exception:
        pass

    # Save compressed self-contained .blend file (with clean relative paths for any VDB volumes)
    out_blend = Path(rcfg["out_blend"])
    out_blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)
    try:
        bpy.ops.file.make_paths_relative()
        bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)
    except Exception:
        pass

    # Quick evaluation sanity check (verify GeoNodes actually displaces peaks!)
    deps = bpy.context.evaluated_depsgraph_get()
    ev_ob = terrain_ob.evaluated_get(deps)
    ev_mesh = ev_ob.to_mesh()
    ev_co = np.empty(len(ev_mesh.vertices) * 3, dtype=np.float32)
    ev_mesh.vertices.foreach_get("co", ev_co)
    ev_z_max = float(ev_co[2::3].max()) if len(ev_mesh.vertices) else 0.0
    ev_ob.to_mesh_clear()

    # Optional quick preview PNG render for QA verification
    if rcfg.get("render_preview_png"):
        preview_p = Path(rcfg["render_preview_png"])
        preview_p.parent.mkdir(parents=True, exist_ok=True)
        scene.render.resolution_x = int(rcfg.get("preview_res_x", 1200))
        scene.render.resolution_y = int(rcfg.get("preview_res_y", 900))
        scene.cycles.samples = int(rcfg.get("preview_samples", 16))
        scene.render.filepath = str(preview_p)
        bpy.ops.render.render(write_still=True)

    print(
        f"[BLEND SAVED] {out_blend.name} ({out_blend.stat().st_size / 1e6:.1f} MB) | "
        f"mesh={w}x{h} | eval_peak_Z={ev_z_max:.2f} km (exag={defaults['land_exaggeration']}x) | "
        f"cards={built_cards} | clouds={len(clouds)} | backend={backend}",
        flush=True,
    )


if __name__ == "__main__":
    main()
