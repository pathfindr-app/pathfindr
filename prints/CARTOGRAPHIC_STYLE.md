# Cartographic style development

The reusable skill is `~/.codex/skills/pathfindr-cartography/SKILL.md`. Use it for Pathfindr map and geographic infographic design alongside `CARTOGRAPHIC_LABELING.md` and `MAP_REVIEW_CHECKLIST.md`. Do not use `design-taste-frontend` for these maps: the owner explicitly rejected that direction.

## Owner feedback that changes the design

- Animation must visibly explain the changing data. A sequence of static frames with changed numbers is not sufficient for the rainfall piece. Indicators should grow as rain accumulates.
- “Rainfall ÷ average” and unexplained ratios failed the comprehension test. Use a familiar primary quantity, here accumulated rain in inches. Explain a comparison in ordinary words and show actual and typical values explicitly.
- The map and supporting chart must use compatible quantities and visual meanings. Do not ask the viewer to mentally translate between a colored ratio and three tiny charts with different scales.
- A header must belong to the composition. Set subject, date, units and graphic to a shared alignment system with a clear reading order. Enlarging a title in empty space does not create that relationship.
- Preserve simplicity. Improving the work does not authorize decorative branding, extra slogans, cards, textures, or gratuitous motion.

## Current rainfall direction — provisional, not owner-approved

The latest owner direction takes precedence over earlier rainfall drafts:

- Keep the dark palette and intentionally selected type. Do not use the taste frontend/UI skill.
- Place labels show accumulated rainfall since January 1 at every gauge throughout playback. Keep partial records visible with their explicit cutoff; never imply that a partial record covers the full period.
- Growing and receding circles indicate short periods of heavy rain, using observed rainfall accumulated over the 24 hours ending at the historical date being shown. They do not represent the running January–September total.
- Do not call those marks “halos” in artwork or audience-facing explanation. The owner also rejected instructional slogans and equations explaining that larger circles mean more rain. Label the measurement directly, with its amount and interval, instead of adding prose about how to read the graphic.
- No static sample-circle legend. The owner subsequently rejected the tiny amounts inside the circles. Keep those amounts in larger, fixed readouts aligned with their gauge names; circles remain visual rainfall marks.
- Latest owner correction: focus on Maui only. Use smooth speed ramps to slow the heavy-rain periods enough to read their amounts, and move faster through quieter days. Keep the whole animation about one minute. The date, radar, circles, accumulated totals and average traces must share one continuous, monotonic clock; changing presentation speed must not change observed rainfall or its dates. This supersedes the earlier constant-speed preference.
- Retain the complete audited radar date range; use time-stamped individual radar scans on the shared historical clock, with disclosed display interpolation and explicit missingness. Daily maximum composites were rejected because they appear frozen during slower passages. No invented weather or fabricated spatial fill.
- Latest east Maui correction: replace Hāna Airport with West Wailuaiki rain gauge USGS-204916156083701, using the verified January–September 2026 interval series and its 273 matching daily totals. Do not revert to the incomplete Hāna record or rename West Wailuaiki as Hāna. State the actual historical reference years, rather than implying every gauge has a complete 2015–2025 baseline.
- The owner supplied the Lake Superior currents image again to reject the weak composition. Prioritize a large geographic/data image, a compact title, restrained labels and deliberate spacing. Tiny text inside moving circles and four small competing charts were rejected. The current Maui proposal uses fixed, larger 24-hour readouts and cumulative bars on a shared inch scale. This proposal remains unapproved.

The original ratio (“Rainfall ÷ average”), harsh white background, disappearing values, monthly grow/hold cycles, cumulative-only circles, and the lone Keālia Pond comparison were rejected. These historical approaches must not be mistaken for approved house style. The current composition still requires owner approval.

## Reference evaluation

Checked October 3, 2026:

