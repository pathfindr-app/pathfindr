"""
Pathfindr Celestial Story Studio — Episode 01: The Astrolabe
Deliverable B: Articulated Woman Scholar Character Motion Blockout (Beat 04)
Matched 1:1 to plate_02_character_mariam.png (Left-to-Right 3/4 stance, exact wardrobe palette)
Blender 5.3 EEVEE (720x1280, 9:16, 24fps, 72 frames = 3.0s)

Outputs:
  - /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender/ep01_character_blockout.blend
  - .../renders/char_blockout_sighting.mp4          (72 frames @ 24fps, H.264)
  - .../renders/char_blockout_contact_sheet.png     (4-frame contact sheet: F01, F24, F48, F70)
  - .../renders/char_blockout_poster_f48.png        (Single 9:16 poster frame at F48)
"""

import math
import os
import shutil
import subprocess
import time
import bpy
import bmesh
from mathutils import Vector, Matrix

BASE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender"
RENDER_DIR = os.path.join(BASE_DIR, "renders")
FRAMES_DIR = os.path.join(RENDER_DIR, "_char_blockout_frames")
BLEND_PATH = os.path.join(BASE_DIR, "ep01_character_blockout.blend")
MP4_PATH = os.path.join(RENDER_DIR, "char_blockout_sighting.mp4")
SHEET_PATH = os.path.join(RENDER_DIR, "char_blockout_contact_sheet.png")
POSTER_PATH = os.path.join(RENDER_DIR, "char_blockout_poster_f48.png")

os.makedirs(RENDER_DIR, exist_ok=True)
if os.path.exists(FRAMES_DIR):
    shutil.rmtree(FRAMES_DIR)
os.makedirs(FRAMES_DIR, exist_ok=True)

FPS = 24
NUM_FRAMES = 72


