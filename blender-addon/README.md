# Pathfindr Relief Studio v2.0 — Blender Add-on

An artist-first Blender add-on (Blender **4.2 – 5.3**) for turning georeferenced USGS maps, un-georeferenced historical plates, and raw global DEM terrain into non-destructive 3D relief prints in minutes.

---

## 1. Installation & Geospatial Engine Setup

1. Open Blender (`4.2+` / `5.3`).
2. Go to **Edit → Preferences → Add-ons → Install from Disk…** and select:
   `blender-addon/pathfindr_relief_studio.zip`
3. Enable **3D View: Pathfindr Relief Studio**.
4. **Geospatial Engine:**
   - Inside the Pathfindr repo workspace, the add-on auto-detects `output/vintage-relief-blends/_venv/bin/python` automatically.
   - On any standalone macOS/Windows laptop, click **Setup Geospatial Engine** in **Add-on Preferences** (or in the **Pathfindr** sidebar banner). It creates `~/.pathfindr_relief_venv` via `uv` or `venv + pip` (`rasterio`, `pyproj`, `scipy`, `numpy`, `pillow`, `pymupdf`, `requests`) and caches all DEM tiles under `~/.cache/pathfindr_relief/dem/`.
5. Open the **3D Viewport Sidebar (`N`) → Pathfindr** tab.

---

## 2. Three Fast Workflows

### Workflow A — 1-Click Georeferenced Vintage Scan (`.tif` / `.pdf` GeoPDF)
1. In **Import / New Map → Georef**, pick any USGS GeoTIFF (`*_geo.tif`) or USGS GeoPDF (`*_geo.pdf` — both Historical Topo `/LGIDict` and modern US Topo `/VP`).
2. Pick mesh resolution (**Draft 1200 px** for instant iteration, **Studio 2000 px**, or **Print Master 3200 px**).
3. Click **Build 3D Vintage Map**.
   - Auto-fetches & stitches USGS 3DEP 10m (in US) or Copernicus GLO-30 (worldwide), warps the DEM onto the scan's **un-warped** pixel grid, auto-detects the neatline, and builds the live `Pathfindr_Relief_Control` Geometry Nodes rig + NW 312° lighting + pixel-locked `OrthoPlateCam`.
4. *(Optional)* Select `Pathfindr_Neatline_Frame`, scale/move corners (`G`, `S`, or `Tab` Edit Mode), and click **Apply Neatline Mask** in **Neatline & 3D Cards** to flatten outer paper margins in milliseconds.

### Workflow B — Interactive "Find & Pin" (Un-Georeferenced Scans)
1. In **Import / New Map → Un-Georef**, select any plain `.png`, `.jpg`, `.tif`, or `.pdf` scan and click **Load Scan for Pinning**.
2. Open **Pin & Align**:
   - Search a place name (Nominatim) or enter `W / S / E / N` lat/lon bounds → click **Fetch DEM & Show Guide** to overlay a semi-transparent NW-312° hillshade plane (`Pathfindr_DEM_Guide`).
   - Choose either:
     - **4-Corner Neatline Pin:** click **4 Corners**, drag `CornerPin_NW/NE/SE/SW` to the printed neatline corners, and click **Warp 4 Corners**.
     - **Landmark Pin Pairs (3+ pairs):** click **Add Pin Pair**, drag `Pin_XX_Map` onto a peak/bay on the scan and `Pin_XX_DEM` onto the matching feature on the hillshade guide (4 pins = projective, 5+ pins = diffeomorphic Thin-Plate Spline with Jacobian `detJ > 0` fold guard).
3. Click **Warp DEM to Pins** to bake the warped heightfield onto the un-warped scan.

### Workflow C — Custom Original Relief Map (No Vintage Scan)
1. In **Import / New Map → Custom**, search any place on Earth (or enter `W / S / E / N` bounds).
2. Choose a Prodigi print aspect (`24x36`, `36x24`, `18x24`, `12x16`, `24x32`, or `auto`), margin padding %, and a curated palette preset.
3. Click **Build Custom Relief Map**.
4. Customize live in **Relief & Shading**:
   - **5 Curated Palettes:** *Archival Parchment & Ochre*, *Alpine Slate & Snow*, *Volcanic Basalt & Sage*, *Bathymetric Teal & Sand*, *Monochrome Museum Clay* (or edit `Pathfindr_HypsoRamp` directly in Shader Editor).
   - **Rag Paper Grain**, **Cliff / Slope Accent**, **Ridge / Snow Line & Tint**, **Water / Ocean Mask & Color**, and **Procedural Elevation Contour Lines** (interval in meters, line weight, opacity, color).

---

## 3. Artist Tools: 3D Legend Cards, Lighting, Clouds & Export

- **3D Legend / Inset Cards:** In **Neatline & 3D Cards**, click **Add 3D Card Box**, drag/scale (`G`, `S`) and duplicate (`Shift+D`) over any swatch or inset box in Top Print view, then click **Bake 3D Cards** to extrude beveled 1px-UV-locked plinths (`Carto_3D_Cards`) wired to the live **Card Height (m)** slider.
- **Backwards Compatible:** All existing v1.0 `.blend` scenes in `output/vintage-relief-blends/` load cleanly with full live control over exaggeration, nonlinear valley lift, plinth height, 3D cards, NW golden-hour sun, and CC0 OpenVDB clouds.
- **Print Export:** Lock `OrthoPlateCam` to a Prodigi print aspect in **Print Camera & Export**, preview fast with **Render Quick Preview PNG**, or export full 300 DPI masters with **Render 300 DPI Print PNG**.
