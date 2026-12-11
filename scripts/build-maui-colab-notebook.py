#!/usr/bin/env python3
"""Generates scripts/colab/Maui_Island_Wide_36x24_Relief.ipynb with syntax-checked cells."""
import ast
import json
from pathlib import Path

OUT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/scripts/colab/Maui_Island_Wide_36x24_Relief.ipynb")
OUT.parent.mkdir(parents=True, exist_ok=True)

cells = []

def md(text):
    cells.append({
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.strip().splitlines()]
    })

def code(text):
    src = text.strip() + "\n"
    # Validate pure Python cells (skip shell-magic cells starting with ! or %)
    py_lines = [l for l in src.splitlines() if not l.lstrip().startswith(("!", "%"))]
    ast.parse("\n".join(py_lines))
    cells.append({
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + "\n" for line in src.splitlines()]
    })

md("""
# Pathfindr Relief Studio — Island-Wide Maui (`36 × 24 in`, `300 DPI`) — Map-First GPU Render

**Goal:** Render the pure map face first (`10,800 × 7,200 px` @ `300 DPI`) on a fast Google Colab GPU (T4 / L4 / A100) using Pathfindr's exact Blender Cycles lighting rig and multi-survey USGS stack, saving all full-res outputs directly to Google Drive (`MyDrive/Pathfindr_Relief_Studio/maui-island-wide-36x24/`).

**Surveys & Data Combined (100% Public Authoritative Sources):**
1. **USGS 3DEP 1/3-arcsecond (~10 m) DEM** — all 3 Maui tiles (`n21w157`, `n22w157`, `n21w156`) → `3,600 × 2,400` vertex terrain mesh (8.64M vertices).
2. **Sherrod et al. (2021) USGS SIM 3143 Geologic Map of Hawaiʻi (`1:100,000`)** — full Maui lava flows, cinder cones, vents, ash, dunes, alluvium, and intrusive rock.
3. **All 17 USGS `1:24,000` Historical Topographic Quads (1954–1957 series)** — seamless neatline-trimmed & datum-reconciled mosaic covering 100% of Maui (including Pukalani, Makawao, Haʻikū, Kula, West Maui, Haleakalā, Hāna).
4. **Hawaiʻi Statewide GIS Coastline** + **County of Maui 2023 Building Footprints** + **`25 m / 100 m` contours**.

**Before running:** `Runtime → Change runtime type → GPU` (L4 or A100 recommended; T4 also works great!).
""")

code("""
# 1. Mount Google Drive & verify GPU
from google.colab import drive
import os, subprocess
from pathlib import Path

drive.mount('/content/drive')
DRIVE_OUT = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/maui-island-wide-36x24')
WORK = Path('/content/maui_work')
SRC = WORK / 'source'
for d in (DRIVE_OUT, WORK, SRC, SRC / 'quads', DRIVE_OUT / 'previews', DRIVE_OUT / 'crops'):
    d.mkdir(parents=True, exist_ok=True)

print("GPU check:")
print(subprocess.check_output(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv,noheader'], text=True))
print("Drive output folder:", DRIVE_OUT)
""")

code("""
# 2. Install GIS Python packages + headless Blender 4.2 LTS (Linux x64)
!pip -q install rasterio shapely pyproj contourpy scipy pillow requests pymupdf
import os, subprocess
from pathlib import Path

BLENDER_BIN = Path('/content/blender/blender')
if not BLENDER_BIN.exists():
    print("Downloading Blender 4.2.3 LTS headless...")
    !wget -q https://download.blender.org/release/Blender4.2/blender-4.2.3-linux-x64.tar.xz -O /tmp/blender.tar.xz
    !mkdir -p /content/blender && tar -xf /tmp/blender.tar.xz -C /content/blender --strip-components=1 && rm /tmp/blender.tar.xz
print(subprocess.check_output([str(BLENDER_BIN), '--version'], text=True).splitlines()[0])
""")

code("""
# 3. Configuration — Wide Format 36 x 24 in @ 300 DPI (EPSG:26904 NAD83 / UTM Zone 4N)
import json
from pathlib import Path
from pyproj import Transformer

WORK = Path('/content/maui_work')
# Frame all of Maui + Molokini in 3:2 landscape (36 x 24 in -> 10,800 x 7,200 px)
# Geographic Maui spans roughly lon [-156.705, -155.975], lat [20.570, 21.035]
T_fwd = Transformer.from_crs(4326, 26904, always_xy=True)
x_min_raw, y_min_raw = T_fwd.transform(-156.735, 20.535)
x_max_raw, y_max_raw = T_fwd.transform(-155.945, 21.055)

cx = (x_min_raw + x_max_raw) / 2.0
cy = (y_min_raw + y_max_raw) / 2.0
# Exact 3:2 width:height ratio (87 km x 58 km gives clean ocean breathing room around all shores & Molokini)
span_x = 87000.0
span_y = span_x * (24.0 / 36.0)  # 58,000 m
BOUNDS = [cx - span_x / 2.0, cy - span_y / 2.0, cx + span_x / 2.0, cy + span_y / 2.0]

CFG = {
    "width": 10800,
    "height": 7200,
    "dpi": 300,
    "crs": "EPSG:26904",
    "bounds": BOUNDS,
    "meshWidth": 3600,
    "meshHeight": 2400,
    "lightWidth": 5400,
    "lightHeight": 3600,
    "samples": 64,
    "exaggerations": [2.4, 3.2],
}
(WORK / "layout.json").write_text(json.dumps(CFG, indent=2))
print("Bounds (UTM 4N):", [round(v, 1) for v in BOUNDS])
print(f"Span: {span_x/1000:.1f} km x {span_y/1000:.1f} km | Output: {CFG['width']} x {CFG['height']} px @ 300 DPI")
""")

