# QA Tier 2 Adversarial Meta-Audit: Pathfindr Social Studio & Merlin App Social Module

**Audit Role:** QA Tier 2 (Adversarial Meta-Auditor)  
**Audit Timestamp:** 2026-12-16 UTC (2026-12-15 HST)  
**Target Reviewed:** QA Tier 1 report ([tier1_prompt_audit.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/qa/tier1_prompt_audit.md)), raw source code (`ops/social_studio.py`, `ops/merlin_ops.py`, `reskin/plugins/merlin-dashboard/dashboard/plugin_api.py`, `reskin/desktop-plugins/merlin-dashboard/plugin.js`, `merlin_graph/graphs/pathfindr_prints.yaml`, `merlin_graph/control_plane.py`, `merlin_graph/schema_migrations.py`, `~/.hermes/scripts/merlin_social_audit.py`, `~/.hermes/cron/jobs.json`), live SQLite (`ops/merlin_ops.db`), live process table & TCP sockets for `/Applications/Merlin.app` and Hermes gateway PID `33871`, live `ffprobe` measurements, `TriageEducator` routing tests, latency benchmarks, and `prints/server/commerce.cjs` + `prints/studio-editions.js` vs `social-studio/` docs. Zero production code was modified.

**Overall Tier 2 Verdict:** **VETO / HARD FAIL**  
QA Tier 1 found 6 real delivery/content mismatches, **but stopped far too early and missed 10 serious engineering, runtime, data-loss, routing, latency, UI/UX, security, and commerce defects** across the live Electron app, FastAPI backend, SQLite engine, cron watchdog, triage router, and ad scripts. Even worse, Tier 1 rubber-stamped Facebook's hardcoded-at-5 `posts_count` as "honest live metrics", never checked whether the running `/Applications/Merlin.app` window is actually running the new code (it is NOT), never measured `/summary` latency against the 500ms budget (cold build is **1,059.8 ms**), and silently mutated live `ops/merlin_ops.db` (`social_audit_runs` row `#5`) while claiming `"Zero production files were modified"`.

---

## 1. Critique of QA Tier 1's Audit

### What QA Tier 1 Accurately Caught (Verified Confirmed)
1. **Split-brain between `social-studio/seed_data.json` and `ops/social_studio.py` / `ops/merlin_ops.db`:** Confirmed 0 references to `seed_data.json` in Merlin, missing Pillar 3 direct ads/game clips, hardcoded `/prints/studio` CTAs on Heavens slots, zero UTMs, December Facebook 2-link cap breach, and stale `"6 Maui Studio Editions"` copy.
2. **Fabricated `@pathfindr.world` handle + stale waitlist framing in `AUXILIARY_ADS_AND_DEMOS.md:142`.**
3. **Stale disk readiness in `social-studio/` docs/JSON** for `ep05` (now assembled, `45.62s`), `ep06` (now assembled, `49.72s`), and `ep07` (now 5 clips), plus MiB vs decimal MB unit drift.
4. **Blender workflow leaks in `ops/social_studio.py`** (`idea-astrolabe-blender-breakdown`, `#blender3d`, `#blender`).
5. **Hardcoded `22.5s` vs actual `18.0s`** on `heavens-maui-night-timelapse`.
6. **Missing Relief Explainer scripts R7/R8**, `reddit` exposed in Schedule Post dropdown, missing `avg_watch_pct` + verdict drift, and CLI `--json` placement trap.

