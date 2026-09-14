# Pathfindr Prints MAHALO20 email campaign tasks

This folder contains the current HTML mockup for the Maui Underwater Photo audience:

- `email-mock.html` - current email design and copy
- Discount code: `MAHALO20`
- Audience: previous Maui Underwater Photo customers / boat trip guests
- Sender voice: Kyle, the photographer from their Maui boat trip
- Tone: warm, practical, personal, cartographic, not generic AI marketing copy

## Current email copy decisions

- Say: "It’s Kyle, the photographer from your boat trip in Maui."
- Say Kyle is launching Pathfindr Prints, not testing it.
- Mention that cartography is one of Kyle’s passions.
- Position Pathfindr Prints as a product he is offering.
- Avoid "not a generic map" / "not a template" contrast phrasing. It sounds AI-written.
- Be clear that the customer’s places, dates, names, and memories are printed directly on the map.
- Use `Personalization Guide` instead of `questionnaire`.
- Offer: 20% off with code `MAHALO20`.
- Do not ask for feedback in this launch version.
- Do not include "No pressure" paragraph.
- Keep opt-out line: reply "no thanks".
- Avoid em dashes and en dashes in customer-facing copy.

## Sending plan for Hermes

Do not send the campaign yet. When Kyle gives the go-ahead, Hermes will email recipients one by one or in controlled batches from `mauiunderwaterphoto@gmail.com`.

Personalization requirement:

- Use each recipient's last name in the greeting.
- Preferred greeting format: `Aloha [LastName] Ohana!`
- If a last name is missing or uncertain, do not guess. Use a safe fallback like `Aloha!` and flag the row for review before sending.
- Preserve each recipient's unique `cid` in the tracked links and open pixel.
- Replace `{{customer_id}}` with the recipient's campaign/customer id before sending.
- Replace `[First Name]` in the current mock with the last-name greeting before production send.

## Implementation tasks for Codex

### 1. Wire real links into `email-mock.html`

Replace placeholders:

- `[Pathfindr Prints link]`
- `[Tracked Pathfindr Prints link]`

Recommended final destination:

```text
/prints?utm_source=maui_underwater_photo&utm_medium=email&utm_campaign=mahalo20_launch&utm_content=main_cta&code=MAHALO20
```

If per-recipient tracking is available, include a customer/campaign id:

```text
/prints?utm_source=maui_underwater_photo&utm_medium=email&utm_campaign=mahalo20_launch&utm_content=main_cta&code=MAHALO20&cid={{customer_id}}
```

### 2. Add click tracking endpoint

Create a lightweight redirect endpoint, for example:

```text
/api/track-click
```

Desired behavior:

1. Accept query params such as:
   - `cid`
   - `campaign=mahalo20_launch`
   - `link=main_cta` or `link=secondary_prints`
   - `to=/prints?...`
2. Store click event with timestamp, user agent, referrer, IP hash if appropriate, and query params.
3. Redirect to the final `to` destination.
4. Fail open. If logging fails, still redirect the user.

Example tracked CTA format:

```text
/api/track-click?campaign=mahalo20_launch&link=main_cta&cid={{customer_id}}&to=%2Fprints%3Fcode%3DMAHALO20%26utm_source%3Dmaui_underwater_photo%26utm_medium%3Demail%26utm_campaign%3Dmahalo20_launch%26utm_content%3Dmain_cta
```

### 3. Optional: add open tracking pixel

Email opens are unreliable because Apple Mail and Gmail proxy/cache images, but directional data can still help.

Optional pixel in the HTML near the bottom:

```html
<img src="https://www.pathfindr.world/api/track-open?campaign=mahalo20_launch&cid={{customer_id}}" width="1" height="1" alt="" style="display:none;max-width:1px;max-height:1px;opacity:0;" />
```

Endpoint behavior:

1. Log campaign, cid, timestamp, user agent, referrer, IP hash if appropriate.
2. Return a transparent 1x1 GIF or PNG.
3. Do not rely on this as a true read count.

### 4. Track website engagement after click

Email cannot reliably track how long someone viewed the message. Track behavior after click on the website instead.

Events to capture:

- landing page viewed with `campaign=mahalo20_launch`
- time on `/prints`
- scroll depth
- clicked "Start your custom map"
- started Personalization Guide
- completed Personalization Guide
- reached checkout
- applied or arrived with code `MAHALO20`
- completed purchase

### 5. Add coupon support for `MAHALO20`

Make sure the print checkout supports:

- code: `MAHALO20`
- discount: 20% off
- product scope: Pathfindr custom map prints
- usage limits: decide whether single-use per email/customer or reusable for launch
- expiration: decide before campaign send

If a `code=MAHALO20` query param is present, prefill or auto-apply it where possible.

### 6. Prepare campaign send data

For each recipient, ideally generate:

- first name
- email
- customer id / campaign id
- tracked main CTA
- tracked secondary link
- unsubscribe or opt-out handling via reply "no thanks"

### 7. QA before sending

- Render email in desktop and mobile widths.
- Confirm inline image loads or replace `cid:maui-map-preview` with hosted image URL depending on sender platform.
- Click both CTAs and confirm redirects work.
- Confirm click event appears in storage/logs.
- Confirm `code=MAHALO20` reaches the print flow.
- Confirm no em dashes or en dashes in customer-facing copy.
- Send a test email to Kyle first.

## Notes on analytics expectations

- Clicks: reliable and worth tracking. Production check on 2026-09-07 confirmed `/api/track-click` returns `302` to the MAHALO20 print URL.
- Open pixels are deployed at `/api/track-open`; they remain directional and noisy because mail providers can proxy/cache images.
- Website engagement posts to `/api/print-campaign-event`. The endpoint is live and fail-open. `supabase/migrations/021_print_campaign_events.sql` was applied to production Supabase on 2026-09-07, and live click/page/engagement events were verified in `print_campaign_events`, including duration and scroll depth.
- Opens: optional and noisy. Also verify `/api/track-open` is live before using the pixel in production email.
- Time viewed in email: not reliably available.
- Time on website after click: reliable enough and should be tracked there.

## Production caution

The Vercel project serves both the Pathfindr game and the print shop at `/prints`. Any implementation or deployment must preserve the storefront, builder, public print assets, and `/api/prints`, `/api/print-places`, `/api/print-webhook` functions.
