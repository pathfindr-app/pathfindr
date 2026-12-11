# Map review checklist

Mandatory before presenting any map, including an early visual draft. Read alongside `CARTOGRAPHIC_LABELING.md` and the hard `ARTWORK_PRESENTATION_GATE.md`. Copy this checklist into the artifact's review record; give each item PASS, FAIL, or N/A with a reason and evidence. Never mark a gate passed before doing the check. Data readiness and design approval are separate decisions. A failed hard gate means the draft is rejected, even when every geographic fact is correct.

## 1. Purpose and reference — before drawing

- [ ] Identify the exact reference, where it was found, and the specific principle being adapted. Do not claim reference fidelity from a vague resemblance.
- [ ] Write the single question the map answers. Establish what is new compared with the existing atlas and catalog.
- [ ] Choose the output and actual viewing size: feed image, Reddit image, video, or print. Do not shrink a desktop composition and assume it works on a phone.
- [ ] Count the required copy before layout. Identify the copy budget and choose a format that holds it without turning the map face into a text sheet.
- [ ] Define the reading order of subject, period, units, map and comparison. The header must share a deliberate alignment system with the graphic.
- [ ] Keep only necessary factual copy. No invented series names, brand rubrics, poetic subtitles, slogans, filler descriptions, decorative coordinates, or engagement prompts.

## 2. Evidence — before styling

- [ ] Save source URLs, access date, original files, units, time zone, date coverage, station IDs, and use conditions. Distinguish observations, estimates, normals, and forecasts.
- [ ] Confirm the latest complete common period. Never label a partial year as a full year or imply data are current through today when they end earlier.
- [ ] Recalculate totals, ratios, extrema, and any headline. Check monthly sums against published cumulative values. Explain differences before using them.
- [ ] Treat missing values as missing, never zero. Check changes in stations, instruments, reporting periods, and baseline availability.
- [ ] Do not turn sparse point measurements into a continuous field without a defensible model. Never disguise coarse data with invented fine detail.
- [ ] Use the appropriate comparison period. “Percent of average” is not “percent above average.” Station measurements are not islandwide averages.
- [ ] Verify geographic names and full label placement against named sources. Do not use a town center as a substitute for the actual instrument location.

## 3. Type and copy — hard rejection rules

- [ ] Record the exact font family, files, weights, and selection reason. Compare at least two suitable candidates using the actual labels and numbers.
- [ ] No DejaVu Sans, implicit plotting defaults, or silent fallback fonts. Do not automatically inherit the product font. Inspect Hawaiian glyphs and numerals in the export.
- [ ] Read every word. Delete copy that merely makes the piece look designed. No unexplained abbreviations or false precision.
- [ ] Make all necessary text readable at intended size. If it requires zooming, enlarge it, simplify it, or move supporting detail into the caption.
- [ ] Record rendered point sizes for print or CSS pixel sizes for a phone reading layout, and apply the minimums in `ARTWORK_PRESENTATION_GATE.md`. Inspect the densest entry, not only a short one.
- [ ] Reject a supporting list that looks like uninterrupted text texture: more than three similar full-width lines per entry or ten nearly identical ruled rows without meaningful visual grouping fails even if every word fits.

## 4. Geography and composition — hard rejection rules

