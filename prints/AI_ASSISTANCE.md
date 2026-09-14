# Print-shop place facts and writing assistance

Implemented locally; not deployed. No paid OpenAI calls have been made. The current runtime has no print OpenAI key. Apply migration `022_print_ai_allowance.sql` before enabling this feature in production. Live print ordering remains a separate disabled system.

## Workflow

- The map search remains the geocoder/reviewed catalog, with no language-model call on typing.
- Selecting an unknown place with no description starts one source lookup and offers the result for review. Existing descriptions are left intact.
- The shared `print_place_facts` library stores public facts, up to five description lengths, supporting source links and the time checked. It never stores customer memories.
- Facts remain reusable for 90 days. Keys normalize spelling, island and coordinates to about 100 m. Different identities or islands are not merged. Sources should describe the same location; ambiguous results require map confirmation.
- The server matches the longest stored description that fits the customer's exact memory. This requires no AI call. Reviewed catalog entries also work without an API key.
- Personal memories are never rewritten by the model, even for legacy polish requests. Customers expand their own memories using prompts. Fact proposals show the existing memory verbatim; Apply, Keep my writing, and Undo are available. Any edit invalidates a pending proposal. A separate optional spelling review flags existing words across one entry or the whole atlas, without applying replacements. Proper names do not receive machine replacement spellings. Browser spellcheck is enabled in writing fields.
- Sources are retrieved via the Responses web-search tool. Returned links must belong to the tool's retrieved sources/citations. The model is instructed to use primary sources and check each claim; this is a grounding safeguard, not a guarantee of accuracy. Customers see supporting links and review the facts. Unsupported facts are not used merely to fill space.
- Paragraphs use a fixed 10.25-unit font and 12.5-unit leading. 9–10 entries allow three lines; 1–8 allow four. The shared glyph-based fit check rejects overflow and never shrinks type to hide it. Description fields allow 220 characters; memories allow 240, subject to actual line fit.

## Model and estimated costs

Keep `gpt-4.1-mini` initially: $0.40 per million input tokens and $1.60 per million output tokens. Web search costs $0.01 per call; this model's non-preview search adds a fixed 8,000 input tokens per search. A research response uses at most one search and 1,200 output tokens. No automatic retries.

Example estimates, excluding taxes and hosting/database charges:

| Operation | Assumption | Approximate cost |
| --- | --- | --- |
| Reuse a stored fact / fit its variants | No model call | $0 OpenAI usage |
| New-place research with variants | 2,000 prompt + 8,000 search input tokens; 800 output tokens; one search | $0.01528 |
| Optional spelling review | 2,000 input; 400 output tokens | $0.00144 |
| Ten entirely new places | Ten research calls, no spelling review | $0.1528 |
| 100 atlases, ten new places each | 1,000 research calls | $15.28 |
| 100 atlases, 80% of places already stored | 200 new-place calls | $3.06 |

Actual usage depends on requests, generated tokens and cache reuse. The earlier rough $0.16/full-atlas estimate included optional spelling reviews; with five stored length variants the no-edit path is around $0.15 under these assumptions. These are planning examples, not guaranteed bills.

## Cost and abuse controls

- September 2026 temporary policy: spelling and grammar checks (`spellcheck` and `proofread`) bypass the shop's reservation quotas and concurrency cap across every catalog product. Provider limits, input validation, correction validation, and request timeouts still apply. Research and memory expansion retain the controls below.
- Default shared monthly allowance: 1,000 cents ($10) of conservative reservations.
- Reserve 5 cents before research or 1 cent before memory expansion. Failed calls are not refunded. Spelling and grammar checks do not consume this allowance while the temporary policy is active.
- At most 20 paid AI actions per visitor per hour. Address keys use HMAC; raw addresses and memories are not written to the usage tables.
- Atomic database reservations are shared across all Vercel instances. Production fails closed if the database controls are missing or unavailable.
- Per-process concurrency of two, shared same-place research locks, in-flight deduplication, bounded input/output, one search per research request, no automatic retry loops.
- The model is restricted to the priced small model until a deliberate cost review changes that restriction.
- Use a dedicated OpenAI project/key and provider spending controls too. The local allowance covers this feature's requests, not unrelated use of a key or the provider's final invoice.

## Local setup

Create `prints/server/.env.local` (ignored by Git and outside public output):

```dotenv
PRINTS_OPENAI_API_KEY=your_private_key
PRINTS_DESCRIPTION_MODEL=gpt-4.1-mini
PRINTS_AI_ENABLED=true
PRINTS_AI_MONTHLY_ALLOWANCE_CENTS=1000
```

Restart using:

```sh
node --env-file=prints/server/.env.local scripts/print-studio-server.cjs
```

Local development without Supabase uses a process-local allowance; restarting resets it. Never treat that fallback as a production cap. In production configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` and apply migration 022. Do not expose these keys or `prints/server` in the public release.

## Validation

63 targeted print tests pass, including persistent-cache reuse, concurrent lookup deduplication, default exact memory preservation, read-only spelling review, unsupported-source rejection, no-key fallback, fixed-size overflow, sample density, monthly/hourly reservations and production failure when shared controls are absent. API/model responses and DB calls are simulated in these tests. Live model quality and the applied database migration still need verification after credentials are configured.

Official sources checked September 8, 2026:
- https://developers.openai.com/api/docs/models/gpt-4.1-mini
- https://developers.openai.com/api/docs/pricing
- https://developers.openai.com/api/docs/guides/tools-web-search
