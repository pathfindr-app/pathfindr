#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 3 Blender 5.3 Grease Pencil (GPv3) Megalithic & Sacred Geometry Engine
Combines accurate 3D architectural geometry + stylized 3-tone archival watercolor cel shading +
automatic Blender 5.3 GPv3 LINEART ink outlines + animated GREASE_PENCIL_BUILD 3D sketched sacred-geometry
construction lines (51.84° Giza slope, pi/phi, Orion/Sirius star shafts, Stonehenge 56 Aubrey Holes,
Hawaiian Heiau solstice paths, El Castillo 365-step serpent, Gobekli Tepe T-pillars, 100,000-yr Pleiades drift).

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch3_grease_pencil.py -- --only ep15
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")


def clear_scene(frames=120, samples=12, world_col=(0.042, 0.068, 0.118), world_str=0.85):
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

    w = bpy.data.worlds.new("GPWorld")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs[0].default_value = (*world_col, 1.0)
    bg.inputs[1].default_value = world_str
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Clean subtle Fog Glow bloom for golden sketched beams & star shafts
    scene.render.use_compositing = True
    ng = bpy.data.node_groups.new("GP_Bloom_Comp", "CompositorNodeTree")
    scene.compositing_node_group = ng
    ng.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = ng.nodes.new("CompositorNodeRLayers")
    gl = ng.nodes.new("CompositorNodeGlare")
    for inp in gl.inputs:
        if inp.name == "Type":
            inp.default_value = "Fog Glow"
        elif inp.name == "Quality":
            inp.default_value = "High"
        elif inp.name == "Threshold":
            inp.default_value = 1.35
        elif inp.name == "Strength":
            inp.default_value = 0.45
        elif inp.name == "Size":
            inp.default_value = 0.55
    go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], gl.inputs[0])
    ng.links.new(gl.outputs[0], go.inputs[0])
    add_twilight_star_specks(scene)
    return scene


