"""
Pathfindr Celestial Story Studio — Episode 01: The Astrolabe
Deliverable A: Precision 3D Planispheric Astrolabe + Real HYG Star Vault (Blender 5.3 EEVEE)

Outputs:
  - /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender/ep01_astrolabe_eevee.blend
  - .../renders/astrolabe_hero_assembled.png   (1080x1920, 9:16)
  - .../renders/astrolabe_exploded_layers.png  (1080x1920, 9:16)
  - .../renders/astrolabe_heavens_portal.png   (1080x1920, 9:16)

All astronomical geometry uses exact stereographic projection (South Celestial Pole)
and real HYG stars + constellation vectors from output/celestial-heavens/data/.
"""

import json
import math
import os
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
BASE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/blender"
RENDER_DIR = os.path.join(BASE_DIR, "renders")
BLEND_PATH = os.path.join(BASE_DIR, "ep01_astrolabe_eevee.blend")
DATA_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/data"
NIGHT_JSON = os.path.join(DATA_DIR, "maui_night_2026_12_13_full.json")
CONST_JSON = os.path.join(DATA_DIR, "constellation_sphere_vectors.json")

os.makedirs(RENDER_DIR, exist_ok=True)

# Exact stereographic projection constants (Tropic of Capricorn = R_CAP = 1.0)
OBLIQUITY_DEG = 23.43929
OBLIQUITY_RAD = math.radians(OBLIQUITY_DEG)
R_CAP = 1.000
R_EQ = R_CAP / math.tan(math.radians((90.0 - (-OBLIQUITY_DEG)) / 2.0))   # ~0.6564
R_CAN = R_EQ * math.tan(math.radians((90.0 - OBLIQUITY_DEG) / 2.0))      # ~0.4308
R_ECL = 0.5 * (R_CAP + R_CAN)                                             # ~0.7154
Y_ECL_CENTER = -0.5 * (R_CAP - R_CAN)                                     # ~-0.2846

# Historic Aleppo latitude for Mariam al-Astrulabi's Tympan plate
ALEPPO_LAT_DEG = 36.2021

# 20 bright real northern-sky stars (all dec >= -18 deg -> strictly inside Capricorn ring)
HERO_RETE_STARS = [
    "Sirius", "Arcturus", "Vega", "Capella", "Rigel",
    "Procyon", "Betelgeuse", "Altair", "Aldebaran", "Spica",
    "Pollux", "Deneb", "Regulus", "Alioth", "Mirfak",
    "Alphard", "Hamal", "Diphda", "Alpheratz", "Rasalhague",
]


def hex_to_linear(hex_str):
    """Convert sRGB hex string (#RRGGBB) to linear RGBA tuple for Blender shaders."""
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (s2l(r), s2l(g), s2l(b), 1.0)


# Studio Bible Palette (linear RGBA)
COL_PARCHMENT   = hex_to_linear("#FAF3E6")
COL_BLUSH       = hex_to_linear("#F7E4DC")
COL_TERRACOTTA  = hex_to_linear("#E68473")
COL_DUSTY_ROSE  = hex_to_linear("#D98A9C")
COL_SAGE        = hex_to_linear("#8FB8A6")
COL_PERIWINKLE  = hex_to_linear("#96A6DC")
COL_BRASS       = hex_to_linear("#E2C070")  # Bright warm champagne brass
COL_BRASS_DARK  = hex_to_linear("#B89242")  # Richer warm antique champagne brass
COL_TYMPAN_FACE = hex_to_linear("#F5EBDA")  # Luminous sunlit ivory-champagne satin enamel
COL_ESPRESSO    = hex_to_linear("#2E2421")  # Crisp warm espresso ink
COL_AHSOKA_TEAL = hex_to_linear("#103B4A")
COL_AHSOKA_GOLD = hex_to_linear("#F6CC62")


# ---------------------------------------------------------------------------
# Scene Reset & Collection Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(obj, angle_deg=35.0):
    """Apply smooth shading with crisp machined edge splits at angle_deg (Blender 5.3 clean)."""
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    mod = obj.modifiers.new("AutoSmooth_EdgeSplit", "EDGE_SPLIT")
    mod.use_edge_angle = True
    mod.split_angle = math.radians(angle_deg)
    mod.use_edge_sharp = True


# ---------------------------------------------------------------------------
# Materials (Bright Sunlit Editorial Studio + Luminous Celestial Vault)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    # 1. Champagne Brushed Brass (Hero Metallic)
    mat = bpy.data.materials.new("Mat_Champagne_Brass")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = COL_BRASS
    bsdf.inputs["Metallic"].default_value = 0.94
    bsdf.inputs["Roughness"].default_value = 0.24
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.15
        bsdf.inputs["Coat Roughness"].default_value = 0.12

    # Fine brushed metal noise for roughness + micro bump
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (18.0, 18.0, 4.0)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 14.0
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65
    ramp = nt.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 0.3
    ramp.inputs["From Max"].default_value = 0.7
    ramp.inputs["To Min"].default_value = 0.18
    ramp.inputs["To Max"].default_value = 0.31
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.035
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["brass"] = mat

    # 2. Warm Deeper Champagne Brass (Mater cavity/accents for subtle tonal separation)
    mat_d = mat.copy()
    mat_d.name = "Mat_Brass_Deep"
    for n in mat_d.node_tree.nodes:
        if n.type == "BSDF_PRINCIPLED":
            n.inputs["Base Color"].default_value = COL_BRASS_DARK
            n.inputs["Metallic"].default_value = 0.92
    mats["brass_deep"] = mat_d

    # 3. Satin Ivory-Champagne Tympan Plate (Enamel-on-Brass for crisp engraving readability)
    mat_t = bpy.data.materials.new("Mat_Tympan_Ivory")
    mat_t.use_nodes = True
    nt = mat_t.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = COL_TYMPAN_FACE
    bsdf.inputs["Metallic"].default_value = 0.12
    bsdf.inputs["Roughness"].default_value = 0.36
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25
        bsdf.inputs["Coat Roughness"].default_value = 0.22
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 35.0
    noise.inputs["Detail"].default_value = 5.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    bump.inputs["Distance"].default_value = 0.001
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    mats["tympan_face"] = mat_t

    # 4. Crisp Warm Espresso Engraved Ink
    mat_ink = bpy.data.materials.new("Mat_Espresso_Ink")
    mat_ink.use_nodes = True
    bsdf = mat_ink.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = COL_ESPRESSO
    bsdf.inputs["Metallic"].default_value = 0.05
    bsdf.inputs["Roughness"].default_value = 0.65
    mats["espresso"] = mat_ink

    # 5. Enamel Accents (Terracotta Coral, Sage Celadon, Periwinkle, Star Tip Glint)
    for key, col, rough in [
        ("enamel_coral", COL_TERRACOTTA, 0.22),
        ("enamel_sage", COL_SAGE, 0.24),
        ("enamel_periwinkle", COL_PERIWINKLE, 0.24),
        ("enamel_rose", COL_DUSTY_ROSE, 0.24),
    ]:
        m = bpy.data.materials.new(f"Mat_{key}")
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = col
        b.inputs["Metallic"].default_value = 0.05
        b.inputs["Roughness"].default_value = rough
        if "Coat Weight" in b.inputs:
            b.inputs["Coat Weight"].default_value = 0.55
            b.inputs["Coat Roughness"].default_value = 0.1
        mats[key] = m

    # 6. Star Pointer Tip Jewel (Rich burnished coral-amber jewel pin — crisp against ivory AND teal!)
    m_tip = bpy.data.materials.new("Mat_Star_Tip_Glint")
    m_tip.use_nodes = True
    b = m_tip.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hex_to_linear("#D66D5B")
    b.inputs["Metallic"].default_value = 0.25
    b.inputs["Roughness"].default_value = 0.16
    if "Coat Weight" in b.inputs:
        b.inputs["Coat Weight"].default_value = 0.85
        b.inputs["Coat Roughness"].default_value = 0.08
    b.inputs["Emission Color"].default_value = hex_to_linear("#E8886A")
    b.inputs["Emission Strength"].default_value = 0.45
    mats["star_tip"] = m_tip

    # 7. Tactile Archival Cotton Parchment & Watercolor Paper-Craft Materials (harmonized with plate_01!)
    def make_paper_mat(name, color_rgba, rough=0.86, bump_str=0.14, wash_tint=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = rough
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.18
        tc = nt.nodes.new("ShaderNodeTexCoord")

        # Fine cold-press archival cotton paper tooth + broad watercolor wash variation
        n_grain = nt.nodes.new("ShaderNodeTexNoise")
        n_grain.inputs["Scale"].default_value = 85.0
        n_grain.inputs["Detail"].default_value = 10.0
        n_grain.inputs["Roughness"].default_value = 0.78

        n_wash = nt.nodes.new("ShaderNodeTexNoise")
        n_wash.inputs["Scale"].default_value = 1.6
        n_wash.inputs["Detail"].default_value = 4.0
        n_wash.inputs["Roughness"].default_value = 0.60

        mix_col = nt.nodes.new("ShaderNodeMix")
        mix_col.data_type = "RGBA"
        mix_col.inputs["A"].default_value = color_rgba
        if wash_tint is None:
            wash_tint = (color_rgba[0] * 0.91, color_rgba[1] * 0.89, color_rgba[2] * 0.86, 1.0)
        mix_col.inputs["B"].default_value = wash_tint
        mr_w = nt.nodes.new("ShaderNodeMapRange")
        mr_w.inputs["From Min"].default_value = 0.32
        mr_w.inputs["From Max"].default_value = 0.72
        mr_w.inputs["To Min"].default_value = 0.0
        mr_w.inputs["To Max"].default_value = 0.55

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_str
        bump.inputs["Distance"].default_value = 0.008

        nt.links.new(tc.outputs["Object"], n_grain.inputs["Vector"])
        nt.links.new(tc.outputs["Object"], n_wash.inputs["Vector"])
        nt.links.new(n_wash.outputs["Fac"], mr_w.inputs["Value"])
        nt.links.new(mr_w.outputs["Result"], mix_col.inputs["Factor"])
        nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])
        nt.links.new(n_grain.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        return m

    mats["paper_parchment"]  = make_paper_mat("Mat_Paper_Parchment",  hex_to_linear("#F6EFE0"), 0.88, 0.16, hex_to_linear("#EFE3CD"))
    mats["paper_blush"]      = make_paper_mat("Mat_Paper_Blush",      hex_to_linear("#F5DFD6"), 0.86, 0.14, hex_to_linear("#E8C4B8"))
    mats["paper_coral"]      = make_paper_mat("Mat_Paper_Coral",      hex_to_linear("#E89280"), 0.84, 0.14, hex_to_linear("#D67664"))
    mats["paper_rose"]       = make_paper_mat("Mat_Paper_Rose",       hex_to_linear("#DF99A8"), 0.85, 0.14, hex_to_linear("#C97C8E"))
    mats["paper_sage"]       = make_paper_mat("Mat_Paper_Sage",       hex_to_linear("#96BEAE"), 0.85, 0.14, hex_to_linear("#7CA696"))
    mats["paper_periwinkle"] = make_paper_mat("Mat_Paper_Periwinkle", hex_to_linear("#A2B2E0"), 0.85, 0.14, hex_to_linear("#8698CC"))

    # 8. Exploded Alignment Guide Thread
    m_axis = bpy.data.materials.new("Mat_Axis_Thread")
    m_axis.use_nodes = True
    b = m_axis.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = COL_TERRACOTTA
    b.inputs["Emission Color"].default_value = COL_TERRACOTTA
    b.inputs["Emission Strength"].default_value = 0.7
    mats["axis_thread"] = m_axis

    # 9. Celestial Vault Materials (Ahsoka Deep Teal & Gold)
    # 9a. Deep Teal Nebula Dome Backdrop
    m_dome = bpy.data.materials.new("Mat_Celestial_Dome")
    m_dome.use_nodes = True
    nt = m_dome.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 2.6
    n1.inputs["Detail"].default_value = 6.0
    n1.inputs["Roughness"].default_value = 0.58
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 6.5
    n2.inputs["Detail"].default_value = 4.0
    mix_f = nt.nodes.new("ShaderNodeMix")
    mix_f.data_type = "FLOAT"
    mix_f.inputs["Factor"].default_value = 0.35
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.25
    cr.elements[0].color = hex_to_linear("#08202B")
    cr.elements[1].position = 0.62
    cr.elements[1].color = hex_to_linear("#124454")
    e2 = cr.elements.new(0.84)
    e2.color = hex_to_linear("#1D6676")
    nt.links.new(tc.outputs["Generated"], n1.inputs["Vector"])
    nt.links.new(tc.outputs["Generated"], n2.inputs["Vector"])
    nt.links.new(n1.outputs["Fac"], mix_f.inputs["A"])
    nt.links.new(n2.outputs["Fac"], mix_f.inputs["B"])
    nt.links.new(mix_f.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    mats["celestial_dome"] = m_dome

    # 9b. Luminous Gold Asterism Lines
    m_ast = bpy.data.materials.new("Mat_Asterism_Gold")
    m_ast.use_nodes = True
    nt = m_ast.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = COL_AHSOKA_GOLD
    emit.inputs["Strength"].default_value = 2.6
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    mats["asterism_gold"] = m_ast

    # 9c. Illustrated Constellation Vector Art Filigree (delicate luminous teal-gold etching)
    m_art = bpy.data.materials.new("Mat_Constellation_Art")
    m_art.use_nodes = True
    nt = m_art.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = hex_to_linear("#5CB8C4")
    emit.inputs["Strength"].default_value = 0.92
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    mats["constellation_art"] = m_art

    # 9d. Ecliptic & Equator Celestial Rings (delicate subtle teal-gold coordinate arcs — never overpowering!)
    m_cel_ring = bpy.data.materials.new("Mat_Celestial_Ring")
    m_cel_ring.use_nodes = True
    nt = m_cel_ring.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = hex_to_linear("#9EB8AC")
    emit.inputs["Strength"].default_value = 0.36
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    mats["celestial_ring"] = m_cel_ring

    # 9e. Star Materials (warm gold, blue-white, champagne white, milky way dust)
    for k, hex_c, strength in [
        ("star_gold",  "#FFE394", 6.5),
        ("star_white", "#FFF9EC", 5.5),
        ("star_blue",  "#CFEFFF", 5.8),
        ("star_warm",  "#FFBFA0", 5.8),
        ("mw_dust",    "#59B5C4", 1.1),
    ]:
        ms = bpy.data.materials.new(f"Mat_{k}")
        ms.use_nodes = True
        nt = ms.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = hex_to_linear(hex_c)
        emit.inputs["Strength"].default_value = strength
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
        mats[k] = ms

    return mats


# ---------------------------------------------------------------------------
# Procedural Geometry Helpers (Clean BMesh Builders)
# ---------------------------------------------------------------------------
def build_annulus_bm(bm, r_in, r_out, z_bot, z_top, segs=128, cx=0.0, cy=0.0,
                     a0=0.0, a1=2.0 * math.pi, closed=True, bevel=0.004):
    """Add a beveled flat annulus or arc segment into an existing BMesh."""
    steps = segs if closed else max(4, int(segs * abs(a1 - a0) / (2.0 * math.pi)))
    n_pts = steps if closed else steps + 1

    # 8-vertex chamfered cross-section in (r, z)
    b = min(bevel, (r_out - r_in) * 0.25, (z_top - z_bot) * 0.35)
    profile = [
        (r_in + b, z_top),
        (r_out - b, z_top),
        (r_out, z_top - b),
        (r_out, z_bot + b),
        (r_out - b, z_bot),
        (r_in + b, z_bot),
        (r_in, z_bot + b),
        (r_in, z_top - b),
    ]
    rings = []
    for i in range(n_pts):
        t = i / steps
        ang = a0 + (a1 - a0) * t
        ca, sa = math.cos(ang), math.sin(ang)
        ring = [bm.verts.new((cx + r * ca, cy + r * sa, z)) for (r, z) in profile]
        rings.append(ring)

    np = len(profile)
    limit = steps if closed else steps
    for i in range(limit):
        r0 = rings[i]
        r1 = rings[(i + 1) % n_pts]
        for j in range(np):
            jn = (j + 1) % np
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    if not closed:
        # Cap both ends
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])


