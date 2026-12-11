# Physical product preview

The builder now composes the customer's current canonical artwork into a physical product preview. Default physical-product view is a furnished room, with Close-up available. Enlarging preserves the chosen room/product view rather than reverting to the flat artwork.

Room imagery is an illustrative scene, calibrated to the visible 84-inch sofa reference. The sofa span is 1118.2002 pixels on a 1587x991 canvas. Artwork dimensions come from the selected size in millimetres, so room print widths are 106.4953, 159.7429, and 239.6143 pixels for 8, 12, and 18 inches respectively. Camera and furniture scale never change with product size. This is a scale guide, not a claim about a photographed customer's home.

Frame borders use Prodigi's published Classic frame blank photography, with measured source boundaries and a 20 mm profile. Brown, natural, black and white retain supplier appearance. No map face is generated or retouched.

Canvas close-up uses an orthographic product projection with a 38 mm depth, canonical complete front artwork and solid palette-paper-colored sides. Only the side receives a subtle supplier canvas material photograph and lighting. There is no grid or stretched map on the sides. The room view shows the canvas head-on.

These are dynamic compositions, not on-demand images returned by Prodigi's API. Fulfillment dimensions and files are unchanged. Canvas checkout remains disabled pending physical sample verification.

Validation: six product-scale, supplier-contract and fulfillment-canvas tests passed. Full catalog/campaign rebuild passed for 18 products and 122 files. Browser visual verification covered Maui personal atlas and Ibiza standalone, all frame finishes, 8x10 / 12x16 / 18x24 selections, room and close-up views, enlarged view, Rosewood / Orange Sunshine / Moss changes, desktop and 390x844 mobile. Product image is distinct from the flat proof; selected palette propagates into the rendered product. Existing memory/trip flows were verified in the preceding release; renderer, memories and checkout logic remain unchanged.

Additional browser checks: changing physical finish reuses the current artwork immediately, avoiding a stale frame while a map render is pending. Digital mode hides room/close-up controls and shows only digital artwork. Paper removes the frame. Customer name changes pass through the canonical artwork before composition. Final approval's Inspect full-size artwork opens the flat proof; the main Enlarge preview opens the selected room/product image. Both paths were verified by comparing rendered DOM image sources.

Production: promoted dpl_Hr9PTYgXw9PsyjQtUjh9XbKvqBf4 to www.pathfindr.world. Final candidate and post-promotion release checks passed, including product-preview.js, template photo bytes, homepage artwork, shared game files, private paths and API routes. Live desktop room preview shows the selected Rosewood map in the brown frame; live mobile canvas close-up shows the same selected palette and 38mm side specification, without horizontal overflow. Canvas ordering remains disabled. Six relevant regression tests passed.