def add_twilight_star_specks(scene, count=140, seed=42):
    """Add delicate pinpoint twilight sky stars far behind every megalithic scene for rich nocturnal depth."""
    import bmesh, random
    rng = random.Random(seed)
    bm = bmesh.new()
    for _ in range(count):
        x = rng.uniform(-9.5, 9.5)
        y = rng.uniform(5.5, 14.0)
        z = rng.uniform(1.6, 8.5)
        r = rng.uniform(0.014, 0.032)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        bmesh.ops.translate(bm, verts=ret["verts"], vec=Vector((x, y, z)))
    mesh = bpy.data.meshes.new("TwilightSkyStars")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("TwilightSkyStars", mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(make_emissive_mat("Mat_TwilightSkyStars", (0.94, 0.96, 1.0), strength=4.2))


def point_at(obj, target):
    d = Vector(target) - obj.location
    obj.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def make_cel_watercolor_mat(name, shadow_col, mid_col, lit_col):
    """Signature stylized Blender Grease Pencil look: warm 3-tone archival gouache/watercolor cel shader!"""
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

    # Subtle archival paper grain texture modulation
    tc = nt.nodes.new("ShaderNodeTexCoord")
    ns = nt.nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 28.0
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


def make_emissive_mat(name, col, strength=5.0, alpha=1.0):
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


def add_scene_lineart_gp(scene, ink_rgba=(0.14, 0.10, 0.08, 1.0), radius=0.0115, noise_pos=0.014):
    """Add Blender 5.3 GPv3 automatic LineArt ink outlines + subtle hand-drawn wobble over all 3D geometry!"""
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
            nmod.factor_thickness = 0.22
        if hasattr(nmod, "use_random"):
            nmod.use_random = False  # Steady archival hand-drawn ink (no harsh strobing!)
    return gp_obj


def add_sketched_blueprint_gp(scene, name, strokes_spec, start_frame=6, build_frames=65):
    """
    Create animated 3D Grease Pencil sketched geometric blueprint strokes that DRAW THEMSELVES LIVE!
    strokes_spec: list of dicts: {"pts": [(x,y,z),...], "color": (r,g,b,a), "radius": 0.018, "cyclic": False}
    """
    gp_data = bpy.data.grease_pencils.new(name)
    gp_obj = bpy.data.objects.new(name, gp_data)
    scene.collection.objects.link(gp_obj)
    layer = gp_data.layers.new("Blueprint")
    frame = layer.frames.new(1)
    drawing = frame.drawing

    # Register unique materials
    mat_map = {}
    for idx, sp in enumerate(strokes_spec):
        col = tuple(round(c, 3) for c in sp["color"])
        if col not in mat_map:
            m = make_gp_stroke_mat(f"{name}_Mat_{len(mat_map)}", col)
            gp_data.materials.append(m)
            mat_map[col] = len(gp_data.materials) - 1

    # Add all strokes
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

    # Subtle hand-drawn organic jitter + LIVE progressive GREASE_PENCIL_BUILD animation!
    nmod = gp_obj.modifiers.new("SketchNoise", "GREASE_PENCIL_NOISE")
    if hasattr(nmod, "factor"):
        nmod.factor = 0.018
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


def add_sun_light(scene, loc, target, energy=3.2, color=(1.0, 0.93, 0.80)):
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


def add_beam_curve(scene, name, p0, p1, radius, col, strength=6.5, start_f=1, on_f=25, end_f=120):
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    sp = cd.splines.new("POLY")
    sp.points.add(1)
    sp.points[0].co = (*p0, 1.0)
    sp.points[1].co = (*p1, 1.0)
    co = bpy.data.objects.new(name, cd)
    scene.collection.objects.link(co)
    mat = make_emissive_mat(f"Mat_{name}", col, strength=strength, alpha=0.92)
    co.data.materials.append(mat)
    # Animate beam shooting smoothly from p0 -> p1!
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
    print(f"Rendered {nf} GP frames in {time.time()-t0:.1f}s -> {out_mp4.name}", flush=True)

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
# EP 15 — GREAT PYRAMID OF GIZA: EXACT 51.84° SLOPE, PI, PHI & EARTH SCALE
# ==============================================================================
def render_ep15_giza_geometry():
    scene = clear_scene(frames=120, samples=12, world_col=(0.045, 0.068, 0.115), world_str=0.80)
    add_sun_light(scene, (5, -6, 7), (0, 0, 0.8), energy=3.5)

    # Warm desert parchment-ochre architectural plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.4, depth=0.14, location=(0, 0, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("Plinth", (0.30, 0.23, 0.16), (0.50, 0.41, 0.29), (0.68, 0.58, 0.42)))

    # EXACT Great Pyramid of Giza proportions: base_side = 2.303m -> half = 1.1515m; height = 1.466m (exact 51.84°!)
    half = 1.1515
    h_pyr = 1.466
    mesh = bpy.data.meshes.new("GreatPyramidMesh")
    verts = [(-half, -half, 0), (half, -half, 0), (half, half, 0), (-half, half, 0), (0, 0, h_pyr)]
    faces = [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    mesh.from_pydata(verts, [], faces)
    pyr = bpy.data.objects.new("GreatPyramid_51_84", mesh)
    scene.collection.objects.link(pyr)
    pyr.data.materials.append(make_cel_watercolor_mat("Limestone", (0.48, 0.36, 0.24), (0.78, 0.65, 0.46), (0.95, 0.86, 0.68)))

    # Golden capstone (pyramidion)
    c_mesh = bpy.data.meshes.new("Capstone")
    ch = 0.20
    cw = half * (ch / h_pyr)
    c_verts = [(-cw, -cw, h_pyr - ch), (cw, -cw, h_pyr - ch), (cw, cw, h_pyr - ch), (-cw, cw, h_pyr - ch), (0, 0, h_pyr + 0.005)]
    c_mesh.from_pydata(c_verts, [], faces)
    cap = bpy.data.objects.new("Capstone", c_mesh)
    scene.collection.objects.link(cap)
    cap.data.materials.append(make_emissive_mat("GoldCap", (1.0, 0.78, 0.24), strength=2.6))

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.08, 0.06, 1.0), radius=0.012)

    # Hand-sketched horizontal limestone block courses across all 4 pyramid faces (classic Grease Pencil look!)
    ink_course = (0.26, 0.19, 0.13, 0.72)
    course_strokes = []
    for k_c in range(1, 7):
        frac = k_c / 7.5
        z_c = h_pyr * frac
        w_c = half * (1.0 - frac) + 0.006
        course_strokes.append({
            "pts": [(-w_c, -w_c, z_c), (w_c, -w_c, z_c), (w_c, w_c, z_c), (-w_c, w_c, z_c)],
            "color": ink_course,
            "radius": 0.007,
            "cyclic": True,
        })

    # Animated 3D Grease Pencil Sacred-Geometry Blueprint Strokes (pi circle, phi apothem triangle, cardinal cross, Earth sphere!)
    gold = (0.98, 0.78, 0.28, 1.0)
    cyan = (0.28, 0.86, 1.0, 0.92)
    cream = (0.96, 0.92, 0.82, 0.85)
    # Circle of radius = h_pyr (whose circumference 2*pi*h == exact perimeter 4*base_side of the Great Pyramid!!)
    pi_circle = circle_pts(h_pyr, z=0.025, n=84)
    # Golden Ratio phi right triangle (base_half = 1, height = sqrt(phi), slant apothem = phi!)
    phi_tri = [(0, 0, 0.03), (half, 0, 0.03), (0, 0, h_pyr + 0.02), (0, 0, 0.03)]
    # Cardinal True N/E/S/W alignment crosshairs
    ns_line = [(0, -3.1, 0.02), (0, 3.1, 0.02)]
    ew_line = [(-3.1, 0, 0.02), (3.1, 0, 0.02)]
    # Sketched Earth meridian rings encircling the pyramid (1:43,200 scale!)
    earth_r = 2.05
    e_eq = circle_pts(earth_r, z=h_pyr * 0.5, n=72)
    e_mer1 = [(math.cos(2 * math.pi * i / 72) * earth_r, 0.0, h_pyr * 0.5 + math.sin(2 * math.pi * i / 72) * earth_r) for i in range(72)]
    e_mer2 = [(0.0, math.cos(2 * math.pi * i / 72) * earth_r, h_pyr * 0.5 + math.sin(2 * math.pi * i / 72) * earth_r) for i in range(72)]

    add_sketched_blueprint_gp(scene, "GP_Giza_SacredGeometry", course_strokes + [
        {"pts": ns_line, "color": cream, "radius": 0.012},
        {"pts": ew_line, "color": cream, "radius": 0.012},
        {"pts": pi_circle, "color": gold, "radius": 0.022, "cyclic": True},
        {"pts": phi_tri, "color": cyan, "radius": 0.026},
        {"pts": e_eq, "color": cyan, "radius": 0.015, "cyclic": True},
        {"pts": e_mer1, "color": gold, "radius": 0.014, "cyclic": True},
        {"pts": e_mer2, "color": gold, "radius": 0.014, "cyclic": True},
    ], start_frame=6, build_frames=78)

    # Smooth cinematic 3D orbital camera revealing slope, pi circle, phi triangle & wireframe Earth!
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 36.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for k, (loc, tgt, f) in enumerate([
        ((4.4, -5.2, 3.0), (0, 0, 0.72), 1),
        ((0.8, -5.8, 3.8), (0, 0, 0.78), 60),
        ((-3.8, -4.6, 2.7), (0, 0, 0.75), 120),
    ]):
        cam.location = Vector(loc)
        point_at(cam, tgt)
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    ep = STUDIO_ROOT / "episodes" / "15-giza-sacred-geometry"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp15", ep / "blender" / "ep15_gp_giza_geometry.mp4", ep / "qa" / "ep15_gp_giza_qa.png")


