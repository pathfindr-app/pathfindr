# Cartographic labeling and composition requirements

These are release gates for every Pathfindr map, including social artwork. They apply before handing an image to the owner, and again before publication or product use.

## Reference and purpose

1. Record the exact reference and the specific idea being adapted. Use the reference as a visual or editorial prompt. Build original geography, lettering, composition, and copy.
2. State the one map question or geographic story before drawing. Every title, label, line, key, and ornament must help tell it. Do not invent a series name, brand rubric, subtitle, explanatory footer, or engagement copy to fill space. Keep social copy outside the artwork unless the owner explicitly requests it on the map.

## Geographic names and placement

3. Verify every feature name, spelling, Hawaiian diacritic, and point or area anchor against an authoritative source or the project's verified geographic data. Never estimate a geographic anchor by eye. Record source and coordinates for manual anchors. If a feature cannot be verified, omit its label.
4. Keep a label inside the feature it names. Bay labels must sit within the bay's water; ocean labels must sit in open water and away from shore; island and mountain labels must lie on the land they identify. Check labels against actual land/water geometry, not only a screenshot.
5. Use a consistent hierarchy: dominant title, then named landforms and water bodies, then minor places or measurements. Labels must not cross each other, coastlines, important contours, borders, or leader lines. Remove a lower-priority label when space is insufficient.
6. Set ocean names on a level, unrotated baseline. Do not run them vertically down the edge or curve individual letters unless a documented design and review explicitly calls for that treatment. Water labels use a distinct, legible treatment; do not make a large body-of-water label compete with a small bay.
7. Point labels use a precise location marker only when helpful. If a leader is needed, it must end at the verified anchor and remain traceable without crossing unrelated labels or coastlines. For area labels, verify the anchor and then judge the complete word shape against the landform and linework. A label merely sitting on land is not sufficient; move it, scale it, or omit it if it feels pasted on or obscures the map.

## Typography and composition

8. Choose the font intentionally from the particular reference and purpose, and record the reason. Do not automatically inherit the print-shop font for standalone social work. Compare candidate lettering at the actual export size before selecting it. Verify glyph support for ʻokina and kahakō. Never use Matplotlib's default font or DejaVu Sans in finished artwork.
9. Use consistent baselines, margins, and visual weight. Any rectangular frame must be constructed from one shared geometry with equal inset on all four sides, or omitted. Do not mix a map image boundary with unrelated decorative rules that read as an uneven frame.
10. Keep keys factual: colors, units, intervals, scale, north, and source text must match the actual rendering. Do not imply a precise bathymetric or ecological claim that the source data cannot support.
11. Set contour interval, smoothing, and line weight for the source resolution and output size. Reject noisy, broken, jagged, or visually tangled lines even when mathematically derived from real data. Keep source geometry intact while choosing appropriate generalization; if it cannot be made legible, change the concept.

## Required review

12. Inspect the full export and a phone-size reduction. Read every visible word, check every label against its feature, check coastal and frame clearance, and verify no clipped glyphs or stray land fragments create ambiguity. Then ask, "Does this look generic, awkward, or like AI slop?" If yes, reject the draft instead of presenting it. Run geographic and layout checks available for the map; a successful render alone is not approval.
13. Record the data source, license or use conditions, reference, font, and review outcome with the artwork. A social experiment is not automatically a registered product face. Product editions still follow the canonical renderer and release pipeline in `AGENTS.md`.

Cartographic lettering guidance: [Axis Maps, Labeling and text hierarchy](https://www.axismaps.com/guide/labeling). Existing project decisions for marine and neighboring-island lettering are in `prints/data/README.md`; current product fonts are documented in `prints/assets/fonts/README.md`.
