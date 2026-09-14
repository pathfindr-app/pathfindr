# Pathfindr Prints launch · 2026-09-06

Production baseline: Vercel deployment dpl_DcM4SSEVfk72qKFTjQxEDcU2fJMJ, project pathfindralpha. All 115 source files matched existing local files by SHA-1 before preparing the isolated release at /tmp/pathfindr-prints-launch.

Owner instruction: operate autonomously, use pathfindr.game@gmail.com for accounts, proceed with other work at hard blockers. Do not fabricate identity or banking information. $400 is a marketing planning budget, not an instruction to start spending on ads.

Confirmed: business Gmail accessible; Etsy existing account email verified; Vercel authenticated. Prodigi registration progressed through email verification, password, and business details.

Payment blocker: existing Stripe Google sign-in reaches required authenticator-app 2FA. No usable alternate method shown. Do not change or weaken account security. Main Vercel project has no environment variables; pathfindr-userauth environment list also empty.

Storefront must remain truthful: creation/preview available, paid ordering unavailable until integration is tested. Never present an unconfigured payment button as a live checkout.

## Completed
- Storefront published at https://www.pathfindr.world/prints/ (bare domain redirects correctly). Builder: /prints/builder. Policies: /prints/policies.
- Final deployment: https://pathfindralpha-vkb3aczkt-pathfindr-apps-projects.vercel.app (production project pathfindralpha).
- Local-ownership copy, product preview, how-it-works, FAQs, support/privacy/ordering page, canonical and social metadata.
- Prodigi account created and verified. Live API key stored in Vercel production environment. Actual read-only quotes succeed for all three SKUs; no order placed.
- Production retail floors configured: $39 / $49 / $69, plus shipping/tax. Checkout disabled, accurately disclosed.
- Etsy: name PathfindrMaps saved; reached How you'll get paid. This is onboarding, not a published shop. PathfinderMaps was taken.
- Marketing plan, listing draft, profile mark, social launch graphic and captions prepared.

## Hard blockers / completion handoff
1. Stripe account requires its authenticator-app code. The existing Google account sign-in succeeds but mandatory second factor remains. Complete this directly in the open Stripe tab. No security settings were changed.
2. Etsy requires legal identity, bank/payout details, billing and security verification. Do not substitute the Google display name for verified tax identity.
3. Prodigi requires an authorized billing card before it will take production orders. No card on file; no physical sample order was submitted.
4. Instagram and Pinterest new-account forms require birthdate. No verified birthdate was supplied. Neither new social account is registered and neither handle is claimed. Facebook Page creation also requires a signed-in personal account; none available.
5. Order storage still needs Supabase service credentials and migration 018_print_orders.sql applied. Existing public game config is not a service credential. Stripe secret + webhook signing secret also remain unconfigured.
6. After credentials: use separate Stripe/Prodigi sandbox credentials, run paid-checkout/fulfillment/idempotency/refund tests, confirm physical sample and destination shipping, then enable live mode and replace prelaunch copy. Etsy custom orders must wait for proof approval; do not auto-submit unchanged template artwork.

Private newly generated Prodigi password and API credential are saved at /Users/bradleyarakaki/.codex/pathfindr-prints-accounts.json with mode 0600, outside the repo and deployment. No credentials are in these launch documents.

## Validation
- Existing 21 print tests passed, plus the new retail-floor test passed separately.
- Live storefront, builder, policy page and product image return HTTP 200.
- Private server files and environment example return 404.
- Live quote endpoint intentionally returns HTTP 503 with the ordering-opens-soon message.
- Production game index.html, game.js, config.js and engine/city-scene.js match the prior deployment SHA-1 exactly.
- Desktop storefront inspected; mobile storefront and builder have no horizontal overflow at 390px; live builder renders the map.
- No ads, subscriptions, listing fees, sample orders, or other purchases were charged.

## Reproducing this release
The main workspace has unrelated game edits. Do not deploy the entire workspace directly. scripts/stage-prints-release.cjs rebuilds the isolated release from the recorded production baseline plus current print files and checks the baseline hashes. Reconcile against the current production deployment before a later launch so newer game releases are not overwritten. Link the staged directory to Vercel project pathfindralpha, then deploy that directory. The temporary staging directory is /tmp/pathfindr-prints-launch.

