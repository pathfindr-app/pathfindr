> Hosted owner workspace: https://pathfindr-workspace.pathfindr-game.chatgpt.site/dashboard/
> Remote coding is connected through the MacBook worker using the existing local Codex login. Keep the Mac awake and online. After restarting the Mac, run `node scripts/start-dashboard-worker.cjs` from the authorized Codex session. The hosted board is primary; this older local dashboard remains a separate backup. See `owner-workspace/CLOUD_HANDOFF.md`.

# Pathfindr owner dashboard

Run `npm run start:dashboard`, or double-click `scripts/start-dashboard.command`. Open http://localhost:4176/dashboard/ in a normal browser. The existing print workspace starts on4175 if that port is free; an existing server is left alone.

This is a functioning **local owner application**, not a public game route or a deployed cloud dashboard. The Mac and server must stay running. Codex’s desktop window may be closed; the installed signed-in agent executable is used directly. It uses that account’s Codex access and limits, not a newly embedded API key. One agent task runs at a time in this checkout. The active conversation is a dashboard task conversation, not a continuation of the original app chat.

## Work and review

The overview groups the current launch inventory into game, maps, marketing, players, infrastructure, privacy and prints. Cards have acceptance checks, dependencies, source references, notes and a conversation. Targets300 cities /1M players /10 campaigns per day are visibly distinct from measured readiness. The capacity view is an editable traffic scenario, not a load-test result.

Create a card, select it, and send a prompt. Plan only uses a read-only sandbox; Make changes uses the project workspace. Screenshots can be attached, pasted, or captured through the browser’s own screen chooser. Screenshot bytes are decoded, bounded and normalized to PNG by Sharp, with metadata removed. Sending forwards attached screenshots to Codex. A test double is used in the general browser suite; separate live tests exercise actual signed-in screenshot input and a real file write in an isolated temporary repository.

Responses stream into the selected card, and completed/stopped work enters Review. Codex completion does not approve, deploy, or publish it. Actual command/file permission requests and agent questions appear in the panel. Permissions outside the request are not granted. The client currently declines MCP URL/form elicitations; unsupported requests fail visibly rather than being approved automatically.

Finish the acceptance checks and dependencies before Approve work. The approval fingerprints linked source bytes. A later file change reopens the displayed review. Notes and revisions are persisted; stale writes return409. Restarted runs are marked for review, rather than silently replayed. This board records owner review; it is not an automatic legal, performance, security, or artwork certification.

## Real source links

The source viewer reads the current checkout, not a copied sample or potentially stale GitHub page. It exposes only registered references, with canonical-path checks and private-file exclusions. Reveal in Finder selects that same file. Long source files are paginated. Codex file-change events add references; a before/after Git-status metadata snapshot also discovers files written through commands. Concurrent changes made outside this agent during its run can be included in that snapshot, so references are not an authorship guarantee. Ignored artifacts without a file-change event may need a deliberate reference added later.

The city inventory scans package-file headers and caches file metadata. It does not run the package JavaScript. New files appear without changing the interface. File presence means locally packaged, not validated, approved or published. The public city-build pipeline and campaign publishers remain explicit work items.

## Storage and access

State and screenshots live outside the repository/public output:

`~/Library/Application Support/Pathfindr/dashboard/`

`state.json` is written atomically with owner-only permissions; screenshots are under `uploads/`. Back up that directory to preserve notes and conversation display. The actual Codex thread history is managed by the installed Codex runtime. Uploads currently have no automatic retention sweep; cloud storage, cross-device synchronization and a deletion/retention interface are still future work.

The server binds127.0.0.1 only. Host checks, same-origin writes and a per-process CSRF token protect local actions. No wildcard CORS, arbitrary filesystem endpoint, arbitrary command endpoint or public credential is provided. Source files, uploaded screenshots and control APIs must never be deployed as an unauthenticated public app. Native mobile and game staging use allowlists that do not include `dashboard/` or these server files. Production deployment still requires all existing game/print preservation gates.

For remote use, the next step is authenticated owner-only hosting and durable cloud state, plus an authenticated connection to the local worker. Do not expose this local port as a substitute. A million game players would use the game/CDN and bounded submission APIs, not this owner control plane.

## Verification

- `node --test tests/dashboard.test.cjs`: file boundaries, source-bound approvals, dependencies, revision conflicts, rollback, restart, API protections and screenshot validation.
- `node scripts/verify-dashboard.cjs`: isolated-storage browser flows at1440,390,320 and short landscape. Agent responses are explicitly a test double.
- `node scripts/verify-dashboard.cjs --live-agent`: real read-only prompt with screenshot, through the existing ChatGPT-signed-in Codex application.
- `node scripts/verify-dashboard-agent-write.cjs`: real write and automatic file-link registration, in a temporary Git repository.

Evidence is under `output/dashboard-20261031/`. Account facts are dated in `output/launch-readiness-20261031/supabase-dashboard-audit.json`. Private account records, passwords and production settings were not changed. See the existing launch audit for current infrastructure limits and unresolved launch gates.

Agent transport follows the [official Codex app-server protocol](https://learn.chatgpt.com/docs/app-server). No new provider subscription is provisioned by running this dashboard.
