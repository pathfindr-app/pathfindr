# Maui payments enabled — September 9, 2026

User explicitly requested live payments so their mother can place the first real order, following disclosure that physical sample quality and a real payment-to-fulfillment handoff remain unverified. This authorization supersedes the earlier hold on activation; no sample verification is claimed.

Production deployment: dpl_2UmbZGZJEVYEZ26RMoxmT8xmLyKB
Origin: https://www.pathfindr.world
Stage: /tmp/pathfindr-live-orders-20260909

- Current production baseline refreshed and all 245 public file hashes verified before staging. Game, storefront, builder and assets preserved.
- PRINTS_MODE=live; PRINTS_ALLOW_LIVE_ORDERS=true; PRINTS_ALLOW_DIGITAL_ORDERS=true; PRINTS_LIVE_CITIES=maui.
- Live Stripe, Prodigi, Supabase, receipt-email and supplier-funding credentials supplied privately to the deployment.
- Supplier card registration recorded; funding mutex checked free. Card allowance is opened automatically for a paid order by the existing bounded funding service. No manual card increase or supplier order was performed.
- Candidate and public release checks passed. Homepage, game and actual referenced game engine asset returned 200. Webhook GET correctly returns 405.
- Created live, unpaid 8×10 map print and digital Checkout sessions on both candidate and production. Verified $49 / $15 subtotal, live mode, saved order association, automatic tax and physical shipping collection. Expired all four sessions without payment.
- No card charge or real supplier order was placed during activation.

Next: inspect the customer's real order after purchase for paid status, saved PNG, supplier submission, receipt email and download access. Physical print quality remains to be inspected on arrival. Preserve live activation in future releases unless the user requests a pause.
