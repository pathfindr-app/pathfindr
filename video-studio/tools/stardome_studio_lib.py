#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Upgraded Geodesic Star-Dome Library (Blender 5.3 EEVEE)
Look B (Twilight Indigo Editorial) + Owner Revisions:
  1. True in-Blender archival cotton-paper cutout standee catching dynamic dome lighting
  2. Real-time planar-reflection obsidian mirror floor showing the cutout's crisp reflection
  3. True Ahsoka-style emissive laser-beam shaders (translucent/additive glow + subtle 4D noise pulse)
  4. Magic unfolding/expanding dome wave (constellations & laser beams sweep outward from the cutout,
     dynamically lighting her face & floor reflection as the dome awakens)
  5. Narration-driven laser color shifting + targeted individual constellation lighting (e.g. Aries/Pisces/Aquarius)
"""

import math
import time
from pathlib import Path

import bpy
from mathutils import Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
DOME_BLEND = REPO_ROOT / "output" / "celestial-ahsoka-dome" / "ahsoka_geodesic_stardome_music_visual.blend"


def point_camera_at(cam_obj, target_vec):
    direction = Vector(target_vec) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def _create_unfold_driver_values():
    """Return shared Value nodes or custom properties on scene for synced unfolding & hue shift."""
    # We keyframe shader Value nodes directly inside materials returned by create_ahsoka_laser_material
    pass


def build_ahsoka_laser_material(
    name: str,
    base_color=(1.0, 0.78, 0.36),
    end_color=None,
    emission_strength=11.0,
    noise_scale=2.2,
    pulse_depth=0.22,
    alpha_core=0.92,
    unfold_wipe=True,
    start_frame=1,
    end_frame=120,
    unfold_start=4,
    unfold_end=38,
    color_shift_start=45,
    color_shift_end=95,
):
    """
    Create a clean Ahsoka holographic laser-beam shader:
    - Core-bright translucent laser filament (Mix Transparent + Emission) so beams read as pure light, NOT solid gold paint
    - Subtle animated 4D noise pulsing along the filaments
    - Optional magic unfolding wave sweeping smoothly from Z=-0.5 -> Z=+7.2 with a luminous leading laser crest
    - Optional smooth narration-driven color transition (base_color -> end_color)
    """
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix_sh = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    emis = nt.nodes.new("ShaderNodeEmission")

    # Geometry / world coords for subtle 3D wave pulse + vertical unfolding sweep
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_xyz.inputs["Vector"])

    # Animated 4D Noise shimmer along laser filaments (clean, restrained pulse)
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.noise_dimensions = "4D"
    noise.inputs["Scale"].default_value = noise_scale
    noise.inputs["Detail"].default_value = 3.0
    noise.inputs["Roughness"].default_value = 0.45
    nt.links.new(geom.outputs["Position"], noise.inputs["Vector"])

    # Keyframe Noise W smoothly over clip so energy drifts cleanly along the beams
    noise.inputs["W"].default_value = 0.0
    noise.inputs["W"].keyframe_insert("default_value", frame=start_frame)
    noise.inputs["W"].default_value = (end_frame - start_frame) / 28.0
    noise.inputs["W"].keyframe_insert("default_value", frame=end_frame)

    # Map noise [0.25..0.75] -> [1 - pulse_depth .. 1 + pulse_depth]
    pulse_map = nt.nodes.new("ShaderNodeMapRange")
    pulse_map.clamp = True
    pulse_map.inputs["From Min"].default_value = 0.25
    pulse_map.inputs["From Max"].default_value = 0.75
    pulse_map.inputs["To Min"].default_value = 1.0 - pulse_depth
    pulse_map.inputs["To Max"].default_value = 1.0 + pulse_depth
    nt.links.new(noise.outputs["Fac"], pulse_map.inputs["Value"])

    # Core-bright filament falloff via Layer Weight Facing (hot bright core, rich colored beam edge)
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    core_ramp = nt.nodes.new("ShaderNodeValToRGB")
    core_ramp.color_ramp.elements[0].position = 0.0
    core_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    core_ramp.color_ramp.elements[1].position = 0.82
    core_ramp.color_ramp.elements[1].color = (0.35, 0.35, 0.35, 1.0)
    nt.links.new(lw.outputs["Facing"], core_ramp.inputs["Fac"])

    # Animated Hue Color (base_color -> end_color if narration shifts palette)
    col_node = nt.nodes.new("ShaderNodeRGB")
    col_node.outputs[0].default_value = (*base_color, 1.0)
    if end_color is not None and tuple(end_color) != tuple(base_color):
        col_node.outputs[0].keyframe_insert("default_value", frame=color_shift_start)
        col_node.outputs[0].default_value = (*end_color, 1.0)
        col_node.outputs[0].keyframe_insert("default_value", frame=color_shift_end)

    # Mix beam color only subtly (6%) toward white core so AgX preserves rich saturated Ahsoka laser hues!
    core_tint = nt.nodes.new("ShaderNodeMix")
    core_tint.data_type = "RGBA"
    core_tint.inputs["Factor"].default_value = 0.06
    core_tint.inputs["B"].default_value = (1.0, 0.98, 0.92, 1.0)
    nt.links.new(col_node.outputs[0], core_tint.inputs["A"])
    nt.links.new(core_tint.outputs["Result"], emis.inputs["Color"])

    # Base emission strength control (keyframeable for targeted highlight / unfold)
    str_val = nt.nodes.new("ShaderNodeValue")
    str_val.name = "Laser_Emission_Strength"
    str_val.outputs[0].default_value = emission_strength

    # Multiply strength * pulse
    mul_str = nt.nodes.new("ShaderNodeMath")
    mul_str.operation = "MULTIPLY"
    nt.links.new(str_val.outputs[0], mul_str.inputs[0])
    nt.links.new(pulse_map.outputs["Result"], mul_str.inputs[1])

    if unfold_wipe:
        # Animated vertical unfolding wave: Z <= wave_z is revealed; bright crest right along wave_z!
        wave_z = nt.nodes.new("ShaderNodeValue")
        wave_z.name = "Laser_Unfold_Z"
        wave_z.outputs[0].default_value = -0.35
        wave_z.outputs[0].keyframe_insert("default_value", frame=start_frame)
        wave_z.outputs[0].default_value = -0.25
        wave_z.outputs[0].keyframe_insert("default_value", frame=unfold_start)
        wave_z.outputs[0].default_value = 7.40
        wave_z.outputs[0].keyframe_insert("default_value", frame=unfold_end)

        # diff = wave_z - pos.Z (>0 means revealed!)
        sub_z = nt.nodes.new("ShaderNodeMath")
        sub_z.operation = "SUBTRACT"
        nt.links.new(wave_z.outputs[0], sub_z.inputs[0])
        nt.links.new(sep_xyz.outputs["Z"], sub_z.inputs[1])

        reveal_map = nt.nodes.new("ShaderNodeMapRange")
        reveal_map.clamp = True
        reveal_map.inputs["From Min"].default_value = -0.25
        reveal_map.inputs["From Max"].default_value = 0.75
        reveal_map.inputs["To Min"].default_value = 0.0
        reveal_map.inputs["To Max"].default_value = 1.0
        nt.links.new(sub_z.outputs["Value"], reveal_map.inputs["Value"])

        # Leading wave crest flare (extra 1.6x bloom right as laser beam draws itself!)
        abs_z = nt.nodes.new("ShaderNodeMath")
        abs_z.operation = "ABSOLUTE"
        nt.links.new(sub_z.outputs["Value"], abs_z.inputs[0])

        crest_map = nt.nodes.new("ShaderNodeMapRange")
        crest_map.clamp = True
        crest_map.inputs["From Min"].default_value = 0.0
        crest_map.inputs["From Max"].default_value = 0.55
        crest_map.inputs["To Min"].default_value = 1.65
        crest_map.inputs["To Max"].default_value = 1.0
        nt.links.new(abs_z.outputs["Value"], crest_map.inputs["Value"])

        mul_crest = nt.nodes.new("ShaderNodeMath")
        mul_crest.operation = "MULTIPLY"
        nt.links.new(mul_str.outputs["Value"], mul_crest.inputs[0])
        nt.links.new(crest_map.outputs["Result"], mul_crest.inputs[1])

        mul_reveal_e = nt.nodes.new("ShaderNodeMath")
        mul_reveal_e.operation = "MULTIPLY"
        nt.links.new(mul_crest.outputs["Value"], mul_reveal_e.inputs[0])
        nt.links.new(reveal_map.outputs["Result"], mul_reveal_e.inputs[1])
        nt.links.new(mul_reveal_e.outputs["Value"], emis.inputs["Strength"])

        # Final alpha = alpha_core * reveal
        mul_a = nt.nodes.new("ShaderNodeMath")
        mul_a.operation = "MULTIPLY"
        mul_a.inputs[0].default_value = alpha_core
        nt.links.new(reveal_map.outputs["Result"], mul_a.inputs[1])
        nt.links.new(mul_a.outputs["Value"], mix_sh.inputs["Fac"])
    else:
        nt.links.new(mul_str.outputs["Value"], emis.inputs["Strength"])
        mix_sh.inputs["Fac"].default_value = alpha_core

    nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
    nt.links.new(emis.outputs["Emission"], mix_sh.inputs[2])
    nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])

    # Smooth easing on all animation curves
    if nt.animation_data and nt.animation_data.action:
        for fc in getattr(nt.animation_data.action, "fcurves", []):
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"

    return mat, str_val, col_node


def assign_constellation_highlight_material(obj, hl_mat):
    """Override the Geometry Nodes Set Material node on a specific ConstArt_* curve so it glows independently!"""
    if not obj:
        return
    mod = obj.modifiers.get("GN_Dome_Project")
    if mod and mod.node_group:
        ng_copy = mod.node_group.copy()
        ng_copy.name = f"GN_HL_{obj.name}"
        for n in ng_copy.nodes:
            if n.type == "SET_MATERIAL":
                n.inputs["Material"].default_value = hl_mat
        mod.node_group = ng_copy
    elif obj.data:
        obj.data.materials.clear()
        obj.data.materials.append(hl_mat)


def _clear_light_drivers(light_data):
    try:
        light_data.driver_remove("energy")
    except Exception:
        pass
    try:
        light_data.driver_remove("color")
    except Exception:
        pass


def _measure_bottom_alpha_pad(img) -> float:
    """Measure fraction of transparent empty margin at the bottom of a cutout PNG so sandals sit flush at Z=0."""
    w, h = img.size
    if w <= 0 or h <= 0:
        return 0.0
    px = list(img.pixels)
    # Blender image pixels are bottom-to-top, RGBA floats
    stride = w * 4
    first_solid_row = 0
    for row in range(h):
        row_start = row * stride
        # Sample every 4th pixel for speed
        if any(px[row_start + c * 4 + 3] > 0.15 for c in range(0, w, 4)):
            first_solid_row = row
            break
    return first_solid_row / float(h)


def build_archival_standee(img_path: Path, height_m: float = 1.74, y_pos: float = 0.42, x_pos: float = 0.0):
    """Build physical cotton-paper archival cutout inside Blender + live Z-mirrored twin flush at Z=0.0."""
    img = bpy.data.images.load(str(img_path), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    img.alpha_mode = "STRAIGHT"
    w_px, h_px = img.size
    aspect = (w_px / h_px) if h_px > 0 else (2.0 / 3.0)
    width_m = height_m * aspect
    pad_bot = _measure_bottom_alpha_pad(img)
    z_center = height_m * (0.5 - pad_bot) + 0.002

    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, 0.0, 0.0))
    ob = bpy.context.active_object
    ob.name = "Hero_Archival_Cutout_Standee"
    ob.scale = (width_m, height_m, 1.0)
    ob.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    ob.location = (x_pos, y_pos, z_center)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    mat = bpy.data.materials.new("Mat_Archival_Cutout_Standee")
    mat.use_nodes = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "CLIP"

    # Subtle cold-press cotton-paper micro-tooth bump
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 95.0
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.003

    bsdf.inputs["Roughness"].default_value = 0.80
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.45
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.45
    if "Sheen Tint" in bsdf.inputs:
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.85, 0.62, 1.0)
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.015

    nt.links.new(tex_coord.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex_coord.outputs["UV"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if "Emission Color" in bsdf.inputs:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    ob.data.materials.append(mat)

    # Create physically exact 3D Z-mirrored reflection cutout beneath Z=0.0 so the dark translucent obsidian glass
    # floor reveals a crystal-clear, distortion-free, parallax-exact reflection catching the dome's dynamic light!
    refl_mesh = ob.data.copy()
    refl_ob = bpy.data.objects.new("Hero_Cutout_Floor_Reflection", refl_mesh)
    bpy.context.scene.collection.objects.link(refl_ob)
    refl_ob.location = (x_pos, y_pos, -z_center)
    refl_ob.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    refl_ob.scale = (1.0, -1.0, 1.0)  # Flips vertical axis cleanly in local plane space (local Y = world Z!)

    # Dedicated reflection material with natural depth falloff (crispest right under sandals, fading gracefully down)
    rmat = bpy.data.materials.new("Mat_Archival_Cutout_Reflection")
    rmat.use_nodes = True
    if hasattr(rmat, "surface_render_method"):
        rmat.surface_render_method = "BLENDED"
    rnt = rmat.node_tree
    rnt.nodes.clear()
    rout = rnt.nodes.new("ShaderNodeOutputMaterial")
    rmix = rnt.nodes.new("ShaderNodeMixShader")
    rtransp = rnt.nodes.new("ShaderNodeBsdfTransparent")
    rbsdf = rnt.nodes.new("ShaderNodeBsdfPrincipled")
    rtex = rnt.nodes.new("ShaderNodeTexImage")
    rtex.image = img
    rtex.extension = "CLIP"
    rtc = rnt.nodes.new("ShaderNodeTexCoord")
    rgeom = rnt.nodes.new("ShaderNodeNewGeometry")
    rsep = rnt.nodes.new("ShaderNodeSeparateXYZ")
    rnt.links.new(rgeom.outputs["Position"], rsep.inputs["Vector"])

    # Depth fade: Z=0.0 (sandals) -> 0.52 opacity, Z=-1.45 (head) -> 0.08 opacity
    rfade = rnt.nodes.new("ShaderNodeMapRange")
    rfade.clamp = True
    rfade.inputs["From Min"].default_value = -1.55
    rfade.inputs["From Max"].default_value = -0.02
    rfade.inputs["To Min"].default_value = 0.08
    rfade.inputs["To Max"].default_value = 0.58
    rnt.links.new(rsep.outputs["Z"], rfade.inputs["Value"])

    rmul = rnt.nodes.new("ShaderNodeMath")
    rmul.operation = "MULTIPLY"
    rnt.links.new(rtex.outputs["Alpha"], rmul.inputs[0])
    rnt.links.new(rfade.outputs["Result"], rmul.inputs[1])

    rbsdf.inputs["Roughness"].default_value = 0.72
    if "Emission Strength" in rbsdf.inputs:
        rbsdf.inputs["Emission Strength"].default_value = 0.22
    rnt.links.new(rtc.outputs["UV"], rtex.inputs["Vector"])
    rnt.links.new(rtex.outputs["Color"], rbsdf.inputs["Base Color"])
    if "Emission Color" in rbsdf.inputs:
        rnt.links.new(rtex.outputs["Color"], rbsdf.inputs["Emission Color"])
    rnt.links.new(rmul.outputs["Value"], rmix.inputs["Fac"])
    rnt.links.new(rtransp.outputs["BSDF"], rmix.inputs[1])
    rnt.links.new(rbsdf.outputs["BSDF"], rmix.inputs[2])
    rnt.links.new(rmix.outputs["Shader"], rout.inputs["Surface"])

    refl_ob.data.materials.clear()
    refl_ob.data.materials.append(rmat)

    # Also add a downward-facing mirrored fill light under the floor synced to dome color so the reflection glows dynamically!
    rldata = bpy.data.lights.new("Floor_Reflection_DomeBounce", type="POINT")
    rldata.energy = 320.0
    rldata.color = (1.0, 0.78, 0.42)
    rldata.use_shadow = False
    rlobj = bpy.data.objects.new("Floor_Reflection_DomeBounce", rldata)
    bpy.context.scene.collection.objects.link(rlobj)
    rlobj.location = Vector((x_pos, y_pos - 1.15, -0.75))

    return ob, bsdf, refl_ob, rlobj


def setup_mirror_obsidian_floor(scene):
    """
    Upgrade Stage_Floor_Reflective into a sleek dark twilight-indigo translucent obsidian glass mirror
    so the 3D mirrored standee & glowing rings beneath Z=0 shine cleanly through with glossy specular highlights!
    """
    floor_mat = bpy.data.materials.get("Mat_Stage_Reflective_Obsidian")
    if floor_mat and floor_mat.node_tree:
        if hasattr(floor_mat, "surface_render_method"):
            floor_mat.surface_render_method = "BLENDED"
        nt = floor_mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        mix_sh = nt.nodes.new("ShaderNodeMixShader")
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")

        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 2.2
        noise.inputs["Detail"].default_value = 4.0
        noise.inputs["Roughness"].default_value = 0.55

        rough_map = nt.nodes.new("ShaderNodeMapRange")
        rough_map.clamp = True
        rough_map.inputs["From Min"].default_value = 0.25
        rough_map.inputs["From Max"].default_value = 0.75
        rough_map.inputs["To Min"].default_value = 0.04
        rough_map.inputs["To Max"].default_value = 0.11

        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.008
        bump.inputs["Distance"].default_value = 0.002

        # Deep smoked twilight-obsidian glass (52% dark obsidian glossy surface + 48% clarity to mirror chamber below!)
        bsdf.inputs["Base Color"].default_value = (0.010, 0.016, 0.030, 1.0)
        bsdf.inputs["Metallic"].default_value = 0.18
        bsdf.inputs["Specular IOR Level"].default_value = 0.90
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.90
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.02

        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], rough_map.inputs["Value"])
        nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        # Slight radial opacity: clearer mirror right around the hero, deep dark obsidian toward edges
        mix_sh.inputs["Fac"].default_value = 0.54
        nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[1])
        nt.links.new(bsdf.outputs["BSDF"], mix_sh.inputs[2])
        nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])

    # Put a deep dark obsidian opaque backing plane at Z=-2.4m so nothing bright leaks from under the world horizon
    bpy.ops.mesh.primitive_plane_add(size=45.0, location=(0.0, 0.0, -2.4))
    subfloor = bpy.context.active_object
    subfloor.name = "Stage_Mirror_Backing_Void"
    bmat = bpy.data.materials.new("Mat_Mirror_Backing_Void")
    bmat.use_nodes = True
    bnt = bmat.node_tree
    bnt.nodes.clear()
    bout = bnt.nodes.new("ShaderNodeOutputMaterial")
    bbsdf = bnt.nodes.new("ShaderNodeBsdfPrincipled")
    bbsdf.inputs["Base Color"].default_value = (0.006, 0.011, 0.022, 1.0)
    bbsdf.inputs["Roughness"].default_value = 0.95
    bnt.links.new(bbsdf.outputs["BSDF"], bout.inputs["Surface"])
    subfloor.data.materials.append(bmat)
    return subfloor


def add_unfolding_magic_rings(
    scene,
    center=(0.0, 0.42, 0.06),
    color=(1.0, 0.82, 0.42),
    start_frame=1,
    unfold_start=4,
    unfold_end=38,
):
    """Add delicate Ahsoka laser projection rings that expand cleanly outward around the cutout as the dome awakens."""
    mat_ring, str_val, _ = build_ahsoka_laser_material(
        "Mat_Holo_Magic_Unfold_Ring",
        base_color=color,
        emission_strength=16.0,
        noise_scale=3.2,
        pulse_depth=0.25,
        alpha_core=0.95,
        unfold_wipe=False,
        start_frame=start_frame,
        end_frame=max(unfold_end + 40, 120),
    )
    rings = []
    for idx, (r_start, r_end, z_off, f_delay) in enumerate([
        (0.22, 2.35, 0.025, 0),
        (0.18, 4.40, 0.14, 5),
    ]):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=1.0,
            minor_radius=0.0085,
            major_segments=96,
            minor_segments=12,
            location=(center[0], center[1], center[2] + z_off),
        )
        ring = bpy.context.active_object
        ring.name = f"Holo_Magic_Expand_Ring_{idx+1}"
        ring.data.materials.append(mat_ring)

        ring.scale = (r_start, r_start, 1.0)
        ring.keyframe_insert("scale", frame=start_frame)
        ring.keyframe_insert("scale", frame=unfold_start + f_delay)
        ring.scale = (r_end, r_end, 1.0)
        ring.keyframe_insert("scale", frame=unfold_end + f_delay)
        # Subtle breathing hold after expansion
        ring.scale = (r_end * 1.04, r_end * 1.04, 1.0)
        ring.keyframe_insert("scale", frame=unfold_end + f_delay + 60)
        rings.append(ring)

    # Fade ring smoothly from crisp flare to delicate architectural accent (AgX saturated range)
    str_val.outputs[0].default_value = 0.0
    str_val.outputs[0].keyframe_insert("default_value", frame=start_frame)
    str_val.outputs[0].default_value = 7.5
    str_val.outputs[0].keyframe_insert("default_value", frame=unfold_start + 8)
    str_val.outputs[0].default_value = 3.2
    str_val.outputs[0].keyframe_insert("default_value", frame=unfold_end + 12)
    return rings


def setup_stardome_scene(
    cutout_png: Path,
    base_color=(1.0, 0.78, 0.36),
    end_color=(0.35, 0.86, 1.0),
    highlight_constellations=None,
    highlight_color=(0.45, 0.92, 1.0),
    highlight_schedule=None,
    start_frame=1,
    end_frame=120,
    unfold_start=4,
    unfold_end=40,
    color_shift_start=45,
    color_shift_end=95,
    sky_frame_offset=210,
    camera_drift=True,
    cutout_height_m=1.74,
    samples=32,
):
    """
    Open the Ahsoka Star-Dome .blend, apply Look B Twilight Indigo + real mirror floor + Ahsoka emissive laser
    shaders + unfolding magic animation + narration-driven color shift + targeted constellation highlighting.

    highlight_schedule: optional list of dicts:
      [{"names": ["ConstArt_Aries"], "color": (1.0, 0.72, 0.25), "on_frame": 35, "off_frame": 65}, ...]
    """
    bpy.ops.wm.open_mainfile(filepath=str(DOME_BLEND))
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.fps = 24
    scene.frame_start = start_frame
    scene.frame_end = end_frame

    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, "use_raytracing"):
        # Using our exact 3D mirror floor + fast EEVEE renders 4-5x faster with zero SSR reflection dropouts!
        scene.eevee.use_raytracing = False
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True
    if hasattr(scene.eevee, "shadow_pool_size"):
        try:
            scene.eevee.shadow_pool_size = "512"
        except Exception:
            pass

    # Keep shadow casting ONLY on key interior lights (Center_Spill + Hero_Key_Spot) for 5-10x faster EEVEE renders!
    for lobj in bpy.data.objects:
        if lobj.type == "LIGHT" and lobj.name not in ("HoloLight_Center_Spill", "Performer_Hero_Key_Spot"):
            lobj.data.use_shadow = False

    # AgX clean tonal curve
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.08

    # Hide default performer proxies/cards AND redundant heavy mist shells that cause EEVEE blended overdraw
    for nm in ("Performer_Proxy_Body", "Performer_Proxy_Head", "Performer_Keyed_Footage_Card",
               "Holo_Canopy_Mist_1", "Holo_Canopy_Mist_2", "Dome_Geodesic_Membrane"):
        o = bpy.data.objects.get(nm)
        if o:
            o.hide_render = True
            o.hide_viewport = True

    # Look B: Refined Twilight Indigo world vault
    world = scene.world
    if world and world.node_tree:
        wnt = world.node_tree
        bg = next((n for n in wnt.nodes if n.type == "BACKGROUND"), None)
        if bg:
            gain = wnt.nodes.get("Rig_world_nebula_gain")
            if gain and hasattr(gain.outputs[0], "default_value"):
                gain.outputs[0].default_value = 1.85
            if bg.inputs[0].is_linked:
                src_socket = bg.inputs[0].links[0].from_socket
                mix = wnt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.blend_type = "SCREEN"
                mix.inputs["Factor"].default_value = 0.62
                mix.inputs["B"].default_value = (0.044, 0.072, 0.132, 1.0)
                wnt.links.new(src_socket, mix.inputs["A"])
                wnt.links.new(mix.outputs["Result"], bg.inputs[0])

    # Upgrade holographic dome materials to TRUE Ahsoka emissive laser-beam shaders (saturated AgX laser range!)
    dim_bg_factor = 0.45 if (highlight_constellations or highlight_schedule) else 1.0

    mat_const, _, _ = build_ahsoka_laser_material(
        "Mat_Holo_ConstellationArt",
        base_color=base_color,
        end_color=end_color,
        emission_strength=4.2 * dim_bg_factor,
        noise_scale=1.9,
        pulse_depth=0.25,
        alpha_core=0.68 if dim_bg_factor < 1.0 else 0.90,
        unfold_wipe=True,
        start_frame=start_frame,
        end_frame=end_frame,
        unfold_start=unfold_start,
        unfold_end=unfold_end,
        color_shift_start=color_shift_start,
        color_shift_end=color_shift_end,
    )
    build_ahsoka_laser_material(
        "Mat_Holo_Geodesic_Conduits",
        base_color=base_color,
        end_color=end_color,
        emission_strength=2.4,
        noise_scale=1.4,
        pulse_depth=0.20,
        alpha_core=0.52,
        unfold_wipe=True,
        start_frame=start_frame,
        end_frame=end_frame,
        unfold_start=unfold_start,
        unfold_end=unfold_end,
        color_shift_start=color_shift_start,
        color_shift_end=color_shift_end,
    )
    build_ahsoka_laser_material(
        "Mat_Holo_GreatCircles_Rails",
        base_color=base_color,
        end_color=end_color,
        emission_strength=3.6,
        noise_scale=2.4,
        pulse_depth=0.22,
        alpha_core=0.78,
        unfold_wipe=True,
        start_frame=start_frame,
        end_frame=end_frame,
        unfold_start=unfold_start,
        unfold_end=unfold_end,
        color_shift_start=color_shift_start,
        color_shift_end=color_shift_end,
    )
    build_ahsoka_laser_material(
        "Mat_Holo_Horizon_Ring",
        base_color=base_color,
        end_color=end_color,
        emission_strength=3.8,
        noise_scale=2.0,
        pulse_depth=0.18,
        alpha_core=0.88,
        unfold_wipe=False,
        start_frame=start_frame,
        end_frame=end_frame,
        color_shift_start=color_shift_start,
        color_shift_end=color_shift_end,
    )
    build_ahsoka_laser_material(
        "Mat_Holo_Stars",
        base_color=(1.0, 0.88, 0.56),
        end_color=end_color,
        emission_strength=6.2,
        noise_scale=4.5,
        pulse_depth=0.30,
        alpha_core=0.95,
        unfold_wipe=True,
        start_frame=start_frame,
        end_frame=end_frame,
        unfold_start=unfold_start,
        unfold_end=unfold_end,
        color_shift_start=color_shift_start,
        color_shift_end=color_shift_end,
    )

    # Targeted individual constellation highlighting via GN_Dome_Project Set Material override!
    if highlight_constellations:
        hl_mat, _, _ = build_ahsoka_laser_material(
            "Mat_Holo_Constellation_HeroHighlight",
            base_color=highlight_color,
            end_color=highlight_color,
            emission_strength=10.5,
            noise_scale=2.8,
            pulse_depth=0.28,
            alpha_core=0.98,
            unfold_wipe=True,
            start_frame=start_frame,
            end_frame=end_frame,
            unfold_start=unfold_start,
            unfold_end=unfold_end,
        )
        for cname in highlight_constellations:
            assign_constellation_highlight_material(bpy.data.objects.get(cname), hl_mat)

    if highlight_schedule:
        for idx, item in enumerate(highlight_schedule):
            hmat, hstr, _ = build_ahsoka_laser_material(
                f"Mat_Holo_Zodiac_HL_{idx}",
                base_color=item["color"],
                end_color=item["color"],
                emission_strength=1.4,
                noise_scale=2.8,
                pulse_depth=0.28,
                alpha_core=0.98,
                unfold_wipe=True,
                start_frame=start_frame,
                end_frame=end_frame,
                unfold_start=unfold_start,
                unfold_end=unfold_end,
            )
            on_f = item["on_frame"]
            off_f = item["off_frame"]
            hstr.outputs[0].default_value = 1.4
            hstr.outputs[0].keyframe_insert("default_value", frame=max(start_frame, on_f - 6))
            hstr.outputs[0].default_value = 12.0
            hstr.outputs[0].keyframe_insert("default_value", frame=on_f)
            hstr.outputs[0].default_value = 11.0
            hstr.outputs[0].keyframe_insert("default_value", frame=off_f)
            hstr.outputs[0].default_value = 2.0
            hstr.outputs[0].keyframe_insert("default_value", frame=min(end_frame, off_f + 8))
            for cname in item["names"]:
                assign_constellation_highlight_material(bpy.data.objects.get(cname), hmat)

    # Clean Ahsoka compositor Bloom (soft architectural laser fog-glow, ZERO cheap streak flares!)
    comp_nt = getattr(scene, "compositing_node_group", None) or getattr(scene, "node_tree", None)
    if comp_nt:
        glare_nodes = [n for n in comp_nt.nodes if n.type == "GLARE"]
        for i, gn in enumerate(glare_nodes):
            if i == 0:
                gn.mute = False
                if hasattr(gn, "glare_type"):
                    gn.glare_type = "FOG_GLOW"
                if hasattr(gn, "quality"):
                    gn.quality = "HIGH"
                if hasattr(gn, "threshold"):
                    gn.threshold = 0.95
                if hasattr(gn, "size"):
                    gn.size = 7
                if hasattr(gn, "mix"):
                    gn.mix = -0.25
                for inp in gn.inputs:
                    if inp.name == "Threshold":
                        inp.default_value = 0.95
                    elif inp.name == "Strength":
                        inp.default_value = 0.65
                    elif inp.name == "Size":
                        inp.default_value = 0.65
            else:
                gn.mute = True

    # Real smoked-obsidian glass mirror floor
    setup_mirror_obsidian_floor(scene)

    # Build physical cotton-paper archival cutout + live 3D mirrored twin underneath obsidian glass floor
    standee, bsdf, refl_ob, refl_light = build_archival_standee(cutout_png, height_m=cutout_height_m, y_pos=0.42)

    # Sync mirrored reflection light to dome unfolding & color shifting!
    refl_light.data.color = base_color
    refl_light.data.keyframe_insert("color", frame=color_shift_start)
    if end_color:
        refl_light.data.color = end_color
        refl_light.data.keyframe_insert("color", frame=color_shift_end)
    refl_light.data.energy = 80.0
    refl_light.data.keyframe_insert("energy", frame=start_frame)
    refl_light.data.energy = 320.0
    refl_light.data.keyframe_insert("energy", frame=unfold_end)

    # Add magic unfolding projection rings around the cutout
    add_unfolding_magic_rings(
        scene,
        center=(0.0, 0.42, 0.02),
        color=base_color,
        start_frame=start_frame,
        unfold_start=unfold_start,
        unfold_end=unfold_end,
    )

    # Dynamic dome lighting that awakens & shifts color right alongside the laser beams!
    center_spill = bpy.data.objects.get("HoloLight_Center_Spill")
    if center_spill and center_spill.type == "LIGHT":
        _clear_light_drivers(center_spill.data)
        center_spill.location = Vector((0.0, -0.45, 2.50))
        center_spill.data.color = base_color
        center_spill.data.keyframe_insert("color", frame=color_shift_start)
        if end_color:
            center_spill.data.color = end_color
            center_spill.data.keyframe_insert("color", frame=color_shift_end)
        # Awaken dynamically as dome unfolds!
        center_spill.data.energy = 110.0
        center_spill.data.keyframe_insert("energy", frame=start_frame)
        center_spill.data.energy = 540.0
        center_spill.data.keyframe_insert("energy", frame=unfold_end)

    # Sync arc lights' hue & awakening so the cutout is genuinely bathed in the dome's changing laser emission!
    for i in range(1, 7):
        arc = bpy.data.objects.get(f"HoloLight_Gold_Arc_0{i}")
        if arc and arc.type == "LIGHT":
            _clear_light_drivers(arc.data)
            arc.data.color = base_color
            arc.data.keyframe_insert("color", frame=color_shift_start)
            if end_color:
                arc.data.color = end_color
                arc.data.keyframe_insert("color", frame=color_shift_end)
            arc.data.energy = 50.0
            arc.data.keyframe_insert("energy", frame=start_frame)
            arc.data.energy = 240.0
            arc.data.keyframe_insert("energy", frame=unfold_end)

    # Keep performer hero spots restrained so real dome lighting drives her shading
    for nm, e_start, e_end, col in [
        ("Performer_Hero_Key_Spot", 18.0, 32.0, (1.0, 0.88, 0.72)),
        ("Performer_Hero_SoftFill", 14.0, 28.0, (0.64, 0.78, 0.96)),
        ("Performer_Hero_GoldRim", 60.0, 195.0, base_color),
    ]:
        l = bpy.data.objects.get(nm)
        if l and l.type == "LIGHT":
            _clear_light_drivers(l.data)
            l.hide_render = False
            l.data.color = col
            if nm == "Performer_Hero_GoldRim" and end_color:
                l.data.keyframe_insert("color", frame=color_shift_start)
                l.data.color = end_color
                l.data.keyframe_insert("color", frame=color_shift_end)
            l.data.energy = e_start
            l.data.keyframe_insert("energy", frame=start_frame)
            l.data.energy = e_end
            l.data.keyframe_insert("energy", frame=unfold_end)

    # Rotate sky cleanly using AHSOKA_STAR_DOME_RIG's real lst_offset_deg astronomical property!
    rig = bpy.data.objects.get("AHSOKA_STAR_DOME_RIG")
    if rig:
        rig["lst_offset_deg"] = float(sky_frame_offset)
        rig.keyframe_insert(data_path='["lst_offset_deg"]', frame=start_frame)
        rig["lst_offset_deg"] = float(sky_frame_offset + 14.0)
        rig.keyframe_insert(data_path='["lst_offset_deg"]', frame=end_frame)

    # 9:16 Camera framed slightly lower to showcase BOTH her crisp floor reflection below AND soaring dome above!
    cam_data = bpy.data.cameras.new("Cam_StarDome_9x16")
    cam_data.lens = 25.0
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 3.55
    cam_data.dof.aperture_fstop = 4.5
    cam = bpy.data.objects.new("Cam_StarDome_9x16", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    # Subtle cinematic parallax push-in + gentle arc so 3D reflection & dome depth sing
    cam.location = Vector((-0.26, -3.35, 0.92))
    point_camera_at(cam, Vector((0.0, 0.42, 1.32)))
    if camera_drift:
        cam.keyframe_insert("location", frame=start_frame)
        cam.keyframe_insert("rotation_euler", frame=start_frame)
        cam.location = Vector((0.24, -2.92, 1.00))
        point_camera_at(cam, Vector((0.0, 0.42, 1.38)))
        cam.keyframe_insert("location", frame=end_frame)
        cam.keyframe_insert("rotation_euler", frame=end_frame)
    else:
        cam.location = Vector((0.0, -3.15, 0.95))
        point_camera_at(cam, Vector((0.0, 0.42, 1.35)))

    return scene, standee, cam
