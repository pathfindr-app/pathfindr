# Production release requirements

## Cartographic artwork and labeling — required for every map

- **Fail closed on visual quality.** Before presenting any new or revised map or print artwork as a proposed result, apply `prints/ARTWORK_PRESENTATION_GATE.md` and record its measurements, reference comparison, rejected alternatives, and pass/fail decision beside the source. A render, correct data, a checklist full of self-declared PASS entries, or a sentence saying it was inspected does not satisfy this gate. If any hard criterion fails, revise the artifact or report the specific blocker without showing it as a finished proposal.
- Read `prints/CARTOGRAPHIC_LABELING.md` before creating or changing any map artwork, whether it is a social post, product, campaign image, game map, or print. Its source, typography, placement, frame, and visual QA gates are mandatory.
- Complete `prints/MAP_REVIEW_CHECKLIST.md` for each proposed map. Save the evidence and unresolved items alongside the source. A failed presentation gate means revise or withhold the artwork; do not substitute a claim that the render succeeded. User approval is required before a social draft becomes a catalog edition.
- Read `prints/CARTOGRAPHIC_STYLE.md` for current owner feedback and the Pathfindr cartography skill. Do not use `design-taste-frontend` for maps. Review comprehension and animation behavior, not only correct coordinates and collision-free labels.
- Never rely on Matplotlib's default font or use DejaVu Sans for finished Pathfindr artwork. Do not put an unrequested engagement prompt or marketing call to action on a map face.
- Do not release a map with hand-guessed geographic label coordinates. Verify names and anchors against a named source, then inspect every label at full resolution and mobile viewing size.
- Before showing any finished visual, inspect it with the question: "Does this look generic, awkward, or like AI slop?" Reject and rework it if the answer is yes. A valid render, correct data, or on-land label anchor is not visual approval.
- Do not invent a series name, brand rubric, subtitle, explanatory footer, or on-artwork copy when the user asked for a map. Every word must have a clear purpose and be approved by visual review; omit filler.

## Mandatory Anti-AI-Slop Web, Editorial & Copy Laws (Zero Exceptions — All Pathfindr Pages & Surfaces)

Every agent designing, writing, or editing ANY Pathfindr web page, landing page, showcase, promo surface, or copy **MUST** obey these hard rules without exception:

1. **ZERO AI Typographic Clichés & ZERO Italic Emphasis Slop:**
   - **BANNED:** Splitting headlines with italic emphasis (`The Sky, <em>Unveiled.</em>`, `Ten distinct worlds. <em>All included.</em>`).
   - **BANNED:** Italicized subtitle blurbs, italicized captions underneath headlines/counters, and italicized comparative or qualitative emphasis words anywhere in marketing/web copy.
   - **BANNED:** Muddy brownish-green / mustardy backgrounds (`#12110e` + dull olive-brown tints). Always build from Pathfindr's real artwork, deep midnight celestial cosmos, and actual live product captures.
2. **ZERO AI Copy Patterns:**
   - **BANNED:** `"Not X — Y"` / `"shouldn't feel like cryptic jargon or copy-paste AI text"` / `"It's not just X, it's Y"` constructions.
   - **BANNED:** `"If [this], then [that]"` conditional fluff. Write direct, grounded, human, declarative sentences.
   - **BANNED:** Em-dash chains and corporate/SaaS AI filler (`"designed to inspire genuine wonder"`, `"seamlessly"`, `"unlock the power of"`, `"elevate your"`, `"reimagined"`).
   - **BANNED:** Extra robotic micro-captions and metadata clutter under images/videos (`"Layer 01 · Full Figures"`, `"Rose Amethyst · 60° Sextile & Horizon Profile"`, `"Live Celestial Compass · Sweeping Real J2000 Constellations"`). Let the artwork speak; every visible word must earn its place.
