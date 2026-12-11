# City inventory — local preparation snapshot, 2026-11-02

This is a populated preparation catalog, **not an approved playable catalog**. No production database migration, deployment, publication, or approval has occurred.

## Scope and observed coverage

Population-based interpretation: 50 populated places per U.S. state, with the largest two in each state assigned first priority; up to 200 places in each of the 50 most populous countries excluding the U.S. Boroughs and known subdivisions are separate children, not extra cities in the ranking.

- 2,500 U.S. city/settlement records across all 50 states; 100 priority records.
- 8,985 international records across 50 countries.
- 2,556 districts/neighborhoods linked by explicit GeoNames parent-child records; NYC's five boroughs explicitly linked to New York City and corroborated by NYC DCP.
- 14,041 total places and 140,410 source-linked geographic facts.
- Fourteen countries have source shortfalls totaling 1,015 places. Missing coverage is reported in the manifest, not replaced by fabricated cities or zero-population records.

GeoNames populated places are not equivalent to legally incorporated municipalities, and its population years are not supplied in this extract. Rankings are deterministic source-snapshot rankings, not a claim of synchronized current census accuracy. Additional Census/national-statistical reconciliation is needed before claiming definitive top-city lists. Neighborhood coverage is incomplete; no nearest-city guessing is used to invent parentage.

The ten facts are a geographic baseline: location, recorded population, time zone, terrain elevation, parent district, and country context. They are **not ten independently curated historical/cultural facts**. Country context is labeled as such. Facts remain marked `source-derived`; editorial enrichment and review remain outstanding.

## Storage and versioning

The existing stack remains Supabase/Postgres for metadata, jobs and reviews; content-addressed JSON for CDN/object-storage map packages. SQLite is an offline working/export copy, not a new production service. Stable `geonames:<id>` identities prevent collisions between same-named places. `legacy_city_id` can explicitly map to existing Supabase UUIDs without rewriting boards or shares.

`inventory.565465976fa384edd75b1637619acfaa041f0562285a79d4f81d3b978cba96d5.json` is the immutable inventory manifest. Each country shard has a full SHA-256 filename, byte count and checksum. Shards contain metadata/facts, not road geometry. They are not loaded by the browser on startup. Old objects must never be overwritten; a changed snapshot gets a new hash.

`supabase/migrations/023_prepared_city_catalog.sql` defines catalog places, append-only map versions, separate review records and preparation jobs. It introduces no public access policies. It has not been applied. A review status must not be inferred from successful validation or changed by an import.

Local artifacts:

- `output/city-catalog-20261102/catalog.sqlite`: populated, indexed SQLite copy.
- `output/city-catalog-20261102/catalog-seed.sql`: reviewable import transaction, not executed.
- `output/city-catalog-20261102/sources/`: original downloaded sources.
- `output/city-catalog-20261102/summary.json`: counts, source hashes and shortfalls.

## Reproduce and extend

```sh
python3 scripts/fetch-city-catalog-sources.py
python3 scripts/build-city-catalog.py
python3 scripts/export-city-catalog-sql.py
node scripts/prepare-city-package.cjs output/city-catalog-20261102/miami.spec.json
node --test tests/prepared-city-catalog.test.cjs
```

The downloader preserves existing snapshots. Use a new output directory for a new source vintage; the build records source hashes. Never replace a source snapshot and pretend its prior manifest still applies.

A package spec contains `placeId`, `shardPath`, `rawPath`, and `[west,south,east,north]` coverage bounds. Optional `boundary`/`coastline` entries contain a local `path` and original `url`; NYC boundary entries also specify `featureName`. Coastline input must be actual water polygons, not coast linework or the complement of a single city's polygon. A playable reference-point area is explicitly not a complete city/district boundary.

`fetch-city-source.py SPEC` can obtain one bounded offline OSM extract; it is not a bulk-ingestion strategy. For this catalog's scale, acquire regional OSM extracts and cut preparation areas offline, with source timestamps and ODbL provenance. Avoid thousands of queries to community Overpass servers.

## Review and runtime contract

The first immutable Miami conversion is a **prepared draft**. It measures road connectivity and validates references, coordinates, sourced names, polygon closure and ten facts. These checks do not validate all road semantics, coastal correctness, or label composition. Miami still needs a sourced administrative boundary and the full visual/evidence gate. NYC borough boundary geometry has been downloaded; Manhattan road/scenery acquisition encountered network failures.

`engine/prepared-maps.js` accepts an exact manifest descriptor, place ID and package hash. It verifies same-origin paths, byte lengths, SHA-256, exact version and approved status before registering a package. It never falls back to live sources. Packaged roads/scenery/facts likewise fail closed when a package is missing. Unversioned random-city and local exploration paths still use existing live services; this work does not claim those modes are converted.

A production selector must only admit approved packages and load one before starting a city. That rollout is intentionally not wired to this unreviewed inventory. Historical shares remain on their existing snapshot behavior. New versioned packages are not automatically usable by a fresh shared URL until challenge-to-manifest resolution is integrated.

Before promotion: obtain missing geometry, resolve source shortfalls and rankings, curate facts, complete the project's road/coastline/boundary/name and desktop/phone artwork gates, register owner-reviewed exact versions, then verify zero Overpass traffic across all promoted entry paths. Publish only with an explicit owner publication request.

Sources: [GeoNames export and license](https://download.geonames.org/export/dump/readme.txt), [GeoNames country data](https://download.geonames.org/export/dump/countryInfo.txt), [NYC DCP borough boundaries](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne), existing `data/cities/miami-source.json` and `miami-coastal-water.json`.
