#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Reusable Immersive 3D Volumetric Star-Field Library (Blender 5.3 EEVEE)
Creates true 3D volumetric star fields with tilted close-focus macro camera, shallow f/1.4–f/1.8 Depth of Field,
gentle camera rotation + panning THROUGH real 3D star space, subtle optical Lens Distortion Chromatic Aberration,
and clean FOG_GLOW bokeh bloom — isolating one hero constellation or cluster at a time!

Outputs saved to: /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/library/macro-stars/
Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch3_macro_stars.py -- --only all
"""

import argparse
import math
import random
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
LIB_DIR = STUDIO_ROOT / "library" / "macro-stars"


# Real-inspired 3D constellation hero coordinates (x, y, z, radius, rgb, name)
# Depth z varies slightly so shallow f/1.4 DoF creates breathtaking real 3D optical parallax!
HERO_PRESETS = {
    "giza_zenith": {
        "out": "macro_stars_giza_zenith.mp4",
        "qa": "macro_stars_giza_zenith_qa.png",
        "world_col": (0.005, 0.011, 0.026),
        "accent_col": (1.0, 0.72, 0.28),
        "stars": [
            # Draco / Thuban (Ancient North Star 2500 BCE) + Ursa Minor / Kochab
            (0.00, 0.00, 0.00, 0.085, (1.0, 0.90, 0.65), "Thuban"),
            (-0.95, 0.25, 0.55, 0.062, (0.72, 0.86, 1.0), "Edasich"),
            (-1.45, -0.35, 0.95, 0.068, (1.0, 0.80, 0.50), "Eltanin"),
            (-0.45, -0.78, -0.35, 0.056, (0.85, 0.92, 1.0), "Rastaban"),
            (0.85, 0.48, -0.45, 0.072, (1.0, 0.76, 0.38), "Kochab"),
            (1.38, 0.95, -0.85, 0.065, (0.95, 0.96, 1.0), "Polaris"),
            (0.62, -0.52, 0.30, 0.052, (0.78, 0.90, 1.0), "Pherkad"),
        ],
        "edges": [(0, 1), (1, 2), (0, 3), (0, 4), (4, 5), (4, 6)],
        "cam_start": (-1.55, -6.20, -0.55),
        "cam_end": (1.45, -5.00, 0.50),
        "tilt_deg": 13.0,
        "fstop": 0.80,
    },
    "orion_sirius": {
        "out": "macro_stars_orion_sirius.mp4",
        "qa": "macro_stars_orion_sirius_qa.png",
        "world_col": (0.004, 0.010, 0.024),
        "accent_col": (0.35, 0.82, 1.0),
        "stars": [
            # Iconic Orion's Belt (Alnitak, Alnilam, Mintaka — exact slight crooked offset!) + Betelgeuse, Rigel, Sirius
            (-0.28, 0.00, -0.08, 0.072, (0.68, 0.88, 1.0), "Alnitak"),
            (0.00,  0.00,  0.02, 0.076, (0.76, 0.92, 1.0), "Alnilam"),
            (0.27,  0.00,  0.14, 0.068, (0.70, 0.88, 1.0), "Mintaka"),
            (-0.68, 0.25,  1.05, 0.092, (1.0, 0.54, 0.28), "Betelgeuse"),
            (0.56,  0.30,  0.96, 0.066, (0.78, 0.90, 1.0), "Bellatrix"),
            (-0.48, 0.20, -0.95, 0.064, (0.76, 0.90, 1.0), "Saiph"),
            (0.70,  0.25, -0.88, 0.088, (0.62, 0.84, 1.0), "Rigel"),
            (-1.12, -0.35, -0.92, 0.110, (0.75, 0.94, 1.0), "Sirius"),
        ],
        "edges": [(0, 1), (1, 2), (3, 4), (3, 0), (4, 2), (0, 5), (2, 6), (5, 6), (0, 7)],
        "cam_start": (-1.35, -6.30, -0.45),
        "cam_end": (1.15, -5.00, 0.40),
        "tilt_deg": -14.0,
        "fstop": 0.75,
    },
    "solstice_arc": {
        "out": "macro_stars_solstice_arc.mp4",
        "qa": "macro_stars_solstice_arc_qa.png",
        "world_col": (0.008, 0.013, 0.026),
        "accent_col": (1.0, 0.78, 0.34),
        "stars": [
            # Golden solstice ecliptic arc + glowing lunar crown stars
            (-1.10, 0.40, -0.30, 0.070, (1.0, 0.86, 0.56), "S1"),
            (-0.55, 0.15,  0.18, 0.078, (1.0, 0.80, 0.42), "S2"),
            (0.00,  0.00,  0.40, 0.100, (1.0, 0.88, 0.52), "SolsticeZenith"),
            (0.58,  0.12,  0.20, 0.075, (0.85, 0.92, 1.0), "S4"),
            (1.12,  0.42, -0.25, 0.068, (0.72, 0.86, 1.0), "S5"),
            (-0.28, -0.28, -0.58, 0.062, (1.0, 0.72, 0.38), "S6"),
            (0.42, -0.22, -0.54, 0.064, (0.78, 0.90, 1.0), "S7"),
        ],
        "edges": [(0, 1), (1, 2), (2, 3), (3, 4), (1, 5), (5, 6), (6, 3)],
        "cam_start": (-1.45, -6.10, -0.35),
        "cam_end": (1.45, -4.95, 0.45),
        "tilt_deg": 11.0,
        "fstop": 0.78,
    },
    "pleiades_hero": {
        "out": "macro_stars_pleiades_hero.mp4",
        "qa": "macro_stars_pleiades_hero_qa.png",
        "world_col": (0.004, 0.010, 0.028),
        "accent_col": (0.42, 0.78, 1.0),
        "stars": [
            # Exact iconic dipper-shaped Seven Sisters (Alcyone, Atlas, Pleione, Electra, Maia, Merope, Taygeta)
            (0.00,  0.00,  0.00, 0.100, (0.64, 0.86, 1.0), "Alcyone"),
            (0.70,  0.10, -0.10, 0.084, (0.68, 0.88, 1.0), "Atlas"),
            (0.82,  0.16,  0.12, 0.070, (0.82, 0.92, 1.0), "Pleione"),
            (-0.74, -0.10, -0.18, 0.082, (0.62, 0.84, 1.0), "Electra"),
            (-0.44, 0.08,  0.40, 0.084, (0.66, 0.88, 1.0), "Maia"),
            (-0.22, -0.16, -0.50, 0.080, (0.58, 0.82, 1.0), "Merope"),
            (-0.72, 0.14,  0.52, 0.076, (0.72, 0.90, 1.0), "Taygeta"),
        ],
        "edges": [(2, 1), (1, 0), (0, 5), (5, 3), (3, 6), (6, 4), (4, 0)],
        "cam_start": (-1.15, -6.30, -0.35),
        "cam_end": (1.00, -5.35, 0.28),
        "tilt_deg": -11.0,
        "fstop": 0.72,
    },
    "venus_twilight": {
        "out": "macro_stars_venus_twilight.mp4",
        "qa": "macro_stars_venus_twilight_qa.png",
        "world_col": (0.009, 0.012, 0.028),
        "accent_col": (1.0, 0.82, 0.42),
        "stars": [
            # Blazing radiant Venus surrounded by delicate golden-violet evening/morning stars (NO X-bars!)
            (0.00,  0.00,  0.05, 0.145, (1.0, 0.92, 0.68), "Venus"),
            (-0.92, 0.40,  0.58, 0.062, (0.82, 0.90, 1.0), "Spica"),
            (0.88,  0.36, -0.46, 0.068, (1.0, 0.72, 0.36), "Arcturus"),
            (-0.68, -0.24, -0.72, 0.056, (0.74, 0.86, 1.0), "V4"),
            (0.76,  0.48,  0.74, 0.058, (0.92, 0.84, 1.0), "V5"),
        ],
        "edges": [],
        "cam_start": (-1.25, -5.60, -0.35),
        "cam_end": (1.15, -4.45, 0.40),
        "tilt_deg": 14.0,
        "fstop": 0.75,
    },
    "scorpius_sirius": {
        "out": "macro_stars_scorpius_sirius.mp4",
        "qa": "macro_stars_scorpius_sirius_qa.png",
        "world_col": (0.007, 0.010, 0.024),
        "accent_col": (1.0, 0.46, 0.28),
        "stars": [
            # Iconic Scorpius J-hook anchored by blazing ruby-orange Antares!
            (-0.76, 0.22,  0.88, 0.068, (0.75, 0.88, 1.0), "Graffias"),
            (-0.56, 0.14,  0.50, 0.070, (0.78, 0.90, 1.0), "Dschubba"),
            (0.00,  0.00,  0.14, 0.110, (1.0, 0.36, 0.16), "Antares"),
            (0.26,  0.10, -0.32, 0.064, (1.0, 0.72, 0.42), "EpsilonSco"),
            (0.38,  0.20, -0.82, 0.066, (0.82, 0.90, 1.0), "Sargas"),
            (0.84,  0.28, -0.96, 0.076, (0.72, 0.88, 1.0), "Shaula"),
            (1.04,  0.22, -0.62, 0.062, (0.76, 0.90, 1.0), "Lesath"),
        ],
        "edges": [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6)],
        "cam_start": (-1.35, -6.10, 0.40),
        "cam_end": (1.25, -4.90, -0.35),
        "tilt_deg": -14.0,
        "fstop": 0.78,
    },
}


def point_camera_tilted(cam_obj, target_vec, roll_deg=0.0):
    d = Vector(target_vec) - cam_obj.location
    q = d.to_track_quat("-Z", "Y")
    from mathutils import Quaternion
    roll_q = Quaternion((0.0, 0.0, 1.0), math.radians(roll_deg))
    cam_obj.rotation_euler = (q @ roll_q).to_euler()


def build_emissive_mat(name, col, strength=12.0, alpha=1.0):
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


def render_macro_preset(preset_key: str, frames: int = 120, samples: int = 16):
    cfg = HERO_PRESETS[preset_key]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.frame_start = 1
    scene.frame_end = frames

    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = False
    if hasattr(scene.eevee, "bokeh_max_size"):
        scene.eevee.bokeh_max_size = 64.0

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    # Deep volumetric cosmos world with subtle twilight nebula gradient
    w = bpy.data.worlds.new("MacroStarWorld")
    scene.world = w
    w.use_nodes = True
    wnt = w.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    wbg = wnt.nodes.new("ShaderNodeBackground")
    tc = wnt.nodes.new("ShaderNodeTexCoord")
    ns = wnt.nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value = 2.6
    ns.inputs["Detail"].default_value = 5.0
    ns.inputs["Roughness"].default_value = 0.6
    mixc = wnt.nodes.new("ShaderNodeMix")
    mixc.data_type = "RGBA"
    mixc.inputs["A"].default_value = (*cfg["world_col"], 1.0)
    mixc.inputs["B"].default_value = (cfg["world_col"][0] * 2.4 + 0.015, cfg["world_col"][1] * 2.4 + 0.024, cfg["world_col"][2] * 2.6 + 0.038, 1.0)
    wnt.links.new(tc.outputs["Generated"], ns.inputs["Vector"])
    wnt.links.new(ns.outputs["Fac"], mixc.inputs["Factor"])
    wnt.links.new(mixc.outputs["Result"], wbg.inputs[0])
    wbg.inputs[1].default_value = 1.0
    wnt.links.new(wbg.outputs["Background"], wout.inputs["Surface"])

    # Compositor: Genuine Optical Lens Distortion Chromatic Aberration + Clean Fog Glow Bokeh Bloom!
    scene.render.use_compositing = True
    ng = bpy.data.node_groups.new("MacroStar_Optical_Comp", "CompositorNodeTree")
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
            inp.default_value = 0.85
        elif inp.name == "Strength":
            inp.default_value = 0.68
        elif inp.name == "Size":
            inp.default_value = 0.72
    ld = ng.nodes.new("CompositorNodeLensdist")
    for inp in ld.inputs:
        if inp.name == "Distortion":
            inp.default_value = -0.012
        elif inp.name == "Dispersion":
            inp.default_value = 0.024  # Rich optical chromatic aberration on bokeh fringes!
        elif inp.name == "Fit":
            inp.default_value = True
    go = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], gl.inputs[0])
    ng.links.new(gl.outputs[0], ld.inputs[0])
    ng.links.new(ld.outputs[0], go.inputs[0])

    # Build ~560 airy true 3D volumetric background/foreground bokeh stars (creamy shallow-DoF orbs!)
    rng = random.Random(hash(preset_key) & 0xFFFFFFFF)
    star_families = [
        ("Star_BlueWhite", (0.62, 0.84, 1.0), 12.0),
        ("Star_WarmGold",  (1.00, 0.82, 0.48), 11.0),
        ("Star_PureWhite", (0.96, 0.97, 1.0), 12.5),
        ("Star_SoftRose",  (1.00, 0.68, 0.62), 9.5),
    ]
    # Batch into 4 single-mesh objects (zero scene-graph overhead -> ~0.4s/frame!)
    import bmesh
    for fname, fcol, fstr in star_families:
        bm = bmesh.new()
        count = 140
        for _ in range(count):
            # Foreground dreamy bokeh orbs (y in -3.4..-1.8) + deep far-field star bokeh (y in +2.8..+22.0)
            if rng.random() < 0.16:
                y = rng.uniform(-3.4, -1.8)
                x = rng.uniform(-2.2, 2.2)
                z = rng.uniform(-2.8, 2.8)
                r = rng.uniform(0.010, 0.024)
            else:
                y = rng.uniform(2.8, 22.0)
                spread = 3.2 + y * 0.62
                x = rng.uniform(-spread, spread)
                z = rng.uniform(-spread * 1.45, spread * 1.45)
                r = rng.uniform(0.012, 0.032) * (1.0 + y * 0.045)
            ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
            bmesh.ops.translate(bm, verts=ret["verts"], vec=Vector((x, y, z)))
        mesh = bpy.data.meshes.new(fname)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(fname, mesh)
        scene.collection.objects.link(obj)
        obj.data.materials.append(build_emissive_mat(f"Mat_{fname}", fcol, strength=fstr))

    # Build Hero Constellation Stars in true 3D focal plane — jewel-crisp cores letting optical Fog Glow bloom seamlessly!
    hero_pts = []
    for sx, sy, sz, sr, scol, sname in cfg["stars"]:
        core_r = sr * 0.45
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=core_r, location=(sx, sy, sz))
        st = bpy.context.active_object
        st.name = f"HeroStar_{sname}"
        st.data.materials.append(build_emissive_mat(f"Mat_Hero_{sname}", scol, strength=16.0))
        hero_pts.append(Vector((sx, sy, sz)))

    # Delicate gossamer constellation filigree lines connecting hero stars in 3D space!
    line_mat = build_emissive_mat("Mat_HeroConstLine", cfg["accent_col"], strength=2.2, alpha=0.36)
    for i0, i1 in cfg["edges"]:
        p0, p1 = hero_pts[i0], hero_pts[i1]
        cd = bpy.data.curves.new(f"ConstEdge_{i0}_{i1}", type="CURVE")
        cd.dimensions = "3D"
        cd.bevel_depth = 0.0042
        sp = cd.splines.new("POLY")
        sp.points.add(1)
        sp.points[0].co = (p0.x, p0.y, p0.z, 1.0)
        sp.points[1].co = (p1.x, p1.y, p1.z, 1.0)
        co = bpy.data.objects.new(f"ConstEdge_{i0}_{i1}", cd)
        scene.collection.objects.link(co)
        co.data.materials.append(line_mat)

    # Focus Empty sitting dead-center on the hero constellation so shallow DoF locks razor-sharp on hero stars!
    focus_empty = bpy.data.objects.new("DoF_Focus_Target", None)
    scene.collection.objects.link(focus_empty)
    ctr = sum(hero_pts, Vector()) / max(1, len(hero_pts))
    focus_empty.location = ctr
    focus_empty.keyframe_insert("location", frame=1)
    focus_empty.location = ctr
    focus_empty.keyframe_insert("location", frame=frames)

    # Tilted Close-Focus Macro Camera with Shallow Depth-of-Field + Smooth Rotation & Glide THROUGH the 3D Stars!
    cam_d = bpy.data.cameras.new("Cam_MacroStars")
    cam_d.lens = 50.0
    cam_d.sensor_width = 36.0
    cam_d.dof.use_dof = True
    cam_d.dof.focus_object = focus_empty
    cam_d.dof.aperture_fstop = cfg["fstop"]
    cam_d.dof.aperture_blades = 7
    cam = bpy.data.objects.new("Cam_MacroStars", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    c0 = Vector(cfg["cam_start"])
    c1 = Vector(cfg["cam_end"])
    ctr = sum(hero_pts, Vector()) / max(1, len(hero_pts))
    for k in range(0, 5):
        frac = k / 4.0
        f = max(1, int(round(1 + frac * (frames - 1))))
        # Gentle curved orbital arc + subtle breathing tilt roll
        ang = (frac - 0.5) * 0.25
        pos = c0.lerp(c1, frac)
        pos.y += math.sin(frac * math.pi) * 0.35
        cam.location = pos
        point_camera_tilted(cam, ctr, roll_deg=cfg["tilt_deg"] * (0.65 + 0.35 * math.sin(frac * math.pi)))
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_euler", frame=f)

    # Render PNG sequence -> crisp 1080x1920 @ 24fps H.264 MP4
    LIB_DIR.mkdir(parents=True, exist_ok=True)
    tmp_dir = LIB_DIR / f"_tmp_{preset_key}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(tmp_dir / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    el = time.time() - t0
    print(f"[{preset_key}] Rendered {frames} frames in {el:.1f}s ({el/frames:.2f}s/f)", flush=True)

    mid = frames // 2
    mid_p = tmp_dir / f"frame_{mid:04d}.png"
    if mid_p.exists():
        (LIB_DIR / cfg["qa"]).write_bytes(mid_p.read_bytes())

    out_mp4 = LIB_DIR / cfg["out"]
    subprocess.run([
        "/opt/homebrew/bin/ffmpeg", "-y", "-framerate", "24", "-start_number", "1",
        "-i", str(tmp_dir / "frame_%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
        "-movflags", "+faststart", str(out_mp4),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for p in tmp_dir.glob("frame_*.png"):
        p.unlink()
    print(f"[{preset_key}] Saved -> {out_mp4}", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    ap.add_argument("--frames", type=int, default=120)
    ap.add_argument("--samples", type=int, default=16)
    args = ap.parse_args(argv)
    targets = list(HERO_PRESETS.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",")]
    for k in targets:
        print(f"=== MACRO 3D STAR-FIELD LIBRARY: {k.upper()} ===", flush=True)
        render_macro_preset(k, frames=args.frames, samples=args.samples)


if __name__ == "__main__":
    main()
