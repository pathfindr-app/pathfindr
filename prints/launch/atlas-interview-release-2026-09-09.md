# Personal Atlas interview release

Deployment: https://pathfindralpha-p1ywut18r-pathfindr-apps-projects.vercel.app

Required interview for Personal Atlas: dates/print surname, traveling group size and optional names, multiple stays, favorite meals (prompts toward two), and highlights (prompts toward three; beaches, forests, trails, or any meaningful place). Explicit no-memory/no-overnight responses are allowed. Ten-entry print capacity enforced. Each entry is composed from actual answers, optionally assisted through the existing budgeted service, previewed once, editable through Edit the wording, and added only on confirmation. AI unavailable/allowance cases preserve a usable local answer foundation. Use my answers now cancels waiting. No increased AI budget.

Progress stored locally under the existing design key plus -interview-v1; reload resumes. Existing markers preserved. Normal editor/colors/ordering details are gated until completion, after which reorder/edit/replace/remove/add remain available. Standalone flow unaffected. Unlisted places use the existing map-position picker.

Validation: 32 interview/AI unit tests passed. Browser tested dates/group, hotel search, creating a sourced entry, adding a stay, reload resume, second unlisted stay with keyboard marker placement, using answers without waiting for AI, declining inapplicable categories, summary and customization unlock. Standalone flow separately checked. Desktop visual inspected. Protected production build checked for interview loading and new assets, storefront/private-path release checks, preserved homepage/game, and disabled checkout.

Public changes: builder.html, maui-builder.js, new atlas-interview.js and atlas-interview.css. Server and map renderer unchanged. Release stager updated to retain new assets on future releases. Current production baseline refreshed and verified before staging; no in-progress local edition/map changes included.
