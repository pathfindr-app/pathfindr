"""
Leda Sky Dispatches V6 — Beat b07_leda_cta: 3D iPhone 16 Pro Hero Finale
=========================================================================
Blender 4.2.3 LTS EEVEE Next hero 3D smartphone showcase (1080x1920 @ 24 fps,
156 frames / 6.500s) featuring the real animated Pathfindr /heavens/ mobile UX
capture (`captures/mobile_phone_ux_screen.mp4`, exact 1080x2340 = 9:19.5) mounted
inside a machined champagne-titanium iPhone 16 Pro chassis floating above a sunlit
archival cotton-parchment & warm walnut observatory drafting table.

Mandatory Lookdev & Craftsmanship:
  - BLENDER_EEVEE_NEXT + AgX - Medium High Contrast + Raytracing + Soft Shadows.
  - Compositor FOG_GLOW Bloom (threshold=1.15, mix=-0.38, size=6) + Subtle
    Chromatic Aberration (dispersion=0.0045, distort=-0.003).
  - Real physical Camera Shallow Depth of Field (aperture_fstop=2.4, focus locked
    every frame to Phone_Screen world center) using physical tabletop scale
    (WORLD_SCALE = 0.095 -> ~19cm hero chassis, camera at ~70cm, 68..76mm telephoto)
    so the mobile screen is 100% razor-sharp while background machined brass
    astrolabe rings, brass divider compass, hammered-gold celestial spheres, and
    cotton-parchment table melt into creamy cinematic bokeh.
  - Safe-zone portrait framing (phone locked inside y = 330..1420 px) so top HUD
    badges (y = 120..310) and bottom word-synced captions (y = 1440..1575) NEVER
    cover the mobile UI or Bottom Sheet.

Usage:
  Preview 3 hero QA frames (f015, f080, f140):
    blender.exe -b --python render_iphone_cta.py -- --preview-only --samples 24
  Full 156-frame 24fps render + FFmpeg H.264 encode:
    blender.exe -b --python render_iphone_cta.py -- --samples 28
"""

import argparse
import math
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = Path(__file__).resolve().parent
EPISODE_DIR = SCRIPT_DIR.parent
STUDIO_SCRIPTS = Path(r"C:\Workhorse\Projects\Pathfindr\video-studio\leda-sky-dispatches\scripts")
if str(STUDIO_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(STUDIO_SCRIPTS))

from blender_lookdev_kit import (
    configure_eevee_studio_scene,
    hex_to_linear,
    make_hammered_gold_mat,
    make_imperfect_brass_mat,
    setup_studio_compositor,
)

# =============================================================================
# PATHS & RENDER CONSTANTS
# =============================================================================
INPUT_VIDEO = EPISODE_DIR / "captures" / "mobile_phone_ux_screen.mp4"
OUTPUT_VIDEO = SCRIPT_DIR / "b07_iphone_demo_eevee.mp4"
FRAMES_DIR = SCRIPT_DIR / "frames_b07_iphone"

WIDTH = 1080
HEIGHT = 1920
FPS = 24
TOTAL_FRAMES = 156  # 6.500s @ 24fps (exact match to mobile_phone_ux_screen.mp4)

# Exact mobile screen capture aspect ratio (1080 x 2340 = 9 : 19.5)
SCREEN_PX_W = 1080.0
SCREEN_PX_H = 2340.0
SCREEN_ASPECT = SCREEN_PX_W / SCREEN_PX_H  # 0.46153846153846156

# iPhone 16 Pro chassis design dimensions (scaled by WORLD_SCALE for true optical DoF)
PW = 0.96
PH = 2.04
PD = 0.088
CORNER_R_BODY = 0.112
WORLD_SCALE = 0.095  # 2.04 * 0.095 = 0.194 m physical hero scale for true tabletop f/2.4 bokeh


def resolve_ffmpeg() -> str:
    hermes_ff = r"C:\Users\18082\AppData\Local\hermes\tools\ffmpeg-9.0.1-win32-x64\bin\ffmpeg.exe"
    if os.path.exists(hermes_ff):
        return hermes_ff
    found = shutil.which("ffmpeg")
    if found:
        return found
    raise FileNotFoundError("Could not locate ffmpeg.exe")


# =============================================================================
# EASING & GEOMETRY HELPERS
# =============================================================================
def clamp01(t: float) -> float:
    return max(0.0, min(1.0, t))


def ease_in_out_sine(t: float) -> float:
    t = clamp01(t)
    return -0.5 * (math.cos(math.pi * t) - 1.0)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def rounded_rect_points(w: float, h: float, radius: float, segs_per_corner: int = 20):
    """Generate clean 2D counter-clockwise rounded-rectangle perimeter points."""
    r = min(radius, w * 0.48, h * 0.48)
    hx = w * 0.5 - r
    hy = h * 0.5 - r
    corners = [
        (hx, hy, 0.0, math.pi * 0.5),
        (-hx, hy, math.pi * 0.5, math.pi),
        (-hx, -hy, math.pi, math.pi * 1.5),
        (hx, -hy, math.pi * 1.5, math.pi * 2.0),
    ]
    pts = []
    for cx, cy, a0, a1 in corners:
        for i in range(segs_per_corner + 1):
            ang = lerp(a0, a1, i / segs_per_corner)
            pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    return pts


