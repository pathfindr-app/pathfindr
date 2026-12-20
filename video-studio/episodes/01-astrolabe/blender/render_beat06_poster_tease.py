"""
Pathfindr Celestial Story Studio — Episode 01 v2: The Astrolabe
Beat 06: Sunlit Pathfindr Map Poster & Astrolabe Concentric Alignment Tease
(Blender 5.3 EEVEE, 1080x1920, 9:16, 24fps, 132 frames = 5.5s)

Outputs:
  - /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/video-clips/beat06_astrolabe_poster_tease.mp4
  - /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/video-clips/beat06_poster_contact_sheet.png

CLI args (after `--`):
  --preview-only   (renders Frame 15, Frame 100, and Frame 132 for rapid visual QA before full animation)
  --samples 24     (EEVEE TAA render samples, default 24)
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

BASE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe"
BLEND_PATH = os.path.join(BASE_DIR, "blender", "ep01_astrolabe_eevee.blend")
OUT_DIR = os.path.join(BASE_DIR, "video-clips")
PREVIEW_DIR = os.path.join(OUT_DIR, "_preview_beat06")

POSTER_HEAVENS = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/renders/render_archival_full.png"
POSTER_MAUI    = "/Users/bradleyarakaki/Desktop/Pathfindr/prints/assets/shop-maui.jpg"

MP4_PATH   = os.path.join(OUT_DIR, "beat06_astrolabe_poster_tease.mp4")
SHEET_PATH = os.path.join(OUT_DIR, "beat06_poster_contact_sheet.png")
FFMPEG     = "/opt/homebrew/bin/ffmpeg"
FPS        = 24
NUM_FRAMES = 132

os.makedirs(OUT_DIR, exist_ok=True)


def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def smootherstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def ease_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return a.lerp(b, t)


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


# ---------------------------------------------------------------------------
# Materials for Sunlit Editorial Drafting Flat-Lay
# ---------------------------------------------------------------------------
def build_flatlay_materials():
    mats = {}

    # 1. Warm Sunlit Cream-Ivory Archival Linen / Birch Drafting Table Surface (#FAF3E6)
    m_desk = bpy.data.materials.new("Mat_Drafting_Desk")
    m_desk.use_nodes = True
    nt = m_desk.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.86
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.16

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.2, 6.5, 1.0)  # Subtle elongated natural birch/linen weave
    n_wood = nt.nodes.new("ShaderNodeTexNoise")
    n_wood.inputs["Scale"].default_value = 6.0
    n_wood.inputs["Detail"].default_value = 4.0
    n_wood.inputs["Roughness"].default_value = 0.65

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear("#FAF3E6")
    mix_c.inputs["B"].default_value = hex_to_linear("#EFE3CE")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.50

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
    mats["desk"] = m_desk

    # 2. Warm Champagne-Oak Slim Museum Frame Wood
    m_oak = bpy.data.materials.new("Mat_Champagne_Oak")
    m_oak.use_nodes = True
    nt = m_oak.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.56
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.32
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 14.0, 1.5)
    n_o = nt.nodes.new("ShaderNodeTexNoise")
    n_o.inputs["Scale"].default_value = 8.0
    n_o.inputs["Detail"].default_value = 4.0
    mix_o = nt.nodes.new("ShaderNodeMix")
    mix_o.data_type = "RGBA"
    mix_o.inputs["A"].default_value = hex_to_linear("#D6BC96")
    mix_o.inputs["B"].default_value = hex_to_linear("#BA9B72")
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
    mats["oak_frame"] = m_oak

    # 3. Thick Archival Cotton Paper Edge (warm cream-white)
    m_edge = bpy.data.materials.new("Mat_Paper_Edge")
    m_edge.use_nodes = True
    b = m_edge.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear("#F6EFE2")
    b.inputs["Roughness"].default_value = 0.88
    mats["paper_edge"] = m_edge

    # 4. Canonical Pathfindr Matte Archival Print Material Builder (ZERO glare, rich museum contrast!)
    def make_poster_mat(name, img_path, emit_lift=0.0):
        img = bpy.data.images.load(img_path, check_existing=True)
        img.colorspace_settings.name = "sRGB"
        w, h = img.size

        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.90  # Crisp velvet matte cotton fine-art paper — ZERO washed glare!
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.05

        tc = nt.nodes.new("ShaderNodeTexCoord")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Cubic"
        tex.extension = "CLIP"

        # Ultra-fine tactile cotton rag micro-tooth
        n_rag = nt.nodes.new("ShaderNodeTexNoise")
        n_rag.inputs["Scale"].default_value = 110.0
        n_rag.inputs["Detail"].default_value = 3.5
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.025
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

    mats["poster_heavens"], size_heavens = make_poster_mat("Mat_Poster_Heavens", POSTER_HEAVENS, emit_lift=0.04)
    mats["poster_maui"],    size_maui    = make_poster_mat("Mat_Poster_Maui",    POSTER_MAUI,    emit_lift=0.0)

    # 5. Polished Steel Needle Tips for Drafting Divider
    m_steel = bpy.data.materials.new("Mat_Steel_Tips")
    m_steel.use_nodes = True
    b = m_steel.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear("#C9CCD0")
    b.inputs["Metallic"].default_value = 0.95
    b.inputs["Roughness"].default_value = 0.22
    mats["steel"] = m_steel

    return mats, size_heavens, size_maui


# ---------------------------------------------------------------------------
# Physical Poster Builder (Exact Image Aspect Ratio, Zero Cropping/Stretching!)
# ---------------------------------------------------------------------------
def build_archival_poster(name, width, height, thickness, mat_front, mat_edge, col,
                          with_frame=False, mat_frame=None, frame_w=0.058, frame_h=0.055):
    """Build a crisp physical heavyweight archival cotton print with EXACT [0,1]x[0,1] UVs
    and optional slim museum tabletop frame sitting cleanly AROUND the artwork (zero overlap!)."""
    root = bpy.data.objects.new(f"{name}_Root", None)
    link_obj(root, col)

    hw, hh = width * 0.5, height * 0.5
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # 8 vertices of thick archival paper slab (bottom at z=0, top face at z=thickness)
    v0 = bm.verts.new((-hw, -hh, 0.0))
    v1 = bm.verts.new(( hw, -hh, 0.0))
    v2 = bm.verts.new(( hw,  hh, 0.0))
    v3 = bm.verts.new((-hw,  hh, 0.0))
    v4 = bm.verts.new((-hw, -hh, thickness))
    v5 = bm.verts.new(( hw, -hh, thickness))
    v6 = bm.verts.new(( hw,  hh, thickness))
    v7 = bm.verts.new((-hw,  hh, thickness))

    f_top = bm.faces.new((v4, v5, v6, v7))
    f_top.material_index = 0
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f_top.loops, uvs):
        loop[uv_layer].uv = uv

    # Sides & bottom use archival cotton paper edge material (slot 1)
    side_faces = [
        bm.faces.new((v3, v2, v1, v0)),
        bm.faces.new((v0, v1, v5, v4)),
        bm.faces.new((v1, v2, v6, v5)),
        bm.faces.new((v2, v3, v7, v6)),
        bm.faces.new((v3, v0, v4, v7)),
    ]
    for sf in side_faces:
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
        # Slim champagne-oak museum tabletop frame with exact 45° mitered corners, ZERO overlap on artwork!
        # Subtle warm-ivory 0.025 breathing reveal between print edge and inner oak frame rail
        gap = 0.022
        iw, ih = hw + gap, hh + gap
        ow, oh = iw + frame_w, ih + frame_w

        # Backing mat board underneath print
        bm_mat = bmesh.new()
        bmesh.ops.create_cube(bm_mat, size=1.0,
                              matrix=Matrix.Translation((0.0, 0.0, 0.004)) @
                              Matrix.Diagonal((ow * 2.0 - 0.02, oh * 2.0 - 0.02, 0.008, 1.0)))
        backing = make_mesh(f"{name}_MatBacking", bm_mat, mat_edge, col, smooth=False)
        backing.parent = root

        # 4 mitered frame rails with crisp beveled top lip!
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
        bmesh.ops.bevel(bm_fr, geom=list(bm_fr.edges), offset=0.006, segments=2, affect="EDGES")
        frame_obj = make_mesh(f"{name}_OakFrame", bm_fr, mat_frame, col, smooth=True, angle_deg=35.0)
        frame_obj.parent = root

    return root


# ---------------------------------------------------------------------------
# Procedural Brushed-Brass Drafting Divider Prop (Tactile Editorial Detail!)
# ---------------------------------------------------------------------------
def build_drafting_divider(col, mat_brass, mat_steel):
    """Build a delicate brushed-brass cartographer's drafting divider resting flat on the desk."""
    root = bpy.data.objects.new("Prop_Brass_Divider_Root", None)
    link_obj(root, col)

    # Top hinge head + circular brass pivot wheel + finial handle
    bm = bmesh.new()
    # Pivot disc lying flat in XY at origin
    bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=0.068, radius2=0.068, depth=0.036,
                          matrix=Matrix.Translation((0.0, 0.0, 0.022)))
    # Top grip knob extending in +Y
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.022, radius2=0.016, depth=0.14,
                          matrix=Matrix.Translation((0.0, 0.115, 0.022)) @ Matrix.Rotation(math.radians(-90), 4, "X"))
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.024,
                              matrix=Matrix.Translation((0.0, 0.185, 0.022)))

    # Two slender tapered brass legs extending downward (-Y) opened to ±14°!
    bm_tips = bmesh.new()
    for sign in (-1.0, 1.0):
        ang = math.radians(sign * 13.5)
        L_brass = 0.72
        L_steel = 0.14
        # Upper brass leg from y=0 to y=-L_brass along rotated axis
        m_leg = (Matrix.Translation((0.0, 0.0, 0.022)) @
                 Matrix.Rotation(ang, 4, "Z") @
                 Matrix.Translation((0.0, -L_brass * 0.5, 0.0)) @
                 Matrix.Rotation(math.radians(90), 4, "X"))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.012, radius2=0.030, depth=L_brass, matrix=m_leg)

        # Fine steel needle tip extending further from -L_brass to -(L_brass + L_steel)
        m_tip = (Matrix.Translation((0.0, 0.0, 0.019)) @
                 Matrix.Rotation(ang, 4, "Z") @
                 Matrix.Translation((0.0, -(L_brass + L_steel * 0.5), 0.0)) @
                 Matrix.Rotation(math.radians(90), 4, "X"))
        bmesh.ops.create_cone(bm_tips, cap_ends=True, segments=12, radius1=0.0015, radius2=0.010, depth=L_steel, matrix=m_tip)

    # Small brass thumb-screw arc between the two legs
    m_arc = Matrix.Translation((0.0, -0.34, 0.022)) @ Matrix.Rotation(math.radians(90), 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.008, radius2=0.008, depth=0.22, matrix=m_arc)

    body = make_mesh("Prop_Divider_Brass", bm, mat_brass, col, smooth=True, angle_deg=35.0)
    body.parent = root
    tips = make_mesh("Prop_Divider_SteelTips", bm_tips, mat_steel, col, smooth=True, angle_deg=35.0)
    tips.parent = root
    return root


