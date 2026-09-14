# BESTPARENTS — September 9, 2026

User requested a family coupon charging only supplier print and shipping cost, with no retail markup.

Implemented BESTPARENTS server-side for physical and framed prints (including cotton and personal atlases). Coupon matching trims whitespace and ignores case. Total before tax equals the validated supplierCost; funding budget stays intact. Digital-only purchases reject this code. Other codes retain their pricing protections. Stripe taxes still apply; payment processing fees are absorbed by the business. The code currently has no redemption-count or customer restriction; it is not advertised publicly.

42 commerce/funding tests passed, including physical finish/country/edition coverage, digital rejection, Checkout totals and fulfillment amount validation.

Current production baseline refreshed and all 245 public assets verified; only the server commerce module changed. Deployment dpl_5UmtEam6mZWV57M67dh3SXfuJbPx at https://pathfindralpha-go6e2tr3y-pathfindr-apps-projects.vercel.app promoted to www.pathfindr.world. Live Maui payment flags preserved.

Live unpaid Checkout verified on candidate and production: an 8×10 fine-art map costs $20.85 before tax, matching supplier print plus shipping cost, with coupon metadata BESTPARENTS and shipping collection. Both sessions expired without payment. No actual print order placed. Release, homepage and game checks passed.
