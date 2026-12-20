#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 4 Blender 5.3 Grease Pencil (GPv3) Winter Sky & Celestial Engine
Produces 5 bespoke 1080x1920 @ 24fps Blender 5.3 GPv3 LineArt + animated GREASE_PENCIL_BUILD explainers:
  - ep22: Winter Solstice 3-Day Horizon Standstill (Dec 21-24 pause -> Dec 25 northward return!)
  - ep23: Babylonian Magi 7 BCE Jupiter-Saturn Retrograde Triple Conjunction inside Pisces!
  - ep24: Bethlehem Dual Sky Birth-Wheel (Dec 25 Capricorn Solstice vs. 7 BCE Pisces Conjunction!)
  - ep25: Spyhopping Humpback Whale off Maui — Dual-Focus Eye Sightline to Winter Stars (<1° Compass!)
  - ep26: 3-Ring Cosmic Fingerprint Clock (24h Spin x 7 Planetary Orbits x 25,772-Yr Precession!)

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch4_grease_pencil.py -- --only all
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


def clear_scene(frames=120, samples=10, world_col=(0.026, 0.044, 0.088), world_str=0.85):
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

    w = bpy.data.worlds.new("GP4World")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (*world_col, 1.0)
    bg.inputs[1].default_value = world_str
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Clean Blender 5.3 Fog Glow compositor (NEVER Streaks!)
    scene.render.use_compositing = True
    ng = bpy.data.node_groups.new("GP4_FogGlow", "CompositorNodeTree")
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


def add_twilight_star_specks(scene, count=140, seed=108):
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
        nmod.factor = 0.014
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


def add_beam_curve(scene, name, p0, p1, radius, col, strength=7.0, start_f=1, on_f=16, end_f=120):
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    sp = cd.splines.new("POLY")
    sp.points.add(1)
    sp.points[0].co = (*p0, 1.0)
    sp.points[1].co = (*p1, 1.0)
    co = bpy.data.objects.new(name, cd)
    scene.collection.objects.link(co)
    co.data.materials.append(make_emissive_mat(f"Mat_{name}", col, strength=strength, alpha=0.92))
    cd.bevel_factor_start = 0.0
    cd.bevel_factor_end = 0.0
    cd.keyframe_insert("bevel_factor_end", frame=start_f)
    cd.keyframe_insert("bevel_factor_end", frame=on_f)
    cd.bevel_factor_end = 1.0
    cd.keyframe_insert("bevel_factor_end", frame=min(end_f, on_f + 26))
    return co


