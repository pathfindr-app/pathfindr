# Quote transition correction

Reproduced on production: a framed quote succeeds, selecting canvas clears quoteReady and displays the unavailable canvas warning, returning to the same framed selection skips re-quoting because its fingerprint still matches the earlier successful frame quote. The preview says framed, while checkout retains the canvas warning.

Fix: invalidate the successful quote fingerprint whenever pricing is invalidated, schedule a quote when no valid quote remains, replace stale quote copy immediately, increment the request generation even on unavailable-product exits, and reject responses whose selection fingerprint no longer matches. Explicit format selections in demo links also take precedence over the canvas demo fallback.

Regression tests execute the real builder persist and quote functions in a controlled DOM/API harness: frame -> canvas -> same frame requests a fresh quote; a late physical quote cannot overwrite an unavailable canvas selection. All 49 quote/commerce tests pass. Existing supplier and artwork contracts are unchanged. Stripe checkout already requests shipping_address_collection for physical orders; no address or payment changes were required.

Deployed dpl_Ep1CZa77Ze3MorE5RbHG7s5UtjQP. Candidate and production release checks passed. Repeated the exact transition in the live browser: framed quote $180.90 -> canvas warning -> same framed selection immediately clears warning and returns the $180.90 quote. After checking the artwork confirmation, Continue to shipping & payment is enabled and the UI correctly says the address is entered on the next page. No checkout session or purchase was created. Fresh local Hawaii demo also respected an explicit framed selection. All 49 quote/commerce tests passed.
