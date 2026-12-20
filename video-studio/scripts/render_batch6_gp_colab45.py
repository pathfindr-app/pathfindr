#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 6 Blender 4.5.17 LTS Colab G4 (RTX PRO 6000 Blackwell)
Cycles OptiX + Grease Pencil v3 (GPv3) LineArt + animated GREASE_PENCIL_BUILD engine.

Produces all 5 bespoke 1080x1920 @ 24fps (120 frames each = 600 frames total, H.264 yuv420p)
explainers + 5 mid-build QA PNGs:
  - ep32: episodes/32-temple-of-delphi-oracle-stars/blender/ep32_gp_delphi_faults_stars.mp4 + qa/ep32_gp_delphi_qa.png
  - ep34: episodes/34-astraea-virgo-goddess-journey/blender/ep34_gp_astraea_virgo_scales.mp4 + qa/ep34_gp_astraea_qa.png
  - ep35: episodes/35-lunar-effect-oceans-science-cant-explain/blender/ep35_gp_lunar_bio_clock.mp4 + qa/ep35_gp_lunar_qa.png
  - ep37: episodes/37-yoga-zen-chi-cosmic-rhythm/blender/ep37_gp_surya_24_solar_terms.mp4 + qa/ep37_gp_surya_qa.png
  - ep38: episodes/38-planetary-alignment-solar-storms-mystery/blender/ep38_gp_solar_dynamo_11yr.mp4 + qa/ep38_gp_solar_qa.png

Blender 4.5.17 LTS + Cycles OptiX adaptations vs Blender 5.3 EEVEE source:
  1. Uses CYCLES + OPTIX GPU + OptiX denoiser (16 samples, max_bounces=4) for zero-X11 Blackwell sm_120 speed.
  2. Replaces EEVEE-only ShaderNodeShaderToRGB (which outputs black in Cycles!) with analytical Lambertian
     cel-watercolor shading (Geometry.Normal · normalized(SunDir) -> MapRange -> 3-stop ColorRamp ->
     TexNoise watercolor paper multiply -> Emission 0.92), matching the exact cel-watercolor palette.
  3. Uses Blender 4.5.17 LTS compositor API (scene.use_nodes = True; scene.node_tree + CompositorNodeComposite)
     while staying forward-compatible with Blender 5.x (scene.compositing_node_group).
  4. Handles both bpy.data.grease_pencils_v3 (Blender 4.3-4.5) and bpy.data.grease_pencils (5.x),
     sets active GPv3 layer before LINEART modifier, and handles radius/thickness properties safely.
  5. Uses system ffmpeg (shutil.which("ffmpeg")) and configurable --out-root (default /content/out_gp6).

Run on Colab G4:
  /content/blender/blender --background --python-exit-code 1 \
    --python /tmp/render_batch6_gp_colab45.py -- --only all --out-root /content/out_gp6
