# Pathfindr Video Research & Growth Analytics Framework

**Framework Baseline Date:** 2026-12-15 (Hawaii Standard Time)  
**Baseline Status:** Pre-launch organic baseline (zero historical short-form video metrics exist yet across TikTok, Instagram Reels, YouTube Shorts, Facebook Reels, or X video). All target thresholds below serve as initial decision benchmarks until 30 days of verified Pathfindr telemetry establish live channel medians.

---

## 1. Ongoing Video Research Workflow

Pathfindr treats short-form research as a structured weekly studio habit rather than random scrolling. Every research cycle feeds `social-studio/seed_data.json` (`research_ideas`) and informs the next wave of Video Studio scripts and Print Explainers.

### Research Sourcing Lanes (45 Minutes Every Friday HST)
1. **Ancient Astronomy & Esoteric History (`Pathfindr Astro Tool` Wedge):** Audit top-performing 30 to 60 second visual explainers across TikTok, Instagram Reels, and YouTube Shorts in astronomy, astrology history, sacred geometry, and antique scientific instruments. Log opening frame composition, caption cadence, and comment questions viewers ask repeatedly.
2. **Archival Cartography & Physical Print Craft (`3D Vintage Relief Prints`):** Track high-save videos featuring physical wall art, topographic relief, geology, national parks, and Hawaiian geography. Identify exact visual proof moments that trigger buyer intent (raking sunlight across paper grain, macro zoom into typography, room-scale wall framing). Keep all research focused on historical stories, cartographic provenance, and finished physical craft with zero proprietary 3D software tutorials.
3. **Interactive Spatial Puzzles (`Pathfindr Game`):** Monitor short clips in GeoGuessr, city transit maps, and algorithm visualization feeds to spot visual hooks that spark immediate "I can beat that" comments across Pathfindr's `40,000+` real cities.
4. **Comment-to-Episode Mining:** Export recurring viewer questions from Pathfindr's own comment sections ("Can you do Yosemite?", "How do I read my Birth Sky?", "What size fits above a couch?", "How heavy are the Comfort Colors and Shaka Wear tees?") and convert top questions directly into video replies and next-week scripts.

### Research Intake Card Schema (Logged in `seed_data.json`)
Every approved concept records six fields before entering production:
- `idea_id`: Canonical slug
- `pillar`: `heavens_informational`, `relief_informational`, or `auxiliary_ad_demo`
- `hook_angle`: Exact 0 to 3 second visual + spoken premise
- `real_asset_ref`: Verified episode, print ID, or live web capture backing the clip
- `commerce_bridge`: Explicit link between the story and `/heavens/`, `/prints/`, or `/game`
- `status`: `queued`, `queued_pending_sku`, or `backlog`

---

## 2. Weekly Audit Cadence (Monday 09:00 HST Ritual)

A repeatable 30-minute Monday morning routine keeps strategy grounded in verified numbers:

1. **Automated API Pull (5 min):** Run `merlin ops social-audit` to pull live Meta Graph API metrics for Facebook Page `1356765257511815` (plus Instagram Insights and YouTube Analytics once those OAuth connections are completed).
2. **Manual Platform Log (10 min):** Record 7-day exports/screenshots from TikTok Studio and X Analytics into the Merlin Studio `Social` tab until API tokens are configured. Mark missing connections explicitly rather than estimating numbers.
3. **UTM & Order Reconciliation (5 min):** Match `/heavens/`, `/prints/`, and `/game` traffic plus paid orders (including `FOLIO10` and `ORACLE15` redemptions) by UTM tag against the prior 7 days of published posts.
4. **Scorecard Review & Decision Call (10 min):** Score every video published at least 72 hours prior using the standardized table below, assign each asset a verdict (`DOUBLE DOWN`, `ITERATE`, or `KILL`), and update the following week's publishing slots via `merlin ops social-schedule`.

---

## 3. Standardized Performance Scorecard

Every published video and carousel logs the same eight core metrics across all 5 active channels. Zero vanity weighting, zero fabricated baseline columns.

