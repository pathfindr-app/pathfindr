# Order readiness audit — September 9, 2026

Production orders remain disabled. This audit spent $0 and created no new Stripe payment or Prodigi order. Existing sandbox purchases were reused. No production website deployment was promoted.

## Verified this run

- Refreshed the current production baseline against deployment dpl_Aa51e4yQxDGH83jMqni1iRYhYUvg; all 245 public file hashes matched.
- Created an isolated Vercel sandbox from that release. Sandbox credentials only, live supplier and digital-order flags false. Removed it after testing.
- 41 commerce, funding and mail tests passed.
- Deployed webhook rejected unsigned requests (400). A correctly signed replay containing a genuine previously paid sandbox Checkout session returned 200 and retained the existing supplier order ID and asset path. This tests deployed handler behavior, not a new Stripe-originated network delivery.
- Physical and digital paid sandbox receipts returned ready; both downloaded their saved 2400 × 3000, 300-DPI PNGs. Invalid receipt tokens and public bucket URLs were denied. The refunded September 9 purchase could not obtain a new download URL.
- The deployed supplier-quote endpoint returned $49 for the base 8×10 map.
- All nine live US supplier quotes succeeded: 8×10, 12×16 and 18×24, each in fine-art, cotton and brown frame. No supplier order was submitted. See live-quote-audit-2026-09-09.json for retail and supplier totals.
- Stripe live charges and payouts enabled; print webhook enabled with both paid Checkout events.
- Corrected Stripe's customer-facing business name to Pathfindr in the dashboard, preserving the legal entity and existing support phone. API readback confirmed business_profile.name and dashboard.display_name both Pathfindr. The account API did not permit this self-account update, so the change used the authenticated dashboard.
- Supplier Privacy card remains PAUSED with a $1 limit; no funding limit was changed.
- Production release checks passed; homepage, /game and its actual referenced engine scripts returned 200. Public checkout remains 503.

## Historical fixture discrepancy

The September 6 physical sandbox record e1c5b800-fcce-4031-a9d1-df91be4b7f90 predates current receipt tokens: its Stripe success URL has no token and its stored hash does not match the current deterministic token. A replay safely reused its supplier order but cannot establish receipt-link correctness for that old fixture. No customer record was altered. Current-token physical record 5cb8dd4b-93f1-40c5-9779-2cf7302d4754 and digital record 30f82365-d223-4bc5-b342-9aeb6ced89f6 passed receipt/download checks.

The replay invoked the receipt sender successfully for the business's own test email. The sending-only Resend key cannot list delivery events (401), so inbox delivery was not independently verified this run. The replay used an old fixture; do not use that email as proof of a working live receipt link.

## Still not verified / launch prerequisites

1. A fresh Stripe-originated webhook delivery through the final live environment, including receipt email arrival and the customer's return-to-receipt screen. Current evidence combines an earlier real sandbox-hosted Checkout purchase with this run's deployed API replay and download checks; it is not one fresh end-to-end transaction.
2. Actual supplier payment, production, packing and shipping. These cannot be verified without a real supplier order, which the user expressly prohibited.
3. A physical sample inspected for paper, color, text legibility, trimming and print sharpness. Pixel dimensions and DPI metadata alone cannot certify these.
4. Live environment activation and funding readiness, followed by the required production release checks. Keep ordering disabled until the applicable prerequisites are satisfied; do not turn it on merely to satisfy a check.

A sub-$5 real charge would not resolve supplier or physical-sample verification, so none was necessary or made.
