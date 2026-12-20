# QA Tier 1 Audit Report: Pathfindr Social Studio & Merlin App Social Module

**Audit Role:** QA Tier 1 (Prompt & Delivery Auditor)  
**Audit Timestamp:** 2026-12-16 UTC (2026-12-15 HST)  
**Audit Method:** Direct file inspection, live SQLite queries against `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/merlin_ops.db`, authenticated HTTP requests to the live Hermes dashboard server, CLI execution, `ffprobe` media verification, mirror parity checks (`cmp`), syntax checks (`node --check`), and unit test runs. Zero production files were modified.

**Overall Tier 1 Verdict:** **FAIL (Conditional / Needs Remediation Before Owner Sign-Off)**  
The foundational architecture, brand guardrails, live API plumbing, SQLite schema, mirror parity, and test suites are genuinely built and operational. Six concrete delivery defects and split-brain mismatches were uncovered by direct inspection and must be resolved before declaring the build complete.

---

## 1. Requirement-by-Requirement Verification Matrix

| # | Owner Requirement | Status | Concrete Evidence & Gaps |
|---|---|---|---|
| 1 | Dedicated space at `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/` with all 8 core files | **PARTIAL (Stale Asset Status)** | All 8 files exist and 100% of referenced disk paths exist (`seed_data.json`: 19/19 present; `ASSET_INVENTORY.json`: 109/109 present). However, docs and JSON manifests are stale on `ep05` and `ep06` (both are now assembled MP4 masters on disk) and `ep07` (now 5 clips, not 3). |
| 2 | All 5 channels covered honestly (IG, FB, TikTok, X, YouTube) + Reddit ban-risk lessons respected (no fake handles/counts/states) | **FAIL (1 Fabricated Handle + Reddit UI Gap)** | `CHANNEL_AUDIT.md`, `seed_data.json`, and `social_channels` in SQLite honestly report FB connected (`followers_count: 2`, `posts_count: 5`), IG `needs_link`, YouTube `needs_oauth` (Gmail/Calendar/Drive scopes only), TikTok `needs_setup`, X `@pathfindr_app` `manual_only`, and Reddit `policy_caution`. **Defect:** `content/AUXILIARY_ADS_AND_DEMOS.md:142` fabricates unverified handle `@pathfindr.world`. Additionally, `plugin.js:6864` exposes `reddit` in the Schedule Post platform dropdown despite policy banning Reddit commercial calendar slots. |
| 3 | Posting schedule covers BOTH informational shorts (all 7 *Instruments of the Sky* episodes + Relief Explainers) AND auxiliary direct ads & product demos (openly for sale) | **FAIL (Merlin DB Split-Brain)** | `POSTING_PLAYBOOK_AND_CALENDAR.md` and `seed_data.json` (28 slots) cover all 3 pillars well. **Defect:** `ops/social_studio.py` NEVER reads `seed_data.json` (0 references across the entire Merlin repo). The live SQLite `social_schedule` (16 hardcoded slots) omits ALL direct-conversion relief print ads, omits ALL Pathfindr Game clips, sends ALL Map of the Heavens CTAs to `/prints/studio` instead of live `/heavens/` (HTTP 200), omits UTMs, and violates the December Facebook 2-link cap. |
| 4 | Relief print explainers use real maps/renders with composite-source peek (USGS + elevation) without leaking proprietary Blender/shader recipes | **FAIL (Blender Leak in Merlin Seeded Copy)** | `content/RELIEF_EXPLAINER_SERIES.md` is clean on IP protection (flat USGS scan + 3DEP elevation + directional light only), though it covers 6 of 8 scheduled prints (missing scripts for Big Island 1945 and Glacier 1959). **Defect:** `ops/social_studio.py` leaks Blender workflow framing into live SQLite copy and ideas (`idea-astrolabe-blender-breakdown` referencing `ep01_astrolabe_eevee.blend`, `#blender3d` / `#blender` captions on `slot-w2-heavens-timelapse-x` and `slot-w4-stardome-tt`). |
| 5 | Ongoing video research & "what works vs what doesn't" analytics loop with honest 0-post baseline | **PARTIAL (Schema/Model Drift)** | Live `social_post_metrics` has `0` rows; `/api/plugins/merlin-dashboard/social` honestly returns `has_data: false`, `logged_posts_count: 0`, and clear zero-data guidance. **Defects:** `social_post_metrics` omits `avg_watch_pct` required by `RESEARCH_AND_ANALYTICS_FRAMEWORK.md:48`, uses different verdict values (`winner`/`iterate`/`underperformed`/`neutral` vs `KILL`/`ITERATE`/`DOUBLE DOWN`), and has zero tracking for the 5 A/B experiments defined in `seed_data.json`. |
| 6 | Running module inside Merlin App (schema v4, `social_studio.py`, `merlin_ops.py`, `pathfindr_prints.yaml`, `control_plane.py`, `plugin_api.py`, `plugin.js`, `~/.hermes/` mirrors, cron job, live DB, live HTTP) | **PASS WITH DEFECTS** | SQLite v4 tables exist and serve live HTTP 200 on `http://127.0.0.1:59981/api/plugins/merlin-dashboard/social` and `/summary` (note: active port is ephemeral `59981` via `gateway.sock`, not `49157`). `cmp` mirror parity passes 3/3 files. `node --check` passes both copies of `plugin.js`. `merlin ops social-status` and `merlin_social_audit.py` run cleanly. 46/46 unit tests pass under `~/.hermes/hermes-agent/venv/bin/python`. Cron job `d7b4e291f0a8` is registered (`0 */6 * * *`, `repeat.completed: 0`, next run `2026-12-16T00:00:00-10:00`). **Defects:** Hardcoded wrong duration (`22.5s` vs actual `18.0s` via `ffprobe`) on `heavens-maui-night-timelapse`, wrong edition count ("6 Maui Studio Editions" vs 10 live Hawaii / 7 Maui editions), and split-brain from `seed_data.json`. |
| 7 | Brand guardrails: zero em dashes, zero `if ... then`, zero leaked secrets, zero hardcoded colors outside theme block in `plugin.js` | **PASS** | Automated scan across all 16 files verified: 0 em dashes, 0 `if ... then` copy statements (single regex match in `pathfindr_prints.yaml:10` is the meta-rule forbidding it), 0 leaked secrets (single match in `ops/social_studio.py:92` is the secret redaction regex), 0 italicized comparative emphasis words, and 0 hardcoded colors outside `MERLIN_STUDIO_CSS` (`L201-203`) and `MERLIN_STUDIO_THEME` (`L1134-1193`) in `plugin.js`. |

