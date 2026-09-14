# Watermarked builder proofs

Stage: /tmp/pathfindr-proof-release-20260909

Previously the builder displayed a full scalable SVG blob in the main, product and enlarged preview. It now rasterizes a watermarked SVG to PNG, capped at 1600 pixels on its longest side, before assigning those image URLs. The repeated watermark is part of the pixels, not a removable CSS layer. Review uses the same proof image. The location-placement SVG is also marked. The button is renamed Enlarge preview, with text explaining that purchased artwork is full-resolution and watermark-free.

Preview rasterization rejects stale render versions and reports errors without falling back to an unmarked image. Paid server rendering is unchanged. The renderer and geographic data still run in the client, so this deters screenshot reuse but does not secure the underlying rendering code against extraction. Server-side rendering would be required for that boundary.

Validation: browser inspected the enlarged Maui island-map proof; its image natural dimensions were 1280×1600 and repeated watermarks were visible across the artwork. Script syntax passed. Focused staging used a verified 244-file current production baseline and overlaid only the builder preview function, script include, preview copy and new preview-proof.js. Shared renderer, print server, homepage and game preserved.
