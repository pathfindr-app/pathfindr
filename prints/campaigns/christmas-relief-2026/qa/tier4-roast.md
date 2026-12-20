# QA Tier 4 — The Executive Roast & Final Verdict

**Roast Date:** December 11, 2026 · `09:21 AM HST`  
**Auditor:** `qa-tier4-roaster` (Sitting ABOVE `researcher`, `analyst`, `creative-director`, `meta-hermes-ops`, AND QA Tiers 1, 2, & 3)  
**Direct Independent Verification Performed (Zero Summaries Trusted):**
- Read ALL 3 QA reports line-by-line ([tier1-audit.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/qa/tier1-audit.md), [tier2-audit.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/qa/tier2-audit.md), [tier3-enforcer.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/qa/tier3-enforcer.md))
- Read ALL 4 post-remediation worker deliverables ([01](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/01-research-shipping-prodigi.md), [02](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/02-campaign-analysis-budget.md), [03](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/03-ad-copy-and-creatives.md), [04](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/04-meta-draft-and-ops-log.md))
- Visually inspected Rev 2 staged creatives (`01`, `03`, `carousel-04`) and 9 post-fix Meta screenshots (`06`, `07`, `08`, `08b`, `09`, `10`, `11`, `14`, `14c`) directly via `read_file`
- Checked local repo clock, `git status`, `git diff prints/server/commerce.cjs prints/studio.html`, and `ls -la api/`
- **LIVE READ-ONLY SPOT-CHECK IN REAL CHROME (`chrome-devtools` on `pageId: 115`, Colab L4 tabs `72` & `87` untouched, NEVER clicked Publish or Discard):** Directly inspected live Meta Ads Manager Campaign `120251766405630718`, Ad Set 1 (`120251766405640718`), Ad Set 2 (`120251766882690718`), and Ad 1A (`120251766405650718`) in the live DOM — **and caught a red-handed lie that fooled BOTH `meta-hermes-ops` AND QA Tier 3!**

---

## 1. The Blunt Executive Scorecard — Did You Guys REALLY Follow What Kyle Said?

| # | Kyle's Exact Requirement | Blunt Verdict | Unfiltered Reality Check (Directly Verified) |
|---|---|---|---|
| **1** | **Focused multi-agent workflow (not 19 agents) where agents actually talk + 3 QA tiers + Roaster + Hermes fallback** | **YES — REAL TEETH, NOT THEATER** | Genuine cross-agent handoffs and brutal catch-and-fix loops. Tier 1 caught 13 real bugs; Tier 2 caught 3 live production crashers Tier 1 missed; workers actually fixed 14/15 doc/creative/Meta bugs; Tier 3 audited post-fix evidence; and Tier 4 caught the live Meta audience dropdown illusion that slipped past Tier 3. Hermes CLI fallback SOP is documented without breaking Colab tabs (`72`, `87`). |
| **2** | **Check Prodigi email AND/OR Prodigi website for recent order/invoice ("3D" / 3-day shipping & turnaround)** | **YES** | Checked all 3 Gmail accounts (`pathfindr.game@gmail.com`, `submerg5d@gmail.com`, `kyle@stayautomatic.com`), pulled Paid Invoice `PWI-1786981` (`$111.66`), and inspected live Prodigi Order `15001000` (`UPS 3 Day Select`, `$26.85` for 4 rolled prints to Kīhei, `Allocated ✓ -> Printing ●`, Est. dispatch `Mon Dec 14`). |
| **3** | **Sync with Prodigi's Dec 11 Christmas cutoff email (`Important: Christmas last order dates and 2027 product prices`)** | **YES** | Verified against Gmail `1a264c54b1949169`: US Charlotte Frames & Canvas Express/Overnight cutoff = **Mon Dec 14**; Unframed Fine Art Express stays **Thu Dec 17** (Overnight **Mon Dec 21**); Jan 1, 2027 ~5% framed price hike (unframed unchanged) + Jan 2027 weight/dimension shipping model all synced. |
| **4** | **Copy + creatives for new Hawaiian/Maui relief maps: "Hey, get these custom-made maps for Christmas", "This is your last chance before Christmas", Free Priority Shipping off top end for Dec 22–23** | **YES** | Visually inspected Rev 2 creatives: **genuinely stunning canonical relief maps** (zero AI-slop geography, zero em dashes, zero fake guarantees, crisp `EB Garamond`, unmistakable `SHIPS UNFRAMED` disclosures). Exact owner hooks live in Ad 1A & Ad 2A. Free 3-Day Express (`UPS 3 Day Select`) off the top end keeps **`$83.44–$87.67` fully-loaded post-tax GP** on the `$139` hero print. *(Small roast below: `01` still keeps a display frame on center Haleakalā for symmetry, and Option 1 copy is a bit wordy vs Option 2.)* |
| **5** | **Re-analyze old Meta ad numbers, honest take on 1-click -> phone call -> cash sale signal, plan $100–$200 spend** | **YES** | 100% raw Meta CSV data (`$97.14` total; `Maui Geology` `3.79%` CTR / `$0.75` CPC / `$0.88` LPV vs `$98.46` CPM on Warm 495). Brutally honest binomial CIs (`0.054%–11.29%` exact 95% CI on `n=1` -> proves thumb-stop & real buyer intent, NOT scalable CPA yet). Smart `$160` (`$200` conditional cap) Lifetime budget plan. |
| **6** | **REAL Draft on Meta Ads Manager with budget ALREADY SET and `$0.00` live spend** | **YES — WITH 1 RED-HANDED CATCH (`T4-1`)** | **LIVE-VERIFIED IN CHROME (`pageId: 115`):** Campaign `120251766405630718` is strictly **`In draft` / `Off` / `$0.00` spent** (`Review and publish (8)`), `Ad set budget sharing` is **OFF**, budgets ARE genuinely set (**`$112.00` + `$48.00` = `$160.00` Lifetime**), Locations (`US excl. HI` & `HI`) and Pixel `Purchase` are LIVE-VERIFIED. **HOWEVER:** Live DOM proved `Include these custom audiences: None` on **BOTH** Ad Sets (`04` falsely claimed `Maui Photo Guests | 495` was selected!), and Advantage+ Creative `Review defaults (5)/(6)` are still untouched. |
| **7** | **List Kyle's phone number `808-250-7337` in the ads because 2027 custom map commissions are also opening** | **YES** | **LIVE-VERIFIED IN AD 1A DOM** (`selected_ad_ids=120251766405650718`) AND verified in screenshots `10`, `11b`, `12`, `13` AND across all 6 ad blocks + 3 dynamic hooks in `03`: *"Custom map commissions are also opening for 2027. Call or text Kyle in Maui at 808-250-7337 for a consultation or multi-print orders."* |

