# QA Tier 1 — Prompt & Delivery Audit (Rev 3 Launch Readiness + Anti-Scrape 3-Slide Social Packs)

**Auditor:** QA Tier 1 — Prompt & Delivery Auditor (independent direct file, code, live-URL & pixel inspection)  
**Audit Timestamp:** `2026-12-11 19:43:34 HST`  
**Scope:**
- **(A)** Pathfindr Meta Ads Campaign `120251766405630718` Rev 3 Launch Readiness (`creatives/`, `screenshots/15..22b`, `03-ad-copy-and-creatives.md`, `04-meta-draft-and-ops-log.md`)
- **(B)** Pathfindr Anti-Scrape 3-Slide Social Showcase Packs (`social-packs/`, `render_social_packs.swift`, `CAPTIONS.md`, `MAP_REVIEW_CHECKLIST.md`, `qa-proofs/`)

---

## Executive Verdicts

| Workstream | Tier 1 Verdict | Summary |
|---|---|---|
| **(A1) Meta Ads Rev 3 Creatives (`creatives/` + `390w` proofs)** | **PASS** *(minor doc/checklist notes)* | All 6 audited flagship/carousel creatives + `390w` mobile proofs pass pixel inspection cleanly (Maui 1942 front & center, all 7 Maui editions intact, all 4 islands accurate, Haleakalā strictly unframed, crisp `EBGaramond` + diacritics, legible `SHIPS UNFRAMED` at 390w). |
| **(A2) Meta Ads Rev 3 Live Draft (`120251766405630718`)** | **FAIL — DO NOT PUBLISH** | **3 P0 Launch Blockers:** (1) Account Spending Limit warning banner is STILL ACTIVE (`$2.86` headroom left; limit must be raised to `>=$450` or removed, not `$275`, plus alert `2/2` uninspected), (2) Both Ad Sets' Start Date `Dec 11, 2026 07:45 PM HST` expires in `<90 seconds` from audit time and will reject Publish unless bumped, (3) Ad 2D Description (`zero stray text`), ALL 7 Destination URLs/UTMs, Carousel card URLs, `Related media: 0`, and `Browser add-ons: Call OFF` are scrolled off-screen and **completely unverified** in screenshots `17`–`21`. |
| **(B) Anti-Scrape 3-Slide Social Showcase Packs (`social-packs/`)** | **FAIL — DO NOT POST** | **4 Real Blockers:** (1) Slide 2 macro crops have **severely clipped legend/title/feature fragments** on `01-maui-1942-geology`, `02-hawaii-1945-geology`, and `03-oahu-1938-geology` (Diamond Head literally sliced off!), (2) **Pixel-rendered EN DASHES (`1954–1957`)** baked into 4 JPEGs (`05/01`, `05/02`, `06/01`, `07/01`), (3) **False fulfillment shipping claim** in `CAPTIONS.md` (`L17`, `L38`, etc.) promising Free 3-Day Express on framed prints when `commerce.cjs:L70-77` ships framed prints `Standard`, plus `CAPTIONS.md:L166` promises `Honolua Bay` which is absent from `10/02`, (4) `social-packs/MAP_REVIEW_CHECKLIST.md` fails `ARTWORK_PRESENTATION_GATE.md` §2 & §3 (missing 15 `390w` proofs for editions `05,06,07,09,10`, zero SHA-256 hashes, no explicit gate decision, wrong `y` crop coord logged). |

---

## PART A — Meta Ads Campaign `120251766405630718` Rev 3 Launch Readiness

### A1. Rev 3 Creatives (`prints/campaigns/christmas-relief-2026/creatives/`) — **PASS**

Direct pixel inspection completed via `read_file` on all 6 required full-res creatives AND all 6 corresponding `390w` mobile proofs (plus `04`, `07`, `carousel-08`, `carousel-09`, `reference-comparison.jpg`) and cross-checked against [`render_creatives.swift`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/qa-proofs/render_creatives.swift):

