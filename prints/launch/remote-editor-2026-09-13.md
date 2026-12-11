# Remote private editor release

Live URL: https://www.pathfindr.world/prints/review
Deployment: dpl_D17ZgncTxUuEXriyfas3wLewJMrV
Candidate: https://pathfindralpha-eu4iucaxz-pathfindr-apps-projects.vercel.app
Prior production: dpl_2ML9HpRNwFq9ksX76wKxJRDE3gEG

The browser reported a crashed tab while the local server still returned HTTP 200. Three recent saved review files were found and preserved in private Supabase storage: Maui Atlas 593b70, Maui Map 578a14 and the newer Maui Map 1588a4. This confirms recovery of saved reviews, not every possible keystroke after the last save. The exact process-level cause of the browser crash was not established.

The editor now runs on the production domain. `/api/print-editor` verifies a confirmed Supabase user against PRINTS_EDITOR_EMAIL, currently pathfindr.game@gmail.com. The email-authentication provider is enabled. Sign-in links are requested by the user from the editor. No sign-in email was sent during testing, and the owner's email-link round trip still requires their first sign-in.

Cloud drafts use separate session identifiers; explicit submissions retain separate immutable versions. Autosaves send compact review JSON, not cloned SVG payloads. A failed cloud save retains its local draft and retry state. The editor warns before leaving while saves remain pending. Local notes now persist on input, rather than only on blur. Unchanged transforms and repeated selection redraws are skipped. An immediate note edit survived a browser reload in testing.

Remote submissions are pulled by scripts/sync-print-editor.cjs before full artwork generation or shop staging. New reviews still block artwork publication until reconciled. A separate infrastructure-only staging path preserved every existing non-editor production file, including all customer artwork, homepage and game files. Pending user layout changes were not applied, discarded or marked approved for this deployment.

Validation:
- 10 tests passed: confirmed-owner enforcement, unauthorized rejection, review validation, payload limits, separate drafts and immutable versions, autosave ordering, failure/retry behavior, cloud loading and existing local handoffs.
- All nine island Personal Atlas editors checked at desktop 1440x1000; all nine Island Map editors checked at mobile 390x844. Each rendered editable elements without document overflow. Computed desktop layout and SVG sizing checked.
- Private cloud sync successfully returned the three recovered reviews. Post-promotion sync returned three reviews with zero new local handoffs.
- Anonymous editor POST returns 401; anonymous storage access does not return the private review. Server modules, recovery data and sync credentials return 404 on the public site.
- Required release check passed before promotion using authenticated candidate access and again against www.pathfindr.world in editor-only mode, including editor source hashes, all 16 homepage image bytes, print APIs and game routes.
- All 420 current production source hashes verified before staging. Production rechecked before promotion. Live homepage, /game and /engine/lobby.js remain byte-identical to the prior snapshot.
- Existing Maui physical/digital ordering preserved; canvas ordering remains disabled.

The renderer and published artwork were not changed. The recovered newer layout edits remain pending for a later artwork release.