- [ ] Inspect each complete label against land, water, symbols, and linework. A correct anchor alone does not pass. Reject floating, cramped, intrusive, ambiguous, or awkward labels.
- [ ] Use a consistent label hierarchy. Remove unnecessary ocean/island labels. Keep ocean lettering horizontal unless explicitly approved otherwise.
- [ ] Trace every leader to its exact feature. No crossing leaders, dangling lines, or ornaments that resemble data.
- [ ] Preserve geographic proportions and a documented projection. Check shorelines at delivery resolution; reject noisy, broken, jagged, or stray geometry.
- [ ] Check margins and alignments numerically and visually. Construct a frame from one inset or omit it. No uneven borders.
- [ ] For layered illustrated borders, measure the rendered height and visual weight of every repeated character asset; keep a deliberate common scale. Inspect each pose at print size for actual contact with the object it sits on, grips, or climbs. Reject floating characters, visible tile seams, exposed hard map edges, cloned-looking repetition, and ornaments that cover geographic labels or data. Revise the export before presenting it.
- [ ] Check the entire map furniture system: title, geographic heading, inset maps, scale and north indicator must align to the map or a reserved margin. Do not place them in leftover space, over land, or against unrelated section headings. Omit redundant furniture.
- [ ] Include Alaska/Hawaiʻi or other geographic insets only when they serve the mapped story. If shown, use a documented projection and equal horizontal/vertical scale within each inset, inspect the complete coastline, and label its separate scale or omit a shared-scale implication.
- [ ] Compare the map's visual area and contrast against the supporting index or text. The requested geographic story must lead; check the supporting section as a composed reading experience, not merely as ten technically present entries.
- [ ] For a new map-led print with a supporting list, record the map and list bounding boxes and calculate their area ratio. The map must occupy at least twice the list area, and the list no more than 28% of the printable face, unless the owner explicitly requests a text-led product.
- [ ] Make color, symbol area, line thickness, chart axes, and keys truthful and consistent. Never change scales between comparison frames without making it explicit.
- [ ] Make the map and supporting charts use compatible quantities and clear comparisons. A technically correct but unexplained formula or a set of mismatched tiny scales fails comprehension.

## 5. Motion — when applicable

- [ ] Animate a measured variable over actual time. Do not add current-like streamlines to scalar rainfall totals or invent wind/rain trajectories for atmosphere.
- [ ] Make the requested change visible in the data marks. For accumulation, indicators must grow; changing only dates and numbers is not sufficient. Label presentation transitions between monthly observations so they do not imply daily measurements.
- [ ] Display the date or interval. Distinguish cumulative totals from rainfall in that interval. Keep units and scale stable.
- [ ] Missing observations remain visibly missing. Do not interpolate a storm through unobserved dates or imply daily precision from monthly totals.
- [ ] Inspect the opening, every data state, transitions, end hold, and loop at phone size. No flashing, drifting labels, clipped frames, or unreadably fast changes.

## 6. Presentation gate — required evidence

- [ ] Open and inspect the complete final export at full resolution.
- [ ] Open and inspect a 390-pixel-wide phone proof (and the intended print size when relevant).
- [ ] Read every visible label and value in those proofs. Check collisions, clipping, baselines, margins, glyphs, and coastline clearance.
- [ ] Without relying on the caption, verify that a viewer can identify the place, period, units, meaning of symbol size/color, comparison, and feature associated with each label. Record this as agent assessment, not independent audience approval.
- [ ] Ask: “Does this look generic, awkward, or like AI slop?” Record specific defects and revisions. If yes, reject it. Correct data and successful rendering do not establish design quality.
- [ ] Put a named reference crop beside a same-scale draft crop. Record three concrete traits adapted and visible deviations. Reject superficial references that are named in prose but absent in the composition.
- [ ] Record one explicit decision, **PASS for owner review** or **REJECTED — do not present**. Revoke an earlier PASS when owner feedback identifies a defect it missed; do not carry contradictory approval claims forward.
- [ ] Recheck the exact exported file after the last edit. Record its hash and dimensions so the review identifies what was actually inspected.
- [ ] Separate agent review from owner approval. Do not label an unapproved draft approved, finished for publication, or ready for sale.

## 7. Catalog handoff — only after owner approval

- [ ] Preserve editable geometry, data, lettering, layout configuration, and provenance. A flattened social image is not an editable product.
- [ ] Record the owner's approval and intended scope before registering an edition.
- [ ] Implement approved product faces in the canonical renderer; follow remote-review sync, all-catalog rebuild, and artwork verification requirements in `AGENTS.md`.
- [ ] State whether the result is a local draft, approved edition, or deployed release. Publication and deployment are separate actions.

Any failed presentation item blocks showing the visual as a proposed map. Research findings can still be reported honestly, with the failed gate and concrete next step recorded.