# ==============================================================================
# EP 16 — GIZA PYRAMID CUTAWAY + 4 EXACT STAR SHAFTS (ORION, SIRIUS, THUBAN, KOCHAB)
# ==============================================================================
def render_ep16_giza_shafts():
    scene = clear_scene(frames=132, samples=12, world_col=(0.028, 0.048, 0.092), world_str=0.80)
    add_sun_light(scene, (4, -6, 6), (0, 0, 0.8), energy=3.2)

    # Warm desert parchment plinth grounding the Giza cutaway cleanly!
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.5, depth=0.14, location=(0, 0.3, -0.07))
    plinth = bpy.context.active_object
    plinth.data.materials.append(make_cel_watercolor_mat("DesertPlinth16", (0.28, 0.22, 0.16), (0.48, 0.39, 0.28), (0.66, 0.56, 0.41)))

    # Cutaway half-pyramid (sliced cleanly along Y=0 so interior chambers & star shafts are 100% visible!)
    half = 1.45
    h_pyr = 1.85
    mesh = bpy.data.meshes.new("PyramidCutaway")
    # Back half (Y >= 0) sliced clean across Y=0!
    verts = [
        (-half, 0.0, 0.0), (half, 0.0, 0.0), (half, half, 0.0), (-half, half, 0.0), (0.0, 0.0, h_pyr),
    ]
    faces = [(0, 1, 2, 3), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    mesh.from_pydata(verts, [], faces)
    pyr = bpy.data.objects.new("Giza_Cutaway", mesh)
    scene.collection.objects.link(pyr)
    pyr.data.materials.append(make_cel_watercolor_mat("CutLimestone", (0.44, 0.34, 0.24), (0.74, 0.62, 0.45), (0.94, 0.84, 0.66)))

    # Interior glowing King's Chamber & Queen's Chamber niches right on the Y=-0.02 slice face!
    mat_ch = make_emissive_mat("ChamberGold", (1.0, 0.76, 0.26), strength=3.4)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.06, -0.02, 0.68))
    kc = bpy.context.active_object
    kc.scale = (0.28, 0.14, 0.18)
    kc.data.materials.append(mat_ch)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -0.02, 0.36))
    qc = bpy.context.active_object
    qc.scale = (0.22, 0.12, 0.15)
    qc.data.materials.append(mat_ch)

    # Glowing 3 Orion's Belt Stars + Blazing Sirius + Thuban + Kochab — ALL strictly inside safe left/right margins!
    star_targets = [
        ("Orion_Alnitak", ( 1.80, 0.0, 2.52), 0.085, (0.55, 0.88, 1.0)),
        ("Orion_Alnilam", ( 2.08, 0.0, 2.70), 0.080, (0.72, 0.92, 1.0)),
        ("Orion_Mintaka", ( 2.34, 0.0, 2.90), 0.072, (0.68, 0.90, 1.0)),
        ("Sirius",        ( 2.08, 0.0, 1.88), 0.105, (1.00, 0.86, 0.46)),
        ("Thuban",        (-1.95, 0.0, 2.05), 0.085, (1.00, 0.74, 0.28)),
        ("Kochab",        (-1.82, 0.0, 2.50), 0.078, (0.80, 0.90, 1.0)),
    ]
    for sname, spos, sr, scol in star_targets:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=sr, location=spos)
        st = bpy.context.active_object
        st.name = sname
        st.data.materials.append(make_emissive_mat(f"Mat_{sname}", scol, strength=12.0))

    # 4 Exact Animated Star Shafts firing cleanly from King's & Queen's Chambers out to the stars!
    # Southern King's -> Alnitak (45°), Southern Queen's -> Sirius (39.5°), Northern King's -> Thuban (32.5°), Northern Queen's -> Kochab (39°)
    add_beam_curve(scene, "Shaft_Orion",  (0.18, -0.06, 0.72), ( 1.80, 0.0, 2.52), 0.022, (0.25, 0.86, 1.0), strength=8.0, start_f=1, on_f=18, end_f=132)
    add_beam_curve(scene, "Shaft_Sirius", (0.10, -0.06, 0.38), ( 2.08, 0.0, 1.88), 0.020, (1.00, 0.78, 0.26), strength=8.0, start_f=1, on_f=34, end_f=132)
    add_beam_curve(scene, "Shaft_Thuban", (-0.08, -0.06, 0.72), (-1.95, 0.0, 2.05), 0.020, (1.00, 0.64, 0.18), strength=7.5, start_f=1, on_f=52, end_f=132)
    add_beam_curve(scene, "Shaft_Kochab", (-0.08, -0.06, 0.38), (-1.82, 0.0, 2.50), 0.018, (0.58, 0.82, 1.0), strength=6.8, start_f=1, on_f=68, end_f=132)

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.010)

    # Sketched GP limestone courses on cutaway face + Orion Belt line!
    cut_courses = []
    for k_c in range(1, 7):
        frac = k_c / 7.5
        z_c = h_pyr * frac
        w_c = half * (1.0 - frac) - 0.01
        cut_courses.append({
            "pts": [(-w_c, -0.008, z_c), (w_c, -0.008, z_c)],
            "color": (0.28, 0.20, 0.14, 0.65),
            "radius": 0.007,
        })
    add_sketched_blueprint_gp(scene, "GP_Shaft_Blueprint", cut_courses + [
        {"pts": [(-half, 0, 0.02), (0, -half, 0.02), (half, 0, 0.02)], "color": (0.95, 0.85, 0.65, 0.55), "radius": 0.012},
        {"pts": [(0, -half, 0.02), (0, 0, h_pyr)], "color": (0.95, 0.85, 0.65, 0.55), "radius": 0.012},
        {"pts": [(1.80, 0.0, 2.52), (2.08, 0.0, 2.70), (2.34, 0.0, 2.90)], "color": (0.45, 0.90, 1.0, 0.95), "radius": 0.016},
    ], start_frame=6, build_frames=45)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 27.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((0.18, -9.6, 1.65))
    point_at(cam, (0.05, 0.0, 1.38))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((-0.38, -8.8, 2.00))
    point_at(cam, (0.05, 0.0, 1.42))
    cam.keyframe_insert("location", frame=132)
    cam.keyframe_insert("rotation_euler", frame=132)

    ep = STUDIO_ROOT / "episodes" / "16-giza-orion-star-shafts"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp16", ep / "blender" / "ep16_gp_giza_shafts.mp4", ep / "qa" / "ep16_gp_shafts_qa.png")


