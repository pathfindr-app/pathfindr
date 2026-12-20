"""
Pathfindr Celestial Story Studio — Episode 03: The Antikythera Mechanism
Precision 3D Mathematically Meshed Bronze Gear Train (Blender 5.3 EEVEE, 1080x1920, 24fps, AgX)

Outputs under /Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/03-antikythera-mechanism/:
  - video-clips/beat02_antikythera_gears.mp4  (7.0s / 168f) + qa/beat02_antikythera_gears_contact_sheet.png
  - video-clips/beat04_antikythera_crank.mp4  (7.5s / 180f) + qa/beat04_antikythera_crank_contact_sheet.png

CLI args (after `--`):
  --preview-only
  --clips beat02 beat04
  --samples 18
"""

import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/tools")
from eevee_studio_lib import (
    reset_scene, get_or_create_collection, link_obj, set_smooth, make_mesh,
    aim_camera, build_sunlit_world, build_sunlit_lights, build_parchment_cyc,
    make_parchment_mat, make_champagne_brass_mat, make_patina_bronze_mat,
    make_enamel_mat, make_espresso_ink_mat, create_beveled_ring,
    smootherstep, ease_in_out_cubic, lerp, vlerp, render_clip,
)

EP_DIR = "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/03-antikythera-mechanism"
OUT_DIR = os.path.join(EP_DIR, "video-clips")
QA_DIR = os.path.join(EP_DIR, "qa")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def create_precision_gear(
    name,
    z_teeth,
    module,
    thickness,
    mat_gear,
    mat_accent,
    col,
    spokes=4,
    hub_r_frac=0.28,
    rim_r_frac=0.76,
    add_patina_collar=True,
    slot_arm=False,
    eccentric_pin=False,
):
    """Build a mathematically exact beveled Antikythera triangular/involute bronze gear."""
    rp = 0.5 * module * z_teeth
    r_tip = rp + 0.88 * module
    r_root = rp - 1.02 * module
    r_rim_in = max(r_root * rim_r_frac, r_root - 0.22)
    r_hub_out = max(r_root * hub_r_frac, 0.14)
    r_bore = min(0.065, r_hub_out * 0.48)

    parent = bpy.data.objects.new(name, None)
    link_obj(parent, col)

    # 1. Outer toothed rim with beveled top/bottom chamfer
    bm = bmesh.new()
    hz = thickness * 0.5
    cham = min(0.012, thickness * 0.18)

    # Build 4-point tooth profile per tooth (root_start, tip_left, tip_right, root_end)
    pts_outer = []
    pts_inner = []
    d_ang = 2.0 * math.pi / z_teeth
    for i in range(z_teeth):
        a0 = i * d_ang
        # Antikythera gears have crisp equilateral-triangular / slight-flat-tip teeth
        profile_tooth = [
            (a0 + 0.00 * d_ang, r_root),
            (a0 + 0.16 * d_ang, r_root),
            (a0 + 0.42 * d_ang, r_tip),
            (a0 + 0.58 * d_ang, r_tip),
            (a0 + 0.84 * d_ang, r_root),
        ]
        for ang, rad in profile_tooth:
            pts_outer.append((rad * math.cos(ang), rad * math.sin(ang)))
            pts_inner.append((r_rim_in * math.cos(ang), r_rim_in * math.sin(ang)))

    n = len(pts_outer)
    # 4 vertical levels for beveled outer & inner edges: top_in, top_mid, bot_mid, bot_in
    v_out_top = [bm.verts.new((x * 0.996, y * 0.996,  hz)) for (x, y) in pts_outer]
    v_out_t2  = [bm.verts.new((x,         y,          hz - cham)) for (x, y) in pts_outer]
    v_out_b2  = [bm.verts.new((x,         y,         -hz + cham)) for (x, y) in pts_outer]
    v_out_bot = [bm.verts.new((x * 0.996, y * 0.996, -hz)) for (x, y) in pts_outer]

    v_in_top  = [bm.verts.new((x, y,  hz)) for (x, y) in pts_inner]
    v_in_bot  = [bm.verts.new((x, y, -hz)) for (x, y) in pts_inner]

    for i in range(n):
        j = (i + 1) % n
        # Outer tooth side + chamfers
        bm.faces.new((v_out_top[i], v_out_top[j], v_out_t2[j], v_out_t2[i]))
        bm.faces.new((v_out_t2[i],  v_out_t2[j],  v_out_b2[j], v_out_b2[i]))
        bm.faces.new((v_out_b2[i],  v_out_b2[j],  v_out_bot[j], v_out_bot[i]))
        # Top & bottom annulus faces
        bm.faces.new((v_in_top[i], v_in_top[j], v_out_top[j], v_out_top[i]))
        bm.faces.new((v_out_bot[i], v_out_bot[j], v_in_bot[j], v_in_bot[i]))
        # Inner rim wall
        bm.faces.new((v_in_bot[i], v_in_bot[j], v_in_top[j], v_in_top[i]))

    o_rim = make_mesh(f"{name}_Rim", bm, mat_gear, col, smooth=True, angle_deg=30.0)
    o_rim.parent = parent

    # 2. Central machined hub (slightly thicker than rim for tactile mechanical depth)
    o_hub = create_beveled_ring(
        f"{name}_Hub", r_bore, r_hub_out, thickness * 1.45, mat_gear, col, segs=48, bevel=0.010
    )
    o_hub.parent = parent

    # 3. Radial spokes connecting hub to inner rim
    if spokes > 0 and r_rim_in > r_hub_out + 0.04:
        bm_s = bmesh.new()
        spoke_len = (r_rim_in - r_hub_out) + 0.05
        spoke_mid = 0.5 * (r_rim_in + r_hub_out)
        spoke_w = max(0.055, min(0.11, rp * 0.11))
        spoke_h = thickness * 0.88
        for s in range(spokes):
            ang = 2.0 * math.pi * s / spokes
            mat_x = (
                Matrix.Rotation(ang, 4, "Z")
                @ Matrix.Translation((spoke_mid, 0.0, 0.0))
                @ Matrix.Diagonal((spoke_len, spoke_w, spoke_h, 1.0))
            )
            bmesh.ops.create_cube(bm_s, size=1.0, matrix=mat_x)
        # Subtle bevel on spokes
        bmesh.ops.bevel(bm_s, geom=bm_s.edges[:], offset=0.008, segments=1, affect="EDGES")
        o_spokes = make_mesh(f"{name}_Spokes", bm_s, mat_gear, col, smooth=True, angle_deg=30.0)
        o_spokes.parent = parent

    # 4. Accent oxidized-sage patina or enamel inlay collar on top face
    if add_patina_collar and mat_accent is not None:
        r_acc_in = r_hub_out * 0.56
        r_acc_out = r_hub_out * 0.86
        o_acc = create_beveled_ring(
            f"{name}_AccentCollar", r_acc_in, r_acc_out, thickness * 0.25,
            mat_accent, col, segs=48, bevel=0.004, z_center=thickness * 0.72
        )
        o_acc.parent = parent

    # 5. Optional eccentric brass pin (for epicyclic lunar anomaly gear)
    if eccentric_pin:
        bm_p = bmesh.new()
        bmesh.ops.create_cone(
            bm_p, cap_ends=True, cap_tris=False, segments=24,
            radius1=0.036, radius2=0.032, depth=thickness * 2.4,
            matrix=Matrix.Translation((r_rim_in * 0.72, 0.0, thickness * 1.15))
        )
        o_pin = make_mesh(f"{name}_EccentricPin", bm_p, mat_accent or mat_gear, col, smooth=True, angle_deg=32.0)
        o_pin.parent = parent

    # 6. Optional slotted epicyclic guide arm
    if slot_arm:
        bm_a = bmesh.new()
        arm_len = r_rim_in * 0.92
        for side in (-1.0, 1.0):
            m_rail = (
                Matrix.Translation((arm_len * 0.5, side * 0.052, thickness * 0.72))
                @ Matrix.Diagonal((arm_len, 0.028, thickness * 0.52, 1.0))
            )
            bmesh.ops.create_cube(bm_a, size=1.0, matrix=m_rail)
        m_cap = (
            Matrix.Translation((arm_len, 0.0, thickness * 0.72))
            @ Matrix.Diagonal((0.035, 0.13, thickness * 0.52, 1.0))
        )
        bmesh.ops.create_cube(bm_a, size=1.0, matrix=m_cap)
        bmesh.ops.bevel(bm_a, geom=bm_a.edges[:], offset=0.004, segments=1, affect="EDGES")
        o_arm = make_mesh(f"{name}_SlotArm", bm_a, mat_gear, col, smooth=True, angle_deg=30.0)
        o_arm.parent = parent

    return parent, rp


