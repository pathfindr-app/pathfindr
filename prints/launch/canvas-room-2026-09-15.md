# Canvas room preview

Canvas previews now open in the existing furnished room. The artificial repeating texture was removed from both the product preview and enlarged artwork. The closer view scales the entire room by 2.4, preserving the artwork-to-furniture relationship. Three sizes use exact relative widths of 8:12:18, based on the existing approximately 84-inch sofa reference. This is a room-scale comparison, not physical inches on a screen.

The shared builder has an adjacent size selector that synchronizes the selected print size, detail buttons, caption and render. It remains accessible in the compact mobile product preview and hides with the collapsed preview. Both editions across all nine islands inherit these changes. Full canonical artwork stays on the front; sides remain the palette paper color with 38 mm depth.

Validation:
- Browser desktop Maui Personal Atlas: all three sizes, full and closer room, enlarged artwork, trip navigation, sample memory editing and saving.
- Browser mobile Ibiza Island Map: size selection, closer view, no horizontal overflow, visible size control.
- Desktop measured widths at scene width 883px: 55.1875px, 82.7812px, 124.172px for 8, 12, 18-inch fronts. CSS rounding only.
- Grid backgrounds are none on normal and enlarged artwork.
- Canvas artwork and shared layout tests: four passing tests, covering front preservation and all nine islands, both editions and three sizes.
- Canonical artwork manifest: 18 products, 103 files verified. Remote editor sync: three existing reviews, no new handoffs.
- Current production baseline: dpl_GnRoSQ5SGY2AvWmnC5sU7FzhZwiX. All 436 source hashes verified. Staging retained 155 non-shop public files; homepage, game entry and lobby script byte-identical.

Candidate: https://pathfindralpha-l84rodp9f-pathfindr-apps-projects.vercel.app
Release status: deployed to https://www.pathfindr.world as dpl_BNuAA5MXhfu59EubJZPSNX837wJ9. Required candidate and production checks passed. Live homepage, game entry and lobby script are byte-identical to the verified baseline. Live browser confirmed the furnished background, loaded canonical canvas front, no grid, and solid sides. Canvas ordering remains disabled.