# ==============================================================================
# EP 17 — STONEHENGE: HEEL STONE SOLSTICE AXIS + 56 AUBREY HOLES LUNAR COMPUTER
# ==============================================================================
def render_ep17_stonehenge_solstice():
    scene = clear_scene(frames=132, samples=12, world_col=(0.042, 0.068, 0.112), world_str=0.80)
    add_sun_light(scene, (6.0, 6.0, 3.5), (0, 0, 0.5), energy=3.4, color=(1.0, 0.86, 0.58))

    # Grassy Salisbury Plain disc
    bpy.ops.mesh.primitive_cylinder_add(vertices=84, radius=4.8, depth=0.14, location=(0, 0, -0.07))
    ground = bpy.context.active_object
    ground.data.materials.append(make_cel_watercolor_mat("Plain", (0.16, 0.24, 0.18), (0.24, 0.34, 0.24), (0.34, 0.46, 0.30)))

    mat_stone = make_cel_watercolor_mat("SarsenStone", (0.34, 0.33, 0.30), (0.56, 0.54, 0.49), (0.76, 0.73, 0.66))

    # Outer Sarsen Ring (24 upright stones + lintels, radius=1.55m)
    r_outer = 1.55
    for i in range(20):
        ang = 2 * math.pi * i / 20
        x, y = math.cos(ang) * r_outer, math.sin(ang) * r_outer
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, 0.42))
        st = bpy.context.active_object
        st.scale = (0.16, 0.24, 0.84)
        st.rotation_euler = (0, 0, ang)
        st.data.materials.append(mat_stone)
    # Continuous lintel ring segments
    for i in range(18):
        ang = 2 * math.pi * (i + 0.5) / 20
        x, y = math.cos(ang) * r_outer, math.sin(ang) * r_outer
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, 0.90))
        lt = bpy.context.active_object
        lt.scale = (0.18, 0.50, 0.14)
        lt.rotation_euler = (0, 0, ang)
        lt.data.materials.append(mat_stone)

    # Inner Horseshoe of 5 Towering Trilithons opening directly toward NE Summer Solstice (45°)!
    r_tri = 0.85
    for idx, deg in enumerate([135, 180, 225, 270, 315]):
        ang = math.radians(deg)
        tx, ty = math.cos(ang) * r_tri, math.sin(ang) * r_tri
        perp = ang + math.pi * 0.5
        for side in (-0.16, 0.16):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(tx + math.cos(perp) * side, ty + math.sin(perp) * side, 0.58))
            p = bpy.context.active_object
            p.scale = (0.17, 0.20, 1.16)
            p.rotation_euler = (0, 0, ang)
            p.data.materials.append(mat_stone)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(tx, ty, 1.24))
        tl = bpy.context.active_object
        tl.scale = (0.20, 0.58, 0.16)
        tl.rotation_euler = (0, 0, ang)
        tl.data.materials.append(mat_stone)

    # Distant Heel Stone along NE Summer Solstice axis (45°)
    ang_sol = math.radians(45.0)
    hx, hy = math.cos(ang_sol) * 3.25, math.sin(ang_sol) * 3.25
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(hx, hy, 0.55))
    heel = bpy.context.active_object
    heel.scale = (0.24, 0.34, 1.10)
    heel.rotation_euler = (0.18, 0.0, ang_sol)
    heel.data.materials.append(mat_stone)

    # 56 Aubrey Holes ring (radius = 2.65m) + 3 Animated Glowing Lunar Eclipse Marker Stones stepping around the 56 holes!
    r_aub = 2.65
    mat_pit = make_emissive_mat("AubreyPit", (0.88, 0.84, 0.72), strength=1.5)
    for k in range(56):
        a = 2 * math.pi * k / 56
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.042, depth=0.03, location=(math.cos(a) * r_aub, math.sin(a) * r_aub, 0.015))
        pit = bpy.context.active_object
        pit.data.materials.append(mat_pit)

    # 3 Orbiting Eclipse Prediction Markers (Sun, Moon, Lunar Node) stepping smoothly around the 56 Aubrey Holes!
    m_specs = [
        ("Marker_Sun",  (1.00, 0.78, 0.20), 0.0, 180.0),
        ("Marker_Moon", (0.35, 0.88, 1.00), 120.0, 480.0),
        ("Marker_Node", (1.00, 0.42, 0.36), 240.0, 260.0),
    ]
    for mname, mcol, a0, a1 in m_specs:
        piv = bpy.data.objects.new(f"Piv_{mname}", None)
        scene.collection.objects.link(piv)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=0.11, location=(r_aub, 0, 0.14))
        mk = bpy.context.active_object
        mk.parent = piv
        mk.data.materials.append(make_emissive_mat(f"Mat_{mname}", mcol, strength=8.5))
        piv.rotation_euler = (0, 0, math.radians(a0))
        piv.keyframe_insert("rotation_euler", frame=1)
        piv.rotation_euler = (0, 0, math.radians(a1))
        piv.keyframe_insert("rotation_euler", frame=132)

    # Golden Summer Solstice Sunrise Laser shooting dead-center over the Heel Stone into the altar!
    add_beam_curve(
        scene, "Solstice_Axis",
        (math.cos(ang_sol) * 4.5, math.sin(ang_sol) * 4.5, 0.95),
        (-math.cos(ang_sol) * 2.4, -math.sin(ang_sol) * 2.4, 0.55),
        0.035, (1.0, 0.78, 0.22), strength=8.5, start_f=1, on_f=12, end_f=132
    )

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.10, 0.08, 1.0), radius=0.008)
    add_sketched_blueprint_gp(scene, "GP_Stonehenge_AubreyRing", [
        {"pts": circle_pts(r_aub, z=0.04, n=96), "color": (0.35, 0.86, 1.0, 0.90), "radius": 0.018, "cyclic": True},
        {"pts": circle_pts(r_outer, z=0.04, n=72), "color": (1.0, 0.82, 0.32, 0.85), "radius": 0.016, "cyclic": True},
    ], start_frame=6, build_frames=50)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 34.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-1.8, -6.4, 5.4))
    point_at(cam, (0.2, 0.2, 0.35))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.6, -5.8, 4.7))
    point_at(cam, (0.15, 0.15, 0.40))
    cam.keyframe_insert("location", frame=132)
    cam.keyframe_insert("rotation_euler", frame=132)

    ep = STUDIO_ROOT / "episodes" / "17-stonehenge-megalith-computer"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp17", ep / "blender" / "ep17_gp_stonehenge_solstice.mp4", ep / "qa" / "ep17_gp_stonehenge_qa.png")