def add_ribbon_polyline(bm, pts_xy, z_base, width, height, closed=False):
    """Add a crisp thin raised 3D ribbon strip along a 2D polyline (for engraved lines)."""
    if len(pts_xy) < 2:
        return
    hw = width * 0.5
    n = len(pts_xy)
    left_top, right_top = [], []
    left_bot, right_bot = [], []

    for i in range(n):
        p = Vector((pts_xy[i][0], pts_xy[i][1]))
        if closed:
            p_prev = Vector((pts_xy[(i - 1) % n][0], pts_xy[(i - 1) % n][1]))
            p_next = Vector((pts_xy[(i + 1) % n][0], pts_xy[(i + 1) % n][1]))
            t1 = (p - p_prev)
            t2 = (p_next - p)
        else:
            t1 = (p - Vector(pts_xy[i - 1])) if i > 0 else Vector((0, 0))
            t2 = (Vector(pts_xy[i + 1]) - p) if i < n - 1 else Vector((0, 0))
        if t1.length > 1e-8:
            t1.normalize()
        if t2.length > 1e-8:
            t2.normalize()
        tang = t1 + t2
        if tang.length < 1e-8:
            tang = t2 if t2.length > 1e-8 else (t1 if t1.length > 1e-8 else Vector((1, 0)))
        else:
            tang.normalize()
        norm = Vector((-tang.y, tang.x))
        # Clamp miter
        pl = p + norm * hw
        pr = p - norm * hw
        left_top.append(bm.verts.new((pl.x, pl.y, z_base + height)))
        right_top.append(bm.verts.new((pr.x, pr.y, z_base + height)))
        left_bot.append(bm.verts.new((pl.x, pl.y, z_base)))
        right_bot.append(bm.verts.new((pr.x, pr.y, z_base)))

    seg_count = n if closed else n - 1
    for i in range(seg_count):
        j = (i + 1) % n
        bm.faces.new((left_top[i], right_top[i], right_top[j], left_top[j]))
        bm.faces.new((left_bot[i], left_top[i], left_top[j], left_bot[j]))
        bm.faces.new((right_top[i], right_bot[i], right_bot[j], right_top[j]))
    if not closed:
        bm.faces.new((left_bot[0], right_bot[0], right_top[0], left_top[0]))
        bm.faces.new((right_bot[-1], left_bot[-1], left_top[-1], right_top[-1]))