## September 6, 07:54 HST — repaired missing print routes
A later game-only production deployment (dpl_3j8T1BxyZ8421M7qnAXAs7SWdASo) omitted the print shop. Restored the shop over that exact newer baseline: all 117 production source files verified, 116 public assets preserved byte-for-byte. Repair deployment dpl_DjBGDHm2pv5PFrv1NAmrzJxUQmf1 / pathfindralpha-jvvpuez1a-pathfindr-apps-projects.vercel.app. Both bare-domain redirect and www /prints return 200; storefront, builder, assets, policies and private-source exclusion checks pass. Four key live game assets checked against their pre-repair hashes. Added root AGENTS.md deployment requirements and scripts/check-prints-release.cjs so future game releases explicitly retain and check the shop.

## September 6 — Stripe access restored
- Owner completed Stripe authenticator sign-in. Existing account acct_1SmYlPF241gDG9XD accessible; dashboard reports business verification complete.
- Existing test secret key authenticated successfully against Stripe API. Saved privately alongside Prodigi credentials; no credential printed or committed.
- Created test-only webhook we_1UCkPrF241gDG9XDqwx97Xk9 at https://www.pathfindr.world/api/print-webhook for checkout.session.completed and checkout.session.async_payment_succeeded. Its signing secret is saved privately.
- STRIPE_SECRET_KEY (test) and PRINTS_STRIPE_WEBHOOK_SECRET stored encrypted in Vercel production environment. They require a future deployment to take effect. PRINTS_MODE remains disabled; no payment or test order submitted.
- Supabase dashboard sign-in required. Continue-with-GitHub reaches GitHub login; next owner handoff is signing into the existing Supabase account that owns project wxlglepsypmpnupxexoc. Database migration/service credentials remain pending.

## September 6 — saved maps, database and catalog
- Supabase access restored. Applied 018_print_orders.sql and 019_print_designs.sql to existing project wxlglepsypmpnupxexoc. Artwork bucket is private. Anonymous reads denied for orders/designs/preferences. Two temporary QA accounts verified owner save/load and cross-user read/write rejection, then were deleted with their test designs.
- Supabase server credentials secured outside repository and configured encrypted in Vercel. Stripe test credentials now included in deployment. PRINTS_MODE stays disabled.
- Added Save my map / private map library, email magic links, dynamic configured Google/Facebook/Discord providers, separate marketing preference. Apple disabled at provider, not displayed. Google live return verified by signed-in My saved maps button. Custom Resend SMTP already enabled; magic-link inbox delivery still needs full verification.
- Deployment dpl_5WuowgbcgyvLvk98qg3bGt48SQu6 / pathfindralpha-fh2pzi5ae-pathfindr-apps-projects.vercel.app. All 174 prior production source files matched /tmp/pathfindr-prints-repair before overlay to /tmp/pathfindr-prints-accounts-release. Live release checks pass. All 22 print tests pass.
- Three Stripe TEST catalog products created ($39/$49/$69); IDs in stripe-test-catalog.json. Checkout still dynamically prices artwork; catalog products not yet wired as persistent line-item references. No live products/charges.
- User requests all print comms from printshop@pathfindr.world. DNS has Resend DKIM but no root MX observed; address not yet activated or substituted. Nameservers GoDaddy. Resend dashboard tab attempted; not yet inspected. Keep email receiving/sender setup pending.
- User prioritizes Prodigi fulfillment and Etsy now. Both authenticated. Prodigi billing address missing; billing details must be completed before adding card. Etsy at legal identity/SSN/taxpayer address stage, no data entered. Both forms left open for owner.

## Privacy API acquired
- User signed into existing Privacy Plus account; API enabled on explicit request. Production key stored in private account credential file outside repo. Read-only GET /v1/card authenticated with HTTP 200. No card created, limits changed, funding transferred or orders charged.
- Existing funding source connection expired. Opened Refresh flow for owner to reconnect bank. Prodigi card setup and order-based spend controls pending bank refresh; no automatic top-up mechanism assumed.

## Prodigi payment method connected
- Owner refreshed Privacy bank connection; expired indicator cleared after reload.
- Created dedicated MERCHANT_LOCKED Privacy card ending 8881, lifetime limit $1, initially PAUSED. Card token/details stored privately.
- Temporarily opened within $1 lifetime limit for Prodigi registration; Prodigi confirmed ****8881 on file. Paused immediately afterward; confirmed API 200. No production print order submitted.
- Order-based card allowances, supplier sandbox/full checkout test and sample remain outstanding. Card must stay paused until spending controls are implemented; never treat customer payment as settled bank funds.