---

## 2. Detailed Defect Register (Blunt, Concrete Findings)

### Defect 1 [HIGH]: Complete Split-Brain Between `social-studio/seed_data.json` and `ops/social_studio.py` / Live `merlin_ops.db`
- **Files & Lines:**
  - `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/README.md` (lines 77, 80, 93)
  - `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/seed_data.json` (lines 327-791)
  - `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py` (lines 486-824, 1518-1650)
- **Empirical Evidence:**
  - `grep -rn "seed_data" /Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/` returned **0 matches**.
  - `README.md` lines 77 and 80 claim `merlin ops social-schedule` and Merlin Studio import `social-studio/seed_data.json` for channels, the 4-week rolling calendar, research ideas, and A/B experiments.
  - In reality, `ops/social_studio.py` ignores `seed_data.json` and hardcodes its own divergent seed tables:
    - `seed_data.json` has **28** schedule slots (`2026-12-16` to `2027-01-12`), **8** research ideas, and **5** A/B experiments.
    - Live `ops/merlin_ops.db` has **16** schedule slots (`2026-12-17` to `2027-01-11`), **6** unrelated research ideas, and **0** experiments (no table exists).
- **Operational Impact in Live SQLite (`ops/merlin_ops.db`):**
  1. **Missing Direct Commerce Ads & Game Clips:** Zero direct-conversion relief print ads (holiday cutoff, $29 instant digital download, framing/pricing offer) and zero Pathfindr Game clips (`https://www.pathfindr.world/game`) exist in `social_schedule` or `social_content_items`.
  2. **Wrong CTA URL on Every Map of the Heavens Slot:** All 16 rows in `social_schedule` and all 13 rows in `social_content_items` hardcode `cta_url = "https://www.pathfindr.world/prints/studio"`, including `ep01` through `ep07` and `heavens-web-live-demo`. Live HTTP verification confirmed `https://www.pathfindr.world/heavens/` returns **HTTP 200**.
  3. **Zero UTM Parameters:** All 16 seeded `social_schedule` rows have bare URLs with zero `utm_source`/`utm_medium`/`utm_campaign`/`utm_content` tags, violating `RESEARCH_AND_ANALYTICS_FRAMEWORK.md:55-66`.
  4. **Facebook December 2-Link Cap Violation:** `social_channels` notes for Facebook explicitly state December's 2 clickable external-link slots were already consumed on Dec 12 and remaining December CTAs must route through the Page bio link. Yet `social_schedule` row `slot-w1-relief-maui-fb` (`2026-12-21`, `ops/social_studio.py:645-655`) instructs `"Pair with Maui Studio Relief catalog link."` with `cta_url: "https://www.pathfindr.world/prints/studio"`.
  5. **Inaccurate Storefront Edition Count:** `slot-w1-relief-maui-fb` caption (`ops/social_studio.py:651`) claims `"Live now in 6 Maui Studio Editions."` Actual `/Users/bradleyarakaki/Desktop/Pathfindr/prints/studio-editions.js` contains **10 live Hawaii editions** (`maui-1942-geology`, `hawaii-1945-geology`, `oahu-1938-geology`, `kauai-1912-topo`, `maui-relief-archival`, `maui-relief-orange-sunshine`, `maui-relief-rosewood`, `haleakala-geology`, `south-maui-geology`, `west-maui-geology` = 7 Maui editions, 10 total).