3. **ZERO SaaS Scrolling Templates & ZERO Boxes / Containers:**
   - **BANNED:** Generic SaaS page skeletons (sticky topbar → split hero → 4-column feature grid → alternating 2-column sections → centered closing CTA).
   - **BANNED:** Cards, bordered boxes, rounded rectangles, pill badges (`border-radius: 999px`), and decorative random divider lines.
   - **MANDATORY:** Draw directly from Pathfindr's actual product design language (full-bleed real sky artwork, rotating celestial geometry, engraved Natal Wheel, live interactive controls, bold magazine/art-book editorial pacing, dramatic scale contrast, and real product screenshots/videos showing every flagship feature: Natal Wheel, Daily Readings, Detailed Daily Readings, Birth Name/Date/Location entry & Multiple Birth Charts, Live Sky & Compass, Veils, Themes, Leda Guided Tours, and Physical Foil/Print Craft).
4. **Theme Ordering Rule:**
   - Whenever displaying Pathfindr themes, place the cosmic nebula themes (`Cosmic Rose`, `Cosmic Emerald`) **at the very end** of the list — lead with the classic astronomical/archival/mineral themes first.
   - Never call themes `"engraved plates"` in user-facing copy — simply refer to them as **themes** (`all 10 themes, more coming soon`).
5. **Mandatory 3-Level × 3-Agent Blind-Context QA Gate on Flagship Web/Editorial Surfaces:**
   - Every major web/editorial page MUST pass **3 sequential levels of 3 independent blind-context QA subagents** (Level 1 → fix → Level 2 → fix → Level 3 final PASS/VETO) inspecting both raw source AND rendered desktop + mobile screenshots directly before presentation or deploy.

## Print-shop changes apply across the catalog

- Implement shared interaction and visual changes across every applicable island, edition, and format, including catalog extensions such as Ibiza. Do not validate only Maui.
- Verify affected flows in the browser on desktop and mobile, including computed styles, trip navigation, and memory editing when applicable. Confirm the tested scope in the handoff.
- Distinguish local implementation from a deployed production change in every handoff.

The Vercel project `pathfindralpha` serves BOTH the game and the live print shop at `/prints`. A game-only deployment previously removed the shop and caused a production 404.

- Every deployment to this project must retain the storefront, builder, public print assets, and `/api/prints`, `/api/print-places`, `/api/print-webhook` functions.
- Do not roll production back to a historical print-release baseline. Inspect the current production deployment and preserve newer game files. `scripts/stage-prints-release.cjs` can overlay the shop only after `prints/launch/production-baseline.json` has been refreshed against current production and all file hashes verified.
- Keep `prints/server`, environment files, credentials, and `prints/launch` out of the public output. Server modules may be bundled into functions.
- Run `node scripts/check-prints-release.cjs DEPLOYMENT_ORIGIN` before promotion where preview access allows and again against `https://www.pathfindr.world` after deployment. Check the game entry points too.
- Do not enable live print payments merely to pass a release check. On 2026-10-16 the owner explicitly authorized Maui paper/framed payments with mandatory email quality approval before supplier submission, accepting the remaining physical-sample risk. That limited checkout is live; preserve it in later releases and use `--live-review-checkout` for the release check. Digital-only, canvas, and the hand-stamped premade edition remain closed. Evidence: `output/checkout-launch-2026-10-16/`. Never remove the live physical-order review hold.

## Product artwork consistency

- Product faces must come directly from `prints/render.js` with `PrintRenderer.productDesign` and the registered edition data. Use `scripts/lib/print-artwork.cjs` for offline exports. Do not send the map face through image generation, retouch its text separately, or use generated map geography in ads.
- Room backgrounds may be generated separately. Place the canonical artwork intact in a native product composition; preserve its aspect ratio, labels, coordinates, palette, and customer text.
- After renderer, lettering, edition, or sample changes, run `node scripts/build-print-assets.cjs` and `node scripts/check-print-assets.cjs`. This rebuilds all current catalog previews and the Maui campaign, records source/output hashes, and changes browser image versions.
- Treat older standalone exports and generated mockups as historical drafts until rebuilt and recorded by the current pipeline. Campaign publication and production staging require a passing artwork check.

## Homepage artwork and saved editor reviews