| Metric | Exact Definition | Primary Signal | Data Source |
|---|---|---|---|
| **Views** | Total native plays (2s/3s platform standard) at 24h, 72h, and 7d | Top-of-funnel distribution reach | Native platform analytics / API |
| **3s Hook Hold %** | Percentage of viewers still watching at second 3 (`viewers_at_3s / total_impressions_or_starts`) | Opening frame + first spoken line strength | TikTok Studio, IG Insights, YT Studio |
| **Avg Watch %** | Average watch duration divided by total video duration (`avg_watch_sec / runtime_sec`) | Mid-video pacing and visual beat density | TikTok Studio, IG Insights, YT Studio |
| **Completion %** | Percentage of viewers watching 100% of the video | Narrative payoff and ending tightness | TikTok Studio, YT Studio |
| **Shares** | Total sends/reposts + Share Rate per 1,000 views (`(shares / views) * 1000`) | Viral expansion and emotional resonance | Native analytics / API |
| **Saves** | Total bookmarks/saves + Save Rate per 1,000 views (`(saves / views) * 1000`) | Reference value and latent print/apparel buying intent | IG Insights, TikTok Studio, X Bookmarks |
| **Profile / Link Clicks** | Profile visits + bio link clicks + direct URL clicks + Click Rate (`(clicks / views) * 1000`) | Commercial curiosity and CTA clarity | Native analytics + Vercel/UTM telemetry |
| **Attributed Orders** | Verified print, sky plate, tee, Full Folio, or Daily Oracle orders matched to campaign UTMs | Direct commercial return | Stripe / `/prints/` & `/heavens/` telemetry + UTM match |

### Mandatory UTM Naming Standard

Every clickable URL posted on X, YouTube descriptions, January Facebook link slots, Stories, and bio routers follows one deterministic structure:

```text
https://www.pathfindr.world/heavens/?utm_source=<platform>&utm_medium=<organic|paid>&utm_campaign=<pillar_or_drop>&utm_content=<asset_id>
https://www.pathfindr.world/prints/?utm_source=<platform>&utm_medium=<organic|paid>&utm_campaign=<pillar_or_drop>&utm_content=<asset_id>
https://www.pathfindr.world/game?utm_source=<platform>&utm_medium=<organic|paid>&utm_campaign=<pillar_or_drop>&utm_content=<asset_id>
```

**Examples:**
- `https://www.pathfindr.world/heavens/?utm_source=youtube&utm_medium=organic&utm_campaign=instruments_of_the_sky&utm_content=ep01`
- `https://www.pathfindr.world/prints/studio?edition=maui-1942-geology&utm_source=x&utm_medium=organic&utm_campaign=relief_prints&utm_content=maui-1942-geology-v2`

---

## 4. Structured A/B Test Hypotheses Backlog

Run one controlled test at a time per channel cohort so signal stays clean. All tests start at zero prior data and mirror `social-studio/seed_data.json` (`experiments`) 1:1.

