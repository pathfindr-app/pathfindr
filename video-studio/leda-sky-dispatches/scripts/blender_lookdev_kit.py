"""
Leda Sky Dispatches — Reusable Blender 4.2.3 LTS EEVEE Next Lookdev Kit
=======================================================================
Enforces `BLENDER_EEVEE_LOOKDEV_STANDARD.md`:
  - `BLENDER_EEVEE_NEXT` + `AgX - Medium High Contrast` + EEVEE Raytracing enabled.
  - Mandatory Compositor stack: real `FOG_GLOW` Bloom + subtle Chromatic Aberration
    (`CompositorNodeLensdist`, dispersion=0.0055, distort=-0.004, use_fit=True).
  - High-craft procedural/projected PBR materials WITH real physical imperfections:
      * `make_imperfect_brass_mat`   — brushed antique brass with micro-scratches, patina & smudge roughness
      * `make_hammered_gold_mat`     — hammered/beaten heirloom gold with tactile dimple bump & warm edge sheen
      * `make_basalt_stone_mat`      — Haleakala volcanic basalt/cinder rock with multi-scale fracture & pore bump
      * `make_archival_earth_mat`    — tactile museum-globe Earth with continent relief, satin oceans & parchment matte land
      * `make_solar_glow_mat`        — luminous granulated golden Sun plasma (drives real Compositor Bloom)
      * `make_soft_cloud_mat`        — translucent warm cut-paper / atmospheric cloud mist
"""

import math
import bpy
from mathutils import Vector


def hex_to_linear(hex_str: str):
    h = hex_str.lstrip("#")
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), 1.0)


def configure_eevee_studio_scene(scene, width=1080, height=1920, fps=24, samples=32):
    """Configure Blender 4.2 EEVEE Next with AgX, raytracing, and crisp 9:16 output."""
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = samples
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        try:
            scene.view_settings.look = "AgX - Punchy"
        except Exception:
            pass
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    setup_studio_compositor(scene)


def setup_studio_compositor(
    scene,
    bloom_threshold=1.10,
    bloom_mix=-0.35,
    bloom_size=7,
    chromatic_aberration=0.0055,
    lens_distort=-0.004,
):
    """Mandatory Leda Studio Compositor: Real FOG_GLOW Bloom + Subtle Chromatic Aberration."""
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()

    rl = nt.nodes.new("CompositorNodeRLayers")
    rl.location = (-400, 0)

    glare = nt.nodes.new("CompositorNodeGlare")
    glare.location = (-120, 0)
    glare.glare_type = "FOG_GLOW"
    glare.quality = "HIGH"
    glare.threshold = bloom_threshold
    glare.mix = bloom_mix
    glare.size = bloom_size

    lens = nt.nodes.new("CompositorNodeLensdist")
    lens.location = (160, 0)
    lens.use_fit = True
    lens.use_jitter = False
    dist_key = "Distortion" if "Distortion" in lens.inputs else "Distort"
    lens.inputs[dist_key].default_value = lens_distort
    lens.inputs["Dispersion"].default_value = chromatic_aberration

    comp = nt.nodes.new("CompositorNodeComposite")
    comp.location = (440, 0)

    nt.links.new(rl.outputs["Image"], glare.inputs["Image"])
    nt.links.new(glare.outputs["Image"], lens.inputs["Image"])
    nt.links.new(lens.outputs["Image"], comp.inputs["Image"])
    return {"glare": glare, "lens": lens}


