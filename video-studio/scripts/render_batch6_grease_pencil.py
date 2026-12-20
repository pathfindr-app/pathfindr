#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 6 Blender 5.3 Grease Pencil (GPv3) Sacred Mysteries & Cosmic Rhythm Engine
Produces 5 bespoke 1080x1920 @ 24fps Blender 5.3 GPv3 LineArt + animated GREASE_PENCIL_BUILD explainers:
  - ep32: Temple of Delphi (Intersecting Parnassus Fault Lines + Sacred Tripod + 7th-Day Lunar/Delphinus Alignment)
  - ep34: Astraea / Virgo (Golden Celestial Balance Scales + Blazing Blue Spica & Virgo Star Geometry)
  - ep35: Lunar Biological Clock (Earth-Moon Tidal & Moonlight Spectrum Synchronization Wheel)
  - ep37: Yoga, Zen & Qi Cosmic Rhythm (12 Surya Namaskar Solar Stations × 24 Daoist Solar Terms Concentric Wheel)
  - ep38: 11.07-Year Solar Dynamo Mystery (Sun Magnetic Field + Aligned Venus, Earth & Jupiter Gravitational Tug)

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch6_grease_pencil.py -- --only all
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


def clear_scene(frames=120, samples=10, world_col=(0.022, 0.034, 0.068), world_str=0.88):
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

    w = bpy.data.worlds.new("GP6World")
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
    ng = bpy.data.node_groups.new("GP6_FogGlow", "CompositorNodeTree")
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
            inp.default_value = 0.46
        elif inp.name == "Size":
            inp.default_value = 0.56
    go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], gl.inputs[0])
    ng.links.new(gl.outputs[0], go.inputs[0])

    add_twilight_star_specks(scene)
    return scene


def add_twilight_star_specks(scene, count=125, seed=606):
    rng = random.Random(seed)
    bm = bmesh.new()
    for _ in range(count):
        x = rng.uniform(-9.5, 9.5)
        y = rng.uniform(5.5, 14.0)
        z = rng.uniform(1.6, 8.8)
        r = rng.uniform(0.013, 0.030)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        bmesh.ops.translate(bm, verts=ret["verts"], vec=Vector((x, y, z)))
    mesh = bpy.data.meshes.new("TwilightSkyStars")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("TwilightSkyStars", mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(make_emissive_mat("Mat_SkyStars", (0.95, 0.96, 1.0), strength=4.2))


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


def make_emissive_mat(name, col, strength=5.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*col, 1.0)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    return m


def make_gp_stroke_mat(name, rgba):
    m = bpy.data.materials.new(name)
    bpy.data.materials.create_gpencil_data(m)
    m.grease_pencil.color = rgba
    m.grease_pencil.show_stroke = True
    m.grease_pencil.show_fill = False
    return m


def add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.011, noise_pos=0.011):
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
        nmod.factor = 0.012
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