# ==============================================================================
# EP 18 — HAWAI'I TERRACED BASALT HEIAU + MAKALI'I SIGHTLINE + 32-HOUSE KUKULU
# ==============================================================================
def render_ep18_hawaii_heiau():
    scene = clear_scene(frames=120, samples=12, world_col=(0.026, 0.058, 0.098), world_str=0.85)
    add_sun_light(scene, (5, -4, 6), (0, 0, 0.5), energy=3.2, color=(1.0, 0.88, 0.68))

    # Pacific ocean twilight horizon disc + volcanic coastal headland knoll beneath the heiau!
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=5.6, depth=0.1, location=(0, 0, -0.05))
    sea = bpy.context.active_object
    sea.data.materials.append(make_cel_watercolor_mat("Pacific", (0.04, 0.14, 0.24), (0.08, 0.23, 0.36), (0.14, 0.35, 0.48)))

    # Volcanic lava-rock headland shelf
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=1.95, depth=0.18, location=(-0.1, 0, 0.08))
    knoll = bpy.context.active_object
    knoll.scale = (1.18, 0.88, 1.0)
    knoll.data.materials.append(make_cel_watercolor_mat("VolcanicShelf", (0.12, 0.16, 0.12), (0.20, 0.26, 0.18), (0.30, 0.36, 0.24)))

    # Authentic Hawaiian Dry-Stack Volcanic Basalt Heiau (battered stone terraces + perimeter kuaiwi walls + entrance steps + lele altar + anu'u tower!)
    mat_lava_dark = make_cel_watercolor_mat("BasaltDark", (0.11, 0.10, 0.12), (0.21, 0.19, 0.21), (0.33, 0.30, 0.31))
    mat_lava_warm = make_cel_watercolor_mat("BasaltWarm", (0.18, 0.15, 0.14), (0.32, 0.27, 0.24), (0.46, 0.40, 0.35))
    mat_ohia_wood = make_cel_watercolor_mat("OhiaWood", (0.28, 0.18, 0.11), (0.48, 0.33, 0.21), (0.68, 0.50, 0.34))

    def add_battered_terrace(name, wx, wy, h, z0, batter=0.10, mat=mat_lava_dark):
        m = bpy.data.meshes.new(name)
        hx0, hy0 = wx * 0.5, wy * 0.5
        hx1, hy1 = hx0 - batter, hy0 - batter
        z1 = z0 + h
        v = [
            (-hx0, -hy0, z0), (hx0, -hy0, z0), (hx0, hy0, z0), (-hx0, hy0, z0),
            (-hx1, -hy1, z1), (hx1, -hy1, z1), (hx1, hy1, z1), (-hx1, hy1, z1),
        ]
        f = [(0,1,2,3), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
        m.from_pydata(v, [], f)
        o = bpy.data.objects.new(name, m)
        scene.collection.objects.link(o)
        o.data.materials.append(mat)
        return o

    # 3 authentic battered dry-stack basalt terraces (like Pu'ukohola & Haleakala heiau!)
    add_battered_terrace("Heiau_Tier1", 2.75, 1.95, 0.36, 0.15, batter=0.12, mat=mat_lava_dark)
    add_battered_terrace("Heiau_Tier2", 2.25, 1.55, 0.32, 0.51, batter=0.10, mat=mat_lava_warm)
    add_battered_terrace("Heiau_Tier3", 1.72, 1.16, 0.26, 0.83, batter=0.08, mat=mat_lava_dark)

    # Low stone perimeter kuaiwi courtyard walls along back & sides of top terrace (open toward east horizon!)
    for wx, wy, wz, lx, ly in [
        (1.56, 0.12, 0.22, 0.0,  0.50),
        (1.56, 0.12, 0.22, 0.0, -0.50),
        (0.14, 1.12, 0.24, -0.74, 0.0),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(lx, ly, 1.09 + wz * 0.5))
        wl = bpy.context.active_object
        wl.scale = (wx, wy, wz)
        wl.data.materials.append(mat_lava_warm)

    # Stepped ceremonial stone ramp on front (-Y) approach
    for s_i in range(4):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.15, -1.06 + s_i * 0.16, 0.24 + s_i * 0.18))
        stp = bpy.context.active_object
        stp.scale = (0.56, 0.20, 0.16)
        stp.data.materials.append(mat_lava_warm)

    # Sacred Anu'u oracle tower timber frame + Lele offering stand + basalt sighting stones on summit
    for px in (-0.52, -0.26):
        for py in (0.16, 0.38):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.024, depth=0.72, location=(px, py, 1.45))
            post = bpy.context.active_object
            post.data.materials.append(mat_ohia_wood)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.39, 0.27, 1.52))
    kapa = bpy.context.active_object
    kapa.scale = (0.28, 0.24, 0.50)
    kapa.data.materials.append(make_cel_watercolor_mat("KapaCloth", (0.72, 0.65, 0.54), (0.88, 0.83, 0.72), (0.98, 0.94, 0.85)))

    # Sighting upright volcanic stones (Pohaku) aimed east toward Makali'i!
    for sx, sy, sh in [(-0.32, -0.14, 0.34), (0.52, 0.14, 0.32), (0.52, -0.24, 0.30)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.065, depth=sh, location=(sx, sy, 1.09 + sh * 0.5))
        s = bpy.context.active_object
        s.scale = (1.0, 0.8, 1.0)
        s.data.materials.append(mat_lava_dark)

    # Rising Makali'i (Pleiades) 7-star cluster gleaming cleanly INSIDE right margin over eastern horizon!
    pl_center = Vector((2.05, 0.35, 2.25))
    pl_offsets = [(0,0,0), (0.20,0.04,-0.03), (0.25,0.06,0.05), (-0.21,-0.04,-0.05), (-0.12,0.04,0.12), (-0.07,-0.05,-0.14), (-0.20,0.04,0.16)]
    for idx, off in enumerate(pl_offsets):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.054 if idx < 2 else 0.044, location=pl_center + Vector(off))
        st = bpy.context.active_object
        st.data.materials.append(make_emissive_mat(f"Makalii_{idx}", (0.58, 0.88, 1.0), strength=14.0))

    # Glowing Makali'i sightline shooting cleanly from the basalt sighting stone to the 7-star cluster!
    add_beam_curve(scene, "Makalii_Sightline", (-0.32, -0.14, 1.38), tuple(pl_center), 0.022, (0.42, 0.88, 1.0), strength=7.5, start_f=1, on_f=14, end_f=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.08, 0.07, 0.08, 1.0), radius=0.0105)

    # Hand-sketched basalt masonry courses across the 3 heiau terraces + 32-House Kukulu ring + Kane/Kanaloa tropic arcs!
    r_comp = 2.85
    strokes = []
    # Dry-stack stone masonry lines on front & right terrace walls
    for wx, wy, z0, h in [(2.70, 1.90, 0.15, 0.36), (2.20, 1.50, 0.51, 0.32), (1.68, 1.12, 0.83, 0.26)]:
        for frac in (0.35, 0.68):
            zc = z0 + h * frac
            hx, hy = wx * 0.5 - 0.04, wy * 0.5 - 0.04
            strokes.append({"pts": [(-hx, -hy, zc), (hx, -hy, zc), (hx, hy, zc)], "color": (0.14, 0.12, 0.13, 0.65), "radius": 0.008})

    strokes.append({"pts": circle_pts(r_comp, z=0.04, n=96), "color": (1.0, 0.80, 0.30, 0.90), "radius": 0.018, "cyclic": True})
    # 32 radial star-house ticks around the horizon!
    for h_i in range(32):
        a = 2 * math.pi * h_i / 32
        r0 = r_comp - (0.34 if h_i % 8 == 0 else 0.16)
        strokes.append({
            "pts": [(math.cos(a) * r0, math.sin(a) * r0, 0.04), (math.cos(a) * r_comp, math.sin(a) * r_comp, 0.04)],
            "color": (1.0, 0.82, 0.35, 0.85) if h_i % 8 == 0 else (0.35, 0.86, 1.0, 0.72),
            "radius": 0.016 if h_i % 8 == 0 else 0.010,
        })
    # Northern & Southern Solar Tropic Sky Arcs (Ke Ala Polohiwa a Kane & Kanaloa)
    for y_off, col in [(1.10, (1.0, 0.74, 0.24, 0.92)), (-1.10, (0.28, 0.86, 1.0, 0.88))]:
        arc_pts = [(math.cos(math.pi * i / 36) * 2.55, y_off, 0.15 + math.sin(math.pi * i / 36) * 2.0) for i in range(37)]
        strokes.append({"pts": arc_pts, "color": col, "radius": 0.020})

    add_sketched_blueprint_gp(scene, "GP_Hawaii_Kukulu", strokes, start_frame=6, build_frames=65)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 28.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-2.6, -7.2, 3.8))
    point_at(cam, (0.45, 0.1, 1.05))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((-1.1, -7.4, 4.3))
    point_at(cam, (0.50, 0.1, 1.12))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "18-hawaii-star-temples"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp18", ep / "blender" / "ep18_gp_hawaii_heiau_sky.mp4", ep / "qa" / "ep18_gp_hawaii_qa.png")


