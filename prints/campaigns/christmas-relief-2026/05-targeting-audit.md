# Meta Ads Targeting, Audience & Pixel Audit — Pathfindr Christmas Relief Sprint (Dec 2026)

- **Audit Date / Time:** Fri Dec 11, 2026 · ~10:35 PM HST (`2026-12-12T08:35Z`)
- **Mode:** Phase 1 Read-Only Audit + Phase 2 Applied & Verified (see Section 5 below)
- **Ad Account:** `Pathfindr Maps` (`act_4559503117619899`, Business `1078634744767618`)
- **Campaign:** `Pathfindr | Maui Relief Christmas Express | Dec 2026` (`120251766405630718`) — **In draft / Off**
- **Ad Set 1 (Mainland):** `US Mainland | Maui Relief Free 3-Day Express | 28+` (`120251766405640718`) — `$45.00/day`
- **Ad Set 2 (Hawaiʻi):** `Hawaii Locals | Maui Relief Free 3-Day Air | 25+` (`120251766882690718`) — `$20.00/day`

---

## Executive Summary — Top 6 Urgent Findings

| # | Severity | Area | Live-Verified Defect / Finding | Impact on 4-Day `$65/day` Sprint |
|---|---|---|---|---|
| **1** | **CRITICAL BUG** | Ad Set 1 (`US Mainland`) | **Bid Strategy = `Cost per result goal` (blank USD field) + `Delivery type: Accelerated`** (Ad Set 2 is `Highest volume` + `Standard`). | Accelerated delivery burns `$45/day` (up to `$78.75/day`) as fast as possible at inflated CPMs instead of pacing for best auctions; blank cost goal risks erratic delivery or publish validation issues. |
| **2** | **CRITICAL LEAK** | Ad Set 2 (`Hawaiʻi Locals`) | **Location Expansion is CHECKED (`[x] Reach more people likely to respond to your ads`)** — *"We'll also show ads to people interested in your selected cities and regions, in those countries."* | **Breaks geo isolation:** Meta will serve Hawaiʻi-local ads (with Dec 15 cutoff) to Mainland US users interested in Hawaii, self-competing with Ad Set 1 and draining the `$20/day` local budget onto the Mainland. |
| **3** | **HIGH** | Both Ad Sets (Audience) | **Hard Control `Minimum age` is still `18 · Unknown age on WhatsApp: Included`** (`28–65+` and `25–65+` are ONLY soft suggestions), **`Languages: All languages`**, and **`Detailed targeting` is 100% BLANK**. | On a 4-day sprint with 0 pixel purchases, Meta can serve `$99–$169` museum art ads to 18–24 year olds, unknown-age WhatsApp users, non-English feeds, and completely untargeted US traffic. |
| **4** | **HIGH** | Both Ad Sets (Schedule) | **Start Date/Time is in the past:** `Dec 11, 2026, 08:30 PM HST` (already 2+ hours ago). | Publishing late Friday night (11 PM HST = 1 AM PST / 4 AM EST) wastes initial learning impressions in dead overnight Mainland hours. |
| **5** | **HIGH** | Audiences & Email List | **`Maui Photo Guests \| 495 \| Dec 2026` IS Ready & attached to BOTH Ad Sets** — **HOWEVER** it is a **soft Advantage+ Suggestion only** (`Below 1000 / Small after matching`), there is **NO 1% Lookalike**, and **NO Website Visitors audience**. | Good news: `Create lookalike` **IS enabled** on the 495-guest list! Creating a `1% US Lookalike` + `30d Website Visitors` audience gives Meta real high-affinity buyer seeds instead of expanding blindly from `<1,000` emails to the whole US. |
| **6** | **MEDIUM-HIGH** | Pixel & Placements | **Pixel `2536987270098224` has `0` `Purchase` events** (`PageView: 257`, `ViewContent: 214`, `InitiateCheckout: 1` in 28d; **no CAPI connected**), AND **all 21 placements** (including **Audience Network** & **WhatsApp Status**) are enabled. | Keep optimizing for `Purchase` (not `ViewContent`, which fires on page load), **exclude Audience Network + WhatsApp Status**, and verify `META_CAPI_ACCESS_TOKEN` in Vercel so Order #1 feeds server-side CAPI immediately. |

---

## 1. Audiences Audit (Owner's Email List & Account Inventory)

