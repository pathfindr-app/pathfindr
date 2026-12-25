# Pathfindr Social Channel Audit (Baseline Running Ledger)

**Audit Date:** 2026-12-15 (Hawaii Standard Time)  
**Audit Owner:** Pathfindr Social Studio (`merlin ops social-audit`)  
**Rule:** Zero fabricated handles, follower counts, view metrics, or OAuth states. Every entry separates verified facts from unverified items requiring owner action.

---

## 1. Verification Status Legend

- **VERIFIED (LIVE API):** Confirmed directly via live authenticated API probe.
- **VERIFIED (ON DISK):** Confirmed in timestamped local publish logs, `ffprobe` media inspections, or proof screenshots inside the Pathfindr repository.
- **UNVERIFIED / ACTION REQUIRED:** Not yet confirmed via live API or missing credentials, OAuth scopes, or account linking in Merlin.

---

## 2. Five-Channel Master Matrix (Plus Reddit Policy)

| Channel | Role | Handle / ID | Connection State | Audience Count | Bio / Store Link State | Priority Action |
|---|---|---|---|---|---|---|
| **Facebook** | Primary (Owned) | `Pathfindr Maps` (Page ID `1356765257511815`, Profile ID `61594419441786`) | **VERIFIED (LIVE API)** via `META_ACCESS_TOKEN` | **VERIFIED (LIVE API):** `followers_count: 2`, `fan_count: 2` | Page bio link used for Dec 12 to 14 relief posts (exact live URL needs spot check for Pathfindr Astro Tool addition) | Connect Instagram Business Account to Page `1356765257511815`; respect Meta 2-link/month cap |
| **Instagram** | Primary (Owned) | `pathfindrmaps` (noted in Dec 12 publish log; live API ID unverified) | **UNVERIFIED / ACTION REQUIRED** (Meta Graph API returned no `instagram_business_account` on Page `1356765257511815`) | **UNVERIFIED** | **UNVERIFIED / ACTION REQUIRED** | Link IG Business account to FB Page `1356765257511815` in Meta Business Suite; set bio link to `/prints/` and `/heavens/` |
| **YouTube** | Primary (Owned) | **UNVERIFIED / ACTION REQUIRED** (Owner has account; handle and Channel ID not registered) | **UNVERIFIED / ACTION REQUIRED** (`~/.hermes/google_tokens/pathfindr.game_at_gmail.com.json` holds Gmail, Calendar, Drive scopes only; zero YouTube scopes) | **UNVERIFIED** | **UNVERIFIED / ACTION REQUIRED** | Confirm channel handle/ID; add `youtube.readonly` and `youtube.upload` OAuth scopes in Google token |
| **TikTok** | Primary (Owned) | **UNVERIFIED / ACTION REQUIRED** (Account exists per owner; handle not registered in Merlin) | **UNVERIFIED / ACTION REQUIRED** (No API token in Merlin) | **UNVERIFIED** | **UNVERIFIED / ACTION REQUIRED** | Enter exact TikTok handle in Merlin Studio `Social` tab; verify Business account bio link eligibility |
| **X (Twitter)** | Primary (Owned) | `@pathfindr_app` (`Pathfindr Maps`, **VERIFIED ON DISK** in Dec 12 publish log) | **UNVERIFIED / ACTION REQUIRED** (No X API token in Merlin; live stats unprobed) | **UNVERIFIED** | **UNVERIFIED** (Dec 12 thread linked directly to `/prints/studio?edition=...`) | Register `@pathfindr_app` and X API credentials in Merlin; pin flagship Pathfindr Astro Tool / Prints thread |
| **Reddit** | Secondary (Community-Only) | Excluded from sales ledger | Manual community-only (no Merlin automation) | Not tracked for funnel | **ZERO SALES LINKS PERMITTED** | Never rely on Reddit for commerce due to self-promo bans and moderator filters |

*Note on Pinterest:* The Dec 12 publish log (`prints/campaigns/christmas-relief-2026/06-social-publish-log.md`) recorded Chrome as logged out of Pinterest. Pinterest stays parked outside the active 5-channel sprint until the 5 primary channels run smoothly.

---

## 3. Channel-by-Channel Audit Details

### 3.1 Facebook (`Pathfindr Maps`)