def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def smootherstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return a.lerp(b, t)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_col(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(obj, angle_deg=42.0):
    if isinstance(obj.data, bpy.types.Mesh):
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.update()
        mod = obj.modifiers.new("AutoSmooth_EdgeSplit", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(angle_deg)


def make_mesh(name, bm, mat, col, smooth=True, angle_deg=42.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(name, m)
    if mat:
        o.data.materials.append(mat)
    link_obj(o, col)
    if smooth:
        set_smooth(o, angle_deg=angle_deg)
    return o


# ---------------------------------------------------------------------------
# Color-Coded Editorial Clay Materials (1:1 Match to plate_02_character_mariam.png!)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    def clay(name, hex_c, rough=0.68, metallic=0.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = hex_to_linear(hex_c)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metallic
        return m

    mats["skin"]        = clay("Clay_Skin",          "#DFB08E", rough=0.58)
    mats["hair"]        = clay("Clay_Hair",          "#3D2B24", rough=0.66)
    mats["headscarf"]   = clay("Clay_Headscarf_Ivory","#F6EDDC", rough=0.76)  # Warm cream-ivory headscarf (plate_02!)
    mats["coat_coral"]  = clay("Clay_Coat_Coral",    "#E38E7D", rough=0.72)  # Blush terracotta-coral long open coat (plate_02!)
    mats["sleeve_sage"] = clay("Clay_Sleeve_Sage",   "#8FB8A6", rough=0.70)  # Sage-celadon long sleeves & sash (plate_02!)
    mats["skirt_cream"] = clay("Clay_Skirt_Cream",   "#F8F1E3", rough=0.78)  # Cream underskirt (plate_02!)
    mats["trim_gold"]   = clay("Clay_Trim_Gold",     "#D4AF62", rough=0.45)  # Subtle gold coat trim accent
    mats["terrace"]     = clay("Clay_Terrace",       "#E8D8C2", rough=0.84)  # Sunlit sandstone archway & balustrade
    mats["terrace_hi"]  = clay("Clay_Terrace_Hi",    "#F3E6D3", rough=0.80)
    mats["brass"]       = clay("Clay_Brass_Hero",    "#E5C26E", rough=0.25, metallic=0.90)
    mats["espresso"]    = clay("Clay_Espresso",      "#2E2421", rough=0.58)
    mats["cloud_blush"] = clay("Clay_Cloud_Blush",   "#F6DFD5", rough=0.88)
    mats["cloud_peri"]  = clay("Clay_Cloud_Peri",    "#A8B8E6", rough=0.88)

    # Guiding Twilight Star Beacon (luminous champagne-gold star in OPEN upper-right sky!)
    m_star = bpy.data.materials.new("Mat_Guiding_Star")
    m_star.use_nodes = True
    nt = m_star.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_to_linear("#FFF2B8")
    em.inputs["Strength"].default_value = 9.5
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    mats["star_beacon"] = m_star

    return mats


# ---------------------------------------------------------------------------
# Pastel Periwinkle-to-Blush Dusk Sky World (Clean Open Sky for Upper-Right Star!)
# ---------------------------------------------------------------------------
def build_dusk_sky_world():
    w = bpy.data.worlds.new("World_Pastel_Dusk")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.30

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.10
    mr.inputs["From Max"].default_value = 0.62
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear("#F9DEC9")  # Warm sunlit apricot-blush horizon
    e1 = cr.elements.new(0.36)
    e1.color = hex_to_linear("#DAB2C4")              # Dusty rose mid-dusk
    cr.elements[1].position = 0.78
    cr.elements[1].color = hex_to_linear("#647AC2")  # Luminous periwinkle twilight sky!

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


# ---------------------------------------------------------------------------
# Geometry Helpers for Mariam Scholar Proxy (Matched 1:1 to plate_02)
# ---------------------------------------------------------------------------
def build_capsule_limb(name, length, r_start, r_end, mat, col):
    """Tapered smooth limb capsule aligned from local origin (0,0,0) to (0,0,length) along +Z."""
    bm = bmesh.new()
    segs = 20
    n_rings = 14
    rings = []
    for i in range(n_rings + 1):
        t = i / float(n_rings)
        z = t * length
        r = lerp(r_start, r_end, t) * (1.0 + 0.08 * math.sin(t * math.pi))
        ring = [bm.verts.new((r * math.cos(2 * math.pi * j / segs),
                              r * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)]
        rings.append(ring)
    for i in range(n_rings):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r_start * 0.98)
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r_end * 0.98,
                              matrix=Matrix.Translation((0.0, 0.0, length)))
    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=60.0)


def build_scholar_rig(col, mats):
    """Build Mariam proxy matching plate_02_character_mariam.png:
    - Cream underskirt + blush terracotta-coral long open coat
    - Sage-celadon waist sash & long inner sleeves (coral upper coat sleeves)
    - Soft warm cream-ivory headscarf wrapping head + gentle neck collar + flowing scarf tail (NO stiff cone!)
    - Clear expressive face silhouette (eyes/brows stay 100% visible below headscarf when looking up!)
    """
    rig = {}
    root = bpy.data.objects.new("Scholar_Root", None)
    link_obj(root, col)
    rig["root"] = root

    segs = 28

    # 1. Cream Underskirt (z = 0.0 .. 1.06)
    bm_sk = bmesh.new()
    skirt_profile = [
        (0.00, 0.27, 0.24),
        (0.35, 0.23, 0.20),
        (0.70, 0.185, 0.165),
        (0.92, 0.168, 0.140),
        (1.06, 0.122, 0.104),
    ]
    rings = []
    for z, rx, ry in skirt_profile:
        rings.append([bm_sk.verts.new((rx * math.cos(2 * math.pi * j / segs),
                                       ry * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)])
    for i in range(len(rings) - 1):
        for j in range(segs):
            jn = (j + 1) % segs
            bm_sk.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm_sk.faces.new(list(reversed(rings[0])))
    bm_sk.faces.new(rings[-1])
    skirt = make_mesh("Scholar_Cream_Underskirt", bm_sk, mats["skirt_cream"], col, smooth=True, angle_deg=60.0)
    skirt.parent = root

    # 1b. Blush Terracotta-Coral Long Open Coat Skirt Panels (wraps sides & back, open down front -Y!)
    bm_ck = bmesh.new()
    # Arc from angle -55 deg around back (+Y = +90 deg) to +235 deg (leaves front -90 deg open for cream underskirt!)
    n_arc = 22
    a_start = math.radians(-58.0)
    a_end   = math.radians(238.0)
    coat_prof = [
        (0.14, 0.278, 0.245),
        (0.55, 0.218, 0.192),
        (0.88, 0.182, 0.155),
        (1.06, 0.134, 0.116),
    ]
    c_rings = []
    for z, rx, ry in coat_prof:
        ring = []
        for k in range(n_arc + 1):
            ang = a_start + (a_end - a_start) * (k / float(n_arc))
            ring.append(bm_ck.verts.new((rx * math.cos(ang), ry * math.sin(ang), z)))
        c_rings.append(ring)
    for i in range(len(c_rings) - 1):
        for k in range(n_arc):
            bm_ck.faces.new((c_rings[i][k], c_rings[i][k + 1], c_rings[i + 1][k + 1], c_rings[i + 1][k]))
    coat_lower = make_mesh("Scholar_Coral_Coat_Skirt", bm_ck, mats["coat_coral"], col, smooth=True, angle_deg=60.0)
    mod_sol = coat_lower.modifiers.new("Solidify", "SOLIDIFY")
    mod_sol.thickness = 0.012
    coat_lower.parent = root

    # 2. Upper Torso Pivot (at waist z=1.05)
    torso_pivot = bpy.data.objects.new("Scholar_Torso_Pivot", None)
    torso_pivot.location = (0.0, 0.0, 1.05)
    link_obj(torso_pivot, col)
    torso_pivot.parent = root
    rig["torso"] = torso_pivot

    # Sage-Celadon Waist Sash Band (matches plate_02!)
    bm_sash = bmesh.new()
    bmesh.ops.create_cone(bm_sash, cap_ends=True, segments=28, radius1=0.140, radius2=0.138, depth=0.068,
                          matrix=Matrix.Translation((0.0, 0.0, 0.024)))
    for v in bm_sash.verts:
        v.co.y *= 0.85
    sash = make_mesh("Scholar_Sage_Sash", bm_sash, mats["sleeve_sage"], col, smooth=True, angle_deg=60.0)
    sash.parent = torso_pivot

    # Sculpted Blush Terracotta-Coral Upper Coat Bodice (local z = 0.04 .. 0.345)
    bm_t = bmesh.new()
    torso_prof = [
        (0.04, 0.130, 0.110,  0.000),
        (0.13, 0.148, 0.124, -0.012),
        (0.23, 0.162, 0.126, -0.014),
        (0.30, 0.178, 0.108,  0.000),
        (0.345, 0.112, 0.082, 0.004),
    ]
    rings = []
    for z, rx, ry, yc in torso_prof:
        rings.append([bm_t.verts.new((rx * math.cos(2 * math.pi * j / segs),
                                      yc + ry * math.sin(2 * math.pi * j / segs), z)) for j in range(segs)])
    for i in range(len(rings) - 1):
        for j in range(segs):
            jn = (j + 1) % segs
            bm_t.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm_t.faces.new(list(reversed(rings[0])))
    bm_t.faces.new(rings[-1])
    torso_mesh = make_mesh("Scholar_Coral_Coat_Bodice", bm_t, mats["coat_coral"], col, smooth=True, angle_deg=60.0)
    torso_mesh.parent = torso_pivot

    # Soft Cream-Ivory Neck Scarf Wrap & Flowing Tail (replaces stiff cone — matches plate_02 gracefully!)
    bm_nw = bmesh.new()
    # Soft wrapped torus scarf collar snugly hugging base of neck (local z = 0.345)
    r_maj, r_min = 0.088, 0.036
    u_s, v_s = 28, 12
    tr = []
    for i in range(u_s):
        u = 2 * math.pi * i / u_s
        ring = []
        for j in range(v_s):
            v = 2 * math.pi * j / v_s
            rr = r_maj + r_min * math.cos(v)
            # Slight drape drop at front (-Y) and back (+Y)
            drop = -0.018 * (1.0 - math.sin(u)) if math.sin(u) < 0 else 0.0
            ring.append(bm_nw.verts.new((rr * math.cos(u) * 1.15, rr * math.sin(u) * 0.96, 0.348 + r_min * math.sin(v) * 0.85 + drop)))
        tr.append(ring)
    for i in range(u_s):
        r0, r1 = tr[i], tr[(i + 1) % u_s]
        for j in range(v_s):
            jn = (j + 1) % v_s
            bm_nw.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    # Soft flowing cream scarf tail draping down the left-back shoulder (just like plate_02!)
    tail_pts = [
        (-0.075,  0.04, 0.33, 0.055),
        (-0.125,  0.09, 0.22, 0.068),
        (-0.175,  0.13, 0.08, 0.078),
        (-0.215,  0.15, -0.04, 0.065),
    ]
    t_rings = []
    for x, y, z, hw in tail_pts:
        t_rings.append([
            bm_nw.verts.new((x - hw, y - 0.012, z)),
            bm_nw.verts.new((x + hw, y - 0.012, z)),
            bm_nw.verts.new((x + hw, y + 0.012, z)),
            bm_nw.verts.new((x - hw, y + 0.012, z)),
        ])
    for i in range(len(t_rings) - 1):
        r0, r1 = t_rings[i], t_rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            bm_nw.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm_nw.faces.new(list(reversed(t_rings[0])))
    bm_nw.faces.new(t_rings[-1])

    # Soft cream front scarf lapel falling cleanly in front of coral bodice (zero bodice clipping!)
    front_tail = [
        (-0.02, -0.132, 0.31, 0.042),
        (-0.03, -0.156, 0.16, 0.045),
        (-0.03, -0.152, 0.01, 0.046),
        (-0.03, -0.158, -0.13, 0.040),
    ]
    ft_rings = []
    for x, y, z, hw in front_tail:
        ft_rings.append([
            bm_nw.verts.new((x - hw, y - 0.010, z)),
            bm_nw.verts.new((x + hw, y - 0.010, z)),
            bm_nw.verts.new((x + hw, y + 0.010, z)),
            bm_nw.verts.new((x - hw, y + 0.010, z)),
        ])
    for i in range(len(ft_rings) - 1):
        r0, r1 = ft_rings[i], ft_rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            bm_nw.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm_nw.faces.new(list(reversed(ft_rings[0])))
    bm_nw.faces.new(ft_rings[-1])

    scarf_drape = make_mesh("Scholar_Cream_Scarf_Wrap", bm_nw, mats["headscarf"], col, smooth=True, angle_deg=60.0)
    scarf_drape.parent = torso_pivot

    # Neck (local z = 0.33 .. 0.425)
    bm_nk = bmesh.new()
    bmesh.ops.create_cone(bm_nk, cap_ends=True, segments=20, radius1=0.050, radius2=0.044, depth=0.105,
                          matrix=Matrix.Translation((0.0, 0.004, 0.378)))
    neck = make_mesh("Scholar_Neck", bm_nk, mats["skin"], col, smooth=True, angle_deg=60.0)
    neck.parent = torso_pivot

    # 3. Head Pivot (at top of neck, local z = 0.415)
    head_pivot = bpy.data.objects.new("Scholar_Head_Pivot", None)
    head_pivot.location = (0.0, 0.002, 0.415)
    link_obj(head_pivot, col)
    head_pivot.parent = torso_pivot
    rig["head"] = head_pivot

    # Clean sculpted egg-shaped head (facing local -Y!)
    bm_hd = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hd, u_segments=28, v_segments=20, radius=0.095)
    for v in bm_hd.verts:
        v.co.x *= 0.84
        v.co.y *= 0.96
        v.co.z *= 1.15
        if v.co.z < 0:
            t = min(1.0, abs(v.co.z) / 0.11)
            v.co.x *= (1.0 - 0.24 * t)
            v.co.y -= 0.012 * t * (1.0 - t)
        v.co.z += 0.088
    head_mesh = make_mesh("Scholar_Head", bm_hd, mats["skin"], col, smooth=True, angle_deg=60.0)
    head_mesh.parent = head_pivot

    # Nose bridge facing -Y (makes gaze direction super clear!)
    bm_ns = bmesh.new()
    bmesh.ops.create_cone(bm_ns, cap_ends=True, segments=12, radius1=0.013, radius2=0.006, depth=0.032,
                          matrix=Matrix.Translation((0.0, -0.092, 0.080)) @ Matrix.Rotation(math.radians(-72), 4, "X"))
    nose = make_mesh("Scholar_Nose", bm_ns, mats["skin"], col, smooth=True, angle_deg=60.0)
    nose.parent = head_pivot

    # Clear expressive eyes & arched brows cleanly positioned below forehead so ALWAYS visible when looking up!
    bm_eyes = bmesh.new()
    for sx in (-0.029, 0.029):
        bmesh.ops.create_uvsphere(bm_eyes, u_segments=12, v_segments=8, radius=0.0095,
                                  matrix=Matrix.Translation((sx, -0.087, 0.093)))
        bmesh.ops.create_cube(bm_eyes, size=1.0,
                              matrix=Matrix.Translation((sx, -0.086, 0.109)) @
                              Matrix.Diagonal((0.026, 0.008, 0.0045, 1.0)))
    eyes = make_mesh("Scholar_Eyes_Brows", bm_eyes, mats["espresso"], col, smooth=True, angle_deg=60.0)
    eyes.parent = head_pivot

    # Hair waves tucked neatly HIGHER on crown & temples (never covering eyes/brows when head tilts up!)
    bm_hr = bmesh.new()
    bmesh.ops.create_uvsphere(bm_hr, u_segments=20, v_segments=14, radius=0.095,
                              matrix=Matrix.Translation((0.0, 0.016, 0.122)))
    for v in bm_hr.verts:
        v.co.x *= 0.86
        v.co.z *= 0.92
    hair = make_mesh("Scholar_Hair_Base", bm_hr, mats["hair"], col, smooth=True, angle_deg=60.0)
    hair.parent = head_pivot

    # Warm Cream-Ivory Headscarf Hood (cleanly open around full face & brows, gently draping to neck wrap!)
    bm_sh = bmesh.new()
    bmesh.ops.create_uvsphere(bm_sh, u_segments=28, v_segments=20, radius=0.114)
    for v in bm_sh.verts:
        # Leave entire face opening (-Y) wide and clear so eyes, brows, nose & jawline read crisply!
        if v.co.y < -0.025 and v.co.z < 0.085:
            v.co.y = -0.025 + 0.14 * (v.co.y + 0.025)
            v.co.x *= 1.06
        if v.co.z < -0.03:
            drop = abs(v.co.z + 0.03)
            v.co.z -= drop * 0.95
            v.co.y += drop * 0.35
        v.co.x *= 0.95
        v.co.z *= 1.08
        v.co.z += 0.098
        v.co.y += 0.018
    shawl_hood = make_mesh("Scholar_Cream_Headscarf_Hood", bm_sh, mats["headscarf"], col, smooth=True, angle_deg=60.0)
    shawl_hood.parent = head_pivot

    # 4. Articulated Arms (Coral Coat Upper Sleeves + Sage-Celadon Long Inner Forearm Sleeves — exact plate_02!)
    L_UPPER = 0.285
    L_FORE  = 0.265
    rig["L_upper"] = L_UPPER
    rig["L_fore"]  = L_FORE
    rig["sh_R_local"] = Vector((-0.182, 0.004, 0.302))  # Character's Right shoulder (-X local)
    rig["sh_L_local"] = Vector(( 0.182, 0.004, 0.302))  # Character's Left shoulder (+X local)

    for side in ("R", "L"):
        u_arm = build_capsule_limb(f"Scholar_UpperArm_{side}", L_UPPER, 0.052, 0.047, mats["coat_coral"], col)
        f_arm = build_capsule_limb(f"Scholar_ForeArm_{side}",  L_FORE,  0.039, 0.029, mats["sleeve_sage"], col)
        bm_h = bmesh.new()
        bmesh.ops.create_uvsphere(bm_h, u_segments=14, v_segments=10, radius=0.032,
                                  matrix=Matrix.Translation((0.0, 0.0, 0.034)) @ Matrix.Diagonal((0.92, 0.52, 1.28, 1.0)))
        thumb_x = 0.024 if side == "R" else -0.024
        bmesh.ops.create_uvsphere(bm_h, u_segments=10, v_segments=8, radius=0.014,
                                  matrix=Matrix.Translation((thumb_x, -0.014, 0.028)) @ Matrix.Diagonal((0.8, 0.8, 1.4, 1.0)))
        hand = make_mesh(f"Scholar_Hand_{side}", bm_h, mats["skin"], col, smooth=True, angle_deg=60.0)
        rig[f"upper_{side}"] = u_arm
        rig[f"fore_{side}"]  = f_arm
        rig[f"hand_{side}"]  = hand

    return rig


# ---------------------------------------------------------------------------
# Circular Brass Astrolabe Proxy (with Suspension Ring + Rotating Alidade & Vanes!)
# ---------------------------------------------------------------------------
def build_astrolabe_proxy(col, mats):
    root = bpy.data.objects.new("Astrolabe_Proxy_Root", None)
    link_obj(root, col)

    disk_pivot = bpy.data.objects.new("Astrolabe_Disk_Center", None)
    disk_pivot.location = (0.0, 0.0, -0.155)
    link_obj(disk_pivot, col)
    disk_pivot.parent = root

    R = 0.115
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=R, radius2=R, depth=0.016,
                          matrix=Matrix.Rotation(math.radians(90), 4, "X"))
    for sy in (-0.008, 0.008):
        segs = 48
        for i in range(segs):
            a0 = 2 * math.pi * i / segs
            a1 = 2 * math.pi * (i + 1) / segs
            r0, r1 = R * 0.84, R * 1.02
            y_ext = sy + (0.006 if sy > 0 else -0.006)
            v0  = bm.verts.new((r0 * math.cos(a0), sy, r0 * math.sin(a0)))
            v1  = bm.verts.new((r1 * math.cos(a0), sy, r1 * math.sin(a0)))
            v2  = bm.verts.new((r1 * math.cos(a1), sy, r1 * math.sin(a1)))
            v3  = bm.verts.new((r0 * math.cos(a1), sy, r0 * math.sin(a1)))
            v0e = bm.verts.new((r0 * math.cos(a0), y_ext, r0 * math.sin(a0)))
            v1e = bm.verts.new((r1 * math.cos(a0), y_ext, r1 * math.sin(a0)))
            v2e = bm.verts.new((r1 * math.cos(a1), y_ext, r1 * math.sin(a1)))
            v3e = bm.verts.new((r0 * math.cos(a1), y_ext, r0 * math.sin(a1)))
            bm.faces.new((v0e, v1e, v2e, v3e))
            bm.faces.new((v1, v1e, v2e, v2))
            bm.faces.new((v0e, v0, v3, v3e))

    # Throne & Suspension Ring at top (+Z = +0.155)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.032, radius2=0.014, depth=0.032,
                          matrix=Matrix.Translation((0.0, 0.0, R + 0.012)))
    r_maj, r_min = 0.022, 0.0045
    u_s, v_s = 28, 10
    tr = []
    for i in range(u_s):
        u = 2 * math.pi * i / u_s
        ring = []
        for j in range(v_s):
            v = 2 * math.pi * j / v_s
            rr = r_maj + r_min * math.cos(v)
            ring.append(bm.verts.new((rr * math.cos(u), r_min * math.sin(v), R + 0.038 + rr * math.sin(u))))
        tr.append(ring)
    for i in range(u_s):
        r0, r1 = tr[i], tr[(i + 1) % u_s]
        for j in range(v_s):
            jn = (j + 1) % v_s
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    body = make_mesh("Astrolabe_Proxy_Body", bm, mats["brass"], col, smooth=True, angle_deg=35.0)
    body.parent = disk_pivot

    # Crisp dark espresso engraved coordinate rings on face
    bm_e = bmesh.new()
    for rad in (R * 0.54, R * 0.80):
        bmesh.ops.create_cone(bm_e, cap_ends=False, segments=40, radius1=rad, radius2=rad, depth=0.022,
                              matrix=Matrix.Rotation(math.radians(90), 4, "X"))
    eng = make_mesh("Astrolabe_Proxy_Rings", bm_e, mats["espresso"], col, smooth=False)
    eng.parent = disk_pivot

    # Rotating Alidade Rule + Twin Upright Sighting Vanes (rotates cleanly around local Y!)
    alid_pivot = bpy.data.objects.new("Astrolabe_Proxy_Alidade", None)
    link_obj(alid_pivot, col)
    alid_pivot.parent = disk_pivot

    bm_a = bmesh.new()
    bmesh.ops.create_cube(bm_a, size=1.0,
                          matrix=Matrix.Translation((0.0, -0.015, 0.0)) @ Matrix.Diagonal((R * 1.92, 0.008, 0.018, 1.0)))
    for sx in (-R * 0.62, R * 0.62):
        bmesh.ops.create_cube(bm_a, size=1.0,
                              matrix=Matrix.Translation((sx, -0.036, 0.0)) @ Matrix.Diagonal((0.007, 0.036, 0.034, 1.0)))
        bmesh.ops.create_uvsphere(bm_a, u_segments=10, v_segments=8, radius=0.0055,
                                  matrix=Matrix.Translation((sx, -0.054, 0.0)))
    bmesh.ops.create_cone(bm_a, cap_ends=True, segments=16, radius1=0.014, radius2=0.012, depth=0.036,
                          matrix=Matrix.Rotation(math.radians(90), 4, "X"))

    alid_mesh = make_mesh("Astrolabe_Proxy_Alidade_Mesh", bm_a, mats["espresso"], col, smooth=False)
    alid_mesh.parent = alid_pivot

    return root, disk_pivot, alid_pivot


