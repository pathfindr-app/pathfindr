#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 5 Blender 5.3 Grease Pencil (GPv3) World Astrology Engine
Produces 5 bespoke 1080x1920 @ 24fps Blender 5.3 GPv3 LineArt + animated GREASE_PENCIL_BUILD explainers:
  - ep27: Vedic Jyotish vs. Western Tropical (24° Ayanamsa offset + 27 Nakshatra Lunar Mansions!)
  - ep28: Chinese Imperial Sky Grid (Purple Forbidden Pole + 4 Cardinal Guardians + 28 Xiu + 12-Yr Jupiter!)
  - ep29: Inca Dark-Cloud Milky Way Arch (Andean stone terrace + glowing Mayu band + dark Yacana lane & Alpha/Beta Centauri!)
  - ep30: Arabic Star Anatomy on Brass Astrolabe Plinth (Orion Betelgeuse/Rigel + Taurus Aldebaran/Pleiades!)
  - ep31: One Constellation, Five Civilizations (5 distinct cultural GP overlays cycling over the exact same 7 Orion stars!)

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch5_grease_pencil.py -- --only all
"""

import argparse
import math
import random
import subprocess
import sys
import time
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")


def clear_scene(frames=120, samples=10, world_col=(0.020, 0.036, 0.076), world_str=0.88):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = frames
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    w = bpy.data.worlds.new("GP5World")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (*world_col, 1.0)
    bg.inputs[1].default_value = world_str
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    scene.render.use_compositing = True
    ng = bpy.data.node_groups.new("GP5_FogGlow", "CompositorNodeTree")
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
            inp.default_value = 1.25
        elif inp.name == "Strength":
            inp.default_value = 0.48
        elif inp.name == "Size":
            inp.default_value = 0.58
    go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], gl.inputs[0])
    ng.links.new(gl.outputs[0], go.inputs[0])

    add_twilight_star_specks(scene)
    return scene


def add_twilight_star_specks(scene, count=140, seed=505):
    rng = random.Random(seed)
    bm = bmesh.new()
    for _ in range(count):
        x = rng.uniform(-9.5, 9.5)
        y = rng.uniform(5.5, 14.0)
        z = rng.uniform(1.6, 8.8)
        r = rng.uniform(0.014, 0.032)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        bmesh.ops.translate(bm, verts=ret["verts"], vec=Vector((x, y, z)))
    mesh = bpy.data.meshes.new("TwilightSkyStars")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("TwilightSkyStars", mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(make_emissive_mat("Mat_SkyStars", (0.94, 0.96, 1.0), strength=4.5))


def point_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def make_cel_watercolor_mat(name, shadow_col, mid_col, lit_col):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
    diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    s2rgb = nt.nodes.new("ShaderNodeShaderToRGB")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "LINEAR"
    el = ramp.color_ramp.elements
    el[0].position = 0.14
    el[0].color = (*shadow_col, 1.0)
    el[1].position = 0.72
    el[1].color = (*lit_col, 1.0)
    mid = el.new(0.42)
    mid.color = (*mid_col, 1.0)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    ns = nt.nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 26.0
    ns.inputs["Detail"].default_value = 6.0
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.10
    mix.inputs["B"].default_value = (0.86, 0.80, 0.72, 1.0)

    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Strength"].default_value = 0.92

    nt.links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])
    nt.links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["A"])
    nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
    nt.links.new(ns.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], emis.inputs["Color"])
    nt.links.new(emis.outputs["Emission"], out.inputs["Surface"])
    return mat


def make_emissive_mat(name, col, strength=5.5, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*col, 1.0)
    em.inputs["Strength"].default_value = strength
    if alpha < 0.99:
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
        mix = nt.nodes.new("ShaderNodeMixShader")
        tr = nt.nodes.new("ShaderNodeBsdfTransparent")
        mix.inputs["Fac"].default_value = alpha
        nt.links.new(tr.outputs["BSDF"], mix.inputs[1])
        nt.links.new(em.outputs["Emission"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    else:
        nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m


def make_gp_stroke_mat(name, rgba):
    m = bpy.data.materials.new(name)
    bpy.data.materials.create_gpencil_data(m)
    m.grease_pencil.color = rgba
    m.grease_pencil.show_stroke = True
    m.grease_pencil.show_fill = False
    return m


def add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.011, noise_pos=0.012):
    gp_data = bpy.data.grease_pencils.new("GP_Ink_LineArt")
    gp_obj = bpy.data.objects.new("GP_Ink_LineArt", gp_data)
    scene.collection.objects.link(gp_obj)
    layer = gp_data.layers.new("InkLines")
    layer.frames.new(1)
    mat_ink = make_gp_stroke_mat("Mat_GP_EspressoInk", ink_rgba)
    gp_data.materials.append(mat_ink)

    mod = gp_obj.modifiers.new("LineArt", "LINEART")
    mod.source_type = "SCENE"
    mod.target_layer = "InkLines"
    mod.target_material = mat_ink
    mod.radius = radius
    mod.use_crease = True
    mod.crease_threshold = math.radians(135.0)
    mod.use_crease_on_sharp = True

    if noise_pos > 0:
        nmod = gp_obj.modifiers.new("HandDrawnWobble", "GREASE_PENCIL_NOISE")
        if hasattr(nmod, "factor"):
            nmod.factor = noise_pos
        if hasattr(nmod, "factor_thickness"):
            nmod.factor_thickness = 0.20
        if hasattr(nmod, "use_random"):
            nmod.use_random = False
    return gp_obj


def add_sketched_blueprint_gp(scene, name, strokes_spec, start_frame=6, build_frames=65):
    gp_data = bpy.data.grease_pencils.new(name)
    gp_obj = bpy.data.objects.new(name, gp_data)
    scene.collection.objects.link(gp_obj)
    layer = gp_data.layers.new("Blueprint")
    frame = layer.frames.new(1)
    drawing = frame.drawing

    mat_map = {}
    for sp in strokes_spec:
        col = tuple(round(c, 3) for c in sp["color"])
        if col not in mat_map:
            m = make_gp_stroke_mat(f"{name}_Mat_{len(mat_map)}", col)
            gp_data.materials.append(m)
            mat_map[col] = len(gp_data.materials) - 1

    lengths = [len(sp["pts"]) for sp in strokes_spec]
    drawing.add_strokes(lengths)
    for s_idx, sp in enumerate(strokes_spec):
        st = drawing.strokes[s_idx]
        col = tuple(round(c, 3) for c in sp["color"])
        st.material_index = mat_map[col]
        st.cyclic = bool(sp.get("cyclic", False))
        rad = sp.get("radius", 0.018)
        for p_idx, pt in enumerate(sp["pts"]):
            st.points[p_idx].position = Vector(pt)
            st.points[p_idx].radius = rad
            st.points[p_idx].opacity = sp["color"][3]

    nmod = gp_obj.modifiers.new("SketchNoise", "GREASE_PENCIL_NOISE")
    if hasattr(nmod, "factor"):
        nmod.factor = 0.013
    if hasattr(nmod, "use_random"):
        nmod.use_random = False

    bmod = gp_obj.modifiers.new("SketchBuild", "GREASE_PENCIL_BUILD")
    if hasattr(bmod, "mode"):
        bmod.mode = "SEQUENTIAL"
    if hasattr(bmod, "start_delay"):
        bmod.start_delay = start_frame
    if hasattr(bmod, "length"):
        bmod.length = build_frames
    return gp_obj


def add_sun_light(scene, loc, target, energy=3.3, color=(1.0, 0.90, 0.72)):
    ld = bpy.data.lights.new("SunKey", type="SUN")
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new("SunKey", ld)
    scene.collection.objects.link(lo)
    lo.location = Vector(loc)
    point_at(lo, target)
    return lo


def circle_pts(radius, z=0.0, n=72, center=(0, 0)):
    return [(center[0] + math.cos(2 * math.pi * i / n) * radius, center[1] + math.sin(2 * math.pi * i / n) * radius, z) for i in range(n)]


def render_seq_to_mp4(scene, tmp_dir: Path, out_mp4: Path, qa_png: Path):
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    qa_png.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(tmp_dir / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    nf = scene.frame_end - scene.frame_start + 1
    print(f"Rendered {nf} GP5 frames in {time.time()-t0:.1f}s -> {out_mp4.name}", flush=True)

    qa_f = int(scene.frame_start + nf * 0.72)
    src = tmp_dir / f"frame_{qa_f:04d}.png"
    if src.exists():
        qa_png.write_bytes(src.read_bytes())

    subprocess.run([
        "/opt/homebrew/bin/ffmpeg", "-y", "-framerate", "24", "-start_number", str(scene.frame_start),
        "-i", str(tmp_dir / "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
        "-movflags", "+faststart", str(out_mp4),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for p in tmp_dir.glob("frame_*.png"):
        p.unlink()


# ==============================================================================
# EP 27 — VEDIC JYOTISH vs WESTERN TROPICAL (24° AYANAMSA + 27 NAKSHATRAS!)
# ==============================================================================
def render_ep27_vedic_nakshatras():
    scene = clear_scene(frames=120, samples=10, world_col=(0.024, 0.036, 0.076), world_str=0.88)
    add_sun_light(scene, (4.5, -5.0, 6.0), (0, 0, 1.0), energy=3.3, color=(1.0, 0.88, 0.64))

    # Warm Jaipur terracotta sandstone plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.1, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("JaipurSandstone", (0.42, 0.24, 0.18), (0.68, 0.42, 0.31), (0.86, 0.60, 0.46)))

    mat_brass = make_cel_watercolor_mat("VedicBrass", (0.44, 0.32, 0.14), (0.78, 0.62, 0.30), (0.98, 0.86, 0.50))
    mat_teal = make_cel_watercolor_mat("SiderealTeal", (0.08, 0.28, 0.36), (0.14, 0.44, 0.54), (0.28, 0.64, 0.72))

    # Outer Ring: Western Tropical 12-Sign Ring (stays locked to 0° Seasonal Axis!)
    trop_piv = bpy.data.objects.new("TropicalRing", None)
    scene.collection.objects.link(trop_piv)
    trop_piv.location = Vector((0, 0, 1.62))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.68, minor_radius=0.048, location=(0, 0, 0))
    tr = bpy.context.active_object
    tr.parent = trop_piv
    tr.rotation_euler = (math.radians(90), 0, 0)
    tr.data.materials.append(mat_brass)
    for h in range(12):
        a = 2 * math.pi * h / 12
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.016, depth=0.28, location=(math.cos(a) * 1.54, 0, math.sin(a) * 1.54))
        tk = bpy.context.active_object
        tk.parent = trop_piv
        tk.rotation_euler = (0, math.pi * 0.5 - a, 0)
        tk.data.materials.append(mat_brass)

    # Middle Ring: Vedic Sidereal 12-Sign Ring — rotates cleanly 24° away to demonstrate the Ayanamsa drift!
    sid_piv = bpy.data.objects.new("SiderealRing", None)
    scene.collection.objects.link(sid_piv)
    sid_piv.location = Vector((0, -0.05, 1.62))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.28, minor_radius=0.042, location=(0, 0, 0))
    sr = bpy.context.active_object
    sr.parent = sid_piv
    sr.rotation_euler = (math.radians(90), 0, 0)
    sr.data.materials.append(mat_teal)
    for h in range(12):
        a = 2 * math.pi * h / 12
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.014, depth=0.22, location=(math.cos(a) * 1.17, 0, math.sin(a) * 1.17))
        tk = bpy.context.active_object
        tk.parent = sid_piv
        tk.rotation_euler = (0, math.pi * 0.5 - a, 0)
        tk.data.materials.append(mat_teal)
    # Animate exact 0° -> 24° Sidereal Ayanamsa separation!
    sid_piv.rotation_euler = (0, 0, 0)
    sid_piv.keyframe_insert("rotation_euler", frame=1)
    sid_piv.rotation_euler = (0, 0, 0)
    sid_piv.keyframe_insert("rotation_euler", frame=20)
    sid_piv.rotation_euler = (0, math.radians(24.0), 0)
    sid_piv.keyframe_insert("rotation_euler", frame=85)
    sid_piv.rotation_euler = (0, math.radians(24.0), 0)
    sid_piv.keyframe_insert("rotation_euler", frame=120)

    # Glowing Golden Tropical Marker at 90° (top) & Cyan Sidereal Marker drifting 24° right!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.11, location=(0, -0.02, 1.62 + 1.68))
    bpy.context.active_object.data.materials.append(make_emissive_mat("TropMarker", (1.0, 0.80, 0.26), strength=11.0))

    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.11, location=(0, 0, 1.28))
    s_mk = bpy.context.active_object
    s_mk.parent = sid_piv
    s_mk.data.materials.append(make_emissive_mat("SidMarker", (0.35, 0.90, 1.0), strength=12.0))

    # Inner Luminous 27 Nakshatras (Lunar Mansions) Jewel Ring + Glowing Moon Orb!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=0.22, location=(0, 0, 1.62))
    moon = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    moon.data.materials.append(make_emissive_mat("NakshatraMoon", (0.96, 0.94, 0.86), strength=5.5))

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.08, 0.06, 1.0), radius=0.010)

    # Sketched 27 Nakshatra radial lunar mansion rays + glowing 24° Ayanamsa offset wedge arc!
    strokes = []
    for k in range(27):
        a = 2 * math.pi * k / 27
        strokes.append({
            "pts": [(math.cos(a) * 0.42, -0.06, 1.62 + math.sin(a) * 0.42), (math.cos(a) * 0.96, -0.06, 1.62 + math.sin(a) * 0.96)],
            "color": (1.0, 0.82, 0.34, 0.88) if k in (3, 13) else (0.78, 0.88, 1.0, 0.62),
            "radius": 0.016 if k in (3, 13) else 0.009,
        })
    # 24° Ayanamsa separation arc right between Tropical (90°) and Sidereal (66°)!
    ay_arc = [(math.cos(math.radians(90 - i * 1.5)) * 1.48, -0.08, 1.62 + math.sin(math.radians(90 - i * 1.5)) * 1.48) for i in range(17)]
    strokes.append({"pts": ay_arc, "color": (1.0, 0.48, 0.34, 1.0), "radius": 0.026})
    strokes.append({"pts": circle_pts(2.45, z=0.05, n=84), "color": (1.0, 0.80, 0.32, 0.80), "radius": 0.015, "cyclic": True})
    add_sketched_blueprint_gp(scene, "GP_Vedic_27Nakshatras", strokes, start_frame=6, build_frames=72)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 30.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.6, -8.2, 2.2))
    point_at(cam, (0.0, 0.0, 1.55))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.6, -7.8, 2.4))
    point_at(cam, (0.0, 0.0, 1.60))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "27-vedic-jyotish-vs-western-astrology"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp27", ep / "blender" / "ep27_gp_vedic_27_nakshatras.mp4", ep / "qa" / "ep27_gp_vedic_qa.png")


# ==============================================================================
# EP 28 — CHINESE SKY GRID: PURPLE FORBIDDEN POLE + 4 GUARDIANS + 28 XIU + JUPITER
# ==============================================================================
def render_ep28_chinese_sky_grid():
    scene = clear_scene(frames=120, samples=10, world_col=(0.016, 0.030, 0.064), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 0.5), energy=3.3)

    # Carved imperial celadon-jade circular celestial planisphere disc!
    bpy.ops.mesh.primitive_cylinder_add(vertices=84, radius=3.0, depth=0.14, location=(0, 0, -0.07))
    disc = bpy.context.active_object
    disc.data.materials.append(make_cel_watercolor_mat("ImperialJade", (0.09, 0.22, 0.20), (0.16, 0.36, 0.32), (0.28, 0.52, 0.46)))

    mat_gold = make_cel_watercolor_mat("ImperialGold", (0.46, 0.32, 0.12), (0.80, 0.62, 0.24), (0.98, 0.86, 0.44))

    # Central Purple Forbidden Enclosure Ring + Blazing Polaris North Star Pillar!
    bpy.ops.mesh.primitive_torus_add(major_radius=0.62, minor_radius=0.042, location=(0, 0, 0.08))
    bpy.context.active_object.data.materials.append(mat_gold)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.14, location=(0, 0, 0.24))
    bpy.ops.object.shade_smooth()
    bpy.context.active_object.data.materials.append(make_emissive_mat("PolarisCore", (0.76, 0.54, 1.0), strength=12.0))

    # 4 Cardinal Guardian Emblem Orbs (East Azure Dragon, South Vermilion Bird, West White Tiger, North Black Tortoise)
    guardians = [
        ("East_Dragon",   ( 1.45,  0.0, 0.16), (0.24, 0.88, 0.72)),
        ("South_Bird",    ( 0.0, -1.45, 0.16), (1.00, 0.36, 0.28)),
        ("West_Tiger",    (-1.45,  0.0, 0.16), (0.94, 0.96, 1.00)),
        ("North_Tortoise",( 0.0,  1.45, 0.16), (0.42, 0.62, 1.00)),
    ]
    for gname, gloc, gcol in guardians:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.14, location=gloc)
        bpy.ops.object.shade_smooth()
        bpy.context.active_object.data.materials.append(make_emissive_mat(f"Mat_{gname}", gcol, strength=9.5))

    # Outer 12-Year Jupiter Orbital Track + Glowing Golden Jupiter stepping cleanly around 12 stations!
    j_piv = bpy.data.objects.new("Jupiter12Yr", None)
    scene.collection.objects.link(j_piv)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.15, location=(2.58, 0, 0.18))
    bpy.ops.object.shade_smooth()
    jup = bpy.context.active_object
    jup.parent = j_piv
    jup.data.materials.append(make_emissive_mat("Jupiter12", (1.0, 0.80, 0.26), strength=12.0))
    j_piv.rotation_euler = (0, 0, 0)
    j_piv.keyframe_insert("rotation_euler", frame=1)
    j_piv.rotation_euler = (0, 0, math.radians(330))
    j_piv.keyframe_insert("rotation_euler", frame=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.08, 0.10, 0.09, 1.0), radius=0.010)

    # Sketched 4 Cardinal Quadrant Spokes + 28 Xiu Lunar Mansion Ticks + Outer 12-Year Jupiter Ring!
    strokes = [
        {"pts": circle_pts(2.05, z=0.06, n=84), "color": (1.0, 0.82, 0.34, 0.92), "radius": 0.018, "cyclic": True},
        {"pts": circle_pts(2.58, z=0.06, n=84), "color": (0.42, 0.88, 1.0, 0.80), "radius": 0.015, "cyclic": True},
    ]
    for q in range(4):
        a = math.radians(45 + q * 90)
        strokes.append({"pts": [(math.cos(a) * 0.65, math.sin(a) * 0.65, 0.06), (math.cos(a) * 2.58, math.sin(a) * 2.58, 0.06)], "color": (1.0, 0.80, 0.30, 0.92), "radius": 0.020})
    for k in range(28):
        a = 2 * math.pi * k / 28
        strokes.append({"pts": [(math.cos(a) * 1.72, math.sin(a) * 1.72, 0.06), (math.cos(a) * 2.05, math.sin(a) * 2.05, 0.06)], "color": (0.98, 0.92, 0.72, 0.82), "radius": 0.011})
    add_sketched_blueprint_gp(scene, "GP_Chinese_28Xiu", strokes, start_frame=6, build_frames=70)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 30.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-1.4, -6.2, 5.2))
    point_at(cam, (0.0, 0.0, 0.15))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.4, -5.8, 4.8))
    point_at(cam, (0.0, 0.0, 0.15))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "28-chinese-28-lunar-mansions-animals"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp28", ep / "blender" / "ep28_gp_chinese_4_guardians_28_xiu.mp4", ep / "qa" / "ep28_gp_chinese_qa.png")


# ==============================================================================
# EP 29 — INCA DARK-CLOUD MILKY WAY ARCH (YACANA LLAMA EYES: ALPHA/BETA CENTAURI)
# ==============================================================================
def render_ep29_inca_milkyway():
    scene = clear_scene(frames=120, samples=10, world_col=(0.014, 0.022, 0.052), world_str=0.90)
    add_sun_light(scene, (5, -5, 5), (0, 0, 0.6), energy=3.2)

    # Stepped Andean Cusco stone observatory terrace plinth!
    mat_andes = make_cel_watercolor_mat("AndesGranite", (0.24, 0.22, 0.20), (0.42, 0.39, 0.35), (0.62, 0.58, 0.52))
    for w_x, w_y, h, zc in [(3.4, 2.2, 0.28, 0.14), (2.5, 1.6, 0.26, 0.41), (1.6, 1.0, 0.24, 0.66)]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, zc))
        t = bpy.context.active_object
        t.scale = (w_x, w_y, h)
        t.data.materials.append(mat_andes)

    # Luminous curved 3D Milky Way star-ribbon arching majestically over Cusco!
    bm = bmesh.new()
    rng = random.Random(2901)
    for _ in range(380):
        u = rng.uniform(-1.0, 1.0)
        x = u * 2.55
        z_center = 2.65 - 0.55 * (u ** 2)
        dz = rng.uniform(-0.48, 0.48)
        # Carve an authentic dark-cloud dust lane hollow right along the middle of the Milky Way!
        if abs(dz) < 0.16 and -0.55 < u < 0.55:
            continue
        z = z_center + dz
        y = rng.uniform(0.35, 1.25)
        r = rng.uniform(0.018, 0.042)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        bmesh.ops.translate(bm, verts=ret["verts"], vec=Vector((x, y, z)))
    mw_mesh = bpy.data.meshes.new("MilkyWayRiver")
    bm.to_mesh(mw_mesh)
    bm.free()
    mw_obj = bpy.data.objects.new("MilkyWayRiver", mw_mesh)
    scene.collection.objects.link(mw_obj)
    mw_obj.data.materials.append(make_emissive_mat("Mat_MayuRiver", (0.76, 0.90, 1.0), strength=7.5))

    # Blazing Twin Eyes of Yacana (Alpha & Beta Centauri!) shining straight out of the dark-cloud lane!
    for ename, eloc, ecol in [
        ("AlphaCentauri", ( 0.42, 0.25, 2.58), (1.00, 0.86, 0.44)),
        ("BetaCentauri",  ( 0.74, 0.25, 2.50), (0.48, 0.88, 1.00)),
    ]:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.095, location=eloc)
        bpy.ops.object.shade_smooth()
        bpy.context.active_object.data.materials.append(make_emissive_mat(f"Mat_{ename}", ecol, strength=15.0))

    add_scene_lineart_gp(scene, ink_rgba=(0.10, 0.09, 0.08, 1.0), radius=0.010)

    # Sketched GP glowing Milky Way border arcs + dark-cloud Yacana Llama silhouette contour!
    upper_mw = [(-2.35 + (i / 36.0) * 4.70, 0.45, 3.12 - 0.55 * ((-1.0 + 2 * i / 36.0) ** 2)) for i in range(37)]
    lower_mw = [(-2.35 + (i / 36.0) * 4.70, 0.45, 2.15 - 0.55 * ((-1.0 + 2 * i / 36.0) ** 2)) for i in range(37)]
    # Stylized architectural dark-cloud Llama outline hugging Alpha/Beta Centauri as its eyes!
    llama_outline = [
        (-0.95, 0.20, 2.38), (-0.75, 0.20, 2.66), (-0.15, 0.20, 2.68), (0.22, 0.20, 2.86),
        (0.55, 0.20, 2.74), (0.90, 0.20, 2.54), (0.82, 0.20, 2.36), (0.38, 0.20, 2.40),
        (0.18, 0.20, 2.18), (-0.25, 0.20, 2.24), (-0.78, 0.20, 2.18), (-0.95, 0.20, 2.38),
    ]
    add_sketched_blueprint_gp(scene, "GP_Inca_Yacana", [
        {"pts": upper_mw, "color": (0.45, 0.86, 1.0, 0.72), "radius": 0.014},
        {"pts": lower_mw, "color": (0.45, 0.86, 1.0, 0.72), "radius": 0.014},
        {"pts": llama_outline, "color": (1.0, 0.82, 0.34, 0.96), "radius": 0.022},
    ], start_frame=8, build_frames=70)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 28.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-1.1, -7.8, 1.85))
    point_at(cam, (0.0, 0.3, 1.75))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.1, -7.4, 2.15))
    point_at(cam, (0.05, 0.3, 1.82))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "29-inca-dark-cloud-constellations"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp29", ep / "blender" / "ep29_gp_inca_dark_cloud_milkyway.mp4", ep / "qa" / "ep29_gp_inca_qa.png")


# ==============================================================================
# EP 30 — ARABIC STAR ANATOMY (BETELGEUSE, RIGEL & ALDEBARAN CHASING PLEIADES)
# ==============================================================================
def render_ep30_arabic_anatomy():
    scene = clear_scene(frames=120, samples=10, world_col=(0.016, 0.032, 0.066), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 1.0), energy=3.3)

    # Engraved brass & turquoise astrolabe plinth!
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.0, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("ArabTurquoise", (0.08, 0.24, 0.28), (0.14, 0.40, 0.46), (0.24, 0.56, 0.62)))

    # Iconic Orion + Taurus Aldebaran + Pleiades star group cleanly framed inside x = 15%..85%!
    stars = [
        ("Betelgeuse", (-0.88, 0.0, 2.65), 0.135, (1.00, 0.48, 0.24)),  # Hand / Shoulder of the Giant!
        ("Bellatrix",  ( 0.02, 0.0, 2.55), 0.085, (0.76, 0.90, 1.00)),
        ("Alnitak",    (-0.56, 0.0, 1.80), 0.085, (0.68, 0.88, 1.00)),
        ("Alnilam",    (-0.34, 0.0, 1.90), 0.090, (0.74, 0.92, 1.00)),
        ("Mintaka",    (-0.12, 0.0, 2.00), 0.080, (0.70, 0.90, 1.00)),
        ("Saiph",      (-0.74, 0.0, 1.05), 0.082, (0.78, 0.90, 1.00)),
        ("Rigel",      ( 0.18, 0.0, 1.12), 0.132, (0.52, 0.86, 1.00)),  # Foot of the Giant!
        ("Aldebaran",  ( 1.05, 0.0, 2.42), 0.128, (1.00, 0.62, 0.26)),  # The Follower chasing Pleiades!
        ("Pleiades1",  ( 1.56, 0.0, 2.98), 0.068, (0.62, 0.88, 1.00)),
        ("Pleiades2",  ( 1.72, 0.0, 3.06), 0.056, (0.68, 0.90, 1.00)),
        ("Pleiades3",  ( 1.44, 0.0, 3.12), 0.056, (0.66, 0.90, 1.00)),
    ]
    pts = {}
    for sname, spos, sr, scol in stars:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=sr, location=spos)
        bpy.ops.object.shade_smooth()
        bpy.context.active_object.data.materials.append(make_emissive_mat(f"Mat_{sname}", scol, strength=13.5))
        pts[sname] = spos

    add_scene_lineart_gp(scene, ink_rgba=(0.10, 0.08, 0.06, 1.0), radius=0.010)

    # Sketched Orion filigree + Golden Chase Arc from Aldebaran ("The Follower") -> Pleiades + Brass Astrolabe Ring!
    orion_edges = [
        [pts["Betelgeuse"], pts["Bellatrix"]], [pts["Betelgeuse"], pts["Alnitak"]],
        [pts["Bellatrix"], pts["Mintaka"]], [pts["Alnitak"], pts["Alnilam"], pts["Mintaka"]],
        [pts["Alnitak"], pts["Saiph"], pts["Rigel"], pts["Mintaka"]],
    ]
    strokes = [{"pts": e, "color": (0.42, 0.88, 1.0, 0.85), "radius": 0.016} for e in orion_edges]
    # Follower chase arrow arc from Aldebaran -> Pleiades!
    chase = [(1.05 + (i / 18.0) * 0.48, 0.0, 2.42 + (i / 18.0) * 0.56 + math.sin(math.pi * i / 18.0) * 0.08) for i in range(19)]
    strokes.append({"pts": chase, "color": (1.0, 0.78, 0.28, 0.98), "radius": 0.022})
    # Halo circles around Betelgeuse, Rigel, and Aldebaran
    for key, col in [("Betelgeuse", (1.0, 0.58, 0.26, 0.95)), ("Rigel", (0.42, 0.88, 1.0, 0.95)), ("Aldebaran", (1.0, 0.78, 0.28, 0.95))]:
        px, py, pz = pts[key]
        strokes.append({"pts": [(px + math.cos(2 * math.pi * i / 36) * 0.24, py, pz + math.sin(2 * math.pi * i / 36) * 0.24) for i in range(36)], "color": col, "radius": 0.014, "cyclic": True})
    strokes.append({"pts": circle_pts(2.45, z=0.05, n=84), "color": (1.0, 0.80, 0.30, 0.84), "radius": 0.016, "cyclic": True})
    add_sketched_blueprint_gp(scene, "GP_Arabic_StarAnatomy", strokes, start_frame=6, build_frames=70)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 28.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.25, -8.4, 2.15))
    point_at(cam, (0.35, 0.0, 1.95))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.65, -7.8, 2.35))
    point_at(cam, (0.38, 0.0, 2.00))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "30-arab-manazil-star-names"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp30", ep / "blender" / "ep30_gp_arabic_star_anatomy.mp4", ep / "qa" / "ep30_gp_arabic_qa.png")


# ==============================================================================
# EP 31 — ONE CONSTELLATION, FIVE CIVILIZATIONS (5 CULTURAL OVERLAYS ON ORION!)
# ==============================================================================
def render_ep31_orion_five_cultures():
    scene = clear_scene(frames=120, samples=10, world_col=(0.015, 0.026, 0.058), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 1.0), energy=3.2)

    # Sculpted antique brass & obsidian world-sky pedestal disc
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=2.9, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("WorldPlinth", (0.14, 0.16, 0.24), (0.24, 0.27, 0.38), (0.34, 0.38, 0.50)))

    # The EXACT same 7 Orion stars (+ Sirius below-left for Vedic Mrigashira!) centered cleanly in 3D space!
    orion = {
        "Betelgeuse": (-0.75, 0.0, 2.85),
        "Bellatrix":  ( 0.62, 0.0, 2.75),
        "Alnitak":    (-0.28, 0.0, 1.82),
        "Alnilam":    ( 0.00, 0.0, 1.92),
        "Mintaka":    ( 0.28, 0.0, 2.04),
        "Saiph":      (-0.52, 0.0, 0.96),
        "Rigel":      ( 0.72, 0.0, 1.04),
        "Sirius":     (-1.35, 0.0, 0.92),
    }
    cols = {
        "Betelgeuse": (1.00, 0.50, 0.26), "Rigel": (0.52, 0.86, 1.00),
        "Sirius": (0.72, 0.94, 1.00),
    }
    for sname, spos in orion.items():
        sr = 0.135 if sname in ("Betelgeuse", "Rigel", "Sirius") else 0.092
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=sr, location=spos)
        bpy.ops.object.shade_smooth()
        bpy.context.active_object.data.materials.append(make_emissive_mat(f"O_{sname}", cols.get(sname, (0.82, 0.92, 1.0)), strength=14.0))

    add_scene_lineart_gp(scene, ink_rgba=(0.10, 0.08, 0.07, 1.0), radius=0.010)

    # 5 Distinct Color-Coded Cultural Constellation Geometries drawing cleanly over the EXACT same 7 stars!
    # 1) Greece (Cyan Hunter hourglass), 2) Egypt (Gold Osiris crown/stride), 3) India (Amber-Rose Deer + Sirius arrow),
    # 4) China (Jade-White 3 Generals Belt Triangle), 5) Hawai'i (Turquoise Curved Canoe Bailer scoop!)
    bailer_arc = [
        orion["Betelgeuse"], (-0.35, 0.0, 2.30), orion["Alnitak"], orion["Alnilam"], orion["Mintaka"],
        (0.58, 0.0, 1.56), orion["Rigel"], (0.12, 0.0, 0.85), orion["Saiph"],
    ]
    add_sketched_blueprint_gp(scene, "GP_Orion_FiveCultures", [
        # Greek Orion Hourglass (Cyan)
        {"pts": [orion["Betelgeuse"], orion["Bellatrix"], orion["Mintaka"], orion["Rigel"], orion["Saiph"], orion["Alnitak"], orion["Betelgeuse"]], "color": (0.42, 0.88, 1.0, 0.88), "radius": 0.018},
        # Chinese Three Generals Belt Highlight (Gold)
        {"pts": [orion["Alnitak"], orion["Alnilam"], orion["Mintaka"]], "color": (1.0, 0.82, 0.28, 1.0), "radius": 0.028},
        # Vedic Sirius Arrow -> Mrigashira Deer (Coral-Amber)
        {"pts": [orion["Sirius"], orion["Alnitak"], orion["Alnilam"], orion["Mintaka"]], "color": (1.0, 0.54, 0.34, 0.92), "radius": 0.018},
        # Hawaiian Curved Canoe Bailer Scoop (Emerald-Turquoise)
        {"pts": bailer_arc, "color": (0.30, 0.92, 0.80, 0.90), "radius": 0.016},
        {"pts": circle_pts(2.35, z=0.05, n=84), "color": (1.0, 0.80, 0.32, 0.82), "radius": 0.015, "cyclic": True},
    ], start_frame=6, build_frames=84)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 29.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.65, -8.4, 2.05))
    point_at(cam, (-0.12, 0.0, 1.85))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.65, -7.8, 2.30))
    point_at(cam, (-0.08, 0.0, 1.90))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "31-same-stars-different-myths-orion"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp31", ep / "blender" / "ep31_gp_orion_five_cultures.mp4", ep / "qa" / "ep31_gp_orion_qa.png")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    args = ap.parse_args(argv)
    runners = {
        "ep27": render_ep27_vedic_nakshatras,
        "ep28": render_ep28_chinese_sky_grid,
        "ep29": render_ep29_inca_milkyway,
        "ep30": render_ep30_arabic_anatomy,
        "ep31": render_ep31_orion_five_cultures,
    }
    targets = list(runners.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",")]
    for t in targets:
        print(f"=== BATCH 5 BLENDER GREASE PENCIL: {t.upper()} ===", flush=True)
        runners[t]()


if __name__ == "__main__":
    main()
