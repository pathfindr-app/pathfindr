# Illustrated Maui — local MVP

This study tests a geographic illustration system for a Maui map. It is a
standalone proof, outside the public print catalog and order flow. The SVG
is assembled from vector marks, not image generation. It uses the registered
Maui map data and a standard `PrintRenderer.productDesign` as its starting
point; the experimental illustration compositor lives in
`prints/illustrated-maui.js`. A catalog edition would move that treatment
into the canonical product renderer and pass the full artwork review gate.

## Data and marks

`prints/data/maui-story-sources.json` is the source registry. It records
source URLs, local inputs, dates or resolution where known, rendering rules,
and limitations. The active layers are:

- Measured Maui elevation: selected 250 m contours and slope-weighted
  mountain marks from the existing roughly 300 m sampled pack.
- Hawaiʻi Statewide GIS shoreline: projected geographic polygon rings.
- ESA WorldCover 2021: tree-cover class 10 sampled at 25 points per
  approximately 1 km cell. Tree marks show generalized cover density.
- Hawaiʻi Statewide GIS DAR streams: solid perennial lines and dashed
  nonperennial lines, with length thresholds to keep the print legible.
- Reviewed Maui place anchors from the registered edition. Text placement
  is editorial; the dots retain geographic coordinates.

The WorldCover layer is a 2021 snapshot, so it cannot represent later
land-cover change. The State's stream linework is dated and does not certify
current flow. OSM population fields are incomplete; this MVP does not use
them. These limitations are recorded in the source registry and must remain
visible when the source is promoted into a product.

## Rebuild

The original WorldCover GeoTIFFs stay in ignored
`output/story-map/source/`. Download the two URLs in the source registry as
`N18W159.tif` and `N18W156.tif` there. Install `rasterio` for Python, then:

```sh
python3 scripts/build-illustrated-maui.py
python3 scripts/build-illustrated-maui-streams.py
node scripts/render-illustrated-maui.cjs
```

The first step records SHA-256 hashes of the two WorldCover inputs in
`prints/data/maui-story-layers.json`. The second step queries the State's
published stream service and writes `prints/data/maui-story-streams.json`.
The final step produces ignored SVG, screen-size PNG, and full-size PNG
review files in `output/story-map/`.

For the local layer lab, serve the repository root and open
`/experiments/illustrated-maui/`. The controls adjust mountain, tree,
stream, and contour visibility in the loaded SVG. On phones, use the zoom
button and horizontal scroll to inspect the geographic labels.

This MVP has not changed the storefront, canonical catalog previews,
fulfillment assets, or production deployment.