# ==============================================================================
# EP 19 — CHICHEN ITZA (EL CASTILLO): 9 TIERS, 365 STEPS & EQUINOX SERPENT
# ==============================================================================
def render_ep19_chichen_itza():
    scene = clear_scene(frames=120, samples=12, world_col=(0.044, 0.064, 0.105), world_str=0.82)
    add_sun_light(scene, (-6.0, -3.0, 3.2), (0, 0, 0.8), energy=3.5, color=(1.0, 0.84, 0.50))

    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=4.2, depth=0.14, location=(0, 0, -0.07))
    ground = bpy.context.active_object
    ground.data.materials.append(make_cel_watercolor_mat("Yucatan", (0.12, 0.22, 0.16), (0.18, 0.30, 0.22), (0.26, 0.40, 0.28)))

    mat_maya = make_cel_watercolor_mat("MayaStone", (0.46, 0.40, 0.32), (0.72, 0.65, 0.52), (0.92, 0.85, 0.70))

    # Exact 9 stepped terraces of El Castillo!
    for tier in range(9):
        w = 2.80 - tier * 0.22
        z = tier * 0.18 + 0.09
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, z))
        b = bpy.context.active_object
        b.scale = (w, w, 0.175)
        b.data.materials.append(mat_maya)

    # Summit temple (+1 = 365th step!)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 9 * 0.18 + 0.24))
    top = bpy.context.active_object
    top.scale = (0.76, 0.76, 0.48)
    top.data.materials.append(mat_maya)

    # 4 Exact Flush Sloped Stairways (91 steps each -> 4x91 + 1 = 365!) hugging all 4 faces cleanly!
    # Wedge profile on -Y face: from base y=-1.68, z=0 up to 9th terrace y=-0.46, z=1.62
    sw = 0.24
    stair_verts = [
        (-sw, -1.68, 0.00), (sw, -1.68, 0.00),
        (-sw, -0.46, 0.00), (sw, -0.46, 0.00),
        (-sw, -0.46, 1.62), (sw, -0.46, 1.62),
    ]
    stair_faces = [
        (0, 1, 5, 4),  # sloped stair face
        (0, 2, 4),     # left balustrade wall
        (1, 5, 3),     # right balustrade wall
        (2, 3, 5, 4),  # back embedded in pyramid
        (0, 1, 3, 2),  # bottom
    ]
    for idx_s, rot_deg in enumerate((0, 90, 180, 270)):
        sm = bpy.data.meshes.new(f"MayaStair_{idx_s}")
        sm.from_pydata(stair_verts, [], stair_faces)
        st = bpy.data.objects.new(f"MayaStair_{idx_s}", sm)
        scene.collection.objects.link(st)
        st.rotation_euler = (0.0, 0.0, math.radians(rot_deg))
        st.data.materials.append(mat_maya)

    # 7 Glowing Golden Equinox Light Triangles cascading down the front northern balustrade to the serpent head!
    for i in range(7):
        frac = i / 6.0
        y_p = -0.58 - frac * 1.05
        z_p = 1.48 - frac * 1.28
        bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.13, depth=0.14, location=(-0.26, y_p, z_p))
        tri = bpy.context.active_object
        tri.rotation_euler = (math.radians(90), math.radians(30), 0)
        m_tri = make_emissive_mat(f"SerpentTri_{i}", (1.0, 0.76, 0.18), strength=0.0)
        # Sequential serpentine cascade illumination!
        em_node = [n for n in m_tri.node_tree.nodes if n.type == "EMISSION"][0]
        f0 = 16 + i * 9
        em_node.inputs["Strength"].default_value = 0.2
        em_node.inputs["Strength"].keyframe_insert("default_value", frame=max(1, f0 - 6))
        em_node.inputs["Strength"].default_value = 8.5
        em_node.inputs["Strength"].keyframe_insert("default_value", frame=f0 + 6)
        em_node.inputs["Strength"].default_value = 7.5
        em_node.inputs["Strength"].keyframe_insert("default_value", frame=120)
        tri.data.materials.append(m_tri)

    # Glowing Carved Serpent Head block at foot of northern balustrade
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.28, -1.78, 0.16))
    shead = bpy.context.active_object
    shead.scale = (0.22, 0.34, 0.28)
    shead.data.materials.append(make_emissive_mat("SerpentHead", (1.0, 0.72, 0.20), strength=3.8))

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.0085)

    # Sketched undulating serpent wave + 4-way 365 equinox compass lines
    wave_pts = [(-0.28 + math.sin(i * 0.95) * 0.08, -0.55 - (i / 36.0) * 1.25, 1.52 - (i / 36.0) * 1.36) for i in range(37)]
    add_sketched_blueprint_gp(scene, "GP_ElCastillo_Serpent", [
        {"pts": wave_pts, "color": (1.0, 0.80, 0.24, 1.0), "radius": 0.026},
        {"pts": circle_pts(2.45, z=0.04, n=72), "color": (0.30, 0.86, 0.78, 0.85), "radius": 0.016, "cyclic": True},
    ], start_frame=10, build_frames=68)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 35.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-2.8, -5.2, 3.1))
    point_at(cam, (-0.1, -0.2, 0.92))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((-1.4, -4.6, 2.5))
    point_at(cam, (-0.18, -0.5, 0.85))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "19-chichen-itza-equinox-serpent"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp19", ep / "blender" / "ep19_gp_chichen_itza_serpent.mp4", ep / "qa" / "ep19_gp_chichen_qa.png")