### Defect 2 [HIGH]: Fabricated Handle `@pathfindr.world` and Stale "Unreleased / Waitlist" Framing for Live `/heavens/` in `AUXILIARY_ADS_AND_DEMOS.md`
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Pathfindr/social-studio/content/AUXILIARY_ADS_AND_DEMOS.md` (lines 11-12, 22, 32, 124, 133, 142)
- **Empirical Evidence:**
  - Line 142 end-card copy states: `Map of the Heavens · Follow @pathfindr.world · pathfindr.world/prints`.
  - No platform audit (`CHANNEL_AUDIT.md`, `seed_data.json`, or `ops/merlin_ops.db`) verifies `@pathfindr.world` on any social network (verified/noted handles are X `@pathfindr_app`, FB `Pathfindr Maps`, unverified IG `@pathfindrmaps`; TikTok and YouTube handles are blank/unverified).
  - Lines 11-12, 22, 32, 124, 133 treat Map of the Heavens as an unreleased preview (`"waitlist/launch interest"`, `"Follow Pathfindr for the launch"`, `"Verified URL: https://www.pathfindr.world/prints/"`) and omit `https://www.pathfindr.world/heavens/`.
  - Live check: `curl -sS -o /dev/null -w "%{http_code}" -L https://www.pathfindr.world/heavens/` returned **200**.

### Defect 3 [MEDIUM-HIGH]: Stale Disk Asset Readiness Across `social-studio/` Docs & JSON Manifests
- **Files & Lines:**
  - `POSTING_PLAYBOOK_AND_CALENDAR.md` (lines 41-47, 92, 95, 103)
  - `CHANNEL_AUDIT.md` (line 118)
  - `seed_data.json` (lines 196-221, 438, 472, 506)
  - `content/ASSET_INVENTORY.json` (lines 81, 135, 198, 236, 261-332)
- **Empirical Evidence (Actual Disk Inspection vs Docs):**
  - `ep05` (`video-studio/episodes/05-tycho-brahe-uraniborg/edit/ep05_tycho_brahe_v1.mp4`) **already exists on disk** (`52,010,089` bytes / `49.60 MiB`, `45.62s`, written Dec 15 20:41). Docs/JSON still claim `IN ASSEMBLY` / `master_path: null` / `edited_masters: []`.
  - `ep06` (`video-studio/episodes/06-celestial-globes-zodiac-atlases/edit/ep06_celestial_globes_v1.mp4`) **already exists on disk** (`66,042,985` bytes / `62.98 MiB`, `49.72s`, 3 clips, written Dec 15 20:57). Docs/JSON still claim `RENDERING` / `2 clips` / `master_path: null` / `edited_masters: []`.
  - `ep07` (`video-studio/episodes/07-polynesian-star-compass/video-clips/`) now contains **5 clips** (`beat01c_hokulea_twilight.mp4`, `beat02_pacific_voyage_map.mp4`, `beat03_star_compass.mp4`, `beat04_hokulea_voyage.mp4`, `beat05_maui_relief_stars.mp4`), not 3 clips. Its `edit/` folder contains `_inspect` only (no final master MP4 yet).
  - Unit mismatch between sibling docs for the same MP4s: `POSTING_PLAYBOOK_AND_CALENDAR.md:41-44` reports MiB (`35.9 MB`, `71.8 MB`, `53.9 MB`, `61.0 MB`) while `ASSET_INVENTORY.json:81,135,198,236` reports decimal MB (`37.66`, `75.32`, `56.56`, `63.99`).