- **Verified Facts:**
  - Live Meta Graph API connection confirmed via `META_ACCESS_TOKEN`.
  - Page Name: `Pathfindr Maps` | Page ID: `1356765257511815` | Public Profile ID: `61594419441786`.
  - Baseline audience (2026-12-15 API probe): `followers_count: 2`, `fan_count: 2`.
  - Recent publishing history verified on disk (`prints/campaigns/christmas-relief-2026/06-social-publish-log.md`): 10 Hawaiʻi Studio relief editions posted or scheduled between Dec 12 and Dec 14, 2026 (34 slides total, all 1080x1350). Live post 01 verified at `https://www.facebook.com/61594419441786/posts/122133061815480648/`.
- **Critical Platform Constraint Verified on Disk:**
  - Meta Business Suite enforces a **2-link/month cap** on non-Meta-One Pages for posts containing clickable external links (evidence stored in `prints/campaigns/christmas-relief-2026/screenshots/28-social-fb-link-limit.png`).
  - December's 2 direct-link slots were already exhausted on Dec 12 (Edition 01 `maui-1942-geology` and Edition 02 `hawaii-1945-geology`). All remaining December 2026 Facebook Reels and posts MUST omit external links (`cta_url: ""`) and route viewers to the `Pathfindr Maps` Page bio link.
- **Action Required:**
  1. Connect the Pathfindr Instagram Business Account to Facebook Page `1356765257511815` inside Meta Business Suite.
  2. Verify the Page bio and Website button route visitors cleanly to both `https://www.pathfindr.world/heavens/` and `https://www.pathfindr.world/prints/`.
  3. Reserve January 2027's 2 direct external-link post slots for the two highest-priority commercial drops (`2027-01-01` Pathfindr Astro Tool launch and `2027-01-08` Relief Prints showcase).

### 3.2 Instagram

- **Verified Facts:**
  - Live Meta Graph API probe on Facebook Page `1356765257511815` returned no `instagram_business_account`.
  - The Dec 12 publish log (`06-social-publish-log.md`) notes Instagram handle `pathfindrmaps` as NOT connected in Meta Business Suite (`Pathfindr Maps` Page home shows `Connect Instagram`).
- **Unverified / Missing Data:**
  - Live Instagram Business Account ID, exact handle confirmation via API, follower count, existing Reels count, and Insights API metrics are all **UNVERIFIED**.
- **Action Required:**
  1. Confirm the active Instagram account (`@pathfindrmaps` or current owner handle) is switched to a Professional (Business) account.
  2. Complete the Meta Business Suite connection linking Instagram to Facebook Page `1356765257511815` so `META_ACCESS_TOKEN` returns `instagram_business_account` automatically.
  3. Set the Instagram bio links to `https://www.pathfindr.world/heavens/` and `https://www.pathfindr.world/prints/` via native multi-link bio slots.
  4. Run `merlin ops social-audit` after linking to capture verified baseline follower and reach counts.

### 3.3 YouTube

- **Verified Facts:**
  - Owner confirmed a YouTube account exists and may not be connected to automation yet.
  - Local Google OAuth token inspection (`~/.hermes/google_tokens/pathfindr.game_at_gmail.com.json`) confirmed Gmail, Calendar, and Drive scopes only. Zero YouTube scopes (`youtube.readonly`, `youtube.upload`, `yt-analytics.readonly`) are present.
- **Unverified / Missing Data:**
  - Channel name, `@handle`, Channel ID, subscriber count, existing Shorts/long-form inventory, and channel verification status (required for custom thumbnails and clickable links) are all **UNVERIFIED**.
- **Action Required:**
  1. Identify the exact Google account and YouTube Channel ID/handle Pathfindr uses.
  2. Re-authorize Google OAuth (or create a dedicated YouTube token) with `https://www.googleapis.com/auth/youtube.readonly` and `https://www.googleapis.com/auth/youtube.upload` (plus `yt-analytics.readonly` for weekly retention pulls).
  3. Add official channel links in YouTube Studio (`https://www.pathfindr.world/heavens/`, `https://www.pathfindr.world/prints/`, `https://www.pathfindr.world/game`).
  4. Enable phone verification in YouTube Studio so Shorts descriptions, pinned links, and custom cover frames work cleanly.