# ==============================================================================
# EP 20 — GOBEKLI TEPE ENCLOSURE D: 16-TON T-PILLARS + PILLAR 43 & SIRIUS AXIS
# ==============================================================================
def render_ep20_gobekli_tepe():
    scene = clear_scene(frames=120, samples=12, world_col=(0.040, 0.056, 0.098), world_str=0.80)
    add_sun_light(scene, (5, -5, 5), (0, 0, 0.8), energy=3.3, color=(1.0, 0.86, 0.62))

    # Anatolian limestone hill ring floor
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=4.2, depth=0.14, location=(0, 0, -0.07))
    fl = bpy.context.active_object
    fl.data.materials.append(make_cel_watercolor_mat("Anatolia", (0.32, 0.25, 0.19), (0.50, 0.40, 0.30), (0.68, 0.56, 0.42)))

    mat_t = make_cel_watercolor_mat("TPillar", (0.48, 0.40, 0.31), (0.76, 0.66, 0.52), (0.94, 0.86, 0.70))
    mat_p43 = make_cel_watercolor_mat("Pillar43", (0.56, 0.42, 0.28), (0.86, 0.70, 0.48), (1.00, 0.88, 0.64))

    def add_t_pillar(name, loc, height, yaw_rad, mat):
        # Vertical limestone shaft + overhanging T-shaped capital head!
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(loc[0], loc[1], height * 0.42))
        shaft = bpy.context.active_object
        shaft.name = f"{name}_Shaft"
        shaft.scale = (0.18, 0.42, height * 0.84)
        shaft.rotation_euler = (0, 0, yaw_rad)
        shaft.data.materials.append(mat)

        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(loc[0], loc[1], height * 0.92))
        head = bpy.context.active_object
        head.name = f"{name}_Head"
        head.scale = (0.22, 0.74, height * 0.24)
        head.rotation_euler = (0, 0, yaw_rad)
        head.data.materials.append(mat)

    # Enclosure D outer ring of 12 T-pillars (radius = 2.15m) + low curved stone bench wall!
    r_enc = 2.15
    for i in range(12):
        ang = 2 * math.pi * i / 12
        is_p43 = (i == 2)
        add_t_pillar(f"OuterT_{i}", (math.cos(ang) * r_enc, math.sin(ang) * r_enc), 1.35 if not is_p43 else 1.55, ang, mat_p43 if is_p43 else mat_t)

    # Twin towering 5.5m Central T-Pillars (Pillars 18 & 31) facing the southern Sirius/Scorpius axis!
    add_t_pillar("CentralT_18", (-0.42, 0.0), 2.15, math.radians(15.0), mat_t)
    add_t_pillar("CentralT_31", ( 0.42, 0.0), 2.15, math.radians(15.0), mat_t)

    # Blazing Sirius & Scorpius target stars on horizon axis
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.11, location=(0.95, 3.6, 2.35))
    sir = bpy.context.active_object
    sir.data.materials.append(make_emissive_mat("SiriusGT", (0.52, 0.88, 1.0), strength=14.0))

    add_beam_curve(scene, "Sirius_Axis_GT", (0.0, 0.0, 1.65), (0.95, 3.6, 2.35), 0.025, (0.35, 0.86, 1.0), strength=8.0, start_f=1, on_f=16, end_f=120)

    add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.0085)
    add_sketched_blueprint_gp(scene, "GP_Gobekli_EnclosureD", [
        {"pts": circle_pts(r_enc, z=0.05, n=84), "color": (1.0, 0.78, 0.28, 0.92), "radius": 0.020, "cyclic": True},
        {"pts": circle_pts(1.05, z=0.05, n=64), "color": (0.35, 0.86, 1.0, 0.82), "radius": 0.015, "cyclic": True},
    ], start_frame=6, build_frames=55)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 32.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-1.4, -5.6, 3.6))
    point_at(cam, (0.0, 0.2, 1.05))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((1.5, -5.0, 3.0))
    point_at(cam, (0.15, 0.35, 1.10))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "20-gobekli-tepe-star-temple"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp20", ep / "blender" / "ep20_gp_gobekli_tepe.mp4", ep / "qa" / "ep20_gp_gobekli_qa.png")


