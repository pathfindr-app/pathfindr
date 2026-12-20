# Meta Ads Draft Build, Historical Audit & Prodigi Operations Log (QA-Remediated Final)

**Date:** December 10–11, 2026 (HST)  
**Operator:** `meta-hermes-ops` (Real Chrome via Chrome DevTools MCP, dedicated Meta Ads Manager tab `pageId: 115`; earlier Phase 1 tabs `pageId: 84`/`85`; all existing user Chrome tabs — Colab L4 training notebooks `72` & `87`, Hoʻākea grant `112`, Gmail `114`/`116`, Stay Automatic `117` — completely untouched)  
**Ad Account:** `Pathfindr Maps` (`act=4559503117619899`, Business Portfolio `1078634744767618`, Timezone: **HST**, Currency: **USD**)  
**Safety Verification (Updated Rev 5 — Dec 12, 2026 HST):** **ZERO live spend (`$0.00`).** Campaign `120251766405630718` remains strictly **`In draft`** (unpublished across 7 Rev 5 short-copy ads + 9-card Ad 1B carousel) with Campaign switch **`Off`**, Account Spending Limit raised to **`$300.00` (`$202.86` remaining)**, spend-limit banner cleared (`24a-rev3-banners-reloaded.png`; only non-blocking proactive `"Verification may be required soon"` notice remains — flagged for owner). Publish button has NOT been clicked yet (gated on 3-Tier Adversarial QA PASS). All 3 historical campaigns remain **`Off`**.

---

## 1. Phase 1 — Live Meta Ads Manager Historical Audit (Official CSV Exports)

Source: Official CSV exports downloaded directly from Meta Ads Manager (`Maximum: Nov 10, 2023 – Dec 10, 2026`, `Columns: Performance and clicks`):
- `/Users/bradleyarakaki/Downloads/Pathfindr-Maps-Campaigns-Nov-10-2023-Dec-10-2026.csv`
- `/Users/bradleyarakaki/Downloads/Pathfindr-Maps-Ad-sets-Nov-10-2023-Dec-10-2026.csv`
- `/Users/bradleyarakaki/Downloads/Pathfindr-Maps-Ads-Nov-10-2023-Dec-10-2026.csv`
- Screenshot: [01-meta-campaigns-history.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/01-meta-campaigns-history.png)

### 1.1 Campaigns Summary (Total Account Lifetime Spend: **$97.14**)

| Campaign | Status | Dates (HST) | Spend | Reach | Impr. | Freq | CPM | Link Clicks | Link CTR | Link CPC | All Clicks | LPV | Cost/LPV | Purchases |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `Pathfindr \| All Islands ABC \| $100 Launch` | Off | Sep 6 – Sep 11, 2026 | $12.89 | 789 | 832 | 1.05 | $15.49 | 10 | 1.20% | $1.29 | 11 | — | — | 0 |
| `Pathfindr \| Maui Christmas Gifts \| Dec 2026` | Off | Nov 30, 2026 – Ongoing | $48.95 | 769 | 912 | 1.19 | $53.67 | 26 | 2.85% | $1.88 | 31 | 27 | $1.81 | 0 |
| **`Pathfindr \| Maui Geology Studio \| Dec 2026`** | Off | Dec 6, 2026 – Ongoing | **$35.30** | **1,064** | **1,239** | **1.16** | **$28.49** | **47** | **3.79%** | **$0.75** | **60** | **40** | **$0.88** | **0** |

### 1.2 Ad Sets & Ads Breakdown (4 Ad Sets / 6 Ads)

| Ad Set | Ad Name | Budget | Spend | Reach | Impr. | CPM | Link Clicks | Link CTR | Link CPC | LPV | Purchases |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `All Islands \| 8 States including HI + AK \| 25+` | `A \| Hawaii Made Personal \| All 8 Islands` | $100 Life | $0.62 | 57 | 59 | $10.51 | 0 | — | — | — | 0 |
| `All Islands \| 8 States including HI + AK \| 25+` | `B \| Keep the Islands Close \| All 8 Islands` | $100 Life | $12.17 | 728 | 760 | $16.01 | 10 | 1.32% | $1.22 | — | 0 |
| `All Islands \| 8 States including HI + AK \| 25+` | `C \| Find Your Island Color \| All 8 Islands` | $100 Life | $0.10 | 12 | 13 | $7.69 | 0 | — | — | — | 0 |
| `Maui Gifts \| US West + HI \| 25+ \| Holiday` | `V2 \| Maui Personal Atlas Moss 4:5 Hero` | $10/day | $46.39 | 756 | 886 | $52.36 | 26 | 2.93% | $1.78 | 27 | 0 |
| **`Maui Geology \| US West + HI \| 25+`** | **`V2 \| West Maui Geology 4:5 Hero`** | $10/day | **$35.30** | **1,064** | **1,239** | **$28.49** | **47** | **3.79%** | **$0.75** | **40** | **0** |
| `Maui Gifts \| Warm Guests (495) + Site Visitors \| MAHALO20` | `V2 \| Maui Personal Atlas Moss 4:5 Hero \| Warm 495 Guests` | $5/day | $2.56 | 17 | 26 | $98.46 | 0 | — | — | 0 | 0 |

### 1.3 Events Manager / Pixel, Audiences & Billing Limits Audit

- **Meta Pixel / Dataset:** `Pathfindr Prints | Purchases` (`ID 2536987270098224`, domain `www.pathfindr.world`).
  - **Connection Method:** **Browser Pixel ONLY** (no Conversions API / CAPI connected).
  - **28-Day Events (Nov 12 – Dec 9, 2026 — 391 total):**
    - `PageView`: **211** (Active, Browser)
    - `ViewContent`: **182** (Active, Browser)
    - `InitiateCheckout`: **1** (Active, Browser — fired 16 hours before audit)
    - `AddToCart`: **0**
    - `Purchase`: **0** (never fired yet)
  - Unused datasets on account: `Pathfindr` (`3234411303385858`, 0 events) and `Pathfindr Marketing` (`1755058325700929`, 0 events).
- **Custom Audiences:**
  - `Maui Photo Guests | 495 | Dec 2026` (`ID 120251703191780718`, Customer List, created Dec 6, 2026 3:27 PM): **`Below 1000 — Small after matching`** (Status: `Ready`). Explains why standalone delivery produced $98.46 CPM / 17 reach / 0 clicks; used strictly as an Advantage+ Audience **suggestion** in the new campaign.