### Where QA Tier 1 Was Wrong, Shallow, or Failed to Verify
| Tier 1 Claim | Empirical Reality Uncovered by Tier 2 |
|---|---|
| Praised Facebook `posts_count: 5` as "honest live data" | **FALSE.** `ops/social_studio.py:1827,1859` queries `/posts?limit=5` without `summary=true` and assigns `posts_count = len(posts_list)`, permanently capping Facebook `posts_count` at `5`. |
| Claimed running module in Merlin App is "PASS WITH DEFECTS" | **UNVERIFIED / FALSE FOR DESKTOP APP.** Running `/Applications/Merlin.app` Electron renderer (PID `31467`) started at **20:46:15**, BEFORE `plugin.js` was written at **20:59/21:00** and **21:14/21:16**. Gateway PID `33871` started at **21:02:08**, BEFORE `plugin_api.py` (`21:12`/`21:16`), `schema_migrations.py` (`21:10`), and `control_plane.py` (`21:10`). |
| Never measured `/summary` latency | Cold `_build_summary(bypass_cache=True)` takes **1,059.8 ms** (>2x the 500ms budget); warm uncached calls take **355–458 ms**, exacerbated by write transactions on every read and a cache-thrash bug in `broadcast_event()`. |
| Never tested `merlin ask` / `TriageEducator` routing | `fb_ads_monitor` **hijacks** `"check facebook social schedule"`, while natural Instagram/TikTok/follower queries fall through to zero-tool `simple_direct`. |
| Never audited `plugin.js` forms/UX/CRUD or `plugin_api.py` HTTP semantics | Missed missing `likes`/`comments`/`cta_url` inputs, UTC schedule date bug, zero Edit UI on schedule/pipeline/metrics/ideas, no Delete confirmation, HTTP 200 on all errors, unredacted exception strings, and `javascript:` URL injection risk. |
| Never tested `update_social_channel` persistence across `run_social_audit` or cron recovery | `run_social_audit` silently clobbers operator channel edits; cron watchdog permanently suppresses recurring alerts after recovery; deleting all slots/ideas resurrects defaults on next read. |
| Claimed `"Zero production files were modified"` | Tier 1 ran `~/.hermes/scripts/merlin_social_audit.py` against live `ops/merlin_ops.db`, inserting `social_audit_runs` row `#5` (`2026-12-16T07:06:55Z`). |

---

## 2. NEW Defects Exposed by QA Tier 2 (Missed by Tier 1)

### T2-1 [CRITICAL]: Running `/Applications/Merlin.app` & Hermes Gateway PID `33871` Are Serving Stale Pre-Update Code
- **Empirical Process & File Evidence (`ps -eo pid,lstart,command` + `lsof` + `ls -l`):**
  - `/Applications/Merlin.app/Contents/MacOS/Hermes` (PID `71312`): started **`Tue Dec 15 10:15:21 2026`**
  - `/Applications/Merlin.app/.../Hermes Helper (Renderer)` (PID `31467`): started **`Tue Dec 15 20:46:15 2026`**
  - `~/.hermes/desktop-plugins/merlin-dashboard/plugin.js`: written **`Dec 15 21:00`** (Social Studio) and again **`Dec 15 21:16`** (468,983 bytes) — **14 to 30 minutes AFTER** the Electron renderer loaded.
  - Hermes gateway (`python3.1`, PID `33871`, listening on `127.0.0.1:59981`): started **`Tue Dec 15 21:02:08 2026`**, BEFORE `plugin_api.py` (`Dec 15 21:12` / mirror `21:16`), `schema_migrations.py` (`Dec 15 21:10`, adding v5), `control_plane.py` (`Dec 15 21:10`), and `merlin_ops.py` (`Dec 15 21:11`).
  - `lsof` confirms Merlin.app PIDs `71312`/`71321` hold active TCP connections to `127.0.0.1:59981`, meaning both the live Python API server AND the live Electron renderer hold stale in-memory modules/bundles until restarted/reloaded.
- **Impact:** Declaring the Merlin Desktop Social Studio tab "live and running" without restarting the gateway and reloading Merlin.app is false.