# ==============================================================================
# EP 21 — PLEIADES 100,000-YEAR DRIFT: PLEIONE SEPARATING FROM ATLAS (6 -> 7 STARS!)
# ==============================================================================
def render_ep21_pleiades_drift():
    scene = clear_scene(frames=120, samples=12, world_col=(0.014, 0.024, 0.054), world_str=0.90)

    # 6 Static Bright Pleiades Sisters + 7th Star (Pleione) rewinding cleanly away from Atlas across 100,000 years!
    sisters = [
        ("Alcyone", ( 0.00, 0.0,  0.00), 0.145, (0.62, 0.88, 1.0)),
        ("Electra", (-0.98, 0.0, -0.22), 0.118, (0.64, 0.88, 1.0)),
        ("Maia",    (-0.56, 0.0,  0.54), 0.120, (0.68, 0.90, 1.0)),
        ("Merope",  (-0.28, 0.0, -0.66), 0.112, (0.58, 0.84, 1.0)),
        ("Taygeta", (-0.94, 0.0,  0.68), 0.108, (0.72, 0.92, 1.0)),
        ("Atlas",   ( 0.92, 0.0, -0.10), 0.125, (0.70, 0.90, 1.0)),
    ]
    for sname, spos, sr, scol in sisters:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=sr, location=spos)
        st = bpy.context.active_object
        st.data.materials.append(make_emissive_mat(f"Pl_{sname}", scol, strength=14.0))

    # 7th Sister — PLEIONE: Starts merged right beside Atlas (TODAY: 6 visible!) -> rewinds cleanly UP-RIGHT (100,000 YRS AGO: 7 distinct glowing stars!)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.108, location=(0.97, 0.0, -0.02))
    pleione = bpy.context.active_object
    pleione.name = "Pleione_7th_Sister"
    pleione.data.materials.append(make_emissive_mat("Pl_Pleione", (1.0, 0.82, 0.36), strength=16.0))
    pleione.location = Vector((0.97, 0.0, -0.02))
    pleione.keyframe_insert("location", frame=1)
    pleione.keyframe_insert("location", frame=24)
    pleione.location = Vector((1.28, 0.0, 0.56))
    pleione.keyframe_insert("location", frame=96)
    pleione.location = Vector((1.30, 0.0, 0.58))
    pleione.keyframe_insert("location", frame=120)

    # Sketched Grease Pencil celestial astrometry circles, dipper lines & Pleione's 100,000-yr drift arc!
    drift_arc = [(0.97 + (i / 24.0) * 0.33, 0.0, -0.02 + (i / 24.0) * 0.60 + math.sin(math.pi * i / 24.0) * 0.10) for i in range(25)]
    dipper = [(0.92, 0, -0.10), (0.00, 0, 0.00), (-0.28, 0, -0.66), (-0.98, 0, -0.22), (-0.94, 0, 0.68), (-0.56, 0, 0.54), (0.00, 0, 0.00)]
    add_sketched_blueprint_gp(scene, "GP_Pleiades_Astrometry", [
        {"pts": dipper, "color": (0.42, 0.86, 1.0, 0.88), "radius": 0.018},
        {"pts": drift_arc, "color": (1.0, 0.80, 0.28, 1.0), "radius": 0.024},
        {"pts": [(1.28 + math.cos(2 * math.pi * i / 48) * 0.26, 0.0, 0.56 + math.sin(2 * math.pi * i / 48) * 0.26) for i in range(48)], "color": (1.0, 0.80, 0.28, 0.95), "radius": 0.018, "cyclic": True},
        {"pts": [(math.cos(2 * math.pi * i / 72) * 1.95, 0.1, math.sin(2 * math.pi * i / 72) * 1.95) for i in range(72)], "color": (0.85, 0.88, 0.96, 0.35), "radius": 0.010, "cyclic": True},
    ], start_frame=10, build_frames=78)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 35.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = Vector((-0.05, -7.6, 0.12))
    point_at(cam, (0.14, 0.0, 0.10))
    cam.keyframe_insert("location", frame=1)
    cam.keyframe_insert("rotation_euler", frame=1)
    cam.location = Vector((0.28, -6.8, 0.24))
    point_at(cam, (0.18, 0.0, 0.14))
    cam.keyframe_insert("location", frame=120)
    cam.keyframe_insert("rotation_euler", frame=120)

    ep = STUDIO_ROOT / "episodes" / "21-pleiades-seven-sisters"
    render_seq_to_mp4(scene, ep / "blender" / "tmp_gp21", ep / "blender" / "ep21_gp_pleiades_drift.mp4", ep / "qa" / "ep21_gp_pleiades_qa.png")


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    args = ap.parse_args(argv)
    runners = {
        "ep15": render_ep15_giza_geometry,
        "ep16": render_ep16_giza_shafts,
        "ep17": render_ep17_stonehenge_solstice,
        "ep18": render_ep18_hawaii_heiau,
        "ep19": render_ep19_chichen_itza,
        "ep20": render_ep20_gobekli_tepe,
        "ep21": render_ep21_pleiades_drift,
    }
    targets = list(runners.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",")]
    for t in targets:
        print(f"=== BLENDER GREASE PENCIL MEGALITH: {t.upper()} ===", flush=True)
        runners[t]()


if __name__ == "__main__":
    main()