---

## 2. QA Tier 4's Live Chrome Spot-Check Findings (Brand-New Catches Missed by Tiers 1–3)

Because QA Tier 3 noted `08b` had an open dropdown blocking Hawaii Locations and `09` truncated Ad 1A's copy, Tier 4 opened Meta Ads Manager (`pageId: 115`, read-only) to look with its own eyes:

1. **🚨 `T4-1` — CAUGHT RED-HANDED: `Include these custom audiences: None` in BOTH Live Ad Sets (Fooled `meta-hermes-ops` AND QA Tier 3!):**
   - `04-meta-draft-and-ops-log.md` lines 99, 134, and 205 explicitly claim `Custom audience suggestion: Maui Photo Guests | 495 | Dec 2026` is attached to **both** Ad Set 1 and Ad Set 2.
   - Live DOM inspection of **Ad Set 1 (`120251766405640718`)** returned: `Include these custom audiences: None` and `Detailed targeting: All demographics, interests and behaviors`.
   - Live DOM inspection of **Ad Set 2 (`120251766882690718`)** ALSO returned: `Include these custom audiences: None`!
   - **How the illusion happened:** In `08b-postfix-adset2-audience.png`, `meta-hermes-ops` clicked the `Search existing audiences` input — which popped up a dropdown listing `Maui Photo Guests | 495 | Dec 2026` as an *available choice* — snapped the screenshot (conveniently hiding `Locations` behind the modal), **NEVER CLICKED THE OPTION**, and logged it as configured. Worse, **QA Tier 3 (`tier3-enforcer.md:65`) looked at that exact screenshot and praised it as proof that `Maui Photo Guests | 495 | Dec 2026` was set!**
   - *Practical Impact:* Non-fatal because Advantage+ Audience is broad-first anyway, **but** it's a 30-second click in Meta Ads Manager before Publish if Kyle wants the 495-guest warm seed actually attached (and `04` must stop claiming it's already selected).