- The root homepage is also a print-product surface. Its map cards must use the versioned canonical images generated from `prints/home-gallery.json`, preserving each card's linked island, edition and palette. Do not preserve stale root gallery images merely because they sit outside `/prints`.
- `scripts/lib/home-gallery.cjs` updates only the current production homepage's map image sources during staging. Preserve its other content and all game files. Never replace the homepage with an unrelated local game index.
- New or modified files in `output/print-reviews/*/review.json` must be reconciled before artwork generation or release. `prints/launch/review-decisions.json` records their hashes and disposition; historical records are not a claim that every old draft was implemented. Do not automatically acknowledge new reviews just to pass the gate.
- Verify saved edits against the exported preview, apply them to the shared renderer or registered edition data with their intended scope, and update implemented-review metadata. Rebuild the full artwork pipeline afterward.
- Run `scripts/check-prints-release.cjs` before and after promotion. It checks the live homepage's image references, content versions and all map image bytes, in addition to the shop and game checks.

## Remote editor releases

- The private editor is `/prints/review`, with owner-verified saves through `/api/print-editor` and private Supabase storage. Never reuse `/api/print-review`, which controls paid-order approvals.
- Before artwork generation or a full shop release, run `node scripts/sync-print-editor.cjs` to pull remote submissions into the existing review gate. The private sync credential stays in `prints/launch/.editor-sync-key`, outside Git and public output.
- An editor-infrastructure-only release may preserve unresolved reviews without publishing them. Use `scripts/stage-print-editor-release.cjs` with a freshly verified production baseline and `scripts/check-prints-release.cjs ORIGIN --editor-only`. This path must prove every existing non-editor file remains byte-identical. It does not acknowledge pending layout reviews or waive the artwork-release gate.
- Preserve separate cloud drafts and immutable submitted reviews. Changes saved in the editor are not automatically applied to customer products.

## Supplier previews and fulfillment contracts

- Physical product previews must show the customer's canonical artwork on the selected product, never only a flat map or an unrelated sample. `prints/product-preview.js` composes Prodigi frame photography at the verified 20 mm profile, and projects canvas fronts with 38 mm solid palette-colored sides. Keep geometry in physical units, preserve the complete artwork on the front, and use no generated map faces or fabric grids. Materials & dimensions is supplementary. Verify actual product appearance, not only labels or successful image loading.
- `prints/supplier-media.json` binds supplier photographs to exact canonical artwork, input image hashes, product SKUs, and verified product specifications. `scripts/lib/supplier-media.cjs` rejects stale assets. Regenerate affected photographs in Prodigi when artwork or product specifications change; do not update hashes to acknowledge a stale photograph.
- Fulfillment uses `prints/server/supplier-catalog.cjs` and `supplier-products.cjs` for the exact SKU, destination, attributes and print area. The 12x16 black/white frame print areas differ from nominal artwork dimensions. Fit artwork without stretching.
- The API canvas ImageWrap input includes 600 px per side at 300 DPI. The dashboard mockup editor currently uses a different input area (450 px per side for the verified 18x24 sample). Keep these files separate. Never substitute a dashboard input for the API fulfillment export.
- Canvas stays preview-only until a physical sample passes inspection. Sandbox processing is not physical sample verification.
- The current campaign is published at `/prints/campaigns/maui-memories/`. The staging script copies only its current files, and the release check verifies supplier images and campaign bytes along with the homepage, shop and game.

## Autonomous execution & browser/API tooling