### T2-2 [HIGH]: Facebook `posts_count` Is Hard-Capped at `5` Forever (Fake-Accurate Metric)
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py:1824-1860`
- **Empirical Evidence:**
  - Lines 1824-1830 request `/{meta_page_id}/posts?fields=id,created_time,message,permalink_url&limit=5` (with NO `summary=true`).
  - Lines 1855-1859 check `posts_payload.get("summary")` (always absent) and fall back to `posts_count = len(posts_list)`.
  - Live SQLite `social_channels` row for `facebook` proves it: `posts_count = 5`, `probe_detail = "Live Meta Graph probe OK for Pathfindr Maps (1356765257511815): 2 followers; 5 recent post(s) returned"`.
  - Meanwhile `CHANNEL_AUDIT.md:40` verifies 10 Hawaii relief print editions were posted/scheduled between Dec 12 and Dec 14.
- **Impact:** Merlin displays `Posts: 5` on the Facebook card permanently regardless of how many posts exist on the Page, violating the zero-fabricated-metrics guarantee.

### T2-3 [HIGH]: Silent Data Loss — `run_social_audit` (6h Cron) Overwrites Operator Channel Edits
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py:1898-1908, 1942-1963, 2591-2638`
- **Empirical Evidence:**
  - `update_social_channel()` allows an operator to set `connection_status` (e.g., setting Instagram or YouTube to `manual_only` while posting Reels/Shorts manually), `action_required=0`, custom `action_hint`, and `account_id`.
  - On the next `run_social_audit()` (either clicking **Run Live Audit** or every 6 hours via cron `d7b4e291f0a8`), `probe_social_channels()` ignores existing `connection_status` for Instagram (L1899-1903), YouTube (L1942-1963), TikTok (L1993-2003), and X (L2036-2046), and lines 2605-2619 execute `ON CONFLICT(platform) DO UPDATE SET connection_status = excluded.connection_status, account_id = excluded.account_id, action_required = excluded.action_required, action_hint = excluded.action_hint, followers_count = excluded.followers_count, posts_count = excluded.posts_count`.
  - For Instagram without a Meta link, it also actively wipes `account_id = ""`, `followers_count = None`, and `posts_count = None`.
- **Impact:** Operator channel edits in Merlin Studio silently revert every 6 hours.

### T2-4 [HIGH]: `/summary` Breaches 500ms Latency Budget (`1,059.8 ms` Cold) + Read-Path SQLite Writes + Mutation Cache Thrash
- **Files & Lines:**
  - `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py:2524-2536`
  - `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/reskin/plugins/merlin-dashboard/dashboard/plugin_api.py:441-456, 1495-1615, 3476-3872`
- **Empirical Evidence:**
  - Direct benchmark of `plugin_api._build_summary(bypass_cache=True)` returned **`[1059.83, 354.68, 457.84] ms`** (cold call >2x the 500ms budget; repeated uncached calls 355–458 ms; warm cached `11.37 ms`).
  - `get_social_studio_state(fast=True)` (L2524-2529) calls `seed_initial_social_state()` on **every single read**, which opens **3 separate SQLite connections** per `GET /summary` or `GET /social` (`run_migrations`, `seed_initial_social_state`, and `_load_state_from_conn`) and executes a **write transaction** (`with conn: INSERT OR IGNORE INTO social_channels ...`) on a supposedly read-only fast path (`[31.73, 18.84, 9.08, 13.81, 7.58] ms` and creates write-lock contention under concurrency).
  - **Triple-work cache thrash on every mutation:** Every social POST/DELETE handler in `plugin_api.py` (L3518-3527, 3564-3573, 3598-3607, 3641-3650, 3688-3697, 3714-3722, 3764-3773, 3806-3815, 3853-3866) calls:
    1. `invalidate_summary_cache()`
    2. `fresh_state = _read_social_studio_safe()` (3 SQLite connections)
    3. `summary = _build_summary(req.workspace, bypass_cache=True)` (calls `_read_social_studio_safe()` a **second** time + populates `_SUMMARY_CACHE`, ~400ms)
    4. `broadcast_event(..., summary=summary)` — which on line **455** calls `invalidate_summary_cache()` AGAIN, **immediately destroying the cache `_build_summary` just populated** so the next `GET /summary` suffers another ~400ms cold miss!

