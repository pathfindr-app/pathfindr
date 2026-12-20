"""
Pathfindr Celestial Story Studio — Episode 02: The History of the Astrolabe & Mariam al-Astrulabi
Multi-Map Precision EEVEE Renders (Blender 5.3 EEVEE, 1080x1920, 9:16, 24fps, 20 TAA samples, AgX)

Produces 3 precision clips + 4-frame contact sheets into:
  /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi/video-clips/

  1. beat01_hook_map_fan.mp4           (3.0s /  72 frames) + beat01_hook_contact_sheet.png
  2. beat03_golden_age_maps_glide.mp4  (9.5s / 228 frames) + beat03_maps_contact_sheet.png
  3. beat05_gallery_wall_sweep.mp4     (6.5s / 156 frames) + beat05_gallery_contact_sheet.png

CLI args (after `--`):
  --preview-only                    Render 1 preview PNG per selected scene for visual QA first
  --scenes beat01 beat03 beat05     Which scenes to run (default: all 3)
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
# Canonical Paths
# ---------------------------------------------------------------------------
EP01_BLEND = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender/ep01_astrolabe_eevee.blend"
EP02_DIR   = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/02-mariam-al-astrulabi"
OUT_DIR    = os.path.join(EP02_DIR, "video-clips")
PREVIEW_DIR = os.path.join(OUT_DIR, "_preview_ep02")
FFMPEG     = "/opt/homebrew/bin/ffmpeg"
FPS        = 24

MAPS = {
    "kauai_lilac":    "/Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/home/kauai-map-lilac.jpg",
    "ibiza_moss":     "/Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/home/ibiza-map-moss.jpg",
    "maui_rosewood":  "/Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/home/maui-atlas-rosewood.jpg",
    "hawaii_coastal": "/Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/home/hawaii-atlas-coastal.jpg",
    "heavens_ahsoka": "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-ahsoka/renders/keyframes/ahsoka_kf_270_midnight.png",
}

os.makedirs(OUT_DIR, exist_ok=True)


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


def ease_out_back(t, overshoot=1.55):
    """Snappy tactile overshoot easing for fast card-fan hook."""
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


def configure_base_eevee(samples=20, exposure=0.02, world_strength=0.95):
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

    # Optimize heavy procedural noise on inherited brass/paper shaders for snappy EEVEE speed
    for m in bpy.data.materials:
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_NOISE" and n.inputs["Detail"].default_value > 4.5:
                    n.inputs["Detail"].default_value = 4.0

    # Clear existing animations on hero objects so scenes are 100% deterministic
    for obj in bpy.data.objects:
        if obj.animation_data:
            obj.animation_data_clear()
        if obj.data and hasattr(obj.data, "animation_data") and obj.data.animation_data:
            obj.data.animation_data_clear()

    # Hide EP01 scene collections
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", False)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", False)

    return scene


def setup_open_astrolabe(col, visible=True):
    """Enable ONLY the pierced Rete + 72-tick engraved brass Portal Bezel + scalloped Throne & Ring
    so canonical Pathfindr maps read crisply right through the gleaming brass lacework!"""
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
# Proven Editorial Studio Materials (Reused from EP01 Beat 06)
# ---------------------------------------------------------------------------
def make_desk_material(name="Mat_Drafting_Desk", col_a="#F4EBD8", col_b="#E7DAC2"):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.87
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.2, 6.2, 1.0)
    n_wood = nt.nodes.new("ShaderNodeTexNoise")
    n_wood.inputs["Scale"].default_value = 6.5
    n_wood.inputs["Detail"].default_value = 4.0
    n_wood.inputs["Roughness"].default_value = 0.65

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear(col_a)
    mix_c.inputs["B"].default_value = hex_to_linear(col_b)
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.55

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.005

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], n_wood.inputs["Vector"])
    nt.links.new(n_wood.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n_wood.outputs["Fac"], bump.inputs["Height"])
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


def make_paper_edge_material(hex_color="#EDE4D5"):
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


def make_steel_material():
    m = bpy.data.materials.new("Mat_Steel_Tips")
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear("#C9CCD0")
    b.inputs["Metallic"].default_value = 0.95
    b.inputs["Roughness"].default_value = 0.22
    return m


def make_poster_material(name, img_path, emit_lift=0.0):
    """EXACT proven matte archival cotton-paper print shader (Roughness=0.90, Specular IOR Level=0.05)."""
    img = bpy.data.images.load(img_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    w, h = img.size
    assert w > 0 and h > 0, f"Failed to load image: {img_path}"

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
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if emit_lift > 0.0:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit_lift
    nt.links.new(tc.outputs["Object"], n_rag.inputs["Vector"])
    nt.links.new(n_rag.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, (w, h)


# ---------------------------------------------------------------------------
# Physical Poster & Frame Builder (100% Exact Aspect Ratio — Zero Cropping!)
# ---------------------------------------------------------------------------
def build_archival_poster(
    name, width, img_size, thickness, mat_front, mat_edge, col,
    with_frame=False, mat_frame=None, mat_backing=None,
    gap=0.045, frame_w=0.056, frame_h=0.075,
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
# Procedural Brushed-Brass Cartography Props (Dividers + Straightedge)
# ---------------------------------------------------------------------------
def build_drafting_divider(name, col, mat_brass, mat_steel, spread_deg=14.0):
    root = bpy.data.objects.new(f"{name}_Root", None)
    link_obj(root, col)

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=0.068, radius2=0.068, depth=0.036,
                          matrix=Matrix.Translation((0.0, 0.0, 0.022)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.022, radius2=0.016, depth=0.14,
                          matrix=Matrix.Translation((0.0, 0.115, 0.022)) @ Matrix.Rotation(math.radians(-90), 4, "X"))
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.024,
                              matrix=Matrix.Translation((0.0, 0.185, 0.022)))

    bm_tips = bmesh.new()
    for sign in (-1.0, 1.0):
        ang = math.radians(sign * spread_deg)
        L_brass = 0.72
        L_steel = 0.14
        m_leg = (Matrix.Translation((0.0, 0.0, 0.022))
                 @ Matrix.Rotation(ang, 4, "Z")
                 @ Matrix.Translation((0.0, -L_brass * 0.5, 0.0))
                 @ Matrix.Rotation(math.radians(90), 4, "X"))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.012, radius2=0.030, depth=L_brass, matrix=m_leg)

        m_tip = (Matrix.Translation((0.0, 0.0, 0.019))
                 @ Matrix.Rotation(ang, 4, "Z")
                 @ Matrix.Translation((0.0, -(L_brass + L_steel * 0.5), 0.0))
                 @ Matrix.Rotation(math.radians(90), 4, "X"))
        bmesh.ops.create_cone(bm_tips, cap_ends=True, segments=12, radius1=0.0015, radius2=0.010, depth=L_steel, matrix=m_tip)

    m_arc = Matrix.Translation((0.0, -0.34, 0.022)) @ Matrix.Rotation(math.radians(90), 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.008, radius2=0.008, depth=0.24, matrix=m_arc)

    body = make_mesh(f"{name}_Brass", bm, mat_brass, col, smooth=True, angle_deg=35.0)
    body.parent = root
    tips = make_mesh(f"{name}_SteelTips", bm_tips, mat_steel, col, smooth=True, angle_deg=35.0)
    tips.parent = root
    return root


def build_brass_ruler(name, col, mat_brass, mat_ink, length=1.85, width=0.14):
    """Slender chamfered brushed-brass cartographer's straightedge with subtle dark tick marks."""
    root = bpy.data.objects.new(f"{name}_Root", None)
    link_obj(root, col)

    bm = bmesh.new()
    bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, 0.012)) @ Matrix.Diagonal((length, width, 0.024, 1.0)),
    )
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.004, segments=2, affect="EDGES")
    body = make_mesh(f"{name}_Body", bm, mat_brass, col, smooth=True, angle_deg=35.0)
    body.parent = root

    # Crisp dark espresso tick grooves along the upper edge
    bm_t = bmesh.new()
    n_ticks = 25
    for i in range(n_ticks):
        tx = lerp(-length * 0.44, length * 0.44, i / (n_ticks - 1))
        t_len = 0.042 if i % 4 == 0 else 0.024
        bmesh.ops.create_cube(
            bm_t, size=1.0,
            matrix=Matrix.Translation((tx, width * 0.5 - t_len * 0.5 - 0.006, 0.0245))
            @ Matrix.Diagonal((0.0045, t_len, 0.003, 1.0)),
        )
    ticks = make_mesh(f"{name}_Ticks", bm_t, mat_ink, col, smooth=False)
    ticks.parent = root
    return root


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
# SCENE 1: beat01_hook_map_fan.mp4 (3.0s / 72 frames @ 24fps)
# ===========================================================================
def run_beat01(samples=20, preview_only=False):
    t0 = time.time()
    num_frames = 72
    scene = configure_base_eevee(samples=samples, exposure=-0.06, world_strength=0.60)
    col = bpy.data.collections.new("EP02_Beat01_Hook_MapFan")
    scene.collection.children.link(col)

    astro_master, rete = setup_open_astrolabe(col, visible=True)

    # Warm sunlit archival parchment flat-lay ground (#EFE4CE -> #E0D0B4 so crisp pastel maps & shadows pop!)
    mat_desk = make_desk_material("Mat_Hook_Parchment", col_a="#EFE4CE", col_b="#E1D2B6")
    mat_edge = make_paper_edge_material("#E3D9C4")

    m_kauai, sz_kauai = make_poster_material("Mat_Map_Kauai", MAPS["kauai_lilac"], emit_lift=0.0)
    m_ibiza, sz_ibiza = make_poster_material("Mat_Map_Ibiza", MAPS["ibiza_moss"], emit_lift=0.0)
    m_maui,  sz_maui  = make_poster_material("Mat_Map_Maui",  MAPS["maui_rosewood"], emit_lift=0.0)
    print(f"[Beat01 Maps] Kauai={sz_kauai} Ibiza={sz_ibiza} Maui={sz_maui}")

    bm_desk = bmesh.new()
    bmesh.ops.create_grid(bm_desk, x_segments=4, y_segments=4, size=24.0)
    desk = make_mesh("Beat01_Parchment_Desk", bm_desk, mat_desk, col, smooth=False)
    desk.location = (0.0, 0.0, 0.0)

    # 3 Thick Tactile Unframed Archival Prints (EXACT 4:5 aspect ratio: 1.62 x 2.025)
    CARD_W = 1.62
    CARD_T = 0.022
    card_kauai, _ = build_archival_poster("Card_Kauai", CARD_W, sz_kauai, CARD_T, m_kauai, mat_edge, col)
    card_ibiza, _ = build_archival_poster("Card_Ibiza", CARD_W, sz_ibiza, CARD_T, m_ibiza, mat_edge, col)
    card_maui,  _ = build_archival_poster("Card_Maui",  CARD_W, sz_maui,  CARD_T, m_maui,  mat_edge, col)

    # Sunlit Studio Lighting (crisp soft directional sunlight casting tactile card & brass shadows!)
    sun    = bpy.data.objects["Sun_Warm_Key"]
    fill   = bpy.data.objects["Area_Warm_Fill"]
    rim    = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    sun.data.energy = 3.35
    sun.data.angle = math.radians(2.6)
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(36.0), math.radians(-26.0), math.radians(-22.0))

    fill.data.energy = 125.0
    fill.data.use_shadow = False
    fill.location = (-3.6, -2.5, 4.5)

    rim.data.energy = 215.0
    rim.data.use_shadow = False
    rim.location = (3.4, 2.8, 3.8)

    bounce.data.energy = 45.0
    bounce.data.use_shadow = False

    # Animation Choreography (Frames 1..72):
    # - Frames 1..28: 3 prints snap/fan cleanly outward from a kinetic stack into a lush 9:16 diagonal-fan spread
    #   with snappy overshoot easing (ease_out_back) and tactile micro-lift in Z!
    # - Frames 1..72: Gleaming champagne-brass Astrolabe bezel & Rete sweeps swiftly overhead spinning 48°!
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = num_frames

    # Start stacked slightly pre-fanned on Frame 1 (immediate hook energy!) -> Bold 9:16 spread!
    kauai_s, kauai_e = Vector((-0.14,  0.16, 0.002)), Vector((-0.56,  1.06, 0.002))
    ibiza_s, ibiza_e = Vector(( 0.14,  0.00, 0.030)), Vector(( 0.54,  0.02, 0.032))
    maui_s,  maui_e  = Vector((-0.08, -0.16, 0.058)), Vector((-0.34, -1.04, 0.064))

    kauai_rz_s, kauai_rz_e = math.radians(4.5),  math.radians(12.5)
    ibiza_rz_s, ibiza_rz_e = math.radians(-4.5), math.radians(-10.5)
    maui_rz_s,  maui_rz_e  = math.radians(2.5),  math.radians(7.0)

    for f in range(1, num_frames + 1):
        # Snappy fan-out on F1..F28 with crisp eased overshoot + micro settle drift F28..F72
        u_fan = clamp01((f - 1.0) / 27.0)
        e_fan = ease_out_back(u_fan, overshoot=1.35)
        u_all = (f - 1.0) / (num_frames - 1.0)
        drift = smootherstep(clamp01((f - 28.0) / 44.0))

        # Slight paper air-lift arc during the snappy fan motion
        lift = math.sin(math.pi * ease_out_cubic(u_fan))

        # Card 1: Kauaʻi Lilac (Upper-Left)
        pk = kauai_s.lerp(kauai_e, e_fan) + Vector((-0.04 * drift, 0.05 * drift, 0.045 * lift))
        card_kauai.location = pk
        card_kauai.rotation_euler = (
            math.radians(-2.5 * lift),
            math.radians(3.0 * lift),
            lerp(kauai_rz_s, kauai_rz_e, e_fan) + math.radians(1.2 * drift),
        )
        card_kauai.keyframe_insert("location", frame=f)
        card_kauai.keyframe_insert("rotation_euler", frame=f)

        # Card 2: Ibiza Moss (Mid-Right)
        pi = ibiza_s.lerp(ibiza_e, e_fan) + Vector((0.05 * drift, 0.01 * drift, 0.065 * lift))
        card_ibiza.location = pi
        card_ibiza.rotation_euler = (
            math.radians(2.0 * lift),
            math.radians(-3.5 * lift),
            lerp(ibiza_rz_s, ibiza_rz_e, e_fan) - math.radians(1.0 * drift),
        )
        card_ibiza.keyframe_insert("location", frame=f)
        card_ibiza.keyframe_insert("rotation_euler", frame=f)

        # Card 3: Maui Rosewood (Lower-Left/Center Hero)
        pm = maui_s.lerp(maui_e, e_fan) + Vector((-0.03 * drift, -0.05 * drift, 0.085 * lift))
        card_maui.location = pm
        card_maui.rotation_euler = (
            math.radians(3.2 * lift),
            math.radians(2.2 * lift),
            lerp(maui_rz_s, maui_rz_e, e_fan) + math.radians(0.8 * drift),
        )
        card_maui.keyframe_insert("location", frame=f)
        card_maui.keyframe_insert("rotation_euler", frame=f)

        # Gleaming Champagne-Brass Astrolabe Bezel & Rete sweeping swiftly overhead + spinning 48°!
        # Sized sleekly (0.64) and sweeping cleanly across center so zero edge clipping & all 3 titles shine!
        t_sw = ease_out_cubic(u_all * 0.65 + smootherstep(u_all) * 0.35)
        astro_pts = [
            Vector((-0.78,  0.86, 0.62)),
            Vector((-0.24,  0.34, 0.44)),
            Vector(( 0.14,  0.02, 0.40)),
            Vector(( 0.34, -0.24, 0.48)),
        ]
        astro_master.location = catmull_rom(astro_pts, t_sw)
        astro_master.rotation_euler = (
            math.radians(lerp(9.0, -4.5, t_sw)),
            math.radians(lerp(-10.0, 5.5, t_sw)),
            math.radians(lerp(-8.0, 6.0, t_sw)),
        )
        astro_master.scale = (0.64, 0.64, 0.64)
        astro_master.keyframe_insert("location", frame=f)
        astro_master.keyframe_insert("rotation_euler", frame=f)
        astro_master.keyframe_insert("scale", frame=f)

        # Crisp 48° clockwise Rete spin!
        rete.rotation_euler = (0.0, 0.0, math.radians(lerp(22.0, -26.0, t_sw)))
        rete.keyframe_insert("rotation_euler", frame=f)

        # Subtle warm sunlight shimmer across brass bevels
        sun.rotation_euler = (
            math.radians(lerp(38.0, 31.0, u_all)),
            math.radians(lerp(-28.0, -20.0, u_all)),
            math.radians(lerp(-24.0, -15.0, u_all)),
        )
        sun.keyframe_insert("rotation_euler", frame=f)

        # Dynamic Overhead Camera (snappy pull-out as cards fan, keeping all 3 maps huge & crisp in 9:16!)
        t_cam = ease_out_cubic(u_all)
        cam_loc = vlerp(Vector((-0.24, -1.05, 5.15)), Vector((0.08, -0.62, 6.05)), t_cam)
        cam_tgt = vlerp(Vector((-0.05,  0.04, 0.06)), Vector((0.00,  0.02, 0.04)), t_cam)
        aim_camera(cam, cam_loc, cam_tgt, lerp(48.5, 45.5, t_cam))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    if preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        pf = 34
        scene.frame_set(pf)
        out_p = os.path.join(PREVIEW_DIR, f"preview_beat01_f{pf:03d}.png")
        scene.render.filepath = out_p
        tp = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[Preview Beat01] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
        return out_p

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat01")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    mp4_path   = os.path.join(OUT_DIR, "beat01_hook_map_fan.mp4")
    sheet_path = os.path.join(OUT_DIR, "beat01_hook_contact_sheet.png")
    encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, [1, 18, 38, 72])
    print(f"[DONE Beat01] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={time.time()-t0:.1f}s")
    return mp4_path