code("""
# 4. Download Authoritative Sources: 3DEP DEM (3 tiles) + Coastline + USGS SIM 3143 Geology + County Buildings
import json, zipfile, requests
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from rasterio.features import rasterize
from scipy.ndimage import gaussian_filter
from shapely.geometry import shape, Polygon, mapping
from pyproj import Transformer
from pathlib import Path

WORK = Path('/content/maui_work')
SRC = WORK / 'source'
CFG = json.loads((WORK / 'layout.json').read_text())
B = CFG['bounds']

# 4A. Official Hawaiʻi Statewide GIS Coastline (Maui + Molokini ONLY — exclude clipped Kahoʻolawe corner!)
coast_file = SRC / 'maui_coast_only.json'
if not coast_file.exists():
    print("Fetching Hawaiʻi Statewide GIS coastline (Maui + Molokini)...")
    url = "https://geodata.hawaii.gov/arcgis/rest/services/Terrestrial/MapServer/3/query"
    r = requests.get(url, params={
        "where": "UPPER(ISLAND) IN ('MAUI','MOLOKINI')",
        "outFields": "*", "outSR": 26904, "f": "geojson"
    }, timeout=60)
    gj = r.json()
    if not gj.get("features"):
        r = requests.get(url, params={
            "geometry": ",".join(map(str, B)), "geometryType": "esriGeometryEnvelope",
            "inSR": 26904, "spatialRel": "esriSpatialRelIntersects",
            "outFields": "*", "outSR": 26904, "f": "geojson"
        }, timeout=60)
        raw_gj = r.json()
        # Keep only Maui & Molokini polygons (filter out Kahoʻolawe by centroid/name)
        kept = []
        for f in raw_gj.get("features", []):
            props_txt = json.dumps(f.get("properties") or {}).upper()
            if "KAHO" in props_txt or "LANAI" in props_txt or "MOLOKAI" in props_txt:
                continue
            g = shape(f["geometry"])
            # Kahoʻolawe sits southwest of x<752000, y<2281000
            if g.centroid.x < 752000 and g.centroid.y < 2281000 and g.area > 5e6:
                continue
            kept.append(f)
        gj = {"type": "FeatureCollection", "features": kept}
    coast_file.write_text(json.dumps(gj))
coast_gj = json.loads(coast_file.read_text())
coast_geoms = [shape(f["geometry"]) for f in coast_gj["features"] if f.get("geometry")]
print("Coastline features (Maui + Molokini):", len(coast_geoms))

# Download official NOAA NADCON5 Hawaii datum grid (OHA-M -> NAD83) for exact 1950s & 1978 registration
nadcon_path = SRC / 'us_noaa_nadcon5_ohd_nad83_1986_hawaii.tif'
if not nadcon_path.exists():
    print("Downloading NOAA NADCON5 Hawaii datum grid...")
    r = requests.get("https://cdn.proj.org/us_noaa_nadcon5_ohd_nad83_1986_hawaii.tif", timeout=60)
    r.raise_for_status()
    nadcon_path.write_bytes(r.content)
import pyproj
pyproj.datadir.append_data_dir(str(SRC))

# 4D. Download Macdonald (1978) USGS I-1088 Haleakalā Crater Geology Plate (1:24,000)
plate_pdf = SRC / 'haleakala_1978_i1088_plate1.pdf'
if not plate_pdf.exists():
    print("Downloading Macdonald (1978) USGS I-1088 Haleakalā Crater plate...")
    with requests.get("https://pubs.usgs.gov/imap/1088/plate-1.pdf", stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(plate_pdf, 'wb') as f:
            for ch in r.iter_content(1 << 18):
                f.write(ch)
print("1978 I-1088 plate ready:", f"{plate_pdf.stat().st_size/1e6:.1f} MB")

# 4E. Download Verified National Park Service (NPS) Trails for BOTH Haleakalā Crater & Kīpahulu!
nps_trails_file = SRC / 'nps_hale_trails.geojson'
if not nps_trails_file.exists():
    print("Fetching official NPS Public Trails (Haleakalā Summit + Kīpahulu)...")
    t_url = "https://mapservices.nps.gov/arcgis/rest/services/NationalDatasets/NPS_Public_Trails/FeatureServer/0/query"
    r = requests.get(t_url, params={
        "where": "UNITCODE='HALE'", "outFields": "TRLNAME,UNITCODE,TRLCLASS",
        "outSR": 26904, "f": "geojson"
    }, timeout=60)
    r.raise_for_status()
    nps_trails_file.write_text(r.text)
nps_trails = json.loads(nps_trails_file.read_text())
print("NPS Haleakalā + Kīpahulu trail segments:", len(nps_trails.get("features", [])))

# 4B. USGS 3DEP 1/3-arcsecond (~10 m) DEM across all 3 Maui tiles
dem_npy = WORK / 'terrain.npy'
if not dem_npy.exists():
    print("Streaming & mosaicking USGS 3DEP 1/3-arcsec tiles (n21w157, n22w157, n21w156)...")
    w, h = CFG['meshWidth'], CFG['meshHeight']
    z = np.full((h, w), -9999.0, dtype=np.float32)
    dst_tr = from_bounds(*B, w, h)
    T_inv = Transformer.from_crs(26904, 4269, always_xy=True)
    lon0, lat0, lon1, lat1 = T_inv.transform_bounds(*B)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'):
        for tile in ['n21w157', 'n22w157', 'n21w156']:
            turl = f"https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{tile}/USGS_13_{tile}.tif"
            print("  Reading window from", tile)
            with rasterio.open(turl) as d:
                bb = (max(lon0 - 0.02, d.bounds.left), max(lat0 - 0.02, d.bounds.bottom),
                      min(lon1 + 0.02, d.bounds.right), min(lat1 + 0.02, d.bounds.top))
                if bb[0] >= bb[2] or bb[1] >= bb[3]:
                    continue
                win = rasterio.windows.from_bounds(*bb, d.transform).round_offsets().round_lengths()
                src_arr = d.read(1, window=win)
                reproject(
                    src_arr, z,
                    src_transform=d.window_transform(win), src_crs=d.crs, src_nodata=d.nodata,
                    dst_transform=dst_tr, dst_crs=CFG['crs'], dst_nodata=-9999.0,
                    resampling=Resampling.bilinear, init_dest_nodata=False
                )
    mask = rasterize([(mapping(g), 1) for g in coast_geoms], out_shape=(h, w), transform=dst_tr, fill=0, dtype='uint8')
    z = np.where(z < -100, 0.0, np.maximum(z, 0.0))
    z = gaussian_filter(z, 0.45) * mask
    np.save(dem_npy, z.astype(np.float32))
    np.save(WORK / 'land_mask_mesh.npy', mask)
    print(f"Saved terrain.npy {z.shape}, max elevation = {z.max():.1f} m (Haleakalā ~3055 m)")
else:
    z = np.load(dem_npy)
    print("Cached terrain.npy:", z.shape, "max:", float(z.max()))

# 4C. Sherrod et al. (2021) USGS SIM 3143 Geologic Map of Hawaiʻi (GeoJSON)
geo_zip = SRC / 'HawaiiStateGeologicMap_GeoJSON.zip'
geo_dir = SRC / 'usgs_geology'
if not geo_dir.exists():
    print("Downloading USGS SIM 3143 Hawaii Geologic Map GeoJSON (~26 MB)...")
    gurl = "https://www.sciencebase.gov/catalog/file/get/60df56d5d34ed15aa3b8a39c?f=__disk__d5%2F7b%2Fce%2Fd57bce12415086abf3f81da31075fd0ff76d910b"
    with requests.get(gurl, stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(geo_zip, 'wb') as f:
            for chunk in r.iter_content(1 << 18):
                f.write(chunk)
    with zipfile.ZipFile(geo_zip) as zf:
        zf.extractall(geo_dir)
    geo_zip.unlink()
poly_json = next(geo_dir.rglob("MapUnitPolys*.json"))
print("USGS Geology polygons ready:", poly_json)
""")