"""

import argparse
import math
import random
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

OUT_ROOT = Path("/content/out_gp6")
RENDER_ENGINE = "CYCLES"
RENDER_SAMPLES = 16
TEST_FRAME = None
ACTIVE_SUN_DIR = Vector((0.45, -0.55, 0.70)).normalized()


def _configure_cycles_gpu(scene, samples=16):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 2
    scene.cycles.transparent_max_bounces = 4
    scene.cycles.volume_bounces = 0

    prefs = bpy.context.preferences.addons["cycles"].preferences
    used_backend = "CPU"
    for backend in ("OPTIX", "CUDA", "METAL"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = "GPU"
                used_backend = backend
                if backend == "OPTIX":
                    try:
                        scene.cycles.denoiser = "OPTIX"
                    except Exception:
                        pass
                print(f"[Cycles] Active GPU backend: {backend} ({len(gpus)} device(s), {samples} spp)", flush=True)
                break
        except Exception:
            pass
    if used_backend == "CPU":
        scene.cycles.device = "CPU"
        print("[Cycles] WARNING: No GPU backend found; falling back to CPU!", flush=True)


def _setup_fog_glow_compositor(scene):
    scene.render.use_compositing = True
    if hasattr(scene, "compositing_node_group"):
        # Blender 5.0+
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
    else:
        # Blender 4.5.17 LTS
        scene.use_nodes = True
        nt = scene.node_tree
        nt.nodes.clear()
        rl = nt.nodes.new("CompositorNodeRLayers")
        gl = nt.nodes.new("CompositorNodeGlare")
        if hasattr(gl, "glare_type"):
            try:
                gl.glare_type = "FOG_GLOW"
            except Exception:
                pass
        if hasattr(gl, "quality"):
            try:
                gl.quality = "MEDIUM"
            except Exception:
                pass
        if hasattr(gl, "threshold"):
            try:
                gl.threshold = 1.25
            except Exception:
                pass
        if hasattr(gl, "size"):
            try:
                gl.size = 6
            except Exception:
                pass
        if hasattr(gl, "mix"):
            try:
                gl.mix = -0.15
            except Exception:
                pass
        for inp in gl.inputs:
            try:
                if inp.name == "Threshold":
                    inp.default_value = 1.25
                elif inp.name == "Strength":
                    inp.default_value = 0.46
                elif inp.name == "Size":
                    inp.default_value = 0.56
            except Exception:
                pass
        comp = nt.nodes.new("CompositorNodeComposite")
        nt.links.new(rl.outputs["Image"], gl.inputs[0])
        nt.links.new(gl.outputs[0], comp.inputs[0])


def clear_scene(frames=120, samples=None, world_col=(0.022, 0.034, 0.068), world_str=0.88):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    spp = RENDER_SAMPLES if samples is None else samples

    if RENDER_ENGINE == "CYCLES":
        _configure_cycles_gpu(scene, samples=spp)
    else:
        for eng in (RENDER_ENGINE, "BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            try:
                scene.render.engine = eng
                break
            except Exception:
                continue
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = spp
        if hasattr(scene.eevee, "use_shadows"):
            scene.eevee.use_shadows = True

    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = frames
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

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

    _setup_fog_glow_compositor(scene)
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


def make_cel_watercolor_mat(name, shadow_col, mid_col, lit_col, sun_dir=None):
    """
    Cel-watercolor material compatible with BOTH Cycles (analytical Lambertian dot(N, L)
    since ShaderToRGB is EEVEE-only and renders black in Cycles) and EEVEE Next.
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "LINEAR"
    el = ramp.color_ramp.elements
    el[0].position = 0.14
    el[0].color = (*shadow_col, 1.0)
    el[1].position = 0.72
    el[1].color = (*lit_col, 1.0)
    mid = el.new(0.42)
    mid.color = (*mid_col, 1.0)

    if bpy.context.scene.render.engine == "CYCLES":
        lvec = (sun_dir if sun_dir is not None else ACTIVE_SUN_DIR).normalized()
        geom = nt.nodes.new("ShaderNodeNewGeometry")
        dot = nt.nodes.new("ShaderNodeVectorMath")
        dot.operation = "DOT_PRODUCT"
        dot.inputs[1].default_value = (lvec.x, lvec.y, lvec.z)
        mrange = nt.nodes.new("ShaderNodeMapRange")
        mrange.clamp = True
        mrange.inputs["From Min"].default_value = -0.35
        mrange.inputs["From Max"].default_value = 0.95
        mrange.inputs["To Min"].default_value = 0.0
        mrange.inputs["To Max"].default_value = 1.0
        nt.links.new(geom.outputs["Normal"], dot.inputs[0])
        nt.links.new(dot.outputs["Value"], mrange.inputs["Value"])
        nt.links.new(mrange.outputs["Result"], ramp.inputs["Fac"])
    else:
        diff = nt.nodes.new("ShaderNodeBsdfDiffuse")
        diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
        s2rgb = nt.nodes.new("ShaderNodeShaderToRGB")
        nt.links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])
        nt.links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    ns = nt.nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 26.0
    ns.inputs["Detail"].default_value = 6.0

    # Subtle watercolor grain modulation (keeps warm paper texture without darkening colors)
    nscale = nt.nodes.new("ShaderNodeMath")
    nscale.operation = "MULTIPLY"
    nscale.inputs[1].default_value = 0.22

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["B"].default_value = (0.86, 0.80, 0.72, 1.0)

    emis = nt.nodes.new("ShaderNodeEmission")
    emis.inputs["Strength"].default_value = 0.92

    nt.links.new(ramp.outputs["Color"], mix.inputs["A"])
    nt.links.new(tc.outputs["Object"], ns.inputs["Vector"])
    nt.links.new(ns.outputs["Fac"], nscale.inputs[0])
    nt.links.new(nscale.outputs["Value"], mix.inputs["Factor"])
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


