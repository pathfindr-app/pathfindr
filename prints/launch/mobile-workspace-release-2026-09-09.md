# Mobile print workspace

Candidate: https://pathfindralpha-ksp6hmwo6-pathfindr-apps-projects.vercel.app
Deployment: dpl_3hUuK2FPjZd8Hov71NoGwXi8jHSR
Stage: /tmp/pathfindr-mobile-release-20260909

The mobile artwork now precedes the editor in both DOM and visual order and stays sticky while controls scroll. Its bounded height uses about one third of the viewport. Compact four-column palette choices keep colors and artwork near each other. Hide map / Show map collapses the preview to a 52px toolbar; full-size preview remains available. Fields retain 16px text and controls retain touch-sized targets. Visual viewport handling reduces the preview when a software keyboard consumes screen space. Desktop keeps the original editor-left/artwork-right arrangement and hides mobile-only controls.

Addressed the old data-step=1 mobile selector that overrode preview sizing and hid the toolbar. Styling remains scoped to the print workspace. Added mobile-studio.js to the public staging list.

Validation: screenshots inspected at 390×844 and 360×740. Browser tested palette switching (Rosewood reflected in caption), hide/show (52px collapsed height, correct aria-expanded), full-size dialog open/close, and direct responsive transition to 1280×900 desktop. No horizontal overflow at 360 or 1280. Desktop preview at x=480, editor at x=0; mobile toggle hidden. Temporary viewport override reset. Script syntax passed. Physical iOS/Android keyboards were not tested.

Freshly verified 243-file production baseline used for a focused overlay of map-studio.css, mobile-studio.js and the builder script include. Game, homepage, renderer and payment state preserved. Ordering remains disabled.