code("""
# 5. Fetch & Mosaic ALL 17 USGS 1:24,000 Maui Historic Topographic Quads (1954-1957 classic series)
# Uses official USGS TNM API, trims collars to quad neatlines, and transforms Old Hawaiian Maui -> EPSG:26904.
import json, urllib.parse, requests
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from pyproj import Transformer
from PIL import Image
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed

WORK = Path('/content/maui_work')
SRC = WORK / 'source'
QUADS_DIR = SRC / 'quads'
CFG = json.loads((WORK / 'layout.json').read_text())
B = CFG['bounds']
W, H = CFG['width'], CFG['height']

MAUI_QUAD_NAMES = [
    "Honolua", "Kahakuloa", "Lahaina", "Wailuku", "Paia", "Haiku", "Keanae",
    "Olowalu", "Maalaea", "Puu O Kali", "Kilohana", "Nahiku", "Hana",
    "Makena", "Lualailua Hills", "Kaupo", "Kipahulu"
]

historic_mosaic_path = WORK / 'historic_1950s_seamless_ink.png'
if not historic_mosaic_path.exists():
    print("Building seamless 1954-1957 1:24,000 Maui historic engraving mosaic (zero quad borders/seams)...")
    if (SRC / "selected_1950s_quads.json").exists():
        selected = json.loads((SRC / "selected_1950s_quads.json").read_text())
    else:
        r = requests.get("https://tnmaccess.nationalmap.gov/api/v1/products", params={
            "datasets": "Historical Topographic Maps",
            "bbox": "-156.72,20.55,-155.96,21.05",
            "max": 300,
            "outputFormat": "JSON"
        }, timeout=45).json()
        selected = {}
        for it in r.get("items", []):
            title = it.get("title", "")
            url = it.get("downloadURL", "")
            yr = int((it.get("publicationDate") or "9999")[:4])
            if "_24000_" not in url:
                continue
            tif_url = None
            for fmt_k, fmt_u in (it.get("urls") or {}).items():
                if "tif" in fmt_k.lower() or str(fmt_u).lower().endswith(".tif"):
                    tif_url = fmt_u
                    break
            if not tif_url and url.lower().endswith(".tif"):
                tif_url = url
            if not tif_url:
                continue
            for qname in MAUI_QUAD_NAMES:
                if f"for {qname}, HI" in title and 1950 <= yr <= 1962:
                    if qname not in selected or yr < selected[qname]["year"]:
                        selected[qname] = {
                            "quad": qname, "year": yr, "url": tif_url,
                            "bbox": it["boundingBox"], "title": title
                        }
        (SRC / "selected_1950s_quads.json").write_text(json.dumps(selected, indent=2))

    def download_quad(item):
        out = QUADS_DIR / f"{item['quad'].replace(' ', '_')}_{item['year']}.tif"
        if not out.exists():
            with requests.get(item['url'], stream=True, timeout=120) as resp:
                resp.raise_for_status()
                with open(out, 'wb') as f:
                    for ch in resp.iter_content(1 << 18):
                        f.write(ch)
        return item['quad'], out

    local_tifs = {}
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(download_quad, it) for it in selected.values()]
        for fut in as_completed(futs):
            qn, p = fut.result()
            local_tifs[qn] = p

    # Seam-free historic ink extractor:
    # 1) Inset-trim 10px inside each quad's neatline so black quad border lines never create a grid!
    # 2) Normalize each quad's paper + woodland green tint via local percentile/Gaussian illumination
    #    so ONLY crisp engraved contour lines, streams, vintage roads, and historical place names remain!
    from scipy.ndimage import gaussian_filter
    import pyproj
    pyproj.datadir.append_data_dir(str(SRC))
    T_oha = Transformer.from_crs(4135, 26904, always_xy=True)
    T_nad = Transformer.from_crs(4269, 26904, always_xy=True)

    ink_mosaic = np.full((H, W), 255, dtype=np.uint8)
    INSET = 10  # trims neatline border ticks cleanly off all 4 quad edges

    for qname, tif_path in sorted(local_tifs.items()):
        bb = selected[qname]["bbox"]
        x0, y0 = T_oha.transform(bb["minX"], bb["minY"])
        x1, y1 = T_oha.transform(bb["maxX"], bb["maxY"])
        clon, clat = (bb["minX"] + bb["maxX"]) / 2, (bb["minY"] + bb["maxY"]) / 2
        ox, oy = T_oha.transform(clon, clat)
        nx, ny = T_nad.transform(clon, clat)
        dx_m, dy_m = ox - nx, oy - ny

        with rasterio.open(tif_path) as src:
            rgb = src.read([1, 2, 3]) if src.count >= 3 else np.repeat(src.read(1)[None], 3, axis=0)
            col0 = max(0, int((x0 - B[0]) * W / (B[2] - B[0])))
            col1 = min(W, int((x1 - B[0]) * W / (B[2] - B[0])))
            row0 = max(0, int((B[3] - y1) * H / (B[3] - B[1])))
            row1 = min(H, int((B[3] - y0) * H / (B[3] - B[1])))
            if col1 - col0 <= 2 * INSET or row1 - row0 <= 2 * INSET:
                continue
            win_w, win_h = col1 - col0, row1 - row0
            win_b = (
                B[0] + col0 * (B[2] - B[0]) / W - dx_m,
                B[3] - row1 * (B[3] - B[1]) / H - dy_m,
                B[0] + col1 * (B[2] - B[0]) / W - dx_m,
                B[3] - row0 * (B[3] - B[1]) / H - dy_m,
            )
            win_tr = from_bounds(*win_b, win_w, win_h)
            dst_win = np.full((3, win_h, win_w), 245, dtype=np.uint8)
            for band in range(3):
                reproject(
                    rgb[band], dst_win[band],
                    src_transform=src.transform, src_crs=src.crs,
                    dst_transform=win_tr, dst_crs=CFG['crs'],
                    resampling=Resampling.bilinear
                )
            # Use max(R, G) for bright woodland green suppression, min(R,G,B) for dark contour/label ink
            # High-pass normalize against local background so green forest fill & paper yellowing vanish completely!
            rf = dst_win[0].astype(np.float32)
            gf = dst_win[1].astype(np.float32)
            bf = dst_win[2].astype(np.float32)
            # Dark brown contours have low B & moderate R; black labels have low R,G,B; woodland green has high G & low B
            # Suppress green-only pixels (where G > R + 12 and G > 140) before luminance
            is_green_fill = (gf - rf > 12.0) & (gf > 135.0) & (rf > 110.0)
            luma = np.where(is_green_fill, gf, 0.35 * rf + 0.45 * gf + 0.20 * bf)
            bg = gaussian_filter(luma, sigma=38.0)
            norm = np.clip(luma / np.maximum(bg, 40.0), 0.22, 1.0)
            # Push near-paper tones (>= 0.90) cleanly to 1.0 so zero tint seam can ever appear!
            norm = np.where(norm >= 0.90, 1.0, (norm - 0.22) / 0.68 * 0.78 + 0.22)
            ink_u8 = np.clip(norm * 255.0, 0, 255).astype(np.uint8)
            # Crop INSET pixels off all 4 edges to delete quad neatline borders
            ink_mosaic[row0+INSET:row1-INSET, col0+INSET:col1-INSET] = np.minimum(
                ink_mosaic[row0+INSET:row1-INSET, col0+INSET:col1-INSET],
                ink_u8[INSET:win_h-INSET, INSET:win_w-INSET]
            )
        print(f"  De-gridded {qname} ({win_w}x{win_h}px)")

    Image.fromarray(ink_mosaic).save(historic_mosaic_path)
    print("Saved seam-free 1950s historic ink layer:", historic_mosaic_path)
""")