def render_seq_to_mp4(scene, tmp_dir: Path, out_mp4: Path, qa_png: Path):
    tmp_dir.mkdir(parents=True, exist_ok=True)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    qa_png.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(tmp_dir / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    nf = scene.frame_end - scene.frame_start + 1
    print(f"Rendered {nf} GP4 frames in {time.time()-t0:.1f}s -> {out_mp4.name}", flush=True)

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
# EP 22 — WINTER SOLSTICE 3-DAY STANDSTILL (DEC 21-24 PAUSE -> DEC 25 RETURN!)
# ==============================================================================
def render_ep22_solstice_standstill():
    scene = clear_scene(frames=120, samples=10, world_col=(0.028, 0.042, 0.088), world_str=0.85)
    add_sun_light(scene, (4.5, -5.0, 4.5), (0, 0, 0.6), energy=3.4, color=(1.0, 0.85, 0.56))

    # Warm classical marble & travertine Roman horizon observatory disc
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.5, depth=0.16, location=(0, 0, -0.08))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("RomanTravertine", (0.34, 0.28, 0.23), (0.58, 0.50, 0.41), (0.78, 0.71, 0.59)))

    # Sculpted curved Roman stone horizon sighting parapet & 6 classical columns framing the sunrise arc!
    mat_marble = make_cel_watercolor_mat("RomanMarble", (0.48, 0.42, 0.36), (0.76, 0.70, 0.61), (0.94, 0.90, 0.81))
    r_col = 2.15
    for idx, deg in enumerate([-52, -32, -12, 12, 32, 52]):
        a = math.radians(deg)
        cx, cy = math.sin(a) * r_col, math.cos(a) * r_col
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.11, depth=1.35, location=(cx, cy, 0.68))
        col = bpy.context.active_object
        col.data.materials.append(mat_marble)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, 1.40))
        cap = bpy.context.active_object
        cap.scale = (0.30, 0.30, 0.12)
        cap.rotation_euler = (0, 0, -a)
        cap.data.materials.append(mat_marble)

    # Central sculpted bronze meridian gnomon plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.36, depth=0.22, location=(0, -0.75, 0.11))
    gn_base = bpy.context.active_object
    gn_base.data.materials.append(mat_marble)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.07, radius2=0.01, depth=0.72, location=(0, -0.75, 0.58))
    gnomon = bpy.context.active_object
    gnomon.data.materials.append(make_cel_watercolor_mat("BronzeGnomon", (0.36, 0.25, 0.12), (0.64, 0.48, 0.22), (0.88, 0.72, 0.38)))

    # Glowing Golden Winter Sun: descends Dec 18 -> Dec 21 (-X right -> standstill notch at x=-1.45),
    # PAUSES visibly for 3 full days (frames 36..78: Dec 21, 22, 23, 24!), then RISES NORTHWARD on DEC 25!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.26, location=(1.35, 2.25, 2.25))
    sun = bpy.context.active_object
    sun.name = "SolsticeSun"
    sun.data.materials.append(make_emissive_mat("Mat_SolsticeSun", (1.0, 0.80, 0.24), strength=14.0))

    sun_keys = [
        (1,   ( 1.20, 2.35, 2.15)),  # Early Dec sinking south
        (36,  (-1.35, 2.35, 1.38)),  # Dec 21 Winter Solstice lowest standstill!
        (58,  (-1.38, 2.35, 1.36)),  # Dec 22-23 Solstitium (Sun stands still!)
        (78,  (-1.35, 2.35, 1.38)),  # Dec 24 still paused
        (104, (-0.42, 2.35, 1.88)),  # Dec 25 REBIRTH! Sun visibly climbs north!
        (120, ( 0.15, 2.35, 2.15)),  # Rising light!
    ]
    for f, pos in sun_keys:
        sun.location = Vector(pos)
        sun.keyframe_insert("location", frame=f)

    # Subtle glowing golden standstill halo pulsing at the Dec 21-24 standstill notch
    bpy.ops.mesh.primitive_torus_add(major_radius=0.40, minor_radius=0.018, location=(-1.36, 2.32, 1.37))
    shalo = bpy.context.active_object
    shalo.rotation_euler = (math.radians(90), 0, 0)
    shalo.data.materials.append(make_emissive_mat("StandstillHalo", (1.0, 0.78, 0.26), strength=7.0))

    add_scene_lineart_gp(scene, ink_rgba=(0.14, 0.10, 0.08, 1.0), radius=0.011)

    # Sketched GP horizon solar arc + 3-day standstill bracket + northward Dec 25 rebirth arc!
    desc_arc = [(1.20 - (i / 30.0) * 2.55, 2.30, 2.15 - math.sin((i / 30.0) * math.pi * 0.5) * 0.78) for i in range(31)]
    rebirth_arc = [(-1.35 + (i / 24.0) * 1.50, 2.25, 1.38 + math.sin((i / 24.0) * math.pi * 0.5) * 0.80) for i in range(25)]
    cap_ring = circle_pts(2.85, z=0.05, n=84)
    add_sketched_blueprint_gp(scene, "GP_Solstice_Standstill", [
        {"pts": cap_ring, "color": (1.0, 0.78, 0.28, 0.85), "radius": 0.016, "cyclic": True},
        {"pts": desc_arc, "color": (0.45, 0.84, 1.0, 0.80), "radius": 0.018},
        {"pts": rebirth_arc, "color": (1.0, 0.82, 0.26, 1.0), "radius": 0.026},
    ], start_frame=6, build_frames=85)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 28.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.6, -7.2, 2.6))
    point_at(cam, (0.0, 0.8, 1.25))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.6, -6.8, 2.9))
    point_at(cam, (-0.15, 0.8, 1.35))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "22-christmas-december-25-solstice"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp22", ep / "blender" / "ep22_gp_solstice_standstill.mp4", ep / "qa" / "ep22_gp_solstice_qa.png")