### T2-5 [HIGH]: `TriageEducator` Routing Hijack & Natural-Language Blind Spots
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/merlin_graph/graphs/pathfindr_prints.yaml:541, 660-663`
- **Empirical Evidence (direct `TriageEducator().classify()` execution):**
  ```text
  'run social audit'                                       -> social_studio  (OK)
  'check social schedule'                                  -> social_studio  (OK)
  'check tiktok and youtube shorts pipeline'               -> social_studio  (OK)
  'what are our video episodes status'                     -> social_studio  (OK)
  'check facebook social schedule'                         -> fb_ads_monitor (HIJACKED!)
  'what is our Instagram status?'                          -> simple_direct  (0 tools - MISS!)
  'how many followers do we have on instagram and tiktok?' -> simple_direct  (0 tools - MISS!)
  'update tiktok handle to @pathfindr'                     -> simple_direct  (0 tools - MISS!)
  ```
- **Root Cause:** `fb_ads_monitor` (defined above `social_studio`) matches bare `\bfacebook\b` on L541, hijacking organic Facebook social calendar prompts. Meanwhile `social_studio` (L661-663) requires rigid two-word phrases (`reels? schedule`, `tiktok channel`, `youtube shorts? pipeline`), omitting standalone Instagram/TikTok/YouTube/follower queries so they drop to zero-tool `simple_direct`.

### T2-6 [HIGH]: Cron Watchdog Permanently Suppresses Recurring Alerts After Recovery & Misclassifies Scheduled Posts
- **File & Lines:** `/Users/bradleyarakaki/.hermes/scripts/merlin_social_audit.py:118-141, 155-156`
- **Empirical Evidence:**
  - `~/.hermes/cron/.merlin_social_audit_state.json` currently holds `{"fingerprint": "b40571b28b4a93d7"}` (written before cron ever fired; `jobs.json` has `repeat.completed: 0, last_run_at: null`).
  - When an incident clears (`if not lines:` on L125-131), the script returns without clearing `state_file`. If Facebook's token breaks (alert sent, fp=`X`), gets fixed (`lines=[]`, fp remains `X`), and breaks again later (fp=`X`), L134 (`if fp == _load_last_fp(state_file):`) **permanently suppresses the new outage alert**.
  - On L118-120, `ready_unscheduled = [a for a in next_actions if str(a.get("category") or "") == "publishing"]` sweeps in `publish-first-<slot_id>` actions (`ops/social_studio.py:2346`), which are *already scheduled* slots — not unscheduled videos.
  - On L167-169, `main()` runs `run_watch()` with no error handling and always returns `0`, masking exceptions or failed `cp_res.status != "ok"` runs from cron's failure detector. (Confirmed empirically: running from `/tmp` with `/usr/bin/env python3` exits 0 cleanly when healthy.)

### T2-7 [HIGH]: `plugin.js` Social Studio UI/UX Defects — Missing Form Inputs, Timezone Bug, Missing Edit/Delete Controls, Silent Truncation
- **File:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/reskin/desktop-plugins/merlin-dashboard/plugin.js` (line refs from pre-21:14 SocialTabView block; shifted +9 lines in post-21:14 mirror)
- **Verified Clean First (no false positives):** Zero `window.prompt` / `window.confirm` / `window.alert` calls exist anywhere in `plugin.js`; all React hooks in `SocialTabView` are unconditional at top level; `node --check` passes cleanly.
- **Concrete UI/State Bugs Missed by Tier 1:**
  1. **Missing `likes` and `comments` form fields in `+ Log Post Metrics` (`L7210-7335`):** `metricsForm` state initializes `likes: '0', comments: '0'` (`L5571-5572`) and submits them (`L5854-5855`), **but zero `<input>` elements exist for `likes` or `comments`**. Operators cannot log likes or comments from Merlin App.
  2. **Missing `cta_url` input in `+ Add Content Item` (`L6589-6685`):** `contentForm` hardcodes `cta_url: 'https://www.pathfindr.world/prints/studio'` (`L5539`) with no input field to change it, silently misrouting every newly added Map of the Heavens or Pathfindr Game item to `/prints/studio`. Same wrong fallback in `openScheduleForContent` (`L5968`).
  3. **Hawaii UTC Date Bug in Schedule Form (`L5550`):** `scheduled_date: new Date().toISOString().slice(0, 10)` uses UTC instead of local/HST time. After 14:00 HST every day, the date picker defaults to **tomorrow**.
  4. **Zero Edit Controls on Existing Records:**
     - **Posting Schedule (`L6967-7105`):** Cannot edit `scheduled_date`, `scheduled_time`, `platform`, `caption`, `hashtags`, `cta_url`, or `notes` on existing slots even though `POST /social/schedule/{slot_id}` supports full patching.
     - **Content Pipeline (`L6696-6781`):** Cannot edit `title`, `notes`, `cta_url`, or delete mistyped items (status dropdown only).
     - **Research Backlog (`L7667-7751`):** Cannot edit scores/hooks/titles, cannot delete, and once `Kill` is clicked there is no restore/un-kill control.
     - **Logged Post History (`L7461-7498`):** Hard-truncated to `.slice(0, 8)` with no pagination or "Show all", and zero edit/delete controls for correcting mistyped metrics.
     - **Channels (`L6194-6273`):** Cannot record manual `followers_count` or `posts_count` for `manual_only` channels (X, TikTok, IG, YT), and `L6087` labels null followers as `"Not connected"` even on `manual_only` channels.
  5. **Destructive One-Click Delete (`L7070`):** Clicking `Delete` on a schedule slot immediately deletes it from SQLite with zero inline confirmation or undo.
  6. **Dishonest "Mark Posted" Toast (`L7092-7096`):** Allows confirming with an empty `published_url` while showing toast `"Marked posted with live URL."`.
  7. **Cache Pollution & Missing Refresh Sync:**
     - `applySocialResult` (`L5630-5632`) stores the entire `/social/audit` response (including nested `summary`) directly into `SOCIAL_QUERY_KEY`.
     - Top-bar `handleRefresh` (`L9868-9892`) updates `SUMMARY_QUERY_KEY` via `syncSummaryCache` but never updates/invalidates `SOCIAL_QUERY_KEY`.
  8. **Unsafe External `<a target="_blank">` Links (`L6118, 7016, 7025, 7486`):** Renders unvalidated `profile_url` / `cta_url` / `published_url` directly into `href` with `target="_blank"` instead of validating `https://` and using Electron's safe external opener.