## Etsy shop opened — 2026-09-06
- User completed required 2FA and reached Shop Manager.
- PathfindrMaps shop account opened. Shop tagline, About story, announcement and buyer receipt instructions saved via UI. Tagline and story verified after editor state updates; editor fill required a keyboard input event to persist.
- Offsite Ads opt-out confirmed: “You opted out of Offsite Ads on September 6, 2026.” Etsy Plus declined during onboarding.
- Dedicated Privacy Etsy card ending 6126 created with $35 FOREVER limit. Etsy accepted $29 setup hold before user completed shop opening. Settlement not independently checked.
- Draft listing 4570214291 saved and confirmed in Draft 1: Personalized Maui Map Print, Custom Vacation Memories, Unframed Hawaii Wall Art; $39; quantity 10; Giclée Prints; made to order; manual renewals; Prodigi production partner (Alton, England) disclosed; no change-of-mind returns/exchanges. Draft processing allowance 5–7 days must be verified before publication.
- Added a personalization text field for places/dates/memories, plus 13 search tags; saved draft.
- Remaining: logo/banner/product media upload, size-price variations, shipping origin/cost/timing confirmation, final listing QA and publish. No active listings; shop is not yet ready to take orders. Upload button opened but no image was attached.
- No actual Prodigi order placed.

## September 6 — mobile, preview and South Maui QA
- Root-absolute storefront links fix `/prints` without a trailing slash opening `/builder` accidentally. Browser followed the live CTA into the builder successfully; no browser errors.
- Homepage headline now “Your Personal Atlas. A Map Only You Can Make.” Loose-print CSS product presentation replaces the green container.
- Builder has Map only / Product mockup views sharing the same SVG; watermark on preview; unframed/framed visual preview. These do not yet constitute purchasable digital/framed backend SKUs.
- Etsy profile mark uploaded and Save clicked. Listings remain unpublished.
- Stripe TEST payment → Prodigi sandbox submitted successfully; webhook duplicate replay returned duplicate. Evidence sandbox-verification.json. Fixed optional empty address fields. All26 print/funding tests passed. No real order placed.
- South Maui QA: combined Oneloa Beach/Mākena State Park label at the beach; close label candidates, compact Molokini lettering, leader collision checks. Independent QA verified map-label presence, no badge/text collisions and no Molokini leader crossings at all3 sizes × .8/1 text scales.
- Remaining: Etsy listing photos/variations/shipping drafts, digital/framed commerce products, live checkout readiness, mail delivery/inbound verification, full margin report, then an expressly authorized physical sample. Live ordering stays disabled.

## September6 — seven additional island editions
- Added Oʻahu, Kauaʻi, Hawaiʻi, Molokaʻi, Lānaʻi, Niʻihau and Kahoʻolawe geographic packs and collection art; /prints/islands links every island into the shared builder.
- Source: State shoreline, PacIOOS bathymetry/topography, State GNIS place names/coordinates. Raw responses cached privately in output/print-studio/island-source. Rebuild scripts: build-island-editions.py, style-island-editions.cjs, render-island-editions.cjs.
- Each edition has its own save key, search bounds, title and palette. User memories remain blank in suggested new-island places. Full-island bounds retained across three sizes. Context-island labels added where visible.
- New seven island tests pass (each covers three sizes, source contours, map framing, correct units and maximum8px label gap). Existing26 print/funding tests also pass. Original Maui8x10 sample SVG matches previous production byte-for-byte.
- Browser verified Oʻahu builder suggestions and memory edit dialog; live collection renders8 cards. Real orders remain disabled, Etsy listings unpublished.

