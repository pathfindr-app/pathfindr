"""
Pathfindr Celestial Story Studio — Episode 06: Celestial Globes & Zodiac Atlases
Precision 3D Deep-Teal Enamel & Champagne-Brass Engraved Celestial Globe
Wrapping REAL HYG Stars + REAL 72 Mythological Constellation Vectors from Pathfindr data!
(Blender 5.3 EEVEE, 1080x1920, 24fps, AgX)

Outputs under /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/06-celestial-globes-zodiac-atlases/:
  - video-clips/beat02_celestial_globe.mp4  (8.5s / 204f) + qa/beat02_celestial_globe_contact_sheet.png

CLI args (after `--`):
  --preview-only
  --samples 18
"""

import argparse
import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/tools")
from eevee_studio_lib import (
    reset_scene, get_or_create_collection, link_obj, make_mesh,
    aim_camera, build_sunlit_world, build_sunlit_lights, build_parchment_cyc,
    make_parchment_mat, make_champagne_brass_mat, make_enamel_mat,
    make_espresso_ink_mat, make_emission_mat, create_beveled_ring,
    create_tube_polylines_mesh, create_star_points_mesh,
    smootherstep, lerp, render_clip,
)

EP_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/06-celestial-globes-zodiac-atlases"
OUT_DIR = os.path.join(EP_DIR, "video-clips")
QA_DIR = os.path.join(EP_DIR, "qa")
DATA_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/data"
HYG_JSON = os.path.join(DATA_DIR, "maui_night_2026_12_13_full.json")
CON_JSON = os.path.join(DATA_DIR, "constellation_sphere_vectors.json")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def simplify_sphere_polyline(pts, min_angle_rad=0.022):
    """Keep crisp silhouette points on unit sphere while keeping EEVEE geometry light & fast."""
    if len(pts) <= 2:
        return pts
    out = [pts[0]]
    last = Vector(pts[0])
    for p in pts[1:-1]:
        v = Vector(p)
        if (v - last).length >= min_angle_rad:
            out.append(p)
            last = v
    if (Vector(pts[-1]) - last).length > 1e-4:
        out.append(pts[-1])
    return out