# ---------------------------------------------------------------------------
# Terrace Courtyard Environment (Matching plate_02: Archway on LEFT, Open Dusk Sky on UPPER-RIGHT!)
# ---------------------------------------------------------------------------
def build_terrace(col, mats):
    bm_fl = bmesh.new()
    bmesh.ops.create_cube(bm_fl, size=1.0,
                          matrix=Matrix.Translation((0.0, 0.0, -0.10)) @ Matrix.Diagonal((6.0, 6.0, 0.20, 1.0)))
    make_mesh("Terrace_Floor", bm_fl, mats["terrace"], col, smooth=False)

    # Low stone balustrade parapet behind Mariam (waist height)
    bm_pw = bmesh.new()
    bmesh.ops.create_cube(bm_pw, size=1.0,
                          matrix=Matrix.Translation((0.0, 0.78, 0.46)) @ Matrix.Diagonal((5.5, 0.28, 0.92, 1.0)))
    bmesh.ops.create_cube(bm_pw, size=1.0,
                          matrix=Matrix.Translation((0.0, 0.78, 0.94)) @ Matrix.Diagonal((5.6, 0.34, 0.06, 1.0)))
    make_mesh("Terrace_Parapet", bm_pw, mats["terrace_hi"], col, smooth=False)

    # Sunlit sandstone courtyard column on the LEFT behind Mariam (mirrors plate_02 archway!)
    bm_col = bmesh.new()
    bmesh.ops.create_cone(bm_col, cap_ends=True, segments=24, radius1=0.14, radius2=0.125, depth=2.5,
                          matrix=Matrix.Translation((-0.86, 0.72, 1.25)))
    make_mesh("Terrace_Column_L", bm_col, mats["terrace"], col, smooth=True, angle_deg=40.0)

    # Soft pastel paper-craft clouds tucked ONLY on the left & low-right so UPPER-RIGHT sky is 100% OPEN!
    for name, loc, sc, mat_k in [
        ("Dusk_Cloud_LeftTop", (-1.15, 3.2, 2.02), (0.85, 0.15, 0.26), "cloud_blush"),
        ("Dusk_Cloud_LeftMid", (-0.85, 3.8, 1.62), (0.78, 0.15, 0.24), "cloud_peri"),
        ("Dusk_Cloud_RightLow",( 1.10, 3.6, 1.38), (0.82, 0.15, 0.24), "cloud_blush"),
    ]:
        bm_c = bmesh.new()
        for ox, oz, rr in [(-0.45, 0.0, 0.55), (0.0, 0.18, 0.72), (0.45, 0.02, 0.52)]:
            bmesh.ops.create_uvsphere(bm_c, u_segments=16, v_segments=12, radius=rr,
                                      matrix=Matrix.Translation((ox, 0.0, oz)))
        c_obj = make_mesh(name, bm_c, mats[mat_k], col, smooth=True, angle_deg=60.0)
        c_obj.location = loc
        c_obj.scale = sc

    # Bright Guiding Star Beacon shining cleanly in OPEN pastel periwinkle upper-right dusk sky!
    bm_st = bmesh.new()
    star_pos = Vector((0.46, 2.35, 2.12))
    bmesh.ops.create_icosphere(bm_st, subdivisions=2, radius=0.042, matrix=Matrix.Translation(star_pos))
    for dx, dz in [(0.20, 0.0), (0.0, 0.20)]:
        bmesh.ops.create_cube(bm_st, size=1.0,
                              matrix=Matrix.Translation(star_pos) @ Matrix.Diagonal((max(0.012, dx), 0.012, max(0.012, dz), 1.0)))
    make_mesh("Guiding_Star_Beacon", bm_st, mats["star_beacon"], col, smooth=False)


