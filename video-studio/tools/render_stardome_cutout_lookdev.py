#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Geodesic Star-Dome Archival Cutout Look-Dev (Blender 5.3 EEVEE)
Opens the real 12m Ahsoka Geodesic Star-Dome (.blend), places a crisp transparent archival watercolor
cutout standee (Enheduanna) inside catching real golden starlight emission from the dome, and renders
two tasteful 9:16 (1080x1920) EEVEE lighting looks for owner review:
  - Look A: Midnight Gold Sanctuary (deep petrol-teal Ahsoka dome + natural warm gold starlight rim)
  - Look B: Twilight Editorial Sanctuary (lifted dusty twilight-indigo + soft blush-gold horizon warmth)
"""

import math
import time
from pathlib import Path

import bpy
from mathutils import Vector

REPO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
DOME_BLEND = REPO_ROOT / "output" / "celestial-ahsoka-dome" / "ahsoka_geodesic_stardome_music_visual.blend"
CUTOUT_PNG = REPO_ROOT / "video-studio" / "episodes" / "08-enheduanna-ur" / "lookdev" / "cutout_enheduanna.png"
OUT_DIR = REPO_ROOT / "video-studio" / "lookdev-stardome"


def point_camera_at(cam_obj, target_vec):
    direction = Vector(target_vec) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def build_archival_standee(img_path: Path, height_m: float = 1.72):
    img = bpy.data.images.load(str(img_path), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    img.alpha_mode = "STRAIGHT"
    w_px, h_px = img.size
    aspect = (w_px / h_px) if h_px > 0 else (2.0 / 3.0)
    width_m = height_m * aspect

    # Create crisp vertical paper-cutout standee plane resting on Z = 0.02m (just above floor)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, 0.0, 0.0))
    ob = bpy.context.active_object
    ob.name = "Enheduanna_Archival_Standee"
    # Place cutout at y=+0.42 (inside the golden performer ring, just behind HoloLight_Center_Spill at y=0)
    # so the dome's own golden zenith & front-arc emission naturally bathes her front face top-to-bottom!
    ob.scale = (width_m, height_m, 1.0)
    ob.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    ob.location = (0.0, 0.42, height_m * 0.5 + 0.002)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Physical matte archival cotton-paper shader that genuinely reacts to the dome's real practical lights!
    mat = bpy.data.materials.new("Mat_Archival_Cutout_Standee")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.extension = "CLIP"

    # Subtle cold-press cotton-paper micro-tooth bump so grazing gold light from the dome catches real paper grain
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 95.0
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.65
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.004

    # Slight velvet paper sheen so grazing golden starlight catches her watercolor cotton tooth
    bsdf.inputs["Roughness"].default_value = 0.82
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.16
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.45
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.48
    if "Sheen Tint" in bsdf.inputs:
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.82, 0.48, 1.0)
    # Minimal self-illumination (0.015) so 95%+ of her shading comes naturally from the dome's golden starlight!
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

    # EEVEE 5.3 crisp alpha & real cast-shadow handling
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    if hasattr(mat, "shadow_method"):
        mat.shadow_method = "CLIP"
    ob.data.materials.append(mat)
    return ob, bsdf


def setup_scene_eevee():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 48
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True
    if hasattr(scene.eevee, "use_shadows"):
        scene.eevee.use_shadows = True
    if hasattr(scene.eevee, "shadow_pool_size"):
        try:
            scene.eevee.shadow_pool_size = "1024"
        except Exception:
            pass

    # Disable shadow casting on exterior spill lights so interior dome + cutout shadows never overflow buffer
    for i in range(1, 5):
        ext = bpy.data.objects.get(f"HoloLight_Exterior_Spill_0{i}")
        if ext and ext.type == "LIGHT":
            ext.data.use_shadow = False

    # Polish obsidian stage floor subtly so Enheduanna & the golden constellations cast delicate grounded reflections
    floor_mat = bpy.data.materials.get("Mat_Stage_Reflective_Obsidian")
    if floor_mat and floor_mat.node_tree:
        rf = floor_mat.node_tree.nodes.get("Rig_floor_roughness")
        if rf and hasattr(rf.outputs[0], "default_value"):
            rf.outputs[0].default_value = 0.11

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.05

    # Set frame to a rich mid-night astronomical moment where Orion, Taurus, Perseus & Auriga arc overhead
    scene.frame_set(210)

    # Hide default performer proxies/cards so ONLY our archival paper cutout stands inside the dome
    for nm in ("Performer_Proxy_Body", "Performer_Proxy_Head", "Performer_Keyed_Footage_Card"):
        o = bpy.data.objects.get(nm)
        if o:
            o.hide_render = True
            o.hide_viewport = True

    # Ensure crisp 9:16 framing showcasing Enheduanna (heroic & grounded with subtle reflection) + soaring golden dome overhead
    cam_data = bpy.data.cameras.new("Cam_LookDev_9x16")
    cam_data.lens = 27.0
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = 3.28
    cam_data.dof.aperture_fstop = 4.5
    cam = bpy.data.objects.new("Cam_LookDev_9x16", cam_data)
    scene.collection.objects.link(cam)
    cam.location = Vector((0.0, -2.85, 0.96))
    point_camera_at(cam, Vector((0.0, 0.42, 1.56)))
    scene.camera = cam

    # Dial HoloLight_Center_Spill slightly so golden starlight wraps her head/shoulders richly without clipping watercolor ink
    center_spill = bpy.data.objects.get("HoloLight_Center_Spill")
    if center_spill and center_spill.type == "LIGHT":
        center_spill.data.energy = 580.0
        center_spill.location = Vector((0.0, -0.35, 2.55))

    # Let the DOME'S OWN golden emission lights do the heavy lifting; keep performer spots ultra-subtle & gold-matched
    for nm in ("Performer_Hero_Key_Spot", "Performer_Hero_SoftFill", "Performer_Hero_GoldRim"):
        l = bpy.data.objects.get(nm)
        if l and l.type == "LIGHT":
            l.hide_render = False
            if nm == "Performer_Hero_Key_Spot":
                l.data.energy = 26.0
                l.data.color = (1.0, 0.80, 0.46)
            elif nm == "Performer_Hero_SoftFill":
                l.data.energy = 22.0
                l.data.color = (0.48, 0.72, 0.84)
            elif nm == "Performer_Hero_GoldRim":
                l.data.energy = 190.0
                l.data.color = (1.0, 0.76, 0.36)

    # Disable harsh compositor streaks if present; keep clean subtle bloom (Blender 5.3 safe)
    comp_nt = getattr(scene, "compositing_node_group", None) or getattr(scene, "node_tree", None)
    if comp_nt:
        for n in comp_nt.nodes:
            if n.type == "GLARE":
                if hasattr(n, "mix"):
                    n.mix = -0.35
                if hasattr(n, "threshold"):
                    n.threshold = 1.35

    return scene


def configure_look_b_twilight(scene, standee_bsdf):
    """Look B: Lifted soft twilight-editorial sanctuary (dusty indigo vault + dark mirrored slate floor + warm rose-gold rim)."""
    scene.view_settings.exposure = 0.12
    if standee_bsdf and "Emission Strength" in standee_bsdf.inputs:
        standee_bsdf.inputs["Emission Strength"].default_value = 0.02

    # Properly blend the linked Ahsoka_Dome_Cosmos_World color into a refined dusty twilight-indigo/teal
    world = scene.world
    if world and world.node_tree:
        wnt = world.node_tree
        bg = next((n for n in wnt.nodes if n.type == "BACKGROUND"), None)
        if bg:
            gain = wnt.nodes.get("Rig_world_nebula_gain")
            if gain and hasattr(gain.outputs[0], "default_value"):
                gain.outputs[0].default_value = 1.95
            if bg.inputs[0].is_linked:
                src_socket = bg.inputs[0].links[0].from_socket
                mix = wnt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.blend_type = "SCREEN"
                mix.inputs["Factor"].default_value = 0.65
                mix.inputs["B"].default_value = (0.052, 0.082, 0.145, 1.0)
                wnt.links.new(src_socket, mix.inputs["A"])
                wnt.links.new(mix.outputs["Result"], bg.inputs[0])

    # Keep the obsidian floor DARK and mirrored (never washed out white!), just slightly velvet twilight-indigo
    floor_mat = bpy.data.materials.get("Mat_Stage_Reflective_Obsidian")
    if floor_mat and floor_mat.node_tree:
        rf = floor_mat.node_tree.nodes.get("Rig_floor_roughness")
        if rf and hasattr(rf.outputs[0], "default_value"):
            rf.outputs[0].default_value = 0.13

    # Subtle warm champagne-peach tint on key without blowing out highlights
    key = bpy.data.objects.get("Performer_Hero_Key_Spot")
    if key and key.type == "LIGHT":
        key.data.energy = 34.0
        key.data.color = (1.0, 0.84, 0.66)
    fill = bpy.data.objects.get("Performer_Hero_SoftFill")
    if fill and fill.type == "LIGHT":
        fill.data.energy = 34.0
        fill.data.color = (0.70, 0.78, 0.96)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    bpy.ops.wm.open_mainfile(filepath=str(DOME_BLEND))
    scene = setup_scene_eevee()
    _, bsdf = build_archival_standee(CUTOUT_PNG, height_m=1.74)

    # Render Look A — Midnight Gold Sanctuary
    out_a = OUT_DIR / "lookdev_stardome_A_midnight_gold.png"
    scene.render.filepath = str(out_a)
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"Rendered Look A in {time.time() - t1:.1f}s -> {out_a}", flush=True)

    # Render Look B — Twilight Editorial Sanctuary
    configure_look_b_twilight(scene, bsdf)
    out_b = OUT_DIR / "lookdev_stardome_B_twilight_editorial.png"
    scene.render.filepath = str(out_b)
    t2 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"Rendered Look B in {time.time() - t2:.1f}s -> {out_b}", flush=True)
    print(f"Total look-dev elapsed: {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
