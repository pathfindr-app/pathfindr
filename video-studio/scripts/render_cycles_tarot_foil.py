#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Photorealistic Blender 22k Gold-Foil Tarot & Archival Rose Macro Director
Renders 4 museum-grade shallow-DoF (f/2.2-f/2.8) macro motion clips (1080x1920 @ 24fps, 5.0s / 120 frames, H.264 yuv420p):
  1. cycles_tarot_front_macro_glide.mp4       — 5x7" 22k Gold-Foil Sky Globe Tarot Card macro glide
  2. cycles_tarot_back_magic_square_glide.mp4 — 5x7" 22k Gold-Foil Magic Square + Ephemeris macro glide
  3. cycles_tarot_dual_reveal.mp4             — Hero vertical 9:16 dual Front + Back 5x7" Tarot Cards glide & focus rack
  4. cycles_magic_square_rose_cardstock.mp4   — Archival Rose cotton-rag letterpress Magic Square & Natal Sky flat-lay glide

Outputs saved to: /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/library/tarot-foil/
Also generates 4-frame QA contact sheets: qa_cycles_<clip>.png

Supports both --engine CYCLES (Colab G4 OPTIX / local CPU) and --engine EEVEE (Blender 5.3 Raytraced EEVEE on Apple Metal GPU).
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
OUT_DIR = REPO_ROOT / "video-studio" / "library" / "tarot-foil"
MERCH_DIR = REPO_ROOT / "output" / "merch-mockups"

MAGIC_SQ_DIR = REPO_ROOT / "video-studio" / "library" / "magic-squares"

TEXTURES = {
    "front_albedo":     MERCH_DIR / "tarot-5x7-v1" / "tarot_5x7_v5_front_goldfoil.png",
    "front_mask":       MERCH_DIR / "tarot-5x7-v1" / "tarot_5x7_v5_front_FOIL_MASK.png",
    "back_albedo":      MERCH_DIR / "tarot-5x7-v1" / "tarot_5x7_v5_back_goldfoil.png",
    "back_mask":        MERCH_DIR / "tarot-5x7-v1" / "tarot_5x7_v5_back_FOIL_MASK.png",
    "leo_back_albedo":  MAGIC_SQ_DIR / "ms_02_leo_obsidian_gold_tarot_back.png",
    "leo_back_mask":    MAGIC_SQ_DIR / "ms_02_leo_obsidian_gold_FOIL_MASK.png",
    "rose_virgo_back":  MAGIC_SQ_DIR / "ms_01_virgo_archival_rose_tarot_back.png",
    "rose_square":      MERCH_DIR / "arcane-natal-v2" / "preview_front_magic_square_pink.png",
    "rose_sky":         MERCH_DIR / "arcane-natal-v6" / "preview_back_v6_pink.png",
}

INCH = 0.0254
TAROT_W = 5.0 * INCH          # 0.1270 m
TAROT_H = 7.0 * INCH          # 0.1778 m
TAROT_T = 0.044 * INCH        # 0.001118 m (~1.12mm heavy luxury gilded cotton-rag tarot slab)
TAROT_R = 0.18 * INCH         # 0.004572 m rounded corners

ROSE_H = 7.0 * INCH           # 0.1778 m
ROSE_SQ_W = ROSE_H * (1600.0 / 1880.0)   # 0.15132 m (exact native aspect ratio)
ROSE_SKY_W = ROSE_H * (2600.0 / 3220.0)  # 0.14357 m (exact native aspect ratio)
ROSE_T = 0.036 * INCH         # 0.000914 m (450gsm museum letterpress cotton-rag)
ROSE_R = 0.040 * INCH         # 0.001016 m (crisp fine-art corner radius)


SHOTS = {
    "tarot_front": {
        "mp4": "cycles_tarot_front_macro_glide.mp4",
        "qa":  "qa_cycles_tarot_front_macro_glide.png",
    },
    "tarot_back": {
        "mp4": "cycles_tarot_back_magic_square_glide.mp4",
        "qa":  "qa_cycles_tarot_back_magic_square_glide.png",
    },
    "tarot_dual": {
        "mp4": "cycles_tarot_dual_reveal.mp4",
        "qa":  "qa_cycles_tarot_dual_reveal.png",
    },
    "rose_cardstock": {
        "mp4": "cycles_magic_square_rose_cardstock.mp4",
        "qa":  "qa_cycles_magic_square_rose_cardstock.png",
    },
}


def find_ffmpeg():
    for cand in ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg", "ffmpeg"]:
        if cand == "ffmpeg" or Path(cand).exists():
            return cand
    return "ffmpeg"


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def configure_render_engine(scene, engine="EEVEE", width=1080, height=1920, samples=64, fps=24, frames=120, device_pref="AUTO"):
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.frame_start = 1
    scene.frame_end = frames
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    scene.render.image_settings.compression = 15

    # AgX color management for museum-grade highlight rolloff on metallic 22k gold
    scene.view_settings.view_transform = "AgX"
    for look_name in ("AgX - Medium High Contrast", "AgX - High Contrast", "None"):
        try:
            scene.view_settings.look = look_name
            break
        except Exception:
            pass
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0

    if engine.upper() == "EEVEE":
        scene.render.engine = "BLENDER_EEVEE"
        ee = scene.eevee
        ee.taa_render_samples = samples
        # Blender 5.3 EEVEE: analytical GGX Area-Light metallic reflections, creamy optical bokeh & soft shadows
        for attr, val in [
            ("use_raytracing", False),
            ("use_shadows", True),
            ("use_shadow_jitter_viewport", False),
            ("shadow_ray_count", 1),
            ("shadow_step_count", 4),
            ("shadow_resolution_scale", 0.75),
            ("use_bokeh_jittered", False),
            ("bokeh_max_size", 56.0),
            ("bokeh_overblur", 6.0),
            ("use_gtao", True),
            ("gtao_distance", 0.025),
        ]:
            if hasattr(ee, attr):
                try:
                    setattr(ee, attr, val)
                except Exception:
                    pass
        print(f"[Render] Blender 5.3 EEVEE enabled ({samples} TAA samples, creamy optical bokeh & soft shadows)", flush=True)
    else:
        scene.render.engine = "CYCLES"
        c = scene.cycles
        c.samples = samples
        c.use_adaptive_sampling = True
        c.adaptive_threshold = 0.025
        c.adaptive_min_samples = max(12, samples // 4)
        c.use_denoising = True
        try:
            c.denoiser = "OPENIMAGEDENOISE"
            c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
            c.denoising_prefilter = "ACCURATE"
        except Exception:
            pass
        c.max_bounces = 6
        c.diffuse_bounces = 3
        c.glossy_bounces = 4
        c.transmission_bounces = 2
        c.volume_bounces = 0
        c.transparent_max_bounces = 4
        c.sample_clamp_direct = 10.0
        c.sample_clamp_indirect = 5.0
        c.use_light_tree = True

        prefs = bpy.context.preferences.addons["cycles"].preferences
        if hasattr(prefs, "kernel_optimization_level"):
            prefs.kernel_optimization_level = "OFF"
        if hasattr(prefs, "metalrt") and sys.platform == "darwin":
            prefs.metalrt = "OFF"

        backend_order = []
        if device_pref and device_pref.upper() == "CPU":
            backend_order = []
        elif device_pref and device_pref.upper() != "AUTO":
            backend_order = [device_pref.upper()]
        elif sys.platform == "darwin":
            backend_order = ["METAL"]
        else:
            backend_order = ["OPTIX", "CUDA", "HIP"]

        activated = False
        for backend in backend_order:
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpu_found = False
                for d in prefs.devices:
                    if d.type == backend:
                        d.use = True
                        gpu_found = True
                        print(f"[Cycles] Enabled {backend} GPU device: {d.name}", flush=True)
                    else:
                        d.use = False
                if gpu_found:
                    c.device = "GPU"
                    activated = True
                    break
            except Exception as e:
                print(f"[Cycles] Backend {backend} unavailable: {e}", flush=True)

        if not activated:
            c.device = "CPU"
            print("[Cycles] Using CPU rendering", flush=True)


def add_subtle_glare_compositor(scene, threshold=1.15, strength=0.18, size=0.62):
    """Add delicate optical bloom strictly on bright 22k metallic gold specular glints."""
    scene.render.use_compositing = True
    ng = bpy.data.node_groups.new("Tarot_Optical_Bloom", "CompositorNodeTree")
    scene.compositing_node_group = ng
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = ng.nodes.new("CompositorNodeRLayers")
    gl = ng.nodes.new("CompositorNodeGlare")
    for inp in gl.inputs:
        if inp.name == "Type":
            inp.default_value = "Fog Glow"
        elif inp.name == "Quality":
            inp.default_value = "Medium"
        elif inp.name == "Threshold":
            inp.default_value = threshold
        elif inp.name == "Strength":
            inp.default_value = strength
        elif inp.name == "Size":
            inp.default_value = size
    go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], gl.inputs[0])
    ng.links.new(gl.outputs[0], go.inputs[0])


