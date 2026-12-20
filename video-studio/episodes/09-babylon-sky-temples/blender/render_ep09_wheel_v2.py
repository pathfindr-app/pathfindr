#!/usr/bin/env python3
"""
Ep 09 Upgraded Blender 5.3 EEVEE Hero Prop (v2):
Babylon 7-Tier Planetary Ziggurat + Unmistakable Sculptural Mini-Planets
+ 12-House Engraved Brass Zodiac Ecliptic Ring.

Usage:
  # Quick single-frame QA lookdev check (frame 60):
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python \
    video-studio/episodes/09-babylon-sky-temples/blender/render_ep09_wheel_v2.py -- --test-frame 60

  # Full 120-frame 1080x1920 @ 24fps render:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python \
    video-studio/episodes/09-babylon-sky-temples/blender/render_ep09_wheel_v2.py
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
STUDIO_ROOT = REPO_ROOT / "video-studio"
EP_DIR = STUDIO_ROOT / "episodes" / "09-babylon-sky-temples"
OUT_MP4 = EP_DIR / "blender" / "ep09_blender_babylon_wheel.mp4"
TMP_DIR = EP_DIR / "blender" / "tmp_wheel_v2"
QA_PNG = EP_DIR / "qa" / "ep09_blender_wheel_v2_qa.png"

FONT_SYMBOLS = Path("/System/Library/Fonts/Apple Symbols.ttf")
FONT_FALLBACK = Path("/System/Library/Fonts/Supplemental/Arial Unicode.ttf")

# Classical 12 zodiac glyphs in ecliptic order
ZODIAC_GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 12
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = -0.18
    return scene


def point_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def set_smooth(obj, split_deg=None):
    for p in obj.data.polygons:
        p.use_smooth = True
    if split_deg is not None:
        mod = obj.modifiers.new("EdgeSplit", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(split_deg)


def make_pbr_mat(name, color, metallic=0.0, roughness=0.35, coat=0.0, emission=None, emit_str=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_tier_glazed_mat(name, base_col, dark_col, metallic=0.08, roughness=0.46, coat=0.25):
    """Rich satin-glazed ceramic Babylonian brick shader (subtle stoneware grain, zero blown-out reflection)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*dark_col, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (*base_col, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.01

    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.28
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.28

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# ==============================================================================
# PROCEDURAL MINI-PLANET SHADERS
# ==============================================================================
def make_saturn_body_mat():
    mat = bpy.data.materials.new("Planet_Saturn_Body")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 4.2
    wave.inputs["Distortion"].default_value = 1.6
    wave.inputs["Detail"].default_value = 3.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.15
    cr.elements[0].color = (0.58, 0.42, 0.20, 1.0)
    cr.elements[1].position = 0.85
    cr.elements[1].color = (0.96, 0.86, 0.62, 1.0)
    e1 = cr.elements.new(0.48)
    e1.color = (0.82, 0.66, 0.36, 1.0)

    bsdf.inputs["Roughness"].default_value = 0.42
    bsdf.inputs["Emission Strength"].default_value = 0.18
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_saturn_ring_mat(inner=True):
    mat = bpy.data.materials.new(f"Planet_Saturn_Ring_{'Inner' if inner else 'Outer'}")
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "RINGS"
    wave.rings_direction = "Z"
    wave.inputs["Scale"].default_value = 18.0
    wave.inputs["Distortion"].default_value = 0.2

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    if inner:
        cr.elements[0].position = 0.2
        cr.elements[0].color = (0.76, 0.58, 0.28, 1.0)
        cr.elements[1].position = 0.8
        cr.elements[1].color = (1.00, 0.90, 0.64, 1.0)
    else:
        cr.elements[0].position = 0.2
        cr.elements[0].color = (0.64, 0.48, 0.24, 1.0)
        cr.elements[1].position = 0.8
        cr.elements[1].color = (0.94, 0.80, 0.48, 1.0)

    bsdf.inputs["Metallic"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Alpha"].default_value = 0.90 if inner else 0.74
    bsdf.inputs["Emission Strength"].default_value = 0.45 if inner else 0.28
    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_jupiter_mat():
    """Rich terracotta-cream swirling cloud bands + prominent Great Red Spot."""
    mat = bpy.data.materials.new("Planet_Jupiter")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 5.5
    wave.inputs["Distortion"].default_value = 4.2
    wave.inputs["Detail"].default_value = 5.0
    wave.inputs["Detail Scale"].default_value = 2.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.08
    cr.elements[0].color = (0.44, 0.16, 0.08, 1.0)  # Deep rust band
    cr.elements[1].position = 0.90
    cr.elements[1].color = (0.98, 0.90, 0.74, 1.0)  # Bright cream zone
    e1 = cr.elements.new(0.32)
    e1.color = (0.78, 0.34, 0.14, 1.0)  # Rich terracotta
    e2 = cr.elements.new(0.56)
    e2.color = (0.94, 0.78, 0.56, 1.0)  # Warm ochre-cream
    e3 = cr.elements.new(0.72)
    e3.color = (0.72, 0.38, 0.18, 1.0)  # Burnt sienna belt

    # Great Red Spot mask in Object coordinates oriented facing out toward camera on front-right hemisphere
    vmath_sub = nt.nodes.new("ShaderNodeVectorMath")
    vmath_sub.operation = "SUBTRACT"
    vmath_sub.inputs[1].default_value = (-0.06, -0.20, -0.04)

    vmath_mul = nt.nodes.new("ShaderNodeVectorMath")
    vmath_mul.operation = "MULTIPLY"
    vmath_mul.inputs[1].default_value = (1.0, 1.0, 1.80)  # Oval horizontal eye shape!

    vmath_len = nt.nodes.new("ShaderNodeVectorMath")
    vmath_len.operation = "LENGTH"

    spot_ramp = nt.nodes.new("ShaderNodeValToRGB")
    spot_ramp.color_ramp.elements[0].position = 0.045
    spot_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    spot_ramp.color_ramp.elements[1].position = 0.115
    spot_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["B"].default_value = (0.76, 0.09, 0.04, 1.0)  # Vivid Great Red Spot crimson-terracotta

    bsdf.inputs["Roughness"].default_value = 0.36
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25
    bsdf.inputs["Emission Strength"].default_value = 0.16

    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(tc.outputs["Object"], vmath_sub.inputs[0])
    nt.links.new(vmath_sub.outputs["Vector"], vmath_mul.inputs[0])
    nt.links.new(vmath_mul.outputs["Vector"], vmath_len.inputs[0])
    nt.links.new(vmath_len.outputs["Value"], spot_ramp.inputs["Fac"])
    nt.links.new(spot_ramp.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(ramp.outputs["Color"], mix_col.inputs["A"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_mars_mat():
    """Rusty iron-red textured planet with rocky basalt patches, craters, and subtle north polar ice."""
    mat = bpy.data.materials.new("Planet_Mars")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 8.5
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.72

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 18.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.25
    cr.elements[0].color = (0.32, 0.07, 0.04, 1.0)  # Dark basalt highlands
    cr.elements[1].position = 0.80
    cr.elements[1].color = (0.90, 0.34, 0.14, 1.0)  # Bright ochre-rust dust
    e1 = cr.elements.new(0.52)
    e1.color = (0.68, 0.16, 0.08, 1.0)  # Iron oxide crimson

    # Subtle polar frost cap at +Z pole
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    cap_ramp = nt.nodes.new("ShaderNodeValToRGB")
    cap_ramp.color_ramp.elements[0].position = 0.132
    cap_ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    cap_ramp.color_ramp.elements[1].position = 0.155
    cap_ramp.color_ramp.elements[1].color = (0.85, 0.85, 0.85, 1.0)

    mix_cap = nt.nodes.new("ShaderNodeMix")
    mix_cap.data_type = "RGBA"
    mix_cap.inputs["B"].default_value = (0.96, 0.90, 0.84, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55
    bump.inputs["Distance"].default_value = 0.015

    mix_bump = nt.nodes.new("ShaderNodeMath")
    mix_bump.operation = "MULTIPLY_ADD"
    mix_bump.inputs[1].default_value = 0.65

    bsdf.inputs["Roughness"].default_value = 0.68
    bsdf.inputs["Emission Strength"].default_value = 0.14

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(sep.outputs["Z"], cap_ramp.inputs["Fac"])
    nt.links.new(cap_ramp.outputs["Color"], mix_cap.inputs["Factor"])
    nt.links.new(ramp.outputs["Color"], mix_cap.inputs["A"])
    nt.links.new(mix_cap.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(mix_cap.outputs["Result"], bsdf.inputs["Emission Color"])
    nt.links.new(noise.outputs["Fac"], mix_bump.inputs[0])
    nt.links.new(vor.outputs["Distance"], mix_bump.inputs[2])
    nt.links.new(mix_bump.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_sun_mat():
    """Glowing radiant golden solar orb with turbulent photosphere plasma."""
    mat = bpy.data.materials.new("Planet_Sun")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 12.0
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Distortion"].default_value = 1.8

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.22
    cr.elements[0].color = (1.00, 0.42, 0.04, 1.0)
    cr.elements[1].position = 0.80
    cr.elements[1].color = (1.00, 0.96, 0.68, 1.0)
    e1 = cr.elements.new(0.50)
    e1.color = (1.00, 0.72, 0.14, 1.0)

    bsdf.inputs["Roughness"].default_value = 0.28
    bsdf.inputs["Emission Strength"].default_value = 2.6
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_venus_mat():
    """Pearlescent swirling cream-champagne-apricot cloud planet."""
    mat = bpy.data.materials.new("Planet_Venus")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    wave.inputs["Scale"].default_value = 4.8
    wave.inputs["Distortion"].default_value = 6.5
    wave.inputs["Detail"].default_value = 5.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.18
    cr.elements[0].color = (0.76, 0.52, 0.28, 1.0)  # Warm golden-apricot swirl
    cr.elements[1].position = 0.85
    cr.elements[1].color = (1.00, 0.95, 0.82, 1.0)  # Luminous pearl-cream
    e1 = cr.elements.new(0.52)
    e1.color = (0.94, 0.78, 0.50, 1.0)  # Champagne amber

    bsdf.inputs["Roughness"].default_value = 0.22
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.85
    bsdf.inputs["Emission Strength"].default_value = 0.24

    nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_mercury_mat():
    """Dark cratered burnished-bronze planet (pops crisply against blue/silver tiers!)."""
    mat = bpy.data.materials.new("Planet_Mercury")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 24.0
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 11.0
    noise.inputs["Detail"].default_value = 6.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.18
    cr.elements[0].color = (0.14, 0.10, 0.08, 1.0)  # Deep crater floor
    cr.elements[1].position = 0.82
    cr.elements[1].color = (0.58, 0.40, 0.24, 1.0)  # Burnished bronze ridge
    e1 = cr.elements.new(0.50)
    e1.color = (0.34, 0.23, 0.15, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.72
    bump.inputs["Distance"].default_value = 0.018

    bsdf.inputs["Metallic"].default_value = 0.62
    bsdf.inputs["Roughness"].default_value = 0.40
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(vor.outputs["Distance"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_moon_mat():
    """Sculpted luminous silver-pearl Moon with dark lunar maria and crisp Voronoi craters."""
    mat = bpy.data.materials.new("Planet_Moon")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 22.0
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 7.0

    mix_f = nt.nodes.new("ShaderNodeMath")
    mix_f.operation = "MULTIPLY_ADD"
    mix_f.inputs[1].default_value = 0.55

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.28
    cr.elements[0].color = (0.28, 0.32, 0.38, 1.0)  # Dark lunar maria
    cr.elements[1].position = 0.76
    cr.elements[1].color = (0.94, 0.96, 1.00, 1.0)  # Bright highland silver
    e1 = cr.elements.new(0.52)
    e1.color = (0.64, 0.70, 0.78, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.70
    bump.inputs["Distance"].default_value = 0.018

    bsdf.inputs["Metallic"].default_value = 0.18
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Emission Strength"].default_value = 0.25

    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], mix_f.inputs[0])
    nt.links.new(vor.outputs["Distance"], mix_f.inputs[2])
    nt.links.new(mix_f.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def setup_world(scene, color=(0.036, 0.062, 0.118), strength=0.62):
    w = bpy.data.worlds.new("BabylonWorld")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (*color, 1.0)
    bg.inputs[1].default_value = strength
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_area_light(scene, name, loc, target, energy, color=(1.0, 0.94, 0.85), size=3.5, shadow=True):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.color = color
    ld.size = size
    ld.use_shadow = shadow
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.location = Vector(loc)
    point_at(lo, target)
    return lo


def setup_compositor_bloom(scene):
    """Gentle FOG_GLOW bloom so the Sun corona and zodiac jewels radiate refined celestial warmth."""
    scene.render.use_compositing = True
    try:
        ng = bpy.data.node_groups.new("Babylon_Glow_Comp", "CompositorNodeTree")
        scene.compositing_node_group = ng
        ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        rl = ng.nodes.new("CompositorNodeRLayers")
        gl = ng.nodes.new("CompositorNodeGlare")
        if hasattr(gl, "glare_type"):
            gl.glare_type = "FOG_GLOW"
        for inp in gl.inputs:
            if inp.name == "Type":
                inp.default_value = "Fog Glow"
            elif inp.name == "Threshold":
                inp.default_value = 1.65
            elif inp.name == "Strength":
                inp.default_value = 0.36
            elif inp.name == "Size":
                inp.default_value = 0.58
        go = ng.nodes.new("NodeGroupOutput")
        ng.links.new(rl.outputs["Image"], gl.inputs[0])
        ng.links.new(gl.outputs[0], go.inputs[0])
    except Exception as e:
        print("Compositor glow note:", e)


def build_scene():
    scene = clear_scene()
    setup_world(scene)
    setup_compositor_bloom(scene)

    # Deep twilight sanctuary obsidian tabletop (huge seamless floor so zero harsh horizon cut!)
    bpy.ops.mesh.primitive_plane_add(size=80.0, location=(0, 0, -0.02))
    bg = bpy.context.active_object
    bg.data.materials.append(make_pbr_mat("ObsidianTable", (0.014, 0.024, 0.044), metallic=0.14, roughness=0.34, coat=0.30))

    mat_brass = make_pbr_mat("ChampagneBrass", (0.86, 0.65, 0.25), metallic=0.94, roughness=0.22)
    mat_bright_brass = make_pbr_mat("EngravedGoldBrass", (0.98, 0.78, 0.34), metallic=0.92, roughness=0.18, emission=(0.95, 0.72, 0.24), emit_str=0.28)
    mat_dark_brass = make_pbr_mat("DarkBronzePlate", (0.16, 0.11, 0.055), metallic=0.78, roughness=0.42)
    mat_corona = make_pbr_mat("SunCorona", (1.00, 0.68, 0.14), metallic=0.2, roughness=0.2, emission=(1.00, 0.62, 0.10), emit_str=3.2)

    # 7 Glazed Ceramic Babylonian Planetary Ziggurat Tiers (Saturn -> Moon)
    # Slightly richer deeper ceramic tones so EVERY colorful mini-planet pops unmistakably!
    # Format: (name, tier_rad, tier_h, col_hi, col_lo, planet_r, mid_deg_f60, sweep_deg, mat_fn)
    tier_specs = [
        ("Saturn",  2.14, 0.23, (0.08, 0.10, 0.15), (0.03, 0.04, 0.07), 0.175, -142.0,  36.0, make_saturn_body_mat),
        ("Jupiter", 1.82, 0.23, (0.58, 0.24, 0.09), (0.36, 0.13, 0.05), 0.220,  -40.0,  46.0, make_jupiter_mat),
        ("Mars",    1.51, 0.23, (0.52, 0.10, 0.09), (0.30, 0.05, 0.05), 0.165, -112.0,  58.0, make_mars_mat),
        ("Sun",     1.21, 0.23, (0.68, 0.46, 0.10), (0.42, 0.26, 0.05), 0.205,  -66.0,  68.0, make_sun_mat),
        ("Venus",   0.94, 0.23, (0.60, 0.50, 0.36), (0.38, 0.30, 0.20), 0.160, -152.0,  82.0, make_venus_mat),
        ("Mercury", 0.69, 0.23, (0.07, 0.22, 0.52), (0.03, 0.10, 0.28), 0.135,  -28.0, 102.0, make_mercury_mat),
        ("Moon",    0.45, 0.25, (0.42, 0.48, 0.56), (0.24, 0.28, 0.36), 0.158,  -92.0, 128.0, make_moon_mat),
    ]

    pivot = bpy.data.objects.new("Babylon_Pivot", None)
    scene.collection.objects.link(pivot)

    for idx, (name, rad, h, col_hi, col_lo, pr, mid_deg, sweep_deg, mat_fn) in enumerate(tier_specs):
        z = idx * h + h * 0.5
        bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=rad, depth=h * 0.92, location=(0, 0, z))
        cyl = bpy.context.active_object
        cyl.name = f"Tier_{name}"
        cyl.parent = pivot
        set_smooth(cyl, 35.0)
        cyl.data.materials.append(make_tier_glazed_mat(f"TierMat_{name}", col_hi, col_lo, metallic=0.14 if name != "Sun" else 0.55))

        # Brass trim rim around upper edge of each tier
        bpy.ops.mesh.primitive_torus_add(major_radius=rad + 0.008, minor_radius=0.017, major_segments=96, location=(0, 0, z + h * 0.45))
        rim = bpy.context.active_object
        rim.parent = pivot
        set_smooth(rim)
        rim.data.materials.append(mat_brass)

        # Orbiting sculptural mini-planet mounted on a slender brass orrery pin!
        orb_piv = bpy.data.objects.new(f"OrbPivot_{name}", None)
        scene.collection.objects.link(orb_piv)
        orb_piv.parent = pivot

        # Place on the exposed shelf ledge (midway between this tier's rim and the next tier up)
        if idx < len(tier_specs) - 1:
            next_rad = tier_specs[idx + 1][1]
            track_r = (rad + next_rad) * 0.5 + 0.03
        else:
            track_r = 0.22  # Moon rides near edge of top crown tier

        shelf_z = z + h * 0.46
        stem_h = 0.09 + pr * 0.15
        orb_z = shelf_z + stem_h + pr

        # Brass orrery carriage collar + slender vertical pin
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.042, depth=0.025, location=(track_r, 0, shelf_z + 0.012))
        foot = bpy.context.active_object
        foot.parent = orb_piv
        set_smooth(foot, 35.0)
        foot.data.materials.append(mat_brass)

        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.012, depth=stem_h + pr * 0.4, location=(track_r, 0, shelf_z + (stem_h + pr * 0.4) * 0.5))
        stem = bpy.context.active_object
        stem.parent = orb_piv
        set_smooth(stem)
        stem.data.materials.append(mat_brass)

        # Planet local parent so we can self-rotate planets cleanly!
        planet_node = bpy.data.objects.new(f"PlanetNode_{name}", None)
        scene.collection.objects.link(planet_node)
        planet_node.parent = orb_piv
        planet_node.location = (track_r, 0, orb_z)

        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=pr, location=(0, 0, 0))
        orb = bpy.context.active_object
        orb.name = f"Planet_{name}"
        orb.parent = planet_node
        set_smooth(orb)
        orb.data.materials.append(mat_fn())

        # Special sculptural details per planet!
        if name == "Saturn":
            # Tilted double golden concentric rings (inner B-ring + Cassini gap + outer A-ring!)
            ring_grp = bpy.data.objects.new("Saturn_Rings", None)
            scene.collection.objects.link(ring_grp)
            ring_grp.parent = planet_node
            ring_grp.rotation_euler = (math.radians(32.0), math.radians(-18.0), 0.0)

            for r_in, r_out, is_inner in [(pr * 1.30, pr * 1.92, True), (pr * 2.04, pr * 2.48, False)]:
                mid_r = (r_in + r_out) * 0.5
                half_w = (r_out - r_in) * 0.5
                bpy.ops.mesh.primitive_torus_add(
                    major_radius=mid_r, minor_radius=half_w,
                    major_segments=96, minor_segments=12, location=(0, 0, 0)
                )
                rg = bpy.context.active_object
                rg.scale = (1.0, 1.0, 0.14)  # Crisp sculpted golden planetary ring disc!
                rg.parent = ring_grp
                set_smooth(rg)
                rg.data.materials.append(make_saturn_ring_mat(inner=is_inner))

        elif name == "Jupiter":
            # Orient Jupiter so its Great Red Spot faces directly toward the front camera!
            planet_node.rotation_euler = (math.radians(6.0), 0.0, math.radians(32.0))

        elif name == "Sun":
            # Sculpted radiant golden solar corona: 16 flame-tapered golden sunbeams + delicate halo ring!
            corona_grp = bpy.data.objects.new("Sun_Corona", None)
            scene.collection.objects.link(corona_grp)
            corona_grp.parent = planet_node
            for r_idx in range(16):
                a = r_idx * (2.0 * math.pi / 16.0)
                ray_len = pr * (0.68 if r_idx % 2 == 0 else 0.44)
                bpy.ops.mesh.primitive_cone_add(
                    vertices=8, radius1=0.022 if r_idx % 2 == 0 else 0.015, radius2=0.0,
                    depth=ray_len, location=(math.cos(a) * (pr + ray_len * 0.38), 0.0, math.sin(a) * (pr + ray_len * 0.38))
                )
                ray = bpy.context.active_object
                ray.parent = corona_grp
                ray.rotation_euler = (0.0, math.pi * 0.5 - a, 0.0)
                ray.data.materials.append(mat_corona)
            # Tilt corona plane to face camera gracefully
            corona_grp.rotation_euler = (math.radians(-18.0), 0.0, math.radians(22.0))
            # Subtle warm point light inside Sun so it casts real golden light on neighboring tiers!
            sun_ld = bpy.data.lights.new("SunMiniGlow", type="POINT")
            sun_ld.energy = 26.0
            sun_ld.color = (1.0, 0.78, 0.28)
            sun_ld.shadow_soft_size = 0.25
            sun_lo = bpy.data.objects.new("SunMiniGlow", sun_ld)
            scene.collection.objects.link(sun_lo)
            sun_lo.parent = planet_node

        # Smooth orbital animation centered cleanly on mid_deg at frame 60!
        start_deg = mid_deg - sweep_deg * 0.5
        end_deg = mid_deg + sweep_deg * 0.5
        orb_piv.rotation_euler = (0, 0, math.radians(start_deg))
        orb_piv.keyframe_insert("rotation_euler", frame=1)
        orb_piv.rotation_euler = (0, 0, math.radians(mid_deg))
        orb_piv.keyframe_insert("rotation_euler", frame=60)
        orb_piv.rotation_euler = (0, 0, math.radians(end_deg))
        orb_piv.keyframe_insert("rotation_euler", frame=120)

    # ==========================================================================
    # OUTER 12-HOUSE ENGRAVED BRASS ZODIAC ECLIPTIC RING
    # ==========================================================================
    ring_piv = bpy.data.objects.new("Zodiac_12House_Ring", None)
    scene.collection.objects.link(ring_piv)

    # Dark engraved bronze base flat ring plate (between inner r=2.30 and outer r=2.86)
    bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=2.84, depth=0.04, location=(0, 0, 0.06))
    plate_out = bpy.context.active_object
    plate_out.parent = ring_piv
    set_smooth(plate_out, 35.0)
    plate_out.data.materials.append(mat_dark_brass)

    # Outer & inner precision machined brass rims
    bpy.ops.mesh.primitive_torus_add(major_radius=2.85, minor_radius=0.055, major_segments=128, location=(0, 0, 0.095))
    outer = bpy.context.active_object
    outer.parent = ring_piv
    set_smooth(outer)
    outer.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_torus_add(major_radius=2.31, minor_radius=0.032, major_segments=128, location=(0, 0, 0.095))
    inner = bpy.context.active_object
    inner.parent = ring_piv
    set_smooth(inner)
    inner.data.materials.append(mat_brass)

    # 72 Fine Engraved Degree Tick Marks (every 5°) along the outer rim!
    for t_idx in range(72):
        ang = math.radians(t_idx * 5.0)
        is_major = (t_idx % 6 == 0)
        if is_major:
            continue  # Spoke goes here
        t_len = 0.085 if (t_idx % 3 == 0) else 0.048
        r_mid = 2.79 - t_len * 0.5
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(math.cos(ang) * r_mid, math.sin(ang) * r_mid, 0.09))
        tick = bpy.context.active_object
        tick.scale = (t_len, 0.011, 0.016)
        tick.rotation_euler = (0, 0, ang)
        tick.parent = ring_piv
        tick.data.materials.append(mat_brass)

    # Load font for crisp 3D raised brass zodiac glyphs
    font_path = FONT_SYMBOLS if FONT_SYMBOLS.exists() else FONT_FALLBACK
    bfont = bpy.data.fonts.load(str(font_path))

    mat_glow = make_pbr_mat("HouseGlow", (1.0, 0.80, 0.30), metallic=0.4, roughness=0.2, emission=(1.0, 0.74, 0.22), emit_str=3.0)

    for h_idx in range(12):
        # 12 Exact 30° Zodiac House Spoke Dividers
        ang = math.radians(h_idx * 30.0)
        mx = math.cos(ang) * 2.58
        my = math.sin(ang) * 2.58
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(mx, my, 0.10))
        spoke = bpy.context.active_object
        spoke.scale = (0.52, 0.028, 0.042)
        spoke.rotation_euler = (0, 0, ang)
        spoke.parent = ring_piv
        spoke.data.materials.append(mat_brass)

        # Mid-house engraved brass zodiac marker plaque + 3D raised zodiac glyph!
        ang_mid = math.radians(h_idx * 30.0 + 15.0)
        gx = math.cos(ang_mid) * 2.57
        gy = math.sin(ang_mid) * 2.57

        # Engraved circular brass bezel medallion
        bpy.ops.mesh.primitive_torus_add(major_radius=0.145, minor_radius=0.012, major_segments=48, location=(gx, gy, 0.092))
        med = bpy.context.active_object
        med.parent = ring_piv
        set_smooth(med)
        med.data.materials.append(mat_brass)

        # 3D Extruded Brass Zodiac Symbol centered cleanly inside medallion
        bpy.ops.object.text_add(location=(gx, gy, 0.088))
        txt = bpy.context.active_object
        txt.data.body = ZODIAC_GLYPHS[h_idx]
        txt.data.font = bfont
        txt.data.size = 0.21
        txt.data.extrude = 0.014
        txt.data.bevel_depth = 0.0025
        txt.data.align_x = "CENTER"
        txt.data.align_y = "CENTER"
        txt.rotation_euler = (0, 0, ang_mid + math.pi * 0.5)
        txt.parent = ring_piv
        txt.data.materials.append(mat_bright_brass)

        # Subtle glowing brass rivet jewel on outer edge of house divider
        jx = math.cos(ang) * 2.85
        jy = math.sin(ang) * 2.85
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.036, location=(jx, jy, 0.142))
        jewel = bpy.context.active_object
        jewel.parent = ring_piv
        jewel.data.materials.append(mat_glow)

    ring_piv.rotation_euler = (0, 0, math.radians(10.0))
    ring_piv.keyframe_insert("rotation_euler", frame=1)
    ring_piv.rotation_euler = (0, 0, math.radians(-26.0))
    ring_piv.keyframe_insert("rotation_euler", frame=120)

    # ==========================================================================
    # DRAMATIC MUSEUM KEY/FILL/RIM LIGHTING + 9:16 CAMERA
    # ==========================================================================
    add_area_light(scene, "Key", (4.8, -5.8, 6.2), (0, 0, 0.85), 760.0, (1.0, 0.93, 0.82), size=4.2)
    add_area_light(scene, "Fill", (-5.5, -3.5, 4.2), (0, 0, 0.75), 340.0, (0.80, 0.89, 1.0), size=5.0, shadow=False)
    add_area_light(scene, "Rim", (0.2, 5.8, 4.6), (0, 0, 1.0), 620.0, (1.0, 0.84, 0.54), size=3.5, shadow=False)
    add_area_light(scene, "FrontLowCatch", (-1.5, -6.5, 2.2), (0, 0, 0.8), 220.0, (1.0, 0.92, 0.80), size=3.2, shadow=False)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 38.5
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    # Frame cleanly so the ENTIRE 12-house engraved ring + all 7 sculptural mini-planets fit generously inside 9:16!
    cam.location = Vector((-0.65, -8.85, 5.85))
    point_at(cam, (0, 0, 0.74))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)

    cam.location = Vector((1.15, -7.85, 5.05))
    point_at(cam, (0, 0, 0.80))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    return scene


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--test-frame", type=int, default=None, help="Render single QA lookdev frame and exit")
    args = ap.parse_args(argv)

    scene = build_scene()

    if args.test_frame is not None:
        QA_PNG.parent.mkdir(parents=True, exist_ok=True)
        scene.frame_set(args.test_frame)
        scene.render.filepath = str(QA_PNG)
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"Rendered QA test frame {args.test_frame} in {time.time()-t0:.1f}s -> {QA_PNG}", flush=True)
        return

    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_MP4.parent.mkdir(parents=True, exist_ok=True)
    scene.frame_start = 1
    scene.frame_end = 120
    scene.render.filepath = str(TMP_DIR / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    print(f"Rendered 120 frames in {time.time()-t0:.1f}s -> {OUT_MP4.name}", flush=True)

    mid_png = TMP_DIR / "frame_0060.png"
    if mid_png.exists():
        QA_PNG.parent.mkdir(parents=True, exist_ok=True)
        QA_PNG.write_bytes(mid_png.read_bytes())

    cmd = [
        "/opt/homebrew/bin/ffmpeg", "-y", "-framerate", "24",
        "-start_number", "1",
        "-i", str(TMP_DIR / "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
        "-movflags", "+faststart", str(OUT_MP4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for p in TMP_DIR.glob("frame_*.png"):
        p.unlink()
    print(f"Encoded {OUT_MP4} ({OUT_MP4.stat().st_size / 1e6:.2f} MB) + QA {QA_PNG}", flush=True)


if __name__ == "__main__":
    main()