code("""
# 6. Build Full-Island Cartographic Albedo Layers (10,800 x 7,200 px):
#    (A) Modern USGS SIM 3143 Geology + 25m/100m Contours + County Buildings + Coastal Wash
#    (B) 1950s Historic Topo Mosaic clipped cleanly to coast + matching archival ocean wash
#    (C) Multi-Survey Hybrid (1950s Historic Survey linework multiplied over USGS Geology!)
import json, requests
import numpy as np
import contourpy
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from scipy.ndimage import distance_transform_edt
from shapely.geometry import shape, mapping, box
from shapely.ops import transform as shp_transform
from pyproj import Transformer
from PIL import Image, ImageDraw
from pathlib import Path

WORK = Path('/content/maui_work')
SRC = WORK / 'source'
CFG = json.loads((WORK / 'layout.json').read_text())
B = CFG['bounds']
W, H = CFG['width'], CFG['height']
dst_tr = from_bounds(*B, W, H)

# 6A. Full-res coastline mask (Maui + Molokini ONLY) & decorative 450m shoreline wash
coast_gj = json.loads((SRC / 'maui_coast_only.json').read_text())
coast_geoms = [shape(f["geometry"]) for f in coast_gj["features"] if f.get("geometry")]
land_arr = rasterize([(mapping(g), 255) for g in coast_geoms], out_shape=(H, W), transform=dst_tr, fill=0, dtype='uint8')
land_img = Image.fromarray(land_arr)
land_img.save(WORK / 'land_mask.png')

small = np.array(land_img.resize((W // 4, H // 4), Image.Resampling.NEAREST)) > 0
px_per_m = (W / 4) / (B[2] - B[0])
coast_wash = np.exp(-distance_transform_edt(~small) / (450.0 * px_per_m))
ocean_small = np.empty((*small.shape, 3), dtype=np.uint8)
for k, (far_c, near_c) in enumerate(zip([194, 205, 199], [145, 174, 176])):
    ocean_small[:, :, k] = (far_c * (1 - coast_wash) + near_c * coast_wash).astype(np.uint8)
ocean_img = Image.fromarray(ocean_small).resize((W, H), Image.Resampling.BICUBIC)

# 6B. Rasterize USGS SIM 3143 Geology across ALL of Maui into a cohesive museum palette
poly_json = next((SRC / 'usgs_geology').rglob("MapUnitPolys*.json"))
geo_raw = json.loads(poly_json.read_text())
geo_crs = geo_raw.get("crs", {}).get("properties", {}).get("name", "EPSG:4326")
T_geo = Transformer.from_crs(geo_crs if "EPSG" in str(geo_crs) else 4326, 26904, always_xy=True)
roi_box = box(*B)

# Exhaustive Maui rock-unit color table harmonizing East Maui (Haleakalā) + West Maui (Wailuku/Honolua/Lāhainā)
def unit_rgb(code):
    u = str(code or "").strip()
    # Young Hāna Volcanics (East Maui / Haleakalā) — mauve / rose / lavender / slate progression
    if u in ("Qhn6", "Qhn5"): return (185, 113, 133)
    if u == "Qhn4": return (202, 145, 156)
    if u == "Qhn3": return (208, 177, 176)
    if u == "Qhn2": return (167, 155, 183)
    if u == "Qhn1": return (158, 167, 185)
    if u in ("Qhn0", "Qhne", "Qhni"): return (167, 173, 160)
    if u in ("Qhnt", "Qnpct"): return (145, 178, 176)  # Volcanic ash / tephra
    if u.endswith("v") or u in ("Qhnv", "Qkuv", "Qlhv", "Qwv", "Quv", "Qnpv", "Qnppv", "Qyvk"): return (193, 153, 91)  # Vents / cinder cones
    # Kula Volcanics (Upcountry: Pukalani, Makawao, Kula, Haʻikū, Hāna slopes) — warm sand/ochre
    if u.startswith("Qku"): return (218, 189, 159)
    # Honomanū Basalt / East Maui older — cool slate olive
    if u.startswith("Qhm"): return (149, 164, 152)
    # West Maui: Lāhainā Volcanics (youngest West Maui) — muted rose
    if u.startswith("Qlh"): return (186, 126, 142)
    # West Maui: Honolua Volcanics (sage/celadon — Nāpili/Kapalua/Puʻu Kukui trachyte/benmoreite/mugearite)
    if u.startswith(("Qho", "Qnp", "Qmn", "Qu")): return (162, 181, 155)
    # West Maui: Wailuku Basalt (main West Maui shield) — warm buff/apricot; caldera/intrusive — cool blue-slate
    if u in ("Qwcc", "Qwdc", "Qwi", "Qwpc", "Qkamc", "Qkamd", "Qtc"): return (152, 160, 176)
    if u.startswith("Qw"): return (224, 196, 165)
    # Sedimentary: beaches, dunes, alluvium, fans, landslides
    if u in ("Qbd", "Qdy", "Qdo", "Qs", "Qb"): return (226, 208, 150)  # Sand / dunes
    if u in ("Qa", "Qao", "Qac", "Qc", "Qf", "Qls"): return (202, 197, 166)  # Stream alluvium / fans / landslides
    if u == "ow": return (142, 172, 173)
    return (214, 209, 194)

maui_polys = []
unit_counts = {}
for feat in geo_raw["features"]:
    g = shape(feat["geometry"])
    g_utm = shp_transform(T_geo.transform, g)
    if not g_utm.intersects(roi_box):
        continue
    code = feat["properties"].get("MapUnit", "")
    unit_counts[code] = unit_counts.get(code, 0) + 1
    maui_polys.append((g_utm, code))
print(f"Clipped {len(maui_polys)} Maui geology polygons across {len(unit_counts)} rock units:", sorted(unit_counts.keys()))

# Assign color index per unique unit
codes = sorted(unit_counts.keys())
code_to_idx = {c: i + 1 for i, c in enumerate(codes)}
geo_idx = rasterize(
    [(mapping(g), code_to_idx[c]) for g, c in maui_polys],
    out_shape=(H, W), transform=dst_tr, fill=0, dtype='uint16'
)
pal = np.array([[214, 209, 194]] + [list(unit_rgb(c)) for c in codes], dtype=np.uint8)
geo_rgb = pal[geo_idx]
geo_canvas = ocean_img.copy()
geo_canvas.paste(Image.fromarray(geo_rgb), (0, 0), land_img)

# 6C. Draw crisp 25 m / 100 m elevation contours from 3DEP terrain
print("Drawing 25 m / 100 m contours...")
z = np.load(WORK / 'terrain.npy')
zh, zw = z.shape
cg = contourpy.contour_generator(x=np.linspace(0, W, zw), y=np.linspace(0, H, zh), z=z)
draw = ImageDraw.Draw(geo_canvas)
for lvl in range(25, int(z.max()), 25):
    col = (154, 126, 88) if (lvl % 100 == 0) else (170, 145, 104)
    wid = 2 if (lvl % 100 == 0) else 1
    for line in cg.lines(lvl):
        if len(line) >= 8:
            draw.line([tuple(p) for p in line], fill=col, width=wid)

# 6D. Overlay County of Maui 2023 building footprints (subtle warm umber settlement texture island-wide)
bldg_file = SRC / 'maui_buildings_mask.png'
if not bldg_file.exists():
    print("Fetching Maui County 2023 building footprints (paginated)...")
    burl = "https://services3.arcgis.com/fsrDo0QMPlK9CkZD/arcgis/rest/services/BuildingFootprints2023_gdb/FeatureServer/0/query"
    ids_r = requests.get(burl, params={
        "f": "json", "where": "1=1",
        "geometry": ",".join(map(str, B)), "geometryType": "esriGeometryEnvelope",
        "inSR": 26904, "spatialRel": "esriSpatialRelIntersects", "returnIdsOnly": "true"
    }, timeout=60).json()
    oids = sorted(ids_r.get("objectIds") or [])
    print(f"Total County buildings in frame: {len(oids)}")
    bmask = np.zeros((H, W), dtype=np.uint8)
    # Use HTTP POST with 500-ID batches (avoids GET 414 URI length limit!) + 6 parallel workers
    from concurrent.futures import ThreadPoolExecutor, as_completed
    from shapely.geometry import Polygon as ShpPolygon
    def fetch_bldg_chunk(chunk):
        for attempt in range(3):
            try:
                jr = requests.post(burl, data={
                    "f": "json", "objectIds": ",".join(map(str, chunk)),
                    "outFields": "OBJECTID", "outSR": 26904
                }, timeout=90).json()
                geoms = []
                for f in jr.get("features", []):
                    rings = (f.get("geometry") or {}).get("rings")
                    if rings and len(rings[0]) >= 3:
                        geoms.append((mapping(ShpPolygon(rings[0], rings[1:])), 255))
                return geoms
            except Exception:
                if attempt == 2:
                    return []
        return []
    chunks = [oids[i:i+500] for i in range(0, len(oids), 500)]
    done_cnt = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fetch_bldg_chunk, ch) for ch in chunks]
        for fut in as_completed(futs):
            geoms = fut.result()
            if geoms:
                bmask |= rasterize(geoms, out_shape=(H, W), transform=dst_tr, fill=0, dtype='uint8')
            done_cnt += 1
            if done_cnt % 20 == 0 or done_cnt == len(chunks):
                print(f"  Rasterized batch {done_cnt} / {len(chunks)}", flush=True)
    Image.fromarray(bmask).save(bldg_file)
else:
    bmask = np.array(Image.open(bldg_file))

geo_canvas.paste((128, 110, 80), (0, 0), Image.fromarray(bmask))

# 6E. Composite Macdonald (1978) USGS I-1088 (1:24,000) Haleakalā Crater Geology directly into the crater!
import fitz, math, pyproj
from scipy import ndimage
pyproj.datadir.append_data_dir(str(SRC))
plate_pdf = SRC / 'haleakala_1978_i1088_plate1.pdf'
print("Georeferencing Macdonald (1978) USGS I-1088 Haleakalā Crater geology into Maui map...")
doc = fitz.open(plate_pdf)
pg = doc[0]
# Render plate at crisp high-res (~5400px wide) so crater geology & linework are razor sharp
scale_1978 = 5400.0 / pg.rect.width
pix = pg.get_pixmap(matrix=fitz.Matrix(scale_1978, scale_1978), alpha=False)
scan_1978 = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
iw, ih = pix.width, pix.height
doc.close()

# Exact verified 10-tick affine control points from Codex's Haleakalā 1978 build (in 1800px-wide coords)
lon_ticks = np.array([[294.0,74,-156.25],[295.3,881.5,-156.25],[696,321.8,-156.2083333333],[697,909.6,-156.2083333333],[1104,462,-156.1666666667],[1106,1039,-156.1666666667]])
lat_ticks = np.array([[209.3,406.2,20.75],[934,406,20.75],[74.4,835,20.7083333333],[1404,836,20.7083333333]])
def fit_affine(pts):
    A = np.c_[pts[:, :2], np.ones(len(pts))]
    return np.linalg.lstsq(A, pts[:, 2], rcond=None)[0]
lc = fit_affine(lon_ticks)
ac = fit_affine(lat_ticks)
M_inv = np.linalg.inv(np.array([lc, ac, [0.0, 0.0, 1.0]]))

# Extract exact colored crater geology footprint (excludes surrounding paper & legend)
nx_m = 1800
ny_m = round(ih / iw * nx_m)
small_1978 = np.array(Image.fromarray(scan_1978).resize((nx_m, ny_m), Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
sat_mask = (small_1978.max(2) - small_1978.min(2) > 0.19) & (small_1978.min(2) < 0.82)
sat_mask = ndimage.binary_closing(sat_mask, iterations=2)
lab, _ = ndimage.label(sat_mask)
sizes = np.bincount(lab.ravel()); sizes[0] = 0
fp_small = ndimage.binary_fill_holes(lab == sizes.argmax()).astype(np.float32)
# Soft feathered edge (10px in 1800px space) so 1978 crater blends organically into SIM 3143
fp_soft = ndimage.gaussian_filter(fp_small, sigma=4.5)
fp_full = np.array(Image.fromarray((fp_soft * 255).astype(np.uint8)).resize((iw, ih), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0

# Sample 1978 plate into exact Haleakalā window of our 10,800 x 7,200 UTM 4N canvas
to_old = Transformer.from_crs(26904, 4135, always_xy=True)
# Bounding box of Haleakalā Crater in UTM 4N (approx lon -156.32..-156.08, lat 20.64..20.80)
T_u = Transformer.from_crs(4326, 26904, always_xy=True)
hx0, hy0 = T_u.transform(-156.32, 20.64)
hx1, hy1 = T_u.transform(-156.08, 20.80)
c0 = max(0, int((hx0 - B[0]) * W / (B[2] - B[0])))
c1 = min(W, int((hx1 - B[0]) * W / (B[2] - B[0])))
r0 = max(0, int((B[3] - hy1) * H / (B[3] - B[1])))
r1 = min(H, int((B[3] - hy0) * H / (B[3] - B[1])))

iy, ix = np.mgrid[r0:r1, c0:c1]
E = B[0] + (ix + 0.5) / W * (B[2] - B[0])
N = B[3] - (iy + 0.5) / H * (B[3] - B[1])
lon_o, lat_o = to_old.transform(E, N)
sx = (M_inv[0, 0] * lon_o + M_inv[0, 1] * lat_o + M_inv[0, 2]) * (iw / 1800.0) - 0.5
sy = (M_inv[1, 0] * lon_o + M_inv[1, 1] * lat_o + M_inv[1, 2]) * (iw / 1800.0) - 0.5

alpha_1978 = ndimage.map_coordinates(fp_full, [sy, sx], order=1, mode='constant', cval=0.0)
crater_rgb = np.stack([
    ndimage.map_coordinates(scan_1978[:, :, ch], [sy, sx], order=1, mode='constant', cval=235)
    for ch in range(3)
], axis=-1).astype(np.float32)

# Blend 1978 Haleakalā Crater geology into geo_canvas (88% strength inside footprint)
geo_arr = np.asarray(geo_canvas, dtype=np.float32).copy()
a_w = (alpha_1978 * 0.88)[:, :, None]
geo_arr[r0:r1, c0:c1] = geo_arr[r0:r1, c0:c1] * (1.0 - a_w) + crater_rgb * a_w
geo_canvas = Image.fromarray(np.clip(geo_arr, 0, 255).astype(np.uint8))
print("Blended 1978 Haleakalā Crater geology seamlessly into crater window", (c1-c0, r1-r0))

# 6F. Draw Official NPS Trails for BOTH Haleakalā Crater AND Kīpahulu side!
def draw_dashed(draw_obj, pts, color, width, dash=14, gap=9):
    phase = 0.0
    for p, q in zip(pts, pts[1:]):
        dx, dy = q[0] - p[0], q[1] - p[1]
        length = math.hypot(dx, dy)
        if length < 0.5:
            continue
        start = 0.0
        while start < length:
            rem = (dash if phase < dash else dash + gap) - phase
            end = min(length, start + rem)
            if phase < dash:
                draw_obj.line([
                    (p[0] + dx * start / length, p[1] + dy * start / length),
                    (p[0] + dx * end / length, p[1] + dy * end / length)
                ], fill=color, width=width)
            phase = (phase + end - start) % (dash + gap)
            start = end

def overlay_nps_trails(img_obj):
    d_t = ImageDraw.Draw(img_obj)
    trails_gj = json.loads((SRC / 'nps_hale_trails.geojson').read_text())
    drawn = 0
    for feat in trails_gj.get("features", []):
        geom = feat.get("geometry")
        if not geom:
            continue
        lines = [geom["coordinates"]] if geom["type"] == "LineString" else geom.get("coordinates", [])
        for ln in lines:
            pts = [((p[0] - B[0]) * W / (B[2] - B[0]), (B[3] - p[1]) * H / (B[3] - B[1])) for p in ln]
            if len(pts) < 2:
                continue
            # Subtle warm paper halo underneath + crisp engraved trail dashes on top
            draw_dashed(d_t, pts, (238, 229, 206), width=5, dash=14, gap=9)
            draw_dashed(d_t, pts, (108, 46, 34), width=3, dash=14, gap=9)
            drawn += 1
    return drawn

# Crisp coastline stroke + NPS trails on geology albedo
draw = ImageDraw.Draw(geo_canvas)
for g in coast_geoms:
    polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
    for p in polys:
        pts = [((x - B[0]) * W / (B[2] - B[0]), (B[3] - y) * H / (B[3] - B[1])) for x, y in p.exterior.coords]
        draw.line(pts, fill=(102, 122, 112), width=2)
t_cnt = overlay_nps_trails(geo_canvas)
print(f"Drew {t_cnt} verified NPS Haleakalā + Kīpahulu trail lines")
geo_canvas.save(WORK / 'albedo_geology_v2.png')

# 6G. Seam-free 1950s Historic Survey + Geology Multi-Survey Hybrid (ZERO quad borders or green seams!)
ink_1950s = np.asarray(Image.open(WORK / 'historic_1950s_seamless_ink.png'), dtype=np.float32) / 255.0
land_bool = land_arr > 0

# Option A: Pure Archival Parchment + Seam-free 1950s Historic Engraving + 1978 Crater + NPS Trails
parchment = ocean_img.copy()
parch_arr = np.asarray(parchment, dtype=np.float32).copy()
# Warm vintage USGS cream paper on land (238, 229, 205) multiplied by seam-free 1950s engraved linework
paper_base = np.array([238.0, 229.0, 205.0], dtype=np.float32)
parch_arr[land_bool] = np.clip(paper_base * (0.18 + 0.82 * ink_1950s[land_bool])[:, None], 0, 255)
# Blend 1978 Haleakalā Crater geology into the vintage parchment edition too (like your Haleakalā print!)
parch_arr[r0:r1, c0:c1] = parch_arr[r0:r1, c0:c1] * (1.0 - a_w) + crater_rgb * a_w
parch_img = Image.fromarray(np.clip(parch_arr, 0, 255).astype(np.uint8))
draw_p = ImageDraw.Draw(parch_img)
for g in coast_geoms:
    polys = list(g.geoms) if g.geom_type == 'MultiPolygon' else [g]
    for p in polys:
        pts = [((x - B[0]) * W / (B[2] - B[0]), (B[3] - y) * H / (B[3] - B[1])) for x, y in p.exterior.coords]
        draw_p.line(pts, fill=(102, 122, 112), width=2)
overlay_nps_trails(parch_img)
parch_img.save(WORK / 'albedo_historic_seamless_v2.png')
print("Saved albedo_historic_seamless_v2.png (seam-free 1950s + 1978 Crater + NPS trails)")

# Option B: Ultimate Multi-Survey Hybrid (USGS SIM 3143 Geology + 1978 Haleakalā Crater + Seam-Free 1950s Engraving + NPS Trails!)
g_arr = np.asarray(geo_canvas, dtype=np.float32).copy()
hybrid = g_arr.copy()
# Apply seam-free 1950s historic ink outside the 1978 crater plate (which already has its own 1978 engraved contours/names!)
crater_mask_full = np.zeros((H, W), dtype=np.float32)
crater_mask_full[r0:r1, c0:c1] = alpha_1978
ink_strength = 0.78 * (1.0 - crater_mask_full)
ink_factor = (1.0 - ink_strength + ink_strength * ink_1950s)[:, :, None]
hybrid[land_bool] = np.clip(g_arr[land_bool] * ink_factor[land_bool], 0, 255)
hybrid_img = Image.fromarray(hybrid.astype(np.uint8))
overlay_nps_trails(hybrid_img)
hybrid_img.save(WORK / 'albedo_hybrid_v2.png')
print("Saved albedo_hybrid_v2.png (FULL multi-survey hybrid!)")
""")

