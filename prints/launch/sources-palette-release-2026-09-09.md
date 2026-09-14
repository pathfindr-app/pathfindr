# Place sourcing and palette-first release

Deployment: dpl_8ZNmR3M3TSswKdjkAGy5tEZNnJJ3
Stage: /tmp/pathfindr-sources-release-20260909

Reproduced Andaz research failing with a 502 source-confirmation error. Added three reviewed descriptions from Hyatt's official Andaz site, mapped to the existing search coordinates. Reviewed entries work without paid research or database availability.

A separate Four Seasons lookup exposed unusable structured output. Research now retrieves cited evidence first, then formats that evidence in a separate structured request when needed. Retrieved citations remain mandatory. Source matching handles www/tracking variants and citations supplied in facts when the top-level source list is absent. Search can open results; fallback explicitly requests one identifying fact. All provider calls still reserve budget. Requests remain bounded to two attempts; frontend timeout and function duration are 120 seconds. Existing shared cache persists successful lookups. Failed client lookups are retried when reopened.

New personal atlases start with palette selection and an explicit change-anytime message. The selection immediately updates the existing renderer and persists through place creation. Existing completed/in-progress designs retain their progress and can change colors in Your Map.

Validation: 47 tests passed. Browser verified initial palette selection, Rosewood preview persistence, and populated Andaz descriptions. A non-editorial Four Seasons production-candidate lookup returned 200 with facts and sources after previously failing. Candidate public-content and release checks passed. Current 243-file production baseline was verified before staging and alias checked before promotion. Homepage/game and ordering-disabled state preserved; unrelated workspace changes excluded.

Limit: individual internet lookups can still fail; this is not a guarantee of factual completeness or universal source availability. Facts remain editable and sources reviewable. The temporary environment diagnostic file was removed.
