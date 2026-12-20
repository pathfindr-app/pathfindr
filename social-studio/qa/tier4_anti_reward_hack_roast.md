# Tier 4 Independent Anti-Reward-Hacking Roast: Pathfindr Social Studio & Merlin App Social Module

**Roaster Role:** Tier 4 (Independent Anti-Reward-Hacking Roaster)  
**Audit Timestamp:** 2026-12-16 UTC (2026-12-15 HST)  
**Read-Only Guarantee:** Zero production code edited; zero SQLite writes performed (all `merlin_ops.db` queries executed via `file:...?mode=ro`).  
**Prior Audits Reviewed:** [tier1_prompt_audit.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/qa/tier1_prompt_audit.md), [tier2_meta_audit.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/qa/tier2_meta_audit.md), [tier3_enforcement_verdict.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/qa/tier3_enforcement_verdict.md).

---

## Executive Roast: Why Tiers 1 to 3 Still Let a Half-Baked Morning Workflow Slip Past

Tiers 1 through 3 caught real backend bugs, split-brain seeding, latency/cache thrash, stale Electron/gateway PIDs, and form gaps. **Yet ALL THREE tiers graded this system like backend engineers checking API boxes, not like a solo founder opening Merlin Studio at 7:40 AM with 20 minutes to actually upload Episode 1 across 5 platforms.**

Even if the Coordinator fixes every single P0 and P1 item in Tier 3's manifest tomorrow, **the owner STILL cannot post a single video from Merlin Studio without hunting through Finder, manually highlighting text across separate DOM nodes, and rewriting missing platform copy from scratch.** Worse, the test suite contains textbook reward hacking (benchmarking latency against a nonexistent directory, asserting HTTP 200 on invalid inputs, mocking only 2 FB posts so a `limit=5` cap never trips, and never testing `run_social_audit` after channel edits), the strategy docs ship **factual geology/USGS citation errors**, and the calendar falsely marks **four unbuilt Relief Explainer videos as `READY`** starting tomorrow morning.

Below are the **NEW** failures missed by Tiers 1, 2, and 3 across all five interrogation fronts.

---

## 1. End-to-End Owner Usability Roast (The 7:40 AM 20-Minute Reality Check)

Imagine the owner opens `/Applications/Merlin.app` tomorrow morning, clicks **Social**, and wants to publish Episode 01 (`ep01_astrolabe_mvp_v2.mp4`) and check the week's drop. Here is what actually happens in [plugin.js](file:///Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/reskin/desktop-plugins/merlin-dashboard/plugin.js#L5521-L7803):

### R1-1 [KILL-SWITCH]: `master_video_path` Is Dead Unclickable Text, and the Posting Schedule Does Not Even Show Which File to Upload
- **Empirical Evidence:**
  - In **Content Pipeline** (`plugin.js:6747-6753`), `master_video_path` renders ONLY as a non-clickable `<span>` pill displaying `basenameFromPath(item.master_video_path)` with the full path trapped inside an HTML `title` hover tooltip. Zero **Reveal in Finder**, zero **Preview Video**, zero **Copy File Path**, and zero **Open Script (`SCRIPT_AND_SHOTLIST.md`)** buttons exist.
  - In **Posting Schedule** (`plugin.js:6976-7043`), the slot card does **not display the MP4 filename or path at all**. To find the video file for today's scheduled post, the owner must click away to Content Pipeline, hunt for the episode, hover a tiny tag, and manually navigate to `/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/episodes/01-astrolabe/edit/ep01_astrolabe_mvp_v2.mp4` in Finder.
  - Meanwhile, all 7 finished episodes ALREADY have `edit/ep0X_poster.png`, `edit/ep0X_*_manifest.json`, and `SCRIPT_AND_SHOTLIST.md` sitting right beside the MP4 on disk, yet neither `ops/social_studio.py` nor `plugin.js` surfaces thumbnails, script hooks, or file actions.

### R1-2 [KILL-SWITCH]: Zero Copy-to-Clipboard Controls Anywhere Inside `SocialTabView`
- **Empirical Evidence:**
  - Across the rest of `plugin.js`, one-click `navigator.clipboard.writeText(...)` copy buttons already exist for Facebook comment drafts (`L2545-2547`), Launch UTM links (`L8017-8019`), and Sign-In commands (`L10064-10065`).
  - Inside `SocialTabView` (`L5521-7803`), **`navigator.clipboard` appears ZERO times.**
  - On every Posting Schedule card (`L7011-7042`), caption (`<p>`), hashtags (`<span>`), and CTA (`<a>`) sit in three separate uncopyable fragments with zero **Copy Caption + Hashtags**, zero **Copy CTA/UTM URL**, and zero **Copy Video Path** buttons. Manual posting across 5 platforms (TikTok, IG, YT, FB, X) becomes tedious drag-select copy-paste hell.