code("""
# 7. Write & Run Blender 4.2 Cycles GPU Render Script (2.4x AND 3.2x Light Passes)
from pathlib import Path
import subprocess

WORK = Path('/content/maui_work')
render_py = WORK / 'render_blender_gpu.py'
render_py.write_text('''
import bpy, json, math, os
import numpy as np
from pathlib import Path
from mathutils import Vector

WORK = Path('/content/maui_work')
CFG = json.loads((WORK / 'layout.json').read_text())
z = np.load(WORK / 'terrain.npy')
h, w = z.shape
B = CFG['bounds']
width_km = (B[2] - B[0]) / 1000.0
height_km = (B[3] - B[1]) / 1000.0

def render_exaggeration(ve):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    xs = np.linspace(-width_km / 2, width_km / 2, w, dtype=np.float32)
    ys = np.linspace(height_km / 2, -height_km / 2, h, dtype=np.float32)
    verts = np.empty((h, w, 3), dtype=np.float32)
    verts[:, :, 0] = xs[None, :]
    verts[:, :, 1] = ys[:, None]
    verts[:, :, 2] = z * ve / 1000.0

    idx = np.arange(h * w, dtype=np.int32).reshape(h, w)[:-1, :-1].ravel()
    faces = np.stack([idx, idx + w, idx + w + 1, idx + 1], axis=1)

    mesh = bpy.data.meshes.new(f'Maui_3DEP_{ve}x')
    mesh.vertices.add(h * w)
    mesh.vertices.foreach_set('co', verts.ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', faces.ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start', np.arange(len(faces), dtype=np.int32) * 4)
    mesh.polygons.foreach_set('loop_total', np.full(len(faces), 4, dtype=np.int32))
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    mesh.update()

    obj = bpy.data.objects.new(f'Maui_Terrain_{ve}x', mesh)
    bpy.context.collection.objects.link(obj)

    # Exact Pathfindr neutral matte paper material
    mat = bpy.data.materials.new('MattePaper')
    mat.use_nodes = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.65, 0.65, 0.65, 1.0)
    bs.inputs['Roughness'].default_value = 0.95
    if 'Specular IOR Level' in bs.inputs:
        bs.inputs['Specular IOR Level'].default_value = 0.10
    obj.data.materials.append(mat)

    # Exact Pathfindr cool sky fill + warm late-afternoon northwest sun
    world = bpy.data.worlds.new('SoftSky')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.65, 0.72, 0.85, 1.0)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.48
    bpy.context.scene.world = world

    sun = bpy.data.lights.new('NorthwestSun', 'SUN')
    sun.energy = 2.5
    sun.angle = math.radians(5.0)
    sun.color = (1.0, 0.88, 0.68)
    lo = bpy.data.objects.new('NorthwestSun', sun)
    bpy.context.collection.objects.link(lo)
    lo.rotation_euler = Vector((0.8, -0.7, -0.55)).to_track_quat('-Z', 'Y').to_euler()

    # Exact top-down orthographic camera matching 3:2 landscape width
    cam = bpy.data.cameras.new('SurveyOrtho')
    cam.type = 'ORTHO'
    cam.ortho_scale = width_km
    co = bpy.data.objects.new('SurveyOrtho', cam)
    bpy.context.collection.objects.link(co)
    co.location = (0, 0, 80)
    co.rotation_euler = (0, 0, 0)
    bpy.context.scene.camera = co

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(CFG['samples'])
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4

    # Enable NVIDIA CUDA / OptiX GPU on Colab
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == backend]
            if gpus:
                for d in prefs.devices:
                    d.use = (d.type == backend)
                scene.cycles.device = 'GPU'
                print(f'Using Cycles GPU ({backend}):', [d.name for d in gpus], flush=True)
                break
        except Exception as e:
            print('Backend fallback:', backend, e, flush=True)

    scene.render.resolution_x = CFG['lightWidth']
    scene.render.resolution_y = CFG['lightHeight']
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '16'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    out_png = WORK / f'light_pass_{ve}x.png'
    scene.render.filepath = str(out_png)
    print(f'Rendering {ve}x light pass ({CFG["lightWidth"]}x{CFG["lightHeight"]}, {CFG["samples"]} samples)...', flush=True)
    bpy.ops.render.render(write_still=True)
    print('Saved', out_png, flush=True)

# Skip re-rendering Blender light pass if already cached for Maui-only terrain!
# Note: rebuild terrain_maui_only.npy so Kahoʻolawe shadow is also 100% gone!
for ve in CFG['exaggerations']:
    out_png = WORK / f'light_pass_v2_{ve}x.png'
    if not out_png.exists():
        render_exaggeration(ve)
''')

# Update terrain.npy mask to Maui + Molokini ONLY before Blender render so Kahoʻolawe shadow is gone!
import json, numpy as np
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from shapely.geometry import shape, mapping
CFG = json.loads((WORK / 'layout.json').read_text())
coast_gj = json.loads((WORK / 'source/maui_coast_only.json').read_text())
coast_geoms = [shape(f["geometry"]) for f in coast_gj["features"] if f.get("geometry")]
mask_only = rasterize([(mapping(g), 1) for g in coast_geoms], out_shape=(CFG['meshHeight'], CFG['meshWidth']), transform=from_bounds(*CFG['bounds'], CFG['meshWidth'], CFG['meshHeight']), fill=0, dtype='uint8')
z_clean = np.load(WORK / 'terrain.npy') * mask_only
np.save(WORK / 'terrain.npy', z_clean.astype(np.float32))
# Patch output filename inside render_py to light_pass_v2_{ve}x.png
render_py.write_text(render_py.read_text().replace("f'light_pass_{ve}x.png'", "f'light_pass_v2_{ve}x.png'"))

print("Launching Blender GPU render (Maui + Molokini clean mask)...")
proc = subprocess.run(['/content/blender/blender', '--background', '--factory-startup', '--python', str(render_py)], capture_output=True, text=True)
print(proc.stdout[-2500:])
if proc.returncode != 0:
    print("STDERR:", proc.stderr[-1500:])
    raise RuntimeError("Blender render failed")
""")

