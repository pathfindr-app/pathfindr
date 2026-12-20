#!/usr/bin/env python3
"""Generates scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb (v2.0)

Weapons-grade repeatable Google Colab L4 GPU studio across ALL 6 Hawaiian Islands
(oahu_1938, maui_1942, hawaii_1945, kauai_1960, molokai_1947, niihau_1945) with:
  1) Distinct Pathfindr Signature Lighting: Northwest Golden-Hour Raking Sun
     (azimuth 312 deg -> SE down-right shadows, elevation 24 deg, 5.0 deg disc,
      warm golden sun (1.0, 0.90, 0.73), cool slate-indigo sky (0.66, 0.74, 0.88) @ 0.50)
  2) Ungated direct source auto-download (Oahu 1938 USGS Bulletin_2_Plate_2.pdf via pymupdf)
     + Smart Drive-cache pickup with HTML/Cloudflare Turnstile detection (never crashes PIL!)
  3) Multi-pass 3D pop-off extraction + SAM 2.1 on L4 GPU:
     - All legend swatch tiles (top EXPLANATION grid, bottom-left stratigraphic columns,
       wide horizontal rock strips, AND narrow vertical swatch columns beside insets)
     - Framed 3D detail inset maps (+340m plinth) WITH real local USGS 3DEP 10m DEM relief
       warped directly onto the raised inset plinths (e.g. Maui Insert A & B)
     - Full-width bottom volcanic cross-sections AND interior mini cross-sections beneath insets
     - Main island 3DEP 10m DEM + coastal plinth bevel via sub-pixel affine coastline lock
  4) Discreet Pathfindr Archival Colophon in EB Garamond tucked cleanly outside bottom neatline
     preserving exact Prodigi 36x24 (10800x7200) or 24x36 (7200x10800) 300 DPI dimensions
  5) Batch All-Hawaii mode + Enforced Gemini Vision QA Critic Gate (Cell 9) that MUST PASS
     before RUN_MODE = "MASTER" is permitted.
"""
import ast
import json
from pathlib import Path

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
CATALOG_PATH = ROOT / "scripts/vintage-relief-catalog.json"
OUT = ROOT / "scripts/colab/Pathfindr_Vintage_Relief_Studio_L4.ipynb"
OUT.parent.mkdir(parents=True, exist_ok=True)

CATALOG_JSON_STR = CATALOG_PATH.read_text(encoding="utf-8")

# Embedded Blender Cycles Python script (also AST-verified independently at build time!)
BLENDER_CYCLES_SCRIPT = r'''
import bpy, bmesh, json, math, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

rcfg = json.loads(Path(sys.argv[-1]).read_text())
WORK = Path(rcfg['work'])
z = np.load(WORK / 'z_unified_km.npy')
h, w = z.shape
W_km, H_km = rcfg['width_km'], rcfg['height_km']

used_gpu_backend = 'CPU'

def build_scene(res_x, res_y, ortho_scale, samples):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    mat = bpy.data.materials.new('ArchivalRagPaper')
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.68, 0.68, 0.68, 1.0)
    bs.inputs['Roughness'].default_value = rcfg['paper_roughness']
    if 'Specular IOR Level' in bs.inputs:
        bs.inputs['Specular IOR Level'].default_value = rcfg['paper_specular']

    world = bpy.data.worlds.new('PathfindrSlateIndigoSky')
    world.use_nodes = True
    sc = rcfg['sky_color']
    world.node_tree.nodes['Background'].inputs[0].default_value = (sc[0], sc[1], sc[2], 1.0)
    world.node_tree.nodes['Background'].inputs[1].default_value = rcfg['sky_strength']
    bpy.context.scene.world = world

    # Compass Azimuth (0=N/+Y, 90=E/+X, 312=NW -> casts SE down-right shadows!)
    az = math.radians(rcfg['sun_azimuth_deg'])
    el = math.radians(rcfg['sun_elevation_deg'])
    sx = math.sin(az) * math.cos(el)
    sy = math.cos(az) * math.cos(el)
    sz = math.sin(el)
    ray_dir = Vector((-sx, -sy, -sz)).normalized()

    sun = bpy.data.lights.new('PathfindrNWGoldenSun', 'SUN')
    sun.energy = rcfg['sun_energy']
    sun.angle = math.radians(rcfg['sun_angle_deg'])
    sun.color = tuple(rcfg['sun_color'])
    lo = bpy.data.objects.new('PathfindrNWGoldenSun', sun)
    bpy.context.collection.objects.link(lo)
    lo.rotation_euler = ray_dir.to_track_quat('-Z', 'Y').to_euler()

    cam = bpy.data.cameras.new('OrthoPlateCam')
    cam.type = 'ORTHO'
    cam.ortho_scale = ortho_scale
    _z_cam = max(140.0, float(np.max(z)) + 100.0) if z.size > 0 else 140.0
    cam.clip_end = max(500.0, _z_cam + abs(float(np.min(z))) + 250.0) if z.size > 0 else 500.0
    co = bpy.data.objects.new('OrthoPlateCam', cam)
    bpy.context.collection.objects.link(co)
    co.location = (0.0, 0.0, _z_cam)
    co.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.scene.camera = co

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4

    global used_gpu_backend
    prefs = bpy.context.preferences.addons['cycles'].preferences
    used_gpu_backend = 'CPU'
    for backend in ('OPTIX', 'CUDA', 'METAL'):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = 'GPU'
                used_gpu_backend = backend
                print("Using Cycles GPU backend:", backend, flush=True)
                break
        except Exception:
            pass
    if used_gpu_backend == 'CPU':
        scene.cycles.device = 'CPU'
        print("WARNING: No Cycles GPU backend (OPTIX/CUDA/METAL) active; using CPU!", flush=True)

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '16'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return mat

# 1. Exact flat paper reference (zero-shift albedo normalization)
mat_ref = build_scene(64, 64, 10.0, 16)
bpy.ops.mesh.primitive_plane_add(size=20.0, location=(0.0, 0.0, 0.0))
bpy.context.active_object.data.materials.append(mat_ref)
bpy.context.scene.render.filepath = rcfg['out_ref']
bpy.ops.render.render(write_still=True)

# 2. Dense unified 5-layer heightfield mesh via vectorized foreach_set
ortho_s = max(W_km, H_km)
mat = build_scene(rcfg['res_x'], rcfg['res_y'], ortho_s, rcfg['samples'])

xs = np.linspace(-W_km * 0.5, W_km * 0.5, w, dtype=np.float32)
ys = np.linspace( H_km * 0.5, -H_km * 0.5, h, dtype=np.float32)
xx, yy = np.meshgrid(xs, ys)
verts = np.stack([xx, yy, z], axis=-1).reshape(-1).astype(np.float32)

idx = np.arange(h * w, dtype=np.int32).reshape(h, w)
f0 = idx[:-1, :-1].ravel()
f1 = idx[1:,  :-1].ravel()
f2 = idx[1:,   1:].ravel()
f3 = idx[:-1,  1:].ravel()
loops = np.stack([f0, f1, f2, f3], axis=-1).ravel()
n_faces = (h - 1) * (w - 1)

mesh = bpy.data.meshes.new('PathfindrVintageReliefMesh')
mesh.vertices.add(h * w)
mesh.vertices.foreach_set('co', verts)
mesh.loops.add(n_faces * 4)
mesh.loops.foreach_set('vertex_index', loops)
mesh.polygons.add(n_faces)
mesh.polygons.foreach_set('loop_start', np.arange(0, n_faces * 4, 4, dtype=np.int32))
mesh.polygons.foreach_set('loop_total', np.full(n_faces, 4, dtype=np.int32))
mesh.polygons.foreach_set('use_smooth', np.ones(n_faces, dtype=bool))
mesh.update()

obj = bpy.data.objects.new('PathfindrVintageReliefObj', mesh)
bpy.context.collection.objects.link(obj)
obj.data.materials.append(mat)

# 3. Crisp 3D Architectural Beveled Card Geometry (`Carto_3D_Cards`) for ALL tiles, swatches & detail insets!
#    Replaces blurry heightmap displacement with exact planar-top + smooth micro-bevel prisms at ONE uniform height.
card_boxes = rcfg.get('card_boxes') or []
card_polygons = rcfg.get('card_polygons') or []
card_h_km = float(rcfg.get('card_height_km', 0.28))
if (card_boxes or card_polygons) and card_h_km > 0.0:
    max_bevel_km = max(0.015, (W_km / 2400.0) * 1.8)  # ~1.8 px at 2400px (~0.04-0.07 km on Maui)
    z_bot_km = -0.002  # Embedded 2m below z=0 paper plane -> zero light leak underneath card!
    cards_mesh = bpy.data.meshes.new('Carto_3D_Cards_Mesh')
    bm_all = bmesh.new()
    built_cards = 0

    for box in card_boxes:
        u0, v0, u1, v1 = [float(v) for v in box[:4]]
        box_h_km = float(box[4]) if len(box) >= 5 else card_h_km
        if box_h_km <= 1e-5:
            continue
        x0 = (u0 - 0.5) * W_km
        x1 = (u1 - 0.5) * W_km
        y_top = (0.5 - v0) * H_km
        y_bot = (0.5 - v1) * H_km
        bw_km = x1 - x0
        bh_km = y_top - y_bot
        if bw_km <= 1e-4 or bh_km <= 1e-4:
            continue

        bm_c = bmesh.new()
        v_bl0 = bm_c.verts.new((x0, y_bot, z_bot_km))
        v_br0 = bm_c.verts.new((x1, y_bot, z_bot_km))
        v_tr0 = bm_c.verts.new((x1, y_top, z_bot_km))
        v_tl0 = bm_c.verts.new((x0, y_top, z_bot_km))
        v_bl1 = bm_c.verts.new((x0, y_bot, box_h_km))
        v_br1 = bm_c.verts.new((x1, y_bot, box_h_km))
        v_tr1 = bm_c.verts.new((x1, y_top, box_h_km))
        v_tl1 = bm_c.verts.new((x0, y_top, box_h_km))

        # Outward-wound 6-face rectangular prism; flat-shaded primary faces -> zero inflated-blob pillowing!
        prim_faces = [
            bm_c.faces.new((v_bl0, v_tl0, v_tr0, v_br0)),  # bottom (-Z)
            bm_c.faces.new((v_bl1, v_br1, v_tr1, v_tl1)),  # top (+Z, strictly planar!)
            bm_c.faces.new((v_bl0, v_br0, v_br1, v_bl1)),  # south (-Y)
            bm_c.faces.new((v_br0, v_tr0, v_tr1, v_br1)),  # east (+X)
            bm_c.faces.new((v_tr0, v_tl0, v_tl1, v_tr1)),  # north (+Y)
            bm_c.faces.new((v_tl0, v_bl0, v_bl1, v_tl1)),  # west (-X)
        ]
        for f in prim_faces:
            f.smooth = False
        bm_c.edges.ensure_lookup_table()

        # Micro-bevel ONLY the 4 top perimeter edges + 4 vertical corner edges (leave bottom skirt crisp in paper!)
        bevel_edges = [
            e for e in bm_c.edges
            if (e.verts[0].co.z > 0.0 and e.verts[1].co.z > 0.0)
            or (abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4)
        ]
        if len(box) >= 5:
            # Stepped tint staircase prism: ultra-tight architectural micro-bevel so top face stays <=1px locked to ink!
            bevel_w = min(min(bw_km, bh_km) * 0.012, box_h_km * 0.08, max_bevel_km * 0.22)
        else:
            bevel_w = min(min(bw_km, bh_km) * 0.04, box_h_km * 0.22, max_bevel_km)
        if bevel_w > 1e-5 and bevel_edges:
            ret = bmesh.ops.bevel(
                bm_c,
                geom=bevel_edges,
                offset=bevel_w,
                offset_type='OFFSET',
                segments=3,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
            )
            for bf in ret.get('faces', []):
                bf.smooth = True

        bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
        # Copy beveled card into unified Carto_3D_Cards bmesh preserving per-face flat/smooth flags
        v_map = {v: bm_all.verts.new(v.co) for v in bm_c.verts}
        for f in bm_c.faces:
            nf = bm_all.faces.new([v_map[v] for v in f.verts])
            nf.smooth = f.smooth
        bm_c.free()
        built_cards += 1

    # Concave/stepped orthogonal N-gon 3D beveled cards (e.g. San Juan 6-vertex Quadrangle Index Map)
    for poly in card_polygons:
        if len(poly) < 3:
            continue
        pts_xy = [((float(pt[0]) - 0.5) * W_km, (0.5 - float(pt[1])) * H_km) for pt in poly]
        # Signed shoelace area in XY: enforce counter-clockwise (+area) so top(+Z) & side walls wind cleanly outward!
        area2 = sum(pts_xy[i][0] * pts_xy[(i + 1) % len(pts_xy)][1] - pts_xy[(i + 1) % len(pts_xy)][0] * pts_xy[i][1] for i in range(len(pts_xy)))
        if abs(area2) <= 1e-6:
            continue
        if area2 < 0.0:
            pts_xy = list(reversed(pts_xy))
        n_p = len(pts_xy)
        xs_k = [p[0] for p in pts_xy]
        ys_k = [p[1] for p in pts_xy]
        pw_km = max(1e-4, max(xs_k) - min(xs_k))
        ph_km = max(1e-4, max(ys_k) - min(ys_k))

        bm_p = bmesh.new()
        v_bot = [bm_p.verts.new((px, py, z_bot_km)) for px, py in pts_xy]
        v_top = [bm_p.verts.new((px, py, card_h_km)) for px, py in pts_xy]
        p_faces = [
            bm_p.faces.new(list(reversed(v_bot))),
            bm_p.faces.new(v_top),
        ]
        for idx_p in range(n_p):
            j_p = (idx_p + 1) % n_p
            p_faces.append(bm_p.faces.new((v_bot[idx_p], v_bot[j_p], v_top[j_p], v_top[idx_p])))
        for f in p_faces:
            f.smooth = False
        bm_p.edges.ensure_lookup_table()
        # Bevel ONLY top outer perimeter edges + vertical corner edges BEFORE triangulating concave N-gon caps
        # so every corner keeps clean 3-edge miter topology identically to rectangular cards!
        bevel_edges_p = [
            e for e in bm_p.edges
            if (e.verts[0].co.z > 0.0 and e.verts[1].co.z > 0.0)
            or (abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4)
        ]
        bevel_wp = min(min(pw_km, ph_km) * 0.025, card_h_km * 0.22, max_bevel_km)
        if bevel_wp > 1e-5 and bevel_edges_p:
            ret_p = bmesh.ops.bevel(
                bm_p,
                geom=bevel_edges_p,
                offset=bevel_wp,
                offset_type='OFFSET',
                segments=3,
                profile=0.5,
                affect='EDGES',
                clamp_overlap=True,
            )
            for bf in ret_p.get('faces', []):
                bf.smooth = True
        bm_p.faces.ensure_lookup_table()
        cap_ngons = [f for f in bm_p.faces if len(f.verts) > 4]
        if cap_ngons:
            tri_ret = bmesh.ops.triangulate(bm_p, faces=cap_ngons)
            for tf in tri_ret.get('faces', []):
                tf.smooth = False
        bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
        v_map_p = {v: bm_all.verts.new(v.co) for v in bm_p.verts}
        for f in bm_p.faces:
            nf = bm_all.faces.new([v_map_p[v] for v in f.verts])
            nf.smooth = f.smooth
        bm_p.free()
        built_cards += 1

    bm_all.to_mesh(cards_mesh)
    bm_all.free()
    cards_mesh.update()
    cards_obj = bpy.data.objects.new('Carto_3D_Cards', cards_mesh)
    bpy.context.collection.objects.link(cards_obj)
    cards_obj.data.materials.append(mat)
    print(f"Built Carto_3D_Cards: {built_cards} crisp beveled cards @ uniform Z={card_h_km:.3f} km (max_bevel={max_bevel_km:.4f} km)", flush=True)

# 4. Optional Commercial-Safe CC0 OpenVDB (.vdb) Volumetric Cumulus Clouds
#    Imports real fluid-simulated CC0 JangaFX EmberGen Cloud Pack .vdb volumes via
#    bpy.ops.object.volume_import(filepath=...) with Cycles OptiX high-bounce scattering
#    and 2-pass rendering (Pass 1 terrain ground shadows -> Pass 2 transparent RGBA holdout).
cloud_specs = rcfg.get('cloud_specs') or []
cloud_objs = []
cloud_vol_nodes = []
clouds_actual_records = []
_clouds_pass1_samples = int(rcfg['samples'])
_clouds_pass2_samples = int(rcfg['samples'])
_clouds_albedo = (0.98, 0.98, 0.99, 1.0)
_clouds_denoise_mode = 'none'

_CC0_CLOUDPACK_ALLOWLIST = {f"cloud_{i:02d}_variant_0000.vdb" for i in range(1, 11)}
_CC0_NEG_MARKERS = ('not cc0', 'no cc0', 'non-commercial', 'noncommercial', 'by-sa', 'sharealike', 'all rights reserved')

def _is_valid_cc0_license_file(lic_p: Path) -> bool:
    if not lic_p.is_file():
        return False
    lic_txt = lic_p.read_text(errors='ignore').lower()
    if any(neg in lic_txt for neg in _CC0_NEG_MARKERS):
        return False
    return ('cc0 1.0' in lic_txt) or ('publicdomain/zero/1.0' in lic_txt)

def _assert_cc0_vdb_safe(p: Path, allowed_roots=None) -> None:
    rp = p.resolve()
    nl = str(rp).lower()
    if any(bad in nl for bad in ('wdas_cloud', 'by-sa', 'by_sa', 'noncommercial', 'disney_cloud')):
        raise RuntimeError(f"Blocked non-CC0 VDB asset by Pathfindr license policy: {rp}")
    if allowed_roots:
        if not any(rp == r or rp.is_relative_to(r) for r in allowed_roots):
            raise RuntimeError(f"Blocked VDB path outside configured CC0 directory: {rp}")
    if rp.name not in _CC0_CLOUDPACK_ALLOWLIST:
        raise RuntimeError(f"Blocked unverified VDB not in CC0 CloudPack allowlist: {rp.name}")
    lic_p = rp.parent / 'LICENSE.txt'
    if not lic_p.is_file():
        raise RuntimeError(f"Blocked unverified VDB missing sibling CC0 LICENSE.txt: {rp.name}")
    if not _is_valid_cc0_license_file(lic_p):
        raise RuntimeError(f"Blocked VDB lacking verified positive CC0-1.0 LICENSE.txt: {lic_p}")

if cloud_specs:
    scene = bpy.context.scene
    _orig_max_bounces = int(scene.cycles.max_bounces)
    _orig_vol_bounces = int(scene.cycles.volume_bounces)
    _orig_use_denoising = bool(scene.cycles.use_denoising)
    scene.cycles.max_bounces = max(_orig_max_bounces, 16)
    scene.cycles.volume_bounces = 16
    scene.cycles.volume_step_rate = 0.25
    scene.cycles.volume_max_steps = 512

    _raw_vdb_dir = str(rcfg.get('clouds_vdb_dir') or '').strip()
    vdb_dir = Path(_raw_vdb_dir).resolve() if _raw_vdb_dir else None
    allowed_vdb_roots = [r for r in (vdb_dir, WORK.resolve()) if r is not None]
    avail_vdbs = []
    for search_root in ([vdb_dir] if (vdb_dir is not None and vdb_dir.is_dir()) else []) + [WORK.resolve()]:
        for vp in sorted(search_root.glob('*.vdb')):
            try:
                _assert_cc0_vdb_safe(vp, allowed_roots=allowed_vdb_roots)
                avail_vdbs.append(vp)
            except RuntimeError:
                pass
        if avail_vdbs:
            break

    for ci, cspec in enumerate(cloud_specs):
        req_vdb = str(cspec.get('vdb_file') or '').strip()
        vdb_path = None
        fallback_used = False
        if req_vdb:
            req_p = Path(req_vdb)
            if any(bad in req_vdb.lower() for bad in ('wdas_cloud', 'by-sa', 'by_sa', 'noncommercial', 'disney_cloud')):
                raise RuntimeError(f"Blocked non-CC0 VDB asset request by Pathfindr license policy: {req_vdb}")
            cand_paths = []
            if req_p.is_absolute():
                _assert_cc0_vdb_safe(req_p, allowed_roots=allowed_vdb_roots)
                cand_paths.append(req_p)
            else:
                if vdb_dir is not None:
                    cand_paths.append(vdb_dir / req_p.name)
                cand_paths.append(WORK / req_p.name)
            for cp in cand_paths:
                if cp.is_file():
                    _assert_cc0_vdb_safe(cp, allowed_roots=allowed_vdb_roots)
                    vdb_path = cp
                    break
        if vdb_path is None:
            if req_vdb:
                print(f"[VDB FALLBACK] Requested VDB '{req_vdb}' not found in {vdb_dir}; checking available CC0 VDB assets...", flush=True)
            if avail_vdbs:
                vdb_path = avail_vdbs[ci % len(avail_vdbs)]
                fallback_used = True
                print(f"[VDB FALLBACK] Substituted available CC0 VDB '{vdb_path.name}' for cloud {ci}", flush=True)
            else:
                print(f"[VDB SKIP] No .vdb files found at {vdb_dir}; skipping cloud {ci} cleanly.", flush=True)
                continue

        _assert_cc0_vdb_safe(vdb_path, allowed_roots=allowed_vdb_roots)
        bpy.ops.object.select_all(action='DESELECT')
        try:
            bpy.ops.object.volume_import(filepath=str(vdb_path))
        except Exception as _ve:
            print(f"[VDB SKIP] volume_import failed for '{vdb_path}': {_ve}", flush=True)
            continue

        co = bpy.context.active_object
        if co is None or co.type != 'VOLUME':
            print(f"[VDB SKIP] volume_import did not yield a VOLUME object for '{vdb_path}'", flush=True)
            continue

        try:
            co.data.grids.load()
        except Exception:
            pass
        grid_names = [g.name for g in getattr(co.data, 'grids', [])]
        if grid_names and 'density' not in grid_names:
            print(f"[VDB SKIP] '{vdb_path.name}' missing 'density' grid (grids={grid_names}); skipping.", flush=True)
            bpy.data.objects.remove(co, do_unlink=True)
            continue

        bb = [Vector(v) for v in co.bound_box]
        min_v = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        max_v = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        dims = max_v - min_v
        if dims.x < 1e-4 or dims.y < 1e-4 or dims.z < 1e-4:
            print(f"[VDB SKIP] '{vdb_path.name}' degenerate bbox dims={tuple(dims)}; skipping.", flush=True)
            bpy.data.objects.remove(co, do_unlink=True)
            continue
        center = (min_v + max_v) * 0.5

        cu, cv = float(cspec['u']), float(cspec['v'])
        cx = (cu - 0.5) * W_km
        cy = (0.5 - cv) * H_km
        cz = float(cspec['z_km'])
        s_km = float(cspec.get('scale_km', cspec.get('rx_km', max(W_km, H_km) * 0.11)))
        ang = math.radians(float(cspec.get('angle_deg', 28.0)))

        horiz_native = float(max(dims.x, dims.y))
        u_scale = s_km / horiz_native
        thick_km = max(0.25, float(dims.z) * u_scale)

        base_tau = float(cspec.get('target_tau', rcfg.get('cloud_base_tau', 3.8)))
        density_scale = max(0.05, float(cspec.get('density_scale', 0.95)))
        shadow_scale = max(0.0, float(cspec.get('shadow_density_scale', 1.65)))
        full_density = (base_tau * density_scale) / thick_km
        shadow_density = full_density * shadow_scale
        aniso = max(0.35, min(0.55, float(cspec.get('anisotropy', rcfg.get('cloud_anisotropy', 0.45)))))

        cmat = bpy.data.materials.new(f'PathfindrVDBCloud_{ci}')
        cmat.use_nodes = True
        nt = cmat.node_tree
        nt.nodes.clear()
        n_out = nt.nodes.new('ShaderNodeOutputMaterial')
        n_vol = nt.nodes.new('ShaderNodeVolumePrincipled')
        n_vol.inputs['Color'].default_value = _clouds_albedo
        n_vol.inputs['Anisotropy'].default_value = aniso
        if 'Density Attribute' in n_vol.inputs:
            n_vol.inputs['Density Attribute'].default_value = 'density'
        # Pass 1 casts soft-penumbra ground shadows onto 3D relief terrain; Pass 2 restores full cloud density.
        n_vol.inputs['Density'].default_value = shadow_density
        nt.links.new(n_vol.outputs['Volume'], n_out.inputs['Volume'])
        cloud_vol_nodes.append((n_vol, full_density))

        ca, sa = math.cos(ang), math.sin(ang)
        off_x = (center.x * ca - center.y * sa) * u_scale
        off_y = (center.x * sa + center.y * ca) * u_scale
        off_z = center.z * u_scale

        co.name = f'CloudVDB_{ci}'
        co.scale = (u_scale, u_scale, u_scale)
        co.location = (cx - off_x, cy - off_y, cz - off_z)
        co.rotation_euler = (0.0, 0.0, ang)
        try:
            co.data.render.space = 'OBJECT'
            co.data.render.step_size = 0.0
        except Exception:
            pass
        co.data.materials.append(cmat)

        # Pass 1: Cast real soft cumulus ground shadows onto terrain WITHOUT occluding terrain camera pass!
        co.visible_camera = False
        co.visible_shadow = True
        co.visible_diffuse = False
        co.visible_glossy = False
        cloud_objs.append(co)
        clouds_actual_records.append({
            'cloud_index': ci + 1,
            'requested_vdb': req_vdb or None,
            'loaded_vdb': vdb_path.name,
            'fallback_used': fallback_used,
            'u': cu,
            'v': cv,
            'z_km': round(cz, 3),
            'scale_km': round(s_km, 3),
            'thick_km': round(thick_km, 3),
            'angle_deg': round(math.degrees(ang), 1),
            'density_scale': density_scale,
            'shadow_density_scale': shadow_scale,
            'full_density': round(full_density, 4),
            'shadow_density': round(shadow_density, 4),
            'anisotropy': aniso,
        })
    print(f"[CYCLES OPENVDB CONFIG] backend={used_gpu_backend} loaded={len(cloud_objs)}/{len(cloud_specs)} max_bounces={scene.cycles.max_bounces} volume_bounces={scene.cycles.volume_bounces} step_rate={scene.cycles.volume_step_rate} max_steps={scene.cycles.volume_max_steps} albedo={_clouds_albedo[:3]}", flush=True)

bpy.context.scene.render.filepath = rcfg['out_light']
print(f"[PASS 1] Rendering Cycles {used_gpu_backend} light+shadow pass {rcfg['res_x']}x{rcfg['res_y']} @ {_clouds_pass1_samples} samples...", flush=True)
bpy.ops.render.render(write_still=True)
print("[PASS 1] Done rendering light pass!", flush=True)

# Optional Pass 2: Translucent RGBA Volumetric Clouds Pass (transparent film + terrain/cards holdout + unified OIDN RGBA denoising)
if cloud_objs and rcfg.get('out_clouds_rgba'):
    scene = bpy.context.scene
    obj.is_holdout = True
    if 'cards_obj' in globals():
        cards_obj.is_holdout = True
    for n_vol_i, full_dens in cloud_vol_nodes:
        n_vol_i.inputs['Density'].default_value = full_dens
    for co in cloud_objs:
        co.visible_camera = True
        co.visible_diffuse = True
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = 'RGBA'
    _clouds_pass2_samples = max(80, min(112, int(rcfg['samples']) * 3))
    scene.cycles.samples = _clouds_pass2_samples

    # Unified native Cycles OIDN denoises BOTH RGB and Alpha consistently when film_transparent=True,
    # eliminating the raw-RGB / denoised-Alpha black/grey halo premultiplication mismatch!
    scene.use_nodes = False
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
        if hasattr(scene.cycles, 'denoising_input_passes'):
            scene.cycles.denoising_input_passes = 'RGB'
        _clouds_denoise_mode = 'cycles_oidn_rgba'
    except Exception:
        _clouds_denoise_mode = 'cycles_default_denoise'

    scene.render.filepath = rcfg['out_clouds_rgba']
    print(f"[PASS 2] Rendering OpenVDB RGBA clouds ({_clouds_pass2_samples} samples, backend={used_gpu_backend}, denoise={_clouds_denoise_mode})...", flush=True)
    bpy.ops.render.render(write_still=True)
    print("[PASS 2] Done rendering OpenVDB volumetric clouds RGBA pass!", flush=True)
    _clouds_pass2_max_bounces = int(scene.cycles.max_bounces)
    _clouds_pass2_volume_bounces = int(scene.cycles.volume_bounces)
    # Restore scene state cleanly for card-only pass
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = 'RGB'
    scene.cycles.max_bounces = _orig_max_bounces
    scene.cycles.volume_bounces = _orig_vol_bounces
    scene.cycles.use_denoising = _orig_use_denoising
    if hasattr(scene.cycles, 'denoising_input_passes'):
        try:
            scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        except Exception:
            pass
    obj.is_holdout = False
    if 'cards_obj' in globals():
        cards_obj.is_holdout = False
    for co in cloud_objs:
        co.hide_render = True

if rcfg.get('out_clouds_actual'):
    Path(rcfg['out_clouds_actual']).write_text(json.dumps({
        'gpu_backend': used_gpu_backend,
        'cycles': {
            'max_bounces': _clouds_pass2_max_bounces if cloud_objs else int(bpy.context.scene.cycles.max_bounces),
            'volume_bounces': _clouds_pass2_volume_bounces if cloud_objs else int(bpy.context.scene.cycles.volume_bounces),
            'volume_step_rate': float(bpy.context.scene.cycles.volume_step_rate),
            'volume_max_steps': int(bpy.context.scene.cycles.volume_max_steps),
            'albedo': list(_clouds_albedo[:3]),
            'pass1_samples': _clouds_pass1_samples,
            'pass2_samples': _clouds_pass2_samples,
            'denoise_mode': _clouds_denoise_mode,
        },
        'clouds_loaded_count': len(clouds_actual_records),
        'clouds_requested_count': len(cloud_specs),
        'clouds': clouds_actual_records,
    }, indent=2))

# Optional fast clean card-only Cycles pass for Mode B inland plates so flanking margin swatches cast crisp
# authentic 3D shadows onto sunlit flat paper with ZERO rim-mountain shadows bleeding over legends/titles!
if rcfg.get('out_cards_light') and (card_boxes or card_polygons) and card_h_km > 0.0:
    obj.hide_render = True
    for co in cloud_objs:
        co.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=max(W_km, H_km) * 2.5, location=(0.0, 0.0, 0.0))
    bpy.context.active_object.data.materials.append(mat)
    bpy.context.scene.cycles.samples = max(12, min(24, int(rcfg['samples'])))
    bpy.context.scene.render.filepath = rcfg['out_cards_light']
    print(f"Rendering clean Mode B card-only Cycles pass ({bpy.context.scene.cycles.samples} samples)...", flush=True)
    bpy.ops.render.render(write_still=True)
    print("Done rendering card-only light pass!", flush=True)
'''.strip()

# Explicitly AST-verify the nested Blender Cycles script!
ast.parse(BLENDER_CYCLES_SCRIPT)

cells = []


def md(text: str) -> None:
    cells.append({
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.strip().splitlines()],
    })


def code(text: str) -> None:
    src = text.strip() + "\n"
    py_lines = [l for l in src.splitlines() if not l.lstrip().startswith(("!", "%"))]
    ast.parse("\n".join(py_lines))
    cells.append({
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + "\n" for line in src.splitlines()],
    })


md("""
# Pathfindr Vintage Relief Studio v2.0 — Hawaii & National Parks Colab L4 GPU Pipeline

Transform public-domain vintage **USGS / Territory of Hawaii Geologic & Topographic Plates** across **all 6 Hawaiian Islands and Batch 2 U.S. National Parks** into museum-grade 3D raytraced archival relief masters (`36 × 24 in` or `24 × 36 in` @ `300 DPI`, Prodigi stock-ready) with **Pathfindr's Signature Northwest Golden-Hour Lighting (`312°` Azimuth → SE Down-Right Shadows)** and optional **CC0 OpenVDB Volumetric Cumulus Clouds**.

### What's New in v2.0
1. **Pathfindr Signature NW `312°` Golden-Hour Raking Sun:** Casts dramatic **down-right (Southeast)** shadows (`24°` elev, `5.0°` soft disc, warm `(1.0, 0.90, 0.73)` key + cool slate-indigo `(0.66, 0.74, 0.88)` sky fill @ `0.50`).
2. **Zero-Friction Ungated Oʻahu 1938 + Smart Drive Cache:** Automatically downloads & renders USGS `Bulletin_2_Plate_2.pdf` (`37.4 MB`, `20,230 × 16,186 px`) via `pymupdf` out of the box, AND gracefully detects Cloudflare Turnstile gates on UH eVols plates with exact Drive-cache drop instructions (never crashes PIL!).
3. **Every 3D Pop-Off Element Nailed (Multi-Pass CV + SAM 2.1 on L4 GPU):**
   - **All Legend Swatch Tiles:** Top `EXPLANATION` grids, bottom-left stratigraphic column rectangles, wide horizontal rock strips, AND narrow vertical swatch columns beside insets.
   - **3D Detail Inset Maps WITH Real Local 3DEP 10 m DEM Relief:** Raises inset boxes on a `+340 m` plinth AND warps real local USGS 3DEP terrain directly on top of each plinth (e.g. Maui `INSERT A` Keʻanae Valley & `INSERT B` Nāhiku Area).
   - **Full-Width Bottom + Interior Mini Volcanic Cross-Sections:** SAM 2.1 on L4 GPU isolates jagged mountain horizons & vermilion magma domes cleanly without absorbing floating text labels.
4. **Discreet `EB Garamond` Archival Colophon:** Period-authentic `PATHFINDR MAPS · ARCHIVAL RELIEF EDITION` tucked cleanly outside the bottom neatline inside Prodigi's frame-safe zone.
5. **Batch All-Hawaii Mode + Real Enforced Gemini Vision QA Critic Gate (Cell 9):** Inspects `qa_01`, `qa_02`, `qa_03`, `qa_04`, and (when `volumetric_clouds=True`) `qa_06_clouds_1to1.jpg` against a strict 10-check rubric (9 cartographic criteria + `ai_slop_check`) and writes a hard `PASS`/`FAIL` verdict BEFORE `RUN_MODE = "MASTER"` is permitted.

### Pre-Verified 6-Island Catalog
| `edition_id` | Plate & Year | Source Access | Orientation |
| :--- | :--- | :--- | :--- |
| `oahu_1938` | Stearns (1938), Bull. 2 Pl. 2 | **UNGATED direct USGS PDF** (`37.4 MB`) | `36×24` landscape |
| `maui_1942` | Stearns & Macdonald (1942), Bull. 7 Pl. 1 | Drive cache (`204 MB` UH eVols) | `36×24` landscape |
| `hawaii_1945` | Stearns & Macdonald (1945/46), Bull. 9 Pl. 1 | Drive cache (`233 MB` UH eVols) | `24×36` portrait |
| `kauai_1960` | Macdonald, Davis & Cox (1960), Bull. 13 Pl. 1 | Drive cache (`146 MB` UH eVols) | `36×24` landscape |
| `molokai_1947` | Stearns & Macdonald (1947), Bull. 11 Pl. 1 | Drive cache (`100 MB` UH eVols) | `36×24` landscape |
| `niihau_1945` | Stearns (1945), Bull. 12 Pl. 1 | Drive cache (`36.5 MB` UH eVols) | `24×36` portrait |
""")

code(f"""
# ==============================================================================
# 1. STUDIO CONTROLS, BATCH SELECTOR & PATHFINDR NW 312° LIGHTING RIG
# ==============================================================================
import json

# Active DRAFT Batch — 3 Stalled Hawaii Editions (Single Colab Runtime, 1x Google Drive OAuth!)
ACTIVE_EDITIONS = ["kauai_1960", "maui_nui_1974_topo", "hawaii_1971_imw_bathy"]
EDITIONS_TO_RUN = ACTIVE_EDITIONS

RUN_MODE               = "DRAFT"   # Fast 2400px Cycles drafts + full qa_01/02/03/04 inspection BEFORE MASTER 300 DPI!
USE_SAM2               = True      # Mode A Hawaii keeps SAM 2.1 enabled; Mode B inland automatically defaults False in build_edition_cfg!
ADD_PATHFINDR_COLOPHON = True      # Discreet EB Garamond archival colophon outside bottom neatline
ENFORCE_QA_GATE        = True      # Fail-closed pre-render & Vision QA Critic gate for new Batch 2 National Parks!
QA_CRITIC_MODEL        = "gemini-4-hydrogen"  # Current Gemini Vision model via google-genai SDK

# Global Artistic Knobs (None = inherit catalog per-edition / default_relief / default_lighting without clobbering!)
OVERRIDES = {{
    # 3D Terrain & Crisp Uniform Beveled Card Heights (physical meters equivalent at plate scale)
    "land_exaggeration": None,             # None = catalog default per island/park (2.6x..4.8x)
    "nonlinear_lift": None,                # None = default_relief (0.16)
    "coastal_plinth_m": None,              # None = catalog default (50m..85m) crisp shoreline shadow
    "neatline_plinth_m": None,             # None = catalog default (Mode B 0.0m bleed-extended terrain)
    "contour_plinth_m": None,              # None = catalog default (0.0m subtle letterpress edge)
    "inland_edge_taper_frac": None,        # None = catalog default (0.0 = ZERO inward bevel ramp)
    "volumetric_clouds": None,             # None = catalog per-edition default
    "cloud_count": None,                   # None = catalog default (2 crisp billowing 3D cumulus banks)
    "cloud_opacity": None,                 # None = catalog default (0.92..0.95 crisp photographic cumulus)
    "card_height_m": None,                 # None = default_relief (280.0m uniform crisp 3D beveled card height)
    "extrude_bottom_cross_sections": None, # None = catalog / default_relief (False unless enabled per-edition)
    "extrude_mini_cross_sections": None,   # None = catalog / default_relief (False)
    "cross_section_height_m": None,        # None = default_relief (210.0m)
    "mini_cross_section_height_m": None,   # None = default_relief (165.0m)

    # Pathfindr Signature Lighting Rig (None = catalog per-edition default: 312 deg NW, or Glacier 240 deg WSW perpendicular to NW-SE spine!)
    "sun_azimuth_deg": None,               # None = catalog per-edition default (312 deg NW; Glacier 1959 tuned perpendicular to NW-SE spine!)
    "sun_elevation_deg": None,             # None = default_lighting (24.0 deg low golden-hour raking angle)
    "sun_angle_deg": None,                 # None = default_lighting (5.0 deg crisp-yet-natural penumbra)
    "sun_energy": None,                    # None = default_lighting (2.70)
    "sun_color": None,                     # None = default_lighting ([1.0, 0.90, 0.73] warm sunlit golden tint)
    "sky_color": None,                     # None = default_lighting ([0.66, 0.74, 0.88] cool slate-indigo sky fill)
    "sky_strength": None,                  # None = default_lighting (0.50)

    # Analog Chromolitho Restoration, Shadow Legibility & Archival Colophon
    "flat_field_leveling": None,           # None = catalog / default_relief (0.42 default, or per-edition e.g. 0.60)
    "warm_paper_tint": None,               # None = catalog per-edition default (True for stark #FFFFFF HTMC GeoTIFFs, False for warm rag)
    "warm_paper_rgb": None,                # None = default [244, 237, 220] warm gallery rag substrate when warm_paper_tint=True
    "shadow_gamma": None,                  # None = default_relief (1.38 contrast curve)
    "shadow_floor": None,                  # None = default_relief (0.28 keeps deep-valley engraved labels legible)
    "paper_grain_sigma": None,             # None = default_relief (0.75 subtle cotton-rag grain)
    "add_colophon": None,                  # None = default_relief (controlled by ADD_PATHFINDR_COLOPHON toggle below)
}}

# Optional per-edition patches (paste recommended_overrides from Cell 9 Vision Critic here!)
EDITION_OVERRIDES = {{
    "hawaii_1971_imw_bathy": {{}},
    "maui_nui_1974_topo": {{}},
    "central_black_hills_1925_geology": {{}},
    "northern_black_hills_1909_geology": {{}},
    "san_juan_wolf_creek_1956_geology": {{}},
    "deadwood_lead_1925_geology": {{}},
    "glacier_1959_geology": {{}},
    "yellowstone_1896_canyon": {{}},
    "mt_rainier_1924_topo": {{}},
    "grand_canyon_1903_bright_angel": {{}},
    "oahu_1938": {{}},
    "maui_1942": {{}},
    "hawaii_1945": {{}},
    "kauai_1910s": {{}},
    "kauai_1960": {{}},
    "molokai_1947": {{}},
    "niihau_1945": {{}},
}}

CATALOG = json.loads(r'''{CATALOG_JSON_STR}''')
for eid in EDITIONS_TO_RUN:
    assert eid in CATALOG["editions"], f"Unknown edition_id: {{eid}}"

def build_edition_cfg(edition_id: str) -> dict:
    ed = dict(CATALOG["editions"][edition_id])
    # Mode B (inland National Parks) defaults USE_SAM2=False (Carto_3D_Cards beveled prisms beat raster SAM masks);
    # still opt-in via catalog `use_sam2: true` or EDITION_OVERRIDES! Mode A Hawaii keeps USE_SAM2 unchanged.
    default_sam2 = False if ed.get("registration_mode", "island") == "inland" else USE_SAM2
    cfg = {{
        "edition_id": edition_id,
        "run_mode": RUN_MODE,
        "use_sam2": default_sam2,
        "enforce_qa_gate": ENFORCE_QA_GATE,
        "qa_critic_model": QA_CRITIC_MODEL,
        **CATALOG["default_lighting"],
        **CATALOG["default_relief"],
        **CATALOG.get("default_clouds", {{}}),
        **ed,
    }}
    for k, v in OVERRIDES.items():
        if v is not None:
            cfg[k] = v
    if not ADD_PATHFINDR_COLOPHON:
        cfg["add_colophon"] = False
    if cfg.get("card_height_m") is None:
        cfg["card_height_m"] = float(cfg.get("tile_height_m") or 280.0)
    for k, v in EDITION_OVERRIDES.get(edition_id, {{}}).items():
        if v is not None:
            cfg[k] = v
    return cfg

CONFIGS = {{eid: build_edition_cfg(eid) for eid in EDITIONS_TO_RUN}}
BATCH_STATE = {{eid: {{"status": "QUEUED", "note": ""}} for eid in EDITIONS_TO_RUN}}

print("=" * 78)
print(f"PATHFINDR VINTAGE RELIEF STUDIO v2.0 | MODE={{RUN_MODE}} | BATCH={{len(EDITIONS_TO_RUN)}} EDITION(S)")
print("=" * 78)
for eid, c in CONFIGS.items():
    print(f"  * {{eid:30s}} | {{c['sheet_width']}}x{{c['sheet_height']}} ({{c['prodigi_orientation']:9s}}) | Az={{c['sun_azimuth_deg']}}° El={{c['sun_elevation_deg']}}° | Clouds={{'ON' if c.get('volumetric_clouds') else 'OFF'}}")
_def_az = OVERRIDES['sun_azimuth_deg'] if OVERRIDES['sun_azimuth_deg'] is not None else CATALOG['default_lighting']['sun_azimuth_deg']
print(f"Lighting Rig : Default NW {{_def_az}}° Golden-Hour Sun (per-edition azimuth overrides enabled)")
print(f"Colophon     : {{'ON (EB Garamond)' if ADD_PATHFINDR_COLOPHON else 'OFF'}} | Enforced QA Gate: {{ENFORCE_QA_GATE}} | SAM 2.1: {{USE_SAM2}}")
""")

code("""
# ==============================================================================
# 2. MOUNT DRIVE, VERIFY L4 GPU, INSTALL GIS + PYMUPDF + SAM 2.1 + GENAI + BLENDER
# ==============================================================================
from google.colab import drive
import json, os, subprocess, sys, urllib.request
from pathlib import Path

def mount_drive_no_prompt():
    # Mount Google Drive at /content/drive/MyDrive with zero OAuth prompts via Colab Secret RCLONE_CONFIG.
    # Falls back to interactive drive.mount('/content/drive') only if RCLONE_CONFIG is not configured.
    import configparser, shutil, time
    mydrive = Path('/content/drive/MyDrive')
    if os.path.ismount(str(mydrive)) or os.path.ismount('/content/drive') or (mydrive / 'Pathfindr_Relief_Studio').is_dir():
        print("Google Drive already mounted at /content/drive/MyDrive")
        return
    rclone_cfg = None
    try:
        from google.colab import userdata
        rclone_cfg = userdata.get('RCLONE_CONFIG')
    except Exception:
        rclone_cfg = None
    if rclone_cfg and rclone_cfg.strip():
        try:
            cfg_path = Path('/root/.config/rclone/rclone.conf')
            cfg_path.parent.mkdir(parents=True, exist_ok=True)
            cfg_path.write_text(rclone_cfg.strip() + '\n')
            os.chmod(cfg_path, 0o600)
            cp = configparser.ConfigParser()
            cp.read_string(rclone_cfg)
            remote = cp.sections()[0] if cp.sections() else 'gdrive'
            if shutil.which('fusermount3') is None:
                subprocess.run(['apt-get', 'update', '-qq'], check=False)
                subprocess.run(['apt-get', 'install', '-y', '-qq', 'fuse3'], check=True)
            if shutil.which('rclone') is None:
                subprocess.run('curl -fsSL https://rclone.org/install.sh | bash', shell=True, check=True)
            mydrive.mkdir(parents=True, exist_ok=True)
            subprocess.run(['fusermount3', '-u', str(mydrive)], check=False, stderr=subprocess.DEVNULL)
            subprocess.run([
                'rclone', 'mount', f'{remote}:', str(mydrive),
                '--daemon',
                '--vfs-cache-mode', 'full',
                '--vfs-write-back', '5s',
                '--dir-cache-time', '30s',
                '--poll-interval', '15s',
            ], check=True)
            for _ in range(30):
                if os.path.ismount(str(mydrive)):
                    try:
                        os.listdir(str(mydrive))
                        print(f"Google Drive mounted headless via rclone ({remote}: -> /content/drive/MyDrive)")
                        return
                    except OSError:
                        pass
                time.sleep(0.5)
            raise RuntimeError("rclone mount did not become ready within 15s")
        except Exception as e:
            print(f"[WARN] Headless rclone mount failed ({e}); falling back to interactive drive.mount()")
    drive.mount('/content/drive')

mount_drive_no_prompt()

DRIVE_ROOT     = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio')
SCAN_CACHE     = DRIVE_ROOT / 'vintage-scans-cache'
FONTS_CACHE    = DRIVE_ROOT / 'fonts'
CLOUDS_VDB_DIR = DRIVE_ROOT / 'assets' / 'clouds_vdb'
WORK_ROOT      = Path('/content/vintage_work')
SHARED_WORK    = WORK_ROOT / '_shared'
for d in (SCAN_CACHE, FONTS_CACHE, CLOUDS_VDB_DIR, DRIVE_ROOT / 'vintage-relief', WORK_ROOT, SHARED_WORK):
    d.mkdir(parents=True, exist_ok=True)
_n_vdbs = len(list(CLOUDS_VDB_DIR.glob('*.vdb')))
_lic_p = CLOUDS_VDB_DIR / 'LICENSE.txt'
_lic_txt = _lic_p.read_text(errors='ignore').lower() if _lic_p.is_file() else ''
_lic_neg = ('not cc0', 'no cc0', 'non-commercial', 'noncommercial', 'by-sa', 'sharealike', 'all rights reserved')
_lic_ok = _lic_p.is_file() and (not any(neg in _lic_txt for neg in _lic_neg)) and (('cc0 1.0' in _lic_txt) or ('publicdomain/zero/1.0' in _lic_txt))
print(f"CC0 VDB Cloud Cache: {CLOUDS_VDB_DIR} ({_n_vdbs} .vdb file(s), LICENSE.txt={'CC0-1.0 VERIFIED' if _lic_ok else 'INVALID/MISSING'})")

for eid, cfg in CONFIGS.items():
    ed_work = WORK_ROOT / eid
    ed_out  = DRIVE_ROOT / 'vintage-relief' / eid
    for d in (ed_work, ed_out, ed_out / 'qa'):
        d.mkdir(parents=True, exist_ok=True)
    (ed_work / 'config.json').write_text(json.dumps(cfg, indent=2))

print("GPU check:")
print(subprocess.check_output(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv,noheader'], text=True).strip())

deps = [
    'rasterio', 'shapely', 'pyproj', 'scipy', 'scikit-image', 'tifffile',
    'opencv-python-headless', 'pillow', 'requests', 'pymupdf',
    'google-genai>=3.8.0'
]
_NEED_SAM2 = any(c.get('use_sam2', False) for c in CONFIGS.values())
_NEED_ML   = any(c.get('use_carto_ml_hints', False) for c in CONFIGS.values())
if _NEED_SAM2 or _NEED_ML:
    deps.append('ultralytics')
subprocess.check_call([sys.executable, '-m', 'pip', 'install', '-q', '-U', *deps])

# Install Blender 4.5.17 LTS headless once (native NVIDIA Blackwell sm_120 / G4 + L4 OptiX support)
BLENDER_VER = '4.5.17'
BLENDER_URL = f'https://download.blender.org/release/Blender4.5/blender-{BLENDER_VER}-linux-x64.tar.xz'
BLENDER_BIN = Path('/content/blender/blender')
_cur_ver = ''
if BLENDER_BIN.exists():
    try:
        _cur_ver = subprocess.check_output([str(BLENDER_BIN), '--version'], text=True).splitlines()[0]
    except Exception:
        _cur_ver = ''
if f'Blender {BLENDER_VER}' not in _cur_ver:
    print(f"Downloading Blender {BLENDER_VER} LTS headless (G4 Blackwell sm_120 + L4 OptiX)...")
    subprocess.check_call(['rm', '-rf', '/content/blender'])
    subprocess.check_call(['wget', '-q', BLENDER_URL, '-O', '/tmp/blender.tar.xz'])
    subprocess.check_call(['mkdir', '-p', '/content/blender'])
    subprocess.check_call(['tar', '-xf', '/tmp/blender.tar.xz', '-C', '/content/blender', '--strip-components=1'])
    subprocess.check_call(['rm', '-f', '/tmp/blender.tar.xz'])
print("Blender:", subprocess.check_output([str(BLENDER_BIN), '--version'], text=True).splitlines()[0])

# Ensure EB Garamond font is cached on Drive for discreet archival colophon
EB_GARAMOND_PATH = FONTS_CACHE / 'EBGaramond.ttf'
if not EB_GARAMOND_PATH.exists() or EB_GARAMOND_PATH.stat().st_size < 100_000:
    print("Downloading official EB Garamond font for archival colophon...")
    font_url = "https://raw.githubusercontent.com/google/fonts/main/ofl/ebgaramond/EBGaramond%5Bwght%5D.ttf"
    req = urllib.request.Request(font_url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            EB_GARAMOND_PATH.write_bytes(r.read())
        print(f"  Cached {EB_GARAMOND_PATH} ({EB_GARAMOND_PATH.stat().st_size / 1e3:.0f} KB)")
    except Exception as e:
        print(f"  Warning: Could not download EB Garamond ({e}); colophon will check system serif fallback.")
else:
    print(f"Using cached EB Garamond font: {EB_GARAMOND_PATH.name}")

# Preload Meta SAM 2.1 once on L4 GPU only when at least one active edition requests it
GLOBAL_SAM_MODEL = None
if _NEED_SAM2:
    try:
        from ultralytics import SAM
        print("Loading Meta SAM 2.1 (sam2.1_b.pt) once on L4 GPU...")
        GLOBAL_SAM_MODEL = SAM('sam2.1_b.pt')
        print("  SAM 2.1 ready on L4 GPU.")
    except Exception as e:
        print(f"  SAM 2.1 unavailable ({e}); proceeding with multi-pass OpenCV/LAB extractor.")
""")

code("""
# ==============================================================================
# 3. UNGATED AUTO-DOWNLOAD / PYMUPDF PDF RENDER + SMART DRIVE-CACHE PICKUP
# ==============================================================================
import json, math, requests
import numpy as np
import cv2
import fitz  # PyMuPDF
from PIL import Image
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

def inspect_file_magic(path: Path) -> str:
    \"\"\"Return 'pdf', 'image', 'html_gated', or 'invalid' from magic bytes.\"\"\"
    if not path.exists() or path.stat().st_size < 10_000:
        return 'invalid'
    head = path.read_bytes()[:512]
    low = head.lstrip().lower()
    if low.startswith((b'<!doctype', b'<html', b'<?xml')) or b'cf-turnstile' in low or b'just a moment' in low:
        return 'html_gated'
    if head.startswith(b'%PDF-'):
        return 'pdf'
    if head.startswith((b'\\xff\\xd8\\xff', b'\\x89PNG\\r\\n\\x1a\\n', b'II*\\x00', b'MM\\x00*', b'RIFF', b'\\x00\\x00\\x00\\x0cjP')):
        return 'image'
    return 'invalid'

def find_cached_scan(cfg: dict):
    \"\"\"Search Drive cache for any valid scan matching scan_filename or cache_aliases.\"\"\"
    candidates = [cfg['scan_filename']]
    for src in cfg.get('scan_sources', []):
        if src.get('filename') and src['filename'] not in candidates:
            candidates.append(src['filename'])
    for alias in cfg.get('cache_aliases', []):
        if alias not in candidates:
            candidates.append(alias)

    for fname in candidates:
        p = SCAN_CACHE / fname
        if p.exists():
            kind = inspect_file_magic(p)
            if kind in ('pdf', 'image'):
                return p, kind
            elif kind == 'html_gated':
                print(f"  Removing corrupt Cloudflare HTML file from Drive cache: {p.name}")
                try:
                    p.unlink()
                except Exception:
                    pass
    return None, None

def try_download_scan(cfg: dict):
    \"\"\"Attempt direct download across ordered scan_sources (ungated first!), rejecting HTML gates.\"\"\"
    sources = list(cfg.get('scan_sources') or [])
    if not sources:
        sources = [{'url': cfg['scan_url'], 'filename': cfg['scan_filename'], 'format': 'auto', 'ungated': False}]
    # Always prioritize ungated direct sources first!
    sources.sort(key=lambda s: (0 if s.get('ungated') else 1))

    gated_details = []
    for src in sources:
        url = src['url']
        fname = src.get('filename') or cfg['scan_filename']
        dest = SCAN_CACHE / fname
        print(f"  Trying source ({'UNGATED' if src.get('ungated') else 'fallback'}): {fname} <- {url}")
        try:
            with requests.get(url, stream=True, timeout=300, headers={'User-Agent': BROWSER_UA}, allow_redirects=True) as r:
                ct = (r.headers.get('Content-Type') or '').lower()
                if r.status_code != 200 or 'text/html' in ct:
                    gated_details.append((url, src.get('browser_url') or cfg.get('source_handle') or url, f"HTTP {r.status_code} ({ct or 'unknown'})"))
                    print(f"    -> Gated / non-binary response: HTTP {r.status_code} | Content-Type={ct}")
                    continue

                it = r.iter_content(chunk_size=1024 * 1024)
                first_chunk = next(it, b'')
                low = first_chunk[:512].lstrip().lower()
                if not first_chunk or low.startswith((b'<!doctype', b'<html')) or b'cf-turnstile' in low:
                    gated_details.append((url, src.get('browser_url') or cfg.get('source_handle') or url, "Cloudflare Turnstile HTML challenge"))
                    print("    -> Detected Cloudflare Turnstile HTML challenge page; not caching HTML.")
                    continue

                tmp = dest.with_suffix(dest.suffix + '.part')
                total = len(first_chunk)
                with open(tmp, 'wb') as f:
                    f.write(first_chunk)
                    for chunk in it:
                        if chunk:
                            f.write(chunk)
                            total += len(chunk)
                kind = inspect_file_magic(tmp)
                if kind not in ('pdf', 'image'):
                    tmp.unlink(missing_ok=True)
                    gated_details.append((url, src.get('browser_url') or cfg.get('source_handle') or url, f"Unrecognized file magic ({kind})"))
                    continue
                tmp.rename(dest)
                print(f"    -> Downloaded & cached {dest.name} ({total / 1e6:.2f} MB, type={kind})")
                return dest, kind, src
        except Exception as e:
            gated_details.append((url, src.get('browser_url') or cfg.get('source_handle') or url, str(e)))
            print(f"    -> Download error: {e}")

    return None, None, gated_details

def load_scan_image(scan_path: Path, kind: str, src_meta: dict | None = None) -> Image.Image:
    \"\"\"Load full-res archival scan from PDF (via PyMuPDF) or raster image (TIFF/JPG/PNG).\"\"\"
    if kind == 'pdf':
        page_idx = int((src_meta or {}).get('pdf_page_index', 0))
        req_dpi  = float((src_meta or {}).get('pdf_render_dpi', 300.0))
        max_long = float((src_meta or {}).get('pdf_max_long_px', 14400.0))
        doc = fitz.open(str(scan_path))
        page = doc[page_idx]
        w_in, h_in = page.rect.width / 72.0, page.rect.height / 72.0
        eff_dpi = min(req_dpi, max_long / max(w_in, h_in))
        zoom = eff_dpi / 72.0
        print(f"  Rendering archival PDF page {page_idx+1}/{len(doc)} ({w_in:.1f} x {h_in:.1f} in) @ {eff_dpi:.1f} DPI via PyMuPDF...")
        pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), colorspace=fitz.csRGB, alpha=False)
        im = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        doc.close()
        return im
    return Image.open(scan_path).convert('RGB')

def run_stage3_prepare(cfg: dict) -> bool:
    eid = cfg['edition_id']
    work = WORK_ROOT / eid
    print("\\n" + "=" * 78)
    print(f"[CELL 3] SCAN ACQUISITION & SHEET PREP: {eid} — {cfg['title']}")
    print("=" * 78)

    scan_path, kind = find_cached_scan(cfg)
    src_meta = None
    if scan_path is not None:
        print(f"  Using Drive-cached master scan: {scan_path.name} ({scan_path.stat().st_size / 1e6:.2f} MB, type={kind})")
        for s in cfg.get('scan_sources', []):
            if s.get('filename') == scan_path.name:
                src_meta = s
                break
    else:
        scan_path, kind, extra = try_download_scan(cfg)
        if scan_path is None:
            handle = cfg.get('source_handle', '')
            direct = cfg.get('scan_url', '')
            print("+" + "-" * 76 + "+")
            print(f"| ACTION REQUIRED — CLOUDFLARE / BROWSER GATE FOR: {eid:25s}|")
            print("+" + "-" * 76 + "+")
            print(f"| UH eVols returned a Cloudflare Turnstile HTML page (auto-download blocked).|")
            print(f"| 1. Open in your browser: {handle}")
            print(f"|    (or direct bitstream): {direct}")
            print(f"| 2. Upload the downloaded scan to Google Drive:")
            print(f"|    MyDrive/Pathfindr_Relief_Studio/vintage-scans-cache/{cfg['scan_filename']}")
            print(f"| 3. Re-run Cells 3-9 — Smart Cache will pick it up automatically!")
            print("+" + "-" * 76 + "+")
            BATCH_STATE[eid] = {'status': 'SKIPPED_GATED_SOURCE', 'note': f'Upload {cfg["scan_filename"]} to Drive cache from {handle}'}
            return False
        src_meta = extra

    # Preserve native GeoTIFF CRS & affine transform when input is a georeferenced TIFF (Mode B Path B1)
    georef_meta = {'has_georef': False, 'src_crs_wkt': None, 'src_transform': None}
    if kind == 'image' and scan_path.suffix.lower() in ('.tif', '.tiff'):
        try:
            import rasterio as _rio
            with _rio.open(scan_path) as _ds:
                if _ds.crs is not None and _ds.transform is not None and not _ds.transform.is_identity:
                    georef_meta = {
                        'has_georef': True,
                        'src_crs_wkt': _ds.crs.to_wkt(),
                        'src_transform': [float(v) for v in list(_ds.transform)[:6]],
                    }
                    print(f"  [GEOTIFF DETECTED] CRS={_ds.crs} | transform={georef_meta['src_transform']}")
        except Exception as _ge:
            print(f"  [GeoTIFF header read skipped]: {_ge}")

    # Load scan, trim dark scanner-bed edge, measure authentic cream rag paper, fit onto Prodigi sheet
    im_raw = load_scan_image(scan_path, kind, src_meta)
    raw_w, raw_h = im_raw.size
    print(f"  Native master plate dimensions: {raw_w} x {raw_h} px (aspect {raw_w / raw_h:.3f})")

    trim_x0, trim_y0 = 0, 0
    if georef_meta['has_georef']:
        # Preserve native GeoTIFF pixel grid with ZERO thumbnail-trim quantization error in T_an!
        im_trim = im_raw
        print("  [GEOTIFF] Preserving exact native raster grid (skipping thumbnail trim for 0.0px T_an precision)")
    else:
        thumb_s = min(1.0, 2000.0 / max(raw_w, raw_h))
        th_w, th_h = int(round(raw_w * thumb_s)), int(round(raw_h * thumb_s))
        thumb = np.asarray(im_raw.resize((th_w, th_h), Image.Resampling.BILINEAR), dtype=np.uint8)
        gray_th = cv2.cvtColor(thumb, cv2.COLOR_RGB2GRAY)

        col_med = np.median(gray_th, axis=0)
        row_med = np.median(gray_th, axis=1)
        # Only trim genuine black scanner bed (< 75); NEVER shave into aged cream rag paper or PDF outer borders!
        c0, r0 = 0, 0
        valid_cols = np.where(col_med > 75)[0]
        valid_rows = np.where(row_med > 75)[0]
        if len(valid_cols) > th_w * 0.7 and len(valid_rows) > th_h * 0.7:
            c0 = max(0, int(valid_cols[0] / thumb_s))
            c1 = min(raw_w, int(valid_cols[-1] / thumb_s) + 1)
            r0 = max(0, int(valid_rows[0] / thumb_s))
            r1 = min(raw_h, int(valid_rows[-1] / thumb_s) + 1)
            if c0 > 0 or r0 > 0 or c1 < raw_w or r1 < raw_h:
                im_trim = im_raw.crop((c0, r0, c1, r1))
                trim_x0, trim_y0 = c0, r0
                print(f"  Trimmed black scanner bed -> {im_trim.size[0]} x {im_trim.size[1]} px")
            else:
                im_trim = im_raw
        else:
            im_trim = im_raw

        # Trim any pure-white digital outer PDF/scanner surround cleanly before matching paper tone (+1 inclusive end!)
        if not cfg.get('skip_white_auto_trim', False):
            chroma_th = thumb.max(axis=2).astype(np.int16) - thumb.min(axis=2).astype(np.int16)
            pure_white_th = (gray_th > 244) & (chroma_th < 8)
            col_wfrac = pure_white_th.mean(axis=0)
            row_wfrac = pure_white_th.mean(axis=1)
            non_white_cols = np.where(col_wfrac < 0.90)[0]
            non_white_rows = np.where(row_wfrac < 0.90)[0]
            if len(non_white_cols) > th_w * 0.80 and len(non_white_rows) > th_h * 0.80:
                wc0 = max(0, int(non_white_cols[0] / thumb_s))
                wc1 = min(raw_w, int(non_white_cols[-1] / thumb_s) + 1)
                wr0 = max(0, int(non_white_rows[0] / thumb_s))
                wr1 = min(raw_h, int(non_white_rows[-1] / thumb_s) + 1)
                _min_surr = max(12, int(round(min(raw_w, raw_h) * 0.005)))
                _n_surr_sides = sum([
                    wc0 >= _min_surr, wr0 >= _min_surr,
                    (raw_w - wc1) >= _min_surr, (raw_h - wr1) >= _min_surr,
                ])
                if _n_surr_sides >= 2:
                    _ins = max(4, int(round(min(raw_w, raw_h) * 0.005)))
                    wc0 = min(raw_w // 4, wc0 + _ins)
                    wr0 = min(raw_h // 4, wr0 + _ins)
                    wc1 = max(raw_w * 3 // 4, wc1 - _ins)
                    wr1 = max(raw_h * 3 // 4, wr1 - _ins)
                if (wc1 - wc0) > raw_w * 0.80 and (wr1 - wr0) > raw_h * 0.80:
                    _dx0 = max(0, wc0 - trim_x0)
                    _dy0 = max(0, wr0 - trim_y0)
                    _dx1 = min(im_trim.size[0], wc1 - trim_x0)
                    _dy1 = min(im_trim.size[1], wr1 - trim_y0)
                    if _dx1 > _dx0 and _dy1 > _dy0:
                        im_trim = im_trim.crop((_dx0, _dy0, _dx1, _dy1))
                        trim_x0 += _dx0
                        trim_y0 += _dy0
                        print(f"  Trimmed white digital outer border -> {im_trim.size[0]} x {im_trim.size[1]} px")

        # Optional per-edition outer-edge archival trim (`outer_trim_frac: [left, top, right, bottom]`)
        # Removes damaged folio binder edges, punch holes, and dark scan-edge vignette rims cleanly before matting!
        _otf = cfg.get('outer_trim_frac')
        if _otf and len(_otf) == 4:
            _ow, _oh = im_trim.size
            _tl = max(0, int(round(float(_otf[0]) * _ow)))
            _tt = max(0, int(round(float(_otf[1]) * _oh)))
            _tr = max(0, int(round(float(_otf[2]) * _ow)))
            _tb = max(0, int(round(float(_otf[3]) * _oh)))
            if (_ow - _tl - _tr) > _ow * 0.70 and (_oh - _tt - _tb) > _oh * 0.70:
                im_trim = im_trim.crop((_tl, _tt, _ow - _tr, _oh - _tb))
                trim_x0 += _tl
                trim_y0 += _tt
                print(f"  Applied archival outer_trim_frac={_otf} -> {im_trim.size[0]} x {im_trim.size[1]} px")

    # Optional gentle archival warm-paper substrate grading for stark #FFFFFF HTMC GeoTIFF scans (white-point normalized Beer-Lambert):
    # Maps the scan's measured paper white-point cleanly to warm ivory cotton rag [244,237,220] (never double-yellows ivory scans!),
    # keeping black ink, glacier blue, turquoise rivers & crimson park lines razor-vivid AND guaranteeing 0.0 seam with Prodigi outer collar!
    if cfg.get('warm_paper_tint', False):
        _wrgb = np.array(cfg.get('warm_paper_rgb') or [244, 237, 220], dtype=np.float32)
        _im_arr = np.asarray(im_trim, dtype=np.float32)
        _ih, _iw = _im_arr.shape[:2]
        _b_samp = np.concatenate([
            _im_arr[int(_ih*0.01):int(_ih*0.04), int(_iw*0.15):int(_iw*0.85)].reshape(-1, 3),
            _im_arr[int(_ih*0.96):int(_ih*0.99), int(_iw*0.15):int(_iw*0.85)].reshape(-1, 3),
        ], axis=0)
        _bl = _b_samp.mean(axis=1)
        _bvalid = _b_samp[_bl > 220.0]
        _src_white = np.percentile(_bvalid, 80, axis=0).astype(np.float32) if len(_bvalid) > 200 else np.array([255.0, 255.0, 255.0], dtype=np.float32)
        _mult = np.clip(_wrgb / np.maximum(_src_white, 225.0), 0.78, 1.04)[None, None, :]
        im_trim = Image.fromarray(np.clip(_im_arr * _mult, 0.0, 255.0).astype(np.uint8))
        print(f"  Applied gentle archival warm-paper substrate grading: src_white={[round(float(v),1) for v in _src_white]} -> target {[int(v) for v in _wrgb]}")

    # Sample authentic warm archival rag paper base color from clean interior rim (matches sheet seamlessly!)
    tw, th = im_trim.size
    arr_s = np.asarray(im_trim.resize((2000, max(16, int(2000 * th / tw))), Image.Resampling.BILINEAR))
    sh_s, sw_s = arr_s.shape[:2]
    border_samples = np.concatenate([
        arr_s[int(sh_s*0.025):int(sh_s*0.065), int(sw_s*0.18):int(sw_s*0.82)].reshape(-1, 3),
        arr_s[int(sh_s*0.935):int(sh_s*0.975), int(sw_s*0.18):int(sw_s*0.82)].reshape(-1, 3),
        arr_s[int(sh_s*0.18):int(sh_s*0.82), int(sw_s*0.025):int(sw_s*0.065)].reshape(-1, 3),
        arr_s[int(sh_s*0.18):int(sh_s*0.82), int(sw_s*0.935):int(sw_s*0.975)].reshape(-1, 3),
    ], axis=0)
    lum_b = border_samples.mean(axis=1)
    chroma_b = border_samples.max(axis=1).astype(np.int16) - border_samples.min(axis=1).astype(np.int16)
    # Support rich aged 1896 honey-amber rag (lum~190, chroma~85) AND bright-white (#FFFFFF) GeoTIFFs seamlessly!
    lum_hi = 256.0 if (georef_meta['has_georef'] or cfg.get('warm_paper_tint', False)) else 245.0
    rag_px = border_samples[(lum_b > 155) & (lum_b < lum_hi) & (chroma_b < 110)]
    if len(rag_px) <= 500:
        rag_px = border_samples[(lum_b > 140) & (chroma_b < 120)]
    paper_rgb = np.median(rag_px, axis=0).astype(np.uint8) if len(rag_px) > 500 else np.array([228, 221, 201], dtype=np.uint8)
    # When warm_paper_tint graded the outer white paper collar directly to warm_paper_rgb, lock paper_rgb strictly to
    # the outermost 1.5% collar paper (prevents tight-margin ocean/water GeoTIFFs from polluting the Prodigi outer mat!).
    if cfg.get('warm_paper_tint', False):
        _wrgb_t = np.array(cfg.get('warm_paper_rgb') or [244, 237, 220], dtype=np.float32)
        _outer_collar = np.concatenate([
            arr_s[max(1, int(sh_s*0.004)):max(2, int(sh_s*0.020)), int(sw_s*0.15):int(sw_s*0.85)].reshape(-1, 3),
            arr_s[min(sh_s-2, int(sh_s*0.980)):min(sh_s-1, int(sh_s*0.996)), int(sw_s*0.15):int(sw_s*0.85)].reshape(-1, 3),
            arr_s[int(sh_s*0.15):int(sh_s*0.85), max(1, int(sw_s*0.003)):max(2, int(sw_s*0.014))].reshape(-1, 3),
            arr_s[int(sh_s*0.15):int(sh_s*0.85), min(sw_s-2, int(sw_s*0.986)):min(sw_s-1, int(sw_s*0.997))].reshape(-1, 3),
        ], axis=0).astype(np.float32)
        _oc_dist = np.linalg.norm(_outer_collar - _wrgb_t[None, :], axis=1)
        _oc_clean = _outer_collar[_oc_dist < 18.0]
        paper_rgb = np.round(np.median(_oc_clean, axis=0) if len(_oc_clean) > 200 else _wrgb_t).astype(np.uint8)
    _patch_hp_a = arr_s[int(sh_s*0.92):int(sh_s*0.96), int(sw_s*0.18):int(sw_s*0.38)].astype(np.float32)
    if _patch_hp_a.size > 200:
        _g_hp = _patch_hp_a.mean(axis=2) - cv2.GaussianBlur(_patch_hp_a.mean(axis=2), (11, 11), 0)
        _q75, _q25 = np.percentile(_g_hp, [75, 25])
        paper_hp_std = float(np.clip(0.74 * (_q75 - _q25), 0.9, 3.0))
    else:
        paper_hp_std = 1.4
    print(f"  Measured seamless rag paper RGB: {tuple(int(x) for x in paper_rgb)} (grain_std={paper_hp_std:.2f})")

    # On warm/amber archival paper (lum < 232), heal any residual pure-white digital scanner slivers or clipped paper
    # corners strictly in the outer 3.5% margin ring so zero bright-white border artifacts remain!
    if (not georef_meta['has_georef']) and float(paper_rgb.mean()) < 232.0:
        _im_w = np.array(im_trim, dtype=np.uint8, copy=True)
        _ih_w, _iw_w = _im_w.shape[:2]
        _ring_m = np.zeros((_ih_w, _iw_w), dtype=bool)
        _rx, _ry = max(8, int(round(_iw_w * 0.035))), max(8, int(round(_ih_w * 0.035)))
        _ring_m[:_ry, :] = True; _ring_m[-_ry:, :] = True
        _ring_m[:, :_rx] = True; _ring_m[:, -_rx:] = True
        _w_lum = _im_w.mean(axis=2)
        _w_chr = _im_w.max(axis=2).astype(np.int16) - _im_w.min(axis=2).astype(np.int16)
        _w_sliv = _ring_m & (_w_lum > 243.0) & (_w_chr < 10)
        if int(_w_sliv.sum()) > 50:
            _w_sliv = cv2.dilate(_w_sliv.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            _rng_w = np.random.default_rng(1896)
            _fill_w = np.clip(paper_rgb.astype(np.float32)[None, :] + _rng_w.normal(0.0, 2.0, (int(_w_sliv.sum()), 3)), 0, 255).astype(np.uint8)
            _im_w[_w_sliv] = _fill_w
            im_trim = Image.fromarray(_im_w)
            print(f"  Healed {int(_w_sliv.sum())} pure-white digital outer-edge/corner pixels seamlessly into warm rag paper")

    # General archival cleanup: gently heal modern bright-white library barcode stickers in bottom 6% margin
    _bot_y0 = int(th * 0.935)
    _bot_strip = np.array(im_trim.crop((0, _bot_y0, tw, th)), dtype=np.uint8, copy=True)
    _bs_s = min(1.0, 2000.0 / float(tw))
    _bs_small = cv2.resize(_bot_strip, (int(round(tw * _bs_s)), max(8, int(round(_bot_strip.shape[0] * _bs_s)))), interpolation=cv2.INTER_AREA)
    _bs_gray = cv2.cvtColor(_bs_small, cv2.COLOR_RGB2GRAY)
    _white_box = ((_bs_gray > 236).astype(np.uint8) * 255)
    _white_box = cv2.morphologyEx(_white_box, cv2.MORPH_CLOSE, np.ones((7, 13), np.uint8))
    _n_bc, _lbl_bc, _st_bc, _ = cv2.connectedComponentsWithStats(_white_box, connectivity=8)
    _healed_barcodes = 0
    for _bi in range(1, _n_bc):
        _bx, _by, _bw, _bh, _ba = _st_bc[_bi]
        _bs_h, _bs_w = _bs_gray.shape[:2]
        if (_bs_w * 0.015 <= _bw <= _bs_w * 0.085) and (_bh >= 10) and (1.4 <= _bw / max(1.0, float(_bh)) <= 5.5):
            _patch = _bs_gray[_by:_by+_bh, _bx:_bx+_bw]
            _dark_frac = float((_patch < 105).mean())
            _bright_frac = float((_patch > 232).mean())
            if _dark_frac >= 0.14 and _bright_frac >= 0.30:
                _fx0 = max(0, int(round((_bx - 4) / _bs_s)))
                _fy0 = max(0, int(round((_by - 4) / _bs_s)))
                _fx1 = min(tw, int(round((_bx + _bw + 4) / _bs_s)))
                _fy1 = min(_bot_strip.shape[0], int(round((_by + _bh + 4) / _bs_s)))
                # Sample clean surrounding local paper color right beside the sticker
                _ring = _bot_strip[max(0, _fy0 - 20):min(_bot_strip.shape[0], _fy1 + 20), max(0, _fx0 - 40):min(tw, _fx1 + 40)]
                _rlum = _ring.mean(axis=2)
                _rvalid = _ring[(_rlum > 175) & (_rlum < 235)]
                _fill_c = np.median(_rvalid, axis=0) if len(_rvalid) > 100 else paper_rgb.astype(np.float32)
                _rng_bc = np.random.default_rng(1942 + _bi)
                _patch_fill = np.clip(_fill_c[None, None, :] + _rng_bc.normal(0.0, 2.8, (_fy1 - _fy0, _fx1 - _fx0, 3)), 0, 255).astype(np.uint8)
                _bot_strip[_fy0:_fy1, _fx0:_fx1] = _patch_fill
                _healed_barcodes += 1
    if _healed_barcodes > 0:
        im_trim.paste(Image.fromarray(_bot_strip), (0, _bot_y0))
        print(f"  Archival cleanup: healed {_healed_barcodes} modern library barcode sticker(s) in bottom margin")

    # Optional per-edition outer-collar archive-stamp healing (strictly blank outer collar boxes configured in catalog!)
    # Uses cosine-feathered edge blend + monochromatic warm paper grain AND saves raw before/after proof!
    _collar_boxes = cfg.get('collar_heal_boxes') or []
    if _collar_boxes:
        _im_raw_before = np.array(im_trim, dtype=np.uint8, copy=True)
        _im_full = _im_raw_before.astype(np.float32)
        _ba_panels = []
        for _ci, _cb in enumerate(_collar_boxes):
            _cx0 = max(0, int(round(float(_cb[0]) * tw)))
            _cy0 = max(0, int(round(float(_cb[1]) * th)))
            _cx1 = min(tw, int(round(float(_cb[2]) * tw)))
            _cy1 = min(th, int(round(float(_cb[3]) * th)))
            if _cx1 <= _cx0 + 4 or _cy1 <= _cy0 + 4:
                continue
            _ring = _im_raw_before[max(0, _cy0 - 32):min(th, _cy1 + 32), max(0, _cx0 - 32):min(tw, _cx1 + 32)]
            _rl = _ring.mean(axis=2)
            _rv = _ring[_rl > max(150.0, float(paper_rgb.mean()) - 25.0)]
            _fc = np.median(_rv, axis=0).astype(np.float32) if len(_rv) > 100 else paper_rgb.astype(np.float32)
            _bh_c, _bw_c = _cy1 - _cy0, _cx1 - _cx0
            _rng_c = np.random.default_rng(1903 + _ci)
            # Monochromatic warm-paper micro-grain (zero chromatic RGB speckle!)
            _mono_n = _rng_c.normal(0.0, 1.0, (_bh_c, _bw_c, 1)).astype(np.float32)
            _patch_f = np.clip(_fc[None, None, :] + _mono_n * np.array([1.02, 1.0, 0.96], dtype=np.float32)[None, None, :], 0.0, 255.0)
            # 8px cosine-feathered blend along interior borders (leaves edge flush when box hits sheet border)
            _fb = max(4, min(14, min(_bw_c, _bh_c) // 10))
            _wy = np.ones(_bh_c, dtype=np.float32)
            _wx = np.ones(_bw_c, dtype=np.float32)
            if _cy0 > 0:
                _wy[:_fb] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, _fb, dtype=np.float32)))
            if _cy1 < th:
                _wy[-_fb:] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(1.0, 0.0, _fb, dtype=np.float32)))
            if _cx0 > 0:
                _wx[:_fb] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(0.0, 1.0, _fb, dtype=np.float32)))
            if _cx1 < tw:
                _wx[-_fb:] = 0.5 * (1.0 - np.cos(math.pi * np.linspace(1.0, 0.0, _fb, dtype=np.float32)))
            _w2d = (_wy[:, None] * _wx[None, :])[:, :, None]
            _im_full[_cy0:_cy1, _cx0:_cx1] = _im_full[_cy0:_cy1, _cx0:_cx1] * (1.0 - _w2d) + _patch_f * _w2d
            _px0, _py0 = max(0, _cx0 - 120), max(0, _cy0 - 120)
            _px1, _py1 = min(tw, _cx1 + 120), min(th, _cy1 + 120)
            _ba_panels.append((_ci, _im_raw_before[_py0:_py1, _px0:_px1], np.clip(_im_full[_py0:_py1, _px0:_px1], 0, 255).astype(np.uint8)))
        im_trim = Image.fromarray(np.clip(_im_full, 0, 255).round().astype(np.uint8))
        # Save side-by-side raw vs healed verification strip in Drive qa/ folder
        try:
            _drive_qa = DRIVE_ROOT / 'vintage-relief' / eid / 'qa'
            _drive_qa.mkdir(parents=True, exist_ok=True)
            _pw_ba = 620
            _rows_ba = []
            for _ci, _bef, _aft in _ba_panels:
                _s_ba = min(1.0, _pw_ba / float(max(1, _bef.shape[1])))
                _bw2 = max(32, int(round(_bef.shape[1] * _s_ba)))
                _bh2 = max(32, int(round(_bef.shape[0] * _s_ba)))
                _b_im = Image.fromarray(_bef).resize((_bw2, _bh2), Image.Resampling.LANCZOS)
                _a_im = Image.fromarray(_aft).resize((_bw2, _bh2), Image.Resampling.LANCZOS)
                _row_im = Image.new('RGB', (_pw_ba * 2 + 36, _bh2 + 36), (32, 30, 28))
                _row_im.paste(_b_im, (12, 28))
                _row_im.paste(_a_im, (_pw_ba + 24, 28))
                _rows_ba.append(_row_im)
            if _rows_ba:
                _tot_h = sum(r.size[1] for r in _rows_ba) + 12
                _ba_out = Image.new('RGB', (_pw_ba * 2 + 36, _tot_h), (32, 30, 28))
                _ycur = 6
                for _r_im in _rows_ba:
                    _ba_out.paste(_r_im, (0, _ycur))
                    _ycur += _r_im.size[1]
                _ba_out.save(_drive_qa / 'qa_08_collar_before_after.jpg', quality=94)
        except Exception as _bae:
            print(f"  [WARN] Could not save qa_08_collar_before_after.jpg: {_bae}")
        print(f"  Archival collar cleanup: feathered monochromatic heal on {len(_collar_boxes)} outer-collar box(es) + saved qa_08")

    # Exact Prodigi stock dimensions (36x24 or 24x36 @ 300 DPI) with frame-rebate-safe gallery margins
    SW, SH = int(cfg['sheet_width']), int(cfg['sheet_height'])
    pad_x = int(SW * 0.016)
    pad_y_top = int(SH * 0.018)
    # Extra discreet bottom archival margin when Pathfindr colophon is enabled (never clips Prodigi frame lip!)
    pad_y_bot = int(SH * (0.028 if cfg.get('add_colophon', True) else 0.018))
    avail_w = SW - 2 * pad_x
    avail_h = SH - pad_y_top - pad_y_bot
    fit_scale = min(avail_w / tw, avail_h / th)
    new_w = int(round(tw * fit_scale))
    new_h = int(round(th * fit_scale))
    ox = (SW - new_w) // 2
    oy = pad_y_top + (avail_h - new_h) // 2

    plate_resized = im_trim.resize((new_w, new_h), Image.Resampling.LANCZOS)
    if not georef_meta['has_georef']:
        # Pre-paste ink-masked perimeter illumination & scan-rim leveling: uses narrow-horizontal / vertical-smoothed
        # non-ink background estimation so dark edge vignettes never inherit interior bright bias across 28px windows!
        _pr_arr = np.asarray(plate_resized, dtype=np.float32)
        _ps_w, _ps_h = max(64, new_w // 4), max(64, new_h // 4)
        _pr_small = cv2.resize(_pr_arr, (_ps_w, _ps_h), interpolation=cv2.INTER_AREA)
        _l_sm = _pr_small.mean(axis=2)
        _loc_hi = cv2.dilate(_l_sm, np.ones((5, 3), np.uint8), borderType=cv2.BORDER_REPLICATE)
        _valid_sm = ((_loc_hi - _l_sm) < 8.0).astype(np.float32)
        _valid_sm = cv2.erode(_valid_sm, np.ones((3, 3), np.uint8), borderType=cv2.BORDER_REPLICATE)
        _num_sm = cv2.GaussianBlur(_pr_small * _valid_sm[:, :, None], (3, 17), sigmaX=0.75, sigmaY=4.5, borderType=cv2.BORDER_REPLICATE)
        _den_sm = cv2.GaussianBlur(_valid_sm, (3, 17), sigmaX=0.75, sigmaY=4.5, borderType=cv2.BORDER_REPLICATE)
        _bg_small = np.where(_den_sm[:, :, None] > 0.05, _num_sm / np.maximum(_den_sm[:, :, None], 1e-4), _pr_small)
        _bg_full = cv2.resize(_bg_small, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
        _edge_band = max(64, int(round(min(new_w, new_h) * 0.068)))
        _dy_e = np.minimum(np.arange(new_h, dtype=np.float32), np.arange(new_h - 1, -1, -1, dtype=np.float32))
        _dx_e = np.minimum(np.arange(new_w, dtype=np.float32), np.arange(new_w - 1, -1, -1, dtype=np.float32))
        _dist_e = np.minimum(_dy_e[:, None], _dx_e[None, :])
        _w_perim = np.clip((1.0 - np.clip(_dist_e / float(_edge_band), 0.0, 1.0)) * 1.45, 0.0, 1.0)
        _gain_e = np.clip(paper_rgb.astype(np.float32)[None, None, :] / np.maximum(_bg_full, 118.0), 0.85, 1.55)
        plate_resized = Image.fromarray(np.clip(_pr_arr * (1.0 + (_gain_e - 1.0) * _w_perim[:, :, None]), 0.0, 255.0).astype(np.uint8))
        del _pr_arr, _pr_small, _l_sm, _loc_hi, _valid_sm, _num_sm, _den_sm, _bg_small, _bg_full, _w_perim, _gain_e
        # Matched fine cotton-rag micro-grain across the outer Prodigi margin (eliminates flat vs textured cutout seam!)
        _rng_g = np.random.default_rng(1925)
        _cw_n = max(64, int(round(2700 / 1.8)))
        _ch_n = max(64, int(round(SH * 2700.0 / max(1, SW) / 1.8)))
        _n_med = cv2.resize(_rng_g.normal(0.0, 1.0, (_ch_n, _cw_n)).astype(np.float32), (SW, SH), interpolation=cv2.INTER_LINEAR)
        _n_fine = _rng_g.normal(0.0, 1.0, (SH, SW)).astype(np.float32)
        _rag_n = 0.50 * _n_med + 0.50 * _n_fine
        _rag_n = (_rag_n / max(1e-4, float(_rag_n.std()))) * paper_hp_std
        _sheet_f = paper_rgb.astype(np.float32)[None, None, :] + _rag_n[:, :, None] * np.array([1.02, 1.0, 0.96], dtype=np.float32)[None, None, :]
        sheet = Image.fromarray(np.clip(_sheet_f, 0.0, 255.0).astype(np.uint8))
        del _n_med, _n_fine, _rag_n, _sheet_f
    else:
        if cfg.get('warm_paper_tint', False):
            # Subtle matched cotton-rag micro-grain across GeoTIFF Prodigi outer mat (0.0 seam with warm-tinted collar!)
            _rng_g = np.random.default_rng(1925)
            _cw_n = max(64, int(round(2700 / 1.8)))
            _ch_n = max(64, int(round(SH * 2700.0 / max(1, SW) / 1.8)))
            _n_med = cv2.resize(_rng_g.normal(0.0, 1.0, (_ch_n, _cw_n)).astype(np.float32), (SW, SH), interpolation=cv2.INTER_LINEAR)
            _n_fine = _rng_g.normal(0.0, 1.0, (SH, SW)).astype(np.float32)
            _rag_n = 0.50 * _n_med + 0.50 * _n_fine
            _rag_n = (_rag_n / max(1e-4, float(_rag_n.std()))) * min(1.2, paper_hp_std)
            _sheet_f = paper_rgb.astype(np.float32)[None, None, :] + _rag_n[:, :, None] * np.array([1.02, 1.0, 0.96], dtype=np.float32)[None, None, :]
            sheet = Image.fromarray(np.clip(_sheet_f, 0.0, 255.0).astype(np.uint8))
            del _n_med, _n_fine, _rag_n, _sheet_f
        else:
            sheet = Image.new('RGB', (SW, SH), tuple(int(x) for x in paper_rgb))
    # Soft cosine alpha edge feather eliminates any visible seam between vintage paper and Prodigi outer margin
    _feath_frac = float(cfg.get('edge_feather_frac') or 0.006)
    _feath = max(16, int(round(min(new_w, new_h) * _feath_frac)))
    _ay = np.clip(np.minimum(np.arange(new_h, dtype=np.float32), np.arange(new_h - 1, -1, -1, dtype=np.float32)) / float(_feath), 0.0, 1.0)
    _ax = np.clip(np.minimum(np.arange(new_w, dtype=np.float32), np.arange(new_w - 1, -1, -1, dtype=np.float32)) / float(_feath), 0.0, 1.0)
    _a_lin = np.minimum(_ay[:, None], _ax[None, :])
    _alpha_mask = (0.5 * (1.0 - np.cos(math.pi * _a_lin)) * 255.0).astype(np.uint8)
    sheet.paste(plate_resized, (ox, oy), Image.fromarray(_alpha_mask, mode='L'))

    sheet.save(work / 'plate_fitted_full.png')
    an_scale = 3600.0 / max(SW, SH)
    AW, AH = int(round(SW * an_scale)), int(round(SH * an_scale))
    sheet.resize((AW, AH), Image.Resampling.LANCZOS).save(work / 'plate_analysis.png')

    sheet_meta = {
        'scan_source_file': str(scan_path),
        'scan_kind': kind,
        'raw_wh': [int(raw_w), int(raw_h)],
        'trim_box_raw': [int(trim_x0), int(trim_y0), int(trim_x0 + tw), int(trim_y0 + th)],
        'has_georef': bool(georef_meta['has_georef']),
        'src_crs_wkt': georef_meta['src_crs_wkt'],
        'src_transform': georef_meta['src_transform'],
        'sheet_w': SW, 'sheet_h': SH,
        'analysis_w': AW, 'analysis_h': AH,
        'plate_box': [ox, oy, ox + new_w, oy + new_h],
        'plate_box_an': [
            int(round(ox * an_scale)), int(round(oy * an_scale)),
            int(round((ox + new_w) * an_scale)), int(round((oy + new_h) * an_scale)),
        ],
        'paper_rgb': [int(x) for x in paper_rgb],
    }
    (work / 'sheet_meta.json').write_text(json.dumps(sheet_meta, indent=2))
    print(f"  Saved Prodigi plate ({SW}x{SH}) + analysis plate ({AW}x{AH}) | plate_box_an={sheet_meta['plate_box_an']} | has_georef={sheet_meta['has_georef']}")

    # Mode A (Hawaii Islands): Fetch Official Hawaii State Coastline once per CRS (cached in _shared!)
    # Mode B (Inland / National Parks): Skip Hawaii coastline fetch!
    if cfg.get('registration_mode', 'island') != 'inland':
        epsg = int(cfg['crs'].split(':')[1])
        shared_coast = SHARED_WORK / f'hawaii_coast_epsg{epsg}.geojson'
        if not shared_coast.exists():
            print(f"  Fetching official Hawaii State Coastline (EPSG:{epsg})...")
            r = requests.get(
                'https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/3/query',
                params={'where': '1=1', 'outFields': '*', 'outSR': epsg, 'f': 'geojson'},
                timeout=90,
                headers={'User-Agent': BROWSER_UA},
            )
            r.raise_for_status()
            shared_coast.write_text(r.text)
        (work / 'island_coast.geojson').write_text(shared_coast.read_text())

    BATCH_STATE[eid] = {'status': 'PREPARED', 'note': f'Source: {scan_path.name} ({kind})'}
    return True

for eid in EDITIONS_TO_RUN:
    run_stage3_prepare(CONFIGS[eid])

print("\\nCell 3 Batch Summary:", {k: v['status'] for k, v in BATCH_STATE.items()})
""")

code("""
# ==============================================================================
# 4. PLATE-RELATIVE NEATLINE DETECTION + SUB-PIXEL COASTLINE LOCK + 3DEP DEM
#    (Warps modern 10m 3DEP DEM ONTO untouched vintage scan pixels!)
# ==============================================================================
import json, math
import numpy as np
import cv2
import rasterio
from rasterio.crs import CRS
from rasterio.warp import reproject, Resampling
from rasterio.transform import Affine, from_bounds
from rasterio.features import rasterize
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
from pyproj import Transformer
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import distance_transform_edt, binary_fill_holes, gaussian_filter
from scipy.optimize import minimize
from PIL import Image, ImageDraw
from pathlib import Path

def find_strongest_line_window(profile, lo, hi, min_frac=0.34):
    lo = max(0, min(len(profile) - 2, int(lo)))
    hi = max(lo + 1, min(len(profile), int(hi)))
    sub = profile[lo:hi]
    idx = int(np.argmax(sub))
    if sub[idx] >= min_frac:
        return lo + idx, float(sub[idx])
    return (lo + hi) // 2, float(sub[idx])

def _auto_3dep_tiles_for_bounds(lon0: float, lat0: float, lon1: float, lat1: float) -> list:
    \"\"\"Derive USGS 3DEP 1/3-arcsec (~10m) 1x1 deg tile names (NW corner `nXXwYYY`) covering bounds.\"\"\"
    tiles = []
    lat_lo = int(math.ceil(lat0 - 0.02))
    lat_hi = int(math.ceil(lat1 + 0.02))
    lon_lo = int(math.floor(lon0 - 0.02))
    lon_hi = int(math.floor(lon1 + 0.02))
    for lt in range(lat_lo, lat_hi + 1):
        ns = 'n' if lt >= 0 else 's'
        for ln in range(lon_lo, lon_hi + 1):
            ew = 'w' if ln < 0 else 'e'
            tiles.append(f"{ns}{abs(lt):02d}{ew}{abs(ln):03d}")
    return sorted(set(tiles))

def _stream_3dep_into_grid(lon0: float, lat0: float, lon1: float, lat1: float, dst_shape: tuple, dst_transform, dst_crs, dem_tiles=None) -> tuple:
    \"\"\"
    Stream USGS 3DEP 1/3-arcsec (~10m) COGs (EPSG:4269 NAD83) and reproject into dst_crs (preserving NAD27!).
    Returns `(z_out_float32, valid_mask_uint8)` WITHOUT silently converting missing/nodata pixels into 0.0m!
    \"\"\"
    tiles = list(dem_tiles) if dem_tiles else _auto_3dep_tiles_for_bounds(lon0, lat0, lon1, lat1)
    z_out = np.full(dst_shape, -9999.0, dtype=np.float32)
    print(f"  [MODE B 3DEP] Streaming {len(tiles)} USGS 3DEP 10m tile(s) {tiles} into {dst_shape[1]}x{dst_shape[0]} grid...")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        for tile in tiles:
            turl = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
            try:
                with rasterio.open(turl) as d:
                    bb = (max(lon0 - 0.03, d.bounds.left), max(lat0 - 0.03, d.bounds.bottom),
                          min(lon1 + 0.03, d.bounds.right), min(lat1 + 0.03, d.bounds.top))
                    if bb[0] >= bb[2] or bb[1] >= bb[3]:
                        continue
                    win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                    win = win.intersection(rasterio.windows.Window(0, 0, d.width, d.height))
                    if win.width <= 0 or win.height <= 0:
                        continue
                    src_arr = d.read(1, window=win)
                    reproject(
                        src_arr, z_out,
                        src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                        dst_transform=dst_transform, dst_crs=dst_crs, dst_nodata=-9999.0,
                        resampling=Resampling.bilinear, init_dest_nodata=False,
                    )
            except Exception as _te:
                print(f"    [WARN] 3DEP tile {tile} skipped ({_te})")
    valid_mask = (np.isfinite(z_out) & (z_out > -500.0)).astype(np.uint8)
    return z_out.astype(np.float32), valid_mask

def _stream_topo_bathy_into_grid(lon0: float, lat0: float, lon1: float, lat1: float, dst_shape: tuple, dst_transform, dst_crs, cfg: dict, allow_highres: bool = True) -> tuple:
    \"\"\"
    Universal Topo-Bathymetric DEM Streamer (NOAA ETOPO 2022 15s + optional high-res regional multibeam + optional 3DEP land):
      - Streams & caches NOAA ETOPO 2022 15-arcsec (~450m) global relief GeoTIFF tiles (15x15 deg) in DRIVE_ROOT/dem-cache
      - Supports International Date Line wrapping (lon < -180 mapped from E165 shifted -360 deg!)
      - Optionally fuses high-res regional bathy-topo GeoTIFFs (e.g. PacIOOS UH SOEST HMRG MHI multibeam) with feathered seams
      - Optionally fuses USGS 3DEP 10m land DEM above sea level for razor-sharp island valleys & volcanic craters
    Returns `(z_out_float32, valid_mask_uint8)` in meters relative to true sea level (0.0m).
    \"\"\"
    import urllib.request
    dem_cache = DRIVE_ROOT / 'dem-cache'
    dem_cache.mkdir(parents=True, exist_ok=True)
    z_out = np.full(dst_shape, -99999.0, dtype=np.float32)

    # 1. NOAA ETOPO 2022 15-arcsec base tiles (15x15 deg; N30 covers 15..30N, W165 covers -165..-150)
    lat_top_min = int(math.floor((lat0 - 0.1) / 15.0) + 1) * 15
    lat_top_max = int(math.floor((lat1 + 0.1) / 15.0) + 1) * 15
    lon_left_min = int(math.floor((lon0 - 0.1) / 15.0)) * 15
    lon_left_max = int(math.floor((lon1 + 0.1) / 15.0)) * 15
    etopo_tiles = []
    for lt in range(lat_top_min, lat_top_max + 1, 15):
        if lt <= -90 or lt > 90:
            continue
        for ln in range(lon_left_min, lon_left_max + 1, 15):
            shift_lon = 0.0
            ln_tile = ln
            if ln_tile < -180:
                ln_tile += 360
                shift_lon = -360.0
            elif ln_tile >= 180:
                ln_tile -= 360
                shift_lon = 360.0
            ns = 'N' if lt >= 0 else 'S'
            ew = 'E' if ln_tile >= 0 else 'W'
            fname = f"ETOPO_2022_v1_15s_{ns}{abs(lt):02d}{ew}{abs(ln_tile):03d}_surface.tif"
            etopo_tiles.append((fname, shift_lon))

    print(f"  [TOPO-BATHY] Streaming {len(etopo_tiles)} NOAA ETOPO 2022 15s tile(s) into {dst_shape[1]}x{dst_shape[0]} grid...")
    for fname, shift_lon in etopo_tiles:
        local_p = dem_cache / fname
        if not local_p.exists() or local_p.stat().st_size < 100_000:
            url = f"https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/15s/15s_surface_elev_gtif/{fname}"
            print(f"    Downloading {fname} -> Drive dem-cache...")
            req = urllib.request.Request(url, headers={'User-Agent': 'PathfindrReliefStudio/2.0'})
            with urllib.request.urlopen(req, timeout=90) as resp:
                local_p.write_bytes(resp.read())
        with rasterio.open(local_p) as ds:
            src_arr = ds.read(1).astype(np.float32)
            src_tr = Affine.translation(shift_lon, 0.0) * ds.transform if abs(shift_lon) > 1e-3 else ds.transform
            reproject(
                src_arr, z_out,
                src_transform=src_tr, src_crs='EPSG:4326', src_nodata=ds.nodata,
                dst_transform=dst_transform, dst_crs=dst_crs, dst_nodata=-99999.0,
                resampling=Resampling.bilinear, init_dest_nodata=False,
            )

    # 2. Optional High-Res Regional Multibeam Bathy-Topo Fusion (e.g. UH SOEST HMRG 50m/150m MHI)
    if allow_highres and cfg.get('bathy_highres_sources'):
        for hsrc in cfg['bathy_highres_sources']:
            hname = hsrc['filename']
            hurl = hsrc['url']
            hp = dem_cache / hname
            try:
                if not hp.exists() or hp.stat().st_size < 100_000:
                    print(f"    Downloading high-res bathy-topo {hname} -> Drive dem-cache...")
                    req = urllib.request.Request(hurl, headers={'User-Agent': 'PathfindrReliefStudio/2.0'})
                    with urllib.request.urlopen(req, timeout=180) as resp:
                        hp.write_bytes(resp.read())
                if hp.suffix.lower() == '.nc':
                    from scipy.io import netcdf_file
                    with netcdf_file(str(hp), 'r', mmap=False) as ncf:
                        lats_nc = np.array(ncf.variables['latitude'].data, dtype=np.float64)
                        lons_nc = np.array(ncf.variables['longitude'].data, dtype=np.float64)
                        hr_arr = np.array(ncf.variables['z'].data, dtype=np.float32)
                        if hr_arr.ndim > 2:
                            hr_arr = hr_arr.reshape(hr_arr.shape[-2], hr_arr.shape[-1])
                        if lats_nc[0] < lats_nc[-1]:
                            hr_arr = np.flipud(hr_arr).copy()
                        dlat_h = abs(float(lats_nc[-1] - lats_nc[0])) / max(1, len(lats_nc) - 1)
                        dlon_h = abs(float(lons_nc[-1] - lons_nc[0])) / max(1, len(lons_nc) - 1)
                        hr_tr = from_bounds(
                            float(lons_nc.min()) - 0.5 * dlon_h,
                            float(lats_nc.min()) - 0.5 * dlat_h,
                            float(lons_nc.max()) + 0.5 * dlon_h,
                            float(lats_nc.max()) + 0.5 * dlat_h,
                            hr_arr.shape[1], hr_arr.shape[0],
                        )
                        hr_crs = 'EPSG:4326'
                        hr_nodata = None
                else:
                    with rasterio.open(hp) as hds:
                        if hds.dtypes[0] in ('uint8', 'int8'):
                            raise ValueError(f"Rejected 8-bit image GeoTIFF {hname} (dtype={hds.dtypes[0]}) — must be float32 elevation meters!")
                        hr_arr = hds.read(1).astype(np.float32)
                        hr_tr = hds.transform
                        hr_crs = hds.crs if hds.crs is not None else 'EPSG:4326'
                        hr_nodata = hds.nodata
                # Hard sanity check: real bathymetry MUST contain negative ocean depths (< -200m)!
                _fin = hr_arr[np.isfinite(hr_arr)]
                if _fin.size == 0 or (float(_fin.min()) >= -10.0 and float(_fin.max()) <= 255.0):
                    raise ValueError(f"Rejected non-elevation raster {hname} (range=[{float(_fin.min()) if _fin.size else 'NaN'}, {float(_fin.max()) if _fin.size else 'NaN'}])")
                z_hr = np.full(dst_shape, -99999.0, dtype=np.float32)
                reproject(
                    hr_arr, z_hr,
                    src_transform=hr_tr, src_crs=hr_crs, src_nodata=hr_nodata,
                    dst_transform=dst_transform, dst_crs=dst_crs, dst_nodata=-99999.0,
                    resampling=Resampling.bilinear, init_dest_nodata=False,
                )
                # Guard against ERDDAP _FillValue=0.0 outside multibeam coverage
                hr_valid = np.isfinite(z_hr) & (z_hr > -11000.0) & (z_hr < 9000.0) & ~((np.abs(z_hr) < 1e-4) & (np.abs(z_out) > 15.0))
                if hr_valid.any():
                    d_in = distance_transform_edt(hr_valid).astype(np.float32)
                    w_hr = np.clip((d_in - 1.0) / 14.0, 0.0, 1.0)
                    base_ok = (z_out > -11500.0)
                    z_out = np.where(base_ok, z_out * (1.0 - w_hr) + np.where(hr_valid, z_hr, z_out) * w_hr, np.where(hr_valid, z_hr, z_out))
                    print(f"    [HIGH-RES BATHY FUSED] {hname}: covered {hr_valid.mean()*100:.1f}% of grid (z=[{float(z_hr[hr_valid].min()):.0f}m, {float(z_hr[hr_valid].max()):.0f}m])")
            except Exception as _he:
                print(f"    [WARN] High-res bathy source {hname} skipped ({_he}); using ETOPO 2022 base.")

    # 3. Optional USGS 3DEP 10m Land Fusion (razor-sharp island ridges & volcanic craters!)
    if allow_highres and cfg.get('fuse_3dep_land', False) and cfg.get('dem_tiles'):
        try:
            z_3d, v_3d = _stream_3dep_into_grid(lon0, lat0, lon1, lat1, dst_shape, dst_transform, dst_crs, cfg.get('dem_tiles'))
            land_3d = (v_3d > 0) & np.isfinite(z_3d) & (z_3d > 1.0) & (z_out > -180.0)
            if land_3d.any():
                w_3d = np.where(land_3d, np.clip((z_3d - 1.0) / 25.0, 0.0, 1.0), 0.0).astype(np.float32)
                z_out = z_out * (1.0 - w_3d) + np.where(land_3d, z_3d, z_out) * w_3d
                print(f"    [3DEP 10M LAND FUSED] Upgraded {land_3d.mean()*100:.2f}% land pixels (max={float(z_3d[land_3d].max()):.0f}m)")
        except Exception as _e3:
            print(f"    [WARN] Optional 3DEP land fusion skipped ({_e3})")

    valid_mask = (np.isfinite(z_out) & (z_out > -11500.0) & (z_out < 9500.0)).astype(np.uint8)
    return z_out.astype(np.float32), valid_mask

def _refine_inland_dem_ncc_tps(
    img_an: np.ndarray,
    z_init: np.ndarray,
    terrain_mask: np.ndarray,
    cool_water_mask: np.ndarray,
    audit_fn,
    svf_fn,
    max_disp_px: float = 12.0,
    min_det_j_req: float = 0.35,
    min_ncc_gain: float = 0.03,
    allow_warp: bool = True,
) -> dict:
    \"\"\"
    Multi-cue inland geomorphic NCC + Diffeomorphic TPS refinement (det(J) >= min_det_j_req, folded == 0):
      Cue 1: Blue waterbodies / lakes vs 3DEP flat-lake basins
      Cue 2: Engraved contour density vs DEM terrain slope magnitude
      Cue 3: Blue/dark valley drainage vs DEM negative-LoG valley troughs
    Guarded acceptance: keeps exact analytical warp unless NCC improves >= min_ncc_gain & det(J) passes!
    \"\"\"
    H, W = z_init.shape[:2]
    s = 0.25
    sw, sh = max(64, int(round(W * s))), max(64, int(round(H * s)))
    tm_s = (cv2.resize(terrain_mask.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST) > 0)
    if int(tm_s.sum()) < 200:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': 0.0, 'ncc_after': 0.0, 'lake_iou': None, 'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}

    img_s = cv2.resize(img_an, (sw, sh), interpolation=cv2.INTER_AREA)
    gray_s = cv2.cvtColor(img_s, cv2.COLOR_RGB2GRAY).astype(np.float32)
    z_s = cv2.resize(z_init.astype(np.float32), (sw, sh), interpolation=cv2.INTER_LINEAR)
    cw_s = (cv2.resize(cool_water_mask.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST) > 0) & tm_s

    # Cue 2: Contour ink density vs DEM slope magnitude
    edges_s = cv2.Canny(gray_s.astype(np.uint8), 35, 110).astype(np.float32) / 255.0
    scan_slope = cv2.GaussianBlur(edges_s, (0, 0), sigmaX=2.4)
    gy_z, gx_z = np.gradient(z_s)
    dem_slope = cv2.GaussianBlur(np.hypot(gx_z, gy_z).astype(np.float32), (0, 0), sigmaX=2.4)

    # Cue 3: Valley-floor drainage troughs vs dark/blue drainage lines
    dem_valley = np.clip(cv2.GaussianBlur(z_s, (0, 0), sigmaX=4.5) - z_s, 0.0, None)
    scan_dark = np.clip(cv2.GaussianBlur(gray_s, (0, 0), sigmaX=4.5) - gray_s, 0.0, None)

    def _norm01(a, m):
        vals = a[m]
        if vals.size < 20:
            return np.zeros_like(a, dtype=np.float32)
        hi = float(np.percentile(vals, 96))
        lo = float(np.percentile(vals, 4))
        return np.clip((a - lo) / max(1e-5, hi - lo), 0.0, 1.0).astype(np.float32)

    # Cue 1: Flat-lake mask from DEM (very low slope interior basins) vs scan blue lakes
    slope_p25 = float(np.percentile(dem_slope[tm_s], 25)) if tm_s.any() else 1.0
    dem_flat = ((dem_slope <= max(0.25, slope_p25 * 0.12)) & tm_s).astype(np.uint8)
    dem_flat = cv2.morphologyEx(dem_flat, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    # Universal lake-vs-glacier/alluvial guard: true mapped lakes require strong bidirectional agreement
    # (>=15% of colored water lies in flat DEM basins AND >=15% of flat DEM basins are colored water).
    has_lakes = (
        int(cw_s.sum()) > max(80, int(tm_s.sum() * 0.004))
        and int(dem_flat.sum()) > 80
        and float(dem_flat[cw_s].mean()) >= 0.15
        and float(cw_s[dem_flat > 0].mean()) >= 0.15
    )
    lake_iou = None
    if has_lakes:
        li = int(np.logical_and(cw_s, dem_flat > 0).sum())
        lu = int(np.logical_or(cw_s, dem_flat > 0).sum())
        lake_iou = round(float(li / max(1, lu)), 4)

    f_scan = 0.65 * _norm01(scan_slope, tm_s) + 0.35 * _norm01(scan_dark, tm_s)
    f_dem  = 0.65 * _norm01(dem_slope, tm_s) + 0.35 * _norm01(dem_valley, tm_s)
    if has_lakes:
        f_scan = 0.75 * f_scan + 0.25 * cv2.GaussianBlur(cw_s.astype(np.float32), (0, 0), sigmaX=1.5)
        f_dem  = 0.75 * f_dem  + 0.25 * cv2.GaussianBlur(dem_flat.astype(np.float32), (0, 0), sigmaX=1.5)

    def _pearson(a, b, m):
        va, vb = a[m].astype(np.float64), b[m].astype(np.float64)
        va -= va.mean(); vb -= vb.mean()
        den = math.sqrt(float((va * va).sum() * (vb * vb).sum()))
        return float((va * vb).sum() / max(1e-9, den))

    ncc_before = _pearson(f_scan, f_dem, tm_s)
    if not allow_warp:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_before, 4), 'lake_iou': lake_iou,
                'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}

    # Estimate local tie-point shifts on a 6x6 grid inside terrain_mask via normalized cross-correlation
    ys_m, xs_m = np.where(tm_s)
    bx0, bx1 = int(xs_m.min()), int(xs_m.max())
    by0, by1 = int(ys_m.min()), int(ys_m.max())
    rad = max(2, int(round(max_disp_px * s)))
    p_rad = max(24, min(56, int(min(bx1 - bx0, by1 - by0) * 0.08)))
    ties_xy, ties_dxy = [], []
    for gy in np.linspace(by0 + p_rad + rad, max(by0 + p_rad + rad, by1 - p_rad - rad), 6):
        for gx in np.linspace(bx0 + p_rad + rad, max(bx0 + p_rad + rad, bx1 - p_rad - rad), 6):
            cx, cy = int(round(gx)), int(round(gy))
            if cy - p_rad - rad < 0 or cy + p_rad + rad >= sh or cx - p_rad - rad < 0 or cx + p_rad + rad >= sw:
                continue
            if float(tm_s[cy - p_rad:cy + p_rad, cx - p_rad:cx + p_rad].mean()) < 0.75:
                continue
            tpl = f_scan[cy - p_rad:cy + p_rad, cx - p_rad:cx + p_rad]
            if float(tpl.std()) < 0.06:
                continue
            srch = f_dem[cy - p_rad - rad:cy + p_rad + rad, cx - p_rad - rad:cx + p_rad + rad]
            res_cc = cv2.matchTemplate(srch, tpl, cv2.TM_CCOEFF_NORMED)
            _, max_v, _, max_loc = cv2.minMaxLoc(res_cc)
            if max_v >= 0.42:
                dx = float(max_loc[0] - rad)
                dy = float(max_loc[1] - rad)
                if math.hypot(dx, dy) <= float(rad):
                    ties_xy.append([cx, cy])
                    ties_dxy.append([dx, dy])

    if len(ties_xy) < 6:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_before, 4), 'lake_iou': lake_iou,
                'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}

    ties_xy = np.asarray(ties_xy, dtype=np.float64)
    ties_dxy = np.asarray(ties_dxy, dtype=np.float64)
    med = np.median(ties_dxy, axis=0)
    dist_med = np.hypot(ties_dxy[:, 0] - med[0], ties_dxy[:, 1] - med[1])
    mad = max(1.0, float(np.median(dist_med)))
    keep = dist_med <= 2.5 * mad
    if int(keep.sum()) < 5:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_before, 4), 'lake_iou': lake_iou,
                'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}
    ties_xy, ties_dxy = ties_xy[keep], ties_dxy[keep]

    # Fit unit-normalized [-1, 1]^2 Diffeomorphic TPS with automatic smoothing escalation + SVF fallback
    norm_pts = np.stack([(ties_xy[:, 0] / max(1.0, sw - 1)) * 2.0 - 1.0, (ties_xy[:, 1] / max(1.0, sh - 1)) * 2.0 - 1.0], axis=-1)
    gx_n, gy_n = np.meshgrid(np.linspace(-1.0, 1.0, sw), np.linspace(-1.0, 1.0, sh))
    grid_n = np.stack([gx_n.ravel(), gy_n.ravel()], axis=-1)

    best_ux = best_uy = None
    best_jac = {'min_det_j': 0.0, 'folded_pixels': 999999}
    for lam in (0.05, 0.20, 0.60, 1.50, 4.0):
        rbf = RBFInterpolator(norm_pts, ties_dxy, kernel='thin_plate_spline', smoothing=lam)
        pred_d = rbf(grid_n).reshape(sh, sw, 2)
        ux_s = np.clip(pred_d[:, :, 0], -rad, rad).astype(np.float32)
        uy_s = np.clip(pred_d[:, :, 1], -rad, rad).astype(np.float32)
        jac = audit_fn(ux_s, uy_s, tm_s.astype(np.uint8))
        if jac['folded_pixels'] == 0 and jac['min_det_j'] >= min_det_j_req:
            best_ux, best_uy, best_jac = ux_s, uy_s, jac
            break
    if best_ux is None:
        rbf = RBFInterpolator(norm_pts, ties_dxy, kernel='thin_plate_spline', smoothing=2.0)
        pred_d = rbf(grid_n).reshape(sh, sw, 2)
        ux_s, uy_s = svf_fn(np.clip(pred_d[:, :, 0], -rad, rad).astype(np.float32), np.clip(pred_d[:, :, 1], -rad, rad).astype(np.float32))
        jac = audit_fn(ux_s, uy_s, tm_s.astype(np.uint8))
        if jac['folded_pixels'] == 0 and jac['min_det_j'] >= min_det_j_req:
            best_ux, best_uy, best_jac = ux_s, uy_s, jac

    if best_ux is None:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_before, 4), 'lake_iou': lake_iou,
                'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}

    mx_s, my_s = np.meshgrid(np.arange(sw, dtype=np.float32), np.arange(sh, dtype=np.float32))
    f_dem_w = cv2.remap(f_dem, mx_s + best_ux, my_s + best_uy, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    ncc_after = _pearson(f_scan, f_dem_w, tm_s)
    if (ncc_after - ncc_before) < min_ncc_gain:
        return {'z_warped': z_init, 'disp_x': np.zeros((H, W), np.float32), 'disp_y': np.zeros((H, W), np.float32),
                'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_before, 4), 'ncc_candidate': round(ncc_after, 4),
                'lake_iou': lake_iou, 'min_det_j': 1.0, 'folded_pixels': 0, 'accepted': False}

    ux_full = cv2.resize(best_ux, (W, H), interpolation=cv2.INTER_LINEAR) * (float(W) / float(sw))
    uy_full = cv2.resize(best_uy, (W, H), interpolation=cv2.INTER_LINEAR) * (float(H) / float(sh))
    gx_f, gy_f = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
    z_warped = cv2.remap(z_init.astype(np.float32), gx_f + ux_full, gy_f + uy_full, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return {
        'z_warped': z_warped, 'disp_x': ux_full, 'disp_y': uy_full,
        'ncc_before': round(ncc_before, 4), 'ncc_after': round(ncc_after, 4), 'lake_iou': lake_iou,
        'min_det_j': round(float(best_jac['min_det_j']), 4), 'folded_pixels': int(best_jac['folded_pixels']), 'accepted': True,
    }

def _run_stage4_inland_mode_b(cfg: dict, work: Path, drive_out: Path, meta: dict, img_an: np.ndarray, uve_mod) -> bool:
    \"\"\"
    Mode B (Inland / US National Parks) Registration & 3DEP DEM Pipeline:
      - Path B1 (`geotiff_direct`): Exact NAD83 3DEP -> native NAD27 HTMC GeoTIFF reprojection + optional guarded NCC TPS
      - Path B2 (`neatline_polyconic`): 4-corner neatline quad -> analytical NAD27 Polyconic homography -> 3-cue inland NCC TPS
    \"\"\"
    eid = cfg['edition_id']
    AW, AH = meta['analysis_w'], meta['analysis_h']
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box_an']
    pb_w, pb_h = max(1, pb_x1 - pb_x0), max(1, pb_y1 - pb_y0)

    img_plate = img_an[pb_y0:pb_y1, pb_x0:pb_x1]
    ph, pw = img_plate.shape[:2]
    _solve_scale = 3200.0 / float(max(ph, pw))
    _sw_s, _sh_s = int(round(pw * _solve_scale)), int(round(ph * _solve_scale))
    _inv_s = 1.0 / _solve_scale
    img_plate_3200 = np.asarray(Image.fromarray(img_plate).resize((_sw_s, _sh_s), Image.Resampling.LANCZOS), dtype=np.uint8)

    def _resize_mask(m: np.ndarray) -> np.ndarray:
        return cv2.resize((m > 0).astype(np.uint8), (pw, ph), interpolation=cv2.INTER_NEAREST)

    def _embed(arr: np.ndarray, fill_val=0) -> np.ndarray:
        out = np.full((AH, AW) + arr.shape[2:], fill_val, dtype=arr.dtype)
        out[pb_y0:pb_y1, pb_x0:pb_x1] = arr
        return out

    _an_gray_f = cv2.cvtColor(img_an, cv2.COLOR_RGB2GRAY).astype(np.float32)
    _an_p_gray = float(np.dot(meta.get('paper_rgb', [240, 232, 214]), [0.299, 0.587, 0.114]))

    def _shift_xywh(boxes, refine_hairline: bool = False):
        shifted = [[int(round(b[0] * _inv_s)) + int(pb_x0), int(round(b[1] * _inv_s)) + int(pb_y0),
                    max(1, int(round(b[2] * _inv_s))), max(1, int(round(b[3] * _inv_s)))] for b in (boxes or [])]
        if refine_hairline and hasattr(uve_mod, 'tighten_box_to_dark_hairline'):
            refined = [uve_mod.tighten_box_to_dark_hairline(img_an, _an_p_gray, tuple(sb)) for sb in shifted]
            if hasattr(uve_mod, 'regularize_legend_column_rails'):
                refined = uve_mod.regularize_legend_column_rails(img_an, refined, p_gray=_an_p_gray)
            return [list(sb) for sb in refined]
        return shifted

    def _shift_sections(secs):
        out = []
        for s in (secs or []):
            s2 = dict(s)
            if 'bbox' in s2 and len(s2['bbox']) == 4:
                bx, by, bw, bh = s2['bbox']
                s2['bbox'] = [int(round(bx * _inv_s)) + int(pb_x0), int(round(by * _inv_s)) + int(pb_y0),
                              max(1, int(round(bw * _inv_s))), max(1, int(round(bh * _inv_s)))]
            out.append(s2)
        return out

    _ml_hints = None
    if cfg.get('use_carto_ml_hints', False):
        _ml_cfg = cfg.get('carto_ml_weights_path')
        _ml_v3 = DRIVE_ROOT / 'models' / 'carto_seg_v3' / 'best.onnx'
        _ml_v1 = DRIVE_ROOT / 'models' / 'carto_seg_v1' / 'best.onnx'
        _ml_weights = Path(_ml_cfg) if _ml_cfg else (_ml_v3 if _ml_v3.exists() else _ml_v1)
        if _ml_weights.exists():
            try:
                from train_cartographic_segmenter_l4 import run_dual_scale_inference
                _ml_hints = run_dual_scale_inference(str(_ml_weights), img_plate_3200)['ml_hints']
            except Exception as _ml_e:
                print(f"  [MODE B ML Hints skipped]: {_ml_e}")

    # Call `solve_inland_plate(...)` from universal_vintage_extractor (with clean defensive fallback!)
    if hasattr(uve_mod, 'solve_inland_plate'):
        _in_res = uve_mod.solve_inland_plate(
            img_plate_3200,
            dem_mask_mode=cfg.get('dem_mask_mode', 'auto'),
            ml_hints=_ml_hints,
        )
    else:
        _flds = uve_mod.estimate_paper_and_fields(img_plate_3200)
        _neat = uve_mod.detect_main_neatline(img_plate_3200, _flds)
        _bx = _neat['box']
        _tm = np.zeros((_sh_s, _sw_s), dtype=np.uint8)
        _tm[_bx[1]:_bx[3], _bx[0]:_bx[2]] = 1
        _ins = uve_mod.detect_detail_insets(img_plate_3200, _bx, _flds, island_mask=_tm)
        _cs = uve_mod.extract_all_cross_sections(img_plate_3200, neatline=_bx, fields=_flds, detail_insets=_ins['boxes'], island_mask=_tm, cool_water_mask=np.zeros_like(_tm))
        _tls = uve_mod.detect_legend_tiles_universal(img_plate_3200, neatline=_bx, fields=_flds, island_mask=_tm, cool_water_mask=np.zeros_like(_tm), inset_mask=_ins['inset_mask'], locator_mask=_ins['locator_mask'], cross_section_mask=_cs['cross_section_mask'], bottom_strip_y0=_cs['strip_y0'])
        _in_res = {'neatline': _neat, 'terrain': {'terrain_mask': _tm, 'cool_water_mask': np.zeros_like(_tm), 'dem_mask_mode': 'neatline_plinth', 'neatline_fill_frac': 1.0}, 'insets': _ins, 'tiles': _tls, 'cross_sections': _cs}

    _neat = _in_res['neatline']
    pnx0, pny0, pnx1, pny1 = _neat['box']
    nx0 = int(round(pnx0 * _inv_s)) + int(pb_x0)
    ny0 = int(round(pny0 * _inv_s)) + int(pb_y0)
    nx1 = int(round(pnx1 * _inv_s)) + int(pb_x0)
    ny1 = int(round(pny1 * _inv_s)) + int(pb_y0)
    _raw_quad = _neat.get('quad')
    if _raw_quad is not None and len(_raw_quad) == 4:
        neat_quad_an = np.array([[float(pt[0]) * _inv_s + float(pb_x0), float(pt[1]) * _inv_s + float(pb_y0)] for pt in _raw_quad], dtype=np.float32)
    else:
        neat_quad_an = np.array([[nx0, ny0], [nx1, ny0], [nx1, ny1], [nx0, ny1]], dtype=np.float32)

    _terr = _in_res.get('terrain') or _in_res.get('land') or {}
    _tm_3200 = _terr.get('terrain_mask')
    if _tm_3200 is None:
        _tm_3200 = np.zeros((_sh_s, _sw_s), dtype=np.uint8)
        _tm_3200[pny0:pny1, pnx0:pnx1] = 1
    _cw_3200 = _terr.get('cool_water_mask')
    if _cw_3200 is None:
        _cw_3200 = np.zeros((_sh_s, _sw_s), dtype=np.uint8)
    terrain_mask_an = _embed(_resize_mask(_tm_3200), 0)
    cool_water_an = _embed(_resize_mask(_cw_3200), 0)
    dem_mask_mode = str(_terr.get('dem_mask_mode', cfg.get('dem_mask_mode', 'neatline_plinth')))
    if dem_mask_mode == 'auto':
        dem_mask_mode = 'neatline_plinth'
    # Helper converting untrimmed raw scan normalized coordinates [0..1] -> exact analysis pixels (invariant to trim!)
    _raw_w, _raw_h = meta.get('raw_wh', [AW, AH])
    _tx0_r, _ty0_r, _tx1_r, _ty1_r = meta.get('trim_box_raw', [0, 0, _raw_w, _raw_h])
    _tw_r, _th_r = max(1.0, float(_tx1_r - _tx0_r)), max(1.0, float(_ty1_r - _ty0_r))
    def _raw_norm_to_an(u_raw: float, v_raw: float) -> tuple:
        u_p = (float(u_raw) * float(_raw_w) - float(_tx0_r)) / _tw_r
        v_p = (float(v_raw) * float(_raw_h) - float(_ty0_r)) / _th_r
        return (float(pb_x0) + u_p * float(pb_w), float(pb_y0) + v_p * float(pb_h))

    # Optional catalog exact graticule corners `[TL, TR, BR, BL]` in either raw-scan `[0..1]` or trimmed-plate `[0..1]` coords
    _gq_raw = cfg.get('graticule_quad_raw_norm')
    _gq_norm = cfg.get('graticule_quad_plate_norm')
    if _gq_raw and len(_gq_raw) == 4:
        neat_quad_an = np.array([list(_raw_norm_to_an(pt[0], pt[1])) for pt in _gq_raw], dtype=np.float32)
        nx0 = int(round(float(neat_quad_an[:, 0].min())))
        ny0 = int(round(float(neat_quad_an[:, 1].min())))
        nx1 = int(round(float(neat_quad_an[:, 0].max())))
        ny1 = int(round(float(neat_quad_an[:, 1].max())))
        _gq_clip = np.zeros((AH, AW), dtype=np.uint8)
        cv2.fillPoly(_gq_clip, [np.round(neat_quad_an).astype(np.int32).reshape(-1, 1, 2)], 1)
        terrain_mask_an = _gq_clip.copy()
    elif _gq_norm and len(_gq_norm) == 4:
        neat_quad_an = np.array([
            [float(pb_x0) + float(pt[0]) * float(pb_w), float(pb_y0) + float(pt[1]) * float(pb_h)]
            for pt in _gq_norm
        ], dtype=np.float32)
        nx0 = int(round(float(neat_quad_an[:, 0].min())))
        ny0 = int(round(float(neat_quad_an[:, 1].min())))
        nx1 = int(round(float(neat_quad_an[:, 0].max())))
        ny1 = int(round(float(neat_quad_an[:, 1].max())))
        _gq_clip = np.zeros((AH, AW), dtype=np.uint8)
        cv2.fillPoly(_gq_clip, [np.round(neat_quad_an).astype(np.int32).reshape(-1, 1, 2)], 1)
        terrain_mask_an = (terrain_mask_an & _gq_clip).astype(np.uint8)
    # Clamp sub-pixel neatline_plinth mask directly at native analysis resolution when no break-out lobes exist
    # (prevents _inv_s nearest-neighbor resize from leaking 1px hills into converged Polyconic cream gutters!)
    if dem_mask_mode == 'neatline_plinth':
        _raw_q_poly = np.zeros((AH, AW), dtype=np.uint8)
        cv2.fillPoly(_raw_q_poly, [np.round(neat_quad_an).astype(np.int32).reshape(-1, 1, 2)], 1)
        if cfg.get('clamp_terrain_to_neatline', False) or (float((terrain_mask_an & (~_raw_q_poly)).sum()) / float(max(1, int(_raw_q_poly.sum())))) < 0.003:
            terrain_mask_an = _raw_q_poly.copy()
    # On plates with bottom cross-sections (e.g. Glacier 1959) or explicit neatline clamping, guarantee terrain_mask
    # NEVER spills past the bottom/outer paper margin into cross-sections or margin paper folds!
    if cfg.get('clamp_terrain_to_neatline', False) or cfg.get('has_bottom_cross_section', False):
        _neat_clip = np.zeros((AH, AW), dtype=np.uint8)
        cv2.fillPoly(_neat_clip, [np.round(neat_quad_an).astype(np.int32).reshape(-1, 1, 2)], 1)
        terrain_mask_an = (terrain_mask_an & _neat_clip).astype(np.uint8)

    # Select Path B1 (GeoTIFF Direct) vs Path B2 (Analytical NAD27 Polyconic Homography)
    req_method = cfg.get('inland_method', 'auto')
    use_geotiff = (req_method == 'geotiff_direct') or (req_method == 'auto' and bool(meta.get('has_georef', False)))
    inland_method = 'geotiff_direct' if use_geotiff else 'neatline_polyconic'
    print(f"  [MODE B INLAND] method={inland_method} | dem_mask_mode={dem_mask_mode} | neatline_an=[{nx0},{ny0},{nx1},{ny1}]")

    # Resolve canonical `neatline_bounds_deg` + explicit datum (NEVER silently treat `neatline_bounds_wgs84` as NAD27!)
    if cfg.get('neatline_bounds_deg') is not None:
        bounds_deg = cfg['neatline_bounds_deg']
        default_datum = 'NAD27'
    elif cfg.get('neatline_bounds_wgs84') is not None:
        bounds_deg = cfg['neatline_bounds_wgs84']
        default_datum = 'WGS84'
    else:
        bounds_deg = None
        default_datum = 'NAD27'
    neatline_datum = str(cfg.get('neatline_datum') or default_datum).upper()
    datum_epsg = cfg.get('neatline_datum_epsg') or ('EPSG:4267' if neatline_datum == 'NAD27' else 'EPSG:4326')

    is_topo_bathy = (str(cfg.get('elevation_source', '3dep')).lower() == 'topo_bathy')
    min_valid_elev = -11500.0 if is_topo_bathy else -500.0

    if use_geotiff:
        assert meta.get('src_crs_wkt') and meta.get('src_transform'), f"Path B1 geotiff_direct requires GeoTIFF CRS/transform in sheet_meta.json for {eid}!"
        src_crs = CRS.from_wkt(meta['src_crs_wkt'])
        T_raw = Affine(*meta['src_transform'])
        tx0, ty0, tx1, ty1 = meta.get('trim_box_raw', [0, 0, meta['raw_wh'][0], meta['raw_wh'][1]])
        tw_r, th_r = max(1, tx1 - tx0), max(1, ty1 - ty0)
        # Exact analysis-pixel -> raw-GeoTIFF-pixel -> native CRS (preserving NAD27!)
        T_an = T_raw * Affine.translation(tx0, ty0) * Affine.scale(float(tw_r) / float(pb_w), float(th_r) / float(pb_h)) * Affine.translation(-pb_x0, -pb_y0)

        T_to_4269 = Transformer.from_crs(src_crs, 'EPSG:4269', always_xy=True)
        corners_crs = [T_an * (pb_x0, pb_y0), T_an * (pb_x1, pb_y0), T_an * (pb_x1, pb_y1), T_an * (pb_x0, pb_y1)]
        lons, lats = T_to_4269.transform([c[0] for c in corners_crs], [c[1] for c in corners_crs])
        lon0, lon1, lat0, lat1 = float(min(lons)), float(max(lons)), float(min(lats)), float(max(lats))

        if is_topo_bathy:
            z_init_raw, valid_dem_an = _stream_topo_bathy_into_grid(lon0, lat0, lon1, lat1, (AH, AW), T_an, src_crs, cfg)
        else:
            z_init_raw, valid_dem_an = _stream_3dep_into_grid(lon0, lat0, lon1, lat1, (AH, AW), T_an, src_crs, cfg.get('dem_tiles'))

        # On Path B1 GeoTIFFs, keep solve_inland_plate's exact pixel-detected printed neatline by default (avoids
        # pre-1927 graticule offset shifts like Bright Angel 1903's printed 420ft S / 350ft W datum shift!).
        # Only intersect with geographic neatline quad if explicitly requested via `clip_to_geo_bounds: true`.
        if cfg.get('clip_to_geo_bounds', False) and bounds_deg is not None and len(bounds_deg) == 4:
            lw, ls, le, ln = [float(v) for v in bounds_deg]
            T_geo = Transformer.from_crs(datum_epsg, src_crs, always_xy=True)
            edge_ll = (
                [(x, ln) for x in np.linspace(lw, le, 32)]
                + [(le, y) for y in np.linspace(ln, ls, 32)]
                + [(x, ls) for x in np.linspace(le, lw, 32)]
                + [(lw, y) for y in np.linspace(ls, ln, 32)]
            )
            ex, ey = T_geo.transform([p[0] for p in edge_ll], [p[1] for p in edge_ll])
            inv_T = ~T_an
            poly_px = np.array([inv_T * (x, y) for x, y in zip(ex, ey)], dtype=np.int32)
            geo_m = np.zeros((AH, AW), dtype=np.uint8)
            cv2.fillPoly(geo_m, [poly_px], 1)
            gi = int(np.logical_and(geo_m > 0, terrain_mask_an > 0).sum())
            gu = int(np.logical_or(geo_m > 0, terrain_mask_an > 0).sum())
            if gu > 0 and (gi / float(gu)) >= 0.70:
                terrain_mask_an = (geo_m & terrain_mask_an).astype(np.uint8) if dem_mask_mode == 'contour_envelope' else geo_m

        # Exact metric meters-per-pixel at plate center via WGS84 geodesic (immune to feet/degree CRSs!)
        c0_ll = T_to_4269.transform(*(T_an * (AW * 0.5, AH * 0.5)))
        c1_ll = T_to_4269.transform(*(T_an * (AW * 0.5 + 100.0, AH * 0.5)))
        dlat_m = (c1_ll[1] - c0_ll[1]) * 111320.0
        dlon_m = (c1_ll[0] - c0_ll[0]) * 111320.0 * math.cos(math.radians(c0_ll[1]))
        m_per_an_px = math.hypot(dlon_m, dlat_m) / 100.0
        max_d_ref, min_j_ref, min_gain_ref = 10.0, 0.40, 0.03
    else:
        assert bounds_deg is not None and len(bounds_deg) == 4, (
            f"Path B2 neatline_polyconic requires `neatline_bounds_deg: [lon_W, lat_S, lon_E, lat_N]` for {eid}!"
        )
        lw, ls, le, ln = [float(v) for v in bounds_deg]
        proj_datum = 'NAD27' if neatline_datum == 'NAD27' else 'WGS84'
        proj4 = cfg.get('inland_proj4') or f"+proj=poly +lat_0={(ls + ln) * 0.5:.6f} +lon_0={(lw + le) * 0.5:.6f} +datum={proj_datum} +units=m +no_defs"
        inland_crs = CRS.from_string(proj4)
        T_ll_to_p = Transformer.from_crs(datum_epsg, inland_crs, always_xy=True)
        T_p_to_4269 = Transformer.from_crs(inland_crs, 'EPSG:4269', always_xy=True)

        # Project 4 neatline corners [TL, TR, BR, BL] into projected meters using explicit datum
        poly_corners = [T_ll_to_p.transform(lw, ln), T_ll_to_p.transform(le, ln), T_ll_to_p.transform(le, ls), T_ll_to_p.transform(lw, ls)]
        pxs = [c[0] for c in poly_corners]
        pys = [c[1] for c in poly_corners]
        span_x, span_y = max(pxs) - min(pxs), max(pys) - min(pys)
        # Pad 12% around neatline so continuous contour break-outs & curved LCC parallels get full real DEM!
        pminx, pmaxx = min(pxs) - span_x * 0.12, max(pxs) + span_x * 0.12
        pminy, pmaxy = min(pys) - span_y * 0.12, max(pys) + span_y * 0.12
        dem_w = min(3600, max(1600, int(round((pmaxx - pminx) / 12.0))))
        dem_h = max(64, int(round(dem_w * (pmaxy - pminy) / max(1.0, pmaxx - pminx))))
        dem_tr = from_bounds(pminx, pminy, pmaxx, pmaxy, dem_w, dem_h)

        lon0, lat0, lon1, lat1 = T_p_to_4269.transform_bounds(pminx, pminy, pmaxx, pmaxy)
        if is_topo_bathy:
            z_poly, valid_poly = _stream_topo_bathy_into_grid(lon0, lat0, lon1, lat1, (dem_h, dem_w), dem_tr, inland_crs, cfg)
        else:
            z_poly, valid_poly = _stream_3dep_into_grid(lon0, lat0, lon1, lat1, (dem_h, dem_w), dem_tr, inland_crs, cfg.get('dem_tiles'))

        inv_dem_tr = ~dem_tr
        src_pts = np.array([inv_dem_tr * (cx, cy) for cx, cy in poly_corners], dtype=np.float32)
        H_dem_to_an = cv2.getPerspectiveTransform(src_pts, neat_quad_an.astype(np.float32))
        z_init_raw = cv2.warpPerspective(z_poly, H_dem_to_an, (AW, AH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=-99999.0)
        valid_dem_an = (cv2.warpPerspective(valid_poly.astype(np.uint8), H_dem_to_an, (AW, AH), flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0) > 0).astype(np.uint8)
        valid_dem_an &= (np.isfinite(z_init_raw) & (z_init_raw > min_valid_elev)).astype(np.uint8)

        # Optional exact curved LCC neatline mask (follows curved parallels 22°30'N & 18°30'N to <1px!)
        if cfg.get('lcc_curved_neatline', False):
            edge_ll = (
                [(x, ln) for x in np.linspace(lw, le, 64)]
                + [(le, y) for y in np.linspace(ln, ls, 48)]
                + [(x, ls) for x in np.linspace(le, lw, 64)]
                + [(lw, y) for y in np.linspace(ls, ln, 48)]
            )
            ex, ey = T_ll_to_p.transform([p[0] for p in edge_ll], [p[1] for p in edge_ll])
            dem_ring = np.array([inv_dem_tr * (x, y) for x, y in zip(ex, ey)], dtype=np.float32).reshape(-1, 1, 2)
            an_ring = cv2.perspectiveTransform(dem_ring, H_dem_to_an).reshape(-1, 2)
            curved_m = np.zeros((AH, AW), dtype=np.uint8)
            cv2.fillPoly(curved_m, [np.round(an_ring).astype(np.int32).reshape(-1, 1, 2)], 1)
            curved_m = cv2.dilate(curved_m, np.ones((3, 3), np.uint8))
            terrain_mask_an = curved_m
            print(f"  [LCC CURVED NEATLINE] Built exact curved graticule boundary mask ({int(curved_m.sum())} px)")

        top_m = math.hypot(poly_corners[1][0] - poly_corners[0][0], poly_corners[1][1] - poly_corners[0][1])
        top_px = math.hypot(float(neat_quad_an[1][0] - neat_quad_an[0][0]), float(neat_quad_an[1][1] - neat_quad_an[0][1]))
        m_per_an_px = top_m / max(1.0, top_px)
        max_d_ref, min_j_ref, min_gain_ref = 15.0, 0.35, 0.02

    # Optional Bathymetric / Topographic Framed Insets (e.g. 1971 IMW Hawaii 1:10,000,000 NWHI Inset!)
    # Punches each inset's outer white-collar frame cleanly out of main terrain_mask_an so main ocean stops at the frame,
    # and warps real ETOPO 2022 bathymetry+topography inside the inset's inner map using its own LCC projection!
    inset_bathy_z_an = np.zeros((AH, AW), dtype=np.float32)
    inset_bathy_mask_an = np.zeros((AH, AW), dtype=np.uint8)
    inset_outer_mask_an = np.zeros((AH, AW), dtype=np.uint8)
    inset_title_flat_an = np.zeros((AH, AW), dtype=np.uint8)
    bathy_insets_cfg = cfg.get('bathymetric_insets') or []
    for _bi_idx, _bi in enumerate(bathy_insets_cfg):
        _out_q = np.array([list(_raw_norm_to_an(p[0], p[1])) for p in _bi['outer_frame_raw_norm']], dtype=np.float32)
        _in_q  = np.array([list(_raw_norm_to_an(p[0], p[1])) for p in _bi['inner_map_raw_norm']], dtype=np.float32)
        _m_out = np.zeros((AH, AW), dtype=np.uint8)
        _m_in  = np.zeros((AH, AW), dtype=np.uint8)
        cv2.fillPoly(_m_out, [np.round(_out_q).astype(np.int32).reshape(-1, 1, 2)], 1)
        cv2.fillPoly(_m_in,  [np.round(_in_q).astype(np.int32).reshape(-1, 1, 2)], 1)
        inset_outer_mask_an |= _m_out
        inset_bathy_mask_an |= _m_in
        terrain_mask_an[_m_out > 0] = 0

        for _tb in (_bi.get('title_flat_boxes_raw_norm') or []):
            _tx0, _ty0 = _raw_norm_to_an(_tb[0], _tb[1])
            _tx1, _ty1 = _raw_norm_to_an(_tb[2], _tb[3])
            inset_title_flat_an[max(0, int(round(_ty0))):min(AH, int(round(_ty1))), max(0, int(round(_tx0))):min(AW, int(round(_tx1)))] = 1

        _icrs = CRS.from_string(_bi['proj4'])
        _i_datum = _bi.get('datum_epsg') or datum_epsg
        _T_ill = Transformer.from_crs(_i_datum, _icrs, always_xy=True)
        _T_i4269 = Transformer.from_crs(_icrs, 'EPSG:4326', always_xy=True)
        _cps = _bi['control_points_raw_norm']
        _src_m = np.array([_T_ill.transform(float(c[0]), float(c[1])) for c in _cps], dtype=np.float64)
        _dst_an = np.array([list(_raw_norm_to_an(c[2], c[3])) for c in _cps], dtype=np.float64)
        _M_aff, _ = cv2.estimateAffine2D(_src_m, _dst_an, method=cv2.LMEDS)
        if _M_aff is None:
            _M_aff, _ = cv2.estimateAffine2D(_src_m, _dst_an, method=cv2.RANSAC)
        _M_inv = cv2.invertAffineTransform(_M_aff)
        _in_m_corners = np.array([_M_inv @ np.array([pt[0], pt[1], 1.0]) for pt in _in_q], dtype=np.float64)
        _imnx, _imxx = float(_in_m_corners[:, 0].min()), float(_in_m_corners[:, 0].max())
        _imny, _imxy = float(_in_m_corners[:, 1].min()), float(_in_m_corners[:, 1].max())
        _ispx, _ispy = _imxx - _imnx, _imxy - _imny
        _imnx -= _ispx * 0.08; _imxx += _ispx * 0.08
        _imny -= _ispy * 0.08; _imxy += _ispy * 0.08
        _iw = 2200
        _ih = max(64, int(round(_iw * (_imxy - _imny) / max(1.0, _imxx - _imnx))))
        _itr = from_bounds(_imnx, _imny, _imxx, _imxy, _iw, _ih)
        _ilon0, _ilat0, _ilon1, _ilat1 = _T_i4269.transform_bounds(_imnx, _imny, _imxx, _imxy)
        # Note: if inset crosses 180 deg antimeridian, ensure lon0 extends west of -180 to trigger E165 wrap!
        if _ilon0 > 0 and _ilon1 > 0:
            pass
        elif _ilon1 > 100.0 and _ilon0 < -100.0:
            _ilon0, _ilon1 = -183.0, -149.0
        else:
            _ilon0 = min(_ilon0, float(_bi.get('bounds_lon_hint', [-182.0, -150.0])[0]))
            _ilon1 = max(_ilon1, float(_bi.get('bounds_lon_hint', [-182.0, -150.0])[1]))
        _iz_grid, _iv_grid = _stream_topo_bathy_into_grid(_ilon0, _ilat0, _ilon1, _ilat1, (_ih, _iw), _itr, _icrs, cfg, allow_highres=False)
        # Map inset grid pixel -> inset LCC meters -> analysis pixel
        _T_px_to_m = np.array([[_itr.a, _itr.b, _itr.c], [_itr.d, _itr.e, _itr.f], [0.0, 0.0, 1.0]], dtype=np.float64)
        _M_aff3 = np.vstack([_M_aff, [0.0, 0.0, 1.0]])
        _M_grid_to_an = (_M_aff3 @ _T_px_to_m)[:2, :]
        _iz_an = cv2.warpAffine(_iz_grid, _M_grid_to_an, (AW, AH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        _iz_an = gaussian_filter(_iz_an.astype(np.float32), sigma=0.35)
        inset_bathy_z_an = np.where(_m_in > 0, _iz_an, inset_bathy_z_an).astype(np.float32)
        _iv_in = _iz_an[_m_in > 0]
        print(f"  [BATHY INSET #{_bi_idx+1}] {_bi.get('name','Inset')}: {int(_m_in.sum())} px | z=[{float(_iv_in.min()):.0f}m, {float(_iv_in.max()):.0f}m]")
    if bathy_insets_cfg:
        np.save(work / 'inset_bathy_z_an.npy', inset_bathy_z_an.astype(np.float32))
        np.save(work / 'inset_bathy_mask_an.npy', inset_bathy_mask_an.astype(np.uint8))
        np.save(work / 'inset_outer_mask_an.npy', inset_outer_mask_an.astype(np.uint8))
        np.save(work / 'inset_title_flat_an.npy', inset_title_flat_an.astype(np.uint8))

    # FAIL-CLOSED DEM COVERAGE CHECK: NEVER silently fill failed DEM tiles with 0.0m!
    min_cov_gate = float(cfg.get('min_dem_coverage', 0.98))
    tm_bool = (terrain_mask_an > 0)
    valid_src_mask = (valid_dem_an > 0) & np.isfinite(z_init_raw) & (z_init_raw > min_valid_elev)
    valid_in_terrain = tm_bool & valid_src_mask
    valid_dem_frac = float(valid_in_terrain.sum() / max(1, int(tm_bool.sum())))
    if valid_dem_frac < min_cov_gate:
        print(f"  [ERROR — FAIL CLOSED] DEM coverage inside terrain_mask = {valid_dem_frac*100:.2f}% (< {min_cov_gate*100:.1f}% required)! Check DEM tiles/network!")

    # Nearest-neighbor edge extrusion for tiny border nodata strips (e.g. Glacier's <3.2% Canadian strip north of 49°00'):
    # Extends real mountain ridge heights seamlessly across international borders instead of dropping to a cliff!
    if valid_src_mask.any() and not valid_src_mask.all():
        _nn_idx = distance_transform_edt(~valid_src_mask, return_distances=False, return_indices=True)
        z_init = z_init_raw[_nn_idx[0], _nn_idx[1]].astype(np.float32)
    else:
        z_init = np.where(valid_src_mask, z_init_raw, 0.0).astype(np.float32)

    # Always compute slope/contour NCC sanity score (even on GeoTIFFs / when TPS warp disabled!)
    ref = _refine_inland_dem_ncc_tps(
        img_an, z_init, terrain_mask_an, cool_water_an,
        uve_mod.audit_deformation_jacobian, uve_mod.svf_exponential_map,
        max_disp_px=max_d_ref, min_det_j_req=min_j_ref, min_ncc_gain=min_gain_ref,
        allow_warp=bool(cfg.get('enable_inland_tps_refine', True)) and (valid_dem_frac >= min_cov_gate),
    )

    z_smooth = gaussian_filter(ref['z_warped'].astype(np.float32), sigma=0.45)
    t_vals = z_smooth[valid_in_terrain] if valid_in_terrain.any() else z_smooth[tm_bool]
    if cfg.get('sea_level_zero', False):
        z_floor_m = 0.0
        z_min_m = float(t_vals.min()) if t_vals.size > 0 else -5000.0
        z_max_m = float(t_vals.max()) if t_vals.size > 0 else 4000.0
        z_max_rel_m = max(0.0, z_max_m - z_min_m)
        z_an = np.where(tm_bool, z_smooth, 0.0).astype(np.float32)
    else:
        # Exact p0.2 floor WITHOUT max(0.0, ...) clamp (handles sub-sea-level basins & deep canyon river floors cleanly!)
        z_floor_m = float(np.percentile(t_vals, 0.2)) if t_vals.size > 100 else 0.0
        z_min_m = z_floor_m
        z_max_m = float(t_vals.max()) if t_vals.size > 0 else 0.0
        z_max_rel_m = max(0.0, z_max_m - z_floor_m)
        # T2-2: Fill outside tm_bool with z_floor_m (NEVER 0.0m!) so Stage 7 bilinear resize never drags high-elev rims down or creates sub-sea-level walls!
        z_an = np.where(tm_bool, z_smooth, z_floor_m).astype(np.float32)

    sheet_width_km = (m_per_an_px * AW) / 1000.0
    sheet_height_km = (m_per_an_px * AH) / 1000.0
    min_det_j = float(ref['min_det_j'])
    folded_px = int(ref['folded_pixels'])
    diffeo_ok = (folded_px == 0 and min_det_j >= 0.35)

    # Save exact outputs expected by Stage 5 & Stage 7 (100% unified schema!)
    np.save(work / 'island_dem_analysis.npy', z_an.astype(np.float32))
    np.save(work / 'island_mask_analysis.npy', terrain_mask_an.astype(np.uint8))
    np.save(work / 'tps_disp_x.npy', ref['disp_x'].astype(np.float32))
    np.save(work / 'tps_disp_y.npy', ref['disp_y'].astype(np.float32))
    np.save(work / 'universal_tiles_mask.npy', _embed(_resize_mask(_in_res['tiles']['tiles_mask']), 0))
    np.save(work / 'universal_inset_mask.npy', _embed(_resize_mask(_in_res['insets']['inset_mask']), 0))
    _bot_xs = _in_res['cross_sections'].get('bottom_mask')
    if _bot_xs is None:
        _bot_xs = _in_res['cross_sections']['cross_section_mask']
    np.save(work / 'universal_cross_section_mask.npy', _embed(_resize_mask(_bot_xs), 0))
    _mini_xs = _in_res['cross_sections'].get('mini_mask', np.zeros((_sh_s, _sw_s), dtype=np.uint8))
    np.save(work / 'universal_mini_cross_section_mask.npy', _embed(_resize_mask(_mini_xs), 0))

    def _shift_polys(polys):
        return [[[int(round(pt[0] * _inv_s)) + int(pb_x0), int(round(pt[1] * _inv_s)) + int(pb_y0)] for pt in poly] for poly in (polys or [])]

    _neat_shifted = dict(_neat)
    _neat_shifted['box'] = [nx0, ny0, nx1, ny1]
    _neat_shifted['quad'] = neat_quad_an.tolist()
    (work / 'universal_extraction.json').write_text(json.dumps({
        'mode': 'inland',
        'inland_method': inland_method,
        'dem_mask_mode': dem_mask_mode,
        'neatline': _neat_shifted,
        'insets_boxes': _shift_xywh(_in_res['insets']['boxes']),
        'insets_polygons': _shift_polys(_in_res['insets'].get('polygons', [])),
        'margin_insets_boxes': _shift_xywh(_in_res['insets'].get('margin_boxes', [])),
        'symbol_tiles': _shift_xywh(_in_res['tiles']['symbol_tiles'], refine_hairline=True),
        'rock_swatches': _shift_xywh(_in_res['tiles']['rock_swatches'], refine_hairline=True),
        'cross_sections': _shift_sections(_in_res['cross_sections'].get('all_sections', [])),
        'mini_sections': _shift_sections(_in_res['cross_sections'].get('mini_sections', [])),
    }, indent=2))

    ncc_eff = float(ref['ncc_after']) if ref['accepted'] else float(ref['ncc_before'])
    # Persist Mode B elevation & registration telemetry to BOTH dem_meta.json and sheet_meta.json
    dem_meta = {
        'registration_mode': 'inland',
        'inland_method': inland_method,
        'dem_mask_mode': dem_mask_mode,
        'neatline_datum': neatline_datum,
        'neatline_datum_epsg': datum_epsg,
        'valid_dem_frac': round(valid_dem_frac, 5),
        'z_floor_m': round(z_floor_m, 2),
        'z_max_m': round(z_max_m, 2),
        'z_max_rel_m': round(z_max_rel_m, 2),
        'neatline_quad_an': neat_quad_an.tolist(),
        'ncc_before': ref['ncc_before'],
        'ncc_after': ref['ncc_after'],
        'slope_contour_ncc': round(ncc_eff, 4),
        'tps_accepted': bool(ref['accepted']),
        'lake_iou': ref['lake_iou'],
    }
    (work / 'dem_meta.json').write_text(json.dumps(dem_meta, indent=2))
    meta.update({
        'z_floor_m': dem_meta['z_floor_m'],
        'dem_mask_mode': dem_mask_mode,
        'inland_method': inland_method,
        'valid_dem_frac': dem_meta['valid_dem_frac'],
    })
    (work / 'sheet_meta.json').write_text(json.dumps(meta, indent=2))

    # Render Mode B qa_01_registration_check.jpg: 200m cyan DEM contours (or topo-bathy shoreline+land+bathy contours!) + magenta neatline quad
    qa_reg = img_an.astype(np.float32).copy()
    tm_b = (terrain_mask_an > 0)
    if is_topo_bathy:
        qa_reg[tm_b] = qa_reg[tm_b] * 0.90 + np.array([45.0, 210.0, 110.0], dtype=np.float32) * 0.10
        qa_u8 = np.clip(qa_reg, 0, 255).astype(np.uint8)
        # 500m cyan land contours + 1000m gold bathymetric contours + bright magenta 0m shoreline!
        c_land = np.where(tm_b & (z_an > 0.0), np.floor(z_an / 500.0).astype(np.int32), -999)
        e_land = ((c_land != np.roll(c_land, 1, axis=0)) | (c_land != np.roll(c_land, 1, axis=1))) & tm_b & (z_an > 0.0)
        qa_u8[cv2.dilate(e_land.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0] = (0, 245, 255)
        c_bathy = np.where(tm_b & (z_an < 0.0), np.floor(z_an / 1000.0).astype(np.int32), 999)
        e_bathy = ((c_bathy != np.roll(c_bathy, 1, axis=0)) | (c_bathy != np.roll(c_bathy, 1, axis=1))) & tm_b & (z_an < 0.0)
        qa_u8[cv2.dilate(e_bathy.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0] = (255, 215, 40)
        shore = (z_an > 0.0) & tm_b
        e_shore = (shore ^ np.roll(shore, 1, axis=0)) | (shore ^ np.roll(shore, 1, axis=1))
        qa_u8[cv2.dilate((e_shore & tm_b).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = (255, 40, 210)
        if bathy_insets_cfg and (inset_bathy_mask_an > 0).any():
            ib = (inset_bathy_mask_an > 0)
            ic_b = np.where(ib & (inset_bathy_z_an < 0.0), np.floor(inset_bathy_z_an / 1000.0).astype(np.int32), 999)
            ie_b = ((ic_b != np.roll(ic_b, 1, axis=0)) | (ic_b != np.roll(ic_b, 1, axis=1))) & ib & (inset_bathy_z_an < 0.0)
            qa_u8[ie_b] = (255, 215, 40)
            ish = (inset_bathy_z_an > -50.0) & ib
            iesh = (ish ^ np.roll(ish, 1, axis=0)) | (ish ^ np.roll(ish, 1, axis=1))
            qa_u8[cv2.dilate((iesh & ib).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = (255, 40, 210)
        # Draw exact terrain_mask_an perimeter
        cnts_q, _ = cv2.findContours(terrain_mask_an.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(qa_u8, cnts_q, -1, (255, 50, 190), 3)
    else:
        qa_reg[tm_b] = qa_reg[tm_b] * 0.84 + np.array([45.0, 210.0, 110.0], dtype=np.float32) * 0.16
        # Blue DEM flat lakes overlay
        gy_q, gx_q = np.gradient(z_an)
        slope_q = np.hypot(gx_q, gy_q)
        dem_lake_vis = (slope_q < 0.15) & tm_b & (valid_dem_an > 0)
        dem_lake_vis = cv2.morphologyEx(dem_lake_vis.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8)) > 0
        if dem_lake_vis.any():
            qa_reg[dem_lake_vis] = qa_reg[dem_lake_vis] * 0.55 + np.array([40.0, 130.0, 255.0], dtype=np.float32) * 0.45
        qa_u8 = np.clip(qa_reg, 0, 255).astype(np.uint8)
        # 200m cyan DEM contour bands directly over the vintage scan!
        c_band = np.where(tm_b, np.floor(z_an / 200.0).astype(np.int32), -999)
        c_edge = ((c_band != np.roll(c_band, 1, axis=0)) | (c_band != np.roll(c_band, 1, axis=1))) & tm_b
        c_edge = cv2.dilate(c_edge.astype(np.uint8), np.ones((2, 2), np.uint8)) > 0
        qa_u8[c_edge] = (0, 240, 255)
        # Magenta 4-corner neatline quad
        cv2.polylines(qa_u8, [np.round(neat_quad_an).astype(np.int32)], True, (255, 50, 190), 4, cv2.LINE_AA)
    hud = f"MODE B ({inland_method} | {dem_mask_mode}) | cov={valid_dem_frac*100:.1f}% z0={z_floor_m:.0f}m dZ={z_max_rel_m:.0f}m | NCC={ref['ncc_before']:.2f}->{ref['ncc_after']:.2f} | detJ={min_det_j:.2f}"
    cv2.rectangle(qa_u8, (16, 16), (min(AW - 16, 2100), 76), (18, 18, 22), -1)
    cv2.putText(qa_u8, hud, (28, 56), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 245, 255), 2, cv2.LINE_AA)
    Image.fromarray(qa_u8).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
        drive_out / 'qa' / 'qa_01_registration_check.jpg', quality=90
    )

    # Hard fail-closed registration gate: requires >= min_cov_gate valid 3DEP coverage, zero folding, AND NCC sanity!
    # Native USGS GeoTIFF CRS is authoritative (default min_ncc_gate=0.0 so green forest/glacier maps never false-fail brown-contour NCC).
    min_ncc_gate = float(cfg.get('min_ncc_gate', 0.0 if use_geotiff else 0.20))
    ncc_ok = (min_ncc_gate <= 0.0) or (ncc_eff >= min_ncc_gate) or (ref['lake_iou'] is not None and ref['lake_iou'] >= 0.85)
    reg_pass = bool(diffeo_ok and valid_dem_frac >= min_cov_gate and z_max_rel_m >= 50.0 and ncc_ok)
    reg_info = {
        'extractor': 'universal_vintage_extractor_mode_b',
        'registration_mode': 'inland',
        'inland_method': inland_method,
        'dem_mask_mode': dem_mask_mode,
        'neatline_datum': neatline_datum,
        'neatline_an': [int(nx0), int(ny0), int(nx1), int(ny1)],
        'neatline_quad_an': neat_quad_an.tolist(),
        'iou': round(float(ref['lake_iou']), 4) if ref['lake_iou'] is not None else None,
        'valid_dem_frac': round(valid_dem_frac, 5),
        'min_dem_coverage': round(min_cov_gate, 4),
        'slope_contour_ncc': round(ncc_eff, 4),
        'min_ncc_gate': round(min_ncc_gate, 4),
        'tps_accepted': bool(ref['accepted']),
        'min_jacobian_det': round(min_det_j, 4),
        'folded_pixels': folded_px,
        'diffeomorphic_pass': diffeo_ok,
        'm_per_an_px': round(m_per_an_px, 4),
        'sheet_width_km': round(sheet_width_km, 3),
        'sheet_height_km': round(sheet_height_km, 3),
        'z_floor_m': round(z_floor_m, 1),
        'max_elev_m': round(z_max_m, 1),
        'max_rel_elev_m': round(z_max_rel_m, 1),
        'status': 'PASS' if reg_pass else 'FAIL_PRE_RENDER_GATE',
    }
    (work / 'reg_info.json').write_text(json.dumps(reg_info, indent=2))
    print(f"  [MODE B REGISTERED] {hud} | Status={reg_info['status']}")
    BATCH_STATE[eid] = {'status': 'REGISTERED' if reg_pass else 'FAILED_PRE_RENDER_GATE', 'note': f"ModeB:{inland_method}, dZ={z_max_rel_m:.0f}m, detJ={min_det_j:.2f}"}
    return True

def _run_stage4_island_geotiff(cfg: dict, work: Path, drive_out: Path, meta: dict, img_an: np.ndarray, uve_mod) -> bool:
    \"\"\"
    Mode A2 (Universal Island / Archipelago GeoTIFF Registration):
      Uses the native USGS HTMC GeoTIFF CRS & affine transform directly (zero warping of the vintage scan!),
      automatically resolves historic datum shifts (e.g., Old Hawaiian Datum EPSG:4135 vs NAD27-tagged GeoTIFFs),
      locks ALL islands simultaneously to sub-pixel precision via regularized continuous 2D affine alignment (detJ ~ 1.00,
      folded=0), streams 10m USGS 3DEP DEM strictly onto land polygons, and keeps ocean 100% flat at z=0.0m!
    \"\"\"
    import re as _re
    eid = cfg['edition_id']
    AW, AH = meta['analysis_w'], meta['analysis_h']
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box_an']
    pb_w, pb_h = max(1, pb_x1 - pb_x0), max(1, pb_y1 - pb_y0)

    assert meta.get('src_crs_wkt') and meta.get('src_transform'), (
        f"Mode A2 island geotiff_direct requires GeoTIFF CRS/transform in sheet_meta.json for {eid}!"
    )
    src_crs = CRS.from_wkt(meta['src_crs_wkt'])
    T_raw = Affine(*meta['src_transform'])
    tx0, ty0, tx1, ty1 = meta.get('trim_box_raw', [0, 0, meta['raw_wh'][0], meta['raw_wh'][1]])
    tw_r, th_r = max(1, tx1 - tx0), max(1, ty1 - ty0)
    T_an = T_raw * Affine.translation(tx0, ty0) * Affine.scale(float(tw_r) / float(pb_w), float(th_r) / float(pb_h)) * Affine.translation(-pb_x0, -pb_y0)

    # Detect main neatline on unpadded plate
    img_plate = img_an[pb_y0:pb_y1, pb_x0:pb_x1]
    ph, pw = img_plate.shape[:2]
    _solve_s = 3200.0 / float(max(ph, pw))
    _sw_s, _sh_s = int(round(pw * _solve_s)), int(round(ph * _solve_s))
    _inv_s = 1.0 / _solve_s
    img_plate_3200 = np.asarray(Image.fromarray(img_plate).resize((_sw_s, _sh_s), Image.Resampling.LANCZOS), dtype=np.uint8)
    _fields_3200 = uve_mod.estimate_paper_and_fields(img_plate_3200)
    _neat = uve_mod.detect_main_neatline(img_plate_3200, _fields_3200)
    pnx0, pny0, pnx1, pny1 = _neat['box']
    nx0 = int(round(pnx0 * _inv_s)) + int(pb_x0)
    ny0 = int(round(pny0 * _inv_s)) + int(pb_y0)
    nx1 = int(round(pnx1 * _inv_s)) + int(pb_x0)
    ny1 = int(round(pny1 * _inv_s)) + int(pb_y0)

    # Load official NAD83 island polygons from island_coast.geojson (all islands in island_filter!)
    coast_gj = json.loads((work / 'island_coast.geojson').read_text())
    wanted = {s.strip().lower() for s in cfg['island_filter']}
    raw_geoms = []
    for feat in coast_gj.get('features', []):
        if not feat.get('geometry'):
            continue
        props = feat.get('properties') or {}
        isle = str(props.get('isle') or props.get('ISLE') or props.get('island') or props.get('NAME') or '').strip().lower()
        if isle in wanted:
            raw_geoms.append(shape(feat['geometry']))
    assert len(raw_geoms) > 0, f"No coastline geometries matched {wanted} in island_coast.geojson!"
    island_union_utm = unary_union(raw_geoms)

    # Helper to transform Shapely geometry between CRSs cleanly
    from shapely.ops import transform as _shp_transform
    T_utm_to_4269 = Transformer.from_crs(cfg['crs'], 'EPSG:4269', always_xy=True)
    island_union_4269 = _shp_transform(lambda x, y, z=None: T_utm_to_4269.transform(x, y), island_union_utm)

    # Build candidate CRSs: native GeoTIFF CRS + optional historic datum (e.g. Old Hawaiian Datum EPSG:4135)
    cand_crs_list = [('native_geotiff', src_crs)]
    _alt_datum = str(cfg.get('geotiff_datum_epsg') or '').strip().upper()
    if _alt_datum in ('EPSG:4135', 'OHD', 'OLD_HAWAIIAN'):
        try:
            _p4 = src_crs.to_proj4()
            # Strip ALL existing datum/ellipsoid parameters before applying Clarke 1866 + Old Hawaiian Helmert shift!
            _p4_clean = _re.sub(r'\\+(datum|towgs84|ellps|a|b|rf|nadgrids)=\\S+', '', _p4)
            _p4_ohd = _p4_clean.strip() + ' +ellps=clrk66 +towgs84=61,-285,-181 +no_defs'
            cand_crs_list.append(('old_hawaiian_epsg4135', CRS.from_proj4(_p4_ohd)))
        except Exception as _ce:
            print(f"  [WARN] Could not construct Old Hawaiian Datum CRS variant ({_ce})")

    def _rasterize_geom_for_crs(geom_4269, dst_crs, T_grid, out_shape):
        _tr = Transformer.from_crs('EPSG:4269', dst_crs, always_xy=True)
        _g_proj = _shp_transform(lambda x, y, z=None: _tr.transform(x, y), geom_4269)
        return rasterize([(mapping(_g_proj), 1)], out_shape=out_shape, transform=T_grid, fill=0, dtype='uint8')

    # Detect OUTER heavy black double-rule map border (strictly outside inner graticule neatline [nx0, ny0, nx1, ny1]!)
    # Uses 3x3 dilated dark mask so a 1-2px scan tilt along a 2000px vertical/horizontal border still scores >= 0.65 ink!
    gray_an = cv2.cvtColor(img_an, cv2.COLOR_RGB2GRAY)
    _dark_u8 = cv2.dilate((gray_an < 140).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    _ob_pad_x = max(24, int(round(AW * 0.030)))
    _ob_pad_y = max(24, int(round(AH * 0.030)))
    def _find_outermost_border_line(strip_1d: np.ndarray, base_idx: int, outward_step: int, fallback: int) -> int:
        # Walk from outermost candidate inward and return the first strong continuous dark border line (>= 0.60 ink)
        _idxs = range(len(strip_1d) - 1, -1, -1) if outward_step > 0 else range(0, len(strip_1d))
        for _k in _idxs:
            if float(strip_1d[_k]) >= 0.60:
                return int(base_idx + _k)
        return int(fallback)
    _v_span_y0, _v_span_y1 = ny0 + max(10, (ny1 - ny0) // 12), ny1 - max(10, (ny1 - ny0) // 12)
    _h_span_x0, _h_span_x1 = nx0 + max(10, (nx1 - nx0) // 12), nx1 - max(10, (nx1 - nx0) // 12)
    _l0 = max(pb_x0, nx0 - _ob_pad_x)
    ox0 = _find_outermost_border_line(_dark_u8[_v_span_y0:_v_span_y1, _l0:nx0 + 2].mean(axis=0), _l0, -1, nx0)
    _r1 = min(pb_x1, nx1 + _ob_pad_x)
    ox1 = _find_outermost_border_line(_dark_u8[_v_span_y0:_v_span_y1, nx1 - 2:_r1].mean(axis=0), nx1 - 2, +1, nx1)
    _t0 = max(pb_y0, ny0 - _ob_pad_y)
    oy0 = _find_outermost_border_line(_dark_u8[_t0:ny0 + 2, _h_span_x0:_h_span_x1].mean(axis=1), _t0, -1, ny0)
    _b1 = min(pb_y1, ny1 + _ob_pad_y)
    oy1 = _find_outermost_border_line(_dark_u8[ny1 - 2:_b1, _h_span_x0:_h_span_x1].mean(axis=1), ny1 - 2, +1, ny1)
    print(f"  [OUTER BORDER DETECTED] inner_graticule=[{nx0},{ny0},{nx1},{ny1}] -> outer_double_rule=[{ox0},{oy0},{ox1},{oy1}]")

    # Rasterize initial masks at analysis resolution to define a clean ocean sampling background
    cand_masks_init = []
    for _cname, _ccrs in cand_crs_list:
        _cm = _rasterize_geom_for_crs(island_union_4269, _ccrs, T_an, (AH, AW))
        cand_masks_init.append((_cname, _ccrs, _cm))

    inside_neat = np.zeros((AH, AW), dtype=bool)
    _pn = max(6, int(AW * 0.0025))
    inside_neat[ny0 + _pn : ny1 - _pn, nx0 + _pn : nx1 - _pn] = True

    cand_union = np.zeros((AH, AW), dtype=np.uint8)
    for _, _, _cm in cand_masks_init:
        cand_union |= (_cm > 0).astype(np.uint8)
    cand_env = cv2.dilate(cand_union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (71, 71))) > 0

    # Build a spatially varying LOCAL ocean LAB & RGB background field inside neatline far from all candidate islands!
    # This makes land segmentation 100% invariant to BOTH `warm_paper_tint` AND scanner SW-to-NE warmth vignette!
    lab_an = cv2.cvtColor(img_an, cv2.COLOR_RGB2LAB).astype(np.float32)
    rgb_f = img_an.astype(np.float32)
    ocean_bg_mask = inside_neat & (~cand_env) & (gray_an > 175)
    _ob_w_full = ocean_bg_mask.astype(np.float32)
    _ow_s, _oh_s = max(64, AW // 8), max(48, AH // 8)
    _w_sm = cv2.resize(_ob_w_full, (_ow_s, _oh_s), interpolation=cv2.INTER_AREA)
    _w_blur = np.maximum(gaussian_filter(_w_sm, sigma=22.0), 1e-4)
    _ocean_lab_med = np.median(lab_an[ocean_bg_mask], axis=0) if int(ocean_bg_mask.sum()) > 500 else np.median(lab_an[inside_neat], axis=0)
    _ocean_rgb_med = np.median(rgb_f[ocean_bg_mask], axis=0) if int(ocean_bg_mask.sum()) > 500 else np.median(rgb_f[inside_neat], axis=0)
    if int(ocean_bg_mask.sum()) > 1500:
        _lab_sm = cv2.resize(lab_an * _ob_w_full[:, :, None], (_ow_s, _oh_s), interpolation=cv2.INTER_AREA)
        _rgb_sm = cv2.resize(rgb_f * _ob_w_full[:, :, None], (_ow_s, _oh_s), interpolation=cv2.INTER_AREA)
        _loc_lab_sm = np.stack([gaussian_filter(_lab_sm[:, :, c], sigma=22.0) / _w_blur for c in range(3)], axis=2)
        _loc_rgb_sm = np.stack([gaussian_filter(_rgb_sm[:, :, c], sigma=22.0) / _w_blur for c in range(3)], axis=2)
        loc_ocean_lab = cv2.resize(_loc_lab_sm.astype(np.float32), (AW, AH), interpolation=cv2.INTER_LINEAR)
        loc_ocean_rgb = cv2.resize(_loc_rgb_sm.astype(np.float32), (AW, AH), interpolation=cv2.INTER_LINEAR)
    else:
        loc_ocean_lab = np.broadcast_to(_ocean_lab_med[None, None, :], (AH, AW, 3)).astype(np.float32)
        loc_ocean_rgb = np.broadcast_to(_ocean_rgb_med[None, None, :], (AH, AW, 3)).astype(np.float32)

    db_o = lab_an[:, :, 2] - loc_ocean_lab[:, :, 2]
    r_f = rgb_f[:, :, 0]
    g_f = rgb_f[:, :, 1]
    b_f = rgb_f[:, :, 2]
    d_rb_rel = (r_f - b_f) - (loc_ocean_rgb[:, :, 0] - loc_ocean_rgb[:, :, 2])
    d_gb_rel = (g_f - b_f) - (loc_ocean_rgb[:, :, 1] - loc_ocean_rgb[:, :, 2])

    # Multi-island scanned land silhouette via LOCAL-OCEAN-RELATIVE CHROMATIC DEPARTURE:
    # Pure warm-tinted ocean has d_rb_rel ≈ 0 and d_gb_rel ≈ 0 everywhere, so nearshore reefs/bathymetry/ocean vignette
    # NEVER bloat shorelines, while cream lowlands (d_rb_rel > 10), olive/dark-green windward forests (d_gb_rel > 9,
    # db_o > 4.2 even at gray 70..165), and warm brown contours (d_rb_rel > 18) are captured with razor-sharp accuracy!
    land_cream_or_forest = (gray_an > 70) & (db_o > 4.2) & ((d_rb_rel > 10.0) | (d_gb_rel > 9.0)) & inside_neat & cand_env
    warm_contour = (gray_an > 55) & (d_rb_rel > 18.0) & (db_o > 3.2) & inside_neat & cand_env
    scan_land_u8 = ((land_cream_or_forest | warm_contour).astype(np.uint8) * 255)
    scan_land_u8 = cv2.morphologyEx(scan_land_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    scan_land_u8 = (binary_fill_holes(scan_land_u8 > 0).astype(np.uint8) * 255)
    scan_land_u8 = cv2.morphologyEx(scan_land_u8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))

    # Keep only components overlapping dilated island candidates (allows tiny islets like Molokini >= 12 px!)
    cand_near = cv2.dilate(cand_union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))) > 0
    _ncc, _lbl, _st, _ = cv2.connectedComponentsWithStats(scan_land_u8, connectivity=8)
    scan_land_clean = np.zeros((AH, AW), dtype=np.uint8)
    for _ci in range(1, _ncc):
        if _st[_ci, cv2.CC_STAT_AREA] < 12:
            continue
        _comp = (_lbl == _ci)
        if float((_comp & cand_near).sum()) / float(_st[_ci, cv2.CC_STAT_AREA]) >= 0.45:
            scan_land_clean[_comp] = 1
    scan_edges = cv2.Canny(scan_land_clean * 255, 50, 150) > 0
    scan_dt = distance_transform_edt(~scan_edges).astype(np.float32)

    # Coarse translation -> Continuous Sub-Pixel 2D Affine Lock [sx, sy, deg, dx, dy] (detJ >= 0.96, folded = 0!)
    # Eliminates spatial drift across 200km multi-island sheets (Molokai, Lanai, Maui, Kahoolawe + Molokini)!
    from scipy.ndimage import map_coordinates as _map_coords
    _cs = 0.25
    _cw, _ch = max(64, int(round(AW * _cs))), max(64, int(round(AH * _cs)))
    _sl_c = (cv2.resize(scan_land_clean, (_cw, _ch), interpolation=cv2.INTER_NEAREST) > 0)
    _se_c = cv2.Canny(_sl_c.astype(np.uint8) * 255, 50, 150) > 0
    _dt_c = distance_transform_edt(~_se_c).astype(np.float32)
    _cx_ref, _cy_ref = AW * 0.5, AH * 0.5

    def _build_aff_2x3(sx: float, sy: float, deg: float, dx: float, dy: float) -> np.ndarray:
        _rad = math.radians(deg)
        _ca, _sa = math.cos(_rad), math.sin(_rad)
        a00, a01 = sx * _ca, -sy * _sa
        a10, a11 = sx * _sa,  sy * _ca
        b0 = (_cx_ref + dx) - (a00 * _cx_ref + a01 * _cy_ref)
        b1 = (_cy_ref + dy) - (a10 * _cx_ref + a11 * _cy_ref)
        return np.array([[a00, a01, b0], [a10, a11, b1]], dtype=np.float64)

    best_score = -1e9
    best_choice = None
    for _cname, _ccrs, _cm0 in cand_masks_init:
        _cm0_c = cv2.resize(_cm0, (_cw, _ch), interpolation=cv2.INTER_NEAREST)
        _ce0_c = (cv2.Canny(_cm0_c * 255, 50, 150) > 0).astype(np.uint8)
        _b_c = (-1e9, 0.0, 0.0)
        for _dy_an in range(-18, 19, 2):
            for _dx_an in range(-18, 19, 2):
                _Mc = np.float32([[1.0, 0.0, _dx_an * _cs], [0.0, 1.0, _dy_an * _cs]])
                _wmc = cv2.warpAffine(_cm0_c, _Mc, (_cw, _ch), flags=cv2.INTER_NEAREST, borderValue=0) > 0
                _inter = int(np.logical_and(_wmc, _sl_c).sum())
                _union = int(np.logical_or(_wmc, _sl_c).sum())
                _iou = _inter / max(1, _union)
                _wec = cv2.warpAffine(_ce0_c, _Mc, (_cw, _ch), flags=cv2.INTER_NEAREST, borderValue=0) > 0
                _ed = float(_dt_c[_wec].mean()) / _cs if _wec.any() else 50.0
                _sc = _iou * 100.0 - _ed * 1.40
                if _sc > _b_c[0]:
                    _b_c = (_sc, float(_dx_an), float(_dy_an))

        # Extract ALL coastline contour coordinates for continuous sub-pixel bilinear distance evaluation!
        _ey_pts, _ex_pts = np.where(cv2.Canny(_cm0 * 255, 50, 150) > 0)
        if len(_ex_pts) > 8000:
            _step_e = max(1, len(_ex_pts) // 8000)
            _ex_pts, _ey_pts = _ex_pts[::_step_e], _ey_pts[::_step_e]
        _ex_f, _ey_f = _ex_pts.astype(np.float64), _ey_pts.astype(np.float64)
        _cm0_f32 = _cm0.astype(np.float32)
        _sl_f32 = scan_land_clean.astype(np.float32)

        def _eval_aff(params):
            sx, sy, deg, dx, dy = [float(v) for v in params]
            if not (0.996 <= sx <= 1.004 and 0.996 <= sy <= 1.004 and abs(deg) <= 0.35 and abs(dx) <= 18.0 and abs(dy) <= 18.0):
                return 0.0, 99.0, -1e6
            _M = _build_aff_2x3(sx, sy, deg, dx, dy)
            # Continuous sub-pixel coastline edge distance via bilinear interpolation on scan_dt
            _wx = _M[0, 0] * _ex_f + _M[0, 1] * _ey_f + _M[0, 2]
            _wy = _M[1, 0] * _ex_f + _M[1, 1] * _ey_f + _M[1, 2]
            _inb = (_wx >= 0.0) & (_wx <= AW - 1.0) & (_wy >= 0.0) & (_wy <= AH - 1.0)
            if not _inb.any():
                return 0.0, 99.0, -1e6
            _edist = float(_map_coords(scan_dt, [_wy[_inb], _wx[_inb]], order=1, mode='nearest').mean())
            # Continuous bilinear soft-mask IoU (smooth gradient for sub-pixel Powell polish!)
            _wm = cv2.warpAffine(_cm0_f32, _M.astype(np.float32), (AW, AH), flags=cv2.INTER_LINEAR, borderValue=0.0)
            _inter = float(np.minimum(_wm, _sl_f32).sum())
            _union = float(np.maximum(_wm, _sl_f32).sum())
            _iou = _inter / max(1.0, _union)
            # Geodetic prior prevents spurious scale/rotation stretch from nearshore noise and favors true datum when tied
            _reg_pen = 100000.0 * ((sx - 1.0) ** 2 + (sy - 1.0) ** 2) + 8.0 * (deg ** 2) + 0.008 * (dx ** 2 + dy ** 2)
            return _iou, _edist, _iou * 100.0 - _edist * 3.0 - _reg_pen

        _i0, _e0, _s0 = _eval_aff([1.0, 1.0, 0.0, 0.0, 0.0])
        _p_init = [1.0, 1.0, 0.0, _b_c[1], _b_c[2]]
        _opt = minimize(lambda p: -_eval_aff(p)[2], _p_init, method='Powell', options={'xtol': 1e-4, 'ftol': 1e-4, 'maxiter': 400})
        _p_best = [float(v) for v in _opt.x]
        _ib, _eb, _sb = _eval_aff(_p_best)
        if _s0 > _sb:
            _p_best, _ib, _eb, _sb = [1.0, 1.0, 0.0, 0.0, 0.0], _i0, _e0, _s0
        print(f"  [MODE A2 GEOTIFF CANDIDATE] {_cname:22s} | zero=(IoU={_i0*100:.2f}%, Err={_e0:.2f}px) | aff=(s={_p_best[0]:.4f},{_p_best[1]:.4f} rot={_p_best[2]:+.3f}° d={_p_best[3]:+.2f},{_p_best[4]:+.2f})px IoU={_ib*100:.2f}% Err={_eb:.2f}px")
        if _sb > best_score:
            best_score = _sb
            best_choice = (_cname, _ccrs, _p_best, _ib, _eb)

    win_name, win_crs, aff_params, final_iou, mean_edge_err_an = best_choice
    sx_opt, sy_opt, deg_opt, dx_opt, dy_opt = aff_params
    M_aff_px = _build_aff_2x3(sx_opt, sy_opt, deg_opt, dx_opt, dy_opt)
    A_px = Affine(M_aff_px[0, 0], M_aff_px[0, 1], M_aff_px[0, 2], M_aff_px[1, 0], M_aff_px[1, 1], M_aff_px[1, 2])
    T_locked = T_an * (~A_px)
    min_det_j = float(sx_opt * sy_opt)

    nad83_mask_an = _rasterize_geom_for_crs(island_union_4269, win_crs, T_locked, (AH, AW))
    # Recompute exact locked metrics on freshly rasterized mask
    _inter_f = int(np.logical_and(nad83_mask_an > 0, scan_land_clean > 0).sum())
    _union_f = int(np.logical_or(nad83_mask_an > 0, scan_land_clean > 0).sum())
    final_iou = float(_inter_f / max(1, _union_f))
    _fe = cv2.Canny(nad83_mask_an * 255, 50, 150) > 0
    mean_edge_err_an = float(scan_dt[_fe].mean()) if _fe.any() else mean_edge_err_an
    median_edge_err_an = float(np.median(scan_dt[_fe])) if _fe.any() else mean_edge_err_an

    # Exact metric meters-per-pixel at plate center via WGS84 geodesic
    T_to_4269 = Transformer.from_crs(win_crs, 'EPSG:4269', always_xy=True)
    c0_ll = T_to_4269.transform(*(T_locked * (AW * 0.5, AH * 0.5)))
    c1_ll = T_to_4269.transform(*(T_locked * (AW * 0.5 + 100.0, AH * 0.5)))
    dlat_m = (c1_ll[1] - c0_ll[1]) * 111320.0
    dlon_m = (c1_ll[0] - c0_ll[0]) * 111320.0 * math.cos(math.radians(c0_ll[1]))
    m_per_an_px = math.hypot(dlon_m, dlat_m) / 100.0
    sheet_width_km = (m_per_an_px * AW) / 1000.0
    sheet_height_km = (m_per_an_px * AH) / 1000.0

    # Stream USGS 3DEP 1/3-arcsecond (~10m) tiles directly into locked GeoTIFF affine grid!
    corners_crs = [T_locked * (pb_x0, pb_y0), T_locked * (pb_x1, pb_y0), T_locked * (pb_x1, pb_y1), T_locked * (pb_x0, pb_y1)]
    lons, lats = T_to_4269.transform([c[0] for c in corners_crs], [c[1] for c in corners_crs])
    lon0, lon1, lat0, lat1 = float(min(lons)), float(max(lons)), float(min(lats)), float(max(lats))
    z_raw, valid_dem_an = _stream_3dep_into_grid(lon0, lat0, lon1, lat1, (AH, AW), T_locked, win_crs, cfg.get('dem_tiles'))

    land_bool = (nad83_mask_an > 0)
    valid_land_frac = float(((valid_dem_an > 0) & land_bool).sum() / max(1, int(land_bool.sum())))
    z_land_clean = np.where(land_bool & (valid_dem_an > 0) & np.isfinite(z_raw) & (z_raw > -100.0), np.maximum(z_raw, 0.0), 0.0).astype(np.float32)
    z_an = (gaussian_filter(z_land_clean, sigma=0.45) * land_bool.astype(np.float32)).astype(np.float32)

    np.save(work / 'island_mask_analysis.npy', nad83_mask_an.astype(np.uint8))
    np.save(work / 'island_dem_analysis.npy', z_an.astype(np.float32))
    np.save(work / 'tps_disp_x.npy', np.full((AH, AW), dx_opt, dtype=np.float32))
    np.save(work / 'tps_disp_y.npy', np.full((AH, AW), dy_opt, dtype=np.float32))

    # Zero 3D card masks strictly when edition has no 3D tiles, insets, or cross-sections; else run universal card extraction
    zero_u8 = np.zeros((AH, AW), dtype=np.uint8)
    _has_cards = bool(cfg.get('has_3d_tiles', False) or cfg.get('has_3d_insets', False) or cfg.get('has_bottom_cross_section', False))
    _neat_shifted = dict(_neat)
    _neat_shifted['box'] = [nx0, ny0, nx1, ny1]
    if not _has_cards:
        np.save(work / 'universal_tiles_mask.npy', zero_u8)
        np.save(work / 'universal_inset_mask.npy', zero_u8)
        np.save(work / 'universal_cross_section_mask.npy', zero_u8)
        np.save(work / 'universal_mini_cross_section_mask.npy', zero_u8)
        (work / 'universal_extraction.json').write_text(json.dumps({
            'mode': 'island_geotiff_direct',
            'neatline': _neat_shifted,
            'outer_border_an': [int(ox0), int(oy0), int(ox1), int(oy1)],
            'insets_boxes': [],
            'symbol_tiles': [],
            'rock_swatches': [],
            'cross_sections': [],
            'mini_sections': [],
        }, indent=2))
    else:
        def _embed_plate_m2(m_3200: np.ndarray) -> np.ndarray:
            _m_pl = cv2.resize(m_3200.astype(np.uint8), (pw, ph), interpolation=cv2.INTER_NEAREST)
            _out = np.zeros((AH, AW), dtype=np.uint8)
            _out[pb_y0:pb_y1, pb_x0:pb_x1] = _m_pl
            return _out
        def _shift_xywh_m2(boxes):
            return [[int(round(b[0] * _inv_s)) + int(pb_x0), int(round(b[1] * _inv_s)) + int(pb_y0), max(1, int(round(b[2] * _inv_s))), max(1, int(round(b[3] * _inv_s)))] for b in (boxes or [])]
        def _shift_secs_m2(secs):
            _out = []
            for _s in (secs or []):
                _s2 = dict(_s)
                if 'bbox' in _s2 and len(_s2['bbox']) == 4:
                    _bx, _by, _bw, _bh = _s2['bbox']
                    _s2['bbox'] = [int(round(_bx * _inv_s)) + int(pb_x0), int(round(_by * _inv_s)) + int(pb_y0), max(1, int(round(_bw * _inv_s))), max(1, int(round(_bh * _inv_s)))]
                _out.append(_s2)
            return _out
        _isl_3200 = cv2.resize(nad83_mask_an[pb_y0:pb_y1, pb_x0:pb_x1].astype(np.uint8), (_sw_s, _sh_s), interpolation=cv2.INTER_NEAREST)
        _cool_3200 = (1 - _isl_3200).astype(np.uint8)
        _neat_box_3200 = (int(pnx0), int(pny0), int(pnx1), int(pny1))
        _ins_m2 = uve_mod.detect_detail_insets(img_plate_3200, _neat_box_3200, _fields_3200, island_mask=_isl_3200) if cfg.get('has_3d_insets', False) else {'boxes': [], 'inset_mask': np.zeros((_sh_s, _sw_s), dtype=np.uint8), 'locator_mask': np.zeros((_sh_s, _sw_s), dtype=np.uint8)}
        _cs_m2 = uve_mod.extract_all_cross_sections(img_plate_3200, neatline=_neat_box_3200, fields=_fields_3200, detail_insets=_ins_m2['boxes'], island_mask=_isl_3200, cool_water_mask=_cool_3200) if cfg.get('has_bottom_cross_section', False) else {'bottom_mask': np.zeros((_sh_s, _sw_s), dtype=np.uint8), 'mini_mask': np.zeros((_sh_s, _sw_s), dtype=np.uint8), 'sections': [], 'mini_sections': [], 'strip_y0': int(_sh_s)}
        _cs_mask_3200 = _cs_m2.get('bottom_mask', _cs_m2.get('cross_section_mask', np.zeros((_sh_s, _sw_s), dtype=np.uint8)))
        _bot_y0_m2 = int(_cs_m2['strip_y0']) if _cs_m2.get('sections') else int(_sh_s)
        _tl_m2 = uve_mod.detect_legend_tiles_universal(img_plate_3200, neatline=_neat_box_3200, fields=_fields_3200, island_mask=_isl_3200, cool_water_mask=_cool_3200, inset_mask=_ins_m2['inset_mask'], locator_mask=_ins_m2.get('locator_mask', np.zeros((_sh_s, _sw_s), dtype=np.uint8)), cross_section_mask=_cs_mask_3200, bottom_strip_y0=_bot_y0_m2) if cfg.get('has_3d_tiles', False) else {'tiles_mask': np.zeros((_sh_s, _sw_s), dtype=np.uint8), 'symbol_tiles': [], 'rock_swatches': []}
        np.save(work / 'universal_tiles_mask.npy', _embed_plate_m2(_tl_m2['tiles_mask']))
        np.save(work / 'universal_inset_mask.npy', _embed_plate_m2(_ins_m2['inset_mask']))
        np.save(work / 'universal_cross_section_mask.npy', _embed_plate_m2(_cs_mask_3200))
        np.save(work / 'universal_mini_cross_section_mask.npy', _embed_plate_m2(_cs_m2.get('mini_mask', np.zeros((_sh_s, _sw_s), dtype=np.uint8))))
        (work / 'universal_extraction.json').write_text(json.dumps({
            'mode': 'island_geotiff_direct',
            'neatline': _neat_shifted,
            'outer_border_an': [int(ox0), int(oy0), int(ox1), int(oy1)],
            'insets_boxes': _shift_xywh_m2(_ins_m2.get('boxes', [])),
            'symbol_tiles': _shift_xywh_m2(_tl_m2.get('symbol_tiles', [])),
            'rock_swatches': _shift_xywh_m2(_tl_m2.get('rock_swatches', [])),
            'cross_sections': _shift_secs_m2(_cs_m2.get('sections', [])),
            'mini_sections': _shift_secs_m2(_cs_m2.get('mini_sections', [])),
        }, indent=2))

    # Render QA 01 (full overview), QA 01b (1:1 native hairline coastline zooms), and QA 01c (scan_land_clean debug!)
    qa_reg = img_an.copy()
    cv2.rectangle(qa_reg, (nx0, ny0), (nx1, ny1), (255, 60, 180), 3)
    cv2.rectangle(qa_reg, (ox0, oy0), (ox1, oy1), (60, 235, 90), 3)
    shore_cnts, _ = cv2.findContours(nad83_mask_an * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa_reg, shore_cnts, -1, (0, 240, 255), 2)
    hud = f"MODE A2 AFFINE ({win_name}) | s=({sx_opt:.4f},{sy_opt:.4f}) r={deg_opt:+.2f} d=({dx_opt:+.1f},{dy_opt:+.1f}) | IoU={final_iou*100:.2f}% Err={mean_edge_err_an:.2f}px cov={valid_land_frac*100:.1f}%"
    cv2.rectangle(qa_reg, (16, 16), (min(AW - 16, 2550), 76), (18, 18, 22), -1)
    cv2.putText(qa_reg, hud, (28, 56), cv2.FONT_HERSHEY_SIMPLEX, 0.88, (0, 245, 255), 2, cv2.LINE_AA)
    Image.fromarray(qa_reg).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
        drive_out / 'qa' / 'qa_01_registration_check.jpg', quality=90
    )
    # Save qa_01c_scan_land_debug.jpg (emerald tint of scan_land_clean + 1px cyan locked DEM coastline for segmentation QA!)
    qa_seg = img_an.copy()
    _sl_bool = (scan_land_clean > 0)
    qa_seg[_sl_bool] = np.clip(qa_seg[_sl_bool].astype(np.float32) * 0.55 + np.array([20.0, 230.0, 90.0], dtype=np.float32) * 0.45, 0, 255).astype(np.uint8)
    cv2.drawContours(qa_seg, shore_cnts, -1, (0, 245, 255), 1)
    _seg_hud = f"SCAN_LAND_CLEAN DEBUG (emerald=scan mask, 1px cyan=locked DEM) | {win_name} | IoU={final_iou*100:.2f}% Med={median_edge_err_an:.2f}px Mean={mean_edge_err_an:.2f}px"
    cv2.rectangle(qa_seg, (16, 16), (min(AW - 16, 2650), 76), (18, 18, 22), -1)
    cv2.putText(qa_seg, _seg_hud, (28, 56), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (80, 255, 140), 2, cv2.LINE_AA)
    Image.fromarray(qa_seg).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
        drive_out / 'qa' / 'qa_01c_scan_land_debug.jpg', quality=90
    )
    # Save native 1:1 analysis-pixel coastline zoom sheet with crisp 1-px hairline contour (zero downscaling!)
    qa_reg_1px = img_an.copy()
    cv2.rectangle(qa_reg_1px, (nx0, ny0), (nx1, ny1), (255, 60, 180), 2)
    cv2.rectangle(qa_reg_1px, (ox0, oy0), (ox1, oy1), (60, 235, 90), 2)
    cv2.drawContours(qa_reg_1px, shore_cnts, -1, (0, 240, 255), 1)
    _n_ic, _lbl_ic, _st_ic, _cen_ic = cv2.connectedComponentsWithStats(nad83_mask_an, connectivity=8)
    _isl_comps = sorted([(int(_st_ic[k, cv2.CC_STAT_AREA]), k) for k in range(1, _n_ic) if _st_ic[k, cv2.CC_STAT_AREA] >= 12], reverse=True)
    _zoom_targets = []
    for _area_i, _ki in _isl_comps:
        _bx_i, _by_i, _bw_i, _bh_i = int(_st_ic[_ki, cv2.CC_STAT_LEFT]), int(_st_ic[_ki, cv2.CC_STAT_TOP]), int(_st_ic[_ki, cv2.CC_STAT_WIDTH]), int(_st_ic[_ki, cv2.CC_STAT_HEIGHT])
        if _bw_i > 700:
            _zoom_targets.append((f"Large Island West ({_area_i}px)", _bx_i + _bw_i // 4, _by_i + _bh_i // 2))
            _zoom_targets.append((f"Large Island East ({_area_i}px)", _bx_i + (3 * _bw_i) // 4, _by_i + _bh_i // 2))
        else:
            _zoom_targets.append((f"Island ({_area_i}px)", _bx_i + _bw_i // 2, _by_i + _bh_i // 2))
    _zoom_targets = _zoom_targets[:6]
    _z_cw, _z_ch, _z_pad = 600, 460, 18
    _z_cols = min(3, max(1, len(_zoom_targets)))
    _z_rows = (len(_zoom_targets) + _z_cols - 1) // _z_cols
    _z_sheet = Image.new('RGB', (_z_cols * (_z_cw + _z_pad) + _z_pad, _z_rows * (_z_ch + 34 + _z_pad) + _z_pad), (28, 26, 24))
    _z_dr = ImageDraw.Draw(_z_sheet)
    _qa_pil_full = Image.fromarray(qa_reg_1px)
    for _zi, (_zlabel, _cx_i, _cy_i) in enumerate(_zoom_targets):
        _zx0 = max(0, min(AW - _z_cw, _cx_i - _z_cw // 2))
        _zy0 = max(0, min(AH - _z_ch, _cy_i - _z_ch // 2))
        _z_crop = _qa_pil_full.crop((_zx0, _zy0, _zx0 + _z_cw, _zy0 + _z_ch))
        _zpx = _z_pad + (_zi % _z_cols) * (_z_cw + _z_pad)
        _zpy = _z_pad + (_zi // _z_cols) * (_z_ch + 34 + _z_pad)
        _z_sheet.paste(_z_crop, (_zpx, _zpy + 28))
        _z_dr.text((_zpx + 6, _zpy + 6), f"#{_zi+1} {_zlabel} (1:1 native, 1px hairline)", fill=(235, 228, 212))
    _z_sheet.save(drive_out / 'qa' / 'qa_01b_coastline_1to1_zooms.jpg', quality=95)

    reg_pass = bool(final_iou >= 0.92 and median_edge_err_an <= 2.5 and mean_edge_err_an <= 4.5 and valid_land_frac >= 0.985 and min_det_j >= 0.85 and float(z_an.max()) >= 100.0)
    reg_info = {
        'extractor': 'universal_island_geotiff_direct',
        'registration_mode': 'island',
        'island_method': 'geotiff_direct',
        'datum_winner': win_name,
        'affine_params': {
            'sx': round(sx_opt, 5), 'sy': round(sy_opt, 5),
            'rot_deg': round(deg_opt, 4),
            'dx_px': round(dx_opt, 3), 'dy_px': round(dy_opt, 3),
        },
        'shift_an_px': [round(dx_opt, 3), round(dy_opt, 3)],
        'neatline_an': [int(nx0), int(ny0), int(nx1), int(ny1)],
        'outer_border_an': [int(ox0), int(oy0), int(ox1), int(oy1)],
        'iou': round(final_iou, 4),
        'median_edge_error_an_px': round(median_edge_err_an, 2),
        'mean_edge_error_an_px': round(mean_edge_err_an, 2),
        'valid_dem_frac': round(valid_land_frac, 5),
        'min_jacobian_det': round(min_det_j, 4),
        'folded_pixels': 0,
        'diffeomorphic_pass': True,
        'm_per_an_px': round(m_per_an_px, 4),
        'sheet_width_km': round(sheet_width_km, 3),
        'sheet_height_km': round(sheet_height_km, 3),
        'max_elev_m': round(float(z_an.max()), 1),
        'status': 'PASS' if reg_pass else 'FAIL_PRE_RENDER_GATE',
    }
    (work / 'reg_info.json').write_text(json.dumps(reg_info, indent=2))
    print(f"  [MODE A2 REGISTERED] {hud} | Status={reg_info['status']}")
    BATCH_STATE[eid] = {'status': 'REGISTERED' if reg_pass else 'FAILED_PRE_RENDER_GATE', 'note': f"GeoTIFF-Affine:{win_name}, IoU={final_iou*100:.2f}%, Err={mean_edge_err_an:.2f}px"}
    return True

def run_stage4_register_dem(cfg: dict) -> bool:
    eid = cfg['edition_id']
    if BATCH_STATE[eid]['status'] == 'SKIPPED_GATED_SOURCE':
        print(f"[CELL 4] Skipping {eid} (source scan not cached yet).")
        return False

    work = WORK_ROOT / eid
    drive_out = DRIVE_ROOT / 'vintage-relief' / eid
    meta = json.loads((work / 'sheet_meta.json').read_text())
    AW, AH = meta['analysis_w'], meta['analysis_h']
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box_an']
    pb_w, pb_h = max(1, pb_x1 - pb_x0), max(1, pb_y1 - pb_y0)
    paper_rgb = np.array(meta['paper_rgb'], dtype=np.float32)

    print("\\n" + "=" * 78)
    print(f"[CELL 4] NEATLINE + SUB-PIXEL COASTLINE REGISTRATION + 3DEP DEM: {eid}")
    print("=" * 78)

    img_an = np.asarray(Image.open(work / 'plate_analysis.png').convert('RGB'), dtype=np.uint8)
    gray = cv2.cvtColor(img_an, cv2.COLOR_RGB2GRAY)

    # 4A-4D. Universal Deterministic CV + Diffeomorphic TPS Registration
    # (Powered by `scripts/lib/universal_vintage_extractor.py` — zero per-island hardcoding,
    #  guaranteed min_det_j >= 0.25 & folded_pixels == 0, optional Colab L4 YOLO11m-seg `ml_hints`!)
    import sys
    for _cand_lib in (
        DRIVE_ROOT / 'lib',
        Path('/content/Pathfindr/scripts/lib'),
        Path('/content/Pathfindr/scripts'),
        Path('/content/scripts/lib'),
        Path('/content/scripts'),
        Path.cwd() / 'scripts' / 'lib',
        Path.cwd() / 'scripts',
    ):
        if _cand_lib.exists() and str(_cand_lib) not in sys.path:
            sys.path.insert(0, str(_cand_lib))
    try:
        import importlib
        import universal_vintage_extractor as _uve
        importlib.reload(_uve)
        solve_vintage_plate = _uve.solve_vintage_plate
        warp_utm_raster_to_plate = _uve.warp_utm_raster_to_plate
        _USE_UNIVERSAL_EXTRACTOR = True
    except ImportError:
        _USE_UNIVERSAL_EXTRACTOR = False

    if _USE_UNIVERSAL_EXTRACTOR and cfg.get('registration_mode', 'island') == 'inland':
        return _run_stage4_inland_mode_b(cfg, work, drive_out, meta, img_an, _uve)

    if _USE_UNIVERSAL_EXTRACTOR and (cfg.get('island_method') == 'geotiff_direct' or (cfg.get('island_method') == 'auto' and bool(meta.get('has_georef', False)))):
        return _run_stage4_island_geotiff(cfg, work, drive_out, meta, img_an, _uve)

    if _USE_UNIVERSAL_EXTRACTOR:
        # Run universal_vintage_extractor at canonical 3200px long edge (exact verified benchmark scale!)
        # on the UNPADDED archival plate (`plate_box_an`), then map masks/boxes cleanly back to `(ph, pw)`!
        img_plate = img_an[pb_y0:pb_y1, pb_x0:pb_x1]
        ph, pw = img_plate.shape[:2]
        _solve_scale = 3200.0 / float(max(ph, pw))
        _sw_s = int(round(pw * _solve_scale))
        _sh_s = int(round(ph * _solve_scale))
        _inv_s = 1.0 / _solve_scale
        img_plate_3200 = np.asarray(Image.fromarray(img_plate).resize((_sw_s, _sh_s), Image.Resampling.LANCZOS), dtype=np.uint8)

        def _resize_mask_to_plate(m: np.ndarray) -> np.ndarray:
            return cv2.resize(m.astype(np.uint8), (pw, ph), interpolation=cv2.INTER_NEAREST)

        def _resize_float_to_plate(a: np.ndarray, scale_vals: float = 1.0) -> np.ndarray:
            return cv2.resize(a.astype(np.float32), (pw, ph), interpolation=cv2.INTER_LINEAR) * float(scale_vals)

        def _embed_plate(arr: np.ndarray, fill_val=0) -> np.ndarray:
            out = np.full((AH, AW) + arr.shape[2:], fill_val, dtype=arr.dtype)
            out[pb_y0:pb_y1, pb_x0:pb_x1] = arr
            return out

        def _shift_xywh(boxes):
            return [[int(round(b[0] * _inv_s)) + int(pb_x0), int(round(b[1] * _inv_s)) + int(pb_y0), max(1, int(round(b[2] * _inv_s))), max(1, int(round(b[3] * _inv_s)))] for b in (boxes or [])]

        def _shift_sections(secs):
            out = []
            for s in (secs or []):
                s2 = dict(s)
                if 'bbox' in s2 and len(s2['bbox']) == 4:
                    bx, by, bw, bh = s2['bbox']
                    s2['bbox'] = [int(round(bx * _inv_s)) + int(pb_x0), int(round(by * _inv_s)) + int(pb_y0), max(1, int(round(bw * _inv_s))), max(1, int(round(bh * _inv_s)))]
                out.append(s2)
            return out

        _ml_hints = None
        if cfg.get('use_carto_ml_hints', False):
            _ml_cfg = cfg.get('carto_ml_weights_path')
            _ml_v3 = DRIVE_ROOT / 'models' / 'carto_seg_v3' / 'best.onnx'
            _ml_v1 = DRIVE_ROOT / 'models' / 'carto_seg_v1' / 'best.onnx'
            _ml_weights = Path(_ml_cfg) if _ml_cfg else (_ml_v3 if _ml_v3.exists() else _ml_v1)
            if _ml_weights.exists():
                try:
                    from train_cartographic_segmenter_l4 import run_dual_scale_inference
                    _ml_hints = run_dual_scale_inference(str(_ml_weights), img_plate_3200)['ml_hints']
                except Exception as _ml_e:
                    print(f"  [ML Hints fallback to pure deterministic CV]: {_ml_e}")
            else:
                print(f"  [ML Hints skipped: weights not found at {_ml_weights}; using pure deterministic CV]")
        # Solve sharp archival plate first (Maui 1942 hits 99.0% sharp + both insets + bottom XS!);
        # if Lanczos waterline ringing pulls IoU below 97%, auto-retry with mild blur (sigma=0.85).
        _univ_res = solve_vintage_plate(
            img_plate_3200,
            geojson_path=work / 'island_coast.geojson',
            island_filter=cfg['island_filter'],
            enable_tps=True,
            ml_hints=_ml_hints,
        )
        if float(_univ_res['registration']['metrics']['tps_iou']) < 0.97:
            _univ_blur = solve_vintage_plate(
                cv2.GaussianBlur(img_plate_3200, (0, 0), 0.85),
                geojson_path=work / 'island_coast.geojson',
                island_filter=cfg['island_filter'],
                enable_tps=True,
                ml_hints=_ml_hints,
            )
            if float(_univ_blur['registration']['metrics']['tps_iou']) > float(_univ_res['registration']['metrics']['tps_iou']):
                # Keep sharp tile/inset detections (blurring softens 1px black tile hairlines!), upgrade coastline registration only
                _univ_res['registration'] = _univ_blur['registration']
                _univ_res['land'] = _univ_blur['land']
        pnx0, pny0, pnx1, pny1 = _univ_res['neatline']['box']
        nx0 = int(round(pnx0 * _inv_s)) + int(pb_x0)
        ny0 = int(round(pny0 * _inv_s)) + int(pb_y0)
        nx1 = int(round(pnx1 * _inv_s)) + int(pb_x0)
        ny1 = int(round(pny1 * _inv_s)) + int(pb_y0)
        _reg_u = _univ_res['registration']
        _m_u = _reg_u['metrics']
        nad83_mask_an = _embed_plate(_resize_mask_to_plate(_reg_u['warped_island_mask']), 0)
        UTM_TO_AN = np.array(_reg_u['utm_to_px'], dtype=np.float64).copy()
        UTM_TO_AN[0, :] *= _inv_s
        UTM_TO_AN[1, :] *= _inv_s
        UTM_TO_AN[0, 2] += float(pb_x0)
        UTM_TO_AN[1, 2] += float(pb_y0)
        m_per_an_px = float(_reg_u['m_per_px']) * float(_solve_scale)
        sheet_width_km = (m_per_an_px * AW) / 1000.0
        sheet_height_km = (m_per_an_px * AH) / 1000.0
        final_iou = float(_m_u['tps_iou'])
        mean_edge_err_an = float(_m_u['tps_mean_edge_err_px']) * _inv_s
        min_det_j = float(_m_u.get('min_jacobian_det', 1.0))
        folded_px = int(_m_u.get('folded_pixels', 0))
        diffeo_ok = bool(_m_u.get('diffeomorphic_pass', folded_px == 0))

        np.save(work / 'island_mask_analysis.npy', nad83_mask_an)
        np.save(work / 'tps_disp_x.npy', _embed_plate(_resize_float_to_plate(_reg_u['disp_x'], _inv_s), 0.0))
        np.save(work / 'tps_disp_y.npy', _embed_plate(_resize_float_to_plate(_reg_u['disp_y'], _inv_s), 0.0))
        np.save(work / 'universal_tiles_mask.npy', _embed_plate(_resize_mask_to_plate(_univ_res['tiles']['tiles_mask']), 0))
        np.save(work / 'universal_inset_mask.npy', _embed_plate(_resize_mask_to_plate(_univ_res['insets']['inset_mask']), 0))
        _bot_xs = _univ_res['cross_sections'].get('bottom_mask')
        if _bot_xs is None:
            _bot_xs = _univ_res['cross_sections']['cross_section_mask']
        np.save(work / 'universal_cross_section_mask.npy', _embed_plate(_resize_mask_to_plate(_bot_xs), 0))
        _mini_xs = _univ_res['cross_sections'].get('mini_mask', np.zeros((_sh_s, _sw_s), dtype=np.uint8))
        np.save(work / 'universal_mini_cross_section_mask.npy', _embed_plate(_resize_mask_to_plate(_mini_xs), 0))
        _neat_shifted = dict(_univ_res['neatline'])
        _neat_shifted['box'] = [nx0, ny0, nx1, ny1]
        (work / 'universal_extraction.json').write_text(json.dumps({
            'neatline': _neat_shifted,
            'registration': _m_u,
            'insets_boxes': _shift_xywh(_univ_res['insets']['boxes']),
            'symbol_tiles': _shift_xywh(_univ_res['tiles']['symbol_tiles']),
            'rock_swatches': _shift_xywh(_univ_res['tiles']['rock_swatches']),
            'cross_sections': _shift_sections(_univ_res['cross_sections']['all_sections']),
            'mini_sections': _shift_sections(_univ_res['cross_sections'].get('mini_sections', [])),
        }, indent=2))

        # Stream USGS 3DEP 1/3-arcsecond (~10m) DEM and warp directly via Diffeomorphic TPS!
        minx, miny, maxx, maxy = _reg_u['utm_bounds']
        utm_w, utm_h = maxx - minx, maxy - miny
        dem_utm_w = min(4000, max(2000, int(round(utm_w / 12.0))))
        dem_utm_h = max(16, int(round(dem_utm_w * utm_h / utm_w)))
        dem_tr = from_bounds(minx, miny, maxx, maxy, dem_utm_w, dem_utm_h)
        z_utm = np.full((dem_utm_h, dem_utm_w), -9999.0, dtype=np.float32)

        T_inv = Transformer.from_crs(cfg['crs'], 'EPSG:4269', always_xy=True)
        lon0, lat0, lon1, lat1 = T_inv.transform_bounds(minx, miny, maxx, maxy)
        print(f"  [UNIVERSAL] Streaming USGS 3DEP 10m tiles {cfg['dem_tiles']} into {dem_utm_w}x{dem_utm_h} UTM grid...")
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
            for tile in cfg['dem_tiles']:
                turl = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
                with rasterio.open(turl) as d:
                    bb = (max(lon0 - 0.02, d.bounds.left), max(lat0 - 0.02, d.bounds.bottom),
                          min(lon1 + 0.02, d.bounds.right), min(lat1 + 0.02, d.bounds.top))
                    if bb[0] >= bb[2] or bb[1] >= bb[3]:
                        continue
                    win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                    src_arr = d.read(1, window=win)
                    reproject(
                        src_arr, z_utm,
                        src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                        dst_transform=dem_tr, dst_crs=cfg['crs'], dst_nodata=-9999.0,
                        resampling=Resampling.bilinear, init_dest_nodata=False
                    )
        z_utm = np.where(z_utm < -100, 0.0, np.maximum(z_utm, 0.0))
        z_plate_3200 = warp_utm_raster_to_plate(z_utm, _reg_u, (_sh_s, _sw_s))
        z_plate = cv2.resize(z_plate_3200.astype(np.float32), (pw, ph), interpolation=cv2.INTER_LINEAR)
        z_an = _embed_plate(z_plate.astype(np.float32), 0.0)
        z_an = gaussian_filter(z_an, sigma=0.45) * nad83_mask_an.astype(np.float32)
        np.save(work / 'island_dem_analysis.npy', z_an.astype(np.float32))

        qa_reg = img_an.copy()
        cv2.rectangle(qa_reg, (nx0, ny0), (nx1, ny1), (255, 60, 180), 4)
        shore_cnts, _ = cv2.findContours(nad83_mask_an * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(qa_reg, shore_cnts, -1, (0, 240, 255), 3)
        Image.fromarray(qa_reg).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
            drive_out / 'qa' / 'qa_01_registration_check.jpg', quality=90
        )

        reg_pass = ((final_iou >= 0.965 or (final_iou >= 0.930 and mean_edge_err_an <= 2.25 and min_det_j >= 0.40)) and diffeo_ok and folded_px == 0 and min_det_j >= 0.25)
        reg_info = {
            'extractor': 'universal_vintage_extractor',
            'neatline_an': [int(nx0), int(ny0), int(nx1), int(ny1)],
            'iou': round(final_iou, 4),
            'mean_edge_error_an_px': round(mean_edge_err_an, 2),
            'min_jacobian_det': round(min_det_j, 4),
            'folded_pixels': folded_px,
            'diffeomorphic_pass': diffeo_ok,
            'ocean_water_overlap_pct': round(float(_m_u.get('ocean_water_overlap_pct', 0.0)), 2),
            'm_per_an_px': round(m_per_an_px, 4),
            'sheet_width_km': round(sheet_width_km, 3),
            'sheet_height_km': round(sheet_height_km, 3),
            'max_elev_m': round(float(z_an.max()), 1),
            'utm_to_an': UTM_TO_AN.tolist(),
            'status': 'PASS' if reg_pass else 'FAIL_PRE_RENDER_GATE',
        }
        (work / 'reg_info.json').write_text(json.dumps(reg_info, indent=2))
        print(
            f"  [UNIVERSAL EXTRACTOR] TPS IoU={final_iou*100:.2f}%, Err={mean_edge_err_an:.2f}px, "
            f"min_det_j={min_det_j:.3f}, folded={folded_px}, maxZ={z_an.max():.1f}m | Status={reg_info['status']}"
        )
        BATCH_STATE[eid] = {'status': 'REGISTERED' if reg_pass else 'FAILED_PRE_RENDER_GATE', 'note': f"IoU={final_iou*100:.2f}%, detJ={min_det_j:.3f}"}
        return True

    # 4A. Plate-box-relative Main Neatline detection (fallback when running standalone notebook without repo checkout)
    dark = (gray < 148).astype(np.float32)
    row_ink = dark[:, pb_x0:pb_x1].mean(axis=1)
    col_ink = dark[pb_y0:pb_y1, :].mean(axis=0)

    ny0, s_top = find_strongest_line_window(row_ink, pb_y0 + pb_h * 0.005, pb_y0 + pb_h * 0.12, 0.30)
    ny1, s_bot = find_strongest_line_window(row_ink, pb_y0 + pb_h * 0.72,  pb_y0 + pb_h * 0.985, 0.30)
    nx0, s_lft = find_strongest_line_window(col_ink, pb_x0 + pb_w * 0.005, pb_x0 + pb_w * 0.12, 0.30)
    nx1, s_rgt = find_strongest_line_window(col_ink, pb_x0 + pb_w * 0.88,  pb_x0 + pb_w * 0.995, 0.30)
    print(f"  Detected Main Neatline (analysis px): x=[{nx0}..{nx1}] ({nx0/AW:.3f}..{nx1/AW:.3f}), y=[{ny0}..{ny1}] ({ny0/AH:.3f}..{ny1/AH:.3f})")
    print(f"  Line strengths: top={s_top:.2f}, bot={s_bot:.2f}, left={s_lft:.2f}, right={s_rgt:.2f}")

    # 4B. Extract Scanned Hero Island Silhouette in CIE-LAB inside Main Neatline
    lab = cv2.cvtColor(img_an, cv2.COLOR_RGB2LAB).astype(np.float32)
    paper_lab = cv2.cvtColor(np.uint8([[paper_rgb]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]

    dL = np.abs(lab[:, :, 0] - paper_lab[0])
    da = lab[:, :, 1] - paper_lab[1]
    db = lab[:, :, 2] - paper_lab[2]
    chroma_dist = np.sqrt(da**2 + db**2)
    color_dist  = np.sqrt((dL * 0.55)**2 + da**2 + db**2)

    inside_neat = np.zeros((AH, AW), dtype=np.uint8)
    pad_n = max(12, int(AW * 0.008))
    inside_neat[ny0 + pad_n : ny1 - pad_n, nx0 + pad_n : nx1 - pad_n] = 1

    ink_dense = cv2.GaussianBlur((gray < 165).astype(np.float32), (0, 0), 4.0)
    island_raw = ((color_dist > 7.5) | (chroma_dist > 5.8) | (ink_dense > 0.22)) & (inside_neat > 0)
    island_u8 = (island_raw.astype(np.uint8) * 255)

    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17))
    k_open  = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))
    island_clean = cv2.morphologyEx(island_u8, cv2.MORPH_CLOSE, k_close)
    island_clean = cv2.morphologyEx(island_clean, cv2.MORPH_OPEN, k_open)
    island_clean = (binary_fill_holes(island_clean > 0).astype(np.uint8) * 255)

    num_cc, labels_cc, stats_cc, _ = cv2.connectedComponentsWithStats(island_clean, connectivity=8)
    areas = stats_cc[1:, cv2.CC_STAT_AREA]
    hero_idx = 1 + int(np.argmax(areas))
    scan_island_mask = (labels_cc == hero_idx).astype(np.uint8)
    ys_i, xs_i = np.where(scan_island_mask > 0)
    print(f"  Scanned Hero Island silhouette: {scan_island_mask.mean()*100:.1f}% of sheet, bbox x=[{xs_i.min()}..{xs_i.max()}], y=[{ys_i.min()}..{ys_i.max()}]")

    # 4C. Load Official NAD83 Island Geometry (strictly filtered to target island!)
    coast_gj = json.loads((work / 'island_coast.geojson').read_text())
    wanted = set(s.lower() for s in cfg['island_filter'])
    geoms = []
    for feat in coast_gj.get('features', []):
        if not feat.get('geometry'):
            continue
        props = feat.get('properties') or {}
        isle = str(props.get('isle') or props.get('ISLE') or props.get('island') or props.get('NAME') or '').strip().lower()
        if isle in wanted:
            geoms.append(shape(feat['geometry']))
    assert len(geoms) > 0, f"No coastline geometries matched {wanted}"
    island_union = unary_union(geoms)
    minx, miny, maxx, maxy = island_union.bounds
    print(f"  NAD83 {cfg['crs']} Bounds: E=[{minx:.0f}..{maxx:.0f}] ({(maxx-minx)/1e3:.1f} km), N=[{miny:.0f}..{maxy:.0f}] ({(maxy-miny)/1e3:.1f} km)")

    # 4D. Coarse-to-Fine Affine Registration (UTM -> Analysis Pixels) maximizing IoU + Chamfer Edge
    OPT_W = 900
    opt_scale = OPT_W / AW
    OPT_H = int(round(AH * opt_scale))
    tgt_mask = cv2.resize(scan_island_mask, (OPT_W, OPT_H), interpolation=cv2.INTER_NEAREST) > 0
    tgt_edges = cv2.Canny((tgt_mask.astype(np.uint8) * 255), 50, 150) > 0
    tgt_dt = distance_transform_edt(~tgt_edges).astype(np.float32)

    utm_w = maxx - minx
    utm_h = maxy - miny
    tpl_w = 800
    tpl_h = max(16, int(round(tpl_w * utm_h / utm_w)))
    tpl_tr = from_bounds(minx, miny, maxx, maxy, tpl_w, tpl_h)
    tpl_mask = rasterize([(mapping(island_union), 1)], out_shape=(tpl_h, tpl_w), transform=tpl_tr, fill=0, dtype='uint8')
    tpl_edges = cv2.Canny(tpl_mask * 255, 50, 150) > 0

    sx0 = (xs_i.max() - xs_i.min()) * opt_scale / tpl_w
    sy0 = (ys_i.max() - ys_i.min()) * opt_scale / tpl_h
    s0 = 0.5 * (sx0 + sy0)
    cx_t = 0.5 * (xs_i.min() + xs_i.max()) * opt_scale
    cy_t = 0.5 * (ys_i.min() + ys_i.max()) * opt_scale

    def make_M(params):
        sx, sy, deg, tx, ty = params
        rad = math.radians(deg)
        ca, sa = math.cos(rad), math.sin(rad)
        a00, a01 = sx * ca, -sy * sa
        a10, a11 = sx * sa,  sy * ca
        cx0, cy0 = tpl_w * 0.5, tpl_h * 0.5
        b0 = (cx_t + tx) - (a00 * cx0 + a01 * cy0)
        b1 = (cy_t + ty) - (a10 * cx0 + a11 * cy0)
        return np.array([[a00, a01, b0], [a10, a11, b1]], dtype=np.float32)

    def loss_fn(params):
        sx, sy, deg, tx, ty = params
        if sx <= 0.1 or sy <= 0.1 or abs(deg) > 8.0 or abs(sx/sy - 1.0) > 0.08:
            return 1e6
        M = make_M(params)
        warped = cv2.warpAffine(tpl_mask, M, (OPT_W, OPT_H), flags=cv2.INTER_NEAREST) > 0
        inter = np.logical_and(warped, tgt_mask).sum()
        union = np.logical_or(warped, tgt_mask).sum()
        iou = inter / max(1, union)
        w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M, (OPT_W, OPT_H), flags=cv2.INTER_NEAREST) > 0
        edge_dist = float(tgt_dt[w_edge].mean()) if w_edge.any() else 50.0
        return (1.0 - iou) * 100.0 + edge_dist * 0.45

    best_p, best_v = [s0, s0, 0.0, 0.0, 0.0], 1e9
    for deg in (-2.0, -1.0, 0.0, 1.0, 2.0):
        for mult in (0.97, 1.0, 1.03):
            p = [s0 * mult, s0 * mult, deg, 0.0, 0.0]
            v = loss_fn(p)
            if v < best_v:
                best_v, best_p = v, p

    res = minimize(loss_fn, best_p, method='Powell', options={'xtol': 1e-4, 'ftol': 1e-4, 'maxiter': 1500})
    opt_params = [float(x) for x in res.x]
    M_opt = make_M(opt_params)

    warped_opt = cv2.warpAffine(tpl_mask, M_opt, (OPT_W, OPT_H), flags=cv2.INTER_NEAREST) > 0
    final_iou = float(np.logical_and(warped_opt, tgt_mask).sum() / max(1, np.logical_or(warped_opt, tgt_mask).sum()))
    w_edge = cv2.warpAffine(tpl_edges.astype(np.uint8), M_opt, (OPT_W, OPT_H), flags=cv2.INTER_NEAREST) > 0
    mean_edge_err_an = float(tgt_dt[w_edge].mean() / opt_scale) if w_edge.any() else 99.0
    print(f"  Registration Locked! IoU = {final_iou*100:.2f}%, Mean Coastline Error = {mean_edge_err_an:.2f} px (on {AW}px grid)")

    M_tpl_to_an = M_opt.copy() / opt_scale
    A_utm_to_tpl = np.array([
        [tpl_w / utm_w, 0.0, -minx * tpl_w / utm_w],
        [0.0, -tpl_h / utm_h,  maxy * tpl_h / utm_h],
        [0.0, 0.0, 1.0]
    ], dtype=np.float64)
    M_3x3 = np.vstack([M_tpl_to_an.astype(np.float64), [0.0, 0.0, 1.0]])
    UTM_TO_AN = M_3x3 @ A_utm_to_tpl
    AN_TO_UTM = np.linalg.inv(UTM_TO_AN)

    m_per_an_px = float(math.hypot(AN_TO_UTM[0, 0], AN_TO_UTM[1, 0]))
    sheet_width_km = (m_per_an_px * AW) / 1000.0
    sheet_height_km = (m_per_an_px * AH) / 1000.0
    print(f"  Plate true scale: {m_per_an_px:.2f} m/analysis-px -> sheet span = {sheet_width_km:.2f} x {sheet_height_km:.2f} km")

    # 4E. Stream USGS 3DEP 1/3-arcsecond (~10m) DEM and warp directly into exact vintage plate grid!
    nad83_mask_an = cv2.warpAffine(tpl_mask, M_tpl_to_an.astype(np.float32), (AW, AH), flags=cv2.INTER_NEAREST) > 0
    np.save(work / 'island_mask_analysis.npy', nad83_mask_an.astype(np.uint8))

    dem_utm_w = min(4000, max(2000, int(round(utm_w / 12.0))))
    dem_utm_h = max(16, int(round(dem_utm_w * utm_h / utm_w)))
    dem_tr = from_bounds(minx, miny, maxx, maxy, dem_utm_w, dem_utm_h)
    z_utm = np.full((dem_utm_h, dem_utm_w), -9999.0, dtype=np.float32)

    T_inv = Transformer.from_crs(cfg['crs'], 'EPSG:4269', always_xy=True)
    lon0, lat0, lon1, lat1 = T_inv.transform_bounds(minx, miny, maxx, maxy)
    print(f"  Streaming USGS 3DEP 10m tiles {cfg['dem_tiles']} into {dem_utm_w}x{dem_utm_h} UTM grid...")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        for tile in cfg['dem_tiles']:
            turl = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
            with rasterio.open(turl) as d:
                bb = (max(lon0 - 0.02, d.bounds.left), max(lat0 - 0.02, d.bounds.bottom),
                      min(lon1 + 0.02, d.bounds.right), min(lat1 + 0.02, d.bounds.top))
                if bb[0] >= bb[2] or bb[1] >= bb[3]:
                    continue
                win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                src_arr = d.read(1, window=win)
                reproject(
                    src_arr, z_utm,
                    src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                    dst_transform=dem_tr, dst_crs=cfg['crs'], dst_nodata=-9999.0,
                    resampling=Resampling.bilinear, init_dest_nodata=False
                )

    z_utm = np.where(z_utm < -100, 0.0, np.maximum(z_utm, 0.0))
    S_dem_to_tpl = np.array([[tpl_w / dem_utm_w, 0, 0], [0, tpl_h / dem_utm_h, 0], [0, 0, 1]], dtype=np.float64)
    M_dem_to_an = (M_3x3 @ S_dem_to_tpl)[:2, :].astype(np.float32)
    z_an = cv2.warpAffine(z_utm, M_dem_to_an, (AW, AH), flags=cv2.INTER_LINEAR, borderValue=0.0)
    z_an = gaussian_filter(z_an, sigma=0.45) * nad83_mask_an.astype(np.float32)
    np.save(work / 'island_dem_analysis.npy', z_an.astype(np.float32))
    print(f"  Warped 3DEP DEM onto untouched vintage plate: max elev = {z_an.max():.1f} m")

    # 4F. Save QA Proof 01: Registration Overlay
    qa_reg = img_an.copy()
    cv2.rectangle(qa_reg, (nx0, ny0), (nx1, ny1), (255, 60, 180), 4)
    shore_cnts, _ = cv2.findContours(nad83_mask_an.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(qa_reg, shore_cnts, -1, (0, 240, 255), 3)
    Image.fromarray(qa_reg).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
        drive_out / 'qa' / 'qa_01_registration_check.jpg', quality=90
    )

    reg_info = {
        'neatline_an': [int(nx0), int(ny0), int(nx1), int(ny1)],
        'iou': round(final_iou, 4),
        'mean_edge_error_an_px': round(mean_edge_err_an, 2),
        'm_per_an_px': round(m_per_an_px, 4),
        'sheet_width_km': round(sheet_width_km, 3),
        'sheet_height_km': round(sheet_height_km, 3),
        'max_elev_m': round(float(z_an.max()), 1),
        'utm_to_an': UTM_TO_AN.tolist(),
        'status': 'PASS' if (final_iou >= 0.97 and mean_edge_err_an <= 6.0) else 'REVIEW_NEEDED',
    }
    (work / 'reg_info.json').write_text(json.dumps(reg_info, indent=2))
    print(f"  Saved QA 01 -> {drive_out / 'qa' / 'qa_01_registration_check.jpg'} | Status: {reg_info['status']}")
    BATCH_STATE[eid] = {'status': 'REGISTERED', 'note': f"IoU={final_iou*100:.1f}%, maxZ={z_an.max():.0f}m"}
    return True

for eid in EDITIONS_TO_RUN:
    run_stage4_register_dem(CONFIGS[eid])
""")

code("""
# ==============================================================================
# 5. WEAPONS-GRADE 3D POP-OFF EXTRACTOR (ALL TILES + INSETS W/ LOCAL 3DEP DEM
#    + FULL-WIDTH & MINI VOLCANIC CROSS-SECTIONS + SAM 2.1 ON L4 GPU!)
# ==============================================================================
import json, math
import numpy as np
import cv2
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from pyproj import Transformer
from scipy.ndimage import binary_fill_holes, gaussian_filter
from PIL import Image
from pathlib import Path

def box_border_completeness(dark_u8: np.ndarray, x: int, y: int, w: int, h: int) -> float:
    \"\"\"Fraction of a rectangle's 4 border sides that exhibit dark ink (within +-2 px).\"\"\"
    H, W = dark_u8.shape
    t = 2
    top   = dark_u8[max(0, y-t):min(H, y+t+1), max(0, x):min(W, x+w)].max(axis=0).mean() if w > 2 else 0.0
    bot   = dark_u8[max(0, y+h-t):min(H, y+h+t+1), max(0, x):min(W, x+w)].max(axis=0).mean() if w > 2 else 0.0
    left  = dark_u8[max(0, y):min(H, y+h), max(0, x-t):min(W, x+t+1)].max(axis=1).mean() if h > 2 else 0.0
    right = dark_u8[max(0, y):min(H, y+h), max(0, x+w-t):min(W, x+w+t+1)].max(axis=1).mean() if h > 2 else 0.0
    return float(0.25 * (top + bot + left + right))

def dedup_boxes(box_list, iou_thr=0.35):
    \"\"\"Non-maximum suppression keeping highest-score/area rectangles.\"\"\"
    box_list = sorted(box_list, key=lambda b: b[4], reverse=True)
    kept = []
    for x, y, w, h, score in box_list:
        ok = True
        for kx, ky, kw, kh in kept:
            ix0, iy0 = max(x, kx), max(y, ky)
            ix1, iy1 = min(x + w, kx + kw), min(y + h, ky + kh)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                if inter / max(1, min(w * h, kw * kh)) > iou_thr:
                    ok = False
                    break
        if ok:
            kept.append((int(x), int(y), int(w), int(h)))
    return kept

def split_stacked_column(dark_u8: np.ndarray, x: int, y: int, w: int, h: int):
    \"\"\"Split vertically stacked stratigraphic column boxes along internal horizontal ink lines.\"\"\"
    if h < 34 or w < 14:
        return [(x, y, w, h)]
    roi = dark_u8[y:y+h, x:x+w]
    row_cov = roi.mean(axis=1)
    # Internal horizontal rules spanning >72% of column width
    div_rows = [r for r in range(8, h - 8) if row_cov[r] > 0.72]
    if not div_rows:
        return [(x, y, w, h)]
    # Collapse contiguous divider rows into split centers
    splits = [0]
    cur = [div_rows[0]]
    for r in div_rows[1:]:
        if r <= cur[-1] + 3:
            cur.append(r)
        else:
            splits.append(int(np.mean(cur)))
            cur = [r]
    splits.append(int(np.mean(cur)))
    splits.append(h)
    pieces = []
    for a, b in zip(splits[:-1], splits[1:]):
        if (b - a) >= 10:
            pieces.append((x, y + a, w, b - a))
    return pieces if len(pieces) > 1 else [(x, y, w, h)]

def stream_inset_3dep_dem(cfg: dict, wgs84_bounds: list, out_w: int, out_h: int) -> np.ndarray:
    \"\"\"Stream local USGS 3DEP 1/3-arcsec (~10m) DEM for a detail inset box!\"\"\"
    lon0, lat0, lon1, lat1 = [float(v) for v in wgs84_bounds]
    t_fwd = Transformer.from_crs('EPSG:4326', cfg['crs'], always_xy=True)
    e0, n0, e1, n1 = t_fwd.transform_bounds(lon0, lat0, lon1, lat1)
    dst_tr = from_bounds(e0, n0, e1, n1, out_w, out_h)
    z_out = np.full((out_h, out_w), -9999.0, dtype=np.float32)

    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        for tile in cfg['dem_tiles']:
            turl = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
            with rasterio.open(turl) as d:
                bb = (max(lon0 - 0.01, d.bounds.left), max(lat0 - 0.01, d.bounds.bottom),
                      min(lon1 + 0.01, d.bounds.right), min(lat1 + 0.01, d.bounds.top))
                if bb[0] >= bb[2] or bb[1] >= bb[3]:
                    continue
                win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                src_arr = d.read(1, window=win)
                reproject(
                    src_arr, z_out,
                    src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                    dst_transform=dst_tr, dst_crs=cfg['crs'], dst_nodata=-9999.0,
                    resampling=Resampling.bilinear, init_dest_nodata=False
                )
    return np.where(z_out < -100, 0.0, np.maximum(z_out, 0.0)).astype(np.float32)

def refine_profile_with_sam2(sam_model, roi_rgb: np.ndarray, seed_u8: np.ndarray, boxes_local: list) -> np.ndarray:
    \"\"\"Refine volcanic cross-section horizons & magma domes via SAM 2.1 positive/negative prompts.\"\"\"
    if sam_model is None or not boxes_local:
        return seed_u8
    try:
        sam_out = np.zeros_like(seed_u8)
        rh, rw = roi_rgb.shape[:2]
        for bx, by, bw, bh in boxes_local:
            sub = seed_u8[by:by+bh, bx:bx+bw]
            ys_p, xs_p = np.where(sub > 0)
            if len(xs_p) < 16:
                continue
            idx_sel = np.linspace(0, len(xs_p) - 1, min(12, len(xs_p))).astype(int)
            pos_pts = [[int(bx + xs_p[j]), int(by + ys_p[j])] for j in idx_sel]
            neg_y = max(2, by - 7)
            neg_pts = [[int(bx + bw * f), neg_y] for f in (0.12, 0.30, 0.50, 0.70, 0.88)]
            pts = pos_pts + neg_pts
            lbls = [1] * len(pos_pts) + [0] * len(neg_pts)
            res_s = sam_model.predict(
                roi_rgb,
                bboxes=[[max(0, bx - 4), max(0, by - 4), min(rw - 1, bx + bw + 4), min(rh - 1, by + bh + 4)]],
                points=[pts], labels=[lbls], verbose=False
            )
            if res_s and res_s[0].masks is not None and len(res_s[0].masks.data) > 0:
                m = (res_s[0].masks.data[0].cpu().numpy() > 0.5).astype(np.uint8) * 255
                # Conservative intersection keeps jagged peaks & red magma while blocking sky/text leaks
                guard = cv2.dilate(seed_u8, np.ones((11, 11), np.uint8))
                sam_out = np.maximum(sam_out, cv2.bitwise_and(m, guard))
        if sam_out.sum() > seed_u8.sum() * 0.45:
            return sam_out
    except Exception as e:
        print(f"    SAM 2.1 cross-section refinement fallback ({e})")
    return seed_u8

def run_stage5_extract_3d(cfg: dict) -> bool:
    eid = cfg['edition_id']
    if BATCH_STATE[eid]['status'] == 'SKIPPED_GATED_SOURCE':
        print(f"[CELL 5] Skipping {eid} (source scan not cached yet).")
        return False

    work = WORK_ROOT / eid
    drive_out = DRIVE_ROOT / 'vintage-relief' / eid
    meta = json.loads((work / 'sheet_meta.json').read_text())
    reg  = json.loads((work / 'reg_info.json').read_text())
    AW, AH = meta['analysis_w'], meta['analysis_h']

    # HARD PRE-RENDER REGISTRATION & DIFFEOMORPHISM GATE (NEVER waste GPU rendering misaligned terrain!)
    if cfg.get('enforce_qa_gate', True):
        if (
            reg.get('status') != 'PASS'
            or int(reg.get('folded_pixels', 0)) > 0
            or float(reg.get('min_jacobian_det', 0.0)) < 0.25
        ):
            print("!" * 78)
            print(f"PRE-RENDER GATE BLOCKED BLENDER CYCLES FOR {eid}:")
            print(f"  status={reg.get('status')}, IoU={reg.get('iou')}, min_det_j={reg.get('min_jacobian_det')}, folded={reg.get('folded_pixels')}")
            print("  Fix registration/masks before burning L4 GPU Cycles compute!")
            print("!" * 78)
            BATCH_STATE[eid] = {'status': 'BLOCKED_PRE_RENDER_GATE', 'note': f"IoU={reg.get('iou')}, detJ={reg.get('min_jacobian_det')}"}
            return False
    nx0, ny0, nx1, ny1 = reg['neatline_an']
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box_an']
    paper_rgb = np.array(meta['paper_rgb'], dtype=np.float32)

    print("\\n" + "=" * 78)
    print(f"[CELL 5] MULTI-PASS 3D EXTRACTION + INSET DEM + SAM 2.1: {eid}")
    print("=" * 78)

    img_an = np.asarray(Image.open(work / 'plate_analysis.png').convert('RGB'), dtype=np.uint8)
    # Fast-path: consume unified zero-hardcoding masks produced by `universal_vintage_extractor` in Cell 4!
    univ_json = work / 'universal_extraction.json'
    if univ_json.exists() and (work / 'universal_tiles_mask.npy').exists():
        u_meta = json.loads(univ_json.read_text())
        nad83_mask = np.load(work / 'island_mask_analysis.npy') > 0
        tile_mask = np.load(work / 'universal_tiles_mask.npy').astype(np.uint8)
        inset_mask = np.load(work / 'universal_inset_mask.npy').astype(np.uint8)
        profile_mask = np.load(work / 'universal_cross_section_mask.npy').astype(np.uint8)
        mini_profile_mask = np.load(work / 'universal_mini_cross_section_mask.npy').astype(np.uint8) if (work / 'universal_mini_cross_section_mask.npy').exists() else np.zeros((AH, AW), dtype=np.uint8)
        inset_dem_an = np.zeros((AH, AW), dtype=np.float32)
        inset_boxes = [tuple(b) for b in u_meta.get('insets_boxes', [])]
        inset_polys = [list(p) for p in (u_meta.get('insets_polygons') or [])]
        symbol_tiles_boxes = [list(b) for b in u_meta.get('symbol_tiles', [])]
        rock_swatches_boxes = [list(b) for b in u_meta.get('rock_swatches', [])]
        # Honor `has_3d_tiles: false` cleanly (prevents phantom cards over REFERENCE / BOUNDARIES diagrams!)
        if not cfg.get('has_3d_tiles', True):
            symbol_tiles_boxes = []
            rock_swatches_boxes = []
        if not cfg.get('has_3d_insets', True):
            inset_boxes = []
            inset_polys = []
        # On Mode B inland plates, drop any spurious tile/swatch candidate sitting inside solid mapped terrain_mask
        # (e.g. an isolated red rock pocket at the top-left of Glacier) so ONLY true margin legend cards extrude!
        if cfg.get('registration_mode', 'island') == 'inland':
            def _outside_terrain(blist):
                kept = []
                for b in blist:
                    bx, by, bw, bh = [int(v) for v in b]
                    sub_t = nad83_mask[max(0, by):min(AH, by + bh), max(0, bx):min(AW, bx + bw)]
                    if sub_t.size == 0 or float(sub_t.mean()) <= 0.30:
                        kept.append(b)
                return kept
            symbol_tiles_boxes = _outside_terrain(symbol_tiles_boxes)
            rock_swatches_boxes = _outside_terrain(rock_swatches_boxes)
        tile_boxes = [tuple(b) for b in (symbol_tiles_boxes + rock_swatches_boxes)]
        inset_dem_matches = []

        # Universal 4-sided ink-locked extractor for contiguous stepped hypsometric / bathymetric tint bars!
        stepped_tint_resolved = []
        _st_bars_cfg = cfg.get('stepped_tint_bars') or []
        if _st_bars_cfg:
            _raw_w5, _raw_h5 = meta.get('raw_wh', [AW, AH])
            _tx0_5, _ty0_5, _tx1_5, _ty1_5 = meta.get('trim_box_raw', [0, 0, _raw_w5, _raw_h5])
            _tw_5, _th_5 = max(1.0, float(_tx1_5 - _tx0_5)), max(1.0, float(_ty1_5 - _ty0_5))
            _pb_w5, _pb_h5 = max(1.0, float(pb_x1 - pb_x0)), max(1.0, float(pb_y1 - pb_y0))
            def _rn5(ur, vr):
                return (float(pb_x0) + ((float(ur)*float(_raw_w5) - float(_tx0_5))/_tw_5)*_pb_w5,
                        float(pb_y0) + ((float(vr)*float(_raw_h5) - float(_ty0_5))/_th_5)*_pb_h5)
            _gray_an5 = cv2.cvtColor(img_an, cv2.COLOR_RGB2GRAY).astype(np.float32)
            _chroma_an5 = (img_an.max(axis=2).astype(np.float32) - img_an.min(axis=2).astype(np.float32))
            _black_an5 = (_gray_an5 < 140.0) & (_chroma_an5 < 32.0)
            for _sb in _st_bars_cfg:
                _rx0, _ry0 = _rn5(_sb['region_raw_norm'][0], _sb['region_raw_norm'][1])
                _rx1, _ry1 = _rn5(_sb['region_raw_norm'][2], _sb['region_raw_norm'][3])
                _ix0, _iy0 = max(0, int(round(_rx0))), max(0, int(round(_ry0)))
                _ix1, _iy1 = min(AW, int(round(_rx1))), min(AH, int(round(_ry1)))
                _roi_g = _gray_an5[_iy0:_iy1, _ix0:_ix1]
                _roi_b = _black_an5[_iy0:_iy1, _ix0:_ix1]
                _rh, _rw = _roi_g.shape[:2]
                _n_bands = int(_sb['expected_bands'])
                # Detect horizontal black ink divider lines across interior 50% width using neutral black ink (immune to colored fills!)
                _mid_x0, _mid_x1 = int(_rw * 0.28), int(_rw * 0.72)
                _row_dark = _roi_b[:, _mid_x0:_mid_x1].mean(axis=1)
                _hline_rows = np.where(_row_dark > 0.35)[0]
                if len(_hline_rows) < 2:
                    _row_dark = (_roi_g[:, _mid_x0:_mid_x1] < 145.0).mean(axis=1)
                    _hline_rows = np.where(_row_dark > 0.40)[0]
                if len(_hline_rows) >= 2:
                    _yt = int(_hline_rows[0])
                    _yb = int(_hline_rows[-1])
                else:
                    _yt, _yb = int(_rh * 0.05), int(_rh * 0.95)
                # Global vertical rail peaks in neutral black ink (immune to purple/deep-blue colored tint interiors!)
                _band_b = _roi_b[_yt + 3:max(_yt + 4, _yb - 3), :]
                _col_b = _band_b.mean(axis=0)
                _l_lim = max(4, int(_rw * 0.40))
                _r_lim = min(_rw - 4, int(_rw * 0.60))
                _lx_peak = int(np.argmax(_col_b[:_l_lim]))
                _rx_peak = _r_lim + int(np.argmax(_col_b[_r_lim:]))
                # Fit exact per-row tilted rails strictly within +-6px of the global black ink rail peaks!
                _ly_pts, _lx_pts, _ry_pts, _rx_pts = [], [], [], []
                for _yy in range(_yt + 3, max(_yt + 4, _yb - 3)):
                    _w_l0, _w_l1 = max(0, _lx_peak - 6), min(_rw, _lx_peak + 7)
                    _w_r0, _w_r1 = max(0, _rx_peak - 6), min(_rw, _rx_peak + 7)
                    _sl = _roi_g[_yy, _w_l0:_w_l1]
                    _sr = _roi_g[_yy, _w_r0:_w_r1]
                    if _sl.size > 0 and float(_sl.min()) < 155.0:
                        _lx_pts.append(float(_w_l0 + int(np.argmin(_sl))))
                        _ly_pts.append(float(_yy))
                    if _sr.size > 0 and float(_sr.min()) < 155.0:
                        _rx_pts.append(float(_w_r0 + int(np.argmin(_sr))))
                        _ry_pts.append(float(_yy))
                if len(_lx_pts) >= 10:
                    _ml, _bl = np.polyfit(_ly_pts, _lx_pts, 1)
                else:
                    _ml, _bl = 0.0, float(_lx_peak)
                if len(_rx_pts) >= 10:
                    _mr, _br = np.polyfit(_ry_pts, _rx_pts, 1)
                else:
                    _mr, _br = 0.0, float(_rx_peak)
                # Snap all N+1 horizontal divider lines within +-5px of uniform spacing!
                _y_divs = []
                for _k in range(_n_bands + 1):
                    _y_exp = _yt + (_yb - _yt) * (_k / float(_n_bands))
                    _lo = max(0, int(round(_y_exp)) - 5)
                    _hi = min(_rh - 1, int(round(_y_exp)) + 5)
                    _best_y = _lo + int(np.argmax(_row_dark[_lo:_hi + 1])) if _hi >= _lo else int(round(_y_exp))
                    _y_divs.append(float(_best_y))
                _bands_out = []
                _dir = str(_sb.get('direction', 'ascending')).lower()
                _zmin = float(_sb.get('z_min_km', 0.35))
                _zmax = float(_sb.get('z_max_km', 4.2))
                for _bi in range(_n_bands):
                    _y0_l, _y1_l = _y_divs[_bi], _y_divs[_bi + 1]
                    _ym_l = 0.5 * (_y0_l + _y1_l)
                    _x0_l = _ml * _ym_l + _bl
                    _x1_l = _mr * _ym_l + _br
                    if _dir == 'ascending':
                        _t = float(_n_bands - 1 - _bi) / float(max(1, _n_bands - 1))
                        _z_km = _zmin + (_zmax - _zmin) * _t
                    else:
                        _t = float(_bi) / float(max(1, _n_bands - 1))
                        _z_km = -(_zmin + (_zmax - _zmin) * _t)
                    _bands_out.append({
                        'band_idx': _bi,
                        'box_an': [int(round(_ix0 + _x0_l)), int(round(_iy0 + _y0_l)),
                                   max(2, int(round(_x1_l - _x0_l))), max(2, int(round(_y1_l - _y0_l)))],
                        'z_km': round(float(_z_km), 4),
                    })
                stepped_tint_resolved.append({
                    'id': _sb['id'],
                    'direction': _dir,
                    'expected_bands': _n_bands,
                    'detected_bands': len(_bands_out),
                    'bands': _bands_out,
                })
                print(f"  [STEPPED TINT BAR] {_sb['id']} ({_dir}): snapped {len(_bands_out)}/{_n_bands} bands (z=[{_bands_out[0]['z_km']:+.2f}..{_bands_out[-1]['z_km']:+.2f}] km)")
        (work / 'stepped_tint_bars_resolved.json').write_text(json.dumps(stepped_tint_resolved, indent=2))

        # Save exact rectangular card boxes for Blender crisp 3D beveled card geometry (`Carto_3D_Cards`)
        # Also export `editor/card_boxes_auto.json` + `editor/plate_editor_bg.jpg` to Drive for 2-minute mobile cleanup,
        # and automatically honor `card_boxes_override.json` in Drive if the owner uploaded cleaned-up boxes!
        _ed_dir = drive_out / 'editor'
        _ed_dir.mkdir(parents=True, exist_ok=True)
        _auto_payload = {
            'edition_id': eid,
            'image_size': [int(AW), int(AH)],
            'symbol_tiles': symbol_tiles_boxes,
            'rock_swatches': rock_swatches_boxes,
            'insets_boxes': [list(b) for b in inset_boxes],
            'insets_polygons': [list(p) for p in inset_polys],
        }
        (_ed_dir / 'card_boxes_auto.json').write_text(json.dumps(_auto_payload, indent=2))
        _bg_s = min(1.0, 2400.0 / float(max(AW, AH)))
        Image.fromarray(img_an).resize((int(round(AW * _bg_s)), int(round(AH * _bg_s))), Image.Resampling.LANCZOS).save(
            _ed_dir / 'plate_editor_bg.jpg', quality=90
        )

        _active_payload = _auto_payload
        for _ov_path in (drive_out / 'card_boxes_override.json', _ed_dir / 'card_boxes_override.json'):
            if _ov_path.exists():
                _ov = json.loads(_ov_path.read_text())
                _src_w, _src_h = _ov.get('image_size', [AW, AH])
                _sx, _sy = float(AW) / float(_src_w), float(AH) / float(_src_h)
                def _resc(lst):
                    return [[int(round(b[0]*_sx)), int(round(b[1]*_sy)), max(1, int(round(b[2]*_sx))), max(1, int(round(b[3]*_sy)))] for b in (lst or [])]
                def _resc_p(plist):
                    return [[[int(round(pt[0]*_sx)), int(round(pt[1]*_sy))] for pt in poly] for poly in (plist or [])]
                _active_payload = {
                    'edition_id': eid,
                    'image_size': [int(AW), int(AH)],
                    'symbol_tiles': _resc(_ov.get('symbol_tiles', [])),
                    'rock_swatches': _resc(_ov.get('rock_swatches', [])),
                    'insets_boxes': _resc(_ov.get('insets_boxes', [])),
                    'insets_polygons': _resc_p(_ov.get('insets_polygons', [])),
                }
                symbol_tiles_boxes = _active_payload['symbol_tiles']
                rock_swatches_boxes = _active_payload['rock_swatches']
                inset_boxes = [tuple(b) for b in _active_payload['insets_boxes']]
                inset_polys = _active_payload['insets_polygons']
                tile_boxes = [tuple(b) for b in (symbol_tiles_boxes + rock_swatches_boxes)]
                print(f"  [BOX OVERRIDE] Loaded owner-cleaned boxes from {_ov_path} (T={len(symbol_tiles_boxes)}, S={len(rock_swatches_boxes)}, I={len(inset_boxes)})")
                break
        (work / 'card_boxes.json').write_text(json.dumps(_active_payload, indent=2))

        # Rebuild tile_mask (and inset_mask if overridden) strictly from final filtered/overridden boxes
        # so qa_02_3d_mask_overlay.jpg and mask_tiles_an.npy stay 100% consistent with Carto_3D_Cards!
        tile_mask = np.zeros((AH, AW), dtype=np.uint8)
        for bx, by, bw, bh in tile_boxes:
            tile_mask[max(0, int(by)):min(AH, int(by + bh)), max(0, int(bx)):min(AW, int(bx + bw))] = 255
        if _active_payload is not _auto_payload:
            inset_mask = np.zeros((AH, AW), dtype=np.uint8)
            if inset_polys:
                for poly in inset_polys:
                    cv2.fillPoly(inset_mask, [np.array(poly, dtype=np.int32)], 255)
            else:
                for bx, by, bw, bh in inset_boxes:
                    inset_mask[max(0, int(by)):min(AH, int(by + bh)), max(0, int(bx)):min(AW, int(bx + bw))] = 255

        np.save(work / 'mask_tiles_an.npy',        tile_mask)
        np.save(work / 'mask_insets_an.npy',       inset_mask)
        np.save(work / 'inset_dem_analysis.npy',   inset_dem_an)
        np.save(work / 'mask_profile_an.npy',      profile_mask)
        np.save(work / 'mask_mini_profile_an.npy', mini_profile_mask)

        overlay = img_an.astype(np.float32).copy()
        def _tint(arr, m, col, a=0.52):
            arr[m] = arr[m] * (1.0 - a) + np.array(col, dtype=np.float32) * a
        _tint(overlay, nad83_mask,            (40, 210, 120), 0.30)
        _tint(overlay, tile_mask > 0,         (255, 195, 0),  0.72)
        _tint(overlay, inset_mask > 0,        (235, 50, 220), 0.48)
        _tint(overlay, profile_mask > 0,      (0, 215, 255),  0.66)
        _tint(overlay, mini_profile_mask > 0, (0, 145, 255),  0.72)
        ov_u8 = np.clip(overlay, 0, 255).astype(np.uint8)
        for x, y, w, h in tile_boxes:
            cv2.rectangle(ov_u8, (x, y), (x + w, y + h), (255, 130, 0), 2)
        if inset_polys:
            for poly in inset_polys:
                cv2.polylines(ov_u8, [np.array(poly, dtype=np.int32)], True, (220, 0, 200), 4)
        else:
            for x, y, w, h in inset_boxes:
                cv2.rectangle(ov_u8, (x, y), (x + w, y + h), (220, 0, 200), 4)
        for _sb_res in stepped_tint_resolved:
            _col_sb = (255, 150, 0) if _sb_res['direction'] == 'ascending' else (0, 170, 255)
            for _bd in _sb_res['bands']:
                _bx, _by, _bw, _bh = _bd['box_an']
                cv2.rectangle(ov_u8, (_bx, _by), (_bx + _bw, _by + _bh), _col_sb, 2)
        if (work / 'inset_bathy_mask_an.npy').exists():
            _ib_m = np.load(work / 'inset_bathy_mask_an.npy') > 0
            _cnts_ib, _ = cv2.findContours(_ib_m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            cv2.drawContours(ov_u8, _cnts_ib, -1, (220, 0, 200), 3)
        Image.fromarray(ov_u8).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
            drive_out / 'qa' / 'qa_02_3d_mask_overlay.jpg', quality=90
        )
        mask_stats = {
            'extractor': 'universal_vintage_extractor',
            'symbol_tile_count': len(symbol_tiles_boxes),
            'rock_swatch_count': len(rock_swatches_boxes),
            'tile_count': len(tile_boxes),
            'inset_count': len(inset_boxes),
            'inset_dem_count': len(inset_dem_matches),
            'inset_dem_matches': inset_dem_matches,
            'profile_count': len(u_meta.get('cross_sections', [])),
            'profile_area_pct': round(float((profile_mask > 0).mean() * 100.0), 3),
            'mini_profile_count': len(u_meta.get('mini_sections', [])),
            'mini_profile_area_pct': round(float((mini_profile_mask > 0).mean() * 100.0), 3),
        }
        (work / 'mask_stats.json').write_text(json.dumps(mask_stats, indent=2))
        print(f"  [UNIVERSAL] Saved QA 02 -> {drive_out / 'qa' / 'qa_02_3d_mask_overlay.jpg'} | {mask_stats}")
        if BATCH_STATE[eid]['status'] != 'FAILED_PRE_RENDER_GATE':
            BATCH_STATE[eid] = {'status': 'MASKS_READY', 'note': f"sym={mask_stats['symbol_tile_count']}, rock={mask_stats['rock_swatch_count']}, xs={mask_stats['profile_count']}"}
        return True

    gray = cv2.cvtColor(img_an, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(img_an, cv2.COLOR_RGB2LAB).astype(np.float32)
    paper_lab = cv2.cvtColor(np.uint8([[paper_rgb]]), cv2.COLOR_RGB2LAB).astype(np.float32)[0, 0]

    dL = np.abs(lab[:, :, 0] - paper_lab[0])
    da = lab[:, :, 1] - paper_lab[1]
    db = lab[:, :, 2] - paper_lab[2]
    chroma_dist = np.sqrt(da**2 + db**2)
    color_dist  = np.sqrt((dL * 0.6)**2 + da**2 + db**2)
    red_magma   = np.maximum(da, 0.0)
    dark_u8     = (gray < 158).astype(np.uint8)

    nad83_mask = np.load(work / 'island_mask_analysis.npy') > 0
    k_excl = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (37, 37))
    island_excl = cv2.dilate(nad83_mask.astype(np.uint8), k_excl) > 0

    margin_zone = np.zeros((AH, AW), dtype=np.uint8)
    m_pad = 8
    margin_zone[ny0 + m_pad : ny1 - m_pad, nx0 + m_pad : nx1 - m_pad] = 1
    margin_zone[island_excl] = 0
    sheet_area = float(AW * AH)

    sam_model = GLOBAL_SAM_MODEL if cfg.get('use_sam2', False) else None

    # --------------------------------------------------------------------------
    # 5A. Framed 3D Detail Inset Maps + REAL LOCAL USGS 3DEP 10m DEM WARPING!
    # --------------------------------------------------------------------------
    inset_mask = np.zeros((AH, AW), dtype=np.uint8)
    inset_dem_an = np.zeros((AH, AW), dtype=np.float32)
    inset_boxes = []
    inset_dem_matches = []

    if cfg.get('has_3d_insets', False):
        edges = cv2.dilate(cv2.Canny(gray, 42, 125), np.ones((3, 3), np.uint8), iterations=1)
        edges[margin_zone == 0] = 0
        inset_cands = []
        cnts_i, _ = cv2.findContours(edges, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
        for c in cnts_i:
            x, y, w, h = cv2.boundingRect(c)
            area = float(w * h)
            frac = area / sheet_area
            if not (0.0040 <= frac <= 0.11):
                continue
            rect_fill = cv2.contourArea(c) / max(1.0, area)
            aspect = max(w / max(1.0, h), h / max(1.0, w))
            if rect_fill < 0.72 or aspect > 3.2:
                continue
            b_comp = box_border_completeness(dark_u8, x, y, w, h)
            ix0, iy0 = x + max(4, int(w * 0.08)), y + max(4, int(h * 0.08))
            ix1, iy1 = x + w - max(4, int(w * 0.08)), y + h - max(4, int(h * 0.08))
            if ix1 <= ix0 or iy1 <= iy0:
                continue
            mc = float(chroma_dist[iy0:iy1, ix0:ix1].mean())
            md_c = float(color_dist[iy0:iy1, ix0:ix1].mean())
            if mc >= 5.5 and md_c >= 7.5 and b_comp >= 0.55:
                inset_cands.append((x, y, w, h, area))

        inset_boxes = dedup_boxes(inset_cands, iou_thr=0.25)

        # Refine inset mask crisply + warp real local USGS 3DEP 10m DEM onto each matched inset plinth!
        for x, y, w, h in inset_boxes:
            cv2.rectangle(inset_mask, (x, y), (x + w, y + h), 255, -1)

        detail_insets_cfg = cfg.get('detail_insets') or []
        used_boxes = set()
        for ins in detail_insets_cfg:
            ex, ey = ins['expected_sheet_xy']
            tx, ty = ex * AW, ey * AH
            best_idx, best_d = None, 1e18
            for bi, (bx, by, bw, bh) in enumerate(inset_boxes):
                if bi in used_boxes:
                    continue
                d = math.hypot((bx + bw * 0.5) - tx, (by + bh * 0.5) - ty)
                if d < best_d:
                    best_d, best_idx = d, bi
            if best_idx is not None and best_d < max(AW, AH) * 0.25:
                used_boxes.add(best_idx)
                bx, by, bw, bh = inset_boxes[best_idx]
                pad_in = max(4, int(min(bw, bh) * 0.025))
                ix0, iy0 = bx + pad_in, by + pad_in
                ix1, iy1 = bx + bw - pad_in, by + bh - pad_in
                iw, ih = max(8, ix1 - ix0), max(8, iy1 - iy0)
                print(f"  Streaming local 3DEP 10m DEM for {ins['name']} -> box ({bx},{by},{bw}x{bh})...")
                z_local = stream_inset_3dep_dem(cfg, ins['wgs84_bounds'], iw, ih)
                # Keep ocean pixels inside inset flat at plinth top while steep ridges rise crisply!
                z_local = gaussian_filter(z_local, sigma=0.6)
                # Gentle edge taper inside the inset frame border
                feath_x = np.minimum(np.linspace(0, 1, iw), np.linspace(1, 0, iw)) * min(14.0, iw * 0.2)
                feath_y = np.minimum(np.linspace(0, 1, ih), np.linspace(1, 0, ih)) * min(14.0, ih * 0.2)
                taper = np.clip(feath_y[:, None], 0.0, 1.0) * np.clip(feath_x[None, :], 0.0, 1.0)
                rel_exag = float(cfg.get('inset_dem_exaggeration') or ins.get('relief_exaggeration', 2.8))
                inset_dem_an[iy0:iy1, ix0:ix1] = np.maximum(
                    inset_dem_an[iy0:iy1, ix0:ix1],
                    z_local * taper.astype(np.float32) * rel_exag
                )
                inset_dem_matches.append({
                    'id': ins['id'],
                    'name': ins['name'],
                    'box_an': [bx, by, bw, bh],
                    'max_local_elev_m': round(float(z_local.max()), 1),
                    'relief_exaggeration': rel_exag,
                })
                print(f"    -> Locked real 3DEP terrain onto plinth (max local elev = {z_local.max():.1f} m)")

    # --------------------------------------------------------------------------
    # 5B. Multi-Pass Legend Swatch Tile Extractor + SAM 2.1 Refinement
    #     Captures: (1) top EXPLANATION grid, (2) bottom-left stratigraphic columns,
    #     (3) wide horizontal rock strips, AND (4) narrow vertical swatch columns!
    # --------------------------------------------------------------------------
    tile_mask = np.zeros((AH, AW), dtype=np.uint8)
    tile_boxes = []

    if cfg.get('has_3d_tiles', True):
        # Pass 1: Bordered box/grid detector via horizontal + vertical line intersection
        h_lines = cv2.morphologyEx(dark_u8 * 255, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (13, 1)))
        v_lines = cv2.morphologyEx(dark_u8 * 255, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 11)))
        grid_mask = cv2.dilate(cv2.bitwise_or(h_lines, v_lines), np.ones((3, 3), np.uint8), iterations=1)
        grid_mask[margin_zone == 0] = 0

        # Pass 2: LAB chromatic + tinted rock-unit swatch blobs
        swatch_chroma = ((chroma_dist > 6.2) | (color_dist > 10.2)) & (margin_zone > 0)
        swatch_u8 = cv2.morphologyEx(swatch_chroma.astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        swatch_u8 = cv2.morphologyEx(swatch_u8, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))

        raw_tile_cands = []
        for src_u8, src_mode in ((grid_mask, 'grid'), (swatch_u8, 'chroma')):
            retr = cv2.RETR_TREE if src_mode == 'grid' else cv2.RETR_EXTERNAL
            cnts_t, _ = cv2.findContours(src_u8, retr, cv2.CHAIN_APPROX_SIMPLE)
            for c in cnts_t:
                bx, by, bw, bh = cv2.boundingRect(c)
                if bw < 11 or bh < 9 or (bw * bh) / sheet_area > 0.015:
                    continue
                # Split vertically stacked stratigraphic columns along internal horizontal rules!
                sub_boxes = split_stacked_column(dark_u8, bx, by, bw, bh) if (bh > bw * 1.15 and bh >= 34) else [(bx, by, bw, bh)]
                for x, y, w, h in sub_boxes:
                    area = float(w * h)
                    frac = area / sheet_area
                    if w < 11 or h < 9 or frac < 0.000035 or frac > 0.0068:
                        continue
                    # Skip anything inside a detected detail inset map
                    cx, cy = x + w * 0.5, y + h * 0.5
                    if any(ix - 3 <= cx <= ix + iw + 3 and iy - 3 <= cy <= iy + ih + 3 for ix, iy, iw, ih in inset_boxes):
                        continue

                    aspect_h = w / max(1.0, h)   # horizontal aspect (>1 = wide)
                    aspect_v = h / max(1.0, w)   # vertical aspect (>1 = tall)
                    max_asp = max(aspect_h, aspect_v)
                    b_comp = box_border_completeness(dark_u8, x, y, w, h)

                    ix0, iy0 = x + max(2, int(w * 0.14)), y + max(2, int(h * 0.14))
                    ix1, iy1 = x + w - max(2, int(w * 0.14)), y + h - max(2, int(h * 0.14))
                    if ix1 <= ix0 or iy1 <= iy0:
                        continue
                    mc = float(chroma_dist[iy0:iy1, ix0:ix1].mean())
                    md_c = float(color_dist[iy0:iy1, ix0:ix1].mean())
                    ink_f = float((gray[iy0:iy1, ix0:ix1] < 155).mean())

                    # Evaluate all 4 valid legend swatch archetypes:
                    is_compact_grid = (0.000035 <= frac <= 0.0035) and (max_asp <= 5.5)
                    is_strat_rect   = (0.00007  <= frac <= 0.0060) and (max_asp <= 8.5) and (b_comp >= 0.58)
                    is_wide_strip   = (aspect_h >= 2.8 and aspect_h <= 14.0) and (0.00010 <= frac <= 0.0065) and (mc >= 6.0 or b_comp >= 0.62)
                    is_vert_col     = (aspect_v >= 1.15 and aspect_v <= 9.5) and (0.00005 <= frac <= 0.0045) and (mc >= 6.5 or (b_comp >= 0.68 and md_c >= 8.0))

                    if not (is_compact_grid or is_strat_rect or is_wide_strip or is_vert_col):
                        continue

                    # Reject unframed pure text paragraphs (low chroma AND weak box border!)
                    has_geol_fill = (mc >= 5.2) or (b_comp >= 0.66 and (md_c >= 7.2 or ink_f >= 0.10))
                    if not has_geol_fill:
                        continue
                    if mc < 4.2 and b_comp < 0.62:
                        continue

                    # For chroma blobs, verify rectangularity (don't grab irregular cross-sections!)
                    if src_mode == 'chroma' and len(sub_boxes) == 1:
                        rect_fill = cv2.contourArea(c) / max(1.0, area)
                        if rect_fill < 0.64:
                            continue

                    score = area * (1.0 + 0.5 * b_comp + 0.04 * mc)
                    raw_tile_cands.append((x, y, w, h, score))

        tile_boxes = dedup_boxes(raw_tile_cands, iou_thr=0.30)

        for x, y, w, h in tile_boxes:
            cv2.rectangle(tile_mask, (x, y), (x + w, y + h), 255, -1)

        # Pass 4: Batched SAM 2.1 Box Refinement on L4 GPU (snaps tiles to exact ink borders!)
        if sam_model is not None and len(tile_boxes) > 0:
            try:
                sam_tile_mask = np.zeros_like(tile_mask)
                batch_sz = 32
                for i in range(0, len(tile_boxes), batch_sz):
                    chunk = tile_boxes[i:i+batch_sz]
                    bboxes = [[max(0, x-2), max(0, y-2), min(AW-1, x+w+2), min(AH-1, y+h+2)] for x, y, w, h in chunk]
                    res_t = sam_model.predict(img_an, bboxes=bboxes, verbose=False)
                    if res_t and res_t[0].masks is not None:
                        m_arr = res_t[0].masks.data.cpu().numpy()
                        for j, (x, y, w, h) in enumerate(chunk):
                            if j < len(m_arr):
                                m = (m_arr[j] > 0.5).astype(np.uint8)
                                # Snap cleanly inside slightly padded tile rectangle (prevents label bleed!)
                                box_m = np.zeros((AH, AW), dtype=np.uint8)
                                cv2.rectangle(box_m, (max(0, x-2), max(0, y-2)), (min(AW-1, x+w+2), min(AH-1, y+h+2)), 1, -1)
                                inter = cv2.bitwise_and(m, box_m)
                                fill = inter.sum() / max(1.0, float(w * h))
                                if fill >= 0.65:
                                    sam_tile_mask[inter > 0] = 255
                                else:
                                    cv2.rectangle(sam_tile_mask, (x, y), (x + w, y + h), 255, -1)
                if sam_tile_mask.sum() > tile_mask.sum() * 0.70:
                    tile_mask = sam_tile_mask
                    print(f"  SAM 2.1 refined {len(tile_boxes)} legend swatch tile masks on L4 GPU!")
            except Exception as e:
                print(f"  SAM 2.1 tile refinement fallback ({e}); keeping crisp CV rectangles.")

    print(f"  Detected 3D Legend Swatch Tiles: {len(tile_boxes)} | 3D Detail Insets: {len(inset_boxes)} (Local DEM locked: {len(inset_dem_matches)})")

    # --------------------------------------------------------------------------
    # 5C. Dual-Zone Volcanic Cross-Sections:
    #     Zone 1: Full-width bottom volcanic cross-section(s) below main neatline
    #     Zone 2: Mini horizontal cross-sections inside neatline (e.g. below Maui Insert A/B!)
    # --------------------------------------------------------------------------
    profile_mask = np.zeros((AH, AW), dtype=np.uint8)
    mini_profile_mask = np.zeros((AH, AW), dtype=np.uint8)

    # Zone 1: Full-width bottom margin below main neatline
    if cfg.get('has_bottom_cross_section', True) and (pb_y1 - ny1) > int(AH * 0.035):
        py0 = ny1 + 5
        py1 = min(AH - 6, pb_y1)
        px0 = max(6, nx0 - 12)
        px1 = min(AW - 6, nx1 + 12)
        if py1 > py0 + 16 and px1 > px0 + 40:
            strip_rgb    = img_an[py0:py1, px0:px1]
            strip_gray   = gray[py0:py1, px0:px1]
            strip_chroma = chroma_dist[py0:py1, px0:px1]
            strip_cdist  = color_dist[py0:py1, px0:px1]
            strip_red    = red_magma[py0:py1, px0:px1]

            strata_raw = ((strip_chroma > 6.2) | (strip_red > 8.5) | ((strip_cdist > 13.5) & (strip_gray < 172)))
            s_u8 = strata_raw.astype(np.uint8) * 255
            s_u8 = cv2.morphologyEx(s_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (11, 5)))
            s_u8 = cv2.morphologyEx(s_u8, cv2.MORPH_OPEN,  cv2.getStructuringElement(cv2.MORPH_RECT, (7, 5)))
            s_u8 = (binary_fill_holes(s_u8 > 0).astype(np.uint8) * 255)

            n_cc, lbl_cc, st_cc, _ = cv2.connectedComponentsWithStats(s_u8, connectivity=8)
            strip_clean = np.zeros_like(s_u8)
            min_prof_w = int((px1 - px0) * 0.08)
            prof_boxes_local = []
            for i in range(1, n_cc):
                bx, by, bw, bh, ba = st_cc[i]
                if bw >= min_prof_w and bh >= 10 and (bw / max(1, bh)) >= 2.8:
                    strip_clean[lbl_cc == i] = 255
                    prof_boxes_local.append((bx, by, bw, bh))

            if prof_boxes_local:
                strip_clean = refine_profile_with_sam2(sam_model, strip_rgb, strip_clean, prof_boxes_local)
                profile_mask[py0:py1, px0:px1] = strip_clean
                print(f"  Zone 1 Bottom Cross-Sections: {len(prof_boxes_local)} profile(s) captured (SAM 2.1={'ON' if sam_model else 'OFF'})")

    # Zone 2: Interior Mini Cross-Sections (especially beneath detail insets like Maui Insert A & B!)
    mini_search = np.zeros((AH, AW), dtype=np.uint8)
    for ix, iy, iw, ih in inset_boxes:
        sy0 = min(ny1 - 6, iy + ih + 4)
        sy1 = min(ny1 - 6, iy + ih + int(AH * 0.24))
        sx0 = max(nx0 + 6, ix - 20)
        sx1 = min(nx1 - 6, ix + iw + 20)
        if sy1 > sy0 + 12 and sx1 > sx0 + 30:
            mini_search[sy0:sy1, sx0:sx1] = 1

    # Also allow mini cross-sections when explicitly enabled even if inset bbox shifts
    if cfg.get('has_mini_cross_sections', False) and mini_search.sum() == 0:
        mini_search = margin_zone.copy()

    # Never overlap main island, inset boxes, or legend swatch tiles
    mini_search[island_excl] = 0
    mini_search[cv2.dilate(inset_mask, np.ones((7, 7), np.uint8)) > 0] = 0
    mini_search[cv2.dilate(tile_mask,  np.ones((5, 5), np.uint8)) > 0] = 0

    mini_count = 0
    if mini_search.sum() > 200:
        ys_m, xs_m = np.where(mini_search > 0)
        my0, my1 = int(ys_m.min()), int(ys_m.max()) + 1
        mx0, mx1 = int(xs_m.min()), int(xs_m.max()) + 1
        m_rgb    = img_an[my0:my1, mx0:mx1]
        m_gray   = gray[my0:my1, mx0:mx1]
        m_chroma = chroma_dist[my0:my1, mx0:mx1]
        m_cdist  = color_dist[my0:my1, mx0:mx1]
        m_red    = red_magma[my0:my1, mx0:mx1]
        m_zone   = mini_search[my0:my1, mx0:mx1] > 0

        m_raw = (((m_chroma > 6.0) | (m_red > 8.5) | ((m_cdist > 13.5) & (m_gray < 170))) & m_zone).astype(np.uint8) * 255
        m_raw = cv2.morphologyEx(m_raw, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 4)))
        m_raw = cv2.morphologyEx(m_raw, cv2.MORPH_OPEN,  cv2.getStructuringElement(cv2.MORPH_RECT, (5, 4)))
        m_raw = (binary_fill_holes(m_raw > 0).astype(np.uint8) * 255)

        n_mc, lbl_mc, st_mc, _ = cv2.connectedComponentsWithStats(m_raw, connectivity=8)
        m_clean = np.zeros_like(m_raw)
        m_boxes = []
        min_mw = max(45, int(AW * 0.032))
        for i in range(1, n_mc):
            bx, by, bw, bh, ba = st_mc[i]
            if bw >= min_mw and bh >= 10 and (bw / max(1, bh)) >= 2.6:
                m_clean[lbl_mc == i] = 255
                m_boxes.append((bx, by, bw, bh))
        if m_boxes:
            m_clean = refine_profile_with_sam2(sam_model, m_rgb, m_clean, m_boxes)
            mini_profile_mask[my0:my1, mx0:mx1] = m_clean
            mini_count = len(m_boxes)
            print(f"  Zone 2 Mini Cross-Sections: {mini_count} profile(s) captured beneath insets!")

    print(f"  Cross-Section Coverage -> Bottom: {(profile_mask > 0).mean()*100:.2f}% | Mini: {(mini_profile_mask > 0).mean()*100:.2f}%")

    # Save exact rectangular card boxes + masks for Blender Cell 7 (`Carto_3D_Cards`)
    (work / 'card_boxes.json').write_text(json.dumps({
        'edition_id': eid,
        'image_size': [int(AW), int(AH)],
        'symbol_tiles': [list(b) for b in tile_boxes],
        'rock_swatches': [],
        'insets_boxes': [list(b) for b in inset_boxes],
    }, indent=2))
    np.save(work / 'mask_tiles_an.npy',        tile_mask)
    np.save(work / 'mask_insets_an.npy',       inset_mask)
    np.save(work / 'inset_dem_analysis.npy',   inset_dem_an)
    np.save(work / 'mask_profile_an.npy',      profile_mask)
    np.save(work / 'mask_mini_profile_an.npy', mini_profile_mask)

    # Save QA Proof 02: Color-Coded 3D Extrusion Mask Overlay
    overlay = img_an.astype(np.float32).copy()
    def tint(arr, mask_bool, rgb, alpha=0.52):
        arr[mask_bool] = arr[mask_bool] * (1.0 - alpha) + np.array(rgb, dtype=np.float32) * alpha

    tint(overlay, nad83_mask,            (40, 210, 120), 0.30)  # Green     = Main Island 3DEP DEM
    tint(overlay, tile_mask > 0,         (255, 195, 0),  0.72)  # Gold      = 3D Legend Swatch Tiles
    tint(overlay, inset_mask > 0,        (235, 50, 220), 0.48)  # Magenta   = 3D Detail Inset Plinths
    tint(overlay, profile_mask > 0,      (0, 215, 255),  0.66)  # Cyan      = 3D Bottom Cross-Sections
    tint(overlay, mini_profile_mask > 0, (0, 145, 255),  0.72)  # Teal-Blue = 3D Mini Cross-Sections

    ov_u8 = np.clip(overlay, 0, 255).astype(np.uint8)
    for x, y, w, h in tile_boxes:
        cv2.rectangle(ov_u8, (x, y), (x + w, y + h), (255, 130, 0), 2)
    for x, y, w, h in inset_boxes:
        cv2.rectangle(ov_u8, (x, y), (x + w, y + h), (220, 0, 200), 4)
    for m_ins in inset_dem_matches:
        bx, by, bw, bh = m_ins['box_an']
        cv2.putText(ov_u8, f"3DEP DEM ({m_ins['max_local_elev_m']:.0f}m)", (bx + 8, max(24, by + 26)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.75, (255, 255, 255), 3, cv2.LINE_AA)
        cv2.putText(ov_u8, f"3DEP DEM ({m_ins['max_local_elev_m']:.0f}m)", (bx + 8, max(24, by + 26)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.75, (180, 0, 220), 1, cv2.LINE_AA)

    Image.fromarray(ov_u8).resize((1800, int(1800 * AH / AW)), Image.Resampling.LANCZOS).save(
        drive_out / 'qa' / 'qa_02_3d_mask_overlay.jpg', quality=90
    )

    mask_stats = {
        'tile_count': len(tile_boxes),
        'inset_count': len(inset_boxes),
        'inset_dem_count': len(inset_dem_matches),
        'inset_dem_matches': inset_dem_matches,
        'profile_area_pct': round(float((profile_mask > 0).mean() * 100.0), 3),
        'mini_profile_count': mini_count,
        'mini_profile_area_pct': round(float((mini_profile_mask > 0).mean() * 100.0), 3),
    }
    (work / 'mask_stats.json').write_text(json.dumps(mask_stats, indent=2))
    print(f"  Saved QA 02 -> {drive_out / 'qa' / 'qa_02_3d_mask_overlay.jpg'} | {mask_stats}")
    BATCH_STATE[eid] = {'status': 'MASKS_READY', 'note': f"tiles={len(tile_boxes)}, insets={len(inset_boxes)}, dem={len(inset_dem_matches)}"}
    return True

for eid in EDITIONS_TO_RUN:
    run_stage5_extract_3d(CONFIGS[eid])
""")

code("""
# ==============================================================================
# 6. GENTLE ANALOG-WARMTH PRESERVATION & ARCHIVAL SHEET PREPARATION
#    (Keeps 100% genuine vintage chromolitho warmth, ink, stipple & grid lines!)
# ==============================================================================
import json
import numpy as np
import cv2
from PIL import Image
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

def run_stage6_albedo(cfg: dict) -> bool:
    eid = cfg['edition_id']
    if BATCH_STATE[eid]['status'] == 'SKIPPED_GATED_SOURCE':
        return False

    work = WORK_ROOT / eid
    meta = json.loads((work / 'sheet_meta.json').read_text())
    paper_rgb = np.array(meta['paper_rgb'], dtype=np.float32)

    if cfg['run_mode'] == 'MASTER':
        src_path = work / 'plate_fitted_full.png'
        out_albedo_path = work / 'albedo_restored_master.png'
    else:
        src_path = work / 'plate_analysis.png'
        out_albedo_path = work / 'albedo_restored_draft.png'

    print(f"[CELL 6] Preparing archival albedo ({cfg['run_mode']}) for {eid} from {src_path.name}...")
    rgb = np.asarray(Image.open(src_path).convert('RGB'), dtype=np.float32)
    H, W = rgb.shape[:2]

    ff_strength = float(cfg.get('flat_field_leveling', 0.42))
    if bool(cfg.get('has_printed_ocean_tint', False)) and not bool(cfg.get('allow_ocean_flat_field', False)) and ff_strength > 0.0:
        print(f"  [STAGE 6 GUARD] has_printed_ocean_tint=True -> clamping flat_field_leveling {ff_strength:.2f} -> 0.00 to preserve authentic printed ocean tint!")
        ff_strength = 0.0
    if ff_strength > 0.01:
        small = cv2.resize(rgb, (W // 16, H // 16), interpolation=cv2.INTER_AREA)
        k_bg = max(15, (min(small.shape[:2]) // 10) | 1)
        bg_field = cv2.GaussianBlur(cv2.dilate(small, np.ones((7, 7), np.uint8)), (k_bg, k_bg), 0)
        bg_field = cv2.resize(bg_field, (W, H), interpolation=cv2.INTER_LINEAR)
        target_bg = np.maximum(paper_rgb, 180.0)[None, None, :]
        gain = np.clip(target_bg / np.maximum(bg_field, 120.0), 0.88, 1.14)
        rgb = rgb * (1.0 - ff_strength + ff_strength * gain)

    rgb = np.clip(rgb, 0.0, 255.0)
    if cfg['run_mode'] == 'MASTER':
        albedo_16_path = work / 'albedo_restored_master_16.png'
        rgb_u16_bgr = np.round(rgb * (65535.0 / 255.0)).astype(np.uint16)[:, :, ::-1]
        cv2.imwrite(str(albedo_16_path), rgb_u16_bgr)
        print(f"  Saved 16-bit {albedo_16_path.name} ({W}x{H} px, uint16 end-to-end)")
    Image.fromarray(rgb.astype(np.uint8)).save(out_albedo_path)
    print(f"  Saved {out_albedo_path.name} ({W}x{H} px)")
    return True

for eid in EDITIONS_TO_RUN:
    run_stage6_albedo(CONFIGS[eid])
""")

code("""
# ==============================================================================
# 7. ENFORCED QA GATE + UNIFIED BLENDER CYCLES OPTIX RENDER + COLOPHON
#    Pathfindr Signature NW 312° Golden-Hour Sun -> SE Shadows across ALL layers!
# ==============================================================================
import json, math, subprocess
import numpy as np
import cv2
from scipy.ndimage import distance_transform_edt, gaussian_filter
from PIL import Image, ImageCms, ImageDraw, ImageFont
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

BLENDER_SCRIPT_SRC = r'''__BLENDER_CYCLES_SCRIPT__'''

def draw_tracked_colophon(im_rgb: Image.Image, meta: dict, cfg: dict) -> bool:
    \"\"\"Stamp discreet period-authentic Pathfindr archival colophon outside bottom neatline.\"\"\"
    if not cfg.get('add_colophon', True):
        return False
    text = str(cfg.get('colophon_text') or 'PATHFINDR MAPS · ARCHIVAL RELIEF EDITION')
    W, H = im_rgb.size
    SW, SH = float(meta['sheet_w']), float(meta['sheet_h'])
    sx, sy = W / SW, H / SH
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box']
    plate_bot_y = int(round(pb_y1 * sy))

    # Reserve safe Prodigi frame rebate (~1.0% bottom edge) and place discreetly between plate bottom and rebate!
    rebate_safe_y = int(round(H * 0.989))
    avail_band = rebate_safe_y - plate_bot_y
    if avail_band < max(14, int(H * 0.008)):
        y_center = int(round(H * 0.983))
    else:
        y_center = plate_bot_y + int(round(avail_band * 0.48))

    font_px = max(12, int(round(min(W, H) * 0.0052)))  # ~37px (~9pt) on 7200px 300 DPI master!
    font = None
    for fpath in (
        EB_GARAMOND_PATH,
        Path('/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'),
        Path('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'),
    ):
        if fpath.exists():
            try:
                font = ImageFont.truetype(str(fpath), font_px)
                break
            except Exception:
                pass
    if font is None:
        return False

    # Sample subtle muted sepia-charcoal ink harmonious with the plate's warm rag paper
    paper = np.array(meta['paper_rgb'], dtype=np.float32)
    sepia_ink = np.clip(paper * 0.34 + np.array([22.0, 18.0, 14.0], dtype=np.float32), 45, 115)
    # 72% opacity blend onto paper for authentic letterpress feel
    ink_rgb = tuple(int(round(sepia_ink[c] * 0.72 + paper[c] * 0.28)) for c in range(3))

    # Measure wide letter-spaced tracking (+0.20 em) with proper whitespace advance width
    tracking = max(1, int(round(font_px * 0.20)))
    tmp_draw = ImageDraw.Draw(im_rgb)
    char_widths = []
    max_ch_h = font_px
    for ch in text:
        if ch.isspace():
            cw = max(2, int(round(tmp_draw.textlength(ch, font=font) if hasattr(tmp_draw, 'textlength') else font_px * 0.34)))
            ch_h = font_px
        else:
            adv = int(round(tmp_draw.textlength(ch, font=font))) if hasattr(tmp_draw, 'textlength') else 0
            bb = tmp_draw.textbbox((0, 0), ch, font=font)
            cw = max(adv, max(1, bb[2] - bb[0]))
            ch_h = max(1, bb[3] - bb[1])
        char_widths.append(cw)
        max_ch_h = max(max_ch_h, ch_h)
    total_w = sum(char_widths) + tracking * max(0, len(text) - 1)
    x_cur = int(round((W - total_w) * 0.5))
    y_top = int(round(y_center - max_ch_h * 0.55))

    for ch, cw in zip(text, char_widths):
        tmp_draw.text((x_cur, y_top), ch, fill=ink_rgb, font=font)
        x_cur += cw + tracking
    return True

def stamp_colophon_float32(final_rgb_f32: np.ndarray, meta: dict, cfg: dict) -> bool:
    \"\"\"Alpha-blend discreet tracked EB Garamond colophon directly into float32 (0..255) master buffer for true 16-bit output.\"\"\"
    if not cfg.get('add_colophon', True):
        return False
    text = str(cfg.get('colophon_text') or 'PATHFINDR MAPS · ARCHIVAL RELIEF EDITION')
    H, W = final_rgb_f32.shape[:2]
    SW, SH = float(meta['sheet_w']), float(meta['sheet_h'])
    sx, sy = W / SW, H / SH
    pb_x0, pb_y0, pb_x1, pb_y1 = meta['plate_box']
    plate_bot_y = int(round(pb_y1 * sy))

    rebate_safe_y = int(round(H * 0.989))
    avail_band = rebate_safe_y - plate_bot_y
    if avail_band < max(14, int(H * 0.008)):
        y_center = int(round(H * 0.983))
    else:
        y_center = plate_bot_y + int(round(avail_band * 0.48))

    font_px = max(12, int(round(min(W, H) * 0.0052)))
    font = None
    for fpath in (
        EB_GARAMOND_PATH,
        Path('/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'),
        Path('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'),
    ):
        if fpath.exists():
            try:
                font = ImageFont.truetype(str(fpath), font_px)
                break
            except Exception:
                pass
    if font is None:
        return False

    paper = np.array(meta['paper_rgb'], dtype=np.float32)
    sepia_ink = np.clip(paper * 0.34 + np.array([22.0, 18.0, 14.0], dtype=np.float32), 45.0, 115.0)
    ink_f32 = (sepia_ink * 0.72 + paper * 0.28).astype(np.float32)

    tracking = max(1, int(round(font_px * 0.20)))
    # Render anti-aliased text only into a compact horizontal strip (saves RAM on 7200x9600 masters!)
    strip_h = max(64, int(font_px * 3))
    strip_y0 = max(0, min(H - strip_h, int(round(y_center - strip_h * 0.5))))
    mask_strip = Image.new('L', (W, strip_h), 0)
    mdraw = ImageDraw.Draw(mask_strip)
    char_widths = []
    max_ch_h = font_px
    for ch in text:
        if ch.isspace():
            cw = max(2, int(round(mdraw.textlength(ch, font=font) if hasattr(mdraw, 'textlength') else font_px * 0.34)))
            ch_h = font_px
        else:
            adv = int(round(mdraw.textlength(ch, font=font))) if hasattr(mdraw, 'textlength') else 0
            bb = mdraw.textbbox((0, 0), ch, font=font)
            cw = max(adv, max(1, bb[2] - bb[0]))
            ch_h = max(1, bb[3] - bb[1])
        char_widths.append(cw)
        max_ch_h = max(max_ch_h, ch_h)
    total_w = sum(char_widths) + tracking * max(0, len(text) - 1)
    x_cur = int(round((W - total_w) * 0.5))
    y_top_local = int(round((y_center - strip_y0) - max_ch_h * 0.55))
    for ch, cw in zip(text, char_widths):
        mdraw.text((x_cur, y_top_local), ch, fill=255, font=font)
        x_cur += cw + tracking

    alpha = (np.asarray(mask_strip, dtype=np.float32) / 255.0)[:, :, None]
    roi = final_rgb_f32[strip_y0:strip_y0 + strip_h, :, :]
    final_rgb_f32[strip_y0:strip_y0 + strip_h, :, :] = roi * (1.0 - alpha) + ink_f32[None, None, :] * alpha
    return True

def check_master_qa_gate(cfg: dict, drive_out: Path) -> bool:
    \"\"\"Fail closed: refuse RUN_MODE='MASTER' unless Cell 9 Vision Critic verdict == PASS.\"\"\"
    if cfg['run_mode'] != 'MASTER' or not cfg.get('enforce_qa_gate', True):
        return True
    vpath = drive_out / 'qa' / 'qa_critic_verdict.json'
    if not vpath.exists():
        print("!" * 78)
        print(f"QA GATE BLOCKED MASTER RENDER FOR {cfg['edition_id']}:")
        print(f"  Missing {vpath}")
        print("  Run RUN_MODE = 'DRAFT' through Cell 9 (Gemini Vision QA Critic) first!")
        print("!" * 78)
        BATCH_STATE[cfg['edition_id']] = {'status': 'BLOCKED_BY_QA_GATE', 'note': 'Missing qa_critic_verdict.json'}
        return False
    verdict = json.loads(vpath.read_text())
    if verdict.get('verdict') != 'PASS' or not verdict.get('master_render_permitted', False):
        print("!" * 78)
        print(f"QA GATE BLOCKED MASTER RENDER FOR {cfg['edition_id']} (VERDICT = {verdict.get('verdict')}):")
        for issue in verdict.get('blocking_issues', []):
            print(f"  - {issue}")
        if verdict.get('active_override_patch'):
            print("  Recommended Cell 1 EDITION_OVERRIDES patch:")
            print(" ", json.dumps(verdict['active_override_patch']))
        print("!" * 78)
        BATCH_STATE[cfg['edition_id']] = {'status': 'BLOCKED_BY_QA_GATE', 'note': f"Critic verdict={verdict.get('verdict')}"}
        return False
    print(f"  QA Gate VERIFIED PASS for {cfg['edition_id']} -> MASTER 300 DPI render UNLOCKED!")
    return True

def run_stage7_render(cfg: dict) -> bool:
    eid = cfg['edition_id']
    if BATCH_STATE[eid]['status'] == 'SKIPPED_GATED_SOURCE':
        return False

    work = WORK_ROOT / eid
    drive_out = DRIVE_ROOT / 'vintage-relief' / eid
    if not check_master_qa_gate(cfg, drive_out):
        return False

    meta = json.loads((work / 'sheet_meta.json').read_text())
    reg  = json.loads((work / 'reg_info.json').read_text())
    AW, AH = meta['analysis_w'], meta['analysis_h']

    # HARD PRE-RENDER REGISTRATION & DIFFEOMORPHISM GATE (NEVER waste GPU rendering misaligned terrain!)
    if cfg.get('enforce_qa_gate', True):
        if (
            reg.get('status') != 'PASS'
            or int(reg.get('folded_pixels', 0)) > 0
            or float(reg.get('min_jacobian_det', 0.0)) < 0.25
        ):
            print("!" * 78)
            print(f"PRE-RENDER GATE BLOCKED BLENDER CYCLES FOR {eid}:")
            print(f"  status={reg.get('status')}, IoU={reg.get('iou')}, min_det_j={reg.get('min_jacobian_det')}, folded={reg.get('folded_pixels')}")
            print("  Fix registration/masks before burning L4 GPU Cycles compute!")
            print("!" * 78)
            BATCH_STATE[eid] = {'status': 'BLOCKED_PRE_RENDER_GATE', 'note': f"IoU={reg.get('iou')}, detJ={reg.get('min_jacobian_det')}"}
            return False

    print("\\n" + "=" * 78)
    print(f"[CELL 7] PURE 3DEP TERRAIN + CRISP 3D BEVELED CARDS CYCLES RENDER ({cfg['run_mode']}): {eid}")
    print("=" * 78)

    # 7A. Collect exact rectangular 3D card boxes (`symbol_tiles`, `rock_swatches`, `insets_boxes`) FIRST
    #     so Mode B inland plates can zero terrain underneath interior legend blocks (ZERO z-fighting!).
    boxes_src_path = (work / 'card_boxes.json') if (work / 'card_boxes.json').exists() else (work / 'universal_extraction.json')
    raw_boxes_doc = json.loads(boxes_src_path.read_text()) if boxes_src_path.exists() else {}
    sym_px        = raw_boxes_doc.get('symbol_tiles', [])
    rock_px       = raw_boxes_doc.get('rock_swatches', [])
    inset_px      = raw_boxes_doc.get('insets_boxes', [])
    inset_poly_px = raw_boxes_doc.get('insets_polygons', [])
    if not cfg.get('has_3d_insets', True):
        inset_px = []
        inset_poly_px = []

    # Assemble Pure High-Res 3DEP Terrain Heightmap (in true km!)
    # NOTE: Rectangular legend tiles, rock swatches, and inset maps are built as crisp beveled 3D prisms (`Carto_3D_Cards`) in Blender!
    z_dem      = np.load(work / 'island_dem_analysis.npy').astype(np.float32)
    nad83_mask = (np.load(work / 'island_mask_analysis.npy') > 0).copy()
    is_inland  = (cfg.get('registration_mode', 'island') == 'inland')

    # Keep outer terrain boundary UN-PUNCHED for rim-taper distance transform (ZERO 30-45px interior card moat!)
    # Build a separate tight card cutout mask (2-3px micro-drop ONLY under interior cards -> zero z-fighting!).
    card_keep_an = np.ones((AH, AW), dtype=np.float32)
    if is_inland:
        for _bx, _by, _bw, _bh in (sym_px + rock_px + ([] if inset_poly_px else inset_px)):
            _p = 3
            card_keep_an[max(0, int(_by) - _p):min(AH, int(_by + _bh) + _p), max(0, int(_bx) - _p):min(AW, int(_bx + _bw) + _p)] = 0.0
        if inset_poly_px:
            _pm_keep = np.zeros((AH, AW), dtype=np.uint8)
            for _ip in inset_poly_px:
                if len(_ip) >= 3:
                    cv2.fillPoly(_pm_keep, [np.array(_ip, dtype=np.int32)], 1)
            _pm_keep = cv2.dilate(_pm_keep, np.ones((7, 7), np.uint8)) > 0
            card_keep_an[_pm_keep] = 0.0

    mesh_long = 3600 if cfg['run_mode'] == 'MASTER' else 2400
    mesh_s = mesh_long / max(AW, AH)
    MW, MH = int(round(AW * mesh_s)), int(round(AH * mesh_s))

    z_dem_m = cv2.resize(z_dem, (MW, MH), interpolation=cv2.INTER_LINEAR)
    land_m_outer = cv2.resize(nad83_mask.astype(np.float32), (MW, MH), interpolation=cv2.INTER_LINEAR)
    land_bevel_outer = gaussian_filter(land_m_outer, sigma=1.8 * mesh_s)

    # Normalize pop-off element thickness to sheet physical width (Maui 92 km baseline)
    scale_norm = reg['sheet_width_km'] / 92.0
    nl = float(cfg['nonlinear_lift'])
    is_sea_level_zero = bool(cfg.get('sea_level_zero', False))
    stepped_tint_resolved = json.loads((work / 'stepped_tint_bars_resolved.json').read_text()) if (work / 'stepped_tint_bars_resolved.json').exists() else []

    if is_sea_level_zero:
        # Mode C (Sea-Level-Zero Topo-Bathymetric + Framed Bathymetric Insets + Recessed Bathy Tints):
        #   - Paper plane (z = 0.0 km) = true sea level!
        #   - Ocean (z < 0) recesses below z=0 -> natural physical NW museum-box frame shadow & crisp submarine topography!
        #   - Land (z > 0) rises above z=0 -> sculptural volcanic peaks & valleys!
        #   - Inset white collar stays flush at z=0 while inset interior recesses independently below z=0!
        main_b = (land_m_outer > 0.5)
        main_soft = np.clip(gaussian_filter(main_b.astype(np.float32), sigma=max(0.8, 1.3 * mesh_s)), 0.0, 1.0)
        z_land_raw = np.where(main_b & (z_dem_m > 0.0), z_dem_m, 0.0).astype(np.float32)
        z_max_l = max(1.0, float(z_land_raw.max()))
        z_land_boost = np.where(
            z_land_raw > 0.0,
            z_land_raw + nl * z_max_l * np.power(np.clip(z_land_raw / z_max_l, 0.0, 1.0), 0.62),
            0.0,
        )
        coastal_step_m = float(cfg.get('coastal_plinth_m', 180.0))
        land_edge_s = np.clip(gaussian_filter((main_b & (z_dem_m > 0.0)).astype(np.float32), sigma=max(0.8, 1.1 * mesh_s)), 0.0, 1.0)
        z_land_km = (z_land_boost * float(cfg['land_exaggeration']) + land_edge_s * coastal_step_m) / 1000.0

        # Ocean bathymetry: concave power depth curve + multi-scale local relief boost (keeps seamounts/canyons dramatic
        # while capping abyssal rim depth via bathy_max_recess_km so NW frame shadow stays sleek & clear of Niihau!)
        d_ocean = np.where(main_b & (z_dem_m < 0.0), np.maximum(0.0, -z_dem_m), 0.0).astype(np.float32)
        bathy_exag = float(cfg.get('bathy_exaggeration', 2.0))
        bathy_gamma = float(cfg.get('bathy_depth_gamma', 0.85))
        bathy_ref_m = float(cfg.get('bathy_ref_depth_m', 5500.0))
        z_ocean_raw_km = -np.power(np.clip(d_ocean / bathy_ref_m, 0.0, 1.5), bathy_gamma) * (bathy_ref_m / 1000.0) * bathy_exag
        bathy_local_boost = float(cfg.get('bathy_local_boost', 0.45))
        if bathy_local_boost > 1e-4:
            _ocean_only = np.where(main_b & (z_dem_m < 0.0), z_ocean_raw_km, 0.0)
            _oc_sm_f = gaussian_filter(_ocean_only, sigma=max(2.5, 4.5 * mesh_s))
            _oc_sm_c = gaussian_filter(_ocean_only, sigma=max(9.0, 18.0 * mesh_s))
            _oc_hp = (_ocean_only - _oc_sm_f) * (bathy_local_boost * 0.55) + (_ocean_only - _oc_sm_c) * (bathy_local_boost * 0.65)
        else:
            _oc_hp = 0.0
        _max_rec = cfg.get('bathy_max_recess_km')
        if _max_rec is not None and float(_max_rec) > 1.0:
            _mr_km = float(_max_rec)
            # Soft tanh ceiling on ultra-deep abyssal baseline while preserving 100% of local seamount & canyon slope contrast!
            _z_base_capped = -_mr_km * np.tanh(np.maximum(0.0, -z_ocean_raw_km) / _mr_km)
            z_ocean_km = np.where(main_b & (z_dem_m < 0.0), np.minimum(-0.02, _z_base_capped + _oc_hp), 0.0)
        else:
            z_ocean_km = np.where(main_b & (z_dem_m < 0.0), np.minimum(-0.02, z_ocean_raw_km + _oc_hp), 0.0)

        z_main_km = np.where(z_dem_m > 0.0, z_land_km, z_ocean_km) * main_soft
        z_island_km = z_main_km.astype(np.float32)

        # Framed Bathymetric Insets (e.g. 1:10,000,000 Northwestern Hawaiian Islands inset!)
        if (work / 'inset_bathy_mask_an.npy').exists() and (work / 'inset_bathy_z_an.npy').exists():
            _ib_z_an = np.load(work / 'inset_bathy_z_an.npy').astype(np.float32)
            _ib_m_an = (np.load(work / 'inset_bathy_mask_an.npy') > 0).astype(np.float32)
            _ib_t_an = (np.load(work / 'inset_title_flat_an.npy') > 0).astype(np.float32) if (work / 'inset_title_flat_an.npy').exists() else np.zeros((AH, AW), dtype=np.float32)
            _ib_z_m = cv2.resize(_ib_z_an, (MW, MH), interpolation=cv2.INTER_LINEAR)
            _ib_m_m = cv2.resize(_ib_m_an, (MW, MH), interpolation=cv2.INTER_LINEAR) > 0.5
            _ib_soft = np.clip(gaussian_filter(_ib_m_m.astype(np.float32), sigma=max(0.7, 1.1 * mesh_s)), 0.0, 1.0)
            _ib_t_m = cv2.resize(_ib_t_an, (MW, MH), interpolation=cv2.INTER_LINEAR)
            _ib_t_soft = np.clip(gaussian_filter(_ib_t_m, sigma=max(3.0, 6.0 * mesh_s)), 0.0, 1.0)

            _in_b_exag = float(cfg.get('inset_bathy_exaggeration', 1.45))
            _in_l_exag = float(cfg.get('inset_land_exaggeration', 3.5))
            _in_loc_boost = float(cfg.get('inset_local_boost', 0.65))
            _id_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.maximum(0.0, -_ib_z_m), 0.0)
            _iz_oc_raw = -np.power(np.clip(_id_oc / bathy_ref_m, 0.0, 1.5), bathy_gamma) * (bathy_ref_m / 1000.0) * _in_b_exag
            if _in_loc_boost > 1e-4:
                _iz_sm_f = gaussian_filter(np.where(_ib_m_m, _iz_oc_raw, 0.0), sigma=max(2.0, 3.5 * mesh_s))
                _iz_sm_c = gaussian_filter(np.where(_ib_m_m, _iz_oc_raw, 0.0), sigma=max(6.0, 12.0 * mesh_s))
                _iz_hp = (_iz_oc_raw - _iz_sm_f) * (_in_loc_boost * 0.55) + (_iz_oc_raw - _iz_sm_c) * (_in_loc_boost * 0.55)
            else:
                _iz_hp = 0.0
            _in_max_rec = cfg.get('inset_max_recess_km')
            if _in_max_rec is not None and float(_in_max_rec) > 1.0:
                _imr_km = float(_in_max_rec)
                _iz_base = -_imr_km * np.tanh(np.maximum(0.0, -_iz_oc_raw) / _imr_km)
                _iz_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.minimum(-0.02, _iz_base + _iz_hp), 0.0)
            else:
                _iz_oc = np.where(_ib_m_m & (_ib_z_m < 0.0), np.minimum(-0.02, _iz_oc_raw + _iz_hp), 0.0)
            _iz_la = np.where(_ib_m_m & (_ib_z_m > 0.0), (_ib_z_m / 1000.0) * _in_l_exag + 0.25, 0.0)
            _iz_raw_comb = np.where(_ib_z_m > 0.0, _iz_la, _iz_oc)
            # Flatten title box smoothly to local recessed ocean floor mean (calm water clearing, ZERO blocky mesa shadow!)
            _t_ref_m = (_ib_t_m > 0.5) & _ib_m_m
            _z_title_flat = float(np.median(_iz_oc[_t_ref_m])) if _t_ref_m.any() else 0.0
            _iz_comb = (_iz_raw_comb * (1.0 - _ib_t_soft) + _z_title_flat * _ib_t_soft) * _ib_soft
            z_island_km = np.where(_ib_soft > 0.01, _iz_comb, z_island_km).astype(np.float32)
            print(f"  [TOPO-BATHY INSET] Applied recessed inset relief (z=[{float(_iz_comb.min()):.2f}, {float(_iz_comb.max()):.2f}] km, title_flat={_z_title_flat:.2f} km)")

        # Carve negative descending Bathymetric Tint Bars directly into z_island_km (clean recessed steps!)
        for _sb_res in stepped_tint_resolved:
            if _sb_res['direction'] == 'descending':
                for _bd in _sb_res['bands']:
                    _bx, _by, _bw, _bh = _bd['box_an']
                    _mx0 = max(0, int(round(_bx * mesh_s)))
                    _my0 = max(0, int(round(_by * mesh_s)))
                    _mx1 = min(MW, int(round((_bx + _bw) * mesh_s)))
                    _my1 = min(MH, int(round((_by + _bh) * mesh_s)))
                    z_island_km[_my0:_my1, _mx0:_mx1] = float(_bd['z_km'])
                print(f"  [STEPPED BATHY TINTS] Carved {len(_sb_res['bands'])} descending recessed steps into mesh ({_sb_res['id']})")

        print(f"  [SEA-LEVEL-ZERO TOPO-BATHY MESH] z_min={float(z_island_km.min()):.2f} km, z_max={float(z_island_km.max()):.2f} km | land_exag={cfg['land_exaggeration']}, bathy_exag={bathy_exag}")
    elif is_inland:
        # Mode B (Inland / National Parks): Bleed-Extended Continuous Relative Terrain (ZERO harsh bevel cliff at neatline!)
        # Extrapolates real DEM elevation smoothly 64px PAST the outer boundary of terrain_mask with ZERO inward rim taper
        # and ZERO 120m cliff plinth -> 100% continuous natural mountain lighting right up to the exact black neatline!
        _dmeta = json.loads((work / 'dem_meta.json').read_text()) if (work / 'dem_meta.json').exists() else {}
        _dm_mode = str(_dmeta.get('dem_mask_mode') or reg.get('dem_mask_mode') or 'neatline_plinth')
        _zf = _dmeta.get('z_floor_m')
        if _zf is None:
            _tv = z_dem_m[land_m_outer > 0.5]
            _zf = float(np.percentile(_tv, 0.2)) if _tv.size > 100 else 0.0
        z_floor_m = float(_zf)
        outer_b = (land_m_outer > 0.5)
        z_rel = np.where(outer_b, np.maximum(0.0, z_dem_m - z_floor_m), 0.0)
        z_max_rel = max(1.0, float(z_rel.max()))
        z_boosted = np.where(
            outer_b,
            z_rel + nl * z_max_rel * np.power(np.clip(z_rel / z_max_rel, 0.0, 1.0), 0.62),
            0.0,
        )
        taper_frac = float(cfg.get('inland_edge_taper_frac', 0.0))
        if taper_frac > 1e-5:
            taper_w = max(8.0, taper_frac * float(min(MW, MH)))
            dist_in = np.maximum(0.0, distance_transform_edt(outer_b).astype(np.float32) - 1.0)
            taper = (0.5 * (1.0 - np.cos(math.pi * np.clip(dist_in / taper_w, 0.0, 1.0)))).astype(np.float32)
        else:
            taper = np.ones((MH, MW), dtype=np.float32)
        if _dm_mode == 'contour_envelope':
            plinth_m = float(cfg.get('contour_plinth_m') if cfg.get('contour_plinth_m') is not None else 0.0)
        else:
            plinth_m = float(cfg.get('neatline_plinth_m') if cfg.get('neatline_plinth_m') is not None else 0.0)

        z_inner_km = (z_boosted * float(cfg['land_exaggeration']) * taper + land_bevel_outer * plinth_m) / 1000.0
        # Bleed-extend terrain smoothly 64px past outer boundary so Blender NEVER builds an artificial glowing/dark rim cliff!
        if outer_b.any() and not outer_b.all():
            dist_out, nn_idx = distance_transform_edt(~outer_b, return_distances=True, return_indices=True)
            z_bleed = z_inner_km[nn_idx[0], nn_idx[1]].astype(np.float32)
            z_bleed_sm = gaussian_filter(z_bleed, sigma=max(4.0, 6.0 * mesh_s))
            bleed_hold = max(48.0, 64.0 * mesh_s)
            bleed_fade = max(48.0, 72.0 * mesh_s)
            ext_w = (0.5 * (1.0 + np.cos(math.pi * np.clip((dist_out.astype(np.float32) - bleed_hold) / bleed_fade, 0.0, 1.0)))).astype(np.float32)
            z_bleed_ext = z_bleed_sm * ext_w
            z_terrain_full = np.where(outer_b, z_inner_km, z_bleed_ext).astype(np.float32)
        else:
            z_terrain_full = z_inner_km.astype(np.float32)

        # T2-1: Smooth C0 0->1 micro-ramp strictly under interior Carto_3D_Cards (ZERO z-fighting, ZERO wide moat!)
        card_keep_m = cv2.resize(card_keep_an, (MW, MH), interpolation=cv2.INTER_NEAREST)
        dist_c = np.maximum(0.0, distance_transform_edt(card_keep_m > 0.5).astype(np.float32) - 1.0)
        card_cutout = np.where(card_keep_m < 0.5, 0.0, np.clip(dist_c / max(2.0, 3.5 * mesh_s), 0.0, 1.0)).astype(np.float32)
        z_island_km = (z_terrain_full * card_cutout).astype(np.float32)
        print(f"  [MODE B BLEED-EXTENDED HEIGHTFIELD] mode={_dm_mode} | z_floor={z_floor_m:.1f}m, dZ_max={z_max_rel:.1f}m, plinth={plinth_m:.1f}m, taper={taper_frac*100:.1f}%, bleed=64px")
    else:
        # Mode A (Hawaii Islands): Exact unchanged sea-level 3DEP DEM + coastal plinth bevel!
        land_m = land_m_outer
        land_bevel = land_bevel_outer
        z_max = max(1.0, float(z_dem_m.max()))
        z_boosted = np.where(
            land_m > 0.05,
            z_dem_m + nl * z_max * np.power(np.clip(z_dem_m / z_max, 0.0, 1.0), 0.62),
            0.0
        )
        z_island_km = (z_boosted * float(cfg['land_exaggeration']) + land_bevel * float(cfg['coastal_plinth_m'])) / 1000.0

    z_layers = [z_island_km]

    # Optional Bottom / Mini Cross-Section Extrusion (BOTH False by default per owner art direction!)
    if cfg.get('extrude_bottom_cross_sections', False):
        profile_m = (np.load(work / 'mask_profile_an.npy') > 0).astype(np.float32)
        prof_r = cv2.resize(profile_m, (MW, MH), interpolation=cv2.INTER_LINEAR)
        prof_bevel = gaussian_filter(prof_r, sigma=1.8 * mesh_s)
        z_layers.append((prof_bevel * float(cfg.get('cross_section_height_m', 210.0)) * scale_norm) / 1000.0)
    if cfg.get('extrude_mini_cross_sections', False):
        mini_m = (np.load(work / 'mask_mini_profile_an.npy') > 0).astype(np.float32)
        mini_r = cv2.resize(mini_m, (MW, MH), interpolation=cv2.INTER_LINEAR)
        mini_bevel = gaussian_filter(mini_r, sigma=1.5 * mesh_s)
        z_layers.append((mini_bevel * float(cfg.get('mini_cross_section_height_m', 165.0)) * scale_norm) / 1000.0)

    if is_sea_level_zero:
        z_unified = z_island_km.astype(np.float32)
    else:
        z_unified = np.maximum.reduce(z_layers).astype(np.float32)
    np.save(work / 'z_unified_km.npy', z_unified)

    def _to_uv_boxes(px_list):
        out_uv = []
        for b in (px_list or []):
            x, y, w, h = [float(v) for v in b]
            if w <= 1.0 or h <= 1.0:
                continue
            u0 = max(0.0, min(1.0, x / float(AW)))
            v0 = max(0.0, min(1.0, y / float(AH)))
            u1 = max(0.0, min(1.0, (x + w) / float(AW)))
            v1 = max(0.0, min(1.0, (y + h) / float(AH)))
            if (u1 - u0) > 1e-4 and (v1 - v0) > 1e-4:
                out_uv.append([round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)])
        return out_uv

    sym_uv   = _to_uv_boxes(sym_px)
    rock_uv  = _to_uv_boxes(rock_px)
    # Any inset with an exact stepped/N-gon polygon in `inset_poly_px` extrudes via `card_polygons`,
    # NOT its axis-aligned bbox `inset_uv` (prevents blank corner triangles over concave notches!)
    inset_poly_uv = []
    for _ip in (inset_poly_px or []):
        if len(_ip) >= 3:
            _uvp = [[round(max(0.0, min(1.0, float(pt[0]) / float(AW))), 6), round(max(0.0, min(1.0, float(pt[1]) / float(AH))), 6)] for pt in _ip]
            inset_poly_uv.append(_uvp)
    inset_uv = _to_uv_boxes(inset_px) if not inset_poly_uv else []

    # Deduplicate overlapping boxes (IoU > 0.70) so Blender never builds coplanar z-fighting faces
    all_cards_uv = []
    for cand in (inset_uv + sym_uv + rock_uv):
        cu0, cv0, cu1, cv1 = cand
        c_area = (cu1 - cu0) * (cv1 - cv0)
        dup = False
        for ku0, kv0, ku1, kv1 in all_cards_uv:
            ix0, iy0 = max(cu0, ku0), max(cv0, kv0)
            ix1, iy1 = min(cu1, ku1), min(cv1, kv1)
            if ix1 > ix0 and iy1 > iy0:
                inter = (ix1 - ix0) * (iy1 - iy0)
                k_area = (ku1 - ku0) * (kv1 - kv0)
                if inter / max(1e-9, min(c_area, k_area)) > 0.70:
                    dup = True
                    break
        if not dup:
            all_cards_uv.append(cand)

    # Append ascending Hypsometric stepped tint bars as crisp 5-tuple [u0, v0, u1, v1, z_top_km] Blender cards!
    for _sb_res in stepped_tint_resolved:
        if _sb_res['direction'] == 'ascending':
            for _bd in _sb_res['bands']:
                _bx, _by, _bw, _bh = [float(v) for v in _bd['box_an']]
                _u0 = max(0.0, min(1.0, _bx / float(AW)))
                _v0 = max(0.0, min(1.0, _by / float(AH)))
                _u1 = max(0.0, min(1.0, (_bx + _bw) / float(AW)))
                _v1 = max(0.0, min(1.0, (_by + _bh) / float(AH)))
                if (_u1 - _u0) > 1e-4 and (_v1 - _v0) > 1e-4:
                    all_cards_uv.append([round(_u0, 6), round(_v0, 6), round(_u1, 6), round(_v1, 6), round(float(_bd['z_km']), 4)])
            print(f"  [STEPPED HYPSO TINTS] Added {len(_sb_res['bands'])} ascending 3D staircase prisms ({_sb_res['id']})")

    card_h_m = float(cfg.get('card_height_m', 280.0))
    card_height_km = (card_h_m * scale_norm) / 1000.0
    print(
        f"  Terrain mesh: {MW}x{MH} ({MW*MH/1e6:.2f}M verts), max Z = {z_unified.max():.2f} km | "
        f"Crisp 3D Cards: {len(all_cards_uv) + len(inset_poly_uv)} (sym={len(sym_uv)}, rock={len(rock_uv)}, insets={len(inset_uv)}, inset_polys={len(inset_poly_uv)}) @ uniform {card_h_m:.0f}m ({card_height_km:.3f} km) | "
        f"BottomXS={'ON' if cfg.get('extrude_bottom_cross_sections', False) else 'FLAT'}, MiniXS={'ON' if cfg.get('extrude_mini_cross_sections', False) else 'FLAT'}"
    )

    # 7B. Headless Blender 4.2.3 LTS Cycles OptiX L4 GPU Render
    light_long = 5400 if cfg['run_mode'] == 'MASTER' else 2400
    light_s = light_long / max(AW, AH)
    LW, LH = int(round(AW * light_s)), int(round(AH * light_s))
    samples = 64 if cfg['run_mode'] == 'MASTER' else 24

    # Optional CC0 OpenVDB 3D Volumetric Cloud Placement (honors catalog `cloud_specs` or auto-places along ridge flanks!)
    cloud_specs = []
    _vdb_dir = DRIVE_ROOT / str(cfg.get('clouds_vdb_subdir') or 'assets/clouds_vdb')
    _default_vdb_files = list(cfg.get('cloud_vdb_files') or [
        'cloud_02_variant_0000.vdb', 'cloud_01_variant_0000.vdb',
        'cloud_05_variant_0000.vdb', 'cloud_07_variant_0000.vdb',
        'cloud_08_variant_0000.vdb', 'cloud_03_variant_0000.vdb',
    ])
    _ortho_km = max(float(reg['sheet_width_km']), float(reg['sheet_height_km']))
    _z_peak_km = float(z_unified.max())

    def _auto_cloud_z_km(_u: float, _v: float, _s_km: float, _jitter: float = 0.0) -> float:
        _px_x = max(0, min(MW - 1, int(round(_u * float(MW)))))
        _px_y = max(0, min(MH - 1, int(round(_v * float(MH)))))
        _pad_px = max(24, int(round((0.55 * _s_km / max(1.0, float(reg['sheet_width_km']))) * float(MW))))
        _y0_l = max(0, _px_y - _pad_px)
        _y1_l = min(MH, _px_y + _pad_px + 1)
        _x0_l = max(0, _px_x - _pad_px)
        _x1_l = min(MW, _px_x + _pad_px + 1)
        _z_local_ref = float(np.percentile(z_unified[_y0_l:_y1_l, _x0_l:_x1_l], 75)) if (_y1_l > _y0_l and _x1_l > _x0_l) else _z_peak_km
        _est_thick_km = 0.36 * _s_km
        _clearance_km = max(0.42, min(0.75, 0.55 * scale_norm))
        return _z_local_ref + 0.5 * _est_thick_km + _clearance_km + _jitter * 0.15

    if cfg.get('volumetric_clouds', False):
        _cat_specs = cfg.get('cloud_specs')
        if _cat_specs and isinstance(_cat_specs, list):
            for _ci, _cs in enumerate(_cat_specs):
                _cu = float(_cs['u'])
                _cv = float(_cs['v'])
                _cs_km = float(_cs.get('scale_km', _ortho_km * 0.11))
                _cz_raw = _cs.get('z_km')
                _cz_km = float(_cz_raw) if _cz_raw is not None else _auto_cloud_z_km(_cu, _cv, _cs_km, 0.10)
                cloud_specs.append({
                    'vdb_file': str(_cs.get('vdb_file') or _default_vdb_files[_ci % len(_default_vdb_files)]),
                    'u': round(_cu, 4),
                    'v': round(_cv, 4),
                    'z_km': round(_cz_km, 3),
                    'scale_km': round(_cs_km, 3),
                    'angle_deg': round(float(_cs.get('angle_deg', 28.0)), 1),
                    'density_scale': float(_cs.get('density_scale', cfg.get('cloud_density_scale', 0.95))),
                    'shadow_density_scale': float(_cs.get('shadow_density_scale', cfg.get('cloud_shadow_density_scale', 1.65))),
                    'anisotropy': float(_cs.get('anisotropy', cfg.get('cloud_anisotropy', 0.45))),
                })
            print(f"  [CC0 OPENVDB CLOUDS] Loaded {len(cloud_specs)} curated catalog VDB cloud bank(s) (opacity={float(cfg.get('cloud_opacity', 0.92)):.2f})")
        else:
            _n_clouds = max(1, int(cfg.get('cloud_count') or 2))
            _seed_c = sum((i + 1) * ord(ch) for i, ch in enumerate(eid))
            _rng_cl = np.random.default_rng(_seed_c)
            _tm_c = (land_m_outer > 0.5)
            _dist_c_in = distance_transform_edt(_tm_c).astype(np.float32)
            _safe_margin = max(28.0, 0.14 * float(min(MW, MH)))
            _ys_t, _xs_t = np.where(_tm_c)
            if _xs_t.size > 200:
                _cx_t, _cy_t = float(_xs_t.mean()), float(_ys_t.mean())
                _span_t = float(min(_xs_t.max() - _xs_t.min(), _ys_t.max() - _ys_t.min()))
                _yy_g, _xx_g = np.mgrid[0:MH:16, 0:MW:16]
                _d_in_g = _dist_c_in[::16, ::16]
                _r_ctr = np.hypot(_xx_g - _cx_t, _yy_g - _cy_t)
                _z_g = z_unified[::16, ::16]
                _cand_m = (_d_in_g >= _safe_margin) & (_r_ctr >= 0.18 * _span_t) & (_r_ctr <= 0.44 * _span_t)
                if not _cand_m.any():
                    _cand_m = (_d_in_g >= _safe_margin * 0.65)
                _c_ys, _c_xs = np.where(_cand_m)
                _scores = _z_g[_c_ys, _c_xs] + _rng_cl.uniform(0.0, max(0.2, float(_z_g.max()) * 0.25), size=len(_c_ys))
                _order = np.argsort(_scores)[::-1]
                _chosen_uv = []
                _min_sep = 0.26
                for _oi in _order:
                    _px_x = float(_c_xs[_oi] * 16)
                    _px_y = float(_c_ys[_oi] * 16)
                    _u, _v = _px_x / float(MW), _px_y / float(MH)
                    if all(math.hypot(_u - pu, _v - pv) >= _min_sep for pu, pv in _chosen_uv):
                        _chosen_uv.append((_u, _v))
                        _s_km = _ortho_km * float(_rng_cl.uniform(0.085, 0.125))
                        _z_cloud = _auto_cloud_z_km(_u, _v, _s_km, float(_rng_cl.uniform(0.08, 0.24)))
                        _ci_idx = len(cloud_specs)
                        cloud_specs.append({
                            'vdb_file': _default_vdb_files[_ci_idx % len(_default_vdb_files)],
                            'u': round(_u, 4),
                            'v': round(_v, 4),
                            'z_km': round(_z_cloud, 3),
                            'scale_km': round(_s_km, 3),
                            'angle_deg': round(float(_rng_cl.uniform(16.0, 44.0)), 1),
                            'density_scale': float(cfg.get('cloud_density_scale', 0.95)),
                            'shadow_density_scale': float(cfg.get('cloud_shadow_density_scale', 1.65)),
                            'anisotropy': float(cfg.get('cloud_anisotropy', 0.45)),
                        })
                        if len(cloud_specs) >= _n_clouds:
                            break
            print(f"  [CC0 OPENVDB CLOUDS] Scheduled {len(cloud_specs)} auto-placed VDB cumulus bank(s) (opacity={float(cfg.get('cloud_opacity', 0.92)):.2f})")
    (work / 'cloud_specs_resolved.json').write_text(json.dumps(cloud_specs, indent=2))

    render_cfg = {
        'work': str(work),
        'width_km': float(reg['sheet_width_km']),
        'height_km': float(reg['sheet_height_km']),
        'res_x': LW,
        'res_y': LH,
        'samples': samples,
        'sun_azimuth_deg': float(cfg['sun_azimuth_deg']),
        'sun_elevation_deg': float(cfg['sun_elevation_deg']),
        'sun_angle_deg': float(cfg['sun_angle_deg']),
        'sun_energy': float(cfg['sun_energy']),
        'sun_color': cfg['sun_color'],
        'sky_color': cfg['sky_color'],
        'sky_strength': float(cfg['sky_strength']),
        'paper_roughness': float(cfg['paper_roughness']),
        'paper_specular': float(cfg['paper_specular']),
        'card_height_km': float(card_height_km),
        'card_boxes': all_cards_uv,
        'card_polygons': inset_poly_uv,
        'card_boxes_by_type': {
            'symbol_tiles': sym_uv,
            'rock_swatches': rock_uv,
            'insets_boxes': inset_uv,
            'insets_polygons': inset_poly_uv,
        },
        'clouds_vdb_dir': str(_vdb_dir),
        'cloud_base_tau': float(cfg.get('cloud_base_tau', 3.8)),
        'cloud_anisotropy': float(cfg.get('cloud_anisotropy', 0.45)),
        'cloud_specs': cloud_specs,
        'out_clouds_actual': str(work / f"clouds_actual_{cfg['run_mode'].lower()}.json"),
        'out_light': str(work / f"light_pass_{cfg['run_mode'].lower()}.png"),
        'out_clouds_rgba': str(work / f"clouds_rgba_{cfg['run_mode'].lower()}.png") if cloud_specs else None,
        'out_cards_light': str(work / f"light_cards_{cfg['run_mode'].lower()}.png") if (is_inland and (not is_sea_level_zero) and (len(all_cards_uv) + len(inset_poly_uv)) > 0) else None,
        'out_ref': str(work / 'flat_paper_ref.png'),
    }
    (work / 'render_cfg.json').write_text(json.dumps(render_cfg, indent=2))

    blender_py = work / 'render_vintage_cycles.py'
    blender_py.write_text(BLENDER_SCRIPT_SRC)

    cmd = ['/content/blender/blender', '--background', '--python-exit-code', '1', '--python', str(blender_py), '--', str(work / 'render_cfg.json')]
    res = subprocess.run(cmd, text=True, capture_output=True)
    (work / f"blender_cycles_{cfg['run_mode'].lower()}.log").write_text(res.stdout + "\\n" + res.stderr)
    _diag_lines = [
        ln for ln in res.stdout.splitlines()
        if not ln.lstrip().startswith('Fra:') or ('Compositing' in ln) or ('Saving' in ln)
    ]
    _tail_lines = res.stdout.splitlines()[-6:]
    _shown = []
    for ln in _diag_lines + _tail_lines:
        if ln and ln not in _shown:
            _shown.append(ln)
    print("\\n".join(_shown))
    if res.returncode != 0:
        print(res.stderr[-2000:])
        raise RuntimeError(f"Blender Cycles render failed for {eid}!")

    # 7C. Composite 16-bit Cycles Light Pass onto Restored Archival Plate + Discreet Colophon (true 16-bit end-to-end in MASTER!)
    albedo_16_path = work / 'albedo_restored_master_16.png'
    albedo_path = work / ('albedo_restored_master.png' if cfg['run_mode'] == 'MASTER' else 'albedo_restored_draft.png')
    if cfg['run_mode'] == 'MASTER' and albedo_16_path.exists():
        albedo = cv2.imread(str(albedo_16_path), cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32) * (255.0 / 65535.0)
    else:
        albedo = np.asarray(Image.open(albedo_path).convert('RGB'), dtype=np.float32)
    H, W = albedo.shape[:2]

    ref_16 = cv2.imread(str(work / 'flat_paper_ref.png'), cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
    flat_ref = np.median(ref_16.reshape(-1, 3), axis=0)

    light_16 = cv2.imread(render_cfg['out_light'], cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
    light_up = cv2.resize(light_16, (W, H), interpolation=cv2.INTER_CUBIC)

    ratio = light_up / np.maximum(flat_ref[None, None, :], 1.0)

    # Mode B Razor-Clean Neatline Composite + Whisper-Subtle Museum Letterpress Micro-Emboss:
    # - Inside terrain_mask (1.5px clean edge feather): 100% pure bleed-extended Blender Cycles 3D terrain light_pass (ZERO bevel ramp!)
    # - Outside terrain_mask: 100% sunlit flat paper + physically raytraced Carto_3D_Cards shadows (ratio_collar)
    # - Along outer neatline edge: ONLY a whisper-subtle letterpress micro-emboss (3-4px SE drop @ max 12% + 1.5px NW highlight @ +3%)!
    tm_full = (cv2.resize(nad83_mask.astype(np.uint8), (W, H), interpolation=cv2.INTER_NEAREST) > 0)
    if is_sea_level_zero:
        # Unified physical Cycles light pass (flat z=0 paper + recessed ocean + inset + stepped hypso/bathy tint bars!)
        # Only suppress 4px Cycles ortho frustum outer rim darkening so margins stay 100% spotless.
        ratio[:, :4] = ratio[:, 4:5]
        ratio[:, -4:] = ratio[:, -5:-4]
        ratio[:4, :] = ratio[4:5, :]
        ratio[-4:, :] = ratio[-5:-4, :]
        print("  [SEA-LEVEL-ZERO COMPOSITE] 100% unified physical Cycles light pass (zero 2D fake shadows)")
    elif is_inland:
        if render_cfg.get('out_cards_light') and Path(render_cfg['out_cards_light']).exists():
            cards_16 = cv2.imread(render_cfg['out_cards_light'], cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
            cards_up = cv2.resize(cards_16, (W, H), interpolation=cv2.INTER_CUBIC)
            ratio_collar = cards_up / np.maximum(flat_ref[None, None, :], 1.0)
            # Suppress 1-3px Cycles ortho frustum edge darkening along canvas outer rim
            ratio_collar[:, :4] = ratio_collar[:, 4:5]
            ratio_collar[:, -4:] = ratio_collar[:, -5:-4]
            ratio_collar[:4, :] = ratio_collar[4:5, :]
            ratio_collar[-4:, :] = ratio_collar[-5:-4, :]
        else:
            ratio_collar = np.ones((H, W, 3), dtype=np.float32)

        # Ultra-clean 1.5px anti-aliased edge feather at the exact neatline boundary (ZERO inward bevel cut!)
        edge_sig = max(0.8, min(2.2, float(min(W, H)) * 0.00045))
        tm_soft = np.clip(gaussian_filter(tm_full.astype(np.float32), sigma=edge_sig), 0.0, 1.0)
        ratio = ratio * tm_soft[:, :, None] + ratio_collar * (1.0 - tm_soft[:, :, None])

        # Whisper-subtle museum letterpress micro-emboss along the neatline (paper-thickness subtle!)
        az_rad = math.radians(float(cfg['sun_azimuth_deg']))
        sh_dx = -math.sin(az_rad)   # 312 deg NW sun -> +0.743 east (+x)
        sh_dy =  math.cos(az_rad)   # 312 deg NW sun -> +0.669 south (+y)
        lp_se_px = max(3.0, float(min(W, H)) * 0.0014)   # ~3.4px @ 2400px, ~10px @ 7200px
        lp_nw_px = max(1.5, float(min(W, H)) * 0.0006)   # ~1.5px @ 2400px, ~4.3px @ 7200px
        _M_se = np.float32([[1, 0, lp_se_px * sh_dx], [0, 1, lp_se_px * sh_dy]])
        _tm_se = cv2.warpAffine(tm_full.astype(np.float32), _M_se, (W, H), flags=cv2.INTER_LINEAR, borderValue=0.0)
        se_hair = np.clip(_tm_se * (1.0 - tm_full.astype(np.float32)), 0.0, 1.0)
        se_hair = gaussian_filter(se_hair, sigma=max(1.0, lp_se_px * 0.45)) * (1.0 - tm_full.astype(np.float32))
        _M_nw = np.float32([[1, 0, lp_nw_px * sh_dx], [0, 1, lp_nw_px * sh_dy]])
        _tm_nw = cv2.warpAffine(tm_full.astype(np.float32), _M_nw, (W, H), flags=cv2.INTER_LINEAR, borderValue=0.0)
        nw_hair = np.clip(tm_full.astype(np.float32) * (1.0 - _tm_nw), 0.0, 1.0)
        nw_hair = gaussian_filter(nw_hair, sigma=max(0.7, lp_nw_px * 0.5)) * tm_full.astype(np.float32)
        ratio = ratio * (1.0 - 0.12 * se_hair[:, :, None]) * (1.0 + 0.03 * nw_hair[:, :, None])
        print(f"  [MODE B LETTERPRESS EDGE] Razor-clean neatline composite + subtle SE={lp_se_px:.1f}px (-12%) / NW={lp_nw_px:.1f}px (+3%) | cards_pass={'ON' if render_cfg.get('out_cards_light') else 'FLAT_COLLAR'}")

    elif cfg.get('clip_shadows_to_outer_border', False) and reg.get('outer_border_an'):
        # Mode A Outer Heavy Double-Rule Border Shadow Clipping:
        # Keeps 100% of physical 3D relief & channel shadows inside the printed double-rule map frame (including the
        # inner degree/UTM tick band), while guaranteeing spotless flat archival rag paper on all 4 outer collars,
        # USGS imprints, and scale bars!
        _ob_x0, _ob_y0, _ob_x1, _ob_y1 = [float(v) for v in reg['outer_border_an']]
        _sx_ob, _sy_ob = float(W) / float(AW), float(H) / float(AH)
        _ox0_f = max(0, int(round(_ob_x0 * _sx_ob)))
        _oy0_f = max(0, int(round(_ob_y0 * _sy_ob)))
        _ox1_f = min(W, int(round(_ob_x1 * _sx_ob)))
        _oy1_f = min(H, int(round(_ob_y1 * _sy_ob)))
        _ob_mask = np.zeros((H, W), dtype=np.float32)
        _ob_mask[_oy0_f:_oy1_f, _ox0_f:_ox1_f] = 1.0
        _ob_soft = np.clip(gaussian_filter(_ob_mask, sigma=max(0.8, float(min(W, H)) * 0.0004)), 0.0, 1.0)
        ratio = ratio * _ob_soft[:, :, None] + (1.0 - _ob_soft[:, :, None])
        print(f"  [MODE A OUTER-BORDER CLIP] Clipped terrain cast shadows strictly inside outer double-rule border [{_ox0_f},{_oy0_f},{_ox1_f},{_oy1_f}]")

    gamma = float(cfg['shadow_gamma'])
    s_floor = float(cfg['shadow_floor'])
    _hl_knee = float(cfg.get('highlight_knee', 1.06))
    _hl_head = float(cfg.get('highlight_headroom', 0.35))
    shaded_ratio = s_floor + (1.0 - s_floor) * np.power(np.clip(ratio, 0.0, 1.45), gamma)
    shaded_ratio = np.where(shaded_ratio > _hl_knee, _hl_knee + _hl_head * np.tanh((shaded_ratio - _hl_knee) / max(0.02, _hl_head)), shaded_ratio)

    final_rgb = albedo * shaded_ratio

    # Alpha-composite real Blender Cycles CC0 OpenVDB Volumetric Clouds harmonized to the sheet's warm rag paper!
    if render_cfg.get('out_clouds_rgba') and Path(render_cfg['out_clouds_rgba']).exists():
        _cl_16 = cv2.imread(render_cfg['out_clouds_rgba'], cv2.IMREAD_UNCHANGED)
        if _cl_16 is not None and _cl_16.ndim == 3 and _cl_16.shape[2] == 4:
            _cl_rgb_raw = _cl_16[:, :, 2::-1].astype(np.float32) / 65535.0
            _cl_a_raw   = np.clip(_cl_16[:, :, 3].astype(np.float32) / 65535.0, 0.0, 1.0)
            # Clean alpha-weighted color dilation eliminates any zero-RGB fringe pixels BEFORE resize/composite!
            _pre_raw = _cl_rgb_raw * _cl_a_raw[:, :, None]
            _dil_pre = gaussian_filter(_pre_raw, sigma=(2.2, 2.2, 0.0))
            _dil_a   = gaussian_filter(_cl_a_raw, sigma=2.2)
            _safe_raw = _dil_pre / np.maximum(_dil_a[:, :, None], 1e-4)
            _bad_fringe = (_cl_a_raw > 0.002) & (_cl_a_raw < 0.22) & (_cl_rgb_raw.mean(axis=2) < 0.30)
            _cl_rgb_clean = np.where(_bad_fringe[:, :, None], _safe_raw, _cl_rgb_raw)

            # Premultiply clean straight RGB before linear resize -> zero dark fringe & zero cubic ringing!
            _cl_pre_up  = cv2.resize(_cl_rgb_clean * _cl_a_raw[:, :, None], (W, H), interpolation=cv2.INTER_LINEAR)
            _cl_a       = np.clip(cv2.resize(_cl_a_raw, (W, H), interpolation=cv2.INTER_LINEAR), 0.0, 1.0)
            _cl_rgb     = _cl_pre_up / np.maximum(_cl_a[:, :, None], 1e-4)

            # High-key separation: luminous sunlit rag-paper crests + cool atmospheric sky-blue undersides (zero taupe mud)
            _ref_norm = np.maximum(flat_ref / 65535.0, 0.08)
            _rel = _cl_rgb / _ref_norm[None, None, :]
            _lum = _rel.mean(axis=2, keepdims=True)
            _paper_v = np.array(meta.get('paper_rgb', [242.0, 235.0, 219.0]), dtype=np.float32)
            _core_m = _cl_a > 0.25
            if _core_m.any():
                _p_hi = max(0.75, float(np.percentile(_lum[_core_m], 96)))
                _p_lo = min(_p_hi * 0.65, float(np.percentile(_lum[_core_m], 2)))
            else:
                _p_hi, _p_lo = 1.20, 0.50
            _t = np.clip((_lum - _p_lo) / max(0.16, _p_hi - _p_lo), 0.0, 1.0)
            _t_top = np.power(_t, 0.68)
            _top_rgb = np.clip(_paper_v * np.array([1.02, 1.09, 1.25], dtype=np.float32), 244.0, 253.0)
            _bot_rgb = np.array([175.0, 189.0, 209.0], dtype=np.float32)
            _cl_col = np.clip(
                _bot_rgb[None, None, :] * (1.0 - _t_top) + _top_rgb[None, None, :] * _t_top,
                164.0, 253.0
            )

            _cl_op = float(cfg.get('cloud_opacity', 0.92))
            _card_protect = np.ones((H, W), dtype=np.float32)
            for _cb_uv in all_cards_uv:
                _cu0, _cv0, _cu1, _cv1 = _cb_uv[:4]
                _px0, _py0 = max(0, int(_cu0 * W) - 6), max(0, int(_cv0 * H) - 6)
                _px1, _py1 = min(W, int(_cu1 * W) + 6), min(H, int(_cv1 * H) + 6)
                _card_protect[_py0:_py1, _px0:_px1] = 0.0
            if is_inland:
                _clip_mask = tm_full.astype(np.float32) * _card_protect
                _cloud_clip = gaussian_filter(_clip_mask, sigma=max(1.5, float(min(W, H)) * 0.0012))
            else:
                _m_x = max(8, int(round(W * 0.03)))
                _m_y = max(8, int(round(H * 0.03)))
                _card_protect[:_m_y, :] = 0.0; _card_protect[-_m_y:, :] = 0.0
                _card_protect[:, :_m_x] = 0.0; _card_protect[:, -_m_x:] = 0.0
                _cloud_clip = gaussian_filter(_card_protect, sigma=max(2.0, float(min(W, H)) * 0.002))
            _eff_a = np.clip(_cl_a * _cloud_clip * _cl_op, 0.0, 0.97)[:, :, None]
            final_rgb = final_rgb * (1.0 - _eff_a) + _cl_col * _eff_a
            print(f"  [CC0 OPENVDB CLOUDS COMPOSITED] opacity={_cl_op:.2f}, max_alpha={float(_eff_a.max()):.3f}, cov={float((_eff_a > 0.05).mean()*100):.2f}%")
    grain_s = float(cfg.get('paper_grain_sigma', 0.75))
    if grain_s > 0.0:
        rng = np.random.default_rng(42)
        final_rgb += rng.normal(0.0, grain_s, (H, W, 1)).astype(np.float32)

    final_rgb = np.clip(final_rgb, 0.0, 255.0)
    colophon_drawn = stamp_colophon_float32(final_rgb, meta, cfg)
    print(f"  Discreet EB Garamond archival colophon (float32/16-bit): {'APPLIED' if colophon_drawn else 'OFF/SKIPPED'}")

    final_pil = Image.fromarray(np.clip(final_rgb, 0.0, 255.0).round().astype(np.uint8))
    icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
    if cfg['run_mode'] == 'MASTER':
        import tifffile
        master_tif = drive_out / f"{eid}_300dpi_lightroom_16bit.tif"
        master_jpg = drive_out / f"{eid}_300dpi_prodigi_master.jpg"
        master_prev = drive_out / f"{eid}_master_preview_2400px.jpg"
        final_u16 = np.clip(final_rgb * (65535.0 / 255.0), 0.0, 65535.0).round().astype(np.uint16)
        tifffile.imwrite(
            str(master_tif),
            final_u16,
            photometric='rgb',
            compression='adobe_deflate',
            predictor=True,
            resolution=(300.0, 300.0),
            resolutionunit='INCH',
            metadata=None,
            extratags=[(34675, 'B', len(icc), icc, False)],
        )
        del final_u16
        final_pil.save(master_jpg, quality=95, subsampling=0, icc_profile=icc, dpi=(300, 300))
        prev_s = 2400.0 / max(W, H)
        final_pil.resize((int(round(W * prev_s)), int(round(H * prev_s))), Image.Resampling.LANCZOS).save(master_prev, quality=92, icc_profile=icc)
        print(f"  SAVED 16-BIT LIGHTROOM MASTER TIFF -> {master_tif} ({master_tif.stat().st_size/1e6:.1f} MB, 16-bit RGB sRGB 300 DPI)")
        print(f"  SAVED 300 DPI REFERENCE JPG       -> {master_jpg} ({master_jpg.stat().st_size/1e6:.1f} MB) + 2400px preview")
    else:
        draft_jpg = drive_out / 'qa' / 'qa_03_draft_preview.jpg'
        final_pil.save(draft_jpg, quality=92, icc_profile=icc)
        print(f"  SAVED FAST DRAFT PREVIEW -> {draft_jpg} ({draft_jpg.stat().st_size/1e6:.1f} MB)")

    web_w = 2400
    web_h = int(round(web_w * H / W))
    final_pil.resize((web_w, web_h), Image.Resampling.LANCZOS).save(
        drive_out / f"{eid}_{cfg['run_mode'].lower()}_preview_2400px.jpg", quality=92, icc_profile=icc
    )
    BATCH_STATE[eid] = {'status': f"RENDERED_{cfg['run_mode']}", 'note': f"{W}x{H} px, colophon={colophon_drawn}"}
    return True

for eid in EDITIONS_TO_RUN:
    run_stage7_render(CONFIGS[eid])
""".replace("__BLENDER_CYCLES_SCRIPT__", BLENDER_CYCLES_SCRIPT))

code("""
# ==============================================================================
# 8. 6-PANEL 100% MACRO CROPS & QUANTITATIVE QA TELEMETRY (qa_04 + qa_report.json)
# ==============================================================================
import json
import numpy as np
from PIL import Image, ImageDraw
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

def run_stage8_qa_proofs(cfg: dict) -> bool:
    eid = cfg['edition_id']
    work = WORK_ROOT / eid
    if BATCH_STATE[eid]['status'] in ('SKIPPED_GATED_SOURCE', 'BLOCKED_BY_QA_GATE', 'FAILED_PRE_RENDER_GATE', 'BLOCKED_PRE_RENDER_GATE') or not (work / 'mask_stats.json').exists():
        print(f"[CELL 8] Skipping QA proofs for {eid} (status={BATCH_STATE[eid]['status']}).")
        return False

    drive_out = DRIVE_ROOT / 'vintage-relief' / eid
    reg = json.loads((work / 'reg_info.json').read_text())
    mstat = json.loads((work / 'mask_stats.json').read_text())

    img_path = (drive_out / f"{eid}_300dpi_prodigi_master.jpg") if cfg['run_mode'] == 'MASTER' else (drive_out / 'qa' / 'qa_03_draft_preview.jpg')
    im = Image.open(img_path).convert('RGB')
    W, H = im.size
    arr = np.asarray(im, dtype=np.float32)

    crops = cfg.get('qa_crops', [
        {'name': 'Zone 1', 'xy': [0.25, 0.30]},
        {'name': 'Zone 2', 'xy': [0.65, 0.50]},
        {'name': 'Zone 3', 'xy': [0.40, 0.12]},
        {'name': 'Zone 4', 'xy': [0.78, 0.16]},
        {'name': 'Zone 5', 'xy': [0.60, 0.94]},
        {'name': 'Zone 6', 'xy': [0.88, 0.80]},
    ])

    cw = 900 if cfg['run_mode'] == 'MASTER' else 600
    ch = 650 if cfg['run_mode'] == 'MASTER' else 450
    pad = 24
    sheet_qa = Image.new('RGB', (3 * cw + 4 * pad, 2 * (ch + 36) + 3 * pad), (32, 30, 28))
    draw = ImageDraw.Draw(sheet_qa)

    for idx, c in enumerate(crops[:6]):
        col_i, row_i = idx % 3, idx // 3
        cx, cy = int(c['xy'][0] * W), int(c['xy'][1] * H)
        x0 = max(0, min(W - cw, cx - cw // 2))
        y0 = max(0, min(H - ch, cy - ch // 2))
        crop = im.crop((x0, y0, x0 + cw, y0 + ch))
        px = pad + col_i * (cw + pad)
        py = pad + row_i * (ch + 36 + pad)
        sheet_qa.paste(crop, (px, py + 32))
        draw.text((px + 6, py + 8), f"{idx+1}. {c['name']} @ ({c['xy'][0]:.2f}, {c['xy'][1]:.2f})", fill=(235, 228, 212))

    qa_crops_path = drive_out / 'qa' / f"qa_04_macro_crops_{cfg['run_mode'].lower()}.jpg"
    sheet_qa.save(qa_crops_path, quality=92)
    # Also save stable alias qa_04_macro_crops.jpg for downstream tooling
    sheet_qa.save(drive_out / 'qa' / 'qa_04_macro_crops.jpg', quality=92)

    # Save 1:1 native-pixel swatch verification contact sheet (`qa_05_swatches_1to1.jpg`) whenever 3D cards exist!
    _cb_path = (work / 'card_boxes.json') if (work / 'card_boxes.json').exists() else None
    if _cb_path is not None and _cb_path.exists():
        _cb = json.loads(_cb_path.read_text())
        _boxes_all = list(_cb.get('rock_swatches') or []) + list(_cb.get('symbol_tiles') or [])
        if _boxes_all:
            _bw_an, _bh_an = _cb.get('image_size', [W, H])
            _sx_q, _sy_q = float(W) / float(_bw_an), float(H) / float(_bh_an)
            _boxes_all.sort(key=lambda b: (b[0] > _bw_an * 0.5, b[1], b[0]))
            _cell_w = max(140, int(round(max(b[2] for b in _boxes_all) * _sx_q)) + 64)
            _cell_h = max(110, int(round(max(b[3] for b in _boxes_all) * _sy_q)) + 64)
            _cols = min(6, max(1, len(_boxes_all)))
            _rows = (len(_boxes_all) + _cols - 1) // _cols
            _sw_sheet = Image.new('RGB', (_cols * (_cell_w + 16) + 16, _rows * (_cell_h + 28) + 16), (28, 26, 24))
            _sw_dr = ImageDraw.Draw(_sw_sheet)
            for _si, (_bx, _by, _bw, _bh) in enumerate(_boxes_all):
                _rcx = int(round((_bx + _bw * 0.5) * _sx_q))
                _rcy = int(round((_by + _bh * 0.5) * _sy_q))
                _x0s = max(0, min(W - _cell_w, _rcx - _cell_w // 2))
                _y0s = max(0, min(H - _cell_h, _rcy - _cell_h // 2))
                _crop_s = im.crop((_x0s, _y0s, _x0s + _cell_w, _y0s + _cell_h))
                _ci, _ri = _si % _cols, _si // _cols
                _pxs = 16 + _ci * (_cell_w + 16)
                _pys = 16 + _ri * (_cell_h + 28)
                _sw_sheet.paste(_crop_s, (_pxs, _pys + 20))
                _sw_dr.text((_pxs + 4, _pys + 4), f"#{_si:02d} ({_bw}x{_bh})", fill=(235, 228, 212))
            _sw_sheet.save(drive_out / 'qa' / 'qa_05_swatches_1to1.jpg', quality=95)
        elif (work / 'stepped_tint_bars_resolved.json').exists():
            _st_bars = json.loads((work / 'stepped_tint_bars_resolved.json').read_text())
            if _st_bars:
                _bw_an, _bh_an = _cb.get('image_size', [W, H])
                _sx_q, _sy_q = float(W) / float(_bw_an), float(H) / float(_bh_an)
                _panels = []
                for _sb in _st_bars:
                    _bds = _sb.get('bands') or []
                    if not _bds:
                        continue
                    _x0 = int(round(min(b['box_an'][0] for b in _bds) * _sx_q)) - 80
                    _y0 = int(round(min(b['box_an'][1] for b in _bds) * _sy_q)) - 60
                    _x1 = int(round(max(b['box_an'][0] + b['box_an'][2] for b in _bds) * _sx_q)) + 100
                    _y1 = int(round(max(b['box_an'][1] + b['box_an'][3] for b in _bds) * _sy_q)) + 60
                    _x0, _y0 = max(0, _x0), max(0, _y0)
                    _x1, _y1 = min(W, _x1), min(H, _y1)
                    _c1 = im.crop((_x0, _y0, _x1, _y1))
                    _c2 = _c1.resize((_c1.width * 2, _c1.height * 2), Image.Resampling.NEAREST)
                    _panels.append((f"{_sb['id']} ({_sb['direction']}, {len(_bds)} bands) 2x", _c2))
                if _panels:
                    _tw_s = sum(p[1].width + 24 for p in _panels) + 24
                    _th_s = max(p[1].height for p in _panels) + 64
                    _sw_sheet = Image.new('RGB', (_tw_s, _th_s), (28, 26, 24))
                    _sw_dr = ImageDraw.Draw(_sw_sheet)
                    _cx_p = 24
                    for _ttl, _cim in _panels:
                        _sw_dr.text((_cx_p, 12), _ttl, fill=(235, 228, 212))
                        _sw_sheet.paste(_cim, (_cx_p, 40))
                        _cx_p += _cim.width + 24
                    _sw_sheet.save(drive_out / 'qa' / 'qa_05_swatches_1to1.jpg', quality=95)

    # Save 1:1 native-pixel outer-edge & healed-collar verification sheet (`qa_07_edges_and_collars_1to1.jpg`)
    _ecw, _ech = min(800, W // 3), min(520, H // 3)
    _edge_panels = [
        ('Top-Left Edge', 0, 0),
        ('Top-Right Edge & Collar', W - _ecw, 0),
        ('Bottom-Left Edge & Legend', 0, H - _ech),
        ('Bottom-Right Edge & Healed Collar', W - _ecw, H - _ech),
    ]
    _esheet = Image.new('RGB', (2 * _ecw + 3 * pad, 2 * (_ech + 36) + 3 * pad), (32, 30, 28))
    _edraw = ImageDraw.Draw(_esheet)
    for _ei, (_ename, _ex0, _ey0) in enumerate(_edge_panels):
        _ec = im.crop((_ex0, _ey0, _ex0 + _ecw, _ey0 + _ech))
        _epx = pad + (_ei % 2) * (_ecw + pad)
        _epy = pad + (_ei // 2) * (_ech + 36 + pad)
        _esheet.paste(_ec, (_epx, _epy + 32))
        _edraw.text((_epx + 6, _epy + 8), f"{_ei+1}. {_ename} (1:1 native px)", fill=(235, 228, 212))
    _esheet.save(drive_out / 'qa' / 'qa_07_edges_and_collars_1to1.jpg', quality=94)

    shadow_clip_pct = float((arr.mean(axis=2) < 18.0).mean() * 100.0)
    highlight_clip_pct = float((arr.mean(axis=2) > 250.0).mean() * 100.0)
    # Land-only & per-channel exposure audit (prevents ~7x ocean/collar dilution & catches single-channel acid-yellow blowout!)
    _land_mask_p = work / 'island_mask_analysis.npy'
    if _land_mask_p.exists():
        _lm_qa = cv2.resize(np.load(_land_mask_p).astype(np.uint8), (W, H), interpolation=cv2.INTER_NEAREST) > 0
        if int(_lm_qa.sum()) > 100:
            _l_arr = arr[_lm_qa]
            land_shadow_clip_pct = float(((_l_arr.mean(axis=1) < 22.0) | (_l_arr.min(axis=1) < 14.0)).mean() * 100.0)
            land_highlight_clip_pct = float((_l_arr.max(axis=1) > 252.0).mean() * 100.0)
        else:
            land_shadow_clip_pct, land_highlight_clip_pct = shadow_clip_pct, highlight_clip_pct
    else:
        land_shadow_clip_pct, land_highlight_clip_pct = shadow_clip_pct, highlight_clip_pct

    _is_inland_qa = (cfg.get('registration_mode', 'island') == 'inland' or reg.get('registration_mode') == 'inland')
    if _is_inland_qa:
        _min_cov_qa = float(reg.get('min_dem_coverage', cfg.get('min_dem_coverage', 0.98)))
        _min_ncc_gate = float(reg.get('min_ncc_gate', cfg.get('min_ncc_gate', 0.0 if reg.get('inland_method') == 'geotiff_direct' else 0.20)))
        _lake_iou_v = reg.get('iou')
        _reg_gate_checks = [
            ('REGISTRATION_GATE_FAILED', reg.get('status') != 'PASS'),
            ('LOW_DEM_COVERAGE', float(reg.get('valid_dem_frac', 0.0)) < _min_cov_qa),
            ('LOW_SLOPE_CONTOUR_NCC', _min_ncc_gate > 0.0 and float(reg.get('slope_contour_ncc', 0.0)) < _min_ncc_gate and not (_lake_iou_v is not None and float(_lake_iou_v) >= 0.85)),
            ('LOW_LAKE_IOU', _lake_iou_v is not None and float(_lake_iou_v) < 0.85),
            ('LOW_JACOBIAN_DET', float(reg.get('min_jacobian_det', 0.0)) < 0.35),
            ('FOLDED_PIXELS', int(reg.get('folded_pixels', 0)) > 0),
        ]
    else:
        _reg_gate_checks = [
            ('REGISTRATION_GATE_FAILED', reg.get('status') != 'PASS'),
            ('LOW_COASTLINE_IOU', reg.get('iou') is not None and float(reg['iou']) < 0.90),
            ('HIGH_EDGE_ERROR', reg.get('mean_edge_error_an_px') is not None and float(reg['mean_edge_error_an_px']) > 4.5),
            ('LOW_DEM_COVERAGE', reg.get('valid_dem_frac') is not None and float(reg['valid_dem_frac']) < 0.98),
            ('LOW_JACOBIAN_DET', reg.get('min_jacobian_det') is not None and float(reg['min_jacobian_det']) < 0.35),
            ('FOLDED_PIXELS', int(reg.get('folded_pixels', 0)) > 0),
        ]

    _sun_az = float(cfg['sun_azimuth_deg']) % 360.0
    _sh_az = (_sun_az + 180.0) % 360.0
    _dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
    _sun_card = _dirs[int(round(_sun_az / 22.5)) % 16]
    _sh_card = _dirs[int(round(_sh_az / 22.5)) % 16]
    _sig_raw = str(cfg.get('lighting_signature', ''))
    if abs(_sun_az - 312.0) <= 1.5 and _sig_raw:
        _light_sig = _sig_raw
    elif _sig_raw and (f"{int(round(_sun_az))}" in _sig_raw or _sun_card in _sig_raw):
        _light_sig = _sig_raw
    else:
        _light_sig = f"Pathfindr {_sun_card} {_sun_az:.0f}° Golden-Hour Raking Sun ({_sh_card} Shadows)"

    _cs_path = work / 'cloud_specs_resolved.json'
    _cs_used = json.loads(_cs_path.read_text()) if _cs_path.exists() else []
    _ca_path = work / f"clouds_actual_{cfg['run_mode'].lower()}.json"
    _ca_data = json.loads(_ca_path.read_text()) if _ca_path.exists() else None
    if _ca_path.exists():
        (drive_out / 'qa' / _ca_path.name).write_text(_ca_path.read_text())

    _clouds_1to1_path = None
    if _ca_data and _ca_data.get('clouds_loaded_count', 0) > 0:
        _cl_list = _ca_data['clouds']
        _c_cw, _c_ch = (900, 700) if cfg['run_mode'] == 'MASTER' else (min(900, W), min(700, H))
        _cl_sheet = Image.new('RGB', (max(1, len(_cl_list)) * (_c_cw + 24) + 24, _c_ch + 64), (30, 28, 26))
        _cl_dr = ImageDraw.Draw(_cl_sheet)
        _az_crop_rad = math.radians(_sun_az)
        for _ci_q, _cq in enumerate(_cl_list):
            _cx_q = int(round((float(_cq['u']) - 0.032 * math.sin(_az_crop_rad)) * W))
            _cy_q = int(round((float(_cq['v']) + 0.032 * math.cos(_az_crop_rad)) * H))
            _x0_q = max(0, min(W - _c_cw, _cx_q - _c_cw // 2))
            _y0_q = max(0, min(H - _c_ch, _cy_q - _c_ch // 2))
            _crop_c = im.crop((_x0_q, _y0_q, _x0_q + _c_cw, _y0_q + _c_ch))
            _px_q = 24 + _ci_q * (_c_cw + 24)
            _cl_sheet.paste(_crop_c, (_px_q, 44))
            _cl_dr.text((_px_q + 4, 14), f"Cloud {_ci_q+1}: {_cq['loaded_vdb']} (u={_cq['u']:.3f}, v={_cq['v']:.3f}, z={_cq['z_km']:.2f}km)", fill=(235, 228, 212))
        _clouds_1to1_path = drive_out / 'qa' / 'qa_06_clouds_1to1.jpg'
        _cl_sheet.save(_clouds_1to1_path, quality=94, subsampling=0)
    else:
        _stale_clouds_1to1 = drive_out / 'qa' / 'qa_06_clouds_1to1.jpg'
        if _stale_clouds_1to1.exists():
            try:
                _stale_clouds_1to1.unlink()
            except OSError:
                pass

    qa_report = {
        'edition_id': eid,
        'title': cfg['title'],
        'run_mode': cfg['run_mode'],
        'registration_mode': reg.get('registration_mode', 'island'),
        'output_dimensions': [W, H],
        'has_3d_insets': bool(cfg.get('has_3d_insets', False)),
        'has_mini_cross_sections': bool(cfg.get('has_mini_cross_sections', False)),
        'colophon_enabled': bool(cfg.get('add_colophon', True)),
        'clouds': {
            'volumetric_clouds': bool(cfg.get('volumetric_clouds', False)),
            'cloud_count': int(_ca_data['clouds_loaded_count']) if _ca_data else len(_cs_used),
            'requested_count': int(_ca_data['clouds_requested_count']) if _ca_data else len(_cs_used),
            'vdb_license': cfg.get('cloud_vdb_license', 'CC0-1.0'),
            'gpu_backend': _ca_data.get('gpu_backend') if _ca_data else None,
            'cycles': _ca_data.get('cycles') if _ca_data else None,
            'clouds_actual': _ca_data.get('clouds') if _ca_data else _cs_used,
            'cloud_specs': _cs_used,
        },
        'registration': reg,
        'extruded_3d_features': mstat,
        'lighting': {
            'signature': _light_sig,
            'sun_azimuth_deg': cfg['sun_azimuth_deg'],
            'shadow_direction': _sh_card,
            'sun_elevation_deg': cfg['sun_elevation_deg'],
            'sun_angle_deg': cfg['sun_angle_deg'],
            'sun_color': cfg['sun_color'],
            'sky_color': cfg['sky_color'],
            'sky_strength': cfg['sky_strength'],
            'land_exaggeration': cfg['land_exaggeration'],
            'coastal_plinth_m': cfg['coastal_plinth_m'],
            'card_height_m': cfg.get('card_height_m', 280.0),
            'tile_height_m': cfg.get('tile_height_m', cfg.get('card_height_m', 280.0)),
            'shadow_gamma': cfg.get('shadow_gamma'),
            'shadow_floor': cfg.get('shadow_floor'),
            'extrude_bottom_cross_sections': bool(cfg.get('extrude_bottom_cross_sections', False)),
            'extrude_mini_cross_sections': bool(cfg.get('extrude_mini_cross_sections', False)),
            'cross_section_height_m': cfg.get('cross_section_height_m', 210.0),
            'mini_cross_section_height_m': cfg.get('mini_cross_section_height_m', 165.0),
        },
        'plate_restoration': {
            'flat_field_leveling': cfg.get('flat_field_leveling'),
            'outer_trim_frac': cfg.get('outer_trim_frac'),
            'edge_feather_frac': cfg.get('edge_feather_frac'),
            'warm_paper_tint': bool(cfg.get('warm_paper_tint', False)),
            'paper_grain_sigma': cfg.get('paper_grain_sigma'),
        },
        'exposure_audit': {
            'shadow_clip_pct': round(shadow_clip_pct, 3),
            'highlight_clip_pct': round(highlight_clip_pct, 3),
            'land_shadow_clip_pct': round(land_shadow_clip_pct, 3),
            'land_highlight_clip_pct': round(land_highlight_clip_pct, 3),
        },
        'qa_artifacts': {
            'registration_overlay': str(drive_out / 'qa' / 'qa_01_registration_check.jpg'),
            'coastline_1to1_zooms': str(drive_out / 'qa' / 'qa_01b_coastline_1to1_zooms.jpg') if (drive_out / 'qa' / 'qa_01b_coastline_1to1_zooms.jpg').exists() else None,
            'scan_land_debug': str(drive_out / 'qa' / 'qa_01c_scan_land_debug.jpg') if (drive_out / 'qa' / 'qa_01c_scan_land_debug.jpg').exists() else None,
            'mask_3d_overlay': str(drive_out / 'qa' / 'qa_02_3d_mask_overlay.jpg'),
            'draft_preview': str(drive_out / 'qa' / 'qa_03_draft_preview.jpg') if (drive_out / 'qa' / 'qa_03_draft_preview.jpg').exists() else None,
            'macro_crops': str(qa_crops_path),
            'clouds_1to1': str(_clouds_1to1_path) if _clouds_1to1_path else None,
            'edges_and_collars_1to1': str(drive_out / 'qa' / 'qa_07_edges_and_collars_1to1.jpg'),
            'collar_before_after': str(drive_out / 'qa' / 'qa_08_collar_before_after.jpg') if (drive_out / 'qa' / 'qa_08_collar_before_after.jpg').exists() else None,
            'preview_2400px': str(drive_out / f"{eid}_{cfg['run_mode'].lower()}_preview_2400px.jpg"),
        },
        'automated_gate_flags': [
            flag for flag, cond in (
                _reg_gate_checks
                + [
                    ('NO_3D_TILES_DETECTED', cfg.get('has_3d_tiles') and mstat['tile_count'] < 3),
                    ('NO_CROSS_SECTION_DETECTED', cfg.get('extrude_bottom_cross_sections', False) and cfg.get('has_bottom_cross_section') and mstat['profile_area_pct'] < 0.08),
                    ('SHADOWS_CLIPPING', shadow_clip_pct > 1.0),
                    ('HIGHLIGHTS_BLOWN', highlight_clip_pct > 1.0),
                    ('LAND_SHADOWS_CLIPPING', land_shadow_clip_pct > 5.0),
                    ('LAND_HIGHLIGHTS_BLOWN', land_highlight_clip_pct > 6.0),
                    ('CLOUDS_MISSING', bool(cfg.get('volumetric_clouds', False)) and ((not _ca_data) or int(_ca_data.get('clouds_loaded_count', 0)) == 0 or int(_ca_data.get('clouds_loaded_count', 0)) < len(_cs_used))),
                    ('VDB_FALLBACK_USED', bool(cfg.get('volumetric_clouds', False)) and bool(_ca_data) and any(bool(c.get('fallback_used')) for c in _ca_data.get('clouds', []))),
                ]
            ) if cond
        ],
    }
    qa_report['automated_status'] = 'READY_FOR_VISION_CRITIC' if not qa_report['automated_gate_flags'] else 'NEEDS_TUNING'
    (drive_out / 'qa' / 'qa_report.json').write_text(json.dumps(qa_report, indent=2))
    print(f"[CELL 8] {eid}: {qa_report['automated_status']} | flags={qa_report['automated_gate_flags']} | crops={qa_crops_path.name}")
    return True

for eid in EDITIONS_TO_RUN:
    run_stage8_qa_proofs(CONFIGS[eid])
""")

code("""
# ==============================================================================
# 9. REAL ENFORCED GEMINI VISION QA CRITIC GATE (MUST PASS BEFORE MASTER!)
#    Uses current google-genai SDK (client.interactions.create) on qa_01/02/03/04
#    Add your key once in Colab Secrets as `GEMINI_API_KEY`!
# ==============================================================================
import base64, io, json, os
from datetime import datetime, timezone
from PIL import Image
from pathlib import Path

def get_gemini_api_key() -> str | None:
    try:
        from google.colab import userdata
        k = userdata.get('GEMINI_API_KEY')
        if k:
            return k.strip()
    except Exception:
        pass
    return (os.environ.get('GEMINI_API_KEY') or os.environ.get('GOOGLE_API_KEY') or '').strip() or None

CRITERION_SCHEMA = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["PASS", "WARN", "FAIL"]},
        "evidence": {"type": "string"},
        "fix": {"type": "string"},
    },
    "required": ["status", "evidence", "fix"],
}

QA_VERDICT_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["PASS", "FAIL"]},
        "master_render_permitted": {"type": "boolean"},
        "ai_slop_check": {
            "type": "object",
            "properties": {
                "status": {"type": "string", "enum": ["PASS", "FAIL"]},
                "assessment": {"type": "string"},
            },
            "required": ["status", "assessment"],
        },
        "summary": {"type": "string"},
        "criteria": {
            "type": "object",
            "properties": {
                "coastline_registration": CRITERION_SCHEMA,
                "legend_swatch_tiles": CRITERION_SCHEMA,
                "detail_insets_and_dem": CRITERION_SCHEMA,
                "volcanic_cross_sections": CRITERION_SCHEMA,
                "shadow_consistency_nw_312": CRITERION_SCHEMA,
                "paper_warmth_and_ocean": CRITERION_SCHEMA,
                "typography_and_shadow_legibility": CRITERION_SCHEMA,
                "framing_and_colophon": CRITERION_SCHEMA,
                "volumetric_clouds": CRITERION_SCHEMA,
            },
            "required": [
                "coastline_registration", "legend_swatch_tiles", "detail_insets_and_dem",
                "volcanic_cross_sections", "shadow_consistency_nw_312", "paper_warmth_and_ocean",
                "typography_and_shadow_legibility", "framing_and_colophon", "volumetric_clouds",
            ],
        },
        "recommended_overrides": {
            "type": "object",
            "properties": {
                "land_exaggeration": {"type": ["number", "null"]},
                "coastal_plinth_m": {"type": ["number", "null"]},
                "tile_height_m": {"type": ["number", "null"]},
                "inset_plinth_m": {"type": ["number", "null"]},
                "inset_dem_exaggeration": {"type": ["number", "null"]},
                "cross_section_height_m": {"type": ["number", "null"]},
                "mini_cross_section_height_m": {"type": ["number", "null"]},
                "sun_azimuth_deg": {"type": ["number", "null"]},
                "sun_elevation_deg": {"type": ["number", "null"]},
                "sun_angle_deg": {"type": ["number", "null"]},
                "flat_field_leveling": {"type": ["number", "null"]},
                "shadow_gamma": {"type": ["number", "null"]},
                "shadow_floor": {"type": ["number", "null"]},
                "cloud_opacity": {"type": ["number", "null"]},
                "cloud_base_tau": {"type": ["number", "null"]},
            },
            "required": [
                "land_exaggeration", "coastal_plinth_m", "tile_height_m", "inset_plinth_m",
                "inset_dem_exaggeration", "cross_section_height_m", "mini_cross_section_height_m",
                "sun_azimuth_deg", "sun_elevation_deg", "sun_angle_deg",
                "flat_field_leveling", "shadow_gamma", "shadow_floor",
                "cloud_opacity", "cloud_base_tau",
            ],
        },
        "blocking_issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "verdict", "master_render_permitted", "ai_slop_check",
        "summary", "criteria", "recommended_overrides", "blocking_issues",
    ],
}

def encode_jpg_b64(path: Path, max_long: int = 2048) -> str:
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        w, h = rgb.size
        if max(w, h) > max_long:
            s = max_long / float(max(w, h))
            rgb = rgb.resize((int(round(w * s)), int(round(h * s))), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        rgb.save(buf, format="JPEG", quality=90, subsampling=0)
        return base64.b64encode(buf.getvalue()).decode("ascii")

def run_stage9_vision_critic(cfg: dict) -> None:
    eid = cfg['edition_id']
    if BATCH_STATE[eid]['status'] in ('SKIPPED_GATED_SOURCE', 'BLOCKED_BY_QA_GATE', 'FAILED_PRE_RENDER_GATE', 'BLOCKED_PRE_RENDER_GATE'):
        return

    drive_out = DRIVE_ROOT / 'vintage-relief' / eid
    qa_dir = drive_out / 'qa'
    qa_report_path = qa_dir / 'qa_report.json'
    qa_report = json.loads(qa_report_path.read_text()) if qa_report_path.exists() else {}

    api_key = get_gemini_api_key()
    if not api_key:
        print("=" * 78)
        print(f"[CELL 9] GEMINI_API_KEY not found in Colab Secrets for {eid}.")
        print("  Option A (Recommended): Add GEMINI_API_KEY in Colab left sidebar -> Key icon (Secrets),")
        print("            enable notebook access, and re-run Cell 9.")
        print("  Option B (Local CLI):   Sync Drive qa/ folder and run:")
        print(f"            python3 scripts/qa_vintage_relief_critic.py --qa-dir <local_path>/{eid}/qa")
        print("=" * 78)
        return

    from google import genai
    client = genai.Client(api_key=api_key)

    macro_p = qa_dir / f"qa_04_macro_crops_{cfg['run_mode'].lower()}.jpg"
    if not macro_p.exists():
        macro_p = qa_dir / 'qa_04_macro_crops.jpg'
    preview_p = qa_dir / 'qa_03_draft_preview.jpg'
    if not preview_p.exists():
        preview_p = drive_out / f"{eid}_{cfg['run_mode'].lower()}_preview_2400px.jpg"

    _is_inland_c9 = (cfg.get('registration_mode', 'island') == 'inland' or qa_report.get('registration_mode') == 'inland')
    _sun_az_c9 = float(cfg.get('sun_azimuth_deg', 312.0)) % 360.0
    _sh_az_c9 = (_sun_az_c9 + 180.0) % 360.0
    _dirs_c9 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
    _sun_card_c9 = _dirs_c9[int(round(_sun_az_c9 / 22.5)) % 16]
    _sh_card_c9 = _dirs_c9[int(round(_sh_az_c9 / 22.5)) % 16]
    _sh_vec_c9 = 'down-right' if 90.0 <= _sh_az_c9 < 180.0 else ('up-right' if 0.0 <= _sh_az_c9 < 90.0 else ('down-left' if 180.0 <= _sh_az_c9 < 270.0 else 'up-left'))
    _reg_desc_c9 = (
        "Mode B inland USGS GeoTIFF/polyconic neatline DEM lock (cyan 3DEP ridges/rivers/lakes align tightly with map contours; zero shifted relief)"
        if _is_inland_c9 else
        "tight NAD83 coastline lock, no shifted shadow"
    )
    _paper_desc_c9 = (
        "clean archival warm rag paper margins & mat, zero white scanner slivers, binder punch holes, or grey mud; clouds OFF or photographic CC0 OpenVDB cumulus only (no cotton balls or label occlusion)"
        if _is_inland_c9 else (
            "clean archival warm rag paper collar & uniform vintage flat ocean tint (original USGS pale blue ocean preserved cleanly, zero scanner slivers, zero leftover archive stamps, zero grey mud)"
            if cfg.get('has_printed_ocean_tint', False) else
            "flat clean warm cream rag paper ocean, zero grey mud or blue water"
        )
    )
    _xs_desc_c9 = (
        "if extrude_bottom_cross_sections=true: clean extruded profiles; else PASS N/A (flat archival cross-sections/margins)"
        if not cfg.get('extrude_bottom_cross_sections', False) else
        "full-width bottom + mini cross-sections beneath insets; jagged peaks & red magma domes clean, no floating text absorbed"
    )

    prompt = f\"\"\"You are the Pathfindr Maps Master Printmaker & Cartographic QA Critic.
Fail closed on visual quality before allowing RUN_MODE="MASTER" (300 DPI Prodigi master).

Edition: {eid} ({cfg['title']})
Registration Mode: {"Mode B Inland National Park" if _is_inland_c9 else "Mode A Island"}
Configured Sun Rig: {_sun_card_c9} {_sun_az_c9:.0f} deg -> shadows MUST cast {_sh_card_c9} ({_sh_vec_c9})
QA Telemetry:
{json.dumps(qa_report, indent=2)}

Inspect the attached proof sheets in order:
1) qa_01_registration_check.jpg ({"cyan 3DEP ridges/valleys + magenta neatline quad" if _is_inland_c9 else "cyan NAD83 coast + magenta neatline"})
2) qa_02_3d_mask_overlay.jpg (green terrain mask, gold legend swatches/tiles, magenta detail insets, cyan bottom cross-sections)
3) qa_04_macro_crops.jpg (6-panel 100% detail crops)
4) Full-sheet preview (paper warmth, {_sun_card_c9} {_sun_az_c9:.0f} deg -> {_sh_card_c9} {_sh_vec_c9} shadows, neatline framing, discreet EB Garamond colophon)
5) qa_06_clouds_1to1.jpg (when volumetric_clouds=true and attached: 1:1 volumetric cloud and SE ground-shadow crops)

Check ALL 10 quality checks strictly (9 criteria + ai_slop_check):
- coastline_registration ({_reg_desc_c9})
- legend_swatch_tiles (if rock swatches/tiles exist: ALL boxes snapped cleanly <=1 px to 4-sided black ink borders, zero false-positive text blocks; if 0 swatches on pure topo quad, PASS N/A)
- detail_insets_and_dem (if has_3d_insets=true: plinth + real local 3DEP DEM relief on top; else PASS N/A)
- volcanic_cross_sections ({_xs_desc_c9})
- shadow_consistency_nw_312 (NOTE: evaluate against THIS edition's configured sun azimuth: ALL terrain & card shadows cast consistently toward {_sh_card_c9} / {_sh_vec_c9} from the configured {_sun_card_c9} {_sun_az_c9:.0f} deg golden-hour sun, with zero relief inversion)
- paper_warmth_and_ocean ({_paper_desc_c9})
- typography_and_shadow_legibility (sharp vintage labels legible inside deep valleys, no crushed black)
- framing_and_colophon (neatlines inside Prodigi rebate safe zone; discreet EB Garamond colophon cleanly below bottom neatline)
- volumetric_clouds (if volumetric_clouds=false: PASS N/A; if volumetric_clouds=true: Gate E CC0 OpenVDB cumulus only, wispy sunlit crests matching warm rag paper + cool undersides + crisp matching SE soft-penumbra ground shadows, ZERO cotton balls/grey smudge halos/voxel ripples, ZERO label/peak/border occlusion)
- ai_slop_check (reject anything generic, smudged, misaligned, or synthetic)

Populate recommended_overrides ONLY with numeric changes needed (null for unchanged). Return strict JSON.\"\"\"

    input_blocks = [{"type": "text", "text": prompt}]
    inspected = []
    for label, p in (
        ("qa_01_registration_check.jpg", qa_dir / 'qa_01_registration_check.jpg'),
        ("qa_01b_coastline_1to1_zooms.jpg", qa_dir / 'qa_01b_coastline_1to1_zooms.jpg'),
        ("qa_02_3d_mask_overlay.jpg", qa_dir / 'qa_02_3d_mask_overlay.jpg'),
        ("qa_04_macro_crops.jpg", macro_p),
        ("qa_07_edges_and_collars_1to1.jpg", qa_dir / 'qa_07_edges_and_collars_1to1.jpg'),
        ("full_sheet_preview.jpg", preview_p),
        ("qa_06_clouds_1to1.jpg", qa_dir / 'qa_06_clouds_1to1.jpg'),
    ):
        if label == "qa_06_clouds_1to1.jpg" and not bool(cfg.get('volumetric_clouds', False)):
            continue
        if p.exists():
            input_blocks.append({"type": "text", "text": f"Image: {label}"})
            input_blocks.append({"type": "image", "mime_type": "image/jpeg", "data": encode_jpg_b64(p)})
            inspected.append(str(p))

    print(f"\\n[CELL 9] Calling Gemini Vision QA Critic ({cfg['qa_critic_model']}) on {eid} ({len(inspected)} proof images)...")
    interaction = client.interactions.create(
        model=cfg['qa_critic_model'],
        input=input_blocks,
        response_format={
            "type": "text",
            "mime_type": "application/json",
            "schema": QA_VERDICT_SCHEMA,
        },
    )
    verdict = json.loads(interaction.output_text)

    # Hard fail-closed enforcement in Python
    failing = [k for k, v in verdict['criteria'].items() if v['status'] == 'FAIL']
    slop_bad = verdict['ai_slop_check']['status'] != 'PASS'
    if failing or slop_bad:
        verdict['verdict'] = 'FAIL'
        verdict['master_render_permitted'] = False
        blockers = list(verdict.get('blocking_issues') or [])
        for fk in failing:
            if not any(fk in b for b in blockers):
                blockers.append(f"Criterion FAIL: {fk}")
        if slop_bad and not any('slop' in b.lower() for b in blockers):
            blockers.append("AI slop check failed.")
        verdict['blocking_issues'] = blockers
    else:
        verdict['verdict'] = 'PASS'
        verdict['master_render_permitted'] = True

    verdict['active_override_patch'] = {k: v for k, v in verdict['recommended_overrides'].items() if v is not None}
    verdict['metadata'] = {
        'edition_id': eid,
        'model': cfg['qa_critic_model'],
        'inspected_files': inspected,
        'evaluated_at_utc': datetime.now(timezone.utc).isoformat(),
    }

    out_v = qa_dir / 'qa_critic_verdict.json'
    out_v.write_text(json.dumps(verdict, indent=2))
    BATCH_STATE[eid] = {'status': f"QA_{verdict['verdict']}", 'note': verdict['summary'][:90]}

    print("=" * 78)
    print(f"VISION QA CRITIC [{eid}] -> VERDICT: {verdict['verdict']} | MASTER: {'UNLOCKED' if verdict['master_render_permitted'] else 'LOCKED'}")
    print("=" * 78)
    print("Summary      :", verdict['summary'])
    print("AI Slop Check:", verdict['ai_slop_check']['status'], "-", verdict['ai_slop_check']['assessment'])
    for k, c in verdict['criteria'].items():
        print(f"  [{c['status']:4s}] {k:34s} | {c['evidence']}")
        if c['status'] != 'PASS' and c['fix']:
            print(f"         -> Fix: {c['fix']}")
    if verdict['active_override_patch']:
        print(f"\\nCopy into Cell 1 EDITION_OVERRIDES['{eid}']:")
        print(json.dumps(verdict['active_override_patch'], indent=2))
    print(f"Saved verdict -> {out_v}")

for eid in EDITIONS_TO_RUN:
    run_stage9_vision_critic(CONFIGS[eid])

print("\\n" + "=" * 78)
print("FINAL ALL-HAWAII BATCH STATUS SUMMARY")
print("=" * 78)
for eid, st in BATCH_STATE.items():
    print(f"  {eid:14s} | {st['status']:22s} | {st['note']}")
""")

nb = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "kernelspec": {
            "display_name": "Python 3",
            "language": "python",
            "name": "python3",
        },
        "language_info": {
            "name": "python",
            "version": "3.10.0",
        },
        "accelerator": "GPU",
        "colab": {
            "provenance": [],
            "gpuType": "G4",
        },
    },
    "cells": cells,
}

OUT.write_text(json.dumps(nb, indent=2), encoding="utf-8")
print(f"Successfully generated {OUT} ({len(cells)} cells, {OUT.stat().st_size:,} bytes)")
print("AST-verified: all outer Python code cells AND nested Blender Cycles script passed with ZERO errors!")