### R1-3 [KILL-SWITCH]: The "7 Ready Videos -> Posted This Week" Upload Kit Does Not Exist (Not in `seed_data.json`, Not in Docs, Not in Merlin)
- **Empirical Evidence:**
  - Inspecting [seed_data.json](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/seed_data.json#L327-L560) proves that **ALL 28 `schedule_template` slots contain ZERO `caption`, ZERO `hashtags`, ZERO `title` (for YouTube Shorts `<60 chars`), ZERO `pinned_comment`, and ZERO `utm_url`.** Even if Tier 3's P0 #1 ("unify `ops/social_studio.py` with `seed_data.json`") is implemented tomorrow, importing `seed_data.json` as written will load **28 blank-caption slots** into Merlin Studio!
  - In [POSTING_PLAYBOOK_AND_CALENDAR.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md#L76-L121), the table only gives a 1-sentence hook summary (and for `ep05` on `L92`, it is not even the actual spoken hook in `05-tycho-brahe-uraniborg/SCRIPT_AND_SHOTLIST.md`). There is NO ready-to-paste per-episode upload pack for the 7 finished MP4s (`ep01`..`ep07`) containing:
    1. Exact verified MP4 path + poster frame
    2. Platform-tailored caption (TikTok / IG / FB bio-CTA / X main post + reply-2 link)
    3. YouTube Shorts search-optimized `<60 char` title + full description with clickable UTM URLs
    4. Exact hashtags + pinned comment + upload checklist (cover frame, aspect check, bio link check)

### R1-4 [HIGH]: False `READY` Status on Unbuilt Relief Explainer Videos & 5-Second "25s Walkthrough"
- **Empirical Evidence:**
  - `POSTING_PLAYBOOK_AND_CALENDAR.md` (`L80, L84, L94, L97`) and `seed_data.json` (`L358, L402, L460, L494`) mark **all four Hawaii Relief Explainers** (`maui-1942-geology-v2` due **tomorrow Thu 2026-12-17**, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`) as **`READY`**.
  - **Reality on disk:** **ZERO Relief Explainer MP4s exist.** Only static JPGs (`01-room.jpg`, `02-detail-1.jpg`, `blend_plate_albedo.jpg`) and markdown scripts (`RELIEF_EXPLAINER_SERIES.md`) exist. Marking unedited static assets as `READY` for a tomorrow-morning video slot is classic delivery theater.
  - Similarly, `POSTING_PLAYBOOK_AND_CALENDAR.md:82` schedules `heavens_web_maui_live.mp4` on Sat Dec 19 as an *"Unapologetic **25s** live walkthrough of Map of the Heavens over Maui: switching Indigo, Obsidian, and Archival finishes + Print Plate mode."* **Reality on disk:** `heavens_web_maui_live.mp4` is a **5.0-second** loop (confirmed by `AUXILIARY_ADS_AND_DEMOS.md:14` and Tier 3 `ffprobe`). It is neither 25 seconds nor a multi-finish walkthrough.

### R1-5 [MEDIUM-HIGH]: `Social` Tab vs `Launch` Tab Split-Brain & Orphaned `social-studio/` Scripts
- **Empirical Evidence:**
  - A concurrent session added a **Launch** tab (`plugin.js:10091,10097`) backed by `v5` tables `launch_utm_links` (0 rows), `launch_attribution_ledger` (0 rows), and `launch_tasks` (11 rows, including `social_launch_video_pack`: *"Confirm launch video episodes ready in Social Studio with UTM tracking links"*).
  - The owner now sees **two neighboring tabs (`Launch` and `Social`)** with separate UTM/attribution surfaces that do not share UTM links or metrics (`social_schedule.cta_url` never pulls from or syncs to `launch_utm_links`, and `social_post_metrics` does not feed `launch_attribution_ledger`).
  - Meanwhile, the entire 70 KB script library in `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/content/` (`RELIEF_EXPLAINER_SERIES.md`, `AUXILIARY_ADS_AND_DEMOS.md`) is **100% invisible inside Merlin Studio** (zero script preview, zero link to the `.md` files).
  - On the **Channels** sub-tab (`plugin.js:6182-6192`), connection guidance is rendered as plain text `action_hint` paragraphs with **zero direct deep links** (e.g., no button opening Meta Business Suite Page `1356765257511815` Instagram settings, no copyable OAuth re-auth command for YouTube, no quick link to TikTok/YouTube Studio).

---

## 2. Schema & Concurrent-Session Safety Check (`v4` vs `v5` in `merlin_graph/schema_migrations.py`)

Direct read-only inspection of [schema_migrations.py](file:///Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/merlin_graph/schema_migrations.py#L423-L860), [ops/launch_readiness.py](file:///Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/launch_readiness.py#L1277-L1405), and `file:.../ops/merlin_ops.db?mode=ro` yields:

1. **Current v4 vs v5 Coexistence: CLEAN (Zero Table/Index Collision).**
   - `PRAGMA user_version = 5`. `schema_migrations` holds v1 (`core_ops_ledger`), v2 (`hitl_and_context_graph`), v3 (`hygiene_and_control_plane_indexes`), v4 (`social_studio_tables`, `2026-12-16T06:42:27Z`), and v5 (`launch_command_tables`, `2026-12-16T07:15:30Z`).
   - All 6 `social_*` tables and all 5 `launch_*` tables coexist cleanly with zero name collisions. `ops/launch_readiness.py:1277-1350` safely reads `social_content_items`, `social_channels`, and `social_schedule` in read-only mode.
2. **CRITICAL MIGRATION TRAP FOR THE FIX PASS (Missed by Tier 3!):**
   - Look at `schema_migrations.py:825-827`:
     ```python
     for step in sorted(steps, key=lambda s: s.version):
         if step.version in applied_set and step.version <= prev_uv:
             continue
     ```
   - Because live `ops/merlin_ops.db` is ALREADY at `user_version = 5` with `version = 4` recorded in `schema_migrations`, **if the fix pass adds `avg_watch_pct`, `social_experiments`, or a `seeded` metadata table by editing `_ops_v4_social_studio_tables` instead of creating a brand-new `MigrationStep(6, ...)`**, `run_migrations()` will **silently skip v4 on live `ops/merlin_ops.db`**, causing an immediate production crash (`sqlite3.OperationalError: table social_post_metrics has no column named avg_watch_pct`)!
   - **Rule:** Any schema addition in the fix pass MUST land as **v6 (`MigrationStep(6, ...)`)** using idempotent `_add_column_if_missing()` / `CREATE TABLE IF NOT EXISTS` calls.
3. **Hidden Transaction Atomicity Bug in `run_migrations()` (`schema_migrations.py:424, 557, 828-839`):**
   - `_ops_v4_social_studio_tables` and `_ops_v5_launch_command_tables` call `conn.executescript(...)` INSIDE `with conn:`. In Python's `sqlite3`, `executescript()` issues an implicit `COMMIT` before running, breaking the outer `with conn:` transaction atomicity if a statement fails mid-script. (Do not use `executescript()` inside new v6 migrations; execute discrete `conn.execute(...)` / `_add_column_if_missing(...)` statements.)
4. **Concurrent `/summary` Latency Tax (`plugin_api.py:1514-1515`):**
   - `_build_summary()` now calls BOTH `_read_social_studio_safe()` AND `_read_launch_summary_compact_safe()` on every cache miss. Fixing `/summary` to stay comfortably under 500ms requires auditing BOTH read paths together so neither opens redundant SQLite connections or executes write transactions during `GET /summary`.

---

## 3. Test Suite Reward-Hacking Roast

Direct line-by-line audit of [test_social_studio.py](file:///Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/tests/test_social_studio.py) (12 tests) and [test_social_dashboard_integration.py](file:///Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/tests/test_social_dashboard_integration.py) (7 tests) reveals **9 concrete reward-hacking gaps** where "46/46 passing tests" actively hid broken behavior:

| # | Test File & Lines | What the Test Actually Did (Reward Hack) | Real Bug It Let Slip Right Through |
|---|---|---|---|
| **1** | `test_social_studio.py:522-536` (`test_fast_summary_latency_under_100ms`) | Passed **`pathfindr_root=Path(tmp) / "missing_root"`** (a nonexistent empty folder!) when asserting `< 100ms`. | Masked real-disk scan overhead and write-on-read overhead; live uncached `/summary` hit **1,059.8 ms** cold / 355–458 ms warm. |
| **2** | `test_social_dashboard_integration.py:145-151` | Explicitly asserted **`self.assertEqual(bad.status_code, 200)`** on invalid platform `/social/channels/myspace`! | Codified the HTTP-200-on-all-errors antipattern as an "expected" invariant instead of testing 400/404/422. |
| **3** | `test_social_studio.py:107-126` (`test_seed_is_idempotent_and_preserves_operator_edits`) | Tested `update_social_channel()` followed ONLY by `seed_initial_social_state()`, NEVER calling `run_social_audit()`. | Completely missed the **P0 silent data-loss bug** where every 6h `run_social_audit()` overwrites operator channel overrides (`connection_status`, `account_id`, `action_hint`). |
| **4** | `test_social_studio.py:234-261` | Mocked Facebook `/posts?` with only **2 posts** (`p1`, `p2`) and asserted `posts_count == 2`. | Never tested `>= 5` posts or checked for `summary=true`, masking the permanent `posts_count <= 5` hard cap (`ops/social_studio.py:1827,1859`). |
| **5** | `test_social_studio.py:579-592` | Tested ONLY read-only CLI calls (`social-status`, `social-sync`, `social-audit --offline`, bare `social-schedule` with zero flags) and put `--json` BEFORE the subcommand. | Missed the **broken `merlin ops social-schedule --slot-id ... --status ...`** update path (silently falls through to list mode) AND the `--json` post-subcommand exit-2 trap. |
| **6** | `test_social_studio.py:425-436` & `test_social_dashboard_integration.py:266-272` | Deleted only **1 temporary slot** while 16 seeded slots remained in `social_schedule`. | Completely missed **zombie re-seeding** (deleting the last slot or idea resurrects all 16 defaults on the next read). |
| **7** | `test_social_studio.py:438-460` | Logged metrics for a single-slot test item (`custom-maui-reel`) and never checked `kpis["videos_ready"]` for multi-platform content (`ep01`). | Missed **cross-platform `posted` corruption** where logging 1 TikTok metric marks `ep01` as `posted` and drops it from `videos_ready` while 4 platforms remain unposted. |
| **8** | `test_social_dashboard_integration.py:49-51` | Copied ONLY `merlin_ops.db` via `shutil.copy2` without `-wal`/`-shm` files. | Unsafe SQLite WAL snapshot pattern: can silently test stale pre-checkpoint state whenever live WAL frames exist. |
| **9** | `test_social_dashboard_integration.py:324-362` & `test_social_studio.py:608-648` | UI test is pure `assertIn("SocialTabView", repo_js)` substring grep (zero DOM/form verification). Guardrail test NEVER scans `social-studio/*.md`, NEVER checks `seed_data.json`, NEVER checks Blender leaks, and NEVER checks `TriageEducator` routing. | Missed missing `likes`/`comments`/`cta_url` inputs, both UTC date bugs, `reddit` in schedule dropdown, `seed_data.json` split-brain, Blender caption leaks, `@pathfindr.world`, and `TriageEducator` hijacking Facebook social queries. |

---

## 4. Creative Director & Fact-Checker Roast of `social-studio/` Content

Inspecting [RELIEF_EXPLAINER_SERIES.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/content/RELIEF_EXPLAINER_SERIES.md), [AUXILIARY_ADS_AND_DEMOS.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/content/AUXILIARY_ADS_AND_DEMOS.md), and [POSTING_PLAYBOOK_AND_CALENDAR.md](file:///Users/bradleyarakaki/Desktop/Pathfindr/social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md) against `prints/studio-editions.js`, `prints/server/commerce.cjs`, `game.js`, and historical USGS records reveals **concrete factual errors and creative weaknesses** that Tiers 1 to 3 missed:

### 4.1 Hard Factual Errors Missed by Tiers 1 to 3
1. **Wrong Publication Series Citation ("USGS Bulletin 2" & "USGS Bulletin 7") in `RELIEF_EXPLAINER_SERIES.md:38, 59, 66`:**
   - R1 (`L38`) puts **`USGS BULLETIN 7 · 1942`** on screen; R2 (`L59, L66`) speaks **"Harold Stearns charted the Koʻolau and Waiʻanae ranges for USGS Bulletin 2"** and puts **`STEARNS · USGS BULLETIN 2 (1938)`** on screen.
   - **Verified Fact (`prints/studio-editions.js` `sourceNote`):** Actual **USGS Bulletin 2** is an 1883 table of gold/silver conversion values, and actual **USGS Bulletin 7** is an 1884 bibliographic catalog. Stearns & Macdonald's maps are **Territory of Hawaii Division of Hydrography Bulletin 2 (1938, Plate 2)** and **Bulletin 7 (1942, Plate 1)**, prepared *in cooperation with the USGS*. Calling them "USGS Bulletin 2/7" in a cartography explainer invites instant "um, actually" credibility hits from geologists and map collectors in the comments.
2. **Massive Understatement on Pathfindr Game City Count (`AUXILIARY_ADS_AND_DEMOS.md:158, 165`):**
   - D6 claims **"Pathfindr drops you into over two hundred real cities"** (`200+ REAL CITIES`).
   - **Verified Fact (`game.js`):** Pathfindr Game actually supports **40,000+ cities** (`"This allows access to 40,000+ cities."`), with 52 curated catalog JSON files in `data/city-catalog/`. Saying "200+ cities" undersells the real product by 200x (or contradicts the live game if users see "40,000+ cities" on site). Verify the exact public-facing number from `index.html` / `/game` and align D6 cleanly.
3. **Holiday Cutoff Date Already Expired / Mismatched Against Ad Copy (`POSTING_PLAYBOOK_AND_CALENDAR.md:79` & `CHANNEL_AUDIT.md:117`):**
   - `prints/campaigns/christmas-relief-2026/03-ad-copy-and-creatives.md` sets Hawaiʻi cutoff at **Tue Dec 15 11:59 PM** and Mainland cutoff at **Wed Dec 16**. `POSTING_PLAYBOOK_AND_CALENDAR.md:79` schedules the Mainland cutoff post for **Wed Dec 16 13:00 HST** (only 5 hours before 6:00 PM HST cutoff) on channels where IG, TikTok, and YouTube are **not even connected yet**. That slot needs a realistic publish time (`07:00 HST` max) or an immediate pivot to the live **$29 instant 300 DPI digital download** angle if channels are not linked by morning.
4. **Episode 05 Hook Drift (`POSTING_PLAYBOOK_AND_CALENDAR.md:92` vs actual MP4 VO):**
   - Calendar lists: *"A Danish nobleman with a brass nose built an entire island observatory before telescopes existed."*
   - Actual spoken hook in `05-tycho-brahe-uraniborg/SCRIPT_AND_SHOTLIST.md` (and `ep05_tycho_brahe_v1.mp4`): *"One of history's greatest astronomers had a brass prosthetic nose, a pet elk, and his own private island observatory."* (The real MP4 hook with the **pet elk** is 3x more scroll-stopping than the watered-down calendar rewrite!)
5. **Melodramatic Historical Overstatement (`RELIEF_EXPLAINER_SERIES.md:112`):**
   - R4 claims François Matthes **"hung from canyon ledges with a plane table"**. Matthes packed a heavy wooden plane table and alidade onto mules and surveyed from precarious canyon rims, ledges, and inner-canyon buttes (he did not rappel/hang off cliffs with a tripod). Change to *"hauled a wooden plane table onto canyon ledges and inner-gorge rims"* so cartography nerds respect it instead of calling BS.

### 4.2 Creative Director Critique (Hooks, Slop Risk & Conversion Clarity)
- **What Is Actually Strong:**
  - The *Instruments of the Sky* episodes (`ep01`..`ep07`) have genuinely strong, visual, curiosity-driven spoken hooks (especially `ep03` sunken bronze computer, `ep05` brass nose + pet elk + private island, `ep07` zero instruments across the Pacific).
  - `RELIEF_EXPLAINER_SERIES.md` stays strictly clean on IP protection (zero Blender leaks) and grounds every shot in real disk assets (`dem_meta.json` elevation drops of `6,314 ft` / `4,988 ft` / `13,524 ft` verified accurate!).
  - D2 (`Maui 1942` flat-vs-3D split screen) and D6 (`Beat the A* Algorithm`) are tight, honest, conversion-ready direct ad concepts.
- **Where the Copy Feels Like Generic AI Slop (Fix These!):**
  1. **R1 Hook (`RELIEF_EXPLAINER_SERIES.md:31`) Is Weak "People Ask" Filler:** *"People ask why this map of Maui looks like a physical sculpture you could reach out and touch."* Nobody stops scrolling for "People ask why..." when you have a 2-follower Facebook page! Open directly on visual contrast or a sharp mystery: *"This 1942 map of Maui was drawn completely flat by hand. Here is what happens when you lift every volcanic flow into real 3D elevation."*
  2. **R1–R6 Scripts Follow a Cookie-Cutter 5-Sentence AI Template:** Every single script repeats the exact same robotic cadence (`"We paired that restored 1942 plate with..."` / `"We take that 1938 archival plate and align it with..."` / `"We pair that 1912 engraving with..."` / `"We took that original 1903 plate and united it with..."` / `"We pair that 1896 Canyon Sheet with..."` / `"We pair that original 1924 sheet with..."`). Binge-watchers across R1–R6 will immediately feel the AI fill-in-the-blank template. Vary the structure and lead with the distinct human/geological story of each sheet!
  3. **D1 & D5 Are Passive Brochure Copy (Zero Live Product/Price Offer):** D1 (`"Follow Pathfindr for the launch"`) and D5 (`"Real star catalogs deserve better than flat black-and-white charts... Follow Pathfindr for Map of the Heavens updates"`) bury the lede that `/heavens/` is **LIVE TODAY** AND that Map of the Heavens sells physical archival sky plates (`$29-$179`, including metallic gold foil) and heavyweight tees (`$49-$64`) right now!
  4. **Trademark Hygiene on "Ahsoka":** `AUXILIARY_ADS_AND_DEMOS.md:120` titles D5 *"Ahsoka Star-Dome"* and `ops/social_studio.py` uses `heavens-ahsoka-stardome`. Keep Disney/Lucasfilm's trademark (`Ahsoka`) strictly out of all public titles, captions, filenames shown in UI, and metadata (use *"Geodesic Star Dome"* everywhere user-facing).

---

## 5. Non-Overlapping Kill-Switch Priorities (`ROASTER MUST-FIX`)

Items below are strictly **NEW Tier 4 catches** to execute **on top of** Tier 3's P0 (1–5) and P1 (6–11) manifest, with zero duplication:

### ROASTER MUST-FIX (Blocks Genuine Owner Usability or Production Safety)
1. **Add `v6` Schema Migration Safely (Do NOT Edit `v4`):** Any new columns/tables required by Tier 3 (`avg_watch_pct`, `social_experiments`, one-time `seeded` marker) MUST be added as `MigrationStep(6, ...)` in `merlin_graph/schema_migrations.py` using individual `conn.execute()` / `_add_column_if_missing()` calls (NOT `conn.executescript()` inside `with conn:`) so live `ops/merlin_ops.db` (`user_version = 5`) migrates cleanly without crashing.
2. **Ship a Real "Morning Upload Kit" Inside Both `social-studio/` and Merlin `SocialTabView`:**
   - Populate every scheduled slot in `social-studio/seed_data.json` (and a companion `social-studio/content/EPISODE_UPLOAD_PACK.md` for all 7 finished masters `ep01`..`ep07`) with **real, ready-to-paste per-platform copy**: exact MP4 path, poster PNG, YouTube Shorts `<60 char` title + description, TikTok/IG/FB/X tailored captions (using the real spoken hooks, including `ep05`'s pet elk!), pinned comments, hashtags, and UTM URLs.
   - In `plugin.js` `SocialTabView`:
     - Show the linked MP4 filename/status right on each **Posting Schedule** card.
     - Add one-click **`Copy Caption + Hashtags`**, **`Copy CTA/UTM URL`**, and **`Copy Video Path`** buttons (reusing `plugin.js`'s existing `navigator.clipboard.writeText` pattern).
     - Add a safe backend action (`POST /api/plugins/merlin-dashboard/social/open-asset` restricted strictly to verified paths inside `/Users/bradleyarakaki/Desktop/Pathfindr/`) or Finder-reveal + script-preview drawer so the owner can click **Reveal Video in Finder** / **Preview Script** directly from Merlin Studio instead of staring at dead `<span>` text.
3. **Stop Lying About Readiness on Unbuilt Videos:**
   - Re-label the 4 Hawaii Relief Explainers (`maui-1942-geology-v2`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`) in `POSTING_PLAYBOOK_AND_CALENDAR.md` and `seed_data.json` from `READY` to **`SCRIPT + STILLS READY (EDIT MP4 NEEDED)`** (or specify the already-rendered 4:5 `social-packs/` carousel slides as the immediate ready fallback for Thu Dec 17!).
   - Fix `POSTING_PLAYBOOK_AND_CALENDAR.md:82` so `heavens_web_maui_live.mp4` is accurately described as a **5.0s loop** (or schedule the full 20–24s D1 stitched edit of all four 5s web-engine captures instead of claiming a 5s clip is a 25s walkthrough).
4. **Fix Hard Factual & Credibility Errors in `social-studio/content/`:**
   - `RELIEF_EXPLAINER_SERIES.md:38, 59, 66`: Change `"USGS Bulletin 2"` / `"USGS Bulletin 7"` to **`Territory of Hawaii Division of Hydrography Bulletin 2 (1938, in cooperation with USGS)`** and **`Bulletin 7 (1942, in cooperation with USGS)`**.
   - `RELIEF_EXPLAINER_SERIES.md:112`: Replace `"hung from canyon ledges with a plane table"` with accurate plane-table rim/ledge surveying language.
   - `AUXILIARY_ADS_AND_DEMOS.md:158, 165`: Reconcile Pathfindr Game city count (`"over two hundred"` vs `40,000+ cities` in `game.js`).
   - `AUXILIARY_ADS_AND_DEMOS.md:120` & `ops/social_studio.py`: Scrub Disney trademark `"Ahsoka"` from user-facing titles/copy (keep `"Geodesic Star Dome"`).
   - Rewrite R1's weak `"People ask why..."` opener and break the repetitive `"We pair that [year]..."` template across R1–R8.
5. **Kill the Reward Hacking in `tests/test_social_studio.py` & `tests/test_social_dashboard_integration.py`:**
   - Benchmark `get_social_summary(fast=True)` against a **populated DB + real disk root** (not `missing_root`), AND benchmark uncached `_build_summary(bypass_cache=True)` with BOTH `social_studio` and `launch_command` active.
   - Replace `assertEqual(bad.status_code, 200)` with real `400`/`404`/`422` assertions.
   - Add regression tests for: (a) `update_social_channel` surviving `run_social_audit`, (b) Facebook `/posts` returning 5+ items without capping `posts_count` at 5, (c) deleting ALL schedule slots/ideas without zombie resurrection, (d) multi-platform `ep01` remaining `ready` after 1 platform logs metrics, (e) `merlin ops social-schedule --slot-id ... --status ...` actually mutating SQLite, (f) `TriageEducator` routing organic Facebook/IG/TikTok/YT queries to `social_studio`, and (g) using SQLite `.backup()` (not raw `shutil.copy2` of `.db` without `-wal`) in `test_social_dashboard_integration.py`.

### Minor Nits (Non-Blocking Polish)
- Add direct setup deep links on the **Channels** cards (Meta Business Suite IG-link page for `1356765257511815`, copyable YouTube OAuth command, YouTube Studio / TikTok Studio links) so onboarding takes 3 minutes instead of googling menus.
- Add bounded retention pruning for `social_audit_runs` inside `prune_ops_tables()` so 6-hour audit snapshots do not grow `merlin_ops.db` forever.
- Cross-link `Social` and `Launch` tabs (e.g., let `Social` pull/register UTMs in `launch_utm_links` or display a clean bridge link) so the owner does not maintain two separate UTM ledgers.


---

## 6. Final Anti-Reward-Hacking Re-Verification (Post-Remediation)

**Re-Verification Timestamp:** 2026-12-16 UTC (2026-12-15 HST)  
**Read-Only Guarantee:** Zero production files modified; zero writes to `ops/merlin_ops.db` (empirically confirmed `mtime` and `-wal` unchanged).

### Verdict: **CLEARED**

Every single one of Tier 4's 5 **ROASTER MUST-FIX** kill-switches AND Tiers 1 to 3's engineering, security, latency, routing, and content defects was genuinely resolved at the root rather than papered over.

### Kill-Switch Verification Matrix

| # | Tier 4 Kill-Switch | Re-Verification Evidence | Status |
|---|---|---|---|
| **1** | **Schema v5 -> v6 Safe Migration** | `merlin_graph/schema_migrations.py` implements `_ops_v6_social_studio_v2_analytics_and_experiments` via discrete `_add_column_if_missing()` and `conn.execute()` calls (zero `executescript()`). Read-only inspection of live `ops/merlin_ops.db` confirms `PRAGMA user_version = 6`, all 5 `launch_*` v5 tables untouched, `social_post_metrics.avg_watch_pct` present, `social_schedule.youtube_title` present, `social_channels.operator_overrides_json` present, `social_experiments` (5 rows), and `social_meta` populated. | **CLEARED** |
| **2** | **7:40 AM Owner Usability & Morning Upload Kit** | `plugin.js` (`521,899` bytes, byte-identical to `~/.hermes/` mirror, `node --check` OK) wires the full Upload Kit Bar directly onto Posting Schedule cards: `Copy Caption + Hashtags`, `Copy YT Title`, `Copy CTA URL`, `Copy Path`, and `Reveal in Finder` (`POST /social/open-asset`). `get_social_summary(fast=True)` genuinely joins `master_video_path` onto `47/70` schedule slots and `youtube_title` onto `13/70` YouTube slots. `_open_social_asset_action` enforces `resolved.is_relative_to(allowed_root)` and returns HTTP `403`/`404`/`422` via `_social_error_response` (`JSONResponse` with `_redact_social_error`). Confirmed `0` `toISOString().slice(0, 10)` calls, `0` `window.prompt/confirm/alert` calls, 2-click inline Delete confirmation (`confirmDeleteKey`), inline Schedule Edit (`editingSlotId`), honest Mark Posted toast, wired `likes`/`comments`/`avg_watch_pct`/`cta_url` inputs, `reddit` removed from schedule dropdown, and A/B Experiments UI live. `seed_data.json` & live SQLite carry **70/70** slots with 0 empty captions, 0 missing non-X hashtags, 0 `/prints/studio` Heavens CTAs, 0 missing UTMs on clickable CTAs, and 0 December Facebook direct-link breaches (`cta_url: ""` bio-only). | **CLEARED** |
| **3** | **Honest Readiness & Real Media Durations** | All **7/7** *Instruments of the Sky* episodes (`ep01`..`ep07`) are `ready` on disk and in SQLite with verified `ffprobe` durations (`40.0s`, `53.7s`, `43.8s`, `45.55s`, `45.62s`, `49.72s`, `54.01s`). `maui-night-timelapse` fixed to `18.0s`; `geodesic-stardome-demo` is `7.0s`. All 8 Relief Explainers are honestly `scripted` in SQLite and `DRAFT (scripted, render pending)` in `POSTING_PLAYBOOK_AND_CALENDAR.md`; `hawaii-carousel-pack` is `ready`; the false `"25s live walkthrough"` claim is gone. Facebook live probe reports true `posts_count: 10` (cap-at-5 bug eliminated). | **CLEARED** |
| **4** | **Content & Factual Integrity** | Automated + line-level scan of all 8 non-QA files in `social-studio/`: `0` em dashes, `0` `if ... then`, `0` fabricated `@pathfindr.world` handles (the lone `@pathfindr.world` substring in `ASSET_INVENTORY.json:143` is the real support email `help@pathfindr.world`), `0` wrong `"USGS Bulletin 2/7/9"` citations (`Territory of Hawaii Division of Hydrography` cited 6 times across `RELIEF_EXPLAINER_SERIES.md`), `0` `"hung from canyon ledges"` exaggerations, `0` `"200+ cities"` understatements, `0` `"People ask why..."` filler openers, `0` `"We pair(ed) that..."` cookie-cutter repeats, `0` user-facing `Ahsoka` trademarks, `0` Blender leaks in SQLite schedule/ideas, Ep 05 pet-elk hook restored, and all **8** Relief Explainer scripts (`R1` through `R8`) complete. | **CLEARED** |
| **5** | **Test Suite Integrity & Live Runtime** | Hermes venv test suite passed **50/50 OK in 10.585s** (`test_social_studio` 15 tests, `test_social_dashboard_integration` 8 tests, `test_merlin_dashboard_plugin` 27 tests). Every prior test reward hack is eliminated: latency test benchmarks against real `DEFAULT_PATHFINDR_ROOT` and asserts zero DB mtime mutation; integration tests use SQLite `.backup()` (zero `shutil.copy2` without WAL) and assert real `400`/`403`/`404`/`422` HTTP status codes (20 assertions, zero `bad.status_code == 200`); regression tests lock channel override preservation across `run_social_audit`, FB `posts_count > 5`, zero zombie re-seeding, multi-platform `posted` safety, CLI updates, `/social/open-asset` bounds, `TriageEducator` routing (verified live: 6/6 organic social prompts -> `social_studio`, paid ROAS -> `fb_ads_monitor`), and cron watchdog recovery reset (`_clear_last_fp` + `publish-first-` exclusion + non-zero exit on error). Live `/Applications/Merlin.app` (`PID 42167` / renderer `PID 42184`, started `22:00:34`–`22:00:36`) and `ai.hermes.gateway` (`PID 42219`, started `22:00:38`, `http://127.0.0.1:61932`, HTTP `401` unauth gate active) all launched AFTER the `21:58:29` mirror sync. Live `_build_summary(bypass_cache=True)` measured **`405.49 ms` cold, `47.4–56.5 ms` warm uncached, `3.06 ms` cached**, with **`DB mutated on read: False, WAL mutated: False`**. | **CLEARED** |

### Residual Non-Blocking Cosmetic Nit (Transparent Disclosure)
- `heavens-web-composite-20s` in `social_content_items` currently stores `status: 'draft', master_video_path: '', duration_sec: 5.0` (reflecting the 5.0s component web capture). Because its status is honestly `draft` (not `ready`), it does not inflate `videos_ready` or mislead the morning queue; clearing `duration_sec` to `null` until the 20s composite is exported is a purely optional polish item.