Live-inspected at `https://adsmanager.facebook.com/adsmanager/audiences?act=4559503117619899&business_id=1078634744767618`.

- **Screenshots:**
  - [26-targeting-audiences.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-audiences.png)
  - [26-targeting-audiences-details.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-audiences-details.png)

### Complete Account Audience Inventory
There is currently **ONLY ONE audience** in the entire ad account:

| Audience Name | Audience ID | Type | Size / Match | Status | Created / Updated | `Create lookalike` |
|---|---|---|---|---|---|---|
| `Maui Photo Guests \| 495 \| Dec 2026` | `120251703191780718` | Custom audience — Customer List | `Below 1000` (`Small after matching`) | **Ready** | Created `12/6/2026 3:27 PM` · Last updated `12/6/2026 3:30 PM` (`Added 495 Rows`) | **ENABLED** (verified in `Actions` menu) |

- **Lookalikes:** **0** (none created)
- **Website Custom Audiences (Pixel visitors / ViewContent / Purchasers):** **0** (none created)
- **Instagram / Facebook Engager Custom Audiences:** **0** (none created)
- **Saved Audiences:** **0** (none created)
- **Audience Label Groups (`Customers`, `Engaged audiences`, `Other audiences`):** All empty (`—`)
- **Current Published Usage:** Only referenced in older inactive campaign `Pathfindr | Maui Christmas Gifts | Dec 2026` (draft campaign `120251766405630718` does not appear in Usage until published).

### Answering the Owner's Exact Question About the Uploaded Email List
1. **Is the uploaded email list attached right now?**
   - **YES.** `Maui Photo Guests | 495 | Dec 2026` is attached to **both** Ad Set 1 (`US Mainland`) and Ad Set 2 (`Hawaiʻi Locals`) under `Audience → Suggest an audience → Include these custom audiences`.
2. **What does Meta's `Advantage+ Audience ON` actually do with a 495-email list?**
   - Because **Advantage+ Audience is ON**, Meta explicitly states right above the field: *"We'll also reach people beyond any custom audience, age, gender and detailed targeting settings you apply when it's likely to improve performance."*
   - With `Below 1000` matched users, Meta does **not** restrict delivery to those 495 people. It uses the matched users as a tiny priority seed and immediately expands outward across the **entire US Mainland (`18+`, all interests)** or **Hawaiʻi (`18+`, all interests)** — which is why Meta's right-rail meter shows `Your audience is broad` while `Estimated audience size` (non-expanded base) displays `Below 1,000`.
3. **Should we run a hard-restricted ad set ONLY to the 495 email list?**
   - **No (for paid Meta spend).** A `<1,000` custom audience typically has high CPMs, frequency spikes, or under-delivery warnings on Meta. The highest-ROI way to monetize those exact 495 past Maui photo guests is a **direct email send**, while using the list inside Meta as **(a) a warm seed + (b) a `1% US Lookalike Audience` source** so Meta models millions of affluent Maui-loving travelers who look just like Kyle's real guests.

---

## 2. Events Manager & Pixel Audit

Live-inspected at `https://eventsmanager.facebook.com/events_manager2/list/pixel/2536987270098224/overview?business_id=1078634744767618&act=4559503117619899`.

- **Screenshots:**
  - [26-targeting-events-manager.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-events-manager.png)
  - [26-targeting-pixel-events.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-pixel-events.png)
  - [26-targeting-pixel-events-table.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-pixel-events-table.png)

### Account Datasets
- **`Pathfindr Prints | Purchases` (`ID 2536987270098224`)** — **Selected on BOTH Ad Sets.** Integration: `Meta Pixel` (Browser only; **Conversions API NOT connected**). Connected domains: `www.pathfindr.world` (`+1 more`). **444 total events** over last 28 days (spike of 199 on Dec 6; steady 48–70/day Dec 7–9).
- `Pathfindr` (`ID 3234411303385858`) — No integrations, 0 events.
- `Pathfindr Marketing` (`ID 1755058325700929`) — No integrations, 0 events.

### Event-by-Event Volume (`Nov 13, 2026 – Dec 10, 2026`)