### 3.4 TikTok

- **Verified Facts:**
  - Account exists per owner.
- **Unverified / Missing Data:**
  - Exact `@handle`, follower count, account type (Business vs Creator), link-in-bio unlock status, video history, and TikTok API token are all **UNVERIFIED / NOT REGISTERED IN MERLIN**.
- **Action Required:**
  1. Enter the verified TikTok `@handle` inside Merlin Studio (`Social` tab) and update `social-studio/seed_data.json`.
  2. Confirm whether the account uses TikTok Business mode (allows clickable bio link immediately upon business registration verification) or Creator mode (clickable bio link unlocks at 1,000 followers).
  3. Configure bio copy naming `pathfindr.world/heavens` and `pathfindr.world/prints` clearly in plain text even prior to clickable link unlock.
  4. Use manual weekly export / screenshot entry in Merlin Studio until TikTok Display API / Content Posting API credentials are registered.

### 3.5 X (Twitter)

- **Verified Facts (On Disk):**
  - Handle `@pathfindr_app` (`Pathfindr Maps`) verified in `prints/campaigns/christmas-relief-2026/06-social-publish-log.md` and proof screenshot `prints/campaigns/christmas-relief-2026/screenshots/28-social-x-live.png`.
  - Complete 10-edition Hawaiʻi relief thread published live on Dec 12, 2026 (34 slides total, starting at `https://x.com/pathfindr_app/status/2131693814658343064`).
- **Unverified / Missing Data:**
  - Live follower count, profile bio copy, impressions, link clicks, and X API credentials in Merlin are all **UNVERIFIED / ACTION REQUIRED**.
- **Action Required:**
  1. Register `@pathfindr_app` and X API token (or manual weekly analytics check) inside Merlin Studio `Social` tab.
  2. Verify profile bio includes direct links to `https://www.pathfindr.world/heavens/` and `https://www.pathfindr.world/prints/`.
  3. Pin either the Pathfindr Astro Tool Episode 01 launch video or the 10-edition Relief Prints showcase thread once publishing begins Dec 16.

### 3.6 Reddit (Policy Record: Secondary / Community-Only)

- **Historical Context:**
  - Past posts showcasing Pathfindr 3D vintage relief prints earned strong views and enthusiastic comments.
  - Subreddit self-promotion bans, moderator removals, and automated account-history filters prevented consistent traffic or direct store conversion.
- **Operating Policy:**
  - Excluded from primary revenue targets and excluded from the 4-week commercial posting calendar (`seed_data.json` contains zero Reddit slots).
  - Zero sales links, zero store URLs, zero "link in bio" pitches, and zero automated cross-posting.
  - Any future Reddit participation remains strictly ad-hoc community sharing of cartographic craft or public-domain historical comparisons with zero commercial CTA.

---

## 4. Verified Asset State & Storefront Gaps Discovered on Disk

Real disk state inspected across `/Users/bradleyarakaki/Desktop/Pathfindr/` on 2026-12-15:

1. **All 7/7 Instruments of the Sky Master MP4s Are READY on Disk (`ffprobe` verified):**
   - `ep01`: `video-studio/episodes/01-astrolabe/edit/ep01_astrolabe_mvp_v2.mp4` (`40.00s`, 35.9 MB)
   - `ep02`: `video-studio/episodes/02-mariam-al-astrulabi/edit/ep02_mariam_history_v3.mp4` (`53.70s`, 71.8 MB)
   - `ep03`: `video-studio/episodes/03-antikythera-mechanism/edit/ep03_antikythera_v1.mp4` (`43.80s`, 53.9 MB)
   - `ep04`: `video-studio/episodes/04-hypatia-armillary-sphere/edit/ep04_hypatia_armillary_v1.mp4` (`45.55s`, 61.0 MB)
   - `ep05`: `video-studio/episodes/05-tycho-brahe-uraniborg/edit/ep05_tycho_brahe_v1.mp4` (`45.62s`, 49.6 MB)
   - `ep06`: `video-studio/episodes/06-celestial-globes-zodiac-atlases/edit/ep06_celestial_globes_v1.mp4` (`49.72s`, 63.0 MB)
   - `ep07`: `video-studio/episodes/07-polynesian-star-compass/edit/ep07_polynesian_wayfinding_v1.mp4` (`54.01s`, 59.1 MB)
