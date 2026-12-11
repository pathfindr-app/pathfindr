# Premade Maui atlas back stamp

The unpersonalized **Aloha ʻĀina** atlas has a clean front without a footer. The one-color, 100 × 48 mm stamp artwork is generated at `prints/assets/maui-highlights-back-stamp.svg` by `scripts/build-print-assets.cjs`. It includes a readable OpenStreetMap URL and the other map source credits. The storefront and planner retain a visible OpenStreetMap credit at the point of sale. Digital artwork retains front credits because a downloaded image has no physical back.

The current Prodigi print, frame, and canvas SKUs accept front artwork only. There is no verified reverse print, label, packing, or hand-stamping step. Physical checkout for this preset is therefore blocked in `prints/server/commerce.cjs`, even if general ordering is enabled. This is a local design and fulfillment gate, not a claim that customer products are already stamped.

Before opening physical orders, arrange a verified process that applies this stamp to the actual back of every offered size and format. Check stamp legibility on a physical sample, confirm packaging and point-of-sale attribution, then replace the checkout guard with a verified fulfillment contract. Rebuild and check all print assets, verify desktop and mobile flows, and follow the current production release procedure.
