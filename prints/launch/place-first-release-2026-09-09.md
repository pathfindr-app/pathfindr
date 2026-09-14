# Place-first Personal Atlas flow

Replaces the required trip/category questionnaire with place selection, an automatically sourced description and one optional memory question. Up to three supported descriptions are offered without another request when switching. A single editable print preview follows; chosen description stays locked during memory cleanup. Existing AI budgets, shared fact caching and fidelity review remain unchanged. If assistance is unavailable, customers can retain their writing. No fabricated experiences or unsourced descriptions are used as fallback.

Existing interview drafts migrate without removing map entries or old answers. Existing completed builders use the same simplified flow when adding or editing confirmed places. Editing saves into the same entry. Unlisted place positioning retains the existing map picker. Names and dates remain available in the normal builder after customization; no longer required before place selection.

Validation: 34 unit tests passed, including API source-object preservation, uncertain-location rejection and existing AI fidelity cases. Browser checked automatic Road to Hana choices, changing description, rough-note cleanup, one preview, adding a place, refresh persistence, editing without duplication, retaining original wording without waiting, and a sourced Haleakala entry without a memory. Desktop layout inspected. Storefront/private-path release checks and exact homepage/game/builder asset equality passed before promotion; checkout remains disabled.

Deployment candidate: https://pathfindralpha-kx6kdrhhm-pathfindr-apps-projects.vercel.app
Stage: /tmp/pathfindr-place-flow-release-20260909
Current production baseline verified: dpl_2cN21sxxpQKfahehPWtxofXs5umf (242 public files). Only atlas-interview.js, atlas-interview.css and focused maui-builder.js integrations overlaid on the live public baseline. Concurrent local map/edition/game work excluded. No server changes or AI allowance increase.

Promoted to https://www.pathfindr.world. Post-promotion storefront/private-path checks passed, exact public homepage/game/builder/flow assets matched the staged release, and checkout returned the expected disabled response.