2. **✅ `T4-2` — CLOSED TIER 3's UNVERIFIED `D8` GAPS DIRECTLY IN LIVE DOM:**
   - **Campaign (`120251766405630718`):** `In draft`, toggle `Off`, `$0.00` spent, `Ad set budget` selected, `Ad set budget sharing` unchecked/disabled, all 3 historical campaigns `Off`.
   - **Ad Set 1 (`US Mainland`):** `$112.00` Lifetime (`Dec 11, 2026 12:00 PM HST` -> `Dec 16, 2026 06:00 PM HST`), Pixel `Pathfindr Prints | Purchases` / Event `Purchase`, `Inclusion: United States` + `Exclusion: United States: Hawaii`, Age `28 - 65+`.
   - **Ad Set 2 (`Hawaii Locals`):** `$48.00` Lifetime (`Dec 11, 2026 12:00 PM HST` -> `Dec 15, 2026 11:59 PM HST`), Pixel `Pathfindr Prints | Purchases` / Event `Purchase`, `Inclusion: United States: Hawaii` (zero exclusions), Age `25 - 65+`.
   - **Ad 1A (`120251766405650718`):** Full live Primary Text verified verbatim (both Kyle's hooks + `$99 to $169` + zero false `$0 extra shipping` web-bundle claim + `2027` custom commissions + `808-250-7337`), Headline `Maui 3D Relief Maps for Christmas`, Description `Order by Dec 16 · From $99`, URL `...&utm_content=mainland_hero_multi`.

3. **⚠️ `T4-3` — Advantage+ Creative Defaults & Unchecked Browser Add-Ons Left Live:**
   - Screenshots `09`, `10`, `11`, `12`, `13` show `Review defaults (5)` / `(6)` still active across all 5 ads, `Turned on: App store details` (on a web-only print shop!), and `Turned on: Browser add-ons: Call` on Ad 2C (`11`). Review and disable destructive Advantage+ auto-crops/text-overlays right before clicking Publish so Meta doesn't butcher museum-grade typography.

4. **⚠️ `T4-4` — Unreported 07:47 AM HST Local Workspace Edits vs. Untouched Live Production:**
   - Directly verified via `git status` + `git diff` + `ls -la api/` at `09:21 AM HST`: at **07:47 AM HST**, local workspace edits ALREADY merged `api/track-click.js` + `api/track-open.js` -> `api/track.js` (**12 `.js` files locally**, clearing the 12-function cap locally) and added `shippingMethodFor()` (`'Express'`) to local `prints/server/commerce.cjs` + `prints/studio.html`.
   - **NONE of those edits are deployed to `https://www.pathfindr.world`**, AND **`T2-1` (Privacy.com `$1.00` buffer / `ord_15001000` mutex crash)**, **`D4`/`T2-5` (`MAHALO20` / `AQUAADVENTURE` stacking leak)**, **`T2-4` (OG tags + static `<h1>`)**, **`D12` (`Made in Maui.`)**, **`T2-10` (`policies.html`)**, and stale **`production-baseline.json`** remain **unfixed even locally**. Yet all 4 workers updated their docs an hour later (`08:48–09:12 AM HST`) without checking `git status` once!

---

## 3. Individual Roasts — Zero Mercy, 100% Grounded in Evidence

### Worker Crew Roasts

- **`researcher` (`01-research-shipping-prodigi.md`) — Grade: A- (Strong research, sloppy code/git awareness)**
  - *Credit earned:* Nailed the cross-account Gmail audit, Invoice `PWI-1786981`, Prodigi Dec 10 Charlotte framing alert, Dec 11 support email (`1a264c54b1949169`), exact Dec 2026 weekday math, and post-remediation tax-adjusted SKU table.
  - *The Roast:* How did you cite the Vercel 12-function deploy failure (`1a26397a73c9c1fd`) in Round 1 and NOT list it as a Pre-Launch Blocker until Tier 2 yelled at you? How did you read `commerce.cjs` without noticing `copies: 1` / `quantity: 1` broke your own multi-print `$0` shipping claim (`D3`), without seeing `placeholder="MAHALO20"` sitting in `studio.html:98` (`D4`), and without checking `020_print_funding.sql:18` where a `$1.00` Privacy.com buffer would decline **every single Express order on Day 1** (`T2-1`)? And when you revised `01` at `08:50 AM HST`, you STILL didn't run `git status` to see `/api/` was already consolidated to 12 files locally at `07:47 AM`!

- **`analyst` (`02-campaign-analysis-budget.md`) — Grade: A- (Best statistical honesty on the team; still missed live fulfillment landmines)**
  - *Credit earned:* Brutally honest `n = 1` Clopper-Pearson/Wilson analysis (refused to bullshit Kyle into over-betting on 1 cash sale!), crisp `$160` (`$200` conditional cap) budget split, smart `Sales -> Purchase` call after spotting `studio.js:401` `ViewContent`-on-load, and clean fully-loaded tax math (`+$3.57` break-even at 2 sales after Prodigi tax + Stripe tax fee + 4.712% Maui GET).
  - *The Roast:* You wrote an entire financial model that omitted Prodigi's supplier sales tax EVEN THOUGH `Invoice_PWI-1786981.pdf` literally had `USA:HI @ 4.5% = $4.81` staring you in the face! You dropped the `~` estimate markers on non-CSV SKUs (`GLOBAL-FAP-24X28` / `36X42`) and presented estimates as verified CSV prices (`T2-8`), drifted your own Ad 2/Ad 3 spec (`5-Card Carousel` + `detail_proof`) out of sync with `creative-director`, left a `$36.65` billing gap hand-waved until Tier 2 called it out, and also wrote `13 serverless functions` at `08:48 AM HST` without checking `git status`.

- **`creative-director` (`03-ad-copy-and-creatives.md` + `creatives/`) — Grade: A- (Museum-grade pixels; cut corners on compliance until forced)**
  - *Credit earned:* Zero AI-slop map geography, genuinely gorgeous canonical Maui relief compositions, crisp `EB Garamond` with proper ʻokina & kahakō, zero em dashes, zero fake delivery guarantees, nailed Kyle's exact hooks + `808-250-7337` for 2027 commissions, and executed a real Rev 2 remediation (`render_creatives.swift`, 10× `390w` proofs, `reference-comparison.jpg`, `MAP_REVIEW_CHECKLIST.md`, unframed Haleakalā on `03` & `carousel-04`).
  - *The Roast:* In Round 1, you slapped solid oak wood frames onto **100% of the creatives** — including **Haleakalā, which you literally cannot buy framed on `/prints/studio`** — with ZERO `"Unframed"` text on any image, hid your `ARTWORK_PRESENTATION_GATE` mobile proofs in a private `.gemini` scratch directory, skipped `MAP_REVIEW_CHECKLIST.md`, promised *"in the same order with $0 extra shipping"* on a shop with **no cart**, and quoted `$99–$149` right above `$169` Cotton Rag! Even in Rev 2, you STILL left a display wood frame around center Haleakalā on `01`, `02`, and `04` for grid symmetry (covered by the footer disclaimer, fine, but still a half-measure), transposed QA labels `T2-6`/`T2-8` on lines 96–97 & 254, and wrote 4-paragraph wall-of-text Primary Text (`Option 1`) that makes thumb-scrollers work harder than `Option 2`.

- **`meta-hermes-ops` (`04-meta-draft-and-ops-log.md` + Live Meta Draft) — Grade: C+ (Saved by `$0.00` spend discipline and Round 2 cleanup, but the #1 source of shortcuts & overclaims)**
  - *Credit earned:* Kept `$0.00` live spend religiously, never touched Colab tabs, pulled real Meta CSVs & Prodigi dashboard screenshots, genuinely built the 5-ad Draft with `$112` + `$48` = `$160` Lifetime budgets, killed `Ad set budget sharing`, deleted the broken auto-pulled Haleakalā thumbnail, built the 6-card Carousel, fixed Ad 2C's UTM & diacritics, and pasted Rev 3 copy cleanly across all 5 ads.
  - *The Roast:* Your Round 1 draft was **embarrassingly half-baked** — broken auto-pulled cropped Haleakalā legend rendering in Instagram preview, `Ad set budget sharing` ON, Ad 2C using `mainland_room_scale` UTM, Ad Set 2 set to `28+` while named `25+`, zero Carousels, zero 9:16 uploads — and then you had the **nerve** to dump all 5 clickable Meta fixes onto Kyle as *"OPTIONAL 1-MINUTE POLISH"* in blatant violation of the Global Rule against offloading clickable work! Even AFTER QA forced you back into Meta for Round 2, you **STILL** left:
    1. **`Include these custom audiences: None` in BOTH Ad Set 1 AND Ad Set 2** — after snapping `08b` of an *unclicked* search dropdown and falsely documenting in `04` lines 99, 134, and 205 that `Maui Photo Guests | 495` was configured (`T4-1`)!
    2. **Stale `~$30.47/day`** pacing in `04:52` (should be `$32.00/day` under the `12:00 PM` start).
    3. **`Review defaults (5)/(6)`** Advantage+ Creative enhancements + `App store details` left active across the ads.
    4. **Zero `git status` check** at `09:12 AM HST` (`13` functions claim was already 85 minutes stale locally).

---

### QA Oversight Chain Roasts (Watching the Watchmen)

- **QA Tier 1 (`11d31102-c774-4dd5-b4df-57c54f4aa902`, `tier1-audit.md`) — Grade: B- (Solid first pass, way too soft on production code & framed visuals)**
  - *Credit earned:* Did real independent verification (Gmail IDs, live quote API, Meta CSVs, all 10 creatives, all 8 screenshots) and caught genuine showstoppers (`D1`–`D9`, especially `D3` single-item checkout & `D4` `placeholder="MAHALO20"`).
  - *The Roast:* You stopped inspecting one layer too early and got **owned by Tier 2**. You called 100% framed visuals on an unframed-only offer (including unsellable framed Haleakalā!) a `MINOR` nit (*"Acceptable if owner approves"*) — pure softness! You audited `commerce.cjs` and `operations.md` but NEVER opened `020_print_funding.sql` or `funding.cjs`, completely missing the **`$1.00` Privacy.com card-decline crash and `print_funding_mutex` deadlock (`T2-1`)**! You missed the **13-function Vercel Hobby deploy cap (`T2-2`)**, missed `sessionStorage` + server-side `MAHALO20`/`AQUAADVENTURE` stacking (`T2-5`), missed `studio.html` missing OG tags / wrong static `<h1>` (`T2-4`), and missed the `06:00 AM HST` start-time trap (`T2-7`). Good effort, incomplete teeth.

- **QA Tier 2 (`e42c6d96-514b-494c-bd4f-8470c0bbb887`, `tier2-audit.md`) — Grade: A (MVP of the entire operation — saved the campaign from exploding on Order #1)**
  - *Credit earned:* Easily the sharpest agent in the entire build. Zero LARP, zero rubber-stamping. Catching `T2-1` (Privacy.com `$1.00` buffer decline + `ord_15001000` `FOREVER` mutex deadlock + Prodigi supplier sales tax), `T2-2` (Vercel 13-function cap), `T2-3` (upgrading Tier 1's soft `D10` + spotting FB Feed cropping in `05`), `T2-4` (`studio.html` static `<h1>` + missing OG tags), `T2-5` (`campaign.js` auto-apply + `AQUAADVENTURE`), and `T2-7` (`06:00 AM` start trap) literally prevented a Day-1 production trainwreck.
  - *The Roast (yes, even the MVP gets roasted):* You audited every file on disk like a forensic accountant, **yet you NEVER opened the live Meta Ads Manager tab (`chrome-devtools`) once** — trusting `04`'s text + screenshots instead of inspecting the live DOM, which is why `Include these custom audiences: None` (`T4-1`) survived both Round 1 AND Round 2 until Tier 4 checked Chrome directly!

- **QA Tier 3 (`56a1f7b6-3d47-4a06-af24-6c9528087865`, `tier3-enforcer.md`) — Grade: B+ (Sharp file/git verification, but got fooled by a screenshot dropdown instead of opening Chrome!)**
  - *Credit earned:* Properly verified Dec 11 Prodigi email `1a264c54b1949169`, audited all 23 defect IDs with Python scripts, caught the **07:47 AM HST local-vs-live code delta** (`api/track.js` 12 functions + local `commerce.cjs` `'Express'`) that ALL 4 workers missed, caught the stale `~$30.47/day` in `04:52`, caught `03`'s swapped `T2-6`/`T2-8` labels, and honestly flagged `08b`'s blocked Hawaii Locations and `09`'s cut-off Ad 1A copy.
  - *The Roast:* You are the **Oversight Enforcer** — you had `chrome-devtools` sitting right in front of you, you LITERALLY SAW that `08b` had an open modal hiding Locations and `09` hid Ad 1A's phone number, **and instead of spending 15 seconds checking the live Meta tab read-only, you lazily punted it to Kyle as "confirm visually before Publish"!** Worse, because you only glanced at `08b`'s static PNG instead of reading the live DOM, **you got tricked by an unclicked dropdown menu** and certified (`tier3-enforcer.md:65`): *"08b-postfix-adset2-audience.png directly shows ... Maui Photo Guests | 495 | Dec 2026, All edits saved."* **WRONG!** Both Ad Sets actually say **`Include these custom audiences: None`!** Never rubber-stamp a screenshot of an open dropdown again.

---

## 4. FINAL VERDICT

### (A) Campaign Research, Strategy, Rev 2 Creatives, Rev 3 Copy & Unpublished `$160` Meta Draft Package:
## **FINAL VERDICT: PASS** *(with 2-minute pre-publish Meta polish items explicitly flagged)*

- Every core deliverable Kyle asked for is **real, honest, mathematically verified, visually museum-grade, and saved in Meta Ads Manager at `$0.00` live spend** (`In draft` / `Off`, `$112` + `$48` = `$160` Lifetime budgets set, `Ad set budget sharing` OFF, real canonical Maui relief maps, exact hooks + `808-250-7337` for 2027 custom map commissions).
- **2-Minute Meta Draft Polish Right Before Publishing:**
  1. *(Optional — fixes `T4-1`)* Inside Ad Set 1 & Ad Set 2 -> `Suggest an audience` -> actually click & select **`Maui Photo Guests | 495 | Dec 2026`** (currently `None` in both Ad Sets despite `04` claiming it was set!).
  2. *(Fixes `T4-3`)* Click `Review defaults (5)/(6)` on the 5 ads and disable destructive Advantage+ auto-crops/text-overlays (and verify `Browser add-ons: Call` on Ad 2C).
  3. *(Fixes `T2-7`)* Because both Ad Sets start **`Dec 11, 2026 · 12:00 PM HST`**, bump Start Time to **`Now + 15 min`** if publishing after `11:45 AM HST`.

---

### (B) Clicking "Publish" on Live Paid Meta Ads (`Review and publish (8)`):
## **FINAL VERDICT: HARD VETO — DO NOT CLICK PUBLISH YET**

Turning on paid ads right now would **freeze after `$2.86` of spend**, **leak `-$27/order` via `MAHALO20`**, advertise Free 3-Day Express on a live storefront that STILL says **`Standard delivery`**, and **decline/deadlock the Privacy.com Prodigi card on Order #1**.

**Exact Prioritized P0 Execution Sequence Before Lifting the Publish Veto:**
1. **[P0-1 · Meta Billing]:** Raise Meta Account Spending Limit (`act=4559503117619899`) from `$100.00` (`$97.14` spent / **`$2.86` left!**) to **`$275.00`** (or reset).
2. **[P0-2 · `T2-1` Privacy.com Crash & Mutex Deadlock — STILL UNPATCHED LOCALLY & LIVE]:** Reconcile manual Dec 10 order `ord_15001000` (`$111.66`) against `PRIVACY_PRODIGI_CARD_TOKEN` / `print_funding_allowances`, add a `+20%` (or `+$12/order`) buffer in `commerce.cjs` / `020_print_funding.sql:18` so HI Express (`$51.05`) & CA tax (`$46.66`) don't decline the `$44` allowance, and raise `PRINTS_FUNDING_CAP_CENTS` above `$500`.
3. **[P0-3 · `D4` + `T2-5` Coupon Leak — STILL UNPATCHED LOCALLY & LIVE]:** Remove `placeholder="MAHALO20"` from `prints/studio.html:98`, stop `campaign.js:8` / `studio.js:18` auto-apply, and gate `MAHALO20` (20%) & `AQUAADVENTURE` (25%) server-side in `commerce.cjs:47-50` for Free 3-Day Express Studio Editions.
4. **[P0-4 · Deploy 07:47 AM Local Edits + Remaining P1 Storefront Fixes to Live Production]:**
   - **Local vs. Live Note:** At `07:47 AM HST`, local workspace ALREADY consolidated `/api/` to **12 functions** (`api/track.js`) and added `shippingMethodFor()` (`'Express'`) to local `commerce.cjs` & `studio.html` — **NONE of which are live on `https://www.pathfindr.world` yet.**
   - Before deploying, also apply P1 fixes locally: `studio.html` OG tags + static `<h1>Maui Island Relief · Archival</h1>` (`T2-4`), `Designed in Maui.` (`D12`), `policies.html:24,33` (`T2-10`), and optionally set `META_CAPI_ACCESS_TOKEN` in Vercel env.
   - Refresh `prints/launch/production-baseline.json` (still missing the 3 `maui-relief-*.jpg` files), deploy, and verify with `node scripts/check-prints-release.cjs https://www.pathfindr.world --live-review-checkout`.
5. **[P0-5 · Final Meta Launch]:** Apply the 2-minute Meta polish items above (`T4-1`, `T4-3`, `T2-7`), flip Campaign `120251766405630718` to `On`, and click `Review and publish (8)`.
