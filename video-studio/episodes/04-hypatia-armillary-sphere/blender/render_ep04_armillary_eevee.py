"""
Pathfindr Celestial Story Studio — Episode 04: Hypatia & The Armillary Sphere
Museum-Grade 3D Nesting Golden Armillary Sphere (Blender 5.3 EEVEE, 1080x1920, 24fps, AgX)

Outputs under /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/04-hypatia-armillary-sphere/:
  - video-clips/beat02_armillary_rings.mp4  (8.5s / 204f) + qa/beat02_armillary_rings_contact_sheet.png
  - video-clips/beat04_armillary_orbit.mp4  (7.0s / 168f) + qa/beat04_armillary_orbit_contact_sheet.png

CLI args (after `--`):
  --preview-only
  --clips beat02 beat04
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
    aim_camera, build_sunlit_world, build_sunlit_lights, build_parchment_cyc,
    make_parchment_mat, make_champagne_brass_mat, make_enamel_mat,
    make_espresso_ink_mat, make_emission_mat, create_beveled_ring,
    create_star_points_mesh, hex_to_linear, smootherstep, lerp, render_clip,
)

EP_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/04-hypatia-armillary-sphere"
OUT_DIR = os.path.join(EP_DIR, "video-clips")
QA_DIR = os.path.join(EP_DIR, "qa")
HYG_JSON = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/data/maui_night_2026_12_13_full.json"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def make_pastel_earth_mat():
    """Soft sunlit pastel-sage continents & cream-periwinkle seas miniature Earth."""
    m = bpy.data.materials.new("Mat_Miniature_Earth")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.42
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 3.2
    n.inputs["Detail"].default_value = 4.0
    n.inputs["Roughness"].default_value = 0.58

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "LINEAR"
    cr.elements[0].position = 0.46
    cr.elements[0].color = hex_to_linear("#B7C9D6")  # soft sunlit sea blue-celadon
    e_coast = cr.elements.new(0.51)
    e_coast.color = hex_to_linear("#F6ECD9")          # warm parchment coastal shoal
    cr.elements[1].position = 0.57
    cr.elements[1].color = hex_to_linear("#8FB8A6")   # sage celadon continents

    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def create_cylindrical_band_sector(name, r_in, r_out, half_h, ang0, ang1, mat, col, segs=12):
    """Build a smooth cylindrical beveled arc band sector from ang0 to ang1."""
    bm = bmesh.new()
    rings = []
    for s in range(segs + 1):
        a = lerp(ang0, ang1, s / segs)
        ca, sa = math.cos(a), math.sin(a)
        v0 = bm.verts.new((r_in * ca,  r_in * sa,   half_h))
        v1 = bm.verts.new((r_out * ca, r_out * sa,  half_h))
        v2 = bm.verts.new((r_out * ca, r_out * sa, -half_h))
        v3 = bm.verts.new((r_in * ca,  r_in * sa,  -half_h))
        rings.append((v0, v1, v2, v3))

    for s in range(segs):
        a0, a1, a2, a3 = rings[s]
        b0, b1, b2, b3 = rings[s + 1]
        bm.faces.new((a0, b0, b1, a1))
        bm.faces.new((a1, b1, b2, a2))
        bm.faces.new((a2, b2, b3, a3))
        bm.faces.new((a3, b3, b0, a0))
    # Cap ends
    bm.faces.new((rings[0][0], rings[0][1], rings[0][2], rings[0][3]))
    bm.faces.new((rings[-1][3], rings[-1][2], rings[-1][1], rings[-1][0]))
    return make_mesh(name, bm, mat, col, smooth=True, angle_deg=32.0)


def create_lathe_pedestal(name, mat_brass, mat_ivory, col):
    """Turned classical museum pedestal base with alabaster drum & stepped brass moldings."""
    parent = bpy.data.objects.new(name, None)
    link_obj(parent, col)

    def make_lathe(part_name, profile_rz, mat, segs=64):
        bm = bmesh.new()
        rings = []
        for (r, z) in profile_rz:
            ring = []
            for s in range(segs):
                a = 2.0 * math.pi * s / segs
                ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
            rings.append(ring)
        for j in range(len(rings) - 1):
            for s in range(segs):
                s2 = (s + 1) % segs
                bm.faces.new((rings[j][s], rings[j][s2], rings[j + 1][s2], rings[j + 1][s]))
        # Bottom & top cap
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        o = make_mesh(part_name, bm, mat, col, smooth=True, angle_deg=32.0)
        o.parent = parent
        return o

    # Brass stepped foot + baluster + cradle cup
    make_lathe("Pedestal_Brass_Foot", [
        (1.08, 0.00), (1.08, 0.08), (1.00, 0.12), (0.94, 0.14),
        (0.86, 0.22), (0.76, 0.24), (0.72, 0.28),
    ], mat_brass)

    # Cream alabaster/ivory marble mid-column drum
    make_lathe("Pedestal_Ivory_Column", [
        (0.68, 0.28), (0.58, 0.34), (0.34, 0.52), (0.28, 0.72),
        (0.28, 0.96), (0.38, 1.06),
    ], mat_ivory)

    # Upper brass collar & finial cup
    make_lathe("Pedestal_Brass_Capital", [
        (0.42, 1.06), (0.46, 1.12), (0.36, 1.18), (0.24, 1.24),
        (0.32, 1.32), (0.26, 1.38),
    ], mat_brass)

    # 4 graceful curved brass quadrant cradle arms sweeping from pedestal capital up to Horizon ring (r=1.82, z=2.95)
    bm_arms = bmesh.new()
    for k in range(4):
        az = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(az), math.sin(az)
        segs = 20
        prev_ring = None
        for i in range(segs + 1):
            t = i / segs
            # Smooth S-curve / arc from (r=0.22, z=1.24) to (r=1.78, z=2.88)
            ang = lerp(-math.pi * 0.42, 0.06, t)
            r = lerp(0.22, 1.78, math.sin(t * math.pi * 0.5) ** 0.85)
            z = lerp(1.22, 2.86, t ** 1.25)
            center = Vector((r * ca, r * sa, z))
            # Rectangular beveled cross section oriented radially
            rad_dir = Vector((ca, sa, 0.0))
            tan_dir = Vector((-sa, ca, 0.0))
            w_rad = lerp(0.065, 0.048, t)
            w_tan = lerp(0.055, 0.042, t)
            corners = [
                center + rad_dir * w_rad + tan_dir * w_tan,
                center - rad_dir * w_rad + tan_dir * w_tan,
                center - rad_dir * w_rad - tan_dir * w_tan,
                center + rad_dir * w_rad - tan_dir * w_tan,
            ]
            ring = [bm_arms.verts.new(c) for c in corners]
            if prev_ring is not None:
                for c_idx in range(4):
                    c2 = (c_idx + 1) % 4
                    bm_arms.faces.new((prev_ring[c_idx], prev_ring[c2], ring[c2], ring[c_idx]))
            prev_ring = ring
    o_arms = make_mesh("Pedestal_Cradle_Arms", bm_arms, mat_brass, col, smooth=True, angle_deg=35.0)
    o_arms.parent = parent

    return parent


def build_armillary_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_arm = get_or_create_collection("Armillary_Sphere")

    build_sunlit_world(scene, top_hex="#FFFDF7", mid_hex="#FAF3E6", bot_hex="#EFE2CC", strength=1.18)
    build_sunlit_lights(col_lights, scale=1.35, sun_energy=4.0, fill_energy=250.0, rim_energy=220.0, key_angles=(42, 14, -36))

    # Materials
    mat_cyc = make_parchment_mat("Mat_Parchment_Cyc", "#FAF3E6", "#F0E4CF", roughness=0.92, bump_strength=0.04)
    mat_brass = make_champagne_brass_mat("Mat_Champagne_Brass", "#E4C77B", "#C59E4E", metallic=0.94, rough_min=0.19, rough_max=0.29)
    mat_brass_dark = make_champagne_brass_mat("Mat_Warm_Brass_Inner", "#D6B263", "#B28B3E", metallic=0.92, rough_min=0.24, rough_max=0.34)
    mat_ivory = make_parchment_mat("Mat_Alabaster_Ivory", "#F8F0E3", "#EAE0CE", roughness=0.52, bump_strength=0.03)
    mat_coral = make_enamel_mat("Mat_Zodiac_Coral", "#E68473", roughness=0.24, metallic=0.06, coat=0.45)
    mat_sage = make_enamel_mat("Mat_Zodiac_Sage", "#8FB8A6", roughness=0.26, metallic=0.06, coat=0.40)
    mat_rose = make_enamel_mat("Mat_Zodiac_Rose", "#D98A9C", roughness=0.25, metallic=0.06, coat=0.40)
    mat_espresso = make_espresso_ink_mat("Mat_Espresso_Ticks", "#2E2421")
    mat_earth = make_pastel_earth_mat()
    mat_star_gold = make_emission_mat("Mat_Gold_Stars", "#E6B442", strength=2.6)

    build_parchment_cyc(col_stage, mat_cyc, width=20.0, depth=18.0, back_y=7.0, curve_r=3.0, height=13.0, z_floor=0.0)

    # Center of sphere sits at (0, 0, 2.95) above classical pedestal
    CENTER_Z = 2.95
    root = bpy.data.objects.new("Armillary_Root", None)
    link_obj(root, col_arm)

    # 1. Classical Pedestal Base
    ped = create_lathe_pedestal("Classical_Pedestal", mat_brass, mat_ivory, col_arm)
    ped.parent = root

    # 2. Fixed Horizontal Horizon Ring (seated at z = CENTER_Z)
    R_HORIZ_OUT = 1.92
    R_HORIZ_IN  = 1.66
    o_horiz = create_beveled_ring(
        "Ring_Horizon", R_HORIZ_IN, R_HORIZ_OUT, 0.085, mat_brass, col_arm,
        segs=112, bevel=0.012, z_center=CENTER_Z
    )
    o_horiz.parent = root

    # Engraved espresso ticks + 4 coral cardinal jewels on Horizon Ring
    bm_ht = bmesh.new()
    for i in range(72):
        ang = 2.0 * math.pi * i / 72.0
        is_maj = (i % 6 == 0)
        tl = 0.14 if is_maj else 0.075
        tw = 0.018 if is_maj else 0.009
        rm = R_HORIZ_IN + 0.04 + tl * 0.5
        mt = (
            Matrix.Translation((0.0, 0.0, CENTER_Z + 0.044))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((rm, 0.0, 0.0))
            @ Matrix.Diagonal((tl, tw, 0.008, 1.0))
        )
        bmesh.ops.create_cube(bm_ht, size=1.0, matrix=mt)
    o_ht = make_mesh("Horizon_Ticks", bm_ht, mat_espresso, col_arm, smooth=False)
    o_ht.parent = root

    bm_cj = bmesh.new()
    for k in range(4):
        ang = k * math.pi * 0.5
        r_j = 0.5 * (R_HORIZ_IN + R_HORIZ_OUT)
        bmesh.ops.create_icosphere(
            bm_cj, subdivisions=2, radius=0.045,
            matrix=Matrix.Translation((r_j * math.cos(ang), r_j * math.sin(ang), CENTER_Z + 0.05))
            @ Matrix.Diagonal((1.0, 1.0, 0.45, 1.0))
        )
    o_cj = make_mesh("Horizon_Cardinal_Jewels", bm_cj, mat_coral, col_arm, smooth=True, angle_deg=45.0)
    o_cj.parent = root

    # 3. Fixed Vertical Meridian Ring (in XZ plane, r_out = 1.62)
    R_MER_OUT = 1.62
    R_MER_IN  = 1.46
    o_mer = create_beveled_ring("Ring_Meridian", R_MER_IN, R_MER_OUT, 0.075, mat_brass, col_arm, segs=112, bevel=0.010)
    o_mer.location = Vector((0.0, 0.0, CENTER_Z))
    o_mer.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    o_mer.parent = root

    # Engraved ticks on Meridian Ring
    bm_mt = bmesh.new()
    for i in range(36):
        ang = 2.0 * math.pi * i / 36.0
        tl = 0.095 if i % 3 == 0 else 0.055
        tw = 0.015 if i % 3 == 0 else 0.009
        rm = R_MER_IN + 0.03 + tl * 0.5
        mt = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((rm, 0.0, 0.039))
            @ Matrix.Diagonal((tl, tw, 0.006, 1.0))
        )
        bmesh.ops.create_cube(bm_mt, size=1.0, matrix=mt)
    o_mt = make_mesh("Meridian_Ticks", bm_mt, mat_espresso, col_arm, smooth=False)
    o_mt.parent = o_mer

    # Brass Crown Finial atop Meridian Ring
    bm_fin = bmesh.new()
    bmesh.ops.create_cone(
        bm_fin, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.06, radius2=0.02, depth=0.22,
        matrix=Matrix.Translation((0.0, 0.0, CENTER_Z + R_MER_OUT + 0.10))
    )
    bmesh.ops.create_icosphere(
        bm_fin, subdivisions=2, radius=0.075,
        matrix=Matrix.Translation((0.0, 0.0, CENTER_Z + R_MER_OUT + 0.24))
    )
    o_fin = make_mesh("Meridian_Crown_Finial", bm_fin, mat_brass, col_arm, smooth=True, angle_deg=45.0)
    o_fin.parent = root

    # 4. Polar Axis Tilt Assembly (Alexandria latitude ~31.2° tilt -> axis tilted 58.8° from zenith or classic 31° pole elevation!)
    axis_tilt = bpy.data.objects.new("Polar_Axis_Tilt", None)
    axis_tilt.location = Vector((0.0, 0.0, CENTER_Z))
    # Tilt polar Z-axis by 32 deg in XZ plane (classic museum armillary posture)
    axis_tilt.rotation_euler = (0.0, math.radians(32.0), 0.0)
    axis_tilt.parent = root
    link_obj(axis_tilt, col_arm)

    # Fixed Polar Axis Spindle Rod
    bm_sp = bmesh.new()
    bmesh.ops.create_cone(
        bm_sp, cap_ends=True, cap_tris=False, segments=20,
        radius1=0.026, radius2=0.026, depth=R_MER_IN * 2.02,
    )
    o_spindle = make_mesh("Polar_Spindle", bm_sp, mat_brass, col_arm, smooth=True, angle_deg=32.0)
    o_spindle.parent = axis_tilt

    # 5. Rotating Inner Celestial Cage (spins around polar Z!)
    cage = bpy.data.objects.new("Celestial_Cage", None)
    cage.parent = axis_tilt
    link_obj(cage, col_arm)

    R_CAGE = 1.38

    # Two orthogonal Colures (Equinoctial & Solstitial)
    for idx, rot_z in enumerate((0.0, math.pi * 0.5)):
        o_col = create_beveled_ring(f"Ring_Colure_{idx}", R_CAGE - 0.065, R_CAGE, 0.048, mat_brass_dark, col_arm, segs=96, bevel=0.007)
        o_col.rotation_euler = (math.pi * 0.5, 0.0, rot_z)
        o_col.parent = cage

    # Celestial Equator Ring
    o_eq = create_beveled_ring("Ring_Celestial_Equator", R_CAGE - 0.072, R_CAGE + 0.010, 0.056, mat_brass, col_arm, segs=96, bevel=0.008)
    o_eq.parent = cage

    # Tropics of Cancer & Capricorn (±23.44°) and Polar Circles (±66.56°)
    for tag, lat_deg, w_ring in [
        ("Tropic_Cancer",     23.44, 0.050),
        ("Tropic_Capricorn", -23.44, 0.050),
        ("Arctic_Circle",     66.56, 0.042),
        ("Antarctic_Circle", -66.56, 0.042),
    ]:
        rad_lat = R_CAGE * math.cos(math.radians(lat_deg))
        z_lat = R_CAGE * math.sin(math.radians(lat_deg))
        o_par = create_beveled_ring(
            f"Ring_{tag}", rad_lat - w_ring, rad_lat, 0.036, mat_brass_dark, col_arm,
            segs=80, bevel=0.006, z_center=z_lat
        )
        o_par.parent = cage

    # 6. WIDE BEVELED ECLIPTIC ZODIAC BAND (tilted 23.44° to Celestial Equator, 12 engraved coral/sage/brass sectors!)
    ecl_pivot = bpy.data.objects.new("Ecliptic_Zodiac_Band", None)
    ecl_pivot.rotation_euler = (math.radians(23.44), 0.0, 0.0)
    ecl_pivot.parent = cage
    link_obj(ecl_pivot, col_arm)

    R_ECL_OUT = R_CAGE + 0.048
    R_ECL_IN  = R_CAGE - 0.015
    BAND_HALF_H = 0.175

    # Upper and lower beveled champagne-brass edge trim rails of the Zodiac Band
    for tag, z_trim in (("Top", BAND_HALF_H), ("Bot", -BAND_HALF_H)):
        o_tr = create_beveled_ring(
            f"Zodiac_Rail_{tag}", R_ECL_IN - 0.010, R_ECL_OUT + 0.012, 0.032,
            mat_brass, col_arm, segs=112, bevel=0.006, z_center=z_trim
        )
        o_tr.parent = ecl_pivot

    # 12 Alternating Enamel + Brushed Brass Zodiac Sectors (with crisp recessed dividers!)
    sector_mats = [mat_coral, mat_brass, mat_sage, mat_brass, mat_rose, mat_brass] * 2
    d_sec = 2.0 * math.pi / 12.0
    for s_idx in range(12):
        a0 = s_idx * d_sec + 0.018
        a1 = (s_idx + 1) * d_sec - 0.018
        o_sec = create_cylindrical_band_sector(
            f"Zodiac_Sector_{s_idx:02d}", R_ECL_IN, R_ECL_OUT, BAND_HALF_H - 0.014,
            a0, a1, sector_mats[s_idx], col_arm, segs=10
        )
        o_sec.parent = ecl_pivot

    # 12 Crisp Espresso Divider Ribs + 72 Fine Degree Ticks around the outer Ecliptic Band!
    bm_zdiv = bmesh.new()
    for i in range(12):
        ang = i * d_sec
        mt = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((R_ECL_OUT + 0.004, 0.0, 0.0))
            @ Matrix.Diagonal((0.022, 0.024, BAND_HALF_H * 1.92, 1.0))
        )
        bmesh.ops.create_cube(bm_zdiv, size=1.0, matrix=mt)
    # Fine 5-degree tick marks along top & bottom edges of zodiac band
    for i in range(72):
        ang = 2.0 * math.pi * i / 72.0
        for sz in (-1.0, 1.0):
            mt = (
                Matrix.Rotation(ang, 4, "Z")
                @ Matrix.Translation((R_ECL_OUT + 0.004, 0.0, sz * (BAND_HALF_H - 0.042)))
                @ Matrix.Diagonal((0.012, 0.010, 0.048, 1.0))
            )
            bmesh.ops.create_cube(bm_zdiv, size=1.0, matrix=mt)
    # Raised miniature gold zodiac glyph diamonds centered on each of the 12 sectors!
    bm_glyph = bmesh.new()
    for i in range(12):
        ang = (i + 0.5) * d_sec
        mt = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((R_ECL_OUT + 0.010, 0.0, 0.0))
            @ Matrix.Rotation(math.pi * 0.25, 4, "X")
            @ Matrix.Diagonal((0.016, 0.072, 0.072, 1.0))
        )
        bmesh.ops.create_cube(bm_glyph, size=1.0, matrix=mt)
    o_zdiv = make_mesh("Zodiac_Dividers", bm_zdiv, mat_espresso, col_arm, smooth=False)
    o_zdiv.parent = ecl_pivot
    o_glyph = make_mesh("Zodiac_Center_Glyphs", bm_glyph, mat_brass, col_arm, smooth=True, angle_deg=30.0)
    o_glyph.parent = ecl_pivot

    # 7. Miniature Sunlit Pastel-Sage & Cream Earth Orb at Exact Center!
    bm_e = bmesh.new()
    bmesh.ops.create_uvsphere(bm_e, u_segments=48, v_segments=32, radius=0.40)
    o_earth = make_mesh("Miniature_Earth", bm_e, mat_earth, col_arm, smooth=True, angle_deg=60.0)
    o_earth.parent = axis_tilt

    # Subtle brass equator wire around miniature Earth
    o_e_eq = create_beveled_ring("Earth_Equator_Wire", 0.398, 0.415, 0.016, mat_brass, col_arm, segs=64, bevel=0.003)
    o_e_eq.parent = o_earth

    # 8. Real HYG Champagne-Gold Star Points orbiting softly around outer celestial halo!
    star_halo = bpy.data.objects.new("HYG_Star_Halo", None)
    star_halo.parent = axis_tilt
    link_obj(star_halo, col_arm)

    star_pts = []
    if os.path.exists(HYG_JSON):
        with open(HYG_JSON) as f:
            hdata = json.load(f)
        bright_stars = [s for s in hdata["stars_sphere"] if s.get("mag", 9.0) <= 3.1][:140]
        for s in bright_stars:
            ex, ey, ez = s["ex"], s["ey"], s["ez"]
            mag = float(s.get("mag", 2.5))
            r_shell = 2.38 + (abs(ex * 17.0) % 0.42)
            rad = max(0.014, min(0.044, 0.038 - mag * 0.007))
            star_pts.append((Vector((ex, ey, ez)) * r_shell, rad))
    o_stars = create_star_points_mesh("HYG_Orbiting_Stars", star_pts, mat_star_gold, col_arm, icosphere_subdiv=1)
    o_stars.parent = star_halo

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, cage, o_earth, star_halo, CENTER_Z


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-only", action="store_true")
    ap.add_argument("--clips", nargs="+", default=["beat02", "beat04"])
    ap.add_argument("--samples", type=int, default=18)
    args = ap.parse_args(argv)

    scene, cam, cage, o_earth, star_halo, CENTER_Z = build_armillary_scene(samples=args.samples)

    if "beat02" in args.clips:
        # 8.5s / 204f: Full museum hero orbit showing pedestal, Horizon, Meridian, tilted Ecliptic Zodiac Band & Earth!
        def update_beat02(idx, total):
            t = idx / (total - 1)
            cage.rotation_euler = (0.0, 0.0, t * math.radians(150.0))
            o_earth.rotation_euler = (0.0, 0.0, t * math.radians(75.0))
            star_halo.rotation_euler = (0.0, 0.0, t * math.radians(45.0))
            star_halo.hide_render = False

            az = lerp(math.radians(-32.0), math.radians(38.0), smootherstep(t))
            dist = lerp(10.2, 9.2, smootherstep(t))
            cam_z = lerp(3.45, 4.35, smootherstep(t))
            cam_loc = Vector((dist * math.sin(az), -dist * math.cos(az), cam_z))
            target = Vector((0.0, 0.0, 2.52))
            aim_camera(cam, cam_loc, target, lens_mm=52.0)

        render_clip(
            scene, 204, update_beat02,
            os.path.join(OUT_DIR, "beat02_armillary_rings.mp4"),
            os.path.join(QA_DIR, "beat02_armillary_rings_contact_sheet.png"),
            preview_only=args.preview_only,
        )

    if "beat04" in args.clips:
        # 7.0s / 168f: Dramatic macro glide weaving right along the spinning golden Ecliptic Zodiac Band + orbiting gold stars!
        def update_beat04(idx, total):
            t = idx / (total - 1)
            cage.rotation_euler = (0.0, 0.0, math.radians(25.0) + t * math.radians(185.0))
            o_earth.rotation_euler = (0.0, 0.0, t * math.radians(95.0))
            star_halo.rotation_euler = (0.0, 0.0, t * math.radians(72.0))
            star_halo.hide_render = False

            # Smooth tight macro arc weaving close to the beveled coral/sage/brass Ecliptic Zodiac Band!
            az = lerp(math.radians(-48.0), math.radians(42.0), smootherstep(t))
            dist = lerp(4.75, 4.25, math.sin(t * math.pi))
            cam_z = CENTER_Z + lerp(-0.55, 0.85, smootherstep(t))
            cam_loc = Vector((dist * math.sin(az), -dist * math.cos(az), cam_z))
            target = Vector((lerp(-0.22, 0.22, smootherstep(t)), 0.0, CENTER_Z + 0.05))
            aim_camera(cam, cam_loc, target, lens_mm=58.0)

        render_clip(
            scene, 168, update_beat04,
            os.path.join(OUT_DIR, "beat04_armillary_orbit.mp4"),
            os.path.join(QA_DIR, "beat04_armillary_orbit_contact_sheet.png"),
            preview_only=args.preview_only,
        )


if __name__ == "__main__":
    main()