# ===========================================================================
# SCENE 2: beat03_golden_age_maps_glide.mp4 (9.5s / 228 frames @ 24fps)
# ===========================================================================
def run_beat03(samples=20, preview_only=False):
    t0 = time.time()
    num_frames = 228
    scene = configure_base_eevee(samples=samples, exposure=-0.06, world_strength=0.60)
    col = bpy.data.collections.new("EP02_Beat03_GoldenAge_MapsGlide")
    scene.collection.children.link(col)

    astro_master, rete = setup_open_astrolabe(col, visible=True)

    mat_desk  = make_desk_material("Mat_Cartographer_Desk", col_a="#EFE4CE", col_b="#DFD0B4")
    mat_edge  = make_paper_edge_material("#E3D9C4")
    mat_steel = make_steel_material()
    mat_brass = bpy.data.materials["Mat_Champagne_Brass"]
    mat_ink   = bpy.data.materials.get("Mat_Espresso_Ink") or make_paper_edge_material("#2E2421")

    m_ibiza,  sz_ibiza  = make_poster_material("Mat_Map_Ibiza",  MAPS["ibiza_moss"],     emit_lift=0.0)
    m_maui,   sz_maui   = make_poster_material("Mat_Map_Maui",   MAPS["maui_rosewood"],  emit_lift=0.0)
    m_kauai,  sz_kauai  = make_poster_material("Mat_Map_Kauai",  MAPS["kauai_lilac"],    emit_lift=0.0)
    m_hawaii, sz_hawaii = make_poster_material("Mat_Map_Hawaii", MAPS["hawaii_coastal"], emit_lift=0.0)
    print(f"[Beat03 Maps] Ibiza={sz_ibiza} Maui={sz_maui} Kauai={sz_kauai} Hawaii={sz_hawaii}")

    # Wide sunlit drafting desk
    bm_desk = bmesh.new()
    bmesh.ops.create_grid(bm_desk, x_segments=6, y_segments=6, size=36.0)
    desk = make_mesh("Beat03_Drafting_Desk", bm_desk, mat_desk, col, smooth=False)
    desk.location = (0.0, 0.0, 0.0)

    # 4 Canonical Pathfindr Maps arranged organically at tasteful slight angles along the 9:16 glide path
    # Exact 4:5 aspect ratio: 1.72 x 2.15 — spaced tightly enough horizontally so full titles & islands stay IN FRAME!
    MAP_W = 1.72
    MAP_T = 0.022
    map_ibiza,  _ = build_archival_poster("Desk_Map_Ibiza",  MAP_W, sz_ibiza,  MAP_T, m_ibiza,  mat_edge, col)
    map_maui,   _ = build_archival_poster("Desk_Map_Maui",   MAP_W, sz_maui,   MAP_T, m_maui,   mat_edge, col)
    map_kauai,  _ = build_archival_poster("Desk_Map_Kauai",  MAP_W, sz_kauai,  MAP_T, m_kauai,  mat_edge, col)
    map_hawaii, _ = build_archival_poster("Desk_Map_Hawaii", MAP_W, sz_hawaii, MAP_T, m_hawaii, mat_edge, col)

    map_ibiza.location        = (-0.56, -2.55, 0.002)
    map_ibiza.rotation_euler  = (0.0, 0.0, math.radians(7.0))

    map_maui.location         = ( 0.60, -0.78, 0.022)
    map_maui.rotation_euler   = (0.0, 0.0, math.radians(-6.0))

    map_kauai.location        = (-0.54,  1.04, 0.042)
    map_kauai.rotation_euler  = (0.0, 0.0, math.radians(5.5))

    map_hawaii.location       = ( 0.56,  2.76, 0.022)
    map_hawaii.rotation_euler = (0.0, 0.0, math.radians(-5.0))

    # Brushed-brass drafting dividers & slender brass straightedge tucked right in the sunlit editorial margins!
    div1 = build_drafting_divider("Prop_Divider_South", col, mat_brass, mat_steel, spread_deg=15.0)
    div1.location = (0.98, -2.42, 0.002)
    div1.rotation_euler = (0.0, 0.0, math.radians(26.0))
    div1.scale = (1.05, 1.05, 1.05)

    div2 = build_drafting_divider("Prop_Divider_Mid", col, mat_brass, mat_steel, spread_deg=13.5)
    div2.location = (-0.98, -0.58, 0.002)
    div2.rotation_euler = (0.0, 0.0, math.radians(-42.0))
    div2.scale = (1.02, 1.02, 1.02)

    div3 = build_drafting_divider("Prop_Divider_North", col, mat_brass, mat_steel, spread_deg=12.0)
    div3.location = (-0.96, 2.74, 0.002)
    div3.rotation_euler = (0.0, 0.0, math.radians(-140.0))
    div3.scale = (1.05, 1.05, 1.05)

    ruler = build_brass_ruler("Prop_Brass_Ruler", col, mat_brass, mat_ink, length=1.75, width=0.13)
    ruler.location = (1.02, 1.02, 0.002)
    ruler.rotation_euler = (0.0, 0.0, math.radians(82.0))

    # Sunlit Warm Morning Lighting (soft linen & floating brass filigree shadows!)
    sun    = bpy.data.objects["Sun_Warm_Key"]
    fill   = bpy.data.objects["Area_Warm_Fill"]
    rim    = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    sun.data.energy = 3.35
    sun.data.angle = math.radians(2.8)
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(35.0), math.radians(-27.0), math.radians(-20.0))

    fill.data.energy = 130.0
    fill.data.use_shadow = False
    fill.location = (-4.0, 0.0, 5.0)

    rim.data.energy = 225.0
    rim.data.use_shadow = False
    rim.location = (4.2, 2.0, 4.5)

    bounce.data.energy = 50.0
    bounce.data.use_shadow = False

    # Animation Choreography (228 frames = 9.5s @ 24fps):
    # Lush sunlit 3/4-to-overhead camera glide sweeping gracefully across all 4 maps while the
    # champagne-brass precision Astrolabe (refined pocket scale 0.48!) glides smoothly along casting its filigree shadow!
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = num_frames

    cam_loc_pts = [
        Vector((-0.38, -5.45, 3.85)),  # F001: Warm 3/4 approach gazing across Ibiza Moss + Maui Rosewood + divider
        Vector(( 0.24, -3.15, 4.65)),  # F076: Rising gracefully over Maui Rosewood + Ibiza + mid divider
        Vector((-0.20, -0.45, 5.15)),  # F152: High 3/4 sweep across Kauaʻi Lilac + Maui + brass straightedge
        Vector(( 0.16,  1.88, 5.55)),  # F228: Lush near-overhead finale revealing Hawaiʻi Coastal + Kauaʻi + divider!
    ]
    cam_tgt_pts = [
        Vector((-0.14, -2.18, 0.06)),
        Vector(( 0.16, -0.68, 0.06)),
        Vector((-0.14,  0.96, 0.06)),
        Vector(( 0.14,  2.52, 0.04)),
    ]
    astro_pts = [
        Vector((-0.22, -1.96, 0.36)),
        Vector(( 0.24, -0.52, 0.38)),
        Vector((-0.22,  0.98, 0.40)),
        Vector(( 0.18,  2.40, 0.42)),
    ]

    for f in range(1, num_frames + 1):
        u = (f - 1.0) / (num_frames - 1.0)
        s = u * 0.72 + smootherstep(u) * 0.28

        # Astrolabe glide at refined tabletop scale (0.48) so EVERY map title & island shines clearly around & through it!
        astro_master.location = catmull_rom(astro_pts, s)
        astro_master.rotation_euler = (
            math.radians(3.5 * math.sin(s * math.pi * 2.0)),
            math.radians(-4.2 * math.cos(s * math.pi * 1.5)),
            math.radians(lerp(-10.0, 12.0, s)),
        )
        astro_master.scale = (0.48, 0.48, 0.48)
        astro_master.keyframe_insert("location", frame=f)
        astro_master.keyframe_insert("rotation_euler", frame=f)
        astro_master.keyframe_insert("scale", frame=f)

        rete.rotation_euler = (0.0, 0.0, math.radians(lerp(20.0, -72.0, s)))
        rete.keyframe_insert("rotation_euler", frame=f)

        sun.rotation_euler = (
            math.radians(lerp(37.0, 31.0, s)),
            math.radians(lerp(-29.0, -21.0, s)),
            math.radians(lerp(-22.0, -14.0, s)),
        )
        sun.keyframe_insert("rotation_euler", frame=f)

        cam_loc = catmull_rom(cam_loc_pts, s)
        cam_tgt = catmull_rom(cam_tgt_pts, s)
        aim_camera(cam, cam_loc, cam_tgt, lerp(44.5, 42.5, s))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    if preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        pf = 114
        scene.frame_set(pf)
        out_p = os.path.join(PREVIEW_DIR, f"preview_beat03_f{pf:03d}.png")
        scene.render.filepath = out_p
        tp = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[Preview Beat03] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
        return out_p

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat03")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    mp4_path   = os.path.join(OUT_DIR, "beat03_golden_age_maps_glide.mp4")
    sheet_path = os.path.join(OUT_DIR, "beat03_maps_contact_sheet.png")
    encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, [1, 76, 152, 228])
    print(f"[DONE Beat03] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={time.time()-t0:.1f}s")
    return mp4_path