# ---------------------------------------------------------------------------
# Analytical 2-Bone Inverse Kinematics Solver (Exact, Natural Bent-Elbow IK!)
# ---------------------------------------------------------------------------
def solve_2bone_ik(shoulder_pos, target_pos, L1, L2, pole_hint):
    to_t = target_pos - shoulder_pos
    dist = to_t.length
    max_reach = (L1 + L2) * 0.96
    min_reach = abs(L1 - L2) + 0.03
    if dist < 1e-6:
        dir_t = Vector((0.0, -1.0, 0.0))
        dist = min_reach
    else:
        dir_t = to_t / dist
    dist_clamped = max(min_reach, min(max_reach, dist))
    hand_pos = shoulder_pos + dir_t * dist_clamped

    cos_a = (L1 * L1 + dist_clamped * dist_clamped - L2 * L2) / (2.0 * L1 * dist_clamped)
    cos_a = max(-1.0, min(1.0, cos_a))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

    pole_vec = pole_hint - shoulder_pos
    bend_dir = pole_vec - dir_t * pole_vec.dot(dir_t)
    if bend_dir.length < 1e-5:
        bend_dir = Vector((0.0, 0.0, -1.0))
    else:
        bend_dir.normalize()

    elbow_pos = shoulder_pos + dir_t * (L1 * cos_a) + bend_dir * (L1 * sin_a)
    return elbow_pos, hand_pos


