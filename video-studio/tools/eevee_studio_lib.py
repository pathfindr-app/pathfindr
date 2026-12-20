"""
Pathfindr Celestial Story Studio — Shared Blender 5.3 EEVEE Precision Studio Library
Sunlit, bright, woman-facing editorial aesthetic (#FAF3E6 parchment, #DCBA6C champagne brass,
#E68473 terracotta coral, #8FB8A6 sage celadon, #2E2421 espresso ink, AgX color management).
"""

import math
import os
import shutil
import subprocess
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

FFMPEG = "/opt/homebrew/bin/ffmpeg"
FPS = 24


def hex_to_linear(hex_str):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def clamp01(t):
    return max(0.0, min(1.0, t))


def smootherstep(t):
    t = clamp01(t)
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def ease_in_out_cubic(t):
    t = clamp01(t)
    return 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2


def ease_out_cubic(t):
    t = clamp01(t)
    return 1.0 - (1.0 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def vlerp(a, b, t):
    return a.lerp(b, t)


def reset_scene(samples=18, res_x=1080, res_y=1920):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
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
    scene.eevee.shadow_resolution_scale = 0.75

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.15
    scene.view_settings.gamma = 1.0
    return scene


def get_or_create_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if col is None:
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


def set_smooth(obj, angle_deg=32.0):
    if isinstance(obj.data, bpy.types.Mesh):
        n_polys = len(obj.data.polygons)
        if n_polys > 0:
            obj.data.polygons.foreach_set("use_smooth", [True] * n_polys)
            obj.data.update()
        mod = obj.modifiers.new("AutoSmooth_EdgeSplit", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(angle_deg)


def make_mesh(name, bm, mat, col, smooth=True, angle_deg=32.0):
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


def aim_camera(cam, loc, target, lens_mm=50.0, roll_deg=0.0):
    cam.location = Vector(loc)
    cam.data.lens = lens_mm
    cam.data.clip_start = 0.01
    cam.data.clip_end = 500.0
    cam.data.dof.use_dof = False
    direction = Vector(target) - Vector(loc)
    quat = direction.to_track_quat("-Z", "Y")
    if abs(roll_deg) > 1e-4:
        quat = quat @ Euler((0.0, 0.0, math.radians(roll_deg)), "XYZ").to_quaternion()
    cam.rotation_euler = quat.to_euler()


def build_sunlit_world(scene, top_hex="#FFFBF2", mid_hex="#FAF3E6", bot_hex="#F2E4D2", strength=1.15):
    w = bpy.data.worlds.new("World_Sunlit_Editorial")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = strength

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.35
    mr.inputs["From Max"].default_value = 0.85

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear(bot_hex)
    e1 = cr.elements.new(0.45)
    e1.color = hex_to_linear(mid_hex)
    cr.elements[1].position = 1.0
    cr.elements[1].color = hex_to_linear(top_hex)

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    return w


def build_sunlit_lights(col, scale=1.0, sun_energy=3.8, fill_energy=220.0, rim_energy=180.0, key_angles=(42, 12, -32)):
    lights = {}

    # 1. Warm Editorial Key Sun (soft shadows ON)
    ld_sun = bpy.data.lights.new("Sun_Warm_Key", "SUN")
    ld_sun.energy = sun_energy
    ld_sun.color = hex_to_linear("#FFF6E6")[:3]
    ld_sun.angle = math.radians(4.2)
    ld_sun.use_shadow = True
    o_sun = bpy.data.objects.new("Sun_Warm_Key", ld_sun)
    o_sun.rotation_euler = tuple(math.radians(a) for a in key_angles)
    link_obj(o_sun, col)
    lights["sun"] = o_sun

    # 2. Soft Warm Blush-Ivory Fill Area (left front, shadow OFF)
    ld_fill = bpy.data.lights.new("Area_Blush_Fill", "AREA")
    ld_fill.shape = "RECTANGLE"
    ld_fill.size = 6.0 * scale
    ld_fill.size_y = 6.0 * scale
    ld_fill.energy = fill_energy * (scale ** 2)
    ld_fill.color = hex_to_linear("#FFF0E4")[:3]
    ld_fill.use_shadow = False
    o_fill = bpy.data.objects.new("Area_Blush_Fill", ld_fill)
    o_fill.location = Vector((-4.2 * scale, -3.6 * scale, 4.0 * scale))
    direction = Vector((0, 0, 0.5 * scale)) - o_fill.location
    o_fill.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(o_fill, col)
    lights["fill"] = o_fill

    # 3. Crisp Champagne Rim Area (back right, makes brushed brass edges gleam!)
    ld_rim = bpy.data.lights.new("Area_Champagne_Rim", "AREA")
    ld_rim.shape = "RECTANGLE"
    ld_rim.size = 5.0 * scale
    ld_rim.size_y = 4.0 * scale
    ld_rim.energy = rim_energy * (scale ** 2)
    ld_rim.color = hex_to_linear("#FFEAC2")[:3]
    ld_rim.use_shadow = False
    o_rim = bpy.data.objects.new("Area_Champagne_Rim", ld_rim)
    o_rim.location = Vector((3.8 * scale, 4.2 * scale, 3.8 * scale))
    direction = Vector((0, 0, 0.6 * scale)) - o_rim.location
    o_rim.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(o_rim, col)
    lights["rim"] = o_rim

    # 4. Cool Soft Periwinkle-Sky Overhead Bounce (subtle editorial sheen on metal)
    ld_top = bpy.data.lights.new("Area_Sky_Top", "AREA")
    ld_top.shape = "DISK"
    ld_top.size = 7.0 * scale
    ld_top.energy = 110.0 * (scale ** 2)
    ld_top.color = hex_to_linear("#F4F6FF")[:3]
    ld_top.use_shadow = False
    o_top = bpy.data.objects.new("Area_Sky_Top", ld_top)
    o_top.location = Vector((0.0, 0.0, 6.8 * scale))
    o_top.rotation_euler = (0.0, 0.0, 0.0)
    link_obj(o_top, col)
    lights["top"] = o_top

    return lights


# ---------------------------------------------------------------------------
# Editorial Studio Materials
# ---------------------------------------------------------------------------
def make_parchment_mat(name="Mat_Parchment_Cyc", base_hex="#FAF3E6", alt_hex="#F1E6D2", roughness=0.92, bump_strength=0.05):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 18.0
    n.inputs["Detail"].default_value = 4.0
    n.inputs["Roughness"].default_value = 0.65

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear(base_hex)
    mix_c.inputs["B"].default_value = hex_to_linear(alt_hex)

    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.30
    mr.inputs["From Max"].default_value = 0.72
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.55

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.004

    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_champagne_brass_mat(
    name="Mat_Champagne_Brass",
    hex_a="#E2C478",
    hex_b="#C7A150",
    metallic=0.94,
    rough_min=0.20,
    rough_max=0.31,
    brush_scale=(18.0, 2.5, 18.0),
    bump_strength=0.04,
):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = metallic

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = brush_scale
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 14.0
    n.inputs["Detail"].default_value = 4.0
    n.inputs["Roughness"].default_value = 0.55

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear(hex_a)
    mix_c.inputs["B"].default_value = hex_to_linear(hex_b)

    mr_c = nt.nodes.new("ShaderNodeMapRange")
    mr_c.inputs["From Min"].default_value = 0.25
    mr_c.inputs["From Max"].default_value = 0.75
    mr_c.inputs["To Min"].default_value = 0.0
    mr_c.inputs["To Max"].default_value = 0.65

    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["From Min"].default_value = 0.25
    mr_r.inputs["From Max"].default_value = 0.75
    mr_r.inputs["To Min"].default_value = rough_min
    mr_r.inputs["To Max"].default_value = rough_max

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], mr_c.inputs["Value"])
    nt.links.new(mr_c.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_enamel_mat(name, hex_color, roughness=0.28, metallic=0.05, coat=0.35, spec=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = hex_to_linear(hex_color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.14
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_espresso_ink_mat(name="Mat_Espresso_Ink", hex_color="#2E2421"):
    return make_enamel_mat(name, hex_color, roughness=0.82, metallic=0.02, coat=0.0, spec=0.12)


def make_emission_mat(name, hex_color="#FFE29A", strength=4.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = hex_to_linear(hex_color)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m


def make_patina_bronze_mat(name="Mat_Patina_Bronze"):
    """Sunlit Greek bronze with gentle oxidized sage-celadon patina variations."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 5.5
    n.inputs["Detail"].default_value = 4.0
    n.inputs["Roughness"].default_value = 0.62

    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.48
    mr.inputs["From Max"].default_value = 0.74
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 0.55

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear("#CFA65C")  # sunlit warm bronze
    mix_c.inputs["B"].default_value = hex_to_linear("#7FA896")  # oxidized sage patina

    mr_m = nt.nodes.new("ShaderNodeMapRange")
    mr_m.inputs["From Min"].default_value = 0.0
    mr_m.inputs["From Max"].default_value = 0.55
    mr_m.inputs["To Min"].default_value = 0.90
    mr_m.inputs["To Max"].default_value = 0.35

    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["From Min"].default_value = 0.0
    mr_r.inputs["From Max"].default_value = 0.55
    mr_r.inputs["To Min"].default_value = 0.25
    mr_r.inputs["To Max"].default_value = 0.60

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.003

    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(mr.outputs["Result"], mr_m.inputs["Value"])
    nt.links.new(mr_m.outputs["Result"], bsdf.inputs["Metallic"])
    nt.links.new(mr.outputs["Result"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


# ---------------------------------------------------------------------------
# Studio Cyclorama & Geometry Primitives
# ---------------------------------------------------------------------------
def build_parchment_cyc(col, mat, width=16.0, depth=14.0, back_y=5.5, curve_r=2.5, height=9.0, z_floor=0.0):
    """Smooth curved sunlit archival parchment studio backdrop."""
    bm = bmesh.new()
    segs = 24
    profile = []
    # Front flat floor
    profile.append((-depth * 0.5, z_floor))
    profile.append((back_y - curve_r, z_floor))
    # Smooth 90-degree cove curve
    for i in range(1, segs + 1):
        ang = -math.pi * 0.5 + (math.pi * 0.5) * (i / segs)
        y = (back_y - curve_r) + curve_r * math.cos(ang)
        z = (z_floor + curve_r) + curve_r * math.sin(ang)
        profile.append((y, z))
    # Vertical wall up
    profile.append((back_y, z_floor + height))

    nx = 8
    grid = []
    for (y, z) in profile:
        row = []
        for ix in range(nx + 1):
            x = -width * 0.5 + width * (ix / nx)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for j in range(len(grid) - 1):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))

    return make_mesh("Parchment_Cyclorama", bm, mat, col, smooth=True, angle_deg=60.0)


def create_beveled_ring(name, r_inner, r_outer, thickness, mat, col, segs=96, bevel=0.012, z_center=0.0):
    """Clean machined beveled flat ring in XY plane centered at z_center."""
    bm = bmesh.new()
    hz = thickness * 0.5
    b = min(bevel, (r_outer - r_inner) * 0.25, hz * 0.45)

    # 8-point beveled cross-section in (r, z)
    prof = [
        (r_inner + b,  hz),
        (r_outer - b,  hz),
        (r_outer,      hz - b),
        (r_outer,     -hz + b),
        (r_outer - b, -hz),
        (r_inner + b, -hz),
        (r_inner,     -hz + b),
        (r_inner,      hz - b),
    ]
    n_p = len(prof)
    rings = []
    for s in range(segs):
        ang = 2.0 * math.pi * s / segs
        ca, sa = math.cos(ang), math.sin(ang)
        ring = [bm.verts.new((r * ca, r * sa, z_center + z)) for (r, z) in prof]
        rings.append(ring)

    for s in range(segs):
        r0 = rings[s]
        r1 = rings[(s + 1) % segs]
        for k in range(n_p):
            k2 = (k + 1) % n_p
            bm.faces.new((r0[k], r1[k], r1[k2], r0[k2]))

    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=32.0)


def create_tube_polylines_mesh(name, polylines, radius, mat, col, sides=6, closed_flags=None):
    """Build ONE merged clean tubular mesh from multiple 3D polylines (super fast in EEVEE!)."""
    bm = bmesh.new()
    for p_idx, pts in enumerate(polylines):
        if len(pts) < 2:
            continue
        is_closed = False
        if closed_flags is not None and p_idx < len(closed_flags):
            is_closed = bool(closed_flags[p_idx])

        vecs = [Vector(p) for p in pts]
        # Filter consecutive duplicate points
        clean = [vecs[0]]
        for v in vecs[1:]:
            if (v - clean[-1]).length > 1e-5:
                clean.append(v)
        if len(clean) < 2:
            continue

        rings = []
        n = len(clean)
        for i, p in enumerate(clean):
            if i == 0:
                tang = (clean[1] - clean[0]).normalized()
            elif i == n - 1:
                tang = (clean[-1] - clean[-2]).normalized()
            else:
                t1 = (clean[i] - clean[i - 1]).normalized()
                t2 = (clean[i + 1] - clean[i]).normalized()
                tang = (t1 + t2)
                if tang.length < 1e-5:
                    tang = t1
                else:
                    tang.normalize()

            # Build stable orthonormal basis around tang
            up = p.normalized() if p.length > 1e-4 else Vector((0, 0, 1))
            if abs(tang.dot(up)) > 0.96:
                up = Vector((1, 0, 0)) if abs(tang.x) < 0.9 else Vector((0, 1, 0))
            u = tang.cross(up).normalized()
            v = tang.cross(u).normalized()

            ring = []
            for s in range(sides):
                ang = 2.0 * math.pi * s / sides
                off = (u * math.cos(ang) + v * math.sin(ang)) * radius
                ring.append(bm.verts.new(p + off))
            rings.append(ring)

        seg_count = n if is_closed else (n - 1)
        for i in range(seg_count):
            r0 = rings[i]
            r1 = rings[(i + 1) % n]
            for s in range(sides):
                s2 = (s + 1) % sides
                bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))

    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=45.0)


def create_star_points_mesh(name, star_positions_radii, mat, col, icosphere_subdiv=1):
    """Build ONE merged crisp icosphere starfield mesh from [(Vector(x,y,z), radius), ...]."""
    bm = bmesh.new()
    for pos, rad in star_positions_radii:
        bmesh.ops.create_icosphere(
            bm,
            subdivisions=icosphere_subdiv,
            radius=rad,
            matrix=Matrix.Translation(Vector(pos)),
        )
    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=60.0)


# ---------------------------------------------------------------------------
# Rendering + Encoding + 4-Frame QA Contact Sheet
# ---------------------------------------------------------------------------
def make_contact_sheet(frame_paths, out_png):
    os.makedirs(os.path.dirname(out_png), exist_ok=True)
    cmd = [FFMPEG, "-y"]
    for fp in frame_paths:
        cmd += ["-i", fp]
    cmd += [
        "-filter_complex",
        "[0:v]scale=270:480[a];[1:v]scale=270:480[b];[2:v]scale=270:480[c];[3:v]scale=270:480[d];[a][b][c][d]hstack=inputs=4[out]",
        "-map", "[out]",
        out_png,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Contact sheet ffmpeg error: {res.stderr}")


def encode_mp4(frames_dir, out_mp4, fps=FPS):
    os.makedirs(os.path.dirname(out_mp4), exist_ok=True)
    cmd = [
        FFMPEG, "-y",
        "-framerate", str(fps),
        "-i", os.path.join(frames_dir, "frame_%04d.png"),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "18",
        "-preset", "medium",
        "-movflags", "+faststart",
        out_mp4,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"MP4 encode ffmpeg error: {res.stderr}")


def render_clip(scene, num_frames, update_fn, mp4_path, qa_sheet_path, preview_only=False):
    t0 = time.time()
    out_dir = os.path.dirname(mp4_path)
    base = os.path.splitext(os.path.basename(mp4_path))[0]
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(os.path.dirname(qa_sheet_path), exist_ok=True)

    if preview_only:
        prev_dir = os.path.join(os.path.dirname(qa_sheet_path), f"_preview_{base}")
        shutil.rmtree(prev_dir, ignore_errors=True)
        os.makedirs(prev_dir, exist_ok=True)
        sample_frames = [
            0,
            int(round((num_frames - 1) * 0.33)),
            int(round((num_frames - 1) * 0.66)),
            num_frames - 1,
        ]
        paths = []
        for idx in sample_frames:
            update_fn(idx, num_frames)
            scene.frame_set(idx + 1)
            fp = os.path.join(prev_dir, f"f_{idx:04d}.png")
            scene.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            paths.append(fp)
        prev_sheet = qa_sheet_path.replace("_contact_sheet.png", "_preview_sheet.png")
        make_contact_sheet(paths, prev_sheet)
        elapsed = time.time() - t0
        print(f"[PREVIEW DONE] {prev_sheet} ({elapsed:.1f}s for 4 frames, {elapsed/4:.2f}s/f)", flush=True)
        return prev_sheet, elapsed

    frames_dir = os.path.join(out_dir, f"_frames_{base}")
    shutil.rmtree(frames_dir, ignore_errors=True)
    os.makedirs(frames_dir, exist_ok=True)

    for idx in range(num_frames):
        update_fn(idx, num_frames)
        scene.frame_set(idx + 1)
        fp = os.path.join(frames_dir, f"frame_{idx:04d}.png")
        scene.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        if idx % 24 == 0 or idx == num_frames - 1:
            dt = time.time() - t0
            print(f"  [{base}] frame {idx+1}/{num_frames} ({dt:.1f}s, {dt/(idx+1):.2f}s/f)", flush=True)

    encode_mp4(frames_dir, mp4_path, fps=FPS)
    qa_indices = [
        0,
        int(round((num_frames - 1) * 0.33)),
        int(round((num_frames - 1) * 0.66)),
        num_frames - 1,
    ]
    qa_paths = [os.path.join(frames_dir, f"frame_{i:04d}.png") for i in qa_indices]
    make_contact_sheet(qa_paths, qa_sheet_path)
    shutil.rmtree(frames_dir, ignore_errors=True)

    elapsed = time.time() - t0
    print(f"[RENDER DONE] {mp4_path} ({elapsed:.1f}s total, {elapsed/num_frames:.2f}s/f)", flush=True)
    return mp4_path, elapsed
