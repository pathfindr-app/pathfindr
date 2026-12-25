---
name: adversarial-qa-gate
description: >-
  Pathfindr 3-tier adversarial QA and anti-bullshit oversight protocol (Tier 1
  Prompt Auditor, Tier 2 Meta-Auditor, Tier 3 Enforcer PASS/VETO). Trigger
  before presenting or shipping any complex multi-agent build, flagship
  web/editorial surface, cartographic/relief artwork, video master, or iOS
  UX/release verification.
---

# Pathfindr 3-Tier Adversarial QA & Anti-Bullshit Protocol

Never claim something works without inspecting the actual output files, pixels, logs, or exit codes. Never present a half-baked render or rubber-stamped checklist to the owner.

## 1. The 3-Tier Oversight Chain (Direct Agent-to-Agent Challenge)
On complex visual, cartographic, web/editorial, video, or multi-agent deliverables, run three independent **blind-context** auditors in sequence (fresh subagents that never inherit the builder's rationalization):

1. **QA Tier 1 — Prompt & Delivery Auditor (`qa-tier1-prompt-auditor`):**
   - Audits every single requirement in the owner's prompt(s) line by line against raw code, rendered screenshots/frames/crops, audio/LUFS measurements, and exit codes.
   - Never trusts the coordinator's summary. Flags every ignored instruction, shortcut, unverified claim, hardcoded hack, or visual defect bluntly.
   - Reports findings to Tier 2 and the Coordinator.

2. **QA Tier 2 — Adversarial Meta-Auditor (`qa-tier2-meta-auditor`):**
   - Independently audits Tier 1's report AND re-inspects raw source files, rendered PNGs/crops, and runtime logs directly.
   - Specifically hunts for everything Tier 1 missed, softened, excused, or failed to verify.
   - Reports adversarial findings to Tier 3 and the Coordinator.

3. **QA Tier 3 — Oversight Enforcer (`qa-tier3-enforcer`):**
   - Audits both Tier 1 and Tier 2 to confirm real file/pixel/runtime inspection (rejects boilerplate rubber-stamping and forces re-inspection).
   - Holds binding **`PASS` / `VETO`** authority before presenting or deploying to the owner. Any unresolved defect blocks handoff until fixed and re-verified.

## 2. Non-Negotiable Anti-Fake-QA Laws
- **No Read-Only Agents as Interactive Red Team:** A read-only agent inspecting code and static PNGs is a *"static code review"* only — never an interactive *"Red Team PASS"*. Interactive mobile/iOS/web UX sign-off requires real timed pointer/touch dispatch under `4x–6x` CPU throttling with measured `ms`, dropped-tap count, and occluded WebGL frame counts.
- **No Desktop-Chrome-Only iOS Sign-Off:** Desktop Chrome (`env(safe-area-inset-top) === 0px`) never proves Dynamic Island clearance or WKWebView responsiveness.
- **No Fake Product Screenshots:** Visually verify that every product mockup or App Store slide shows genuine live renders from Pathfindr — never AI-hallucinated UI.
- **Cross-Agent Failure Sharing:** Sibling workers solving parallel targets must share discovered root causes and working fixes with the shared integrator so solutions compound into one deterministic pipeline (zero per-item hardcoding).
- **The Final Gut Check:** Before any visual passes, ask bluntly: *"Does this look generic, awkward, or like AI slop?"* If yes, VETO and rework.
