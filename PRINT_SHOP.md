# Pathfindr Print Studio

## Implemented locally

Run `npm run start:prints` and open `http://localhost:4175/prints/`. The game lobby's Print Studio link opens the same standalone storefront/editor. The editor uses the project's native HTML/CSS/JavaScript stack and does not load the game loop.

- Real OpenStreetMap data: prepared Miami/Paris maps plus city, neighborhood, address and landmark search with custom area loading.
- Ten palettes: Coastal, India ink, After hours, Terracotta, Street level, Linen, Rosewood, Blueprint, Moss and Dusk.
- Two poster layouts, three physical aspect ratios, adjustable crop/road detail, title/location/note, legend, scale bar and north arrow.
- Story prompts for everyday places and vacations; up to five named pins with home/stay/coffee/food/favorite icons.
- A* connects places through the real street graph. Everyday mode connects each destination to the first pin; vacation mode connects pins in order. These are illustrated connections, not navigation directions or reconstructed historical routes.
- A Miami weekend example with three illustrative stops and computed street paths.
- Local draft persistence, JSON design save/open, SVG artwork export and completed Pathfindr route JSON import (first round, within a loaded city's bounds).
- Paper/wall preview, proof confirmation, delivery-country selector, quote and checkout states. No placeholder payment URL or invented successful order.
- Mug concept page at `/prints/mug.html` with an explicitly illustrative cold/hot slider. The mockup's heat behavior is not a measured material simulation.

Each map covers a bounded area. Unlimited world panning, custom icon uploads, cloud design libraries, and saved-order dashboards are not implemented. This first version is suitable for design review; it is not a live shop.

## Fulfillment implementation

`api/prints.js` is a Vercel Node function with quote, checkout and private status operations. `api/print-webhook.js` handles signed Stripe events. Shared code lives in `prints/server/`.

1. Prodigi provides a current USD quote for the selected SKU/country and Standard shipping. Retail is calculated on the server using `PRINTS_MARKUP`, default 2.5× production cost with delivery added. This markup is provisional; validate actual margins, taxes and destination costs before launch.
2. A checkout freezes and hashes a normalized design. The same SVG compositor used in the preview renders an exact-dimension 300 DPI PNG on the server with Sharp. Only local maps or fingerprint-verified maps from the configured provider are rendered; uploaded SVG/remote artwork URLs are not accepted.
3. Artwork goes into a private Supabase bucket. The client cannot access order tables or originals. A random secret token authorizes this device's order-status request.
4. Stripe collects payment, shipping address and applicable automatic tax. Only the quoted country is allowed. Customer payment details are not collected by the studio itself.
5. A verified, paid Stripe session must match the stored order, currency, session ID and subtotal. Only then does the webhook create a Prodigi order. All retries reuse the order UUID as Prodigi's persistent idempotency key, including ambiguous network failures and concurrent Stripe deliveries.
6. Supplier errors retain a needs-attention record and return an error so Stripe retries. The current status endpoint can check the supplier's latest order stage. Full tracking notifications/refund tooling are not implemented.

The existing game premium webhook now ignores `product_type=pathfindr_print`, so a print purchase cannot accidentally grant Pro. Deploy that guard before enabling print checkout on the same Stripe account.

## Activation still required

- Etsy account creation succeeded through Google using `pathfindr.game@gmail.com`. Seller onboarding now displays a $29 setup fee; approval for its additional seller/payment agreements is pending. No fee has been paid. Prodigi email verification succeeded using the signed-in Gmail browser and now awaits the owner setting a password. Seller onboarding, banking and billing have not been completed.
- Apply **only** `supabase/migrations/018_print_orders.sql` after reviewing it against the configured project. No migration has been applied by this task. Do not replay the repository's older migrations.
- Configure server secrets shown in `prints/server/.env.example` in the hosting environment. Nothing belongs in `config.js` or the browser. `PRINTS_MODE` defaults to disabled; use sandbox/test keys first. No supplier API secret is present in this workspace.
- Configure a separate Stripe webhook at `/api/print-webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`, and its signing secret. Confirm the hosting runtime delivers the raw request body unchanged to signature verification. Keep the game premium webhook separate.
- Validate catalog SKUs, paper, dimensions, taxes and delivery availability in Prodigi. Get a paid test session into the Prodigi sandbox; replay its webhook; verify exactly one supplier order. Verify private bucket and table permissions with a nonprivileged client.
- Test an actual physical print before enabling production, including paper, fine road contrast, typography, crop and legibility. Approve the sample cost and destination before placing an order.
- Retention: remove abandoned unpaid artwork/orders after a defined retention period; keep paid artwork available through delivery/reprint support. A scheduled cleanup job and operator alerting for needs-attention orders still need deployment setup.
- The app has not been deployed; no live order, supplier charge or Etsy listing fee has occurred.

## Etsy launch kit

See `prints/etsy/SHOP_SETUP.md` for three complete draft listings, tags, personalization instructions, production-partner setup and the per-order artwork workflow. Shop icon, banner and listing images are in the same folder. No availability claim is made for the proposed name `PathfindrPrints`.

## Heat-reveal mug

Primary supplier: [Prodigi magic photo mug](https://www.prodigi.com/products/home-and-living/drinkware/magic-photo-mugs/), SKU **H-MUG-MAGIC-B**, 11 oz, fulfilled from the UK. The documented coating reveals a fixed image as it warms, progressing from bottom to top. Hand wash only. It cannot selectively animate A* search steps.

Alternative for a US production sample: [Printify / District Photo color-morphing mug](https://printify.com/app/products/1156/generic-brand/color-morphing-mug-11oz). Its description says artwork can remain faintly visible when cold. Compare samples before committing to a cold-state appearance claim.

The [Prodigi public mockup generator](https://mockups.prodigi.com/) accepted `prints/assets/mug-wrap-concept.jpg` and rendered it on an 11 oz **standard photo mug**. The public builder did not expose a magic-mug option. Evidence: `output/print-studio/prodigi-mug-mockup.jpg`. This verifies artwork placement only, not the heat-reactive finish. The builder recommends 2700 × 1120 pixels for the standard photo mug; the concept wrap is 2700 × 1140 and must be fitted to the magic mug's actual template before ordering. No sample was purchased.

Physical test: cold visibility, hot visibility, bottom-to-top progression, thin road lines, route contrast, edge/handle safe areas, and repeated hand washing. Keep key text away from the supplier's feathered top/bottom areas.

## Validation

`node --test tests/prints.test.cjs` covers output sizes, XML escaping, shortest-path street adjacency, disconnected pins, bounded imports, disabled/mismatched payment environments, quote validation, paid-only fulfillment, order-token access and duplicate/retried supplier calls.

Browser checks exercised the Miami example, route generation, custom pin insertion/removal, Paris selection, and disabled checkout before activation. The browser viewport override did not take effect (DOM stayed 1280 px wide), so the responsive CSS is implemented but mobile-device behavior still needs verification. Live accounts, database permissions, payment webhooks and supplier fulfillment are not end-to-end verified.

## Research and data provenance

Reviewed [MapToPoster](https://github.com/originalankur/maptoposter), [Prettymapp](https://github.com/chrieke/prettymapp), [osm-poster](https://github.com/baditaflorin/osm-poster), and [Cartis](https://github.com/Heramb1221/Cartis). The implementation here uses a new native SVG compositor so Pathfindr pins, A* routes and printing share one design format; it does not copy those repositories' code.

Miami data derives from the existing `data/cities/miami.js` snapshot; Paris was retrieved from Overpass (`overpass.kumi.systems`) on September 4, 2026. The processed map data is distributed under ODbL 1.0; attribution stays on every poster. See `prints/data/README.md`.

API references: [Prodigi v4](https://www.prodigi.com/print-api/docs/reference/), [Stripe checkout fulfillment](https://docs.stripe.com/checkout/fulfillment), [OpenStreetMap attribution](https://www.openstreetmap.org/copyright).

## Custom place search

Start the local studio with `npm run start:prints` (port 4175). The former static-only Python server cannot serve place search. `/api/print-places` searches Photon on explicit submit and loads a bounded OSM street extract around the selected result. Area choices are 2, 4, or 8 km across, 25 miles across, or a 25-mile radius (50 miles across); latitude is limited to ±80° and antimeridian areas are excluded. City, neighborhood, address and landmark queries are supported according to provider coverage. Search and map failures preserve the current artwork; a successful switch offers a session-only return to the preceding design.

Search uses the [Photon public demo](https://github.com/komoot/photon#demo-server) for this local preview, with caching and a request throttle. Set `PRINTS_GEOCODER_URL` and `PRINTS_OVERPASS_URL` to appropriate managed or self-hosted services before scaling production; public services offer no availability guarantee. The current caches and map concurrency limit are per process, not a distributed production quota. No Nominatim public endpoint is used.

Custom designs save their center, map area and provider-data fingerprint. Reopening requires network access if the server cache is cold. Fulfillment rechecks the fingerprint before rasterizing, so changed geography cannot silently substitute for approved artwork. The converter retains named roads, district nodes and water/park polygon holes. Custom requests omit building footprints to keep area loads practical; the existing Miami collection keeps them. Ocean/coastline polygon generation is not yet implemented for custom extracts; inland water polygons are supported. The original Miami collection retains its prepared coastal-water geometry.

Regional areas use major roads through tertiary roads and city/town/village labels, omitting local streets and small parks. Pins and existing routes are preserved when applying a new area; new A* connections are disabled on regional extracts because their local street graph is incomplete. Use an area of 8 km or smaller for local route creation. These area sizes describe the source square; the poster aspect ratio crops it, with additional coverage available by panning.
