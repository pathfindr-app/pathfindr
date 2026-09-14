# Checkout and manual print approval release — September 9, 2026

Production: https://www.pathfindr.world
Deployment: dpl_8pwnj8rA3cndjdYwZBCchpehvdee
Candidate: https://pathfindralpha-8ebfm8w0a-pathfindr-apps-projects.vercel.app

Customers continue from the builder into Stripe Checkout to enter shipping, billing, and payment details. The builder explains any outstanding requirement, has an explicit Apply code button, and returns customers to their saved builder when they cancel checkout.

Payment proceeds normally. Physical orders are saved as paid, with their exact artwork, and held before supplier submission. Customers receive their receipt and digital download. An email to pathfindr.game@gmail.com provides a private artwork-review link. Opening that link does not approve the order: the owner must check the artwork confirmation and click Approve & send to print. Approval is recorded in Stripe session metadata and supplier submission uses the existing order idempotency key. Live physical orders always require review.

Prodigi receives a per-order authenticated shipping callback URL. The callback retrieves the order from Prodigi and sends a customer email only for a confirmed Shipped shipment, including tracking when supplied. Receipt, review, and shipping notifications have durable metadata markers and email idempotency keys.

Validation:
- 45 automated tests passed, covering payment/order guards, held orders, private approval, duplicate processing, shipping notifications, BESTPARENTS, funding, and mail.
- Candidate and production release checks passed; game entry points and print storefront retained.
- Current production baseline was restored with 353 source-file hashes verified before focused overlays.
- Desktop and 390px mobile checkout/review layouts checked.
- Actual live builder-to-Stripe flow verified, including shipping fields and separate billing address after unchecking same-as-shipping.
- BESTPARENTS live unpaid checkout verified at supplier cost; test sessions expired without payment.
- No real payment, physical supplier order, or real shipment was made. Actual inbox delivery and shipment lifecycle await the first customer order.

Server modules, credentials, and launch records remain excluded from public output. No database migration was required. Other unrelated local editor/game changes were not included.