# ---------------------------------------------------------------------------
# Camera & Video Encoding Helpers
# ---------------------------------------------------------------------------
def aim_camera(cam, loc, target, lens_mm):
    cam.location = loc
    cam.data.lens = lens_mm
    cam.data.dof.use_dof = False
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def encode_mp4_and_sheet(frames_dir):
    cmd_mp4 = [
        FFMPEG, "-y",
        "-framerate", str(FPS),
        "-i", os.path.join(frames_dir, "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
        "-movflags", "+faststart",
        MP4_PATH,
    ]
    subprocess.run(cmd_mp4, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    picks = [1, 44, 96, NUM_FRAMES]
    inputs = []
    for pf in picks:
        inputs.extend(["-i", os.path.join(frames_dir, f"frame_{pf:04d}.png")])
    cmd_sheet = [FFMPEG, "-y"] + inputs + [
        "-filter_complex",
        "[0:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p0];"
        "[1:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p1];"
        "[2:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p2];"
        "[3:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p3];"
        "[p0][p1][p2][p3]hstack=inputs=4[out]",
        "-map", "[out]", "-frames:v", "1", "-update", "1", SHEET_PATH,
    ]
    subprocess.run(cmd_sheet, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    shutil.rmtree(frames_dir, ignore_errors=True)


# ---------------------------------------------------------------------------
# Build & Render Beat 06 Scene
# ---------------------------------------------------------------------------
def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    p = argparse.ArgumentParser()
    p.add_argument("--preview-only", action="store_true")
    p.add_argument("--samples", type=int, default=24)
    return p.parse_args(argv)


def main():
    args = parse_args()
    t0 = time.time()

    # Load verified precision astrolabe .blend!
    bpy.ops.wm.open_mainfile(filepath=BLEND_PATH)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.compression = 0

    scene.eevee.taa_render_samples = args.samples
    scene.eevee.use_raytracing = False
    scene.eevee.use_fast_gi = True
    scene.eevee.use_shadows = True
    scene.eevee.shadow_ray_count = 1
    scene.eevee.shadow_step_count = 6
    scene.eevee.shadow_resolution_scale = 1.0  # Crisp floating shadow of brass Rete onto poster!

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.08

    scene.world = bpy.data.worlds["World_Sunlit_Editorial"]
    # Tone down world slightly so charcoal archival poster retains deep velvety blacks while desk stays sunlit warm!
    for n in scene.world.node_tree.nodes:
        if n.type == "BACKGROUND":
            n.inputs["Strength"].default_value = 1.05

    # Hide previous backdrop/guides/star-vault; keep ONLY our verified openwork Rete + Portal Bezel!
    set_col_vis("01_Astrolabe_Hero", True)
    set_col_vis("02_Sunlit_Diorama", False)
    set_col_vis("03_Exploded_Guides", False)
    set_col_vis("04_Heavens_Vault", False)

    # Grab Astrolabe objects
    astro_master = bpy.data.objects["Astrolabe_Master"]
    mater        = bpy.data.objects["Astrolabe_Mater_Root"]
    tympan       = bpy.data.objects["Astrolabe_Tympan_Root"]
    rete         = bpy.data.objects["Astrolabe_Rete_Root"]
    alidade      = bpy.data.objects["Astrolabe_Alidade_Root"]
    pin          = bpy.data.objects["Astrolabe_Pin_Root"]
    portal_bezel = bpy.data.objects["Portal_Outer_Brass_Bezel"]
    portal_ticks = bpy.data.objects["Portal_Bezel_Ticks"]

    # Create dedicated Beat 06 flat-lay collection
    col_b06 = bpy.data.collections.new("06_Poster_Tease_Stage")
    scene.collection.children.link(col_b06)

    # Move the open 72-tick engraved brass bezel into active Beat 06 collection (still parented to astro_master!)
    for bez in (portal_bezel, portal_ticks):
        link_obj(bez, col_b06)
        bez.hide_render = False
        bez.hide_viewport = False

    # Hide solid Mater/Tympan/Alidade/Pin so the Pathfindr star chart reads RIGHT THROUGH the pierced Rete!
    # Keep Mater_Throne_Kursi + Filigree + Gem + Shackle + Suspension Ring visible on the bezel?
    # YES!! Showing the authentic scalloped Throne & Suspension Ring attached cleanly to the open bezel makes it
    # unmistakably the FULL Astrolabe silhouette while staying 100% pierced/see-through in the center!!
    for part in (tympan, alidade, pin):
        set_hierarchy_vis(part, False)
    set_hierarchy_vis(mater, False)
    # Re-enable ONLY the scalloped Throne, Filigree, Gem, Bezel, Shackle, and Suspension Ring on Mater!
    for keep_name in (
        "Mater_Throne_Kursi", "Mater_Throne_Filigree", "Mater_Throne_Gem_Bezel",
        "Mater_Throne_Medallion", "Mater_Shackle", "Mater_Suspension_Ring"
    ):
        obj_k = bpy.data.objects.get(keep_name)
        if obj_k is not None:
            obj_k.hide_render = False
            obj_k.hide_viewport = False
    # Also ensure Mater root itself is visible (it's an Empty)
    mater.hide_render = False
    mater.hide_viewport = False
    mater.location = (0.0, 0.0, 0.0)
    mater.rotation_euler = (0.0, 0.0, 0.0)

    set_hierarchy_vis(rete, True)
    rete.location = (0.0, 0.0, 0.0)

    # Optimize heavy noise on existing brass/paper materials
    for m in bpy.data.materials:
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_NOISE" and n.inputs["Detail"].default_value > 4.5:
                    n.inputs["Detail"].default_value = 4.0

    # Build Beat 06 flat-lay materials & verify exact image aspect ratios!
    mats, (w_h, h_h), (w_m, h_m) = build_flatlay_materials()
    aspect_h = w_h / float(h_h)  # exact 2400/3000 = 0.8000
    aspect_m = w_m / float(h_m)  # exact 1200/1500 = 0.8000
    print(f"[Posters] Heavens={w_h}x{h_h} (aspect={aspect_h:.5f}), Maui={w_m}x{h_m} (aspect={aspect_m:.5f})")

    # -----------------------------------------------------------------------
    # 1. Sunlit Cream-Ivory Drafting Desk Surface (z = -0.025)
    # -----------------------------------------------------------------------
    bm_desk = bmesh.new()
    bmesh.ops.create_grid(bm_desk, x_segments=4, y_segments=4, size=24.0)
    desk = make_mesh("Flatlay_Drafting_Desk", bm_desk, mats["desk"], col_b06, smooth=False)
    desk.location = (0.0, 0.0, -0.025)

    # -----------------------------------------------------------------------
    # 2. Canonical Pathfindr Poster #1: Map of the Heavens (EXACT Concentric Match!)
    #    Medallion inside render_archival_full.png sits at u=0.500, v=0.540, radius = 0.429*W.
    #    Match medallion radius 1.030 to Astrolabe bezel (r_in=1.005, r_out=1.165):
    #      POSTER_W = 1.030 / 0.429 = 2.400, POSTER_H = 2.400 / 0.800 = 3.000!
    #    Offset center to y = -(0.540 - 0.500)*3.000 = -0.120 so star medallion center is DEAD-CENTER (0, 0)!
    # -----------------------------------------------------------------------
    POSTER_H_W = 2.400
    POSTER_H_H = POSTER_H_W / aspect_h  # exact 3.000
    poster_heavens = build_archival_poster(
        "Poster_Pathfindr_Heavens",
        width=POSTER_H_W,
        height=POSTER_H_H,
        thickness=0.014,
        mat_front=mats["poster_heavens"],
        mat_edge=mats["paper_edge"],
        col=col_b06,
        with_frame=True,
        mat_frame=mats["oak_frame"],
        frame_w=0.062,
        frame_h=0.052,
    )
    poster_heavens.location = (0.0, -0.120, -0.022)

    # -----------------------------------------------------------------------
    # 3. Canonical Pathfindr Poster #2: Maui Personal Atlas (Subtle Editorial Background Peek!)
    #    Exact 4:5 aspect ratio, tucked naturally at a gentle -10° angle on the lower-right desk
    #    so BOTH the warm blush-terracotta Maui island map & clean typography peek gracefully!
    # -----------------------------------------------------------------------
    POSTER_M_W = 2.160
    POSTER_M_H = POSTER_M_W / aspect_m  # exact 2.700
    poster_maui = build_archival_poster(
        "Poster_Pathfindr_Maui",
        width=POSTER_M_W,
        height=POSTER_M_H,
        thickness=0.012,
        mat_front=mats["poster_maui"],
        mat_edge=mats["paper_edge"],
        col=col_b06,
        with_frame=False,
    )
    poster_maui.location = (1.68, -0.78, -0.024)
    poster_maui.rotation_euler = (0.0, 0.0, math.radians(-10.5))

    # -----------------------------------------------------------------------
    # 4. Brushed-Brass Drafting Divider Prop + Subtle Corner Botanical Paper-Craft Whisper
    # -----------------------------------------------------------------------
    divider = build_drafting_divider(col_b06, bpy.data.materials["Mat_Champagne_Brass"], mats["steel"])
    divider.location = (-0.98, -2.02, -0.024)
    divider.rotation_euler = (0.0, 0.0, math.radians(-116.0))
    divider.scale = (1.15, 1.15, 1.15)

    # Copy 2 delicate pastel paper-craft clouds from Diorama onto extreme upper-left & bottom-left desk corners
    for cname, loc, sc, rot_z in [
        ("Cloud_Top_Blush",      (-2.05,  2.42, -0.015), (0.62, 0.62, 0.65), -0.12),
        ("Cloud_Bot_Sage",       (-2.15, -2.55, -0.015), (0.60, 0.60, 0.65),  0.10),
    ]:
        src = bpy.data.objects.get(cname)
        if src is not None:
            cp = src.copy()
            cp.data = src.data.copy()
            link_obj(cp, col_b06)
            cp.hide_render = False
            cp.hide_viewport = False
            cp.location = loc
            cp.scale = sc
            cp.rotation_euler = (0.0, 0.0, rot_z)

    # -----------------------------------------------------------------------
    # 5. Sunlit Editorial Studio Lighting (Crisp Floating Brass Shadow + Zero Poster Glare!)
    # -----------------------------------------------------------------------
    sun = bpy.data.objects["Sun_Warm_Key"]
    fill = bpy.data.objects["Area_Warm_Fill"]
    rim = bpy.data.objects["Area_Gold_Rim"]
    bounce = bpy.data.objects["Area_Blush_Bounce"]

    # Warm dappled morning sunlight coming from upper-left casting a crisp tactile floating brass shadow!
    sun.data.energy = 3.15
    sun.data.angle = math.radians(3.0)
    sun.data.use_shadow = True
    sun.rotation_euler = (math.radians(34.0), math.radians(-28.0), math.radians(-18.0))

    # Soft diffused editorial fill & warm champagne rim (no extra overlapping shadows)
    fill.data.energy = 195.0
    fill.data.use_shadow = False
    fill.location = (-3.6, -2.4, 4.4)

    rim.data.energy = 240.0
    rim.data.use_shadow = False
    rim.location = (3.4, 2.8, 3.8)

    bounce.data.energy = 75.0
    bounce.data.use_shadow = False

    # -----------------------------------------------------------------------
    # 6. Beat 06 Animation Choreography (132 frames = 5.5s @ 24fps)
    # -----------------------------------------------------------------------
    cam = bpy.data.objects["Cam_01_Hero"]
    scene.camera = cam
    scene.frame_start = 1
    scene.frame_end = NUM_FRAMES

    for f in range(1, NUM_FRAMES + 1):
        # Phase 1 (F01..F35):  3/4 sunlit editorial gaze across poster + hovering brass Rete (z = 0.65)
        # Phase 2 (F35..F105): Smooth overhead glide + Rete rotates 32° clockwise & descends softly to z = 0.095
        #                      into EXACT concentric alignment over the circular gold star medallion!
        # Phase 3 (F105..F132): Gentle slow pull-out revealing full double hairline border + Maui peek!
        t_p1 = smootherstep((f - 1.0) / 34.0)
        t_p2 = smootherstep((f - 35.0) / 70.0)
        t_p3 = smootherstep((f - 105.0) / 27.0)

        # Astrolabe master descent: hovers ~18cm (0.65u) above poster -> lands gently at ~2cm tactile shadow gap (0.095u)!
        # Scale 0.885 aligns outer brass bezel (1.165*0.885 = 1.031) DEAD-EXACTLY onto poster's gold horizon circle (1.030),
        # leaving "VISIBLE HEAVENS OVER MAUI · DECEMBER 13TH, 2026" 100% readable around the ring!
        t_desc = smootherstep((f - 28.0) / 74.0)
        astro_z = lerp(0.66, 0.095, t_desc)
        astro_rx = math.radians(lerp(5.5, 0.0, t_desc))
        astro_ry = math.radians(lerp(-4.0, 0.0, t_desc))
        astro_master.location = (0.0, 0.0, astro_z)
        astro_master.rotation_euler = (astro_rx, astro_ry, 0.0)
        astro_master.scale = (0.885, 0.885, 0.885)
        astro_master.keyframe_insert("location", frame=f)
        astro_master.keyframe_insert("rotation_euler", frame=f)
        astro_master.keyframe_insert("scale", frame=f)

        # Pierced Rete rotates smoothly ~34° clockwise as it aligns over the star chart!
        t_spin = smootherstep((f - 10.0) / 112.0)
        rete.rotation_euler = (0.0, 0.0, math.radians(lerp(18.0, -16.0, t_spin)))
        rete.keyframe_insert("rotation_euler", frame=f)

        # Subtle warm sunlight shimmer sweep across the brass bevels
        sun.rotation_euler = (
            math.radians(lerp(36.0, 30.0, t_spin)),
            math.radians(lerp(-30.0, -22.0, t_spin)),
            math.radians(lerp(-20.0, -14.0, t_spin)),
        )
        sun.keyframe_insert("rotation_euler", frame=f)

        # Camera choreography (3 seamless connected waypoints!)
        loc_start = Vector((-0.88, -3.10, 4.18))   # F01: Inviting 3/4 editorial angle
        loc_mid1  = Vector((-0.62, -2.50, 4.58))   # F35: Rising toward overhead
        loc_align = Vector(( 0.04, -0.46, 5.75))   # F105: Crisp overhead concentric alignment reveal
        loc_end   = Vector(( 0.14, -0.44, 6.65))   # F132: Slow pull-out revealing full oak frame + Maui peek + divider!

        tgt_start = Vector((0.02, -0.05, 0.15))
        tgt_mid1  = Vector((0.02, -0.06, 0.10))
        tgt_align = Vector((0.04, -0.14, 0.02))
        tgt_end   = Vector((0.12, -0.22, 0.00))

        if f <= 35:
            cam_loc = vlerp(loc_start, loc_mid1, t_p1)
            cam_tgt = vlerp(tgt_start, tgt_mid1, t_p1)
            lens = lerp(52.0, 50.0, t_p1)
        elif f <= 105:
            cam_loc = vlerp(loc_mid1, loc_align, t_p2)
            cam_tgt = vlerp(tgt_mid1, tgt_align, t_p2)
            lens = lerp(50.0, 48.0, t_p2)
        else:
            cam_loc = vlerp(loc_align, loc_end, t_p3)
            cam_tgt = vlerp(tgt_align, tgt_end, t_p3)
            lens = lerp(48.0, 46.5, t_p3)

        aim_camera(cam, cam_loc, cam_tgt, lens)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)
        cam.data.keyframe_insert("lens", frame=f)

    if args.preview_only:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        for pf in (15, 100, 132):
            scene.frame_set(pf)
            out_p = os.path.join(PREVIEW_DIR, f"beat06_f{pf:03d}.png")
            scene.render.filepath = out_p
            tp = time.time()
            bpy.ops.render.render(write_still=True)
            print(f"[Preview Beat 06] frame {pf} -> {out_p} ({time.time()-tp:.2f}s)")
        return

    frames_dir = os.path.join(OUT_DIR, "_tmp_beat06_poster")
    if os.path.exists(frames_dir):
        shutil.rmtree(frames_dir)
    os.makedirs(frames_dir, exist_ok=True)

    t_ren = time.time()
    scene.render.filepath = os.path.join(frames_dir, "frame_")
    bpy.ops.render.render(animation=True)
    dt_ren = time.time() - t_ren

    encode_mp4_and_sheet(frames_dir)
    print(f"[DONE Beat 06] {NUM_FRAMES}f ({NUM_FRAMES/FPS:.1f}s) -> {MP4_PATH} | render={dt_ren:.1f}s ({dt_ren/NUM_FRAMES:.2f}s/f) total={time.time()-t0:.1f}s")


if __name__ == "__main__":
    main()