def make_mesh_obj(name, bm, mat, col, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat is not None:
        obj.data.materials.append(mat)
    link_obj(obj, col)
    if smooth:
        set_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# 1. MATER (Outer Limb + Cavity + 72 Ticks / 24 Hours + Scalloped Throne + Ring)
# ---------------------------------------------------------------------------
def build_mater(col, mats):
    root = bpy.data.objects.new("Astrolabe_Mater_Root", None)
    link_obj(root, col)

    # 1a. Recessed Body & Raised Outer Limb Ring (revolved lathe profile for crisp bevels!)
    bm = bmesh.new()
    segs = 144
    # Profile from center backplate up around outer limb and down into cavity
    r_hub = 0.078
    r_cav = 1.012
    r_out = 1.195
    z_back = -0.105
    z_cav = -0.042
    z_limb = 0.056
    b = 0.008

    # Outer rim + backplate solid profile (closed loop in r, z)
    profile = [
        (r_hub, z_cav),
        (r_cav - 0.004, z_cav),
        (r_cav, z_cav + 0.004),
        (r_cav, z_limb - b),
        (r_cav + b, z_limb),
        (r_out - b, z_limb),
        (r_out, z_limb - b),
        (r_out, z_back + 0.014),
        (r_out - 0.014, z_back),
        (r_hub + 0.006, z_back),
        (r_hub, z_back + 0.006),
    ]
    rings = []
    for i in range(segs):
        ang = 2.0 * math.pi * i / segs
        ca, sa = math.cos(ang), math.sin(ang)
        rings.append([bm.verts.new((r * ca, r * sa, z)) for (r, z) in profile])

    np = len(profile)
    for i in range(segs):
        r0 = rings[i]
        r1 = rings[(i + 1) % segs]
        for j in range(np):
            jn = (j + 1) % np
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    mater_body = make_mesh_obj("Mater_Body", bm, mats["brass"], col, smooth=True)
    mater_body.parent = root

    # 1b. Subtle darker brass cavity floor accent disk (gives depth in exploded view)
    bm_c = bmesh.new()
    build_annulus_bm(bm_c, r_hub + 0.005, r_cav - 0.005, z_cav - 0.001, z_cav + 0.002, segs=96, bevel=0.001)
    cav_disk = make_mesh_obj("Mater_Cavity_Floor", bm_c, mats["brass_deep"], col, smooth=True)
    cav_disk.parent = root

    # 1c. Engraved Limb Scale: 72 x 5-degree ticks, 24 x 15-degree hour marks, concentric border rings
    bm_sc = bmesh.new()
    z_sc = z_limb + 0.0004
    h_sc = 0.0024
    # Concentric border tracks
    for rad, w in [(1.028, 0.0055), (1.072, 0.0045), (1.138, 0.0045), (1.176, 0.0065)]:
        pts = [(rad * math.cos(2 * math.pi * k / 144), rad * math.sin(2 * math.pi * k / 144)) for k in range(144)]
        add_ribbon_polyline(bm_sc, pts, z_sc, w, h_sc, closed=True)

    # 72 ticks (5 deg each) + 24 bold hour ticks (15 deg each)
    for deg in range(0, 360, 5):
        ang = math.radians(deg)
        ca, sa = math.cos(ang), math.sin(ang)
        if deg % 15 == 0:
            # Hour mark: full bold tick across inner + middle track
            r0, r1, w = 1.028, 1.138, 0.0085
            if deg % 90 == 0:
                r1, w = 1.176, 0.011
        else:
            # 5-degree mark: crisp inner track tick
            r0, r1, w = 1.028, 1.072, 0.0045
        add_ribbon_polyline(bm_sc, [(r0 * ca, r0 * sa), (r1 * ca, r1 * sa)], z_sc, w, h_sc, closed=False)

    # 24 small engraved hour diamond pips in outer band (1.157)
    for hr in range(24):
        ang = math.radians(hr * 15.0 + 7.5)
        cx, cy = 1.157 * math.cos(ang), 1.157 * math.sin(ang)
        # Tiny diamond bead
        d = 0.012 if hr % 6 != 0 else 0.016
        pts = [
            (cx + d * math.cos(ang), cy + d * math.sin(ang)),
            (cx - d * 0.65 * math.sin(ang), cy + d * 0.65 * math.cos(ang)),
            (cx - d * math.cos(ang), cy - d * math.sin(ang)),
            (cx + d * 0.65 * math.sin(ang), cy - d * 0.65 * math.cos(ang)),
        ]
        add_ribbon_polyline(bm_sc, pts, z_sc, 0.004, h_sc, closed=True)

    scale_obj = make_mesh_obj("Mater_Limb_Scale", bm_sc, mats["espresso"], col, smooth=False)
    scale_obj.parent = root

    # 1d. 12 Subtle Enamel Cardinal/Hour Jewel Dots on Outer Limb (Terracotta & Sage alternating)
    for idx, mat_key in [(0, "enamel_coral"), (90, "enamel_coral"), (180, "enamel_coral"), (270, "enamel_coral"),
                         (30, "enamel_sage"), (60, "enamel_sage"), (120, "enamel_sage"), (150, "enamel_sage"),
                         (210, "enamel_sage"), (240, "enamel_sage"), (300, "enamel_sage"), (330, "enamel_sage")]:
        ang = math.radians(idx)
        bm_dot = bmesh.new()
        bmesh.ops.create_uvsphere(bm_dot, u_segments=16, v_segments=10, radius=0.014)
        for v in bm_dot.verts:
            v.co.z *= 0.45
            v.co.x += 1.157 * math.cos(ang)
            v.co.y += 1.157 * math.sin(ang)
            v.co.z += z_limb + 0.002
        dot_obj = make_mesh_obj(f"Mater_Jewel_{idx}", bm_dot, mats[mat_key], col, smooth=True)
        dot_obj.parent = root

    # 1e. Scalloped Islamic Throne (Kursi) at +Y (y = 1.14 .. 1.56)
    bm_th = bmesh.new()
    # Smooth symmetrical scalloped foliate profile (right half then mirrored left half)
    right_pts = [
        (0.42, 1.09),
        (0.38, 1.17),
        (0.35, 1.24),
        (0.30, 1.27),
        (0.24, 1.25),
        (0.22, 1.32),
        (0.18, 1.38),
        (0.13, 1.40),
        (0.11, 1.47),
        (0.08, 1.53),
        (0.04, 1.565),
        (0.00, 1.575),
    ]
    outline = list(right_pts)
    for x, y in reversed(right_pts[:-1]):
        outline.append((-x, y))

    # Build thick chamfered throne slab by extruding with bevel
    z0, z1 = z_back + 0.012, z_limb - 0.004
    v_bot = [bm_th.verts.new((x, y, z0)) for (x, y) in outline]
    v_top = [bm_th.verts.new((x, y, z1)) for (x, y) in outline]
    f_bot = bm_th.faces.new(list(reversed(v_bot)))
    f_top = bm_th.faces.new(v_top)
    n_o = len(outline)
    for i in range(n_o):
        j = (i + 1) % n_o
        bm_th.faces.new((v_bot[i], v_bot[j], v_top[j], v_top[i]))
    bmesh.ops.recalc_face_normals(bm_th, faces=bm_th.faces)
    bmesh.ops.bevel(bm_th, geom=list(bm_th.edges), offset=0.008, segments=2, affect='EDGES')

    throne_obj = make_mesh_obj("Mater_Throne_Kursi", bm_th, mats["brass"], col, smooth=True)
    throne_obj.parent = root

    # Decorative engraved filigree scroll + blush terracotta enamel cabochon on the Throne
    bm_tf = bmesh.new()
    # Graceful symmetrical botanical arabesque curves sitting cleanly INSIDE scalloped throne face
    for sign in (-1.0, 1.0):
        pts1 = [(sign * (0.20 * (1 - t) + 0.04 * math.sin(t * math.pi)),
                 1.22 + 0.22 * t) for t in [k / 16.0 for k in range(17)]]
        add_ribbon_polyline(bm_tf, pts1, z1 + 0.0005, 0.0065, 0.003, closed=False)
        # Small trefoil curl inside throne lobes
        pts2 = [(sign * (0.125 + 0.042 * math.cos(a)), 1.29 + 0.042 * math.sin(a))
                for a in [k * 2 * math.pi / 20 for k in range(20)]]
        add_ribbon_polyline(bm_tf, pts2, z1 + 0.0005, 0.0055, 0.003, closed=True)
    tf_obj = make_mesh_obj("Mater_Throne_Filigree", bm_tf, mats["espresso"], col, smooth=False)
    tf_obj.parent = root

    # Central Throne Bezel-Set Faceted Terracotta Gemstone Medallion (crisp octagonal gem + brass bezel!)
    bm_bez_m = bmesh.new()
    build_annulus_bm(bm_bez_m, 0.044, 0.056, z1 - 0.002, z1 + 0.014, segs=8, cx=0.0, cy=1.355, bevel=0.003)
    bez_m_obj = make_mesh_obj("Mater_Throne_Gem_Bezel", bm_bez_m, mats["brass_deep"], col, smooth=False)
    bez_m_obj.parent = root

    bm_med = bmesh.new()
    # Faceted octagonal table-cut gemstone crown
    bmesh.ops.create_cone(bm_med, cap_ends=True, cap_tris=False, segments=8,
                          radius1=0.046, radius2=0.028, depth=0.018,
                          matrix=Matrix.Translation((0.0, 1.355, z1 + 0.012)))
    med_obj = make_mesh_obj("Mater_Throne_Medallion", bm_med, mats["enamel_coral"], col, smooth=False)
    med_obj.parent = root

    # 1f. Shackle (U-clevis + pivot rivet) & Beveled Suspension Ring at apex
    z_mid = 0.5 * (z0 + z1)
    # Pivot boss on throne tip
    bm_sh = bmesh.new()
    # U-clevis arms
    for dz in (-0.062, 0.062):
        # Straps on front and back of throne apex
        pts_arm = [
            (-0.042, 1.50), (0.042, 1.50), (0.036, 1.66), (0.0, 1.695), (-0.036, 1.66)
        ]
        # Simple clean extruded shackle plate
        vb = [bm_sh.verts.new((x, y, z_mid + dz - 0.012)) for (x, y) in pts_arm]
        vt = [bm_sh.verts.new((x, y, z_mid + dz + 0.012)) for (x, y) in pts_arm]
        bm_sh.faces.new(list(reversed(vb)))
        bm_sh.faces.new(vt)
        for i in range(len(pts_arm)):
            j = (i + 1) % len(pts_arm)
            bm_sh.faces.new((vb[i], vb[j], vt[j], vt[i]))
    # Top bridge cylinder connecting shackle arms
    m_bridge = Matrix.Translation((0.0, 1.665, z_mid))
    bmesh.ops.create_cone(bm_sh, cap_ends=True, cap_tris=False, segments=24,
                          radius1=0.026, radius2=0.026, depth=0.145, matrix=m_bridge)
    # Lower pivot rivet pin through throne tip
    m_rivet = Matrix.Translation((0.0, 1.535, z_mid))
    bmesh.ops.create_cone(bm_sh, cap_ends=True, cap_tris=False, segments=24,
                          radius1=0.022, radius2=0.022, depth=0.155, matrix=m_rivet)
    shackle_obj = make_mesh_obj("Mater_Shackle", bm_sh, mats["brass_deep"], col, smooth=True)
    shackle_obj.parent = root

    # Suspension Ring (elegant chamfered torus standing in XY plane, threaded through shackle)
    bm_ring = bmesh.new()
    r_maj = 0.165
    r_min = 0.024
    cy_ring = 1.665 + r_maj - 0.018
    u_seg, v_seg = 64, 16
    t_rings = []
    for i in range(u_seg):
        u = 2.0 * math.pi * i / u_seg
        cu, su = math.cos(u), math.sin(u)
        r_ring = []
        for j in range(v_seg):
            v = 2.0 * math.pi * j / v_seg
            rr = r_maj + r_min * math.cos(v)
            zz = z_mid + r_min * math.sin(v)
            r_ring.append(bm_ring.verts.new((rr * cu, cy_ring + rr * su, zz)))
        t_rings.append(r_ring)
    for i in range(u_seg):
        r0 = t_rings[i]
        r1 = t_rings[(i + 1) % u_seg]
        for j in range(v_seg):
            jn = (j + 1) % v_seg
            bm_ring.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    ring_obj = make_mesh_obj("Mater_Suspension_Ring", bm_ring, mats["brass"], col, smooth=True)
    ring_obj.parent = root

    return root


# ---------------------------------------------------------------------------
# 2. TYMPAN (Climate Plate — Exact Aleppo 36.2°N Stereographic Coordinate Grid)
# ---------------------------------------------------------------------------
def project_alt_az(alt_deg, az_deg, lat_deg=ALEPPO_LAT_DEG):
    """Exact stereographic projection from South Celestial Pole onto Tympan plane.
    South meridian -> +Y (toward Throne), East -> -X, West -> +X."""
    a = math.radians(alt_deg)
    A = math.radians(az_deg)
    phi = math.radians(lat_deg)

    sin_dec = math.sin(a) * math.sin(phi) + math.cos(a) * math.cos(phi) * math.cos(A)
    cos_dec_cos_H = math.sin(a) * math.cos(phi) - math.cos(a) * math.sin(phi) * math.cos(A)
    cos_dec_sin_H = -math.cos(a) * math.sin(A)

    denom = 1.0 + sin_dec
    if denom < 1e-6:
        return None
    # r = R_EQ * cos_dec / (1 + sin_dec); x = r * sin_H, y = r * cos_H
    x = R_EQ * cos_dec_sin_H / denom
    y = R_EQ * cos_dec_cos_H / denom
    return (x, y)


def clip_polyline_to_circle(pts, r_max):
    """Split a polyline into smooth segments lying inside r <= r_max (with exact boundary intersections)."""
    segments = []
    cur = []

    def inside(p):
        return p is not None and (p[0] * p[0] + p[1] * p[1]) <= r_max * r_max

    def intersect(p0, p1):
        # Binary search for exact boundary crossing
        lo, hi = 0.0, 1.0
        in0 = inside(p0)
        for _ in range(16):
            mid = 0.5 * (lo + hi)
            pm = (p0[0] + (p1[0] - p0[0]) * mid, p0[1] + (p1[1] - p0[1]) * mid)
            if inside(pm) == in0:
                lo = mid
            else:
                hi = mid
        t = 0.5 * (lo + hi)
        return (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t)

    for i, p in enumerate(pts):
        if p is None:
            if len(cur) >= 2:
                segments.append(cur)
            cur = []
            continue
        if inside(p):
            if not cur and i > 0 and pts[i - 1] is not None and not inside(pts[i - 1]):
                cur.append(intersect(pts[i - 1], p))
            cur.append(p)
        else:
            if cur:
                cur.append(intersect(pts[i - 1], p))
                if len(cur) >= 2:
                    segments.append(cur)
                cur = []
    if len(cur) >= 2:
        segments.append(cur)
    return segments


def build_tympan(col, mats):
    root = bpy.data.objects.new("Astrolabe_Tympan_Root", None)
    link_obj(root, col)

    r_plate = 1.004
    r_hole = 0.078
    z_bot = -0.036
    z_top = 0.000

    # 2a. Brass rim & underside + Luminous Ivory-Champagne top face (separate material slot!)
    bm = bmesh.new()
    build_annulus_bm(bm, r_hole, r_plate, z_bot, z_top, segs=128, bevel=0.004)
    # Assign material slot 0 = brass, slot 1 = tympan_face for upward-facing top cap!
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z > 0.85 and f.calc_center_median().z > z_top - 0.003:
            f.material_index = 1
        else:
            f.material_index = 0

    mesh = bpy.data.meshes.new("Tympan_Plate")
    bm.to_mesh(mesh)
    bm.free()
    plate_obj = bpy.data.objects.new("Tympan_Plate", mesh)
    plate_obj.data.materials.append(mats["brass"])
    plate_obj.data.materials.append(mats["tympan_face"])
    link_obj(plate_obj, col)
    set_smooth(plate_obj)
    plate_obj.parent = root

    # Registration locking tab at +Y top edge (fits cleanly inside r_cav = 1.012 with zero clipping!)
    bm_tab = bmesh.new()
    v_tab = [
        (-0.036, r_plate - 0.014), (0.036, r_plate - 0.014),
        (0.028, r_plate + 0.006), (-0.028, r_plate + 0.006)
    ]
    vb = [bm_tab.verts.new((x, y, z_bot + 0.004)) for x, y in v_tab]
    vt = [bm_tab.verts.new((x, y, z_top - 0.004)) for x, y in v_tab]
    bm_tab.faces.new(list(reversed(vb)))
    bm_tab.faces.new(vt)
    for i in range(4):
        j = (i + 1) % 4
        bm_tab.faces.new((vb[i], vb[j], vt[j], vt[i]))
    tab_obj = make_mesh_obj("Tympan_Registration_Tab", bm_tab, mats["brass"], col, smooth=False)
    tab_obj.parent = root

    # 2b. Engraved Stereographic Grid in Crisp Warm Espresso Ink + Coral Horizon/Equator highlights
    bm_ink = bmesh.new()
    bm_accent = bmesh.new()
    z_eng = z_top + 0.0004
    h_eng = 0.0022
    r_clip = r_plate - 0.014

    # Outer rim border ring
    pts_outer = [(r_clip * math.cos(2 * math.pi * k / 128), r_clip * math.sin(2 * math.pi * k / 128)) for k in range(128)]
    add_ribbon_polyline(bm_ink, pts_outer, z_eng, 0.0065, h_eng, closed=True)

    # Tropics of Cancer & Equator (warm coral/espresso reference circles)
    for rad, target_bm, w in [(R_EQ, bm_accent, 0.0065), (R_CAN, bm_ink, 0.0055)]:
        pts = [(rad * math.cos(2 * math.pi * k / 128), rad * math.sin(2 * math.pi * k / 128)) for k in range(128)]
        add_ribbon_polyline(target_bm, pts, z_eng, w, h_eng, closed=True)

    # Meridian (N-S) & Prime Vertical (E-W) axes
    add_ribbon_polyline(bm_ink, [(0.0, -r_clip), (0.0, -r_hole - 0.01)], z_eng, 0.0055, h_eng)
    add_ribbon_polyline(bm_ink, [(0.0, r_hole + 0.01), (0.0, r_clip)], z_eng, 0.0055, h_eng)
    add_ribbon_polyline(bm_ink, [(-r_clip, 0.0), (-r_hole - 0.01, 0.0)], z_eng, 0.005, h_eng)
    add_ribbon_polyline(bm_ink, [(r_hole + 0.01, 0.0), (r_clip, 0.0)], z_eng, 0.005, h_eng)

    # Altitude Almucantars (0° Horizon bold + every 6° up to 84°)
    for alt in range(0, 88, 6):
        pts = [project_alt_az(alt, az) for az in range(0, 362, 2)]
        segs = clip_polyline_to_circle(pts, r_clip)
        for seg in segs:
            if alt == 0:
                # Horizon: bold espresso + delicate terracotta accent line slightly proud
                add_ribbon_polyline(bm_ink, seg, z_eng, 0.011, h_eng, closed=False)
                add_ribbon_polyline(bm_accent, seg, z_eng + 0.0005, 0.005, h_eng, closed=False)
            elif alt % 18 == 0:
                add_ribbon_polyline(bm_ink, seg, z_eng, 0.0068, h_eng, closed=False)
            else:
                add_ribbon_polyline(bm_ink, seg, z_eng, 0.0040, h_eng, closed=False)

    # Azimuth Curves (every 15° radiating from Zenith down to Horizon alt=0°)
    for az in range(0, 360, 15):
        pts = [project_alt_az(alt, az) for alt in range(0, 91, 2)]
        segs = clip_polyline_to_circle(pts, r_clip)
        for seg in segs:
            w = 0.0052 if az % 45 == 0 else 0.0034
            add_ribbon_polyline(bm_ink, seg, z_eng, w, h_eng, closed=False)

    # Unequal Planetary Hour Arcs below the horizon (12 divisions of nocturnal arcs on Cancer, Equator, Capricorn)
    # Compute horizon intersection angle H_hor(dec) for each reference circle: cos(H_hor) = -tan(lat)*tan(dec)
    phi = math.radians(ALEPPO_LAT_DEG)
    ref_circles = [
        (R_CAN, math.radians(OBLIQUITY_DEG)),
        (R_EQ, 0.0),
        (r_clip, math.radians(-OBLIQUITY_DEG)),
    ]
    # For each k = 1..11, find 3 points on the 3 circles dividing the below-horizon arc into 12 equal parts
    # Below horizon is centered around H = pi (North, -Y)
    hour_pts_per_k = {k: [] for k in range(1, 12)}
    for rad, dec_r in ref_circles:
        cos_h = max(-0.999, min(0.999, -math.tan(phi) * math.tan(dec_r)))
        h_hor = math.acos(cos_h)  # half-day arc from South (+Y)
        # Nocturnal arc spans H from h_hor to (2*pi - h_hor)
        night_span = 2.0 * math.pi - 2.0 * h_hor
        for k in range(1, 12):
            H = h_hor + night_span * (k / 12.0)
            hour_pts_per_k[k].append((rad * math.sin(H), rad * math.cos(H)))

    for k in range(1, 12):
        p1, p2, p3 = hour_pts_per_k[k]
        # Fit exact circular arc through p1, p2, p3
        ax, ay = p1
        bx, by = p2
        cx, cy = p3
        d = 2.0 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
        if abs(d) < 1e-6:
            pts_arc = [p1, p2, p3]
        else:
            ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d
            uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d
            rad_c = math.hypot(ax - ux, ay - uy)
            a1 = math.atan2(ay - uy, ax - ux)
            a2 = math.atan2(by - uy, bx - ux)
            a3 = math.atan2(cy - uy, cx - ux)

            # Unwrap a2, a3 relative to a1 along shortest path through a2
            def unwrap(base, ang):
                while ang - base > math.pi:
                    ang -= 2 * math.pi
                while ang - base < -math.pi:
                    ang += 2 * math.pi
                return ang

            a2 = unwrap(a1, a2)
            a3 = unwrap(a2, a3)
            pts_arc = [(ux + rad_c * math.cos(a1 + (a3 - a1) * t / 24.0),
                        uy + rad_c * math.sin(a1 + (a3 - a1) * t / 24.0)) for t in range(25)]
        for seg in clip_polyline_to_circle(pts_arc, r_clip):
            add_ribbon_polyline(bm_ink, seg, z_eng, 0.0042, h_eng, closed=False)

    # Zenith jewel marker
    zx, zy = project_alt_az(90.0, 0.0)
    pts_z = [(zx + 0.022 * math.cos(2 * math.pi * k / 24), zy + 0.022 * math.sin(2 * math.pi * k / 24)) for k in range(24)]
    add_ribbon_polyline(bm_accent, pts_z, z_eng + 0.0005, 0.006, h_eng, closed=True)

    ink_obj = make_mesh_obj("Tympan_Engraving_Ink", bm_ink, mats["espresso"], col, smooth=False)
    ink_obj.parent = root
    acc_obj = make_mesh_obj("Tympan_Engraving_Coral", bm_accent, mats["enamel_coral"], col, smooth=False)
    acc_obj.parent = root

    return root


# ---------------------------------------------------------------------------
# 3. RETE (Pierced Star Map + Exact Ecliptic Ring + 20 REAL HYG Star Pointers)
# ---------------------------------------------------------------------------
def project_star_ra_dec(ra_deg, dec_deg):
    """Exact stereographic projection of (RA, dec) onto Rete plane."""
    r = R_EQ * math.tan(math.radians((90.0 - dec_deg) / 2.0))
    ang = math.radians(ra_deg)
    return (r * math.cos(ang), r * math.sin(ang))


def project_ecliptic_lon(lon_deg):
    """Exact stereographic projection of ecliptic longitude lambda onto Rete plane."""
    lam = math.radians(lon_deg)
    sin_dec = math.sin(OBLIQUITY_RAD) * math.sin(lam)
    dec_deg = math.degrees(math.asin(max(-1.0, min(1.0, sin_dec))))
    ra_rad = math.atan2(math.cos(OBLIQUITY_RAD) * math.sin(lam), math.cos(lam))
    return project_star_ra_dec(math.degrees(ra_rad), dec_deg)


def add_sculpted_pointer(bm, base_xy, tip_xy, z_bot, z_top, curve_sign=1.0, base_w=0.030):
    """Build a sculpted Islamic astrolabe curved flame/dagger brass star pointer
    with raised central beveled ridge, tapering cleanly to a razor point at tip_xy."""
    p0 = Vector((base_xy[0], base_xy[1]))
    p3 = Vector((tip_xy[0], tip_xy[1]))
    delta = p3 - p0
    L = delta.length
    if L < 0.015:
        return
    u = delta / L
    v_perp = Vector((-u.y, u.x)) * curve_sign

    # Slight embed into parent ring at base so zero gap ever appears
    p_start = p0 - u * 0.018
    # Graceful S-flame cubic Bezier control points
    c1 = p0 + u * (L * 0.30) + v_perp * (min(0.055, L * 0.24))
    c2 = p0 + u * (L * 0.68) - v_perp * (min(0.032, L * 0.14))

    steps = 16
    z_mid = 0.5 * (z_bot + z_top)
    z_ridge = z_top + 0.006  # Subtle raised central spine catches golden highlights!

    rings = []
    for i in range(steps):
        t = i / float(steps)
        mt = 1.0 - t
        # Cubic Bezier point
        pt = (mt ** 3) * p_start + 3 * (mt ** 2) * t * c1 + 3 * mt * (t ** 2) * c2 + (t ** 3) * p3
        # Tangent
        tang = (3 * (mt ** 2) * (c1 - p_start) +
                6 * mt * t * (c2 - c1) +
                3 * (t ** 2) * (p3 - c2))
        if tang.length < 1e-6:
            tang = u
        else:
            tang.normalize()
        nrm = Vector((-tang.y, tang.x))

        # Sculpted width profile: collar swell near base, graceful taper toward tip
        collar = 0.28 * math.exp(-((t - 0.18) / 0.11) ** 2)
        hw = base_w * (0.52 * (1.0 - t) ** 1.15 + collar * (1.0 - t))
        hw = max(0.0025, hw)

        zr = z_top + (z_ridge - z_top) * (1.0 - t * 0.6)
        zb = z_bot + (z_mid - z_bot) * (t * 0.55)

        # Diamond 4-vertex cross section (top ridge, right edge, bottom ridge, left edge)
        vt = bm.verts.new((pt.x, pt.y, zr))
        vr = bm.verts.new((pt.x + nrm.x * hw, pt.y + nrm.y * hw, z_mid))
        vb = bm.verts.new((pt.x, pt.y, zb))
        vl = bm.verts.new((pt.x - nrm.x * hw, pt.y - nrm.y * hw, z_mid))
        rings.append((vt, vr, vb, vl))

    # Razor tip vertex at EXACT star coordinate!
    v_tip = bm.verts.new((p3.x, p3.y, z_mid + 0.002))

    # Bridge rings
    for i in range(steps - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(4):
            jn = (j + 1) % 4
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    # Cap base
    bm.faces.new((rings[0][0], rings[0][3], rings[0][2], rings[0][1]))
    # Taper to exact star tip
    rl = rings[-1]
    for j in range(4):
        jn = (j + 1) % 4
        bm.faces.new((rl[j], rl[jn], v_tip))


def add_flat_strut(bm, p_start_xy, p_end_xy, width, z_bot, z_top, arch_offset=0.0):
    """Build a clean chamfered structural brass strut between two XY points (optional slight curve)."""
    p0 = Vector(p_start_xy)
    p2 = Vector(p_end_xy)
    delta = p2 - p0
    L = delta.length
    if L < 1e-4:
        return
    u = delta / L
    nrm = Vector((-u.y, u.x))
    p1 = 0.5 * (p0 + p2) + nrm * arch_offset

    steps = 12
    hw = width * 0.5
    b = min(0.004, hw * 0.3, (z_top - z_bot) * 0.3)
    rings = []
    for i in range(steps + 1):
        t = i / float(steps)
        mt = 1.0 - t
        pt = (mt * mt) * p0 + 2 * mt * t * p1 + (t * t) * p2
        tang = 2 * mt * (p1 - p0) + 2 * t * (p2 - p1)
        tang.normalize()
        n = Vector((-tang.y, tang.x))
        # 6-vertex chamfered bar cross section
        prof = [
            (-hw + b, z_top), (hw - b, z_top),
            (hw, 0.5 * (z_top + z_bot)),
            (hw - b, z_bot), (-hw + b, z_bot),
            (-hw, 0.5 * (z_top + z_bot)),
        ]
        rings.append([bm.verts.new((pt.x + n.x * d, pt.y + n.y * d, z)) for d, z in prof])
    for i in range(steps):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(6):
            jn = (j + 1) % 6
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])