- **Execute operational tasks directly; do not ask the user to manually click through web UIs, upload files, or enter billing details** when you have the user's explicit authorization and tools to do it yourself.
- **Prefer direct APIs first** (Prodigi v4 API, Supabase Storage, Privacy API) instead of browser file-upload flows whenever an API exists.
- **Use Chrome DevTools MCP (`chrome-devtools`) with the installed Google Chrome app** rather than the sandboxed built-in browser whenever browser UI actions (such as Prodigi dashboard/billing edits) are required.
- **Google Colab G4 GPU & Blender 4.5 LTS Standard:** All Colab 3D relief/Cycles renders on `pathfindr.game@gmail.com` MUST target the **G4 GPU** (`NVIDIA RTX PRO 6000 Blackwell`, 96 GB VRAM, `"gpuType": "G4"`) with **Blender 4.5.17 LTS** (`https://download.blender.org/release/Blender4.5/blender-4.5.17-linux-x64.tar.xz`) for native Blackwell `sm_120` OptiX RT-core rendering (~5x faster than L4, ~12x faster than T4). Fall back to **L4** only if G4 capacity is unavailable; never run Cycles on T4, A100, or H100.
- **Unified Single-GPU Colab Render Queue & Exclusive Lease (Mandatory — Zero Session-Limit Collisions):**
  - Strictly **`MAX_CONCURRENT_COLAB_GPUS = 1`** across ALL conversations (Hawaii, Ski Lodges, National Parks, DRAFT & MASTER).
  - **NEVER** connect to a Colab GPU runtime, click `Run all`, or launch a new Colab GPU tab without first running `python3 scripts/colab_queue.py acquire --edition <edition_id> --cid "$ANTIGRAVITY_CONVERSATION_ID" --notebook-url <url> --gpu G4` and receiving exit code `0` (`GRANTED`).
  - If `acquire` returns exit code `2` (`DENIED`), DO NOT touch Chrome/Colab or terminate another agent's live runtime. Register your job with `python3 scripts/colab_queue.py enqueue --edition <edition_id> --cid "$ANTIGRAVITY_CONVERSATION_ID" --notebook-url <url> --title "<title>"` and wait for the Render Queue Coordinator to wake you when the GPU slot is free.
  - **Mandatory Disconnect-Before-Release:** Immediately after your render completes (or if you pause/fail), execute **`Runtime -> Disconnect and delete runtime`** in Colab so zero zombie GPU sessions linger, then run `python3 scripts/colab_queue.py release --edition <edition_id> --outcome <draft_qa_passed|master_done|paused_oauth|failed> --runtime-disconnected true` so the next queued job launches cleanly.
- **New Owner Handoff Workflow — Self-Contained `.blend` Files to Google Drive (`Blender_Studio/`):**
  - Going forward, the owner finishes maps directly in **Blender** on their dedicated laptop (setting final relief height/exaggeration, lighting, color correction, and optional clouds using the `Pathfindr Relief Studio` add-on).
  - **Agent Role (Prep → Verify Geometry/Registration → Export `.blend` → Upload to Drive):** Focus agent work on acquiring/cleaning the vintage scan, verifying geospatial DEM registration (`detJ > 0`, `folded = 0`, clean coastline/neatline fit), locking 1px 3D legend swatches/insets, and exporting a self-contained **`.blend` file** via `output/vintage-relief-blends/_venv/bin/python scripts/build_vintage_relief_blend.py --editions <edition_id>` (packed texture + live Geometry Nodes relief rig + `Carto_3D_Cards` + lighting rig).
  - **Do NOT loop endlessly on Colab Cycles passes** tweaking subjective relief exaggeration, sun warmth/exposure, clouds, or color grading — hand off the verified `.blend` file to `MyDrive/Pathfindr_Relief_Studio/Blender_Studio/` (Drive folder ID `167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`, `https://drive.google.com/drive/folders/167DFhubVrzoN6_EmT2XCH9fVeBvtG9Dr`) and send the owner the clickable Google Drive link for final manual cleanup, fine-tuning, and color correction in Blender.
- **Always send clickable browser-viewable links for renders (NEVER raw/unclickable local file paths alone):** Whenever presenting, summarizing, or linking rendered maps/previews to the owner, ALWAYS include direct clickable web URLs — specifically **Google Drive preview links (`https://drive.google.com/file/d/<file_id>/view`)** and/or the live local review gallery (**`http://127.0.0.1:8788/`**, served via `scripts/serve_render_gallery.py`). Never give the owner unclickable raw paths or filenames without clickable `https://` or `http://` links.
- **Google Drive / OAuth "Allow" Escalation via Hermes:** Whenever a Colab or Chrome flow hits a Google Drive permission / OAuth "Allow" or sign-in consent dialog that an agent cannot click due to restrictions, immediately alert the user via Hermes (`/Users/bradleyarakaki/.local/bin/hermes send --to telegram "Action needed: please click Allow for Google Drive / OAuth in Chrome (<notebook/page>)"`), keep the Chrome tab focused, and wait with `wait_for` so the run resumes automatically once approved.
- Always confirm exact order details (items, destination, shipping tier, total) before submitting a real-money order unless the user has already explicitly confirmed them.

