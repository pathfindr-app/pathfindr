# Pathfindr — Universal Agent Rules & Team Routing

Keep this root rule file lean and universal. Detailed domain playbooks live in **`.agents/skills/`** (loaded on demand so context stays sharp and never truncates).

## 1. Universal Non-Negotiable Laws (Every Lane)
1. **Execute Directly, Verify Honestly:** Never offload automatable work onto the owner, and never claim a task passed without inspecting real files, pixels, timing outputs, or exit codes. Always confirm irreversible real-money submissions (supplier orders / billing charges) before executing unless explicitly pre-approved.
2. **Zero AI Slop Across All Copy & Visuals:**
   - **Banned copy patterns:** Italic headline splits (`The Sky, <em>Unveiled.</em>`), italicized emphasis/subtitle blurbs, `"Not X — Y"` / `"It's not just X, it's Y"` constructions, `"If X, then Y"` conditional fluff, em-dash chains, SaaS filler (`"seamlessly"`, `"elevate"`, `"unlock the power"`, `"reimagined"`), and robotic media micro-captions.
   - **Banned visual defaults:** Muddy olive-brown templates, generic SaaS card grids/pill badges, fake/AI-hallucinated product screenshots, and the full 88-constellation figured sky (`skyVeilMode: 'figures'` un-isolated). Always use canonical Pathfindr fonts (`EB Garamond`, `Outfit`, `Cinzel`, `Inter`, `Atlas`).
   - **Canonical Brand Naming (Retired Name Ban):** The product is strictly **`Pathfindr`** — and when referring specifically to the interactive sky/chart app (`heavens/`), call it the **Pathfindr Astro Tool** (or **Astro Tool**, Pathfindr's astrology and astronomy tool). **`"Map of the Heavens"` is permanently retired**: never use it in UI copy, App Store metadata, marketing copy, social captions, video scripts, prompts, or agent docs (only legacy folder/route `/heavens/` and internal code identifiers remain as technical paths).
   - **Privacy & Theme Naming:** Never show Kyle's personal birthday (`6/20/91`) in demos/renders. Always list cosmic nebula themes (`Cosmic Rose`, `Cosmic Emerald`) last and call them **themes** (never `"engraved plates"`).
3. **Production Deploy & Storefront Safety (`pathfindralpha`):**
   - Vercel serves **both** the app/game and `/prints` + `/api/prints*`. Never deploy a build that removes `/prints` or disables the live physical-order email review hold (`--live-review-checkout`).
   - Keep `prints/server`, `prints/launch`, `.agents/`, `analytics/`, credentials, and env files out of public output.
   - Always run `npm run build` and `node --test heavens/tests/*.test.mjs` before pushing changes touching `heavens/`, `ios/`, `auth.js`, `payments.js`, `config.js`, or `api/`.
   - Always distinguish local edits from deployed production state in handoffs.
4. **Tailscale-Accessible Previews Only:** Never hand the owner dead `localhost`-only links that break on `bradleys` (MacBook) or `iphone192`. Always share clickable **Tailscale URLs** (`https://kylepc.tail276c7c.ts.net:<port>`) or **Google Drive preview links** (`https://drive.google.com/file/d/<id>/view`).
5. **Anti-Context-Rot & Shared Team Memory:**
   - Durable team memory lives in the Tailscale-synced Brain (`https://kylepc.tail276c7c.ts.net:8799`, local `C:\Workhorse\Brain`).
   - Read only `HQ.md` + your active lane's `STATE.md` at cold start. When a deliverable completes, persist a 2–3 line delta back to `STATE.md`. Park mid-chat tangents in `INBOX.md` via the `team-memory-sync` skill instead of derailing the thread.

## 2. Specialist Skills Routing (`.agents/skills/`)
Always activate the matching skill before starting domain work:

| Lane / Domain | Skill to Activate | When to Trigger |
| :--- | :--- | :--- |
| **Product — iOS Bridge** | `ios-bridge-maintainer` | Any change touching `heavens/`, `ios/`, `auth.js`, `payments.js`, `config.js`, `api/heavens-*`, mobile touch/thermal UX, Dynamic Island safe areas, or TestFlight/App Store releases |
| **Product — Sky Engine** | `heavens-sky-truth` | Ephemeris, catalogs, natal charts, readings, Leda narration accuracy, `compass-engine.js`, or `sky-demo-layer.js` |
| **Product — Prints & Shop** | `prints-fulfillment-release` | `/prints` storefront, Prodigi previews/SKUs, cartographic labeling/presentation gate, `/prints/review`, homepage map cards, or Vercel prod deploys |
| **Editorial & Design** | `pathfindr-editorial-design` | Web pages, landing/showcase UI, modals, App Store icon/screenshots/ASO, `@alcrego_` kinetic editorial craft, canonical Pathfindr typography |
| **Social Media Studio** | `social-content-studio` | Viral 15–38s shorts, Blender cinematic lookdev (emissives/volumetrics/DoF/camera), beat & SFX timing, transitions, first-person `"I"` cosmic-emoji captions (zero em dashes), AI disclosure, channel ops |
| **Drive Queue Curator** | `drive-melting-pot-curator` | Dedicated role keeping `Pathfindr_Ready_To_Post_Queue` spotless with strictly the single latest unposted version of each episode (auto-archiving superseded V1/V2 cuts & moving posted videos to `Pathfindr_Posted_Archive`) |
| **Analytics & Reports** | `analytics-briefing` | Morning/daily HST social + website + funnel + Stripe reports (excluding Kyle's personal accounts), scheduled cron digests |
| **Skunkworks R&D** | `skunkworks-lab` | Isolated `skunkworks/` visualizers, `@alcrego_` Photon web + Blender JSON bridges, audio/waveform experiments |
| **Video — Leda Dispatches** | `leda-sky-dispatches` | Educational 9:16 Leda live-map + Blender astronomical explainer episodes |
| **Prints — 3D Vintage Relief** | `pathfindr-vintage-relief` | Vintage USGS 3D relief maps, `.blend` Drive handoffs, Colab G4 single-GPU queue (`scripts/colab_queue.py`) |
| **Quality Gate (All Lanes)** | `adversarial-qa-gate` | Complex builds, flagship web/editorial surfaces, cartography/relief prints, video masters, or mobile/iOS QA (Tier 1 → Tier 2 → Tier 3 Enforcer) |
| **Team Memory (All Lanes)** | `team-memory-sync` | Cold-starting a lane, persisting task deltas, or parking mid-chat tangents in the Tailscale Brain |
| **Notifications (Global)** | `hermes-telegram` | Telegram progress updates, OAuth "Allow" escalations, or morning report delivery |