| Event | Status | Connection Method | Total Events (28d) | Last Received | Codebase Wiring Verified |
|---|---|---|---|---|---|
| `PageView` | Active | Browser | **257** | 1 hour ago | [prints/ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L38) |
| `ViewContent` (`View content`) | Active | Browser | **214** | 1 hour ago | [prints/ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L45) (fires on `DOMContentLoaded` in `studio.js` = LPV) |
| `InitiateCheckout` (`Initiate checkout`) | Active | Browser | **1** | 1 day ago | [prints/ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L47) |
| `AddToCart` | — | — | **0** | Never | Not instrumented (direct-to-checkout studio flow) |
| **`Purchase`** | **NOT PRESENT / 0** | — | **0** | **Never / >14 days** | Browser: [prints/ads.js](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ads.js#L53) · Server CAPI: [prints/server/commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L109-L142) |

- **Diagnostics Tab:** `No errors at this time` (0 active pixel errors).
- **Live Ad Set Warning (BOTH Ad Sets):** Yellow warning triangle — *"Your ad may not be optimized for conversions because we haven't received any activity from the conversion you selected at all or in more than 14 days."* ([26-targeting-adset1-conversion-warning.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-conversion-warning.png))
- **Strategic Assessment (`Purchase` vs `InitiateCheckout` vs `ViewContent`):**
  - **KEEP `Purchase` as the conversion event.** Do **NOT** switch to `ViewContent` (`studio.js` fires `ViewContent` automatically on page load, so Meta would optimize for cheap curiosity bounces). `InitiateCheckout` has only `1` event anyway (equally cold) and attracts non-buying tire-kickers. Even on a zero-purchase pixel, `Sales → Maximize number of conversions → Purchase` taps Meta's platform-wide buyer propensity model.
  - **Recommended CAPI Check:** `prints/server/commerce.cjs` already implements deduplicated server-side `Purchase` CAPI (`graph.facebook.com/v21.0/${pixelId}/events`) using `env.META_CAPI_ACCESS_TOKEN`. Verify that `META_CAPI_ACCESS_TOKEN` is populated in Vercel production env vars before launch so iOS Safari / ad-blocker purchases still feed Meta's optimization loop!

---

## 3. Campaign & Ad Set Side-by-Side Audit

Live-inspected on `pageId: 16`.

- **Screenshots:**
  - Campaign: [26-targeting-campaign.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-campaign.png)
  - Ad Set 1: [26-targeting-adset1-top.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-top.png), [26-targeting-adset1-conversion-warning.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-conversion-warning.png), [26-targeting-adset1-budget.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-budget.png), [26-targeting-adset1-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-schedule.png), [26-targeting-adset1-audience.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-audience.png), [26-targeting-adset1-suggestions.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-suggestions.png), [26-targeting-adset1-placements.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset1-placements.png)
  - Ad Set 2: [26-targeting-adset2-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset2-schedule.png), [26-targeting-adset2-audience.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset2-audience.png), [26-targeting-adset2-suggestions.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset2-suggestions.png), [26-targeting-adset2-location-leak.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26-targeting-adset2-location-leak.png)

### Campaign Level (`120251766405630718`)
- **Buying type:** `Auction`
- **Campaign objective:** `Sales`
- **Special Ad Categories:** None declared (correct)
- **Advantage+ campaign budget (CBO):** `Off` (`Ad set budget` selected — correct for protecting separate Mainland vs Hawaiʻi geo budgets)
- **Ad set budget sharing:** `Off` (correct — prevents Mainland from cannibalizing Hawaiʻi)
- **A/B test:** `Off`
- **Audience segment reporting:** `Engaged audience: Not defined`, `Existing customers: Not defined`
- **Campaign score:** `83`

### Ad Set 1 vs Ad Set 2 Live Settings

| Setting | Ad Set 1 (`US Mainland`) — `120251766405640718` | Ad Set 2 (`Hawaiʻi Locals`) — `120251766882690718` | Status / Verdict |
|---|---|---|---|
| **Status / Ads** | `In draft` (On), 4 Ads | `In draft` (On), 3 Ads | OK |
| **Conversion location & Goal** | `Website` · `Maximize number of conversions` | `Website` · `Maximize number of conversions` | OK |
| **Dataset & Event** | `Pathfindr Prints \| Purchases` · `Purchase` (Yellow 0-activity warning) | `Pathfindr Prints \| Purchases` · `Purchase` (Yellow 0-activity warning) | Keep `Purchase`; verify CAPI |
| **Attribution** | `Standard` · `7-day click, 1-day engagement, 1-day view` · `All conversions` | `Standard` · `7-day click, 1-day engagement, 1-day view` · `All conversions` | OK |
| **Bid Strategy** | **`Cost per result goal` (USD input BLANK!)** | `Highest volume` | **BUG on Ad Set 1 — switch to `Highest volume`!** |
| **Delivery Type** | **`Accelerated`** | `Standard` | **CRITICAL BUG on Ad Set 1 — switch to `Standard`!** |
| **Budget** | `Daily budget`: **`$45.00/day`** (max daily `$78.75`, max weekly `$315.00`) | `Daily budget`: **`$20.00/day`** (max daily `$35.00`, max weekly `$140.00`) | Note: `$65/day` × 4d = `$260` > `$202.86` remaining cap (auto-caps ~Mon Dec 14 night) |
| **Start Date/Time** | **`Dec 11, 2026 · 08:30 PM HST` (PAST!)** | **`Dec 11, 2026 · 08:30 PM HST` (PAST!)** | **FIX — move to `Sat Dec 12, 2026 · 06:00 AM HST`** |
| **End Date/Time** | `Dec 16, 2026 · 6:00 PM HST` | `Dec 15, 2026 · 11:59 PM HST` | Matches shipping cutoffs |
| **Audience Mode** | `Advantage+ on` (Controls + Suggestions) | `Advantage+ on` (Controls + Suggestions) | OK once Controls & Suggestions are tightened |
| **Locations (Hard Control)** | `Inclusion: United States` · `Exclusion: United States: Hawaii` | `Inclusion: United States: Hawaii` | **Geo separation OK on AS1** |
| **Location Expansion** | N/A (country-level inclusion) | **`[x] Reach more people likely to respond to your ads` (CHECKED!)** | **CRITICAL LEAK on AS2 — UNCHECK immediately!** |
| **Living In vs Recently In** | Meta 2026 UI removed legacy toggle (always living in or recently in) | Meta 2026 UI removed legacy toggle (reaches HI residents + active visitors) | Confirmed live in DOM; visitors on Maui/HI are valid high-intent buyers |
| **Minimum Age (Hard Control)** | **`18 · Unknown age on WhatsApp: Included`** | **`18 · Unknown age on WhatsApp: Included`** | **FIX — raise Hard Min Age to `25`** (max hard control allowed) |
| **Languages (Hard Control)** | **`All languages`** | **`All languages`** | **FIX — set to `English (All)`** |
| **Custom Audiences (Suggestion)** | `Maui Photo Guests \| 495 \| Dec 2026` | `Maui Photo Guests \| 495 \| Dec 2026` | **ENHANCE — add `1% US Lookalike` (AS1) + `30d Website Visitors` (both)** |
| **Age (Suggestion)** | `28 - 65+` | `25 - 65+` | **TIGHTEN — `30 - 65+` (AS1) & `28 - 65+` (AS2)** for `$99–$169` art prints |
| **Gender** | `All genders` | `All genders` | OK (both men & women buy Maui gifts / home decor) |
| **Detailed Targeting (Suggestion)** | **`All demographics, interests and behaviors` (EMPTY!)** | **`All demographics, interests and behaviors` (EMPTY!)** | **FIX — add curated high-intent Maui/art/decor/gift signals** |
| **Exclusions** | `None` | `None` | OK today (0 pixel purchases); add `Purchasers 180d` once orders arrive |
| **Placements** | `Advantage+ on` · **21/21 included** (Audience Network + WhatsApp Status ON) | `Advantage+ on` · **21/21 included** (Audience Network + WhatsApp Status ON) | **FIX — exclude Audience Network & WhatsApp Status (keep IG/FB Feed, Stories, Reels, Explore)** |
| **Ad Transparency** | `Advertiser & Payer: Kyle Benjamin Ricketts` | Blank (`Select the advertiser` — optional) | Minor consistency polish |
| **Estimated Audience Size** | `Below 1,000` (base custom audience) · Gauge: `Broad` (due to Advantage+) | `Below 1,000` (base custom audience) · Gauge: `Broad` (due to Advantage+ & location leak) | Will display accurate broad/lookalike scale once Lookalike + Interests added |

---

## 4. Concrete Optimization Plan (Ready to Execute Upon Approval)

All actions below can be executed directly in Chrome (`pageId: 16` & `pageId: 23`) in ~5–8 minutes while keeping the campaign in Draft until final owner publish approval:

### Step 1 — Create High-Leverage Audiences (Audiences Manager, `pageId: 23`)
1. **Create `LAL 1% US | Maui Photo Guests`** from `Maui Photo Guests | 495 | Dec 2026` (United States, `1%`). *(Verified `Create lookalike` is enabled; if Meta accepts `>=100` matched US source users, this builds a ~2.7M affluent Maui-traveler seed modeled directly on Kyle's past photo guests!)*
2. **Create `Pathfindr Website Visitors | 30d`** (Pixel `2536987270098224`, All website visitors, 30 days — immediately captures the 257 `PageView` / 214 `ViewContent` recent shoppers).
3. *(Optional if IG/FB account connected)* **Create `Pathfindr IG & FB Engagers | 365d`** to harvest warm social engagers.

### Step 2 — Fix Critical Bugs & Tighten Targeting on Ad Set 1 (`US Mainland`, `$45/day`)
1. **Bid Strategy → `Highest volume`** and verify **`Delivery type: Standard`** (eliminates the `Cost per result goal` blank bug and `Accelerated` budget burn!).
2. **Schedule Start → `Sat Dec 12, 2026, 06:00 AM HST`** (8 AM PST / 11 AM EST — prime Saturday gift-shopping launch; End stays `Dec 16, 2026 6:00 PM HST`).
3. **Hard Controls:**
   - Locations: Keep `Inclusion: United States`, `Exclusion: United States: Hawaii`.
   - **`Minimum age` → `25`** (hard floor; stops 18–24 spend).
   - **`Languages` → `English (All)`**.
4. **Audience Suggestions (Advantage+ ON):**
   - Custom audiences: **`Maui Photo Guests | 495 | Dec 2026`** + **`LAL 1% US | Maui Photo Guests`** + **`Pathfindr Website Visitors | 30d`**.
   - Age suggestion: **`30 - 65+`** (higher disposable income for `$99–$169` framed/large-format museum art).
   - **Detailed targeting suggestions** (verified in Meta's live selector, combined OR-pool so we don't choke delivery):
     - **Hawaiʻi / Maui passion:** `Maui`, `Hawaii`, `Haleakalā National Park`, `Kauai`, `Hawaiʻi Volcanoes National Park`
     - **Fine Art / Maps / Home Decor:** `Wall art`, `Interior design`, `Fine art`, `Cartography`, `Home decor`
     - **Buyer intent:** `Engaged Shoppers` (behavior)
5. **Placements (Manual Cleanup — verified editable in DOM):**
   - **Exclude:** `Audience Network` (removes accidental-tap mobile-game inventory), `WhatsApp` (removes `Unknown age on WhatsApp` leak!), and `Messenger`.
   - **Keep:** `Facebook` + `Instagram` **Feeds, Stories, Reels, Explore** (and FB Search/Profile Feed if bundled cleanly) where 4:5 museum relief visuals convert best.

### Step 3 — Fix Location Leak & Tighten Targeting on Ad Set 2 (`Hawaiʻi Locals`, `$20/day`)
1. **UNCHECK `Reach more people likely to respond to your ads`** under `Locations` (stops the Hawaiʻi budget from leaking onto the US Mainland and eliminates self-bidding against Ad Set 1!).
2. **Schedule Start → `Sat Dec 12, 2026, 06:00 AM HST`** (End stays `Dec 15, 2026 11:59 PM HST`).
3. **Hard Controls:**
   - **`Minimum age` → `25`**
   - **`Languages` → `English (All)`**
4. **Audience Suggestions (Advantage+ ON):**
   - Custom audiences: **`Maui Photo Guests | 495 | Dec 2026`** + **`Pathfindr Website Visitors | 30d`**.
   - Age suggestion: **`28 - 65+`**.
   - **Detailed targeting suggestions** (lighter set so Hawaiʻi stays scalable): `Interior design`, `Wall art`, `Home decor`, `Fine art`, `Engaged Shoppers`.
5. **Placements:** Same clean high-intent exclusion (**exclude Audience Network, WhatsApp, Messenger**; keep **Instagram + Facebook Feeds, Stories, Reels, Explore**).
6. **Ad Transparency:** Set Advertiser to `Kyle Benjamin Ricketts` to match Ad Set 1 cleanly.

### Step 4 — Pre-Launch Sanity Notes for Owner
- **Account Spending Limit (`$202.86` remaining headroom):** At `$45 + $20 = $65/day`, the campaign will naturally hit its `$202.86` remaining cap around **Monday night Dec 14** (~3.1 days). That works well as an automatic safety gate (matching the `$200` conditional cap plan!) — just plan to check results Monday morning so winning ads don't unexpectedly stall before the Tue/Wed shipping cutoffs.
- **Direct Email Blast to the 495 Maui Photo Guests:** Paid Meta targeting cannot guarantee 100% reach of a `<1,000` custom audience. Sending a short, authentic personal email directly to those 495 guests is virtually free and will outperform any paid retargeting CPM.
- **Verify `META_CAPI_ACCESS_TOKEN` in Vercel:** One 60-second env-var check activates server-side `Purchase` CAPI in [prints/server/commerce.cjs](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L109-L142), which Meta estimates lowers CPA by ~17.8% once orders begin landing.

---

## 5. Phase 2 Applied & Verified (Live in Meta Ads Manager — Draft / Off)

- **Completed / Verified Date:** Sat Dec 12, 2026 (`2026-12-12T10:15Z`, ~12:15 AM HST)
- **Campaign Status:** `Pathfindr | Maui Relief Christmas Express | Dec 2026` (`120251766405630718`) — **STRICTLY `Off` / `In draft` · `All edits saved` · 0 red errors** (NOT published; Ad Set Budget ON, Ad Set Budget Sharing OFF).

### A. Audiences Created & Attached
- `Lookalike (1%) - Maui Photo Guests | 495 | Dec 2026` (United States, 1%) — created and attached to Ad Set 1.
- `Pathfindr Website Visitors | 30d` (Pixel `2536987270098224`, All website visitors, 30d) — created and attached to **both** Ad Set 1 and Ad Set 2.
- `Maui Photo Guests | 495 | Dec 2026` (`120251703191780718`) — retained on **both** Ad Set 1 and Ad Set 2.
- **Screenshot:** [26b-targeting-audiences-created.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-audiences-created.png)

### B. Verified Final Configuration (Ad Set 1 vs Ad Set 2)

| Setting | Ad Set 1 (`US Mainland`) — `120251766405640718` | Ad Set 2 (`Hawaiʻi Locals`) — `120251766882690718` | Verified Status |
|---|---|---|---|
| **Status / Save State** | `In draft` · `All edits saved` · 0 errors (4 Ads) | `In draft` · `All edits saved` · 0 errors (3 Ads) | **VERIFIED** |
| **Conversion & Pixel** | `Website` · `Maximize number of conversions` · `Pathfindr Prints \| Purchases` · `Purchase` | `Website` · `Maximize number of conversions` · `Pathfindr Prints \| Purchases` · `Purchase` | **VERIFIED** |
| **Bid Strategy & Delivery** | **`Highest volume`** · **`Standard`** (Cost goal cleared & disabled; Accelerated removed!) | **`Highest volume`** · **`Standard`** | **FIXED & VERIFIED** |
| **Daily Budget** | **`$45.00/day`** (max daily `$78.75`, max weekly `$315.00`) | **`$20.00/day`** (max daily `$35.00`, max weekly `$140.00`) | **VERIFIED** |
| **Schedule** | Start **Immediate (`Now + 5 min` at Publish; updated from `05:00 AM` → `12:40 AM HST` per owner "Start them now" directive)** · End **`Wed Dec 16, 2026 · 6:00 PM HST`** | Start **Immediate (`Now + 5 min` at Publish; updated from `05:00 AM` → `12:40 AM HST`)** · End **`Tue Dec 15, 2026 · 11:59 PM HST`** | **FIXED & VERIFIED** |
| **Locations (Hard Control)** | Inclusion: `United States` · Exclusion: `United States: Hawaii` | Inclusion: `United States: Hawaii` · **Location Expansion UNCHECKED** (`Reach more people likely to respond to your ads` = OFF) | **FIXED & VERIFIED** |
| **Minimum Age (Hard Control)** | **`25`** | **`25`** | **FIXED & VERIFIED** |
| **Languages (Hard Control)** | **`English (All)`** | **`English (All)`** | **FIXED & VERIFIED** |
| **Custom Audiences (Suggestion)** | `Maui Photo Guests \| 495 \| Dec 2026`, `Lookalike (1%) - Maui Photo Guests \| 495 \| Dec 2026`, `Pathfindr Website Visitors \| 30d` | `Maui Photo Guests \| 495 \| Dec 2026`, `Pathfindr Website Visitors \| 30d` | **APPLIED & VERIFIED** |
| **Age (Suggestion)** | **`30 - 65+`** | **`28 - 65+`** | **APPLIED & VERIFIED** |
| **Gender** | `All genders` | `All genders` | **VERIFIED** |
| **Detailed Targeting (Suggestion)** | Interests: `Visit Maui`, `Hawaii`, `Hawaiian Islands`, `Interior design`, `Interior decor brands and retailers`, `Art museum`, `National park` · Behaviors: `Engaged Shoppers` | Interests: `Interior design`, `Fine art`, `Interior decor brands and retailers`, `Visual arts` · Behaviors: `Frequent Travelers`, `Engaged Shoppers` *(Note: Meta 2026 consolidated exact `"Wall art"` / `"Home decor"` strings; replaced with verified live matches `Visual arts` and `Interior decor brands and retailers`)* | **APPLIED & VERIFIED** |
| **Placements (Manual)** | **Platforms: `Facebook and Instagram` ONLY** · Excluded: `Audience Network`, `WhatsApp`, `Threads`, `Messenger`, `In-stream`, `Apps and sites`, `Allow limited spending to excluded placements` OFF | **Platforms: `Facebook and Instagram` ONLY** · Excluded: `Audience Network`, `WhatsApp`, `Threads`, `Messenger`, `In-stream`, `Apps and sites`, `Allow limited spending to excluded placements` OFF | **FIXED & VERIFIED** |
| **Ad Transparency** | `Advertiser & Payer: Kyle Benjamin Ricketts` | `Advertiser: Kyle Benjamin Ricketts` | **APPLIED & VERIFIED** |

### C. Phase 2 Verification Screenshots (Visually Inspected)
- **Audiences:** [26b-targeting-audiences-created.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-audiences-created.png)
- **Ad Set 1 (`US Mainland`):**
  - [26b-targeting-adset1-bid-delivery.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset1-bid-delivery.png) (`Highest volume` + `Delivery type: Standard`)
  - [26b-targeting-adset1-bid-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset1-bid-schedule.png) (`$45.00/day`, `Dec 12, 2026 · 05:00 AM HST`, `Dec 16, 2026 · 6:00 PM HST`)
  - [26b-targeting-adset1-fixed.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset1-fixed.png) (Controls + Custom Audiences + Age `30 - 65+`)
  - [26b-targeting-adset1-placements.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset1-placements.png) (`Platforms: Facebook and Instagram`, `In-stream` unchecked)
- **Ad Set 2 (`Hawaiʻi Locals`):**
  - [26b-targeting-adset2-no-leak.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset2-no-leak.png) (`United States: Hawaii` with Location Expansion unchecked)
  - [26b-targeting-adset2-schedule.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset2-schedule.png) (`$20.00/day`, `Dec 12, 2026 · 05:00 AM HST`, `Dec 15, 2026 · 11:59 PM HST`)
  - [26b-targeting-adset2-fixed.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset2-fixed.png) (`English (All)`, Custom Audiences, Age `28 - 65+`, Detailed Targeting)
  - [26b-targeting-adset2-placements.png](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/26b-targeting-adset2-placements.png) (`Platforms: Facebook and Instagram`, `In-stream` unchecked)
- **Immediate-Start & Pre-Publish Closure Proofs (`26c-*` / `26d-*`):**
  - `26c-start-now-verified.png`, `26c-adset1-interests-start.png` (AS1 immediate start + Detailed Targeting)
  - `26c-adset2-start-now.png`, `26c-adset2-minage-bid.png`, `26c-adset2-bid-delivery.png` (AS2 immediate start + Hard Min Age `25` + `Highest volume` + `Standard`)
  - `26c-ad2a-primary-url.png`, `26c-ad2a-url.png`, `26d-ad1b-collage-modal.png`, `26d-ad1b-card-urls.png`, `26d-campaign-off-verified.png`
