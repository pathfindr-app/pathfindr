"""
Pathfindr Celestial Story Studio — Episode 05: Tycho Brahe & Uraniborg
Precision 3D Mural Quadrant + Real Cassiopeia 1572 Supernova & Sculpted Planets
(Blender 5.3 EEVEE, 1080x1920, 24fps, AgX)

Outputs under /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/05-tycho-brahe-uraniborg/:
  - video-clips/beat03_tycho_quadrant.mp4     (8.0s / 192f) + qa/beat03_tycho_quadrant_contact_sheet.png
  - video-clips/beat04_supernova_planets.mp4  (7.0s / 168f) + qa/beat04_supernova_planets_contact_sheet.png

CLI args (after `--`):
  --preview-only
  --clips beat03 beat04
  --samples 18
"""

import argparse
import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/tools")
from eevee_studio_lib import (
    reset_scene, get_or_create_collection, link_obj, make_mesh,
    aim_camera, build_sunlit_world, build_sunlit_lights,
    make_parchment_mat, make_champagne_brass_mat, make_enamel_mat,
    make_espresso_ink_mat, make_emission_mat, create_beveled_ring,
    create_tube_polylines_mesh, create_star_points_mesh,
    hex_to_linear, smootherstep, ease_out_cubic, lerp, render_clip,
)

EP_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/05-tycho-brahe-uraniborg"
OUT_DIR = os.path.join(EP_DIR, "video-clips")
QA_DIR = os.path.join(EP_DIR, "qa")
HYG_JSON = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/data/maui_night_2026_12_13_full.json"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


# ===========================================================================
# BEAT 03: TYCHO BRAHE'S GRAND 90° MURAL QUADRANT
# ===========================================================================
def create_quadrant_arc(name, r_in, r_out, depth, mat, col, segs=90, ang_start=0.0, ang_end=-math.pi * 0.5, y_front=0.0):
    """Build a crisp beveled 90-degree quadrant limb in XZ plane extruded along -Y/+Y around y_front."""
    bm = bmesh.new()
    hy = depth * 0.5
    b = min(0.014, depth * 0.22, (r_out - r_in) * 0.15)

    # Cross-section in (r, y)
    prof = [
        (r_in + b,  y_front + hy),
        (r_out - b, y_front + hy),
        (r_out,     y_front + hy - b),
        (r_out,     y_front - hy + b),
        (r_out - b, y_front - hy),
        (r_in + b,  y_front - hy),
        (r_in,      y_front - hy + b),
        (r_in,      y_front + hy - b),
    ]
    np = len(prof)
    rings = []
    for s in range(segs + 1):
        a = lerp(ang_start, ang_end, s / segs)
        ca, sa = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * ca, y, r * sa)) for (r, y) in prof])

    for s in range(segs):
        r0, r1 = rings[s], rings[s + 1]
        for k in range(np):
            k2 = (k + 1) % np
            bm.faces.new((r0[k], r0[k2], r1[k2], r1[k]))

    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=30.0)