def build_rete(col, mats, stars_data):
    root = bpy.data.objects.new("Astrolabe_Rete_Root", None)
    link_obj(root, col)

    z_bot = 0.012
    z_top = 0.038

    bm = bmesh.new()

    # 3a. Outer Capricorn Rim Ring (slender structural outer ring r = 0.942 .. 0.996)
    build_annulus_bm(bm, 0.942, 0.996, z_bot, z_top, segs=128, bevel=0.0045)

    # 3b. Off-center Ecliptic Ring (R_ECL = 0.7154, center = (0, Y_ECL_CENTER))
    r_ecl_in = R_ECL - 0.044
    r_ecl_out = R_ECL + 0.044
    build_annulus_bm(bm, r_ecl_in, r_ecl_out, z_bot - 0.001, z_top + 0.002, segs=128,
                     cx=0.0, cy=Y_ECL_CENTER, bevel=0.0045)

    # 3c. Central Polar Hub Ring (around North Celestial Pole pin)
    build_annulus_bm(bm, 0.080, 0.145, z_bot, z_top + 0.002, segs=48, bevel=0.004)

    # 3d. Classic Islamic Equatorial Support Arc (exact 0° to 180° joining Ecliptic at equinoxes — ZERO floating stubs!)
    build_annulus_bm(bm, R_EQ - 0.020, R_EQ + 0.020, z_bot + 0.001, z_top - 0.001, segs=80,
                     a0=math.radians(0.0), a1=math.radians(180.0), closed=False, bevel=0.003)

    # 3d2. Slender Inner Circumpolar Support Ring (r = 0.258..0.284) so northern stars sprout cleanly without hub bunching!
    build_annulus_bm(bm, 0.258, 0.284, z_bot + 0.002, z_top - 0.002, segs=64, bevel=0.0025)

    # 3e. Graceful Structural Openwork Struts (connecting Hub -> Circumpolar Ring -> Ecliptic -> Equatorial Arc -> Capricorn Rim)
    # 1) Equinoctial horizontal bar (East-West, passing straight through hub to ecliptic/equator equinoxes & outer rim)
    add_flat_strut(bm, (-0.965, 0.0), (-0.125, 0.0), 0.030, z_bot, z_top, arch_offset=0.0)
    add_flat_strut(bm, (0.125, 0.0), (0.965, 0.0), 0.030, z_bot, z_top, arch_offset=0.0)
    # 2) Solstitial vertical bar (upper hub -> Cancer tangent -> equatorial arc -> upper rim; lower hub -> lower rim)
    add_flat_strut(bm, (0.0, 0.125), (0.0, 0.435), 0.030, z_bot, z_top)
    add_flat_strut(bm, (0.0, 0.435), (0.0, 0.965), 0.026, z_bot, z_top)
    add_flat_strut(bm, (0.0, -0.125), (0.0, -0.965), 0.026, z_bot, z_top)
    # 3) Two delicate upper diagonal arch struts linking equatorial arc to outer rim
    for ang_deg in (45.0, 135.0):
        a = math.radians(ang_deg)
        p_in = (R_EQ * math.cos(a), R_EQ * math.sin(a))
        p_out = (0.965 * math.cos(a), 0.965 * math.sin(a))
        add_flat_strut(bm, p_in, p_out, 0.024, z_bot + 0.001, z_top - 0.001)

    # 3f. 20 REAL Bright Star Pointers from HYG Dataset!
    stars_by_name = {s["proper"]: s for s in stars_data if s.get("proper")}
    star_tip_positions = []

    # Candidate anchor circles (clean concentric/ecliptic rings — NEVER bunching onto the tiny center hub!)
    anchor_rings = [
        ("ecliptic",    0.0, Y_ECL_CENTER, R_ECL, 0.0, 360.0),
        ("capricorn",   0.0, 0.0,          0.968, 0.0, 360.0),
        ("equator_arc", 0.0, 0.0,          R_EQ,  2.0, 178.0),
        ("circumpolar", 0.0, 0.0,          0.271, 0.0, 360.0),
    ]

    for idx, name in enumerate(HERO_RETE_STARS):
        s = stars_by_name.get(name)
        if not s:
            continue
        sx, sy = project_star_ra_dec(s["ra_deg"], s["dec_deg"])
        best_anchor = None
        best_score = 1e9
        for rname, cx, cy, rr, a0, a1 in anchor_rings:
            dx, dy = sx - cx, sy - cy
            d_c = math.hypot(dx, dy)
            if d_c < 1e-5:
                continue
            ang_deg = math.degrees(math.atan2(dy, dx)) % 360.0
            if not (a0 <= ang_deg <= a1):
                continue
            ax = cx + rr * dx / d_c
            ay = cy + rr * dy / d_c
            dist = math.hypot(sx - ax, sy - ay)
            if dist < 0.048:
                # Star sits close to ring — sprout gracefully at a clean 16° tangential offset!
                tang_ang = math.radians(ang_deg + (16.0 if idx % 2 == 0 else -16.0))
                ax = cx + rr * math.cos(tang_ang)
                ay = cy + rr * math.sin(tang_ang)
                dist = math.hypot(sx - ax, sy - ay)
            score = abs(dist - 0.145)
            if rname == "ecliptic":
                score *= 0.82
            if score < best_score:
                best_score = score
                best_anchor = (ax, ay)

        if best_anchor is not None:
            curve_sign = 1.0 if (idx % 2 == 0) else -1.0
            add_sculpted_pointer(bm, best_anchor, (sx, sy), z_bot + 0.002, z_top + 0.003,
                                 curve_sign=curve_sign, base_w=0.038)
            star_tip_positions.append((name, sx, sy, s["mag"]))

    rete_obj = make_mesh_obj("Rete_Openwork_Brass", bm, mats["brass"], col, smooth=True)
    rete_obj.parent = root

    # 3g. Engraved 12 Zodiac Sectors & 10-degree Decan Ticks on the Ecliptic Ring!
    bm_ec = bmesh.new()
    z_ec = z_top + 0.0025
    h_ec = 0.0022
    # Inner & outer engraved border circles of ecliptic
    for rad in (r_ecl_in + 0.009, r_ecl_out - 0.009):
        pts = [(rad * math.cos(2 * math.pi * k / 128), Y_ECL_CENTER + rad * math.sin(2 * math.pi * k / 128))
               for k in range(128)]
        add_ribbon_polyline(bm_ec, pts, z_ec, 0.0042, h_ec, closed=True)

    # Exact stereographic ticks every 10° of ecliptic longitude (bold every 30° = 12 Zodiac signs!)
    for lon in range(0, 360, 10):
        px, py = project_ecliptic_lon(lon)
        # Direction from ecliptic circle center through exact projected longitude point
        vx, vy = px - 0.0, py - Y_ECL_CENTER
        vl = math.hypot(vx, vy)
        ux, uy = vx / vl, vy / vl
        if lon % 30 == 0:
            r0, r1, w = r_ecl_in + 0.006, r_ecl_out - 0.006, 0.0085
        else:
            r0, r1, w = r_ecl_in + 0.008, r_ecl_in + 0.030, 0.0040
        p_in = (r0 * ux, Y_ECL_CENTER + r0 * uy)
        p_out = (r1 * ux, Y_ECL_CENTER + r1 * uy)
        add_ribbon_polyline(bm_ec, [p_in, p_out], z_ec, w, h_ec, closed=False)

    ec_obj = make_mesh_obj("Rete_Ecliptic_Zodiac_Ticks", bm_ec, mats["espresso"], col, smooth=False)
    ec_obj.parent = root

    # 3h. 12 Subtle Enamel Zodiac Sector Dots (alternating Blush Coral, Sage, Periwinkle around Ecliptic!)
    zodiac_mats = ["enamel_coral", "enamel_sage", "enamel_periwinkle", "enamel_rose"]
    for z_idx in range(12):
        lon_mid = z_idx * 30.0 + 15.0
        px, py = project_ecliptic_lon(lon_mid)
        vx, vy = px, py - Y_ECL_CENTER
        vl = math.hypot(vx, vy)
        ux, uy = vx / vl, vy / vl
        mx = (R_ECL + 0.008) * ux
        my = Y_ECL_CENTER + (R_ECL + 0.008) * uy
        bm_z = bmesh.new()
        bmesh.ops.create_uvsphere(bm_z, u_segments=14, v_segments=8, radius=0.0115)
        for v in bm_z.verts:
            v.co.z *= 0.38
            v.co.x += mx
            v.co.y += my
            v.co.z += z_top + 0.003
        zdot = make_mesh_obj(f"Rete_Zodiac_Dot_{z_idx:02d}", bm_z, mats[zodiac_mats[z_idx % 4]], col, smooth=True)
        zdot.parent = root

    # 3i. Burnished Coral-Gold Star-Point Jewel Pins + Dark Espresso Rim Collar at exact tips of all 20 real stars!
    bm_tips = bmesh.new()
    bm_collars = bmesh.new()
    for name, sx, sy, mag in star_tip_positions:
        rad_tip = 0.017 if mag < 0.2 else (0.0145 if mag < 1.0 else 0.0125)
        z_tip = z_top + 0.003
        # Dark espresso collar setting beneath jewel so it pops cleanly on light ivory Tympan!
        bmesh.ops.create_cone(bm_collars, cap_ends=True, cap_tris=False, segments=14,
                              radius1=rad_tip * 1.32, radius2=rad_tip * 1.18, depth=0.006,
                              matrix=Matrix.Translation((sx, sy, z_tip - 0.002)))
        bmesh.ops.create_uvsphere(bm_tips, u_segments=14, v_segments=10, radius=rad_tip,
                                  matrix=Matrix.Translation((sx, sy, z_tip + 0.003)))
    collars_obj = make_mesh_obj("Rete_Real_Star_Settings", bm_collars, mats["espresso"], col, smooth=True)
    collars_obj.parent = root
    tips_obj = make_mesh_obj("Rete_Real_Star_Tips", bm_tips, mats["star_tip"], col, smooth=True)
    tips_obj.parent = root

    print(f"[Rete] Built {len(star_tip_positions)} real HYG stereographic star pointers: {[t[0] for t in star_tip_positions]}")
    return root


