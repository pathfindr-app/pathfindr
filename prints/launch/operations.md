# Print shop operations

Updated 2026-09-06. Etsy excluded. Physical sample inspection waived by owner; no real supplier order placed during launch checks.

## Live setup
- Stripe charges and payouts enabled. Separate print webhook at /api/print-webhook, independent of the game webhook.
- Digital $40; unframed $55/$75/$95; framed $95/$115/$155 starting prices, plus quoted shipping and automatic tax. Supplier quote margin floor can raise a physical price.
- Full-resolution artwork is private in Supabase. Only a matching paid checkout unlocks digital download. Refunds, partial refunds, and disputes block new download URLs. Already downloaded files cannot be revoked.
- Prodigi billing has the dedicated Privacy merchant card. Card stays paused before orders; paid orders reserve supplier cost and open/increase its cumulative limit. Durable mutex prevents overlapping updates. Current cumulative funding cap is $500. At the cap, orders require operator review; this is not a bank top-up. Maintain sufficient cash in the linked bank while Stripe payouts settle.
- Print confirmation and digital delivery emails send from printshop@pathfindr.world; replies go to help@pathfindr.world. Support aliases receive and forward to pathfindr.game@gmail.com. Both test messages were confirmed in Gmail despite transient bounce events after Gmail's vacation auto-response.

## Order exceptions and refunds
1. Review Stripe print webhook failures and Supabase print_orders records with needs_attention. Check Prodigi by merchantReference pathfindr:ORDER_UUID before any manual action.
2. After resolving a transient issue, resend the original Stripe completed event to the print webhook. Supplier submission reuses the same permanent idempotency key. If a supplier ID is already stored, retry sends the receipt only.
3. If Privacy reserve mutex is occupied, reconcile the card's actual limit and existing allowance before releasing it. Do not blindly reset it or reserve new money.
4. For cancellation, check Prodigi production stage first and cancel there where supported. A Stripe refund alone does not cancel production. Refund the original payment in Stripe; do not send a separate transfer. Never assume a refund recovered production costs.
5. Use the Stripe and Prodigi dashboards for tracking and exception review. Automated delivery tracking emails and refund-to-supplier cancellation are not implemented.

## Remaining verification
- Actual phone visual walkthrough: browser override reports success but viewport remains 1280px. Desktop guided flow and live checkout creation checked.
- Gmail Send mail as domain alias: popup did not open in available browser. Incoming domain mail and transactional sending verified. Configure smtp.resend.com with username resend and a sending-only API key using SSL port 465; verify the alias via received domain mail. Do not reply to customers from the Gmail address.
- No real charge/refund or physical sample inspection was performed. Sandbox paid digital and print/framed flows were previously verified.

## Builder revision: trip and place identity
- Arrival/departure dates persist as ISO dates and print as a formatted range. Last name generates the fixed `ʻOhana` footer.
- Replacement names require selecting a geocoded result or explicit manual positioning before save. Selecting a result replaces coordinates and factual description together; personal memory remains editable.
- Search-as-you-type is debounced, island-bounded, cached, and ignores stale responses. Unknown places offer tap/drag placement. No AI-generated facts or translations are invented.
- Verified in a 390px viewport: Nalu’s autocomplete, Mama’s replacement, persisted Kīhei coordinates, dragging, and unmatched-name save guard. Cross-year/leap-date and renderer tests passed.

## Place search and editorial QA, 2026-09-06
- Reproduced production failure: search returned early when all ten sample markers existed. Main search now offers an explicit replacement chooser; personal memory is retained for review.
- Both search fields support Tin Roof / Ten Roof, high-contrast result cards, title-formatted names, and full names up to measured heading width. All atlas headings use outlined EB Garamond at the same size. Checkout validates heading width and prose overflow.
- Tin Roof copy reviewed against tinroofmaui.com. Outrigger's ordering site outriggerpizzaco.com lists 20 Alahele Place while older pages list Kukui Mall. Its initial position uses Alahele Place geocoding and requires the customer to confirm exact placement.
- PRINTS_OPENAI_API_KEY is stored in Vercel production only, never a public config. Missing descriptions can use gpt-4.1-mini with required web search on selection, not on keystrokes. Reviewed descriptions bypass AI. Sources must appear in retrieved tool results; links are excluded from print prose and retained as separate source metadata. No memories or surname are sent to the model.
- AI caching is per warm server instance (24-hour TTL); concurrency 2 and 30 calls/hour per instance. These are not an account-wide spending cap. Model fallback tested with real Paia Fish Market requests and in the phone-sized editor. Failed research leaves an explicit manual-description path.
- Local tests: 35 passed. Browser: 390px main search, ten-marker replacement, secondary search, manual-placement save guard, actual research, no console errors. Preview release check met Vercel access protection; production check required after release.

Released as pathfindralpha-8lnl2draf. Production release checks passed; game entry, game.js, ads.js and builder match staged bytes. Live research returned HTTP 200 with a sourced description; live mobile Ten Roof search offered replacement with all ten places present.

## Included digital artwork and order lookup — 2026-09-09
- Physical and framed purchases now include download access through the same private receipt page as digital-only purchases (local change, pending deployment).
- Artwork is stored in the private `print-artwork` bucket at `ORDER_UUID/artwork.png`. Download filenames include the order UUID. The PNG is reused for supplier submission and customer download; download does not regenerate a potentially changed map.
- Look up `print_orders.id` using the order number from the customer's receipt. The record includes the saved normalized design, design hash, asset path, Stripe session ID and Prodigi order ID. Use authenticated Supabase access to retrieve the exact stored PNG for support; do not make the bucket public.
- A paid physical order whose supplier submission needs attention can still download its already-saved artwork. Unpaid orders cannot; refunds and disputes block new download URLs.
- Physical receipt email now explains that the high-resolution artwork is included and links to the private order page. Existing emails are not resent by this change.