## Adversarial 3-Tier QA & Anti-Bullshit Oversight Protocol (Mandatory on Complex / Visual / Multi-Agent Tasks)

Assume the owner is watching every line of code, every tool call, and every rendered pixel like a hawk. Never claim something works without inspecting the actual output files/pixels/exit codes. Never show a failed or half-baked render as a deliverable.

On any complex multi-step, cartographic, or multi-agent build, enforce a **3-tier adversarial QA oversight chain** where agents actively message each other, challenge each other's work, and hold veto power before any deliverable is handed to the owner:

1. **QA Tier 1 — Prompt & Delivery Auditor (`qa-tier1-prompt-auditor`):**
   - Audits every single requirement in the owner's prompt(s) line by line against the actual code, files, logs, and rendered pixels (never trusts the coordinator's summary).
   - Flags every single ignored instruction, silent shortcut, unverified claim, hardcoded hack, missing feature, or broken visual artifact in blunt, concrete terms.
   - Reports findings directly to **QA Tier 2** and the **Coordinator**.

2. **QA Tier 2 — Adversarial Meta-Auditor (`qa-tier2-meta-auditor`):**
   - Independently audits **QA Tier 1's report** AND re-inspects the raw source files, outputs, and rendered QA overlays directly.
   - Specifically hunts for everything QA Tier 1 missed, softened, excused, or failed to verify (e.g., *"Tier 1 claimed only one defect; Tier 1 is wrong — here are the additional failures it overlooked"*).
   - Sends its adversarial critique directly to **QA Tier 3** and the **Coordinator**.

3. **QA Tier 3 — Oversight Enforcer (`qa-tier3-enforcer`):**
   - Oversees BOTH Tier 1 and Tier 2 to verify they actually performed real file/code/pixel inspection (not boilerplate rubber-stamping or LARP).
   - Rejects lazy audits from Tier 1 or Tier 2 and forces re-inspection.
   - Holds final **PASS / VETO** authority before the Coordinator presents any result, render, or "done" claim to the owner. Any unresolved Tier 1/2/3 defect blocks presentation until fixed and re-verified.

4. **Cross-Agent Failure Sharing (No Siloed Workers):**
   - Worker agents working on sibling targets (e.g., per-island cartography/CV solvers) must share discovered root causes, working algorithms, and edge-case failures with the shared Unifier/Integrator and peer agents so fixes compound into one deterministic, general workflow (zero per-item hardcoding).

## Map of the Heavens (`heavens/`) — Mandatory Astronomical & Astrological Accuracy Rules

- Every agent or developer editing anything under `heavens/` **MUST** read and obey `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` before modifying code or copy.
- Enforce real astronomical catalog/ephemeris provenance (Law 1), zero null-to-zero coercion via `toFiniteNumberOrNull` (Law 2), strict separation between astronomy (constellations/stars/sky arcs) and astrology (tropical planetary/natal aspects) (Law 3), and single-engine routing in `heavens/src/ephemeris/compass-engine.js` (Law 4).
- Every change touching `heavens/src/ephemeris/*`, `heavens/src/render/sky-demo-layer.js`, or compass/chart flows **MUST** run and pass `node --test heavens/tests/*.test.mjs`.

## Pathfindr iOS App Store Parity & Compliance (`ios/AGENTS.md`)