# ===========================================================================
# SCENE 3: beat05_gallery_wall_sweep.mp4 (6.5s / 156 frames @ 24fps)
# ===========================================================================
def build_botanical_window_gobo(col, sun_ray_dir, dist_back=3.2):
    """Off-camera physical window-mullion + delicate eucalyptus/olive leaf shadow caster
    placed EXACTLY backward along `sun_ray_dir` from target wall coordinates so soft dappled
    window sunlight & botanical shadows land reliably across the sunlit gallery plaster!"""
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

    # Upper dappled eucalyptus fronds gracing the warm plaster above & gently kissing top corners of frames
    add_branch(-1.1,  1.68, 2.2, -16.0, 6)
    add_branch( 1.2,  1.78, 2.3, -14.0, 6)
    add_branch( 3.5,  1.72, 2.2, -17.0, 6)
    add_branch( 5.8,  1.76, 2.1, -13.0, 6)

    # Lower botanical whisper along the plaster below the gallery frames
    add_branch(-0.8, -1.52, 2.1,  14.0, 5)
    add_branch( 1.8, -1.58, 2.2,  12.0, 5)
    add_branch( 4.3, -1.54, 2.1,  15.0, 5)
    add_branch( 6.4, -1.62, 1.9,  12.0, 5)

    # Subtle diagonal sunlit window mullion bar high above the gallery row
    bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation(Vector((3.4, 0.0, 2.08)) + offset) @ Matrix.Diagonal((14.0, 0.08, 0.16, 1.0)),
    )

    gobo_obj = make_mesh("Gallery_Botanical_Gobo", bm, mat_gobo, col, smooth=False)
    gobo_obj.parent = root
    gobo_obj.visible_camera = False
    return root