# ==============================================================================
# EP 23 — THREE MAGI 7 BCE JUPITER-SATURN RETROGRADE TRIPLE CONJUNCTION IN PISCES
# ==============================================================================
def render_ep23_magi_conjunction():
    scene = clear_scene(frames=120, samples=10, world_col=(0.018, 0.032, 0.072), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 0.5), energy=3.0)

    # Grounded lapis-blue & gold glazed Babylonian observatory plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.0, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("BabylonLapis", (0.08, 0.16, 0.30), (0.14, 0.27, 0.46), (0.24, 0.42, 0.64)))

    # Sculpted ringed Saturn (amber-ochre) & radiant Jupiter (luminous gold) tracing a 7 BCE retrograde triple-crossing S-loop!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.19, location=(-1.35, 0.0, 1.55))
    jup = bpy.context.active_object
    jup.name = "Jupiter_KingPlanet"
    jup.data.materials.append(make_emissive_mat("Mat_Jupiter", (1.0, 0.84, 0.36), strength=10.5))

    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.14, location=(-1.10, 0.25, 1.62))
    sat = bpy.context.active_object
    sat.name = "Saturn_Destiny"
    sat.data.materials.append(make_emissive_mat("Mat_Saturn", (0.94, 0.68, 0.38), strength=8.0))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.022, location=(0, 0, 0))
    sring = bpy.context.active_object
    sring.parent = sat
    sring.rotation_euler = (math.radians(68), math.radians(18), 0)
    sring.data.materials.append(make_emissive_mat("Mat_SatRing", (1.0, 0.80, 0.46), strength=6.0))

    # Animate classic retrograde S-loop where Jupiter crosses Saturn THREE TIMES (frames 32, 66, 98 -> May, Sep, Dec 7 BCE!)
    jup_track = []
    sat_track = []
    for f in range(1, 121):
        u = (f - 1) / 119.0
        # Saturn drifts smoothly slowly left-to-right with small retrograde wiggle
        sx = -1.25 + u * 2.50 - 0.22 * math.sin(u * 2 * math.pi)
        sz = 1.62 + 0.10 * math.sin(u * math.pi)
        # Jupiter overtakes Saturn (May), loops retrograde back past Saturn (Sep), then overtakes a 3rd time (Dec)!
        jx = -1.55 + u * 3.10 + 0.62 * math.sin(u * 2.0 * math.pi)
        jz = 1.62 + 0.34 * math.sin(u * 2.0 * math.pi)
        jup.location = Vector((jx, -0.05, jz))
        sat.location = Vector((sx,  0.18, sz))
        if f in (1, 15, 30, 45, 60, 75, 90, 105, 120):
            jup.keyframe_insert("location", frame=f)
            sat.keyframe_insert("location", frame=f)
        if f % 3 == 1:
            jup_track.append((jx, -0.05, jz))
            sat_track.append((sx,  0.18, sz))

    # 3 Glowing Golden Conjunction Crossing Markers (1st May, 2nd Sep, 3rd Dec 7 BCE!)
    for idx, (cx, cz, fon) in enumerate([(-0.42, 1.68, 28), (0.00, 1.68, 60), (0.48, 1.66, 92)]):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.016, location=(cx, 0.04, cz))
        mk = bpy.context.active_object
        mk.rotation_euler = (math.radians(90), 0, 0)
        m_mk = make_emissive_mat(f"ConjRing_{idx}", (0.42, 0.90, 1.0), strength=0.0)
        em = [n for n in m_mk.node_tree.nodes if n.type == "EMISSION"][0]
        em.inputs["Strength"].default_value = 0.0
        em.inputs["Strength"].keyframe_insert("default_value", frame=max(1, fon - 6))
        em.inputs["Strength"].default_value = 9.5
        em.inputs["Strength"].keyframe_insert("default_value", frame=fon + 6)
        em.inputs["Strength"].default_value = 7.5
        em.inputs["Strength"].keyframe_insert("default_value", frame=120)
        mk.data.materials.append(m_mk)

    # Sketched Pisces V-ribbon constellation + Jupiter/Saturn orbital paths!
    pisces_pts = [(-1.75, 0.65, 2.35), (-0.95, 0.65, 1.85), (0.0, 0.65, 1.10), (1.05, 0.65, 1.95), (1.75, 0.65, 2.45)]
    for idx, p in enumerate(pisces_pts):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.052, location=p)
        st = bpy.context.active_object
        st.data.materials.append(make_emissive_mat(f"PiscesStar_{idx}", (0.65, 0.90, 1.0), strength=12.0))

    add_scene_lineart_gp(scene, ink_rgba=(0.10, 0.08, 0.07, 1.0), radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_Magi_TripleLoop", [
        {"pts": pisces_pts, "color": (0.42, 0.88, 1.0, 0.72), "radius": 0.014},
        {"pts": sat_track, "color": (0.94, 0.68, 0.38, 0.80), "radius": 0.016},
        {"pts": jup_track, "color": (1.00, 0.84, 0.34, 0.98), "radius": 0.022},
        {"pts": circle_pts(2.45, z=0.05, n=84), "color": (1.0, 0.80, 0.32, 0.78), "radius": 0.015, "cyclic": True},
    ], start_frame=4, build_frames=95)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 30.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.55, -7.8, 2.25))
    point_at(cam, (0.0, 0.1, 1.45))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.55, -7.4, 2.45))
    point_at(cam, (0.0, 0.1, 1.50))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "23-three-magi-babylonian-astrologers"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp23", ep / "blender" / "ep23_gp_magi_triple_conjunction.mp4", ep / "qa" / "ep23_gp_magi_qa.png")