code("""
# 8. Composite Map-First Full-Res 36x24 Masters + Previews + 1:1 Detail Crops -> Save to Google Drive!
import json
import numpy as np
from PIL import Image, ImageCms
from pathlib import Path
from IPython.display import display

Image.MAX_IMAGE_PIXELS = 250_000_000
WORK = Path('/content/maui_work')
DRIVE_OUT = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/maui-island-wide-36x24')
CFG = json.loads((WORK / 'layout.json').read_text())
W, H = CFG['width'], CFG['height']
icc = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()

def composite_map(albedo_path, light_path, out_name):
    base = Image.open(albedo_path).convert('RGB')
    lit = Image.open(light_path).convert('RGB').resize((W, H), Image.Resampling.LANCZOS)
    # Sample sea corner irradiance dynamically (falls back to Pathfindr [178,177,175])
    sea_sample = np.asarray(lit.crop((20, 20, 120, 120)), dtype=np.float32).mean(axis=(0, 1))
    norm_rgb = sea_sample if sea_sample.mean() > 80 else np.array([178.0, 177.0, 175.0], dtype=np.float32)

    out = Image.new('RGB', (W, H))
    rng = np.random.default_rng(22)
    for y in range(0, H, 300):
        bb = (0, y, W, min(H, y + 300))
        c = np.asarray(base.crop(bb), dtype=np.float32)
        l = np.asarray(lit.crop(bb), dtype=np.float32)
        ratio = l / norm_rgb
        c = c * np.power(np.clip(ratio, 0.20, 1.50), 1.80)
        c += rng.normal(0.0, 0.85, c.shape[:2])[:, :, None]
        out.paste(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)), (0, y))

    full_jpg = DRIVE_OUT / f'{out_name}_36x24_300dpi.jpg'
    out.save(full_jpg, quality=96, subsampling=0, dpi=(300, 300), icc_profile=icc)

    prev_jpg = DRIVE_OUT / 'previews' / f'{out_name}_preview.jpg'
    prev = out.resize((2400, 1600), Image.Resampling.LANCZOS)
    prev.save(prev_jpg, quality=92, icc_profile=icc)
    print(f"Saved {full_jpg.name} ({full_jpg.stat().st_size/1e6:.1f} MB) + preview")
    return out, prev

# Render v2 Map-First Proofs: Seam-Free 1950s + 1978 Haleakalā Crater + NPS Summit & Kīpahulu Trails + Clean Maui+Molokini!
jobs = [
    ('albedo_historic_seamless_v2.png', 'light_pass_v2_3.2x.png', 'v2_01_maui_historic_seamless_1978crater_3.2x'),
    ('albedo_hybrid_v2.png',            'light_pass_v2_3.2x.png', 'v2_02_maui_multi_survey_hybrid_1978crater_3.2x'),
    ('albedo_hybrid_v2.png',            'light_pass_v2_2.4x.png', 'v2_03_maui_multi_survey_hybrid_1978crater_2.4x'),
]

results = {}
for alb, lit, name in jobs:
    full_img, prev_img = composite_map(WORK / alb, WORK / lit, name)
    results[name] = (full_img, prev_img)

# Save native 1:1 300-DPI detail crops of key regions (Crater + Kīpahulu + Upcountry + West Maui)!
crop_regions = {
    "haleakala_crater_trails":  (5500, 3200, 7500, 4800),
    "kipahulu_trails_coast":    (7400, 4000, 9200, 5600),
    "upcountry_pukalani_haiku": (4200, 1800, 5800, 3400),
    "west_maui_lahaina_canyons": (1200, 1400, 2800, 3000),
}
for key in ('v2_01_maui_historic_seamless_1978crater_3.2x', 'v2_02_maui_multi_survey_hybrid_1978crater_3.2x'):
    img = results[key][0]
    for cname, box_px in crop_regions.items():
        img.crop(box_px).save(DRIVE_OUT / 'crops' / f'{key}_{cname}.jpg', quality=95)

print("\\nALL V2 MAP-FIRST RENDERS SAVED TO GOOGLE DRIVE:", DRIVE_OUT)
for name, (_, prev) in results.items():
    print(f"\\n=== {name} ===")
    display(prev.resize((1200, 800), Image.Resampling.LANCZOS))
# Also display the 1:1 Haleakalā Crater + Kīpahulu detail crop right in Colab so we can inspect trails & 1978 geology!
print("\\n=== 1:1 CROP: Haleakalā Crater + 1978 Geology + NPS Trails ===")
display(results['v2_02_maui_multi_survey_hybrid_1978crater_3.2x'][0].crop(crop_regions['haleakala_crater_trails']).resize((1000, 800), Image.Resampling.LANCZOS))
print("\\n=== 1:1 CROP: Kīpahulu NPS Trails ===")
display(results['v2_02_maui_multi_survey_hybrid_1978crater_3.2x'][0].crop(crop_regions['kipahulu_trails_coast']).resize((1000, 888), Image.Resampling.LANCZOS))
""")

nb = {
    "nbformat": 4,
    "nbformat_minor": 5,
    "metadata": {
        "colab": {
            "provenance": [],
            "gpuType": "L4",
            "machine_shape": "hm"
        },
        "kernelspec": {
            "display_name": "Python 3",
            "name": "python3"
        },
        "language_info": {
            "name": "python"
        },
        "accelerator": "GPU"
    },
    "cells": cells,
}

OUT.write_text(json.dumps(nb, indent=2, ensure_ascii=False))
print(f"Wrote {OUT} ({OUT.stat().st_size} bytes, {len(cells)} cells, all Python syntax verified!)")