### Defect 4 [MEDIUM]: Proprietary Blender Workflow Exposure in Merlin Seeded Ideas & Captions
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py` (lines 446, 553-558, 700-701, 774-775) and live `ops/merlin_ops.db` rows
- **Empirical Evidence:**
  - `social_research_ideas` row `idea-astrolabe-blender-breakdown` pitches `"Behind the Brass: Building a Working 3D Astrolabe in Blender"` and cites `video-studio/episodes/01-astrolabe/blender/ep01_astrolabe_eevee.blend`.
  - `social_schedule` row `slot-w2-heavens-timelapse-x` uses caption `"rendered in Blender for Pathfindr Map of the Heavens"` and `#blender3d`.
  - `social_schedule` row `slot-w4-stardome-tt` uses caption `"Inside a geodesic star dome built in Blender for Map of the Heavens"` and `#blender`.
  - `social_channels` seed notes for X (line 446) reference `"Blender VFX"`.
- **Conflict:** Directly contradicts `README.md:65` and `POSTING_PLAYBOOK_AND_CALENDAR.md:24`, which require keeping Blender rigs/recipes behind the studio curtain. (By contrast, `content/RELIEF_EXPLAINER_SERIES.md` strictly respects this boundary.)

### Defect 5 [MEDIUM]: Hardcoded Incorrect Video Duration (`22.5s` vs Verified `18.0s`) in `ops/social_studio.py` & Live SQLite
- **File & Lines:** `/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/social_studio.py` (lines 573, 1219) and `social_content_items` row `heavens-maui-night-timelapse`
- **Empirical Evidence:**
  - `ffprobe` on `/Users/bradleyarakaki/Desktop/Pathfindr/output/celestial-heavens/renders/maui_night_sunset_to_sunrise_2026_12_13.mp4` returned:
    `width: 1080, height: 1350, r_frame_rate: "30/1", nb_frames: "540", duration: "18.000000"`.
  - `ops/social_studio.py:1219` hardcodes `"duration_sec": 22.5` (an incorrect 24 fps guess), persisting `22.5` in `merlin_ops.db`, and line 573 claims `"in 22 seconds of real celestial geometry"` in `social_research_ideas`.

### Defect 6 [MEDIUM]: Coverage & Policy Mismatches (Missing 2 Relief Scripts, Reddit in Schedule Dropdown, Analytics Metric Gap, CLI Flag Position)
1. **Missing 2 Relief Explainer Scripts:** `content/RELIEF_EXPLAINER_SERIES.md` covers R1-R6 (`Maui 1942`, `Oahu 1938`, `Kauai 1912`, `Grand Canyon 1903`, `Yellowstone 1896`, `Mt. Rainier 1924`), omitting scripts for **Big Island 1945 (`hawaii-1945-geology`)** and **Glacier 1959 (`glacier-1959`)** that are scheduled as Pillar 2 Relief Explainers in `POSTING_PLAYBOOK_AND_CALENDAR.md` (lines 84, 119) and `seed_data.json` (`w1-07`, `w4-05`).
2. **Reddit Exposed in Commercial Schedule Form & Process Breakdown Advice:** `plugin.js:6864` populates the Schedule Post `Platform` dropdown from `SOCIAL_ALL_PLATFORMS` (which includes `reddit`), contradicting `CHANNEL_AUDIT.md:105` (Reddit excluded from commercial calendar). Also `ops/social_studio.py:479` and `plugin.js:6408` encourage *"process breakdowns in r/gis, r/MapPorn, and r/Astronomy"*, which clashes with both the IP-protection rule and the Reddit zero-reliance rule.
3. **Analytics Schema Missing `avg_watch_pct` & Verdict Mismatch:** `merlin_graph/schema_migrations.py` (`social_post_metrics`, lines 491-510) and `plugin.js:7140-7358` omit `avg_watch_pct` (defined as 1 of the 8 core scorecard metrics in `RESEARCH_AND_ANALYTICS_FRAMEWORK.md:48`), and use verdict labels `winner / iterate / underperformed / neutral` rather than `DOUBLE DOWN / ITERATE / KILL`.
4. **CLI `--json` Argument Placement Trap:** `~/.local/bin/merlin ops social-status --json` fails with exit code 2 (`error: unrecognized arguments: --json`). Only `~/.local/bin/merlin ops --json social-status` works because `--json` is defined on the parent parser only (`ops/merlin_ops.py`).

