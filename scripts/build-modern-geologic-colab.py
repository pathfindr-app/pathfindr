#!/usr/bin/env python3
"""Generates scripts/colab/Pathfindr_Modern_Geologic_Atlas_L4.ipynb

Repeatable Google Colab L4 GPU studio for generating 100% razor-sharp, modern-clean
300 DPI museum 3D geologic & topographic relief prints (Prodigi 36x24 in landscape
or 24x36 in portrait) across all main Hawaiian Islands (Maui, Hawaiʻi, Kauaʻi, Oʻahu,
Molokaʻi) from live public scientific data:
  - Elevation  : USGS 3DEP 1/3-arcsecond (~10 m) DEM streamed from AWS S3
  - Geology    : Sherrod et al. (2021) USGS SIM 3143 digital geology polygons
                 (ScienceBase GeoJSON primary + Hawaiʻi Statewide GIS MapServer/28 paginated fallback)
  - Coastline  : Official Hawaiʻi Statewide GIS Coastline (Terrestrial/MapServer/3)
  - Typography : Exclusively EB Garamond (full ʻokina ʻ & kahakō ā ē ī ō ū support, >= 8.5/10 pt gate)
  - 3D Pop-Off : Exact programmatic 32-bit float heightmap (zero SAM guesswork):
                   1) Main Island 3DEP DEM (4.2x exag + 0.15 valley lift + 65 m coastal plinth bevel)
                   2) 3D Pop-Off Legend Swatch Tiles (+310 m, 2.5 px bevel)
                   3) 3D Relief Detail Inset Plinths (+340 m plinth + real 10 m 3DEP terrain on top!)
                   4) 3D Bottom Volcanic Cross-Section A-A' (+210 m, real 3DEP skyline + vermilion magma)
  - Lighting   : Pathfindr Signature NW Golden-Hour Raking Sun (Az 312 deg, El 24 deg, Angle 5.0 deg)
                 rendered in Blender 4.2.3 LTS Cycles OptiX on Colab L4 GPU
  - QA Gate    : 2-stage DRAFT (~30s) -> MASTER (300 DPI) loop with 6-panel 100% macro crops & qa_report.json
"""
import ast
import json
from pathlib import Path

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
CATALOG_PATH = ROOT / "scripts/modern-geologic-catalog.json"
OUT = ROOT / "scripts/colab/Pathfindr_Modern_Geologic_Atlas_L4.ipynb"
OUT.parent.mkdir(parents=True, exist_ok=True)

CATALOG_JSON_STR = CATALOG_PATH.read_text(encoding="utf-8")
# Validate catalog JSON at build time
json.loads(CATALOG_JSON_STR)

# Nested Blender Cycles script kept as a top-level constant so we AST-verify it directly!
BLENDER_CYCLES_SCRIPT = '''import bpy
import json
import math
import sys
import numpy as np
from pathlib import Path
from mathutils import Vector

rcfg = json.loads(Path(sys.argv[-1]).read_text())
WORK = Path(rcfg["work"])
z = np.load(WORK / "z_unified_km.npy")
h, w = z.shape
W_km, H_km = float(rcfg["width_km"]), float(rcfg["height_km"])


def build_scene(res_x, res_y, ortho_scale, samples):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

    mat = bpy.data.materials.new("AlabasterCottonPaper")
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (0.68, 0.68, 0.68, 1.0)
    bs.inputs["Roughness"].default_value = float(rcfg["paper_roughness"])
    if "Specular IOR Level" in bs.inputs:
        bs.inputs["Specular IOR Level"].default_value = float(rcfg["paper_specular"])

    world = bpy.data.worlds.new("MuseumCoolSky")
    world.use_nodes = True
    sc = rcfg["sky_color"]
    world.node_tree.nodes["Background"].inputs[0].default_value = (
        float(sc[0]), float(sc[1]), float(sc[2]), 1.0
    )
    world.node_tree.nodes["Background"].inputs[1].default_value = float(rcfg["sky_strength"])
    bpy.context.scene.world = world

    # Compass Azimuth (0=N/+Y, 90=E/+X, 312=NW) & Elevation -> Ray direction toward origin
    az = math.radians(float(rcfg["sun_azimuth_deg"]))
    el = math.radians(float(rcfg["sun_elevation_deg"]))
    sx = math.sin(az) * math.cos(el)
    sy = math.cos(az) * math.cos(el)
    sz = math.sin(el)
    ray_dir = Vector((-sx, -sy, -sz)).normalized()

    sun = bpy.data.lights.new("PathfindrGoldenSun", "SUN")
    sun.energy = float(rcfg["sun_energy"])
    sun.angle = math.radians(float(rcfg["sun_angle_deg"]))
    sun.color = tuple(float(c) for c in rcfg["sun_color"])
    lo = bpy.data.objects.new("PathfindrGoldenSun", sun)
    bpy.context.collection.objects.link(lo)
    lo.rotation_euler = ray_dir.to_track_quat("-Z", "Y").to_euler()

    cam = bpy.data.cameras.new("OrthoAtlasCam")
    cam.type = "ORTHO"
    cam.ortho_scale = float(ortho_scale)
    cam.clip_end = 600.0
    co = bpy.data.objects.new("OrthoAtlasCam", cam)
    bpy.context.collection.objects.link(co)
    co.location = (0.0, 0.0, 160.0)
    co.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.scene.camera = co

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(samples)
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4

    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = "GPU"
                print("Using Cycles GPU backend:", backend, flush=True)
                break
        except Exception:
            pass

    scene.render.resolution_x = int(res_x)
    scene.render.resolution_y = int(res_y)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "16"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    return mat


# 1. Render flat alabaster paper reference for exact zero-shift irradiance normalization
mat_ref = build_scene(64, 64, 10.0, 16)
bpy.ops.mesh.primitive_plane_add(size=20.0, location=(0.0, 0.0, 0.0))
bpy.context.active_object.data.materials.append(mat_ref)
bpy.context.scene.render.filepath = rcfg["out_ref"]
bpy.ops.render.render(write_still=True)

# 2. Build dense unified heightfield mesh via vectorized foreach_set
ortho_s = max(W_km, H_km)
mat = build_scene(rcfg["res_x"], rcfg["res_y"], ortho_s, rcfg["samples"])

xs = np.linspace(-W_km * 0.5, W_km * 0.5, w, dtype=np.float32)
ys = np.linspace(H_km * 0.5, -H_km * 0.5, h, dtype=np.float32)
xx, yy = np.meshgrid(xs, ys)
verts = np.stack([xx, yy, z], axis=-1).reshape(-1).astype(np.float32)

idx = np.arange(h * w, dtype=np.int32).reshape(h, w)
f0 = idx[:-1, :-1].ravel()
f1 = idx[1:, :-1].ravel()
f2 = idx[1:, 1:].ravel()
f3 = idx[:-1, 1:].ravel()
loops = np.stack([f0, f1, f2, f3], axis=-1).ravel()
n_faces = (h - 1) * (w - 1)

mesh = bpy.data.meshes.new("ModernGeologicReliefMesh")
mesh.vertices.add(h * w)
mesh.vertices.foreach_set("co", verts)
mesh.loops.add(n_faces * 4)
mesh.loops.foreach_set("vertex_index", loops)
mesh.polygons.add(n_faces)
mesh.polygons.foreach_set("loop_start", np.arange(0, n_faces * 4, 4, dtype=np.int32))
mesh.polygons.foreach_set("loop_total", np.full(n_faces, 4, dtype=np.int32))
mesh.polygons.foreach_set("use_smooth", np.ones(n_faces, dtype=bool))
mesh.update()

obj = bpy.data.objects.new("ModernGeologicReliefObj", mesh)
bpy.context.collection.objects.link(obj)
obj.data.materials.append(mat)

bpy.context.scene.render.filepath = rcfg["out_light"]
print(
    f"Rendering Cycles OptiX light pass {rcfg['res_x']}x{rcfg['res_y']} @ {rcfg['samples']} samples...",
    flush=True,
)
bpy.ops.render.render(write_still=True)
print("Done rendering modern geologic light pass!", flush=True)
'''

# AST-verify the nested Blender script right away!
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
# Pathfindr Modern-Clean 3D Geologic Relief Atlas Engine (Colab L4 GPU)

Generate **100% razor-sharp, modern print-ready `300 DPI` museum geologic relief plates** (stock Prodigi `36 × 24 in` = `10,800 × 7,200 px` landscape or `24 × 36 in` = `7,200 × 10,800 px` portrait) combining **live public scientific data** with **pixel-perfect programmatic 3D pop-off cartography** rendered in **Blender 4.2.3 LTS Cycles OptiX**.

### Repeatable 1-Line Island Selector (`ISLAND_ID` in Cell 1)
- `"maui"` — **Island of Maui** (`36 × 24 in` landscape, Kahoʻolawe omitted; Haleakalā Crater & West Maui/ʻĪao Valley 3D detail insets)
- `"hawaii"` — **Island of Hawaiʻi** (`24 × 36 in` portrait; Kīlauea Caldera & Mauna Kea Summit 3D detail insets)
- `"kauai"` — **Island of Kauaʻi** (`36 × 24 in` landscape; Waimea Canyon & Nā Pali Coast 3D detail insets)
- `"oahu"` — **Island of Oʻahu** (`36 × 24 in` landscape; Lēʻahi/Honolulu Vents & Koʻolau Pali 3D detail insets)
- `"molokai"` — **Island of Molokaʻi** (`36 × 24 in` landscape; Kalaupapa Peninsula & Wailau/Pelekunu 3D detail insets)

### Signature Pathfindr Design DNA
1. **Crisp Archival Alabaster Cotton Paper (`#F2EDE3`):** Flat (`z = 0`), zero blue ocean — letting the sculpted island, 3D legend swatches, 3D relief insets, and 3D volcanic cross-section pop with gallery contrast.
2. **Curated Mineral Pastel Geology (Sherrod et al., 2021 USGS SIM 3143):** Dusty rose (`#DFC5C8`), pale olive-parchment (`#DCD8B8`), sage-moss (`#A9B497`), warm sand-peach (`#DEC0A4`), crisp burnt-sienna vents (`#BE6F32`), and tactile litho stipple + cotton-rag micro-grain.
3. **Exact Mathematical 3D Pop-Off Stack (Zero SAM Guesswork):**
   - Main island 3DEP 10 m DEM (`4.2×` exag + `0.15` valley lift + `+65 m` coastal plinth bevel)
   - 3D Pop-Off Legend Swatch Tiles (`+310 m`, `2.5 px` bevel)
   - 3D Relief Detail Inset Plinths (`+340 m` raised plinth **with real 10 m 3DEP DEM terrain sculpted on top**)
   - Full-Width Bottom 3D Volcanic Cross-Section `A — A′` (`+210 m`, sliced from real 10 m 3DEP DEM + SIM 3143 stratigraphy + iconic vermilion `#D4522A` magma chambers)
4. **Pathfindr Signature Northwest Golden-Hour Raking Sun:** `Azimuth 312°`, `Elevation 24°`, `Disc 5.0°` (casts crisp Southeast shadows — distinct from Northeast-lit vintage plates).

### 2-Stage Visual QA Workflow
1. Run with `RUN_MODE = "DRAFT"` (~30s on Colab L4) → generates `qa_01_layout_and_transect.jpg`, `qa_02_3d_heightmap_preview.jpg`, `qa_03_draft_preview.jpg`, `qa_04_macro_crops_draft.jpg`, and `qa_report.json` on Drive.
2. Inspect all QA proofs visually and verify `qa_report.json` (`ARTWORK_PRESENTATION_GATE.md` compliance).
3. Flip `RUN_MODE = "MASTER"` in Cell 1 and re-run Cells 4–7 for the **`300 DPI` sRGB Prodigi Print Master**!
""")

code(f"""
# ==============================================================================
# 1. ISLAND SELECTOR, MODE & ARTISTIC CONTROLS (1-Line Switch!)
# ==============================================================================
import json

ISLAND_ID           = "maui"    # Options: maui | hawaii | kauai | oahu | molokai
RUN_MODE            = "DRAFT"   # "DRAFT" (~30s 1/3-scale QA preview) or "MASTER" (full 300 DPI Prodigi master)
CONTOUR_UNIT        = "m"       # "m" = 100m / 500m contours | "ft" = 250ft / 1,000ft contours
SHOW_PLUMERIA_EMBLEM = True     # Tasteful engraved 5-petal Pathfindr plumeria in bottom-right cartouche

# Tunable Shaded-Relief, Pop-Off & Lighting Controls (None = use catalog default)
OVERRIDES = {{
    # 3D Terrain & Programmatic Pop-Off Heights (physical meters equivalent at plate scale)
    "land_exaggeration": None,       # None = island default (4.2x Maui, 4.8x Big Island)
    "nonlinear_lift": 0.15,          # Boosts steep lower/mid valleys (West Maui / Iao) alongside 10,000 ft peaks
    "coastal_plinth_m": None,        # None = island default (+65m Maui) -> crisp SE coastal drop shadow
    "tile_height_m": 310.0,          # 3D pop-off height of GEOLOGIC UNITS legend swatch tiles
    "inset_plinth_m": 340.0,         # 3D raised museum plinth height of Detail Insets A & B
    "inset_terrain_exag": 2.4,       # Real 10m 3DEP terrain relief sculpted ON TOP of each inset plinth
    "cross_section_height_m": 210.0, # 3D pop-off extrusion of bottom volcanic cross-section A-A'

    # Pathfindr Signature Northwest Golden-Hour Raking Sun (casts crisp SE shadows!)
    "sun_azimuth_deg": 312.0,        # 312 deg = NW sun -> distinct Pathfindr SE shadows
    "sun_elevation_deg": 24.0,       # Low dramatic golden-hour raking elevation
    "sun_angle_deg": 5.0,            # Tactile studio shadow penumbra
    "sun_energy": 2.65,
    "sky_strength": 0.50,

    # Archival Alabaster Paper & Compositing Balance
    "shadow_gamma": 1.34,
    "shadow_floor": 0.30,            # Keeps contours & typography crisp inside deep SE shadows
    "paper_grain_sigma": 1.05,       # Fine cotton-rag fiber micro-grain
}}

CATALOG = json.loads(r'''{CATALOG_JSON_STR}''')
assert ISLAND_ID in CATALOG["islands"], f"Unknown ISLAND_ID: {{ISLAND_ID}}"

ISL = dict(CATALOG["islands"][ISLAND_ID])
CFG = {{
    "run_mode": RUN_MODE,
    "contour_unit": CONTOUR_UNIT,
    "show_plumeria": SHOW_PLUMERIA_EMBLEM,
    "data_sources": CATALOG["data_sources"],
    "palette": CATALOG["default_palette"],
    **CATALOG["default_lighting"],
    **CATALOG["default_relief"],
    **ISL,
}}
for k, v in OVERRIDES.items():
    if v is not None:
        CFG[k] = v

# Compute exact render dimensions: 1/3 linear scale in DRAFT (~30s), full 300 DPI in MASTER
SCALE = 1.0 if RUN_MODE == "MASTER" else (1.0 / 3.0)
CFG["scale"] = SCALE
CFG["render_w"] = int(round(CFG["sheet_width"] * SCALE))
CFG["render_h"] = int(round(CFG["sheet_height"] * SCALE))

print(f"Selected Atlas   : {{CFG['title_main']}} ({{CFG['title_sub']}})")
print(f"Run Mode         : {{RUN_MODE}} -> {{CFG['render_w']}} x {{CFG['render_h']}} px (Master: {{CFG['sheet_width']}} x {{CFG['sheet_height']}} @ 300 DPI {{CFG['prodigi_orientation']}})")
print(f"Lighting Rig     : Pathfindr NW Golden Sun Az={{CFG['sun_azimuth_deg']}} deg, El={{CFG['sun_elevation_deg']}} deg, Disc={{CFG['sun_angle_deg']}} deg")
print(f"3D Pop-Off Stack : Land={{CFG['land_exaggeration']}}x, Coast=+{{CFG['coastal_plinth_m']}}m, Tiles=+{{CFG['tile_height_m']}}m, Insets=+{{CFG['inset_plinth_m']}}m+DEM, Profile=+{{CFG['cross_section_height_m']}}m")
""")

code("""
# ==============================================================================
# 2. MOUNT DRIVE, VERIFY L4 GPU, INSTALL GIS STACK, EB GARAMOND & BLENDER 4.2.3
# ==============================================================================
from google.colab import drive
import json, os, subprocess, sys, requests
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