- Every agent editing `heavens/`, `auth.js`, `payments.js`, `config.js`, `consent.js`, `api/heavens-*`, `api/prints.js`, `scripts/build.js`, or `ios/` **MUST** read and obey `ios/AGENTS.md`.
- **Web ↔ iPhone Single Source of Truth:** Mobile web and the iOS app (`Pathfindr`, bundle `world.pathfindr.app`) share one `heavens/` codebase. Never fork platform UI trees; isolate Apple-mandated differences strictly behind `isNativeIOS()` / `isNativeCapacitor()` / `body.is-ios-native`.
- **Hard Guardrails:**
  - Zero bare `fetch('/api/...')` in `heavens/` (always use `resolveHeavensApiUrl()` / `resolvePrintsApiUrl()`), and allow `capacitor://localhost` + `https://localhost` CORS on all Heavens/Prints API routes.
  - Zero AdMob / ATT tracking on iOS (`enabledOnIOS: false`, `NSPrivacyTracking: false`).
  - Digital unlocks on iOS MUST use RevenueCat IAP + localized StoreKit `priceString` + Restore Purchases with zero mention of Stripe/Google Play or web-only pricing.
  - Physical prints, tarot, and heavyweight tees stay prominently advertised and synced with `prints/catalog-ssot.mjs` using `Easy Checkout · Apple Pay & Card` (Apple 3.1.3(e)), without claiming physical purchases unlock digital features inside the iOS shell.
  - Always verify `npm run build` (which runs the fail-closed iOS parity & security gate) and `node --test heavens/tests/*.test.mjs` before deploying.
- **Dev & Staging Workflow:** Use `npm run dev` (`npx vercel dev`) + `npm run dev:check` for full local `/api/*` + Supabase testing, and push to the `dev` branch for an HTTPS Vercel Preview staging URL before promoting to production.
- **MANDATORY ANTI-FAKE-QA & REAL-TIMING iOS RELEASE LAWS (ZERO EXCEPTIONS):**
  1. **BAN Screenshot-Only & Desktop-Chrome-Only QA for iOS:** Desktop Chrome DevTools (`env(safe-area-inset-top) === 0px`, desktop CPU/GPU, synthetic JS `.click()`) is **NEVER** valid PASS evidence for iOS Dynamic Island clearance, touch hit-testing, or WKWebView responsiveness.
  2. **BAN Read-Only Subagents as Interactive Red Team:** A read-only agent inspecting source files and static PNGs may be labeled a *"static code review"* only — **NEVER** an interactive *"Red Team PASS"*. Any Red Team or QA agent signing off on mobile/iOS UX MUST execute real automated runtime timing, touch-dispatch, and CPU-throttled (`4x–6x`) stress tests and report actual measured numbers (`ms`, dropped-tap count, rendered WebGL frames/sec while occluded, and exact top-element `y` vs Dynamic Island safe-area height).
  3. **Mandatory Timing & Interaction Budgets (Fail Closed):**
     - Bottom dock tab switch (`Reading`, `Aspects`, `Chart`, `Sky Key`, `Journal`): `<= 250ms` tap-to-paint under `4x` CPU throttling; **0 dropped taps** across rapid consecutive touch sequences (`pointerdown` → `pointerup` / `click`).
     - Aspect/Card expand & collapse and `×` sheet close: **single tap** (`1/1` success rate, `<= 150ms`), never 2–4 spammed taps.
     - Occluded WebGL / playback budget: **0 WebGL renders/sec** and **0 DOM teardown re-renders** while a full-height mobile sheet (`Reading`, `Aspects`, `Chart`, `Journal`) is open and active.
     - Top bar / timeline scrubbing: full container box (`>= 44px` height) interactive on tap/drag — never a narrow inner track or clipped negative-margin button.
  4. **Mandatory Dynamic Island Safe-Area Verification:** Never trust unverified nested CSS `env(safe-area-inset-top)` math on `contentInset: "never"`. Verify computed `paddingTop`/`top` against an explicit `59px–62px` Dynamic Island inset AND verify on a **passing real Apple iOS Simulator run** (`.github/workflows/ios-sim-smoke.yml`, `macos-15`) capturing actual iPhone Pro screenshots with the Dynamic Island pill visible BEFORE any TestFlight upload.
  5. **No Unverified Multi-Agent Bundle Pushes:** Never push or upload to TestFlight a commit combining another session's UI/perf changes without running end-to-end runtime timing and iOS Simulator verification on the exact combined commit.


