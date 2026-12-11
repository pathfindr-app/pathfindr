# Pathfindr visual workflow — proposed for owner review

This is a working process, not an approved brand style. Current map requirements remain in `prints/CARTOGRAPHIC_LABELING.md`, `prints/MAP_REVIEW_CHECKLIST.md`, `prints/ARTWORK_PRESENTATION_GATE.md`, and `prints/CARTOGRAPHIC_STYLE.md`.

## Start each piece with its own brief

Record audience, question, geography, time span, medium, viewing size, source data, and the one fact a viewer should understand first. Link two references: one Pathfindr example for continuity and one outside example for a specific compositional or data-design lesson. Describe the lesson in plain words. Do not copy a reference's typography or ornaments by default.

## Develop the composition

1. Sketch two distinct layouts before polishing. Compare their reading order at actual phone size or print viewing size.
2. Assign one visual meaning to each color, size, and motion behavior. Choose familiar units and label the measurement directly.
3. Select type intentionally. Test real names, diacritics, numbers, and the longest label; never accept DejaVu Sans or an unexamined plotting default.
4. Verify geography and labels against named sources. Inspect complete labels against contours, symbols, and frame edges.
5. For animation, inspect an encoded clip at normal playback speed. Date, marks, readouts, and supporting charts must share the same clock.

## Decide and remember

Save the full export, a native phone view, reference comparison, measurements, rejected alternative, and the specific reason for accepting or rejecting the piece beside its editable source. Mark one of: **rejected**, **working study**, **proposed for owner review**, or **owner approved**. Only an explicit owner decision creates an approved example. Catalog and campaign publication have their separate release gates.

## Current reference shelf

| Piece | Current status | What to carry forward | What not to inherit |
| --- | --- | --- | --- |
| Maui Personal Atlas | Product artwork awaiting first-drop approval | Geography-led hierarchy, restrained palette, readable print composition | Do not assume its palette or ornaments fit weather data or music |
| Grateful Dead atlas v9 | Local study proposed for owner review | Existing Personal Atlas reading order and two-column records; compare `output/grateful-dead-atlas/reference-comparison-v9.png` | Not an approved edition or rights-cleared product |
| Maui rainfall 2026 | Provisional direction, earlier layouts rejected | One shared clock, measured inches, station readouts and a large map | Rejected ratios, tiny charts, floating title, generic filler |
| Lake Superior currents reference supplied by owner | External composition reference | Large geographic image, compact title, deliberate spacing | Do not imply its data encoding or geography can be copied |

## Skill shortlist

- [Mapbox cartography skill](https://github.com/mapbox/mapbox-agent-skills/tree/main/skills/mapbox-cartography): useful for visual hierarchy, map type and basemap restraint. It is a candidate reference, not an installed house style.
- [Datawrapper Academy](https://www.datawrapper.de/academy/): primary guidance for chart and thematic map choices, legends, color and accessibility. It is a learning source rather than a Codex skill.
- [Axis Maps guide](https://www.axismaps.com/guide): primary cartographic teaching on proportional symbols and map design. It is a learning source rather than a Codex skill.
- Local `pathfindr-cartography` skill: already installed, based on owner feedback. Revise after approved and rejected examples accumulate.

The Taste UI skill is excluded from cartographic work by owner preference.