# ---------------------------------------------------------------------------
# 4. ALIDADE (Rotating Sighting Rule with Twin Pierced Pinhole Vanes)
# ---------------------------------------------------------------------------
def build_pierced_vane(bm, x_center, z_base, height=0.23, width_y=0.14, thick_x=0.022):
    """Build a single upright sighting vane (pinnule) with an ACTUAL pierced circular pinhole
    through its X-thickness (built cleanly as a 2D ring-to-rect mesh extruded in X)."""
    # Build face in YZ plane with an actual circular hole centered at (y=0, z=z_hole)
    z_hole = z_base + height * 0.56
    r_hole = 0.028
    n_seg = 24
    x0 = x_center - thick_x * 0.5
    x1 = x_center + thick_x * 0.5

    # Outer vane contour (slightly arched ornate top) with 24 vertices matching circle angles
    inner_pts = []
    outer_pts = []
    hy = width_y * 0.5
    for i in range(n_seg):
        ang = 2.0 * math.pi * i / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        # Inner pinhole circle
        iy = r_hole * ca
        iz = z_hole + r_hole * sa
        inner_pts.append((iy, iz))

        # Project ray from hole center onto rectangular/arched outer boundary
        # Outer boundary: y in [-hy, +hy], z in [z_base, z_base + height - 0.025*(y/hy)^2]
        # Compute ray intersection with box [-hy, hy] x [z_base, z_top_arch]
        t_candidates = []
        if abs(ca) > 1e-6:
            t_candidates.append((hy if ca > 0 else -hy) / ca)
        if sa > 1e-6:
            t_candidates.append((z_base + height - z_hole) / sa)
        elif sa < -1e-6:
            t_candidates.append((z_base - z_hole) / sa)
        t_hit = min(t for t in t_candidates if t > 0)
        oy = t_hit * ca
        oz = z_hole + t_hit * sa
        # Gentle decorative arch on top corners
        if oz > z_base + height * 0.80:
            arch_drop = 0.028 * ((oy / hy) ** 2)
            oz = min(oz, z_base + height - arch_drop)
        outer_pts.append((oy, oz))

    # Create 4 rings of vertices: (x0 inner, x0 outer, x1 inner, x1 outer)
    v_x0_in  = [bm.verts.new((x0, y, z)) for (y, z) in inner_pts]
    v_x0_out = [bm.verts.new((x0, y, z)) for (y, z) in outer_pts]
    v_x1_in  = [bm.verts.new((x1, y, z)) for (y, z) in inner_pts]
    v_x1_out = [bm.verts.new((x1, y, z)) for (y, z) in outer_pts]

    for i in range(n_seg):
        j = (i + 1) % n_seg
        # Front face (x0)
        bm.faces.new((v_x0_in[i], v_x0_out[i], v_x0_out[j], v_x0_in[j]))
        # Back face (x1)
        bm.faces.new((v_x1_in[j], v_x1_out[j], v_x1_out[i], v_x1_in[i]))
        # Outer rim
        bm.faces.new((v_x0_out[j], v_x0_out[i], v_x1_out[i], v_x1_out[j]))
        # Inner pinhole barrel wall (LIGHT SHINES RIGHT THROUGH!)
        bm.faces.new((v_x0_in[i], v_x0_in[j], v_x1_in[j], v_x1_in[i]))


def build_alidade(col, mats):
    """Build authentic back-mounted Sighting Alidade (centered at local z=0, twin pierced vanes +Z).
    Mounted cleanly on the BACK (dorsum) of the Mater in assembled state, and shown bottom-most in exploded view."""
    root = bpy.data.objects.new("Astrolabe_Alidade_Root", None)
    link_obj(root, col)

    z_bot = -0.012
    z_top =  0.012

    bm = bmesh.new()

    # 4a. Central circular hub collar around pin
    build_annulus_bm(bm, 0.078, 0.148, z_bot - 0.002, z_top + 0.004, segs=48, bevel=0.004)

    # 4b. Classic Counter-Changed Tapered Sighting Rule Arms (pointing to exact outer limb ticks!)
    # Left arm (-X) and right arm (+X), beveled fiducial reading edge passing straight through y=0!
    for sign in (-1.0, 1.0):
        # Asymmetric counter-changed pointer silhouette (fiducial edge on +Y for +X, -Y for -X)
        # x stations from hub (0.13) to tip (1.135)
        stations = [
            (0.13,  0.075, -0.075, z_top),
            (0.24,  0.070, -0.068, z_top),
            (0.86,  0.056, -0.056, z_top),
            (0.96,  0.048, -0.020, z_top - 0.002),
            (1.06,  0.026,  0.000, z_top - 0.008),
            (1.135, 0.003,  0.000, z_bot + 0.006),
        ]
        rings = []
        for x_s, y_hi, y_lo, zt in stations:
            xs = sign * x_s
            y1 = sign * y_hi
            y2 = sign * y_lo
            ya, yb = min(y1, y2), max(y1, y2)
            # 4-corner chamfered bar section
            ym = 0.5 * (ya + yb)
            rings.append([
                bm.verts.new((xs, ya, z_bot)),
                bm.verts.new((xs, yb, z_bot)),
                bm.verts.new((xs, yb, zt)),
                bm.verts.new((xs, ya, zt)),
            ])
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for j in range(4):
                jn = (j + 1) % 4
                bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    # 4c. Twin Upright Pierced Pinhole Sighting Vanes at x = ±0.72!
    build_pierced_vane(bm, -0.72, z_top - 0.002, height=0.225, width_y=0.145, thick_x=0.024)
    build_pierced_vane(bm,  0.72, z_top - 0.002, height=0.225, width_y=0.145, thick_x=0.024)

    alid_obj = make_mesh_obj("Alidade_Rule_And_Vanes", bm, mats["brass"], col, smooth=True)
    alid_obj.parent = root

    # Engraved fiducial center line + fine scale notches along rule bar
    bm_e = bmesh.new()
    add_ribbon_polyline(bm_e, [(-1.05, 0.0), (-0.15, 0.0)], z_top + 0.0006, 0.0055, 0.002)
    add_ribbon_polyline(bm_e, [(0.15, 0.0), (1.05, 0.0)], z_top + 0.0006, 0.0055, 0.002)
    for r in [0.28, 0.40, 0.52, 0.62, 0.84, 0.94]:
        for s in (-1.0, 1.0):
            add_ribbon_polyline(bm_e, [(s * r, -0.042), (s * r, 0.042)], z_top + 0.0006, 0.004, 0.002)
    e_obj = make_mesh_obj("Alidade_Engraving", bm_e, mats["espresso"], col, smooth=False)
    e_obj.parent = root

    return root