2. **Additional Finished MP4s & Static Packs READY on Disk (`ffprobe` verified):**
   - `maui_night_sunset_to_sunrise_2026_12_13.mp4` (`18.00s`, 53.9 MB) inside `output/celestial-heavens/renders/`.
   - Geodesic Star-Dome 3D vault render (`7.00s`, 17.6 MB) on disk (scrub any internal third-party filename strings from public copy).
   - Four 5.00s live Pathfindr Astro Tool web-engine clips (`video-studio/web-engine-captures/*.mp4`) ready for stitching into a 20.0s 4-clip composite.
   - 34 QA-passed static carousel slides (`1080x1350`) covering all 10 live Hawaiʻi Studio Editions (7 Maui) in `prints/campaigns/christmas-relief-2026/social-packs/`.
3. **Zero Relief Explainer Videos Rendered Yet (Gap):** All 8 Relief Explainers (`maui-1942-geology-v2`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`, `grand-canyon-1903`, `yellowstone-1896`, `mt-rainier-1924`, `glacier-1959`) exist ONLY as static print masters and scripts. Zero explainer MP4s exist on disk yet; all 8 remain marked `scripted` / `draft` until video renders land.
4. **Mainland National Park Masters Not Yet Live on `/prints/` (Gap):** Four 300 DPI 16-bit Lightroom masters and verified `.blend` files exist on disk (`grand-canyon-1903`, `yellowstone-1896`, `mt-rainier-1924`, `glacier-1959`), while `prints/index.html` currently lists only the 10 Hawaiʻi Studio Editions (7 Maui). Publishing Mainland SKUs is required before running direct-buy ads for those 4 parks.
5. **Unified Link-in-Bio Surface Missing (Gap):** Pathfindr promotes three live destinations (`https://www.pathfindr.world/heavens/`, `https://www.pathfindr.world/prints/`, and `https://www.pathfindr.world/game`). Instagram, TikTok, and Facebook bios perform best with a clean Pathfindr link hub (or multi-link setup on IG/YouTube) routing visitors cleanly to each product line.
6. **Holiday Cutoff Banner Expiry on `/prints/index.html` (Gap):** Line 55 of `prints/index.html` currently displays Christmas order cutoffs (`Dec 15 Hawaii`, `Dec 16 Mainland`, `Dec 13 framed`). Update that banner immediately after Dec 16 to highlight instant $29 300 DPI digital delivery through Dec 24, followed by standard year-round shipping copy on Dec 26.

---

## 5. Prioritized Owner & Merlin Action Checklist

| Priority | Channel / System | Exact Action | Verification Method |
|---|---|---|---|
| **P0** | Instagram + Facebook | Link Instagram Business Account (`pathfindrmaps` or verified handle) to Facebook Page `1356765257511815` in Meta Business Suite | Run `merlin ops social-audit`; confirm `instagram_business_account` returns non-null ID |
| **P0** | YouTube | Confirm Channel ID/handle and authorize `youtube.readonly` + `youtube.upload` scopes in Google OAuth | Run `merlin ops social-audit`; confirm subscriber count and channel URL return live |
| **P0** | TikTok | Record exact `@handle` in Merlin Studio `Social` tab and verify Business vs Creator bio link setup | Update `seed_data.json` + confirm clickable or plain-text bio URL |
| **P1** | X (`@pathfindr_app`) | Register handle and X API token (or manual log cadence) in Merlin Studio; update bio with `/heavens/` and `/prints/` | Verify profile header, bio links, and pinned post |
| **P1** | Link-in-Bio / Storefront | Set bio links routing cleanly to `/heavens/`, `/prints/`, and `/game`; refresh post-Dec 16 holiday banner on `/prints/index.html` | Live mobile click test across all 5 bios |
| **P2** | Video & Print Production | Stitch the 20.0s 4-clip Pathfindr Astro Tool composite, render scripted Relief Explainer videos, capture Pathfindr Game clips, and publish the 4 Mainland National Park SKUs to `/prints/studio` | `ffprobe` MP4 check + HTTP 200 check on each new `?edition=` URL |
