# Selected-place review, opt-in memory refinement and final proofreading

Deployment: https://pathfindralpha-500lk6wi9-pathfindr-apps-projects.vercel.app
Stage: /tmp/pathfindr-review-flow-release-20260909

The normal map step now shows the selected list rather than repeating the search onboarding. Tap-to-edit, pointer/touch drag handles, keyboard-accessible move buttons, removal and Add another place are supported. Drag order changes persist and rerender the numbered map. Existing hidden search controls retained for the original map/manual picker integration.

Memory refinement is explicitly opt-in and defaults off per entry. Opted-out prose is preserved through entry preview. Place research still runs automatically, and a fast preview click waits for the current fact lookup rather than dropping the description.

Final review automatically calls the new budgeted proofread action for all names/descriptions/memories. Local validation limits corrections to short spelling/grammar changes, rejects changed numbers/negation/parties and additional content, and flags names for manual review. Accepted corrections are applied if they fit the print, listed individually, and reversible with Undo. Review completion is cached for unchanged text within the page session. No ordering while a check is pending. Unavailable checks explicitly offer retry/manual review rather than claiming completion. This is conservative proofreading, not an accuracy guarantee for place claims.

Date modes: visit range; resident year–present; arrival date–present. Mode/year survive normalization and are used by the shared renderer, including fulfillment artifacts. Existing visit dates are retained when switching modes.

Validation: 40 tests passed. Browser verified drag reorder and move buttons, resident year input and continuation, opted-out misspelled prose remaining unchanged, automatic production-environment correction of beautful to beautiful, notification and Undo. Final candidate browser verified fact-loading race fix. Protected release/private-path checks, exact homepage/game/builder/renderer assets and disabled checkout passed. The baseline was refreshed and all current public hashes verified; unrelated game and in-progress edition work was excluded.

Promoted to www.pathfindr.world. Post-promotion storefront/private-path checks and exact public homepage/game/builder/renderer checks passed; checkout remains disabled.
