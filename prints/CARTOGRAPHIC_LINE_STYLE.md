# Ibiza cartographic line treatment

This is a print style, separate from the geographic data. Coastlines, contour elevations, place anchors, and numbered memory locations retain their source coordinates.

## Label leaders

Twelve towns use close, evenly spaced edge labels. Left names remain left aligned. Each leader uses a horizontally eased cubic curve; neighboring lines share the same curve construction with small lane variations. Lines remain independent, so a reader can follow a name to its own endpoint. These curves are annotations, not roads or literal terrain contours. This treatment does not claim a general guarantee of crossing-free routing.

The stroke is an outlined vector nib rather than a uniformly stroked path. It has deterministic width variation, less than 0.1 map-unit lateral variation, and sparse ink pinholes. Lateral variation fades to zero at the endpoints. Nominal width is about 0.58 map units: roughly 0.37 points on an 8-inch-wide print. This is intended to read as a clean line at normal viewing distance, with slight ink irregularity under magnification. It is a digitally generated effect, not manually drawn artwork.

Bay callouts use the same nib. Geographic endpoint dots are crisp. The ten personal memory badges retain their own locations and legend entries.

## Typography

Keep the existing serif letterforms. Only the side-town labels receive a mild, deterministic ink-coverage filter (86–100% alpha range); no letter distortion, displacement, or replacement font is used. Main headings and memory copy remain unchanged. The small filter is grounded in the W3C SVG compositing model. Full-size PNG exports are the portable print masters.

## Contours

Ocean contour ink uses the palette's explicit contour color when supplied; otherwise it mixes that palette's water and contrasting ink colors evenly (using paper ink on dark water when necessary). Terrain contours mix the palette's major-line color with its accent. Major and minor levels have different opacity. These are line colors, not filled depth shading. The artwork retains land hillshade, with no ocean fill bands.

`output/ibiza/palette-proofs/manifest.json` records actual ocean and terrain inks for all twelve palettes. `all-palettes.png` is the comparison sheet. `pen-detail.png` is a magnified crop from the full-size artwork.

## Verification

The palette proof script verifies finite SVG coordinates, fourteen textured leaders (twelve town leaders and two bay leaders), and equality between every town leader endpoint and its projected source position. It renders every existing palette. The geometry and texture use deterministic formulas, so re-exporting a design does not randomly change its linework.

## Research

- [Axis Maps — Labeling and text hierarchy](https://www.axismaps.com/guide/labeling): typography competes with other map symbols; visual hierarchy and iterative placement are central to legibility.
- [Boundary Labeling for Rectangular Diagrams](https://arxiv.org/abs/1803.10812): formal work on edge labels, leader routing, bends, and crossings. Inspiration for the ordered edge layout, not an implementation of that paper's solver.
- [W3C SVG 1.1 Filter Effects](https://www.w3.org/TR/SVG11/filters.html): procedural noise, color matrices, and alpha compositing. The label effect varies coverage without moving glyphs. The leader nib itself remains vector geometry.

Rebuild with `node scripts/render-ibiza-editions.cjs`; make the palette comparison with `node scripts/proof-ibiza-palettes.cjs`.