def _new_gpv3_datablock(name):
    gp_coll = getattr(bpy.data, "grease_pencils_v3", None) or bpy.data.grease_pencils
    return gp_coll.new(name)


def add_scene_lineart_gp(scene, ink_rgba=(0.12, 0.09, 0.07, 1.0), radius=0.011, noise_pos=0.011):
    gp_data = _new_gpv3_datablock("GP_Ink_LineArt")
    gp_obj = bpy.data.objects.new("GP_Ink_LineArt", gp_data)
    scene.collection.objects.link(gp_obj)
    try:
        layer = gp_data.layers.new("InkLines", set_active=True)
    except TypeError:
        layer = gp_data.layers.new("InkLines")
    layer.frames.new(1)
    mat_ink = make_gp_stroke_mat("Mat_GP_EspressoInk", ink_rgba)
    gp_data.materials.append(mat_ink)

    mod = gp_obj.modifiers.new("LineArt", "LINEART")
    mod.source_type = "SCENE"
    mod.target_layer = "InkLines"
    mod.target_material = mat_ink
    if hasattr(mod, "radius"):
        mod.radius = radius
    elif hasattr(mod, "thickness"):
        mod.thickness = max(1, int(round(radius * 1000)))
    if hasattr(mod, "use_crease"):
        mod.use_crease = True
    if hasattr(mod, "crease_threshold"):
        mod.crease_threshold = math.radians(135.0)
    if hasattr(mod, "use_crease_on_sharp"):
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
    gp_data = _new_gpv3_datablock(name)
    gp_obj = bpy.data.objects.new(name, gp_data)
    scene.collection.objects.link(gp_obj)
    try:
        layer = gp_data.layers.new("Blueprint", set_active=True)
    except TypeError:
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
    global ACTIVE_SUN_DIR
    ACTIVE_SUN_DIR = (Vector(loc) - Vector(target)).normalized()
    ld = bpy.data.lights.new("SunKey", type="SUN")
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new("SunKey", ld)
    scene.collection.objects.link(lo)
    lo.location = Vector(loc)
    point_at(lo, target)
    return lo


def circle_pts(radius, z=0.0, n=72, center=(0, 0)):
    return [
        (
            center[0] + math.cos(2 * math.pi * i / n) * radius,
            center[1] + math.sin(2 * math.pi * i / n) * radius,
            z,
        )
        for i in range(n)
    ]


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

    if TEST_FRAME is not None:
        scene.frame_set(TEST_FRAME)
        scene.render.filepath = str(qa_png)
        bpy.ops.render.render(write_still=True)
        print(f"[TEST] Rendered frame {TEST_FRAME} in {time.time() - t0:.2f}s -> {qa_png}", flush=True)
        return

    for f in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(f)
        scene.render.filepath = str(tmp_dir / f"frame_{f:04d}.png")
        bpy.ops.render.render(write_still=True)
        if f % 30 == 0 or f == scene.frame_end:
            print(f"  [{out_mp4.stem}] frame {f}/{scene.frame_end} ({time.time() - t0:.1f}s)", flush=True)

    mid_frame = tmp_dir / f"frame_{int(scene.frame_end * 0.72):04d}.png"
    shutil.copy2(mid_frame, qa_png)

    ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
    subprocess.run(
        [
            ffmpeg_bin,
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-framerate",
            "24",
            "-i",
            str(tmp_dir / "frame_%04d.png"),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "16",
            "-movflags",
            "+faststart",
            str(out_mp4),
        ],
        check=True,
    )
    for png in tmp_dir.glob("frame_*.png"):
        png.unlink()
    try:
        tmp_dir.rmdir()
    except OSError:
        pass
    print(f"Rendered {scene.frame_end} GP6 frames in {time.time() - t0:.1f}s -> {out_mp4}", flush=True)