def load_image(path: Path, colorspace="sRGB"):
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    try:
        img.pack()
    except Exception:
        pass
    return img


def ensure_nodes(datablock):
    if not getattr(datablock, "use_nodes", True):
        datablock.use_nodes = True
    return datablock.node_tree


def build_card_mesh(name, width, height, thickness, corner_radius, bevel_width=0.00032, bevel_segs=5, corner_segs=22):
    """Build an exact physically scaled rounded-rectangle cardstock mesh with clean beveled edges and planar UV."""
    bm = bmesh.new()
    hw = width * 0.5
    hh = height * 0.5
    r = min(corner_radius, hw * 0.45, hh * 0.45)

    corners = [
        (hw - r,  hh - r, 0.0,            math.pi * 0.5),
        (-hw + r, hh - r, math.pi * 0.5,  math.pi),
        (-hw + r, -hh + r, math.pi,       math.pi * 1.5),
        (hw - r,  -hh + r, math.pi * 1.5, math.pi * 2.0),
    ]

    bot_verts = []
    for cx, cy, a0, a1 in corners:
        for i in range(corner_segs):
            t = i / float(corner_segs)
            a = a0 + (a1 - a0) * t
            bot_verts.append(bm.verts.new((cx + r * math.cos(a), cy + r * math.sin(a), 0.0)))

    bot_face = bm.faces.new(bot_verts)
    bot_face.normal_update()
    if bot_face.normal.z > 0:
        bmesh.ops.reverse_faces(bm, faces=[bot_face])

    res = bmesh.ops.extrude_face_region(bm, geom=[bot_face])
    ext_verts = [e for e in res["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=ext_verts, vec=(0.0, 0.0, thickness))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    rim_edges = []
    for e in bm.edges:
        if len(e.link_faces) == 2:
            n0, n1 = e.link_faces[0].normal, e.link_faces[1].normal
            if (abs(n0.z) > 0.9 and abs(n1.z) < 0.2) or (abs(n1.z) > 0.9 and abs(n0.z) < 0.2):
                rim_edges.append(e)

    bmesh.ops.bevel(
        bm,
        geom=rim_edges,
        offset=min(bevel_width, thickness * 0.36),
        offset_type="OFFSET",
        segments=bevel_segs,
        profile=0.55,
        affect="EDGES",
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    # Tiny planar inset on top face to isolate flat normal from beveled side strip
    top_faces = [f for f in bm.faces if f.normal.z > 0.995]
    if top_faces:
        bmesh.ops.inset_individual(bm, faces=top_faces, thickness=0.00020, depth=0.0)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        if f.normal.z > 0.985:
            f.material_index = 0   # Top artwork face
            f.smooth = False
        elif f.normal.z < -0.985:
            f.material_index = 2   # Bottom card back
            f.smooth = False
        else:
            f.material_index = 1   # Gleaming beveled gilded / cotton edge
            f.smooth = True

        for loop in f.loops:
            co = loop.vert.co
            u = max(0.0, min(1.0, (co.x + hw) / width))
            v = max(0.0, min(1.0, (co.y + hh) / height))
            loop[uv_layer].uv = (u, v)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_gold_foil_material(name, albedo_path: Path, mask_path: Path):
    """
    Physically-based Hot-Stamped 22k Gold Foil on 400gsm Obsidian Cotton-Rag Cardstock.
    Ink-deep velvety obsidian matte rag (Specular 0.10, Roughness 0.91) vs gleaming liquid 22k gold foil
    (Metallic 0.99, Roughness 0.14..0.24, Anisotropic 0.45, physical deboss Bump)!
    """
    mat = bpy.data.materials.new(name)
    nt = ensure_nodes(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (1150, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (820, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-1100, 0)

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.location = (-760, 420)
    tex_alb.image = load_image(albedo_path, "sRGB")
    tex_alb.interpolation = "Cubic"
    tex_alb.extension = "EXTEND"
    nt.links.new(tex_coord.outputs["UV"], tex_alb.inputs["Vector"])

    tex_mask = nt.nodes.new("ShaderNodeTexImage")
    tex_mask.location = (-760, 80)
    tex_mask.image = load_image(mask_path, "Non-Color")
    tex_mask.interpolation = "Cubic"
    tex_mask.extension = "EXTEND"
    nt.links.new(tex_coord.outputs["UV"], tex_mask.inputs["Vector"])

    # Clean Foil Mask response: preserve fine constellation graticule lines while keeping cardstock strictly 0.0
    mask_clean = nt.nodes.new("ShaderNodeMapRange")
    mask_clean.location = (-460, 80)
    mask_clean.clamp = True
    mask_clean.inputs["From Min"].default_value = 0.04
    mask_clean.inputs["From Max"].default_value = 0.80
    mask_clean.inputs["To Min"].default_value = 0.0
    mask_clean.inputs["To Max"].default_value = 1.0
    nt.links.new(tex_mask.outputs["Color"], mask_clean.inputs["Value"])

    # Gentle gamma lift so thin star grid lines glow as real 22k gold foil
    mask_pow = nt.nodes.new("ShaderNodeMath")
    mask_pow.operation = "POWER"
    mask_pow.use_clamp = True
    mask_pow.location = (-250, 80)
    mask_pow.inputs[1].default_value = 0.68
    nt.links.new(mask_clean.outputs["Result"], mask_pow.inputs[0])

    # Multi-scale cotton-rag paper fiber texture (4 octaves = rich tactile tooth & 5x faster GPU shader!)
    paper_fine = nt.nodes.new("ShaderNodeTexNoise")
    paper_fine.location = (-760, -280)
    paper_fine.inputs["Scale"].default_value = 1550.0
    paper_fine.inputs["Detail"].default_value = 4.0
    paper_fine.inputs["Roughness"].default_value = 0.70
    nt.links.new(tex_coord.outputs["Object"], paper_fine.inputs["Vector"])

    paper_med = nt.nodes.new("ShaderNodeTexNoise")
    paper_med.location = (-760, -520)
    paper_med.inputs["Scale"].default_value = 360.0
    paper_med.inputs["Detail"].default_value = 3.0
    paper_med.inputs["Roughness"].default_value = 0.60
    nt.links.new(tex_coord.outputs["Object"], paper_med.inputs["Vector"])

    paper_mix = nt.nodes.new("ShaderNodeMix")
    paper_mix.data_type = "FLOAT"
    paper_mix.location = (-480, -380)
    paper_mix.inputs["Factor"].default_value = 0.35
    nt.links.new(paper_fine.outputs["Fac"], paper_mix.inputs["A"])
    nt.links.new(paper_med.outputs["Fac"], paper_mix.inputs["B"])

    # Directional brushed-foil micro-noise
    foil_map = nt.nodes.new("ShaderNodeMapping")
    foil_map.location = (-860, -760)
    foil_map.inputs["Scale"].default_value = (1.0, 9.0, 1.0)
    foil_map.inputs["Rotation"].default_value = (0.0, 0.0, 0.28)
    nt.links.new(tex_coord.outputs["Object"], foil_map.inputs["Vector"])

    foil_brush = nt.nodes.new("ShaderNodeTexNoise")
    foil_brush.location = (-640, -760)
    foil_brush.inputs["Scale"].default_value = 520.0
    foil_brush.inputs["Detail"].default_value = 4.0
    foil_brush.inputs["Roughness"].default_value = 0.58
    nt.links.new(foil_map.outputs["Vector"], foil_brush.inputs["Vector"])

    # BASE COLOR: ink-deep obsidian cotton-rag vs rich warm 22k gold foil
    paper_col = nt.nodes.new("ShaderNodeMix")
    paper_col.data_type = "RGBA"
    paper_col.location = (-160, 480)
    paper_col.inputs["A"].default_value = (0.0045, 0.0048, 0.0062, 1.0)
    paper_col.inputs["B"].default_value = (0.0085, 0.0092, 0.0112, 1.0)
    nt.links.new(paper_mix.outputs["Result"], paper_col.inputs["Factor"])

    gold_tint = nt.nodes.new("ShaderNodeMix")
    gold_tint.data_type = "RGBA"
    gold_tint.location = (-160, 280)
    gold_tint.inputs["Factor"].default_value = 0.25
    gold_tint.inputs["A"].default_value = (0.97, 0.77, 0.34, 1.0)  # Pure 22k gold
    nt.links.new(tex_alb.outputs["Color"], gold_tint.inputs["B"])

    gold_bright = nt.nodes.new("ShaderNodeHueSaturation")
    gold_bright.location = (60, 280)
    gold_bright.inputs["Saturation"].default_value = 1.12
    gold_bright.inputs["Value"].default_value = 1.06
    nt.links.new(gold_tint.outputs["Result"], gold_bright.inputs["Color"])

    base_col_mix = nt.nodes.new("ShaderNodeMix")
    base_col_mix.data_type = "RGBA"
    base_col_mix.location = (360, 320)
    nt.links.new(mask_pow.outputs["Value"], base_col_mix.inputs["Factor"])
    nt.links.new(paper_col.outputs["Result"], base_col_mix.inputs["A"])
    nt.links.new(gold_bright.outputs["Color"], base_col_mix.inputs["B"])
    nt.links.new(base_col_mix.outputs["Result"], bsdf.inputs["Base Color"])

    # METALLIC: 0.0 obsidian cotton-rag -> 0.985 metallic 22k gold foil
    metal_map = nt.nodes.new("ShaderNodeMapRange")
    metal_map.location = (360, 120)
    metal_map.clamp = True
    metal_map.inputs["To Min"].default_value = 0.0
    metal_map.inputs["To Max"].default_value = 0.985
    nt.links.new(mask_pow.outputs["Value"], metal_map.inputs["Value"])
    nt.links.new(metal_map.outputs["Result"], bsdf.inputs["Metallic"])

    # ROUGHNESS: velvety matte cotton rag (0.89..0.95) vs lustrous brushed gold foil (0.15..0.26)
    paper_rough = nt.nodes.new("ShaderNodeMapRange")
    paper_rough.location = (-120, -240)
    paper_rough.inputs["From Min"].default_value = 0.25
    paper_rough.inputs["From Max"].default_value = 0.75
    paper_rough.inputs["To Min"].default_value = 0.88
    paper_rough.inputs["To Max"].default_value = 0.95
    nt.links.new(paper_mix.outputs["Result"], paper_rough.inputs["Value"])

    foil_rough = nt.nodes.new("ShaderNodeMapRange")
    foil_rough.location = (-120, -480)
    foil_rough.inputs["From Min"].default_value = 0.25
    foil_rough.inputs["From Max"].default_value = 0.75
    foil_rough.inputs["To Min"].default_value = 0.15
    foil_rough.inputs["To Max"].default_value = 0.26
    nt.links.new(foil_brush.outputs["Fac"], foil_rough.inputs["Value"])

    rough_mix = nt.nodes.new("ShaderNodeMix")
    rough_mix.data_type = "FLOAT"
    rough_mix.location = (360, -80)
    nt.links.new(mask_pow.outputs["Value"], rough_mix.inputs["Factor"])
    nt.links.new(paper_rough.outputs["Result"], rough_mix.inputs["A"])
    nt.links.new(foil_rough.outputs["Result"], rough_mix.inputs["B"])
    nt.links.new(rough_mix.outputs["Result"], bsdf.inputs["Roughness"])

    # Low specular on cotton paper so blacks stay velvety rich obsidian under overhead softboxes!
    spec_map = nt.nodes.new("ShaderNodeMapRange")
    spec_map.location = (360, -260)
    spec_map.inputs["To Min"].default_value = 0.10
    spec_map.inputs["To Max"].default_value = 0.72
    nt.links.new(mask_pow.outputs["Value"], spec_map.inputs["Value"])
    if "Specular IOR Level" in bsdf.inputs:
        nt.links.new(spec_map.outputs["Result"], bsdf.inputs["Specular IOR Level"])

    # Anisotropic brushed gold shimmer
    aniso_map = nt.nodes.new("ShaderNodeMapRange")
    aniso_map.location = (360, -440)
    aniso_map.inputs["To Min"].default_value = 0.0
    aniso_map.inputs["To Max"].default_value = 0.45
    nt.links.new(mask_pow.outputs["Value"], aniso_map.inputs["Value"])
    if "Anisotropic" in bsdf.inputs:
        nt.links.new(aniso_map.outputs["Result"], bsdf.inputs["Anisotropic"])
    if "Anisotropic Rotation" in bsdf.inputs:
        bsdf.inputs["Anisotropic Rotation"].default_value = 0.14

    if "Coat Weight" in bsdf.inputs:
        coat_map = nt.nodes.new("ShaderNodeMapRange")
        coat_map.location = (360, -610)
        coat_map.inputs["To Min"].default_value = 0.0
        coat_map.inputs["To Max"].default_value = 0.18
        nt.links.new(mask_pow.outputs["Value"], coat_map.inputs["Value"])
        nt.links.new(coat_map.outputs["Result"], bsdf.inputs["Coat Weight"])
        bsdf.inputs["Coat Roughness"].default_value = 0.08

    # TWO-STAGE PHYSICAL BUMP: Cotton-Rag Fiber Tooth + Recessed Hot-Stamped Foil Deboss
    inv_foil_soft = nt.nodes.new("ShaderNodeMapRange")
    inv_foil_soft.location = (-120, -720)
    inv_foil_soft.inputs["To Min"].default_value = 0.28
    inv_foil_soft.inputs["To Max"].default_value = 0.05
    nt.links.new(mask_pow.outputs["Value"], inv_foil_soft.inputs["Value"])

    bump_paper = nt.nodes.new("ShaderNodeBump")
    bump_paper.location = (180, -780)
    bump_paper.inputs["Distance"].default_value = 0.00020
    nt.links.new(inv_foil_soft.outputs["Result"], bump_paper.inputs["Strength"])
    nt.links.new(paper_mix.outputs["Result"], bump_paper.inputs["Height"])

    inv_deboss = nt.nodes.new("ShaderNodeMath")
    inv_deboss.operation = "SUBTRACT"
    inv_deboss.location = (180, -980)
    inv_deboss.inputs[0].default_value = 1.0
    nt.links.new(mask_clean.outputs["Result"], inv_deboss.inputs[1])

    bump_deboss = nt.nodes.new("ShaderNodeBump")
    bump_deboss.location = (480, -860)
    bump_deboss.inputs["Strength"].default_value = 0.90
    bump_deboss.inputs["Distance"].default_value = 0.00060
    nt.links.new(inv_deboss.outputs["Value"], bump_deboss.inputs["Height"])
    nt.links.new(bump_paper.outputs["Normal"], bump_deboss.inputs["Normal"])
    nt.links.new(bump_deboss.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_gilded_edge_material(name="Mat_Gilded_22k_Edge"):
    """Hand-burnished 22k brushed gold gilded card edge."""
    mat = bpy.data.materials.new(name)
    nt = ensure_nodes(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (650, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (320, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (0.96, 0.76, 0.32, 1.0)
    bsdf.inputs["Metallic"].default_value = 1.0
    if "Anisotropic" in bsdf.inputs:
        bsdf.inputs["Anisotropic"].default_value = 0.55

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-600, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-400, 0)
    mp.inputs["Scale"].default_value = (12.0, 12.0, 120.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.location = (-200, 0)
    nz.inputs["Scale"].default_value = 260.0
    nz.inputs["Detail"].default_value = 8.0
    nt.links.new(mp.outputs["Vector"], nz.inputs["Vector"])

    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.location = (40, 60)
    rm.inputs["From Min"].default_value = 0.25
    rm.inputs["From Max"].default_value = 0.75
    rm.inputs["To Min"].default_value = 0.14
    rm.inputs["To Max"].default_value = 0.23
    nt.links.new(nz.outputs["Fac"], rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])

    bm = nt.nodes.new("ShaderNodeBump")
    bm.location = (40, -160)
    bm.inputs["Strength"].default_value = 0.08
    bm.inputs["Distance"].default_value = 0.00008
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_obsidian_back_material(name="Mat_Obsidian_CardBack"):
    mat = bpy.data.materials.new(name)
    nt = ensure_nodes(mat)
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.007, 0.0075, 0.009, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    return mat


def build_rose_letterpress_material(name, albedo_path: Path):
    """
    Tactile 450gsm Archival Rose cotton-rag cardstock with physically debossed dark espresso
    letterpress ink & antique bronze-gold framing strokes.
    """
    mat = bpy.data.materials.new(name)
    nt = ensure_nodes(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (1100, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (760, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-1000, 0)

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.location = (-700, 320)
    tex_alb.image = load_image(albedo_path, "sRGB")
    tex_alb.interpolation = "Cubic"
    tex_alb.extension = "EXTEND"
    nt.links.new(tc.outputs["UV"], tex_alb.inputs["Vector"])

    bw = nt.nodes.new("ShaderNodeRGBToBW")
    bw.location = (-400, 120)
    nt.links.new(tex_alb.outputs["Color"], bw.inputs["Color"])

    ink_mask = nt.nodes.new("ShaderNodeMapRange")
    ink_mask.location = (-200, 120)
    ink_mask.clamp = True
    ink_mask.inputs["From Min"].default_value = 0.45
    ink_mask.inputs["From Max"].default_value = 0.12
    ink_mask.inputs["To Min"].default_value = 0.0
    ink_mask.inputs["To Max"].default_value = 1.0
    nt.links.new(bw.outputs["Val"], ink_mask.inputs["Value"])

    p_fine = nt.nodes.new("ShaderNodeTexNoise")
    p_fine.location = (-700, -240)
    p_fine.inputs["Scale"].default_value = 1250.0
    p_fine.inputs["Detail"].default_value = 4.0
    p_fine.inputs["Roughness"].default_value = 0.70
    nt.links.new(tc.outputs["Object"], p_fine.inputs["Vector"])

    p_med = nt.nodes.new("ShaderNodeTexNoise")
    p_med.location = (-700, -480)
    p_med.inputs["Scale"].default_value = 260.0
    p_med.inputs["Detail"].default_value = 3.0
    p_med.inputs["Roughness"].default_value = 0.60
    nt.links.new(tc.outputs["Object"], p_med.inputs["Vector"])

    p_mix = nt.nodes.new("ShaderNodeMix")
    p_mix.data_type = "FLOAT"
    p_mix.location = (-420, -340)
    p_mix.inputs["Factor"].default_value = 0.40
    nt.links.new(p_fine.outputs["Fac"], p_mix.inputs["A"])
    nt.links.new(p_med.outputs["Fac"], p_mix.inputs["B"])

    col_var = nt.nodes.new("ShaderNodeHueSaturation")
    col_var.location = (220, 320)
    col_var.inputs["Saturation"].default_value = 1.14
    col_var.inputs["Value"].default_value = 0.90
    nt.links.new(tex_alb.outputs["Color"], col_var.inputs["Color"])
    nt.links.new(col_var.outputs["Color"], bsdf.inputs["Base Color"])

    r_mix = nt.nodes.new("ShaderNodeMapRange")
    r_mix.location = (260, 80)
    r_mix.inputs["To Min"].default_value = 0.89
    r_mix.inputs["To Max"].default_value = 0.38
    nt.links.new(ink_mask.outputs["Result"], r_mix.inputs["Value"])
    nt.links.new(r_mix.outputs["Result"], bsdf.inputs["Roughness"])

    if "Specular IOR Level" in bsdf.inputs:
        s_mix = nt.nodes.new("ShaderNodeMapRange")
        s_mix.location = (260, -100)
        s_mix.inputs["To Min"].default_value = 0.16
        s_mix.inputs["To Max"].default_value = 0.45
        nt.links.new(ink_mask.outputs["Result"], s_mix.inputs["Value"])
        nt.links.new(s_mix.outputs["Result"], bsdf.inputs["Specular IOR Level"])

    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.25
        bsdf.inputs["Sheen Roughness"].default_value = 0.65

    b_paper = nt.nodes.new("ShaderNodeBump")
    b_paper.location = (100, -400)
    b_paper.inputs["Strength"].default_value = 0.30
    b_paper.inputs["Distance"].default_value = 0.00024
    nt.links.new(p_mix.outputs["Result"], b_paper.inputs["Height"])

    inv_ink = nt.nodes.new("ShaderNodeMath")
    inv_ink.operation = "SUBTRACT"
    inv_ink.location = (100, -620)
    inv_ink.inputs[0].default_value = 1.0
    nt.links.new(ink_mask.outputs["Result"], inv_ink.inputs[1])

    b_deboss = nt.nodes.new("ShaderNodeBump")
    b_deboss.location = (420, -480)
    b_deboss.inputs["Strength"].default_value = 0.90
    b_deboss.inputs["Distance"].default_value = 0.00065
    nt.links.new(inv_ink.outputs["Value"], b_deboss.inputs["Height"])
    nt.links.new(b_paper.outputs["Normal"], b_deboss.inputs["Normal"])
    nt.links.new(b_deboss.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def build_rose_edge_material(name="Mat_Rose_Cotton_Edge"):
    mat = bpy.data.materials.new(name)
    nt = ensure_nodes(mat)
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.72, 0.50, 0.53, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 900.0
    nz.inputs["Detail"].default_value = 8.0
    bm = nt.nodes.new("ShaderNodeBump")
    bm.inputs["Strength"].default_value = 0.22
    bm.inputs["Distance"].default_value = 0.00018
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
    nt.links.new(nz.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def build_dark_tabletop(scene):
    """Rich dark matte charcoal-slate studio tabletop with tactile micro-grain & subtle tonal separation from obsidian card."""
    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0.0, 0.0, 0.0))
    plane = bpy.context.active_object
    plane.name = "Studio_Charcoal_Tabletop"

    mat = bpy.data.materials.new("Mat_Charcoal_Slate_Table")
    nt = ensure_nodes(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (800, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (460, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-750, 0)

    nz1 = nt.nodes.new("ShaderNodeTexNoise")
    nz1.location = (-450, 180)
    nz1.inputs["Scale"].default_value = 360.0
    nz1.inputs["Detail"].default_value = 4.0
    nz1.inputs["Roughness"].default_value = 0.68
    nt.links.new(tc.outputs["Object"], nz1.inputs["Vector"])

    nz2 = nt.nodes.new("ShaderNodeTexNoise")
    nz2.location = (-450, -80)
    nz2.inputs["Scale"].default_value = 42.0
    nz2.inputs["Detail"].default_value = 3.0
    nz2.inputs["Roughness"].default_value = 0.55
    nt.links.new(tc.outputs["Object"], nz2.inputs["Vector"])

    col_mix = nt.nodes.new("ShaderNodeMix")
    col_mix.data_type = "RGBA"
    col_mix.location = (60, 180)
    col_mix.inputs["A"].default_value = (0.010, 0.0105, 0.0115, 1.0)
    col_mix.inputs["B"].default_value = (0.017, 0.0175, 0.019, 1.0)
    nt.links.new(nz2.outputs["Fac"], col_mix.inputs["Factor"])
    nt.links.new(col_mix.outputs["Result"], bsdf.inputs["Base Color"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.location = (60, -40)
    r_map.inputs["From Min"].default_value = 0.25
    r_map.inputs["From Max"].default_value = 0.75
    r_map.inputs["To Min"].default_value = 0.84
    r_map.inputs["To Max"].default_value = 0.94
    nt.links.new(nz1.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    bm = nt.nodes.new("ShaderNodeBump")
    bm.location = (100, -260)
    bm.inputs["Strength"].default_value = 0.16
    bm.inputs["Distance"].default_value = 0.00028
    nt.links.new(nz1.outputs["Fac"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], bsdf.inputs["Normal"])

    plane.data.materials.append(mat)
    return plane


def build_cream_linen_tabletop(scene):
    """Warm sunlit editorial Belgian cream-linen tabletop with woven warp/weft thread micro-bump."""
    bpy.ops.mesh.primitive_plane_add(size=2.4, location=(0.0, 0.0, 0.0))
    plane = bpy.context.active_object
    plane.name = "Studio_Cream_Linen_Tabletop"

    mat = bpy.data.materials.new("Mat_Cream_Linen_Table")
    nt = ensure_nodes(mat)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (900, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (560, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-950, 0)

    wav_x = nt.nodes.new("ShaderNodeTexWave")
    wav_x.location = (-560, 220)
    wav_x.wave_type = "BANDS"
    wav_x.bands_direction = "X"
    wav_x.inputs["Scale"].default_value = 265.0
    wav_x.inputs["Distortion"].default_value = 3.2
    wav_x.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], wav_x.inputs["Vector"])

    wav_y = nt.nodes.new("ShaderNodeTexWave")
    wav_y.location = (-560, -40)
    wav_y.wave_type = "BANDS"
    wav_y.bands_direction = "Y"
    wav_y.inputs["Scale"].default_value = 265.0
    wav_y.inputs["Distortion"].default_value = 3.2
    wav_y.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], wav_y.inputs["Vector"])

    weave_mix = nt.nodes.new("ShaderNodeMix")
    weave_mix.data_type = "FLOAT"
    weave_mix.location = (-280, 120)
    weave_mix.inputs["Factor"].default_value = 0.5
    nt.links.new(wav_x.outputs["Fac"], weave_mix.inputs["A"])
    nt.links.new(wav_y.outputs["Fac"], weave_mix.inputs["B"])

    slub = nt.nodes.new("ShaderNodeTexNoise")
    slub.location = (-560, -320)
    slub.inputs["Scale"].default_value = 48.0
    slub.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], slub.inputs["Vector"])

    # Warm sunlit oatmeal/cream Belgian linen (warm champagne-ivory undertone — zero cool green tint!)
    col_weave = nt.nodes.new("ShaderNodeMix")
    col_weave.data_type = "RGBA"
    col_weave.location = (60, 220)
    col_weave.inputs["A"].default_value = (0.72, 0.62, 0.51, 1.0)
    col_weave.inputs["B"].default_value = (0.85, 0.77, 0.66, 1.0)
    nt.links.new(weave_mix.outputs["Result"], col_weave.inputs["Factor"])

    col_slub = nt.nodes.new("ShaderNodeMix")
    col_slub.data_type = "RGBA"
    col_slub.location = (280, 200)
    col_slub.inputs["Factor"].default_value = 0.22
    col_slub.inputs["B"].default_value = (0.62, 0.52, 0.42, 1.0)
    nt.links.new(col_weave.outputs["Result"], col_slub.inputs["A"])
    nt.links.new(col_slub.outputs["Result"], bsdf.inputs["Base Color"])

    bsdf.inputs["Roughness"].default_value = 0.91
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.40
        bsdf.inputs["Sheen Roughness"].default_value = 0.62
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    bm = nt.nodes.new("ShaderNodeBump")
    bm.location = (220, -220)
    bm.inputs["Strength"].default_value = 0.24
    bm.inputs["Distance"].default_value = 0.00032
    nt.links.new(weave_mix.outputs["Result"], bm.inputs["Height"])
    nt.links.new(bm.outputs["Normal"], bsdf.inputs["Normal"])

    plane.data.materials.append(mat)
    return plane


def setup_world(scene, dark_studio=True):
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    nt = ensure_nodes(world)
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    if dark_studio:
        # Subtle warm studio dome: keeps obsidian paper rich ink-black while feeding warm reflections into metallic gold!
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.015, 0.013, 0.011, 1.0)
        ramp.color_ramp.elements[1].position = 0.85
        ramp.color_ramp.elements[1].color = (0.14, 0.11, 0.08, 1.0)
        bg.inputs["Strength"].default_value = 0.28
    else:
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.42, 0.38, 0.34, 1.0)
        ramp.color_ramp.elements[1].position = 0.85
        ramp.color_ramp.elements[1].color = (0.82, 0.78, 0.72, 1.0)
        bg.inputs["Strength"].default_value = 0.45

    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])


def add_area_light(name, location, target, energy, color, size_x, size_y, spread_deg=100.0):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = "RECTANGLE"
    ld.size = size_x
    ld.size_y = size_y
    ld.energy = energy
    ld.color = color
    ld.spread = math.radians(spread_deg)
    if hasattr(ld, "use_shadow_jitter"):
        ld.use_shadow_jitter = False
    obj = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    aim_object(obj, Vector(target))
    return obj


def aim_object(obj, target_vec: Vector, roll_deg: float = 0.0):
    direction = (target_vec - obj.location).normalized()
    rot_quat = direction.to_track_quat("-Z", "Y")
    if abs(roll_deg) > 1e-4:
        rot_quat = rot_quat @ Euler((0.0, 0.0, math.radians(roll_deg)), "XYZ").to_quaternion()
    obj.rotation_euler = rot_quat.to_euler()


def set_linear_or_smooth_fcurves(obj, smooth=True):
    if not obj.animation_data or not obj.animation_data.action:
        return
    action = obj.animation_data.action
    fcurves = []
    if hasattr(action, "fcurves"):
        fcurves = list(action.fcurves)
    elif hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    fcurves.extend(bag.fcurves)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER" if smooth else "LINEAR"
            if smooth:
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def add_dark_studio_lights(frames, sweep_start, sweep_end, target_pt, key_energy=2.2, fill_energy=0.85, rim_energy=1.35):
    """
    Physically calibrated macro studio lighting for 22k gold foil on obsidian cotton-rag at ~0.25-0.45m distance:
    - Sweeping warm silk specular softbox glides smoothly across the mirror-reflection zone -> liquid-gold shimmer!
    - Broad overhead ivory silk reflection panel keeps ALL stars/sigils glowing rich 22k gold!
    - Low warm grazing rim strip lights the thick beveled 22k gilded card edge & debossed foil lips!
    """
    # 1. Animated Sweeping Specular Key Softbox (3900K warm champagne silk)
    key = add_area_light(
        "Key_Sweep_Softbox",
        location=sweep_start,
        target=target_pt,
        energy=key_energy,
        color=(1.0, 0.88, 0.68),
        size_x=0.34,
        size_y=0.11,
        spread_deg=72.0,
    )
    s0 = Vector(sweep_start)
    s1 = Vector(sweep_end)
    for k in range(5):
        frac = k / 4.0
        f = max(1, int(round(1 + frac * (frames - 1))))
        pos = s0.lerp(s1, frac)
        pos.z += math.sin(frac * math.pi) * 0.025
        key.location = pos
        aim_object(key, Vector(target_pt))
        key.keyframe_insert("location", frame=f)
        key.keyframe_insert("rotation_euler", frame=f)
    set_linear_or_smooth_fcurves(key, smooth=True)

    # 2. Broad Overhead Ivory Silk Reflection Panel (so non-glint foil always gleams luminous 22k gold!)
    add_area_light(
        "Overhead_Gold_Silk",
        location=(0.0, 0.16, 0.56),
        target=target_pt,
        energy=fill_energy,
        color=(1.0, 0.93, 0.80),
        size_x=0.85,
        size_y=0.75,
        spread_deg=115.0,
    )

    # 3. Low Warm Grazing Rim Strip (makes the 22k gilded beveled edges gleam like solid bullion!)
    add_area_light(
        "Gilded_Edge_Rim_Right",
        location=(0.30, -0.16, 0.085),
        target=target_pt,
        energy=rim_energy,
        color=(1.0, 0.83, 0.54),
        size_x=0.40,
        size_y=0.06,
        spread_deg=64.0,
    )

    # 4. Opposite Subtle Soft Edge Rim (defines left gilded bevel + subtle cotton paper grain)
    add_area_light(
        "Gilded_Edge_Rim_Left",
        location=(-0.30, 0.18, 0.11),
        target=target_pt,
        energy=rim_energy * 0.52,
        color=(0.98, 0.94, 0.88),
        size_x=0.38,
        size_y=0.08,
        spread_deg=80.0,
    )


def add_sunlit_rose_lights(frames, target_pt):
    """Calibrated warm sunlit editorial window lighting for Archival Rose letterpress cotton-rag flat-lay."""
    # Raking warm morning sunlight catching the debossed letterpress impression & cotton paper tooth
    sun = add_area_light(
        "Sun_Raking_Window",
        location=(-0.42, 0.22, 0.19),
        target=target_pt,
        energy=4.8,
        color=(1.0, 0.91, 0.78),
        size_x=0.20,
        size_y=0.30,
        spread_deg=50.0,
    )
    s0 = Vector((-0.44, 0.24, 0.18))
    s1 = Vector((-0.24, 0.34, 0.24))
    for k in range(5):
        frac = k / 4.0
        f = max(1, int(round(1 + frac * (frames - 1))))
        sun.location = s0.lerp(s1, frac)
        aim_object(sun, Vector(target_pt))
        sun.keyframe_insert("location", frame=f)
        sun.keyframe_insert("rotation_euler", frame=f)
    set_linear_or_smooth_fcurves(sun, smooth=True)

    # Warm ivory bounce fill from opposite window
    add_area_light(
        "Editorial_Bounce_Fill",
        location=(0.44, -0.18, 0.42),
        target=target_pt,
        energy=2.2,
        color=(1.0, 0.95, 0.89),
        size_x=0.80,
        size_y=0.80,
        spread_deg=125.0,
    )

    # Soft overhead daylight silk
    add_area_light(
        "Overhead_Daylight_Silk",
        location=(0.0, 0.0, 0.72),
        target=target_pt,
        energy=1.25,
        color=(1.0, 0.96, 0.91),
        size_x=0.90,
        size_y=0.90,
        spread_deg=135.0,
    )


def create_macro_camera(scene, name, lens_mm, fstop, frames, cam_keyframes, look_keyframes, focus_keyframes, roll_keyframes=None):
    focus_empty = bpy.data.objects.new(f"{name}_FocusTarget", None)
    scene.collection.objects.link(focus_empty)

    for frac, pt in focus_keyframes:
        f = max(1, int(round(1 + frac * (frames - 1))))
        focus_empty.location = Vector(pt)
        focus_empty.keyframe_insert("location", frame=f)
    set_linear_or_smooth_fcurves(focus_empty, smooth=True)

    cam_d = bpy.data.cameras.new(name)
    cam_d.lens = lens_mm
    cam_d.sensor_width = 36.0
    cam_d.clip_start = 0.005
    cam_d.clip_end = 50.0
    cam_d.dof.use_dof = True
    cam_d.dof.focus_object = focus_empty
    cam_d.dof.aperture_fstop = fstop
    cam_d.dof.aperture_blades = 9
    cam_d.dof.aperture_ratio = 1.0

    cam = bpy.data.objects.new(name, cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    for idx, (frac, cpos) in enumerate(cam_keyframes):
        f = max(1, int(round(1 + frac * (frames - 1))))
        lpos = look_keyframes[idx][1]
        roll = roll_keyframes[idx][1] if roll_keyframes else 0.0
        cam.location = Vector(cpos)
        aim_object(cam, Vector(lpos), roll_deg=roll)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
    set_linear_or_smooth_fcurves(cam, smooth=True)
    return cam, focus_empty


def build_tarot_card(name, albedo_key, mask_key, location=(0, 0, 0), rot_z_deg=0.0):
    card = build_card_mesh(name, TAROT_W, TAROT_H, TAROT_T, TAROT_R, bevel_width=0.00034, bevel_segs=5, corner_segs=22)
    mat_top = build_gold_foil_material(f"Mat_{name}_Top", TEXTURES[albedo_key], TEXTURES[mask_key])
    mat_edge = bpy.data.materials.get("Mat_Gilded_22k_Edge") or build_gilded_edge_material()
    mat_bot = bpy.data.materials.get("Mat_Obsidian_CardBack") or build_obsidian_back_material()
    card.data.materials.append(mat_top)
    card.data.materials.append(mat_edge)
    card.data.materials.append(mat_bot)
    card.location = Vector(location)
    card.rotation_euler = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ")
    return card


def build_rose_card(name, tex_key, width, height, location=(0, 0, 0), rot_z_deg=0.0, corner_radius=ROSE_R):
    card = build_card_mesh(name, width, height, ROSE_T, corner_radius, bevel_width=0.00020, bevel_segs=4, corner_segs=18)
    mat_top = build_rose_letterpress_material(f"Mat_{name}_Top", TEXTURES[tex_key])
    mat_edge = bpy.data.materials.get("Mat_Rose_Cotton_Edge") or build_rose_edge_material()
    card.data.materials.append(mat_top)
    card.data.materials.append(mat_edge)
    card.data.materials.append(mat_edge)
    card.location = Vector(location)
    card.rotation_euler = Euler((0.0, 0.0, math.radians(rot_z_deg)), "XYZ")
    return card


def setup_shot_scene(shot_key, engine="EEVEE", frames=120, samples=64, width=1080, height=1920, device_pref="AUTO"):
    scene = reset_scene()
    configure_render_engine(scene, engine=engine, width=width, height=height, samples=samples, fps=24, frames=frames, device_pref=device_pref)

    if shot_key == "tarot_front":
        setup_world(scene, dark_studio=True)
        build_dark_tabletop(scene)
        build_tarot_card("Tarot_Front_Card", "front_albedo", "front_mask", location=(0.0, 0.0, 0.0), rot_z_deg=-6.5)
        add_subtle_glare_compositor(scene, threshold=1.10, strength=0.16, size=0.58)

        # Camera at ~48° elevation, distance ~0.35m so gilded side bevel + full Sky Globe constellations read richly with creamy DoF!
        # Mirror reflection zone sits around y ~ +0.20..+0.30, z ~ 0.24..0.30
        add_dark_studio_lights(
            frames,
            sweep_start=(-0.22, 0.16, 0.26),
            sweep_end=(0.24, 0.30, 0.30),
            target_pt=(0.0, 0.0, 0.001),
            key_energy=2.6,
            fill_energy=1.05,
            rim_energy=1.55,
        )
        create_macro_camera(
            scene,
            name="Cam_Tarot_Front",
            lens_mm=88.0,
            fstop=2.8,
            frames=frames,
            cam_keyframes=[
                (0.00, (-0.068, -0.275, 0.285)),
                (0.50, ( 0.004, -0.255, 0.275)),
                (1.00, ( 0.066, -0.225, 0.295)),
            ],
            look_keyframes=[
                (0.00, (-0.008, -0.028, 0.001)),
                (0.50, ( 0.000,  0.004, 0.001)),
                (1.00, ( 0.008,  0.032, 0.001)),
            ],
            focus_keyframes=[
                (0.00, (-0.008, -0.024, 0.001)),
                (0.50, ( 0.000,  0.004, 0.001)),
                (1.00, ( 0.006,  0.030, 0.001)),
            ],
            roll_keyframes=[(0.0, -3.0), (0.5, 0.0), (1.0, 2.8)],
        )

    elif shot_key == "tarot_back":
        setup_world(scene, dark_studio=True)
        build_dark_tabletop(scene)
        # Showcase 5x7" Gold-Foil LEO Magic Square Back (ms_02_leo_obsidian_gold) for multi-zodiac variety!
        build_tarot_card("Tarot_Back_Leo_Card", "leo_back_albedo", "leo_back_mask", location=(0.0, 0.0, 0.0), rot_z_deg=6.5)
        add_subtle_glare_compositor(scene, threshold=1.10, strength=0.16, size=0.58)

        add_dark_studio_lights(
            frames,
            sweep_start=(0.24, 0.16, 0.26),
            sweep_end=(-0.22, 0.30, 0.30),
            target_pt=(0.0, 0.0, 0.001),
            key_energy=2.6,
            fill_energy=1.05,
            rim_energy=1.55,
        )
        create_macro_camera(
            scene,
            name="Cam_Tarot_Back",
            lens_mm=88.0,
            fstop=2.8,
            frames=frames,
            cam_keyframes=[
                (0.00, ( 0.066, -0.280, 0.280)),
                (0.50, ( 0.000, -0.255, 0.272)),
                (1.00, (-0.064, -0.228, 0.292)),
            ],
            look_keyframes=[
                (0.00, ( 0.006, -0.028, 0.001)),
                (0.50, ( 0.000,  0.010, 0.001)),
                (1.00, (-0.006,  0.036, 0.001)),
            ],
            focus_keyframes=[
                (0.00, ( 0.006, -0.026, 0.001)),
                (0.50, ( 0.000,  0.014, 0.001)),  # Razor-sharp on central Leo lion sanctum & 72-tick vernier!
                (1.00, (-0.004,  0.036, 0.001)),
            ],
            roll_keyframes=[(0.0, 3.0), (0.5, 0.0), (1.0, -2.8)],
        )

    elif shot_key == "tarot_dual":
        setup_world(scene, dark_studio=True)
        build_dark_tabletop(scene)
        # Hero vertical 9:16 staggered diagonal editorial pair — BOTH complete 5x7" cards visible with clean channel!
        build_tarot_card("Tarot_Dual_Back",  "back_albedo",  "back_mask",  location=(-0.036, -0.098, 0.0), rot_z_deg=-10.0)
        build_tarot_card("Tarot_Dual_Front", "front_albedo", "front_mask", location=( 0.036,  0.098, 0.0), rot_z_deg=-10.0)
        add_subtle_glare_compositor(scene, threshold=1.12, strength=0.15, size=0.56)

        add_dark_studio_lights(
            frames,
            sweep_start=(-0.28, 0.08, 0.40),
            sweep_end=(0.28, 0.36, 0.44),
            target_pt=(0.0, 0.0, 0.001),
            key_energy=4.4,
            fill_energy=1.65,
            rim_energy=2.2,
        )
        create_macro_camera(
            scene,
            name="Cam_Tarot_Dual",
            lens_mm=82.0,
            fstop=3.2,
            frames=frames,
            cam_keyframes=[
                (0.00, (-0.082, -0.320, 0.560)),
                (0.50, ( 0.000, -0.290, 0.575)),
                (1.00, ( 0.082, -0.250, 0.560)),
            ],
            look_keyframes=[
                (0.00, (-0.014, -0.024, 0.001)),
                (0.50, ( 0.000,  0.002, 0.001)),
                (1.00, ( 0.016,  0.026, 0.001)),
            ],
            # Hold tack-sharp on Back Magic Square card first, then rack smoothly to Front Sky Globe card!
            focus_keyframes=[
                (0.00, (-0.036, -0.095, 0.001)),
                (0.35, (-0.032, -0.082, 0.001)),
                (0.68, ( 0.032,  0.085, 0.001)),
                (1.00, ( 0.036,  0.095, 0.001)),
            ],
            roll_keyframes=[(0.0, -2.2), (0.5, 0.0), (1.0, 2.2)],
        )

    elif shot_key == "rose_cardstock":
        setup_world(scene, dark_studio=False)
        build_cream_linen_tabletop(scene)
        scene.view_settings.exposure = -0.12

        # Tactile Archival Rose Virgo 5x7" Magic Square + Archival Rose Natal Sky on sunlit warm cream Belgian linen!
        build_rose_card("Rose_Virgo_MagicSquare", "rose_virgo_back", TAROT_W, TAROT_H, location=( 0.022, -0.096, 0.0), rot_z_deg=-5.5, corner_radius=TAROT_R)
        build_rose_card("Rose_NatalSky",          "rose_sky",        ROSE_SKY_W, ROSE_H, location=(-0.022,  0.098, 0.0), rot_z_deg= 6.0, corner_radius=ROSE_R)

        add_sunlit_rose_lights(frames, target_pt=(0.0, 0.0, 0.001))
        create_macro_camera(
            scene,
            name="Cam_Rose_Cardstock",
            lens_mm=84.0,
            fstop=3.0,
            frames=frames,
            cam_keyframes=[
                (0.00, ( 0.068, -0.335, 0.345)),
                (0.50, ( 0.006, -0.285, 0.380)),
                (1.00, (-0.066, -0.215, 0.405)),
            ],
            look_keyframes=[
                (0.00, ( 0.022, -0.084, 0.001)),
                (0.50, ( 0.004, -0.018, 0.001)),
                (1.00, (-0.020,  0.078, 0.001)),
            ],
            # Glides razor-sharp directly across the central Virgo maiden & planetary sigils (y ~ -0.082), then racks onto Archival Rose Natal Sky!
            focus_keyframes=[
                (0.00, ( 0.022, -0.092, 0.001)),
                (0.42, ( 0.022, -0.074, 0.001)),
                (0.65, (-0.020,  0.072, 0.001)),
                (1.00, (-0.022,  0.102, 0.001)),
            ],
            roll_keyframes=[(0.0, 2.2), (0.5, 0.0), (1.0, -2.2)],
        )
    else:
        raise ValueError(f"Unknown shot_key: {shot_key}")

    return scene


def build_contact_sheet(frame_paths, out_qa_path: Path):
    ffmpeg = find_ffmpeg()
    if len(frame_paths) < 4:
        return
    cmd = [
        ffmpeg, "-y",
        "-i", str(frame_paths[0]),
        "-i", str(frame_paths[1]),
        "-i", str(frame_paths[2]),
        "-i", str(frame_paths[3]),
        "-filter_complex",
        "[0:v]scale=540:960[a];[1:v]scale=540:960[b];[2:v]scale=540:960[c];[3:v]scale=540:960[d];"
        "[a][b]hstack=inputs=2[top];[c][d]hstack=inputs=2[bot];[top][bot]vstack=inputs=2",
        "-frames:v", "1",
        str(out_qa_path),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"[QA] Saved 4-frame contact sheet -> {out_qa_path}", flush=True)


def encode_mp4(tmp_dir: Path, out_mp4: Path, fps=24):
    ffmpeg = find_ffmpeg()
    cmd = [
        ffmpeg, "-y",
        "-framerate", str(fps),
        "-start_number", "1",
        "-i", str(tmp_dir / "frame_%04d.png"),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "16",
        "-preset", "medium",
        "-movflags", "+faststart",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"[MP4] Encoded -> {out_mp4} ({out_mp4.stat().st_size / (1024*1024):.2f} MB)", flush=True)


def render_shot(shot_key, engine="EEVEE", frames=120, samples=64, width=1080, height=1920, device_pref="AUTO", test_frames=None, keep_frames=False):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cfg = SHOTS[shot_key]
    scene = setup_shot_scene(shot_key, engine=engine, frames=frames, samples=samples, width=width, height=height, device_pref=device_pref)

    if test_frames:
        test_dir = OUT_DIR / "_test_renders"
        test_dir.mkdir(parents=True, exist_ok=True)
        for fnum in test_frames:
            scene.frame_set(fnum)
            out_png = test_dir / f"test_{shot_key}_f{fnum:04d}.png"
            scene.render.filepath = str(out_png)
            t0 = time.time()
            bpy.ops.render.render(write_still=True)
            dt = time.time() - t0
            print(f"[TEST {shot_key} | {engine}] Frame {fnum} rendered in {dt:.2f}s -> {out_png}", flush=True)
        return

    tmp_dir = OUT_DIR / f"_tmp_{shot_key}"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    for fnum in range(1, frames + 1):
        out_f = tmp_dir / f"frame_{fnum:04d}.png"
        if out_f.exists() and out_f.stat().st_size > 10000:
            continue
        scene.frame_set(fnum)
        scene.render.filepath = str(out_f)
        ft0 = time.time()
        bpy.ops.render.render(write_still=True)
        fdt = time.time() - ft0
        if fnum in (1, 10, 30, 60, 90, 120) or fnum % 20 == 0:
            elapsed = time.time() - t0
            print(f"[{shot_key} | {engine}] Frame {fnum:03d}/{frames} ({fdt:.2f}s/f | elapsed {elapsed:.1f}s)", flush=True)

    total = time.time() - t0
    print(f"[{shot_key} | {engine}] Finished {frames} frames in {total:.1f}s ({total/max(1, frames):.2f}s/f)", flush=True)

    qa_indices = [1, max(1, frames // 3), max(1, (2 * frames) // 3), frames]
    qa_paths = [tmp_dir / f"frame_{i:04d}.png" for i in qa_indices]
    build_contact_sheet(qa_paths, OUT_DIR / cfg["qa"])
    encode_mp4(tmp_dir, OUT_DIR / cfg["mp4"], fps=24)

    if not keep_frames:
        for p in tmp_dir.glob("frame_*.png"):
            p.unlink()
        try:
            tmp_dir.rmdir()
        except OSError:
            pass


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all", help="Comma-separated shots or 'all'")
    ap.add_argument("--engine", default="EEVEE", choices=["EEVEE", "CYCLES"], help="Render engine")
    ap.add_argument("--frames", type=int, default=120)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--width", type=int, default=1080)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--device", default="AUTO", help="AUTO, METAL, OPTIX, CUDA, CPU")
    ap.add_argument("--test-frames", default="", help="Comma-separated frame numbers for fast lookdev test")
    ap.add_argument("--keep-frames", action="store_true")
    args = ap.parse_args(argv)

    targets = list(SHOTS.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",") if x.strip()]
    test_frames = [int(x.strip()) for x in args.test_frames.split(",") if x.strip()] if args.test_frames else None

    for k in targets:
        print(f"================ TAROT FOIL ({args.engine}): {k.upper()} ================", flush=True)
        render_shot(
            k,
            engine=args.engine,
            frames=args.frames,
            samples=args.samples,
            width=args.width,
            height=args.height,
            device_pref=args.device,
            test_frames=test_frames,
            keep_frames=args.keep_frames,
        )


if __name__ == "__main__":
    main()