# ==============================================================================
# EP 24 — BETHLEHEM DUAL SKY BIRTH-WHEEL (DEC 25 CAPRICORN vs. 7 BCE PISCES!)
# ==============================================================================
def render_ep24_bethlehem_chart():
    scene = clear_scene(frames=120, samples=10, world_col=(0.020, 0.032, 0.068), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 1.0), energy=3.2)

    # Warm Judea limestone hilltop plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.1, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("JudeaStone", (0.34, 0.28, 0.22), (0.56, 0.48, 0.37), (0.76, 0.67, 0.54)))

    # Floating 3D Engraved Brass 12-House Celestial Birth Wheel tilting gracefully above Bethlehem!
    wheel_piv = bpy.data.objects.new("WheelPivot", None)
    scene.collection.objects.link(wheel_piv)
    wheel_piv.location = Vector((0.0, 0.0, 1.55))

    mat_brass = make_cel_watercolor_mat("AntiqueBrass24", (0.42, 0.30, 0.14), (0.74, 0.58, 0.28), (0.96, 0.84, 0.48))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.55, minor_radius=0.055, location=(0, 0, 0))
    outer_r = bpy.context.active_object
    outer_r.parent = wheel_piv
    outer_r.rotation_euler = (math.radians(90), 0, 0)
    outer_r.data.materials.append(mat_brass)

    bpy.ops.mesh.primitive_torus_add(major_radius=1.08, minor_radius=0.035, location=(0, 0, 0))
    inner_r = bpy.context.active_object
    inner_r.parent = wheel_piv
    inner_r.rotation_euler = (math.radians(90), 0, 0)
    inner_r.data.materials.append(mat_brass)

    # 12 radial house spokes around the zodiac wheel!
    for h in range(12):
        a = 2 * math.pi * h / 12
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.015, depth=1.55, location=(math.cos(a) * 0.775, 0, math.sin(a) * 0.775))
        sp = bpy.context.active_object
        sp.parent = wheel_piv
        sp.rotation_euler = (0, math.pi * 0.5 - a, 0)
        sp.data.materials.append(mat_brass)

    # Glowing Capricorn Winter Solstice Sun Node (top-left sector, 105°)
    a_cap = math.radians(115)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.16, location=(math.cos(a_cap) * 1.32, -0.06, math.sin(a_cap) * 1.32))
    n_cap = bpy.context.active_object
    n_cap.parent = wheel_piv
    n_cap.data.materials.append(make_emissive_mat("NodeCapricorn", (1.0, 0.78, 0.24), strength=12.0))

    # Glowing 7 BCE Pisces Jupiter+Saturn Twin Node (right sector, 20°)
    a_pis = math.radians(15)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.14, location=(math.cos(a_pis) * 1.32, -0.06, math.sin(a_pis) * 1.32))
    n_jup = bpy.context.active_object
    n_jup.parent = wheel_piv
    n_jup.data.materials.append(make_emissive_mat("NodePiscesJup", (0.35, 0.88, 1.0), strength=12.0))

    a_pis2 = math.radians(3)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.11, location=(math.cos(a_pis2) * 1.32, -0.06, math.sin(a_pis2) * 1.32))
    n_sat = bpy.context.active_object
    n_sat.parent = wheel_piv
    n_sat.data.materials.append(make_emissive_mat("NodePiscesSat", (1.0, 0.68, 0.34), strength=9.5))

    # Gentle noble 3D rotation of the entire birth wheel
    wheel_piv.rotation_euler = (0, 0, math.radians(-14))
    wheel_piv.keyframe_insert("rotation_euler", frame=1)
    wheel_piv.rotation_euler = (0, 0, math.radians(14))
    wheel_piv.keyframe_insert("rotation_euler", frame=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.010)

    # Sketched sacred geometry aspect triangle & horizon axis!
    tri_pts = [
        (math.cos(a_cap) * 1.32, -0.08, 1.55 + math.sin(a_cap) * 1.32),
        (math.cos(a_pis) * 1.32, -0.08, 1.55 + math.sin(a_pis) * 1.32),
        (math.cos(math.radians(235)) * 1.32, -0.08, 1.55 + math.sin(math.radians(235)) * 1.32),
    ]
    add_sketched_blueprint_gp(scene, "GP_Bethlehem_Aspects", [
        {"pts": tri_pts, "color": (1.0, 0.82, 0.30, 0.92), "radius": 0.018, "cyclic": True},
        {"pts": circle_pts(2.45, z=0.05, n=84), "color": (0.42, 0.86, 1.0, 0.72), "radius": 0.014, "cyclic": True},
    ], start_frame=6, build_frames=65)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 30.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.6, -7.8, 2.0))
    point_at(cam, (0.0, 0.0, 1.48))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.6, -7.4, 2.2))
    point_at(cam, (0.0, 0.0, 1.52))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "24-jesus-birth-chart-sky"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp24", ep / "blender" / "ep24_gp_bethlehem_dual_chart.mp4", ep / "qa" / "ep24_gp_bethlehem_qa.png")