def build_antikythera_scene(samples=18):
    scene = reset_scene(samples=samples)
    col_stage = get_or_create_collection("Stage")
    col_lights = get_or_create_collection("Lights")
    col_mech = get_or_create_collection("Antikythera_Mechanism")

    build_sunlit_world(scene, top_hex="#FFFDF7", mid_hex="#FAF3E6", bot_hex="#EFE2CC", strength=1.18)
    build_sunlit_lights(col_lights, scale=1.2, sun_energy=4.0, fill_energy=240.0, rim_energy=210.0, key_angles=(44, 15, -34))

    # Materials
    mat_cyc = make_parchment_mat("Mat_Parchment_Cyc", "#FAF3E6", "#F0E4CF", roughness=0.92, bump_strength=0.04)
    mat_brass = make_champagne_brass_mat("Mat_Champagne_Bronze", "#E3C174", "#C39A4A", metallic=0.94, rough_min=0.20, rough_max=0.30)
    mat_patina_bronze = make_patina_bronze_mat("Mat_Patina_Bronze")
    mat_sage_patina = make_enamel_mat("Mat_Oxidized_Sage", "#7FA896", roughness=0.45, metallic=0.15, coat=0.15)
    mat_coral_jewel = make_enamel_mat("Mat_Terracotta_Jewel", "#E68473", roughness=0.24, metallic=0.05, coat=0.45)
    mat_espresso = make_espresso_ink_mat("Mat_Espresso_Engraving", "#2E2421")
    mat_base_parch = make_parchment_mat("Mat_Chassis_Ivory", "#F6ECDC", "#E9D9BF", roughness=0.78, bump_strength=0.06)

    build_parchment_cyc(col_stage, mat_cyc, width=18.0, depth=16.0, back_y=6.5, curve_r=2.8, height=11.0, z_floor=0.0)

    # Mechanism Root
    mech_root = bpy.data.objects.new("Antikythera_Root", None)
    mech_root.location = Vector((0.0, 0.0, 0.16))
    link_obj(mech_root, col_mech)

    # Sculpted Bronze-Bordered Archival Chassis Plate (gives crisp tabletop shadow & museum diorama grounding)
    bm_plate = bmesh.new()
    bmesh.ops.create_cube(bm_plate, size=1.0, matrix=Matrix.Translation((0.08, -0.05, -0.09)) @ Matrix.Diagonal((4.8, 4.4, 0.14, 1.0)))
    bmesh.ops.bevel(bm_plate, geom=bm_plate.edges[:], offset=0.025, segments=2, affect="EDGES")
    o_plate = make_mesh("Chassis_Base_Plate", bm_plate, mat_base_parch, col_mech, smooth=True, angle_deg=32.0)
    o_plate.parent = mech_root

    # Brass perimeter inlay frame on chassis plate
    bm_frame = bmesh.new()
    fw, fd = 4.66, 4.26
    bar_w, bar_h = 0.06, 0.03
    for sx in (-1, 1):
        bmesh.ops.create_cube(bm_frame, size=1.0, matrix=Matrix.Translation((0.08 + sx * fw * 0.5, -0.05, -0.01)) @ Matrix.Diagonal((bar_w, fd + bar_w, bar_h, 1.0)))
    for sy in (-1, 1):
        bmesh.ops.create_cube(bm_frame, size=1.0, matrix=Matrix.Translation((0.08, -0.05 + sy * fd * 0.5, -0.01)) @ Matrix.Diagonal((fw + bar_w, bar_w, bar_h, 1.0)))
    # Corner rivets
    for sx in (-1, 1):
        for sy in (-1, 1):
            bmesh.ops.create_cone(
                bm_frame, cap_ends=True, cap_tris=False, segments=16,
                radius1=0.055, radius2=0.048, depth=0.045,
                matrix=Matrix.Translation((0.08 + sx * (fw * 0.5 - 0.14), -0.05 + sy * (fd * 0.5 - 0.14), 0.005))
            )
    o_frame = make_mesh("Chassis_Brass_Frame", bm_frame, mat_brass, col_mech, smooth=True, angle_deg=32.0)
    o_frame.parent = mech_root

    # -----------------------------------------------------------------------
    # Mathematically Exact Gear Train Layout (module = 0.046)
    # -----------------------------------------------------------------------
    M = 0.046
    z_main = 48
    z_c1   = 24
    z_e1   = 32
    z_d1   = 18
    z_epi1 = 30
    z_epi2 = 22

    # Positions in XY (exact pitch-radius tangency!)
    pos_main = Vector((0.0, 0.0))

    ang_c1 = math.radians(34.0)
    dist_main_c1 = 0.5 * M * (z_main + z_c1)
    pos_c1 = pos_main + Vector((math.cos(ang_c1), math.sin(ang_c1))) * dist_main_c1

    ang_e1 = math.radians(-144.0)
    dist_main_e1 = 0.5 * M * (z_main + z_e1)
    pos_e1 = pos_main + Vector((math.cos(ang_e1), math.sin(ang_e1))) * dist_main_e1

    ang_c1_d1 = math.radians(-68.0)
    dist_c1_d1 = 0.5 * M * (z_c1 + z_d1)
    pos_d1 = pos_c1 + Vector((math.cos(ang_c1_d1), math.sin(ang_c1_d1))) * dist_c1_d1

    # Upper epicyclic coaxial with main + offset gear meshing with epi1
    pos_epi1 = pos_main.copy()
    ang_epi2 = math.radians(122.0)
    dist_epi = 0.5 * M * (z_epi1 + z_epi2)
    pos_epi2 = pos_epi1 + Vector((math.cos(ang_epi2), math.sin(ang_epi2))) * dist_epi

    # Exact meshing initial phase offsets (tooth of A fits into valley of B!)
    # If gear A has tooth centerline at angle 0.5 * (2pi/Za), along contact vector alpha:
    # Phase relation: phi_B = alpha + pi + pi/Zb - (Za/Zb) * (phi_A - alpha)
    # Wait: let's define tooth-tip center at angle 0.5 * d_ang for each gear!
    # At contact angle alpha, Gear A phase offset from tooth-center is (alpha - phi_A - 0.5*d_a).
    # For clean mesh: (alpha + pi - phi_B - 0.5*d_b) / d_b + (alpha - phi_A - 0.5*d_a) / d_a = integer + 0.5
    def mesh_phase(phi_a, z_a, z_b, contact_ang):
        d_a = 2.0 * math.pi / z_a
        d_b = 2.0 * math.pi / z_b
        u_a = (contact_ang - phi_a - 0.5 * d_a) / d_a
        # Want u_b = 0.5 - u_a
        u_b = 0.5 - u_a
        return contact_ang + math.pi - (u_b + 0.5) * d_b

    phi0_main = 0.0
    phi0_c1   = mesh_phase(phi0_main, z_main, z_c1, ang_c1)
    phi0_e1   = mesh_phase(phi0_main, z_main, z_e1, ang_e1)
    phi0_d1   = mesh_phase(phi0_c1,   z_c1,   z_d1, ang_c1_d1)
    phi0_epi1 = 0.0
    phi0_epi2 = mesh_phase(phi0_epi1, z_epi1, z_epi2, ang_epi2)

    # Build Gears
    g_main, rp_main = create_precision_gear(
        "Gear_Main_48T", z_main, M, 0.11, mat_brass, mat_sage_patina, col_mech,
        spokes=4, hub_r_frac=0.27, rim_r_frac=0.77, add_patina_collar=True
    )
    g_main.parent = mech_root

    # Engraved espresso calibration ticks around Main Crown Wheel top face!
    bm_ticks = bmesh.new()
    r_tick_in = rp_main * 0.79
    r_tick_out = rp_main * 0.89
    for i in range(48):
        ang = 2.0 * math.pi * i / 48.0
        w = 0.015 if i % 4 == 0 else 0.008
        l = (r_tick_out - r_tick_in) * (1.0 if i % 4 == 0 else 0.65)
        rm = r_tick_in + l * 0.5
        mat_t = (
            Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Translation((rm, 0.0, 0.058))
            @ Matrix.Diagonal((l, w, 0.008, 1.0))
        )
        bmesh.ops.create_cube(bm_ticks, size=1.0, matrix=mat_t)
    o_ticks = make_mesh("Gear_Main_Ticks", bm_ticks, mat_espresso, col_mech, smooth=False)
    o_ticks.parent = g_main

    g_c1, rp_c1 = create_precision_gear(
        "Gear_Spur_24T", z_c1, M, 0.11, mat_patina_bronze, mat_coral_jewel, col_mech,
        spokes=4, hub_r_frac=0.32, rim_r_frac=0.72, add_patina_collar=True
    )
    g_c1.parent = mech_root

    g_e1, rp_e1 = create_precision_gear(
        "Gear_Spur_32T", z_e1, M, 0.11, mat_patina_bronze, mat_sage_patina, col_mech,
        spokes=5, hub_r_frac=0.30, rim_r_frac=0.74, add_patina_collar=True
    )
    g_e1.parent = mech_root

    g_d1, rp_d1 = create_precision_gear(
        "Gear_Spur_18T", z_d1, M, 0.11, mat_brass, mat_coral_jewel, col_mech,
        spokes=3, hub_r_frac=0.36, rim_r_frac=0.70, add_patina_collar=True
    )
    g_d1.parent = mech_root

    # Upper Epicyclic Pin-and-Slot Tier (Z = 0.34 when assembled)
    g_epi1, rp_epi1 = create_precision_gear(
        "Gear_Epicyclic_30T", z_epi1, M, 0.095, mat_brass, mat_coral_jewel, col_mech,
        spokes=4, hub_r_frac=0.28, rim_r_frac=0.74, add_patina_collar=True, eccentric_pin=True
    )
    g_epi1.parent = mech_root

    g_epi2, rp_epi2 = create_precision_gear(
        "Gear_Epicyclic_22T", z_epi2, M, 0.095, mat_patina_bronze, mat_sage_patina, col_mech,
        spokes=4, hub_r_frac=0.34, rim_r_frac=0.72, add_patina_collar=True
    )
    g_epi2.parent = mech_root

    # Top Slotted Follower Wheel riding on the eccentric pin (visual signature of Antikythera!)
    g_slot, _ = create_precision_gear(
        "Gear_SlotFollower_26T", 26, M * 0.85, 0.08, mat_brass, mat_sage_patina, col_mech,
        spokes=3, hub_r_frac=0.30, rim_r_frac=0.74, add_patina_collar=True, slot_arm=True
    )
    g_slot.parent = mech_root

    # Vertical Brass Mounting Arbors (fixed to chassis so gears telescope along them during explode!)
    bm_arbors = bmesh.new()
    for (p, h) in [
        (pos_main, 0.72),
        (pos_c1,   0.40),
        (pos_e1,   0.38),
        (pos_d1,   0.38),
        (pos_epi2, 0.56),
    ]:
        bmesh.ops.create_cone(
            bm_arbors, cap_ends=True, cap_tris=False, segments=24,
            radius1=0.056, radius2=0.052, depth=h,
            matrix=Matrix.Translation((p.x, p.y, h * 0.5 - 0.02))
        )
        # Brass locking nut cap
        bmesh.ops.create_cone(
            bm_arbors, cap_ends=True, cap_tris=False, segments=6,
            radius1=0.082, radius2=0.078, depth=0.04,
            matrix=Matrix.Translation((p.x, p.y, h - 0.02))
        )
    o_arbors = make_mesh("Brass_Arbors", bm_arbors, mat_brass, col_mech, smooth=True, angle_deg=30.0)
    o_arbors.parent = mech_root

    # -----------------------------------------------------------------------
    # Bronze Side Crank & Input Shaft (right side of chassis, meshes visually into d1/c1)
    # -----------------------------------------------------------------------
    crank_pivot = bpy.data.objects.new("Crank_Pivot", None)
    crank_pivot.parent = mech_root
    crank_pivot.location = Vector((pos_d1.x + rp_d1 + 0.16, pos_d1.y, 0.18))
    link_obj(crank_pivot, col_mech)

    # Support bearing block mounted to chassis
    bm_br = bmesh.new()
    bmesh.ops.create_cube(
        bm_br, size=1.0,
        matrix=Matrix.Translation((crank_pivot.location.x - 0.10, crank_pivot.location.y, 0.08))
        @ Matrix.Diagonal((0.26, 0.22, 0.24, 1.0))
    )
    bmesh.ops.bevel(bm_br, geom=bm_br.edges[:], offset=0.015, segments=2, affect="EDGES")
    o_br = make_mesh("Crank_Bearing_Block", bm_br, mat_patina_bronze, col_mech, smooth=True, angle_deg=32.0)
    o_br.parent = mech_root

    # Crank shaft + bevel crown gear + crank arm + turned ivory/coral handle
    bm_cr = bmesh.new()
    # Horizontal shaft along +X
    bmesh.ops.create_cone(
        bm_cr, cap_ends=True, cap_tris=False, segments=24,
        radius1=0.055, radius2=0.055, depth=0.68,
        matrix=Matrix.Translation((0.18, 0.0, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    )
    # Bevel pinion disc on left end of shaft
    bmesh.ops.create_cone(
        bm_cr, cap_ends=True, cap_tris=False, segments=32,
        radius1=0.16, radius2=0.11, depth=0.09,
        matrix=Matrix.Translation((-0.14, 0.0, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    )
    # Crank arm extending radially along +Z in crank local space
    bmesh.ops.create_cube(
        bm_cr, size=1.0,
        matrix=Matrix.Translation((0.50, 0.0, 0.24)) @ Matrix.Diagonal((0.065, 0.11, 0.54, 1.0))
    )
    bmesh.ops.bevel(bm_cr, geom=bm_cr.edges[:], offset=0.008, segments=1, affect="EDGES")
    o_crank_arm = make_mesh("Crank_Arm_Bronze", bm_cr, mat_brass, col_mech, smooth=True, angle_deg=30.0)
    o_crank_arm.parent = crank_pivot

    # Turned terracotta-enamel & brass handle knob
    bm_hd = bmesh.new()
    bmesh.ops.create_cone(
        bm_hd, cap_ends=True, cap_tris=False, segments=28,
        radius1=0.052, radius2=0.072, depth=0.34,
        matrix=Matrix.Translation((0.68, 0.0, 0.48)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    )
    o_handle = make_mesh("Crank_Handle", bm_hd, mat_coral_jewel, col_mech, smooth=True, angle_deg=35.0)
    o_handle.parent = crank_pivot

    # Camera
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    link_obj(cam, col_stage)
    scene.camera = cam

    gears = {
        "main":  (g_main, pos_main, 0.16, phi0_main, 1.0),
        "c1":    (g_c1,   pos_c1,   0.16, phi0_c1,  -z_main / z_c1),
        "e1":    (g_e1,   pos_e1,   0.16, phi0_e1,  -z_main / z_e1),
        "d1":    (g_d1,   pos_d1,   0.16, phi0_d1,   z_main / z_d1),
        "epi1":  (g_epi1, pos_epi1, 0.36, phi0_epi1, 1.0),
        "epi2":  (g_epi2, pos_epi2, 0.36, phi0_epi2, -z_epi1 / z_epi2),
        "slot":  (g_slot, pos_main + Vector((0.08, 0.0)), 0.52, 0.0, 1.0),
    }

    def set_gear_state(theta_main, explode_fac=0.0):
        # explode_fac in [0, 1]: separates gear tiers vertically along Z for clean architectural reveal
        z_offsets = {
            "main": 0.00 * explode_fac,
            "c1":   0.26 * explode_fac,
            "e1":   0.18 * explode_fac,
            "d1":   0.42 * explode_fac,
            "epi1": 0.56 * explode_fac,
            "epi2": 0.72 * explode_fac,
            "slot": 0.96 * explode_fac,
        }
        for key, (obj, xy, z0, phi0, ratio) in gears.items():
            obj.location = Vector((xy.x, xy.y, z0 + z_offsets[key]))
            if key == "slot":
                # Slight epicyclic anomaly oscillation matching Antikythera pin-and-slot kinematics
                obj.rotation_euler = (0.0, 0.0, phi0 + theta_main + 0.14 * math.sin(theta_main))
            else:
                obj.rotation_euler = (0.0, 0.0, phi0 + theta_main * ratio)
        # Crank rotates cleanly proportional to gear train
        crank_pivot.rotation_euler = (theta_main * 3.0, 0.0, 0.0)

    return scene, cam, set_gear_state


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview-only", action="store_true")
    ap.add_argument("--clips", nargs="+", default=["beat02", "beat04"])
    ap.add_argument("--samples", type=int, default=18)
    args = ap.parse_args(argv)

    scene, cam, set_gear_state = build_antikythera_scene(samples=args.samples)

    if "beat02" in args.clips:
        # 7.0s / 168f: Explode smoothly along Z -> drop cleanly into mesh -> accelerate into exact opposite rotation
        def update_beat02(idx, total):
            t = idx / (total - 1)
            # Explode arc: 0..0.28 rise to 1.0, 0.28..0.44 hold, 0.44..0.64 drop smoothly to 0.0, 0.64..1.0 meshed turn!
            if t < 0.28:
                ex = smootherstep(t / 0.28)
            elif t < 0.42:
                ex = 1.0
            elif t < 0.62:
                ex = 1.0 - smootherstep((t - 0.42) / 0.20)
            else:
                ex = 0.0

            # Gentle initial rotation during explode, then strong crisp meshed rotation once locked
            theta = 0.35 * t + 2.35 * smootherstep(max(0.0, (t - 0.48) / 0.52))
            set_gear_state(theta, explode_fac=ex)

            # Editorial 3/4 sculptural orbit rising slightly when exploded (full gear train cleanly framed in 9:16!)
            az = lerp(math.radians(-34.0), math.radians(22.0), smootherstep(t))
            rad = lerp(8.1, 7.3, smootherstep(t))
            cam_z = lerp(4.7, 5.5, smootherstep(t)) + 0.55 * ex
            cam_loc = Vector((rad * math.sin(az), -rad * math.cos(az), cam_z))
            target = Vector((0.20, -0.05, 0.36 + 0.32 * ex))
            aim_camera(cam, cam_loc, target, lens_mm=50.0)

        render_clip(
            scene, 168, update_beat02,
            os.path.join(OUT_DIR, "beat02_antikythera_gears.mp4"),
            os.path.join(QA_DIR, "beat02_antikythera_gears_contact_sheet.png"),
            preview_only=args.preview_only,
        )

    if "beat04" in args.clips:
        # 7.5s / 180f: Tight overhead-to-3/4 macro orbit around meshing gear train & turning bronze side crank!
        # Generous sunlit cream margins top & bottom for 4 transparent cycle icon pop-ins!
        def update_beat04(idx, total):
            t = idx / (total - 1)
            theta = t * 3.4  # Continuous silky bronze gear & crank rotation
            set_gear_state(theta, explode_fac=0.0)

            az = lerp(math.radians(16.0), math.radians(-22.0), smootherstep(t))
            # Glide from high overhead 3/4 down to crisp sculptural 3/4 keeping the turning bronze side crank hero-visible!
            elev = lerp(math.radians(64.0), math.radians(38.0), smootherstep(t))
            dist = lerp(9.4, 8.4, smootherstep(t))
            target = Vector((0.62, -0.05, 0.30))
            cam_loc = Vector((
                target.x + dist * math.cos(elev) * math.sin(az),
                target.y - dist * math.cos(elev) * math.cos(az),
                target.z + dist * math.sin(elev),
            ))
            aim_camera(cam, cam_loc, target, lens_mm=48.0)

        render_clip(
            scene, 180, update_beat04,
            os.path.join(OUT_DIR, "beat04_antikythera_crank.mp4"),
            os.path.join(QA_DIR, "beat04_antikythera_crank_contact_sheet.png"),
            preview_only=args.preview_only,
        )


if __name__ == "__main__":
    main()
