# Maui marketing asset refresh

The previous production release updated the live canvas previews but did not add canvas images to the Maui creative package. This update closes that gap.

The original carousel order stays Moss Personal Atlas, Rosewood Island Map, Linen Personal Atlas, Terracotta Island Map. The four framed images continue to use canonical artwork. Twelve supplemental canvas room images cover those same combinations at 8x10, 12x16, and 18x24 inches. Canvas links open the preview demo, not checkout. These assets are creative drafts and have not been published to an advertising account.

The artwork manifest now includes canvas preview CSS, builder CSS/JS/HTML, the shared canvas specification, and the native canvas marketing compositor as source dependencies. Changing any of them invalidates the asset check until the full catalog, homepage and campaign pipeline is rebuilt. The check also rejects a package missing any of the twelve canvas images. Historical exports outside this manifest remain drafts.

Room images place the registered product renderer output intact on the existing room photograph. Sizes share the builder's 8:12:18 width relationship and 38 mm palette-colored sides. No generated map geography or separately retouched lettering is used.

Validation passed: 18 catalog products and 115 manifest files verified. Both focused artwork tests passed, including pixel-exact original campaign faces and rejection of stale preview CSS or missing canvas images. Browser checks at 1440px and 390px confirmed all 16 campaign images loaded and no page overflow. This update concerns local campaign exports and release validation, not a new production deployment or ad publication. The live storefront retains the verified canvas-room release dpl_BNuAA5MXhfu59EubJZPSNX837wJ9.

Centering correction: replaced the fixed top-aligned crop with a crop centered on the complete canvas bounds, including its side. All three sizes place the product midpoint at the 1600px image midpoint within 0.8px rounding. Rebuilding all twelve exports preserves the same correction throughout the campaign.
