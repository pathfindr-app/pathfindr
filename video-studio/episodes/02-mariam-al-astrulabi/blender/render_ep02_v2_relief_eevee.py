"""
Pathfindr Celestial Story Studio — Episode 02 v2: Flagship 3D Vintage Relief Prints + Map of the Heavens
Precision EEVEE Renders (Blender 5.3 EEVEE, 1080x1920, 9:16, 24fps, 20 TAA samples, AgX)

Replaces the older flat 2D Personal Atlas maps with Pathfindr's flagship 3D raytraced vintage USGS
relief prints (Maui 1942 Geology, Kauaʻi 1912 Topography, Hawaiʻi 1945 Geology) + Map of the Heavens
(Ahsoka Teal/Gold), used tastefully and sparingly.

Produces 2 crisp editorial clips into:
  /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi/video-clips/
    1. beat01_v2_relief_fan.mp4      (3.0s /  72 frames @ 24fps)
    2. beat05_v2_relief_gallery.mp4  (6.0s / 144 frames @ 24fps)

And 4-frame QA contact sheets into:
  /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi/qa/
    1. beat01_v2_relief_contact_sheet.png
    2. beat05_v2_gallery_contact_sheet.png

CLI args (after `--`):
  --preview-only                    Render quick preview PNGs per selected scene for visual QA first
  --scenes beat01 beat05            Which scenes to run (default: beat01 beat05)
  --samples 20                      EEVEE TAA render samples (default: 20)
"""

import argparse
import math
import os
import shutil
import subprocess
import sys
import time
import bpy
import bmesh
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# Canonical Paths (ONLY Approved 3D Vintage Relief Prints + Map of the Heavens)
# ---------------------------------------------------------------------------
EP01_BLEND  = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender/ep01_astrolabe_eevee.blend"
EP02_DIR    = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi"
OUT_DIR     = os.path.join(EP02_DIR, "video-clips")
QA_DIR      = os.path.join(EP02_DIR, "qa")
PREVIEW_DIR = os.path.join(QA_DIR, "_preview_v2")
FFMPEG      = "/opt/homebrew/bin/ffmpeg"
FPS         = 24

CANONICAL_PRINTS = {
    # 4:3 landscape (4800 x 3600)
    "maui_1942": "/Users/bradleyarakaki/Desktop/Pathfindr/output/prodigi-ready-2026-12-11/maui-1942-geology-v2/maui-1942-geology-v2-16x12-unframed.jpg",
    # 4:3 landscape (4800 x 3600)
    "kauai_1912": "/Users/bradleyarakaki/Desktop/Pathfindr/output/prodigi-ready-2026-12-11/kauai-1912-topo/kauai-1912-topo-16x12-unframed.jpg",
    # 3:4 portrait (3600 x 4800)
    "hawaii_1945": "/Users/bradleyarakaki/Desktop/Pathfindr/output/prodigi-ready-2026-12-11/hawaii-1945-geology/hawaii-1945-geology-12x16-unframed.jpg",
    # 4:5 portrait (1080 x 1350)
    "heavens_ahsoka": "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-ahsoka/renders/keyframes/ahsoka_kf_270_midnight.png",
}

EXPECTED_ASPECTS = {
    "maui_1942":      4.0 / 3.0,
    "kauai_1912":     4.0 / 3.0,
    "hawaii_1945":    3.0 / 4.0,
    "heavens_ahsoka": 4.0 / 5.0,
}

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Math & Easing Utilities
# ---------------------------------------------------------------------------
def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def clamp01(t):
    return max(0.0, min(1.0, t))


def smootherstep(t):
    t = clamp01(t)
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def ease_out_cubic(t):
    t = clamp01(t)
    return 1.0 - (1.0 - t) ** 3


def ease_out_back(t, overshoot=1.40):
    """Crisp spring overshoot easing for tactile print fan-out."""
    t = clamp01(t)
    c3 = overshoot + 1.0
    u = t - 1.0
    return 1.0 + c3 * (u ** 3) + overshoot * (u ** 2)


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return a.lerp(b, t)


def catmull_rom(pts, t):
    """Smooth C1 spline interpolation across a list of mathutils.Vector waypoints for t in [0, 1]."""
    t = clamp01(t)
    n = len(pts)
    if n < 2:
        return pts[0].copy()
    seg_f = t * (n - 1)
    i = min(int(seg_f), n - 2)
    u = seg_f - i
    p0 = pts[max(0, i - 1)]
    p1 = pts[i]
    p2 = pts[i + 1]
    p3 = pts[min(n - 1, i + 2)]
    u2 = u * u
    u3 = u2 * u
    return (
        0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * u
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3
        )
    )


# ---------------------------------------------------------------------------
# Scene & Mesh Helpers
# ---------------------------------------------------------------------------
def set_col_vis(name, visible):
    col = bpy.data.collections.get(name)
    if col is not None:
        col.hide_render = not visible
        col.hide_viewport = not visible