# ==============================================================================
# EP 25 — SPYHOPPING HUMPBACK WHALE OFF MAUI: EYE OPTICS & <1° STAR SIGHTLINE
# ==============================================================================
def render_ep25_whale_star_optics():
    scene = clear_scene(frames=120, samples=10, world_col=(0.016, 0.040, 0.084), world_str=0.88)
    add_sun_light(scene, (5, -5, 6), (0, 0, 0.8), energy=3.2, color=(0.88, 0.94, 1.0))

    # Deep shimmering Pacific Ocean circular disc + gentle concentric wave ripples
    bpy.ops.mesh.primitive_cylinder_add(vertices=84, radius=5.6, depth=0.10, location=(0, 0, -0.05))
    sea = bpy.context.active_object
    sea.data.materials.append(make_cel_watercolor_mat("MauiPacific", (0.04, 0.14, 0.26), (0.08, 0.24, 0.40), (0.15, 0.38, 0.54)))

    # Sculptural Stylized Humpback Whale Head Spyhopping Vertically Out of the Ocean!
    mat_whale_top = make_cel_watercolor_mat("WhaleIndigo", (0.10, 0.15, 0.24), (0.20, 0.28, 0.40), (0.34, 0.44, 0.56))
    mat_whale_belly = make_cel_watercolor_mat("WhaleCream", (0.48, 0.52, 0.58), (0.72, 0.76, 0.80), (0.90, 0.92, 0.94))

    whale_piv = bpy.data.objects.new("WhalePivot", None)
    scene.collection.objects.link(whale_piv)
    whale_piv.location = Vector((-0.35, 0.0, 0.0))

    # Tapered sculptural rostrum / spyhopping whale head rising cleanly above the sea!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.68, location=(0.0, 0.0, 0.55))
    body = bpy.context.active_object
    body.parent = whale_piv
    body.scale = (0.72, 0.64, 1.65)
    body.rotation_euler = (0.0, math.radians(-10), 0.0)
    body.data.materials.append(mat_whale_top)

    # Pleated pale-cream ventral throat keel facing +X (toward stars!)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.52, location=(0.24, -0.04, 0.48))
    throat = bpy.context.active_object
    throat.parent = whale_piv
    throat.scale = (0.52, 0.54, 1.48)
    throat.rotation_euler = (0.0, math.radians(-10), 0.0)
    throat.data.materials.append(mat_whale_belly)

    # Iconic long swept humpback pectoral fin emerging gracefully at the waterline!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.55, location=(-0.62, -0.35, 0.10))
    fin = bpy.context.active_object
    fin.parent = whale_piv
    fin.scale = (1.35, 0.26, 0.14)
    fin.rotation_euler = (math.radians(12), math.radians(-18), math.radians(-22))
    fin.data.materials.append(mat_whale_belly)

    # Glowing luminous golden whale eye right above waterline + gentle spyhop vertical bobbing!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.068, location=(0.30, -0.34, 0.84))
    eye = bpy.context.active_object
    eye.parent = whale_piv
    eye.data.materials.append(make_emissive_mat("WhaleEyeGold", (1.0, 0.84, 0.34), strength=9.5))

    whale_piv.location = Vector((-0.35, 0.0, -0.18))
    whale_piv.keyframe_insert("location", frame=1)
    whale_piv.location = Vector((-0.35, 0.0, 0.14))
    whale_piv.keyframe_insert("location", frame=65)
    whale_piv.location = Vector((-0.35, 0.0, 0.08))
    whale_piv.keyframe_insert("location", frame=120)

    # Distant Maui / Haleakala volcanic silhouette on back horizon
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=2.6, radius2=0.45, depth=0.68, location=(-1.4, 4.4, 0.30))
    maui = bpy.context.active_object
    maui.scale = (1.45, 0.65, 1.0)
    maui.data.materials.append(make_cel_watercolor_mat("MauiSilhouette", (0.08, 0.14, 0.22), (0.14, 0.22, 0.32), (0.20, 0.32, 0.42)))

    # Rising Winter Star Cluster (Pleiades / Orion guide stars) well INSIDE right frame margin!
    star_target = Vector((1.75, 0.65, 2.55))
    guide_stars = [
        (0.0, 0.0, 0.0, 0.075), (0.22, 0.05, 0.10, 0.055), (-0.22, -0.05, 0.14, 0.058),
        (0.14, 0.04, -0.18, 0.052), (-0.16, -0.04, -0.16, 0.050), (0.34, 0.08, -0.04, 0.048),
    ]
    for idx, (ox, oy, oz, sr) in enumerate(guide_stars):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=sr, location=star_target + Vector((ox, oy, oz)))
        st = bpy.context.active_object
        st.data.materials.append(make_emissive_mat(f"WhaleStar_{idx}", (0.62, 0.90, 1.0), strength=14.0))

    # Golden Optical Star Sightline locking straight from the spyhopping whale's eye to the winter stars!
    add_beam_curve(scene, "Whale_Star_Sightline", (-0.05, -0.34, 0.94), tuple(star_target), 0.020, (1.0, 0.82, 0.30), strength=8.0, start_f=1, on_f=18, end_f=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.06, 0.08, 0.12, 1.0), radius=0.011)

    # Sketched <1° Oceanic Star Compass Ring + Dual-Focus Waterline Refraction Arcs!
    r_w = 2.65
    strokes = [
        {"pts": circle_pts(r_w, z=0.04, n=96), "color": (1.0, 0.82, 0.32, 0.90), "radius": 0.018, "cyclic": True},
        {"pts": circle_pts(1.20, z=0.04, n=64, center=(-0.35, 0.0)), "color": (0.42, 0.88, 1.0, 0.82), "radius": 0.014, "cyclic": True},
        {"pts": [(-0.35, -2.65, 0.04), (-0.35, 2.65, 0.04)], "color": (0.96, 0.94, 0.86, 0.65), "radius": 0.012},
        # Optical refraction lens arc around whale eye
        {"pts": [(-0.05 + math.cos(a) * 0.42, -0.34, 0.94 + math.sin(a) * 0.42) for a in [math.radians(d) for d in range(-25, 85, 5)]], "color": (0.45, 0.92, 1.0, 0.95), "radius": 0.016},
    ]
    for h_i in range(16):
        a = 2 * math.pi * h_i / 16
        r0 = r_w - (0.30 if h_i % 4 == 0 else 0.14)
        strokes.append({"pts": [(math.cos(a) * r0, math.sin(a) * r0, 0.04), (math.cos(a) * r_w, math.sin(a) * r_w, 0.04)], "color": (1.0, 0.82, 0.34, 0.80), "radius": 0.013})

    add_sketched_blueprint_gp(scene, "GP_Whale_Compass", strokes, start_frame=6, build_frames=65)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 28.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-1.8, -7.2, 2.8))
    point_at(cam, (0.25, 0.15, 1.15))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((-0.5, -7.0, 3.2))
    point_at(cam, (0.30, 0.15, 1.25))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "25-humpback-whales-hawaii-stars"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp25", ep / "blender" / "ep25_gp_whale_star_optics.mp4", ep / "qa" / "ep25_gp_whale_qa.png")