| Asset (+ `390w` Proof) | Dims & SHA-256 (16) | Direct Pixel Inspection Result | Status |
|---|---|---|---|
| `01-flagship-maui-relief-collection-1080x1350.jpg` + `qa-proofs/01-flagship-4x5_390w.jpg` | `1080×1350` (`859d34a02fe075de`) / `390×488` | Maui 1942 hero front & center; all 6 companion Maui editions present (7 total: Archival, Orange Sunshine, Rosewood, South Maui, Haleakalā, West Maui). Haleakalā is **100% unframed paper sheet** (zero wood frame). Authentic `EBGaramond` Regular & Italic (`&` swash). `SHIPS UNFRAMED (FRAMES SHOWN FOR DISPLAY) · DESIGNED IN MAUI, HAWAIʻI` crisp & legible at 390w with proper ʻokina. Zero clipped glyphs; max aspect delta `0.39%`. | **PASS** |
| `03-flagship-maui-relief-room-1080x1350.jpg` + `qa-proofs/03-flagship-room-4x5_390w.jpg` | `1080×1350` (`52b43f9309ff07e5`) / `390×488` | Maui 1942 `36×24` framed hero above coastal sofa + 6 companion Maui editions on bottom shelf (`Archival`, `Sunshine`, `Rosewood`, `Haleakalā` **100% unframed**, `South Maui`, `West Maui`). Crisp `EBGaramond`, zero clipped glyphs, `SHIPS UNFRAMED` legible at 390w; max aspect delta `0.29%`. | **PASS** |
| `05-hawaiian-islands-relief-collection-1080x1350.jpg` + `qa-proofs/05-all-islands-4x5_390w.jpg` | `1080×1350` (`80f1f0f2b70f621c`) / `390×488` | Shows all 4 islands accurately: `Maui · 1942 Geologic Survey (36×24 in)` front & center, `Oʻahu · 1938 Geologic Survey (36×24 in)`, `Kauaʻi · 1912 Topographic Survey (36×24 in)`, `Hawaiʻi Island · 1945 Geologic Survey (24×36 in)`. Diacritics crisp; `SHIPS UNFRAMED` legible at 390w; max aspect delta `0.46%`. *(Minor visual watch: `Oʻahu` caption baseline `y=912` sits ~14 px above `Kauaʻi` frame top `y=932` — snug, no touch at 390w.)* | **PASS** |
| `carousel-00-maui-1942-geology-1080x1080.jpg` + `qa-proofs/carousel-00_390w.jpg` | `1080×1080` (`51d88ad08319bca8`) / `390×390` | Clean 3:2 framed Maui 1942 plate, `EBGaramond`, `SHIPS UNFRAMED · FRAME SHOWN FOR DISPLAY` legible at 390w, zero clipping. | **PASS** |
| `carousel-04-haleakala-geology-1080x1080.jpg` + `qa-proofs/carousel-04_390w.jpg` | `1080×1080` (`68930e4228b094c6`) / `390×390` | **100% unframed archival paper sheet** with drop shadow, zero wood frame; crisp `HALEAKALĀ` kahakō; `SHIPS UNFRAMED · ARCHIVAL PAPER PRINT ONLY` legible at 390w. | **PASS** |
| `carousel-07-hawaii-1945-geology-1080x1080.jpg` + `qa-proofs/carousel-07_390w.jpg` | `1080×1080` (`5bc492aba5e16838`) / `390×390` | Clean 2:3 portrait Big Island 1945 plate, crisp `EBGaramond`, `SHIPS UNFRAMED · FRAME SHOWN FOR DISPLAY` legible at 390w, zero clipping. | **PASS** |