---

## 3. Raw Empirical Verification Logs

### 3.1 Live SQLite Inspection (`/Users/bradleyarakaki/Desktop/Merlin_PathfindrMaps/ops/merlin_ops.db`)
- **Social tables present (6):** `social_audit_runs` (4 rows), `social_channels` (6 rows), `social_content_items` (13 rows), `social_post_metrics` (0 rows), `social_research_ideas` (6 rows), `social_schedule` (16 rows).
- **Live `social_channels` snapshot (verified timestamps `2026-12-16T07:06:56Z`):**
  - `facebook`: `Pathfindr Maps`, `connected`, `account_id: 1356765257511815`, `followers_count: 2`, `posts_count: 5`
  - `instagram`: `@pathfindrmaps`, `needs_link`, `followers_count: null`, `posts_count: null`
  - `youtube`: `""`, `needs_oauth`, `probe_detail` lists granted scopes `[calendar.events, calendar.readonly, drive.file, drive.readonly, gmail.compose, gmail.readonly]`
  - `tiktok`: `""`, `needs_setup`, `followers_count: null`
  - `x`: `@pathfindr_app`, `manual_only`, `followers_count: null`
  - `reddit`: `""`, `policy_caution`, `followers_count: null`
- **Live `social_content_items` snapshot (13 rows):**
  - 6 ready episodes (`ep01` through `ep06`), 1 scripted episode (`ep07`, 5 clips, no master MP4), 3 ready celestial/web assets (`heavens-maui-night-timelapse`, `heavens-ahsoka-stardome`, `heavens-web-live-demo`), 3 scripted relief sources (`relief-maui-1942-explainer`, `relief-hawaii-island-series`, `relief-national-parks-batch2`).
- **Live `social_post_metrics` snapshot:** `0` rows (honest zero-post baseline verified).

### 3.2 CLI, Watchdog Script & Cron Inspection
- `~/.local/bin/merlin ops social-status` (exit 0):
  ```text
  Merlin Social Studio · Channels: 1/5 connected · Videos Ready: 9/12 (Rendering: 0) · Scheduled: 16 · Posted: 0 · Logged Metrics: 0 · Blockers: 3
  ```
- `~/.local/bin/merlin ops social-schedule` (exit 0):
  ```text
  Merlin Social Schedule · 16 slot(s) matched
  ```
- `~/.hermes/scripts/merlin_social_audit.py`: Direct invocation exited 0 with empty stdout (silent zero-delta contract). `run_watch(dry_run=True, probe_live=False)` returned:
  `{"actionable": false, "deduped": true, "sent": false, "control_plane": "compiled_state_graph", "thread_id": "cp_cron_social_studio_7f5fe1f4", ...}`.
- `~/.hermes/cron/jobs.json` (lines 313-356):
  - Job ID `d7b4e291f0a8`, name `Merlin Social Studio Audit`, script `merlin_social_audit.py`, `no_agent: true`, schedule `0 */6 * * *`, `enabled: true`, `state: "scheduled"`, `repeat.completed: 0`, `last_run_at: null`, `next_run_at: "2026-12-16T00:00:00-10:00"`.

### 3.3 Live HTTP Dashboard Endpoints
- Port `49157`: `curl` returned connection refused (`HTTP:000`).
- Active Hermes dashboard origin via `~/.hermes/gateway.sock` (`identify`): **`http://127.0.0.1:59981`** (PID `33871`).
- Unauthenticated GET returned `HTTP 401 {"detail":"Unauthorized"}` (auth gate active).
- Authenticated GET with `X-Hermes-Gateway-Ticket`:
  - `GET /api/plugins/merlin-dashboard/social`: **HTTP 200**, returned full payload (`kpis`, `analytics.has_data: false`, `channels` [6], `content_pipeline` [13], `schedule` [16], `research_ideas` [6], `metrics` [0], `assets_overview`, `next_actions` [4]).
  - `GET /api/plugins/merlin-dashboard/summary`: **HTTP 200**, includes top-level `social_studio` object with identical KPIs (`1/5 connected`, `9/12 ready`, `16 scheduled`, `0 posted`, `0 metrics`, `3 blockers`).