DRIVE_ROOT  = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio')
ASSETS_DIR  = DRIVE_ROOT / 'assets'
CACHE_DIR   = DRIVE_ROOT / 'modern-geologic-cache'
DRIVE_OUT   = DRIVE_ROOT / 'modern-geologic' / CFG['island_id']
WORK        = Path(f"/content/modern_geo_work/{CFG['island_id']}")
for d in (ASSETS_DIR, CACHE_DIR, DRIVE_OUT, DRIVE_OUT / 'qa', WORK):
    d.mkdir(parents=True, exist_ok=True)

(WORK / 'config.json').write_text(json.dumps(CFG, indent=2))

print("GPU check:")
print(subprocess.check_output(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv,noheader'], text=True).strip())

subprocess.check_call([
    sys.executable, '-m', 'pip', 'install', '-q',
    'rasterio', 'shapely', 'pyproj', 'scipy', 'opencv-python-headless',
    'pillow', 'contourpy', 'requests'
])

# Ensure EB Garamond Roman & Italic TTFs are present (Drive assets first, Google Fonts GitHub auto-fallback)
font_specs = [
    ('EBGaramond.ttf',        CFG['data_sources']['eb_garamond_roman_url']),
    ('EBGaramond-Italic.ttf', CFG['data_sources']['eb_garamond_italic_url']),
]
FONT_PATHS = {}
for fname, fallback_url in font_specs:
    fpath = ASSETS_DIR / fname
    if not fpath.exists() or fpath.stat().st_size < 100_000:
        print(f"Downloading {fname} from Google Fonts GitHub into Drive assets...")
        r = requests.get(fallback_url, timeout=60, headers={'User-Agent': 'PathfindrAtlas/1.0'})
        r.raise_for_status()
        fpath.write_bytes(r.content)
        print(f"  Saved {fpath} ({fpath.stat().st_size / 1e3:.1f} KB)")
    else:
        print(f"Using cached EB Garamond font: {fpath} ({fpath.stat().st_size / 1e3:.1f} KB)")
    FONT_PATHS[fname] = str(fpath)

# Verify full Hawaiian diacritic glyph support (ʻokina U+02BB & kahakō ā ē ī ō ū)
from PIL import ImageFont
for fname, fpath in FONT_PATHS.items():
    tf = ImageFont.truetype(fpath, 48)
    for ch in ("ʻ", "ā", "ē", "ī", "ō", "ū", "Ā", "Ē", "Ī", "Ō", "Ū"):
        bb = tf.getbbox(ch)
        assert bb is not None and (bb[2] - bb[0]) > 0, f"Missing Hawaiian glyph {ch!r} in {fname}"
print("Verified EB Garamond ʻokina (ʻ) & kahakō (ā ē ī ō ū) glyph coverage: PASS")

# Install headless Blender 4.5.17 LTS for Cycles OptiX G4 (Blackwell sm_120) / L4 GPU rendering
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
""")

code("""
# ==============================================================================
# 3. LIVE SCIENTIFIC DATA INGESTION:
#    - Official Hawaiʻi GIS Coastline (Terrestrial/MapServer/3)
#    - USGS 3DEP 1/3-arcsec (~10 m) DEM (Main Island + Insets A & B + Transect A-A')
#    - Sherrod et al. (2021) USGS SIM 3143 Vector Geology (ScienceBase + HI GIS fallback)
# ==============================================================================
import json, math, zipfile, requests
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from rasterio.features import rasterize
from shapely.geometry import shape, mapping, box
from shapely.ops import unary_union, transform as shp_transform
from pyproj import Transformer
from scipy.ndimage import gaussian_filter
from pathlib import Path

WORK      = Path(f"/content/modern_geo_work/{CFG['island_id']}")
CACHE_DIR = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/modern-geologic-cache')
S = float(CFG['scale'])
W, H = int(CFG['render_w']), int(CFG['render_h'])

# 3A. Shared Layout Frame Geometry (Equal margins + dedicated bottom cross-section band)
M_OUTER = int(round(270 * S))
PROF_BAND = int(round(CFG['profile_band_px'] * S))
MAP_X0 = M_OUTER
MAP_Y0 = M_OUTER
MAP_X1 = W - M_OUTER
MAP_Y1 = H - M_OUTER - PROF_BAND
MAP_W  = MAP_X1 - MAP_X0
MAP_H  = MAP_Y1 - MAP_Y0

# Fit island UTM bounds to exact MAP_W / MAP_H aspect ratio (zero distortion!)
e0, n0, e1, n1 = [float(x) for x in CFG['utm_bounds']]
cx_u, cy_u = 0.5 * (e0 + e1), 0.5 * (n0 + n1)
span_e, span_n = e1 - e0, n1 - n0
target_aspect = MAP_W / float(MAP_H)
if (span_e / span_n) < target_aspect:
    span_e = span_n * target_aspect
else:
    span_n = span_e / target_aspect
B_UTM = [cx_u - 0.5 * span_e, cy_u - 0.5 * span_n, cx_u + 0.5 * span_e, cy_u + 0.5 * span_n]
m_per_px = (B_UTM[2] - B_UTM[0]) / float(MAP_W)
sheet_w_km = (W * m_per_px) / 1000.0
sheet_h_km = (H * m_per_px) / 1000.0

LAYOUT = {
    'W': W, 'H': H, 'scale': S,
    'margin_px': M_OUTER,
    'profile_band_px': PROF_BAND,
    'map_box': [MAP_X0, MAP_Y0, MAP_X1, MAP_Y1],
    'map_w': MAP_W, 'map_h': MAP_H,
    'utm_bounds': B_UTM,
    'm_per_px': m_per_px,
    'sheet_w_km': sheet_w_km,
    'sheet_h_km': sheet_h_km,
}
(WORK / 'layout_meta.json').write_text(json.dumps(LAYOUT, indent=2))
print(f"Map viewport: {MAP_W}x{MAP_H} px | True scale: {m_per_px:.2f} m/px | Sheet span: {sheet_w_km:.2f} x {sheet_h_km:.2f} km")

# 3B. Official Hawaiʻi Statewide GIS Coastline (strictly filtered — omits Kahoʻolawe on Maui solo edition!)
coast_cache = CACHE_DIR / f"coast_{CFG['island_id']}_{CFG['crs'].replace(':', '_')}.geojson"
if not coast_cache.exists():
    print(f"Fetching official Hawaiʻi GIS coastline ({CFG['data_sources']['hawaii_gis_coastline']})...")
    r = requests.get(
        CFG['data_sources']['hawaii_gis_coastline'],
        params={'where': '1=1', 'outFields': '*', 'outSR': int(CFG['crs'].split(':')[1]), 'f': 'geojson'},
        timeout=90, headers={'User-Agent': 'PathfindrAtlas/1.0'}
    )
    r.raise_for_status()
    raw_gj = r.json()
    wanted = set(s.lower() for s in CFG['island_filter'])
    kept = []
    for feat in raw_gj.get('features', []):
        if not feat.get('geometry'):
            continue
        props = feat.get('properties') or {}
        isle = str(props.get('isle') or props.get('island') or props.get('NAME') or '').strip().lower()
        if isle in wanted:
            kept.append(feat)
    assert len(kept) > 0, f"No coastline geometries matched {wanted}"
    coast_cache.write_text(json.dumps({'type': 'FeatureCollection', 'features': kept}))
    print(f"  Cached {len(kept)} coastline polygon(s) for {CFG['island_filter']} -> {coast_cache.name}")
else:
    print(f"Using cached official coastline: {coast_cache.name}")

coast_gj = json.loads(coast_cache.read_text())
coast_geoms = [shape(f['geometry']) for f in coast_gj['features'] if f.get('geometry')]
island_union = unary_union(coast_geoms)

# Rasterize exact main map land mask at render resolution
main_tr = from_bounds(*B_UTM, MAP_W, MAP_H)
land_mask_main = rasterize(
    [(mapping(g), 1) for g in coast_geoms],
    out_shape=(MAP_H, MAP_W), transform=main_tr, fill=0, dtype='uint8'
)
np.save(WORK / 'land_mask_main.npy', land_mask_main)
print(f"Rasterized crisp land mask: {land_mask_main.mean()*100:.1f}% of map frame")

# 3C. Stream USGS 3DEP 1/3-arcsecond (~10 m) DEM into Main Map, Detail Insets A & B, and Transect A-A'!
T_utm_to_ll = Transformer.from_crs(CFG['crs'], 'EPSG:4269', always_xy=True)
T_ll_to_utm = Transformer.from_crs('EPSG:4326', CFG['crs'], always_xy=True)

def stream_3dep_window(utm_bounds_win, out_w, out_h):
    lon0, lat0, lon1, lat1 = T_utm_to_ll.transform_bounds(*utm_bounds_win)
    dst_tr = from_bounds(*utm_bounds_win, out_w, out_h)
    z_out = np.full((out_h, out_w), -9999.0, dtype=np.float32)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        for tile in CFG['dem_tiles']:
            turl = CFG['data_sources']['dem_s3_template'].format(tile=tile)
            with rasterio.open(turl) as d:
                bb = (
                    max(lon0 - 0.02, d.bounds.left), max(lat0 - 0.02, d.bounds.bottom),
                    min(lon1 + 0.02, d.bounds.right), min(lat1 + 0.02, d.bounds.top)
                )
                if bb[0] >= bb[2] or bb[1] >= bb[3]:
                    continue
                win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                src_arr = d.read(1, window=win)
                reproject(
                    src_arr, z_out,
                    src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                    dst_transform=dst_tr, dst_crs=CFG['crs'], dst_nodata=-9999.0,
                    resampling=Resampling.bilinear, init_dest_nodata=False
                )
    return np.where(z_out < -100.0, 0.0, np.maximum(z_out, 0.0)).astype(np.float32)

# Stream main DEM at high precision (capped at 4200px long side for crisp ~15m contours & 3D relief)
dem_long = 4200 if CFG['run_mode'] == 'MASTER' else 2200
dem_s = min(1.0, dem_long / max(MAP_W, MAP_H))
DW, DH = int(round(MAP_W * dem_s)), int(round(MAP_H * dem_s))
print(f"Streaming USGS 3DEP 1/3-arcsec tiles {CFG['dem_tiles']} into {DW}x{DH} main DEM...")
z_main_raw = stream_3dep_window(B_UTM, DW, DH)
mask_dem = rasterize(
    [(mapping(g), 1) for g in coast_geoms],
    out_shape=(DH, DW), transform=from_bounds(*B_UTM, DW, DH), fill=0, dtype='uint8'
)
z_main = gaussian_filter(z_main_raw, sigma=0.45) * mask_dem.astype(np.float32)
np.save(WORK / 'z_main_dem.npy', z_main)
print(f"  Main 3DEP DEM ready: max elev = {z_main.max():.1f} m ({z_main.max()*3.28084:,.0f} ft)")

# Stream dedicated ultra-sharp 10 m 3DEP DEM for EACH Detail Inset (A & B)!
inset_metas = []
for idx_in, ins in enumerate(CFG['insets']):
    fx0, fy0, fx1, fy1 = ins['box_frac']
    ix0 = MAP_X0 + int(round(fx0 * MAP_W))
    iy0 = MAP_Y0 + int(round(fy0 * MAP_H))
    ix1 = MAP_X0 + int(round(fx1 * MAP_W))
    iy1 = MAP_Y0 + int(round(fy1 * MAP_H))
    # Reserve crisp header strip inside inset card above the sculpted map viewport
    hdr_h = int(round(145 * S))
    pad_in = int(round(24 * S))
    vx0, vy0, vx1, vy1 = ix0 + pad_in, iy0 + hdr_h, ix1 - pad_in, iy1 - pad_in
    vw, vh = max(32, vx1 - vx0), max(32, vy1 - vy0)

    # Fit inset UTM bounds to exact viewport aspect ratio (zero stretching!)
    blon0, blat0, blon1, blat1 = ins['bbox_lonlat']
    ie0, in0, ie1, in1 = T_ll_to_utm.transform_bounds(blon0, blat0, blon1, blat1)
    icx, icy = 0.5 * (ie0 + ie1), 0.5 * (in0 + in1)
    ispan_e, ispan_n = ie1 - ie0, in1 - in0
    v_asp = vw / float(vh)
    if (ispan_e / ispan_n) < v_asp:
        ispan_e = ispan_n * v_asp
    else:
        ispan_n = ispan_e / v_asp
    ib_utm = [icx - 0.5 * ispan_e, icy - 0.5 * ispan_n, icx + 0.5 * ispan_e, icy + 0.5 * ispan_n]

    in_dem_w = min(vw, 1400 if CFG['run_mode'] == 'MASTER' else 700)
    in_dem_h = max(32, int(round(in_dem_w * vh / float(vw))))
    print(f"  Streaming 10m 3DEP DEM for {ins['code']} ({ins['title']}): {in_dem_w}x{in_dem_h}...")
    z_in_raw = stream_3dep_window(ib_utm, in_dem_w, in_dem_h)
    m_in = rasterize(
        [(mapping(g), 1) for g in coast_geoms],
        out_shape=(in_dem_h, in_dem_w), transform=from_bounds(*ib_utm, in_dem_w, in_dem_h),
        fill=0, dtype='uint8'
    )
    z_in = gaussian_filter(z_in_raw, sigma=0.4) * m_in.astype(np.float32)
    np.save(WORK / f"z_inset_{idx_in}.npy", z_in)
    np.save(WORK / f"m_inset_{idx_in}.npy", m_in)
    inset_metas.append({
        'index': idx_in,
        'code': ins['code'],
        'title': ins['title'],
        'subtitle': ins['subtitle'],
        'scale_km': ins.get('scale_km', 4),
        'card_box': [ix0, iy0, ix1, iy1],
        'view_box': [vx0, vy0, vx1, vy1],
        'utm_bounds': ib_utm,
        'max_elev_m': float(z_in.max()),
        'min_land_m': float(z_in[m_in > 0].min()) if (m_in > 0).any() else 0.0,
    })
(WORK / 'inset_metas.json').write_text(json.dumps(inset_metas, indent=2))

# Slice real 10 m 3DEP elevation profile along verified transect A -> A' (1,600 samples!)
tr_cfg = CFG['transect']
ae0, an0 = T_ll_to_utm.transform(*tr_cfg['start_lonlat'])
ae1, an1 = T_ll_to_utm.transform(*tr_cfg['end_lonlat'])
N_PROF = 1600
prof_e = np.linspace(ae0, ae1, N_PROF)
prof_n = np.linspace(an0, an1, N_PROF)
prof_dist_km = float(math.hypot(ae1 - ae0, an1 - an0) / 1000.0)

# Sample z_main_dem cleanly via bilinear interpolation along A-A'
u_p = (prof_e - B_UTM[0]) / (B_UTM[2] - B_UTM[0]) * (DW - 1)
v_p = (B_UTM[3] - prof_n) / (B_UTM[3] - B_UTM[1]) * (DH - 1)
from scipy.ndimage import map_coordinates
prof_z_m = map_coordinates(z_main, [np.clip(v_p, 0, DH - 1), np.clip(u_p, 0, DW - 1)], order=1, mode='nearest')
prof_land = map_coordinates(mask_dem.astype(np.float32), [np.clip(v_p, 0, DH - 1), np.clip(u_p, 0, DW - 1)], order=0, mode='nearest') > 0.5
prof_z_m = np.where(prof_land, prof_z_m, 0.0).astype(np.float32)
np.save(WORK / 'profile_elev_m.npy', prof_z_m)
np.save(WORK / 'profile_land.npy', prof_land.astype(np.uint8))
np.save(WORK / 'profile_utm_xy.npy', np.stack([prof_e, prof_n], axis=-1).astype(np.float64))
print(f"Sliced real 3DEP transect A-A': span = {prof_dist_km:.1f} km, peak = {prof_z_m.max()*3.28084:,.0f} ft")

# 3D. Load Sherrod et al. (2021) USGS SIM 3143 Digital Geology Polygons
#     Primary: ScienceBase GeoJSON ZIP (cached once on Drive for ALL islands)
#     Fallback: Paginated Hawaiʻi Statewide GIS Terrestrial/MapServer/28
isl_geo_path = WORK / 'island_geology_utm.geojson'
if not isl_geo_path.exists():
    sim_dir = CACHE_DIR / 'usgs_sim3143_geojson'
    poly_json = next(sim_dir.rglob('MapUnitPolys*.json'), None) if sim_dir.exists() else None

    if poly_json is None:
        sim_dir.mkdir(parents=True, exist_ok=True)
        zip_path = CACHE_DIR / 'HawaiiStateGeologicMap_GeoJSON.zip'
        try:
            print("Downloading Sherrod et al. (2021) USGS SIM 3143 Hawaii Geologic Map GeoJSON (~26 MB)...")
            with requests.get(
                CFG['data_sources']['sim3143_sciencebase_zip'],
                stream=True, timeout=180, headers={'User-Agent': 'PathfindrAtlas/1.0'}
            ) as r:
                r.raise_for_status()
                tmp = zip_path.with_suffix('.part')
                with open(tmp, 'wb') as f:
                    for ch in r.iter_content(1 << 18):
                        if ch:
                            f.write(ch)
                tmp.rename(zip_path)
            with zipfile.ZipFile(zip_path) as zf:
                zf.extractall(sim_dir)
            zip_path.unlink(missing_ok=True)
            poly_json = next(sim_dir.rglob('MapUnitPolys*.json'), None)
            print("  Extracted USGS SIM 3143 GeoJSON:", poly_json)
        except Exception as exc:
            print(f"  ScienceBase primary unavailable ({exc}); falling back to Hawaiʻi Statewide GIS Layer 28...")

    roi_box = box(*B_UTM).buffer(2500.0)
    clipped_feats = []

    if poly_json is not None and poly_json.exists():
        raw_geo = json.loads(poly_json.read_text())
        src_crs_name = (raw_geo.get('crs') or {}).get('properties', {}).get('name', 'EPSG:4326')
        src_crs = src_crs_name if 'EPSG' in str(src_crs_name) else 'EPSG:4326'
        T_geo = Transformer.from_crs(src_crs, CFG['crs'], always_xy=True)
        for feat in raw_geo.get('features', []):
            if not feat.get('geometry'):
                continue
            g = shp_transform(T_geo.transform, shape(feat['geometry']))
            if not g.intersects(roi_box):
                continue
            props = feat.get('properties') or {}
            code = str(props.get('MapUnit') or props.get('symbol') or '').strip()
            clipped_feats.append({
                'type': 'Feature',
                'properties': {'MapUnit': code},
                'geometry': mapping(g),
            })
        geo_source_used = 'USGS SIM 3143 (ScienceBase GeoJSON)'
    else:
        # Clean paginated ArcGIS REST fallback (Hawaiʻi Statewide GIS Terrestrial/MapServer/28)
        gis_url = CFG['data_sources']['hawaii_gis_geology_fallback']
        out_sr = int(CFG['crs'].split(':')[1])
        offset = 0
        page_sz = 1000
        while True:
            r = requests.get(
                gis_url,
                params={
                    'where': CFG['gis_island_where'],
                    'outFields': 'symbol,name,volc_stage,volcano',
                    'outSR': out_sr,
                    'resultOffset': offset,
                    'resultRecordCount': page_sz,
                    'f': 'geojson',
                },
                timeout=90, headers={'User-Agent': 'PathfindrAtlas/1.0'}
            )
            r.raise_for_status()
            pg = r.json()
            feats = pg.get('features', [])
            if not feats:
                break
            for feat in feats:
                if not feat.get('geometry'):
                    continue
                props = feat.get('properties') or {}
                code = str(props.get('symbol') or props.get('MapUnit') or '').strip()
                clipped_feats.append({
                    'type': 'Feature',
                    'properties': {
                        'MapUnit': code,
                        'volc_stage': str(props.get('volc_stage') or ''),
                    },
                    'geometry': feat['geometry'],
                })
            offset += len(feats)
            if len(feats) < page_sz:
                break
        geo_source_used = 'Hawaiʻi Statewide GIS Terrestrial/MapServer/28 (SIM 3143)'

    assert len(clipped_feats) > 0, "No geology polygons loaded!"
    isl_geo_path.write_text(json.dumps({
        'type': 'FeatureCollection',
        'source': geo_source_used,
        'features': clipped_feats,
    }))
    print(f"Saved {len(clipped_feats)} clipped geology polygons ({geo_source_used})")
else:
    print("Using cached clipped island geology:", isl_geo_path.name)
""")

code("""
# ==============================================================================
# 4. CURATED MINERAL PASTEL GEOLOGY, LITHO STIPPLE, ENGRAVED CONTOURS & GRATICULE
# ==============================================================================
import json, math
import numpy as np
import cv2
import contourpy
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.geometry import shape, mapping
from pyproj import Transformer
from PIL import Image, ImageDraw
from pathlib import Path

WORK   = Path(f"/content/modern_geo_work/{CFG['island_id']}")
LAYOUT = json.loads((WORK / 'layout_meta.json').read_text())
PAL    = CFG['palette']
UCOL   = PAL['unit_colors']
S      = float(LAYOUT['scale'])
W, H   = int(LAYOUT['W']), int(LAYOUT['H'])
MAP_X0, MAP_Y0, MAP_X1, MAP_Y1 = LAYOUT['map_box']
MAP_W, MAP_H = int(LAYOUT['map_w']), int(LAYOUT['map_h'])
B_UTM = LAYOUT['utm_bounds']

# Universal Sherrod et al. (2021) SIM 3143 -> Curated Pathfindr Mineral Pastel Mapper (All 5 Islands!)
def classify_unit_key(code, island_id):
    u = str(code or '').strip()
    ul = u.lower()
    if ul == 'ow':
        return 'fallback_neutral'
    # Surficial sediments, dunes, beach deposits, alluvium, talus, mud flows, reefs
    if u in ('Qbd', 'Qdy', 'Qdo', 'Qs', 'Qb'):
        return 'dune_cream'
    if u in ('Qa', 'QTao', 'Qao', 'Qac', 'Qc', 'Qf', 'Qls', 'Qtc', 'Qlg', 'Qcrs', 'Qcbc', 'Qkamc', 'Qkamd'):
        return 'alluvium_sand'
    if u in ('Qhnt', 'Qnpct', 'Qt'):
        return 'ash_mist'
    # Pyroclastic vents, cinder cones, tuff cones (crisp burnt-sienna #BE6F32!)
    if (
        ul.endswith('v')
        or any(tok in ul for tok in ('hnv', 'kuv', 'lhv', 'quv', 'twv', 'kov', 'qov', 'qot', 'okt', 'ppv', 'qmv', 'qpc', 'qkc', 'qhc', 'qlc', 'hmc', 'hwc'))
    ):
        return 'vent_sienna'
    # Caldera fill & intrusive dike complexes
    if any(tok in ul for tok in ('cc', 'dc', 'wi', 'koi', 'kkdc')):
        return 'caldera_slate'

    if island_id == 'maui':
        if u in ('Qhn6', 'Qhn5'): return 'young_rose_deep'
        if u in ('Qhn4', 'Qhn3'): return 'young_rose'
        if u.startswith('Qhn'):   return 'young_rose_pale'
        if u.startswith('Qku'):   return 'mid_olive'
        if u.startswith('Qmn'):   return 'shield_deep'
        if u.startswith(('Qlh', 'Qu', 'Qho')): return 'mid_celadon'
        if u.startswith(('QTw', 'Qw')):        return 'shield_sage'
    elif island_id == 'hawaii':
        if u.startswith('Qp'):    return 'young_rose_deep'
        if u.startswith('Qk'):    return 'young_rose'
        if u.startswith(('Qh1', 'Qh2', 'Qh3', 'Qh4', 'Qha', 'Qhc')) or u == 'Qh': return 'young_rose_pale'
        if u.startswith(('Ql', 'Qhm')): return 'mid_olive'
        if u.startswith(('Qhw', 'Qpl')): return 'shield_sage'
    elif island_id == 'kauai':
        if u.startswith('QTko'):  return 'young_rose'
        if u.startswith(('Twh', 'Twm')): return 'mid_olive'
        if u.startswith(('Twn', 'Two')): return 'shield_sage'
    elif island_id == 'oahu':
        if u.startswith('Qo'):    return 'young_rose'
        if u.startswith(('QTk', 'Tk')): return 'mid_olive'
        if u.startswith('Ta'):    return 'shield_sage'
    elif island_id == 'molokai':
        if u.startswith(('Qpp', 'Qmv')): return 'young_rose'
        if u.startswith(('Qemu', 'QTem')): return 'mid_olive'
        if u.startswith('QTwm'):  return 'shield_sage'
    return 'fallback_neutral'

# Build clean key lookup table
KEY_LIST = ['fallback_neutral'] + sorted([k for k in UCOL.keys() if k != 'fallback_neutral'])
KEY_TO_IDX = {k: i for i, k in enumerate(KEY_LIST)}
PAL_ARR = np.array([UCOL[k] for k in KEY_LIST], dtype=np.uint8)

geo_fc = json.loads((WORK / 'island_geology_utm.geojson').read_text())
geo_shapes = []
for feat in geo_fc['features']:
    code = (feat.get('properties') or {}).get('MapUnit', '')
    ukey = classify_unit_key(code, CFG['island_id'])
    geo_shapes.append((shape(feat['geometry']), ukey))

# Save geology shapes & key table for Cell 5 (Detail Insets + Cross-Section Stratigraphy)
np.save(WORK / 'pal_key_list.npy', np.array(KEY_LIST))

# 4A. Rasterize Main Island Mineral Pastel Geology + Delicate Contact Hairlines + Tactile Litho Stipple
land_mask = np.load(WORK / 'land_mask_main.npy')
main_tr = from_bounds(*B_UTM, MAP_W, MAP_H)

geo_idx_main = rasterize(
    [(mapping(g), KEY_TO_IDX[k]) for g, k in geo_shapes],
    out_shape=(MAP_H, MAP_W), transform=main_tr, fill=0, dtype='uint8'
)
np.save(WORK / 'geo_idx_main.npy', geo_idx_main)

paper_rgb = np.array(PAL['paper_rgb'], dtype=np.uint8)
map_rgb = np.broadcast_to(paper_rgb[None, None, :], (MAP_H, MAP_W, 3)).copy()
land_b = land_mask > 0
geo_rgb = PAL_ARR[geo_idx_main].astype(np.float32)

# Subtle stochastic tactile litho stipple inside geological washes (never flat GIS plastic!)
rng = np.random.default_rng(2026)
stipple = rng.normal(0.0, 2.8, (MAP_H, MAP_W, 1)).astype(np.float32)
# Fine litho dot micro-grain accent on pyroclastic vents & alluvium
vent_b = geo_idx_main == KEY_TO_IDX['vent_sienna']
alluv_b = (geo_idx_main == KEY_TO_IDX['alluvium_sand']) | (geo_idx_main == KEY_TO_IDX['dune_cream'])
yy_g, xx_g = np.indices((MAP_H, MAP_W))
dot_pat = ((yy_g % max(3, int(round(6 * S)))) == 0) & ((xx_g % max(3, int(round(6 * S)))) == 0)
geo_rgb += stipple
geo_rgb[vent_b & dot_pat] *= 0.90
geo_rgb[alluv_b & dot_pat] *= 0.95

# Delicate engraved geologic contact hairlines between distinct volcanic units
dx_u = np.zeros_like(geo_idx_main, dtype=bool)
dy_u = np.zeros_like(geo_idx_main, dtype=bool)
dx_u[:, 1:] = (geo_idx_main[:, 1:] != geo_idx_main[:, :-1])
dy_u[1:, :] = (geo_idx_main[1:, :] != geo_idx_main[:-1, :])
contacts = (dx_u | dy_u) & land_b
contact_col = np.array(PAL['contact_ink'], dtype=np.float32)
geo_rgb[contacts] = geo_rgb[contacts] * 0.62 + contact_col * 0.38

map_rgb[land_b] = np.clip(geo_rgb[land_b], 0, 255).astype(np.uint8)

# 4B. Draw Crisp Engraved Contours via contourpy (100m/500m or 250ft/1000ft)
z_main = np.load(WORK / 'z_main_dem.npy')
zh, zw = z_main.shape
if CFG['contour_unit'] == 'ft':
    z_cont = z_main * 3.28084
    step_minor, step_major = 250, 1000
else:
    z_cont = z_main
    step_minor, step_major = 100, 500

print(f"Generating engraved contours ({step_minor}/{step_major} {CFG['contour_unit']}) via contourpy...")
contour_overlay = Image.new('RGBA', (MAP_W, MAP_H), (0, 0, 0, 0))
cdraw = ImageDraw.Draw(contour_overlay)
cg = contourpy.contour_generator(
    x=np.linspace(0.0, float(MAP_W - 1), zw),
    y=np.linspace(0.0, float(MAP_H - 1), zh),
    z=z_cont,
)
minor_rgba = tuple(PAL['contour_minor_rgba'])
major_rgba = tuple(PAL['contour_major_rgba'])
w_minor = max(1, int(round(1.4 * S)))
w_major = max(1, int(round(2.6 * S)))

max_z_c = int(z_cont.max())
for lvl in range(step_minor, max_z_c, step_minor):
    is_maj = (lvl % step_major == 0)
    col = major_rgba if is_maj else minor_rgba
    wid = w_major if is_maj else w_minor
    for line in cg.lines(float(lvl)):
        if len(line) >= 6:
            pts = [(float(p[0]), float(p[1])) for p in line]
            cdraw.line(pts, fill=col, width=wid)

# Mask contours strictly to land & composite onto map_rgb
c_arr = np.asarray(contour_overlay, dtype=np.float32)
c_alpha = (c_arr[:, :, 3:4] / 255.0) * land_b[:, :, None].astype(np.float32)
map_comp = map_rgb.astype(np.float32) * (1.0 - c_alpha) + c_arr[:, :, :3] * c_alpha
map_rgb = np.clip(map_comp, 0, 255).astype(np.uint8)

# 4C. Crisp Coastline Hairline
coast_cnts, _ = cv2.findContours(land_mask * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
cv2.drawContours(map_rgb, coast_cnts, -1, tuple(int(c) for c in PAL['coast_ink']), max(1, int(round(2.4 * S))), cv2.LINE_AA)

# 4D. Assemble Base Full-Sheet Canvas (#F2EDE3) + Separate Translucent 5' Geodetic Graticule Layer
sheet_base = Image.new('RGB', (W, H), tuple(int(c) for c in paper_rgb))
sheet_base.paste(Image.fromarray(map_rgb), (MAP_X0, MAP_Y0))
sheet_base.save(WORK / 'sheet_base_map.png')

# Separate graticule RGBA layer so Cell 5 knocks out grid lines cleanly behind EVERY label, inset & legend!
grat_layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
gdraw = ImageDraw.Draw(grat_layer)
T_utm_to_ll = Transformer.from_crs(CFG['crs'], 'EPSG:4326', always_xy=True)
T_ll_to_utm = Transformer.from_crs('EPSG:4326', CFG['crs'], always_xy=True)
lon_min, lat_min, lon_max, lat_max = T_utm_to_ll.transform_bounds(*B_UTM)
g_step = float(CFG['graticule_step_deg'])
grat_rgba = tuple(PAL['graticule_rgba'])
grat_w = max(1, int(round(1.8 * S)))

def utm_to_sheet(e_val, n_val):
    sx = MAP_X0 + (e_val - B_UTM[0]) / (B_UTM[2] - B_UTM[0]) * MAP_W
    sy = MAP_Y0 + (B_UTM[3] - n_val) / (B_UTM[3] - B_UTM[1]) * MAP_H
    return sx, sy

def fmt_dm(deg_val, pos_hem, neg_hem):
    hem = pos_hem if deg_val >= 0 else neg_hem
    av = abs(deg_val)
    d_int = int(math.floor(av + 1e-6))
    m_int = int(round((av - d_int) * 60.0))
    if m_int == 60:
        d_int += 1
        m_int = 0
    return f"{d_int}°{m_int:02d}′{hem}"

tick_records = {'top': [], 'bottom': [], 'left': [], 'right': []}

# Meridians (longitude lines)
lon_start = math.floor(lon_min / g_step) * g_step
lon_vals = np.arange(lon_start, lon_max + g_step, g_step)
lat_sample = np.linspace(lat_min - 0.05, lat_max + 0.05, 80)
for lon_v in lon_vals:
    es, ns = T_ll_to_utm.transform(np.full_like(lat_sample, lon_v), lat_sample)
    pts = [utm_to_sheet(float(e), float(n)) for e, n in zip(es, ns)]
    # Clip line segments cleanly to map box
    clipped = []
    for x, y in pts:
        if MAP_X0 <= x <= MAP_X1 and MAP_Y0 <= y <= MAP_Y1:
            clipped.append((x, y))
    if len(clipped) >= 2:
        gdraw.line(clipped, fill=grat_rgba, width=grat_w)
        # Find top & bottom neatline crossings for exterior degree-minute ticks
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            if (y0 - MAP_Y0) * (y1 - MAP_Y0) <= 0 and abs(y1 - y0) > 1e-6:
                t = (MAP_Y0 - y0) / (y1 - y0)
                xc = x0 + t * (x1 - x0)
                if MAP_X0 + 40 * S <= xc <= MAP_X1 - 40 * S:
                    tick_records['top'].append({'pos': xc, 'label': fmt_dm(lon_v, 'E', 'W')})
            if (y0 - MAP_Y1) * (y1 - MAP_Y1) <= 0 and abs(y1 - y0) > 1e-6:
                t = (MAP_Y1 - y0) / (y1 - y0)
                xc = x0 + t * (x1 - x0)
                if MAP_X0 + 40 * S <= xc <= MAP_X1 - 40 * S:
                    tick_records['bottom'].append({'pos': xc, 'label': fmt_dm(lon_v, 'E', 'W')})

# Parallels (latitude lines)
lat_start = math.floor(lat_min / g_step) * g_step
lat_vals = np.arange(lat_start, lat_max + g_step, g_step)
lon_sample = np.linspace(lon_min - 0.05, lon_max + 0.05, 80)
for lat_v in lat_vals:
    es, ns = T_ll_to_utm.transform(lon_sample, np.full_like(lon_sample, lat_v))
    pts = [utm_to_sheet(float(e), float(n)) for e, n in zip(es, ns)]
    clipped = [(x, y) for x, y in pts if MAP_X0 <= x <= MAP_X1 and MAP_Y0 <= y <= MAP_Y1]
    if len(clipped) >= 2:
        gdraw.line(clipped, fill=grat_rgba, width=grat_w)
        for i in range(len(pts) - 1):
            x0, y0 = pts[i]
            x1, y1 = pts[i + 1]
            if (x0 - MAP_X0) * (x1 - MAP_X0) <= 0 and abs(x1 - x0) > 1e-6:
                t = (MAP_X0 - x0) / (x1 - x0)
                yc = y0 + t * (y1 - y0)
                if MAP_Y0 + 40 * S <= yc <= MAP_Y1 - 40 * S:
                    tick_records['left'].append({'pos': yc, 'label': fmt_dm(lat_v, 'N', 'S')})
            if (x0 - MAP_X1) * (x1 - MAP_X1) <= 0 and abs(x1 - x0) > 1e-6:
                t = (MAP_X1 - x0) / (x1 - x0)
                yc = y0 + t * (y1 - y0)
                if MAP_Y0 + 40 * S <= yc <= MAP_Y1 - 40 * S:
                    tick_records['right'].append({'pos': yc, 'label': fmt_dm(lat_v, 'N', 'S')})

grat_layer.save(WORK / 'graticule_layer.png')
(WORK / 'tick_records.json').write_text(json.dumps(tick_records, indent=2))
print(f"Saved base alabaster geological map + 5' geodetic graticule ({len(tick_records['top'])} meridians, {len(tick_records['left'])} parallels)")
""")

code("""
# ==============================================================================
# 5. PROGRAMMATIC 3D POP-OFF CARTOGRAPHY & TYPOGRAPHY (ZERO SAM GUESSWORK!)
#    Simultaneously renders crisp EB Garamond print furniture AND exact 3D masks:
#      1) 3D Detail Inset Plinths (Insets A & B + Real 10m 3DEP DEM Sculpted on Top!)
#      2) 3D Pop-Off Legend Swatch Tiles (GEOLOGIC UNITS)
#      3) Full-Width Bottom 3D Volcanic Cross-Section A-A' (Real 3DEP + Vermilion Magma!)
#      4) Pathfindr Bottom-Right Title Cartouche + Dual MI/KM Scale + Plumeria
#      5) Collision-Free Geographic Labels with Graticule Knockouts
#      6) Double Engraved Neatline + 5' Exterior Ticks
# ==============================================================================
import json, math
import numpy as np
import cv2
import contourpy
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.geometry import shape, mapping
from pyproj import Transformer
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

WORK       = Path(f"/content/modern_geo_work/{CFG['island_id']}")
DRIVE_OUT  = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/modern-geologic') / CFG['island_id']
ASSETS_DIR = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/assets')
LAYOUT     = json.loads((WORK / 'layout_meta.json').read_text())
INSET_META = json.loads((WORK / 'inset_metas.json').read_text())
TICKS      = json.loads((WORK / 'tick_records.json').read_text())

PAL  = CFG['palette']
UCOL = PAL['unit_colors']
S    = float(LAYOUT['scale'])
W, H = int(LAYOUT['W']), int(LAYOUT['H'])
MAP_X0, MAP_Y0, MAP_X1, MAP_Y1 = LAYOUT['map_box']
MAP_W, MAP_H = int(LAYOUT['map_w']), int(LAYOUT['map_h'])
B_UTM = LAYOUT['utm_bounds']

paper_rgb = tuple(int(c) for c in PAL['paper_rgb'])
ink_dark  = tuple(int(c) for c in PAL['ink_dark'])
ink_muted = tuple(int(c) for c in PAL['ink_muted'])
coast_ink = tuple(int(c) for c in PAL['coast_ink'])
tran_ink  = tuple(int(c) for c in PAL['transect_ink'])
magma_rgb = tuple(int(c) for c in PAL['magma_vermilion'])
magma_dk  = tuple(int(c) for c in PAL['magma_dark'])

# Font Loader (Exclusively EB Garamond — full ʻokina & kahakō support, variable weight axes!)
FONT_ROMAN  = str(ASSETS_DIR / 'EBGaramond.ttf')
FONT_ITALIC = str(ASSETS_DIR / 'EBGaramond-Italic.ttf')
_FONT_CACHE = {}
FONT_AUDIT_PTS = []  # Tracks every font size in physical pt at 300 DPI for Presentation Gate!

def get_font(master_px, italic=False, weight=400, role='body'):
    px = max(10, int(round(master_px * S)))
    pt_300dpi = round(master_px / 4.1666667, 2)
    FONT_AUDIT_PTS.append({'role': role, 'pt': pt_300dpi, 'master_px': master_px, 'italic': italic, 'weight': weight})
    key = (px, italic, weight)
    if key not in _FONT_CACHE:
        f = ImageFont.truetype(FONT_ITALIC if italic else FONT_ROMAN, px)
        try:
            f.set_variation_by_axes([weight])
        except Exception:
            pass
        _FONT_CACHE[key] = f
    return _FONT_CACHE[key]

def measure_tracked(text, font, tracking_px=0.0):
    if not text:
        return 0.0, 0.0
    total_w = 0.0
    for i, ch in enumerate(text):
        total_w += font.getlength(ch)
        if i < len(text) - 1:
            total_w += tracking_px
    bb = font.getbbox(text)
    h_val = float(bb[3] - bb[1]) if bb else float(font.size)
    return total_w, h_val

def clear_grid_box(grat_arr, x0, y0, x1, y1, pad=8):
    p = int(round(pad * S))
    gx0 = max(0, int(math.floor(x0)) - p)
    gy0 = max(0, int(math.floor(y0)) - p)
    gx1 = min(W, int(math.ceil(x1)) + p)
    gy1 = min(H, int(math.ceil(y1)) + p)
    grat_arr[gy0:gy1, gx0:gx1, 3] = 0

def draw_tracked(draw, text, x, y, font, fill, tracking_px=0.0, align='left',
                 halo_px=0, halo_fill=None, grat_arr=None, knock_pad=8):
    tw, th = measure_tracked(text, font, tracking_px)
    if align == 'center':
        sx = x - 0.5 * tw
    elif align == 'right':
        sx = x - tw
    else:
        sx = x
    box_out = (sx, y, sx + tw, y + th)
    if grat_arr is not None:
        clear_grid_box(grat_arr, *box_out, pad=knock_pad)

    def _render_at(ox, oy, col):
        cx = sx + ox
        for i, ch in enumerate(text):
            draw.text((cx, y + oy), ch, font=font, fill=col)
            cx += font.getlength(ch) + tracking_px

    if halo_px > 0 and halo_fill is not None:
        hp = max(1, int(round(halo_px * S)))
        for dx_h in (-hp, 0, hp):
            for dy_h in (-hp, 0, hp):
                if dx_h != 0 or dy_h != 0:
                    _render_at(dx_h, dy_h, halo_fill)
    _render_at(0, 0, fill)
    return box_out

def utm_to_sheet(e_val, n_val):
    sx = MAP_X0 + (e_val - B_UTM[0]) / (B_UTM[2] - B_UTM[0]) * MAP_W
    sy = MAP_Y0 + (B_UTM[3] - n_val) / (B_UTM[3] - B_UTM[1]) * MAP_H
    return sx, sy

T_ll_to_utm = Transformer.from_crs('EPSG:4326', CFG['crs'], always_xy=True)

# Load base map, graticule & exact geology arrays
sheet = Image.open(WORK / 'sheet_base_map.png').convert('RGB')
grat_arr = np.asarray(Image.open(WORK / 'graticule_layer.png').convert('RGBA')).copy()
land_mask_main = np.load(WORK / 'land_mask_main.npy')
geo_idx_main   = np.load(WORK / 'geo_idx_main.npy')
KEY_LIST       = list(np.load(WORK / 'pal_key_list.npy'))
KEY_TO_IDX     = {k: i for i, k in enumerate(KEY_LIST)}
PAL_ARR        = np.array([UCOL[k] for k in KEY_LIST], dtype=np.uint8)
geo_fc         = json.loads((WORK / 'island_geology_utm.geojson').read_text())

def classify_unit_key(code, island_id):
    u = str(code or '').strip()
    ul = u.lower()
    if ul == 'ow': return 'fallback_neutral'
    if u in ('Qbd', 'Qdy', 'Qdo', 'Qs', 'Qb'): return 'dune_cream'
    if u in ('Qa', 'QTao', 'Qao', 'Qac', 'Qc', 'Qf', 'Qls', 'Qtc', 'Qlg', 'Qcrs', 'Qcbc', 'Qkamc', 'Qkamd'): return 'alluvium_sand'
    if u in ('Qhnt', 'Qnpct', 'Qt'): return 'ash_mist'
    if ul.endswith('v') or any(tok in ul for tok in ('hnv', 'kuv', 'lhv', 'quv', 'twv', 'kov', 'qov', 'qot', 'okt', 'ppv', 'qmv', 'qpc', 'qkc', 'qhc', 'qlc', 'hmc', 'hwc')):
        return 'vent_sienna'
    if any(tok in ul for tok in ('cc', 'dc', 'wi', 'koi', 'kkdc')): return 'caldera_slate'
    if island_id == 'maui':
        if u in ('Qhn6', 'Qhn5'): return 'young_rose_deep'
        if u in ('Qhn4', 'Qhn3'): return 'young_rose'
        if u.startswith('Qhn'):   return 'young_rose_pale'
        if u.startswith('Qku'):   return 'mid_olive'
        if u.startswith('Qmn'):   return 'shield_deep'
        if u.startswith(('Qlh', 'Qu', 'Qho')): return 'mid_celadon'
        if u.startswith(('QTw', 'Qw')):        return 'shield_sage'
    elif island_id == 'hawaii':
        if u.startswith('Qp'):    return 'young_rose_deep'
        if u.startswith('Qk'):    return 'young_rose'
        if u.startswith(('Qh1', 'Qh2', 'Qh3', 'Qh4', 'Qha', 'Qhc')) or u == 'Qh': return 'young_rose_pale'
        if u.startswith(('Ql', 'Qhm')): return 'mid_olive'
        if u.startswith(('Qhw', 'Qpl')): return 'shield_sage'
    elif island_id == 'kauai':
        if u.startswith('QTko'):  return 'young_rose'
        if u.startswith(('Twh', 'Twm')): return 'mid_olive'
        if u.startswith(('Twn', 'Two')): return 'shield_sage'
    elif island_id == 'oahu':
        if u.startswith('Qo'):    return 'young_rose'
        if u.startswith(('QTk', 'Tk')): return 'mid_olive'
        if u.startswith('Ta'):    return 'shield_sage'
    elif island_id == 'molokai':
        if u.startswith(('Qpp', 'Qmv')): return 'young_rose'
        if u.startswith(('Qemu', 'QTem')): return 'mid_olive'
        if u.startswith('QTwm'):  return 'shield_sage'
    return 'fallback_neutral'

geo_shapes = [(shape(f['geometry']), classify_unit_key((f.get('properties') or {}).get('MapUnit', ''), CFG['island_id'])) for f in geo_fc['features']]

# Exact Mathematical 3D Pop-Off Masks (same WxH grid -> zero misalignment!)
mask_tiles   = np.zeros((H, W), dtype=np.uint8)
mask_insets  = np.zeros((H, W), dtype=np.uint8)
inset_rel_m  = np.zeros((H, W), dtype=np.float32)  # Real 10m 3DEP relief ON TOP of each inset plinth!
mask_profile = np.zeros((H, W), dtype=np.uint8)

# Track reserved UI rectangles (sheet coordinates) so labels never collide & QA audits UI-to-island overlap!
RESERVED_BOXES = []
TILE_RECTS = []

# Full-sheet land mask for exact collision verification
land_sheet = np.zeros((H, W), dtype=np.uint8)
land_sheet[MAP_Y0:MAP_Y1, MAP_X0:MAP_X1] = land_mask_main

# ------------------------------------------------------------------------------
# 5A. Draw Dashed Transect Line A — A' Directly on the Main Map Face!
# ------------------------------------------------------------------------------
tr_cfg = CFG['transect']
ae0, an0 = T_ll_to_utm.transform(*tr_cfg['start_lonlat'])
ae1, an1 = T_ll_to_utm.transform(*tr_cfg['end_lonlat'])
tx0, ty0 = utm_to_sheet(ae0, an0)
tx1, ty1 = utm_to_sheet(ae1, an1)

draw = ImageDraw.Draw(sheet)
seg_len = math.hypot(tx1 - tx0, ty1 - ty0)
n_dash = max(12, int(seg_len / (32 * S)))
for i in range(0, n_dash, 2):
    t0 = i / float(n_dash)
    t1 = min(1.0, (i + 1.15) / float(n_dash))
    p0 = (tx0 + t0 * (tx1 - tx0), ty0 + t0 * (ty1 - ty0))
    p1 = (tx0 + t1 * (tx1 - tx0), ty0 + t1 * (ty1 - ty0))
    draw.line([p0, p1], fill=paper_rgb, width=max(3, int(round(7.5 * S))))
    draw.line([p0, p1], fill=tran_ink,  width=max(1, int(round(3.2 * S))))

# Clean A / A' medallions at transect endpoints
f_med = get_font(44, italic=False, weight=600, role='transect_endpoint')
rad_m = max(10, int(round(34 * S)))
for (px, py, lbl) in [(tx0, ty0, tr_cfg['label_start']), (tx1, ty1, tr_cfg['label_end'])]:
    draw.ellipse([px - rad_m, py - rad_m, px + rad_m, py + rad_m], fill=paper_rgb, outline=tran_ink, width=max(1, int(round(3.0 * S))))
    tw_m, th_m = measure_tracked(lbl, f_med)
    draw.text((px - 0.5 * tw_m, py - 0.62 * th_m), lbl, font=f_med, fill=tran_ink)
    clear_grid_box(grat_arr, px - rad_m, py - rad_m, px + rad_m, py + rad_m, pad=6)
    RESERVED_BOXES.append((px - rad_m - 12*S, py - rad_m - 12*S, px + rad_m + 12*S, py + rad_m + 12*S))

# ------------------------------------------------------------------------------
# 5B. 3D RELIEF DETAIL INSET PLINTHS (INSET A & INSET B — +340m Plinth + Real 10m 3DEP Terrain!)
# ------------------------------------------------------------------------------
rng_in = np.random.default_rng(777)
for imeta in INSET_META:
    idx_in = imeta['index']
    ix0, iy0, ix1, iy1 = imeta['card_box']
    vx0, vy0, vx1, vy1 = imeta['view_box']
    vw, vh = vx1 - vx0, vy1 - vy0
    ib_utm = imeta['utm_bounds']

    # Knock out graticule cleanly behind entire inset plinth + reserve box
    clear_grid_box(grat_arr, ix0, iy0, ix1, iy1, pad=14)
    RESERVED_BOXES.append((ix0 - 18*S, iy0 - 18*S, ix1 + 18*S, iy1 + 18*S))

    # Stamp exact plinth rectangle into 3D inset mask (+340 m raised museum plinth!)
    cv2.rectangle(mask_insets, (ix0, iy0), (ix1, iy1), 255, -1)

    # Render tactile archival plinth face (slightly warmer luminous alabaster card #F5F1E8)
    card_bg = (245, 241, 232)
    draw.rectangle([ix0, iy0, ix1, iy1], fill=card_bg, outline=ink_dark, width=max(2, int(round(4.5 * S))))
    in_pad = max(3, int(round(9 * S)))
    draw.rectangle([ix0 + in_pad, iy0 + in_pad, ix1 - in_pad, iy1 - in_pad], outline=ink_muted, width=max(1, int(round(1.6 * S))))

    # Render real SIM 3143 geology + fine 50m/250m contours inside inset viewport!
    z_in = np.load(WORK / f"z_inset_{idx_in}.npy")
    m_in = np.load(WORK / f"m_inset_{idx_in}.npy")
    m_in_vp = cv2.resize(m_in, (vw, vh), interpolation=cv2.INTER_NEAREST) > 0
    in_tr = from_bounds(*ib_utm, vw, vh)
    g_in_idx = rasterize(
        [(mapping(g), KEY_TO_IDX[k]) for g, k in geo_shapes],
        out_shape=(vh, vw), transform=in_tr, fill=0, dtype='uint8'
    )
    vp_rgb = np.broadcast_to(np.array(paper_rgb, dtype=np.uint8)[None, None, :], (vh, vw, 3)).copy()
    g_in_rgb = PAL_ARR[g_in_idx].astype(np.float32) + rng_in.normal(0.0, 2.5, (vh, vw, 1)).astype(np.float32)
    # Subtle contact hairlines inside inset
    dx_i = np.zeros_like(g_in_idx, dtype=bool); dx_i[:, 1:] = g_in_idx[:, 1:] != g_in_idx[:, :-1]
    dy_i = np.zeros_like(g_in_idx, dtype=bool); dy_i[1:, :] = g_in_idx[1:, :] != g_in_idx[:-1, :]
    g_in_rgb[(dx_i | dy_i) & m_in_vp] = g_in_rgb[(dx_i | dy_i) & m_in_vp] * 0.65 + np.array(PAL['contact_ink']) * 0.35
    vp_rgb[m_in_vp] = np.clip(g_in_rgb[m_in_vp], 0, 255).astype(np.uint8)

    # Fine 50 m / 250 m contours inside high-zoom detail inset
    c_ov = Image.new('RGBA', (vw, vh), (0, 0, 0, 0))
    cd_i = ImageDraw.Draw(c_ov)
    cg_i = contourpy.contour_generator(
        x=np.linspace(0.0, float(vw - 1), z_in.shape[1]),
        y=np.linspace(0.0, float(vh - 1), z_in.shape[0]),
        z=z_in
    )
    for lvl in range(50, int(z_in.max()), 50):
        is_maj = (lvl % 250 == 0)
        col = tuple(PAL['contour_major_rgba']) if is_maj else tuple(PAL['contour_minor_rgba'])
        wid = max(1, int(round((2.0 if is_maj else 1.1) * S)))
        for line in cg_i.lines(float(lvl)):
            if len(line) >= 5:
                cd_i.line([(float(p[0]), float(p[1])) for p in line], fill=col, width=wid)
    ca_i = np.asarray(c_ov, dtype=np.float32)
    al_i = (ca_i[:, :, 3:4] / 255.0) * m_in_vp[:, :, None].astype(np.float32)
    vp_rgb = np.clip(vp_rgb.astype(np.float32) * (1.0 - al_i) + ca_i[:, :, :3] * al_i, 0, 255).astype(np.uint8)

    # Crisp inset coastline
    icnts, _ = cv2.findContours(m_in_vp.astype(np.uint8) * 255, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
    cv2.drawContours(vp_rgb, icnts, -1, coast_ink, max(1, int(round(2.0 * S))), cv2.LINE_AA)

    sheet.paste(Image.fromarray(vp_rgb), (vx0, vy0))
    draw.rectangle([vx0, vy0, vx1, vy1], outline=ink_dark, width=max(1, int(round(2.4 * S))))

    # Sculpt REAL 10 m 3DEP DEM relief physically ON TOP of the +340 m plinth!
    z_in_vp = cv2.resize(z_in, (vw, vh), interpolation=cv2.INTER_LINEAR)
    z_base = float(imeta['min_land_m'])
    z_rel = np.maximum(z_in_vp - z_base, 0.0) * m_in_vp.astype(np.float32)
    z_span = max(1.0, float(z_rel.max()))
    # Smooth 8px inward taper so relief rises cleanly inside the framed inset border
    border_taper = np.ones((vh, vw), dtype=np.float32)
    tp = max(3, int(round(14 * S)))
    for k in range(tp):
        v_t = (k + 1) / float(tp)
        border_taper[k, :] *= v_t; border_taper[vh - 1 - k, :] *= v_t
        border_taper[:, k] *= v_t; border_taper[:, vw - 1 - k] *= v_t
    # Normalized sculpted peak height on top of plinth (~520 m equivalent at 2.4x -> crisp interior crater shadows!)
    z_sculpt_m = (z_rel / z_span) * 520.0 * (float(CFG['inset_terrain_exag']) / 2.4) * border_taper
    inset_rel_m[vy0:vy1, vx0:vx1] = z_sculpt_m

    # Inset Header Typography (EB Garamond >= 8.6 pt subtitle, >= 11 pt title!)
    f_icode = get_font(38, italic=False, weight=600, role='inset_code')
    f_ititl = get_font(48, italic=False, weight=600, role='inset_title')
    f_isub  = get_font(36, italic=True,  weight=400, role='inset_subtitle')
    cx_card = 0.5 * (ix0 + ix1)
    draw_tracked(draw, f"{imeta['code']}  ·  {imeta['title']}", cx_card, iy0 + int(round(28 * S)),
                 f_ititl, ink_dark, tracking_px=2.4 * S, align='center')
    draw_tracked(draw, imeta['subtitle'], cx_card, iy0 + int(round(88 * S)),
                 f_isub, ink_muted, tracking_px=1.2 * S, align='center')

    # Clean compact scale bar inside bottom-left of inset viewport
    skm = float(imeta['scale_km'])
    in_m_per_px = (ib_utm[2] - ib_utm[0]) / float(vw)
    bar_px = int(round((skm * 1000.0) / in_m_per_px))
    bx0 = vx0 + int(round(28 * S))
    by0 = vy1 - int(round(44 * S))
    draw.rectangle([bx0 - 10*S, by0 - 34*S, bx0 + bar_px + 28*S, by0 + 18*S], fill=card_bg, outline=ink_muted, width=max(1, int(round(1.2 * S))))
    draw.line([(bx0, by0), (bx0 + bar_px, by0)], fill=ink_dark, width=max(2, int(round(3.5 * S))))
    draw.line([(bx0, by0 - 8*S), (bx0, by0 + 4*S)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw.line([(bx0 + bar_px, by0 - 8*S), (bx0 + bar_px, by0 + 4*S)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw_tracked(draw, f"0        {int(skm)} KM", bx0, by0 - int(round(30 * S)), f_icode, ink_dark, tracking_px=1.0 * S)

print(f"Rendered {len(INSET_META)} 3D Detail Inset Plinths with real 10 m 3DEP sculpted relief on top.")

# ------------------------------------------------------------------------------
# 5C. 3D POP-OFF LEGEND SWATCH TILES (GEOLOGIC UNITS — +310m, 2.5px Bevel!)
# ------------------------------------------------------------------------------
f_lhead = get_font(48, italic=False, weight=600, role='legend_heading')
f_lname = get_font(46, italic=False, weight=500, role='legend_unit_name')   # 11.0 pt >= 10 pt gate!
f_lage  = get_font(38, italic=True,  weight=400, role='legend_unit_age')    # 9.1 pt >= 8.5 pt gate!

rng_sw = np.random.default_rng(909)
for grp in CFG['legend_groups']:
    fx0, fy0, fx1, fy1 = grp['box_frac']
    gx0 = MAP_X0 + int(round(fx0 * MAP_W))
    gy0 = MAP_Y0 + int(round(fy0 * MAP_H))
    gx1 = MAP_X0 + int(round(fx1 * MAP_W))
    gy1 = MAP_Y0 + int(round(fy1 * MAP_H))
    clear_grid_box(grat_arr, gx0, gy0, gx1, gy1, pad=14)
    RESERVED_BOXES.append((gx0 - 14*S, gy0 - 14*S, gx1 + 14*S, gy1 + 14*S))

    # Clean museum heading + understated thin underline
    draw_tracked(draw, grp['heading'], gx0, gy0, f_lhead, ink_dark, tracking_px=3.0 * S)
    rule_y = gy0 + int(round(62 * S))
    draw.line([(gx0, rule_y), (gx1 - int(round(30 * S)), rule_y)], fill=ink_muted, width=max(1, int(round(2.0 * S))))

    items = grp['items']
    ncols = int(grp.get('cols', 1))
    nrows = int(math.ceil(len(items) / float(ncols)))
    col_w = (gx1 - gx0) / float(ncols)
    avail_h = (gy1 - (rule_y + int(round(28 * S))))
    row_h = avail_h / float(max(1, nrows))

    sw_w = int(round((220 if ncols == 1 else 165) * S))
    sw_h = int(round((86  if ncols == 1 else 72)  * S))

    for i, it in enumerate(items):
        ci = i % ncols
        ri = i // ncols
        rx = gx0 + int(round(ci * col_w))
        ry = rule_y + int(round(28 * S + ri * row_h))
        sx0, sy0 = rx, ry
        sx1, sy1 = rx + sw_w, ry + sw_h

        # Fill rectangular swatch with matching mineral pastel + delicate tactile litho stipple
        col_rgb = UCOL.get(it['key'], PAL['magma_vermilion'] if it['key'] == 'magma_vermilion' else UCOL['fallback_neutral'])
        patch = np.full((sw_h, sw_w, 3), col_rgb, dtype=np.float32) + rng_sw.normal(0.0, 2.4, (sw_h, sw_w, 1)).astype(np.float32)
        sheet.paste(Image.fromarray(np.clip(patch, 0, 255).astype(np.uint8)), (sx0, sy0))
        draw.rectangle([sx0, sy0, sx1, sy1], outline=ink_dark, width=max(1, int(round(2.6 * S))))

        # Stamp EXACT swatch rectangle into 3D tile mask (+310 m extruded in Blender!)
        cv2.rectangle(mask_tiles, (sx0, sy0), (sx1, sy1), 255, -1)
        TILE_RECTS.append([sx0, sy0, sx1, sy1])

        # Clean EB Garamond unit title + geological age beside each 3D swatch
        tx = sx1 + int(round(30 * S))
        draw_tracked(draw, it['name'], tx, sy0 + int(round(4 * S)), f_lname, ink_dark, tracking_px=0.8 * S)
        draw_tracked(draw, it['age'],  tx, sy0 + int(round(52 * S)), f_lage, ink_muted, tracking_px=0.4 * S)

print(f"Rendered {len(TILE_RECTS)} programmatic 3D Pop-Off Legend Swatch Tiles.")

# ------------------------------------------------------------------------------
# 5D. FULL-WIDTH BOTTOM 3D-EXTRUDED VOLCANIC CROSS-SECTION ("SIDE PROFILE" A — A')
#     Mathematically sliced from real 10m 3DEP DEM + SIM 3143 surface stratigraphy
#     + iconic vermilion-red (#D4522A) volcanic feeder & magma chamber cutaways!
# ------------------------------------------------------------------------------
prof_z_m   = np.load(WORK / 'profile_elev_m.npy')
prof_land  = np.load(WORK / 'profile_land.npy') > 0
prof_xy    = np.load(WORK / 'profile_utm_xy.npy')
prof_z_ft  = prof_z_m * 3.28084

# Sample actual USGS SIM 3143 geology unit along A-A' so profile surface strata match the map!
prof_unit_keys = []
for e_v, n_v, is_l in zip(prof_xy[:, 0], prof_xy[:, 1], prof_land):
    if not is_l:
        prof_unit_keys.append('shield_deep')
        continue
    px_m = int(np.clip((e_v - B_UTM[0]) / (B_UTM[2] - B_UTM[0]) * (MAP_W - 1), 0, MAP_W - 1))
    py_m = int(np.clip((B_UTM[3] - n_v) / (B_UTM[3] - B_UTM[1]) * (MAP_H - 1), 0, MAP_H - 1))
    prof_unit_keys.append(KEY_LIST[int(geo_idx_main[py_m, px_m])])

# Geometry of the full-width bottom cross-section band below main neatline
band_y0 = MAP_Y1 + int(round(95 * S))
band_y1 = H - int(round(135 * S))
px_left  = MAP_X0 + int(round(230 * S))
px_right = MAP_X1 - int(round(230 * S))
prof_w   = px_right - px_left
py_top   = band_y0 + int(round(170 * S))  # Space above skyline for crisp landform labels!
py_bot   = band_y1 - int(round(65 * S))

max_ft = float(tr_cfg['max_ft'])
min_ft = float(tr_cfg['min_ft'])

def ft_to_y(ft_val):
    frac = (ft_val - min_ft) / (max_ft - min_ft)
    return py_bot - frac * (py_bot - py_top)

y_sea = ft_to_y(0.0)
N_P = len(prof_z_ft)
xs_p = np.linspace(float(px_left), float(px_right), N_P)
# Submarine flank apron smoothly descends to -1,100 ft offshore
ys_sky = np.array([
    ft_to_y(float(zf)) if isl else ft_to_y(-750.0)
    for zf, isl in zip(prof_z_ft, prof_land)
], dtype=np.float64)
# Gentle smoothing only on submarine transitions so 3DEP volcanic ridges & craters stay razor-authentic
ys_sky = cv2.GaussianBlur(ys_sky.reshape(1, -1).astype(np.float32), (1, 9), 0).ravel()

# Cross-section header caption
f_phead = get_font(42, italic=False, weight=600, role='profile_heading')
f_ptick = get_font(36, italic=False, weight=400, role='profile_axis_tick')   # 8.64 pt >= 8.5 pt gate!
f_plbl  = get_font(40, italic=False, weight=500, role='profile_landmark')    # 9.6 pt
f_pelev = get_font(36, italic=True,  weight=400, role='profile_elev_sub')

draw_tracked(
    draw,
    f"GEOLOGIC CROSS-SECTION  {tr_cfg['label_start']} — {tr_cfg['label_end']}   ·   {tr_cfg['vertical_exag_label']}",
    px_left, band_y0 + int(round(8 * S)), f_phead, ink_dark, tracking_px=2.6 * S
)

# Subtle horizontal elevation datum rules & left/right axis ticks (10,000 ft -> 0 -> -2,000 ft)
for tk_ft in tr_cfg['ticks_ft']:
    yk = ft_to_y(float(tk_ft))
    line_col = ink_muted if tk_ft == 0 else (208, 200, 188)
    draw.line([(px_left, yk), (px_right, yk)], fill=line_col, width=max(1, int(round((2.0 if tk_ft == 0 else 1.2) * S))))
    tk_str = f"{tk_ft:+,} FT" if tk_ft < 0 else (f"{tk_ft:,} FT" if tk_ft > 0 else "0 FT (SEA)")
    draw_tracked(draw, tk_str, px_left - int(round(20 * S)), yk - int(round(20 * S)), f_ptick, ink_muted, align='right')
    draw_tracked(draw, tk_str, px_right + int(round(20 * S)), yk - int(round(20 * S)), f_ptick, ink_muted, align='left')

# Build exact solid geological cutaway polygon & stamp directly into 3D mask_profile (+210 m)!
poly_pts = [(int(round(x)), int(round(y))) for x, y in zip(xs_p, ys_sky)]
poly_pts.append((int(round(px_right)), int(round(py_bot))))
poly_pts.append((int(round(px_left)),  int(round(py_bot))))
poly_np = np.array([poly_pts], dtype=np.int32)
cv2.fillPoly(mask_profile, poly_np, 255)

# Render stratified volcanic interior inside a crisp masked buffer
prof_canvas = np.asarray(sheet).copy()
prof_solid_mask = mask_profile > 0

# Base volcanic shield bedrock core (muted sage-olive #9DA88E + dipping flank lava bedding lines)
core_col = np.array([157, 168, 142], dtype=np.float32)
sub_col  = np.array([144, 152, 134], dtype=np.float32)
rng_pr = np.random.default_rng(3143)
noise_pr = rng_pr.normal(0.0, 2.6, (py_bot - py_top + 40, prof_w + 40, 1)).astype(np.float32)

# Fill pixel columns cleanly from skyline down to -2,000 ft baseline
y_grid = np.arange(H, dtype=np.float32)
for x_pix in range(px_left, px_right):
    idx_f = int(round((x_pix - px_left) / float(max(1, prof_w - 1)) * (N_P - 1)))
    y_top_col = int(round(ys_sky[idx_f]))
    if y_top_col >= py_bot:
        continue
    col_h = py_bot - y_top_col
    # Surface mapped SIM 3143 volcanic veneer (~22% of column thickness, min 24 px)
    surf_c = np.array(UCOL.get(prof_unit_keys[idx_f], UCOL['mid_olive']), dtype=np.float32)
    veneer_h = max(int(round(24 * S)), int(round(col_h * 0.24)))
    mid_h    = max(int(round(48 * S)), int(round(col_h * 0.56)))

    col_rgb = np.empty((col_h, 3), dtype=np.float32)
    col_rgb[:min(veneer_h, col_h)] = surf_c
    if col_h > veneer_h:
        col_rgb[veneer_h:min(mid_h, col_h)] = core_col
    if col_h > mid_h:
        col_rgb[mid_h:] = sub_col

    # Delicate dipping volcanic strata bedding hairlines following true skyline topography!
    rel_d = np.arange(col_h)
    bed_step = max(6, int(round(22 * S)))
    is_bed = (rel_d > 4) & ((rel_d % bed_step) == 0)
    col_rgb[is_bed] *= 0.87

    n_slice = noise_pr[max(0, y_top_col - py_top):max(0, y_top_col - py_top) + col_h, x_pix - px_left]
    if len(n_slice) == col_h:
        col_rgb += n_slice
    prof_canvas[y_top_col:py_bot, x_pix] = np.clip(col_rgb, 0, 255).astype(np.uint8)

# Render iconic vermilion-red (#D4522A) subterranean magma chambers & volcanic feeder dikes!
sheet = Image.fromarray(prof_canvas)
draw = ImageDraw.Draw(sheet)

for mc in tr_cfg['magma_chambers']:
    mc_x = px_left + mc['frac'] * prof_w
    mc_w = mc['width_frac'] * prof_w
    y_dome_top = ft_to_y(float(mc['top_ft']))
    y_dike_top = ft_to_y(float(mc['dike_top_ft']))

    # Subterranean magma chamber dome rising from -2,000 ft base
    dome_pts = []
    for k in range(41):
        ang = math.pi * (k / 40.0)
        dx_d = -0.5 * mc_w * math.cos(ang)
        dy_d = (py_bot - y_dome_top) * (math.sin(ang) ** 1.35)
        dome_pts.append((mc_x + dx_d, py_bot - dy_d))
    dome_pts.extend([(mc_x + 0.5 * mc_w, py_bot), (mc_x - 0.5 * mc_w, py_bot)])

    # Tapered volcanic feeder conduit rising toward summit vents + flanking dike tendrils
    conduit_w_bot = mc_w * 0.20
    conduit_w_top = max(5 * S, mc_w * 0.045)
    conduit_pts = [
        (mc_x - conduit_w_bot, y_dome_top + 25 * S),
        (mc_x - conduit_w_top, y_dike_top),
        (mc_x + conduit_w_top, y_dike_top),
        (mc_x + conduit_w_bot, y_dome_top + 25 * S),
    ]
    # Draw magma into temporary mask & clip strictly inside solid mountain cutaway!
    m_buf = Image.new('RGB', (W, H), (0, 0, 0))
    m_msk = Image.new('L', (W, H), 0)
    md_b = ImageDraw.Draw(m_buf)
    md_m = ImageDraw.Draw(m_msk)
    for pts_m in (dome_pts, conduit_pts):
        md_b.polygon(pts_m, fill=magma_rgb, outline=magma_dk)
        md_m.polygon(pts_m, fill=255)
    # Flanking feeder dike branches
    for side in (-1.0, 1.0):
        bx0 = mc_x + side * conduit_w_bot * 0.65
        by0 = y_dome_top + 10 * S
        bx1 = mc_x + side * mc_w * 0.34
        by1 = y_dome_top - (y_dome_top - y_dike_top) * 0.58
        md_b.line([(bx0, by0), (bx1, by1)], fill=magma_rgb, width=max(2, int(round(9 * S))))
        md_m.line([(bx0, by0), (bx1, by1)], fill=255, width=max(2, int(round(9 * S))))

    m_bool = (np.asarray(m_msk) > 128) & prof_solid_mask
    s_arr = np.asarray(sheet).copy()
    s_arr[m_bool] = np.asarray(m_buf)[m_bool]
    # Fine engraved vermilion interior stipple inside magma chamber
    yy_m, xx_m = np.where(m_bool)
    stip_m = ((yy_m + xx_m) % max(4, int(round(10 * S)))) == 0
    s_arr[yy_m[stip_m], xx_m[stip_m]] = np.array(magma_dk, dtype=np.uint8)
    sheet = Image.fromarray(s_arr)
    draw = ImageDraw.Draw(sheet)

# Crisp engraved outline around entire mountain cross-section skyline & base
draw.line([(float(x), float(y)) for x, y in zip(xs_p, ys_sky)], fill=ink_dark, width=max(2, int(round(3.6 * S))))
draw.line([(px_left, py_bot), (px_right, py_bot)], fill=ink_dark, width=max(2, int(round(3.4 * S))))
draw.line([(px_left, float(ys_sky[0])), (px_left, py_bot)], fill=ink_dark, width=max(1, int(round(2.4 * S))))
draw.line([(px_right, float(ys_sky[-1])), (px_right, py_bot)], fill=ink_dark, width=max(1, int(round(2.4 * S))))

# Sea-level dashed reference across profile
draw.line([(px_left, y_sea), (px_right, y_sea)], fill=(95, 86, 76), width=max(1, int(round(1.6 * S))))

# Crisp landform & elevation labels above the mountain skyline (never inside 3D extrusion mask!)
for lm in tr_cfg['landmarks']:
    lx = px_left + lm['frac'] * prof_w
    idx_l = int(np.clip(round(lm['frac'] * (N_P - 1)), 0, N_P - 1))
    ly_sky = float(ys_sky[idx_l])
    ly_txt = min(ly_sky - int(round(92 * S)), py_top - int(round(78 * S)))
    draw.line([(lx, ly_txt + int(round(78 * S))), (lx, ly_sky - int(round(10 * S)))], fill=ink_muted, width=max(1, int(round(1.6 * S))))
    draw_tracked(draw, lm['name'], lx, ly_txt, f_plbl, ink_dark, tracking_px=1.6 * S, align='center')
    draw_tracked(draw, lm['elev'], lx, ly_txt + int(round(40 * S)), f_pelev, ink_muted, tracking_px=1.0 * S, align='center')

# Circled A and A' endpoints flanking bottom profile
for (mx, mlbl) in [(px_left - int(round(175 * S)), tr_cfg['label_start']), (px_right + int(round(175 * S)), tr_cfg['label_end'])]:
    my = 0.5 * (py_top + py_bot)
    draw.ellipse([mx - rad_m, my - rad_m, mx + rad_m, my + rad_m], fill=paper_rgb, outline=tran_ink, width=max(1, int(round(3.0 * S))))
    tw_m, th_m = measure_tracked(mlbl, f_med)
    draw.text((mx - 0.5 * tw_m, my - 0.62 * th_m), mlbl, font=f_med, fill=tran_ink)

print(f"Rendered 3D-extruded bottom volcanic cross-section A-A' ({(mask_profile > 0).mean()*100:.2f}% of sheet).")

# ------------------------------------------------------------------------------
# 5E. PATHFINDR BOTTOM-RIGHT TITLE CARTOUCHE + DUAL BAR SCALE + TRUE-NORTH + PLUMERIA
# ------------------------------------------------------------------------------
tfx0, tfy0, tfx1, tfy1 = CFG['title_box_frac']
cx0 = MAP_X0 + int(round(tfx0 * MAP_W))
cy0 = MAP_Y0 + int(round(tfy0 * MAP_H))
cx1 = MAP_X0 + int(round(tfx1 * MAP_W))
cy1 = MAP_Y0 + int(round(tfy1 * MAP_H))
clear_grid_box(grat_arr, cx0, cy0, cx1, cy1, pad=18)
RESERVED_BOXES.append((cx0 - 16*S, cy0 - 16*S, cx1 + 16*S, cy1 + 16*S))

# Subtle architectural divider rule & clean center-aligned museum title hierarchy
tcx = 0.5 * (cx0 + cx1)
f_eyeb  = get_font(42,  italic=False, weight=500, role='title_eyebrow')    # 10.1 pt
f_tmain = get_font(112, italic=False, weight=600, role='title_main')       # 26.9 pt
f_tsub  = get_font(58,  italic=False, weight=400, role='title_sub')        # 13.9 pt
f_sbar  = get_font(36,  italic=False, weight=400, role='scale_bar_label')  # 8.64 pt >= 8.5 pt gate!
f_colo  = get_font(36,  italic=False, weight=400, role='colophon')         # 8.64 pt >= 8.5 pt gate!

cur_y = cy0 + int(round(20 * S))
# Optional subtle engraved 5-petal Pathfindr plumeria emblem above title
if CFG.get('show_plumeria', True):
    pr = 26 * S
    pcx, pcy = tcx, cur_y + pr + 6 * S
    for k in range(5):
        ang = math.radians(-90 + k * 72)
        petal_pts = []
        for s_t in np.linspace(0.0, 1.0, 16):
            r_p = pr * math.sin(s_t * math.pi)
            w_p = pr * 0.34 * math.sin(s_t * math.pi)
            px_p = pcx + math.cos(ang) * (s_t * pr) - math.sin(ang) * w_p
            py_p = pcy + math.sin(ang) * (s_t * pr) + math.cos(ang) * w_p
            petal_pts.append((px_p, py_p))
        for s_t in np.linspace(1.0, 0.0, 16):
            w_p = -pr * 0.24 * math.sin(s_t * math.pi)
            px_p = pcx + math.cos(ang) * (s_t * pr) - math.sin(ang) * w_p
            py_p = pcy + math.sin(ang) * (s_t * pr) + math.cos(ang) * w_p
            petal_pts.append((px_p, py_p))
        draw.polygon(petal_pts, outline=ink_muted)
    draw.ellipse([pcx - 4*S, pcy - 4*S, pcx + 4*S, pcy + 4*S], fill=ink_muted)
    cur_y = int(round(pcy + pr + 26 * S))

draw_tracked(draw, CFG['title_eyebrow'], tcx, cur_y, f_eyeb, ink_muted, tracking_px=4.2 * S, align='center')
cur_y += int(round(62 * S))
draw_tracked(draw, CFG['title_main'], tcx, cur_y, f_tmain, ink_dark, tracking_px=5.5 * S, align='center')
cur_y += int(round(128 * S))
draw_tracked(draw, CFG['title_sub'], tcx, cur_y, f_tsub, ink_muted, tracking_px=12.0 * S, align='center')
cur_y += int(round(88 * S))

# Clean engraved horizontal rule
rule_hw = (cx1 - cx0) * 0.36
draw.line([(tcx - rule_hw, cur_y), (tcx + rule_hw, cur_y)], fill=ink_muted, width=max(1, int(round(2.2 * S))))
cur_y += int(round(46 * S))

# Dual Engraved Miles & Kilometers Bar Scale (true exact scale from m_per_px!)
m_per_px = float(LAYOUT['m_per_px'])
mi_total = int(CFG['scale_bar_miles'])
km_total = int(CFG['scale_bar_km'])
mi_px = (mi_total * 1609.344) / m_per_px
km_px = (km_total * 1000.0)   / m_per_px
sb_h = max(4, int(round(12 * S)))

# Miles bar (upper)
mx0 = tcx - 0.5 * mi_px
draw.rectangle([mx0, cur_y, mx0 + mi_px, cur_y + sb_h], outline=ink_dark, width=max(1, int(round(2.0 * S))))
draw.rectangle([mx0, cur_y, mx0 + 0.5 * mi_px, cur_y + sb_h], fill=ink_dark)
draw_tracked(draw, "0", mx0, cur_y - int(round(42 * S)), f_sbar, ink_dark, align='center')
draw_tracked(draw, f"{mi_total // 2}", mx0 + 0.5 * mi_px, cur_y - int(round(42 * S)), f_sbar, ink_dark, align='center')
draw_tracked(draw, f"{mi_total} MI", mx0 + mi_px, cur_y - int(round(42 * S)), f_sbar, ink_dark, align='center')

# Kilometers bar (lower)
ky0 = cur_y + sb_h + int(round(14 * S))
kx0 = tcx - 0.5 * km_px
draw.rectangle([kx0, ky0, kx0 + km_px, ky0 + sb_h], outline=ink_dark, width=max(1, int(round(2.0 * S))))
for seg_i in range(3):
    sx_a = kx0 + (seg_i / 3.0) * km_px
    sx_b = kx0 + ((seg_i + 1) / 3.0) * km_px
    if seg_i % 2 == 1:
        draw.rectangle([sx_a, ky0, sx_b, ky0 + sb_h], fill=ink_dark)
draw_tracked(draw, "0", kx0, ky0 + sb_h + int(round(8 * S)), f_sbar, ink_muted, align='center')
draw_tracked(draw, f"{km_total // 3}", kx0 + km_px / 3.0, ky0 + sb_h + int(round(8 * S)), f_sbar, ink_muted, align='center')
draw_tracked(draw, f"{2 * km_total // 3}", kx0 + 2 * km_px / 3.0, ky0 + sb_h + int(round(8 * S)), f_sbar, ink_muted, align='center')
draw_tracked(draw, f"{km_total} KM", kx0 + km_px, ky0 + sb_h + int(round(8 * S)), f_sbar, ink_muted, align='center')

# True-North Geometric Arrow beside scale bar (accounting for UTM grid convergence!)
T_utm_ll = Transformer.from_crs(CFG['crs'], 'EPSG:4326', always_xy=True)
c_lon, c_lat = T_utm_ll.transform(0.5 * (B_UTM[0] + B_UTM[2]), 0.5 * (B_UTM[1] + B_UTM[3]))
zone_num = int(CFG['crs'].split(':')[1]) - 26900
lon0_zone = (zone_num - 1) * 6.0 - 180.0 + 3.0
conv_rad = math.radians((c_lon - lon0_zone) * math.sin(math.radians(c_lat)))

nx_a = min(cx1 - int(round(65 * S)), max(mx0 + mi_px, kx0 + km_px) + int(round(130 * S)))
ny_a = cur_y + int(round(18 * S))
na_len = 66 * S
dx_n, dy_n = math.sin(conv_rad) * na_len, -math.cos(conv_rad) * na_len
draw.line([(nx_a - dx_n * 0.5, ny_a - dy_n * 0.5), (nx_a + dx_n * 0.65, ny_a + dy_n * 0.65)], fill=ink_dark, width=max(1, int(round(2.4 * S))))
# Half-filled compass needle head
tip = (nx_a + dx_n * 0.72, ny_a + dy_n * 0.72)
perp_x, perp_y = math.cos(conv_rad) * 12 * S, math.sin(conv_rad) * 12 * S
draw.polygon([tip, (nx_a, ny_a), (nx_a + perp_x, ny_a + perp_y)], fill=ink_dark)
draw.polygon([tip, (nx_a, ny_a), (nx_a - perp_x, ny_a - perp_y)], outline=ink_dark)
draw_tracked(draw, "N", nx_a + dx_n * 1.15, ny_a + dy_n * 1.15 - int(round(20 * S)), f_sbar, ink_dark, align='center')

# Tasteful Pathfindr archival colophon (2 clean centered lines >= 8.6 pt)
colo_parts = CFG['colophon'].split(' · ')
colo_l1 = " · ".join(colo_parts[:2])
colo_l2 = " · ".join(colo_parts[2:]) if len(colo_parts) > 2 else ""
col_y = ky0 + sb_h + int(round(78 * S))
draw_tracked(draw, colo_l1, tcx, col_y, f_colo, ink_muted, tracking_px=1.6 * S, align='center')
if colo_l2:
    draw_tracked(draw, colo_l2, tcx, col_y + int(round(44 * S)), f_colo, ink_muted, tracking_px=1.4 * S, align='center')

# ------------------------------------------------------------------------------
# 5F. COLLISION-FREE GEOGRAPHIC TYPOGRAPHY (Verified GNIS / HBGN Coordinates!)
#     Peaks & Landforms -> Towns -> Horizontal Wide-Tracked Italic Channels & Ocean
# ------------------------------------------------------------------------------
f_peak    = get_font(50, italic=False, weight=600, role='peak_label')     # 12.0 pt
f_peaksub = get_font(38, italic=False, weight=400, role='peak_elev')      # 9.1 pt
f_valley  = get_font(42, italic=True,  weight=500, role='valley_label')   # 10.1 pt
f_town    = get_font(44, italic=False, weight=500, role='town_label')     # 10.6 pt >= 10 pt gate!
f_channel = get_font(54, italic=True,  weight=400, role='channel_label')  # 13.0 pt
f_ocean   = get_font(64, italic=True,  weight=400, role='ocean_label')    # 15.4 pt

PLACED_BOXES = list(RESERVED_BOXES)
PLACED_LABELS = []
SKIPPED_LABELS = []

def boxes_collide(b1, b2, pad=8):
    p = pad * S
    return not (b1[2] + p < b2[0] or b2[2] + p < b1[0] or b1[3] + p < b2[1] or b2[3] + p < b1[1])

def box_in_map(b, pad=28):
    p = pad * S
    return (b[0] >= MAP_X0 + p and b[1] >= MAP_Y0 + p and b[2] <= MAP_X1 - p and b[3] <= MAP_Y1 - p)

def water_fraction(b):
    x0 = max(0, int(math.floor(b[0]))); y0 = max(0, int(math.floor(b[1])))
    x1 = min(W, int(math.ceil(b[2])));  y1 = min(H, int(math.ceil(b[3])))
    if x1 <= x0 or y1 <= y0:
        return 0.0
    return float((land_sheet[y0:y1, x0:x1] == 0).mean())

# Composite graticule layer AFTER clearing behind all labels! So first plan & draw labels onto label_overlay,
# clearing grat_arr behind every placed label, then paste grat_arr -> label_overlay!
label_overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
ldraw = ImageDraw.Draw(label_overlay)

halo_paper = (*paper_rgb, 218)
sorted_labels = sorted(CFG['labels'], key=lambda d: (d.get('priority', 2), 0 if d['kind'] == 'peak' else 1))

for lbl in sorted_labels:
    e_v, n_v = T_ll_to_utm.transform(*lbl['lonlat'])
    ax, ay = utm_to_sheet(e_v, n_v)
    kind = lbl['kind']

    if kind in ('channel', 'ocean'):
        fnt = f_ocean if kind == 'ocean' else f_channel
        trk = (11.0 if kind == 'ocean' else 7.2) * S
        tw, th = measure_tracked(lbl['name'], fnt, trk)
        # Level unrotated baseline strictly over open water (CARTOGRAPHIC_LABELING.md Rule #6!)
        cand_offsets = [(0, 0), (0, -40), (0, 40), (-60, 0), (60, 0), (0, -80), (0, 80)]
        placed_ok = False
        for odx, ody in cand_offsets:
            bx = (ax + odx * S - 0.5 * tw, ay + ody * S - 0.5 * th, ax + odx * S + 0.5 * tw, ay + ody * S + 0.5 * th)
            if not box_in_map(bx, pad=26):
                continue
            if water_fraction(bx) < 0.99:
                continue
            if any(boxes_collide(bx, rb, pad=12) for rb in PLACED_BOXES):
                continue
            draw_tracked(ldraw, lbl['name'], ax + odx * S, ay + ody * S - 0.5 * th, fnt, (*ink_muted, 215),
                         tracking_px=trk, align='center', grat_arr=grat_arr, knock_pad=12)
            PLACED_BOXES.append(bx)
            PLACED_LABELS.append({'name': lbl['name'], 'kind': kind, 'box': [round(v, 1) for v in bx]})
            placed_ok = True
            break
        if not placed_ok:
            SKIPPED_LABELS.append({'name': lbl['name'], 'kind': kind, 'reason': 'water_or_collision'})
        continue

    if kind == 'peak':
        trk = 3.0 * S
        tw, th = measure_tracked(lbl['name'], f_peak, trk)
        sub_txt = lbl.get('sub', '')
        stw, sth = measure_tracked(sub_txt, f_peaksub, 1.5 * S) if sub_txt else (0.0, 0.0)
        tot_w = max(tw, stw)
        tot_h = th + (sth + 8 * S if sub_txt else 0.0)
        dx0 = float(lbl.get('dx', 0)) * S
        dy0 = float(lbl.get('dy', -36)) * S
        bx = (ax + dx0 - 0.5 * tot_w, ay + dy0 - tot_h, ax + dx0 + 0.5 * tot_w, ay + dy0)
        if box_in_map(bx) and not any(boxes_collide(bx, rb, pad=10) for rb in PLACED_BOXES):
            # Subtle engraved summit triangle marker at verified GNIS anchor
            tr_r = 9 * S
            ldraw.polygon([(ax, ay - tr_r), (ax - tr_r * 0.85, ay + tr_r * 0.65), (ax + tr_r * 0.85, ay + tr_r * 0.65)], fill=(*ink_dark, 255))
            draw_tracked(ldraw, lbl['name'], ax + dx0, bx[1], f_peak, (*ink_dark, 255),
                         tracking_px=trk, align='center', halo_px=3.5, halo_fill=halo_paper, grat_arr=grat_arr, knock_pad=10)
            if sub_txt:
                draw_tracked(ldraw, sub_txt, ax + dx0, bx[1] + th + 6 * S, f_peaksub, (*ink_muted, 245),
                             tracking_px=1.5 * S, align='center', halo_px=3.0, halo_fill=halo_paper, grat_arr=grat_arr, knock_pad=8)
            PLACED_BOXES.append(bx)
            PLACED_LABELS.append({'name': lbl['name'], 'kind': kind, 'box': [round(v, 1) for v in bx]})
        else:
            SKIPPED_LABELS.append({'name': lbl['name'], 'kind': kind, 'reason': 'collision'})
        continue

    # Towns & Valleys (with crisp anchor dot + smart fallback offsets so zero labels ever collide!)
    fnt = f_valley if kind == 'valley' else f_town
    trk = 1.0 * S
    tw, th = measure_tracked(lbl['name'], fnt, trk)
    dx_pref = float(lbl.get('dx', 0)) * S
    dy_pref = float(lbl.get('dy', -24)) * S
    candidates = [
        (dx_pref, dy_pref),
        (0, -32 * S), (0, 26 * S), (68 * S, 0), (-68 * S, 0),
        (55 * S, -28 * S), (-55 * S, -28 * S), (55 * S, 24 * S), (-55 * S, 24 * S),
    ]
    placed_ok = False
    for cdx, cdy in candidates:
        cx_t = ax + cdx
        cy_t = ay + cdy - 0.5 * th
        bx = (cx_t - 0.5 * tw, cy_t, cx_t + 0.5 * tw, cy_t + th)
        if not box_in_map(bx, pad=20):
            continue
        if any(boxes_collide(bx, rb, pad=8) for rb in PLACED_BOXES):
            continue
        if kind == 'town':
            dr = max(2, int(round(5.5 * S)))
            ldraw.ellipse([ax - dr, ay - dr, ax + dr, ay + dr], fill=(*ink_dark, 235), outline=halo_paper, width=max(1, int(round(1.5 * S))))
        draw_tracked(ldraw, lbl['name'], cx_t, cy_t, fnt, (*ink_dark, 245),
                     tracking_px=trk, align='center', halo_px=3.0, halo_fill=halo_paper, grat_arr=grat_arr, knock_pad=8)
        PLACED_BOXES.append(bx)
        PLACED_LABELS.append({'name': lbl['name'], 'kind': kind, 'box': [round(v, 1) for v in bx]})
        placed_ok = True
        break
    if not placed_ok:
        SKIPPED_LABELS.append({'name': lbl['name'], 'kind': kind, 'reason': 'collision'})

# Composite knocked-out graticule + crisp labels onto sheet
sheet_rgba = sheet.convert('RGBA')
sheet_rgba = Image.alpha_composite(sheet_rgba, Image.fromarray(grat_arr))
sheet_rgba = Image.alpha_composite(sheet_rgba, label_overlay)
sheet = sheet_rgba.convert('RGB')
draw = ImageDraw.Draw(sheet)

# ------------------------------------------------------------------------------
# 5G. DOUBLE ENGRAVED NEATLINE FRAME (#3A3631) + 5' EXTERIOR DEGREE-MINUTE TICKS
# ------------------------------------------------------------------------------
draw.rectangle([MAP_X0, MAP_Y0, MAP_X1, MAP_Y1], outline=ink_dark, width=max(2, int(round(6.0 * S))))
in_n = max(4, int(round(14 * S)))
draw.rectangle([MAP_X0 - in_n, MAP_Y0 - in_n, MAP_X1 + in_n, MAP_Y1 + in_n], outline=ink_dark, width=max(1, int(round(2.4 * S))))

f_gtick = get_font(36, italic=False, weight=400, role='graticule_tick')  # 8.64 pt >= 8.5 pt gate!
t_len = int(round(18 * S))
for tk in TICKS['top']:
    x = tk['pos']
    draw.line([(x, MAP_Y0 - in_n), (x, MAP_Y0 - in_n - t_len)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw_tracked(draw, tk['label'], x, MAP_Y0 - in_n - t_len - int(round(44 * S)), f_gtick, ink_muted, align='center')
for tk in TICKS['bottom']:
    x = tk['pos']
    draw.line([(x, MAP_Y1 + in_n), (x, MAP_Y1 + in_n + t_len)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw_tracked(draw, tk['label'], x, MAP_Y1 + in_n + t_len + int(round(8 * S)), f_gtick, ink_muted, align='center')
for tk in TICKS['left']:
    y = tk['pos']
    draw.line([(MAP_X0 - in_n, y), (MAP_X0 - in_n - t_len, y)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw_tracked(draw, tk['label'], MAP_X0 - in_n - t_len - int(round(10 * S)), y - int(round(20 * S)), f_gtick, ink_muted, align='right')
for tk in TICKS['right']:
    y = tk['pos']
    draw.line([(MAP_X1 + in_n, y), (MAP_X1 + in_n + t_len, y)], fill=ink_dark, width=max(1, int(round(2.0 * S))))
    draw_tracked(draw, tk['label'], MAP_X1 + in_n + t_len + int(round(10 * S)), y - int(round(20 * S)), f_gtick, ink_muted, align='left')

# Save clean modern albedo + exact programmatic 3D masks!
albedo_out = WORK / f"albedo_modern_{CFG['run_mode'].lower()}.png"
sheet.save(albedo_out)
np.save(WORK / 'mask_tiles.npy',   mask_tiles)
np.save(WORK / 'mask_insets.npy',  mask_insets)
np.save(WORK / 'inset_rel_m.npy',  inset_rel_m)
np.save(WORK / 'mask_profile.npy', mask_profile)

# Audit UI panel-to-island overlap (should be 0.0%!) & Presentation Gate ratios
ui_overlap_px = int(((mask_tiles > 0) & (land_sheet > 0)).sum() + ((mask_insets > 0) & (land_sheet > 0)).sum())
title_overlap_px = int((land_sheet[cy0:cy1, cx0:cx1] > 0).sum())
# Supporting non-map panels (legend lists + title cartouche) vs full printable face (<= 28% hard gate!)
non_map_boxes = [
    (MAP_X0 + g['box_frac'][0]*MAP_W, MAP_Y0 + g['box_frac'][1]*MAP_H,
     MAP_X0 + g['box_frac'][2]*MAP_W, MAP_Y0 + g['box_frac'][3]*MAP_H)
    for g in CFG['legend_groups']
] + [(cx0, cy0, cx1, cy1)]
supporting_area = sum((b[2] - b[0]) * (b[3] - b[1]) for b in non_map_boxes)
printable_area = float(W * H)
support_pct = (supporting_area / printable_area) * 100.0
min_pt_all = min(r['pt'] for r in FONT_AUDIT_PTS)
min_pt_body = min(r['pt'] for r in FONT_AUDIT_PTS if r['role'] in ('legend_unit_name', 'town_label', 'peak_label', 'inset_title'))

LAYOUT_QA = {
    'placed_labels': len(PLACED_LABELS),
    'skipped_labels': SKIPPED_LABELS,
    'tile_count': len(TILE_RECTS),
    'inset_count': len(INSET_META),
    'profile_area_pct': round(float((mask_profile > 0).mean() * 100.0), 3),
    'ui_island_overlap_px': ui_overlap_px + title_overlap_px,
    'supporting_panel_area_pct': round(support_pct, 2),
    'min_font_pt_metadata': min_pt_all,
    'min_font_pt_body': min_pt_body,
}
(WORK / 'layout_qa.json').write_text(json.dumps(LAYOUT_QA, indent=2))

# Save QA Proof 01: Layout, Transect & Collision Verification Overlay
qa01 = np.asarray(sheet).copy()
for b in PLACED_BOXES[:len(RESERVED_BOXES)]:
    cv2.rectangle(qa01, (int(b[0]), int(b[1])), (int(b[2]), int(b[3])), (220, 40, 180), max(1, int(round(3 * S))))
for pl in PLACED_LABELS:
    b = pl['box']
    cv2.rectangle(qa01, (int(b[0]), int(b[1])), (int(b[2]), int(b[3])), (0, 175, 220), max(1, int(round(2 * S))))
qa01_w = 1800
Image.fromarray(qa01).resize((qa01_w, int(round(qa01_w * H / W))), Image.Resampling.LANCZOS).save(
    DRIVE_OUT / 'qa' / 'qa_01_layout_and_transect.jpg', quality=90
)
print("Saved albedo & QA 01:", LAYOUT_QA)
""")

code(f"""
# ==============================================================================
# 6. UNIFIED 32-BIT HEIGHTMAP & BLENDER 4.2.3 LTS CYCLES OPTIX L4 GPU RENDER
#    Pathfindr Signature NW Golden-Hour Sun (Az 312 deg, El 24 deg, Disc 5.0 deg)
# ==============================================================================
import json, math, subprocess
import numpy as np
import cv2
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageCms
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

WORK      = Path(f"/content/modern_geo_work/{{CFG['island_id']}}")
DRIVE_OUT = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/modern-geologic') / CFG['island_id']
LAYOUT    = json.loads((WORK / 'layout_meta.json').read_text())
W, H      = int(LAYOUT['W']), int(LAYOUT['H'])
MAP_X0, MAP_Y0, MAP_X1, MAP_Y1 = LAYOUT['map_box']
MAP_W, MAP_H = int(LAYOUT['map_w']), int(LAYOUT['map_h'])

# 6A. Assemble Unified 32-bit Float Physical Displacement Heightmap (in real km!)
# Mesh resolution: fast 2400px in DRAFT (~25s on L4), ultra-dense 4800px (~15.4M verts!) in MASTER (~90s on L4)
mesh_long = 4800 if CFG['run_mode'] == 'MASTER' else 2400
mesh_s = mesh_long / float(max(W, H))
MW, MH = int(round(W * mesh_s)), int(round(H * mesh_s))

# Place Main Island 3DEP DEM cleanly into full-sheet heightmap grid
z_main_dem = np.load(WORK / 'z_main_dem.npy').astype(np.float32)
land_main  = np.load(WORK / 'land_mask_main.npy').astype(np.float32)

# Map main map rectangle into mesh coordinates
mx0 = int(round(MAP_X0 * mesh_s)); my0 = int(round(MAP_Y0 * mesh_s))
mx1 = int(round(MAP_X1 * mesh_s)); my1 = int(round(MAP_Y1 * mesh_s))
mw_m, mh_m = mx1 - mx0, my1 - my0

z_sheet_m = np.zeros((MH, MW), dtype=np.float32)
land_sheet_m = np.zeros((MH, MW), dtype=np.float32)
z_sheet_m[my0:my1, mx0:mx1]    = cv2.resize(z_main_dem, (mw_m, mh_m), interpolation=cv2.INTER_LINEAR)
land_sheet_m[my0:my1, mx0:mx1] = cv2.resize(land_main,  (mw_m, mh_m), interpolation=cv2.INTER_LINEAR)

# Load exact programmatic 3D pop-off masks + sculpted inset DEM relief
tile_r      = cv2.resize((np.load(WORK / 'mask_tiles.npy') > 0).astype(np.float32),   (MW, MH), interpolation=cv2.INTER_LINEAR)
inset_r     = cv2.resize((np.load(WORK / 'mask_insets.npy') > 0).astype(np.float32),  (MW, MH), interpolation=cv2.INTER_LINEAR)
inset_dem_r = cv2.resize(np.load(WORK / 'inset_rel_m.npy').astype(np.float32),        (MW, MH), interpolation=cv2.INTER_LINEAR)
prof_r      = cv2.resize((np.load(WORK / 'mask_profile.npy') > 0).astype(np.float32), (MW, MH), interpolation=cv2.INTER_LINEAR)

# Crisp physical bevels (2.5 px bevel on 3D tiles & inset plinths, 1.8 px on coastal plinth & profile)
bevel_scale = mesh_long / 4800.0
land_bevel  = gaussian_filter(land_sheet_m, sigma=max(0.8, 1.8 * bevel_scale))
tile_bevel  = gaussian_filter(tile_r,       sigma=max(0.9, 2.5 * bevel_scale))
inset_bevel = gaussian_filter(inset_r,      sigma=max(0.9, 2.5 * bevel_scale))
prof_bevel  = gaussian_filter(prof_r,       sigma=max(0.8, 2.2 * bevel_scale))

# 1) Main Island 3D Relief: 4.2x exaggeration + 0.15 nonlinear valley lift + 65 m smooth coastal plinth bevel
z_max = max(1.0, float(z_sheet_m.max()))
nl = float(CFG['nonlinear_lift'])
z_boosted = np.where(
    land_sheet_m > 0.05,
    z_sheet_m + nl * z_max * np.power(np.clip(z_sheet_m / z_max, 0.0, 1.0), 0.62),
    0.0
)
z_island_km = (z_boosted * float(CFG['land_exaggeration']) + land_bevel * float(CFG['coastal_plinth_m'])) / 1000.0

# Normalize pop-off element thickness smoothly to Maui 118 km sheet reference width
scale_norm = float(LAYOUT['sheet_w_km']) / 118.0
# 2) 3D Pop-Off Legend Swatch Tiles (+310 m)
z_tiles_km   = (tile_bevel * float(CFG['tile_height_m']) * scale_norm) / 1000.0
# 3) 3D Relief Detail Inset Plinths (+340 m plinth + REAL 10 m 3DEP DEM terrain sculpted on top!)
z_insets_km  = ((inset_bevel * float(CFG['inset_plinth_m']) + inset_dem_r) * scale_norm) / 1000.0
# 4) 3D Bottom Volcanic Cross-Section (+210 m)
z_profile_km = (prof_bevel * float(CFG['cross_section_height_m']) * scale_norm) / 1000.0

z_unified = np.maximum.reduce([z_island_km, z_tiles_km, z_insets_km, z_profile_km]).astype(np.float32)
np.save(WORK / 'z_unified_km.npy', z_unified)
print(f"Built unified 3D displacement mesh: {{MW}}x{{MH}} ({{MW*MH/1e6:.2f}}M verts), max Z = {{z_unified.max():.2f}} km")

# Save QA Proof 02: Color-Coded 3D Pop-Off & Heightmap Verification Overlay
albedo_path = WORK / f"albedo_modern_{{CFG['run_mode'].lower()}}.png"
alb_small = cv2.resize(np.asarray(Image.open(albedo_path).convert('RGB')), (MW, MH), interpolation=cv2.INTER_AREA).astype(np.float32)
def tint(arr, mask_f, rgb, alpha=0.55):
    m = np.clip(mask_f, 0.0, 1.0)[:, :, None] * alpha
    arr[:] = arr * (1.0 - m) + np.array(rgb, dtype=np.float32)[None, None, :] * m

tint(alb_small, (land_sheet_m > 0.5).astype(np.float32), (40, 200, 120), 0.28)   # Green   = Main Island 3DEP DEM + Coast Plinth
tint(alb_small, (tile_r > 0.5).astype(np.float32),       (255, 190, 0),  0.76)   # Gold    = 3D Legend Swatch Tiles (+310 m)
tint(alb_small, (inset_r > 0.5).astype(np.float32),      (225, 45, 210), 0.44)   # Magenta = 3D Raised Insets (+340 m + DEM)
tint(alb_small, (inset_dem_r > 15.0).astype(np.float32), (255, 120, 40), 0.45)   # Orange  = Sculpted 10m DEM on top of Insets
tint(alb_small, (prof_r > 0.5).astype(np.float32),       (0, 210, 255),  0.65)   # Cyan    = 3D Bottom Cross-Section (+210 m)
qa02_w = 1800
Image.fromarray(np.clip(alb_small, 0, 255).astype(np.uint8)).resize(
    (qa02_w, int(round(qa02_w * MH / MW))), Image.Resampling.LANCZOS
).save(DRIVE_OUT / 'qa' / 'qa_02_3d_heightmap_preview.jpg', quality=90)
print("Saved QA 02:", DRIVE_OUT / 'qa' / 'qa_02_3d_heightmap_preview.jpg')

# 6B. Write & Run Headless Blender 4.2.3 LTS Cycles OptiX L4 GPU Script
light_long = 5400 if CFG['run_mode'] == 'MASTER' else 2400
light_s = light_long / float(max(W, H))
LW, LH = int(round(W * light_s)), int(round(H * light_s))
samples = 64 if CFG['run_mode'] == 'MASTER' else 24

render_cfg = {{
    'work': str(WORK),
    'width_km': float(LAYOUT['sheet_w_km']),
    'height_km': float(LAYOUT['sheet_h_km']),
    'res_x': LW,
    'res_y': LH,
    'samples': samples,
    'sun_azimuth_deg': float(CFG['sun_azimuth_deg']),
    'sun_elevation_deg': float(CFG['sun_elevation_deg']),
    'sun_angle_deg': float(CFG['sun_angle_deg']),
    'sun_energy': float(CFG['sun_energy']),
    'sun_color': CFG['sun_color'],
    'sky_color': CFG['sky_color'],
    'sky_strength': float(CFG['sky_strength']),
    'paper_roughness': float(CFG['paper_roughness']),
    'paper_specular': float(CFG['paper_specular']),
    'out_light': str(WORK / f"light_pass_{{CFG['run_mode'].lower()}}.png"),
    'out_ref': str(WORK / 'flat_paper_ref.png'),
}}
(WORK / 'render_cfg.json').write_text(json.dumps(render_cfg, indent=2))

blender_py = WORK / 'render_modern_cycles.py'
blender_py.write_text(r'''{BLENDER_CYCLES_SCRIPT}''')

cmd = ['/content/blender/blender', '--background', '--python', str(blender_py), '--', str(WORK / 'render_cfg.json')]
res = subprocess.run(cmd, text=True, capture_output=True)
print("\\n".join(res.stdout.splitlines()[-15:]))
if res.returncode != 0:
    print(res.stderr[-2500:])
    raise RuntimeError("Blender Cycles render failed!")

# 6C. Composite 16-bit Cycles Light Pass onto Modern Alabaster Plate + Cotton-Rag Micro-Grain
albedo = np.asarray(Image.open(albedo_path).convert('RGB'), dtype=np.float32)
ref_16 = cv2.imread(str(WORK / 'flat_paper_ref.png'), cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
flat_ref = np.median(ref_16.reshape(-1, 3), axis=0)

light_16 = cv2.imread(render_cfg['out_light'], cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
light_up = cv2.resize(light_16, (W, H), interpolation=cv2.INTER_CUBIC)

# Normalize against flat alabaster paper irradiance -> zero grey shift on ocean & margins!
ratio = light_up / np.maximum(flat_ref[None, None, :], 1.0)
gamma = float(CFG['shadow_gamma'])
s_floor = float(CFG['shadow_floor'])
shaded_ratio = s_floor + (1.0 - s_floor) * np.power(np.clip(ratio, 0.0, 1.48), gamma)
# Gentle highlight rolloff so sunlit NW ridges glow warmly without clipping mineral pastels
shaded_ratio = np.where(shaded_ratio > 1.06, 1.06 + 0.34 * np.tanh((shaded_ratio - 1.06) / 0.34), shaded_ratio)

final_rgb = albedo * shaded_ratio

# Subtle tactile cotton-rag paper fiber micro-grain (makes 100% macro crops feel museum-printed!)
grain_s = float(CFG.get('paper_grain_sigma', 1.05))
if grain_s > 0.0:
    rng_g = np.random.default_rng(42)
    fine_g = rng_g.normal(0.0, grain_s, (H, W, 1)).astype(np.float32)
    # Soft woven fiber micro-texture (subtle 2-axis correlation)
    fiber = cv2.GaussianBlur(rng_g.normal(0.0, grain_s * 0.55, (H // 2, W // 2)).astype(np.float32), (3, 1), 0)
    fiber = cv2.resize(fiber, (W, H), interpolation=cv2.INTER_LINEAR)[:, :, None]
    final_rgb += fine_g + fiber

final_u8 = np.clip(final_rgb, 0, 255).astype(np.uint8)
icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
final_pil = Image.fromarray(final_u8)

if CFG['run_mode'] == 'MASTER':
    master_png = DRIVE_OUT / f"{{CFG['island_id']}}_modern_geologic_300dpi_prodigi_master.png"
    master_jpg = DRIVE_OUT / f"{{CFG['island_id']}}_modern_geologic_300dpi_prodigi_master.jpg"
    final_pil.save(master_png, icc_profile=icc, dpi=(300, 300))
    final_pil.save(master_jpg, quality=95, subsampling=0, icc_profile=icc, dpi=(300, 300))
    print(f"SAVED FULL 300 DPI PRODIGI PRINT MASTER -> {{master_jpg}} ({{master_jpg.stat().st_size/1e6:.1f}} MB)")
else:
    draft_jpg = DRIVE_OUT / 'qa' / 'qa_03_draft_preview.jpg'
    final_pil.save(draft_jpg, quality=92, icc_profile=icc)
    print(f"SAVED FAST DRAFT PREVIEW -> {{draft_jpg}} ({{draft_jpg.stat().st_size/1e6:.1f}} MB)")

web_w = 2400
web_h = int(round(web_w * H / W))
final_pil.resize((web_w, web_h), Image.Resampling.LANCZOS).save(
    DRIVE_OUT / f"{{CFG['island_id']}}_modern_{{CFG['run_mode'].lower()}}_preview_2400px.jpg",
    quality=92, icc_profile=icc
)
""")

code("""
# ==============================================================================
# 7. AUTOMATED VISUAL QA CONTACT SHEET (6-PANEL 100% MACRO CROPS) & GATE AUDIT
# ==============================================================================
import json
import numpy as np
from PIL import Image, ImageDraw
from pathlib import Path

Image.MAX_IMAGE_PIXELS = None

WORK      = Path(f"/content/modern_geo_work/{CFG['island_id']}")
DRIVE_OUT = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/modern-geologic') / CFG['island_id']
LAYOUT    = json.loads((WORK / 'layout_meta.json').read_text())
LQA       = json.loads((WORK / 'layout_qa.json').read_text())

img_path = (
    DRIVE_OUT / f"{CFG['island_id']}_modern_geologic_300dpi_prodigi_master.jpg"
    if CFG['run_mode'] == 'MASTER'
    else DRIVE_OUT / 'qa' / 'qa_03_draft_preview.jpg'
)
im = Image.open(img_path).convert('RGB')
W, H = im.size
arr = np.asarray(im, dtype=np.float32)

# 3x2 100%-resolution macro crop contact sheet across all 6 critical QA zones
crops = CFG['qa_crops']
cw = 900 if CFG['run_mode'] == 'MASTER' else 600
ch = 650 if CFG['run_mode'] == 'MASTER' else 450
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
    draw.text((px + 6, py + 8), f"{idx+1}. {c['name']} @ ({c['xy'][0]:.2f}, {c['xy'][1]:.2f})", fill=(238, 232, 220))

qa_crops_path = DRIVE_OUT / 'qa' / f"qa_04_macro_crops_{CFG['run_mode'].lower()}.jpg"
sheet_qa.save(qa_crops_path, quality=92)

# Quantitative Exposure & Presentation Gate Audit
shadow_clip_pct    = float((arr.mean(axis=2) < 18.0).mean() * 100.0)
highlight_clip_pct = float((arr.mean(axis=2) > 251.0).mean() * 100.0)

flags = [
    flag for flag, cond in [
        ('UI_OVERLAPS_ISLAND',       LQA['ui_island_overlap_px'] > 0),
        ('SUPPORT_AREA_OVER_28PCT',  LQA['supporting_panel_area_pct'] > 28.0),
        ('METADATA_FONT_UNDER_8_5PT', LQA['min_font_pt_metadata'] < 8.5),
        ('BODY_FONT_UNDER_10PT',     LQA['min_font_pt_body'] < 10.0),
        ('SHADOWS_CLIPPING',         shadow_clip_pct > 2.0),
        ('HIGHLIGHTS_BLOWN',         highlight_clip_pct > 3.5),
    ] if cond
]

QA_REPORT = {
    'island_id': CFG['island_id'],
    'title': f"{CFG['title_main']} ({CFG['title_sub']})",
    'run_mode': CFG['run_mode'],
    'output_dimensions': [W, H],
    'master_target_dpi': 300,
    'sheet_span_km': [round(LAYOUT['sheet_w_km'], 2), round(LAYOUT['sheet_h_km'], 2)],
    'lighting': {
        'sun_azimuth_deg': CFG['sun_azimuth_deg'],
        'sun_elevation_deg': CFG['sun_elevation_deg'],
        'sun_angle_deg': CFG['sun_angle_deg'],
        'land_exaggeration': CFG['land_exaggeration'],
        'coastal_plinth_m': CFG['coastal_plinth_m'],
        'tile_height_m': CFG['tile_height_m'],
        'inset_plinth_m': CFG['inset_plinth_m'],
        'cross_section_height_m': CFG['cross_section_height_m'],
    },
    'presentation_gate_audit': LQA,
    'exposure_audit': {
        'shadow_clip_pct': round(shadow_clip_pct, 3),
        'highlight_clip_pct': round(highlight_clip_pct, 3),
    },
    'qa_artifacts': {
        'layout_and_transect': str(DRIVE_OUT / 'qa' / 'qa_01_layout_and_transect.jpg'),
        'heightmap_3d_overlay': str(DRIVE_OUT / 'qa' / 'qa_02_3d_heightmap_preview.jpg'),
        'macro_crops': str(qa_crops_path),
        'preview_2400px': str(DRIVE_OUT / f"{CFG['island_id']}_modern_{CFG['run_mode'].lower()}_preview_2400px.jpg"),
    },
    'automated_gate_flags': flags,
    'automated_status': 'READY_FOR_VISUAL_QA' if not flags else 'NEEDS_TUNING',
}
(DRIVE_OUT / 'qa' / 'qa_report.json').write_text(json.dumps(QA_REPORT, indent=2))

print("=" * 72)
print("PATHFINDR MODERN GEOLOGIC ATLAS QA REPORT:", QA_REPORT['automated_status'])
print("=" * 72)
print(json.dumps(QA_REPORT, indent=2))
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
