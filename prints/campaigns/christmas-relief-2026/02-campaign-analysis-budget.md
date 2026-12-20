# Pathfindr Christmas 2026 Flash Campaign — Performance Audit, Statistical Reality Check, Unit Economics & $160 Budget Plan

**Prepared:** December 10, 2026 (HST, Hawaii) · **Revised:** Dec 11, 2026 8:48 AM HST (Post-QA Audit, `D9` Owner Phone Approval & `12:00 PM HST` Launch Sync)  
**Account Audited:** Pathfindr Maps (`act=4559503117619899`, Business `1078634744767618`, Timezone: HST, Currency: USD)  
**Primary Sources Verified:**
- Live Meta Ads Manager CSV exports (Nov 10, 2023 – Dec 10, 2026): Campaigns, Ad Sets, Ads + [01-meta-campaigns-history.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/01-meta-campaigns-history.png)
- Live Meta Events Manager (`Pathfindr Prints | Purchases`, Pixel ID `2536987270098224`) & Billing/Limits audit (`meta-hermes-ops`)
- Live Prodigi API quotes, `prodigi-madeinusa.csv`, Paid Invoice `PWI-1786981` (`ord_15001000`), and Dec 10 Prodigi Christmas Cutoffs ([01-research-shipping-prodigi.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/01-research-shipping-prodigi.md))
- Creative & copy package aligned 100%: [03-ad-copy-and-creatives.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/03-ad-copy-and-creatives.md)
- Storefront, funding & server commerce code: [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs), [funding.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/funding.cjs), [020_print_funding.sql](file:///Users/bradleyarakaki/Desktop/Pathfindr/supabase/migrations/020_print_funding.sql), [studio-editions.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio-editions.js), [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html), [studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js), [ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js), [campaign.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaign.js)
- Cross-account Gmail Privacy.com receipts (`submerg5d@gmail.com`) & Prodigi billing (`pathfindr.game@gmail.com`)

---

## Executive Decision Summary

| Decision Parameter | Exact Verified Recommendation | Why |
|---|---|---|
| **Verdict on Prior Campaign** | **Run a disciplined `$160` Christmas flash test (cap `$200` only if `>= 2` sales by Mon Dec 14).** | The `n = 1` click -> phone call -> cash sale **cannot statistically prove scalable ROAS** (Clopper-Pearson 95% CI on CVR is `0.054%–11.29%`), **but** the `Maui Geology` relief creative crushed every engagement metric (**3.79% link CTR [Wilson 95% CI: 2.86%–5.01%], $0.75 CPC, $0.88/LPV, 85.1% LPV/click**) and proved real cold-traffic willingness to pay. |
| **Total Budget** | **`$160.00` Lifetime** (`$167.54` billed w/ 4.712% Maui GET) · Max scale: **`$200.00`** | Cleanly funds ~170–200 landing page views across 5.25 active days; **2 hero print sales ($278 rev) break even on `$167.54` ad spend + GET even AFTER Prodigi supplier sales tax & Stripe fees on customer tax (`+$3.57` fully-loaded blended net; `+$9.95` pre-supplier-tax)** — plus upside from high-ticket 2027 custom map commission consultations (`808-250-7337`). |
| **Ad Set Split & Exact Cutoffs (HST)** | **1. US Mainland (excl. HI): `$112.00` Lifetime** (`Fri Dec 11 12:00 PM` -> **`Wed Dec 16 6:00 PM HST`**, 5.25d, ~$21.33/d)<br>**2. Hawaiʻi Locals: `$48.00` Lifetime** (`Fri Dec 11 12:00 PM` -> **`Tue Dec 15 11:59 PM HST`**, 4.50d, ~$10.67/d)<br>*(Bump start time to `Now + 15 min` if publishing after 11:45 AM HST!)* | Respects Prodigi's official **Thu Dec 17** Unframed Express cutoff + Kyle's mandatory order-review hold + 1-day extra HI air buffer, avoids past-start-time errors on Friday morning, and averages **`$32.00/day`** (safely under Meta's **`$65.17/day` DSL**). |
| **Hero Offer** | **Unframed Maui Relief & Geology Prints ($99–$169; Flagship 36×24 at $139) + FREE 3-Day Express Shipping (`UPS 3 Day Select`)** | Costs only **`+$4.10` to `+$9.95`** over already-included US Standard shipping on the `$139` hero print, retaining **`$83.44–$87.67` fully-loaded net GP (60.0%–63.1% after Prodigi supplier tax & Stripe tax fee; Break-Even ROAS `1.59x–1.67x`)** (`$85.82–$91.67` pre-supplier-tax). |
| **Hard "Do Not Do" Rules** | **1. DO NOT absorb Free Express on Framed Prints.**<br>**2. DO NOT stack `MAHALO20` / `AQUAADVENTURE` coupons.**<br>**3. DO NOT run standalone retargeting on the 495-guest list.** | 1. Prodigi's Dec 10 Charlotte framing backlog capped Framed cutoffs at **Mon Dec 14** across ALL tiers + burns `-$66` to `-$76` margin.<br>2. Stacking cuts `$139` fully-loaded GP down to `$56.48–$60.75`.<br>3. Standalone 495-guest ad set suffered **$98.46 CPM / 17 reach / 0 clicks**. |
| **Hard Pre-Launch Blockers** | **1. Meta Account Cap (`$97.14/$100` — `$2.86` left!).**<br>**2. Vercel 13-function deploy cap (`api/` has 13 files vs 12 Hobby limit).**<br>**3. Privacy.com `$1.00` buffer crash & `ord_15001000` mutex collision (`020_print_funding.sql:18` + `funding.cjs:15`).**<br>**4. `commerce.cjs` `'Standard'`->`'Express'` + disable `MAHALO20` stacking (`studio.html:98`, `commerce.cjs:47-50`).**<br>**5. `studio.html` static H1/OG tags** *(Note: `D9` phone `808-250-7337` in cold ads is now **OWNER-APPROVED** for 2027 custom map commission & multi-print concierge calls!).* | See Section 6 for the exact 9-point pre-launch engineering & billing checklist. **Zero ad dollars may run until Blockers #1–#5 are cleared.** |

---

## 1. Full Audit of Historical Meta Ads Performance (Verified Live CSVs)

All three historical campaigns on `act=4559503117619899` are currently **Off / Inactive**. Total lifetime ad spend across the account in Meta Ads Manager CSV exports is **`$97.14`** pre-tax (**`$101.72`** with 4.712% Maui General Excise Tax).

**Transparent Meta Billing Reconciliation (CSV vs. Gmail Receipts):**
- **Meta CSV Lifetime Spend (pre-tax):** `$97.14` (`$101.72` including 4.712% Maui GET, confirmed by Meta's current pending balance of `$10.14 + $0.48 tax = $10.62`, i.e., `4.73%` rounded).
- **Verified Privacy.com `FACEBK` Gmail Alerts (`submerg5d@gmail.com`):** `$12.56` (Sep 8–9: `$2.09 × 2 + $4.19 × 2`) + `$41.89` (Dec 8–10: `$7.33 × 3 + $19.90`) = **`$54.45`**.
- **Current Unpaid Pending Balance in Meta Billing:** **`$10.62`** (`$10.14` spend + `$0.48` tax).
- **Unmatched Historical Billing Gap:** `$101.72 - $54.45 - $10.62` = **`$36.65` with GET (`~$35.00` pre-tax)** — representing prior Meta threshold settlements between Nov 30 and Dec 8 billed to the default MasterCard `···· 4373` (or earlier settled transactions outside the 10-message Gmail Privacy.com alert window). **All performance metrics below use the official Meta Ads Manager CSV exports (`$97.14` pre-tax) as the single source of truth.**

### A. Campaign-Level Summary (Lifetime: Sep 6 – Dec 10, 2026)

| Campaign | Dates | Objective & Attribution | Spend | Reach | Impr. | Freq. | CPM | Link Clicks | Link CTR | Link CPC | All Clicks (CTR) | LPVs ($/LPV) | LPV / Click | Meta Reported Purchases |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1. All Islands ABC \| $100 Launch** | Sep 6–11 | Sales / Purchase (7d click / 1d view) | $12.89 | 789 | 832 | 1.05 | $15.49 | 10 | 1.20% | $1.29 | 11 (1.32%) | — | — | 0 |
| **2. Maui Christmas Gifts \| Dec 2026** | Nov 30–Dec 10 | Sales / Purchase (7d click) | $48.95 | 769 | 912 | 1.19 | $53.67 | 26 | 2.85% | $1.88 | 31 (3.40%) | 27 ($1.81) | 103.8%* | 0 |
| **3. Maui Geology Studio \| Dec 2026** | Dec 6–10 | Sales / Purchase (7d click) | **$35.30** | **1,064** | **1,239** | **1.16** | **$28.49** | **47** | **3.79%** | **$0.75** | **60 (4.84%)** | **40 ($0.88)** | **85.1%** | **0** *(+1 offline cash sale)* |
| **Dec 2026 Subtotal (Campaigns 2+3)** | Nov 30–Dec 10 | Sales / Purchase (7d click) | **$84.25** | — | **2,151** | — | **$39.17** | **73** | **3.39%** | **$1.15** | **91 (4.23%)** | **67 ($1.26)** | **91.8%** | **0** *(+1 offline)* |
| **Account Lifetime Total** | Sep 6–Dec 10 | All Sales | **$97.14** | — | **2,983** | — | **$32.56** | **83** | **2.78%** | **$1.17** | **102 (3.42%)** | **67+** | — | **0** *(+1 offline)* |

*\*LPVs slightly exceeding link clicks (27 vs 26) occurs when a clicker reloads or returns to the landing page within the attribution window.*

### B. Ad Set & Ad-Level Forensics (Why `Maui Geology` Crushed Everything Else)

| Ad Set / Ad | Budget Type | Spend | Reach | Impr. | CPM | Link Clicks | Link CTR | Link CPC | LPVs ($/LPV) | Diagnostic Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`Maui Geology \| US West + HI \| 25+`**<br>↳ `V2 \| West Maui Geology 4:5 Hero` | $10/day | **$35.30** | **1,064** | **1,239** | **$28.49** | **47** | **3.79%** | **$0.75** | **40 ($0.88)** | **CLEAR WINNER.** `-45.6%` lower CPM, `+29.3%` higher link CTR, `-57.9%` lower CPC, and `-48.6%` lower Cost/LPV than `Maui Gifts`! |
| **`Maui Gifts \| US West + HI \| 25+ \| Holiday`**<br>↳ `V2 \| Maui Personal Atlas Moss 4:5 Hero` | $10/day | $46.39 | 756 | 886 | $52.36 | 26 | 2.93% | $1.78 | 27 ($1.72) | **Expensive auction.** Good CTR (2.93%), but holiday "custom gift" angle + $52.36 CPM made every visitor 2× pricier than Relief/Geology. |
| **`Maui Gifts \| Warm Guests (495) + Site Visitors \| MAHALO20`**<br>↳ `V2 \| Maui Personal Atlas ... \| Warm 495 Guests` | $5/day | $2.56 | **17** | **26** | **$98.46** | **0** | **0.00%** | — | 0 | **AUDIENCE FAILURE.** Matched size `< 1,000` starved delivery (`17 reach`, `$98.46 CPM`, `0 clicks`). Never run standalone again. |
| **`All Islands \| 8 States including HI + AK \| 25+`**<br>↳ `Ad B \| Keep the Islands Close` (took 94% of spend)<br>↳ `Ad A` ($0.62, 0 clicks) & `Ad C` ($0.10, 0 clicks) | $100 Lifetime (paused early) | $12.89 | 789 | 832 | $15.49 | 10 | 1.20% | $1.29 | — | **Pre-holiday baseline.** Lower Sep CPM ($15.49), but generic 8-island creative got 3× lower CTR (1.20%) than Maui Geology relief (3.79%). |

### C. Pixel, Conversions API (CAPI) & Funnel Forensics

Live Events Manager audit (`Pathfindr Prints | Purchases`, ID `2536987270098224`, 28-day window Nov 12 – Dec 9, 2026) cross-checked against [prints/ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js), [prints/studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js), [prints/studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html), and [prints/server/commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs):

1. **Zero Purchase Signal + No CAPI:**
   - 28-day recorded browser events: **`PageView`: 211**, **`ViewContent`: 182**, **`InitiateCheckout`: 1**, **`AddToCart`: 0**, **`Purchase`: 0 (never fired)**.
   - **Meta Conversions API (CAPI) is NOT connected** — even though [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L87-L127) already implements full server-side `sendMetaCapiPurchase()` with SHA-256 `em`/`zp`/`country` + `fbp`/`fbc` + deduplicated `event_id`! It is simply missing `META_CAPI_ACCESS_TOKEN` in Vercel production env.
2. **Critical Code Discovery — `ViewContent` Fires on Page Load:**
   - In [prints/studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js#L401), `window.PrintAds?.product(initialEd.city, initialEd.id)` fires automatically inside `DOMContentLoaded` (which explains why 211 PageViews produced 182 ViewContents — an 86% ratio!).
   - **Implication:** Optimizing Meta for `ViewContent` on `/prints/studio` is functionally equivalent to optimizing for `Landing Page Views` (clickers, not buyers). That directly guides our Objective choice in Section 4.
3. **Why 67 December Landing Page Views Produced Only `1 InitiateCheckout` Online (Yet 1 Offline Phone/Cash Sale):**
   - Look at [prints/studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L54-L119):
     1. The checkout box displays **`Standard delivery`** (`line 107`) with no Christmas arrival framing and no 3-Day Express messaging. On Dec 6–10, gift shoppers seeing "Standard delivery" from an unfamiliar shop assume it will miss Christmas.
     2. The **`Continue to checkout`** button (`line 117`) is **hard-disabled** until the user manually ticks a confirmation checkbox (`#proof-check`) — even on fixed, non-custom Studio Editions!
     3. There is **zero phone number, local Maui trust badge, or human contact option** on `/prints/studio` (only `help@pathfindr.world` in the footer), forcing high-intent buyers to hunt down Kyle's phone number externally!
     4. `studio.html` renders a stale static `<h1>Haleakalā Crater Geology</h1>` (`line 55`) before JS hydrates `maui-relief-archival` AND omits `og:title` / `og:image` / `og:description` tags, hurting social preview trust.
4. **Hard Billing & Platform Spend Limits (Verified Live):**
   - **Account Spending Limit:** **`$100.00`**, of which **`$97.14` is spent -> ONLY `$2.86` REMAINING!** Meta displays a red shutoff warning. **Must raise to `$275.00` before launching.**
   - **Meta Daily Spending Limit (DSL):** **`$65.17/day`** hard cap. Any daily/lifetime pacing MUST stay safely beneath `$65/day`.

---

## 2. Brutally Honest Statistical Audit: What Does `n = 1` Click -> Phone Call -> Cash Sale Actually Prove?

The owner asked the exact right question: **Was that 1-click -> phone call -> cash sale real signal, or just a lucky anomaly?**

### A. Exact Binomial Confidence Intervals (Verified in Python)

Using exact **Clopper-Pearson** and **Wilson Score** 95% confidence intervals for `k = 1` sale across every defensible denominator:

| Denominator Scope | Observed Clicks / LPVs (`n`) | Observed Conversion Rate (`1/n`) | Wilson 95% CI | **Clopper-Pearson Exact 95% CI** | Observed Cost / Unit | **Implied True CPA (95% CI)** |
|---|---:|---:|---|---|---:|---|
| **Geology Ad Set Link Clicks** (`$35.30`) | 47 | **2.13%** | `0.38% – 11.11%` | **`0.054% – 11.29%`** | $0.75 | **`$6.65 – $1,394.65`** |
| **Geology Ad Set LPVs** (`$35.30`) | 40 | **2.50%** | `0.44% – 12.88%` | **`0.063% – 13.16%`** | $0.88 | **`$6.71 – $1,394.72`** |
| **All Dec 2026 Link Clicks** (`$84.25`) | 73 | **1.37%** | `0.24% – 7.36%` | **`0.035% – 7.40%`** | $1.15 | **`$15.60 – $3,328.27`** |
| **All Dec 2026 LPVs** (`$84.25`) | 67 | **1.49%** | `0.26% – 7.98%` | **`0.038% – 8.04%`** | $1.26 | **`$15.64 – $3,328.33`** |
| **Account Lifetime Link Clicks** (`$97.14`) | 83 | **1.20%** | `0.21% – 6.51%` | **`0.030% – 6.53%`** | $1.17 | **`$17.92 – $3,837.41`** |

### B. Could `n = 1` Be Pure Luck? (Probability Check)

Suppose the *true* underlying conversion rate were deeply unprofitable (`0.2%` or `0.5%` click-to-sale, which at `$0.75–$1.15` CPC implies a disastrous `$150–$575` CPA). How likely would we STILL be to see at least 1 sale purely by random chance?

| Hypothetical True Click-to-Sale CVR | Implied True CPA @ `$0.80` CPC | Probability of Seeing `>= 1` Sale in `47` Geology Clicks | Probability of Seeing `>= 1` Sale in `73` Dec Clicks | Economic Reality |
|---:|---:|---:|---:|---|
| **0.2%** | $400.00 | **9.0%** | **13.6%** | Deeply unprofitable — yet ~1 in 8 chance of seeing 1 lucky sale! |
| **0.5%** | $160.00 | **21.0%** | **30.6%** | Unprofitable (`< break-even`) — yet **nearly 1 in 3 chance** of seeing 1 sale in 73 clicks! |
| **1.0%** | $80.00 | **37.6%** | **52.0%** | Near break-even on `$139` hero print (`$83.44–$87.67` fully-loaded GP) |
| **1.5%** | $53.33 | **50.9%** | **66.8%** | Solidly profitable (`2.6x ROAS`, `+$30–$34` fully-loaded net profit/order) |
| **2.0%** | $40.00 | **61.3%** | **77.1%** | Strong winner (`3.5x ROAS`, `+$43–$48` fully-loaded net profit/order) |

### C. Plain-English Verdict: Separating Statistical Honesty from Real Business Signal

- **What `n = 1` CANNOT prove (be brutally honest):**
  1. It **cannot prove** a reliable CPA or scalable ROAS. A 95% confidence interval spanning `$6.65` to `$1,395+` CPA is statistically indistinguishable from noise on its own. Even if true CVR were an unprofitable `0.5%`, there was still a **30.6% chance** of landing 1 sale across 73 December clicks.
  2. Therefore, **you MUST NOT bet `$1,000+` or scale aggressively on `n = 1`.**
- **What `n = 1` COMBINED WITH the `Maui Geology` creative metrics DOES prove (why a `$160` flash test is smart, asymmetric risk):**
  1. **Proven visual thumb-stop (statistically meaningful at `n = 1,239` impressions):** `3.79%` link CTR (`4.84%` all clicks CTR) and `$0.75` CPC on cold holiday traffic is **2×–3× stronger than standard e-commerce wall-art benchmarks (1.0%–1.5% CTR)**. That engagement signal is NOT `n = 1` — it is `47` link clicks and `60` total clicks out of `1,239` impressions (**Wilson 95% CI for link CTR = `2.86% – 5.01%`** — decisively above average!).
  2. **Proven real-world willingness to pay:** A cold stranger saw the map in their feed, wanted it badly enough to locate Kyle's phone number, picked up the phone, and handed over cash for a high-ticket physical map. Bots and window-shoppers never do that.
  3. **Diagnosed the exact conversion bottleneck:** The buyer didn't reject the product or the price — they bypassed a web checkout that showed *"Standard delivery"* (scary on Dec 8–10!), hid checkout behind a disabled checkbox, and lacked a visible human touchpoint. Fixing **Free 3-Day Express Shipping** + **owner-approved call/text concierge (`808-250-7337`)** directly attacks the exact friction that forced that buyer offline while unlocking high-ticket **2027 custom map commission consultations** and multi-print bundles!
  4. **Asymmetric `$160` risk/reward:** At `$83.44–$87.67` fully-loaded net GP per `$139` print (after Prodigi supplier sales tax AND Stripe's 2.9% fee on customer tax), **just 2 sales break even** on a `$160` flash test (even after 4.712% Maui GET!). Downside is strictly capped at `$160` (`$100` if killed at Checkpoint 2), while upside validates a repeatable holiday acquisition funnel before Dec 16.

---

## 3. Exact Unit Economics: Eating "Free 3-Day Express Shipping" Off the Top End (Pre-Tax & Fully Tax-Loaded)

Every number below is verified in Python against:
- Live Dec 10 `/api/prints?action=quote` responses (`prints/studio-editions.js` + `commerce.cjs`), which **already include** Prodigi's Nov 9–Dec 31 peak surcharges (`+$1.00` rolled ≤40", `+$1.50` rolled >40", `+$2.50` framed ≤40").
- Official `prodigi-madeinusa.csv` (Dec 10, 2026) Express (`UPS 3 Day Select`) & Overnight rates. *(Note: `GLOBAL-FAP-24X28` and `GLOBAL-FAP-36X42` are absent from `prodigi-madeinusa.csv`, so their base Mainland Express figures carry `~` estimate markers; however, `GLOBAL-FAP-36X42` IS verified at the `$26.85` Hawaii Express ceiling on Paid Invoice `PWI-1786981`!)*
- Kyle's actual Dec 10 live Prodigi Invoice `PWI-1786981` (`ord_15001000`, 4 rolled prints to Kihei, HI via `UPS 3 Day Select` = **`$26.85`** total) — **which ALSO proves Prodigi charges US sales tax on supplier invoices (`USA:HI @ 4.5% = $4.81` on `$106.85`) unless a valid US resale certificate is filed!**
- **Two Real Tax Friction Items Included in Fully-Loaded Margins:**
  1. **Prodigi Supplier Sales Tax:** Verified **`4.5%`** on Hawaii orders (`PWI-1786981`), modeled at **`~8.5%`** illustrative California/West Coast Mainland rate (applies to Prodigi item + shipping subtotal until a US resale exemption certificate is filed with Prodigi).
  2. **Non-Recoverable Stripe Fee on Customer Sales Tax:** Stripe collects customer sales tax (`automatic_tax: true`, pass-through to the state), **but Stripe still charges `2.9%` processing on the tax portion** (`-$0.18` on `$139` HI 4.5% tax; `-$0.34` on `$139` CA 8.5% tax).
- **Base Stripe Fee:** `2.9% + $0.30` on customer checkout subtotal (`$0.00` for Cash/Venmo offline sales).

### A. Complete SKU Economics Table (Free 3-Day Express — Pre-Supplier-Tax AND Fully Loaded Post-Tax)

| Product SKU (Live on `pathfindr.world`) | Retail Price | Prodigi Item + Express Ship (Base / HI Max) | Pre-Tax Stripe (`2.9%+$0.30`) | **Pre-Supplier-Tax Free Express GP (Base / HI)** | Prodigi Supplier Tax (`CA ~8.5% / HI 4.5%`) | Stripe `2.9%` on Cust. Tax (`CA / HI`) | **Post-Supplier-Tax GP (CA Base / HI Max)** | **Fully-Loaded Net GP — CA Mainland ($ / %)** | **Fully-Loaded Net GP — HI Max ($ / %)** | **Cash Post-Tax GP (CA / HI)** | **Fully-Loaded Break-Even CPA & ROAS (CA / HI)** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Maui Relief 36×24 Unframed Fine Art** *(HERO)* | **$139.00** | $43.00 / $48.85 *($22 + $21/$26.85)* | $4.33 | $91.67 / $85.82 *(65.9% / 61.7%)* | $3.66 / $2.20 | $0.34 / $0.18 | **$88.01 / $83.62** | **$87.67 (63.1%)** | **$83.44 (60.0%)** | $92.34 / $87.95 | **`$87.67` (1.59x) / `$83.44` (1.67x)** |
| **Maui Relief 36×24 Unframed Cotton Rag** | **$169.00** | $62.00 / $67.85 *($41 + $21/$26.85)* | $5.20 | $101.80 / $95.95 *(60.2% / 56.8%)* | $5.27 / $3.05 | $0.42 / $0.22 | **$96.53 / $92.90** | **$96.11 (56.9%)** | **$92.68 (54.8%)** | $101.73 / $98.10 | **`$96.11` (1.76x) / `$92.68` (1.82x)** |
| **Haleakalā 36×42 Unframed Fine Art** | **$149.00** | `~$44.50` / $49.85 *($23 + `~$21.50`/$26.85)* | $4.62 | `~$99.88` / $94.53 *(67.0% / 63.4%)* | `~$3.78` / $2.24 | $0.37 / $0.19 | **`~$96.10` / $92.29** | **`~$95.73` (64.2%)** | **$92.10 (61.8%)** | `~$100.72` / $96.91 | **`~$95.73` (1.56x) / `$92.10` (1.62x)** |
| **Haleakalā 24×28 Unframed Fine Art** | **$109.00** | `~$40.00` / `~$45.85` *(`~$19` + `~$21`/`~$26.85`)* | $3.46 | `~$65.54` / `~$59.69` *(60.1% / 54.8%)* | `~$3.40` / `~$2.06` | $0.27 / $0.14 | **`~$62.14` / `~$57.63`** | **`~$61.87` (56.8%)** | **`~$57.49` (52.7%)** | `~$65.60` / `~$61.09` | **`~$61.87` (1.76x) / `~$57.49` (1.90x)** |
| **South/West Maui 20×28 Unframed Fine Art** | **$99.00** | $40.00 / $45.85 *($19 + $21/$26.85)* | $3.17 | $55.83 / $49.98 *(56.4% / 50.5%)* | $3.40 / $2.06 | $0.24 / $0.13 | **$52.43 / $47.92** | **$52.19 (52.7%)** | **$47.79 (48.3%)** | $55.60 / $51.09 | **`$52.19` (1.90x) / `$47.79` (2.07x)** |
| **South/West Maui 20×28 Unframed Cotton** | **$129.00** | $49.00 / $54.85 *($28 + $21/$26.85)* | $4.04 | $75.96 / $70.11 *(58.9% / 54.3%)* | $4.17 / $2.47 | $0.32 / $0.17 | **$71.79 / $67.64** | **$71.47 (55.4%)** | **$67.47 (52.3%)** | $75.83 / $71.68 | **`$71.47` (1.80x) / `$67.47` (1.91x)** |
| **Maui Relief 36×24 Classic Framed** *(DO NOT SUBSIDIZE)* | **$265.00** *(Std: $302.05)* | $147.50 / $157.05 *($80 + $67.50/$77.05)* | $7.99 | $109.51 / $99.96 *(41.3% / 37.7%)* | $12.54 / $7.07 | $0.65 / $0.35 | $96.97 / $92.89 | $96.32 (36.3%) | $92.54 (34.9%) | $104.96 / $100.88 | $96.32 (2.75x) / $92.54 (2.86x) |
| **South/West Maui 20×28 Classic Framed** *(DO NOT SUBSIDIZE)* | **$195.00** *(Std: $229.85)* | $117.50 / $124.85 *($60 + $57.50/$64.85)* | $5.96 | $71.54 / $64.19 *(36.7% / 32.9%)* | $9.99 / $5.62 | $0.48 / $0.25 | $61.55 / $58.57 | $61.07 (31.3%) | $58.32 (29.9%) | $67.51 / $64.53 | $61.07 (3.19x) / $58.32 (3.34x) |
| *Custom Maui Map 18×24 Unframed (ref.)* | $89.00 | $38.00 / $43.85 *($17 + $21/$26.85)* | $2.88 | $48.12 / $42.27 *(54.1% / 47.5%)* | $3.23 / $1.97 | $0.22 / $0.12 | $44.89 / $40.30 | $44.67 (50.2%) | $40.18 (45.1%) | $47.77 / $43.18 | $44.67 (1.99x) / $40.18 (2.22x) |
| *Custom Maui Atlas 18×24 Unframed (ref.)* | $99.00 | $38.00 / $43.85 *($17 + $21/$26.85)* | $3.17 | $57.83 / $51.98 *(58.4% / 52.5%)* | $3.23 / $1.97 | $0.24 / $0.13 | $54.60 / $50.01 | $54.36 (54.9%) | $49.88 (50.4%) | $57.77 / $53.18 | $54.36 (1.82x) / $49.88 (1.98x) |

*(Baseline Standard-shipping pre-supplier-tax GP for reference: Maui Relief 36×24 Fine Art `$95.77` [68.9%], Cotton `$105.90` [62.7%], Haleakalā 36×42 `$102.88` [69.0%], Haleakalā 24×28 `$72.58` [66.6%], South/West 20×28 Fine Art `$62.87` [63.5%], Framed 36×24 at `$302.05` `$175.94` [58.2%].)*

### B. Four Crucial Margin & Storefront Reality Takeaways

1. **Eating 3-Day Express on Unframed 36×24 Maui Relief ($139) remains a strong margin winner even fully tax-loaded:**
   - Because Pathfindr *already* includes US Standard shipping (`$16.90` live) in the `$139` price ([commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L151)), upgrading to `UPS 3 Day Select` (`$21.00` Mainland base to `$26.85` verified HI ceiling) costs only **`+$4.10` to `+$9.95`** incremental per order.
   - Even **after** Prodigi supplier sales tax (`$3.66` CA / `$2.20` HI) AND Stripe's 2.9% fee on customer tax (`$0.34` CA / `$0.18` HI), you retain **`$87.67` (63.1%, BE ROAS `1.59x`)** on Mainland orders and **`$83.44` (60.0%, BE ROAS `1.67x`)** on Hawaii orders! Target CPA for a healthy `2.5x ROAS` on `$139` is **`$55.60`** (leaving `+$27.84–$32.07` fully-loaded net profit per sale).
2. **NEVER absorb Express Shipping on Framed Prints:**
   - Prodigi's Dec 10 Charlotte framing backlog (`1–2 day delay`) moved Framed Express & Overnight cutoffs forward to **Mon Dec 14** (identical to Standard!). Absorbing `$57.50–$77.05` Framed Express destroys **`$56.49–$75.98`** pre-tax (and drops fully-loaded margin to `29.9%–36.3%`, BE ROAS `2.75x–3.34x`) while adding **zero extra cutoff days**.
3. **DO NOT stack `MAHALO20` (20% off) or `AQUAADVENTURE` (25% off) with Free 3-Day Express — AND FIX THE CODE LEAK:**
   - Stacking `MAHALO20` on the `$139` hero print drops revenue to `$111.20` (base Stripe `$3.52`), cutting fully-loaded net GP down to **`$60.75` (54.6%)** Mainland CA / **`$56.48` (50.8%)** HI (`$64.68 / $58.83` pre-supplier-tax) — throwing away **`$26.92–$26.96/order`** in ad-spend headroom!
   - **Code Leak Found:** [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L98) currently displays `placeholder="MAHALO20"` right in the promo box, [campaign.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaign.js#L8) & [studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js#L18) auto-apply `MAHALO20`, and [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L47-L50) applies 20%–25% server-side discounts on Studio Editions! **Must remove the `MAHALO20` placeholder and gate coupon stacking during the Free Express flash promo.**
4. **Multi-Print Gift Orders (`$0.00` Extra Shipping) — IMPORTANT STOREFRONT CAVEAT:**
   - Verified on `ord_15001000` (4 rolled prints shipped together for 1 `$26.85` fee) and `prodigi-madeinusa.csv` (`+1 rolled print = $0.00`). A 2-print gift order (`2 × $139 = $278`) yields **`$195.24` (HI 4.5%) to `$198.42` (CA 8.5%) fully-loaded net GP (`70.2%–71.4%` margin)** (`$198.79–$204.64` pre-supplier-tax)!
   - **CRITICAL CAVEAT:** `/prints/studio` currently has **NO shopping cart and NO quantity selector** — [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L61) (`copies: 1`) and [L216](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L216) (`quantity: 1`) only support **single-print web checkouts**. Therefore, the `$0.00` additional rolled-print shipping benefit applies **ONLY to manual/concierge multi-print API orders** placed directly by Kyle (like `ord_15001000`), NOT two separate website checkouts! Ad copy must NOT claim automatic multi-print cart checkout without mentioning concierge ordering (or adding a quantity/cart feature first).

---

## 4. Exact $160 Christmas Flash Budget Plan (Dec 11 – Dec 16, 2026)

### A. Why `$160.00` Lifetime Budget (With Conditional `$200.00` Scale Cap)?

- **Remaining safe flight window:** **5.25 days** (`Fri Dec 11 12:00 PM HST` -> `Wed Dec 16 6:00 PM HST` for US Mainland; **4.50 days** -> `Tue Dec 15 11:59 PM HST` for Hawaii).
- **Safe midday start (`12:00 PM HST`):** Starting at `12:00 PM HST` (updated Dec 11 at 8:48 AM HST) gives Kyle a clean ~3-hour morning window to clear pre-launch blockers and publish without hitting Meta's past-start-time error. *(If publishing after 11:45 AM HST, update Start Time to **`Now + 15 min`**.)*
- **Platform safety:** Averages **`$32.00/day`** combined across both Ad Sets (`$21.33/day` Mainland + `$10.67/day` HI) — less than half of Meta's **`$65.17/day` Daily Spending Limit** — while generating an estimated **~190–210 link clicks / ~160–180 landing page views**.
- **Why Lifetime Budget (Ad Set Level, CBO OFF) beats Daily Budget here:**
  1. Enforces **exact hard HST shutoff timestamps** (`Tue Dec 15 23:59 HST` HI / `Wed Dec 16 18:00 HST` Mainland) so ads NEVER accidentally spend past Prodigi's Christmas cutoff while Kyle is working or asleep.
  2. Lets Meta dynamically weight delivery into higher-converting Fri/Sat/Sun evening & Mon–Wed daytime holiday shopping peaks without manual daily tweaking.
  3. Protects the Hawaii budget from being cannibalized by the much larger US Mainland population.

### B. Exact Campaign Architecture (Aligned 100% With `03-ad-copy-and-creatives.md` & `meta-hermes-ops`)

| Level | Exact Setting | Rationale |
|---|---|---|
| **Campaign Name** | `Pathfindr \| Maui Relief Christmas Express \| Dec 2026` | Clean separation from paused Nov/Dec tests |
| **Objective & Optimization** | **Sales -> Website `Purchase`** (`7-day click` attribution) | **Why `Purchase` instead of `ViewContent`?** Because `prints/studio.js` line 401 fires `ViewContent` automatically on `DOMContentLoaded` (making `ViewContent` = `LPV`). `Sales -> Purchase` leverages Meta's cross-advertiser e-commerce buyer graph even at 0 pixel purchases — and already proved `$0.75 CPC / 3.79% CTR / $0.88 LPV` on `Maui Geology`! |
| **Pixel / Dataset** | `Pathfindr Prints \| Purchases` (`2536987270098224`) | Wire `META_CAPI_ACCESS_TOKEN` in Vercel before launch so the first paid order feeds server-side CAPI immediately. |
| **CBO (Advantage+ Campaign Budget)** | **OFF** (use Ad Set Lifetime Budgets) | Required to enforce different hard end dates (`Dec 15` HI vs `Dec 16` Mainland) and prevent geo cannibalization. |
| **Ad Set 1 (70% = `$112.00` Lifetime)** | **`US Mainland \| Maui Relief Free 3-Day Express \| 28+`**<br>Start: **`Fri, Dec 11, 2026 · 12:00 PM HST`** *(or `Now + 15 min` if published after 11:45 AM HST)*<br>End: **`Wed, Dec 16, 2026 · 06:00 PM HST`** (11:00 PM EST)<br>Avg Pace: `~$21.33/day` (5.25 days)<br>Geo: **United States EXCLUDING Hawaii**<br>Audience: **Advantage+ Audience**, Age `28–65+`, All Genders. **Suggestions:** `Maui Photo Guests \| 495 \| Dec 2026` (`120251703191780718`) + Hawaii/Maui travel, national parks, topographic maps/cartography, interior design/wall art interests.<br>**Ads (3):** `Ad 1A` (`mainland_hero_multi`), `Ad 1B` (**6-Card Swipeable Studio Edition Carousel**, `mainland_carousel_<edition>`), `Ad 1C` (`mainland_room_scale`). | Separates Mainland Dec 16 cutoff from HI Dec 15 cutoff. Uses the 495-guest custom audience properly as an Advantage+ *seed* (avoiding the `$98.46 CPM` standalone failure). 3 ads concentrate `$112` without starving delivery. |
| **Ad Set 2 (30% = `$48.00` Lifetime)** | **`Hawaii Locals \| Maui Relief Free 3-Day Air \| 25+`**<br>Start: **`Fri, Dec 11, 2026 · 12:00 PM HST`** *(or `Now + 15 min` if published after 11:45 AM HST)*<br>End: **`Tue, Dec 15, 2026 · 11:59 PM HST`**<br>Avg Pace: `~$10.67/day` (4.50 days)<br>Geo: **State of Hawaii (Maui, Oʻahu, Kauaʻi, Hawaiʻi Island)**<br>Audience: **Advantage+ Audience**, Age `25–65+`, All Genders. **Suggestions:** `Maui Photo Guests \| 495 \| Dec 2026`.<br>**Ads (2 active in draft — 3rd optional):** `Ad 2A` (`hi_hero_multi`), `Ad 2C` (`hi_room_scale`) *(optional `Ad 2B` 6-Card Carousel if budget scales; 2 ads keeps `$48` tightly focused!)*. | Captures Hawaii's acute shipping pain ("No punitive mainland shipping fees — Free 3-Day Air Express to HI!"), stops 18h earlier for HI air transit buffer, and prevents over-fragmenting `$48` across 3+ ads. |
| **Placements** | **Advantage+ Placements** *(or Manual: FB Feed, IG Feed, IG Stories, IG Reels, FB Reels — exclude Audience Network)* | Matches mobile-first visual discovery where `V2 \| West Maui Geology` hit 3.79% CTR. |
| **Destination & UTM Standard** | `https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=<ad_slug>`<br>*(Carousel cards deep-link per edition: `edition=<edition_id>&...&utm_content=mainland_carousel_<edition>`)* | 100% compliant with `prints/ads.js` and `prints/campaign.js` regex (`/^[a-zA-Z0-9_-]{1,100}$/`). |

---

## 5. Scenario Modeling (`$160.00` Base Spend / `$167.54` Billed w/ 4.712% Maui GET — Pre-Tax vs. Fully Loaded)

Assumptions: Hero AOV = **`$139.00`** (`Maui Relief 36×24 Unframed Fine Art`), LPV/Click = **`85%`** (verified on `Maui Geology`).
- **Pre-Supplier-Tax Blended Net GP / Sale:** **`$88.75`** (midpoint of `$91.67` Mainland base & `$85.82` HI max).
- **Post-Supplier-Tax Blended Net GP / Sale:** **`$85.82`** (midpoint of `$88.01` CA 8.5% & `$83.62` HI 4.5%).
- **Fully-Loaded Blended Net GP / Sale (incl. Stripe 2.9% fee on customer tax):** **`$85.56`** (midpoint of **`$87.67`** CA Mainland & **`$83.44`** HI Max).

| Scenario | Assumed CPC | Est. Clicks / LPVs | Implied LPV CVR | Verified Sales (Web + Phone) | Gross Revenue | Pre-Supplier-Tax GP (`$88.75/u`) | **Fully-Loaded Post-Tax GP (`$85.56/u`)** | Pre-Tax Net vs. `$167.54` (w/ GET) | **Fully-Loaded Net vs. `$160.00` Ad Spend** | **Fully-Loaded Net vs. `$167.54` (w/ 4.712% GET)** | Blended ROAS / CPA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Downside (Zero Sales)** *(Kill at $100 saves $60!)* | $1.00 | 160 / 136 | 0.00% | **0** | $0.00 | $0.00 | **$0.00** | -$167.54 *(or -$104.71 w/ kill)* | **-$160.00** | **-$167.54** *(or -$104.71 w/ kill)* | 0.00x / — |
| **Conservative (1 Sale)** | $0.90 | 178 / 151 | 0.66% | **1** | $139.00 | $88.75 | **$85.56** | -$78.79 | **-$74.44** | **-$81.98** | 0.87x / $160.00 |
| **Break-Even (2 Sales)** | $0.85 | 188 / 160 | 1.25% | **2** | $278.00 | $177.49 | **$171.11** | +$9.95 | **+$11.11** | **+$3.57** *(CA×2: +$7.80; HI×2: -$0.66)* | **1.74x / $80.00** |
| **Base Case (3 Sales)** | $0.80 | 200 / 170 | 1.76% | **3** | $417.00 | $266.24 | **$256.67** | +$98.70 | **+$96.67** | **+$89.13** | **2.61x / $53.33** |
| **Upside (5 Sales — matches Geology `n=1` pace)** | $0.75 | 213 / 181 | 2.76% | **5** | $695.00 | $443.73 | **$427.78** | +$276.19 | **+$267.78** | **+$260.24** | **4.34x / $32.00** |

> **Bottom Line:** Even under **fully-loaded post-tax accounting** (Prodigi supplier sales tax + Stripe fee on customer tax + 4.712% Maui GET on Meta ad spend), **2 unframed 36×24 sales** break even (`+$3.57` blended; `-$0.66` if both ship to HI, `+$7.80` if both ship to CA), and **3 sales** deliver `+$89.13` pure cash profit (`2.61x ROAS`). *(Note: Remember `/prints/studio` is single-print checkout only — multi-print `$0` shipping savings only accrue if a buyer orders multiple prints via Kyle's concierge phone/API path.)*

---

## 6. Binary Pre-Launch Gates & Kill / Hold / Scale Checkpoints

### Hard Pre-Launch Gate (`$0` Spent — ALL 9 Items Must Be Cleared Before Publishing!)

1. **Meta Account Spending Limit (CRITICAL):** Raise from `$100.00` -> **`$275.00`** in Meta Billing & Payments (`$97.14` spent; **only `$2.86` left!**).
2. **Vercel Hobby 12-Function Deploy Blocker (`T2-2` — CRITICAL):** `/api/` currently contains **13 serverless functions** (`places.js`, `print-campaign-event.js`, `print-editor.js`, `print-mail.js`, `print-places.js`, `print-review.js`, `print-shipping.js`, `print-webhook.js`, `prints.js`, `ranked.js`, `suggestions.js`, `track-click.js`, `track-open.js`), which broke the Dec 10 `production/2026-12-10-clean` Hobby deployment. **Merge/remove 1 function (`<= 12`) OR upgrade Vercel to Pro** BEFORE any `commerce.cjs` / `studio.html` code edits can go live!
3. **Privacy.com `$1.00` Funding Buffer Crash & `ord_15001000` Mutex Risk (`T2-1` — CRITICAL):**
   - [020_print_funding.sql](file:///Users/bradleyarakaki/Desktop/Pathfindr/supabase/migrations/020_print_funding.sql#L18) computes `budget = 100 + sum(ceil(amount/100.0)*100)` — only a **`$1.00` cumulative buffer** over pre-tax `supplier_budget`!
   - Prodigi's real supplier sales tax (`$2.06–$5.27/order`) immediately exceeds `$1.00`, **AND** Kyle's out-of-band `$111.66` Prodigi API order (`ord_15001000`, Dec 10) already consumed `$111.66` on the FOREVER card outside `print_funding_allowances`.
   - If unfixed, the **very first live website approval** via [funding.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/funding.cjs#L15-L19) will attempt to set a card limit *below* `$111.66` (or below post-tax total), fail Privacy verification, and **permanently lock `print_funding_mutex`!**
   - **Fix before launch:** Reconcile `ord_15001000` (`$111.66`) in `reserve_print_funding` (or issue a fresh dedicated card), add a **15% (or `+$10/order`) tax/surcharge buffer** to `budget`, and raise `PRINTS_FUNDING_CAP_CENTS` from `$500` (`50000`) to `$1,000+` (`100000`).
4. **Flip Fulfillment Shipping Tier to `'Express'` & Honest Policy Copy:** Update [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L61), [L143](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L143), [L161](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L161) to `'Express'` (`UPS 3 Day Select`) for US unframed studio prints, update [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L107) from *"Standard delivery"* to **"Free 3-Day Express Shipping (UPS 3 Day Select)"**, and reconcile [policies.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/policies.html#L24) so delivery copy honestly states **"expected Christmas arrival"** (no hard guarantee).
5. **Block `MAHALO20` & `AQUAADVENTURE` Stacking Leak (`D4` + `T2-5`):** Remove `placeholder="MAHALO20"` from [studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L98), prevent [campaign.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaign.js#L8) / [studio.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js#L18) from auto-applying `MAHALO20` on Express Studio checkout, and gate `MAHALO20` / `AQUAADVENTURE` in [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L47-L50) for Studio Express promo orders so margin isn't silently cut by `-$27/order`.
6. **Fix `studio.html` Stale Default H1 & Add Open Graph Tags (`T2-4`):** Replace static `<h1>Haleakalā Crater Geology</h1>` ([studio.html](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L55)) with `Maui Island Relief · Archival` (matching default `edition`) and add `og:title`, `og:description`, and `og:image` (`https://www.pathfindr.world/prints/assets/studio/maui-relief-archival.jpg`) so Meta link crawlers render clean previews.
7. **Phone Number Concierge (`D9` — APPROVED BY OWNER, Dec 11 8:48 AM HST):** Kyle explicitly **approved** listing **`808-250-7337`** in cold paid Facebook/Instagram ads and on `/prints/studio` because **2027 custom map commissions are also opening** — turning paid ad traffic into a dual-monetization funnel capturing both immediate Christmas Studio Print sales (`$99–$169`) AND high-ticket **2027 custom map commission consultations** + `$0`-extra-shipping concierge multi-print bundles!
8. **Connect Meta CAPI & Reduce `#proof-check` Friction:** Set `META_CAPI_ACCESS_TOKEN` in Vercel production env (handler already built in [commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L87-L127)) and simplify `#proof-check` on non-custom Studio Editions so mobile buyers don't bounce on a disabled checkout button.
9. **Verify Draft Start Time Before Hitting Publish (`T2-7`):** Meta draft is scheduled for **`Fri, Dec 11, 2026 · 12:00 PM HST`**. If Kyle publishes after `11:45 AM HST`, bump Start Time to **`Now + 15 min`** before clicking Publish.

### Live Execution Checkpoints (Strictly Enforced)

| Checkpoint | Timing (Approx.) | **KILL / PAUSE Trigger** | **PRUNE / ADJUST Action** | **HOLD / SCALE Trigger** |
|---|---|---|---|---|
| **Checkpoint 1: `$50` Spent** | **Sat, Dec 12 · Evening HST** (~36–48h) | **KILL campaign** if blended Link CTR `< 1.50%` **OR** Link CPC `> $1.75` **OR** Cost/LPV `> $2.25` **OR** LPV/Click `< 65%` (indicates broken landing page/load issue). | Pause any individual ad with `$15+` spend and CTR `< 1.50%` or CPC `> $1.60`; let budget concentrate into the winning creative(s). | **CONTINUE** if CTR `>= 2.0%`, CPC `<= $1.25`, Cost/LPV `<= $1.50` (even at 0 sales — ~55 LPVs is still too small to judge conversion rate). |
| **Checkpoint 2: `$100` Spent** | **Mon, Dec 14 · Morning HST** (~72h) | **KILL / PAUSE remaining `$60`** if **`0` Purchases AND `0` InitiateCheckouts AND `0` qualified phone/DM inquiries** across ~100–120 LPVs. *(Saves `$60`; proves a landing/offer conversion leak, not traffic starvation.)* | If one Ad Set (Mainland vs HI) has `>= 2×` worse Cost/LPV and `0` bottom-funnel events, shift remaining dollars to the stronger Ad Set (keeping total daily pace `<= $55/day`, under Meta's `$65.17` DSL). | **HOLD to `$160`** if `>= 1` Sale (web or phone/cash) OR `>= 3` InitiateCheckouts/phone inquiries.<br>**SCALE `+$40` (to `$200.00` hard cap)** ONLY if **`>= 2` verified sales** by Mon Dec 14 noon HST (blended CPA `<= $50`, ROAS `>= 2.78x`, already profitable!). |
| **Checkpoint 3: Hard Cutoff** | **HI: Tue Dec 15 · 11:59 PM HST**<br>**Mainland: Wed Dec 16 · 6:00 PM HST** | **AUTOMATIC HARD STOP** via Lifetime end timestamps. Approve all pending review-hold orders by **Thu Dec 17 7:00 AM HST** so Prodigi dispatches before the `Mon Dec 21` UPS 3 Day Select deadline. | Do NOT extend Standard or Framed past cutoffs. *(Optional Dec 17–18 Overnight extension for Mainland ONLY if Dec 11–16 hits `>= 2.5x ROAS` and Kyle manually enables `Overnight` shipping at `$71.45` fully-loaded CA post-tax GP / `51.4%` margin [`$76.72` pre-supplier-tax].)* | Post-campaign: upload any offline cash/phone sales (with customer email/phone hashed) or verify CAPI Purchase events so Meta builds a real buyer seed for Q1 2027! |
