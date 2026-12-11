# Shared Atlas layouts and solid canvas edges

The Personal Atlas is the map-label source for both catalog editions. All nine islands, including Ibiza, use its cartographic lettering, reviewed transforms and label data. The standalone retains its taller frame; a uniform geographic transform carries the label layer into that frame. Titles, ornaments and family-name footers have consistent placement. Legacy standalone layouts no longer override the Atlas. Legacy custom maps with markers and no memory index retain their direct-label behavior.

The newest Maui Atlas review, 2026-09-14T02-22-06-890Z-maui-atlas-593b70, is implemented. The five edited label groups retain the exact exported glyph paths, with world-transform differences below 0.00005 SVG units from saved serialization. The Oneloa badge uses the saved geographic anchor instead of an unstable automatic collision choice. Earlier Atlas submissions are superseded by this final submission. Separate standalone submissions are superseded by the owner's explicit request to use Atlas placements; they are not recorded as implemented.

The editor defaults cartographic edits to both editions of the island. Cloud drafts and immutable submissions remain separate. Saving a review does not directly publish customer artwork. Implemented review metadata lets the editor recognize the applied Atlas submission.

Canvas fronts retain their complete aspect ratio. Side faces contain no image URL and use the palette paper color, including the enlarged preview. The shared canvas specification also supplies the export color. Production artwork adds 2-inch solid margins around the original 300-DPI front, with ImageWrap instead of MirrorWrap. This follows the standard 38 mm canvas description in https://www.prodigi.com/faq/canvases/ . Physical supplier templates and samples must be checked before enabling canvas orders. Existing canvas-order gating remains off.

Validation:

- 66 renderer, review, trip, commerce and canvas tests passed. Canvas tests compare every front pixel before and after adding wrap margins at all three sizes and verify edge pixels. All thirteen renderer palettes use their paper tone for the wrap.
- Shared-layer contracts compare both editions across all nine islands and all three sizes, including exact lettering hashes and projected geographic anchors.
- All eighteen catalog images loaded in-browser at 1440x1000 and 390x844 without horizontal overflow. All standalone images were visually inspected as a contact sheet. Niʻihau's channel position was adjusted in the shared layout to fit both frames.
- Maui and Ibiza editors checked in both editions on desktop and mobile. Cartographic elements default to location scope. Computed editor fonts, overflow and shared SVG layers checked.
- Desktop Maui and mobile Ibiza canvas builders verified front dimensions, solid pseudo-element backgrounds and absence of side image sources. Enlarged previews verified at both sizes. Palette switching, trip navigation and memory editing/review/save exercised on a separate canvas demo draft.
- Canonical pipeline rebuilt all 18 products, homepage variants and all four Maui campaign cards. Artwork manifest contains 103 verified files.
- Release staged from all 433 freshly verified current-production source files, preserving 155 non-shop public files. Root homepage changes are limited to canonical map image sources. Production baseline is dpl_D17ZgncTxUuEXriyfas3wLewJMrV.

Deployment status: LIVE at https://www.pathfindr.world . Candidate dpl_GnRoSQ5SGY2AvWmnC5sU7FzhZwiX (https://pathfindralpha-oplhtrt1n-pathfindr-apps-projects.vercel.app) passed the required authenticated release check before promotion. The complete release check passed again against the live domain after promotion, including all sixteen live homepage image byte hashes, shared renderer/canvas source hashes, public/private routes and print API availability. Game entry HTML and engine/lobby.js retain their previous production SHA-1 hashes. Six additional artwork/campaign/homepage tests passed, for 72 tests total. All nine selectable builder palette colors were checked in-browser with no canvas side image source.