| Exp ID | Title | Hypothesis | Variant A (Control) | Variant B (Test) | Primary Metric |
|---|---|---|---|---|---|
| `exp-01-hook-frame` | Close-Up Brass Instrument Hook vs Wide Diorama Hook | Opening on a tight spinning 3D brass instrument macro holds more viewers past second 3 than opening on a wide illustrated scene. | Wide watercolor history opening (`ep01`) | Rapid 4-cut tactile brass & map macro opening (`ep02`) | `hook_hold_3s_pct` |
| `exp-02-cta-transparency` | Explicit Pricing Line vs Soft Bio Mention | Explicitly stating print and plate pricing on caption line 2 increases Profile/Link Clicks per 1,000 views without hurting completion rate. | Editorial-only caption with soft bio mention (`ep01` control) | Editorial hook + explicit pricing line (`$29` to `$179` plates / `$69` archival prints / `$49+` free US shipping) (`ep03` test) | `link_clicks_per_1k_views` |
| `exp-03-heavens-bridge` | Episode Launch Plus 24h Celestial Showcase vs Episode Alone | Following an Instruments of the Sky short within 24 hours with a live celestial visual (`maui-night-timelapse` or `geodesic-stardome-demo`) lifts `/heavens/` UTM sessions over posting episodes alone. | Episode post alone (`ep04`) | Episode post (`ep01` / `ep02`) followed within 24h by `maui-night-timelapse` or `geodesic-stardome-demo` | `utm_heavens_sessions` |
| `exp-04-hawaii-vs-mainland` | Hawaiʻi Geologic Surveys vs Mainland National Parks | Iconic Mainland National Park surveys (`grand-canyon-1903`, `yellowstone-1896`) earn higher raw saves across US feeds, while live Hawaiʻi Studio Editions (`maui-1942-geology-v2`, `hawaii-1945-geology`) convert higher on click-to-order. | Live Hawaiʻi Studio Editions (`maui-1942-geology-v2`, `hawaii-1945-geology`) | Mainland National Park editions (`grand-canyon-1903`, `yellowstone-1896`) post-SKU launch | `saves_per_1k_views` |
| `exp-05-fb-x-format` | Short Motion Loop vs 4-Slide Static Carousel on Facebook and X | Short vertical/square motion loops (`maui-night-timelapse` `18.00s` or `geodesic-stardome-demo` `7.00s`) outperform static 4-slide `1080x1350` carousels (`hawaii-carousel-pack`) on saves and link clicks. | Static 4-slide `1080x1350` carousel (`hawaii-carousel-pack`) | Motion showcase MP4 (`maui-night-timelapse`) | `link_clicks_per_1k_views` |

---

## 5. DOUBLE DOWN / ITERATE / KILL Decision Thresholds

These initial operating thresholds govern weekly creative decisions across TikTok, Instagram Reels, and YouTube Shorts once an asset reaches 72 hours post-publish (minimum 500 views per platform test cohort). Recalibrate all thresholds on `2027-01-15` using Pathfindr's first 30 days of verified real data.

### Decision Rules by Outcome Band

| Verdict | Observed 72-Hour Performance Band | Mandatory Studio Action |
|---|---|---|
| **DOUBLE DOWN (Scale & Paid Test)** | 3s Hook Hold at or above 60%, Avg Watch at or above 70% (or Completion at or above 35%), AND either Shares at or above 8 per 1k views, Saves at or above 15 per 1k views, OR Profile/Link Clicks at or above 12 per 1k views (or any verified Attributed Order from organic reach) | 1. Immediately produce 2 to 3 sequel angles in the winning sub-topic. 2. Pin the winning asset on profile. 3. Eligible for `$50` to `$100` Meta/TikTok Spark boost test directing traffic to `/heavens/` or `/prints/`. |
| **ITERATE (Fix Hook or CTA Only)** | **Case A (Weak Hook, Strong Body):** 3s Hook Hold below 50% paired with Avg Watch above 60% or Completion above 30%. **Case B (High Attention, Low Commerce):** Views above 3,000 and Avg Watch above 60% paired with Profile/Link Clicks below 5 per 1k views. | **Case A:** Keep the middle and ending intact; re-cut ONLY seconds 0 to 3 with a sharper visual macro and stronger spoken hook, then republish 10+ days later. **Case B:** Strengthen caption line 2 commerce clarity, add a pinned comment with direct product context, and publish a companion Pillar 3 product showcase within 24 hours. |
| **KILL (Retire Format / Angle)** | 3s Hook Hold below 35%, Avg Watch below 40%, Shares below 2 per 1k views, Saves below 4 per 1k views, and Profile/Link Clicks below 3 per 1k views across 2+ test clips of the same format | Stop producing that creative angle immediately. Archive learnings in the weekly audit log and reallocate production slots to higher-signal pillars. |

### Paid Amplification Gate (Budget Protection)

Zero paid ad dollars run behind untested creative. Every paid test requires all three prerequisites:
1. Organic proof meeting at least one **DOUBLE DOWN** commercial metric (Saves >= 15/1k, Link Clicks >= 12/1k, or verified organic order).
2. Verified live storefront destination (HTTP 200 mobile checkout check; Mainland National Park paid ads wait until their SKUs are live on `/prints/studio`).
3. Clean UTM tracking verified end to end before turning spend on.
