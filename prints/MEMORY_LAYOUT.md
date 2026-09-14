# Personal atlas — recollections layout

The current Maui mockup uses fictional personal memories and placeholder visit dates, June 12–21, 2026. These are sample copy, not actual visitor testimony.

## Reference direction

- Philips’ Popular Atlas of the World (1887), tabular matter alongside the maps: https://www.zvab.com/Philips-Popular-Atlas-World-Series-Maps/31594082075/bd
- Andrees Handatlas (1887–1890), compact alphabetical index opposite the plates: https://atlassen.net/atlassen/velhagen/andha02/andha02p.html
- Kalama’s 1837 Hawaiian map, Lahainaluna: https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~192~10176:Na-Mokupuni-O-Hawaii-Nei-

The design borrows narrow gutters, fine rules and compact serif composition, rather than copying any historical wording.

## Current composition rules

- Two columns, five memories each, matching map numbers 1–10.
- Outer edges align with the map at x66 and x834 in the 900-unit poster.
- Text begins at x90 and x492; each prose column has 342 units of usable width.
- Shared row rhythm; small-cap place heading, one continuous roman paragraph combining the factual description and personal memory.
- EB Garamond prose uses actual glyph advance widths, 10.25-unit type and 12.5-unit leading.
- All lines use natural word spacing and a shared left edge; no artificial justification or italic change.
- Descriptions and memories are separate exportable fields; factual descriptions are capped at 220 characters. Custom memories allow 240 characters. Both share three printed lines for 9–10 entries, or four lines for up to eight entries. The editor and checkout reject overflow at the fixed font size. A short entry is allowed; fullness is encouraged, not forced.
- `visitDates` is a normalized, exportable design field (32 characters), currently displaying a mock date range.
- Saved customer entries are never automatically replaced with updated demo copy. AI fact proposals always preserve memory wording and require application by the customer. AI cannot expand personal experiences. Optional spelling review only flags words; customers decide which edits to make.

The editor shows glyph-measured line usage and a density guide. The 50 fictional customer examples for the six visitor islands fill 81–98% of available prose width and all available lines. Restricted-island examples retain factual access-aware wording. The shared place-fact library stores public descriptions and source URLs, not personal memories. See `AI_ASSISTANCE.md` for configuration and cost controls.