## September 6 — edition showcase and creation flow
- Homepage and collection share 16 ordered previews: personal atlas and standalone for each island, with different palettes. Mobile uses a constrained horizontal snap gallery; desktop collection shows both products explicitly.
- Replaced generic demo communities on five visitor islands with 8 researched landmark entries each. Sources in editorial-sources.md; coordinates resolve to existing State GIS catalog. Fictional memories identified. Restricted islands remain geographic studies.
- Added an explicit edition chooser for unqualified builder URLs and persistent edition links. Separate save keys preserve each product. Calendar date input and editable randomized dedication suggestions added.
- Shared measured prose fitting: 10.5–11.5pt reference type, 3 lines for 9–10 entries, 4 for up to8. Reject overflows in builder; balanced two-column rows.
- Prices displayed: digital40, print55/75/95 plus delivery; server enforces physical minimums. Digital/framed selections saved but backend rejects both until delivery/SKUs are finished. Live orders remain gated. Free artwork download button hidden; design-file saving retained.
- FAQ/copy generalized; redundant sections removed; engraved animated CTA. Support still points to working Gmail pending domain mailbox forwarding verification.
- Haleakalā name and National Park/elevation line moved above summit triangle. Standalone Maui gets full-height composition; personal marker layout preserved.

## September 6 — geographic border, product delivery and marine pass
- Border segments are anchored to actual angular intervals; rounded degree/minute labels project correctly on both axes. Regenerated all 16 previews.
- Digital $40 and framed $95/$115/$155 plus quoted delivery implemented. Four classic wood finishes; no mat, acrylic glazing. Stripe TEST catalog created; live ordering remains disabled pending launch/sample prerequisites.
- Completed actual Stripe sandbox payments for digital and framed orders. Digital paid order produced a private PNG HTTP200; framed payment submitted successfully to Prodigi SANDBOX. Evidence digital-verification.json and framed-verification.json. No real supplier order.
- Digital supplier_budget is NULL, deliberately satisfying the existing positive physical-budget database constraint. Download checks paid Stripe charge and rejects refunds/disputes. Receipt delivery uses domain sender.
- help@pathfindr.world and printshop@pathfindr.world receive mail in Resend; inbound signature-verified webhook and Gmail forwarding configured. Actual inbound test delivered and forwarding webhook ran, but Gmail returned a generic transient bounce on both forwarded and plain-text messages. Messages remain accessible in Resend receiving inbox. Gmail forwarding and ordinary domain reply workflow remain launch blockers; do not claim these verified.
- Mobile swipe prompt, Next map control above art, and next-card peek added. Browser viewport override did not change reported1280px; mobile-specific visual check still needs verification, desktop controls inspected.
- Marine labels from NOAA Coast Pilot/Hawaiʻi Board on Geographic Names added with water-only and collision checks. Established Maui town-label markup verified byte-identical (48 labels) and roads remain off. An incorrectly configured diagnostic image was shown during work; it was not deployed as a shop preview. Corrected render uses established edited settings.

## 2026-09-09 · Shared Hawaiʻi atlas design release
Published `dpl_5d44pAoGgUTWdPgscppsu1NrfQ62` to https://www.pathfindr.world/prints/ from an isolated snapshot at `/tmp/pathfindr-release-20260909/staged`. Refreshed production baseline from `dpl_AWHLdGPUtrSKCYka5kahTFUgRLf5`; verified all 285 source files and preserved all 117 non-print public files byte-for-byte. Includes all implemented Maui reviews, eight-island shared header/middle template, regenerated catalog images, current builder, data and print APIs. Local review UI and later review saves remain private and were excluded.

Validation: 88 print tests passed. Authenticated staged-release checks and public post-promotion checks passed for storefront, builder, game assets, renderer hashes, catalog images, API functions, and private-file exclusions.

Ordering: the previous production deployment unexpectedly returned non-sandbox quotes. This conflicts with AGENTS.md launch restrictions. This release explicitly overrides PRINTS_MODE=disabled, and live quote requests now return 503. The release staging script also defaults to disabled ordering. Do not re-enable until the prerequisites are verified and authorized. The Vercel project-level environment was not edited.

## 2026-09-09 · Header shared with standalone maps
Published `dpl_1AcFM4VP6E33fLSpWVNTNappBRCN` / `pathfindralpha-5hhiv5sqc-pathfindr-apps-projects.vercel.app`. All eight Hawaiʻi standalones now share personal-atlas header placement, title fitting, and enlarged ornaments; standalone wording remains An Island Atlas / Land & Ocean / Aloha ʻĀina. Regenerated all catalog images. Refreshed baseline from `dpl_5d44pAoGgUTWdPgscppsu1NrfQ62`, verified 293 source files, and preserved all 117 non-print public assets. Header tests passed across all islands, with edition-specific text preserved. Staged and public release checks passed, including game and artwork hashes, required APIs, private-file exclusion and disabled ordering.