def place_limb_between(obj, p0, p1):
    v = p1 - p0
    obj.location = p0
    if v.length > 1e-6:
        obj.rotation_euler = v.to_track_quat("Z", "Y").to_euler()


# ---------------------------------------------------------------------------
# Keyframe Beat 04 Animation (Frames 1..72 @ 24fps — Matched 1:1 to plate_02!)
# ---------------------------------------------------------------------------
def animate_beat04(rig, astro_root, disk_pivot, alid_pivot, cam):
    """
    Beat 04 Choreography (3.0 seconds = 72 frames @ 24fps), 1:1 match to plate_02_character_mariam.png:
      - Mariam stands on the LEFT (x = -0.22), turned +48° facing 3/4 RIGHT toward open dusk sky!
      - Far arm (Left arm) gracefully raises & holds the brass astrolabe's TOP suspension ring with bent elbow!
      - Near arm (Right arm) supports cleanly below & reaches cleanly to the front-left side of the alidade
        (with explicit clearance offset so zero fingers/wrist ever clip into the brass disk!) and rotates the dial!
      - Head starts looking gently DOWN (+14°) at chest astrolabe -> tilts gracefully UP (-18°) sighting
        directly along the alidade axis toward the glowing upper-right twilight star!
    """
    rig["root"].location = (-0.22, 0.0, 0.0)
    rig["root"].rotation_euler = (0.0, 0.0, math.radians(48.0))

    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = NUM_FRAMES
    scene.render.fps = FPS

    for f in range(1, NUM_FRAMES + 1):
        scene.frame_set(f)

        t_lift  = smootherstep((f - 14.0) / 28.0)
        t_head  = smootherstep((f - 16.0) / 28.0)
        t_reach = smootherstep((f - 36.0) / 14.0)
        t_dial  = smootherstep((f - 45.0) / 21.0)
        breath  = math.sin(2.0 * math.pi * (f - 1) / 72.0) * 0.010
        t_nod   = math.sin(math.pi * max(0.0, min(1.0, (f - 63.0) / 9.0))) * 0.030

        # --- Torso subtle lean forward at start -> gentle lift back gazing up toward star! ---
        torso = rig["torso"]
        torso.rotation_euler = (
            math.radians(lerp(4.0, -5.0, t_lift)) + breath,
            math.radians(lerp(0.0, -2.5, t_lift)),
            math.radians(lerp(0.0, 5.0, t_lift)),
        )
        torso.keyframe_insert("rotation_euler", frame=f)

        # --- Head tilt: gazes down at chest astrolabe (+14°) -> tilts UP (-18°) directly toward upper-right star! ---
        head = rig["head"]
        head.rotation_euler = (
            math.radians(lerp(14.0, -18.5, t_head)) + t_nod,
            math.radians(lerp(2.0, -3.5, t_head)),
            math.radians(lerp(2.0, -5.0, t_head)),
        )
        head.keyframe_insert("rotation_euler", frame=f)

        bpy.context.view_layer.update()
        M_torso = torso.matrix_world
        sh_R_w = M_torso @ rig["sh_R_local"]   # Near shoulder (camera-left, closer to viewer)
        sh_L_w = M_torso @ rig["sh_L_local"]   # Far shoulder (camera-right, slightly back)

        # --- Astrolabe Path (world space, cleanly in front-right with natural ~95°-110° elbow bends!) ---
        p_astro_chest = Vector((0.04, -0.26, 1.32))
        p_astro_eye   = Vector((0.15, -0.18, 1.71))  # Ring at 1.71 -> disk center at 1.555 = eye level!
        arc_out = math.sin(t_lift * math.pi) * Vector((0.035, -0.04, 0.02))
        astro_hold_w = vlerp(p_astro_chest, p_astro_eye, t_lift) + arc_out

        astro_root.location = astro_hold_w
        # Angled ~28° toward camera so circular dial face + alidade + twin sighting vanes all read cleanly!
        astro_root.rotation_euler = (
            math.radians(lerp(14.0, 4.0, t_lift)),
            math.radians(lerp(4.0, -3.0, t_lift)),
            math.radians(lerp(22.0, 28.0, t_lift)),
        )
        astro_root.keyframe_insert("location", frame=f)
        astro_root.keyframe_insert("rotation_euler", frame=f)

        # --- Rotating Alidade Bar (twists smoothly during F45..F66 to align directly with upper-right star!) ---
        # Negative Y rotation tilts the +X (right) end UP toward the upper-right star!
        alid_angle = lerp(math.radians(10.0), math.radians(-38.0), t_dial)
        alid_pivot.rotation_euler = (0.0, alid_angle, 0.0)
        alid_pivot.keyframe_insert("rotation_euler", frame=f)

        bpy.context.view_layer.update()

        # --- Left Arm (Far arm, sage sleeve) IK: Holds TOP suspension ring cleanly from slightly behind-right! ---
        # Wrist stops right at the top ring with zero clipping into the disk below!
        l_target = astro_hold_w + Vector((0.015, 0.025, 0.008))
        pole_L = sh_L_w + Vector((0.28, 0.14, -0.52))  # Graceful downward-outward elbow bend!
        elbow_L, hand_L = solve_2bone_ik(sh_L_w, l_target, rig["L_upper"], rig["L_fore"], pole_L)

        place_limb_between(rig["upper_L"], sh_L_w, elbow_L)
        place_limb_between(rig["fore_L"],  elbow_L, hand_L)
        rig["hand_L"].location = hand_L
        rig["hand_L"].rotation_euler = (astro_hold_w - elbow_L).to_track_quat("Z", "Y").to_euler()
        for k in ("upper_L", "fore_L", "hand_L"):
            rig[k].keyframe_insert("location", frame=f)
            rig[k].keyframe_insert("rotation_euler", frame=f)

        # --- Right Arm (Near arm, coral sleeve + sage forearm) IK: Cradles lower-left rim -> twists alidade cleanly! ---
        # Target sits clearly on the LOWER-LEFT outer rim/alidade tip with explicit -Y clearance so ZERO disk clipping!
        disk_center_w = disk_pivot.matrix_world.translation
        local_dial_pt = Vector((-0.118 * math.cos(alid_angle), -0.048, 0.118 * math.sin(alid_angle) - 0.015))
        dial_grip_w = disk_pivot.matrix_world @ local_dial_pt
        r_rest_w = disk_center_w + Vector((-0.115, -0.055, -0.105))
        r_target = vlerp(r_rest_w, dial_grip_w, t_reach)
        pole_R = sh_R_w + Vector((-0.24, -0.16, -0.56))  # Natural bent elbow downward & slightly forward-left!
        elbow_R, hand_R = solve_2bone_ik(sh_R_w, r_target, rig["L_upper"], rig["L_fore"], pole_R)

        place_limb_between(rig["upper_R"], sh_R_w, elbow_R)
        place_limb_between(rig["fore_R"],  elbow_R, hand_R)
        rig["hand_R"].location = hand_R
        rig["hand_R"].rotation_euler = (r_target - elbow_R).to_track_quat("Z", "Y").to_euler()
        for k in ("upper_R", "fore_R", "hand_R"):
            rig[k].keyframe_insert("location", frame=f)
            rig[k].keyframe_insert("rotation_euler", frame=f)

        # --- Subtle Cinematic Camera Push-In (waist-up 9:16 portrait matching plate_02!) ---
        t_cam = smootherstep((f - 1.0) / (NUM_FRAMES - 1.0))
        cam_loc = vlerp(Vector((0.02, -2.42, 1.46)), Vector((0.04, -2.10, 1.52)), t_cam)
        cam_tgt = vlerp(Vector((-0.02, 0.0, 1.48)),  Vector((0.00, -0.06, 1.56)), t_cam)
        cam.location = cam_loc
        cam.rotation_euler = (cam_tgt - cam_loc).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)


