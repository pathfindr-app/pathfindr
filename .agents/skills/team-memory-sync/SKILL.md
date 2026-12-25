---
name: team-memory-sync
description: >-
  Read, update, and triage Pathfindr's Tailscale-synced Team Memory Brain
  (HQ, Product, Social Media, Skunkworks, Analytics, and Loose-Thread Inbox)
  across kylepc, bradleys, kylelaptop, and iphone192. Trigger at the start of
  lane work to load current state without context rot, at task completion to
  persist concise deltas, or whenever Kyle pivots mid-chat and wants a tangent
  parked cleanly in another lane.
---

# Pathfindr Tailscale Team Memory Sync

Chat history is ephemeral RAM (it rots after ~25–40 turns). Durable team memory lives in **small, plain Markdown files** hosted on `kylepc` (`C:\Workhorse\Brain`) and served privately across the entire Tailscale network at **`https://kylepc.tail276c7c.ts.net:8799`** (tailnet-only HTTPS, zero public Funnel exposure).

## 1. Canonical Lanes & Files
- `HQ.md` — Top 3 company priorities, active cross-lane blockers, release radar
- `INBOX.md` — Fast parking lot for loose threads & mid-chat tangents before triage
- `lanes/product/STATE.md`, `BACKLOG.md`, `DECISIONS.md`
- `lanes/social/STATE.md`, `BACKLOG.md`, `DECISIONS.md`
- `lanes/skunkworks/STATE.md`, `BACKLOG.md`, `DECISIONS.md`
- `lanes/analytics/STATE.md`, `BACKLOG.md`, `DECISIONS.md`

## 2. How to Read & Write From ANY Machine on the Tailnet
- **Endpoint (works from `kylepc`, `bradleys`, `kylelaptop`, and `iphone192`):**
  - Base URL: `https://kylepc.tail276c7c.ts.net:8799` (or `http://127.0.0.1:8799` when running locally on `kylepc`)
  - **List all docs:** `GET /api/docs`
  - **Read a doc:** `GET /api/doc?path=lanes/product/STATE.md`
  - **Replace a doc (atomic write + git snapshot):** `POST /api/doc` with JSON `{"path": "lanes/product/STATE.md", "content": "...", "note": "Updated iOS sim gate"}`
  - **Append a bullet / loose thread (zero overwrite risk):** `POST /api/append` with JSON `{"path": "INBOX.md", "entry": "- [social] Idea: Saturn Janus/Epimetheus 22s ONEER", "note": "Captured tangent"}`
- **Direct local fallback on `kylepc`:** Read/edit `C:\Workhorse\Brain\<path>` directly if the local hub server is stopped, then start/verify it (`node C:\Workhorse\Brain\server.cjs`).

## 3. Anti-Context-Rot Discipline
1. **Cold-start cleanly:** At the start of a fresh chat in any lane, read only `HQ.md` + that lane's `STATE.md` (~400–600 tokens total). Do not dump every lane into context.
2. **Keep `STATE.md` under 1 page (~60 lines):** Store only what is live right now, active top 3–5 priorities, open blockers, and last 5 key decisions. Move completed items out or summarize in 1 line.
3. **Park mid-chat tangents cleanly:** When Kyle is in flow (e.g., working in Skunkworks) and mentions an idea for Social or a bug for Product, **immediately append it to `INBOX.md` or that target lane's `BACKLOG.md`** via `/api/append` (and optionally spin off a fresh conversation in the target project if he asks to start it right away) without derailing the current chat's context.
4. **End-of-deliverable handoff:** When a task finishes, write a crisp 2–3 line delta to that lane's `STATE.md` so the chat can be archived cleanly.