def _new_mat(name: str):
    if name in bpy.data.materials:
        bpy.data.materials.remove(bpy.data.materials[name], do_unlink=True)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (260, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m, nt, bsdf


def make_imperfect_brass_mat(name="Mat_Imperfect_Brass", base_hex="#DCBA6C", patina_hex="#7A5E2E", rough_min=0.18, rough_max=0.40):
    """Brushed antique brass with anisotropic micro-scratches, patina blotches & smudge roughness."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Metallic"].default_value = 0.96

    tc = nt.nodes.new("ShaderNodeTexCoord")
    # Stretched anisotropic brush scratches
    mp_brush = nt.nodes.new("ShaderNodeMapping")
    mp_brush.inputs["Scale"].default_value = (18.0, 260.0, 18.0)
    nt.links.new(tc.outputs["Object"], mp_brush.inputs["Vector"])

    n_brush = nt.nodes.new("ShaderNodeTexNoise")
    n_brush.inputs["Scale"].default_value = 2.8
    n_brush.inputs["Detail"].default_value = 10.0
    n_brush.inputs["Roughness"].default_value = 0.65
    nt.links.new(mp_brush.outputs["Vector"], n_brush.inputs["Vector"])

    # Organic patina & finger-smudge roughness variation
    n_patina = nt.nodes.new("ShaderNodeTexNoise")
    n_patina.inputs["Scale"].default_value = 7.5
    n_patina.inputs["Detail"].default_value = 8.0
    n_patina.inputs["Roughness"].default_value = 0.62
    n_patina.inputs["Distortion"].default_value = 0.35
    nt.links.new(tc.outputs["Object"], n_patina.inputs["Vector"])

    # Fine pitting speckles
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 55.0
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    # Mix warm brass & darker aged patina
    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["A"].default_value = hex_to_linear(base_hex)
    mix_col.inputs["B"].default_value = hex_to_linear(patina_hex)
    ramp_p = nt.nodes.new("ShaderNodeValToRGB")
    ramp_p.color_ramp.elements[0].position = 0.35
    ramp_p.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_p.color_ramp.elements[1].position = 0.78
    ramp_p.color_ramp.elements[1].color = (0.52, 0.52, 0.52, 1.0)
    nt.links.new(n_patina.outputs["Fac"], ramp_p.inputs["Fac"])
    nt.links.new(ramp_p.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    # Combine brush + smudge into realistic imperfect roughness
    mr_rough = nt.nodes.new("ShaderNodeMapRange")
    mr_rough.inputs["From Min"].default_value = 0.25
    mr_rough.inputs["From Max"].default_value = 0.78
    mr_rough.inputs["To Min"].default_value = rough_min
    mr_rough.inputs["To Max"].default_value = rough_max
    math_r = nt.nodes.new("ShaderNodeMath")
    math_r.operation = "MULTIPLY_ADD"
    math_r.inputs[1].default_value = 0.55
    nt.links.new(n_patina.outputs["Fac"], math_r.inputs[0])
    nt.links.new(n_brush.outputs["Fac"], math_r.inputs[2])
    nt.links.new(math_r.outputs["Value"], mr_rough.inputs["Value"])
    nt.links.new(mr_rough.outputs["Result"], bsdf.inputs["Roughness"])

    # Dual-layer bump: fine scratches + subtle hammered pits
    bump_pit = nt.nodes.new("ShaderNodeBump")
    bump_pit.inputs["Strength"].default_value = 0.06
    bump_pit.inputs["Distance"].default_value = 0.004
    nt.links.new(vor.outputs["Distance"], bump_pit.inputs["Height"])

    bump_br = nt.nodes.new("ShaderNodeBump")
    bump_br.inputs["Strength"].default_value = 0.09
    bump_br.inputs["Distance"].default_value = 0.002
    nt.links.new(n_brush.outputs["Fac"], bump_br.inputs["Height"])
    nt.links.new(bump_pit.outputs["Normal"], bump_br.inputs["Normal"])
    nt.links.new(bump_br.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_hammered_gold_mat(name="Mat_Hammered_Gold", base_hex="#F0CA6C", patina_hex="#A87E32"):
    """Heirloom hammered gold with organic dimple relief & warm metallic sheen."""
    m = make_imperfect_brass_mat(name, base_hex=base_hex, patina_hex=patina_hex, rough_min=0.14, rough_max=0.34)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    tc = next(n for n in nt.nodes if n.type == "TEX_COORD")
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "SMOOTH_F1"
    vor.inputs["Scale"].default_value = 24.0
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    b_ham = nt.nodes.new("ShaderNodeBump")
    b_ham.inputs["Strength"].default_value = 0.14
    b_ham.inputs["Distance"].default_value = 0.008
    nt.links.new(vor.outputs["Distance"], b_ham.inputs["Height"])
    if bsdf.inputs["Normal"].links:
        prev_n = bsdf.inputs["Normal"].links[0].from_socket
        nt.links.new(prev_n, b_ham.inputs["Normal"])
    nt.links.new(b_ham.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_basalt_stone_mat(name="Mat_Haleakala_Basalt", dark_hex="#3A2D29", cinder_hex="#9B5845", dust_hex="#C4A58B"):
    """Haleakala volcanic basalt & terracotta cinder stone with rich geological imperfections."""
    m, nt, bsdf = _new_mat(name)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.35

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 3.2
    n_macro.inputs["Detail"].default_value = 12.0
    n_macro.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    n_micro = nt.nodes.new("ShaderNodeTexNoise")
    n_micro.inputs["Scale"].default_value = 42.0
    n_micro.inputs["Detail"].default_value = 10.0
    n_micro.inputs["Roughness"].default_value = 0.78
    nt.links.new(tc.outputs["Object"], n_micro.inputs["Vector"])

    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 8.5
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.25
    cr.elements[0].color = hex_to_linear(dark_hex)
    e1 = cr.elements.new(0.58)
    e1.color = hex_to_linear(cinder_hex)
    cr.elements[1].position = 0.84
    cr.elements[1].color = hex_to_linear(dust_hex)
    nt.links.new(n_macro.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["To Min"].default_value = 0.68
    mr_r.inputs["To Max"].default_value = 0.94
    nt.links.new(n_micro.outputs["Fac"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    b1 = nt.nodes.new("ShaderNodeBump")
    b1.inputs["Strength"].default_value = 0.36
    b1.inputs["Distance"].default_value = 0.025
    nt.links.new(vor.outputs["Distance"], b1.inputs["Height"])

    b2 = nt.nodes.new("ShaderNodeBump")
    b2.inputs["Strength"].default_value = 0.28
    b2.inputs["Distance"].default_value = 0.008
    nt.links.new(n_micro.outputs["Fac"], b2.inputs["Height"])
    nt.links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    nt.links.new(b2.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_archival_earth_mat(name="Mat_Archival_Earth"):
    """Tactile hand-crafted antique globe Earth (deep jewel-teal oceans, warm ochre-sage continents, fine enamel bump)."""
    m, nt, bsdf = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")

    n_cont = nt.nodes.new("ShaderNodeTexNoise")
    n_cont.inputs["Scale"].default_value = 2.6
    n_cont.inputs["Detail"].default_value = 10.0
    n_cont.inputs["Roughness"].default_value = 0.60
    n_cont.inputs["Distortion"].default_value = 0.25
    nt.links.new(tc.outputs["Object"], n_cont.inputs["Vector"])

    n_grain = nt.nodes.new("ShaderNodeTexNoise")
    n_grain.inputs["Scale"].default_value = 68.0
    n_grain.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], n_grain.inputs["Vector"])

    # Land vs ocean mask
    ramp_mask = nt.nodes.new("ShaderNodeValToRGB")
    ramp_mask.color_ramp.elements[0].position = 0.49
    ramp_mask.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    ramp_mask.color_ramp.elements[1].position = 0.54
    ramp_mask.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
    nt.links.new(n_cont.outputs["Fac"], ramp_mask.inputs["Fac"])

    mix_col = nt.nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.inputs["A"].default_value = hex_to_linear("#1B5263")  # Jewel archival teal ocean
    mix_col.inputs["B"].default_value = hex_to_linear("#9EB89A")  # Sage celadon + parchment continent
    nt.links.new(ramp_mask.outputs["Color"], mix_col.inputs["Factor"])
    nt.links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])

    # Oceans satin-reflective (0.28), continents matte cotton-paper (0.76)
    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["To Min"].default_value = 0.28
    mr_r.inputs["To Max"].default_value = 0.78
    nt.links.new(ramp_mask.outputs["Color"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])

    # Raised relief continents + subtle vintage enamel paper grain
    b_land = nt.nodes.new("ShaderNodeBump")
    b_land.inputs["Strength"].default_value = 0.22
    b_land.inputs["Distance"].default_value = 0.012
    nt.links.new(ramp_mask.outputs["Color"], b_land.inputs["Height"])

    b_grain = nt.nodes.new("ShaderNodeBump")
    b_grain.inputs["Strength"].default_value = 0.07
    b_grain.inputs["Distance"].default_value = 0.003
    nt.links.new(n_grain.outputs["Fac"], b_grain.inputs["Height"])
    nt.links.new(b_land.outputs["Normal"], b_grain.inputs["Normal"])
    nt.links.new(b_grain.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def make_solar_glow_mat(name="Mat_Solar_Glow", core_hex="#FFE8A8", edge_hex="#E6844C", strength=7.5):
    """Granulated luminous golden Sun plasma driving authentic Compositor FOG_GLOW Bloom."""
    m, nt, bsdf = _new_mat(name)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_gran = nt.nodes.new("ShaderNodeTexNoise")
    n_gran.inputs["Scale"].default_value = 11.0
    n_gran.inputs["Detail"].default_value = 9.0
    n_gran.inputs["Distortion"].default_value = 0.6
    nt.links.new(tc.outputs["Object"], n_gran.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = hex_to_linear(edge_hex)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = hex_to_linear(core_hex)
    nt.links.new(n_gran.outputs["Fac"], ramp.inputs["Fac"])

    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = strength
    bsdf.inputs["Roughness"].default_value = 0.45
    return m


def make_arc_glow_mat(name="Mat_Arc_Glow", color_hex="#F6CC62", strength=3.4):
    """Warm brushed glowing brass rail for mathematically exact solar altitude arcs."""
    m, nt, bsdf = _new_mat(name)
    col = hex_to_linear(color_hex)
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Metallic"].default_value = 0.85
    bsdf.inputs["Roughness"].default_value = 0.26
    bsdf.inputs["Emission Color"].default_value = col
    bsdf.inputs["Emission Strength"].default_value = strength
    return m


def aim_camera(cam, loc, target, lens_mm=50.0, dof_fstop=None):
    cam.location = Vector(loc)
    cam.data.lens = lens_mm
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if dof_fstop is not None:
        cam.data.dof.use_dof = True
        cam.data.dof.focus_distance = direction.length
        cam.data.dof.aperture_fstop = dof_fstop
    else:
        cam.data.dof.use_dof = False