### T2-8 [MEDIUM-HIGH]: Backend API Returns HTTP 200 on All Validation/Not-Found Errors, Leaks Raw Exceptions & Misses Input Validation
- **Files & Lines:**
  - `reskin/plugins/merlin-dashboard/dashboard/plugin_api.py:1310, 1816, 3469-3872`
  - `ops/social_studio.py:2926, 3094-3095`
- **Empirical Evidence:**
  - All 9 social mutation handlers (`_run_social_audit_action` through `_update_social_idea_action`) catch `(ValueError, KeyError, TypeError)` and `Exception` and return plain dicts `{"ok": False, "error": ...}` serialized as **HTTP 200 OK** (not 400/404/422/500). `DELETE /social/schedule/{nonexistent}` returns HTTP 200 `{"ok": True, "deleted": False}`.
  - No `DELETE` endpoints exist for content items, post metrics, or research ideas.
  - Raw exception messages (`f"Social audit failed: {exc}"`, `f"Social Studio state unavailable: {exc}"`) bypass `_redact_secrets` / `_sanitize_value` (`L1310, 3472, 3516, 3562, 3596, 3639, 3686, 3712, 3762, 3804, 3851`).
  - **Missing validation:**
    - `upsert_schedule_slot` (`ops/social_studio.py:2926`) checks `\d{4}-\d{2}-\d{2}` regex only, NOT `date.fromisoformat()` -> accepts impossible dates like `2026-02-31` and `2026-99-99`.
    - `log_post_metrics` (`ops/social_studio.py:3094-3095`) accepts `hook_3s_pct` / `completion_pct` outside `[0, 100]` (e.g., `-50` or `999`) when called via Python/CLI.
    - Neither `plugin_api.py` nor `social_studio.py` validates `https?://` scheme on `profile_url`, `cta_url`, or `published_url` (allowing `javascript:` payloads to persist into SQLite and render into `<a href>`).

