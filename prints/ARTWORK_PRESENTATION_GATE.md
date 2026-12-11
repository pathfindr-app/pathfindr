# Artwork presentation gate

This gate applies to every new or revised Pathfindr map, print face, social image and campaign artwork **before it is shown to the owner as a proposed result**. It supplements `CARTOGRAPHIC_LABELING.md` and `MAP_REVIEW_CHECKLIST.md`. Data checks and a successful export cannot pass an artwork that fails composition or type.

## 1. Establish the design constraint before drawing

Record the exact output size, viewing distance or screen width, the owner's latest direction, and the single visual hierarchy the piece needs. Name at least one specific reference image or existing Pathfindr artwork, with its file or URL. Write down three observable traits to adapt (for example map-to-text ratio, title alignment and coordinate-frame treatment). “Inspired by” without those comparisons fails.

Set a copy budget before layout: count the required titles, labels, entries and words. If the requested content cannot fit at readable size, change the composition, size or format. Do not solve overflow by shrinking type, reducing line spacing to the point of crowding, or spreading a wall of text across the face.

## 2. Hard presentation limits

- **Map-led hierarchy:** In a new map-led print with a list or setlist below it, the map's visual area must be at least twice the area occupied by the supporting list. The supporting list must occupy no more than 28% of the printable face. Measure both bounding boxes in the source coordinate system and record the numbers. A deliberate text-led product requires explicit owner direction; do not silently reclassify a crowded map as one.
- **Readable type:** At the intended physical size, essential body copy must be at least 10 pt and secondary metadata at least 8.5 pt. For a separate phone reading layout, essential body copy must be at least 14 CSS px. Check the actual rendered fonts and the longest real labels; no silent fallback, DejaVu Sans or default plotting font.
- **Text density:** A list may not read as an uninterrupted texture. Each entry needs a clear anchor, a repeatable alignment and visible space before the next entry. More than three consecutive full-width lines of similar weight within one entry, or ten near-identical ruled rows without meaningful grouping, triggers a redesign. A line break or colored number alone does not create hierarchy.
- **Reference fidelity:** Place a crop of the reference beside the same-scale draft and name the specific differences. Reject generic ornaments, arbitrary color accents, decorative rules and typography that have no job in the reading task.
- **Geometry:** Measure centering, shared margins, frame insets and furniture clearances. For maps, verify every geographic label's name and complete placement against a source, including ticks and coordinate labels. No label may collide with a feature, marker, frame, title or neighboring label.
- **Actual viewing size:** Review the full export at intended print size or screen size, plus a 390 px view when applicable. Check the densest region, all four edges, longest labels and last entry. A reduced full-print thumbnail is an overview, not evidence that small text is readable on a phone.

These are minimum gates, not a formula for good design. Passing the numbers does not override an obvious visual failure. If the first glance is dominated by text when the user asked for a map, if the reference relationship is not visible, or if any part looks generic, cramped or awkward, mark **FAIL** and revise.

## 3. Evidence and decision

Save a short review record beside the editable source with: output dimensions; map and list bounding boxes and area ratio where applicable; actual font families and sizes; reference comparison; full-size and phone proof paths; specific defects found and revisions made; unresolved issues; final file hash; and one decision: **PASS for owner review** or **REJECTED — do not present**. A previous PASS must be changed to FAIL when owner feedback exposes a missed defect. Do not keep contradictory PASS claims in a superseded review.

Do not use phrases such as “inspected,” “checked,” or “quality reviewed” as a substitute for this evidence. Do not present a rejected draft with a celebratory handoff. Owner approval remains separate from this internal gate and is required for a catalog edition.
