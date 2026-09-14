# Foundational build — September 13, 2026

This snapshot preserves the live Pathfindr game and print shop, the local map
customization/review editor, its saved reviews, and the supporting source files.
Creating it did not deploy anything or change production settings, domains,
databases, payment settings, or GitHub's `main` branch.

## Exact production source

`production/` contains all 420 source files retrieved or hash-matched against
Vercel deployment `dpl_2ML9HpRNwFq9ksX76wKxJRDE3gEG`, which served
`www.pathfindr.world` at capture time. `production-manifest.json` records the
deployment, capture time, file sizes, SHA-1 and SHA-256 hashes.

The deployment includes both the game and shop, public assets, API handlers,
server modules, package metadata and the exact deployment configuration.
Runtime secrets and live database contents are not part of a source deployment
and are not included in this Git snapshot. Existing hosted services are unchanged.

The repository root retains the current development source and map editor.
It can differ from the exact production snapshot. Future releases must start
from the current verified production baseline and follow `AGENTS.md`; do not
deploy the root as a substitute for the combined production site.

Verify the captured production files locally:

```sh
node scripts/verify-foundation.cjs
```

## Map editor and saved reviews

Run `npm ci` if dependencies are missing, then `npm run start:prints`.
Open `http://localhost:4175/prints/review`. Editor code, map data, server helpers,
the artwork manifest, and its required canonical outputs are retained.

The full `output/print-reviews` folder stays in place locally. New reviews are
not automatically applied or marked reconciled by this cleanup. A new save can
correctly block artwork/release checks until its changes are reviewed.

Because this GitHub repository is public, the saved review backup is encrypted
in `editor-reviews.tar.gz.enc`. `editor-reviews-manifest.json` records the exact
files included. On this Mac, the recovery key and an additional local copy are in:

`~/Library/Application Support/Pathfindr/Foundation-2026-09-13/`

Keep the recovery key when moving to another computer. To restore saved reviews
into an empty temporary directory, decrypt with the key and extract the archive:

```sh
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in foundation/editor-reviews.tar.gz.enc -out /tmp/pathfindr-editor-reviews.tar.gz \
  -pass 'file:/absolute/path/to/recovery-key.txt'
mkdir -p /tmp/pathfindr-editor-review-restore
tar -xzf /tmp/pathfindr-editor-reviews.tar.gz -C /tmp/pathfindr-editor-review-restore
```

Compare and copy the restored reviews into `output/print-reviews` without
overwriting newer saves. Credentials and Android signing material were preserved
locally in the same private backup directory and are excluded from GitHub.

## Git history and cleanup

This is a fresh foundation commit, saved to GitHub under the tag
`foundational-build-2026-09-13`. No existing remote branch or tag is rewritten
or deleted. A tag-only push avoids updating any branch connected to production.
The local checkout uses `codex/foundational-build-2026-09-13` with no production
branch upstream. Historical remote branches remain on GitHub.

Old local worktrees, recovery archives and obsolete output files are removed
only after the snapshot is fetched back from GitHub and verified. The main
workspace path stays the same. Bulk exports, dependencies, credentials and new
editor saves are ignored by Git to prevent the old repository bloat recurring.
