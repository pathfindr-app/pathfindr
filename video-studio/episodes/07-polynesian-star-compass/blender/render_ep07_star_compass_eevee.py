"""
Pathfindr Celestial Story Studio — Episode 07: The Polynesian Star Compass (Kūkulu)
1. beat03_star_compass.mp4 (8.5s / 204f): 32-House Koa, Ivory Shell & Champagne-Brass Star Compass + Rising/Setting Star Arcs
2. beat05_maui_relief_stars.mp4 (6.5s / 156f): Sunlit 3/4 Editorial Glide over Maui 1942 3D Relief Print + Shimmering Celestial Stars above Haleakalā
(Blender 5.3 EEVEE, 1080x1920, 24fps, AgX)

CLI args (after `--`):
  --preview-only
  --clips beat03 beat05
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
    hex_to_linear, smootherstep, lerp, render_clip,
)

EP_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/07-polynesian-star-compass"
OUT_DIR = os.path.join(EP_DIR, "video-clips")
QA_DIR = os.path.join(EP_DIR, "qa")
MAUI_PRINT_PATH = "/Users/bradleyarakaki/Desktop/Pathfindr/output/prodigi-ready-2026-12-11/maui-1942-geology-v2/maui-1942-geology-v2-16x12-unframed.jpg"
HYG_JSON = "/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/data/maui_night_2026_12_13_full.json"
FONT_GARAMOND = "/Users/bradleyarakaki/Desktop/Pathfindr/output/heavens-variants/design-a/assets/fonts/EBGaramond.ttf"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


# ===========================================================================
# BEAT 03: 32-HOUSE HAWAIIAN STAR COMPASS (KŪKULU) OVER PACIFIC SWELLS
# ===========================================================================
def make_koa_wood_mat(name="Mat_Pale_Koa_Wood"):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.42
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.25

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.5, 6.5, 1.5)
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "RINGS"
    wave.inputs["Scale"].default_value = 2.8
    wave.inputs["Distortion"].default_value = 4.2
    wave.inputs["Detail"].default_value = 3.0

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear("#DFB889")  # sunlit pale honey koa
    mix_c.inputs["B"].default_value = hex_to_linear("#B98452")  # warm golden koa grain

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.05
    bump.inputs["Distance"].default_value = 0.004

    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nt.links.new(wave.outputs["Fac"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def make_pastel_ocean_mat(name="Mat_Pacific_Periwinkle"):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.30
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.32
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 2.2
    n.inputs["Detail"].default_value = 3.0
    n.inputs["Roughness"].default_value = 0.55

    mix_c = nt.nodes.new("ShaderNodeMix")
    mix_c.data_type = "RGBA"
    mix_c.inputs["A"].default_value = hex_to_linear("#9EB3E0")  # sunlit pastel periwinkle Pacific
    mix_c.inputs["B"].default_value = hex_to_linear("#8EB7B4")  # gentle sage-aqua swell trough

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.02

    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    nt.links.new(n.outputs["Fac"], mix_c.inputs["Factor"])
    nt.links.new(mix_c.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(n.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def create_textured_cardinal_plaque(name, png_path, loc, width, height, rot_z, tilt_x, mat_edge, col, thickness=0.042):
    """Build a crisp archival cream plaque with Pillow-rendered EBGaramond PNG mapped 100% right-side up."""
    mat_face = bpy.data.materials.new(f"Mat_{name}_Face")
    mat_face.use_nodes = True
    nt = mat_face.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.05  # Matte archival card, zero glare

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(png_path, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img
    tex.extension = "EXTEND"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    hw, hh, ht = width * 0.5, height * 0.5, thickness * 0.5

    vb0 = bm.verts.new((-hw, -hh, -ht))
    vb1 = bm.verts.new(( hw, -hh, -ht))
    vb2 = bm.verts.new(( hw,  hh, -ht))
    vb3 = bm.verts.new((-hw,  hh, -ht))

    vt0 = bm.verts.new((-hw, -hh,  ht))
    vt1 = bm.verts.new(( hw, -hh,  ht))
    vt2 = bm.verts.new(( hw,  hh,  ht))
    vt3 = bm.verts.new((-hw,  hh,  ht))

    # Top face mapped (0,0) bottom-left (-X,-Y) -> (1,1) top-right (+X,+Y): 100% right-side up facing -Y camera!
    f_top = bm.faces.new((vt0, vt1, vt2, vt3))
    f_top.material_index = 0
    for loop, uv in zip(f_top.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv

    for f_side in [
        bm.faces.new((vb0, vb1, vt1, vt0)),
        bm.faces.new((vb1, vb2, vt2, vt1)),
        bm.faces.new((vb2, vb3, vt3, vt2)),
        bm.faces.new((vb3, vb0, vt0, vt3)),
        bm.faces.new((vb3, vb2, vb1, vb0)),
    ]:
        f_side.material_index = 1

    o = make_mesh(name, bm, mat_face, col, smooth=False)
    o.data.materials.append(mat_edge)
    o.location = Vector(loc)
    o.rotation_euler = Euler((tilt_x, 0.0, rot_z), "XYZ")
    return o


def build_star_compass_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_comp = get_or_create_collection("Star_Compass")

    # Bright sunlit Hawaiian morning sky fading warm parchment -> soft pastel periwinkle zenith!
    build_sunlit_world(scene, top_hex="#DDE6F8", mid_hex="#FAF3E6", bot_hex="#F4E9D8", strength=1.22)
    build_sunlit_lights(col_lights, scale=1.6, sun_energy=4.2, fill_energy=260.0, rim_energy=220.0, key_angles=(46, 12, -32))

    # Materials
    mat_koa = make_koa_wood_mat("Mat_Pale_Koa")
    mat_brass = make_champagne_brass_mat("Mat_Compass_Brass", "#E5C67A", "#C49E4E", metallic=0.94, rough_min=0.19, rough_max=0.29)
    mat_shell = make_parchment_mat("Mat_Ivory_Shell", "#FCF7EE", "#EFE5D3", roughness=0.34, bump_strength=0.03)
    mat_coral = make_enamel_mat("Mat_Cardinal_Coral", "#E68473", roughness=0.24, metallic=0.05, coat=0.45)
    mat_sage  = make_enamel_mat("Mat_Compass_Sage", "#8FB8A6", roughness=0.28, metallic=0.05, coat=0.35)
    mat_espresso = make_espresso_ink_mat("Mat_Cardinal_Ink", "#2E2421")
    mat_ocean = make_pastel_ocean_mat("Mat_Pacific_Swells")
    mat_arc_gold = make_emission_mat("Mat_Star_Arc_Gold", "#EBB844", strength=2.6)
    mat_star_bright = make_emission_mat("Mat_Star_Beacon", "#FFE89A", strength=6.5)
    mat_hokupaa = make_emission_mat("Mat_Hokupaa_Star", "#FFD86B", strength=7.5)
    mat_card_glow = make_emission_mat("Mat_Cardinal_Beacon", "#FFD87A", strength=3.4)

    font_obj = None
    if os.path.exists(FONT_GARAMOND):
        try:
            font_obj = bpy.data.fonts.load(FONT_GARAMOND)
        except Exception:
            font_obj = None

    # 1. Sculpted Sunlit Pastel-Periwinkle Pacific Swells Ocean Plane (animated gently!)
    bm_sea = bmesh.new()
    nx, ny = 48, 48
    span = 26.0
    grid = []
    for iy in range(ny + 1):
        row = []
        y = -span * 0.5 + span * (iy / ny)
        for ix in range(nx + 1):
            x = -span * 0.5 + span * (ix / nx)
            z = -0.58 + 0.12 * math.sin(x * 0.55 + y * 0.35) + 0.08 * math.cos(x * 0.30 - y * 0.65)
            row.append(bm_sea.verts.new((x, y, z)))
        grid.append(row)
    for iy in range(ny):
        for ix in range(nx):
            bm_sea.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    o_ocean = make_mesh("Pacific_Swells", bm_sea, mat_ocean, col_stage, smooth=True, angle_deg=60.0)

    # 2. Floating 32-House Hawaiian Star Compass (Kūkulu) Root (floats gracefully at z = 0.0!)
    comp_root = bpy.data.objects.new("Kukulu_Star_Compass", None)
    link_obj(comp_root, col_comp)

    R_OUT = 2.48
    R_IN  = 1.66
    R_MID = 0.5 * (R_IN + R_OUT)

    # Outer & inner champagne-brass rim bands framing the pale koa deck
    create_beveled_ring("Compass_Brass_Outer", R_OUT - 0.07, R_OUT + 0.04, 0.14, mat_brass, col_comp, segs=128, bevel=0.014).parent = comp_root
    create_beveled_ring("Compass_Koa_Deck",    R_IN + 0.04,  R_OUT - 0.06, 0.12, mat_koa,   col_comp, segs=128, bevel=0.012).parent = comp_root
    create_beveled_ring("Compass_Brass_Inner", R_IN - 0.04,  R_IN + 0.05,  0.14, mat_brass, col_comp, segs=128, bevel=0.014).parent = comp_root

    # Inner ivory-shell water-horizon inlay ring
    create_beveled_ring("Compass_Shell_Ring", R_IN + 0.16, R_IN + 0.25, 0.024, mat_shell, col_comp, segs=128, bevel=0.004, z_center=0.060).parent = comp_root

    # EXACTLY 32 Radial Horizon Houses (every 11.25 degrees = 360/32!)
    bm_div = bmesh.new()
    bm_shells = bmesh.new()
    for i in range(32):
        # Divider boundary between houses (shifted by half-house so house 0 is centered on +Y North ʻĀKAU!)
        ang_div = math.pi * 0.5 + (i - 0.5) * (2.0 * math.pi / 32.0)
        is_card_bound = (i % 8 == 0) or ((i - 1) % 8 == 0)
        div_w = 0.022 if is_card_bound else 0.012
        mt = (
            Matrix.Rotation(ang_div, 4, "Z")
            @ Matrix.Translation((R_MID, 0.0, 0.064))
            @ Matrix.Diagonal((R_OUT - R_IN - 0.12, div_w, 0.014, 1.0))
        )
        bmesh.ops.create_cube(bm_div, size=1.0, matrix=mt)

        # House center (i = 0 -> +Y North ʻĀKAU, i = 8 -> +X East HIKINA, i = 16 -> -Y South HEMA, i = 24 -> -X West KOMOHANA!)
        ang_h = math.pi * 0.5 - i * (2.0 * math.pi / 32.0)
        is_card = (i % 8 == 0)
        is_quad = (i % 4 == 0) and not is_card
        r_stone = R_MID + 0.10
        if not is_card:
            # Sculpted ivory shell house marker stone (like real Mau Piailug shell cairns!)
            s_rad = 0.068 if is_quad else 0.048
            s_h   = 0.055 if is_quad else 0.036
            bmesh.ops.create_icosphere(
                bm_shells, subdivisions=2, radius=s_rad,
                matrix=Matrix.Translation((r_stone * math.cos(ang_h), r_stone * math.sin(ang_h), 0.072))
                @ Matrix.Diagonal((1.0, 1.0, s_h / s_rad, 1.0))
            )
    make_mesh("Compass_32_House_Dividers", bm_div, mat_brass, col_comp, smooth=False).parent = comp_root
    make_mesh("Compass_Ivory_Shell_Stones", bm_shells, mat_shell, col_comp, smooth=True, angle_deg=45.0).parent = comp_root

    # 4 GLOWING CARDINAL MARKERS (ʻĀKAU, HIKINA, HEMA, KOMOHANA) + Crisp Archival EBGaramond PNG Plaques!
    # Coordinate convention: +Y = North (ʻĀKAU), +X = East (HIKINA), -Y = South (HEMA), -X = West (KOMOHANA)
    PLAQUE_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/07-polynesian-star-compass/blender/plaques"
    cardinals = [
        # (tag, dx, dy, dist_off, z_pos, w, h, rot_z, tilt_x)
        ("AKAU",     0.0,  1.0, 0.44, 0.14, 1.18, 0.354,  0.0,            math.radians(18.0)), # North (+Y), angled cleanly toward camera!
        ("HIKINA",   1.0,  0.0, 0.34, 0.08, 1.00, 0.300, -math.pi * 0.5,  0.0),                # East (+X)
        ("HEMA",     0.0, -1.0, 0.34, 0.08, 1.06, 0.318,  0.0,            math.radians(8.0)),  # South (-Y), right-side up in foreground!
        ("KOMOHANA",-1.0,  0.0, 0.34, 0.08, 1.00, 0.300,  math.pi * 0.5,  0.0),                # West (-X)
    ]
    bm_c_base = bmesh.new()
    bm_c_glow = bmesh.new()
    for tag, dx, dy, dist_off, z_pos, pw, ph, rot_z, tilt_x in cardinals:
        px, py = dx * (R_OUT + dist_off), dy * (R_OUT + dist_off)
        ang = math.atan2(dy, dx)
        # Raised ivory cardinal prow marker on deck
        mt_p = (
            Matrix.Translation((dx * (R_MID + 0.06), dy * (R_MID + 0.06), 0.095))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Diagonal((0.26, 0.13, 0.075, 1.0))
        )
        bmesh.ops.create_cube(bm_c_base, size=1.0, matrix=mt_p)
        # Luminous golden beacon crystal atop cardinal marker
        bmesh.ops.create_icosphere(
            bm_c_glow, subdivisions=2, radius=0.068,
            matrix=Matrix.Translation((dx * (R_MID + 0.06), dy * (R_MID + 0.06), 0.155))
        )
        # Crisp high-res Pillow EBGaramond archival plaque mapped 100% right-side up!
        png_path = os.path.join(PLAQUE_DIR, f"plaque_{tag}.png")
        o_plaque = create_textured_cardinal_plaque(
            f"Plaque_{tag}", png_path, (px, py, z_pos), pw, ph, rot_z, tilt_x, mat_brass, col_comp
        )
        o_plaque.parent = comp_root

    make_mesh("Cardinal_Deck_Markers", bm_c_base, mat_shell, col_comp, smooth=True, angle_deg=30.0).parent = comp_root
    make_mesh("Cardinal_Glowing_Beacons", bm_c_glow, mat_card_glow, col_comp, smooth=True, angle_deg=60.0).parent = comp_root

    # 3. Miniature Sculpted Double-Hull Voyaging Canoe (Waʻa Kaulua) at Exact Center!
    canoe_root = bpy.data.objects.new("Waa_Kaulua_Canoe", None)
    canoe_root.parent = comp_root
    link_obj(canoe_root, col_comp)

    bm_hulls = bmesh.new()
    for sx in (-0.24, 0.24):
        # Curved hull along Y axis pointing North-Northeast
        segs = 14
        prev_ring = None
        for i in range(segs + 1):
            u = i / segs
            y = lerp(-0.78, 0.78, u)
            taper = math.sin(u * math.pi) ** 0.75
            z_keel = -0.04 + 0.14 * ((u - 0.5) * 2.0) ** 2
            w = 0.09 * taper
            h = 0.10 * taper
            pts_c = [
                (sx, y, z_keel),
                (sx + w, y, z_keel + h),
                (sx, y, z_keel + h * 1.1),
                (sx - w, y, z_keel + h),
            ]
            ring = [bm_hulls.verts.new(p) for p in pts_c]
            if prev_ring is not None:
                for k in range(4):
                    k2 = (k + 1) % 4
                    bm_hulls.faces.new((prev_ring[k], prev_ring[k2], ring[k2], ring[k]))
            prev_ring = ring
    # Crossbeams (ʻiako) + deck platform
    for y_bar in (-0.28, 0.0, 0.28):
        bmesh.ops.create_cube(
            bm_hulls, size=1.0,
            matrix=Matrix.Translation((0.0, y_bar, 0.075)) @ Matrix.Diagonal((0.54, 0.045, 0.032, 1.0))
        )
    bmesh.ops.create_cube(
        bm_hulls, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, 0.095)) @ Matrix.Diagonal((0.38, 0.66, 0.025, 1.0))
    )
    make_mesh("Canoe_Koa_Hulls", bm_hulls, mat_koa, col_comp, smooth=True, angle_deg=35.0).parent = canoe_root

    # Twin Crab-Claw Cream-Parchment Sails + Brass Masts (compact low profile so ʻĀKAU North plaque is 100% unobstructed!)
    bm_masts = bmesh.new()
    bm_sails = bmesh.new()
    for y_m, h_m in ((0.18, 0.44), (-0.18, 0.36)):
        bmesh.ops.create_cone(
            bm_masts, cap_ends=True, cap_tris=False, segments=12,
            radius1=0.015, radius2=0.010, depth=h_m,
            matrix=Matrix.Translation((0.0, y_m, 0.10 + h_m * 0.5))
        )
        # Sculpted triangular crab-claw sail billowing gracefully
        v0 = bm_sails.verts.new((0.0, y_m + 0.02, 0.16))
        v1 = bm_sails.verts.new((0.12, y_m - 0.10, 0.16 + h_m * 0.52))
        v2 = bm_sails.verts.new((0.03, y_m - 0.04, 0.16 + h_m * 0.96))
        v3 = bm_sails.verts.new((0.14, y_m - 0.22, 0.22 + h_m * 0.45))
        bm_sails.faces.new((v0, v1, v2))
        bm_sails.faces.new((v0, v3, v1))
    make_mesh("Canoe_Brass_Masts", bm_masts, mat_brass, col_comp, smooth=True, angle_deg=45.0).parent = canoe_root
    make_mesh("Canoe_Parchment_Sails", bm_sails, mat_shell, col_comp, smooth=True, angle_deg=60.0).parent = canoe_root

    # 4. LUMINOUS GOLDEN RISING/SETTING STAR AZIMUTH ARCS ACROSS THE DOME!
    # Accurate Hawaiian latitude = +20.8° N!
    # A star of declination δ rises/sets at azimuth offset from East/West and arcs across dome radius R_DOME!
    R_DOME = 2.26
    lat = math.radians(20.8)

    def celestial_dome_point(dec_deg, hour_ang_rad):
        """Convert declination & hour angle at Maui lat=20.8°N to local dome (East=+X, North=+Y, Up=+Z)."""
        dec = math.radians(dec_deg)
        sin_alt = math.sin(lat) * math.sin(dec) + math.cos(lat) * math.cos(dec) * math.cos(hour_ang_rad)
        alt = math.asin(max(-1.0, min(1.0, sin_alt)))
        if alt < 0.0:
            return None
        cos_alt = max(1e-5, math.cos(alt))
        sin_az = -math.cos(dec) * math.sin(hour_ang_rad) / cos_alt
        cos_az = (math.sin(dec) - math.sin(lat) * sin_alt) / (math.cos(lat) * cos_alt)
        az = math.atan2(sin_az, cos_az)  # 0 = North (+Y), pi/2 = East (+X)
        x = R_DOME * math.cos(alt) * math.sin(az)
        y = R_DOME * math.cos(alt) * math.cos(az)
        z = R_DOME * math.sin(alt) + 0.08
        return Vector((x, y, z))

    # Build 5 iconic Hawaiian wayfinding star paths!
    # 1. Hōkūleʻa (Arcturus, dec = +19.2° -> passes right over Hawaiʻi zenith!)
    # 2. Makaliʻi (Pleiades, dec = +24.1°)
    # 3. Kauluakoko (Betelgeuse, dec = +7.4°)
    # 4. Hōkūloa / Sirius (dec = -16.7°)
    # 5. Nā Hiku / North Circumpolar arc (dec = +55°)
    star_paths_def = [
        ("Hokulea_Zenith",   19.2, 0.022),
        ("Makalii",          24.1, 0.014),
        ("Kauluakoko",        7.4, 0.014),
        ("Sirius_South",    -16.7, 0.014),
        ("NaHiku_North",     52.0, 0.012),
    ]

    arc_polylines = []
    arc_samplers = []
    for name_arc, dec_deg, r_tube in star_paths_def:
        pts = []
        ha_vals = []
        for i in range(96):
            ha = lerp(-math.pi * 0.92, math.pi * 0.92, i / 95.0)
            p = celestial_dome_point(dec_deg, ha)
            if p is not None:
                pts.append(p)
                ha_vals.append(ha)
        if len(pts) >= 4:
            arc_polylines.append(pts)
            arc_samplers.append((name_arc, pts))

    o_arcs = create_tube_polylines_mesh("Golden_Star_Azimuth_Arcs", arc_polylines, 0.016, mat_arc_gold, col_comp, sides=6)
    o_arcs.parent = comp_root

    # Hōkūpaʻa (North Star / Polaris) fixed radiant beacon floating cleanly at alt = 20.8° due North (+Y) above ʻĀKAU!
    p_hokupaa = Vector((0.0, R_DOME * math.cos(lat), R_DOME * math.sin(lat) + 0.22))
    bm_hp = bmesh.new()
    bmesh.ops.create_icosphere(bm_hp, subdivisions=2, radius=0.095, matrix=Matrix.Translation(p_hokupaa))
    make_mesh("Star_Hokupaa_Polaris", bm_hp, mat_hokupaa, col_comp, smooth=True, angle_deg=60.0).parent = comp_root

    # Animated gliding golden star orbs riding along each rising/setting star azimuth arc!
    gliding_stars = []
    for idx_s, (name_arc, pts) in enumerate(arc_samplers):
        bm_gs = bmesh.new()
        rad_s = 0.095 if idx_s == 0 else 0.062  # Hōkūleʻa zenith star largest & brightest!
        bmesh.ops.create_icosphere(bm_gs, subdivisions=2, radius=rad_s)
        o_gs = make_mesh(f"Gliding_Star_{name_arc}", bm_gs, mat_star_bright, col_comp, smooth=True, angle_deg=60.0)
        o_gs.parent = comp_root
        gliding_stars.append((o_gs, pts, idx_s))

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, comp_root, canoe_root, o_ocean, gliding_stars


# ===========================================================================
# BEAT 05: SUNLIT 3/4 GLIDE OVER MAUI 1942 3D RELIEF + SHIMMERING STARS
# ===========================================================================
def build_maui_relief_stars_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_map = get_or_create_collection("Maui_Relief_Print")

    build_sunlit_world(scene, top_hex="#FFFDF7", mid_hex="#FAF3E6", bot_hex="#EFE2CC", strength=1.18)
    # Soft editorial raking daylight — ZERO direct mirror glare onto the flat matte print!
    build_sunlit_lights(col_lights, scale=1.35, sun_energy=3.7, fill_energy=240.0, rim_energy=150.0, key_angles=(48, 18, -38))

    # Warm Sunlit Linen Desk Material
    mat_linen = make_parchment_mat("Mat_Warm_Linen_Desk", "#F6ECDC", "#E9D9BF", roughness=0.90, bump_strength=0.07)
    mat_paper_edge = make_parchment_mat("Mat_Cotton_Rag_Edge", "#FAF4E8", "#EFE4D0", roughness=0.92, bump_strength=0.04)
    mat_brass = make_champagne_brass_mat("Mat_Drafting_Brass", "#E4C578", "#C49E4E", metallic=0.94, rough_min=0.19, rough_max=0.28)
    mat_star_gold = make_emission_mat("Mat_Haleakala_Stars", "#EAB948", strength=3.4)
    mat_meridian_gold = make_emission_mat("Mat_Haleakala_Meridians", "#D4A742", strength=1.8)

    # 1. Warm Sunlit Linen Desk Surface (y in [-7, 7], x in [-8, 8], z = 0)
    bm_desk = bmesh.new()
    bmesh.ops.create_cube(
        bm_desk, size=1.0,
        matrix=Matrix.Translation((0.0, 0.0, -0.05)) @ Matrix.Diagonal((18.0, 18.0, 0.10, 1.0))
    )
    make_mesh("Warm_Linen_Desk", bm_desk, mat_linen, col_stage, smooth=False)

    # 2. Pathfindr Flagship maui-1942-geology-v2-16x12-unframed.jpg (EXACT 4:3 = 4.00 x 3.00, matte cotton paper, ZERO glare!)
    W_PRINT = 4.00
    H_PRINT = 3.00  # exact 4:3 matching 4800x3600!
    T_PRINT = 0.022

    mat_maui = bpy.data.materials.new("Mat_Maui_1942_Matte_Cotton")
    mat_maui.use_nodes = True
    nt = mat_maui.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.94
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.04  # ZERO glare on matte archival cotton rag!

    tex_img = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(MAUI_PRINT_PATH, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex_img.image = img
    tex_img.extension = "EXTEND"

    # Subtle archival cotton paper grain bump
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_p = nt.nodes.new("ShaderNodeTexNoise")
    n_p.inputs["Scale"].default_value = 65.0
    n_p.inputs["Detail"].default_value = 3.0
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.025
    bump.inputs["Distance"].default_value = 0.002

    nt.links.new(tex_img.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tc.outputs["Object"], n_p.inputs["Vector"])
    nt.links.new(n_p.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Build thick museum sheet mesh with exact planar top UVs [0,1]x[0,1]
    bm_p = bmesh.new()
    uv_layer = bm_p.loops.layers.uv.new("UVMap")
    hw, hh = W_PRINT * 0.5, H_PRINT * 0.5
    v_b0 = bm_p.verts.new((-hw, -hh, 0.001))
    v_b1 = bm_p.verts.new(( hw, -hh, 0.001))
    v_b2 = bm_p.verts.new(( hw,  hh, 0.001))
    v_b3 = bm_p.verts.new((-hw,  hh, 0.001))

    v_t0 = bm_p.verts.new((-hw, -hh, T_PRINT))
    v_t1 = bm_p.verts.new(( hw, -hh, T_PRINT))
    v_t2 = bm_p.verts.new(( hw,  hh, T_PRINT))
    v_t3 = bm_p.verts.new((-hw,  hh, T_PRINT))

    f_top = bm_p.faces.new((v_t0, v_t1, v_t2, v_t3))
    f_top.material_index = 0
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(f_top.loops, uvs):
        loop[uv_layer].uv = uv

    for f_side in [
        bm_p.faces.new((v_b0, v_b1, v_t1, v_t0)),
        bm_p.faces.new((v_b1, v_b2, v_t2, v_t1)),
        bm_p.faces.new((v_b2, v_b3, v_t3, v_t2)),
        bm_p.faces.new((v_b3, v_b0, v_t0, v_t3)),
        bm_p.faces.new((v_b3, v_b2, v_b1, v_b0)),
    ]:
        f_side.material_index = 1

    o_print = make_mesh("Maui_1942_Geology_Print", bm_p, mat_maui, col_map, smooth=False)
    o_print.data.materials.append(mat_paper_edge)

    # 3. Delicate Brass Cartographer's Dividers resting on linen desk beside the print (pure editorial craft!)
    bm_div = bmesh.new()
    # Hinge head + two slender tapered legs off lower-right corner
    div_origin = Vector((2.32, -1.15, 0.045))
    bmesh.ops.create_cone(
        bm_div, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.07, radius2=0.07, depth=0.055,
        matrix=Matrix.Translation(div_origin)
    )
    for ang_deg in (25.0, 48.0):
        ang = math.radians(ang_deg)
        mt_l = (
            Matrix.Translation(div_origin)
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((0.0, 0.62, 0.0))
            @ Matrix.Rotation(-math.pi * 0.5, 4, "X")
        )
        bmesh.ops.create_cone(bm_div, cap_ends=True, cap_tris=False, segments=12, radius1=0.026, radius2=0.004, depth=1.22, matrix=mt_l)
    make_mesh("Cartographer_Brass_Dividers", bm_div, mat_brass, col_map, smooth=True, angle_deg=32.0)

    # 4. DELICATE CHAMPAGNE-GOLD CELESTIAL STAR POINTS & MERIDIAN LINES SHIMMERING ABOVE HALEAKALĀ!
    # Haleakalā summit sits slightly right-of-center on Maui (~x = +0.58, y = -0.10 on our 4x3 sheet!)
    HALEAKALA = Vector((0.52, -0.08, 0.03))
    sky_root = bpy.data.objects.new("Haleakala_Celestial_Halo", None)
    sky_root.location = HALEAKALA
    link_obj(sky_root, col_map)

    # Delicate luminous champagne-gold meridian & celestial elevation dome arcs hovering softly above Haleakalā!
    meridian_polylines = []
    R_HALO = 1.65
    # 3 sweeping meridian arcs arching over the summit
    for az_deg in (-35.0, 12.0, 58.0):
        az = math.radians(az_deg)
        poly = []
        for i in range(41):
            elev = lerp(math.radians(10.0), math.radians(170.0), i / 40.0)
            r_xy = R_HALO * math.cos(elev)
            z_arc = 0.14 + 0.92 * math.sin(elev)
            poly.append(Vector((r_xy * math.cos(az), r_xy * math.sin(az), z_arc)))
        meridian_polylines.append(poly)
    # 2 delicate concentric horizon/altitude rings floating above Haleakalā
    for r_ring, z_ring in ((0.68, 0.24), (1.28, 0.42)):
        poly = [
            Vector((r_ring * math.cos(2.0 * math.pi * i / 64.0), r_ring * math.sin(2.0 * math.pi * i / 64.0), z_ring))
            for i in range(65)
        ]
        meridian_polylines.append(poly)

    o_meridians = create_tube_polylines_mesh("Haleakala_Gold_Meridians", meridian_polylines, 0.0065, mat_meridian_gold, col_map, sides=6)
    o_meridians.parent = sky_root

    # Real Maui night zenith stars projected into a graceful hovering constellation canopy above Haleakalā!
    star_pts = []
    ast_lines = []
    if os.path.exists(HYG_JSON):
        with open(HYG_JSON) as f:
            hdata = json.load(f)
        # Filter northern/equatorial bright Maui zenith stars (dec in [-15°, +55°], mag <= 3.6)
        zenith_stars = [
            s for s in hdata.get("stars_sphere", [])
            if -18.0 <= s.get("dec_deg", 0.0) <= 58.0 and s.get("mag", 9.0) <= 3.5
        ][:110]
        for s in zenith_stars:
            ra = math.radians(s["ra_deg"])
            dec = math.radians(s["dec_deg"])
            # Map stereographically into gentle hovering dome canopy above the Maui print
            r_proj = 1.52 * (1.0 - (dec + 0.35) / 1.85)
            r_proj = max(0.14, min(1.55, r_proj))
            x = r_proj * math.cos(ra)
            y = r_proj * math.sin(ra) * 0.78
            z = 0.28 + 0.72 * math.cos(min(1.4, r_proj * 0.85))
            mag = float(s.get("mag", 2.5))
            rad = max(0.008, min(0.022, 0.021 - mag * 0.0036))
            star_pts.append((Vector((x, y, z)), rad))

        # Delicate zenith asterism threads (Orion, Taurus, Gemini) floating lightly above the island
        for ast in hdata.get("asterism_lines_sphere", []):
            if ast.get("con") in ("Ori", "Tau", "Gem", "Aur"):
                for seg in ast.get("segments", []):
                    poly = []
                    for pt in seg:
                        v = Vector((pt[0], pt[1], pt[2])).normalized()
                        ra = math.atan2(v.y, v.x)
                        dec = math.asin(max(-1.0, min(1.0, v.z)))
                        r_proj = max(0.14, min(1.55, 1.52 * (1.0 - (dec + 0.35) / 1.85)))
                        x = r_proj * math.cos(ra)
                        y = r_proj * math.sin(ra) * 0.78
                        z = 0.28 + 0.72 * math.cos(min(1.4, r_proj * 0.85))
                        poly.append(Vector((x, y, z)))
                    if len(poly) >= 2:
                        ast_lines.append(poly)

    if star_pts:
        o_stars = create_star_points_mesh("Haleakala_Shimmering_Stars", star_pts, mat_star_gold, col_map, icosphere_subdiv=1)
        o_stars.parent = sky_root
    if ast_lines:
        o_ast = create_tube_polylines_mesh("Haleakala_Constellation_Threads", ast_lines, 0.0042, mat_meridian_gold, col_map, sides=4)
        o_ast.parent = sky_root

    # Grab emission strength sockets so stars & meridian lines softly shimmer over time!
    em_star_node = mat_star_gold.node_tree.nodes.get("Emission")
    em_mer_node  = mat_meridian_gold.node_tree.nodes.get("Emission")

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    return scene, cam, sky_root, em_star_node, em_mer_node


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-only", action="store_true")
    ap.add_argument("--single-frame", type=int, default=-1)
    ap.add_argument("--clips", nargs="+", default=["beat03", "beat05"])
    ap.add_argument("--samples", type=int, default=18)
    args = ap.parse_args(argv)

    if "beat03" in args.clips:
        scene, cam, comp_root, canoe_root, o_ocean, gliding_stars = build_star_compass_scene(samples=args.samples)

        def update_beat03(idx, total):
            t = idx / (total - 1)
            # Gentle ocean swell bob on the Star Compass & voyaging canoe
            comp_root.location = Vector((0.0, 0.0, 0.04 * math.sin(t * 2.0 * math.pi)))
            comp_root.rotation_euler = (
                math.radians(1.6 * math.sin(t * 2.0 * math.pi)),
                math.radians(1.2 * math.cos(t * 2.0 * math.pi)),
                lerp(math.radians(-16.0), math.radians(24.0), smootherstep(t)),
            )
            canoe_root.rotation_euler = (0.0, 0.0, math.radians(-12.0 + 18.0 * smootherstep(t)))
            o_ocean.location = Vector((lerp(0.0, -0.45, t), lerp(0.0, -0.35, t), 0.0))

            # Glide each golden star orb smoothly along its rising -> zenith -> setting azimuth arc!
            for o_gs, pts, idx_s in gliding_stars:
                u = (0.12 + 0.76 * t + idx_s * 0.14) % 1.0
                f_idx = u * (len(pts) - 1)
                i0 = int(f_idx)
                i1 = min(len(pts) - 1, i0 + 1)
                frac = f_idx - i0
                o_gs.location = pts[i0].lerp(pts[i1], frac)

            # Elevated sunlit editorial sweep looking cleanly OVER the canoe onto unobstructed ʻĀKAU & HEMA plaques!
            az = lerp(math.radians(-24.0), math.radians(28.0), smootherstep(t))
            dist = lerp(9.9, 8.9, smootherstep(t))
            cam_z = lerp(6.3, 5.3, smootherstep(t))
            cam_loc = Vector((dist * math.sin(az), -dist * math.cos(az), cam_z))
            aim_camera(cam, cam_loc, Vector((0.0, 0.12, 0.56)), lens_mm=46.0)

        if args.single_frame >= 0:
            update_beat03(args.single_frame, 204)
            scene.frame_set(args.single_frame + 1)
            fp = os.path.join(QA_DIR, f"beat03_check_f{args.single_frame:04d}.png")
            scene.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            print(f"[SINGLE FRAME DONE] {fp}", flush=True)
        else:
            render_clip(
                scene, 204, update_beat03,
                os.path.join(OUT_DIR, "beat03_star_compass.mp4"),
                os.path.join(QA_DIR, "beat03_star_compass_contact_sheet.png"),
                preview_only=args.preview_only,
            )

    if "beat05" in args.clips:
        scene, cam, sky_root, em_star_node, em_mer_node = build_maui_relief_stars_scene(samples=args.samples)

        def update_beat05(idx, total):
            t = idx / (total - 1)
            # Slow celestial rotation & soft golden breathing shimmer above Haleakalā
            sky_root.rotation_euler = (0.0, 0.0, t * math.radians(24.0))
            shimmer = 0.85 + 0.25 * math.sin(t * 4.0 * math.pi)
            if em_star_node is not None:
                em_star_node.inputs["Strength"].default_value = 5.2 * shimmer
            if em_mer_node is not None:
                em_mer_node.inputs["Strength"].default_value = 2.3 * (0.90 + 0.18 * math.cos(t * 3.0 * math.pi))

            # Sunlit 3/4 editorial glide right across Pathfindr's Maui 1942 3D Geology Relief Print!
            cam_loc = Vector((
                lerp(-1.55, 1.45, smootherstep(t)),
                lerp(-4.85, -4.05, smootherstep(t)),
                lerp(4.05, 3.15, smootherstep(t)),
            ))
            target = Vector((
                lerp(-0.12, 0.30, smootherstep(t)),
                lerp(-0.08, 0.04, smootherstep(t)),
                lerp(0.16, 0.24, smootherstep(t)),
            ))
            aim_camera(cam, cam_loc, target, lens_mm=50.0)

        render_clip(
            scene, 156, update_beat05,
            os.path.join(OUT_DIR, "beat05_maui_relief_stars.mp4"),
            os.path.join(QA_DIR, "beat05_maui_relief_stars_contact_sheet.png"),
            preview_only=args.preview_only,
        )


if __name__ == "__main__":
    main()