# ==============================================================================
# EP 32 — TEMPLE OF DELPHI: TWO INTERSECTING FAULT LINES + SACRED VAPOR + LUNAR RING
# ==============================================================================
def build_ep32():
    scene = clear_scene(frames=120, world_col=(0.042, 0.024, 0.048), world_str=0.88)
    add_sun_light(scene, (5.5, -6.5, 8.5), (0, 0, 1.0), energy=3.4, color=(1.0, 0.88, 0.80))

    mat_marble = make_cel_watercolor_mat("MarblePlinth", (0.58, 0.49, 0.48), (0.78, 0.69, 0.66), (0.92, 0.85, 0.82))
    mat_rose = make_cel_watercolor_mat("RoseSanctum", (0.55, 0.34, 0.38), (0.76, 0.52, 0.55), (0.88, 0.68, 0.70))
    mat_gold = make_emissive_mat("GoldBeacon", (0.98, 0.80, 0.36), strength=5.8)
    mat_vapor = make_emissive_mat("VaporGlow", (0.52, 0.90, 0.88), strength=5.0)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.0, depth=0.22, location=(0, 0, -0.11))
    bpy.context.active_object.data.materials.append(mat_marble)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.55, depth=0.14, location=(0, 0, 0.07))
    bpy.context.active_object.data.materials.append(mat_rose)

    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.42, radius2=0.18, depth=0.58, location=(0, 0, 0.42))
    bpy.context.active_object.data.materials.append(mat_marble)
    add_smooth_sphere("VaporCore", (0, 0, 0.86), 0.16, mat_vapor)

    delphinus = [(-0.85, 0.0, 2.85), (-0.25, 0.0, 3.22), (0.35, 0.0, 2.98), (0.05, 0.0, 2.52), (-0.55, 0.0, 2.48)]
    for i, p in enumerate(delphinus):
        add_smooth_sphere(f"Delphinus_{i}", p, 0.10 if i == 1 else 0.075, mat_gold)
    add_smooth_sphere("Lunar7th", (1.65, 0.0, 2.35), 0.17, make_emissive_mat("MoonOrb", (0.98, 0.95, 0.88), strength=6.2))

    strokes = [
        {"pts": [(-2.75, -1.25, 0.02), (0.0, 0.0, 0.15), (2.75, 1.25, 0.02)], "color": (0.96, 0.50, 0.44, 0.96), "radius": 0.030},
        {"pts": [(-2.15, 1.95, 0.02), (0.0, 0.0, 0.15), (2.15, -1.95, 0.02)], "color": (0.96, 0.50, 0.44, 0.96), "radius": 0.030},
        {"pts": circle_pts(2.55, z=0.03, n=72), "color": (0.94, 0.78, 0.42, 0.88), "cyclic": True, "radius": 0.018},
        {"pts": [(math.cos(i * 0.45) * (0.12 + i * 0.012), math.sin(i * 0.45) * (0.12 + i * 0.012), 0.75 + i * 0.10) for i in range(18)], "color": (0.54, 0.92, 0.88, 0.92), "radius": 0.020},
        {"pts": [delphinus[0], delphinus[1], delphinus[2], delphinus[3], delphinus[4], delphinus[0]], "color": (0.96, 0.82, 0.46, 0.95), "radius": 0.018},
        {"pts": [(math.cos(math.radians(a)) * 2.15, 0.0, 1.05 + math.sin(math.radians(a)) * 1.95) for a in range(15, 166, 5)], "color": (0.94, 0.86, 0.78, 0.82), "radius": 0.016},
    ]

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

    # Create GP LineArt AFTER camera is active in scene so LineArt always binds cleanly
    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_DelphiFaults", strokes, start_frame=6, build_frames=78)

    ep = OUT_ROOT / "episodes/32-temple-of-delphi-oracle-stars"
    render_seq_to_mp4(scene, Path("/tmp/tmp_gp32"), ep / "blender/ep32_gp_delphi_faults_stars.mp4", ep / "qa/ep32_gp_delphi_qa.png")