def build_tripod_cradle(col, mat_brass, mat_ivory, mat_coral, mat_sage, mat_espresso, center_z, r_horiz_in, r_horiz_out):
    """Sculpted classical museum tripod cradle with wide engraved brass Horizon Ring & compass shelf."""
    parent = bpy.data.objects.new("Tripod_Cradle", None)
    link_obj(parent, col)

    # 1. Wide Engraved Brass Horizon Ring at center_z
    o_horiz = create_beveled_ring(
        "Globe_Horizon_Ring", r_horiz_in, r_horiz_out, 0.095, mat_brass, col,
        segs=112, bevel=0.012, z_center=center_z
    )
    o_horiz.parent = parent

    # Parchment-ivory inlaid zodiac calendar band flush on top of Horizon Ring
    o_h_inlay = create_beveled_ring(
        "Globe_Horizon_ParchmentInlay", r_horiz_in + 0.055, r_horiz_out - 0.055, 0.018, mat_ivory, col,
        segs=112, bevel=0.003, z_center=center_z + 0.044
    )
    o_h_inlay.parent = parent

    # 72 Crisp espresso degree ticks + 12 zodiac sector dividers on the Horizon Ring
    bm_ht = bmesh.new()
    for i in range(72):
        ang = 2.0 * math.pi * i / 72.0
        is_12 = (i % 6 == 0)
        tl = (r_horiz_out - r_horiz_in - 0.12) if is_12 else 0.085
        tw = 0.020 if is_12 else 0.009
        rm = (0.5 * (r_horiz_in + r_horiz_out)) if is_12 else (r_horiz_in + 0.08 + tl * 0.5)
        mt = (
            Matrix.Translation((0.0, 0.0, center_z + 0.055))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((rm, 0.0, 0.0))
            @ Matrix.Diagonal((tl, tw, 0.008, 1.0))
        )
        bmesh.ops.create_cube(bm_ht, size=1.0, matrix=mt)
    o_ht = make_mesh("Horizon_Calendar_Ticks", bm_ht, mat_espresso, col, smooth=False)
    o_ht.parent = parent

    # 4 Coral & Sage cardinal enamel cabochons on the Horizon Ring
    bm_c = bmesh.new()
    bm_s = bmesh.new()
    for k in range(4):
        ang = k * math.pi * 0.5
        rj = r_horiz_out - 0.032
        mat_j = Matrix.Translation((rj * math.cos(ang), rj * math.sin(ang), center_z + 0.055)) @ Matrix.Diagonal((1.0, 1.0, 0.45, 1.0))
        bmesh.ops.create_icosphere(bm_c if k % 2 == 0 else bm_s, subdivisions=2, radius=0.042, matrix=mat_j)
    make_mesh("Horizon_Coral_Jewels", bm_c, mat_coral, col, smooth=True, angle_deg=45.0).parent = parent
    make_mesh("Horizon_Sage_Jewels", bm_s, mat_sage, col, smooth=True, angle_deg=45.0).parent = parent

    # 2. Three Graceful Turned Classical Tripod Legs (at 120° spacing) + Brass Feet + Lower Compass Shelf!
    r_top_leg = 0.5 * (r_horiz_in + r_horiz_out)
    r_bot_leg = r_horiz_out * 0.88
    bm_legs = bmesh.new()
    bm_feet = bmesh.new()
    for k in range(3):
        az = math.radians(30.0 + k * 120.0)
        ca, sa = math.cos(az), math.sin(az)
        segs = 20
        prev_ring = None
        for i in range(segs + 1):
            t = i / segs
            # Elegant S-scroll cabriole curve from Horizon underside down to floor z=0.06
            z = lerp(center_z - 0.05, 0.06, t)
            r = lerp(r_top_leg, r_bot_leg, t) - 0.24 * math.sin(t * math.pi)
            rad_thick = lerp(0.082, 0.064, t) + 0.020 * math.sin(t * math.pi * 3.0)
            c_pt = Vector((r * ca, r * sa, z))
            ring = []
            for s in range(16):
                a = 2.0 * math.pi * s / 16.0
                off = Vector((math.cos(a) * rad_thick, math.sin(a) * rad_thick, 0.0))
                ring.append(bm_legs.verts.new(c_pt + off))
            if prev_ring is not None:
                for s in range(16):
                    s2 = (s + 1) % 16
                    bm_legs.faces.new((prev_ring[s], prev_ring[s2], ring[s2], ring[s]))
            prev_ring = ring
        # Turned brass paw/bun foot on floor
        bmesh.ops.create_cone(
            bm_feet, cap_ends=True, cap_tris=False, segments=24,
            radius1=0.13, radius2=0.075, depth=0.10,
            matrix=Matrix.Translation((r_bot_leg * ca, r_bot_leg * sa, 0.05))
        )
        # Lower stretcher bar connecting each leg to central compass shelf at z=0.58
        z_str = 0.58
        r_mid_leg = lerp(r_top_leg, r_bot_leg, (center_z - z_str) / (center_z - 0.06)) - 0.24 * math.sin(((center_z - z_str) / (center_z - 0.06)) * math.pi)
        mt_s = (
            Matrix.Translation((0.0, 0.0, z_str))
            @ Matrix.Rotation(az, 4, "Z")
            @ Matrix.Translation((r_mid_leg * 0.5, 0.0, 0.0))
            @ Matrix.Diagonal((r_mid_leg, 0.07, 0.055, 1.0))
        )
        bmesh.ops.create_cube(bm_feet, size=1.0, matrix=mt_s)

    make_mesh("Tripod_Alabaster_Legs", bm_legs, mat_ivory, col, smooth=True, angle_deg=35.0).parent = parent
    make_mesh("Tripod_Brass_Feet_Stretchers", bm_feet, mat_brass, col, smooth=True, angle_deg=32.0).parent = parent

    # Central Lower Brass Compass Rose Medallion on Stretcher Shelf (z = 0.58)
    o_shelf = create_beveled_ring("Tripod_Compass_Base", 0.02, 0.56, 0.09, mat_brass, col, segs=48, bevel=0.012, z_center=0.58)
    o_shelf.parent = parent
    o_shelf_face = create_beveled_ring("Tripod_Compass_Face", 0.01, 0.44, 0.025, mat_ivory, col, segs=48, bevel=0.004, z_center=0.63)
    o_shelf_face.parent = parent

    # Central brass cradle post rising from compass shelf to support bottom of Meridian Ring
    bm_post = bmesh.new()
    post_h = (center_z - 1.56) - 0.63
    if post_h > 0.05:
        bmesh.ops.create_cone(
            bm_post, cap_ends=True, cap_tris=False, segments=28,
            radius1=0.14, radius2=0.11, depth=post_h,
            matrix=Matrix.Translation((0.0, 0.0, 0.63 + post_h * 0.5))
        )
        make_mesh("Meridian_Support_Post", bm_post, mat_brass, col, smooth=True, angle_deg=35.0).parent = parent

    return parent