### T2-9 [MEDIUM-HIGH]: Zombie Re-Seeding, Non-Atomic TOCTOU Patches, Cross-Platform `posted` Corruption & Broken CLI Update Flag
- **Files & Lines:**
  - `ops/social_studio.py:1572-1615, 2450-2457, 3003-3044, 3176-3185, 3291-3381`
  - `ops/merlin_ops.py:25, 583, 974-1024`
- **Empirical Evidence:**
  1. **Zombie Re-Seeding (`ops/social_studio.py:1572, 1582, 1614`):** Because `get_social_studio_state()` calls `seed_initial_social_state()` on every read and `seed_initial_social_state()` checks `if existing_sched_count == 0:` / `if existing_ideas_count == 0:`, deleting the last schedule slot or research idea causes all 16 default slots or 6 default ideas to immediately resurrect on the next `GET /summary`.
  2. **Non-Atomic TOCTOU Patches (`L3003-3044`, `L3291-3381`):** Both `update_schedule_slot` and `update_research_idea` claim atomic updates in docstrings, yet read on connection #1, **close connection #1**, and write via `upsert_*` on connection #2. In `update_research_idea(action="promote")`, the new `social_content_items` row is committed on connection #1 (`L3335-3366`) BEFORE `upsert_research_idea()` validates/saves the idea on connection #2 (`L3378`), leaving orphaned content rows on failure. Also `L3359` hardcodes `cta_url = "https://www.pathfindr.world/prints/studio"` on every promoted idea.
  3. **Cross-Platform `posted` Status Corruption (`L3176-3185` vs `L2450-2454`):** Logging metrics for a single platform (e.g., TikTok for `ep01`) immediately updates `social_content_items.status = 'posted'`, which drops `ep01` from `videos_ready` (`L2453`) even while 4 other platforms still have `ep01` scheduled. Meanwhile `update_schedule_slot(status='posted')` does NOT update `social_content_items.status`.
  4. **Broken CLI `social-schedule` Update Path (`ops/merlin_ops.py:25, 583, 974-1024`):** Help text promises `"List, create, or update Social Studio publishing schedule slots"` and `"Existing slot_id to update"`, yet running `merlin ops social-schedule --slot-id <id> --status ready` without `--add` or `--mark-posted` silently falls into the `else:` list branch and performs zero update. No CLI commands exist to log metrics, edit channels, or manage research ideas.

### T2-10 [MEDIUM]: Additional Storefront Commerce, Doc-to-Doc & Media Probe Mismatches Missed by Tier 1
1. **Map of the Heavens Live Commerce Products Completely Omitted from Ads & Calendar:**
   - Verified in `/Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs:27-39, 207-212, 482-653`: Map of the Heavens already has live checkout for archival sky plates (`8x10` $29–$89, `12x16` $59–$119, `16x20` $79–$179 incl. metallic gold foil, `18x24` $99–$169), Comfort Colors 1717 heavyweight tees (`$49/$58`), and launch coupons (`FOLIO10`, `ORACLE15`).
   - Yet `AUXILIARY_ADS_AND_DEMOS.md`, `POSTING_PLAYBOOK_AND_CALENDAR.md`, and `seed_data.json` contain **zero** direct-commerce ad scripts or pricing callouts for Map of the Heavens prints or tees (treating `/heavens/` only as a free demo or waitlist).
2. **Misleading Framed Shipping Copy in `AUXILIARY_ADS_AND_DEMOS.md:60`:**
   - On-screen CTA says `"Maui 1942 · From $69 Unframed / $129 Framed · US Shipping Included"`, contradicting line 41 (`"US delivery included on unframed prints"`) and `prints/server/commerce.cjs:434` (`country === 'US' && studio.deliveryFormat === 'print'` only — framed prints are NOT free-shipping).