# ==============================================================================
# EP 34 — ASTRAEA / VIRGO: GOLDEN BALANCE SCALES + BLAZING SPICA & VIRGO
# ==============================================================================
def build_ep34():
    scene = clear_scene(frames=120, world_col=(0.040, 0.024, 0.044), world_str=0.88)
    add_sun_light(scene, (5.0, -6.5, 8.0), (0, 0, 1.4), energy=3.4, color=(1.0, 0.90, 0.82))

    mat_rose_disc = make_cel_watercolor_mat("RoseDisc", (0.58, 0.40, 0.44), (0.76, 0.58, 0.61), (0.89, 0.75, 0.77))
    mat_gold = make_emissive_mat("GoldStar", (0.98, 0.80, 0.36), strength=5.8)
    mat_spica = make_emissive_mat("SpicaBlue", (0.62, 0.88, 1.0), strength=7.2)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.85, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_rose_disc)

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.08, depth=2.15, location=(0, 0, 1.07))
    bpy.context.active_object.data.materials.append(make_cel_watercolor_mat("BrassPillar", (0.55, 0.40, 0.16), (0.80, 0.63, 0.28), (0.96, 0.83, 0.46)))

    spica = (-0.95, 0.0, 2.75)
    virgo_pts = [(-1.65, 0.0, 3.15), spica, (-0.15, 0.0, 2.95), (0.45, 0.0, 3.45), (-0.65, 0.0, 3.55)]
    libra_pts = [(0.95, 0.0, 2.65), (1.62, 0.0, 2.88), (1.42, 0.0, 2.18)]
    add_smooth_sphere("Spica", spica, 0.16, mat_spica)
    for i, p in enumerate(virgo_pts):
        if p != spica:
            add_smooth_sphere(f"Virgo_{i}", p, 0.085, mat_gold)
    for i, p in enumerate(libra_pts):
        add_smooth_sphere(f"Libra_{i}", p, 0.09, mat_gold)

    strokes = [
        {"pts": [(-1.35, 0.0, 2.02), (1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.98), "radius": 0.026},
        {"pts": [(-1.35, 0.0, 2.02), (-1.70, 0.0, 1.18), (-1.00, 0.0, 1.18), (-1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.92), "radius": 0.017},
        {"pts": [(1.35, 0.0, 2.02), (1.00, 0.0, 1.18), (1.70, 0.0, 1.18), (1.35, 0.0, 2.02)], "color": (0.98, 0.82, 0.40, 0.92), "radius": 0.017},
        {"pts": [virgo_pts[0], virgo_pts[1], virgo_pts[2], virgo_pts[3], virgo_pts[4], virgo_pts[2]], "color": (0.72, 0.92, 1.0, 0.92), "radius": 0.017},
        {"pts": [libra_pts[0], libra_pts[1], libra_pts[2], libra_pts[0]], "color": (0.98, 0.82, 0.42, 0.92), "radius": 0.018},
        {"pts": circle_pts(2.40, z=0.02, n=72), "color": (0.96, 0.80, 0.42, 0.85), "cyclic": True, "radius": 0.018},
    ]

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

    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_AstraeaVirgo", strokes, start_frame=6, build_frames=75)

    ep = OUT_ROOT / "episodes/34-astraea-virgo-goddess-journey"
    render_seq_to_mp4(scene, Path("/tmp/tmp_gp34"), ep / "blender/ep34_gp_astraea_virgo_scales.mp4", ep / "qa/ep34_gp_astraea_qa.png")


# ==============================================================================
# EP 35 — LUNAR BIOLOGICAL CLOCK: 29.5-DAY MOON CYCLE & LIVING EARTH TIDE WAVE
# ==============================================================================
def build_ep35():
    scene = clear_scene(frames=120, world_col=(0.018, 0.036, 0.068), world_str=0.88)
    add_sun_light(scene, (5.0, -6.5, 8.5), (0, 0, 0.8), energy=3.3, color=(0.92, 0.95, 1.0))

    mat_ocean = make_cel_watercolor_mat("OceanSlate", (0.24, 0.39, 0.49), (0.38, 0.56, 0.67), (0.58, 0.74, 0.84))
    mat_earth = make_cel_watercolor_mat("EarthBlue", (0.18, 0.38, 0.56), (0.30, 0.56, 0.74), (0.50, 0.75, 0.89))
    mat_moon = make_emissive_mat("SilverMoon", (0.94, 0.97, 1.0), strength=6.6)
    mat_coral = make_emissive_mat("CoralPulse", (0.98, 0.62, 0.54), strength=5.4)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.95, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_ocean)

    add_smooth_sphere("EarthCenter", (0, 0, 1.45), 0.54, mat_earth)
    moon = add_smooth_sphere("MoonOrb", (0, 0, 2.95), 0.24, mat_moon)
    for f, deg in [(1, 20), (120, 145)]:
        rad = math.radians(deg)
        moon.location = Vector((math.cos(rad) * 1.95, 0.0, 1.45 + math.sin(rad) * 1.65))
        moon.keyframe_insert("location", frame=f)

    for i in range(8):
        a = 2 * math.pi * i / 8.0
        add_smooth_sphere(f"Phase_{i}", (math.cos(a) * 2.15, math.sin(a) * 2.15, 0.14), 0.11 if i in (0, 4) else 0.075, mat_coral if i == 4 else mat_moon)

    strokes = [
        {"pts": circle_pts(2.15, z=0.03, n=72), "color": (0.88, 0.94, 1.0, 0.90), "cyclic": True, "radius": 0.020},
        {"pts": circle_pts(1.32, z=0.03, n=64), "color": (0.98, 0.64, 0.56, 0.85), "cyclic": True, "radius": 0.016},
        {"pts": [(math.cos(2 * math.pi * i / 72) * 1.95, 0.0, 1.45 + math.sin(2 * math.pi * i / 72) * 1.65) for i in range(72)], "color": (0.96, 0.84, 0.48, 0.90), "cyclic": True, "radius": 0.018},
        {"pts": [(math.cos(2 * math.pi * i / 64) * (0.85 + 0.18 * math.cos(2 * (2 * math.pi * i / 64))), 0.0, 1.45 + math.sin(2 * math.pi * i / 64) * (0.85 + 0.18 * math.cos(2 * (2 * math.pi * i / 64)))) for i in range(64)], "color": (0.56, 0.90, 0.96, 0.92), "cyclic": True, "radius": 0.019},
    ]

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

    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_LunarClock", strokes, start_frame=6, build_frames=74)

    ep = OUT_ROOT / "episodes/35-lunar-effect-oceans-science-cant-explain"
    render_seq_to_mp4(scene, Path("/tmp/tmp_gp35"), ep / "blender/ep35_gp_lunar_bio_clock.mp4", ep / "qa/ep35_gp_lunar_qa.png")


# ==============================================================================
# EP 37 — YOGA, ZEN & QI: 12 SURYA SOLAR STATIONS × 24 DAOIST SOLAR TERMS WHEEL
# ==============================================================================
def build_ep37():
    scene = clear_scene(frames=120, world_col=(0.018, 0.042, 0.040), world_str=0.88)
    add_sun_light(scene, (5.5, -6.0, 8.5), (0, 0, 0.6), energy=3.4, color=(1.0, 0.92, 0.78))

    mat_sage = make_cel_watercolor_mat("SageDisc", (0.34, 0.48, 0.42), (0.50, 0.66, 0.59), (0.68, 0.81, 0.74))
    mat_sun = make_emissive_mat("SuryaSun", (1.0, 0.84, 0.36), strength=6.6)
    mat_jade = make_emissive_mat("QiPearl", (0.64, 0.95, 0.82), strength=5.0)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.95, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_sage)

    add_smooth_sphere("SuryaCore", (0, 0, 0.28), 0.36, mat_sun)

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

    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_SuryaQiWheel", strokes, start_frame=6, build_frames=78)

    ep = OUT_ROOT / "episodes/37-yoga-zen-chi-cosmic-rhythm"
    render_seq_to_mp4(scene, Path("/tmp/tmp_gp37"), ep / "blender/ep37_gp_surya_24_solar_terms.mp4", ep / "qa/ep37_gp_surya_qa.png")