def build_pinnule(name, r_limb, mat_brass, mat_coral, mat_espresso, col):
    """Build a sliding brass sighting pinnule riding cleanly on the 90-degree quadrant arc."""
    pivot = bpy.data.objects.new(name, None)
    link_obj(pivot, col)

    bm_body = bmesh.new()
    # Main saddle housing clamping over limb at radius r_limb along +X in local space
    bmesh.ops.create_cube(
        bm_body, size=1.0,
        matrix=Matrix.Translation((r_limb, -0.09, 0.0)) @ Matrix.Diagonal((0.44, 0.19, 0.16, 1.0))
    )
    # Sighting vane plate protruding outward with twin slit bars
    bmesh.ops.create_cube(
        bm_body, size=1.0,
        matrix=Matrix.Translation((r_limb + 0.28, -0.11, 0.0)) @ Matrix.Diagonal((0.18, 0.14, 0.22, 1.0))
    )
    # Index pointer arrow reaching inward to the engraved degree ticks
    bmesh.ops.create_cone(
        bm_body, cap_ends=True, cap_tris=False, segments=4,
        radius1=0.055, radius2=0.008, depth=0.14,
        matrix=Matrix.Translation((r_limb - 0.25, -0.14, 0.0)) @ Matrix.Rotation(-math.pi * 0.5, 4, "Y")
    )
    bmesh.ops.bevel(bm_body, geom=bm_body.edges[:], offset=0.009, segments=1, affect="EDGES")
    o_body = make_mesh(f"{name}_Body", bm_body, mat_brass, col, smooth=True, angle_deg=30.0)
    o_body.parent = pivot

    # Terracotta-coral enamel clamping thumbscrew knob
    bm_knob = bmesh.new()
    bmesh.ops.create_cone(
        bm_knob, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.055, radius2=0.048, depth=0.07,
        matrix=Matrix.Translation((r_limb + 0.04, -0.20, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    )
    o_knob = make_mesh(f"{name}_Knob", bm_knob, mat_coral, col, smooth=True, angle_deg=35.0)
    o_knob.parent = pivot

    # Crisp dark espresso sighting slit accent
    bm_slit = bmesh.new()
    bmesh.ops.create_cube(
        bm_slit, size=1.0,
        matrix=Matrix.Translation((r_limb + 0.28, -0.185, 0.0)) @ Matrix.Diagonal((0.12, 0.012, 0.025, 1.0))
    )
    o_slit = make_mesh(f"{name}_Slit", bm_slit, mat_espresso, col, smooth=False)
    o_slit.parent = pivot

    return pivot


def build_tycho_quadrant_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_quad = get_or_create_collection("Mural_Quadrant")

    build_sunlit_world(scene, top_hex="#FFFDF7", mid_hex="#FAF3E6", bot_hex="#EFE2CC", strength=1.15)
    build_sunlit_lights(col_lights, scale=1.5, sun_energy=4.2, fill_energy=260.0, rim_energy=180.0, key_angles=(38, -22, -40))

    mat_stone = make_parchment_mat("Mat_Uraniborg_Stone", "#F4EBDC", "#E6D8C0", roughness=0.88, bump_strength=0.10)
    mat_mortar = make_parchment_mat("Mat_Stone_Recess", "#E4D4BA", "#D8C5A8", roughness=0.92, bump_strength=0.06)
    mat_brass = make_champagne_brass_mat("Mat_Quadrant_Brass", "#E5C67A", "#C49D4C", metallic=0.94, rough_min=0.19, rough_max=0.29)
    mat_brass_warm = make_champagne_brass_mat("Mat_Quadrant_Brass_Warm", "#D8B362", "#B38A3C", metallic=0.92, rough_min=0.24, rough_max=0.33)
    mat_sage = make_enamel_mat("Mat_Wall_Sage", "#8FB8A6", roughness=0.34, metallic=0.05, coat=0.25)
    mat_coral = make_enamel_mat("Mat_Knob_Coral", "#E68473", roughness=0.25, metallic=0.05, coat=0.40)
    mat_espresso = make_espresso_ink_mat("Mat_Quadrant_Espresso", "#2E2421")
    mat_sky_win = make_enamel_mat("Mat_Window_Sky", "#96A6DC", roughness=0.55, metallic=0.0, coat=0.0)

    # 1. Sunlit Archival Limestone Wall (in XZ plane at y = 0.0, facing -Y toward camera!)
    bm_wall = bmesh.new()
    bmesh.ops.create_cube(
        bm_wall, size=1.0,
        matrix=Matrix.Translation((0.0, 0.35, 2.2)) @ Matrix.Diagonal((12.0, 0.70, 12.0, 1.0))
    )
    make_mesh("Uraniborg_Stone_Wall", bm_wall, mat_stone, col_stage, smooth=False)

    # Subtle ashlar stone block relief strips on the wall
    bm_blocks = bmesh.new()
    for iz in range(-4, 12):
        z_line = iz * 0.72
        bmesh.ops.create_cube(
            bm_blocks, size=1.0,
            matrix=Matrix.Translation((0.0, -0.004, z_line)) @ Matrix.Diagonal((11.5, 0.012, 0.016, 1.0))
        )
        offset_x = 0.65 if (iz % 2 == 0) else 0.0
        for ix in range(-4, 5):
            x_line = ix * 1.35 + offset_x
            bmesh.ops.create_cube(
                bm_blocks, size=1.0,
                matrix=Matrix.Translation((x_line, -0.004, z_line + 0.36)) @ Matrix.Diagonal((0.016, 0.012, 0.72, 1.0))
            )
    make_mesh("Ashlar_Mortar_Lines", bm_blocks, mat_mortar, col_stage, smooth=False)

    # Decorative sage-enamel & brass architectural wainscot border along bottom wall
    bm_plinth = bmesh.new()
    bmesh.ops.create_cube(
        bm_plinth, size=1.0,
        matrix=Matrix.Translation((0.0, -0.06, -1.05)) @ Matrix.Diagonal((12.0, 0.14, 0.22, 1.0))
    )
    make_mesh("Stone_Dado_Rail", bm_plinth, mat_mortar, col_stage, smooth=True, angle_deg=32.0)

    # 2. Quadrant Origin Pivot (upper-left corner of the grand 90° arc!)
    PIVOT = Vector((-1.42, 0.0, 3.65))
    quad_root = bpy.data.objects.new("Quadrant_Root", None)
    quad_root.location = PIVOT
    link_obj(quad_root, col_quad)

    R_OUT = 2.72
    R_IN  = 2.26

    # Main Sweeping 90° Brushed Champagne-Brass Limb (from 0° = +X horizontal down to -90° = -Z vertical!)
    o_limb = create_quadrant_arc(
        "Quadrant_Main_Limb", R_IN, R_OUT, 0.12, mat_brass, col_quad,
        segs=96, ang_start=0.0, ang_end=-math.pi * 0.5, y_front=-0.075
    )
    o_limb.parent = quad_root

    # Recessed Inner Sage-Celadon Enamel Decorative Band + Inner Brass Rim
    o_sage_band = create_quadrant_arc(
        "Quadrant_Sage_Inlay", R_IN - 0.14, R_IN + 0.01, 0.07, mat_sage, col_quad,
        segs=72, ang_start=0.0, ang_end=-math.pi * 0.5, y_front=-0.05
    )
    o_sage_band.parent = quad_root

    o_inner_rim = create_quadrant_arc(
        "Quadrant_Inner_Trim", R_IN - 0.22, R_IN - 0.13, 0.095, mat_brass_warm, col_quad,
        segs=72, ang_start=0.0, ang_end=-math.pi * 0.5, y_front=-0.065
    )
    o_inner_rim.parent = quad_root

    # Radial Structural Bracing Spokes (0°, -30°, -45°, -60°, -90°) + Horizontal & Vertical Wall Anchors
    bm_braces = bmesh.new()
    for deg, w_bar in [(0.0, 0.12), (-30.0, 0.065), (-45.0, 0.085), (-60.0, 0.065), (-90.0, 0.12)]:
        rad = math.radians(deg)
        length = R_IN - 0.14
        mt = (
            Matrix.Rotation(-rad, 4, "Y")
            @ Matrix.Translation((length * 0.5, -0.055, 0.0))
            @ Matrix.Diagonal((length, 0.065, w_bar, 1.0))
        )
        bmesh.ops.create_cube(bm_braces, size=1.0, matrix=mt)
    # Decorative mid-radius stiffening arc
    bmesh.ops.bevel(bm_braces, geom=bm_braces.edges[:], offset=0.008, segments=1, affect="EDGES")
    o_braces = make_mesh("Quadrant_Radial_Braces", bm_braces, mat_brass_warm, col_quad, smooth=True, angle_deg=32.0)
    o_braces.parent = quad_root

    o_mid_arc = create_quadrant_arc(
        "Quadrant_Mid_Arc", 1.18, 1.28, 0.06, mat_brass_warm, col_quad,
        segs=48, ang_start=0.0, ang_end=-math.pi * 0.5, y_front=-0.052
    )
    o_mid_arc.parent = quad_root

    # 3. EXACTLY 90 CRISP ENGRAVED ESPRESSO DEGREE TICKS (0° to 90° inclusive = 91 ticks, 90 intervals!)
    bm_ticks = bmesh.new()
    for deg in range(0, 91):
        rad = -math.radians(deg)
        is_10 = (deg % 10 == 0)
        is_5  = (deg % 5 == 0)
        t_len = 0.22 if is_10 else (0.14 if is_5 else 0.085)
        t_w   = 0.022 if is_10 else (0.014 if is_5 else 0.008)
        r_mid = R_OUT - 0.04 - t_len * 0.5
        mt = (
            Matrix.Rotation(-rad, 4, "Y")
            @ Matrix.Translation((r_mid, -0.138, 0.0))
            @ Matrix.Diagonal((t_len, 0.012, t_w, 1.0))
        )
        bmesh.ops.create_cube(bm_ticks, size=1.0, matrix=mt)

        # Tycho Brahe's famous transversal diagonal graduation dots between 10° ticks
        if deg < 90 and deg % 2 == 0:
            frac = (deg % 10) / 10.0
            r_dot = R_IN + 0.06 + frac * 0.16
            ang_d = -math.radians(deg + 0.5)
            bmesh.ops.create_cube(
                bm_ticks, size=1.0,
                matrix=Matrix.Translation((r_dot * math.cos(ang_d), -0.138, r_dot * math.sin(ang_d)))
                @ Matrix.Diagonal((0.012, 0.010, 0.012, 1.0))
            )
    o_ticks = make_mesh("Quadrant_90_Degree_Ticks", bm_ticks, mat_espresso, col_quad, smooth=False)
    o_ticks.parent = quad_root

    # 4. Upper-Left Observation Window Sighting Aperture + Brass Pivot Cylinder!
    bm_win = bmesh.new()
    bmesh.ops.create_cone(
        bm_win, cap_ends=True, cap_tris=False, segments=36,
        radius1=0.32, radius2=0.32, depth=0.06,
        matrix=Matrix.Translation((0.0, -0.02, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    )
    o_win_sky = make_mesh("Observation_Window_Sky", bm_win, mat_sky_win, col_quad, smooth=True, angle_deg=45.0)
    o_win_sky.parent = quad_root

    o_win_ring = create_beveled_ring("Observation_Window_BrassFrame", 0.26, 0.36, 0.11, mat_brass, col_quad, segs=48, bevel=0.012)
    o_win_ring.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    o_win_ring.location = Vector((0.0, -0.06, 0.0))
    o_win_ring.parent = quad_root

    # Sighting cylinder pin at exact (0, 0, 0) center of arc
    bm_pin = bmesh.new()
    bmesh.ops.create_cone(
        bm_pin, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.055, radius2=0.050, depth=0.26,
        matrix=Matrix.Translation((0.0, -0.11, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    )
    o_pin = make_mesh("Sighting_Pivot_Cylinder", bm_pin, mat_brass, col_quad, smooth=True, angle_deg=32.0)
    o_pin.parent = quad_root

    # 5. Two Sliding Brass Sighting Pinnules (rotate cleanly around local Y of quad_root!)
    pin_a = build_pinnule("Sighting_Pinnule_A", 0.5 * (R_IN + R_OUT), mat_brass, mat_coral, mat_espresso, col_quad)
    pin_a.parent = quad_root

    pin_b = build_pinnule("Sighting_Pinnule_B", 0.5 * (R_IN + R_OUT), mat_brass, mat_coral, mat_espresso, col_quad)
    pin_b.parent = quad_root

    # 6. Delicate Hanging Plumb Line & Turned Brass Plumb Bob (pivots around Y at origin!)
    plumb_pivot = bpy.data.objects.new("Plumb_Bob_Pivot", None)
    plumb_pivot.location = Vector((0.0, -0.18, 0.0))
    plumb_pivot.parent = quad_root
    link_obj(plumb_pivot, col_quad)

    PLUMB_LEN = R_OUT + 0.34
    bm_wire = bmesh.new()
    bmesh.ops.create_cone(
        bm_wire, cap_ends=True, cap_tris=False, segments=12,
        radius1=0.006, radius2=0.006, depth=PLUMB_LEN,
        matrix=Matrix.Translation((0.0, 0.0, -PLUMB_LEN * 0.5))
    )
    o_wire = make_mesh("Plumb_Line", bm_wire, mat_espresso, col_quad, smooth=True, angle_deg=45.0)
    o_wire.parent = plumb_pivot

    bm_bob = bmesh.new()
    # Turned plumb bob teardrop cone + collar
    bmesh.ops.create_cone(
        bm_bob, cap_ends=True, cap_tris=False, segments=28,
        radius1=0.006, radius2=0.088, depth=0.20,
        matrix=Matrix.Translation((0.0, 0.0, -PLUMB_LEN - 0.14))
    )
    bmesh.ops.create_cone(
        bm_bob, cap_ends=True, cap_tris=False, segments=28,
        radius1=0.088, radius2=0.032, depth=0.08,
        matrix=Matrix.Translation((0.0, 0.0, -PLUMB_LEN))
    )
    o_bob = make_mesh("Plumb_Bob_Brass", bm_bob, mat_brass, col_quad, smooth=True, angle_deg=35.0)
    o_bob.parent = plumb_pivot

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, pin_a, pin_b, plumb_pivot, PIVOT


# ===========================================================================
# BEAT 04: 1572 SUPERNOVA IN REAL HYG CASSIOPEIA + SCULPTED 3D PLANETS
# ===========================================================================
def make_banded_planet_mat(name, colors_hex, scale_z=6.0, roughness=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.18

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 1.5, scale_z)
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 2.4
    wave.inputs["Distortion"].default_value = 2.6
    wave.inputs["Detail"].default_value = 3.0

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    n_c = len(colors_hex)
    cr.elements[0].position = 0.0
    cr.elements[0].color = hex_to_linear(colors_hex[0])
    cr.elements[1].position = 1.0
    cr.elements[1].color = hex_to_linear(colors_hex[-1])
    for i in range(1, n_c - 1):
        e = cr.elements.new(i / (n_c - 1))
        e.color = hex_to_linear(colors_hex[i])

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def build_supernova_planets_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_sky = get_or_create_collection("Supernova_Planets")

    # Jewel-toned deep-teal celestial world (#103B4A) with bright rim & key light for pastel cut-paper frame + sculpted planets
    build_sunlit_world(scene, top_hex="#14495B", mid_hex="#103B4A", bot_hex="#0B2936", strength=1.05)
    build_sunlit_lights(col_lights, scale=1.4, sun_energy=4.4, fill_energy=220.0, rim_energy=240.0, key_angles=(32, 18, -28))

    # Materials
    mat_teal_sky = make_enamel_mat("Mat_DeepTeal_Dome", "#0E3645", roughness=0.72, metallic=0.04, coat=0.0, spec=0.10)
    mat_paper_cream = make_parchment_mat("Mat_CutPaper_Cream", "#FAF3E6", "#F2E5CF", roughness=0.88, bump_strength=0.05)
    mat_paper_blush = make_parchment_mat("Mat_CutPaper_Blush", "#F7E4DC", "#EED3C7", roughness=0.88, bump_strength=0.05)
    mat_paper_sage  = make_parchment_mat("Mat_CutPaper_Sage", "#B5D1C4", "#9DC2B1", roughness=0.86, bump_strength=0.05)
    mat_brass = make_champagne_brass_mat("Mat_Orbit_Gold", "#EBD082", "#CFA854", metallic=0.92, rough_min=0.18, rough_max=0.28)
    mat_star_gold = make_emission_mat("Mat_HYG_Star", "#FFE498", strength=4.2)
    mat_star_cas = make_emission_mat("Mat_Cas_Star", "#FFF4CC", strength=5.8)
    mat_asterism = make_emission_mat("Mat_Cas_Lines", "#E6C472", strength=1.8)
    mat_nova_core = make_emission_mat("Mat_Supernova_Core", "#FFF7D6", strength=14.0)
    mat_nova_rays = make_emission_mat("Mat_Supernova_Rays", "#FFD873", strength=6.5)

    mat_saturn = make_banded_planet_mat("Mat_Saturn", ["#F3DFB0", "#D5B16A", "#FAF0D6", "#B88D48"], scale_z=5.5, roughness=0.40)
    mat_jupiter = make_banded_planet_mat("Mat_Jupiter", ["#D87558", "#FAF1DF", "#B85942", "#9AB5A6", "#F0D2B2", "#C96A50"], scale_z=7.2, roughness=0.42)
    mat_mars = make_banded_planet_mat("Mat_Mars", ["#E68473", "#CF6A58", "#F0A28E", "#C45F4E"], scale_z=3.0, roughness=0.52)

    # 1. Deep-Teal Celestial Backdrop Plane (y = 3.2)
    bm_bg = bmesh.new()
    bmesh.ops.create_cube(
        bm_bg, size=1.0,
        matrix=Matrix.Translation((0.0, 3.4, 0.0)) @ Matrix.Diagonal((12.0, 0.2, 16.0, 1.0))
    )
    make_mesh("DeepTeal_Sky_Backdrop", bm_bg, mat_teal_sky, col_stage, smooth=False)

    # 2. Pastel Sunlit Cut-Paper Diorama Border & Scalloped Clouds framing top & bottom edges!
    def build_cloud_ribbon(name, z_base, y_depth, mat, flip=1.0, x_spread=2.8, seed=0.0):
        bm = bmesh.new()
        n_puffs = 7
        for i in range(n_puffs):
            fx = lerp(-x_spread, x_spread, i / (n_puffs - 1))
            rad = 0.56 + 0.22 * math.sin(i * 1.7 + seed)
            fz = z_base + flip * (0.14 * math.cos(i * 1.3 + seed))
            # Extruded flat cut-paper disc puff (crisp paper edge depth = 0.045)
            bmesh.ops.create_cone(
                bm, cap_ends=True, cap_tris=False, segments=32,
                radius1=rad, radius2=rad, depth=0.045,
                matrix=Matrix.Translation((fx, y_depth, fz)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
            )
        # Backing band behind puffs
        bmesh.ops.create_cube(
            bm, size=1.0,
            matrix=Matrix.Translation((0.0, y_depth, z_base + flip * 0.72)) @ Matrix.Diagonal((x_spread * 2.6, 0.045, 1.45, 1.0))
        )
        return make_mesh(name, bm, mat, col_stage, smooth=True, angle_deg=35.0)

    # Top layered pastel cut-paper sky clouds
    build_cloud_ribbon("CutPaper_Top_Back",  3.35, -0.15, mat_paper_sage,  flip=1.0, x_spread=2.3, seed=0.4)
    build_cloud_ribbon("CutPaper_Top_Mid",   3.58, -0.35, mat_paper_blush, flip=1.0, x_spread=2.4, seed=1.6)
    build_cloud_ribbon("CutPaper_Top_Front", 3.80, -0.55, mat_paper_cream, flip=1.0, x_spread=2.5, seed=2.7)

    # Bottom layered pastel cut-paper diorama edges
    build_cloud_ribbon("CutPaper_Bot_Back",  -3.35, -0.15, mat_paper_sage,  flip=-1.0, x_spread=2.3, seed=1.1)
    build_cloud_ribbon("CutPaper_Bot_Mid",   -3.58, -0.35, mat_paper_blush, flip=-1.0, x_spread=2.4, seed=2.2)
    build_cloud_ribbon("CutPaper_Bot_Front", -3.80, -0.55, mat_paper_cream, flip=-1.0, x_spread=2.5, seed=0.5)

    # Delicate champagne-brass inner archway border framing the star window
    bm_arch = bmesh.new()
    for sx in (-1.0, 1.0):
        bmesh.ops.create_cube(
            bm_arch, size=1.0,
            matrix=Matrix.Translation((sx * 1.98, -0.25, 0.0)) @ Matrix.Diagonal((0.032, 0.032, 6.9, 1.0))
        )
    make_mesh("Diorama_Brass_SideTrim", bm_arch, mat_brass, col_stage, smooth=False)

    # 3. REAL HYG CASSIOPEIA STARS & ASTERISM projected via gnomonic tangent plane centered on Cassiopeia!
    # Center of Cassiopeia W: RA = 15.0 deg, Dec = +60.5 deg
    ra0 = math.radians(15.0)
    dec0 = math.radians(60.5)
    c_vec = Vector((math.cos(dec0) * math.cos(ra0), math.cos(dec0) * math.sin(ra0), math.sin(dec0))).normalized()
    north = Vector((0.0, 0.0, 1.0))
    east_u = north.cross(c_vec).normalized()   # Right/East tangent axis
    north_v = c_vec.cross(east_u).normalized() # Up/North tangent axis

    def project_eq_to_skyplane(ex, ey, ez, scale=5.2, y_plane=2.75, z_shift=0.95):
        v = Vector((ex, ey, ez)).normalized()
        denom = v.dot(c_vec)
        if denom <= 0.35:
            return None
        # Gnomonic tangent coordinates
        u = -v.dot(east_u) / denom
        w =  v.dot(north_v) / denom
        if abs(u) > 0.55 or abs(w) > 0.65:
            return None
        return Vector((u * scale, y_plane, w * scale + z_shift))

    cas_star_pts = []
    bg_star_pts = []
    cas_lines = []
    if os.path.exists(HYG_JSON):
        with open(HYG_JSON) as f:
            hdata = json.load(f)
        for s in hdata["stars_sphere"]:
            mag = float(s.get("mag", 7.0))
            if mag > 5.0:
                continue
            p = project_eq_to_skyplane(s["ex"], s["ey"], s["ez"])
            if p is None:
                continue
            is_cas = (s.get("con") == "Cas" and mag <= 3.6)
            rad = max(0.016, min(0.070, 0.068 - mag * 0.010))
            if is_cas:
                cas_star_pts.append((p + Vector((0, -0.05, 0)), rad * 1.25))
            else:
                bg_star_pts.append((p, rad * 0.80))

        for ast in hdata.get("asterism_lines_sphere", []):
            if ast.get("con") == "Cas":
                for seg in ast.get("segments", []):
                    poly = []
                    for pt in seg:
                        p = project_eq_to_skyplane(pt[0], pt[1], pt[2])
                        if p is not None:
                            poly.append(p + Vector((0, -0.02, 0)))
                    if len(poly) >= 2:
                        cas_lines.append(poly)

    if bg_star_pts:
        create_star_points_mesh("HYG_Background_Stars", bg_star_pts, mat_star_gold, col_sky, icosphere_subdiv=1)
    if cas_star_pts:
        create_star_points_mesh("HYG_Cassiopeia_Stars", cas_star_pts, mat_star_cas, col_sky, icosphere_subdiv=2)
    if cas_lines:
        create_tube_polylines_mesh("HYG_Cassiopeia_Asterism", cas_lines, 0.011, mat_asterism, col_sky, sides=6)

    # 4. REAL 1572 TYCHO SUPERNOVA (SN 1572 / B Cas: RA = 6.32 deg, Dec = +64.14 deg!)
    sn_ra = math.radians(6.32)
    sn_dec = math.radians(64.14)
    sn_pos = project_eq_to_skyplane(
        math.cos(sn_dec) * math.cos(sn_ra),
        math.cos(sn_dec) * math.sin(sn_ra),
        math.sin(sn_dec),
    ) or Vector((0.35, 2.65, 1.45))
    sn_pos = sn_pos + Vector((0.0, -0.15, 0.0))

    nova_root = bpy.data.objects.new("Supernova_1572_Root", None)
    nova_root.location = sn_pos
    link_obj(nova_root, col_sky)

    # Luminous core sphere
    bm_nc = bmesh.new()
    bmesh.ops.create_icosphere(bm_nc, subdivisions=3, radius=0.14)
    o_nc = make_mesh("Supernova_Core", bm_nc, mat_nova_core, col_sky, smooth=True, angle_deg=60.0)
    o_nc.parent = nova_root

    # Sculpted 8-point radiant golden starburst spikes (4 primary long + 4 secondary diagonal!)
    bm_nr = bmesh.new()
    for k in range(8):
        ang = k * (math.pi * 0.25)
        length = 0.72 if (k % 2 == 0) else 0.44
        w_base = 0.060 if (k % 2 == 0) else 0.036
        # Spike pointing outward in XZ plane
        mt = (
            Matrix.Rotation(ang, 4, "Y")
            @ Matrix.Translation((0.0, 0.0, length * 0.5))
        )
        bmesh.ops.create_cone(
            bm_nr, cap_ends=True, cap_tris=False, segments=4,
            radius1=w_base, radius2=0.002, depth=length, matrix=mt
        )
    o_nr = make_mesh("Supernova_Starburst_Rays", bm_nr, mat_nova_rays, col_sky, smooth=False)
    o_nr.parent = nova_root

    # Warm point light attached to Supernova so its flare casts real golden warmth onto the planets & clouds!
    ld_nova = bpy.data.lights.new("Light_Supernova_Flare", "POINT")
    ld_nova.color = hex_to_linear("#FFE08E")[:3]
    ld_nova.energy = 0.0
    ld_nova.shadow_soft_size = 0.35
    ld_nova.use_shadow = False
    o_nova_light = bpy.data.objects.new("Light_Supernova_Flare", ld_nova)
    o_nova_light.location = sn_pos + Vector((0.0, -0.55, 0.0))
    link_obj(o_nova_light, col_lights)

    # 5. GOLDEN ORBITAL CURVES + SCULPTED 3D PLANETS (Saturn, Jupiter, Mars)
    # Build 3 sweeping tilted elliptical arcs across the midground (z in [-2.2, 0.4])
    def orbit_point(r_x, r_y, tilt_x_deg, tilt_y_deg, z_off, y_off, ang):
        p = Vector((r_x * math.cos(ang), r_y * math.sin(ang), 0.0))
        rot = Euler((math.radians(tilt_x_deg), math.radians(tilt_y_deg), 0.0), "XYZ").to_matrix()
        return (rot @ p) + Vector((0.0, y_off, z_off))

    orb_specs = [
        ("Saturn",  2.55, 1.05, 16.0, -14.0, -0.55, 1.10),
        ("Jupiter", 2.25, 0.90, 12.0,  11.0, -1.25, 0.85),
        ("Mars",    1.85, 0.78, 18.0,  -8.0, -1.85, 0.60),
    ]

    orbit_polylines = []
    for (_, rx, ry, tx, ty, z0, y0) in orb_specs:
        poly = [orbit_point(rx, ry, tx, ty, z0, y0, 2.0 * math.pi * i / 72.0) for i in range(73)]
        orbit_polylines.append(poly)
    create_tube_polylines_mesh("Golden_Orbital_Curves", orbit_polylines, 0.014, mat_brass, col_sky, sides=8)

    # Sculpted Saturn (with tilted dual beveled champagne-gold rings!)
    saturn_root = bpy.data.objects.new("Planet_Saturn", None)
    link_obj(saturn_root, col_sky)
    bm_sat = bmesh.new()
    bmesh.ops.create_uvsphere(bm_sat, u_segments=48, v_segments=32, radius=0.34)
    o_sat_body = make_mesh("Saturn_Body", bm_sat, mat_saturn, col_sky, smooth=True, angle_deg=60.0)
    o_sat_body.parent = saturn_root

    o_sat_r1 = create_beveled_ring("Saturn_Ring_Inner", 0.44, 0.62, 0.018, mat_brass, col_sky, segs=72, bevel=0.004)
    o_sat_r1.rotation_euler = (math.radians(22.0), math.radians(-16.0), 0.0)
    o_sat_r1.parent = saturn_root
    o_sat_r2 = create_beveled_ring("Saturn_Ring_Outer", 0.65, 0.78, 0.014, mat_paper_cream, col_sky, segs=72, bevel=0.003)
    o_sat_r2.rotation_euler = (math.radians(22.0), math.radians(-16.0), 0.0)
    o_sat_r2.parent = saturn_root

    # Sculpted Banded Jupiter
    bm_jup = bmesh.new()
    bmesh.ops.create_uvsphere(bm_jup, u_segments=48, v_segments=32, radius=0.42)
    o_jupiter = make_mesh("Planet_Jupiter", bm_jup, mat_jupiter, col_sky, smooth=True, angle_deg=60.0)
    o_jupiter.rotation_euler = (math.radians(12.0), math.radians(-14.0), 0.0)

    # Sculpted Rust-Coral Mars
    bm_mar = bmesh.new()
    bmesh.ops.create_uvsphere(bm_mar, u_segments=44, v_segments=28, radius=0.26)
    o_mars = make_mesh("Planet_Mars", bm_mar, mat_mars, col_sky, smooth=True, angle_deg=60.0)

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, nova_root, ld_nova, saturn_root, o_jupiter, o_mars, orbit_point, orb_specs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-only", action="store_true")
    ap.add_argument("--clips", nargs="+", default=["beat03", "beat04"])
    ap.add_argument("--samples", type=int, default=18)
    args = ap.parse_args(argv)

    if "beat03" in args.clips:
        scene, cam, pin_a, pin_b, plumb_pivot, PIVOT = build_tycho_quadrant_scene(samples=args.samples)

        def update_beat03(idx, total):
            t = idx / (total - 1)
            # Pinnule A glides smoothly from 20° down to 66°; Pinnule B tracks from 46° to 76°!
            deg_a = lerp(20.0, 66.0, smootherstep(t))
            deg_b = lerp(46.0, 78.0, smootherstep(t))
            # Positive Y rotation tilts +X arm downward toward -Z!
            pin_a.rotation_euler = (0.0, math.radians(deg_a), 0.0)
            pin_b.rotation_euler = (0.0, math.radians(deg_b), 0.0)

            # Delicate harmonic pendulum sway on the brass plumb bob (±1.8°)
            sway_deg = 1.8 * math.sin(t * 2.0 * math.pi * 1.5)
            plumb_pivot.rotation_euler = (0.0, math.radians(sway_deg), 0.0)

            # Editorial sweeping push-in & arc keeping plumb bob, observation window, 90° limb & both sliding pinnules framed cleanly!
            cam_x = lerp(0.45, 0.02, smootherstep(t))
            cam_y = lerp(-8.1, -6.9, smootherstep(t))
            cam_z = lerp(2.55, 2.05, smootherstep(t))
            target = Vector((lerp(-0.18, -0.14, smootherstep(t)), 0.0, lerp(2.15, 1.98, smootherstep(t))))
            aim_camera(cam, Vector((cam_x, cam_y, cam_z)), target, lens_mm=50.0)

        render_clip(
            scene, 192, update_beat03,
            os.path.join(OUT_DIR, "beat03_tycho_quadrant.mp4"),
            os.path.join(QA_DIR, "beat03_tycho_quadrant_contact_sheet.png"),
            preview_only=args.preview_only,
        )

    if "beat04" in args.clips:
        scene, cam, nova_root, ld_nova, saturn_root, o_jupiter, o_mars, orbit_point, orb_specs = build_supernova_planets_scene(samples=args.samples)

        def update_beat04(idx, total):
            t = idx / (total - 1)
            # 1572 Supernova flares dramatically into brilliant warm-gold life from t=0.14 -> t=0.58, then pulses gently!
            flare = smootherstep((t - 0.12) / 0.42)
            pulse = 1.0 + 0.08 * math.sin(t * 4.0 * math.pi)
            sc = lerp(0.08, 1.25, flare) * pulse
            nova_root.scale = (sc, sc, sc)
            nova_root.rotation_euler = (0.0, t * math.radians(38.0), 0.0)
            ld_nova.energy = lerp(5.0, 260.0, flare) * pulse

            # Planets glide cleanly across the foreground side of their tilted golden orbital arcs!
            _, rx_s, ry_s, tx_s, ty_s, z_s, y_s = orb_specs[0]
            _, rx_j, ry_j, tx_j, ty_j, z_j, y_j = orb_specs[1]
            _, rx_m, ry_m, tx_m, ty_m, z_m, y_m = orb_specs[2]

            ang_s = lerp(math.radians(-145.0), math.radians(-52.0), smootherstep(t))
            ang_j = lerp(math.radians(-38.0),  math.radians(-128.0), smootherstep(t))
            ang_m = lerp(math.radians(-155.0), math.radians(-22.0), smootherstep(t))

            saturn_root.location = orbit_point(rx_s, ry_s, tx_s, ty_s, z_s, y_s, ang_s)
            saturn_root.rotation_euler = (0.0, 0.0, t * math.radians(28.0))
            o_jupiter.location = orbit_point(rx_j, ry_j, tx_j, ty_j, z_j, y_j, ang_j)
            o_jupiter.rotation_euler = (math.radians(12.0), math.radians(-14.0), t * math.radians(65.0))
            o_mars.location = orbit_point(rx_m, ry_m, tx_m, ty_m, z_m, y_m, ang_m)
            o_mars.rotation_euler = (0.0, 0.0, t * math.radians(52.0))

            # Subtle luxurious camera drift gazing into the cut-paper celestial diorama with spacious margins for all 3 planets!
            cam_x = lerp(-0.32, 0.32, smootherstep(t))
            cam_y = lerp(-9.5, -8.6, smootherstep(t))
            cam_z = lerp(0.15, -0.05, smootherstep(t))
            aim_camera(cam, Vector((cam_x, cam_y, cam_z)), Vector((0.0, 1.0, 0.0)), lens_mm=48.0)

        render_clip(
            scene, 168, update_beat04,
            os.path.join(OUT_DIR, "beat04_supernova_planets.mp4"),
            os.path.join(QA_DIR, "beat04_supernova_planets_contact_sheet.png"),
            preview_only=args.preview_only,
        )


if __name__ == "__main__":
    main()