- **Billing & Spend Limit Status (RESOLVED in Rev 3):**
  - **Account Spending Limit:** Was `$100.00` (`$97.14 spent`, `$2.86` remaining). On Dec 11, 2026 (Rev 3), raised live on Meta Billing & Payments (`act=4559503117619899`) to owner-authorized **`$300.00`** (`Resets manually`, **`$202.86` remaining**, proof: [23-rev3-billing-300-limit.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/23-rev3-billing-300-limit.png)). Note: At `$65.00/day`, `$202.86` covers ~3.1 days (~Dec 11–14) before hitting the owner's `$300.00` ceiling unless the owner clicks `Reset now` or raises the cap later.
  - **Meta Daily Spending Limit (DSL):** **`$65.17/day`** (Rev 3 daily budgets `$45.00/day` US Mainland + `$20.00/day` Hawaiʻi = `$65.00/day`, safely under Meta's DSL).
  - **Payment Method:** MasterCard `···· 4373` (Default, Exp 9/31), billing threshold `$29.00`, outstanding balance `$10.14 + $0.48` tax.

---

## 2. Phase 1 — Prodigi Live Dashboard, Order `15001000` & Breaking Dec 10 Cutoff Audit

Screenshots:
- [02-prodigi-dashboard.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/02-prodigi-dashboard.png)
- [02-prodigi-order-15001000.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/02-prodigi-order-15001000.png)

1. **Order `15001000` (`pathfindr-owner-2026-12-10-maui-4pack`):**
   - Placed: `Thu Dec 10, 2026 at 16:21 HST` (Source: API; only order on live Prodigi dashboard).
   - Status: **`In production`** (Printing). Shipment `shp_14543478` (1 of 1), ships from United States to Kīhei, HI 96753.
   - **Est. despatch:** **`Mon 14 Dec`** (~2 business days production).
   - **Carrier / Shipping Method:** **`UPS 3 Day Select`** (**`$26.85`** for 4 rolled unframed fine art prints: 3× `GLOBAL-FAP-20X28` @ $19 + 1× `GLOBAL-FAP-36X42` @ $23 = $80.00 items + $26.85 shipping + $4.81 HI tax = `$111.66`).
2. **BREAKING Prodigi Dashboard Notice (Posted `10 December 2026`, Beamer `app_id=vgxhknzq40638`):**
   - Title: **"Updated Christmas last order dates for canvas and frames"**
   - US Charlotte facility moved **Canvas & Frames Express and Overnight Christmas last order dates forward to Monday, December 14, 2026** due to post-Black Friday backlog. Published cutoffs for unframed Fine Art Prints (`GLOBAL-FAP-*`) remain unchanged.
3. **Live Network Status (`https://www.prodigi.com/network-status/`, Updated `10 December 2026`):**
   - **USA Production:** `Some impact` — **Framed products: `1-2 day delay`**; Canvas prints: `2-3 day delay`; **Unframed Fine Art Prints (`GLOBAL-FAP-*`): NO delay listed in USA.**
   - **USA Shipping:** `Good`.
4. **Official Dec 10 USA Pricing Sheet:** Downloaded to `/Users/bradleyarakaki/Downloads/prodigi-madeinusa.csv` (`GLOBAL-FAP-24X36` $22 + $20 Express / $0 extra unit; `GLOBAL-FAP-20X28` $19 + $20 Express / $0 extra unit; `GLOBAL-CFP-24X36` $78 + $65 Express).

---

## 3. Phase 2 & QA Remediation Pass — Final UNPUBLISHED Meta Ads Draft (`Review and publish (8)`)

**Exact Live Meta Ads Manager Object Tree (8 Draft Items: 1 Campaign + 2 Ad Sets + 5 Ads, Strictly `In draft` / `Off`, `$0.00` Spend, `All edits saved` Verified Across Every Object):**

### Campaign Level
- **Campaign Name:** `Pathfindr | Maui Relief Christmas Express | Dec 2026`
- **Campaign ID:** `120251766405630718`
- **Buying Type:** `Auction` | **Objective:** `Sales` (Website Conversions)
- **Budget Strategy:** **Ad set budget** (Advantage+ Campaign Budget / CBO **OFF**; **`Ad set budget sharing` unchecked/OFF** so `$112.00` US Mainland and `$48.00` Hawaiʻi stay strictly ring-fenced with 0% cross-ad-set bleed)
- **Status:** **`In draft`** (unpublished, `Review and publish (8)`) + Campaign switch **`Off`** (`$0.00` spend)
- **Verification Screenshots:**
  - [06-postfix-campaign-nobudgetshare.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/06-postfix-campaign-nobudgetshare.png)
  - [14-postfix-final-draft-summary.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/14-postfix-final-draft-summary.png)

### Ad Set 1 — US Mainland (`$112.00` Lifetime · 3 Ads)
- **Ad Set Name:** `US Mainland | Maui Relief Free 3-Day Express | 28+`
- **Ad Set ID:** `120251766405640718`
- **Conversion:** Website | Pixel `Pathfindr Prints | Purchases` (`2536987270098224`) | Event: **`Purchase`**
- **Budget:** **`$112.00` Lifetime** (70% of `$160.00` total)
- **Schedule (HST — `T2-7` Bumped):** **`Dec 11, 2026 · 12:00 PM HST`** → **`Dec 16, 2026 · 06:00 PM HST`** (11:00 PM EST)
- **Locations:** `Inclusion: United States` | **`Exclusion: United States: Hawaii`**
- **Audience:** Advantage+ Audience | Age suggestion **`28 - 65+`** | Custom audience suggestion: **`Maui Photo Guests | 495 | Dec 2026`**
- **Verification Screenshots:** [07-postfix-adset1-mainland.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/07-postfix-adset1-mainland.png) (`$112.00`, `Dec 11 12:00 PM HST` → `Dec 16 06:00 PM HST`, `All edits saved`) & [14b-postfix-adsets-table.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/14b-postfix-adsets-table.png)
- **Exact 3 Ads Saved Inside Ad Set 1 (zero duplicates):**
  1. **`Ad1 | Multi-Edition Maui Relief Hero | 4:5 Static`** (`ID 120251766405650718`):
     - Identity: `Pathfindr Maps`
     - Uploaded Creative: Rev 2 **`rev2-01-flagship-4x5.jpg`** (`01-flagship-maui-relief-collection-1080x1350.jpg` — `20×28 to 36×42 in`, `SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY)`); **`Related media: 0 of 2 selected`** (zero auto-pulled website thumbnails!)
     - Primary Text: Verbatim Rev 3 US Mainland copy from `03-ad-copy-and-creatives.md` (Free 3-Day Express, Dec 16 6:00 PM HST cutoff, 6 unframed editions `$99 to $169`, zero `$0 extra shipping` false web claim, owner-approved `2027` custom map commissions line + `808-250-7337`)
     - Headline: `Maui 3D Relief Maps for Christmas`
     - Description: `Order by Dec 16 · From $99`
     - CTA: `Shop now`
     - URL: `https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_hero_multi`
     - **Verification Screenshot:** [09-postfix-ad1a-previews.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/09-postfix-ad1a-previews.png) (`All edits saved`)
  2. **`Ad2 | 6-Edition Maui Relief Carousel`** (`ID 120251766822590718`):
     - Identity: `Pathfindr Maps`
     - Format: **6-Card Carousel** with all 6 Rev 2 1080×1080 studio cards (`rev2-c01-archival.jpg`, `rev2-c02-orange.jpg`, `rev2-c03-rosewood.jpg`, `rev2-c06-west-maui.jpg`, `rev2-c05-south-maui.jpg`, `rev2-c04-haleakala.jpg` — Card 6 Haleakalā strictly unframed museum paper with zero wood frame, Cards 1–5 with `SHIPS UNFRAMED` disclosure)
     - Primary Text: Verbatim Rev 3 US Mainland Carousel copy (including `Custom map commissions are also opening for 2027. Call or text Kyle in Maui at 808-250-7337 for a consultation or multi-print orders.`)
     - Card URLs: Deep-linked per edition (`maui-relief-archival`, `maui-relief-orange-sunshine`, `maui-relief-rosewood`, `west-maui-geology`, `south-maui-geology`, `haleakala-geology`) with `utm_content=mainland_carousel_<edition>`
     - **Verification Screenshot:** [10-postfix-ad1b-carousel.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/10-postfix-ad1b-carousel.png) (`All edits saved`)
  3. **`Ad3 | Living Room 36x24 Scale Hero | 4:5 Static`** (`ID 120251766822900718`):
     - Identity: `Pathfindr Maps`
     - Uploaded Creative: Rev 2 **`rev2-03-room-4x5.jpg`** (`03-flagship-maui-relief-room-1080x1350.jpg` — `20×28 to 36×42 in · Ships Unframed` footer + unframed Haleakalā on shelf); **`Related media: 0 of 2 selected`** (zero auto-pulled website thumbnails!)
     - Primary Text: Verbatim Rev 3 US Mainland living-room scale copy (including `2027` custom map commissions consultation via `808-250-7337`)
     - Headline: `Bring Maui Home for Christmas`
     - Description: `Free 3-Day Express · By Dec 16`
     - CTA: `Shop now`
     - URL: `https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_room_scale`
     - **Verification Screenshot:** [13-postfix-ad1c-mainland-room.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/13-postfix-ad1c-mainland-room.png) (`All edits saved`)

### Ad Set 2 — Hawaiʻi Locals (`$48.00` Lifetime · 2 Ads)
- **Ad Set Name:** `Hawaii Locals | Maui Relief Free 3-Day Air | 25+`
- **Ad Set ID:** `120251766882690718`
- **Conversion:** Website | Pixel `Pathfindr Prints | Purchases` (`2536987270098224`) | Event: **`Purchase`**
- **Budget:** **`$48.00` Lifetime** (30% of `$160.00` total; Combined Campaign Lifetime Budget = **`$160.00 USD`**)
- **Schedule (HST — `T2-7` Bumped):** **`Dec 11, 2026 · 12:00 PM HST`** → **`Dec 15, 2026 · 11:59 PM HST`** (18h earlier HI air buffer!)
- **Locations:** **`Inclusion: United States: Hawaii`** (zero exclusions!)
- **Audience:** Advantage+ Audience | Age suggestion **`25 - 65+`** | Custom audience suggestion: **`Maui Photo Guests | 495 | Dec 2026`**
- **Verification Screenshots:**
  - [08-postfix-adset2-hawaii.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/08-postfix-adset2-hawaii.png) (`$48.00`, `Dec 11 12:00 PM HST` → `Dec 15 11:59 PM HST`, `All edits saved`)
  - [08b-postfix-adset2-audience.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/08b-postfix-adset2-audience.png) (`United States: Hawaii`, `Age 25-65+`)
- **Exact 2 Ads Saved Inside Ad Set 2:**
  1. **`Ad1 | HI Flagship Multi-Edition Hero | 4:5 Static`** (`ID 120251766882700718`):
     - Uploaded Creative: Swapped from Rev 1 to Rev 2 **`rev2-01-flagship-4x5.jpg`** (`20×28 to 36×42 in`, `SHIPS UNFRAMED`); **deleted auto-pulled website thumbnail (`Related media: 0 of 2 selected`)**!
     - Primary Text: Cleaned doubled legacy draft & pasted verbatim Rev 3 Hawaiʻi Locals copy (Free 3-Day Air Express, zero HI surcharges, Dec 15 11:59 PM HST cutoff, `$99 to $169`, zero `$0 extra shipping` false web claim, proper `Hawaiʻi`/`Lāhainā`/`Keālia`/`Mākena`/`Haleakalā`/`Kīhei`/`Oʻahu` diacritics, owner-approved `2027` custom map commissions line + `808-250-7337`)
     - Headline: `Maui Relief Maps · Free HI 3-Day Air`
     - Description: `Order by Dec 15 · No HI Fees`
     - CTA: `Shop now`
     - URL: `https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_hero_multi`
     - **Verification Screenshot:** [12-postfix-ad2a-hawaii-hero.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/12-postfix-ad2a-hawaii-hero.png) (`All edits saved`)
  2. **`Ad3 | HI Living Room 36x24 Scale Hero | 4:5 Static`** (`ID 120251766882720718`):
     - Uploaded Creative: Swapped from Rev 1 to Rev 2 **`rev2-03-room-4x5.jpg`** (`20×28 to 36×42 in · Ships Unframed` footer + unframed Haleakalā on shelf); **`Related media: 0 of 2 selected`** (zero auto-pulled website thumbnails!)
     - Primary Text: Cleaned tripled legacy draft & pasted verbatim Rev 3 Hawaiʻi Locals living-room scale copy (Dec 15 11:59 PM HST cutoff, `Hawaiʻi`/`Kīhei`/`Oʻahu` diacritics, owner-approved `2027` custom map commissions line + `808-250-7337`)
     - Headline: **`Free 3-Day Air to Hawaiʻi · By Dec 15`** (restored Hawaiian ʻokina!)
     - Description: **`Designed in Kīhei · From $99`** (restored Hawaiian kahakō!)
     - CTA: `Shop now`
     - URL (FIXED): **`https://www.pathfindr.world/prints/studio?edition=maui-relief-archival&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_room_scale`**
     - **Verification Screenshots:**
       - [11-postfix-ad2c-hawaii-utm.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/11-postfix-ad2c-hawaii-utm.png) (`utm_content=hi_room_scale`, Rev 2 preview, `All edits saved`)
       - [11b-postfix-ad2c-hawaii-copy.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/11b-postfix-ad2c-hawaii-copy.png) (`Hawaiʻi`/`Kīhei` diacritics, `808-250-7337`, `All edits saved`)

---

## 4. Hermes Browser Fallback SOP (`D13`) & Session Execution Notes

- **Primary Controller Used:** `chrome-devtools` MCP operating exclusively on dedicated new tabs (`pageId: 115` Meta Ads Manager; Phase 1 `pageId: 84`/`85`). All existing user Chrome tabs (`72`, `87` Colab L4 notebooks, `112` Hoʻākea grant, `114`/`116` Gmail, `117` Stay Automatic) remained completely untouched.
- **Technical Reliability Note:** Lexical/Draft.js `Primary text` inputs were cleared deterministically via `el.focus(); document.execCommand('selectAll')` + `press_key("Backspace")` followed by `ClipboardEvent('paste')`, and verified character-by-character before waiting for `All edits saved`.

### 3-Step Hermes Browser Fallback SOP (`D13`)
If `chrome-devtools` MCP encounters stubborn React/Meta Ads controls, stale CDP focus, or a UI interaction block during future browser operations, dispatch cleanly via the local Hermes CLI (`/Users/bradleyarakaki/.local/bin/hermes`):
1. **Dispatch Isolated Task:** Run `/Users/bradleyarakaki/.local/bin/hermes -z "<exact task with target URL, strict In Draft / $0 spend guardrail, and required screenshot path>"` (or verify CLI health with `/Users/bradleyarakaki/.local/bin/hermes --help`).
2. **Protect Active Chrome Session (HARD RULE):** **NEVER** run `hermes browser close-profile` (it terminates real Chrome and destroys unsaved Colab L4 ML training tabs and active grant/email sessions). Always operate in a new tab only.
3. **Auth / 2FA / CAPTCHA Escalation (HARD RULE):** **NEVER** attempt to bypass login walls, 2FA prompts, or CAPTCHA/bot-detection challenges. If encountered, pause immediately, capture a screenshot of the exact gate, notify Kyle via `/Users/bradleyarakaki/.local/bin/hermes send --to telegram "<blocker summary>"`, and resume only after Kyle completes sign-in directly in real Chrome.

---

## 5. Historical Pre-Launch Blocker Checklist (Rev 2/3 — ALL RESOLVED & SUPERSEDED BY REV 5 + TARGETING PHASE 2)

*(Historical log from Dec 10–11 Rev 2/3 build. All items below are now resolved and live on `https://www.pathfindr.world` (`dpl_BE37KPXg7XHCkC52KCrEpBUzv4Vh`), Billing limit raised to `$300.00` (`$202.86` remaining), and Meta copy/creatives superseded by Rev 5 short copy across all 7 ads + 9-card Ad 1B carousel in Section 8 below.)*

1. **[RESOLVED Dec 11 7:44 PM HST · Meta Account Spending Limit Raised to `$300.00`]:** Raised live in Meta Billing & Payments (`23-rev3-billing-300-limit.png`): **`$97.14 spent | $300.00 limit | $202.86 remaining`**. Spend-limit warning banner cleared on reload (`24a-rev3-banners-reloaded.png`). Non-blocking gray notice `"Verification may be required soon"` remains visible and is flagged for owner follow-up.
2. **[P0 · `T2-1` — Commerce `'Express'` Flip + Privacy.com Buffer & `print_funding_mutex` Fix]:**
   - Update [`prints/server/commerce.cjs`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs) (`L61`, `L143`, `L161`, `L209`) so US unframed Studio Print orders fulfill with Prodigi `shippingMethod: 'Express'` (`UPS 3 Day Select`) instead of `'Standard'`, and update [`prints/studio.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L107) copy to `"Free 3-Day Express Shipping (UPS 3 Day Select)"`.
   - **CRITICAL `T2-1` Fix:** Country-level `US` `/quotes` omits Hawaiʻi Express surcharges and Prodigi supplier sales tax, while [`020_print_funding.sql`](file:///Users/bradleyarakaki/Desktop/Pathfindr/supabase/migrations/020_print_funding.sql#L18) only adds a `$1.00` buffer (`$44` cap vs `$46.66` CA / `$51.05` HI actual charge → **CARD DECLINE**!). Increase the funding buffer / include destination tax + HI surcharge in `supplier_budget`, verify whether manual order `ord_15001000` (`$111.66`) hit `PRIVACY_PRODIGI_CARD_TOKEN` outside `print_funding_allowances` (which would deadlock `print_funding_mutex` under `spend_limit_duration: 'FOREVER'` in [`funding.cjs`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/funding.cjs#L15)), and confirm the `$500` cumulative card cap headroom.
3. **[P0 · `T2-2` — Vercel Hobby 12-Function Cap & Stale Baseline]:** `/api/` currently contains **13 `.js` serverless functions**, exceeding Vercel Hobby's **12-function cap** (confirmed by failed Dec 10 deploy error `1a26397a73c9c1fd`), AND `prints/launch/production-baseline.json` is stale (missing the 3 new `maui-relief-*.jpg` files). Consolidate `/api/` to `≤12` functions (or upgrade to Vercel Pro) and refresh `production-baseline.json` before deploying any storefront/checkout patch.
4. **[P0 · `D4` + `T2-5` — Block `MAHALO20` / `AQUAADVENTURE` Margin Leak]:** Remove `placeholder="MAHALO20"` from [`prints/studio.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L98), stop [`prints/campaign.js`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaign.js#L8) & [`prints/studio.js`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.js#L18) from auto-applying `MAHALO20` via `sessionStorage` on Studio Express checkout, and gate `MAHALO20` (20%) & `AQUAADVENTURE` (25%) in [`prints/server/commerce.cjs`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L47-L50) during the Free 3-Day Express flash promo (prevents losing `-$27/order` in margin).
5. **[P1 · `T2-4` + `D12` — Fix `studio.html` Stale H1, Add OG Tags & Fix Origin Copy]:** Replace hardcoded `<h1 id="studio-title">Haleakalā Crater Geology</h1>` ([`prints/studio.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L55)) with `Maui Island Relief · Archival`, add `og:title`, `og:description`, and `og:image` (`https://www.pathfindr.world/prints/assets/studio/maui-relief-archival.jpg`) so Meta link crawlers pull clean metadata, and change [`prints/studio.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/studio.html#L140) from `Locally owned. Made in Maui.` to **`Locally owned. Designed in Maui.`** (`D12` — since Prodigi prints on US Mainland).
6. **[P1 · `T2-10` — Reconcile `policies.html` Shipping & Cookie Disclosures]:** Update [`prints/policies.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/policies.html#L24) (reconcile rush-delivery disclaimer with `"expected Christmas arrival"` via UPS 3 Day Select) and [`prints/policies.html`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/policies.html#L33) (currently claims *"Advertising cookies are off until you choose Allow"*, contradicting [`prints/ads.js`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L89) opt-out default).
7. **[P1 · `T2-7` — Start Time Check Before Publishing]:** Both Ad Sets are scheduled for **`Dec 11, 2026 · 12:00 PM HST`**. If Kyle publishes after **`11:45 AM HST`** (or after `12:00 PM HST`), bump both Ad Set Start Times to **`Now + 15 min`** before clicking `Review and publish (8)` so Meta does not throw an expired start-time validation error.
8. **[RESOLVED / OWNER-APPROVED · `D9` — Phone Consultation Line `808-250-7337`]:** **OWNER-APPROVED Dec 11, 2026 8:48 AM HST.** Kyle explicitly authorized listing `808-250-7337` across all 5 Meta Ads because custom map commissions are opening for 2027 (verified live in all 5 draft ads).
9. **[FINAL LAUNCH ACTION]:** Only after Steps 1–7 are verified in production (`node scripts/check-prints-release.cjs https://www.pathfindr.world --live-review-checkout`), flip Campaign `120251766405630718` from **`Off`** → **`On`** and click **`Review and publish (8)`**.

---

## 6. Complete Evidence Inventory (All Files Verified on Disk, Zero `Verifying your edits...`)

### Phase 1 Historical & Prodigi Evidence
- [01-meta-campaigns-history.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/01-meta-campaigns-history.png) — Historical Meta Ads Manager campaigns view
- [02-prodigi-dashboard.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/02-prodigi-dashboard.png) — Prodigi Dashboard home & Dec 10 Charlotte framing cutoff notice
- [02-prodigi-order-15001000.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/02-prodigi-order-15001000.png) — Live Prodigi Order `15001000` (`UPS 3 Day Select`, `$26.85`, Est. despatch `Mon 14 Dec`)

### Initial Draft Build Snapshots (Baseline Reference)
- [03-meta-draft-campaign.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/03-meta-draft-campaign.png), [04-meta-draft-adset-budget.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/04-meta-draft-adset-budget.png), [04b-meta-draft-adset2-hawaii.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/04b-meta-draft-adset2-hawaii.png), [04c-meta-draft-adsets-table.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/04c-meta-draft-adsets-table.png), [05-meta-draft-ad-creative.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/05-meta-draft-ad-creative.png)

### Post-Fix Final Verification Screenshots (All Showing `All edits saved` / `In draft`)
- [06-postfix-campaign-nobudgetshare.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/06-postfix-campaign-nobudgetshare.png) — Campaign `120251766405630718`: `Ad set budget`, `Ad set budget sharing` OFF, `In draft`, `Off`
- [07-postfix-adset1-mainland.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/07-postfix-adset1-mainland.png) — Ad Set 1 (`US Mainland`): `$112.00` Lifetime, `Dec 11, 2026 12:00 PM HST` → `Dec 16, 2026 06:00 PM HST`, `All edits saved`
- [08-postfix-adset2-hawaii.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/08-postfix-adset2-hawaii.png) — Ad Set 2 (`Hawaii Locals`): `$48.00` Lifetime, `Dec 11, 2026 12:00 PM HST` → `Dec 15, 2026 11:59 PM HST`, `All edits saved`
- [08b-postfix-adset2-audience.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/08b-postfix-adset2-audience.png) — Ad Set 2 audience targeting (`Inclusion: United States: Hawaii`, `Age 25-65+`, `Maui Photo Guests | 495` suggestion)
- [09-postfix-ad1a-previews.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/09-postfix-ad1a-previews.png) — Ad 1A (`120251766405650718`): Rev 2 `rev2-01-flagship-4x5.jpg`, `Related media: 0 of 2 selected`, clean FB & IG previews, `All edits saved`
- [10-postfix-ad1b-carousel.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/10-postfix-ad1b-carousel.png) — Ad 1B (`120251766822590718`): 6-Card Studio Carousel + Rev 3 Primary Text (`808-250-7337`), `All edits saved`
- [11-postfix-ad2c-hawaii-utm.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/11-postfix-ad2c-hawaii-utm.png) — Ad 2C (`120251766882720718`): fixed `utm_content=hi_room_scale`, Rev 2 `rev2-03-room-4x5.jpg` preview (`Ships Unframed`), `All edits saved`
- [11b-postfix-ad2c-hawaii-copy.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/11b-postfix-ad2c-hawaii-copy.png) — Ad 2C (`120251766882720718`): restored `Hawaiʻi`/`Kīhei`/`Oʻahu` diacritics in Primary Text, Headline, and Description + `808-250-7337` consultation line, `All edits saved`
- [12-postfix-ad2a-hawaii-hero.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/12-postfix-ad2a-hawaii-hero.png) — Ad 2A (`120251766882700718`): Rev 2 `rev2-01-flagship-4x5.jpg`, deleted auto-pulled thumbnail, Rev 3 Primary Text (`808-250-7337`, zero `$0 extra shipping`), `All edits saved`
- [13-postfix-ad1c-mainland-room.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/13-postfix-ad1c-mainland-room.png) — Ad 1C (`120251766822900718`): Rev 2 `rev2-03-room-4x5.jpg` (`Ships Unframed`), Rev 3 Primary Text (`808-250-7337`), `All edits saved`
- [14-postfix-final-draft-summary.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/14-postfix-final-draft-summary.png) — Final Campaigns table proving `Pathfindr | Maui Relief Christmas Express | Dec 2026` is **`Off`** + **`In draft`** (`$0.00` spent), all 3 historical campaigns **`Off`**, `Review and publish (8)`
- [14b-postfix-adsets-table.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/14b-postfix-adsets-table.png) — Ad Sets table proving exact 2 draft Ad Sets (`US Mainland` + `Hawaii Locals`, both `In draft`)
- [14c-postfix-ads-table.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/14c-postfix-ads-table.png) — Ads table proving exact 5 draft Ads (zero duplicates, all `In draft` with Rev 2 creatives)

---

## 7. Rev 3 Creatives, Rev 4 Copy & Daily Budget (`$65.00/day`) Launch-Ready Staging (`Review and publish (10)`)

**Updated:** December 11, 2026 · 7:36 PM HST  
**Chrome Tab:** Dedicated Meta Ads Manager tab (`pageId: 11`); all user tabs (Colab L4 notebooks, Supabase, Gmail, Hoʻākea grant) untouched.  
**Safety Status:** **STILL STRICTLY `In draft` / `Off` / `$0.00` live spend** (`Review and publish (10)`). Publish button has **NOT** been clicked pending final 3-Tier QA PASS and explicit GO command.  
**BILLING STATUS (RESOLVED Dec 11 7:44 PM HST):** Account Spending Limit raised live from `$100.00` to **`$300.00`** (`$97.14` spent / **`$202.86` remaining**, proof `23-rev3-billing-300-limit.png`). Spend-limit warning banner cleared (`24a-rev3-banners-reloaded.png`); only non-blocking gray notice `"Verification may be required soon"` remains.

### 7.1 Ad Set Updates (`T4-1` Fixed + Switched to Daily Budget Maxed Under `$65.17/day` DSL)

Both Ad Sets are ring-fenced (**Ad set budget sharing: OFF**), combined Daily Budget = **`$65.00/day`** (safely under Meta's `$65.17/day` account DSL), and both have **`Maui Photo Guests | 495 | Dec 2026`** actively selected & persisted in DOM (`T4-1` FIXED):

| Ad Set | Ad Set ID | Budget Mode & Daily Cap | Start (HST) | End (HST) | Locations | Audience Suggestion (`T4-1`) | Verification Screenshots |
|---|---|---|---|---|---|---|---|
| `US Mainland \| Maui Relief Free 3-Day Express \| 28+` | `120251766405640718` | **Daily budget · `$45.00/day`** (max daily `$78.75`, weekly `$315.00`, Budget Sharing OFF) | **`Dec 11, 2026 · 07:45 PM HST`** | **`Dec 16, 2026 · 06:00 PM HST`** | Inclusion: `United States`; Exclusion: `United States: Hawaii` | Age `28–65+` + **`Maui Photo Guests \| 495 \| Dec 2026`** (persisted!) | [15-rev3-adset1-audience-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/15-rev3-adset1-audience-schedule.png), [15c-rev3-adset1-daily45.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/15c-rev3-adset1-daily45.png) |
| `Hawaii Locals \| Maui Relief Free 3-Day Air \| 25+` | `120251766882690718` | **Daily budget · `$20.00/day`** (max daily `$35.00`, weekly `$140.00`, Budget Sharing OFF) | **`Dec 11, 2026 · 07:45 PM HST`** | **`Dec 15, 2026 · 11:59 PM HST`** | Inclusion: `United States: Hawaii` | Age `25–65+` + **`Maui Photo Guests \| 495 \| Dec 2026`** (persisted!) | [16-rev3-adset2-audience-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/16-rev3-adset2-audience-schedule.png), [16c-rev3-adset2-daily20.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/16c-rev3-adset2-daily20.png) |

### 7.2 All 7 Draft Ads (Rev 3 Creatives + Verbatim Rev 4 Copy + `T4-3` Hardened)

All 5 uploaded Rev 3 assets were SHA-256 verified against `prints/campaigns/christmas-relief-2026/creatives/` (temp staging folder removed after upload). Every static ad verified **`Related media: 0 of 2 selected`** and **`Browser add-ons: Call` OFF** (`App store details` under `Creative setup (1/4)` has no UI toggle in Meta Ads Manager and displays *"No media and text available"*).

#### Ad Set 1 — US Mainland (4 Ads)
1. **Ad 1A (`120251766405650718`) — `Ad1 | Multi-Edition Maui Relief Hero | 4:5 Static`**
   - Creative: `rev3-01-flagship-maui1942-4x5.jpg` (Maui 1942 Geologic Survey front & center; `Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `Maui 1942 3D Relief Maps for Christmas` | Desc: `Order by Dec 16 · From $99` | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 1A (`Haleakalā`, `Kīhei`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_hero_maui1942`
   - Screenshot: [17-rev3-ad1a-maui1942-hero.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/17-rev3-ad1a-maui1942-hero.png)
2. **Ad 1B (`120251766822590718`) — `Ad2 | 7-Edition Maui Relief Carousel`** (renamed from 6-Edition)
   - Format: **7-Card Carousel** in exact order 1..7:
     1. `Maui 1942 3D Geologic Survey` (`rev3-c00-maui-1942-1x1.jpg`, `$139 Unframed · Free 3-Day Air`, `edition=maui-1942-geology&...&utm_content=mainland_carousel_maui1942`)
     2. `Maui Relief · Archival (36x24)` (`maui-relief-archival`)
     3. `Maui · Orange Sunshine (36x24)` (`maui-relief-orange-sunshine`)
     4. `Maui · Rosewood Pink (36x24)` (`maui-relief-rosewood`)
     5. `West Maui Geology (20x28)` (`west-maui-geology`)
     6. `South Maui Geology (20x28)` (`south-maui-geology`)
     7. `Haleakalā Crater 1978 Geology` (`rev2-c04-haleakala.jpg`, unframed museum paper, `haleakala-geology`; Card 9 in Rev 5 9-card carousel)
   - See more URL: updated to `maui-1942-geology` | `Browser add-ons` OFF | Zero errors
   - Primary Text: Verbatim Rev 4 Ad 1B (`Haleakalā`, `Kīhei`, `808-250-7337`)
   - Screenshot: [18-rev3-ad1b-7card-carousel.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/18-rev3-ad1b-7card-carousel.png)
3. **Ad 1C (`120251766822900718`) — `Ad3 | Living Room 36x24 Scale Hero | 4:5 Static`**
   - Creative: `rev3-03-room-maui1942-4x5.jpg` (`Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `Maui 1942 3D Relief · Wall Scale` | Desc: `Free 3-Day Express · By Dec 16` | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 1C (`Haleakalā`, `Kīhei`, `Hahnemühle`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_room_maui1942`
   - Screenshot: [19-rev3-ad1c-maui1942-room.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19-rev3-ad1c-maui1942-room.png)
4. **Ad 1D (NEW · `120251777228520718`) — `Ad4 | All Hawaiian Islands 3D Relief | 4:5 Static`**
   - Creative: `rev3-05-all-islands-4x5.jpg` (Maui 1942, Hawaiʻi Island 1945, Oʻahu 1938, Kauaʻi 1912; `Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `Hawaiian Islands 3D Historic Reliefs` | Desc: `4 Islands · Free 3-Day Express` | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 1D (`Hawaiʻi`, `Oʻahu`, `Koʻolau`, `Kauaʻi`, `Nā Pali`, `Kīhei`, `Hahnemühle`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_all_islands_relief#historic-surveys-block`
   - Screenshot: [20-rev3-ad1d-all-islands.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/20-rev3-ad1d-all-islands.png)

#### Ad Set 2 — Hawaiʻi Locals (3 Ads)
5. **Ad 2A (`120251766882700718`) — `Ad1 | HI Flagship Multi-Edition Hero | 4:5 Static`**
   - Creative: `rev3-01-flagship-maui1942-4x5.jpg` (`Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `Maui 1942 Relief · Free HI 3-Day Air` | Desc: `Order by Dec 15 · No HI Fees` | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 2A (`Hawaiʻi`, `Haleakalā`, `Kīhei`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_hero_maui1942`
   - Screenshot: [19b-rev3-ad2a-hi-maui1942-hero.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19b-rev3-ad2a-hi-maui1942-hero.png)
6. **Ad 2C (`120251766882720718`) — `Ad3 | HI Living Room 36x24 Scale Hero | 4:5 Static`**
   - Creative: `rev3-03-room-maui1942-4x5.jpg` (`Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `Free 3-Day Air to Hawaiʻi · By Dec 15` | Desc: `Designed in Kīhei · From $99` | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 2C (`Haleakalā`, `Hawaiʻi`, `Oʻahu`, `Kauaʻi`, `Kīhei`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_room_maui1942`
   - Screenshot: [19c-rev3-ad2c-hi-maui1942-room.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19c-rev3-ad2c-hi-maui1942-room.png)
7. **Ad 2D (NEW · `120251777344640718`) — `Ad4 | HI All Hawaiian Islands 3D Relief | 4:5 Static`**
   - Creative: `rev3-05-all-islands-4x5.jpg` (`Related media: 0`, `Browser add-ons: Call` OFF)
   - Headline: `4 Hawaiian Islands · 3D Historic Maps` | Desc: `Free HI 3-Day Air · By Dec 15` (verified clean, zero stray text) | CTA: `Shop now`
   - Primary Text: Verbatim Rev 4 Ad 2D (`Oʻahu`, `Kauaʻi`, `Hawaiʻi`, `Kīhei`, `Hahnemühle`, `808-250-7337`)
   - URL: `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_all_islands_relief#historic-surveys-block`
   - Screenshot: [21-rev3-ad2d-hi-all-islands.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/21-rev3-ad2d-hi-all-islands.png)

### 7.3 Final Campaign & Ads Overview Verification Screenshots
- [22-rev3-final-ads-and-campaign-summary.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/22-rev3-final-ads-and-campaign-summary.png) — Ads table proving `Results from 7 ads`, `Review and publish (10)`, all `In draft` with Rev 3 creatives, zero duplicates
- [22b-rev3-campaign-table-status.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/22b-rev3-campaign-table-status.png) — Campaigns table proving Campaign `120251766405630718` is strictly **`Off`** + **`In draft`** (`$0.00` spent), all 3 historical campaigns **`Off`**, and surfacing Meta's active Account Spend Limit warning banner
- [23-rev3-billing-300-limit.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/23-rev3-billing-300-limit.png) — Meta Billing & Payments (`act=4559503117619899`) after updating Account Spending Limit from `$100.00` (`$2.86` remaining) to **`$300.00`** (`Resets manually`, **`$202.86` remaining**, `$97.14` spent, Meta DSL `$65.17/day`) per owner authorization

---

## 8. Rev 5 Creative & Short-Copy Sync (2026-12-11 22:35–22:45 HST)

Applied owner-approved Rev 5 short copy (`03b-ad-copy-rev5-short.md`) verbatim across all 7 ads in Campaign `120251766405630718` and completed Ad 1B's 9-card carousel with the two 300-DPI Maui 1942 detail close-ups (`carousel-00b` SHA-256 `931514805604c115`, `carousel-00c` SHA-256 `d41950b244346066`). Every ad verified `1 of 5` text/headline/description option (zero extra variations), exact Hawaiian diacritics (`ʻ`, `ā`, `ī`), intact destination URLs/UTMs (`#historic-surveys-block` on 1D/2D), CTA `Shop now`, `Browser add-ons` / `Add music` / `Adjust brightness and contrast` OFF, `All edits saved`, zero warnings/errors, and Campaign strictly **`Off`** + **`In draft`** (`$0.00` live spend).

### 8.1 Ad Set 1 — US Mainland (4 Ads)
1. **Ad 1B (`120251766822590718`) — `Ad2 | 7-Edition Maui Relief + 300 DPI Details Carousel` (`9 of 10 cards added`):**
   - Primary Text: `Swipe through every Maui print.\nFree 3-day shipping on unframed prints.\nOrder by Dec 16 for Christmas.`
   - Cards (exact order, image, headline, description, URL):
     1. `Maui 1942 Geologic Survey` | `$139 · Free shipping` | `rev3-c00-maui-1942-1x1.jpg` | `...edition=maui-1942-geology&...&utm_content=mainland_carousel_maui1942`
     2. `Haleakalā Up Close` | `$139 · Free shipping` | `carousel-00b-maui-1942-detail-haleakala-1080x1080.jpg` | `...edition=maui-1942-geology&...&utm_content=mainland_carousel_maui1942_detail1`
     3. `Legend and Inserts Up Close` | `$139 · Free shipping` | `carousel-00c-maui-1942-detail-insets-1080x1080.jpg` | `...edition=maui-1942-geology&...&utm_content=mainland_carousel_maui1942_detail2`
     4. `Maui Archival` | `$139 · Free shipping` | `rev2-c01-archival.jpg` | `...edition=maui-relief-archival&...&utm_content=mainland_carousel_archival`
     5. `Maui Orange Sunshine` | `$139 · Free shipping` | `rev2-c02-orange.jpg` | `...edition=maui-relief-orange-sunshine&...&utm_content=mainland_carousel_orange`
     6. `Maui Rosewood` | `$139 · Free shipping` | `rev2-c03-rosewood.jpg` | `...edition=maui-relief-rosewood&...&utm_content=mainland_carousel_rosewood`
     7. `West Maui` | `$99 · Free shipping` | `rev2-c06-west-maui.jpg` | `...edition=west-maui-geology&...&utm_content=mainland_carousel_west_maui`
     8. `South Maui` | `$99 · Free shipping` | `rev2-c05-south-maui.jpg` | `...edition=south-maui-geology&...&utm_content=mainland_carousel_south_maui`
     9. `Haleakalā Crater` | `$109 · Free shipping` | `rev2-c04-haleakala.jpg` | `...edition=haleakala-geology&...&utm_content=mainland_carousel_haleakala`
   - Toggles verified OFF: `Single media`, `Collection`, `Dynamic description`, `Profile end card`, `Highlight carousel card`, `Visual touch-ups`, `Add music`, `Add animation`, `Enhance CTA`, `Browser add-ons` (`Advantage+ creative enhancements (0/6)`).
   - Screenshots: [24i-rev5-ad1b-9card-details.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24i-rev5-ad1b-9card-details.png), [24i2-rev5-ad1b-cards89-enhancements.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24i2-rev5-ad1b-cards89-enhancements.png), [24i2-rev5-ad1b-enhancements-off.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24i2-rev5-ad1b-enhancements-off.png), [26d-ad1b-collage-modal.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26d-ad1b-collage-modal.png), [26d-ad1b-card-urls.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26d-ad1b-card-urls.png)
2. **Ad 1A (`120251766405650718`) — `Ad1 | Multi-Edition Maui Relief Hero | 4:5 Static`:**
   - Primary Text: `Historic Maui maps, rebuilt in 3D relief.\nFree 3-day shipping on unframed prints.\nOrder by Dec 16 for Christmas.`
   - Headline: `Maui 3D Relief Maps` | Desc: `Free 3-day shipping` | URL: `...edition=maui-1942-geology&...&utm_content=mainland_hero_maui1942`
   - Screenshot: [24j-rev5-ad1a.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad1a.png)
3. **Ad 1C (`120251766822900718`) — `Ad3 | Living Room 36x24 Scale Hero | 4:5 Static`:**
   - Primary Text: `The gift that goes straight on the wall.\nFree 3-day shipping on unframed prints.\nOrder by Dec 16 for Christmas.`
   - Headline: `Maui 1942 in 3D Relief` | Desc: `Order by Dec 16` | URL: `...edition=maui-1942-geology&...&utm_content=mainland_room_maui1942`
   - Screenshot: [24j-rev5-ad1c.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad1c.png)
4. **Ad 1D (`120251777228520718`) — `Ad4 | All Hawaiian Islands 3D Relief | 4:5 Static`:**
   - Primary Text: `Maui, Big Island, Oʻahu, and Kauaʻi. Rebuilt in 3D relief.\nFree 3-day shipping on unframed prints.\nOrder by Dec 16 for Christmas.`
   - Headline: `Hawaiian Islands in 3D Relief` | Desc: `Free 3-day shipping` | URL: `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=mainland_all_islands_relief#historic-surveys-block`
   - Screenshot: [24j-rev5-ad1d.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad1d.png)

### 8.2 Ad Set 2 — Hawaiʻi Locals (3 Ads)
5. **Ad 2A (`120251766882700718`) — `Ad1 | HI Flagship Multi-Edition Hero | 4:5 Static`:**
   - Primary Text: `Designed in Kīhei.\nFree 3-day air to Hawaiʻi on unframed prints.\nOrder by Dec 15 for Christmas.`
   - Headline: `Maui 3D Relief Maps` | Desc: `No Hawaiʻi shipping fees` | URL: `...edition=maui-1942-geology&...&utm_content=hi_hero_maui1942`
   - Screenshot: [24j-rev5-ad2a.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad2a.png)
6. **Ad 2C (`120251766882720718`) — `Ad3 | HI Living Room 36x24 Scale Hero | 4:5 Static`:**
   - Primary Text: `Shipping to Hawaiʻi is free on unframed prints.\n3-day air. Order by Dec 15 for Christmas.`
   - Headline: `Free 3-Day Air to Hawaiʻi` | Desc: `Designed in Kīhei` | URL: `...edition=maui-1942-geology&...&utm_content=hi_room_maui1942`
   - Screenshot: [24j-rev5-ad2c.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad2c.png)
7. **Ad 2D (`120251777344640718`) — `Ad4 | HI All Hawaiian Islands 3D Relief | 4:5 Static`:**
   - Primary Text: `Your island in 3D relief.\nFree 3-day air to Hawaiʻi on unframed prints.\nOrder by Dec 15 for Christmas.`
   - Headline: `Maui, Big Island, Oʻahu, Kauaʻi` | Desc: `Order by Dec 15` | URL: `https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=christmas_relief_2026&utm_content=hi_all_islands_relief#historic-surveys-block`
   - Screenshot: [24j-rev5-ad2d.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/24j-rev5-ad2d.png)

---

## 9. Published Live Confirmation (2026-12-12 01:22 AM HST / `2026-12-12T11:22Z`)

Following formal **QA Tier 3 PASS** (`qa/rev3-tier3.md`) and explicit owner launch directive (*"Start them now because there's going to be people on the mainland waking up"*), Campaign `120251766405630718` (**1 Campaign + 2 Ad Sets + 7 Ads = 10/10 items**) was published live in Meta Ads Manager (`act=4559503117619899`, Business `1078634744767618`) with **ZERO publish errors** and **ZERO remaining unpublished drafts** (`Review and publish` disabled).

- **Campaign:** `Pathfindr | Maui Relief Christmas Express | Dec 2026` (`120251766405630718`)
  - **Toggle:** **`On`** | **Delivery Status:** **`In review`** (refreshed live after publish)
  - **Budget Structure:** `Ad set budget` ON (`$65.00/day` combined: `$45.00/day` US Mainland + `$20.00/day` Hawaiʻi Locals) | `Ad set budget sharing` **OFF** | Account Spending Limit `$300.00` (`$202.86` remaining headroom)
- **Ad Set 1 (`120251766405640718` — `US Mainland | Maui Relief Free 3-Day Express | 28+`):**
  - **Toggle:** **`On`** | **Status:** **`Processing` / `In review`** | **Budget:** `$45.00/day` | **Bid/Delivery:** `Highest volume` / `Standard`
  - **Schedule:** Start **`Sat Dec 12, 2026 · 01:26 AM HST`** | End **`Wed Dec 16, 2026 · 6:00 PM HST`**
  - **Ads Published (4/4 On):** Ad 1A (`120251766405650718`), Ad 1B 9-Card Carousel (`120251766822590718`), Ad 1C (`120251766822900718`), Ad 1D (`120251777228520718`)
- **Ad Set 2 (`120251766882690718` — `Hawaii Locals | Maui Relief Free 3-Day Air | 25+`):**
  - **Toggle:** **`On`** | **Status:** **`Processing` / `In review`** | **Budget:** `$20.00/day` | **Bid/Delivery:** `Highest volume` / `Standard`
  - **Schedule:** Start **`Sat Dec 12, 2026 · 01:26 AM HST`** | End **`Tue Dec 15, 2026 · 11:59 PM HST`**
  - **Ads Published (3/3 On):** Ad 2A (`120251766882700718`), Ad 2C (`120251766882720718`), Ad 2D (`120251777344640718`)
- **Historical Campaigns Isolation Verified:** All 3 historical campaigns (`Pathfindr | Maui Christmas Gifts | Dec 2026`, `Pathfindr | Maui Geology Studio | Dec 2026`, `Pathfindr | All Islands ABC | $100 Launch`) remain strictly **`Off`**.
- **Live Proof Screenshots (Visually Inspected):**
  - [25-rev5-published-live.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/25-rev5-published-live.png) — Campaigns table showing `Pathfindr | Maui Relief Christmas Express | Dec 2026` **`On`** · **`In review`**, all 3 historical campaigns **`Off`**, `Review and publish` disabled (`0` drafts remaining)
  - [25b-rev5-published-ads.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/25b-rev5-published-ads.png) — Ads table showing `Results from 7 ads`, all **`On`** · **`Processing`**
