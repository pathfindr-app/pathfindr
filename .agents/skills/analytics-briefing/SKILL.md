---
name: analytics-briefing
description: >-
  Pathfindr morning reports, daily social media stats, website traffic,
  attribution, funnel drop-offs, and revenue/App Store briefings. Trigger for
  any morning report, social growth check, web traffic analysis, or scheduled
  analytics cron job.
---

# Pathfindr Analytics & Morning Briefing Skill

## 1. Default Window & Ground-Truth Exclusions (Mandatory)
- **Time Window:** Default daily reports to **Hawaii Standard Time (`12:00 AM – 12:00 AM HST`)** for the previous full calendar day (plus rolling 24h/36h/7d delta when helpful), unless the user specifies another range.
- **Owner-Account Exclusion Law (Never Inflate Metrics):** Always exclude Kyle's own test/admin accounts from website usage, signups, and Stripe reports:
  - `submerg5d@gmail.com` (`599b95b4-851a-457f-88c6-015a58f09bb9`)
  - `submerged@gmail.com`
  - `pathfindr.game@gmail.com` (`a5b04472-79b6-442f-91ba-379082262e93`)
  - Kyle's Apple Sign-In account
- **Zero Fabrication:** If an API token or platform dashboard is temporarily unreachable, mark that cell `UNVERIFIED (reason)` — never estimate or carry forward yesterday's count silently.

## 2. Standard Data Sources
Pull via API/CLI first (or signed-in Chrome 9229 session for dashboards without APIs):
1. **Automated Live Script (`pathfindr_status_report.py --hours=24` or `--hours=168`):**
   - Pulls Stripe Live sales/checkouts, Facebook Page + Reels + Meta Ads, **Instagram Business (`@pathfindrmaps`) views/reach/engaged/top reels** via Meta Graph API, `pathfindr.world` telemetry/funnel, and **View-to-Website Conversion %** automatically (excluding Kyle's owner accounts).
2. **Social Channels:**
   - Instagram (`@pathfindrmaps`) & Facebook Page + Meta Ads -> Meta Graph API (live in `pathfindr_status_report.py`)
   - YouTube Studio (`@pathfindr` / Shorts views, retention, subs)
   - TikTok Studio (views, watch-through %, followers, bio link clicks)
   - Threads & X (`@pathfindr_app`)
3. **Website & Product Funnel (`https://www.pathfindr.world`):**
   - `pathfindr.world` telemetry / PostHog / Microsoft Clarity / Vercel Analytics (visits, unique visitors, UTM source attribution, `/heavens/` vs `/prints/` vs `/game` engagement, key drop-off steps)
   - Supabase auth & usage tables (excluding Kyle's accounts above)
4. **Commerce & App Store:**
   - Stripe (print/app orders, gross revenue, failed/abandoned checkouts)
   - App Store Connect / RevenueCat (once live: downloads, trials, IAP conversions)

## 3. Concise Briefing Output Format
Lead with a tight **Executive TL;DR** readable in 20 seconds on mobile (or Telegram via `hermes-telegram`):
1. **Headline Pulse (3 bullets max):** Total cross-platform views, net new followers, real website visits, **View-to-Website %**, and revenue/signups for the HST window.
2. **View-to-Website Conversion (Core North-Star Ratio):** Always report both:
   - **All-In Site / Verified Views %** (and sessions per 1,000 views, capturing dark-social `direct` spillover), plus **Engaged (10s+) / Views %** and **Entered Sky / Views %**.
   - **Tracked Social / Platform Views %** (UTM/referrer-attributed sessions divided by that platform's verified views, e.g., IG Tracked / IG Views, YT Tracked / YT Views). Clearly state which platforms are included in the denominator (e.g., Meta API IG+FB only vs. full cross-platform with YouTube & TikTok Studio).
3. **Platform Table:** `Platform | Handle | Followers (Δ) | New Drops Views | Total Window Views | Top Video / Note`
4. **Website & Funnel Table:** Visits by source/UTM, top landing pages, active engagement depth (chart created, theme switched, checkout started, purchase completed), and biggest drop-off point.
5. **Actionable Signal (Max 3 bullets):** What hooked viewers (retention/view spike), what underperformed, and 1 concrete experiment for the next drop.

*(When running as a `/schedule` cron job, also write the summary into the Analytics lane of the Tailscale Team Brain so future chats have rolling historical context without rereading old chats.)*
