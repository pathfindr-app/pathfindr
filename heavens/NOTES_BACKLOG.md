# Map of the Heavens — Priority Backlog & Design Guardrails

## Priority Notes (Owner Confirmed 2026-12-14)
1. **[HIGH PRIORITY — Wave 2] Expand Constellation Engravings from 72 → All 85 Stellarium Illustrations (88 IAU Constellations):**
   - Milestone 1 starts with the existing 72 Maui-night constellations in `output/celestial-heavens/data/constellation_sphere_vectors.json` to nail visual, shader, bloom, and astronomical parity first.
   - All 85 Stellarium Modern illustrations are already cached in `output/celestial-heavens/data/constellation_art/`.
   - Next wave priority: run the spherical extraction pipeline across all 85 illustrations (no Maui altitude filter) and re-pack `heavens/data/constellations.bin` so Southern Hemisphere & northern winter/summer skies are 100% complete globally.
2. **[CORE ENGINE — Milestone 1+] Multi-Target Isolation / Highlight & Dimming WITH Continuous Motion:**
   - First-class multi-selection (`createFocusController` + GPU `uFocusTex` per-entity smoothly damped weights) so users can select one OR multiple constellations, planets, Moon, Milky Way, or Great Circles, smoothly dimming everything else while preserving full 60fps sky rotation/time scrubbing.
3. **[CORE ENGINE — Milestone 1+] Authentic 3D Relief Mode (`Zenith` + `3/4 Gold-Foil Macro Tilt`):**
   - Support both top-down Zenith Plate with interactive raking light AND smooth 3/4 oblique relief camera matching `render_drip_gold_macro.png`.
4. **[STRICT DESIGN GUARDRAIL] Zero Social/Share Features Yet; Ultra-Intentional Anti-AI-Slop UI:**
   - Do NOT add share cards, lock-screen exports, email popups, monetization modals, or generic AI-dashboard sidebars yet.
   - Milestone 1 exposes only whisper-quiet studio verification controls (preset switch, zenith vs 3/4 relief view, live motion scrub, multi-select isolation). Full product UI/UX will be crafted slowly and intentionally with the owner after visual & engine mastery is proven.

## Wave 2 Polish Notes from QA Tier 3 Sign-Off (Non-Blocking)
- `foil-ink.glsl.js:386`: Update `normal / max(colScale, 1e-5)` to `normal / max(colScale * colScale, vec3(1e-5))` for exact `R * S^-1 * n` inverse-transpose bevel normal steepening.
- `app.js:443, 463`: Derive portrait mobile `metersPerPx` from actual ortho frustum height (`(top - bottom) / rect.height`) for exact 1:1 finger-tracking pan.
- `bloom.js:5`: Update header comment from `samples: 0` to `samples: 4` WebGL2 MSAA.
- Subset `EBGaramond*.ttf` to WOFF2 (Latin + U+02BB ʻokina + kahakō + astro symbols) to cut font payload from 785 KB gz to ~75 KB.
- Add `(below horizon)` chip note for isolated constellations as well as planets/Moon.

## Owner Product, Gating & Print-IP Directives (Logged 2026-12-15 23:35 HST)
Full spec logged in `output/launch-command/OWNER_DIRECTIVE_FREE_TIER_AND_PRINT_IP.md` (synced to `LAUNCH_SPEC.json` & `SUPPLIER_AND_FULFILLMENT_PLAYBOOK.md`):
1. **Free Tier = 1 Active Birthday Only (Server-Enforced):** Lock free accounts to a single natal birthday at the account/Supabase level so users cannot generate charts/art for friends for free (never hint at clearing history). Arbitrary/multi-birthday lookup belongs strictly to paid tiers (`Full Folio` / `Daily Oracle`).
2. **Free Tier = Strong Upsell Ads & Hard Theme/Feature Gates:** Push aggressive upgrade prompts/ads on Free/Basic tier and hard-gate alternate themes/plate finishes behind upgrade walls.
3. **Free Accounts Can Directly Order Physical Natal Prints:** Keep physical print checkout for the user's own natal chart completely unblocked on Free tier. Do NOT block paying customers ordering multiple dates.
4. **HARD IP RULE — Zero Full-Res Digital Downloads (All Tiers):** Remove `#btn-print-download-png` (`downloadCleanPrintPng`), `#btn-print-execute` (`window.print()`), and `clean_png_export` from `heavens/index.html`, `heavens/src/app.js`, and `heavens/src/ui/entitlements.js`. No user tier may ever receive full print-resolution digital files.
5. **Server-Side >= 300 DPI (300–600 DPI / Vector-Sharp) Supplier Print Masters:** Current checkout (`commerce.cjs:500`) uploads a `2000×2500 px` client WebGL capture (`104–250 DPI` across `8×10"`–`18×24"` SKUs). Replace with server-side deterministic rendering at `>= 300 DPI` (vector-sharp, supplier/substrate-specific print area + bleed for Prodigi, Printify `4500×5400`, and QPMN Tarot + foil mask).