# ==============================================================================
# EP 38 — 11.07-YEAR SOLAR DYNAMO: VENUS, EARTH & JUPITER TIDAL ALIGNMENT
# ==============================================================================
def build_ep38():
    scene = clear_scene(frames=120, world_col=(0.020, 0.026, 0.048), world_str=0.88)
    add_sun_light(scene, (5.5, -6.5, 8.5), (0, 0, 1.0), energy=3.4, color=(1.0, 0.90, 0.72))

    mat_archival = make_cel_watercolor_mat("ArchivalBase", (0.28, 0.27, 0.25), (0.42, 0.40, 0.37), (0.58, 0.55, 0.51))
    mat_sun = make_emissive_mat("SolarCore", (1.0, 0.76, 0.28), strength=7.5)
    mat_venus = make_emissive_mat("VenusOrb", (0.98, 0.88, 0.64), strength=5.5)
    mat_earth = make_emissive_mat("EarthOrb", (0.48, 0.82, 0.98), strength=5.5)
    mat_jup = make_emissive_mat("JupiterOrb", (0.96, 0.62, 0.42), strength=5.8)

    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.05, depth=0.18, location=(0, 0, -0.09))
    bpy.context.active_object.data.materials.append(mat_archival)

    add_smooth_sphere("SunCore", (-1.10, 0.0, 1.45), 0.56, mat_sun)
    v_orb = add_smooth_sphere("Venus", (-0.05, 0.0, 1.45), 0.13, mat_venus)
    e_orb = add_smooth_sphere("Earth", (0.72, 0.0, 1.45), 0.15, mat_earth)
    j_orb = add_smooth_sphere("Jupiter", (1.82, 0.0, 1.45), 0.26, mat_jup)

    for f, off_v, off_e, off_j in [(1, 0.38, -0.28, 0.22), (65, 0.0, 0.0, 0.0), (120, -0.14, 0.10, -0.06)]:
        v_orb.location = Vector((-0.05, off_v, 1.45))
        e_orb.location = Vector((0.72, off_e, 1.45))
        j_orb.location = Vector((1.82, off_j, 1.45))
        for o in (v_orb, e_orb, j_orb):
            o.keyframe_insert("location", frame=f)

    strokes = [
        {"pts": [(-1.10, 0.0, 1.45), (2.25, 0.0, 1.45)], "color": (0.98, 0.82, 0.40, 0.96), "radius": 0.024},
        {"pts": circle_pts(1.05, z=0.04, n=64, center=(-1.10, 0)), "color": (0.96, 0.86, 0.62, 0.78), "cyclic": True, "radius": 0.015},
        {"pts": circle_pts(1.82, z=0.04, n=64, center=(-1.10, 0)), "color": (0.50, 0.84, 0.98, 0.80), "cyclic": True, "radius": 0.015},
        {"pts": circle_pts(2.92, z=0.04, n=72, center=(-1.10, 0)), "color": (0.96, 0.62, 0.44, 0.85), "cyclic": True, "radius": 0.016},
        {"pts": [(-1.10 + math.cos(t) * 0.95, 0.0, 1.45 + math.sin(t) * 1.18) for t in [i * 2 * math.pi / 48 for i in range(48)]], "color": (0.98, 0.56, 0.36, 0.88), "cyclic": True, "radius": 0.017},
        {"pts": [(-1.10 + math.cos(t) * 1.25, 0.0, 1.45 + math.sin(t) * 0.82) for t in [i * 2 * math.pi / 48 for i in range(48)]], "color": (0.98, 0.78, 0.38, 0.82), "cyclic": True, "radius": 0.015},
    ]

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

    add_scene_lineart_gp(scene, radius=0.010)
    add_sketched_blueprint_gp(scene, "GP_SolarDynamo", strokes, start_frame=6, build_frames=72)

    ep = OUT_ROOT / "episodes/38-planetary-alignment-solar-storms-mystery"
    render_seq_to_mp4(scene, Path("/tmp/tmp_gp38"), ep / "blender/ep38_gp_solar_dynamo_11yr.mp4", ep / "qa/ep38_gp_solar_qa.png")


def main():
    global OUT_ROOT, RENDER_ENGINE, RENDER_SAMPLES, TEST_FRAME
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    ap.add_argument("--out-root", default="/content/out_gp6")
    ap.add_argument("--engine", default="CYCLES", choices=["CYCLES", "BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"])
    ap.add_argument("--samples", type=int, default=16)
    ap.add_argument("--test-frame", type=int, default=None)
    args = ap.parse_args(argv)

    OUT_ROOT = Path(args.out_root)
    RENDER_ENGINE = args.engine
    RENDER_SAMPLES = args.samples
    TEST_FRAME = args.test_frame

    builders = {
        "ep32": build_ep32,
        "ep34": build_ep34,
        "ep35": build_ep35,
        "ep37": build_ep37,
        "ep38": build_ep38,
    }
    targets = list(builders.keys()) if args.only == "all" else [t.strip() for t in args.only.split(",") if t.strip()]
    for k in targets:
        print(f"=== BATCH 6 BLENDER 4.5.17 GP ({RENDER_ENGINE}, {RENDER_SAMPLES} spp): {k.upper()} ===", flush=True)
        builders[k]()


if __name__ == "__main__":
    main()
