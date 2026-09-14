# Homepage and Hawaiʻi series release — September 9, 2026

Published deployment `dpl_7YeooHYQpNdvC2PMLbK5dTG2Spkr` to https://www.pathfindr.world.
Deployment: https://pathfindralpha-jq5g52ylm-pathfindr-apps-projects.vercel.app

Staged from verified current production `dpl_6sNfixRYMdUvPFY3bMrtWzBmSd2r` (196 public source hashes). Preserved 115 game/static assets byte-for-byte; existing game HTML moved to `/game/index.html` with a root base URL. `/game` serves it. Root OAuth/share/stream links forward to `/game`; auth callback web returns now use `/game`.

Published the homepage gallery, supplied photography, bio, ordered island/edition/palette previews, and latest shared print renderer and sample fixes. The eight Hawaiʻi personal atlas previews each contain ten locations in two five-row columns, with three-line prose spacing. Kept print functions and server code separation.

Validation: 15 relevant automated tests passed. Staged and public `check-prints-release.cjs` passed. Homepage, photography, game and Hawaiʻi routes checked. Live game.js, auth.js and share-ui.js match previous production SHA1 hashes. Live checkout returns 503 as intended. Server and launch paths return 404. Staged preview checks used Vercel CLI protection bypass; production checks were unauthenticated.

Ordering remains disabled. No ad campaign was resumed. No real payment or supplier order was created. Local editor remains running and its drafts were not changed.
