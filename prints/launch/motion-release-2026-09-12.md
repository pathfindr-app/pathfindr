# Shop motion release

Production: https://www.pathfindr.world/prints/
Deployment: dpl_4kK1Zwhtmrc4dN2cD4WqUZWV5o6U
Candidate: https://pathfindralpha-6qkj1zuar-pathfindr-apps-projects.vercel.app
Verified baseline: dpl_3Ab6fYnryPCJWVpoo3rNwfJh5pKH (370 source files).

Changed builder.html, maui-builder.js and atlas-interview.js; added shop-motion.js and shop-motion.css. These use native CSS/Web Animations without new dependencies or subscriptions. Effects: directional step/entry reveals, decoded palette crossfades that keep the previous bitmap visible, saved-memory check/highlight, modal and details fades, and research completion reveal. Typing does not trigger transition effects. Research completion preserves a focused description's caret. Reduced motion skips JS effects and disables CSS transitions; switching reduced motion on finishes in-flight effects.

Validation: 21 automated tests passed, including rapid palette replacement cleanup and reduced-motion behavior. Browser checked all nine islands, both atlas/map editions, and digital/print/framed selections at 390px mobile and 1280px desktop. Checks covered trip/back navigation, palette changes, memory preservation and save confirmation, computed modal styles, readable final proof and horizontal overflow. Dialog close and Escape restored focus to the preview opener. Live mobile Ibiza verified the deployed script, palette/panel/modal behavior, one final preview image and no console errors.

Candidate release checks passed via authenticated Vercel requests before promotion. Normal public release checks passed after promotion, including storefront, builder, required print APIs, private source exclusions, Ibiza and game routes. Hash checks against live production verified the changed motion scripts/CSS and game entry/runtime files. All 156 non-print public files were preserved byte-for-byte in staging. Current server functions, payment configuration and artwork renderer were retained. No real orders or customer emails were created.

Evidence: /tmp/pathfindr-motion-final-tests.log, /tmp/pathfindr-motion-candidate-check.log, /tmp/pathfindr-motion-live-check.log. Source snapshot and isolated release: /tmp/pathfindr-motion-baseline and /tmp/pathfindr-motion-release. This report is private and is not deployed.
