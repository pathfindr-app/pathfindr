# Map studio UI release — September 9, 2026

Production: https://www.pathfindr.world
Deployment: dpl_C6N4c1BDpd546cz2pA8e8Y2fyxuS
Candidate: https://pathfindralpha-kpcsgu3pg-pathfindr-apps-projects.vercel.app

The print builder now uses a restrained cartographic visual system: ivory paper, forest ink, fine survey lines, clearer type hierarchy, readable form controls, and a full-print preview on desktop. Entry descriptions expand to fit their text, alternative wording is collapsed under Other descriptions, and the primary action comes first in both visual and keyboard order. Copy is shorter, palette controls are more compact, and entry editing, sorting, dates, print options and review share the same styling.

Changes are scoped to body.print-workspace through prints/map-studio.css, with small presentation changes in builder.html and atlas-interview.js. The release staging script includes the new stylesheet. No AI, ordering or fulfillment behavior changed.

Validation:
- 40 interview, AI and proofreading tests passed; atlas-interview.js syntax check passed.
- Desktop browser inspection at 1280 × 720; exercised description switching, entry preview, saving and opening map customization.
- Responsive CSS reviewed; no separate narrow-viewport browser test performed.
- Current production baseline was refreshed and all 242 source files verified before focused staging; alias remained unchanged before promotion.
- check-prints-release.cjs passed against the candidate and www.pathfindr.world after promotion.
- Public-content comparison passed for homepage, game entry points, builder, renderer and updated assets on candidate and production.
- Checkout remains disabled (503), and private server paths remain inaccessible.

Stage: /tmp/pathfindr-studio-release-20260909. Existing production game and homepage were preserved; unrelated workspace changes were excluded.