def add_smooth_sphere(name, loc, radius, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=18, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.materials.append(mat)
    return obj


def render_seq_to_mp4(scene, tmp_dir: Path, out_mp4: Path, qa_png: Path):
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    qa_png.parent.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    for f in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(f)
        scene.render.filepath = str(tmp_dir / f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
    mid_frame = tmp_dir / f"frame_{int(scene.frame_end * 0.72):04d}.png"
    subprocess.run(["cp", str(mid_frame), str(qa_png)], check=True)
    subprocess.run([
        "/opt/homebrew/bin/ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-framerate", "24", "-i", str(tmp_dir / "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16",
        "-movflags", "+faststart", str(out_mp4),
    ], check=True)
    for png in tmp_dir.glob("frame_*.png"):
        png.unlink()
    print(f"Rendered {scene.frame_end} GP6 frames in {time.time()-t0:.1f}s -> {out_mp4.name}")


# ==============================================================================
# EP 32 — TEMPLE OF DELPHI: TWO INTERSECTING FAULT LINES + SACRED VAPOR + LUNAR RING
# ==============================================================================
def build_ep32():
    scene = clear_scene(frames=120, samples=10, world_col=(0.042, 0.024, 0.048), world_str=0.88)
    add_sun_light(scene, (5.5, -6.5, 8.5), (0, 0, 1.0), energy=3.4, color=(1.0, 0.88, 0.80))

    mat_marble = make_cel_watercolor_mat("MarblePlinth", (0.58, 0.49, 0.48), (0.78, 0.69, 0.66), (0.92, 0.85, 0.82))
    mat_rose = make_cel_watercolor_mat("RoseSanctum", (0.55, 0.34, 0.38), (0.76, 0.52, 0.55), (0.88, 0.68, 0.70))
    mat_gold = make_emissive_mat("GoldBeacon", (0.98, 0.80, 0.36), strength=5.8)
    mat_vapor = make_emissive_mat("VaporGlow", (0.52, 0.90, 0.88), strength=5.0)

    # Stepped circular marble sanctuary floor
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.0, depth=0.22, location=(0, 0, -0.11))
    bpy.context.active_object.data.materials.append(mat_marble)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.55, depth=0.14, location=(0, 0, 0.07))
    bpy.context.active_object.data.materials.append(mat_rose)

    # Central Omphalos / Sacred Tripod basin
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.42, radius2=0.18, depth=0.58, location=(0, 0, 0.42))
    bpy.context.active_object.data.materials.append(mat_marble)
    add_smooth_sphere("VaporCore", (0, 0, 0.86), 0.16, mat_vapor)

    # Glowing Delphinus 5-star diamond above the sanctuary
    delphinus = [(-0.85, 0.0, 2.85), (-0.25, 0.0, 3.22), (0.35, 0.0, 2.98), (0.05, 0.0, 2.52), (-0.55, 0.0, 2.48)]
    for i, p in enumerate(delphinus):
        add_smooth_sphere(f"Delphinus_{i}", p, 0.10 if i == 1 else 0.075, mat_gold)
    # 7th-day Crescent Moon orb on lunar arc
    add_smooth_sphere("Lunar7th", (1.65, 0.0, 2.35), 0.17, make_emissive_mat("MoonOrb", (0.98, 0.95, 0.88), strength=6.2))

    # GP Blueprint: Two intersecting tectonic fault lines across plinth + rising vapor spiral + lunar 7-day arc + Delphinus lines
    strokes = [
        {"pts": [(-2.75, -1.25, 0.02), (0.0, 0.0, 0.15), (2.75, 1.25, 0.02)], "color": (0.96, 0.50, 0.44, 0.96), "radius": 0.030},
        {"pts": [(-2.15, 1.95, 0.02), (0.0, 0.0, 0.15), (2.15, -1.95, 0.02)], "color": (0.96, 0.50, 0.44, 0.96), "radius": 0.030},
        {"pts": circle_pts(2.55, z=0.03, n=72), "color": (0.94, 0.78, 0.42, 0.88), "cyclic": True, "radius": 0.018},
        {"pts": [(math.cos(i * 0.45) * (0.12 + i * 0.012), math.sin(i * 0.45) * (0.12 + i * 0.012), 0.75 + i * 0.10) for i in range(18)], "color": (0.54, 0.92, 0.88, 0.92), "radius": 0.020},
        {"pts": [delphinus[0], delphinus[1], delphinus[2], delphinus[3], delphinus[4], delphinus[0]], "color": (0.96, 0.82, 0.46, 0.95), "radius": 0.018},
        {"pts": [(math.cos(math.radians(a)) * 2.15, 0.0, 1.05 + math.sin(math.radians(a)) * 1.95) for a in range(15, 166, 5)], "color": (0.94, 0.86, 0.78, 0.82), "radius": 0.016},
    ]
    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_DelphiFaults", strokes, start_frame=6, build_frames=78)

    cam_d = bpy.data.cameras.new("Cam32")
    cam_d.lens = 44.0
    cam = bpy.data.objects.new("Cam32", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for f, ang, z in [(1, -16, 3.6), (120, 14, 3.9)]:
        r = 7.4
        cam.location = Vector((math.sin(math.radians(ang)) * r, -math.cos(math.radians(ang)) * r, z))
        point_at(cam, (0, 0, 1.35))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes/32-temple-of-delphi-oracle-stars"
    render_seq_to_mp4(scene, ep / "blender/tmp_gp32", ep / "blender/ep32_gp_delphi_faults_stars.mp4", ep / "qa/ep32_gp_delphi_qa.png")


# ==============================================================================
# EP 34 — ASTRAEA / VIRGO: GOLDEN BALANCE SCALES + BLAZING SPICA & VIRGO
# ==============================================================================
def build_ep34():
    scene = clear_scene(frames=120, samples=10, world_col=(0.040, 0.024, 0.044), world_str=0.88)
    add_sun_light(scene, (5.0, -6.5, 8.0), (0, 0, 1.4), energy=3.4, color=(1.0, 0.90, 0.82))

    mat_rose_disc = make_cel_watercolor_mat("RoseDisc", (0.58, 0.40, 0.44), (0.76, 0.58, 0.61), (0.89, 0.75, 0.77))
    mat_gold = make_emissive_mat("GoldStar", (0.98, 0.80, 0.36), strength=5.8)
    mat_spica = make_emissive_mat("SpicaBlue", (0.62, 0.88, 1.0), strength=7.2)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.85, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_rose_disc)

    # Central brass scales pillar
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.08, depth=2.15, location=(0, 0, 1.07))
    bpy.context.active_object.data.materials.append(make_cel_watercolor_mat("BrassPillar", (0.55, 0.40, 0.16), (0.80, 0.63, 0.28), (0.96, 0.83, 0.46)))

    # Virgo + Libra major stars hovering behind/around the golden balance beam
    spica = (-0.95, 0.0, 2.75)
    virgo_pts = [(-1.65, 0.0, 3.15), spica, (-0.15, 0.0, 2.95), (0.45, 0.0, 3.45), (-0.65, 0.0, 3.55)]
    libra_pts = [(0.95, 0.0, 2.65), (1.62, 0.0, 2.88), (1.42, 0.0, 2.18)]
    add_smooth_sphere("Spica", spica, 0.16, mat_spica)
    for i, p in enumerate(virgo_pts):
        if p != spica:
            add_smooth_sphere(f"Virgo_{i}", p, 0.085, mat_gold)
    for i, p in enumerate(libra_pts):
        add_smooth_sphere(f"Libra_{i}", p, 0.09, mat_gold)

    # Golden GP Libra scales beam + pans + Virgo/Spica geometry
    strokes = [
        {"pts": [(-1.35, 0.0, 2.02), (1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.98), "radius": 0.026},
        {"pts": [(-1.35, 0.0, 2.02), (-1.70, 0.0, 1.18), (-1.00, 0.0, 1.18), (-1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.92), "radius": 0.017},
        {"pts": [(1.35, 0.0, 2.02), (1.00, 0.0, 1.18), (1.70, 0.0, 1.18), (1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.92), "radius": 0.017},
        {"pts": [virgo_pts[0], virgo_pts[1], virgo_pts[2], virgo_pts[3], virgo_pts[4], virgo_pts[2]], "color": (0.72, 0.92, 1.0, 0.92), "radius": 0.017},
        {"pts": [libra_pts[0], libra_pts[1], libra_pts[2], libra_pts[0]], "color": (0.98, 0.82, 0.42, 0.92), "radius": 0.018},
        {"pts": circle_pts(2.40, z=0.02, n=72), "color": (0.96, 0.80, 0.42, 0.85), "cyclic": True, "radius": 0.018},
    ]
    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_AstraeaVirgo", strokes, start_frame=6, build_frames=75)

    cam_d = bpy.data.cameras.new("Cam34")
    cam_d.lens = 45.0
    cam = bpy.data.objects.new("Cam34", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for f, ang, z in [(1, -12, 3.2), (120, 14, 3.5)]:
        r = 7.6
        cam.location = Vector((math.sin(math.radians(ang)) * r, -math.cos(math.radians(ang)) * r, z))
        point_at(cam, (0, 0, 1.75))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes/34-astraea-virgo-goddess-journey"
    render_seq_to_mp4(scene, ep / "blender/tmp_gp34", ep / "blender/ep34_gp_astraea_virgo_scales.mp4", ep / "qa/ep34_gp_astraea_qa.png")


# ==============================================================================
# EP 35 — LUNAR BIOLOGICAL CLOCK: 29.5-DAY MOON CYCLE & LIVING EARTH TIDE WAVE
# ==============================================================================
def build_ep35():
    scene = clear_scene(frames=120, samples=10, world_col=(0.018, 0.036, 0.068), world_str=0.88)
    add_sun_light(scene, (5.0, -6.5, 8.5), (0, 0, 0.8), energy=3.3, color=(0.92, 0.95, 1.0))

    mat_ocean = make_cel_watercolor_mat("OceanSlate", (0.24, 0.39, 0.49), (0.38, 0.56, 0.67), (0.58, 0.74, 0.84))
    mat_earth = make_cel_watercolor_mat("EarthBlue", (0.18, 0.38, 0.56), (0.30, 0.56, 0.74), (0.50, 0.75, 0.89))
    mat_moon = make_emissive_mat("SilverMoon", (0.94, 0.97, 1.0), strength=6.6)
    mat_coral = make_emissive_mat("CoralPulse", (0.98, 0.62, 0.54), strength=5.4)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.95, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_ocean)

    add_smooth_sphere("EarthCenter", (0, 0, 1.45), 0.54, mat_earth)
    # Orbiting Full Moon + animated revolution
    moon = add_smooth_sphere("MoonOrb", (0, 0, 2.95), 0.24, mat_moon)
    for f, deg in [(1, 20), (120, 145)]:
        rad = math.radians(deg)
        moon.location = Vector((math.cos(rad) * 1.95, 0.0, 1.45 + math.sin(rad) * 1.65))
        moon.keyframe_insert("location", frame=f)

    # 8 lunar phase pearls around flat tidal ring
    for i in range(8):
        a = 2 * math.pi * i / 8.0
        add_smooth_sphere(f"Phase_{i}", (math.cos(a) * 2.15, math.sin(a) * 2.15, 0.14), 0.11 if i in (0, 4) else 0.075, mat_coral if i == 4 else mat_moon)

    strokes = [
        {"pts": circle_pts(2.15, z=0.03, n=72), "color": (0.88, 0.94, 1.0, 0.90), "cyclic": True, "radius": 0.020},
        {"pts": circle_pts(1.32, z=0.03, n=64), "color": (0.98, 0.64, 0.56, 0.85), "cyclic": True, "radius": 0.016},
        {"pts": [(math.cos(2 * math.pi * i / 72) * 1.95, 0.0, 1.45 + math.sin(2 * math.pi * i / 72) * 1.65) for i in range(72)], "color": (0.96, 0.84, 0.48, 0.90), "cyclic": True, "radius": 0.018},
        {"pts": [(math.cos(2 * math.pi * i / 64) * (0.85 + 0.18 * math.cos(2 * (2 * math.pi * i / 64))), 0.0, 1.45 + math.sin(2 * math.pi * i / 64) * (0.85 + 0.18 * math.cos(2 * (2 * math.pi * i / 64)))) for i in range(64)], "color": (0.56, 0.90, 0.96, 0.92), "cyclic": True, "radius": 0.019},
    ]
    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_LunarClock", strokes, start_frame=6, build_frames=74)

    cam_d = bpy.data.cameras.new("Cam35")
    cam_d.lens = 44.0
    cam = bpy.data.objects.new("Cam35", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for f, ang, z in [(1, -14, 3.6), (120, 16, 3.8)]:
        r = 7.4
        cam.location = Vector((math.sin(math.radians(ang)) * r, -math.cos(math.radians(ang)) * r, z))
        point_at(cam, (0, 0, 1.35))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes/35-lunar-effect-oceans-science-cant-explain"
    render_seq_to_mp4(scene, ep / "blender/tmp_gp35", ep / "blender/ep35_gp_lunar_bio_clock.mp4", ep / "qa/ep35_gp_lunar_qa.png")


# ==============================================================================
# EP 37 — YOGA, ZEN & QI: 12 SURYA SOLAR STATIONS × 24 DAOIST SOLAR TERMS WHEEL
# ==============================================================================
def build_ep37():
    scene = clear_scene(frames=120, samples=10, world_col=(0.018, 0.042, 0.040), world_str=0.88)
    add_sun_light(scene, (5.5, -6.0, 8.5), (0, 0, 0.6), energy=3.4, color=(1.0, 0.92, 0.78))

    mat_sage = make_cel_watercolor_mat("SageDisc", (0.34, 0.48, 0.42), (0.50, 0.66, 0.59), (0.68, 0.81, 0.74))
    mat_sun = make_emissive_mat("SuryaSun", (1.0, 0.84, 0.36), strength=6.6)
    mat_jade = make_emissive_mat("QiPearl", (0.64, 0.95, 0.82), strength=5.0)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.95, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_sage)

    add_smooth_sphere("SuryaCore", (0, 0, 0.28), 0.36, mat_sun)

    # 12 inner Surya Namaskar solar nodes + 24 outer Daoist Solar Term (Jieqi) ticks
    strokes = [
        {"pts": circle_pts(1.38, z=0.04, n=72), "color": (0.98, 0.82, 0.38, 0.96), "cyclic": True, "radius": 0.022},
        {"pts": circle_pts(2.42, z=0.04, n=72), "color": (0.68, 0.94, 0.84, 0.94), "cyclic": True, "radius": 0.020},
    ]
    for i in range(12):
        a = 2 * math.pi * i / 12.0
        add_smooth_sphere(f"Surya_{i}", (math.cos(a) * 1.38, math.sin(a) * 1.38, 0.14), 0.095, mat_sun if i % 3 == 0 else mat_jade)
        strokes.append({"pts": [(math.cos(a) * 0.52, math.sin(a) * 0.52, 0.04), (math.cos(a) * 1.38, math.sin(a) * 1.38, 0.04)], "color": (0.98, 0.82, 0.40, 0.88), "radius": 0.015})
    for i in range(24):
        a = 2 * math.pi * i / 24.0
        strokes.append({"pts": [(math.cos(a) * 2.08, math.sin(a) * 2.08, 0.04), (math.cos(a) * 2.42, math.sin(a) * 2.42, 0.04)], "color": (0.72, 0.96, 0.86, 0.92), "radius": 0.015})

    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_SuryaQiWheel", strokes, start_frame=6, build_frames=78)

    cam_d = bpy.data.cameras.new("Cam37")
    cam_d.lens = 44.0
    cam = bpy.data.objects.new("Cam37", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for f, ang, z in [(1, -18, 4.9), (120, 18, 5.2)]:
        r = 6.2
        cam.location = Vector((math.sin(math.radians(ang)) * r, -math.cos(math.radians(ang)) * r, z))
        point_at(cam, (0, 0, 0.15))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes/37-yoga-zen-chi-cosmic-rhythm"
    render_seq_to_mp4(scene, ep / "blender/tmp_gp37", ep / "blender/ep37_gp_surya_24_solar_terms.mp4", ep / "qa/ep37_gp_surya_qa.png")


# ==============================================================================
# EP 38 — 11.07-YEAR SOLAR DYNAMO: VENUS, EARTH & JUPITER TIDAL ALIGNMENT
# ==============================================================================
def build_ep38():
    scene = clear_scene(frames=120, samples=10, world_col=(0.020, 0.026, 0.048), world_str=0.88)
    add_sun_light(scene, (5.5, -6.5, 8.5), (0, 0, 1.0), energy=3.4, color=(1.0, 0.90, 0.72))

    mat_archival = make_cel_watercolor_mat("ArchivalBase", (0.28, 0.27, 0.25), (0.42, 0.40, 0.37), (0.58, 0.55, 0.51))
    mat_sun = make_emissive_mat("SolarCore", (1.0, 0.76, 0.28), strength=7.5)
    mat_venus = make_emissive_mat("VenusOrb", (0.98, 0.88, 0.64), strength=5.5)
    mat_earth = make_emissive_mat("EarthOrb", (0.48, 0.82, 0.98), strength=5.5)
    mat_jup = make_emissive_mat("JupiterOrb", (0.96, 0.62, 0.42), strength=5.8)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.05, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_archival)

    # Central Sun + 3 aligned planets along the +X tidal syzygy axis
    add_smooth_sphere("SunCore", (-1.10, 0.0, 1.45), 0.56, mat_sun)
    v_orb = add_smooth_sphere("Venus", (-0.05, 0.0, 1.45), 0.13, mat_venus)
    e_orb = add_smooth_sphere("Earth", (0.72, 0.0, 1.45), 0.15, mat_earth)
    j_orb = add_smooth_sphere("Jupiter", (1.82, 0.0, 1.45), 0.26, mat_jup)

    # Subtle orbital convergence into exact 11.07-year straight-line syzygy by frame 60!
    for f, off_v, off_e, off_j in [(1, 0.38, -0.28, 0.22), (65, 0.0, 0.0, 0.0), (120, -0.14, 0.10, -0.06)]:
        v_orb.location = Vector((-0.05, off_v, 1.45))
        e_orb.location = Vector((0.72, off_e, 1.45))
        j_orb.location = Vector((1.82, off_j, 1.45))
        for o in (v_orb, e_orb, j_orb):
            o.keyframe_insert("location", frame=f)

    # GP: Magnetic dynamo loops around Sun + 3 concentric orbit arcs + golden straight tidal alignment vector
    strokes = [
        {"pts": [(-1.10, 0.0, 1.45), (2.25, 0.0, 1.45)], "color": (0.98, 0.82, 0.40, 0.96), "radius": 0.024},
        {"pts": circle_pts(1.05, z=0.04, n=64, center=(-1.10, 0)), "color": (0.96, 0.86, 0.62, 0.78), "cyclic": True, "radius": 0.015},
        {"pts": circle_pts(1.82, z=0.04, n=64, center=(-1.10, 0)), "color": (0.50, 0.84, 0.98, 0.80), "cyclic": True, "radius": 0.015},
        {"pts": circle_pts(2.92, z=0.04, n=72, center=(-1.10, 0)), "color": (0.96, 0.62, 0.44, 0.85), "cyclic": True, "radius": 0.016},
        # Solar magnetic dipole field loops
        {"pts": [(-1.10 + math.cos(t) * 0.95, 0.0, 1.45 + math.sin(t) * 1.18) for t in [i * 2 * math.pi / 48 for i in range(48)]], "color": (0.98, 0.56, 0.36, 0.88), "cyclic": True, "radius": 0.017},
        {"pts": [(-1.10 + math.cos(t) * 1.25, 0.0, 1.45 + math.sin(t) * 0.82) for t in [i * 2 * math.pi / 48 for i in range(48)]], "color": (0.98, 0.78, 0.38, 0.82), "cyclic": True, "radius": 0.015},
    ]
    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_SolarDynamo", strokes, start_frame=6, build_frames=72)

    cam_d = bpy.data.cameras.new("Cam38")
    cam_d.lens = 45.0
    cam = bpy.data.objects.new("Cam38", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for f, ang, z in [(1, -12, 3.6), (120, 12, 3.9)]:
        r = 7.6
        cam.location = Vector((math.sin(math.radians(ang)) * r, -math.cos(math.radians(ang)) * r, z))
        point_at(cam, (0.20, 0, 1.25))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes/38-planetary-alignment-solar-storms-mystery"
    render_seq_to_mp4(scene, ep / "blender/tmp_gp38", ep / "blender/ep38_gp_solar_dynamo_11yr.mp4", ep / "qa/ep38_gp_solar_qa.png")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    args = ap.parse_args(argv)
    builders = {"ep32": build_ep32, "ep34": build_ep34, "ep35": build_ep35, "ep37": build_ep37, "ep38": build_ep38}
    targets = list(builders.keys()) if args.only == "all" else [t.strip() for t in args.only.split(",")]
    for k in targets:
        print(f"=== BATCH 6 BLENDER GREASE PENCIL: {k.upper()} ===", flush=True)
        builders[k]()


if __name__ == "__main__":
    main()