# ---------------------------------------------------------------------------
# 5. CENTRAL PIN (Qutb) + HORSE-WEDGE (Faris)
# ---------------------------------------------------------------------------
def build_pin_and_horse(col, mats):
    root = bpy.data.objects.new("Astrolabe_Pin_Root", None)
    link_obj(root, col)

    bm = bmesh.new()
    # Central axle shaft (z = -0.115 to +0.165)
    m_shaft = Matrix.Translation((0.0, 0.0, 0.025))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32,
                          radius1=0.068, radius2=0.068, depth=0.28, matrix=m_shaft)
    # Domed washer collar sitting above alidade
    m_col = Matrix.Translation((0.0, 0.0, 0.078))
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32,
                          radius1=0.105, radius2=0.088, depth=0.022, matrix=m_col)
    # Finial ball at top of pin
    m_top = Matrix.Translation((0.0, 0.0, 0.172))
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=0.045, matrix=m_top)

    # Sculpted Miniature Horse-Wedge Pin (Faris) slotted horizontally through pin at z = 0.125!
    horse_profile = [
        (-0.22, 0.110),   # tail wedge tip
        (-0.10, 0.105),
        (0.06,  0.102),
        (0.11,  0.125),   # chest
        (0.14,  0.175),   # neck front
        (0.20,  0.188),   # muzzle
        (0.19,  0.215),   # nose bridge
        (0.15,  0.238),   # ears!
        (0.11,  0.222),   # mane crest
        (0.06,  0.172),   # arched neck back
        (-0.04, 0.146),   # saddle back
        (-0.22, 0.132),   # wedge top edge
    ]
    hy = 0.016
    v_f = [bm.verts.new((x, -hy, z)) for (x, z) in horse_profile]
    v_b = [bm.verts.new((x,  hy, z)) for (x, z) in horse_profile]
    bm.faces.new(v_f)
    bm.faces.new(list(reversed(v_b)))
    nh = len(horse_profile)
    for i in range(nh):
        j = (i + 1) % nh
        bm.faces.new((v_f[i], v_f[j], v_b[j], v_b[i]))

    pin_obj = make_mesh_obj("Astrolabe_Horse_Pin", bm, mats["brass_deep"], col, smooth=True)
    pin_obj.parent = root

    # Tiny coral jewel eye on top of the finial
    bm_j = bmesh.new()
    m_j = Matrix.Translation((0.0, 0.0, 0.212))
    bmesh.ops.create_uvsphere(bm_j, u_segments=16, v_segments=10, radius=0.018, matrix=m_j)
    j_obj = make_mesh_obj("Astrolabe_Pin_Jewel", bm_j, mats["enamel_coral"], col, smooth=True)
    j_obj.parent = root

    return root


# ---------------------------------------------------------------------------
# 6. BRIGHT SUNLIT PAPER-CRAFT DIORAMA BACKDROP (Shots 1 & 2)
# ---------------------------------------------------------------------------
def build_paper_cloud(name, x, y, z, scale_x, scale_y, thick, lobes, mat, col, rot_z=0.0):
    """Build a tactile cut-paper cloud cutout (extruded smooth multi-lobe silhouette with slight bevel)."""
    bm = bmesh.new()
    # Sample scalloped cloud contour from overlapping circles
    pts = []
    # Flat-ish gentle curved bottom + puffy top lobes
    n_top = 48
    for i in range(n_top + 1):
        t = i / float(n_top)
        px = -1.0 + 2.0 * t
        py = 0.0
        for lx, ly, lr in lobes:
            dx = px - lx
            if abs(dx) < lr:
                py = max(py, ly + math.sqrt(max(0.0, lr * lr - dx * dx)))
        pts.append((px * scale_x, py * scale_y))
    # Gentle rounded bottom edge
    for i in range(12, -1, -1):
        t = i / 12.0
        px = -1.0 + 2.0 * t
        py = -0.06 * math.sin(t * math.pi)
        pts.append((px * scale_x, py * scale_y))

    v0 = [bm.verts.new((px, py, 0.0)) for px, py in pts]
    v1 = [bm.verts.new((px, py, thick)) for px, py in pts]
    bm.faces.new(list(reversed(v0)))
    bm.faces.new(v1)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    obj = make_mesh_obj(name, bm, mat, col, smooth=False)
    obj.location = (x, y, z)
    obj.rotation_euler = (0.0, 0.0, rot_z)
    return obj


def build_sunlit_diorama_stage(col, mats):
    """Seamless curved sunlit archival cotton-paper studio cyclorama + layered pastel watercolor paper-craft clouds."""
    # Large seamless curved studio backdrop (56m wide, sweeps smoothly upward in +Y so ZERO floor horizon ever shows!)
    bm = bmesh.new()
    nx, ny = 8, 28
    half_x = 28.0
    y_vals = [-18.0 + 36.0 * (j / float(ny)) for j in range(ny + 1)]
    grid = []
    for j, y in enumerate(y_vals):
        # Flat table floor from y = -18 .. +4.5, then smooth curved sweep upward for y > +4.5!
        if y <= 4.5:
            z = -1.05
        else:
            dy = y - 4.5
            z = -1.05 + 0.085 * (dy ** 1.65)
        row = [bm.verts.new((-half_x + 2.0 * half_x * (i / float(nx)), y, z)) for i in range(nx + 1)]
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    floor = make_mesh_obj("Diorama_Parchment_Backdrop", bm, mats["paper_parchment"], col, smooth=True)

    # Soft layered pastel paper-craft clouds & gentle horizon hills arranged around the 9:16 frame
    # Positioned thoughtfully so they frame the hero astrolabe without cluttering its center!
    lobe_a = [(-0.55, 0.05, 0.42), (-0.10, 0.12, 0.50), (0.38, 0.08, 0.44), (0.72, 0.02, 0.30)]
    lobe_b = [(-0.62, 0.04, 0.36), (-0.18, 0.14, 0.48), (0.28, 0.10, 0.46), (0.68, 0.04, 0.32)]
    lobe_c = [(-0.48, 0.08, 0.46), (0.05, 0.18, 0.54), (0.52, 0.06, 0.40)]

    # Upper sky clouds (periwinkle + soft blush + dusty rose) tucked nicely into 9:16 visible frame!
    build_paper_cloud("Cloud_Top_Periwinkle", -1.15,  2.15, -0.82, 1.55, 0.90, 0.042, lobe_a, mats["paper_periwinkle"], col, rot_z=-0.06)
    build_paper_cloud("Cloud_Top_Blush",       1.10,  2.05, -0.74, 1.65, 0.85, 0.042, lobe_b, mats["paper_blush"],      col, rot_z=0.05)
    build_paper_cloud("Cloud_Top_Rose",       -0.30,  2.55, -0.89, 1.85, 0.88, 0.038, lobe_c, mats["paper_rose"],       col, rot_z=0.02)

    # Lower layered diorama hills/clouds (sage celadon + coral + soft blush) clearly framing bottom!
    build_paper_cloud("Cloud_Bot_Sage",       -1.05, -2.15, -0.78, 1.85, 0.95, 0.045, lobe_c, mats["paper_sage"],       col, rot_z=0.04)
    build_paper_cloud("Cloud_Bot_Coral",       1.15, -2.05, -0.70, 1.55, 0.82, 0.045, lobe_a, mats["paper_coral"],      col, rot_z=-0.05)
    build_paper_cloud("Cloud_Bot_Blush",       0.05, -2.55, -0.64, 2.05, 0.85, 0.045, lobe_b, mats["paper_blush"],      col, rot_z=0.01)

    # Subtle mid-background paper-craft cloud wisps peeking past left/right sides for tactile depth
    build_paper_cloud("Cloud_Mid_Periwinkle",  1.55,  0.45, -0.86, 1.25, 0.68, 0.036, lobe_b, mats["paper_periwinkle"], col, rot_z=-0.08)
    build_paper_cloud("Cloud_Mid_Sage",       -1.60, -0.45, -0.84, 1.25, 0.68, 0.036, lobe_a, mats["paper_sage"],       col, rot_z=0.07)

    # Delicate embossed golden parchment compass ring lines drawn onto the backdrop paper!
    bm_bg = bmesh.new()
    for rad in (1.58, 1.66, 2.15):
        pts = [(rad * math.cos(2 * math.pi * k / 128), rad * math.sin(2 * math.pi * k / 128)) for k in range(128)]
        add_ribbon_polyline(bm_bg, pts, -1.046, 0.008, 0.003, closed=True)
    bg_rings = make_mesh_obj("Diorama_Parchment_Rings", bm_bg, mats["brass_deep"], col, smooth=False)