3. **Internal Contradictions Inside `social-studio/`:**
   - `POSTING_PLAYBOOK_AND_CALENDAR.md:95` lists `ep06` fallback as `maui-relief-archival bathymetry explainer`, while `seed_data.json:471` lists `heavens-demo-lunar`.
   - `POSTING_PLAYBOOK_AND_CALENDAR.md:103` calls `ep07` `"Week-one finale"` inside **Week 3** (`Wed 2026-12-30`).
   - `seed_data.json:641` (`w4-06`) reuses `asset_ref: "ep07"` as a placeholder for Episode 08.
4. **Additional Missing/Misleading Durations in `ops/social_studio.py` & Live `merlin_ops.db`:**
   - `_extract_episode_duration` (`ops/social_studio.py:982`) explicitly discards `master_path` (`_ = master_path`) and never runs `ffprobe`.
   - Live `ffprobe` vs SQLite `social_content_items`:
     - `heavens-ahsoka-stardome`: DB `None` vs actual **`7.0s`** (`ahsoka_geodesic_stardome_demo.mp4`)
     - `heavens-web-live-demo`: DB `None` vs actual **`5.0s`** (`heavens_web_maui_live.mp4`)
     - `ep07-polynesian-star-compass`: DB **`54.01s`** (from audio metadata) despite having **no master MP4**, causing the UI to display a `"54s"` video length badge on an unrendered episode.
5. **Stale FAQ Propagating Wrong Edition Count:** `merlin_graph/graphs/pathfindr_prints.yaml:248` still answers `"Six live Maui Studio Editions"` (outdated vs 10 live Hawaii editions in `prints/studio-editions.js`).
6. **False-Positive Blender Render Detection (`ops/social_studio.py:858-869`):** Matches any process containing `"blender"` (including interactive GUI `/Applications/Blender.app` opened by the owner without `-b`/`--background`), falsely flagging open `.blend` editing sessions as `"Rendering Now"`.

---

## 3. Mandatory Remediation Additions Before Tier 3 Sign-Off

In addition to Tier 1's 6 remediation items, the Coordinator MUST fix and re-verify:
1. **Restart Hermes gateway (`59981`) and reload/restart `/Applications/Merlin.app`** after final code sync so live Electron & FastAPI actually serve the audited code.
2. **Fix Facebook `posts_count` cap (`ops/social_studio.py:1824-1860`):** Request true count or label honestly as `recent_posts_sampled` instead of capping `posts_count` at 5.
3. **Stop `run_social_audit` from clobbering operator channel overrides** and stop `get_social_studio_state(fast=True)` from running migrations/seed writes on every read (use a one-time `seeded` marker instead of `COUNT(*) == 0` to eliminate zombie re-seeding AND fix the 1,059ms cold latency + `broadcast_event` double cache invalidation).
4. **Fix `pathfindr_prints.yaml` routing order/patterns** so `"check facebook social schedule"` and Instagram/TikTok/YouTube/follower queries route to `social_studio` (not `fb_ads_monitor` or `simple_direct`), and update FAQ `maui_studio_editions` from 6 to 10 editions.
5. **Fix cron watchdog (`~/.hermes/scripts/merlin_social_audit.py`):** Clear `.merlin_social_audit_state.json` when `lines` is empty so recurring incidents are never permanently suppressed, and filter out already-scheduled `publish-first-*` actions from `ready_unscheduled`.
6. **Fix `plugin.js` & `plugin_api.py`:** Add missing `likes`/`comments`/`cta_url` form inputs, fix UTC schedule date default to local/HST, add inline Edit on schedule slots + Delete confirmation + un-kill on ideas + full metrics history view + manual follower/post entry, return proper 400/404/422 HTTP status codes, redact exception strings, validate calendar dates (`date.fromisoformat`), percentage bounds (`0..100`), and `https://` URL schemes.
7. **Fix `update_schedule_slot` / `update_research_idea` atomicity**, align `merlin ops social-schedule` update behavior with its help docs, probe real MP4 durations via `ffprobe`, and fix the framed shipping claim (`AUXILIARY_ADS_AND_DEMOS.md:60`), Map of the Heavens live product pricing/ads omission, and internal `social-studio/` fallback/week-number contradictions.