def create_rounded_slab(
    name: str,
    w: float,
    h: float,
    depth: float,
    radius: float,
    bevel_width: float = 0.0,
    bevel_segs: int = 4,
    segs_per_corner: int = 24,
    z_center: float = 0.0,
):
    """Create a precision rounded-rectangle 3D slab with optional front/back chamfer."""
    pts = rounded_rect_points(w, h, radius, segs_per_corner)
    bm = bmesh.new()
    z0 = z_center - depth * 0.5
    z1 = z_center + depth * 0.5

    bot_verts = [bm.verts.new((x, y, z0)) for (x, y) in pts]
    top_verts = [bm.verts.new((x, y, z1)) for (x, y) in pts]
    bm.verts.ensure_lookup_table()

    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot_verts[i], bot_verts[j], top_verts[j], top_verts[i]))
    bm.faces.new(list(reversed(bot_verts)))
    bm.faces.new(top_verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    if bevel_width > 0.0:
        cap_edges = [
            e for e in bm.edges
            if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5
        ]
        bmesh.ops.bevel(
            bm,
            geom=cap_edges,
            offset=bevel_width,
            offset_type="OFFSET",
            segments=bevel_segs,
            profile=0.55,
            affect="EDGES",
            clamp_overlap=True,
        )

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def create_rounded_screen_plane(
    name: str,
    w: float,
    h: float,
    radius: float,
    z_pos: float,
    segs_per_corner: int = 24,
):
    """Create a flat rounded-rectangle screen mesh with exact distortion-free [0,1] planar UVs."""
    pts = rounded_rect_points(w, h, radius, segs_per_corner)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    center_v = bm.verts.new((0.0, 0.0, z_pos))
    ring_vs = [bm.verts.new((x, y, z_pos)) for (x, y) in pts]
    n = len(ring_vs)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((center_v, ring_vs[i], ring_vs[j]))
        for loop in f.loops:
            vx, vy = loop.vert.co.x, loop.vert.co.y
            loop[uv_layer].uv = ((vx + w * 0.5) / w, (vy + h * 0.5) / h)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def set_smooth(obj):
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True


# =============================================================================
# HIGH-CRAFT PBR MATERIALS (ZERO FLAT PLASTIC!)
# =============================================================================
def _new_mat(name: str):
    if name in bpy.data.materials:
        bpy.data.materials.remove(bpy.data.materials[name], do_unlink=True)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (700, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (350, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, nt, bsdf


def make_champagne_titanium_mat(name="Mat_Champagne_Titanium"):
    """Brushed champagne-titanium / warm heirloom brass-gold chassis with fine micro-scratches."""
    m = make_imperfect_brass_mat(
        name=name,
        base_hex="#E2C799",
        patina_hex="#9C7E4D",
        rough_min=0.14,
        rough_max=0.31,
    )
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Metallic"].default_value = 0.96
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    return m


def make_oled_bezel_glass_mat(name="Mat_OLED_Bezel_Glass"):
    """Deep obsidian glossy ceramic-shield OLED bezel with realistic subtle surface sheen."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Base Color"].default_value = (0.008, 0.009, 0.011, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.04
    bsdf.inputs["Roughness"].default_value = 0.055
    bsdf.inputs["Specular IOR Level"].default_value = 0.58
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.85
        bsdf.inputs["Coat Roughness"].default_value = 0.03
    return m


def make_camera_lens_mat(name="Mat_Front_Camera_Lens"):
    """Subtle dark sapphire front camera optic inside the Dynamic Island."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Base Color"].default_value = (0.012, 0.022, 0.048, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.18
    bsdf.inputs["Roughness"].default_value = 0.035
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 1.0
        bsdf.inputs["Coat Roughness"].default_value = 0.02
    return m


def make_antenna_band_mat(name="Mat_Antenna_Band"):
    """Matte anodized champagne-taupe antenna inlay along the titanium rails."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Base Color"].default_value = hex_to_linear("#6E5D46")
    bsdf.inputs["Metallic"].default_value = 0.15
    bsdf.inputs["Roughness"].default_value = 0.48
    return m


def make_live_screen_mat(video_path: Path, name="Mat_Live_Mobile_Screen"):
    """Crystal-clear emissive OLED screen playing mobile_phone_ux_screen.mp4 + hairline glass sheen."""
    m, nt, bsdf = _new_mat(name)
    # Zero diffuse base color so ambient light never washes out the obsidian archival UI
    bsdf.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Roughness"].default_value = 0.045
    bsdf.inputs["Specular IOR Level"].default_value = 0.14
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.30
        bsdf.inputs["Coat Roughness"].default_value = 0.04

    # Emission Strength tuned to 1.10 under AgX - Medium High Contrast so ivory UI stays vivid
    # and accurate while remaining strictly below the 1.15 Bloom threshold (zero halo/smear!)
    bsdf.inputs["Emission Strength"].default_value = 1.10

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.location = (-120, 40)
    img = bpy.data.images.load(str(video_path), check_existing=True)
    img.source = "MOVIE"
    try:
        img.colorspace_settings.name = "sRGB"
    except Exception:
        pass
    tex.image = img
    tex.image_user.frame_duration = TOTAL_FRAMES
    tex.image_user.frame_start = 1
    tex.image_user.frame_offset = 0
    tex.image_user.use_auto_refresh = True
    tex.image_user.use_cyclic = False
    tex.extension = "EXTEND"
    tex.interpolation = "Cubic"

    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    return m, tex


def make_archival_parchment_mat(name="Mat_Archival_Parchment"):
    """Sunlit warm cotton-parchment drafting sheet with subtle paper fibers & faint antique astrolabe engraving."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.22

    tc = nt.nodes.new("ShaderNodeTexCoord")

    # Warm organic watercolor/aged parchment mottling
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 1.6
    n_macro.inputs["Detail"].default_value = 8.0
    n_macro.inputs["Roughness"].default_value = 0.65
    n_macro.inputs["Distortion"].default_value = 0.22
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    # Fine cotton paper fiber grain
    n_fiber = nt.nodes.new("ShaderNodeTexNoise")
    n_fiber.inputs["Scale"].default_value = 54.0
    n_fiber.inputs["Detail"].default_value = 12.0
    n_fiber.inputs["Roughness"].default_value = 0.78
    nt.links.new(tc.outputs["Object"], n_fiber.inputs["Vector"])

    # Subtle radial distance from offset chart center for faint antique engraved compass rings
    vec_sub = nt.nodes.new("ShaderNodeVectorMath")
    vec_sub.operation = "DISTANCE"
    vec_sub.inputs[1].default_value = (0.18, 0.22, 0.0)
    nt.links.new(tc.outputs["Object"], vec_sub.inputs[0])

    wave_rings = nt.nodes.new("ShaderNodeTexWave")
    wave_rings.wave_type = "RINGS"
    wave_rings.rings_direction = "Z"
    wave_rings.inputs["Scale"].default_value = 2.4
    wave_rings.inputs["Distortion"].default_value = 0.0
    mp_rings = nt.nodes.new("ShaderNodeMapping")
    mp_rings.inputs["Location"].default_value = (-0.25, -0.30, 0.0)
    nt.links.new(tc.outputs["Object"], mp_rings.inputs["Vector"])
    nt.links.new(mp_rings.outputs["Vector"], wave_rings.inputs["Vector"])

    ramp_ring = nt.nodes.new("ShaderNodeValToRGB")
    ramp_ring.color_ramp.elements[0].position = 0.965
    ramp_ring.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_ring.color_ramp.elements[1].position = 0.992
    ramp_ring.color_ramp.elements[1].color = (0.35, 0.35, 0.35, 1.0)
    nt.links.new(wave_rings.outputs["Fac"], ramp_ring.inputs["Fac"])

    # Parchment warm tone ramp (sunlit archival ivory-cream to warm antique tea stain)
    ramp_paper = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp_paper.color_ramp
    cr.elements[0].position = 0.20
    cr.elements[0].color = hex_to_linear("#CBB690")
    e_mid = cr.elements.new(0.54)
    e_mid.color = hex_to_linear("#DFCFAF")
    cr.elements[1].position = 0.86
    cr.elements[1].color = hex_to_linear("#EDE2CA")
    nt.links.new(n_macro.outputs["Fac"], ramp_paper.inputs["Fac"])

    # Blend subtle sepia-gold engraved arcs into parchment
    mix_ink = nt.nodes.new("ShaderNodeMix")
    mix_ink.data_type = "RGBA"
    mix_ink.inputs["B"].default_value = hex_to_linear("#7D6038")
    nt.links.new(ramp_ring.outputs["Color"], mix_ink.inputs["Factor"])
    nt.links.new(ramp_paper.outputs["Color"], mix_ink.inputs["A"])
    nt.links.new(mix_ink.outputs["Result"], bsdf.inputs["Base Color"])

    # Paper matte roughness variation
    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["To Min"].default_value = 0.80
    mr_r.inputs["To Max"].default_value = 0.95
    nt.links.new(n_fiber.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    # Tactile cotton-rag micro-bump
    bump_f = nt.nodes.new("ShaderNodeBump")
    bump_f.inputs["Strength"].default_value = 0.14
    bump_f.inputs["Distance"].default_value = 0.004
    nt.links.new(n_fiber.outputs["Fac"], bump_f.inputs["Height"])
    nt.links.new(bump_f.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_walnut_table_mat(name="Mat_Warm_Walnut_Desk"):
    """Rich sunlit warm walnut observatory drafting table with natural wood grain & satin oil sheen."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.28
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.08
        bsdf.inputs["Coat Roughness"].default_value = 0.42

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.45, 7.5, 1.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    # Organic stretched walnut grain (zero artificial wave zig-zag!)
    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.inputs["Scale"].default_value = 2.6
    n_grain.inputs["Detail"].default_value = 10.0
    n_grain.inputs["Roughness"].default_value = 0.62
    n_grain.inputs["Distortion"].default_value = 0.48
    nt.links.new(mp.outputs["Vector"], n_grain.inputs["Vector"])

    n_pore = nt.nodes.new("ShaderNodeTexNoise")
    n_pore.inputs["Scale"].default_value = 38.0
    n_pore.inputs["Detail"].default_value = 10.0
    n_pore.inputs["Roughness"].default_value = 0.72
    nt.links.new(mp.outputs["Vector"], n_pore.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.24
    cr.elements[0].color = hex_to_linear("#352216")
    e_mid = cr.elements.new(0.55)
    e_mid.color = hex_to_linear("#4D3321")
    cr.elements[1].position = 0.84
    cr.elements[1].color = hex_to_linear("#65442D")
    nt.links.new(n_grain.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["To Min"].default_value = 0.46
    mr_r.inputs["To Max"].default_value = 0.70
    nt.links.new(n_pore.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.10
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(n_pore.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_steel_tip_mat(name="Mat_Divider_Steel"):
    """Polished blued-steel needle points for the brass divider compass."""
    m = make_imperfect_brass_mat(
        name=name,
        base_hex="#B4B8BE",
        patina_hex="#5A6068",
        rough_min=0.14,
        rough_max=0.28,
    )
    return m


def make_celestial_stone_mat(name="Mat_Obsidian_Planet"):
    """Hand-polished deep indigo-slate celestial sphere with subtle mineral sheen."""
    m, nt, bsdf = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 8.0
    n.inputs["Detail"].default_value = 9.0
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = hex_to_linear("#16232E")
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = hex_to_linear("#2E4858")
    nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = 0.12
    bsdf.inputs["Roughness"].default_value = 0.22
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.55
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    return m


# =============================================================================
# 3D HERO IPHONE 16 PRO RIG BUILDER
# =============================================================================
def build_iphone_rig(parent_root, video_path: Path):
    """Build ultra-crisp iPhone 16 Pro chassis + bezel + Dynamic Island + exact 9:19.5 screen."""
    phone_root = bpy.data.objects.new("Phone_Root", None)
    bpy.context.scene.collection.objects.link(phone_root)
    phone_root.parent = parent_root

    mat_ti = make_champagne_titanium_mat()
    mat_bez = make_oled_bezel_glass_mat()
    mat_lens = make_camera_lens_mat()
    mat_ant = make_antenna_band_mat()
    mat_scr, screen_tex = make_live_screen_mat(video_path)

    # 1. Machined Champagne-Titanium Chassis Body (smooth rounded X/Y corners + micro-chamfer)
    body = create_rounded_slab(
        name="Phone_Titanium_Body",
        w=PW,
        h=PH,
        depth=PD,
        radius=CORNER_R_BODY,
        bevel_width=0.012,
        bevel_segs=5,
        segs_per_corner=28,
        z_center=0.0,
    )
    body.parent = phone_root
    body.data.materials.append(mat_ti)

    # 2. Glossy Black OLED Front Glass Plate sitting cleanly inside titanium rim
    bezel_w = PW - 0.028
    bezel_h = PH - 0.028
    bezel_r = CORNER_R_BODY - 0.014
    bezel = create_rounded_slab(
        name="Phone_OLED_Bezel",
        w=bezel_w,
        h=bezel_h,
        depth=0.006,
        radius=bezel_r,
        bevel_width=0.002,
        bevel_segs=3,
        segs_per_corner=28,
        z_center=PD * 0.5 + 0.002,
    )
    bezel.parent = phone_root
    bezel.data.materials.append(mat_bez)

    # 3. Exact 1080:2340 (9:19.5) Live Emissive OLED Screen Plane
    sw = 0.896
    sh = sw / SCREEN_ASPECT  # exact 1.9413333... (0.896 * 2340 / 1080)
    screen_r = 0.064  # Sleek concentric radius that never clips bottom-left READING / HIDE footer!
    screen_z = PD * 0.5 + 0.0056
    screen = create_rounded_screen_plane(
        name="Phone_Screen",
        w=sw,
        h=sh,
        radius=screen_r,
        z_pos=screen_z,
        segs_per_corner=28,
    )
    screen.parent = phone_root
    screen.data.materials.append(mat_scr)

    # Screen center Empty for exact per-frame camera DoF focus lock
    screen_focus = bpy.data.objects.new("Phone_Screen_Focus", None)
    bpy.context.scene.collection.objects.link(screen_focus)
    screen_focus.location = (0.0, 0.0, screen_z)
    screen_focus.parent = phone_root

    # 4. Subtle Dynamic Island Pill positioned safely inside studioSafeTop=38 top margin
    # Top margin is ~4.5% of screen height (~0.087 design units). Placing pill center at
    # y = sh*0.5 - 0.036 with height 0.040 keeps bottom of pill at sh*0.5 - 0.056 (< 2.9%),
    # cleanly above TONIGHT / BIRTH header text!
    island_y = sh * 0.5 - 0.036
    island = create_rounded_slab(
        name="Phone_Dynamic_Island",
        w=0.215,
        h=0.040,
        depth=0.0024,
        radius=0.020,
        bevel_width=0.0008,
        bevel_segs=2,
        segs_per_corner=16,
        z_center=screen_z + 0.0014,
    )
    island.location = (0.0, island_y, 0.0)
    island.parent = phone_root
    island.data.materials.append(mat_bez)

    # Tiny sapphire front camera optic inside right end of Dynamic Island
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=0.011, depth=0.0016,
        location=(0.068, island_y, screen_z + 0.0026),
    )
    cam_lens = bpy.context.active_object
    cam_lens.name = "Phone_Front_Camera_Lens"
    set_smooth(cam_lens)
    cam_lens.parent = phone_root
    cam_lens.data.materials.append(mat_lens)

    # Hairline earpiece speaker slot tucked into top bezel border
    speaker = create_rounded_slab(
        name="Phone_Earpiece_Slot",
        w=0.14,
        h=0.008,
        depth=0.002,
        radius=0.004,
        bevel_width=0.0,
        segs_per_corner=8,
        z_center=PD * 0.5 + 0.0053,
    )
    speaker.location = (0.0, PH * 0.5 - 0.025, 0.0)
    speaker.parent = phone_root
    speaker.data.materials.append(mat_ant)

    # 5. Machined Side Buttons (Power, Camera Control, Action, Volume Up, Volume Down)
    def add_side_button(bname, x_side, y_pos, length, thickness=0.018, depth_b=0.024):
        btn = create_rounded_slab(
            name=bname,
            w=thickness,
            h=length,
            depth=depth_b,
            radius=min(thickness * 0.45, length * 0.35),
            bevel_width=0.003,
            bevel_segs=3,
            segs_per_corner=10,
            z_center=0.0,
        )
        btn.location = (x_side, y_pos, 0.0)
        btn.parent = phone_root
        btn.data.materials.append(mat_ti)
        return btn

    # Right rail (+X): Side Power button + lower Camera Control button
    add_side_button("Btn_Power", PW * 0.5 + 0.005, 0.24, 0.23, thickness=0.016, depth_b=0.024)
    add_side_button("Btn_Camera_Ctrl", PW * 0.5 + 0.003, -0.34, 0.16, thickness=0.012, depth_b=0.022)
    # Left rail (-X): Action button, Volume Up, Volume Down
    add_side_button("Btn_Action", -PW * 0.5 - 0.005, 0.52, 0.085, thickness=0.016, depth_b=0.024)
    add_side_button("Btn_Vol_Up", -PW * 0.5 - 0.005, 0.32, 0.145, thickness=0.016, depth_b=0.024)
    add_side_button("Btn_Vol_Down", -PW * 0.5 - 0.005, 0.13, 0.145, thickness=0.016, depth_b=0.024)

    # Hairline antenna slits on side rails
    for idx, (sx, sy) in enumerate([
        (PW * 0.5, 0.78), (-PW * 0.5, 0.78),
        (PW * 0.5, -0.78), (-PW * 0.5, -0.78),
    ]):
        slit = create_rounded_slab(
            name=f"Antenna_Slit_{idx}",
            w=0.005,
            h=0.014,
            depth=PD * 0.82,
            radius=0.002,
            z_center=0.0,
        )
        slit.location = (sx, sy, 0.0)
        slit.parent = phone_root
        slit.data.materials.append(mat_ant)

    return phone_root, screen_focus, screen_tex


# =============================================================================
# SUNLIT OBSERVATORY WORKBENCH & BOKEH PROPS
# =============================================================================
def build_astrolabe_assembly(
    name: str,
    loc,
    rot_deg,
    outer_r: float,
    parent_root,
    mat_brass,
    mat_gold,
    tick_count: int = 36,
):
    """Build a precision machined 3D brass astrolabe ring set with degree notches & finial boss."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.location = Vector(loc)
    root.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    root.parent = parent_root

    # Outer graduated meridian ring
    bpy.ops.mesh.primitive_torus_add(
        major_radius=outer_r, minor_radius=0.026,
        major_segments=96, minor_segments=20,
        location=(0.0, 0.0, 0.0),
    )
    r_out = bpy.context.active_object
    r_out.name = f"{name}_OuterRing"
    r_out.scale = (1.0, 1.0, 0.55)
    set_smooth(r_out)
    r_out.parent = root
    r_out.data.materials.append(mat_brass)

    # Inner eccentric ecliptic ring
    bpy.ops.mesh.primitive_torus_add(
        major_radius=outer_r * 0.74, minor_radius=0.014,
        major_segments=80, minor_segments=16,
        location=(outer_r * 0.11, -outer_r * 0.08, 0.018),
    )
    r_in = bpy.context.active_object
    r_in.name = f"{name}_InnerEcliptic"
    r_in.rotation_euler = (math.radians(6.0), math.radians(-8.0), 0.0)
    set_smooth(r_in)
    r_in.parent = root
    r_in.data.materials.append(mat_gold)

    # Delicate innermost horizon ring
    bpy.ops.mesh.primitive_torus_add(
        major_radius=outer_r * 0.42, minor_radius=0.009,
        major_segments=64, minor_segments=12,
        location=(0.0, 0.0, 0.008),
    )
    r_core = bpy.context.active_object
    r_core.name = f"{name}_InnerRing"
    set_smooth(r_core)
    r_core.parent = root
    r_core.data.materials.append(mat_brass)

    # Cross alidade pointer rule spanning the astrolabe
    alidade = create_rounded_slab(
        name=f"{name}_Alidade",
        w=outer_r * 1.92,
        h=0.036,
        depth=0.010,
        radius=0.016,
        bevel_width=0.002,
        bevel_segs=2,
        segs_per_corner=8,
        z_center=0.026,
    )
    alidade.rotation_euler = (0.0, 0.0, math.radians(32.0))
    alidade.parent = root
    alidade.data.materials.append(mat_brass)

    # Central turned brass pivot boss
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32, radius=0.062, depth=0.042, location=(0.0, 0.0, 0.028)
    )
    boss = bpy.context.active_object
    boss.name = f"{name}_PivotBoss"
    set_smooth(boss)
    boss.parent = root
    boss.data.materials.append(mat_gold)

    # Radial degree-tick lugs around the outer ring (create sparkling circular bokeh points!)
    bm = bmesh.new()
    for i in range(tick_count):
        ang = (2.0 * math.pi * i) / tick_count
        is_cardinal = (i % (tick_count // 4) == 0)
        tl = 0.055 if is_cardinal else 0.032
        tw = 0.016 if is_cardinal else 0.009
        th = 0.022 if is_cardinal else 0.014
        r_mid = outer_r + (0.010 if is_cardinal else 0.002)
        mat_xform = (
            Matrix.Translation((r_mid * math.cos(ang), r_mid * math.sin(ang), 0.012))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Diagonal((tl, tw, th, 1.0))
        )
        bmesh.ops.create_cube(bm, size=1.0, matrix=mat_xform)
    t_mesh = bpy.data.meshes.new(f"{name}_TicksMesh")
    bm.to_mesh(t_mesh)
    bm.free()
    ticks_obj = bpy.data.objects.new(f"{name}_Ticks", t_mesh)
    bpy.context.scene.collection.objects.link(ticks_obj)
    ticks_obj.parent = root
    ticks_obj.data.materials.append(mat_gold)

    return root


def build_brass_divider_compass(name: str, loc, rot_deg, parent_root, mat_brass, mat_gold, mat_steel):
    """Build an heirloom cartographer's brass divider compass resting on the drafting table."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.location = Vector(loc)
    root.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    root.parent = parent_root

    # Circular hinge head + knurled top handle
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.072, depth=0.048, location=(0.0, 0.0, 0.028))
    hinge = bpy.context.active_object
    hinge.name = f"{name}_Hinge"
    set_smooth(hinge)
    hinge.parent = root
    hinge.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.030, depth=0.062, location=(0.0, 0.0, 0.034))
    screw = bpy.context.active_object
    screw.name = f"{name}_Screw"
    set_smooth(screw)
    screw.parent = root
    screw.data.materials.append(mat_gold)

    # Top grip finial
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.024, depth=0.14, location=(0.0, 0.11, 0.028))
    finial = bpy.context.active_object
    finial.name = f"{name}_Finial"
    finial.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    set_smooth(finial)
    finial.parent = root
    finial.data.materials.append(mat_gold)

    # Two tapered brass legs + steel needle tips
    half_spread = math.radians(17.5)
    leg_len = 0.88
    for side, sgn in (("L", -1.0), ("R", 1.0)):
        ang = sgn * half_spread
        leg_pivot = bpy.data.objects.new(f"{name}_LegPivot_{side}", None)
        bpy.context.scene.collection.objects.link(leg_pivot)
        leg_pivot.location = (sgn * 0.015, 0.0, 0.026)
        leg_pivot.rotation_euler = (0.0, 0.0, ang)
        leg_pivot.parent = root

        # Main tapered brass leg
        bpy.ops.mesh.primitive_cone_add(
            vertices=16, radius1=0.032, radius2=0.012, depth=leg_len,
            location=(0.0, -leg_len * 0.5 - 0.04, 0.0),
        )
        leg = bpy.context.active_object
        leg.name = f"{name}_Leg_{side}"
        leg.rotation_euler = (math.radians(90.0), 0.0, 0.0)
        leg.scale = (1.0, 0.62, 1.0)
        set_smooth(leg)
        leg.parent = leg_pivot
        leg.data.materials.append(mat_brass)

        # Steel needle tip
        bpy.ops.mesh.primitive_cone_add(
            vertices=16, radius1=0.011, radius2=0.002, depth=0.22,
            location=(0.0, -leg_len - 0.14, 0.0),
        )
        tip = bpy.context.active_object
        tip.name = f"{name}_Tip_{side}"
        tip.rotation_euler = (math.radians(90.0), 0.0, 0.0)
        set_smooth(tip)
        tip.parent = leg_pivot
        tip.data.materials.append(mat_steel)

    # Curved brass locking wing arc connecting the two legs
    bm = bmesh.new()
    arc_r = 0.44
    segs = 20
    prev_ring = None
    for i in range(segs + 1):
        a = lerp(-half_spread * 1.45, half_spread * 1.45, i / segs)
        cx = arc_r * math.sin(a)
        cy = -arc_r * math.cos(a)
        # Small rectangular cross-section
        nx, ny = math.sin(a), -math.cos(a)
        ring = [
            bm.verts.new((cx + nx * -0.012, cy + ny * -0.012, 0.016)),
            bm.verts.new((cx + nx * 0.012, cy + ny * 0.012, 0.016)),
            bm.verts.new((cx + nx * 0.012, cy + ny * 0.012, 0.034)),
            bm.verts.new((cx + nx * -0.012, cy + ny * -0.012, 0.034)),
        ]
        if prev_ring is not None:
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((prev_ring[k], prev_ring[kn], ring[kn], ring[k]))
        prev_ring = ring
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    arc_mesh = bpy.data.meshes.new(f"{name}_ArcMesh")
    bm.to_mesh(arc_mesh)
    bm.free()
    arc_obj = bpy.data.objects.new(f"{name}_LockArc", arc_mesh)
    bpy.context.scene.collection.objects.link(arc_obj)
    set_smooth(arc_obj)
    arc_obj.parent = root
    arc_obj.data.materials.append(mat_gold)

    return root


def build_celestial_sphere_prop(name: str, loc, radius: float, parent_root, mat_sphere, mat_ring, with_ring=True):
    """Build a miniature hammered-gold or celestial stone sphere cradled in a tiny brass ring."""
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    root.location = Vector(loc)
    root.parent = parent_root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=radius, location=(0.0, 0.0, radius))
    sph = bpy.context.active_object
    sph.name = f"{name}_Sphere"
    set_smooth(sph)
    sph.parent = root
    sph.data.materials.append(mat_sphere)

    # Low turned brass cradle cup
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius * 0.72, minor_radius=radius * 0.14,
        major_segments=48, minor_segments=14,
        location=(0.0, 0.0, radius * 0.14),
    )
    cup = bpy.context.active_object
    cup.name = f"{name}_Cradle"
    set_smooth(cup)
    cup.parent = root
    cup.data.materials.append(mat_ring)

    if with_ring:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=radius * 1.48, minor_radius=radius * 0.065,
            major_segments=64, minor_segments=14,
            location=(0.0, 0.0, radius),
        )
        orb_r = bpy.context.active_object
        orb_r.name = f"{name}_MeridianRing"
        orb_r.rotation_euler = (math.radians(28.0), math.radians(-18.0), math.radians(15.0))
        set_smooth(orb_r)
        orb_r.parent = root
        orb_r.data.materials.append(mat_ring)

    return root


def build_workbench(parent_root):
    """Build sunlit cotton-parchment sheet over warm walnut drafting table + brass observatory props."""
    z_table = -0.82
    z_paper = -0.78

    mat_walnut = make_walnut_table_mat()
    mat_parchment = make_archival_parchment_mat()
    mat_brass = make_imperfect_brass_mat(
        name="Mat_Workbench_Brass",
        base_hex="#DCB865",
        patina_hex="#7A5C29",
        rough_min=0.16,
        rough_max=0.36,
    )
    mat_gold = make_hammered_gold_mat(
        name="Mat_Workbench_HammeredGold",
        base_hex="#F0CB6E",
        patina_hex="#A47B2E",
    )
    mat_steel = make_steel_tip_mat()
    mat_stone = make_celestial_stone_mat()

    # 1. Warm Walnut Drafting Table Surface (generous extent so camera never sees void!)
    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0.0, 0.0, z_table))
    table = bpy.context.active_object
    table.name = "Observatory_Walnut_Table"
    table.parent = parent_root
    table.data.materials.append(mat_walnut)

    # 2. Sunlit Archival Cotton-Parchment Chart Sheet (covers center/upper-mid, letting rich walnut peek along bottom & right edges!)
    sheet = create_rounded_slab(
        name="Archival_Parchment_Sheet",
        w=2.45,
        h=3.65,
        depth=0.012,
        radius=0.025,
        bevel_width=0.004,
        bevel_segs=2,
        segs_per_corner=6,
        z_center=z_paper,
    )
    sheet.location = (-0.12, 0.22, 0.0)
    sheet.rotation_euler = (0.0, 0.0, math.radians(2.4))
    sheet.parent = parent_root
    sheet.data.materials.append(mat_parchment)

    # Secondary smaller parchment scroll edge / chart page layered slightly beneath on bottom-right
    sheet2 = create_rounded_slab(
        name="Archival_Parchment_Underlay",
        w=2.20,
        h=2.95,
        depth=0.010,
        radius=0.020,
        bevel_width=0.003,
        bevel_segs=2,
        segs_per_corner=6,
        z_center=z_paper - 0.014,
    )
    sheet2.location = (0.28, -0.35, 0.0)
    sheet2.rotation_euler = (0.0, 0.0, math.radians(-4.2))
    sheet2.parent = parent_root
    sheet2.data.materials.append(mat_parchment)

    # 3. Large Machined Brass Astrolabe Assembly (upper-right / behind upper shoulder of iPhone -> luscious golden bokeh!)
    build_astrolabe_assembly(
        name="Astrolabe_Hero_UpperRight",
        loc=(0.68, 0.78, z_paper + 0.038),
        rot_deg=(6.0, -9.0, 18.0),
        outer_r=0.72,
        parent_root=parent_root,
        mat_brass=mat_brass,
        mat_gold=mat_gold,
        tick_count=36,
    )

    # 4. Secondary Brass Astrolabe Ring (lower-left framing beneath phone)
    build_astrolabe_assembly(
        name="Astrolabe_LowerLeft",
        loc=(-0.76, -0.78, z_paper + 0.026),
        rot_deg=(-4.0, 5.0, -24.0),
        outer_r=0.56,
        parent_root=parent_root,
        mat_brass=mat_brass,
        mat_gold=mat_gold,
        tick_count=28,
    )

    # 5. Engraved Brass Cartographer's Divider Compass resting on lower-right desk
    build_brass_divider_compass(
        name="Brass_Divider_Compass",
        loc=(0.74, -0.78, z_paper + 0.008),
        rot_deg=(0.0, 0.0, 42.0),
        parent_root=parent_root,
        mat_brass=mat_brass,
        mat_gold=mat_gold,
        mat_steel=mat_steel,
    )

    # 6. Hammered-Gold Solstice Celestial Sphere (upper-left bokeh accent, kept below top HUD band!)
    build_celestial_sphere_prop(
        name="Solstice_Gold_Sphere",
        loc=(-0.74, 0.56, z_paper + 0.008),
        radius=0.145,
        parent_root=parent_root,
        mat_sphere=mat_gold,
        mat_ring=mat_brass,
        with_ring=True,
    )

    # 7. Polished Indigo-Obsidian Planetary Sphere + Miniature Gold Moon Sphere (mid-left & lower-center accents)
    build_celestial_sphere_prop(
        name="Obsidian_Planet_Sphere",
        loc=(-0.72, -0.14, z_paper + 0.008),
        radius=0.088,
        parent_root=parent_root,
        mat_sphere=mat_stone,
        mat_ring=mat_gold,
        with_ring=True,
    )
    build_celestial_sphere_prop(
        name="Mini_Gold_Moon_Sphere",
        loc=(0.68, -0.02, z_paper + 0.008),
        radius=0.072,
        parent_root=parent_root,
        mat_sphere=mat_gold,
        mat_ring=mat_brass,
        with_ring=False,
    )

    # 8. Delicate Brass Ruler / Straightedge along bottom walnut edge (creates warm structured bokeh bar below captions!)
    ruler = create_rounded_slab(
        name="Brass_Drafting_Rule",
        w=2.35,
        h=0.115,
        depth=0.018,
        radius=0.014,
        bevel_width=0.005,
        bevel_segs=3,
        segs_per_corner=6,
        z_center=z_table + 0.012,
    )
    ruler.location = (-0.05, -1.52, 0.0)
    ruler.rotation_euler = (0.0, 0.0, math.radians(-2.8))
    ruler.parent = parent_root
    ruler.data.materials.append(mat_brass)

    # 9. Brass Corner Paperweight Pin at top-left edge of parchment
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32, radius=0.068, depth=0.048,
        location=(-0.78, 1.38, z_paper + 0.028),
    )
    pin = bpy.context.active_object
    pin.name = "Brass_Chart_Weight"
    set_smooth(pin)
    pin.parent = parent_root
    pin.data.materials.append(mat_gold)


# =============================================================================
# STUDIO LIGHTING & SCENE SETUP
# =============================================================================
def build_scene(samples: int = 28):
    if not INPUT_VIDEO.exists():
        raise FileNotFoundError(f"Missing mobile screen capture: {INPUT_VIDEO}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # Mandatory Blender 4.2 EEVEE Next Lookdev Stack
    configure_eevee_studio_scene(scene, width=WIDTH, height=HEIGHT, fps=FPS, samples=samples)
    setup_studio_compositor(
        scene,
        bloom_threshold=1.15,
        bloom_mix=-0.38,
        bloom_size=6,
        chromatic_aberration=0.0045,
        lens_distort=-0.003,
    )

    # High-quality EEVEE Next Bokeh DoF settings
    if hasattr(scene.eevee, "use_bokeh_jittered"):
        scene.eevee.use_bokeh_jittered = True
    if hasattr(scene.eevee, "bokeh_max_size"):
        scene.eevee.bokeh_max_size = 64.0
    if hasattr(scene.eevee, "bokeh_threshold"):
        scene.eevee.bokeh_threshold = 0.85
    if hasattr(scene.eevee, "bokeh_neighbor_max"):
        scene.eevee.bokeh_neighbor_max = 12.0

    # Warm sunlit observatory world environment (rich directional gradient for metallic reflections)
    world = bpy.data.worlds.new("Observatory_World")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    w_out = wnt.nodes.new("ShaderNodeOutputWorld")
    w_bg = wnt.nodes.new("ShaderNodeBackground")
    w_tc = wnt.nodes.new("ShaderNodeTexCoord")
    w_sep = wnt.nodes.new("ShaderNodeSeparateXYZ")
    w_ramp = wnt.nodes.new("ShaderNodeValToRGB")
    w_ramp.color_ramp.elements[0].position = 0.0
    w_ramp.color_ramp.elements[0].color = hex_to_linear("#D6C1A0")
    w_ramp.color_ramp.elements[1].position = 0.85
    w_ramp.color_ramp.elements[1].color = hex_to_linear("#FAF1E0")
    w_bg.inputs["Strength"].default_value = 0.42
    wnt.links.new(w_tc.outputs["Generated"], w_sep.inputs["Vector"])
    wnt.links.new(w_sep.outputs["Z"], w_ramp.inputs["Fac"])
    wnt.links.new(w_ramp.outputs["Color"], w_bg.inputs["Color"])
    wnt.links.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

    # Physical tabletop scale root (keeps all procedural PBR object-space scales ideal
    # while putting camera at true ~0.70m tabletop distance for genuine f/2.4 optical DoF!)
    world_root = bpy.data.objects.new("Studio_World_Scale_Root", None)
    scene.collection.objects.link(world_root)
    world_root.scale = (WORLD_SCALE, WORLD_SCALE, WORLD_SCALE)

    # Build Hero iPhone 16 Pro & Sunlit Observatory Workbench
    phone_root, screen_focus, screen_tex = build_iphone_rig(world_root, INPUT_VIDEO)
    build_workbench(world_root)

    # Studio Lighting (in physical world coordinates, scaled cleanly to WORLD_SCALE)
    s = WORLD_SCALE
    # 1. Warm afternoon sunlit window Key (casts soft architectural shadow from phone & brass onto parchment)
    bpy.ops.object.light_add(type="SUN", location=(3.2 * s, 2.2 * s, 5.0 * s))
    sun = bpy.context.active_object
    sun.name = "Key_Sunlit_Window"
    sun.data.energy = 2.15
    sun.data.angle = math.radians(10.5)
    sun.data.color = (1.0, 0.94, 0.84)
    sun.rotation_euler = (math.radians(26.0), math.radians(-22.0), math.radians(-18.0))

    # 2. Warm champagne-gold rim accent catching brushed titanium right/top chamfered edges
    bpy.ops.object.light_add(type="AREA", location=(2.6 * s, 1.4 * s, 1.15 * s))
    rim_r = bpy.context.active_object
    rim_r.name = "Rim_Champagne_Right"
    rim_r.data.shape = "RECTANGLE"
    rim_r.data.size = 0.8 * s
    rim_r.data.size_y = 2.4 * s
    rim_r.data.energy = 2.85  # physical scale energy (distance ~0.28m)
    rim_r.data.color = (1.0, 0.88, 0.66)
    rim_r.rotation_euler = (Vector((0.0, 0.0, 0.12 * s)) - rim_r.location).to_track_quat("-Z", "Y").to_euler()

    # 3. Soft ivory-sky editorial fill from left-front (keeps shadows luminous & readable)
    bpy.ops.object.light_add(type="AREA", location=(-3.0 * s, -0.8 * s, 3.2 * s))
    fill_l = bpy.context.active_object
    fill_l.name = "Fill_Archival_Sky"
    fill_l.data.shape = "RECTANGLE"
    fill_l.data.size = 3.6 * s
    fill_l.data.size_y = 3.6 * s
    fill_l.data.energy = 1.15
    fill_l.data.color = (0.96, 0.95, 1.0)
    fill_l.data.use_shadow = False
    fill_l.rotation_euler = (Vector((0.0, 0.0, -0.2 * s)) - fill_l.location).to_track_quat("-Z", "Y").to_euler()

    # 4. Subtle upper-left specular glass-glint strip (hairline diagonal sheen without washing out dark UI!)
    bpy.ops.object.light_add(type="AREA", location=(-1.45 * s, 2.55 * s, 3.6 * s))
    glint = bpy.context.active_object
    glint.name = "Spec_Glass_Sheen_Strip"
    glint.data.shape = "RECTANGLE"
    glint.data.size = 0.24 * s
    glint.data.size_y = 2.2 * s
    glint.data.energy = 0.48
    glint.data.color = (1.0, 0.96, 0.88)
    glint.data.use_shadow = False
    glint.rotation_euler = (Vector((-0.18 * s, 0.42 * s, 0.16 * s)) - glint.location).to_track_quat("-Z", "Y").to_euler()

    # 5. Subtle warm lower-left rim kiss on the brass astrolabe & left titanium edge
    bpy.ops.object.light_add(type="AREA", location=(-2.4 * s, -1.6 * s, 0.85 * s))
    rim_l = bpy.context.active_object
    rim_l.name = "Rim_Gold_Left"
    rim_l.data.shape = "RECTANGLE"
    rim_l.data.size = 1.0 * s
    rim_l.data.size_y = 2.2 * s
    rim_l.data.energy = 1.85
    rim_l.data.color = (1.0, 0.86, 0.62)
    rim_l.data.use_shadow = False
    rim_l.rotation_euler = (Vector((0.0, -0.1 * s, 0.05 * s)) - rim_l.location).to_track_quat("-Z", "Y").to_euler()

    # Hero Portrait Camera (VERTICAL sensor_height = 36mm so lens_mm directly controls vertical FOV)
    bpy.ops.object.camera_add(location=(0.0, -0.20 * s, 7.60 * s))
    cam = bpy.context.active_object
    cam.name = "Hero_Portrait_Camera"
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 36.0
    cam.data.lens = 68.0
    cam.data.clip_start = 0.01
    cam.data.clip_end = 50.0
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_fstop = 2.4
    cam.data.dof.aperture_blades = 7
    cam.data.dof.aperture_ratio = 1.0
    scene.camera = cam

    scene.frame_start = 1
    scene.frame_end = TOTAL_FRAMES

    return scene, phone_root, screen_focus, cam, rim_r


# =============================================================================
# PER-FRAME CHOREOGRAPHY (EXACT 3-ACT EDITORIAL MOTION + SAFE-ZONE LOCK!)
# =============================================================================
def update_frame_pose(frame_num: int, phone_root, screen_focus, cam, rim_r):
    """
    Smooth 3-act 156-frame choreography (easeInOutSine):
      - f001..f045: Gentle hero reveal (ry -12 -> -4 deg, rx 8 -> 4 deg) as app lifts Veiled -> Figures.
      - f046..f100: Glides square-on (ry -4 -> +5 deg) showcasing live Brass Compass across Moon & Saturn.
      - f101..f156: Slow telephoto push-in (68mm -> 76mm) + subtle golden rim sweep as Bottom Sheet pops up.
    Phone stays strictly inside y = 330..1420 px (above bottom captions y = 1440..1575, below top HUD y = 120..310).
    """
    s = WORLD_SCALE
    t_all = clamp01((frame_num - 1) / (TOTAL_FRAMES - 1))

    if frame_num <= 45:
        e1 = ease_in_out_sine((frame_num - 1) / 44.0)
        ry_deg = lerp(-12.0, -4.0, e1)
        rx_deg = lerp(8.0, 4.0, e1)
        rz_deg = lerp(-1.5, -0.35, e1)
        lens_mm = lerp(68.0, 69.8, e1)
    elif frame_num <= 100:
        e2 = ease_in_out_sine((frame_num - 45) / 55.0)
        ry_deg = lerp(-4.0, 5.0, e2)
        rx_deg = lerp(4.0, 2.2, e2)
        rz_deg = lerp(-0.35, 0.75, e2)
        lens_mm = lerp(69.8, 72.2, e2)
    else:
        e3 = ease_in_out_sine((frame_num - 100) / 56.0)
        ry_deg = lerp(5.0, 1.8, e3)
        rx_deg = lerp(2.2, 3.0, e3)
        rz_deg = lerp(0.75, 0.15, e3)
        lens_mm = lerp(72.2, 76.0, e3)

    # Gentle buoyant museum-display levitation above the parchment table
    z_float = 0.14 + 0.030 * math.sin(t_all * math.pi)
    y_float = 0.015 * math.sin(t_all * math.pi)
    phone_root.location = (0.0, y_float, z_float)
    phone_root.rotation_euler = (
        math.radians(rx_deg),
        math.radians(ry_deg),
        math.radians(rz_deg),
    )

    # Subtle telephoto camera glide keeping phone vertically centered around y_px ~ 875 (band 335..1415)
    e_cam = ease_in_out_sine(t_all)
    cam_x = lerp(-0.14, 0.10, e_cam) * s
    cam_y = lerp(-0.42, -0.30, e_cam) * s
    cam_z = lerp(7.72, 7.66, e_cam) * s
    cam.location = Vector((cam_x, cam_y, cam_z))
    cam.data.lens = lens_mm

    # Aim slightly below phone Y center (-0.175 design units) using exact world +Y up basis
    # (prevents Blender to_track_quat gimbal roll when looking nearly straight down -Z!)
    target = Vector((0.0, -0.175 * s, z_float * s))
    z_axis = (cam.location - target).normalized()
    up_ref = Vector((0.0, 1.0, 0.0))
    x_axis = up_ref.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    cam.rotation_euler = Matrix((x_axis, y_axis, z_axis)).transposed().to_euler()

    # Sweep the warm champagne rim light gently during Act 3 so metallic edges gleam as Sky Key opens!
    rim_y = lerp(1.6, -0.9, ease_in_out_sine(t_all)) * s
    rim_r.location = Vector((2.6 * s, rim_y, 1.25 * s))
    rim_r.rotation_euler = (Vector((0.0, 0.0, z_float * s)) - rim_r.location).to_track_quat("-Z", "Y").to_euler()

    # Force depsgraph update so screen_focus world matrix is exact, then lock DoF tightly to Phone_Screen!
    bpy.context.view_layer.update()
    screen_world_pos = screen_focus.matrix_world.translation.copy()
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (screen_world_pos - cam.location).length
    # Slightly crisper aperture during reveal tilt (f/2.6) -> ultra-creamy bokeh when square-on (f/2.25)
    tilt_factor = clamp01(abs(ry_deg) / 12.0)
    cam.data.dof.aperture_fstop = lerp(2.25, 2.65, tilt_factor)


def encode_mp4(frames_dir: Path, out_mp4: Path):
    ffmpeg = resolve_ffmpeg()
    cmd = [
        ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
        "-framerate", str(FPS),
        "-i", str(frames_dir / "frame_%04d.png"),
        "-vf", "scale=1080:1920:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-preset", "slow", "-crf", "17",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(out_mp4),
    ]
    print(f"[FFMPEG] Encoding {out_mp4.name} ...", flush=True)
    subprocess.run(cmd, check=True)
    print(f"[FFMPEG] Done: {out_mp4} ({out_mp4.stat().st_size:,} bytes)", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Render Leda V6 b07 3D iPhone Hero CTA")
    parser.add_argument("--preview-only", action="store_true", help="Render only f015, f080, f140 preview PNGs")
    parser.add_argument("--samples", type=int, default=28, help="EEVEE Next render samples")
    parser.add_argument("--keep-frames", action="store_true", help="Keep raw per-frame PNGs after MP4 encode")
    args = parser.parse_args(argv)

    t0 = time.time()
    scene, phone_root, screen_focus, cam, rim_r = build_scene(samples=args.samples)

    if args.preview_only:
        preview_frames = [15, 80, 140]
        for fnum in preview_frames:
            scene.frame_set(fnum)
            update_frame_pose(fnum, phone_root, screen_focus, cam, rim_r)
            out_png = SCRIPT_DIR / f"preview_f{fnum:03d}.png"
            scene.render.filepath = str(out_png)
            bpy.ops.render.render(write_still=True)
            print(f"[PREVIEW] Rendered {out_png.name} (f={fnum}, lens={cam.data.lens:.1f}mm, f/{cam.data.dof.aperture_fstop:.2f})", flush=True)
        print(f"[DONE PREVIEW] Completed 3 preview frames in {time.time() - t0:.1f}s", flush=True)
        return

    # Full 156-frame production render
    if FRAMES_DIR.exists():
        shutil.rmtree(FRAMES_DIR)
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)

    for fnum in range(1, TOTAL_FRAMES + 1):
        scene.frame_set(fnum)
        update_frame_pose(fnum, phone_root, screen_focus, cam, rim_r)
        scene.render.filepath = str(FRAMES_DIR / f"frame_{fnum:04d}.png")
        bpy.ops.render.render(write_still=True)
        if fnum == 1 or fnum % 24 == 0 or fnum == TOTAL_FRAMES:
            elapsed = time.time() - t0
            print(
                f"[RENDER] Frame {fnum:03d}/{TOTAL_FRAMES} | lens={cam.data.lens:.1f}mm "
                f"| f/{cam.data.dof.aperture_fstop:.2f} | elapsed={elapsed:.1f}s",
                flush=True,
            )

    encode_mp4(FRAMES_DIR, OUTPUT_VIDEO)

    if not args.keep_frames:
        shutil.rmtree(FRAMES_DIR, ignore_errors=True)
        print(f"[CLEANUP] Removed temporary raw PNG directory: {FRAMES_DIR}", flush=True)

    print(f"[ALL DONE] Total time: {time.time() - t0:.1f}s -> {OUTPUT_VIDEO}", flush=True)


if __name__ == "__main__":
    main()