# ---------------------------------------------------------------------------
# 7. REAL HYG STAR VAULT & CONSTELLATIONS (Shot 3: Astrolabe -> Map of Heavens)
# ---------------------------------------------------------------------------
def build_heavens_vault(col, mats, night_data, const_data):
    """Build the glowing Ahsoka Deep Teal & Gold Map of the Heavens celestial vault
    directly in 3D using REAL HYG stars, real asterism lines, real constellation vector strokes,
    and real ecliptic/equator rings centered around the iconic winter sky (Orion/Taurus/Gemini/Canis Major)."""
    vault_root = bpy.data.objects.new("Heavens_Vault_Root", None)
    link_obj(vault_root, col)

    # Rotate the celestial sphere so the iconic Orion / Taurus / Gemini / Auriga / Sirius sky
    # sits right behind the spinning Rete (camera looks along -Z toward vault at z = -R_VAULT)
    # In maui_night JSON, Orion is at RA ~ 84 deg, dec ~ +6 deg:
    # (ex, ey, ez) ~ (cos(dec)*cos(ra), cos(dec)*sin(ra), sin(dec)) ~ (0.10, 0.99, 0.10)
    # Wait: let's verify direction of Orion directly from JSON and build an exact rotation matrix
    # mapping target_dir -> (0, 0, -1) with celestial North (+Z) pointing UP (+Y in camera frame)!
    target_ra = math.radians(84.0)
    target_dec = math.radians(8.0)
    target_dir = Vector((
        math.cos(target_dec) * math.cos(target_ra),
        math.cos(target_dec) * math.sin(target_ra),
        math.sin(target_dec),
    )).normalized()

    # Build orthonormal basis: forward = -Z -> target_dir, up = +Y -> celestial North projected
    z_axis = -target_dir
    north = Vector((0.0, 0.0, 1.0))
    x_axis = north.cross(z_axis).normalized()
    y_axis = z_axis.cross(x_axis).normalized()
    # Rotation matrix mapping equatorial unit vector v -> camera-aligned vault vector (x, y, z)
    rot_eq_to_vault = Matrix((
        (x_axis.x, x_axis.y, x_axis.z),
        (y_axis.x, y_axis.y, y_axis.z),
        (z_axis.x, z_axis.y, z_axis.z),
    ))

    R_DOME = 12.0
    VAULT_CENTER = Vector((0.0, 0.0, 3.0))  # Camera sits near z = +4.2, dome sweeps behind Rete at z = -9

    def sphere_pt(ex, ey, ez, radius=R_DOME):
        v = rot_eq_to_vault @ Vector((ex, ey, ez))
        return VAULT_CENTER + v * radius

    # 7a. Luminous Deep Teal Nebula Backdrop Sphere (enclosing the visible cone)
    bm_d = bmesh.new()
    bmesh.ops.create_uvsphere(bm_d, u_segments=48, v_segments=32, radius=R_DOME + 1.5)
    for f in bm_d.faces:
        f.normal_flip()
    dome = make_mesh_obj("Heavens_Teal_Dome", bm_d, mats["celestial_dome"], col, smooth=True)
    dome.location = VAULT_CENTER
    dome.parent = vault_root

    # 7b. Real HYG Stars (up to mag 4.8 visible in the forward hemisphere z < 1.5)
    bm_gold = bmesh.new()
    bm_white = bmesh.new()
    bm_blue = bmesh.new()
    bm_warm = bmesh.new()

    star_count = 0
    for s in night_data["stars_sphere"]:
        mag = s["mag"]
        if mag > 4.8:
            continue
        p = sphere_pt(s["ex"], s["ey"], s["ez"], radius=R_DOME - 0.35)
        if p.z > -1.0:  # Behind or beside camera
            continue
        # Size scaled cleanly by real astronomical magnitude
        r_star = max(0.018, 0.095 * (10.0 ** (-0.135 * (mag + 1.4))))
        r_star = min(0.115, r_star)

        bv = s.get("bv")
        if mag < 1.2:
            target_bm = bm_gold
        elif bv is not None and bv < 0.05:
            target_bm = bm_blue
        elif bv is not None and bv > 1.1:
            target_bm = bm_warm
        else:
            target_bm = bm_white

        m_s = Matrix.Translation(p)
        bmesh.ops.create_icosphere(target_bm, subdivisions=1, radius=r_star, matrix=m_s)

        # Add delicate 4-point celestial star flare cross on bright hero stars (mag < 1.25)!
        if mag < 1.25:
            flare_len = r_star * 4.2
            flare_w = r_star * 0.28
            # Build tiny cross aligned to camera XY plane
            for dx, dy in [(flare_len, 0), (0, flare_len)]:
                v_c = [
                    target_bm.verts.new(p + Vector((-dx, -dy, 0))),
                    target_bm.verts.new(p + Vector((dy * 0.14, -dx * 0.14, 0))),
                    target_bm.verts.new(p + Vector((dx, dy, 0))),
                    target_bm.verts.new(p + Vector((-dy * 0.14, dx * 0.14, 0))),
                ]
                target_bm.faces.new(v_c)
        star_count += 1

    for name, bm_s, mkey in [
        ("Heavens_Stars_Gold",  bm_gold,  "star_gold"),
        ("Heavens_Stars_White", bm_white, "star_white"),
        ("Heavens_Stars_Blue",  bm_blue,  "star_blue"),
        ("Heavens_Stars_Warm",  bm_warm,  "star_warm"),
    ]:
        if len(bm_s.verts) > 0:
            o = make_mesh_obj(name, bm_s, mats[mkey], col, smooth=False)
            o.parent = vault_root
        else:
            bm_s.free()

    # 7c. Real Milky Way Fine Luminous Star-Dust Stipples (ultra-delicate micro-pinpoints, zero chunky polygons!)
    bm_mw = bmesh.new()
    for idx, st in enumerate(night_data.get("milky_way_stipples_sphere", [])):
        if idx % 5 != 0:
            continue
        p = sphere_pt(st[0], st[1], st[2], radius=R_DOME + 0.2)
        if p.z > -1.5:
            continue
        rad = 0.0085 + 0.0085 * st[3]
        bmesh.ops.create_icosphere(bm_mw, subdivisions=1, radius=rad, matrix=Matrix.Translation(p))
    if len(bm_mw.verts) > 0:
        o_mw = make_mesh_obj("Heavens_MilkyWay_Dust", bm_mw, mats["mw_dust"], col, smooth=False)
        o_mw.parent = vault_root
    else:
        bm_mw.free()

    # Helper to build sleek glowing 3D curve tubes on the celestial sphere
    def add_sphere_curve_obj(name, polylines_3d, bevel_depth, mat):
        cu = bpy.data.curves.new(name, type="CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = bevel_depth
        cu.bevel_resolution = 1
        cu.resolution_u = 2
        count = 0
        for pts in polylines_3d:
            if len(pts) < 2:
                continue
            sp = cu.splines.new("POLY")
            sp.points.add(len(pts) - 1)
            for i, p in enumerate(pts):
                sp.points[i].co = (p.x, p.y, p.z, 1.0)
            count += 1
        if count == 0:
            bpy.data.curves.remove(cu)
            return None
        obj = bpy.data.objects.new(name, cu)
        obj.data.materials.append(mat)
        link_obj(obj, col)
        obj.parent = vault_root
        return obj

    # 7d. Real Asterism Constellation Lines (Gold Filaments!)
    ast_lines = []
    for con in night_data["asterism_lines_sphere"]:
        for seg in con["segments"]:
            pts = [sphere_pt(pt[0], pt[1], pt[2], radius=R_DOME - 0.15) for pt in seg]
            if any(p.z < -2.0 for p in pts):
                ast_lines.append(pts)
    add_sphere_curve_obj("Heavens_Asterisms_Gold", ast_lines, 0.0115, mats["asterism_gold"])

    # 7e. Real Illustrated Constellation Vector Art Strokes (from constellation_sphere_vectors.json!)
    art_lines = []
    hero_cons = {"Ori", "Tau", "Gem", "CMa", "CMi", "Aur", "Per", "Lep", "Mon", "Ari", "Eri"}
    for c in const_data["constellations"]:
        if c["abbr"] not in hero_cons:
            continue
        for st in c["strokes"]:
            pts_raw = st["points"]
            if len(pts_raw) < 2:
                continue
            # Subsample dense strokes slightly for ultra-fast EEVEE curve performance
            step = 2 if len(pts_raw) > 18 else 1
            pts = [sphere_pt(pt[0], pt[1], pt[2], radius=R_DOME + 0.05) for pt in pts_raw[::step]]
            if st.get("closed") and len(pts) > 2:
                pts.append(pts[0])
            if any(p.z < -2.0 for p in pts):
                art_lines.append(pts)
    add_sphere_curve_obj("Heavens_Constellation_Art", art_lines, 0.0046, mats["constellation_art"])

    # 7f. Real Ecliptic & Celestial Equator Rings (ultra-delicate subtle astronomical grid — never blinding bars!)
    for key, name, bdepth in [
        ("ecliptic_sphere", "Heavens_Ecliptic_Ring", 0.0042),
        ("equator_sphere",  "Heavens_Equator_Ring",  0.0036),
    ]:
        poly = night_data[key]["polyline"]
        pts = [sphere_pt(pt[0], pt[1], pt[2], radius=R_DOME - 0.05) for pt in poly]
        # Keep visible arc segments
        vis = [p for p in pts if p.z < -1.0]
        if len(vis) >= 2:
            # Split across jumps
            chunks, cur = [], [vis[0]]
            for p in vis[1:]:
                if (p - cur[-1]).length < 2.0:
                    cur.append(p)
                else:
                    if len(cur) >= 2:
                        chunks.append(cur)
                    cur = [p]
            if len(cur) >= 2:
                chunks.append(cur)
            add_sphere_curve_obj(name, chunks, bdepth, mats["celestial_ring"])

    # 7g. Subtle Foreground Sunlit Paper-Craft Cloud Corner Framing (bridges sunlit diorama -> celestial portal!)
    lobe_a = [(-0.55, 0.05, 0.42), (-0.10, 0.12, 0.50), (0.38, 0.08, 0.44), (0.72, 0.02, 0.30)]
    lobe_b = [(-0.62, 0.04, 0.36), (-0.18, 0.14, 0.48), (0.28, 0.10, 0.46), (0.68, 0.04, 0.32)]
    c1 = build_paper_cloud("Portal_Corner_Blush_BL", -1.15, -2.18, 0.55, 1.35, 0.68, 0.025, lobe_a, mats["paper_blush"], col, rot_z=0.12)
    c2 = build_paper_cloud("Portal_Corner_Peri_BR",   1.18, -2.22, 0.48, 1.35, 0.66, 0.025, lobe_b, mats["paper_periwinkle"], col, rot_z=-0.10)
    c3 = build_paper_cloud("Portal_Corner_Blush_TL", -1.18,  2.28, 0.45, 1.25, 0.58, 0.025, lobe_b, mats["paper_blush"], col, rot_z=math.pi - 0.10)
    c4 = build_paper_cloud("Portal_Corner_Sage_TR",   1.22,  2.22, 0.50, 1.20, 0.56, 0.025, lobe_a, mats["paper_sage"], col, rot_z=math.pi + 0.08)
    for c in (c1, c2, c3, c4):
        c.parent = vault_root

    print(f"[Heavens Vault] Built {star_count} real HYG stars, {len(ast_lines)} asterism polylines, {len(art_lines)} constellation art strokes")
    return vault_root


# ---------------------------------------------------------------------------
# 8. Exploded Alignment Guide Thread
# ---------------------------------------------------------------------------
def build_exploded_axis_guide(col, mats):
    """Delicate dotted golden-coral vertical alignment axis connecting all 5 stacked astrolabe layers
    (Back Alidade -> Mater -> Tympan -> Rete -> Horse-Pin)."""
    bm = bmesh.new()
    z_min, z_max = -1.04, 1.66
    n_dots = 42
    for i in range(n_dots):
        z = z_min + (z_max - z_min) * (i / float(n_dots - 1))
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=12,
                              radius1=0.0085, radius2=0.0085, depth=0.028,
                              matrix=Matrix.Translation((0.0, 0.0, z)))
    return make_mesh_obj("Exploded_Axis_Guide", bm, mats["axis_thread"], col, smooth=False)