def build_celestial_globe_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_globe = get_or_create_collection("Celestial_Globe")

    build_sunlit_world(scene, top_hex="#FFFDF7", mid_hex="#FAF3E6", bot_hex="#EFE2CC", strength=1.18)
    build_sunlit_lights(col_lights, scale=1.35, sun_energy=4.1, fill_energy=255.0, rim_energy=230.0, key_angles=(42, 14, -34))

    # Materials
    mat_cyc = make_parchment_mat("Mat_Parchment_Cyc", "#FAF3E6", "#EFE3CE", roughness=0.92, bump_strength=0.04)
    mat_brass = make_champagne_brass_mat("Mat_Globe_Brass", "#E5C67A", "#C49E4E", metallic=0.94, rough_min=0.18, rough_max=0.28)
    mat_ivory = make_parchment_mat("Mat_Ivory_Cradle", "#F8F0E3", "#EAE0CE", roughness=0.52, bump_strength=0.03)
    mat_coral = make_enamel_mat("Mat_Coral_Accent", "#E68473", roughness=0.24, metallic=0.05, coat=0.45)
    mat_sage  = make_enamel_mat("Mat_Sage_Accent", "#8FB8A6", roughness=0.26, metallic=0.05, coat=0.40)
    mat_espresso = make_espresso_ink_mat("Mat_Espresso_Scale", "#2E2421")

    # Deep-Teal Satin-Enamel Celestial Globe Sphere (#0E3B4B with silky satin finish, zero harsh white glare hotspot!)
    mat_teal_globe = make_enamel_mat("Mat_DeepTeal_Enamel_Globe", "#0E3B4B", roughness=0.38, metallic=0.06, coat=0.14, spec=0.24)
    # Gleaming raised champagne-gold inlay & luminous gold star dots on the globe
    mat_gold_inlay = make_champagne_brass_mat("Mat_Gold_Engraving", "#F5D782", "#D9B052", metallic=0.90, rough_min=0.16, rough_max=0.24)
    mat_gold_emiss = make_emission_mat("Mat_Gold_Star_Inlay", "#FFE596", strength=3.4)
    mat_ecl_coral  = make_emission_mat("Mat_Ecliptic_Glow", "#F2A088", strength=1.5)
    mat_grat_gold  = make_emission_mat("Mat_Graticule_Line", "#C6AC6C", strength=0.75)

    build_parchment_cyc(col_stage, mat_cyc, width=20.0, depth=18.0, back_y=7.0, curve_r=3.0, height=13.0, z_floor=0.0)

    CENTER_Z = 2.68
    R_GLOBE = 1.44
    R_MER_IN = 1.50
    R_MER_OUT = 1.66
    R_HORIZ_IN = 1.70
    R_HORIZ_OUT = 2.02

    # 1. Sculpted Classical Tripod Cradle & Engraved Horizon Ring
    build_tripod_cradle(
        col_globe, mat_brass, mat_ivory, mat_coral, mat_sage, mat_espresso,
        CENTER_Z, R_HORIZ_IN, R_HORIZ_OUT
    )

    # 2. Graduated Brushed-Brass Meridian Ring seated inside Horizon Ring
    o_mer = create_beveled_ring("Globe_Meridian_Ring", R_MER_IN, R_MER_OUT, 0.082, mat_brass, col_globe, segs=112, bevel=0.011)
    o_mer.location = Vector((0.0, 0.0, CENTER_Z))
    o_mer.rotation_euler = (math.pi * 0.5, 0.0, 0.0)

    bm_mt = bmesh.new()
    for i in range(72):
        ang = 2.0 * math.pi * i / 72.0
        is_maj = (i % 6 == 0)
        tl = 0.095 if is_maj else 0.052
        tw = 0.016 if is_maj else 0.008
        rm = R_MER_IN + 0.025 + tl * 0.5
        mt = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((rm, 0.0, 0.043))
            @ Matrix.Diagonal((tl, tw, 0.006, 1.0))
        )
        bmesh.ops.create_cube(bm_mt, size=1.0, matrix=mt)
    o_mt = make_mesh("Meridian_Degree_Ticks", bm_mt, mat_espresso, col_globe, smooth=False)
    o_mt.parent = o_mer

    # 3. Inclined Polar Axis Pivot (23.44° axial tilt!)
    axis_pivot = bpy.data.objects.new("Globe_Axis_Pivot", None)
    axis_pivot.location = Vector((0.0, 0.0, CENTER_Z))
    axis_pivot.rotation_euler = (0.0, math.radians(23.44), 0.0)
    link_obj(axis_pivot, col_globe)

    # Polar Axis Brass Pin & Hour Circle Dial at North Pole
    bm_pin = bmesh.new()
    bmesh.ops.create_cone(
        bm_pin, cap_ends=True, cap_tris=False, segments=20,
        radius1=0.032, radius2=0.032, depth=R_MER_OUT * 2.02
    )
    make_mesh("Globe_Polar_Axle", bm_pin, mat_brass, col_globe, smooth=True, angle_deg=32.0).parent = axis_pivot

    o_hour = create_beveled_ring("Globe_Hour_Circle", 0.06, 0.24, 0.03, mat_brass, col_globe, segs=48, bevel=0.005, z_center=R_GLOBE + 0.04)
    o_hour.parent = axis_pivot

    # 4. SPINNING DEEP-TEAL ENAMEL CELESTIAL GLOBE WITH REAL HYG STARS + REAL CONSTELLATION VECTORS!
    globe_spin = bpy.data.objects.new("Globe_Spin_Assembly", None)
    globe_spin.parent = axis_pivot
    link_obj(globe_spin, col_globe)

    # High-resolution smooth enamel sphere
    bm_sph = bmesh.new()
    bmesh.ops.create_uvsphere(bm_sph, u_segments=96, v_segments=64, radius=R_GLOBE)
    o_sphere = make_mesh("Celestial_Globe_Sphere", bm_sph, mat_teal_globe, col_globe, smooth=True, angle_deg=60.0)
    o_sphere.parent = globe_spin

    # Load REAL HYG stars + ecliptic + equator + asterisms + RA/Dec graticule
    star_pts = []
    ecl_polylines = []
    grat_polylines = []
    asterism_polylines = []

    if os.path.exists(HYG_JSON):
        with open(HYG_JSON) as f:
            hdata = json.load(f)

        # Bright real HYG stars (mag <= 4.6 -> ~750 crisp golden stars across the entire 3D sphere!)
        for s in hdata.get("stars_sphere", []):
            mag = float(s.get("mag", 9.0))
            if mag > 4.6:
                continue
            v = Vector((s["ex"], s["ey"], s["ez"])).normalized()
            rad = max(0.009, min(0.034, 0.032 - mag * 0.0052))
            star_pts.append((v * (R_GLOBE + 0.006), rad))

        # Real Ecliptic circle
        ecl_raw = hdata.get("ecliptic_sphere", {}).get("polyline", [])
        if ecl_raw:
            ecl_pts = [Vector((p[0], p[1], p[2])).normalized() * (R_GLOBE + 0.007) for p in ecl_raw[::4]]
            ecl_polylines.append(ecl_pts)

        # Real Celestial Equator + RA/Dec graticule (every 30 deg RA, dec = -60, -30, 0, +30, +60)
        for ra_deg in range(0, 360, 30):
            ra = math.radians(ra_deg)
            line = []
            for dec_deg in range(-75, 76, 5):
                dec = math.radians(dec_deg)
                v = Vector((math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)))
                line.append(v * (R_GLOBE + 0.003))
            grat_polylines.append(line)
        for dec_deg in (-60, -30, 0, 30, 60):
            dec = math.radians(dec_deg)
            line = []
            for ra_deg in range(0, 361, 5):
                ra = math.radians(ra_deg)
                v = Vector((math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)))
                line.append(v * (R_GLOBE + 0.003))
            grat_polylines.append(line)

        # Real Asterism Stick Lines (84 constellations!)
        for ast in hdata.get("asterism_lines_sphere", []):
            for seg in ast.get("segments", []):
                if len(seg) >= 2:
                    poly = [Vector((pt[0], pt[1], pt[2])).normalized() * (R_GLOBE + 0.005) for pt in seg]
                    asterism_polylines.append(poly)

    # Load REAL 72 Mythological Constellation Vector Figures from constellation_sphere_vectors.json!
    con_art_polylines = []
    con_art_closed = []
    if os.path.exists(CON_JSON):
        with open(CON_JSON) as f:
            cdata = json.load(f)
        for con in cdata.get("constellations", []):
            for st in con.get("strokes", []):
                # Use primary contours & crisp detail strokes, simplified cleanly for sphere wrapping
                w_type = st.get("weight", "")
                pts_raw = st.get("points", [])
                if len(pts_raw) < 2:
                    continue
                if w_type == "primary_contour" or len(pts_raw) >= 12:
                    simp = simplify_sphere_polyline(pts_raw, min_angle_rad=0.028)
                    if len(simp) >= 2:
                        poly = [Vector((p[0], p[1], p[2])).normalized() * (R_GLOBE + 0.0045) for p in simp]
                        con_art_polylines.append(poly)
                        con_art_closed.append(bool(st.get("closed", False)))

    print(f"[Ep06 Globe] Wrapped {len(star_pts)} HYG stars, {len(con_art_polylines)} constellation vector strokes, {len(asterism_polylines)} asterisms", flush=True)

    if star_pts:
        o_stars = create_star_points_mesh("Globe_HYG_Stars", star_pts, mat_gold_emiss, col_globe, icosphere_subdiv=1)
        o_stars.parent = globe_spin
    if con_art_polylines:
        o_con_art = create_tube_polylines_mesh(
            "Globe_Constellation_Vectors", con_art_polylines, 0.0048, mat_gold_inlay, col_globe,
            sides=4, closed_flags=con_art_closed
        )
        o_con_art.parent = globe_spin
    if asterism_polylines:
        o_ast = create_tube_polylines_mesh("Globe_Asterisms", asterism_polylines, 0.0035, mat_gold_emiss, col_globe, sides=4)
        o_ast.parent = globe_spin
    if ecl_polylines:
        o_ecl = create_tube_polylines_mesh("Globe_Ecliptic_Arc", ecl_polylines, 0.0095, mat_ecl_coral, col_globe, sides=6, closed_flags=[True])
        o_ecl.parent = globe_spin
    if grat_polylines:
        o_grat = create_tube_polylines_mesh("Globe_Graticule", grat_polylines, 0.0028, mat_grat_gold, col_globe, sides=4)
        o_grat.parent = globe_spin

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, globe_spin, CENTER_Z


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-only", action="store_true")
    ap.add_argument("--samples", type=int, default=18)
    args = ap.parse_args(argv)

    scene, cam, globe_spin, CENTER_Z = build_celestial_globe_scene(samples=args.samples)

    # 8.5s / 204f: Gleaming Celestial Globe rotates smoothly showing Orion, Taurus, Gemini, Leo, Pegasus & real HYG stars!
    def update_beat02(idx, total):
        t = idx / (total - 1)
        # Start facing Orion/Taurus (~RA 80° -> facing -Y camera!) and sweep smoothly 175° around the heavens!
        start_rot = math.radians(-165.0)
        globe_spin.rotation_euler = (0.0, 0.0, start_rot + t * math.radians(175.0))

        # Sculptural museum hero orbit: starts framing full tripod + globe -> glides smoothly closer to engraved stars & vectors!
        az = lerp(math.radians(-28.0), math.radians(32.0), smootherstep(t))
        dist = lerp(9.8, 6.8, smootherstep(t))
        cam_z = lerp(2.85, 3.30, smootherstep(t))
        target_z = lerp(2.15, 2.66, smootherstep(t))
        cam_loc = Vector((dist * math.sin(az), -dist * math.cos(az), cam_z))
        aim_camera(cam, cam_loc, Vector((0.0, 0.0, target_z)), lens_mm=52.0)

    render_clip(
        scene, 204, update_beat02,
        os.path.join(OUT_DIR, "beat02_celestial_globe.mp4"),
        os.path.join(QA_DIR, "beat02_celestial_globe_contact_sheet.png"),
        preview_only=args.preview_only,
    )


if __name__ == "__main__":
    main()
