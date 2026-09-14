# Checkout and fulfillment verification — September 9, 2026

## Result
Corrected a checkout-blocking Stripe API parameter. The current local commerce code now creates both live and sandbox hosted Checkout sessions. The correction has not been deployed. Public ordering remains disabled.

## Verified
- Live Stripe charges and payouts enabled; print webhook enabled for checkout.session.completed and checkout.session.async_payment_succeeded.
- Order database accessible; print-artwork bucket private.
- Live US quotes returned for 8×10, 12×16, and 18×24 standard, cotton, and brown framed prints.
- Live 8×10 standard checkout created with US shipping collection and automatic tax, then expired without payment.
- Stripe-hosted sandbox checkout completed with test card, email and Kahului shipping address for an 8×10 Maui cotton print. No real card used.
- Actual paid sandbox session passed to the current fulfillment service; generated 2400×3000 PNG, 300 DPI, 5,126,154 bytes.
- Prodigi sandbox accepted GLOBAL-HPR-8X10; database recorded submitted; repeat fulfillment returned duplicate instead of creating another order.
- Supplier reported InProgress with no issues, with asset download still pending at last check. Acceptance does not verify physical print quality or completed production.
- Sandbox Stripe refund succeeded. This is separate from supplier cancellation.
- Fulfillment card remains PAUSED; funding mutex free; zero funding reservations. No real supplier charge or order.
- 35 commerce, funding and mail tests passed after correction.

## Correction
Removed automatic_payment_methods from checkout.sessions.create. Stripe rejected it as an unknown parameter; Checkout uses Dashboard-configured dynamic payment methods when payment_method_types is omitted. Updated regression assertion. Reference: https://docs.stripe.com/payments/checkout/payment-methods

## Limits and launch work
- This tested hosted payment and invoked fulfillment using the actual paid Stripe sandbox session. It did not verify a newly delivered Stripe webhook through the disabled public endpoint.
- The local receipt page loads but cannot fetch order status while its API is disabled. Service-level status was verified separately.
- No transactional email was sent in this run. Mail behavior was covered by automated tests and historical delivery evidence; current delivery still needs verification if required for launch.
- Physical sample inspection was previously waived per operations.md; no physical production or delivery verified.
- Deploy the checkout correction with the required current-production game preservation process, then verify the deployed endpoint and choose/implement Maui-only availability before enabling orders.
- Sandbox Checkout still displays “Kyle Ricketts” in Link's save-information copy despite the Pathfindr Prints page branding; review account-level branding for launch.

Evidence: checkout-audit-2026-09-09.json and sandbox-verification-2026-09-09.json. These files belong in the private launch directory, never public deployment output.