# ==============================================================================
# EP 26 — 3-RING COSMIC FINGERPRINT CLOCK (24H SPIN x PLANETS x 25,772-YR WOBBLE)
# ==============================================================================
def render_ep26_cosmic_clock():
    scene = clear_scene(frames=120, samples=10, world_col=(0.018, 0.030, 0.066), world_str=0.88)
    add_sun_light(scene, (4, -5, 6), (0, 0, 1.4), energy=3.4)

    # Sculpted antique obsidian & brass observatory base plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=2.8, depth=0.16, location=(0, 0, -0.08))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("ClockPlinth", (0.14, 0.16, 0.24), (0.22, 0.26, 0.36), (0.32, 0.36, 0.48)))

    mat_brass = make_cel_watercolor_mat("ClockBrass", (0.44, 0.32, 0.14), (0.76, 0.60, 0.28), (0.98, 0.86, 0.50))
    mat_earth = make_cel_watercolor_mat("ClockEarth", (0.10, 0.28, 0.44), (0.18, 0.44, 0.62), (0.32, 0.62, 0.74))

    center = Vector((0.0, 0.0, 1.85))
    # Pedestal stem
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.07, depth=0.45, location=(0, 0, 0.22))
    stem = bpy.context.active_object
    stem.data.materials.append(mat_brass)

    # Central glowing Earth sphere spinning on its 23.4° axis!
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, radius=0.36, location=center)
    earth = bpy.context.active_object
    earth.rotation_euler = (math.radians(23.4), 0, 0)
    earth.data.materials.append(mat_earth)

    # Ring 1 (Inner): 24-Hour Earth Horizon Ring (fast brisk rotation!)
    r1_piv = bpy.data.objects.new("Ring1_24h", None)
    scene.collection.objects.link(r1_piv)
    r1_piv.location = center
    bpy.ops.mesh.primitive_torus_add(major_radius=0.82, minor_radius=0.032, location=(0, 0, 0))
    t1 = bpy.context.active_object
    t1.parent = r1_piv
    t1.rotation_euler = (math.radians(78), 0, 0)
    t1.data.materials.append(make_emissive_mat("Mat_Ring24h", (0.38, 0.88, 1.0), strength=4.2))
    r1_piv.rotation_euler = (0, 0, 0)
    r1_piv.keyframe_insert("rotation_euler", frame=1)
    r1_piv.rotation_euler = (0, 0, math.radians(360))
    r1_piv.keyframe_insert("rotation_euler", frame=120)

    # Ring 2 (Middle): 7-Planet Orbital Ring with glowing jewel planets!
    r2_piv = bpy.data.objects.new("Ring2_Planets", None)
    scene.collection.objects.link(r2_piv)
    r2_piv.location = center
    bpy.ops.mesh.primitive_torus_add(major_radius=1.32, minor_radius=0.038, location=(0, 0, 0))
    t2 = bpy.context.active_object
    t2.parent = r2_piv
    t2.rotation_euler = (math.radians(64), math.radians(18), 0)
    t2.data.materials.append(mat_brass)
    p_cols = [(1.0, 0.84, 0.28), (0.88, 0.92, 1.0), (1.0, 0.48, 0.30), (0.98, 0.78, 0.42), (0.42, 0.88, 1.0)]
    for idx, pcol in enumerate(p_cols):
        ang = 2 * math.pi * idx / len(p_cols)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.095, location=(math.cos(ang) * 1.32, 0, math.sin(ang) * 1.32))
        pl = bpy.context.active_object
        pl.parent = t2
        pl.data.materials.append(make_emissive_mat(f"ClockPlanet_{idx}", pcol, strength=9.5))
    r2_piv.rotation_euler = (0, math.radians(-18), 0)
    r2_piv.keyframe_insert("rotation_euler", frame=1)
    r2_piv.rotation_euler = (0, math.radians(102), math.radians(55))
    r2_piv.keyframe_insert("rotation_euler", frame=120)

    # Ring 3 (Outer): 25,772-Year Golden Precession Ring!
    r3_piv = bpy.data.objects.new("Ring3_Precession", None)
    scene.collection.objects.link(r3_piv)
    r3_piv.location = center
    bpy.ops.mesh.primitive_torus_add(major_radius=1.78, minor_radius=0.048, location=(0, 0, 0))
    t3 = bpy.context.active_object
    t3.parent = r3_piv
    t3.rotation_euler = (math.radians(90), 0, 0)
    t3.data.materials.append(mat_brass)
    r3_piv.rotation_euler = (math.radians(-12), 0, math.radians(-20))
    r3_piv.keyframe_insert("rotation_euler", frame=1)
    r3_piv.rotation_euler = (math.radians(10), 0, math.radians(28))
    r3_piv.keyframe_insert("rotation_euler", frame=120)

    # Radiant vertical Birth-Minute Star Beam locking cleanly through the center axis!
    add_beam_curve(scene, "BirthMinuteBeam", (0, 0, 0.25), (0, 0, 3.85), 0.020, (1.0, 0.86, 0.36), strength=8.5, start_f=1, on_f=22, end_f=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.10, 0.08, 0.07, 1.0), radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_CosmicClock_Lines", [
        {"pts": circle_pts(2.25, z=0.05, n=84), "color": (1.0, 0.80, 0.30, 0.86), "radius": 0.016, "cyclic": True},
        {"pts": [(math.cos(2 * math.pi * i / 72) * 1.98, 0.0, 1.85 + math.sin(2 * math.pi * i / 72) * 1.98) for i in range(72)], "color": (0.42, 0.86, 1.0, 0.72), "radius": 0.014, "cyclic": True},
    ], start_frame=6, build_frames=65)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 30.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.8, -8.2, 2.4))
    point_at(cam, (0.0, 0.0, 1.75))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.8, -7.8, 2.7))
    point_at(cam, (0.0, 0.0, 1.80))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "26-birth-minute-sky-never-repeats"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp26", ep / "blender" / "ep26_gp_cosmic_clock_rings.mp4", ep / "qa" / "ep26_gp_clock_qa.png")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    args = ap.parse_args(argv)
    runners = {
        "ep22": render_ep22_solstice_standstill,
        "ep23": render_ep23_magi_conjunction,
        "ep24": render_ep24_bethlehem_chart,
        "ep25": render_ep25_whale_star_optics,
        "ep26": render_ep26_cosmic_clock,
    }
    targets = list(runners.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",")]
    for t in targets:
        print(f"=== BATCH 4 BLENDER GREASE PENCIL: {t.upper()} ===", flush=True)
        runners[t]()


if __name__ == "__main__":
    main()