- [Mapbox cartography skill](https://github.com/mapbox/mapbox-agent-skills/tree/main/skills/mapbox-cartography): useful map hierarchy and background-versus-data guidance. Its app-oriented defaults, palettes, point-of-interest priorities and Mapbox implementation requirements are not a house style for this project.
- [Infographic editorial design skill](https://github.com/dpan538/infographic-editorial-design-skill): useful subject-to-evidence reading order and meaningful grid structure. Its prescribed metadata/eyebrow/page patterns are not adopted wholesale.
- [Axis Maps proportional symbols](https://www.axismaps.com/guide/proportional-symbols): circle area, not radius, carries value. Overlap requires deliberate handling.
- [Datawrapper symbol-map guidance](https://www.datawrapper.de/academy/customizing-your-symbol-map): symbol-size legends explain what readers are seeing.

The Pathfindr skill is original local guidance informed by those references and the owner's observed feedback. No external skill was installed wholesale. Approved and rejected examples should gradually inform it; external provenance is not proof of good output.

## Latest Maui animation corrections

- Owner rejected the reference-like stacked serif title. Use a clear, single-line title above the map; keep the moving date separate and aligned.
- Place measurements read “15.0 inches,” without “in total.” The lower numbers also show cumulative January-to-date rain.
- Show two compact advancing bars per station: 2026 and the available-year average, on the same scale. Do not revert to a tiny average tick or a lower 24-hour column.
- A separate, readable storm amount identifies a station and the 24-hour interval ending at the shared historical clock. Do not describe rolling 24-hour rain as a calendar-day total.
- Ease into and out of the slower events. Inspect motion using the encoded video with actual timestamped radar; synchronizing daily composites mathematically does not solve their visual stillness.

## Maui revision 12 — latest owner direction

- Remove the bottom dashboard and the featured-station panel. No editorial station spotlight. Enlarge the map and give every gauge one local label group.
- Each group contains running 2026 accumulation, running available-year average, and the short-period rain amount that drives the circles. Paired accumulation bars use the same scale.
- The owner explicitly requested data-driven label growth and animated linework. Use one smooth, bounded event signal for local emphasis; do not introduce free-running decorative pulses or fake radar movement. Keep observed totals and dates exact.
- Revision 12 remains a proposal. Its layout, font choice and motion are not an owner-approved house style.

## Maui revision 13 — latest owner corrections

- Full period is January 1–September 30, 2026, confirmed explicitly. Moving dates include the year; remove time-of-day text.
- Make the combined title/date-range much smaller and move upper station groups up. Keep station data readable; the owner specifically requested reduced title prominence.
- Grow each whole station group with its event signal, not only one number. Reserve the largest bounds and supersample transformed text.
- Smooth short-period numbers with a visible data target on their bar; allocate pacing to steep rainfall changes as well as peaks. Keep the runtime at one minute.
- Use four real radar observations per day and disclosed time-centered display smoothing to reduce flicker. Preserve missingness and do not invent trajectories.
- The owner requested ASMR sound design using project assets. Revision 13 includes softened click/tick/scanning/found effects with data-linked stereo cues; sound preference still needs owner audition.

## Maui revision 14 — latest owner direction

- Dim island fill and coast while retaining the existing color scheme. Audit contrast quantitatively, but do not claim mathematics certifies taste.
- Short display name “Kula”; preserve KLFH1 source identity and coordinates. Remove the standalone header unit and place units beside readings.
- Compare centered and top-right dates. Centering in the header is this revision’s proposal, not an approved global rule.
- Remove the secondary target tick and background tracks from the short-period rainfall indicator. Keep one smoothed number/bar.
- Put quieter average numbers with reference-year windows under each group; disclose omitted historical years in the accompanying source notes.
- Audio should consist of sampled sound effects only, with distinct location profiles and filters driven by rainfall. Remove the continuous scanning bed; no music track. Owner audition remains pending.

## Maui revision 15 — latest owner corrections

- Remove audio for now. Export with no audio stream; no soundtrack or audio control.
- Date belongs at the actual map/image center, not the header. Date is the dominant anchor: straight lettering, no glyph bending or displacement.
- Approaching larger circles and echoes must bend around the date, protecting its readability. Do not reverse this relationship.
- Whole date color and modest size react to stronger weather. Use high-contrast warm emphasis at peaks; cap growth.
- Keep resting station rings hollow and quiet so they do not imply rain. Subtle traveling internal ripples begin only with new observed rainfall, with a short eased transition. A retained24h amount alone must not keep activity rippling.
- After deformation/minimum radius, circle area is qualitative emphasis; exact quantities remain in local readouts.

- Additional revision15 direction: active circles may interact subtly where their footprints overlap. Couple the effect to both local rain signals and protect the central date; do not imply observed rainfall between gauges. Brighten the Maui land fill and coastline slightly from revision14, specifically the map itself.

## Owner direction — 2026-10-05: clean Personal Atlas interiors

Personal Atlas maps (all islands, including the premade personal atlas) now omit geographic lettering inside the frame: towns, islands, channels, oceans, depth values, and selected memory/place names. Keep terrain, depth contour lines and numbered memory markers; names belong in the index. Detailed standalone maps retain their labels. The independent depth-value layer must be disabled as well as shared cartographic lettering. The proposed +3pt description enlargement remains an unapproved, rejected experiment: it crowded the index or reduced map hierarchy. Preserve current typography until that layout problem is resolved. Evidence: `output/personal-atlas-clean-2026-10-05/REVIEW.md`.

Owner refinement — 2026-10-05: numbered index circles are the alignment anchors. Each column has one fixed x center; paired rows have identical y centers. Use the heading font's common cap-height center, never the individual place name's ink bounds (accents/descenders caused visible staggering). Keep the digits centered within each circle and all place-name baselines aligned to the row grid.

Owner selection — 2026-10-05: use the premade reference typography for all Personal Atlases: EB Garamond outlined place headings 15.5 SVG units, descriptions 11.5, leading 13.5, fixed 58-unit rows. Topography & Bathymetry at upper left and Mauka to Makai at upper right. Optional family name at bottom left, optional dates at bottom right; neither is required to advance. Keep new example places factual and short, without fictional memories. Existing customer memories remain editable and unchanged. This supersedes the prior hold on typography and the expanded sample-memory approach; it does not approve the rejected +3pt experiment. Owner explicitly requested website publication and refreshed product images. Supplier photo regeneration and release verification remain required.

Owner correction — 2026-10-06: the product previews had too little description text. Maui examples must use the complete premade print descriptions in MauiHighlights, matching the supplied index screenshot (roughly two full lines per location), with no sentence trimming. Keep heading/body typography and fixed circle anchors unchanged. Do not add fictional memories or pad other islands with invented facts. This supersedes the sparse sample-copy selection above.

## Owner direction — 2026-10-13: optional Personal Atlas labels

Restore the previously available geographic labels for Personal Atlas maps. New personal designs start with labels enabled; a visible Show map labels switch offers the clean version. Explicit saved label choices remain intact. Premade Maui social/curated maps retain their existing clean treatment, and standalone maps still omit depth-value labels. Numbered customer place names remain in the index. The owner will make one final label pass before advertising; no ads or final artwork publication are authorized by this review step.

Owner direction — 2026-10-16: Maui Personal Atlas channels use straight horizontal lettering. Remove ocean depth contour strokes and numeric depth labels, retaining colored bathymetry bands. Restore curved Molokaʻi along its southern coast, clear of Pailolo Channel; place ʻAuʻau below Kāʻanapali; remove Kanahena and center ʻAlalākeiki in the channel; add Haleakalā Summit. Scope excludes standalone and premade editions. Private editor revision first, with final label review still pending. Evidence: output/maui-atlas-labels-2026-10-16/review.json.

Owner follow-up — 2026-10-16: current Maui Personal Atlas is good enough except the Haleakalā Summit label's starting edge. Align the leading ink edge to the verified summit longitude rather than centering the name under the summit. Keep 24 SVG units of vertical clearance below the point to avoid the numbered marker; preserve all other layout choices.