### 3.4 Syntax, Mirror Parity, Unit Tests & Brand Guardrail Scans
- `node --check`: `NODE_CHECK_REPO_OK` and `NODE_CHECK_HERMES_OK` (both exit 0).
- `cmp -s` mirror parity (repo vs `~/.hermes/`): `PLUGIN_JS_PARITY_OK`, `PLUGIN_API_PARITY_OK`, `MANIFEST_PARITY_OK` (all byte-identical).
- Unit tests:
  - Under system Homebrew Python 3.15 (`python3 -m unittest`): `test_social_studio` (12/12 OK), `test_tenant_blueprint` (12/12 OK), `test_social_dashboard_integration` **ERROR** (`ModuleNotFoundError: No module named 'fastapi'`).
  - Under Hermes venv (`~/.hermes/hermes-agent/venv/bin/python -m unittest tests.test_social_studio tests.test_social_dashboard_integration tests.test_merlin_dashboard_plugin -v`): **Ran 46 tests in 37.075s - OK** (46/46 PASS).
- Live Pathfindr URLs (`curl -L`):
  - `200 https://www.pathfindr.world/`
  - `200 https://www.pathfindr.world/prints/`
  - `200 https://www.pathfindr.world/prints/studio`
  - `200 https://www.pathfindr.world/heavens/`
  - `200 https://www.pathfindr.world/game`
- Brand Guardrail Scan (all 8 `social-studio/` files + all 8 Merlin/Hermes source files):
  - Em dashes (`\u2014`): **0**
  - Conditional `if ... then`: **0** in deliverables (`pathfindr_prints.yaml:10` only cites the prohibition rule itself)
  - Hardcoded colors outside theme block in `plugin.js`: **0** (all 55 color literals after L200 reside inside `MERLIN_STUDIO_CSS` L201-203 and `MERLIN_STUDIO_THEME` L1134-1193; all Social Studio UI code L5595-7550 uses `var(--merlin-*)` tokens)
  - Leaked secrets: **0** (`ops/social_studio.py:92` is only the scrubber regex definition)

---

## 4. Prioritized Remediation Checklist for Coordinator

1. **Unify `ops/social_studio.py` with `social-studio/seed_data.json` (or sync live SQLite to the canonical plan):** Fix all Map of the Heavens `cta_url` values to `https://www.pathfindr.world/heavens/` with UTMs, include Pillar 3 direct print ads and Pathfindr Game clips in the Merlin schedule, enforce the December Facebook bio-only link policy, and correct `"6 Maui Studio Editions"` to match the live 10-edition Hawaii catalog.
2. **Fix `content/AUXILIARY_ADS_AND_DEMOS.md`:** Remove the fabricated `@pathfindr.world` handle on line 142 and update D1/D5 to link directly to live `https://www.pathfindr.world/heavens/` instead of "waitlist / launch soon" framing.
3. **Scrub Blender workflow framing from Merlin seeded copy (`ops/social_studio.py` + `ops/merlin_ops.db`):** Replace `idea-astrolabe-blender-breakdown`, `#blender3d`, and `#blender` captions with audience-facing craft/historical framing that protects proprietary pipelines.
4. **Refresh stale episode statuses in `social-studio/` docs and JSON manifests:** Mark `ep05` and `ep06` as assembled masters (`ep05_tycho_brahe_v1.mp4`, `ep06_celestial_globes_v1.mp4`), update `ep07` clip count to 5, and standardize MB units.
5. **Fix `heavens-maui-night-timelapse` duration from `22.5` to `18.0` seconds** (and `"22 seconds"` hook text to `"18 seconds"`) in `ops/social_studio.py` and SQLite.
6. **Close remaining coverage/UI gaps:** Add Relief Explainer scripts R7 (`hawaii-1945-geology`) and R8 (`glacier-1959`) to `RELIEF_EXPLAINER_SERIES.md`, remove `reddit` from the Schedule Post platform selector in `plugin.js:6864` (and align Reddit copy away from process breakdowns), and add `avg_watch_pct` + aligned `DOUBLE DOWN / ITERATE / KILL` verdicts to the analytics schema/UI.
