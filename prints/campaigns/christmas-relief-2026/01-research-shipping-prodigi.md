# Pathfindr Christmas 2026 Flash Campaign — Shipping, Prodigi & Market Research

**Prepared:** December 10, 2026 (HST, Hawaii) · **Updated:** December 11, 2026 8:50 AM HST  
**Target Delivery Window:** Tuesday, December 22 – Wednesday, December 23, 2026  
**Live Storefront Verified:** `https://www.pathfindr.world/prints/studio` (all 6 Maui Relief & Geology Studio Editions live as of Dec 10, 2026)

---

## Executive Summary & Headline Recommendations

1. **Hero Product & Offer — Unframed Maui Relief Prints + Free 3-Day Express Shipping (`UPS 3 Day Select`):**
   - On **December 10, 2026**, Prodigi issued an urgent dashboard notice moving **US (Charlotte) Framed Print** Christmas cutoffs forward to **Monday, Dec 14 across ALL shipping tiers** (Standard, Express, and Overnight) and flagged a **1–2 day USA framing production delay** (`Network Status: Some impact`).
   - By contrast, **US Unframed Fine Art Prints (`GLOBAL-FAP-*`, `GLOBAL-HPR-*`) have ZERO production delay**, USA shipping status is **`Good`**, and Kyle's own Dec 10 order (`ord_15001000`, 4 rolled Maui relief prints to Kihei, HI) verified **`UPS 3 Day Select` ($26.85 total for 4 prints)** with **Est. dispatch Mon Dec 14** (~1.5–2 business days production -> ~Thu Dec 17 delivery even to Maui).
   - Absorbing Free 3-Day Express Shipping off the top end of the flagship **$139 36×24 Maui Island Relief Print** costs Pathfindr only **$4.10–$9.95 incremental** over already-included US Standard shipping, leaving **$85.82–$91.67 pre-tax net gross profit (61.7%–65.9%)** — or **$87.67 (63.1%, Mainland CA 8.5% tax)** / **$83.44 (60.0%, Hawaii 4.5% HI GET)** fully loaded after Prodigi supplier sales tax and Stripe's 2.9% fee on customer-collected tax.
   - **Do NOT absorb Express shipping on Framed Prints ($57.50–$67.50+)** — it slashes framed margin by **$66–$76/order** (even worse after supplier tax) while adding **zero extra cutoff days** past Mon Dec 14.