# ---------------------------------------------------------------------------
# Lighting & Fast EEVEE Setup
# ---------------------------------------------------------------------------
def build_lights(col):
    # Warm golden late-afternoon sun key from upper-right (illuminating Mariam's face & gleaming brass!)
    ld_s = bpy.data.lights.new("Sun_Dusk_Key", type="SUN")
    ld_s.energy = 3.0
    ld_s.color = hex_to_linear("#FFE0BA")[:3]
    ld_s.angle = math.radians(8.0)
    sun = bpy.data.objects.new("Sun_Dusk_Key", ld_s)
    sun.rotation_euler = (math.radians(52), math.radians(24), math.radians(-32))
    link_obj(sun, col)

    # Soft blush fill from front-left
    ld_f = bpy.data.lights.new("Area_Blush_Fill", type="AREA")
    ld_f.energy = 145.0
    ld_f.color = hex_to_linear("#FBE5DC")[:3]
    ld_f.size = 3.5
    fill = bpy.data.objects.new("Area_Blush_Fill", ld_f)
    fill.location = (-2.2, -2.0, 2.2)
    fill.rotation_euler = (math.radians(65), 0.0, math.radians(-42))
    link_obj(fill, col)

    # Pastel periwinkle rim light from upper-back-right (separates headscarf & brass silhouette cleanly!)
    ld_r = bpy.data.lights.new("Area_Sky_Rim", type="AREA")
    ld_r.energy = 175.0
    ld_r.color = hex_to_linear("#C4D2FF")[:3]
    ld_r.size = 3.0
    rim = bpy.data.objects.new("Area_Sky_Rim", ld_r)
    rim.location = (2.0, 2.2, 2.8)
    rim.rotation_euler = (math.radians(-48), math.radians(20), math.radians(140))
    link_obj(rim, col)