def set_hierarchy_vis(obj, visible):
    if obj is None:
        return
    for o in [obj] + list(obj.children_recursive):
        o.hide_render = not visible
        o.hide_viewport = not visible


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(obj, angle_deg=35.0):
    if isinstance(obj.data, bpy.types.Mesh):
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()
        mod = obj.modifiers.new("AutoSmooth_EdgeSplit", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(angle_deg)


def make_mesh(name, bm, mat, col, smooth=True, angle_deg=35.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(name, m)
    if mat is not None:
        o.data.materials.append(mat)
    link_obj(o, col)
    if smooth:
        set_smooth(o, angle_deg=angle_deg)
    return o


def aim_camera(cam, loc, target, lens_mm):
    cam.location = Vector(loc)
    cam.data.lens = lens_mm
    cam.data.dof.use_dof = False
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def configure_base_eevee(samples=20, exposure=0.0, world_strength=0.65):
    """Reload verified EP01 precision Astrolabe .blend cleanly and configure EEVEE 5.3 + AgX."""
    bpy.ops.wm.open_mainfile(filepath=EP01_BLEND)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 0

    scene.eevee.taa_render_samples = samples
    scene.eevee.use_raytracing = False
    scene.eevee.use_fast_gi = True
    scene.eevee.use_shadows = True
    scene.eevee.shadow_ray_count = 1
    scene.eevee.shadow_step_count = 6
    scene.eevee.shadow_resolution_scale = 1.0

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = exposure

    scene.world = bpy.data.worlds["World_Sunlit_Editorial"]
    for n in scene.world.node_tree.nodes:
        if n.type == "BACKGROUND":
            n.inputs["Strength"].default_value = world_strength

    # Keep procedural noise fast and crisp in EEVEE
    for m in bpy.data.materials:
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_NOISE" and n.inputs["Detail"].default_value > 4.5:
                    n.inputs["Detail"].default_value = 4.0

    # Clear inherited animation data for 100% deterministic framing
    for obj in bpy.data.objects:
        if obj.animation_data:
            obj.animation_data_clear()
        if obj.data and hasattr(obj.data, "animation_data") and obj.data.animation_data:
            obj.data.animation_data_clear()

    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", False)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", False)

    return scene


def setup_open_astrolabe(col, visible=True):
    """Enable ONLY the pierced Rete + 72-tick engraved brass Portal Bezel + scalloped Throne & Ring
    so canonical 3D relief prints read crisply right through the gleaming brass lacework."""
    astro_master = bpy.data.objects["Astrolabe_Master"]
    mater        = bpy.data.objects["Astrolabe_Mater_Root"]
    tympan       = bpy.data.objects["Astrolabe_Tympan_Root"]
    rete         = bpy.data.objects["Astrolabe_Rete_Root"]
    alidade      = bpy.data.objects["Astrolabe_Alidade_Root"]
    pin          = bpy.data.objects["Astrolabe_Pin_Root"]
    portal_bezel = bpy.data.objects["Portal_Outer_Brass_Bezel"]
    portal_ticks = bpy.data.objects["Portal_Bezel_Ticks"]

    if not visible:
        set_col_vis("01_Astrolabe_Hero", False)
        for bez in (portal_bezel, portal_ticks):
            bez.hide_render = True
            bez.hide_viewport = True
        return astro_master, rete

    for bez in (portal_bezel, portal_ticks):
        link_obj(bez, col)
        bez.hide_render = False
        bez.hide_viewport = False

    for part in (tympan, alidade, pin):
        set_hierarchy_vis(part, False)
    set_hierarchy_vis(mater, False)

    for keep_name in (
        "Mater_Throne_Kursi", "Mater_Throne_Filigree", "Mater_Throne_Gem_Bezel",
        "Mater_Throne_Medallion", "Mater_Shackle", "Mater_Suspension_Ring",
    ):
        obj_k = bpy.data.objects.get(keep_name)
        if obj_k is not None:
            obj_k.hide_render = False
            obj_k.hide_viewport = False

    mater.hide_render = False
    mater.hide_viewport = False
    mater.location = (0.0, 0.0, 0.0)
    mater.rotation_euler = (0.0, 0.0, 0.0)

    set_hierarchy_vis(rete, True)
    rete.location = (0.0, 0.0, 0.0)
    rete.rotation_euler = (0.0, 0.0, 0.0)

    return astro_master, rete


# ---------------------------------------------------------------------------
# Verified Editorial Studio Materials (Exact Matte Cotton-Paper, Oak & Plaster)
# ---------------------------------------------------------------------------
def make_archival_surface_material(name="Mat_Archival_Cream", col_a="#FAF3E6", col_b="#F0E5D1"):
    """Bright sunlit warm cream archival surface (#FAF3E6) with delicate paper-linen micro-grain."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.89
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.10

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.4, 5.5, 1.0)
    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.inputs["Scale"].default_value = 7.0
    n_grain.inputs["Detail"].default_value = 4.0
    n_grain.inputs["Roughness"].default_value = 0.62

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear(col_a)
    mix_c.inputs["B"].default_value = hex_to_linear(col_b)
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.48

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.045
    bump.inputs["Distance"].default_value = 0.004

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], n_grain.inputs["Vector"])
    nt.links.new(n_grain.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n_grain.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_plaster_wall_material():
    """Bright sunlit warm-cream Mediterranean Venetian plaster gallery wall."""
    m = bpy.data.materials.new("Mat_Gallery_Plaster")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_broad = nt.nodes.new("ShaderNodeTexNoise")
    n_broad.inputs["Scale"].default_value = 0.75
    n_broad.inputs["Detail"].default_value = 3.5
    n_broad.inputs["Roughness"].default_value = 0.62

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 18.0
    n_fine.inputs["Detail"].default_value = 3.0

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear("#FAF4E9")
    mix_c.inputs["B"].default_value = hex_to_linear("#EFE5D4")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.65

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.045
    bump.inputs["Distance"].default_value = 0.004

    nt.links.new(tc.outputs["Object"], n_broad.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], n_fine.inputs["Vector"])
    nt.links.new(n_broad.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n_fine.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_champagne_oak_material():
    """Slim champagne-oak museum frame wood shader."""
    m = bpy.data.materials.new("Mat_Champagne_Oak")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.56
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.30

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 14.0, 1.5)
    n_o = nt.nodes.new("ShaderNodeTexNoise")
    n_o.inputs["Scale"].default_value = 8.0
    n_o.inputs["Detail"].default_value = 4.0
    mix_o = nt.nodes.new("ShaderNodeMix")
    mix_o.data_type = "RGBA"
    mix_o.inputs["A"].default_value = hex_to_linear("#D6BC96")
    mix_o.inputs["B"].default_value = hex_to_linear("#B7976D")
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.05
    bump.inputs["Distance"].default_value = 0.003

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], n_o.inputs["Vector"])
    nt.links.new(n_o.outputs["Fac"], mix_o.inputs["Factor"])
    nt.links.new(mix_o.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n_o.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_paper_edge_material(hex_color="#E5DAC5"):
    m = bpy.data.materials.new("Mat_Paper_Edge")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear(hex_color)
    b.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = 0.05
    return m


def make_mat_board_material():
    """Warm museum cotton rag mat board for framed gallery prints."""
    m = bpy.data.materials.new("Mat_Museum_MatBoard")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear("#FBF7F0")
    b.inputs["Roughness"].default_value = 0.92
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = 0.04
    return m


def make_poster_material(name, key, emit_lift=0.0, relief_gamma=1.0, relief_val=1.0, relief_sat=1.0):
    """EXACT verified matte archival cotton-paper shader (Roughness=0.90, Specular IOR Level=0.05)
    with hard pixel aspect-ratio assertion so ZERO stretching or cropping can ever occur.
    Optional sunlit-irradiance compensation (gamma/val/sat) keeps bright vintage relief prints
    true to their Prodigi master contrast under bright sunlit AgX lighting."""
    img_path = CANONICAL_PRINTS[key]
    assert os.path.isfile(img_path), f"Canonical print missing: {img_path}"
    img = bpy.data.images.load(img_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    w, h = int(img.size[0]), int(img.size[1])
    assert w > 0 and h > 0, f"Failed to decode image dimensions: {img_path}"
    actual_aspect = w / float(h)
    expected_aspect = EXPECTED_ASPECTS[key]
    assert abs(actual_aspect - expected_aspect) < 0.005, (
        f"Aspect ratio mismatch for {key}: got {w}x{h} ({actual_aspect:.5f}), expected {expected_aspect:.5f}"
    )

    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.05

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Cubic"
    tex.extension = "CLIP"

    n_rag = nt.nodes.new("ShaderNodeTexNoise")
    n_rag.inputs["Scale"].default_value = 110.0
    n_rag.inputs["Detail"].default_value = 3.5
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.022
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tc.outputs["UV"], tex.inputs["Vector"])
    color_out = tex.outputs["Color"]
    if relief_gamma != 1.0:
        gam = nt.nodes.new("ShaderNodeGamma")
        gam.inputs["Gamma"].default_value = relief_gamma
        nt.links.new(color_out, gam.inputs["Color"])
        color_out = gam.outputs["Color"]
    if relief_val != 1.0 or relief_sat != 1.0:
        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        hsv.inputs["Saturation"].default_value = relief_sat
        hsv.inputs["Value"].default_value = relief_val
        nt.links.new(color_out, hsv.inputs["Color"])
        color_out = hsv.outputs["Color"]

    nt.links.new(color_out, bsdf.inputs["Base Color"])
    if emit_lift > 0.0:
        nt.links.new(color_out, bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit_lift
    nt.links.new(tc.outputs["Object"], n_rag.inputs["Vector"])
    nt.links.new(n_rag.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, (w, h)


# ---------------------------------------------------------------------------
# Physical Poster & Frame Builder (100% Exact Native Pixel Aspect Ratio!)
# ---------------------------------------------------------------------------
def build_archival_poster(
    name, width, img_size, thickness, mat_front, mat_edge, col,
    with_frame=False, mat_frame=None, mat_backing=None,
    gap=0.045, frame_w=0.054, frame_h=0.088,
):
    w_px, h_px = img_size
    aspect = w_px / float(h_px)
    height = width / aspect

    root = bpy.data.objects.new(f"{name}_Root", None)
    link_obj(root, col)

    hw, hh = width * 0.5, height * 0.5
    z_sheet_base = 0.016 if with_frame else 0.0
    z_sheet_top  = z_sheet_base + thickness

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    v0 = bm.verts.new((-hw, -hh, z_sheet_base))
    v1 = bm.verts.new(( hw, -hh, z_sheet_base))
    v2 = bm.verts.new(( hw,  hh, z_sheet_base))
    v3 = bm.verts.new((-hw,  hh, z_sheet_base))
    v4 = bm.verts.new((-hw, -hh, z_sheet_top))
    v5 = bm.verts.new(( hw, -hh, z_sheet_top))
    v6 = bm.verts.new(( hw,  hh, z_sheet_top))
    v7 = bm.verts.new((-hw,  hh, z_sheet_top))

    f_top = bm.faces.new((v4, v5, v6, v7))
    f_top.material_index = 0
    for loop, uv in zip(f_top.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv

    for sf in (
        bm.faces.new((v3, v2, v1, v0)),
        bm.faces.new((v0, v1, v5, v4)),
        bm.faces.new((v1, v2, v6, v5)),
        bm.faces.new((v2, v3, v7, v6)),
        bm.faces.new((v3, v0, v4, v7)),
    ):
        sf.material_index = 1

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_Sheet")
    bm.to_mesh(mesh)
    bm.free()
    sheet = bpy.data.objects.new(f"{name}_Sheet", mesh)
    sheet.data.materials.append(mat_front)
    sheet.data.materials.append(mat_edge)
    link_obj(sheet, col)
    sheet.parent = root

    if with_frame and mat_frame is not None:
        iw, ih = hw + gap, hh + gap
        ow, oh = iw + frame_w, ih + frame_w

        # Warm archival cotton mat board behind print (Zero overlap on artwork!)
        bm_mat = bmesh.new()
        bmesh.ops.create_cube(
            bm_mat, size=1.0,
            matrix=Matrix.Translation((0.0, 0.0, z_sheet_base * 0.5))
            @ Matrix.Diagonal((ow * 2.0 - 0.02, oh * 2.0 - 0.02, z_sheet_base, 1.0)),
        )
        backing = make_mesh(f"{name}_MatBacking", bm_mat, mat_backing or mat_edge, col, smooth=False)
        backing.parent = root

        # 4 mitered slim champagne-oak museum frame rails with subtle crisp bevel
        bm_fr = bmesh.new()
        inner_corners = [(-iw, -ih), (iw, -ih), (iw, ih), (-iw, ih)]
        outer_corners = [(-ow, -oh), (ow, -oh), (ow, oh), (-ow, oh)]
        zb, zt = 0.0, frame_h
        for i in range(4):
            j = (i + 1) % 4
            p0i, p1i = inner_corners[i], inner_corners[j]
            p0o, p1o = outer_corners[i], outer_corners[j]
            vb0 = bm_fr.verts.new((p0o[0], p0o[1], zb))
            vb1 = bm_fr.verts.new((p1o[0], p1o[1], zb))
            vb2 = bm_fr.verts.new((p1i[0], p1i[1], zb))
            vb3 = bm_fr.verts.new((p0i[0], p0i[1], zb))
            vt0 = bm_fr.verts.new((p0o[0], p0o[1], zt))
            vt1 = bm_fr.verts.new((p1o[0], p1o[1], zt))
            vt2 = bm_fr.verts.new((p1i[0], p1i[1], zt))
            vt3 = bm_fr.verts.new((p0i[0], p0i[1], zt))
            bm_fr.faces.new((vt0, vt1, vt2, vt3))
            bm_fr.faces.new((vb0, vb1, vt1, vt0))
            bm_fr.faces.new((vb2, vb3, vt3, vt2))
            bm_fr.faces.new((vb3, vb2, vb1, vb0))
        bmesh.ops.recalc_face_normals(bm_fr, faces=bm_fr.faces)
        bmesh.ops.bevel(bm_fr, geom=list(bm_fr.edges), offset=0.0055, segments=2, affect="EDGES")
        frame_obj = make_mesh(f"{name}_OakFrame", bm_fr, mat_frame, col, smooth=True, angle_deg=35.0)
        frame_obj.parent = root

    return root, (width, height)


# ---------------------------------------------------------------------------
# Video Encoding & 4-Frame Contact Sheet Helper
# ---------------------------------------------------------------------------
def encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, sheet_picks):
    cmd_mp4 = [
        FFMPEG, "-y",
        "-framerate", str(FPS),
        "-i", os.path.join(frames_dir, "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
        "-movflags", "+faststart",
        mp4_path,
    ]
    subprocess.run(cmd_mp4, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    inputs = []
    for pf in sheet_picks:
        inputs.extend(["-i", os.path.join(frames_dir, f"frame_{pf:04d}.png")])
    cmd_sheet = [FFMPEG, "-y"] + inputs + [
        "-filter_complex",
        "[0:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p0];"
        "[1:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p1];"
        "[2:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p2];"
        "[3:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p3];"
        "[p0][p1][p2][p3]hstack=inputs=4[out]",
        "-map", "[out]", "-frames:v", "1", "-update", "1", sheet_path,
    ]
    subprocess.run(cmd_sheet, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    shutil.rmtree(frames_dir, ignore_errors=True)


# ===========================================================================
# SCENE 1: beat01_v2_relief_fan.mp4 (3.0s / 72 frames @ 24fps)
# Early Anti-Scroll Hook — Lighter & Punchier: ONLY 2 Flagship 3D Relief Prints!
# ===========================================================================
def run_beat01(samples=20, preview_only=False):
    t0 = time.time()
    num_frames = 72
    scene = configure_base_eevee(samples=samples, exposure=-0.05, world_strength=0.64)
    col = bpy.data.collections.new("EP02v2_Beat01_Relief_Fan")
    scene.collection.children.link(col)

    astro_master, rete = setup_open_astrolabe(col, visible=True)

    # Bright sunlit warm cream archival surface (#FAF3E6) so vintage antique 3D relief sheets & shadows pop!
    mat_desk = make_archival_surface_material("Mat_Hook_ArchivalCream", col_a="#FAF3E6", col_b="#F0E5D1")
    mat_edge = make_paper_edge_material("#DDD1B8")

    m_kauai, sz_kauai = make_poster_material("Mat_Relief_Kauai1912", "kauai_1912", emit_lift=0.0, relief_gamma=1.18, relief_val=0.86, relief_sat=1.06)
    m_maui,  sz_maui  = make_poster_material("Mat_Relief_Maui1942",  "maui_1942",  emit_lift=0.0, relief_gamma=1.18, relief_val=0.86, relief_sat=1.06)
    print(f"[Beat01 v2 Prints] Kauai1912={sz_kauai} (aspect={sz_kauai[0]/sz_kauai[1]:.4f}) | Maui1942={sz_maui} (aspect={sz_maui[0]/sz_maui[1]:.4f})")

    bm_desk = bmesh.new()
    bmesh.ops.create_grid(bm_desk, x_segments=4, y_segments=4, size=24.0)
    desk = make_mesh("Beat01_Archival_Desk", bm_desk, mat_desk, col, smooth=False)
    desk.location = (0.0, 0.0, 0.0)

    # ONLY 2 Tactile Unframed 3D Vintage Relief Sheets (EXACT 4:3 landscape ratio: 2.08 x 1.56)
    CARD_W = 2.08
    CARD_T = 0.024
    card_kauai, dim_k = build_archival_poster("Relief_Kauai1912", CARD_W, sz_kauai, CARD_T, m_kauai, mat_edge, col)
    card_maui,  dim_m = build_archival_poster("Relief_Maui1942",  CARD_W, sz_maui,  CARD_T, m_maui,  mat_edge, col)
    print(f"[Beat01 v2 Mesh Dims] Kauai={dim_k[0]:.3f}x{dim_k[1]:.3f} | Maui={dim_m[0]:.3f}x{dim_m[1]:.3f}")

    # Sunlit Studio Lighting (crisp soft directional sunlight casting tactile paper & brass filigree shadows, zero glare!)
    sun    = bpy.data.objects["Sun_Warm_Key"]
    fill   = bpy.data.objects["Area_Warm_Fill"]
    rim    = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    sun.data.energy = 3.25
    sun.data.angle = math.radians(2.8)
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(36.0), math.radians(-26.0), math.radians(-22.0))

    fill.data.energy = 115.0
    fill.data.use_shadow = False
    fill.location = (-3.8, -2.6, 4.6)

    rim.data.energy = 210.0
    rim.data.use_shadow = False
    rim.location = (3.6, 2.8, 3.8)

    bounce.data.energy = 42.0
    bounce.data.use_shadow = False

    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = num_frames

    # Choreography (Frames 1..72):
    # - F1..F28: 2 lush 4:3 vintage relief prints snap smoothly apart with crisp spring overshoot & micro air-lift
    #   from a tight dynamic overlap into a clean editorial vertical pair with sunlit cream breathing room!
    # - F1..F72: Champagne-brass Astrolabe bezel & Rete sweeps swiftly across spinning 48° clockwise!
    kauai_s, kauai_e = Vector((-0.14,  0.22, 0.002)), Vector((-0.12,  0.96, 0.002))
    maui_s,  maui_e  = Vector(( 0.14, -0.22, 0.032)), Vector(( 0.12, -0.94, 0.036))

    kauai_rz_s, kauai_rz_e = math.radians(3.5),  math.radians(5.8)
    maui_rz_s,  maui_rz_e  = math.radians(-3.5), math.radians(-5.2)

    for f in range(1, num_frames + 1):
        u_fan = clamp01((f - 1.0) / 26.0)
        e_fan = ease_out_back(u_fan, overshoot=1.42)
        u_all = (f - 1.0) / (num_frames - 1.0)
        drift = smootherstep(clamp01((f - 27.0) / 45.0))
        lift  = math.sin(math.pi * ease_out_cubic(u_fan))

        # Upper Relief Sheet: Kauaʻi 1912 3D Topography (Waimea Canyon & Nāpali ridges)
        pk = kauai_s.lerp(kauai_e, e_fan) + Vector((-0.025 * drift, 0.045 * drift, 0.050 * lift))
        card_kauai.location = pk
        card_kauai.rotation_euler = (
            math.radians(-2.6 * lift),
            math.radians(2.8 * lift),
            lerp(kauai_rz_s, kauai_rz_e, e_fan) + math.radians(0.9 * drift),
        )
        card_kauai.keyframe_insert("location", frame=f)
        card_kauai.keyframe_insert("rotation_euler", frame=f)

        # Lower Relief Sheet (Top layer): Maui 1942 3D Geology (Haleakalā & West Maui Mountains)
        pm = maui_s.lerp(maui_e, e_fan) + Vector((0.025 * drift, -0.045 * drift, 0.085 * lift))
        card_maui.location = pm
        card_maui.rotation_euler = (
            math.radians(3.0 * lift),
            math.radians(-2.5 * lift),
            lerp(maui_rz_s, maui_rz_e, e_fan) - math.radians(0.8 * drift),
        )
        card_maui.keyframe_insert("location", frame=f)
        card_maui.keyframe_insert("rotation_euler", frame=f)

        # Gleaming Champagne-Brass Astrolabe Bezel & Rete sweeping swiftly across center, spinning 48°!
        t_sw = ease_out_cubic(u_all * 0.65 + smootherstep(u_all) * 0.35)
        astro_pts = [
            Vector((-0.82,  0.66, 0.58)),
            Vector((-0.24,  0.22, 0.42)),
            Vector(( 0.12, -0.02, 0.38)),
            Vector(( 0.40, -0.22, 0.44)),
        ]
        astro_master.location = catmull_rom(astro_pts, t_sw)
        astro_master.rotation_euler = (
            math.radians(lerp(8.5, -4.0, t_sw)),
            math.radians(lerp(-9.5, 5.0, t_sw)),
            math.radians(lerp(-8.0, 6.0, t_sw)),
        )
        astro_master.scale = (0.60, 0.60, 0.60)
        astro_master.keyframe_insert("location", frame=f)
        astro_master.keyframe_insert("rotation_euler", frame=f)
        astro_master.keyframe_insert("scale", frame=f)

        # Exact 48° clockwise Rete spin (+22° -> -26°)
        rete.rotation_euler = (0.0, 0.0, math.radians(lerp(22.0, -26.0, t_sw)))
        rete.keyframe_insert("rotation_euler", frame=f)

        # Gentle warm sun glint travel across brass edges
        sun.rotation_euler = (
            math.radians(lerp(38.0, 31.0, u_all)),
            math.radians(lerp(-28.0, -20.0, u_all)),
            math.radians(lerp(-24.0, -15.0, u_all)),
        )
        sun.keyframe_insert("rotation_euler", frame=f)

        # Snappy overhead camera pull-out keeping BOTH 4:3 relief prints huge, crisp & unclipped inside 9:16!
        t_cam = ease_out_cubic(u_all)
        cam_loc = vlerp(Vector((-0.18, -0.82, 5.15)), Vector((0.04, -0.42, 6.05)), t_cam)
        cam_tgt = vlerp(Vector((-0.02,  0.02, 0.06)), Vector((0.00,  0.01, 0.04)), t_cam)
        aim_camera(cam, cam_loc, cam_tgt, lerp(47.0, 45.0, t_cam))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    if preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        pf = 36
        scene.frame_set(pf)
        out_p = os.path.join(PREVIEW_DIR, f"preview_beat01_v2_f{pf:03d}.png")
        scene.render.filepath = out_p
        tp = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[Preview Beat01 v2] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
        return out_p

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat01_v2")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    mp4_path   = os.path.join(OUT_DIR, "beat01_v2_relief_fan.mp4")
    sheet_path = os.path.join(QA_DIR,  "beat01_v2_relief_contact_sheet.png")
    encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, [1, 18, 38, 72])
    print(f"[DONE Beat01 v2] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | sheet -> {sheet_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={time.time()-t0:.1f}s")
    return mp4_path


# ===========================================================================
# SCENE 2: beat05_v2_relief_gallery.mp4 (6.0s / 144 frames @ 24fps)
# Late Sunlit Gallery Wall — 3 Museum-Framed Prints:
#   1. Maui 1942 3D Geology (4:3 landscape oak frame)
#   2. Hawaiʻi 1945 3D Geology (3:4 portrait oak frame)
#   3. Map of the Heavens (4:5 portrait oak frame, squaring up symmetrically at F144!)
# ===========================================================================
def build_botanical_window_gobo(col, sun_ray_dir, dist_back=3.2):
    """Off-camera physical window-mullion + delicate eucalyptus leaf shadow caster
    aligned backward along `sun_ray_dir` so soft dappled shadows grace the Venetian plaster
    above, below, and between the 3 gallery frames without muddying the print faces."""
    root = bpy.data.objects.new("Gallery_Sun_Gobo_Root", None)
    link_obj(root, col)

    mat_gobo = bpy.data.materials.new("Mat_Gobo_Shadow")
    mat_gobo.use_nodes = True
    b = mat_gobo.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (0.1, 0.1, 0.1, 1.0)

    offset = -sun_ray_dir.normalized() * dist_back
    bm = bmesh.new()

    def add_leaf(wall_pos, rot_z, rot_x, rx=0.14, ry=0.34):
        segs = 10
        pos = wall_pos + offset
        verts = []
        for i in range(segs):
            ang = 2.0 * math.pi * i / segs
            lx = rx * math.sin(ang) * (1.0 - 0.18 * abs(math.cos(ang)))
            ly = ry * math.cos(ang)
            v_local = Vector((lx, 0.0, ly))
            m = Matrix.Translation(pos) @ Matrix.Rotation(rot_z, 4, "Y") @ Matrix.Rotation(rot_x, 4, "X")
            verts.append(bm.verts.new(m @ v_local))
        bm.faces.new(verts)

    def add_branch(wall_x, wall_z, length, tilt_deg, leaf_count):
        ang = math.radians(tilt_deg)
        dir_v = Vector((math.cos(ang), 0.0, math.sin(ang)))
        perp_v = Vector((-math.sin(ang), 0.0, math.cos(ang)))
        w_start = Vector((wall_x, 0.0, wall_z))
        mid = w_start + dir_v * (length * 0.5) + offset
        bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation(mid)
            @ Matrix.Rotation(-ang, 4, "Y")
            @ Matrix.Diagonal((length, 0.04, 0.04, 1.0)),
        )
        for k in range(leaf_count):
            frac = (k + 0.55) / leaf_count
            p = w_start + dir_v * (length * frac)
            side = 1.0 if k % 2 == 0 else -1.0
            lp = p + perp_v * (side * 0.22)
            add_leaf(lp, rot_z=ang + side * 0.62, rot_x=side * 0.18, rx=0.13, ry=0.31)

    # Upper dappled eucalyptus fronds gracing the warm Venetian plaster above the 3 frames (x in -1.2..6.5)
    add_branch(-1.2,  1.68, 2.2, -15.0, 6)
    add_branch( 1.2,  1.80, 2.2, -13.0, 6)
    add_branch( 3.6,  1.76, 2.2, -16.0, 6)
    add_branch( 5.4,  1.80, 1.9, -12.0, 5)

    # Lower botanical whisper along the plaster below the gallery frames
    add_branch(-0.9, -1.52, 2.1,  14.0, 5)
    add_branch( 1.6, -1.62, 2.2,  12.0, 5)
    add_branch( 4.1, -1.58, 2.1,  14.0, 5)

    # Subtle sunlit window mullion bar high above the gallery row
    bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation(Vector((2.75, 0.0, 2.14)) + offset) @ Matrix.Diagonal((13.0, 0.08, 0.15, 1.0)),
    )

    gobo_obj = make_mesh("Gallery_Botanical_Gobo", bm, mat_gobo, col, smooth=False)
    gobo_obj.parent = root
    gobo_obj.visible_camera = False
    return root


def run_beat05(samples=20, preview_only=False):
    t0 = time.time()
    num_frames = 144
    scene = configure_base_eevee(samples=samples, exposure=-0.02, world_strength=0.58)
    col = bpy.data.collections.new("EP02v2_Beat05_Relief_Gallery")
    scene.collection.children.link(col)

    # Hide Astrolabe in Beat 05 (sunlit gallery wall sweep)
    setup_open_astrolabe(col, visible=False)

    mat_plaster = make_plaster_wall_material()
    mat_oak     = make_champagne_oak_material()
    mat_edge    = make_paper_edge_material("#EAE0CE")
    mat_board   = make_mat_board_material()

    # Load ONLY 3 approved gallery prints (exact native pixel ratios verified!)
    m_maui,    sz_maui    = make_poster_material("Mat_Gal_Maui1942",   "maui_1942",      emit_lift=0.0, relief_gamma=1.18, relief_val=0.84, relief_sat=1.07)
    m_hawaii,  sz_hawaii  = make_poster_material("Mat_Gal_Hawaii1945", "hawaii_1945",    emit_lift=0.0, relief_gamma=1.22, relief_val=0.82, relief_sat=1.08)
    # Subtle luminous lift (0.14) on Map of the Heavens so deep petrol-teal & gold shine richly into Beat 06!
    m_heavens, sz_heavens = make_poster_material("Mat_Gal_Heavens",    "heavens_ahsoka", emit_lift=0.14)
    print(f"[Beat05 v2 Prints] Maui1942={sz_maui} | Hawaii1945={sz_hawaii} | Heavens={sz_heavens}")

    # 1. Sunlit Architectural Warm-Cream Venetian Plaster Gallery Wall (y = 0, facing -Y)
    bm_wall = bmesh.new()
    bmesh.ops.create_grid(bm_wall, x_segments=8, y_segments=4, size=18.0)
    wall = make_mesh("Gallery_Plaster_Wall", bm_wall, mat_plaster, col, smooth=False)
    wall.location = (2.75, 0.0, 0.2)
    wall.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    # Architectural champagne-oak wainscot / picture ledge below gallery line (z = -2.08)
    bm_rail = bmesh.new()
    bmesh.ops.create_cube(
        bm_rail, size=1.0,
        matrix=Matrix.Translation((2.75, -0.055, -2.08)) @ Matrix.Diagonal((26.0, 0.11, 0.09, 1.0)),
    )
    bmesh.ops.bevel(bm_rail, geom=list(bm_rail.edges), offset=0.008, segments=2, affect="EDGES")
    make_mesh("Gallery_Oak_Wainscot_Rail", bm_rail, mat_oak, col, smooth=True, angle_deg=35.0)

    # 2. Three Generously Spaced Slim Champagne-Oak Museum Frames at Eye-Level (z = 0.0)
    # Outer edge-to-edge gap = ~0.92 units of clean sunlit Venetian plaster between every frame!
    #   - Maui 1942 (4:3 landscape):   width=1.92 -> height=1.440, outer_w=2.116 -> center x=0.00
    #   - Hawaiʻi 1945 (3:4 portrait): width=1.48 -> height=1.973, outer_w=1.676 -> center x=2.82
    #   - Map of Heavens (4:5 port.):  width=1.60 -> height=2.000, outer_w=1.792 -> center x=5.48
    FRAME_SPECS = [
        ("Gal_01_Maui1942",   0.00, 1.92, m_maui,    sz_maui,    0.046, 0.052),
        ("Gal_02_Hawaii1945", 2.82, 1.48, m_hawaii,  sz_hawaii,  0.046, 0.052),
        ("Gal_03_Heavens",    5.48, 1.60, m_heavens, sz_heavens, 0.042, 0.054),
    ]
    for fname, fx, fw, fmat, fsz, fgap, ftrim in FRAME_SPECS:
        fr_root, fdim = build_archival_poster(
            fname,
            width=fw,
            img_size=fsz,
            thickness=0.012,
            mat_front=fmat,
            mat_edge=mat_edge,
            col=col,
            with_frame=True,
            mat_frame=mat_oak,
            mat_backing=mat_board,
            gap=fgap,
            frame_w=ftrim,
            frame_h=0.088,
        )
        fr_root.location = (fx, -0.004, 0.0)
        fr_root.rotation_euler = (math.radians(90.0), 0.0, 0.0)
        print(f"[Beat05 v2 Frame] {fname} @ x={fx:.2f} | print={fdim[0]:.3f}x{fdim[1]:.3f}")

    # 3. Sunlit Gallery Lighting (Warm angled window sun casting crisp oak shadows + soft dappled leaf play)
    sun    = bpy.data.objects["Sun_Warm_Key"]
    fill   = bpy.data.objects["Area_Warm_Fill"]
    rim    = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    sun.data.energy = 3.50
    sun.data.angle = math.radians(5.2)
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(68.0), math.radians(-10.0), math.radians(-26.0))
    sun_ray_dir = (sun.rotation_euler.to_matrix() @ Vector((0.0, 0.0, -1.0))).normalized()

    # 4. Off-Camera Sunlit Botanical Window Shadow Gobo (aligned along sun_ray_dir)
    gobo_root = build_botanical_window_gobo(col, sun_ray_dir, dist_back=3.2)

    fill.data.energy = 162.0
    fill.data.use_shadow = False
    fill.data.size = 6.2
    fill.location = (2.75, -6.4, 2.8)
    fill.rotation_euler = (math.radians(66.0), 0.0, 0.0)

    rim.data.energy = 115.0
    rim.data.use_shadow = False
    rim.data.size = 5.5
    rim.location = (6.2, -5.2, -1.6)
    rim.rotation_euler = (math.radians(108.0), 0.0, math.radians(12.0))

    bounce.data.energy = 65.0
    bounce.data.use_shadow = False
    bounce.location = (-1.4, -5.4, 0.8)
    bounce.rotation_euler = (math.radians(82.0), 0.0, math.radians(-20.0))

    # 5. Camera Choreography (144 frames = 6.0s @ 24fps):
    # - F001..F104: Calm editorial 3/4 gallery glide left-to-right past Maui 1942 (4:3) -> Hawaiʻi 1945 (3:4)
    # - F104..F144: Graceful squaring-up & push-in onto luminous Map of the Heavens (x=5.48, symmetrical @ F144!)
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = num_frames

    for f in range(1, num_frames + 1):
        u = (f - 1.0) / (num_frames - 1.0)

        # Gentle breeze sway on off-camera eucalyptus leaf gobo
        gobo_root.location = (
            0.09 * math.sin(u * math.pi * 2.0),
            0.0,
            0.07 * math.cos(u * math.pi * 1.6),
        )
        gobo_root.rotation_euler = (
            math.radians(1.0 * math.sin(u * math.pi * 2.0)),
            math.radians(1.2 * math.sin(u * math.pi * 1.5)),
            0.0,
        )
        gobo_root.keyframe_insert("location", frame=f)
        gobo_root.keyframe_insert("rotation_euler", frame=f)

        if f <= 104:
            t_a = (f - 1.0) / 103.0
            s_a = t_a * 0.78 + smootherstep(t_a) * 0.22
            tgt_x = lerp(-0.04, 5.26, s_a)
            lead_x = lerp(-0.84, -0.38, smootherstep(t_a))
            cam_x = tgt_x + lead_x
            # Pull slightly wider at start (-6.08) so 4:3 landscape Maui 1942 breathes cleanly in 9:16!
            cam_y = lerp(-6.08, -5.48, smootherstep(t_a))
            cam_z = lerp(-0.06,  0.02, smootherstep(t_a))
            tgt_z = 0.00
            lens  = lerp(45.0, 47.0, smootherstep(t_a))
        else:
            t_b = smootherstep((f - 104.0) / 40.0)
            tgt_x = lerp(5.26, 5.48, t_b)
            lead_x = lerp(-0.38, 0.00, t_b)
            cam_x = tgt_x + lead_x
            cam_y = lerp(-5.48, -4.68, t_b)
            cam_z = lerp( 0.02,  0.00, t_b)
            tgt_z = 0.00
            lens  = lerp(47.0, 48.5, t_b)

        aim_camera(cam, Vector((cam_x, cam_y, cam_z)), Vector((tgt_x, 0.0, tgt_z)), lens)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    if preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        out_paths = []
        # Preview Maui 1942 (F001), Hawaiʻi 1945 (F056), and Map of the Heavens square finale (F144)
        for pf in (1, 56, 144):
            scene.frame_set(pf)
            out_p = os.path.join(PREVIEW_DIR, f"preview_beat05_v2_f{pf:03d}.png")
            scene.render.filepath = out_p
            tp = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[Preview Beat05 v2] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
            out_paths.append(out_p)
        return out_paths

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat05_v2")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    mp4_path   = os.path.join(OUT_DIR, "beat05_v2_relief_gallery.mp4")
    sheet_path = os.path.join(QA_DIR,  "beat05_v2_gallery_contact_sheet.png")
    encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, [1, 54, 102, 144])
    print(f"[DONE Beat05 v2] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | sheet -> {sheet_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={time.time()-t0:.1f}s")
    return mp4_path


# ---------------------------------------------------------------------------
# CLI Entrypoint
# ---------------------------------------------------------------------------
def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--preview-only", action="store_true")
    p.add_argument("--scenes", nargs="+", default=["beat01", "beat05"],
                   choices=["beat01", "beat05"])
    p.add_argument("--samples", type=int, default=20)
    return p.parse_args(argv)


def main():
    args = parse_args()
    t_all = time.time()
    runners = {
        "beat01": run_beat01,
        "beat05": run_beat05,
    }
    for s in args.scenes:
        runners[s](samples=args.samples, preview_only=args.preview_only)
    print(f"[ALL DONE v2] scenes={args.scenes} preview={args.preview_only} elapsed={time.time()-t_all:.1f}s")


if __name__ == "__main__":
    main()