Deploy with an explicit `--env PRINTS_MODE=disabled` override: the Vercel project-level value takes precedence over the file-level env setting. This release uses the explicit override. Local review sessions and new saved revisions were not deployed.


## 2026-09-09 · Place facts and entry assistance
Published dpl_FnDfZaQ9WLtMgbjAddAeRCtU77XH / pathfindralpha-bjvu46fis-pathfindr-apps-projects.vercel.app. Installed print-only migration 022: the missing claim_print_place_research function caused the shared-controls error. Verified lock acquisition, duplicate rejection and zero-budget rejection. Strict JSON output fixed the unusable AI response. Real research, cached assistance (92% printed density with unchanged test memory), and spelling review passed. Sourced fact cards support addition, editing and undo. Help fill shows a reviewable proposal. Entry guidance emphasizes that a few personal details are enough. Research starts on a deliberate click; cached facts and length variants are reused.

Refreshed baseline from dpl_1AcFM4VP6E33fLSpWVNTNappBRCN and verified all 293 source files. All 91 print tests passed. Browser checks verified fact addition, undo and acceptance with exact memory preservation. Staged and production checks passed for shop, builder, game hashes, required APIs, private paths and disabled ordering.

Local studio now opts into the live assistance service with PRINTS_ASSISTANCE_ORIGIN=https://www.pathfindr.world, sharing its cache and spending controls without exposing API keys. Restart with that environment variable and node scripts/print-studio-server.cjs. User review tab and draft were not modified.


## 2026-09-09 · Hyatt regression and independent memory cleanup
Published dpl_FRGVGg5NS7Xbuau47t7BWfiqJmy5 / pathfindralpha-6rfckvhk9-pathfindr-apps-projects.vercel.app. Reproduced the reported Hyatt Residence Club failure. Added reviewed official Hyatt facts and old/current business aliases, recovered valid short alternatives when the model lead exceeds the limit, and discarded incomplete sentence tails in both new and previously cached responses. Real fresh research for the separate Hyatt Regency property and cached sentence cleanup passed.

Help fill now independently performs checkbox-controlled memory cleanup. It can improve capitalization, punctuation, spacing and articles; an ordered content-word validator rejects changes to experiences, names, pronouns, negation and numbers. Failure to research cannot suppress a memory proposal. No personal notes go into the shared place-facts database. Cleanup reserves one cent within existing shared controls. Existing copy remains until accepted; undo restores the original.

Exact reported test: we stayed, it was nice, i like buffet → We stayed. It was nice. I like the buffet. Three verified Hyatt facts returned; at ten places the combined entry used 90.7% of three lines. Browser checks against live service verified both buttons, visible proposal, acceptance and undo. All 95 print-suite tests passed, followed by 23 focused AI regressions after the final complete-sentence change. Refreshed the baseline from dpl_FnDfZaQ9WLtMgbjAddAeRCtU77XH, verified all 293 source files and preserved all 117 non-print public files. Required staged and production checks passed; ordering remains disabled and review drafts remain private.


## 2026-09-09 · Your Map and single entry preview
Published dpl_6sNfixRYMdUvPFY3bMrtWzBmSd2r / pathfindralpha-46ppk3nnw-pathfindr-apps-projects.vercel.app. Your Map now starts with live color choices and map-detail options, followed by place selection. The details contains size, delivery format, paper and frame options. Standalone maps use Your Map / The details / One last look. Mobile map step uses a sticky preview.

Entry editor now has a single preview that switches between current text and suggested edits; explicit acceptance or dismissal is required before saving a proposal. Fact choices live in a disclosure beside About this place. Help with this entry preserves nonempty user-selected description text verbatim and performs no replacement research. A real API test preserved a selected fact and cleaned the memory independently. Browser checks verified color-triggered artwork changes, stage separation, one preview, acceptance, and fact preservation. Atlas entries occupy fixed left-column slots 1–5 and right-column slots 6–10 at 58-unit spacing; earlier entries no longer change columns as places are added. All 16 catalog previews regenerated.

All 98 print tests passed, including column order and chosen-fact preservation. Refreshed baseline against dpl_FRGVGg5NS7Xbuau47t7BWfiqJmy5 and verified 293 source files; all 117 non-print public files preserved. Required staged and live checks passed for storefront, builder, game hashes, print assets/APIs, private paths and disabled ordering. Local review draft and tab were not modified.
