# Palette-consistent preview UX

The builder shows one canonical customer design, with a separate Materials & dimensions dialog. No supplier sample map appears beside the customer's artwork. Material photos are neutral canvas texture, the chosen frame chevron, or the selected paper texture. Canvas edge swatches use the selected renderer palette paper color. Product photos in the Maui campaign retain their exact canonical sample palettes and supplier renders.

Verified locally in the in-app browser at desktop 1280x720 and mobile 390x844:
- Maui personal atlas and Ibiza standalone map.
- Rosewood and Orange Sunshine artwork update; all nine palette labels and edge colors synchronize.
- Sizes 8x10, 12x16 and 18x24; canvas, framed, paper and digital selection synchronization.
- Black frame detail and cotton paper texture; digital hides physical material photography.
- Whole artwork remains contained, no CSS transforms, no horizontal overflow.
- Mobile preview controls 44px minimum, material dialog trigger 48px.
- Separate materials dialog opens/closes; larger map preview works.
- Trip navigation and existing memory review/save work.

Validation: 18 catalog products / 118 artwork assets passed consistency checks; four supplier contract and canvas artwork tests passed. No fulfillment geometry or ordering flags changed. Canvas remains preview-only.

Deployed: dpl_AHC9GEx1bQuFeSn4a52SYQeKjBRD at https://www.pathfindr.world. Candidate and post-promotion release checks passed. The verified production baseline preserved 155 non-shop public files. Live Maui Rosewood canvas preview and material photo loaded correctly; mobile artwork is fully contained with no horizontal overflow. Material dialog closes and restores focus. Canvas ordering remains disabled.
