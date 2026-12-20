"""
Pathfindr Relief Studio v2.0 — Blender Scene, Shader, GeoNodes, Gizmo & 3D Card Builder
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from . import compat


# ---------------------------------------------------------------------------
# Cycles & Color Management
# ---------------------------------------------------------------------------


def configure_cycles(scene, res_x: int, res_y: int, samples: int = 32) -> str:
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = max(int(scene.cycles.max_bounces), 4)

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

    scene.render.resolution_x = max(64, int(res_x))
    scene.render.resolution_y = max(64, int(res_y))
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "16"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return used_backend


# ---------------------------------------------------------------------------
# Geometry Nodes Modifiers (100% compatible with v1.0 sockets)
# ---------------------------------------------------------------------------


def build_or_get_relief_geonodes(defaults: dict, z_max_km: float):
    ng = bpy.data.node_groups.get("Pathfindr_Relief_Control_GN")
    if ng is not None:
        bpy.data.node_groups.remove(ng, do_unlink=True)
    ng = bpy.data.node_groups.new("Pathfindr_Relief_Control_GN", "GeometryNodeTree")

    ng.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")

    s_exag = ng.interface.new_socket(name="Exaggeration", in_out="INPUT", socket_type="NodeSocketFloat")
    s_exag.default_value = float(defaults.get("land_exaggeration", 3.5))
    s_exag.min_value = 0.0
    s_exag.max_value = 25.0

    s_nl = ng.interface.new_socket(name="Nonlinear Lift", in_out="INPUT", socket_type="NodeSocketFloat")
    s_nl.default_value = float(defaults.get("nonlinear_lift", 0.16))
    s_nl.min_value = 0.0
    s_nl.max_value = 1.0

    s_gam = ng.interface.new_socket(name="Lift Gamma", in_out="INPUT", socket_type="NodeSocketFloat")
    s_gam.default_value = float(defaults.get("lift_gamma", 0.62))
    s_gam.min_value = 0.20
    s_gam.max_value = 1.60

    s_pl = ng.interface.new_socket(name="Plinth (m)", in_out="INPUT", socket_type="NodeSocketFloat")
    s_pl.default_value = float(defaults.get("plinth_m", 0.0))
    s_pl.min_value = 0.0
    s_pl.max_value = 500.0

    s_zmax = ng.interface.new_socket(name="Z Max (km)", in_out="INPUT", socket_type="NodeSocketFloat")
    s_zmax.default_value = max(0.001, float(z_max_km))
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

    n_nl_zmax = nodes.new("ShaderNodeMath")
    n_nl_zmax.operation = "MULTIPLY"
    n_nl_zmax.location = (-260, -110)
    links.new(n_in.outputs["Nonlinear Lift"], n_nl_zmax.inputs[0])
    links.new(n_in.outputs["Z Max (km)"], n_nl_zmax.inputs[1])

    n_nl_term = nodes.new("ShaderNodeMath")
    n_nl_term.operation = "MULTIPLY"
    n_nl_term.location = (-60, 40)
    links.new(n_pow.outputs["Value"], n_nl_term.inputs[0])
    links.new(n_nl_zmax.outputs["Value"], n_nl_term.inputs[1])

    n_boosted = nodes.new("ShaderNodeMath")
    n_boosted.operation = "ADD"
    n_boosted.location = (120, 140)
    links.new(n_rel.outputs["Attribute"], n_boosted.inputs[0])
    links.new(n_nl_term.outputs["Value"], n_boosted.inputs[1])

    n_exag = nodes.new("ShaderNodeMath")
    n_exag.operation = "MULTIPLY"
    n_exag.location = (300, 140)
    links.new(n_boosted.outputs["Value"], n_exag.inputs[0])
    links.new(n_in.outputs["Exaggeration"], n_exag.inputs[1])

    n_pl_km = nodes.new("ShaderNodeMath")
    n_pl_km.operation = "MULTIPLY"
    n_pl_km.inputs[1].default_value = 0.001
    n_pl_km.location = (-260, -260)
    links.new(n_in.outputs["Plinth (m)"], n_pl_km.inputs[0])

    n_pl_term = nodes.new("ShaderNodeMath")
    n_pl_term.operation = "MULTIPLY"
    n_pl_term.location = (120, -220)
    links.new(n_plinth_attr.outputs["Attribute"], n_pl_term.inputs[0])
    links.new(n_pl_km.outputs["Value"], n_pl_term.inputs[1])

    n_z_total = nodes.new("ShaderNodeMath")
    n_z_total.operation = "ADD"
    n_z_total.location = (470, 40)
    links.new(n_exag.outputs["Value"], n_z_total.inputs[0])
    links.new(n_pl_term.outputs["Value"], n_z_total.inputs[1])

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


def build_or_get_cards_geonodes(card_height_km: float):
    ng = bpy.data.node_groups.get("Pathfindr_Cards_Height_GN")
    if ng is not None:
        bpy.data.node_groups.remove(ng, do_unlink=True)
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


# ---------------------------------------------------------------------------
# Materials: Vintage Litho + Procedural Custom Carto Shader
# ---------------------------------------------------------------------------


def build_vintage_material(albedo_path: Path, paper_roughness: float = 0.93, paper_specular: float = 0.08):
    mat = bpy.data.materials.get("PathfindrVintageLitho")
    if mat is None:
        mat = bpy.data.materials.new("PathfindrVintageLitho")
    mat["pathfindr_shader_kind"] = "vintage"
    nt = compat.ensure_node_tree(mat)
    nt.nodes.clear()

    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (820, 0)

    n_bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Pathfindr_BSDF"
    n_bsdf.location = (520, 0)
    n_bsdf.inputs["Roughness"].default_value = float(paper_roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = float(paper_specular)

    n_uv = nt.nodes.new("ShaderNodeTexCoord")
    n_uv.location = (-860, 220)

    n_tex = nt.nodes.new("ShaderNodeTexImage")
    n_tex.name = "Pathfindr_MapTex"
    n_tex.extension = "EXTEND"
    n_tex.location = (-600, 220)
    if albedo_path and Path(albedo_path).is_file():
        img = bpy.data.images.load(str(albedo_path), check_existing=False)
        img.name = Path(albedo_path).name
        try:
            img.colorspace_settings.name = "sRGB"
        except Exception:
            pass
        try:
            img.pack()
        except Exception:
            pass
        n_tex.image = img

    n_bc = nt.nodes.new("ShaderNodeBrightContrast")
    n_bc.name = "Pathfindr_MapAdjust"
    n_bc.inputs["Bright"].default_value = 0.0
    n_bc.inputs["Contrast"].default_value = 0.0
    n_bc.location = (-300, 220)
    nt.links.new(n_uv.outputs["UV"], n_tex.inputs["Vector"])
    nt.links.new(n_tex.outputs["Color"], n_bc.inputs["Color"])

    n_mix_clay = nt.nodes.new("ShaderNodeMix")
    n_mix_clay.name = "Pathfindr_MixClay"
    n_mix_clay.data_type = "RGBA"
    n_mix_clay.inputs[0].default_value = 0.0
    n_mix_clay.inputs[7].default_value = (0.68, 0.68, 0.68, 1.0)
    n_mix_clay.location = (-40, 180)
    nt.links.new(n_bc.outputs["Color"], n_mix_clay.inputs[6])

    n_attr = nt.nodes.new("ShaderNodeAttribute")
    n_attr.attribute_name = "dem_norm"
    n_attr.location = (-600, -180)

    n_ramp = nt.nodes.new("ShaderNodeValToRGB")
    n_ramp.location = (-320, -180)
    cr = n_ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.12, 0.22, 0.30, 1.0)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.96, 0.94, 0.90, 1.0)
    cr.elements.new(0.18).color = (0.28, 0.48, 0.34, 1.0)
    cr.elements.new(0.45).color = (0.76, 0.66, 0.40, 1.0)
    cr.elements.new(0.76).color = (0.62, 0.30, 0.20, 1.0)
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


def apply_palette_to_custom_material(mat, palette_key: str) -> None:
    pal = compat.CUSTOM_PALETTES.get(palette_key) or compat.CUSTOM_PALETTES["PARCHMENT_OCHRE"]
    nt = compat.ensure_node_tree(mat)
    if nt is None:
        return

    ramp = nt.nodes.get("Pathfindr_HypsoRamp")
    if ramp is not None:
        cr = ramp.color_ramp
        while len(cr.elements) > 2:
            cr.elements.remove(cr.elements[-1])
        stops = pal["stops"]
        cr.elements[0].position = stops[0][0]
        cr.elements[0].color = stops[0][1]
        cr.elements[1].position = stops[-1][0]
        cr.elements[1].color = stops[-1][1]
        for pos, col in stops[1:-1]:
            cr.elements.new(pos).color = col

    rock_node = nt.nodes.get("Pathfindr_RockMix")
    if rock_node is not None:
        rock_node.inputs[7].default_value = pal["rock"]

    snow_node = nt.nodes.get("Pathfindr_SnowMix")
    if snow_node is not None:
        snow_node.inputs[7].default_value = pal["snow"]

    water_node = nt.nodes.get("Pathfindr_WaterMix")
    if water_node is not None:
        water_node.inputs[7].default_value = pal["water"]

    contour_node = nt.nodes.get("Pathfindr_ContourMix")
    if contour_node is not None:
        contour_node.inputs[7].default_value = pal["contour"]


def build_custom_carto_material(
    palette_key: str = "PARCHMENT_OCHRE",
    paper_roughness: float = 0.93,
    paper_specular: float = 0.08,
    width_km: float = 50.0,
):
    mat = bpy.data.materials.get("PathfindrCustomCarto")
    if mat is None:
        mat = bpy.data.materials.new("PathfindrCustomCarto")
    mat["pathfindr_shader_kind"] = "custom"
    nt = compat.ensure_node_tree(mat)
    nt.nodes.clear()

    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    n_out.location = (1350, 0)

    n_bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Pathfindr_BSDF"
    n_bsdf.location = (1080, 0)
    n_bsdf.inputs["Roughness"].default_value = float(paper_roughness)
    if "Specular IOR Level" in n_bsdf.inputs:
        n_bsdf.inputs["Specular IOR Level"].default_value = float(paper_specular)

    # Attributes
    a_dem_norm = nt.nodes.new("ShaderNodeAttribute")
    a_dem_norm.attribute_name = "dem_norm"
    a_dem_norm.location = (-1100, 320)

    a_dem_m = nt.nodes.new("ShaderNodeAttribute")
    a_dem_m.attribute_name = "dem_raw_m"
    a_dem_m.location = (-1100, -420)

    a_slope = nt.nodes.new("ShaderNodeAttribute")
    a_slope.attribute_name = "slope_norm"
    a_slope.location = (-1100, 80)

    a_water = nt.nodes.new("ShaderNodeAttribute")
    a_water.attribute_name = "water_mask"
    a_water.location = (-1100, -160)

    # 1. Hypsometric Elevation Ramp
    n_ramp = nt.nodes.new("ShaderNodeValToRGB")
    n_ramp.name = "Pathfindr_HypsoRamp"
    n_ramp.location = (-820, 340)
    nt.links.new(a_dem_norm.outputs["Fac"], n_ramp.inputs["Fac"])

    # 2. Slope-Driven Rock / Cliff Accent
    n_rock_range = nt.nodes.new("ShaderNodeMapRange")
    n_rock_range.name = "Pathfindr_RockThreshold"
    n_rock_range.clamp = True
    n_rock_range.inputs["From Min"].default_value = 0.28
    n_rock_range.inputs["From Max"].default_value = 0.78
    n_rock_range.inputs["To Min"].default_value = 0.0
    n_rock_range.inputs["To Max"].default_value = 0.45
    n_rock_range.location = (-820, 80)
    nt.links.new(a_slope.outputs["Fac"], n_rock_range.inputs["Value"])

    n_rock_mix = nt.nodes.new("ShaderNodeMix")
    n_rock_mix.name = "Pathfindr_RockMix"
    n_rock_mix.data_type = "RGBA"
    n_rock_mix.location = (-520, 260)
    nt.links.new(n_rock_range.outputs["Result"], n_rock_mix.inputs[0])
    nt.links.new(n_ramp.outputs["Color"], n_rock_mix.inputs[6])

    # 3. Elevation-Driven Ridge / Snow Tint
    n_snow_range = nt.nodes.new("ShaderNodeMapRange")
    n_snow_range.name = "Pathfindr_SnowRange"
    n_snow_range.clamp = True
    n_snow_range.inputs["From Min"].default_value = 0.72
    n_snow_range.inputs["From Max"].default_value = 0.96
    n_snow_range.inputs["To Min"].default_value = 0.0
    n_snow_range.inputs["To Max"].default_value = 0.55
    n_snow_range.location = (-820, -100)
    nt.links.new(a_dem_norm.outputs["Fac"], n_snow_range.inputs["Value"])

    n_snow_mix = nt.nodes.new("ShaderNodeMix")
    n_snow_mix.name = "Pathfindr_SnowMix"
    n_snow_mix.data_type = "RGBA"
    n_snow_mix.location = (-280, 240)
    nt.links.new(n_snow_range.outputs["Result"], n_snow_mix.inputs[0])
    nt.links.new(n_rock_mix.outputs[2], n_snow_mix.inputs[6])

    # 4. Matte Cotton-Rag Paper Grain (color variation + roughness modulation)
    n_texcoord = nt.nodes.new("ShaderNodeTexCoord")
    n_texcoord.location = (-1100, 620)
    n_noise_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_noise_fine.name = "Pathfindr_PaperNoise"
    n_noise_fine.inputs["Scale"].default_value = max(25.0, 1400.0 / max(1.0, width_km))
    n_noise_fine.inputs["Detail"].default_value = 6.0
    n_noise_fine.inputs["Roughness"].default_value = 0.65
    n_noise_fine.location = (-820, 620)
    nt.links.new(n_texcoord.outputs["Object"], n_noise_fine.inputs["Vector"])

    n_grain_map = nt.nodes.new("ShaderNodeMapRange")
    n_grain_map.name = "Pathfindr_GrainStrength"
    n_grain_map.clamp = True
    n_grain_map.inputs["From Min"].default_value = 0.25
    n_grain_map.inputs["From Max"].default_value = 0.75
    n_grain_map.inputs["To Min"].default_value = 0.94
    n_grain_map.inputs["To Max"].default_value = 1.04
    n_grain_map.location = (-520, 620)
    nt.links.new(n_noise_fine.outputs["Fac"], n_grain_map.inputs["Value"])

    n_grain_mix = nt.nodes.new("ShaderNodeMix")
    n_grain_mix.name = "Pathfindr_PaperGrainMul"
    n_grain_mix.data_type = "RGBA"
    n_grain_mix.blend_type = "MULTIPLY"
    n_grain_mix.inputs[0].default_value = 0.45
    n_grain_mix.location = (-40, 320)
    nt.links.new(n_snow_mix.outputs[2], n_grain_mix.inputs[6])
    nt.links.new(n_grain_map.outputs["Result"], n_grain_mix.inputs[7])

    # 5. Procedural Elevation Contour Lines (continuous zero-crossings via fract(v+0.5)-0.5)
    n_cdiv = nt.nodes.new("ShaderNodeMath")
    n_cdiv.name = "Pathfindr_ContourInterval"
    n_cdiv.operation = "DIVIDE"
    n_cdiv.inputs[1].default_value = 100.0
    n_cdiv.location = (-860, -420)
    nt.links.new(a_dem_m.outputs["Fac"], n_cdiv.inputs[0])

    n_cadd = nt.nodes.new("ShaderNodeMath")
    n_cadd.operation = "ADD"
    n_cadd.inputs[1].default_value = 0.5
    n_cadd.location = (-680, -420)
    nt.links.new(n_cdiv.outputs["Value"], n_cadd.inputs[0])

    n_cfrac = nt.nodes.new("ShaderNodeMath")
    n_cfrac.operation = "FRACT"
    n_cfrac.location = (-520, -420)
    nt.links.new(n_cadd.outputs["Value"], n_cfrac.inputs[0])

    n_csub = nt.nodes.new("ShaderNodeMath")
    n_csub.operation = "SUBTRACT"
    n_csub.inputs[1].default_value = 0.5
    n_csub.location = (-360, -420)
    nt.links.new(n_cfrac.outputs["Value"], n_csub.inputs[0])

    n_cabs = nt.nodes.new("ShaderNodeMath")
    n_cabs.operation = "ABSOLUTE"
    n_cabs.location = (-200, -420)
    nt.links.new(n_csub.outputs["Value"], n_cabs.inputs[0])

    # Slope-compensated width threshold: weight * (0.002 + 0.18 * slope_norm) -> razor sharp on flat terraces too!
    n_cw_slope = nt.nodes.new("ShaderNodeMath")
    n_cw_slope.operation = "MULTIPLY_ADD"
    n_cw_slope.inputs[1].default_value = 0.18
    n_cw_slope.inputs[2].default_value = 0.002
    n_cw_slope.location = (-520, -600)
    nt.links.new(a_slope.outputs["Fac"], n_cw_slope.inputs[0])

    n_cw_scale = nt.nodes.new("ShaderNodeMath")
    n_cw_scale.name = "Pathfindr_ContourWeight"
    n_cw_scale.operation = "MULTIPLY"
    n_cw_scale.inputs[1].default_value = 0.75
    n_cw_scale.location = (-340, -600)
    nt.links.new(n_cw_slope.outputs["Value"], n_cw_scale.inputs[0])

    n_cstep = nt.nodes.new("ShaderNodeMapRange")
    n_cstep.clamp = True
    n_cstep.inputs["From Min"].default_value = 0.0
    n_cstep.inputs["To Min"].default_value = 1.0
    n_cstep.inputs["To Max"].default_value = 0.0
    n_cstep.location = (-20, -460)
    nt.links.new(n_cabs.outputs["Value"], n_cstep.inputs["Value"])
    nt.links.new(n_cw_scale.outputs["Value"], n_cstep.inputs["From Max"])

    # Mask contours out of water and scale by contour_opacity (0 = off)
    n_inv_water = nt.nodes.new("ShaderNodeMath")
    n_inv_water.operation = "SUBTRACT"
    n_inv_water.use_clamp = True
    n_inv_water.inputs[0].default_value = 1.0
    n_inv_water.location = (-520, -240)
    nt.links.new(a_water.outputs["Fac"], n_inv_water.inputs[1])

    n_cmask_land = nt.nodes.new("ShaderNodeMath")
    n_cmask_land.operation = "MULTIPLY"
    n_cmask_land.location = (140, -380)
    nt.links.new(n_cstep.outputs["Result"], n_cmask_land.inputs[0])
    nt.links.new(n_inv_water.outputs["Value"], n_cmask_land.inputs[1])

    n_copac = nt.nodes.new("ShaderNodeMath")
    n_copac.name = "Pathfindr_ContourOpacity"
    n_copac.operation = "MULTIPLY"
    n_copac.use_clamp = True
    n_copac.inputs[1].default_value = 0.0
    n_copac.location = (280, -320)
    nt.links.new(n_cmask_land.outputs["Value"], n_copac.inputs[0])

    n_contour_mix = nt.nodes.new("ShaderNodeMix")
    n_contour_mix.name = "Pathfindr_ContourMix"
    n_contour_mix.data_type = "RGBA"
    n_contour_mix.location = (380, 120)
    nt.links.new(n_copac.outputs["Value"], n_contour_mix.inputs[0])
    nt.links.new(n_grain_mix.outputs[2], n_contour_mix.inputs[6])

    # 6. Water / Ocean Mask Toggle
    n_water_enable = nt.nodes.new("ShaderNodeMath")
    n_water_enable.name = "Pathfindr_WaterEnable"
    n_water_enable.operation = "MULTIPLY"
    n_water_enable.use_clamp = True
    n_water_enable.inputs[1].default_value = 1.0
    n_water_enable.location = (-20, -180)
    nt.links.new(a_water.outputs["Fac"], n_water_enable.inputs[0])

    n_water_mix = nt.nodes.new("ShaderNodeMix")
    n_water_mix.name = "Pathfindr_WaterMix"
    n_water_mix.data_type = "RGBA"
    n_water_mix.location = (560, 120)
    nt.links.new(n_water_enable.outputs["Value"], n_water_mix.inputs[0])
    nt.links.new(n_contour_mix.outputs[2], n_water_mix.inputs[6])

    # 7. Clay / Hypso QA switches (matching PathfindrVintageLitho convention)
    n_mix_clay = nt.nodes.new("ShaderNodeMix")
    n_mix_clay.name = "Pathfindr_MixClay"
    n_mix_clay.data_type = "RGBA"
    n_mix_clay.inputs[0].default_value = 0.0
    n_mix_clay.inputs[7].default_value = (0.68, 0.68, 0.68, 1.0)
    n_mix_clay.location = (740, 120)
    nt.links.new(n_water_mix.outputs[2], n_mix_clay.inputs[6])

    n_qa_ramp = nt.nodes.new("ShaderNodeValToRGB")
    n_qa_ramp.location = (500, -240)
    cr = n_qa_ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.12, 0.22, 0.30, 1.0)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.96, 0.94, 0.90, 1.0)
    cr.elements.new(0.25).color = (0.28, 0.55, 0.38, 1.0)
    cr.elements.new(0.60).color = (0.85, 0.62, 0.24, 1.0)
    nt.links.new(a_dem_norm.outputs["Fac"], n_qa_ramp.inputs["Fac"])

    n_mix_hypso = nt.nodes.new("ShaderNodeMix")
    n_mix_hypso.name = "Pathfindr_MixHypso"
    n_mix_hypso.data_type = "RGBA"
    n_mix_hypso.inputs[0].default_value = 0.0
    n_mix_hypso.location = (910, 60)
    nt.links.new(n_mix_clay.outputs[2], n_mix_hypso.inputs[6])
    nt.links.new(n_qa_ramp.outputs["Color"], n_mix_hypso.inputs[7])

    nt.links.new(n_mix_hypso.outputs[2], n_bsdf.inputs["Base Color"])
    nt.links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    apply_palette_to_custom_material(mat, palette_key)
    return mat


# ---------------------------------------------------------------------------
# Terrain Mesh & Full Scene Builder
# ---------------------------------------------------------------------------


def _set_point_float_attr(mesh, name: str, arr: np.ndarray) -> None:
    attr = mesh.attributes.get(name)
    if attr is None:
        attr = mesh.attributes.new(name=name, type="FLOAT", domain="POINT")
    attr.data.foreach_set("value", np.asarray(arr, dtype=np.float32).ravel())


def build_terrain_mesh(work_dir: Path, W_km: float, H_km: float) -> Tuple[bpy.types.Mesh, Tuple[int, int]]:
    dem_rel_km = np.load(work_dir / "dem_rel_km.npy").astype(np.float32)
    dem_norm = np.load(work_dir / "dem_norm.npy").astype(np.float32)
    plinth_mask = np.load(work_dir / "plinth_mask.npy").astype(np.float32)
    h, w = dem_rel_km.shape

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

    _set_point_float_attr(mesh, "dem_rel_km", dem_rel_km)
    _set_point_float_attr(mesh, "dem_norm", dem_norm)
    _set_point_float_attr(mesh, "plinth_mask", plinth_mask)

    for opt_name in ("dem_unmasked_rel_km", "dem_unmasked_norm", "dem_raw_m", "water_mask", "slope_norm", "curvature_norm"):
        p = work_dir / f"{opt_name}.npy"
        if p.is_file():
            _set_point_float_attr(mesh, opt_name, np.load(p).astype(np.float32))

    u_lin = np.linspace(0.0, 1.0, w, dtype=np.float32)
    v_lin = np.linspace(1.0, 0.0, h, dtype=np.float32)
    uu, vv = np.meshgrid(u_lin, v_lin)
    uv_per_vert = np.stack([uu.ravel(), vv.ravel()], axis=-1)
    loop_uvs = uv_per_vert[loops].ravel().astype(np.float32)
    uv_layer = mesh.uv_layers.new(name="UVMap")
    uv_layer.data.foreach_set("uv", loop_uvs)
    mesh.update()
    return mesh, (w, h)


def ensure_lighting_and_camera(scene, W_km: float, H_km: float, defaults: dict, res_long: int = 2400) -> Tuple:
    col_lights = compat.ensure_collection("03_Lighting_and_Camera", scene)

    if scene.world is None:
        world = bpy.data.worlds.new("PathfindrSlateIndigoSky")
        scene.world = world
    else:
        world = scene.world
    wnt = compat.ensure_node_tree(world)
    bg = wnt.nodes.get("Background")
    if bg is not None:
        sc = defaults.get("sky_color", [0.66, 0.74, 0.88])
        bg.inputs[0].default_value = (float(sc[0]), float(sc[1]), float(sc[2]), 1.0)
        bg.inputs[1].default_value = float(defaults.get("sky_strength", 0.5))

    sun_ob = compat.find_sun_object(scene)
    if sun_ob is None:
        sun = bpy.data.lights.new("PathfindrNWGoldenSun", "SUN")
        sun_ob = bpy.data.objects.new("PathfindrNWGoldenSun", sun)
    sun = sun_ob.data
    sun.energy = float(defaults.get("sun_energy", 2.7))
    sun.angle = math.radians(float(defaults.get("sun_angle_deg", 5.0)))
    sun_col = defaults.get("sun_color", [1.0, 0.9, 0.73])
    sun.color = tuple(float(c) for c in sun_col)
    sun_ob.rotation_euler = compat.compass_to_sun_euler(
        float(defaults.get("sun_azimuth_deg", 312.0)),
        float(defaults.get("sun_elevation_deg", 24.0)),
    )
    sun_ob.location = (0.0, 0.0, max(W_km, H_km) * 0.45)
    sun_ob["pathfindr_role"] = "sun"
    compat.link_only_to(sun_ob, col_lights)

    ortho_s = max(W_km, H_km)
    cam_ob = scene.objects.get("OrthoPlateCam")
    if cam_ob is None or cam_ob.type != "CAMERA":
        cam = bpy.data.cameras.new("OrthoPlateCam")
        cam_ob = bpy.data.objects.new("OrthoPlateCam", cam)
    cam = cam_ob.data
    cam.type = "ORTHO"
    cam.ortho_scale = ortho_s
    cam.clip_start = 0.1
    cam.clip_end = max(500.0, ortho_s * 6.0)
    cam_ob.location = (0.0, 0.0, max(140.0, ortho_s * 1.5))
    cam_ob.rotation_euler = (0.0, 0.0, 0.0)
    compat.link_only_to(cam_ob, col_lights)
    scene.camera = cam_ob

    if W_km >= H_km:
        rx = res_long
        ry = max(64, int(round(res_long * (H_km / max(1e-4, W_km)))))
    else:
        ry = res_long
        rx = max(64, int(round(res_long * (W_km / max(1e-4, H_km)))))
    configure_cycles(scene, rx, ry, samples=32)
    return sun_ob, cam_ob


def build_scene_from_bundle(context, work_dir: Path, meta: dict, custom_palette: str = "PARCHMENT_OCHRE", clear_existing: bool = True) -> bpy.types.Object:
    scene = context.scene
    if clear_existing:
        for ob in list(scene.objects):
            if ob.get("pathfindr_role") in {"terrain", "cards", "card_guide", "neatline_frame", "dem_guide", "pin_map", "pin_dem", "corner_pin"} or ob.name in {
                "PathfindrVintageReliefObj",
                "Carto_3D_Cards",
                "Pathfindr_Neatline_Frame",
                "Pathfindr_DEM_Guide",
            }:
                bpy.data.objects.remove(ob, do_unlink=True)

    col_terrain = compat.ensure_collection("01_Terrain", scene)
    compat.ensure_collection("02_3D_Cards", scene)
    compat.ensure_collection("02b_Card_Guides", scene)
    compat.ensure_collection("03_Lighting_and_Camera", scene)
    compat.ensure_collection("04_Clouds", scene)
    compat.ensure_collection("05_Guides", scene)

    W_km = float(meta["width_km"])
    H_km = float(meta["height_km"])
    z_max_km = max(0.001, float(meta.get("z_max_km", 1.0)))
    scale_norm = float(meta.get("scale_norm", W_km / 92.0))
    workflow = str(meta.get("workflow", "georef"))

    defaults = {
        "land_exaggeration": 0.0 if workflow == "ungeoref_scan" else (2.8 if workflow == "custom" else 3.2),
        "nonlinear_lift": 0.16,
        "lift_gamma": 0.62,
        "plinth_m": 45.0 if meta.get("is_coastal") else 0.0,
        "card_height_m": 280.0,
        "sun_azimuth_deg": 312.0,
        "sun_elevation_deg": 24.0,
        "sun_angle_deg": 5.0,
        "sun_energy": 2.7,
        "sun_color": [1.0, 0.9, 0.73],
        "sky_color": [0.66, 0.74, 0.88],
        "sky_strength": 0.5,
        "paper_roughness": 0.93,
        "paper_specular": 0.08,
    }

    scene["pathfindr_edition_id"] = str(meta.get("edition_id", "pathfindr_map"))
    scene["pathfindr_edition_title"] = str(meta.get("title", "Pathfindr Map"))
    scene["pathfindr_width_km"] = W_km
    scene["pathfindr_height_km"] = H_km
    scene["pathfindr_z_max_km"] = z_max_km
    scene["pathfindr_scale_norm"] = scale_norm
    scene["pathfindr_defaults_json"] = json.dumps(defaults)
    scene["pathfindr_work_dir"] = str(work_dir)
    scene["pathfindr_workflow"] = workflow
    scene["pathfindr_mesh_wh"] = json.dumps(meta.get("mesh_wh", [0, 0]))

    ensure_lighting_and_camera(scene, W_km, H_km, defaults, res_long=2400)

    if workflow == "custom":
        mat = build_custom_carto_material(
            palette_key=custom_palette,
            paper_roughness=defaults["paper_roughness"],
            paper_specular=defaults["paper_specular"],
            width_km=W_km,
        )
    else:
        albedo_p = Path(meta.get("albedo_path") or (work_dir / "albedo.jpg"))
        mat = build_vintage_material(albedo_p, defaults["paper_roughness"], defaults["paper_specular"])

    mesh, (mw, mh) = build_terrain_mesh(work_dir, W_km, H_km)
    terrain_ob = bpy.data.objects.new("PathfindrVintageReliefObj", mesh)
    terrain_ob.data.materials.append(mat)
    terrain_ob["pathfindr_role"] = "terrain"
    terrain_ob["pathfindr_edition_id"] = str(meta.get("edition_id", "pathfindr_map"))
    compat.link_only_to(terrain_ob, col_terrain)

    gn_relief = build_or_get_relief_geonodes(defaults, z_max_km)
    mod_relief = terrain_ob.modifiers.new("Pathfindr_Relief_Control", "NODES")
    mod_relief.node_group = gn_relief
    compat.set_gn_input(mod_relief, "Exaggeration", defaults["land_exaggeration"])
    compat.set_gn_input(mod_relief, "Nonlinear Lift", defaults["nonlinear_lift"])
    compat.set_gn_input(mod_relief, "Lift Gamma", defaults["lift_gamma"])
    compat.set_gn_input(mod_relief, "Plinth (m)", defaults["plinth_m"])
    compat.set_gn_input(mod_relief, "Z Max (km)", z_max_km)

    # Create editable Neatline Frame gizmo for vintage scans
    if workflow != "custom":
        nuv = meta.get("neatline_uv") or [0.0, 0.0, 1.0, 1.0]
        create_or_update_neatline_frame(scene, W_km, H_km, scale_norm, nuv)

    bpy.context.view_layer.objects.active = terrain_ob
    terrain_ob.select_set(True)
    return terrain_ob


# ---------------------------------------------------------------------------
# Interactive Neatline Frame Gizmo & Instant Attribute Masking
# ---------------------------------------------------------------------------


def create_or_update_neatline_frame(scene, W_km: float, H_km: float, scale_norm: float, neatline_uv: Sequence[float]):
    col_guides = compat.ensure_collection("05_Guides", scene)
    u0, v0, u1, v1 = [float(x) for x in neatline_uv[:4]]
    x0 = (u0 - 0.5) * W_km
    x1 = (u1 - 0.5) * W_km
    y_top = (0.5 - v0) * H_km
    y_bot = (0.5 - v1) * H_km
    z_g = 0.05 * max(0.2, scale_norm)

    ob = compat.find_neatline_frame(scene)
    if ob is not None:
        bpy.data.objects.remove(ob, do_unlink=True)

    mesh = bpy.data.meshes.new("Pathfindr_Neatline_Frame_Mesh")
    bm = bmesh.new()
    v_tl = bm.verts.new((x0, y_top, z_g))
    v_tr = bm.verts.new((x1, y_top, z_g))
    v_br = bm.verts.new((x1, y_bot, z_g))
    v_bl = bm.verts.new((x0, y_bot, z_g))
    bm.edges.new((v_tl, v_tr))
    bm.edges.new((v_tr, v_br))
    bm.edges.new((v_br, v_bl))
    bm.edges.new((v_bl, v_tl))
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new("Pathfindr_Neatline_Frame", mesh)
    ob["pathfindr_role"] = "neatline_frame"
    ob.display_type = "WIRE"
    ob.show_in_front = True
    ob.hide_render = True
    ob.color = (1.0, 0.35, 0.1, 1.0)
    compat.link_only_to(ob, col_guides)
    return ob


def _read_mesh_point_attr(mesh, name: str) -> Optional[np.ndarray]:
    attr = mesh.attributes.get(name)
    if attr is None:
        return None
    arr = np.empty(len(mesh.vertices), dtype=np.float32)
    attr.data.foreach_get("value", arr)
    return arr


def _point_in_quad_mask(px: np.ndarray, py: np.ndarray, quad_xy: List[Tuple[float, float]]) -> np.ndarray:
    """Fast vectorized 2D convex quad inclusion test (returns bool array matching px/py)."""
    # Ensure consistent winding by checking signed area
    xs = [p[0] for p in quad_xy]
    ys = [p[1] for p in quad_xy]
    area2 = sum(xs[i] * ys[(i + 1) % 4] - xs[(i + 1) % 4] * ys[i] for i in range(4))
    pts = quad_xy if area2 >= 0.0 else list(reversed(quad_xy))
    inside = np.ones(px.shape, dtype=bool)
    for i in range(4):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % 4]
        cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
        inside &= (cross >= -1e-5)
    return inside


def recompute_terrain_masks(scene, terrain_ob, bevel_px: float = 1.5, apply_neatline: bool = True) -> None:
    """Recompute dem_rel_km, dem_norm, plinth_mask from unmasked arrays + Neatline Frame + Card cutouts."""
    mesh = terrain_ob.data
    un_rel = _read_mesh_point_attr(mesh, "dem_unmasked_rel_km")
    un_norm = _read_mesh_point_attr(mesh, "dem_unmasked_norm")
    if un_rel is None or un_norm is None:
        raise RuntimeError("Terrain mesh does not contain unmasked elevation attributes to re-mask.")

    wh = json.loads(str(scene.get("pathfindr_mesh_wh", "[0, 0]")))
    MW, MH = int(wh[0]), int(wh[1])
    n_verts = len(mesh.vertices)
    if MW * MH != n_verts:
        # Infer grid dims from vertex coords if needed
        raise RuntimeError(f"Mesh vertex count ({n_verts}) does not match stored grid ({MW}x{MH}).")

    W_km = float(scene.get("pathfindr_width_km", 100.0))
    H_km = float(scene.get("pathfindr_height_km", 100.0))

    coords = np.empty(n_verts * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", coords)
    coords_3 = coords.reshape(n_verts, 3)
    vx = coords_3[:, 0].reshape(MH, MW)
    vy = coords_3[:, 1].reshape(MH, MW)

    # 1. Neatline quad mask
    neat_ob = compat.find_neatline_frame(scene)
    if apply_neatline and neat_ob is not None and len(neat_ob.data.vertices) >= 4:
        mw_mat = neat_ob.matrix_world
        quad_xy = [(float((mw_mat @ v.co).x), float((mw_mat @ v.co).y)) for v in neat_ob.data.vertices[:4]]
        inside = _point_in_quad_mask(vx, vy, quad_xy).astype(np.float32)
        if bevel_px > 0.2:
            # Pure-numpy 3x3 box-blur iterations (avoids external scipy import inside Blender Python!)
            mask_s = inside.copy()
            iters = max(1, int(round(bevel_px * 1.5)))
            for _ in range(iters):
                pad = np.pad(mask_s, 1, mode="edge")
                mask_s = (
                    pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
                    + pad[1:-1, :-2] + pad[1:-1, 1:-1] + pad[1:-1, 2:]
                    + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
                ) / 9.0
            neat_mask = np.where(inside > 0.5, np.clip(mask_s * 1.1, 0.0, 1.0), mask_s * 0.4).astype(np.float32)
        else:
            neat_mask = inside
    else:
        neat_mask = np.ones((MH, MW), dtype=np.float32)

    # 2. Card box micro-ramp cutouts (if Carto_3D_Cards exist)
    card_keep = np.ones((MH, MW), dtype=np.float32)
    raw_cards = scene.get("pathfindr_card_boxes_json")
    if raw_cards:
        try:
            cboxes = json.loads(str(raw_cards))
            for box in cboxes:
                u0, v0, u1, v1 = [float(v) for v in box[:4]]
                x0 = (u0 - 0.5) * W_km
                x1 = (u1 - 0.5) * W_km
                y_top = (0.5 - v0) * H_km
                y_bot = (0.5 - v1) * H_km
                pad_km = max(W_km / max(1, MW), H_km / max(1, MH)) * 2.0
                in_c = (vx >= (x0 - pad_km)) & (vx <= (x1 + pad_km)) & (vy >= (y_bot - pad_km)) & (vy <= (y_top + pad_km))
                card_keep[in_c] = 0.0
            # Soften card edge 2 passes
            for _ in range(2):
                pad = np.pad(card_keep, 1, mode="edge")
                card_keep = (
                    pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
                    + pad[1:-1, :-2] + pad[1:-1, 1:-1] + pad[1:-1, 2:]
                    + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
                ) / 9.0
        except Exception:
            pass

    water_attr = _read_mesh_point_attr(mesh, "water_mask")
    land_mask = (1.0 - water_attr.reshape(MH, MW)) if water_attr is not None else np.ones((MH, MW), dtype=np.float32)

    comb_mask = (neat_mask * card_keep).astype(np.float32)
    _set_point_float_attr(mesh, "dem_rel_km", un_rel.reshape(MH, MW) * comb_mask)
    _set_point_float_attr(mesh, "dem_norm", un_norm.reshape(MH, MW) * comb_mask)
    _set_point_float_attr(mesh, "plinth_mask", comb_mask * np.clip(land_mask, 0.0, 1.0))
    mesh.update()
    compat.tag_object(terrain_ob)


# ---------------------------------------------------------------------------
# 3D Card Guides & Beveled UV-Locked Plinth Builder
# ---------------------------------------------------------------------------


def add_card_box_guide(scene, u0: float = 0.44, v0: float = 0.46, u1: float = 0.56, v1: float = 0.52):
    col_guides = compat.ensure_collection("02b_Card_Guides", scene)
    col_guides.hide_viewport = False
    W_km = float(scene.get("pathfindr_width_km", 80.0))
    H_km = float(scene.get("pathfindr_height_km", 80.0))
    scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))

    existing = compat.find_card_guides(scene)
    idx = len(existing) + 1
    while bpy.data.objects.get(f"Pathfindr_CardGuide_{idx:03d}") is not None:
        idx += 1

    x0 = (u0 - 0.5) * W_km
    x1 = (u1 - 0.5) * W_km
    y_top = (0.5 - v0) * H_km
    y_bot = (0.5 - v1) * H_km
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y_top + y_bot)
    hw, hh = 0.5 * abs(x1 - x0), 0.5 * abs(y_top - y_bot)

    mesh = bpy.data.meshes.new(f"Pathfindr_CardGuide_{idx:03d}_Mesh")
    bm = bmesh.new()
    v1_bm = bm.verts.new((-hw, -hh, 0.0))
    v2_bm = bm.verts.new((hw, -hh, 0.0))
    v3_bm = bm.verts.new((hw, hh, 0.0))
    v4_bm = bm.verts.new((-hw, hh, 0.0))
    bm.faces.new((v1_bm, v2_bm, v3_bm, v4_bm))
    bm.to_mesh(mesh)
    bm.free()

    ob = bpy.data.objects.new(f"Pathfindr_CardGuide_{idx:03d}", mesh)
    ob.location = (cx, cy, 0.12 * max(0.2, scale_norm))
    ob.lock_location = (False, False, True)
    ob.lock_rotation = (True, True, True)
    ob.display_type = "WIRE"
    ob.show_in_front = True
    ob.hide_render = True
    ob.color = (0.15, 0.85, 1.0, 1.0)
    ob["pathfindr_role"] = "card_guide"
    compat.link_only_to(ob, col_guides)
    return ob


def build_cards_mesh_from_uv_boxes(card_boxes: List[List[float]], W_km: float, H_km: float, card_h_km: float):
    max_bevel_km = max(0.015, (W_km / 2400.0) * 1.8)
    z_bot_km = -0.002
    cards_mesh = bpy.data.meshes.new("Carto_3D_Cards_Mesh")
    bm_all = bmesh.new()
    built_cards = 0

    for box in card_boxes:
        u0, v0, u1, v1 = [float(v) for v in box[:4]]
        box_h_km = max(1e-4, card_h_km)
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


def bake_cards_from_guides(scene, terrain_ob, card_height_m: float) -> int:
    guides = compat.find_card_guides(scene)
    if not guides:
        raise RuntimeError("No 3D Card Box guides found. Click 'Add 3D Card Box' first.")

    W_km = float(scene.get("pathfindr_width_km", 80.0))
    H_km = float(scene.get("pathfindr_height_km", 80.0))
    scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))
    card_h_km = max(0.005, (float(card_height_m) * scale_norm) / 1000.0)

    uv_boxes: List[List[float]] = []
    for g in guides:
        pts_w = [g.matrix_world @ Vector(v) for v in g.bound_box]
        xs = [p.x for p in pts_w]
        ys = [p.y for p in pts_w]
        u0 = max(0.0, min(1.0, min(xs) / W_km + 0.5))
        u1 = max(0.0, min(1.0, max(xs) / W_km + 0.5))
        v0 = max(0.0, min(1.0, 0.5 - max(ys) / H_km))
        v1 = max(0.0, min(1.0, 0.5 - min(ys) / H_km))
        if (u1 - u0) > 1e-4 and (v1 - v0) > 1e-4:
            uv_boxes.append([round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)])

    if not uv_boxes:
        raise RuntimeError("Card guides are outside map sheet bounds.")

    scene["pathfindr_card_boxes_json"] = json.dumps(uv_boxes)
    if terrain_ob is not None and terrain_ob.data.attributes.get("dem_unmasked_rel_km") is not None:
        recompute_terrain_masks(scene, terrain_ob, bevel_px=1.5, apply_neatline=True)

    old_cards = compat.find_cards_object(scene)
    if old_cards is not None:
        bpy.data.objects.remove(old_cards, do_unlink=True)

    col_cards = compat.ensure_collection("02_3D_Cards", scene)
    cards_mesh, built = build_cards_mesh_from_uv_boxes(uv_boxes, W_km, H_km, card_h_km)
    cards_ob = bpy.data.objects.new("Carto_3D_Cards", cards_mesh)
    mat = compat.find_surface_material(scene, terrain_ob)
    if mat is not None:
        cards_ob.data.materials.append(mat)
    cards_ob["pathfindr_role"] = "cards"
    cards_ob["pathfindr_scale_norm"] = scale_norm
    cards_ob["pathfindr_base_card_height_km"] = card_h_km
    cards_ob["pathfindr_base_card_height_m"] = float(card_height_m)
    compat.link_only_to(cards_ob, col_cards)

    gn_cards = build_or_get_cards_geonodes(card_h_km)
    mod_cards = cards_ob.modifiers.new("Pathfindr_Cards_Height", "NODES")
    mod_cards.node_group = gn_cards
    compat.set_gn_input(mod_cards, "Card Height (km)", card_h_km)

    col_g = bpy.data.collections.get("02b_Card_Guides")
    if col_g is not None:
        col_g.hide_viewport = True

    compat.tag_object(cards_ob)
    return built


# ---------------------------------------------------------------------------
# Workflow B: DEM Hillshade Guide & Pin Gizmos
# ---------------------------------------------------------------------------


def show_dem_guide_plane(scene, guide_img_path: Path, W_km: float, H_km: float, opacity: float = 0.45):
    col_guides = compat.ensure_collection("05_Guides", scene)
    scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))

    ob = compat.find_dem_guide(scene)
    if ob is not None:
        bpy.data.objects.remove(ob, do_unlink=True)

    hw, hh = 0.5 * W_km, 0.5 * H_km
    mesh = bpy.data.meshes.new("Pathfindr_DEM_Guide_Mesh")
    bm = bmesh.new()
    v1 = bm.verts.new((-hw, -hh, 0.0))
    v2 = bm.verts.new((hw, -hh, 0.0))
    v3 = bm.verts.new((hw, hh, 0.0))
    v4 = bm.verts.new((-hw, hh, 0.0))
    f = bm.faces.new((v1, v2, v3, v4))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()

    mat = bpy.data.materials.get("PathfindrDEMGuideMat")
    if mat is None:
        mat = bpy.data.materials.new("PathfindrDEMGuideMat")
    nt = compat.ensure_node_tree(mat)
    nt.nodes.clear()
    n_out = nt.nodes.new("ShaderNodeOutputMaterial")
    n_bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    n_bsdf.name = "Guide_BSDF"
    n_bsdf.inputs["Roughness"].default_value = 0.95
    n_bsdf.inputs["Alpha"].default_value = float(opacity)
    n_tex = nt.nodes.new("ShaderNodeTexImage")
    n_tex.extension = "CLIP"
    if guide_img_path.is_file():
        img = bpy.data.images.load(str(guide_img_path), check_existing=False)
        img.name = guide_img_path.name
        n_tex.image = img
    nt.links.new(n_tex.outputs["Color"], n_bsdf.inputs["Base Color"])
    nt.links.new(n_bsdf.outputs["BSDF"], n_out.inputs["Surface"])

    ob = bpy.data.objects.new("Pathfindr_DEM_Guide", mesh)
    ob.data.materials.append(mat)
    ob.location = (0.0, 0.0, 0.25 * max(0.2, scale_norm))
    ob.hide_render = True
    ob["pathfindr_role"] = "dem_guide"
    ob["pathfindr_guide_width_km"] = float(W_km)
    ob["pathfindr_guide_height_km"] = float(H_km)
    compat.link_only_to(ob, col_guides)
    return ob


def spawn_corner_pins(scene, neatline_uv: Sequence[float]) -> List:
    col_guides = compat.ensure_collection("05_Guides", scene)
    W_km = float(scene.get("pathfindr_width_km", 100.0))
    H_km = float(scene.get("pathfindr_height_km", 100.0))
    scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))
    z_p = 0.35 * max(0.2, scale_norm)
    r_sz = max(W_km, H_km) * 0.018

    # Remove old corner pins
    for ob in list(compat.find_corner_pins(scene).values()):
        bpy.data.objects.remove(ob, do_unlink=True)

    u0, v0, u1, v1 = [float(x) for x in neatline_uv[:4]]
    corners = [
        ("NW", u0, v0),
        ("NE", u1, v0),
        ("SE", u1, v1),
        ("SW", u0, v1),
    ]
    created = []
    for tag, u, v in corners:
        x = (u - 0.5) * W_km
        y = (0.5 - v) * H_km
        ob = bpy.data.objects.new(f"CornerPin_{tag}", None)
        ob.empty_display_type = "PLAIN_AXES"
        ob.empty_display_size = r_sz
        ob.location = (x, y, z_p)
        ob.lock_location = (False, False, True)
        ob.show_in_front = True
        ob.hide_render = True
        ob.color = (1.0, 0.55, 0.05, 1.0)
        ob["pathfindr_role"] = "corner_pin"
        ob["pathfindr_corner"] = tag
        compat.link_only_to(ob, col_guides)
        created.append(ob)
    return created


def add_pin_pair(scene) -> Tuple[int, object, object]:
    col_guides = compat.ensure_collection("05_Guides", scene)
    W_km = float(scene.get("pathfindr_width_km", 100.0))
    H_km = float(scene.get("pathfindr_height_km", 100.0))
    scale_norm = float(scene.get("pathfindr_scale_norm", W_km / 92.0))
    z_p = 0.35 * max(0.2, scale_norm)
    r_sz = max(W_km, H_km) * 0.016

    existing = compat.find_pin_pairs(scene)
    pid = (max((p[0] for p in existing), default=0)) + 1
    offset_u = ((pid - 1) % 3 - 1) * 0.14
    offset_v = (((pid - 1) // 3) % 3 - 1) * 0.14
    x = offset_u * W_km
    y = -offset_v * H_km

    ob_map = bpy.data.objects.new(f"Pin_{pid:02d}_Map", None)
    ob_map.empty_display_type = "PLAIN_AXES"
    ob_map.empty_display_size = r_sz
    ob_map.location = (x, y, z_p)
    ob_map.lock_location = (False, False, True)
    ob_map.show_in_front = True
    ob_map.hide_render = True
    ob_map.color = (1.0, 0.45, 0.05, 1.0)
    ob_map["pathfindr_role"] = "pin_map"
    ob_map["pathfindr_pin_id"] = pid
    compat.link_only_to(ob_map, col_guides)

    ob_dem = bpy.data.objects.new(f"Pin_{pid:02d}_DEM", None)
    ob_dem.empty_display_type = "SPHERE"
    ob_dem.empty_display_size = r_sz * 0.75
    ob_dem.location = (x + r_sz * 1.4, y, z_p + 0.1)
    ob_dem.lock_location = (False, False, True)
    ob_dem.show_in_front = True
    ob_dem.hide_render = True
    ob_dem.color = (0.05, 0.85, 1.0, 1.0)
    ob_dem["pathfindr_role"] = "pin_dem"
    ob_dem["pathfindr_pin_id"] = pid
    compat.link_only_to(ob_dem, col_guides)
    return pid, ob_map, ob_dem
