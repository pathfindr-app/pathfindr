# Editable place information and reviewed corrections

Release candidate: https://pathfindralpha-j2wfygfmn-pathfindr-apps-projects.vercel.app
Stage: /tmp/pathfindr-facts-release-20260909

About this place is directly editable, suggestions are explicitly optional, and customers may omit the description. Their edited description is locked during memory assistance, including an intentionally blank description. Edited text no longer carries source links as if the original source verified those edits. Island idea lists use each island's existing sample location catalog; no visits are preselected.

Reviewed summit facts from NPS geology guide and Hookipa facts from Go Hawaii supersede generated caches at their mapped coordinates. Summit sources distinguish summit basin geology from the wider park. Research prompts require exact-site support and prohibit inferred viewpoint claims. An unsupported/unfinished search receives at most one additional attempt against another primary source, subject to existing budgets. Empty/uncertain cached results no longer suppress research. Shared library write errors are logged rather than silently ignored. Existing shared Supabase storage remains in use; direct database credentials were unavailable in this session, so no live row-count claim is made. The live Hookipa endpoint was tested before release and successfully returned AI research; the original screenshot's failure could not be attributed conclusively.

Validation: 37 unit tests passed, covering reviewed overrides, no forced description, one bounded research retry, shared cache reuse and memory fidelity. Browser checked Oahu idea list, editable description, and preservation of custom prose. Protected deployment checked reviewed facts for both corrected places, intentional empty descriptions, storefront/private paths, exact preservation of homepage/game files, and disabled checkout. No local map/editor/edition changes released.

Promoted to www.pathfindr.world. All post-promotion storefront, private-path, exact public asset, disabled-checkout and corrected-fact API checks passed.