**Minor Notes on `creatives/` (Non-Blocking for Launch):**
- Unused square creative `02-flagship-maui-relief-collection-1080x1080.jpg` (`render_creatives.swift:L330-332`): the 3 stacked small `226×148` (`b=6.0`) frames have inner aspect `1.5735` vs `1.5000` artwork (`4.90%` horizontal letterbox padding inside `paperBg`). Not uploaded to Meta.
- [`creatives/MAP_REVIEW_CHECKLIST.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/creatives/MAP_REVIEW_CHECKLIST.md) omits recorded SHA-256 hashes inside the checklist file itself (hashes are only in `03-ad-copy-and-creatives.md`) and omits map-to-text bounding box ratios (`ARTWORK_PRESENTATION_GATE.md` §3).

---

### A2. Meta Ads Rev 3 Live Draft Screenshots (`15`–`22b`) & Ops Audit — **FAIL (3 P0 LAUNCH BLOCKERS)**

Inspected all 13 required screenshots (`15`, `15c`, `16`, `16c`, `17`, `18`, `19`, `19b`, `19c`, `20`, `21`, `22`, `22b`, plus `15b`, `16b`), [`03-ad-copy-and-creatives.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/03-ad-copy-and-creatives.md), and [`04-meta-draft-and-ops-log.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/04-meta-draft-and-ops-log.md).

#### P0 LAUNCH BLOCKERS (MUST FIX / VERIFY BEFORE CLICKING `Review and publish (10)`)

1. **[P0 BLOCKER · FAIL] Active Meta Account Spending Limit Banner (`$2.86` Left) + Uninspected Alert `2/2` + Under-Sized Cap Recommendation**
   - **Evidence:** Both [`22-rev3-final-ads-and-campaign-summary.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/22-rev3-final-ads-and-campaign-summary.png) and [`22b-rev3-campaign-table-status.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/22b-rev3-campaign-table-status.png) still display the live grey banner at the top of Ads Manager:
     > *"Your ads will stop running soon — You've almost reached your ad account spend limit for 'Pathfindr Maps'. To keep your ads running, increase or..."* `[View your account]` `1/2`
   - **Why it blocks launch:** Per [`04-meta-draft-and-ops-log.md:L51, L223`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/04-meta-draft-and-ops-log.md#L51), the Account Spending Limit is `$100.00` (`$97.14` spent = **`$2.86` remaining**). Publishing without live verification on Billing & Payments will halt delivery after `$2.86`.
   - **Math bug in Ops Log:** `04-meta-draft-and-ops-log.md:L51, L177` still tells the owner to raise the limit to `$275.00` (from the old `$160` lifetime plan). At the new **`$65.00/day` Daily Budget** (`$45/day` Mainland Dec 11–16 + `$20/day` Hawaiʻi Dec 11–15 ≈ up to `$300–$325` campaign spend), `$97.14 + $325 = $422.14`. Raising to `$275.00` would STILL prematurely cut off the campaign mid-run! Raise Account Spending Limit to **`>=$450.00`** (or remove/reset it) live on Meta Billing & Payments AND inspect alert **`2/2`** before publishing.

2. **[P0 BLOCKER · FAIL] Start Date `Dec 11, 2026 · 07:45 PM HST` Expiring Imminently in BOTH Ad Sets (`15c` & `16c`)**
   - **Evidence:** [`15c-rev3-adset1-daily45.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/15c-rev3-adset1-daily45.png) and [`16c-rev3-adset2-daily20.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/16c-rev3-adset2-daily20.png) both show `Start date: Dec 11, 2026 | 07:45 PM HST`.
   - **Why it blocks launch:** Wall-clock HST time at completion of this Tier 1 audit is **`2026-12-11 19:43:34 HST`** (86 seconds before `07:45 PM HST`). By the time Tier 2/Tier 3 QA conclude and publishing runs, `07:45 PM HST` will be **in the past**, causing Meta Ads Manager to throw an expired start-time validation error on publish. Both Ad Sets MUST have their Start Time bumped to `Now + 15 min` (or immediate start) right before publishing.

3. **[P0 BLOCKER · FAIL] Unverified Off-Screen Fields in ALL 7 Rev 3 Ad Screenshots (`17`–`21`) — Including Ad 2D Description, ALL 7 Destination URLs/UTMs, Carousel Card URLs, `Related media: 0`, and `Browser add-ons`**
   - **Evidence:**
     - In [`21-rev3-ad2d-hi-all-islands.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/21-rev3-ad2d-hi-all-islands.png), the editor viewport cuts off immediately after `Headline: 4 Hawaiian Islands · 3D Historic Maps`. The **Description** input (where [`04-meta-draft-and-ops-log.md:L285`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/04-meta-draft-and-ops-log.md#L285) claims `"verified clean, zero stray text"`) is **NOT VISIBLE AT ALL**.
     - Likewise, [`17-rev3-ad1a-maui1942-hero.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/17-rev3-ad1a-maui1942-hero.png), [`19-rev3-ad1c-maui1942-room.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19-rev3-ad1c-maui1942-room.png), [`19b-rev3-ad2a-hi-maui1942-hero.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19b-rev3-ad2a-hi-maui1942-hero.png), [`19c-rev3-ad2c-hi-maui1942-room.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/19c-rev3-ad2c-hi-maui1942-room.png), and [`20-rev3-ad1d-all-islands.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/20-rev3-ad1d-all-islands.png) ALL cut off right below `Headline`. Not ONE Rev 3 screenshot displays the **Description**, **Website URL / UTM query string**, **`Related media: 0 of 2 selected`**, or **`Browser add-ons: Call OFF`** (especially critical on brand-new Ads 1D and 2D, and critical because `03-ad-copy-and-creatives.md:L138` still contains the broken hash-before-query URL `.../prints/#historic-surveys-block?utm_source=...`!).
     - In [`18-rev3-ad1b-7card-carousel.png`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/screenshots/18-rev3-ad1b-7card-carousel.png), all 7 carousel cards are collapsed — none of the 7 card URLs, the `See more URL`, or the Primary Text body (`808-250-7337`) are shown.
   - **Action required:** Before publishing, capture scrolled screenshots (or live DOM dump) proving exact Description (especially Ad 2D), exact Destination URLs (with query params BEFORE `#historic-surveys-block` on 1D/2D and `edition=maui-1942-geology` on 1A/1C/2A/2C/1B-Card1), `Related media: 0`, and `Browser add-ons: Call OFF` across all 7 Rev 3 ads. *(Note: Tier 1 independently verified live `https://www.pathfindr.world/prints/` DOES contain `id="historic-surveys-block"` — PASS on destination anchor existence.)*

#### Requirement-by-Requirement Verification Table (Meta Draft)

| Requirement | Evidence Inspected | Status |
|---|---|---|
| Daily Budget `$45/day` Mainland + `$20/day` HI = `$65/day` (under `$65.17/day` DSL), Budget Sharing OFF, CBO OFF | `15c` (`$45.00 USD`, max daily `$78.75`, weekly `$315.00`, `[Apply now]` unapplied, `Advantage+ campaign budget is off`), `16c` (`$20.00 USD`, max daily `$35.00`, weekly `$140.00`, `[Apply now]` unapplied, CBO off) | **PASS** |
| Start Date Dec 11, 2026 imminent (flag if `07:45 PM HST` expires) | `15c`, `16c` (`Dec 11, 2026 · 07:45 PM HST`) vs live clock `19:43:34 HST` (<90s left) | **FAIL (P0)** |
| End Dates Dec 16 6:00 PM HST (Mainland) & Dec 15 11:59 PM HST (HI) | `15c` (`December 16, 2026, 6:00 PM HST`), `16c` (`December 15, 2026, 11:59 PM HST`) | **PASS** |
| Locations (US excl. HI / HI only) | `15` (`Inclusion: United States`, `Exclusion: United States: Hawaii`), `16` (`Inclusion: United States: Hawaii`) | **PASS** |
| `Maui Photo Guests \| 495 \| Dec 2026` ACTUALLY ATTACHED in BOTH Ad Sets | `15` & `16` (`Include these custom audiences -> Customer List -> Maui Photo Guests \| 495 \| Dec 2026`) | **PASS** |
| Exactly 7 ads total (4 Mainland + 3 HI), `Review and publish (10)`, zero duplicates, zero `Verifying your edits...` | Left nav in `15c`/`16c`/`19c`/`20`/`21` (3 HI + 4 Mainland = 7 distinct ads); `22` (`Results from 7 ads`, `Review and publish (10)`); `All edits saved` across `15`–`21` | **PASS** |
| Zero stray text in Ad 2D Description & exact URLs/UTMs across all 7 ads | `17`–`21` all cut off below Headline; Ad 2D Description & ALL 7 URLs off-screen | **FAIL (P0 · UNVERIFIED)** |
| Campaign still OFF / `In draft` (not prematurely published) | `22b` (`Off` toggle, `In draft`, `$0` live spend, all 3 old campaigns `Off`) | **PASS** |
| Copy guardrails (zero em/en dashes, zero if-then, zero fake guarantees, `808-250-7337` present) | Audited `03-ad-copy-and-creatives.md` ad blocks + screenshots `17`–`21`: zero em/en dashes, zero if-then, zero guarantees; `808-250-7337` visible in `17, 19, 19b, 19c, 20, 21` (and in `03:L98` for 1B) | **PASS** *(minor diacritic watch below)* |
| Spend-limit warning banner cleared on Billing page before publish | `22` & `22b` show active `Your ads will stop running soon` banner (`1/2`) | **FAIL (P0)** |

#### Watch-Items & Documentation Defects (Part A)

- **[WATCH] Advantage+ Creative `Review defaults 4 / 5 / 6` & Carousel `Single media` preview:** Screenshots `17, 19b, 19c, 20, 21` show `Review defaults 4`, `19` shows `Review defaults 5`, and `18` shows `Review defaults 6` plus a `Single media` preview badge next to the 7-card carousel. Verify Meta is not auto-enabling unwanted Advantage+ creative enhancements (e.g., music, text swaps, or cropping) on publish.
- **[WATCH] 9:16 Stories & 1:1 Creatives Not Uploaded:** `03-ad-copy-and-creatives.md:L77, L109, L125, L146, L162, L176` specify custom safe-zone 9:16 (`04`, `07`) and 1:1 (`02`, `06`) assets, yet `04-meta-draft-and-ops-log.md:L236` confirms only 5 Rev 3 assets were uploaded. Stories/Reels will receive letterboxed/cropped 4:5 instead of the rendered 9:16 safe-zone creatives.
- **[MINOR · DIACRITICS] Inconsistent `Hawaiʻi` / `Hawaii` in Ads 2A & 2D:** Visible in `19b` (`03:L148`) and `21` (`03:L178`): `"straight to Hawaiʻi and zero Hawaii shipping surcharges"` drops the ʻokina on the second mention in the same sentence.
- **[DOC DEFECT · HALLUCINATION] Wrong Survey Years in `04-meta-draft-and-ops-log.md:L264`:** Logs `rev3-05-all-islands-4x5.jpg` as `(Maui 1942, Oʻahu 1938, Kauaʻi 1960, Hawaiʻi Island 1996)` — **FALSE**. Actual creative pixels (`05-hawaiian-islands-relief-collection-1080x1350.jpg`) and ad copy are **`Kauaʻi 1912`** and **`Hawaiʻi Island 1945`**.
- **[DOC DEFECT · SLOPPY LOGGING] Mismatched Carousel Headlines & Stale Rev 2 Sections:**
  - `04-meta-draft-and-ops-log.md:L248-253` logs different Carousel card titles (`Maui Relief · Orange Sunshine`, `Haleakalā Crater 3D Geology`) than what is actually live in screenshot `18` (`Maui · Orange Sunshine (36x24)`, `Haleakalā Crater 1978 Geology`).
  - `04-meta-draft-and-ops-log.md:L6`, §3, and §5 still state stale Rev 2 counts (`Review and publish (8)`, 5 ads, `$112/$48` Lifetime, `$275` limit).
  - `03-ad-copy-and-creatives.md:L74, L143` still print `$112` Lifetime / `$48` Lifetime; `L135` leaves scratch editing notes (`-> trim to 29`); `L138` still prints the broken `#historic-surveys-block?utm_source=...` URL before the `L139` footnote.

---

## PART B — Anti-Scrape 3-Slide Social Showcase Packs (`prints/campaigns/christmas-relief-2026/social-packs/`) — **FAIL (4 BLOCKERS)**

Verified directory inventory (all 10 edition folders, `30` JPEGs, all `1080×1350`), inspected [`render_social_packs.swift`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift), [`CAPTIONS.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/CAPTIONS.md), [`MAP_REVIEW_CHECKLIST.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/MAP_REVIEW_CHECKLIST.md), [`prints/server/commerce.cjs`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L70-L77), and directly inspected pixels of Slides 1, 2, 3 for `01-maui-1942-geology`, `02-hawaii-1945-geology`, `08-haleakala-geology`, `10-west-maui-geology`, PLUS `qa-proofs/antiscrape-zoom-proof.jpg`, `qa-proofs/maui-1942-geology-03_390w.jpg`, AND sibling slides `03/02`, `04/02`, `05/01`, `05/02`, `06/02`, `07/02`, `09/02`.

### Concrete Failures (Blockers to Fix Before Posting)

1. **[BLOCKER #1 · FAIL] Slide 2 Clipped Labels, Legend Blocks & Sliced Features on `01`, `02`, `03` (plus Tight Edge-Kissing Labels on `09` & Minor Edge Clips on `04`)**
   - **`01-maui-1942-geology/02-macro-detail.jpg` (FAIL):** Uses `prints/assets/studio/maui-1942-detail-maalaea.jpg` verbatim ([`render_social_packs.swift:L327`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L327)). Along the entire bottom-left edge (`x≈62..200, y≈580..917`), the map's geologic legend is **severely chopped off mid-word and mid-sentence**: visible fragments read `ON` / `CKS`, `ts`, `es`, `osits`, `he perennial streams...`, `s cream-colored dunes...`, `ply weathered, poorly sorted...`. Bottom-right also chops `WAIOHULI-KEOKEA GRAZING LOTS`, `K A O N ... P`, and `Gul...`.
   - **`02-hawaii-1945-geology/02-macro-detail.jpg` (FAIL):** Uses `prints/assets/studio/hawaii-1945-detail-kilauea.jpg` verbatim ([`render_social_packs.swift:L341`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L341)). Along the entire bottom edge (`y≈770..917`), the **`EXPLANATION / SEDIMENTARY ROCKS / IGNEOUS ROCKS` legend block and the raised 3D `HUALALAI`, `MAUNA LOA`, and `KILAUEA` rock-unit swatches are sliced directly in half horizontally**, and `Glacial terminal moraine on M` is chopped off mid-word at the right border. Top-left also slices `OLCANO`.
   - **`03-oahu-1938-geology/02-macro-detail.jpg` (FAIL):** Uses `prints/assets/studio/oahu-1938-detail-koolau.jpg` verbatim ([`render_social_packs.swift:L355`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L355)). Bottom-left clips `SEE INSERT IN` (truncated callout), AND **Diamond Head crater — explicitly featured in the slide title (`Koʻolau Pali & Diamond Head`) and caption (`and Diamond Head crater`) — is sliced right in half by the bottom crop edge!**
   - **`04-kauai-1912-topo/02-macro-detail.jpg` (MINOR):** Slices the `C` of `PACIFIC OCEAN` at the top border and clips the left edge of the red `HAWAII` locator inset box at top-left.
   - **`09-south-maui-geology/02-macro-detail.jpg` (MINOR):** Bottom-left `Oneloa` touches the bottom border hairline (`y=917`) and `Puʻu Ōlaʻi` sits ~2 px from the left border.
   - **Verified CLEAN Slide 2 Crops (PASS):** `08-haleakala-geology/02-macro-detail.jpg` (`Hōlua Cabin`, `Kapalaoa Cabin`, `Palikū Cabin` cleanly framed, zero clipped labels/legend), `10-west-maui-geology/02-macro-detail.jpg` (`Kapalua` through `Hanakaʻōʻō`, all 11 coastal labels clean, zero clipped title/legend fragments!), `05/02`, `06/02`, `07/02`. *(Note: `05`–`10` Slide 2 crops upscale web-res previews `1.14×–1.41×` to `956×717` rather than using 300-DPI masters; visibly softer than `01`–`04`.)*

2. **[BLOCKER #2 · FAIL] Pixel-Rendered EN DASHES (`–`) Baked Directly Into 4 Finished Social Pack JPEGs (`05`, `06`, `07`)**
   - [`render_social_packs.swift:L380, L386, L394, L408`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L380-L408) embed literal Unicode EN DASHES (`\u2013`) in `"1954–1957"`, rendered into the pixels of:
     1. `05-maui-relief-archival/01-product-room.jpg` *(confirmed directly in pixels via `read_file`)*
     2. `05-maui-relief-archival/02-macro-detail.jpg` *(confirmed directly in pixels via `read_file`)*
     3. `06-maui-relief-orange-sunshine/01-product-room.jpg`
     4. `07-maui-relief-rosewood/01-product-room.jpg`
   - **Fix:** Replace `1954–1957` with `1954 to 1957` (or `1954-1957`) in `render_social_packs.swift` and re-render.

3. **[BLOCKER #3 · FAIL] Factual Shipping Misrepresentation & Wrong Feature Name in [`social-packs/CAPTIONS.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/CAPTIONS.md)**
   - **False Free 3-Day Express Claim for Framed Prints (`CAPTIONS.md:L17, L38`, plus ambiguous `L29, L57, L65, L74, L82`):**
     - [`prints/server/commerce.cjs:L70-L77`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/server/commerce.cjs#L70-L77) restricts `'Express'` strictly to `country === 'US' && format === 'print'` (**unframed prints only**). Framed orders (`format === 'framed'`) ship **`'Standard'`**.
     - Yet `CAPTIONS.md:L17` (`01 · Maui 1942`) explicitly writes: `"(unframed or framed), with free 3-Day Express shipping across the US."` and `L38` (`02 · Big Island 1945`) writes: `"(unframed or framed) with free 3-Day Express US shipping."` (`L29, L57, L65, L74, L82` also omit `"on US unframed prints"` while accompanying slides advertise `"SHIPS UNFRAMED OR FRAMED"`). This directly contradicts live fulfillment logic.
   - **False Feature Named in West Maui Caption (`CAPTIONS.md:L166`):**
     - `CAPTIONS.md:L166` states: `"Swipe for a close-up of Kapalua, Honolua Bay, and the West Maui ridges"`, but pixel inspection of `10-west-maui-geology/02-macro-detail.jpg` confirms **`Honolua Bay` is cropped out** (topmost label is `Kapalua`, running south to `Hanakaʻōʻō`). Update caption to match actual crop (`Kapalua, Kāʻanapali, and the West Maui valleys`).
   - **Copy Style Guardrails (`CAPTIONS.md`):** **PASS** — zero em dashes, zero en dashes, zero if-then statements, zero guarantees across all 10 captions & X posts; all 10 X posts fit `<= 280` t.co chars (`177–266` t.co chars; note `01` raw=310 / `03` raw=288 rely on X's 23-char URL shortening).

4. **[BLOCKER #4 · FAIL] [`social-packs/MAP_REVIEW_CHECKLIST.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/MAP_REVIEW_CHECKLIST.md) Fails [`prints/ARTWORK_PRESENTATION_GATE.md`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/ARTWORK_PRESENTATION_GATE.md) §2 & §3**
   - **Missing 15 of 30 Mobile `390w` Proofs:** [`render_social_packs.swift:L548, L604, L675`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L548) only emit `390w` proofs for `idx < 4 || p.id == "haleakala-geology"` (5 editions). Editions `05`, `06`, `07`, `09`, and `10` have **zero** `390w` proofs (`ARTWORK_PRESENTATION_GATE.md` §2 & §3 require phone proof paths for every proposed piece).
   - **Missing Final File Hashes (`ARTWORK_PRESENTATION_GATE.md §3`):** Zero SHA-256 hashes recorded for any of the 30 slides.
   - **Missing Required Binary Gate Decision (`ARTWORK_PRESENTATION_GATE.md §3`):** Must explicitly state `PASS for owner review` or `REJECTED — do not present`; `L45` only says `"Pending final 3-Tier Adversarial QA verification..."`.
   - **False Crop Coordinate Logged (`MAP_REVIEW_CHECKLIST.md:L39`):** Claims `10-west-maui-geology` uses `x: 205, y: 390, w: 840, h: 630`, whereas [`render_social_packs.swift:L454`](file:///Users/bradleyarakaki/Desktop/Pathfindr/prints/campaigns/christmas-relief-2026/social-packs/render_social_packs.swift#L454) actually uses `y: 372`.
   - **Stale Code Comments (`render_social_packs.swift:L222, L609`):** Comments still state `~380px` while `L628` passes `maxLongEdge: 520, blurRadius: 0.30`.

### Verified PASS Items (Part B)

| Requirement | Evidence Inspected | Status |
|---|---|---|
| All 10 edition folders exist, 3 slides each = 30 JPEGs, all `1080×1350` | Python + `sips` full walk (`30` slide JPGs, `0` dimension mismatches) | **PASS** |
| Slide 1 clean room/gallery render; Haleakalā strictly unframed across all 3 slides | Pixel inspection of `01/01`, `02/01`, `08/01`, `08/03`, `10/01` (Haleakalā uses warm plaster gallery sheet on Slide 1, travertine unframed sheet on Slide 3, `SHIPS UNFRAMED ONLY`, `ARCHIVAL FINE ART MATTE` on Slide 2) | **PASS** *(except EN dash on `05/01`, `06/01`, `07/01`)* |
| Slide 3 smooth, non-pixelated anti-scrape overview unrecoverable on zoom/upres | Pixel inspection of `01/03`, `02/03`, `08/03`, `10/03`, `qa-proofs/antiscrape-zoom-proof.jpg`, `qa-proofs/maui-1942-geology-03_390w.jpg`: velvety optical rolloff, zero blocky pixelation at 1080w & 390w, micro-text/contours 100% unreadable at 1:1 zoom | **PASS** |
| `CAPTIONS.md` zero em/en dashes, zero if-then statements | Automated regex + full line read of `CAPTIONS.md` | **PASS** *(fails factual shipping & Honolua Bay checks above)* |

---

## Summary Checklist of Required Fixes Before Launch / Posting

### To Clear Meta Ads Campaign `120251766405630718` for Live Publish:
1. **Billing (P0):** Live-verify Meta Billing & Payments (`act=4559503117619899`), raise Account Spending Limit to **`>=$450.00`** (or remove/reset it) so the `Your ads will stop running soon` banner clears, and inspect alert `2/2`.
2. **Schedule (P0):** Bump BOTH Ad Sets' Start Time from expired `Dec 11, 2026 · 07:45 PM HST` to `Now + 15 min` (or start immediately).
3. **Ad Field Verification (P0):** Verify & screenshot the scrolled-down **Description** (especially Ad 2D), **Destination URLs / UTMs** (all 7 ads + all 7 Carousel card URLs + See More URL, confirming `?utm_...#historic-surveys-block` order on 1D/2D), **`Related media: 0`**, and **`Browser add-ons: Call OFF`**, plus verify `Review defaults` Advantage+ Creative toggles aren't altering creative.
4. **Optional Hygiene:** Fix `Hawaii` -> `Hawaiʻi` in Ads 2A & 2D; correct hallucinated years (`Kauaʻi 1960, Hawaiʻi Island 1996` -> `1912 / 1945`) and stale Rev 2 metadata in `04-meta-draft-and-ops-log.md` and `03-ad-copy-and-creatives.md`.

### To Clear Anti-Scrape 3-Slide Social Packs for Public Posting:
1. **Re-crop Slide 2 on `01`, `02`, `03` (and nudge `09`):** Eliminate chopped legend paragraphs (`01`), sliced `EXPLANATION` legend & swatches (`02`), and sliced `Diamond Head` + `SEE INSERT IN` (`03`); give `Oneloa` / `Puʻu Ōlaʻi` margin clearance on `09`.
2. **Remove Pixel-Rendered EN Dashes:** Change `1954–1957` to `1954 to 1957` (or `1954-1957`) at `render_social_packs.swift:L380, L386, L394, L408` and re-render `05`, `06`, `07`.
3. **Fix `CAPTIONS.md` Factual Claims:** Restrict `"free 3-Day Express shipping"` wording strictly to **US unframed prints** (matching `commerce.cjs:L70-77`), and replace `"Honolua Bay"` in `L166` with `"Kāʻanapali"`.
4. **Complete `ARTWORK_PRESENTATION_GATE.md` Evidence:** Generate `390w` proofs for all remaining 5 editions (`05, 06, 07, 09, 10`), record SHA-256 hashes, fix `L39` crop coordinate (`y: 372`), and record an explicit gate verdict in `social-packs/MAP_REVIEW_CHECKLIST.md`.


---

## PART B — Rev 7 Re-Audit Addendum (Supersedes Rev 3 Part B FAIL; Clears QA Tier 3 Defect `T3-5`)

**Auditor:** QA Tier 1 & Tier 2 Fast-Track Re-Auditor (independent direct code, SHA-256, `sips`, `CAPTIONS.md`, and pixel inspection)  
**Audit Date:** `2026-12-12 UTC`  
**Updated Part B Verdict:** **PASS — CLEARED FOR QA TIER 3 FINAL SIGN-OFF** *(supersedes the stale Rev 3 30-slide Part B FAIL above; Part A Meta Ads draft verdict remains unchanged and is tracked separately).*

### Resolution of All Rev 3 Tier 1 Part B Blockers + Tier 3 Defects (`T3-1` through `T3-5`)

| Defect / Requirement | Rev 7 Direct Independent Verification | Status |
|---|---|---|
| **Rev 3 Blocker #1 & Tier 3 `T3-1`–`T3-3` (Detail crop edge clipping)** | Inspected full `1080×1350` renders, `390w` proofs, and 1:1 `sips` edge-strip zooms across all 4 edges of the 3 re-cropped slides plus all sibling detail slides (`01/02`, `01/03`, `02/02`, `02/03`, `03/02`, `03/03`, `04/02`, `04/03`, `05/02`, `06/02`, `07/02`, `08/02`, `09/02`, `10/02`, `carousel-00b`, `carousel-00c`):<br>- `02/02` (`x: 3232, y: 3910, w: 3888, h: 2916`, SHA `b85d131bf385040a`): `CAPE KUMUKAHI (EAST CAPE)`, `Kapoho`, right outer neatline, `Wainaku Mill`, `HILO BAY`, `HUMUULA SADDLE`, and south coast points (`Apua Pt.`, `Kaena Pt.`) are completely unclipped.<br>- `03/02` (`x: 6200, y: 4118, w: 2852, h: 2139`, SHA `cbd8d9e168277bde`): `KAIWI CHANNEL` (full `L` + ~18–20 px right margin), `MAKAPUU HEAD`, `Waikiki`, `DIAMOND HEAD`, `MAUNALUA BAY`, and `KOKO HEAD` are completely unclipped.<br>- `03/03` (`x: 1010, y: 346, w: 2808, h: 2106`, SHA `bbf419a7cb674ed2`): `KAIEIEWAHO CHANNEL` (full `K` + heavy double left neatline), `KAENA PT`, raised 1938 Honolulu plinth & 3D drop shadow, and North Shore coast (`Waimea Bay` to `Waialua Bay`) are completely unclipped.<br>- `01/03` & `carousel-00c` (`x: 6750, y: 0, w: 3040, h: 2212`): `BULLETIN 7 PLATE 1`, full `INSERT B` 3D shadow, `C'`/`D'`, `By G. A. Macdonald, 1939-40`, `FEET 600/400/200/0`, `12000 FEET` all 100% intact with zero `D-D'` bleed.<br>- `04/03` (`x: 7020, y: 4860, w: 2640, h: 1980`): `KAIEIE WAHO CHANNEL` (full `L`), `WIRELESS STATION`, and all 25 beveled 3D legend tiles + footnotes intact.<br>- `02/03`, `04/02`, `05/02`–`10/02`, `carousel-00b`: all verified clean (`08/01`–`08/03` strictly unframed Fine Art Matte; `09/02` `Puʻu Ōlaʻi`/`Oneloa` clear; `10/02` all 11 coastal labels `Kapalua`–`Hanakaʻōʻō` clear). | **PASS** |
| **Rev 3 Blocker #2 (Pixel-rendered EN dashes)** | Automated scan of `render_social_packs.swift`: **0** U+2014 em dashes, **0** U+2013 en dashes. Direct pixel inspection of `05/01` and `05/02` confirms `1954 to 1957` rendered cleanly in `EBGaramond`. | **PASS** |
| **Rev 3 Blocker #3 (`CAPTIONS.md` fulfillment parity, geography & guardrails)** | Full scan of `social-packs/CAPTIONS.md`: **0** em dashes, **0** en dashes, **0** if-then statements in copy (only L3 guardrail header mentions `if-then`), **0** false `"free Standard"` or free-framed-shipping claims (L18, L40, L59, L76 all match `prints/server/commerce.cjs:L70-77, L170-177, L243`), West Maui caption (`L168`) matches `10/02` (`Kapalua, Kāʻanapali, and the sculpted West Maui valleys`), and all **10/10** X posts are `<= 280` t.co chars (`179–256` t.co chars: X01=247, X02=256, X03=236, X04=201, X05=222, X06=204, X07=179, X08=221, X09=202, X10=199). | **PASS** |
| **Rev 3 Blocker #4 & Tier 3 `T3-4` (Inventory, `390w` proofs, SHA-256 hashes & Gate Checklist)** | Independent Python + `sips` full walk:<br>- **34/34** social slides at exact `1080×1350` (0 dim mismatches, 0 stray files).<br>- **34/34** social `390w` proofs at exact `390×488` (0 dim mismatches, 0 orphaned proofs; only `antiscrape-zoom-proof.jpg` alongside).<br>- **2/2** Meta carousel detail cards at exact `1080×1080` (`carousel-00b` `931514805604c115`, `carousel-00c` `d41950b244346066`) + **2/2** `390w` proofs at `390×390`.<br>- **36/36** exact SHA-256 (first 16 hex) matches against `social-packs/MAP_REVIEW_CHECKLIST.md` (**0 mismatches**); both carousel card hashes also match `creatives/MAP_REVIEW_CHECKLIST.md`.<br>- `social-packs/MAP_REVIEW_CHECKLIST.md:L39-40` coordinates match `render_social_packs.swift:L348, L365, L368` verbatim and unclipped claims are now pixel-verified true. | **PASS** |
| **Anti-Scrape Protection (Owner Directive)** | Directly inspected `01/04-full-plate-protected.jpg`, `08/03-full-plate-protected.jpg`, `05/01`, `08/01`, and `qa-proofs/antiscrape-zoom-proof.jpg`: smooth optical rolloff (`440px` Slide 1 / `420px, 0.45` Overview), zero blocky pixelation, micro-text/contours/legends unreadable at 1:1 zoom. | **PASS** |
| **Tier 3 `T3-5` (Superseding stale Tier 1 Part B FAIL)** | Recorded by this Rev 7 Part B Re-Audit Addendum based on direct code, hash, `sips`, and pixel inspection of the current 34-slide + 2-card build. | **PASS (CLEARED)** |