# ---------------------------------------------------------------------------
# 9. Bright Editorial Studio World & Lighting (EEVEE Metallic Reflection Magic!)
# ---------------------------------------------------------------------------
def make_bright_studio_world():
    """Procedural warm sunlit editorial softbox HDRI world so EEVEE brushed brass gleams warmly!"""
    w = bpy.data.worlds.new("World_Sunlit_Editorial")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.45

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    # Smooth gradient from warm ivory-peach horizon to bright cream zenith + golden softbox highlight!
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear("#F3DFC8")  # Warm parchment bounce below
    e1 = cr.elements.new(0.45)
    e1.color = hex_to_linear("#FFF6E6")              # Sunlit ivory horizon
    cr.elements[1].position = 0.85
    cr.elements[1].color = hex_to_linear("#FFFBF2")  # Bright warm softbox ceiling

    # Add directional specular sun-box patch so curved brass bevels catch bright liquid-gold glints!
    dot = nt.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = Vector((0.45, -0.45, 0.77)).normalized()
    pow_n = nt.nodes.new("ShaderNodeMath")
    pow_n.operation = "POWER"
    pow_n.inputs[1].default_value = 10.0
    clamp = nt.nodes.new("ShaderNodeClamp")
    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["B"].default_value = (3.8, 3.35, 2.55, 1.0)  # Warm golden softbox glint

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    # Remap Z from [-1, 1] to [0, 1]
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.6
    mr.inputs["From Max"].default_value = 0.9
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])

    nt.links.new(tc.outputs["Generated"], dot.inputs[0])
    nt.links.new(dot.outputs["Value"], clamp.inputs["Value"])
    nt.links.new(clamp.outputs["Result"], pow_n.inputs[0])
    nt.links.new(pow_n.outputs["Value"], mix_c.inputs["Factor"])
    nt.links.new(ramp.outputs["Color"], mix_c.inputs["A"])
    nt.links.new(mix_c.outputs["Result"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def make_portal_world():
    """Rich deep teal & golden rim environment for Shot 3 (keeps brass gleaming bright while sky is deep teal)."""
    w = bpy.data.worlds.new("World_Celestial_Portal")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.8
    mr.inputs["From Max"].default_value = 0.9
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear("#164A5B")
    e1 = cr.elements.new(0.50)
    e1.color = hex_to_linear("#6FA3B0")  # Bright teal-ivory sheen for specular brass edges
    cr.elements[1].position = 0.88
    cr.elements[1].color = hex_to_linear("#FFE8B6")  # Warm champagne overhead specular bounce!

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def build_lights(col):
    lights = {}

    def add_area(name, loc, rot_deg, energy, size, color_hex, shape="RECTANGLE", size_y=None):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = hex_to_linear(color_hex)[:3]
        ld.shape = shape
        ld.size = size
        if size_y is not None and shape == "RECTANGLE":
            ld.size_y = size_y
        obj = bpy.data.objects.new(name, ld)
        obj.location = loc
        obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
        link_obj(obj, col)
        return obj

    # Warm sunlit key (soft editorial shadows!)
    ld_sun = bpy.data.lights.new("Sun_Warm_Key", type="SUN")
    ld_sun.energy = 3.2
    ld_sun.color = hex_to_linear("#FFF1D6")[:3]
    ld_sun.angle = math.radians(6.5)  # Soft painterly sunlit diorama shadows!
    sun = bpy.data.objects.new("Sun_Warm_Key", ld_sun)
    sun.location = (3.5, -2.5, 6.0)
    sun.rotation_euler = (math.radians(30), math.radians(24), math.radians(-22))
    link_obj(sun, col)
    lights["sun"] = sun

    # Large creamy softbox fill from camera-left-front (makes brass shine warmly & prevents dark undersides)
    lights["fill"] = add_area("Area_Warm_Fill", (-3.8, -2.8, 4.2), (38, -32, -25), 260.0, 4.5, "#FFF7EB", "RECTANGLE", 4.5)

    # Crisp golden champagne rim from upper-right (gives crisp separation on beveled rings & exploded layers!)
    lights["rim"] = add_area("Area_Gold_Rim", (3.6, 3.2, 3.6), (-42, 38, 18), 290.0, 3.2, "#FFE5B0", "RECTANGLE", 2.5)

    # Subtle blush-periwinkle low bounce for woman-facing editorial warmth
    lights["bounce"] = add_area("Area_Blush_Bounce", (0.5, -4.0, 1.2), (72, 0, 8), 110.0, 5.0, "#FADCD2", "RECTANGLE", 3.0)

    return lights


# ---------------------------------------------------------------------------
# 10. Camera Builder (Aim cleanly at target point)
# ---------------------------------------------------------------------------
def create_camera(name, loc, target, lens_mm, col, fstop=4.0, use_dof=False):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens_mm
    cd.clip_start = 0.05
    cd.clip_end = 100.0
    if use_dof:
        cd.dof.use_dof = True
        cd.dof.focus_distance = (Vector(target) - Vector(loc)).length
        cd.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new(name, cd)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(cam, col)
    return cam


# ---------------------------------------------------------------------------
# 11. Render Settings (Blender 5.3 EEVEE + AgX)
# ---------------------------------------------------------------------------
def configure_eevee(scene, res_x=1080, res_y=1920, samples=48):
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # EEVEE 5.3 quality settings
    scene.eevee.taa_render_samples = samples
    scene.eevee.use_raytracing = True
    scene.eevee.use_shadows = True
    scene.eevee.shadow_ray_count = 2
    scene.eevee.shadow_step_count = 8
    scene.eevee.shadow_resolution_scale = 1.0

    # AgX Color Management (bright, crisp, never muddy!)
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.15
    scene.view_settings.gamma = 1.0


# ---------------------------------------------------------------------------
# Main Build & Render Orchestrator
# ---------------------------------------------------------------------------
def main():
    t0 = time.time()
    clear_scene()
    scene = bpy.context.scene
    configure_eevee(scene, res_x=1080, res_y=1920, samples=48)

    with open(NIGHT_JSON, "r") as f:
        night_data = json.load(f)
    with open(CONST_JSON, "r") as f:
        const_data = json.load(f)

    # Organize collections cleanly
    col_astro   = get_or_create_collection("01_Astrolabe_Hero")
    col_diorama = get_or_create_collection("02_Sunlit_Diorama")
    col_axis    = get_or_create_collection("03_Exploded_Guides")
    col_heavens = get_or_create_collection("04_Heavens_Vault")
    col_studio  = get_or_create_collection("05_Lights_Cameras")

    mats = build_materials()

    # Build Astrolabe Master Assembly
    astro_master = bpy.data.objects.new("Astrolabe_Master", None)
    link_obj(astro_master, col_astro)

    mater   = build_mater(col_astro, mats)
    tympan  = build_tympan(col_astro, mats)
    rete    = build_rete(col_astro, mats, night_data["stars_sphere"])
    alidade = build_alidade(col_astro, mats)
    pin     = build_pin_and_horse(col_astro, mats)

    for part in (mater, tympan, rete, alidade, pin):
        part.parent = astro_master

    # Build Sunlit Paper-Craft Diorama, Exploded Guide, and Real Star Vault
    build_sunlit_diorama_stage(col_diorama, mats)
    axis_guide = build_exploded_axis_guide(col_axis, mats)
    axis_guide.parent = astro_master
    build_heavens_vault(col_heavens, mats, night_data, const_data)

    # Build Lights & Worlds
    lights = build_lights(col_studio)
    world_studio = make_bright_studio_world()
    world_portal = make_portal_world()

    # Create 3 dedicated cameras (generous 9:16 editorial framing with zero edge clipping!)
    cam_hero = create_camera(
        "Cam_01_Hero",
        loc=(0.55, -3.20, 6.75),
        target=(0.0, 0.24, 0.02),
        lens_mm=60.0,
        col=col_studio,
        fstop=5.6,
        use_dof=True,
    )
    cam_exploded = create_camera(
        "Cam_02_Exploded",
        loc=(4.90, -8.25, 4.95),
        target=(0.18, 0.08, 0.84),
        lens_mm=56.0,
        col=col_studio,
        fstop=6.3,
        use_dof=False,
    )
    cam_portal = create_camera(
        "Cam_03_HeavensPortal",
        loc=(0.0, -0.78, 5.45),
        target=(0.0, 0.02, 0.0),
        lens_mm=44.0,
        col=col_studio,
        fstop=4.0,
        use_dof=False,
    )

    def set_col_vis(col, visible):
        col.hide_render = not visible
        col.hide_viewport = not visible

    # =========================================================================
    # SHOT 1: astrolabe_hero_assembled.png
    # =========================================================================
    scene.world = world_studio
    scene.view_settings.exposure = 0.12
    set_col_vis(col_diorama, True)
    set_col_vis(col_axis, False)
    set_col_vis(col_heavens, False)

    # Authentic assembly: Alidade mounts cleanly on BACK (dorsum) of Mater; unobstructed Rete + 20 stars on front!
    for part in (mater, tympan, rete, alidade, pin):
        part.hide_render = False
        part.hide_viewport = False
        part.location = (0.0, 0.0, 0.0)
        part.rotation_euler = (0.0, 0.0, 0.0)
    rete.rotation_euler    = (0.0, 0.0, math.radians(-18.0))
    alidade.location       = (0.0, 0.0, -0.122)  # Authentic back (dorsum) mount — zero limb clipping!
    alidade.rotation_euler = (math.pi, 0.0, math.radians(32.0))
    pin.location           = (0.0, 0.0, -0.020)  # Seated cleanly over Rete hub (z_top=0.038)
    pin.rotation_euler     = (0.0, 0.0, math.radians(28.0))
    astro_master.location = (0.0, 0.0, 0.0)
    astro_master.rotation_euler = (math.radians(6.0), math.radians(-4.0), math.radians(-4.0))

    scene.camera = cam_hero
    p1 = os.path.join(RENDER_DIR, "astrolabe_hero_assembled.png")
    scene.render.filepath = p1
    t_s1 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[Render 1] {p1} rendered in {time.time() - t_s1:.2f}s")

    # =========================================================================
    # SHOT 2: astrolabe_exploded_layers.png
    # Authentic bottom-to-top astronomical stack:
    #   1. Back Sighting Alidade (with pierced pinhole vanes!)
    #   2. Mater (with scalloped Throne & Ring clearly silhouetted to upper-right!)
    #   3. Tympan (Aleppo 36.2°N stereographic plate)
    #   4. Rete (pierced star map + ecliptic + 20 real HYG star pointers)
    #   5. Central Horse-Pin (Faris)
    # =========================================================================
    scene.world = world_studio
    scene.view_settings.exposure = 0.14
    set_col_vis(col_diorama, True)
    set_col_vis(col_axis, True)
    set_col_vis(col_heavens, False)

    # Lift exploded stack cleanly above parchment floor so Back Alidade + both pierced vanes sit 100% UNOCCLUDED below Mater!
    # Rotate -48° so Mater's ornate scalloped Throne & Suspension Ring extend cleanly out to upper-right!
    astro_master.location = (0.0, 0.0, 0.62)
    astro_master.rotation_euler = (0.0, 0.0, math.radians(-48.0))

    alidade.location = (0.0, 0.0, -1.04)
    mater.location   = (0.0, 0.0,  0.00)
    tympan.location  = (0.0, 0.0,  0.54)
    rete.location    = (0.0, 0.0,  1.08)
    pin.location     = (0.0, 0.0,  1.58)

    alidade.rotation_euler = (0.0, 0.0, math.radians(78.0))  # Broadside left-right to camera so BOTH pierced pinhole vanes shine cleanly!
    rete.rotation_euler    = (0.0, 0.0, math.radians(18.0))
    pin.rotation_euler     = (0.0, 0.0, math.radians(65.0))

    scene.camera = cam_exploded
    p2 = os.path.join(RENDER_DIR, "astrolabe_exploded_layers.png")
    scene.render.filepath = p2
    t_s2 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[Render 2] {p2} rendered in {time.time() - t_s2:.2f}s")

    # =========================================================================
    # SHOT 3: astrolabe_heavens_portal.png
    # =========================================================================
    scene.world = world_portal
    scene.view_settings.exposure = 0.25
    set_col_vis(col_diorama, False)
    set_col_vis(col_axis, False)
    set_col_vis(col_heavens, True)

    # Hide solid backplate (Mater back + Tympan + Alidade + Pin) — keep the OPENWORK RETE
    # AND the outer engraved limb ring framing the glowing real HYG Map of the Heavens portal!
    # Wait: Mater_Body has a solid backplate, so hide Mater_Body & Tympan & Alidade & Pin,
    # and show a clean open circular outer brass bezel + the spinning Rete!
    for part in (mater, tympan, alidade, pin):
        for o in [part] + list(part.children_recursive):
            o.hide_render = True
            o.hide_viewport = True

    # Keep Rete visible & heroic, add an open engraved outer portal bezel ring for Beat 07 iris match-cut!
    bm_bez = bmesh.new()
    build_annulus_bm(bm_bez, 1.005, 1.165, -0.020, 0.045, segs=128, bevel=0.006)
    portal_bezel = make_mesh_obj("Portal_Outer_Brass_Bezel", bm_bez, mats["brass"], col_heavens, smooth=True)
    portal_bezel.parent = astro_master

    # Copy Mater_Limb_Scale onto portal bezel so the engraved 72 degree ticks frame the star vault!
    bm_ps = bmesh.new()
    for deg in range(0, 360, 5):
        ang = math.radians(deg)
        ca, sa = math.cos(ang), math.sin(ang)
        r0 = 1.022
        r1 = 1.125 if deg % 15 == 0 else 1.070
        w = 0.008 if deg % 15 == 0 else 0.004
        add_ribbon_polyline(bm_ps, [(r0 * ca, r0 * sa), (r1 * ca, r1 * sa)], 0.046, w, 0.002)
    portal_ticks = make_mesh_obj("Portal_Bezel_Ticks", bm_ps, mats["espresso"], col_heavens, smooth=False)
    portal_ticks.parent = astro_master

    astro_master.location = (0.0, 0.0, 0.0)
    astro_master.rotation_euler = (math.radians(8.0), math.radians(-5.0), 0.0)
    rete.location = (0.0, 0.0, 0.0)
    rete.rotation_euler = (0.0, 0.0, math.radians(16.0))

    # Boost key/fill gently on the Rete brass so it gleams brilliantly against the deep teal star vault
    lights["sun"].data.energy = 2.6
    lights["fill"].data.energy = 320.0
    lights["rim"].data.energy = 360.0

    scene.camera = cam_portal
    p3 = os.path.join(RENDER_DIR, "astrolabe_heavens_portal.png")
    scene.render.filepath = p3
    t_s3 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"[Render 3] {p3} rendered in {time.time() - t_s3:.2f}s")

    # =========================================================================
    # Restore clean Hero Assembled state before saving .blend!
    # =========================================================================
    scene.world = world_studio
    scene.view_settings.exposure = 0.12
    set_col_vis(col_diorama, True)
    set_col_vis(col_axis, False)
    set_col_vis(col_heavens, False)
    for part in (mater, tympan, rete, alidade, pin):
        for o in [part] + list(part.children_recursive):
            o.hide_render = False
            o.hide_viewport = False
        part.location = (0.0, 0.0, 0.0)
        part.rotation_euler = (0.0, 0.0, 0.0)
    rete.rotation_euler = (0.0, 0.0, math.radians(-18.0))
    alidade.location = (0.0, 0.0, -0.122)
    alidade.rotation_euler = (math.pi, 0.0, math.radians(32.0))
    pin.location = (0.0, 0.0, -0.020)
    pin.rotation_euler = (0.0, 0.0, math.radians(28.0))
    astro_master.location = (0.0, 0.0, 0.0)
    astro_master.rotation_euler = (math.radians(6.0), math.radians(-4.0), math.radians(-4.0))
    scene.camera = cam_hero

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"[DONE] Saved {BLEND_PATH} — total elapsed {time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