def configure_eevee_fast(scene):
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 720
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    scene.render.fps = FPS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    scene.eevee.taa_render_samples = 16
    scene.eevee.use_raytracing = False
    scene.eevee.use_shadows = True
    scene.eevee.shadow_ray_count = 1
    scene.eevee.shadow_step_count = 6

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.14


def build_contact_sheet_poster_and_mp4():
    """Encode 72 PNGs -> char_blockout_sighting.mp4, export 9:16 poster F48, and build 4-frame contact sheet."""
    # 1. Copy clean single 9:16 poster frame (Frame 48 — hero sighting pose!)
    f48_src = os.path.join(FRAMES_DIR, "frame_0048.png")
    shutil.copy2(f48_src, POSTER_PATH)
    print(f"[Poster] Saved 9:16 poster frame {POSTER_PATH}")

    # 2. Encode crisp 24fps H.264 MP4
    cmd_mp4 = [
        "/opt/homebrew/bin/ffmpeg", "-y",
        "-framerate", str(FPS),
        "-i", os.path.join(FRAMES_DIR, "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
        "-movflags", "+faststart",
        MP4_PATH,
    ]
    subprocess.run(cmd_mp4, check=True)
    print(f"[Video] Encoded {MP4_PATH}")

    # 3. Build 4-frame contact sheet (F01, F24, F48, F70) side-by-side with crisp parchment frame borders
    pick_frames = [1, 24, 48, 70]
    inputs = []
    for pf in pick_frames:
        inputs.extend(["-i", os.path.join(FRAMES_DIR, f"frame_{pf:04d}.png")])

    cmd_sheet = ["/opt/homebrew/bin/ffmpeg", "-y"] + inputs + [
        "-filter_complex",
        "[0:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p0];"
        "[1:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p1];"
        "[2:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p2];"
        "[3:v]scale=360:640,pad=372:652:6:6:color=0xFAF3E6[p3];"
        "[p0][p1][p2][p3]hstack=inputs=4[out]",
        "-map", "[out]", "-frames:v", "1", "-update", "1", SHEET_PATH
    ]
    subprocess.run(cmd_sheet, check=True)
    print(f"[Contact Sheet] Saved {SHEET_PATH}")

    shutil.rmtree(FRAMES_DIR, ignore_errors=True)


def main():
    t0 = time.time()
    clear_scene()
    scene = bpy.context.scene
    configure_eevee_fast(scene)
    scene.world = build_dusk_sky_world()

    col_char = get_col("01_Scholar_Proxy")
    col_prop = get_col("02_Astrolabe_Proxy")
    col_env  = get_col("03_Terrace_Environment")
    col_cam  = get_col("04_Camera_Lights")

    mats = build_materials()
    rig = build_scholar_rig(col_char, mats)
    astro_root, disk_pivot, alid_pivot = build_astrolabe_proxy(col_prop, mats)
    build_terrace(col_env, mats)
    build_lights(col_cam)

    cd = bpy.data.cameras.new("Cam_Beat04_Sighting")
    cd.lens = 52.0
    cd.clip_start = 0.05
    cd.clip_end = 100.0
    cam = bpy.data.objects.new("Cam_Beat04_Sighting", cd)
    link_obj(cam, col_cam)
    scene.camera = cam

    animate_beat04(rig, astro_root, disk_pivot, alid_pivot, cam)

    scene.frame_set(48)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"[Saved] {BLEND_PATH}")

    t_ren = time.time()
    scene.render.filepath = os.path.join(FRAMES_DIR, "frame_")
    bpy.ops.render.render(animation=True)
    print(f"[Rendered] 72 frames in {time.time() - t_ren:.2f}s")

    build_contact_sheet_poster_and_mp4()
    print(f"[DONE] Deliverable B complete in {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