def run_beat05(samples=20, preview_only=False):
    t0 = time.time()
    num_frames = 156
    scene = configure_base_eevee(samples=samples, exposure=-0.02, world_strength=0.58)
    col = bpy.data.collections.new("EP02_Beat05_GalleryWall_Sweep")
    scene.collection.children.link(col)

    # Hide Astrolabe in Beat 05 (this is the sunlit gallery wall sweep!)
    setup_open_astrolabe(col, visible=False)

    mat_plaster = make_plaster_wall_material()
    mat_oak     = make_champagne_oak_material()
    mat_edge    = make_paper_edge_material("#EFE7D9")
    mat_board   = make_mat_board_material()

    # Load 4 canonical maps for the gallery row (exact 4:5 aspect ratio verified!)
    m_maui,    sz_maui    = make_poster_material("Mat_Gal_Maui",    MAPS["maui_rosewood"],  emit_lift=0.0)
    m_kauai,   sz_kauai   = make_poster_material("Mat_Gal_Kauai",   MAPS["kauai_lilac"],    emit_lift=0.0)
    m_ibiza,   sz_ibiza   = make_poster_material("Mat_Gal_Ibiza",   MAPS["ibiza_moss"],     emit_lift=0.0)
    # Subtle luminous lift (0.14) on Map of the Heavens so suspended gold & deep petrol-teal gleam richly!
    m_heavens, sz_heavens = make_poster_material("Mat_Gal_Heavens", MAPS["heavens_ahsoka"], emit_lift=0.14)
    print(f"[Beat05 Maps] Maui={sz_maui} Kauai={sz_kauai} Ibiza={sz_ibiza} Heavens={sz_heavens}")

    # 1. Sunlit Architectural Warm-Cream Plaster Gallery Wall (y = 0, facing -Y)
    bm_wall = bmesh.new()
    bmesh.ops.create_grid(bm_wall, x_segments=8, y_segments=4, size=18.0)
    wall = make_mesh("Gallery_Plaster_Wall", bm_wall, mat_plaster, col, smooth=False)
    wall.location = (3.4, 0.0, 0.2)
    wall.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    # Subtle architectural champagne-oak gallery picture ledge / wainscoting far below (z = -2.05)
    bm_rail = bmesh.new()
    bmesh.ops.create_cube(
        bm_rail, size=1.0,
        matrix=Matrix.Translation((3.4, -0.055, -2.08)) @ Matrix.Diagonal((26.0, 0.11, 0.09, 1.0)),
    )
    bmesh.ops.bevel(bm_rail, geom=list(bm_rail.edges), offset=0.008, segments=2, affect="EDGES")
    make_mesh("Gallery_Oak_Wainscot_Rail", bm_rail, mat_oak, col, smooth=True, angle_deg=35.0)

    # 2. Four Slim Champagne-Oak Museum-Framed Canonical Pathfindr Prints at Gallery Eye-Level (z = 0.0)
    FRAME_SPECS = [
        ("Gal_01_Maui",    0.00, m_maui,    sz_maui),
        ("Gal_02_Kauai",   2.28, m_kauai,   sz_kauai),
        ("Gal_03_Ibiza",   4.56, m_ibiza,   sz_ibiza),
        ("Gal_04_Heavens", 6.84, m_heavens, sz_heavens),
    ]
    for fname, fx, fmat, fsz in FRAME_SPECS:
        fr_root, _ = build_archival_poster(
            fname,
            width=1.60,
            img_size=fsz,
            thickness=0.012,
            mat_front=fmat,
            mat_edge=mat_edge,
            col=col,
            with_frame=True,
            mat_frame=mat_oak,
            mat_backing=mat_board,
            gap=0.042,
            frame_w=0.054,
            frame_h=0.088,
        )
        fr_root.location = (fx, -0.004, 0.0)
        fr_root.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    # 3. Sunlit Gallery Lighting (Warm angled window sun casting crisp frame shadows + soft dappled leaf play!)
    sun    = bpy.data.objects["Sun_Warm_Key"]
    fill   = bpy.data.objects["Area_Warm_Fill"]
    rim    = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    sun.data.energy = 3.55
    sun.data.angle = math.radians(5.2)  # Dreamy natural window-sunlight soft penumbra!
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(68.0), math.radians(-10.0), math.radians(-26.0))
    # Compute exact unit ray direction of Sun_Warm_Key so botanical gobo lands DEAD-ON the plaster wall!
    sun_ray_dir = (sun.rotation_euler.to_matrix() @ Vector((0.0, 0.0, -1.0))).normalized()

    # 4. Off-Camera Sunlit Botanical Window Shadow Gobo (mathematically aligned along sun_ray_dir!)
    gobo_root = build_botanical_window_gobo(col, sun_ray_dir, dist_back=3.2)

    # Soft diffused gallery skylight fill (balanced lower than sun so dappled sunlight reads clearly!)
    fill.data.energy = 165.0
    fill.data.use_shadow = False
    fill.data.size = 6.0
    fill.location = (3.6, -6.2, 2.8)
    fill.rotation_euler = (math.radians(66.0), 0.0, 0.0)

    rim.data.energy = 120.0
    rim.data.use_shadow = False
    rim.data.size = 5.5
    rim.location = (7.2, -5.0, -1.6)
    rim.rotation_euler = (math.radians(108.0), 0.0, math.radians(12.0))

    bounce.data.energy = 65.0
    bounce.data.use_shadow = False
    bounce.location = (-1.5, -5.2, 0.8)
    bounce.rotation_euler = (math.radians(82.0), 0.0, math.radians(-20.0))

    # 5. Camera Choreography (156 frames = 6.5s @ 24fps):
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = num_frames

    for f in range(1, num_frames + 1):
        u = (f - 1.0) / (num_frames - 1.0)

        # Gentle botanical breeze sway on off-camera leaf gobo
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

        if f <= 114:
            t_a = (f - 1.0) / 113.0
            s_a = t_a * 0.78 + smootherstep(t_a) * 0.22
            tgt_x = lerp(-0.08, 6.62, s_a)
            lead_x = lerp(-0.92, -0.42, smootherstep(t_a))
            cam_x = tgt_x + lead_x
            cam_y = lerp(-5.78, -5.58, smootherstep(t_a))
            cam_z = lerp(-0.08,  0.02, smootherstep(t_a))
            tgt_z = 0.00
            lens  = lerp(46.0, 47.0, smootherstep(t_a))
        else:
            t_b = smootherstep((f - 114.0) / 42.0)
            tgt_x = lerp(6.62, 6.84, t_b)
            lead_x = lerp(-0.42, 0.00, t_b)
            cam_x = tgt_x + lead_x
            cam_y = lerp(-5.58, -4.68, t_b)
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
        for pf in (48, 156):
            scene.frame_set(pf)
            out_p = os.path.join(PREVIEW_DIR, f"preview_beat05_f{pf:03d}.png")
            scene.render.filepath = out_p
            tp = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[Preview Beat05] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
            out_paths.append(out_p)
        return out_paths

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat05")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    mp4_path   = os.path.join(OUT_DIR, "beat05_gallery_wall_sweep.mp4")
    sheet_path = os.path.join(OUT_DIR, "beat05_gallery_contact_sheet.png")
    encode_mp4_and_sheet(frames_dir, num_frames, mp4_path, sheet_path, [1, 52, 104, 156])
    print(f"[DONE Beat05] {num_frames}f ({num_frames/FPS:.1f}s) -> {mp4_path} | render={dt_ren:.1f}s ({dt_ren/num_frames:.2f}s/f) total={time.time()-t0:.1f}s")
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
    p.add_argument("--scenes", nargs="+", default=["beat01", "beat03", "beat05"],
                   choices=["beat01", "beat03", "beat05"])
    p.add_argument("--samples", type=int, default=20)
    return p.parse_args(argv)


def main():
    args = parse_args()
    t_all = time.time()
    runners = {
        "beat01": run_beat01,
        "beat03": run_beat03,
        "beat05": run_beat05,
    }
    for s in args.scenes:
        runners[s](samples=args.samples, preview_only=args.preview_only)
    print(f"[ALL DONE] scenes={args.scenes} preview={args.preview_only} elapsed={time.time()-t_all:.1f}s")


if __name__ == "__main__":
    main()