2. **Exact Safe Customer Cutoffs (for Dec 22–23 Arrival, Including Kyle's Manual Artwork Review Hold):**
   - **Unframed Prints (Free 3-Day Express — US Mainland):** Order by **Wed, Dec 16 at 6:00 PM HST (11:00 PM EST)** *(Prodigi official Express cutoff: Thu Dec 17)*.
   - **Unframed Prints (Free 3-Day Express — Hawaii):** Order by **Tue, Dec 15 at 11:59 PM HST** *(1-day extra air buffer to Maui/neighbor islands)*.
   - **Optional Last-Call Overnight Backup (Unframed only):** Prodigi Overnight cutoff is **Mon Dec 21**, allowing an optional Dec 17–18 extension ($76.72 pre-tax / **$71.45–$73.93** tax-adjusted net GP on $139 36×24 print after $35.95 Overnight).
   - **Classic Framed Prints (US Mainland & Hawaii):** Ultra-short weekend cutoff **Sun, Dec 13 at 6:00 PM HST** *(hard Prodigi Charlotte cutoff: Mon Dec 14 for all tiers; 1–2 day framing delay active)*.
3. **SIX Critical Pre-Launch Storefront & Infrastructure Blockers (MUST Patch Before Enabling Ads — See Section 2D for Exact File+Line Specs):**
   - **Blocker #1 (Fulfillment Crash — `T2-1`):** Privacy.com `supplier_budget` under-funds Prodigi charges by **$2.66–$7.05/order** (country-level `/quotes` omits HI Express surcharge & supplier sales tax, while `020_print_funding.sql:18` only adds a `$1.00` buffer -> `$44` cap vs `$46.66` CA / `$51.05` HI actual charge -> **DECLINE**). Worse, `funding.cjs:15` (`spend_limit_duration: 'FOREVER'`) risks **permanently deadlocking `print_funding_mutex` on Order #1** if Kyle's manual `ord_15001000` (`$111.66`) hit the same `PRIVACY_PRODIGI_CARD_TOKEN` outside `print_funding_allowances`. Plus $500 cumulative cap (`operations.md:9`).
   - **Blocker #2 (Deploy Failure — `T2-2`):** `/api/` currently has **13 `.js` files** (exceeding Vercel Hobby's **12-function cap**, confirmed by Vercel error `1a26397a73c9c1fd`), AND `prints/launch/production-baseline.json` is stale (missing all 3 new `maui-relief-*.jpg` files). No storefront or checkout patch can ship until `/api/` is consolidated to ≤12 functions (or upgraded to Vercel Pro) and the baseline is refreshed.
   - **Blocker #3 (Wrong Shipping Method):** `prints/server/commerce.cjs:61,143,161` hardcodes `shippingMethod: 'Standard'` — must switch to `'Express'` before advertising Free 3-Day Express Shipping.
   - **Blocker #4 (Coupon Leak — `D4`/`T2-5`):** `prints/studio.html:98` displays `placeholder="MAHALO20"` to cold traffic; `prints/campaign.js:8` + `prints/studio.js:18` auto-apply `MAHALO20` via `sessionStorage` for the 495-guest list; `prints/server/commerce.cjs:47-50,154` accepts `MAHALO20` (20%) & `AQUAADVENTURE` (25%) on Studio Editions (`$139 -> $111.20 / $104.25`).
   - **Blocker #5 (Meta Scraper / Origin Copy — `T2-4`/`D12`):** `prints/studio.html:1-19,54-55` lacks `og:image`/`og:title`/`og:description` and hardcodes `<h1 id="studio-title">Haleakalā Crater Geology</h1>` (causing Meta link-preview mismatch); `prints/studio.html:140` says `Locally owned. Made in Maui.` (must be `Designed in Maui` since Prodigi prints on US Mainland).
   - **Blocker #6 (Policy & Privacy Contradictions — `T2-10`):** `prints/policies.html:24` disclaims rush delivery, and `prints/policies.html:33` claims *"Advertising cookies are off until you choose Allow"* — directly contradicting `prints/ads.js:89` (which activates Meta Pixel opt-out by default unless GPC/DNT or explicit opt-out).

---

## 1. Gmail & Prodigi Account Audit (All 3 Accounts + Prodigi Dashboard)

### A. Cross-Account Gmail Verification (Read-Only, Dec 10–11, 2026)

| Gmail Account | Key Findings | Exact Citations (Message IDs / Dates) |
|---|---|---|
| `pathfindr.game@gmail.com` | **1. Prodigi Paid Invoice `PWI-1786981` ($111.66)** with PDF attachment `Invoice_PWI-1786981.pdf` for PO `ord_15001000` (4 rolled Maui relief prints to Kihei, HI).<br>**2. Prodigi 2026 Peak Shipping Surcharges & Cutoffs Notice** (Nov 9 – Dec 31, 2026).<br>**3. Dec 11 Prodigi Support Cutoff & 2027 Pricing Update:** Confirms US Charlotte Frames & Canvas Express/Overnight cutoff = **Mon Dec 14**, *"Published last order dates for all other products remain unchanged"*, orders after cutoffs cannot be guaranteed, and Jan 1, 2027 ~5% walkup price increase on framed prints/framed canvas/hardcover photo books (unframed fine art prints unchanged) + weight/dimension shipping model.<br>**4. Historical live test order:** Jan Ricketts paid **$25.85** via Stripe (`pi_3UTrHqF241gDG9XD04x6FySK`) for `MAUI · 12x16` (`03f1592b-e268-40d4-804a-2b0ff55f1bdc`); held for review, never submitted to live Prodigi dashboard.<br>**5. Vercel Hobby 12-function deploy failure** on branch `production/2026-12-10-clean` (existing live production remains online and serves all 6 studio editions).<br>**6. Zero Meta Ads emails or cash-sale customer emails found** in this inbox. | - `1a262f27ded33464` (Thu, 10 Dec 2026 18:33:08 PST, `billing@prodigi.com`, *"Sales Invoice PWI-1786981 - Prodigi (PAID)"*)<br>- `1a188cef8334556a` (Thu, 29 Oct 2026 17:50:52 UTC, `marketing@prodigi.com`, *"Peak shipping surcharges limited to 9 November to 31 December"*)<br>- `1a264c54b1949169` (Fri, 11 Dec 2026 10:53:17 UTC / 12:53 AM HST, `support@prodigi.com`, *"Important: Christmas last order dates and 2027 product prices"*)<br>- `1a16af6628169e1c` & `1a16af7217fde570` (Fri, 23 Oct 2026 22:51–22:52 UTC)<br>- `1a26397a73c9c1fd` (Fri, 11 Dec 2026 05:33:32 UTC) |
| `submerg5d@gmail.com` | **1. Privacy.com Prodigi card authorization:** `$111.66` at `PRODIGI.COM` matching Invoice `PWI-1786981`.<br>**2. Privacy.com Meta Ads charges:** `$19.90` (Dec 10), `$7.33` (Dec 9 ×2), `$7.33` (Dec 8) on Meta card (`FACEBK *...`).<br>**3. MAHALO20 email blast:** Sent Dec 6, 2026 (`A custom Maui map from your trip`); 1 opt-out reply (`Courtney Mandoki`, Dec 7: *"No thanks!"*). No cash-sale emails found. | - `1a262e7faa226e65` (Fri, 11 Dec 2026 02:21:38 UTC = Dec 10 4:21 PM HST)<br>- `1a2607d8ffc31d77` (Dec 10), `1a25c818e3eb8f84` & `1a25b4450305a326` (Dec 9), `1a257d8303c04697` (Dec 8)<br>- `1a25489542a92b84` (Mon, 7 Dec 2026 23:23:24 PST) |
| `kyle@stayautomatic.com` | **Zero Prodigi, Pathfindr, relief map, or Meta Ads emails.** Only Google Workspace billing & Stay Automatic outreach threads. | - Search `prodigi OR pathfindr OR invoice OR relief OR meta` returned 3 unrelated threads (`1a1989509b4519de`, `19ef734da4e01bd5`, `19dd80dc025b7731`). |

### B. Verified Invoice `PWI-1786981` + Live Prodigi Dashboard Order `ord_15001000`

Cross-verified from downloaded PDF (`Invoice_PWI-1786981.pdf`) and Prodigi Dashboard screenshot ([02-prodigi-order-15001000.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/02-prodigi-order-15001000.png), captured by `meta-hermes-ops`):

| Field | Verified Value |
|---|---|
| **Prodigi Order ID / Ref** | `ord_15001000` (`15001000`) · Ref: `pathfindr-owner-2026-12-10-maui-4pack` (submitted via API) |
| **Order Placed** | **Thu, Dec 10, 2026 at 16:21 HST** (Invoice date `11/12/2026` UTC; Stripe `ch_2UlJSIaVSNtMkLgK1eXUXkmV`) |
| **Destination** | Kyle Ricketts, 472 Kaiola Place, Kihei, HI 96753 (Billing: 24 Wawali St, Kihei, HI 96753) |
| **Fulfillment Lab** | `prodigi_us` (United States) — Shipment `shp_14543478` (1 of 1) |
| **Status (as of Dec 10 23:50 HST)** | **`In production` — `Allocated ✓` -> `Printing ●`** (allocated and printing within ~7 hours!) |
| **Estimated Dispatch** | **`Mon, Dec 14, 2026`** (**~1.5–2 US business days** after Thu 4:21 PM HST / 9:21 PM EST order) |
| **Carrier & Service Tier** | **`UPS 3 Day Select`** (Express tier) |
| **Expected Maui Delivery** | **~Thu, Dec 17, 2026** (3 business days transit from Mon Dec 14 dispatch = **7 calendar days / ~5 business days door-to-door to Hawaii**) |
| **Line Items & Exact Costs** | - `GLOBAL-FAP-20X28` × 2 (West Maui): **$38.00** ($19.00/ea)<br>- `GLOBAL-FAP-20X28` × 1 (South Maui): **$19.00** ($19.00/ea)<br>- `GLOBAL-FAP-36X42` × 1 (Haleakalā): **$23.00** ($23.00/ea)<br>- `Shipping - prodigi_us` (`UPS 3 Day Select`, all 4 prints in 1 shipment): **$26.85** *(confirms `$0.00` incremental shipping per extra rolled print!)*<br>- Subtotal: **$106.85** · US Sales Tax (`USA:HI @ 4.5%`): **$4.81** · **Total Paid: $111.66** |
| **Prior Live Prodigi Orders** | **None.** `ord_15001000` is the sole order in Prodigi's live dashboard history (Previous/Next order buttons disabled). |

---

## 2. Local Pathfindr Commerce, Live Storefront & Prodigi Pricing Audit

### A. What Is Live Right Now on `pathfindr.world`
Verified on Dec 10, 2026 via live HTTP GET/POST against `https://www.pathfindr.world/prints/studio-editions.js` (byte-identical to local [studio-editions.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio-editions.js)) and `POST https://www.pathfindr.world/api/prints?action=quote`:

- **Live Enabled City:** `maui` ONLY (`prints/server/commerce.cjs`, line 130: `env.PRINTS_LIVE_CITIES || 'maui'`). Other Hawaiian islands are NOT enabled for live checkout.
- **Disabled Formats:** Canvas (`PRINTS_ALLOW_CANVAS_ORDERS` off), Digital-only (`PRINTS_ALLOW_DIGITAL_ORDERS` off), and physical *Mauka to Makai* (`manual-stamp` hold in [product-catalog.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/product-catalog.js#L11)).
- **Mandatory Owner Review Hold:** `reviewRequired = true` on all live physical orders ([commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L65), [AGENTS.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/AGENTS.md)) — Kyle must approve each order via email link before it submits to Prodigi.
- **6 Live Maui Studio Editions** (`https://www.pathfindr.world/prints/studio?edition=<id>`):
  1. `maui-relief-archival` — **Maui Island Relief · Archival** (36×24 in wide; 17 1954–1957 USGS quads + NOAA 3D bathymetry) — Fine Art $139 / Cotton Rag $169 / Framed $265 (+ ship)
  2. `maui-relief-orange-sunshine` — **Maui Island Relief · Orange Sunshine** (36×24 in wide) — Fine Art $139 / Cotton Rag $169 / Framed $265 (+ ship)
  3. `maui-relief-rosewood` — **Maui Island Relief · Rosewood** (36×24 in wide) — Fine Art $139 / Cotton Rag $169 / Framed $265 (+ ship)
  4. `haleakala-geology` — **Haleakalā Crater Geology** (1978 USGS Relief; unframed only) — 24×28 $109 / 36×42 Gallery Sheet $149
  5. `south-maui-geology` — **South Maui · Kīhei, Wailea & Mākena** (20×28 in) — Fine Art $99 / Cotton Rag $129 / Framed $195 (+ ship)
  6. `west-maui-geology` — **West Maui · Kapalua, Kāʻanapali & Lāhainā** (20×28 in) — Fine Art $99 / Cotton Rag $129 / Framed $195 (+ ship)
- **Active Coupons in [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L37-L51):** `MAHALO20` (20% off item), `AQUAADVENTURE` (25% off item), `BESTPARENTS` (at supplier cost). Note: `prints/campaigns/mahalo20-launch/email-christmas-2026.html` (line 80) told past guests *"order framed prints by Dec 10 or unframed prints by Dec 14"* using Standard shipping.

### B. Prodigi 2026 Peak Shipping Surcharges (Nov 9 – Dec 31, 2026)
Verified from Prodigi email `1a188cef8334556a` (Oct 29, 2026) and confirmed live in Dec 10 API quotes vs Sept 9 baseline (`prints/launch/live-quote-audit-2026-09-09.json`):
- US Rolled prints up to 24" (Budget): **+$0.50**
- US Rolled prints up to 40" (`12x16`, `18x24`, `20x28`, `24x36`): **+$1.00** *(confirmed live: `12x16` rose $25.85 -> $26.85; `18x24` rose $29.95 -> $30.95)*
- US Rolled prints over 40" (`36x42`): **+$1.50**
- US Framed & Canvas up to 40" (`18x24`, `20x28`, `24x36`): **+$2.50** *(confirmed live: `18x24` framed rose $80.91 -> $83.40)*
- US Framed & Canvas over 40": **+$5.00**
- Additional items (`+1` unit in same order): **No peak surcharge increase.**

### C. Prodigi Official US Shipping Tier Rates (`prodigi-madeinusa.csv` Dec 10, 2026 vs Live API)
Sources: `/Users/bradleyarakaki/Downloads/prodigi-madeinusa.csv` (US->US, downloaded Dec 10, 2026 by `meta-hermes-ops`), live Dec 10 `POST /api/prints?action=quote`, and Invoice `PWI-1786981`.

| SKU | Product | CSV Item Cost | Live Dec 10 Total (`Standard`, incl. peak) | CSV `Standard` Ship (+1) | CSV `Express` Ship (+1) | `Express` + Peak (Base) | Conservative HI / Live `Express` Ceiling | CSV `Overnight` Ship + Peak |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `GLOBAL-FAP-24X36` | 36×24 Unframed Fine Art (200gsm) | $22.00 | **$38.90** *(Std ship $16.90)* | $12.95 (+$0) | **$20.00** (+$0) | **$21.00** | **$26.85** *(actual HI `ord_15001000`)* | $35.95 ($34.95+$1) |
| `GLOBAL-HPR-24X36` | 36×24 Unframed Cotton (308gsm) | $41.00 | **$57.90** *(Std ship $16.90)* | $12.95 (+$0) | **$20.00** (+$0) | **$21.00** | **$26.85** | $35.95 ($34.95+$1) |
| `GLOBAL-CFP-24X36` | 36×24 Classic Framed | $78.00 *(live $80)* | **$117.05** *(Std ship $37.05)* | $25.00 (+$16) | **$65.00** (+$42) | **$67.50** | **$77.05** *(+$12.05 live delta)* | N/A *(CSV anomaly $13)* |
| `GLOBAL-FAP-20X28` | 20×28 Unframed Fine Art | $19.00 | **$32.96** *(Std ship $13.96)* | $12.95 (+$0) | **$20.00** (+$0) | **$21.00** | **$26.85** | $32.95 ($31.95+$1) |
| `GLOBAL-HPR-20X28` | 20×28 Unframed Cotton | $28.00 | **$41.95** *(Std ship $13.95)* | $12.95 (+$0) | **$20.00** (+$0) | **$21.00** | **$26.85** | $32.95 ($31.95+$1) |
| `GLOBAL-CFP-20X28` | 20×28 Classic Framed | $63.00 *(live $60)* | **$94.85** *(Std ship $34.85)* | $25.00 (+$16) | **$55.00** (+$42) | **$57.50** | **$64.85** *(+$9.85 live delta)* | N/A *(CSV anomaly $13)* |
| `GLOBAL-FAP-24X28` | 24×28 Unframed Fine Art (Haleakalā) | ~$19.00 *(not in CSV)* | **$32.96** | ~$12.95 | ~$20.00 | **$21.00** | **$26.85** | ~$32.95 |
| `GLOBAL-FAP-36X42` | 36×42 Unframed Fine Art (Haleakalā) | $23.00 *(Invoice)* | **$41.50** *(Std ship $18.50)* | ~$17.00 | ~$20.00 | **$21.50** *(+$1.50 >40")* | **$26.85** *(actual HI `ord_15001000`)* | ~$38.45 ($36.95+$1.50) |
| `GLOBAL-FAP-18X24` | 18×24 Custom Map / Atlas Unframed | $17.00 | **$30.95** *(Std ship $13.95)* | $10.95 (+$0) | **$20.00** (+$0) | **$21.00** | **$26.85** | $32.95 ($31.95+$1) |
| `GLOBAL-CFP-18X24` | 18×24 Custom Map / Atlas Framed | $57.00 *(live $55)* | **$83.40** *(Std ship $28.40)* | $20.00 (+$12) | **$35.00** (+$27) | **$37.50** | **$43.40** *(+$8.40 live delta)* | N/A *(CSV anomaly $13)* |

> **Key Note on CSV vs. Live API:** `prodigi-madeinusa.csv` lists base pre-peak rates; live Dec 10 API quotes include peak surcharges and current carrier adjustments (`+$3.95` on 24×36 rolled prints, `+$9.85–$12.05` on large frames). For unframed Express (`UPS 3 Day Select`), we model BOTH the CSV+Peak base (**$21.00**) and Kyle's actual Dec 10 Hawaii 4-print invoice ceiling (**$26.85**) so margin planning is bulletproof.

### D. Mandatory Pre-Launch Storefront & Infrastructure Patch Matrix (Exact File + Line Audit)

> **NOTE:** Production code has NOT been modified by this research audit. Every item below was directly verified against workspace source files and MUST be remediated before turning on paid Meta Ads.

| Priority / ID | Blocker | Exact File & Line Citation | Root Cause & Failure Mode | Required Patch Before Launch |
|---|---|---|---|---|
| **P0 · `T2-1`** | **Privacy.com Fulfillment Crash & `print_funding_mutex` Deadlock** | [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L34), [L143](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L143), [L209](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L209); [020_print_funding.sql](file:///Users/bradleyarakaki/Desktop/Pathfindr/supabase/migrations/020_print_funding.sql#L18); [funding.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/funding.cjs#L12-L21) | 1) `commerce.cjs` computes `supplier_budget` from country-level `US` `/quotes` (`$43.00` for 36×24 Express), omitting **Prodigi supplier sales tax** (`UsSalesTaxWarning`) and **HI Express surcharge** (`$26.85`). `020_print_funding.sql:18` adds only `$1.00` (`100` cents) -> Privacy card limit set to **`$44.00`**, while Prodigi charges **`$46.66` (CA 8.5%)** or **`$51.05` (HI 4.5%)** -> **CARD DECLINE**.<br>2) `funding.cjs:15` patches `spend_limit_duration: 'FOREVER'` to `100 + sum(print_funding_allowances)`. Because Kyle's manual `ord_15001000` (`$111.66`, email `1a262e7faa226e65`) hit the `prodigi` Privacy card OUTSIDE `print_funding_allowances`, if it shares `PRIVACY_PRODIGI_CARD_TOKEN`, Web Order #1 will PATCH a spend limit BELOW existing lifetime spend -> Privacy HTTP 400 -> `funding.cjs:17` throws WITHOUT releasing `print_funding_mutex` -> **PERMANENT DEADLOCK ON ORDER #1**.<br>3) Default cumulative cap is `$500` (`funding.cjs:12`, `operations.md:9`). | 1) Add a **+20% or +$12/order safety buffer** (covering HI Express + up to ~10% state tax) to `supplier_budget` / `reserve_print_funding` (or file a valid Resale Certificate with Prodigi to drop supplier tax to $0).<br>2) Reconcile `PRIVACY_PRODIGI_CARD_TOKEN` lifetime spend vs `print_funding_allowances` (seed `$111.66` manual spend or use a fresh dedicated Privacy card for web checkout) AND raise `PRINTS_FUNDING_CAP_CENTS` from `50000` ($500) to at least `250000` ($2,500). |
| **P0 · `T2-2`** | **Vercel Hobby 12-Function Deploy Cap & Stale Baseline** | `/api/*.js` (**13 files** verified); Gmail `1a26397a73c9c1fd`; [production-baseline.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/launch/production-baseline.json) | `/api/` has **13 serverless functions** (`places.js`, `print-campaign-event.js`, `print-editor.js`, `print-mail.js`, `print-places.js`, `print-review.js`, `print-shipping.js`, `print-webhook.js`, `prints.js`, `ranked.js`, `suggestions.js`, `track-click.js`, `track-open.js`) — Vercel Hobby hard-caps deployments at **12 functions** (causing Dec 11 deploy failure on commit `22196b2`). Additionally, `production-baseline.json` is stale and missing all 3 new `maui-relief-*.jpg` files (`False` across all three). | Consolidate `/api/` to ≤12 functions (e.g., merge `track-click.js` + `track-open.js` into one tracking route, or upgrade Vercel to Pro) AND refresh `prints/launch/production-baseline.json` against live production before staging any release. |
| **P0 · Ship** | **Hardcoded `Standard` Shipping in Checkout & Fulfillment** | [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L61), [L143](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L143), [L161](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L161); [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L107) | Both `/quotes` and `fulfillmentPayload()` hardcode `shippingMethod: 'Standard'`, and `studio.html:107` displays `Standard delivery`. | Switch unframed Studio Edition fulfillment & quotes to `shippingMethod: 'Express'` (while keeping customer shipping `$0` for US unframed prints) and update `studio.html:107` copy to `3-Day Express delivery (Free · US)`. |
| **P0 · `D4`/`T2-5`** | **`MAHALO20` (20%) & `AQUAADVENTURE` (25%) Coupon Leak** | [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L98); [campaign.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaign.js#L8); [studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js#L18); [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L47-L50), [L154](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L154) | 1) `studio.html:98` literally shows `placeholder="MAHALO20"` to cold Meta ad visitors!<br>2) `campaign.js:8` + `studio.js:18` auto-persist and auto-apply `MAHALO20` via `sessionStorage` for any of the 495 past guests who clicked the Dec 6 email.<br>3) `commerce.cjs:47-50,154` allows `MAHALO20` (20% off -> `$111.20`) and `AQUAADVENTURE` (25% off -> `$104.25`) on Studio Editions, slashing tax-adjusted Free Express GP by **-$26.93 to -$33.66/order**. | Change `studio.html:98` placeholder to `Enter code` (or hide promo box during flash); disable `MAHALO20` & `AQUAADVENTURE` on `studioEditionId` orders in `commerce.cjs:154` (returning a clear message: *"Free 3-Day Express Shipping is already included on Studio Editions"*), and stop `studio.js:18` from auto-applying `PrintCampaign.coupon()`. |
| **P1 · `T2-4`/`D12`** | **Meta Social Scraper Mismatch & Origin Claim** | [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L1-L19), [L54-L55](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L54-L55), [L140](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L140) | 1) `studio.html` has NO `og:image`, `og:title`, or `og:description` tags, and static HTML hardcodes `<p id="studio-region">East Maui · 1978 USGS Relief</p>` + `<h1 id="studio-title">Haleakalā Crater Geology</h1>` (JS swaps client-side, so Meta's link scraper sees Haleakalā instead of Maui Island Relief).<br>2) `studio.html:140` footer reads `Locally owned. Made in Maui.` — contradicts [MARKETING.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/launch/MARKETING.md#L32) (*"Do not imply... local physical manufacture"*) since Prodigi prints on US Mainland. | Add `og:title`, `og:description`, and `og:image` (`https://www.pathfindr.world/prints/assets/studio/maui-relief-archival.jpg`) to `studio.html`, update static fallback `<h1>` to `Maui Island Relief · Archival`, and change line 140 to `Locally owned. Designed in Maui. Printed in the US.` |
| **P1 · `T2-10`** | **Policy Rush-Delivery & Cookie-Consent Contradictions** | [policies.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/policies.html#L24), [L33](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/policies.html#L33); [ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L89) | 1) `policies.html:24` states *"We do not guarantee an arrival date or offer rush delivery."*<br>2) `policies.html:33` claims *"Advertising cookies are off until you choose Allow"*, which directly contradicts `ads.js:89` (`if(!blocked()&&stored()!=='no')activate();` — **opt-out** by default, firing Meta Pixel immediately unless GPC/DNT or explicit opt-out). | Update `policies.html:24` to reflect seasonal Free 3-Day Express Shipping (while keeping honest non-guaranteed carrier disclaimer) AND align `policies.html:33` with `ads.js:89` (state opt-out / GPC / DNT accurately, or switch `ads.js` to opt-in if desired). |

---

## 3. Prodigi 2026 Christmas Cutoffs, Production SLA & Dec 22–23 Calendar Math

### A. Official Prodigi 2026 US Cutoffs & Dec 10–11 Network / Support Notices
Pulled directly from `https://www.prodigi.com/christmas-delivery-dates/` JSON, `https://www.prodigi.com/network-status/` (Last updated **10 December 2026**), Prodigi Dashboard Beamer notice (**10 December 2026**), and **Prodigi Support email `1a264c54b1949169`** (`Fri, 11 Dec 2026 10:53:17 UTC / 12:53 AM HST`, *"Important: Christmas last order dates and 2027 product prices"*):

| Product Category | Prodigi US Production SLA | Dec 10 Live USA Lab Status | Official US `Standard` Cutoff | Official US `Standard Plus` Cutoff | Official US `Express` Cutoff | Official US `Overnight` Cutoff |
|---|---|---|---|---|---|---|
| **Fine Art Prints (`GLOBAL-FAP`, `GLOBAL-HPR`)** | **24–72 hours** *(verified: ~1.5–2 bus. days on `ord_15001000`)* | **Normal (NO US delay)** · Shipping: **`Good`** | **Sun, Dec 13** | **Tue, Dec 15** | **Thu, Dec 17** | **Mon, Dec 21** |
| **Classic Framed Prints (`GLOBAL-CFP`)** | **96 hours (4 bus. days)** + **1–2 day current delay** = **5–6 bus. days** | **`Some impact` — 1–2 day framing delay (Charlotte)** | **Mon, Dec 14** | N/A | **Mon, Dec 14** *(confirmed Dec 11 email `1a264c54b1949169`)* | **Mon, Dec 14** *(confirmed Dec 11 email `1a264c54b1949169`)* |

- **Dec 11 Prodigi Support Confirmation (`1a264c54b1949169`):** Reaffirms US Charlotte Frames & Canvas Express/Overnight cutoff = **Monday 14 December**, confirms *"Published last order dates for all other products remain unchanged"* (keeping Unframed Fine Art Express at **Thu Dec 17**, Standard **Sun Dec 13**, Std Plus **Tue Dec 15**, Overnight **Mon Dec 21**), and explicitly notes that orders placed after those dates *"will still be produced and shipped... We can't guarantee it, though"* (aligned with Pathfindr's honest non-guarantee copy).
- **2027 Pricing & Shipping Note (Post-Christmas Planning — `1a264c54b1949169`):** Effective **Friday, January 1, 2027**, Prodigi raises walkup prices ~**5%** on **framed prints, framed canvas, and hardcover photo books** (**unframed fine art prints remain unchanged**; Prodigi Pro keeps its 15% discount). In **January 2027**, Prodigi will also transition shipping from legacy category tiers to a **weight-and-dimension pricing model** — re-audit `commerce.cjs` margins and retail floors before Q1 2027 framed promos.
- **Official US Carrier 2026 Holiday Deadlines (Reference for Dispatch Dates):**
  - **USPS (Dec 25 target):** Lower 48 Ground Advantage `Thu Dec 17`, Priority Mail `Fri Dec 18`, Priority Mail Express `Sat Dec 19`. **Hawaii/Alaska:** Priority Mail `Fri Dec 18`, Priority Mail Express `Sat Dec 19`; **USPS Ground Advantage to HI takes 10+ days (no cutoff — NEVER use Ground for HI!)**.
  - **UPS (Dec 24 target):** **UPS 3 Day Select `Mon Dec 21`**, UPS 2nd Day Air `Tue Dec 22`, UPS Next Day Air `Wed Dec 23`. *(UPS non-contiguous AK/HI air transit adds 1–2 business days buffer in peak week.)*
  - **FedEx (Dec 24 target):** Ground 3-day `Mon Dec 21`, Express Saver / 2Day `Mon Dec 21 / Tue Dec 22`, Priority Overnight `Wed Dec 23`.
- **US Lab Holiday Closures:** Closed **Fri, Dec 25, 2026** and **Fri, Jan 1, 2027** (reduced hours Thu Dec 24).

### B. Exact December 2026 Calendar Math Table (Verified via `cal 12 2026` / Python `datetime`)

**December 2026 Day-of-Week Reference:**  
`Thu 10` · `Fri 11` · `Sat 12 (wknd)` · `Sun 13 (wknd)` · `Mon 14` · `Tue 15` · `Wed 16` · `Thu 17` · `Fri 18` · `Sat 19 (wknd)` · `Sun 20 (wknd)` · `Mon 21` · **`Tue 22 (Target)`** · **`Wed 23 (Target)`** · `Thu 24 (Xmas Eve)` · `Fri 25 (Christmas)`

| Product & Shipping Tier | Destination | Customer Orders By (HST / EST) | Kyle Approves Hold By | Production Days (Excl. Wknds) | Est. Dispatch Date | Carrier Transit (Excl. Wknds) | Est. Arrival Window | Meets Dec 22–23? |
|---|---|---|---|---|---|---|---|---|
| **Unframed + Express (`UPS 3 Day Select`)** | **US Mainland** | **Wed Dec 16, 6:00 PM HST** (11:00 PM EST) | Thu Dec 17, 7:00 AM HST (12:00 PM EST) | 2 bus. days (Thu 17 – Fri 18) | **Fri Dec 18** (or Mon Dec 21 AM) | 2–3 bus. days (Mon 21 – Wed 23) | **Tue Dec 22 – Wed Dec 23** | **YES (Drop-Dead Safe Cutoff)** |
| **Unframed + Express (`UPS 3 Day Select`)** | **US Mainland** | **Thu Dec 17, 9:00 AM HST** (2:00 PM EST) | Thu Dec 17, 10:00 AM HST | 2 bus. days (Fri 18 – Mon 21) | **Mon Dec 21** | 3 bus. days (Tue 22 – Thu 24) | **Wed Dec 23 – Thu Dec 24** | **Borderline (Christmas Eve risk)** |
| **Unframed + Express (`UPS 3 Day Select`)** | **Hawaii (Maui / HI)** | **Tue Dec 15, 11:59 PM HST** | Wed Dec 16, 7:00 AM HST | 2 bus. days (Wed 16 – Thu 17) | **Thu Dec 17 – Fri Dec 18** | 3–4 bus. days air to HI (Fri 18 / Mon 21 – Wed 23) | **Tue Dec 22 – Wed Dec 23** | **YES (HI Drop-Dead Safe Cutoff)** |
| **Unframed + Standard** | **US Mainland** | **Sat Dec 12, 11:59 PM HST** | Sun Dec 13, 12:00 PM HST | 2 bus. days (Mon 14 – Tue 15) | **Tue Dec 15 – Wed Dec 16** | 3–5 bus. days (Wed 16 – Wed 23) | **Mon Dec 21 – Wed Dec 23** | **YES (Prodigi Std cutoff Sun Dec 13)** |
| **Unframed + Overnight (Optional Last-Call)** | **US Mainland** | **Fri Dec 18, 12:00 PM HST** (5:00 PM EST) | Fri Dec 18, 2:00 PM HST | 1–2 bus. days (Mon 21 – Tue 22) | **Mon Dec 21 – Tue Dec 22** | 1 bus. day air | **Tue Dec 22 – Wed Dec 23** | **YES (Prodigi Overnight cutoff Mon Dec 21)** |
| **Classic Framed (Std or Express)** | **US Mainland** | **Sun Dec 13, 6:00 PM HST** (11:00 PM EST) | Mon Dec 14, 7:00 AM HST | **5–6 bus. days** (4d SLA + 1–2d Charlotte delay: Mon 14 – Mon 21) | **Fri Dec 18 – Mon Dec 21** | 2–3 bus. days (Express) / 3–5d (Std) | **Tue Dec 22 – Thu Dec 24** | **TIGHT (Hard Prodigi cap Mon Dec 14)** |
| **Classic Framed (Express)** | **Hawaii (HI)** | **Sat Dec 12, 6:00 PM HST** | Sun Dec 13, 12:00 PM HST | **5–6 bus. days** (Mon 14 – Mon 21) | **Fri Dec 18 – Mon Dec 21** | 3–4 bus. days air to HI | **Wed Dec 23 – Thu Dec 24** | **HIGH RISK (Recommend Unframed for HI)** |

---

## 4. Unit Economics — Absorbing Priority / 3-Day Express Shipping ("Off the Top End")

All figures below are verified in Python using exact inputs:
- **Pre-Tax Net GP:** `Customer Pre-Tax Subtotal - Prodigi Pre-Tax Cost - Pre-Tax Stripe Fee (2.9% + $0.30)`.
- **Tax-Adjusted Net GP (True Cash Contribution Margin):** Prodigi charges US sales tax by ship-to state unless Pathfindr files a valid state resale certificate (verified on Invoice `PWI-1786981`: **4.5% HI GET** on `$106.85` = `$4.81`!). In addition, Stripe (`automatic_tax: { enabled: true }` in [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L221)) charges its **2.9% processing fee on customer-collected sales tax** (`+$0.18` HI / `+$0.34` CA on `$139`), which is NOT refunded when Pathfindr remits 100% of collected sales tax to the state.
- Therefore: `Tax-Adjusted Net GP = Customer Pre-Tax Subtotal - Prodigi Pre-Tax Cost - Prodigi Supplier Tax - Total Stripe Fee (2.9% × (Subtotal + Customer Tax) + $0.30)`.
- Excludes Meta ad spend (CAC).

### A. Complete SKU Margin Matrix (Baseline Standard vs. Pre-Tax & Tax-Adjusted Free 3-Day Express)

| Product SKU (Live Studio & Custom Editions) | Retail Item Price | Baseline Standard Net GP (Pre-Tax) | **Free 3-Day Express Pre-Tax GP** *(Mainland CSV+Pk / HI Ceiling)* | **Free 3-Day Express Tax-Adjusted GP — Mainland (CA 8.5% Tax)** *(incl. Prodigi Tax + Stripe Tax Drag)* | **Free 3-Day Express Tax-Adjusted GP — Hawaii (4.5% HI GET)** *(incl. Prodigi Tax + Stripe Tax Drag)* | Privacy.com `020_print_funding` Cap (`+$1`) vs. Actual Prodigi Charge (Decline Proof) |
|---|---:|---:|---:|---:|---:|---|
| **Maui Relief 36×24 Unframed Fine Art** *(HERO)* | **$139.00** | **$95.77** (68.9%) | **$91.67** (65.9%) / **$85.82** (61.7%) | **$87.67 (63.1%)** *($88.01 after -$3.66 Prodigi tax; -$0.34 Stripe tax)* | **$83.44 (60.0%)** *($83.62 after -$2.20 Prodigi tax; -$0.18 Stripe tax)* | Cap **$44.00** vs CA **$46.66** / HI **$51.05** -> **DECLINE** |
| **Maui Relief 36×24 Unframed Cotton Rag** | **$169.00** | **$105.90** (62.7%) | **$101.80** (60.2%) / **$95.95** (56.8%) | **$96.11 (56.9%)** *(-$5.27 Prodigi tax; -$0.42 Stripe tax)* | **$92.68 (54.8%)** *(-$3.05 Prodigi tax; -$0.22 Stripe tax)* | Cap **$63.00** vs CA **$67.27** / HI **$70.90** -> **DECLINE** |
| **Haleakalā 36×42 Unframed Fine Art** | **$149.00** | **$102.88** (69.0%) | **$99.88** (67.0%) / **$94.53** (63.4%) | **$95.73 (64.2%)** *(-$3.78 Prodigi tax; -$0.37 Stripe tax)* | **$92.09 (61.8%)** *(-$2.24 Prodigi tax; -$0.20 Stripe tax)* | Cap **$46.00** vs CA **$48.28** / HI **$52.09** -> **DECLINE** |
| **Haleakalā 24×28 Unframed Fine Art** | **$109.00** | **$72.58** (66.6%) | **$65.54** (60.1%) / **$59.69** (54.8%) | **$61.87 (56.8%)** *(-$3.40 Prodigi tax; -$0.27 Stripe tax)* | **$57.49 (52.7%)** *(-$2.06 Prodigi tax; -$0.14 Stripe tax)* | Cap **$41.00** vs CA **$43.40** / HI **$47.91** -> **DECLINE** |
| **South/West Maui 20×28 Unframed Fine Art** | **$99.00** | **$62.87** (63.5%) | **$55.83** (56.4%) / **$49.98** (50.5%) | **$52.18 (52.7%)** *(-$3.40 Prodigi tax; -$0.25 Stripe tax)* | **$47.79 (48.3%)** *(-$2.06 Prodigi tax; -$0.13 Stripe tax)* | Cap **$41.00** vs CA **$43.40** / HI **$47.91** -> **DECLINE** |
| **South/West Maui 20×28 Unframed Cotton** | **$129.00** | **$83.01** (64.3%) | **$75.96** (58.9%) / **$70.11** (54.3%) | **$71.47 (55.4%)** *(-$4.17 Prodigi tax; -$0.32 Stripe tax)* | **$67.47 (52.3%)** *(-$2.47 Prodigi tax; -$0.17 Stripe tax)* | Cap **$50.00** vs CA **$53.17** / HI **$57.32** -> **DECLINE** |
| **Maui Relief 36×24 Classic Framed** *(AVOID FREE EXP)* | **$265.00** *(+$37.05 Std)* | **$175.94** (58.2%) | **$109.51** (41.3%) / **$99.96** (37.7%) | **$96.32 (36.3%)** *(-$12.54 Prodigi tax; -$0.65 Stripe tax)* | **$92.55 (34.9%)** *(-$7.07 Prodigi tax; -$0.34 Stripe tax)* | Cap **$149.00** vs CA **$160.04** / HI **$164.12** -> **DECLINE** |
| **South/West Maui 20×28 Classic Framed** *(AVOID FREE EXP)* | **$195.00** *(+$34.85 Std)* | **$128.03** (55.7%) | **$71.54** (36.7%) / **$64.19** (32.9%) | **$61.07 (31.3%)** *(-$9.99 Prodigi tax; -$0.48 Stripe tax)* | **$58.32 (29.9%)** *(-$5.62 Prodigi tax; -$0.25 Stripe tax)* | Cap **$119.00** vs CA **$127.49** / HI **$130.47** -> **DECLINE** |
| **Custom Maui Map 18×24 Unframed** *(comparison)* | **$89.00** | **$55.17** (62.0%) | **$48.12** (54.1%) / **$42.27** (47.5%) | **$44.67 (50.2%)** *(-$3.23 Prodigi tax; -$0.22 Stripe tax)* | **$40.18 (45.1%)** *(-$1.97 Prodigi tax; -$0.12 Stripe tax)* | Cap **$39.00** vs CA **$41.23** / HI **$45.82** -> **DECLINE** |
| **Custom Maui Atlas 18×24 Unframed** *(comparison)* | **$99.00** | **$64.88** (65.5%) | **$57.83** (58.4%) / **$51.98** (52.5%) | **$54.35 (54.9%)** *(-$3.23 Prodigi tax; -$0.25 Stripe tax)* | **$49.88 (50.4%)** *(-$1.97 Prodigi tax; -$0.13 Stripe tax)* | Cap **$39.00** vs CA **$41.23** / HI **$45.82** -> **DECLINE** |

*(Optional Free Overnight on Hero $139 36×24 Unframed Fine Art: Pre-tax GP = **$76.72 (55.2%)** on `$57.95` supplier cost; CA 8.5% tax-adjusted = **$71.45 (51.4%)** after `-$4.93` Prodigi tax & `-$0.34` Stripe tax drag; HI 4.5% tax-adjusted = **$73.93 (53.2%)** after `-$2.61` Prodigi tax & `-$0.18` Stripe tax drag.)*

### B. Stacking & Multi-Unit Insights (With Crucial Single-Item Cart Caveat)
- **Do NOT stack `MAHALO20` (20% off) or `AQUAADVENTURE` (25% off) with Free 3-Day Express:**
  - If `MAHALO20` leaks (`studio.html:98`, `campaign.js:8`, `commerce.cjs:47-50`), the $139 Maui Relief print drops to `$111.20`, slashing tax-adjusted Net GP to **$60.74 (54.6%)** Mainland CA or **$56.48 (50.8%)** Hawaii — sacrificing **~$27/order** in Meta CAC headroom.
  - If `AQUAADVENTURE` (25% off -> `$104.25`) is applied, tax-adjusted Net GP falls to **$54.01 (51.8%)** Mainland CA or **$49.74 (47.7%)** Hawaii (**-$33.70/order**!).
  - Keeping retail at **$139 with Free 3-Day Express Shipping ($21–$27 value included)** preserves **$83.44–$87.67** fully-loaded cash margin per sale to fund Meta CAC.
- **Multi-Print `$0` Shipping Caveat (`D3` — Manual/Concierge API Orders ONLY!):**
  - Both `prodigi-madeinusa.csv` (`Plus one shipping price = $0.00`) and Invoice `PWI-1786981` (4 prints shipped for 1 shipping fee) confirm Prodigi adds **$0.00** shipping for extra rolled prints in the same shipment.
  - **HOWEVER, `/prints/studio` currently has NO shopping cart and NO quantity selector** — [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L61) hardcodes `copies: 1` and [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L216) hardcodes `quantity: 1`.
  - Therefore, a web shopper buying 2 prints must complete **2 separate Stripe checkouts -> 2 separate Prodigi orders -> 2× shipping charges**. The `$0` additional-print shipping economics (e.g., 2 × $139 = `$278` yielding **$198.42 (71.4%, CA 8.5% tax)** or **$195.24 (70.2%, HI 4.5% tax)** tax-adjusted net GP) apply **ONLY to manual / phone / email / concierge multi-print API orders** submitted by Kyle (such as `ord_15001000`), NOT to standard self-serve web checkouts unless a quantity selector/cart is built.

---

## 5. Grounded Audience & Holiday Flash Positioning Research

### A. Audience 1 — Last-Minute Holiday Gift Shoppers (US Mainland)
- **Market Grounding (NRF 2026 Holiday Consumer Data):** While ~42% begin shopping early, a massive cohort finishes deep in December where **free shipping and fast/expedited delivery** replace price discounts as the primary conversion trigger. Roughly **50% of online shoppers abandon carts** when free shipping is unavailable, and buyers pivot sharply to expedited shipping once mid-December standard cutoffs close.
- **Positioning Angle:** Lead with **zero-friction arrival certainty** (honest, no fake guarantees): *"Still need an unforgettable gift before Christmas? Free 3-Day Express Shipping (UPS 3 Day Select) included on 36×24 Maui Relief Prints. Order by Wed, Dec 16."* Emphasize ready-to-frame standard dimensions (`36×24`, `20×28`) that drop straight into any local frame store or Michaels/Target frame before Christmas morning.

### B. Audience 2 — Hawaii Tourists & Past Maui Visitors (Warm + West Coast Prospecting)
- **Market Grounding (Hawaii DBEDT / HTA 2025–2026 Visitor Data + Pathfindr First-Party Assets):**
  - **U.S. West (California, Washington, Oregon)** dominates Maui arrivals (direct flights from LAX, SFO, OAK, SJC, SAN, SEA, PDX), and **80%–85% of U.S. West visitors are repeat visitors** with high household incomes and strong daily spend (**$265–$340+/day**).
  - Pathfindr already holds a verified **495-contact past Maui boat-trip guest Custom Audience** ([meta-custom-audience-maui-guests.csv](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/launch/meta-custom-audience-maui-guests.csv)) that can be seeded directly in Meta Ads (plus Lookalike/geo targeting in CA, WA, OR, CO, AZ, TX).
- **Positioning Angle:** Nostalgia + cartographic authenticity. Highlight real landmarks from their trip (Haleakalā crater, Road to Hāna, Kīhei, Wailea, Mākena, Kāʻanapali, Kapalua, Molokini seafloor contours) built from **17 real 1954–1957 USGS historic surveys + 3D NOAA multibeam ocean bathymetry** — a museum-grade centerpiece for the living room or office, available in 3 distinct colorways (`Archival`, `Orange Sunshine`, `Rosewood`).

### C. Audience 3 — Hawaii Locals (Maui, Oʻahu & Neighbor Islands)
- **Market Grounding:** Hawaii residents face chronic holiday shipping pain — **USPS Ground Advantage takes 10+ days** and many mainland e-commerce brands charge punitive $30–$60 Hawaii shipping surcharges or exclude HI from free shipping. Including **Free 3-Day Air Express (`UPS 3 Day Select`, verified on Kyle's Dec 10 Kihei order)** directly to Hawaii addresses is a massive local differentiator!
- **Positioning & Brand Guardrails (per [MARKETING.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/launch/MARKETING.md)):**
  - Use authentic local geography (`South Maui: Kīhei · Wailea · Mākena`, `West Maui: Kapalua · Kāʻanapali · Lāhainā`, `Haleakalā Crater 1978 USGS Geology`, `Full Island Maui 36×24`).
  - Honest origin wording: **"Locally owned, designed in Kīhei, Maui — printed on archival paper at our US fine-art lab and flown 3-day air to Hawaiʻi at no extra charge."** (Never imply Native Hawaiian ownership or on-island physical printing.)
  - Enforce the **Tue, Dec 15 (11:59 PM HST)** Hawaii cutoff in HI-targeted ad sets to preserve a 1–2 day outer-island air buffer.
