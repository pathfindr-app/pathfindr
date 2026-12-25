# Pathfindr Social Studio

Master operating hub for Pathfindr social strategy, channel audits, publishing playbooks, and growth analytics across the **Pathfindr Astro Tool**, **3D Vintage Relief Prints**, and the **Pathfindr Game**.

**Studio Baseline Date:** 2026-12-15 (Hawaii Standard Time)  
**Workspace Root:** `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/`

---

## 1. Strategic Pivot: Why Owned Social Channels Beat Reddit for Commerce

Reddit previously delivered strong views and enthusiastic viewer reception for Pathfindr 3D relief prints. Strict self-promotion bans and automated moderator filters made Reddit unsustainable as a reliable sales channel. Treating Reddit as a primary distribution funnel creates fragile spikes with zero predictable commerce conversion.

Pathfindr Social Studio formalizes the pivot to five owned social channels built for repeatable, direct-commerce discovery:

1. **TikTok**: Primary top-of-funnel short-form discovery engine for viral history, astronomy, cartography, and visual product demos.
2. **Instagram Reels**: Visual storefront, save-heavy archival craft showcase, and direct link-in-bio bridge to prints and the Pathfindr Astro Tool.
3. **YouTube Shorts**: Evergreen search and recommendation engine for multi-part educational series (Instruments of the Sky) and tactile print explainers.
4. **Facebook**: High-intent demographic channel for Hawaii locals, mainland collectors, map enthusiasts, and paid/organic product showcases (Page `Pathfindr Maps`, ID `1356765257511815`).
5. **X (`@pathfindr_app`)**: Direct distribution for cartography threads, interactive Pathfindr Astro Tool captures, Pathfindr Game A* route clips, and product launch drops.

**Reddit Policy:** Secondary and community-only. Zero sales links, zero store CTAs, and zero revenue reliance. Any Reddit participation remains strictly organic craft or cartography sharing.

### Transparent Commerce Philosophy

Every active channel operates with two clear commitments:

- **Earn attention with real information:** Share compelling, visually accurate short-form stories about historic sky instruments, archival USGS geology surveys, and spatial algorithms.
- **Sell openly and honestly:** Never disguise a store as a fake hobby post. State clearly in captions, profiles, and dedicated product demos that Pathfindr archival prints, Pathfindr sky plates and heavyweight tees, and digital 300 DPI editions are available for purchase at `https://www.pathfindr.world/heavens/` and `https://www.pathfindr.world/prints/`.

---

## 2. Flagship Product Architecture & Verified Live Destinations

All destinations below were verified returning HTTP 200 on 2026-12-15, with pricing verified directly from `prints/server/commerce.cjs`, `prints/index.html`, and `heavens/index.html`:

| Product Line | Strategic Role | Verified Live URL | Verified Live Catalog & Pricing |
|---|---|---|---|
| **Pathfindr Astro Tool** | Flagship breakout content wedge | `https://www.pathfindr.world/heavens/` | Interactive 3D astrology and astronomy tool (Tonight's Sky, Birth Sky, Indigo/Obsidian/Archival finishes, Voiced Guide, Print Plate) + **7/7 assembled Instruments of the Sky master MP4s ready on disk**. Live physical & digital commerce: Archival Sky Plates & Metallic Gold Foil (`$29` to `$179`), Comfort Colors 1717 tees (`$49`/`$58`), Shaka Wear SHMHSS heavyweight tees (`$56`/`$64`), Full Folio Unlock (`$12.99` with `FOLIO10` `$10` print credit, or free with `$49+` order), Daily Oracle (`$3.99/mo` or `$29.99/yr` with `ORACLE15` 15% off), and Free US Shipping at `$49+`. |
| **3D Vintage Relief Prints** | Core direct-commerce revenue catalog | `https://www.pathfindr.world/prints/` | **10 live Hawaiʻi Studio Editions (7 Maui** plus Big Island 1945, Oʻahu 1938, Kauaʻi 1912): `$29` instant 300 DPI digital download, unframed archival prints from `$65` to `$69` (US delivery included), framed options `$125` to `$295`. Plus 4 Mainland National Park 300 DPI 16-bit masters staged on disk (`grand-canyon-1903`, `yellowstone-1896`, `mt-rainier-1924`, `glacier-1959`) pending storefront SKUs. |
| **Pathfindr Game** | Secondary viral puzzle & algorithm hook | `https://www.pathfindr.world/game` | Real-world street route puzzle competing against the A* pathfinding algorithm across `40,000+` real cities worldwide. |

---

## 3. Department Ownership Map

Social Studio coordinates across four Pathfindr workspaces without overlapping ownership:

| Department / Directory | Owner Scope | Key Deliverables | Boundary Rule |
|---|---|---|---|
| **Social Strategy, Audits & Growth Analytics** (`/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/*.md`, `seed_data.json`) | Channel audits, 3-pillar strategy, 4-week rolling calendar, scorecard, A/B experiments, Merlin upload-kit seed | `README.md`, `CHANNEL_AUDIT.md`, `POSTING_PLAYBOOK_AND_CALENDAR.md`, `RESEARCH_AND_ANALYTICS_FRAMEWORK.md`, `seed_data.json` | Does not modify `social-studio/content/` |
| **Social Content Production** (`/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/content/`) | Platform-adapted scripts, relief explainer scripts, auxiliary ad blueprints, asset inventory (`dept-content-producer`) | `ASSET_INVENTORY.json`, `RELIEF_EXPLAINER_SERIES.md`, `AUXILIARY_ADS_AND_DEMOS.md` | Exclusive write zone for `dept-content-producer` |
| **Video Studio** (`/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/`) | Flagship 9:16 video masters (`ep01` to `ep07` all 7/7 assembled), live web-engine captures, audio mixes | `STUDIO_BIBLE.md`, `episodes/01` to `07` master MP4s, `web-engine-captures/*.mp4` | Source of truth for finished master video files |
| **Print Shop & Vintage Relief Studio** (`/Users/bradleyarakaki/Desktop/Pathfindr/prints/`, `/Users/bradleyarakaki/Desktop/Pathfindr/output/`) | Storefront catalog, Prodigi fulfillment exports, 300 DPI archival masters, celestial renders, visual QA gates | Live `/prints/` & `/heavens/` commerce, `output/prodigi-ready-2026-12-11/`, `output/batch2-lightroom-16bit-masters/`, `output/celestial-heavens/renders/` | Product faces come strictly from canonical masters; zero AI-generated map faces |

---

## 4. Brand & Production Guardrails

All Social Studio docs, captions, ad copy, and video scripts follow Stay Automatic and Pathfindr standards codified in the single canonical rule file `video-studio/STUDIO_RULES.json` (human companion: `video-studio/STUDIO_RULES.md`):

- **Zero em dashes** anywhere in copy or documentation. Use colons, commas, or parentheses instead.
- **Direct, declarative sentences.** Keep copy and SOPs free of conditional branching statements.
- **Zero fake hype, scarcity, or startup-bro clichés.** Communicate real craftsmanship, historical provenance, exact materials, and clear pricing.
- **Zero trademark leaks in public copy.** Never use third-party franchise character names in public titles, captions, hashtags, or ads; refer to the geodesic vault render strictly as **Geodesic Star-Dome**.
- **Zero proprietary 3D workflow leaks.** Relief print explainers highlight public historical USGS surveys, 3DEP elevation data, NOAA bathymetry, and archival printing craft while keeping proprietary internal 3D pipeline rigs, displacement calibration, lighting recipes, and automation scripts completely private.
- **Fail closed on visual quality.** Every map preview and video cutdown passes visual inspection before scheduling. Never show older flat 2D Personal Atlas prints in new flagship promos (`video-studio/STUDIO_BIBLE.md`).
- **Zero fabricated metrics or false readiness states.** Unconnected handles, follower counts, and OAuth scopes stay explicitly marked `UNVERIFIED / ACTION REQUIRED`. Unrendered videos stay explicitly marked `scripted` or `draft` until a real MP4 exists on disk.

---

## 5. Merlin App & CLI Integration Guide

Social Studio plugs directly into Merlin operations so weekly audits, scheduling, and experiment tracking stay unified:

### CLI Operations
- **`merlin ops social-audit`**: Queries verified live APIs (currently Meta Graph API for Facebook Page `1356765257511815` via `META_ACCESS_TOKEN`), checks OAuth connection health across Instagram, YouTube, TikTok, and X, flags missing scopes or stale tokens, and writes a fresh snapshot against `CHANNEL_AUDIT.md`.
- **`merlin ops social-schedule`**: Reads the complete publication-ready upload kit from `social-studio/seed_data.json` (`schedule_template`), verifies master MP4 and carousel paths on disk, respects Facebook's 2-link/month cap, and queues only `status: "ready"` items for owner publishing while holding `status: "draft"` items until their video renders land.

### Merlin Studio (`Social` Tab)
- **Seed Source:** Import `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/seed_data.json` directly into Merlin Studio to populate all 5 active channels, ready-to-paste captions/hashtags/UTMs, 4-week platform slots, research ideas, and A/B experiments.
- **Hybrid Sync Model:** Automated API polling populates Facebook (and Instagram/YouTube once OAuth connections are completed). TikTok and X log manual weekly CSV/screenshot metrics inside the `Social` tab until API tokens are configured.
- **Owner Action Queue:** Unverified accounts (`Instagram`, `YouTube`, `TikTok`, and `X` API auth) surface at the top of the Merlin Studio `Social` tab until their connection checklist in `CHANNEL_AUDIT.md` is closed.

---

## 6. Studio Document Index

| Document | Purpose |
|---|---|
| [CHANNEL_AUDIT.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/CHANNEL_AUDIT.md) | Live baseline audit across all 5 active channels + Reddit policy, separating verified facts from action-required setup items |
| [POSTING_PLAYBOOK_AND_CALENDAR.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md) | Three-pillar content architecture, platform-specific posting rules, verified 7/7 episode inventory, and 4-week schedule (`2026-12-16` to `2027-01-12`) |
| [RESEARCH_AND_ANALYTICS_FRAMEWORK.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/RESEARCH_AND_ANALYTICS_FRAMEWORK.md) | Video research workflow, weekly Monday audit cadence, standardized scorecard, UTM schema, A/B test hypotheses, and DOUBLE DOWN / ITERATE / KILL thresholds |
| [seed_data.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/seed_data.json) | Complete Merlin upload kit (`channels`, `catalog_assets`, `schedule_template`, `research_ideas`, `experiments`) with ready-to-paste captions, hashtags, YouTube titles, and UTMs |

### Cross-Referenced Source Files
- Canonical Machine-Readable Studio Rules (SSOT for Video Studio & Social Studio): `video-studio/STUDIO_RULES.json` ([STUDIO_RULES.md](../video-studio/STUDIO_RULES.md))
- Video Series Bible: `video-studio/STUDIO_BIBLE.md`
- Prior December 2026 Social Publish Log: `prints/campaigns/christmas-relief-2026/06-social-publish-log.md`
- Live Commerce Pricing Source: `prints/server/commerce.cjs`
- Historical Game Marketing Plan (Jan 2026): `marketing/MARKETING_PLAN.md`
